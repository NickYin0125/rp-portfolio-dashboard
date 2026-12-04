# Quality Intelligence Suite V1.1 — Current Frozen Release (`0.5.7`)

> **Authoritative Release Guide for Deployment & Offline Packaging.**
> Machine-readable counterpart: [RELEASE_MANIFEST.json](RELEASE_MANIFEST.json).

---

## 1. Current Frozen Product Version

| Field | Value |
|---|---|
| **Product Release** | Quality Intelligence Suite **V1.1** (Maintenance Patch Release — Frozen) |
| **Application Version** | **`0.5.7`** |
| **Helm Chart** | `rp-portfolio` version **`0.2.1`** (`appVersion: "0.5.7"`) |
| **Container Image** | `rp-portfolio:0.5.7` |
| **REMOTE Plugin Manifest** | `portfolio-overview` (`Quality Intelligence`), version **`0.5.7`** |
| **Source Branch / Tag** | `v1.1-product-craft` / annotated tag **`v0.5.7`** |
| **Rollback Baseline** | **`0.5.6`** (tag **`v0.5.6`**, Helm Chart `0.2.0`, sandbox Helm Revision `16`, `sha256:f6209c0d27d8...`) |
| **Tested ReportPortal Target** | ReportPortal **`26.0.7`** (`service-api` & `service-ui` **`5.15.6`**) |
| **Supported Locales** | `en` (`en-GB`), `zh-CN` (`zh-CN`), `zh-TW` (`zh-HK`, Hong Kong FinTech register) |

### What Changed in `0.5.7` (Since `0.5.6`)

Targeted maintenance patch addressing two large-scale validation findings (no UI redesign, table layout changes, or governance modifications):

1. **`SCALE-01` (P1) — Complete Bounded BFF History Retrieval (`bff/src/project/service.ts`, `analytics.ts`):**
   - Replaced single-page `getItemHistory` (`page: 1, size <= 100`) with paginated cohort history retrieval (`page.size <= 100`, bounded concurrency `c = 2`, safety cap `maxPages = 30` / up to `3,000` failed `testCaseHash` groups) using $O(F \cdot D)$ inverted `Map` indexing and per-item deduplication across overlapping pages and non-statistical `retryOf` child rows.
   - Added short-TTL viewer+project-scoped `historyCache` (`30s`, bypassed on `?refresh=1`, evicted on `403`/permission change; **never** caches partial/failed results).
   - Preserves baseline-to-candidate transitions on partial/capped/failed page retrieval while surfacing explicit diagnostics (`analysis.warnings` alert in Failures, optional `historyRetrieval` summary, optional `historyIncomplete` flag with localized `en`/`zh-CN`/`zh-TW` caption and tooltips).
   - Restored exact lifecycle reconciliation on 2,000-case / 560-failure stress launch `#4281`: `180` `Passed → Failed`, `60` `Reintroduced` (previously `226` / `14`), `300` `Persistent Failure`, `20` `Candidate-only`, and `560/560` uniform 4-run history strips.
2. **`SCALE-02` (P2) — Long Unbreakable Token Overflow Protection (`prototype/src/styles/project.css`):**
   - Added `min-width: 0; overflow-wrap: anywhere; word-break: normal;` on `.pj-case-display` and `.pj-case-title` so long uninterrupted tokens wrap cleanly inside allocated table cells across Failures, Compare, and Stability without altering ordinary word wrapping or column widths.

---

## 2. Exact Source & Deployment Artifact References

- **GitHub Repository:** `https://github.com/NickYin0125/rp-portfolio-dashboard.git`
- **Authoritative Release Branch (Remote Default):** `v1.1-product-craft`
- **Immutable Release Tag:** `v0.5.7` (exact Git commit SHA is recorded on annotated tag `v0.5.7`)
- **Preserved Prior Release Tags:** `v0.5.6` (`0.5.6`, Helm Rev `16` rollback baseline), `v1.1.0` (`0.5.1`, Helm Rev `11`), `v1.0.0` (`0.4.3`, Helm Rev `9`)
- **Dockerfile:** [deploy/Dockerfile](deploy/Dockerfile) (build context: repository root `.`)
- **Helm Chart:** [deploy/helm/rp-portfolio/](deploy/helm/rp-portfolio/Chart.yaml) (`Chart.yaml` `0.2.1`, `values.yaml`, `templates/`)
- **Example Values:**
  - Single-stream template: [deploy/helm/rp-portfolio/values.pilot.example.yaml](deploy/helm/rp-portfolio/values.pilot.example.yaml)
  - Multi-project sandbox reference: [deploy/helm/rp-portfolio/values.executive.yaml](deploy/helm/rp-portfolio/values.executive.yaml)
  - Standalone stream schema example: [config/pilot-streams.example.yaml](config/pilot-streams.example.yaml)
