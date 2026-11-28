/**
 * "Latest Qualified Execution" rules — TypeScript port of ../../tools/latest_rules.py
 * (validated 15/15 against fixtures/acceptance_fixtures.json). In production these
 * run in the BFF; the prototype runs them in-browser over demo launches so the UI
 * is driven by the same semantics.
 */
import type {
  Counts,
  DefectCounts,
  Execution,
  HealthState,
  Reason,
  RpLaunch,
  RunningInfo,
  StreamConfig,
  StreamSnapshot,
  Unavailability,
} from './types';
import { dur, msg, nested, pct, pp, time, type Msg } from './messages';

export const CALCULATION_VERSION = 'v1-prototype';
const COMPLETE = new Set(['PASSED', 'FAILED']);
const INCOMPLETE = new Set(['INTERRUPTED', 'STOPPED', 'CANCELLED']);
const SEVERITY: Record<HealthState, number> = {
  Unknown: -1,
  Healthy: 0,
  Attention: 1,
  Stale: 2,
  Critical: 3,
};
const HISTORY_LIMIT = 30;

export function attrs(launch: RpLaunch): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of launch.attributes ?? []) {
    if (a.key && !(a.key in out)) out[a.key] = a.value;
  }
  return out;
}

/** True when a launch carries two or more distinct values for the same attribute key. */
export function hasConflictingAttr(launch: RpLaunch, key: string): boolean {
  const seen = new Set<string>();
  for (const a of launch.attributes ?? []) {
    if (a.key === key) {
      seen.add(a.value);
      if (seen.size > 1) return true;
    }
  }
  return false;
}

/** RP omits zero counters (observed: `passed,total` with no `failed`). */
export function counts(e: Partial<Record<string, number>> | undefined): Counts {
  const passed = Number(e?.passed ?? 0);
  const failed = Number(e?.failed ?? 0);
  const skipped = Number(e?.skipped ?? 0);
  const total = Number(e?.total ?? passed + failed + skipped);
  return { passed, failed, skipped, other: Math.max(total - passed - failed - skipped, 0), total };
}

function defects(l: RpLaunch): DefectCounts {
  const d = l.statistics.defects ?? {};
  return {
    to_investigate: d.to_investigate?.total ?? 0,
    product_bug: d.product_bug?.total ?? 0,
    automation_bug: d.automation_bug?.total ?? 0,
    system_issue: d.system_issue?.total ?? 0,
    no_defect: d.no_defect?.total ?? 0,
  };
}

/** Does the launch belong to the stream at all (selectors only, no conflicting selector keys)? */
export function matchesStream(launch: RpLaunch, stream: StreamConfig): boolean {
  const a = attrs(launch);
  return Object.entries(stream.match).every(([k, v]) => a[k] === v && !hasConflictingAttr(launch, k));
}

/** Why a stream-matching launch is not qualified, or null when it qualifies. */
export function exclusionReason(launch: RpLaunch, stream: StreamConfig): Msg | null {
  if (launch.mode !== 'DEFAULT') return msg('excluded.debugMode');
  if (hasConflictingAttr(launch, 'pf.run_type')) return msg('excluded.conflictingRunType');
  const rt = attrs(launch)['pf.run_type'];
  // Positive allowlist qualification (live mode): missing or unrecognized run types never qualify.
  if (stream.allowedRunTypes && stream.allowedRunTypes.length > 0) {
    if (!rt) return msg('excluded.missingRunType');
    if (!stream.allowedRunTypes.includes(rt)) return msg('excluded.runType', { type: rt });
    return null;
  }
  // Denylist fallback (used by offline fixture parity and demo dataset).
  if (rt && stream.excludeRunTypes.includes(rt)) return msg('excluded.runType', { type: rt });
  return null;
}

export function passRate(c: Counts): number | null {
  return c.total === 0 ? null : c.passed / c.total;
}

