# Direction D — Independent Test Acceptance Report (`0.3.0-rc1` → `0.3.0-rc2`)

- **Reviewer**: Agent B (Independent Test Agent / SDET)
- **Date**: 2026-11-27
- **Pre-Implementation Test Plan**: `/tmp/direction-d-test-plan.md` (derived strictly from `05_DATA_CONTRACT_AND_LATEST_RULES.md`, `prototype/docs/PRODUCT_DECISIONS.md`, and immutable acceptance criteria `T01–T06`, `DI-01..DI-06`)
- **Candidate History**:
  - **Phase 3 (`0.3.0-rc1`)**: **`FAIL`** — Blocked by 2 `P1` Decision Integrity findings (`F-01`, `F-02`) and 2 `P2` findings (`F-03`, `F-04`).
  - **Phase 4 (`0.3.0-rc2`)**: **`PASS`** — All 4 findings (`F-01`–`F-04`) verified resolved with zero open `P0`/`P1`/`P2` defects across Python reference rules (`15/15`), Prototype Vitest (`122/122`), BFF Vitest (`13/13`), BFF offline browser E2E (`PASS`), local Chrome CDP acceptance (`38/38`), and live `rp-2607` Gate C + REMOTE iframe integration (`12/12`).

---

## 1. Candidate Build Identifiers Independently Verified

### Current Approved Candidate (`0.3.0-rc2` — Phase 4)

| Artifact | Declared Identifier | Independently Verified Value | Match |
|---|---|---|---|
| Candidate Version | `0.3.0-rc2` | `rp-portfolio:0.3.0-rc2` | Yes |
| Git Base Commit | `32f3508` | `32f3508` | Yes |
| Production `git diff` SHA-256 (`prototype/src bff/src deploy config`) | `b6948a84ad6f999a2af15ff732cac05df86e46dbeb02264e650519ed4e72d111` | `b6948a84ad6f999a2af15ff732cac05df86e46dbeb02264e650519ed4e72d111` | Yes |
| Built `prototype/dist` Bundle SHA-256 (`index.html` + `index-*.js` + `index-*.css`) | `b9f9e8424393b3235fbae8b7495a081ba875397c6d908d5d1c4589d41899b8f2` | `b9f9e8424393b3235fbae8b7495a081ba875397c6d908d5d1c4589d41899b8f2` (`index-ChPClUSs.js`, `index-LFKUBhkh.css`) | Yes |
| Docker Image ID | `bf4c095d84b7` | `sha256:bf4c095d84b75af950de5bc3894589585adf62e330dc535bee360453a0d90cab` | Yes |
| Live Cluster Deployment (`~/.kube/rp2607.config`) | Helm Rev 5, ns `rp-portfolio`, pod `rp-portfolio-68cc948bbb-6tbvp` | `rp-portfolio` rev `5`, pod `rp-portfolio-68cc948bbb-6tbvp` (`Running`), live `/portfolio/` serves `index-ChPClUSs.js` + `index-LFKUBhkh.css` | Yes |

### Prior Rejected Candidate (`0.3.0-rc1` — Phase 3 Audit Trail)

| Artifact | Verified Value | Phase 3 Outcome |
|---|---|---|
| Candidate Version / Git Base | `0.3.0-rc1` / `32f3508` | **`FAIL`** (`F-01`, `F-02` P1; `F-03`, `F-04` P2) |
| Production `git diff` SHA-256 | `f1bd8789e15f38d9624c0d34afab4d173c7801e49bda4b7bcdcdf5824d555647` | Superseded by `0.3.0-rc2` |
| Built `prototype/dist` Bundle SHA-256 | `61296df17a10f7ed5a2dbbb542fff2efe52b16bd773175bc2c029ab1166ea51a` | Superseded by `0.3.0-rc2` |
| Docker Image ID / Helm Revision | `944b8313c219` / Helm Rev 4 (`rp-portfolio-58d98dff-qsr2n`) | Superseded by Helm Rev 5 |

*Boundary attestation*: Agent B created/modified ONLY the test-only file `prototype/src/__tests__/directionD.acceptance.test.ts` (pure browser-safe TypeScript), temporary verification harnesses in `/tmp/`, and this report. Zero production files were touched in Phase 3 or Phase 4 (verified by identical post-test `DIFF_SHA`).

---

## 2. Coverage Summary (`0.3.0-rc2` — `T01`–`T06` & `DI-01`–`DI-06`)

