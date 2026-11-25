# 01 — Environment Baseline

Discovery date: **2026-11-24** (probes 13:47–14:20 UTC). All probes read-only.
Evidence labels: `E1` documentation/source inspection, `E2` local read-only probe. IDs (`EVxx`) resolve in [EVIDENCE_INDEX.md](EVIDENCE_INDEX.md).

## 1. Verified endpoints

| Item | Verified value | Evidence |
|---|---|---|
| Host resolution from the agent machine | `rp-2607.localhost` → `127.0.0.1` / `::1` (macOS resolver) | E2 · EV01 |
| UI | `http://rp-2607.localhost:18080/ui/` → 200 `text/html`, served by nginx | E2 · EV01 |
| API base | `http://rp-2607.localhost:18080/api/` (`/api/info` public; everything else 401 without a token) | E2 · EV02, EV07 |
| Authorization service | `http://rp-2607.localhost:18080/uat/` | E2 · EV03 |
| Anonymous video bucket | `http://rp-2607.localhost:18080/automation-videos` → MinIO (**must not be surfaced by the portfolio**) | E2 · EV06 |

## 2. Version correction (important)

The brief's "26.0.7" is the **ReportPortal product release**, not the service version. The deployed services are on the **5.15 line**:

| Component | Deployed | Source |
|---|---|---|
| Product release / Helm chart | 26.0.7 / official chart 26.10.26, wrapper chart 1.3.1 | E1 · EV05 (repo record `docs/reviews/2026-10-31-reportportal-26.0.7-compatibility.md`) |
| service-api | **5.15.6** (`rc/5.15.6-5a23b218…`) | E2 · EV02, EV04 |
| service-ui | **5.15.6** (image tag; bundle hashes captured) | E2 · EV04, EV09 |
| service-authorization (uat) | 5.15.2 | E2 · EV03 |
| service-index / jobs / analyzer | 5.15.2 / 5.15.3 / 5.15.6 | E2 · EV02, EV04 |
| PostgreSQL / RabbitMQ / OpenSearch | 18.6 / 4.4.0-management / 3.9.0 | E2 · EV04 |
| Plugin runtime in service-api | pf4j 3.15.0, plugin-api 5.15.1, commons-dao 5.15.8, Java 21, Spring Boot 3.5.16 | E1 · EV33 |

**Upstream has already moved on.** service-api / service-ui **6.0.0** exist (the ReportPortal 26.1 line: organizations, new roles). The local login page advertises "ReportPortal 26.1 is live". Public docs and the current `plugin-template` HEAD target 6.0, **not** this deployment (EV11, EV32, EV38).

## 3. Deployment boundaries

| Boundary | Observation | Evidence |
|---|---|---|
| Runtime | kind cluster `rp2607` (Kubernetes 1.35.8), kubeconfig `~/.kube/rp2607.config`; the global kube context was not touched | E2 · EV04 |
| Namespace | `reportportal`: api, ui, uat, index, jobs, analyzer, postgres, rabbitmq, opensearch, minio | E2 · EV04 |
| Ingress | Traefik v3.7.14, **single host, path-routed**: `/`→index, `/ui`→ui, `/uat`→uat, `/api`→api, `/automation-videos`→minio | E2 · EV06 |
| Host exposure | Docker publishes only `127.0.0.1:18080` (→ NodePort 30080) | E2 · EV01 |
| Plugin storage in API pod | `rp.plugins.rootDir=/tmp/plugins`, loader cron `PT10S` | E1 · EV37 |
| Retention | project `job.keepLaunches=7776000` s (90 d), `keepLogs`/`keepScreenshots` = 14 d, `interruptJobTime=86400` s (24 h) | E2 · EV23 |

Implication: a new same-origin path (for example `/portfolio`) is technically possible by adding one Ingress rule on the same host. **Not done**: it is a deployment change.

## 4. Authentication model

| Item | Observation | Evidence |
|---|---|---|
| SSO | `server.users.sso=false`; accounts are `INTERNAL` | E2 · EV02, EV13 |
| UI session | After login, the UI stores `localStorage.token = {type:"Bearer", value:<JWT>}`. Before login it holds only the public UI OAuth client credential (`Basic`, 12 chars) | E2 · EV12 |
| JWT | `HS256` (shared secret), `client_id=ui`, `scopes=[ui]`, `authorities=[ROLE_<accountRole>]`, **24 h lifetime** | E2 · EV12 |
| API keys | Bound to a **user** and inheriting all of that user's roles; there is no project-scoped or read-only key | E1 · EV28 |
| Project roles | `OPERATOR < CUSTOMER < MEMBER < PROJECT_MANAGER`, plus account role `ADMINISTRATOR` ("GOD": bypasses project membership) | E1/E2 · EV03, EV26, EV29 |

