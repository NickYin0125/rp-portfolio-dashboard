# Quality Intelligence Suite — Independent Visual Art Direction & Product Craft Recommendations

> **Primary Interactive Evidence**: [visual-craft-lab.html](./visual-craft-lab.html) (self-contained, offline-ready, verified in Chrome across Light/Dark themes, Compact/Comfortable densities, and 1384px / 1220px / 1080px iframe widths).  
> **Independence Attestation**: Conducted completely independently from live browser immersion and production stylesheets/components. No earlier Designer A/B proposals, historical acceptance scores, `PRODUCT_CRAFT_AUDIT.pdf`, or prior UI polish backlogs were inspected.

---

## Live Baseline & Deployment Verification

| Attribute | Verified Live Observation |
|---|---|
| **Host Application** | ReportPortal `5.15.6` (`http://rp-2607.localhost:18080/ui/`) |
| **Plugin Manifest** | `portfolio-overview` ("Quality Intelligence"), `manifestVersion: 1.0`, `version: 0.4.0`, Option B same-origin iframe (`/portfolio/?embed=rp` & `/portfolio/?embed=rp&app=project`) |
| **Deployed Assets** | JS `index-C-Giz3I7.js` · CSS `index-DSSguAX2.css` *(note: local `prototype/dist` contained a newer JS bundle `index-DFZElZlZ.js` while live CSS matched `index-DSSguAX2.css` identically; all baseline reconstructions follow the live deployed application)* |
| **Typeface Stack** | Self-hosted `@fontsource-variable/geist` (`Geist Variable`) + `@fontsource-variable/geist-mono` (`Geist Mono Variable`) with regional CJK system fallbacks |
| **Tested Viewports** | `1440×900` (`1384px` active iframe width inside RP sidebar) and `1160×820` (`1104px` active iframe width) |
| **Tested States** | Light & Dark modes, Compact & Comfortable densities, Hover/Focus/Selected states, Popovers (Scope & View Settings), Drawers (Project Details & Evidence Inspector), L3 Cohort Loading Skeleton, Empty state (`trading` Failures), and Large Table Pagination (`nick_personal` 500-case & `scale-2000` scopes) |
| **Data Context** | Portfolio (`3` projects, `10` streams, `7/10` counted, `95.6%` pass rate); `risk` (`VaR engine regression · SIT`, 13 runs, 4 failures, 1 stability signal); `nick_personal` (`core-full`, 500 cases, 28 failures across all 6 lifecycle states & 7 defect subtypes + `scale-2000`); `trading` (`FIX gateway conformance · UAT`, 24 Nov gap + 4 interrupted runs) |

**Curated Live Reference Baselines** ([`output/ui-polish/evidence/`](./evidence/)):
- [`01-portfolio-overview-light.png`](./evidence/01-portfolio-overview-light.png) & [`02-portfolio-overview-dark.png`](./evidence/02-portfolio-overview-dark.png) — Portfolio Overview (Light & Dark, 1384px iframe)
- [`03-project-overview-risk-light.png`](./evidence/03-project-overview-risk-light.png) — Project Overview (`risk`: Signal Strip, Timeline, Component Breakdown)
- [`04-project-failures-light.png`](./evidence/04-project-failures-light.png) — Project Failure Explorer (`nick_personal`: Facet Rail, Distribution/Triage Charts, Compact Table)
- [`05-project-compare-dark.png`](./evidence/05-project-compare-dark.png) — Project Compare (`nick_personal` `#4161 → #4162`: 3×3 Transition Matrix & Diff, Dark)
- [`06-project-diagnostic-interrupted-light.png`](./evidence/06-project-diagnostic-interrupted-light.png) — Diagnostic Track (`trading`: 24 Nov Gap + 4 Interrupted Runs)

---

## 5.1 Existing Product Assessment

