/**
 * Independent Frontend Decision Integrity Acceptance & Regression Suite (PD-DI-04..34, FR-01..FR-08).
 *
 * Authored independently by Agent B (Independent Test Agent).
 * Pure browser-safe TypeScript (no Node built-ins or external file reads)
 * so `tsc --noEmit` and Vite/Docker builds remain 100% clean.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { PortfolioApiError, PortfolioAuthError, shouldClearSnapshotOnError } from '../data/api';
import type {
  CompareDiffRow,
  CompareDto,
  EnrichedLeafItem,
  GovernedStreamParity,
  LaunchAnalysisDto,
  ProjectLaunchSummary,
  ProjectOverviewDto,
  ProjectScopeOption,
  StabilityCaseRow,
  StabilityDto,
} from '../domain/projectTypes';
import { activateLocale, type AppLocale } from '../i18n/intl';
import { I18nProvider } from '../i18n/provider';
import { HttpProjectQualityApi } from '../project/api';
import { CompareWorkspace } from '../project/components/CompareWorkspace';
import { FailuresWorkspace, HistoryStrip } from '../project/components/FailuresWorkspace';
import { OverviewWorkspace } from '../project/components/OverviewWorkspace';
import { ProjectChrome } from '../project/components/ProjectChrome';
import { StabilityWorkspace } from '../project/components/StabilityWorkspace';
import {
  DEFAULT_VIEW_PREFS,
  EMPTY_COMPARE_LOCAL,
  EMPTY_FAILURES_LOCAL,
  loadViewPreferences,
  paginateSlice,
  saveViewPreferences,
  sliceCohortByWindow,
  type SharedFilters,
} from '../project/state';
import { parseHash, projectHref } from '../state/route';

function renderWithLocale(el: ReactElement, locale: AppLocale = 'en'): string {
  activateLocale(locale);
  return renderToStaticMarkup(createElement(I18nProvider, { children: el }));
}

function makeLaunchSummary(overrides: Partial<ProjectLaunchSummary> & { launchId: number }): ProjectLaunchSummary {
  const passed = overrides.counts?.passed ?? 90;
  const failed = overrides.counts?.failed ?? 10;
  const skipped = overrides.counts?.skipped ?? 0;
  const total = overrides.counts?.total ?? passed + failed + skipped;
  return {
    uuid: `uuid-${overrides.launchId}`,
    name: `launch-${overrides.launchId}`,
    number: 1,
    status: failed > 0 ? 'FAILED' : 'PASSED',
    mode: 'DEFAULT',
    startTime: '2026-11-27T04:00:00.000Z',
    endTime: '2026-11-27T04:25:00.000Z',
    wallClockDurationMs: 1_500_000,
    counts: { total, passed, failed, skipped, other: 0 },
    passRate: total > 0 ? passed / total : null,
    nativeDefects: { to_investigate: failed, product_bug: 0, automation_bug: 0, system_issue: 0, no_defect: 0 },
    attributes: [],
    scopeId: 'obs:sit|regression|core-full',
    streamId: null,
    streamAttr: null,
    build: null,
    runType: 'regression',
    env: 'sit',
    declaredScope: 'core-full',
    qualified: true,
    diagnosticKind: null,
    excludedReason: null,
    hasRetries: false,
    rerun: false,
    ...overrides,
  };
}

function makeScope(overrides: Partial<ProjectScopeOption> = {}): ProjectScopeOption {
  return {
    id: 'obs:sit|regression|core-full',
    kind: 'observed',
    label: 'SIT · regression · core-full',
    streamId: null,
    env: 'sit',
    runType: 'regression',
    declaredScope: 'core-full',
    cadenceConfigured: false,
    cadenceMinutes: null,
    graceMinutes: null,
    criticalPassRate: null,
    attentionDropPp: null,
    scopeTolerance: 0.1,
    launchCount: 2,
    qualifiedCount: 2,
    ...overrides,
  };
}

function makeOverviewDto(opts: {
  project?: string;
  configured?: boolean;
  scope?: ProjectScopeOption;
  launches?: ProjectLaunchSummary[];
  parity?: GovernedStreamParity[];
}): ProjectOverviewDto {
  const scope = opts.scope ?? makeScope();
  const launches = opts.launches ?? [
    makeLaunchSummary({ launchId: 4160, endTime: '2026-11-24T04:25:00.000Z', counts: { total: 500, passed: 474, failed: 26, skipped: 0, other: 0 }, passRate: 474 / 500 }),
    makeLaunchSummary({ launchId: 4161, endTime: '2026-11-26T04:25:00.000Z', counts: { total: 500, passed: 474, failed: 22, skipped: 4, other: 0 }, passRate: 474 / 500 }),
    makeLaunchSummary({ launchId: 4162, endTime: '2026-11-27T04:25:00.000Z', counts: { total: 500, passed: 468, failed: 28, skipped: 4, other: 0 }, passRate: 468 / 500 }),
  ];
  return {
    collectedAt: '2026-11-28T06:00:00.000Z',
    rpBaseUrl: 'http://rp-test.local/ui/',
    rpVersion: '5.15.6',
    viewer: { login: 'eng_user', displayName: 'Eng User', assignedProjects: ['nick_personal', 'clearing'], governedProjects: ['clearing'] },
    project: opts.project ?? 'nick_personal',
    governance: {
      configured: Boolean(opts.configured),
      streams: opts.parity ?? [],
    },
    defectSubtypes: {
      ti001: { locator: 'ti001', typeRef: 'TO_INVESTIGATE', longName: 'To Investigate', shortName: 'TI', color: '#ffb743' },
      pb001: { locator: 'pb001', typeRef: 'PRODUCT_BUG', longName: 'Product Bug', shortName: 'PB', color: '#ec3900' },
      pb_df01: { locator: 'pb_df01', typeRef: 'PRODUCT_BUG', longName: 'Data Feed Defect', shortName: 'DF', color: '#c43e00' },
    },
    scopes: [scope],
    defaultScopeId: scope.id,
    launches,
    runningLaunches: [],
    gapsByScope: {},
    scanIncomplete: false,
    warnings: [],
  };
}

function makeAnalysisDto(launch: ProjectLaunchSummary, baseline: ProjectLaunchSummary | null): LaunchAnalysisDto {
  return {
    collectedAt: '2026-11-28T06:00:00.000Z',
    project: 'nick_personal',
    launch,
    baseline,
    eligibility: {
      status: baseline ? 'eligible' : 'ineligible',
      allowOfficialDelta: Boolean(baseline),
      title: baseline ? 'Eligible' : 'No baseline',
      reason: baseline ? 'Like-for-like' : 'No prior run',
      volumeDeltaPct: baseline ? 0 : null,
      isIncompleteCandidate: false,
      isIncompleteBaseline: false,
      isCrossScope: false,
      officialDeltaPp: baseline && launch.passRate !== null && baseline.passRate !== null ? (launch.passRate - baseline.passRate) * 100 : null,
    },
    reconciliation: {
      paginationComplete: true,
      pagesFetched: 2,
      totalPages: 2,
      distinctLeafCount: launch.counts.total,
      expectedTotal: launch.counts.total,
      leafCounts: { ...launch.counts, interrupted: 0 },
      nativeCounts: { ...launch.counts },
      interruptedFoldedIntoFailed: 0,
      skippedWithAutoTi: launch.counts.skipped,
      reconciled: true,
      warnings: [],
    },
    baselineReconciliation: null,
    retrySummary: {
      retriedCases: 0,
      retryRecovered: 0,
      retryExhausted: 0,
      firstAttemptPassed: launch.counts.passed,
      firstAttemptPassRate: launch.passRate,
      finalPassRate: launch.passRate,
      totalRetryOverheadMs: 0,
      sumFinalAttemptMs: 3_847_000,
      sumCumulativeAttemptMs: 4_027_000,
    },
    failedTriage: {
      totalFailedLeaves: launch.counts.failed,
      investigatedCount: 2,
      toInvestigateCount: 1,
      unclassifiedCount: 0,
      skippedAutoTiCount: launch.counts.skipped,
      byCategory: { PRODUCT_BUG: 2, AUTOMATION_BUG: 0, SYSTEM_ISSUE: 0, NO_DEFECT: 0, TO_INVESTIGATE: 1, UNCLASSIFIED: 0 },
      bySubtype: [
        { locator: 'pb001', typeRef: 'PRODUCT_BUG', shortName: 'PB', longName: 'Product Bug', color: '#ec3900', count: 1 },
        { locator: 'pb_df01', typeRef: 'PRODUCT_BUG', shortName: 'DF', longName: 'Data Feed Defect', color: '#c43e00', count: 1 },
        { locator: 'ti001', typeRef: 'TO_INVESTIGATE', shortName: 'TI', longName: 'To Investigate', color: '#ffb743', count: 1 },
      ],
    },
    dimensions: [
      {
        key: 'component',
        label: 'component',
        distinctAttributed: launch.counts.total - 30,
        distinctUnattributed: 30,
        overlappingItems: 20,
        totalDistinct: launch.counts.total,
        coveragePct: 94,
        values: ['regulatory-reporting'],
      },
    ],
    defaultGroupBy: 'component',
    groupsByDimension: {
      component: {
        dimension: 'component',
        distinctAttributed: launch.counts.total - 30,
        distinctUnattributed: 30,
        overlappingItems: 20,
        bucketSum: launch.counts.total - 10,
        totalDistinct: launch.counts.total,
        rows: [
          {
            key: 'regulatory-reporting',
            label: 'regulatory-reporting',
            isUnattributed: false,
            total: 64,
            passed: 59,
            failed: 4,
            skipped: 1,
            interrupted: 0,
            passRate: 59 / 64,
            deltaPp: -4.69,
            regressed: 1,
            reintroduced: 1,
            persistent: 1,
            candidateOnly: 1,
            recovered: 0,
            unknownHistory: 0,
            ambiguous: 0,
            retryRecovered: 2,
            retryExhausted: 0,
            failedDefects: { PB: 1, DF: 1, TI: 2 },
          },
        ],
      },
    },
    items: [] as EnrichedLeafItem[],
    hasExternalIssues: false,
    hasRetries: false,
    historyCohortSize: 3,
    warnings: [],
  };
}

const NOOP = () => {};
const EMPTY_SHARED: SharedFilters = { attrs: {}, q: '' };

describe('Project Quality Intelligence — Independent Frontend Decision Integrity (PD-DI-04..34, FR-01..FR-08)', () => {
  beforeEach(() => {
    activateLocale('en');
  });

  // --------------------------------------------------------------------------
  // PD-DI-07 (DI-01) & PD-DI-10 (FR-08):
  // Historical anchor inspection MUST preserve Current Quality Snapshot pinned
  // to currentRun, and unconfigured projects MUST NOT render a 90% threshold line.
  // --------------------------------------------------------------------------
  it('PD-DI-07 / PD-DI-10 / FR-08: keeps Current Quality Snapshot pinned to currentRun during historical anchor exploration and omits arbitrary 90% threshold when unconfigured', () => {
    const overview = makeOverviewDto({ configured: false });
    const [l6, l7, l8] = overview.launches;
    const html = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope: overview.scopes[0],
        governedParity: null,
        currentRun: l8,
        currentBaseline: l7,
        anchorRun: l6, // Historical anchor #4160 selected!
        qualifiedCohortAsc: [l6, l7, l8],
        slicedQualifiedAsc: [l6, l7, l8],
        slicedDiagnostics: [],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: makeAnalysisDto(l6, null),
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
      }),
    );

    // Current Quality Card MUST remain pinned to #4162 (93.6%, 468 / 500) even while exploring #4160!
    const curMatch = /data-testid="current-quality-card"[\s\S]*?<\/section>/.exec(html);
    expect(curMatch).not.toBeNull();
    expect(curMatch![0]).toContain('#4162');
    expect(curMatch![0]).toContain('93.6%');
    // Historical anchor banner MUST clearly show #4160
    expect(html).toContain('pj-anchor-banner');
    expect(html).toContain('#4160');
    // FR-08: Unconfigured project MUST NOT invent a 90% threshold line on the timeline
    expect(html).not.toContain('90% threshold');
    expect(html).toMatch(/No governed reporting cadence is configured/i);
  });

  // --------------------------------------------------------------------------
  // PD-DI-04 / PD-DI-34 [TEST-02] (UNWEAKENED!):
  // Governed stream whose latest run is INTERRUPTED AND overdue (like live
  // `clearing/clearing-eod-batch-preprod` #4099) MUST NOT substitute older
  // PASSED run (#4098, 100.0%) under Current Test Quality!
  // --------------------------------------------------------------------------
  it('PD-DI-04/34 [TEST-02]: governed stream whose latest run is INTERRUPTED and overdue must NOT substitute an older PASSED run under Current Test Quality', () => {
    const scope = makeScope({
      id: 'stream:clearing-eod-batch-preprod',
      kind: 'governed',
      label: 'EOD clearing batch · Pre-Prod',
      streamId: 'clearing-eod-batch-preprod',
      cadenceConfigured: true,
      cadenceMinutes: 1440,
      graceMinutes: 120,
      criticalPassRate: 0.9,
      attentionDropPp: 2,
    });
    const run4097 = makeLaunchSummary({ launchId: 4097, scopeId: scope.id, status: 'FAILED', counts: { total: 20, passed: 19, failed: 1, skipped: 0, other: 0 }, passRate: 0.95 });
    const run4098 = makeLaunchSummary({ launchId: 4098, scopeId: scope.id, status: 'PASSED', counts: { total: 20, passed: 20, failed: 0, skipped: 0, other: 0 }, passRate: 1.0 });
    const run4099 = makeLaunchSummary({ launchId: 4099, scopeId: scope.id, status: 'INTERRUPTED', qualified: false, counts: { total: 8, passed: 8, failed: 0, skipped: 0, other: 0 }, passRate: null });
    const parity: GovernedStreamParity = {
      streamId: 'clearing-eod-batch-preprod',
      name: 'EOD clearing batch',
      environment: 'Pre-Prod',
      team: 'Post-Trade',
      healthState: 'Stale',
      reportingCoverage: 'overdue', // >26h old, just like live clearing on 2026-11-28!
      executionSignal: 'interrupted',
      latestLaunchId: 4099,
      latestStatus: 'INTERRUPTED',
      latestFinishedAt: '2026-11-26T02:04:00.000Z',
      latestPassRate: null,
      latestCounts: { passed: 8, failed: 0, skipped: 0, other: 0, total: 8 },
      previousLaunchId: 4098,
      previousPassRate: 1.0,
      changePp: null,
      changeConfidence: null,
      criticalPassRate: 0.9,
      cadenceMinutes: 1440,
      graceMinutes: 120,
      freshnessState: 'stale',
      ageMinutes: 2800,
      excludedCount: 0,
      runningLaunchId: null,
      scanIncomplete: false,
    };
    const overview = makeOverviewDto({ project: 'clearing', configured: true, scope, launches: [run4097, run4098, run4099], parity: [parity] });

    const html = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope,
        governedParity: parity,
        currentRun: run4098,
        currentBaseline: run4097,
        anchorRun: run4098,
        qualifiedCohortAsc: [run4097, run4098],
        slicedQualifiedAsc: [run4097, run4098],
        slicedDiagnostics: [run4099],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: null,
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: '__SUITE__',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
      }),
    );

    const curMatch = /data-testid="current-quality-card"[\s\S]*?<\/section>/.exec(html);
    expect(curMatch).not.toBeNull();
    // Strict truthful assertion (NEVER weakened!): MUST NOT display 100.0% from #4098 as Current Qualified Quality!
    expect(curMatch![0]).not.toContain('100.0%');
    expect(curMatch![0]).toMatch(/#4099|incomplete|interrupted|no current/i);
  });

  // --------------------------------------------------------------------------
  // PD-DI-31 [TEST-07] (UNWEAKENED!):
  // OverviewWorkspace MUST NOT render stale `analysis` belonging to a previous
  // scope/launch (`#4162`, 500 leaves) underneath a newly selected anchor `#4168`
  // (`2,000` leaves) while `#4168` is loading!
  // --------------------------------------------------------------------------
  it('PD-DI-31 [TEST-07]: does not render stale L08 (500-leaf) banners/table underneath L14 (2,000-leaf) anchor header during scope switch', () => {
    const scopeL14 = makeScope({ id: 'obs:perf|regression|scale-2000', label: 'PERF · regression · scale-2000' });
    const l08 = makeLaunchSummary({ launchId: 4162, counts: { total: 500, passed: 468, failed: 28, skipped: 4, other: 0 }, passRate: 468 / 500 });
    const l14 = makeLaunchSummary({ launchId: 4168, scopeId: scopeL14.id, counts: { total: 2000, passed: 1880, failed: 100, skipped: 20, other: 0 }, passRate: 1880 / 2000 });
    const overview = makeOverviewDto({ scope: scopeL14, launches: [l14] });
    const staleL08Analysis = makeAnalysisDto(l08, null); // Still holds launch #4162 (500 leaves)!

    const html = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope: scopeL14,
        governedParity: null,
        currentRun: l14,
        currentBaseline: null,
        anchorRun: l14,
        qualifiedCohortAsc: [l14],
        slicedQualifiedAsc: [l14],
        slicedDiagnostics: [],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: staleL08Analysis,
        analysisLoading: true,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
      }),
    );

    expect(html).toContain('2,000');
    // Strict truthful assertion (TEST-07): stale #4162 ("30 of 500 statistical leaves") MUST NOT render under #4168!
    expect(html).not.toContain('of 500');
    expect(html).not.toContain('59/64');
  });

  // --------------------------------------------------------------------------
  // TEST-04 (P2): Overview Component Summary defect tags must use true defect
  // category CSS class (e.g. PRODUCT_BUG), NOT hardcoded `TO_INVESTIGATE`.
  // --------------------------------------------------------------------------
  it('TEST-04: Overview component defect tags carry their true defect category CSS class instead of hardcoded TO_INVESTIGATE', () => {
    const overview = makeOverviewDto({ configured: false });
    const [l6, l7, l8] = overview.launches;
    const html = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope: overview.scopes[0],
        governedParity: null,
        currentRun: l8,
        currentBaseline: l7,
        anchorRun: l8,
        qualifiedCohortAsc: [l6, l7, l8],
        slicedQualifiedAsc: [l6, l7, l8],
        slicedDiagnostics: [],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: makeAnalysisDto(l8, l7),
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
      }),
    );

    // `1 PB` and `1 DF` are PRODUCT_BUG subtypes — they MUST NOT carry class `pj-def-tag TO_INVESTIGATE`!
    expect(html).not.toMatch(/class="pj-def-tag TO_INVESTIGATE"[^>]*>1 PB</);
    expect(html).not.toMatch(/class="pj-def-tag TO_INVESTIGATE"[^>]*>1 DF</);
  });

  // --------------------------------------------------------------------------
  // PD-DI-26, PD-DI-27, PD-DI-28, FR-01, FR-02 & [TEST-03] (UNWEAKENED!):
  // Stability wording uses "flaky candidates", shared filter keeps KPI & table
  // 100% consistent (FR-02), AND unfiltered anchor pass-rate & duration cards
  // reconcile with full 500-leaf anchor launch (NOT silently 490)!
  // --------------------------------------------------------------------------
  it('PD-DI-28 / FR-01 / FR-02: Stability uses honest flaky-candidate wording and recomputes KPI cards + tables identically under shared filter', () => {
    const overview = makeOverviewDto({ configured: false });
    const l8 = overview.launches[2];
    const mkCase = (id: string, comp: string, flaky: boolean, retryRec: boolean, finalMs: number): StabilityCaseRow => ({
      testCaseId: id,
      displayName: id,
      name: id,
      suitePath: comp,
      attributes: { component: [comp] },
      observations: 8,
      ambiguousRuns: 0,
      flips: flaky ? 4 : 0,
      isFlakyCandidate: flaky,
      insufficientHistory: false,
      anchorItemId: 100,
      anchorPathItemIds: [],
      anchorStatus: 'PASSED',
      anchorFinalDurationMs: finalMs,
      anchorCumulativeDurationMs: finalMs + (retryRec ? 10_000 : 0),
      anchorRetryOverheadMs: retryRec ? 10_000 : 0,
      anchorAttemptCount: retryRec ? 2 : 1,
      anchorRetryRecovered: retryRec,
      anchorRetryExhausted: false,
      anchorFirstAttemptStatus: retryRec ? 'FAILED' : 'PASSED',
      cohortRetryRecoveredRuns: retryRec ? 1 : 0,
      cohortRetryExhaustedRuns: 0,
      cohortTotalRetryOverheadMs: retryRec ? 10_000 : 0,
      medianFinalDurationMs: finalMs,
      durationSamples: 8,
      durationDeltaMs: 0,
      durationRatio: 1,
      isDurationRegressed: false,
      history: [],
    });

    const stabDto: StabilityDto = {
      collectedAt: '2026-11-28T06:00:00.000Z',
      project: 'nick_personal',
      anchorLaunchId: 4162,
      requestedLaunchIds: [4160, 4161, 4162],
      loadedLaunchIds: [4160, 4161, 4162],
      qualifiedRunsAnalyzed: 8,
      minObservationsRequired: 5,
      partialCohort: false,
      partialLaunchIds: [],
      dimensions: [],
      launchDurations: [
        {
          launchId: 4162,
          name: l8.name,
          date: '2026-11-27',
          wallClockDurationMs: 1_500_000,
          sumFinalAttemptMs: 3_847_000, // 64m 07s (true 500-leaf anchor total!)
          sumCumulativeAttemptMs: 4_027_000, // 67m 07s (true 500-leaf anchor total!)
          retryOverheadMs: 180_000,
          totalCases: 500,
          failedCases: 28,
        },
      ],
      medianLaunchWallClockMs: 1_500_000,
      cases: [
        mkCase('tc-a-flaky', 'comp-a', true, true, 5_000),
        mkCase('tc-b-flaky', 'comp-b', true, false, 5_000),
        mkCase('tc-b-stable', 'comp-b', false, false, 5_000),
      ],
      missingIdExcludedCount: 6,
      ambiguousExcludedCount: 4,
      warnings: [],
    };

    // Filtered by component=comp-a -> FR-02: both Variability KPI AND table must show ONLY 1 flaky candidate (not 2)!
    const filteredHtml = renderWithLocale(
      createElement(StabilityWorkspace, {
        overview,
        anchorRun: l8,
        slicedDiagnostics: [],
        slicedGaps: [],
        stabilityDto: stabDto,
        loading: false,
        progress: null,
        error: null,
        canceled: false,
        depth: 12,
        onDepthChange: NOOP,
        onCancel: NOOP,
        onRetry: NOOP,
        groupBy: 'component',
        shared: { attrs: { component: ['comp-a'] }, q: '' },
        onSelectAnchor: NOOP,
        onOpenCaseById: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
      }),
    );

    const varCard = /data-testid="stability-variability-card"[\s\S]*?<\/article>/.exec(filteredHtml);
    expect(varCard).not.toBeNull();
    expect(varCard![0]).toMatch(/1\s+flaky candidate/i);
    expect(filteredHtml).toContain('tc-a-flaky');
    expect(filteredHtml).not.toContain('tc-b-flaky');
  });

  it('PD-DI-26/27 [TEST-03]: unfiltered Stability Retry & Duration cards reconcile with full 500-leaf anchor launch (93.6%, 64m 07s / 67m 07s) instead of silently using 490-case subset', () => {
    const overview = makeOverviewDto({ configured: false });
    const l8 = overview.launches[2]; // 468/500 = 93.6%
    // Simulate 100 tracked cases (94 passed, 6 failed -> 94.0% on subset) while full anchor launch has 468/500 = 93.6%,
    // and launchDurations carries exact 500-leaf sums (3,847s = 1h 04m final, 4,027s = 1h 07m cumulative)
    const cases: StabilityCaseRow[] = Array.from({ length: 100 }, (_, i) => ({
      testCaseId: `tc-${i}`,
      displayName: `Case ${i}`,
      name: `Case ${i}`,
      suitePath: 'suite',
      attributes: {},
      observations: 8,
      ambiguousRuns: 0,
      flips: 0,
      isFlakyCandidate: false,
      insufficientHistory: false,
      anchorItemId: 1000 + i,
      anchorPathItemIds: [],
      anchorStatus: i < 94 ? 'PASSED' : 'FAILED',
      anchorFinalDurationMs: 37_460, // sum = 3,746s (1h 02m) — missing the 10 excluded items' 101s!
      anchorCumulativeDurationMs: 39_260, // sum = 3,926s (1h 05m)
      anchorRetryOverheadMs: 1_800,
      anchorAttemptCount: 1,
      anchorRetryRecovered: false,
      anchorRetryExhausted: false,
      anchorFirstAttemptStatus: i < 94 ? 'PASSED' : 'FAILED',
      cohortRetryRecoveredRuns: 0,
      cohortRetryExhaustedRuns: 0,
      cohortTotalRetryOverheadMs: 0,
      medianFinalDurationMs: 37_460,
      durationSamples: 8,
      durationDeltaMs: 0,
      durationRatio: 1,
      isDurationRegressed: false,
      history: [],
    }));

    const stabDto: StabilityDto = {
      collectedAt: '2026-11-28T06:00:00.000Z',
      project: 'nick_personal',
      anchorLaunchId: 4162,
      requestedLaunchIds: [4160, 4161, 4162],
      loadedLaunchIds: [4160, 4161, 4162],
      qualifiedRunsAnalyzed: 8,
      minObservationsRequired: 5,
      partialCohort: false,
      partialLaunchIds: [],
      dimensions: [],
      launchDurations: [
        {
          launchId: 4162,
          name: l8.name,
          date: '2026-11-27',
          wallClockDurationMs: 1_500_000,
          sumFinalAttemptMs: 3_847_000, // 1h 04m
          sumCumulativeAttemptMs: 4_027_000, // 1h 07m
          retryOverheadMs: 180_000,
          totalCases: 500,
          failedCases: 28,
        },
      ],
      medianLaunchWallClockMs: 1_500_000,
      cases,
      missingIdExcludedCount: 6,
      ambiguousExcludedCount: 4,
      warnings: [],
    };

    const html = renderWithLocale(
      createElement(StabilityWorkspace, {
        overview,
        anchorRun: l8,
        slicedDiagnostics: [],
        slicedGaps: [],
        stabilityDto: stabDto,
        loading: false,
        progress: null,
        error: null,
        canceled: false,
        depth: 12,
        onDepthChange: NOOP,
        onCancel: NOOP,
        onRetry: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onSelectAnchor: NOOP,
        onOpenCaseById: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
      }),
    );

    const retryCard = /data-testid="stability-retry-card"[\s\S]*?<\/article>/.exec(html);
    const durCard = /data-testid="stability-duration-card"[\s\S]*?<\/article>/.exec(html);
    expect(retryCard).not.toBeNull();
    expect(durCard).not.toBeNull();
    // Strict truthful assertion (TEST-03): unfiltered cards MUST match true 500-leaf anchor launch (93.6%, 1h 04m, 1h 07m)!
    expect(retryCard![0]).toContain('93.6%');
    expect(durCard![0]).toContain('1h 04m');
    expect(durCard![0]).toContain('1h 07m');
  });

  // --------------------------------------------------------------------------
  // FR-03: HistoryStrip renders dedicated AMBIGUOUS cell (`AMB`), never picking
  // an arbitrary single duplicate record.
  // --------------------------------------------------------------------------
  it('FR-03: HistoryStrip renders dedicated non-arbitrary AMBIGUOUS cell with multi-record tooltip', () => {
    const html = renderWithLocale(
      createElement(HistoryStrip, {
        cells: [
          { launchId: 4161, date: '2026-11-26', status: 'AMBIGUOUS', itemId: null, durationMs: null, retryCount: 0, ambiguousCount: 2 },
          { launchId: 4162, date: '2026-11-27', status: 'FAILED', itemId: 99, durationMs: 4000, retryCount: 0, ambiguousCount: 1 },
        ],
        anchorLaunchId: 4162,
        dateFmt: 'en-US',
        onSelectCell: NOOP,
      }),
    );

    expect(html).toContain('pj-hcell AMB');
    expect(html).toMatch(/Ambiguous: 2 items/i);
  });

  // --------------------------------------------------------------------------
  // FR-04: CompareWorkspace shows explicit cross-scope notice when manually
  // selected runs differ from the Context Ribbon active scope.
  // --------------------------------------------------------------------------
  it('FR-04: CompareWorkspace renders explicit comparison-specific scope notice when pair differs from active Context Ribbon scope', () => {
    const scopeA = makeScope({ id: 'obs:sit|regression|core-full', label: 'SIT · regression · core-full' });
    const scopeB = makeScope({ id: 'obs:uat|smoke|gateway', label: 'UAT · smoke · gateway' });
    const runA = makeLaunchSummary({ launchId: 4162, scopeId: scopeA.id });
    const runB = makeLaunchSummary({ launchId: 4166, scopeId: scopeB.id });
    const overview = makeOverviewDto({ scope: scopeA, launches: [runA, runB] });
    overview.scopes = [scopeA, scopeB];

    const cmpDto: CompareDto = {
      collectedAt: '2026-11-28T06:00:00.000Z',
      project: 'nick_personal',
      baseline: runA,
      candidate: runB,
      baselineCheck: makeAnalysisDto(runA, null).reconciliation,
      candidateCheck: makeAnalysisDto(runB, null).reconciliation,
      eligibility: {
        status: 'ineligible',
        allowOfficialDelta: false,
        title: 'Cross-scope comparison',
        reason: 'Selected launches belong to different scopes.',
        volumeDeltaPct: 0,
        isIncompleteCandidate: false,
        isIncompleteBaseline: false,
        isCrossScope: true,
        officialDeltaPp: null,
      },
      confidence: {
        uniqueMatchedCount: 0,
        ambiguousGroupCount: 0,
        ambiguousBaseRecords: 0,
        ambiguousCandRecords: 0,
        missingIdentityBase: 0,
        missingIdentityCand: 0,
        hashOnlyDiagnosticPairs: 0,
        hashCollisionPairsSeparated: 0,
        candidateOnlyCount: 0,
        baselineOnlyCount: 0,
        unobservedIncompleteCount: 0,
      },
      matrix: {
        PASSED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
        FAILED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
        SKIPPED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
      },
      dimensions: [],
      rows: [],
      warnings: [],
    };

    const html = renderWithLocale(
      createElement(CompareWorkspace, {
        overview,
        activeScope: scopeA,
        scopes: [scopeA, scopeB],
        compareState: { ...EMPTY_COMPARE_LOCAL, baseId: 4162, candId: 4166 },
        onCompareStateChange: NOOP,
        onSelectPairWithScope: NOOP,
        compareDto: cmpDto,
        loading: false,
        error: null,
        onRetry: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onOpenDiffCase: NOOP,
      }),
    );

    expect(html).toContain('UAT · smoke · gateway');
    expect(html).toMatch(/different scope|Comparison scope|Cross-scope/i);
  });

  // --------------------------------------------------------------------------
  // PD-DI-30: Visible filter chips strictly separate Applied shared filters
  // from Saved-in-Failures inactive workspace-local filters!
  // --------------------------------------------------------------------------
  it('PD-DI-30: ProjectChrome clearly separates Applied shared filters from inactive Failures-local filters when viewing Overview', () => {
    const overview = makeOverviewDto({ configured: false });
    const html = renderWithLocale(
      createElement(ProjectChrome, {
        project: 'nick_personal',
        overview,
        mode: 'overview',
        onModeChange: NOOP,
        onProjectSwitch: NOOP,
        scopes: overview.scopes,
        scopeId: overview.defaultScopeId,
        onScopeChange: NOOP,
        windowOpt: '14d',
        onWindowChange: NOOP,
        dimensions: [],
        groupBy: 'component',
        onGroupByChange: NOOP,
        shared: { attrs: { component: ['fix-gateway'] }, q: '' },
        onSearchChange: NOOP,
        onRemoveSharedAttr: NOOP,
        onClearShared: NOOP,
        anchorLaunchId: null,
        currentLaunchId: 4162,
        onClearAnchor: NOOP,
        brushRange: null,
        onClearBrush: NOOP,
        failuresLocal: { ...EMPTY_FAILURES_LOCAL, defect: ['ti001'] },
        compareCandId: null,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onViewPrefsChange: NOOP,
        hasExternalIssues: false,
        hasLayerDim: true,
        hasPriorityDim: true,
        failCount: 28,
        compareChangedCount: 16,
        diagCount: 2,
        refreshing: false,
        onRefresh: NOOP,
        theme: 'light',
        onToggleTheme: NOOP,
        searchInputRef: { current: null },
      }),
    );

    expect(html).toContain('component: fix-gateway');
    expect(html).toContain('pj-chip inactive');
    expect(html).toContain('ti001');
  });

  // --------------------------------------------------------------------------
  // PD-DI-31 & PD-DI-32:
  // HttpProjectQualityApi propagates AbortSignal cancellation, preserves exact
  // 401 PortfolioAuthError & 403 PortfolioApiError, and shouldClearSnapshotOnError
  // clears protected UI state on 401/403 (but NOT transient 503).
  // --------------------------------------------------------------------------
  it('PD-DI-31 / PD-DI-32: HttpProjectQualityApi preserves 401/403 fail-closed errors, supports AbortSignal cancellation, and clears protected state on 401/403', async () => {
    const session = { getBearerToken: () => 'fake-token-never-logged', getLoginUrl: () => '/ui/#login' };

    // 401 -> PortfolioAuthError + clears protected state
    const api401 = new HttpProjectQualityApi({
      session,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
    });
    await expect(api401.getOverview('nick_personal')).rejects.toBeInstanceOf(PortfolioAuthError);

    // 403 -> PortfolioApiError(403) + shouldClearSnapshotOnError === true
    const api403 = new HttpProjectQualityApi({
      session,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'forbidden', message: 'Not assigned' }), { status: 403 }),
    });
    try {
      await api403.getOverview('superadmin_personal');
      expect.unreachable('Expected 403 rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(PortfolioApiError);
      expect((err as PortfolioApiError).httpStatus).toBe(403);
      expect(shouldClearSnapshotOnError(err)).toBe(true);
    }

    // Transient 503 -> shouldClearSnapshotOnError === false
    expect(shouldClearSnapshotOnError(new PortfolioApiError('http', 'Service Unavailable', 503))).toBe(false);

    // AbortSignal cancellation rejects cleanly when caller aborts (project switch / L3 Cancel)
    const ctrl = new AbortController();
    const apiAbort = new HttpProjectQualityApi({
      session,
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    });
    const pending = apiAbort.getOverview('nick_personal', { signal: ctrl.signal });
    ctrl.abort();
    await expect(pending).rejects.toThrow(/abort/i);
  });

  // --------------------------------------------------------------------------
  // Localization Integrity (en, zh-CN, zh-TW): zero raw `pj.*` message keys!
  // --------------------------------------------------------------------------
  it('renders ProjectChrome and OverviewWorkspace with zero raw pj.* message keys across en, zh-CN, and zh-TW', () => {
    const overview = makeOverviewDto({ configured: false });
    const [l6, l7, l8] = overview.launches;
    for (const loc of ['en', 'zh-CN', 'zh-TW'] as const) {
      const html = renderWithLocale(
        createElement(OverviewWorkspace, {
          overview,
          scope: overview.scopes[0],
          governedParity: null,
          currentRun: l8,
          currentBaseline: l7,
          anchorRun: l8,
          qualifiedCohortAsc: [l6, l7, l8],
          slicedQualifiedAsc: [l6, l7, l8],
          slicedDiagnostics: [],
          allScopeGaps: [],
          slicedGaps: [],
          analysis: makeAnalysisDto(l8, l7),
          analysisLoading: false,
          analysisError: null,
          onRetryAnalysis: NOOP,
          groupBy: 'component',
          shared: EMPTY_SHARED,
          onToggleSharedAttr: NOOP,
          onClearSharedDim: NOOP,
          brushRange: null,
          onBrushChange: NOOP,
          onSelectAnchor: NOOP,
          onSelectHeatmapCell: NOOP,
          onComparePair: NOOP,
          onJumpFailures: NOOP,
          onJumpStability: NOOP,
          onOpenCase: NOOP,
          onOpenDiagnostic: NOOP,
          onOpenGap: NOOP,
          viewPrefs: DEFAULT_VIEW_PREFS,
          onToggleHeatmapValues: NOOP,
          compView: 'summary',
          onCompViewChange: NOOP,
          historyMatrix: null,
          historyLoading: false,
          historyProgress: null,
          historyError: null,
          historyCanceled: false,
          onCancelHistory: NOOP,
          onRetryHistory: NOOP,
          historyDepth: 12,
          onHistoryDepthChange: NOOP,
        }),
        loc,
      );
      expect(html, `Raw pj.* key leaked in locale ${loc}`).not.toMatch(/\bpj\.[a-z]+\.[a-zA-Z0-9_]+\b/);
    }
  });

  // ==========================================================================
  // 0.4.3 Stabilization Regression Tests (ST-01 .. ST-04)
  // ==========================================================================

  it('ST-01 (0.4.3): renders 400-run adaptive dense timeline with sparse non-overlapping X-axis labels, bounded retrieval disclosure, observed-only copy, and honest empty active window', () => {
    const scope = makeScope({ id: 'obs:all', label: 'All observed runs', heterogeneous: true, launchCount: 400, qualifiedCount: 400 });
    const baseMs = Date.parse('2026-11-28T00:00:00.000Z');
    const runs400: ProjectLaunchSummary[] = Array.from({ length: 400 }, (_, i) => {
      // 398 runs between 20–25 days ago, 2 runs within last 14 days!
      const ageDays = i < 398 ? 25 - (i / 398) * 5 : 2 - (i - 398);
      const endIso = new Date(baseMs - ageDays * 86_400_000).toISOString();
      return makeLaunchSummary({
        launchId: 3691 + i,
        name: `launch-name-${i}`,
        scopeId: 'obs:all',
        startTime: endIso,
        endTime: endIso,
        counts: { total: 10, passed: i % 4 === 0 ? 8 : 10, failed: i % 4 === 0 ? 2 : 0, skipped: 0, other: 0 },
        passRate: i % 4 === 0 ? 0.8 : 1.0,
      });
    });

    // Verify 14d window selects ONLY the 2 recent runs while 30d & all select all 400!
    const sliced14d = sliceCohortByWindow({ qualifiedAsc: runs400, diagnosticsAsc: [], windowOpt: '14d', brushRange: null, nowMs: baseMs });
    const sliced30d = sliceCohortByWindow({ qualifiedAsc: runs400, diagnosticsAsc: [], windowOpt: '30d', brushRange: null, nowMs: baseMs });
    const slicedAll = sliceCohortByWindow({ qualifiedAsc: runs400, diagnosticsAsc: [], windowOpt: 'all', brushRange: null, nowMs: baseMs });
    expect(sliced14d.qualified).toHaveLength(2);
    expect(sliced30d.qualified).toHaveLength(400);
    expect(slicedAll.qualified).toHaveLength(400);

    const overview = makeOverviewDto({ project: 'superadmin_personal', configured: false, scope, launches: runs400 });
    overview.scanIncomplete = true;
    overview.totalAvailableLaunches = 4066;

    // 1) Dense 400-run render (`all` window): all 400 data-run-id nodes plotted, sparse X-axis labels (<= 16, NOT 400!), discloses 4,066 & Latest Observed Quality!
    const denseHtml = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope,
        governedParity: null,
        currentRun: runs400[399],
        currentBaseline: null,
        anchorRun: runs400[399],
        qualifiedCohortAsc: runs400,
        slicedQualifiedAsc: runs400,
        slicedDiagnostics: [],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: null,
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: '__SUITE__',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
        windowOpt: 'all',
        onWindowChange: NOOP,
      }),
    );
    const plottedNodes = denseHtml.match(/data-run-id="\d+"/g) ?? [];
    expect(plottedNodes).toHaveLength(400);
    const xAxisLabels = denseHtml.match(/y="147"[^>]*>[^<]+<\/text>/g) ?? [];
    expect(xAxisLabels.length).toBeGreaterThanOrEqual(2);
    expect(xAxisLabels.length).toBeLessThanOrEqual(16);
    expect(denseHtml).toContain('4,066');
    expect(denseHtml).toMatch(/Latest Observed Quality/i);

    // 2) Empty active window (`slicedQualifiedAsc = []` while `currentRun` still exists): shows widen actions & keeps Latest Observed Quality pinned!
    const emptyWinHtml = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope,
        governedParity: null,
        currentRun: runs400[399],
        currentBaseline: null,
        anchorRun: runs400[399],
        qualifiedCohortAsc: runs400,
        slicedQualifiedAsc: [],
        slicedDiagnostics: [],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: null,
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: '__SUITE__',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
        windowOpt: '14d',
        onWindowChange: NOOP,
      }),
    );
    expect(emptyWinHtml).toContain('#4090');
    expect(emptyWinHtml).toMatch(/Last 30 days/i);
    expect(emptyWinHtml).toMatch(/All retrieved/i);
  });

  it('ST-02 (0.4.3): paginates 0, 25, 100, 500, 2,000, and 5,000 items cleanly across Failures, Compare, Stability, and Overview (>25 groups) with global filter/sort before pagination and page-bounded HistoryStrip', () => {
    // 1) Boundary contract of paginateSlice across 0, 25, 100, 500, 2,000, 5,000 items
    for (const total of [0, 25, 100, 500, 2000, 5000]) {
      const arr = Array.from({ length: total }, (_, i) => i + 1);
      const p1 = paginateSlice(arr, 1, 50);
      expect(p1.totalItems).toBe(total);
      expect(p1.items.length).toBe(Math.min(50, total));
      if (total > 0) {
        // Out-of-range page clamps cleanly to last page, making final item (incl. #2,000 and #5,000) reachable!
        const pLast = paginateSlice(arr, 9999, 50);
        expect(pLast.page).toBe(Math.ceil(total / 50));
        expect(pLast.items[pLast.items.length - 1]).toBe(total);
        expect(pLast.endIndex).toBe(total);
      } else {
        expect(p1.startIndex).toBe(0);
        expect(p1.endIndex).toBe(0);
        expect(p1.totalPages).toBe(1);
      }
    }

    // 2) FailuresWorkspace with 5,000 failed items -> renders ONLY 50 rows & 50 HistoryStrips on page 1,
    //    AND global filter for item #4,999 finds it immediately on page 1!
    const overview = makeOverviewDto({ configured: false });
    const l8 = overview.launches[2];
    const items5000: EnrichedLeafItem[] = Array.from({ length: 5000 }, (_, idx) => ({
      itemId: 50000 + idx,
      uuid: `u-${idx}`,
      launchId: l8.launchId,
      name: `Scenario ${idx + 1}`,
      displayName: `Scenario ${idx + 1}`,
      type: 'STEP',
      status: 'FAILED',
      testCaseId: `tc-scale-${String(idx + 1).padStart(4, '0')}`,
      testCaseHash: 1000 + idx,
      codeRef: null,
      parameters: [],
      paramsLabel: '',
      pathItemIds: [],
      suitePath: 'scale-suite',
      startTime: '2026-11-27T04:00:00.000Z',
      endTime: '2026-11-27T04:00:05.000Z',
      finalDurationMs: 5000,
      priorAttemptsDurationMs: 0,
      cumulativeDurationMs: 5000,
      retryOverheadMs: 0,
      attemptCount: 1,
      hasRetries: false,
      firstAttemptStatus: 'FAILED',
      retryRecovered: false,
      retryExhausted: false,
      retries: [],
      attributes: { component: [idx === 4998 ? 'needle-comp' : 'bulk-comp'] },
      defect: { locator: 'ti001', typeRef: 'TO_INVESTIGATE', shortName: 'TI', longName: 'To Investigate', color: '#ffb743', comment: undefined, autoAnalyzed: false, externalIssues: [] },
      launchCardinality: 1,
      isAmbiguousInLaunch: false,
      lifecycle: 'passed_to_failed',
      lifecycleReason: 'P->F',
      consecutiveFailures: 1,
      observedHistoryRuns: 2,
      baselineItemId: 40000 + idx,
      baselineStatus: 'PASSED',
      baselineDurationMs: 4000,
      durDeltaMs: 1000,
      durDeltaWithheld: false,
      errorExcerpt: null,
      history: [
        { launchId: 4161, date: '2026-11-26', status: 'PASSED', itemId: 40000 + idx, durationMs: 4000, retryCount: 0, ambiguousCount: 1 },
        { launchId: 4162, date: '2026-11-27', status: 'FAILED', itemId: 50000 + idx, durationMs: 5000, retryCount: 0, ambiguousCount: 1 },
      ],
    }));
    const bigAnalysis = makeAnalysisDto(l8, overview.launches[1]);
    bigAnalysis.items = items5000;

    const fail5000Html = renderWithLocale(
      createElement(FailuresWorkspace, {
        overview,
        currentRun: l8,
        anchorRun: l8,
        analysis: bigAnalysis,
        loading: false,
        error: null,
        onRetry: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        local: EMPTY_FAILURES_LOCAL,
        onLocalChange: NOOP,
        onToggleSharedAttr: NOOP,
        onClearAnchor: NOOP,
        onOpenCase: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
      }),
    );
    expect(fail5000Html).toContain('Showing 1–50 of 5,000');
    expect(fail5000Html).toContain('Page 1 of 100');
    expect((fail5000Html.match(/class="pj-hist-strip"/g) ?? []).length).toBe(50);

    // Global filter finds item #4,999 BEFORE pagination!
    const failNeedleHtml = renderWithLocale(
      createElement(FailuresWorkspace, {
        overview,
        currentRun: l8,
        anchorRun: l8,
        analysis: bigAnalysis,
        loading: false,
        error: null,
        onRetry: NOOP,
        groupBy: 'component',
        shared: { attrs: {}, q: 'tc-scale-4999' },
        local: EMPTY_FAILURES_LOCAL,
        onLocalChange: NOOP,
        onToggleSharedAttr: NOOP,
        onClearAnchor: NOOP,
        onOpenCase: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
      }),
    );
    expect(failNeedleHtml).toContain('tc-scale-4999');
    expect(failNeedleHtml).toContain('Showing 1 of 5,000');
    expect((failNeedleHtml.match(/<tr class="clickable"/g) ?? []).length).toBe(1);

    // 3) CompareWorkspace with 500 rows: paginates 50 rows while 3x3 matrix stays 500 (page-independent)!
    const cmpRows500: CompareDiffRow[] = Array.from({ length: 500 }, (_, i) => ({
      rowId: `r-${i}`,
      isUniqueMatch: true,
      transitionKey: 'PASSED->FAILED',
      category: 'passed_to_failed',
      categoryLabel: 'Passed → Failed',
      testCaseId: `cmp-${i + 1}`,
      testCaseHash: 2000 + i,
      matchBasis: `Exact unique native testCaseId (cmp-${i + 1})`,
      hashOnlyDiagnostic: false,
      displayName: `Compare Case ${i + 1}`,
      name: `Compare Case ${i + 1}`,
      suitePath: 'suite',
      attributes: {},
      baseItems: [],
      candItems: [],
      durDeltaMs: 100,
      durDeltaWithheld: false,
    }));
    const cmp500: CompareDto = {
      collectedAt: '2026-11-28T06:00:00.000Z',
      project: 'nick_personal',
      baseline: overview.launches[1],
      candidate: l8,
      baselineCheck: bigAnalysis.reconciliation,
      candidateCheck: bigAnalysis.reconciliation,
      eligibility: bigAnalysis.eligibility,
      confidence: {
        uniqueMatchedCount: 500,
        ambiguousGroupCount: 0,
        ambiguousBaseRecords: 0,
        ambiguousCandRecords: 0,
        missingIdentityBase: 0,
        missingIdentityCand: 0,
        hashOnlyDiagnosticPairs: 0,
        hashCollisionPairsSeparated: 0,
        candidateOnlyCount: 0,
        baselineOnlyCount: 0,
        unobservedIncompleteCount: 0,
      },
      matrix: {
        PASSED: { PASSED: 0, FAILED: 500, SKIPPED: 0 },
        FAILED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
        SKIPPED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
      },
      dimensions: [],
      rows: cmpRows500,
      warnings: [],
    };
    const cmpHtml = renderWithLocale(
      createElement(CompareWorkspace, {
        overview,
        activeScope: overview.scopes[0],
        scopes: overview.scopes,
        compareState: { ...EMPTY_COMPARE_LOCAL, baseId: overview.launches[1].launchId, candId: l8.launchId },
        onCompareStateChange: NOOP,
        onSelectPairWithScope: NOOP,
        compareDto: cmp500,
        loading: false,
        error: null,
        onRetry: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onOpenDiffCase: NOOP,
      }),
    );
    expect(cmpHtml).toContain('Showing 1–50 of 500');
    expect(cmpHtml).toContain('Page 1 of 10');
    expect(cmpHtml).toContain('PASSED → FAILED: 500');

    // 4) StabilityWorkspace with 100 flaky & timing-regressed rows -> paginates 25/page (Page 1 of 4) & bounds HistoryStrip to 25!
    const stabCases100: StabilityCaseRow[] = Array.from({ length: 100 }, (_, i) => ({
      testCaseId: `st-${i + 1}`,
      displayName: `Flaky ${i + 1}`,
      name: `Flaky ${i + 1}`,
      suitePath: 'suite',
      attributes: {},
      observations: 8,
      ambiguousRuns: 0,
      flips: 4,
      isFlakyCandidate: true,
      insufficientHistory: false,
      anchorItemId: 60000 + i,
      anchorPathItemIds: [],
      anchorStatus: 'PASSED',
      anchorFinalDurationMs: 35_000,
      anchorCumulativeDurationMs: 35_000,
      anchorRetryOverheadMs: 0,
      anchorAttemptCount: 1,
      anchorRetryRecovered: false,
      anchorRetryExhausted: false,
      anchorFirstAttemptStatus: 'PASSED',
      cohortRetryRecoveredRuns: 0,
      cohortRetryExhaustedRuns: 0,
      cohortTotalRetryOverheadMs: 0,
      medianFinalDurationMs: 5_000,
      durationSamples: 8,
      durationDeltaMs: 30_000,
      durationRatio: 7,
      isDurationRegressed: true,
      history: [{ launchId: 4162, date: '2026-11-27', status: 'PASSED', itemId: 60000 + i, durationMs: 35_000, retryCount: 0, ambiguousCount: 1 }],
    }));
    const stab100: StabilityDto = {
      collectedAt: '2026-11-28T06:00:00.000Z',
      project: 'nick_personal',
      anchorLaunchId: l8.launchId,
      requestedLaunchIds: [l8.launchId],
      loadedLaunchIds: [l8.launchId],
      qualifiedRunsAnalyzed: 8,
      minObservationsRequired: 5,
      partialCohort: false,
      partialLaunchIds: [],
      dimensions: [],
      launchDurations: [{ launchId: l8.launchId, name: l8.name, date: '2026-11-27', wallClockDurationMs: 1_500_000, sumFinalAttemptMs: 3_500_000, sumCumulativeAttemptMs: 3_500_000, retryOverheadMs: 0, totalCases: 100, failedCases: 0 }],
      medianLaunchWallClockMs: 1_500_000,
      cases: stabCases100,
      missingIdExcludedCount: 0,
      ambiguousExcludedCount: 0,
      warnings: [],
    };
    const stabHtml = renderWithLocale(
      createElement(StabilityWorkspace, {
        overview,
        anchorRun: l8,
        slicedDiagnostics: [],
        slicedGaps: [],
        stabilityDto: stab100,
        loading: false,
        progress: null,
        error: null,
        canceled: false,
        depth: 12,
        onDepthChange: NOOP,
        onCancel: NOOP,
        onRetry: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onSelectAnchor: NOOP,
        onOpenCaseById: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
      }),
    );
    expect(stabHtml).toContain('Showing 1–25 of 100');
    expect(stabHtml).toContain('Page 1 of 4');
    expect((stabHtml.match(/class="pj-hist-strip"/g) ?? []).length).toBe(25);

    // 5) Overview Component Summary with 35 (> 25) attribute groups -> paginates 25/page (Page 1 of 2)!
    const wideAnalysis = makeAnalysisDto(l8, overview.launches[1]);
    wideAnalysis.groupsByDimension.component.rows = Array.from({ length: 35 }, (_, i) => ({
      key: `comp-${String(i + 1).padStart(2, '0')}`,
      label: `comp-${String(i + 1).padStart(2, '0')}`,
      isUnattributed: false,
      total: 10,
      passed: 9,
      failed: 1,
      skipped: 0,
      interrupted: 0,
      passRate: 0.9,
      deltaPp: -1,
      regressed: 1,
      reintroduced: 0,
      persistent: 0,
      candidateOnly: 0,
      recovered: 0,
      unknownHistory: 0,
      ambiguous: 0,
      retryRecovered: 0,
      retryExhausted: 0,
      failedDefects: { TI: 1 },
    }));
    const wideOvHtml = renderWithLocale(
      createElement(OverviewWorkspace, {
        overview,
        scope: overview.scopes[0],
        governedParity: null,
        currentRun: l8,
        currentBaseline: overview.launches[1],
        anchorRun: l8,
        qualifiedCohortAsc: overview.launches,
        slicedQualifiedAsc: overview.launches,
        slicedDiagnostics: [],
        allScopeGaps: [],
        slicedGaps: [],
        analysis: wideAnalysis,
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: NOOP,
        groupBy: 'component',
        shared: EMPTY_SHARED,
        onToggleSharedAttr: NOOP,
        onClearSharedDim: NOOP,
        brushRange: null,
        onBrushChange: NOOP,
        onSelectAnchor: NOOP,
        onSelectHeatmapCell: NOOP,
        onComparePair: NOOP,
        onJumpFailures: NOOP,
        onJumpStability: NOOP,
        onOpenCase: NOOP,
        onOpenDiagnostic: NOOP,
        onOpenGap: NOOP,
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: NOOP,
        compView: 'summary',
        onCompViewChange: NOOP,
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: NOOP,
        onRetryHistory: NOOP,
        historyDepth: 12,
        onHistoryDepthChange: NOOP,
      }),
    );
    expect(wideOvHtml).toContain('Showing 1–25 of 35');
    expect(wideOvHtml).toContain('Page 1 of 2');
  });

  it('ST-03 & ST-04 (0.4.3): renders .pj-project-select across assigned projects, preserves ViewPreferences, and parses atomic project+mode hash routes cleanly', () => {
    const overview = makeOverviewDto({ project: 'clearing', configured: true });
    overview.viewer.assignedProjects = ['clearing', 'nick_personal', 'risk', 'trading'];
    const chromeHtml = renderWithLocale(
      createElement(ProjectChrome, {
        project: 'clearing',
        overview,
        mode: 'overview',
        onModeChange: NOOP,
        onProjectSwitch: NOOP,
        scopes: overview.scopes,
        scopeId: overview.defaultScopeId,
        onScopeChange: NOOP,
        windowOpt: '14d',
        onWindowChange: NOOP,
        dimensions: [],
        groupBy: '__SUITE__',
        onGroupByChange: NOOP,
        shared: EMPTY_SHARED,
        onSearchChange: NOOP,
        onRemoveSharedAttr: NOOP,
        onClearShared: NOOP,
        anchorLaunchId: null,
        currentLaunchId: 4202,
        onClearAnchor: NOOP,
        brushRange: null,
        onClearBrush: NOOP,
        failuresLocal: EMPTY_FAILURES_LOCAL,
        compareCandId: null,
        viewPrefs: { ...DEFAULT_VIEW_PREFS, tableDensity: 'comfortable' },
        onViewPrefsChange: NOOP,
        hasExternalIssues: false,
        hasLayerDim: false,
        hasPriorityDim: false,
        failCount: 0,
        compareChangedCount: 2,
        diagCount: 0,
        refreshing: false,
        onRefresh: NOOP,
        theme: 'dark',
        onToggleTheme: NOOP,
        searchInputRef: { current: null },
      }),
    );
    expect(chromeHtml).toContain('class="pj-project-select"');
    expect(chromeHtml).toContain('value="clearing"');
    expect(chromeHtml).toContain('value="risk"');
    expect(chromeHtml).toContain('value="trading"');

    // ViewPreferences persistence across project switch
    const memStore = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => { memStore.set(k, v); },
    };
    saveViewPreferences({ ...DEFAULT_VIEW_PREFS, tableDensity: 'comfortable' }, fakeStorage);
    expect(loadViewPreferences(fakeStorage).tableDensity).toBe('comfortable');

    // ST-04 (UX-12/UX-13): atomic project + mode route parsing & serialization
    const parsed = parseHash('#/project/clearing/compare?base=4201&cand=4202');
    expect(parsed.view).toBe('project');
    if (parsed.view === 'project') {
      expect(parsed.project).toBe('clearing');
      expect(parsed.mode).toBe('compare');
      expect(parsed.params.get('base')).toBe('4201');
    }
    expect(projectHref('clearing', 'compare', { base: '4201' })).toBe('#/project/clearing/compare?base=4201');
  });
});
