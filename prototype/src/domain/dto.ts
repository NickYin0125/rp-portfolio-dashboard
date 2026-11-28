/**
 * Versioned wire contract (`portfolio.v1`) between the Portfolio BFF and React UI.
 *
 * - All instants are serialized as ISO 8601 UTC strings and hydrated back into `Date` objects.
 * - `businessDate` remains a zone-less calendar string (`YYYY-MM-DD | null`).
 * - Nested `MsgValue` objects of kind `time`, `when`, and `msg` are serialized/hydrated recursively.
 * - Zero, null, and missing distinctions are preserved; malformed payloads fail validation cleanly.
 */
import type { Msg, MsgValue } from './messages';
import type {
  Counts,
  DefectCounts,
  Execution,
  FreshnessState,
  HealthState,
  LaunchStatus,
  PortfolioSnapshot,
  Reason,
  ReasonSeverity,
  RunningInfo,
  StreamConfig,
  StreamSnapshot,
  Unavailability,
  Viewer,
} from './types';

export const PORTFOLIO_DTO_VERSION = 'portfolio.v1' as const;

export type MsgValueDto =
  | string
  | number
  | { kind: 'dur'; minutes: number }
  | { kind: 'pct'; rate: number | null; digits?: number }
  | { kind: 'pp'; value: number; digits?: number; signed?: boolean }
  | { kind: 'time'; iso: string }
  | { kind: 'when'; iso: string | null }
  | { kind: 'bdate'; iso: string | null }
  | { kind: 'msg'; msg: MsgDto };

export interface MsgDto {
  id: string;
  values?: Record<string, MsgValueDto>;
}

export interface ReasonDto {
  severity: ReasonSeverity;
  msg: MsgDto;
}

export interface ExecutionDto {
  launchId: number;
  launchIds: number[];
  name: string;
  status: LaunchStatus;
  counts: Counts;
  passRate: number | null;
  startedAt: string;
  finishedAt: string | null;
  businessDate: string | null;
  cycleId: string | null;
  scope: string | null;
  runType: string | null;
  hasRetries: boolean;
  rerun: boolean;
  defects: DefectCounts;
  excludedReason?: MsgDto;
}

export interface RunningInfoDto {
  launchId: number;
  startedAt: string;
  executed: number;
  failed: number;
  expected: number | null;
}

export interface UnavailabilityDto {
  httpStatus: number;
  since: string;
  lastAttemptAt: string;
  lastGoodAt: string | null;
}

export interface StreamSnapshotDto {
  key: string;
  config: StreamConfig;
  collectedAt: string;
  availability: 'ok' | 'unavailable';
  unavailable: UnavailabilityDto | null;
  latest: ExecutionDto | null;
  running: RunningInfoDto | null;
  previous: ExecutionDto | null;
  changePp: number | null;
  changeConfidence: 'normal' | 'low' | null;
  freshness: {
    state: FreshnessState;
    ageMinutes: number | null;
    expectedWithinMinutes: number;
    graceMinutes: number;
  };
  health: { state: HealthState; reasons: ReasonDto[] };
  lastKnownHealth: HealthState | null;
  history: ExecutionDto[];
  excluded: ExecutionDto[];
  provenance: StreamSnapshot['provenance'];
}

export interface PortfolioSnapshotDto {
  version: typeof PORTFOLIO_DTO_VERSION;
  collectedAt: string;
  viewer: Viewer;
  rpBaseUrl: string;
  rpVersion: string;
  dataSource: 'demo' | 'live';
  scaleTestProjects?: number;
  streams: StreamSnapshotDto[];
}

export class SnapshotValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotValidationError';
  }
}

// ------------------------------------------------------------------ serialize (BFF -> JSON)

function serializeMsgValue(v: MsgValue): MsgValueDto {
  if (typeof v === 'string' || typeof v === 'number') return v;
  switch (v.kind) {
    case 'time':
      return { kind: 'time', iso: v.date.toISOString() };
    case 'when':
      return { kind: 'when', iso: v.date ? v.date.toISOString() : null };
    case 'msg':
      return { kind: 'msg', msg: serializeMsg(v.msg) };
    default:
      return v;
  }
}

