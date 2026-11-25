# Design Rationale — ReportPortal Portfolio Overview

## Iteration 3 (2026-11-25): department-level portfolio perspective

**Audience shift.** The primary user is a **Department Manager** responsible for several projects and teams. They need the condition of the *portfolio* before any single regression stream. The homepage now reads **portfolio-first → risk-driven → actionable**, top to bottom:

1. **Portfolio header.** Department scope (marked *demo scope*), with project, team and stream counts kept apart.
2. **Executive portfolio summary.** One band, three columns, each answering one question. There are no oversized KPI cards; each column is a sentence-led statement with a single figure:
   * **Projects:** "5 of 8 projects need management attention", split into *with quality failures* (3) vs *with critical reporting gaps only* (2), then *reporting gaps only* (1) and *on track* (2), with one block per project. These are project counts, not stream counts.
   * **Quality signal:** "97.7% pass rate · **covers 10 of 16 streams (63%)** · 3,538 cases", then streams failing now vs passing and the like-for-like change. The pass rate never appears without its coverage.
   * **Reporting confidence:** "10/16 streams with current, complete evidence", one block per stream, and buttons naming each gap (2 source unavailable, 1 no qualified run, 2 overdue, 1 incomplete run) that open those streams. The column states plainly that a passing but overdue result is not current evidence.
3. **Management attention.** This replaces *Investigate first* and now ranks **projects**. Each item shows the owning team and status; one line per issue labelled **QUALITY** or **REPORTING** (solid vs dashed tag); a **Next step** in plain language; and the evidence link naming its run. Technical diagnostics (ranking reasons, per-stream reasons) sit behind **Details**. Clicking a project name opens its row in the table.
4. **Portfolio table.** It now defaults to **Projects**, one row per project:
   * project and team, and status;
   * **Quality** (current evidence only) and **Reporting confidence** ("1 of 2 current", per-stream blocks, gap reason);
   * pass rate with its coverage, and change with "n down";
   * stream glyphs.

   Rows expand to their streams with the familiar stream cells; stream rows open the stream page. A **Projects / Streams** switch keeps the full stream matrix for investigation.

**Separating quality from reporting confidence** runs through every layer. Quality figures come only from current, complete evidence. Overdue, incomplete, unavailable and missing evidence are reporting issues, shown with dashed or hatched treatments, never red or green quality colours. A passing but overdue stream reads "Passed · 100.0% · not counted · overdue".

**What was preserved:** typography, palette and the monochrome-chrome / chromatic-meaning rule; the glyph language; hatching for absence; the stream table, stream page and drill-down; approved rules D1–D8.

**New aggregation is governed.** Every project-level number comes from rules P1–P7, approved by the product owner on 2026-11-25 (see [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md)). Until approval they were labelled "Proposed roll-up" on screen; that label has been removed.

---

## Iteration 2 (2026-11-25): from "status board" to "where to look first"

Three problems drove this iteration. Each fix is listed with its reasoning.

**1. One answer to "what do I investigate first?"** The first screen used to spread attention across a sentence, four KPIs, a health bar and a queue, with the 97.7% pass rate as the most prominent number. Now the first screen is a single triage surface:
* **Investigate first.** One lead card with the stream, its reason in one sentence, up to three supporting facts, *Why first* chips (e.g. Critical · current result · most failed cases), and an **Evidence** block that names the exact run it opens ("Open run #3097 in ReportPortal") and when that run finished.
* **Then.** A numbered list (2…n) in the same order, two lines per item. Below it, **Data gaps** (stale, unavailable, no result) are kept apart because they're feed problems, not product failures.
* The KPI row, health bar and right rail were removed. The table now gets the full width.
* The ranking rule is printed above the panel, so the order is never a mystery.

**2. Make the counts reconcile.** "11 on schedule" and "10 streams in the pass rate" looked contradictory because they answer different questions. A **Result coverage** card now walks the counts:

> 16 in scope → 13 have a current result → 11 arrived on time → 10 complete: counted