| Area | Phase 3 (`rc1`) | Phase 4 (`rc2`) | Independent Verification Evidence (`0.3.0-rc2`) |
|---|---|---|---|
| **T01 — Business Contract Preservation** | PASS | **PASS** | `15/15` Python fixtures; exact `10 → 9 → 8 → 7` coverage, `143/160 = 89.4%`, `−5.6 pp`, execution `1 of 9`, project partition `3/0/0`, priority `#1 risk → #2 trading → #3 clearing`, `D8` skipped denominator, `D5` scope tolerance, and `5/5` exact live `rp-2607` native launch count parity. |
| **T02 / DI-01 — Unknown is not healthy** | FAIL (`F-01`) | **PASS** | HTTP 503 outage renders `Unknown — source unavailable`, `No current result`, `Unknown` execution, dated last-known run (`#4114`). HTTP `401` AND HTTP `403` after valid load both clear protected snapshot immediately (`staleEvidenceStillRendered: false`, `staleTableRowsStillRendered: 0`, zero demo fallback). |
| **T02 / DI-02 — Empty scope is not healthy** | PASS | **PASS** | Empty authorized scope (`#empty-scope-title`) and empty filtered scope (`No streams in scope` / `No projects in scope`) remain distinct; never shows `0 of 0` healthy or `"No execution problems reported"`. |
| **T02 / DI-03 — Interrupted / incomplete runs** | PASS | **PASS** | `#4099` leads with `Incomplete run` / `Partial: 8/20 cases`, withholds numeric pass rate & delta (`—` / `No trend`), isolates interrupted marker from SVG trend polyline (`Sparkline` + `HistorySection`: 4 completed linked points, 1 unlinked interrupted marker), and preserves exact `#clearing/launches/all/4099` link. |
| **T02 / DI-04 — Historical green is not current green** | FAIL (`F-02`) | **PASS** | Overdue-only scope (`Team = Market Risk` + `Environment = Staging`, 38h overdue `#4132`) now renders **`— Not current`** / **`Last known: no problems (overdue)`** in Executive Summary Execution Reliability, matching ProjectTable, StreamTableRow, and ProjectPanel, with non-green computed colors (`rgb(76, 98, 123)` / `rgb(83, 100, 118)`) and `Last known 100.0%`. |
| **T02 / DI-05 — Snapshot time is not real-time monitoring** | PASS | **PASS** | `<time dateTime="2026-11-26T13:05:18.069Z">` verbatim; running `#4147` labelled `"1 running at snapshot"`, `"Running at snapshot (12/~20)"`, `"12 of ~20 cases (60%, estimated from the last run)"`, `"Click Refresh to re-check."`; `0` unrequested background polling fetches over idle window. |
| **T02 / DI-06 — Filter scope integrity** | PASS w/ `F-03` | **PASS** | Global scope updates Summary + Management Attention + Comparison Table; table-only filters (`pstatus`, `health`, `coverage`, `sig`) narrow ONLY the table and mark hidden attention items `Outside table filters`. Empty global scope in BOTH Projects and Streams views now offers a working `"Clear scope filters"` button instead of a dead `"Clear table filters"` button. |
| **T03 — Filter & Navigation** | PASS w/ `F-03` | **PASS** | Global dropdowns, `/` search shortcut, cross-filters, Projects ↔ Streams switch, inline `Expand 3 streams` (distinct from `Project details`), `ProjectPanel` push/modal + collapsed `Other streams` risk summaries + `Esc` focus restoration to triggering button, Stream Detail, Back/Forward, shareable URL reload, and exact RP launch URLs all verified in real Chrome. |
| **T04 — Security & Live Integration (Gate C)** | PASS (live) / `F-01` | **PASS** | Live `rp-2607` (`0.3.0-rc2` Helm Rev 5): `302` `/portfolio → /portfolio/`, `X-Frame-Options: SAMEORIGIN` + CSP `frame-ancestors 'self'` on HTML, `401` + `Cache-Control: private, no-store` + `X-Frame-Options: DENY` on API, `405` on `POST`, non-admin `nick` (`userRole: USER`) sees ONLY `clearing/risk/trading`, signed-out `/portfolio/` has zero demo fallback, and live embedded RP 5.15.6 REMOTE plugin (`/ui/#clearing/plugin/portfolio`) renders Direction D inside same-origin iframe (`1384×900`) with `Full view` link and `0` console/page errors. |
| **T05 — Compatibility & Regression** | PASS w/ `F-04` | **PASS** | `en`, `zh-CN` (`lang="zh-CN"`), `zh-TW`/`zh-HK` (`lang="zh-HK"`): `693/693` keys (`0` missing, `0` extra, `0` raw key leaks); light & dark themes verified; keyboard navigation verified; viewports `1440×900`, `1024×768`, `768×1024`, `390×844` have `0` horizontal overflow; `node bff/scripts/verify-browser-offline.mjs` exits `0` cleanly (`0` stale `.exec` selectors across `bff/scripts/*.mjs`). |
| **T06 — Scalability & Topologies** | PASS | **PASS** | All 7 topologies verified: 1-project, 3-project, 8-project mixed demo, 20/25/50-project scale portfolios (exact math reconciliation, progressive `Next in priority` + `Show N more projects` / `Show fewer projects`, zero overflow), all-healthy, reporting-follow-up-only, and empty scope. |