function toExecutions(launches: RpLaunch[], stream: StreamConfig, reason?: (l: RpLaunch) => Msg | undefined): Execution[] {
  const groups = new Map<string, RpLaunch[]>();
  for (const l of launches) {
    const gid = stream.logicalKey ? attrs(l)[stream.logicalKey] : undefined;
    const key = gid ?? `launch:${l.id}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const out: Execution[] = [];
  for (const members of groups.values()) {
    const statuses = new Set(members.map((m) => m.status));
    const status = statuses.has('IN_PROGRESS')
      ? 'IN_PROGRESS'
      : [...statuses].some((s) => INCOMPLETE.has(s))
        ? 'INTERRUPTED'
        : statuses.has('FAILED')
          ? 'FAILED'
          : 'PASSED';
    const c: Counts = { passed: 0, failed: 0, skipped: 0, other: 0, total: 0 };
    const d: DefectCounts = { to_investigate: 0, product_bug: 0, automation_bug: 0, system_issue: 0, no_defect: 0 };
    for (const m of members) {
      const mc = counts(m.statistics.executions);
      (Object.keys(c) as (keyof Counts)[]).forEach((k) => (c[k] += mc[k]));
      const md = defects(m);
      (Object.keys(d) as (keyof DefectCounts)[]).forEach((k) => (d[k] += md[k]));
    }
    const primary = [...members].sort((a, b) =>
      (b.endTime ?? '').localeCompare(a.endTime ?? '') || b.startTime.localeCompare(a.startTime) || b.id - a.id,
    )[0];
    const a = attrs(primary);
    const ends = members.filter((m) => m.endTime).map((m) => new Date(m.endTime!).getTime());
    out.push({
      launchId: primary.id,
      launchIds: members.map((m) => m.id).sort((x, y) => x - y),
      name: primary.name,
      status,
      counts: c,
      passRate: passRate(c),
      startedAt: new Date(Math.min(...members.map((m) => new Date(m.startTime).getTime()))),
      finishedAt: status === 'IN_PROGRESS' || ends.length === 0 ? null : new Date(Math.max(...ends)),
      businessDate: a['pf.business_date'] ?? null,
      cycleId: a['pf.cycle'] ?? null,
      scope: a[stream.scopeKey] ?? null,
      runType: a['pf.run_type'] ?? null,
      hasRetries: members.some((m) => m.hasRetries),
      rerun: members.some((m) => m.rerun),
      defects: d,
      excludedReason: reason?.(primary),
    });
  }
  return out;
}

/** Completion time first, then start time, then id: observed data has same-second starts. */
function byCompletionDesc(a: Execution, b: Execution): number {
  return (
    (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0) ||
    b.startedAt.getTime() - a.startedAt.getTime() ||
    b.launchId - a.launchId
  );
}

export interface ScanCompleteness {
  latestProven: boolean;
  baselineProven: boolean;
  pagesFetched: number;
  totalPages: number;
}

export interface EvaluateOptions {
  rpVersion: string;
  source: string;
  unavailable?: Unavailability | null;
  /** When provided by a bounded multi-page scanner, suppresses unproven latest/baseline KPIs. */
  scanIncomplete?: ScanCompleteness | null;
}

export function evaluateStream(
  stream: StreamConfig,
  projectLaunches: RpLaunch[],
  now: Date,
  opts: EvaluateOptions,
): StreamSnapshot {
  if (opts.unavailable) {
    const cutoff = opts.unavailable.lastGoodAt;
    const visible = cutoff
      ? projectLaunches.filter((l) => new Date(l.startTime) <= cutoff)
      : [];
    const lastGood = evaluateStream(stream, visible, cutoff ?? now, { ...opts, unavailable: null });
    return {
      ...lastGood,
      collectedAt: now,
      availability: 'unavailable',
      unavailable: opts.unavailable,
      lastKnownHealth: cutoff ? lastGood.health.state : null,
      running: null,
      health: {
        state: 'Unknown',
        reasons: [
          {
            severity: 'Unknown',
            // Absolute time: reasons are computed at collection and must not drift from live panels.
            msg: msg('reason.unavailable', { status: opts.unavailable.httpStatus, time: time(opts.unavailable.since) }),
          },
          cutoff
            ? { severity: 'info', msg: msg('reason.lastGood', { state: nested(msg(`state.${lastGood.health.state}.label`)) }) }
            : { severity: 'info', msg: msg('reason.noSnapshot') },
        ],
      },
    };
  }

  const candidates = projectLaunches.filter((l) => matchesStream(l, stream));
  const qualifiedLaunches = candidates.filter((l) => exclusionReason(l, stream) === null);
  const excludedLaunches = candidates.filter((l) => exclusionReason(l, stream) !== null);
  const execs = toExecutions(qualifiedLaunches, stream);
  const running = execs
    .filter((e) => e.status === 'IN_PROGRESS')
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  const done = execs.filter((e) => e.status !== 'IN_PROGRESS').sort(byCompletionDesc);
  const excluded = toExecutions(excludedLaunches, stream, (l) => exclusionReason(l, stream) ?? undefined).sort(
    (a, b) => b.startedAt.getTime() - a.startedAt.getTime(),
  );

  const reasons: Reason[] = [];
  let sev: HealthState = 'Healthy';
  const flag = (state: Exclude<HealthState, 'Healthy' | 'Unknown'>, m: Msg) => {
    reasons.push({ severity: state, msg: m });
    if (SEVERITY[state] > SEVERITY[sev]) sev = state;
  };

  const base: Omit<StreamSnapshot, 'latest' | 'previous' | 'changePp' | 'changeConfidence' | 'freshness' | 'health' | 'running'> = {
    key: `${stream.project}/${stream.id}`,
    config: stream,
    collectedAt: now,
    availability: 'ok',
    unavailable: null,
    lastKnownHealth: null,
    history: done.slice(0, HISTORY_LIMIT),
    excluded: excluded.slice(0, 12),
    provenance: {
      queryVersion: 'v1',
      calculationVersion: CALCULATION_VERSION,
      source: opts.source,
      rpVersion: opts.rpVersion,
      passRatePolicy: 'policy.passRate',
      attemptPolicy: 'policy.attempt',
      ...(opts.scanIncomplete ? { scanComplete: false } : {}),
    },
  };

  let runningInfo: RunningInfo | null = null;
  if (running[0]) {
    const r = running[0];
    const expected = (done[0] && done[0].counts.total) || null;
    runningInfo = { launchId: r.launchId, startedAt: r.startedAt, executed: r.counts.total, failed: r.counts.failed, expected };
    reasons.push({ severity: 'info', msg: msg('reason.running', { time: time(r.startedAt) }) });
  }

  // If a bounded scan stopped before proving the latest qualified result, never report unproven KPIs or "no result".
  if (opts.scanIncomplete && !opts.scanIncomplete.latestProven) {
    return {
      ...base,
      latest: null,
      previous: null,
      running: runningInfo,
      history: [],
      changePp: null,
      changeConfidence: null,
      freshness: { state: 'missing', ageMinutes: null, expectedWithinMinutes: stream.cadenceMinutes, graceMinutes: stream.graceMinutes },
      health: {
        state: 'Unknown',
        reasons: [
          ...reasons,
          {
            severity: 'Unknown',
            msg: msg('reason.scanIncomplete', { pages: opts.scanIncomplete.pagesFetched, totalPages: opts.scanIncomplete.totalPages }),
          },
        ],
      },
    };
  }

  const cur = done[0] ?? null;
  const baselineUnproven = Boolean(opts.scanIncomplete && !opts.scanIncomplete.baselineProven);
  const prev =
    cur && !baselineUnproven
      ? done.slice(1).find((e) => COMPLETE.has(e.status) && e.counts.total > 0 && e.scope === cur.scope) ?? null
      : null;

  if (!cur) {
    const ex = excluded.length;
    return {
      ...base,
      latest: null,
      previous: null,
      running: runningInfo,
      changePp: null,
      changeConfidence: null,
      freshness: { state: 'missing', ageMinutes: null, expectedWithinMinutes: stream.cadenceMinutes, graceMinutes: stream.graceMinutes },
      health: {
        state: 'Unknown',
        reasons: [
          ...reasons,
          { severity: 'Unknown', msg: msg('reason.noResult') },
          ...(ex ? [{ severity: 'info' as const, msg: msg('reason.excluded', { count: ex }) }] : []),
        ],
      },
    };
  }

  // Freshness: per-stream cadence + grace, never a global 24 h rule.
  const ageMin = (now.getTime() - cur.finishedAt!.getTime()) / 60000;
  const fstate = ageMin <= stream.cadenceMinutes ? 'fresh' : ageMin <= stream.cadenceMinutes + stream.graceMinutes ? 'due' : 'stale';
  if (fstate === 'stale') {
    flag('Stale', msg('reason.stale', { age: dur(ageMin), cadence: dur(stream.cadenceMinutes), grace: dur(stream.graceMinutes) }));
  }

  // Outcome of the latest qualified run. Never substitute an older passing run.
  const c = cur.counts;
  if (INCOMPLETE.has(cur.status)) {
    const exp = prev?.counts.total;
    flag('Critical', exp ? msg('reason.interruptedOf', { ran: c.total, expected: exp }) : msg('reason.interrupted', { ran: c.total }));
  } else if (c.total === 0) {
    flag('Critical', msg('reason.empty'));
  } else if (c.failed > 0) {
    const critical = cur.passRate !== null && cur.passRate < stream.criticalPassRate;
    flag(
      critical ? 'Critical' : 'Attention',
      critical
        ? msg('reason.failedCritical', { failed: c.failed, total: c.total, rate: pct(cur.passRate), threshold: pct(stream.criticalPassRate, 0) })
        : msg('reason.failed', { failed: c.failed, total: c.total }),
    );
    if (cur.defects.to_investigate > 0) {
      reasons.push({ severity: 'info', msg: msg('reason.uninvestigated', { n: cur.defects.to_investigate, failed: c.failed }) });
    }
  } else if (cur.status === 'FAILED') {
    // Approved rule 5: a failed launch without failed cases is Attention. It is an execution problem, not a test-quality one.
    flag('Attention', msg('reason.setupFailure', { total: c.total }));
  }

  let changePp: number | null = null;
  let changeConfidence: 'normal' | 'low' | null = null;
  if (baselineUnproven) {
    reasons.push({
      severity: 'info',
      msg: msg('reason.baselineScanIncomplete', { pages: opts.scanIncomplete!.pagesFetched, totalPages: opts.scanIncomplete!.totalPages }),
    });
  } else if (!prev || cur.passRate === null || INCOMPLETE.has(cur.status)) {
    reasons.push({ severity: 'info', msg: msg(!prev ? 'reason.noBaseline' : 'reason.noTrend') });
  } else {
    changePp = Math.round((cur.passRate - prev.passRate!) * 100 * 1000) / 1000;
    const drift = Math.abs(c.total - prev.counts.total) / Math.max(prev.counts.total, 1);
    changeConfidence = drift <= stream.scopeTolerance ? 'normal' : 'low';
    if (changeConfidence === 'low') {
      reasons.push({ severity: 'info', msg: msg('reason.scopeChanged', { from: prev.counts.total, to: c.total }) });
    }
    if (changePp <= -stream.attentionDropPp) {
      flag('Attention', msg('reason.drop', { pp: pp(Math.abs(changePp)) }));
    }
  }

  if (!reasons.some((r) => r.severity !== 'info')) {
    reasons.unshift({ severity: 'ok', msg: c.skipped ? msg('reason.allPassedSkipped', { skipped: c.skipped }) : msg('reason.allPassed', { total: c.total }) });
  }

  return {
    ...base,
    latest: cur,
    previous: prev,
    running: runningInfo,
    changePp,
    changeConfidence,
    freshness: { state: fstate, ageMinutes: ageMin, expectedWithinMinutes: stream.cadenceMinutes, graceMinutes: stream.graceMinutes },
    health: { state: sev, reasons: sortReasons(reasons) },
  };
}

function sortReasons(r: Reason[]): Reason[] {
  const order: Record<string, number> = { Critical: 0, Stale: 1, Attention: 2, Unknown: 3, ok: 4, info: 5 };
  return [...r].sort((a, b) => order[a.severity] - order[b.severity]);
}

/** Severity rank used for sorting: higher = more urgent. Unknown sits between Stale and Attention for triage. */
export const PRIORITY: Record<HealthState, number> = { Critical: 5, Stale: 3, Unknown: 3.5, Attention: 4, Healthy: 0 };

/** Server-side authorization gate (BFF): drop rows for projects the viewer is not assigned to. */
export function filterForViewer<T extends { config: StreamConfig }>(rows: T[], viewerProjects: string[]): T[] {
  const allowed = new Set(viewerProjects);
  return rows.filter((r) => allowed.has(r.config.project));
}
