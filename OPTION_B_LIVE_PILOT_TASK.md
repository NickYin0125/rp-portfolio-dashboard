# Antigravity Task — Option B ReportPortal Integration, One Live Stream

## 1. Mission

Implement a working vertical slice of **ReportPortal Portfolio Overview** on the existing local ReportPortal deployment. A viewer signs in to ReportPortal, opens **http://rp-2607.localhost:18080/portfolio/**, and sees the real latest qualified result, a comparable baseline when available, and a working native Launch link for one configured project and one reporting stream.

Reuse the approved Department Manager dashboard, project panel, stream details, filters and English, Simplified Chinese, and Hong Kong Traditional Chinese resources. This is an integration task. Make only the UI changes needed for live data, authentication and accurate empty/error states.

Architecture:

~~~text
Browser → Traefik /portfolio → Portfolio service
                               ├─ serves the existing React build
                               ├─ exposes the Portfolio BFF API
                               └─ reads ReportPortal API as the current viewer

Separate QA seeder → ReportPortal ingestion API → dedicated test project
~~~

Deliver one Portfolio image and one independent Portfolio Helm release. Keep ReportPortal, its wrapper Helm release, Kubernetes dependencies, and existing Cucumber ingestion separate. The application reads ReportPortal via REST. Use process memory for any cache. Keep database access, the REMOTE plugin, background collection, notifications, and multi-worker launch reconciliation outside this slice.

## 2. Workspace and source hierarchy

Work in **/Users/nick/Documents/rp-portfolio-discovery**. Preserve the working files from Claude and Antigravity. Inspect the workspace for its current version control state and retain a reversible baseline before edits. Treat the sibling SDK checkout as a read-only reference.

| Read | Purpose |
|---|---|
| 01_ENVIRONMENT_BASELINE.md, 02_API_DISCOVERY.md, EVIDENCE_INDEX.md | Deployment, confirmed 5.15.6 request/response behavior, and limits of previous live evidence |
| 04_OPTION_B_PORTFOLIO_SERVICE.md, 08_RECOMMENDATION.md | Deployment and authorization design. This task narrows the implementation to one live stream |
| 05_DATA_CONTRACT_AND_LATEST_RULES.md and prototype/docs/PRODUCT_DECISIONS.md | Approved launch, KPI, project roll-up and reporting decisions |
| prototype/src/data/api.ts, prototype/src/App.tsx, prototype/src/domain/types.ts and prototype/src/domain/messages.ts | API injection, domain model, Date fields and locale-neutral messages |
| prototype/src/domain/rules.ts, portfolio.ts, projects.ts and their tests | Reuse the existing calculation logic and preservation tests |
| prototype/src/data/rpLinks.ts and prototype/vite.config.ts | Version-specific native links and base-path serving |
| fixtures/acceptance_fixtures.json | Offline reference cases and sanitized ReportPortal shapes |

Target **ReportPortal 26.0.7, service-api and service-ui 5.15.6**, from the CucumberReportportal wrapper chart at **v2.0.2**, wrapper chart **1.3.1**, upstream dependency **26.10.26**. Previous read-only inspection confirmed kind cluster **rp2607**, local kubeconfig **~/.kube/rp2607.config**, namespace **reportportal**, Traefik class **traefik**, host **rp-2607.localhost**, and API Service **reportportal-api:8585**. Existing paths are **/**, **/ui**, **/uat**, **/api**, and **/automation-videos**. Verify the current context, namespace, ingress and service routes read-only before targeting anything. Keep the chosen hostname and port consistent with the browser's ReportPortal session.

Helm source: https://github.com/NickYin0125/CucumberReportportal/tree/v2.0.2/helm/reportportal-rich-experience

### SDK and seed-data references

The supplied paths explicitly point to **1.3.3** checkouts. Use them as worked examples and validate executable code against **2.0.2**, the pilot's SDK target. The local 2.0.2 checkout has the same basic start/finish and log method signatures inspected for the supplied snippet. This does not establish parity for every payload, join behavior or fixture.