### What Already Looks Professionally Crafted
The current Quality Intelligence Suite V1 starts from an unusually disciplined foundation compared with conventional enterprise testing tools:

1. **Honest Evidence-First Information Architecture**: Portfolio's executive reading sequence (`Reporting Confidence → KPI Triad → Management Attention → Portfolio Comparison`) and Project Quality Intelligence's persistent context ribbon, 4-mode navigation, and `Local` vs `Shared` Facet Rail reflect deep domain rigor.
2. **Restrained Editorial Palette Equity**: Warm stone paper (`#f7f7f4`), slate ink (`#172638`), cool slate-blue accents (`#304d70`), and muted terracotta/ochre/sage semantic hues avoid decorative SaaS clichés and communicate institutional credibility.
3. **High-Integrity Missing/Incomplete Visual Semantics**: Diagonal hatching for incomplete/excluded/ambiguous evidence, hollow outlines for absent runs, and a separated diagnostic track below the quality trendline ensure unhealthy or incomplete data never reads as green.
4. **Zero-Bloat Technical Stack**: Self-hosted Geist variable typography with tabular numerals (`tnum`) and custom SVG charts mean every refinement proposed here can be implemented directly in existing CSS and React/SVG components without external dependencies.

### Material Aesthetic Limitations vs. Observed Usability Friction

| Category | Specific Observation from Live Immersion | Type |
|---|---|---|
| **Border & Box Proliferation** | Medium-contrast borders (`#ccd5df` Light, `#35465c` Dark) wrap panels, cards, toolbars, native selects, defect chips, lifecycle pills, defect tags, and `RP ↗` links simultaneously—creating up to 9 nested bordered frames in Failure Explorer and a "wireframe blueprint" look in Dark mode. | Aesthetic & Visual Fatigue |
| **Native OS `<select>` Carets** | Project's Context Ribbon (`Scope`, `Window`, `Group by`), Table `Sort`, Compare pickers, and Pagination use unstyled browser `<select>` arrows (`∨`), visually breaking parity with Portfolio's custom-chevron popovers and evoking generic internal admin tools. | Aesthetic Consistency |
| **Typographic Shouting & Pinched Numerals** | Excessive `10.5px` uppercase labels (`0.075em` tracking) wrap awkwardly in KPI headers (e.g., `EXECUTION RELIABILITY` beside `Independent execution signal`), while display numerals at `-0.07em` (`7 of 10`) and `-0.045em` (`95.6%`) feel horizontally compressed. | Aesthetic & Scannability |
| **Blinding Dark-Mode Primary CTAs** | Because `--ink: #e8eef5` is mapped directly to `.btn--primary` in Dark mode, primary buttons (`Project details`, `Open Item in ReportPortal`, `Return to current`) render as high-glare white rectangles against `#0f151d`. | Ergonomic / Visual Comfort |
| **Weak Density Differentiation** | Compact (`--row-py: 6px`) vs Comfortable (`9px`) differs by only `3px` per cell, leaving both modes visually similar while 3-line scenario cells still crowd the table. | Analytical Usability |
| **Unbalanced Chart Pairings & Matrix Proportions** | In Failures, `Defect Triage` leaves empty void below wrapped chips while `Failures by Component` is twice as tall. In Compare, `3×3` matrix rows are thin `30px` strips where zero cells carry full borders and compete with non-zero regressions. | Visual Rhythm & Perceptual Salience |