Each drop is a named, clickable exclusion that filters the table, for example "−1 incomplete run: UI regression UAT". A one-block-per-stream bar makes the arithmetic visible, and the pass rate sits at the end as "97.7% pass rate of the 10 counted streams", with "not a quality score". In the table, every excluded pass rate carries its reason ("not counted · overdue"). Freshness was renamed **On time**, and the legend says it doesn't imply completeness. **Unavailable** (⊘, slashed circle) and **No result** (◌, dashed circle) became separate states with separate wording.

**3. Never describe a historical result as current.** On a source outage, the primary button reads **"Open last known run #7511"**, captioned "captured Today 18:13 before the outage. ReportPortal may hold newer runs". The banner repeats the capture time, and every panel carries a dashed **"Snapshot from 18:13"** tag. Historical panels use dashed borders instead of the old 62% fade, which also fixes the contrast loss the fade caused.

Supporting changes:
* The table-only filters (state, coverage) are explained where they matter: "table filtered to Critical" on the table, and "Table filters do not apply here… marked 'not in table'" on the triage panel.
* Active filter chips name their dimension ("Team: Risk").
* Phones get a **Filters** button in the page header, on the first screen. It opens an inline sheet with "Show N streams", which lands on the list with focus.
* Theme switches no longer animate button backgrounds out of step with their text.

Product rules implemented as defaults are listed for confirmation in [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md).

---

## Iteration 1 baseline

## Visual direction: "quiet instrument"

The interface is built like a precision instrument rather than a dashboard. **The chrome is monochrome**: warm paper background, ink-dark type, and ink-coloured primary buttons, selection and focus rings. **Colour is reserved entirely for meaning.** Healthy streams recede to near-neutral, so the eye lands on the three or four things that need a decision, not on 16 green ticks.

| Principle | How it shows up |
|---|---|
| Healthy recedes, risk advances | Healthy rows carry no accent bar and use grey state text. Critical, Attention and Stale rows get a 3 px left rule and coloured state words. The health strip shows healthy as a pale green segment |
| Missing data is never filled | "No data", "No qualified run", "Source unavailable", the demo badge, and unknown freshness tracks are **hatched**. Hatching is reserved for absence, so it can't be read as a score |
| State is shape + word + colour | ◆ Critical, ▲ Attention, ◷ Stale, ◌ No data, ● Healthy. Each glyph shape is distinct, so state survives greyscale, colour-blindness and dark mode |
| Numbers align | Geist with tabular figures; launch ids and timestamps in Geist Mono; rates right-aligned |
| Sentences before numbers | The first thing on the page is a sentence ("3 streams are critical and 3 need attention…"), not four KPI cards |

Why it suits engineering managers: they arrive with one question ("Is anything on fire, and is it mine?") and very little time. A calm canvas where colour only appears on problems answers that faster than a "rainbow" dashboard, and does better in leadership reviews where screenshots get shared without context. The restraint is also a credibility signal: no decorative gradients, and every chart has a decision attached.

## Information hierarchy

1. **Verdict.** One sentence summarises the scope: critical, attention, on schedule, overdue, no usable data. Four compact figures sit beside it: need attention, on schedule, case-weighted pass rate with like-for-like change, and runs in progress.
2. **Distribution.** A proportional health strip whose legend chips double as the health filter.
3. **Action queue** (right rail, or on top below 1,340 px). Items are grouped as *Act now*, *Review*, *Data gaps* and *In progress*, each with a plain-language reason and age. This is the 30-second answer.
4. **Portfolio matrix.** The comparison tool. Projects group their streams, and the columns are deliberately comparable down the page:
   - **State**
   - **Stream**, with the headline reason
   - **Latest qualified run**: outcome, finish time, business date, launch id, and a running run as a secondary line
   - **Pass rate**
   - **Change** in percentage points (pp)
   - **Last 12 runs**: sparkline on one shared 85–100% scale
   - **Freshness**: a gauge against the stream's own cadence and grace period
   - A drill-down link
5. **Stream detail (Level 2).**
   - The verdict with reasons and schedule context.
   - Latest qualified run ↔ change ↔ previous comparable run.
   - Qualified-run history, with an *excluded launches* toggle that makes the qualification rules visible.
   - Failure triage: ReportPortal defect groups, highlighting what is still "not investigated".
   - The execution list, and how the stream is calculated (provenance).
