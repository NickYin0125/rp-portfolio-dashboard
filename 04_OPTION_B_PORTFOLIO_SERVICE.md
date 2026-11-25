# 04 — Option B: Independent Portfolio Service (+ optional thin entry)

Read-only aggregation outside service-api, exposed **same-origin** on the RP host. Nothing was deployed.

## 1. Topology (MVP)

```
                      rp-2607.localhost:18080  (Traefik, one host, path routing)
 Browser ─────────────┬─────────────┬───────────────┬──────────────────────────
 (manager, already    │ /ui  → RP UI│ /api → RP API │ /portfolio → Portfolio svc  ◄ new Ingress path (needs approval)
  logged in to RP)    │             │               │   ├─ static UI (React)
                      │             │               │   └─ /portfolio/api/* BFF
                      │             │               │          │ server-to-server, cluster DNS
                      │             │  ◄────────────┼──────────┘  GET only, viewer's own token
                      │             │               │   in-memory read model (TTL cache, last-good)
```

* **Same origin is required, not optional.** RP's CORS is closed (preflight → 401, no ACAO), so a UI on another origin cannot call RP from the browser. Same origin also lets the portfolio UI reuse the RP session (§2), and keeps the door open for a REMOTE plugin entry (CSP `script-src 'self'`) (E2 · EV08).
* RP sends `X-Frame-Options: DENY`, so drill-down is top-level navigation to `#/{project}/launches/all/{launchId}`. That route was verified to render launch 4088 (E2 · EV24).
* One container: the BFF serves the static UI. MVP needs no database and no new credentials.

## 2. Authentication and authorization (security gate)

| Step | Design | Evidence / status |
|---|---|---|
| Identity | The portfolio UI (same origin) reads the existing RP session token the RP UI itself uses (`localStorage.token`) and sends it to the BFF as `Authorization: Bearer`. The BFF never persists, logs or forwards it beyond RP `/api` | E2 · EV12 (storage shape) |
| Validation | BFF calls `GET /api/users` with that token. The JWT is HS256 with RP's secret, so the BFF must **not** validate it offline and does not hold the secret. Result cached ≤60 s keyed by SHA-256(token) | E2 · EV12, EV13 |
| Scope | `visible = assignedProjects ∩ portfolio_config.projects`. Enumerating beyond that is impossible for non-admins (admin-only `/project/list`). Policy decision: does an RP `ADMINISTRATOR` see all configured projects? (default proposed: **yes, mirroring RP**, flagged in the UI) | E1 · EV26, EV27 |
| Data reads (B1, MVP) | BFF queries each visible project **with the viewer's own token**. RP enforces authorization natively; there is no privileged collector | E1 · EV26 |
| Shared cache | Entries keyed by `(project, stream)`. A cached entry is served to viewer V **only after** V's membership in that project is confirmed (step 2). Project data is project-scoped in RP, so any member may see it | Design (E1) |
| Leakage | Rows, counts, aggregate KPIs, names and links are computed **after** filtering. RP errors are normalised (no 403/404 passthrough, which avoids the existence oracle) | E1 · EV26 |
| Revocation | Membership is re-checked per request (≤60 s cache), so the worst-case stale-authorization window is 60 s; token expiry is 24 h | E2 · EV12 |
| Excluded data | No logs, attachments, screenshots, MP4/MinIO URLs, descriptions, request bodies or item names. Launch-level aggregates and ids only | Brief §8 |

**Gate result:** passes **by design** (E1 plus E2 shape evidence). Live non-admin validation (E4) is still **BLOCKED** (01 §7) and is the first PoC gate.

### Phase 2 option B2: background collector

Needed only for freshness alerts or trends when nobody is viewing. RP has **no read-only credential**; even `OPERATOR` can edit defects, dashboards and filters through assignment-only endpoints (E1 · EV29). If B2 is approved: a dedicated non-admin account with the lowest role (`OPERATOR`, to be verified) on the portfolio projects only, its API key in a Kubernetes Secret, egress restricted to `GET` on `reportportal-api` (NetworkPolicy plus method allowlist in an egress proxy), rotation every 90 days, and an audit log. The collector's visibility **never** substitutes for viewer authorization: the BFF filter in §2 still applies.