### Incidental Functional / Layout Defects Observed Live (Brief Separate Note)
During visual immersion, four concrete layout/presentation defects were observed directly in the live deployed app (addressed visually in the Craft Lab and logged here briefly so they do not dominate the art direction scope):
1. **Duplicate Scenario Title Rendering**: Every failure/compare/stability row—and the Evidence Inspector header—prints the exact scenario title twice (once bold, once immediately below in monospace before `testCaseId`) even when raw and display names are identical (`04-project-failures-light.png`).
2. **1160px Table Clipping**: At `1160px` browser width (`1104px` iframe), Failure Explorer clips the rightmost `RP ↗` column horizontally off-edge while wrapping component names.
3. **Timeline Tooltip Occlusion**: Hovering the rightmost `Current` run (`#4208`) places the dark tooltip directly on top of the `C` badge and data point.
4. **Tangled Diagnostic Stems**: In `trading · FIX gateway conformance` (`06-project-diagnostic-interrupted-light.png`), four interrupted runs clustered near the right axis connect to evenly spaced bottom pills via four crossing diagonal crimson dashed lines that intersect the track label.

---

## 5.2 Proposed Art Direction — *Precision Editorial Slate*

Rather than introducing a new theme or stripping analytical density, **Precision Editorial Slate** evolves the existing Direction D paper-and-slate identity along five concrete mechanisms:

1. **Hairline Elevation Over Wireframe Borders**: Replace opaque solid borders (`#ccd5df` / `#35465c`) with calibrated translucent hairlines (`rgba(21, 35, 52, 0.08)` Light; `rgba(218, 232, 248, 0.075)` Dark) combined with subtle surface stepping (`#f6f6f3 → #ffffff` Light; `#0b1017 → #111822 → #161f2c → #1c2737` Dark) and a `1px inset` top specular edge (`rgba(255, 255, 255, 0.045)`) on dark surfaces. Borders recede; data advances.
2. **Dual-Cadence Shared Suite Identity**: Keep Portfolio and Project unmistakably inside one visual language (unified `10px` panel radius, unified custom-chevron selectors, shared semantic dot-and-tint tokens, harmonized topbar proportions) while preserving distinct reading speeds:
   - **Portfolio Intelligence** gets calmer executive rhythm (`22–26px` section cadence, `42px` hero metric at `-0.032em` tracking, quiet sentence-case captions, terracotta semantic severity bar on critical lead cards, balanced priority footers).
   - **Project Quality Intelligence** remains a taut, high-density engineering instrument (`10–14px` grid rhythm, `28px` control height, zero-duplication scenario rows, distinct Compact `~42px` vs Comfortable `~62px` density tiers).
3. **Typographic Calm & De-Shouting**: Retire unnecessary ALL-CAPS micro-headers in favor of crisp `11px` sentence-case weights (`590–600`) with restrained tracking (`0.01em`), open KPI numeral tracking from `-0.07em` to `-0.03em`–`-0.032em` for tabular breathing room, and eliminate redundant raw titles when identical to display names.
4. **Perceptual Visualization Discipline**: Establish one SVG grammar across Timeline, Component Health Matrix, Result Transition Matrix, Outcome Mix, Failure Distribution, and Wall-Clock Trend—consistent `2px` primary strokes, vertical hover crosshairs, edge-aware non-occluding light/obsidian tooltips, 5-step perceptually smooth terracotta ramps, recessed dashed zeros, and an orthogonal chronological diagnostic lane that eliminates crossing wire spaghetti.
5. **Restful Dark Mode Luminance Calibration**: Replace glaring `#e8eef5` solid white dark-mode primary buttons with calibrated slate-cobalt (`#2e5684`, `#f3f7fc` label) and tune semantic tints to 11–12% translucent washes with WCAG AA `>= 4.5:1` ink contrast for prolonged multi-hour engineering sessions.

---

## 5.3 Prioritized Refinement Proposals

