# Project Quality Intelligence — Final Consolidation Change Record

> **Consolidated Candidate:** [`project-dashboard-final.html`](project-dashboard-final.html) (preserved original baseline: [`project-dashboard-designer-b.html`](project-dashboard-designer-b.html), design rationale: [`PROJECT_DASHBOARD_B_DESIGN.md`](PROJECT_DASHBOARD_B_DESIGN.md)).
> **Strategy:** Designer B as primary baseline, with mandatory Decision Integrity corrections (`DI-01`–`DI-07`), selective analytical inheritance from Designer A V2 (`B1`, `B2`), and targeted visual/responsive refinements.

---

## 1. Preserved Designer B Design Decisions

All foundational Designer B structures and interactions remain intact:
- **Four-mode analytical workbench:** `Overview`, `Failures`, `Compare`, and `Stability & Timing` within the same compact, engineering-oriented shell.
- **Persistent Context Ribbon:** Single-row scope bar (`Saved Scope`, `Env`, `Run Type`, `Declared Scope`, `Window`, `Group By`, `/` search, `View ⚙`) with guided customization (density, optional columns, inline signal badges — locked contract rules).
- **Dual-Track Execution & Quality Timeline:** Upper qualified pass-rate curve with explicit breaks across reporting gaps and horizontal drag-brushing; lower dashed-firewall **Diagnostic Track** with leader ticks.
- **Core investigation surfaces:** Composite Component Table (default `Summary` view), `What Changed` feed, Datadog/Sentry-style Faceted `Failures` Explorer, Changes-first `Compare` diff table, and slide-over Evidence & Diagnostic Inspector drawer.
- **Visual identity:** Portfolio Direction D palette (`#f7f7f4` paper, `#172638` ink, `#315477` slate, restrained crimson/amber/pine, verbatim exclusion hatching patterns, embedded Geist + tabular numerals).

---

## 2. Selectively Inherited Designer A V2 Capabilities

### B1 — Historical Component Health Matrix (`Summary | History` switch on Overview)
- Added a compact **`Summary | History`** toggle to the existing Component Table header without adding a new page section.
- **`Summary`** preserves Designer B's composite breakdown (outcome mix, pass rate, like-for-like delta, lifecycle & retry-dependent passes, defect breakdown, sparklines).
- **`History`** introduces a **visual-first component-by-execution heatmap** over a bounded cohort (capped at 12 runs, respecting `EV-05`/`EV-18` multi-launch query budgets):
  - Encodes **observed failure share** with a calm 5-step slate-to-crimson intensity ramp (explicitly labeled as observed share, not an official risk threshold) and compact failed-count cues instead of dense percentage walls; optional **`Show values`** checkbox reveals pass `%` on demand.
  - Differentiates non-qualified observations cleanly: sand-dashed `GAP` cells (`21 Nov`) and rose-hatched `Part.` cells (`#4822` Interrupted, separated by a dashed column rule).
  - Clicking any qualified cell anchors that run and cross-filters the component (`What Changed` updates immediately, while the Current Qualified Snapshot remains fixed); selection outlines (`inset white + outer ink ring`) preserve underlying cell colors.

### B2 — Result Transition Matrix (Integrated in Compare)
- Integrated a compact two-column strip directly above the Changes-first Diff Table:
  - **Left (`Result transitions`):** Interactive `3×3` matrix (`Baseline: Passed / Failed / Skipped` × `Candidate: Passed / Failed / Skipped`) counting **uniquely matched `testCaseId` pairs only** (`217` matched in `#4820 → #4821`). Clicking any cell filters the Diff Table immediately with an explicit `Clear matrix filter` action.
  - **Right (`Outside matched matrix`):** Clickable reconciliation exception rows kept strictly outside the `3×3` matrix (`Candidate-only`, `Baseline-only` or `Not observed in incomplete execution`, `Missing native identity`, `Ambiguous native identity groups`).
- **Aggregate Comparison Eligibility** and **Comparison Confidence (Native `testCaseId`)** now render as two side-by-side independent assessments above the matrix.

---

## 3. Decision Integrity Corrections (`DI-01`–`DI-07`)

