# Independent UI Acceptance Report — Direction D Production Implementation (`0.3.0-rc2`)

**Reviewer:** Agent C — Independent UI Acceptance Agent (Senior Product Designer & Visual QA Engineer)  
**Final Verdict (`0.3.0-rc2`):** **`PASS`** *(upgraded from `0.3.0-rc1` `PASS WITH MINOR DEVIATIONS` after independent Phase 4 re-verification)*  
**Findings Summary:** `0 P0 (Blocker)` · `0 P1 (Major)` · `0 Open P2` (`UI-01`, `UI-02`, `UI-04` resolved & verified; `UI-03` intentionally retained per approval) · `0 Console Errors` · `0 Page Errors` · `0 Unintended Horizontal Overflow`

---

## 1. Candidate Build & Test Environment Verified

| Field | Independently Verified Value (`0.3.0-rc2`) |
|---|---|
| Candidate Release | `0.3.0-rc2` (Helm release `rp-portfolio` **Revision 5**, namespace `rp-portfolio`, status `deployed`) |
| Git Base | `32f3508` |
| Production `git diff` SHA-256 (`DIFF_SHA`) | `b6948a84ad6f999a2af15ff732cac05df86e46dbeb02264e650519ed4e72d111` (`git diff -- prototype/src bff/src deploy config \| shasum -a 256`) |
| Compiled Bundle (`DIST_SHA` / Vite Chunks) | `b9f9e8424393b3235fbae8b7495a081ba875397c6d908d5d1c4589d41899b8f2` (`index-ChPClUSs.js`, `index-LFKUBhkh.css`, self-hosted Geist woff2) |
| Docker Image (`DOCKER_IMAGE_ID`) | `rp-portfolio:0.3.0-rc2` (`sha256:bf4c095d84b75af950de5bc3894589585adf62e330dc535bee360453a0d90cab`) |
| Live Cluster Pod | `rp-portfolio-68cc948bbb-6tbvp` (`Running`, serving `index-ChPClUSs.js` & `index-LFKUBhkh.css`) |
| Reference Baseline | `/Users/nick/Documents/rp-portfolio-discovery/output/portfolio-direction-d.html` (Phase 1 baseline: `/tmp/direction-d-ui-baseline.md`) |
| Independent Browser Engine | Real Google Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, headless=new, Node `v22.14.0` CDP, `deviceScaleFactor: 2`) |
| Deterministic 1:1 Fixture Harness | Compiled `prototype/dist` on ephemeral `127.0.0.1` HTTP; mocked `GET /portfolio/api/overview` -> `docs/evidence/bff-overview-executive.json` (3 projects, 10 streams) |
| Live Embedded Verification (Gate C) | `http://rp-2607.localhost:18080/ui/#clearing/plugin/portfolio` at `1440×900` (`iframe` = `1384×900` inside RP `56px` left sidebar, verified loading `index-ChPClUSs.js` & `index-LFKUBhkh.css`) |

*Prior audited candidate:* `0.3.0-rc1` (`DIFF_SHA: f1bd8789e15f38d9624c0d34afab4d173c7801e49bda4b7bcdcdf5824d555647`, `DOCKER_IMAGE_ID: sha256:944b8313c219b74973e3f530c1472c6f7cf72fe5b7110ed54883b0f6df7e28b9`, Helm Revision 4 — Verdict: `PASS WITH MINOR DEVIATIONS`).

All 6 Phase 1 baseline `ref-*.png` images, all 15 Phase 4 `impl-*.png` evidence images (including new `impl-di-overdue-scope-1384x900.png`), and `zh-CN` verification capture were independently captured in real Google Chrome at `2x` and visually inspected pixel-by-pixel via `read_file`.

---

## 2. Reference vs. Implementation Comparison (`V01–V08`, `DI-01..DI-06`, Gate C)

### 2.1 Measured Geometry & First-Fold Discipline (`0.3.0-rc2`, Deterministic 3-Project Fixture, Light, `en`)

