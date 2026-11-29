# Quality Intelligence Suite V1.1 — Product Craft Release Summary

**Release Tag:** `v1.1.0` (branch `v1.1-product-craft`, branched directly from frozen V1.0 tag `v1.0.0` / commit `542298a`)
**Deployed Sandbox Artifact:** `rp-portfolio:0.5.1`
**Image Digest:** `sha256:8527b9ffd81e3acd13c2e0d66794da61b8d50e4949508c5b48db7ca595361a9b`
**Helm Release / Revision:** `rp-portfolio` in namespace `rp-portfolio`, **Revision `11`** (V1.0 `rp-portfolio:0.4.3` preserved intact at Revision `9` for instant rollback)
**ReportPortal Sandbox:** `5.15.6` (`http://rp-2607.localhost:18080/ui/`, plugin manifest `0.4.0`)
**Served Production Assets:** `assets/index-DjupBBkp.js`, `assets/index-C31zeCRC.css`

---

## 1. Executive Outcome

Quality Intelligence Suite V1.1 completes the **Product Craft Implementation & Comparative Acceptance** cycle (`PL-01` through `PL-11`), combining the selective analytical clarity findings from the Independent Product Craft Audit (`CP-01`–`CP-09`) with the calibrated **Precision Editorial Slate** visual language from the Visual Craft Lab (`VC-01`–`VC-09`) while preserving 100% of V1.0's architecture, qualification rules, exact native `testCaseId` matching, and decision-integrity guardrails.

| Independent Acceptance Gate | Owner | Result | Quantitative Evidence |
|---|---|---|---|
| **Functional Regression & V1.1 Acceptance** | Agent B (`independent-test-agent`) | **PASS** | **`183 / 183`** automated tests (`31` BFF + `145` frozen V1.0 Frontend + `1` dev + `6` new independent V1.1 tests, `0` TS errors, `0` weakened V1.0 assertions), `5 / 5` live API/AuthZ/oracle checks, `6 / 6` live engineering journeys (`0` console/page errors), `ST-01` & `ST-02` scale regressions PASS, `0 P0 · 0 P1 · 0` new `P2 · 1` non-blocking `P3` (`TEST-12`). |
| **Visual, Craft & Usability Acceptance** | Agent C (`independent-ui-ux-agent`) | **PASS** | **`98.0 / 100`** vs frozen V1.0 baseline **`73.0 / 100`** (**`+25.0` points**), **`11 / 11` (`PL-01`–`PL-11`) = `Materially improved`**, **`0` WCAG AA contrast failures** across all `27` matched captures and all `10` audited `zh-CN`/`zh-TW` states, **`0px` overflow / `0` clipped columns** across `1440`–`968px`, **`0 P0 · 0 P1 · 0 P2 · 0 P3`**. |
| **Offline Comparative Visual Craft Lab** | Agent C (`independent-ui-ux-agent`) | **VERIFIED** | `output/ui-polish/acceptance/visual-craft-lab.html` verified directly in headless Google Chrome via `file://`: **`10 / 10` mandatory comparison groups**, `31` variants, **`62 / 62` rendered `<img>` frames** (`0` broken images), `0` external network/CDN requests, `0` console/page errors. |

---

## 2. Release Traceability (`PL-01` – `PL-11` & Phase 5 Remediation)

