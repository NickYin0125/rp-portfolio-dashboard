# Portfolio Dashboard — Design Context & System Specification

> **Document Scope:** Neutral, evidence-based product, domain, technical, and interaction context for an independent UX/UI design review. Contains zero design critique or redesign recommendations.
> **Application Version:** Portfolio Overview `v0.2.0` (`prototype/src` + `bff/src`)
> **Host System:** ReportPortal `26.0.7` (`service-api` & `service-ui` `5.15.6`)
> **Reference Capture Date:** 2026-11-27

---

## 1. Product Mission & Positioning

Native ReportPortal (`service-ui 5.15.6`) is designed for project-scoped engineering triage: inspecting individual launches, suites, test cases, failure logs, and defect classifications within one project at a time. It does not natively aggregate formal regression streams across multiple projects into a department-level view.

**Portfolio Overview** layers a read-only, same-origin management surface over ReportPortal without modifying ReportPortal's source code, database, or CI reporting SDK:

1. **10-Second Department Scan:** Aggregate test quality, execution reliability, and reporting confidence across all configured projects authorized for the signed-in viewer.
2. **Deterministic Management Priority Queue:** Rank projects and streams by objective health and impact rules so managers know which team requires follow-up first without scanning every project in ReportPortal.
3. **Direct Evidence Drill-Down:** Link every aggregated figure and recommended action straight to the underlying native ReportPortal launch (`/ui/#<project>/launches/all/<launchId>`) so Portfolio never duplicates test-log debugging or defect editing workflows.

---

## 2. Target Personas, User Goals & Supported Management Decisions

### 2.1 Target Personas

| Persona | Primary Context | Core Goals |
| :--- | :--- | :--- |
| **Department / Engineering Manager** | Morning check-in across multiple teams (`Clearing`, `Market Risk`, `Equities Trading`) | Assess portfolio status at a glance; verify whether headline pass rates are backed by complete, on-time reporting; identify which team needs follow-up first. |
| **QA Manager / Test Lead** | Cross-project quality governance & release readiness | Distinguish test-case failures from CI/harness breakdowns and overdue feeds; monitor unresolved `To investigate` backlog; verify that ad-hoc/debug runs do not distort formal metrics. |
| **Project / Delivery Lead** | Project-level triage (`risk`, `trading`, `clearing`) | Inspect stream-level 7-day pass-rate trajectory; compare latest qualified run against previous comparable baseline; drill into exact ReportPortal launches with matching pass-rate counts. |

### 2.2 Management Decisions Supported

- **Prioritization:** Determine which project requires **Management action** (at least one `Critical` or `Attention` stream) versus lower-priority **Reporting follow-up** (no `Critical`/`Attention` stream, but missing, overdue, or unavailable evidence) versus **On track**.
- **Signal Attribution:** Separate whether a project's issue is a **Test quality** failure, an **Execution reliability** breakdown, or a **Reporting confidence** gap before escalating to a team.
- **Evidence Sufficiency:** Evaluate the coverage denominator (`Counted: 7 of 10 applicable streams · 160 test cases`) alongside every pass rate so overdue green runs or interrupted partial runs are never mistaken for current quality evidence.
- **Triage Follow-Up:** Identify how many failed test cases remain `To investigate` versus already classified (`Product bug`, `Automation bug`, `System issue`, `No defect`) and open the exact ReportPortal launch to review them.

---

## 3. Exact Business Terminology & Metric Semantics

All calculations are deterministic and specified in `05_DATA_CONTRACT_AND_LATEST_RULES.md` and `prototype/docs/PRODUCT_DECISIONS.md` (confirmed 2026-11-25).

### 3.1 Four Distinct Risk Concepts (Never Merged)