| Metric | `1864 × 1080` (Ref / Impl) | `1384 × 900` (Ref / Impl) | `1224 × 800` (Ref / Impl) | `968 × 768` (Ref / Impl) | Status |
|---|---|---|---|---|---|
| Document horizontal overflow | `false` / **`false`** | `false` / **`false`** | `false` / **`false`** | `false` / **`false`** | **PASS** |
| Table horizontal scroll | `false` / **`false`** | `false` / **`false`** | `false` / **`false`** | `false` / **`false`** | **PASS** |
| TopBar height | `57px` / **`55px`** | `57px` / **`55px`** | `57px` / **`55px`** | `57px` / **`55px`** | **PASS** |
| Scope bar height (rows) | `45px` (1) / **`44px` (1)** | `45px` (1) / **`44px` (1)** | `45px` (1) / **`44px` (1)** | `72px` (2) / **`68px` (2)** | **PASS** |
| `Search scope` placeholder clipped? | `false` / **`false`** | `false` / **`false`** | `false` / **`false`** | `true` (prototype) / **`false`** | **IMPROVED** |
| Evidence hero bottom (`y`) | `472px` / **`425px`** | `472px` / **`425px`** | `472px` / **`424px`** | `494px` / **`440px`** | **PASS** |
| Management Attention bottom (`y`) | `736px` / **`682px`** (100%) | `736px` / **`682px`** (100%) | `736px` / **`681px`** (100%) | `781px` (95%) / **`714px` (100%)** | **IMPROVED** |
| First Follow-up primary CTA bottom | — / **`668px`** (in fold) | — / **`668px`** (in fold) | — / **`667px`** (in fold) | — / **`676px`** (in fold) | **PASS** |
| Delta `pp` orphan line-break? | `false` / **`false`** | `false` / **`false`** | `false` / **`false`** | `false` / **`false` (`nowrap`, 1 rect)** | **PASS** |

### 2.2 Criteria Matrix (`V01–V08` & Gate C)

