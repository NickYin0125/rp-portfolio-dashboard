# Quality Intelligence Suite V1.1 — Current Frozen Release (`0.5.6`)

> **Authoritative Release Guide for Deployment & Offline Packaging.**
> Machine-readable counterpart: [RELEASE_MANIFEST.json](RELEASE_MANIFEST.json).

---

## 1. Current Frozen Product Version

| Field | Value |
|---|---|
| **Product Release** | Quality Intelligence Suite **V1.1** (Frozen) |
| **Application Version** | **`0.5.6`** |
| **Helm Chart** | `rp-portfolio` version **`0.2.0`** (`appVersion: "0.5.6"`) |
| **Container Image** | `rp-portfolio:0.5.6` |
| **REMOTE Plugin Manifest** | `portfolio-overview` (`Quality Intelligence`), version **`0.5.6`** |
| **Source Branch / Tag** | `v1.1-product-craft` / annotated tag **`v0.5.6`** |
| **Tested ReportPortal Target** | ReportPortal **`26.0.7`** (`service-api` & `service-ui` **`5.15.6`**) |
| **Supported Locales** | `en` (`en-GB`), `zh-CN` (`zh-CN`), `zh-TW` (`zh-HK`, Hong Kong FinTech register) |

> **Why `0.5.6` instead of overwriting `0.5.5`:** Sandbox candidate `rp-portfolio:0.5.5` (`sha256:88a624...`, Helm Revision `15`) served `"version": "0.4.0"` from `bff/src/manifest.ts`. To synchronize the runtime served plugin manifest, package declarations, and Chart defaults without silently replacing an already-built `0.5.5` image tag, the final synchronized release is published as **`0.5.6`** while preserving `0.5.5`, `0.5.1` (`v1.1.0`), and `0.4.3` (`v1.0.0`) intact for rollback.

---

## 2. Exact Source & Deployment Artifact References

- **GitHub Repository:** `https://github.com/NickYin0125/rp-portfolio-dashboard.git`
- **Authoritative Release Branch (Remote Default):** `v1.1-product-craft`
- **Immutable Release Tag:** `v0.5.6` (exact Git commit SHA is recorded on the annotated tag `v0.5.6`)
- **Dockerfile:** [deploy/Dockerfile](deploy/Dockerfile) (build context: repository root `.`)
- **Helm Chart:** [deploy/helm/rp-portfolio/](deploy/helm/rp-portfolio/Chart.yaml) (`Chart.yaml`, `values.yaml`, `templates/`)
- **Example Values:**
  - Single-stream template: [deploy/helm/rp-portfolio/values.pilot.example.yaml](deploy/helm/rp-portfolio/values.pilot.example.yaml)
  - Multi-project sandbox reference: [deploy/helm/rp-portfolio/values.executive.yaml](deploy/helm/rp-portfolio/values.executive.yaml)
  - Standalone stream schema example: [config/pilot-streams.example.yaml](config/pilot-streams.example.yaml)
- **REMOTE Plugin Manifest:**
  - Repository template: [deploy/rp-plugin/portfolio-remote-manifest.json](deploy/rp-plugin/portfolio-remote-manifest.json)
  - Runtime dynamic endpoint (recommended for registration): `GET /portfolio/rp-plugin-manifest.json`
- **Local Verified Container Image (`linux/arm64`, local Docker store only — not pushed to a remote registry):**
  - Tag: `rp-portfolio:0.5.6`
  - Docker Image Config ID (`docker-image-config-sha256`): `sha256:f6209c0d27d818de78ac01919c710702c4ae12457bf53ed7a859d2b66cc38ea2` (`165,222,608` bytes)
  - Registry Manifest Digest: `null` (not published to an external registry)

---

## 3. Capabilities Included in V1.1

Quality Intelligence Suite runs as an independent, read-only, same-origin service (**Option B**, zero ReportPortal core modifications) exposing two native ReportPortal sidebar views:

