# Quality Intelligence Suite V1.1 — Localization & Linguistic Quality Acceptance Report

> [!NOTE]
> **Verification Scope:** Specialist Localization & Linguistic QA Maintenance Verification. This report verifies linguistic quality, terminology standardization, locale authenticity (`en`, `zh-CN`, `zh-TW` / Hong Kong FinTech), presentation-layer completeness, and UI layout integrity across Portfolio Overview and Project Quality Intelligence. It preserves all frozen V1.1 analytical contracts, BFF calculations, and prior independent functional/visual acceptance baselines rather than replacing them.

---

## 1. Release Baseline & Candidate Metadata

| Item | Accepted V1.1 Baseline | Localization Candidate |
|---|---|---|
| **Git Branch** | `v1.1-product-craft` | `v1.1-product-craft` |
| **Git Revision / Tag** | `c85e41b` (`v1.1.0`) | Updated commit on `v1.1-product-craft` (V1.0 frozen at `542298a` / `v1.0.0`) |
| **Container Image** | `rp-portfolio:0.5.1` | `rp-portfolio:0.5.2` |
| **Helm Release / Revision** | `rp-portfolio` / Rev `11` (preserved) | `rp-portfolio` / Rev `12` (`rp-portfolio-75b79567d-fj99c`, Running `1/1`, `0` restarts) |
| **Rollback Baseline Preserved** | V1.0 `0.4.3` (Rev `9`) & V1.1 `0.5.1` (Rev `11`) | Both preserved in Helm history |
| **Live ReportPortal Target** | `http://rp-2607.localhost:18080/ui/` (`5.15.6`) | `http://rp-2607.localhost:18080/ui/` (`5.15.6`, `/portfolio/healthz` -> `{"status":"ok"}`) |
| **Locale Identifiers & Storage Key** | `en`, `zh-CN`, `zh-TW` (`portfolio.locale`) | Unchanged (`en` / `en-GB`, `zh-CN` / `zh-CN`, `zh-TW` / `zh-HK`) |
| **Translation Key Count** | `1,173` keys per locale | `1,253` keys per locale (`+80` structured UI keys, `100%` parity) |
| **Automated Test Suite** | `183 / 183` PASS (`152` UI + `31` BFF) | **`186 / 186` PASS** (`155` UI + `31` BFF; `+3` new persistent localization checks) |
| **Live Browser Verification** | `32` baseline audit scenes (`0.5.1`) | **`42 / 42` live scenes PASS** (`0` raw keys, `0` overflow, `0` clipped, `0` leaks, `0` console/page errors) |

---

## 2. Phase 1 — Live Linguistic Quality Audit Findings

### 2.1 Audit Methodology
1. **Live Browser Inspection on `0.5.1`:** Audited `32` live UI states inside ReportPortal across `#clearing/plugin/portfolio` (Portfolio Overview + Project Drawer), `#risk/plugin/project-quality` (Overview, Overdue `Margin calc smoke · Staging`, Failures, Evidence Inspector, Compare, Stability & Timing), `#nick_personal/plugin/project-quality` (Compare with ambiguous/missing IDs, hash collisions, candidate-only/baseline-only), and `#trading/plugin/project-quality` (`FIX gateway conformance · UAT` interrupted runs & reporting gaps) across all three locales (`en`, `zh-CN`, `zh-TW`) at `1440×900` (`1384px` iframe) and `1024×900` (`968px` iframe), paired with visual screenshot review.
2. **Full Resource & Source Audit:** Audited all `1,173` keys in `en.json`, `zh-CN.json`, and `zh-TW.json`, scanned all React components for hardcoded untranslated strings, and audited backend-generated user-facing text in `bff/src/project/`.

### 2.2 Categorized Audit Findings (Before → After)

