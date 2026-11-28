# Project Quality Intelligence V1 — Independent UI/UX Acceptance Report

**Acceptance Agent:** Agent C — Independent UI/UX Acceptance Agent (Principal UI/UX Quality Engineer)  
**Final Verified Release Candidate:** Sandbox deployment `rp-portfolio:0.4.2` (Helm release `rp-portfolio` **Revision 8** on `kind-rp2607`, ReportPortal `5.15.6`, REMOTE plugin `portfolio-overview` v0.4.0)  
**Initial Phase 4B Evaluation:** `rp-portfolio:0.4.1` (Helm Revision 7) → **HOLD (`81.5 / 100`, 5 P1 open)**  
**Phase 5 Independent Retest:** `rp-portfolio:0.4.2` (Helm Revision 8) → **GATE 2 PASS (`95.5 / 100`, 0 P0, 0 P1 open)**  
**Authoritative Design Baseline:** `output/project-dashboard-designer-b/project-dashboard-final.html` & `PROJECT_DASHBOARD_FINAL_CHANGES.md`  
**Verification Environment:** Real Headless Google Chrome `158.0.8127.89` (Node 22 WebSocket CDP) against live `http://rp-2607.localhost:18080` (`nick_personal` rich-metadata validation dataset + `clearing` metadata-poor governed dataset, standalone & live ReportPortal embedded iframe)  
**Last Verified:** 2026-11-28  

---

## Executive UX Verdict (Gate 2)

| Gate / Metric | Phase 4B (`0.4.1`) | Phase 5 Retest (`0.4.2`) |
|---|---|---|
| **Gate 2 UI/UX Acceptance Verdict** | HOLD (Remediation Required) | **PASS — RELEASE CANDIDATE READY (Subject to Product Owner Sign-off)** |
| **100-Point Professional UX Rubric Score** | `81.5 / 100` | **`95.5 / 100`** *(Target: `>= 90 / 100` + `0` unresolved P0/P1)* |
| **Open Findings Summary** | `0 P0 · 5 P1 · 5 P2 · 1 P3` | **`0 P0 · 0 P1 · 1 P2 (non-blocking) · 1 P3 (non-blocking)`** |
| **Browser Console / Page Runtime Errors** | `0 / 0` | **`0 / 0`** across all Phase 4B & Phase 5 live CDP runs |
| **Portfolio Regression Smoke (`#clearing/plugin/portfolio`)** | PASS (`0px` overflow) | **PASS (`metrics` rendered, `0px` overflow)** |

### Summary Assessment
Following Phase 4B's demanding independent review, Developer (Agent A) resolved **all 5 P1 findings (`UX-01`–`UX-05`)**, **all 5 P2 findings (`UX-06`–`UX-10`)**, and **all 6 polish items in `UX-11`** without redesigning the approved visual direction or introducing regressions.

Live Phase 5 retesting in headless Chrome `158.0.8127.89` verified:
- **Design Fidelity & Responsive Polish:** All 9 Failures columns (`Scenario`, `Lifecycle`, `Component`, `Layer`, `Prio`, `Defect`, `Recent History`, `Duration`, `RP`) fit cleanly in `1116/1116px` at `1384×900` (`0px` overflow across `1864`/`1384`/`1224px`), topbar tabs have **`0` collisions** at `968×820` standalone AND live ReportPortal `1024×820` (`968px` iframe with `Full view ↗`), and `1224×800` Cell 4 (`REPORTING CONFIDENCE / Observed only`) renders with zero clipping.
- **Analytical Interactions:** Historical anchor `#4156` now compares strictly against chronological prior `#4155` (never future `#4161`), horizontal Timeline drag-brushing works smoothly across 100% of the shaded plot area and from run nodes (`Brushed: #4155 → #4159`, `Reset brush`), and URL hash project switches wipe prior-project Compare badges immediately (`Compare 51` leak eliminated).
- **Theme, Contrast & Localization:** `0` WCAG AA contrast failures across Light Overview/History/Compare/Stability and Dark Overview; `0` English diagnostic track leaks in `zh-CN`/`zh-TW` (`運行中斷 #4163 (120)`, `臨時運行 #4164`, `缺失 · 11月25日`), single-line `−4.69 個百分點` deltas, `批次` cohort wording, and clean Hong Kong Traditional Chinese (`可選表格欄`, `耗時欄`).
- **Residual Non-Blocking Items Documented Transparently:** One minor P2 (`UX-12`: at `968px`, `position: absolute` `.visually-hidden` inside `ExternalLink` in the scrolled Failures table escapes `.pj-table-scroll` because `.pj-table-scroll` lacks `position: relative`, producing `107px` blank `html` scroll while `bodyScrollW=968px` and visual card layout remain cleanly contained) and one minor P3 (`UX-13`: simultaneous project+mode URL hash change preserves previous mode until tab click; plus two `4.41`/`4.47` edge contrast micro-nits and slight Stability Timing right-panel inner scroll `618/701px` at `1384px`).

---

## 1. 100-Point Professional UI/UX Evaluation Rubric (Phase 4B → Phase 5)

| # | Dimension | Max | Phase 4B (`0.4.1`) | Phase 5 (`0.4.2`) | Phase 5 Verified Evidence Basis |
|---|---:|---:|---:|---:|---|
| 1 | **Design Fidelity** | 25 | 20.5 | **24.0** | Faithful preservation of Designer B + selective A V2 across all 4 workspaces, Direction D tokens, `DI-01`..`DI-07`, `FR-01`..`FR-08`, `Passed → Failed` unity, `Reporting Confidence`, clean Compare matrix `(484 unique matched)` & `Baseline ↓`, all 9 Failures cols visible at `1384px`. (`−1.0`: Stability col-1 `175px` pushes `Shift` into contained `618/701px` scroll at `1384px`.) |
| 2 | **Visual Hierarchy & Sophistication** | 15 | 13.0 | **14.5** | Calm, refined editorial hierarchy across Light & Dark themes; `0` topbar collision even in live RP `1024×820` (`968px` iframe); clean `1224px` Signal Strip; crisp CJK typography. (`−0.5`: two `4.41`/`4.47` micro-contrast nits in Failures.) |
| 3 | **Analytical Interaction Quality** | 20 | 14.5 | **19.5** | All 13 interactions verified live: chronological anchor `#4156 vs #4155` + earliest `#4155` guard, Timeline drag-brush through shaded plot & from nodes + Reset, `B1` heatmap & cell drill, `B2` `3×3` + Outside-Matrix, `DI-06` ownership (`Saved in Failures: TI`), `FR-01`..`FR-08`, zero cross-project state leak across dropdown/hash/RP-iframe switches. (`−0.5`: `UX-13` simultaneous project+mode hash route snaps to prior mode.) |
| 4 | **Engineering Task Usability** | 15 | 13.5 | **14.5** | All 9 Failures cols scannable at `1384px`, Guided View Settings (`FR-05`/`FR-06`) passed 100%, project switcher stays mounted during slow L1, honest `Loading evidence…` & `Loading launch analysis…`, crisp `clearing` metadata-poor fallback. (`−0.5`: clicking non-focusable `<tr>` row falls back to `BODY` on Inspector Escape; focusable button triggers restore cleanly.) |
| 5 | **Loading & Interaction Continuity** | 10 | 9.5 | **10.0** | All 8 live CDP Fetch scenarios passed (`2s` L2 skeletons, `10s` chunked L3 progress, `25s` deep L3 non-blocking `47ms` tab switch, slow project-switch race clean, HTTP `500` + Retry, mid-flight Cancel → honest `4 of 9` partial cohort + Reload, HTTP `403` immediate fail-closed wipe); L2 `baseline none` flash fixed & project switcher stays mounted mid-L1. |
| 6 | **Responsive, Accessibility & Localization** | 10 | 6.5 | **8.5** | `0` console/page errors, `0` unnamed controls, `0` topbar collisions across all 4 viewports & live RP `1024px`, `0` Light/Dark contrast fails on Overview/History/Compare/Stability, `0` raw `pj.*` leaks, `0` English SVG leaks in `zh-CN`/`zh-TW`, clean HK TC. (`−1.5`: P2 `UX-12` `968px` Failures `.visually-hidden` `107px` blank `html` scroll + two `4.41`/`4.47` micro-contrast edges.) |
| 7 | **Visual Consistency & Polish** | 5 | 4.0 | **4.5** | All punctuation, singular/plural ICU grammar, eyebrow, and loading copy polish items verified closed. (`−0.5`: minor `UX-13` items.) |
| | **TOTAL** | **100** | **81.5** | **95.5 / 100** | **GATE 2 PASS (`>= 90 / 100`, `0` P0, `0` P1)** |

