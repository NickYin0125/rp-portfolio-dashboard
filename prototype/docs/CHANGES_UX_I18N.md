# Behavioural-change record: UX refinement and internationalisation

Iteration 4 (2026-11-25). This is an incremental refinement of the approved department homepage, not a redesign: the layout, colours, glyphs and component set are the same. Decisions are recorded in [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md) (P1a, P3a, P7a).

## What did not change

- Stream health (Critical, Attention, Stale, Unavailable, No result, Healthy), freshness and thresholds. The rules engine is still at 15/15 parity with `tools/latest_rules.py`.
- Result coverage (D2), the pass-rate denominator (D8), like-for-like change (D5), investigation order (D4), table-only filters (D6) and outage drill-down (D7).
- Project status and order (P2, P6). URLs, filter values and status values (`attention`, `gaps`, `ontrack`) are unchanged.
- Demo data. The 8-project portfolio produces the same counts as before: 5 / 1 / 2 projects, 10 of 16 streams counted.

## What changed

| Area | Before | Now | Ref |
|---|---|---|---|
| Signals | One issue per stream: *quality* or *reporting*. Interrupted runs counted as reporting; a setup failure counted as quality. | Three signals that never merge: **test quality** (failed cases in a current, complete run), **execution reliability** (interrupted or stopped, setup/teardown/hook failure, no cases) and **reporting confidence** (D2 buckets). One stream can carry several. | UX-02, P1a |
| Executive summary | Three columns: projects, quality, reporting. | Four columns: **Projects · Test quality · Execution reliability · Reporting confidence**. | UX-02 |
| Project counts | "need attention" split into "with quality failures" and "with critical reporting gaps only". | **Management action** + **Reporting follow-up · lower priority** + **On track** = all projects. Below it: how many action projects carry each signal (may overlap). | UX-01, P3a |
| Quality wording | "*n* streams failing now · *m* passing". | "*n* streams with failed test cases", "*m* streams with all cases passed", with the basis **latest qualified completed runs**. Note: failed cases are test results, not confirmed product defects, and runs in progress are not counted. | UX-03 |
| Coverage | "Covers 10 of 16 streams (63%) · 3,538 cases". | "**Counted: 10 of 16 applicable streams · 3,538 test cases**". Project rows show "*c* of *t* streams · *n* cases" under every pass rate. | UX-05 |
| Management attention | One list. Each item: issues, then "Next step" plus links. | Two groups: **Management action** and **Reporting follow-up** (lower priority). Every item has labelled fields: **Responsible team**, **Primary issue**, **Recommended action**, **Evidence** (run link, stream detail and caption). Secondary issues are tagged *Test quality*, *Execution* or *Reporting*. | UX-04, P7a |
| Attention list at scale | First 5 items and "Show all". | The first 8 action items and the first 3 follow-up items, each with its own "Show all *n*". Ranks continue across both groups. | UX-06 |
| Project table | Quality column (passing/failing/none). | **Test quality** (failed cases · *n* streams / all cases passed / no current result) and a separate **Execution** column (interrupted / setup failure / no cases / no problems). Adds a **sort** menu: priority, name, lowest pass rate, biggest drop, lowest reporting confidence (URL `psort`). | UX-02, UX-06 |
| Reporting units strip | One block per stream; overflowed the page at 91 streams. | Above 48 streams it becomes a dense stacked bar. Every stream still has a block. | UX-06 (found in testing) |
| Stream table, latest-run line | Truncated with an ellipsis. | Wraps between time · business date · launch id, so a longer translation never hides the launch id. | UX-07 (found in testing) |
| Language | English only. | **English (default), Simplified Chinese and Traditional Chinese (Hong Kong terms)**. A selector in the header shows each language in its own name. Switching happens at runtime with no reload. The choice is stored in `localStorage["portfolio.locale"]`. The browser language is used only as the first preference; anything else falls back to English. | UX-07 |
| Dates and numbers | Fixed `en-GB` formatting. | Formatted for the active language (en-GB, zh-CN, zh-HK): relative times, today/yesterday, weekday dates, business dates, percentages, thousands separators, plurals and percentage points. | UX-07 |
| Scale test data | None. | `?portfolio=20` and `?portfolio=50` add deterministic projects named `scale-NN-…` and labelled as synthetic scale tests. The default stays at 8 projects. | UX-06 |

## Not translated, by design

Project keys, stream names, environments, team names, launch ids and numbers, `pf.*` attribute keys and values, run types, stream descriptions, the provenance source label, ReportPortal links and the ReportPortal product name. These are source or business data and stay exactly as ReportPortal and the stream configuration provide them.

## Scalability measurements (UX-06)

Measured in the built-in browser at 1440 px, development build, with the pane in the background, so these are upper bounds. Each figure is the time to the last DOM mutation.

| Portfolio | DOM nodes (default / all expanded / stream view) | Attention items shown | Sort | Status filter | Search | Expand all | Stream view | Language switch |
|---|---|---|---|---|---|---|---|---|
| 8 projects, 16 streams | 837 / 1,609 / 1,521 | 6 | 17 ms | 13 ms | 9 ms | 26 ms | 24 ms | 20 ms |
| 20 projects, 38 streams | 1,546 / 3,401 / 3,133 | 11 of 15 | 26 ms | 17 ms | 15 ms | 34 ms | 39 ms | 20 ms |
| 50 projects, 91 streams | 2,809 / 7,285 / 6,555 | 11 of 36 | 29 ms | 29 ms | 35 ms | 76 ms | 78 ms | 26 ms |

Every interaction stays under 80 ms at 50 projects, so pagination and virtualisation are not justified and were not added. No horizontal page scroll appears at 1280, 1440 or 1920 px in any language.

## Automated tests

`npm test`: 65 tests pass.

- `rules.test.ts` (15): latest-qualified parity fixtures. Unchanged.
- `portfolio.test.ts` (9): coverage, display states, triage order, evidence. Same expected values; messages are now rendered through the locale layer.
- `projects.test.ts` (25): signal classification (failed, interrupted, stale, unavailable, no result, a 100% case pass rate with a failed launch, runs in progress), summary and table consistency, status partition, action ids and wording (no invented owners or deadlines), P6 order, and the 20/50-project portfolios.
- `i18n.test.ts` (16): key parity across the three locales, ICU syntax and placeholder parity, regional vocabulary checks, English fallback for missing keys, browser-language mapping (including HK, TW, MO and Hant), detection precedence, persistence (including when storage is blocked), per-locale numbers, rates, relative times, today/yesterday, durations, percentage points and business dates, plurals, and domain results that do not depend on the active language.

Browser checks are not automated, because there is no browser test runner in the project. They were run by hand in the built-in browser:

- Overflow probes in all three languages at 1280, 1440 and 1920 px, on the project table, stream table, expanded rows and three detail pages.
- Language persists across a full reload and in-app navigation, and `<html lang>` follows the choice.
- Tab order reaches the selector after the brand, with a visible focus ring and an accessible name in the active language.
- WCAG contrast audit: 0 failures in light and dark themes.
