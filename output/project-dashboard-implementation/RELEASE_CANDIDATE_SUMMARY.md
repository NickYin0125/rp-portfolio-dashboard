# Quality Intelligence Suite V1 — Final Frozen Release Candidate Summary

**Frozen Release Candidate:** `rp-portfolio:0.4.3` (Helm Release `rp-portfolio` **Revision 9**, ReportPortal `5.15.6` REMOTE Plugin `portfolio-overview` v`0.4.0`)  
**Prior Baseline Preserved:** `rp-portfolio:0.4.2` (Helm Revision `8`, original V1 Gate 2 PASS baseline) · `rp-portfolio:0.3.0-rc2` (Helm Revision `5`, Portfolio-only baseline)  
**Date:** 2026-11-28  
**Base Git Commit:** `32f3508a0bee6e6862c17156ce6be905ec173d5b` *(with uncommitted V1 implementation, stabilization fixes, dataset refresh seeder, independent regression suites, Helm/plugin manifest updates, and acceptance evidence in `/Users/nick/Documents/rp-portfolio-discovery`)*  
**Release Freeze Verdict:** **FROZEN & READY FOR RELEASE (`0 P0`, `0 P1`, Agent B Functional Gate `PASS`, Agent C UI/UX Gate `PASS` at `98.0 / 100`)**

---

## 1. Executive Summary of V1 Scope & Final Stabilization (`0.4.2` → `0.4.3`)

Quality Intelligence Suite V1 delivers both **Executive Portfolio Overview** and **Project Quality Intelligence** inside a single, read-only ReportPortal Option B service (`bff/` + `prototype/` + `deploy/`) registered through one REMOTE plugin manifest (`portfolio` at `menuOrder: 0`, `project-quality` at `menuOrder: 5`).

### 1.1 Architectural Restraint (Preserved Through Release Freeze)
- **Single Service / Zero Infrastructure Bloat:** No Redis, no external analytics DB, no Kafka/CDC, no WebSockets, no virtual-scrolling/table frameworks, no new charting libraries, no ReportPortal core frontend patching, and no background scheduler/ingestion service.
- **Strict Read-Only & Fail-Closed Security:** Revalidates viewer membership via `GET /api/users` on every request (`ADMIN_SEE_ALL_PROJECTS=false` fail-closed `403`), enforces `Cache-Control: private, no-store`, propagates client disconnect `AbortSignal`, evicts cached project data on `403`, never caches incomplete pagination, and respects ReportPortal `5.15.6`'s plugin iframe sandbox (`allow-same-origin allow-scripts allow-popups`).
- **Shared Portfolio Governance Semantics (`PD-DI-34`):** Reuses `prototype/src/domain/rules.ts` (`evaluateStream`, `exclusionReason`, `compareCandidateRecency`, `passRate`) and `bff/src/normalizer.ts` so governed streams in `clearing`, `risk`, and `trading` reconcile identically across Portfolio Overview and Project Quality Intelligence.

### 1.2 Stabilization Cycle Summary (`rp-portfolio:0.4.3`, Helm Rev 9)
Building cleanly on the accepted `0.4.2` Release Candidate (`95.5/100` UI/UX, `0 P0/P1`), the Final Stabilization cycle executed four focused tracks:

| Track | Scope & Root Cause Resolved | Live & Automated Verification (`0.4.3`) |
|---|---|---|
| **Phase 1 — Demo Dataset Refresh** | Extended `seeder/seed_executive_demo.rb` with idempotent relative-time `--mode=refresh` (`--prev-offset-minutes=60 --latest-offset-minutes=15`, `pf.seed_run:{marker}` check) and enriched item attributes (`component`, `layer`, `priority`), native retries, and duration shifts across `clearing`, `risk`, `trading` — with **zero deletions** and **zero governance rule changes** (`values.executive.yaml` untouched). | Live `/portfolio/api/overview?refresh=1` shows **`7 of 10` applicable streams counted** (`95.6%`, `+1.3 pp`): `clearing` `3/3` On track (`ncd-settlement-uat` intentionally kept metadata-poor `Suite Path`), `risk` `2/3` (`var-engine` Critical `84.0%`, `−12.0 pp`, `1` retry-recovered + `1` retry-exhausted) + `1` Overdue (`margin-calc-smoke-staging`), `trading` `2/4` + `1` Interrupted (`fix-gateway`) + `1` No qualified run (`dropcopy-recon`). `nick_personal` (`eng-val-20261128-v1`, 14 launches, 6,350 leaves) and `superadmin_personal` (`4,066` launches) verified 100% untouched; re-running refresh skips `16/16` launches idempotently. |
| **`ST-01` — Timeline Scope Integrity & Launch-Heavy Projects** | Fixed `OverviewWorkspace` building `timelineSlots` from full `qualifiedCohortAsc` (`400` runs) instead of active window (`windowQualifiedAsc`, `2` runs); surfaced bounded retrieval (`scanIncomplete`, `totalAvailableLaunches`: `400 of 4,066`); added exact native Launch Name fallback scopes (`name:<exactName>`, `>=2`, no speculative regex); refused official delta across heterogeneous `obs:all` differing names; added observed-only labels (`Latest Observed Quality`, `observed runs`) and adaptive Timeline rendering (`0` empty window with quick widen, `1`, `2`, `3–30`, `31–400` dense mode with zero-overlap label thinning). Also fixed aborted-request `finally` loading-state races across all 6 data layers. | Verified live on `superadmin_personal` (`4,066` launches) with authorized `superadmin` access: default `14d` plots exact `2` runs (`#4089`, `#4090`, `0` overlap); `30d` & `All retrieved` render `400` runs in adaptive dense mode (`13` thinned labels, `0` collisions, working hover/click/brush); `name:...` fallback scopes work cleanly; empty active window shows calm widen controls while pinning `Latest Observed Quality`; `nick` still fails closed (`403`). |
| **`ST-02` — Large Test Case Collections** | Removed hardcoded `.slice()` caps (`Failures: 100`, `Compare: 80/group`, `Stability: 60` & `Slowest: 15`); introduced lightweight `TablePagination` (`25 / 50 / 100` per page, range indicator, `Previous` / `Page X of Y` / `Next`) strictly applied AFTER global filter + global sort so facets, totals, charts, and `3×3` matrix stay page-independent and `<HistoryStrip />` mounts ONLY for active page rows. Overview Component table paginates only when `> 25` groups. | Verified across boundary sizes **`0`, `25`, `100`, `500`, live `2,000` (`L14`), and `5,000` (fixture)**: live `L14` `All (2,000)` renders `Showing 1–50 of 2,000` (`50` `<HistoryStrip />`s), switches cleanly to `100`/page, reaches item `#2,000` on `Page 20 of 20`, and resets to `Page 1` on search; Compare (`506` rows) and Stability (`490` rows) paginate smoothly while respecting `Table Density`. |
| **`ST-03` — Project Switching Continuity** | Exposed authorized `.pj-project-select` in BOTH standalone and embedded (`?embed=rp`) modes when `assignedProjects.length > 1`, executing `switchProjectSafely()` (immediate abort + state wipe, preserving locale, theme, and `Table Density`) without letting RP's native sidebar kick users back to native Dashboards. | Verified live standalone (`nick_personal → clearing`, updates URL + Back history) and embedded (`/ui/#clearing/plugin/project-quality`, `clearing → risk`, keeps Project Quality open, preserves dark/`zh-CN`/`comfortable`, zero data leak, honestly respects RP `5.15.6` iframe sandbox without bypassing it). |
| **`ST-04` — Closure of `UX-12` & `UX-13`** | Added `position: relative` to `.pj-table-scroll`, `.pj-rp-mini`, and `.pj-host-link` (`UX-12`); fixed atomic simultaneous project+mode URL hash routing & Back/Forward preservation, hovered `.pj-case-title` (`5.35:1`), dark `--critical` (`#f6958d`, `5.29:1` pill / `6.56:1` text), compact 6-column Stability Timing headers, and keyboard-focusable clickable rows with Inspector Escape focus restoration (`UX-13`). | **`UX-12` CLOSED:** exact `0px` horizontal overflow across all 11 viewport/locale/theme checks at `968px` & `1384px`. **`UX-13` CLOSED:** atomic `#/project/clearing/compare` routing + Back/Forward verified; `0` WCAG AA failures across Light & Dark; Stability Timing fits `618 / 618px` (`0px` inner scroll); Inspector Escape never drops focus to `document.body`. |

---

## 2. Deployment Version & Access Locations (`rp-portfolio:0.4.3`)