| ID | Issue Corrected in Final Consolidation |
|---|---|
| **DI-01** | **Current vs. Historical Anchor separation:** Top snapshot strip is now permanently pinned to the latest qualified execution (`currentRun`, `#4821`). Clicking a historical run on the timeline or a heatmap cell (`#4815`) marks `[A]` (amber) alongside `[C]` (current `#4821`) and displays a compact single-line **Historical Anchor** bar above the Component Matrix without overwriting current quality metrics. |
| **DI-02** | **Governed Evidence Coverage semantics:** Governed expected windows derive from explicit scope governance (`SIT · regression · full`: `11 of 12` daily windows in `14d`, `6 of 7` in `7d`, `5 runs` in run-count `5r` slice); unscheduled scopes (`SIT · smoke`, `UAT · regression`) honestly display **`Cadence not configured`**. The coverage bar includes only governed windows; `1 Missed governed window (21 Nov)` sits directly under it, while `Diagnostic runs (outside denominator)` (`#4822`, `#4825`) are isolated beneath a dashed rule and strictly bounded to the active window's date span (so `Last 5 runs` excludes `21 Nov`). |
| **DI-03** | **Reporting vs. Comparison vs. Metadata Confidence:** `Reporting Confidence` now reports only timeliness, completeness, and schedule adherence (`On time · Complete · 11/12 scheduled windows`). `Metadata cov.` (`100% component · 74.3% team`) is labeled separately, and native identity reconciliation (`217 unique matches`, `1 ambiguous group`, `2 missing ID`) lives exclusively under `Comparison Confidence` in `Compare`. |
| **DI-04** | **Native `testCaseId` reconciliation & ambiguity preservation:** Replaced cross-run `uniqueId` joins (which `EV-13` proved embed `launch.name`) with exact unique native **`testCaseId`** matching; items without `testCaseId` (`T-135`, `T-222`) surface as `Missing native identity` (with `codeRef` / 32-bit `testCaseHash` disclosed as non-unique reference only). Duplicate `testCaseId` groups (`T-142`: `[USD/EUR] PASSED` and `[GBP/JPY] FAILED`) preserve **all records** in both the Diff Table and Inspector while withholding matched result and duration deltas (`Withheld`). |
| **DI-05** | **Failure lifecycle semantics:** Replaced generic `New failure` with exact observed-window semantics: `Passed → Failed` (disclosing observed window streak rather than claiming first-ever), `Reintroduced`, `Persistent (N×)`, `Recovered`, **`Candidate-only`** (`T-221` — explicitly marked *not a confirmed regression*), and **`Unknown history`** (no-baseline `SIT · smoke`, missing `testCaseId`, or ambiguous ID). |
| **DI-06** | **Explicit filter ownership & propagation:** Partitioned filters into **Global Scope**, **Shared Metadata** (`component`, `service`, `layer`, `priority`, `team`, `search` — shown as `Applied here:` across all workspaces), **Historical Focus** (`anchorId`, `brushRange`), and **Workspace-Local** (`Failures`: `lifecycle`, `defect`, `signals`; `Compare`: matrix cell / exception filter). Inactive Failures-local filters never appear as active chips outside `Failures` (disclosed only as a dashed `Saved in Failures (inactive here)` jump-back chip). Compare's cross-scope quick pair (`Switch to UAT (#4790→#4795)`) explicitly communicates and synchronizes global scope. |
| **DI-07** | **Incomplete & low-confidence comparison isolation:** Interrupted candidate `#4822` withholds official quality deltas and classifies all `151` unexecuted baseline cases as **`Not observed in incomplete execution`** (never `Absent`). Low-confidence comparisons (`UAT #4790 → #4795`, `+32.1%` volume shift) also **withhold official like-for-like `pp` deltas** across Overview and Compare while keeping individual observed pass rates and matched case diffs inspectable. |

---

## 4. Material Visual & Interaction Refinements (Workstream C)

- **Failure Explorer readability:** Added human-readable scenario titles (`displayName`) as primary row text with the technical path and `testCaseId` as quiet monospace metadata beneath (`Scenario & failure signature`), preserving full 9-column visibility (`1116/1116px`) at `1384px`.
- **Scenario History Strip:** Enlarged slightly to aligned `9×14px` cells with an inline status legend (`Pass · Retry · Fail · Skip · Absent`), distinct amber retry-pass notch, and **click-to-inspect individual run evidence** on every observed cell.
- **Narrow viewport layout (`968px` fix):** Removed forced `nowrap` on the Context Ribbon below `1120px`, converted the Overview signal strip below `1120px` into full-width Coverage over a balanced 3-column signal row (eliminating orphan half-rows), and stacked Compare's dual assessments and Transition Matrix cleanly with contained table scrolling — achieving **zero page-level horizontal overflow** at `1384px`, `1224px`, and `968px`.

---

## 5. Focused Acceptance Verification Results

Executed in headless Google Chrome `158.0.8127.89` against [`project-dashboard-final.html`](project-dashboard-final.html) (`0` console errors, `0` uncaught exceptions):

