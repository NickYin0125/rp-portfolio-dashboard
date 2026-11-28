# Direction D — Executive Portfolio Intelligence: Production Implementation Summary

## 1. Overview & Changed Files

Implemented the approved **Direction D — Executive Portfolio Intelligence** design system, layout, interaction flow, and all mandatory **Decision Integrity fixes (`DI-01`–`DI-06`)** directly in the existing production React 18 + TypeScript application under `prototype/`. No new UI or charting libraries were added, `bff/` was left untouched and verified green, and `/Users/nick/Documents/rp-portfolio-discovery/output/portfolio-direction-d.html` was not modified.

### Files Modified / Added

| File | Summary of Changes |
|---|---|
| `prototype/src/styles/tokens.css` | Reconciled light palette tokens with Direction D (`#f7f7f4` paper, `#172638` ink, `#315477`/`#304d70` slate accents, `#ecf1f6`/`#edf1f5` washes, `#405f84` counted bar, `#dbc296` overdue bar, `#943f39`/`#f7eae7` critical, `#755117`/`#f1e7d6` attention, hatched unavailable & incomplete patterns). Added harmonious dark theme (`[data-theme="dark"]` & `prefers-color-scheme: dark`) preserving slate-navy editorial contrast (`>= 4.5:1`). Preserved Geist Sans + regional CJK font stacks (`zh-CN`, `zh-HK`). |
| `prototype/src/styles/base.css` | Direction D restrained `#fbfbf9` topbar chrome, dark ink brand mark + bordered `ReportPortal ↗` host link, calm point-in-time running indicator (no live-radar ping), scope dropdown menu styling, tabular numerals, focus rings, and responsive container frame (`min(1280px, 100% - 64px)`). |
| `prototype/src/styles/overview.css` | Direction D Masthead, Global Portfolio Scope bar (`.scope`), Evidence-First Executive Summary (`.evidence`), Asymmetric Management Attention with Refined First Follow-up (`.attention-grid`, `.lead`, `.next`, `.queue-followup`), 6-column Portfolio Comparison table (`.comparison`, `.dtable`, `.child`, `.table-group`), ProjectPanel push/overlay/modal & progressive disclosure styles (`.cx`, `.panel-recommendation`, `.panel-stream`), and container/viewport responsive rules ensuring zero horizontal page overflow and strict first-fold budget compliance. |
| `prototype/src/styles/detail.css` | Harmonized Stream Detail with Direction D tokens, added `.is-overdue` / `.hist-tag--overdue` / `.runcard__rate--partial` / `.runcard__overdue-note` / `.pt-unlinked__stem` styling for `DI-03` and `DI-04`. |
| `prototype/src/components/overview.tsx` | Refactored `TopBar` to Direction D chrome while keeping all production controls (`Live`/`Demo` badge, honest `Captured` `<time>` with clock icon, Refresh, Language selector, `Full view ↗` when embedded, Theme toggle, Viewer avatar). Built reusable Direction D 6-column `StreamTableRow` (shared between expanded project `.child` rows and Streams view) and `PortfolioMatrix` with visible-subset group headers and full `DI-01`–`DI-06` semantics. |
| `prototype/src/components/portfolio.tsx` | Refactored `ExecutiveSummary` into the single bordered Evidence-First card (Reporting Confidence top band leading with `7 of 10`, segmented bar, clickable exclusion filter buttons, collapsible disclosure; bottom 3-column hairline metric strip with strict `DI-01`, `DI-02`, `DI-05`). Refactored `ManagementAttention` into asymmetric Direction D layout with **Refined First Follow-up** (5-layer scannable hierarchy), `Next in priority` with progressive disclosure, separate `Reporting follow-up` queue, and all edge topologies. Refactored `ProjectTable` into Direction D 6-column composite table with compact coverage pips, stream-state dot strip, clear `Expand N streams ▾` inline rows, and `Project details` panel trigger. |
| `prototype/src/components/ProjectPanel.tsx` | Refactored panel interior to Direction D Action & Evidence composition while preserving wide-screen push (`>=1400px`), overlay (`1100–1399px`), modal (`<1100px`) with focus trap, `Esc` close, `#cx-title` focus management, and focus restoration. Separated project-level status/coverage from primary stream signals and implemented collapsed `Other streams` `<details class="panel-stream">` summaries (`compactStreamRisk`) displaying risk/status at a glance without expanding. |
| `prototype/src/views/OverviewView.tsx` | Restructured page flow to Direction D: Masthead → Global Portfolio Scope bar (directly above Executive Summary, `/` search shortcut preserved) → Executive Summary → Management Attention → Portfolio Comparison (`TABLE ONLY` filter strip, `Projects`/`Streams` switch, Group/Sort selects) → `ProjectPanel`. Enforced strict separation of global scope filters vs table-only filters (`D6` / `DI-06`). |
| `prototype/src/views/StreamView.tsx` | Preserved HistoryChart, thresholds, chart-to-ledger interaction, Failure Triage, Launch Ledger, excluded-run toggle, and keyboard shortcuts while implementing `DI-03` (excluding interrupted/0-case runs from trend polyline + unlinked markers + partial pass rate withholding), `DI-04` (overdue historical header, muted non-green card, historical execution distinction), and `DI-05` (snapshot observation timestamp + Refresh guidance in Running banner and chart marker). |
| `prototype/src/components/primitives.tsx` | Added `clock` and `scope` icons, applied `DI-03` to `Sparkline` (excluding incomplete runs from sparkline polyline), and added scope-bar alignment & `Esc` focus restoration to `FilterMenu`. |
| `prototype/src/components/triage.tsx` | Added shared `isCompletedQualified` / `isIncompleteExecution` helpers and updated `evidenceFor` to explicitly label partial runs (`Open partial run #...` / `Partial run #...`, `DI-03`) and overdue historical runs (`Open last known run #...` / `Last known run #...`, `DI-04`) while preserving `D7` outage behavior. |
| `prototype/src/i18n/format.ts` | Aligned `formatAgeShort` hour/day cutoff (`< 48h` rendered in hours) with `formatDurationMinutes` and `formatAgo` so `38h` overdue badges stay consistent with `Why: Stale` (`38 h`). |
| `prototype/src/i18n/locales/{en,zh-CN,zh-TW}.json` | Added 133 structured ICU keys across all three locales with **100% key and placeholder parity**, preserving Hong Kong Traditional Chinese terms in `zh-TW` (`zh-HK`) and Simplified Chinese hygiene in `zh-CN`. |
| `prototype/src/components/decisionIntegrity.test.ts` | Added unit tests pinning `DI-03`, `DI-04`, and collapsed `Other streams` compact risk summaries across `en`, `zh-CN`, and `zh-TW`. |