---

## 2. Visual Fidelity & 4-Viewport Responsive Audit (Refreshed on `rp-portfolio:0.4.2`)

### 2.1 Curated Evidence Gallery (`output/project-dashboard-implementation/evidence/`)
All 12 curated screenshots reflect live `rp-portfolio:0.4.2` (Helm Rev 8) rendered in Chrome `158.0.8127.89` and inspected pixel-by-pixel via `read_file`:

| File | Scope & Viewport | Verified Observation (`0.4.2`) |
|---|---|---|
| [`evidence/01-overview-summary-1384x900.png`](evidence/01-overview-summary-1384x900.png) | `nick_personal` Overview Summary (`1384×900`, Light) | 4-col Signal Strip (`Reporting Confidence / Observed only`), dual-track timeline (`FR-08` no hardcoded threshold), `Passed → Failed (6)` tabs/pills (`UX-08` closed), `0` contrast fails, `0px` overflow. |
| [`evidence/02-overview-history-matrix-1384x900.png`](evidence/02-overview-history-matrix-1384x900.png) | `nick_personal` Overview History Matrix (`1384×900`, Light) | Crisp `B1` heatmap (`#4155–#4162·C` + rose-hatched `#4163 PART`), calm 5-step failure-share scale (`visual scale, not threshold`), `Show numbers` + `12/20/30` depth, `0` contrast fails, `0px` overflow. |
| [`evidence/03-failures-explorer-1384x900.png`](evidence/03-failures-explorer-1384x900.png) | `nick_personal` Failure Explorer (`1384×900`, Light) | **`UX-01` FIXED:** All 9 columns (`Scenario`, `Lifecycle`, `Component`, `Layer`, `Prio`, `Defect`, `Recent History`, `Duration`, `RP`) fit cleanly in `1116/1116px` (`0px` overflow), `Passed → Failed` pills, sticky `Local`/`Shared` Facet Rail. |
| [`evidence/04-compare-matrix-1384x900.png`](evidence/04-compare-matrix-1384x900.png) | `nick_personal` Compare (`1384×900`, Light) | **`UX-08` FIXED:** `3×3 Exact Transition Matrix (484 unique matched)`, single `Baseline ↓`, `Candidate-only (no baseline)`, `Baseline-only (absent in candidate)`, `0` contrast fails, `0px` overflow. |
| [`evidence/05-stability-timing-1384x900.png`](evidence/05-stability-timing-1384x900.png) | `nick_personal` Stability & Timing (`1384×900`, Light) | `16 flaky candidates` (`FR-01`), `First-attempt 92.0% → Final 93.6%`, `Wall clock ≠ sum of item durations`, widened col-1 (`175px`), `0` contrast fails, `0px` page overflow. |
| [`evidence/06-evidence-inspector-1384x900.png`](evidence/06-evidence-inspector-1384x900.png) | `nick_personal` Evidence Inspector (`1384×900`, Light) | `530×900px` right `<dialog>`, `Loading evidence…` while fetching (`UX-11`), exact `testCaseId`/`codeRef`/`hash`, Final/Cumulative/Retry overhead, Baseline vs Candidate RP links, 8-run history grid, real dark log excerpt. |
| [`evidence/07-dark-theme-overview-1384x900.png`](evidence/07-dark-theme-overview-1384x900.png) | `nick_personal` Overview (`1384×900`, **Dark Theme**) | Cohesive slate-charcoal Direction D dark palette; `0` WCAG AA contrast failures on Overview, `0px` overflow. |
| [`evidence/08-clearing-metadata-poor-1384x900.png`](evidence/08-clearing-metadata-poor-1384x900.png) | `clearing` Governed Metadata-Poor Overview (`1384×900`, Light) | `8 / 9 expected · Overdue`, `Missed 25 Nov` gap band with curve break, `Configured critical threshold: 90%` (`FR-08`), `Suite Path (100%)` fallback, clean `Compare` badge (`UX-05` closed). |
| [`evidence/09-responsive-overview-968x820.png`](evidence/09-responsive-overview-968x820.png) | `nick_personal` Overview (`968×820`, Narrowest Iframe Width) | **`UX-02` FIXED:** Zero topbar collision (`45px` bar, clear gap between `Stability & Timing [2]` and `ReportPortal ↗`), Coverage full-width over 3 equal signal cells, `0px` overflow. |
| [`evidence/10-locale-zh-TW-overview-1384x900.png`](evidence/10-locale-zh-TW-overview-1384x900.png) | `nick_personal` Overview (`1384×900`, **`zh-TW` / `zh-HK`**) | **`UX-07` FIXED:** `上報可信度 / 僅實際觀測`, localized SVG pills (`運行中斷 #4163 (120)`, `臨時運行 #4164`), single-line `−4.69 個百分點`, `通過 → 失敗 (6)`, `0` raw `pj.*` leaks. |
| [`evidence/11-rp-embedded-project-quality-1440x900.png`](evidence/11-rp-embedded-project-quality-1440x900.png) | Live ReportPortal `5.15.6` Embedded Iframe (`1440×900` → `1384×900`) | Seamless REMOTE plugin sidebar integration + `Full view ↗`, `0px` overflow; also retested live at `1024×820` (`968px` iframe) with **`0` topbar collisions** & `0px` overflow! |
| [`evidence/12-l3-deep-loading-nonblocking-1384x900.png`](evidence/12-l3-deep-loading-nonblocking-1384x900.png) | Live `25s` Deep L3 Stability Loading (`1384×900`) | Honest indeterminate bar (`Computing stability & timing across 8 runs…`), responsive `Cancel`, clean 8-row skeleton, `47ms` tab switch mid-wait. |

### 2.2 Deterministic 4-Viewport Overflow, Collision & Contrast Matrix (`0.4.2`)

| Viewport × Workspace | `docOverflowX` | Topbar Collisions | Contrast Fails (`<4.5:1`) | Unnamed A11y | Console / Page Errors |
|---|---:|---:|---:|---:|---:|
| `1864×1080` — Overview / Failures / Compare / Stability | `0` / `0` / `0` / `0` | `0` | `0` | `0` | `0 / 0` |
| `1384×900` — Overview Summary / History / Compare / Stability | `0` / `0` / `0` / `0` | `0` | **`0` / `0` / `0` / `0`** | `0` | `0 / 0` |
| `1384×900` — Failures (Light / Dark) | **`0` / `0`** (`1116/1116px`) | `0` | `1` (`4.41` hover) / `1` (`4.47` pill) | `0` | `0 / 0` |
| `1224×800` — Overview (Cell 4 unclipped) & Failures | **`0` / `0`** (`990/990px`) | `0` | `0` | `0` | `0 / 0` |
| `968×820` — Standalone Overview / Stability (`en`) | `0` / `0` | **`0` PASS** | `0` | `0` | `0 / 0` |
| `968×820` — Live RP Embedded `1024×820` (`968px` iframe) | **`0`** | **`0` PASS** | `0` | `0` | `0 / 0` |
| `968×820` — Failures (`en` / `zh-CN` / `zh-TW`) | `107` / `56` / `55` (`UX-12` P2; `bodyScrollW=968`, visual card `752px` contained) | **`0` PASS** | `1` (`4.41` hover) | `0` | `0 / 0` |
| `1384×900` — `zh-CN` & `zh-TW` Overview + `clearing` GAP | `0` / `0` | `0` | `0` | `0` | `0 / 0` |