| # | Category | Affected Scope / Keys | Defect Observed on `0.5.1` (Before) | Remediation Applied on `0.5.2` (After) | Analytical / Linguistic Rationale |
|---|---|---|---|---|---|
| **F-01** | **Accuracy** | `topbar.live`, `topbar.liveTitle`, `footer.live` | `zh-CN`: `线上` / `线上快照`; `zh-TW`: `線上` / `線上快照`; `en`: `Live read-only snapshot…` | `zh-CN`: **`真实数据`** / `真实数据快照`; `zh-TW`: **`真實數據`** / `真實數據快照`; `en` tooltip: `Read-only snapshot from ReportPortal {version} using your own session` | `线上`/`線上` implies a Production deployment environment rather than real ReportPortal data vs `Demo data`; never implies real-time streaming. |
| **F-02** | **Accuracy / Terminology** | `23` Project keys (`pj.ov.currentQuality`, `pj.tl.sub`, `pj.st.cohortAnalyzedInfo`, etc.) | Portfolio used `有效` (`有效运行`), while Project used `合格` (`当前合格质量`, `合格运行`, `暂无合格证据`) | Unified across Portfolio & Project to **`有效`** (`当前有效质量` / `現時有效質素`, `有效运行` / `有效運行`, `暂无有效证据` / `暫無有效證據`) | Eliminates cross-product split AND prevents conflating *Qualified* (eligible under statistical rules) with *Passed* (`合格`). |
| **F-03** | **Accuracy** | `pj.cp.withheld`, `pj.cp.officialDeltaWithheld`, `pj.ov.officialDeltaWithheld`, `pj.cp.deltaWithheldTip`, `pj.insp.ambigLaunchNote` | Translated *Withheld* as `已隐藏` / `已隱藏` | Changed to **`暂不提供`** / **`暫不提供`** (`暂不提供正式通过率变化` / `暫不提供正式通過率變化`) | *Withheld* means the system declines to issue an official KPI due to incomparability—not that a valid figure was visually concealed. (`hiddenByShared` legitimately keeps `已隐藏`.) |
| **F-04** | **Accuracy** | `pj.lc.candidate_only`, `pj.lc.candShort` | `仅候选新增` / `僅候選新增` (short: `新增`) | **`仅候选出现`** / **`僅候選出現`** (short: **`仅候选`** / **`僅候選`**) | Preserves PD-DI-18: absence in baseline does not prove a test case is newly created—only that it appeared in Candidate without a baseline match. |
| **F-05** | **Accuracy** | `pj.ov.incompleteLatestNote`, `pj.footer.note` | Translated *Portfolio* as `总览` / `總覽` (`总览状态：不完整`, `与总览合格规则一致`) | **`项目组合`** / **`項目組合`** (`项目组合状态：运行不完整`, `与项目组合有效规则一致`) | Distinguishes Portfolio-level governance parity from the local Project Overview tab. |
| **F-06** | **Accuracy / UX Writing** | `pj.cp.selectCellHint` | `点击任意单元格或异常分类行以筛选右侧差异明细。` | `zh-CN`: `点击任意单元格或异常分类行以筛选下方差异明细。`; `zh-TW`: `點選任意矩陣格或異常分類行以篩選下方差異明細。` | Spatial correction: the diff table sits **below** (`下方`) the matrix, not on the right (`右侧`). |
| **F-07** | **Terminology** | `10` Project `上报` keys + `4` bare `流` keys (`pj.ov.govCoverage`, `pj.ov.reportingConf`, `pj.ov.governedTag`, `pj.scope.*`) | Portfolio used `报告可信度` / `报告流`, while Project used `上报可信度`, `受控上报覆盖率`, `受控流`, `未找到流` | Unified to **`报告`** / **`報告`** and **`报告流`** / **`報告流`** (`报告可信度`, `受控报告覆盖率`, `受控报告流`, `未找到报告流`) | Removes bare `流` and aligns Reporting semantics seamlessly between Portfolio and Project. |
| **F-08** | **Terminology** | `failures.title`, `failures.titleLastKnown`; `pj.chip.savedInFailures*`, `pj.fl.facetsAria`, `pj.fl.tableAria` | `zh-CN` used medical ER term `失败分诊`; Project chips referenced `失败分析` while tab was `失败排查` | Unified to **`失败排查`** / **`失敗排查`** (`失败排查（最新运行）`, `失败排查已保留筛选`) | Eliminates medical jargon (`分诊`) and aligns tab name with all references. |
| **F-09** | **Terminology** | `pj.lc.reintroduced`, `pj.view.comfortable`, `pj.cp.missingIdSummary`, `state.Stale.label` | `回归复现` blurred Regression + Reintroduced; `舒展` clashed with `舒适展开行` inside the same popover; `低置信度` clashed with `可信度`; `state.Stale` said `过期` | **`再次复现`** / **`再次復現`**; **`舒适`** / **`舒適`**; **`低可信度`**; **`已逾期`** | Sharpens distinction between new regressions (`通过 → 失败`) and historical reappearances (`再次复现`), fixes intra-popover mismatch, and clarifies overdue schedule status. |
| **F-10** | **Fluency** | `pj.cp.pairUnfiltered`, `pj.st.diagLedgerTitle/Aria`, `pj.ov.diagOutsideDenom`, `pj.ov.windowsArrived`, `pj.fl.failuresByDim`, `pj.cp.groupByDim`, `15` `最后已知` keys, `16` `准备` keys, `cx.runCounts` / `impact.failed` / `impact.interruptedOf` | Literal/awkward phrasing: `执行对比对`, `台账`/`台帳`, `已隔离于通过率分母之外`, `预期 13 个窗口中已到达 13 个`, `按 测试套件路径 分布失败`, `最后已知`, `准备失败`, `25 个中 4 个失败`, `约 20 个中执行了 13 个` | **`当前对比组`** / **`是次對比組`**; **`诊断事件记录`** / **`診斷事件紀錄`**; **`诊断事件不计入通过率分母`**; **`预期 13 个窗口已报告 13 个`**; **`失败分布（按{dim}）`**; **`上次有效` / `最近有效`**; **`前置初始化或钩子失败`**; **`4 / 25 个用例失败`**; **`已执行 13 / 约 20 个用例`** | Removes mechanical calques and tongue-twisters so every card, drawer, and table reads like native enterprise FinTech engineering Chinese. |
| **F-11** | **Locale Convention (`zh-TW` HK)** | `206` refined keys across `zh-TW.json` | Intra-locale splits & Mainland/Taiwan leaks: `跳過` (`10`) vs `略過` (`6`), `訊號` (`1`) vs `信號` (`8`), `佐證` (`12`) vs `證據` (`4`), `閾值` (`3`) vs `門檻` (`4`), `視圖` (`7`) vs `檢視` (`21`), `目前`/`當前` (`48`) vs `現時` (`25`), Taiwan `雜湊` (`7`) & `儲存格` (`4`), Mainland `配置` (`4`) & `點擊` (`7`) & `台帳` (`2`) | Strict Hong Kong FinTech consistency: `略過` (`23`), `信號` (`10`), `證據` (`16`), `門檻` (`7`), `檢視` (`28`), `現時` (`76`), **`Hash`** (`0` `雜湊`), `矩陣格`/`格` (`0` `儲存格`), `設定` (`0` `配置`), `點選` (`0` `點擊`), `紀錄` (`0` `台帳`), zero Simplified chars, zero Taiwan `專案`/`資料`/`軟體` | Ensures authentic, uniform Hong Kong FinTech Traditional Chinese from top bar to Evidence Inspector. |
| **F-12** | **Completeness** | `CompareWorkspace.tsx`, `FailuresWorkspace.tsx`, `OverviewWorkspace.tsx`, `EvidenceInspector.tsx`, `StabilityWorkspace.tsx` | Live Chinese views leaked untranslated English: Compare eligibility banner (`Eligible like-for-like comparison`, `Both executions completed…`), diff group headers (`Passed → Failed · 1`), match basis (`Exact unique native testCaseId…`), status pills (`PASSED`, `FAILED`), cohort tiles (`PASS`, `FAIL`, `AMB(2)`), retry badges (`2 att.`), local filter chips (`lifecycle:`, `defect:`, `signal: retries`), diagnostic/gap drawer details, heatmap/timeline/duration tooltips | Added pure frontend presentation formatter (`prototype/src/project/i18nFormat.ts`) + `80` new keys across `en`/`zh-CN`/`zh-TW`, localizing all structured backend fields and hardcoded UI fragments while keeping native identifiers intact and preserving English tests | Reduced live CJK English UI leaks from high-visibility banner/table leaks to **`0` across all `42` verified scenes** with zero BFF API breakage. |
| **F-13** | **Presentation** | `pj.ctx.searchPlaceholder`, `pj.ov.wallClockShort`, `pj.st.idCaveatNote`, `zh-CN`/`zh-TW` spacing around `{var}` & `。` | Search placeholder truncated mid-token (`筛选用例、组件、testCaseI`); KPI subline wrapped awkwardly before `(+3m 35s)`; Stability card 4 wrapped orphan `"除。"` onto its own line; inconsistent spaces (`自 {date}起`, `每 {cadence}一次`, `{age}前`) and `在 RP 打开` vs `在 RP 中打开` | Shortened placeholder to `筛选用例、组件、ID…` / `篩選用例、組件、ID…`; tightened `总耗时 {dur}` and `idCaveatNote` to fit cleanly on single lines; standardized CJK/Latin spacing and button verb consistency | Eliminated mid-word placeholder clipping, orphan widow characters, and awkward line breaks across `1384px` and `968px`. |

