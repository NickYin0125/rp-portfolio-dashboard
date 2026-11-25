# Interaction Review

## Iteration 3 (2026-11-25): department homepage, desktop review

Reviewed in the Claude desktop browser pane at 1440 × 900, with layout probes at 1280 × 800, 1366 × 768, 1600 × 900 and 1920 × 1080, and full-resolution captures in `screenshots/`.

| Check | Observed | Result |
|---|---|---|
| First screen at 1280×800, 1366×768, 1440×900, 1600×900, 1920×1080 | Executive summary (3 columns) plus the first attention item fully above the fold at every size; 4 items visible at 1280 and 1366, 5 at 1600 and up; no horizontal overflow; project table fits | ✅ |
| Pass rate shown with coverage | "97.7% pass rate · Covers 10 of 16 streams (63%) · 3,538 cases" | ✅ |
| Project vs stream counts | Header "8 projects · 4 teams · 16 reporting streams"; summary counts projects (5 / 1 / 2); the view switch shows "Projects (8)" and "Streams (16)" | ✅ |
| Quality vs reporting separation | Attention lines tagged QUALITY or REPORTING; *Weekly performance* (passed, 9 days old) shows as REPORTING and "not counted · overdue" | ✅ |
| Attention → Details | Shows "Ranked by: Critical · current result · most failed cases (61)" and the per-stream reasons | ✅ |
| Attention → project name | Switches to Projects if needed, expands and focuses the row (`?open=member-portal`) | ✅ |
| "Show all 6 projects" | Adds pricing-service as *Reporting gaps* | ✅ |
| Status chip (table only) | `?pstatus=ontrack`: table shows 2 projects; all 6 attention items stay, tagged "not in table"; note "Table filters do not apply here" | ✅ |
| Exclusion button (e.g. 2 overdue) | Switches to Streams with `coverage=overdue`: SDK acceptance and Weekly performance; clears the projects-only status filter | ✅ after fix E3 |
| Team Risk scope | Header, summary (2 of 2 projects, 94.8% over 3 of 4 streams), attention (risk-engine, collateral-service) and table all rescope | ✅ |
| Keyboard | Enter on a project row expands it; Enter or click on a stream sub-row opens the stream page; Escape returns to `#/?team=Risk` | ✅ |
| URL restore | `#/?open=risk-engine,pricing-service` reopens both expanded projects after reload | ✅ |
| Contrast (WCAG AA) | Projects view (details open, 2 projects expanded) and Streams view, light and dark: all pass | ✅ after fix E5 |
| Console | No errors | ✅ |

### Defects found and fixed during this review

| ID | Defect | Fix |
|---|---|---|
| E1 | Project-table header floated mid-table | It was sticky inside a horizontal-scroll wrapper; scrolling now applies only below 1000 px, where stickiness is off |
| E2 | Project cell border misaligned | `display: flex` was on the `<td>`; moved to an inner wrapper |
| E3 | Projects-only status filter stayed hidden in the Streams view | Switching views clears the other view's table-only filters |
| E4 | Management summaries truncated their key clause ("last known result failed") | Issue text wraps |
| E5 | "demo scope" tag at 4.26:1 on hatching | Darker text, now ≥ 4.5:1 |
| E6 | "REPORTING" tag text overflowed; "1 teams"; summary line split mid-phrase at 1280 | Tag width, pluralisation, one line per project group |

Automated: `npm test` gives **35/35** (15 rule parity, 9 coverage/state/evidence, 11 project roll-up). `npm run build` is clean.

---

## Iteration 2 (2026-11-25): requested scenarios

Verified in the Claude desktop browser pane (real clicks and key presses; URL and DOM checked after each step). The WCAG contrast audit uses [`scripts/contrast-audit.js`](../scripts/contrast-audit.js). Screenshots are in `screenshots/`.

