# 02 — API Discovery (read-only)

Target: service-api **5.15.6** at `http://rp-2607.localhost:18080/api/`. Requests were issued from the authenticated RP page (same origin) with `Authorization: Bearer <redacted>`; only aggregate or sanitized output was returned to the agent.

## 1. Endpoint inventory

| Endpoint (GET) | Server-side guard (E1) | Observed (E2) | Portfolio use |
|---|---|---|---|
| `/api/info`, `/uat/info`, `/api/health` | public | 200; versions, roles, jobs | Version detection → link builder |
| `/api/users` | authenticated, self | 200: `userId`, `userRole`, `accountType`, `assignedProjects{name:{projectId,projectRole,entryType}}` | **Viewer identity and authorization gate** |
| `/api/v1/project/list`, `/project/names`, `/project/names/search` | `ADMIN_ONLY` | 200 (admin) | **Not usable** to enumerate a manager's projects |
| `/api/v1/project/{p}` | not traced | 200 (admin): `configuration.attributes` (`job.interruptJobTime`, `job.keep*`) | Optional: retention and interrupt hints |
| `/api/v1/{p}/launch` | `ProjectExtractor`: admin bypass, else `ACCESS_DENIED` | 200, `page{number,size,totalElements,totalPages}` | **Primary stream query** |
| `/api/v1/{p}/launch/latest` | same | 200; **one row per launch name** (see §3) | Not the stream "latest" |
| `/api/v1/{p}/launch/mode` | same | 200; DEBUG-mode launches only (0 here) | Never used for results |
| `/api/v1/{p}/launch/{id}`, `/launch/uuid/{uuid}` | same | 200 | Detail / refresh by id or uuid |
| `/api/v1/{p}/launch/status?ids=a,b` | same | `{"65":"INTERRUPTED","3478":"PASSED","4088":"FAILED"}` | Cheap running-state refresh |
| `/api/v1/{p}/launch/attribute/keys`, `/attribute/values`, `/launch/names` | same | 200 | Stream-config onboarding helper |
| `/api/v1/{p}/item?filter.eq.launchId=` | class-level `ASSIGNED_TO_PROJECT` | 200 | Only to verify statistics level; not needed by the MVP |
| `/api/v1/plugin` | authenticated, no role check | 200 | Plugin capability detection |

Evidence: EV13–EV22, EV26, EV27.

## 2. Request and response evidence (sanitized)

```http
GET /api/v1/superadmin_personal/launch?page.size=300&page.page=1&page.sort=startTime,DESC
Authorization: Bearer <redacted>
```

```json
{"content":[{"id":4088,"uuid":"<uuid>","name":"QA133-<hex>-c10.2.0-rich-<hex>","number":1,
  "status":"FAILED","mode":"DEFAULT","launchType":"AUTOMATION","rerun":false,"hasRetries":false,
  "startTime":"2026-11-03T11:55:16.034Z","endTime":"2026-11-03T11:55:17.505Z",
  "approximateDuration":0,"retentionPolicy":"REGULAR","owner":"superadmin",
  "statistics":{"executions":{"failed":2,"passed":3,"total":5},
                "defects":{"to_investigate":{"ti001":2,"total":2}}},
  "attributes":[{"key":"qa.mode","value":"rich"},{"key":"sdk","value":"1.3.3"},{"key":"git.sha","value":"<hex>"}],
  "metadata":{"rp.cluster.lastRun":"…"},"analysing":[],"description":"[7 chars]"}],
 "page":{"number":1,"size":300,"totalElements":4064,"totalPages":14}}
```

Fields **observed**: `id, uuid, name, number, status, mode, launchType, rerun, hasRetries, startTime, endTime, lastModified, statistics.executions{passed,failed,skipped,total}, statistics.defects, attributes[{key,value}], owner, retentionPolicy, metadata, approximateDuration, analysing`.

## 3. `/launch/latest` semantics (verified)

* It returns **exactly one launch per distinct `name`: the one with the highest `number`**. That gives 3,032 rows for 3,032 distinct names, with 3,032/3,032 matching both max-`number` and max-`startTime` per name (E2 · EV18).
* It does **not** partition by stream, environment or attributes, and does not exclude ad-hoc or debug-named runs. With dynamic CI names (for example `…-<sha>-<timestamp>`), every run is its own name, so `/latest` degenerates into "all launches".
* The default order is not chronological; `page.sort=startTime,DESC` is honoured when supplied.
* **Conclusion: `/launch/latest` must not be used as "latest regression".** The stream selection in 05 is required.

## 4. Pagination, ordering, filters