| Criterion | Evaluation Summary (`0.3.0-rc2`) | Verdict |
|---|---|---|
| **V01 — Composition Fidelity** | Faithful 1:1 Direction D hierarchy: restrained TopBar (`55px`), Masthead (`Post-Trade & Risk Technology` / `Portfolio overview`), single Global `Portfolio scope` bar, Evidence-first `Reporting confidence` hero (`7 of 10`, segmented pattern-encoded bar, clickable exclusion buckets, `Why these streams are excluded`) paired with 3-column metrics (`Test quality`, `Execution reliability`, `Project health`), asymmetric `Management attention` (`First follow-up` + `Next in priority` + `Why this order?`), and clearly separated `Portfolio comparison` (`Table only` filters, `Projects (3)` / `Streams (10)` switch, expandable child stream rows). | **PASS** |
| **V02 — Visual System, Tokens & Dark Mode** | Exact palette fidelity (`--paper: #f7f7f4`, `--surface: #ffffff`, `--ink: #172638`, `--muted: #536476`, `--line: #dce1e5`, `--rule: #ccd5df`, `--slate: #315477`, `--accent: #304d70`, `--wash: #ecf1f6`, `--red: #943f39`, `--amber: #755117`), `Geist Variable` with `tabular-nums`, calm hairline restraint, zero alarmist traffic-light clutter. Production TopBar integrates Refresh, Language, Theme, Live/Demo badge, `Full view ↗` (when embedded), and Viewer avatar within `55px`. Dark mode (`impl-dark-1384x900.png`) re-verified with zero regressions and crisp contrast. Approved compact display scale (`UI-03`) retained. | **PASS** |
| **V03 — First-Fold & Responsive Integrity** | First Follow-up AND its `Project details` CTA fit 100% above the fold across ALL four iframe viewports — at `968×768`, removing the redundant sentence improved Management Attention bottom from `739px` to `714px` (CTA bottom `676px <= 768px`, even letting Portfolio Comparison peek into the fold!). Zero page or table horizontal overflow at all 4 viewports; `−20.0 pp` renders unbroken (`UI-02` fixed). | **PASS** |
| **V04 — Refined First Follow-up & ProjectPanel** | **First Follow-up (`UI-01` fixed):** Clean 5-layer scannable layout — (1) `FIRST FOLLOW-UP` + `◆ Critical` + `Test quality`, (2) `risk Team Market Risk`, (3) concise action `Triage 2 uninvestigated failures`, (4) `VaR engine regression [SIT] · 6 of 25 failed · −8.0 pp`, (5) `Project details` + `Open run #4121 ↗` + `+2 other issues in project details`. Zero duplicate sentence and zero `"SIT"` orphan across all viewports, locales, outage, overdue, and 20-project modes. **ProjectPanel:** Collapsed `Other streams (2)` clearly display risk/status summaries while collapsed (`Attention · 2/25 failed · −4.0 pp`, `Overdue 38h · Last known 100.0%`), zero regressions. | **PASS** |
| **V05 — Interactions & Zero Runtime Errors** | `0` console errors, `0` page errors across fixture, demo, i18n, DI, large portfolio, and live RP embedded sessions. All keyboard/mouse interactions (`Escape`, expansion, filters, locale/theme toggles) re-verified cleanly. | **PASS** |
| **V06 — Internationalization (`en`, `zh-CN`, `zh-HK`)** | Runtime language switch updates `<html lang>` (`en`, `zh-CN`, `zh-HK`), regional finance terminology, ProjectPanel summaries, and comparison rows with `0` overflow. **`UI-04` fixed:** TopBar source badge now renders **`线上`** (`zh-CN`, paired with `采集于 11月26日 · 21:05`) and **`線上`** (`zh-HK`, paired with `收集於 11月26日 · 21:05` and footer `線上唯讀檢視`), eliminating literal "real-time" wording tension with `DI-05`. | **PASS** |
| **V07 — Decision Integrity (`DI-01..DI-06` & `F-02`)** | All 6 Decision Integrity rules + `F-02` overdue-only Executive Summary harmonization visually verified — see Section 2.3 below. | **PASS** |
| **V08 — Large Portfolio (`portfolio=20`)** | Re-verified `20 projects · 38 streams` (`2405px` total height, `0` overflow): proportional coverage bar (`29 of 38`), clean 5-layer First Follow-up (`risk-engine`), capped `Next in priority` with `Show 9 more projects` toggle, continuous #13–#15 rank numbering in `Reporting follow-up`, scannable 20-row table. | **PASS** |
| **Gate C — Live RP 5.15.6 Embedded REMOTE Plugin** | `http://rp-2607.localhost:18080/ui/#clearing/plugin/portfolio` at `1440×900` mounts exact `1384×900` iframe beside RP's `56px` sidebar, verified loading `0.3.0-rc2` (`./assets/index-ChPClUSs.js`, `./assets/index-LFKUBhkh.css`), clean 5-layer First Follow-up card, `Live` badge, `Captured 27 Nov · 22:16`, `Full view ↗`, `0` console/page/network errors, `0` horizontal overflow. | **PASS** |

### 2.3 Decision Integrity Verification (`DI-01`–`DI-06` & `F-02`)