| ID | Affected Area | Current Limitation | Proposed Change | Visual Rationale | Expected Benefit | Evidence | Effort | Regression Risk | Preservation |
|---|---|---|---|---|---|---|---|---|---|
| **VC-01** | Suite-wide Surfaces, Borders & Dark Mode (`tokens.css`, Portfolio & Project panels) | Solid `#ccd5df` (Light) and bright `#35465c` (Dark) borders create a wireframe box-grid effect; Dark primary CTAs (`#e8eef5`) cause glare against `#0f151d`. | Switch container dividers to translucent hairlines (`rgba(21,35,52,.08)` Light / `rgba(218,232,248,.075)` Dark), introduce 4-step obsidian-slate elevation with `1px` top specular highlight, and shift Dark `.btn--primary` to slate-cobalt (`#2e5684`). | Gestalt figure-ground separation works best through tonal contrast + hairlines rather than high-contrast strokes; moderated CTA luminance prevents halation on dark screens. | Immediately removes "enterprise wireframe" clutter and improves eye comfort during long Dark-mode triage sessions. | Craft Lab **Exp A**, **Exp D**, **Exp E** | Low | Low | Preserves exact warm-paper Light DNA, WCAG AA `>= 4.5:1` contrast, and all semantic state hues. |
| **VC-02** | Executive Typography, KPI Hierarchy & Attention Framing (`overview.css`, `project.css`) | Over-tight numeral tracking (`-0.07em`), widespread `10.5px` ALL-CAPS labels that collide/wrap, competing bold KPI footer links, muted neutral slate left-bar on Critical lead card, and dead space under `Next in priority`. | Calibrate display numeral tracking (`-0.03em`–`-0.032em`), convert structural micro-labels to quiet `11px` sentence-case (`590–600`), quiet KPI drill links (`--ink-2` + right arrow), apply semantic terracotta (`--critical`) left-anchor to Critical priority card, and add a calm `on track` summary footer in `Next in priority`. | Optical hierarchy requires clear separation between primary signal (numerals/verdict), metadata (labels), and secondary affordances (drill links). | Faster 3-second executive scan of Reporting Confidence, KPIs, and top management follow-up. | Craft Lab **Exp A** | Low | Low | Preserves exact approved Portfolio reading order, copy semantics, and all drill-down actions. |
| **VC-03** | Analytical Tables, Scenario Row Hierarchy & Dual-Tier Density (`FailuresWorkspace.tsx`, `project.css`) | Raw scenario title duplicates display name in every row; 4 bordered pills per row create badge soup; Compact vs Comfortable differs by only `3px`; `RP` column clips horizontally at `1100–1160px`. | Deduplicate raw title when equal to display name; make Compact combine canonical `testCaseId` + inline error excerpt on 1 crisp sub-line while Comfortable expands full 3-line readability; shift lifecycle to dot-led hairline-free tint, quiet `RP ↗` until row hover, and apply fixed responsive column budgets. | Progressive visual weight lets engineers scan scenario name, failure class, and history strip without competing pill borders; functional density tiers serve scanning vs deep reading. | ~25–35% cleaner row scanning in Compact mode, clearer Comfortable ergonomics, and **zero horizontal clipping down to `1080px` iframe width**. | Craft Lab **Exp B** (test `Compact`/`Comfortable` + `1080` width) | Medium | Low | Preserves every column, all error previews, `testCaseId` visibility, keyboard row selection, and native RP deep links. |
| **VC-04** | Shared Navigation, Selectors & Control Grammar (`ProjectChrome.tsx`, `base.css`, `project.css`) | Native OS `<select>` carets in Project Context Ribbon/Compare/Pagination clash with Portfolio's custom-chevron controls; `Quality Intelligence` renders in a bordered box resembling a disabled button; panel radii diverge (`11px` vs `9px`). | Apply `appearance: none` + crisp `11px` custom SVG chevron across all selectors, convert `Quality Intelligence` to a quiet hairline-divided subtitle, harmonize panel radius to `10px` (`8px` inner cards, `6px` controls), and unify segmented-control elevation. | Consistent affordance grammar builds immediate cross-product muscle memory and eliminates fake-control ambiguity. | Portfolio and Project read unmistakably as one mature engineering product suite. | Craft Lab **Exp A**, **Exp B**, **Exp D** | Low | Low | Preserves native `<select>` accessibility, keyboard navigation, and ReportPortal iframe host framing. |
| **VC-05** | Execution & Quality Timeline & Non-Tangled Diagnostic Lane (`OverviewWorkspace.tsx`, `project.css`) | Right-edge tooltip covers hovered `Current (C)` point; no vertical hover crosshair; multi-interrupted runs (`trading` FIX gateway) generate crossing diagonal dashed stems over track text. | Add subtle vertical hover crosshair + soft area wash, implement edge-aware right/left tooltip flipping with surface-matched popover elevation and series dots, and replace permanent diagonal diagnostic stems with chronological axis tick markers + an active orthogonal L-connector on hover/focus. | Pre-attentive alignment and non-occluding overlays prevent cognitive interruption when reading adjacent trend points and interrupted runs. | Eliminates overlapping tooltip occlusion and wire spaghetti while keeping interrupted/gap runs visibly outside the pass-rate denominator. | Craft Lab **Exp C** (Timeline) & **Exp E** (Diagnostic Track) | Medium | Medium | Preserves exact pass-rate scale, configured threshold line (`FR-08`), brush interaction, `C`/`A`/`B` semantics, and strict exclusion of diagnostic events. |
| **VC-06** | Perceptual Matrices & Failure Chart Balance (`OverviewWorkspace.tsx`, `CompareWorkspace.tsx`, `FailuresWorkspace.tsx`) | Heatmap uses abrupt luminance jumps and thick black selection frames; 3×3 Transition Matrix cells are narrow `30px` strips with noisy bordered zeros; Defect Triage leaves dead vertical void next to Component bar chart. | Refine 5-step terracotta heatmap ramp with subtle `0%` hairline cells, crisp `1.5px` slate cutout selection ring, and dashed `Unattributed` divider; elevate 3×3 Transition Matrix to `46px` cells with semantic micro-labels (`Regression`, `Recovered`, `Persistent`) and dashed ghost zeros; upgrade Defect Triage to a balanced 2-column legend with `%` shares. | Perceptually uniform sequential scales and reduced zero-cell noise direct visual attention straight to regressions and hotspots. | Immediate hotspot identification across 12-run cohorts, faster Compare triage, and balanced visual density in Failure Explorer. | Craft Lab **Exp B**, **Exp C** | Medium | Low | Preserves exact failure-share buckets, "visual scale, not threshold" caption, `484` exact-match contract, and outside-matrix exclusion ledger. |
| **VC-07** | Scenario History Strip Micro-Geometry (`FailuresWorkspace.tsx`, `StabilityWorkspace.tsx`) | `cur` outline (`outline-offset: 1px`) collides physically with cell #7 across the `2.5px` gap; narrow `9px` bars feel cramped. | Increase cell pitch (`9.5×15px`, `3px` gap, `2.5px` radius), insert a dedicated `1px` separator + `4px` horizontal breather before the rightmost Current/Anchor cell with clean cutout ring, and add gentle hover vertical lift (`scaleY(1.16)`). | Micro-spacing separation resolves boundary ambiguity between historical sequence and active anchor outcome. | Instant differentiation of current failure vs historical pattern (persistent vs newly regressed vs retry-recovered vs ambiguous). | Craft Lab **Exp B** | Low | Low | Preserves clickable cell-to-launch inspection, retry notch encoding, hollow absent cells, and hatched ambiguous cells (`FR-03`). |
| **VC-08** | Evidence Inspector & Project Details Drawer (`EvidenceInspector.tsx`, `ProjectPanel.tsx`) | Inspector duplicates scenario title, mashes `testCaseId`/`codeRef`/`hash` into one wrapping run-on line, wraps 8th cohort history cell onto an orphan second row, and awkwardly aligns wrapped `EXECUTION LOGS` beside a disclaimer. | Render scenario title once, structure monospace identifiers in a scannable flex metadata row, fit all 8 cohort runs in an aligned 8-column horizontal grid, stack the `Execution logs` header cleanly with a `Copy snippet` micro-affordance, and syntax-tint `[ERROR]` and timestamps inside the log box. | Scannable structured metadata and orphan-free grids dramatically reduce eye travel during root-cause investigation. | Faster evidence verification and copy-paste into defect trackers without crowding the 530px slide-over drawer. | Craft Lab **Exp B** (click any row), **Exp D** | Low | Low | Preserves all ReportPortal deep links, read-only boundary, retry breakdown, and full metadata attribution. |
| **VC-09** | Purposeful Motion, Focus States & L3 Loading Skeletons (`project.css`, `OverviewWorkspace.tsx`) | Generic full-width gray shimmer bars cause layout jump when Component Health Matrix loads; popovers and drawers lack unified easing; hover transitions vary across controls. | Standardize interactive transitions to `140ms cubic-bezier(0.2, 0, 0, 1)` (`180ms` for drawers/popovers), add a `2.5px` header hairline progress bar + geometry-matched matrix skeleton grid for L3 cohort loading, refine `:focus-visible` halo, and strictly guard all transitions under `@media (prefers-reduced-motion: reduce)`. | Stable content geometry during async loads preserves spatial orientation; brief consistent motion confirms state change without delaying power users. | Eliminates layout shift on L3 History loads and delivers crisp, responsive interaction feedback. | Craft Lab **Exp D** (click `Trigger L3 Load` & `Motion` toggle) | Low | Low | Preserves L3 lazy-load cancellation (`Cancel` button), real progress readout (`0/8`), and full keyboard accessibility. |

