/**
 * Quality Intelligence Suite V1.1 — Independent Functional Acceptance & Regression Suite (`PL-01`–`PL-11`).
 *
 * Authored independently by Agent B (Independent Test Agent).
 * Additive suite — zero V1.0 assertions modified or weakened.
 * Pure browser-safe TypeScript (no Node built-ins) so `tsc --noEmit` & Vite/Docker builds stay clean.
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  CompareDiffRow,
  CompareDto,
  EnrichedLeafItem,
  GovernedStreamParity,
  ItemEvidenceDto,
  LaunchAnalysisDto,
  LaunchReconciliationCheck,
  ProjectLaunchSummary,
  ProjectOverviewDto,
  ProjectScopeOption,
  ReportingGapInfo,
  StabilityCaseRow,
  StabilityDto,
} from '../domain/projectTypes';
import type { PortfolioSnapshot, RpLaunch, StreamConfig } from '../domain/types';
import { evaluateStream } from '../domain/rules';
import { summarizeProjects } from '../domain/projects';
import { activateLocale, type AppLocale } from '../i18n/intl';
import { I18nProvider } from '../i18n/provider';
import { ProjectPanel } from '../components/ProjectPanel';
import { ManagementAttention } from '../components/portfolio';
import { StreamView } from '../views/StreamView';
import { CompareWorkspace } from '../project/components/CompareWorkspace';
import { EvidenceInspector } from '../project/components/EvidenceInspector';
import { FailuresWorkspace, HistoryStrip } from '../project/components/FailuresWorkspace';
import { OverviewWorkspace } from '../project/components/OverviewWorkspace';
import { StabilityWorkspace } from '../project/components/StabilityWorkspace';
import {
  DEFAULT_VIEW_PREFS,
  EMPTY_COMPARE_LOCAL,
  EMPTY_FAILURES_LOCAL,
  hasDistinctRawName,
  paginateSlice,
  parseSharedFromParams,
  serializeContextParams,
  type SharedFilters,
} from '../project/state';
import { parseHash } from '../state/route';

const NOW = new Date('2026-11-28T06:00:00.000Z');
const RP_UI = 'http://rp-test.local/ui/';

function renderHtml(el: ReactElement, locale: AppLocale = 'en'): string {
  activateLocale(locale);
  return renderToStaticMarkup(createElement(I18nProvider, { children: el }));
}

function assertNoRawI18nKeys(html: string): void {
  const plain = html.replace(/<[^>]+>/g, ' ');
  const leaks = plain.match(/\b(?:pj|pf|cx|exec|mgmt)\.[a-z0-9_.-]+/gi) ?? [];
  expect(leaks).toEqual([]);
}

function makeLaunch(overrides: Partial<ProjectLaunchSummary> & { launchId: number }): ProjectLaunchSummary {
  const passed = overrides.counts?.passed ?? 90;
  const failed = overrides.counts?.failed ?? 10;
  const skipped = overrides.counts?.skipped ?? 0;
  const total = overrides.counts?.total ?? passed + failed + skipped;
  return {
    uuid: `u-${overrides.launchId}`,
    name: `launch-${overrides.launchId}`,
    number: 1,
    status: failed > 0 ? 'FAILED' : 'PASSED',
    mode: 'DEFAULT',
    startTime: '2026-11-27T04:00:00.000Z',
    endTime: '2026-11-27T04:20:00.000Z',
    wallClockDurationMs: 1_200_000,
    counts: { total, passed, failed, skipped, other: 0 },
    passRate: total > 0 ? passed / total : null,
    nativeDefects: { to_investigate: failed, product_bug: 0, automation_bug: 0, system_issue: 0, no_defect: 0 },
    attributes: [],
    scopeId: 'stream:var-engine-regression-sit',
    streamId: 'var-engine-regression-sit',
    streamAttr: 'var-engine',
    build: null,
    runType: 'regression',
    env: 'sit',
    declaredScope: 'full',
    qualified: true,
    diagnosticKind: null,
    excludedReason: null,
    hasRetries: false,
    rerun: false,
    ...overrides,
  };
}

function makeReconciliation(counts: ProjectLaunchSummary['counts']): LaunchReconciliationCheck {
  return {
    paginationComplete: true,
    pagesFetched: 1,
    totalPages: 1,
    distinctLeafCount: counts.total,
    expectedTotal: counts.total,
    leafCounts: { passed: counts.passed, failed: counts.failed, skipped: counts.skipped, interrupted: 0, other: 0 },
    nativeCounts: counts,
    interruptedFoldedIntoFailed: 0,
    skippedWithAutoTi: 0,
    reconciled: true,
    warnings: [],
  };
}

function makeScope(overrides: Partial<ProjectScopeOption> = {}): ProjectScopeOption {
  return {
    id: 'stream:var-engine-regression-sit',
    kind: 'governed',
    label: 'VaR engine regression · SIT',
    streamId: 'var-engine-regression-sit',
    env: 'sit',
    runType: 'regression',
    declaredScope: 'full',
    cadenceConfigured: true,
    cadenceMinutes: 1440,
    graceMinutes: 120,
    criticalPassRate: 0.9,
    attentionDropPp: 2,
    scopeTolerance: 0.1,
    launchCount: 4,
    qualifiedCount: 4,
    ...overrides,
  };
}

function makeOverview(opts: {
  project?: string;
  scope?: ProjectScopeOption;
  launches?: ProjectLaunchSummary[];
  parity?: GovernedStreamParity[];
  gaps?: Record<string, ReportingGapInfo[]>;
}): ProjectOverviewDto {
  const scope = opts.scope ?? makeScope();
  const launches = opts.launches ?? [
    makeLaunch({ launchId: 4207, endTime: '2026-11-27T04:00:00.000Z', counts: { total: 25, passed: 24, failed: 1, skipped: 0, other: 0 }, passRate: 24 / 25 }),
    makeLaunch({ launchId: 4208, endTime: '2026-11-28T04:00:00.000Z', counts: { total: 25, passed: 21, failed: 4, skipped: 0, other: 0 }, passRate: 21 / 25 }),
  ];
  return {
    collectedAt: NOW.toISOString(),
    rpBaseUrl: RP_UI,
    rpVersion: '5.15.6',
    project: opts.project ?? 'risk',
    viewer: {
      login: 'nick',
      displayName: 'Nick',
      assignedProjects: ['clearing', 'risk', 'trading', 'nick_personal'],
      governedProjects: ['clearing', 'risk', 'trading'],
    },
    governance: { configured: Boolean(scope.cadenceConfigured), streams: opts.parity ?? [] },
    defectSubtypes: {
      pb001: { locator: 'pb001', typeRef: 'PRODUCT_BUG', longName: 'Product Bug', shortName: 'PB', color: '#e53935' },
      ti001: { locator: 'ti001', typeRef: 'TO_INVESTIGATE', longName: 'To Investigate', shortName: 'TI', color: '#ffb74d' },
    },
    scopes: [scope],
    defaultScopeId: scope.id,
    launches,
    runningLaunches: [],
    gapsByScope: opts.gaps ?? {},
    scanIncomplete: false,
    warnings: [],
  };
}

function makeLeafItem(overrides: Partial<EnrichedLeafItem> & { itemId: number }): EnrichedLeafItem {
  const id = overrides.itemId;
  return {
    uuid: `item-${id}`,
    launchId: 4208,
    name: 'VaR Monte Carlo convergence',
    displayName: 'VaR Monte Carlo convergence',
    parameters: [],
    paramsLabel: '',
    type: 'STEP',
    status: 'FAILED',
    startTime: '2026-11-28T04:00:00.000Z',
    endTime: '2026-11-28T04:00:08.000Z',
    finalDurationMs: 8000,
    priorAttemptsDurationMs: 0,
    cumulativeDurationMs: 8000,
    retryOverheadMs: 0,
    attemptCount: 1,
    hasRetries: false,
    firstAttemptStatus: 'FAILED',
    retries: [],
    retryRecovered: false,
    retryExhausted: false,
    testCaseId: `tc-${id}`,
    testCaseHash: 1000 + id,
    codeRef: 'com.acme.RiskSpec#test',
    isAmbiguousInLaunch: false,
    launchCardinality: 1,
    suitePath: 'risk/var',
    pathItemIds: [1, 2],
    attributes: { component: ['monte-carlo'] },
    defect: {
      locator: 'ti001',
      typeRef: 'TO_INVESTIGATE',
      shortName: 'TI',
      longName: 'To Investigate',
      color: '#ffb74d',
      autoAnalyzed: false,
      externalIssues: [],
    },
    errorExcerpt: 'AssertionError: VaR breach 0.042 > 0.030',
    lifecycle: 'reintroduced',
    lifecycleReason: 'Previously failed in cohort, passed in baseline, failed again in anchor',
    baselineItemId: 101,
    baselineStatus: 'PASSED',
    baselineDurationMs: 4000,
    durDeltaMs: 4000,
    durDeltaWithheld: false,
    consecutiveFailures: 1,
    observedHistoryRuns: 3,
    history: [
      { launchId: 4206, date: '2026-11-26', status: 'FAILED', retryCount: 0, itemId: 100, durationMs: 4000, ambiguousCount: 0 },
      { launchId: 4207, date: '2026-11-27', status: 'PASSED', retryCount: 0, itemId: 101, durationMs: 4000, ambiguousCount: 0 },
      { launchId: 4208, date: '2026-11-28', status: 'FAILED', retryCount: 0, itemId: id, durationMs: 8000, ambiguousCount: 0 },
    ],
    ...overrides,
  };
}

function makeAnalysis(opts: {
  anchor: ProjectLaunchSummary;
  baseline: ProjectLaunchSummary | null;
  items: EnrichedLeafItem[];
}): LaunchAnalysisDto {
  const failedItems = opts.items.filter((i) => i.status === 'FAILED');
  return {
    collectedAt: NOW.toISOString(),
    project: 'risk',
    launch: opts.anchor,
    baseline: opts.baseline,
    eligibility: {
      status: opts.baseline ? 'eligible' : 'ineligible',
      allowOfficialDelta: Boolean(opts.baseline),
      title: opts.baseline ? 'Comparable pair' : 'No comparable baseline',
      reason: opts.baseline ? 'Matched scope within tolerance' : 'No baseline available',
      volumeDeltaPct: opts.baseline ? 0 : null,
      isIncompleteCandidate: false,
      isIncompleteBaseline: false,
      isCrossScope: false,
      officialDeltaPp:
        opts.baseline && opts.anchor.passRate !== null && opts.baseline.passRate !== null
          ? Math.round((opts.anchor.passRate - opts.baseline.passRate) * 10000) / 100
          : null,
    },
    reconciliation: makeReconciliation(opts.anchor.counts),
    baselineReconciliation: opts.baseline ? makeReconciliation(opts.baseline.counts) : null,
    retrySummary: {
      retriedCases: 0,
      retryRecovered: 0,
      retryExhausted: 0,
      firstAttemptPassed: opts.anchor.counts.passed,
      firstAttemptPassRate: opts.anchor.passRate,
      finalPassRate: opts.anchor.passRate,
      totalRetryOverheadMs: 0,
      sumFinalAttemptMs: 8000 * opts.items.length,
      sumCumulativeAttemptMs: 8000 * opts.items.length,
    },
    failedTriage: {
      totalFailedLeaves: failedItems.length,
      investigatedCount: 0,
      toInvestigateCount: failedItems.length,
      unclassifiedCount: 0,
      skippedAutoTiCount: 0,
      byCategory: {
        TO_INVESTIGATE: failedItems.length,
        PRODUCT_BUG: 0,
        AUTOMATION_BUG: 0,
        SYSTEM_ISSUE: 0,
        NO_DEFECT: 0,
        UNCLASSIFIED: 0,
      },
      bySubtype: failedItems.length > 0
        ? [{ locator: 'ti001', typeRef: 'TO_INVESTIGATE', shortName: 'TI', longName: 'To Investigate', color: '#ffb74d', count: failedItems.length }]
        : [],
    },
    dimensions: [
      { key: 'component', label: 'component', coveragePct: 100, distinctAttributed: opts.items.length, distinctUnattributed: 0, overlappingItems: 0, totalDistinct: opts.items.length, values: ['monte-carlo'] },
      { key: '__SUITE__', label: 'Suite Path', coveragePct: 100, distinctAttributed: opts.items.length, distinctUnattributed: 0, overlappingItems: 0, totalDistinct: opts.items.length, values: ['risk/var'] },
    ],
    defaultGroupBy: 'component',
    groupsByDimension: {
      component: {
        dimension: 'component',
        distinctAttributed: opts.items.length,
        distinctUnattributed: 0,
        overlappingItems: 0,
        bucketSum: opts.items.length,
        totalDistinct: opts.items.length,
        rows: [
          {
            key: 'monte-carlo',
            label: 'monte-carlo',
            isUnattributed: false,
            total: opts.items.length,
            passed: opts.items.filter((i) => i.status === 'PASSED').length,
            failed: failedItems.length,
            skipped: opts.items.filter((i) => i.status === 'SKIPPED').length,
            interrupted: 0,
            passRate: 0.84,
            deltaPp: opts.baseline ? -12 : null,
            regressed: opts.items.filter((i) => i.lifecycle === 'passed_to_failed').length,
            reintroduced: opts.items.filter((i) => i.lifecycle === 'reintroduced').length,
            persistent: opts.items.filter((i) => i.lifecycle === 'persistent').length,
            candidateOnly: 0,
            recovered: opts.items.filter((i) => i.lifecycle === 'recovered').length,
            unknownHistory: 0,
            ambiguous: 0,
            retryRecovered: 0,
            retryExhausted: 0,
            failedDefects: { TI: failedItems.length },
          },
        ],
      },
    },
    items: opts.items,
    hasExternalIssues: false,
    hasRetries: false,
    historyCohortSize: 4,
    warnings: [],
  };
}

function makePortfolioSnapshotForPL01(): PortfolioSnapshot {
  const mkRpLaunch = (
    id: number,
    status: RpLaunch['status'],
    stream: string,
    env: string,
    passed: number,
    failed: number,
    endIso: string,
  ): RpLaunch => ({
    id,
    uuid: `l-${id}`,
    name: `${stream}-${id}`,
    number: id,
    status,
    mode: 'DEFAULT',
    rerun: false,
    hasRetries: false,
    startTime: endIso,
    endTime: endIso,
    attributes: [
      { key: 'stream', value: stream },
      { key: 'env', value: env },
      { key: 'pf.run_type', value: 'regression' },
      { key: 'scope', value: 'full' },
    ],
    statistics: {
      executions: { total: passed + failed, passed, failed, skipped: 0 },
      defects: { to_investigate: { total: failed } },
    },
  });

  const cfgFix: StreamConfig = {
    id: 'fix-gateway-conformance-uat',
    project: 'trading',
    team: 'Trading',
    name: 'FIX gateway conformance',
    environment: 'UAT',
    match: { stream: 'fix-gateway', env: 'uat' },
    allowedRunTypes: ['regression'],
    excludeRunTypes: ['adhoc', 'debug'],
    scopeKey: 'scope',
    cadenceMinutes: 1440,
    graceMinutes: 120,
    criticalPassRate: 0.9,
    attentionDropPp: 2,
    scopeTolerance: 0.1,
  };
  const cfgOms: StreamConfig = {
    ...cfgFix,
    id: 'oms-core-regression-sit',
    name: 'OMS core regression',
    environment: 'SIT',
    match: { stream: 'oms-core', env: 'sit' },
  };
  const cfgVar: StreamConfig = {
    ...cfgFix,
    id: 'var-engine-regression-sit',
    project: 'risk',
    team: 'Risk',
    name: 'VaR engine regression',
    environment: 'SIT',
    match: { stream: 'var-engine', env: 'sit' },
  };
  const cfgCcd: StreamConfig = {
    ...cfgFix,
    id: 'ccd-regression-sit',
    project: 'clearing',
    team: 'Clearing',
    name: 'CCD regression',
    environment: 'SIT',
    match: { stream: 'ccd', env: 'sit' },
  };

  const evalOpts = { rpVersion: '5.15.6', source: 'live' };
  const sFix = evaluateStream(
    cfgFix,
    [
      mkRpLaunch(4216, 'INTERRUPTED', 'fix-gateway', 'uat', 13, 0, '2026-11-28T05:00:00.000Z'),
      mkRpLaunch(4215, 'PASSED', 'fix-gateway', 'uat', 20, 0, '2026-11-27T05:00:00.000Z'),
    ],
    NOW,
    evalOpts,
  );
  const sOms = evaluateStream(
    cfgOms,
    [mkRpLaunch(4212, 'PASSED', 'oms-core', 'sit', 20, 0, '2026-11-28T05:00:00.000Z')],
    NOW,
    evalOpts,
  );
  const sVar = evaluateStream(
    cfgVar,
    [
      mkRpLaunch(4208, 'FAILED', 'var-engine', 'sit', 21, 4, '2026-11-28T05:00:00.000Z'),
      mkRpLaunch(4207, 'FAILED', 'var-engine', 'sit', 24, 1, '2026-11-27T05:00:00.000Z'),
    ],
    NOW,
    evalOpts,
  );
  const sCcd = evaluateStream(
    cfgCcd,
    [mkRpLaunch(4202, 'PASSED', 'ccd', 'sit', 20, 0, '2026-11-28T05:00:00.000Z')],
    NOW,
    evalOpts,
  );

  return {
    collectedAt: NOW,
    rpBaseUrl: RP_UI,
    rpVersion: '5.15.6',
    dataSource: 'live',
    viewer: { login: 'nick', displayName: 'Nick', projects: ['clearing', 'risk', 'trading'] },
    streams: [sFix, sOms, sVar, sCcd],
  };
}

describe('Quality Intelligence Suite V1.1 — Independent Functional Verification (PL-01..PL-11)', () => {
  beforeEach(() => {
    activateLocale('en');
  });

  it('PL-01 [CP-01] + VC-UX-02: ProjectPanel & StreamView emit exact stream-scoped deep links (+ diag when incomplete) with single arrow and preserve project-wide & RP links', () => {
    const snap = makePortfolioSnapshotForPL01();
    const projects = summarizeProjects(snap.streams);
    const trading = projects.find((p) => p.project === 'trading')!;
    const risk = projects.find((p) => p.project === 'risk')!;

    // 1. trading ProjectPanel primary CTA targets interrupted FIX gateway UAT + diag=4216
    const panelHtml = renderHtml(
      createElement(ProjectPanel, { p: trading, snapshot: snap, now: NOW, modal: false, onClose: () => {} }),
    );
    expect(panelHtml).toContain('data-testid="panel-investigate-primary-stream"');
    expect(panelHtml).toContain('#/project/trading/overview?scope=stream%3Afix-gateway-conformance-uat&amp;diag=4216');
    expect(panelHtml).toContain('Investigate FIX gateway conformance · UAT');
    // VC-UX-02: never emit doubled arrows on drawer footer links
    expect(panelHtml).not.toContain('→ →');
    // Preserves secondary project-wide link and native RP partial-run link
    expect(panelHtml).toContain('data-testid="panel-open-project-wide"');
    expect(panelHtml).toContain('href="#/project/trading/overview"');
    expect(panelHtml).toContain('/launches/all/4216');
    assertNoRawI18nKeys(panelHtml);

    // 2. risk StreamView CTA targets VaR SIT cleanly WITHOUT diag param (completed run)
    const svHtml = renderHtml(
      createElement(StreamView, {
        snapshot: snap,
        project: 'risk',
        streamId: 'var-engine-regression-sit',
        params: new URLSearchParams(),
        now: NOW,
        backHref: '#/',
        onRetry: () => {},
        retrying: false,
      }),
    );
    expect(svHtml).toContain('data-testid="streamview-investigate-link"');
    expect(svHtml).toContain('href="#/project/risk/overview?scope=stream%3Avar-engine-regression-sit"');
    expect(svHtml).not.toContain('diag=');
    assertNoRawI18nKeys(svHtml);

    // 3. parseHash & shared filter round-trip preserve scope, diag, and shared filters
    const parsed = parseHash('#/project/trading/overview?scope=stream%3Afix-gateway-conformance-uat&diag=4216');
    expect(parsed.view).toBe('project');
    if (parsed.view === 'project') {
      expect(parsed.project).toBe('trading');
      expect(parsed.mode).toBe('overview');
      expect(parsed.params.get('scope')).toBe('stream:fix-gateway-conformance-uat');
      expect(parsed.params.get('diag')).toBe('4216');
    }
    const serialized = serializeContextParams({
      scopeId: 'stream:var-engine-regression-sit',
      windowOpt: '14d',
      groupBy: 'component',
      anchorLaunchId: null,
      shared: { attrs: { component: ['monte-carlo'] }, q: '' },
      compareBaseId: 4119,
      compareCandId: 4208,
    });
    expect(serialized.f).toBe('component=monte-carlo');
    const restored = parseSharedFromParams(new URLSearchParams(serialized));
    expect(restored.attrs.component).toEqual(['monte-carlo']);

    // 4. ManagementAttention displays calm on-track footer summary when <2 remainder issues
    const mgmtHtml = renderHtml(
      createElement(ManagementAttention, {
        projects,
        totalInPortfolio: projects.length,
        snapshot: snap,
        inTable: new Set(projects.map((p) => p.project)),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(mgmtHtml).toContain('data-testid="next-ontrack-summary"');
    expect(mgmtHtml).toContain('clearing');
    assertNoRawI18nKeys(mgmtHtml);
    expect(risk.status).toBe('attention');
  });

  it('PL-02 [CP-02] + UX-14(a): renders all 5 evidence freshness states accurately with matching Timeline [C]/[L] pins and honest no-baseline subtitle', () => {
    const baseProps = (
      ov: ProjectOverviewDto,
      sc: ProjectScopeOption,
      parity: GovernedStreamParity | null,
      runs: ProjectLaunchSummary[],
      analysis: LaunchAnalysisDto | null,
      diagnostics: ProjectLaunchSummary[] = [],
    ) => ({
      overview: ov,
      scope: sc,
      governedParity: parity,
      currentRun: runs.length > 0 ? runs[runs.length - 1] : null,
      currentBaseline: runs.length > 1 ? runs[runs.length - 2] : null,
      anchorRun: runs.length > 0 ? runs[runs.length - 1] : null,
      qualifiedCohortAsc: runs,
      windowQualifiedAsc: runs,
      slicedQualifiedAsc: runs,
      slicedDiagnostics: diagnostics,
      allScopeGaps: [],
      windowGaps: [],
      slicedGaps: [],
      windowOpt: '14d' as const,
      analysis,
      analysisLoading: false,
      analysisError: null,
      onRetryAnalysis: () => {},
      groupBy: 'component',
      shared: { attrs: {}, q: '' } as SharedFilters,
      onToggleSharedAttr: () => {},
      onClearSharedDim: () => {},
      brushRange: null,
      onBrushChange: () => {},
      onSelectAnchor: () => {},
      onSelectHeatmapCell: () => {},
      onComparePair: () => {},
      onJumpFailures: () => {},
      onJumpStability: () => {},
      onOpenCase: () => {},
      onOpenDiagnostic: () => {},
      onOpenGap: () => {},
      viewPrefs: DEFAULT_VIEW_PREFS,
      onToggleHeatmapValues: () => {},
      compView: 'summary' as const,
      onCompViewChange: () => {},
      historyMatrix: null,
      historyLoading: false,
      historyProgress: null,
      historyError: null,
      historyCanceled: false,
      onCancelHistory: () => {},
      onRetryHistory: () => {},
      historyDepth: 8,
      onHistoryDepthChange: () => {},
    });

    const sc1 = makeScope();
    const r4207 = makeLaunch({ launchId: 4207, counts: { total: 25, passed: 24, failed: 1, skipped: 0, other: 0 }, passRate: 0.96 });
    const r4208 = makeLaunch({ launchId: 4208, counts: { total: 25, passed: 21, failed: 4, skipped: 0, other: 0 }, passRate: 0.84 });
    const ov1 = makeOverview({ scope: sc1, launches: [r4207, r4208] });
    const p1: GovernedStreamParity = {
      streamId: sc1.streamId!,
      name: 'VaR engine regression',
      environment: 'SIT',
      team: 'Risk',
      healthState: 'Critical',
      reportingCoverage: 'counted',
      executionSignal: null,
      latestLaunchId: 4208,
      latestStatus: 'FAILED',
      latestFinishedAt: '2026-11-28T04:20:00.000Z',
      latestPassRate: 0.84,
      latestCounts: r4208.counts,
      previousLaunchId: 4207,
      previousPassRate: 0.96,
      changePp: -12,
      changeConfidence: 'normal',
      criticalPassRate: 0.9,
      cadenceMinutes: 1440,
      graceMinutes: 120,
      freshnessState: 'fresh',
      ageMinutes: 30,
      excludedCount: 0,
      runningLaunchId: null,
      scanIncomplete: false,
    };

    // State 1: Fresh counted governed -> "Current Qualified Quality" + [C]
    const h1 = renderHtml(createElement(OverviewWorkspace, baseProps(ov1, sc1, p1, [r4207, r4208], makeAnalysis({ anchor: r4208, baseline: r4207, items: [] }))));
    expect(h1).toMatch(/Current qualified quality/i);
    expect(h1).toContain('<i class="pj-pin c">C</i>Current');
    expect(h1).not.toContain('overdue-freshness-badge');

    // State 2: Overdue governed -> "Last qualified quality" + Overdue badge + #4132 + [L] pin + Last qualified legend
    const r4132 = makeLaunch({ launchId: 4132, counts: { total: 20, passed: 20, failed: 0, skipped: 0, other: 0 }, passRate: 1.0 });
    const p2: GovernedStreamParity = {
      ...p1,
      reportingCoverage: 'overdue',
      latestLaunchId: 4132,
      latestStatus: 'PASSED',
      latestPassRate: 1.0,
      latestCounts: r4132.counts,
      freshnessState: 'stale',
      ageMinutes: 5000,
    };
    const h2 = renderHtml(createElement(OverviewWorkspace, baseProps(makeOverview({ scope: sc1, launches: [r4132] }), sc1, p2, [r4132], makeAnalysis({ anchor: r4132, baseline: null, items: [] }))));
    expect(h2).toContain('Last qualified quality');
    expect(h2).toContain('data-testid="overdue-freshness-badge"');
    expect(h2).toContain('Overdue');
    expect(h2).toContain('#4132');
    expect(h2).toContain('<i class="pj-pin l">L</i>Last qualified');
    expect(h2).not.toContain('<i class="pj-pin c">C</i>');

    // State 3: Interrupted latest governed -> "Current execution incomplete", NEVER substitutes #4215 100.0%, uses [L] pin
    const r4215 = makeLaunch({ launchId: 4215, counts: { total: 20, passed: 20, failed: 0, skipped: 0, other: 0 }, passRate: 1.0 });
    const d4216 = makeLaunch({ launchId: 4216, status: 'INTERRUPTED', qualified: false, diagnosticKind: 'interrupted', counts: { total: 13, passed: 13, failed: 0, skipped: 0, other: 0 }, passRate: 1.0 });
    const p3: GovernedStreamParity = {
      ...p1,
      reportingCoverage: 'incomplete',
      executionSignal: 'interrupted',
      latestLaunchId: 4216,
      latestStatus: 'INTERRUPTED',
      latestPassRate: null,
      latestCounts: d4216.counts,
    };
    const h3 = renderHtml(createElement(OverviewWorkspace, baseProps(makeOverview({ scope: sc1, launches: [r4215, d4216] }), sc1, p3, [r4215], makeAnalysis({ anchor: r4215, baseline: null, items: [] }), [d4216])));
    expect(h3).toContain('Current execution incomplete');
    expect(h3).toContain('#4216');
    expect(h3).toContain('<i class="pj-pin l">L</i>Last qualified');
    const card1Match = h3.match(/data-testid="current-quality-card"[\s\S]*?<\/article>/);
    expect(card1Match?.[0]).not.toContain('100.0%');

    // State 4: Never-qualified governed (both 0-diagnostic empty panel AND diagnostic-only card) -> "No qualified evidence"
    const h4a = renderHtml(createElement(OverviewWorkspace, baseProps(makeOverview({ scope: sc1, launches: [] }), sc1, null, [], null, [])));
    expect(h4a).toContain('data-testid="no-qualified-evidence-panel"');
    expect(h4a).toContain('No qualified evidence');
    const h4b = renderHtml(createElement(OverviewWorkspace, baseProps(makeOverview({ scope: sc1, launches: [d4216] }), sc1, null, [], null, [d4216])));
    expect(h4b).toContain('No qualified evidence');

    // State 5: Ungoverned observed-only -> "Latest Observed Quality" + UX-14(a) honest no-baseline subtitle
    const scObs = makeScope({ id: 'obs:all', kind: 'observed', label: 'All observed runs', streamId: null, cadenceConfigured: false, criticalPassRate: null, heterogeneous: true });
    const r4090 = makeLaunch({ launchId: 4090, scopeId: 'obs:all', streamId: null, counts: { total: 40, passed: 36, failed: 4, skipped: 0, other: 0 }, passRate: 0.9 });
    const h5 = renderHtml(createElement(OverviewWorkspace, baseProps(makeOverview({ project: 'superadmin_personal', scope: scObs, launches: [r4090] }), scObs, null, [r4090], makeAnalysis({ anchor: r4090, baseline: null, items: [] }))));
    expect(h5).toMatch(/Latest observed quality/i);
    expect(h5).toContain('Anchor #4090 · no comparable baseline');
    expect(h5).not.toContain('baseline none');
    assertNoRawI18nKeys(h5);
  });

  it('PL-03 [CP-03] + PL-08 [CP-09]: Compare separates pair scope from filtered matrix denominators, enforces strict "of" law, and labels every 3x3 matrix cell accessibly', () => {
    const rBase = makeLaunch({ launchId: 4119, counts: { total: 25, passed: 23, failed: 2, skipped: 0, other: 0 }, passRate: 23 / 25 });
    const rCand = makeLaunch({ launchId: 4208, counts: { total: 25, passed: 21, failed: 4, skipped: 0, other: 0 }, passRate: 21 / 25 });
    const sc = makeScope();
    const ov = makeOverview({ scope: sc, launches: [rBase, rCand] });

    const makeRow = (idx: number, comp: string, cat: CompareDiffRow['category'], tKey: string | null, unique: boolean): CompareDiffRow => ({
      rowId: `r-${idx}`,
      isUniqueMatch: unique,
      transitionKey: tKey,
      category: cat,
      categoryLabel: cat,
      testCaseId: unique ? `tc-${idx}` : null,
      testCaseHash: unique ? 1000 + idx : null,
      matchBasis: unique ? 'exact_testCaseId' : 'exception',
      hashOnlyDiagnostic: false,
      displayName: `Scenario ${idx}`,
      name: `Scenario ${idx}`,
      suitePath: 'risk/var',
      attributes: { component: [comp] },
      baseItems: [],
      candItems: [],
      durDeltaMs: null,
      durDeltaWithheld: true,
    });

    // 6 monte-carlo unique matches (4 P->P, 2 P->F) + 19 risk-limits unique matches (19 P->P) + 2 outside-matrix rows
    const rows: CompareDiffRow[] = [
      ...Array.from({ length: 4 }, (_, i) => makeRow(i + 1, 'monte-carlo', 'unchanged_passed', 'PASSED->PASSED', true)),
      ...Array.from({ length: 2 }, (_, i) => makeRow(i + 5, 'monte-carlo', 'passed_to_failed', 'PASSED->FAILED', true)),
      ...Array.from({ length: 19 }, (_, i) => makeRow(i + 7, 'risk-limits', 'unchanged_passed', 'PASSED->PASSED', true)),
      makeRow(26, 'risk-limits', 'candidate_only', null, false),
      makeRow(27, 'risk-limits', 'ambiguous', null, false),
    ];

    const dto: CompareDto = {
      collectedAt: NOW.toISOString(),
      project: 'risk',
      baseline: rBase,
      candidate: rCand,
      baselineCheck: makeReconciliation(rBase.counts),
      candidateCheck: makeReconciliation(rCand.counts),
      eligibility: {
        status: 'eligible',
        allowOfficialDelta: true,
        title: 'Comparable pair',
        reason: 'Matched scope',
        volumeDeltaPct: 0,
        isIncompleteCandidate: false,
        isIncompleteBaseline: false,
        isCrossScope: false,
        officialDeltaPp: -8,
      },
      confidence: {
        uniqueMatchedCount: 25,
        ambiguousGroupCount: 1,
        ambiguousBaseRecords: 2,
        ambiguousCandRecords: 2,
        missingIdentityBase: 0,
        missingIdentityCand: 0,
        hashOnlyDiagnosticPairs: 0,
        hashCollisionPairsSeparated: 0,
        candidateOnlyCount: 1,
        baselineOnlyCount: 0,
        unobservedIncompleteCount: 0,
      },
      matrix: {
        PASSED: { PASSED: 23, FAILED: 2, SKIPPED: 0 },
        FAILED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
        SKIPPED: { PASSED: 0, FAILED: 0, SKIPPED: 0 },
      },
      dimensions: [{ key: 'component', label: 'component', coveragePct: 100, distinctAttributed: 27, distinctUnattributed: 0, overlappingItems: 0, totalDistinct: 27, values: ['monte-carlo', 'risk-limits'] }],
      rows,
      warnings: [],
    };

    // Unfiltered: NO "of" in matrix count (never mixes 2 outside-matrix rows into 25 exact unique matches!)
    const hUnfiltered = renderHtml(
      createElement(CompareWorkspace, {
        overview: ov,
        activeScope: sc,
        scopes: [sc],
        compareDto: dto,
        loading: false,
        error: null,
        onRetry: () => {},
        compareState: { ...EMPTY_COMPARE_LOCAL, baseId: 4119, candId: 4208 },
        onCompareStateChange: () => {},
        onSelectPairWithScope: () => {},
        shared: { attrs: {}, q: '' },
        groupBy: 'component',
        onOpenDiffCase: () => {},
      }),
    );
    expect(hUnfiltered).toContain('data-testid="compare-pair-scope-tag"');
    expect(hUnfiltered).toContain('Execution pair · unfiltered');
    expect(hUnfiltered).toContain('25 exact unique matches');
    expect(hUnfiltered).not.toContain('of 25 exact matches');
    expect(hUnfiltered).not.toContain('25 of 27');
    expect(hUnfiltered).toContain('aria-label="Baseline Passed to candidate Failed, 2 scenarios"');
    expect(hUnfiltered).toContain('aria-label="Baseline Passed to candidate Passed, 23 scenarios"');
    assertNoRawI18nKeys(hUnfiltered);

    // Filtered (`component: monte-carlo`) + selected matrix cell (`PASSED->FAILED`)
    const hFiltered = renderHtml(
      createElement(CompareWorkspace, {
        overview: ov,
        activeScope: sc,
        scopes: [sc],
        compareDto: dto,
        loading: false,
        error: null,
        onRetry: () => {},
        compareState: { ...EMPTY_COMPARE_LOCAL, baseId: 4119, candId: 4208, matrixCell: 'PASSED->FAILED' },
        onCompareStateChange: () => {},
        onSelectPairWithScope: () => {},
        shared: { attrs: { component: ['monte-carlo'] }, q: '' },
        groupBy: 'component',
        onOpenDiffCase: () => {},
      }),
    );
    expect(hFiltered).toContain('Execution pair · unfiltered');
    expect(hFiltered).toContain('(6 of 25 exact matches)');
    expect(hFiltered).toContain('data-testid="compare-matrix-filter-context"');
    expect(hFiltered).toContain('>Filtered<');
    expect(hFiltered).toContain('component: monte-carlo');
    expect(hFiltered).toContain('21 rows hidden by shared filter');
    expect(hFiltered).toContain('aria-pressed="true" aria-label="Baseline Passed to candidate Failed, 2 scenarios"');
    expect(hFiltered).toContain('data-testid="compare-selected-match-count"');
    expect(hFiltered).toContain('Selected: 2 matching');
    assertNoRawI18nKeys(hFiltered);
  });

  it('PL-05 [CP-07] + PL-06 [CP-06]: deduplicates raw name ONLY when identical to displayName, preserves distinct raw names & testCaseId, renders Compact vs Comfortable density, keeps Timing Shift column, and paginates 0..5,000 cleanly', () => {
    expect(hasDistinctRawName('VaR Monte Carlo convergence', 'VaR Monte Carlo convergence')).toBe(false);
    expect(hasDistinctRawName('VaR  Monte Carlo', 'VaR Monte Carlo')).toBe(false);
    expect(hasDistinctRawName('Order routing', 'com.acme.OrderSpec#route [EU-WEST]')).toBe(true);
    expect(hasDistinctRawName('Order routing', '')).toBe(false);

    const anchor = makeLaunch({ launchId: 4208, counts: { total: 2, passed: 0, failed: 2, skipped: 0, other: 0 }, passRate: 0 });
    const ov = makeOverview({ launches: [anchor] });
    const itemIdentical = makeLeafItem({
      itemId: 901,
      displayName: 'VaR Monte Carlo convergence',
      name: 'VaR Monte Carlo convergence',
      testCaseId: 'tc-identical-901',
    });
    const itemDistinct = makeLeafItem({
      itemId: 902,
      displayName: 'Order routing EU',
      name: 'com.acme.OrderRoutingSpec#shouldRoute [EU-WEST]',
      testCaseId: 'tc-distinct-902',
    });
    const analysis = makeAnalysis({ anchor, baseline: null, items: [itemIdentical, itemDistinct] });

    // Compact density -> single inline subline; identical raw NOT duplicated, distinct raw preserved, testCaseId preserved
    const hCompact = renderHtml(
      createElement(FailuresWorkspace, {
        overview: ov,
        anchorRun: anchor,
        currentRun: anchor,
        analysis,
        loading: false,
        error: null,
        onRetry: () => {},
        groupBy: 'component',
        shared: { attrs: {}, q: '' },
        onToggleSharedAttr: () => {},
        onClearAnchor: () => {},
        local: EMPTY_FAILURES_LOCAL,
        onLocalChange: () => {},
        viewPrefs: { ...DEFAULT_VIEW_PREFS, tableDensity: 'compact' },
        onOpenCase: () => {},
      }),
    );
    expect(hCompact).toContain('pj-case-sub-compact');
    expect(hCompact).not.toContain('VaR Monte Carlo convergence · tc-identical-901');
    expect(hCompact).toContain('tc-identical-901');
    expect(hCompact).toContain('com.acme.OrderRoutingSpec#shouldRoute [EU-WEST] · tc-distinct-902');
    expect(hCompact).toContain('pj-rp-mini');

    // Comfortable density -> expanded multi-line layout
    const hComf = renderHtml(
      createElement(FailuresWorkspace, {
        overview: ov,
        anchorRun: anchor,
        currentRun: anchor,
        analysis,
        loading: false,
        error: null,
        onRetry: () => {},
        groupBy: 'component',
        shared: { attrs: {}, q: '' },
        onToggleSharedAttr: () => {},
        onClearAnchor: () => {},
        local: EMPTY_FAILURES_LOCAL,
        onLocalChange: () => {},
        viewPrefs: { ...DEFAULT_VIEW_PREFS, tableDensity: 'comfortable' },
        onOpenCase: () => {},
      }),
    );
    expect(hComf).not.toContain('pj-case-sub-compact');
    expect(hComf).toContain('class="pj-case-title"');
    expect(hComf).toContain('class="pj-case-err"');

    // PL-06: Stability Timing Regressions preserves Shift column & distinct raw name handling
    const timingCase: StabilityCaseRow = {
      testCaseId: 'tc-slow-1',
      displayName: 'Monte Carlo 10k paths',
      name: 'Monte Carlo 10k paths',
      suitePath: 'risk/var',
      attributes: { component: ['monte-carlo'] },
      observations: 8,
      ambiguousRuns: 0,
      flips: 0,
      isFlakyCandidate: false,
      insufficientHistory: false,
      anchorItemId: 901,
      anchorPathItemIds: [1, 2],
      anchorStatus: 'PASSED',
      anchorFinalDurationMs: 4968,
      anchorCumulativeDurationMs: 4968,
      anchorRetryOverheadMs: 0,
      anchorAttemptCount: 1,
      anchorRetryRecovered: false,
      anchorRetryExhausted: false,
      anchorFirstAttemptStatus: 'PASSED',
      cohortRetryRecoveredRuns: 0,
      cohortRetryExhaustedRuns: 0,
      cohortTotalRetryOverheadMs: 0,
      medianFinalDurationMs: 2400,
      durationSamples: 8,
      durationDeltaMs: 2568,
      durationRatio: 1.07,
      isDurationRegressed: true,
      history: [{ launchId: 4208, date: '2026-11-28', status: 'PASSED', retryCount: 0, itemId: 901, durationMs: 4968, ambiguousCount: 0 }],
    };
    const stDto: StabilityDto = {
      collectedAt: NOW.toISOString(),
      project: 'risk',
      anchorLaunchId: 4208,
      requestedLaunchIds: [4208],
      loadedLaunchIds: [4208],
      qualifiedRunsAnalyzed: 8,
      minObservationsRequired: 5,
      partialCohort: false,
      partialLaunchIds: [],
      dimensions: [{ key: 'component', label: 'component', coveragePct: 100, distinctAttributed: 1, distinctUnattributed: 0, overlappingItems: 0, totalDistinct: 1, values: ['monte-carlo'] }],
      launchDurations: [
        { launchId: 4207, date: '2026-11-27', name: 'var', wallClockDurationMs: 120000, sumFinalAttemptMs: 50000, sumCumulativeAttemptMs: 50000, retryOverheadMs: 0, totalCases: 25, failedCases: 1 },
        { launchId: 4208, date: '2026-11-28', name: 'var', wallClockDurationMs: 140000, sumFinalAttemptMs: 60000, sumCumulativeAttemptMs: 60000, retryOverheadMs: 0, totalCases: 25, failedCases: 4 },
      ],
      medianLaunchWallClockMs: 130000,
      cases: [timingCase],
      missingIdExcludedCount: 0,
      ambiguousExcludedCount: 0,
      warnings: [],
    };
    const hStab = renderHtml(
      createElement(StabilityWorkspace, {
        overview: ov,
        anchorRun: anchor,
        stabilityDto: stDto,
        loading: false,
        progress: null,
        error: null,
        canceled: false,
        onCancel: () => {},
        onRetry: () => {},
        depth: 10,
        onDepthChange: () => {},
        groupBy: 'component',
        shared: { attrs: {}, q: '' },
        slicedDiagnostics: [],
        slicedGaps: [],
        onOpenCaseById: () => {},
        onOpenDiagnostic: () => {},
        onOpenGap: () => {},
        onSelectAnchor: () => {},
      }),
    );
    expect(hStab).toContain('data-testid="stability-timing-table"');
    expect(hStab).toContain('+107%');
    expect(hStab).not.toContain('Monte Carlo 10k paths · tc-slow-1');
    assertNoRawI18nKeys(hStab);

    // Pagination boundary invariants across 0, 25, 100, 500, 2,000, 5,000
    for (const total of [0, 25, 100, 500, 2000, 5000]) {
      const arr = Array.from({ length: total }, (_, i) => i + 1);
      const lastPage = Math.max(1, Math.ceil(total / 50));
      const slice = paginateSlice(arr, lastPage, 50);
      expect(slice.totalItems).toBe(total);
      if (total > 0) expect(slice.items[slice.items.length - 1]).toBe(total);
    }
  });

  it('PL-07 [CP-05] + PL-08 [CP-04] + PL-09 [VC-09] + PL-11 [CP-08]: Brush boundary mutes earlier context, Inspector exposes Cohort compare cue & Copy snippet, L3 skeleton shows real progress, and What Changed selects first non-empty bucket', () => {
    const runs = [4201, 4202, 4203, 4204, 4205, 4206, 4207, 4208].map((id, idx) =>
      makeLaunch({
        launchId: id,
        endTime: `2026-11-${String(21 + idx).padStart(2, '0')}T04:00:00.000Z`,
        counts: { total: 25, passed: id === 4208 ? 21 : 24, failed: id === 4208 ? 4 : 1, skipped: 0, other: 0 },
        passRate: id === 4208 ? 0.84 : 0.96,
      }),
    );
    const gapEarly: ReportingGapInfo = {
      gapId: 'gap-2026-11-23',
      date: '2026-11-23',
      expectedAt: '2026-11-23T06:00:00.000Z',
      scopeId: 'stream:var-engine-regression-sit',
      cadenceHours: 24,
      graceHours: 2,
      detail: 'Missed daily governed window',
    };
    const sc = makeScope();
    const ov = makeOverview({ scope: sc, launches: runs, gaps: { [sc.id]: [gapEarly] } });
    // What Changed items: 0 passed_to_failed, 3 reintroduced -> MUST auto-select Reintroduced (3)!
    const items = [
      makeLeafItem({ itemId: 1, lifecycle: 'reintroduced' }),
      makeLeafItem({ itemId: 2, lifecycle: 'reintroduced' }),
      makeLeafItem({ itemId: 3, lifecycle: 'reintroduced' }),
    ];
    const hOv = renderHtml(
      createElement(OverviewWorkspace, {
        overview: ov,
        scope: sc,
        governedParity: null,
        currentRun: runs[runs.length - 1],
        currentBaseline: runs[runs.length - 2],
        anchorRun: runs[runs.length - 1],
        qualifiedCohortAsc: runs,
        windowQualifiedAsc: runs,
        slicedQualifiedAsc: runs.slice(4),
        slicedDiagnostics: [],
        allScopeGaps: [gapEarly],
        windowGaps: [gapEarly],
        slicedGaps: [],
        windowOpt: '14d',
        analysis: makeAnalysis({ anchor: runs[runs.length - 1], baseline: runs[runs.length - 2], items }),
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: () => {},
        groupBy: 'component',
        shared: { attrs: {}, q: '' },
        onToggleSharedAttr: () => {},
        onClearSharedDim: () => {},
        brushRange: [4205, 4208],
        onBrushChange: () => {},
        onSelectAnchor: () => {},
        onSelectHeatmapCell: () => {},
        onComparePair: () => {},
        onJumpFailures: () => {},
        onJumpStability: () => {},
        onOpenCase: () => {},
        onOpenDiagnostic: () => {},
        onOpenGap: () => {},
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: () => {},
        compView: 'history',
        onCompViewChange: () => {},
        historyMatrix: null,
        historyLoading: true,
        historyProgress: { loaded: 3, total: 8, indeterminate: false },
        historyError: null,
        historyCanceled: false,
        onCancelHistory: () => {},
        onRetryHistory: () => {},
        historyDepth: 8,
        onHistoryDepthChange: () => {},
      }),
    );
    expect(hOv).toContain('data-testid="timeline-active-boundary"');
    expect(hOv).toContain('stroke-dasharray="3 3"');
    expect(hOv).toContain('opacity="0.28"');
    expect(hOv).toContain('data-testid="history-matrix-skeleton"');
    expect(hOv).toContain('3 / 8');
    expect(hOv).toContain('Cancel');
    expect(hOv).toMatch(/aria-pressed="false"[^>]*>Passed → Failed \(0\)/);
    expect(hOv).toMatch(/aria-pressed="true"[^>]*>Reintroduced \(3\)/);
    // Stabilized Summary/History header + merged compact History legend & controls toolbar
    const histHeadMatch = hOv.match(/<div class="pj-panel-head pj-panel-head--comp">[\s\S]*?<\/div><div class="pj-hm-toolbar"/);
    expect(histHeadMatch).toBeTruthy();
    expect(histHeadMatch![0]).toContain('data-testid="comp-view-toggle"');
    expect(histHeadMatch![0]).not.toContain('Show numbers');
    expect(histHeadMatch![0]).not.toContain('Cohort run depth');
    const histToolbarMatch = hOv.match(/<div class="pj-hm-toolbar" data-testid="history-controls-toolbar">[\s\S]*?<\/div><\/div>/);
    expect(histToolbarMatch).toBeTruthy();
    expect(histToolbarMatch![0]).toContain('Failure share:');
    expect(histToolbarMatch![0]).toContain('Interrupted / incomplete');
    expect(histToolbarMatch![0]).not.toContain('(visual scale, not threshold)');
    expect(histToolbarMatch![0]).toContain('Show numbers');
    expect(histToolbarMatch![0]).toContain('Cohort run depth');
    expect(hOv).not.toContain('class="pj-hm-legend"');
    assertNoRawI18nKeys(hOv);

    // PL-11 all-empty state with valid baseline
    const hAllEmpty = renderHtml(
      createElement(OverviewWorkspace, {
        overview: ov,
        scope: sc,
        governedParity: null,
        currentRun: runs[runs.length - 1],
        currentBaseline: runs[runs.length - 2],
        anchorRun: runs[runs.length - 1],
        qualifiedCohortAsc: runs,
        windowQualifiedAsc: runs,
        slicedQualifiedAsc: runs,
        slicedDiagnostics: [],
        allScopeGaps: [],
        windowGaps: [],
        slicedGaps: [],
        windowOpt: '14d',
        analysis: makeAnalysis({ anchor: runs[runs.length - 1], baseline: runs[runs.length - 2], items: [] }),
        analysisLoading: false,
        analysisError: null,
        onRetryAnalysis: () => {},
        groupBy: 'component',
        shared: { attrs: {}, q: '' },
        onToggleSharedAttr: () => {},
        onClearSharedDim: () => {},
        brushRange: null,
        onBrushChange: () => {},
        onSelectAnchor: () => {},
        onSelectHeatmapCell: () => {},
        onComparePair: () => {},
        onJumpFailures: () => {},
        onJumpStability: () => {},
        onOpenCase: () => {},
        onOpenDiagnostic: () => {},
        onOpenGap: () => {},
        viewPrefs: DEFAULT_VIEW_PREFS,
        onToggleHeatmapValues: () => {},
        compView: 'summary',
        onCompViewChange: () => {},
        historyMatrix: null,
        historyLoading: false,
        historyProgress: null,
        historyError: null,
        historyCanceled: false,
        onCancelHistory: () => {},
        onRetryHistory: () => {},
        historyDepth: 8,
        onHistoryDepthChange: () => {},
      }),
    );
    expect(hAllEmpty).toContain('data-testid="feed-empty-state"');
    expect(hAllEmpty).toContain('#4208');
    expect(hAllEmpty).toContain('#4207');
    expect(hAllEmpty).toContain('class="pj-panel-head pj-panel-head--comp"');
    expect(hAllEmpty).toContain('data-testid="comp-view-toggle"');
    expect(hAllEmpty).not.toContain('data-testid="history-controls-toolbar"');

    // PL-08 [CP-04] + PL-09: Evidence Inspector Cohort Compare Cue, accessible tile labels, AMBIGUOUS honesty, structured metadata & Copy snippet
    const evDto: ItemEvidenceDto = {
      collectedAt: NOW.toISOString(),
      project: 'risk',
      launchId: 4208,
      item: makeLeafItem({ itemId: 501, displayName: 'VaR Monte Carlo convergence', name: 'VaR Monte Carlo convergence', testCaseId: 'tc-var-mc-1' }),
      ambiguousLaunchRecords: [],
      baselineLaunchId: 4207,
      baselineRecords: [],
      history: [
        { launchId: 4119, launchName: 'var-4119', date: '2026-11-25', status: 'FAILED', itemId: 301, durationMs: 4200, retryCount: 0, ambiguousInRun: false, records: [] },
        {
          launchId: 4207,
          launchName: 'var-4207',
          date: '2026-11-27',
          status: 'AMBIGUOUS',
          itemId: null,
          durationMs: null,
          retryCount: 0,
          ambiguousInRun: true,
          records: [
            { itemId: 401, status: 'PASSED', paramsLabel: 'A', durationMs: 3000, pathItemIds: [1] },
            { itemId: 402, status: 'FAILED', paramsLabel: 'B', durationMs: 3100, pathItemIds: [1] },
          ],
        },
        { launchId: 4208, launchName: 'var-4208', date: '2026-11-28', status: 'FAILED', itemId: 501, durationMs: 8000, retryCount: 0, ambiguousInRun: false, records: [] },
      ],
      historyMeta: { depthRequested: 8, filteredToCohort: true, hashCollisionFilteredCount: 0, exactIdUsed: true, cohortRunsChecked: 8 },
      logs: [
        { id: 1, level: 'ERROR', time: '2026-11-28T04:00:07.000Z', message: 'AssertionError: VaR exceeded limit' },
        { id: 2, level: 'WARN', time: '2026-11-28T04:00:06.000Z', message: 'Slow convergence detected' },
      ],
    };
    const hInsp = renderHtml(
      createElement(EvidenceInspector, {
        target: { kind: 'case', launchId: 4208, itemId: 501, baselineId: 4207 },
        overview: ov,
        evidence: evDto,
        loading: false,
        error: null,
        currentBaselineId: 4207,
        onClose: () => {},
        onRetryEvidence: () => {},
        onComparePair: () => {},
      }),
    );
    expect(hInsp).toContain('data-testid="inspector-meta-row"');
    expect(hInsp).toContain('tc-var-mc-1');
    expect(hInsp).toContain('data-testid="inspector-cohort-cue"');
    expect(hInsp).toContain('Select any prior run below to compare it against #4208.');
    expect(hInsp).toContain('aria-label="Compare #4119 (FAILED) against #4208"');
    expect(hInsp).toContain('aria-current="true"');
    expect(hInsp).toContain('AMB(2)');
    expect(hInsp).toContain('data-testid="inspector-copy-logs"');
    expect(hInsp).toContain('Copy snippet');
    expect(hInsp).toContain('pj-log-lvl err');
    expect(hInsp).toContain('pj-log-lvl warn');
    assertNoRawI18nKeys(hInsp);

    // PL-08 HistoryStrip AMBIGUOUS honesty
    const hStrip = renderHtml(
      createElement(HistoryStrip, {
        cells: [
          { launchId: 4161, date: '2026-11-26', status: 'AMBIGUOUS', retryCount: 0, itemId: null, durationMs: null, ambiguousCount: 2 },
          { launchId: 4162, date: '2026-11-27', status: 'FAILED', retryCount: 1, itemId: 501, durationMs: 4200, ambiguousCount: 0 },
        ],
        anchorLaunchId: 4162,
        dateFmt: 'en-US',
        onSelectCell: () => {},
      }),
    );
    expect(hStrip).toContain('pj-hcell AMB');
    expect(hStrip).toContain('pj-hcell F cur');
  });

  it('PL-10: trilingual parity (en, zh-CN, zh-TW) emits zero raw i18n keys across V1.1 craft surfaces', () => {
    const snap = makePortfolioSnapshotForPL01();
    const trading = summarizeProjects(snap.streams).find((p) => p.project === 'trading')!;
    const r = makeLaunch({ launchId: 4208, counts: { total: 25, passed: 21, failed: 4, skipped: 0, other: 0 }, passRate: 0.84 });
    const ov = makeOverview({ launches: [r] });

    for (const loc of ['en', 'zh-CN', 'zh-TW'] as AppLocale[]) {
      const panelHtml = renderHtml(
        createElement(ProjectPanel, { p: trading, snapshot: snap, now: NOW, modal: false, onClose: () => {} }),
        loc,
      );
      assertNoRawI18nKeys(panelHtml);

      const evDto: ItemEvidenceDto = {
        collectedAt: NOW.toISOString(),
        project: 'risk',
        launchId: 4208,
        item: makeLeafItem({ itemId: 501 }),
        ambiguousLaunchRecords: [],
        baselineLaunchId: null,
        baselineRecords: [],
        history: [
          { launchId: 4207, launchName: 'var-4207', date: '2026-11-27', status: 'PASSED', itemId: 401, durationMs: 3000, retryCount: 0, ambiguousInRun: false, records: [] },
          { launchId: 4208, launchName: 'var-4208', date: '2026-11-28', status: 'FAILED', itemId: 501, durationMs: 8000, retryCount: 0, ambiguousInRun: false, records: [] },
        ],
        historyMeta: { depthRequested: 8, filteredToCohort: true, hashCollisionFilteredCount: 0, exactIdUsed: true, cohortRunsChecked: 2 },
        logs: [{ id: 1, level: 'ERROR', time: '2026-11-28T04:00:07.000Z', message: 'boom' }],
      };
      const inspHtml = renderHtml(
        createElement(EvidenceInspector, {
          target: { kind: 'case', launchId: 4208, itemId: 501, baselineId: null },
          overview: ov,
          evidence: evDto,
          loading: false,
          error: null,
          currentBaselineId: null,
          onClose: () => {},
          onRetryEvidence: () => {},
          onComparePair: () => {},
        }),
        loc,
      );
      assertNoRawI18nKeys(inspHtml);
    }
  });
});
