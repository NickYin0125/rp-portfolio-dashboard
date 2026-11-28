# Project Dashboard — Technical Discovery Evidence

- **Discovery Date:** 2026-11-28 (read-only probes; zero ReportPortal resources created or modified; zero Portfolio production files modified)
- **Workspace:** `/Users/nick/Documents/rp-portfolio-discovery`
- **Evidence Tags:** `E2 (Live)` = actual read-only HTTP / headless Chrome request against deployed `rp-2607`; `E1 (Bytecode/Bundle)` = read-only inspection of deployed `service-api-5.15.6-exec.jar` classes / `manifest.schema.json` or served `service-ui:5.15.6` JS bundle; `E1 (Repo/Upstream)` = inspection of existing workspace files or upstream `CucumberReportportal` documentation.

---

## 1. Environment & Version Verified (`EV-01`)

Verified via `GET /api/info`, `GET /uat/info`, `GET /ui/info`, and local `kind-rp2607` pod specs (`~/.kube/rp2607.config`):

| Component | Deployed Version / Image | Notes |
|---|---|---|
| ReportPortal `service-api` | **`5.15.6`** (`rc/5.15.6-5a23b218…`) | Public docs / `plugin-template` HEAD target `6.0.0` (26.1); this environment is strictly **`5.15.6`**. `/api/v3/api-docs` & `/api/v2/api-docs` return `404` when authenticated (`401` unauthenticated). |
| ReportPortal `service-ui` | **`5.15.6`** (`9254.app.9390bbae.js`) | Same-origin at `http://rp-2607.localhost:18080/ui/`. |
| `service-authorization` (`uat`) | **`5.15.2`** | JWT `HS256` + user API keys (inherit full user role; no read-only key type). |
| `service-analyzer` / `jobs` / `index` | `5.15.6` / `5.15.3` / `5.15.2` | Analyzer unique error clustering active (`analyzer.uniqueError.enabled=true`). |
| Data Stores | PostgreSQL `18.6`, OpenSearch `3.9.0`, RabbitMQ `4.4.0`, MinIO | Retention on `clearing`: `keepLaunches=7776000s` (90 d), `keepLogs=keepScreenshots=1209600s` (14 d), `interruptJobTime=86400s` (24 h). |
| Existing Portfolio Service | `rp-portfolio:0.3.0-rc2` (Helm Rev 5, ns `rp-portfolio`) | Same-origin Traefik Ingress `/portfolio` on `rp-2607.localhost`. |
| Authenticated Probe Viewer | Non-admin `USER` (`nick`) | Assigned to `clearing` (22 launches, 1 filter, 1 dashboard, 2 widgets), `risk` (18 launches), `trading` (21 launches), `nick_personal` (0 launches). **Not** assigned to `superadmin_personal`. |

**Read-only attestation:** `GET /api/v1/clearing/widget/names/all` returned `totalElements: 2` (`["filter1_981", "filter1_926"]`) both **before** and **after** stateless `/widget/preview` probes. No persistent filters, widgets, dashboards, launches, or items were created or altered.

---

## 2. Native Data Capability Evidence — DF-01

### 2.1 Projects, Defect Classifications & Authorization (`EV-02`)

| Request (`E2 Live`, non-admin `USER`) | Status / Latency / Size | Key Verified Findings |
|---|---|---|
| `GET /api/users` | `200` · `<20 ms` | Returns `userId`, `userRole: "USER"`, `assignedProjects` map (`clearing`, `nick_personal`, `risk`, `trading`). Primary project-scope gate. |
| `GET /api/v1/project/clearing` | `200` · `28 ms` · `1,943 B` | **Accessible to non-admin project members.** Exposes `configuration.subTypes` (all 5 built-in defect groups + any custom subtypes with `locator`, `longName`, `shortName`, `color`), `configuration.attributes` (`job.keepLaunches`, `job.interruptJobTime`, `analyzer.*`), and `integrations[]`. |
| `GET /api/v1/project/superadmin_personal` | **`403`** · `83 ms` · `80 B` | `{"errorCode":4003,"message":"You do not have enough permissions. Access Denied"}` — confirms viewer isolation on unassigned project. |
| `GET /api/v1/superadmin_personal/launch?page.size=1` | **`403`** · `17 ms` · `116 B` | `{"errorCode":4003,"message":"You do not have enough permissions. Please check the list of your available projects."}` |
| `GET /api/v1/integration/project/clearing/all` | `200` · `63 ms` · `2 B` | Returns `[]` (0 project-scoped BTS integrations configured). Global `/api/v1/integration/global/all` returns only `junit` (`IMPORT`). |

