# Quality Intelligence Suite V1.1 — Independent Functional Regression & Acceptance Report

- **Author:** Agent B — Independent Test Agent (Senior SDET, Test Architect, and Engineering Product User)
- **Date:** 2026-11-29
- **Candidate Under Test:** **`rp-portfolio:0.5.1`** (Helm release `rp-portfolio` Revision **`11`**; preserving frozen V1.0 `rp-portfolio:0.4.3` at Rev `9` and `0.5.0` at Rev `10`)
- **Image Digest:** `sha256:8527b9ffd81e3acd13c2e0d66794da61b8d50e4949508c5b48db7ca595361a9b`
- **Live Served Assets Verified:** `assets/index-DjupBBkp.js`, `assets/index-C31zeCRC.css`
- **Git Baseline & Branch:** Frozen V1.0 `542298a` (`tag: v1.0.0`) → branch `v1.1-product-craft`
- **Live Sandbox Origin:** `http://rp-2607.localhost:18080/ui/` (ReportPortal `5.15.6`, plugin `portfolio-overview` v0.4.0)
- **Test Plan Reference:** `/Users/nick/.gemini/antigravity/brain/fa44b027-db25-4b58-a605-1d10b5aaeb4a/scratch/v1_1_test_plan.md`
- **Raw Live Capture Artifacts:** `scratch/test_accept/verify_v11_results.json`, `scratch/test_accept/verify_v11_part2_results.json`

---

## Executive Summary & Independent Gate Verdict

