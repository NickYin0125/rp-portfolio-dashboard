/**
 * Project Quality Intelligence V1 — Core Semantic Analytics Engine.
 *
 * Reuses Portfolio's formal qualification & stream evaluation (`evaluateStream`, `signalsOf`)
 * so Portfolio and Project formal quality facts reconcile 100% (PD-DI-34), while cleanly
 * supporting unconfigured observed-only projects (PD-DI-10) and rich/poor metadata (PD-DI-23..25).
 */
import type {
  AttributeDimensionSummary,
  DefectCategory,
  DefectSubtypeInfo,
  DiagnosticKind,
  DimensionGroupCollection,
  DimensionGroupRow,
  EnrichedLeafItem,
  EvidenceHistoryEntry,
  FailedTriageSummary,
  FailureLifecycle,
  GovernedStreamParity,
  HistoryMatrixCell,
  HistoryMatrixColumn,
  HistoryMatrixDto,
  HistoryMatrixRow,
  HistoryStripCell,
  LaunchDurationPoint,
  LeafStatus,
  LeafTestItem,
  ProjectLaunchSummary,
  ProjectOverviewDto,
  ProjectScopeOption,
  ReportingGapInfo,
  RetrySummary,
  StabilityCaseRow,
  StabilityDto,
} from '../../../prototype/src/domain/projectTypes';
import type { RpLaunch, StreamConfig, StreamSnapshot } from '../../../prototype/src/domain/types';
import { attrs, counts, evaluateStream, exclusionReason, matchesStream, passRate } from '../../../prototype/src/domain/rules';
import type { RpHistoryEntryRaw } from '../rpClient';
import { durationBetweenMs, normalizeIsoTimestamp } from './leafSelector';
import type { ReconcileResult } from './reconcile';

function reportingCoverageOf(s: StreamSnapshot): 'counted' | 'overdue' | 'incomplete' | 'no-result' | 'unavailable' {
  if (s.availability === 'unavailable') return 'unavailable';
  if (!s.latest) return 'no-result';
  if (s.freshness.state === 'stale') return 'overdue';
  if (!(s.latest.status === 'PASSED' || s.latest.status === 'FAILED') || s.latest.counts.total === 0) return 'incomplete';
  return 'counted';
}

function executionSignalOf(s: StreamSnapshot): 'interrupted' | 'setup-failure' | 'no-cases' | null {
  const l = s.latest;
  if (s.availability !== 'ok' || !l) return null;
  if (l.status === 'INTERRUPTED' || l.status === 'STOPPED' || l.status === 'CANCELLED') return 'interrupted';
  if (l.counts.total === 0) return 'no-cases';
  if (l.status === 'FAILED' && l.counts.failed === 0) return 'setup-failure';
  return null;
}

export const UNATTRIBUTED_KEY = '__UNATTRIBUTED__';
export const SUITE_DIMENSION_KEY = '__SUITE__';
export const MIN_VARIABILITY_OBSERVATIONS = 5;
export const MIN_DURATION_BASELINE_SAMPLES = 3;

