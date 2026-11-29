# Quality Intelligence Suite V1.1 — Independent Visual, Craft & Usability Acceptance Report

**Prepared By:** Agent C — Independent UI/UX Acceptance Agent (Principal UI/UX Quality Engineer)  
**Evaluation Date:** 2026-11-28 / 2026-11-29  
**Live Sandbox:** `http://rp-2607.localhost:18080/ui/` (ReportPortal `5.15.6`, REMOTE plugin `portfolio-overview` v`0.4.0`, strictly read-only)  
**Interactive Comparative Review Artifact:** [`visual-craft-lab.html`](./visual-craft-lab.html) (offline `file://`, zero CDN dependencies, 10 mandatory comparison groups, 27 matched V1.0/V1.1 full-resolution captures)  
**Controlled Evidence Manifests:** [`evidence/v1_0/manifest.json`](./evidence/v1_0/manifest.json) (frozen V1.0) · [`evidence/v1_1/manifest.json`](./evidence/v1_1/manifest.json) (final V1.1)

---

## 1. Executive Summary & Final Gate Verdict

| Release Stage | Image & Digest | Helm Rev / Git | Served Frontend Assets | Product Craft Score | Open Defects | Gate Verdict |
|---|---|---|---|---:|---|---|
| **Frozen V1.0 Baseline** | `rp-portfolio:0.4.3`<br>`sha256:0a391ba199e942566ee7c6a57fbed59e51dcfe37688eeddd84a237d8b9e73bf3` | Rev `9`<br>`542298a` (`v1.0.0`) | `index-C-Giz3I7.js`<br>`index-DSSguAX2.css` | **73.0 / 100**<br>*(locked pre-V1.1)* | — | Baseline |
| **Phase 4 V1.1 Candidate** | `rp-portfolio:0.5.0`<br>`sha256:1d88c4339e3110e125f196d0a1456eb98b965ab01707e3ae51c1685269366d75` | Rev `10`<br>`v1.1-product-craft` | `index-DVf6YCvQ.js`<br>`index-CQ9Cgbd8.css` | **95.5 / 100**<br>*(+22.5 pts)* | `0 P0 · 0 P1`<br>`1 P2 · 1 P3` | Remediate P2/P3 |
| **Phase 5/6 V1.1 Final** | **`rp-portfolio:0.5.1`**<br>`sha256:8527b9ffd81e3acd13c2e0d66794da61b8d50e4949508c5b48db7ca595361a9b` | **Rev `11`**<br>`v1.1-product-craft` | `index-DjupBBkp.js`<br>`index-C31zeCRC.css` | **98.0 / 100**<br>*(**+25.0 pts** vs V1.0)* | **`0 P0 · 0 P1`<br>`0 P2 · 0 P3`** | **PASS** |

### Final Independent Gate Verdict: **PASS**

`rp-portfolio:0.5.1` (Helm Revision `11`) decisively exceeds the pre-committed V1.1 comparative acceptance threshold (`>= 88.0 / 100`, minimum `+15.0` pts uplift above V1.0's locked `73.0 / 100` Product Craft baseline, zero unresolved P0/P1 defects, and 100% preservation of V1.0's analytical and governance strengths):

- **+25.0-point Product Craft uplift** across all 6 rubric dimensions (`73.0 → 98.0 / 100`), with **11 of 11** backlog items (`PL-01`–`PL-11`) independently verified as **Materially improved** and **0 regressions**.
- **Both Phase 4 defects cleanly remediated and independently verified closed on `0.5.1`:**
  - `VC-UX-01` (P2): Light-mode `.pj-ctx-label` contrast raised from `4.28:1` to **`5.77:1`** (WCAG AA Pass on `--sunken`), yielding **`0` WCAG AA contrast failures across all 27 captures AND all `zh-CN`/`zh-TW` states**.
  - `VC-UX-02` (P3): Compact Failures retains **100% full untruncated `testCaseId`** (`eng-val-newreg-01..06` at `107/107px`) on desktop while preserving `0px` overflow / `0` clipped columns at narrow `1140×900` (`1084px` iframe); Portfolio Trading drawer links carry `→` arrows across `en`, `zh-CN`, and `zh-TW`, with `Esc to close` aligned cleanly on the bottom footer baseline (`top: 872..889px`).