| Item | Verified Live Value |
|---|---|
| **Cluster / Namespace** | `kind-rp2607` (`KUBECONFIG=~/.kube/rp2607.config`) · Namespace `rp-portfolio` |
| **Frozen Container Image** | `rp-portfolio:0.4.3` (`0a391ba199e9`, `165 MB`) |
| **Preserved Prior Images** | `rp-portfolio:0.4.2` (`43605fd6de29`, Helm Rev `8`) · `rp-portfolio:0.3.0-rc2` (`bf4c095d84b7`, Helm Rev `5`) |
| **Helm Release & Revision** | `rp-portfolio` · **Revision `9`** (pod `rp-portfolio-7d64c77649-nqlws` `1/1 Running`, `0` restarts) |
| **ReportPortal REMOTE Plugin** | `portfolio-overview` (`id: 7`, version `0.4.0`, `enabled: true`) registering `portfolio` (`menuOrder: 0`) and `project-quality` (`menuOrder: 5`) |
| **Embedded Portfolio Overview** | `http://rp-2607.localhost:18080/ui/#clearing/plugin/portfolio` |
| **Embedded Project Quality (Governed Demo)** | `http://rp-2607.localhost:18080/ui/#risk/plugin/project-quality` (also `#clearing/...`, `#trading/...`) |
| **Embedded Project Quality (Rich Validation)** | `http://rp-2607.localhost:18080/ui/#nick_personal/plugin/project-quality` |
| **Standalone Project Quality (Launch-Heavy)** | `http://rp-2607.localhost:18080/portfolio/#/project/superadmin_personal/overview` *(requires authorized `superadmin` session)* |
| **Standalone Portfolio & Project Root** | `http://rp-2607.localhost:18080/portfolio/#/` |
| **Dynamic Plugin Manifest / Health** | `/portfolio/rp-plugin-manifest.json` (`200`) · `/portfolio/healthz` (`200 {"status":"ok"}`) |

---

## 3. Final Verification Results & Reconciled Test Counts (`rp-portfolio:0.4.3`)

All verification commands below were re-executed end-to-end against the exact frozen `rp-portfolio:0.4.3` codebase and live deployment on `2026-11-28`:

| Verification Check | Command | Actual Result (`0.4.3`) |
|---|---|---|
| **BFF Typecheck, Tests & Build** | `cd bff && npm run typecheck && npx vitest run --reporter=basic && npm run build` | **PASS** — `0` TS errors; **`31 / 31` tests passed** across 5 suites (`13` unmodified Portfolio BFF + `7` dev `projectAnalytics.dev.test.ts` + `11` independent `projectDashboard.di.test.ts`); `dist/index.mjs` (`440.3 kB`) built in `15 ms` |
| **Frontend Typecheck, Tests & Build** | `cd prototype && npm run typecheck && npx vitest run --reporter=basic && npm run build` | **PASS** — `0` TS errors; **`145 / 145` tests passed** across 12 suites (`122` unmodified Portfolio/i18n/UI + `9` dev `state.test.ts` + `14` independent `projectDashboard.di.test.ts`); Vite bundle (`203.74 kB` gzipped JS, `19.65 kB` gzipped CSS; `1,141` i18n keys × 3 locales) built in `907 ms` |
| **Grand Automated Test Total** | BFF + Frontend combined (`17` files) | **`176 / 176` PASSED** (`135` unmodified Portfolio/i18n/UI + `16` developer Project Intelligence + `25` independent Agent B DI & Stabilization tests) |
| **Helm Chart Validation** | `helm lint deploy/helm/rp-portfolio` | **PASS** — `1 chart(s) linted, 0 chart(s) failed` |
| **Live HTTP Smoke & Auth Gate** | `curl` against `http://rp-2607.localhost:18080` | **PASS** — `/portfolio/healthz: 200`, `/portfolio/: 200`, `/portfolio/rp-plugin-manifest.json: 200`, `/portfolio/api/overview (unauth): 401`, `/portfolio/api/projects/nick_personal/overview (unauth): 401`, `/ui/: 200`, `/api/info: 200` |
| **Secret-Leak Hygiene Scan** | Pod logs (`--tail=250`) + `bff/`, `prototype/`, `deploy/`, `seeder/`, `output/project-dashboard-implementation/` | **PASS** — `0` raw Bearer token / password matches in pod logs; `0` matches across repository & reports |