- **REMOTE Plugin Manifest:**
  - Repository template: [deploy/rp-plugin/portfolio-remote-manifest.json](deploy/rp-plugin/portfolio-remote-manifest.json) (`version: "0.5.7"`)
  - Runtime dynamic endpoint (recommended for registration): `GET /portfolio/rp-plugin-manifest.json` (`version: "0.5.7"`)
- **Local Verified Container Image (`linux/arm64`, local Docker store only — not pushed to a remote registry):**
  - Tag: `rp-portfolio:0.5.7`
  - Docker Image Config ID (`docker-image-config-sha256`): `sha256:286fdccb92e1fa177eef10410a0f980c62dfa4a6951727e007c6bb9ecef09171` (`165,235,330` bytes)
  - Built At (UTC): `2026-12-04T13:08:50Z`
  - Registry Manifest Digest: `null` (not published to an external registry)
  - Verified byte-length parity with approved candidate `rp-portfolio:0.5.7-rc1` (`sha256:dc9660623b0b...`, `165,235,330` bytes) — UI bundle hashes `index-CqTcVJ2p.css` and `index--3LOTJwv.js` unchanged.

---

## 3. Capabilities Included in V1.1 (`0.5.7`)

Quality Intelligence Suite runs as an independent, read-only, same-origin service (**Option B**, zero ReportPortal core modifications) exposing two native ReportPortal sidebar views:

1. **Portfolio Overview (`/portfolio/?embed=rp`, plugin slug `portfolio`, `menuOrder: 0`):**
   - Executive roll-up across authorized projects and governed `pf.*` reporting streams: Reporting Confidence, Test Quality, Execution Reliability, Project Health, Management Attention ranking, cross-filtering, Project side panel, and Stream detail drill-down.
   - Strict qualification rules (`DEFAULT` mode, completed runs, allowed `pf.run_type`, cadence + grace freshness, isolated excluded/interrupted/overdue states).
2. **Project Quality Intelligence (`/portfolio/?embed=rp&app=project`, plugin slug `project-quality`, `menuOrder: 5`):**
   - Four analytical workspaces: **Overview**, **Failures** (with complete bounded paginated cohort history retrieval, explicit partial-history disclosure, native defect triage, clickable History Strip, and unbreakable-token wrap protection), **Compare** (Baseline vs Candidate eligibility, 3×3 exact `testCaseId` transition matrix, outside-matrix exceptions), and **Stability & Timing** (multi-run outcome variability, same-run retry dependency, wall-clock vs attempt timing regressions, Diagnostic Ledger).
   - On-demand **Evidence Inspector** drawer with native ReportPortal deep links, retry attempt breakdown, cohort history tiles, and log snippet copy.
3. **Enterprise Craft & Localization:**
   - Trilingual UI (`en`, `zh-CN`, `zh-TW` Hong Kong FinTech register) persisted in `localStorage['portfolio.locale']`, Light & Dark themes, Compact & Comfortable table density, zero external CDN/font dependencies (Geist & Geist Mono bundled locally).

---

## 4. Build Procedure

Run from the repository root checked out at tag `v0.5.7`:

```bash
git fetch --tags origin
git checkout v0.5.7

# Standard local build (host architecture)
docker build -f deploy/Dockerfile -t rp-portfolio:0.5.7 .

# Target a specific cluster CPU architecture (e.g. linux/amd64 for x86_64 Kubernetes nodes)
docker buildx build --platform linux/amd64 \
  -f deploy/Dockerfile \
  -t <private-registry>/rp-portfolio:0.5.7 \
  --load .

# Air-gapped / private base-image mirror override
docker build -f deploy/Dockerfile \
  --build-arg NODE_IMAGE=<private-registry>/node:22-alpine \
  -t <private-registry>/rp-portfolio:0.5.7 .
```

