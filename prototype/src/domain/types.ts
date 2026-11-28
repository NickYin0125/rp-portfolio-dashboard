import type { Msg } from './messages';

/**
 * Portfolio domain types.
 *
 * `RpLaunch` mirrors the launch shape observed from ReportPortal 5.15.6
 * `GET /api/v1/{project}/launch` (see ../../02_API_DISCOVERY.md §2).
 * `StreamSnapshot` is the BFF read model from ../../05_DATA_CONTRACT_AND_LATEST_RULES.md §6,
 * extended with the history and qualification detail the UI needs.
 */

export type HealthState = 'Critical' | 'Attention' | 'Stale' | 'Unknown' | 'Healthy';
export type FreshnessState = 'fresh' | 'due' | 'stale' | 'missing';
export type LaunchStatus =
  | 'PASSED'
  | 'FAILED'
  | 'INTERRUPTED'
  | 'STOPPED'
  | 'CANCELLED'
  | 'IN_PROGRESS';

export type DefectGroup =
  | 'to_investigate'
  | 'product_bug'
  | 'automation_bug'
  | 'system_issue'
  | 'no_defect';

export interface RpAttribute {
  key?: string;
  value: string;
}

export interface RpLaunch {
  id: number;
  uuid: string;
  name: string;
  number: number;
  status: LaunchStatus;
  mode: 'DEFAULT' | 'DEBUG';
  rerun: boolean;
  hasRetries: boolean;
  startTime: string;
  endTime: string | null;
  statistics: {
    executions: Partial<Record<'passed' | 'failed' | 'skipped' | 'total', number>>;
    defects?: Partial<Record<DefectGroup, { total: number }>>;
  };
  attributes: RpAttribute[];
}

export interface StreamConfig {
  /** Stable id unique within the portfolio, e.g. `ncd-regression-sit`. */
  id: string;
  project: string;
  team: string;
  /** Human name of the stream (without environment). */
  name: string;
  environment: string;
  description?: string;
  /** Attribute equality selectors, ANDed (filter.has.compositeAttribute). */
  match: Record<string, string>;
  /** Positive qualification allowlist for live mode (pf.run_type must be in this list). */
  allowedRunTypes?: string[];
  excludeRunTypes: string[];
  scopeKey: string;
  logicalKey?: string;
  cadenceMinutes: number;
  graceMinutes: number;
  criticalPassRate: number;
  attentionDropPp: number;
  scopeTolerance: number;
}

export interface Counts {
  passed: number;
  failed: number;
  skipped: number;
  other: number;
  total: number;
}

export type DefectCounts = Record<DefectGroup, number>;

export interface Execution {
  launchId: number;
  launchIds: number[];
  name: string;
  status: LaunchStatus;
  counts: Counts;
  passRate: number | null;
  startedAt: Date;
  finishedAt: Date | null;
  businessDate: string | null;
  cycleId: string | null;
  scope: string | null;
  runType: string | null;
  hasRetries: boolean;
  rerun: boolean;
  defects: DefectCounts;
  /** Present on excluded executions: why the stream rules ignored this launch. */
  excludedReason?: Msg;
}

export type ReasonSeverity = Exclude<HealthState, 'Healthy'> | 'info' | 'ok';

export interface Reason {
  severity: ReasonSeverity;
  /** Language-independent message; rendered by the UI in the active locale. */
  msg: Msg;
}

export interface RunningInfo {
  launchId: number;
  startedAt: Date;
  executed: number;
  failed: number;
  /** Estimated from the previous comparable scope; null when unknown. */
  expected: number | null;
}

export interface Unavailability {
  httpStatus: number;
  since: Date;
  lastAttemptAt: Date;
  lastGoodAt: Date | null;
}

export interface StreamSnapshot {
  key: string;
  config: StreamConfig;
  collectedAt: Date;
  availability: 'ok' | 'unavailable';
  unavailable: Unavailability | null;
  latest: Execution | null;
  running: RunningInfo | null;
  previous: Execution | null;
  changePp: number | null;
  changeConfidence: 'normal' | 'low' | null;
  freshness: {
    state: FreshnessState;
    ageMinutes: number | null;
    expectedWithinMinutes: number;
    graceMinutes: number;
  };
  health: { state: HealthState; reasons: Reason[] };
  /** Health computed from the last good data while the source is unavailable. */
  lastKnownHealth: HealthState | null;
  /** Qualified completed executions, newest first. */
  history: Execution[];
  /** Launches that matched the stream but were excluded, newest first. */
  excluded: Execution[];
  provenance: {
    queryVersion: string;
    calculationVersion: string;
    source: string;
    rpVersion: string;
    /** Message ids of the applied policies (rendered by the UI). */
    passRatePolicy: string;
    attemptPolicy: string;
    /** False when a bounded multi-page scan stopped before proving latest/baseline. */
    scanComplete?: boolean;
  };
}

export interface Viewer {
  login: string;
  displayName: string;
  /** Projects returned by GET /api/users -> assignedProjects (after BFF filtering). */
  projects: string[];
  /** Portfolio scope name (portfolio configuration, not ReportPortal data). */
  department?: string;
}

export interface PortfolioSnapshot {
  collectedAt: Date;
  viewer: Viewer;
  rpBaseUrl: string;
  rpVersion: string;
  dataSource: 'demo' | 'live';
  /** Synthetic scale-test projects included in a demo snapshot (UX-06); 0 or absent otherwise. */
  scaleTestProjects?: number;
  streams: StreamSnapshot[];
}