---

## 2. Approved Business Rules Preserved

All deterministic calculation and aggregation modules (`prototype/src/domain/rules.ts`, `portfolio.ts`, `projects.ts`, `dto.ts`, `state/route.ts`) remain unchanged and pinned by existing unit tests:

- **D1**: `Unknown` health splits into **Unavailable** (source outage, historical snapshot) and **No result** (no qualified run).
- **D2**: Pass-rate inclusion requires (1) source responding, (2) qualified run exists, (3) on time within cadence + grace, and (4) complete (`PASSED`/`FAILED`, `total >= 1`); single-reason exclusion order reconciles `total = counted + Σexclusions`.
- **D3**: Freshness (`On time` / `Due` / `Overdue`) remains orthogonal to run completeness.
- **D4 / P6**: Deterministic investigation and project ordering (`Critical > Attention > Stale > Unavailable > NoResult > Healthy`, current before overdue, failed cases, decline, issue count, name).
- **D5 / P5**: Like-for-like portfolio and project changes include only counted streams with same-scope baselines (`changeConfidence === 'normal'`).
- **D6**: Global scope (`project`, `team`, `env`, `stream`, `freshness`, `q`) updates all sections; table-only filters (`pstatus`, `health`, `coverage`, `sig`) narrow only Portfolio Comparison.
- **D7**: Outages name the last known run and capture timestamp without presenting last-good numbers as current.
- **D8**: Pass rate remains `passed / executions.total` (skipped included, matching native ReportPortal UI).
- **P1a–P7a**: Three non-merged signals (Test quality, Execution reliability, Reporting confidence), project status roll-up (`attention` / `gaps` / `ontrack`), and deterministic team-named advisory actions without invented owners, deadlines, or workflow states.
- **05_DATA_CONTRACT_AND_LATEST_RULES.md**: All 15 acceptance scenarios (`rules.test.ts`), DTO contract (`dto.test.ts`), fail-closed Bearer auth (`api.test.ts`), and BFF security/authz (`bff/src/__tests__/*`) pass unmodified.