**Verify image identity after build:**
```bash
docker inspect rp-portfolio:0.5.7 \
  --format 'Id={{.Id}} Arch={{.Architecture}} OS={{.Os}} Size={{.Size}}'
```

---

## 5. Helm Installation & Upgrade Procedure

A default Chart installation (`deploy/helm/rp-portfolio`, Chart `0.2.1`) renders **`image: "rp-portfolio:0.5.7"`** automatically unless overridden.

```bash
# 1. Create or reuse an environment-specific values file (NEVER commit secrets into values files)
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
| `image.tag` | — | `"0.5.7"` | Immutable release image tag |
| `image.pullPolicy` | — | `IfNotPresent` | Use `IfNotPresent` or `Never` when pre-loading images onto air-gapped nodes |
| `ingress.annotations` | — | `{}` | TLS / cert-manager / proxy timeout annotations if required |
| `ingress.path` | `PORTFOLIO_BASE_PATH` | `/portfolio` | Same-origin Prefix path |
| `service.port` / `targetPort` | `PORT` | `8090` | ClusterIP service and container port |
| `upstream.timeoutMs` | `RP_TIMEOUT_MS` | `8000` | Per-request upstream timeout (ms) |
| `bff.cacheTtlMs` | `CACHE_TTL_MS` | `0` | Per-viewer in-memory portfolio snapshot cache TTL (`0` = disabled) |
| `bff.scanPageSize` | `SCAN_PAGE_SIZE` | `100` | Launches per page (`max 300`) |
| `bff.scanMaxPages` | `SCAN_MAX_PAGES` | `10` | Max launch scan pages per stream |
| `bff.scanMaxMs` | `SCAN_MAX_MS` | `12000` | Launch scan time budget per stream (ms) |
| `bff.adminSeeAllProjects` | `ADMIN_SEE_ALL_PROJECTS` | `false` | `false` restricts `ADMINISTRATOR` to explicit `assignedProjects`; `true` shows all configured projects to admins |

**Security rule:** Never place ReportPortal API keys, tokens, or passwords in Helm values, ConfigMaps, or Git. Authentication is 100% delegated per viewer via the viewer's own same-origin ReportPortal Bearer session.

---

## 7. Image Dependencies & Offline Deployment Considerations

| Artifact | Availability State | Action Needed for Offline Packaging |
|---|---|---|
| **Git source, Helm Chart, Manifest template** | Available on GitHub (`v1.1-product-craft`, tag `v0.5.7`) | Clone/archive tag `v0.5.7` into offline transfer bundle |
| **`rp-portfolio:0.5.7` container image** | Local Docker store ONLY (`linux/arm64`, `sha256:286fdc...`); **NOT published to any remote registry** | Export via `docker save` (or rebuild for `linux/amd64` if target Kubernetes nodes are x86_64), transfer tar, and `docker load` / `ctr -n k8s.io images import` / push to internal registry |
| **Build-time base image** | `public.ecr.aws/docker/library/node:22-alpine` (`sha256:1314fb30...`) | Only needed if rebuilding inside an air-gapped network (`--build-arg NODE_IMAGE=...`); pre-built `rp-portfolio:0.5.7` image already embeds the Node 22 runtime, compiled BFF (`dist/index.mjs`), and compiled React UI + fonts (`/app/public`) |
| **Runtime external network** | **None required** | Zero external CDNs, zero external fonts, zero external databases |

---

## 8. REMOTE Plugin Registration Procedure (ReportPortal `5.15.6`)

The single manifest registers **both** sidebar entries (`Portfolio` at `menuOrder: 0` and `Project Quality` at `menuOrder: 5`) inside ReportPortal without Java/PF4J JARs or core modifications.

1. **Obtain the environment-matched manifest (recommended):**
   ```bash
   curl -fsS "https://<rp-host>/portfolio/rp-plugin-manifest.json" -o portfolio-remote-manifest.json
   ```
   Verify `"version": "0.5.7"`, `"baseUrl": "https://<rp-host>"` (no trailing slash), and both `projectPages` (`portfolio` and `project-quality`). *(If using the static template `deploy/rp-plugin/portfolio-remote-manifest.json` offline before deploy, replace `"baseUrl"` with your target origin.)*
2. **Register in ReportPortal:**
   - **Option A (Admin UI):** Sign in as `ADMINISTRATOR` → **Administrate → Plugins → Upload** → upload `portfolio-remote-manifest.json`.
   - **Option B (API):**
     ```bash
     curl -sS -X POST "https://<rp-host>/api/v1/plugin" \
       -H "Authorization: Bearer ${RP_ADMIN_TOKEN}" \
       -F "file=@portfolio-remote-manifest.json;type=application/json"
     ```
3. **Upgrading an existing `0.5.6` registration → `0.5.7`:**
   - Sidebar iframe URLs (`/portfolio/?embed=rp` and `/portfolio/?embed=rp&app=project`) are unchanged, so upgrading the Helm release serves `0.5.7` immediately. To synchronize the plugin version badge displayed in **Administrate → Plugins** to `0.5.7`, uninstall the existing `portfolio-overview` entry as `ADMINISTRATOR` and re-upload the `0.5.7` manifest.

---

## 9. Health Checks & Smoke Tests

```bash
RP_HOST="https://<rp-host>"

