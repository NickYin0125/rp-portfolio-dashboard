/**
 * Direction D Decision Integrity (DI-01..DI-06) & ProjectPanel compact summary unit tests.
 * Uses pure browser-safe TypeScript and DemoPortfolioApi (no Node built-ins or external files).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { DemoPortfolioApi, PortfolioApiError, PortfolioAuthError, shouldClearSnapshotOnError } from '../data/api';
import { summarize } from '../domain/portfolio';
import { countProjects, executionFreshness, signalCounts, summarizeProjects } from '../domain/projects';
import type { PortfolioSnapshot, StreamSnapshot } from '../domain/types';
import { activateLocale, type AppLocale } from '../i18n/intl';
import { t } from '../i18n/t';
import { EMPTY_FILTERS } from '../state/route';
import { evidenceFor, isCompletedQualified, isIncompleteExecution } from './triage';
import { compactStreamRisk } from './ProjectPanel';
import { ExecutiveSummary, ManagementAttention, ProjectTable } from './portfolio';
import { PortfolioMatrix, TopBar } from './overview';

let demoSnap: PortfolioSnapshot;

const demoStream = (project: string, id: string): StreamSnapshot =>
  demoSnap.streams.find((s) => s.config.project === project && s.config.id === id)!;

function renderHtml(el: ReactElement): string {
  return renderToStaticMarkup(el);
}

beforeAll(async () => {
  activateLocale('en');
  demoSnap = await new DemoPortfolioApi(new Date(), 8).getPortfolio();
});

describe('DI-03: incomplete / interrupted runs excluded from trend and named partial', () => {
  it('distinguishes completed qualified runs from interrupted and zero-case runs', () => {
    const interrupted = demoStream('member-portal', 'ui-regression-uat');
    expect(interrupted.latest!.status).toBe('INTERRUPTED');
    expect(isIncompleteExecution(interrupted.latest!)).toBe(true);
    expect(isCompletedQualified(interrupted.latest!)).toBe(false);
    expect(isCompletedQualified(interrupted.previous!)).toBe(true);

    const zeroCase = {
      ...interrupted.previous!,
      counts: { passed: 0, failed: 0, skipped: 0, other: 0, total: 0 },
      passRate: null,
    };
    expect(isIncompleteExecution(zeroCase)).toBe(true);
    expect(isCompletedQualified(zeroCase)).toBe(false);
  });

  it('names partial run evidence explicitly', () => {
    activateLocale('en');
    const interrupted = demoStream('member-portal', 'ui-regression-uat');
    const ev = evidenceFor(interrupted, demoSnap);
    expect(ev.partial).toBe(true);
    expect(t(ev.buttonLabel)).toBe(`Open partial run #${interrupted.latest!.launchId}`);
    expect(t(ev.linkLabel)).toBe(`Partial run #${interrupted.latest!.launchId}`);
    expect(t(ev.caption)).toMatch(/partial and excluded from pass rate/i);
  });
});

describe('DI-04: overdue / stale streams marked historical and non-current', () => {
  it('names overdue run evidence as historical last known run', () => {
    activateLocale('en');
    const stale = demoStream('risk-engine', 'weekly-performance-uat');
    expect(stale.freshness.state).toBe('stale');
    const ev = evidenceFor(stale, demoSnap);
    expect(ev.historical).toBe(true);
    expect(t(ev.buttonLabel)).toBe(`Open last known run #${stale.latest!.launchId}`);
    expect(t(ev.caption)).toMatch(/Overdue/i);
  });
});

describe('ProjectPanel collapsed Other Streams compact risk summary (all 3 locales)', () => {
  it('summarizes failed, overdue, interrupted, unavailable, no-result, setup-failure, and running streams clearly', () => {
    activateLocale('en');
    expect(compactStreamRisk(demoStream('risk-engine', 'daily-regression-sit'))).toBe('Critical · 61/480 failed · −9.4 pp');
    expect(compactStreamRisk(demoStream('risk-engine', 'weekly-performance-uat'))).toMatch(/^Overdue .* · Last known 100\.0%$/);
    expect(compactStreamRisk(demoStream('superadmin_personal', 'sdk-acceptance-local'))).toMatch(/^Overdue .* · Last known 60\.0% \(2 failed\)$/);
    expect(compactStreamRisk(demoStream('member-portal', 'ui-regression-uat'))).toBe('Interrupted · Partial 137/290');
    expect(compactStreamRisk(demoStream('member-portal', 'accessibility-checks-sit'))).toBe('No qualified run');
    expect(compactStreamRisk(demoStream('pricing-service', 'api-smoke-sit'))).toBe('Unavailable · HTTP 503');
    expect(compactStreamRisk(demoStream('collateral-service', 'eod-batch-sit'))).toBe('Attention · Setup failure (58/58 passed)');
    expect(compactStreamRisk(demoStream('posttrade-clearing', 'ncd-regression-sit'))).toBe('Healthy · 100.0% · Running at snapshot');
  });

  it('renders without raw message ids in en, zh-CN, and zh-TW', () => {
    const locales: AppLocale[] = ['en', 'zh-CN', 'zh-TW'];
    for (const loc of locales) {
      activateLocale(loc);
      for (const s of demoSnap.streams) {
        const text = compactStreamRisk(s);
        expect(text.length, `${loc} ${s.key}`).toBeGreaterThan(2);
        expect(text, `${loc} ${s.key}`).not.toMatch(/\b(cx|state|coverage|evidence)\.[a-zA-Z]/);
      }
    }
    activateLocale('en');
  });
});

describe('RC2 targeted defect regressions (F-01, F-02, F-03, UI-01, UI-02, UI-04)', () => {
  it('F-01 (DI-01): flags 401, signed-out, and 403 forbidden for immediate snapshot clearing, never transient 5xx', () => {
    expect(shouldClearSnapshotOnError(new PortfolioAuthError('unauthorized', '/ui/#login'))).toBe(true);
    expect(shouldClearSnapshotOnError(new PortfolioAuthError('missing_session', '/ui/#login'))).toBe(true);
    expect(shouldClearSnapshotOnError(new PortfolioApiError('http', 'HTTP 403', 403))).toBe(true);
    expect(shouldClearSnapshotOnError(new PortfolioApiError('http', 'HTTP 502', 502))).toBe(false);
    expect(shouldClearSnapshotOnError(new PortfolioApiError('network', 'offline'))).toBe(false);
  });

  it('F-02 (DI-04): ExecutiveSummary Execution Reliability shows Not current / historical status on overdue-only scope', () => {
    activateLocale('en');
    const stale = demoStream('risk-engine', 'weekly-performance-uat');
    expect(executionFreshness([stale])).toEqual({ currentWithLatestRun: 0, staleWithLatestRun: 1 });
    expect(executionFreshness(demoSnap.streams).currentWithLatestRun).toBeGreaterThan(0);

    const overdueProjects = summarizeProjects([stale], demoSnap.collectedAt);
    const html = renderHtml(
      createElement(ExecutiveSummary, {
        summary: summarize([stale]),
        counts: countProjects(overdueProjects),
        signals: signalCounts([stale]),
        projects: overdueProjects,
        filters: EMPTY_FILTERS,
        onFilter: () => {},
      }),
    );
    expect(html).toContain('Not current');
    expect(html).toContain('Last known: no problems (overdue)');
    expect(html).not.toContain('No execution problems reported');
    expect(html).not.toContain('latest runs had a problem');

    // Overdue stream whose last run had an execution problem (interrupted)
    const staleInterrupted: StreamSnapshot = {
      ...stale,
      latest: { ...stale.latest!, status: 'INTERRUPTED' },
    };
    const staleIntProjects = summarizeProjects([staleInterrupted], demoSnap.collectedAt);
    const intHtml = renderHtml(
      createElement(ExecutiveSummary, {
        summary: summarize([staleInterrupted]),
        counts: countProjects(staleIntProjects),
        signals: signalCounts([staleInterrupted]),
        projects: staleIntProjects,
        filters: EMPTY_FILTERS,
        onFilter: () => {},
      }),
    );
    expect(intHtml).toContain('Not current');
    expect(intHtml).toContain('Last known: 1 of 1 overdue run had a problem');
    expect(intHtml).toContain('1 interrupted');
    expect(intHtml).toContain('Show execution problems');
    expect(intHtml).not.toContain('No execution problems reported');

    // All 3 locales render overdue-only ExecutiveSummary without raw keys
    for (const loc of ['en', 'zh-CN', 'zh-TW'] as AppLocale[]) {
      activateLocale(loc);
      const locHtml = renderHtml(
        createElement(ExecutiveSummary, {
          summary: summarize([staleInterrupted]),
          counts: countProjects(staleIntProjects),
          signals: signalCounts([staleInterrupted]),
          projects: staleIntProjects,
          filters: EMPTY_FILTERS,
          onFilter: () => {},
        }),
      );
      expect(locHtml, loc).not.toMatch(/\b(exec|comparison|signal)\.[a-zA-Z]/);
    }
    activateLocale('en');
  });

  it('F-03 (DI-06): empty Streams & Projects views offer Clear scope filters when only global scope is active', () => {
    activateLocale('en');
    const matrixGlobalEmpty = renderHtml(
      createElement(PortfolioMatrix, {
        streams: [],
        group: 'project',
        sort: 'priority',
        now: demoSnap.collectedAt,
        snapshot: demoSnap,
        onClearFilters: undefined,
        onClearScope: () => {},
      }),
    );
    expect(matrixGlobalEmpty).toContain('Clear scope filters');
    expect(matrixGlobalEmpty).not.toContain('Clear table filters');

    const matrixTableEmpty = renderHtml(
      createElement(PortfolioMatrix, {
        streams: [],
        group: 'project',
        sort: 'priority',
        now: demoSnap.collectedAt,
        snapshot: demoSnap,
        onClearFilters: () => {},
        onClearScope: () => {},
      }),
    );
    expect(matrixTableEmpty).toContain('Clear table filters');

    const tableGlobalEmpty = renderHtml(
      createElement(ProjectTable, {
        projects: [],
        snapshot: demoSnap,
        now: demoSnap.collectedAt,
        expanded: new Set<string>(),
        selected: '',
        onToggle: () => {},
        onOpen: () => {},
        onClearTable: undefined,
        onClearScope: () => {},
      }),
    );
    expect(tableGlobalEmpty).toContain('Clear scope filters');
    expect(tableGlobalEmpty).not.toContain('Clear table filters');
  });

  it('UI-01 & UI-02: First Follow-up omits duplicate advisory sentence and wraps impact segments in nowrap spans', () => {
    activateLocale('en');
    const projects = summarizeProjects(demoSnap.streams, demoSnap.collectedAt);
    const html = renderHtml(
      createElement(ManagementAttention, {
        projects,
        totalInPortfolio: projects.length,
        snapshot: demoSnap,
        inTable: new Set(projects.map((p) => p.project)),
        selected: '',
        onOpen: () => {},
        onClearScope: () => {},
      }),
    );
    expect(html).not.toContain('lead-advisory');
    expect(html).toContain('Triage 52 uninvestigated failures');
    expect(html).not.toContain('Ask Team Risk to triage 52 uninvestigated failures');
    expect(html).toContain('<span class="impact-seg">−9.4 pp</span>');
  });

  it('UI-04 (DI-05): CJK TopBar Live badge uses snapshot-honest 真实数据 / 真實數據 (never 实时/實時 or 线上/線上)', () => {
    const liveSnap: PortfolioSnapshot = { ...demoSnap, dataSource: 'live' };
    activateLocale('zh-CN');
    const cnHtml = renderHtml(
      createElement(TopBar, {
        snapshot: liveSnap,
        refreshing: false,
        onRefresh: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        now: demoSnap.collectedAt,
      }),
    );
    expect(cnHtml).toContain('>真实数据<');
    expect(cnHtml).not.toContain('实时');
    expect(cnHtml).not.toContain('>线上<');

    activateLocale('zh-TW');
    const twHtml = renderHtml(
      createElement(TopBar, {
        snapshot: liveSnap,
        refreshing: false,
        onRefresh: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        now: demoSnap.collectedAt,
      }),
    );
    expect(twHtml).toContain('>真實數據<');
    expect(twHtml).not.toContain('實時');
    expect(twHtml).not.toContain('>線上<');
    activateLocale('en');
  });
});
