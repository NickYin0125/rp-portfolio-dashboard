# Project Dashboard — Engineering Quality Intelligence

## Product decision

Project Dashboard traces changes to affected tests and exact evidence within the active ReportPortal project. Portfolio supports cross-project decisions. ReportPortal owns launches, test items, logs, attachments, and defect operations. Inherit the active project and enforce viewer permissions on every read and evidence destination.

| User | Job to be done |
|---|---|
| Developer | Trace a meaningful change to affected components and tests. Determine what began failing, persisted, or recovered, then inspect the exact result. |
| Automation tester | Distinguish observed test failures from interrupted executions and retry-dependent results. Inspect native classifications and attempt history to guide investigation. |
| Technical test manager | Determine where quality deteriorated, whether the evidence is sufficient, and which comparisons and affected tests can support follow-up. |

One set of workspaces serves all three roles. Keep Test Quality, Execution Reliability, and Reporting Confidence distinct. Show coverage before rates and explain the rule behind each governed conclusion. Team attributes group evidence. Rankings and composite health scores are outside scope.

## Workspaces

Retain five workspaces. The first three form the shortest path from a change to proof. Stability studies variability across repeated attempts and runs. Efficiency studies elapsed time and bottlenecks. Each needs a different evidence grain and both follow the initial release.

| Workspace | Intent, entry, and exit | Information and interaction | Scope |
|---|---|---|---|
| **Overview** | On entry, identify changes worth investigating. Open scoped Failures or Compare, or open the native launch. | Start with snapshot time, coverage and exclusions, then changes across three signals. Link grouped changes to their component or layer rows. | **MVP.** Current snapshot and investigation entry. |
| **Failures** | Enter from a change, execution exception, or tab. Identify affected tests and inspect history. Send a selection to Compare or open the native test item. | Group distribution, lifecycle, native classifications, affected tests, and outcomes. Chart selection narrows the list. Row selection highlights its group and opens detail. | **MVP.** Lifecycle, case detail, and diagnostic executions. Richer retry history follows feasibility. |
| **Compare** | Enter from a component, test, or tab. Establish what changed and whether the comparison is eligible. Open either native run or case, or send a case to Failures. | Baseline, candidate, eligibility, identity reconciliation, and paired results. Filter transitions and inspect added, absent, skipped, unmatched, and ambiguous cases. | **MVP.** Two-run comparison and evidence for both sides. |
| **Stability** | Enter from changing outcomes or repeated interruptions. Take a transition to Compare or open the native test or attempt. | Link a trend and case matrix. Show observation count, window, first and final attempts, and interruptions. Distinguish outcome variability from retry recovery. | **Later.** Requires reliable history IDs and attempt relationships. |
| **Efficiency** | Enter from a duration change or tab to find what slowed. Open the implicated native launch or item. | Compare duration distributions using comparable execution cohorts. Link outliers to records and show elapsed time and sample size. | **Later.** Requires verified timing and parallelism semantics. |

## Context and filter propagation

| Context | Applies to |
|---|---|
| **Project** | Inherited from ReportPortal. Bounds every region and native destination. The standalone prototype uses the fictional Clearing Risk Gateway project and marks evidence destinations as mock. |
| **Environment, run type, scope attributes** | Bound applicable streams, historical cohorts, and the Compare run picker. Display the active scope in one shared bar. Changing scope revalidates every selection. |
| **Time range** | Bounds historical charts, lifecycle observations, and candidate/baseline availability. Current quality stays anchored to the labeled snapshot time. |
| **Group by** | Shared presentation dimension over the same evidence. MVP offers Component and Layer from configured metadata, with `Unclassified` for missing values. |
| **Evidence lens** | Qualified drives governed analysis. Diagnostic exposes ad hoc, overdue, interrupted, partial, and attempt evidence in labeled views. The official snapshot remains governed under either lens. |
| **Local focus** | Group, lifecycle, selected chart point, and test affect the linked region of the current workspace. Navigation carries focus only through a labeled drill-down and shows it as a removable chip. |
| **Run pair** | Baseline and candidate belong to Compare. Display both IDs, dates, environments, types, and declared scopes. A scope or lens change that invalidates either selection clears the pair with an explanation. |

Keep a persistent scope bar and lens switch, with local filters beside their chart and table. Tabs remember valid local selections. Back restores the originating view and focus. **Clear selection** removes local focus. **Reset scope** restores shared defaults. Show incompatible or empty evidence with a deliberate option to widen scope. Make chart selections keyboard-operable and pair color with text and shape.

### Evidence rules