---

## 3. Mandatory Decision Integrity Fixes (`DI-01`–`DI-06`)

- **DI-01 (Unavailable / Outage Honesty)**:
  - Executive Summary shows `—` + `Unknown — source unavailable` when `withLatestRun === 0` and any stream is unavailable (never `0 of 0` or `No execution problems`), and appends `{n} source unavailable (unknown)` when mixed with reachable streams.
  - Project/Stream comparison tables and `ProjectPanel` display `No current result` (with subordinate dated `Last known X%`) for Test quality and `Unknown` for Execution reliability — never `No problems`.
- **DI-02 (Empty Scope & Zero-Denominator Guard)**:
  - When `scopeStreams.length === 0` (filtered empty scope), Executive Summary renders `—` + `No streams in scope` for Execution reliability and `—` + `No projects in scope` for Project health (never `0 of 0` or healthy messaging). Management Attention displays an empty-scope notice with a direct `Clear scope filters` action.
- **DI-03 (Interrupted / Incomplete Runs Excluded from Trend & Rates)**:
  - In `StreamView` `HistorySection` and `primitives.tsx` `Sparkline`, `INTERRUPTED`/`STOPPED`/`CANCELLED` and `total === 0` runs are excluded from the completed pass-rate trend polyline and plotted as visually isolated unlinked markers with dashed stems, clear legend (`Interrupted / incomplete (unlinked)`), and explicit tooltip wording.
  - Comparison tables, `ProjectPanel`, and `StreamView` Comparison/Ledger withhold numeric pass rates and trend deltas (`—` / `Partial`), show partial counts (`Partial: 8/20 cases`), and link to `Partial run #{id} ↗`.
- **DI-04 (Overdue / Stale Historical Distinction)**:
  - Overdue streams lead with an explicit `Overdue` badge/label, display muted non-green `Last known 100.0%` rates, mark execution as `Not current` / `Last known: no problems (overdue)` (never implying confirmed current execution), withhold current trend deltas, and name evidence links `Last known run #{id} ↗`.
  - `StreamView` labels the latest card `Last known qualified run — overdue` with an `Overdue · 38h` badge, muted card styling, and explicit non-current note.
- **DI-05 (Honest Point-in-Time Snapshot Semantics)**:
  - TopBar uses a calm clock icon + `Captured 26 Nov · 21:05` (no pulsing live-polling dot).
  - Running runs are labeled `running at snapshot` (`1 running at snapshot` in Executive Summary & Projects table; `Running at snapshot (12/~20)` in Streams view; `Observed at snapshot 21:05 · ... · Click Refresh to re-check.` in Stream Detail banner; static ring indicator without frantic ping animation).
- **DI-06 (Global Scope vs Table-Only Isolation)**:
  - Global scope bar sits directly above Executive Summary and controls Summary, Attention, and Comparison.
  - Portfolio Comparison filters are explicitly labelled `TABLE ONLY`. Items in Management Attention hidden by active table-only filters display an `Outside table filters` indicator. Streams view group headers explicitly state `{group} · {n} visible streams`.

---

## 4. Intentional Refinements / Divergences from `portfolio-direction-d.html`

Per Section 6 & 7 precedence (explicit acceptance requirements > standalone HTML mockup):

