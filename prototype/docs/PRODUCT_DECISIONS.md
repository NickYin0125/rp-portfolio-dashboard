# Product Decisions (iteration 2)

> **Status: confirmed as implemented by the product owner, 2026-11-25.** All eight decisions below (D1–D8) stand as written. The "Open question" column records what was considered; each is resolved in favour of the implemented rule. Any change from here on is a new decision and should be logged.

These rules involve **KPI inclusion or status definitions**. Code locations are given so each can be changed in one place.

| ID | Decision (as implemented) | Why | Open question | Where |
|---|---|---|---|---|
| **D1** | **"Unknown" is shown as two states:** **Unavailable** (ReportPortal not answering; figures are a historical snapshot) and **No result** (no qualified run exists). The calculation keeps the spec's single `Unknown` health state. | The two need different actions: wait or escalate the outage, vs. fix the CI feed or stream config | Should the spec itself adopt six states? | `domain/portfolio.ts` `displayState` |
| **D2** | **Pass-rate inclusion:** a stream is *counted* only if all four hold: (1) the source answers, (2) a qualified run exists, (3) it arrived within cadence + grace, and (4) it is complete (passed or failed, ≥ 1 case). Exclusions are taken in that order, so each stream has exactly one reason. | Makes 16 → 13 → 11 → 10 reconcile and keeps partial or old numbers out of a "current" KPI | (a) Should an **overdue but complete** result still count, flagged? (b) Should runs **due (inside grace)** count? Currently yes. (c) Should an **interrupted** run's executed cases count? Currently no. | `coverageOf` |
| **D3** | **"On time"** (freshness) means only that the latest qualified run arrived within its cadence + grace. It says nothing about completeness, so an interrupted run can be On time and still not counted. Renamed from "On schedule". | Keeps three separate questions separate: arrived, complete, counted | Is "On time" the right term for managers? | `FRESH_LABEL`, `FRESHNESS_LABEL` |
| **D4** | **Investigation order:** Critical > Attention > Stale > Unavailable > No result > Healthy; within a state, a current result before an overdue one, then more failed cases, then a larger drop, then name. The same order drives the lead card, the numbered list and "Sort: Investigation order". | Deterministic and explainable (each lead shows "Why first" chips) | (a) Should data gaps outrank Attention? (b) Should an **interrupted** Critical run outrank one with known failures? (c) Do streams need a **business-criticality weight**, e.g. clearing above member portal? | `triageCompare`, `whyFirst` |
| **D5** | **Like-for-like change** (−1.7 pp) uses only counted streams whose previous comparable run has the same scope: 9 of the 10 counted streams here. | Avoids mixing a scope change into the trend | Show it at all at portfolio level, or only per stream? | `summarize` |
| **D6** | **Two filter scopes.** Team, project, environment, stream, freshness and search set the *scope* for everything. State and coverage filters narrow **only the table**; the triage panel and coverage strip ignore them and mark hidden items "not in table". | A manager narrowing the table must not hide an urgent item from the "where to look" answer | Should the state filter also narrow the triage list? | `OverviewView.tsx` (`scope` vs `visible`) |
| **D7** | **During an outage** the drill-down opens the **last known run** (named, e.g. "Open last known run #7511") with its capture time. The overview shows "—" instead of last-good numbers; the detail page shows them under dashed "Snapshot from 18:13" labels. | Users must know what they will open and how old it is | Should the drill-down be withheld until the source recovers? | `evidenceFor`, `HistoricalTag` |
| **D8** | **Pass rate** stays *passed ÷ all executed cases, skipped included*, matching the native ReportPortal UI (verified on launch #4088). | Same number before and after drill-down | Should skipped cases be excluded from the denominator? | `rules.ts` `passRate` |

Unchanged from iteration 1, with no new decision: Critical below 90%; Attention on any failure or a drop of 2 pp or more; cadence and grace per stream.

---

# Iteration 3: project roll-up rules (P1–P7)

> **Status: approved as implemented by the product owner, 2026-11-25.** P2 and P4–P6 stand as written below. P1, P3 and P7 are superseded by P1a, P3a and P7a (iteration 4, also approved 2026-11-25). The questions column records what was considered at approval; each is resolved in favour of the implemented rule. Any change from here on is a new decision and should be logged.

The department-level homepage needs project aggregation, which no approved rule defines yet. The rules below define it. They are built only from approved stream outputs: Latest Qualified Execution, stream health and display states (D1, D4), result coverage (D2), pass-rate denominator (D8). They don't change any stream rule, threshold or KPI contract. Code: `src/domain/projects.ts`, tests: `src/domain/projects.test.ts`.

| ID | Rule (as implemented) | Why | Question considered at approval |
|---|---|---|---|
| **P1** | **Issue type.** Each non-healthy stream has exactly one issue. It is a **quality** issue if the stream is *counted* (D2) and Critical/Attention. Otherwise it is a **reporting** issue: overdue, incomplete, unavailable or no result. The last known result is shown as context only. An interrupted run is therefore a *reporting* issue, while its approved health stays Critical. | Separates regression failures from missing or old evidence, as requested | Agree that an interrupted run is a reporting gap rather than a quality failure? |
| **P2** | **Project status.** *Needs attention* if any stream is Critical or Attention (approved health); else *Reporting gaps* if any stream lacks current evidence; else *On track*. | Reuses approved stream health without new thresholds | Should a project with only a source outage (pricing-service) also count as *Needs attention*? |
| **P3** | **Project counts** are reported separately from stream counts. The summary splits "need attention" into *with quality failures* vs *with critical reporting gaps only*. | Department managers think in projects; streams stay one level down | — |
| **P4** | **Project quality and pass rate** use only the project's counted streams, always shown with coverage ("1 of 2 streams"). With no counted stream, quality is "No current evidence" and the pass rate is "—". | Extends D2 to projects; no pass rate without its coverage | — |
| **P5** | **Project change** is the like-for-like change (D5) over the project's counted streams with same-scope baselines, plus a count of streams that went down. | Shows deterioration without mixing scopes | Is a project-level pp change meaningful to managers, or should only "n streams down" show? |
| **P6** | **Project order** is status (Needs attention > Reporting gaps > On track), then the approved order (D4) of each project's most urgent stream, then number of issues, then name. | No new ranking logic; inherits D4 | Do projects need a business-criticality weight? |
| **P7** | **Suggested next step** is a deterministic phrase from the most urgent issue: triage *n* uninvestigated failures, fix a setup failure, review product bugs, ask why a stream hasn't reported, re-run an interrupted run, escalate ReportPortal availability, schedule formal runs. "(+n more)" marks further issues. These are suggestions, not workflow. | Makes the attention list actionable without exposing diagnostics | Is suggesting actions acceptable, and is the wording right for your organisation? |

**New data the backend would need** (demo values in the prototype, marked "demo scope"):
- the **department / portfolio name** and its project list (portfolio configuration);
- **team ownership** per project (today taken from the stream configuration's `team`).

Neither comes from ReportPortal.

# Iteration 4: signal refinement (P1a) and wording refinements (P3a, P7a)

> **Status: approved as implemented by the product owner, 2026-11-25.** Requested in the UX refinement task (UX-02, UX-01, UX-04). These replace P1 and refine the presentation of P3 and P7. **No stream health, freshness, threshold, coverage (D2) or ordering (D4, P6) rule changed**: the tests that pin approved stream behaviour (`rules.test.ts`, `portfolio.test.ts`) keep the same expected values; only their message rendering was adapted to the locale layer. Code: `src/domain/projects.ts`, tests: `src/domain/projects.test.ts`.

| ID | Rule (as implemented) | Replaces | Why |
|---|---|---|---|
| **P1a** | **Three separate signals.** Every stream is read through three signals that may overlap but are never merged. **Test quality**: failed test cases in a *counted* (current, complete) run. A failed case is a test result, not a confirmed product defect. **Execution reliability**: the latest qualified run was interrupted, stopped or cancelled; it failed with no failed case (setup, teardown or hook failure); or it reported no cases. **Reporting confidence**: the D2 bucket (unavailable, no qualified run, overdue, incomplete). An interrupted run therefore shows as *execution* and *reporting incomplete*, never as quality. A failed launch with a 100% case pass rate shows *all cases passed* under quality and *setup failure* under execution. | P1 (one issue per stream, quality or reporting) | UX-02: P1 merged execution problems into "reporting" and labelled setup failures as quality. |
| **P3a** | **Project counts.** Management action (= P2 *Needs attention*) + Reporting follow-up, lower priority (= P2 *Reporting gaps*) + On track = all projects. Under management action the summary shows how many projects carry each signal ("may overlap"). | P3's "quality failures / critical reporting gaps only" split | UX-01: one partition that adds up, using the same classification as the table and the attention list. |
| **P7a** | **Recommended action** (was "Suggested next step"). Same deterministic phrases from the primary issue (the most urgent stream's first issue), always naming the responsible team. No owners, deadlines, acknowledgements or ticket states are invented. The "(+n more)" suffix moved to the issue list ("+n more issues in project detail"). | P7 wording and placement | UX-04: responsible team · primary issue · recommended action · evidence and drill-down. |

**Status labels** changed wording only. The semantic values are unchanged (`attention`, `gaps`, `ontrack` in code and URLs): *Needs attention* → **Management action**; *Reporting gaps* → **Reporting follow-up**.