| Reference | Use |
|---|---|
| /Users/nick/Documents/crr-2.0.2/lib/reportportal_cucumber/reportportal/api.rb | Primary reference for start_launch, start_item, finish_item, finish_launch, launch_by_uuid and optional log_batch |
| /Users/nick/Documents/crr-2.0.2/lib/reportportal_cucumber/service/payload_builder.rb and lib/reportportal_cucumber/config.rb in the same checkout | Actual 2.0.2 payload and configuration. Check endpoint and project resolution, timestamps, IDs, auth and attribute parsing |
| /Users/nick/Documents/crr-2.0.2/lib/reportportal_cucumber/cucumber/formatter.rb | Scenario statistics and the normal SDK reporting path |
| /Users/nick/Documents/crr-1.3.3/lib/reportportal_cucumber/reportportal/api.rb and service/payload_builder.rb under lib/reportportal_cucumber/ | Historical low-level sample and extra payload examples |
| /Users/nick/Documents/crr-1.3.3/examples/current_sdk/README.md | Full Cucumber examples to consult when adapting one example to 2.0.2 |
| /Users/nick/Documents/crr-1.3.3/examples/m3b/README.md and examples/m3c_attributes/README.md | Identity, retries and attributes reference |
| /Users/nick/Documents/crr-qa-1.3.3/docs/reviews/assets/qa-1.3.3-live-20261103T115435Z-8112/cucumber10.2.0-rich/rp-snapshot.json | Historical Launch, Items and Logs snapshot. Extract only sanitized fields required by the Portfolio adapter |
| /Users/nick/Documents/crr-1.3.3/spec/support/rp_mock_server.rb | WebMock-backed SDK test double. Use an actual in-process HTTP fake for BFF integration tests across processes |

## 3. Execution and access boundaries

Implement and verify locally through build, automated tests, browser tests against a local HTTP fake, and Helm rendering. These steps can proceed as soon as work starts. Use the kubeconfig above explicitly for live reads. Before a live mutation, obtain the owner's authorization for the exact **Portfolio release and namespace** or **test project and test-data write**, as applicable. Reuse authorizations already granted for those actions. Reuse an existing permitted non-admin viewer and a designated reporting credential when available. Coordinate account creation, role changes or CI edits with the owner if needed. Continue independent work while any live action is pending.

Use process-injected credentials for seeding and an actual ReportPortal browser session for viewing. Prevent secrets from appearing in commands shown to the user, logs, screenshots, Git, Kubernetes manifests, and evidence bundles. Use only the designated local/QA ReportPortal project. Keep seed writes, permission changes, and failure simulation out of ordinary application startup and tests. Inject 5xx and timeouts through the test fake.

Report completion as **Offline verified**, **Deployed**, or **Live verified** according to evidence. For a blocked live step, record exactly what remains and the required environment or authorization.

## 4. Work package A — Define and seed the pilot stream

### Configure one stream

Use the exact ReportPortal project key supplied by the owner. Suggested stream identity:

~~~yaml
department: Post-Trade & Risk Technology
streams:
  - id: ccd-regression-sit
    project: REPLACE_WITH_AUTHORIZED_TEST_PROJECT
    team: Clearing
    name: CCD regression
    environment: sit
    match:
      pf.stream: ccd-regression
      pf.env: sit
    allowedRunTypes: [regression]
    scopeKey: pf.scope
    cadenceMinutes: 1440
    graceMinutes: 120
~~~

This is a proposed configuration shape. Map the fields to the existing model, validate it at startup and use the approved threshold/scope settings. Require positive qualification for live mode. A run qualifies only when the project and exact stream/environment match, the mode is DEFAULT, and the formal run type is allowlisted. Missing, conflicting, or unrecognized qualification attributes do not qualify. Keep Launch names free-form. Use explicit same-scope metadata for the pilot comparison. Keep the pilot at one Launch per formal execution. Preserve the SDK's scenario-retry semantics.

Required **Launch-level** attributes:

~~~text
pf.stream:ccd-regression,pf.env:sit,pf.run_type:regression,pf.scope:full
~~~

When running through Cucumber, assemble the full RP_ATTRIBUTES list before the formatter initializes. The environment value replaces the entire YAML launch_attributes list in SDK 2.0.2. Preserve unrelated existing attributes, validate delimiter handling and avoid duplicate reserved keys. When calling start_launch directly, pass the complete attributes array explicitly. The caller that creates a shared Launch owns its attributes.

### Deliver a reproducible seed command