| Backlog ID | Source Refs | Summary of Shipped Changes | Primary Files | Independent Classification |
|---|---|---|---|---|
| **PL-01** | `CP-01` | Stream-aware deep links from Portfolio `ProjectPanel` (per-stream `Investigate` + primary stream CTA `Investigate {stream} · {env} →` alongside project-wide `Project Quality Intelligence →`) and `StreamView` (`?scope=stream:<id>` + `?diag=<id>` when incomplete); explicit `unavailable-scope-banner` (`role="alert"`) refusing silent fallback when a requested stream does not exist; contextual focused diagnostic banner on Overview. | `ProjectPanel.tsx`, `StreamView.tsx`, `ProjectApp.tsx`, `OverviewWorkspace.tsx` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-02** | `CP-02`, `UX-14(a)` | Freshness-honest KPI headings & timeline pins: `Current qualified quality` (`[C]`), `Last qualified quality` + `Overdue` pill + `on #id · passed / total` (`[L]`), `Current execution incomplete` (`[L]`), `No qualified evidence`, `Latest observed quality`; clean no-baseline subtitle (`Anchor #id · no comparable baseline`). | `OverviewWorkspace.tsx`, `en.json`, `zh-CN.json`, `zh-TW.json`, `project.css` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-03** | `CP-03` | Explicit analytical scope labeling in Compare: `Execution pair · unfiltered` on Comparison Confidence vs `3×3` Transition Matrix header showing `{scoped} of {total} exact matches`, active shared filter context, hidden row count, and selected transition match count. | `CompareWorkspace.tsx`, `state.ts`, `project.css`, locales | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-04** | `VC-01`, `VC-02`, `VC-08` | Precision Editorial Slate typography & numeric hierarchy (`Geist` / `Geist Mono`, open tabular numerals, calm sentence-case table headers, preserved Portfolio prominent `h1` & Reporting Confidence blue-slate gradient anchor, terracotta First Follow-up left accent, balanced `Next in priority` on-track summary footer). | `tokens.css`, `base.css`, `overview.css`, `portfolio.tsx`, `project.css` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-05** | `CP-07`, `VC-03` | Shared `hasDistinctRawName` deduplication suppresses twin raw titles ONLY when identical to `displayName` while preserving distinct raw names and full native `testCaseId`s across Failures, Compare, Stability, What Changed, and Evidence Inspector; dot-led hairline-free lifecycle pills. | `state.ts`, `FailuresWorkspace.tsx`, `CompareWorkspace.tsx`, `StabilityWorkspace.tsx`, `OverviewWorkspace.tsx`, `EvidenceInspector.tsx`, `project.css` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-06** | `CP-06`, `VC-03`, `VC-04` | Responsive analytical table column budgets achieving `0px` horizontal overflow (`868/868px`) on `1080px` iframe Failures with all 9 columns visible; genuine Compact (`42.5px`) vs Comfortable (`71.7px`) density separation (`+29.2px` vs V1.0 `6px`); Stability Timing `Shift` delta visible without scroll across `1440`/`1384`/`1120`/`1080`/`968px`; full `0/25/100/500/2,000/5,000` pagination preserved. | `FailuresWorkspace.tsx`, `StabilityWorkspace.tsx`, `project.css` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-07** | `CP-05`, `VC-05`, `VC-06`, `UX-14(b/c)` | Unified SVG chart grammar: edge-aware non-occluding Timeline hover tooltip + vertical crosshair + clean clearing on scope/window switch + Slot-0 margin; `CP-05` active brush boundary muting outside segments & gap bands (`ST-01` 400-run dense mode preserved); Diagnostic Lane orthogonal L-connector on hover/focus replacing tangled diagonal stems; refined 5-step terracotta Health Matrix with `Unattributed` dashed divider; `40px` `3×3` Transition Matrix with semantic micro-labels & recessed ghost zeros; balanced 2-column Defect Triage legend with `%` shares. | `OverviewWorkspace.tsx`, `CompareWorkspace.tsx`, `FailuresWorkspace.tsx`, `project.css` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-08** | `CP-04`, `CP-09`, `VC-07` | History Strip refined geometry (`9.5×15px`, `3px` gap, vertical hairline separator + non-overlapping cutout ring before Current cell); localized contextual `aria-label` + programmatic `aria-pressed` on all 9 Transition Matrix cells; Inspector Cohort History explicit compare cue + action-oriented tile `aria-label`s + 8-col grid; always-discoverable quiet native `RP ↗` links. | `FailuresWorkspace.tsx`, `CompareWorkspace.tsx`, `EvidenceInspector.tsx`, `project.css`, locales | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-09** | `VC-07`, `VC-09` | Evidence Inspector single deduplicated title, structured flex metadata row (`testCaseId`, `codeRef`, `hash`), stacked `Execution Logs` header with working `Copy snippet` (`Copied` confirmation) & syntax-tinted log lines; geometry-matched L3 History Matrix loading skeleton (preserving REAL progress, Cancel, partial cohort, and retry); unified `140–180ms cubic-bezier(0.2, 0, 0, 1)` transitions under `prefers-reduced-motion`; honest View Settings density description. | `EvidenceInspector.tsx`, `OverviewWorkspace.tsx`, `project.css`, `base.css`, locales | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-10** | `VC-01`, `VC-02`, `VC-08` | Calibrated translucent hairlines (`rgba(21,35,52,0.095)` Light / `rgba(218,232,248,0.095)` Dark), unified `10px/8px/6px` radii, custom-chevron SVG `<select>` controls, quiet hairline-divided `Quality Intelligence` subtitle, obsidian-slate Dark Mode (`#0b1017 / #111822 / #161f2c / #1c2737`) with calm slate-cobalt primary CTAs (`#2e5684`, `7.02:1` AAA contrast — zero glaring white buttons). | `tokens.css`, `base.css`, `overview.css`, `project.css` | **Materially improved** (Agent C) · **PASS** (Agent B) |
| **PL-11** | `CP-08` | `What Changed` investigation feed auto-selects the first populated bucket in priority order (`Passed → Failed`, `Reintroduced`, `Candidate-only`, `Recovered`, `Slow`, `Unknown / Ambiguous`), preserves explicit manual tab clicks across refreshes, and displays one calm contextual message when all buckets are empty. | `OverviewWorkspace.tsx`, locales | **Materially improved** (Agent C) · **PASS** (Agent B) |

