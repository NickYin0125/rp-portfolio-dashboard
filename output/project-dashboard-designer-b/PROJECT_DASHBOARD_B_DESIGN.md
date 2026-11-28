# Project Quality Intelligence Workspace — Independent Design Concept (Designer B)

> **Deliverable Scope:** Independent clean-room product design and self-contained interactive prototype ([`project-dashboard-designer-b.html`](project-dashboard-designer-b.html)) for ReportPortal's single-project engineering analytics workspace. All telemetry shown in the prototype is a deterministic simulated dataset (`clearing`, 222 items across 15 launches) and does not represent live production data or production ReportPortal integration.

---

## 1. Product Concept & Engineering Productivity Value

Engineering users do not open a project analytics workspace to admire KPI cards; they open it to answer four sequential investigative questions under time pressure:

1. **Is our latest evidence trustworthy, and what moved?** (*Coverage & change before statistics*)
2. **Where did the regression concentrate across project dimensions?** (*Metadata-driven semantic drill-down*)
3. **Which exact failures are new, reintroduced, persistent, or unbaselined—and what is their history?** (*Investigation before visualization*)
4. **What specifically differed between Baseline and Candidate, including broken test identities or aborted runs?** (*Changes-first diff & diagnostic isolation*)

**Design thesis:** Treat the single-project workspace as a **Coordinated Investigation Workbench** rather than a static reporting dashboard. Every view shares one persistent analytical context, enforces a hard visual and mathematical firewall between **qualified quality evidence** and **diagnostic/excluded activity**, and treats native ReportPortal as the authoritative system of record for logs, attachments, and defect triage.

**Why this improves engineering productivity:**
- **Eliminates context re-entry:** Filtering to a component (e.g., `Settlement Engine`), brushing a time window, or anchoring a historical run persists seamlessly across `Overview`, `Failures`, `Compare`, and `Stability & Timing`.
- **Cuts triage latency from launches to cases:** Instead of clicking through multiple launches in native ReportPortal to reconstruct whether a failure is new or old, engineers read deterministic lifecycle classifications (`New`, `Reintroduced`, `Persistent (N×)`, `Recovered`, `Unbaselined`) alongside inline 10-run outcome strips and error signatures in one scan.
- **Prevents false quality alarms from execution noise:** Interrupted runs, ad-hoc developer runs, and missed cadence windows remain immediately inspectable on the **Diagnostic Track** without distorting official pass rates or silently replacing baselines.
- **Surfaces hidden instability:** Separating final-attempt pass rate from retry-dependent passes (`FIX Gateway` at 100% pass rate with 3 retry-dependent passes) reveals risk that headline percentages hide.

---

## 2. Recommended Information Architecture