## 3. Query strategy

Per configured stream (05):

```http
GET /api/v1/{project}/launch?filter.has.compositeAttribute=pf.stream:{s},pf.env:{e}
    &page.sort=endTime,DESC&page.size=20                       # completed + candidates (AND verified, 115 ms)
GET /api/v1/{project}/launch?filter.has.compositeAttribute=pf.stream:{s},pf.env:{e}
    &filter.eq.status=IN_PROGRESS&page.size=5                   # running
GET /api/v1/{project}/launch/status?ids=…                       # cheap refresh of running ids
```

* Exclusions (`pf.run_type=debug|adhoc`) are applied **client-side**, because `filter.!has` is not a simple NOT (E2 · EV36). DEBUG-mode launches are already excluded by `/launch` (E2 · EV19).
* `page.size` is capped by the BFF at 300, since the server accepted 1000 (E2 · EV19).
* Concurrency: 2 per project, 8 global; timeout 5 s; 2 retries with jitter; per-project circuit breaker. If a project fails, its rows go to `availability: unavailable` with last-good age, and other projects stay visible (P05; logic verified in 05).
* Cost observed: a targeted stream query takes about 115 ms, and a full 4,064-launch history scan takes 2.8 s (E2 · EV16, EV36). For 20 projects × 3 streams at a 90 s TTL, that is roughly 2 req/s when the cache is cold (estimate).

## 4. Read model

Snapshot rows as in 05 §6 (`portfolio_snapshot`), plus `last_good`, `fetch_status`, `fetched_at`, `rp_version`. MVP keeps them in memory, with optional JSON snapshot files on a PVC. **Persistent storage is Phase 2 and needs approval** (trends, exports, acknowledgements).

## 5. Deployment footprint (proposed, not done)

| Item | MVP |
|---|---|
| Workload | 1 Deployment (BFF + static UI), 1 Service, 1 Ingress path rule `/portfolio` on `rp-2607.localhost` |
| Config | `streams.yaml` (Git-managed ConfigMap). No secrets in B1 |
| Network | NetworkPolicy: ingress from Traefik only; egress only to `reportportal-api:8585` |
| Observability | Per-project fetch latency and status, cache age, authz-filter counts (numbers only), structured logs **without** tokens or project names of filtered-out rows |
| Rollback | Delete the Ingress rule and Deployment; RP is untouched |

## 6. Coupling and risks

| Risk | Mitigation |
|---|---|
| `localStorage.token` is an RP-UI implementation detail (E2) | Isolate it in one adapter; detect absence and show "Sign in to ReportPortal" linking to `/ui/#login`; re-check on each RP upgrade |
| Deep-link format changes in 26.1 (`/organizations/:org/projects/:project/…`) | Link builder keyed on `/api/info` `build.version`; contract test per RP release |
| Viewer token is write-capable and 24 h | BFF uses it only for GETs to `/api`, never stores it, uses TLS in production, and the portfolio UI applies a strict CSP of its own |
| Fan-out under many viewers | Project-keyed shared cache (§2); B2 collector only if needed |
| Becoming a second reporting platform | Launch-level aggregates only; every row links to native RP for evidence |

## 7. Thin native entry (B-hybrid, optional)

Evaluated separately from the standalone UI. Option 1 is a `REMOTE` JSON-manifest plugin with a `projectPages` module whose `baseUrl` is the same-origin `/portfolio/ui/`, giving a sidebar icon and full page inside the active project. Option 2 is a plain link (for example RP dashboard markdown, or an organization bookmark). Both are **deferred to a gated PoC** (03 §6, PoC-A1–A4): schema, non-admin rendering and MF compatibility are unverified, and installation is an admin configuration change.
