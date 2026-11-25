import type { HealthState, StreamSnapshot } from './types';
import { msg, type Msg } from './messages';
import type { Filters, SortBy } from '../state/route';

// ---------------------------------------------------------------- display states
//
// The calculation keeps the spec's five health states. For display, "Unknown" is split into two
// situations that need different actions (see docs/PRODUCT_DECISIONS.md, D1):
//   Unavailable: ReportPortal is not answering for the project; figures are a historical snapshot.
//   NoResult:    the stream has no qualified completed run at all.

export type DisplayState = 'Critical' | 'Attention' | 'Stale' | 'Unavailable' | 'NoResult' | 'Healthy';

export const DISPLAY_STATES: DisplayState[] = ['Critical', 'Attention', 'Stale', 'Unavailable', 'NoResult', 'Healthy'];

export function displayState(s: StreamSnapshot): DisplayState {
  if (s.health.state === 'Unknown') return s.availability === 'unavailable' ? 'Unavailable' : 'NoResult';
  return s.health.state as Exclude<HealthState, 'Unknown'>;
}

/** Message ids for state labels and descriptions; the status values themselves stay language-independent. */
export const stateLabel = (s: DisplayState | HealthState): Msg => msg(`state.${s}.label`);
export const stateDescription = (s: DisplayState | HealthState): Msg => msg(`state.${s}.desc`);

// ---------------------------------------------------------------- result coverage
//
// Three different questions, answered in order (see PRODUCT_DECISIONS.md, D2):
//   1. Is there a current qualified result?  (source answering and a qualified run exists)
//   2. Did it arrive on time?                (within cadence + grace)
//   3. Is it complete?                       (passed or failed with at least one case)
// Only streams that pass all three are counted in the portfolio pass rate.

export type CoverageBucket = 'counted' | 'unavailable' | 'no-result' | 'overdue' | 'incomplete';
export const EXCLUSIONS: Exclude<CoverageBucket, 'counted'>[] = ['unavailable', 'no-result', 'overdue', 'incomplete'];

export const coverageLabel = (b: CoverageBucket): Msg => msg(`coverage.${b}.label`);
export const coverageShort = (b: CoverageBucket): Msg => msg(`coverage.${b}.short`);
export const coverageExplain = (b: CoverageBucket): Msg => msg(`coverage.${b}.explain`);

export function coverageOf(s: StreamSnapshot): CoverageBucket {
  if (s.availability === 'unavailable') return 'unavailable';
  if (!s.latest) return 'no-result';
  if (s.freshness.state === 'stale') return 'overdue';
  if (!(s.latest.status === 'PASSED' || s.latest.status === 'FAILED') || s.latest.counts.total === 0) return 'incomplete';
  return 'counted';
}

// ---------------------------------------------------------------- signals (P1a)
//
// Three separate signals that may overlap but never merge (approved P1a): test quality,
// execution reliability and reporting confidence (the coverage bucket above).

/** Test quality of a CURRENT, COMPLETE result only. */
export type QualitySignal = 'failed-cases' | 'declined' | 'all-passed' | 'no-current-result';
/** Execution problem of the latest qualified run (current or historical). */
export type ExecutionSignal = 'interrupted' | 'setup-failure' | 'no-cases' | null;

export interface StreamSignals {
  quality: QualitySignal;
  execution: ExecutionSignal;
  /** D2 coverage bucket: 'counted' means current, complete evidence. */
  reporting: CoverageBucket;
}

export function signalsOf(s: StreamSnapshot): StreamSignals {
  const reporting = coverageOf(s);
  const l = s.latest;
  let execution: ExecutionSignal = null;
  if (s.availability === 'ok' && l) {
    if (l.status === 'INTERRUPTED' || l.status === 'STOPPED' || l.status === 'CANCELLED') execution = 'interrupted';
    else if (l.counts.total === 0) execution = 'no-cases';
    else if (l.status === 'FAILED' && l.counts.failed === 0) execution = 'setup-failure';
  }
  let quality: QualitySignal = 'no-current-result';
  if (reporting === 'counted' && l) {
    if (l.counts.failed > 0) quality = 'failed-cases';
    else if (s.changePp !== null && s.changePp <= -s.config.attentionDropPp) quality = 'declined';
    else quality = 'all-passed';
  }
  return { quality, execution, reporting };
}

