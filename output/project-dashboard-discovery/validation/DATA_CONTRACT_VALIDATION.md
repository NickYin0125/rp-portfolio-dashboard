# Project Dashboard — Engineering Data Contract Validation (`DC-01`–`DC-08`)

- **Validation Date:** 2026-11-28
- **Target Sandbox Environment:** ReportPortal **`5.15.6`** (`http://rp-2607.localhost:18080`, PostgreSQL `18.6`, OpenSearch `3.9.0`, `service-auto-analyzer 5.15.6`)
- **Authorized Sandbox Project:** `nick_personal` (`projectId: 4`, `entryType: PERSONAL`, viewer `nick` with role `PROJECT_MANAGER`, explicitly authorized; **0** pre-existing launches)
- **Isolation Verified:** Protected Portfolio projects completely untouched — `clearing` (`22`), `risk` (`18`), `trading` (`21`) launches unchanged; Portfolio `0.3.0-rc2` production code and Helm Revision `5` untouched (`DIFF_SHA` unchanged).
- **Reproducible Artifacts:**
  - Seed & Verifier CLI: [seed_engineering_validation.mjs](seed_engineering_validation.mjs) (`--dry-run` / `--live` / `--verify`, native RP REST only, zero Cucumber dependency, zero hardcoded tokens)
  - Independent Expected Manifest: [EXPECTED_ANALYTICS.json](EXPECTED_ANALYTICS.json)

---

## 1. Seeded Validation Dataset Summary (`eng-val-20261128-v1`)

14 deterministic launches (`launchId` `4155`–`4168`, **`6,350` statistical leaf test cases**, plus structural containers, hooks, nested steps, retry attempt rows, error logs, and 2 custom defect subtypes) seeded into `nick_personal` in `141.1 s`:

| Launches | Role & Scope | Cases / Launch | Live RP `launchId` | Native RP `statistics.executions` | `hasRetries` |
|---|---|---:|---|---|---|
| **`L01`–`L06`** | Historical qualified (`core-platform` / `sit` / `regression` / `core-full`) | `500` each (`3,000`) | `4155`–`4160` | Exact `500` each (`18`–`26` failed) | `false` |
| **`L07`** | Previous comparable qualified baseline (`core-full`) | `500` | `4161` | `total: 500, passed: 474, failed: 22, skipped: 4` (`94.80%`) | **`true`** |
| **`L08`** | Current qualified latest (`core-full`, dynamic CI name) | `500` | `4162` | `total: 500, passed: 468, failed: 28, skipped: 4` (`93.60%`, `−1.20 pp`) | **`true`** |
| **`L09`** | Interrupted / incomplete (`core-full`, `status: INTERRUPTED`) | `120` | `4163` | `total: 120, passed: 110, failed: 10` *(6 failed + 4 interrupted)* | `false` |
| **`L10`** | Diagnostic `adhoc` (`core-full`, reuses failing `L08` IDs passing) | `40` | `4164` | `total: 40, passed: 40` | `false` |
| **`L11`** | Diagnostic `debug` (`smoke-fast`) | `30` | `4165` | `total: 30, passed: 30` | `false` |
| **`L12`–`L13`** | Secondary qualified scope (`smoke-fast`) | `80` each (`160`) | `4166`–`4167` | `L12: 80/80`; `L13: 76/80, 4 failed` | `false` |
| **`L14`** | Dedicated bounded-pagination launch (`scale-benchmark` / `scale-2000`) | `2,000` | `4168` | `total: 2000, passed: 1880, failed: 100, skipped: 20` | `false` |

**Custom Defect Subtypes Created & Verified in `nick_personal` (`GET /api/v1/project/nick_personal`):**
- `PRODUCT_BUG`: `Data Feed Defect` (`shortName: "DF"`, live locator `pb_1iupyg844155u`) — `4` items in `L08`, rolled up inside `product_bug.total = 9` (`pb001: 5` + `pb_1iupyg844155u: 4`).
- `SYSTEM_ISSUE`: `Env Instability` (`shortName: "EI"`, live locator `si_qe3uv7i7qsmd`) — `2` items in `L08`, rolled up inside `system_issue.total = 4` (`si001: 2` + `si_qe3uv7i7qsmd: 2`).

---

## 2. Critical Data Contract Validation Results (`DC-01`–`DC-08`)