### Documentation Traceability Reconciliation (`0.4.2` Historical vs `0.4.3` Final)
To ensure complete audit precision across all acceptance artifacts:
- **Test Count Provenance:** At `0.4.2`, total tests were `168` (`28` BFF = `13` Portfolio + `5` dev + `10` independent DI; `140` Frontend = `122` Portfolio/i18n/UI + `7` dev `state.test.ts` + `11` independent `projectDashboard.di.test.ts`; an earlier `0.4.2` summary line stating `130 + 10` has been reconciled cleanly in `INDEPENDENT_TEST_ACCEPTANCE.md`). At `0.4.3`, stabilization added `+2` BFF dev, `+1` BFF independent, `+2` frontend dev, and `+3` frontend independent tests -> **`176 / 176`** total (`135` unmodified Portfolio/i18n/UI + `16` dev + `25` independent).
- **Automated vs Direct Raw RP Verification:** `0.4.2` live API reconciliation executed `34` checks (`32` automated script assertions + `2` direct raw RP `5.15.6` API verifications confirming truthful live auto-analyzer & overdue/interrupted parity) plus `8` automated headless Chrome journeys (`J01`–`J08`). `0.4.3` added `18` automated live API + Chrome checks (`verify_043_results.json`) plus `1` live `superadmin_personal` empty-window check.
- **Interrupted Fixture Record Counts:** `L09` (`#4163`) contains `120` leaves (`110 PASSED`, `6 FAILED`, `4 INTERRUPTED` folded by RP native into `failed: 10`); comparing `L07` (`490` unique IDs + `4` duplicate records + `6` missing IDs) → `L09` matches `8` shared IDs (`persist-01..08`), producing exact `482` (`490 − 8`) unique-ID `unobserved_incomplete` rows plus `112` candidate-only leaves.
- **`J08` Latency Scope:** `J08` (`L14`, `#4168`, `2,000` leaves) measures single-launch L2 Analysis & interactive filtering latency (`1,041 ms` BFF / `1,313 ms` Chrome E2E / `162 ms` filter); multi-run `20–30 × 2,000` L3 cohorts intentionally execute sequentially (`c=1`) on demand with honest progress & Cancel.

---

## 4. Multi-Agent Independent Acceptance Summary (`0.4.2` Baseline + `0.4.3` Final Freeze)

Independent subagents executed all testing and UI/UX inspections without modifying production code or weakening assertions.

| Gate / Phase | Independent Owner | `0.4.2` Baseline (Helm Rev 8) | **`0.4.3` Final Stabilization (Helm Rev 9)** | Authoritative Report |
|---|---|---|---|---|
| **Gate 1 — Design-to-Data Contract** | Developer + Agent B + Agent C | **PASS** | **PASS** *(architecture & semantics preserved)* | [IMPLEMENTATION_CONTRACT.md](IMPLEMENTATION_CONTRACT.md) |
| **Gate 2A — Functional, DI (`PD-DI-01..34`), & Stabilization (`ST-01..04`)** | Agent B (`independent-test-agent`) | **PASS** (`168/168`; `0 P0/P1/P2/P3`) | **PASS** (`176/176`; **`0 P0`, `0 P1`**, `1 P2` [`TEST-10`], `1 P3` [`TEST-11`]; `0` console/page errors) | [INDEPENDENT_TEST_ACCEPTANCE.md](INDEPENDENT_TEST_ACCEPTANCE.md) |
| **Gate 2B — Real-Browser UI/UX Acceptance** | Agent C (`independent-ui-ux-agent`) | **PASS** (`95.5 / 100`; `0 P0/P1`, `UX-12` P2, `UX-13` P3) | **PASS** (**`98.0 / 100`**; **`0 P0`, `0 P1`, `0 P2`**, `1 P3` [`UX-14`]; `UX-12` & `UX-13` **CLOSED**; `0` console/page errors) | [UI_UX_ACCEPTANCE.md](UI_UX_ACCEPTANCE.md) + [evidence/](evidence/) |
| **Comparative Product Evaluation (`CE-01..08`)** | Agent B + Agent C | **COMPLETE** (`7/8 Material`, `1/8 Modest-to-Material`) | Preserved intact (no re-campaign required) | [COMPARATIVE_PRODUCT_EVALUATION.md](COMPARATIVE_PRODUCT_EVALUATION.md) |

---

## 5. Known Boundaries & Non-Blocking Post-V1 Backlog

1. **Non-Blocking Post-V1 Polish Items Logged on `0.4.3` (Zero P0/P1):**
   - `TEST-10` (P2, `ProjectApp.tsx`): After switching modes via an in-app tab (`replaceState`), manually entering a direct hash back to the *initial* URL mode without changing project can no-op because `useHashRoute()` did not receive a `hashchange` from `replaceState` (clicking the tab button, cross-project+mode navigation, and Browser Back/Forward all work cleanly).
   - `TEST-11` (P3, `TablePagination.tsx`): Pagination provides `Previous / Next` and `25 / 50 / 100` rows per page; adding `First / Last` or direct page jump would improve ergonomics for 20–40 page unfiltered lists.
   - `UX-14` (P3, `OverviewWorkspace.tsx`): Three tiny polish items — breakdown subtitle phrasing when `baseline === null` (`"compared against baseline none"`), clearing dense-timeline hover tooltip on keyboard scope switch while pointer remains inside SVG, and `2.5px` Slot-0 left-edge margin graze on narrow gap charts.