---

## 3. Phase 2 — Canonical Terminology Glossary

### 3.1 Core Product Concepts (`46` Standardized Entries)

| English Term | Product Meaning | Simplified Chinese (`zh-CN`) | Traditional Chinese — Hong Kong (`zh-TW`) | Usage Notes & Disambiguation |
|---|---|---|---|---|
| **Portfolio** | Top-level cross-project executive quality view | 项目组合 | 項目組合 | Never abbreviate to `总览`/`總覽` when referring to Portfolio rules or status. |
| **Project** | ReportPortal project workspace | 项目 | 項目 | HK standard `項目` (never Taiwan `專案`). |
| **Stream** | Configured reporting stream (`pf.stream`) | 报告流 | 報告流 | Never bare `流`; use `受控报告流` / `受控報告流`. |
| **Scope** | Active analytical slice (governed stream or observed launch group) | 范围 | 範圍 | Global context bar: `范围` / `範圍`. |
| **Launch** | ReportPortal launch execution record | 运行 | 運行 | Concise enterprise QE noun (`运行 #4208` / `運行 #4208`). |
| **Execution** | Execution run / act of running tests | 执行 | 執行 | `执行可靠性` / `執行可靠性`; `执行概况` / `執行概況`. |
| **Test Case** | Statistical leaf test item (`hasStats=true, hasChildren=false`) | 测试用例（简称：用例） | 測試用例（簡稱：用例） | Consistent across KPI denominators and tables. |
| **Scenario** | Named test scenario / leaf item in analytical tables | 测试场景（简称：场景） | 測試場景（簡稱：場景） | Used in Failures, Compare, and Stability scenario tables. |
| **Qualified** | Eligible for formal KPIs/trends per qualification rules (not synonymous with Passed) | 有效（有效运行 / 有效质量 / 有效规则） | 有效（有效運行 / 有效質素 / 有效規則） | **Never** `合格`; clearly separates rule eligibility from passing outcome. |
| **Observed** | Unscheduled / observed-only runs or item counts without governed cadence | 观测（观测运行 / 实际观测） | 觀測（觀測運行 / 實際觀測） | Contrasts explicitly with governed `有效` / `受控`. |
| **Reporting Confidence** | Whether expected governed streams/windows have current, complete evidence | 报告可信度 | 報告可信度 | Unified across Portfolio & Project (never `上报可信度`). |
| **Reporting Coverage** | Share of expected governed reporting windows that reported valid runs | 报告覆盖率（受控报告覆盖率） | 報告覆蓋率（受控報告覆蓋率） | Unified with `报告` / `報告`. |
| **Evidence** | Verifiable test logs, attempt records, history, and ReportPortal links | 证据 | 證據 | Unified across Portfolio & Project (`證據` in HK `zh-TW`, eliminating `佐證`/`證據` split). |
| **Current** | Belonging to the latest on-time reporting window (not overdue or historical anchor) | 当前 | 現時 | Unified in `zh-TW` (`現時`, eliminating `目前`/`當前`/`現時` three-way split). |
| **Historical** | Prior anchored execution or non-current past snapshot | 历史 | 歷史 | `历史锚点` / `歷史錨點`; `历史快照` / `歷史快照`. |
| **Freshness** | Timeliness of latest qualified run relative to cadence + grace | 时效 | 時效 | Portfolio filter & stream detail `时效` / `時效`. |
| **Overdue** | Past configured cadence + grace without a new qualified run | 逾期（状态：已逾期） | 逾期（狀態：已逾期） | Replaces `过期`/`過期` in `state.Stale.label`. |
| **Incomplete** | Run stopped early or yielded partial/zero cases; excluded from official pass rate | 不完整（运行不完整） | 不完整（運行不完整） | Distinct from Failed and Overdue. |
| **Interrupted** | Execution aborted before completion (`INTERRUPTED`) | 中断（运行中断） | 中斷（運行中斷） | Isolated on diagnostic track; never folded into official pass-rate curve. |
| **Diagnostic** | Non-qualified run or event isolated from KPI denominators for investigation | 诊断（诊断事件 / 仅作诊断参考） | 診斷（診斷事件 / 僅作診斷參考） | Ledger named `诊断事件记录` / `診斷事件紀錄` (replacing `台账`/`台帳`). |
| **Anchor** | Selected execution inspected in Overview, Failures, and Stability | 锚点 | 錨點 | `历史锚点` / `歷史錨點`; latest pin `锁定最新` / `鎖定最新`. |
| **Baseline** | Earlier reference launch in a comparison pair | 基线 | 基線 | `基线运行` / `基線運行`; `上一次可比运行`. |
| **Candidate** | Target launch compared against Baseline | 候选运行（简称：候选） | 候選運行（簡稱：候選） | Concise headers (`候选通过` / `候選通過`). |
| **Regression** | Newly failed test that passed in Baseline (`Passed → Failed`) | 回归（新回归） | 回歸（新回歸） | Clearly distinguished from `Reintroduced` (`再次复现`). |
| **Persistent Failure** | Failed in both Baseline and Candidate (and consecutive runs) | 持续失败 | 持續失敗 | Short tag: `持续` / `持續`. |
| **Recovered** | Failed in Baseline, Passed in Candidate (`Failed → Passed`) | 已恢复 | 已恢復 | Short tag: `恢复` / `恢復`. |
| **Reintroduced** | Passed in Baseline, Failed in Candidate, with earlier historical failure | 再次复现（简称：复现） | 再次復現（簡稱：復現） | Replaces `回归复现` to avoid blurring with new regression. |
| **Absent** | Case present in Baseline/cohort but not present in Candidate/run | 未出现（历史条：未运行） | 未出現（歷史條：未運行） | Distinct from `Not observed` (`未观测到`, interrupted run) and `Failed`. |
| **Ambiguous Identity** | Multiple leaf records sharing the same `testCaseId` in one launch | 标识歧义（重复 testCaseId） | 標識歧義（重複 testCaseId） | All records preserved; deltas withheld (`暂不提供` / `暫不提供`). |
| **Defect Triage** | Reviewing & classifying failures by RP defect type (`TI`/`PB`/`AB`/`SI`) | 缺陷分类 / 失败排查 | 缺陷分類 / 失敗排查 | Replaces medical `分诊` (`失败分诊` → `失败排查`). |
| **Retry Dependency** | Tests relying on same-run native retries to pass (or failing after retries) | 重试依赖 | 重試依賴 | `重试恢复` / `重試恢復`; `重试耗尽` / `重試耗盡`; `重试额外耗时`. |
| **Outcome Variability** | Cross-run pass/fail flipping across a qualified cohort (`≥5` obs) | 跨轮次波动 | 跨輪次波動 | `波动候选` / `波動候選`; `波动信号` / `波動信號`. |
| **Timing Regression** | Significant execution duration slowdown vs cohort median | 耗时退化 | 耗時退化 | Distinct from failure regressions. |
| **Wall-clock Duration** | End-to-end launch elapsed time (`endTime - startTime`) | 运行总耗时（简称：总耗时） | 運行總耗時（簡稱：總耗時） | Explicitly distinguished from sum of leaf durations under parallelism. |
| **Live (vs Demo data)** | Real read-only ReportPortal snapshot vs synthetic browser demo | 真实数据（对比：演示数据） | 真實數據（對比：示範數據） | Replaces `线上`/`線上`; never implies Production env or live streaming. |
| **Withheld** | Official KPI/delta intentionally omitted due to incomparability | 暂不提供 | 暫不提供 | Replaces `已隐藏`/`已隱藏` where metrics are withheld rather than hidden. |
| **Candidate-only** | Case present only in Candidate with no matching baseline `testCaseId` | 仅候选出现 | 僅候選出現 | Replaces `仅候选新增`/`僅候選新增` so absence in baseline is not overstated as new. |
| **Last known** | Most recent historical qualified run when stream is overdue/unavailable | 最近有效 / 上次有效 | 最近有效 / 上次有效 | Replaces awkward literal `最后已知`/`最後已知`. |
| **Setup / hook failure** | Launch marked failed despite all test cases passing | 前置初始化或钩子失败（简称：前置/钩子失败） | 前置設定或掛鈎失敗（簡稱：前置／掛鈎失敗） | Replaces ambiguous `准备失败` in `zh-CN`. |
| **Skipped** | Test case skipped (`SKIPPED`) | 跳过 | 略過 | Unified in `zh-TW` (`略過`, zero `跳過`). |
| **Threshold** | Configured alert/critical threshold | 阈值 | 門檻 | Unified in `zh-TW` (`門檻` + `設定`, zero `閾值` / `配置`). |
| **View / View Settings** | Local display/view controls | 视图 / 视图设置 | 檢視 / 檢視設定 | Unified in `zh-TW` (`檢視`, matching `全螢幕檢視` / `唯讀檢視`). |
| **Comfortable (density)** | Expanded analytical table row density | 舒适 | 舒適 | Unified with `tableDensityScope` (replacing `舒展`). |
| **Signal** | Risk, execution, or instability signal | 信号 | 信號 | Unified in `zh-TW` (`信號`, zero `訊號`). |
| **Hash (`testCaseHash`)** | ReportPortal 32-bit `testCaseHash` | 哈希 | Hash | HK FinTech standard `Hash` (replaces Taiwan `雜湊`). |
| **Execution pair** | Unfiltered baseline + candidate launch pair | 当前对比组 | 是次對比組 | Replaces awkward `执行对比对` / `執行對比對`. |