| Probe | Result | Evidence |
|---|---|---|
| `page.page` | 1-based | EV16 |
| `page.size=300` / `=1000` | both honoured: **no server cap observed**, so the collector must self-limit (≤300) | EV16, EV19 |
| Full scan, 4,064 launches | 14 pages × 300; 120–341 ms per page; **2.8 s total** | EV16 |
| `page.sort=endTime,DESC` | honoured | EV19, EV36 |
| `page.sort=bogus,DESC` | 400 `errorCode 40012` | EV19 |
| `filter.has.compositeAttribute=k1:v1,k2:v2` | **AND** (API 4 = local 4), 115 ms for size 20 | EV36 |
| `filter.any.compositeAttribute=…` | **OR** (103 = 103) | EV36 |
| `filter.!has.compositeAttribute=sdk:2.0.2` | **does not equal local NOT** (270 vs 4,050), so apply exclusions client-side | EV36 |
| `filter.has.attributeKey=ci.build` / `filter.has.compositeAttribute=ci.build:` | 207 / 207 | EV19 |
| `filter.eq.status=IN_PROGRESS` / `filter.in.status=INTERRUPTED` | 0 / 3 | EV19 |
| `filter.eq.mode=DEBUG` on `/launch` | 400 `40011` "Filters for 'mode' aren't applicable"; DEBUG is excluded by design and only available via `/launch/mode` | EV19 |
| `filter.btw.startTime=<ms>,<ms>` | works (2,643); an unencoded `;` is mangled, so use `,` | EV19 |
| `filter.gt.number=1`, `filter.eq.hasRetries=true` | 1,032 / 35 | EV19 |

## 5. Error cases

| Case | Observed / derived | Note |
|---|---|---|
| No token | 401, 114-byte JSON | E2 |
| Unknown project (admin) | 404 `4040` "Project '…' not found" | E2 |
| Non-member project (non-admin) | `ACCESS_DENIED` from `ProjectExtractor` (expected 403) | E1 only (BLOCKED live) |
| Existence oracle | Endpoints using `ASSIGNED_TO_PROJECT` call `requireProjectExists` **before** the membership check, so 404 vs 403 can reveal whether a project exists | E1 · EV26. **The BFF must never pass RP errors through verbatim** |

## 6. Statistics level, retries, incomplete runs

* `statistics.executions` counts only `hasStats=true` leaf items. For SDK 2.0.x, a Cucumber **Scenario** is `STEP hasStats=true`; Gherkin steps (`STEP hasStats=false`), hooks (`BEFORE/AFTER_METHOD`) and the Feature `SUITE` are not counted. Example: launch 4088 has 5 = 3 passed + 2 failed scenario items among 16 items (E2 · EV20).
* **Zero-valued counters are omitted** (`passed,total` with no `failed` appears 3,084 times), so default missing counters to 0 (EV17).
* **Retries:** launch 3478 (`hasRetries=true`) counts the retried scenario **once** (final attempt), but its `SUITE` is `FAILED` while the launch is `PASSED`. Use launch-level status and statistics, not container status (EV20).
* **Interrupted:** 3 launches are `INTERRUPTED` with `{failed:1,total:1}`, lasting 0.13–0.29 s. RP's job interrupts stale runs after `interruptJobTime` (24 h here), so a hung run looks "running" for up to 24 h (EV21, EV23).
* **Empty:** 3 `FAILED` launches have `executions:{}` (total 0), so the pass rate is undefined: treat as Critical, never as 0 % or 100 % (EV21).
* **Ordering hazards:** 89 launches whose start order differs from their completion order, and 383 same-second start collisions. Sort by `endTime`, then `startTime`, then `id` (EV25).

## 7. Metadata availability (observed vs absent)

| Needed for portfolio | Present today? | Evidence |
|---|---|---|
| Project, launch id/uuid, number, status, mode, start/end, statistics | **Observed** | EV16 |
| Rerun flag / retries flag | **Observed** fields (`rerun` always false; 35 `hasRetries`) | EV17 |
| Dynamic CI launch name | **Observed**: 3,032 distinct names in 4,064 launches; `number` increments per name | EV17 |
| Stream id, environment, run type | **Absent** (no `env`, `stream`, `run_type` keys among 19 attribute keys) | EV17, EV19 |
| Business date, cycle (CCD/NCD) | **Absent** | EV17 |
| CI run identity | `ci.build` exists but is the constant `42` on 207 QA launches, so it is **not** a usable identity here | EV17 |
| Join UUID / multi-worker | SDK supports `RP_CLIENT_JOIN`, `RP_LAUNCH_UUID`; `workers:4` attribute seen, but no multi-launch CI runs exist to verify | E1 · EV34; E2 · EV17 |
| Team / owner group | **Absent** (`owner` is the reporting user) | EV16 |

Minimum CI additions (no SDK change; existing `RP_ATTRIBUTES`): `pf.stream`, `pf.env`, `pf.run_type`; optional `pf.business_date`, `pf.cycle`, `pf.scope`, `ci.run_id`. See 05.

## 8. Permissions summary

* Launch reads: the caller must be assigned to the project (directly or, with the premium groups plugin, via a group); `ADMINISTRATOR` bypasses membership (E1 · EV26, EV30).
* Enumerating all projects is admin-only. A normal user's portfolio scope is therefore exactly `GET /api/users → assignedProjects` (E1 · EV27; E2 · EV13).
* **No read-only credential exists.** `ALLOWED_TO_REPORT` = `CUSTOMER`+; but issue-type definition, item update, link/unlink and delete, plus dashboards, widgets and filters, are guarded only by project assignment at the controller layer. Even `OPERATOR` passes those (E1 · EV29). Any collector key is a write-capable secret.