export function serializeMsg(m: Msg): MsgDto {
  if (!m.values) return { id: m.id };
  const values: Record<string, MsgValueDto> = {};
  for (const [k, v] of Object.entries(m.values)) values[k] = serializeMsgValue(v);
  return { id: m.id, values };
}

function serializeExecution(e: Execution): ExecutionDto {
  const { excludedReason, ...rest } = e;
  return {
    ...rest,
    startedAt: e.startedAt.toISOString(),
    finishedAt: e.finishedAt ? e.finishedAt.toISOString() : null,
    ...(excludedReason ? { excludedReason: serializeMsg(excludedReason) } : {}),
  };
}

function serializeRunning(r: RunningInfo | null): RunningInfoDto | null {
  return r ? { ...r, startedAt: r.startedAt.toISOString() } : null;
}

function serializeUnavailability(u: Unavailability | null): UnavailabilityDto | null {
  return u
    ? {
        httpStatus: u.httpStatus,
        since: u.since.toISOString(),
        lastAttemptAt: u.lastAttemptAt.toISOString(),
        lastGoodAt: u.lastGoodAt ? u.lastGoodAt.toISOString() : null,
      }
    : null;
}

export function serializeStream(s: StreamSnapshot): StreamSnapshotDto {
  return {
    ...s,
    collectedAt: s.collectedAt.toISOString(),
    unavailable: serializeUnavailability(s.unavailable),
    latest: s.latest ? serializeExecution(s.latest) : null,
    running: serializeRunning(s.running),
    previous: s.previous ? serializeExecution(s.previous) : null,
    health: {
      state: s.health.state,
      reasons: s.health.reasons.map((r) => ({ severity: r.severity, msg: serializeMsg(r.msg) })),
    },
    history: s.history.map(serializeExecution),
    excluded: s.excluded.map(serializeExecution),
  };
}

export function serializeSnapshot(snapshot: PortfolioSnapshot): PortfolioSnapshotDto {
  return {
    version: PORTFOLIO_DTO_VERSION,
    collectedAt: snapshot.collectedAt.toISOString(),
    viewer: snapshot.viewer,
    rpBaseUrl: snapshot.rpBaseUrl,
    rpVersion: snapshot.rpVersion,
    dataSource: snapshot.dataSource,
    ...(snapshot.scaleTestProjects !== undefined ? { scaleTestProjects: snapshot.scaleTestProjects } : {}),
    streams: snapshot.streams.map(serializeStream),
  };
}

// ------------------------------------------------------------------ hydrate (JSON -> domain)

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function expectString(v: unknown, path: string): string {
  if (typeof v !== 'string') throw new SnapshotValidationError(`Expected string at ${path}`);
  return v;
}

function expectNullableString(v: unknown, path: string): string | null {
  if (v === null) return null;
  return expectString(v, path);
}

function expectNumber(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new SnapshotValidationError(`Expected finite number at ${path}`);
  return v;
}

function expectNullableNumber(v: unknown, path: string): number | null {
  if (v === null) return null;
  return expectNumber(v, path);
}

function expectBoolean(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') throw new SnapshotValidationError(`Expected boolean at ${path}`);
  return v;
}

function expectDate(v: unknown, path: string): Date {
  const iso = expectString(v, path);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new SnapshotValidationError(`Invalid ISO timestamp at ${path}`);
  return d;
}

function expectNullableDate(v: unknown, path: string): Date | null {
  if (v === null) return null;
  return expectDate(v, path);
}

