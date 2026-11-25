# Portfolio Overview — Frontend Prototype

Interactive prototype of the ReportPortal Portfolio Overview (Level 1 overview, Level 2 stream detail, Level 3 drill-down into ReportPortal). It implements the semantics in [`../05_DATA_CONTRACT_AND_LATEST_RULES.md`](../05_DATA_CONTRACT_AND_LATEST_RULES.md) and the same-origin Option B direction in [`../08_RECOMMENDATION.md`](../08_RECOMMENDATION.md).

> **Demo data.** Launches are generated in the browser in the exact field shape observed on rp-2607 (service-api 5.15.6). The stream *SDK acceptance* reuses three real rp-2607 launch ids (4088, 3937, 3478), so its drill-down opens real ReportPortal launches. Nothing is written to ReportPortal.

## Run

```bash
npm install
```

```bash
npm run dev
```

Open http://127.0.0.1:5199/. The other scripts are `npm test` (rules, roll-up and localisation tests), `npm run build` (type-check and production build into `dist/`), and `scripts/capture.sh` (headless-Chrome screenshots; `CAPTURE_LANG=zh-CN` or `zh-HK` picks the language, `CAPTURE_QUERY='?portfolio=50'` the portfolio size).

**Languages.** English (default), 简体中文 and 繁體中文 (Hong Kong terms), switchable from the globe menu in the header without a reload. The choice is remembered in `localStorage["portfolio.locale"]`; the browser language is used only the first time.

**Scale tests.** http://127.0.0.1:5199/?portfolio=20 and `?portfolio=50` add synthetic, clearly labelled `scale-NN-…` projects. Without the parameter the demo has its usual 8 projects.

## Structure

```
src/
  domain/   types.ts (snapshot contract) · rules.ts (latest-qualified rules, port of tools/latest_rules.py)
            rules.test.ts (15 parity fixtures) · portfolio.ts (summary, filters, sorting)
            projects.ts (project roll-up and the three signals, P1a–P7) · messages.ts (language-independent messages)
  i18n/     intl.ts (locales, detection, persistence) · provider.tsx · t.ts · format.ts (locale-aware formatting)
            locales/en.json · zh-CN.json · zh-TW.json · i18n.test.ts
  data/     api.ts (PortfolioApi + DemoPortfolioApi) · demoDataset.ts · rpLinks.ts (version-aware deep links)
  state/    route.ts (hash routing, URL-synced filters, theme, media queries)
  components/ primitives.tsx (glyphs, delta, sparkline, freshness, menus) · overview.tsx (top bar, language menu, stream matrix)
            portfolio.tsx (executive summary, management attention decision rows, project table) · ProjectPanel.tsx (contextual side/modal panel)
            triage.tsx · ErrorBoundary.tsx
  views/    OverviewView.tsx (Level 1) · StreamView.tsx (Level 2)
  styles/   tokens.css · base.css · overview.css · detail.css
docs/       DESIGN_RATIONALE.md · INTERACTION_REVIEW.md · SELF_CRITIQUE.md · PRODUCT_DECISIONS.md
            CHANGES_UX_I18N.md (iteration 4 change record) · LOCALIZATION_REVIEW.md · screenshots/
```

To connect a real backend, implement `PortfolioApi.getPortfolio()` against the same-origin BFF (`/portfolio/api/overview`). It should return `PortfolioSnapshot` rows that are already filtered by the viewer's ReportPortal project assignments.

## Iteration 5: Executive Information Density — Before / After Review

Reference before: Iteration 4 (`docs/screenshots/i18n/overview-1440-*.png`). Final after: `docs/screenshots/density/`.