### DC-01 — Statistical Test Item Selection (**VERIFIED WITH CRITICAL CONSTRAINTS**)

Reconciled `L08` (`launchId: 4162`, native `launch.statistics.executions.total = 500`) across every structural reporting pattern:

| Query / Filter on `L08` | Returned Items | Delta vs. Native `500` | Root Cause Proven Live |
|---|---:|---:|---|
| `GET /item?filter.eq.launchId=4162` (unfiltered) | `538` | `+38` | Includes `11` `SUITE`s, `2` `TEST` containers, `1` empty `SUITE`, `4` hooks (`hasStats=false`), `20` nested non-stat sub-steps (`hasStats=false`). |
| `+ filter.eq.hasStats=true` | `514` | `+14` | Excludes hooks & nested sub-steps, but retains `11` populated `SUITE`s + `2` `TEST` containers + `1` empty `SUITE`. |
| `+ filter.eq.hasStats=true&filter.eq.hasChildren=false` | **`501`** | **`+1`** | **PROVEN INSUFFICIENT:** Leaks `Suite: Empty Container Zero Children` (`id: 38389`, `type: "SUITE"`, `hasStats: true`, `hasChildren: false`, **`statistics.executions: {}`**)! |
| `+ filter.eq.hasStats=true&filter.eq.status=FAILED` (no `hasChildren=false`) | **`36`** | **`+8`** | Leaks `8` failed parent `SUITE`s alongside the `28` failed leaf tests (`L14` leaked `8` suites → `108` vs `100`). |
| `+ hasStats=true&hasChildren=false` **AND** `(statistics.executions.total === 1)` | **`500`** | **`0`** | **Exact 1:1 reconciliation** with native `launch.statistics.executions` (`468 PASSED`, `28 FAILED`, `4 SKIPPED`). |

**Additional `DC-01` Findings Verified Live:**
1. **Nested non-statistical sub-steps (`10` parents × `2` `hasStats=false` children):** RP `5.15.6` marks all `10` parents as `hasStats: true, hasChildren: false, hasNestedSteps: true` (`0` missed by `hasChildren=false`).
2. **3-level hierarchy (`SUITE → TEST → STEP`):** Intermediate `TEST` containers report `hasStats: true, hasChildren: true` and are cleanly excluded by `hasChildren=false` + `execTotal === 1`.
3. **Interrupted items (`L09`, `launchId: 4163`):** Leaf items are `110 PASSED`, `6 FAILED`, **`4 INTERRUPTED`**, yet native `L09.statistics.executions` reports `total: 120, passed: 110, failed: 10` — confirming RP folds `INTERRUPTED` leaf items into `executions.failed`.
4. **Skipped items auto-assigned `to_investigate` (`ti001`):** In `L08`, all `4` `SKIPPED` items (`eng-val-skip-01..04`) were automatically assigned `issue: { issueType: "ti001" }` by RP `5.15.6` when finished without `NOT_ISSUE`. Consequently, `L08.statistics.defects` sums to **`32`** (`ti001: 15`, `pb: 9`, `si: 4`, `ab: 2`, `nd: 2`) while `executions.failed` is **`28`**, and `filter.eq.issueType=ti001` returns **`15`** items (`11 FAILED + 4 SKIPPED`).

> **Mandatory Implementation Constraint (`DC-01`):**
> Never assume `hasStats=true&hasChildren=false` alone equals statistical leaf tests. BFF must query `filter.eq.hasStats=true&filter.eq.hasChildren=false`, retain only items with `(item.statistics?.executions?.total ?? 0) === 1` (excluding empty containers with `{}` stats), reconcile total against `launch.statistics.executions.total` (flagging any drift), and distinguish `FAILED` vs `SKIPPED` items in Triage Progress denominators (`defects total` vs `failed executions`).

---

### DC-02 — Test Identity Reconciliation (**VERIFIED — 32-BIT HASH COLLISION & PROVENANCE LIMIT PROVEN LIVE**)