Sanitized `project/clearing` `configuration.subTypes` excerpt:
```json
{
  "PRODUCT_BUG":    [{ "id": 3, "locator": "pb001", "typeRef": "PRODUCT_BUG", "longName": "Product Bug", "shortName": "PB", "color": "#d32f2f" }],
  "AUTOMATION_BUG": [{ "id": 2, "locator": "ab001", "typeRef": "AUTOMATION_BUG", "longName": "Automation Bug", "shortName": "AB", "color": "#ffc208" }],
  "SYSTEM_ISSUE":   [{ "id": 5, "locator": "si001", "typeRef": "SYSTEM_ISSUE", "longName": "System Issue", "shortName": "SI", "color": "#3e7be6" }],
  "NO_DEFECT":      [{ "id": 4, "locator": "nd001", "typeRef": "NO_DEFECT", "longName": "No Defect", "shortName": "ND", "color": "#76839b" }],
  "TO_INVESTIGATE": [{ "id": 1, "locator": "ti001", "typeRef": "TO_INVESTIGATE", "longName": "To Investigate", "shortName": "TI", "color": "#00829b" }]
}
```
*(Note: `GET /api/v1/{p}/settings/defect` returns `404`; project defect subtypes are read directly from `GET /api/v1/project/{p}`.)*

### 2.2 Launches, Launch Comparison & Unique Error Clusters (`EV-03`, `EV-09`)

| Request (`E2 Live`) | Status / Latency / Size | Key Verified Findings |
|---|---|---|
| `GET /api/v1/clearing/launch?page.size=50&page.sort=endTime,DESC` | `200` · `42 ms` · `22,252 B` | 22 launches; fields `id, uuid, name, number, status, mode, startTime, endTime, approximateDuration, rerun, hasRetries, statistics.{executions,defects}, attributes[]`. Zero-valued counters omitted. |
| `GET /api/v1/clearing/launch/status?ids=4105,4104,4099` | `200` · `38 ms` · `54 B` | `{"4104":"FAILED","4099":"INTERRUPTED","4105":"FAILED"}` — cheap status polling check. |
| `GET /api/v1/clearing/launch/compare?ids=4105,4104` | `200` · `7 ms` · `578 B` | Returns **percentage strings only** (`"statistics$executions$failed":"20.0"`, `"statistics$defects$product_bug$total":"50.0"`), no raw case counts and no case-level diff. |
| `GET /api/v1/clearing/launch/cluster/4105` | `200` · `7–10 ms` · `1,263 B` | Returns auto-clustered error signatures (`id`, `index`, `launchId`, normalized `message` with `[EXCLUDED NUMBER]`, `matchedTests`). Items can be filtered via `GET /item?filter.eq.launchId=4105&filter.any.clusterId=2148` (`200`, `26 ms`; note `filter.eq.clusterId` fails `400`, must use `filter.any.clusterId`). |

**Interrupted Execution Statistics Hazard (`EV-09`, `E2 Live`):**
On `trading` launch `4147` (`status: "INTERRUPTED"`), leaf items comprise `12 PASSED` + `1 INTERRUPTED` (`0 FAILED` items), yet `launch.statistics.executions` reports `{"total":13,"failed":1,"passed":12}`. ReportPortal natively folds `INTERRUPTED` items into `executions.failed`, proving why launch-level `INTERRUPTED` status must gate Quality KPIs (`DI-03`).

### 2.3 Statistical Test Items, Logs & Pagination (`EV-04`, `EV-06`, `EV-08`)

- **Required Scope Gate (`EV-04`):** `GET /api/v1/{p}/item` **rejects** project-wide queries without a single `filter.eq.launchId` or saved `filterId` (`HTTP 400 errorCode 40016: "Neither launch nor filter id specified"`). Multi-launch `filter.in.launchId=4105,4104` is also **rejected (`400`)**.
- **Leaf Statistical Filtering (`EV-04`):** `filter.eq.hasStats=true&filter.eq.hasChildren=false` cleanly isolates the 20 leaf `STEP` scenarios from the parent `SUITE` (`21 -> 20` items on launch `4107`). `page.size=300` and `500` were both accepted without a server cap (BFF must self-bound `<=300`).
- **Sanitized Failed Leaf Item Excerpt (`GET /api/v1/clearing/item/33613`, `200`, `8 ms`, `1,041 B`):**
```json
{
  "id": 33613, "launchId": 4105, "type": "STEP", "status": "FAILED",
  "hasStats": true, "hasChildren": false, "hasNestedSteps": false,
  "name": "Reconcile pending net settlement obligations against CSD snapshot feed",
  "codeRef": "features/clearing/ccd_regression.feature:148",
  "testCaseId": "ccd-regression-sit-tc-17", "testCaseHash": -1627332558,
  "uniqueId": "ffe5cd78ece4000e740c958d9eef7ee83bbb813c",
  "startTime": "2026-11-26T12:36:42.331Z", "endTime": "2026-11-26T12:36:56.331Z",
  "attributes": [], "parameters": [],
  "issue": {
    "issueType": "pb001", "comment": "[PB] Confirmed product regression...",
    "autoAnalyzed": false, "ignoreAnalyzer": false, "externalSystemIssues": []
  }
}
```
- **Missing `duration` Field & Critical RP `5.15.6` SQL Sort Bug (`EV-06`, `EV-08`, `E2 Live`):**
  - Item JSON does **not** include a `duration` property; duration must be derived from `endTime - startTime` (`14,000 ms` above).
  - `filter.gte.duration=10` works (`HTTP 200`, `17 ms`), **but sorting `/item` or `/item/v2` by `duration`, `endTime`, or `issueType` crashes with `HTTP 500 errorCode 5000`**:
    - `page.sort=duration,DESC` / `duration,ASC` / `endTime,DESC` / `issueType,ASC` → **`HTTP 500`**: `ERROR: column "test_item_results.duration" must appear in the GROUP BY clause or be used in an aggregate function` (PostgreSQL `18.6`).
    - Verified working sorts (`HTTP 200`): `startTime,DESC`, `name,ASC`, `status,ASC`, `statistics$executions$failed,DESC`.
