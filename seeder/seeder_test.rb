#!/usr/bin/env ruby
# frozen_string_literal: true

# Offline test for `seeder/seed_pilot_stream.rb` against an in-process HTTP mock ReportPortal server.
# Verifies dry-run redaction, guardrail enforcement, SDK 2.0.2 sync ingestion, exact scenario counts,
# and GET verification without touching any live ReportPortal instance.

require "json"
require "socket"
require "stringio"
require_relative "seed_pilot_stream"

class MockRpIngestServer
  attr_reader :port, :launches

  def initialize(project:, expected_token:)
    @project = project
    @expected_token = expected_token
    @launches = {}
    @items = {}
    @next_id = 5000
    @tcp = TCPServer.new("127.0.0.1", 0)
    @port = @tcp.addr[1]
    @running = true
  end

  def start
    @thread = Thread.new do
      while @running
        begin
          sock = @tcp.accept
          handle_conn(sock)
        rescue IOError, Errno::EBADF
          break
        end
      end
    end
  end

  def stop
    @running = false
    @tcp.close unless @tcp.closed?
    @thread&.join(2)
  end

  private

  def handle_conn(sock)
    request_line = sock.gets
    return unless request_line

    method, raw_path, = request_line.strip.split(" ", 3)
    path = raw_path.split("?", 2).first
    headers = {}
    while (line = sock.gets)
      break if line == "\r\n" || line == "\n"

      k, v = line.split(":", 2)
      headers[k.downcase.strip] = v.to_s.strip if k
    end
    len = headers["content-length"].to_i
    raw_body = len.positive? ? sock.read(len) : ""

    status, resp_body = route(method, path, headers, raw_body)
    payload = JSON.generate(resp_body)
    sock.write("HTTP/1.1 #{status} OK\r\nContent-Type: application/json\r\nContent-Length: #{payload.bytesize}\r\nConnection: close\r\n\r\n#{payload}")
  ensure
    sock.close unless sock.closed?
  end

  def route(method, path, headers, raw_body)
    return [401, { "error" => "unauthorized" }] unless headers["authorization"] == "Bearer #{@expected_token}"

    prefix = "/api/v1/#{@project}"
    return [404, { "error" => "unknown_project" }] unless path.start_with?(prefix)

    sub = path.delete_prefix(prefix)
    body = raw_body && !raw_body.empty? ? JSON.parse(raw_body) : {}

    case [method, sub]
    when ["POST", "/launch"]
      uuid = body["uuid"] || SecureRandom.uuid
      @next_id += 1
      @launches[uuid] = {
        "id" => @next_id,
        "uuid" => uuid,
        "name" => body["name"],
        "number" => 1,
        "status" => "IN_PROGRESS",
        "mode" => body["mode"] || "DEFAULT",
        "startTime" => body["startTime"],
        "endTime" => nil,
        "attributes" => body["attributes"] || [],
        "statistics" => { "executions" => {} }
      }
      [201, { "id" => uuid, "number" => 1 }]
    when ["POST", "/item"]
      create_item(body, nil)
    else
      if method == "POST" && sub.start_with?("/item/")
        create_item(body, sub.delete_prefix("/item/"))
      elsif method == "PUT" && sub.start_with?("/item/")
        item = @items.fetch(sub.delete_prefix("/item/"))
        item["status"] = body["status"]
        recompute_stats(item["launchUuid"])
        [200, { "message" => "ok" }]
      elsif method == "PUT" && (m = sub.match(%r{\A/launch/([^/]+)/finish\z}))
        uuid = m[1]
        launch = @launches.fetch(uuid)
        launch["endTime"] = body["endTime"]
        launch["status"] = (body["status"] || "passed").upcase
        recompute_stats(uuid)
        [200, { "id" => uuid }]
      elsif method == "GET" && (m = sub.match(%r{\A/launch/uuid/([^/]+)\z}))
        launch = @launches[m[1]]
        launch ? [200, launch] : [404, { "error" => "not_found" }]
      else
        [404, { "error" => "unhandled #{method} #{sub}" }]
      end
    end
  end

  def create_item(body, parent_uuid)
    uuid = body["uuid"] || SecureRandom.uuid
    @items[uuid] = {
      "uuid" => uuid,
      "launchUuid" => body["launchUuid"],
      "parentUuid" => parent_uuid || body["parentUuid"],
      "type" => body["type"],
      "hasStats" => body["hasStats"],
      "status" => nil
    }
    [201, { "id" => uuid }]
  end

  def recompute_stats(launch_uuid)
    # Mirror RP 5.15.6: only leaf STEP items with hasStats=true count toward executions.total.
    leaves = @items.values.select { |i| i["launchUuid"] == launch_uuid && i["type"] == "STEP" && i["hasStats"] && i["status"] }
    passed = leaves.count { |i| i["status"].downcase == "passed" }
    failed = leaves.count { |i| i["status"].downcase == "failed" }
    execs = { "total" => leaves.length }
    execs["passed"] = passed if passed.positive?
    execs["failed"] = failed if failed.positive?
    @launches[launch_uuid]["statistics"] = { "executions" => execs }
  end