| Concept | UI Signal / Label | Exact Definition & Operational Meaning |
| :--- | :--- | :--- |
| **Failed Test Cases (Test Quality)** | `Test quality` / `Failed test cases` | Failed test cases in a **counted** (current, on-time, complete) qualified run (`latest.counts.failed > 0`), or a pass-rate decline `≤ −attentionDropPp` (`−2.0 pp` default). **Crucial distinction:** A failed test case is a test execution result, *not* proof of a confirmed product defect until triaged as `Product bug` in ReportPortal. |
| **Execution Reliability Failure** | `Execution reliability` / `Execution` | Structural or harness failures in the latest qualified run: status `INTERRUPTED` / `STOPPED` / `CANCELLED`, status `FAILED` with `0` failed cases (setup/teardown/hook failure), or `0` total executed cases. Excluded from test-quality pass rates so infrastructure issues do not masquerade as product regressions. |
| **Reporting Gaps (Reporting Confidence)** | `Reporting confidence` / `Reporting` | Any stream excluded from the current aggregate pass-rate denominator under Rule D2, classified into exactly one first-failing exclusion bucket: `unavailable` (RP upstream 5xx/timeout), `no-result` (no qualified completed run), `overdue` (`age > cadence + grace`), or `incomplete` (interrupted/empty). |
| **Unresolved `To investigate` Risk** | `To investigate` (`TI`) / `Triage N uninvestigated failures` | Failed test cases whose ReportPortal defect type remains `to_investigate`. When `to_investigate > 0` on a project's primary failed-cases issue, Rule P7a emits `"Ask Team <team> to triage <n> uninvestigated failures in <stream>"`. |

### 3.2 Qualification & KPI Formulas

- **Positive Qualification (`bff/src/config.ts`, `prototype/src/domain/rules.ts`):** A launch qualifies for a stream only if: (1) `project` matches, (2) all `match` attributes (`pf.stream`, `pf.env`) match exactly, (3) `mode === "DEFAULT"` (native `DEBUG` launches excluded), (4) `pf.run_type` is in `allowedRunTypes` and not in `excludeRunTypes` (`debug`, `adhoc`, `rerun`), (5) no conflicting duplicate reserved `pf.*` keys exist, and (6) status is completed (non-`IN_PROGRESS`).
- **Running Execution Separation:** Active `IN_PROGRESS` launches appear as a live pulsing `Running` indicator (`FIX gateway conformance UAT`, Run `#4147`) and **never** overwrite the latest completed qualified run (`#4146`, `100.00%`).
- **Deterministic Ordering:** Completed launches are sorted by `(endTime, startTime, id)` descending to handle start/end inversions and same-second timestamps.
- **Pass Rate (`D8`):** `passed / executions.total` (skipped cases included in denominator, matching native ReportPortal UI verbatim; verified live on Launch `#4121`: `19 / 25 = 76.00%`). Returns `null` when `total === 0`.
- **Change (`pp`):** `(rate_latest − rate_prev) × 100` against the next older completed `PASSED`/`FAILED` run with `total > 0` and identical `pf.scope`. If `|Δtotal| / prev_total > scopeTolerance` (`10%`), `changeConfidence = 'low'` and the UI prefixes `≈` with a dotted underline.
- **Portfolio / Project Aggregate Pass Rate (`D2`, `P4`):** `Σpassed / Σtotal` summed across **counted** streams only (`availability === 'ok'`, qualified run exists, `freshness !== 'stale'`, status `PASSED|FAILED` with `total > 0`).
- **Like-for-Like Change (`D5`, `P5`):** `(Σcur_passed / Σcur_total − Σprev_passed / Σprev_total) × 100` over counted streams that have a same-scope previous baseline with `changeConfidence === 'normal'`.
- **Stream Health Priority (`Critical > Stale > Attention > Healthy`; `Unknown` split into `Unavailable` & `NoResult` in UI per `D1`):**
  1. `INTERRUPTED|STOPPED|CANCELLED` → `Critical`
  2. `total === 0` → `Critical`
  3. `failed > 0 && passRate < criticalPassRate` (`< 90%`) → `Critical`
  4. `failed > 0` (`≥ 90%`) → `Attention`
  5. `status === 'FAILED' && failed === 0` → `Attention`
  6. `changePp <= -attentionDropPp` (`≤ −2.0 pp`) → `Attention`
  7. `ageMinutes > cadenceMinutes + graceMinutes` (`> 24h + 2h`) → `Stale`