| Test Scenario in `L07` / `L08` | Observed Live on RP `5.15.6` | Verified Contract Implication |
|---|---|---|
| **32-bit `testCaseHash` collision** (`eng-val-hashcoll-Aa` `PASSED` vs `eng-val-hashcoll-BB` `FAILED`) | Both items (`id: 38476`, `38477`) received **identical `testCaseHash = -1021552040`**. Calling `GET /item/history?filter.eq.id=38476` returned **`historyOnAaPollutedByBB: true`** (`["eng-val-hashcoll-Aa", "eng-val-hashcoll-BB"]`)! | **Critical:** Never join solely on 32-bit `testCaseHash`, and **always post-filter native `/item/history` `resources[]` by exact `testCaseId`** when non-null! |
| **Duplicate explicit `testCaseId` across parameterized rows** (`eng-val-dup-param-id`, `USD` `PASSED` vs `EUR` `FAILED`) | Both items (`id: 38472`, `38473`) share identical `testCaseId` and `testCaseHash = -2038738268` despite distinct `parameters[]` (`cardinality = 2`). | RP Tier 1 explicit `testCaseId` ignores `parameters[]`. Cardinality `> 1` within a launch must be classified as **`Ambiguous / Duplicate`**, never silently overwritten in a `Map`. |
| **Duplicate explicit `testCaseId` non-parameterized** (`eng-val-dup-plain-id`) | Cardinality `= 2` (`id: 38474`, `38475`, shared hash `-1345409977`). | Same ambiguity guard required. |
| **Missing `testCaseId` + `codeRef` + `parameters` (Tier 2)** (`10` items) | RP populated `item.testCaseId = "tests/margin/fx_haircut_test.py::test_haircut_matrix[USD,T+0]"` (`10` distinct hashes!). | **Proven:** You **cannot** infer reporter-explicit identity provenance from `item.testCaseId != null` alone, because RP writes synthesized Tier 2 `codeRef[params]` strings directly into `testCaseId`! |
| **Tier 2 `codeRef` line shift (`:110` → `:118`)** & **Tier 3 suite rename** (`v1` → `v2`, `testCaseId: null`) | Both produced `tier2CodeRefLineShiftSplitsHash: true` and `tier3SuiteRenameSplitsHash: true` (`tier3AutoHashHasNullTestCaseId: true`). | Identity shifts surface as `Absent` + `Candidate-only / Unknown history`; never guess fuzzy name joins. |

> **Mandatory Implementation Constraint (`DC-02`):**
> Use canonical join key: `exact testCaseId` (when non-null and unique within launch) → else `testCaseHash` (when `testCaseId` is null and unique within launch); mark any key with within-launch cardinality `> 1` as **`Ambiguous / Duplicate`**. Never claim "explicit reporter ID" merely because `testCaseId` is populated; treat identity provenance as `present (exact string)` vs `null (auto-hash only)` unless explicitly declared by project metadata.

---

### DC-03 — Failure Lifecycle (**VERIFIED — 100% EXACT RECONCILIATION**)

Reconciled `L07` (`4161`) → `L08` (`4162`) using the `DC-02` exact-key contract + qualified `L01`–`L07` history:

| Lifecycle State | Independent Expected (`EXPECTED_ANALYTICS.json`) | Live Observed on `nick_personal` | Match |
|---|---:|---:|---|
| `Passed → Failed` (Confirmed new regression) | `6` | **`6`** | Exact |
| `Persistent failure` (`12` stable + `1` hash-collision `BB`) | `13` | **`13`** | Exact |
| `Recovered` (`Failed → Passed`) | `6` | **`6`** | Exact |
| `Reintroduced` (`F → P → F` across `L01..L08`) | `4` | **`4`** | Exact |
| `Candidate-only failure` (Absent in `L01..L07` → `FAILED` in `L08`) | `2` | **`2`** | Exact *(never misclassified as regression)* |
| `Unknown history` (Identity-broken failing cases: line-shift + suite-rename) | `2` | **`2`** | Exact |
| `Ambiguous / Duplicate failure` (`eng-val-dup-param-id` `EUR`) | `1` | **`1`** | Exact |
| `Absent` (Present in `L07`, missing in `L08`) | `4` | **`4`** | Exact |
| `Added passing` (New in `L08`, `PASSED`) | `2` | **`2`** | Exact |
| **Total `FAILED` in `L08` reconciled** (`6+13+4+2+2+1`) | **`28`** | **`28`** | **Exact** |

*(Note: In production where the BFF does not know a priori whether a previously unseen failing `testCaseId` is a newly added test or a renamed/line-shifted test, both surface safely as **`Candidate-only / No prior matching history`** — NEVER as a confirmed `Passed → Failed` regression — with optional secondary heuristic hint only when `testCaseId` is null or carries a `:line` suffix.)*