# 1. Unauthenticated infrastructure & security checks
curl -sS -o /dev/null -w "/portfolio -> %{http_code}\n" "${RP_HOST}/portfolio"                    # 302 -> /portfolio/
curl -sS -w " -> %{http_code}\n" "${RP_HOST}/portfolio/healthz"                                   # 200 {"status":"ok"}
curl -sS -I "${RP_HOST}/portfolio/" | grep -iE "HTTP/|x-frame-options|content-security-policy"    # 200, SAMEORIGIN, frame-ancestors 'self'
curl -sS -o /dev/null -w "/portfolio/api/overview (unauth) -> %{http_code}\n" "${RP_HOST}/portfolio/api/overview"  # 401
curl -fsS "${RP_HOST}/portfolio/rp-plugin-manifest.json" | grep '"version"'                       # "0.5.7"

# 2. Authenticated browser verification
# Sign in to ${RP_HOST}/ui/ with an authorized user and verify:
# - Sidebar "Portfolio"        -> ${RP_HOST}/ui/#<project>/plugin/portfolio
# - Sidebar "Project Quality"  -> ${RP_HOST}/ui/#<project>/plugin/project-quality
#   Check Overview, Failures (>100 failures full cohort history & long token wrapping), Compare,
#   Stability & Timing, language switcher (en / zh-CN / zh-TW), Light/Dark toggle, and 0 console/page errors.
```

---

## 10. Verified Regression Results (`0.5.7`)

Executed against the frozen `0.5.7` source tree and live `kind-rp2607` sandbox (Helm Revision `18`, pod `rp-portfolio-658c8787cf-bft27`):

| Verification Suite | Scope | Result |
|---|---|---|
| `prototype` TypeScript (`npm run typecheck`) | Full UI + i18n + Project Quality types | **PASS (`0` errors)** |
| `prototype` Vitest (`npx vitest run`) | `13` test files (rules, portfolio, projects, DTO, route, state, DI, V1.1 craft, i18n `1,257`-key parity & HK/CN invariants) | **`155 / 155` PASS** |
| `prototype` Production Build (`npm run build`) | Vite bundle + self-hosted fonts (`index-CqTcVJ2p.css`, `index--3LOTJwv.js`) | **PASS** |
| `bff` TypeScript (`npm run typecheck`) | Full BFF + project analytics + paginated history + manifest | **PASS (`0` errors)** |
| `bff` Vitest (`npx vitest run`) | `6` test files (adapter, authz, server + `0.5.7` manifest check, project analytics, PD-DI-01..34, **+ `12` new `SCALE-01` history pagination tests**) | **`43 / 43` PASS** |
| `bff` Production Build (`npm run build`) | `esbuild` bundle (`dist/index.mjs`, `450.6kb`) | **PASS** |
| Python reference rules (`tools/latest_rules.py`) | Fixtures P01–P12 + R1–R3 | **`15 / 15` PASS** |
| Ruby seeder self-test (`seeder/seeder_test.rb`) | SDK 2.0.2 dry-run, guardrail, L1–L4 sync | **PASS** |
| Helm lint & template (`deploy/helm/rp-portfolio`) | Default, executive, and pilot values; default image verified `rp-portfolio:0.5.7`, Chart `rp-portfolio-0.2.1` | **PASS (`0` failures)** |
| Large-scale stress validation (`qi-ui-stress-validation`, `4 × 2,000` leaves, `#4280 → #4281`) | Exact oracle reconciliation: `180` `Passed → Failed`, `60` `Reintroduced`, `300` `Persistent` (`101×2 / 102×3 / 97×4`), `20` `Candidate-only`, `560/560` 4-run strips, `6/6` pages (`c=2`), `8/8` Evidence Inspector parity, Compare `−4.00 pp` / `1,960` matches, `0` warnings; BFF warm latency `−31.7%` median (`941.8 → 643.7 ms`), cold parity (`6,660.6 → 6,806.4 ms` med) | **PASS** |
| Browser matrix (`SCALE-02`, `Chrome/158.0.8127.108`) | `16` states (`Failures` + `Compare`, `1440px`/`1024px`, `compact`/`comfortable`, `light`/`dark`, `en`/`zh-CN`/`zh-TW`, unbreakable tokens `stress-txt-no-whitespace-11/12/14/15`): `0` text overflows, `0` adjacent overlaps, `0` page horizontal overflow, `0` console/page errors | **PASS** |
| Live Sandbox Smoke (`rp-portfolio:0.5.7`, Helm Rev `18`) | `/portfolio` `302`, `/portfolio/healthz` `200`, `/portfolio/` `200`+CSP/SAMEORIGIN, `/api/overview` unauth `401` / auth `200`, static↔served manifest exact match `0.5.7`, live `#4281` `180/60/300/20` + `{4: 560}`, Compare `−4.00 pp`, Chrome smoke `0` errors | **PASS** |

