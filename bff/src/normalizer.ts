/**
 * Sanitized ReportPortal 5.15.6 Launch normalizer.
 *
 * Extracts only Launch-level aggregates, timestamps, status, mode, and attributes needed by
 * the Portfolio rules engine (never logs, attachments, screenshots, MinIO URLs, or item names).
 *
 * Handles observed 5.15.6 quirks (02_API_DISCOVERY.md):
 * - Omitted zero execution counters (`passed, total` with no `failed` or `skipped`).
 * - Empty `statistics: {}` / `executions: {}` objects.
 * - `endTime: null` or omitted on IN_PROGRESS launches.
 * - Epoch-millisecond numbers or ISO strings for `startTime` / `endTime`.
 * - Unknown launch statuses or malformed rows are explicitly rejected rather than coerced to PASSED.
 */
import type { DefectGroup, LaunchStatus, RpAttribute, RpLaunch } from '../../prototype/src/domain/types';

const KNOWN_STATUSES = new Set<LaunchStatus>(['PASSED', 'FAILED', 'INTERRUPTED', 'STOPPED', 'CANCELLED', 'IN_PROGRESS']);
const DEFECT_GROUPS: DefectGroup[] = ['to_investigate', 'product_bug', 'automation_bug', 'system_issue', 'no_defect'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalizeTimestamp(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && Number.isFinite(v)) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof v === 'string' && v.trim().length > 0) {
    const trimmed = v.trim();
    if (/^\d+$/.test(trimmed)) {
      const d = new Date(Number(trimmed));
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

function nonNegInt(v: unknown): number | undefined {
  if (v === undefined || v === null) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.floor(n);
}

function normalizeStatus(v: unknown): LaunchStatus | null {
  if (typeof v !== 'string') return null;
  const upper = v.trim().toUpperCase() as LaunchStatus;
  return KNOWN_STATUSES.has(upper) ? upper : null;
}

function normalizeAttributes(raw: unknown): RpAttribute[] {
  if (!Array.isArray(raw)) return [];
  const out: RpAttribute[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.value !== 'string') continue;
    const attr: RpAttribute = { value: item.value };
    if (typeof item.key === 'string' && item.key.length > 0) attr.key = item.key;
    out.push(attr);
  }
  return out;
}

export interface NormalizePageResult {
  launches: RpLaunch[];
  droppedInvalid: number;
}

export function normalizeLaunch(raw: unknown): RpLaunch | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'number' && Number.isFinite(raw.id) ? raw.id : null;
  if (id === null) return null;

  const status = normalizeStatus(raw.status);
  if (!status) return null;

  const startTime = normalizeTimestamp(raw.startTime);
  if (!startTime) return null;

  const endTime = normalizeTimestamp(raw.endTime);
  // Completed executions without an endTime cannot be ordered honestly; fall back only if IN_PROGRESS.
  if (status !== 'IN_PROGRESS' && endTime === null) return null;

  const modeRaw = typeof raw.mode === 'string' ? raw.mode.trim().toUpperCase() : 'DEFAULT';
  if (modeRaw !== 'DEFAULT' && modeRaw !== 'DEBUG') return null;

  const statsRaw = isRecord(raw.statistics) ? raw.statistics : {};
  const execRaw = isRecord(statsRaw.executions) ? statsRaw.executions : {};
  const executions: RpLaunch['statistics']['executions'] = {};
  const passed = nonNegInt(execRaw.passed);
  const failed = nonNegInt(execRaw.failed);
  const skipped = nonNegInt(execRaw.skipped);
  const total = nonNegInt(execRaw.total);
  if (passed !== undefined) executions.passed = passed;
  if (failed !== undefined) executions.failed = failed;
  if (skipped !== undefined) executions.skipped = skipped;
  if (total !== undefined) executions.total = total;

  const defectsRaw = isRecord(statsRaw.defects) ? statsRaw.defects : {};
  const defects: NonNullable<RpLaunch['statistics']['defects']> = {};
  for (const group of DEFECT_GROUPS) {
    const g = defectsRaw[group];
    if (isRecord(g)) {
      const t = nonNegInt(g.total);
      if (t !== undefined) defects[group] = { total: t };
    }
  }

  return {
    id,
    uuid: typeof raw.uuid === 'string' ? raw.uuid : String(id),
    name: typeof raw.name === 'string' ? raw.name : `launch-${id}`,
    number: typeof raw.number === 'number' && Number.isFinite(raw.number) ? raw.number : 1,
    status,
    mode: modeRaw,
    rerun: Boolean(raw.rerun),
    hasRetries: Boolean(raw.hasRetries),
    startTime,
    endTime,
    statistics: { executions, defects },
    attributes: normalizeAttributes(raw.attributes),
  };
}

export function normalizeLaunchPage(content: unknown[]): NormalizePageResult {
  const launches: RpLaunch[] = [];
  let droppedInvalid = 0;
  for (const row of content) {
    const normalized = normalizeLaunch(row);
    if (normalized) launches.push(normalized);
    else droppedInvalid += 1;
  }
  return { launches, droppedInvalid };
}