---

### DC-04 — Historical Cohort Completeness (**VERIFIED**)

Probed `eng-val-persist-01` (fails in `L01..L08`, interrupted in `L09`, passes in `L10` ad-hoc):

| Probe | Requested Depth | Raw RP Returned | Eligible Qualified (`L01..L08`) | Finding |
|---|---:|---:|---:|---|
| `GET /item/history?filter.eq.id=<L10>&historyDepth=15&type=table` | `15` | `10` (`L10, L09, L08..L01`) | **`8`** | `type=table` mixes `L10` (`adhoc` `PASSED`) and `L09` (`INTERRUPTED`) into history! |
| `GET /item/history?filter.eq.id=<L08>&historyDepth=15&type=line` | `15` | **`1`** (`L08` only) | `1` | `type=line` collapses to 1 run under dynamic CI launch names (`build-20261127-r8`). |
| `GET /item/history?filter.eq.id=<L08>&historyDepth=31&type=table` | `31` | **`HTTP 409`** | — | Hard RP server cap `1..30` (`errorCode 40030`). |

> **Mandatory Implementation Constraint (`DC-04`):**
> Always return explicit cohort completeness metadata on historical views: `{ requestedDepth, serverDepthCap: 30, eligibleCohortLaunches, observedQualifiedRuns, excludedDiagnosticOrInterruptedCount }`. Never report "0% failure rate" or "1/1 runs" without disclosing how many eligible launches were actually observed.

---

### DC-05 — Attribute-Driven Analysis (**VERIFIED WITH API ENDPOINT CORRECTION**)

| Probe on `L08` (`launchId: 4162`) | Live Result | Finding |
|---|---|---|
| `GET /item/attribute/keys?launch=4162&filter.cnt.attributeKey=` | `200` (`77–184 ms`): **`["component","layer","priority","tier"]`** | **Cleanly separates item-level keys from launch-level keys** (`pf.*`, `release` excluded!). |
| `GET /item/step/attribute/keys?launch=4162&filter.cnt.attributeKey=` | `200` (`11–19 ms`): **`[]`** | **Correction to prior assumption:** `/item/step/attribute/keys` inspects only non-statistical nested sub-steps (`hasStats=false`), NOT statistical test items! Use `/item/attribute/keys?launch={id}`. |
| `GET /item/attribute/values?launch=4162&filter.eq.attributeKey=component&filter.cnt.attributeValue=` | `200` (`23 ms`): all `7` components | Fast, exact distinct item values per key (`filter.eq.attributeKey` required). |
| `GET /item?filter.eq.launchId=4162&filter.eq.hasStats=true&filter.has.compositeAttribute=tier:gold` | `total: 514` | **Launch attribute inheritance proven:** `tier:gold` exists ONLY on Launch `L08`, yet matched all `514` items! |
| `GET /item?...&filter.has.compositeAttribute=tier:core` | `total: 100` | Item-level `tier:core` matched exact `100` items (`slots 0..99`). |
| `component:order-routing` vs `component:order-routing,component:risk-margin` | `85` vs `20` | Exact single (`65+20=85`) and overlapping AND (`20`) match. |
| Client/BFF grouping on `500` `L08` statistical leaves | Distinct attributed **`470` (`94.0%`)**, unattributed **`30` (`6.0%`)**, overlapping **`20`**, sum of 7 buckets **`490`** (`85, 85, 64×5`) | Exact reconciliation against `EXPECTED_ANALYTICS.json`. Proves why UI must display `distinct items` (`470/500`), explicit `Unattributed` (`30`), and an overlap disclosure when `sum(buckets) > distinct`. |

---

### DC-06 — Native Retry Semantics (**VERIFIED LIVE — PREVIOUSLY UNVERIFIED GAP CLOSED!**)

Verified on `L08` (`launchId: 4162`) containing `8` retry-rescued passes (`12s FAIL → 4s PASS`) and `4` retry-exhausted failures (`10s FAIL → 11s FAIL → 9s FAIL`):

