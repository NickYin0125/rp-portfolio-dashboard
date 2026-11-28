# Option B Live Pilot Runbook & Acceptance Evidence

**Completion status:** **Live verified** (one-project, one-stream pilot deployed to `kind-rp2607` namespace `rp-portfolio`, seeded via Ruby SDK `2.0.2` into authorized project `clearing`, verified end-to-end across ReportPortal GET → BFF JSON → Live Browser at `http://rp-2607.localhost:18080/portfolio/` → Native ReportPortal Launch `#4092`).

Target environment: **ReportPortal `26.0.7`** (`service-api` & `service-ui` `5.15.6`) on `kind-rp2607` (`~/.kube/rp2607.config`), Traefik `ingressClassName: traefik`, host `rp-2607.localhost` (`http://rp-2607.localhost:18080`).

> [!IMPORTANT]
> **Secret handling:** All commands and evidence files in this repository omit real credentials. Always inject `RP_API_KEY` / viewer sessions via process environment variables or interactive browser login — never commit secrets to Git, Helm values, ConfigMaps, logs, or screenshots.

---

## 1. Architecture & Isolation Summary

- **Same-origin URL:** `http://rp-2607.localhost:18080/portfolio/` (`GET /portfolio` → `302 /portfolio/`).
- **Zero ReportPortal core changes:** Independent container image `rp-portfolio:0.1.0` (`sha256:d645b1389cd5b260618a9e9cb77c91b02c75c641189b0edd967af2805cb4817e`) and independent Helm release `rp-portfolio` in dedicated namespace `rp-portfolio` (`ConfigMap`, `Service`, `Deployment`, `Ingress` only). Existing `reportportal` Helm release (namespace `reportportal`, revision 2) and Ingress routes (`/`, `/ui`, `/uat`, `/api`, `/automation-videos`) remain untouched.
- **Read-only BFF (`bff/`):**
  - Strictly `GET` / `HEAD` externally; upstream calls strictly `GET` to fixed `http://reportportal-api.reportportal.svc.cluster.local:8585` (`RP_API_BASE_PATH=/api`), `redirect: 'manual'` (rejects 3xx).
  - Verifies caller identity on every request via `GET /api/users` with the viewer's `Authorization: Bearer <token>` from `localStorage.token` (isolated in `prototype/src/data/rpSession.ts`).
  - Filters streams strictly to `assignedProjects ∩ configuredProjects` (including `ADMINISTRATOR` unless `ADMIN_SEE_ALL_PROJECTS=true`).
  - Fail-closed: missing/invalid token returns `401`, clears frontend state, never falls back to demo data. All API responses set `Cache-Control: private, no-store` and `Vary: Authorization`.
  - Structured JSON logs never print `Authorization` headers, Bearer tokens, or API keys (audited against live pod logs).

---

## 2. Reproducible Offline Verification Commands

Run without touching `kind-rp2607` or ReportPortal:

```bash
# Gate A: Python reference rules (15/15) + Frontend tests/typecheck/build (83/83)
python3 -I tools/latest_rules.py fixtures/acceptance_fixtures.json
npm --prefix prototype test && npm --prefix prototype run typecheck && npm --prefix prototype run build

# Gates B & C: BFF adapter, pagination, authz & multi-user isolation tests (12/12)
npm --prefix bff test && npm --prefix bff run typecheck && npm --prefix bff run build

# Gate D (offline mock): Headless Chrome against compiled BFF + compiled UI + mock RP
node bff/scripts/verify-browser-offline.mjs

# Gate E (offline mock): Ruby SDK 2.0.2 seeder self-test & dry-run (macOS Homebrew Ruby 3.x)
/opt/homebrew/opt/ruby/bin/ruby seeder/seeder_test.rb

# Gate F (offline): Docker build + Helm lint/template
docker build -f deploy/Dockerfile -t rp-portfolio:0.1.0 .
helm lint deploy/helm/rp-portfolio
helm template rp-portfolio deploy/helm/rp-portfolio \
  -n rp-portfolio \
  -f deploy/helm/rp-portfolio/values.pilot.example.yaml
```

---