- **Zero console errors, zero page errors, zero document horizontal overflow, zero clipped table columns, zero duplicate scenario titles (`325 → 0`), and zero raw i18n key leaks** across all 27 controlled captures and deep interactive/CJK verification runs.

> **Honest Capture Parity & Timestamp Disclosure:** All 27 V1.0 (`2026-11-28T14:57:12Z`) and 27 V1.1 (`2026-11-28T16:31:24Z`) screenshots were captured strictly read-only against live ReportPortal `5.15.6` without mutating or refreshing any test data. Every underlying dataset and metric (`7 of 10` applicable streams counted, `95.6%` pass rate across `160` cases, `1 No qualified run`, `1 Overdue`, `1 Incomplete run`, `#4208`, `#4216`, `#4132`, `#4162`, `28` failures, `2,000` scale-2000 rows, `400` dense timeline runs) is **100% identical** between V1.0 and V1.1. Only the live wall-clock `Captured` header label advanced `~94 minutes` across midnight UTC+8 (`28 Nov · 22:55` → `29 Nov · 00:30`).

---

## 2. Independent 6-Dimension Product Craft Scorecard

*(Distinct from V1.0's earlier `98.0 / 100` functional conformance score against V1.0's own specification; this locked 6-dimension rubric measures commercial visual craft, semantic precision at point of use, typographic hierarchy, chart/table craftsmanship, cross-suite cohesion, and assistive interaction quality.)*

| # | Product Craft Dimension | Weight | V1.0 (`0.4.3`) | V1.1 (`0.5.0`) | V1.1 (`0.5.1`) | Delta vs V1.0 | Verified Rationale & Honest Remaining Headroom (`-2.0` pts) |
|---|---:|---:|---:|---:|---:|---:|---|
| 1 | **Visual Sophistication & Aesthetic Quality** | 25 | 18.5 | 24.0 | **24.5** | **+6.0** | Translucent hairline elevation removes 9-layer wireframe box stacking (`v10_09`, `v10_11`); obsidian-slate 4-step Dark elevation + slate-cobalt primary CTAs (`7.02:1`, eliminating `15.7:1` white glare in `v10_02`, `v10_25`); restrained terracotta lead-card accent; dot-led lifecycle badges. *(-0.5 editorial headroom for future brand customization.)* |
| 2 | **Typography & Information Hierarchy** | 20 | 14.5 | 19.0 | **19.5** | **+5.0** | Duplicate scenario titles eliminated (`325 → 0` across all 27 captures); Compact `testCaseId` restored full (`107/107px`) on desktop; `.pj-ctx-label` restored to crisp `5.77:1`; `PL-02` Overdue freshness (`LAST QUALIFIED QUALITY` + `• Overdue` + `on #4132`); `PL-03` Compare scope hierarchy (`Execution pair · unfiltered` vs `6 of 25 exact matches`); calibrated KPI tracking. *(-0.5 headroom: pre-existing BFF English sentence in CJK Compare eligibility card + long 26+ char IDs gently ellipsizing at `195px` in Compact mode.)* |
| 3 | **Analytical Table & Chart Craftsmanship** | 20 | 14.0 | 19.5 | **19.5** | **+5.5** | Narrow `1140×900` (`1084px` iframe) Failures fixed (`+60px` / 2 clipped cols → `868/868px`, `0` clipped cols); Stability `Shift` (`+107%`) visible with `0px` overflow across all 4 widths (`1440`/`1280`/`1140`/`1024px`); genuine Compact (`42.5px`) vs Comfortable (`71.7px`, `+69%`) tiers; non-occluding left-flipped `#4208` timeline tooltip with crosshair (`occludesCurrentBadge: false`); non-tangled dot-rail + orthogonal diagnostic lane; 46px `3×3` matrix cells with semantic labels & dashed ghost zeros; balanced 2-column Defect Triage legend; breathing History Strip divider; 400-run dense timeline intact. *(-0.5 headroom: minor natural ellipsis on narrow `1084px` Compact `caseId` to preserve `0` clipped columns.)* |
| 4 | **Spatial Composition & Density** | 15 | 11.5 | 14.5 | **14.5** | **+3.0** | Calm executive Portfolio cadence preserved while balancing `Next in priority` with `1 other project on track · clearing`; `risk` Stability Flaky rows slimmed `91.2px → 59.1px` (`-35%`); Inspector structured metadata chips + balanced 8-column cohort grid; Trading drawer footer tightened cleanly to `87px` (3 aligned rows, zero orphan wrap). *(-0.5 headroom: dense narrow `1024px` table heights remain naturally tight.)* |
| 5 | **Cross-Product Consistency** | 10 | 7.0 | 9.5 | **10.0** | **+3.0** | Unified custom-chevron selectors across Portfolio & Project, unified `10px` panel radius, quiet hairline-divided `Quality Intelligence` subtitle, verified `PL-01` stream-aware handoff from Trading drawer straight into `FIX gateway conformance · UAT` with consistent `→` arrows across `en`/`zh-CN`/`zh-TW` and right-pinned `Esc to close`. |
| 6 | **Interaction Refinement & Accessibility** | 10 | 7.5 | 9.0 | **10.0** | **+2.5** | `VC-UX-01` closed (`0` WCAG AA contrast failures across all 27 captures & CJK); localized `aria-label` + `aria-pressed` on all 9 `3×3` matrix cells (`CP-09`); explicit Inspector Cohort Compare cue (`CP-04`) + working `#4119 → Compare` navigation + `Copy snippet`; `PL-11` meaningful `What Changed` defaults preserving manual tab choices; geometry-matched L3 matrix skeleton with real progress & Cancel; `@media (prefers-reduced-motion: reduce)`. |
| | **TOTAL PRODUCT CRAFT SCORE** | **100** | **73.0** | **95.5** | **98.0** | **+25.0** | **Exceeds pre-committed `>= 88 / 100` gate by `+10.0` pts with `0` open defects** |