---

## 3. All 13 Analytical Interactions, 8 Resilience Scenarios & Guided View Settings

### 3.1 All 13 Analytical Interactions (4B.3 — **13/13 PASS on `0.4.2`**)

| # | Analytical Interaction | Phase 4B | Phase 5 (`0.4.2`) | Live Verification Evidence |
|---|---|---|---|---|
| **I-01** | Timeline Historical Anchor (`DI-01`) | PARTIAL (`UX-03`) | **PASS** | Clicking `#4156` keeps Current Snapshot pinned (`93.6%`), moves `[B]` strictly to **`#4155`** (`baselinePinOn4155: true`, `baselinePinOn4161: false`), updates Breakdown/What Changed to `#4156 vs #4155`, CTA `Compare #4155 → #4156 →`; earliest `#4155` gracefully displays no-baseline notice. |
| **I-02** | Timeline Drag-Brush Cohort Slicing | FAIL (`UX-04`) | **PASS** | Dragging through shaded area sets `Brushed: #4155 → #4159` + `Reset brush` (`clearedAfterReset: true`); dragging from node `#4156 → #4160` sets `Brushed: #4156 → #4160` without triggering false anchor! |
| **I-03** | Overview `Summary \| History` (`B1`) | PASS | **PASS** | Clean toggle, `Show numbers`, `12/20/30` depth, cell drilldown (`collateral × #4155`) preserves fill inside ring. |
| **I-04** | Component Row Click → Scoped Failures | PASS | **PASS** | Propagates shared `component:<x>` chip directly into Failures. |
| **I-05** | Context Ribbon Scope / Window / Group By / Search (`/`) | PASS | **PASS** | Real scopes, 7 windows, dynamic attribute dimensions, `/` focuses `#pj-global-search`. |
| **I-06** | Filter Ownership Chips (`DI-06`) | PASS | **PASS** | `Shared` stays under `Applied here:`; `Local` discloses `Saved in Failures: TI` (`UX-11` closed) & jumps back cleanly. |
| **I-07** | Failures Faceted Rail + HBar + Defect Bar | PASS | **PASS** | `Local`/`Shared` tagged; HBar & Defect chips cross-filter cleanly. |
| **I-08** | Failures `9×14px` HistoryStrip + `AMBIGUOUS` (`FR-03`) | PASS | **PASS** | Exact `9×14px` cells, `.pj-hcell.AMB` hatched cell, clicking `#4155` opens Inspector directly on Launch `#4155` with exact RP deep link. |
| **I-09** | Compare Selectors + Swap + Quick Pairs + `FR-04` | PASS | **PASS** | Swap flips cleanly; cross-scope `#4165 [DEBUG]` shows `FR-04` mismatch notice & withholds official delta. |
| **I-10** | Compare `3×3` Matrix + Outside-Matrix + Tabs + Group | PASS | **PASS** | Clicking `PASSED → FAILED (10)` filters Diff `51 → 10`; Ambiguous shows `.pj-dup-stack` + `Withheld` duration; single parens `(484 unique matched)` & `Baseline ↓` (`UX-08` closed). |
| **I-11** | Stability & Timing (`FR-01`/`FR-02`/Depth) | PASS | **PASS** | `16 flaky candidates` (`1 flaky candidate` on `clearing`, `1 timing regression` filtered — `UX-11` closed), filter-consistent card recalc, `12/20/30` depth. |
| **I-12** | Evidence Inspector (Logs, Retries, Ambiguous, Diagnostic) | PASS | **PASS** | `Loading evidence…` (`UX-11` closed), on-demand logs, retries, ambiguous siblings, diagnostic drawer, exact RP deep links, Escape + focus restoration to trigger button. |
| **I-13** | ReportPortal Embedded Iframe & Parent Project Switch | PASS | **PASS** | Live `#nick_personal/plugin/project-quality` → `#clearing/plugin/project-quality` cleanly switches & wipes state; `1024×820` (`968px` iframe) has `0` topbar collisions & `0px` overflow (`UX-02` closed). |

### 3.2 All 8 Latency, Fault, Cancel, Project-Switch & 403 Scenarios (4B.4 — **8/8 PASS**)
- **`L-01` (`~2s` L2 delay):** Section skeletons render while L1 Snapshot & Timeline stay interactive; `Loading launch analysis…` replaces transient `baseline none` flash (`UX-11` closed).
- **`L-02` (`~10s` L3 delay):** Localized chunked progress (`Loading cohort runs: 0 / 9…`) + responsive `Cancel`.
- **`L-03` (`~25s` deep L3 delay):** Honest indeterminate bar + `Cancel`, View Settings usable mid-wait, tab switch took `47ms`, completed cleanly.
- **`L-04` (Slow project switch race):** Zero stale contamination from delayed `nick_personal` into `clearing`; `.pj-project-select` now stays mounted (`4` options) throughout slow L1 load (`UX-10` closed).
- **`L-05` (HTTP `500` + Retry):** Calm localized `.pj-notice.danger` with working `Retry` recovery.
- **`L-06` & `L-07` (Mid-flight Cancel & Partial Cohort Disclosure):** Clean abort after chunk 1 → rose-hatched banner `Showing partial cohort (4 of 9 runs loaded before cancellation). Reload full cohort` → `Reload full cohort` restores all `9` runs.
- **`L-08` (HTTP `403` Revocation):** Immediately wipes all protected prior data and renders fail-closed `Project access unavailable` card.

### 3.3 Guided View Settings (`FR-05`, `FR-06`, `FR-07`) — **PASS**
- `Table Density` visual preview cards (`Compact 62.1px` vs `Comfortable 68.1px`), explicit table scope description, workspace-scoped `Optional Table Columns` vs `Inline Signals`, `Duration` → `Duration Δ` disabled dependency + hint, reload persistence, `Reset to default`, and **1-click non-consuming outside-click dismissal (`FR-06`)** all verified passing.

---

## 4. Finding Register & Phase 5 Closure Status (Standard 9-Field Format)

### Closed Findings (`UX-01` – `UX-11`)

