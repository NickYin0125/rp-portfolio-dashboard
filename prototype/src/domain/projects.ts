/**
 * Project-level portfolio roll-up.
 *
 * Approved rules P2–P7 (product owner, 2026-11-25) plus the UX-02 refinement of P1 (P1a,
 * docs/PRODUCT_DECISIONS.md): every stream is read through three SEPARATE signals that may
 * overlap but are never merged:
 *   test quality          — failed test cases in a current, complete result (D2 "counted").
 *                           A failed case is a test result, not a confirmed product defect.
 *   execution reliability — interrupted runs, setup/teardown/hook failures, runs with no cases.
 *   reporting confidence  — missing, overdue, unavailable or incomplete evidence (D2 buckets).
 * Stream health and freshness (approved rules) are unchanged; they still drive status and order.
 */
import type { StreamSnapshot } from './types';
import { EXCLUSIONS, coverageOf, displayState, signalsOf, triageCompare, type CoverageBucket, type DisplayState } from './portfolio';
import { bdate, dur, msg, nested, pct, pp, time, type Msg } from './messages';

// ---------------------------------------------------------------- signals (P1a)

export { signalsOf, type ExecutionSignal, type QualitySignal, type StreamSignals } from './portfolio';

export type Signal = 'quality' | 'execution' | 'reporting';
export const SIGNALS: Signal[] = ['quality', 'execution', 'reporting'];

export interface StreamIssue {
  stream: StreamSnapshot;
  signal: Signal;
  /** Language-independent code, e.g. 'failed-cases', 'setup-failure', 'overdue'. */
  code: string;
  /** Approved stream health (drives the glyph). */
  severity: DisplayState;
  /** Full explanation (detail panel, stream lists). */
  summary: Msg;
  /** Short label for scanning, e.g. "Failed test cases" (decision rows). */
  title: Msg;
  /** Concise quantitative impact, e.g. "61 of 480 failed · −9.4 pp". */
  impact: Msg;
}

/** All issues of one stream, ordered quality → execution → reporting. Healthy streams have none. */
export function issuesOf(s: StreamSnapshot): StreamIssue[] {
  if (displayState(s) === 'Healthy') return [];
  const sig = signalsOf(s);
  const severity = displayState(s);
  const l = s.latest;
  const out: StreamIssue[] = [];
  const add = (signal: Signal, code: string, summary: Msg, impact: Msg) =>
    out.push({ stream: s, signal, code, severity, summary, title: msg(`issue.title.${code}`), impact });

  if (sig.quality === 'failed-cases' && l) {
    const drop = s.changePp !== null && s.changePp <= -0.25;
    add(
      'quality',
      'failed-cases',
      msg(drop ? 'issue.quality.failedDrop' : 'issue.quality.failed', {
        failed: l.counts.failed,
        total: l.counts.total,
        rate: pct(l.passRate),
        ...(drop ? { pp: pp(s.changePp!, 1, true) } : {}),
      }),
      msg(drop ? 'impact.failedDrop' : 'impact.failed', { failed: l.counts.failed, total: l.counts.total, ...(drop ? { pp: pp(s.changePp!, 1, true) } : {}) }),
    );
  } else if (sig.quality === 'declined') {
    add('quality', 'declined', msg('issue.quality.declined', { pp: pp(s.changePp!, 1, true) }), msg('impact.declined', { pp: pp(s.changePp!, 1, true) }));
  }

  if (sig.execution === 'interrupted' && l) {
    add(
      'execution',
      'interrupted',
      s.previous ? msg('issue.exec.interruptedOf', { ran: l.counts.total, expected: s.previous.counts.total }) : msg('issue.exec.interrupted', { ran: l.counts.total }),
      s.previous ? msg('impact.interruptedOf', { ran: l.counts.total, expected: s.previous.counts.total }) : msg('impact.interrupted', { ran: l.counts.total }),
    );
  } else if (sig.execution === 'setup-failure' && l) {
    add('execution', 'setup-failure', msg('issue.exec.setup', { total: l.counts.total }), msg('impact.setup', { total: l.counts.total }));
  } else if (sig.execution === 'no-cases') {
    add('execution', 'no-cases', msg('issue.exec.noCases'), msg('impact.noCases'));
  }

  switch (sig.reporting) {
    case 'overdue': {
      const last =
        l && l.counts.failed > 0
          ? msg('issue.report.lastKnownFailed', { failed: l.counts.failed, total: l.counts.total })
          : l
            ? msg('issue.report.lastKnownPassed')
            : null;
      add(
        'reporting',
        'overdue',
        msg(last ? 'issue.report.overdueWith' : 'issue.report.overdue', {
          age: dur(s.freshness.ageMinutes ?? 0),
          cadence: dur(s.config.cadenceMinutes),
          ...(last ? { last: nested(last) } : {}),
        }),
        // The last known failure stays visible in the short form too: a reporting gap must not hide a quality warning.
        l && l.counts.failed > 0
          ? msg('impact.overdueFailed', { age: dur(s.freshness.ageMinutes ?? 0), failed: l.counts.failed })
          : msg('impact.overdue', { age: dur(s.freshness.ageMinutes ?? 0), cadence: dur(s.config.cadenceMinutes) }),
      );
      break;
    }
    case 'incomplete':
      add('reporting', 'incomplete', msg('issue.report.incomplete'), msg('impact.incomplete'));
      break;
    case 'unavailable':
      add(
        'reporting',
        'unavailable',
        msg('issue.report.unavailable', { time: time(s.unavailable!.since), status: s.unavailable!.httpStatus }),
        msg('impact.unavailable', { time: time(s.unavailable!.since), status: s.unavailable!.httpStatus }),
      );
      break;
    case 'no-result':
      add(
        'reporting',
        'no-result',
        msg(s.excluded.length ? 'issue.report.noResultExcluded' : 'issue.report.noResult', { excluded: s.excluded.length }),
        msg(s.excluded.length ? 'impact.noResultExcluded' : 'impact.noResult', { excluded: s.excluded.length }),
      );
      break;
    default:
  }
  return out;
}