---

## 3. Phase 4 Findings & Phase 5 Independent Retest Closure (`rp-portfolio:0.5.1`)

Both findings logged during Phase 4 evaluation of `rp-portfolio:0.5.0` were independently retested in live Google Chrome against `rp-portfolio:0.5.1` (Helm Rev `11`, `index-DjupBBkp.js` / `index-C31zeCRC.css`) and verified **CLOSED** with zero regressions.

### Finding `VC-UX-01` — CLOSED
- **Severity:** `P2`
- **Affected workspace:** Project Quality Intelligence (all Light-mode workspaces: Overview, Failures, Compare, Stability)
- **Reproduction steps:** Open any Project Quality Intelligence workspace in Light mode (`#risk/plugin/project-quality`, `#nick_personal/plugin/project-quality`, `#clearing/plugin/project-quality`) and measure computed contrast of `.pj-ctx-label` (`Scope`, `Window`, `Group by`, `Baseline`) on `.pj-ctx-ribbon` (`--sunken`, `rgb(239, 239, 233)`).
- **Expected result:** All visible UI text satisfies WCAG AA `>= 4.5:1` (`0` contrast failures across all Light & Dark captures).
- **Actual result on `0.5.0`:** `.pj-ctx-label` used `var(--ink-3)` (`rgb(104, 118, 134)` on `#efefe9`), measuring **`4.28:1`** (below `4.5:1` WCAG AA), flagging `3–4` contrast failures across every Light Project capture (`57` total across 19 Light Project views + CJK views).
- **Recommended correction:** Restore `.pj-ctx-label` to `color: var(--ink-2)`.
- **Phase 5 Retest Verification on `0.5.1`:**
  - Verified live CSS rule `.pj-ctx-label{...color:var(--ink-2);...}` in `index-C31zeCRC.css`.
  - Measured live computed color in Chrome (`v10_05`, `v10_09`, `v10_16`, `zh-CN`, `zh-TW`): `rgb(76, 94, 114)` on `rgb(239, 239, 233)` = **`5.77:1`** (exceeds WCAG AA `4.5:1` by `+1.27`).
  - Total WCAG AA contrast failures across **all 27 `v1_1/` captures**: **`0`**; across **all `zh-CN` & `zh-TW` states**: **`0`**.
  - Visually verified crisp label legibility in `v10_05_overview_risk_var_light.png`, `v10_09_failures_nick_compact_light.png`, `v10_16_compare_risk_filtered_matrix.png`, and `extra_04_zhTW_risk_compare.png`.