1. **Portfolio Overview (`/portfolio/?embed=rp`, plugin slug `portfolio`, `menuOrder: 0`):**
   - Executive roll-up across authorized projects and governed `pf.*` reporting streams: Reporting Confidence, Test Quality, Execution Reliability, Project Health, Management Attention ranking, cross-filtering, Project side panel, and Stream detail drill-down.
   - Strict qualification rules (`DEFAULT` mode, completed runs, allowed `pf.run_type`, cadence + grace freshness, isolated excluded/interrupted/overdue states).
2. **Project Quality Intelligence (`/portfolio/?embed=rp&app=project`, plugin slug `project-quality`, `menuOrder: 5`):**
   - Four analytical workspaces: **Overview** (pinned Current Qualified Snapshot, brushable dual-track Execution & Quality Timeline, Component Quality Breakdown & compact single-row Component History Matrix, What Changed feed), **Failures** (faceted local/shared filtering, native defect triage, clickable cohort History Strip), **Compare** (Baseline vs Candidate eligibility, 3×3 exact `testCaseId` transition matrix, outside-matrix exceptions preserving ambiguous duplicates & missing IDs), and **Stability & Timing** (multi-run outcome variability, same-run retry dependency, wall-clock vs attempt timing regressions, Diagnostic Ledger).
   - On-demand **Evidence Inspector** drawer with native ReportPortal deep links, retry attempt breakdown, cohort history tiles, and log snippet copy.
3. **Enterprise Craft & Localization:**
   - Trilingual UI (`en`, `zh-CN`, `zh-TW` Hong Kong FinTech register) persisted in `localStorage['portfolio.locale']`, Light & Dark themes, Compact & Comfortable table density, zero external CDN/font dependencies (Geist & Geist Mono bundled locally).

---

## 4. Build Procedure

Run from the repository root checked out at tag `v0.5.6`:

```bash
git fetch --tags origin
git checkout v0.5.6

# Standard local build (host architecture)
docker build -f deploy/Dockerfile -t rp-portfolio:0.5.6 .

# Target a specific cluster CPU architecture (e.g. linux/amd64 for x86_64 Kubernetes nodes)
docker buildx build --platform linux/amd64 \
  -f deploy/Dockerfile \
  -t <private-registry>/rp-portfolio:0.5.6 \
  --load .

# Air-gapped / private base-image mirror override
docker build -f deploy/Dockerfile \
  --build-arg NODE_IMAGE=<private-registry>/node:22-alpine \
  -t <private-registry>/rp-portfolio:0.5.6 .
```

**Verify image identity after build:**
```bash
docker inspect rp-portfolio:0.5.6 \
  --format 'Id={{.Id}} Arch={{.Architecture}} OS={{.Os}} Size={{.Size}}'
```

---

## 5. Helm Installation & Upgrade Procedure

A default Chart installation (`deploy/helm/rp-portfolio`, Chart `0.2.0`) renders **`image: "rp-portfolio:0.5.6"`** automatically unless overridden.

```bash
# 1. Create an environment-specific values file (NEVER commit secrets into values files)
cp deploy/helm/rp-portfolio/values.pilot.example.yaml /path/to/values.prod.yaml
# Edit /path/to/values.prod.yaml to replace ALL environment-specific fields in Section 6.

# 2. Validate Helm chart & rendered manifests offline
helm lint deploy/helm/rp-portfolio -f /path/to/values.prod.yaml
helm template rp-portfolio deploy/helm/rp-portfolio \
  -n rp-portfolio \
  -f /path/to/values.prod.yaml

# 3. Install or upgrade into dedicated namespace (creates only ConfigMap, Service, Deployment, Ingress)
helm upgrade --install rp-portfolio deploy/helm/rp-portfolio \
  --namespace rp-portfolio \
  --create-namespace \
  -f /path/to/values.prod.yaml \
  --wait --timeout 3m
```

Updating `portfolio.streams` in your values file and re-running `helm upgrade` triggers a clean rolling restart automatically via the `checksum/config` pod annotation.

---

## 6. Required & Optional Configuration (Environment-Specific Overrides)