> **Independent Functional & Regression Gate Verdict (`rp-portfolio:0.5.1`, Helm Rev 11): `PASS`**
> - **Automated Suites:** **`183 / 183` PASSED** (`31 / 31` BFF + `152 / 152` Frontend across `18` test files), **`0` TypeScript errors**, **`0` weakened or deleted V1.0 assertions**.
> - **Live Engineering Journeys & Scale Regressions:** All **`5 / 5` API/AuthZ/Oracle checks**, all **`6 / 6` live engineering journeys (`V11-J01`–`V11-J06`)**, **`ST-01`** (`superadmin_personal` `400`-run dense mode + exact `name:` empty-window 1-click widen), **`ST-02`** (`L14` `2,000`-case pagination + global filter reset + `0..5,000` Vitest boundaries), and **`VC-UX-01`/`VC-UX-02`** passed with **`0` browser console errors** and **`0` uncaught page errors**.
> - **New Defects Found in V1.1:** **`0` P0, `0` P1, `0` P2, `1` P3** ([`TEST-12`](#test-12--projectchrome-topbar-retains-fallback-scope-and-tab-badge-while-unavailable-scope-banner-is-active), non-blocking chrome polish on unavailable-stream URLs).
> - **V1.0 Deferred Boundary Disposition:** **`UX-14(a)`**, **`UX-14(b)`**, and **`UX-14(c)`** are all empirically **`CLOSED / VERIFIED`** in `0.5.1`; pre-existing **`TEST-10` (P2)** and **`TEST-11` (P3)** remain accurately bounded as deferred V1.0 items (not V1.1 regressions).

---

## 1. Automated Baseline Non-Regression & Additive V1.1 Test Inventory (`183 / 183`)

Independent diff inspection (`git diff --stat 542298a -- 'bff/src/__tests__/*' 'prototype/src/**/*.test.*'`) confirmed **zero deletions** and **zero weakened assertions** across all `17` frozen V1.0 test files (`prototype/src/project/state.test.ts` received strictly additive V1.1 coverage: `+31` lines, `9 → 10` tests). Agent B added an independent, browser-safe V1.1 acceptance suite at `prototype/src/__tests__/projectDashboard.v11.test.ts` (`6` comprehensive tests covering `PL-01`–`PL-11`, `VC-UX-02`, and `UX-14(a)`).

| Workspace | Category | Test File | V1.0 Frozen | V1.1 Observed | Typecheck (`tsc --noEmit`) |
|---|---|---|---:|---:|---|
| **`bff/`** | Existing Portfolio BFF (Unmodified) | `bff/src/__tests__/adapter.test.ts` | 5 | **5 / 5** | 0 errors |
| **`bff/`** | Existing Portfolio BFF (Unmodified) | `bff/src/__tests__/authz.test.ts` | 4 | **4 / 4** | 0 errors |
| **`bff/`** | Existing Portfolio BFF (Unmodified) | `bff/src/__tests__/server.test.ts` | 4 | **4 / 4** | 0 errors |
| **`bff/`** | Developer Project Analytics (Unmodified) | `bff/src/__tests__/projectAnalytics.dev.test.ts` | 7 | **7 / 7** | 0 errors |
| **`bff/`** | **Independent Agent B DI + `ST-01` (Unmodified)** | **`bff/src/__tests__/projectDashboard.di.test.ts`** | **11** | **11 / 11** | 0 errors |
| **`bff/` Subtotal** | *5 files* (`cd bff && npm run typecheck && npx vitest run`) | — | **31** | **31 / 31** | **PASS** |
| **`prototype/`** | Existing Portfolio / UI / i18n / Route (Unmodified) | `prototype/src/__tests__/directionD.acceptance.test.ts` | 22 | **22 / 22** | 0 errors |
| **`prototype/`** | Existing Portfolio Decision Integrity (Unmodified) | `prototype/src/components/decisionIntegrity.test.ts` | 10 | **10 / 10** | 0 errors |
| **`prototype/`** | Existing Data / Entry / State (Unmodified) | `prototype/src/data/api.test.ts` | 7 | **7 / 7** | 0 errors |
| **`prototype/`** | Existing Data / Entry / State (Unmodified) | `prototype/src/data/rpEntry.test.ts` | 6 | **6 / 6** | 0 errors |
| **`prototype/`** | Existing Localization (Unmodified) | `prototype/src/i18n/i18n.test.ts` | 16 | **16 / 16** | 0 errors |
| **`prototype/`** | Existing Routing (Unmodified) | `prototype/src/state/route.test.ts` | 4 | **4 / 4** | 0 errors |
| **`prototype/`** | Existing Domain Rules (Unmodified) | `prototype/src/domain/dto.test.ts` | 2 | **2 / 2** | 0 errors |
| **`prototype/`** | Existing Domain Rules (Unmodified) | `prototype/src/domain/portfolio.test.ts` | 9 | **9 / 9** | 0 errors |
| **`prototype/`** | Existing Domain Rules (Unmodified) | `prototype/src/domain/projects.test.ts` | 31 | **31 / 31** | 0 errors |
| **`prototype/`** | Existing Domain Rules (Unmodified) | `prototype/src/domain/rules.test.ts` | 15 | **15 / 15** | 0 errors |
| **`prototype/`** | Developer Project State (Additive `+1`) | `prototype/src/project/state.test.ts` | 9 | **10 / 10** | 0 errors |
| **`prototype/`** | **Independent Agent B DI + `ST-01..04` (Unmodified)** | **`prototype/src/__tests__/projectDashboard.di.test.ts`** | **14** | **14 / 14** | 0 errors |
| **`prototype/`** | **NEW Independent Agent B V1.1 Suite (`PL-01..PL-11`)** | **`prototype/src/__tests__/projectDashboard.v11.test.ts`** | — | **6 / 6** | 0 errors |
| **`prototype/` Subtotal** | *13 files* (`cd prototype && npm run typecheck && npx vitest run`) | — | **145** | **152 / 152** | **PASS** |
| **Grand Total** | **18 test files** | — | **176** | **183 / 183** | **0 errors** |

---

## 2. Live Sandbox API, AuthZ Parity, Untouched Baseline & Independent Oracle Checks

All live API checks were executed strictly read-only against `http://rp-2607.localhost:18080` (`rp-portfolio:0.5.1`) using in-memory environment credentials only.

| Check ID | Area | Independent Live Verification Evidence (`0.5.1`) | Verdict |
|---|---|---|---|
| `API-01-ASSETS-AND-HEALTH` | Deployment | `/portfolio/` serves exact `index-DjupBBkp.js` & `index-C31zeCRC.css`; `/portfolio/healthz` returns `200 {"status":"ok"}` with zero user/project metadata. | **PASS** |
| `API-02-AUTHZ-PARITY` | Security / AuthZ | Unauthenticated `/portfolio/api/overview` & `/projects/nick_personal/overview` → `401`. Non-admin `nick` → `nick_personal`/`clearing`/`risk`/`trading` = `200`, `superadmin_personal` = **`403`**. Admin token → `superadmin_personal` = `200`, `nick_personal` = **`403`** (`ADMIN_SEE_ALL_PROJECTS=false` fail-closed). All protected responses carry `Cache-Control: private, no-store`. | **PASS** |
| `API-03-PORTFOLIO-7-OF-10` | Untouched Governance | `GET /portfolio/api/overview?refresh=1` (`nick`): exact **`7 of 10`** applicable streams counted (`95.6%`); `risk/var-engine-regression-sit` (`#4208`, `84.0%`, prev `#4207`); `risk/margin-calc-smoke-staging` (`#4132`, `freshness: stale`); `trading/fix-gateway-conformance-uat` (`#4216`, `INTERRUPTED`, `13` ran); `trading/dropcopy-recon-sit` (`latest: null`). | **PASS** |
| `API-04-NICK-ORACLE-RECONCILE` | Independent Oracle | `nick_personal` (`eng-val-20261128-v1`) untouched (`14` launches `#4155–#4168`); `L07→L08` compare reconciles 100% with `scratch/independent_oracle.json`: **`484` exact unique matches**, **`10 P→F`**, **`6 F→P`**, **`13 F→F`**; `L08` anchor retry summary reconciles exact **`0.92 → 0.936`** (`92.0% → 93.6%`). | **PASS** |
| `API-05-SUPERADMIN-ST01` | Scale / `ST-01` | `superadmin_personal` (`admin`, `161 ms`): `scanIncomplete: true`, **`totalAvailableLaunches: 4066`**, `400` launches retrieved, `6` exact repeated `name:` scopes created cleanly without speculative regex grouping. | **PASS** |

---

## 3. Independent V1.1 Traceability Matrix (`PL-01`–`PL-11` + `VC-UX-01`/`VC-UX-02`)

| Item | Craft / Visual Ref | Automated Vitest Evidence (`projectDashboard.v11.test.ts` + `state.test.ts`) | Live Sandbox (`rp-portfolio:0.5.1`) Evidence | Verdict |
|---|---|---|---|---|
| **`PL-01`** | `CP-01` (Must) | `ProjectPanel` (`panel-investigate-primary-stream`) & `StreamView` (`streamview-investigate-link`) emit exact `?scope=stream:<id>` (+ `&diag=<id>` when incomplete), preserve project-wide & native RP partial-run links; `parseHash` & `serializeContextParams` round-trip `scope`/`diag`/`f`. | Live `trading` `ProjectPanel` CTA (`Investigate FIX gateway conformance · UAT →`) carries `?scope=stream%3Afix-gateway-conformance-uat&diag=4216` and lands directly on `#4216` with `focused-diagnostic-banner` (never substituting healthy `OMS`). `risk` `StreamView` CTA lands directly on `VaR SIT #4208`. Unavailable `?scope=stream:nonexistent-stream-999` shows `role="alert"` `unavailable-scope-banner` (`hasKpiCard: false`, 4 valid scope buttons, zero silent healthy substitution; minor topbar chrome nit logged as `TEST-12`). Unauthorized `nick → superadmin_personal` fails closed (`Project access unavailable`, zero `nick_personal` DOM leak). | **PASS** *(P3 nit `TEST-12`)* |
| **`PL-02`** | `CP-02` (Must) | All 5 freshness states verified in `OverviewWorkspace` (`Current Qualified Quality` + `[C]`, `Last qualified quality` + `Overdue` badge + `#4132` + `[L]`, `Current execution incomplete` + `[L]` never substituting `100.0%`, `No qualified evidence` in both 0-diag & diag-only cases, `Latest Observed Quality` + `Anchor #4090 · no comparable baseline`). | Live `risk / VaR SIT #4208`: `Current Qualified Quality` + `[C]`. Live `risk / Margin calc smoke #4132`: **`Last qualified quality`**, `Overdue` badge, `on #4132 · 20 / 20 passed`, Timeline pin **`[L]`** & legend **`L Last qualified`**. Live `trading / FIX gateway #4216`: **`Current execution incomplete`** (refuses `#4215 100.0%`), **`[L]`** pin. Live `trading / dropcopy-recon-sit`: **`No qualified evidence`**. Live `nick_personal` & `superadmin_personal`: **`Latest Observed Quality`** + `Anchor #4090 · no comparable baseline` (`UX-14(a)` closed). | **PASS** |
| **`PL-03`** | `CP-03` (High) | Unfiltered Compare (`25` exact + `2` outside-matrix) keeps `Execution pair · unfiltered` & `(25 exact matches)` with **zero `"of"`** across mixed populations; filtered (`component: monte-carlo`) displays `(6 of 25 exact matches)`, `Filtered`, `component: monte-carlo`, `21 rows hidden by shared filter`, and `Selected: 2 matching`. | Live `risk / VaR SIT` (`#4115 → #4208`): unfiltered `Execution pair · unfiltered` + `(25 exact matches)` → filtered `f=component=monte-carlo` displays **`(6 of 25 exact matches)`**, `Filtered`, `Component: monte-carlo`, `(19 rows hidden by shared filter)`, and clicking a cell displays **`Selected: 4 matching`**. Live `nick_personal L07 → L08`: `(484 exact matches)` with `usesOfUnfiltered: false` (never mixes 12 outside-matrix rows into denominator). | **PASS** |
| **`PL-04`** | `VC-01`/`02` (High) | Exact precision strings (`84.0%`, `−12.00 pp`, `+107%`) verified unrounded and unmutated across components. | Live Chrome audit across `1440`/`1384`/`1120`/`968px` (Light & Dark): zero numeric truncation or mutation, exact reconciliation with raw BFF JSON, `0px` document overflow. `VC-UX-01` Light-mode `.pj-ctx-label` computed `rgb(76, 94, 114)` (~`6.6:1` on `#fff`). | **PASS** |
| **`PL-05`** | `CP-07`, `VC-03`/`08` (High) | `hasDistinctRawName` deduplicates identical raw titles (`VaR Monte Carlo convergence`) while preserving genuinely distinct raw names (`com.acme.OrderRoutingSpec#shouldRoute [EU-WEST]`) and full `testCaseId`; Compact renders `.pj-case-sub-compact`, Comfortable renders multi-line `.pj-case-title` + `.pj-case-err`. | Live `nick_personal L08` Failures: **`dupTwinLines: 0`**, Compact row height **`42.5px`** vs Comfortable **`71.7px`**, `VC-UX-02` Compact IDs preserved intact (`compactIdWidths: [107, 107, 107, 107, 107]`, zero collapse), native `RP` links always visible. | **PASS** |
| **`PL-06`** | `CP-06`, `VC-03` (High) | `StabilityWorkspace` preserves `Shift` column (`+107%`), deduplicated titles, and pagination across `0`, `25`, `100`, `500`, `2,000`, `5,000` items. | Live `risk / VaR SIT #4208` Stability across **`1440`, `1384`, `1120`, and `968px`**: **`tableInnerScroll: 0`**, **`docOverflow: 0`**, `Shift` header & `+107%` cell **`shiftVisibleWithoutScroll: true`** (`shiftRightDeltaFromScroller: 0`) at EVERY tested width! Live `L14` `2,000`-case pagination reaches `#2,000` (`Page 20 of 20`) and resets to `Page 1 of 4` (`338`) on global filter. | **PASS** |
| **`PL-07`** | `CP-05`, `VC-05`/`06` (High) | Brushed `OverviewWorkspace` renders `timeline-active-boundary`, splits muted (`stroke-dasharray="3 3"`, `opacity="0.28"`) vs active segments, mutes out-of-brush gap bands (`opacity="0.28"`), and keeps diagnostics in orthogonal firewall lane outside denominators. | Live `trading / FIX gateway #4216`: `Gap · 24 Nov` & `Interrupted #4147/#4184/#4200/#4216 (13)` sit in diagnostic track outside pass-rate series; clicking `#4216` opens diagnostic Inspector drawer with native RP link. Live `clearing / clearing-eod-batch-preprod`: `Last 14 days` (`11` slots, `2` gaps, `9/11 expected`) → `Last 5 runs` (`5` slots, **`0` gaps**, `5/5 expected`); real CDP drag-brush on `14d` renders **`timeline-active-boundary`**, **`mutedSegs: 2`**, **`mutedGaps: 2`**, and working `Reset brush`. `UX-14(b)` & `UX-14(c)` verified closed live; `superadmin_personal` 400-run dense mode `0` X-axis collisions at `1384` & `968px`. | **PASS** |
| **`PL-08`** | `CP-04`, `CP-09`, `VC-07` (High) | Every enabled `3×3` matrix button exposes full contextual `aria-label` (`Baseline Passed to candidate Failed, 2 scenarios`) & `aria-pressed`; Inspector renders `inspector-cohort-cue`, `Compare #4119 (FAILED) against #4208`, `aria-current="true"`, and `AMB(2)` honesty; `HistoryStrip` preserves `AMB` & `.pj-rp-mini`. | Live Compare (`risk` & `nick_personal`): every enabled `.pj-tm-cell` has full transition+count `aria-label` (`Baseline Passed to candidate Failed, 10 scenarios`), `aria-pressed` toggles `1 → 0` on click/clear, `a.pj-rp-mini` links `rpAlwaysVisible: true` without hover. Live Failures (`L08`): `ambCells: 1`, `curOverlapCount: 0` (`.pj-hcell.cur` outline non-overlapping). Live Inspector (`risk #4208`): `inspector-cohort-cue` visible, clicking `#4115` tile pivots directly into Compare `#4115 → #4208`. | **PASS** |
| **`PL-09`** | `VC-09` (Medium) | `EvidenceInspector` renders `inspector-meta-row` (`testCaseId`, `codeRef`, `hash`), severity-tinted log lines, `inspector-copy-logs`; `OverviewWorkspace` History tab renders `history-matrix-skeleton` with real `3 / 8` progress & `Cancel` (no fake timer progress). | Live Inspector (`risk #4208`): structured `inspector-meta-row` & logs rendered; real trusted CDP click on `Copy snippet` updated button state to **`Copied`** (`changedToCopied: true`). Live `nick_personal` Component History Matrix loads cleanly (`72` cells / `8` rows) and unauthorized `403` wipes protected state immediately. | **PASS** |
| **`PL-10`** | `VC-04` (Medium) | Trilingual `en`, `zh-CN`, `zh-TW` JSON key parity verified (`0` missing/extra keys) + rendered DOM checks assert `0` raw `pj.*`/`pf.*`/`cx.*` leaks. | Live Standalone & RP Embedded (`/ui/#clearing/plugin/project-quality`): `Dark` + `zh-CN` + `Comfortable` density persisted cleanly across `clearing → risk` `.pj-project-select` switch (`zeroClearingLeak: true`), **`0` raw i18n keys** across `en`, `zh-CN`, and `zh-TW`, `0px` overflow. | **PASS** |
| **`PL-11`** | `CP-08` (Medium) | Fresh context (`Passed→Failed=0, Reintroduced=3`) auto-selects `Reintroduced (3)` (`aria-pressed="true"`) while preserving canonical tab order; all-empty context renders `feed-empty-state` naming anchor & baseline. | Live `risk / VaR SIT #4208`: fresh load auto-selected **`Reintroduced (3)`** (NOT empty `Passed → Failed (0)`); clicking **`Slow (2)`** persisted across live `Refresh` (`afterRefreshTab: "Slow (2)"`). Live `clearing / ccd-regression-sit #4202` (`100.0%`): auto-selected **`Recovered (2)`** (`2` items) preserving canonical 6-tab order. | **PASS** |
| **`VC-UX-01/02`** | `0.5.1` Polish | `ProjectPanel` test asserts zero `→ →` double arrows; `FailuresWorkspace` Compact test asserts `testCaseId` retention. | Live `trading` `ProjectPanel` footer links have **`hasDoubleArrow: false`**; Light `.pj-ctx-label` = `rgb(76, 94, 114)`; Compact IDs render at `107px` width without vanishing. | **PASS** |

---

## 4. Six Real Engineering Journeys & Scale / Metadata-Poor Regression Results (`0.5.1`)

All journeys executed end-to-end in headless Google Chrome via CDP against live `http://rp-2607.localhost:18080` (`rp-portfolio:0.5.1`). **Runtime cleanliness: `0` console errors, `0` uncaught page errors.**

| Journey / Track | Target Live Fixtures | Key Observed Outcomes (`rp-portfolio:0.5.1`) | Verdict |
|---|---|---|---|
| **`V11-J01`** | Portfolio (`nick`) → `trading` `ProjectPanel` → `FIX gateway UAT #4216` & `dropcopy-recon-sit` | Portfolio `7 of 10` (`95.6%`) + `next-ontrack-summary` (`1 other project on track · clearing`); `ProjectPanel` primary CTA carries `scope=stream:fix-gateway-conformance-uat&diag=4216` (`hasDoubleArrow: false`), lands directly on `#4216` with `focused-diagnostic-banner`, `Current execution incomplete` (never substituting `#4215 100.0%`), `[L]` pin & `Last qualified` legend; clicking `#4216` diagnostic track pill opens Inspector with native RP link; `dropcopy-recon-sit` renders `No qualified evidence`; `0px` overflow. | **PASS** |
| **`V11-J02`** | `risk` `StreamView` → `VaR SIT #4208` → What Changed → Inspector → Compare `#4115 → #4208` | `StreamView` CTA lands on `VaR SIT #4208` (`Current Qualified Quality`, `[C]`); What Changed auto-selects **`Reintroduced (3)`**; clicking `Slow (2)` persists through `Refresh`; Inspector shows explicit cohort cue, Copy snippet (`Copy snippet → Copied`), action-labeled tiles; clicking `#4115` pivots to Compare (`Execution pair · unfiltered`, `25 exact matches`); filtering `component=monte-carlo` updates Matrix to `(6 of 25 exact matches)` + `19 rows hidden`; clicking cell updates `aria-pressed` (`1 → 0` on clear) + `Selected: 4 matching`; `RP` mini links always visible without hover. | **PASS** |
| **`V11-J03`** | `risk / margin-calc-smoke-staging #4132`, `clearing / eod #4206`, `clearing / ccd #4202`, `clearing / ncd #4204` | Overdue `#4132` shows `Last qualified quality`, `Overdue` badge, `on #4132 · 20 / 20 passed`, `[L]` pin & `Last qualified` legend; `UX-14(b)` tooltip closes on window switch (`14d → 7d`); `UX-14(c)` Slot-0 `98px` clears Y-axis ticks `84px`; `clearing/eod` switches `14d` (`11` slots, `2` gaps) → `5r` (`5` slots, `0` gaps, `5/5 expected`) and drag-brush renders `timeline-active-boundary`, `mutedSegs: 2`, `mutedGaps: 2`, `Reset brush`; `ccd #4202` auto-selects `Recovered (2)`; `ncd #4204` degrades cleanly to `Suite Path` (`100.0%`). | **PASS** |
| **`V11-J04`** | `risk / VaR SIT #4208` Stability across `1440`, `1384`, `1120`, `968px` | `Shift` header & `+107%` cell visible without horizontal scroll (`tableInnerScroll: 0`, `docOverflow: 0`) at ALL 4 widths; retry KPI exact (`First-attempt 80.0% → Final 84.0%`, `1` recovered, `1` exhausted, `12.0s` overhead). | **PASS** |
| **`V11-J05`** | Unavailable scope URL, `403` fail-closed, Standalone + RP Embedded `/ui/#clearing/plugin/project-quality` | Unavailable `?scope=stream:nonexistent-stream-999` renders `role="alert"` banner (`hasKpiCard: false`, 4 valid scope buttons, recovery works; see P3 `TEST-12`); `nick → superadmin_personal` renders `Project access unavailable` with zero `nick_personal` DOM leak; `Dark` + `zh-CN` + `Comfortable` persist across `clearing → risk` standalone switch (`zeroClearingLeak: true`, `0` raw keys); `zh-TW` Compare has `0` raw keys; live RP embedded iframe switches `clearing → risk` (`100.0% → 84.0%`, `VaR` visible, `0` raw keys, `0px` overflow). | **PASS** |
| **`V11-J06` + `ST-02`** | `nick_personal` (`L07→L08` & `L14` `scale-2000`) | `Latest Observed Quality`; History Matrix loads (`72` cells); `L08` Failures `dupTwinLines: 0`, `ambCells: 1`, `curOverlapCount: 0`, Compact `42.5px` (`107px` ID widths) vs Comfortable `71.7px`; `L07→L08` Compare `(484 exact matches)` (`usesOfUnfiltered: false`), `Baseline Passed to candidate Failed, 10 scenarios`; `L14` `All (2,000)` renders `Showing 1–50 of 2,000` (`50` DOM rows, `50` `.pj-hist-strip`s), `100`/page Page 20 reaches `Showing 1,901–2,000 of 2,000`, global `order-routing` facet resets cleanly to `Showing 1–100 of 338 (Page 1 of 4)` and carries cleanly into filtered Compare (`Page 1–2 of 7`, `343`) & Stability (`Page 1 of 4`, `85`, filtered KPI `94.1% → 95.3%`). | **PASS** |
| **`ST-01` Scale** | `superadmin_personal` (`admin`, `4,066` launches) | `14d` = exact `2` runs (`#4089`, `#4090`), `Latest Observed Quality`, bounded `400 of 4,066` notice, `Anchor #4090 · no comparable baseline` (`UX-14(a)` closed); `30d` = `400` runs dense mode with **`0` X-axis collisions** & `0px` overflow at `1384px` and `968px`; exact `name:ledger-developer-final-release-8f44c10-plain-F01` in `14d` shows calm empty-window panel (`hasHeteroNotice: false`) and 1-click `Last 30 days` widens immediately to `2` runs. | **PASS** |

---

## 5. Finding Register & V1.0 Deferred Boundary Disposition

### 5.1 New Non-Blocking Finding Logged in V1.1 (`0.5.1`)

#### `TEST-12` — `ProjectChrome` Topbar Retains Fallback Scope and Tab Badge While Unavailable-Scope Banner Is Active
- **Finding ID:** `TEST-12`
- **Severity:** **P3 (Low — Minor Chrome Consistency Polish, Non-Blocking)**
- **Affected workspace:** `prototype/` (`prototype/src/project/ProjectApp.tsx` L489–492, L995, L1032–1034)
- **Reproduction steps:**
  1. Authenticate as `nick` and navigate directly to `/portfolio/#/project/trading/overview?scope=stream:nonexistent-stream-999`.
  2. Inspect both `<main>` and the topbar `ProjectChrome` (`Scope` `<select>` and `Failures` mode tab badge).
- **Expected result:** `<main>` refuses silent healthy substitution with an explicit unavailable-stream alert banner, AND `ProjectChrome` clears/neutralizes the Scope selector (`""` / placeholder) and suppresses unrelated fallback tab counts (`failCount`, `diagCount`) until the user picks a valid stream.
- **Actual result:** `<main>` correctly refuses healthy substitution and renders `data-testid="unavailable-scope-banner"` (`role="alert"`, `hasKpiCard: false`, explicit stream chooser pills), so no healthy pass rate is ever presented for the missing stream. However, because `activeScope` still falls back to `overview.scopes[0]` (`stream:oms-core-regression-sit`), `ProjectChrome` displays `stream:oms-core-regression-sit` in the topbar Scope dropdown and `0` on the `Failures` tab badge (`chromeScopeVal: "stream:oms-core-regression-sit"`, `chromeFailTab: "Failures0"`).
- **Supporting evidence:** Live Chrome `verify_v11_results.json` (`V11-J05-EMBEDDED-I18N-UNAVAIL-AUTHZ.unavailCheck`).
- **Recommended correction:** In `ProjectApp.tsx`, when `unavailableScopeTarget` is non-null, pass `scopeId=""`, `anchorLaunchId={null}`, `failCount={null}`, and `diagCount={0}` to `ProjectChrome` (and optionally show a disabled placeholder option matching the missing scope target).
- **Retest status:** `OPEN — Logged in V1.1 (rp-portfolio:0.5.1), Accepted Non-Blocking (P3)`

---

### 5.2 V1.0 Deferred Boundary Tracking Table

Every pre-existing V1.0 deferred item was explicitly re-probed on `rp-portfolio:0.5.1` to distinguish closures from unchanged deferred items:

| V1.0 ID | V1.0 Severity | Description | Live Re-Probe on `rp-portfolio:0.5.1` | V1.1 Status |
|---|---|---|---|---|
| **`UX-14(a)`** | P3 | Breakdown subtitle on heterogeneous/no-baseline scopes read `"compared against baseline none"` | Live `superadmin_personal` `obs:all` now renders **`"Anchor #4090 · no comparable baseline"`** (also asserted in `projectDashboard.v11.test.ts`). | **`CLOSED / VERIFIED`** |
| **`UX-14(b)`** | P3 | Floating timeline `hoverTip` stayed visible if window/scope changed while pointer stayed stationary on SVG | Live `risk / margin-calc-smoke-staging`: real CDP hover opened tooltip (`tipBeforeWinSwitch: true`); switching window `14d → 7d` without moving pointer cleared tooltip (`tipStillOpen: false`). | **`CLOSED / VERIFIED`** |
| **`UX-14(c)`** | P3 | Slot-0 X-label / Slot-0 `GAP` band sat close to / behind left Y-axis tick labels (`margin` `7d`) | Live `risk / margin-calc-smoke-staging` `7d`: Y-axis tick right edge = `84px`, Slot-0 X-label left edge = **`98px`** (`+14px` clear gap), `gap0Left: 892px` (`ux14cSlot0Clear: true`). | **`CLOSED / VERIFIED`** |
| **`TEST-10`** | P2 | Clicking an in-app mode tab (`replaceState`) desyncs `App.tsx` `useHashRoute()` if user navigates directly via hash back to the initial mode | Re-probed live (`V11-J05.test10Probe`): clicking `Stability & Timing` tab then setting `window.location.hash = '#/project/nick_personal/overview'` left UI on `Stability & Timing` (`hasOverviewCard: false`). Standard hash/scope navigation and Back/Forward work cleanly. | **`Deferred V1.0 (P2)`** *(Pre-existing; outside V1.1 scope)* |
| **`TEST-11`** | P3 | `TablePagination` renders `Previous` / `Page X of Y` / `Next` + `Rows per page (25/50/100)` without `First` / `Last` or direct page jump | Re-probed live on `L14` (`2,000` cases): all `2,000` rows remain 100% reachable (`Page 20 of 20`), pagination controls unchanged. | **`Deferred V1.0 (P3)`** *(Pre-existing; outside V1.1 scope)* |

---

## 6. Independence, Data Integrity & Secret Hygiene Attestation

1. **Production Code Independence:** Agent B modified **zero** production source files (`bff/src/*`, `prototype/src/*` outside `prototype/src/__tests__/projectDashboard.v11.test.ts`, `deploy/*`) and **zero** frozen V1.0 test files.
2. **Read-Only ReportPortal Guarantee:** Zero launches, test items, defects, attributes, or plugin registrations were created, modified, reseeded, or deleted in `nick_personal`, `superadmin_personal`, `clearing`, `risk`, or `trading`.
3. **Zero Secret Persistence:** Live sandbox credentials were supplied exclusively via ephemeral in-memory process environment variables and verified absent (`ZERO_SECRET_LEAKS`) from all test files, scratch scripts, JSON outputs, and this acceptance report.