## 3. Reproducible Live Deployment, Seeding & Rollback Runbook (`kind-rp2607`)

### 3.1 Read-Only Pre-Deploy Checks

```bash
export KUBECONFIG="$HOME/.kube/rp2607.config"
kubectl config current-context   # kind-rp2607
kubectl -n reportportal get ingress,service
curl -sS -o /dev/null -w "/ui/: %{http_code}\n" http://rp-2607.localhost:18080/ui/
curl -sS -o /dev/null -w "/api/info: %{http_code}\n" http://rp-2607.localhost:18080/api/info
curl -sS -o /dev/null -w "/automation-videos: %{http_code}\n" http://rp-2607.localhost:18080/automation-videos
```

### 3.2 Load Container Image into `kind-rp2607`

`kind` CLI is not installed on this host; import directly into containerd's `k8s.io` namespace on `rp2607-control-plane`:

```bash
docker save rp-portfolio:0.1.0 \
  | docker exec -i rp2607-control-plane ctr -n k8s.io images import -
docker exec rp2607-control-plane ctr -n k8s.io images ls | grep rp-portfolio
```

### 3.3 Render & Install Independent Helm Release (Authorized Namespace: `rp-portfolio`, Project: `clearing`)

```bash
export KUBECONFIG="$HOME/.kube/rp2607.config"
export PORTFOLIO_NAMESPACE="rp-portfolio"
export PILOT_PROJECT="clearing"

sed "s/REPLACE_WITH_AUTHORIZED_TEST_PROJECT/${PILOT_PROJECT}/g" \
  deploy/helm/rp-portfolio/values.pilot.example.yaml > /tmp/rp-portfolio-values-pilot.yaml

helm lint deploy/helm/rp-portfolio -f /tmp/rp-portfolio-values-pilot.yaml
helm template rp-portfolio deploy/helm/rp-portfolio \
  -n "${PORTFOLIO_NAMESPACE}" -f /tmp/rp-portfolio-values-pilot.yaml

helm upgrade --install rp-portfolio deploy/helm/rp-portfolio \
  --kubeconfig "$HOME/.kube/rp2607.config" \
  --namespace "${PORTFOLIO_NAMESPACE}" \
  --create-namespace \
  -f /tmp/rp-portfolio-values-pilot.yaml \
  --wait --timeout 3m

kubectl -n "${PORTFOLIO_NAMESPACE}" get deploy,svc,ingress,pods,cm -o wide
```

### 3.4 Post-Deploy Route & Non-Regression Checks

```bash
curl -sS -I http://rp-2607.localhost:18080/portfolio                # 302 -> /portfolio/
curl -sS -i http://rp-2607.localhost:18080/portfolio/healthz        # 200 {"status":"ok"}
curl -sS -I http://rp-2607.localhost:18080/portfolio/               # 200 text/html + CSP + X-Frame-Options
curl -sS -i http://rp-2607.localhost:18080/portfolio/api/overview   # 401 + Cache-Control: private, no-store
curl -sS -i http://rp-2607.localhost:18080/portfolio/api/unknown    # 404 JSON

# Existing ReportPortal routes remain untouched
curl -sS -o /dev/null -w "/ui/: %{http_code}\n" http://rp-2607.localhost:18080/ui/
curl -sS -o /dev/null -w "/api/info: %{http_code}\n" http://rp-2607.localhost:18080/api/info
curl -sS -o /dev/null -w "/automation-videos: %{http_code}\n" http://rp-2607.localhost:18080/automation-videos
```

### 3.5 Sequential Live Seeding via Ruby SDK 2.0.2 & Live Browser Verification

Inject `RP_API_KEY` (and `RP_LIVE_TOKEN` for headless verification) via process environment only:

```bash
export RP_ENDPOINT="http://rp-2607.localhost:18080"
export RP_PROJECT="clearing"
# export RP_API_KEY="<process-injected-secret>"
export SEED_MARKER="pilot-20261126-live1"

# Dry run
/opt/homebrew/opt/ruby/bin/ruby seeder/seed_pilot_stream.rb \
  --steps=L1,L2,L3,L4 --marker="${SEED_MARKER}"

# Sequential execution
/opt/homebrew/opt/ruby/bin/ruby seeder/seed_pilot_stream.rb \
  --execute --allow-project="${RP_PROJECT}" --steps=L1 --marker="${SEED_MARKER}" --report=docs/evidence/seed-l1.json

/opt/homebrew/opt/ruby/bin/ruby seeder/seed_pilot_stream.rb \
  --execute --allow-project="${RP_PROJECT}" --steps=L2 --marker="${SEED_MARKER}" --report=docs/evidence/seed-l2.json

/opt/homebrew/opt/ruby/bin/ruby seeder/seed_pilot_stream.rb \
  --execute --allow-project="${RP_PROJECT}" --steps=L3,L4 --marker="${SEED_MARKER}" --report=docs/evidence/seed-l3-l4.json

# Live headless browser check (set RP_LIVE_TOKEN in process env)
node bff/scripts/verify-browser-live.mjs --stage=final --l1-id=4091 --l2-id=4092
```

### 3.6 Rollback / Clean Uninstall

```bash
export KUBECONFIG="$HOME/.kube/rp2607.config"
helm uninstall rp-portfolio --namespace rp-portfolio
kubectl delete namespace rp-portfolio   # optional cleanup of empty dedicated namespace
rm -f /tmp/rp-portfolio-values-pilot.yaml

# Re-verify existing ReportPortal routes
curl -sS -o /dev/null -w "/ui/: %{http_code}\n" http://rp-2607.localhost:18080/ui/
curl -sS -o /dev/null -w "/api/info: %{http_code}\n" http://rp-2607.localhost:18080/api/info
```

---

## 4. Live Pilot Verification — RP GET → BFF JSON → Live Browser Matrix

Dataset marker: **`pilot-20261126-live1`** · Project: **`clearing`** (`projectId: 3`, `INTERNAL`) · Non-admin viewer: **`nick`** (`userRole: USER`, `assignedProjects: { clearing, nick_personal }` → BFF scope intersected strictly to `["clearing"]`).

Sanitized artifacts saved in `docs/evidence/`:
- `docs/evidence/seed-l1.json`
- `docs/evidence/seed-l2.json`
- `docs/evidence/seed-l3-l4.json`
- `docs/evidence/bff-overview-live-final.json`

### 4.1 Chronological Launch & Collection Proof (2026-11-26 UTC)

| Step | Launch ID | UUID | Mode / `pf.run_type` | RP `endTime` (UTC) | RP GET Counters (`total/passed/failed/TI`) | BFF `collectedAt` (UTC) | Expected Portfolio Outcome | Observed BFF + Live UI Outcome |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Pre-seed** | — | — | — | — | `totalElements: 0` | `11:54:41.836Z` | `No qualified run`, `0/1` counted | BFF: `latest: null`, `health: Unknown` (`reason.noResult`). UI: `Live`, `—`, `0/1` counted (`02-live-empty-stream.png`). |
| **L1** | **#4091** | `83c3ac9b-8378-4355-98e1-a76b95e7b9d0` | `DEFAULT` / `regression` | `11:56:22.273Z` | `10 / 9 / 1 / TI:1` (`FAILED`, omitted `skipped`) | `11:56:22.572Z` | Latest = L1, `90.0%`, no baseline yet | BFF: `latest: 4091` (`0.9`), `previous: null`, `health: Attention`. UI: `90.0%`, `1/1` counted, panel link `#4091` (`03-live-after-l1.png`). |
| **L2** | **#4092** | `53733108-58cf-489e-9979-25f1681b3bcd` | `DEFAULT` / `regression` | `11:56:42.472Z` | `10 / 8 / 2 / TI:2` (`FAILED`, omitted `skipped`) | `11:56:42.754Z` | Latest = L2, baseline = L1, `80.0%`, `−10.0 pp`, `Critical` | BFF: `latest: 4092` (`0.8`), `previous: 4091` (`0.9`), `changePp: -10`, `changeConfidence: normal`, `health: Critical`. |
| **L3** | **#4093** | `2dd7046b-0e02-4b21-ba6a-973870d4bbc2` | `DEBUG` / `debug` | `11:57:01.035Z` | `10 / 10 / 0 / TI:0` (`PASSED`, `/launch/mode`) | `11:57:02.971Z` | Newer DEBUG ignored; Latest remains L2 | Confirmed present in `/api/v1/clearing/launch/mode`; excluded by `/launch` and application rules. |
| **L4** | **#4094** | `54a5d379-0271-49d9-b37e-dfcd5c456e89` | `DEFAULT` / `adhoc` | `11:57:02.677Z` | `10 / 10 / 0 / TI:0` (`PASSED`, newest `/launch`) | `11:57:02.971Z` | Newer `adhoc` disqualified; Latest remains L2 | BFF: `latest: 4092` (`0.8`), `previous: 4091` (`0.9`), `changePp: -10`, `excluded: [{ launchId: 4094, excludedReason: excluded.runType(adhoc) }]`. UI: `80.0%`, `▼ −10.0 pp`, `1/1`, `Show excluded launches (1)` visible (`04`–`07`). |
| **Native Drill-Down** | **#4092** | `53733108-58cf-489e-9979-25f1681b3bcd` | `DEFAULT` / `regression` | `11:56:42.472Z` | `10 / 8 / 2 / TI:2` | `11:58:28Z` | Native link opens L2 in ReportPortal with identical counters | Opened `http://rp-2607.localhost:18080/ui/#clearing/launches/all/4092` → `Passed 80.00%`, `Total: 10`, `PS: 8`, `FL: 2`, `TI: 2`, `Feature: Pilot L2 regression suite` (`08-live-rp-native-launch.png`). |