| Rule | Scenario Verified | Observed Production UI Behavior (`0.3.0-rc2`) | Evidence |
|---|---|---|---|
| **DI-01** | Empty filtered scope (`#/?q=zzznomatch`) | `TEST QUALITY`, `EXECUTION RELIABILITY`, and `PROJECT HEALTH` render `—` (`No streams in scope` / `No projects in scope`), Reporting Confidence states `No streams in scope` (never healthy/on track), Management Attention AND empty comparison box both offer `Clear scope filters` CTA. | `exceptions/impl-di-empty-scope.png` |
| **DI-02** | Outage 503 (`?mode=demo#/?project=pricing-service`) | Reporting Confidence `0 of 2` (`2 Source unavailable`, hatched bar); Test Quality `— No counted streams in scope`; Execution Reliability `— Unknown — source unavailable`; First Reporting Follow-up renders clean 5-layer card (`Escalate ReportPortal availability` / `API smoke [SIT] · HTTP 503 since ...` with duplicate sentence removed); Table renders italic `Unknown` & `— No current result`. | `exceptions/impl-di-outage-503.png` |
| **DI-03** | Interrupted Stream Detail (`#/p/clearing/clearing-eod-batch-preprod`) | Partial pass rate withheld (`Partial / Interrupted` in hero & table), `CHANGE` shows `No trend`, Qualified Run History chart isolates `#4099` as an **unlinked hollow crimson circle (`○`)** off the completed-run polyline (`Interrupted / incomplete (unlinked)`). | `exceptions/impl-di-interrupted-detail.png` |
| **DI-04 & F-02** | Overdue Stream Detail (`#/p/risk/margin-calc-smoke-staging`) + **Overdue-Only Scope (`Team=Market Risk`, `Environment=Staging`)** | Stream Detail renders `LAST KNOWN QUALIFIED RUN — OVERDUE` (`Overdue · 38h`), muted non-green `100.00%`, amber disclaimer, `No trend`. **New `F-02` verification (`impl-di-overdue-scope-1384x900.png`):** When filtered solely to the overdue stream, Executive Summary `EXECUTION RELIABILITY` renders **`— Not current`** / **`Last known: no problems (overdue)`**, matching the Portfolio Comparison table row directly below with complete visual and semantic harmony. | `exceptions/impl-di-overdue-detail.png`, `exceptions/impl-di-overdue-scope-1384x900.png` |
| **DI-05** | Running Stream Detail (`#/p/trading/fix-gateway-conformance-uat`) & TopBar timestamp | Point-in-time snapshot timestamps (`Captured 26 Nov · 21:05`), `1 running at snapshot`, non-polling running notice (`Observed at snapshot 21:05 · Not counted until it completes. Click Refresh to re-check.`), and harmonized CJK source pills (`线上`/`線上`). | Verified in Chrome (`impl-i18n-zh-HK-1384x900.png`, `impl-rp-embedded-live-1440x900.png`) |
| **DI-06** | Table-only filter vs. global Management Attention | Filtering Streams table keeps Executive Summary & Management Attention faithful to global scope while surfacing a dashed `Outside table filters` tag on affected projects. | Verified in Phase 3 & unchanged in `0.3.0-rc2` |

---

## 3. Findings & Resolution Tracker (`0.3.0-rc1` -> `0.3.0-rc2`)

| Finding ID | Severity | Status in `0.3.0-rc2` | Expected Design | Actual Verification (`0.3.0-rc2`) | Screenshot Path | Affected Viewport / Interaction |
|---|---|---|---|---|---|---|
| **UI-01** | **P2** | **RESOLVED** | Refined First Follow-up separates project/team, severity (`Critical`), category (`Test quality`), concise action, and target stream/impact without repeating a long generated sentence. | Duplicate muted generated sentence completely removed across all viewports, themes, locales, outage, overdue, 20-project demo, and live embedded RP. Clean 5-layer layout with zero orphan `"SIT"` at `968×768`. | `output/direction-d-implementation/evidence/management-attention/impl-direction-d-attention-1384x900.png`, `output/direction-d-implementation/evidence/homepage/impl-direction-d-homepage-968x768.png`, `output/direction-d-implementation/evidence/exceptions/impl-di-outage-503.png` | All viewports (`1864`–`968`), First Follow-up card |
| **UI-02** | **P2** | **RESOLVED** | Numeric delta values (`−20.0 pp`) should remain unbroken on a single line so unit text never orphans onto the next line. | Delta values render with `white-space: nowrap` (`1` client rect verified across all 4 viewports); `−20.0 pp` wraps cleanly as an unbroken unit at `968×768`. | `output/direction-d-implementation/evidence/homepage/impl-direction-d-homepage-968x768.png` | `968×768` narrow iframe viewport, Next in Priority metadata line |
| **UI-03** | **P2** | **RETAINED (APPROVED)** | Prototype baseline scale: `h1` `43px`, `coverage-value strong` `53px`, `metric-lead strong` `28px`, section `h2` `25px`. | Compact display scale (`h1` `38px`, hero `48px`, metrics `26px`, `h2` `23px`) intentionally retained; secures 100% first-fold visibility of Management Attention + CTA across all 4 iframe viewports (`968×768` CTA bottom `676px <= 768px`). | `output/direction-d-implementation/evidence/homepage/impl-direction-d-homepage-1384x900.png` vs `ref-direction-d-homepage-1384x900.png` | All viewports, overview headings & hero numerals |
| **UI-04** | **P2** | **RESOLVED** | `Live` data-source badge in CJK locales should indicate live ReportPortal BFF data without implying continuous real-time polling (`DI-05`). | TopBar badge updated to **`线上`** (`zh-CN`) and **`線上`** (`zh-HK`), with footer consistently reading `線上唯讀檢視` alongside point-in-time `采集于`/`收集於` capture timestamps. | `output/direction-d-implementation/evidence/exceptions/impl-i18n-zh-HK-1384x900.png` | `zh-CN` and `zh-HK` (`zh-TW`), TopBar data-source badge |

