# Portfolio Dashboard — UX Design Review Handoff Package

> **Purpose:** Self-contained, factual, evidence-based handoff package capturing the live **Portfolio Overview (`v0.2.0`)** application integrated with **ReportPortal `26.0.7` (`service-api` / `service-ui 5.15.6`)**, prepared for independent evaluation by a Senior Product Designer.
> **Editorial Policy:** 100% neutral and factual — contains zero design critique, zero redesign proposals, and zero fabricated screenshots or data.

---

## Recommended Reading Order

1. **[DESIGN_CONTEXT.md](DESIGN_CONTEXT.md)** — Product mission, target personas, supported management decisions, exact metric semantics (`D1–D8`, `P1a–P7a`), ReportPortal host & iframe sandbox constraints, technical stack, implementation limitations, and measured accessibility telemetry.
2. **[PORTFOLIO_UX_REVIEW.pdf](PORTFOLIO_UX_REVIEW.pdf)** — 17-page landscape visual review deck covering all views, flows, interactions, design tokens, responsive matrix, i18n, and edge states with embedded high-resolution `EV-*` screenshots.
3. **[PORTFOLIO_WALKTHROUGH.mp4](PORTFOLIO_WALKTHROUGH.mp4)** & **[VIDEO_TIMELINE.md](VIDEO_TIMELINE.md)** — Real-time `1920×1080` H.264 browser walkthrough across all 9 user journeys with verified `MM:SS` timestamps and extracted keyframes in `evidence/video-keyframes/`.
4. **Structured Manifests (`manifests/`)**:
   - [manifests/evidence_manifest.json](manifests/evidence_manifest.json) — Complete index of all `51` PNG captures with routes, viewports, pixel dimensions, measured `overflowX`, automated interaction checks, and reproduction steps.
   - [manifests/interaction_inventory.json](manifests/interaction_inventory.json) — Exhaustive route, control, keyboard, and edge-state inventory tagged `implemented_and_verified`, `partially_implemented`, or `unimplemented`.
   - [manifests/design_tokens.json](manifests/design_tokens.json) — Exact CSS custom properties (light & dark themes), typography stacks/scales, spacing, radii, shadows, z-index stack, and responsive breakpoints extracted from `prototype/src/styles/`.
5. **[VERIFICATION_REPORT.md](VERIFICATION_REPORT.md)** — Independent quality-gate audit covering git baseline integrity, manifest path validation, `ffprobe` MP4 inspection, PDF page/image verification, and zero-secret scan.

---

## Package Directory Layout

```text
ux-review-handoff/
├── README.md                          # Package overview & reading guide (this file)
├── DESIGN_CONTEXT.md                  # Product, domain, system, iframe & accessibility specification
├── PORTFOLIO_UX_REVIEW.pdf            # 17-page landscape visual evidence deck
├── PORTFOLIO_WALKTHROUGH.mp4          # Real-time 1920x1080 H.264 browser walkthrough
├── VIDEO_TIMELINE.md                  # Verified MM:SS chapter timeline & keyframe map
├── VERIFICATION_REPORT.md             # Integrity, media, PDF, secret-scan & git-diff audit
├── evidence/
│   ├── desktop/                       # EV-DESK-01..09 (RP sidebar, embedded, standalone, dark)
│   ├── responsive/                    # EV-RESP-01..06 (1280x800 & 1024x768 standalone & embedded)
│   ├── interactions/                  # EV-INT-01..18 (breakdown, focus/hover, tabs, filters, drawers, streams, RP #4121)
│   ├── internationalization/          # EV-I18N-01..08 (en, zh-CN, zh-HK overview, panel & stream)
│   ├── edge-states/                   # EV-EDGE-01..10 (4 live + 6 simulated-local-bff edge states)
│   └── video-keyframes/               # Real PNG keyframes extracted directly from PORTFOLIO_WALKTHROUGH.mp4
├── manifests/
│   ├── evidence_manifest.json
│   ├── interaction_inventory.json
│   └── design_tokens.json
└── scripts/
    ├── capture_evidence.mjs           # Reproducible CDP screenshot & measurement collector
    ├── record_walkthrough.mjs         # Reproducible CDP live walkthrough recorder & ffmpeg pipeline
    └── build_review_pdf.mjs           # Reproducible Chrome printToPDF landscape deck builder
```

---

## Data Scenario Taxonomy

Every screenshot, video segment, manifest record, and PDF figure explicitly labels its exact data origin:

| Scenario Tag | Meaning |
| :--- | :--- |
| **`live-seeded-rp2607`** | Real live ReportPortal `26.0.7` (`5.15.6`) instance at `http://rp-2607.localhost:18080`, authenticated as non-admin viewer `nick` assigned to `clearing`, `risk`, and `trading` (10 configured reporting streams, 60+ launches, 1,320+ scenarios across 7 days). |
| **`simulated-local-bff`** | Real compiled BFF (`bff/dist/index.mjs`) + built React UI (`prototype/dist/`) running on ephemeral localhost ports against an in-process mock ReportPortal server to deterministically reproduce loading skeletons, authorized empty scope, per-project HTTP 503 outage with historical last-known snapshot, global HTTP 502 error banner, and HTTP 401 session expiry without disturbing the live cluster. |
| **`demo-generated`** | In-browser `?mode=demo` prototype generator (`prototype/src/data/demoDataset.ts`). **Not used** for any screenshot or video in this package; referenced only to document that live `/portfolio/` never silently falls back to demo data. |

---

## Reproducing the Package

With ReportPortal `26.0.7` and Portfolio `v0.2.0` running at `http://rp-2607.localhost:18080`, and `RP_LIVE_ORIGIN` + `RP_LIVE_TOKEN` exported via environment variables (never hardcoded or echoed):

```bash
# 1. Recapture all 51 PNG screenshots + manifests/evidence_manifest.json
(set -a; source /tmp/rp_ux_review_env; set +a; \
  /Users/nick/.volta/bin/node ux-review-handoff/scripts/capture_evidence.mjs)

# 2. Re-record the 1920x1080 H.264 walkthrough MP4 + keyframes
(set -a; source /tmp/rp_ux_review_env; set +a; \
  /Users/nick/.volta/bin/node ux-review-handoff/scripts/record_walkthrough.mjs)

# 3. Rebuild PORTFOLIO_UX_REVIEW.pdf (17 landscape pages)
/Users/nick/.volta/bin/node ux-review-handoff/scripts/build_review_pdf.mjs
```