// ---------------------------------------------------------------- project roll-up (P2–P6)

/** P2 (approved). Display labels: attention = "Management action", gaps = "Reporting follow-up". */
export type ProjectStatus = 'attention' | 'gaps' | 'ontrack';

export const projectStatusLabel = (s: ProjectStatus): Msg => msg(`pstatus.${s}.label`);
export const projectStatusDescription = (s: ProjectStatus): Msg => msg(`pstatus.${s}.desc`);

export type ProjectQuality = 'failed-cases' | 'all-passed' | 'none';

export interface ProjectSummary {
  key: string;
  project: string;
  team: string;
  streams: StreamSnapshot[];
  /** Streams in approved investigation order (D4). */
  ranked: StreamSnapshot[];
  lead: StreamSnapshot;
  status: ProjectStatus;
  /** All issues of all streams, in stream order. */
  issues: StreamIssue[];
  bySignal: Record<Signal, StreamIssue[]>;
  /** The issue the recommended action addresses (first issue of the most urgent stream). */
  primary: StreamIssue | null;
  /** Streams with current, complete evidence (D2 "counted"). */
  current: number;
  total: number;
  gapsByBucket: Partial<Record<CoverageBucket, number>>;
  quality: ProjectQuality;
  qualitySeverity: DisplayState | null;
  /** Streams whose latest qualified run had an execution problem. */
  executionIssues: number;
  passed: number;
  cases: number;
  passRate: number | null;
  changePp: number | null;
  downStreams: number;
  running: number;
  /** P7 recommended management action (language-independent). */
  action: Msg | null;
}

export function projectStatusOf(streams: StreamSnapshot[]): ProjectStatus {
  const states = streams.map(displayState);
  if (states.some((s) => s === 'Critical' || s === 'Attention')) return 'attention';
  if (states.some((s) => s !== 'Healthy')) return 'gaps';
  return 'ontrack';
}

const streamRef = (s: StreamSnapshot) => `${s.config.name} ${s.config.environment}`;

function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Short form of a recommended action for decision rows (team and stream are shown in their own columns). */
export const shortAction = (action: Msg): Msg => msg(`${action.id}.short`, action.values);