| ID | Result | Verified Outcome |
|---|---|---|
| **AC-01** | **PASS** | Selecting `#4815` on timeline sets historical anchor banner (`#4815 · 97.7%`) while Current Qualified Snapshot stays fixed on `Latest #4821 (90.1%)`. |
| **AC-02** | **PASS** | `14d` shows `11 of 12` governed windows (`12`-segment bar + `1` missed window) with diagnostic runs isolated outside denominator; `Last 5 runs` (`5r`) excludes out-of-window `21 Nov` gap; `SIT · smoke` and `UAT` display `Cadence not configured`. |
| **AC-03** | **PASS** | `Reporting Confidence` displays `On time · Complete` (`11/12` windows), `Metadata cov.` (`100% component · 74.3% team`) is separate, and `Comparison Confidence` (`217 unique matches`) lives distinctly in `Compare`. |
| **AC-04** | **PASS** | `Summary | History` switch toggles cleanly (`7` component rows × `13` bounded columns = `91` cells, optional `Show values`) while preserving shared context. |
| **AC-05** | **PASS** | Clicking heatmap cell `Settlement Engine × #4815` selects the cell (preserving semantic fill), anchors `#4815`, filters `Settlement Engine` in `What Changed`, and leaves Current `#4821` intact. |
| **AC-06** | **PASS** | Clicking `Passed → Failed (11)` in Compare's `3×3` Transition Matrix filters the Diff Table to exactly `11` uniquely matched rows with explicit reset chip. |
| **AC-07** | **PASS** | `Ambiguous` exception (`T-142`) preserves both `USD/EUR (PASSED)` and `GBP/JPY (FAILED)` records with `Dur Δ: Withheld`; `Candidate-only failure` (`T-221`) stays outside the `3×3` matrix and is never labeled `Passed → Failed`. |
| **AC-08** | **PASS** | Switching to `SIT · Smoke (No Baseline)` keeps all `3` current failures in `#4830` fully filterable and inspectable under `Unknown history`. |
| **AC-09** | **PASS** | Interrupted `#4820 → #4822` withholds official quality delta and labels `151` cases `Not observed in incomplete execution`; UAT `#4790 → #4795` synchronizes scope to `UAT` and withholds official delta. |
| **AC-10** | **PASS** | Setting `defect: PB` (local) + `component: Settlement Engine` (shared) in `Failures` and navigating to `Overview` shows only `component: Settlement Engine` under `Applied here:` and discloses `Saved in Failures (inactive here): defect=PB`; returning to `Failures` restores exact `3` rows. |
| **AC-11** | **PASS** | Faceted Explorer (`18` failures, display names, clickable strips), Inspector drawer, timeline brushing/clicking, and `View ⚙` preferences all verified functional. |
| **AC-12** | **PASS** | Zero page-level overflow across all 4 modes at `1384×900` (`1384/1384`), `1224×800` (`1224/1224`), and `968×820` (`968/968`). |

---

## 6. Remaining Data Feasibility Assumptions & Limitations

Grounded in `DATA_CAPABILITY_MATRIX.md` and `TECHNICAL_DISCOVERY_EVIDENCE.md`:
1. **Bounded progressive loading for `History` heatmap (`EV-05`, `EV-18`):** Live ReportPortal `5.15.6` has no stateless multi-launch component aggregation (`componentHealthCheck*` returns `HTTP 400` on `/widget/preview`, and `/item/statistics?providerType=filter` has a `27×` inflation bug). Production implementation must load `History` on demand (lazy when toggled from `Summary`) with a strict cohort cap (`≤10–12` launches, disclosing truncation) and short viewer-scoped TTL caching over completed launches.
2. **Unverified live item-level metadata (`EV-19`):** Live `clearing`/`risk`/`trading` records currently have `0` item attributes, `0` retries (`hasRetries=true`), `0` `parameters[]`, and `0` linked BTS tickets. Production must discover available attribute keys dynamically per launch and gracefully hide/collapse unpopulated dimensions rather than assuming `component` or `team` exist.
3. **Exact `testCaseId` availability (`EV-13`, `EV-14`):** Reliable cross-run matching assumes reporters supply stable unique `testCaseId` values (encoding parameters for data-driven rows). Projects relying on legacy line-numbered `codeRef` or 32-bit `testCaseHash` must surface explicit identity-confidence caveats.
4. **Server-side sorting limitations (`EV-06`):** Because RP `5.15.6` returns `HTTP 500` on `/item?page.sort=duration` and `issueType`, BFF-side sorting over bounded launch leaf items is required.
5. **Prototype scope boundaries:** All telemetry is deterministic simulated data; native ReportPortal links are illustrative (`http://rp-2607.localhost:18080/ui/`); `Stability & Timing` remains intentionally bounded to its existing scope.