### 3.2 Preserved Non-Translatable Technical Identifiers
The following remain strictly untranslated across all locales: `testCaseId`, `codeRef`, `testCaseHash`, launch/item numeric IDs (`#4208`), ReportPortal native defect short codes (`TI`, `PB`, `AB`, `SI`, `ND`), ReportPortal attribute keys/values (`pf.*`, `component`, `layer`, `priority`), project/stream/launch/scenario source names, stack traces, and raw execution log excerpts.

---

## 4. Phase 3 — Remediation Summary & Backend String Disposition

### 4.1 Code & Resource Changes
- **Locale Resources (`prototype/src/i18n/locales/{en,zh-CN,zh-TW}.json`):**
  - `en.json`: `1` targeted tooltip refinement (`topbar.liveTitle`) + `80` new structured keys (`1,253` total).
  - `zh-CN.json`: `126` refined keys + `80` new structured keys (`1,253` total).
  - `zh-TW.json`: `206` refined keys + `80` new structured keys (`1,253` total).
- **Presentation-Layer Structured Formatter (`prototype/src/project/i18nFormat.ts`):**
  - Pure, side-effect-free formatting functions mapping existing structured DTO enums and fields to localized UI copy with safe fallback to backend strings (`formatLeafStatus`, `formatCohortTileShort`, `formatCompareCategory`, `formatCompareMatchBasis`, `formatCompareEligibility`, `formatDiagnosticExclusionReason`, `formatReportingGapDetail`, `formatLifecycleTooltip`).
  - Zero changes to BFF endpoints, DTO schemas, caching, authorization, or analytical math.
