# 08 — Recommendation

**Recommended option: B, staged towards B-hybrid.** Build an independent, read-only Portfolio BFF and standalone UI, served **same-origin** under the RP host (`/portfolio`) and reading RP **with each viewer's own session**. Add a thin native entry (a `REMOTE` manifest `projectPages` link) only after its PoC passes. **Option A-full is rejected at the security gate.**

## Why (evidence-backed)

1. **A native backend cannot enforce per-viewer cross-project visibility by contract.** PF4J commands receive only `projectId/projectName` + params, with no caller identity (E1 · EV39). Cross-project reads would bypass API permissions through in-process DAO access (EV26). → Brief §8 hard rejection.
2. **No manager-reachable portfolio page exists natively.** `adminPage` is `ADMIN_ACCESS` (E1 EV10, E2 EV09). `projectPage` lives inside one project, and 5.15.6 has no org or instance page; 26.1 adds only an org settings tab and sidebar component (EV11).
3. **Everything B needs was observed live on rp-2607** (E2): `/api/users → assignedProjects` (viewer scope), `/launch` with AND attribute filters, `endTime` sorting, pagination (115 ms per stream query, 2.8 s for a 4,064-launch scan), status refresh, and verified deep links. Launch statistics count Scenarios once, with retries collapsed.
4. **The browser boundary forces same-origin + BFF**: CORS is closed, CSP is `'self'`, and `X-Frame-Options: DENY` (E2 · EV08). B fits this. A standalone UI on another origin would not work, and iframing RP is impossible.
5. **Upgrade resilience:** 26.1 changes routes, the org model and the plugin toolchain (Java 25) (EV11, EV32). B confines that to a link builder and one token adapter. A would need a re-port.

## Decisive risks

| Type | Risk | Handling |
|---|---|---|
| Security | Viewer token is write-capable (24 h). No read-only RP credential exists for any collector (EV28, EV29) | B1 uses GET only, never stores or logs the token, and applies a strict CSP on portfolio pages. B2 collector only with approval, a scoped account, a Secret and GET-only egress |
| Security | Existence oracle (404 vs 403) and leaking names of hidden projects (EV26) | Authz filter before aggregation; normalised errors; config lists only approved projects |
| Compatibility | `localStorage.token` is an RP-UI detail (E2 EV12); deep-link format changes in 26.1 | Single adapter plus `/api/info` version-keyed link builder; contract test per RP release |
| Operational | One more service on the kind cluster | Single Deployment, no DB, rollback = delete Ingress rule and Deployment |
| Product | **Today no launch carries stream/env/run-type metadata**. R1 shows that with the real contract, nothing qualifies | CI must adopt `pf.*` attributes (05 §1) before the overview is meaningful. The UI says "Unknown/missing", never "Passed" |
| Product | Pass rate can be misread as a quality ranking | Fixed policy label, no ranking, reasons always visible |

## What was observed (E2) vs inferred

* **Observed:** versions (api/ui 5.15.6, uat 5.15.2, jobs 5.15.3); ingress topology; CSP, XFO and CORS; JWT shape and lifetime; 2 projects, 2 users and the installed plugins; launch fields and distributions; `/latest` = max `number` per name; filter semantics (`has`=AND, `any`=OR, `!has`≠NOT, `mode` filter rejected); statistics level and retry collapse; INTERRUPTED and empty-stat cases; pagination and latency; the deep-link route; project retention and interrupt settings.
* **Source-inspected (E1):** permission expressions, admin bypass, user-scoped API keys, role ordering and write endpoints open to any assigned role, the plugin command contract, REMOTE JSON uploader, route access in UI 5.15.6 and 6.0.0, template and toolchain drift, and the SDK config keys.
* **Inferred / design-only:** the BFF cache-sharing rule, the B2 collector controls, the hybrid entry UX, and load estimates for many projects.

## What remains unverified, with proposed probes

| Gate | Unknown | Probe |
|---|---|---|
| **G1** | Non-admin sees only assigned projects; non-member read → 403; revocation takes effect at the next `/api/users` check | Temporary non-admin test users on 2 test projects (**needs approval**: creates users) |
| G2 | Real stream data: join, multi-worker, rerun, in-progress, business date | One CI job emitting `pf.*` attributes, `RP_CLIENT_JOIN=true` with 2 workers, plus one `RP_RERUN=true` run |
| G3 | Same-origin Ingress path on Traefik and NetworkPolicy behaviour | Deploy BFF to a **scratch namespace** with an Ingress rule `/portfolio` (**needs approval**) |
| G4 | REMOTE manifest schema, non-admin rendering, MF compatibility (PoC-A1–A4) | Scratch cluster only (**plugin install needs approval**) |
| G5 | Behaviour under RP API 5xx and timeouts | Scale the api to 0 in the scratch cluster during the BFF PoC |
| G6 | Policy: should RP `ADMINISTRATOR` see all configured projects? | Product-owner decision |

## MVP implementation plan (small, reversible, gated)

1. **T1 — Contract adoption (no RP change).** Agree on the `pf.*` keys. One pilot CI stream sets `RP_ATTRIBUTES` and `RP_LAUNCH_MODE=DEBUG` for developer runs. *Exit:* `GET /launch?filter.has.compositeAttribute=pf.stream:…` returns the pilot runs.
2. **T2 — Rules library.** Port `tools/latest_rules.py` into the BFF stack with fixtures P01–P12 + R1–R3 as unit tests. *Exit:* 15/15 green in CI.
3. **T3 — BFF read path (B1).** `/portfolio/api/overview` and `/stream/{id}`: `/api/users` gate, per-project fetch, 60–120 s project-keyed cache, breaker, normalised errors, no token logging. *Exit:* contract tests against a recorded RP fixture; **G1 run with temporary non-admin users** (P04/P10 at E4).
4. **T4 — UI (Level 1 + 2)** per 06, deep links through the version-aware builder. *Exit:* a manager walkthrough under 30 s on the pilot data.
5. **T5 — Scratch deployment (G3, G5).** Scratch namespace, Ingress `/portfolio`, NetworkPolicy. *Exit:* same-origin confirmed, partial-failure demo, rollback rehearsed.
6. **T6 (optional) — Thin entry PoC (G4).** REMOTE manifest in the scratch cluster. Adopt only if it renders for non-admins without MF errors.
7. **Phase 2 (separate approval):** B2 collector, persistent store for 7- and 30-day trends, exports and acknowledgements.

## Human approval requested before

* creating any RP user, API key or role assignment (G1, B2);
* adding an Ingress rule, Deployment or NetworkPolicy to any cluster (G3, T5);
* uploading any plugin or manifest (G4, T6);
* any persistent storage (Phase 2);
* any change to CI pipelines (T1). The SDK itself needs no change.