One coherent application serves **Developers**, **Automation Testers**, and **Technical Test Managers** through four task-oriented analytical modes unified under a persistent **Context Ribbon** and a non-blocking **Evidence & Diagnostic Inspector Drawer**:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Topbar: Portfolio / clearing │ [Overview] [Failures] [Compare] [Stability]  │
├──────────────────────────────────────────────────────────────────────────────┤
│ Persistent Context Ribbon:                                                   │
│  Saved Scope ▾ | Env ▾ | Run Type ▾ | Scope ▾ | Window ▾ | Group By ▾ | / | ⚙│
│  [Preserved Context Chips: component, brushed runs, historical anchor, etc.] │
├──────────────────────────────────────────────────────────────────────────────┤
│ Active Mode Canvas + Slide-Over Inspector Drawer (Case Evidence / Diagnostic)│
└──────────────────────────────────────────────────────────────────────────────┘
```

| Surface | Primary Analytical Responsibility | Primary Users Served |
|---|---|---|
| **Overview** | Evidence coverage & 3 independent signals (`Test Quality`, `Execution Reliability`, `Reporting Confidence`); **Dual-Track Execution & Quality Timeline**; **Metadata-Grouped Quality Matrix**; **What Changed** investigation feed. | All three roles (shared entry point) |
| **Failures** | Datadog/Sentry-style **Faceted Filter Rail** (lifecycle, native defect type, project metadata, execution signals), coordinated breakdown bars, and high-density case table with inline **10-run outcome history strips**. Works seamlessly even when no comparable baseline exists (`Unbaselined`). | Developers, Automation Testers |
| **Compare** | GitHub-Diff-inspired **Baseline vs. Candidate** workspace with deterministic **Comparison Eligibility Banner** (`Eligible`, `Low-confidence`, `Ineligible`), clickable reconciliation buckets (`Regressed`, `Recovered`, `Persistent`, `Unmatched/Ambiguous`, `Added`, `Absent`, `Skipped Δ`), and side-by-side dual native ReportPortal links. | Developers, Technical Test Managers |
| **Stability & Timing** | Cross-run outcome variability (capability-gated to ≥5 comparable runs), retry-dependent pass ledger, execution/reporting diagnostic event log, launch duration trend vs. median, and slow/duration-regressed tests. | Automation Testers, Technical Test Managers |
| **Evidence & Diagnostic Drawer** | Slide-over details-on-demand for either (a) a **Test Case** (lifecycle rationale, attributes, dual-side baseline/candidate links, interactive cohort history grid, log excerpt) or (b) a **Diagnostic Event** (rose-hatched exclusion header for interrupted/ad-hoc runs or amber reporting gaps, partial counts with pass rate withheld, direct RP launch links). | All three roles |

---

## 3. Primary Analytical Interactions

1. **Coordinated Multiple Views & Cross-Filtering:** Clicking a row in Overview's grouped matrix (e.g., `Settlement Engine`) or clicking a bar/defect chip in `Failures` pins that attribute in the shared Context Ribbon, immediately updating linked panels and carrying across mode switches.
2. **Timeline Brushing & Anchor Selection (Dual-Track):**
   - Clicking any qualified run node on the upper track re-anchors the snapshot (`A`) and auto-recomputes its like-for-like baseline (`B`).
   - Horizontal drag-brushing across the upper plot restricts the historical cohort window and reflects as a removable context chip.
   - Shift-clicking a run jumps directly into `Compare` against the active anchor.
   - Clicking any marker on the lower **Diagnostic Track** (`Interrupted #4822`, `Ad-hoc #4825`, `Gap · 21 Nov`) opens its Diagnostic Inspector without altering official metrics.
3. **Semantic Drill-Down & Context-Preserving Navigation:** Transitions such as *Overview → Component row → Explore Failures* or *Reporting Confidence → Review 3 identity notices → Compare (Unmatched/Ambiguous)* preserve scope, metadata filters, and run anchors.
4. **Guided Customization (Intent, Not Canvas):** The `View ⚙` popover lets users adjust display density (`Compact`/`Comfortable`), visible secondary columns (`Layer`, `Priority`, `Duration`, `Retries`, `External Issue`), and inline signal hints, alongside Saved Scope Presets (`SIT · Full Regression`, `SIT · Smoke`, `UAT · Full`, `SIT · Grouped by Team`)—while locking qualification rules, metric denominators, and authorization boundaries.
5. **Capability-Aware Degraded States:**
   - **No comparable baseline** (`SIT · smoke`): Trend line suppresses fake interpolation, KPI states `No comparable baseline`, and `Failures` remains fully actionable with `Unbaselined` tags.
   - **Scope expansion > ±10%** (`UAT · regression`): Aggregate deltas render with `≈` low-confidence indicator and explicit explanation.
   - **Insufficient history (< 5 runs)** (`UAT` / `smoke`): Cross-run flakiness scoring displays an honest guard card while keeping single-run retry flags visible.
   - **Partial metadata coverage** (`Group by: team`, 74.3% populated): Surfaces an explicit `Unattributed` row with hatched indicator and coverage banner rather than silently dropping 57 unattributed items.

---

## 4. Major Design Decisions & Alternatives Considered