- **Cheap Launch Gate & Server-Side Retry Filter:** `L08.hasRetries === true` AND **`GET /item?filter.eq.launchId=4162&filter.eq.hasRetries=true`** returned **`HTTP 200`, `total: 12`** in 1 request!
- **Embedded Retry Payloads in List Query:** All `12` items returned populated `retries[]` arrays directly inside the `/item` list response (**0 N+1 detail calls needed**).
- **Exact Attempt Durations Available:**
  - Rescued sample (`id: 38440`, `status: "PASSED"`): final attempt `startTime..endTime = 4 s`; `retries[0]` (`id: 38424`, `status: "FAILED"`) carries `startTime..endTime = 12 s` (**cumulative duration = `16 s`, retry overhead = `+12 s`**).
  - Exhausted sample (`id: 38468`, `status: "FAILED"`): final attempt `= 9 s`; `retries[]` carries `[10 s FAILED, 11 s FAILED]` (**cumulative = `30 s`, retry overhead = `+21 s`**).
- **Statistics & Sub-DTO Quirk:** RP correctly counts each retried test **once** (final attempt) in `launch.statistics.executions` (`500` total, not `516`). Note: prior attempt objects inside `retries[]` still report `hasStats: true` in their JSON DTO — do not treat nested `retries[]` items as independent statistical tests.
- **Still Unsupported / Unverified:** RP has no native "retry root cause" field (attempt logs exist separately via `GET /log?filter.eq.item={retryItemId}` on demand), and **external BTS ticket links** (`issue.externalSystemIssues[]`) remain unverified live because no external Jira/BTS integration is configured in `rp-2607`.

---

### DC-07 — Query Budget & Bounded Pagination Measurements (**VERIFIED LIVE**)

#### Observed Measurements (`E2 Live` on `nick_personal`, `page.size = 300`, `2026-11-28`)

| Query Pattern | Requests | Pages | Records | Payload | Observed Latency | Notes |
|---|---:|---:|---:|---:|---:|---|
| `L08` (`500` cases, sequential) | `2` | `2` | `501` (`500` leaves + `1` empty suite) | `432.6 KB` | **`233 ms`** | Fast single-launch load |
| `L08` failed-only (`hasChildren=false&status=FAILED`) | `1` | `1` | `28` | `~32 KB` | **`46–357 ms`** | `~14×` smaller than full launch |
| `L08` unique error clusters (`/launch/cluster/4162`) | `1` | `1` | `12` clusters | `2.3 KB` | **`23 ms`** | Auto-clustered by `service-analyzer` (e.g. `10` + `7` matched tests) |
| `L14` (`2,000` cases, **sequential**) | `7` | `7` | `2,000` | `1.58 MB` | **`1,217 ms`** | `~174 ms/page`, `~790 B/item` |
| `L14` (`2,000` cases, **concurrency `c = 4`**) | `7` | `7` | `2,000` | `1.58 MB` | **`3,897 ms`** | **3.2× SLOWER** than sequential on single-node RP API/Postgres! |
| `L14` failed-only (`status=FAILED`) | `1` | `1` | `108` (`100` leaves + `8` suites) | `100.7 KB` | **`92 ms`** | `13×` faster & `15.7×` smaller than full 2k scan |
| `8 × 500` Stability sweep (`L01..L08`, **sequential**) | `16` | `16` | `4,001` | `3.39 MB` | **`2,835 ms`** | `~354 ms/launch` |
| `8 × 500` Stability sweep (`L01..L08`, **concurrency `c = 4`**) | `16` | `16` | `4,001` | `3.39 MB` | **`4,363 ms`** | **1.54× SLOWER** due to RP CTE DB contention |

#### Extrapolated Estimates *(Clearly Separated — Based on Observed `~830 B/item` & `~175 ms/300-item page` Sequential)*

| Extrapolated Workload | Est. Requests | Est. Payload | Est. Sequential Latency | Recommended Guardrail |
|---|---:|---:|---:|---|
| 2-launch Compare (`2 × 2,000` cases) | `14` | `~3.2 MB` | **`~2.5 s`** | On-demand only; never on initial Overview load |
| Stability 10 runs × `1,000` cases | `40` | `~8.3 MB` | **`~7.0 s`** | Lazy tab load; default `K = 8–10` runs, hard cap `<= 20` |
| Stability 20 runs × `2,000` cases | `140` | `~28 MB` | **`~25 s`** | **Exceeds interactive SLA** — cap total scanned items (e.g. `<= 15,000` items or `<= 10 s` scan budget) and disclose partial cohort honesty (`scanIncomplete`) |

