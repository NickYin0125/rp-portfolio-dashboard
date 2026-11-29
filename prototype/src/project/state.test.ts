import { describe, expect, it } from 'vitest';
import { parseProjectFromRpHash } from '../data/rpEntry';
import { launchUrl, testItemUrl } from '../data/rpLinks';
import { parseHash, projectHref } from '../state/route';
import {
  DEFAULT_VIEW_PREFS,
  describeSharedFilters,
  fmtDurationMs,
  fmtRateSafe,
  hasDistinctRawName,
  loadViewPreferences,
  matchesScope,
  matchesSharedFilters,
  paginateSlice,
  parseSharedFromParams,
  saveViewPreferences,
  serializeContextParams,
  sliceCohortByWindow,
  type FilterableItem,
} from './state';
import type { ProjectLaunchSummary } from '../domain/projectTypes';

function makeLaunch(id: number, iso: string, qualified = true): ProjectLaunchSummary {
  return {
    launchId: id,
    uuid: `u-${id}`,
    name: `launch-${id}`,
    number: id,
    status: qualified ? 'PASSED' : 'INTERRUPTED',
    mode: 'DEFAULT',
    startTime: iso,
    endTime: iso,
    wallClockDurationMs: 600_000,
    hasRetries: false,
    rerun: false,
    attributes: [],
    env: 'sit',
    runType: 'regression',
    declaredScope: 'full',
    streamAttr: null,
    build: null,
    counts: { total: 100, passed: 95, failed: 5, skipped: 0, other: 0 },
    passRate: 0.95,
    nativeDefects: { to_investigate: 5, product_bug: 0, automation_bug: 0, system_issue: 0, no_defect: 0 },
    qualified,
    diagnosticKind: qualified ? null : 'interrupted',
    excludedReason: qualified ? null : 'interrupted',
    scopeId: 'obs:sit|regression|full',
    streamId: null,
  };
}