- **On-Demand Logs (`EV-04`):** `GET /api/v1/clearing/log?filter.eq.item=33613&page.size=20` → `200`, `8–21 ms`, `373 B` (`1` error log record with `level`, `time`, `message`, `binaryContent` optional). Keep log fetches strictly on-demand in item detail drawers.

### 2.4 Native Item History (`EV-05`, `E2 Live`)

| Request | Status / Latency / Size | Observed Behavior |
|---|---|---|
| `GET /item/history?filter.eq.id=33639&historyDepth=10&type=table` | `200` · `38 ms` · `5,837 B` | Anchor `33639` is in `ccd-regression-sit-adhoc` (`#4107`). `type=table` walks backward by `testCaseHash` (`-1627332595`) across **all project launches**, returning **7 runs**: `#4107 (adhoc)` + `#4105..#4100 (regression)` — **silently mixing ad-hoc and formal regression runs**. |
| `GET /item/history?filter.eq.id=33639&historyDepth=10&type=line` | `200` · `47 ms` · `936 B` | Restricts history to the **exact same `launch.name`** (`ccd-regression-sit-adhoc` only = **1 run**). Breaks under dynamic CI launch names. |
| `GET /item/history?...&historyDepth=30` vs `historyDepth=31` | `200` vs **`409`** (`14 ms`) | Hard server depth limit **`1..30`**: `errorCode 40030` `"Items history depth should be greater than '0' and lower than '31'"`. |
| `GET /item/history?filter.eq.id=33639&filter.has.compositeAttribute=pf.run_type:regression` | `200` · `11 ms` · `77 B` (`total=0`) | Filter parameters apply to the **anchor item**, NOT to the historical launch cohort. |
| `GET /item/history?filter.eq.launchId=4121&filter.eq.hasStats=true&filter.eq.hasChildren=false&historyDepth=10&type=table&page.size=50` | `200` · `167 ms` · `147,170 B` | Batch history works for a launch's leaf items (`25` items × up to `10` runs = `147 KB`), but payload grows rapidly (`~5.9 KB/item` at depth 10). |

---

## 3. Native Widget & Aggregation API Evidence — DF-02 (`EV-10`, `EV-11`)

### 3.1 `POST /api/v1/{project}/widget/preview` Verification (`E1 Bytecode` + `E2 Live`)

Bytecode inspection of `GetWidgetHandlerImpl#getWidgetPreview` (`service-api-5.15.6-exec.jar`) confirmed it builds a transient in-memory `Widget` via `WidgetBuilder` (zero `widgetRepository.save()` calls), validates caller access via `getPermittedFilters()`, and runs `loadContentStrategy.loadContent(...)`. Live non-admin `POST /api/v1/superadmin_personal/widget/preview` returned **`HTTP 403` (`errorCode 4003`)**.

| Widget Type | Preview Request Scope | Live Result (`clearing`) | Blocking Limitation for Project Dashboard |
|---|---|---|---|
| `overallStatistics` | `filterIds: [9]` vs `[]` | `200` (`128 B`, `89 ms`) vs `200` `{}` (`2 B`) | Requires persisted `filterId`; sums all 22 launches (`433` cases) mixing ad-hoc/debug/interrupted/overdue. |
| `passingRateSummary` | `filterIds: [9]` | `200` (`70 B`, `17 ms`) | Requires persisted `filterId`; same cohort-mixing violation. |
| `passingRatePerLaunch` | `launchNameFilter` | `200` (`68 B`, `29 ms`) | Single latest launch by exact `launch.name` only. |
| `componentHealthCheck` | `filterIds: [9]`, `attributeKeys: ["pf.env"]` | **`400`** (`88 ms`): `Value is not allowed for field 'widgetType'` | Multilevel widget; **cannot run on `/widget/preview`** — requires persisted widget + `/widget/multilevel/{id}`. |
| `componentHealthCheckTable` | `filterIds: [9]` | **`400`** (`5 ms`): `Value is not allowed for field 'widgetType'` | Materialized view widget (`HealthCheckTableGenerator`); creates DB view asynchronously (`~10 min` warning in RP UI). |
| `statisticTrend` / `bugTrend` / `investigatedTrend` / `launchesDurationChart` / `launchesComparisonChart` / `uniqueBugTable` | `filterIds: [9]` | `200` (`11–51 ms`, `2 B–4.6 KB`) | All 6 require persisted `filterId`; cannot accept inline filter predicates; `investigatedTrend` and `launchesComparisonChart` return percentages without raw counts. |
| `flakyTestCases` | `launchNameFilter: "ccd-regression-sit-regression"` | `200` (`959 B`, `134 ms`) | `FlakyCasesTableContentLoader` bytecode hardcodes `Condition.EQUALS("name", launchNameFilter)`; breaks on dynamic CI names; Top 50 cap; ignores qualification & `INTERRUPTED`. |
| `topTestCases` (Most Failed) | `launchNameFilter` | `200` (`1,055 B`, `61 ms`) | `TopTestCasesContentLoader` hardcodes `EQUALS("name", launchNameFilter)`; groups by `uniqueId`. |
| `mostTimeConsuming` | `launchNameFilter` | `200` (`5,413 B`, `36 ms`) | `MostTimeConsumingContentLoader` hardcodes `EQUALS("name", launchNameFilter)` + `findLatestByFilter` (**single latest launch only**, Top 20, no regression trend). |