> [!IMPORTANT]
> **Do NOT deploy sandbox defaults into production.** The defaults in `values.yaml` and `values.executive.yaml` (`rp-2607.localhost`, local `rp-portfolio` image repository, sandbox stream names) are local reference placeholders only.

### Required Environment-Specific Overrides

| Helm Value | Container Env | Sandbox Placeholder (Must Replace) | Production / Offline Requirement |
|---|---|---|---|
| `image.repository` | — | `rp-portfolio` | Private registry path (e.g. `registry.corp.internal/qa/rp-portfolio`) or pre-loaded node image name |
| `ingress.className` | — | `traefik` | Target cluster Ingress controller class serving ReportPortal (e.g. `nginx`, `traefik`, `istio`) |
| `ingress.host` | — | `rp-2607.localhost` | **Exact same host** as ReportPortal UI (required for same-origin session & iframe `frame-ancestors 'self'`) |
| `upstream.url` | `RP_UPSTREAM_URL` | `http://reportportal-api.reportportal.svc.cluster.local:8585` | Internal Kubernetes service URL of ReportPortal `service-api` |
| `upstream.apiBasePath` | `RP_API_BASE_PATH` | `/api` | Must match ReportPortal `SERVER_SERVLET_CONTEXT_PATH` |
| `upstream.publicUiUrl` | `RP_PUBLIC_UI_URL` | `http://rp-2607.localhost:18080/ui/` | External same-origin ReportPortal UI base URL (e.g. `https://rp.corp.internal/ui/`); also drives dynamic REMOTE manifest `baseUrl` |
| `portfolio.department` | `/etc/portfolio/streams.yaml` | `Post-Trade & Risk Technology` | Department / portfolio display label |
| `portfolio.streams[]` | `/etc/portfolio/streams.yaml` | `REPLACE_WITH_AUTHORIZED_TEST_PROJECT` | Real ReportPortal project keys, `pf.*` match attributes, cadences, and thresholds. Projects not listed here still work in Project Quality Intelligence in honest **Observed-only** mode. |

### Optional Tuning Values

| Helm Value | Container Env | Default | Purpose |
|---|---|---|---|
| `image.tag` | — | `"0.5.6"` | Immutable release image tag |
| `image.pullPolicy` | — | `IfNotPresent` | Use `IfNotPresent` or `Never` when pre-loading images onto air-gapped nodes |
| `ingress.annotations` | — | `{}` | TLS / cert-manager / proxy timeout annotations if required |
| `ingress.path` | `PORTFOLIO_BASE_PATH` | `/portfolio` | Same-origin Prefix path |
| `service.port` / `targetPort` | `PORT` | `8090` | ClusterIP service and container port |
| `upstream.timeoutMs` | `RP_TIMEOUT_MS` | `8000` | Per-request upstream timeout (ms) |
| `bff.cacheTtlMs` | `CACHE_TTL_MS` | `0` | Per-viewer in-memory snapshot cache TTL (`0` = disabled) |
| `bff.scanPageSize` | `SCAN_PAGE_SIZE` | `100` | Launches per page (`max 300`) |
| `bff.scanMaxPages` | `SCAN_MAX_PAGES` | `10` | Max launch scan pages per stream |
| `bff.scanMaxMs` | `SCAN_MAX_MS` | `12000` | Launch scan time budget per stream (ms) |
| `bff.adminSeeAllProjects` | `ADMIN_SEE_ALL_PROJECTS` | `false` | `false` restricts `ADMINISTRATOR` to explicit `assignedProjects`; `true` shows all configured projects to admins |

**Security rule:** Never place ReportPortal API keys, tokens, or passwords in Helm values, ConfigMaps, or Git. Authentication is 100% delegated per viewer via the viewer's own same-origin ReportPortal Bearer session.

---

## 7. Image Dependencies & Offline Deployment Considerations

