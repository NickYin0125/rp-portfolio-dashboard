/**
 * Independent Direction D Acceptance Suite (Agent B — SDET).
 *
 * Pure browser-safe TypeScript (no Node built-ins or external workspace file reads)
 * so `tsc --noEmit` stays 100% clean locally and inside Docker builds.
 *
 * Expected values are derived strictly from:
 * - 05_DATA_CONTRACT_AND_LATEST_RULES.md
 * - prototype/docs/PRODUCT_DECISIONS.md (D1–D8, P1a–P7a)
 * - Immutable acceptance requirements (T01–T06, DI-01..DI-06)
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoPortfolioApi, HttpPortfolioApi, PortfolioApiError, PortfolioAuthError } from '../data/api';
import {
  EXCLUSIONS,
  applyFilters,
  coverageOf,
  displayState,
  signalsOf,
  summarize,
  triageCompare,
} from '../domain/portfolio';
import { countProjects, shortAction, signalCounts, summarizeProjects } from '../domain/projects';
import { evaluateStream, filterForViewer, passRate } from '../domain/rules';
import type { PortfolioSnapshot, RpLaunch, StreamConfig, StreamSnapshot } from '../domain/types';
import { activateLocale, matchBrowserLanguage, type AppLocale } from '../i18n/intl';
import { I18nProvider } from '../i18n/provider';
import { t } from '../i18n/t';
import { EMPTY_FILTERS, type Filters } from '../state/route';
import { ExecutiveSummary, ManagementAttention, ProjectTable } from '../components/portfolio';
import { PortfolioMatrix, StreamTableRow, TopBar } from '../components/overview';
import { ProjectPanel, compactStreamRisk } from '../components/ProjectPanel';
import { Sparkline } from '../components/primitives';
import { evidenceFor, isCompletedQualified, isIncompleteExecution } from '../components/triage';

const SNAPSHOT_NOW = new Date('2026-11-26T13:05:18.069Z');
const RP_UI_BASE = 'http://rp-2607.localhost:18080/ui/';
const RP_VERSION = '5.15.6';

function mkLaunch(
  overrides: Partial<RpLaunch> & {
    id: number;
    status: RpLaunch['status'];
    startTime: string;
    endTime: string | null;
    passed: number;
    failed: number;
    skipped?: number;
    total?: number;
    stream: string;
    env: string;
    runType?: string;
    scope?: string;
    businessDate?: string;
    cycle?: string;
    ti?: number;
    pb?: number;
    ab?: number;
    si?: number;
  },
): RpLaunch {
  const skipped = overrides.skipped ?? 0;
  const total = overrides.total ?? overrides.passed + overrides.failed + skipped;
  const attributes = [
    { key: 'pf.stream', value: overrides.stream },
    { key: 'pf.env', value: overrides.env },
    ...(overrides.runType ? [{ key: 'pf.run_type', value: overrides.runType }] : []),
    ...(overrides.scope ? [{ key: 'pf.scope', value: overrides.scope }] : []),
    ...(overrides.businessDate ? [{ key: 'pf.business_date', value: overrides.businessDate }] : []),
    ...(overrides.cycle ? [{ key: 'pf.cycle', value: overrides.cycle }] : []),
    ...(overrides.attributes ?? []),
  ];
  return {
    id: overrides.id,
    uuid: overrides.uuid ?? `u-${overrides.id}`,
    name: overrides.name ?? `${overrides.stream}-${overrides.env}`,
    number: overrides.number ?? overrides.id,
    status: overrides.status,
    mode: overrides.mode ?? 'DEFAULT',
    rerun: overrides.rerun ?? false,
    hasRetries: overrides.hasRetries ?? false,
    startTime: overrides.startTime,
    endTime: overrides.endTime,
    statistics: {
      executions: {
        passed: overrides.passed,
        failed: overrides.failed,
        skipped,
        total,
      },
      defects: {
        to_investigate: { total: overrides.ti ?? 0 },
        product_bug: { total: overrides.pb ?? 0 },
        automation_bug: { total: overrides.ab ?? 0 },
        system_issue: { total: overrides.si ?? 0 },
        no_defect: { total: 0 },
      },
    },
    attributes,
  };
}

function baseConfig(
  partial: Pick<StreamConfig, 'id' | 'project' | 'team' | 'name' | 'environment' | 'match'> & Partial<StreamConfig>,
): StreamConfig {
  return {
    allowedRunTypes: ['regression'],
    excludeRunTypes: ['debug', 'adhoc', 'rerun'],
    scopeKey: 'pf.scope',
    cadenceMinutes: 1440,
    graceMinutes: 120,
    criticalPassRate: 0.9,
    attentionDropPp: 2,
    scopeTolerance: 0.1,
    ...partial,
  };
}

/** Exact deterministic mirror of the seeded 3-project, 10-stream executive dataset on rp-2607. */
function buildExecutiveSnapshot(): PortfolioSnapshot {
  const configs: StreamConfig[] = [
    baseConfig({
      id: 'ccd-regression-sit',
      project: 'clearing',
      team: 'Clearing',
      name: 'CCD regression',
      environment: 'SIT',
      match: { 'pf.env': 'sit', 'pf.stream': 'ccd-regression' },
    }),
    baseConfig({
      id: 'ncd-settlement-uat',
      project: 'clearing',
      team: 'Clearing',
      name: 'NCD settlement',
      environment: 'UAT',
      match: { 'pf.env': 'uat', 'pf.stream': 'ncd-settlement' },
    }),
    baseConfig({
      id: 'clearing-eod-batch-preprod',
      project: 'clearing',
      team: 'Clearing',
      name: 'EOD clearing batch',
      environment: 'Pre-Prod',
      match: { 'pf.env': 'preprod', 'pf.stream': 'clearing-eod-batch' },
    }),
    baseConfig({
      id: 'var-engine-regression-sit',
      project: 'risk',
      team: 'Market Risk',
      name: 'VaR engine regression',
      environment: 'SIT',
      match: { 'pf.env': 'sit', 'pf.stream': 'var-engine' },
    }),
    baseConfig({
      id: 'frtb-stress-uat',
      project: 'risk',
      team: 'Market Risk',
      name: 'FRTB stress testing',
      environment: 'UAT',
      match: { 'pf.env': 'uat', 'pf.stream': 'frtb-stress' },
    }),
    baseConfig({
      id: 'margin-calc-smoke-staging',
      project: 'risk',
      team: 'Market Risk',
      name: 'Margin calc smoke',
      environment: 'Staging',
      match: { 'pf.env': 'staging', 'pf.stream': 'margin-calc' },
      allowedRunTypes: ['smoke', 'regression'],
    }),
    baseConfig({
      id: 'oms-core-regression-sit',
      project: 'trading',
      team: 'Equities Trading',
      name: 'OMS core regression',
      environment: 'SIT',
      match: { 'pf.env': 'sit', 'pf.stream': 'oms-core' },
    }),
    baseConfig({
      id: 'fix-gateway-conformance-uat',
      project: 'trading',
      team: 'Equities Trading',
      name: 'FIX gateway conformance',
      environment: 'UAT',
      match: { 'pf.env': 'uat', 'pf.stream': 'fix-gateway' },
    }),
    baseConfig({
      id: 'algo-pricing-preprod',
      project: 'trading',
      team: 'Equities Trading',
      name: 'Algo pricing engine',
      environment: 'Pre-Prod',
      match: { 'pf.env': 'preprod', 'pf.stream': 'algo-pricing' },
    }),
    baseConfig({
      id: 'dropcopy-recon-sit',
      project: 'trading',
      team: 'Equities Trading',
      name: 'Dropcopy reconciliation',
      environment: 'SIT',
      match: { 'pf.env': 'sit', 'pf.stream': 'dropcopy-recon' },
    }),
  ];

  const launchesByProject: Record<string, RpLaunch[]> = {
    clearing: [
      mkLaunch({
        id: 4105,
        status: 'FAILED',
        startTime: '2026-11-26T12:31:50.331Z',
        endTime: '2026-11-26T12:39:00.331Z',
        passed: 16,
        failed: 4,
        stream: 'ccd-regression',
        env: 'sit',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
        cycle: 'CCD-EOD',
        ti: 2,
        pb: 2,
      }),
      mkLaunch({
        id: 4104,
        status: 'FAILED',
        startTime: '2026-11-26T12:14:50.331Z',
        endTime: '2026-11-26T12:22:00.331Z',
        passed: 18,
        failed: 2,
        stream: 'ccd-regression',
        env: 'sit',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
        cycle: 'CCD-AM',
        pb: 1,
        ab: 1,
      }),
      // Newer adhoc PASSED run must be excluded and must never mask #4105
      mkLaunch({
        id: 4107,
        status: 'PASSED',
        startTime: '2026-11-26T12:48:50.331Z',
        endTime: '2026-11-26T12:56:00.331Z',
        passed: 20,
        failed: 0,
        stream: 'ccd-regression',
        env: 'sit',
        runType: 'adhoc',
        scope: 'full',
        businessDate: '2026-11-26',
      }),
      mkLaunch({
        id: 4114,
        status: 'PASSED',
        startTime: '2026-11-26T10:55:10.331Z',
        endTime: '2026-11-26T11:04:00.331Z',
        passed: 25,
        failed: 0,
        stream: 'ncd-settlement',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
      }),
      mkLaunch({
        id: 4113,
        status: 'PASSED',
        startTime: '2026-11-25T14:55:10.331Z',
        endTime: '2026-11-25T15:04:00.331Z',
        passed: 25,
        failed: 0,
        stream: 'ncd-settlement',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
      }),
      mkLaunch({
        id: 4099,
        status: 'INTERRUPTED',
        startTime: '2026-11-26T12:15:28.141Z',
        endTime: '2026-11-26T12:18:38.141Z',
        passed: 6,
        failed: 2,
        stream: 'clearing-eod-batch',
        env: 'preprod',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
        ti: 1,
        si: 1,
      }),
      mkLaunch({
        id: 4098,
        status: 'PASSED',
        startTime: '2026-11-25T15:56:28.141Z',
        endTime: '2026-11-25T16:03:38.141Z',
        passed: 20,
        failed: 0,
        stream: 'clearing-eod-batch',
        env: 'preprod',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
      }),
      mkLaunch({
        id: 4097,
        status: 'FAILED',
        startTime: '2026-11-24T15:56:28.141Z',
        endTime: '2026-11-24T16:03:38.141Z',
        passed: 19,
        failed: 1,
        stream: 'clearing-eod-batch',
        env: 'preprod',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-24',
        ab: 1,
      }),
    ],
    risk: [
      mkLaunch({
        id: 4121,
        status: 'FAILED',
        startTime: '2026-11-26T12:25:10.331Z',
        endTime: '2026-11-26T12:34:00.331Z',
        passed: 19,
        failed: 6,
        stream: 'var-engine',
        env: 'sit',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
        ti: 2,
        pb: 2,
        ab: 1,
        si: 1,
      }),
      mkLaunch({
        id: 4120,
        status: 'FAILED',
        startTime: '2026-11-25T13:55:10.331Z',
        endTime: '2026-11-25T14:04:00.331Z',
        passed: 21,
        failed: 4,
        stream: 'var-engine',
        env: 'sit',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
        ti: 1,
        pb: 2,
        ab: 1,
      }),
      mkLaunch({
        id: 4122,
        status: 'PASSED',
        startTime: '2026-11-26T12:45:10.331Z',
        endTime: '2026-11-26T12:54:00.331Z',
        passed: 25,
        failed: 0,
        stream: 'var-engine',
        env: 'sit',
        runType: 'adhoc',
        scope: 'full',
      }),
      mkLaunch({
        id: 4128,
        status: 'FAILED',
        startTime: '2026-11-26T09:55:10.331Z',
        endTime: '2026-11-26T10:04:00.331Z',
        passed: 23,
        failed: 2,
        stream: 'frtb-stress',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
        ti: 1,
        ab: 1,
      }),
      mkLaunch({
        id: 4127,
        status: 'FAILED',
        startTime: '2026-11-25T14:55:10.331Z',
        endTime: '2026-11-25T15:04:00.331Z',
        passed: 24,
        failed: 1,
        stream: 'frtb-stress',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
        ab: 1,
      }),
      mkLaunch({
        id: 4132,
        status: 'PASSED',
        startTime: '2026-11-24T22:56:50.331Z',
        endTime: '2026-11-24T23:04:00.331Z',
        passed: 20,
        failed: 0,
        stream: 'margin-calc',
        env: 'staging',
        runType: 'smoke',
        scope: 'full',
        businessDate: '2026-11-24',
      }),
      mkLaunch({
        id: 4131,
        status: 'PASSED',
        startTime: '2026-11-23T15:56:50.331Z',
        endTime: '2026-11-23T16:04:00.331Z',
        passed: 20,
        failed: 0,
        stream: 'margin-calc',
        env: 'staging',
        runType: 'smoke',
        scope: 'full',
        businessDate: '2026-11-23',
      }),
    ],
    trading: [
      mkLaunch({
        id: 4139,
        status: 'PASSED',
        startTime: '2026-11-26T11:55:10.331Z',
        endTime: '2026-11-26T12:04:00.331Z',
        passed: 25,
        failed: 0,
        stream: 'oms-core',
        env: 'sit',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
      }),
      mkLaunch({
        id: 4138,
        status: 'PASSED',
        startTime: '2026-11-25T13:55:10.331Z',
        endTime: '2026-11-25T14:04:00.331Z',
        passed: 25,
        failed: 0,
        stream: 'oms-core',
        env: 'sit',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
      }),
      mkLaunch({
        id: 4141,
        status: 'PASSED',
        startTime: '2026-11-26T12:43:10.331Z',
        endTime: '2026-11-26T12:52:00.331Z',
        passed: 25,
        failed: 0,
        stream: 'oms-core',
        env: 'sit',
        runType: 'adhoc',
        scope: 'full',
      }),
      mkLaunch({
        id: 4146,
        status: 'PASSED',
        startTime: '2026-11-26T10:56:50.331Z',
        endTime: '2026-11-26T11:04:00.331Z',
        passed: 20,
        failed: 0,
        stream: 'fix-gateway',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
      }),
      mkLaunch({
        id: 4145,
        status: 'PASSED',
        startTime: '2026-11-25T14:56:50.331Z',
        endTime: '2026-11-25T15:04:00.331Z',
        passed: 20,
        failed: 0,
        stream: 'fix-gateway',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
      }),
      mkLaunch({
        id: 4147,
        status: 'IN_PROGRESS',
        startTime: '2026-11-26T12:56:00.331Z',
        endTime: null,
        passed: 12,
        failed: 0,
        total: 12,
        stream: 'fix-gateway',
        env: 'uat',
        runType: 'regression',
        scope: 'full',
      }),
      mkLaunch({
        id: 4153,
        status: 'FAILED',
        startTime: '2026-11-26T12:16:50.331Z',
        endTime: '2026-11-26T12:24:00.331Z',
        passed: 15,
        failed: 5,
        stream: 'algo-pricing',
        env: 'preprod',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-26',
        ti: 2,
        pb: 2,
        si: 1,
      }),
      mkLaunch({
        id: 4152,
        status: 'FAILED',
        startTime: '2026-11-25T15:56:50.331Z',
        endTime: '2026-11-25T16:04:00.331Z',
        passed: 19,
        failed: 1,
        stream: 'algo-pricing',
        env: 'preprod',
        runType: 'regression',
        scope: 'full',
        businessDate: '2026-11-25',
        ab: 1,
      }),
      mkLaunch({
        id: 4154,
        status: 'PASSED',
        startTime: '2026-11-26T12:00:10.331Z',
        endTime: '2026-11-26T12:04:00.331Z',
        passed: 10,
        failed: 0,
        stream: 'dropcopy-recon',
        env: 'sit',
        runType: 'adhoc',
        scope: 'full',
      }),
    ],
  };

  const streams = configs.map((cfg) =>
    evaluateStream(cfg, launchesByProject[cfg.project], SNAPSHOT_NOW, {
      rpVersion: RP_VERSION,
      source: `ReportPortal API (${RP_VERSION})`,
    }),
  );

  return {
    collectedAt: SNAPSHOT_NOW,
    viewer: {
      login: 'nick',
      displayName: 'nickhwyin',
      projects: ['clearing', 'risk', 'trading'],
      department: 'Post-Trade & Risk Technology',
    },
    rpBaseUrl: RP_UI_BASE,
    rpVersion: RP_VERSION,
    dataSource: 'live',
    streams,
  };
}