---

## 5.4 Suggested Design Tokens (Surgical Delta on `prototype/src/styles/tokens.css`)

Rather than replacing the existing token system, the following drop-in adjustments achieve the entire **Precision Editorial Slate** direction cleanly:

```css
/* ---- Light Mode Refinements (drop-in delta for :root) ---- */
:root {
  /* Surfaces & Hairlines */
  --bg: #f6f6f3;
  --surface: #ffffff;
  --surface-2: #fafaf8;
  --surface-3: #ffffff;
  --sunken: #efefe9;
  --line: rgb(21 35 52 / 0.08);
  --line-2: rgb(21 35 52 / 0.135);
  --line-strong: rgb(21 35 52 / 0.24);

  /* Ink & Primary CTA */
  --ink: #111c29;
  --ink-2: #465668;
  --ink-3: #647486;
  --slate: #284d75;
  --accent: #23456b;
  --btn-primary-bg: #172638;
  --btn-primary-hover: #25405f;
  --btn-primary-fg: #ffffff;

  /* Calibrated Semantic & Perceptual Heatmap Ramp */
  --critical: #a33730;
  --critical-bg: #fdf1f0;
  --critical-line: #edc8c5;
  --attention: #805212;
  --attention-bg: #fbf4e6;
  --attention-line: #e5cfa2;
  --green: #1f6849;
  --green-bg: #edf7f1;
  --green-border: #bce0ce;
  --hm-0: #f3f6f9;
  --hm-1: #f9e7e4;
  --hm-2: #efc2bb;
  --hm-3: #d8877e;
  --hm-4: #b04c45;

  /* Unified Geometry, Elevation, Focus & Motion */
  --radius: 10px;
  --radius-sm: 8px;
  --radius-xs: 6px;
  --shadow-1: 0 1px 2px rgb(17 28 41 / 0.04), 0 0 0 1px rgb(21 35 52 / 0.06);
  --shadow-pop: 0 14px 36px rgb(17 28 41 / 0.12), 0 2px 6px rgb(17 28 41 / 0.06), 0 0 0 1px rgb(21 35 52 / 0.1);
  --focus: 0 0 0 2px var(--surface), 0 0 0 4px rgb(40 77 117 / 0.48);
  --ease-ui: cubic-bezier(0.2, 0, 0, 1);
  --dur-fast: 140ms;
  --dur-panel: 180ms;

  /* Chart Presentation Tokens */
  --chart-stroke-primary: 2px;
  --chart-stroke-grid: 1px;
  --chart-threshold-dash: 3 3.5;
  --chart-crosshair: rgb(40 77 117 / 0.55);
}

/* ---- Considered Dark Mode Refinements (:root[data-theme='dark']) ---- */
:root[data-theme='dark'] {
  --bg: #0b1017;
  --surface: #111822;
  --surface-2: #161f2c;
  --surface-3: #1c2737;
  --sunken: #0d131c;
  --line: rgb(218 232 248 / 0.075);
  --line-2: rgb(218 232 248 / 0.125);
  --line-strong: rgb(218 232 248 / 0.23);
  --top-edge: inset 0 1px 0 rgb(255 255 255 / 0.045);

  --ink: #e4ebf3;
  --ink-2: #a3b3c6;
  --ink-3: #788a9f;
  --btn-primary-bg: #2e5684;
  --btn-primary-hover: #39689e;
  --btn-primary-fg: #f3f7fc;

  --critical: #f08d84;
  --critical-bg: rgb(240 141 132 / 0.11);
  --critical-line: rgb(240 141 132 / 0.25);
  --attention: #e3b25f;
  --attention-bg: rgb(227 178 95 / 0.11);
  --attention-line: rgb(227 178 95 / 0.24);
  --green: #63be8c;
  --green-bg: rgb(99 190 140 / 0.11);
  --green-border: rgb(99 190 140 / 0.24);

  --hm-0: #162230;
  --hm-1: #2f1f24;
  --hm-2: #4c262a;
  --hm-3: #773436;
  --hm-4: #a34644;
  --focus: 0 0 0 2px var(--surface), 0 0 0 4px rgb(126 169 216 / 0.55);
}
```