### 3.3 Confirmed Product Rules (`D1–D8`, `P1a–P7a`)

| Rule | Implemented Behavior |
| :--- | :--- |
| **D1** | Calculation retains `Unknown`; UI displays **Unavailable** (upstream error, dashed historical snapshot) vs **No result** (no qualified run). |
| **D2** | Four-gate inclusion funnel (`source answering → qualified run → within cadence+grace → complete`). First failing gate is the stream's sole exclusion bucket. |
| **D3** | Freshness **On time** means arrived within `cadence + grace` only; independent of completeness. |
| **D4** | Investigation order: `Critical > Attention > Stale > Unavailable > NoResult > Healthy`, then on-time before overdue, more failed cases, larger negative pp drop, name. No business-criticality weight. |
| **D5** | Portfolio like-for-like change includes only counted streams with normal-confidence same-scope baselines. |
| **D6** | Dual filter scope: `team`, `project`, `env`, `stream`, `freshness`, and search (`q`) scope the entire page; `health`, `coverage`, `sig`, and `pstatus` narrow only the Portfolio table, leaving Executive Summary and Management Attention at full scope (with `Not in table` quiet tags on hidden rows). |
| **D7** | During a project 5xx/timeout outage, overview figures show `—`; `ProjectPanel` and `StreamDetail` show last-known historical data inside dashed frames labeled `Snapshot from HH:MM` and name the drill-down button `Open last known run #<id>`. |
| **D8** | Pass rate denominator includes skipped cases, matching native ReportPortal UI. |
| **P1a** | Every stream emits up to three non-merged signals: `quality`, `execution`, `reporting`. |
| **P2 / P3a** | Project status partition: **Management action** (`attention`) + **Reporting follow-up** (`gaps`) + **On track** (`ontrack`) = total projects; action projects also show overlapping per-signal counts. |
| **P4 / P5** | Project pass rate and change follow D2 and D5 over counted streams only, always paired with coverage (`2 of 3 streams · 50 cases`). |
| **P6** | Project ordering: status → D4 order of most urgent stream → total issue count → project name. |
| **P7a** | Recommended action is a deterministic phrase derived from the primary issue naming the responsible team; purely advisory (no workflow/ticket state). |

---

## 4. Design System & Technical Architecture Constraints

Full extracted tokens reside in [manifests/design_tokens.json](manifests/design_tokens.json).