#### UX-01 — Failure Explorer Horizontal Overflow & Clipped Rightmost Columns
- **Finding ID:** `UX-01`
- **Severity:** **P1 — Major**
- **Affected workspace:** `Failures` (`en`, `zh-CN`, `zh-TW`; Light & Dark)
- **Reproduction steps:** Open `#/project/nick_personal/failures` at `1864×1080`, `1384×900`, `1224×800`, and `968×820`.
- **Expected result:** `0px` page overflow and all 9 columns visible inside `1116px` at `1384×900`; narrow viewports scroll strictly inside `.pj-table-scroll`.
- **Actual result (Phase 4B):** Overflowed `+134px` (`1384`), `+268px` (`1224`), `+510px` (`968`); `Duration` & `RP` clipped off-screen due to verbose `TEST LAYER ATTRIBUTE`/`PRIORITY ATTRIBUTE`/`DURATION COLUMN` headers and unconstrained grid/panel.
- **Supporting evidence (Phase 5 Retest):** [`evidence/03-failures-explorer-1384x900.png`](evidence/03-failures-explorer-1384x900.png), `report_05_phase5_retest.json` (`at1864.docOverflowX: 0`, `at1384.docOverflowX: 0`, `at1384.all9ColsFitWithoutScroll: true` `1116/1116px` with compact `Layer`/`Prio`/`Duration`/`RP` all visible, `at1224.docOverflowX: 0` `990/990px`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (`min-width: 0; overflow: hidden` on `.pj-panel`, compact `<th>` keys, `8px` cell padding). *(Note: tiny `968px`-only `.visually-hidden` blank-scroll edge case split to non-blocking P2 `UX-12`.)*
- **Retest status:** **CLOSED / VERIFIED (P1 Resolved)**

#### UX-02 — Topbar Navigation Collision at `968px` Narrowest Iframe Width
- **Finding ID:** `UX-02`
- **Severity:** **P1 — Major**
- **Affected workspace:** `Shared` (Top Application Bar — standalone `968×820` & live RP `1024×820` iframe `968px`)
- **Reproduction steps:** Open Overview/Stability/Failures at `968×820` standalone AND live RP `#nick_personal/plugin/project-quality` at `1024×820`.
- **Expected result:** Zero visual overlap between `.pj-mode-tab` buttons and `.pj-topbar-right` controls.
- **Actual result (Phase 4B):** `Stability & Timing [2]` overlapped `ReportPortal ↗` (`"Stability & TimingR 2 ortPortal ↗"` / `"Stability & TiminRe 2 rtPortal ↗ Full view ↗"`).
- **Supporting evidence (Phase 5 Retest):** [`evidence/09-responsive-overview-968x820.png`](evidence/09-responsive-overview-968x820.png), `scratch/ux_accept/retest_shots/02b-rp-embedded-1024x820.png`, `report_05_phase5_retest.json` (`standalone_overview_968.collisionCount: 0`, `standalone_stability_968.collisionCount: 0`, `rp_embedded_1024.collisionCount: 0`, `zh-CN`/`zh-TW` `topbar968.collisionCount: 0`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (responsive topbar compaction & clean breakpoint rules).
- **Retest status:** **CLOSED / VERIFIED**

#### UX-03 — Historical Anchor Compared Against Future Baseline (`#4156 vs #4161`)
- **Finding ID:** `UX-03`
- **Severity:** **P1 — Major**
- **Affected workspace:** `Overview` (Timeline, Component Breakdown, What Changed)
- **Reproduction steps:** Click historical node `#4156` (20 Nov) on `nick_personal` Timeline.
- **Expected result:** Anchor `[A]` moves to `#4156`, baseline `[B]` moves to chronological prior `#4155` (19 Nov), Current Snapshot stays `#4162 (93.6%)`.
- **Actual result (Phase 4B):** Compared `#4156` against future run `#4161` (26 Nov).
- **Supporting evidence (Phase 5 Retest):** `scratch/ux_accept/retest_shots/03-anchor-4156-vs-4155.png`, `report_05_phase5_retest.json` (`snapDuring: "93.6%"`, `compSub: "Anchor #4156 compared against baseline #4155..."`, `feedSub: "#4156 vs baseline #4155..."`, `timelineCompareBtn: "Compare #4155 → #4156 →"`, `baselinePinOn4155: true`, `baselinePinOn4161: false`; earliest `#4155` gracefully displays no-baseline notice).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (explicit chronological `anchorBaselineId` + stale analysis guard).
- **Retest status:** **CLOSED / VERIFIED**

#### UX-04 — Timeline Horizontal Drag-Brushing Swallowed by Shaded Area `<path>`
- **Finding ID:** `UX-04`
- **Severity:** **P1 — Major**
- **Affected workspace:** `Overview` (Dual-Track Timeline)
- **Reproduction steps:** Drag horizontally through the shaded area beneath the pass-rate line (`#4155` → `#4159`) AND starting directly on run node `#4156` → `#4160`.
- **Expected result:** Draws brush box, sets `Brushed:` chip, displays `Reset brush` (which clears cleanly).
- **Actual result (Phase 4B):** Dragging inside the shaded area did nothing because area `<path>` swallowed `mousedown`.
- **Supporting evidence (Phase 5 Retest):** `scratch/ux_accept/retest_shots/04-timeline-brush-active.png`, `report_05_phase5_retest.json` (`shadedAreaDrag.chips: ["Brushed: #4155 → #4159"]`, `hasResetBrushBtn: true`, `clearedAfterReset: true`, `dragFromNode.chips: ["Brushed: #4156 → #4160"]`, `hasAnchorBanner: false`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (`pointerEvents="none"` on decorative SVG layers + `8px` drag-vs-click threshold).
- **Retest status:** **CLOSED / VERIFIED**

#### UX-05 — Cross-Project Stale State Leak (`Compare 51`) on Hash Project Switch
- **Finding ID:** `UX-05`
- **Severity:** **P1 — Major**
- **Affected workspace:** `Shared` (`ProjectApp.tsx` router / Topbar)
- **Reproduction steps:** Load `#/project/nick_personal/compare` (`Compare 51`), then navigate via URL hash to `#/project/clearing/overview`.
- **Expected result:** Immediately aborts in-flight requests and wipes all prior-project state (`Compare 51` never appears under `clearing`).
- **Actual result (Phase 4B):** `routeProject` effect bypassed `switchProjectSafely`, leaking `Compare 51` onto `clearing`.
- **Supporting evidence (Phase 5 Retest):** [`evidence/08-clearing-metadata-poor-1384x900.png`](evidence/08-clearing-metadata-poor-1384x900.png), `report_05_phase5_retest.json` (`nickCompareBadgeBeforeSwitch: "Compare51"`, `clearingCompareTabAfterHashSwitch: "Compare4"`, `leaked51: false`). *(Minor P3 URL-mode preservation note tracked as `UX-13`.)*
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (`routeProject` routed through `switchProjectSafely`).
- **Retest status:** **CLOSED / VERIFIED**

#### UX-06 — Light Mode WCAG AA Contrast (`4.42:1`) on `.pj-ctx-label` & `.pj-chg-tok`
- **Finding ID:** `UX-06`
- **Severity:** **P2 — Minor**
- **Affected workspace:** `Shared` & `Overview` (Light theme)
- **Reproduction steps:** Compute WCAG AA contrast across Light Overview, History, Compare, Stability, Failures.
- **Expected result:** `>= 4.5:1` on `.pj-ctx-label` and `.pj-chg-tok`.
- **Actual result (Phase 4B):** `4.42:1` (`--ink-3` on `--sunken`).
- **Supporting evidence (Phase 5 Retest):** `report_05_phase5_retest.json` (`light_overview: 0`, `light_history: 0`, `light_compare: 0`, `light_stability: 0`, `dark_overview: 0` contrast fails).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (`--ink-2` yielding `5.44:1`).
- **Retest status:** **CLOSED / VERIFIED**

#### UX-07 — Untranslated Timeline Diagnostic Pills & Mid-Word CJK Delta Wrapping (`zh-CN` / `zh-TW`)
- **Finding ID:** `UX-07`
- **Severity:** **P2 — Minor**
- **Affected workspace:** `Overview` (`zh-CN` & `zh-TW`)
- **Reproduction steps:** Switch to `简体中文` and `繁體中文` on `nick_personal` and `clearing` Overview.
- **Expected result:** Fully localized SVG diagnostic pills & `GAP` band, single-line `−4.69 個百分點`, `批次` cohort wording, HK TC column terms.
- **Actual result (Phase 4B):** Hardcoded English `Interrupted #4163 (120)`, `Ad-hoc #4164`, `GAP`; orphan `点`/`點` line wrap; `队列`/`隊列` wording.
- **Supporting evidence (Phase 5 Retest):** [`evidence/10-locale-zh-TW-overview-1384x900.png`](evidence/10-locale-zh-TW-overview-1384x900.png), `scratch/ux_accept/retest_shots/07-zh-CN-overview-1384x900.png`, `report_05_phase5_retest.json` (`engLeaksInSvg: []` in both `zh-CN`/`zh-TW`, `clearingGapSvg: ["缺失", "缺失 · 11月25日", "臨時運行 #4094", "臨時運行 #4107"]`, `ws: "nowrap"`, `hasQueueWord: false`, HK TC `可選表格欄`/`耗時欄`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2`.
- **Retest status:** **CLOSED / VERIFIED**

#### UX-08 — Compare & Lifecycle Terminology (`DI-05`) & Double-Symbol Typos
- **Finding ID:** `UX-08`
- **Severity:** **P2 — Minor**
- **Affected workspace:** `Overview`, `Failures`, `Compare`
- **Reproduction steps:** Inspect lifecycle labels and Compare Transition Matrix / Outside-Matrix labels.
- **Expected result:** `Passed → Failed`, `Candidate-only (no baseline)`, `Baseline-only (absent in candidate)`, single parens `(484 unique matched)`, single `Baseline ↓`.
- **Actual result (Phase 4B):** `New Regression`, `Candidate-only (new)`, `Removed / Baseline-only`, `((484 unique matched))`, `Baseline ↓↓`.
- **Supporting evidence (Phase 5 Retest):** [`evidence/01-overview-summary-1384x900.png`](evidence/01-overview-summary-1384x900.png), [`evidence/03-failures-explorer-1384x900.png`](evidence/03-failures-explorer-1384x900.png), [`evidence/04-compare-matrix-1384x900.png`](evidence/04-compare-matrix-1384x900.png), `report_05_phase5_retest.json`.
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2`.
- **Retest status:** **CLOSED / VERIFIED**

#### UX-09 — Rightmost Signal Strip KPI Clipped at `1224px`
- **Finding ID:** `UX-09`
- **Severity:** **P2 — Minor**
- **Affected workspace:** `Overview` (`1224×800`)
- **Reproduction steps:** Open `#/project/nick_personal/overview` at `1224×800`.
- **Expected result:** Cell 4 lead renders without right-edge clipping.
- **Actual result (Phase 4B):** `"Observed (unconfigured cadence"` clipped closing `)`.
- **Supporting evidence (Phase 5 Retest):** `scratch/ux_accept/retest_shots/09-overview-1224x800.png`, `report_05_phase5_retest.json` (`leadText: "Observed only"`, `whiteSpace: "normal"`, `clippedRight: false`, `strongRight: 1069 <= cellRight: 1211`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2`.
- **Retest status:** **CLOSED / VERIFIED**

#### UX-10 — Standalone Project Switcher Disappeared During Slow L1 Load
- **Finding ID:** `UX-10`
- **Severity:** **P2 — Minor**
- **Affected workspace:** `Shared` (Topbar — standalone mode)
- **Reproduction steps:** Switch from `clearing` to `nick_personal` while `/projects/nick_personal/overview` is delayed `2.8s`.
- **Expected result:** `.pj-project-select` remains mounted and interactive during L1 load.
- **Actual result (Phase 4B):** Unmounted while `overview === null`.
- **Supporting evidence (Phase 5 Retest):** `report_05_phase5_retest.json` (`switcherMountedDuringL1Load: true`, `optionCount: 4`, `selectedValue: "nick_personal"`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2` (`knownProjects` retained across ordinary switches, wiped on 401/403).
- **Retest status:** **CLOSED / VERIFIED**

#### UX-11 — Grouped Copy, Grammar, Eyebrow & Column-Width Polish
- **Finding ID:** `UX-11`
- **Severity:** **P3 — Polish**
- **Affected workspace:** `Inspector`, `Overview`, `Shared`, `Stability`
- **Reproduction steps:** Inspect Inspector loading state, L2 skeleton state, Overview Cell 4 eyebrow, inactive TI chip, singular Stability counts, Stability col-1 width.
- **Expected result:** Contextual loading labels, `Reporting Confidence`, `TI`, proper singular ICU forms, readable col-1.
- **Actual result (Phase 4B):** `"Loading portfolio"`, `"baseline none"` flash, `defect=ti001`, `"1 flaky candidates"`, `"1 timing regressions"`, narrow col-1.
- **Supporting evidence (Phase 5 Retest):** `report_05_phase5_retest.json` (`inspectorLoadingTitle: "Loading evidence…"`, `l2LoadingBanner.leftSub: "Loading launch analysis…"`, `hasBaselineNoneFlash: false`, `inactiveDefectChip: "Saved in Failures: TI"`, `overviewCell4Eyebrow: "Reporting Confidence"`, `1 flaky candidate`, `1 timing regression`, `stabilityCol1Width: 175`).
- **Recommended correction:** Implemented in `rp-portfolio:0.4.2`.
- **Retest status:** **CLOSED / VERIFIED**

---

### Residual Known Non-Blocking Findings (Documented for Gate 2 Transparency)

#### UX-12 — Narrow `968px` Failures Table `.visually-hidden` Blank `html` Horizontal Scroll
- **Finding ID:** `UX-12`
- **Severity:** **P2 — Minor (Non-Blocking)**
- **Affected workspace:** `Failures` at `968×820` only (`1864`/`1384`/`1224px` are all `0px` overflow)
- **Reproduction steps:** Open `#/project/nick_personal/failures` at `968×820` (`en`, `zh-CN`, `zh-TW`) and inspect `document.documentElement.scrollWidth` / scroll horizontally.
- **Expected result:** `documentElement.scrollWidth === 968` (`0px` overflow) while the 9-column table scrolls strictly inside `.pj-table-scroll`.
- **Actual result:** Visual layout and `document.body.scrollWidth` (`968px`, `panelW: 752px`, `panelOv: hidden`) are cleanly contained with zero visual bleed (`scratch/ux_accept/retest_shots/01b-failures-968x820.png`), **but** `ExternalLink`'s `position: absolute` `<span class="visually-hidden">` inside the rightmost `RP ↗` column escapes `.pj-table-scroll` (which has `position: static`), reporting `documentElement.scrollWidth: 1075` (`+107px` in `en`, `+56px` in `zh-CN`, `+55px` in `zh-TW`).
- **Supporting evidence:** `scratch/ux_accept/retest_shots/01b-failures-968x820.png`, `report_05_phase5_retest.json` (`at968.docOverflowX: 107`), live DOM diagnostic (`bodyScrollW: 968`, `panelW: 752`, `panelOv: hidden`).
- **Recommended correction:** Add `position: relative;` to `.pj-table-scroll` (or `.pj-rp-mini`) in `project.css` (1-line fix in next maintenance release).
- **Retest status:** `Accepted Non-Blocking (P2)`

#### UX-13 — Minor Remaining Polish Nits (Simultaneous Hash Mode Route, Micro-Contrast Edges, Stability Timing Scroll)
- **Finding ID:** `UX-13`
- **Severity:** **P3 — Polish (Non-Blocking)**
- **Affected workspace:** `Shared` (`ProjectApp.tsx`), `Failures`, `Stability`
- **Reproduction steps:** (a) Change URL hash simultaneously across both project and mode (`#/project/nick_personal/compare` → `#/project/clearing/overview`); (b) inspect `.pj-case-title` on washed/hovered Failures row (`4.41:1`) and dark `Passed → Failed` pill (`4.47:1`); (c) inspect Stability `Timing Regressions` table at `1384×900` (`618/701px` contained scroll).
- **Expected result:** Simultaneous hash switch lands on `/overview`; contrast `>= 4.50:1` on hover/pill states; all 6 Timing Regressions columns fit `618px` without inner scroll.
- **Actual result:** (a) `switchProjectSafely` preserves prior `mode` (`compare`) instead of `routeMode` (`overview`) while correctly wiping all stale project state; (b) two micro-ratios sit `0.03–0.09` below `4.50:1`; (c) `Shift vs Median` requires slight contained horizontal scroll inside the right Stability card at `1384px`.
- **Supporting evidence:** `report_05_phase5_retest.json`, `scratch/ux_accept/retest_shots/05-stability-1384x900.png`.
- **Recommended correction:** Pass optional `nextMode` to `switchProjectSafely(clean, routeMode)`, nudge hovered `.pj-case-title` to `--ink-2` & dark red pill fg slightly lighter, and shorten Stability Timing headers (`Median`, `Final`, `Cumul.`, `Shift`) in a future polish pass.
- **Retest status:** `Accepted Non-Blocking (P3)`

---

## 5. Separation of Evidence Categories (Phase 4B.7 / Gate 2)

### A. Deterministic Code-Based Findings (`rp-portfolio:0.4.2`)
- **Passed:** `0` console/page errors; `0` unnamed controls; `0` topbar collisions across `1864`/`1384`/`1224`/`968px` & live RP `1024px`; `0px` overflow across all 4 workspaces at `1864`/`1384`/`1224px` and Overview/Compare/Stability at `968px`; all 9 Failures cols visible (`1116/1116px`) at `1384px`; `0` contrast fails on Light Overview/History/Compare/Stability & Dark Overview; all 13 analytical interactions (`I-01`–`I-13`, including chronological `#4156 vs #4155` & full-plot drag-brush); all 8 latency/fault/cancel/403 scenarios (`L-01`–`L-08`); `FR-01`–`FR-08`; `0` raw `pj.*` leaks & `0` English SVG leaks in `zh-CN`/`zh-TW`; live RP iframe switch & Portfolio smoke pass.
- **Residual Non-Blocking:** `UX-12` (P2, `968px` Failures `.visually-hidden` `107px` blank `html` scroll) and `UX-13` (P3, simultaneous hash mode + `4.41`/`4.47` micro-contrast edges).

### B. Professional Visual & Interaction Judgment
- The remediated `rp-portfolio:0.4.2` Release Candidate achieves strong editorial cohesion, calm analytical density, trustworthy visual boundaries (hatching, pinned Current Snapshot, withheld deltas, honest `Observed only` / `flaky candidates`), and smooth non-blocking waiting UX across Light, Dark, `en`, `zh-CN`, and `zh-TW`.

### C. Human Acceptance Still Required (Product Owner)
- Final Product Owner visual and release sign-off on `rp-portfolio:0.4.2`.
- Product Owner confirmation of `zh-CN` / Hong Kong `zh-TW` engineering terminology (`批次`, `波動候選`, `通過 → 失敗`).
- Real-world ergonomic validation of 25-second deep cohort waits on full production-scale suites (`2,000+` cases × `20–30` runs) inside live enterprise ReportPortal deployments.


---

## 6. `rp-portfolio:0.4.3` Final Stabilization UI/UX Addendum (2026-11-28)

**Acceptance Agent:** Agent C — Independent UI/UX Acceptance Agent (Principal UI/UX Quality Engineer)  
**Verified Stabilization Candidate:** Sandbox deployment `rp-portfolio:0.4.3` (Helm release `rp-portfolio` **Revision 9** on `kind-rp2607`, ReportPortal `5.15.6`; `0.4.2` preserved at Rev 8)  
**Verification Environment:** Real Headless Google Chrome `158.0.8127.89` (Node 22 built-in WebSocket CDP) against live `http://rp-2607.localhost:18080` across `1384×900` & `968×900` (standalone) and `1440×900` & `1024×900` (live ReportPortal embedded iframe), Light & Dark themes, `en` / `zh-CN` / `zh-TW`, using authorized non-admin (`nick`) and authorized admin (`superadmin`) sessions  
**Gate Verdict (Stabilization Freeze `0.4.3`):** **PASS — RELEASE FREEZE READY (`98.0 / 100` · `0 P0 · 0 P1 · 0 P2 · 1 P3 [non-blocking]`)**

### 6.1 Updated 100-Point Professional UI/UX Scorecard (`0.4.2` → `0.4.3`)

| # | Dimension | Max | `0.4.2` (Rev 8) | **`0.4.3` (Rev 9)** | Verified `0.4.3` Evidence Basis |
|---|---:|---:|---:|---:|---|
| 1 | **Design Fidelity** | 25 | 24.0 | **24.5** | Stability Timing 6-column table now fits `618/618px` (`0px` inner scroll) in Light & Dark (`UX-13` closed); calm `TablePagination`, 400-run dense timeline, and empty-window panel honor Designer B's restrained editorial tokens. (`−0.5`: subtle Slot-0 left-edge margin graze on Y-axis ticks / Slot-0 `GAP` band.) |
| 2 | **Visual Hierarchy & Sophistication** | 15 | 14.5 | **15.0** | `0` WCAG AA contrast failures across all Light & Dark workspaces (hovered `.pj-case-title` `5.35:1`, Dark `.pj-pill.passed_to_failed` `5.29:1`, Dark `--critical` `6.56:1`); calm refreshed Portfolio hierarchy (`7 of 10` streams) & legible 400-run dense timeline. |
| 3 | **Analytical Interaction Quality** | 20 | 19.5 | **19.5** | Simultaneous project+mode hash routing + Browser Back/Forward fixed (`UX-13`); dense 400-run hover tooltip (with launch name), click anchor (Current Snapshot pinned), drag-brush (`Brushed: #3779 → #3938` + `Reset brush`), 1-click empty-window widen, and page-independent paginated tables all verified live. (`−0.5`: `UX-14` stale `hoverTip` if scope changes without pointer exit.) |
| 4 | **Engineering Task Usability** | 15 | 14.5 | **14.5** | Inspector Escape focus restoration fixed on all trigger types (`TR.clickable`, `BUTTON.pj-hcell`, `ARTICLE.pj-feed-item` — never drops to `BODY`); `.pj-project-select` keeps Project Quality continuous inside RP & preserves theme/locale/density. (`−0.5`: inherent RP 5.15.6 iframe sandbox leaves RP parent sidebar monogram on initial project.) |
| 5 | **Loading & Interaction Continuity** | 10 | 10.0 | **10.0** | `0` console errors and `0` page errors across all 4 live Chrome CDP suites (`nick`, `superadmin`, standalone, embedded RP); instant pagination across `2,000` live cases (`50` DOM rows rendered). |
| 6 | **Responsive, Accessibility & Localization** | 10 | 8.5 | **10.0** | **`UX-12` CLOSED:** exact `0px` horizontal overflow (`scrollWidth - clientWidth === 0`) across `968×900` (Light/Dark/`en`/`zh-CN`/`zh-TW` Failures + Overview/Compare/Stability), `1384×900`, and live RP `1024×900` (`968px` iframe); `0` topbar collisions; `0` unnamed controls; `0` contrast fails; `0` raw `pj.*` leaks. |
| 7 | **Visual Consistency & Polish** | 5 | 4.5 | **4.5** | All prior `UX-13` items closed; 3 minor non-blocking P3 polish items documented transparently as `UX-14`. |
| | **TOTAL** | **100** | **95.5** | **98.0 / 100** | **PASS (`>= 90 / 100`, `0` P0, `0` P1, `0` P2)** |

### 6.2 Targeted Stabilization Verification Matrix (`rp-portfolio:0.4.3`)

| Track / Item | Live Test Scope & Conditions | Deterministic Result | Visual Inspection & Verdict |
|---|---|---|---|
| **Portfolio Overview (Refreshed, `nick`)** | `/portfolio/#/` at `1384×900` Light/Dark & `968×900` Light | `7 of 10` applicable streams counted (`95.6%`, `+1.3 pp` across 7 streams, `1 of 9` interrupted, `2 of 3` management action); `risk` First Follow-up, `trading` Next in Priority, `clearing` On track (`100.0%`); `0px` overflow across `1384`/`968`/Dark; `0` contrast fails; `0` overlaps. | Calm executive editorial hierarchy preserved in Light, Dark, and narrow `968px` ([`043_portfolio_refreshed.png`](evidence/043_portfolio_refreshed.png)). **PASS** |
| **Ordinary Projects (`risk` `VaR engine`, `clearing`, `nick_personal`)** | `1384×900` & `968×900` Light/Dark | `risk` `VaR engine` (`13/13 expected`, `84.0%`, `−12.00 pp vs #4207`) renders enriched components (`monte-carlo`, `risk-limits`, `historical-var`, `curve-bootstrap`) + What Changed (`Reintroduced (3)`, `Slow (2)`); Inspector Escape restores focus to `ARTICLE.pj-feed-item` (`droppedToBody: false`); `clearing` `0px` overflow at `1384`/`968px`. | Clean timeline readability and breakdown density; zero layout defects. **PASS** |
| **`ST-01` Launch-Heavy `14d` (`superadmin_personal`)** | Authorized `superadmin`, default `Last 14 days`, `1384×900` & `968×900` Light/Dark | `2` runs plotted (`#4089`, `#4090 [C]`), matching Coverage (`2 runs`) & Timeline subtitle (`2 observed runs in active window`); bounded retrieval notice (`400 of 4,066 launches`); heterogeneous scope notice; observed-only terms (`Latest Observed Quality`, `observed runs`); `0` SVG text collisions (`1384`/`968`); `0px` overflow; `0` contrast fails. | Crisp 2-run view and honest bounded/heterogeneous disclosure ([`043_superadmin_14d.png`](evidence/043_superadmin_14d.png)). Minor P3 copy nit (`baseline none` in breakdown subtitle) logged under `UX-14`. **PASS** |
| **`ST-01` Dense `30d` (`400` runs, `superadmin_personal`)** | `Last 30 days`, `1384×900` & `968×900` Light/Dark | `data-dense="true"`, `400` runs plotted; **`0` X-axis collisions** & `0` all-text collisions at both `1384×900` and `968×900` (`13` thinned tick labels `#3667..#4090`); hover tooltip visible & readable including Launch name (`ledger-developer-QA202-INDEPENDENT-candidate-plain-F10c`), Pass rate, P/F/S, Wall clock; click selects historical anchor `#3807` while Current Snapshot `#4090` stays pinned; drag-brush sets `Brushed: #3779 → #3938` (`160 runs`) + `Reset brush` clears cleanly. | Highly readable dense pass-rate curve & failure bars in Light & Dark; clean dark floating tooltip ([`043_superadmin_30d_dense.png`](evidence/043_superadmin_30d_dense.png)). **PASS** |
| **`ST-01` Exact Launch Name Scope (`name:...`) & Empty Window** | `name:ledger-developer-final-release-8f44c10-plain-F01` (`14d` empty → 1-click widen `30d`) + `risk` `margin-calc-smoke-staging` (`14d`/`7d`) | Exact `name:` scope in `30d` shows clean 2-run view (`#4020 [B]` → `#4040 [C]`) and **removes heterogeneous scope notice** (`hasHeterogeneousNotice: false`). Same scope in `14d` renders calm empty-window panel (`No runs in active window (Last 14 days) — 2 older runs exist...`) with `[Last 30 days]` / `[All retrieved]` widen buttons while `Latest Observed Quality Pinned #4040` stays pinned; 1-click `[Last 30 days]` restores 2-run timeline immediately. *(Note: `risk` `margin-calc-smoke-staging` live runs are timestamped Nov 20–24 with overdue gaps on Nov 21 & Nov 24, so it displays 4 runs / 2 gaps in `14d` and 3 runs / 2 gaps in `7d` with `Overdue · Last #4132` pinned.)* | Restrained, trustworthy empty-window and gap handling (`0px` overflow, `0` contrast fails). Minor P3 `hoverTip` scope-change reset & Slot-0 `GAP` edge polish logged in `UX-14`. **PASS** |
| **`ST-02` Large Tables & Pagination** | `nick_personal` `scale-2000` (`L14`, `2,000` cases), Compare `L07` vs `L08` (`All (506)`), Stability `Slowest in #4162` (`490` rows) | Failures `All (2,000)`: `Showing 1–50 of 2,000`, `Rows per page [25/50/100]`, `Prev` disabled on Page 1, `Page 1 of 40`, exact `50` DOM rows; `Next` → `Page 2 of 40`; `25` → `Page 1 of 80`; `100` → `Page 1 of 20`; `Table Density` toggles cleanly across paginated rows (`Compact 62.1px` vs `Comfortable 68.1px`); facets stay globally computed across all `2,000` cases. Compare `All (506)`: `Showing 1–50 of 506` (`Page 1 of 11` → `Page 2 of 11`). Stability `Slowest`: `Showing 1–25 of 490` (`Page 1 of 20` → `Page 2 of 20`). | Calm, well-proportioned pagination footer aligned to table edge with zero visual clutter ([`043_failures_l14_paginated.png`](evidence/043_failures_l14_paginated.png)). **PASS** |
| **`ST-03` Project Switching Continuity** | Live RP Embedded (`/ui/#clearing/plugin/project-quality` at `1440×900` & `1024×900`) + Standalone (`/portfolio/#/project/clearing/overview`) | Embedded: `.pj-project-select` visible & cleanly positioned in breadcrumb (`0` collisions, `0px` overflow at `1440×900` & `1024×900` `968px` iframe); switching `clearing` → `risk` keeps Project Quality active (does NOT jump to RP Dashboard), loads `risk` cleanly, and preserves `dark` + `zh-CN` + `Table Density: comfortable`. Standalone: switching `clearing` → `risk` updates URL to `#/project/risk/overview`, preserves `dark` + `zh-TW` + `comfortable`, and Browser Back returns to `clearing`. | Clear in-iframe `risk` breadcrumb switcher ([`043_embedded_project_switch.png`](evidence/043_embedded_project_switch.png)). Sandbox evaluation: RP 5.15.6 enforces `sandbox="allow-same-origin allow-scripts allow-popups"` (no `allow-top-navigation`), so RP's parent sidebar monogram (`CG`) & browser hash remain on `clearing` after in-iframe switch; this is an expected RP platform boundary, mitigated by prominent active project selection in the app topbar. **PASS** |
| **`ST-04` Retest `UX-12` (968px Overflow)** | `nick_personal` Failures (`968×900` Light/Dark/`en`/`zh-CN`/`zh-TW`) + Overview/Compare/Stability (`968×900` & `1384×900`) | Exact `document.documentElement.scrollWidth - document.documentElement.clientWidth === 0` across **all 11 combinations** (`failures_968_light_en: 0`, `dark: 0`, `zh-CN: 0`, `zh-TW: 0`, `overview/compare/stability 968 & 1384: 0`); table scrolls cleanly inside `.pj-table-scroll`; `0` topbar collisions. | Zero horizontal bleed at narrowest viewport ([`043_failures_968px_ux12.png`](evidence/043_failures_968px_ux12.png)). **`UX-12` CLOSED / VERIFIED** |
| **`ST-04` Retest `UX-13` (4 Polish Items)** | Simultaneous hash + Back/Forward; Light hover & Dark contrast; Stability 6-col Timing table (`1384×900`); Inspector Escape focus | (a) `#/project/nick_personal/overview` → `#/project/clearing/compare` lands on `clearing` + `Compare`, Back → `nick_personal/overview`, Forward → `clearing/compare`. (b) Light hovered `.pj-case-title` = **`5.35:1`** (`rgb(83,100,118)` on `rgb(236,241,246)`); Dark `.pj-pill.passed_to_failed` = **`5.29:1`** (`#f6958d` on `rgb(59,55,68)`); Dark `--critical` err text = **`6.56:1`**; `0` contrast failures Light & Dark. (c) Stability Timing 6 columns (`Scenario`, `Component`, `Median`, `Final`, `Cumul.`, `Shift`) fit **`618 / 618px` (`0px` inner scroll)** in Light & Dark. (d) Inspector Escape restores focus to `TR.clickable`, `BUTTON.pj-hcell`, and `ARTICLE.pj-feed-item` (`droppedToBody: false` in all cases). | Crisp Dark theme legibility and full 6-column Timing table fit with zero horizontal scroll ([`043_dark_contrast_timing.png`](evidence/043_dark_contrast_timing.png)). **`UX-13` CLOSED / VERIFIED** |

### 6.3 Curated `0.4.3` Evidence Gallery (`output/project-dashboard-implementation/evidence/043_*.png`)
All 12 prior `0.4.2` evidence PNGs remain untouched; 7 representative `0.4.3` screenshots were captured in Chrome `158.0.8127.89` and inspected via `read_file`:

| File | Scope & Viewport | Verified Observation (`0.4.3`) |
|---|---|---|
| [`evidence/043_portfolio_refreshed.png`](evidence/043_portfolio_refreshed.png) | Refreshed Portfolio Overview (`nick`, `1384×900`, Light) | `7 of 10` applicable streams counted, `95.6%`, `risk` First Follow-up & `trading` Next in Priority cards, `clearing` On track, `0px` overflow, `0` contrast fails. |
| [`evidence/043_superadmin_14d.png`](evidence/043_superadmin_14d.png) | `ST-01` `superadmin_personal` `Last 14 days` (`1384×900`, Light) | `2` runs plotted (`#4089`–`#4090 [C]`), bounded (`400 of 4,066`) & heterogeneous notices, observed-only terminology, `0` SVG overlaps. |
| [`evidence/043_superadmin_30d_dense.png`](evidence/043_superadmin_30d_dense.png) | `ST-01` `superadmin_personal` `Last 30 days` (`1384×900`, Light) | Adaptive dense `400`-run timeline (`13` thinned X-axis labels `#3667..#4090`, `0` collisions), calm pass-rate & failed-case bars. |
| [`evidence/043_failures_l14_paginated.png`](evidence/043_failures_l14_paginated.png) | `ST-02` `nick_personal` `scale-2000` `All (2,000)` (`1384×900`, Light) | Calm pagination bar (`Showing 1–50 of 2,000`, `Rows per page 50`, `Previous / Page 1 of 40 / Next`) with global page-independent left Facets. |
| [`evidence/043_failures_968px_ux12.png`](evidence/043_failures_968px_ux12.png) | `ST-04` `UX-12` `nick_personal` Failures (`968×900`, Light) | Exact **`0px` horizontal overflow** (`scrollWidth === clientWidth === 968`), `0` topbar collisions, clean contained table scrolling. |
| [`evidence/043_embedded_project_switch.png`](evidence/043_embedded_project_switch.png) | `ST-03` Live RP Embedded Switch `clearing` → `risk` (`1440×900`, Light) | `.pj-project-select` clearly shows `risk`, Project Quality remains active with enriched `VaR engine` components (`monte-carlo`, `risk-limits`), `0` collisions. |
| [`evidence/043_dark_contrast_timing.png`](evidence/043_dark_contrast_timing.png) | `ST-04` `UX-13` Stability & Timing (`1384×900`, **Dark Theme**) | `0` contrast fails; right-panel 6-column Timing Regressions table (`Scenario`..`Shift`) fits cleanly in `618/618px` (`0px` inner scroll). |

### 6.4 Updated Finding Register (`0.4.3` Closures & Residual Non-Blocking Polish)

#### UX-12 — Narrow `968px` Failures Table `.visually-hidden` Blank `html` Horizontal Scroll
- **Retest status (`0.4.3`):** **CLOSED / VERIFIED (P2 Resolved)** — `documentElement.scrollWidth - documentElement.clientWidth === 0` across `968×900` Light, Dark, `zh-CN`, and `zh-TW` Failures as well as all 4 modes at `968px` and `1384px` ([`043_failures_968px_ux12.png`](evidence/043_failures_968px_ux12.png)).

#### UX-13 — Minor Polish Nits (Simultaneous Hash Mode Route, Micro-Contrast Edges, Stability Timing Scroll, Inspector Focus)
- **Retest status (`0.4.3`):** **CLOSED / VERIFIED (P3 Resolved)** — Simultaneous hash route + Back/Forward, Light hover (`5.35:1`) & Dark `.pj-pill.passed_to_failed` (`5.29:1`) / `--critical` (`6.56:1`) contrast, Stability Timing 6-column fit (`618/618px` Light & Dark, [`043_dark_contrast_timing.png`](evidence/043_dark_contrast_timing.png)), and Inspector Escape focus restoration (`TR.clickable`, `BUTTON.pj-hcell`, `ARTICLE.pj-feed-item`) all independently verified passing.

#### UX-14 — Residual Minor Post-Freeze Polish Nits (No-Baseline Subtitle Copy, Tooltip Scope-Change Reset, Slot-0 Left-Edge Margin)
- **Finding ID:** `UX-14`
- **Severity:** **P3 — Polish (Non-Blocking)**
- **Affected workspace:** `Overview` (`OverviewWorkspace.tsx`)
- **Reproduction steps:** (a) Open `superadmin_personal` (`obs:all` heterogeneous scope with no comparable baseline) and read the Breakdown panel subtitle; (b) hover a dense 30d timeline point, then change Scope via keyboard/programmatic change while leaving the pointer inside the SVG plot; (c) inspect Slot 0 on `risk` `VaR engine` or `margin-calc-smoke-staging` (`7d` where Slot 0 is `Gap · 21 Nov`).
- **Expected result:** (a) Breakdown subtitle matches adjacent panel phrasing (`no comparable baseline available` rather than `compared against baseline none`); (b) floating `hoverTip` clears automatically whenever `scope.id` or `windowOpt` changes; (c) Slot 0 X-label and Slot-0 `GAP` band sit clear of the left Y-axis tick labels.
- **Actual result:** (a) Breakdown subtitle reads `"Anchor #4090 compared against baseline none."`; (b) `hoverTip` clears on `onMouseLeave` (normal pointer navigation) but remains visible until pointer exit if scope changes programmatically/via keyboard while pointer stays stationary on the SVG; (c) Slot 0 X-label bounding box grazes bottom Y-axis label vertically by `2.5px` (legible ink-to-ink), and Slot-0 `GAP` band translucent amber fill sits behind left Y-axis ticks.
- **Supporting evidence:** [`043_superadmin_14d.png`](evidence/043_superadmin_14d.png), `scratch/ux_accept_043/shots/06e_superadmin_exact_name_scope.png`, `scratch/ux_accept_043/shots/07a_risk_margin_7d.png`, `scratch/ux_accept_043/report_01_nick.json`.
- **Recommended correction:** In a future post-V1 maintenance pass: use dedicated no-baseline copy when `baselineRun === null`, reset `hoverTip`/`hoveredSlotIdx` in a `useEffect([scope.id, windowOpt, overview.project])`, and inset Slot 0 by ~`16px` from `padL`.
- **Retest status:** `Open — Accepted Non-Blocking (P3)`

### 6.5 Separation of Evidence Categories (`rp-portfolio:0.4.3`)
- **A. Deterministic Code-Based Findings (`0.4.3`):** `0` console/page errors across all 4 live Chrome CDP runs; `0` P0, `0` P1, `0` P2 open; `0px` horizontal overflow across all tested viewports (`1440`/`1384`/`1024`/`968px`), themes, and locales (`en`/`zh-CN`/`zh-TW`); `0` WCAG AA contrast failures (`light hover 5.35:1`, `dark passed_to_failed 5.29:1`, `dark critical 6.56:1`); `0` topbar collisions; `0` dense timeline X-axis collisions (`400` runs at `1384` & `968px`); `618/618px` Stability Timing 6-col fit; `2,000`/`506`/`490`-row pagination verified; Inspector Escape focus restoration verified on `TR`, `BUTTON`, and `ARTICLE`; embedded & standalone project switching + preference preservation (`dark` + `zh-CN`/`zh-TW` + `comfortable`) verified; `UX-12` & `UX-13` closed.
- **B. Professional Visual & Interaction Judgment:** `rp-portfolio:0.4.3` delivers an authoritative, calm, production-grade analytical experience at both executive Portfolio scale and 400-run / 2,000-case engineering scale without compromising Designer B's visual language or introducing clutter. The 3 tiny polish nits in `UX-14` and the ReportPortal 5.15.6 sandboxed parent-sidebar monogram constraint do not impede engineering workflows or release readiness.
- **C. Human Acceptance Still Required (Release Freeze Sign-off):**
  - Final Product Owner release freeze sign-off on `rp-portfolio:0.4.3` (Helm Rev 9).
  - Product Owner acknowledgement of the ReportPortal 5.15.6 host iframe sandbox boundary (parent RP sidebar monogram remains on initial project after in-iframe project switch via `.pj-project-select`).