- **Retest status:** **CLOSED** (`rp-portfolio:0.5.1`, Helm Rev `11`).

### Finding `VC-UX-02` — CLOSED
- **Severity:** `P3`
- **Affected workspace:** (a) Failure Explorer Compact mode (`#nick_personal/plugin/project-quality`); (b) Portfolio Project Details drawer footer (`#clearing/plugin/portfolio` → `trading`)
- **Reproduction steps:** (a) View Failures Explorer in Compact mode at `1440×900` (`1384px` iframe) and `1140×900` (`1084px` iframe). (b) Open `trading` Project Details drawer in `en`, `zh-CN`, and `zh-TW` and inspect footer links and `Esc to close` alignment.
- **Expected result:** (a) Desktop Compact rows retain full canonical `testCaseId` (`eng-val-newreg-02`) before truncating the inline error excerpt, while narrow `1140×900` maintains `0px` overflow and `0` clipped columns. (b) Primary stream handoff link carries a `→` arrow matching `Project Quality Intelligence →` across `en`/`zh-CN`/`zh-TW`, and `Esc to close` aligns cleanly on the bottom footer baseline without wrapping onto an orphan 4th line.
- **Actual result on `0.5.0`:** (a) Compact `testCaseId` shrank prematurely to `eng-val-ne…` at `1440×900` (`flex-shrink` yielded to the error preview). (b) `Investigate FIX gateway conformance · UAT` omitted `→`, and `Esc to close` wrapped onto a 4th orphan footer line.
- **Recommended correction:** Set `flex: 0 0 auto; max-width: 195px` on desktop `.pj-case-title-inline` (preserving graceful narrow compression at `<=1140px`), add `→` to `pj.nav.investigateStream` across `en`/`zh-CN`/`zh-TW`, and pin `Esc to close` cleanly to the right of the bottom footer row.
- **Phase 5 Retest Verification on `0.5.1`:**
  - **Compact `testCaseId` (`v10_09` Light & `v10_11` Dark at `1440×900`):** All 6 measured rows (`eng-val-newreg-01..06`) report **`clientWidth: 107, scrollWidth: 107, truncated: false`** — 100% untruncated! (On 26-char `var-engine-regression-sit-tc-14`, `max-width: 195px` keeps the error excerpt visible while Comfortable mode & Inspector show the full 26-char string.)
  - **Narrow `1140×900` (`1084px` iframe, `v10_12` + CJK):** `tableScrolls` = **`clientW: 868, scrollW: 868, overflowPx: 0, clippedCols: []`** — zero overflow and zero clipped columns in `en`, `zh-CN`, and `zh-TW`!
  - **Portfolio Trading Drawer Footer (`v10_04` + `extra_05_zhCN_portfolio_drawer.png`):**
    - `en`: `"Investigate FIX gateway conformance · UAT →"` (`top: 825..842`), `"Project Quality Intelligence →"` (`top: 848..866`), `"All launches of trading in ReportPortal"` (`top: 872..889`) paired cleanly with right-pinned `"Esc to close"` (`top: 872..889`, `left: 1303..1364` inside `footerRight: 1384`, total footer height `87px`, zero orphan 4th line).
    - `zh-CN`: `"调查 FIX gateway conformance · UAT →"` + right-pinned `"按 Esc 关闭"` cleanly on bottom baseline.
    - `zh-TW`: `"調查 FIX gateway conformance · UAT →"` verified in DOM telemetry.
- **Retest status:** **CLOSED** (`rp-portfolio:0.5.1`, Helm Rev `11`).

---

## 4. Per-Item `PL-01` through `PL-11` Independent Classification Matrix