/** Values of the stream-table signal filter (URL `sig`): a quality code or an execution code. */
export type SignalFilter = 'failed-cases' | 'interrupted' | 'setup-failure' | 'no-cases';
export const SIGNAL_FILTERS: SignalFilter[] = ['failed-cases', 'interrupted', 'setup-failure', 'no-cases'];
export const EXECUTION_FILTERS: SignalFilter[] = ['interrupted', 'setup-failure', 'no-cases'];

export function matchesSignal(s: StreamSnapshot, sig: readonly string[]): boolean {
  const g = signalsOf(s);
  return sig.includes(g.quality) || (g.execution !== null && sig.includes(g.execution));
}

export function isUsableForAggregate(s: StreamSnapshot): boolean {
  return coverageOf(s) === 'counted';
}

export interface Coverage {
  total: number;
  /** Source answering and a qualified run exists. */
  withResult: number;
  /** ...and that run arrived within cadence + grace. */
  onTime: number;
  /** ...and it is complete: these form the pass-rate denominator. */
  counted: number;
  buckets: Record<CoverageBucket, StreamSnapshot[]>;
}

export function coverage(streams: StreamSnapshot[]): Coverage {
  const buckets = { counted: [], unavailable: [], 'no-result': [], overdue: [], incomplete: [] } as Record<CoverageBucket, StreamSnapshot[]>;
  for (const s of streams) buckets[coverageOf(s)].push(s);
  const total = streams.length;
  const withResult = total - buckets.unavailable.length - buckets['no-result'].length;
  const onTime = withResult - buckets.overdue.length;
  return { total, withResult, onTime, counted: onTime - buckets.incomplete.length, buckets };
}

// ---------------------------------------------------------------- summary

export interface PortfolioSummary {
  total: number;
  projects: number;
  byState: Record<DisplayState, number>;
  coverage: Coverage;
  running: number;
  aggregate: { passed: number; total: number; rate: number | null; streams: number; likeForLikePp: number | null; pairedStreams: number };
}

export function summarize(streams: StreamSnapshot[]): PortfolioSummary {
  const byState = Object.fromEntries(DISPLAY_STATES.map((s) => [s, 0])) as Record<DisplayState, number>;
  streams.forEach((s) => (byState[displayState(s)] += 1));
  const cov = coverage(streams);
  const usable = cov.buckets.counted;
  const passed = usable.reduce((n, s) => n + s.latest!.counts.passed, 0);
  const total = usable.reduce((n, s) => n + s.latest!.counts.total, 0);
  // Like-for-like change: same counted streams, latest vs previous comparable, scope-changed streams left out.
  const paired = usable.filter((s) => s.previous && s.changeConfidence === 'normal');
  const curP = paired.reduce((n, s) => n + s.latest!.counts.passed, 0);
  const curT = paired.reduce((n, s) => n + s.latest!.counts.total, 0);
  const prevP = paired.reduce((n, s) => n + s.previous!.counts.passed, 0);
  const prevT = paired.reduce((n, s) => n + s.previous!.counts.total, 0);
  return {
    total: streams.length,
    projects: new Set(streams.map((s) => s.config.project)).size,
    byState,
    coverage: cov,
    running: streams.filter((s) => s.running).length,
    aggregate: {
      passed,
      total,
      rate: total ? passed / total : null,
      streams: usable.length,
      likeForLikePp: curT && prevT ? (curP / curT - prevP / prevT) * 100 : null,
      pairedStreams: paired.length,
    },
  };
}

// ---------------------------------------------------------------- triage ranking
//
// One deterministic order, shared by the "Investigate first" panel and "Sort: Priority"
// (PRODUCT_DECISIONS.md, D3):
//   1. state: Critical > Attention > Stale > Unavailable > No result > Healthy
//   2. a current (on-time) result before an overdue one
//   3. more failed cases first (impact)
//   4. larger drop vs the previous comparable run first
//   5. name

const TRIAGE_ORDER: Record<DisplayState, number> = { Critical: 0, Attention: 1, Stale: 2, Unavailable: 3, NoResult: 4, Healthy: 5 };

/** Values the viewer can see: last-good numbers of unavailable sources never rank or sort. */
const shownRate = (s: StreamSnapshot) =>
  s.availability === 'ok' && s.latest && (s.latest.status === 'PASSED' || s.latest.status === 'FAILED') ? s.latest.passRate : null;
const shownChange = (s: StreamSnapshot) => (s.availability === 'ok' ? s.changePp : null);
const shownFailed = (s: StreamSnapshot) => (s.availability === 'ok' && s.latest ? s.latest.counts.failed : 0);
const isCurrent = (s: StreamSnapshot) => s.availability === 'ok' && !!s.latest && s.freshness.state !== 'stale';