| Scenario | Observed result | Result |
|---|---|---|
| **Critical, then Risk** | Table: 1 row (Daily regression SIT), headed "Showing 1 of 4 streams · table filtered to Critical". Triage panel: "Ranked across 4 streams (Team Risk)… **Table filters do not apply here**, so urgent items outside the table stay listed and are marked 'not in table'". It lists *EOD batch SIT* (Attention) and *Weekly performance UAT* (Stale), both tagged NOT IN TABLE. Coverage rescoped to 4 → 4 → 3 → 3 (94.8% of 3 counted). Screenshot 04. | ✅ |
| **Reopen the filtered URL** | Reloading `#/?health=Critical&team=Risk` restored the table (1 row), the Critical chip, Team menu = Risk, the chips "State: Critical" and "Team: Risk", and the scope note | ✅ |
| **CCD regression SIT, show excluded launches** | `?excluded=1`: the newer debug run **#1431 (18:14) is listed "Excluded · run type debug"** and plotted hollow. **#1429 (failed, 17:11) stays "Latest qualified run"**, the state stays Attention, and the primary button reads "Open run #1429 in ReportPortal". Screenshot 05. | ✅ |
| **375 px: filters from the first screen** | "Filters" button at y = 90 px on the first screen. The lead stream and its evidence button (bottom at 695 px) are both inside 812 px. No horizontal scroll (scrollWidth 375). Screenshots 10, 11. | ✅ |
| **375 px: open a stream detail** | Sheet → "Show 3 streams" lands on the list (focus moved to it, below the sticky bar) → card → detail page with "Open run #3097 in ReportPortal" | ✅ |
| **Keyboard (375 px)** | Tab ×5 reaches Filters (after skip link, brand, refresh, theme) → Enter opens the sheet → Tab Tab → Space toggles Critical → "Show 3 streams" → Tab past group and sort to the first card → Enter opens detail → Escape returns to `#/?health=Critical` | ✅ |
| **Light and dark readability** | Automated WCAG audit of all visible text on 6 views (overview, Critical + Risk, 503 detail, CCD with excluded, critical detail, no-result detail) × 2 themes: **12/12 pass AA**, including the outage banner, "Snapshot from…" tags, evidence captions, coverage labels and trend notes. Screenshots 03, 06, 07. | ✅ after fix C1 |
| **30-second task** (first screen, 1440 × 900) | Above the fold: the lead stream and its reason; the evidence button naming run #3097; and the coverage card naming all 6 excluded streams with their reasons and the 10-stream pass rate. Screenshot 01. This is a layout check, **not** a timed user test. | ✅ (layout) |

### Defects found during this iteration and fixed

| ID | Defect | Fix |
|---|---|---|
| C1 | Faint-ink text ("—" placeholders, zero-count defect rows, empty menu options) at 2.68:1 (light) / 3.0:1 (dark) | Lifted to `--ink-3` (≥ 4.5:1) |
| C2 | Layout stayed compact after the viewport widened | `useMediaQuery` re-syncs on subscribe and on resize |
| C3 | "Show N streams" overshot the list by the sheet's height | Scroll after the sheet collapses; scroll margin under the sticky bar |
| C4 | Data-gap rows and the "not in table" tag overflowed the panel | Grid column constrained; tag placed before the truncating phrase |
| C5 | Theme toggle faded button backgrounds while text flipped | Transitions suppressed for one frame on theme switch |
| C6 | "Then" list showed browser numerals and rank badges | List styles reset |
| C7 | Lead card stretched and pushed the evidence and coverage below the fold | Coverage moved under the lead; grid areas keep phone order lead → then → coverage |

Automated: `npm test` gives 24/24 (15 rules-parity + 9 new coverage, state, ranking and evidence-wording tests). `npm run build` is clean.

---

## Iteration 1

Verified on 2026-11-24 in a real browser: the Claude desktop browser pane, driven by real clicks, key presses and DOM events, with URL and DOM state checked after each step. Full-resolution captures came from headless Chrome. Data is the clearly labelled demo dataset; Level 3 was verified against the live rp-2607 instance.

## Results