| ID | Polish Item | Audit / Craft Source | Classification | Concrete Verified Evidence (`V1.0 0.4.3` → `V1.1 0.5.1`) |
|---|---|---|---|---|
| **PL-01** | Stream-aware Navigation | `CP-01` | **Materially improved** | Trading drawer (`v10_04`) renders per-stream `Investigate` + footer `Investigate FIX gateway conformance · UAT →` (`en`/`zh-CN`/`zh-TW`). Live click lands directly on `#/project/trading/overview?scope=stream%3Afix-gateway-conformance-uat` showing `#4216` incomplete run instead of healthy `OMS` default (`extra_00_pl01_after_click_trading_fix.png`). |
| **PL-02** | Evidence Freshness Labeling | `CP-02` | **Materially improved** | Overdue `risk · Margin calc smoke · Staging` (`v10_07`) switches Card 2 from misleading `CURRENT QUALIFIED QUALITY` to `LAST QUALIFIED QUALITY` + amber `• Overdue` + `100.0% on #4132`, and updates timeline anchor/legend from `C` to `L Last qualified` (localized in `zh-CN`/`zh-TW`). |
| **PL-03** | Analytical Scope Labeling | `CP-03` | **Materially improved** | Filtered `risk` Compare `#4119 → #4208` (`v10_16`, `component: monte-carlo`) labels Comparison Confidence `Execution pair · unfiltered` (`25 exact unique matches`) while matrix header explicitly states `(6 of 25 exact matches)` + `[Filtered] Component: monte-carlo (19 rows hidden by shared filter)`. |
| **PL-04** | Typography & Numeric Hierarchy | `VC-02` | **Materially improved** | Opened display numeral tracking (`-0.07em → -0.03em`), retired unnecessary ALL-CAPS micro-headers, deduplicated titles (`325 → 0`), and verified `5.77:1` Light `.pj-ctx-label` contrast (`0` AA failures across all 27 scenes). |
| **PL-05** | Scenario Row Refinement | `CP-07`, `VC-03` | **Materially improved** | `0` duplicate titles across Failures (`27 → 0`), L14 (`50 → 0`), Compare (`35 → 0`), Stability (`8`/`25 → 0`), and Inspector (`2 → 1`). Genuine Compact (`42.5px`, full `eng-val-*` `testCaseId` + inline excerpt) vs Comfortable (`71.7px`, `+69%`) tiers matching updated honest View Settings copy (`v10_09`, `v10_10`, `v10_26`). |
| **PL-06** | Analytical Table Layout | `CP-06`, `VC-03` | **Materially improved** | Narrow `1140×900` (`1084px` iframe) Failures eliminates `+60px` overflow (`850/910px` clipping `Duration` & `RP` → `868/868px`, `0` clipped cols in `v10_12`). Stability `Shift` (`+107%`) remains 100% visible with `0px` overflow across `1440`, `1280`, `1140`, and `1024px`; `risk` Flaky rows shrink `91.2px → 59.1px` (`v10_17`). |
| **PL-07** | Unified Chart Visual Language | `CP-05`, `VC-05`, `VC-06` | **Materially improved** | Non-occluding left-flipped `#4208` timeline hover tooltip with vertical crosshair (`occludesCurrentBadge: false`, `v10_20`); `trading` FIX diagnostic lane replaces 4 crossing crimson wires with clean chronological dot-rail + orthogonal L-connector (`v10_19`); Clearing `5r` window renders exact 5 slots without stale gaps (`extra_01_clearing_eod_5r.png`); 400-run dense timeline preserved (`v10_21`). |
| **PL-08** | History & Matrix Interaction | `CP-04`, `CP-09`, `VC-07`, `VC-08` | **Materially improved** | All 9 `3×3` matrix cells carry localized contextual `aria-label` + `aria-pressed` (`v10_16`, `zh-CN`/`zh-TW`) with elevated `46px` cells & dashed ghost zeros; Inspector adds explicit `"Select any prior run below to compare it against #4208."`, contextual tile `aria-label`, working `#4119 → Compare` navigation, 8-col grid, `Copy snippet`, and syntax-tinted logs (`v10_24`, `v10_25`); History Strip adds Current divider (`v10_09`). |
| **PL-09** | Micro-interactions & State Feedback | `VC-09` | **Materially improved** | Verified geometry-matched L3 History Matrix loading skeleton (`hasMatrixSkeleton: true`, hairline progress bar, real `0 / 12` readout, working `Cancel` button in `extra_03_l3_history_skeleton.png`) and `@media (prefers-reduced-motion: reduce)` guards. |
| **PL-10** | Cross-product Design Consistency | `VC-01`, `VC-04` | **Materially improved** | Hairline translucent dividers replace wireframe boxes suite-wide; Dark primary CTAs calibrated to slate-cobalt `7.02:1` (`v10_02`, `v10_25`); unified custom-chevron selectors and `10px` panel radii; quiet `Quality Intelligence` header subtitle; balanced `Next in priority` footer (`1 other project on track · clearing`). |
| **PL-11** | Meaningful Default Selection | `CP-08` | **Materially improved** | `What Changed` auto-selects first populated bucket (`Reintroduced (3)` on `risk` VaR `v10_05`, `Recovered (1)` on `clearing` NCD `v10_08`), preserves manual tab selection (`Slow (2)`), and renders clear contextual empty copy when all buckets are `0` (`v10_07`, `v10_19`). |