function byName(a: StreamSnapshot, b: StreamSnapshot) {
  return `${a.config.project}/${a.config.name}/${a.config.environment}`.localeCompare(`${b.config.project}/${b.config.name}/${b.config.environment}`);
}

export function triageCompare(a: StreamSnapshot, b: StreamSnapshot): number {
  return (
    TRIAGE_ORDER[displayState(a)] - TRIAGE_ORDER[displayState(b)] ||
    Number(isCurrent(b)) - Number(isCurrent(a)) ||
    shownFailed(b) - shownFailed(a) ||
    (shownChange(a) ?? 0) - (shownChange(b) ?? 0) ||
    byName(a, b)
  );
}

export const needsAction = (s: StreamSnapshot) => {
  const st = displayState(s);
  return st === 'Critical' || st === 'Attention';
};
export const isDataGap = (s: StreamSnapshot) => {
  const st = displayState(s);
  return st === 'Stale' || st === 'Unavailable' || st === 'NoResult';
};

/** Reasons (as messages) why `s` is ranked where it is among the actionable streams. */
export function whyFirst(s: StreamSnapshot, ranked: StreamSnapshot[]): Msg[] {
  const peers = ranked.filter((x) => displayState(x) === displayState(s));
  const out: Msg[] = [stateLabel(displayState(s))];
  if (isCurrent(s)) out.push(msg('why.current'));
  else if (s.latest) out.push(msg('why.overdue'));
  const failed = shownFailed(s);
  if (failed > 0 && peers.every((p) => p === s || shownFailed(p) <= failed)) out.push(msg('why.mostFailed', { n: failed }));
  else if (failed > 0) out.push(msg('why.failed', { n: failed }));
  const ch = shownChange(s);
  if (ch !== null && ch <= -0.25 && ranked.filter(needsAction).every((p) => p === s || (shownChange(p) ?? 0) >= ch)) out.push(msg('why.largestDrop'));
  return out;
}

// ---------------------------------------------------------------- filtering & sorting

export function applyFilters(streams: StreamSnapshot[], f: Filters, ignore?: keyof Filters | (keyof Filters)[]): StreamSnapshot[] {
  const skip = new Set(Array.isArray(ignore) ? ignore : ignore ? [ignore] : []);
  const q = f.q.trim().toLowerCase();
  return streams.filter((s) => {
    const c = s.config;
    if (!skip.has('health') && f.health.length && !f.health.includes(displayState(s))) return false;
    if (!skip.has('coverage') && f.coverage.length && !f.coverage.includes(coverageOf(s))) return false;
    if (!skip.has('sig') && f.sig.length && !matchesSignal(s, f.sig)) return false;
    if (!skip.has('team') && f.team.length && !f.team.includes(c.team)) return false;
    if (!skip.has('project') && f.project.length && !f.project.includes(c.project)) return false;
    if (!skip.has('env') && f.env.length && !f.env.includes(c.environment)) return false;
    if (!skip.has('stream') && f.stream.length && !f.stream.includes(c.name)) return false;
    if (!skip.has('freshness') && f.freshness.length) {
      const fs = s.availability === 'unavailable' ? 'missing' : s.freshness.state;
      if (!f.freshness.includes(fs)) return false;
    }
    if (q && !`${c.project} ${c.name} ${c.environment} ${c.team}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function compareStreams(sort: SortBy) {
  return (a: StreamSnapshot, b: StreamSnapshot): number => {
    switch (sort) {
      case 'name':
        return byName(a, b);
      case 'passrate':
        return (shownRate(a) ?? 2) - (shownRate(b) ?? 2) || byName(a, b);
      case 'change':
        return (shownChange(a) ?? 999) - (shownChange(b) ?? 999) || byName(a, b);
      case 'age':
        return (b.freshness.ageMinutes ?? Infinity) - (a.freshness.ageMinutes ?? Infinity) || byName(a, b);
      default:
        return triageCompare(a, b);
    }
  };
}

export function worstState(streams: StreamSnapshot[]): DisplayState {
  return [...streams].sort(triageCompare)[0] ? displayState([...streams].sort(triageCompare)[0]) : 'Healthy';
}

/** First reason that explains the state (not an info note). */
export function headlineReason(s: StreamSnapshot): Msg {
  const r = s.health.reasons.find((x) => x.severity !== 'info') ?? s.health.reasons[0];
  return r?.msg ?? msg('reason.none');
}