2. **Intentional V1 & Platform Boundaries:**
   - **ReportPortal `5.15.6` Embedded Iframe Sandbox (`ST-03`):** RP mounts REMOTE `projectPages` plugins with `sandbox="allow-same-origin allow-scripts allow-popups"` (no `allow-top-navigation`). In-app `.pj-project-select` reliably switches projects inside Project Quality without losing workspace context; RP's outer left-sidebar monogram remains bound to the parent host hash unless opened via `Full view ↗` or navigated in the host shell.
   - **Read-Only Analytics Scope:** Native ReportPortal remains the system of record for defect writes, Jira linking, attachments, full raw log search, live `IN_PROGRESS` streaming, and ML Auto-Analysis.
   - **ReportPortal `6.x`:** Organization-scoped URL routes remain documented placeholders until verified against a live `6.x` deployment.

---

## 6. Reproducible Deployment, Dataset Refresh & Rollback Runbook

### 6.1 Build & Deploy Frozen Release (`rp-portfolio:0.4.3`, Helm Revision 9)
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export KUBECONFIG="$HOME/.kube/rp2607.config"

docker build -f deploy/Dockerfile -t rp-portfolio:0.4.3 .
docker save rp-portfolio:0.4.3 | docker exec -i rp2607-control-plane ctr -n k8s.io images import -

helm upgrade rp-portfolio deploy/helm/rp-portfolio \
  -n rp-portfolio \
  -f deploy/helm/rp-portfolio/values.executive.yaml \
  --set image.tag=0.4.3 \
  --wait --timeout 3m
```

### 6.2 Refresh Demonstration Dataset Safely (Idempotent, Non-Destructive)
```bash
# Append fresh relative-time demo launches into clearing, risk, trading without deleting history
# or touching nick_personal / superadmin_personal (use unique --marker per refresh date):
RP_BASE_URL="http://rp-2607.localhost:18080" \
RP_API_KEY="<authorized-token>" \
ruby seeder/seed_executive_demo.rb \
  --mode=refresh \
  --execute \
  --allow-projects=clearing,risk,trading \
  --marker=demo-refresh-YYYYMMDD-v1 \
  --prev-offset-minutes=60 \
  --latest-offset-minutes=15
```

### 6.3 Rollback Paths
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export KUBECONFIG="$HOME/.kube/rp2607.config"

# Option A: Roll back to prior V1 RC (rp-portfolio:0.4.2, Helm Revision 8)
helm rollback rp-portfolio 8 -n rp-portfolio --wait --timeout 3m

# Option B: Roll back to Pre-Project-Intelligence Portfolio-only baseline (rp-portfolio:0.3.0-rc2, Helm Revision 5)
helm rollback rp-portfolio 5 -n rp-portfolio --wait --timeout 3m

# Verify service & ReportPortal health
kubectl get pods -n rp-portfolio -o wide
curl -fsS http://rp-2607.localhost:18080/portfolio/healthz
```

---

## 7. Deliverables Inventory (`output/project-dashboard-implementation/`)

Exactly the 5 consolidated reports (preserving all `0.4.2` historical records clearly distinguished from `0.4.3` stabilization addenda) plus curated visual evidence:

1. [IMPLEMENTATION_CONTRACT.md](IMPLEMENTATION_CONTRACT.md) — Developer (Phase 1 & Gate 1)
2. [INDEPENDENT_TEST_ACCEPTANCE.md](INDEPENDENT_TEST_ACCEPTANCE.md) — Agent B (`0.4.2` Gate 2 `PASS` + Section 7 `0.4.3` Stabilization Addendum `PASS`, `176/176` tests)
3. [UI_UX_ACCEPTANCE.md](UI_UX_ACCEPTANCE.md) — Agent C (`0.4.2` `95.5/100` + Section 6 `0.4.3` Stabilization Addendum **`98.0/100`**, `UX-12` & `UX-13` closed)
4. [COMPARATIVE_PRODUCT_EVALUATION.md](COMPARATIVE_PRODUCT_EVALUATION.md) — Agent B + Agent C (`CE-01`–`CE-08`)
5. [RELEASE_CANDIDATE_SUMMARY.md](RELEASE_CANDIDATE_SUMMARY.md) — Developer (this frozen release summary for `rp-portfolio:0.4.3`)
- Visual Evidence Directory: [evidence/](evidence/) (`19` PNGs total: `12` preserved `0.4.2` baseline screenshots `01–12` + `7` curated `0.4.3` stabilization screenshots prefixed `043_`).