- **Current quality** follows Portfolio’s governed inclusion rules at the snapshot time. Display counted and applicable streams and the case denominator with each rate. Expose first-failing exclusion reasons. Overdue results are dated historical evidence, interrupted results are partial evidence, and unavailable sources show an unavailable state. Historical snapshots include their capture time. [Portfolio data contract](../../05_DATA_CONTRACT_AND_LATEST_RULES.md)
- **Historical cohorts** apply the schedule and governance in effect when the run occurred. Missing historical policy means qualification is unavailable and the run remains diagnostic. Projects lacking governance metadata retain native diagnostics and evidence links with an unavailable official snapshot.
- **Failure lifecycle** uses comparable observations on a native historical identity. New is a comparable pass followed by a failure. Persistent is consecutive failures. Recovered requires an observed pass after failure. Reintroduced requires a failure after recovery. Missing history and ambiguous identities stay unknown. Skip and absence remain distinct outcomes.
- **Comparison has two checks.** Governed aggregate change requires qualified complete runs in the same environment, run type, and declared scope, within the configured case-count tolerance. Independently, match test items using verified native identity and distinguish exact matches from candidate-only, baseline-only, missing identities, and ambiguous duplicates. Show the match denominator beside transitions. Equal totals establish test volume only. Label candidate-only and baseline-only as observed in this pair, with suite membership changes left unconfirmed. Diagnostic pairs can expose supported case evidence while governed delta remains unavailable.

## Native capability mapping

| ReportPortal capability | Project Dashboard decision |
|---|---|
| Overall statistics, pass rates, Component Health Check, launch and failure trends | **Integrate** native launch statistics and available metadata into a scoped evidence summary and linked change views. **Add** explicit coverage and comparability. Exclude the duplicate widget gallery. |
| Launch comparison, test history, and test search | **Add** governed aggregate eligibility, native identity reconciliation, and linked transition evidence. **Reuse** native detailed history, search, and records through drill-down. |
| Most failed cases, investigated percentage, classifications, and external defects | **Integrate** observed lifecycle and native classification as filters. Keep failed-case counts, Product Bug classifications, and external issue references distinct. **Reuse** native classification, issue edits, logs, and attachments. Correlations remain leads for investigation. |
| Flaky tests, launch duration, and slowest cases | **Integrate later** using verified attempt relationships, test identity, and timing. **Reuse** native views for exact attempts and durations. |

Use launches, test items, native history IDs, parameters, attributes, retry relationships, classifications, and external references through authorized reads. Consume explicit upstream grouping. Leave identity generation, framework parsing, retries, and pipeline management to upstream systems. In the 5.15.6 plugin iframe, evidence opens in a permitted new tab. [Handoff and host constraints](../../ux-review-handoff/DESIGN_CONTEXT.md)

## Journeys to review

| Journey | Review path |
|---|---|
| **A · Developer** | Overview quality change → affected component → Failures filtered to new failures → selected test in Compare → exact native evidence for either result. |
| **B · Automation tester** | Overview execution exception → explicit Diagnostic lens → inspect incomplete run and observed classification or attempt history → native run or test item. |
| **C · Technical test manager** | Overview component change → Compare baseline and candidate → review scope eligibility and identity coverage independently → filter transitions to affected tests. |
| **D · Preserve context** | Choose environment and time range → select a chart element → drill into Failures → inspect a test → return to the original scope and selection. |
| **E · Protect decision integrity** | Open stale, unavailable, or interrupted evidence from Overview → inspect exclusion reason and dated or partial context → verify that the current KPI used only qualified evidence. |

## MVP, preferences, and open decisions

**MVP priorities.** Validate inherited scope, qualified snapshot and diagnostic boundaries, coordinated group and case exploration, compare eligibility, and native evidence destinations. In the prototype’s default SIT Regression End of day comparison, runs #8303 and #8307 each report 19 test items and reconcile 15 unique native identities. This makes the difference between scope eligibility and identity coverage visible. Direction D’s Geist typography, neutral paper, deep ink, and slate-blue selection carry through to aligned analytical tables and progressive disclosure. [Approved Portfolio visual reference](../portfolio-direction-d.html)

**Guided customization.** Prototype scope, time window, and grouping. Consider per-project default workspace and scope, saved analytical views, optional evidence columns, density, and secondary insights after the core model is validated. Saved views store analysis choices and are revalidated against current permissions and metadata. Governed formulas, qualification, core evidence columns, and the workspace layout stay product-defined.

**Before implementation.** Earlier discovery confirms native launch statistics and attributes on the pilot. Verify deploy-version access to test-item history IDs, parameterization and duplicate handling, retry chains, item-level permissions and links, and retrieval completeness before promising case reconciliation. Decide where to retain historical policy and cadence, which dimension keys and multi-value rules projects can configure, and which lookback window supports each lifecycle/variability label. Establish timing and cohort guardrails before Stability or Efficiency launch. [Existing API observations](../../02_API_DISCOVERY.md)
