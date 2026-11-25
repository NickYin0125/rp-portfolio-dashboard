# 05 — Data Contract and "Latest Qualified Execution" Rules

Reference implementation: [`tools/latest_rules.py`](tools/latest_rules.py) (stdlib, offline).
Fixtures and results: [`fixtures/acceptance_fixtures.json`](fixtures/acceptance_fixtures.json) → [`fixtures/acceptance_fixtures.results.json`](fixtures/acceptance_fixtures.results.json).

## 1. Normalization contract (CI → launch attributes)

The current data has **none** of the stream dimensions (02 §7). Proposed namespaced keys, set through the SDK's existing `RP_ATTRIBUTES` (comma-separated `key:value`, split on the first `:`, so values must not contain `,`; E1 · EV34):

| Key | Required | Example | Purpose |
|---|---|---|---|
| `pf.stream` | ✔ | `ncd-regression` | Stream partition |
| `pf.env` | ✔ | `sit` | Environment partition (never compare SIT with UAT) |
| `pf.run_type` | ✔ | `regression` · `smoke` · `debug` · `adhoc` · `rerun` | Qualification |
| `pf.scope` | ○ | `full` · `api-smoke` | Comparability of baselines |
| `pf.business_date` | ○ | `2026-11-23` | Business semantics, independent of wall clock |
| `pf.cycle` | ○ | `NCD-EOD-2` | CCD/NCD cycle id |
| `ci.run_id` | ○ | `gl-884213` | Logical execution key if one CI run makes several launches |

```bash
RP_ATTRIBUTES="pf.stream:ncd-regression,pf.env:sit,pf.run_type:regression,pf.scope:full,pf.business_date:2026-11-23,ci.run_id:${CI_PIPELINE_ID}"
RP_LAUNCH_MODE=DEBUG          # developer runs: preferred, natively excluded from /launch (E2 EV19)
RP_CLIENT_JOIN=true           # or RP_LAUNCH_UUID=<CI-owned launch> → one logical launch for N workers
```

No SDK change is needed (E1 · EV34). Launch **names stay free-form**: the portfolio never parses names.

## 2. Stream configuration (portfolio side)

```yaml
streams:
  - id: ncd-regression
    project: posttrade-clearing
    match: { pf.stream: ncd-regression, pf.env: sit }   # AND (filter.has.compositeAttribute, E2 EV36)
    exclude_run_types: [debug, adhoc, rerun]            # client-side (filter.!has unreliable, E2 EV36)
    scope_key: pf.scope
    logical_key: null            # set to ci.run_id only for multi-launch CI without RP join
    cadence_minutes: 1440
    grace_minutes: 120
    critical_pass_rate: 0.90
    attention_drop_pp: 2.0
    scope_tolerance: 0.10        # |Δtotal|/prev_total above this → delta "low confidence"
    team: clearing               # display/filter dimension (portfolio config, not RP data)
```

## 3. Selection policy (validated)

1. **Partition** launches by `project` + `match` (stream + env). Mode `DEBUG` never qualifies.
2. **Qualify**: drop `pf.run_type ∈ exclude_run_types`.
3. **Group** into logical executions by `logical_key` when configured. Status is `IN_PROGRESS` if any member is running, else `INTERRUPTED` if any member is incomplete, else `FAILED` if any failed, else `PASSED`. Counts are summed; `finished_at` is the latest member `endTime`.
4. **Separate** `running` (status `IN_PROGRESS`, newest by start) from **completed** (all others). A running execution never replaces the completed baseline.
5. **Order** completed executions by `(endTime, startTime, id)` descending. This is required because the data shows 89 start/end inversions and 383 same-second starts (E2 · EV25).
6. **Latest qualified completed** = first in that order, **whatever its outcome**. It never falls back to an older passing run.
7. **Previous comparable** = the next completed execution with status `PASSED|FAILED`, `total > 0`, and the **same `pf.scope`**. Environment is already partitioned. If none exists, show *No baseline*.
8. **Incomplete** (`INTERRUPTED|STOPPED|CANCELLED`) or empty latest runs are reported as Critical with no trend delta.
9. **Attempt policy:** use launch-level statistics, which are final attempts. RP counts a retried scenario once (E2 · EV20), and an RP rerun (`RP_RERUN_OF`) updates the same launch. Separate "rerun" launches are excluded by run type in the MVP.
10. **`business_date`** comes only from `pf.business_date` and is never derived from timestamps.

## 4. KPI formulas