Discovery authenticated **once**, as `superadmin`, through the normal RP login page in the in-app browser, using credentials the owner supplied in chat. The credential was not stored, echoed, or written to any file. Every request after that was a `GET`. Because `superadmin` is an `ADMINISTRATOR`, **per-user visibility for non-admins could not be observed live** (see §7).

## 5. Installed plugins and UI extension capability

* Installed plugins: built-in `ldap`, `email`, `ad`, `saml` and **`junit` 1.1.0**. No UI-extension plugin is installed; `/api/v1/plugin/public` returns `[]` (E2 · EV15).
* The deployed UI bundle (`9254.app.9390bbae.js`) contains these extension-point selectors (E2 · EV09):
  `settingsTab, adminPage(+adminPages), sidebarComponent, adminSidebarComponent, launchItemComponent, integrationFormFields, integrationSettings, postIssueForm, uniqueErrorGridCellComponent, uniqueErrorGridHeaderCellComponent, projectPage(+projectPages), makeDecisionDefectCommentAddon, makeDecisionDefectTypeAddon, logStacktraceAddon, testItemDetailsAddon`.
  Source 5.15.6 also declares `loginBlock`, `loginPage` and `registrationPage` (E1 · EV10).
* Full-page plugin routes in 5.15.6 (E1 · EV10, confirmed in the bundle, EV09):
  * `#/administrate/plugin/:pluginPage/*` — `access: ADMIN_ACCESS`. **Non-admins are redirected to the dashboard.**
  * `#/:projectId/plugin/:pluginPage/*` — no role gate, but always inside a project context.
* **No organization-level or instance-level page is reachable by a normal user.** In 6.0.0 only an org settings tab and an org sidebar component are added (EV11).
* Two plugin types are supported: `EXTENSION` (UI shipped in the JAR) and **`REMOTE`** (a JSON manifest whose UI modules load from `baseUrl`; uploaded through `JsonPluginUploader`) (E1 · EV31).

## 6. Browser boundary (decisive for topology)

| Header / behaviour | Observed on rp-2607 | Consequence |
|---|---|---|
| `Content-Security-Policy` on `/ui/` | `script-src 'self' …analytics/epam hosts`; `connect-src 'self' …analytics` | Any UI loaded **inside** RP (plugin) may load scripts from, and call, **the same origin only** |
| `X-Frame-Options: DENY` (UI and API) | Present | RP cannot be iframed into a standalone portal; drill-down must be top-level navigation |
| CORS preflight from another origin | `401`, no `Access-Control-Allow-Origin` | A standalone UI on another origin cannot call the RP API from the browser; it needs a BFF |

Evidence: E2 · EV08.

## 7. Data inventory and access constraints

* **Projects: 2**, both `PERSONAL`: `superadmin_personal` (4,064 launches, 2026-10-31 → 2026-11-03) and `default_personal` (0 launches). `organization` is `null` for both (E2 · EV14).
* **Users: 2**: one `ADMINISTRATOR`, one `USER` (E2 · EV14).
* All launch data comes from this repository's QA harness (SDK 1.3.x–2.0.2), not from CI-driven product regressions. **There are no real multi-project CI streams to evaluate.**

### Checks that could not be performed (recorded as `BLOCKED`)

| Check | Why blocked | Probe for an authorized operator |
|---|---|---|
| Non-admin cross-project visibility (P04/P10 live) | Only admin credentials available; creating users is out of scope | Log in as a non-admin member of exactly one project; run `GET /api/users` and `GET /api/v1/<other_project>/launch?page.size=1` — expect `assignedProjects` = 1 and HTTP 403 `ACCESS_DENIED` |
| Least-privilege collector role (`OPERATOR`) | Requires creating a user and key | Create `portfolio-reader` with `OPERATOR` on one project; confirm GETs succeed and `POST /api/v1/<p>/launch` returns 403 |
| REMOTE / plugin UI loading | Plugin install is forbidden in Discovery | See 03 §6 PoC-A1 |
| Multi-worker / join / rerun / in-progress real data | No such launches exist (`rerun=false` ×4064, `IN_PROGRESS` ×0) | Run one SDK job with `RP_CLIENT_JOIN=true` and 2 workers, plus one with `RP_RERUN=true` |
| Upstream 5xx behaviour | Must not be induced | Scale the api deployment to 0 in a throwaway cluster during a PoC |