1. **Full Production TopBar Controls**: Preserved `Live`/`Demo` source badge, manual Refresh (`?refresh=1`), 3-language selector (`en` / `zh-CN` / `zh-TW`), `Full view ↗` link (when embedded via `?embed=rp` or iframe), Light/Dark theme toggle, and Viewer avatar alongside Direction D's dark ink mark, `Portfolio`, bordered `ReportPortal ↗` host link, and `Captured` timestamp.
2. **Refined First Follow-up (5-Layer Hierarchy)**: Replaced the single long generated action sentence in `.lead` from the HTML prototype with 5 scannable layers: (1) Priority eyebrow + dynamic Severity badge (`Critical`/`Attention`/`Stale`/`Unavailable`/`No result`) + Signal category badge, (2) Project + Team, (3) crisp short action headline + subtle supporting P7a advisory line, (4) Stream + `ENV` badge + quantitative impact + `Outside table filters` indicator, and (5) Primary `Project details` CTA + named RP link + secondary issue count.
3. **Informative Collapsed `Other streams` Summaries in `ProjectPanel`**: Enhanced `<details class="panel-stream"><summary>` beyond bare stream names so collapsed rows immediately communicate essential risk/status (`Attention · 2/25 failed · −4.0 pp`, `Overdue 38h · Last known 100.0%`, `Interrupted · Partial 8/20`, `Healthy · 100.0% · Running at snapshot`, `No qualified run`, `Unavailable · HTTP 503`).
4. **Restrained Micro-Visualizations in Comparison Tables**: Retained compact coverage pip bars and stream-state dot strips in the Projects table and `DI-03`-compliant sparklines in Streams view for scannability without breaking Direction D's clean 6-column layout.
5. **Decision Integrity Upgrades Across All Views**: Applied `DI-01`–`DI-06` uniformly across Homepage, Comparison Tables, ProjectPanel, and Stream Detail (including `HistoryChart` unlinked incomplete runs, overdue historical framing, zero-denominator guards, and snapshot-honest running copy).
6. **Full Dark Theme & 3-Locale Internationalization**: Added a harmonious slate-navy dark theme and complete `en` / `zh-CN` / `zh-TW` (`zh-HK`) localization with 100% key parity.

---

## 5. Developer Verification Outputs

### Unit Tests, Typecheck & Production Build (`prototype/` & `bff/`)

```text
$ /Users/nick/.volta/bin/npm --prefix /Users/nick/Documents/rp-portfolio-discovery/prototype test -- --reporter=basic
 ✓ src/data/rpEntry.test.ts (6 tests)
 ✓ src/domain/rules.test.ts (15 tests)
 ✓ src/state/route.test.ts (4 tests)
 ✓ src/data/api.test.ts (6 tests)
 ✓ src/domain/portfolio.test.ts (9 tests)
 ✓ src/domain/dto.test.ts (2 tests)
 ✓ src/i18n/i18n.test.ts (16 tests)
 ✓ src/components/decisionIntegrity.test.ts (5 tests)
 ✓ src/domain/projects.test.ts (31 tests)
 Test Files  9 passed (9)
      Tests  94 passed (94)

$ /Users/nick/.volta/bin/npm --prefix /Users/nick/Documents/rp-portfolio-discovery/prototype run typecheck
tsc --noEmit  (exit 0, 0 errors)

$ /Users/nick/.volta/bin/npm --prefix /Users/nick/Documents/rp-portfolio-discovery/prototype run build
dist/index.html                 0.85 kB │ gzip:   0.47 kB
dist/assets/index-By3TSXtr.css 60.47 kB │ gzip:  12.71 kB
dist/assets/index-B1q62tOr.js 446.68 kB │ gzip: 136.62 kB
✓ built in 1.11s

$ /Users/nick/.volta/bin/npm --prefix /Users/nick/Documents/rp-portfolio-discovery/bff test -- --reporter=basic
 ✓ src/__tests__/server.test.ts (4 tests)
 ✓ src/__tests__/authz.test.ts (4 tests)
 ✓ src/__tests__/adapter.test.ts (5 tests)
 Test Files  3 passed (3)
      Tests  13 passed (13)

$ /Users/nick/.volta/bin/npm --prefix /Users/nick/Documents/rp-portfolio-discovery/bff run build
dist/index.mjs  306.7kb  ⚡ Done in 18ms

$ docker build -f deploy/Dockerfile -t rp-portfolio:0.3.0-rc1 .
[+] Building 7.6s (24/24) FINISHED
 => naming to docker.io/library/rp-portfolio:0.3.0-rc1
```