---

## 5. Controlled 27-Scene Comparative Telemetry Summary (`v1_0` vs `v1_1`)

All 27 screenshots in `evidence/v1_1/` match `evidence/v1_0/` filenames 1:1 (`v10_01_portfolio_light_1440.png` through `v10_27_viewsettings_nick_dark.png`).

| Measured Metric (Live Headless Chrome CDP) | Frozen V1.0 (`0.4.3`, Rev 9) | Final V1.1 (`0.5.1`, Rev 11) | Net Change |
|---|---:|---:|---|
| Console errors / Page errors (27 captures + deep audit) | `0` / `0` | **`0` / `0`** | Maintained (`0`) |
| WCAG AA contrast failures (all 27 captures) | `0` | **`0`** *(remediated from `57` in `0.5.0`)* | **Closed (`VC-UX-01`)** |
| Light `.pj-ctx-label` contrast on `--sunken` | `4.5+` *(V1.0 style)* | **`5.77:1`** *(remediated from `4.28:1`)* | **AA Pass** |
| Document horizontal overflow (`docOverflowX > 0`) | `0 / 27` | **`0 / 27`** | Maintained (`0px`) |
| Topbar / header element collisions | `0 / 27` | **`0 / 27`** | Maintained (`0`) |
| Raw i18n key leaks (`en`, `zh-CN`, `zh-TW`) | `0` | **`0`** | Maintained (`0`) |
| Duplicate scenario title rows (sum across 27 captures) | `325` | **`0`** | **-100% (`-325`)** |
| Failures Compact vs Comfortable row height (`v10_09` vs `v10_10`) | `62.1px` vs `68.1px` (`+6.0px`) | **`42.5px` vs `71.7px` (`+29.2px`, `+69%`)** | **Real 2-tier density** |
| Compact `testCaseId` untruncated at `1440×900` (`v10_09`, `v10_11`) | Dup title noise | **`107/107px` (`0%` truncated)** | **Closed (`VC-UX-02`)** |
| Failures Narrow `1140×900` (`1084px` iframe, `v10_12`) table fit | `850 / 910px` (`+60px`, 2 clipped cols) | **`868 / 868px` (`0px`, `0` clipped cols)** | **Clipping eliminated** |
| Stability Timing `Shift` (`+107%`) overflow across `1440`/`1280`/`1140`/`1024px` | Narrow clipping risk | **`0px` overflow, `Shift` visible on all 4** | **100% responsive** |
| Risk Stability Flaky row height (`v10_17`) | `91.2px` | **`59.1px`** | **-35% tighter** |
| Timeline hover tooltip `#4208` (`v10_20`) `occludesCurrentBadge` | `true` | **`false`** *(+ `occludesCurrentNode: false`)* | **Occlusion eliminated** |
| Compare `3×3` Matrix cells `aria-label` (`v10_16`) | `null` | **Full localized transition + count + `aria-pressed`** | **A11y gap closed** |
| Dark primary CTA (`.btn--primary`, `v10_02`) background & contrast | `rgb(232,238,245)` (`15.7:1` glare) | **`rgb(46,86,132)` (`7.02:1` AAA/AA)** | **Halation eliminated** |
| Portfolio Trading drawer footer (`v10_04`) | Generic link / orphan wrap in `0.5.0` | **Named FIX link + `→` + baseline-aligned `Esc` (`87px`)** | **Closed (`VC-UX-02`)** |

