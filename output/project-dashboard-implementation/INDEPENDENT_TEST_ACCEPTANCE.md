# Project Quality Intelligence V1 — Independent Test & Acceptance Report (Phase 4A & Phase 5 Gate 2 Retest)

- **Author:** Agent B — Independent Test Agent (Senior SDET, Test Architect, Engineering Product User)
- **Initial Phase 4A Date / Build:** 2026-11-28 — `rp-portfolio:0.4.1` (Helm Revision 7) → Initial Verdict: `FAIL` (`0 P0, 5 P1, 3 P2, 1 P3`)
- **Phase 5 Gate 2 Retest Date / Build:** 2026-11-28 — **`rp-portfolio:0.4.2` (Helm Revision 8)**, REMOTE plugin `portfolio-overview` v0.4.0 on ReportPortal `5.15.6`
- **Live Sandbox Origin:** `http://rp-2607.localhost:18080` (`nick_personal` seed `eng-val-20261128-v1`, 14 launches `#4155–#4168`; governed Portfolio projects `clearing`, `risk`, `trading` — read-only, zero RP data mutations)
- **Independent Oracle:** Derived purely from dataset specification & raw ReportPortal observations without importing any production analytics code (`scratch/independent_oracle.json`, `6,350` leaves across 14 launches)
- **Persistent Automated Regression Suites (Unmodified / Unweakened Across Retest):**
  - [projectDashboard.di.test.ts (BFF)](file:///Users/nick/Documents/rp-portfolio-discovery/bff/src/__tests__/projectDashboard.di.test.ts) (`PD-DI-01`..`PD-DI-34`, in-process realistic RP 5.15.6 server + fault injection, zero live secrets)
  - [projectDashboard.di.test.ts (Frontend)](file:///Users/nick/Documents/rp-portfolio-discovery/prototype/src/__tests__/projectDashboard.di.test.ts) (`PD-DI-04`..`34`, `FR-01`..`FR-08`, pure browser-safe TypeScript)

---

## 1. Executive Acceptance Verdict

> **Gate 2 Retest Verdict (`rp-portfolio:0.4.2`, Helm Rev 8): `PASS` — 0 Open P0, 0 Open P1, 0 Open P2, 0 Open P3 (All 9 Phase 4A Findings Verified Closed)**

### Summary Assessment
Following Phase 4A (`FAIL` on `rp-portfolio:0.4.1` due to 5 P1, 3 P2, and 1 P3 findings), the Developer remediated every defect in **`rp-portfolio:0.4.2`** without modifying or weakening any independent test assertion. Independent Phase 5 retesting confirmed:

- **168 / 168 automated Vitest tests PASS** across both workspaces (`28/28` in `bff/`, `140/140` in `prototype/`), with **`tsc --noEmit` 0 errors** in both packages and **100% Portfolio non-regression (`135/135` pre-existing Portfolio/i18n/UI tests passing unmodified + `12` developer Project Intelligence tests + `21` independent Agent B DI tests)**. *(Traceability note reconciled at `0.4.3` freeze; see exact per-file breakdown in Section 7.2.)*
- **All 9 findings (`TEST-01`–`TEST-09`) verified `CLOSED / VERIFIED`** across deterministic Vitest suites, live BFF API reconciliation on `nick_personal` + `clearing`/`risk`/`trading`, and real headless Google Chrome journeys (`J01`–`J08`).
- **All 34 Decision Integrity requirements (`PD-DI-01`–`PD-DI-34`) PASS** and **all 8 Role-Based Engineering User Journeys (`J01`–`J08`) PASS** with **0 browser console errors** and **0 uncaught page errors**.
- **Measured live latencies on `rp-portfolio:0.4.2`:** `nick_personal` L1 Overview `206 ms`, `L08` 500-case L2 Analysis `1,156 ms`, `L14` 2,000-case L2 Analysis `1,041 ms` (`1,313 ms` browser E2E, `162 ms` interactive filtering), `L07→L08` Compare `290 ms`, `L3` History Matrix `35 ms` (warm), `L3` Stability `112 ms` (warm), Portfolio Overview `252 ms`, `clearing`/`risk`/`trading` Overviews `52 / 85 / 23 ms`.

### Phase 4A vs Phase 5 Gate 2 Retest Scorecard

| Verification Track | Command / Runner | Phase 4A (`0.4.1`) | Phase 5 Gate 2 (`0.4.2`) | Blocked / Not Executed |
|---|---|---|---:|---:|
| Existing BFF Portfolio & Dev Tests | `cd bff && npm test` (3 Portfolio + 1 Dev file) | 18 PASS / 0 FAIL (`13` Portfolio + `5` Dev) | **18 PASS / 0 FAIL** (`13` Portfolio + `5` Dev) | 0 |
| New BFF Independent DI Suite | `bff/src/__tests__/projectDashboard.di.test.ts` | 7 PASS / 3 FAIL | **10 PASS / 0 FAIL** | 0 |
| Existing Frontend Portfolio & Dev Tests | `cd prototype && npm test` (10 Portfolio/i18n/UI + 1 Dev file) | 129 PASS / 0 FAIL (`122` Portfolio + `7` Dev) | **129 PASS / 0 FAIL** (`122` Portfolio + `7` Dev) | 0 |
| New Frontend Independent DI Suite | `prototype/src/__tests__/projectDashboard.di.test.ts` | 7 PASS / 4 FAIL | **11 PASS / 0 FAIL** | 0 |
| Live Sandbox API Reconciliation | `scratch/test_accept/live_reconciliation.mjs` (`nick_personal` + `clearing`/`risk`/`trading`) | 31 PASS* / 3 FAIL | **34 PASS* (`32` automated script + `2` direct raw RP API verifications) / 0 FAIL** | 0 |
| Live Targeted `TEST-01`/`TEST-06` API Check | Live `4162` `eng-val-hashcoll-BB` streak, USD+EUR dup Evidence, Compare `matchBasis` | FAIL (`BB=7`, dup falsified, no ID) | **PASS (`BB=8`, 8× `AMB(2)` both sides, exact IDs)** | 0 |
| Headless Chrome Journeys (`J01`–`J08`) | `scratch/test_accept/run_journeys_cdp.mjs` (Chrome `--headless=new`, CDP) | 4 PASS / 4 FAIL (`0` console errs) | **8 PASS**† **/ 0 FAIL (`0` console / `0` page errs)** | 0 |

*\*Note on live reconciliation script baseline: 32/34 raw script assertions passed; the remaining 2 static-fixture expectations were proven via raw ReportPortal 5.15.6 API inspection to reflect verified live environment state where the BFF is 100% truthful: (a) RP `service-auto-analyzer 5.15.6` auto-classified all 40 seeded `L14` (`#4168`) `ti001` failed items to `ab001`, so BFF `failedTi: 0, skipTi: 20, AUTOMATION_BUG: 60` is exact live proof of `PD-DI-05`; (b) `clearing-eod-batch-preprod` `#4099` ended `2026-11-26` (>26 h before `2026-11-28`), so `reportingCoverage: 'overdue', executionSignal: 'interrupted'` matches Portfolio `/portfolio/api/overview` 100% identically (`PD-DI-34`).*
*†Note on `J03` script string check: All `J03` functional assertions passed (`28` failures, `DF=4`, `EI=2`, `fix-gateway+TI=3`, skipped auto-TI excluded, shared `component: fix-gateway` applied on Overview); the inactive chip improved from raw locator `"Saved in Failures: defect=ti001"` in `0.4.1` to human-friendly `"Saved in Failures: TI"` in `0.4.2` (verified in `journeys_cdp_results.json` L319).*

---

## 2. Decision Integrity Traceability Matrix (`PD-DI-01` .. `PD-DI-34`) — Gate 2 Status

Every requirement was re-verified on **`rp-portfolio:0.4.2`** against independently computed expected results (zero imports of production analytics as oracle, zero weakened assertions).

| ID | Requirement | Automated Test Coverage (`0.4.2` Result) | Live / Browser Check (`0.4.2`) | Gate 2 Expected vs Observed Actual | Gate 2 Verdict | Finding Closure |
|---|---|---|---|---|---|---|
| **PD-DI-01** | Statistical leaves reconcile with native launch stats (incl. `type: 'TEST'`) | BFF `PD-DI-01/02/03/05/06` (**PASS**) | Live `L08` (`500/500`), `L14` (`2000/2000`) | Exact `500 (468P/28F/4S)` on `L08`, `2000 (1880P/100F/20S)` on `L14`, statistical `type:'TEST'` retained (`reconciled: true`). | **PASS** | — |
| **PD-DI-02** | Empty containers & non-statistical nested records excluded | BFF `PD-DI-01/02/03/05/06` (**PASS**) | Live `L08` | Empty `SUITE`, `BEFORE_METHOD` hooks, parent containers, and non-stat nested `STEP`s excluded. | **PASS** | — |
| **PD-DI-03** | Native retries do not inflate statistical case totals | BFF `PD-DI-01/02/03/05/06` (**PASS**) | Live `L07`, `L08` | `L08` 12 retried leaves + 16 prior attempts remain exact **`500`** statistical cases. | **PASS** | — |
| **PD-DI-04** | Interrupted executions isolated from ordinary business failures & not substituted by older pass | BFF `PD-DI-04/08/10/11` (**PASS**); UI `PD-DI-04/34 [TEST-02]` (**PASS**) | Live `L09` (`#4163`: `6F` vs `4I`); Browser `J05`, `J06` | `L09` separates `6F`/`4I`; governed `clearing/clearing-eod-batch-preprod` `#4099` (`INTERRUPTED` + `overdue`) displays **`#4099 Incomplete run`** (zero substitution of older `PASSED` `#4098`). | **PASS** | `TEST-02` **CLOSED** |
| **PD-DI-05** | Skipped auto-`ti001` records excluded from failed-case triage | BFF `PD-DI-01/02/03/05/06` (**PASS**) | Live `L07`, `L08`, `L14`; Browser `J03`, `J08` | `L08`: `11/28` failed TI (`4` skipped excluded); `L07`: `1/22` failed TI (`4` skipped excluded); `L14`: `0/100` failed TI (`20` skipped excluded). | **PASS** | — |
| **PD-DI-06** | Custom defect subtypes map dynamically to categories | BFF `PD-DI-01/02/03/05/06` (**PASS**); UI `TEST-04` (**PASS**) | Live `L08` (`DF=4`, `EI=2`); Browser `J01`, `J03` | Dynamic `DF -> PRODUCT_BUG (4)`, `EI -> SYSTEM_ISSUE (2)`, unclassified distinguished; Overview component tags now render exact `typeRef` CSS classes (`PRODUCT_BUG`, `SYSTEM_ISSUE`, `AUTOMATION_BUG`, `NO_DEFECT`, `TO_INVESTIGATE`). | **PASS** | `TEST-04` **CLOSED** |
| **PD-DI-07** | Selecting historical Anchor preserves Current Snapshot (`DI-01`) | UI `PD-DI-07/10/FR-08` (**PASS**) | Browser `J05` (`#4160` anchor vs `#4162` current) | Clicking `#4160` shows Anchor banner (`94.8% · 26 failed`) while `Current Qualified Quality` remains verbatim pinned to `#4162 (93.6% · 468/500)`. | **PASS** | — |
| **PD-DI-08** | Ad-hoc, debug, `DEBUG`-mode & interrupted runs excluded from formal cohorts | BFF `PD-DI-04/08/10/11` (**PASS**) | Live `nick_personal` (`#4163`, `#4164`, `#4165`); Browser `J05` | `core-full` qualified cohort = exact `8` runs (`L01–L08`); `L09` interrupted, `L10` adhoc, `L11` debug, and `mode:'DEBUG'` excluded. | **PASS** | — |
| **PD-DI-09** | Governed reporting coverage uses configured cadence expectations | BFF `PD-DI-09/34` (**PASS**) | Live `clearing`, `risk`, `trading`; Browser `J06` | Governed gaps computed strictly from configured cadence/grace (`25 Nov` gap detected on `clearing/ccd-regression-sit`). | **PASS** | — |
| **PD-DI-10** | Missing governance configuration produces honest observed-only analysis (`FR-08`) | BFF `PD-DI-04/08/10/11` (**PASS**); UI `PD-DI-07/10/FR-08` (**PASS**) | Live `nick_personal`; Browser `J05` | `governance.configured=false`, `0` fabricated gaps, no arbitrary `90%` threshold line, explicit observed-only coverage notice. | **PASS** | — |
| **PD-DI-11** | Ineligible comparisons withhold formal aggregate deltas | BFF `PD-DI-04/08/10/11` (**PASS**); UI `FR-04` (**PASS**) | Live `L08→L09`, `L08→L13` | `eligibility.status='ineligible'`, `allowOfficialDelta=false`, `officialDeltaPp=null` for interrupted & cross-scope pairs. | **PASS** | — |
| **PD-DI-12** | Equal aggregate pass rates reveal hidden case transitions | BFF `PD-DI-12..19` (**PASS**) | Live `L06→L07` (`#4160→#4161`), `fix-gateway`; Browser `J02` | `L06→L07` shows `±0.00 pp (94.8%→94.8%)` while exposing exact `4 F→P`, `4 P→S`, `461 P→P`, `21 F→F`. | **PASS** | — |
| **PD-DI-13** | Exact unique IDs produce exact `3×3` transition matrix | BFF `PD-DI-12..19` (**PASS**) | Live `L07→L08`; Browser `J02` | `484` unique matches: `451 P→P`, `10 P→F`, `6 F→P`, `13 F→F`, `4 S→S`, `0` in other 4 cells; clicking `P→F` filters Diff Table to exact `10` rows. | **PASS** | — |
| **PD-DI-14** | Distinct IDs with identical 32-bit `testCaseHash` remain distinct | BFF `PD-DI-12..19` (**PASS**) | Live `L07→L08` (`Aa`/`BB`), Evidence `Aa` (**PASS**), `L08` `BB` (`streak=8`) | Compare separates `Aa (P→P)` & `BB (F→F)`; Evidence on `Aa` shows all **`8× PASSED`** (`#4155..#4162`); `BB` shows **`8× FAILED` (`consecutiveFailures: 8`)**! | **PASS** | `TEST-01` **CLOSED** |
| **PD-DI-15** | Missing `testCaseId` kept outside `3×3`; hash-only diagnostic is lower confidence & withholds duration | BFF `PD-DI-12..19` (**PASS**) | Live `L07→L08`; Browser `J02` | Exact `6` base / `6` cand missing-ID items outside `3×3`; `4` hash-only diagnostic pairs carry `hashOnlyDiagnostic=true`, `durDeltaWithheld=true`, `durDeltaMs=null`. | **PASS** | — |
| **PD-DI-16** | Duplicate identities preserve every observation across Compare, Analysis & History (`FR-03`, `AUDIT-09`) | BFF `PD-DI-12..19`, `PD-DI-16 [TEST-05]`, `PD-DI-16/22 [TEST-01]` (**ALL PASS**); UI `FR-03` (**PASS**) | Live `L07→L08`, Evidence USD+EUR dup (**PASS**), `LIVE-AUDIT-09-COMPONENTS` (**PASS**); Browser `J01`, `J02` | Both USD and EUR Evidence histories return **`8× AMBIGUOUS(2)`** (`#4155..#4162`); Compare Diff Table displays `"eng-val-dup-param-id"` & `"eng-val-dup-plain-id"` verbatim; component failure lifecycle counts ONLY failing duplicate (`fix-gateway=1`, passing components `=0`). | **PASS** | `TEST-01`, `TEST-05`, `TEST-06` **ALL CLOSED** |
| **PD-DI-17** | Ambiguous identities withhold matched-case status & duration deltas | BFF `PD-DI-12..19` (**PASS**) | Live `L07→L08`; Browser `J02` | Both duplicate groups stay outside `3×3` matrix and render `Withheld` (`durDeltaWithheld: true, durDeltaMs: null`). | **PASS** | — |
| **PD-DI-18** | Candidate-only & neutral-named identity-shifted failures not misclassified as regressions | BFF `PD-DI-12..19` (**PASS**) | Live `L07→L08` (`:118`, `cand-fail-01..02`), `L12→L13`; Browser `J01`, `J02` | Exact `6` candidate-only (`3P, 3F`), `6` baseline-only (`4P, 2F`); `L12→L13` `0` unique matches & `4` candidate-only failures; neutral-named renames never matched by name. | **PASS** | — |
| **PD-DI-19** | Failures remain investigable without prior baseline | BFF `PD-DI-12..19` (**PASS**) | Live `L14` (`#4168`); Browser `J08` | All `100` failures in `L14` searchable, filterable, and inspectable under *"No comparable baseline is available for #4168"*. | **PASS** | — |
| **PD-DI-20** | Reintroduced & persistent lifecycles respect eligible cohort & anchor cutoff | BFF `PD-DI-20/26/27` (**PASS**) | Live `L08` (`6` newreg, `4` reintro, `13` persist; `BB=8`, `persist-01=8`), Anchor `L05` | Exact counts on `L08` (incl. `BB=8` fixed by `TEST-01`), unaffected by `L09` (`PASSED`); Anchor `L05` stops at `L05`. | **PASS** | `TEST-01` **CLOSED** |
| **PD-DI-21** | Interrupted comparisons label unobserved records `Not observed in incomplete execution` | BFF `PD-DI-04/08/10/11` (**PASS**) | Live `L07→L09` (`#4161→#4163`) | `L09` (`#4163`, `120` leaves: `110P/6F/4I`) shares `8` unique IDs (`persist-01..08`, `F→P`) with `L07` (`490` unique IDs + `4` dup + `6` missing ID) -> exact **`482`** (`490 − 8`) unique-ID `unobserved_incomplete` rows (`baselineOnlyCount: 0`) + `112` candidate-only leaves. | **PASS** | — |
| **PD-DI-22** | Missing or truncated historical data does not imply stable/absent outcomes | BFF `PD-DI-16/22 [TEST-01]` (**PASS**) | Live Evidence `Aa`, `dup-param-id` (USD & EUR), Stability (`8` withheld `<5` obs) | Exact leaf-cohort fallback eliminates RP `historyDepth` truncation on duplicates/collisions; insufficient observations (`<5`) explicitly withheld. | **PASS** | `TEST-01` **CLOSED** |
| **PD-DI-23** | Multi-value overlapping attributes do not inflate distinct totals | BFF `PD-DI-23/24/25` (**PASS**) | Live `L08`, `L14`; Browser `J08` | `L08`: `500` total, `470` distinct, `30` unattributed, `20` overlap (`490` memberships). `L14`: `2,000` total, `1,880` distinct, `120` unattributed, `80` overlap (`1,960` memberships). | **PASS** | — |
| **PD-DI-24** | Missing item attributes degrade cleanly to Suite Path | BFF `PD-DI-23/24/25` (**PASS**) | Live `clearing`, `risk`, `trading`; Browser `J06` | `0` item attribute keys -> defaults to `__SUITE__` with explicit degraded banner, zero crashes. | **PASS** | — |
| **PD-DI-25** | Launch-level attributes do not leak into item-level attribution | BFF `PD-DI-23/24/25` (**PASS**) | Live `L08` (`tier:gold` vs `tier:core`) | `groupsByDimension.tier` contains ONLY `tier:core (100)` + `Unattributed (400)`; `tier:gold` completely absent. | **PASS** | — |
| **PD-DI-26** | Retry-recovered & retry-exhausted outcomes reconcile with attempt records | BFF `PD-DI-20/26/27` (**PASS**); UI `PD-DI-26/27 [TEST-03]` (**PASS**) | Live `L08` (`8` rec, `4` exh); Browser `J04` | Stability `Retry Dependency` card now reconciles with full 500-leaf anchor launch: **`First-attempt 92.0% → Final 93.6% · Retry overhead 3m 00s`** (`8` rec, `4` exh)! | **PASS** | `TEST-03` **CLOSED** |
| **PD-DI-27** | Timing distinguishes wall-clock, final attempt, cumulative attempt & retry overhead | BFF `PD-DI-20/26/27` (**PASS**); UI `PD-DI-26/27 [TEST-03]` (**PASS**) | Live `L08` (`1500s/3847s/4027s/180s`, `5` timing reg); Browser `J04` | Stability `Execution Timing` card now reconciles with full 500-leaf anchor launch: **`25m 00s wall clock (+0%) · Final sum 1h 04m · Cumulative 1h 07m · 5 timing regressions`**! | **PASS** | `TEST-03` **CLOSED** |
| **PD-DI-28** | Stability KPIs & detail tables stay scope-consistent under shared filters (`FR-02`) | UI `PD-DI-28/FR-01/FR-02` (**PASS**) | Browser `J04` (`eng-val-flaky` -> `6` card & `6` rows) | Shared filtering recomputes BOTH KPIs and tables identically (`6 flaky candidates`, `6` rows, `0` timing regressions) using honest "flaky candidates" wording (`FR-01`). | **PASS** | — |
| **PD-DI-29** | Partial pagination cannot return `paginationComplete: true` or cache incomplete results | BFF `PD-DI-29` (**PASS**) | Fault-injected 350-item 2-page launch (empty page 2 + HTTP 503) | Empty final page sets `paginationComplete: false`, HTTP 503 fails closed, and truncated result is NOT cached so clearing the fault fetches all 350 items cleanly! | **PASS** | `TEST-09` **CLOSED** |
| **PD-DI-30** | Visible filter chips match applied scope vs workspace-local filters (`FR-04`, `DI-06`) | UI `PD-DI-30`, `FR-04` (**PASS**) | Browser `J03` (`component: fix-gateway` applied, `Saved in Failures: TI` inactive) | Navigating Failures → Overview strictly separates applied shared filters from saved inactive Failures-local filters (with clean human-readable `TI` label). | **PASS** | — |
| **PD-DI-31** | Delayed/stale responses cannot contaminate switched project or scope (`CTX-01/02`) | UI `PD-DI-31/32`, `PD-DI-31 [TEST-07]` (**PASS**) | Browser `J06` (iframe switch), `J08` (`L08 → L14` switch) | Both cross-project embedded iframe switch (`nick_personal → clearing`, `sameIframeInstance: true`) AND intra-project scope switch (`L08 → L14`, `midSwitchStaleCheck.banners: []`) show **zero stale contamination**! | **PASS** | `TEST-07` **CLOSED** |
| **PD-DI-32** | Unauthorized/revoked access fails closed & never exposes cached data (`CTX-03`) | BFF `PD-DI-32/33` (**PASS**); UI `PD-DI-31/32` (**PASS**) | Live `401`, `nick→superadmin_personal 403`, `admin→nick_personal 403` | `401`/`403` fail closed (`Cache-Control: private, no-store`), `ADMIN_SEE_ALL_PROJECTS=false` enforced, revocation evicts cache, `shouldClearSnapshotOnError` clears UI state, zero raw tokens logged. | **PASS** | — |
| **PD-DI-33** | Mutable defect classifications & new subtypes refresh immediately via `?refresh=1` | BFF `PD-DI-32/33` (**PASS**) | Live `L08?refresh=1` + Vitest mutation (`ti001 → pb_new99`) | `?refresh=1` bypasses leaf & subtype cache and reflects updated classifications + newly added custom subtypes immediately. | **PASS** | — |
| **PD-DI-34** | Portfolio ↔ Project Quality parity on governed streams | BFF `PD-DI-09/34` (**PASS**); UI `PD-DI-04/34 [TEST-02]` (**PASS**) | Live 10/10 streams (`clearing`, `risk`, `trading`); Browser `J06`, `J07` | BFF API matches live `/portfolio/api/overview` 10/10; UI now matches Portfolio on BOTH `clearing-eod-batch-preprod` (`#4099 Incomplete run`, zero `#4098` pass substitution) AND `ccd-regression-sit` (`Overdue · Last #4105`). | **PASS** | `TEST-02` **CLOSED** |

---

## 3. Role-Based Engineering User Acceptance (`J01`–`J08`) — Gate 2 Retest (`rp-portfolio:0.4.2`)

Executed end-to-end in real headless Google Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --headless=new`, `1440×960`, `en-US`, Node 22 WebSocket CDP) against live `http://rp-2607.localhost:18080`. **Console errors: `0`. Uncaught page errors: `0`.**

| Journey | Persona & Flow | Elapsed (`0.4.2`) | Gate 2 Observed Facts & Retest Evidence | Gate 2 Verdict |
|---|---|---:|---|---|
| **J01** | **Developer:** Regression Investigation (`Overview → regulatory-reporting → Failures → eng-val-newreg-06 Inspector → Live RP item log`) | `5,206 ms` | Top deteriorating component: `regulatory-reporting (59/64, 92.2%, −4.69 pp)`. Lifecycle shows clean `"1 P→F 1 reintro 1 new 1 persist 2 retry pass"` (`TEST-05` closed). Defect tags carry exact category CSS classes (`SYSTEM_ISSUE`, `PRODUCT_BUG`, `TO_INVESTIGATE`, `AUTOMATION_BUG`, `NO_DEFECT` — `TEST-04` closed). Evidence drawer shows `[ERROR]` log, `7× PASS → #4162 FAIL`, and RP deep link `.../launches/all/4162/38378/38396/log` **resolves directly to `"New regression case 6"` on live RP**. | **PASS** |
| **J02** | **Developer:** Compare `L07→L08` & Ambiguous Duplicate Preservation (`eng-val-dup-param-id`) + Equal-Rate Pair (`L06→L07`) | `3,320 ms` | Exact `3×3` matrix (`451/10/0/6/13/0/0/0/4`), `P→F` filters to `10` rows; Ambiguous rows (`2`) display `Withheld` duration AND verbatim IDs `"eng-val-dup-param-id"` / `"eng-val-dup-plain-id"` (`TEST-06` closed); Evidence Inspector on `eng-val-dup-param-id` shows both USD+EUR records AND **`8× AMB(2)`** (`#4155..#4162`, `TEST-01` closed!); `L06→L07` reveals `±0.00 pp` with `4 F→P` & `4 P→S`. | **PASS** |
| **J03** | **Automation Tester:** Failure Triage by Custom Subtypes (`DF`, `EI`) + Skipped Auto-TI Exclusion + Filter Ownership | `1,804 ms` | `28` failures loaded (*"Excludes 4 skipped items that carry ReportPortal auto-TI."*). `DF=4`, `EI=2`, `fix-gateway + TI = 3` (`newreg-04`, `cand-fail-01`, `dup-param-id [EUR]`, skipped excluded). Navigating to Overview preserves `component: fix-gateway` applied and displays inactive `"Saved in Failures: TI"` (`PD-DI-30`). | **PASS** |
| **J04** | **Automation Tester:** Stability & Timing (`16` flaky candidates, retries, duration, `FR-02` filter consistency, depth change) | `1,558 ms` | `16 flaky candidates` (`8` withheld `<5` obs), `8 retry-recovered`, `4 retry-exhausted`, **`First-attempt 92.0% → Final 93.6% · Retry overhead 3m 00s`**, **`25m 00s wall clock (+0%) · Final sum 1h 04m · Cumulative 1h 07m · 5 timing regressions`** (`TEST-03` closed!). Search `eng-val-flaky` updates KPI card (`6`) and table (`6`, `0` timing reg) identically (`FR-02` pass); depth `12 → 20` succeeds. | **PASS** |
| **J05** | **Technical Test Manager:** Historical Anchor (`#4160`), Pinned Current Snapshot (`#4162`), Interrupted Diagnostic (`#4163`), Unconfigured Honesty (`FR-08`) | `321 ms` | Clicking `#4160` displays Anchor banner (`94.8% · 26 failed`) while `Current Qualified Quality` stays verbatim identical (`#4162 · 93.6% · 468/500`). Zero arbitrary `90%` threshold line; honest *"No governed reporting cadence is configured"* copy; `#4163` diagnostic drawer shows `INTERRUPTED` (`120` leaves). | **PASS** |
| **J06** | **Technical Test Manager:** Embedded RP Parent Project Switch (`nick_personal → clearing`), Suite Path Degradation, `clearing` EOD Interrupted Stream | `2,882 ms` | Same iframe reused cleanly (`sameIframeInstance: true`, `zeroNickContamination: true`), Suite Path degraded banner, `90%` threshold & `25 Nov` gap rendered, `ccd-regression-sit` shows **`Overdue · Last #4105 (80.0%)`**, and `clearing-eod-batch-preprod` shows **`#4099 Incomplete run (Latest launch #4099 was interrupted after 8 cases · Portfolio status: Incomplete)`** with zero substitution of `#4098 100.0%` (`TEST-02` closed!). | **PASS** |
| **J07** | **Cross-Product Flow:** Embedded Portfolio (`#clearing/plugin/portfolio`) → `clearing` `ProjectPanel` → Project Quality Intelligence → RP Link | `640 ms` | Portfolio loads `clearing`, `risk`, `trading`; clicking `clearing` opens `ProjectPanel` with clean single-arrow link **`"Project Quality Intelligence →"`** (`TEST-08` closed!), navigating cleanly into `clearing` (`Overdue · Last #4105 · 80.0%`) with working RP link (`.../ui/#clearing/launches/all`). | **PASS** |
| **J08** | **Scale & Latency (Single-Launch L2):** `PERF · regression · scale-2000` (`L14`, `#4168`, 2,000 cases) | `2,215 ms` *(L14 L2 load `1,313 ms`, filter `162 ms`; single-launch L2 scope — multi-run 20–30×2,000 L3 cohorts remain sequential on-demand with progress & Cancel)* | Mid-switch stale check confirmed **`banners: []`** (`staleL08DisplayedUnderL14: false`, `TEST-07` closed!). Full load renders exact `2,000` leaves (`94.0% · 1,880/2,000`), `120` unattributed, `80` overlap (`1,960` memberships), `0` error banners, `100` failures investigable with No Baseline notice, `20` skipped auto-TI excluded, `order-routing` filter (`15` rows) in `162 ms`. | **PASS** |

---

## 4. Portfolio Overview Non-Regression Verification (Gate 2)

| Suite | Command | Result (`rp-portfolio:0.4.2`) |
|---|---|---|
| BFF Full Suite (4 Existing + 1 New DI) | `cd bff && npm run typecheck && npm test` | **28 / 28 PASSED** (`adapter` 5, `authz` 4, `server` 4, `projectAnalytics.dev` 5, `projectDashboard.di` 10); `tsc --noEmit`: 0 errors |
| Prototype Full Suite (10 Portfolio + 1 Dev + 1 Independent DI) | `cd prototype && npm run typecheck && npm test` | **140 / 140 PASSED** (`122` unmodified Portfolio/i18n/UI + `7` dev `state.test.ts` + `11` independent `projectDashboard.di.test.ts`); `tsc --noEmit`: 0 errors |
| Live Portfolio API Parity (`clearing`, `risk`, `trading`) | `GET /portfolio/api/overview` vs `/portfolio/api/projects/{clearing,risk,trading}/overview` | **10 / 10 governed streams identical** (`latestLaunchId`, `latestStatus`, `reportingCoverage`, `executionSignal`, `latestPassRate`) |
| Live Embedded Portfolio UI (`J07`) | `http://rp-2607.localhost:18080/ui/#clearing/plugin/portfolio` | **PASS** (`0` console/page errors, clean single-arrow drill-down to Project Quality Intelligence) |

---

## 5. Findings Register (`TEST-01` – `TEST-09`) — Phase 5 Retest Closure Log

### `TEST-01` — `/item/history` `historyDepth=13` Row-Cap & Anchor-Sibling Omission Falsifies Duplicate and Hash-Collision Histories
- **Finding ID:** `TEST-01`
- **Severity:** **P1 (High — Decision Integrity)**
- **Affected workspace:** `bff/` (`bff/src/project/service.ts`, `bff/src/project/analytics.ts`)
- **Reproduction steps:** Open Compare `#4161 → #4162` → Ambiguous → `eng-val-dup-param-id` Evidence Inspector (USD `PASSED` & EUR `FAILED`), inspect `eng-val-hashcoll-Aa` Evidence & `eng-val-hashcoll-BB` streak in `L08` analysis, or run `bff/src/__tests__/projectDashboard.di.test.ts` (`PD-DI-16/22 [TEST-01]`).
- **Expected result:** `eng-val-dup-param-id` displays `8× AMBIGUOUS(2)` across `#4155..#4162` from both siblings; `eng-val-hashcoll-Aa` shows `8× PASSED`; `eng-val-hashcoll-BB` shows `8× FAILED` (`consecutiveFailures: 8`).
- **Actual result (Phase 4A `0.4.1`):** Falsified `#4155` as `ABSENT`, `#4156` as `FAILED` (EUR) / `#4162` as `PASS` (USD), `Aa` `#4155` as `ABSENT`, and `BB` streak as `7`.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Vitest `bff/src/__tests__/projectDashboard.di.test.ts` `PD-DI-16/22 [TEST-01]`: **PASS**
  - Live API `0.4.2`: `bb_streak: 8` (`4155..4162` all `FAILED`), `LIVE-PD-DI-14-EVIDENCE-AA` **PASS**, `LIVE-PD-DI-16-FR03-EVIDENCE-DUP` **PASS**, both `evUsd_history` and `evEur_history` return `8× AMBIGUOUS(2)` (`#4155..#4162`)
  - Live Chrome `J02` (`0.4.2`): `histCells: ["#4155 AMB(2)", ..., "#4162 AMB(2)"]` — **PASS**.
- **Recommended correction:** Increase `historyDepth`, always reconcile anchor launch from exact full-launch leaves, and use exact leaf-cohort reconstruction when duplicates/collisions/row-cap occur *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-02` — Overview Substitutes Older `PASSED` Run `#4098` for Governed `INTERRUPTED` + `Overdue` Stream `#4099`
- **Finding ID:** `TEST-02`
- **Severity:** **P1 (High — Decision Integrity)**
- **Affected workspace:** `prototype/` (`prototype/src/project/components/OverviewWorkspace.tsx`)
- **Reproduction steps:** Open `#clearing/plugin/project-quality` → select `EOD clearing batch · Pre-Prod` (`#4099 INTERRUPTED` + `overdue`) and `CCD regression · SIT` (`#4105 overdue`), or run `prototype/src/__tests__/projectDashboard.di.test.ts` (`PD-DI-04/34 [TEST-02]`).
- **Expected result:** `clearing-eod-batch-preprod` displays incomplete/interrupted `#4099` (never substituting `#4098 100.0%`); overdue non-interrupted `ccd-regression-sit` explicitly qualifies `#4105` as overdue/last known.
- **Actual result (Phase 4A `0.4.1`):** Displayed `CURRENT QUALIFIED QUALITY · Pinned #4098 · 100.0% · 20/20 · +5.00 pp` alongside `1 interrupted #4099` and `Overdue`.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Vitest `prototype/src/__tests__/projectDashboard.di.test.ts` `PD-DI-04/34 [TEST-02]`: **PASS**
  - Live Chrome `J06` (`0.4.2`): `clearing-eod-batch-preprod` renders `"CURRENT QUALIFIED QUALITY #4099 Incomplete run Latest launch #4099 was interrupted after 8 cases (Portfolio status: Incomplete)."` (`eodSubstitutedOlderPass: false`); `ccd-regression-sit` renders `"Overdue · Last #4105 80.0%"`.
- **Recommended correction:** Check `executionSignal === 'interrupted'` / incomplete `latestStatus` in addition to `reportingCoverage === 'incomplete'`, and qualify overdue runs explicitly *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-03` — Stability Retry & Duration KPI Cards Silently Drop Missing-ID & Ambiguous Items (490 vs 500 Denominator)
- **Finding ID:** `TEST-03`
- **Severity:** **P1 (High — Decision Integrity)**
- **Affected workspace:** `prototype/` (`StabilityWorkspace.tsx`) & `bff/` (`StabilityDto`)
- **Reproduction steps:** Open `/portfolio/#/project/nick_personal/stability` unfiltered on `L08` (`#4162`), or run `prototype/src/__tests__/projectDashboard.di.test.ts` (`PD-DI-26/27 [TEST-03]`).
- **Expected result:** Unfiltered Retry Dependency & Execution Timing cards reconcile with full 500-leaf anchor launch: `First-attempt 92.0% → Final 93.6%` and `Final sum 1h 04m · Cumulative 1h 07m`, while preserving `FR-02` filtered recalculation when shared filters are active.
- **Actual result (Phase 4A `0.4.1`):** Displayed `92.2% → 93.9%` and `1h 02m · 1h 05m` from the 490-case subset.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Vitest `prototype/src/__tests__/projectDashboard.di.test.ts` `PD-DI-26/27 [TEST-03]` & `PD-DI-28/FR-01/FR-02`: **PASS**
  - Live Chrome `J04` (`0.4.2`): `"First-attempt 92.0% → Final 93.6% · Retry overhead 3m 00s"` and `"Final sum 1h 04m · Cumulative 1h 07m · 5 timing regressions"` (`matchesExactL08Rates: true`, `fr02Consistent: true`).
- **Recommended correction:** Expose full anchor `anchorRetrySummary` on `StabilityDto` and use full anchor metrics when unfiltered *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-04` — Overview Component Summary Defect Tags Hardcode `TO_INVESTIGATE` CSS Class
- **Finding ID:** `TEST-04`
- **Severity:** **P2 (Medium)**
- **Affected workspace:** `prototype/` (`OverviewWorkspace.tsx`)
- **Reproduction steps:** Inspect `.pj-def-tag` classes in `[data-testid="overview-component-table"]` on `nick_personal` Overview, or run Vitest `TEST-04`.
- **Expected result:** Each defect tag renders its true `typeRef` category class (`PRODUCT_BUG`, `SYSTEM_ISSUE`, `AUTOMATION_BUG`, `NO_DEFECT`, `TO_INVESTIGATE`).
- **Actual result (Phase 4A `0.4.1`):** Hardcoded `pj-def-tag TO_INVESTIGATE` for every defect badge.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Vitest `prototype/src/__tests__/projectDashboard.di.test.ts` `TEST-04`: **PASS**
  - Live Chrome `J01` (`0.4.2`): `1 EI -> SYSTEM_ISSUE`, `1 PB / 2 DF -> PRODUCT_BUG`, `2 TI -> TO_INVESTIGATE`, `1 ND -> NO_DEFECT`, `1 AB -> AUTOMATION_BUG`, `1 SI -> SYSTEM_ISSUE`.
- **Recommended correction:** Map each subtype code to its `typeRef` category class *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-05` — Overview Component Table Counts Passing Ambiguous Duplicate Items Under Failure Lifecycle
- **Finding ID:** `TEST-05`
- **Severity:** **P2 (Medium)**
- **Affected workspace:** `bff/` (`bff/src/project/analytics.ts` `computeDimensionGroups`)
- **Reproduction steps:** Inspect `groupsByDimension.component.rows` on `L08` (`market-data`, `collateral`, `regulatory-reporting`), or run BFF Vitest `PD-DI-16 [TEST-05]`.
- **Expected result:** Only `FAILED` ambiguous items increment failure-lifecycle `ambiguous` (`fix-gateway = 1`, passing-only duplicate components `= 0`), while launch-level `launchCardinality = 2` remains global (`AUDIT-09`).
- **Actual result (Phase 4A `0.4.1`):** Incremented `ambiguous` for passing duplicate items too.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Vitest `bff/src/__tests__/projectDashboard.di.test.ts` `PD-DI-16 [TEST-05]`: **PASS**
  - Live API `LIVE-AUDIT-09-COMPONENTS`: **PASS**
  - Live Chrome `J01` (`0.4.2`): `regulatory-reporting` lifecycle renders `"1 P→F 1 reintro 1 new 1 persist 2 retry pass"` (no bogus `1 ambig`).
- **Recommended correction:** Guard `it.lifecycle === 'ambiguous' && it.status === 'FAILED'` in `computeDimensionGroups` *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-06` — Compare Diff Table Ambiguous Rows Omit Colliding `testCaseId` Text
- **Finding ID:** `TEST-06`
- **Severity:** **P2 (Medium)**
- **Affected workspace:** `bff/` (`bff/src/project/reconcile.ts`)
- **Reproduction steps:** Open Compare `#4161 → #4162` → `Ambiguous duplicate testCaseId` and inspect table row text.
- **Expected result:** Colliding `testCaseId` (`eng-val-dup-param-id`, `eng-val-dup-plain-id`) appears directly in each ambiguous diff row.
- **Actual result (Phase 4A `0.4.1`):** Omitted colliding `testCaseId` from `matchBasis` / row display.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Live API + Live Chrome `J02` (`0.4.2`): `ambigRowShowsTestCaseId: true`; rows render `Ambiguous native testCaseId "eng-val-dup-param-id" (2 base · 2 cand records preserved)` and `"eng-val-dup-plain-id"`.
- **Recommended correction:** Include colliding `testCaseId` in `reconcile.ts` `matchBasis` *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-07` — Scope Switch Renders Stale Prior-Scope Component Table & 500-Leaf Banners Underneath New Scope Header
- **Finding ID:** `TEST-07`
- **Severity:** **P1 (High — Decision Integrity / Stale-State Contamination)**
- **Affected workspace:** `prototype/` (`ProjectApp.tsx`, `OverviewWorkspace.tsx`)
- **Reproduction steps:** On `nick_personal` Overview (`L08`, 500 leaves), switch Scope selector to `PERF · regression · scale-2000` (`L14`, 2,000 leaves) and inspect DOM while `L14` loads, or run Vitest `PD-DI-31 [TEST-07]`.
- **Expected result:** Stale `#4162` `analysis` (500-leaf banners / `59/64` rows) never renders beneath `#4168`'s `2,000`-case header; skeleton displays until `analysis.launch.launchId === anchorRun.launchId`.
- **Actual result (Phase 4A `0.4.1`):** Displayed `"30 of 500 statistical leaves..."` and `L08` rows beneath `L14`'s `2,000`-case card for ~1.1s.
- **Supporting evidence (Phase 5 Retest `0.4.2`):**
  - Vitest `prototype/src/__tests__/projectDashboard.di.test.ts` `PD-DI-31 [TEST-07]`: **PASS**
  - Live Chrome `J08` (`0.4.2`): `midSwitchStaleCheck: { curCard: "...#4168 94.0% 1,880 / 2,000...", banners: [] }`, `staleL08DisplayedUnderL14: false`.
- **Recommended correction:** Clear `analysis` immediately on scope/anchor transition and enforce `analysis.launch.launchId === anchorRun.launchId` *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-08` — Portfolio `ProjectPanel` Renders Double Arrow (`→ →`) on Project Quality Intelligence Link
- **Finding ID:** `TEST-08`
- **Severity:** **P3 (Low — Copy Polish)**
- **Affected workspace:** `prototype/` (`ProjectPanel.tsx`)
- **Reproduction steps:** Open `#clearing/plugin/portfolio` → click `clearing` → inspect footer link in `ProjectPanel`.
- **Expected result:** Single arrow `"Project Quality Intelligence →"`.
- **Actual result (Phase 4A `0.4.1`):** Rendered `"Project Quality Intelligence → →"`.
- **Supporting evidence (Phase 5 Retest `0.4.2`):** Live Chrome `J07` (`0.4.2`): `text: "Project Quality Intelligence →"`.
- **Recommended correction:** Remove redundant trailing ` →` in `ProjectPanel.tsx` *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

### `TEST-09` — Silent Empty Final-Page Truncation Falsely Marked `paginationComplete: true` and Cached in `leafCache`
- **Finding ID:** `TEST-09`
- **Severity:** **P1 (High — Decision Integrity / Caching Safety)**
- **Affected workspace:** `bff/` (`bff/src/project/leafSelector.ts`, `bff/src/project/service.ts`)
- **Reproduction steps:** Run `bff/src/__tests__/projectDashboard.di.test.ts` (`PD-DI-29`), simulating page 2 of 2 returning `content: []` (`300/350` leaves) followed by clearing the fault.
- **Expected result:** `paginationComplete: false`, warning emitted, truncated snapshot NOT cached, subsequent request returns complete 350 items.
- **Actual result (Phase 4A `0.4.1`):** Returned `paginationComplete: true` and cached the incomplete 300-item snapshot.
- **Supporting evidence (Phase 5 Retest `0.4.2`):** Vitest `bff/src/__tests__/projectDashboard.di.test.ts` `PD-DI-29`: **PASS**.
- **Recommended correction:** Detect empty premature page truncation (`paginationComplete = false`) and require `paginationComplete && reconciled` before caching in `leafCache` *(implemented in `0.4.2`)*.
- **Retest status:** **`CLOSED / VERIFIED` (`rp-portfolio:0.4.2`, Helm Rev 8)**

---

## 6. Independence & Hygiene Attestation
- Zero production files modified by Agent B; zero test assertions modified or weakened between Phase 4A and Phase 5 Gate 2 retest.
- Zero ReportPortal data modified (`nick_personal`, `clearing`, `risk`, `trading` queried strictly read-only).
- Zero credentials, Bearer tokens, or passwords written to any file, log, test source, or report.


---

## 7. Addendum — `rp-portfolio:0.4.3` (Helm Revision 9) Stabilization Acceptance (2026-11-28)

- **Scope:** Phase 3 Targeted Independent Functional & Regression Acceptance on **`rp-portfolio:0.4.3`** (Helm Revision 9, preserving `0.4.2` at Revision 8) at `http://rp-2607.localhost:18080`.
- **Verification Tracks:** Refreshed Demo Dataset (`clearing`, `risk`, `trading`), Untouched Baselines (`nick_personal`, `superadmin_personal`), `ST-01` (Launch-Heavy `superadmin_personal` + Timeline Scope Integrity), `ST-02` (Client-Side Pagination across `0/25/100/500/2,000/5,000`), `ST-03` (Project Switching Continuity in Standalone & Embedded Modes + AuthZ Fail-Closed), `ST-04` (`UX-12`/`UX-13` Atomic Project+Mode Hash & Browser History), and Full Automated Regression Suites.
- **Raw Live Evidence:** `scratch/test_accept/verify_043_results.json` (18 live API + headless Chrome checks + live `superadmin_personal` empty-window probe; **0 browser console errors, 0 uncaught page errors**).

### 7.1 Stabilization Gate Verdict

> **`0.4.3` Stabilization Gate Verdict: `PASS` (`0 P0`, `0 P1`, `1 P2` [`TEST-10`], `1 P3` [`TEST-11`])**

All four stabilization tracks (`ST-01`–`ST-04`), the refreshed demonstration dataset (`7 of 10` applicable streams counted under untouched governance), the untouched baselines (`nick_personal` 14 launches / 6,350 leaves; `superadmin_personal` 4,066 launches), and all **176 / 176 automated Vitest tests** (`0` TypeScript errors) passed with zero P0/P1 defects. One non-blocking P2 edge-case route-sync defect (`TEST-10`) and one P3 pagination ergonomics observation (`TEST-11`) were uncovered and logged below in standard 9-field format.

---

### 7.2 Automated Test Suite Breakdown (`rp-portfolio:0.4.3` — 176 / 176 PASSED)

| Workspace | Category | Test File | Tests Passed | Typecheck (`tsc --noEmit`) |
|---|---|---|---:|---|
| **`bff/`** | Existing Portfolio BFF Suites (Unmodified) | `src/__tests__/adapter.test.ts` | **5 / 5** | 0 errors |
| **`bff/`** | Existing Portfolio BFF Suites (Unmodified) | `src/__tests__/authz.test.ts` | **4 / 4** | 0 errors |
| **`bff/`** | Existing Portfolio BFF Suites (Unmodified) | `src/__tests__/server.test.ts` | **4 / 4** | 0 errors |
| **`bff/`** | Developer Project Analytics Suite | `src/__tests__/projectAnalytics.dev.test.ts` | **7 / 7** | 0 errors |
| **`bff/`** | **Independent Agent B DI + `ST-01` Suite** | **`src/__tests__/projectDashboard.di.test.ts`** | **11 / 11** | 0 errors |
| **`bff/` Subtotal** | *5 test files* | `cd bff && npm run typecheck && npx vitest run` | **31 / 31** | **PASS** |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/__tests__/directionD.acceptance.test.ts` | **22 / 22** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/components/decisionIntegrity.test.ts` | **10 / 10** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/data/api.test.ts` | **7 / 7** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/data/rpEntry.test.ts` | **6 / 6** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/i18n/i18n.test.ts` | **16 / 16** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/state/route.test.ts` | **4 / 4** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/domain/dto.test.ts` | **2 / 2** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/domain/portfolio.test.ts` | **9 / 9** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/domain/projects.test.ts` | **31 / 31** | 0 errors |
| **`prototype/`** | Existing Portfolio / i18n / UI / Route Suites (Unmodified) | `src/domain/rules.test.ts` | **15 / 15** | 0 errors |
| **`prototype/`** | Developer Project State Suite | `src/project/state.test.ts` | **9 / 9** | 0 errors |
| **`prototype/`** | **Independent Agent B DI + `ST-01..ST-04` Suite** | **`src/__tests__/projectDashboard.di.test.ts`** | **14 / 14** | 0 errors |
| **`prototype/` Subtotal** | *12 test files* | `cd prototype && npm run typecheck && npx vitest run` | **145 / 145** | **PASS** |
| **Grand Total** | **17 test files (`135` Portfolio/i18n/UI + `16` Dev Project + `25` Independent DI/Stabilization)** | — | **176 / 176** | **0 errors** |

---

### 7.3 Live Sandbox & Stabilization Verification Matrix (`0.4.3`)

| Area | Check ID | Live / Automated Evidence | Verdict |
|---|---|---|---|
| **Demo Refresh** | `API-DEMO-7-OF-10-COUNTED` | `GET /portfolio/api/overview?refresh=1` (`nick`): exact **`7 of 10`** streams counted (`clearing` 3/3: `#4202`, `#4204`, `#4206`; `risk` 2/3: `#4208`, `#4210` + `1` stale overdue `margin-calc-smoke-staging` `#4132`; `trading` 2/4: `#4212`, `#4214` + `1` interrupted `fix-gateway-conformance-uat` `#4216` + `1` unknown `dropcopy-recon-sit`). | **PASS** |
| **Demo Refresh** | `API-DEMO-RISK-VAR-ENGINE` & `API-DEMO-CLEARING-NCD-SUITE-PATH` | `risk/var-engine-regression-sit` (`#4208`): `Critical` (`84.0%`, `−12.0 pp`), item attrs `component`/`layer`/`priority`, native retries `retryRecovered: 1` & `retryExhausted: 1` (`firstAttemptPassRate: 0.80 -> finalPassRate: 0.84`). `clearing/ncd-settlement-uat` (`#4204`): still metadata-poor (`defaultGroupBy: '__SUITE__'`, `0` item attrs). | **PASS** |
| **Untouched Baseline** | `API-BASELINE-NICK-UNTOUCHED` & `API-AUTHZ-FAIL-CLOSED` | `nick_personal` (`eng-val-20261128-v1`) untouched (`14` launches, `6,350` leaves); `superadmin_personal` untouched (`4,066` launches). Fail-closed `403` verified BOTH directions (`nick -> superadmin_personal: 403`, `admin -> nick_personal: 403`, unauth `401`, all `Cache-Control: private, no-store`). | **PASS** |
| **`ST-01` API** | `API-ST01-SUPERADMIN-BOUNDED-AND-SCOPES` + BFF Vitest `ST-01` | Live `superadmin_personal` (`124 ms`): `scanIncomplete: true`, `totalAvailableLaunches: 4066`, `400` retrieved, `14d` window = exact `2` runs (`#4089`, `#4090`). Exact repeated launch-name scopes (`name:<exactName>`, `>=2`) created cleanly with zero speculative regex grouping. Heterogeneous `obs:all` compare (`#4089` vs `#4090`) sets `allowOfficialDelta: false`, `officialDeltaPp: null`. | **PASS** |
| **`ST-01` UI** | `UI-ST01-SUPERADMIN-14D-DEFAULT` & `30D-AND-ALL-DENSE` + Empty Window Probe + UI Vitest `ST-01` | Default `14d` plots exact `2` runs (`#4089`, `#4090`), `0` X-axis overlaps, `"LATEST OBSERVED QUALITY"` & `"Showing newest 400 of 4,066 launches"` disclosure. `30d` & `All retrieved` plot all **`400` runs** in adaptive dense mode with `13` X-axis labels, **`0` bounding-box overlaps**, working hover tooltip (`#3846 · Launch Trial 2.0.2 · UI · rich · 75.0%`), click-to-anchor (`#3846`), and brush. Live empty-window check on `name:Trial 2.0.2 · UI · rich` (`14d`) shows `0 runs`, pins `LATEST OBSERVED QUALITY #3852 (80.0%, volume -16.7% delta withheld)`, and widen buttons (`Last 30 days` / `All retrieved`) immediately restore `2` plotted runs. | **PASS** |
| **`ST-02` Pagination** | `UI-ST02-L14-2000-PAGINATION-REACHABLE`, `UI-ST02-COMPARE-AND-STABILITY-PAGINATION` + UI Vitest `ST-02` | Live `nick_personal` `L14` (`scale-2000`, `All` 2,000 leaves): `Showing 1–50 of 2,000` (`50` `<HistoryStrip />`s), switched to `100`/page (`Page 1 of 20`), navigated to **`Page 20 of 20` (`Showing 1,901–2,000 of 2,000`, reaching item `#2,000`)**; global filter `order-routing` from Page 20 cleanly reset to `Page 1 of 4` (`Showing 1–100 of 338`). Live Compare `L07→L08`: `Showing 51–100 of 506` (`Page 2 of 11`) while `3×3` matrix stayed page-independent (`10 P→F`). Vitest verified boundaries `0`, `25`, `100`, `500`, `2,000`, and **`5,000`** (needle `#4,999` found via global filter before pagination; Overview `35` component groups paginated `Showing 1–25 of 35`; Stability `100` rows paginated `Showing 1–25 of 100` with `25` `<HistoryStrip />`s). Zero legacy `.slice(0, 100/80/60/15)` caps remain on any main table. | **PASS** *(see `TEST-11` P3)* |
| **`ST-03` Switching** | `UI-ST03-STANDALONE-SWITCH-AND-PREFS` & `UI-ST03-EMBEDDED-PROJECT-SWITCH` + UI Vitest `ST-03` | Standalone `.pj-project-select` (`nick_personal → clearing`) clears stale state (`zeroNickLeak: true`) and preserves `theme: dark`, `tableDensity: comfortable`, `locale: en`. Embedded (`/ui/#clearing/plugin/project-quality`) `.pj-project-select` (`clearing → risk`) switches cleanly inside the iframe (`zeroClearingLeak: true`, renders `VaR` `#4208 84.0% −12.00 pp`) while respecting RP 5.15.6's iframe sandbox with `0` console/page errors. | **PASS** |
| **`ST-04` Routing** | `UI-ST04-ATOMIC-HASH-AND-HISTORY` + `UI-ST04-HASH-RETURN-AFTER-TAB-CLICK-TEST10` | Direct simultaneous project+mode hash (`#/project/nick_personal/overview` → `#/project/clearing/compare`) lands atomically in `clearing` + `Compare`, Browser Back restores `nick_personal` + `Overview`, Browser Forward restores `clearing` + `Compare`. *(Edge case after clicking an in-app mode tab via `replaceState` logged as `TEST-10` P2.)* | **PASS** *(P2 edge case `TEST-10`)* |

---

### 7.4 New Findings Logged in `0.4.3` Stabilization (`TEST-10`, `TEST-11`)

#### `TEST-10` — Direct Hash Navigation Back to Initial Mode Ignored After In-App Mode Tab Click (`replaceState` Route Desync)
- **Finding ID:** `TEST-10`
- **Severity:** **P2 (Medium — Non-Blocking Edge Case)**
- **Affected workspace:** `prototype/` (`prototype/src/project/ProjectApp.tsx` L276–287, L522–540)
- **Reproduction steps:**
  1. Open `/portfolio/#/project/nick_personal/overview` (`App.tsx` `useHashRoute()` sets `routeMode = 'overview'`, `ProjectApp` sets `lastAppliedRouteRef.current = { project: 'nick_personal', mode: 'overview' }`).
  2. Click the in-app **`Stability & Timing`** mode tab (calls `setMode('stability')`; L538 updates URL via `window.history.replaceState` to `#/project/nick_personal/stability?...`, which does NOT notify `App.tsx`'s `useHashRoute()`).
  3. Navigate directly via URL bar, bookmark, or `window.location.hash = '#/project/nick_personal/overview'`.
- **Expected result:** Changing `window.location.hash` from `#/project/nick_personal/stability` to `#/project/nick_personal/overview` switches the active workspace back to **`Overview`**.
- **Actual result:** `ProjectApp.tsx` L279 checks `if (clean === prev.project && routeMode === prev.mode) return;` — because `App.tsx`'s `routeMode` stayed `'overview'` across the `replaceState` tab click, `routeMode === prev.mode` is `true`, so the effect returns early! The UI remains stuck on **`Stability & Timing`** while the browser hash reads `#/project/nick_personal/overview` (`hasOverviewCard: false`).
- **Supporting evidence:** Live headless Chrome `verify_043_results.json` (`UI-ST04-HASH-RETURN-AFTER-TAB-CLICK-TEST10`: `{ hash: "#/project/nick_personal/overview", activeTab: "Stability & Timing", hasOverviewCard: false }`).
- **Recommended correction:** In `ProjectApp.tsx`, update `lastAppliedRouteRef.current.mode` whenever `mode` changes (or compare against live React state `clean === activeProject && routeMode === mode` inside a `hashchange`-triggered route revision counter, or route mode tab clicks via `navigate(projectHref(...), true)` so `useHashRoute()` stays synchronized with in-app mode switches).
- **Retest status:** `OPEN — Logged in 0.4.3 Stabilization (P2 non-blocking)`

#### `TEST-11` — `TablePagination` Lacks `First` / `Last` or Direct Page Jump Control for High-Page-Count Tables
- **Finding ID:** `TEST-11`
- **Severity:** **P3 (Low — Ergonomic Polish)**
- **Affected workspace:** `prototype/` (`prototype/src/project/components/TablePagination.tsx`)
- **Reproduction steps:**
  1. Open `nick_personal` → `PERF · regression · scale-2000` (`L14`, 2,000 cases) → Failures → `All (2,000)`.
  2. Attempt to jump directly to the end of the table (`Page 40 of 40` at 50/page, or `Page 20 of 20` at 100/page).
- **Expected result:** Users can jump directly to `First` / `Last` (or choose a page number) in addition to stepping via `Previous` / `Next`.
- **Actual result:** `TablePagination.tsx` renders only `Previous`, `Page X of Y`, `Next`, and `Rows per page (25/50/100)`. Every row (including item `#2,000`) is functionally reachable without truncation, but reaching page 20/40 without filtering requires 19/39 sequential `Next` clicks.
- **Supporting evidence:** Live Chrome `UI-ST02-L14-2000-PAGINATION-REACHABLE` (`verify_043_results.json` L384–398) and `TablePagination.tsx` L65–87.
- **Recommended correction:** Add compact `First` / `Last` icon buttons (or a lightweight page selector/input) when `totalPages > 2`.
- **Retest status:** `OPEN — Logged in 0.4.3 Stabilization (P3 polish)`