---

## 5. Acceptance Gate Evidence Matrix (Gates A–F)

| Gate | Scope | Status | Expected | Observed Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **A. Regression & Contract Parity** | Python reference + TypeScript rules + DTO | **PASS (Offline verified)** | All 15 reference fixtures pass; strict positive `allowedRunTypes`; DTO round-trip valid | `tools/latest_rules.py`: **15/15 PASS**. `prototype` Vitest: **7 files, 83/83 PASS**; `typecheck`: 0 errors; `build`: clean. |
| **B. ReportPortal Adapter** | GET-only client, omitted zero counters, L1–L4 qualification, tie-safe cross-page scan, incomplete scan suppression, 5xx fallback, timeouts, 3xx rejection | **PASS (Offline + Live verified)** | Mock contract suite passes + live `rp-2607` omitted zero counters and epoch/ISO timestamps normalize cleanly | `bff` `adapter.test.ts`: **5/5 PASS**. Live `clearing` launches (`#4091`–`#4094`) with omitted `skipped` and `failed` counters normalized accurately into `bff-overview-live-final.json`. |
| **C. Authorization & Isolation** | Per-request `/api/users`, non-admin project intersection, cross-viewer cache isolation, immediate 403 revocation drop, `Cache-Control: private, no-store`, zero token logs | **PASS (Offline simulated + Live single-viewer verified)** | Simulated 2-viewer/2-project tests prove zero leakage and immediate 403 drop; live non-admin `nick` sees only `clearing` (`nick_personal` omitted) | `bff` `authz.test.ts` (**4/4 PASS**) & `server.test.ts` (**3/3 PASS**). Live `GET /api/users` confirmed `userRole: USER`, `assignedProjects: { clearing, nick_personal }` → live BFF `viewer.projects: ["clearing"]`, `Cache-Control: private, no-store`, `Vary: Authorization`, pod logs audited: **0 secrets**. *Note: Live second-viewer / live revocation remains a separate multi-project release gate.* |
| **D. Frontend Integration** | Live `/portfolio/` browser flow: redirect, signed-out, empty stream, L1, L2+L3+L4, Refresh, `ProjectPanel`, `StreamDetail` (`?excluded=1`), `zh-HK`, native launch drill-down + offline 503 outage/historical check | **PASS (Live verified + Offline outage verified)** | Zero Portfolio console/page errors, zero overflow, accurate live badge/metrics/links, historical outage labels | Live headless Chrome (`verify-browser-live.mjs`): **ALL PASS**, `0` console errors, `0` page errors, `0` overflow across `en` and `zh-HK`; screenshots `01`–`08` inspected. Offline `verify-browser-offline.mjs` verified 503 historical snapshot + `Unknown` execution reliability + 401 state wipe. |
| **E. Live Seeding & Result** | Ruby SDK `2.0.2` dry-run + sequential `L1 → L2 → L3/L4` against `clearing`; RP GET → BFF JSON → UI → Native RP Launch parity | **PASS (Live verified)** | `80.0%`, `−10.0 pp`, `Critical`, `1/1` counted, L3/L4 do not displace L2, native link `#4092` matches | `seeder_test.rb`: **ALL PASS**. Live sequential seed created `#4091`, `#4092`, `#4093`, `#4094` (`pilot-20261126-live1`), independently verified via RP GET, live BFF JSON, live Portfolio UI, and native RP UI `#4092`. |
| **F. Helm Integration & Non-Regression** | Independent release `rp-portfolio` in namespace `rp-portfolio`, readiness probe, `/portfolio*` Traefik routing, existing RP routes unaffected, clean rollback command | **PASS (Live deployed & verified; rollback ready)** | Rollout ready, Portfolio-only resources, `/ui/`, `/api/info`, `/automation-videos` unchanged | `helm lint`: 0 failures; `helm upgrade --install rp-portfolio -n rp-portfolio` deployed `1/1` Ready (`rp-portfolio:0.1.0`). Traefik routes verified: `/portfolio` `302`, `/portfolio/healthz` `200`, `/portfolio/` `200`+CSP, `/portfolio/api/overview` `401` (no token) / `200` (viewer), `/portfolio/api/unknown` `404` JSON. Pre & post-deploy RP routes identical: `/ui/` `200`, `/api/info` `200` (`5.15.6`), `/automation-videos` `403`; existing `reportportal` release untouched (rev 2). Deployment kept running for owner review; rollback command in §3.6. |