end

def assert(cond, msg)
  raise "ASSERTION FAILED: #{msg}" unless cond
end

mock = MockRpIngestServer.new(project: "pilot_test_proj", expected_token: "super-secret-qa-key")
mock.start

begin
  env = {
    "RP_ENDPOINT" => "http://127.0.0.1:#{mock.port}",
    "RP_PROJECT" => "pilot_test_proj",
    "RP_API_KEY" => "super-secret-qa-key"
  }

  # 1. Dry run prints plan, redacts API key, makes zero writes
  out = StringIO.new
  err = StringIO.new
  rc = PilotSeeder.run(["--marker=test-dry-1"], env: env, stdout: out, stderr: err)
  assert(rc == 0, "dry run exit code should be 0, got #{rc}: #{err.string}")
  assert(!out.string.include?("super-secret-qa-key"), "API key leaked in dry-run output!")
  assert(mock.launches.empty?, "dry run must not write launches")

  # 2. Execute without matching --allow-project must be refused
  out = StringIO.new
  err = StringIO.new
  rc = PilotSeeder.run(["--execute", "--allow-project=wrong_proj"], env: env, stdout: out, stderr: err)
  assert(rc == 2, "mismatched --allow-project must fail with 2, got #{rc}")
  assert(mock.launches.empty?, "refused execute must not write launches")

  # 3. Execute L1..L4 with SDK 2.0.2 against mock server
  out = StringIO.new
  err = StringIO.new
  rc = PilotSeeder.run(
    ["--execute", "--allow-project=pilot_test_proj", "--marker=test-run-1", "--sleep-between=0"],
    env: env,
    stdout: out,
    stderr: err
  )
  assert(rc == 0, "execute exit code should be 0, got #{rc}: #{err.string} / #{out.string}")
  assert(!out.string.include?("super-secret-qa-key"), "API key leaked in execute report!")

  report = JSON.parse(out.string)
  assert(report["sdk_version"] == "2.0.2", "expected SDK 2.0.2, got #{report['sdk_version']}")
  assert(report["results"].length == 4, "expected 4 verified launches")
  assert(report["results"].all? { |r| r["status"] == "verified" && r["launch_id"].is_a?(Integer) }, "all launches verified with numeric IDs")

  l1, l2, l3, l4 = report["results"].map { |r| r["verified_get"] }
  assert(l1.dig("statistics", "executions") == { "total" => 10, "passed" => 9, "failed" => 1 }, "L1 stats mismatch: #{l1['statistics']}")
  assert(l2.dig("statistics", "executions") == { "total" => 10, "passed" => 8, "failed" => 2 }, "L2 stats mismatch: #{l2['statistics']}")
  assert(l3["mode"] == "DEBUG" && l3.dig("statistics", "executions") == { "total" => 10, "passed" => 10 }, "L3 mismatch")
  assert(l4["mode"] == "DEFAULT" && l4["attributes"].any? { |a| a["key"] == "pf.run_type" && a["value"] == "adhoc" }, "L4 mismatch")

  puts "seeder_test: ALL PASS (SDK 2.0.2 dry-run, guardrail, L1-L4 sync ingest & GET verify)"
ensure
  mock.stop
end