Use bundled Ruby SDK 2.0.2 in a test-only script or isolated test harness. Use synchronous reporting and disable debug curl output. Resolve the documented environment variables **RP_ENDPOINT**, **RP_PROJECT** and **RP_API_KEY** from the approved environment. Require an explicit execution option and explicit allowed target. A dry run prints the plan with redacted credentials. Use a unique dataset marker and a dedicated test project or isolated run set so earlier seed attempts cannot alter expected results.

The supplied 1.3.3 Ruby sample gives the intended lifecycle. Generate exact Launch-level totals through real test items, with distinct UUIDs and stable, synthetic scenario IDs for comparable runs. Use one countable STEP per scenario (has_stats true); if adding lower Gherkin steps use has_stats false. A SUITE wrapper may follow the SDK formatter. Verify that nested items do not inflate the Launch total. Logs and attachments are unnecessary for this acceptance and may be omitted. Finish leaves before the parent, then finish the Launch. Record and use the returned Launch UUID for ingestion. Resolve the numeric Launch ID separately for ReportPortal deep links. Catch ambiguous or failed writes, record identifiers, avoid blind re-creation on retry, and handle open seed runs explicitly. Skip automatic deletion of shared data.

Run the following in chronological completion order. Ten scenarios per formal Launch give the requested percentages with minimal payload. Use deterministic scenario outcomes and verify what the server stored through GET before treating a seed step as complete.

| Scenario | Seeded Launch | Expected Portfolio result |
|---|---|---|
| L1 | DEFAULT, regression, full. 9 passed, 1 failed | Latest = L1, 90.0%. No comparable baseline yet |
| L2 | DEFAULT, regression, full. 8 passed, 2 failed | Latest = L2, baseline = L1, 80.0%, **−10 pp**, Critical under the approved threshold |
| L3 | Newer, DEBUG mode. 10 passed. Set a debug run type | Latest remains L2. The dashboard may omit native DEBUG entirely when the query excludes it |
| L4 | Newer, DEFAULT with pf.run_type=adhoc. 10 passed | Latest remains L2. Proves application qualification independently of native DEBUG filtering |

Also cover missing/unknown run type in the offline suite. As an extension of live acceptance, hold a new formal Launch open long enough to verify Running alongside L2. Finish the run and verify that it becomes the latest result. An execution with 19 of 20 passing gives 95% and a 15 pp **raw** delta from L2. The case-count drift can make that comparison low confidence under the approved scope tolerance. To assert a normal-confidence +15 pp delta, seed L1, L2 and the running transition with the same 20-scenario scope from the outset (18/20, 16/20, 19/20). Keep the 10-scenario sequence as the default smoke and avoid asserting normal confidence across different sample sizes.

Allow bounded polling for ReportPortal ingestion visibility. Capture project, dataset marker, UUID, numeric ID, status, counters, timestamps and sanitized GET proof for each completed step. Do not copy production business data or raw logs into the seed dataset.

## 5. Work package B — Implement the BFF and connect the existing UI

### Process and endpoints

Use the workspace's TypeScript stack for both sides so the BFF can reuse the stream engine and typed message descriptors. A small router or Node HTTP server is sufficient. Keep modules for configuration, ReportPortal transport, launch normalization, selection and serialization readable and directly testable.

| Route | Expected behavior |
|---|---|
| GET /portfolio/ | Existing React UI served with the correct base path |
| GET /portfolio/api/overview | Authenticated, viewer-filtered live snapshot and collection time, with per-stream unavailable states when appropriate |
| GET /portfolio/api/overview?refresh=1 | Explicit reread within the same bounded limits. May serve the existing Retry interaction by refreshing the overview on this pilot |
| GET /portfolio/healthz | Minimal process health for probes, with no user or project data |

Use separate DTO and domain models where necessary. Document the JSON response and version it using a lightweight version field or agreed path convention. Serialize instants as ISO 8601 UTC and keep business dates as calendar strings. The frontend adapter must validate and hydrate the project's nested dates, including history, running, previous, outage times, and typed message values of kind time/when before invoking existing UI formatters. Keep reason message IDs and values locale-neutral. Preserve zero, null and missing distinctions. Pass actual ReportPortal version and an externally usable same-origin UI URL. Never put internal DNS names or viewer credentials in native links.