### 3.2 `/api/v1/{project}/item/statistics` Severe Defects (`EV-11`, `E2 Live`)

| Request (`clearing`) | Live Output | Finding |
|---|---|---|
| `/item/statistics?providerType=launch&launchId=4105` | `total: 40, passed: 32, failed: 8` (`28 ms`) | **2× double-count** (sums both parent `SUITE` + 20 leaf `STEP`s). |
| `/item/statistics?providerType=launch&launchId=4105&filter.eq.hasChildren=false` | `total: 20, passed: 16, failed: 4` (`52 ms`) | Accurate **only** when `filter.eq.hasChildren=false` is explicitly passed on a single launch. |
| `/item/statistics?providerType=filter&filterId=9&launchesLimit=20&isLatest=false&filter.eq.hasChildren=false&filter.eq.hasStats=true` | **`total: 11,030, failed: 2,453, passed: 8,576, skipped: 1`** (`53 ms`) | **Critical RP `5.15.6` defect:** `item/v2` with the exact same `filterId=9` & `launchesLimit=20` contains only `408` items in `clearing` (`0` skipped). **`providerType=filter` on `/item/statistics` MUST NOT BE USED.** |

---

## 4. Test Identity & Historical Analysis Evidence — DF-03 (`EV-13`, `EV-14`)

Verified directly from `service-api-5.15.6-exec.jar` (`TestItemBuilder#processTestCaseId`, `TestCaseHashGeneratorImpl`, `TestItemUniqueIdGenerator`) and upstream `CucumberReportportal` (`docs/advanced-reporting.md`):

1. **`testCaseHash` 3-Tier Precedence in RP `5.15.6` (`E1 Bytecode`):**
   - **Tier 1 (`testCaseId != null`):** `testCaseHash = testCaseId.hashCode()` (32-bit signed Java `int`). **Caution:** RP does **not** incorporate `parameters[]` when explicit `testCaseId` is supplied — reporters must encode row parameters into `testCaseId` for data-driven tests or rows will collide into one `testCaseHash`.
   - **Tier 2 (`testCaseId == null && codeRef != null`):** `testCaseId = compose(codeRef, parameters)`; `testCaseHash = composed.hashCode()`. **Caution:** Cucumber legacy `codeRef` includes line numbers (`features/clearing/ccd_regression.feature:148`), so adding a comment/blank line shifts line numbers and silently fragments history into `Absent + Added`.
   - **Tier 3 (both null):** `TestCaseHashGeneratorImpl` hashes `String.join(";", [projectId, ...ancestorPathNames, item.name, ...parameters]).hashCode()`. Renaming a Feature/Suite (or embedding dynamic cycle suffixes like `(CCD-ADHOC)` in Feature titles) breaks identity.
2. **`uniqueId` (`TestItemUniqueIdGenerator`, `E1 Bytecode`):** Computes `"auto:" + md5Hex(projectId + launch.name + ancestorPathNames + item.name + parameters)`. Because `launch.name` is hashed into `uniqueId`, **`uniqueId` is unsuitable for cross-launch comparison whenever launch names vary** (dynamic CI runs or `adhoc` vs `regression`).
3. **Live Verification on `clearing`/`risk`/`trading` (`E2 Live`):** All `648` sampled leaf items across 30 launches carry explicit `testCaseId` (e.g., `ccd-regression-sit-tc-17`) and stable `testCaseHash` across launches `#4100..#4105` + `#4107`, allowing exact cross-run tracking (`PASS → PASS → ... → FAIL`).
4. **Upstream `CucumberReportportal` Contract Clarification (`E1 Repo/Upstream`, `docs/advanced-reporting.md`):**
   - Wire Scenario items are `STEP` with `hasStats=true` (Gherkin steps/hooks have `hasStats=false`).
   - Identity defaults to `legacy`; opt-in `stable-v1` emits opaque `rp:stable-v1:<digest>` in `testCaseId` (note: enabling `stable-v1` starts a fresh history baseline with no server-side backfill/merge).
   - Scenario business attributes are independently opt-in (`RP_SCENARIO_ATTRIBUTES_ENABLED=true`, default allowlist `component,team,owner,layer,priority,browser,tms`).