| Artifact | Availability State | Action Needed for Offline Packaging |
|---|---|---|
| **Git source, Helm Chart, Manifest template** | Available on GitHub (`v1.1-product-craft`, tag `v0.5.6`) | Clone/archive tag `v0.5.6` into offline transfer bundle |
| **`rp-portfolio:0.5.6` container image** | Local Docker store ONLY (`linux/arm64`, `sha256:f6209c...`); **NOT published to any remote registry** | Export via `docker save` (or rebuild for `linux/amd64` if target Kubernetes nodes are x86_64), transfer tar, and `docker load` / `ctr -n k8s.io images import` / push to internal registry |
| **Build-time base image** | `public.ecr.aws/docker/library/node:22-alpine` (`sha256:1314fb30...`) | Only needed if rebuilding inside an air-gapped network (`--build-arg NODE_IMAGE=...`); pre-built `rp-portfolio:0.5.6` image already embeds the Node 22 runtime, compiled BFF (`dist/index.mjs`), and compiled React UI + fonts (`/app/public`) |
| **Runtime external network** | **None required** | Zero external CDNs, zero external fonts, zero external databases |

---

## 8. REMOTE Plugin Registration Procedure (ReportPortal `5.15.6`)

The single manifest registers **both** sidebar entries (`Portfolio` at `menuOrder: 0` and `Project Quality` at `menuOrder: 5`) inside ReportPortal without Java/PF4J JARs or core modifications.

1. **Obtain the environment-matched manifest (recommended):**
   ```bash
   curl -fsS "https://<rp-host>/portfolio/rp-plugin-manifest.json" -o portfolio-remote-manifest.json
   ```
   Verify `"version": "0.5.6"`, `"baseUrl": "https://<rp-host>"` (no trailing slash), and both `projectPages` (`portfolio` and `project-quality`). *(If using the static template `deploy/rp-plugin/portfolio-remote-manifest.json` offline before deploy, replace `"baseUrl"` with your target origin.)*
2. **Register in ReportPortal:**
   - **Option A (Admin UI):** Sign in as `ADMINISTRATOR` → **Administrate → Plugins → Upload** → upload `portfolio-remote-manifest.json`.
   - **Option B (API):**
     ```bash
     curl -sS -X POST "https://<rp-host>/api/v1/plugin" \
       -H "Authorization: Bearer ${RP_ADMIN_TOKEN}" \
       -F "file=@portfolio-remote-manifest.json;type=application/json"
     ```
3. **Upgrading an existing registration (e.g. `0.4.0` → `0.5.6`):**
   - Look up the existing `portfolio-overview` numeric plugin ID via `GET /api/v1/plugin`, remove it via Admin UI (**Uninstall**) or `DELETE /api/v1/plugin/<id>`, then upload the `0.5.6` manifest.

---

## 9. Health Checks & Smoke Tests

```bash
RP_HOST="https://<rp-host>"

# 1. Unauthenticated infrastructure & security checks
curl -sS -o /dev/null -w "/portfolio -> %{http_code}\n" "${RP_HOST}/portfolio"                    # 302 -> /portfolio/
curl -sS -w " -> %{http_code}\n" "${RP_HOST}/portfolio/healthz"                                   # 200 {"status":"ok"}
curl -sS -I "${RP_HOST}/portfolio/" | grep -iE "HTTP/|x-frame-options|content-security-policy"    # 200, SAMEORIGIN, frame-ancestors 'self'
curl -sS -o /dev/null -w "/portfolio/api/overview (unauth) -> %{http_code}\n" "${RP_HOST}/portfolio/api/overview"  # 401
curl -fsS "${RP_HOST}/portfolio/rp-plugin-manifest.json" | grep '"version"'                       # "0.5.6"

# 2. Authenticated browser verification
# Sign in to ${RP_HOST}/ui/ with an authorized user and verify:
# - Sidebar "Portfolio"        -> ${RP_HOST}/ui/#<project>/plugin/portfolio
# - Sidebar "Project Quality"  -> ${RP_HOST}/ui/#<project>/plugin/project-quality
#   Check Overview (Summary & History single-row toolbar), Failures, Compare, Stability & Timing,
#   language switcher (en / zh-CN / zh-TW), Light/Dark toggle, and zero browser console/page errors.
```