| Decision | Chosen Approach | Alternative Considered & Why Rejected |
|---|---|---|
| **Separating formal vs. diagnostic runs** | **Dual-Track Timeline** with a dashed visual firewall: qualified runs on the upper curve (with line breaks across reporting gaps); interrupted, ad-hoc, and gap markers on a time-aligned lower diagnostic track with leader ticks. | *Overlaying interrupted runs on the pass-rate curve* (misleads users into reading partial 68/222 runs as quality drops) or *hiding excluded runs in a separate Settings/Admin tab* (breaks temporal correlation during incident triage). |
| **Role unification** | **Single 4-mode workbench** unified by shared context and progressive disclosure (`Overview → Failures / Compare / Stability`). | *Three role-specific dashboards (Dev / QA / Manager)* — fragments shared mental models, duplicates maintenance, and breaks handoffs during incident review. |
| **Unmatched & ambiguous test identities** | Surfaced as first-class reconciliation buckets in `Compare`, lifecycle pills in `Failures`, and Reporting Confidence counters on `Overview`. | *Silently dropping unmatched hashes or picking the last duplicate item* — masks broken parameterization or test renames and makes diff totals fail to reconcile. |
| **Customization model** | **Guided view preferences & saved scopes** (dimensions, density, columns, secondary badges) with locked contract formulas. | *Freeform drag-and-drop widget canvas* — invites inconsistent metric definitions, visual clutter, and executive/engineering misalignment. |
| **Navigation density** | Compact 46px breadcrumb/mode header + single-row sticky Context Ribbon (even at `1224×800`), reserving 85%+ of viewport height for analytical canvas. | *Porting Portfolio's executive masthead and spacious 1280px narrative layout* — wastes vertical space needed for timelines, facets, and multi-column engineering tables. |

---

## 5. Native ReportPortal Reuse Boundaries

| Responsibility | Project Quality Intelligence Workspace (Read-Only Layer) | Native ReportPortal (System of Record) |
|---|---|---|
| **Data ownership** | Consumes launches, test items, native `uniqueId`/`testCaseHash`, attributes, retries, defect types, external issues, durations. | Owns test execution ingestion, item storage, identity generation, retries, attachments, and permissions. |
| **Analytical synthesis** | Cohort qualification, like-for-like eligibility, lifecycle classification (`New`/`Reintroduced`/`Persistent`/`Recovered`), cross-run diff, metadata grouping, variability & duration trends. | Single-launch views, raw log streams, screenshots/video attachments, launch history tables. |
| **Write / Triage operations** | **None.** Surfaces read-only native defect tags, Jira references, and brief log excerpts with direct deep links (`Open Test Item ↗`, `Open Launch ↗`, dual Baseline/Candidate links). | Editing defect classifications (`TI → PB/AB/SI`), posting triage comments, linking/creating external Jira issues, rerunning/deleting launches, managing user RBAC. |

---

## 6. Visual Direction

The workspace directly extends the approved Portfolio reference (`output/portfolio-direction-d.html`) into a tighter, higher-density analytical register:
- **Shared Foundation:** Embedded **Geist** typography with strict `font-variant-numeric: tabular-nums`, warm archival paper canvas (`#f7f7f4`), crisp white analytical frames (`#ffffff`), deep maritime ink (`#172638`), slate analytical accents (`#315477` / `#ecf1f6`), restrained semantic crimson (`#943f39`) and amber (`#755117`), and verbatim semantic hatching marks (solid slate for counted, rose diagonal hatch for interrupted, gray hatch for excluded/unattributed, sand amber for gaps, hollow outline for absent).
- **Engineering Refinements:** Introduced muted mineral pine (`#26634d`) for recoveries, quiet plum (`#5b4675`) for reintroduced/ambiguous identity states, monospace technical identifiers (`#4821`, test paths, `key:value` attributes, durations), fluid container scaling up to `1760px`, and zero decorative gradients, card-grid bloat, or opaque composite health gauges.

---

## 7. MVP Priorities

- **P0 (MVP Core — Release 1):**
  - Persistent Context Ribbon (env, run type, declared scope, window, attribute grouping, search, saved scopes).
  - Evidence Coverage & 3 Independent Signals strip (strict Portfolio contract parity: D1–D8, P1a).
  - Dual-Track Execution & Quality Timeline (qualified curve with gap breaks + diagnostic track for interrupted/ad-hoc runs).
  - Metadata-Grouped Quality Matrix + `What Changed` feed + Slide-Over Evidence & Diagnostic Drawer with native RP deep links.
  - Faceted `Failures` Explorer with deterministic lifecycle labels (including unbaselined support) and 10-run history strips.
  - `Compare` workspace with eligibility guardrails, native identity reconciliation (including unmatched/ambiguous), and dual native RP links.
- **P1 (Post-MVP Expansion — Release 2):**
  - Full `Stability & Timing` analytics (flakiness flip-rate thresholds, retry dependency trend over time, p50/p90 duration distributions).
  - Server-persisted user/team saved scopes and shareable deep-link URLs.
  - Parameterized test diff expansion when native ReportPortal provides distinguishable parameter keys.

---

## 8. Data Feasibility Assumptions