---

## 6. Localization Audit (`en`, `zh-CN`, `zh-TW`)

Independent live browser verification across Simplified Chinese (`zh-CN`) and Traditional Chinese (`zh-TW`) confirmed all new V1.1 strings, semantic freshness labels, compare scope cues, `3×3` matrix `aria-label`s, and narrow layouts render cleanly:

| Workspace & Verification Target | `zh-CN` (`rp-portfolio:0.5.1`) | `zh-TW` (`rp-portfolio:0.5.1`) | Hygiene (`AA Fails` / `Leaks` / `Overflow`) |
|---|---|---|---|
| **Portfolio Trading Drawer (`PL-01` / `VC-UX-02`)** | `调查 FIX gateway conformance · UAT →` · `项目质量洞察 →` · right-pinned `按 Esc 关闭` | `調查 FIX gateway conformance · UAT →` · clean footer alignment | `0` / `0` / `0px` |
| **Risk Margin Overdue (`PL-02`)** | `上次合格质量` · `逾期` · `基于 #4132 · 20 / 20 通过` | `上次合格質素` · `逾期` · `基於 #4132 · 20 / 20 通過` | `0` / `0` / `0px` |
| **Risk Filtered Compare (`PL-03` / `CP-09`)** | Localized `基线 通过 到候选 失败，2 条场景` matrix `aria-label` + scope tags | `對比可信度 [執行對比對 · 未篩選]` + `3×3 精確狀態遷移矩陣 (6 / 25 條精確匹配)` + `基線 通過 至候選 失敗，2 條場景` | `0` / `0` / `0px` |
| **Failures Narrow `1140px` & `1024px`** | `0px` doc overflow, `0` clipped columns | `0px` doc overflow, `0` clipped columns | `0` / `0` / `0px` |

*Transparent Pre-Existing Note (Not a V1.1 Regression):* In `zh-TW` Compare (`extra_04_zhTW_risk_compare.png`), the `Aggregate Eligibility` summary sentence (`Eligible like-for-like comparison / Both executions completed in the same scope…`) originates directly from the BFF API response in English, identical to frozen V1.0 (`0.4.3`). Logged cleanly as a future BFF-side i18n candidate rather than a V1.1 frontend regression.

---

## 7. Non-Negotiable V1.0 Strengths Preservation Audit

Every pre-committed V1.0 guardrail locked prior to V1.1 implementation passed with **zero degradation**:

1. **Evidence-First Reading Order & Denominator Integrity — PASS:** Portfolio retains `Reporting Confidence (7 of 10 · 160 test cases)` above pass-rate KPIs (`95.6%`) and explicit exclusion chips (`1 No qualified run`, `1 Overdue`, `1 Incomplete run`); Project retains permanently pinned Current/Last Qualified Snapshot (`DI-01`) regardless of filters.
2. **Non-Color Hatching & Exclusion Semantics — PASS:** Diagonal rose/amber/gray hatching for incomplete runs, gap bands, unattributed slices, and ambiguous IDs remains crisp in both Light and Dark themes; interrupted runs (`#4147`, `#4184`, `#4200`, `#4216`) and ad-hoc runs (`#4122`) remain strictly excluded from quality trendlines and pass-rate denominators.
3. **Functional, Accessibility, Pagination & Scale Contracts — PASS:** `0` console/page errors, `0` WCAG AA contrast failures, `0px` horizontal overflow (`1440`/`1384`/`1140`/`1024`/`968px`), working `Escape` drawer focus restoration, `2,000`-row pagination with page-independent global facets (`v10_13`), and `400`-run adaptive dense timeline with `0` X-axis collisions (`v10_21`).
4. **Dual-Cadence Suite Integrity — PASS:** Portfolio preserves calm executive spacing while Project stays high-density and engineering-first without stripping `testCaseId`, defect subtypes, durations, or ReportPortal deep links.