---

## 3. Finding Resolution Table (`0.3.0-rc1` → `0.3.0-rc2`)

| ID | Severity | Requirement | Phase 3 (`0.3.0-rc1`) Status | Phase 4 (`0.3.0-rc2`) Verification Evidence | Resolution |
|---|---|---|---|---|---|
| **F-01** | `P1` | `DI-01` / `T04` (HTTP 403 clears protected UI) | **OPEN (FAIL)**: HTTP 403 left prior 3-project snapshot visible (`staleEvidenceStillRendered: true`, `staleTableRowsStillRendered: 3`). | **Chrome CDP `DI-01-03` PASS**: HTTP `403` after valid load clears all protected UI immediately (`staleEvidenceStillRendered: false`, `staleTableRowsStillRendered: 0`). Regression pinned in `directionD.acceptance.test.ts` + `api.test.ts`. | **CLOSED / VERIFIED** |
| **F-02** | `P1` | `DI-04` (Overdue-only execution status in Executive Summary) | **OPEN (FAIL)**: Executive Summary showed `"0 of 1 latest runs had a problem · No execution problems reported"` on overdue-only scope, contradicting table `"Not current · Last known: no problems (overdue)"`. | **Chrome CDP `DI-04-02` PASS**: Executive Summary Execution Reliability renders **`— Not current`** / **`Last known: no problems (overdue)`**, matching ProjectTable/StreamTableRow/ProjectPanel. Regression pinned in `directionD.acceptance.test.ts`. | **CLOSED / VERIFIED** |
| **F-03** | `P2` | `DI-06` / `T03` (Empty global scope in Streams view) | **OPEN (FAIL)**: `PortfolioMatrix` unconditionally rendered a dead no-op `"Clear table filters"` button when global scope returned 0 streams. | **Chrome CDP `DI-06-03` PASS**: Both Projects & Streams empty global scope render working **`"Clear scope filters"`** button (clicking restores all 10 streams). Regression pinned in `directionD.acceptance.test.ts`. | **CLOSED / VERIFIED** |
| **F-04** | `P2` | `T05` (Legacy BFF browser scripts) | **OPEN (FAIL)**: `node bff/scripts/verify-browser-offline.mjs` failed on line 260 due to pre-Direction-D `.exec` selectors. | **`node bff/scripts/verify-browser-offline.mjs` PASS** (exit `0`, `consoleErrors: []`, `pageErrors: []`, all 9 scenarios verified); `grep` confirms `0` stale `.exec` selectors across `bff/scripts/*.mjs`. | **CLOSED / VERIFIED** |

---

## 4. Exact Commands Executed & Results

### Phase 4 Retest (`0.3.0-rc2`)