/** P7: one concise management action for the primary issue. No owners, deadlines or ticket states are invented. */
export function actionFor(issue: StreamIssue | null, team: string, project: string): Msg | null {
  if (!issue) return null;
  const s = issue.stream;
  const l = s.latest;
  const stream = streamRef(s);
  switch (`${issue.signal}:${issue.code}`) {
    case 'quality:failed-cases':
      if (l && l.defects.to_investigate > 0) return msg('action.triage', { team, n: l.defects.to_investigate, stream });
      if (l && l.defects.product_bug > 0) return msg('action.reviewDefects', { team, n: l.defects.product_bug, stream });
      return msg('action.followUpFailures', { team, n: l?.counts.failed ?? 0, stream });
    case 'quality:declined':
      return msg('action.reviewDecline', { team, stream });
    case 'execution:interrupted':
    case 'reporting:incomplete':
      return msg('action.rerun', { team, stream });
    case 'execution:setup-failure':
      return msg('action.fixSetup', { team, stream });
    case 'execution:no-cases':
      return msg('action.checkNoCases', { team, stream });
    case 'reporting:overdue':
      return msg('action.restoreSchedule', { team, stream, date: bdate(l?.finishedAt ? isoDate(l.finishedAt) : null) });
    case 'reporting:unavailable':
      return msg('action.escalateSource', { project });
    case 'reporting:no-result':
      return msg('action.scheduleRuns', { team, stream });
    default:
      return null;
  }
}

export function summarizeProjects(streams: StreamSnapshot[], _now?: Date): ProjectSummary[] {
  const byProject = new Map<string, StreamSnapshot[]>();
  for (const s of streams) byProject.set(s.config.project, [...(byProject.get(s.config.project) ?? []), s]);
  const out: ProjectSummary[] = [];
  for (const [project, list] of byProject) {
    const ranked = [...list].sort(triageCompare);
    const issues = ranked.flatMap(issuesOf);
    const bySignal: Record<Signal, StreamIssue[]> = { quality: [], execution: [], reporting: [] };
    issues.forEach((i) => bySignal[i.signal].push(i));
    const counted = list.filter((s) => coverageOf(s) === 'counted');
    const gapsByBucket: Partial<Record<CoverageBucket, number>> = {};
    for (const b of EXCLUSIONS) {
      const n = list.filter((s) => coverageOf(s) === b).length;
      if (n) gapsByBucket[b] = n;
    }
    const passed = counted.reduce((n, s) => n + s.latest!.counts.passed, 0);
    const cases = counted.reduce((n, s) => n + s.latest!.counts.total, 0);
    const paired = counted.filter((s) => s.previous && s.changeConfidence === 'normal');
    const cP = paired.reduce((n, s) => n + s.latest!.counts.passed, 0);
    const cT = paired.reduce((n, s) => n + s.latest!.counts.total, 0);
    const pP = paired.reduce((n, s) => n + s.previous!.counts.passed, 0);
    const pT = paired.reduce((n, s) => n + s.previous!.counts.total, 0);
    const team = list[0].config.team;
    const failedCaseIssues = bySignal.quality.filter((i) => i.code === 'failed-cases');
    const primary = issues.find((i) => i.stream === ranked[0]) ?? issues[0] ?? null;
    out.push({
      key: project,
      project,
      team,
      streams: list,
      ranked,
      lead: ranked[0],
      status: projectStatusOf(list),
      issues,
      bySignal,
      primary,
      current: counted.length,
      total: list.length,
      gapsByBucket,
      quality: counted.length === 0 ? 'none' : failedCaseIssues.length ? 'failed-cases' : 'all-passed',
      qualitySeverity: failedCaseIssues[0]?.severity ?? null,
      executionIssues: bySignal.execution.length,
      passed,
      cases,
      passRate: cases ? passed / cases : null,
      changePp: cT && pT ? (cP / cT - pP / pT) * 100 : null,
      downStreams: counted.filter((s) => s.changePp !== null && s.changePp <= -0.25).length,
      running: list.filter((s) => s.running).length,
      action: actionFor(primary, team, project),
    });
  }
  return out.sort(projectCompare);
}