---

## 11. Known Non-Blocking Limitations

- **Single-architecture local image:** The verified local image `rp-portfolio:0.5.7` is built for `linux/arm64` only and is not pushed to an external container registry; x86_64 clusters must build for `linux/amd64` from tag `v0.5.7`.
- **Sandbox registered RP plugin badge:** In the local sandbox, ReportPortal's stored `portfolio-overview` REMOTE plugin metadata remains registered at `0.5.6` (re-uploading requires an `ADMINISTRATOR` session), while `/portfolio/rp-plugin-manifest.json` and the running pod serve **`0.5.7`**. Fresh offline deployments uploading `/portfolio/rp-plugin-manifest.json` register `0.5.7` directly.
- **History pagination upper bound:** Default safety bound `historyMaxPages = 30` (`page.size = 100`) retrieves up to **`3,000`** distinct failed `testCaseHash` groups per launch; beyond that bound, partial-history warnings and `historyIncomplete: true` flags are surfaced explicitly without silently claiming complete history.
- **ReportPortal version coverage:** Verified strictly on ReportPortal `26.0.7` (`service-api` / `service-ui` `5.15.6`). ReportPortal `6.x` / `26.1+` has not been verified.
- **Low-frequency operational diagnostics:** Free-form BFF `warnings[]` strings remain English, and ReportPortal-defined defect subtype `longName` strings reflect the target ReportPortal instance verbatim.

---

## 12. Rollback Procedure

- **Roll back Helm release to frozen `0.5.6` baseline (or earlier preserved revision)** (in sandbox: **Rev `16` = `0.5.6`**, Rev `15` = `0.5.5`, Rev `11` = `0.5.1` V1.1 baseline, Rev `9` = `0.4.3` V1.0 baseline):
  ```bash
  helm history rp-portfolio -n rp-portfolio
  helm rollback rp-portfolio 16 -n rp-portfolio --wait
  ```
- **Complete removal (zero impact to ReportPortal core):**
  ```bash
  helm uninstall rp-portfolio -n rp-portfolio
  kubectl delete namespace rp-portfolio   # optional cleanup
  ```
- **Remove ReportPortal sidebar entries:** Uninstall `Quality Intelligence` (`portfolio-overview`) in **Administrate → Plugins** or call `DELETE /api/v1/plugin/<id>`.