- **Executive summary (`226 px` tall):** Tightened each of the four signal columns (**Project health**, **Test quality**, **Execution reliability**, **Reporting confidence**) to a metric → interpretation → context layout, moving detailed breakdowns and caveats behind an on-demand **Show breakdown** toggle. Every aggregate pass rate continues to display its evidence coverage (`Counted: 10 of 16 applicable streams · 3,538 test cases`). Summary categories act as URL-synced cross-filters (`pstatus`, `sig`, `coverage`) with explicit pressed state.
- **Management attention:** Replaced multi-line cards (~110–130 px each, ~2.5 items above a 900 px fold in Iteration 4) with structured decision rows (`Project · team`, `Primary risk`, `Impact`, `Recommended action`, `+N more` with signal dots, evidence link). At 1440×900, 5–6 priority rows fit above the fold (all 6 rows of the 8-project demo fit above a 1080 px fold at 1920px; 8 rows fit at 1920px for 20/50-project portfolios).
- **Contextual `ProjectPanel` (`?panel=<project>`):** Selecting a project from Management Attention or the project table opens full issue breakdowns across the three non-merged signals, affected streams with latest/previous runs, and ReportPortal evidence links. At desktop widths where space allows (`≥ 1400 px`, verified at 1440px and 1920px), the panel pushes the portfolio left (`cx-push`) so both stay visible side-by-side without overlapping the summary or attention list; below `1100 px` it switches to a modal sheet with a Tab/Shift+Tab focus trap.
- **Gaps fixed during browser verification:**
  1. Removed unintended `:focus-visible` box-shadow rings on programmatic focus targets (`#cx-title` heading and `#portfolio` section).
  2. Replaced raw numeric pass rate (`94.9%`) on interrupted runs inside `ProjectPanel` (`member-portal`) with **Partial** (and tooltip) to match `RateValue` and approved D2/P1a rules.
  3. Added dashed historical snapshot styling, dashed evidence caption box, and `Snapshot from HH:MM` pills to outage stream cards inside `ProjectPanel` (`pricing-service`), matching `StreamView`.
  4. Enabled side-by-side `cx-push` layout from `1400 px` (previously `1800 px`) with a 2×2 summary reflow and scrollable project table (`min-width: 1240 px`) so the portfolio stays readable beside the panel at 1440px with zero horizontal page overflow.
  5. Localized the `ProjectPanel` responsible-team colon (`cx.teamLabel`) to eliminate mixed ASCII `:` in Chinese, fixed `.cx-issues .tag` left alignment, widened English `.cx-run` labels so `"Previous comparable run"` stays single-line, widened `.pc-quality` (`15%`) to remove a single-character `流` wrap in `zh-CN`, and preserved `panel`/`psort`/`open` when clearing filters.

### Browser Scenarios Tested (Headless Chrome, Demo Data)

| Scenario | Verified |
|---|---|
| **Desktop density & scale** | 1440×900 and 1920×1080 across 8, `?portfolio=20` (38 streams), and `?portfolio=50` (91 streams): `0 px` horizontal overflow, `226 px` summary height, 5–8 attention rows above fold, 0 console/page errors |
| **Contextual `ProjectPanel` & keyboard** | Opened via `Enter` from Management Attention (`#mrow-risk-engine`) and Project Table (`#project-pricing-service`), verified side-by-side layout with `0 px` overlap at 1440px and 1920px, verified `Escape` closes panel and restores focus to the triggering control; verified 1024×768 modal mode (`aria-modal="true"`, backdrop, `Tab`/`Shift+Tab` focus trap, `Escape` focus restore) |
| **Summary cross-filters, reload & clear** | Clicked *need management action* (`pstatus=attention`), *3 streams with failed test cases* (`sig=failed-cases&view=streams`), *2 had execution problems*, *6 streams not counted*, and *2 source unavailable*: verified `aria-pressed="true"`, filter chips, exact row counts, `NOT IN TABLE` tags in Management Attention (D6), full URL reload persistence, and `Clear all` reset (while preserving an open panel) |
| **Locales (`en-GB`, `zh-CN`, `zh-HK`)** | Verified `<html lang>`, `localStorage["portfolio.locale"]`, zero overflow, no raw message ids, no mixed-language UI chrome or punctuation, consistent dates/numbers/percentage points across overview, breakdown, and `ProjectPanel` |
| **Signals & historical outages** | Verified `risk-engine` (failed test cases + overdue stream), `member-portal` (`Interrupted` → **Partial**, no numeric score, plus `No result` excluded stream), `collateral-service` (setup failure with 100% case pass rate), and `pricing-service` (HTTP 503 outage with dashed historical snapshot cards and `Snapshot from HH:MM` labels) |
| **WCAG AA contrast (`scripts/contrast-audit.js`)** | Light and dark themes with breakdown and `ProjectPanel` open: 0 failures on readable text (only the decorative `aria-hidden` `/` separator in the top bar is below 4.5:1) |

### ReportPortal Links: Real vs Simulated

- **Verified against real `rp-2607` launches:** Only project `superadmin_personal` (`SDK acceptance LOCAL`) links to real ReportPortal launches on `http://rp-2607.localhost:18080/ui/` — specifically launch ids `#4088`, `#3937`, and `#3478` (verified live in Discovery EV24; `pf.*` attributes are injected in demo data).
- **Simulated demo links:** All other projects (`risk-engine`, `member-portal`, `posttrade-clearing`, `collateral-service`, `pricing-service`, `market-data`, `settlement-gateway`, and synthetic `scale-NN-*` projects) generate structurally valid 5.15.6 deep links (`http://rp-2607.localhost:18080/ui/#<project>/launches/all/<id>`), but those projects and launch ids do not exist on `rp-2607`.