5. **Unverified Live Identity Edge Cases:** Parameterized `Scenario Outline` rows (`parameters[]`), retry attempts (`retries[]` / `hasRetries=true`), and items with `testCaseId == null` have **`0` occurrences** in `clearing`/`risk`/`trading` today and are marked `UNVERIFIED` live (see Section 8).

---

## 5. Attribute-Driven Analytical Capability — DF-04 (`EV-15`, `EV-16`, `EV-17`)

| Capability | Verified Endpoint & Exact Required Parameters (`E2 Live`) | Observed Result & Quirk |
|---|---|---|
| Discover launch attribute keys | `GET /api/v1/{p}/launch/attribute/keys?filter.cnt.attributeKey=` | `200` (`7 ms`). **Parameter `filter.cnt.attributeKey=` is mandatory** (omitting returns `400 errorCode 4001`). Observed across `clearing`, `risk`, `trading`: `["pf.business_date","pf.cycle","pf.env","pf.run_type","pf.scope","pf.seed_run","pf.seed_step","pf.stream"]`. |
| Discover launch attribute values | `GET /api/v1/{p}/launch/attribute/values?filter.eq.attributeKey=pf.env&filter.cnt.attributeValue=` | `200` (`20 ms`) → `["preprod","sit","uat"]`. **Gotcha:** using `key=pf.env` is silently ignored and returns all 38 values across all keys! Must use `filter.eq.attributeKey=` + mandatory `filter.cnt.attributeValue=`. |
| Discover item attribute keys (single launch) | `GET /api/v1/{p}/item/step/attribute/keys?launch={id}&filter.cnt.attributeKey=` (or `/item/attribute/keys?launch={id}&filter.cnt.attributeKey=`) | `200` (`32–52 ms`) → `[]` (confirms **0 item-level attributes** currently exist in `clearing`/`risk`/`trading`). |
| Discover all attribute keys across launches | `GET /api/v1/{p}/item/attribute/keys/all?filterId={id}&filter.cnt.attributeKey=&launchesLimit=20&isLatest=false` | `200` (`120 ms`) → returns launch + item keys, **but requires persisted `filterId`**. |
| Combine multiple attribute filters | `filter.has.compositeAttribute=k1:v1,k2:v2` (AND), `filter.any.compositeAttribute=...` (OR) | Verified `200` on `/launch` (`8` matches for `pf.stream:ccd-regression,pf.run_type:regression`; `2` matches for `adhoc` OR `debug`). **Caution:** `filter.!has.compositeAttribute` has known RP discrepancy (`02_API_DISCOVERY.md` §4); apply exclusions BFF-side. |
| Launch vs. Item attribute filter semantics on `/item` | `GET /item?filter.eq.launchId=4105&filter.has.compositeAttribute=pf.stream:ccd-regression` vs `pf.stream:NONEXISTENT` | Returned **`21`** vs **`0`** even though items have `attributes: []`! **Proven:** `/item` `compositeAttribute` inherits parent launch attributes. |
| Missing attributes & multi-value double counting | BFF grouping of fetched leaf items | RP has no `MISSING` / `NULL` attribute bucket natively. If an item carries `component:payments` and `component:settlement`, naïve sums across buckets exceed `100%` of total tests — BFF/UI must disclose overlapping attribute totals vs distinct item count and always surface an explicit `Unattributed` bucket. |

**Framework-Agnostic Dimension Discovery Strategy:** Never hardcode keys like `component`, `layer`, or `priority`. Discover available keys dynamically per selected launch (`item.attributes` from fetched leaf items + `/launch/attribute/keys`), filter out system/internal prefixes (e.g., `pf.seed_*`), allow optional project config overrides for display order/allowlist, and show coverage (`X of Y tests carry this dimension`).

---

## 6. Observed Query Measurements vs. Extrapolated Scale — DF-05 (`EV-18`)

### 6.1 Actual Observed Measurements (`E2 Live` on `rp-2607`, `2026-11-28`)

| Operation | Requests | Returned Records | Payload (Bytes) | Observed Time | Server-Side Filtering |
|---|---:|---:|---:|---:|---|
| `GET /clearing/launch?page.size=50&page.sort=endTime,DESC` | 1 | 22 / 22 | 22,252 B | 42 ms | Composite attrs (AND/OR), status, time |
| `GET /clearing/launch` filtered by `pf.stream+pf.env` | 1 | 10 / 10 | 9,965 B | 42 ms | Yes |
| `GET /clearing/launch/compare?ids=4105,4104` | 1 | 2 | 578 B | 7 ms | Launch IDs only (pcts only) |
| `GET /clearing/launch/cluster/4105` | 1 | 4 / 4 | 1,263 B | 7 ms | By `launchId` |
| `GET /risk/item` (full launch `4121`, leaf statistical items) | 1 | 25 / 25 | 21,687 B | 21 ms | `launchId`, `hasStats`, `hasChildren` |
| `GET /risk/item` (failed leaf items only, launch `4121`) | 1 | 6 / 6 | 6,307 B | 28 ms | `+ status=FAILED`, `issueType`, `any.clusterId` |
| `GET /risk/item/statistics` (single launch `4121`, `hasChildren=false`) | 1 | 1 | 213 B | 33 ms | Single launch only (broken on `providerType=filter`) |
| `GET /clearing/item/history` (1 failed item, depth 10, `table`) | 1 | 1 (6 runs) | 5,218 B | 46 ms | Anchor only (`historyDepth <= 30`) |
| `GET /risk/item/history` (batch 25 leaf items × depth 10, `table`) | 1 | 25 | 147,170 B | 167 ms | Anchor only; ~5.9 KB/item |
| `GET /clearing/item/33613` + `GET /clearing/log?filter.eq.item=33613` | 2 | 1 + 1 | 1,414 B | 16 ms | On-demand drill-down |
| Sequential 6-launch leaf sweep (`clearing` `#4100..#4105`) | 6 | 120 | 100,299 B | 136 ms | `~836 B/leaf item` average |