Because this is a design exploration without exhaustive API/SDK auditing, the following native ReportPortal data dependencies are tracked as explicit feasibility assumptions for backend architecture review:

1. **Launch & item metadata normalization:** Assumes CI pipelines populate launch qualification attributes (`pf.env`, `pf.run_type`, `pf.scope`, optional `pf.business_date` / build) and project-defined test item attributes (`component`, `layer`, `service`, `priority`, `team`). Where absent, the UI degrades explicitly (e.g., `Unattributed` bucket).
2. **Item-level history & batch retrieval:** Computing 10-run case history strips, cross-run lifecycle (`Reintroduced` vs. `New`), and Baseline-vs-Candidate reconciliation assumes a backend/BFF aggregation or indexed read-through cache over ReportPortal `/item` endpoints to avoid N+1 browser fetches on 200+ case launches.
3. **Native test identity stability:** Case-level comparison relies strictly on ReportPortal's native `uniqueId` / `testCaseHash`. The workspace never synthesizes test IDs; hash drift or parameterized collisions are surfaced honestly as `Unmatched` or `Ambiguous`.
4. **Retry & duration fidelity:** Assumes `hasRetries` / retry attempt records and item `startTime`/`endTime` are queryable from native ReportPortal item payloads without altering final-attempt launch statistics.
5. **Log excerpt preview:** Assumes short failure message/last-error preview is retrievable via native log API or item `description`/issue summary; if unavailable due to payload size or permissions, the drawer cleanly degrades to direct `Open Test Item in ReportPortal ↗` links.
6. **Viewer-scoped RBAC:** Assumes the serving BFF enforces viewer-specific ReportPortal project authorization identically to Portfolio Dashboard (no cross-project leakage).

---

## 9. Self-Review Verification & Known Limitations

**Verified in real headless Google Chrome (v158) across all required viewports and journeys:**
- **Viewports verified:** `1864 × 1080`, `1384 × 900`, and `1224 × 800` across `Overview`, `Failures`, `Compare`, and `Stability & Timing` — **zero horizontal page overflow** (`scrollWidth === innerWidth` on every viewport/mode), zero console errors, zero uncaught exceptions, single-row Context Ribbon down to `1224px`, zero diagnostic pill collisions, and full 9-column table visibility in `Failures` without clipping at `1384px`.
- **Journeys verified end-to-end:**
  - *Journey A:* Detected `#4821` regression (`90.5%`, `−4.9 pp`), identified `Settlement Engine` (`79.5%`, `−15.9 pp`, `+6 new`), cross-filtered `What Changed`, and inspected `settlement.dvp.batch_cutoff_netting_timeout` with native RP deep link.
  - *Journey B:* Explored all 17 current failures via facets, history strips, and defect breakdown; verified unbaselined failure investigation under `SIT · Smoke (No Baseline)` (`#4830`, 3 unbaselined failures).
  - *Journey C:* Compared `#4820 → #4821` (`Eligible`, 23 changed cases, 3 `Unmatched / Ambiguous` identity notices with dual RP links), verified `Ineligible` guardrail against Interrupted `#4822` (aggregate delta withheld), and verified `Low-confidence` guardrail on UAT `#4790 → #4795` (`+32.1%` volume shift).
  - *Journey D:* Opened Interrupted `#4822` (`68 of ~222 ran`) from both the Coverage pill and Diagnostic Track; verified partial pass rate withheld and official KPIs untouched.
  - *Journey E:* Verified filter persistence (`component: Settlement Engine`), timeline run clicking (`#4815`), horizontal drag-brushing (`#4814–#4818`), and View Settings (`Comfortable` density) across mode navigation.

**Explicit remaining limitations (prototype scope):**
- Uses a deterministic simulated client-side dataset (`clearing`, 222 items / 15 launches); external ReportPortal links target the local discovery host (`http://rp-2607.localhost:18080/ui/`) and are illustrative.
- `Stability & Timing` provides genuine computed flip-rates, retry reliance, duration trends, and capability guards, but omits deeper statistical visualizations (e.g., full duration histograms/violin distributions and multi-week retry trend lines) reserved for P1.
- Saved scopes switch built-in presets rather than persisting custom user presets to a backend store.
- Keyboard drag-brushing alternative is handled via the `Window` selector (`14d` / `7d` / `5r`) rather than custom keyboard range handles on the SVG plot.