### Phase 5 Remediation (`rp-portfolio:0.5.0` → `rp-portfolio:0.5.1`)

Two surgical visual findings identified independently by Agent C during Phase 4 were remediated cleanly and verified **CLOSED** on `rp-portfolio:0.5.1` (Helm Rev `11`):
1. **`VC-UX-01` (P2 — CLOSED):** Restored `.pj-ctx-label` from `var(--ink-3)` (`4.28:1`) to `var(--ink-2)` (`5.77:1` on `--sunken`), eliminating all 57 Light-mode Context Ribbon contrast warnings (`0` WCAG AA failures across all 27 captures & all 10 `zh-CN`/`zh-TW` states).
2. **`VC-UX-02` (P3 — CLOSED):** Retained full `testCaseId` visibility in desktop Compact Failures rows (`107/107px`, `truncated: false`) before inline error excerpts ellipsize while maintaining `0px` overflow at `1080px`; unified `→` affordance on `pj.nav.investigateStream` across `en`/`zh-CN`/`zh-TW`; pinned `Esc to close` right-aligned on the bottom baseline of the Project Details drawer footer.

---

## 3. Selective Inheritance & V1.0 Guardrails Preserved

- **No Scope Drift:** Zero new workspaces, zero IA changes, zero new chart/table/CSS/font frameworks, zero RP core or SDK changes, zero MCP/LLM integration, and zero mutations to live ReportPortal test records.
- **Portfolio Preservation:** Prominent Portfolio `h1` (`36px`), distinct Reporting Confidence blue-slate gradient anchor (`7 of 10`), executive vs engineering cadence, and all decision-integrity rules (`DI-01`..`DI-07`, `PD-DI-01`..`PD-DI-34`) preserved 100%.
- **Original Lab Intact:** `output/ui-polish/visual-craft-lab.html` and frozen `output/ui-polish/acceptance/evidence/v1_0/` remain completely unmodified.

---

## 4. Known Deferred / Non-Blocking Items

- **`TEST-10` (P2 — Pre-existing V1.0 Deferred):** `POST /launches/compare` and `POST /projects/:p/history-matrix` return `200` on cross-project launch IDs from an otherwise authorized project; deferred since V1.0 (not a V1.1 regression).
- **`TEST-11` (P3 — Pre-existing V1.0 Deferred):** `GET /items/:id/evidence` without `scopeId` falls back to default project scope; deferred since V1.0.
- **`TEST-12` (P3 — New Non-Blocking V1.1):** On an unavailable `?scope=stream:<invalid>` URL, `<main>` strictly blocks silent substitution with `unavailable-scope-banner` (`role="alert"`), while the top `ProjectChrome` scope selector still reflects `overview.scopes[0]` until the user chooses an available stream.
- **Closed V1.0 Deferred Items:** **`UX-14(a)`**, **`UX-14(b)`**, and **`UX-14(c)`** were all verified **CLOSED** on `rp-portfolio:0.5.1`.

---

## 5. Primary Deliverables

1. **Interactive Comparative Visual Craft Lab (Offline HTML):** `output/ui-polish/acceptance/visual-craft-lab.html`
   - Matched full-resolution evidence: `output/ui-polish/acceptance/evidence/v1_0/` (`27` PNGs + `manifest.json`) & `output/ui-polish/acceptance/evidence/v1_1/` (`27` PNGs + `manifest.json`)
2. **Independent Functional Regression & Acceptance Report:** `output/ui-polish/acceptance/FUNCTIONAL_REGRESSION_ACCEPTANCE.md`
3. **Independent Visual, Craft & Usability Acceptance Report:** `output/ui-polish/acceptance/VISUAL_UX_ACCEPTANCE.md`
4. **V1.1 Release Summary (this document):** `output/ui-polish/V1_1_RELEASE_SUMMARY.md`

---

## 6. Verification & Rollback Reference

```bash
# Automated verification (0 TS errors, 183 / 183 tests passing)
(cd bff && npm run typecheck && npx vitest run && npm run build)
(cd prototype && npm run typecheck && npx vitest run && npm run build)
helm lint ./deploy/helm/rp-portfolio

# Instant rollback to frozen V1.0 (rp-portfolio:0.4.3, Helm Revision 9, git tag v1.0.0)
KUBECONFIG=~/.kube/rp2607.config helm rollback rp-portfolio 9 -n rp-portfolio
```