function hydrateMsgValue(v: unknown, path: string): MsgValue {
  if (typeof v === 'string' || typeof v === 'number') return v;
  if (!isRecord(v) || typeof v.kind !== 'string') throw new SnapshotValidationError(`Invalid MsgValue at ${path}`);
  switch (v.kind) {
    case 'dur':
      return { kind: 'dur', minutes: expectNumber(v.minutes, `${path}.minutes`) };
    case 'pct':
      return {
        kind: 'pct',
        rate: expectNullableNumber(v.rate, `${path}.rate`),
        ...(v.digits !== undefined ? { digits: expectNumber(v.digits, `${path}.digits`) } : {}),
      };
    case 'pp':
      return {
        kind: 'pp',
        value: expectNumber(v.value, `${path}.value`),
        ...(v.digits !== undefined ? { digits: expectNumber(v.digits, `${path}.digits`) } : {}),
        ...(v.signed !== undefined ? { signed: expectBoolean(v.signed, `${path}.signed`) } : {}),
      };
    case 'time':
      return { kind: 'time', date: expectDate(v.iso, `${path}.iso`) };
    case 'when':
      return { kind: 'when', date: expectNullableDate(v.iso, `${path}.iso`) };
    case 'bdate':
      return { kind: 'bdate', iso: expectNullableString(v.iso, `${path}.iso`) };
    case 'msg':
      return { kind: 'msg', msg: hydrateMsg(v.msg, `${path}.msg`) };
    default:
      throw new SnapshotValidationError(`Unknown MsgValue kind "${v.kind}" at ${path}`);
  }
}

export function hydrateMsg(raw: unknown, path = 'msg'): Msg {
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected Msg object at ${path}`);
  const id = expectString(raw.id, `${path}.id`);
  if (raw.values === undefined) return { id };
  if (!isRecord(raw.values)) throw new SnapshotValidationError(`Expected Msg values object at ${path}.values`);
  const values: Record<string, MsgValue> = {};
  for (const [k, v] of Object.entries(raw.values)) values[k] = hydrateMsgValue(v, `${path}.values.${k}`);
  return { id, values };
}

function hydrateCounts(raw: unknown, path: string): Counts {
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected Counts at ${path}`);
  return {
    passed: expectNumber(raw.passed, `${path}.passed`),
    failed: expectNumber(raw.failed, `${path}.failed`),
    skipped: expectNumber(raw.skipped, `${path}.skipped`),
    other: expectNumber(raw.other, `${path}.other`),
    total: expectNumber(raw.total, `${path}.total`),
  };
}

function hydrateDefects(raw: unknown, path: string): DefectCounts {
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected DefectCounts at ${path}`);
  return {
    to_investigate: expectNumber(raw.to_investigate, `${path}.to_investigate`),
    product_bug: expectNumber(raw.product_bug, `${path}.product_bug`),
    automation_bug: expectNumber(raw.automation_bug, `${path}.automation_bug`),
    system_issue: expectNumber(raw.system_issue, `${path}.system_issue`),
    no_defect: expectNumber(raw.no_defect, `${path}.no_defect`),
  };
}

const VALID_STATUSES = new Set<LaunchStatus>(['PASSED', 'FAILED', 'INTERRUPTED', 'STOPPED', 'CANCELLED', 'IN_PROGRESS']);
const VALID_HEALTH = new Set<HealthState>(['Critical', 'Attention', 'Stale', 'Unknown', 'Healthy']);
const VALID_FRESHNESS = new Set<FreshnessState>(['fresh', 'due', 'stale', 'missing']);

function hydrateExecution(raw: unknown, path: string): Execution {
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected Execution at ${path}`);
  const status = expectString(raw.status, `${path}.status`) as LaunchStatus;
  if (!VALID_STATUSES.has(status)) throw new SnapshotValidationError(`Invalid LaunchStatus at ${path}.status`);
  if (!Array.isArray(raw.launchIds) || !raw.launchIds.every((n) => typeof n === 'number')) {
    throw new SnapshotValidationError(`Expected number[] at ${path}.launchIds`);
  }
  return {
    launchId: expectNumber(raw.launchId, `${path}.launchId`),
    launchIds: raw.launchIds,
    name: expectString(raw.name, `${path}.name`),
    status,
    counts: hydrateCounts(raw.counts, `${path}.counts`),
    passRate: expectNullableNumber(raw.passRate, `${path}.passRate`),
    startedAt: expectDate(raw.startedAt, `${path}.startedAt`),
    finishedAt: expectNullableDate(raw.finishedAt, `${path}.finishedAt`),
    businessDate: expectNullableString(raw.businessDate, `${path}.businessDate`),
    cycleId: expectNullableString(raw.cycleId, `${path}.cycleId`),
    scope: expectNullableString(raw.scope, `${path}.scope`),
    runType: expectNullableString(raw.runType, `${path}.runType`),
    hasRetries: expectBoolean(raw.hasRetries, `${path}.hasRetries`),
    rerun: expectBoolean(raw.rerun, `${path}.rerun`),
    defects: hydrateDefects(raw.defects, `${path}.defects`),
    ...(raw.excludedReason !== undefined ? { excludedReason: hydrateMsg(raw.excludedReason, `${path}.excludedReason`) } : {}),
  };
}

