/**
 * Portfolio BFF orchestration service.
 *
 * Security & correctness invariants:
 * - Rechecks viewer membership (`GET /api/users`) on every request; fails closed if unreachable.
 * - Reads only projects in `assignedProjects ∩ configuredProjects`.
 * - Any in-memory cache and last-good outage snapshot is scoped to `(authScopeKey, project, stream)`
 *   so viewer A's data can never leak to viewer B. Raw Bearer tokens are never cached or logged.
 * - Upstream 401 fails the whole request with 401; upstream 403 evicts cached/last-good entries
 *   and drops that project's rows without falling back to stale counts.
 * - Upstream 5xx/timeout/network produces a per-stream `unavailable` snapshot (D7 historical)
 *   without impacting other projects.
 */
import type { PortfolioSnapshot, RpLaunch, StreamConfig, StreamSnapshot } from '../../prototype/src/domain/types';
import { evaluateStream, filterForViewer } from '../../prototype/src/domain/rules';
import { serializeSnapshot, type PortfolioSnapshotDto } from '../../prototype/src/domain/dto';
import { authorizeViewer } from './auth';
import type { PortfolioConfig } from './config';
import { ReportPortalClient, RpUpstreamError } from './rpClient';
import { DEFAULT_SCAN_BOUNDS, scanStreamLaunches, type ScanBounds } from './scanner';

export interface PortfolioServiceOptions {
  config: PortfolioConfig;
  client: ReportPortalClient;
  /** Externally usable ReportPortal UI base URL (same-origin, never internal cluster DNS). */
  rpPublicUiUrl: string;
  /** Default 0 (cache disabled for single-stream pilot); positive value enables viewer-scoped TTL cache. */
  cacheTtlMs?: number;
  scanBounds?: Partial<ScanBounds>;
  adminSeeAll?: boolean;
  now?: () => Date;
}

interface CachedStreamEntry {
  snapshot: StreamSnapshot;
  storedAtMs: number;
}

interface LastGoodEntry {
  launches: RpLaunch[];
  capturedAt: Date;
}

interface OutageRecord {
  httpStatus: number;
  since: Date;
}

export class PortfolioService {
  private readonly config: PortfolioConfig;
  private readonly client: ReportPortalClient;
  private readonly rpPublicUiUrl: string;
  private readonly cacheTtlMs: number;
  private readonly scanBounds: Partial<ScanBounds>;
  private readonly adminSeeAll: boolean;
  private readonly now: () => Date;

  private readonly cache = new Map<string, CachedStreamEntry>();
  private readonly lastGood = new Map<string, LastGoodEntry>();
  private readonly outages = new Map<string, OutageRecord>();
  private cachedRpVersion: { version: string; fetchedAtMs: number } | null = null;

  constructor(opts: PortfolioServiceOptions) {
    this.config = opts.config;
    this.client = opts.client;
    this.rpPublicUiUrl = opts.rpPublicUiUrl.endsWith('/') ? opts.rpPublicUiUrl : `${opts.rpPublicUiUrl}/`;
    this.cacheTtlMs = Math.max(0, opts.cacheTtlMs ?? 0);
    this.scanBounds = opts.scanBounds ?? DEFAULT_SCAN_BOUNDS;
    this.adminSeeAll = Boolean(opts.adminSeeAll);
    this.now = opts.now ?? (() => new Date());
  }

  private async resolveRpVersion(): Promise<string> {
    const nowMs = this.now().getTime();
    if (this.cachedRpVersion && nowMs - this.cachedRpVersion.fetchedAtMs < 5 * 60_000) {
      return this.cachedRpVersion.version;
    }
    try {
      const info = await this.client.getInfo();
      const version = info.build?.version?.trim() || '5.15.6';
      this.cachedRpVersion = { version, fetchedAtMs: nowMs };
      return version;
    } catch {
      return this.cachedRpVersion?.version ?? '5.15.6';
    }
  }