- **Component Wiring (presentation-only):**
  - `CompareWorkspace.tsx`: localized eligibility title/reason, 14 diff category group headers (with `locale` dependency so instant switching re-groups cleanly), match basis sublines, status pills, matrix cell tooltips, and transition filter chips.
  - `FailuresWorkspace.tsx`: localized `HistoryStrip` tooltips, local filter chips (`lifecycle:`/`defect:`/`signal:` + localized signal labels), `{n} att.` retry badges, and failure lifecycle hover tooltips.
  - `OverviewWorkspace.tsx`: localized timeline SVG node `aria-label`, heatmap incomplete/cell tooltips & `aria-label`, and `{n} att.` retry badges.
  - `EvidenceInspector.tsx`: localized launch/item/attempt/baseline/candidate status pills, cohort history tiles (`通过`/`失败`/`略過`/`歧义(n)` while preserving `PASS`/`FAIL`/`AMB(n)` in English), diagnostic exclusion reason, and reporting gap explanation.
  - `StabilityWorkspace.tsx`: localized `LaunchDurationChart` SVG `<title>` (also resolving a pre-existing React array-child SSR warning), diagnostic ledger subtitles (with `locale` dependency), and timing table `anchorStatus`.

### 4.2 Disposition of Backend-Generated Explanatory Strings
| Backend String Source | Disposition | Rationale |
|---|---|---|
| `CompareDto.eligibility.{title,reason}` (all 9 eligibility outcomes) | **Localized on frontend via structured DTO fields** | High-visibility top banner on Compare; all 9 outcomes map deterministically from existing structured flags (`status`, `allowOfficialDelta`, `isIncomplete*`, `isCrossScope`, `volumeDeltaPct`, `paginationComplete`, launch metadata). |
| `CompareDiffRow.categoryLabel` (14 categories) & `matchBasis` (7 identity bases) | **Localized on frontend via `category` enum & structured row fields** | High-visibility group headers and row sublines; deterministic 1:1 mapping from existing fields without altering BFF JSON contracts. |
| `ProjectLaunchSummary.excludedReason` & `ReportingGapInfo.detail` | **Localized on frontend via `diagnosticKind`, `mode`, `status`, `cadenceHours`, `graceHours`** | Shown directly inside Diagnostic/Gap Inspector drawers and Stability Diagnostic Ledger. |
| `EnrichedLeafItem.lifecycleReason` | **Localized on frontend via `lifecycle`, `consecutiveFailures`, `observedHistoryRuns`** | Hover tooltip on Failures lifecycle badges. |
| `warnings[]` (upstream/pagination operational warnings in `bff/src/project/leafSelector.ts`, `service.ts`, and `prototype/src/project/api.ts`) | **Deferred (documented)** | Low-frequency operational diagnostics only triggered by upstream API truncation/errors or user cancellation; avoiding speculative BFF schema changes keeps V1.1 API contracts frozen. |
| ReportPortal defect subtype `longName` (`Product Bug`, `To Investigate`) | **Preserved verbatim** | Instance-defined ReportPortal metadata (`defect_types` API); teams may define custom subtypes in RP. |