### 6.2 Extrapolated Estimates for Larger Cohorts *(Extrapolated from `~850 B/leaf item`, `page.size=300`)*

| Scenario | Est. HTTP Requests | Est. Payload | Est. Serial / Bounded-Parallel Latency | Feasibility Assessment |
|---|---:|---:|---:|---|
| 1 launch × 500 items (Overview/Compare half) | 2 | ~425 KB | ~120–250 ms | Safe on-demand |
| 2 launches × 1,000 items (Case-level Compare / Duration Regression) | 8 | ~1.7 MB | ~0.5–1.2 s | Safe on-demand with short viewer-scoped cache |
| 10 launches × 1,000 items (Stability bounded cohort) | 40 | ~8.5 MB | ~2.5–6.0 s | Borderline — lazy tab load + explicit loading/budget indicator |
| 30 launches × 2,000 items (Full-history Stability / Rolling Duration) | 210 | ~51 MB | ~15–35 s | **Expensive cliff** — must **not** run synchronously without tighter window cap or explicit opt-in depth |
| 90 launches × 2,000 items (90-day retention full item scan) | 630 | ~153 MB | >45–90 s | **Unsustainable** without an analytical store (out of scope for read-only BFF MVP) |

---

## 7. Existing Portfolio Reusability & REMOTE Plugin Findings — DF-06 (`EV-20`, `EV-21`)

### 7.1 Component-by-Component Reusability Assessment (`E1 Repo`)

| Existing Portfolio Subsystem | File Reference(s) | Recommendation | Rationale & Needed Extension |
|---|---|---|---|
| **ReportPortal API Client** | `bff/src/rpClient.ts` | **Extend** | Preserve fixed-origin, GET-only, no-redirect, bounded-timeout, zero-token-log invariants. Add read-only allowlisted `GET` methods: `getProject(project)`, `listItems(project, launchId, opts)`, `getItemHistory(...)`, `listLaunchClusters(project, launchId)`, `getItemLogs(...)`, `listAttributeKeys/Values(...)`. |
| **BFF Auth & Viewer Authorization** | `bff/src/auth.ts`, `bff/src/server.ts` | **Reuse + Minor Extend** | Keep per-request `GET /api/users` verification, `Cache-Control: private, no-store`, `401`/`403` fail-closed eviction, and SHA-256 `authScopeKey`. Extend `authorizeViewer` so single-project requests check `assignedProjects.has(project)` directly (even for projects with optional/partial stream config, without leaking existence oracle). |
| **Evidence Qualification & Rules** | `prototype/src/domain/rules.ts`, `bff/src/scanner.ts`, `bff/src/normalizer.ts` | **Reuse** | Directly governs `D1–D8`, stream qualification, bounded launch scanning, `scanIncomplete`, and like-for-like same-scope baselines (`05_DATA_CONTRACT_AND_LATEST_RULES.md`). |
| **Stream Configuration** | `bff/src/config.ts`, `deploy/helm/rp-portfolio/values.executive.yaml` | **Extend** | Reuse per-project stream definitions (`pf.stream`, `pf.env`, `allowedRunTypes`, `cadenceMinutes`, `scopeKey`); add optional per-project analytics hints (e.g. preferred dimension attribute keys, default stability cohort depth) without requiring them. |
| **Snapshot & Caching Mechanism** | `bff/src/service.ts` | **Extend (Bounded)** | Reuse viewer-scoped `(authScopeKey, project, ...)` TTL cache pattern. Note: completed immutable launches' leaf-item summaries could safely share a short viewer-scoped TTL cache (evicted immediately on `403`/revocation) to speed up repeated Compare/Efficiency interactions without adding external cache infra. |
| **Evidence Navigation & RP Entry** | `prototype/src/data/rpEntry.ts`, `prototype/src/components/triage.tsx` | **Reuse + Extend** | Reuse `rp-2607` deep-link builder (`#/{project}/launches/all/{launchId}` and item/log deep links) and `Full view ↗` / `anonymousRedirectPath` helpers. Extend for parent-hash active project detection (`#/{project}/plugin/{slug}`). |
| **URL-Backed State** | `prototype/src/state/route.ts` | **Extend** | Reuse hash-route + query-param synchronization pattern for shareable single-project workspace/launch/filter URLs (`#/project/{p}/compare?base=4104&curr=4105`). |
| **Design Tokens, Shared Primitives & i18n** | `prototype/src/styles/{tokens,base}.css`, `prototype/src/components/primitives.tsx`, `prototype/src/i18n/*` | **Reuse** | Direction D institutional palette (`--paper`, `--surface`, `--ink`, `--slate`, `--red`, `--amber`, dark mode), `Geist Variable` tabular numerals, `FilterMenu`, `ExternalLink`, `StateGlyph`, and 3-locale (`en`, `zh-CN`, `zh-TW`/`zh-HK`) ICU pipeline are ready for direct reuse. |
| **Portfolio Overview / Executive Components** | `prototype/src/views/OverviewView.tsx`, `components/portfolio.tsx`, `ProjectPanel.tsx` | **Separate** | Keep executive multi-project views cleanly isolated from single-project engineering workspaces (`Overview`, `Failures`, `Compare`, `Stability`, `Efficiency`) so Portfolio Direction D stays untouched and zero-regression. |
| **Decision Integrity Regression Assets** | `prototype/src/components/decisionIntegrity.test.ts`, `prototype/src/__tests__/directionD.acceptance.test.ts`, `bff/src/__tests__/authz.test.ts` | **Reuse + Extend** | Preserve existing `DI-01`–`DI-06` and authz suites as shared quality gates; add Project Dashboard `DI` cases (e.g. `INTERRUPTED` leaf vs `executions.failed`, unattributed buckets, identity-ambiguity disclosure). |

