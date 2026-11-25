/**
 * Iteration 2 rules: result coverage, display states, triage order and outage evidence wording.
 * Runs against the deterministic demo dataset.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { DemoPortfolioApi } from '../data/api';
import { evidenceFor } from '../components/triage';
import { EMPTY_FILTERS } from '../state/route';
import { EXCLUSIONS, applyFilters, coverageOf, displayState, summarize, triageCompare, whyFirst } from './portfolio';
import type { PortfolioSnapshot, StreamSnapshot } from './types';
import { activateLocale } from '../i18n/intl';
import { t } from '../i18n/t';

let snap: PortfolioSnapshot;
const byId = (project: string, id: string) => snap.streams.find((s) => s.config.project === project && s.config.id === id) as StreamSnapshot;

beforeAll(async () => {
  activateLocale('en');
  snap = await new DemoPortfolioApi(new Date(), 8).getPortfolio();
});

describe('result coverage (what the pass rate counts)', () => {
  it('reconciles: every stream is counted or has exactly one named exclusion', () => {
    const { coverage: c, aggregate } = summarize(snap.streams);
    const excluded = EXCLUSIONS.reduce((n, b) => n + c.buckets[b].length, 0);
    expect(c.total).toBe(16);
    expect(c.counted + excluded).toBe(c.total);
    expect([c.total, c.withResult, c.onTime, c.counted]).toEqual([16, 13, 11, 10]);
    expect(aggregate.streams).toBe(c.counted);
  });

  it('an interrupted run can arrive on time and still not be counted', () => {
    const ui = byId('member-portal', 'ui-regression-uat');
    expect(ui.freshness.state).toBe('fresh');
    expect(coverageOf(ui)).toBe('incomplete');
  });

  it('overdue results are excluded even when they passed', () => {
    const weekly = byId('risk-engine', 'weekly-performance-uat');
    expect(weekly.latest?.status).toBe('PASSED');
    expect(coverageOf(weekly)).toBe('overdue');
  });
});

describe('display states', () => {
  it('splits "Unknown" into source unavailable vs no qualified result', () => {
    expect(displayState(byId('pricing-service', 'api-smoke-sit'))).toBe('Unavailable');
    expect(displayState(byId('member-portal', 'accessibility-checks-sit'))).toBe('NoResult');
    expect(coverageOf(byId('pricing-service', 'api-smoke-sit'))).toBe('unavailable');
    expect(coverageOf(byId('member-portal', 'accessibility-checks-sit'))).toBe('no-result');
  });
});

describe('triage order', () => {
  it('ranks Critical first, current before overdue, then failed cases', () => {
    const ranked = [...snap.streams].sort(triageCompare).map((s) => `${s.config.project}/${s.config.id}`);
    expect(ranked.slice(0, 6)).toEqual([
      'risk-engine/daily-regression-sit',
      'member-portal/ui-regression-uat',
      'superadmin_personal/sdk-acceptance-local',
      'posttrade-clearing/ncd-regression-uat',
      'posttrade-clearing/ccd-regression-sit',
      'collateral-service/eod-batch-sit',
    ]);
  });

  it('explains why the lead is first', () => {
    const ranked = [...snap.streams].sort(triageCompare);
    expect(whyFirst(ranked[0], ranked).map((m) => t(m))).toEqual(['Critical', 'current result', 'most failed cases (61)']);
  });

  it('table-only filters (state, coverage) never change the triage scope', () => {
    const f = { ...EMPTY_FILTERS, health: ['Critical' as const], team: ['Risk'] };
    expect(applyFilters(snap.streams, f, ['health', 'coverage'])).toHaveLength(4);
    expect(applyFilters(snap.streams, f)).toHaveLength(1);
  });
});

describe('drill-down evidence wording', () => {
  it('names the historical run and its capture time during an outage', () => {
    const s = byId('pricing-service', 'api-smoke-sit');
    const ev = evidenceFor(s, snap);
    expect(ev.historical).toBe(true);
    expect(t(ev.buttonLabel)).toBe(`Open last known run #${s.latest!.launchId}`);
    expect(t(ev.caption)).toMatch(/captured .* before the outage/);
  });

  it('names the latest qualified run otherwise', () => {
    const s = byId('posttrade-clearing', 'ccd-regression-sit');
    const ev = evidenceFor(s, snap);
    expect(ev.historical).toBe(false);
    expect(t(ev.buttonLabel)).toBe(`Open run #${s.latest!.launchId} in ReportPortal`);
    // UX-03: the evidence names a completed run, never a run in progress.
    expect(t(ev.caption)).toMatch(/^Latest qualified completed run, finished /);
  });
});