Wire an HttpPortfolioApi into the current application entry point. Preserve the demo as an explicit development choice. A live authentication failure, invalid JSON, timeout or empty scope must produce the corresponding sign-in, error or empty state. Live requests must never fall back to fabricated demo results. Preserve current URL filters, project panel, stream detail routes, keyboard behavior and the three locales. Reuse the existing stream and project business calculations and approved denominators. Remove stale numbers from current aggregates and label historical evidence where surfaced under D7. Show Unknown when an outage prevents confirming execution reliability.

### Authorization and transport

Use the viewer's own ReportPortal session on the same scheme, hostname and port. Verify the 5.15.6 login/session shape against the local deployment and isolate it in a browser adapter. Read only the expected ReportPortal Bearer session for the PoC. Keep the value out of URLs, console output, frontend persistence outside ReportPortal's existing session, telemetry and logs. Treat the token as opaque on the BFF. Call GET /api/users to establish identity and assignedProjects, intersect with configured projects, and restrict all upstream reads and all response fields to that intersection. For the initial pilot use the explicit intersection for administrators too unless the owner approves a different rule.

Authenticate each data request before serving any cached response. A small **empty-cache or cache-disabled first pass** is acceptable for the single stream. If implementing an in-memory cache now, scope normalized data and last-known snapshots to the viewer authorization context plus the project and stream. Do not cache raw Bearer tokens. Recheck membership on every request for this slice. Fail closed when it cannot be checked. A 401 clears frontend live data and surfaces sign-in. A project 403 must never fall back to cached rows or counts. Ensure a stale response from a previous viewer cannot repopulate the screen. Set user-specific responses to Cache-Control: private, no-store. Use a fixed upstream origin, fixed allowed GET routes and bounded timeouts. Reject redirects that would forward credentials to an unexpected destination. Avoid proxying arbitrary URLs or raw upstream errors.

Use a configured internal endpoint and verify the exact base-path behavior for reportportal-api:8585 before wiring the client. If the ingress maps the external /api prefix differently, capture that in the upstream adapter configuration. Verify it with a redacted request through the deployed process. Accept neither a default admin key for browser requests nor the QA seed credential in the deployment.

### Reporting queries and selection

Use the normal project Launch list. GET /launch/latest returns latest entries by Launch name, so it cannot select the latest for a reporting stream. Use the verified AND filter for pf.stream and pf.env when supported. Revalidate qualification locally on normalized rows. Read page metadata, bound page size, total pages and request time, and record whether the scan is complete. Continue past newer disqualified records, and across pages until the latest result and comparable baseline are proven, or the relevant candidate set is exhausted. Cover ordering ties using endTime, then startTime, then numeric ID. If stable secondary sort is unavailable, include boundary ties or otherwise prove the result before reporting it as definitive. If the scan stops early, expose an explicit incomplete scan and suppress any latest/baseline or KPI that is unproven. A complete successful scan with no qualifying result is the only basis for “no qualified result.” Keep the running query separate so an in-progress run cannot replace the latest completed result. Handle omitted zero counters, null times, unknown status and invalid response bodies explicitly.

## 6. Work package C — Ship a separate Helm release

Create an independent Portfolio chart in this workspace, with a container build for React plus the BFF. Supply **one Deployment, one Service, a ConfigMap and one Traefik Ingress**. Deploy a single replica for the pilot, with readiness/liveness checks and reasonable resource settings. Keep the upstream DNS, public URL and pilot configuration in values. Keep credentials out of values. Pin the image tag or digest and document loading the built image into the selected kind cluster when no registry is used.

Use the same existing host and ingress class. Route **/portfolio** with Prefix semantics to the Portfolio service. Define the route contract consistently, preferably preserving the prefix and handling it in the service. Redirect /portfolio to /portfolio/ where needed for relative assets. Keep API routing separate from SPA fallback. Verify that JS/CSS assets are requested under the correct prefix and that opening a hash detail URL directly works. Ensure the Portfolio chart owns only Portfolio resources, with a rollback/uninstall procedure for that release. Preserve the existing ReportPortal and video paths. Run helm lint and helm template before the authorized install. Record the image and values used and retain the exact deployment command with placeholders for environment-specific paths.

## 7. Verification and acceptance

### Run sequence