---

## 5. Phase 4 — Verification Results

### 5.1 Automated Translation Contract & Regression Suites
| Suite / Check | Command | Result | Details |
|---|---|---|---|
| **Frontend Typecheck** | `cd prototype && npm run typecheck` | **PASS** | `0` errors |
| **Frontend Unit & Localization Suite** | `cd prototype && npx vitest run` | **PASS (`155 / 155`)** | `13` test files (`19` tests in `i18n.test.ts`, including `3` new persistent V1.1 localization & terminology invariant tests; updated `UI-04` in `decisionIntegrity.test.ts` to assert `真实数据`/`真實數據` and forbid both `实时`/`實時` and `线上`/`線上`) |
| **Frontend Production Build** | `cd prototype && npm run build` | **PASS** | Clean Vite production bundle |
| **BFF Typecheck** | `cd bff && npm run typecheck` | **PASS** | `0` errors |
| **BFF Regression Suite** | `cd bff && npx vitest run` | **PASS (`31 / 31`)** | `5` test files, `0` BFF contract or calculation changes |
| **BFF Production Build** | `cd bff && npm run build` | **PASS** | `dist/index.mjs` (`440.3kb`) |
| **Combined Automated Baseline** | `prototype` + `bff` | **`186 / 186` PASS** | All `183` baseline tests + `3` new persistent localization quality tests pass |