| KPI | Formula | Policy label shown in UI |
|---|---|---|
| Pass rate | `passed / executions.total`. RP `total` includes skipped, which matches the RP UI ("Passed 60.00%" for 3/5, E2 · EV24). `null` when total = 0 | "Passed ÷ all executed cases (incl. skipped)" |
| Change | `(rate_latest − rate_prev) × 100` **percentage points**, 3 dp | "pp vs previous comparable run" |
| Aggregate pass rate | `Σpassed / Σtotal` over **counted** streams only (confirmed D2, below) | "Pass rate of the N counted streams · M cases · not a quality score" |
| Result coverage | `in scope → have a current result → arrived on time → counted`; each drop is a named exclusion, so `counted + Σexclusions = in scope` | "16 → 13 → 11 → 10", with every excluded stream listed |
| Counts | `passed, failed, skipped, other = total − p − f − s`; missing counters = 0 (E2 · EV17) | — |

## 5. Health and freshness rules (deterministic; all reasons are shown)

| Order | Condition | State |
|---|---|---|
| — | Project fetch failed | `Unknown` (with last-good age) |
| — | No qualified completed execution | `Unknown` (freshness `missing`) |
| 1 | Latest status `INTERRUPTED`, `STOPPED` or `CANCELLED` | `Critical` |
| 2 | Latest `total = 0` | `Critical` |
| 3 | `failed > 0` and pass rate < `critical_pass_rate` | `Critical` |
| 4 | `failed > 0` (rate ≥ threshold) | `Attention` |
| 5 | Status `FAILED` with `failed = 0` (hook/setup failure) | `Attention` |
| 6 | Change ≤ −`attention_drop_pp` | `Attention` |
| 7 | `now − finished_at > cadence + grace` | `Stale` |
| — | Running present | info reason only |
| — | Baseline `total` differs by more than `scope_tolerance` | info; `change_confidence: low` |

The final state is the most severe triggered rule (`Critical > Stale > Attention > Healthy`). Freshness states are `fresh` (≤ cadence), `due` (≤ cadence + grace), `stale`, and `missing`. Cadence and grace are configured per stream; there is no global 24 h rule. A launch that hangs stays `IN_PROGRESS` until RP's `interruptJobTime` (24 h here, E2 · EV23), so the UI shows "running for Xh".

### 5.1 Confirmed product decisions (2026-11-25)

Confirmed by the product owner as implemented in the prototype. The full rationale and code locations are in [prototype/docs/PRODUCT_DECISIONS.md](prototype/docs/PRODUCT_DECISIONS.md).

| ID | Rule |
|---|---|
| D1 | The calculation keeps the `Unknown` health state. The UI shows it as **Unavailable** (source not answering; figures are a historical snapshot) or **No result** (no qualified run exists) |
| D2 | A stream is **counted** in the aggregate only if (1) the source answers, (2) a qualified run exists, (3) it arrived within cadence + grace (`fresh` or `due`), and (4) it is complete (`PASSED`/`FAILED`, total > 0). The first failing condition is its single exclusion reason. Overdue-but-passing results and interrupted runs are excluded |
| D3 | Freshness **On time** means "arrived within cadence + grace" only; it says nothing about completeness |
| D4 | Investigation order: Critical > Attention > Stale > Unavailable > No result > Healthy; then current before overdue, more failed cases, larger drop, name. No business-criticality weighting |
| D5 | Like-for-like portfolio change uses counted streams whose previous comparable run has the same scope |
| D6 | Team, project, environment, stream, freshness and search set the scope for everything. State and coverage filters narrow the table only |
| D7 | During a source outage the drill-down opens the **last known run**, named, with its capture time. The overview shows "—" for its figures |
| D8 | Pass rate denominator includes skipped cases, matching the native ReportPortal UI |

### 5.2 Approved project roll-up (2026-11-25)

Approved by the product owner as implemented in the prototype (P1–P7 in iteration 3; P1a, P3a and P7a replaced P1, P3 and P7 in iteration 4). These rules are built only from the stream-level rules above; full text is in [prototype/docs/PRODUCT_DECISIONS.md](prototype/docs/PRODUCT_DECISIONS.md).