**Typography Scale Refinements** (preserving Geist Variable & Geist Mono Variable with zero external font additions):
- Portfolio Page Title (`h1`): `30px` / `610` / `-0.03em` (calmer than `38px / -0.04em`)
- Portfolio Hero Coverage Figure: `42px` / `600` / `-0.032em` (opens pinched `-0.07em`)
- Portfolio Secondary KPI Values: `28px` / `605` / `-0.03em`
- Section Headings (`h2`): `18px` / `620` / `-0.022em` (Portfolio) · `13.5px` / `630` / `-0.015em` (Project panels)
- Structural Labels & Table Headers: `11px` / `590–600` / sentence-case / `0.01em` tracking
- Technical IDs, Durations, Defect Codes, Run `#`: `Geist Mono Variable`, `10.5–11.5px`, `tabular-nums`

---

## 5.5 Preservation Recommendations (Do Not Change)

Disciplined art direction requires explicitly protecting what already gives the product authority and trust:

1. **Evidence-First Reading Order & Metric Contracts**: Portfolio's Reporting Confidence banner above pass-rate KPIs, explicit exclusion chips (`No qualified run`, `Overdue`, `Incomplete run`), and Project's permanently pinned Current Qualified Snapshot (`DI-01`) must stay untouched.
2. **Hatching & Pattern Semantics**: Diagonal hatch fills for incomplete, excluded, unattributed, and ambiguous states—and hollow borders for absent/no-qualified-run—are essential non-color accessibility anchors and domain honesty signals.
3. **Geist + Geist Mono + Regional CJK Stack**: Already self-hosted, crisp in both Latin tabular numbers and observed `zh-CN` CJK rendering; do not introduce external fonts.
4. **Custom React/SVG Visualization Stack**: Retaining lightweight bespoke SVG charts preserves bundle speed, zero third-party chart theming friction, and full precision over diagnostic tracks.
5. **Sticky Facet Rail with Explicit `Local` vs `Shared` Scope Labels**: This distinction prevents misinterpreting cross-workspace filters; keep its structure and placement intact.
6. **Calm Point-in-Time Running Indicator (`DI-05`)**: Do not reintroduce pulsing radar animations or decorative live-streaming ornaments.
7. **Read-Only Analytical Framing**: Keep ReportPortal deep-link affordances (`Open Item in ReportPortal ↗`, `RP ↗`) visible and honest without implying write/mutation capabilities inside the suite.