describe('Project Quality Intelligence frontend utilities', () => {
  it('parses ReportPortal 5.x and 6.x project slugs from parent hash safely', () => {
    expect(parseProjectFromRpHash('#nick_personal/plugin/project-quality')).toBe('nick_personal');
    expect(parseProjectFromRpHash('#/clearing/launches/all/123')).toBe('clearing');
    expect(parseProjectFromRpHash('#/organizations/acme/projects/risk/plugin/project-quality')).toBe('risk');
    expect(parseProjectFromRpHash('#login')).toBeNull();
    expect(parseProjectFromRpHash('#administrate/plugins')).toBeNull();
    expect(parseProjectFromRpHash('#bad slug/plugin')).toBeNull();
  });

  it('builds exact ReportPortal 5.15.6 item log deep links using pathItemIds without duplicating leaf id', () => {
    expect(testItemUrl('http://rp-2607.localhost:18080/ui/', '5.15.6', 'nick_personal', 193, 9001, [101, 202, 9001])).toBe(
      'http://rp-2607.localhost:18080/ui/#nick_personal/launches/all/193/101/202/9001/log',
    );
    expect(testItemUrl('http://rp-2607.localhost:18080/ui/', '5.15.6', 'nick_personal', 193, 9001, [])).toBe(
      'http://rp-2607.localhost:18080/ui/#nick_personal/launches/all/193/9001/log',
    );
    expect(launchUrl('http://rp-2607.localhost:18080/ui/', '5.15.6', 'clearing', 42)).toBe(
      'http://rp-2607.localhost:18080/ui/#clearing/launches/all/42',
    );
  });

  it('round-trips project routes and non-sensitive analytical context query params', () => {
    const params = serializeContextParams({
      scopeId: 'obs:sit|regression|full',
      windowOpt: '30d',
      groupBy: 'component',
      anchorLaunchId: 193,
      shared: { attrs: { component: ['settlement', 'collateral'] }, q: 'timeout' },
      compareBaseId: 192,
      compareCandId: 193,
    });
    const href = projectHref('nick_personal', 'compare', params);
    expect(href.startsWith('#/project/nick_personal/compare?')).toBe(true);
    const parsed = parseHash(href);
    expect(parsed.view).toBe('project');
    if (parsed.view === 'project') {
      expect(parsed.project).toBe('nick_personal');
      expect(parsed.mode).toBe('compare');
      const shared = parseSharedFromParams(parsed.params);
      expect(shared).toEqual({ attrs: { component: ['settlement', 'collateral'] }, q: 'timeout' });
      expect(parsed.params.get('base')).toBe('192');
      expect(parsed.params.get('cand')).toBe('193');
    }
  });

  it('persists ViewPreferences safely and falls back cleanly on corrupt or blocked storage', () => {
    const store = new Map<string, string>();
    const mem = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const custom = {
      ...DEFAULT_VIEW_PREFS,
      tableDensity: 'comfortable' as const,
      columns: { ...DEFAULT_VIEW_PREFS.columns, layer: false },
      signals: { ...DEFAULT_VIEW_PREFS.signals, retryBadge: false },
      showHeatmapValues: true,
    };
    saveViewPreferences(custom, mem);
    expect(loadViewPreferences(mem)).toEqual(custom);

    store.set('pj.viewPrefs.v1', '{not valid json');
    expect(loadViewPreferences(mem)).toEqual(DEFAULT_VIEW_PREFS);

    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => saveViewPreferences(custom, throwing)).not.toThrow();
    expect(loadViewPreferences(throwing)).toEqual(DEFAULT_VIEW_PREFS);
  });

  it('matches shared filters across multi-valued attributes, unattributed items, suite paths, and text search', () => {
    const item: FilterableItem = {
      displayName: 'Settle FX trade [USD/JPY]',
      name: 'Settle FX trade',
      testCaseId: 'tc-fx-01',
      suitePath: 'Settlement / FX',
      attributes: { component: ['settlement', 'treasury'] },
      errorExcerpt: 'AssertionError: cutoff missed',
    };
    const unattr: FilterableItem = {
      displayName: 'Orphan test',
      name: 'Orphan test',
      testCaseId: null,
      suitePath: 'Legacy',
      attributes: {},
      errorExcerpt: null,
    };

    expect(matchesSharedFilters(item, { attrs: { component: ['treasury'] }, q: '' })).toBe(true);
    expect(matchesSharedFilters(item, { attrs: { component: ['risk'] }, q: '' })).toBe(false);
    expect(matchesSharedFilters(unattr, { attrs: { component: ['__UNATTRIBUTED__'] }, q: '' })).toBe(true);
    expect(matchesSharedFilters(item, { attrs: { __SUITE__: ['Settlement / FX'] }, q: 'tc-fx-01' })).toBe(true);
    expect(matchesSharedFilters(item, { attrs: {}, q: 'cutoff missed' })).toBe(true);
  });

  it('slices qualified and diagnostic launches by window and brush range without leaking out-of-window runs', () => {
    const qRuns = [
      makeLaunch(1, '2026-11-01T04:00:00Z'),
      makeLaunch(2, '2026-11-10T04:00:00Z'),
      makeLaunch(3, '2026-11-20T04:00:00Z'),
      makeLaunch(4, '2026-11-27T04:00:00Z'),
    ];
    const dRuns = [
      makeLaunch(10, '2026-11-02T04:00:00Z', false),
      makeLaunch(11, '2026-11-27T05:00:00Z', false),
    ];
    const res14d = sliceCohortByWindow({
      qualifiedAsc: qRuns,
      diagnosticsAsc: dRuns,
      windowOpt: '14d',
      brushRange: null,
    });
    expect(res14d.qualified.map((l) => l.launchId)).toEqual([3, 4]);
    expect(res14d.diagnostics.map((l) => l.launchId)).toEqual([11]);

    const brushed = sliceCohortByWindow({
      qualifiedAsc: qRuns,
      diagnosticsAsc: dRuns,
      windowOpt: '30d',
      brushRange: [1, 2],
    });
    expect(brushed.qualified.map((l) => l.launchId)).toEqual([1, 2]);
    expect(brushed.diagnostics.map((l) => l.launchId)).toEqual([10]);
  });

  it('never rounds imperfect pass rate to 100% and formats durations cleanly', () => {
    expect(fmtRateSafe(0.99996)).toBe('99.9%');
    expect(fmtRateSafe(1)).toBe('100.0%');
    expect(fmtRateSafe(null)).toBe('—');
    expect(fmtDurationMs(45_200)).toBe('45.2s');
    expect(fmtDurationMs(125_000)).toBe('2m 05s');
    expect(fmtDurationMs(null)).toBe('—');
  });

  it('ST-01: binds window slicing to nowMs honestly (empty stale window, 2-run 14d vs 400-run 30d/all) and matches exact launch-name scopes', () => {
    const nowMs = Date.parse('2026-11-28T12:00:00Z');
    const oldRuns = Array.from({ length: 398 }, (_, i) =>
      makeLaunch(3667 + i, '2026-11-02T04:00:00Z'),
    ).map((r) => ({ ...r, scopeId: 'obs:all', name: `older-${r.launchId}` }));
    const recentRuns = [
      { ...makeLaunch(4089, '2026-11-26T04:00:00Z'), scopeId: 'obs:all', name: 'Trial 2.0.2 · UI · rich' },
      { ...makeLaunch(4090, '2026-11-26T05:00:00Z'), scopeId: 'obs:all', name: 'Trial 2.0.2 · UI · rich' },
    ];
    const all400 = [...oldRuns, ...recentRuns];

    const win14 = sliceCohortByWindow({ qualifiedAsc: all400, diagnosticsAsc: [], windowOpt: '14d', brushRange: null, nowMs });
    expect(win14.qualified).toHaveLength(2);
    expect(win14.qualified.map((r) => r.launchId)).toEqual([4089, 4090]);

    const win30 = sliceCohortByWindow({ qualifiedAsc: all400, diagnosticsAsc: [], windowOpt: '30d', brushRange: null, nowMs });
    expect(win30.qualified).toHaveLength(400);

    const winAll = sliceCohortByWindow({ qualifiedAsc: all400, diagnosticsAsc: [], windowOpt: 'all', brushRange: null, nowMs });
    expect(winAll.qualified).toHaveLength(400);

    // Honest empty window when latest run is 16 days old
    const staleOnly = [makeLaunch(4132, '2026-11-12T04:00:00Z')];
    const empty14 = sliceCohortByWindow({ qualifiedAsc: staleOnly, diagnosticsAsc: [], windowOpt: '14d', brushRange: null, nowMs });
    expect(empty14.qualified).toHaveLength(0);

    // Exact launch-name fallback scope matches only exact names inside obs:all
    expect(all400.filter((r) => matchesScope(r, 'name:Trial 2.0.2 · UI · rich')).map((r) => r.launchId)).toEqual([4089, 4090]);
    expect(matchesScope(makeLaunch(1, '2026-11-26T04:00:00Z'), 'name:launch-1')).toBe(false);
  });

  it('ST-02: paginates empty, 25, 100, 500, 2,000, and 5,000-item collections cleanly with clamping', () => {
    const empty = paginateSlice([], 3, 50);
    expect(empty).toEqual({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 1, startIndex: 0, endIndex: 0 });

    const arr25 = Array.from({ length: 25 }, (_, i) => i + 1);
    const p25 = paginateSlice(arr25, 1, 25);
    expect(p25.totalPages).toBe(1);
    expect(p25.startIndex).toBe(1);
    expect(p25.endIndex).toBe(25);

    const arr2000 = Array.from({ length: 2000 }, (_, i) => i + 1);
    const last2000 = paginateSlice(arr2000, 40, 50);
    expect(last2000.totalPages).toBe(40);
    expect(last2000.startIndex).toBe(1951);
    expect(last2000.endIndex).toBe(2000);
    expect(last2000.items[49]).toBe(2000);

    const arr5000 = Array.from({ length: 5000 }, (_, i) => i + 1);
    const mid5000 = paginateSlice(arr5000, 50, 100);
    expect(mid5000.totalPages).toBe(50);
    expect(mid5000.startIndex).toBe(4901);
    expect(mid5000.endIndex).toBe(5000);
    expect(mid5000.items).toHaveLength(100);

    // Clamps out-of-range page when filters narrow result count
    const clamped = paginateSlice(arr25, 12, 25);
    expect(clamped.page).toBe(1);
    expect(clamped.items).toHaveLength(25);
  });

  it('PL-01/PL-03/PL-05: round-trips stream & diag route params, summarizes active shared filters, and deduplicates identical raw titles only', () => {
    // PL-01 stream + diagnostic launch deep link round-trip
    const href = projectHref('trading', 'overview', { scope: 'stream:trading-fix', diag: '4174' });
    const parsed = parseHash(href);
    expect(parsed.view).toBe('project');
    if (parsed.view === 'project') {
      expect(parsed.project).toBe('trading');
      expect(parsed.params.get('scope')).toBe('stream:trading-fix');
      expect(parsed.params.get('diag')).toBe('4174');
    }

    // PL-03 shared filter summary tokens
    expect(
      describeSharedFilters(
        { attrs: { component: ['monte-carlo'], __SUITE__: ['__UNATTRIBUTED__'] }, q: 'timeout' },
        { component: 'Component', __SUITE__: 'Suite' },
        'Unattributed',
      ),
    ).toEqual(['Component: monte-carlo', 'Suite: Unattributed', '“timeout”']);

    // PL-05 raw name deduplication preserves genuinely distinct names while suppressing identical twins
    expect(hasDistinctRawName('VaR convergence check', 'VaR convergence check')).toBe(false);
    expect(hasDistinctRawName('VaR  convergence   check', 'VaR convergence check')).toBe(false);
    expect(hasDistinctRawName('VaR convergence check [USD]', 'VaR convergence check')).toBe(true);
    expect(hasDistinctRawName('Settle FX trade', 'test_settle_fx_trade')).toBe(true);
    expect(hasDistinctRawName('Empty raw', '')).toBe(false);
    expect(hasDistinctRawName('Null raw', null)).toBe(false);
  });
});
