# Project Quality Intelligence V1 — Comparative Product Evaluation vs. Native ReportPortal `5.15.6`

- **Primary Owner:** Agent B — Independent Test Agent (Empirical Benchmarking, Analytical Correctness & Workflow Verification)
- **Supporting Evaluator:** Agent C — Independent UI/UX Acceptance Agent (Cognitive Load, Visual Clarity, Context Continuity & Interaction Friction — synthesized from `scratch/ux_comparative_notes.md`)
- **Date:** 2026-11-28
- **Evaluated Release:** Project Quality Intelligence V1 (`rp-portfolio:0.4.2`, Helm Revision 8, single REMOTE plugin `portfolio-overview` v0.4.0) vs. **Native ReportPortal `5.15.6`**
- **Identical Live Baseline:** `http://rp-2607.localhost:18080`, same authenticated non-admin viewer (`nick`), same projects (`nick_personal` seed `eng-val-20261128-v1` with 14 launches `#4155–#4168`; governed Portfolio projects `clearing`, `risk`, `trading`), same headless Google Chrome (`1440×960`, `en-US`) and network conditions.
- **Raw Empirical Evidence:** `scratch/test_accept/ce_measurements.json`, `scratch/test_accept/journeys_cdp_results.json`, `scratch/ux_comparative_notes.md`.

---

## 1. Executive Comparative Verdict

> **Overall Product Verdict: Project Quality Intelligence V1 delivers a verified `Material advantage` over native ReportPortal `5.15.6` on 7 of 8 core engineering investigation tasks (`CE-01`, `CE-02`, `CE-03`, `CE-05`, `CE-06`, `CE-07`, `CE-08`) and a `Modest-to-Material advantage` on retry investigation (`CE-04`), while Native ReportPortal `5.15.6` retains a clear `Native advantage` on write/triage mutations, live in-progress launch monitoring, full log/attachment inspection, and ML Auto-Analysis.**

### Core Grounding Principle
No fabricated productivity percentages are claimed. Every classification below is grounded in **actual correctness, manual cross-checking burden, context reconstruction events, and measured live latencies** on the exact same underlying ReportPortal `5.15.6` data — where **analytical correctness strictly outweighs raw speed** (a fast screen that mixes hash collisions, folds interrupted items into failures, or inflates `To Investigate` with skipped auto-TI is an analytical failure, not a speedup).

### High-Level Comparative Summary (`CE-01`–`CE-08` + Complementary Native Strengths)

