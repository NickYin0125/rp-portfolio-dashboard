# 03 — Option A: Native ReportPortal Plugin

Scope: a PF4J JAR (backend) plus a Module Federation UI extension, installed into the deployed **service-api / service-ui 5.15.6**. Nothing was installed.

## 1. Integration points available in 5.15.6

| Extension point | Who can reach it | Portfolio fit | Evidence |
|---|---|---|---|
| `uiExtension:adminPage` → `#/administrate/plugin/:page` | **ADMINISTRATOR only** (`access: ADMIN_ACCESS`, non-admins redirected) | ✗ Managers are not instance admins; making them admins is privilege escalation (hard rejection) | E1 EV10 · E2 EV09 |
| `uiExtension:projectPage` → `#/:projectId/plugin/:page` | Any member of the active project; sidebar icon only if `payload.icon` is set | △ Full page, but **always inside one project**. It can render cross-project data from a backend, but navigation semantics are project-scoped | E1 EV10 · E2 EV09 |
| `uiExtension:sidebarComponent` | Any user in project layout | △ Entry link only | E1 EV10 |
| Org-level page | **Does not exist** in 5.15.6. 6.0.0 adds only `organizationSettingsTab` and `organizationSidebarComponent` | ✗ | E1 EV11 |
| `launchItemComponent`, `testItemDetailsAddon`, … | Per-launch or per-item widgets | ✗ Not a portfolio surface | E1 EV10 |

## 2. Backend feasibility (PF4J)

* The documented backend entry is `PUT /api/v1/plugin/{projectName}/{pluginName}/common/{command}`, guarded by `ASSIGNED_TO_PROJECT` **for that one project**. The plugin command receives only `executionParams` plus `projectId`/`projectName`. **The caller's identity and project list are not passed** (E1 · EV39).
* A cross-project aggregation command can therefore only:
  * (a) read RP data through `commons-dao` repositories in-process, which **bypasses API permission checks**; or
  * (b) reach into Spring `SecurityContextHolder`, which is undocumented, version-coupled and breaks under the `async` command mode.
  Neither path enforces per-viewer visibility by contract. **Security gate: not passed.**
* `PUT /api/v1/plugin/public/{pluginName}/{command}` is **unauthenticated** (E1 · EV39). Portfolio data must never be exposed there.
* Workload isolation: the plugin runs inside the service-api JVM that also ingests SDK reports. Polling and aggregation would compete with reporting; there is no separate resource boundary or circuit breaker (E1, architecture).

## 3. Build and toolchain compatibility

| Item | Deployed 5.15.6 | Official `plugin-template` | Gap |
|---|---|---|---|
| JDK | 21 | HEAD `a669ba2` (2026-10-22): **Java 25** toolchain | Must downgrade |
| Host API | plugin-api 5.15.1, commons-dao 5.15.8, pf4j 3.15.0, Spring Boot 3.5.16 | HEAD: `com.github.reportportal:service-api:9fe6be0` via jitpack, an **ancestor of 6.0.0, diverged from 5.15.6 by 555/344 commits**. Earlier template commits: plugin-api **5.12.0** | No template revision matches 5.15.x. Hand-pin and maintain a fork |
| UI | React 18.2.0, webpack 5, `remoteEntity.js` loader, MF shared scope | React 18.3.1, MF `remoteEntity.js`, includes org-level nav types from 6.0 | Shared-singleton version mismatch. The repo already recorded "UI shared-module version warnings" on this deployment |
| Install | `POST /api/v1/plugin` multipart, **ADMIN_ONLY**; loaded from `/tmp/plugins` by a 10 s cron | — | Every release requires an admin upload; rollback means re-uploading the previous JAR (untested) |

Evidence: E1 · EV32, EV33, EV37, EV05.

## 4. Upgrade resilience

The 26.1 / 6.0 line changes the project route to `/organizations/:org/projects/:project/…` (affecting both plugin pages and launch deep links), introduces organizations and new roles, and rebases the plugin template on Java 25. An A-plugin built for 5.15.6 must be **re-ported** on that upgrade (E1 · EV11, EV32).

## 5. Minimal proof-of-compatibility design (not deployed)

```
service-ui 5.15.6 ──MF──► portfolio plugin UI (projectPage "Portfolio", icon in sidebar)
                              │  same-origin fetch (CSP connect-src 'self')
                              ▼
service-api 5.15.6 ── PF4J ─► portfolio plugin backend command `portfolio_summary`
                              │  commons-dao reads (bypass API authz!)  ◄── security gate fails here
                              ▼
                         PostgreSQL (RP schema)
```

* **A-full (UI + backend in JAR): not recommended.** The security gate fails (no caller identity in commands), and it has the highest version coupling and no workload isolation.
* **A-UI-only (thin entry):** a `projectPage` or `sidebarComponent` that links to, or renders, data from an external same-origin BFF. This is not Option A; it is the embedded half of **B-hybrid**. The lowest-coupling form is a **`REMOTE` plugin**: a JSON manifest (`$schema`, `id`, `group`, modules such as `projectPages`, `baseUrl`) registered through `JsonPluginUploader`, with no JAR and no code in service-api (E1 · EV31). CSP `script-src 'self'` means `baseUrl` must be **same-origin**, for example `/portfolio/ui/`.

## 6. Unverified, with proposed probes (need approval)

| ID | Unknown | Probe (throwaway cluster or approved window) |
|---|---|---|
| PoC-A1 | Exact REMOTE manifest schema (schema files ship in a dependency mapped from `https://schema.reportportal.io/` → `classpath:schema/`) | `kubectl exec` into the api pod and list `schema/` on the classpath (read-only), or read the commons source at the 5.15.x tag |
| PoC-A2 | Does a REMOTE `projectPages` module render for a non-admin member, and is the icon placed in the sidebar? | Upload the manifest as admin in a scratch cluster; log in as a member |
| PoC-A3 | MF shared-scope compatibility (React 18.2 host) | Build the remote against `react@18.2.0` singleton; check the console for shared warnings |
| PoC-A4 | Plugin enable/disable/rollback behaviour and cache-busting | Upload v1 → v2 → v1; observe that `/api/v1/plugin` and the UI reload |