1. Run the current prototype checks before editing. Implement the configuration, HTTP fake, BFF, UI adapter and chart with the fake as the upstream. Perform browser verification at the actual `/portfolio/` path in this mode as well.
2. Render the independent chart with pilot values. After the approved deployment, wait for rollout, open a signed-out tab to check the sign-in path, then sign in normally and open the same Portfolio URL. Check the empty state when the test stream has no qualifying Launch yet.
3. Against the authorized project, run the SDK seeder's dry run, then seed L1 and verify the one-result dashboard. Seed L2 and verify the comparison. Add L3 and L4 and repeat the check with both in ReportPortal. Keeping the cases sequential proves that the UI responds to new data, as well as computing the final snapshot correctly. Verify the existing ReportPortal routes again after the smoke.
4. Leave enough evidence for an independent reviewer to compare ReportPortal, BFF and the browser without relying on the seeder's expected-values output. Snapshot timestamps describe each collection, and the test dataset marker identifies only the Launches created for this run.

Keep a copyable operator command sequence in the delivered runbook. Use commands of this form, substituting the real chart path, values and namespace determined during implementation:

~~~bash
# Read-only checks and local rendering.
kubectl --kubeconfig "$HOME/.kube/rp2607.config" -n reportportal get ingress,service
helm lint <portfolio-chart> -f <pilot-values.yaml>
helm template rp-portfolio <portfolio-chart> -n <portfolio-namespace> -f <pilot-values.yaml>

# Run only after the deployment is authorized.
helm upgrade --install rp-portfolio <portfolio-chart> \
  --kubeconfig "$HOME/.kube/rp2607.config" \
  --namespace <portfolio-namespace> -f <pilot-values.yaml> --wait --timeout 3m
~~~

| Gate | Minimum evidence |
|---|---|
| A. Regression | Existing prototype tests, typecheck and production build pass. Add focused tests for new behavior only |
| B. ReportPortal adapter | Sanitized real-shape contract tests for absent zero counters, authorization errors, page metadata, qualification, cross-page baseline, ties, running vs completed, 5xx, timeout and incomplete scan |
| C. Authorization | Two simulated viewer contexts prove that a previously served snapshot cannot leak into an unauthorized response. Confirm real non-admin access to the approved project if available. Use a second viewer or non-member project to prove real isolation before broader use. Clearly mark simulated versus live results |
| D. Frontend integration | Browser at /portfolio/ using the BFF, live badge and real metadata, signed-out state, authorized empty state, loaded result, refresh, and outage/historical labeling. Check the project panel, stream detail and one locale switch on live data |
| E. Live result | L1, L2, L3 and L4 verified in ReportPortal. Compare RP GET → BFF JSON → UI for numeric ID, counters, 80.0%, −10 pp and coverage. The native link opens L2 in ReportPortal and shows the same result. Log the timing of the seed and collection |
| F. Helm integration | Helm lint and rendered resources, successful rollout when authorized, readiness checks, the same-origin /portfolio/ and /portfolio/api/* routes, and smoke checks for existing /ui/, /api/ and /automation-videos routing as observed before the deployment |

For the live browser check, record desktop screenshots of the overview, the stream detail, and the selected native Launch with credential-free URLs. Include a sanitized expected versus actual table. Use fixed clocks and HTTP fixtures for deterministic automated tests. Do not infer revocation, isolation, load limits, or cluster failure tolerance from the one-project smoke. Run synthetic two-project failure and revocation tests now, then list real multi-project verification as a separate release gate.

## 8. Deliverables and completion report

1. Working BFF, frontend live adapter, container build and independent Helm chart.
2. Example pilot stream config, safe SDK seeder with dry run and execution modes, and a reproducible runbook from starting locally through verification and rollback.
3. Automated tests, redacted seed report and evidence matrix listing pass/fail/blocked with expected/observed results. Include ReportPortal Launch IDs and exact browser URLs for live checks when available.
4. Screenshot evidence for the actual tested state. Keep mock and live evidence explicitly labelled.
5. A short handoff noting what changed, the one-project pilot outcome, what remains pending, and how the independent reviewer can rerun each required check.

The task is complete when an authorized viewer can open the deployed same-origin Portfolio, verify the newer formal failure and its baseline, and drill into its corresponding ReportPortal Launch. If approvals or credentials block that gate, finish and verify every offline deliverable and state the exact remaining handoff.