### 5.2 Automated Terminology Consistency Audit (`1,253` Keys)
- **Key & ICU Placeholder Parity:** Exact `1,253`-key match across `en`, `zh-CN`, `zh-TW`; `100%` valid ICU ASTs with identical argument names.
- **`zh-CN` Invariants:** `0` Traditional-only characters; `0` occurrences of `合格`, `上报`, `分诊`, `对比对`, `台账`, `舒展`, `置信度`, `仅候选新增`, `最后已知`, `失败分析`, `准备`, or `筛选右侧`; `topbar.live` = `真实数据`; all 5 withheld keys use `暂不提供`.
- **`zh-TW` (HK) Invariants:** `0` Simplified-only characters; `0` Taiwan-only terms (`專案`, `資料`, `軟體`, `雜湊`, `儲存格`); `0` intra-locale conflicts (`跳過: 0` / `略過: 23`, `訊號: 0` / `信號: 10`, `佐證: 0` / `證據: 16`, `閾值: 0` / `門檻: 7`, `視圖: 0` / `檢視: 28`, `目前/當前: 0` / `現時: 76`, `上報: 0`, `合格: 0`, `台帳: 0`, `配置: 0`, `點擊: 0`, `最後已知: 0`); `topbar.live` = `真實數據`; `signal.quality.title` = `測試質素`; `run.businessDate` = `營業日`.