/** P6 (approved): status, then the approved order of each project's most urgent stream, then issues, then name. */
export function projectCompare(a: ProjectSummary, b: ProjectSummary): number {
  const order: Record<ProjectStatus, number> = { attention: 0, gaps: 1, ontrack: 2 };
  return order[a.status] - order[b.status] || triageCompare(a.lead, b.lead) || b.issues.length - a.issues.length || a.project.localeCompare(b.project);
}

export type ProjectSort = 'priority' | 'name' | 'passrate' | 'change' | 'coverage';

export function compareProjects(sort: ProjectSort | string) {
  return (a: ProjectSummary, b: ProjectSummary): number => {
    switch (sort) {
      case 'name':
        return a.project.localeCompare(b.project);
      case 'passrate':
        return (a.passRate ?? 2) - (b.passRate ?? 2) || projectCompare(a, b);
      case 'change':
        return (a.changePp ?? 999) - (b.changePp ?? 999) || projectCompare(a, b);
      case 'coverage':
        return a.current / a.total - b.current / b.total || projectCompare(a, b);
      default:
        return projectCompare(a, b);
    }
  };
}

export interface ProjectCounts {
  total: number;
  teams: number;
  byStatus: Record<ProjectStatus, number>;
  /** Among projects needing management action: how many show each signal (they may overlap). */
  actionSignals: Record<Signal, number>;
}

export function countProjects(projects: ProjectSummary[]): ProjectCounts {
  const byStatus: Record<ProjectStatus, number> = { attention: 0, gaps: 0, ontrack: 0 };
  projects.forEach((p) => (byStatus[p.status] += 1));
  const action = projects.filter((p) => p.status === 'attention');
  return {
    total: projects.length,
    teams: new Set(projects.map((p) => p.team)).size,
    byStatus,
    actionSignals: {
      quality: action.filter((p) => p.bySignal.quality.length > 0).length,
      execution: action.filter((p) => p.bySignal.execution.length > 0).length,
      reporting: action.filter((p) => p.bySignal.reporting.length > 0).length,
    },
  };
}

/** Portfolio-wide stream-level signal counts, from the same classification as the project table. */
export interface SignalCounts {
  /** Streams with current, complete results (the pass-rate denominator, D2). */
  counted: number;
  /** Of those, the latest completed run had failed test cases / all cases passed. */
  failedCases: number;
  allPassed: number;
  /** Streams with a latest qualified run that the source still reports. */
  withLatestRun: number;
  interrupted: number;
  setupFailures: number;
  noCases: number;
  running: number;
}

export function signalCounts(streams: StreamSnapshot[]): SignalCounts {
  const sig = streams.map((s) => ({ s, g: signalsOf(s) }));
  return {
    counted: sig.filter((x) => x.g.reporting === 'counted').length,
    failedCases: sig.filter((x) => x.g.quality === 'failed-cases').length,
    allPassed: sig.filter((x) => x.g.quality === 'all-passed' || x.g.quality === 'declined').length,
    withLatestRun: sig.filter((x) => x.s.availability === 'ok' && x.s.latest).length,
    interrupted: sig.filter((x) => x.g.execution === 'interrupted').length,
    setupFailures: sig.filter((x) => x.g.execution === 'setup-failure').length,
    noCases: sig.filter((x) => x.g.execution === 'no-cases').length,
    running: streams.filter((s) => s.running).length,
  };
}

/**
 * Splits `withLatestRun` into on-time (`currentWithLatestRun`) vs overdue (`staleWithLatestRun`) streams
 * so execution reliability never treats overdue-only scopes as current problem-free evidence (DI-04).
 */
export function executionFreshness(streams: StreamSnapshot[]): { currentWithLatestRun: number; staleWithLatestRun: number } {
  let currentWithLatestRun = 0;
  let staleWithLatestRun = 0;
  for (const s of streams) {
    if (s.availability !== 'ok' || !s.latest) continue;
    if (s.freshness.state === 'stale') staleWithLatestRun += 1;
    else currentWithLatestRun += 1;
  }
  return { currentWithLatestRun, staleWithLatestRun };
}

export function gapCodes(p: ProjectSummary): { bucket: CoverageBucket; n: number }[] {
  return EXCLUSIONS.filter((b) => p.gapsByBucket[b]).map((b) => ({ bucket: b, n: p.gapsByBucket[b]! }));
}
