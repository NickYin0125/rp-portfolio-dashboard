/**
 * Portfolio data access. The UI depends only on `PortfolioApi`; the demo implementation
 * evaluates the stream rules in-browser over generated launches. A production
 * implementation calls the same-origin BFF (`/portfolio/api/overview`) described in
 * 04_OPTION_B_PORTFOLIO_SERVICE.md and receives already-filtered snapshots.
 */
import { evaluateStream, filterForViewer } from '../domain/rules';
import type { PortfolioSnapshot, RpLaunch } from '../domain/types';
import { DEMO_OUTAGES, DEMO_VIEWER, generateDataset, requestedPortfolioSize, type GeneratedDataset } from './demoDataset';

export interface PortfolioApi {
  getPortfolio(): Promise<PortfolioSnapshot>;
  /** Re-attempt collection for one project (e.g. after an upstream 5xx). */
  retryProject(project: string): Promise<{ ok: boolean; httpStatus?: number }>;
}

export const RP_BASE_URL = 'http://rp-2607.localhost:18080/ui/';
const RP_VERSION = '5.15.6';
const MIN = 60_000;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class DemoPortfolioApi implements PortfolioApi {
  private readonly data: GeneratedDataset;
  private readonly lastAttempt = new Map<string, Date>();

  constructor(
    private readonly loadedAt = new Date(),
    portfolioSize = typeof window !== 'undefined' ? requestedPortfolioSize(window.location.search) : undefined,
  ) {
    this.data = generateDataset(loadedAt, portfolioSize);
  }

  /** Running launches advance with wall-clock time so Refresh shows real progress. */
  private launchesAt(project: string, now: Date): RpLaunch[] {
    const elapsedMin = (now.getTime() - this.loadedAt.getTime()) / MIN;
    return (this.data.launchesByProject.get(project) ?? []).map((l) => {
      const rate = this.data.runningRates.get(l.id);
      if (!rate || l.status !== 'IN_PROGRESS') return l;
      const ex = l.statistics.executions;
      const total = Math.min(rate.cap, Math.round((ex.total ?? 0) + elapsedMin * rate.perMinute));
      return { ...l, statistics: { ...l.statistics, executions: { ...ex, total, passed: total - (ex.failed ?? 0) } } };
    });
  }

  async getPortfolio(): Promise<PortfolioSnapshot> {
    await wait(280);
    const now = new Date();
    const rows = this.data.streams.map((stream) => {
      const outage = DEMO_OUTAGES[stream.project];
      const unavailable = outage
        ? {
            httpStatus: outage.httpStatus,
            since: new Date(this.loadedAt.getTime() - outage.sinceMinAgo * MIN),
            lastAttemptAt: this.lastAttempt.get(stream.project) ?? new Date(now.getTime() - MIN),
            lastGoodAt: new Date(this.loadedAt.getTime() - outage.lastGoodMinAgo * MIN),
          }
        : null;
      return evaluateStream(stream, this.launchesAt(stream.project, now), now, {
        rpVersion: RP_VERSION,
        source: 'Demo dataset (prototype) · RP field shape from rp-2607',
        unavailable,
      });
    });
    return {
      collectedAt: now,
      viewer: DEMO_VIEWER,
      rpBaseUrl: RP_BASE_URL,
      rpVersion: RP_VERSION,
      dataSource: 'demo',
      scaleTestProjects: this.data.syntheticProjects.length,
      // Authorization gate: rows for projects outside the viewer's assignments never leave the BFF.
      streams: filterForViewer(rows, [...DEMO_VIEWER.projects, ...this.data.syntheticProjects]),
    };
  }

  async retryProject(project: string): Promise<{ ok: boolean; httpStatus?: number }> {
    await wait(900);
    this.lastAttempt.set(project, new Date());
    const outage = DEMO_OUTAGES[project];
    return outage ? { ok: false, httpStatus: outage.httpStatus } : { ok: true };
  }
}
