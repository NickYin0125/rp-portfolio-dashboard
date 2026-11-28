/**
 * Developer unit & integration tests for Phase 2A Project Quality Intelligence BFF.
 * Independent acceptance tests (PD-DI-01..PD-DI-34) are authored separately by Agent B.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectLaunchSummary } from '../../../prototype/src/domain/projectTypes';
import {
  buildHistoryMatrix,
  buildProjectOverview,
  buildStabilityAnalytics,
  computeAttributeDimensions,
  computeDimensionGroups,
  computeFailedTriage,
  computeRetrySummary,
  enrichAnchorLeaves,
  extractPostFilteredHistory,
} from '../project/analytics';
import {
  annotateLaunchCardinality,
  isStatisticalLeafItem,
  normalizeLeafItem,
  parseDefectSubtypes,
  reconcileLeavesWithLaunch,
} from '../project/leafSelector';
import { evaluateComparisonEligibility, reconcileLaunchPair } from '../project/reconcile';

function makeLaunch(overrides: Partial<ProjectLaunchSummary> = {}): ProjectLaunchSummary {
  return {
    launchId: 100,
    uuid: 'u-100',
    name: 'core-regression',
    number: 1,
    status: 'FAILED',
    mode: 'DEFAULT',
    startTime: '2026-11-27T04:00:00.000Z',
    endTime: '2026-11-27T04:25:00.000Z',
    wallClockDurationMs: 1_500_000,
    hasRetries: false,
    rerun: false,
    attributes: [],
    env: 'sit',
    runType: 'regression',
    declaredScope: 'core-full',
    streamAttr: 'core-platform',
    build: null,
    counts: { passed: 3, failed: 1, skipped: 0, other: 0, total: 4 },
    passRate: 0.75,
    nativeDefects: { to_investigate: 1, product_bug: 0, automation_bug: 0, system_issue: 0, no_defect: 0 },
    qualified: true,
    diagnosticKind: null,
    excludedReason: null,
    scopeId: 'obs:sit|regression|core-full',
    streamId: null,
    ...overrides,
  };
}

describe('Phase 2A developer semantic verification', () => {
  const subtypes = parseDefectSubtypes({
    configuration: {
      subTypes: {
        PRODUCT_BUG: [
          { locator: 'pb001', typeRef: 'PRODUCT_BUG', longName: 'Product Bug', shortName: 'PB', color: '#ec3900' },
          { locator: 'pb_custom1', typeRef: 'PRODUCT_BUG', longName: 'Data Feed Bug', shortName: 'DF', color: '#c0392b' },
        ],
        SYSTEM_ISSUE: [
          { locator: 'si_custom1', typeRef: 'SYSTEM_ISSUE', longName: 'Env Instability', shortName: 'EI', color: '#2980b9' },
        ],
      },
    },
  });

  it('selects statistical TEST and STEP leaves strictly via hasStats=true, hasChildren=false, executions.total===1', () => {
    const emptySuite = { id: 1, launchId: 100, type: 'SUITE', hasStats: true, hasChildren: false, statistics: {} };
    const nestedStep = { id: 2, launchId: 100, type: 'STEP', hasStats: false, hasChildren: false, statistics: {} };
    const testLeaf = {
      id: 3,
      launchId: 100,
      type: 'TEST',
      status: 'PASSED',
      name: 'Stat TEST leaf',
      hasStats: true,
      hasChildren: false,
      startTime: '2026-11-27T04:00:00.000Z',
      endTime: '2026-11-27T04:00:04.000Z',
      statistics: { executions: { total: 1, passed: 1 } },
    };
    const stepLeaf = {
      id: 4,
      launchId: 100,
      type: 'STEP',
      status: 'FAILED',
      name: 'Stat STEP leaf',
      hasStats: true,
      hasChildren: false,
      startTime: '2026-11-27T04:00:05.000Z',
      endTime: '2026-11-27T04:00:09.000Z',
      issue: { issueType: 'pb_custom1' },
      statistics: { executions: { total: 1, failed: 1 } },
    };

    expect(isStatisticalLeafItem(emptySuite)).toBe(false);
    expect(isStatisticalLeafItem(nestedStep)).toBe(false);
    expect(isStatisticalLeafItem(testLeaf)).toBe(true);
    expect(isStatisticalLeafItem(stepLeaf)).toBe(true);

    const normTest = normalizeLeafItem(testLeaf, subtypes)!;
    const normStep = normalizeLeafItem(stepLeaf, subtypes)!;
    expect(normTest.type).toBe('TEST');
    expect(normStep.defect?.typeRef).toBe('PRODUCT_BUG');
    expect(normStep.defect?.shortName).toBe('DF');
  });

  it('excludes skipped auto-TI from failed triage and reconciles interrupted leaves folded into native failed', () => {
    const leaves = annotateLaunchCardinality([
      normalizeLeafItem(
        {
          id: 10,
          launchId: 100,
          type: 'STEP',
          status: 'FAILED',
          name: 'Failed case',
          testCaseId: 'tc-1',
          hasStats: true,
          hasChildren: false,
          startTime: '2026-11-27T04:00:00.000Z',
          endTime: '2026-11-27T04:00:02.000Z',
          issue: { issueType: 'ti001' },
          statistics: { executions: { total: 1, failed: 1 } },
        },
        subtypes,
      )!,
      normalizeLeafItem(
        {
          id: 11,
          launchId: 100,
          type: 'STEP',
          status: 'SKIPPED',
          name: 'Skipped auto-TI case',
          testCaseId: 'tc-2',
          hasStats: true,
          hasChildren: false,
          startTime: '2026-11-27T04:00:02.000Z',
          endTime: '2026-11-27T04:00:03.000Z',
          issue: { issueType: 'ti001' },
          statistics: { executions: { total: 1, skipped: 1 } },
        },
        subtypes,
      )!,
      normalizeLeafItem(
        {
          id: 12,
          launchId: 100,
          type: 'STEP',
          status: 'INTERRUPTED',
          name: 'Interrupted case',
          testCaseId: 'tc-3',
          hasStats: true,
          hasChildren: false,
          startTime: '2026-11-27T04:00:03.000Z',
          endTime: '2026-11-27T04:00:05.000Z',
          statistics: { executions: { total: 1, failed: 1 } },
        },
        subtypes,
      )!,
    ]);

    const triage = computeFailedTriage(leaves);
    expect(triage.totalFailedLeaves).toBe(1);
    expect(triage.toInvestigateCount).toBe(1);
    expect(triage.skippedAutoTiCount).toBe(1);

    const launch = makeLaunch({
      counts: { passed: 0, failed: 2, skipped: 1, other: 0, total: 3 }, // native RP folds INTERRUPTED into failed
    });
    const check = reconcileLeavesWithLaunch(leaves, launch, {
      paginationComplete: true,
      pagesFetched: 1,
      totalPages: 1,
      duplicateIdsDropped: 0,
    });
    expect(check.reconciled).toBe(true);
    expect(check.interruptedFoldedIntoFailed).toBe(1);
  });

  it('keeps hash collisions distinct, preserves cross-component duplicates, and flags hash-only diagnostic hints outside 3x3 matrix', () => {
    const mk = (id: number, launchId: number, status: string, tcId: string | null, hash: number, comp: string) =>
      normalizeLeafItem(
        {
          id,
          launchId,
          type: 'STEP',
          status,
          name: `Case ${id}`,
          testCaseId: tcId,
          testCaseHash: hash,
          hasStats: true,
          hasChildren: false,
          startTime: '2026-11-27T04:00:00.000Z',
          endTime: '2026-11-27T04:00:05.000Z',
          attributes: [{ key: 'component', value: comp }],
          statistics: { executions: { total: 1 } },
        },
        subtypes,
      )!;

    const baseLaunch = makeLaunch({ launchId: 101, counts: { passed: 4, failed: 1, skipped: 0, other: 0, total: 5 }, passRate: 0.8 });
    const candLaunch = makeLaunch({ launchId: 102, counts: { passed: 3, failed: 2, skipped: 0, other: 0, total: 5 }, passRate: 0.6 });

    const baseLeaves = annotateLaunchCardinality([
      mk(1, 101, 'PASSED', 'eng-val-hashcoll-Aa', -1021552040, 'order-routing'),
      mk(2, 101, 'FAILED', 'eng-val-hashcoll-BB', -1021552040, 'order-routing'),
      mk(3, 101, 'PASSED', 'eng-val-dup', 111, 'market-data'),
      mk(4, 101, 'PASSED', 'eng-val-dup', 111, 'fix-gateway'),
      mk(5, 101, 'PASSED', null, 99999, 'settlement'),
    ]);
    const candLeaves = annotateLaunchCardinality([
      mk(11, 102, 'PASSED', 'eng-val-hashcoll-Aa', -1021552040, 'order-routing'),
      mk(12, 102, 'FAILED', 'eng-val-hashcoll-BB', -1021552040, 'order-routing'),
      mk(13, 102, 'PASSED', 'eng-val-dup', 111, 'market-data'),
      mk(14, 102, 'FAILED', 'eng-val-dup', 111, 'fix-gateway'),
      mk(15, 102, 'PASSED', null, 99999, 'settlement'),
    ]);

    // Pre-filter launch cardinality guarantees fix-gateway item is still marked ambiguous (AUDIT-09)!
    expect(candLeaves.find((l) => l.itemId === 14)?.isAmbiguousInLaunch).toBe(true);
    expect(candLeaves.find((l) => l.itemId === 14)?.launchCardinality).toBe(2);

    const recon = reconcileLaunchPair(baseLaunch, candLaunch, baseLeaves, candLeaves);
    expect(recon.confidence.uniqueMatchedCount).toBe(2);
    expect(recon.confidence.hashCollisionPairsSeparated).toBe(1);
    expect(recon.confidence.ambiguousGroupCount).toBe(1);
    expect(recon.confidence.hashOnlyDiagnosticPairs).toBe(1);
    expect(recon.matrix.PASSED.PASSED).toBe(1);
    expect(recon.matrix.FAILED.FAILED).toBe(1);

    const ambigRow = recon.rows.find((r) => r.category === 'ambiguous')!;
    expect(ambigRow.candItems).toHaveLength(2);
    expect(ambigRow.durDeltaWithheld).toBe(true);

    const hashDiagRow = recon.rows.find((r) => r.hashOnlyDiagnostic)!;
    expect(hashDiagRow.isUniqueMatch).toBe(false);
    expect(hashDiagRow.category).toBe('missing_identity');
    expect(hashDiagRow.durDeltaWithheld).toBe(true);
  });

  it('post-filters item history against hash collisions and flags within-run ambiguity honestly (FR-03)', () => {
    const l1 = makeLaunch({ launchId: 201, endTime: '2026-11-26T01:00:00.000Z' });
    const l2 = makeLaunch({ launchId: 202, endTime: '2026-11-27T01:00:00.000Z' });
    const l3 = makeLaunch({ launchId: 203, endTime: '2026-11-28T01:00:00.000Z', qualified: false, diagnosticKind: 'adhoc' });

    const extracted = extractPostFilteredHistory({
      rawEntries: [
        {
          resources: [
            { id: 1, launchId: 201, testCaseId: 'eng-val-hashcoll-BB', status: 'FAILED', startTime: 1000, endTime: 4000 },
            { id: 2, launchId: 201, testCaseId: 'eng-val-hashcoll-Aa', status: 'PASSED', startTime: 1000, endTime: 2000 },
            { id: 3, launchId: 202, testCaseId: 'eng-val-hashcoll-BB', status: 'FAILED', startTime: 1000, endTime: 3000 },
            { id: 4, launchId: 202, testCaseId: 'eng-val-hashcoll-BB', status: 'PASSED', startTime: 1000, endTime: 2000 },
            { id: 5, launchId: 203, testCaseId: 'eng-val-hashcoll-BB', status: 'PASSED', startTime: 1000, endTime: 2000 },
          ],
        },
      ],
      exactTestCaseId: 'eng-val-hashcoll-BB',
      cohortLaunchesAsc: [l1, l2], // l3 excluded from eligible cohort
      anchorEndMs: Date.parse('2026-11-27T01:00:00.000Z'),
    });

    expect(extracted.hashCollisionFilteredCount).toBe(1);
    expect(extracted.entries).toHaveLength(2);
    expect(extracted.entries[0].status).toBe('FAILED');
    expect(extracted.entries[1].status).toBe('AMBIGUOUS');
    expect(extracted.entries[1].ambiguousInRun).toBe(true);
    expect(extracted.entries[1].records).toHaveLength(2);
    void l3;
  });

  it('computes overlapping multi-value dimensions, retries, eligibility, history matrix, and stability cleanly', () => {
    const lBase = makeLaunch({ launchId: 301, endTime: '2026-11-26T01:00:00.000Z', counts: { passed: 1, failed: 0, skipped: 0, other: 0, total: 1 }, passRate: 1 });
    const lCand = makeLaunch({ launchId: 302, endTime: '2026-11-27T01:00:00.000Z', counts: { passed: 1, failed: 0, skipped: 0, other: 0, total: 1 }, passRate: 1, hasRetries: true });

    const leaf = normalizeLeafItem(
      {
        id: 50,
        launchId: 302,
        type: 'STEP',
        status: 'PASSED',
        name: 'Retry overlap item',
        testCaseId: 'tc-overlap',
        hasStats: true,
        hasChildren: false,
        hasRetries: true,
        startTime: '2026-11-27T01:00:12.000Z',
        endTime: '2026-11-27T01:00:16.000Z',
        retries: [{ id: 49, status: 'FAILED', startTime: '2026-11-27T01:00:00.000Z', endTime: '2026-11-27T01:00:12.000Z' }],
        attributes: [
          { key: 'component', value: 'order-routing' },
          { key: 'component', value: 'risk-margin' },
        ],
        statistics: { executions: { total: 1, passed: 1 } },
      },
      subtypes,
    )!;

    const retry = computeRetrySummary([leaf]);
    expect(retry.retryRecovered).toBe(1);
    expect(retry.firstAttemptPassed).toBe(0);
    expect(retry.totalRetryOverheadMs).toBe(12_000);
    expect(retry.sumFinalAttemptMs).toBe(4_000);
    expect(retry.sumCumulativeAttemptMs).toBe(16_000);

    const { dimensions } = computeAttributeDimensions([leaf]);
    expect(dimensions[0].key).toBe('component');
    expect(dimensions[0].distinctAttributed).toBe(1);
    expect(dimensions[0].overlappingItems).toBe(1);

    const enriched = enrichAnchorLeaves({
      anchorLaunch: lCand,
      baselineLaunch: lBase,
      anchorLeaves: [leaf],
      reconcile: null,
      historyByTcId: new Map(),
    });
    const groups = computeDimensionGroups({
      dimension: 'component',
      anchorItems: enriched,
      baselineLeaves: null,
      allowOfficialDelta: false,
    });
    expect(groups.totalDistinct).toBe(1);
    expect(groups.bucketSum).toBe(2);
    expect(groups.overlappingItems).toBe(1);

    const eligInt = evaluateComparisonEligibility(lBase, makeLaunch({ launchId: 303, status: 'INTERRUPTED', qualified: false }));
    expect(eligInt.allowOfficialDelta).toBe(false);
    expect(eligInt.isIncompleteCandidate).toBe(true);

    const hm = buildHistoryMatrix({
      project: 'demo',
      now: new Date(),
      groupBy: 'component',
      requestedLaunchIds: [302],
      runs: [{ launch: lCand, leaves: [leaf], paginationComplete: true }],
      partialCohort: false,
      warnings: [],
    });
    expect(hm.rows).toHaveLength(2);

    const stab = buildStabilityAnalytics({
      project: 'demo',
      now: new Date(),
      anchorLaunchId: 302,
      requestedLaunchIds: [302],
      runs: [{ launch: lCand, leaves: [leaf], paginationComplete: true }],
      partialCohort: false,
      warnings: [],
    });
    expect(stab.cases[0].insufficientHistory).toBe(true);
    expect(stab.cases[0].isFlakyCandidate).toBe(false);
    expect(stab.cases[0].anchorRetryRecovered).toBe(true);
  });

  it('ST-01: surfaces bounded retrieval, exact launch-name fallback scopes, and heterogeneous obs:all honesty', () => {
    const mkRaw = (id: number, name: string, endIso: string) => ({
      id,
      uuid: `u-${id}`,
      name,
      number: id,
      status: 'PASSED' as const,
      mode: 'DEFAULT' as const,
      startTime: endIso,
      endTime: endIso,
      rerun: false,
      hasRetries: false,
      attributes: [],
      statistics: { executions: { total: 10, passed: 10, failed: 0, skipped: 0 }, defects: {} },
    });

    const overview = buildProjectOverview({
      project: 'superadmin_personal',
      now: new Date('2026-11-28T12:00:00.000Z'),
      rpBaseUrl: 'http://rp-2607.localhost:18080',
      rpVersion: '5.15.6',
      viewer: {
        login: 'superadmin',
        displayName: 'Superadmin',
        assignedProjects: ['superadmin_personal'],
        governedProjects: [],
      },
      defaultLaunches: [
        mkRaw(1, 'Trial 2.0.2 · UI · rich', '2026-11-26T04:00:00.000Z'),
        mkRaw(2, 'Trial 2.0.2 · UI · rich', '2026-11-26T05:00:00.000Z'),
        mkRaw(3, 'nightly-run-2026-11-01', '2026-11-01T01:00:00.000Z'),
        mkRaw(4, 'nightly-run-2026-11-02', '2026-11-02T01:00:00.000Z'),
      ],
      debugLaunches: [],
      configuredStreams: [],
      defectSubtypes: subtypes,
      scanIncomplete: true,
      totalAvailableLaunches: 4066,
      warnings: ['Launch list bounded to newest 400 of 4,066 launches (4 of 41 pages).'],
    });

    expect(overview.scanIncomplete).toBe(true);
    expect(overview.totalAvailableLaunches).toBe(4066);

    const obsAll = overview.scopes.find((s) => s.id === 'obs:all');
    expect(obsAll).toBeDefined();
    expect(obsAll?.scopeKind).toBe('all_observed');
    expect(obsAll?.heterogeneous).toBe(true);
    expect(obsAll?.cadenceConfigured).toBe(false);

    // Only exact repeated launch names (>= 2 qualified runs) become fallback scopes — never regex grouping of nightly-run-*
    const nameScopes = overview.scopes.filter((s) => s.scopeKind === 'launch_name');
    expect(nameScopes).toHaveLength(1);
    expect(nameScopes[0].id).toBe('name:Trial 2.0.2 · UI · rich');
    expect(nameScopes[0].qualifiedCount).toBe(2);
    expect(nameScopes[0].heterogeneous).toBe(false);
  });

  it('ST-01: withholds official delta across heterogeneous obs:all launches with differing names, allows identical names', () => {
    const a = makeLaunch({
      launchId: 401,
      name: 'Alpha Smoke',
      scopeId: 'obs:all',
      env: null,
      runType: null,
      declaredScope: null,
      counts: { passed: 10, failed: 0, skipped: 0, other: 0, total: 10 },
      passRate: 1.0,
    });
    const bDiff = makeLaunch({
      launchId: 402,
      name: 'Beta Regression',
      scopeId: 'obs:all',
      env: null,
      runType: null,
      declaredScope: null,
      counts: { passed: 8, failed: 2, skipped: 0, other: 0, total: 10 },
      passRate: 0.8,
    });
    const bSame = makeLaunch({
      launchId: 403,
      name: 'Alpha Smoke',
      scopeId: 'obs:all',
      env: null,
      runType: null,
      declaredScope: null,
      counts: { passed: 9, failed: 1, skipped: 0, other: 0, total: 10 },
      passRate: 0.9,
    });

    const diffElig = evaluateComparisonEligibility(a, bDiff);
    expect(diffElig.status).toBe('ineligible');
    expect(diffElig.allowOfficialDelta).toBe(false);
    expect(diffElig.officialDeltaPp).toBeNull();

    const sameElig = evaluateComparisonEligibility(a, bSame);
    expect(sameElig.status).toBe('eligible');
    expect(sameElig.allowOfficialDelta).toBe(true);
    expect(sameElig.officialDeltaPp).toBeCloseTo(-10, 5);
  });
});