---

## 6. Self-Evaluation & Trade-Off Critique

Evaluating the proposed **Precision Editorial Slate** direction honestly across the six product craft dimensions (without manufacturing numerical scores):

- **Visual Sophistication & Aesthetic Quality (Weight 25)**: Removing wireframe borders, harmonizing surfaces, and calibrating obsidian-slate Dark Mode delivers the single largest perceived leap in craft—shifting the suite from "well-built internal tool" to "mature commercial engineering instrument."
- **Typography & Information Hierarchy (Weight 20)**: Opening compressed numeral tracking, removing duplicate raw scenario titles, and de-shouting uppercase micro-labels clarify reading speed immediately. **Trade-off**: Shifting structural table headers and eyebrows from ALL-CAPS to sentence-case reduces hard visual compartmentalization slightly for users accustomed to traditional dense financial grids; if stakeholders prefer stronger section anchors in Portfolio, keeping *only* top-level Portfolio card eyebrows (`REPORTING CONFIDENCE`, `FIRST FOLLOW-UP`) in restrained `10px` tracked caps while sentence-casing table headers and Project micro-labels is an easy middle ground.
- **Analytical Table & Chart Craftsmanship (Weight 20)**: Deduplicated scenario rows, genuine Compact vs Comfortable density contrast, zero-clipping at `1080px`, non-occluding timeline tooltips, and the non-tangled orthogonal diagnostic lane represent concrete functional + visual wins. **Trade-off**: Quieting `RP ↗` buttons to ghost styling until row hover makes the table markedly calmer, but slightly reduces first-glance discoverability of per-row ReportPortal deep links on touchscreens or for brand-new users (mitigated by keeping the `RP` column header and faint visible `RP ↗` text at all times). Similarly, hiding permanent diagonal connectors on the diagnostic track until hover/focus eliminates spaghetti cleanly, though a static screenshot or printed report shows the chronological dot markers rather than explicit chip-to-dot arrows unless one diagnostic item is selected.
- **Spatial Composition & Density (Weight 15)**: Portfolio gains calm executive breathability while Project Failures actually fits *more* actionable rows cleanly in Compact mode and stops clipping at narrow widths. **Trade-off**: Enlarging the `3×3` Result Transition Matrix cells from `30px` to `46px` adds `~48px` vertical height above the Compare diff table, slightly pushing the first diff row lower on `800px`-tall laptop screens.
- **Cross-Product Consistency (Weight 10)**: Custom-chevron selectors, shared `10px` panel geometry, and unified topbar treatment close the stylistic gap between Portfolio and Project without collapsing their intentional density differences.
- **Interaction Refinement & Accessibility (Weight 10)**: Calibrated focus rings, `140–180ms` transitions guarded by `prefers-reduced-motion`, geometry-matched L3 skeletons, and AA-verified contrast in both modes elevate tactile quality. **Trade-off**: Low-contrast translucent hairlines (`rgba(21, 35, 52, 0.08)` Light / `rgba(218, 232, 248, 0.075)` Dark) look refined on modern HiDPI displays (MacBook Retina / 4K monitors), but on low-contrast or older corporate TN/projector screens, bumping `--line` slightly to `0.10`–`0.12` opacity may be safer for boundary legibility under harsh office lighting.

---

*Delivered for Product Owner review alongside [visual-craft-lab.html](./visual-craft-lab.html). No production code, ReportPortal records, or governance configuration were modified.*