---

## 4. Focused Comparison Evidence Inventory (`output/direction-d-implementation/evidence/`)

- **Homepage (`evidence/homepage/`)**
  - Reference baseline (intact): `ref-direction-d-homepage-1384x900.png`, `ref-direction-d-homepage-1384x900-full.png`, `ref-direction-d-homepage-968x768.png`
  - Implementation (`0.3.0-rc2`): `impl-direction-d-homepage-1384x900.png`, `impl-direction-d-homepage-1384x900-full.png`, `impl-direction-d-homepage-968x768.png`, `impl-dark-1384x900.png`, `impl-rp-embedded-live-1440x900.png`
- **Management Attention (`evidence/management-attention/`)**
  - Reference baseline (intact): `ref-direction-d-attention-1384x900.png`
  - Implementation (`0.3.0-rc2`): `impl-direction-d-attention-1384x900.png`, `impl-large-portfolio-20-1384x900.png`
- **Portfolio Comparison (`evidence/portfolio-comparison/`)**
  - Reference baseline (intact): `ref-direction-d-comparison-1384x900.png` (`risk` expanded)
  - Implementation (`0.3.0-rc2`): `impl-direction-d-comparison-1384x900.png` (`risk` expanded)
- **ProjectPanel (`evidence/project-panel/`)**
  - Reference baseline (intact): `ref-direction-d-panel-1384x900.png` (`risk` open)
  - Implementation (`0.3.0-rc2`): `impl-direction-d-panel-1384x900.png` (`risk` open with collapsed `Other streams` summaries)
- **Decision Integrity & i18n (`evidence/exceptions/`)**
  - `impl-di-outage-503.png`, `impl-di-empty-scope.png`, `impl-di-interrupted-detail.png`, `impl-di-overdue-detail.png`, `impl-di-overdue-scope-1384x900.png`, `impl-i18n-zh-HK-1384x900.png`

---

## 5. Final Verdict

### **`PASS`**

Candidate **`0.3.0-rc2`** (`DIFF_SHA: b6948a84ad6f999a2af15ff732cac05df86e46dbeb02264e650519ed4e72d111`, `DIST_SHA: b9f9e8424393b3235fbae8b7495a081ba875397c6d908d5d1c4589d41899b8f2`, `DOCKER_IMAGE_ID: sha256:bf4c095d84b75af950de5bc3894589585adf62e330dc535bee360453a0d90cab`, Helm Revision 5) passes all visual, responsive, interaction, localization, Decision Integrity (`DI-01`–`DI-06` + `F-02`), 20-project scale, and live ReportPortal 5.15.6 REMOTE plugin checks with **zero open defects** (`UI-01`, `UI-02`, and `UI-04` resolved and visually verified; `UI-03` intentionally retained and approved). Ready for release acceptance.