> **Critical Concurrency Finding (`DC-07`):**
> On single-node ReportPortal/PostgreSQL deployments, parallelizing `/item` pages at `c = 4` **degraded** latency by `1.5×–3.2×` compared to sequential (`c = 1`). Project Dashboard BFF should cap per-request upstream `/item` concurrency at **`1–2`** and enforce explicit page/item/time scan budgets with `scanIncomplete` disclosure.

---

### DC-08 — Project Context & Cache Safety Acceptance Scenarios (**SPECIFIED — ZERO PRODUCTION CHANGES**)

| Scenario ID | Trigger / Condition | Required Behavior & Acceptance Assertion |
|---|---|---|
| **`CTX-01` — Live RP Project Switch in Surviving Iframe** | User switches RP project (`#clearing/plugin/project` → `#risk/plugin/project`) while RP keeps the same iframe DOM node alive. | App receives `window.parent` `hashchange`, immediately aborts all in-flight `AbortController` requests for `clearing`, clears `clearing` view state (no flash of `clearing` data under `risk` header), and loads `risk`. |
| **`CTX-02` — Delayed / Out-of-Order Response** | Slow `clearing` Compare response (`1,200 ms`) resolves **after** fast `risk` Overview response (`120 ms`). | Monotonic `reqSeq` / `activeProject` guard drops the stale `clearing` payload silently; UI stays locked to `risk` with zero state corruption. |
| **`CTX-03` — Permission Revocation / `401` / `403`** | Viewer navigates to unassigned project (`superadmin_personal`, verified live `HTTP 403`) or session expires (`401`) mid-session. | BFF verifies `GET /api/users` per request, evicts `(authScopeKey, project, *)` cache immediately on `403`, never leaks another viewer's cached rows, and UI clears prior protected snapshot immediately (`DI-01`, `shouldClearSnapshotOnError`). |
| **`CTX-04` — Mutable Defect Classifications & Custom Subtypes** | Engineer reclassifies `ti001 → pb_1iupyg844155u` (`Data Feed Defect`) or adds a new custom subtype in RP UI, then clicks `Refresh` (or reloads Failures). | Mutable defect/triage views (`statistics.defects`, failed-item `issue`, `project.configuration.subTypes`) must **never** be pinned by long-lived immutable caching: manual `Refresh` (`?refresh=1`) bypasses cache, and any short viewer-scoped cache for triage/defects must use short TTL (`<= 30–60 s`) while separating immutable completed-launch structural item lists (duration/attributes/pass-fail) from mutable defect/issue metadata (or refreshing on demand). |

---

## 3. Consolidated Remaining Limitations & Implementation Constraints

1. **Remaining Unverified Live Facets:** External BTS/Jira issue links (`issue.externalSystemIssues[]`) and multi-worker `RP_CLIENT_JOIN` launches remain unverified live because `rp-2607` has zero BTS integrations configured and single-process seeding was used.
2. **RP `5.15.6` Hard Server Bugs / Limits (All Verified Live):**
   - `/item?page.sort=duration|endTime|issueType` → **`HTTP 500`** (must compute/sort in BFF).
   - `/item/statistics?providerType=filter` → **`27×` count inflation bug** (prohibited).
   - `/item/history` → **`historyDepth <= 30`** (`HTTP 409` at `31`), groups strictly by 32-bit `testCaseHash` (polluted on hash collisions), `type=table` mixes `adhoc`/`interrupted`, `type=line` breaks on dynamic CI names.
   - `/item?filter.has.compositeAttribute=...` inherits parent launch attributes; use `/item/attribute/keys?launch={id}` (NOT `/item/step/attribute/keys`) to discover true item-level keys.
   - `hasStats=true&hasChildren=false` leaks empty `SUITE` containers; filter by `statistics.executions.total === 1` and reconcile against `launch.statistics.executions.total`.
   - `SKIPPED` items auto-receive `ti001` unless marked `NOT_ISSUE`, and `INTERRUPTED` leaf items fold into native `executions.failed`.
3. **Dataset Ready for Next Phase:** `nick_personal` (`eng-val-20261128-v1`) remains live and cleanly isolated for Designer A/B comparative reconciliation and future Project Dashboard MVP automated acceptance tests.