function hydrateRunning(raw: unknown, path: string): RunningInfo | null {
  if (raw === null) return null;
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected RunningInfo at ${path}`);
  return {
    launchId: expectNumber(raw.launchId, `${path}.launchId`),
    startedAt: expectDate(raw.startedAt, `${path}.startedAt`),
    executed: expectNumber(raw.executed, `${path}.executed`),
    failed: expectNumber(raw.failed, `${path}.failed`),
    expected: expectNullableNumber(raw.expected, `${path}.expected`),
  };
}

function hydrateUnavailability(raw: unknown, path: string): Unavailability | null {
  if (raw === null) return null;
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected Unavailability at ${path}`);
  return {
    httpStatus: expectNumber(raw.httpStatus, `${path}.httpStatus`),
    since: expectDate(raw.since, `${path}.since`),
    lastAttemptAt: expectDate(raw.lastAttemptAt, `${path}.lastAttemptAt`),
    lastGoodAt: expectNullableDate(raw.lastGoodAt, `${path}.lastGoodAt`),
  };
}

function hydrateReason(raw: unknown, path: string): Reason {
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected Reason at ${path}`);
  return {
    severity: expectString(raw.severity, `${path}.severity`) as ReasonSeverity,
    msg: hydrateMsg(raw.msg, `${path}.msg`),
  };
}

function hydrateStream(raw: unknown, path: string): StreamSnapshot {
  if (!isRecord(raw)) throw new SnapshotValidationError(`Expected StreamSnapshot at ${path}`);
  if (!isRecord(raw.config)) throw new SnapshotValidationError(`Expected StreamConfig at ${path}.config`);
  if (!isRecord(raw.freshness)) throw new SnapshotValidationError(`Expected freshness at ${path}.freshness`);
  if (!isRecord(raw.health) || !Array.isArray(raw.health.reasons)) {
    throw new SnapshotValidationError(`Expected health at ${path}.health`);
  }
  if (!isRecord(raw.provenance)) throw new SnapshotValidationError(`Expected provenance at ${path}.provenance`);
  if (!Array.isArray(raw.history)) throw new SnapshotValidationError(`Expected history[] at ${path}.history`);
  if (!Array.isArray(raw.excluded)) throw new SnapshotValidationError(`Expected excluded[] at ${path}.excluded`);

  const availability = expectString(raw.availability, `${path}.availability`);
  if (availability !== 'ok' && availability !== 'unavailable') {
    throw new SnapshotValidationError(`Invalid availability at ${path}.availability`);
  }
  const fState = expectString(raw.freshness.state, `${path}.freshness.state`) as FreshnessState;
  if (!VALID_FRESHNESS.has(fState)) throw new SnapshotValidationError(`Invalid freshness state at ${path}.freshness.state`);
  const hState = expectString(raw.health.state, `${path}.health.state`) as HealthState;
  if (!VALID_HEALTH.has(hState)) throw new SnapshotValidationError(`Invalid health state at ${path}.health.state`);
  const lastKnown = raw.lastKnownHealth === null ? null : (expectString(raw.lastKnownHealth, `${path}.lastKnownHealth`) as HealthState);
  if (lastKnown !== null && !VALID_HEALTH.has(lastKnown)) {
    throw new SnapshotValidationError(`Invalid lastKnownHealth at ${path}.lastKnownHealth`);
  }
  const cc = raw.changeConfidence;
  if (cc !== null && cc !== 'normal' && cc !== 'low') {
    throw new SnapshotValidationError(`Invalid changeConfidence at ${path}.changeConfidence`);
  }

  return {
    key: expectString(raw.key, `${path}.key`),
    config: raw.config as unknown as StreamConfig,
    collectedAt: expectDate(raw.collectedAt, `${path}.collectedAt`),
    availability,
    unavailable: hydrateUnavailability(raw.unavailable, `${path}.unavailable`),
    latest: raw.latest === null ? null : hydrateExecution(raw.latest, `${path}.latest`),
    running: hydrateRunning(raw.running, `${path}.running`),
    previous: raw.previous === null ? null : hydrateExecution(raw.previous, `${path}.previous`),
    changePp: expectNullableNumber(raw.changePp, `${path}.changePp`),
    changeConfidence: cc,
    freshness: {
      state: fState,
      ageMinutes: expectNullableNumber(raw.freshness.ageMinutes, `${path}.freshness.ageMinutes`),
      expectedWithinMinutes: expectNumber(raw.freshness.expectedWithinMinutes, `${path}.freshness.expectedWithinMinutes`),
      graceMinutes: expectNumber(raw.freshness.graceMinutes, `${path}.freshness.graceMinutes`),
    },
    health: {
      state: hState,
      reasons: raw.health.reasons.map((r, i) => hydrateReason(r, `${path}.health.reasons[${i}]`)),
    },
    lastKnownHealth: lastKnown,
    history: raw.history.map((e, i) => hydrateExecution(e, `${path}.history[${i}]`)),
    excluded: raw.excluded.map((e, i) => hydrateExecution(e, `${path}.excluded[${i}]`)),
    provenance: {
      queryVersion: expectString(raw.provenance.queryVersion, `${path}.provenance.queryVersion`),
      calculationVersion: expectString(raw.provenance.calculationVersion, `${path}.provenance.calculationVersion`),
      source: expectString(raw.provenance.source, `${path}.provenance.source`),
      rpVersion: expectString(raw.provenance.rpVersion, `${path}.provenance.rpVersion`),
      passRatePolicy: expectString(raw.provenance.passRatePolicy, `${path}.provenance.passRatePolicy`),
      attemptPolicy: expectString(raw.provenance.attemptPolicy, `${path}.provenance.attemptPolicy`),
      ...(raw.provenance.scanComplete !== undefined
        ? { scanComplete: expectBoolean(raw.provenance.scanComplete, `${path}.provenance.scanComplete`) }
        : {}),
    },
  };
}

export function hydrateSnapshot(raw: unknown): PortfolioSnapshot {
  if (!isRecord(raw)) throw new SnapshotValidationError('Expected PortfolioSnapshot DTO object');
  if (raw.version !== PORTFOLIO_DTO_VERSION) {
    throw new SnapshotValidationError(`Unsupported snapshot DTO version: ${String(raw.version)}`);
  }
  if (!isRecord(raw.viewer) || !Array.isArray(raw.viewer.projects)) {
    throw new SnapshotValidationError('Expected viewer object with projects[]');
  }
  const dataSource = expectString(raw.dataSource, 'dataSource');
  if (dataSource !== 'demo' && dataSource !== 'live') {
    throw new SnapshotValidationError(`Invalid dataSource: ${dataSource}`);
  }
  if (!Array.isArray(raw.streams)) throw new SnapshotValidationError('Expected streams[]');

  return {
    collectedAt: expectDate(raw.collectedAt, 'collectedAt'),
    viewer: {
      login: expectString(raw.viewer.login, 'viewer.login'),
      displayName: expectString(raw.viewer.displayName, 'viewer.displayName'),
      projects: raw.viewer.projects.map((p, i) => expectString(p, `viewer.projects[${i}]`)),
      ...(raw.viewer.department !== undefined ? { department: expectString(raw.viewer.department, 'viewer.department') } : {}),
    },
    rpBaseUrl: expectString(raw.rpBaseUrl, 'rpBaseUrl'),
    rpVersion: expectString(raw.rpVersion, 'rpVersion'),
    dataSource,
    ...(raw.scaleTestProjects !== undefined ? { scaleTestProjects: expectNumber(raw.scaleTestProjects, 'scaleTestProjects') } : {}),
    streams: raw.streams.map((s, i) => hydrateStream(s, `streams[${i}]`)),
  };
}