---

## 6. Screenshot Evidence Index

### 6.1 Live `rp-2607` Screenshots (`docs/screenshots/pilot-live/`)

Captured in headless Google Chrome (`1440×900 @2x`) directly against live **`http://rp-2607.localhost:18080`** (cluster `kind-rp2607`, namespace `rp-portfolio`, project `clearing`, non-admin user `nick`):

1. `docs/screenshots/pilot-live/01-live-signed-out.png` — `http://rp-2607.localhost:18080/portfolio/` signed-out redirect & Sign-in card (`/ui/#login`), live footer, zero demo fallback.
2. `docs/screenshots/pilot-live/02-live-empty-stream.png` — `http://rp-2607.localhost:18080/portfolio/` before seeding (`Live`, `0/1` counted, `No qualified run`).
3. `docs/screenshots/pilot-live/03-live-after-l1.png` — `http://rp-2607.localhost:18080/portfolio/` after L1 (`#4091`): `90.0%`, `1/1` counted, `1 of 10 failed`, no baseline yet.
4. `docs/screenshots/pilot-live/04-live-overview-en.png` — `http://rp-2607.localhost:18080/portfolio/` after L2 (`#4092`) + L3 (`#4093` DEBUG) + L4 (`#4094` adhoc): `80.0%`, `▼ −10.0 pp`, `1/1` counted, `Critical`.
5. `docs/screenshots/pilot-live/05-live-panel-en.png` — `http://rp-2607.localhost:18080/portfolio/#/?panel=clearing` side-by-side `ProjectPanel` showing `#4092` vs `#4091` and native button `Open run #4092 in ReportPortal`.
6. `docs/screenshots/pilot-live/06-live-stream-detail-en.png` — `http://rp-2607.localhost:18080/portfolio/#/p/clearing/ccd-regression-sit?excluded=1` showing `80.00%` vs `90.00%` (`−10.00 pp`), `Show excluded launches (1)` (`#4094`), and `To investigate: 2`.
7. `docs/screenshots/pilot-live/07-live-overview-zh-HK.png` — `http://rp-2607.localhost:18080/portfolio/#/` in Hong Kong Traditional Chinese (`zh-HK`, `實時`, zero overflow).
8. `docs/screenshots/pilot-live/08-live-rp-native-launch.png` — `http://rp-2607.localhost:18080/ui/#clearing/launches/all/4092` native ReportPortal 5.15.6 Launch view matching `Passed 80.00%`, `Total: 10`, `PS: 8`, `FL: 2`, `TI: 2`.
9. `docs/screenshots/pilot-live/09-live-embedded-mode-en.png` — `http://rp-2607.localhost:18080/portfolio/?embed=rp` embedded mode showing `Full view ↗` pop-out link.
10. `docs/screenshots/pilot-live/10-live-rp-sidebar-remote-plugin.png` — Native ReportPortal 5.15.6 UI (`http://rp-2607.localhost:18080/ui/#clearing/plugin/portfolio`) as non-admin `nick`, showing the `REMOTE` plugin **Portfolio** icon at position `#1` (`menuOrder: 0`) in the left sidebar and live embedded Portfolio Overview (`80.0%`, `−10.0 pp`, `0` console/page errors).
11. `docs/screenshots/pilot-live/11-live-rp-sidebar-click-panel.png` — Clicking the native sidebar **Portfolio** icon from `#clearing/launches/all` and opening `ProjectPanel` inside the embedded view (`Full view ↗` preserves `/portfolio/#/?panel=clearing`, primary button targets `#clearing/launches/all/4092` in a new tab).

