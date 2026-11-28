/**
 * Bounded multi-page ReportPortal launch scanner for one reporting stream.
 *
 * Guarantees (OPTION_B_LIVE_PILOT_TASK.md §5):
 * - Queries normal `/launch` endpoint with verified AND compositeAttribute filter (`pf.stream`, `pf.env`),
 *   never `/launch/latest`.
 * - Separates the `IN_PROGRESS` running query so an in-progress run never replaces completed results.
 * - Bounds page size (<= 300), max pages, and total scan duration.
 * - Continues past newer disqualified launches and across page boundaries until:
 *     (1) latest qualified completed execution is proven (including any `endTime` boundary ties), AND
 *     (2) previous comparable same-scope baseline is proven (including boundary ties),
 *     OR all pages (`totalPages`) are exhausted.
 * - If the scan stops early before proving latest or baseline, exposes `scanIncomplete` so the
 *   rules engine suppresses unproven KPIs and never fabricates "No qualified result".
 */
import type { RpLaunch, StreamConfig } from '../../prototype/src/domain/types';
import { attrs, exclusionReason, matchesStream, type ScanCompleteness } from '../../prototype/src/domain/rules';
import { normalizeLaunchPage } from './normalizer';
import type { ReportPortalClient } from './rpClient';

export interface ScanBounds {
  pageSize: number;
  maxPages: number;
  maxScanMs: number;
}

export const DEFAULT_SCAN_BOUNDS: ScanBounds = {
  pageSize: 50,
  maxPages: 10,
  maxScanMs: 12_000,
};

export interface StreamScanResult {
  launches: RpLaunch[];
  scanIncomplete: ScanCompleteness | null;
  pagesFetched: number;
  totalPages: number;
  droppedInvalid: number;
}

const COMPLETE = new Set(['PASSED', 'FAILED']);

function byCompletionDesc(a: RpLaunch, b: RpLaunch): number {
  const endDiff = new Date(b.endTime ?? 0).getTime() - new Date(a.endTime ?? 0).getTime();
  if (endDiff !== 0) return endDiff;
  const startDiff = new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
  if (startDiff !== 0) return startDiff;
  return b.id - a.id;
}

function executionTotal(l: RpLaunch): number {
  const e = l.statistics.executions;
  return Number(e.total ?? (e.passed ?? 0) + (e.failed ?? 0) + (e.skipped ?? 0));
}

export async function scanStreamLaunches(
  client: ReportPortalClient,
  stream: StreamConfig,
  token: string,
  bounds: Partial<ScanBounds> = {},
  clock: () => number = () => Date.now(),
): Promise<StreamScanResult> {
  const b: ScanBounds = {
    pageSize: Math.max(1, Math.min(300, bounds.pageSize ?? DEFAULT_SCAN_BOUNDS.pageSize)),
    maxPages: Math.max(1, bounds.maxPages ?? DEFAULT_SCAN_BOUNDS.maxPages),
    maxScanMs: Math.max(100, bounds.maxScanMs ?? DEFAULT_SCAN_BOUNDS.maxScanMs),
  };

  const compositeAttributes = Object.entries(stream.match).map(([k, v]) => `${k}:${v}`);
  const startedMs = clock();

  // Separate running query so an in-progress launch is visible without displacing completed baselines.
  const runningPage = await client.listLaunches(stream.project, token, {
    compositeAttributes,
    status: 'IN_PROGRESS',
    sort: 'startTime,DESC',
    page: 1,
    size: 5,
  });
  const runningNorm = normalizeLaunchPage(runningPage.content);
  let droppedInvalid = runningNorm.droppedInvalid;

  const collectedById = new Map<number, RpLaunch>();
  for (const r of runningNorm.launches) {
    if (r.status === 'IN_PROGRESS') collectedById.set(r.id, r);
  }

  let pagesFetched = 0;
  let totalPages = 1;
  let latestProven = false;
  let baselineProven = false;
  let exhausted = false;

  for (let page = 1; page <= b.maxPages; page += 1) {
    if (page > 1 && clock() - startedMs >= b.maxScanMs) {
      break;
    }
    const resp = await client.listLaunches(stream.project, token, {
      compositeAttributes,
      sort: 'endTime,DESC',
      page,
      size: b.pageSize,
    });
    pagesFetched += 1;
    totalPages = Math.max(resp.page.totalPages, pagesFetched);

    const norm = normalizeLaunchPage(resp.content);
    droppedInvalid += norm.droppedInvalid;
    for (const l of norm.launches) {
      if (l.status !== 'IN_PROGRESS') collectedById.set(l.id, l);
    }

    const completedAll = [...collectedById.values()].filter((l) => l.status !== 'IN_PROGRESS');
    const qualified = completedAll
      .filter((l) => matchesStream(l, stream) && exclusionReason(l, stream) === null)
      .sort(byCompletionDesc);

    const lastCompletedOnPage = [...norm.launches].reverse().find((l) => l.status !== 'IN_PROGRESS' && l.endTime !== null);
    const boundaryEndMs = lastCompletedOnPage?.endTime ? new Date(lastCompletedOnPage.endTime).getTime() : null;

    const noMorePages = page >= resp.page.totalPages || resp.content.length === 0;
    if (noMorePages) {
      exhausted = true;
      latestProven = true;
      baselineProven = true;
      break;
    }

    // Prove latest: we have a qualified completed candidate AND the page's trailing endTime is strictly earlier
    // than our candidate's endTime (meaning no unseen page can hold a tie or newer endTime).
    const latest = qualified[0] ?? null;
    if (latest && latest.endTime !== null && boundaryEndMs !== null) {
      const latestEndMs = new Date(latest.endTime).getTime();
      if (boundaryEndMs < latestEndMs) {
        latestProven = true;
      }
    }

    // Prove comparable baseline: same scope, complete (PASSED/FAILED), total > 0, and boundary endTime strictly earlier.
    if (latestProven && latest) {
      const latestScope = attrs(latest)[stream.scopeKey] ?? null;
      const baseline = qualified
        .slice(1)
        .find((e) => COMPLETE.has(e.status) && executionTotal(e) > 0 && (attrs(e)[stream.scopeKey] ?? null) === latestScope);
      if (baseline && baseline.endTime !== null && boundaryEndMs !== null) {
        const baselineEndMs = new Date(baseline.endTime).getTime();
        if (boundaryEndMs < baselineEndMs) {
          baselineProven = true;
        }
      }
    }

    // Keep collecting up to 2 pages when available for richer history/trend, stop once both latest & baseline are proven.
    if (latestProven && baselineProven && (qualified.length >= 12 || page >= 2)) {
      break;
    }
  }

  const scanIncomplete: ScanCompleteness | null =
    exhausted || (latestProven && baselineProven)
      ? null
      : {
          latestProven,
          baselineProven,
          pagesFetched,
          totalPages,
        };

  return {
    launches: [...collectedById.values()],
    scanIncomplete,
    pagesFetched,
    totalPages,
    droppedInvalid,
  };
}