| # | Command | Result | Exact Output Summary |
|---|---|---|---|
| 1 | `python3 -I tools/latest_rules.py fixtures/acceptance_fixtures.json` | **PASS** | `15/15 PASS` (`P01–P12`, `R1–R3`) |
| 2 | `/Users/nick/.volta/bin/npm --prefix prototype test -- --reporter=basic && /Users/nick/.volta/bin/npm --prefix prototype run typecheck` | **PASS** | `10 test files passed`, **`122/122 tests passed`** (incl. 22 independent tests in `prototype/src/__tests__/directionD.acceptance.test.ts` with `F-01`/`F-02`/`F-03` regressions); `tsc --noEmit` 0 errors |
| 3 | `/Users/nick/.volta/bin/npm --prefix bff test && /Users/nick/.volta/bin/npm --prefix bff run typecheck` | **PASS** | `3 test files passed`, **`13/13 tests passed`** (`adapter`, `authz`, `server`); `tsc --noEmit` 0 errors |
| 4 | `/Users/nick/.volta/bin/node bff/scripts/verify-browser-offline.mjs` | **PASS** | Exit `0`; verified `signedOut`, `emptyScope`, `emptyStream` (`0 of 1`), `loadedOverview` (`80.0%`, `−10.0 pp`, `1 of 1`), `livePanel`, `liveDetail`, `zhHkLive` (`lang="zh-HK"`), `outagePanel` (`Unknown`), `after401`; `consoleErrors: []`, `pageErrors: []` |
| 5 | `/Users/nick/.volta/bin/node /tmp/verify_direction_d_local.mjs` | **PASS** | **`38 passed, 0 failed`** (total 38); `0` page exceptions, `0` console errors; `DI-01-03`, `DI-04-02`, `DI-06-03` all PASS |
| 6 | `set -a && source /tmp/rp_dir_d_env && set +a && /Users/nick/.volta/bin/node /tmp/verify_direction_d_live_rp2607.mjs` | **PASS** | **`12 passed, 0 failed`** (total 12); `5/5` exact live RP `/api/v1/{project}/launch/{id}` count parity; live `/ui/#clearing/plugin/portfolio` same-origin iframe (`1384×900`, `Full view` link) verified; `0` console/page errors |

### Phase 3 Baseline Audit Trail (`0.3.0-rc1`)

| # | Command | Result | Summary |
|---|---|---|---|
| 1 | `python3 -I tools/latest_rules.py fixtures/acceptance_fixtures.json` | PASS | `15/15 PASS` |
| 2 | `/Users/nick/.volta/bin/npm --prefix prototype test && run typecheck && run build` | PASS | `10 files, 116/116 PASS` |
| 3 | `/Users/nick/.volta/bin/npm --prefix bff test && run typecheck` | PASS | `3 files, 13/13 PASS` |
| 4 | `node bff/scripts/verify-browser-offline.mjs` | FAIL (`F-04`) | Timed out at line 260 on removed `.exec` selector |
| 5 | `/Users/nick/.volta/bin/node /tmp/verify_direction_d_local.mjs` | FAIL (`F-01`, `F-02`, `F-03`) | `35/38 PASS, 3 FAIL` (`DI-01-03`, `DI-04-02`, `DI-06-03`) |
| 6 | `set -a && source /tmp/rp_dir_d_env && set +a && /Users/nick/.volta/bin/node /tmp/verify_direction_d_live_rp2607.mjs` | PASS | `12/12 PASS` |

---

## 5. Unverified / Explicitly Scoped Scenarios

- **Live runtime permission revocation mutation on `rp-2607`**: **`NOT VERIFIED` live** (intentional non-destructive boundary to avoid mutating shared user assignments on `rp-2607`). Covered deterministically by BFF unit suite `bff/src/__tests__/authz.test.ts` (`revocation or upstream 403 immediately drops cached rows and never falls back to stale counts`), live non-admin viewer `nick` assignment isolation (`T04-LIVE-06`, `T04-LIVE-07`), and Chrome CDP HTTP `401` + HTTP `403` client snapshot-clearing verification (`DI-01-02`, `DI-01-03`).
- **Live wall-clock `7/10` / `89.4%` on `rp-2607`**: On live `rp-2607` (2026-11-27 22:13 +08:00), launches seeded on 2026-11-26 naturally aged past `24h + 2h` (`Stale`) and `#4147` reached RP's 24h `interruptJobTime` (`INTERRUPTED`, `12/13`), yielding `3 of 10` counted live. Exact deterministic `7/10 · 89.4% · −5.6 pp` acceptance assertions were independently verified against verbatim `docs/evidence/bff-overview-executive.json` in Chrome CDP (`T01-01..T01-06`), and live BFF counts matched ReportPortal's native `/api/v1/{project}/launch/{id}` API `5/5` (`T01-LIVE-PARITY`).

---

## 6. Independent Final Verdict (`0.3.0-rc2`)

**Verdict: `PASS`**

Candidate **`0.3.0-rc2`** (`DIFF_SHA` `b6948a84…`, `DIST_SHA` `b9f9e842…`, Docker `bf4c095d84b7`, Helm Revision 5 on `rp2607`) satisfies all immutable acceptance criteria (`T01–T06`, `DI-01..DI-06`) with zero open `P0`, `P1`, or `P2` findings.
