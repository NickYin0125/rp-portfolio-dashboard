#!/usr/bin/env python3
"""Reference implementation of the Portfolio "Latest Qualified Execution" rules.

Discovery artefact only: stdlib, no network, no credentials. It consumes launch
objects shaped like ReportPortal 5.15.6 `GET /api/v1/{project}/launch` rows
(fields observed live: id, uuid, name, number, status, mode, rerun, hasRetries,
startTime, endTime, statistics.executions, attributes[{key,value}]).

Run:  python3 -I tools/latest_rules.py fixtures/acceptance_fixtures.json
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone

CALCULATION_VERSION = "v1-discovery"
COMPLETE = {"PASSED", "FAILED"}
INCOMPLETE = {"INTERRUPTED", "STOPPED", "CANCELLED"}
RUNNING = {"IN_PROGRESS"}
SEVERITY = {"Healthy": 0, "Attention": 1, "Stale": 2, "Critical": 3}


def ts(value):
    return None if value is None else datetime.fromisoformat(value.replace("Z", "+00:00"))


def iso(value):
    return None if value is None else value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def attrs(launch):
    out = {}
    for a in launch.get("attributes") or []:
        key = a.get("key")
        if key and key not in out:  # first value wins; duplicates are reported upstream
            out[key] = a.get("value")
    return out


def counts(e):
    """RP omits zero counters (observed: 'passed,total' with no 'failed')."""
    passed, failed, skipped = (int(e.get(k, 0)) for k in ("passed", "failed", "skipped"))
    total = int(e.get("total", passed + failed + skipped))
    return {"passed": passed, "failed": failed, "skipped": skipped,
            "other": max(total - passed - failed - skipped, 0), "total": total}


def qualifies(launch, stream):
    if launch.get("mode", "DEFAULT") != "DEFAULT":  # DEBUG never qualifies
        return False
    a = attrs(launch)
    if any(a.get(k) != v for k, v in stream["match"].items()):
        return False
    return a.get("pf.run_type") not in set(stream.get("exclude_run_types", []))


def logical_executions(launches, stream):
    """Group several CI launches into one logical execution when the stream
    declares `logical_key` (e.g. multi-worker CI without RP join)."""
    key = stream.get("logical_key")
    groups = {}
    for l in launches:
        gid = attrs(l).get(key) if key else None
        groups.setdefault(gid or f"launch:{l['id']}", []).append(l)
    out = []
    for gid, members in groups.items():
        statuses = {m["status"] for m in members}
        if statuses & RUNNING:
            status = "IN_PROGRESS"
        elif statuses & INCOMPLETE:
            status = "INTERRUPTED"
        elif "FAILED" in statuses:
            status = "FAILED"
        else:
            status = "PASSED"
        c = {"passed": 0, "failed": 0, "skipped": 0, "other": 0, "total": 0}
        for m in members:
            for k, v in counts((m.get("statistics") or {}).get("executions") or {}).items():
                c[k] += v
        ends = [ts(m.get("endTime")) for m in members if m.get("endTime")]
        primary = max(members, key=lambda m: (m.get("endTime") or "", m["startTime"], m["id"]))
        a = attrs(primary)
        out.append({
            "logical_id": gid, "launch_ids": sorted(m["id"] for m in members),
            "launch_id": primary["id"], "launch_name": primary.get("name"),
            "status": status, "counts": c,
            "started_at": min(ts(m["startTime"]) for m in members),
            "finished_at": max(ends) if ends and status not in RUNNING else None,
            "business_date": a.get("pf.business_date"), "cycle_id": a.get("pf.cycle"),
            "scope": a.get(stream.get("scope_key", "pf.scope")),
            "has_retries": any(m.get("hasRetries") for m in members),
            "rerun": any(m.get("rerun") for m in members),
        })
    return out


def pass_rate(c):
    return None if c["total"] == 0 else c["passed"] / c["total"]


def order_key(x):
    # Observed: 383 same-second start collisions and 89 start/end order inversions,
    # so completion time is primary, then start time, then id as a stable tie-break.
    return (x["finished_at"] or datetime.min.replace(tzinfo=timezone.utc), x["started_at"], x["launch_id"])


def evaluate_stream(stream, launches, now, source_ok=True, last_good=None):
    row = {"project_id": stream["project"], "reporting_stream": stream["id"],
           "environment": stream["match"].get("pf.env"), "collected_at": iso(now),
           "provenance": {"query_version": "v1", "calculation_version": CALCULATION_VERSION,
                          "source": "reportportal-api", "pass_rate_policy": "passed / RP executions.total (skipped included, matches native RP UI)",
                          "attempt_policy": "final attempt (RP launch-level statistics)"}}
    if not source_ok:
        row["availability"] = "unavailable"
        row["health"] = {"state": "Unknown", "reasons": ["Source API error for this project; last good snapshot shown if any"]}
        row["last_good"] = last_good
        return row
    row["availability"] = "ok"
    execs = logical_executions([l for l in launches if qualifies(l, stream)], stream)
    running = sorted([e for e in execs if e["status"] in RUNNING], key=lambda e: e["started_at"], reverse=True)
    done = sorted([e for e in execs if e["status"] not in RUNNING], key=order_key, reverse=True)
    reasons, sev = [], "Healthy"

    def flag(state, reason):
        nonlocal sev
        reasons.append(reason)
        if SEVERITY[state] > SEVERITY[sev]:
            sev = state

    row["running"] = ({"launch_id": running[0]["launch_id"], "started_at": iso(running[0]["started_at"])}
                      if running else {"launch_id": None})
    if running:
        reasons.append(f"Run in progress since {iso(running[0]['started_at'])} (not used as result)")
    if not done:
        row.update(latest_completed=None, previous_comparable=None, change_percentage_points=None,
                   freshness={"state": "missing", "expected_within_minutes": stream["cadence_minutes"]})
        row["health"] = {"state": "Unknown", "reasons": reasons + ["No qualified completed run for this stream"]}
        return row

    cur = done[0]
    cur_rate = pass_rate(cur["counts"])
    row["latest_completed"] = {
        "launch_id": cur["launch_id"], "launch_ids": cur["launch_ids"], "launch_name": cur["launch_name"],
        "launch_url": f"{stream['ui_base']}#{stream['project']}/launches/all/{cur['launch_id']}",
        "business_date": cur["business_date"], "cycle_id": cur["cycle_id"], "status": cur["status"].lower(),
        "finished_at": iso(cur["finished_at"]), "counts": cur["counts"], "pass_rate": cur_rate,
        "has_retries": cur["has_retries"], "rerun": cur["rerun"]}

    # Freshness: per-stream cadence + grace, never a global 24h rule.
    age = now - cur["finished_at"]
    due = timedelta(minutes=stream["cadence_minutes"])
    grace = timedelta(minutes=stream.get("grace_minutes", 0))
    fstate = "fresh" if age <= due else ("due" if age <= due + grace else "stale")
    row["freshness"] = {"state": fstate, "age_minutes": int(age.total_seconds() // 60),
                        "expected_within_minutes": stream["cadence_minutes"], "grace_minutes": stream.get("grace_minutes", 0)}
    if fstate == "stale":
        flag("Stale", f"No qualified completion since {iso(cur['finished_at'])} (cadence {stream['cadence_minutes']} min + grace)")

    # Outcome of the latest qualified run. Never substitute an older passing run.
    c = cur["counts"]
    if cur["status"] in INCOMPLETE:
        flag("Critical", f"Latest qualified run {cur['status']}: results are partial")
    elif c["total"] == 0:
        flag("Critical", "Latest qualified run reported zero test cases")
    elif c["failed"] > 0:
        crit = cur_rate is not None and cur_rate < stream.get("critical_pass_rate", 0.9)
        flag("Critical" if crit else "Attention", f"Latest qualified run has {c['failed']} failed of {c['total']}")
    elif cur["status"] == "FAILED":
        flag("Attention", "Launch status FAILED although no test case failed (hooks/setup?)")

    # Previous comparable: same stream (env already partitioned), complete, same scope, non-empty.
    prev = next((e for e in done[1:] if e["status"] in COMPLETE and e["counts"]["total"] > 0
                 and e["scope"] == cur["scope"]), None)
    if prev is None or cur_rate is None or cur["status"] in INCOMPLETE:
        row["previous_comparable"] = None
        row["change_percentage_points"] = None
        reasons.append("No baseline: no previous comparable completed run" if prev is None
                       else "No trend: latest run is incomplete or empty")
    else:
        prev_rate = pass_rate(prev["counts"])
        delta = round((cur_rate - prev_rate) * 100, 3)
        drift = abs(c["total"] - prev["counts"]["total"]) / max(prev["counts"]["total"], 1)
        confident = drift <= stream.get("scope_tolerance", 0.10)
        row["previous_comparable"] = {"launch_id": prev["launch_id"], "pass_rate": prev_rate,
                                      "total": prev["counts"]["total"], "finished_at": iso(prev["finished_at"])}
        row["change_percentage_points"] = delta
        row["change_confidence"] = "normal" if confident else "low"
        if not confident:
            reasons.append(f"Baseline scope differs: total {c['total']} vs {prev['counts']['total']}; delta low confidence")
        if delta <= -stream.get("attention_drop_pp", 2.0):
            flag("Attention", f"Pass rate {delta:+.2f} pp vs previous comparable")
    row["health"] = {"state": sev, "reasons": reasons or ["Latest qualified run passed"]}
    return row


def filter_for_viewer(rows, viewer_projects):
    """Server-side authorization gate: drop rows (and therefore names, counts and
    links) for projects that the viewer is not assigned to in RP."""
    allowed = set(viewer_projects)
    return [r for r in rows if r["project_id"] in allowed]


def main(path):
    with open(path, encoding="utf-8") as fh:
        fx = json.load(fh)
    now = ts(fx["now"])
    results = {}
    for case in fx["cases"]:
        rows = []
        launches = {"@real": fx.get("real_rows"), "@real-edge": fx.get("real_edge_rows")}.get(
            case["launches"], case["launches"]) if isinstance(case["launches"], str) else case["launches"]
        for s in case["streams"]:
            s = {**fx["stream_defaults"], **s}
            ok = s["project"] not in case.get("failing_projects", [])
            rows.append(evaluate_stream(s, launches, now, source_ok=ok,
                                        last_good=case.get("last_good", {}).get(s["project"])))
        if "viewer_projects" in case:
            rows = filter_for_viewer(rows, case["viewer_projects"])
        verdict = []
        for exp in case.get("expect", []):
            row = next((r for r in rows if r["reporting_stream"] == exp["stream"]), None)
            if exp.get("absent"):
                verdict.append(("absent", row is None))
                continue
            for dotted, want in exp["fields"].items():
                got = row
                for part in dotted.split("."):
                    got = None if got is None else got.get(part)
                verdict.append((f"{dotted}={want!r} (got {got!r})", got == want))
        results[case["id"]] = {"title": case["title"], "pass": all(ok for _, ok in verdict),
                               "checks": verdict, "rows": rows}
    for cid, r in results.items():
        print(f"{cid} {'PASS' if r['pass'] else 'FAIL'}  {r['title']}")
        for label, ok in r["checks"]:
            print(f"     {'ok ' if ok else 'BAD'} {label}")
    out = path.replace(".json", ".results.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(results, fh, indent=1, default=str)
    print(f"\nwrote {out}")
    return 0 if all(r["pass"] for r in results.values()) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