### 7.2 REMOTE Plugin & Active Project Context Findings (`EV-21`, `E1 Schema/Bundle` + `E2 Live Chrome`)

1. **Additional `projectPages` Support (`manifest.schema.json`, `E1 Bytecode` + `E1 UI Bundle`):**
   - `BOOT-INF/classes/schema/manifest.schema.json` defines `modules.projectPages` as an **array (`minItems: 1`, no `maxItems` cap)** where each entry declares `{ slug, name, title?, menuOrder?, url, icon }`.
   - `service-ui` `createTopSidebarItems()` iterates over every `projectPageExtension` and inserts a native sidebar icon routing to `#/{activeProject}/plugin/{slug}` (built-in RP items sit at `menuOrder: 10, 20, 30, 40, ...`; Portfolio uses `menuOrder: 0`).
   - **Result:** Project Dashboard can be exposed either as a **second entry inside the existing manifest** (e.g., `slug: "project-dashboard"`, `menuOrder: 5`, `url: "/project/?embed=rp"`) OR as a second independent REMOTE plugin manifest.
2. **How Active ReportPortal Project Context Reaches the Embedded App (`E1 UI Bundle` + `E2 Live Chrome`):**
   - `service-ui` `Tte()` constructs `iframe.src` via static `new URL(payload.url, baseUrl)` — **no URL variable substitution** (`{projectId}` is not supported), **no `postMessage` bridge**, and `referrerPolicy="no-referrer"` explicitly zeroes `document.referrer` (`""` observed live).
   - **Live Chrome proof on `http://rp-2607.localhost:18080/ui/#clearing/plugin/portfolio`:**
     - `iframe.sandbox = "allow-same-origin allow-scripts allow-popups"`, `iframe.location.origin === window.parent.location.origin` (`true`).
     - From inside the iframe, `window.parent.location.hash` returned **`"#clearing/plugin/portfolio"`** cleanly.
     - Switching parent hash to `#risk/plugin/portfolio` confirmed **`sameIframeInstanceSurvivesProjectSwitch: true`** (RP does **not** reload the iframe when the user switches projects!) and fired `window.parent`'s **`hashchange`** event immediately (`["#risk/plugin/portfolio"]`).
   - **Implementation requirement:** Project Dashboard must parse active project from `window.parent.location.hash` (supporting both `5.15.x` `#<project>/plugin/<slug>` and future `6.x` `#/organizations/<org>/projects/<project>/...`), **subscribe to `window.parent` `hashchange`**, and fall back to `?project=<slug>` / explicit authorized project switcher in standalone tabs.
3. **Single Service & Single Helm Release Hosting (`E1 Repo`):**
   - `deploy/helm/rp-portfolio/templates/ingress.yaml` and `bff/src/server.ts` currently route one `basePath` (`/portfolio`).
   - **Yes:** The existing service and Helm release can cleanly host **both** entry points — either under subpaths of `/portfolio` (e.g., `/portfolio/project/?embed=rp` + `/portfolio/api/projects/:project/...`, requiring **zero Ingress changes**) or by adding a second Ingress prefix `/project` on the same Service/Deployment (sharing auth middleware, `rpClient`, Helm lifecycle, and single container image). Keeping APIs cleanly namespaced (`/api/overview` vs `/api/projects/:project/*`) preserves full Portfolio isolation.

---

## 8. Unverified Capabilities Registry (`EV-19`)

The following scenarios could **not** be verified against live execution records in `clearing`, `risk`, or `trading` (`2026-11-28`) because representative data does not currently exist in those authorized projects:

| Capability / Scenario | Why Unverified Live | What Was Verified Instead (`E1` / Prior Evidence) |
|---|---|---|
| **Item-level business attributes** (`component`, `layer`, `priority`, etc.) | `0` of `648` sampled leaf items across `clearing`/`risk`/`trading` carry item attributes (`attributes: []`). | `/item/step/attribute/keys` API verified (`200 []`); upstream `CucumberReportportal` opt-in `RP_SCENARIO_ATTRIBUTES_ENABLED` contract documented; launch-attribute inheritance on `/item` `compositeAttribute` verified live. |
| **Retry attempts & `retries[]` payload shape** | `0` of `61` launches in `clearing`/`risk`/`trading` have `hasRetries: true`. | `RetryHandlerImpl` bytecode verified (`handleExplicitRetry`, `handleImplicitRetry`); prior `02_API_DISCOVERY.md` observed 35 `hasRetries=true` launches in `superadmin_personal` (confirming final-attempt counting and `SUITE` status divergence). |
| **Parameterized executions (`parameters[]`) & explicit `testCaseId` collision** | `0` of `648` sampled leaf items have non-empty `parameters[]`. | `TestItemBuilder#processTestCaseId` bytecode verified: Tier 1 explicit `testCaseId` ignores `parameters[]`; Tier 2 (`codeRef`) & Tier 3 (`TestCaseHashGeneratorImpl`) include `parameters[]`. |
| **Tests without explicit `testCaseId`** | `0` of `648` sampled leaf items omit `testCaseId`. | `TestItemBuilder` & `TestCaseHashGeneratorImpl` bytecode verified Tier 2/3 fallback rules and line-shift/rename fragility. |
| **Custom defect subtypes** | Only the 5 default RP subtypes (`pb001`, `ab001`, `si001`, `nd001`, `ti001`) exist on `clearing`/`risk`/`trading`. | `GET /api/v1/project/{p}` verified live for non-admin `USER` returning dynamic `configuration.subTypes` map. |
| **External BTS/Jira issue links (`externalSystemIssues[]`)** | `0` BTS integrations and `0` linked tickets exist in `clearing`/`risk`/`trading`. | Field `issue.externalSystemIssues: []` verified present on failed item responses; `uniqueBugTable` preview returned `{}`. |
| **Multi-worker joined launches (`RP_CLIENT_JOIN`)** | `0` multi-worker joined launches exist in `clearing`/`risk`/`trading`. | Documented as unverified in `01_ENVIRONMENT_BASELINE.md`; launch-level aggregation rules already handle single joined launch UUIDs transparently. |
| **High-volume item pagination (`>300` items/launch)** | Largest live launch in `clearing`/`risk`/`trading` has `25` leaf items. | `page.size=300` & `500` accepted without error; cost projections at `500–2,000` items/launch are explicitly **extrapolated**. |

---

## 9. Essential Questions for Subsequent Design-Driven Validation

When reconciling this discovery with the Designer Agent's completed Project Dashboard prototype, resolve these six design-vs-capability questions before defining the MVP scope:

1. **Stream-Qualified vs. Diagnostic Launch Modes:** If a project has streams configured in `config/` (`pf.*`), should the Project Dashboard default strictly to **qualified stream cohorts** (matching Portfolio) with an explicit toggle to include diagnostic (`adhoc`/`debug`) runs — and how should projects **without** `pf.*` metadata be framed?
2. **Stability & Rolling Duration Cohort Budget:** Given the `O(K × pages)` cost of multi-launch item scans (and RP's `historyDepth <= 30` cap), what default/maximum launch window (`K = 10` default, `20` max?) and lazy-loading interaction pattern satisfy engineers without triggering slow full-history scans?
3. **Component Health & Multidimensional Attribution Without Mandatory Keys:** Since live items today carry `0` item-level attributes and frameworks vary, should Component Health / Attribute Breakdown be **dynamically discovered from available keys** with an explicit `Unattributed` bucket and coverage indicator — and hidden/collapsed cleanly when a project reports zero item attributes?
4. **Slowest Tests & Duration Regression Interaction Model:** Because RP `5.15.6` throws `HTTP 500` on `/item?page.sort=duration,DESC` and `mostTimeConsuming` is locked to 1 static launch name, is **on-demand 2-launch comparison (Latest Qualified vs Baseline)** plus **Launch Wall-Time Trend** sufficient for Efficiency MVP, deferring rolling 30-run per-test duration regressions?
5. **Identity Confidence & Unmatched Tests in Compare:** When comparing two launches where a project uses legacy `codeRef` (line-number sensitive) or omits `testCaseId`, how prominently should Compare distinguish confirmed `Added`/`Absent` changes from `Low-confidence / possible rename or line shift`?
6. **Seeding Validation Data Before MVP Implementation:** Should we create a representative non-destructive engineering validation dataset (including item attributes, `Scenario Outline` parameters, retry attempts, custom defect subtype, and a `300+` item launch) in a sandbox project before starting Project Dashboard implementation to close the Section 8 `UNVERIFIED` gaps?
