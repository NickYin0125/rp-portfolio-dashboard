# Quality Intelligence Suite — Configuration & Best Practices Guide

> **Applies to:** Quality Intelligence Suite **V1.1** (Application **`0.5.6`** · Helm Chart `rp-portfolio` **`0.2.0`** · REMOTE Plugin Manifest **`0.5.6`**) · Verified on **ReportPortal `26.0.7`** (`service-api` / `service-ui` **`5.15.6`**) · Supported Locales: `en`, `zh-CN`, `zh-TW` (Hong Kong)
>
> **Authoritative Release & Deployment References:** [CURRENT_RELEASE.md](../../CURRENT_RELEASE.md) · [RELEASE_MANIFEST.json](../../RELEASE_MANIFEST.json) · [Helm Chart `values.yaml`](../../deploy/helm/rp-portfolio/values.yaml)

---

## Contents

1. [Product Introduction](#1-product-introduction)
2. [Configuration Maturity Model (Adoption Reference)](#2-configuration-maturity-model-adoption-reference)
3. [Practical Configuration Guide](#3-practical-configuration-guide)
   - [3.1 Project & Portfolio Onboarding (`streams.yaml` & Helm)](#31-project--portfolio-onboarding-streamsyaml--helm)
   - [3.2 Launch Reporting Best Practices](#32-launch-reporting-best-practices)
   - [3.3 Test Item Reporting Best Practices](#33-test-item-reporting-best-practices)
   - [3.4 Representative End-to-End Configuration Scenarios](#34-representative-end-to-end-configuration-scenarios)
   - [3.5 Applying & Verifying Configuration Changes](#35-applying--verifying-configuration-changes)
4. [Understanding Quality Intelligence Correctly](#4-understanding-quality-intelligence-correctly)
5. [Role-Based Best Practices (Playbooks)](#5-role-based-best-practices-playbooks)
6. [Configuration Troubleshooting & FAQ](#6-configuration-troubleshooting--faq)
7. [Onboarding & Adoption Checklist](#7-onboarding--adoption-checklist)

---

## 1. Product Introduction

### What Quality Intelligence Suite Is

**Quality Intelligence Suite** is a read-only, same-origin analytical layer deployed alongside ReportPortal (`Option B`). It reads directly from ReportPortal's existing REST API using each signed-in viewer's own ReportPortal session, adds zero modifications to ReportPortal core services or databases, and exposes two integrated navigation entries inside ReportPortal's left sidebar via ReportPortal's `REMOTE` plugin manifest:

1. **Portfolio Intelligence** (`/ui/#<project>/plugin/portfolio`, standalone `/portfolio/`) — Cross-project quality governance and management prioritization across configured reporting streams.
2. **Project Quality Intelligence** (`/ui/#<project>/plugin/project-quality`, standalone `/portfolio/#/project/<project>/overview`) — Deep single-project engineering diagnostics across four coordinated workspaces (**Overview**, **Failures**, **Compare**, and **Stability & Timing**) plus an on-demand **Evidence Inspector**.

```mermaid
flowchart LR
  CI["CI Pipelines & Test Frameworks<br/>(Any SDK or RP REST API)"] -->|"Write Launches, Items, Logs"| RP["ReportPortal 5.15.6<br/>(System of Record & Triage UI)"]
  RP -->|"Read-Only GET/HEAD<br/>Delegated Viewer Bearer Auth"| BFF["Quality Intelligence BFF<br/>(Same-Origin /portfolio, Option B)"]
  CFG["Helm ConfigMap<br/>streams.yaml (Governed Streams)"] --> BFF
  BFF --> PF["Portfolio Intelligence<br/>(Cross-Project Governance)"]
  BFF --> PQ["Project Quality Intelligence<br/>(Overview · Failures · Compare · Stability)"]
  PF -->|"Stream-Aware Drill-Down"| PQ
  PQ -->|"1-Click RP Deep Links (Writes, Defects, Full Logs)"| RP
```

### Why It Exists Alongside Native ReportPortal

ReportPortal excels as the **system of record** for test ingestion, live execution streaming, attachment/screenshot storage, stack-trace log search, defect triage (`Make decision`), Jira/BTS ticket linking, and ML Auto-Analysis. Quality Intelligence Suite **complements**—and never replaces—ReportPortal by solving analytical and governance gaps that conventional per-project dashboards cannot address reliably:

- **Cross-project executive roll-up without privilege escalation:** Aggregates authorized projects into one department view while respecting each viewer's native `assignedProjects` boundaries.
- **Evidence qualification and freshness governance:** Separates formal scheduled runs from ad-hoc/debug noise, flags overdue schedules instead of silently quoting stale green pass rates, and prevents interrupted runs from substituting older passes or distorting denominators.
- **Build-stamped CI continuity:** Evaluates cohorts by metadata (`pf.*` attributes or observed scope) rather than relying on static launch names or `/launch/latest`.
- **Exact case-level identity reconciliation:** Compares launches using exact `testCaseId` strings (never collapsing distinct IDs that share a 32-bit `testCaseHash`, and never arbitrarily picking one sibling when duplicate `testCaseId` values exist).
- **Failure-triage and execution-reliability precision:** Excludes `SKIPPED` items carrying ReportPortal's auto-assigned `ti001` from failed-case triage, separates `INTERRUPTED` leaves from business `FAILED` outcomes, and distinguishes first-attempt pass rates, retry recovery/exhaustion, retry overhead, cross-run outcome variability, and timing regressions.

### Portfolio Intelligence vs Project Quality Intelligence

| Dimension | Portfolio Intelligence | Project Quality Intelligence |
|---|---|---|
| **Primary Question** | *"Where is reporting incomplete, where did execution fail, and which project needs leadership follow-up first?"* | *"What changed in this build, which component regressed, what failed before, and which tests are unstable or slowing down?"* |
| **Scope** | Multi-project across authorized **governed** streams in `streams.yaml` | Single authorized project — works on **both governed and ungoverned** projects |
| **Core Signals** | Reporting Confidence, Test Quality, Execution Reliability, Project Health, Management Attention ranking | Pinned Current Quality, Dual-Track Timeline, Component Breakdown & History Matrix, Failure Lifecycle & Triage, `3×3` Case Comparison, Flaky Candidates, Retries & Timing |
| **Primary Users** | Department Heads, Senior Managers, QA / Test Managers | Developers, Automation Testers / SDETs, Tech Leads, Test Managers |
| **Handoff to Native RP** | Launch-level links (`Open run #... ↗`) and stream-aware drill-down into Project Quality | Item-level log & launch deep links (`Open Item in ReportPortal ↗`) for defect updates, comments, full logs, screenshots, and BTS tickets |

### Analytics Layer vs Native ReportPortal Evidence

Quality Intelligence Suite is **strictly read-only** (`GET` and `HEAD` only; mutating HTTP methods return `405 Method Not Allowed`). All state-changing actions—classifying defects, linking bug-tracking tickets, posting investigation comments, uploading attachments, deleting/merging launches, or managing project users—remain in native ReportPortal. Every failure row, comparison row, and Evidence Inspector panel links directly to the corresponding native ReportPortal item or launch.

---

## 2. Configuration Maturity Model (Adoption Reference)

> **Important framing:** The four-level model below is an **explanatory adoption framework** to help teams onboard incrementally—it is **not** a product feature flag or licensing tier. **Portfolio governance (`streams.yaml`) is NOT required to use Project Quality Intelligence.** Any authorized ReportPortal project can open Project Quality Intelligence immediately with zero configuration.

```mermaid
flowchart LR
  L1["Level 1<br/>Native RP Project<br/>Zero Config"] --> L2["Level 2<br/>Metadata-Enriched<br/>Item + Launch Tags"]
  L2 --> L3["Level 3<br/>Governed Project<br/>streams.yaml Cadence"]
  L3 --> L4["Level 4<br/>Org-Wide Governance<br/>Multi-Project Portfolio"]
```

| Level | Description | Configuration Required | Capabilities Unlocked | Limitations | Best Adoption Scenario |
|---|---|---|---|---|---|
| **Level 1: Existing RP Project (Native Data)** | Standard ReportPortal launches with no `pf.*` or item metadata | **None.** Install/register plugin; user signs in to RP | Immediate Project Quality Intelligence in **Observed-only** mode; statistical leaf reconciliation; failed-case defect triage (excluding skipped auto-TI); Suite Path breakdown; exact repeated Launch Name fallback cohorts; on-demand Evidence Inspector & `RP ↗` links | No Portfolio inclusion; heterogeneous launch names fall into `All observed runs` (aggregate delta withheld); no `Component`/`Layer`/`Priority` slicing; missing/duplicate `testCaseId` keeps cases outside `3×3` matrix | Day-one evaluation by any engineering team before touching CI pipelines or Helm values |
| **Level 2: Metadata-Enriched Project** | Launches carry scope attributes (`pf.env`/`env`, `pf.run_type`/`run_type`, `pf.scope`/`scope`) and items carry unique `testCaseId` + item attributes (`component`, `layer`, `priority`) | CI launch attributes + test item attributes & stable unique `testCaseId` (still **no** `streams.yaml` entry needed) | Automatic observed cohorts (`SIT · regression · core-full`) across dynamic build-stamped launch names; full `Component` / `Layer` / `Priority` Breakdown & History Matrix; exact `3×3` Transition Matrix; lifecycle classification (`Passed → Failed`, `Reintroduced`, `Persistent`); Flaky Candidates, Retry Dependency & Timing Regressions | No Portfolio visibility; no scheduled cadence/freshness (`Overdue`) enforcement; no configured critical pass-rate threshold line (`90%`) or reporting-gap detection | Engineering teams wanting full failure investigation, regression diffing, and flakiness/timing analytics before formal management reporting |
| **Level 3: Governed Project (Configured Streams)** | Project streams registered in `streams.yaml` with `pf.stream`, `pf.env`, `allowedRunTypes`, cadence, grace, and thresholds | Stream entries in Helm `values.yaml` (`portfolio.streams[]`) + CI `pf.stream`, `pf.env`, `pf.run_type`, `pf.scope` | Exact Portfolio ↔ Project Quality parity; formal qualification allowlist; Reporting Confidence & freshness (`Fresh` / `Due` / `Overdue`); Reporting Gap detection on timeline; configured critical pass-rate threshold & attention-drop alerts; Project Details drawer with stream-aware drill-down | Single-project visibility in Portfolio until additional projects onboard | Pilot project or business domain ready for formal release-readiness tracking and SLA governance |
| **Level 4: Organization-Wide Quality Governance** | Multiple projects, teams, environments, and cadences governed consistently under one department `streams.yaml` | Multi-project `streams.yaml`, CI attribute standards across teams, viewer project assignment hygiene in RP | Department-wide Reporting Confidence, Test Quality, Execution Reliability, Project Health, and prioritized Management Attention across teams (`clearing`, `risk`, `trading`, etc.) with strict per-viewer project authorization | Requires ongoing discipline in CI attribute hygiene, cadence calibration, and ReportPortal project membership management | Department heads, QA leadership, and multi-team FinTech platforms running daily/scheduled SIT, UAT, Staging, and Pre-Prod pipelines |

---

## 3. Practical Configuration Guide

Every field name, default value, validation rule, and command in this section is verified directly against the frozen **`0.5.6`** codebase (`bff/src/config.ts`, `bff/src/auth.ts`, `bff/src/scanner.ts`, `bff/src/project/leafSelector.ts`, `bff/src/project/analytics.ts`, `prototype/src/domain/rules.ts`, and `deploy/helm/rp-portfolio/`).

### 3.1 Project & Portfolio Onboarding (`streams.yaml` & Helm)

Portfolio streams are declared under `portfolio:` in your Helm values file and rendered into `/etc/portfolio/streams.yaml` via the chart's `ConfigMap` (`deploy/helm/rp-portfolio/templates/configmap.yaml`).

#### Exact `streams.yaml` Schema & Code Defaults (`bff/src/config.ts`)

| Field | Level | Required | Type / Constraints | Default (`STREAM_DEFAULTS`) | Purpose |
|---|---|:---:|---|---|---|
| `department` | Root | **Yes** | Non-empty string | *(none)* | Department header label shown in Portfolio Overview |
| `streams` | Root | **Yes** | Non-empty array of stream objects | *(none)* | Governed reporting streams |
| `id` | Stream | **Yes** | Non-empty string; unique per `(project, id)` | *(none)* | Stable stream identifier (used in URLs and scope IDs `stream:<id>`) |
| `project` | Stream | **Yes** | Matches `/^[a-zA-Z0-9_.-]+$/`; placeholder `REPLACE_WITH_AUTHORIZED_TEST_PROJECT` is rejected | *(none)* | Exact ReportPortal project key |
| `team` | Stream | **Yes** | Non-empty string | *(none)* | Owning team label for grouping, filtering, and management action wording |
| `name` | Stream | **Yes** | Non-empty string | *(none)* | Human-readable stream name (e.g., `VaR engine regression`) |
| `environment` | Stream | **Yes** | Non-empty string | *(none)* | Display environment label (e.g., `SIT`, `UAT`, `Staging`, `Pre-Prod`) |
| `match` | Stream | **Yes** | Non-empty `key: value` map; **must include both `pf.stream` and `pf.env`**; keys and values **cannot contain commas (`,`)** | *(none)* | Exact Launch attribute selector passed to ReportPortal AND `filter.has.compositeAttribute` |
| `allowedRunTypes` | Stream | **Yes** | Non-empty array of non-empty strings | *(none)* | **Positive allowlist** for `pf.run_type` (e.g., `["regression"]` or `["smoke", "regression"]`). Launches with missing, unlisted, or conflicting `pf.run_type` never qualify |
| `description` | Stream | Optional | String | *(omitted)* | Contextual stream description shown in Stream Detail |
| `scopeKey` | Stream | Optional | Non-empty string | `pf.scope` | Launch attribute key used to verify same-scope comparability between latest and previous runs |
| `excludeRunTypes` | Stream | Optional | Array of non-empty strings | `["debug", "adhoc", "rerun"]` | Denylist retained for offline parity and non-formal labeling alongside `allowedRunTypes` |
| `cadenceMinutes` | Stream | Optional | Positive number (`> 0`) | `1440` (24 h) | Expected interval between qualified executions |
| `graceMinutes` | Stream | Optional | Non-negative number (`>= 0`) | `120` (2 h) | Grace window after `cadenceMinutes` before freshness becomes `Stale` (`Overdue`) |
| `criticalPassRate` | Stream | Optional | Number `> 0` and `<= 1.0` | `0.9` (90%) | Pass-rate floor below which a completed run becomes `Critical` (also draws the threshold line on Overview timeline) |
| `attentionDropPp` | Stream | Optional | Number `> 0` and `<= 100` | `2.0` (2.0 pp) | Pass-rate drop (in percentage points) vs comparable baseline that flags `Attention` |
| `scopeTolerance` | Stream | Optional | Number `>= 0` and `<= 1.0` | `0.1` (±10%) | Maximum relative test-count drift between baseline and candidate for normal comparison confidence |

#### Fail-Fast Startup Validation

`loadPortfolioConfigFile()` validates `streams.yaml` synchronously at BFF startup and throws `ConfigValidationError` on any violation—missing `pf.stream` or `pf.env` in `match`, commas inside selector values, duplicate `(project, id)` keys, placeholder project names, empty `allowedRunTypes`, or out-of-range thresholds. A misconfigured ConfigMap fails pod startup cleanly during `helm upgrade --wait` rather than silently serving incorrect governance metrics.

#### Viewer Authorization & Security Rules (`bff/src/auth.ts`)

- **Delegated viewer authentication only:** Never place `RP_API_KEY`, passwords, or service tokens in `values.yaml`, `ConfigMap`, or Git. The browser sends the viewer's own same-origin ReportPortal Bearer token, which the BFF validates against ReportPortal `GET /api/users` on **every request**.
- **Strict project intersection:** Portfolio Overview returns only projects in `viewer.assignedProjects ∩ configuredProjects`. Project Quality Intelligence explicitly checks whether the requested `:project` is in `viewer.assignedProjects` (active iframe hash or URL is treated as navigation state only, never authorization proof) and returns `403 Forbidden` otherwise.
- **Administrator visibility (`bff.adminSeeAllProjects` / `ADMIN_SEE_ALL_PROJECTS`):** Defaults to `false`. Even ReportPortal `ADMINISTRATOR` users only see projects explicitly in their `assignedProjects` unless an operator intentionally sets `bff.adminSeeAllProjects: true`.
- **Fail-closed & cache isolation:** `401`/`403` responses set `Cache-Control: private, no-store`, immediately evict in-memory cache entries for that viewer/project, and clear client state. In-memory caches are keyed by an opaque SHA-256 `authScopeKey` derived from `(login, authorizedProjects)`—raw Bearer tokens are never cached or logged.

#### Key Helm Deployment & BFF Runtime Settings

| Helm Value | Container Env Var | Chart Default | Production Guidance |
|---|---|---|---|
| `image.repository` / `image.tag` | — | `rp-portfolio` / `"0.5.6"` | Point `repository` to your internal registry or pre-loaded offline image |
| `ingress.host` / `ingress.path` | `PORTFOLIO_BASE_PATH` | `rp-2607.localhost` / `/portfolio` | `ingress.host` **must match the exact origin** of ReportPortal UI (`frame-ancestors 'self'`) |
| `upstream.url` / `upstream.apiBasePath` | `RP_UPSTREAM_URL` / `RP_API_BASE_PATH` | `http://reportportal-api.reportportal.svc.cluster.local:8585` / `/api` | Internal cluster service URL matching RP `SERVER_SERVLET_CONTEXT_PATH` |
| `upstream.publicUiUrl` | `RP_PUBLIC_UI_URL` | `http://rp-2607.localhost:18080/ui/` | External browser-reachable RP UI URL (drives `RP ↗` links and dynamic REMOTE manifest `baseUrl`) |
| `upstream.timeoutMs` | `RP_TIMEOUT_MS` | `8000` | Per-request upstream HTTP GET timeout (ms) |
| `bff.cacheTtlMs` | `CACHE_TTL_MS` | `0` | Portfolio per-viewer snapshot cache TTL (ms); `0` queries RP fresh every time. *(Project Quality leaf cache defaults to `PROJECT_CACHE_TTL_MS=30000` ms and is bypassed by `?refresh=1`.)* |
| `bff.scanPageSize` / `scanMaxPages` / `scanMaxMs` | `SCAN_PAGE_SIZE` / `SCAN_MAX_PAGES` / `SCAN_MAX_MS` | `100` (max `300`) / `10` / `12000` | Per-stream bounded multi-page scan limits in Portfolio |
| `bff.adminSeeAllProjects` | `ADMIN_SEE_ALL_PROJECTS` | `false` | Keep `false` for least-privilege consistency with RP project assignment |

---

### 3.2 Launch Reporting Best Practices

Quality Intelligence Suite reads standard ReportPortal launch metadata. **You do not need to freeze launch names**—timestamps, CI build numbers, or Git SHAs in launch names (for example `core-platform-sit-build-20261127-r8`) are fully supported because governed streams match on launch attributes, never on `/launch/latest`.

#### Supported Launch Attributes

| Attribute Key | Governed Streams | Unconfigured Projects (Observed Mode) | Recommended Values | Behavioral Impact |
|---|:---:|:---:|---|---|
| `pf.stream` | **Required** (in `match`) | Optional (`pf.stream` / `stream`) | `ccd-regression`, `var-engine`, `fix-gateway` | Identifies the logical reporting stream |
| `pf.env` | **Required** (in `match`) | Optional (`pf.env` / `env`) | `sit`, `uat`, `staging`, `preprod` | Separates environments cleanly; feeds observed scope key |
| `pf.run_type` | **Required** (must match `allowedRunTypes`) | Optional (`pf.run_type` / `run_type`) | Formal: `regression`, `smoke`<br/>Non-formal: `adhoc`, `debug`, `rerun` | Primary qualification gate. Non-formal values (`adhoc`, `ad-hoc`, `debug`, `manual`, `experimental`, `dev`) are automatically isolated onto the diagnostic track even in ungoverned projects |
| `pf.scope` *(or custom `scopeKey`)* | **Recommended** | Optional (`pf.scope` / `scope`) | `full`, `core-full`, `smoke-fast` | Ensures pass-rate deltas only compare like-for-like scopes |
| `pf.business_date` | Optional | Optional | `YYYY-MM-DD` (e.g. `2026-11-28`) | Preserves trading/business date across midnight EOD batches |
| `pf.cycle` | Optional | Optional (`pf.build`/`build`/`pf.cycle`/`version`) | `CCD-EOD`, `VAR-EOD`, `FIX-CERT` | Displayed as cycle/build context on launch details |
| `pf.build` | Optional | Optional (`pf.build`/`build`/`pf.cycle`/`version`) | `2026.11.28-rc1`, `sha-8f3c2a1` | Displayed as build metadata in Project Quality |

#### Strict Launch Attribute Hygiene Rules

1. **Never put commas (`,`) in keys or values.** Comma is the delimiter for both `RP_ATTRIBUTES` and ReportPortal's `filter.has.compositeAttribute` query parameter.
2. **Never repeat the same `pf.*` key with conflicting values on one launch.** If a launch carries both `pf.run_type:regression` and `pf.run_type:adhoc`, `hasConflictingAttr()` automatically disqualifies it (`excluded.conflictingRunType`).
3. **Avoid prefixes `pf.seed_` and `seed_` for business metadata.** Those prefixes are reserved as internal seeding markers and are stripped from discovered attributes (`INTERNAL_ATTR_PREFIXES`).
4. **Isolate non-formal runs deliberately:**
   - **Developer local/debug runs:** Prefer ReportPortal `mode: DEBUG` (isolated in ReportPortal's Debug tab and rendered only on Project Quality's diagnostic track).
   - **Temporary ad-hoc CI runs:** Keep `mode: DEFAULT` if teammates need to inspect them in ReportPortal's main Launches list, and tag `pf.run_type:adhoc` (excluded from governed pass rates and formal cohorts, yet still transparently inspectable via the Diagnostic Track or *Show excluded launches*).
   - **Reruns:** Tag `pf.run_type:rerun` (excluded by default) unless your team explicitly includes reruns in `allowedRunTypes` and accepts the governance implication.
5. **Keep scope volume stable within a stream:** If a subset run executes 15% of the full regression suite, give it a distinct `pf.scope` (for example `smoke-fast` instead of `core-full`) or a distinct `pf.stream`—otherwise it will trigger low-confidence scope drift (`±10%` default `scopeTolerance`) and withhold official pass-rate deltas.

---

### 3.3 Test Item Reporting Best Practices

The following contract is **framework-agnostic** and applies to every language and test runner reporting to ReportPortal `5.15.6` (JUnit, TestNG, pytest, Playwright, Cucumber, NUnit, Go, etc.).

#### 1. Statistical Leaf Structure (`leafSelector.ts`)

Project Quality Intelligence selects statistical test cases using ReportPortal's exact statistical leaf predicate:

```text
hasStats === true  AND  hasChildren === false  AND  statistics.executions.total === 1
```

- **Do:** Report each test case / Cucumber Scenario / executed Examples row as a statistical leaf (`hasStats: true`) and report nested sub-steps or setup/teardown hooks as non-statistical (`hasStats: false`). Both `STEP` and `TEST` statistical leaves are preserved accurately.
- **Do not:** Emit empty `SUITE` containers with fake failures or mark individual assertions/sub-steps as `hasStats: true` (that inflates test counts in both native ReportPortal and Quality Intelligence).

#### 2. Stable, Unique Native `testCaseId` (Most Critical Engineering Investment)

Cross-run failure lifecycles (`Passed → Failed`, `Reintroduced`, `Persistent`), the `3×3` Exact Transition Matrix, Flaky Candidate detection, and per-case Timing Regressions **all depend on exact string matching of native `testCaseId`**.

- **Do:** Assign every logical test case a **deterministic, refactor-resilient, unique `testCaseId`** that stays constant across CI runs (for example, `clearing-ccd-tc-04` or `settlement.dvp.t1_cutoff.usd`).
- **Do not rely on volatile line numbers** (e.g., `features/settlement.feature:42` alone) if scenarios are frequently reordered—every line shift turns existing cases into `Candidate-only` + `Baseline-only`, breaking historical continuity.
- **Parameterized Tests & Cucumber Scenario Outlines:** **Every parameter combination / Examples row MUST carry a unique `testCaseId`** (for example `fx-quote-validation[USD]` and `fx-quote-validation[EUR]`, or a deterministic hash incorporating the canonical parameter tuple). If two executed items in the same launch share the same `testCaseId` (for instance `USD` passes and `EUR` fails under one shared `eng-val-dup-param-id`), Quality Intelligence **detects full-launch cardinality > 1**, flags the group as **Ambiguous**, excludes it from the `3×3` matrix, and withholds duration/status deltas rather than silently dropping one sibling.
- **32-bit `testCaseHash` collision safety:** ReportPortal stores a 32-bit `testCaseHash` used by native `/item/history`. Even when two distinct `testCaseId` strings collide on the same 32-bit hash, Quality Intelligence keeps them strictly separated—provided both items emit non-empty, unique `testCaseId` strings.

#### 3. Item-Level Business Attributes (`component`, `layer`, `priority`, etc.)

Project Quality Intelligence dynamically discovers grouping dimensions **strictly from `item.attributes`** (never inheriting Launch-level attributes, so Launch tags like `tier:gold` never leak into item attribution). Preferred display order when present:

`component` → `service` → `module` → `feature` → `layer` → `priority` → `team` → `owner` → `tier` → *(other discovered keys)* → **`Suite` (`Suite Path` automatic fallback)**.

- **Minimum high-value set:** Emit `component` (single primary ownership bucket per test whenever possible), `layer` (`api`, `contract`, `batch`, `ui`), and `priority` (`p0`, `p1`, `p2`).
- **Multi-value attributes:** Supported honestly—if a test carries two `component` values (e.g., `component:order-routing` and `component:risk-margin`), it appears in both component buckets while the UI explicitly discloses distinct attributed items, unattributed items, and overlapping memberships so totals are never inflated.
- **Keep key names consistent** (all lowercase, e.g., `component`, not a mix of `Component`, `comp`, and `svc`).

#### 4. Native Retries, Failure Evidence, Defects & Durations

- **Retries:** Report retry attempts via ReportPortal's native retry mechanism (`retry: true` on subsequent attempts sharing the same logical test identity). Quality Intelligence merges `retries[]` cleanly without inflating statistical leaf counts, exposing **First-attempt pass rate vs Final pass rate**, **Retry-recovered**, **Retry-exhausted**, and **Retry overhead (ms)**.
- **Failure evidence:** Log concise, structured `ERROR` messages on the failing item (the Evidence Inspector displays an on-demand preview of up to 20 recent log entries with one-click copy and `Open Item in ReportPortal ↗` for full stack traces, HTTP bodies, and screenshots).
- **Defect classification:** Standard ReportPortal defect locators (`ti001`, `pb001`, `ab001`, `si001`, `nd001`) and **project-defined custom subtypes** (such as `DF` / Data Feed Defect under `PRODUCT_BUG` or `EI` / Env Instability under `SYSTEM_ISSUE`) are dynamically fetched from ReportPortal's project configuration and mapped to their true `typeRef` category.
- **Accurate timestamps:** Record genuine `startTime` and `endTime` timestamps per item and per retry attempt. Remember that **launch wall-clock duration ≠ sum of item durations** whenever tests run in parallel workers; Quality Intelligence tracks all four metrics separately.

---

#### Concrete Reporting Example A — Framework-Agnostic ReportPortal REST API (`v1`)

Any language or CI runner (Java, Python, TypeScript, .NET, Go) produces full Level 2–4 Quality Intelligence by sending these standard ReportPortal `v1` payloads:

```json
// 1. POST /api/v1/{project}/launch  (Formal governed SIT regression launch)
{
  "name": "var-engine-sit-build-20261128-142",
  "startTime": "2026-11-28T03:48:34.000Z",
  "mode": "DEFAULT",
  "attributes": [
    { "key": "pf.stream", "value": "var-engine" },
    { "key": "pf.env", "value": "sit" },
    { "key": "pf.run_type", "value": "regression" },
    { "key": "pf.scope", "value": "full" },
    { "key": "pf.business_date", "value": "2026-11-28" },
    { "key": "pf.cycle", "value": "VAR-EOD" }
  ]
}
```

```json
// 2. POST /api/v1/{project}/item/{suiteUuid}  (Statistical leaf test item with unique testCaseId & item attributes)
{
  "name": "Validate intraday FX VaR sensitivity [EUR]",
  "startTime": "2026-11-28T03:49:10.000Z",
  "type": "STEP",
  "launchUuid": "<launch-uuid>",
  "hasStats": true,
  "retry": false,
  "testCaseId": "var-engine-sit-tc-14[EUR]",
  "codeRef": "features/risk/var_engine.feature:124",
  "parameters": [{ "key": "currency", "value": "EUR" }],
  "attributes": [
    { "key": "component", "value": "monte-carlo" },
    { "key": "layer", "value": "api" },
    { "key": "priority", "value": "p0" }
  ]
}
```

```json
// 3. POST /api/v1/{project}/item/{suiteUuid}  (Optional native retry attempt on failure)
// Reuse the same name, parent suite, codeRef, and testCaseId with "retry": true
{
  "name": "Validate intraday FX VaR sensitivity [EUR]",
  "startTime": "2026-11-28T03:49:19.000Z",
  "type": "STEP",
  "launchUuid": "<launch-uuid>",
  "hasStats": true,
  "retry": true,
  "testCaseId": "var-engine-sit-tc-14[EUR]",
  "codeRef": "features/risk/var_engine.feature:124",
  "attributes": [
    { "key": "component", "value": "monte-carlo" },
    { "key": "layer", "value": "api" },
    { "key": "priority", "value": "p0" }
  ]
}
```

---

#### Concrete Reporting Example B — Verified Ruby Cucumber ReportPortal SDK `2.0.2`

> **Note:** Ruby Cucumber is **not** required to use Quality Intelligence Suite. This example documents the exact verified environment variables and YAML keys of `reportportal-cucumber-ruby = 2.0.2` (Ruby `>= 3.3`, Cucumber `>= 12.0.1, ~> 12.0`), which emits each Scenario / executed Examples row as a statistical `STEP` (`hasStats: true`) and nested Given/When/Then steps and hooks as `hasStats: false`.

**1. Project `.reportportal.yml` (no secrets committed):**

```yaml
default:
  endpoint: https://rp.corp.internal
  project: clearing
  launch: CCD SIT Regression
  launch_mode: DEFAULT
  identity_strategy: stable_v1
  scenario_attributes_enabled: true
  scenario_attribute_keys:
    - component
    - layer
    - priority
    - team
    - owner
    - tms

profiles:
  local:
    enabled: false
  ci:
    require_complete_reporting: true
    run_context: true
```

**2. Formal CI regression run (qualifies for Portfolio & Project Quality):**

> **SDK `2.0.2` caveat:** Setting `RP_ATTRIBUTES` in the environment replaces the entire YAML `launch_attributes` list—include all required `pf.*` attributes together in one comma-separated string. Do **not** set a process-wide `RP_TEST_CASE_ID` when running multiple Scenarios, because it overrides every Scenario in that process to the same `testCaseId` and creates `Ambiguous` duplicates; use `identity_strategy: stable_v1` and per-Scenario tags (e.g., `@component:netting-engine @layer:api @priority:p0 @tms:CCD-104`) instead.

```bash
# Inject RP_API_KEY from your CI secret store (never commit to Git)
export RP_ENDPOINT="https://rp.corp.internal"
export RP_PROJECT="clearing"
export RP_LAUNCH="ccd-regression-sit-build-${BUILD_NUMBER}"
export RP_LAUNCH_MODE="DEFAULT"
export RP_IDENTITY_STRATEGY="stable_v1"
export RP_SCENARIO_ATTRIBUTES_ENABLED="true"
export RP_ATTRIBUTES="pf.stream:ccd-regression,pf.env:sit,pf.run_type:regression,pf.scope:full,pf.business_date:$(date -u +%Y-%m-%d),pf.cycle:CCD-EOD"

# For CI-owned parallel workers on Cucumber 12, CI creates the Launch once and injects RP_LAUNCH_UUID into workers.
CUCUMBER_PROFILE=ci RP_ENABLED=true bundle exec cucumber --profile rp
```

**3. Safe developer debug or ad-hoc run (excluded from formal quality KPIs):**

```bash
# Option 1 (Recommended for local troubleshooting): ReportPortal DEBUG mode
export RP_LAUNCH_MODE="DEBUG"
export RP_ATTRIBUTES="pf.stream:ccd-regression,pf.env:sit,pf.run_type:debug"

# Option 2 (Shared visible ad-hoc run): DEFAULT mode + pf.run_type:adhoc
export RP_LAUNCH_MODE="DEFAULT"
export RP_ATTRIBUTES="pf.stream:ccd-regression,pf.env:sit,pf.run_type:adhoc,pf.scope:full"
```

---

### 3.4 Representative End-to-End Configuration Scenarios

#### Scenario 1 — Existing Ungoverned ReportPortal Project (Level 1 → Level 2)

**Context:** A Core Platform team already pushes daily build-stamped launches (`core-platform-sit-build-20261127-r8`, 500 tests) into ReportPortal project `core_platform` (mirroring the verified `nick_personal` validation dataset) and wants full engineering diagnostics immediately without adding Portfolio governance yet.

| Stage | Configuration / Metadata | Resulting Dashboard Behavior |
|---|---|---|
| **Helm `streams.yaml`** | *No entry required.* Viewer simply needs membership in `core_platform` in ReportPortal. | Project does **not** appear in Portfolio Overview; opens directly via RP sidebar **Project Quality**. |
| **Launch Metadata** | `pf.env:sit`, `pf.run_type:regression`, `pf.scope:core-full` (plus `pf.run_type:adhoc` / `debug` on exploratory runs). | Project Quality groups all 8 build-stamped launches under observed scope **`SIT · regression · core-full (8)`**, isolates `adhoc`/`debug`/`INTERRUPTED` runs onto the diagnostic track, displays honest **Observed-only** coverage (zero fabricated reporting gaps, zero arbitrary `90%` threshold line). *(If launch attributes are omitted entirely, repeated identical launch names appear under `Launch: <name>` fallback scopes.)* |
| **Test Item Metadata** | Unique `testCaseId` per case/outline row + `component`, `layer`, `priority` item attributes + native `retry: true` on retried cases. | Unlocks Component Breakdown & History Matrix, exact `3×3` Transition Matrix (for example `484` unique exact matches), Failed-Case Defect Triage (excluding skipped auto-TI), `16` Flaky Candidates (`≥5` obs), Retry Dependency (`92.0% → 93.6%`), and Timing Regressions (`5` cases). |

---

#### Scenario 2 — Governed Clearing Project with Multiple Environments & Cadences (Level 3)

**Context:** Team Clearing wants formal governance across three distinct streams in ReportPortal project `clearing`: daily SIT regression (`24 h` cadence), every-two-days UAT settlement regression (`48 h` cadence), and twice-daily fast smoke checks (`12 h` cadence).

```yaml
portfolio:
  department: Post-Trade Technology
  streams:
    - id: ccd-regression-sit
      project: clearing
      team: Clearing
      name: CCD regression
      environment: SIT
      description: Continuous clearing cycle full SIT regression
      match:
        pf.stream: ccd-regression
        pf.env: sit
      allowedRunTypes:
        - regression
      scopeKey: pf.scope
      cadenceMinutes: 1440      # Daily (24h)
      graceMinutes: 120         # +2h grace -> overdue after 26h
      criticalPassRate: 0.90
      attentionDropPp: 2.0
      scopeTolerance: 0.10

    - id: ncd-settlement-uat
      project: clearing
      team: Clearing
      name: NCD settlement
      environment: UAT
      description: Net clearing and DvP settlement UAT regression
      match:
        pf.stream: ncd-settlement
        pf.env: uat
      allowedRunTypes:
        - regression
      scopeKey: pf.scope
      cadenceMinutes: 2880      # Every 48h
      graceMinutes: 240         # +4h grace -> overdue after 52h
      criticalPassRate: 0.95    # Stricter UAT sign-off floor
      attentionDropPp: 1.5
      scopeTolerance: 0.10

    - id: clearing-smoke-sit
      project: clearing
      team: Clearing
      name: Clearing smoke check
      environment: SIT
      description: Fast environment readiness smoke suite
      match:
        pf.stream: clearing-smoke
        pf.env: sit
      allowedRunTypes:
        - smoke
      scopeKey: pf.scope
      cadenceMinutes: 720       # Twice daily (12h)
      graceMinutes: 60          # +1h grace -> overdue after 13h
      criticalPassRate: 1.00    # Smoke must be 100% green
      attentionDropPp: 1.0
      scopeTolerance: 0.10
```

- **Corresponding CI Launch Attributes:**
  - SIT regression: `pf.stream:ccd-regression,pf.env:sit,pf.run_type:regression,pf.scope:full`
  - UAT regression: `pf.stream:ncd-settlement,pf.env:uat,pf.run_type:regression,pf.scope:full`
  - Smoke check: `pf.stream:clearing-smoke,pf.env:sit,pf.run_type:smoke,pf.scope:smoke-fast`
- **Expected Dashboard Behavior:**
  - Portfolio evaluates each stream against its **own** cadence, grace window, and critical threshold (never applying a single global 24 h or 90% rule).
  - If `clearing-smoke-sit` runs a `regression` launch by mistake, `allowedRunTypes: [smoke]` excludes it cleanly instead of contaminating smoke trend metrics.
  - Project Quality Intelligence displays identical qualification, freshness, critical threshold line, and reporting gaps for all three governed streams.

---

#### Scenario 3 — Multi-Project Department Governance with Varying Schedules (Level 4)

**Context:** Department *Post-Trade & Risk Technology* governs three ReportPortal projects (`clearing`, `risk`, `trading`) with distinct schedules—daily EOD regressions (`1440m`), weekly regulatory stress runs (`10080m`), and staging smoke checks (`1440m` allowing either `smoke` or `regression`).

```yaml
portfolio:
  department: Post-Trade & Risk Technology
  streams:
    - id: ccd-regression-sit
      project: clearing
      team: Clearing
      name: CCD regression
      environment: SIT
      match:
        pf.stream: ccd-regression
        pf.env: sit
      allowedRunTypes: [regression]
      cadenceMinutes: 1440
      graceMinutes: 120
      criticalPassRate: 0.90
      attentionDropPp: 2.0
      scopeTolerance: 0.10

    - id: var-engine-regression-sit
      project: risk
      team: Market Risk
      name: VaR engine regression
      environment: SIT
      match:
        pf.stream: var-engine
        pf.env: sit
      allowedRunTypes: [regression]
      cadenceMinutes: 1440
      graceMinutes: 120
      criticalPassRate: 0.90
      attentionDropPp: 2.0
      scopeTolerance: 0.10

    - id: frtb-weekly-stress-uat
      project: risk
      team: Market Risk
      name: FRTB weekly stress pack
      environment: UAT
      match:
        pf.stream: frtb-stress
        pf.env: uat
      allowedRunTypes: [regression]
      cadenceMinutes: 10080     # Weekly (7 days)
      graceMinutes: 720         # +12h grace
      criticalPassRate: 0.92
      attentionDropPp: 2.0
      scopeTolerance: 0.10

    - id: fix-gateway-conformance-uat
      project: trading
      team: Equities Trading
      name: FIX gateway conformance
      environment: UAT
      match:
        pf.stream: fix-gateway
        pf.env: uat
      allowedRunTypes: [regression]
      cadenceMinutes: 1440
      graceMinutes: 120
      criticalPassRate: 0.95
      attentionDropPp: 2.0
      scopeTolerance: 0.10
```

- **Expected Dashboard Behavior:**
  - A department manager assigned to `clearing`, `risk`, and `trading` sees all 3 projects rolled up in Portfolio Overview, ranked in **Management Attention** (`Critical` > `Attention` > `Reporting follow-up`).
  - A developer assigned only to `risk` sees **only `risk`** in Portfolio Overview (`clearing` and `trading` are stripped server-side by the BFF before rendering).
  - If `fix-gateway-conformance-uat` ends `INTERRUPTED`, Portfolio flags `Execution Reliability` and ranks `trading` for re-run without letting partial counts distort the department pass rate.

---

### 3.5 Applying & Verifying Configuration Changes

Because `deploy/helm/rp-portfolio/templates/deployment.yaml` embeds a `checksum/config` annotation over `configmap.yaml`, updating `portfolio.streams[]` and running `helm upgrade` automatically rolls the pod and runs fail-fast config validation before the readiness probe (`/portfolio/healthz`) passes:

```bash
# 1. Lint and render manifests locally before touching the cluster
helm lint deploy/helm/rp-portfolio -f /path/to/values.env.yaml
helm template rp-portfolio deploy/helm/rp-portfolio \
  -n rp-portfolio \
  -f /path/to/values.env.yaml > /dev/null

# 2. Apply configuration update (triggers clean rolling restart + startup config validation)
helm upgrade --install rp-portfolio deploy/helm/rp-portfolio \
  --namespace rp-portfolio \
  --create-namespace \
  -f /path/to/values.env.yaml \
  --wait --timeout 3m

# 3. Verify pod health, manifest version, and unauthenticated fail-closed guard
kubectl -n rp-portfolio get deploy,pods
curl -fsS "https://<rp-host>/portfolio/healthz"                            # Expect: {"status":"ok"}
curl -fsS "https://<rp-host>/portfolio/rp-plugin-manifest.json" | grep version  # Expect: "0.5.6"
curl -sS -o /dev/null -w "%{http_code}\n" "https://<rp-host>/portfolio/api/overview"  # Expect: 401
```

If startup fails, inspect `kubectl -n rp-portfolio logs deploy/rp-portfolio` for the exact `ConfigValidationError` message, fix `values.env.yaml`, and re-run `helm upgrade`. For full build, offline packaging, REMOTE plugin registration, and rollback procedures, see [CURRENT_RELEASE.md](../../CURRENT_RELEASE.md).

---

## 4. Understanding Quality Intelligence Correctly

Enterprise quality governance fails when teams misread metrics. Use this reference to ensure leadership and engineering draw only evidence-backed conclusions.

| Concept Pair / Boundary | Exact Production Semantics (`0.5.6`) | Valid Decisions & Conclusions | Conclusions You MUST NOT Draw |
|---|---|---|---|
| **1. Reporting Confidence vs Test Quality** | **Reporting Confidence** counts how many configured streams have a *current and complete* qualified execution. **Test Quality** aggregates pass rates **strictly over counted streams** (overdue, incomplete, unavailable, and no-result streams are excluded from the denominator). | *"Reporting Confidence is low (9 overdue), so our aggregate pass rate is withheld until scheduled runs resume."* | Never treat an `89%` or withheld pass rate as "the product is healthy" when half the streams are overdue or missing. |
| **2. Execution Reliability vs Product Failure** | Isolates `INTERRUPTED` / `STOPPED` / `CANCELLED` launches, `0`-case runs, and `FAILED` launches with `0` failed cases (`setup-failure` = hook/infrastructure fault). | *"FIX gateway conformance #4216 was interrupted after 13 cases—re-run and investigate runner stability before evaluating release quality."* | Do not log a product defect or declare a business regression from an interrupted run or a hook/setup crash. |
| **3. Current Qualified vs Historical Anchor** | Clicking an older run on the Overview timeline switches the **Investigation Anchor** (updating Component Breakdown, What Changed, Failures) while keeping the top **Current / Last Qualified Quality** card pinned to the latest qualified state. | *"Inspecting historical launch #4160 to see when a regression began, while still seeing current launch #4162 at 93.6%."* | Do not mistake an older historical anchor's metrics for today's live release status—check the pinned Current card and Anchor banner. |
| **4. Observed vs Formally Qualified** | **Governed** streams enforce `streams.yaml` allowlists, cadence/grace, gaps, and critical pass-rate thresholds. **Observed-only** projects derive scopes from observed attributes or exact launch names with no fabricated cadence gaps or `90%` lines. | *"Observed cohort `SIT · regression · core-full` shows 10 regressions between #4161 and #4162."* | Do not claim SLA freshness compliance or formal portfolio sign-off for an unconfigured observed-only project. |
| **5. Comparable Aggregate vs Exact Identity** | Aggregate deltas require same scope, completed qualified runs, and volume drift within `scopeTolerance` (±10%). Even when aggregate pass rate is **flat (`±0.00 pp`)**, case-level `3×3` transitions can still contain hidden regressions offset by recoveries (e.g., `4 F→P` and `4 P→S` in `L06→L07`). | *"Pass rate stayed at 94.8% (`±0.00 pp`), but Compare reveals 4 cases moved Passed→Skipped while 4 recovered."* | Never assume *"0.00 pp change"* means *"nothing broke."* Always check Compare or What Changed on release candidates. |
| **6. Failure Lifecycle** | `Passed → Failed` (failed now, passed in baseline, no earlier cohort failure); `Reintroduced` (passed in baseline, failed now, **failed earlier** in cohort); `Persistent` (failed in both baseline and current); `Candidate-only` (new/renamed `testCaseId` absent in baseline); `Unknown History` (no baseline or missing ID); `Ambiguous` (duplicate ID); `Interrupted` (execution aborted). | *"Prioritize the 6 `Passed → Failed` and 4 `Reintroduced` failures before the 13 known `Persistent` failures."* | Never call a `Candidate-only` failure a confirmed regression—it may be a newly added test or a renamed `testCaseId`. |
| **7. Retry-Recovered vs First-Attempt** | **First-attempt pass rate** measures attempt #1 (`retries[0].status`). **Final pass rate** measures final item status. **Retry-recovered** failed initially then passed; **Retry-exhausted** failed all attempts. | *"Final pass rate is 93.6%, but 8 cases needed retries (`92.0%` first-attempt, `3m 00s` overhead)—automation stability is masking friction."* | Do not equate a high final pass rate with rock-solid tests when retry-recovered volume and retry overhead are climbing. |
| **8. Outcome Variability vs Confirmed Flaky** | A **flaky candidate** requires **`≥ 5` unique exact `testCaseId` observations** AND **`≥ 2` `PASSED`/`FAILED` outcome flips** across qualified runs. Cases with `< 5` observations are explicitly withheld. | *"16 scenarios flipped ≥2 times across 8 runs—investigate for race conditions, shared test data, or unstable upstream dependencies."* | Do not assume every flaky candidate is an automation bug—intermittent product race conditions and environment instability also flip outcomes. |
| **9. Timing Regressions & Wall Clock** | A **timing regression** requires **`≥ 3` prior qualified cohort samples** AND candidate final-attempt duration slower than cohort median by **both `≥ +1.5 s` AND `≥ +45%`**. **Wall-clock duration** reflects parallel launch elapsed time; **Final sum** and **Cumulative sum** sum individual item durations. | *"Launch wall clock held at 25m 00s, yet 5 cases jumped from 5.0s median to 35.0s (+600%)—investigate service latency before parallelism hides further drift."* | Do not expect Launch wall clock to equal the sum of item durations under parallel execution, and do not flag slowdowns without ≥3 baseline samples. |
| **10. Missing / Incomplete / Ambiguous / Unattributed Evidence** | Missing `testCaseId` and duplicate `testCaseId` groups stay **outside** the `3×3` matrix with deltas withheld (`hashOnlyDiagnostic` is strictly lower-confidence). Incomplete runs label absent baseline cases `Not observed in incomplete execution`. Multi-value item attributes disclose overlap; missing attributes fall under `Unattributed` (or `Suite Path`). Skipped items with auto-`ti001` are excluded from failed-case triage and disclosed separately. | *"Fix the 2 ambiguous duplicate IDs and 6 missing-ID items in our test suite to raise exact comparison coverage from 96.8% toward 100%."* | Never treat `Not observed in incomplete execution` as deleted tests, never sum overlapping component rows to infer launch size, and never cite raw RP header `TI` when skipped items carry auto-`ti001`. |
| **11. Data Retrieval Bounds & Caching** | Portfolio scans up to `SCAN_MAX_PAGES` (`10`) × `SCAN_PAGE_SIZE` (`100`, max `300`) within `SCAN_MAX_MS` (`12s`). Project Overview scans newest `400` completed DEFAULT launches (+`10` running, +`30` DEBUG); leaf pagination caps at `50×300` (`15,000` leaves, sequential `c=1`); History Matrix & Stability cap at `30` launches (`MAX_L3_LAUNCHES`). Incomplete pagination is **never cached** and withholds official deltas. Use Refresh (`?refresh=1`) after editing defect classifications in RP. | *"Partial cohort banner indicates 1 launch failed upstream retrieval—retry refresh before publishing numbers."* | Never treat a partial-scan or incomplete-pagination snapshot as an authoritative complete launch summary. |

---

## 5. Role-Based Best Practices (Playbooks)

### Playbook 1 — Senior Manager / Department Head

- **Primary Question:** *"Are our scheduled test suites reporting reliably today, which business area carries the highest immediate risk, and what follow-up should I request?"*
- **Recommended Workflow:**
  1. Open **Portfolio** from ReportPortal's left sidebar (`/ui/#<project>/plugin/portfolio`) or bookmarked full view (`/portfolio/`).
  2. Read the top summary bar **left to right**: **Reporting Confidence** first (can I trust the denominator?), then **Test Quality**, **Execution Reliability**, and **Project Health**.
  3. Review **Management Attention** (sorted `Critical` → `Attention` → `Reporting follow-up`) to identify the #1 and #2 actionable follow-ups.
  4. Click **Project details** on a flagged project to inspect every stream's latest status, freshness, and recommended team follow-up, then click **Investigate `<stream>` →** if deeper context is needed.

![Portfolio Intelligence embedded inside ReportPortal showing Reporting Confidence, Management Attention, and left sidebar integration](./assets/01-portfolio-overview-rp.png)

*Figure 1 — Live Portfolio Intelligence (`0.5.6`) inside ReportPortal: when scheduled streams exceed their `24 h + 2 h` freshness window, Reporting Confidence explicitly reports `0 of 10 applicable streams counted (9 Overdue · 1 No qualified run)` and withholds the aggregate pass rate (`—`) instead of displaying a stale figure, while Management Attention still prioritizes `risk` (`VaR engine regression · last: 4 failed`) and `trading` (`FIX gateway conformance · Interrupted #4216`).*

![Portfolio Project Details drawer for risk showing stream breakdown and stream-aware drill-down](./assets/02-portfolio-project-drawer.png)

*Figure 2 — Portfolio Project Details drawer for `risk` (`Team Market Risk`): presents the recommended follow-up, stream-level signals (`Last known 84.0% on #4208` vs `96.0% on #4207`), secondary streams (`FRTB stress testing`, `Margin calc smoke`), and direct stream-aware handoff into Project Quality Intelligence.*

- **How to Interpret & Act:**
  - If **Reporting Confidence** shows `Overdue` or `No qualified run`, ask the owning team to restore the scheduled CI trigger or verify `pf.*` attributes before holding a release-readiness vote.
  - If **Execution Reliability** flags `Interrupted` (such as `trading / FIX gateway conformance #4216`, `13 of ~20 ran`), request a clean rerun and environment check rather than escalating a product defect.
  - Use **Show execution problems** or **Show projects in table** to cross-filter the comparison table and share the URL (filters persist in the query string).
- **Common Mistakes to Avoid:** Treating failed test cases as confirmed `Product Bug` counts before triage; comparing teams' raw pass rates without checking Reporting Confidence and suite scope.

---

### Playbook 2 — Test Manager / Technical Lead

- **Primary Question:** *"Is quality improving or deteriorating across recent builds, did any scheduled runs drop out, which components are degrading, and how much uninvestigated failure backlog remains?"*
- **Recommended Workflow:**
  1. Drill from Portfolio's Project Details drawer into **Project Quality Intelligence → Overview** (or select the project & governed stream directly).
  2. Inspect the **Dual-Track Execution & Quality Timeline**: verify expected reporting windows, look for amber **GAP** columns (missed cadence windows) and hatched **Diagnostic Track** markers (`Ad-hoc`, `Interrupted`) kept safely outside the quality curve.
  3. Scan **Component Quality Breakdown** (`Summary` mode) for the steepest negative `Δ vs Base` and defect mix (`PB`, `TI`, `AB`, `SI`), then toggle **Summary | History** to inspect the **Component History Matrix** (`Show numbers`, `12 runs`) for sustained multi-build patterns.
  4. Review **What Changed** (`Passed → Failed`, `Reintroduced`, `Slow`) and check the **Failures** badge count to track triage burn-down.

![Project Quality Overview for risk VaR engine regression showing Dual-Track Timeline, Component Breakdown, and What Changed](./assets/03-project-overview-summary.png)

*Figure 3 — `risk / VaR engine regression · SIT` Overview: pins `#4208` (`84.0%`, `−12.00 pp` vs `#4207`), plots the `90%` configured critical threshold, isolates `Ad-hoc #4122` on the diagnostic track, highlights `monte-carlo` (`66.7%`, `−16.67 pp`) as the top deteriorating component, and surfaces `3 Reintroduced` cases in What Changed.*

![Component History Matrix showing stabilized Summary/History toggle and single-row compact toolbar](./assets/04-project-overview-history.png)

*Figure 4 — `Component History Matrix` (`0.5.6`): reveals multi-build failure intensity across `12` qualified runs with the single-row merged legend and controls toolbar—and illustrates how older metadata-poor runs (`#4116–#4121`) show under `Unattributed` while enriched runs (`#4175–#4208`) resolve cleanly by component.*

![Incomplete execution protection on trading FIX gateway conformance showing Interrupted #4216 and Missed 24 Nov gap](./assets/08-project-incomplete-governance.png)

*Figure 5 — `trading / FIX gateway conformance · UAT`: demonstrates incomplete-run protection—when `#4216` is interrupted after `13` cases, Overview refuses to substitute the prior `100%` passing run `#4215`, surfaces `Incomplete run`, highlights the `24 Nov` reporting gap, and isolates all `4` interrupted events on the diagnostic track.*

- **How to Interpret & Act:**
  - Click a component row in **Component Quality Breakdown** or a hot cell in **Component History Matrix** to jump straight into **Failures** pre-filtered to that component and launch.
  - After QA completes defect classification in native ReportPortal, click the **Refresh (`↻`)** button in the top bar (`?refresh=1`) to pull fresh defect counts immediately without waiting for the 30-second cache TTL.
- **Common Mistakes to Avoid:** Interpreting the heatmap's failure-share shading as a configured pass/fail gate (the color scale encodes observed failure share only); investigating an older clicked launch on the timeline without noticing the Anchor banner.

---

### Playbook 3 — Developer

- **Primary Question:** *"Did my recent change introduce a genuine regression, was this test already failing before, and what exact error occurred?"*
- **Recommended Workflow:**
  1. Open **Project Quality Intelligence → Failures** (or click a deteriorating component from **Overview**).
  2. Use the left **Facets** sidebar—note that **Failure Lifecycle** and **Defect Subtype** are **Local** to Failures, while **Component** and **Layer** are **Shared** across workspaces. Filter first to **`Passed → Failed`** and **`Reintroduced`**, and optionally **`TI · To Investigate`** to focus on unexamined failures.
  3. Scan the inline **Recent History** strip to verify whether the test was solidly green before this build (`7× PASS → FAIL`) or flapping intermittently.
  4. Click any failing scenario row to open the **Evidence Inspector** drawer: check Baseline vs Candidate status/duration, cohort history tiles, and the `[ERROR]` log preview.
  5. Click **Open Item in ReportPortal ↗** to inspect full attachments/screenshots/stack traces or update the defect classification, OR click **Open Full Diff →** to inspect the exact **Compare** (`3×3` Transition Matrix) view between two specific builds.

![Failures Workspace on nick_personal showing Local vs Shared facets, Failed-Only Defect Triage, and History Strips](./assets/05-project-failures-triage.png)

*Figure 6 — Failures Workspace (`nick_personal`, `#4162`): exposes all `28` failed leaves sorted by investigation priority (`6 Passed → Failed`, `4 Reintroduced`, `13 Persistent`, `3 Candidate-only`, `1 Ambiguous ID`, `1 Unknown History`), maps custom subtypes `DF` (`Data Feed Defect`) and `EI` (`Env Instability`) accurately, and explicitly excludes `4` skipped items carrying RP auto-TI.*

![Evidence Inspector open on New regression case 6 showing baseline comparison, 8-run cohort history, error log, and RP deep link](./assets/06-project-evidence-inspector.png)

*Figure 7 — On-demand Evidence Inspector on `eng-val-newreg-06`: confirms `7× PASS` (`#4155–#4161`) followed by `#4162 FAIL`, displays exact metadata (`component: regulatory-reporting`, `layer: ui`, `priority: p1`), previews `[ERROR] MarketDataStaleTickError`, and provides one-click deep links to both baseline and candidate items in native ReportPortal.*

![Compare Workspace showing Aggregate Eligibility, Comparison Confidence, 3x3 Exact Transition Matrix, and Outside-Matrix Exceptions](./assets/07-project-compare-matrix.png)

*Figure 8 — Compare Workspace (`#4161 → #4162`, `500 vs 500`): pairs Aggregate Eligibility (`−1.20 pp`, `94.8% → 93.6%`) with exact `3×3` Transition Matrix (`451` stable pass, `10` regressions, `6` recovered, `13` persistent, `4` skipped) while keeping `6` candidate-only, `6` baseline-only, `8` missing-ID, and `2` ambiguous duplicate groups transparently outside the matrix.*

- **How to Interpret & Act:**
  - Click the **`10 Regression`** cell in Compare's `3×3` matrix to filter the Diff Table strictly to exact `PASSED → FAILED` transitions.
  - Check **Outside Matched `3×3` Matrix → Candidate-only** before assuming a newly failing case is a regression—if it had no baseline observation, confirm whether it is a new test or a changed `testCaseId`.
- **Common Mistakes to Avoid:** Relying on native RP `/item/history` when duplicate IDs or hash collisions exist; misreading `Persistent` failures as regressions caused by today's commit.

---

### Playbook 4 — Automation Tester / SDET

- **Primary Question:** *"Which tests are flapping across runs, how much are retries hiding instability and wasting CI time, which scenarios regressed in execution speed, and where is our test metadata broken?"*
- **Recommended Workflow:**
  1. Open **Project Quality Intelligence → Stability & Timing** (adjust **Depth** e.g. `12 runs` up to `30` if needed).
  2. Review the four KPI cards: **Cross-Run Instability** (`flaky candidates` with `≥5` obs + withheld count), **Retry Dependency** (`First-attempt → Final` pass rate, `retry-recovered`, `retry-exhausted`, `Retry overhead`), **Execution Timing** (`wall clock` vs `Final sum` vs `Cumulative` + `timing regressions`), and **Diagnostic Events** (plus missing-ID and ambiguous-ID exclusion disclosures).
  3. Work through **Flaky Candidates & Retry-Affected Scenarios** to prioritize highest flip counts (`6 flips / 8 runs`) and retry-recovered scenarios for stabilization (wait conditions, fixture isolation, deterministic mocks).
  4. Inspect **Launch Wall-Clock Duration Trend** alongside **Timing Regressions (`≥3` samples, `≥+1.5s` and `≥+45%`)** and **Slowest in `#<anchor>`**.
  5. Switch to **Compare → Outside Matched `3×3` Matrix** to audit `Missing testCaseId` and `Ambiguous duplicate testCaseId` rows and fix the offending Scenario Outlines or test ID generators.

![Stability and Timing Workspace showing 16 flaky candidates, Retry Dependency 92.0% to 93.6%, Wall-Clock Duration Trend, and 5 Timing Regressions](./assets/09-project-stability-timing.png)

*Figure 9 — Stability & Timing (`nick_personal`, `8` qualified runs): surfaces `16 flaky candidates` (`8` withheld with `<5` observations), exposes `8 retry-recovered` and `4 retry-exhausted` cases lifting pass rate from `92.0%` first-attempt to `93.6%` final at `3m 00s` retry overhead, keeps `25m 00s` wall clock distinct from `1h 04m` final sum and `1h 07m` cumulative execution, and pinpoints `5` timing regressions (`5.0s → 35.0s`, `+600%`).*

- **How to Interpret & Act:**
  - Filter by `component` or search prefix (for example `eng-val-flaky`) to focus on one owning squad—both KPI cards and tables recalculate strictly over the filtered subset.
  - Watch the gap between **First-attempt** and **Final** pass rate: if Final looks healthy while Retry-recovered climbs, fix the underlying synchronization/test-data flakiness before retries begin exhausting.
- **Common Mistakes to Avoid:** Adding blanket retries to mask flaky tests instead of fixing root causes; leaving Cucumber Scenario Outlines with a shared static `testCaseId`; mistaking `<5` observation cases for "0% flaky."

---

## 6. Configuration Troubleshooting & FAQ

### 1. Why is a project or stream missing from Portfolio Overview?
Check three things in order:
1. **Not configured in `streams.yaml`:** Only projects/streams explicitly listed under `portfolio.streams[]` appear in Portfolio Overview. *(Unconfigured projects still work in Project Quality Intelligence.)*
2. **Viewer lacks ReportPortal project assignment:** The BFF intersects configured projects with the signed-in viewer's `assignedProjects` from ReportPortal `GET /api/users`. Even `ADMINISTRATOR` accounts only see assigned projects while `bff.adminSeeAllProjects` is `false` (default).
3. **Active Portfolio scope filter:** Check whether a Team, Project, Environment, Freshness, or Search filter is active in the top bar (or URL query string) and clear filters.

### 2. Why does a stream show `No qualified result` or `Overdue` when launches exist in ReportPortal?
- **`No qualified result` (`Unknown`):** Existing launches either do not match **all** `match` key/value pairs (`pf.stream` AND `pf.env` exact case-sensitive match), are in `mode: DEBUG`, are still `IN_PROGRESS`, lack `pf.run_type`, carry a `pf.run_type` outside `allowedRunTypes`, or carry conflicting values for the same `pf.*` key. Open **Stream Detail** and enable **Show excluded launches** (or check Project Quality's Diagnostic Track) to see the exact exclusion reason on each launch.
- **`Overdue` (`Stale`):** The latest qualified launch completed more than `cadenceMinutes + graceMinutes` ago (default `1440 + 120 = 1560` minutes = 26 hours). Either the scheduled CI job stopped running, recent runs were disqualified, or `cadenceMinutes` in `streams.yaml` is tighter than the team's actual schedule (e.g., weekly suite left at default 24 h).

### 3. Why was a launch excluded from quality calculations (shown only on the diagnostic track)?
A launch is intentionally isolated from formal quality metrics when any of the following is true:
- ReportPortal launch `mode` is `DEBUG`.
- `pf.run_type` is missing, not in `allowedRunTypes` (governed streams), has conflicting duplicate values, or is a non-formal run type (`adhoc`, `ad-hoc`, `debug`, `manual`, `experimental`, `dev`, `rerun`).
- Execution ended in an incomplete status (`INTERRUPTED`, `STOPPED`, or `CANCELLED`).
- Execution is still `IN_PROGRESS` (displayed separately as running without replacing completed results).
- Execution recorded `0` statistical test items (`total === 0`).

### 4. Why does a project show `Suite Path` instead of `Component` / `Layer` / `Priority`?
Project Quality Intelligence discovers grouping dimensions **exclusively from item-level `item.attributes`** (never inheriting Launch-level attributes). When statistical leaf items carry no item-level attributes, the UI degrades cleanly to **`Suite Path`** (`__SUITE__`, derived from ReportPortal's `pathNames.itemPaths`). Fix by enabling item/scenario attribute reporting (for example `RP_SCENARIO_ATTRIBUTES_ENABLED=true` in Ruby Cucumber SDK `2.0.2` or populating `attributes` on item-start REST payloads).

### 5. Why are some tests marked `Unattributed` or why do component totals exceed the distinct launch total?
- **`Unattributed`:** Those statistical leaf items do not carry the currently selected grouping attribute key (e.g., `30` of `500` items lack a `component` attribute). They remain fully counted in launch totals and explicitly visible in the `Unattributed` row.
- **Bucket sum > distinct launch total:** One or more test items carry **multiple values for the same attribute key** (e.g., `component:order-routing` AND `component:risk-margin`). Each value bucket displays all matching items while the UI discloses exact `distinctAttributed`, `distinctUnattributed`, and `overlappingItems` counts so launch totals are never double-counted.

### 6. Why are some items marked `Ambiguous` or excluded from the `3×3` comparison matrix?
The `3×3` Exact Transition Matrix admits **only 1:1 unique non-empty `testCaseId` matches** with standard final outcomes (`PASSED`, `FAILED`, `SKIPPED`). Items are kept transparently in **Outside Matched `3×3` Matrix** when:
- **Ambiguous duplicate `testCaseId`:** Two or more statistical leaves in the same launch share the exact same `testCaseId` (most commonly parameterized tests / Scenario Outlines without per-row IDs, or a process-wide `RP_TEST_CASE_ID` override). Cardinality is computed across the full launch before any filtering; every sibling is preserved and result/duration deltas are withheld.
- **Missing `testCaseId`:** Items with empty/null `testCaseId` cannot form exact matches (unique 32-bit hash-only pairs are annotated strictly as lower-confidence diagnostic hints with duration deltas withheld).
- **Candidate-only / Baseline-only / Unobserved in incomplete execution:** Present on only one side of the pair.

### 7. Why does a comparison say `Ineligible` or `Low-confidence` and withhold the official pass-rate delta?
`evaluateComparisonEligibility()` withholds official aggregate deltas whenever a like-for-like comparison would be misleading:
- Either baseline or candidate ended incomplete (`INTERRUPTED`, `STOPPED`, `CANCELLED`), is non-qualified (`DEBUG`, `adhoc`, excluded), or has `0` statistical items.
- Baseline and candidate belong to different declared scopes (`env`, `run_type`, or `pf.scope`), or are ungoverned `obs:all` launches with different launch names.
- Pagination was incomplete on either launch.
- **`Low-confidence`:** Executed test count drifted by more than `scopeTolerance` (default `±10%`, e.g., `500 → 350` cases). Exact case-level `3×3` transitions remain fully inspectable even when the aggregate percentage-point delta is withheld.

### 8. Why are flaky candidates or timing regressions withheld?
Quality Intelligence enforces minimum sample-size guards to prevent false alarms:
- **Flaky candidates:** Require at least **`5` unique exact `testCaseId` observations** across qualified complete runs (`MIN_VARIABILITY_OBSERVATIONS = 5`) and **`≥ 2`** `PASSED`/`FAILED` outcome flips. Cases with `< 5` observations are explicitly counted as withheld; missing-ID and ambiguous-ID items are excluded.
- **Timing regressions:** Require at least **`3` prior qualified cohort samples** (`MIN_DURATION_BASELINE_SAMPLES = 3`) with exact unique `testCaseId`, AND candidate final duration exceeding the cohort median by **both `≥ +1.5 s` and `≥ +45%`**.

### 9. Why does Project Quality Intelligence show a different `To Investigate` count or `Failed` count than native ReportPortal?
Two verified ReportPortal `5.15.6` accounting behaviors explain legitimate differences—and Quality Intelligence reconciles and discloses both explicitly:
1. **`To Investigate` count:** Native ReportPortal automatically assigns `ti001` (`To Investigate`) to `SKIPPED` items and includes them in launch header defect totals (for example, `11` failed `TI` + `4` skipped auto-`TI` = `15` in native RP). Project Quality Intelligence computes **Failed-Case Defect Triage strictly over `FAILED` leaves** (`11`) and explicitly discloses *"Excludes 4 skipped items that carry ReportPortal auto-TI."*
2. **`Failed` count on interrupted runs:** Native ReportPortal folds `INTERRUPTED` leaf items into `launch.statistics.executions.failed` (for example, `6 FAILED + 4 INTERRUPTED` shows as `Failed: 10` in native RP). Project Quality Intelligence separates `FAILED` (`6`) from `INTERRUPTED` (`4`) while reconciling `6 + 4 = 10` against native launch totals.
3. **Stale cache after editing defects in RP:** Project Quality caches complete launch leaves for `30s` (`PROJECT_CACHE_TTL_MS`). Click **Refresh (`↻`)** (`?refresh=1`) to pull updated defect classifications immediately.

### 10. How do I safely run debug, ad-hoc, or rerun executions without distorting dashboards?
Use either of these verified patterns (both keep formal pass rates, trends, and stability cohorts completely clean):
- **Preferred for local/dev debugging:** Set launch mode to **`DEBUG`** (`RP_LAUNCH_MODE="DEBUG"`).
- **Preferred for visible team ad-hoc checks:** Keep `mode: DEFAULT` and set **`pf.run_type:adhoc`** (or `pf.run_type:rerun` for manual reruns, provided `rerun` is not added to `allowedRunTypes`).
- Never tag an exploratory or partial subset run with an allowed production `pf.run_type` (like `regression`) under the same `pf.stream`, `pf.env`, and `pf.scope`.

---

## 7. Onboarding & Adoption Checklist

Use this checklist when onboarding a new team or project to Quality Intelligence Suite V1.1 (`0.5.6`).

### Phase 1 — Access & Day-One Validation (Level 1)
- [ ] Confirm `rp-portfolio:0.5.6` (Helm Chart `0.2.0`) is deployed on the **exact same origin** as ReportPortal UI and `/portfolio/healthz` returns `{"status":"ok"}`.
- [ ] Confirm REMOTE plugin `Quality Intelligence` (`0.5.6`) is registered in ReportPortal and both **Portfolio** and **Project Quality** icons appear in the sidebar.
- [ ] Confirm target users are explicitly assigned to their ReportPortal projects (`assignedProjects`).
- [ ] Open **Project Quality** on an existing project and verify launches load cleanly with zero browser errors.

### Phase 2 — Test & CI Metadata Enablement (Level 2)
- [ ] Add Launch attributes (`pf.env`, `pf.run_type`, `pf.scope`, optionally `pf.business_date` / `pf.cycle`) in CI jobs with **no commas** and **no conflicting duplicate keys**.
- [ ] Configure non-formal developer/exploratory runs to use `mode: DEBUG` or `pf.run_type:adhoc`.
- [ ] Audit test case identity so every scenario—and every parameterized/Scenario Outline row—emits a **stable, unique `testCaseId`**.
- [ ] Emit consistent lowercase item attributes (`component`, `layer`, `priority`) on statistical leaf test items.
- [ ] Confirm retries use native ReportPortal retry reporting (`retry: true`) and failures log concise `ERROR` messages.
- [ ] Verify in Project Quality: `Component` is discovered automatically (not degraded to `Suite Path`), Compare shows high exact `3×3` match coverage with minimal `Ambiguous` or `Missing testCaseId` exceptions, and Stability shows retry/flakiness telemetry.

### Phase 3 — Portfolio Governance Onboarding (Levels 3–4)
- [ ] Add stream definitions to `portfolio.streams[]` in your environment Helm values file (`id`, `project`, `team`, `name`, `environment`, `match.pf.stream`, `match.pf.env`, `allowedRunTypes`, realistic `cadenceMinutes`, `graceMinutes`, `criticalPassRate`, `attentionDropPp`, `scopeTolerance`).
- [ ] Verify **zero credentials or tokens** exist anywhere in Helm values or Git.
- [ ] Run `helm lint` and `helm template`, then deploy with `helm upgrade --install ... --wait` and confirm clean pod startup (passing fail-fast `ConfigValidationError` checks).
- [ ] Verify unauthenticated `GET /portfolio/api/overview` returns `401` and an unauthorized viewer receives `403` for unassigned projects.

### Phase 4 — First Successful Operational Walkthrough
- [ ] **Leadership check:** Confirm the onboarded stream appears in **Portfolio Overview** under Reporting Confidence as *counted* after a scheduled CI run, and that **Project details → Investigate `<stream>` →** navigates directly to the matching stream in Project Quality.
- [ ] **Engineering check:** Complete one real failure investigation end-to-end—Overview → Component Breakdown / History Matrix → Failures (`Passed → Failed` / `Reintroduced`) → Evidence Inspector → **Open Item in ReportPortal ↗** → classify defect in RP → click **Refresh (`↻`)** in Quality Intelligence and verify the updated defect subtype appears immediately.
