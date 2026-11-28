#!/usr/bin/env ruby
# frozen_string_literal: true

# Reproducible Option B pilot stream QA seeder using Ruby SDK 2.0.2.
#
# Safety invariants:
# - Dry run by default (prints plan with redacted credentials; performs zero writes).
# - Live writes require BOTH `--execute` AND `--allow-project=<project>` matching RP_PROJECT.
# - Uses synchronous SDK 2.0.2 reporting (`reporting_async: false`) and disables debug curl output.
# - Attaches a unique `pf.seed_run:<marker>` attribute per execution and verifies each Launch via
#   GET `/api/v1/{project}/launch/uuid/{uuid}` before marking a step complete.
# - Never prints or writes `RP_API_KEY`, and never auto-deletes shared project data.

require "json"
require "optparse"
require "securerandom"
require "time"

SDK_LIB = ENV.fetch("RP_SDK_LIB", "/Users/nick/Documents/crr-2.0.2/lib")
$LOAD_PATH.unshift(SDK_LIB) if File.directory?(SDK_LIB) && !$LOAD_PATH.include?(SDK_LIB)
require "reportportal_cucumber"

module PilotSeeder
  DEFAULT_STREAM = "ccd-regression"
  DEFAULT_ENV = "sit"
  DEFAULT_SCOPE = "full"

  def self.build_plan(scenarios:, steps:, stream:, env_name:, scope:, marker:)
    scale = scenarios / 10
    catalog = {
      "L1" => {
        step: "L1",
        mode: "DEFAULT",
        run_type: "regression",
        total: scenarios,
        passed: 9 * scale,
        failed: 1 * scale,
        expected_status: "FAILED",
        expected_note: "Latest = L1, 90.0%. No comparable baseline yet."
      },
      "L2" => {
        step: "L2",
        mode: "DEFAULT",
        run_type: "regression",
        total: scenarios,
        passed: 8 * scale,
        failed: 2 * scale,
        expected_status: "FAILED",
        expected_note: "Latest = L2, baseline = L1, 80.0%, -10.0 pp, Critical."
      },
      "L3" => {
        step: "L3",
        mode: "DEBUG",
        run_type: "debug",
        total: scenarios,
        passed: scenarios,
        failed: 0,
        expected_status: "PASSED",
        expected_note: "Newer DEBUG mode launch. Latest remains L2."
      },
      "L4" => {
        step: "L4",
        mode: "DEFAULT",
        run_type: "adhoc",
        total: scenarios,
        passed: scenarios,
        failed: 0,
        expected_status: "PASSED",
        expected_note: "Newer DEFAULT adhoc launch. Latest remains L2 (proves application qualification)."
      },
      "L5_RUNNING" => {
        step: "L5_RUNNING",
        mode: "DEFAULT",
        run_type: "regression",
        total: scenarios,
        passed: scenarios - 1,
        failed: 1,
        expected_status: "FAILED",
        hold_open: true,
        expected_note: "Running transition: held IN_PROGRESS alongside L2, then finished."
      }
    }

    steps.map do |code|
      spec = catalog[code]
      raise ArgumentError, "Unknown seed step: #{code} (valid: #{catalog.keys.join(', ')})" unless spec

      attrs = [
        { "key" => "pf.stream", "value" => stream },
        { "key" => "pf.env", "value" => env_name },
        { "key" => "pf.run_type", "value" => spec[:run_type] },
        { "key" => "pf.scope", "value" => scope },
        { "key" => "pf.seed_run", "value" => marker },
        { "key" => "pf.seed_step", "value" => code }
      ]
      spec.merge(
        launch_name: "pilot-#{stream}-#{env_name}-#{code.downcase}-#{marker}",
        attributes: attrs
      )
    end
  end

  def self.poll_launch(api:, uuid:, expected_total:, expect_finished:, timeout_s: 15, interval_s: 0.4)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + timeout_s
    last_body = nil
    loop do
      body = api.launch_by_uuid(uuid: uuid)
      if body.is_a?(Hash)
        last_body = body
        execs = body.dig("statistics", "executions") || {}
        total = execs["total"].to_i
        finished_ok = !expect_finished || !body["endTime"].nil?
        return body if finished_ok && total == expected_total
      end
      break if Process.clock_gettime(Process::CLOCK_MONOTONIC) >= deadline

      sleep(interval_s)
    end
    last_body
  end

  def self.sanitize_launch_get(body)
    return nil unless body.is_a?(Hash)

    {
      "id" => body["id"],
      "uuid" => body["uuid"],
      "name" => body["name"],
      "number" => body["number"],
      "status" => body["status"],
      "mode" => body["mode"],
      "startTime" => body["startTime"],
      "endTime" => body["endTime"],
      "statistics" => body["statistics"],
      "attributes" => body["attributes"]
    }
  end

  def self.seed_one(api:, spec:, marker:, hold_seconds: 0)
    started_at = Time.now.utc
    local_launch_uuid = SecureRandom.uuid
    launch_uuid = nil
    suite_uuid = nil

    begin
      launch_uuid = api.start_launch(
        name: spec[:launch_name],
        start_time: started_at,
        description: "Option B pilot seed #{spec[:step]} (#{marker})",
        attributes: spec[:attributes],
        mode: spec[:mode],
        rerun: false,
        rerun_of: nil,
        uuid: local_launch_uuid
      )

      suite_start = Time.now.utc
      suite_uuid = api.start_item(
        name: "Feature: Pilot #{spec[:step]} regression suite",
        start_time: suite_start,
        type: "SUITE",
        launch_uuid: launch_uuid,
        has_stats: true,
        uuid: SecureRandom.uuid
      )

      spec[:total].times do |idx|
        scenario_num = idx + 1
        outcome = scenario_num <= spec[:passed] ? "passed" : "failed"
        code_ref = "features/pilot_ccd_regression.feature:#{10 + scenario_num}"
        tc_id = ReportportalCucumber::Service::PayloadBuilder.build_test_case_id(
          explicit_id: "pilot-ccd-scenario-#{format('%02d', scenario_num)}",
          code_ref: code_ref
        )
        uniq_id = ReportportalCucumber::Service::PayloadBuilder.build_unique_id(code_ref: code_ref)

        item_start = Time.now.utc
        item_uuid = api.start_item(
          name: "Pilot scenario #{format('%02d', scenario_num)}",
          start_time: item_start,
          type: "STEP",
          launch_uuid: launch_uuid,
          parent_uuid: suite_uuid,
          code_ref: code_ref,
          has_stats: true,
          uuid: SecureRandom.uuid,
          test_case_id: tc_id,
          unique_id: uniq_id
        )

        # Hold open right before finishing the final scenario when testing IN_PROGRESS visibility.
        if spec[:hold_open] && hold_seconds.positive? && scenario_num == spec[:total]
          sleep(hold_seconds)
        end

        api.finish_item(
          item_uuid: item_uuid,
          launch_uuid: launch_uuid,
          end_time: Time.now.utc,
          status: outcome
        )
      end

      suite_status = spec[:failed].positive? ? "failed" : "passed"
      api.finish_item(
        item_uuid: suite_uuid,
        launch_uuid: launch_uuid,
        end_time: Time.now.utc,
        status: suite_status
      )

      launch_status = spec[:failed].positive? ? "failed" : "passed"
      api.finish_launch(
        launch_uuid: launch_uuid,
        end_time: Time.now.utc,
        status: launch_status
      )

      verified = poll_launch(
        api: api,
        uuid: launch_uuid,
        expected_total: spec[:total],
        expect_finished: true
      )
      execs = verified.is_a?(Hash) ? (verified.dig("statistics", "executions") || {}) : {}
      if verified.nil? || execs["total"].to_i != spec[:total] || execs["passed"].to_i != spec[:passed] || execs["failed"].to_i != spec[:failed]
        raise "Server GET verification mismatch for #{spec[:step]} (uuid=#{launch_uuid}): got executions=#{execs.inspect}"
      end

      {
        "step" => spec[:step],
        "status" => "verified",
        "launch_uuid" => launch_uuid,
        "launch_id" => verified["id"],
        "verified_get" => sanitize_launch_get(verified)
      }
    rescue StandardError => e
      {
        "step" => spec[:step],
        "status" => "error",
        "launch_uuid" => launch_uuid,
        "suite_uuid" => suite_uuid,
        "error" => "#{e.class}: #{e.message}"
      }
    end
  end

  def self.run(argv = ARGV, env: ENV, stdout: $stdout, stderr: $stderr)
    options = {
      execute: false,
      allow_project: nil,
      steps: %w[L1 L2 L3 L4],
      scenarios: 10,
      stream: DEFAULT_STREAM,
      env_name: DEFAULT_ENV,
      scope: DEFAULT_SCOPE,
      marker: "seed-#{Time.now.utc.strftime('%Y%m%dT%H%M%SZ')}-#{SecureRandom.hex(3)}",
      hold_seconds: 0,
      sleep_between: 1.2,
      report_path: nil
    }

    parser = OptionParser.new do |opts|
      opts.banner = "Usage: seed_pilot_stream.rb [options] (dry run by default)"
      opts.on("--execute", "Perform live writes against RP_ENDPOINT/RP_PROJECT") { options[:execute] = true }
      opts.on("--allow-project=PROJECT", "Explicitly authorize target ReportPortal project key (must match RP_PROJECT)") { |v| options[:allow_project] = v.strip }
      opts.on("--steps=LIST", "Comma-separated steps (default: L1,L2,L3,L4; optional: L5_RUNNING)") { |v| options[:steps] = v.split(",").map(&:strip).reject(&:empty?) }
      opts.on("--scenarios=N", Integer, "Scenarios per launch, multiple of 10 (default: 10)") { |v| options[:scenarios] = v }
      opts.on("--stream=NAME", "pf.stream value (default: ccd-regression)") { |v| options[:stream] = v.strip }
      opts.on("--env=NAME", "pf.env value (default: sit)") { |v| options[:env_name] = v.strip }
      opts.on("--scope=NAME", "pf.scope value (default: full)") { |v| options[:scope] = v.strip }
      opts.on("--marker=ID", "Explicit dataset marker (default: auto-generated UTC timestamp + hex)") { |v| options[:marker] = v.strip }
      opts.on("--hold-seconds=SEC", Integer, "Seconds to hold L5_RUNNING open before finishing (default: 0)") { |v| options[:hold_seconds] = v }
      opts.on("--sleep-between=SEC", Float, "Seconds between sequential launches for clear endTime ordering (default: 1.2)") { |v| options[:sleep_between] = v }
      opts.on("--report=PATH", "Write sanitized JSON report to PATH") { |v| options[:report_path] = v }
    end
    parser.parse!(argv)

    unless options[:scenarios] >= 10 && (options[:scenarios] % 10).zero?
      stderr.puts "ERROR: --scenarios must be a positive multiple of 10 (got #{options[:scenarios]})"
      return 2
    end

    endpoint = env["RP_ENDPOINT"]&.strip
    project = env["RP_PROJECT"]&.strip
    api_key = env["RP_API_KEY"]&.strip

    plan = build_plan(
      scenarios: options[:scenarios],
      steps: options[:steps],
      stream: options[:stream],
      env_name: options[:env_name],
      scope: options[:scope],
      marker: options[:marker]
    )

    summary = {
      "mode" => options[:execute] ? "execute" : "dry-run",
      "sdk_version" => ReportportalCucumber::VERSION,
      "endpoint" => endpoint || "<unset RP_ENDPOINT>",
      "project" => project || "<unset RP_PROJECT>",
      "api_key" => api_key && !api_key.empty? ? "<redacted>" : "<unset RP_API_KEY>",
      "dataset_marker" => options[:marker],
      "scenarios_per_launch" => options[:scenarios],
      "plan" => plan.map do |p|
        {
          "step" => p[:step],
          "launch_name" => p[:launch_name],
          "mode" => p[:mode],
          "run_type" => p[:run_type],
          "total" => p[:total],
          "passed" => p[:passed],
          "failed" => p[:failed],
          "attributes" => p[:attributes],
          "expected" => p[:expected_note]
        }
      end
    }

    unless options[:execute]
      output = JSON.pretty_generate(summary)
      stdout.puts(output)
      File.write(options[:report_path], "#{output}\n") if options[:report_path]
      return 0
    end

    missing = []
    missing << "RP_ENDPOINT" if endpoint.nil? || endpoint.empty?
    missing << "RP_PROJECT" if project.nil? || project.empty?
    missing << "RP_API_KEY" if api_key.nil? || api_key.empty?
    unless missing.empty?
      stderr.puts "ERROR: Missing required environment variable(s) for --execute: #{missing.join(', ')}"
      return 2
    end

    if options[:allow_project].nil? || options[:allow_project] != project
      stderr.puts "ERROR: Refusing to write without matching --allow-project=#{project}"
      return 2
    end

    config = ReportportalCucumber::Config.new(
      endpoint: endpoint,
      project: project,
      api_key: api_key,
      reporting_async: false,
      debug_curl_mode: false,
      fail_on_reporting_error: true,
      retry_attempts: 2
    )
    api = ReportportalCucumber::ReportPortal::API.new(config: config)

    results = []
    plan.each_with_index do |spec, idx|
      sleep(options[:sleep_between]) if idx.positive? && options[:sleep_between].positive?
      res = seed_one(api: api, spec: spec, marker: options[:marker], hold_seconds: options[:hold_seconds])
      results << res
      break if res["status"] != "verified"
    end

    report = summary.merge("completed_at" => Time.now.utc.iso8601, "results" => results)
    output = JSON.pretty_generate(report)
    stdout.puts(output)
    File.write(options[:report_path], "#{output}\n") if options[:report_path]
    results.all? { |r| r["status"] == "verified" } ? 0 : 1
  end
end

exit(PilotSeeder.run(ARGV)) if __FILE__ == $PROGRAM_NAME
