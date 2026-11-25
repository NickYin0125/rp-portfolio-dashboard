# 06 — UX Wireframe (Discovery sketch, not a production UI)

Target: a manager answers the five questions in the brief within about 30 s. The layout is sparse, uses colour only for state, and keeps terminology fixed.
**All names and numbers below are illustrative** (from the synthetic fixtures), not live project data.

## Level 1 — Portfolio Overview (`/portfolio/`)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Test Portfolio · Snapshot 2026-11-24 20:00 UTC (age 1 min) · Source: ReportPortal 5.15.6 │
│ Viewing as: j.doe — 6 projects you can access                         [↻ Refresh]   │
├──────────────┬────────────────┬──────────────────┬───────────────────────────────────┤
│ Streams      │ Need attention │ Latest-result    │ Aggregate pass rate               │
│ monitored    │                │ coverage         │                                   │
│   14         │  3 ▲Critical 1 │  12 / 14 fresh   │  98.4 %  (19 112 / 19 420 cases,  │
│ in 6 projects│     Attention 2│  1 stale·1 missing│  12 complete fresh runs)          │
├──────────────┴────────────────┴──────────────────┴───────────────────────────────────┤
│ Filter: [Project ▾] [Team ▾] [Env ▾] [Stream ▾] [Health ▾] [Freshness ▾]  Search [   ] │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ Health    Project / Stream            Env  Latest qualified run        Pass   Δ pp   │
│                                                                                      │
│ ● Critical risk-engine / daily-regr.  SIT  Failed · 30/50 failed ·    40.0%  −60.0  ↗│
│            "30 failed of 50"               finished 9 h ago · BD 11-24               │
│ ● Attention posttrade / ncd-regression SIT Failed · 8/420 failed ·     98.1%  −0.71 ↗│
│            "8 failed of 420"               2 h ago · BD 11-23 · ⟳ running since 19:30 │
│ ◌ Stale    risk-engine / weekly-perf  UAT  Passed · last 2026-11-22   100%   —     ↗│
│            "No qualified completion since 11-22 10:00 (cadence 24h + 2h)"           │
│ ? Unknown  pricing / api-smoke        SIT  — source unavailable (last good 19:00)   │
│ ✓ Healthy  posttrade / ccd-regression SIT  Passed · 300/300 · 12 h ago 100%  +0.33 ↗│
│ …                                                                                    │
└──────────────────────────────────────────────────────────────────────────────────────┘
 ↗ = open native ReportPortal launch (new tab).   Default sort: Health severity, then age.
```

## Level 2 — Stream detail (`/portfolio/p/{project}/s/{stream}`)

```
posttrade-clearing / ncd-regression · SIT                     Health: Attention
Reasons: • Latest qualified run has 8 failed of 420
         • Run in progress since 19:30 (not used as result)
┌ Latest qualified completed ─────────┐ ┌ Previous comparable ───────────────────┐
│ Launch #101 · Failed  ↗ open in RP   │ │ Launch #100 · Passed rate 98.81 %     │
│ Business date 2026-11-23 · NCD-EOD-2 │ │ Δ −0.714 pp (confidence: normal)      │
│ Finished 18:00 UTC (2 h ago)         │ │ Scope: full · total 420 → 420          │
│ 412 passed · 8 failed · 0 skipped    │ └────────────────────────────────────────┘
└──────────────────────────────────────┘
Recent qualified runs (last 10): ▮▮▮▮▯▮▮▮▮▯   (failed shown hollow; hover = id, rate, time)
Freshness: fresh · expected every 24 h + 2 h grace
Provenance: query v1 · calc v1 · pass rate = passed ÷ all executed (incl. skipped)
```

## Level 3 — Native ReportPortal

`http://rp-2607.localhost:18080/ui/#{project}/launches/all/{launchId}` (verified, E2 · EV24). This is top-level navigation (RP sends `X-Frame-Options: DENY`). RP re-checks project permission, so no evidence is copied into the portfolio.

## Data → component mapping

| Component | Source field(s) | Rule |
|---|---|---|
| Streams monitored | visible config streams | after the authz filter; hidden projects are not counted |
| Need attention | `health.state ∈ {Critical, Attention}` | the reasons are listed in the row |
| Coverage | `freshness.state == fresh` ÷ visible streams | missing and stale counted separately |
| Aggregate pass rate | Σ `counts.passed` / Σ `counts.total` | complete and fresh latest runs only; denominator printed |
| Row "Latest qualified run" | `latest_completed.{status,counts,finished_at,business_date}` | never the running run |
| Running marker ⟳ | `running.launch_id/started_at` | shown alongside, never replacing |
| Δ pp | `change_percentage_points`, `change_confidence` | "No baseline" when null; ⚠ when low confidence |
| ↗ link | `latest_completed.launch_url` | built from the detected RP version |

## State vocabulary (fixed)

`Healthy` ✓ · `Attention` ● amber · `Critical` ● red · `Stale` ◌ grey · `Unknown` ? grey. Icons are always paired with text, so colour is never the only cue. There is no ranking of projects by "quality"; pass rate is shown as context, not as a score.