---

## 10. Verified Regression Results (`0.5.6`)

Executed against the frozen `0.5.6` source tree and live `kind-rp2607` sandbox (Helm Revision `16`):

| Verification Suite | Scope | Result |
|---|---|---|
| `prototype` TypeScript (`npm run typecheck`) | Full UI + i18n + Project Quality types | **PASS (`0` errors)** |
| `prototype` Vitest (`npx vitest run`) | `13` test files (rules, portfolio, projects, DTO, route, state, DI, V1.1 craft + Summary/History toolbar, i18n `1,253`-key parity & HK/CN invariants) | **`155 / 155` PASS** |
| `prototype` Production Build (`npm run build`) | Vite bundle + self-hosted fonts | **PASS** |
| `bff` TypeScript (`npm run typecheck`) | Full BFF + project analytics + manifest | **PASS (`0` errors)** |
| `bff` Vitest (`npx vitest run`) | `5` test files (adapter, authz, server + `0.5.6` manifest check, project analytics, PD-DI-01..34) | **`31 / 31` PASS** |
| `bff` Production Build (`npm run build`) | `esbuild` bundle (`dist/index.mjs`) | **PASS** |
| Python reference rules (`tools/latest_rules.py`) | Fixtures P01–P12 + R1–R3 | **`15 / 15` PASS** |
| Ruby seeder self-test (`seeder/seeder_test.rb`) | SDK 2.0.2 dry-run, guardrail, L1–L4 sync | **PASS** |
| Helm lint & template (`deploy/helm/rp-portfolio`) | Default, executive, and pilot values; default image verified `rp-portfolio:0.5.6`, Chart `rp-portfolio-0.2.0` | **PASS (`0` failures)** |
| Live Sandbox Smoke (`rp-portfolio:0.5.6`, Helm Rev `16`) | `/portfolio` `302`, `/portfolio/healthz` `200`, `/portfolio/` `200`+CSP/SAMEORIGIN, `/api/overview` unauth `401`, static↔served manifest exact match `0.5.6`, RP plugin `id=8` `0.5.6`, live Chrome Portfolio & Project Quality (`tbH=42px`, `0` page errors) | **PASS** |

---

## 11. Known Non-Blocking Limitations

- **Single-architecture local image:** The verified local image `rp-portfolio:0.5.6` is built for `linux/arm64` only and is not pushed to an external container registry; x86_64 clusters must build for `linux/amd64` from tag `v0.5.6`.
- **ReportPortal version coverage:** Verified strictly on ReportPortal `26.0.7` (`service-api` / `service-ui` `5.15.6`). ReportPortal `6.x` / `26.1+` has not been verified.
- **Low-frequency operational diagnostics:** Free-form BFF `warnings[]` strings (upstream pagination truncation or retrieval errors) remain English, and ReportPortal-defined defect subtype `longName` strings reflect the target ReportPortal instance verbatim.
- **Live multi-viewer concurrent revocation:** Verified in offline automated BFF authz tests (`authz.test.ts`, `projectDashboard.di.test.ts`); single non-admin viewer + admin isolation verified live on sandbox.

---

## 12. Rollback Procedure

- **Roll back Helm release to a previous preserved revision** (in sandbox: Rev `15` = `0.5.5`, Rev `11` = `0.5.1` V1.1 baseline, Rev `9` = `0.4.3` V1.0 frozen baseline):
  ```bash
  helm history rp-portfolio -n rp-portfolio
  helm rollback rp-portfolio <REVISION> -n rp-portfolio --wait
  ```
- **Complete removal (zero impact to ReportPortal core):**
  ```bash
  helm uninstall rp-portfolio -n rp-portfolio
  kubectl delete namespace rp-portfolio   # optional cleanup
  ```
- **Remove ReportPortal sidebar entries:** Uninstall `Quality Intelligence` (`portfolio-overview`) in **Administrate → Plugins** or call `DELETE /api/v1/plugin/<id>`.