  private evictProjectForScope(authScopeKey: string, project: string): void {
    const prefix = `${authScopeKey}:${project}:`;
    for (const k of this.cache.keys()) if (k.startsWith(prefix)) this.cache.delete(k);
    for (const k of this.lastGood.keys()) if (k.startsWith(prefix)) this.lastGood.delete(k);
    for (const k of this.outages.keys()) if (k.startsWith(prefix)) this.outages.delete(k);
  }

  private async collectStream(
    authScopeKey: string,
    stream: StreamConfig,
    token: string,
    rpVersion: string,
    refresh: boolean,
  ): Promise<{ status: 'ok'; snapshot: StreamSnapshot } | { status: 'forbidden' }> {
    const cacheKey = `${authScopeKey}:${stream.project}:${stream.id}`;
    const currentNow = this.now();
    const nowMs = currentNow.getTime();

    if (!refresh && this.cacheTtlMs > 0) {
      const hit = this.cache.get(cacheKey);
      if (hit && nowMs - hit.storedAtMs < this.cacheTtlMs) {
        return { status: 'ok', snapshot: hit.snapshot };
      }
    }

    try {
      const scan = await scanStreamLaunches(this.client, stream, token, this.scanBounds, () => this.now().getTime());
      const snapshot = evaluateStream(stream, scan.launches, currentNow, {
        rpVersion,
        source: `ReportPortal API (${rpVersion})`,
        scanIncomplete: scan.scanIncomplete,
      });

      this.outages.delete(cacheKey);
      if (!scan.scanIncomplete) {
        this.lastGood.set(cacheKey, { launches: scan.launches, capturedAt: currentNow });
      }
      if (this.cacheTtlMs > 0) {
        this.cache.set(cacheKey, { snapshot, storedAtMs: nowMs });
      }
      return { status: 'ok', snapshot };
    } catch (err) {
      if (err instanceof RpUpstreamError) {
        if (err.code === 'unauthorized') throw err;
        if (err.code === 'forbidden') {
          this.evictProjectForScope(authScopeKey, stream.project);
          return { status: 'forbidden' };
        }
        const prevOutage = this.outages.get(cacheKey);
        const since = prevOutage?.since ?? currentNow;
        this.outages.set(cacheKey, { httpStatus: err.httpStatus, since });
        const good = this.lastGood.get(cacheKey);
        const snapshot = evaluateStream(stream, good?.launches ?? [], currentNow, {
          rpVersion,
          source: `ReportPortal API (${rpVersion})`,
          unavailable: {
            httpStatus: err.httpStatus,
            since,
            lastAttemptAt: currentNow,
            lastGoodAt: good?.capturedAt ?? null,
          },
        });
        return { status: 'ok', snapshot };
      }
      throw err;
    }
  }

  async getOverview(token: string, opts: { refresh?: boolean } = {}): Promise<PortfolioSnapshotDto> {
    const auth = await authorizeViewer(this.client, this.config, token, { adminSeeAll: this.adminSeeAll });
    const rpVersion = await this.resolveRpVersion();
    const visibleSet = new Set(auth.visibleProjects);
    const allowedStreams = this.config.streams.filter((s) => visibleSet.has(s.project));

    const forbiddenProjects = new Set<string>();
    const results: StreamSnapshot[] = [];

    for (const stream of allowedStreams) {
      if (forbiddenProjects.has(stream.project)) continue;
      const res = await this.collectStream(auth.authScopeKey, stream, token, rpVersion, Boolean(opts.refresh));
      if (res.status === 'forbidden') {
        forbiddenProjects.add(stream.project);
        continue;
      }
      results.push(res.snapshot);
    }

    const effectiveProjects = auth.visibleProjects.filter((p) => !forbiddenProjects.has(p));
    const filteredRows = filterForViewer(results, effectiveProjects);

    const snapshot: PortfolioSnapshot = {
      collectedAt: this.now(),
      viewer: { ...auth.viewer, projects: effectiveProjects },
      rpBaseUrl: this.rpPublicUiUrl,
      rpVersion,
      dataSource: 'live',
      streams: filteredRows,
    };

    return serializeSnapshot(snapshot);
  }
}