### Remaining Gaps & Flagged Approved-Rule Questions

- **Live BFF & CI metadata:** No backend BFF exists yet; real CI jobs must adopt `pf.*` attributes before live RP launches qualify (see `../08_RECOMMENDATION.md`).
- **Accessibility & device checks:** Hover-only `title` tooltips (partial run rate, freshness details, state descriptions) should become accessible popovers/disclosures; no screen-reader (VoiceOver/NVDA) or physical touch-device walkthrough has been run; native `<select>` keyboard handling on macOS and automated browser regression tests are not yet in place.
- **Native-speaker Chinese review:** `zh-CN` and `zh-HK` copy has not yet been reviewed by native Mainland/Hong Kong QA or finance readers or reconciled with a localized ReportPortal UI.
- **Flagged for product owner (approved rules preserved untouched):**
  - *Stale + last-known-failed placement (P2 / P1a):* `superadmin_personal` is 22 days overdue with last-known failure (`2 of 5 failed`), so approved health rules classify it as Critical → **Management action** even though its sole P1a issue tag is **Reporting** (`Results overdue`).
  - *Outage project placement (P2):* `pricing-service` (HTTP 503 on all streams) sits under **Reporting follow-up** rather than **Management action** under approved P2.

## Screenshots (iteration 5: executive information density, `docs/screenshots/density/`)

| File | Shows |
|---|---|
| `home-1440-en-GB.png` / `home-1920-en-GB.png` | Default 8-project overview at 1440×900 and 1920×1080 |
| `home-1440-20-en-GB.png` / `home-1440-50-en-GB.png` | Synthetic 20- and 50-project scale portfolios at 1440×900 |
| `home-1440-zh-CN.png` / `home-1440-zh-HK.png` | Simplified Chinese and Hong Kong Traditional Chinese overview at 1440×900 |
| `home-1440-dark.png` | Dark theme overview at 1440×900 |
| `panel-risk-1440-en-GB.png` / `panel-risk-1920-en-GB.png` | Side-by-side contextual `ProjectPanel` for `risk-engine` at 1440×900 and 1920×1080 |
| `panel-member-1440-en-GB.png` | `ProjectPanel` for `member-portal` showing **Partial** interrupted run and `No result` stream |
| `panel-outage-1440-en-GB.png` / `panel-outage-1440-zh-HK.png` | `ProjectPanel` for `pricing-service` HTTP 503 outage historical snapshot (English and HK Traditional Chinese) |
| `crossfilter-failed-1440-en-GB.png` | Summary cross-filter active (`sig=failed-cases&view=streams`) with `NOT IN TABLE` markers in Management Attention |
| `wip-*.png` | Preliminary pre-verification captures from initial Iteration 5 draft (superseded by the files above) |

## Screenshots (iteration 4: signals and languages, `docs/screenshots/i18n/`)

| File | Shows |
|---|---|
| `overview-1440-{en-GB,zh-CN,zh-HK}.png` | Homepage in each language: four-signal summary, structured management attention, project table |
| `detail-risk-engine-1440-{en-GB,zh-CN,zh-HK}.png` | Stream detail in each language |
| `detail-outage-pricing-1440-zh-HK.png` | Source outage, Traditional Chinese |
| `streams-view-1440-zh-CN.png` | Stream table, Simplified Chinese |
| `overview-1280-en-GB.png` / `overview-1920-zh-HK.png` | Narrowest and widest desktop widths |
| `overview-1440-en-GB-dark.png` | Dark theme |
| `overview-20-projects-1440-zh-CN.png` / `overview-50-projects-1440-en-GB.png` | Synthetic 20- and 50-project portfolios |

## Screenshots (iteration 3: department homepage)

| File | Shows |
|---|---|
| `01-home-1440x900.png` | First screen: department scope, executive summary, management attention |
| `02-home-1280x800.png` / `03-home-1920x1080.png` | Same at smaller and larger desktop sizes |
| `04-home-full-page-1440.png` | Whole homepage including the project portfolio table |
| `05-home-dark-1440x900.png` | First screen, dark |
| `06-projects-expanded.png` | Project rows expanded to their streams (`?open=risk-engine,pricing-service`) |
| `07-streams-view-overdue.png` | Streams view opened from the summary's "2 overdue" button |
| `08-detail-critical-stream.png` / `09-detail-503-outage.png` | Stream pages (unchanged in this iteration) |
| `iteration-2/` | Previous iteration's screenshots, including phone layouts |

Decisions: approved stream rules D1–D8, approved project roll-up rules P1–P7, and the iteration-4 refinements P1a, P3a and P7a (approved 2026-11-25) are in [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md).