function renderHtml(el: ReactElement): string {
  return renderToStaticMarkup(createElement(I18nProvider, null, el));
}

beforeEach(() => {
  activateLocale('en');
});

describe('T01 — Business contract preservation (3-project, 10-stream executive dataset)', () => {
  const snap = buildExecutiveSnapshot();
  const sum = summarize(snap.streams);
  const projects = summarizeProjects(snap.streams, SNAPSHOT_NOW);
  const counts = countProjects(projects);
  const sigs = signalCounts(snap.streams);

  it('reconciles result coverage chain 10 -> 9 -> 8 -> 7 and named exclusion buckets (D2)', () => {
    expect([sum.coverage.total, sum.coverage.withResult, sum.coverage.onTime, sum.coverage.counted]).toEqual([10, 9, 8, 7]);
    const excludedCount = EXCLUSIONS.reduce((n, b) => n + sum.coverage.buckets[b].length, 0);
    expect(sum.coverage.counted + excludedCount).toBe(10);
    expect(sum.coverage.buckets.unavailable.map((s) => s.key)).toEqual([]);
    expect(sum.coverage.buckets['no-result'].map((s) => s.key)).toEqual(['trading/dropcopy-recon-sit']);
    expect(sum.coverage.buckets.overdue.map((s) => s.key)).toEqual(['risk/margin-calc-smoke-staging']);
    expect(sum.coverage.buckets.incomplete.map((s) => s.key)).toEqual(['clearing/clearing-eod-batch-preprod']);
  });

  it('computes exact aggregate pass rate 143/160 (89.375%) and like-for-like -5.625 pp over counted streams only (D2, D5, D8)', () => {
    expect(sum.aggregate.streams).toBe(7);
    expect(sum.aggregate.passed).toBe(143);
    expect(sum.aggregate.total).toBe(160);
    expect(sum.aggregate.rate).toBeCloseTo(143 / 160, 8);
    expect(sum.aggregate.pairedStreams).toBe(7);
    expect(sum.aggregate.likeForLikePp).toBeCloseTo(-5.625, 6);
  });

  it('matches exact display states, execution problems (1), running (1), and project partition (3/0/0)', () => {
    expect(sum.byState).toEqual({ Critical: 4, Attention: 1, Stale: 1, Unavailable: 0, NoResult: 1, Healthy: 3 });
    expect(sigs).toEqual({
      counted: 7,
      failedCases: 4,
      allPassed: 3,
      withLatestRun: 9,
      interrupted: 1,
      setupFailures: 0,
      noCases: 0,
      running: 1,
    });
    expect(counts.total).toBe(3);
    expect(counts.teams).toBe(3);
    expect(counts.byStatus).toEqual({ attention: 3, gaps: 0, ontrack: 0 });
    expect(counts.actionSignals).toEqual({ quality: 3, execution: 1, reporting: 3 });
  });

  it('enforces exact P6/D4 project priority order #1 risk -> #2 trading -> #3 clearing and exact per-project metrics', () => {
    expect(projects.map((p) => p.project)).toEqual(['risk', 'trading', 'clearing']);
    const [risk, trading, clearing] = projects;

    // #1 risk (6 failed beats trading's -20 pp drop under D4)
    expect(risk.status).toBe('attention');
    expect(risk.current).toBe(2);
    expect(risk.total).toBe(3);
    expect(risk.gapsByBucket).toEqual({ overdue: 1 });
    expect(risk.passed).toBe(42);
    expect(risk.cases).toBe(50);
    expect(risk.passRate).toBeCloseTo(0.84, 8);
    expect(risk.changePp).toBeCloseTo(-6.0, 6);
    expect(risk.downStreams).toBe(2);
    expect(risk.executionIssues).toBe(0);
    expect(risk.lead.key).toBe('risk/var-engine-regression-sit');
    expect(t(risk.action!)).toBe('Ask Team Market Risk to triage 2 uninvestigated failures in VaR engine regression SIT');
    expect(t(shortAction(risk.action!))).toBe('Triage 2 uninvestigated failures');

    // #2 trading
    expect(trading.status).toBe('attention');
    expect(trading.current).toBe(3);
    expect(trading.total).toBe(4);
    expect(trading.gapsByBucket).toEqual({ 'no-result': 1 });
    expect(trading.passed).toBe(60);
    expect(trading.cases).toBe(65);
    expect(trading.passRate).toBeCloseTo(60 / 65, 8);
    expect(trading.changePp).toBeCloseTo(-400 / 65, 6);
    expect(trading.downStreams).toBe(1);
    expect(trading.running).toBe(1);
    expect(trading.lead.key).toBe('trading/algo-pricing-preprod');
    expect(t(trading.action!)).toBe('Ask Team Equities Trading to triage 2 uninvestigated failures in Algo pricing engine Pre-Prod');

    // #3 clearing
    expect(clearing.status).toBe('attention');
    expect(clearing.current).toBe(2);
    expect(clearing.total).toBe(3);
    expect(clearing.gapsByBucket).toEqual({ incomplete: 1 });
    expect(clearing.passed).toBe(41);
    expect(clearing.cases).toBe(45);
    expect(clearing.passRate).toBeCloseTo(41 / 45, 8);
    expect(clearing.changePp).toBeCloseTo(-200 / 45, 6);
    expect(clearing.downStreams).toBe(1);
    expect(clearing.executionIssues).toBe(1);
    expect(clearing.lead.key).toBe('clearing/ccd-regression-sit');
    expect(t(clearing.action!)).toBe('Ask Team Clearing to triage 2 uninvestigated failures in CCD regression SIT');
  });

  it('produces exact ReportPortal drill-down launch URLs including partial and no-result fallbacks', () => {
    const byKey = new Map(snap.streams.map((s) => [s.key, s]));
    expect(evidenceFor(byKey.get('risk/var-engine-regression-sit')!, snap).href).toBe(
      'http://rp-2607.localhost:18080/ui/#risk/launches/all/4121',
    );
    expect(evidenceFor(byKey.get('trading/algo-pricing-preprod')!, snap).href).toBe(
      'http://rp-2607.localhost:18080/ui/#trading/launches/all/4153',
    );
    expect(evidenceFor(byKey.get('clearing/ccd-regression-sit')!, snap).href).toBe(
      'http://rp-2607.localhost:18080/ui/#clearing/launches/all/4105',
    );
    expect(evidenceFor(byKey.get('clearing/clearing-eod-batch-preprod')!, snap).href).toBe(
      'http://rp-2607.localhost:18080/ui/#clearing/launches/all/4099',
    );
    expect(evidenceFor(byKey.get('risk/margin-calc-smoke-staging')!, snap).href).toBe(
      'http://rp-2607.localhost:18080/ui/#risk/launches/all/4132',
    );
    expect(evidenceFor(byKey.get('trading/dropcopy-recon-sit')!, snap).href).toBe(
      'http://rp-2607.localhost:18080/ui/#trading/launches/all',
    );
  });

  it('enforces qualification allowlist, DEBUG exclusion, conflicting attributes, D8 skipped denominator, and D5 scope tolerance', () => {
    const cfg = baseConfig({
      id: 'strict-stream',
      project: 'clearing',
      team: 'Clearing',
      name: 'Strict stream',
      environment: 'SIT',
      match: { 'pf.stream': 'strict', 'pf.env': 'sit' },
      allowedRunTypes: ['regression'],
    });
    const launches: RpLaunch[] = [
      // DEBUG mode -> excluded
      mkLaunch({ id: 1, mode: 'DEBUG', status: 'PASSED', startTime: '2026-11-26T12:50:00Z', endTime: '2026-11-26T12:55:00Z', passed: 10, failed: 0, stream: 'strict', env: 'sit', runType: 'regression', scope: 'full' }),
      // Missing pf.run_type -> excluded
      mkLaunch({ id: 2, status: 'PASSED', startTime: '2026-11-26T12:40:00Z', endTime: '2026-11-26T12:45:00Z', passed: 10, failed: 0, stream: 'strict', env: 'sit', scope: 'full' }),
      // Conflicting pf.run_type -> excluded
      mkLaunch({ id: 3, status: 'PASSED', startTime: '2026-11-26T12:30:00Z', endTime: '2026-11-26T12:35:00Z', passed: 10, failed: 0, stream: 'strict', env: 'sit', runType: 'regression', scope: 'full', attributes: [{ key: 'pf.run_type', value: 'adhoc' }] }),
      // Conflicting selector pf.env -> does not match stream at all
      mkLaunch({ id: 4, status: 'PASSED', startTime: '2026-11-26T12:20:00Z', endTime: '2026-11-26T12:25:00Z', passed: 10, failed: 0, stream: 'strict', env: 'sit', runType: 'regression', scope: 'full', attributes: [{ key: 'pf.env', value: 'uat' }] }),
      // Latest qualified: 3 passed, 1 failed, 1 skipped (total 5) -> D8 pass rate = 3/5 = 0.6 (60%)
      mkLaunch({ id: 5, status: 'FAILED', startTime: '2026-11-26T12:00:00Z', endTime: '2026-11-26T12:10:00Z', passed: 3, failed: 1, skipped: 1, total: 5, stream: 'strict', env: 'sit', runType: 'regression', scope: 'full' }),
      // Previous comparable with >10% scope drift (total 10 vs 5) -> low confidence
      mkLaunch({ id: 6, status: 'PASSED', startTime: '2026-11-25T12:00:00Z', endTime: '2026-11-25T12:10:00Z', passed: 10, failed: 0, total: 10, stream: 'strict', env: 'sit', runType: 'regression', scope: 'full' }),
    ];

    const res = evaluateStream(cfg, launches, SNAPSHOT_NOW, { rpVersion: RP_VERSION, source: 'test' });
    expect(res.latest?.launchId).toBe(5);
    expect(res.latest?.passRate).toBeCloseTo(0.6, 8);
    expect(passRate({ passed: 3, failed: 1, skipped: 1, other: 0, total: 5 })).toBeCloseTo(0.6, 8);
    expect(res.previous?.launchId).toBe(6);
    expect(res.changeConfidence).toBe('low');
    expect(res.excluded.map((e) => e.launchId).sort()).toEqual([1, 2, 3]);
    // Low-confidence stream is excluded from portfolio like-for-like pp (D5)
    expect(summarize([res]).aggregate.likeForLikePp).toBeNull();
    expect(summarize([res]).aggregate.pairedStreams).toBe(0);
    // Authorization filter drops unauthorized projects
    expect(filterForViewer([res], ['other'])).toEqual([]);
  });
});

