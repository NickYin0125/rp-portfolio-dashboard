# Self-Critique

## Iteration 3: remaining weaknesses

1. **Attention items are tall** (about 110–130 px each) because the next step wraps to two lines beside multi-line issues. At 1280×800 four items fit above the fold. A denser variant could put the next step under the issues.
2. **The project roll-up is approved (2026-11-25) but untested with users.** Rules P1–P7 now govern the screen. Watch in particular how managers read P1, where an interrupted run is a reporting gap while its health stays Critical.
3. **Suggested next steps are generic.** They come from issue type only and don't know who already acts on a problem. The real product may need owner acknowledgement (a later-phase feature in the brief).
4. **Department and team ownership are demo values.** A real build needs portfolio configuration for both.
5. **Desktop-first.** This iteration was reviewed at desktop sizes only. Phone and tablet layouts were adjusted but not re-verified.
6. **No usability test with department managers yet.**

## Iteration 2: remaining weaknesses

1. **The first screen is dense at 1440 × 900.** All three answers fit, but the coverage card ends about 4 px above the fold. Smaller laptops (1366 × 768) need one scroll to see coverage. Option: collapse the lead's supporting facts to one line below 800 px of height.
2. **The ranking rule is a proposal** (PRODUCT_DECISIONS D4). Without business-criticality weights, a failing member-portal stream can outrank a clearing stream with fewer failures.
3. **The coverage card adds vocabulary** (current, on time, complete, counted). It reconciles the numbers, but needs a usability check with managers.
4. **"Not in table" tags** assume users notice the table filter. A design alternative is to grey those items out rather than tag them.
5. **The 30-second goal is still a layout claim**, not a measured user result.

## Iteration 1

## Weaknesses found and improved before delivery

| Area | First version | Problem | Improvement |
|---|---|---|---|
| Verdict copy | "…2 stale" while the chip said "Stale 1" | Two meanings of "stale" contradicted each other | Freshness uses **Overdue**; health keeps **Stale** |
| Sparklines | Auto-scaled per row | A 98–100% wobble looked like a crisis; rows weren't comparable | One shared 85–100% scale; caret for values below the floor |
| Interrupted runs | Showed "94.9%" | A partial pass rate looks like a score | Shows **Partial** (with a tooltip), "No trend" |
| Toolbar | Group and sort wrapped onto a stray line | Looked accidental | A deliberate view bar with the result count |
| Portfolio change | "−1.7 pp" rendered grey | CSS specificity bug hid the deterioration | Coloured, with an arrow and a like-for-like tooltip |
| Detail chart | Ticks at 96 / 93 / 89%; repeated "22 Nov" labels | Unreadable axis | Round gridlines; ticks on calendar boundaries |
| Why panel | Dead space under the reasons | Wasted prime space | Schedule context: last run, expected cadence, next due / overdue since |
| Unavailable detail | Change column "—" beside notes describing a change | Inconsistent | Shows last-good change inside the desaturated panel |
| Phone layout | Queue above 16 cards; five-row toolbar | Matrix out of reach | Queue capped at 3; search and Filters on one row |
| Reasons vs panels | "18 min" vs "19 min" | Snapshot text drifted from the live clock | Absolute times in reasons |

(The functional defects B1–B11 are listed in [INTERACTION_REVIEW.md](INTERACTION_REVIEW.md).)

## Remaining weaknesses (honest assessment)

1. **Redundancy at desktop width.** Critical and attention items appear in both the action queue and the matrix. This is intentional (the queue answers "what now", the matrix supports comparison), but a senior reviewer may find it repetitive. Option: in the matrix, collapse *healthy* project groups by default and drop the queue's reason line.
2. **Density at scale.** About 16 streams fit in two screens at 1,440 × 900. At 50+ projects the matrix needs:
   - a compact density mode;
   - "collapse healthy groups";
   - list virtualisation;
   - possibly a pinned "my teams" scope.

   None of this has been tested with real volumes.
3. **Tooltips use `title`.** Hover-only explanations (freshness, change confidence, state definitions) aren't available on touch or to most screen readers. They should become accessible popovers or inline disclosure.
4. **Priority tie-breaks.** Within *Critical*, an interrupted run (no pass rate) sorts after low-pass-rate runs. It's defensible, but it should be validated with managers.
5. **The fixed sparkline floor hides detail.** Differences between 99.5% and 100% are nearly invisible by design. Detail pages carry the precise view, but some QA leads will want that resolution in the overview.
6. **Dark-mode contrast** was checked visually, not with a tool; light-mode text tokens were calculated. Run an automated contrast audit (axe) before production.
7. **No usability test yet.** The 30-second goal is a design target, not a measured result. Run 5–6 manager sessions with tasks P01–P12 phrased as questions.
8. **Demo-data caveats.**
   - Most data is generated, and the real-backed SDK stream has synthetic `pf.*` attributes.
   - Real CI streams don't carry this metadata yet (see 05 §1).
   - Drill-downs into demo projects open ReportPortal at a project that doesn't exist on rp-2607. Only the SDK-acceptance links resolve to real launches.
9. **Plugin embedding** would need CSS scoping (class prefixing or CSS modules), because the global tokens and resets would collide with service-ui styles inside Module Federation.
10. **Time-zone wording.** Times show in the viewer's local zone, and business dates are zone-less. A cross-region portfolio may need an explicit zone indicator ("HKT").