const INCOMPLETE_STATUSES = new Set(['INTERRUPTED', 'STOPPED', 'CANCELLED']);
const NON_FORMAL_RUN_TYPES = new Set(['adhoc', 'ad-hoc', 'debug', 'manual', 'experimental', 'dev']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function attrOf(launch: RpLaunch, ...keys: string[]): string | null {
  const a = attrs(launch);
  for (const k of keys) {
    if (a[k] && a[k].trim()) return a[k].trim();
  }
  return null;
}

function titleCaseDim(key: string): string {
  if (key === SUITE_DIMENSION_KEY) return 'Suite';
  return key
    .replace(/^pf\./, '')
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function launchEndMs(l: Pick<ProjectLaunchSummary, 'endTime' | 'startTime'>): number {
  return Date.parse(l.endTime ?? l.startTime) || 0;
}

export function byLaunchTimeDesc(a: ProjectLaunchSummary, b: ProjectLaunchSummary): number {
  return (
    launchEndMs(b) - launchEndMs(a) ||
    (Date.parse(b.startTime) || 0) - (Date.parse(a.startTime) || 0) ||
    b.launchId - a.launchId
  );
}

export function byLaunchTimeAsc(a: ProjectLaunchSummary, b: ProjectLaunchSummary): number {
  return -byLaunchTimeDesc(a, b);
}

function computeGovernedGaps(
  scopeId: string,
  qualifiedLaunches: ProjectLaunchSummary[],
  cadenceMinutes: number,
  graceMinutes: number,
): ReportingGapInfo[] {
  if (qualifiedLaunches.length < 2 || cadenceMinutes <= 0) return [];
  const sorted = [...qualifiedLaunches].sort(byLaunchTimeAsc);
  const thresholdMs = (cadenceMinutes + graceMinutes) * 60_000;
  const cadenceMs = cadenceMinutes * 60_000;
  const gaps: ReportingGapInfo[] = [];

  for (let i = 1; i < sorted.length; i += 1) {
    const prevMs = launchEndMs(sorted[i - 1]);
    const currMs = launchEndMs(sorted[i]);
    const diff = currMs - prevMs;
    if (diff > thresholdMs) {
      let expected = prevMs + cadenceMs;
      let idx = 0;
      while (expected + graceMinutes * 60_000 < currMs && idx < 10) {
        const iso = new Date(expected).toISOString();
        const date = iso.slice(0, 10);
        gaps.push({
          gapId: `gap:${scopeId}:${date}:${idx}`,
          date,
          scopeId,
          expectedAt: iso,
          cadenceHours: Math.round((cadenceMinutes / 60) * 10) / 10,
          graceHours: Math.round((graceMinutes / 60) * 10) / 10,
          detail: `No qualified launch arrived within the configured ${Math.round(cadenceMinutes / 60)}h cadence (+${Math.round(graceMinutes / 60)}h grace) window between #${sorted[i - 1].launchId} and #${sorted[i].launchId}.`,
        });
        expected += cadenceMs;
        idx += 1;
      }
    }
  }
  return gaps;
}

export function buildProjectOverview(params: {
  project: string;
  now: Date;
  rpBaseUrl: string;
  rpVersion: string;
  viewer: ProjectOverviewDto['viewer'];
  configuredStreams: StreamConfig[];
  defaultLaunches: RpLaunch[];
  debugLaunches: RpLaunch[];
  defectSubtypes: Record<string, DefectSubtypeInfo>;
  scanIncomplete: boolean;
  totalAvailableLaunches?: number | null;
  warnings: string[];
}): ProjectOverviewDto {
  const {
    project,
    now,
    rpBaseUrl,
    rpVersion,
    viewer,
    configuredStreams,
    defaultLaunches,
    debugLaunches,
    defectSubtypes,
    scanIncomplete,
    totalAvailableLaunches = null,
    warnings,
  } = params;

  const configured = configuredStreams.length > 0;
  const allRawLaunchesMap = new Map<number, RpLaunch>();
  for (const l of defaultLaunches) allRawLaunchesMap.set(l.id, l);
  for (const l of debugLaunches) {
    if (!allRawLaunchesMap.has(l.id)) allRawLaunchesMap.set(l.id, l);
  }
  const allRawLaunches = [...allRawLaunchesMap.values()];

  // 1. Governed stream parity via exact shared `evaluateStream` (PD-DI-34).
  const governedParities: GovernedStreamParity[] = configuredStreams.map((stream) => {
    const snap = evaluateStream(stream, defaultLaunches, now, {
      rpVersion,
      source: `ReportPortal API (${rpVersion})`,
    });
    return {
      streamId: stream.id,
      name: stream.name,
      environment: stream.environment,
      team: stream.team,
      healthState: snap.health.state,
      reportingCoverage: reportingCoverageOf(snap),
      executionSignal: executionSignalOf(snap),
      latestLaunchId: snap.latest?.launchId ?? null,
      latestStatus: snap.latest?.status ?? null,
      latestFinishedAt: snap.latest?.finishedAt ? snap.latest.finishedAt.toISOString() : null,
      latestCounts: snap.latest?.counts ?? null,
      latestPassRate: snap.latest?.passRate ?? null,
      previousLaunchId: snap.previous?.launchId ?? null,
      previousPassRate: snap.previous?.passRate ?? null,
      changePp: snap.changePp,
      changeConfidence: snap.changeConfidence,
      criticalPassRate: stream.criticalPassRate,
      cadenceMinutes: stream.cadenceMinutes,
      graceMinutes: stream.graceMinutes,
      freshnessState: snap.freshness.state,
      ageMinutes: snap.freshness.ageMinutes,
      excludedCount: snap.excluded.length,
      runningLaunchId: snap.running?.launchId ?? null,
      scanIncomplete: snap.provenance.scanComplete === false,
    };
  });

  // 2. Classify launches & derive scopes.
  const summaries: ProjectLaunchSummary[] = [];
  const runningSummaries: ProjectLaunchSummary[] = [];
  const observedScopeMap = new Map<
    string,
    { env: string | null; runType: string | null; declaredScope: string | null; total: number; qualified: number; newestMs: number }
  >();

  // Pre-pass for unconfigured projects: identify formal observed scope keys so adhoc/debug runs attach to matching env/scope.
  const formalScopeByEnvAndDecl = new Map<string, string>();
  if (!configured) {
    for (const l of allRawLaunches) {
      if (l.mode !== 'DEFAULT' || l.status === 'IN_PROGRESS') continue;
      const rt = attrOf(l, 'pf.run_type', 'run_type');
      if (rt && NON_FORMAL_RUN_TYPES.has(rt.toLowerCase())) continue;
      if (INCOMPLETE_STATUSES.has(l.status)) continue;
      const env = attrOf(l, 'pf.env', 'env');
      const declared = attrOf(l, 'pf.scope', 'scope');
      const scopeId = env || rt || declared ? `obs:${env ?? 'any'}|${rt ?? 'default'}|${declared ?? 'all'}` : 'obs:all';
      const lookup = `${env ?? ''}|${declared ?? ''}`;
      if (!formalScopeByEnvAndDecl.has(lookup)) {
        formalScopeByEnvAndDecl.set(lookup, scopeId);
      }
    }
  }

  for (const l of allRawLaunches) {
    const c = counts(l.statistics.executions);
    const d = l.statistics.defects ?? {};
    const nativeDefects = {
      to_investigate: d.to_investigate?.total ?? 0,
      product_bug: d.product_bug?.total ?? 0,
      automation_bug: d.automation_bug?.total ?? 0,
      system_issue: d.system_issue?.total ?? 0,
      no_defect: d.no_defect?.total ?? 0,
    };
    const env = attrOf(l, 'pf.env', 'env');
    const runType = attrOf(l, 'pf.run_type', 'run_type');
    const declaredScope = attrOf(l, 'pf.scope', 'scope');
    const streamAttr = attrOf(l, 'pf.stream', 'stream');
    const build = attrOf(l, 'pf.build', 'build', 'pf.cycle', 'version');
    const wallClockDurationMs = durationBetweenMs(l.startTime, l.endTime);

    let scopeId = 'obs:all';
    let streamId: string | null = null;
    let qualified = false;
    let diagnosticKind: DiagnosticKind | null = null;
    let excludedReason: string | null = null;

    if (configured) {
      const matchedStream = configuredStreams.find((s) => matchesStream(l, s)) ?? null;
      if (matchedStream) {
        scopeId = `stream:${matchedStream.id}`;
        streamId = matchedStream.id;
        const ex = exclusionReason(l, matchedStream);
        if (l.mode === 'DEBUG') {
          qualified = false;
          diagnosticKind = 'debug';
          excludedReason = 'DEBUG mode launch excluded from formal quality metrics';
        } else if (ex !== null) {
          qualified = false;
          diagnosticKind =
            runType && NON_FORMAL_RUN_TYPES.has(runType.toLowerCase())
              ? runType.toLowerCase() === 'debug'
                ? 'debug'
                : 'adhoc'
              : 'excluded';
          excludedReason = `Excluded by stream policy (${ex.id}${runType ? `: ${runType}` : ''})`;
        } else if (INCOMPLETE_STATUSES.has(l.status)) {
          qualified = false;
          diagnosticKind = 'interrupted';
          excludedReason = `Execution ended ${l.status} — partial pass rate excluded from quality curve`;
        } else if (l.status === 'IN_PROGRESS') {
          qualified = false;
          diagnosticKind = null;
          excludedReason = 'Execution currently in progress';
        } else if (c.total === 0) {
          qualified = false;
          diagnosticKind = 'excluded';
          excludedReason = 'Execution recorded zero statistical test items';
        } else {
          qualified = true;
        }
      } else {
        scopeId = 'obs:unmatched';
        qualified = false;
        diagnosticKind =
          l.mode === 'DEBUG'
            ? 'debug'
            : INCOMPLETE_STATUSES.has(l.status)
              ? 'interrupted'
              : runType && NON_FORMAL_RUN_TYPES.has(runType.toLowerCase())
                ? runType.toLowerCase() === 'debug'
                  ? 'debug'
                  : 'adhoc'
                : 'excluded';
        excludedReason = 'Launch does not match a configured reporting stream';
      }
    } else {
      // Unconfigured / observed-only project (e.g. `nick_personal`) — PD-DI-08 & PD-DI-10.
      const lookup = `${env ?? ''}|${declaredScope ?? ''}`;
      if (l.mode === 'DEBUG') {
        qualified = false;
        diagnosticKind = 'debug';
        excludedReason = 'DEBUG mode launch excluded from observed quality calculations';
        scopeId = formalScopeByEnvAndDecl.get(lookup) ?? (env || declaredScope ? `obs:${env ?? 'any'}|default|${declaredScope ?? 'all'}` : 'obs:all');
      } else if (runType && NON_FORMAL_RUN_TYPES.has(runType.toLowerCase())) {
        qualified = false;
        diagnosticKind = runType.toLowerCase() === 'debug' ? 'debug' : 'adhoc';
        excludedReason = `Non-formal run type (${runType}) excluded from quality calculations`;
        scopeId = formalScopeByEnvAndDecl.get(lookup) ?? (env || declaredScope ? `obs:${env ?? 'any'}|default|${declaredScope ?? 'all'}` : 'obs:all');
      } else if (INCOMPLETE_STATUSES.has(l.status)) {
        qualified = false;
        diagnosticKind = 'interrupted';
        excludedReason = `Execution ended ${l.status} — isolated from quality KPIs as diagnostic execution event`;
        scopeId =
          formalScopeByEnvAndDecl.get(lookup) ??
          (env || runType || declaredScope ? `obs:${env ?? 'any'}|${runType ?? 'default'}|${declaredScope ?? 'all'}` : 'obs:all');
      } else if (l.status === 'IN_PROGRESS') {
        qualified = false;
        diagnosticKind = null;
        excludedReason = 'Execution currently in progress';
        scopeId =
          formalScopeByEnvAndDecl.get(lookup) ??
          (env || runType || declaredScope ? `obs:${env ?? 'any'}|${runType ?? 'default'}|${declaredScope ?? 'all'}` : 'obs:all');
      } else if (c.total === 0) {
        qualified = false;
        diagnosticKind = 'excluded';
        excludedReason = 'Execution recorded zero statistical test items';
        scopeId =
          formalScopeByEnvAndDecl.get(lookup) ??
          (env || runType || declaredScope ? `obs:${env ?? 'any'}|${runType ?? 'default'}|${declaredScope ?? 'all'}` : 'obs:all');
      } else {
        qualified = true;
        scopeId =
          env || runType || declaredScope
            ? `obs:${env ?? 'any'}|${runType ?? 'default'}|${declaredScope ?? 'all'}`
            : 'obs:all';
      }
    }

    const summary: ProjectLaunchSummary = {
      launchId: l.id,
      uuid: l.uuid,
      name: l.name,
      number: l.number,
      status: l.status,
      mode: l.mode,
      startTime: l.startTime,
      endTime: l.endTime,
      wallClockDurationMs,
      hasRetries: l.hasRetries,
      rerun: l.rerun,
      attributes: l.attributes,
      env,
      runType,
      declaredScope,
      streamAttr,
      build,
      counts: c,
      passRate: INCOMPLETE_STATUSES.has(l.status) ? null : passRate(c),
      nativeDefects,
      qualified,
      diagnosticKind,
      excludedReason,
      scopeId,
      streamId,
    };

    if (l.status === 'IN_PROGRESS') {
      runningSummaries.push(summary);
    } else {
      summaries.push(summary);
      if (!configured) {
        const entry = observedScopeMap.get(scopeId) ?? {
          env,
          runType: qualified ? runType : null,
          declaredScope,
          total: 0,
          qualified: 0,
          newestMs: 0,
        };
        entry.total += 1;
        if (qualified) {
          entry.qualified += 1;
          if (!entry.runType && runType) entry.runType = runType;
          if (!entry.env && env) entry.env = env;
          if (!entry.declaredScope && declaredScope) entry.declaredScope = declaredScope;
        }
        entry.newestMs = Math.max(entry.newestMs, launchEndMs(summary));
        observedScopeMap.set(scopeId, entry);
      }
    }
  }

  summaries.sort(byLaunchTimeDesc);
  runningSummaries.sort(byLaunchTimeDesc);

  const scopes: ProjectScopeOption[] = [];
  const gapsByScope: Record<string, ReportingGapInfo[]> = {};

  if (configured) {
    for (const s of configuredStreams) {
      const scopeId = `stream:${s.id}`;
      const inScope = summaries.filter((l) => l.scopeId === scopeId);
      const qual = inScope.filter((l) => l.qualified);
      scopes.push({
        id: scopeId,
        kind: 'governed',
        scopeKind: 'governed',
        heterogeneous: false,
        label: `${s.name} · ${s.environment}`,
        streamId: s.id,
        env: s.environment,
        runType: s.allowedRunTypes?.[0] ?? 'regression',
        declaredScope: qual[0]?.declaredScope ?? null,
        cadenceConfigured: true,
        cadenceMinutes: s.cadenceMinutes,
        graceMinutes: s.graceMinutes,
        criticalPassRate: s.criticalPassRate,
        attentionDropPp: s.attentionDropPp,
        scopeTolerance: s.scopeTolerance,
        launchCount: inScope.length,
        qualifiedCount: qual.length,
      });
      gapsByScope[scopeId] = computeGovernedGaps(scopeId, qual, s.cadenceMinutes, s.graceMinutes);
    }
    const unmatched = summaries.filter((l) => l.scopeId === 'obs:unmatched');
    if (unmatched.length > 0) {
      scopes.push({
        id: 'obs:unmatched',
        kind: 'observed',
        label: 'Unmatched project launches',
        streamId: null,
        env: null,
        runType: null,
        declaredScope: null,
        cadenceConfigured: false,
        cadenceMinutes: null,
        graceMinutes: null,
        criticalPassRate: null,
        attentionDropPp: null,
        scopeTolerance: 0.1,
        launchCount: unmatched.length,
        qualifiedCount: 0,
      });
    }
  } else {
    const entries = [...observedScopeMap.entries()].sort(
      (a, b) => b[1].qualified - a[1].qualified || b[1].newestMs - a[1].newestMs || a[0].localeCompare(b[0]),
    );
    for (const [id, info] of entries) {
      const parts = [info.env?.toUpperCase(), info.runType, info.declaredScope].filter(Boolean);
      const isAllObs = id === 'obs:all';
      scopes.push({
        id,
        kind: 'observed',
        scopeKind: isAllObs ? 'all_observed' : 'attributed',
        heterogeneous: isAllObs,
        label: parts.length > 0 ? parts.join(' · ') : 'All observed runs',
        streamId: null,
        env: info.env,
        runType: info.runType,
        declaredScope: info.declaredScope,
        cadenceConfigured: false,
        cadenceMinutes: null,
        graceMinutes: null,
        criticalPassRate: null,
        attentionDropPp: null,
        scopeTolerance: 0.1,
        launchCount: info.total,
        qualifiedCount: info.qualified,
      });
      gapsByScope[id] = [];
    }

    // ST-01: Lightweight native Launch Name fallback scopes for ungoverned launches lacking scope attributes
    // (exact native launch name only; zero speculative regex grouping; capped to top 12 repeated names).
    const obsAllLaunches = summaries.filter((l) => l.scopeId === 'obs:all');
    if (obsAllLaunches.length > 0) {
      const byName = new Map<string, { total: number; qualified: number; newestMs: number }>();
      for (const l of obsAllLaunches) {
        const cur = byName.get(l.name) ?? { total: 0, qualified: 0, newestMs: 0 };
        cur.total += 1;
        if (l.qualified) cur.qualified += 1;
        cur.newestMs = Math.max(cur.newestMs, launchEndMs(l));
        byName.set(l.name, cur);
      }
      const repeatedNames = [...byName.entries()]
        .filter(([, st]) => st.total >= 2)
        .sort((a, b) => b[1].qualified - a[1].qualified || b[1].newestMs - a[1].newestMs || a[0].localeCompare(b[0]))
        .slice(0, 12);
      for (const [launchName, st] of repeatedNames) {
        const nameScopeId = `name:${launchName}`;
        scopes.push({
          id: nameScopeId,
          kind: 'observed',
          scopeKind: 'launch_name',
          heterogeneous: false,
          label: `Launch: ${launchName}`,
          streamId: null,
          env: null,
          runType: null,
          declaredScope: null,
          cadenceConfigured: false,
          cadenceMinutes: null,
          graceMinutes: null,
          criticalPassRate: null,
          attentionDropPp: null,
          scopeTolerance: 0.1,
          launchCount: st.total,
          qualifiedCount: st.qualified,
        });
        gapsByScope[nameScopeId] = [];
      }
    }

    if (scopes.length === 0) {
      scopes.push({
        id: 'obs:all',
        kind: 'observed',
        scopeKind: 'all_observed',
        heterogeneous: true,
        label: 'All observed runs',
        streamId: null,
        env: null,
        runType: null,
        declaredScope: null,
        cadenceConfigured: false,
        cadenceMinutes: null,
        graceMinutes: null,
        criticalPassRate: null,
        attentionDropPp: null,
        scopeTolerance: 0.1,
        launchCount: 0,
        qualifiedCount: 0,
      });
    }
  }

  let defaultScopeId = scopes[0]?.id ?? 'obs:all';
  if (configured) {
    const withRuns = scopes.find((s) => s.kind === 'governed' && s.qualifiedCount > 0);
    if (withRuns) defaultScopeId = withRuns.id;
  }

  return {
    collectedAt: now.toISOString(),
    project,
    rpBaseUrl,
    rpVersion,
    viewer,
    governance: {
      configured,
      streams: governedParities,
    },
    scopes,
    defaultScopeId,
    defectSubtypes,
    launches: summaries,
    runningLaunches: runningSummaries,
    gapsByScope,
    scanIncomplete,
    totalAvailableLaunches,
    warnings,
  };
}

/**
 * Dynamically discovers item-level attribute dimensions from statistical leaves (DC-05, PD-DI-23..25).
 * Uses ONLY `item.attributes` (never launch attributes inherited by `/item?filter.has.compositeAttribute`).
 */
export function computeAttributeDimensions(
  leaves: LeafTestItem[],
  extraDiscoveredKeys: string[] = [],
): { dimensions: AttributeDimensionSummary[]; defaultGroupBy: string } {
  const totalDistinct = leaves.length;
  const keyValues = new Map<string, Set<string>>();
  const keyAttributed = new Map<string, number>();
  const keyOverlapping = new Map<string, number>();

  for (const k of extraDiscoveredKeys) {
    if (!keyValues.has(k)) {
      keyValues.set(k, new Set<string>());
      keyAttributed.set(k, 0);
      keyOverlapping.set(k, 0);
    }
  }

  for (const leaf of leaves) {
    for (const [k, vals] of Object.entries(leaf.attributes)) {
      if (vals.length === 0) continue;
      const set = keyValues.get(k) ?? new Set<string>();
      for (const v of vals) set.add(v);
      keyValues.set(k, set);
      keyAttributed.set(k, (keyAttributed.get(k) ?? 0) + 1);
      if (vals.length > 1) {
        keyOverlapping.set(k, (keyOverlapping.get(k) ?? 0) + 1);
      }
    }
  }

  // Only keep keys that actually appear on at least 1 statistical leaf item (defeats launch-only keys like `tier:gold` if absent on items).
  const preferredOrder = ['component', 'service', 'module', 'feature', 'layer', 'priority', 'team', 'owner', 'tier'];
  const populatedKeys = [...keyValues.keys()]
    .filter((k) => (keyAttributed.get(k) ?? 0) > 0)
    .sort((a, b) => {
      const ia = preferredOrder.indexOf(a.toLowerCase());
      const ib = preferredOrder.indexOf(b.toLowerCase());
      if (ia !== -1 || ib !== -1) {
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      }
      return (keyAttributed.get(b) ?? 0) - (keyAttributed.get(a) ?? 0) || a.localeCompare(b);
    });

  const dimensions: AttributeDimensionSummary[] = populatedKeys.map((k) => {
    const distinctAttributed = keyAttributed.get(k) ?? 0;
    const distinctUnattributed = Math.max(0, totalDistinct - distinctAttributed);
    const overlappingItems = keyOverlapping.get(k) ?? 0;
    const coveragePct = totalDistinct > 0 ? round3((distinctAttributed / totalDistinct) * 100) : 0;
    return {
      key: k,
      label: titleCaseDim(k),
      distinctAttributed,
      distinctUnattributed,
      overlappingItems,
      totalDistinct,
      coveragePct,
      values: [...(keyValues.get(k) ?? [])].sort((a, b) => a.localeCompare(b)),
    };
  });

  // Always include Suite / Path as fallback dimension for metadata-poor projects (clearing, risk, trading).
  const suiteVals = new Set<string>();
  let suiteAttr = 0;
  for (const l of leaves) {
    if (l.suitePath) {
      suiteVals.add(l.suitePath);
      suiteAttr += 1;
    }
  }
  dimensions.push({
    key: SUITE_DIMENSION_KEY,
    label: 'Suite',
    distinctAttributed: suiteAttr,
    distinctUnattributed: Math.max(0, totalDistinct - suiteAttr),
    overlappingItems: 0,
    totalDistinct,
    coveragePct: totalDistinct > 0 ? round3((suiteAttr / totalDistinct) * 100) : 0,
    values: [...suiteVals].sort((a, b) => a.localeCompare(b)),
  });

  const defaultGroupBy = populatedKeys[0] ?? SUITE_DIMENSION_KEY;
  return { dimensions, defaultGroupBy };
}

export function valuesForDimension(item: Pick<LeafTestItem, 'attributes' | 'suitePath'>, dimKey: string): string[] {
  if (dimKey === SUITE_DIMENSION_KEY) {
    return item.suitePath ? [item.suitePath] : [UNATTRIBUTED_KEY];
  }
  const vals = item.attributes[dimKey];
  return vals && vals.length > 0 ? vals : [UNATTRIBUTED_KEY];
}

/**
 * Computes failed-case defect triage strictly from `status === 'FAILED'` statistical leaves (PD-DI-05, PD-DI-06).
 * Excludes `SKIPPED` items with ReportPortal's auto-assigned `ti001` (disclosing skippedAutoTiCount separately).
 */
export function computeFailedTriage(leaves: LeafTestItem[]): FailedTriageSummary {
  const byCategory: Record<DefectCategory | 'UNCLASSIFIED', number> = {
    TO_INVESTIGATE: 0,
    PRODUCT_BUG: 0,
    AUTOMATION_BUG: 0,
    SYSTEM_ISSUE: 0,
    NO_DEFECT: 0,
    UNCLASSIFIED: 0,
  };
  const subtypeCounts = new Map<
    string,
    { locator: string; typeRef: DefectCategory | 'UNCLASSIFIED'; shortName: string; longName: string; color: string; count: number }
  >();

  let totalFailedLeaves = 0;
  let investigatedCount = 0;
  let toInvestigateCount = 0;
  let unclassifiedCount = 0;
  let skippedAutoTiCount = 0;

  for (const leaf of leaves) {
    if (leaf.status === 'SKIPPED') {
      if (leaf.defect?.typeRef === 'TO_INVESTIGATE') skippedAutoTiCount += 1;
      continue;
    }
    if (leaf.status !== 'FAILED') continue;

    totalFailedLeaves += 1;
    if (!leaf.defect) {
      unclassifiedCount += 1;
      byCategory.UNCLASSIFIED += 1;
      const cur = subtypeCounts.get('__UNCLASSIFIED__') ?? {
        locator: '__UNCLASSIFIED__',
        typeRef: 'UNCLASSIFIED' as const,
        shortName: 'NONE',
        longName: 'Unclassified',
        color: '#8b9cb0',
        count: 0,
      };
      cur.count += 1;
      subtypeCounts.set('__UNCLASSIFIED__', cur);
      continue;
    }

    const cat = leaf.defect.typeRef;
    byCategory[cat] = (byCategory[cat] ?? 0) + 1;
    if (cat === 'TO_INVESTIGATE') toInvestigateCount += 1;
    else if (cat === 'UNCLASSIFIED') unclassifiedCount += 1;
    else investigatedCount += 1;

    const cur = subtypeCounts.get(leaf.defect.locator) ?? {
      locator: leaf.defect.locator,
      typeRef: leaf.defect.typeRef,
      shortName: leaf.defect.shortName,
      longName: leaf.defect.longName,
      color: leaf.defect.color,
      count: 0,
    };
    cur.count += 1;
    subtypeCounts.set(leaf.defect.locator, cur);
  }

  const bySubtype = [...subtypeCounts.values()].sort((a, b) => b.count - a.count || a.shortName.localeCompare(b.shortName));

  return {
    totalFailedLeaves,
    investigatedCount,
    toInvestigateCount,
    unclassifiedCount,
    skippedAutoTiCount,
    byCategory,
    bySubtype,
  };
}

export function computeRetrySummary(leaves: LeafTestItem[]): RetrySummary {
  let retriedCases = 0;
  let retryRecovered = 0;
  let retryExhausted = 0;
  let firstAttemptPassed = 0;
  let finalPassed = 0;
  let totalRetryOverheadMs = 0;
  let sumFinalAttemptMs = 0;
  let sumCumulativeAttemptMs = 0;

  for (const l of leaves) {
    if (l.status === 'PASSED') finalPassed += 1;
    if (l.firstAttemptStatus === 'PASSED') firstAttemptPassed += 1;
    if (l.retries.length > 0) {
      retriedCases += 1;
      if (l.retryRecovered) retryRecovered += 1;
      if (l.retryExhausted) retryExhausted += 1;
      totalRetryOverheadMs += l.retryOverheadMs;
    }
    sumFinalAttemptMs += l.finalDurationMs ?? 0;
    sumCumulativeAttemptMs += l.cumulativeDurationMs ?? l.finalDurationMs ?? 0;
  }

  const total = leaves.length;
  return {
    retriedCases,
    retryRecovered,
    retryExhausted,
    firstAttemptPassed,
    firstAttemptPassRate: total > 0 ? firstAttemptPassed / total : null,
    finalPassRate: total > 0 ? finalPassed / total : null,
    totalRetryOverheadMs,
    sumFinalAttemptMs,
    sumCumulativeAttemptMs,
  };
}

/**
 * Post-filters raw `/item/history` entries by exact `testCaseId` and eligible cohort launches `<= anchorEndMs`
 * (defeating 32-bit `testCaseHash` collision & cross-cohort mixing, while flagging within-run ambiguity per FR-03).
 */
export function extractPostFilteredHistory(params: {
  rawEntries: RpHistoryEntryRaw[];
  exactTestCaseId: string;
  cohortLaunchesAsc: ProjectLaunchSummary[];
  anchorEndMs: number;
  /** Exact records from full launch leaf fetch for the target/anchor launch (prevents RP `filter.eq.id` sibling omission). */
  anchorLaunchOverride?: {
    launchId: number;
    records: LeafTestItem[];
  } | null;
}): {
  entries: EvidenceHistoryEntry[];
  strip: HistoryStripCell[];
  hashCollisionFilteredCount: number;
  rawResourcesSeen: number;
} {
  const { rawEntries, exactTestCaseId, cohortLaunchesAsc, anchorEndMs, anchorLaunchOverride } = params;
  const eligibleById = new Map<number, ProjectLaunchSummary>();
  for (const l of cohortLaunchesAsc) {
    if (launchEndMs(l) <= anchorEndMs) {
      eligibleById.set(l.launchId, l);
    }
  }

  const byLaunch = new Map<
    number,
    Array<{
      itemId: number;
      status: LeafStatus;
      paramsLabel: string;
      durationMs: number | null;
      retryCount: number;
      pathItemIds: number[];
    }>
  >();
  let hashCollisionFilteredCount = 0;
  let rawResourcesSeen = 0;
  const seenResourceIds = new Set<number>();

  for (const group of rawEntries) {
    const resources = Array.isArray(group.resources) ? group.resources : [];
    for (const r of resources) {
      if (!isRecord(r)) continue;
      // Ignore non-statistical retry child items if an upstream response exposes them alongside final attempts.
      if (r.retryOf !== null && r.retryOf !== undefined) continue;
      const launchId = typeof r.launchId === 'number' ? r.launchId : null;
      const itemId = typeof r.id === 'number' ? r.id : null;
      if (launchId === null || itemId === null) continue;
      // Deduplicate observations appearing in overlapping history pages before counting or aggregating.
      if (seenResourceIds.has(itemId)) continue;
      seenResourceIds.add(itemId);
      rawResourcesSeen += 1;
      if (!eligibleById.has(launchId)) continue;

      const tcId = typeof r.testCaseId === 'string' ? r.testCaseId.trim() : '';
      if (tcId !== exactTestCaseId) {
        hashCollisionFilteredCount += 1;
        continue;
      }

      const startIso = normalizeIsoTimestamp(r.startTime);
      const endIso = normalizeIsoTimestamp(r.endTime);
      const retriesArr = Array.isArray(r.retries) ? r.retries : [];
      const paramsArr = Array.isArray(r.parameters) ? r.parameters : [];
      const paramsLabel = paramsArr
        .filter(isRecord)
        .map((p) => (typeof p.key === 'string' && p.key ? `${p.key}=${p.value}` : String(p.value ?? '')))
        .filter(Boolean)
        .join(', ');
      const pathItemIds: number[] = [];
      if (isRecord(r.pathNames) && Array.isArray(r.pathNames.itemPaths)) {
        for (const node of r.pathNames.itemPaths) {
          if (isRecord(node) && typeof node.id === 'number') pathItemIds.push(node.id);
        }
      }

      const rawSt = typeof r.status === 'string' ? (r.status.trim().toUpperCase() as LeafStatus) : 'FAILED';
      const arr = byLaunch.get(launchId) ?? [];
      if (!arr.some((x) => x.itemId === itemId)) {
        arr.push({
          itemId,
          status: rawSt,
          paramsLabel,
          durationMs: durationBetweenMs(startIso, endIso),
          retryCount: retriesArr.length,
          pathItemIds,
        });
      }
      byLaunch.set(launchId, arr);
    }
  }

  // Override anchor/target launch with exact full-launch leaf observations so RP's backward `filter.eq.id` walk
  // never hides higher-ID duplicate siblings in the anchor launch (TEST-01 / FR-03).
  if (anchorLaunchOverride && eligibleById.has(anchorLaunchOverride.launchId)) {
    byLaunch.set(
      anchorLaunchOverride.launchId,
      anchorLaunchOverride.records.map((rec) => ({
        itemId: rec.itemId,
        status: rec.status,
        paramsLabel: rec.paramsLabel,
        durationMs: rec.finalDurationMs,
        retryCount: rec.retries.length,
        pathItemIds: rec.pathItemIds,
      })),
    );
  }

  const orderedEligible = [...eligibleById.values()].sort(byLaunchTimeAsc);
  const entries: EvidenceHistoryEntry[] = [];
  const strip: HistoryStripCell[] = [];

  for (const launch of orderedEligible) {
    const recs = byLaunch.get(launch.launchId) ?? [];
    const date = (launch.endTime ?? launch.startTime).slice(0, 10);
    if (recs.length === 0) {
      entries.push({
        launchId: launch.launchId,
        launchName: launch.name,
        date,
        status: 'ABSENT',
        itemId: null,
        durationMs: null,
        retryCount: 0,
        ambiguousInRun: false,
        records: [],
      });
      strip.push({
        launchId: launch.launchId,
        date,
        status: 'ABSENT',
        itemId: null,
        retryCount: 0,
        durationMs: null,
        ambiguousCount: 0,
      });
    } else if (recs.length > 1) {
      // FR-03: Never pick an arbitrary duplicate record — explicitly mark AMBIGUOUS and preserve all records.
      entries.push({
        launchId: launch.launchId,
        launchName: launch.name,
        date,
        status: 'AMBIGUOUS',
        itemId: null,
        durationMs: null,
        retryCount: 0,
        ambiguousInRun: true,
        records: recs.map((x) => ({
          itemId: x.itemId,
          status: x.status,
          paramsLabel: x.paramsLabel,
          durationMs: x.durationMs,
          pathItemIds: x.pathItemIds,
        })),
      });
      strip.push({
        launchId: launch.launchId,
        date,
        status: 'AMBIGUOUS',
        itemId: null,
        retryCount: 0,
        durationMs: null,
        ambiguousCount: recs.length,
      });
    } else {
      const only = recs[0];
      const normStatus =
        only.status === 'PASSED' || only.status === 'FAILED' || only.status === 'SKIPPED' || only.status === 'INTERRUPTED'
          ? only.status
          : 'FAILED';
      entries.push({
        launchId: launch.launchId,
        launchName: launch.name,
        date,
        status: normStatus,
        itemId: only.itemId,
        durationMs: only.durationMs,
        retryCount: only.retryCount,
        ambiguousInRun: false,
        records: [
          {
            itemId: only.itemId,
            status: only.status,
            paramsLabel: only.paramsLabel,
            durationMs: only.durationMs,
            pathItemIds: only.pathItemIds,
          },
        ],
      });
      strip.push({
        launchId: launch.launchId,
        date,
        status: normStatus,
        itemId: only.itemId,
        retryCount: only.retryCount,
        durationMs: only.durationMs,
        ambiguousCount: 0,
      });
    }
  }

  return { entries, strip, hashCollisionFilteredCount, rawResourcesSeen };
}

/**
 * Exact cohort history builder from complete launch leaf sets (used when RP `/item/history` row-cap or
 * duplicate/hash-collision records risk truncating or slicing multi-record launches — TEST-01 / FR-03).
 */
export function buildExactCohortHistoryFromLeaves(params: {
  exactTestCaseId: string;
  cohortRunsAsc: Array<{ launch: ProjectLaunchSummary; leaves: LeafTestItem[] }>;
}): { entries: EvidenceHistoryEntry[]; strip: HistoryStripCell[] } {
  const { exactTestCaseId, cohortRunsAsc } = params;
  const entries: EvidenceHistoryEntry[] = [];
  const strip: HistoryStripCell[] = [];

  for (const { launch, leaves } of cohortRunsAsc) {
    const date = (launch.endTime ?? launch.startTime).slice(0, 10);
    const recs = leaves.filter((l) => l.testCaseId === exactTestCaseId);
    if (recs.length === 0) {
      entries.push({
        launchId: launch.launchId,
        launchName: launch.name,
        date,
        status: 'ABSENT',
        itemId: null,
        durationMs: null,
        retryCount: 0,
        ambiguousInRun: false,
        records: [],
      });
      strip.push({
        launchId: launch.launchId,
        date,
        status: 'ABSENT',
        itemId: null,
        retryCount: 0,
        durationMs: null,
        ambiguousCount: 0,
      });
    } else if (recs.length > 1) {
      entries.push({
        launchId: launch.launchId,
        launchName: launch.name,
        date,
        status: 'AMBIGUOUS',
        itemId: null,
        durationMs: null,
        retryCount: 0,
        ambiguousInRun: true,
        records: recs.map((x) => ({
          itemId: x.itemId,
          status: x.status,
          paramsLabel: x.paramsLabel,
          durationMs: x.finalDurationMs,
          pathItemIds: x.pathItemIds,
        })),
      });
      strip.push({
        launchId: launch.launchId,
        date,
        status: 'AMBIGUOUS',
        itemId: null,
        retryCount: 0,
        durationMs: null,
        ambiguousCount: recs.length,
      });
    } else {
      const only = recs[0];
      const normStatus =
        only.status === 'PASSED' || only.status === 'FAILED' || only.status === 'SKIPPED' || only.status === 'INTERRUPTED'
          ? only.status
          : 'FAILED';
      entries.push({
        launchId: launch.launchId,
        launchName: launch.name,
        date,
        status: normStatus,
        itemId: only.itemId,
        durationMs: only.finalDurationMs,
        retryCount: only.retries.length,
        ambiguousInRun: false,
        records: [
          {
            itemId: only.itemId,
            status: only.status,
            paramsLabel: only.paramsLabel,
            durationMs: only.finalDurationMs,
            pathItemIds: only.pathItemIds,
          },
        ],
      });
      strip.push({
        launchId: launch.launchId,
        date,
        status: normStatus,
        itemId: only.itemId,
        retryCount: only.retries.length,
        durationMs: only.finalDurationMs,
        ambiguousCount: 0,
      });
    }
  }

  return { entries, strip };
}

/**
 * Enriches anchor leaf items with lifecycle classification from pair reconciliation + post-filtered cohort history.
 */
export function enrichAnchorLeaves(params: {
  anchorLaunch: ProjectLaunchSummary;
  baselineLaunch: ProjectLaunchSummary | null;
  anchorLeaves: LeafTestItem[];
  reconcile: ReconcileResult | null;
  historyByTcId: Map<string, HistoryStripCell[]>;
  incompleteHistoryTcIds?: ReadonlySet<string>;
  hasEarlierCohortRuns?: boolean;
  clusterMsgByItemId?: Map<number, string>;
}): EnrichedLeafItem[] {
  const {
    anchorLaunch,
    baselineLaunch,
    anchorLeaves,
    reconcile,
    historyByTcId,
    incompleteHistoryTcIds,
    hasEarlierCohortRuns = false,
    clusterMsgByItemId,
  } = params;
  const anchorDate = (anchorLaunch.endTime ?? anchorLaunch.startTime).slice(0, 10);

  return anchorLeaves.map((leaf) => {
    const tcId = leaf.testCaseId;
    const isAmbig = leaf.isAmbiguousInLaunch || Boolean(tcId && reconcile?.ambiguousTcIds.has(tcId));
    const uniquePair = tcId && reconcile ? reconcile.uniqueMatchByTcId.get(tcId) ?? null : null;
    const historyFromCohort = tcId ? historyByTcId.get(tcId) ?? null : null;
    const isFailedHistoryIncomplete =
      leaf.status === 'FAILED' &&
      !isAmbig &&
      Boolean(tcId) &&
      hasEarlierCohortRuns &&
      !historyFromCohort &&
      Boolean(incompleteHistoryTcIds?.has(tcId!));

    let strip: HistoryStripCell[];
    if (historyFromCohort && historyFromCohort.length > 0) {
      strip = historyFromCohort.slice(-10);
    } else if (baselineLaunch && uniquePair) {
      strip = [
        {
          launchId: baselineLaunch.launchId,
          date: (baselineLaunch.endTime ?? baselineLaunch.startTime).slice(0, 10),
          status:
            uniquePair.base.status === 'PASSED' || uniquePair.base.status === 'FAILED' || uniquePair.base.status === 'SKIPPED'
              ? uniquePair.base.status
              : 'FAILED',
          itemId: uniquePair.base.itemId,
          retryCount: uniquePair.base.retries.length,
          durationMs: uniquePair.base.finalDurationMs,
          ambiguousCount: 0,
        },
        {
          launchId: anchorLaunch.launchId,
          date: anchorDate,
          status:
            leaf.status === 'PASSED' || leaf.status === 'FAILED' || leaf.status === 'SKIPPED' || leaf.status === 'INTERRUPTED'
              ? leaf.status
              : 'FAILED',
          itemId: leaf.itemId,
          retryCount: leaf.retries.length,
          durationMs: leaf.finalDurationMs,
          ambiguousCount: 0,
        },
      ];
    } else {
      strip = [
        {
          launchId: anchorLaunch.launchId,
          date: anchorDate,
          status: isAmbig
            ? 'AMBIGUOUS'
            : leaf.status === 'PASSED' || leaf.status === 'FAILED' || leaf.status === 'SKIPPED' || leaf.status === 'INTERRUPTED'
              ? leaf.status
              : 'FAILED',
          itemId: isAmbig ? null : leaf.itemId,
          retryCount: leaf.retries.length,
          durationMs: leaf.finalDurationMs,
          ambiguousCount: isAmbig ? leaf.launchCardinality : 0,
        },
      ];
    }

    const observedHistoryRuns = strip.filter((h) => h.status !== 'ABSENT' && h.status !== 'AMBIGUOUS').length;
    let lifecycle: FailureLifecycle = 'passing';
    let lifecycleReason = `Passed in #${anchorLaunch.launchId}`;
    let consecutiveFailures = 0;

    if (leaf.status === 'INTERRUPTED') {
      lifecycle = 'interrupted';
      lifecycleReason = `Interrupted during execution in #${anchorLaunch.launchId} (not an ordinary business failure).`;
    } else if (isAmbig) {
      lifecycle = 'ambiguous';
      lifecycleReason = `Ambiguous native testCaseId (${tcId}): ${leaf.launchCardinality} records in #${anchorLaunch.launchId}. Lifecycle and matched deltas withheld.`;
    } else if (!tcId) {
      if (leaf.status === 'FAILED') {
        lifecycle = 'unknown_history';
        lifecycleReason = `Missing native testCaseId in #${anchorLaunch.launchId}; cross-run lifecycle cannot be confirmed.`;
      } else if (leaf.status === 'SKIPPED') {
        lifecycle = 'skipped';
        lifecycleReason = `Skipped in #${anchorLaunch.launchId} (missing native testCaseId).`;
      } else {
        lifecycle = 'passing';
        lifecycleReason = `Passed in #${anchorLaunch.launchId} (missing native testCaseId).`;
      }
    } else if (!baselineLaunch || !reconcile) {
      if (leaf.status === 'FAILED') {
        lifecycle = 'unknown_history';
        lifecycleReason = `No comparable baseline available for #${anchorLaunch.launchId}; failure remains fully investigable.`;
      } else if (leaf.status === 'SKIPPED') {
        lifecycle = 'skipped';
        lifecycleReason = `Skipped in #${anchorLaunch.launchId} (no comparable baseline).`;
      } else {
        lifecycle = 'passing';
        lifecycleReason = `Passed in #${anchorLaunch.launchId}.`;
      }
    } else if (!uniquePair) {
      // Unique non-null testCaseId present in anchor but absent from baseline -> Candidate-only (PD-DI-18).
      if (leaf.status === 'FAILED') {
        lifecycle = 'candidate_only';
        lifecycleReason = isFailedHistoryIncomplete
          ? `Observed in #${anchorLaunch.launchId} (absent in baseline #${baselineLaunch.launchId}) — not a confirmed regression; earlier cohort history could not be established.`
          : `Observed only in #${anchorLaunch.launchId} (absent in baseline #${baselineLaunch.launchId}) — not a confirmed regression.`;
      } else if (leaf.status === 'SKIPPED') {
        lifecycle = 'skipped';
        lifecycleReason = `Skipped in #${anchorLaunch.launchId} (candidate-only vs #${baselineLaunch.launchId}).`;
      } else {
        lifecycle = 'candidate_only';
        lifecycleReason = `Passed in #${anchorLaunch.launchId} (absent in baseline #${baselineLaunch.launchId}).`;
      }
    } else {
      const bSt = uniquePair.base.status;
      if (leaf.status === 'FAILED' && bSt === 'PASSED') {
        // Check earlier comparable cohort observations strictly before baseline for Reintroduced (PD-DI-20).
        const baseIdx = strip.findIndex((h) => h.launchId === baselineLaunch.launchId);
        const earlierFailed =
          baseIdx > 0
            ? strip.slice(0, baseIdx).some((h) => h.status === 'FAILED')
            : strip.some((h) => h.launchId !== anchorLaunch.launchId && h.launchId !== baselineLaunch.launchId && h.status === 'FAILED');
        if (earlierFailed) {
          lifecycle = 'reintroduced';
          lifecycleReason = `Passed in baseline #${baselineLaunch.launchId}, failed in #${anchorLaunch.launchId}, with earlier failure observed in comparable history (${observedHistoryRuns} runs).`;
        } else if (isFailedHistoryIncomplete) {
          lifecycle = 'passed_to_failed';
          lifecycleReason = `Passed in baseline #${baselineLaunch.launchId} → Failed in #${anchorLaunch.launchId}; earlier cohort history could not be established (reintroduced status unverified).`;
        } else {
          lifecycle = 'passed_to_failed';
          lifecycleReason = `Passed in baseline #${baselineLaunch.launchId} → Failed in #${anchorLaunch.launchId} (observed across ${observedHistoryRuns} comparable runs).`;
        }
        consecutiveFailures = 1;
      } else if (leaf.status === 'FAILED' && bSt === 'FAILED') {
        lifecycle = 'persistent';
        for (let i = strip.length - 1; i >= 0; i -= 1) {
          if (strip[i].status === 'FAILED') consecutiveFailures += 1;
          else if (strip[i].status !== 'ABSENT') break;
        }
        consecutiveFailures = Math.max(2, consecutiveFailures);
        lifecycleReason = isFailedHistoryIncomplete
          ? `Failed in both #${baselineLaunch.launchId} and #${anchorLaunch.launchId} (at least ${consecutiveFailures} consecutive observed failures; earlier cohort history could not be established).`
          : `Failed in both #${baselineLaunch.launchId} and #${anchorLaunch.launchId} (${consecutiveFailures} consecutive observed failures in ${observedHistoryRuns} comparable runs).`;
      } else if (leaf.status === 'FAILED') {
        lifecycle = 'passed_to_failed';
        lifecycleReason = `${bSt} in baseline #${baselineLaunch.launchId} → Failed in #${anchorLaunch.launchId}.`;
        consecutiveFailures = 1;
      } else if (leaf.status === 'PASSED' && bSt === 'FAILED') {
        lifecycle = 'recovered';
        lifecycleReason = `Recovered: Failed in baseline #${baselineLaunch.launchId} → Passed in #${anchorLaunch.launchId}.`;
      } else if (leaf.status === 'SKIPPED') {
        lifecycle = 'skipped';
        lifecycleReason = `Skipped in #${anchorLaunch.launchId} (baseline #${baselineLaunch.launchId}: ${bSt}).`;
      } else {
        lifecycle = 'passing';
        lifecycleReason = `Passed in #${anchorLaunch.launchId} (baseline #${baselineLaunch.launchId}: ${bSt}).`;
      }
    }

    const durDeltaMs =
      !isAmbig && uniquePair && uniquePair.base.finalDurationMs !== null && leaf.finalDurationMs !== null
        ? leaf.finalDurationMs - uniquePair.base.finalDurationMs
        : null;

    const errorExcerpt =
      clusterMsgByItemId?.get(leaf.itemId) ??
      (leaf.defect?.comment ? leaf.defect.comment : null);

    return {
      ...leaf,
      lifecycle,
      lifecycleReason,
      ...(isFailedHistoryIncomplete ? { historyIncomplete: true } : {}),
      consecutiveFailures,
      observedHistoryRuns,
      baselineItemId: !isAmbig && uniquePair ? uniquePair.base.itemId : null,
      baselineStatus: !isAmbig && uniquePair ? uniquePair.base.status : null,
      baselineDurationMs: !isAmbig && uniquePair ? uniquePair.base.finalDurationMs : null,
      durDeltaMs,
      durDeltaWithheld: isAmbig || !uniquePair,
      errorExcerpt,
      history: strip,
    };
  });
}

/**
 * Groups enriched items by a dynamically discovered dimension with honest multi-value overlap & Unattributed disclosure (PD-DI-23..25).
 */
export function computeDimensionGroups(params: {
  dimension: string;
  anchorItems: EnrichedLeafItem[];
  baselineLeaves: LeafTestItem[] | null;
  allowOfficialDelta: boolean;
}): DimensionGroupCollection {
  const { dimension, anchorItems, baselineLeaves, allowOfficialDelta } = params;
  const bucketMap = new Map<string, EnrichedLeafItem[]>();
  let distinctAttributed = 0;
  let distinctUnattributed = 0;
  let overlappingItems = 0;
  let bucketSum = 0;

  for (const item of anchorItems) {
    const vals = valuesForDimension(item, dimension);
    if (vals.length === 1 && vals[0] === UNATTRIBUTED_KEY) {
      distinctUnattributed += 1;
    } else {
      distinctAttributed += 1;
      if (vals.length > 1) overlappingItems += 1;
    }
    for (const v of vals) {
      const list = bucketMap.get(v) ?? [];
      list.push(item);
      bucketMap.set(v, list);
      if (v !== UNATTRIBUTED_KEY) bucketSum += 1;
    }
  }

  const baseRateByGroup = new Map<string, number | null>();
  if (baselineLeaves && allowOfficialDelta) {
    const baseGroups = new Map<string, { passed: number; total: number }>();
    for (const b of baselineLeaves) {
      for (const v of valuesForDimension(b, dimension)) {
        const cur = baseGroups.get(v) ?? { passed: 0, total: 0 };
        cur.total += 1;
        if (b.status === 'PASSED') cur.passed += 1;
        baseGroups.set(v, cur);
      }
    }
    for (const [k, st] of baseGroups.entries()) {
      baseRateByGroup.set(k, st.total > 0 ? st.passed / st.total : null);
    }
  }

  const rows: DimensionGroupRow[] = [];
  for (const [key, list] of bucketMap.entries()) {
    let passed = 0;
    let failed = 0;
    let skipped = 0;
    let interrupted = 0;
    let regressed = 0;
    let reintroduced = 0;
    let persistent = 0;
    let candidateOnly = 0;
    let recovered = 0;
    let unknownHistory = 0;
    let ambiguous = 0;
    let retryRecovered = 0;
    let retryExhausted = 0;
    const failedDefects: Record<string, number> = {};

    for (const it of list) {
      if (it.status === 'PASSED') passed += 1;
      else if (it.status === 'FAILED') {
        failed += 1;
        const code = it.defect?.shortName ?? 'NONE';
        failedDefects[code] = (failedDefects[code] ?? 0) + 1;
      } else if (it.status === 'SKIPPED') skipped += 1;
      else if (it.status === 'INTERRUPTED') interrupted += 1;

      if (it.lifecycle === 'passed_to_failed') regressed += 1;
      else if (it.lifecycle === 'reintroduced') reintroduced += 1;
      else if (it.lifecycle === 'persistent') persistent += 1;
      else if (it.lifecycle === 'candidate_only' && it.status === 'FAILED') candidateOnly += 1;
      else if (it.lifecycle === 'recovered') recovered += 1;
      else if (it.lifecycle === 'unknown_history' && it.status === 'FAILED') unknownHistory += 1;
      else if (it.lifecycle === 'ambiguous' && it.status === 'FAILED') ambiguous += 1;

      if (it.retryRecovered) retryRecovered += 1;
      if (it.retryExhausted) retryExhausted += 1;
    }

    const total = list.length;
    const pr = total > 0 ? passed / total : null;
    const basePr = baseRateByGroup.get(key) ?? null;
    const deltaPp = allowOfficialDelta && pr !== null && basePr !== null ? round3((pr - basePr) * 100) : null;

    rows.push({
      key,
      label: key === UNATTRIBUTED_KEY ? 'Unattributed' : key,
      isUnattributed: key === UNATTRIBUTED_KEY,
      total,
      passed,
      failed,
      skipped,
      interrupted,
      passRate: pr,
      deltaPp,
      regressed,
      reintroduced,
      persistent,
      candidateOnly,
      recovered,
      unknownHistory,
      ambiguous,
      retryRecovered,
      retryExhausted,
      failedDefects,
    });
  }

  rows.sort(
    (a, b) =>
      Number(a.isUnattributed) - Number(b.isUnattributed) ||
      (a.deltaPp ?? 0) - (b.deltaPp ?? 0) ||
      b.regressed + b.reintroduced - (a.regressed + a.reintroduced) ||
      b.failed - a.failed ||
      a.label.localeCompare(b.label),
  );

  return {
    dimension,
    rows,
    distinctAttributed,
    distinctUnattributed,
    overlappingItems,
    bucketSum,
    totalDistinct: anchorItems.length,
  };
}

function failShareLevel(failShare: number): 0 | 1 | 2 | 3 | 4 {
  if (failShare <= 0) return 0;
  if (failShare <= 0.05) return 1;
  if (failShare <= 0.12) return 2;
  if (failShare <= 0.2) return 3;
  return 4;
}

export function buildHistoryMatrix(params: {
  project: string;
  now: Date;
  groupBy: string;
  requestedLaunchIds: number[];
  runs: Array<{ launch: ProjectLaunchSummary; leaves: LeafTestItem[]; paginationComplete: boolean }>;
  partialCohort: boolean;
  warnings: string[];
}): HistoryMatrixDto {
  const { project, now, groupBy, requestedLaunchIds, runs, partialCohort, warnings } = params;
  const sortedRuns = [...runs].sort((a, b) => byLaunchTimeAsc(a.launch, b.launch));

  const columns: HistoryMatrixColumn[] = sortedRuns.map(({ launch, leaves, paginationComplete }) => {
    const isInc = INCOMPLETE_STATUSES.has(launch.status);
    const total = leaves.length;
    const failed = leaves.filter((l) => l.status === 'FAILED').length;
    const passed = leaves.filter((l) => l.status === 'PASSED').length;
    return {
      kind: isInc ? 'incomplete' : 'run',
      launchId: launch.launchId,
      date: (launch.endTime ?? launch.startTime).slice(0, 10),
      name: launch.name,
      status: launch.status,
      total,
      failed,
      passRate: !isInc && total > 0 ? passed / total : null,
      paginationComplete,
    };
  });

  const groupKeys = new Set<string>();
  const runGroupCounts = new Map<
    number,
    Map<string, { total: number; passed: number; failed: number; skipped: number; interrupted: number }>
  >();

  for (const { launch, leaves } of sortedRuns) {
    const gMap = new Map<string, { total: number; passed: number; failed: number; skipped: number; interrupted: number }>();
    for (const leaf of leaves) {
      for (const v of valuesForDimension(leaf, groupBy)) {
        groupKeys.add(v);
        const cur = gMap.get(v) ?? { total: 0, passed: 0, failed: 0, skipped: 0, interrupted: 0 };
        cur.total += 1;
        if (leaf.status === 'PASSED') cur.passed += 1;
        else if (leaf.status === 'FAILED') cur.failed += 1;
        else if (leaf.status === 'SKIPPED') cur.skipped += 1;
        else if (leaf.status === 'INTERRUPTED') cur.interrupted += 1;
        gMap.set(v, cur);
      }
    }
    runGroupCounts.set(launch.launchId, gMap);
  }

  const orderedKeys = [...groupKeys].sort((a, b) => {
    if (a === UNATTRIBUTED_KEY) return 1;
    if (b === UNATTRIBUTED_KEY) return -1;
    return a.localeCompare(b);
  });

  const rows: HistoryMatrixRow[] = orderedKeys.map((key) => {
    const cells: HistoryMatrixCell[] = sortedRuns.map(({ launch }) => {
      const isInc = INCOMPLETE_STATUSES.has(launch.status);
      const st = runGroupCounts.get(launch.launchId)?.get(key);
      if (!st || st.total === 0) {
        return {
          launchId: launch.launchId,
          kind: isInc ? 'incomplete' : 'na',
          total: 0,
          passed: 0,
          failed: 0,
          skipped: 0,
          interrupted: 0,
          passRate: null,
          failShare: null,
          level: 0,
        };
      }
      if (isInc) {
        return {
          launchId: launch.launchId,
          kind: 'incomplete',
          ...st,
          passRate: null,
          failShare: null,
          level: 0,
        };
      }
      const pr = st.passed / st.total;
      const fs = st.failed / st.total;
      return {
        launchId: launch.launchId,
        kind: 'run',
        ...st,
        passRate: pr,
        failShare: fs,
        level: failShareLevel(fs),
      };
    });
    return {
      key,
      label: key === UNATTRIBUTED_KEY ? 'Unattributed' : key,
      isUnattributed: key === UNATTRIBUTED_KEY,
      cells,
    };
  });

  const partialLaunchIds = sortedRuns.filter((r) => !r.paginationComplete).map((r) => r.launch.launchId);

  return {
    collectedAt: now.toISOString(),
    project,
    groupBy,
    requestedLaunchIds,
    loadedLaunchIds: sortedRuns.map((r) => r.launch.launchId),
    partialCohort: partialCohort || sortedRuns.length < requestedLaunchIds.length,
    partialLaunchIds,
    columns,
    rows,
    warnings,
  };
}

/**
 * Computes L3 Stability & Timing analytics (FR-01, FR-02, FR-03, PD-DI-20, PD-DI-22, PD-DI-26..28).
 * Only qualified complete launches participate in cross-run variability & duration baselines.
 */
export function buildStabilityAnalytics(params: {
  project: string;
  now: Date;
  anchorLaunchId: number;
  requestedLaunchIds: number[];
  runs: Array<{ launch: ProjectLaunchSummary; leaves: LeafTestItem[]; paginationComplete: boolean }>;
  partialCohort: boolean;
  warnings: string[];
}): StabilityDto {
  const { project, now, anchorLaunchId, requestedLaunchIds, runs, partialCohort, warnings } = params;

  // Exclude incomplete/non-qualified runs and incomplete-pagination launches from formal variability/timing baselines.
  const qualifiedRuns = runs
    .filter((r) => r.launch.qualified && !INCOMPLETE_STATUSES.has(r.launch.status) && r.paginationComplete)
    .sort((a, b) => byLaunchTimeAsc(a.launch, b.launch));

  const partialLaunchIds = runs.filter((r) => !r.paginationComplete).map((r) => r.launch.launchId);

  const launchDurations: LaunchDurationPoint[] = qualifiedRuns.map(({ launch, leaves }) => {
    const sumFinal = leaves.reduce((s, l) => s + (l.finalDurationMs ?? 0), 0);
    const sumCum = leaves.reduce((s, l) => s + (l.cumulativeDurationMs ?? l.finalDurationMs ?? 0), 0);
    const retryOverhead = leaves.reduce((s, l) => s + l.retryOverheadMs, 0);
    return {
      launchId: launch.launchId,
      name: launch.name,
      date: (launch.endTime ?? launch.startTime).slice(0, 10),
      wallClockDurationMs: launch.wallClockDurationMs ?? 0,
      sumFinalAttemptMs: sumFinal,
      sumCumulativeAttemptMs: sumCum,
      retryOverheadMs: retryOverhead,
      totalCases: leaves.length,
      failedCases: leaves.filter((l) => l.status === 'FAILED').length,
    };
  });

  const medianLaunchWallClockMs = median(launchDurations.map((d) => d.wallClockDurationMs).filter((n) => n > 0));

  const anchorRun =
    qualifiedRuns.find((r) => r.launch.launchId === anchorLaunchId) ??
    qualifiedRuns[qualifiedRuns.length - 1] ??
    null;

  const { dimensions } = computeAttributeDimensions(anchorRun?.leaves ?? []);

  // Group per-launch leaves by exact `testCaseId` (computing full-launch cardinality before any filtering!).
  const perRunByTcId = new Map<number, Map<string, LeafTestItem[]>>();
  const allTcIds = new Set<string>();
  let missingIdExcludedCount = 0;
  const ambiguousTcSet = new Set<string>();

  for (const { launch, leaves } of qualifiedRuns) {
    const map = new Map<string, LeafTestItem[]>();
    for (const l of leaves) {
      if (!l.testCaseId) {
        if (launch.launchId === anchorRun?.launch.launchId) missingIdExcludedCount += 1;
        continue;
      }
      allTcIds.add(l.testCaseId);
      const arr = map.get(l.testCaseId) ?? [];
      arr.push(l);
      map.set(l.testCaseId, arr);
    }
    for (const [tc, arr] of map.entries()) {
      if (arr.length > 1) ambiguousTcSet.add(tc);
    }
    perRunByTcId.set(launch.launchId, map);
  }

  const cases: StabilityCaseRow[] = [];
  for (const tcId of allTcIds) {
    let rep: LeafTestItem | null = null;
    let anchorItem: LeafTestItem | null = null;
    let observations = 0;
    let ambiguousRuns = 0;
    let flips = 0;
    let lastPfStatus: 'PASSED' | 'FAILED' | null = null;
    let cohortRetryRecoveredRuns = 0;
    let cohortRetryExhaustedRuns = 0;
    let cohortTotalRetryOverheadMs = 0;
    const priorDurationsMs: number[] = [];
    const history: HistoryStripCell[] = [];

    for (const { launch } of qualifiedRuns) {
      const date = (launch.endTime ?? launch.startTime).slice(0, 10);
      const recs = perRunByTcId.get(launch.launchId)?.get(tcId) ?? [];

      if (recs.length === 0) {
        history.push({
          launchId: launch.launchId,
          date,
          status: 'ABSENT',
          itemId: null,
          retryCount: 0,
          durationMs: null,
          ambiguousCount: 0,
        });
        continue;
      }

      if (recs.length > 1) {
        // FR-03: Honest AMBIGUOUS cell — never choose an arbitrary duplicate record.
        ambiguousRuns += 1;
        if (!rep) rep = recs[0];
        history.push({
          launchId: launch.launchId,
          date,
          status: 'AMBIGUOUS',
          itemId: null,
          retryCount: 0,
          durationMs: null,
          ambiguousCount: recs.length,
        });
        continue;
      }

      const item = recs[0];
      rep = item;
      if (launch.launchId === anchorRun?.launch.launchId) {
        anchorItem = item;
      }
      observations += 1;
      if (item.retryRecovered) cohortRetryRecoveredRuns += 1;
      if (item.retryExhausted) cohortRetryExhaustedRuns += 1;
      cohortTotalRetryOverheadMs += item.retryOverheadMs;

      if (item.status === 'PASSED' || item.status === 'FAILED') {
        if (lastPfStatus !== null && lastPfStatus !== item.status) {
          flips += 1;
        }
        lastPfStatus = item.status;
        if (launch.launchId !== anchorRun?.launch.launchId && item.finalDurationMs !== null) {
          priorDurationsMs.push(item.finalDurationMs);
        }
      }

      history.push({
        launchId: launch.launchId,
        date,
        status:
          item.status === 'PASSED' || item.status === 'FAILED' || item.status === 'SKIPPED' || item.status === 'INTERRUPTED'
            ? item.status
            : 'FAILED',
        itemId: item.itemId,
        retryCount: item.retries.length,
        durationMs: item.finalDurationMs,
        ambiguousCount: 0,
      });
    }

    if (!rep) continue;

    const isFlakyCandidate = observations >= MIN_VARIABILITY_OBSERVATIONS && flips >= 2;
    const insufficientHistory = observations < MIN_VARIABILITY_OBSERVATIONS;

    const medianFinalDurationMs =
      priorDurationsMs.length >= MIN_DURATION_BASELINE_SAMPLES ? median(priorDurationsMs) : null;
    const anchorFinal = anchorItem?.finalDurationMs ?? null;
    const durationDeltaMs =
      anchorFinal !== null && medianFinalDurationMs !== null ? anchorFinal - medianFinalDurationMs : null;
    const durationRatio =
      durationDeltaMs !== null && medianFinalDurationMs !== null && medianFinalDurationMs > 0
        ? round3(durationDeltaMs / medianFinalDurationMs)
        : null;
    const isDurationRegressed =
      priorDurationsMs.length >= MIN_DURATION_BASELINE_SAMPLES &&
      durationDeltaMs !== null &&
      durationRatio !== null &&
      durationDeltaMs >= 1500 &&
      durationRatio >= 0.45;

    cases.push({
      testCaseId: tcId,
      displayName: (anchorItem ?? rep).displayName,
      name: (anchorItem ?? rep).name,
      suitePath: (anchorItem ?? rep).suitePath,
      attributes: (anchorItem ?? rep).attributes,
      observations,
      ambiguousRuns,
      flips,
      isFlakyCandidate,
      insufficientHistory,
      anchorItemId: anchorItem?.itemId ?? null,
      anchorPathItemIds: anchorItem?.pathItemIds ?? [],
      anchorStatus: anchorItem?.status ?? null,
      anchorFinalDurationMs: anchorFinal,
      anchorCumulativeDurationMs: anchorItem?.cumulativeDurationMs ?? null,
      anchorRetryOverheadMs: anchorItem?.retryOverheadMs ?? 0,
      anchorAttemptCount: anchorItem?.attemptCount ?? 1,
      anchorRetryRecovered: anchorItem?.retryRecovered ?? false,
      anchorRetryExhausted: anchorItem?.retryExhausted ?? false,
      anchorFirstAttemptStatus: anchorItem?.firstAttemptStatus ?? null,
      cohortRetryRecoveredRuns,
      cohortRetryExhaustedRuns,
      cohortTotalRetryOverheadMs,
      medianFinalDurationMs,
      durationSamples: priorDurationsMs.length,
      durationDeltaMs,
      durationRatio,
      isDurationRegressed,
      history,
    });
  }

  return {
    collectedAt: now.toISOString(),
    project,
    anchorLaunchId: anchorRun?.launch.launchId ?? anchorLaunchId,
    requestedLaunchIds,
    loadedLaunchIds: runs.map((r) => r.launch.launchId),
    qualifiedRunsAnalyzed: qualifiedRuns.length,
    minObservationsRequired: MIN_VARIABILITY_OBSERVATIONS,
    partialCohort: partialCohort || runs.length < requestedLaunchIds.length,
    partialLaunchIds,
    dimensions,
    launchDurations,
    medianLaunchWallClockMs,
    anchorRetrySummary: anchorRun ? computeRetrySummary(anchorRun.leaves) : null,
    cases,
    missingIdExcludedCount,
    ambiguousExcludedCount: ambiguousTcSet.size,
    warnings,
  };
}