describe('T02 — Decision Integrity (DI-01 .. DI-06)', () => {
  const snap = buildExecutiveSnapshot();

  it('DI-01: unavailable source shows No current result + Unknown execution + dated snapshot, never healthy', () => {
    const cfg = baseConfig({
      id: 'outage-smoke',
      project: 'pricing',
      team: 'Pricing',
      name: 'Pricing smoke',
      environment: 'SIT',
      match: { 'pf.stream': 'pricing-smoke', 'pf.env': 'sit' },
    });
    const lastGood = new Date('2026-11-26T12:00:00.000Z');
    const unavailableStream = evaluateStream(
      cfg,
      [
        mkLaunch({
          id: 9001,
          status: 'PASSED',
          startTime: '2026-11-26T11:45:00.000Z',
          endTime: '2026-11-26T11:55:00.000Z',
          passed: 20,
          failed: 0,
          stream: 'pricing-smoke',
          env: 'sit',
          runType: 'regression',
          scope: 'full',
        }),
      ],
      SNAPSHOT_NOW,
      {
        rpVersion: RP_VERSION,
        source: 'test',
        unavailable: {
          httpStatus: 503,
          since: new Date('2026-11-26T12:40:00.000Z'),
          lastAttemptAt: SNAPSHOT_NOW,
          lastGoodAt: lastGood,
        },
      },
    );

    expect(displayState(unavailableStream)).toBe('Unavailable');
    expect(coverageOf(unavailableStream)).toBe('unavailable');
    expect(signalsOf(unavailableStream)).toEqual({ quality: 'no-current-result', execution: null, reporting: 'unavailable' });

    const outSnap: PortfolioSnapshot = { ...snap, streams: [unavailableStream] };
    const outProjects = summarizeProjects(outSnap.streams, SNAPSHOT_NOW);
    const execHtml = renderHtml(
      createElement(ExecutiveSummary, {
        summary: summarize(outSnap.streams),
        counts: countProjects(outProjects),
        signals: signalCounts(outSnap.streams),
        projects: outProjects,
        filters: EMPTY_FILTERS,
        onFilter: () => {},
      }),
    );
    expect(execHtml).toContain('Unknown — source unavailable');
    expect(execHtml).not.toContain('No execution problems reported');

    const tableHtml = renderHtml(
      createElement(ProjectTable, {
        projects: outProjects,
        snapshot: outSnap,
        now: SNAPSHOT_NOW,
        expanded: new Set(['pricing']),
        selected: '',
        onToggle: () => {},
        onOpen: () => {},
      }),
    );
    expect(tableHtml).toContain('No current result');
    expect(tableHtml).toContain('Unknown');
    expect(tableHtml).toContain('Last known 100.0%');
    expect(tableHtml).not.toContain('No problems');

    const panelHtml = renderHtml(
      createElement(ProjectPanel, {
        p: outProjects[0],
        snapshot: outSnap,
        now: SNAPSHOT_NOW,
        modal: false,
        onClose: () => {},
      }),
    );
    expect(panelHtml).toContain('Last known snapshot captured');
    expect(panelHtml).toContain('Open last known run #9001');
  });

  it('DI-01 (auth fail-closed): HttpPortfolioApi fails closed on 401 with PortfolioAuthError and surfaces HTTP 403 cleanly for snapshot clearing (F-01)', async () => {
    const api401 = new HttpPortfolioApi({
      session: { getBearerToken: () => 'tok', getLoginUrl: () => '/ui/#login' },
      fetchImpl: async () => new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 }),
    });
    await expect(api401.getPortfolio()).rejects.toBeInstanceOf(PortfolioAuthError);

    const api403 = new HttpPortfolioApi({
      session: { getBearerToken: () => 'tok', getLoginUrl: () => '/ui/#login' },
      fetchImpl: async () => new Response(JSON.stringify({ error: 'forbidden' }), { status: 403 }),
    });
    await expect(api403.getPortfolio()).rejects.toMatchObject({ name: 'PortfolioApiError', code: 'http', httpStatus: 403 });
    expect(new PortfolioApiError('http', 'HTTP 403', 403).httpStatus).toBe(403);
  });

  it('DI-02: empty scope never renders 0 of 0 healthy or "No execution problems reported"', () => {
    const emptyStreams: StreamSnapshot[] = [];
    const emptyProjects = summarizeProjects(emptyStreams, SNAPSHOT_NOW);
    const execHtml = renderHtml(
      createElement(ExecutiveSummary, {
        summary: summarize(emptyStreams),
        counts: countProjects(emptyProjects),
        signals: signalCounts(emptyStreams),
        projects: emptyProjects,
        filters: EMPTY_FILTERS,
        onFilter: () => {},
      }),
    );
    expect(execHtml).toContain('No streams in scope');
    expect(execHtml).toContain('No projects in scope');
    expect(execHtml).not.toContain('0 of 0');
    expect(execHtml).not.toContain('No execution problems reported');
    expect(execHtml).not.toContain('100.0%');

    const mgmtHtml = renderHtml(
      createElement(ManagementAttention, {
        projects: emptyProjects,
        totalInPortfolio: 3,
        snapshot: snap,
        inTable: new Set<string>(),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(mgmtHtml).toContain('No projects match the current scope');
    expect(mgmtHtml).not.toContain('every stream in scope is current, complete and passing');
    expect(mgmtHtml).toContain('Clear scope filters');
  });

  it('DI-03: interrupted run leads with incomplete/partial, withholds delta, isolates trend polyline, preserves #4099 link', () => {
    const interrupted = snap.streams.find((s) => s.key === 'clearing/clearing-eod-batch-preprod')!;
    expect(interrupted.latest?.status).toBe('INTERRUPTED');
    expect(interrupted.changePp).toBeNull();
    expect(isIncompleteExecution(interrupted.latest!)).toBe(true);
    expect(isCompletedQualified(interrupted.latest!)).toBe(false);
    expect(compactStreamRisk(interrupted)).toBe('Interrupted · Partial 8/20');

    const ev = evidenceFor(interrupted, snap);
    expect(ev.partial).toBe(true);
    expect(ev.href).toBe('http://rp-2607.localhost:18080/ui/#clearing/launches/all/4099');

    const rowHtml = renderHtml(
      createElement(
        'table',
        null,
        createElement('tbody', null, createElement(StreamTableRow, { s: interrupted, snapshot: snap, now: SNAPSHOT_NOW, showSpark: true })),
      ),
    );
    expect(rowHtml).toContain('Incomplete run');
    expect(rowHtml).toContain('Partial: 8/20 cases');
    expect(rowHtml).toContain('Partial run #4099');
    expect(rowHtml).toContain('#clearing/launches/all/4099');
    expect(rowHtml).not.toContain('75.0%');
    expect(rowHtml).not.toContain('−25.0 pp');

    // Sparkline SVG connects ONLY the 2 completed runs (#4097, #4098) -> 1 M and 1 L command; #4099 is isolated marker
    const sparkHtml = renderHtml(createElement(Sparkline, { s: interrupted, width: 92, height: 26 }));
    const pathMatch = sparkHtml.match(/<path d="([^"]+)" class="spark__line"/);
    expect(pathMatch).not.toBeNull();
    expect(pathMatch![1].split(' ').length).toBe(2); // only 2 completed points linked
    expect(sparkHtml).toContain('spark__pt--interrupted');
  });

  it('DI-04: overdue passing stream leads with Overdue, labels Last known 100.0%, uses non-green style, and distinguishes historical execution', () => {
    const stale = snap.streams.find((s) => s.key === 'risk/margin-calc-smoke-staging')!;
    expect(stale.freshness.state).toBe('stale');
    expect(coverageOf(stale)).toBe('overdue');
    expect(signalsOf(stale).quality).toBe('no-current-result');

    const rowHtml = renderHtml(
      createElement(
        'table',
        null,
        createElement('tbody', null, createElement(StreamTableRow, { s: stale, snapshot: snap, now: SNAPSHOT_NOW })),
      ),
    );
    expect(rowHtml).toContain('pill-overdue');
    expect(rowHtml).toContain('Last known 100.0%');
    expect(rowHtml).toContain('Not current');
    expect(rowHtml).toContain('Last known: no problems (overdue)');
    expect(rowHtml).not.toContain('status-inline--ontrack');
    expect(rowHtml).not.toContain('state-label--healthy');

    // Single-stream overdue project roll-up must be Reporting follow-up (gaps), never On track
    const overdueProj = summarizeProjects([stale], SNAPSHOT_NOW);
    expect(overdueProj[0].status).toBe('gaps');
    expect(overdueProj[0].passRate).toBeNull();
    const pTableHtml = renderHtml(
      createElement(ProjectTable, {
        projects: overdueProj,
        snapshot: { ...snap, streams: [stale] },
        now: SNAPSHOT_NOW,
        expanded: new Set<string>(),
        selected: '',
        onToggle: () => {},
        onOpen: () => {},
      }),
    );
    expect(pTableHtml).toContain('Not current');
    expect(pTableHtml).toContain('Last known: no problems (overdue)');

    // F-02 regression: Executive Summary Execution Reliability must also distinguish overdue-only historical runs
    const overdueExecHtml = renderHtml(
      createElement(ExecutiveSummary, {
        summary: summarize([stale]),
        counts: countProjects(overdueProj),
        signals: signalCounts([stale]),
        projects: overdueProj,
        filters: EMPTY_FILTERS,
        onFilter: () => {},
      }),
    );
    expect(overdueExecHtml).toContain('Not current');
    expect(overdueExecHtml).toContain('Last known: no problems (overdue)');
    expect(overdueExecHtml).not.toContain('No execution problems reported');
  });

  it('DI-05: snapshot time rendered verbatim and running stream clearly labelled as observed snapshot state', () => {
    const topHtml = renderHtml(
      createElement(TopBar, {
        snapshot: snap,
        refreshing: false,
        onRefresh: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        now: SNAPSHOT_NOW,
      }),
    );
    expect(topHtml).toContain('dateTime="2026-11-26T13:05:18.069Z"');
    expect(topHtml).toContain('Captured');

    const running = snap.streams.find((s) => s.key === 'trading/fix-gateway-conformance-uat')!;
    const rowHtml = renderHtml(
      createElement(
        'table',
        null,
        createElement('tbody', null, createElement(StreamTableRow, { s: running, snapshot: snap, now: SNAPSHOT_NOW })),
      ),
    );
    expect(rowHtml).toContain('Running at snapshot (12/~20)');
  });

  it('DI-06: global scope updates summary+attention+table; table-only filters affect ONLY table and mark hidden attention items', () => {
    const TABLE_ONLY: (keyof Filters)[] = ['health', 'coverage', 'sig', 'pstatus'];
    // Global filter: team=Market Risk -> narrows everything to 1 project / 3 streams
    const globalF: Filters = { ...EMPTY_FILTERS, team: ['Market Risk'] };
    const globalScope = applyFilters(snap.streams, globalF, TABLE_ONLY);
    expect(globalScope).toHaveLength(3);
    expect(summarizeProjects(globalScope, SNAPSHOT_NOW).map((p) => p.project)).toEqual(['risk']);
    expect(summarize(globalScope).aggregate.rate).toBeCloseTo(0.84, 8);

    // Table-only filter: pstatus=['ontrack'] -> 0 projects in table, but Summary & Attention keep all 3 projects
    const tableOnlyF: Filters = { ...EMPTY_FILTERS, pstatus: ['ontrack'] };
    const scopeAfterTableFilter = applyFilters(snap.streams, tableOnlyF, TABLE_ONLY);
    expect(scopeAfterTableFilter).toHaveLength(10);
    const scopedProjects = summarizeProjects(scopeAfterTableFilter, SNAPSHOT_NOW);
    const visibleProjects = scopedProjects.filter((p) => tableOnlyF.pstatus.includes(p.status));
    expect(visibleProjects).toHaveLength(0);

    const mgmtHtml = renderHtml(
      createElement(ManagementAttention, {
        projects: scopedProjects,
        totalInPortfolio: 3,
        snapshot: snap,
        inTable: new Set(visibleProjects.map((p) => p.project)),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(mgmtHtml).toContain('Outside table filters');
    expect(mgmtHtml).toContain('risk');
    expect(mgmtHtml).toContain('trading');
    expect(mgmtHtml).toContain('clearing');

    // Empty Streams view when table-only filter yields 0 rows renders Clear table filters
    const emptyMatrixTableHtml = renderHtml(
      createElement(PortfolioMatrix, {
        streams: [],
        group: 'project',
        sort: 'priority',
        now: SNAPSHOT_NOW,
        snapshot: snap,
        onClearFilters: () => {},
      }),
    );
    expect(emptyMatrixTableHtml).toContain('No results match these filters.');
    expect(emptyMatrixTableHtml).toContain('Clear table filters');

    // F-03 regression: empty Streams view from global scope (no table filters) offers Clear scope filters, not dead Clear table filters
    const emptyMatrixScopeHtml = renderHtml(
      createElement(PortfolioMatrix, {
        streams: [],
        group: 'project',
        sort: 'priority',
        now: SNAPSHOT_NOW,
        snapshot: snap,
        onClearScope: () => {},
      }),
    );
    expect(emptyMatrixScopeHtml).toContain('Clear scope filters');
    expect(emptyMatrixScopeHtml).not.toContain('Clear table filters');
  });
});

describe('T05 — Locale compatibility (en, zh-CN, zh-TW / zh-HK)', () => {
  const snap = buildExecutiveSnapshot();
  const projects = summarizeProjects(snap.streams, SNAPSHOT_NOW);

  it('maps zh-HK and zh-Hant to zh-TW (Traditional Chinese with zh-HK formatting)', () => {
    expect(matchBrowserLanguage('zh-HK')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh-Hant-HK')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh-TW')).toBe('zh-TW');
    expect(matchBrowserLanguage('zh-CN')).toBe('zh-CN');
    expect(matchBrowserLanguage('en-US')).toBe('en');
  });

  it('renders ExecutiveSummary, ManagementAttention, ProjectTable, and ProjectPanel with zero raw message keys in en, zh-CN, zh-TW', () => {
    const locales: AppLocale[] = ['en', 'zh-CN', 'zh-TW'];
    for (const loc of locales) {
      activateLocale(loc);
      const html =
        renderHtml(
          createElement(ExecutiveSummary, {
            summary: summarize(snap.streams),
            counts: countProjects(projects),
            signals: signalCounts(snap.streams),
            projects,
            filters: EMPTY_FILTERS,
            onFilter: () => {},
          }),
        ) +
        renderHtml(
          createElement(ManagementAttention, {
            projects,
            totalInPortfolio: 3,
            snapshot: snap,
            inTable: new Set(projects.map((p) => p.project)),
            selected: '',
            onOpen: () => {},
            onClearScope: () => {},
          }),
        ) +
        renderHtml(
          createElement(ProjectPanel, {
            p: projects[0],
            snapshot: snap,
            now: SNAPSHOT_NOW,
            modal: false,
            onClose: () => {},
          }),
        );
      expect(html, `raw key leak in ${loc}`).not.toMatch(/\b(exec|mgmt|comparison|cx|pstatus|signal|coverage|action)\.[a-zA-Z]/);
    }
    activateLocale('en');
  });
});

describe('T06 — Scalability & Portfolio Topologies (all 7 shapes)', () => {
  const execSnap = buildExecutiveSnapshot();

  it('1-project topology renders solo lead without Next in priority list', () => {
    const oneStreams = execSnap.streams.filter((s) => s.config.project === 'risk');
    const oneProjects = summarizeProjects(oneStreams, SNAPSHOT_NOW);
    expect(countProjects(oneProjects)).toMatchObject({ total: 1, byStatus: { attention: 1, gaps: 0, ontrack: 0 } });
    const html = renderHtml(
      createElement(ManagementAttention, {
        projects: oneProjects,
        totalInPortfolio: 1,
        snapshot: { ...execSnap, streams: oneStreams },
        inTable: new Set(['risk']),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(html).toContain('attention-grid solo');
    expect(html).not.toContain('Next in priority');
  });

  it('25-project scale topology reconciles exact counts and discloses progressive Show N more projects', async () => {
    const now = new Date();
    const snap25 = await new DemoPortfolioApi(now, 25).getPortfolio();
    const projects25 = summarizeProjects(snap25.streams, snap25.collectedAt);
    const counts25 = countProjects(projects25);
    const sum25 = summarize(snap25.streams);
    expect(projects25).toHaveLength(25);
    expect(counts25.byStatus.attention + counts25.byStatus.gaps + counts25.byStatus.ontrack).toBe(25);
    expect(projects25.reduce((n, p) => n + p.current, 0)).toBe(sum25.coverage.counted);
    expect(projects25.reduce((n, p) => n + p.cases, 0)).toBe(sum25.aggregate.total);

    const html = renderHtml(
      createElement(ManagementAttention, {
        projects: projects25,
        totalInPortfolio: 25,
        snapshot: snap25,
        inTable: new Set(projects25.map((p) => p.project)),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(html).toContain('Next in priority');
    expect(html).toMatch(/Show \d+ more projects/);
  });

  it('all-healthy topology shows explicit on-track message distinct from empty scope', () => {
    const healthyOnly = execSnap.streams.filter((s) => displayState(s) === 'Healthy');
    const projects = summarizeProjects(healthyOnly, SNAPSHOT_NOW);
    const counts = countProjects(projects);
    expect(counts.byStatus).toEqual({ attention: 0, gaps: 0, ontrack: 2 });
    const html = renderHtml(
      createElement(ManagementAttention, {
        projects,
        totalInPortfolio: 2,
        snapshot: { ...execSnap, streams: healthyOnly },
        inTable: new Set(projects.map((p) => p.project)),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(html).toContain('All 2 projects are on track in this scope');
    expect(html).toContain('No project needs attention: every stream in scope is current, complete and passing.');
  });

  it('reporting-follow-up-only topology leads with First reporting follow-up and 0 management action', () => {
    const gapsOnly = execSnap.streams.filter((s) => s.key === 'risk/margin-calc-smoke-staging' || s.key === 'trading/dropcopy-recon-sit');
    const projects = summarizeProjects(gapsOnly, SNAPSHOT_NOW);
    const counts = countProjects(projects);
    expect(counts.byStatus).toEqual({ attention: 0, gaps: 2, ontrack: 0 });
    const html = renderHtml(
      createElement(ManagementAttention, {
        projects,
        totalInPortfolio: 2,
        snapshot: { ...execSnap, streams: gapsOnly },
        inTable: new Set(projects.map((p) => p.project)),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(html).toContain('First reporting follow-up');
    expect(html).not.toContain('First follow-up');
  });

  it('mixed management-action topology (8-project demo) partitions attention + gaps + ontrack cleanly', async () => {
    const now = new Date();
    const demo8 = await new DemoPortfolioApi(now, 8).getPortfolio();
    const p8 = summarizeProjects(demo8.streams, demo8.collectedAt);
    const c8 = countProjects(p8);
    expect(c8.total).toBe(8);
    expect(c8.byStatus).toEqual({ attention: 5, gaps: 1, ontrack: 2 });
    expect(p8.filter((p) => p.status === 'gaps')[0].project).toBe('pricing-service');
  });

  it('empty scope topology (0 projects, 0 streams) maintains DI-02 invariants', () => {
    const emptyP = summarizeProjects([], SNAPSHOT_NOW);
    const c0 = countProjects(emptyP);
    const s0 = summarize([]);
    expect(c0).toEqual({ total: 0, teams: 0, byStatus: { attention: 0, gaps: 0, ontrack: 0 }, actionSignals: { quality: 0, execution: 0, reporting: 0 } });
    expect(s0.aggregate.rate).toBeNull();
    expect(s0.coverage.total).toBe(0);
  });
});

// Keep `triageCompare` verified independently on the 10-stream executive dataset
describe('T01 — Stream D4 investigation ordering on 10-stream executive dataset', () => {
  it('orders all 10 streams strictly by D4 rules', () => {
    const snap = buildExecutiveSnapshot();
    const ordered = [...snap.streams].sort(triageCompare).map((s) => s.key);
    expect(ordered).toEqual([
      'risk/var-engine-regression-sit',
      'trading/algo-pricing-preprod',
      'clearing/ccd-regression-sit',
      'clearing/clearing-eod-batch-preprod',
      'risk/frtb-stress-uat',
      'risk/margin-calc-smoke-staging',
      'trading/dropcopy-recon-sit',
      'clearing/ncd-settlement-uat',
      'trading/fix-gateway-conformance-uat',
      'trading/oms-core-regression-sit',
    ]);
  });
});
