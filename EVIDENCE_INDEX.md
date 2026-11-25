# Evidence Index

All live probes were read-only `GET`s on **2026-11-24, 13:47–14:20 UTC**, against `http://rp-2607.localhost:18080`. Authenticated probes ran from the logged-in RP page (same origin) with `Authorization: Bearer <redacted>`. Values that could identify secrets (tokens, `jti`, SHAs, UUIDs) are masked.

Source inspection used shallow clones at tags (session scratchpad, not committed):
`reportportal/service-ui@5.15.6 (e899dc47)`, `reportportal/service-api@5.15.6 (3fdd3ccc)`, `reportportal/plugin-template@a669ba2` (full history), raw files from `service-ui@6.0.0` and `commons-dao@5.15.8`, and repository `crr-qa-2.0.2@b9cafd0a`.

| ID | Level | Source / request (sanitized) | Observation | Conf. |
|---|---|---|---|---|
| EV01 | E2 | `dscacheutil -q host -a name rp-2607.localhost`; `curl /ui/` | → 127.0.0.1/::1; 200 text/html; docker `127.0.0.1:18080→30080` | H |
| EV02 | E2 | `GET /api/info` (public) | service-api 5.15.6, jobs 5.15.3, analyzer 5.15.6, extension `[junit]`, `server.users.sso=false`, session 86 400 000 ms | H |
| EV03 | E2 | `GET /uat/info` | service-authorization 5.15.2; project_roles OPERATOR, CUSTOMER, MEMBER, PROJECT_MANAGER | H |
| EV04 | E2 | `kubectl get pods -A` (kubeconfig rp2607) | images api/ui/migrations 5.15.6, uat/index 5.15.2, jobs 5.15.3, postgres 18.6, rabbitmq 4.4.0, opensearch 3.9.0, traefik v3.7.14, kind node v1.35.8 | H |
| EV05 | E1 | `crr-qa-2.0.2/docs/reviews/2026-10-31-reportportal-26.0.7-compatibility.md` | product 26.0.7, chart 26.10.26, wrapper 1.3.1 | H |
| EV06 | E2 | `kubectl get ingress -n reportportal` | one host; `/`,`/ui`,`/uat`,`/api`,`/automation-videos`→minio | H |
| EV07 | E2 | unauthenticated `GET /api/v3/api-docs`, `/api/v1/plugin`, `/api/users` … | 401; `/api/health` 200; `/api/v1/plugin/public` → `[]` | H |
| EV08 | E2 | `curl -D-` on `/ui/`, `/api/info`; `OPTIONS` with `Origin: http://portfolio.localhost:3000` | CSP `script-src 'self' …`, `connect-src 'self' …`; `X-Frame-Options: DENY`; preflight 401, no ACAO | H |
| EV09 | E2 | deployed UI chunk `9254.app.9390bbae.js` (37 chunks pulled from `/ui/`) | 15 extension selectors; routes `/administrate/plugin/:pluginPage`, `/:projectId/plugin/:pluginPage`; `remoteEntity.js` loader; plugin types EXTENSION and REMOTE | H |
| EV10 | E1 | service-ui 5.15.6 `routes/constants.js`, `routes/routesMap.js`, `layouts/appLayout/appSidebar/appSidebar.jsx`, `controllers/plugins/uiExtensions/constants.js` | `PLUGIN_UI_EXTENSION_ADMIN_PAGE` access `ADMIN_ACCESS` (non-admin → dashboard); `PROJECT_PLUGIN_PAGE` no access gate; sidebar entry only if `payload.icon`; 18 extension types | M |
| EV11 | E1 | service-ui 6.0.0 `constants.js`, `routesMap.js`, `routes/constants.js` | adds `logTab`, `organizationSettingsTab`, `organizationSidebarComponent`; project plugin route `/organizations/:organizationSlug/projects/:projectSlug/plugin/…`; admin page still ADMIN_ACCESS | M |
| EV12 | E2 | UI login (owner-supplied credential, in-app browser); `localStorage.token` inspected for shape only | before login `{type:Basic,len 12}`; after login `{type:Bearer}` JWT HS256, `client_id=ui`, `scopes=[ui]`, `aud=reportportal`, 24 h | H |
| EV13 | E2 | `GET /api/users` | `userRole=ADMINISTRATOR`, `accountType=INTERNAL`, `assignedProjects{superadmin_personal:{projectRole:PROJECT_MANAGER,entryType:PERSONAL}}` | H |
| EV14 | E2 | `GET /api/v1/project/list?page.size=50`, `/project/names`, `/api/users/all` | 2 projects (4,064 / 0 launches), `organization:null`; 2 users (ADMINISTRATOR, USER) | H |
| EV15 | E2 | `GET /api/v1/plugin` | ldap, email, ad, saml (built-in), junit 1.1.0 (`isIntegrationsAllowed=false`) | H |
| EV16 | E2 | `GET /api/v1/superadmin_personal/launch?page.size=300&page.page=1..14&page.sort=startTime,DESC` | 4,064 rows; 120–341 ms per page; 2,795 ms total; field list in 02 §2 | H |
| EV17 | E2 | local aggregation of EV16 | mode DEFAULT ×4064; AUTOMATION ×4064; rerun false ×4064; hasRetries 35; status PASSED 3083 / FAILED 978 / INTERRUPTED 3; 3,032 distinct names; 19 attribute keys (no env/stream/run_type/business_date); `ci.build`=42 on 207 | H |
| EV18 | E2 | `GET …/launch/latest?page.size=1000&page.page=1..4` vs EV16 | 3,032 rows = one per name; 3,032/3,032 = max `number` per name; `page.sort` honoured | H |
| EV19 | E2 | filter probes (02 §4) | mode filter 400 `40011`; btw `,` works; `IN_PROGRESS` 0; `INTERRUPTED` 3; page.size 1000 honoured; bad sort 400 `40012`; unknown project 404 `4040` | H |
| EV20 | E2 | `GET …/item?filter.eq.launchId=4088` and `=3478` | 4088: 5 `STEP hasStats=true` = launch total; 3478: retried scenario counted once; SUITE FAILED vs launch PASSED | H |
| EV21 | E2 | EV16 subset | INTERRUPTED ids 18, 20, 65 (`{failed:1,total:1}`, <0.3 s); empty `executions` ids 37, 113, 114 (FAILED) | H |
| EV22 | E2 | `GET …/launch/status?ids=4088,3478,65`, `…/launch/uuid/<uuid>`, `…/launch/4088` | statuses map; uuid lookup → id 4088 | H |
| EV23 | E2 | `GET /api/v1/project/superadmin_personal` | `job.interruptJobTime=86400`, `job.keepLaunches=7776000`, `job.keepLogs=1209600`, `job.keepScreenshots=1209600` | H |
| EV24 | E2 | navigate `#superadmin_personal/launches/all/4088` | renders the launch, "Passed 60.00% Total:5" | H |
| EV25 | E2 | EV16 analysis | 89 start/end order inversions; 383 same-second start collisions; duration p50 258 ms, p90 1,355 ms, max 50.5 s | H |
| EV26 | E1 | service-api `auth/permissions/Permissions.java`, `util/ProjectExtractor.java`, `AssignedToProjectPermission.java`, `ws/controller/LaunchController.java` | launch GETs → `extractProjectDetails`: ADMINISTRATOR bypass, else ACCESS_DENIED; `ASSIGNED_TO_PROJECT` checks existence first (404/403 oracle) | M |
| EV27 | E1 | `ProjectController.java` | `/list`, `/names`, `/names/search` are `ADMIN_ONLY` | M |
| EV28 | E1 | `ApiKeyAuthenticationProvider.java`, `UserController.java` | API key → owning user (all roles); keys managed under `/users/{userId}/api-keys` | M |
| EV29 | E1 | `ReporterPermission.java`, `NotCustomerPermission.java`, `TestItemController.java`; `commons-dao@5.15.8 ProjectRole` | enum OPERATOR(0) < CUSTOMER(1) < MEMBER(2) < PROJECT_MANAGER(3); ALLOWED_TO_REPORT ≥ CUSTOMER; item issue type/update/link/delete, dashboards, widgets, filters need only assignment | M |
| EV30 | E1 | `ProjectExtractor.findProjectDetails`, `UserConverter.TO_RESOURCE_WITH_GROUPS`, `GroupController` | group membership grants project access (groups via `GroupExtensionPoint` plugin, admin-managed); assignedProjects can include group projects | M |
| EV31 | E1 | `core/integration/plugin/strategy/JsonPluginUploader.java`, `JsonSchemaValidator(Config)`, `application.properties` | REMOTE plugin from JSON manifest (`$schema` required, `id`, `group`); schema `https://schema.reportportal.io/` → `classpath:schema/`; UI `normalizeRemotePluginModules(details.modules, baseUrl)`; remote extension points `projectPages`, `adminPages` | M |
| EV32 | E1 | plugin-template git log + `build.gradle` per commit; GitHub compare API | HEAD a669ba2 (2026-10-22): Java 25, `service-api:9fe6be0` (ancestor of 6.0.0, diverged 555/344 from 5.15.6); older commits plugin-api 5.12.0 | M |
| EV33 | E1 | service-api 5.15.6 `build.gradle`, `gradle.properties`; service-ui `package.json`; template `ui/package.json` | Java 21, Spring Boot 3.5.16, pf4j 3.15.0, plugin-api 5.15.1, commons-dao 5.15.8; React 18.2.0 host vs 18.3.1 template | M |
| EV34 | E1 | `crr-qa-2.0.2/lib/reportportal_cucumber/config.rb` | env keys RP_ATTRIBUTES (`k:v,k:v`), RP_LAUNCH_MODE, RP_RERUN, RP_RERUN_OF, RP_LAUNCH_UUID, RP_CLIENT_JOIN (+lock/sync files) | H |
| EV35 | E1* | `python3 -I tools/latest_rules.py fixtures/acceptance_fixtures.json` | 15/15 PASS (P01–P12 synthetic, R1–R3 from sanitized EV16 rows). Offline logic only; **not E3/E4** | H (logic) |
| EV36 | E2 | `filter.has.compositeAttribute=sdk:2.0.2,workers:4` / `filter.any…` / `filter.!has…` | has = AND (4/4, 115 ms, endTime-sorted); any = OR (103/103); !has 270 vs local NOT 4,050 | H |
| EV37 | E1 | service-api `application.properties` | `rp.plugins.rootDir=/tmp/plugins`; plugin load/clean cron PT10S | M |
| EV38 | E2 | RP login page text | banner "ReportPortal 26.1 is live" (upstream ahead of local) | H |
| EV39 | E1 | `PluginController.executePluginCommand`, `ExecuteIntegrationHandlerImpl.executeCommand`, `PluginPublicController` | command params receive only `projectId`, `projectName` (no user); `ASSIGNED_TO_PROJECT` on the single path project; `PUT /v1/plugin/public/{plugin}/{command}` unauthenticated | M |

## Session side-effects (for the record)

* One interactive login as `superadmin` via the RP login page in the in-app browser. That browser profile **remains signed in** until the 24 h token expires or someone logs out.
* No RP configuration, project, user, plugin, launch or cluster object was created or modified. No secret was read from Kubernetes.
* No file was written into the `crr-qa-2.0.2` automation repository. All outputs are in `~/Documents/rp-portfolio-discovery/`.