6. **Native ReportPortal (Level 3).** Every launch id, row and primary button opens the verified 5.15.6 route `#{project}/launches/all/{id}` in a new tab. The portfolio never re-renders scenarios, logs, screenshots or video.

## Principal UX decisions

| Decision | Reason |
|---|---|
| "Latest qualified run" is the headline. A running run shows as a secondary blue line and is never counted | The spec forbids letting debug, ad-hoc or unfinished runs replace the formal result (P01, P02, P11) |
| An interrupted run shows **Partial** instead of a pass rate, and "No trend" | A partial pass rate looks like a score but isn't one |
| Change is in **pp**. `≈` and a dotted underline mark a scope change; "No baseline" is explicit | Relative-percent and silent baseline swaps are the classic way dashboards mislead (P09, P12) |
| Freshness uses each stream's cadence + grace ("Due", "Overdue 9d") | A weekly performance suite isn't "stale" after 24 h |
| "Overdue" (freshness) is distinct from "Stale" (health state) | A critical stream can also be overdue, and the counts must not contradict each other |
| Sparklines share one fixed scale (85–100%) | Comparable down the column. A 0.5 pp wobble looks small everywhere, and the 90% threshold sits at the same height in every row. Values below the floor get a caret |
| Unavailable sources: the overview shows "—". The detail page shows last-good data desaturated under a hatched banner with Retry | Never present stale numbers as current (P05). Sorting also ignores hidden values |
| The brief and queue ignore the health filter. Team, project, environment, stream, freshness and search rescope everything | Clicking "Critical" narrows the matrix without collapsing the summary that offered it |
| All view state lives in the URL hash: filters, grouping, sort, selected run, excluded toggle | Managers share links. Back and Escape return to the exact filtered view |
| Failure triage uses RP launch-level defect groups | "52 of 61 not investigated" is a management signal: are failures being worked? It needs no item-level data |
| No project ranking or quality score | The spec explicitly rejects pass rate as a universal quality measure |

## Data visualisation choices

* **Health strip.** A proportional bar plus chips: one glance shows the shape of the portfolio, and one click filters it.
* **Freshness gauge.** The track spans 0 to 2× cadence, with ticks at the cadence and at the grace limit; the fill is time consumed. It reads as "how late" without a number, and the label still says "Overdue 9d".
* **History chart.** A time axis with ticks on calendar days (or hours for short spans) and gridlines at round values. Failed runs are red, interrupted runs are hollow red, excluded launches are dashed hollow, and a running run sits at the right edge. Hover gives a tooltip; click or the ← / → keys select a run, which syncs with the execution list and the URL.
* **Defect triage bar.** Uses the same semantic palette: amber for not investigated (needs action), red for product bug, slate for automation bug, grey for system issue.

## Typography and colour tokens

* Geist Variable (UI) and Geist Mono Variable (ids, env tags), self-hosted through `@fontsource`.
* Type scale: 11 px uppercase labels · 12.5–13.5 px data · 14 px titles · 24–34 px figures and verdict.
* Light text colours were checked for ≥ 4.5:1 contrast. Dark mode is a full token set: system preference by default, with a remembered toggle.
* Tokens live in [`src/styles/tokens.css`](../src/styles/tokens.css): `--critical`, `--attention`, `--stale`, `--running`, `--healthy`, `--hatch`, and so on.

## Compatibility with a future plugin or standalone frontend

* **React 18.2.0**, the same version service-ui 5.15.6 shares through Module Federation (see 03_OPTION_A).
* The build uses `base: './'`, so it can be served at `/portfolio/` on the RP host (the recommended same-origin Option B) or wrapped as a REMOTE plugin page.
* The UI depends only on the `PortfolioApi` interface ([`src/data/api.ts`](../src/data/api.ts)). The demo implementation runs the rules engine in the browser; a production implementation would call the BFF.
* The rules engine ([`src/domain/rules.ts`](../src/domain/rules.ts)) is a port of `tools/latest_rules.py` and passes the same 15 acceptance fixtures (`npm test`).
* Deep links are generated by a version-aware builder ([`src/data/rpLinks.ts`](../src/data/rpLinks.ts)). The 6.x organisation route is a marked placeholder.