---

## 7. Native ReportPortal Sidebar Entry (Option 1 `REMOTE` Plugin + Option 2A Portal Entry — Live Verified)

- **Plugin manifest (`manifest.schema.json` v1.0):** [deploy/rp-plugin/portfolio-remote-manifest.json](../deploy/rp-plugin/portfolio-remote-manifest.json) (also dynamically served at `GET /portfolio/rp-plugin-manifest.json`).
- **Mechanism:** ReportPortal `5.15.6` renders `REMOTE` `projectPages` in a native same-origin `<iframe sandbox="allow-same-origin allow-scripts allow-popups">` (no Java/PF4J JAR, no Module Federation). UI HTML serves `X-Frame-Options: SAMEORIGIN` and `CSP frame-ancestors 'self'` while API JSON keeps `X-Frame-Options: DENY`.
- **Verified live on `kind-rp2607` (`rp-portfolio:0.2.0`, Helm Revision 2):**
  - `GET /api/v1/plugin` as non-admin `nick`: `portfolio-overview` (`pluginType: "REMOTE"`, `enabled: true`, `modules: ["projectPages"]`).
  - Corporate portal entry `http://rp-2607.localhost:18080/portfolio/?entry=portal&project=clearing` when signed out: auto-redirects to `/ui/#login` and sets `sessionStorage.anonymousRedirectPath = '"/clearing/plugin/portfolio"'` so login returns directly into Portfolio.
  - Clicking the top sidebar **Portfolio** icon (`menuOrder: 0`) from `#clearing/launches/all` loads live Portfolio (`80.0%`, `−10.0 pp`, `ProjectPanel`, `Full view ↗`) with `0` console errors and `0` page errors.
  - Rollback: uninstall `portfolio-overview` in ReportPortal Admin UI (**Administrate → Plugins**) or `DELETE /api/v1/plugin/{id}`.

### 6.2 Mock / Offline End-to-End Screenshots (`docs/screenshots/pilot-offline/`)

Captured against compiled `bff/dist/index.mjs` + `prototype/dist` + in-process mock RP server (covering additional simulated states including empty scope and HTTP 503 outage):

- `docs/screenshots/pilot-offline/01-signed-out.png`
- `docs/screenshots/pilot-offline/02-empty-scope.png`
- `docs/screenshots/pilot-offline/03-live-overview-en.png`
- `docs/screenshots/pilot-offline/04-live-panel-en.png`
- `docs/screenshots/pilot-offline/05-live-stream-detail-en.png`
- `docs/screenshots/pilot-offline/06-live-overview-zh-HK.png`
- `docs/screenshots/pilot-offline/07-live-outage-panel-en.png` (simulated 503 historical snapshot + `Execution: Unknown`)