| ID | Rule |
|---|---|
| P1a | Three separate signals that may overlap but never merge: **test quality** (failed test cases in a counted run; not proof of a product defect), **execution reliability** (interrupted, stopped or cancelled run; failed launch with no failed case; no cases reported) and **reporting confidence** (the D2 bucket). Stream health and freshness are unchanged. Replaces P1 |
| P2 | Project status: **Management action** (`attention`) if any stream is Critical or Attention; else **Reporting follow-up** (`gaps`) if any stream lacks current evidence; else **On track** (`ontrack`) |
| P3a | Project counts are reported separately from stream counts: management action + reporting follow-up (lower priority) + on track = all projects, with the number of action projects carrying each signal (may overlap). Replaces P3 |
| P4 | Project quality and pass rate use only counted streams and always show coverage; no counted stream means "No current evidence" and no pass rate |
| P5 | Project change is the like-for-like change (D5) over counted streams with same-scope baselines, plus the number of streams that went down |
| P6 | Project order: status, then the D4 order of the project's most urgent stream, then number of issues, then name; no business-criticality weighting |
| P7a | Recommended action is a deterministic phrase from the primary issue (the most urgent stream's first issue), naming the responsible team; no owners, deadlines, acknowledgements or ticket states are invented. It is a suggestion, not a workflow. Replaces P7 |

Department name, project membership and team ownership are portfolio configuration, not ReportPortal data.

## 6. Snapshot contract (revised)

```yaml
portfolio_snapshot:
  project_id: posttrade-clearing            # observed (RP project name)
  reporting_stream: ncd-regression          # config
  environment: sit                          # inferred from pf.env (absent today)
  collected_at: "2026-11-24T20:00:00Z"
  availability: ok | unavailable
  latest_completed:
    launch_id: 101                          # observed field `id`
    launch_ids: [101]                       # >1 only for logical_key grouping
    launch_name: "…"                        # observed (free-form, display only)
    launch_url: "http://rp-2607.localhost:18080/ui/#posttrade-clearing/launches/all/101"  # verified route (E2 EV24), 5.15.x only
    business_date: "2026-11-23"             # pf.business_date (absent today)
    cycle_id: "NCD-EOD-2"                   # pf.cycle (absent today)
    status: failed                          # observed `status`, lower-cased
    finished_at: "2026-11-24T18:00:00Z"     # observed `endTime`
    counts: {passed: 412, failed: 8, skipped: 0, other: 0, total: 420}   # observed statistics.executions
    pass_rate: 0.98095
    has_retries: false                      # observed
    rerun: false                            # observed
  running: {launch_id: null}
  previous_comparable: {launch_id: 100, pass_rate: 0.9881, total: 420, finished_at: "…"}
  change_percentage_points: -0.714
  change_confidence: normal | low
  freshness: {state: fresh, age_minutes: 120, expected_within_minutes: 1440, grace_minutes: 120}
  health: {state: Attention, reasons: ["Latest qualified run has 8 failed of 420"]}
  provenance:
    query_version: v1
    calculation_version: v1-discovery
    source: reportportal-api
    rp_version: "5.15.6"                    # from /api/info
    pass_rate_policy: "passed / RP executions.total (skipped included, matches native RP UI)"
    attempt_policy: "final attempt (RP launch-level statistics)"
```

## 7. Scenario validation (offline logic; **not** E3/E4)

`python3 -I tools/latest_rules.py fixtures/acceptance_fixtures.json`. The run on 2026-11-24 gave **15/15 PASS**:

| ID | Scenario | Result | Key output |
|---|---|---|---|
| P01 | Regression fails 18:00, debug passes 19:00 (both `pf.run_type=debug` and `mode=DEBUG`) | PASS | latest = 101 failed, Attention, −0.714 pp |
| P02 | Formal run in progress | PASS | running = 201, latest completed = 200 |
| P03 | No run within cadence | PASS | Stale, last 2026-11-22T10:00Z |
| P04 | Viewer lacks Project X | PASS | X row absent (BFF filter) |
| P05 | One project 5xx | PASS | that project `unavailable/Unknown`, others OK |
| P06 | 3 worker launches, one CI run | PASS | one execution, total 300, failed 1 |
| P07 | Rerun/retry | PASS | final-attempt counts, flags shown |
| P08 | Business date across midnight | PASS | business_date 2026-11-23, finished 2026-11-24T16:40Z |
| P09 | Previous run in UAT / smoke scope | PASS | no baseline, no delta |
| P10 | Authorization revoked | PASS | row absent |
| P11 | Latest fails, older passes | PASS | latest = 1101, Critical, −60 pp |
| P12 | No previous run | PASS | "No baseline" |
| R1 | **Real rp-2607 rows** with the real contract | PASS | `Unknown / missing`: nothing qualifies today (no `pf.*`) |
| R2 | Real rows, catch-all shape test | PASS | omitted counters → 0; stale; low-confidence delta |
| R3 | Real empty-stats + INTERRUPTED rows | PASS | total 0, pass rate null, Critical |

P04 and P10 here validate only the **filter logic**. Live RP permission behaviour for non-admins remains **BLOCKED** (01 §7) and is PoC gate G1.