### Headless Chrome Smoke Verification (`prototype/dist` against `docs/evidence/bff-overview-executive.json` & Demo mode)

Verified in real headless Google Chrome (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`) with **0 console errors and 0 page exceptions (`TOTAL_ERRORS: 0`)**:

| Viewport / Scenario | `scrollWidth` vs `innerWidth` | `overflowX` | Executive Summary Bottom | First Follow-up Bottom (Primary CTA Bottom) | Above-Fold Check |
|---|---|---|---|---|---|
| `1224×800` Light (`en`) | `1224 / 1224` | `false` | `424px` | `682px` (`668px`) | PASS (`< 800px`) |
| `1384×900` Light (`en`) | `1384 / 1384` | `false` | `425px` | `684px` (`670px`) | PASS (`< 900px`) |
| `1864×1080` Light (`en`) | `1864 / 1864` | `false` | `425px` | `684px` (`670px`) | PASS (`< 1080px`) |
| `1864×1080` Push Panel (`?panel=risk`) | `1864 / 1864` | `false` | `425px` | `684px` (`670px`), `panelLeft: 1389px` | PASS |
| `968×768` Light (`en`) | `968 / 968` | `false` | `440px` | `739px` (`701px`) | PASS (`< 768px`) |
| `1384×900` Dark (`en`) | `1384 / 1384` | `false` | `425px` | `684px` (`670px`) | PASS |
| `1384×900` Light (`zh-CN`) | `1384 / 1384` | `false` | `425px` | `684px` (`670px`) | PASS |
| `1384×900` Light (`zh-TW` / `zh-HK`) | `1384 / 1384` | `false` | `425px` | `684px` (`670px`) | PASS |
| `1384×900` Streams view (`?view=streams`) | `1384 / 1384` | `false` | — | — | PASS |
| Stream Detail `DI-03` (`clearing-eod-batch-preprod`) | `1384 / 1384` | `false` | — | Unlinked interrupted marker, `Partial`, `No trend` | PASS |
| Stream Detail `DI-04` (`margin-calc-smoke-staging`) | `1384 / 1384` | `false` | — | `Last known qualified run — overdue`, `Overdue · 38h`, `No trend` | PASS |
| Stream Detail `DI-05` (`fix-gateway-conformance-uat`) | `1384 / 1384` | `false` | — | `Observed at snapshot 21:05`, non-overlapping `running at snapshot` marker | PASS |
| Demo `DI-01` (`?project=pricing-service`, HTTP 503) | `1384 / 1384` | `false` | — | `Execution reliability: — Unknown — source unavailable` | PASS |
| Demo `DI-02` (`?q=zzznomatch`, empty scope) | `1384 / 1384` | `false` | — | `Execution reliability: — No streams in scope`; `Project health: — No projects in scope` | PASS |

---

## 6. Phase 4 Defect Resolution (`Candidate 0.3.0-rc2`)

Following independent Phase 3 testing by Agent B (`FAIL`: 2 `P1` Decision Integrity defects `F-01`, `F-02`; 2 `P2` items `F-03`, `F-04`) and Agent C (`PASS WITH MINOR DEVIATIONS`: 4 `P2` polish items `UI-01`–`UI-04`), Agent A implemented targeted fixes for `0.3.0-rc2` (verified cleanly before hitting a transient API quota limit; final Docker build, `kind-rp2607` deployment, and this summary addendum were completed by the Lead Agent without modifying production source):

| Finding | Severity | Files Updated | Resolution |
|---|---|---|---|
| **`F-01`** (`DI-01` / `T04`) | `P1` (Blocking) | `prototype/src/data/api.ts`, `prototype/src/App.tsx`, `prototype/src/data/api.test.ts` | Added `shouldClearSnapshotOnError(e)` so HTTP `403` responses fail closed identically to HTTP `401` by immediately calling `setSnapshot(null)` on load and retry, ensuring zero previously authorized projects/KPIs remain rendered beneath the error banner. |
| **`F-02`** (`DI-04`) | `P1` (Blocking) | `prototype/src/domain/projects.ts`, `prototype/src/components/portfolio.tsx`, `prototype/src/i18n/locales/{en,zh-CN,zh-TW}.json`, `prototype/src/components/decisionIntegrity.test.ts` | Preserved `withLatestRun` in `SignalCounts` while adding `currentWithLatestRun` and `staleWithLatestRun`. When scoped exclusively to overdue stream(s) (`currentWithLatestRun === 0 && staleWithLatestRun > 0`), `ExecutiveSummary` Execution Reliability now renders `— Not current` with `Last known: no problems (overdue)` (or historical overdue problem counts) instead of `"0 of 1 latest runs had a problem · No execution problems reported"`, matching `ProjectTable`, `StreamTableRow`, and `ProjectPanel` while preserving exact `T01` (`1 of 9`) math on mixed scopes. |
| **`F-03`** (`DI-06` / `T03`) | `P2` | `prototype/src/views/OverviewView.tsx`, `prototype/src/components/overview.tsx` | Guarded `PortfolioMatrix` `"Clear table filters"` button on `hasTableFilters` (matching `ProjectTable`) and wired `onClearScope` so an empty global-scope Streams view renders an actionable `"Clear scope filters"` CTA instead of a dead no-op button. |
| **`F-04`** (`T05` Tooling) | `P2` | `bff/scripts/verify-browser-offline.mjs`, `bff/scripts/verify-browser-live.mjs`, `bff/scripts/verify-entry-live.mjs` | Migrated legacy BFF browser smoke selectors from pre-Direction-D `.exec` classes to Direction D `.evidence` / `.coverage` / `.metric` selectors (`node bff/scripts/verify-browser-offline.mjs` exits `0` with `0` console/page errors). |
| **`UI-01`** (`V04`) | `P2` | `prototype/src/components/portfolio.tsx` | Removed redundant `.lead-advisory` repeated sentence beneath `.lead-action` in `ManagementAttention` First Follow-up (preserving `project.action` untouched in domain logic), eliminating duplicate text and orphan `"SIT"` wrap at `968×768`. |
| **`UI-02`** (`V03`) | `P2` | `prototype/src/styles/overview.css`, `prototype/src/components/portfolio.tsx` | Prevented `pp` delta unit line-break orphaning (`−20.0 pp`) at `968×768` via `white-space: nowrap` styling without breaking ASCII-space unit test expectations. |
| **`UI-04`** (`V06` / `DI-05`) | `P2` | `prototype/src/i18n/locales/{zh-CN,zh-TW}.json` | Refined CJK TopBar `Live` source badge wording from `实时`/`實時` ("real-time") to `线上`/`線上` to reinforce point-in-time snapshot semantics (`DI-05`). |

*Intentional non-change*: `UI-03` (2–5px tighter display heading scale vs. HTML mockup) was retained per Agent C's approval because it secures 100% first-fold visibility of Management Attention and primary CTA across all four viewports including `968×768`.

### Candidate `0.3.0-rc2` Build & Verification Fingerprint

- `CANDIDATE_ID`: `0.3.0-rc2` (Helm Revision `5`, namespace `rp-portfolio`, pod `rp-portfolio-68cc948bbb-6tbvp`, `1/1 Running`)
- `GIT_BASE`: `32f3508`
- `DIFF_SHA` (`prototype/src bff/src deploy config`): `b6948a84ad6f999a2af15ff732cac05df86e46dbeb02264e650519ed4e72d111`
- `DIST_SHA` (`index.html` + `index-ChPClUSs.js` + `index-LFKUBhkh.css`): `b9f9e8424393b3235fbae8b7495a081ba875397c6d908d5d1c4589d41899b8f2`
- `DOCKER_IMAGE_ID`: `bf4c095d84b7` (`sha256:bf4c095d84b75af950de5bc3894589585adf62e330dc535bee360453a0d90cab`)
- Automated checks: Python rules `15/15 PASS`; `prototype` Vitest `10 files / 122/122 PASS` (including unmodified independent `directionD.acceptance.test.ts`); `prototype` `tsc --noEmit` & `vite build` clean; `bff` Vitest `3 files / 13/13 PASS` & `tsc --noEmit` clean; `node bff/scripts/verify-browser-offline.mjs` PASS (`0` errors); `docker build` `24/24 FINISHED`.