| Task ID | Engineering Investigation Task | Differentiator | Native RP `5.15.6` Outcome | Project Quality Intelligence (`0.4.2`) Outcome | Classification |
|---|---|---|---|---|---|
| **CE-01** | Identify regressed tests under unchanged/similar aggregate pass rate (`L06→L07` `±0.00 pp`, `L07→L08` `fix-gateway` `±0.00 pp`) | **PV-01** Change Intelligence | **Partial** (launch-level `%` bar chart only; requires manual 2-tab item diffing & external cross-checking) | **Completed** (`177–474 ms`, 1–2 clicks; instant `3×3` matrix exposes `4 F→P` & `4 P→S` despite `±0.00 pp`) | **Material advantage** |
| **CE-02** | Locate newly failed, uninvestigated tests in a selected component (`L08` `regulatory-reporting` `−4.69 pp`, `2` failed `TI`, excluding `1` skipped auto-`TI`) | **PV-03** Coordinated Investigation + **PV-05** Multidimensional | **Partial / High Risk** (launch header shows `TI: 15` incl. `4` skipped auto-TI; no component delta ranking; requires per-item history drill to separate new vs persistent) | **Completed** (`134 ms` interactive filter after load; ranks `regulatory-reporting −4.69 pp` #1, carries filter to Failures, isolates exact `2` failed `TI` items with lifecycle labels & excludes `4` skipped auto-TI) | **Material advantage** |
| **CE-03** | Identify persistent & reintroduced failures using comparable history (`L01–L08`, excluding `L09` interrupted & `L10` adhoc) | **PV-01** Change + **PV-02** Decision Integrity | **Partial / Manual** (default item History Line only shows `#1` across dynamic CI build names `r1..r8`; no bulk lifecycle grouping across 28 failures) | **Completed** (immediate pre-classified `6 Passed → Failed`, `4 Reintroduced`, `13 Persistent 8×`, `3 Candidate-only`, `1 Unknown`, `1 Ambiguous` with inline 8-run HistoryStrips excluding `L09`/`L10`) | **Material advantage** |
| **CE-04** | Identify tests whose final pass depended on retries (`L08`: `8` retry-rescued passes `12s FAIL → 4s PASS`) | **PV-04** Stability & Retry Intelligence | **Completed (Listing) / Partial (Metrics)** (native `hasRetries=true & status=PASSED` finds all 8 items in `19 ms` API, but requires opening each item for attempt durations & provides zero first-attempt pass rate or launch retry overhead) | **Completed** (`1,629 ms` L3 warm/cold; surfaces `8 retry-recovered`, `4 retry-exhausted`, exact `First-attempt 92.0% → Final 93.6%`, `Retry overhead 3m 00s`, and attempt-1 vs final durations in one table) | **Modest-to-Material advantage** *(Modest for listing; Material for launch-wide retry impact)* |
| **CE-05** | Investigate interrupted execution (`L09` `#4163`) without mistaking it for formal quality deterioration | **PV-02** Decision Integrity | **Partial / Misleading by Default** (`#4163` appears near top of Launches list with `Failed: 10`, folding `4 INTERRUPTED` leaves into `6 FAILED`; no `unobserved_incomplete` diff) | **Completed** (`#4163` isolated in Diagnostic Track; `#4162 93.6%` stays pinned; `6 FAILED` separated from `4 INTERRUPTED`; Compare withholds delta and labels `482` cases `Not observed in incomplete execution`) | **Material advantage** |
| **CE-06** | Compare launches with missing & ambiguous test identities (`Aa`/`BB` hash collision, `eng-val-dup-param-id`, `null testCaseId`) | **PV-01** Change + **PV-02** Decision Integrity | **Failed (Incorrect Analytical Output)** (verified live: RP `/item/history` mixes `5` `FAILED` `BB` rows into `PASSED` `Aa`'s history via shared hash `-1021552040`, and hides `EUR FAILED` sibling when inspecting `USD PASSED` in `#4162`!) | **Completed (Correct)** (separates `Aa 8× PASS` vs `BB 8× FAIL`, preserves both `USD+EUR` with verbatim IDs & `Withheld` duration + `8× AMB(2)` history, isolates `6` missing-ID leaves outside `3×3` matrix) | **Material advantage** *(Critical Correctness Win)* |
| **CE-07** | Identify historically deteriorating components or unstable tests (`L01–L08` `regulatory-reporting`, `6` high-flip flaky candidates) | **PV-04** Stability + **PV-05** Multidimensional | **Blocked without Setup / Broken on Dynamic Names** (`0` dashboards exist on `nick_personal`; native `Flaky Test Cases` widget binds to a single static launch name, failing across `r1..r8`; `Component Health Check` requires creating saved filter + widget + materialized view) | **Completed (Zero Setup)** (`619 ms` Component History Heatmap + `1,629 ms` Stability view identify `regulatory-reporting` drop and `16 flaky candidates` incl. top `6` high-flip cases across dynamic CI launch names `r1..r8`) | **Material advantage** |
| **CE-08** | Navigate from management-level quality signal to project & test evidence (`clearing`, `risk`, `trading`) | **PV-06** Unified Quality Governance | **Partial / High Friction** (requires switching across 3 separate RP projects [`665 ms` nav alone] with zero cross-project governance roll-up, overdue coverage, or interrupted signal summary) | **Completed** (`843 ms` Portfolio → `1,070 ms` total into `clearing` Project Quality Intelligence preserving exact `Overdue · Last #4105 80.0%` & `#4099 Incomplete run` parity + 1-click RP item deep link) | **Material advantage** |
| **Write / Deep Log Ops** *(Fairness Control)* | Reclassify defect (`TI → PB`), link Jira, inspect full `TRACE/DEBUG` logs & binary attachments, monitor live `IN_PROGRESS` run | Authoritative System of Record | **Completed** (`267 ms` item log load with `Make decision`, `ALL LOGS`, `ATTACHMENTS`, `HISTORY OF ACTIONS`, live launch stream) | **Intentionally Handed Off (`RP ↗`)** (strictly read-only BFF; bounded error-log preview; links directly to exact RP item log) | **Native advantage** *(Intentional Product Boundary)* |

---

## 2. Detailed Empirical Evidence per Comparative Task (`CE-01`–`CE-08`)

### Fair Evaluation Conditions
- **Identical baseline:** Same sandbox (`http://rp-2607.localhost:18080`), same viewer (`nick`), zero writes/mutations to native RP dashboards or data.
- **Measured Browser Load & Workflow Timings (`ce_measurements.json`):**
  - **Native RP `5.15.6` UI:** Launches list (`nick_personal`) `2,447 ms`; L08 Suites view `215 ms`; Single Item Log (`eng-val-hashcoll-Aa`) `267 ms`; Sequential 3-project Launches navigation (`clearing` `222 ms` + `risk` `228 ms` + `trading` `215 ms`) = `665 ms` navigation alone (before any manual filtering or cross-project tallying).
  - **Project Quality Intelligence (`0.4.2`):** Overview cold load `1,542 ms`; `CE-02` `regulatory-reporting` → Failures → `TI` isolation `134 ms`; Compare `L07→L08` `177 ms`; Compare `L06→L07` Quick Pair `474 ms`; L3 Component History Heatmap `619 ms`; L3 Stability `1,629 ms`; Embedded Portfolio → `clearing` Project Quality transition `1,070 ms`; `L14` 2,000-case scale load `1,313 ms` (`162 ms` interactive filter).

---

### `CE-01` — Regressed Tests Under Unchanged / Similar Aggregate Pass Rate (`L06→L07`, `L07→L08`)
- **Native ReportPortal `5.15.6`:**
  - *Best reasonable workflow:* Open Launches (`2,447 ms`), locate `#4160 (r6)` and `#4161 (r7)` amid interleaved `debug`/`adhoc`/`interrupted`/`smoke` runs (`#4165`, `#4164`, `#4163`, `#4167`), select both → `Actions → Compare`. Native Compare renders only an aggregate `%` stacked bar chart (`94.8%` vs `94.8%`). Discovering that `4` tests recovered (`F→P`) and `4` tests became `SKIPPED` (`P→S`) — or that `fix-gateway`'s `0.00 pp` hides `newreg-04`, `cand-fail-01`, and `dup-param-id` — requires opening two separate launch tabs and manually cross-checking lists.
  - *Metrics:* **Partial** | Correctness without manual export: **Low** | Meaningful interactions: **10+** | Context reconstructions: **3+** | Manual cross-checking: **Heavy**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Workflow:* Open Compare (`177 ms`) → click dynamic Quick Pair `#4160 → #4161` (`474 ms`) → exact `3×3` matrix displays `±0.00 pp` alongside `4 FAILED → PASSED` and `4 PASSED → SKIPPED`, clickable directly to the exact diff rows. On `#4161 → #4162`, clicking `10 PASSED → FAILED` isolates all 10 regressions in 1 click.
  - *Metrics:* **Completed** | Correctness: **Exact (`484` matched + `16` explicit exceptions, `500/500` conserved)** | Meaningful interactions: **2** | Context reconstructions: **0** | Manual cross-checking: **None**.
- **UX Note (Agent C):** Clicking `10` in the `3×3` matrix filters the Diff Table immediately without mental subtraction; first-time users simply learn the distinction between exact `3×3` cells and `Outside Matched 3×3 Matrix` exceptions.
- **Verdict:** **`Material advantage`**

---

### `CE-02` — Newly Failed, Uninvestigated Tests in a Selected Component (`L08` `regulatory-reporting`)
- **Native ReportPortal `5.15.6`:**
  - *Live observation (`browserBench.nativeL08SuitesView` & `nativeProbes.nickLaunchesTop5`):* Opening `#4162` (`215 ms`) shows header **`Total: 500 | PB 9 | AB 2 | SI 4 | ND 2 | TI 15`** — native RP includes the **`4` skipped auto-TI items** in `TI: 15` (actual failed `TI` is `11`). Native Suite View shows **zero component pass-rate delta (`showsComponentDeltaPp: false`)**, so the engineer cannot even see that `regulatory-reporting (−4.69 pp)` deteriorated sharpest. Even after manually filtering `component:regulatory-reporting` + `status=FAILED` + `issueType=To Investigate`, RP gives zero inline lifecycle distinction between `eng-val-reintro-01` (Reintroduced) and `tests/settlement/netting.spec.ts:118` (Candidate-only line shift).
  - *Metrics:* **Partial** | Correctness risk: **Moderate (skipped TI inflation + missing component delta)** | Meaningful interactions: **8+** | Context reconstructions: **2** | Manual cross-checking: **Moderate–Heavy**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Live observation (`ce02RegReportingTiMs: 134 ms`):* Overview immediately sorts `regulatory-reporting (59/64, 92.2%, −4.69 pp)` to row #1 → click row → Failures tab → click `TI` facet → displays exact **2** items (`Reintroduced failure case 1 [Reintroduced]` & `Tier2 codeRef line-shifted test 1 [Candidate-only]`) with explicit note *"Excludes 4 skipped items that carry ReportPortal auto-TI."*
  - *Metrics:* **Completed** | Correctness: **Exact (`2/2` failed TI, `1` skipped excluded)** | Meaningful interactions: **3** | Context reconstructions: **0** (`component: regulatory-reporting` persists in Context Ribbon) | Manual cross-checking: **None**.
- **UX Note (Agent C):** Zero context reconstruction across Overview → Failures, with a clean `RP ↗` handoff once the engineer decides to mutate the defect type in ReportPortal.
- **Verdict:** **`Material advantage`**

---

### `CE-03` — Persistent & Reintroduced Failures Across Comparable History (`L01–L08`)
- **Native ReportPortal `5.15.6`:**
  - *Live observation (`browserBench.nativeItemLogAa`):* Because CI launches use build-stamped names (`core-platform-sit-build-20261120-r1` .. `20261127-r8`), native RP's default History Line on an item log page shows **only `#1` (the single current run)** until the user clicks *"History Across All Launches"*. Furthermore, native RP provides **no launch-wide lifecycle classification** across all 28 failures (`Passed → Failed` vs `Reintroduced` vs `Persistent` vs `Candidate-only`) — an engineer must inspect history item by item. *(Fair observation: `nativeProbes.nativeHistoryOnPersist01` confirmed that when querying `persist-01` from `#4162`, RP walked backward through `#4162..#4155` without pulling in newer `#4163`/`#4164`, because `#4163`/`#4164` started after `#4162` — though viewing from `#4163` or unfiltered History across launches would surface them.)*
  - *Metrics:* **Partial** | Meaningful interactions: **28+ (1 per failed item)** | Context reconstructions: **High** | Manual cross-checking: **Heavy**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Workflow:* Failures workspace pre-classifies all 28 failures on load (`6 Passed → Failed`, `4 Reintroduced`, `13 Persistent 8×`, `3 Candidate-only`, `1 Unknown`, `1 Ambiguous`) with aligned clickable 8-run `HistoryStrip` cells (`L01–L08`, strictly excluding `L09`/`L10`) and 1-click lifecycle facet filters.
  - *Metrics:* **Completed** | Correctness: **Exact (including `eng-val-hashcoll-BB` streak = `8×` after `TEST-01` fix)** | Meaningful interactions: **1–2** | Context reconstructions: **0** | Manual cross-checking: **None**.
- **Verdict:** **`Material advantage`**

---

### `CE-04` — Tests Whose Final Pass Depended on Retries (`L08`: `8` Retry-Rescued Passes)
- **Native ReportPortal `5.15.6` (Fair Credit):**
  - *Live observation (`nativeProbes.nativeRetryPassedQuery`):* Native RP's item filter **DOES** support `hasRetries=true` + `status=PASSED` and returns the exact **`8` retry-rescued items** cleanly (`19 ms` API response), with embedded retry attempt history available once each item is expanded.
  - *Limitation:* Native RP offers **no launch-level first-attempt pass rate** (`92.0%` vs `93.6%`), **no distinction between retry-recovered (`8`) vs retry-exhausted (`4`)** at launch summary level, and **no cumulative retry overhead (`3m 00s`)** without summing individual attempt durations manually across all 12 retried items.
  - *Metrics:* **Completed (for listing 8 items) / Partial (for quantitative impact)** | Meaningful interactions: **4 (list) / 12+ (durations)** | Manual cross-checking: **Light–Moderate**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Live observation (`J04`, `stabilityMs: 1,629 ms`):* Stability workspace displays `8 retry-recovered`, `4 retry-exhausted`, **`First-attempt 92.0% → Final 93.6%`**, **`Retry overhead 3m 00s`**, and **`Final sum 1h 04m · Cumulative 1h 07m`** in one view, with amber `PR` notch cells and per-attempt drawer inspection.
  - *Tradeoff (Agent C):* Stability is an on-demand L3 multi-launch sweep (`~1.6 s` on 8×500 leaves, cancellable & non-blocking), so simple single-launch retry listing is slightly faster in native RP, while launch-wide impact analysis is substantially richer in Project Quality Intelligence.
- **Verdict:** **`Modest-to-Material advantage`** *(Modest for locating the 8 names; Material for first-attempt pass rate, retry-exhausted separation, and cumulative duration overhead)*

---

### `CE-05` — Investigating Interrupted Execution (`L09` `#4163`) Without Quality Distortion
- **Native ReportPortal `5.15.6`:**
  - *Live observation (`nativeProbes.nickLaunchesTop5` & `l09NativeVsLeafBreakdown`):* On `/ui/#nick_personal/launches/all`, `#4163` (`INTERRUPTED`, `120` cases) sits above `#4162` (`500` cases) right below `#4165` (`debug`) and `#4164` (`adhoc`), displaying **`Failed: 10`** (folding **`4 INTERRUPTED`** leaves directly into **`6 FAILED`** leaves!) and `To Investigate: 6`. Native RP offers no "unobserved in incomplete execution" comparison against `#4161`/`#4162`.
  - *Metrics:* **Partial / Distortion Hazard** | Correctness without manual item inspection: **Misleading (`10` failed vs true `6` failed + `4` interrupted)** | Manual cross-checking: **Moderate–Heavy**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Live observation (`J05`, `J06`, `LIVE-PD-DI-04-L09`, `LIVE-PD-DI-21-CMP0709`):* Isolates `#4163` on the dashed Diagnostic Track with rose hatching while pinning `#4162 (93.6%)` as Current Qualified Quality; diagnostic drawer separates `6 FAILED` from `4 INTERRUPTED`; Compare `#4161 → #4163` withholds official delta and explicitly labels all **`482` unobserved cases `Not observed in incomplete execution`** (`0` falsely called `Removed`). On governed `clearing/clearing-eod-batch-preprod`, `#4099` surfaces explicitly as **`#4099 Incomplete run`** without substituting older `PASSED` `#4098`.
  - *Metrics:* **Completed** | Correctness: **Exact** | Context reconstructions: **0** | Manual cross-checking: **None**.
- **Verdict:** **`Material advantage`**

---

### `CE-06` — Comparing Launches with Missing & Ambiguous Identities (`Aa`/`BB` Collision, Duplicates, `null testCaseId`)
- **Native ReportPortal `5.15.6` (Empirical Failure Proof):**
  - *Live observation (`nativeProbes.nativeHistoryOnHashCollAa` & `nativeHistoryOnDupUsd`):*
    1. **Hash-collision corruption confirmed live:** Querying native RP `/item/history` on **`eng-val-hashcoll-Aa`** (`PASSED` in all 8 runs `L01–L08`) returns `10` rows mixing **`5` `FAILED` rows of `eng-val-hashcoll-BB`** directly into `Aa`'s history (`distinctTestCaseIdsMixedByNativeRp: ["eng-val-hashcoll-Aa", "eng-val-hashcoll-BB"]`) because both share Java 32-bit `testCaseHash = -1021552040`!
    2. **Duplicate sibling omission confirmed live:** Querying native RP `/item/history` on `eng-val-dup-param-id` (`[currency=USD] PASSED`, `itemId=38472`) returns **only `[38472 PASSED]`** in `#4162`, completely omitting its **`[currency=EUR] FAILED`** sibling (`38473`)!
    3. Native RP provides zero warning about duplicate `testCaseId` cardinality or null `testCaseId` auto-hash fragility.
  - *Metrics:* **Failed (Produces Factually Incorrect History)** | Manual cross-checking: **Prohibitive (engineers cannot visually spot 32-bit hash collisions!)**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Live observation (`J02`, `LIVE-PD-DI-14-EVIDENCE-AA`, `LIVE-PD-DI-16-FR03-EVIDENCE-DUP`):* Cleanly separates `Aa` (`8× PASSED`) from `BB` (`8× FAILED`), displays `"1 hash-collision pairs with distinct testCaseId were safely separated"`, preserves BOTH `USD (PASSED)` and `EUR (FAILED)` in Compare with verbatim ID `"eng-val-dup-param-id"`, `Withheld` duration, and **`8× AMB(2)`** history from BOTH siblings, and isolates `6` null-ID items outside the `3×3` matrix (`4` labeled lower-confidence hash-only diagnostic).
  - *Metrics:* **Completed** | Correctness: **100% Exact (500/500 leaf conservation)**.
- **Verdict:** **`Material advantage` (Decisive Analytical Correctness Advantage)**

---

### `CE-07` — Historically Deteriorating Components & Unstable Tests (`L01–L08`)
- **Native ReportPortal `5.15.6`:**
  - *Live observation (`nativeProbes.nickDashboardsCount: 0`):* `nick_personal` starts with `0` dashboards. Even with one-time dashboard setup (excluded from steady-state comparison, accounted separately): (a) native `Flaky Test Cases` widget binds to a **single static launch name**, failing across build-stamped CI launch names (`core-platform-sit-build-20261120-r1`..`r8`); (b) `Component Health Check` requires creating a saved Launch Filter + Dashboard + Widget + async materialized view.
  - *Metrics:* **Blocked out of the box / Broken across dynamic CI launch names** | One-time setup: **Heavy (and insufficient for dynamic launch names)**.
- **Project Quality Intelligence (`0.4.2`):**
  - *Live observation (`heatmapMs: 619 ms`, `stabilityMs: 1,629 ms`):* Zero setup required. Overview `History` heatmap visualizes all 7 components + `Unattributed` across `L01–L08` (+ `L09` incomplete) with clickable cell drilldown; Stability identifies **`16 flaky candidates`** (including top `6` high-flip `eng-val-flaky-01..06`, with `8` `<5`-obs scenarios honestly withheld) and **`5` duration regressions** (`eng-val-core-100..104`, `5s → 35s`).
  - *Metrics:* **Completed** | One-time setup: **None** | Meaningful interactions: **1–2**.
- **Verdict:** **`Material advantage`**

---

### `CE-08` — Management Signal → Project → Test Evidence (`clearing`, `risk`, `trading`)
- **Native ReportPortal `5.15.6`:**
  - *Live observation (`browserBench.nativeThreeProjectScan`):* Navigating across 3 separate projects (`#clearing/launches/all` `222 ms` → `#risk/launches/all` `228 ms` → `#trading/launches/all` `215 ms`) provides zero cross-project governance summary, zero configured cadence/overdue classification, and zero unified attention ranking — the manager must mentally reconstruct all 10 streams across 3 projects.
  - *Metrics:* **Partial** | Page transitions: **6+** | Context reconstructions: **3+** | Manual cross-checking: **Heavy**.
- **Portfolio Overview + Project Quality Intelligence (`0.4.2`):**
  - *Live observation (`J06`, `J07`, `ce08PortfolioToClearingProjectMs: 1,070 ms`):* Single embedded Portfolio screen (`#clearing/plugin/portfolio`, `843 ms`) immediately surfaces governance status across all 3 authorized projects → clicking `clearing` opens `ProjectPanel` → single-arrow `"Project Quality Intelligence →"` transitions into `clearing` (`Overdue · Last #4105 · 80.0%`, `25 Nov` gap, `90%` threshold, `#4099 Incomplete run`, Suite Path degradation) → 1-click RP deep link opens exact native launch/item evidence.
  - *Metrics:* **Completed** | Exact Portfolio↔Project parity: **10/10 streams identical** | Context reconstructions: **0**.
- **Verdict:** **`Material advantage`**

---

## 3. Honest Boundaries — Where Native ReportPortal `5.15.6` Has a `Native advantage`

A trustworthy product evaluation must clearly delineate where **Native ReportPortal `5.15.6`** remains superior and authoritative — and why Project Quality Intelligence V1 intentionally hands off to it via same-origin `RP ↗` deep links rather than duplicating it:

| Capability | Why Native RP `5.15.6` Has a `Native advantage` | Project Quality Intelligence V1 Boundary |
|---|---|---|
| **Defect Classification & Triage Writes (`Make decision`, bulk edit, comments, Jira/BTS linking)** | Native RP is the authoritative write-enabled system of record (`267 ms` item page load with full `Make decision` modal). | Strictly **read-only BFF** (GET-only allowlist); hands off directly to the exact RP item log (`.../launches/all/:lid/:path/:itemId/log`), and `?refresh=1` pulls updated native defect changes immediately (`PD-DI-33`). |
| **Deep Single-Item Log Search, Stack Traces & Binary Attachments** | Native RP provides multi-level log filtering (`FATAL/ERROR/WARN/INFO/DEBUG/TRACE`), pagination, screenshots, HAR/video attachments, and nested step trees. | Deliberately fetches a bounded on-demand error-log preview (`size=20`) in the Evidence Inspector to keep cross-case investigation lightweight. |
| **Live In-Progress Execution Monitoring** | Native RP streams `IN_PROGRESS` launches & test items live during CI execution. | Focuses on completed qualified cohorts and explicitly isolated diagnostic events (`runningLaunches` surfaced only as non-distorting context). |
| **ML Auto-Analysis, Pattern Rules & Launch/Project Admin** | Built-in `service-auto-analyzer` (observed live auto-classifying 40 `L14` failures), launch merge/delete, subtype creation, and user RBAC live exclusively in Native RP. | Consumes RP's dynamic subtype configuration & auto-analyzed outputs read-only. |

---

## 4. Joint Agent B + Agent C Conclusion

Project Quality Intelligence V1 (`rp-portfolio:0.4.2`) **earns its existence alongside ReportPortal `5.15.6`** — not through cosmetic dashboards or inflated metrics, but through **three structural advantages verified live on real data**:

1. **Analytical Correctness Impossible in Native RP (`CE-05`, `CE-06`):** Eliminates native RP's live 32-bit `testCaseHash` collision corruption (`Aa`/`BB`), duplicate sibling omission (`eng-val-dup-param-id`), skipped auto-TI inflation (`15` vs `11`), and interrupted-into-failed folding (`10` vs `6F + 4I`).
2. **Case-Level Change & Multi-Run Intelligence Across Dynamic CI Names (`CE-01`, `CE-03`, `CE-04`, `CE-07`):** Delivers `3×3` transition matrices, bulk failure lifecycle classification, first-attempt vs final retry economics, and component health heatmaps out of the box across build-stamped CI launches (`r1..r8`) where native RP widgets break or require heavy manual cross-checking.
3. **Zero-Reconstruction Investigation Continuity from Portfolio to Native Stack Trace (`CE-02`, `CE-08`):** Preserves shared filters, governance parity (`10/10` streams), and exact ReportPortal item deep links inside one unified same-origin `REMOTE` plugin — letting engineers diagnose *what changed and why it matters* in Project Quality Intelligence and immediately *act* (`Make decision` / Jira / full logs) in native ReportPortal.