| # | Interaction | Expected | Observed | Result |
|---|---|---|---|---|
| 1 | Click health chip **Critical** | Matrix narrows to critical streams; URL `?health=Critical`; brief unchanged | 3 rows, 3 project groups; brief still 16-stream scope | ✅ |
| 2 | Click **Attention** segment in health strip | Adds Attention to the filter | `health=Critical,Attention`, 6 rows | ✅ |
| 3 | **Team** menu → Risk | Faceted counts; brief and queue rescope | Options "Clearing 2 / Platform 2 / Risk 2 / Trading 0"; brief "1 critical, 1 attention… 3 of 4"; queue 3 | ✅ |
| 4 | Escape while a filter menu is open | Menu closes | Closed | ✅ |
| 5 | Remove an active-filter chip; **Clear all** | Filters update; reset keeps group and sort | As expected; back to 16 streams | ✅ |
| 6 | `/` shortcut, then type "pricing" | Focuses search; `?q=pricing`; 2 rows | As expected | ✅ |
| 7 | Group **By team** / **Flat**; **Sort: Biggest drop** | Groups by team; flat list ordered by change | Teams Platform, Risk, Clearing, Trading. Flat order −40.0, −9.4, −2.4, −0.7 pp… | ✅ after fix B2 |
| 8 | Collapse a project group | Rows hide; `aria-expanded=false` | 16 → 14 rows | ✅ |
| 9 | Keyboard: focus row + Enter | Opens stream detail | `#/p/collateral-service/eod-batch-sit` | ✅ |
| 10 | Real **Escape** keypress on detail | Back to the same filtered overview | `#/?health=Attention&sort=change` restored | ✅ after fix B3 |
| 11 | Mouse click on row | Opens detail | ✅ | ✅ |
| 12 | Select a run in the execution list | Highlights chart point and row; `?run=` | Point and row selected; tooltip shows run | ✅ |
| 13 | ← key on focused chart | Selects the previous run | `run=1418 → 1412` | ✅ |
| 14 | **Show excluded launches** toggle | Hollow points and excluded rows appear; `?excluded=1` | 2 points, 2 rows ("Excluded · run type debug / adhoc") | ✅ |
| 15 | Stream tabs inside a project | Switch stream; scroll to top | NCD SIT shows running run, BD 23 Nov finished "Today 01:55" (P08) | ✅ |
| 16 | **Retry now** on unavailable source | Button busy; toast; "last attempt just now" | "Retrying…" → toast "pricing-service is still unavailable (HTTP 503). Other projects are unaffected." | ✅ |
| 17 | **Refresh** (top bar) | Snapshot re-collected; running progress advances | Running launch advanced 58 → 70 cases over the session | ✅ |
| 18 | Theme toggle | Dark tokens applied; preference remembered | `data-theme=dark`, background `rgb(15,16,17)` | ✅ |
| 19 | Drill-down: SDK acceptance → **Open latest run in ReportPortal** | Opens real launch #4088 in a new tab (`noopener`) | rp-2607 showed launch `QA133-…`, "Passed 60.00% Total:5", the same 60.0% as the portfolio | ✅ |
| 20 | Stream with no qualified run | Explains why; excluded launches shown by default | "No qualified run yet", 2 adhoc launches listed and plotted | ✅ after fix B1 |
| 21 | Same, excluded toggle **off** | Empty-chart message, no crash | "No qualified runs to plot…" | ✅ after fix B1 |
| 22 | Unknown or unauthorised project URL | Identical "not available" message (no existence oracle) | `Project not available…` | ✅ |
| 23 | Phone 375 px: overview, cards, Filters sheet, "Show all" queue | No horizontal scroll; queue capped at 3 | scrollWidth 375 on every route; matrix starts at 1,299 px (was 2,187) | ✅ after fixes B5, B8 |
| 24 | Widths 768 / 920 / 1024 / 1180 / 1340 / 1366 / 1440 / 1600 | No overflow; columns aligned; Stream column readable | No overflow at any width; Stream column 226 px at 1,366 and 300 px at 1,440; headers aligned with cells | ✅ after fixes B6, B7 |
| 25 | Console | No errors | Clean after fixes | ✅ |

## Defects found by inspecting in the browser, then fixed

| ID | Defect | Root cause | Fix |
|---|---|---|---|
| B1 | Page went blank for a stream with no qualified runs | Chart time domain from an empty list → `RangeError: Invalid time value` | Empty-chart state, excluded launches shown by default when nothing qualifies, and an `ErrorBoundary` around views |
| B2 | "Biggest drop" ranked an *unavailable* stream by its hidden last-good change | Sort used `changePp` regardless of availability | Sorting only uses visible values (`shownRate`, `shownChange`) |
| B3 | Escape threw when the event target wasn't an element | `closest` called on `window` | Guard with `instanceof Element` |
| B4 | Grouped views ignored the chosen sort | Groups were alphabetical for non-priority sorts | Groups follow their best-ranked stream |
| B5 | Phone page was 988 px wide | Visually-hidden link labels (absolutely positioned) escaped a non-positioned scroll container | `position: relative` on scroll containers |
| B6 | Columns misaligned at 1,024 px | Sparkline cells were `display: none` while their `<col>` remained | Collapse to zero width; sparkline only collapses below 1,000 px |
| B7 | Stream column only 158 px at 1,366 px | Rail plus fixed columns too wide | Rail 316 → 288 px; tighter fixed columns |
| B8 | Phone: queue pushed the matrix three screens down | Full queue rendered | Capped at 3 items with "Show all" on compact layouts |
| B9 | Dates in Chinese alongside English copy | Formatters used the OS locale | Fixed `en-GB` (day-month, 24 h) |
| B10 | "18 min" in a reason vs "19 min" in the panel | Reasons computed at collection used relative time | Reasons use absolute times |
| B11 | Loading skeleton kept the desktop layout on phones | Fixed two-column grid | Responsive skeleton |

## Automated checks

* `npm test`: 15/15 parity tests. The TypeScript rules engine matches the Python reference on P01–P12 plus three real-data cases.
* `npm run build`: type-check plus production build. JS 233 KB (72 KB gzip), CSS 47 KB (10 KB gzip).

## Not verified here

* Screen-reader walkthrough (semantics and labels were built in; no NVDA or VoiceOver pass was run).
* Touch gestures on a physical device (layout was verified through emulation only).
* Behaviour with a real BFF, real authorisation and 50+ projects (needs the gated PoC in 08_RECOMMENDATION).
