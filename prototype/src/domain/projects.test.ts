/**
 * Project roll-up: approved rules P2–P7 plus the UX-02 refinement of P1 (P1a: three separate
 * signals). These pin the behaviour so any later rule change shows up as a deliberate test change.
 * Runs on the demo dataset; message ids are asserted language-independently, then rendered in English.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { DemoPortfolioApi } from '../data/api';
import { countProjects, issuesOf, shortAction, signalCounts, signalsOf, summarizeProjects, type ProjectSummary } from './projects';
import { EXCLUSIONS, EXECUTION_FILTERS, applyFilters, coverageOf, displayState, summarize } from './portfolio';
import { EMPTY_FILTERS } from '../state/route';
import type { PortfolioSnapshot, StreamSnapshot } from './types';
import { activateLocale } from '../i18n/intl';
import { t } from '../i18n/t';

let snap: PortfolioSnapshot;
let projects: ProjectSummary[];
const P = (name: string) => projects.find((p) => p.project === name)!;
const S = (project: string, id: string) => snap.streams.find((s) => s.config.project === project && s.config.id === id)!;

beforeAll(async () => {
  activateLocale('en');
  snap = await new DemoPortfolioApi(new Date(), 8).getPortfolio();
  projects = summarizeProjects(snap.streams, snap.collectedAt);
});

describe('P1a signal classification (UX-02)', () => {
  it('failed test cases in a current, complete run are a test-quality signal', () => {
    const daily = S('risk-engine', 'daily-regression-sit');
    expect(signalsOf(daily)).toEqual({ quality: 'failed-cases', execution: null, reporting: 'counted' });
    expect(issuesOf(daily).map((i) => `${i.signal}:${i.code}`)).toEqual(['quality:failed-cases']);
  });

  it('an interrupted run is an execution signal and a reporting gap, never a quality result', () => {
    const ui = S('member-portal', 'ui-regression-uat');
    expect(ui.health.state).toBe('Critical'); // approved health rule unchanged
    expect(signalsOf(ui)).toEqual({ quality: 'no-current-result', execution: 'interrupted', reporting: 'incomplete' });
    expect(issuesOf(ui).map((i) => `${i.signal}:${i.code}`)).toEqual(['execution:interrupted', 'reporting:incomplete']);
  });

  it('a failed launch with a 100% case pass rate is an execution problem, while its cases all passed', () => {
    const eod = S('collateral-service', 'eod-batch-sit');
    expect(eod.latest!.status).toBe('FAILED');
    expect(eod.latest!.passRate).toBe(1);
    expect(eod.health.state).toBe('Attention'); // approved health rule unchanged
    expect(signalsOf(eod)).toEqual({ quality: 'all-passed', execution: 'setup-failure', reporting: 'counted' });
    const [issue] = issuesOf(eod);
    expect(issue.signal).toBe('execution');
    expect(t(issue.summary)).toBe('Launch failed although all 58 cases passed: setup, teardown or hook failure');
  });

  it('a passing but overdue (stale) result is a reporting signal only', () => {
    const weekly = S('risk-engine', 'weekly-performance-uat');
    expect(weekly.latest?.status).toBe('PASSED');
    expect(signalsOf(weekly)).toEqual({ quality: 'no-current-result', execution: null, reporting: 'overdue' });
    const issues = issuesOf(weekly);
    expect(issues.map((i) => i.signal)).toEqual(['reporting']);
    expect(t(issues[0].summary)).toMatch(/last known result passed$/);
  });

  it('an overdue result that last failed is still reported as a reporting gap, with the last known result as context', () => {
    const sdk = S('superadmin_personal', 'sdk-acceptance-local');
    expect(signalsOf(sdk).quality).toBe('no-current-result');
    expect(issuesOf(sdk).map((i) => i.signal)).toEqual(['reporting']);
    expect(t(issuesOf(sdk)[0].summary)).toMatch(/last known result: 2 of 5 cases failed/);
  });

  it('an unavailable source is a reporting signal; no execution or quality is inferred from the snapshot', () => {
    const smoke = S('pricing-service', 'api-smoke-sit');
    expect(smoke.availability).toBe('unavailable');
    expect(signalsOf(smoke)).toEqual({ quality: 'no-current-result', execution: null, reporting: 'unavailable' });
    expect(issuesOf(smoke).map((i) => `${i.signal}:${i.code}`)).toEqual(['reporting:unavailable']);
  });

  it('a stream with no qualified run is a reporting signal', () => {
    const a11y = S('member-portal', 'accessibility-checks-sit');
    expect(issuesOf(a11y).map((i) => `${i.signal}:${i.code}`)).toEqual(['reporting:no-result']);
  });

  it('healthy streams have no issues', () => {
    expect(issuesOf(S('settlement-gateway', 'api-smoke-sit'))).toEqual([]);
  });

  it('a run in progress never changes the signals of the last completed run', () => {
    const ncd = S('posttrade-clearing', 'ncd-regression-sit');
    const daily = S('risk-engine', 'daily-regression-sit');
    for (const s of [ncd, daily].filter((x) => x.running)) {
      expect(s.latest!.status).not.toBe('IN_PROGRESS');
      expect(signalsOf(s).reporting).not.toBe('incomplete');
    }
  });
});

describe('P2–P5 project roll-up', () => {
  it('counts projects by status, separately from streams', () => {
    const c = countProjects(projects);
    expect(c.total).toBe(8);
    expect(c.teams).toBe(4);
    expect(c.byStatus).toEqual({ attention: 5, gaps: 1, ontrack: 2 });
    expect(summarize(snap.streams).total).toBe(16);
  });

  it('a project whose only gap is an outage needs reporting follow-up, not management action', () => {
    expect(P('pricing-service').status).toBe('gaps');
    expect(P('pricing-service').quality).toBe('none');
  });

  it('project pass rate uses counted streams only and states its coverage', () => {
    const risk = P('risk-engine');
    expect(risk.current).toBe(1);
    expect(risk.total).toBe(2);
    expect(risk.cases).toBe(480);
    expect(risk.passRate).toBeCloseTo(419 / 480, 6);
    expect(risk.gapsByBucket).toEqual({ overdue: 1 });
  });

  it('a project with no current evidence has no pass rate', () => {
    expect(P('member-portal').passRate).toBeNull();
    expect(P('member-portal').quality).toBe('none');
    expect(P('member-portal').executionIssues).toBe(1);
  });

  it('a project with a setup failure reports all cases passed and a separate execution issue', () => {
    const c = P('collateral-service');
    expect(c.status).toBe('attention');
    expect(c.quality).toBe('all-passed');
    expect(c.passRate).toBe(1);
    expect(c.bySignal.execution.map((i) => i.code)).toEqual(['setup-failure']);
  });

  it('project stream sums reconcile with the portfolio coverage', () => {
    expect(projects.reduce((n, p) => n + p.current, 0)).toBe(summarize(snap.streams).coverage.counted);
    expect(projects.reduce((n, p) => n + p.cases, 0)).toBe(summarize(snap.streams).aggregate.total);
  });
});

describe('summary and project table use one classification', () => {
  it('stream-level signal counts equal the sum over project rows', () => {
    const sc = signalCounts(snap.streams);
    const sum = (code: string) => projects.reduce((n, p) => n + p.issues.filter((i) => i.code === code).length, 0);
    expect(sc.failedCases).toBe(sum('failed-cases'));
    expect(sc.interrupted).toBe(sum('interrupted'));
    expect(sc.setupFailures).toBe(sum('setup-failure'));
    expect(sc.noCases).toBe(sum('no-cases'));
    expect(sc.counted).toBe(projects.reduce((n, p) => n + p.current, 0));
    expect(sc).toMatchObject({ counted: 10, failedCases: 3, allPassed: 7, withLatestRun: 13, interrupted: 1, setupFailures: 1, noCases: 0 });
  });

  it('every reporting issue matches the stream’s coverage bucket in the reporting-confidence column', () => {
    for (const s of snap.streams) {
      const rep = issuesOf(s).filter((i) => i.signal === 'reporting');
      if (coverageOf(s) === 'counted') expect(rep).toEqual([]);
      else if (displayState(s) !== 'Healthy') expect(rep.map((i) => i.code)).toEqual([coverageOf(s)]);
    }
  });

  it('project statuses partition the portfolio: action + follow-up + on track = total', () => {
    const c = countProjects(projects);
    expect(c.byStatus.attention + c.byStatus.gaps + c.byStatus.ontrack).toBe(c.total);
    expect(c.actionSignals).toEqual({ quality: 2, execution: 2, reporting: 3 });
  });

  it('every management-action project has at least one Critical or Attention stream (approved P2)', () => {
    for (const p of projects.filter((x) => x.status === 'attention')) {
      expect(p.streams.some((s) => ['Critical', 'Attention'].includes(displayState(s)))).toBe(true);
    }
  });
});

describe('P6 project order and P7 recommended action (UX-04)', () => {
  it('follows the approved stream order of each project’s most urgent stream', () => {
    expect(projects.map((p) => p.project)).toEqual([
      'risk-engine',
      'member-portal',
      'superadmin_personal',
      'posttrade-clearing',
      'collateral-service',
      'pricing-service',
      'market-data',
      'settlement-gateway',
    ]);
  });

  it('names the responsible team and the primary issue’s stream, without inventing owners or deadlines', () => {
    expect(P('risk-engine').action).toEqual({
      id: 'action.triage',
      values: { team: 'Risk', n: 52, stream: 'Daily regression SIT' },
    });
    expect(t(P('risk-engine').action!)).toBe('Ask Team Risk to triage 52 uninvestigated failures in Daily regression SIT');
    expect(P('member-portal').action?.id).toBe('action.rerun');
    expect(P('collateral-service').action?.id).toBe('action.fixSetup');
    expect(P('superadmin_personal').action?.id).toBe('action.restoreSchedule');
    expect(t(P('pricing-service').action!)).toBe('Escalate ReportPortal availability for pricing-service');
    expect(P('market-data').action).toBeNull();
    for (const p of projects.filter((x) => x.action)) {
      const text = t(p.action!);
      expect(text).not.toMatch(/\b(by|before|due|owner|assigned|ticket|JIRA|acknowledg)/i);
    }
  });

  it('the primary issue belongs to the project’s most urgent stream', () => {
    for (const p of projects.filter((x) => x.primary)) expect(p.primary!.stream).toBe(p.lead);
  });
});

describe('scale portfolios (UX-06)', () => {
  const sizes = [20, 50];
  for (const size of sizes) {
    it(`generates ${size} visible projects deterministically, adding only labelled scale-test projects`, async () => {
      const a = await new DemoPortfolioApi(new Date('2026-11-25T12:00:00Z'), size).getPortfolio();
      const b = await new DemoPortfolioApi(new Date('2026-11-25T12:00:00Z'), size).getPortfolio();
      const pa = summarizeProjects(a.streams);
      expect(pa).toHaveLength(size);
      expect(a.scaleTestProjects).toBe(size - 8);
      expect(pa.filter((p) => !p.project.startsWith('scale-')).map((p) => p.project).sort()).toEqual(projects.map((p) => p.project).sort());
      expect(summarizeProjects(b.streams).map((p) => `${p.project}:${p.status}`)).toEqual(pa.map((p) => `${p.project}:${p.status}`));
      const c = countProjects(pa);
      expect(c.byStatus.attention + c.byStatus.gaps + c.byStatus.ontrack).toBe(size);
    });
  }

  it('leaves the default 8-project portfolio unchanged', () => {
    expect(snap.scaleTestProjects).toBe(0);
    expect(new Set(snap.streams.map((s: StreamSnapshot) => s.config.project)).size).toBe(8);
  });
});

describe('decision-row microcopy (iteration 5)', () => {
  it('every issue has a short title and a quantitative impact, in a structured template', () => {
    for (const s of snap.streams)
      for (const i of issuesOf(s)) {
        expect(i.title.id).toBe(`issue.title.${i.code}`);
        expect(i.impact.id).toMatch(/^impact\./);
        expect(t(i.title)).not.toMatch(/^(issue|impact)\./);
      }
  });

  it('renders concise impact figures', () => {
    expect(t(issuesOf(S('risk-engine', 'daily-regression-sit'))[0].impact)).toBe('61 of 480 failed · −9.4 pp');
    expect(t(issuesOf(S('member-portal', 'ui-regression-uat'))[0].impact)).toBe('137 of ~290 ran');
    expect(t(issuesOf(S('collateral-service', 'eod-batch-sit'))[0].impact)).toBe('Launch failed · 58/58 passed');
    expect(t(issuesOf(S('pricing-service', 'api-smoke-sit'))[0].impact)).toMatch(/^HTTP 503 since \d\d:\d\d$/);
  });

  it('keeps a last known failure visible in the short form of a reporting gap', () => {
    const [gap] = issuesOf(S('superadmin_personal', 'sdk-acceptance-local'));
    expect(gap.signal).toBe('reporting');
    expect(t(gap.impact)).toMatch(/ without a run · last: 2 failed$/);
  });

  it('short actions drop team and stream (shown in their own columns) but keep the quantity', () => {
    expect(t(shortAction(P('risk-engine').action!))).toBe('Triage 52 uninvestigated failures');
    expect(t(shortAction(P('collateral-service').action!))).toBe('Fix the setup or hook failure');
    expect(t(shortAction(P('pricing-service').action!))).toBe('Escalate ReportPortal availability');
  });
});

describe('cross-filtering: every summary count equals the rows it opens', () => {
  it('signal and coverage filters return exactly the counted streams', () => {
    const sc = signalCounts(snap.streams);
    const f = (patch: Partial<typeof EMPTY_FILTERS>) => applyFilters(snap.streams, { ...EMPTY_FILTERS, ...patch }).length;
    expect(f({ sig: ['failed-cases'] })).toBe(sc.failedCases);
    expect(f({ sig: [...EXECUTION_FILTERS] })).toBe(sc.interrupted + sc.setupFailures + sc.noCases);
    expect(f({ sig: ['setup-failure'] })).toBe(sc.setupFailures);
    expect(f({ coverage: [...EXCLUSIONS] })).toBe(snap.streams.length - sc.counted);
    const c = countProjects(projects);
    for (const st of ['attention', 'gaps', 'ontrack'] as const) expect(projects.filter((p) => p.status === st)).toHaveLength(c.byStatus[st]);
  });

  it('the failed-cases filter never returns an execution-only or reporting-only stream', () => {
    const rows = applyFilters(snap.streams, { ...EMPTY_FILTERS, sig: ['failed-cases'] });
    expect(rows.map((s) => s.config.id).sort()).toEqual(['ccd-regression-sit', 'daily-regression-sit', 'ncd-regression-uat']);
    expect(rows.every((s) => coverageOf(s) === 'counted' && s.latest!.counts.failed > 0)).toBe(true);
  });
});