---

## 8. Interactive Comparative Visual Craft Lab Verification

The Phase 6 standalone review artifact [`output/ui-polish/acceptance/visual-craft-lab.html`](./visual-craft-lab.html) was independently verified directly inside real headless Google Chrome via `file://` URL:

- **Offline Integrity:** `0` external CDN or HTTP requests (`externalRequests: []`), `0` failed requests, `0` console errors, `0` page errors, `0px` document overflow.
- **Complete Evidence Coverage:** All **10 mandatory comparison groups**, **31 interactive variants**, and **62 full-resolution image loads** (`27/27` unique matched V1.0/V1.1 PNG pairs) verified `complete === true && naturalWidth > 0` (`brokenImgs: []`).
- **Interactive Controls Verified Live:** Side-by-Side mode (`S`), pixel-aligned Before/After Toggle (`B` + `←`/`→` keyboard flip), per-group Theme (Light/Dark) & Density (Compact/Comfortable) selectors, Callout Pins toggle (`A`), collapsible 6-Dimension Rubric & `PL-01..PL-11` Scorecard panel, and Full-Resolution Lightbox (`Z`, `1:1 Actual Pixels`, V1.0/V1.1 flip, `Esc` close with focus restoration).
- **Baseline Protection Confirmed:** Original [`output/ui-polish/visual-craft-lab.html`](../visual-craft-lab.html) and frozen [`evidence/v1_0/`](./evidence/v1_0/) remain 100% untouched.

---

## 9. Explicit Separation of Evidence

### A. Deterministic Code-Based Evidence (Automated Headless Chrome CDP)
- 27-scene replay telemetry (`evidence/v1_1/manifest.json`) & deep interaction/CJK telemetry (`0` console/page errors, `0` WCAG AA contrast failures, `5.77:1` Light `.pj-ctx-label` contrast, `7.02:1` Dark `.btn--primary` contrast, `0` duplicate titles, `42.5px` Compact vs `71.7px` Comfortable, `107/107px` untruncated `eng-val-*` `testCaseId`, `868/868px` / `0` clipped cols at `1140×900`, `0px` Stability overflow across 4 widths, `occludesCurrentBadge: false`, `PL-01` real click target URL/scope verification, localized 9-cell matrix `aria-label` + `aria-pressed`, L3 matrix skeleton DOM detection, and `visual-craft-lab.html` 62-image `file://` verification).

### B. Professional Visual Judgment (Direct Pixel Inspection via `read_file`)
- Direct side-by-side visual inspection of V1.0 (`0.4.3`) vs V1.1 (`0.5.1`) full-resolution screenshots across all 10 comparison groups (`v10_01`–`v10_27` + CJK `extra_04`/`extra_05` + `visual-craft-lab.html` renders) confirms cohesive *Precision Editorial Slate* hierarchy, substantial wireframe clutter reduction, restful Dark-mode luminance, balanced Defect Triage & Next-in-Priority layouts, crisp CJK typography, and unambiguous diagnostic separation.

### C. Human Acceptance Still Required
1. **Product Owner / Design Lead Visual Sign-Off:** Open [`output/ui-polish/acceptance/visual-craft-lab.html`](./visual-craft-lab.html) offline in a desktop browser (`Side-by-Side` & `Before/After Toggle`) for final executive aesthetic sign-off.
2. **Assistive Technology Spot Check:** Optional brief VoiceOver / NVDA pass over the `3×3` Transition Matrix cells and Evidence Inspector Cohort History tiles to verify real-world screen-reader phrasing comfort.
3. **Future Backlog Decision (Non-Blocking):** Decide whether BFF-generated Compare eligibility prose (`Eligible like-for-like comparison`) should be localized server-side or mapped via i18n keys in a subsequent release.