- **Frontend Stack:** React `18.2.0`, TypeScript `5.9.3`, Vite `5.4.21`, `react-intl` `^6.8.9` (FormatJS, matching ReportPortal's own i18n library), self-hosted variable fonts `@fontsource-variable/geist` & `@fontsource-variable/geist-mono` (`5.3.0`). Zero external UI component library or CSS framework; all styles are hand-authored CSS custom properties across four stylesheets (`tokens.css`, `base.css`, `overview.css`, `detail.css`).
- **Visual Language:** Warm neutral paper-and-ink chrome (`--bg: #f5f4f0`, `--surface: #ffffff`, `--ink: #1b1a17`) in light mode and obsidian slate (`--bg: #0f1011`, `--surface: #17181a`, `--ink: #edece7`) in dark mode. Color is strictly semantic (`--critical`, `--attention`, `--stale`, `--running`, `--healthy`), paired with distinct geometric `StateGlyph` SVG shapes and a diagonal hatch pattern (`--hatch`) for missing/unavailable states so status never depends on color alone.
- **Typography & CJK Handling:** Body base `14px / 1.45` with OpenType `'cv11', 'ss01'`; tabular numerals (`.num` with `font-variant-numeric: tabular-nums`) on all KPIs, tables, and deltas. `:root:lang(zh-CN)` and `:root:lang(zh-HK)` bind regional system CJK font stacks (`PingFang SC` vs `PingFang HK`) while keeping Geist for Latin characters and figures; `:lang(zh)` tightens uppercase label letter-spacing (`0.06em → 0.02em`) and adjusts `ProjectPanel` run-label grid column widths (`184px → 120px`).
- **Responsive Layout Strategy:**
  - `>= 1400px`: `ProjectPanel` pushes page content left (`html.cx-push`, panel width `clamp(440px, 34vw, 560px)`), reflowing Executive Summary to 2×2 when `< 1800px`.
  - `1100px–1399px`: `ProjectPanel` overlays as a non-modal side drawer.
  - `< 1100px`: `ProjectPanel` becomes a modal dialog (`aria-modal="true"`) with dimmed backdrop and `Tab` focus trap.
  - `<= 1240px`: Executive Summary switches from 4-column grid to 2×2 grid.
  - `<= 1000px`: Streams matrix hides Sparkline column; `ProjectTable` activates horizontal scroll container (`.table-scroll-x`, `min-width: 940px`).
  - `<= 900px`: Gutter tightens (`32px → 16px`), Executive Summary stacks 1-column, desktop toolbar collapses into an on-demand Filter Sheet, and Streams matrix switches from `<table>` to stacked `.scard` cards.
- **URL-Driven Hash State:** All Overview filters, active view (`projects`/`streams`), sort order, expanded project rows (`open=`), and open `ProjectPanel` (`panel=`) serialize into `window.location.hash` (`#/?...`), enabling browser back/forward navigation and shareable filtered URLs without backend state.

---

## 5. ReportPortal Host & Iframe Integration Constraints

Measured live against ReportPortal `26.0.7` (`service-ui 5.15.6`) at `http://rp-2607.localhost:18080`:

- **Same-Origin Option B Deployment:** Portfolio runs in an independent Kubernetes namespace (`rp-portfolio`) served behind the same Traefik Ingress host/port under prefix `/portfolio/` (`/portfolio` → `302 /portfolio/`). Because `/ui/`, `/api/`, and `/portfolio/` share exact origin `http://rp-2607.localhost:18080`, `localStorage.token` written by ReportPortal login (`{"type":"Bearer","value":"<JWT>"}`) is natively readable by Portfolio (`LocalStorageRpSessionAdapter`).
- **REMOTE Plugin Registration:** Registered via `/portfolio/rp-plugin-manifest.json` (`id: "portfolio-overview"`, `modules.projectPages[0]`, `slug: "portfolio"`, `menuOrder: 0`, `url: "/portfolio/?embed=rp"`). Places the **Portfolio** bar-chart icon at position `#1` in ReportPortal's fixed `56px` left sidebar above Dashboards and Launches (`EV-DESK-01`, `EV-DESK-02`).
- **Measured Iframe Sandbox Boundary:** ReportPortal `5.15.6` renders the REMOTE plugin iframe with exact attribute:
  ```html
  sandbox="allow-same-origin allow-scripts allow-popups"
  ```
  - **No `allow-top-navigation`:** Code inside the iframe cannot redirect the top ReportPortal browser frame. Portfolio therefore checks `isEmbeddedInRp()` (`?embed=rp` or `window.self !== window.top`) to: (a) display a **Full view ↗** button (`target="_blank" rel="noopener noreferrer"`, stripping `?embed=rp` while preserving hash state), and (b) disable automatic `?entry=portal` top-frame login redirects inside iframes.
  - **Available Content Width:** Inside the RP host shell, iframe width is `viewportWidth - 56px` (e.g., `1864px` at `1920×1080`, `1384px` at `1440×900`, `1224px` at `1280×800`, `968px` at `1024×768`). Notice that at `1280×800` embedded (`1224px` inner width), the `<= 1240px` CSS media query activates inside the iframe (2×2 Executive Summary), whereas standalone `1280×800` keeps the 4-column strip (`EV-RESP-01` vs `EV-RESP-03`).
  - **Framing Headers:** UI HTML responses send `X-Frame-Options: SAMEORIGIN` and `Content-Security-Policy: ... frame-ancestors 'self'`; `/portfolio/api/*` responses send `X-Frame-Options: DENY` and `Cache-Control: private, no-store`.
- **Corporate Portal Bookmark Handoff (`?entry=portal`):** Outside an iframe, visiting `/portfolio/?entry=portal&project=clearing` while signed out writes ReportPortal's native `sessionStorage['anonymousRedirectPath']` (`"/clearing/plugin/portfolio"`), stamps a 15-second loop guard (`pf.portalRedirectAt`), and redirects to `/ui/#login`. On the Sign-in card, cross-tab `storage` (`token`) and `visibilitychange` listeners re-load Portfolio automatically once the viewer signs in.

---

## 6. Data Sources, Security Boundaries & Data Scenario Taxonomy

### 6.1 Live BFF Data Flow & Security Controls
- **Read-Only API Surface:** `bff/src/server.ts` serves only `GET` and `HEAD` (returns `405` for `POST`/`PUT`/`DELETE`). Upstream calls to ReportPortal (`GET /api/info`, `GET /api/users`, `GET /api/v1/{project}/launch`) are strictly `GET`-only with redirects disabled.
- **Per-Request Authorization:** Every `/portfolio/api/overview` call forwards the viewer's Bearer token to `GET /api/users`, computes `assignedProjects ∩ streams.yaml` (`adminSeeAllProjects: false` by default), and never caches raw tokens or serves unauthorized project names. Upstream `401` immediately clears client snapshot state; upstream `403` evicts project caches without falling back to stale counts.
- **Bounded Scanning & Freshness:** Each configured stream scans up to `scanPageSize=100` × `scanMaxPages=10` within `scanMaxMs=12000`. Relative timestamps (`just now`, `23h`) update client-side every 30 seconds without network traffic; fresh data is fetched on initial load or when the user clicks Refresh (`?refresh=1`).
- **Configuration Ownership:** Department name (`Post-Trade & Risk Technology`), stream membership, team ownership (`Clearing`, `Market Risk`, `Equities Trading`), cadence/grace schedules, and thresholds live in `streams.yaml` (`deploy/helm/rp-portfolio/values.executive.yaml`), not in ReportPortal.

### 6.2 Data Scenarios Distinguished Across All Evidence

| Scenario Tag | Exact Provenance | Scope in This Handoff |
| :--- | :--- | :--- |
| **`live-seeded-rp2607`** | Real live ReportPortal `26.0.7` (`5.15.6`) cluster at `http://rp-2607.localhost:18080`, authenticated as non-admin viewer `nick` assigned to `clearing`, `risk`, and `trading` (`10` reporting streams, `60+` seeded launches, `1,320+` scenarios across 7 days). | All Desktop (`EV-DESK-01..09`), Responsive (`EV-RESP-01..06`), Interaction (`EV-INT-01..18`), Internationalization (`EV-I18N-01..08`), Live Edge States (`EV-EDGE-01..04`), and Journeys 1–9a of `PORTFOLIO_WALKTHROUGH.mp4`. |
| **`simulated-local-bff`** | Real compiled production BFF (`bff/dist/index.mjs`) + built React UI (`prototype/dist/`) running on ephemeral localhost ports against an in-process mock ReportPortal HTTP server injecting deterministic delays and fault codes without touching the live cluster. | Edge States `EV-EDGE-05..10` (loading skeleton, empty viewer scope, isolated HTTP 503 outage with warmed historical snapshot, global HTTP 502 banner, session-expired HTTP 401 data clearing) and Journey 9b of `PORTFOLIO_WALKTHROUGH.mp4`. |
| **`demo-generated`** | In-browser synthetic generator (`prototype/src/data/demoDataset.ts`, explicit `?mode=demo` dev mode only). | **Not used** for any screenshot or video in this review package; documented solely because live `/portfolio/` explicitly refuses to fall back to demo data when signed out. |

---

## 7. Feature & Interaction Summary and Known Implementation Limitations

Complete control-by-control verification resides in [manifests/interaction_inventory.json](manifests/interaction_inventory.json).

### 7.1 Implemented & Verified Capabilities
- **Views & Routing:** Overview (`#/`), URL-persisted filters/view/sort/expanded rows/panel (`#/?...`), Stream Detail (`#/p/<project>/<stream>`), non-oracle Not Found view, and RP REMOTE plugin embed (`?embed=rp`).
- **Executive Summary:** 4-column signal cards, collapsible `Show breakdown` drawer, and interactive cross-filtering links/chips with dual-scope preservation (`D6`).
- **Management Attention:** Ranked decision table grouped into `Management action` (cap 8 + `Show all`) and `Reporting follow-up` (cap 3 + `Show all`), `+n more` multi-signal pills, direct evidence links, and click/keyboard open to `ProjectPanel`.
- **Portfolio Table:** Segmented `Projects (3)` / `Streams (10)` toggle, inline project-row expansion (`?open=`), stream grouping (`By project` / `By team` / `Flat`) with collapsible headers, 5 multi-select `FilterMenu` popovers with live scoped counts, search input (`/` shortcut), status/display-state filter chips, active removable chips + `Clear all`, and view-specific sort dropdowns.
- **Contextual `ProjectPanel`:** Responsive push/overlay/modal drawer showing recommended action, primary RP evidence link, grouped issues by signal, per-stream cards with 3-signal classification, latest vs previous runs, freshness meters, and live `Running` indicators.
- **Stream Detail:** Breadcrumb, sibling stream tabs, live `Running` progress bar banner, `Why` explanation + cadence schedule, latest vs previous comparison card, interactive 7-day SVG history chart (hover tooltip, click & `ArrowLeft`/`ArrowRight` run selection, `Show excluded launches` toggle), 5-category Failure Triage bar/legend, sortable/selectable Launch Ledger, and expandable Provenance `<details>`.
- **Global Utilities:** Runtime `en` / `zh-CN` / `zh-TW` (`zh-HK`) switching, light/dark theme toggle, manual refresh (`?refresh=1`), and native ReportPortal launch drill-down.

### 7.2 Factual Implementation Limitations & Deferred Scope
1. **Read-Only Scope (No Workflow/Write Actions):** BFF strictly rejects non-`GET`/`HEAD` requests (`405`). There is no in-app defect classification editing, ticket creation, acknowledgement, owner assignment, or deadline tracking.
2. **No Background Auto-Polling / Push:** Relative ages refresh client-side every 30s, but new launch data requires manual Refresh (`?refresh=1`) or page reload.
3. **No Business-Criticality Weighting:** Ordering (`D4`/`P6`) relies exclusively on stream health severity, freshness, failed-case counts, pp drops, and alphabetical tie-breakers.
4. **No Multi-Launch `logical_key` Parsing in BFF:** Although `05_DATA_CONTRACT_AND_LATEST_RULES.md` defines `logical_key` (`ci.run_id`), `bff/src/config.ts` does not currently parse `logicalKey`; multi-worker CI runs are expected to use ReportPortal native `RP_CLIENT_JOIN`.
5. **ReportPortal 6.x (`26.1+`) Deep Links Placeholder:** `rpLinks.ts` includes an organization-scoped URL branch (`major(version) >= 6 && org`), but `org` is not yet fetched or passed by the BFF/UI.
6. **Iframe Sandbox Top-Frame Constraint:** ReportPortal `5.15.6` omits `allow-top-navigation` on REMOTE plugin iframes, so full-screen escape (`Full view ↗`) and native launch drill-downs open in new browser tabs rather than replacing the top frame.
7. **No Export, Date-Range Picker, or Saved Presets:** No CSV/PDF export button, custom date-window query, or server-stored filter presets exist; sharing relies on copying URL hash strings.
8. **Bounded Scan Limit (`scanIncomplete`):** Streams with unusually high non-qualified launch volume exceeding `scanPageSize × scanMaxPages` (`1,000` launches) or `12s` budget degrade to `Unknown` rather than silently inferring partial history.

---

## 8. Measured Accessibility Evidence

Observed across source inspection and live Chrome `158.0.8127.89` CDP checks (recorded in [manifests/evidence_manifest.json](manifests/evidence_manifest.json)):

- **Document Landmarks & Headings:** Single `<header class="topbar">`, `<main id="main" tabIndex={-1}>`, `<nav>` landmarks (`aria-label` on breadcrumbs and sibling stream tabs), `<aside role="dialog" aria-labelledby="cx-title" aria-modal={modal}>`, and `<footer>`.
- **Skip Link:** `.skip-link` (`href="#main"`) visually hidden off-screen until `:focus-visible`, shifting focus programmatically to `<main id="main">`.
- **Keyboard & Focus Management (Verified Live in Chrome CDP):**
  - Pressing `/` outside form controls focuses `.search input` (`slashSearchShortcut: true`).
  - Keyboard `Tab` navigation activates `:focus-visible` ring (`--focus: 0 0 0 2px var(--bg), 0 0 0 4px var(--ink)`) on `#mrow-risk` (`mgmtFocusVisible: { activeId: "mrow-risk", matchesFocusVisible: true }`, captured in `EV-INT-02`).
  - Clicking `#mrow-risk` moves programmatic focus to `#cx-title` (`panelFocusOnOpen: "cx-title"`).
  - Pressing `Escape` closes `ProjectPanel` (`escClosedPanel: true`) and restores focus to `#mrow-risk` (`focusRestoredToId: "mrow-risk"`).
  - Below `1100px`, `ProjectPanel` traps `Tab` / `Shift+Tab` focus within the modal dialog (`ProjectPanel.tsx#L134-L147`).
  - On `StreamView`, `Escape` navigates back to the last Overview hash; `ArrowLeft`/`ArrowRight` navigate plotted runs on the focusable `<svg role="img" tabIndex={0}>` history chart; `Enter`/`Space` activate clickable table rows.
- **ARIA Semantics & Live Regions:** `role="radiogroup"` / `aria-checked` on segmented switches; `aria-pressed` on filter chips and Executive Summary cross-filter buttons; `aria-expanded` & `aria-controls` on breakdown toggle and filter popovers; `aria-live="polite"` on result counter and `.toast-region`; `role="alert"` on global error banner; `role="status"` on outage banner and chart tooltip; `<caption class="visually-hidden">` and `<th scope="col|row|rowgroup">` on tables.
- **Reduced Motion & Non-Color Encoding:** `@media (prefers-reduced-motion: reduce)` clamps all animations/transitions to `0.001ms` and hides `.running-dot::after`. Every status uses distinct SVG shape + color + text label; missing/unavailable regions use diagonal hatch lines. Text tokens in `tokens.css` are documented as checked for `≥ 4.5:1` contrast against `--surface` and `--bg`.
- **Zero Horizontal Overflow:** Measured `overflowX = 0` across all `51` real-browser captures spanning `1920×1080`, `1440×900`, `1280×800`, `1024×768`, `en`, `zh-CN`, and `zh-HK`.

---

## 9. Evidence Reproduction Instructions

All artifacts in `ux-review-handoff/` are generated reproducibly without modifying any repository source file. With the live ReportPortal `26.0.7` stack running at `http://rp-2607.localhost:18080` and a valid viewer Bearer token staged in `RP_LIVE_TOKEN` (never echoed or written to disk):

```bash
# 1. Capture all 51 real-browser PNG screenshots + manifests/evidence_manifest.json
(set -a; source /tmp/rp_ux_review_env; set +a; \
  /Users/nick/.volta/bin/node ux-review-handoff/scripts/capture_evidence.mjs)

# 2. Record the real-browser 1920x1080 H.264 walkthrough MP4 + keyframes
(set -a; source /tmp/rp_ux_review_env; set +a; \
  /Users/nick/.volta/bin/node ux-review-handoff/scripts/record_walkthrough.mjs)

# 3. Build the 16-page landscape UX review PDF from captured evidence + manifests
/Users/nick/.volta/bin/node ux-review-handoff/scripts/build_review_pdf.mjs
```