### 5.3 Live Browser Verification on Deployed `rp-portfolio:0.5.2` (Helm Rev 12)
Verified against live ReportPortal (`http://rp-2607.localhost:18080/ui/`) using authorized session:
- **Language Switching & Persistence:** Switching to `繁體中文` on Portfolio (`#clearing/plugin/portfolio`) set `documentElement.lang="zh-HK"`, `localStorage['portfolio.locale']="zh-TW"`, rendered `真實數據`; navigating to `#risk/plugin/project-quality` preserved `zh-HK` (`項目總覽`); full browser reload preserved `zh-HK` (`項目總覽`).
- **42 Live Scenes Verified (`en`, `zh-CN`, `zh-TW`):**
  - Portfolio Overview & Project Drawer (`1440×900` / `1384px`)
  - `risk` Overview, Failures (with active local filter chips + View Settings popover), Evidence Inspector, Compare (`monte-carlo` filtered), Stability & Timing (`1440×900` / `1384px`)
  - `nick_personal` Compare (`500` vs `500` with ambiguous IDs, missing IDs, hash collisions, candidate-only/baseline-only + Interrupted diagnostic Quick Pair)
  - `trading` `FIX gateway conformance · UAT` Overview, Interrupted Diagnostic Launch Drawer, and Missed Reporting Window Gap Drawer
  - Narrow desktop (`1024×900` / `968px` iframe) in `zh-CN` (Dark theme), `zh-TW` (Light theme), and `en`
- **Live Metrics Summary:**
  - Raw message keys rendered: **`0`**
  - Horizontal document overflow (`scrollWidth > clientWidth`): **`0`**
  - Clipped interactive controls/tabs/pills/headers: **`0`**
  - Untranslated English UI leaks or forbidden terms in `zh-CN` / `zh-TW`: **`0`**
  - Console errors / uncaught page exceptions: **`0` / `0`**
- **Visual Screenshot Review:** Visually inspected post-fix live screenshots across Portfolio, Drawer, Overview, Failures, Inspector, Compare (`risk` & `nick_personal`), Stability, Dark Mode (`968px`), and Light Mode (`968px`) in both `zh-CN` and `zh-TW`; confirmed clean line wrapping, legible typography, zero truncated search placeholders, zero orphan widow characters, and native Hong Kong vs Mainland linguistic register.

### 5.4 Decision Integrity Sign-Off
Every analytical distinction remains strictly faithful across all three languages:
- **Current vs Historical:** `当前有效质量` / `現時有效質素` (`锁定最新`) vs `历史锚点` / `歷史錨點` and `上次有效` / `最近有效`.
- **Qualified vs Observed:** `有效运行` / `有效運行` (governed qualification rules, never `合格`) vs `观测运行` / `觀測運行` (`仅实际观测` / `僅實際觀測`).
- **Missing vs Failed:** `缺失报告窗口` / `報告窗口缺失` and `未出现` / `未出現` (`未观测到` / `未觀測到`) never imply `失败` / `失敗` or `0%`.
- **Interrupted vs Completed:** `运行中断` / `運行中斷` and `运行不完整` / `運行不完整` always withhold official deltas (`暂不提供` / `暫不提供`) and isolate on the diagnostic track.
- **Exact vs Ambiguous:** `唯一精确原生 testCaseId` vs `标识歧义` / `重複 testCaseId` (all sibling records preserved; deltas withheld) and `低可信度仅哈希诊断提示` / `低可信度僅 Hash 診斷提示` (strictly outside 3×3 matrix).
- **Filtered vs Unfiltered:** Compare Confidence explicitly declares `当前对比组 · 未筛选` / `是次對比組 · 未篩選`, while shared-filtered matrix explicitly shows `已筛选` / `已篩選` and `共享筛选已隐藏 N 行`.
- **Retry-recovered vs Retry-exhausted:** `重试恢复` / `重試恢復` (`首次尝试 → 最终`) vs `重试耗尽` / `重試耗盡` (`重试仍失败`).

---

## 6. Sign-Off

**Status:** **PASS — Localization Quality Maintenance Candidate Ready (`rp-portfolio:0.5.2`, Helm Revision `12`).**
All four localization phases are complete, verified by `186 / 186` automated tests and `42` live browser scenes across English, Simplified Chinese (`zh-CN`), and Traditional Chinese — Hong Kong (`zh-TW` / `zh-HK`), with rollback baselines (`0.5.1` Rev `11` and V1.0 `0.4.3` Rev `9`) intact.
