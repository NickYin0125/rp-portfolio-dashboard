/**
 * Targeted SCALE-01 regression suite: bounded paginated native `/item/history` retrieval,
 * exact identity merging, deduplication across overlapping pages/retries, partial-evidence honesty,
 * short-TTL caching & invalidation, and authorization boundaries.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import type { PortfolioConfig } from '../config';
import { ProjectQualityService } from '../project/service';
import { ReportPortalClient, RpUpstreamError } from '../rpClient';

interface MockUser {
  token: string;
  userId: string;
  userRole: 'USER' | 'ADMINISTRATOR';
  assignedProjects: Record<string, { projectId: number; projectRole: string; entryType: string }>;
}

interface MockLaunch {
  id: number;
  name: string;
  number: number;
  status: 'PASSED' | 'FAILED';
  mode: 'DEFAULT' | 'DEBUG';
  startTime: string;
  endTime: string;
  attributes: Array<{ key: string; value: string }>;
  total: number;
  passed: number;
  failed: number;
}

interface MockItem {
  id: number;
  launchId: number;
  name: string;
  status: 'PASSED' | 'FAILED';
  testCaseId: string;
  testCaseHash: number;
  startTime: string;
  endTime: string;
  retryOf?: number | null;
  retries?: Array<{ id: number; status: string; startTime: string; endTime: string }>;
}

class PaginatedHistoryRpServer {
  private server: Server | null = null;
  public port = 0;
  public users = new Map<string, MockUser>();
  public launches = new Map<string, MockLaunch[]>();
  public items = new Map<string, MockItem[]>();
  public historyRequests: Array<{ page: number; size: number; project: string; token: string }> = [];
  public inFlightHistory = 0;
  public maxObservedHistoryConcurrency = 0;
  public historyPageDelayMs = 0;
  public failHistoryPages = new Map<number, number>(); // page -> HTTP status
  public overlapPreviousPageLastCount = 0; // simulate offset shift returning duplicates across page boundaries
  public injectRetryChildOnAnchor = false;
  public omitTcIdsFromHistory = new Set<string>();
  public emptyHistoryPage = new Set<number>();

  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    const raw = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(raw) });
    res.end(raw);
  }

  private authUser(req: IncomingMessage): { user: MockUser; token: string } | null {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) return null;
    const token = h.slice('Bearer '.length).trim();
    const user = this.users.get(token);
    return user ? { user, token } : null;
  }

  async start(): Promise<void> {
    this.server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/api/info') {
        return void this.sendJson(res, 200, { build: { version: '5.15.6' } });
      }
      const auth = this.authUser(req);
      if (!auth) return void this.sendJson(res, 401, { error: 'unauthorized' });

      if (url.pathname === '/api/users') {
        return void this.sendJson(res, 200, {
          userId: auth.user.userId,
          fullName: auth.user.userId,
          userRole: auth.user.userRole,
          assignedProjects: auth.user.assignedProjects,
        });
      }

      const projMatch = /^\/api\/v1\/project\/([^/]+)$/.exec(url.pathname);
      if (projMatch) {
        const proj = decodeURIComponent(projMatch[1]);
        if (!auth.user.assignedProjects[proj] && auth.user.userRole !== 'ADMINISTRATOR') {
          return void this.sendJson(res, 403, { errorCode: 4003 });
        }
        return void this.sendJson(res, 200, { projectName: proj, configuration: { subTypes: {} } });
      }

      const launchMatch = /^\/api\/v1\/([^/]+)\/launch$/.exec(url.pathname);
      if (launchMatch) {
        const proj = decodeURIComponent(launchMatch[1]);
        if (!auth.user.assignedProjects[proj] && auth.user.userRole !== 'ADMINISTRATOR') {
          return void this.sendJson(res, 403, { errorCode: 4003 });
        }
        const list = (this.launches.get(proj) ?? []).map((l) => ({
          id: l.id,
          uuid: `u-${l.id}`,
          name: l.name,
          number: l.number,
          status: l.status,
          mode: l.mode,
          startTime: l.startTime,
          endTime: l.endTime,
          attributes: l.attributes,
          statistics: {
            executions: { total: l.total, passed: l.passed, failed: l.failed },
            defects: { product_bug: { total: l.failed, pb001: l.failed } },
          },
        }));
        return void this.sendJson(res, 200, {
          content: list,
          page: { number: 1, size: Math.max(50, list.length), totalElements: list.length, totalPages: 1 },
        });
      }

      const keysMatch = /^\/api\/v1\/([^/]+)\/item\/attribute\/keys$/.exec(url.pathname);
      if (keysMatch) {
        return void this.sendJson(res, 200, ['component']);
      }

      const histMatch = /^\/api\/v1\/([^/]+)\/item\/history$/.exec(url.pathname);
      if (histMatch) {
        const proj = decodeURIComponent(histMatch[1]);
        if (!auth.user.assignedProjects[proj] && auth.user.userRole !== 'ADMINISTRATOR') {
          return void this.sendJson(res, 403, { errorCode: 4003 });
        }
        const page = Number(url.searchParams.get('page.page') ?? '1');
        const size = Number(url.searchParams.get('page.size') ?? '50');
        const depth = Number(url.searchParams.get('historyDepth') ?? '10');
        const filterLaunchId = Number(url.searchParams.get('filter.eq.launchId') ?? '0');
        const filterStatus = url.searchParams.get('filter.eq.status')?.toUpperCase();

        this.historyRequests.push({ page, size, project: proj, token: auth.token });
        this.inFlightHistory += 1;
        this.maxObservedHistoryConcurrency = Math.max(this.maxObservedHistoryConcurrency, this.inFlightHistory);
        try {
          if (this.historyPageDelayMs > 0) {
            await new Promise((r) => setTimeout(r, this.historyPageDelayMs));
          }
          const faultStatus = this.failHistoryPages.get(page);
          if (faultStatus) {
            return void this.sendJson(res, faultStatus, { errorCode: faultStatus, message: `fault page ${page}` });
          }

          const allItems = this.items.get(proj) ?? [];
          const launchMap = new Map((this.launches.get(proj) ?? []).map((l) => [l.id, l]));
          const anchorItems = allItems.filter(
            (it) =>
              (!filterLaunchId || it.launchId === filterLaunchId) &&
              (!filterStatus || it.status === filterStatus) &&
              !this.omitTcIdsFromHistory.has(it.testCaseId),
          );
          // Real RP 5.15.6 paginates by distinct anchor testCaseHash groups
          const seenHashes = new Set<number>();
          const uniqueHashSeeds: MockItem[] = [];
          for (const it of anchorItems) {
            if (!seenHashes.has(it.testCaseHash)) {
              seenHashes.add(it.testCaseHash);
              uniqueHashSeeds.push(it);
            }
          }
          const totalElements = uniqueHashSeeds.length;
          const totalPages = Math.max(1, Math.ceil(totalElements / size));
          if (this.emptyHistoryPage.has(page)) {
            return void this.sendJson(res, 200, {
              content: [],
              page: { number: page, size, totalElements, totalPages },
            });
          }

          const startIdx = (page - 1) * size;
          const overlapStart = page > 1 ? Math.max(0, startIdx - this.overlapPreviousPageLastCount) : startIdx;
          const pageSeeds = uniqueHashSeeds.slice(overlapStart, startIdx + size);

          const content = pageSeeds.map((seed) => {
            const seedTs = Date.parse(launchMap.get(seed.launchId)?.startTime ?? '2099-01-01T00:00:00Z');
            const resources: Array<Record<string, unknown>> = allItems
              .filter((cand) => {
                if (cand.testCaseHash !== seed.testCaseHash) return false;
                const l = launchMap.get(cand.launchId);
                if (!l || l.mode === 'DEBUG') return false;
                return Date.parse(l.startTime) <= seedTs;
              })
              .sort((a, b) => b.launchId - a.launchId || b.id - a.id)
              .slice(0, depth)
              .map((r) => ({ ...r }));

            if (this.injectRetryChildOnAnchor) {
              resources.push({
                ...seed,
                id: seed.id + 9_000_000,
                retryOf: seed.id,
                status: 'FAILED',
              });
            }
            return { groupingField: String(seed.testCaseHash), resources };
          });

          return void this.sendJson(res, 200, {
            content,
            page: { number: page, size, totalElements, totalPages },
          });
        } finally {
          this.inFlightHistory -= 1;
        }
      }

      const itemsMatch = /^\/api\/v1\/([^/]+)\/item$/.exec(url.pathname);
      if (itemsMatch) {
        const proj = decodeURIComponent(itemsMatch[1]);
        if (!auth.user.assignedProjects[proj] && auth.user.userRole !== 'ADMINISTRATOR') {
          return void this.sendJson(res, 403, { errorCode: 4003 });
        }
        const launchId = Number(url.searchParams.get('filter.eq.launchId') ?? '0');
        const hasRetries = url.searchParams.get('filter.eq.hasRetries') === 'true';
        const page = Number(url.searchParams.get('page.page') ?? '1');
        const size = Number(url.searchParams.get('page.size') ?? '300');
        const matching = (this.items.get(proj) ?? []).filter(
          (it) => it.launchId === launchId && (!hasRetries || (it.retries?.length ?? 0) > 0),
        );
        const totalElements = matching.length;
        const totalPages = Math.max(1, Math.ceil(totalElements / size));
        const slice = matching.slice((page - 1) * size, page * size).map((it) => ({
          id: it.id,
          launchId: it.launchId,
          name: it.name,
          type: 'STEP',
          status: it.status,
          hasStats: true,
          hasChildren: false,
          startTime: it.startTime,
          endTime: it.endTime,
          testCaseId: it.testCaseId,
          testCaseHash: it.testCaseHash,
          attributes: [{ key: 'component', value: 'Settlement' }],
          issue: it.status === 'FAILED' ? { issueType: 'pb001' } : undefined,
          retries: it.retries ?? [],
          statistics: {
            executions: {
              total: 1,
              passed: it.status === 'PASSED' ? 1 : 0,
              failed: it.status === 'FAILED' ? 1 : 0,
            },
          },
        }));
        return void this.sendJson(res, 200, {
          content: slice,
          page: { number: page, size, totalElements, totalPages },
        });
      }

      this.sendJson(res, 404, { error: 'not_found', path: url.pathname });
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', () => {
        const addr = this.server!.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }
}

const EMPTY_CONFIG: PortfolioConfig = {
  department: 'Test Dept',
  streams: [],
};

const COHORT_ATTRS = [
  { key: 'pf.env', value: 'stress' },
  { key: 'pf.run_type', value: 'regression' },
  { key: 'pf.scope', value: 'core' },
];

/**
 * Seeds a 4-launch comparable cohort (r1=101, r2=102, r3=103 Baseline, r4=104 Candidate)
 * with exact counts of `newP2f`, `reintro`, `persistent`, `candOnlyFail`, and optional `passing`.
 */
function seedFourRunCohort(
  rp: PaginatedHistoryRpServer,
  project: string,
  counts: { newP2f: number; reintro: number; persistent: number; candOnlyFail: number; passing?: number },
  opts: { hashCollideIdx?: Array<[number, number]>; putReintroLast?: boolean } = {},
): void {
  const specs: Array<{
    tcId: string;
    r1: 'PASSED' | 'FAILED' | null;
    r2: 'PASSED' | 'FAILED' | null;
    r3: 'PASSED' | 'FAILED' | null;
    r4: 'PASSED' | 'FAILED';
  }> = [];

  const pushNew = () => {
    for (let i = 0; i < counts.newP2f; i += 1) {
      specs.push({ tcId: `tc-new-${String(i + 1).padStart(4, '0')}`, r1: 'PASSED', r2: 'PASSED', r3: 'PASSED', r4: 'FAILED' });
    }
  };
  const pushReintro = () => {
    for (let i = 0; i < counts.reintro; i += 1) {
      specs.push({
        tcId: `tc-reintro-${String(i + 1).padStart(4, '0')}`,
        r1: i % 2 === 0 ? 'FAILED' : 'PASSED',
        r2: 'FAILED',
        r3: 'PASSED',
        r4: 'FAILED',
      });
    }
  };
  const pushPersistent = () => {
    for (let i = 0; i < counts.persistent; i += 1) {
      specs.push({ tcId: `tc-persist-${String(i + 1).padStart(4, '0')}`, r1: 'FAILED', r2: 'FAILED', r3: 'FAILED', r4: 'FAILED' });
    }
  };
  const pushCandOnly = () => {
    for (let i = 0; i < counts.candOnlyFail; i += 1) {
      specs.push({ tcId: `tc-candonly-${String(i + 1).padStart(4, '0')}`, r1: null, r2: null, r3: null, r4: 'FAILED' });
    }
  };

  if (opts.putReintroLast) {
    pushNew();
    pushPersistent();
    pushCandOnly();
    pushReintro();
  } else {
    pushNew();
    pushReintro();
    pushPersistent();
    pushCandOnly();
  }

  for (let i = 0; i < (counts.passing ?? 0); i += 1) {
    specs.push({ tcId: `tc-pass-${String(i + 1).padStart(4, '0')}`, r1: 'PASSED', r2: 'PASSED', r3: 'PASSED', r4: 'PASSED' });
  }

  const hashByIdx = new Map<number, number>();
  specs.forEach((_, idx) => hashByIdx.set(idx, 100_000 + idx));
  for (const [a, b] of opts.hashCollideIdx ?? []) {
    hashByIdx.set(b, hashByIdx.get(a)!);
  }

  const launchDefs = [
    { id: 101, day: '01', key: 'r1' as const },
    { id: 102, day: '02', key: 'r2' as const },
    { id: 103, day: '03', key: 'r3' as const },
    { id: 104, day: '04', key: 'r4' as const },
  ];

  const items: MockItem[] = [];
  const launches: MockLaunch[] = [];
  let nextItemId = 1;

  for (const ld of launchDefs) {
    let passed = 0;
    let failed = 0;
    const startTime = `2026-12-${ld.day}T10:00:00.000Z`;
    const endTime = `2026-12-${ld.day}T10:20:00.000Z`;
    specs.forEach((sp, idx) => {
      const st = sp[ld.key];
      if (!st) return;
      if (st === 'PASSED') passed += 1;
      else failed += 1;
      items.push({
        id: nextItemId++,
        launchId: ld.id,
        name: `Scenario ${sp.tcId}`,
        status: st,
        testCaseId: sp.tcId,
        testCaseHash: hashByIdx.get(idx)!,
        startTime,
        endTime,
      });
    });
    launches.push({
      id: ld.id,
      name: `stress-reg-${ld.key}`,
      number: ld.id - 100,
      status: failed > 0 ? 'FAILED' : 'PASSED',
      mode: 'DEFAULT',
      startTime,
      endTime,
      attributes: COHORT_ATTRS,
      total: passed + failed,
      passed,
      failed,
    });
  }

  rp.launches.set(project, launches);
  rp.items.set(project, items);
}

function addMember(rp: PaginatedHistoryRpServer, token: string, userId: string, projects: string[]): void {
  const assignedProjects: MockUser['assignedProjects'] = {};
  projects.forEach((p, idx) => {
    assignedProjects[p] = { projectId: idx + 1, projectRole: 'MEMBER', entryType: 'INTERNAL' };
  });
  rp.users.set(token, { token, userId, userRole: 'USER', assignedProjects });
}

describe('SCALE-01: bounded paginated native history retrieval & lifecycle integrity', () => {
  const servers: PaginatedHistoryRpServer[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      await servers.pop()!.stop();
    }
  });

  async function setup(serviceOpts: Partial<ConstructorParameters<typeof ProjectQualityService>[0]> = {}) {
    const rp = new PaginatedHistoryRpServer();
    addMember(rp, 'tok-alice', 'alice', ['stress_proj']);
    await rp.start();
    servers.push(rp);
    const client = new ReportPortalClient({ upstreamOrigin: rp.origin, apiBasePath: '/api', timeoutMs: 5000 });
    const service = new ProjectQualityService({
      config: EMPTY_CONFIG,
      client,
      rpPublicUiUrl: 'http://rp.test/ui/',
      cacheTtlMs: 30_000,
      ...serviceOpts,
    });
    return { rp, service };
  }

  it('retrieves fewer than 100 failed items in a single page request', async () => {
    const { rp, service } = await setup();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 20, reintro: 10, persistent: 8, candOnlyFail: 2, passing: 20 });

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(1);
    expect(rp.historyRequests[0].page).toBe(1);
    expect(res.historyRetrieval).toEqual({
      complete: true,
      pagesFetched: 1,
      totalPages: 1,
      failedItemsCovered: 40,
      failedItemsRequested: 40,
      cappedByMaxPages: false,
      failedPages: [],
    });
    expect(res.warnings).toEqual([]);
    expect(res.items.filter((i) => i.lifecycle === 'passed_to_failed')).toHaveLength(20);
    expect(res.items.filter((i) => i.lifecycle === 'reintroduced')).toHaveLength(10);
    expect(res.items.filter((i) => i.lifecycle === 'persistent')).toHaveLength(8);
    expect(res.items.filter((i) => i.lifecycle === 'candidate_only' && i.status === 'FAILED')).toHaveLength(2);
  });

  it('retrieves exactly 100 failed items in a single page request (boundary = 100)', async () => {
    const { rp, service } = await setup();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 45, reintro: 15, persistent: 35, candOnlyFail: 5 }, { putReintroLast: true });

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(1);
    expect(rp.historyRequests[0].size).toBe(100);
    expect(res.historyRetrieval?.complete).toBe(true);
    expect(res.historyRetrieval?.totalPages).toBe(1);
    expect(res.historyRetrieval?.failedItemsCovered).toBe(100);
    expect(res.items.filter((i) => i.lifecycle === 'reintroduced')).toHaveLength(15);
    expect(res.items.filter((i) => i.historyIncomplete)).toHaveLength(0);
  });

  it('fetches page 2 for 101 failed items and classifies item #101 as reintroduced (boundary = 101)', async () => {
    const { rp, service } = await setup();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 100, reintro: 1, persistent: 0, candOnlyFail: 0 }, { putReintroLast: true });

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests.map((r) => r.page)).toEqual([1, 2]);
    expect(res.historyRetrieval).toEqual({
      complete: true,
      pagesFetched: 2,
      totalPages: 2,
      failedItemsCovered: 101,
      failedItemsRequested: 101,
      cappedByMaxPages: false,
      failedPages: [],
    });
    expect(res.items.filter((i) => i.lifecycle === 'passed_to_failed')).toHaveLength(100);
    const reintro = res.items.filter((i) => i.lifecycle === 'reintroduced');
    expect(reintro).toHaveLength(1);
    expect(reintro[0].testCaseId).toBe('tc-reintro-0001');
    expect(reintro[0].history.map((h) => h.launchId)).toEqual([101, 102, 103, 104]);
    expect(reintro[0].history.map((h) => h.status)).toEqual(['FAILED', 'FAILED', 'PASSED', 'FAILED']);
  });

  it('reconciles 560 failed items across 6 pages with bounded concurrency, exact order, candidate-only ABSENT cells, and warm cache reuse', async () => {
    const { rp, service } = await setup({ historyConcurrency: 2 });
    rp.historyPageDelayMs = 15;
    seedFourRunCohort(
      rp,
      'stress_proj',
      { newP2f: 180, reintro: 60, persistent: 300, candOnlyFail: 20, passing: 40 },
      { putReintroLast: true },
    );

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(6);
    expect(rp.maxObservedHistoryConcurrency).toBeLessThanOrEqual(2);
    expect(res.historyRetrieval).toEqual({
      complete: true,
      pagesFetched: 6,
      totalPages: 6,
      failedItemsCovered: 560,
      failedItemsRequested: 560,
      cappedByMaxPages: false,
      failedPages: [],
    });
    expect(res.warnings).toEqual([]);
    expect(res.items.filter((i) => i.lifecycle === 'passed_to_failed')).toHaveLength(180);
    expect(res.items.filter((i) => i.lifecycle === 'reintroduced')).toHaveLength(60);
    expect(res.items.filter((i) => i.lifecycle === 'persistent')).toHaveLength(300);
    const candOnly = res.items.filter((i) => i.lifecycle === 'candidate_only' && i.status === 'FAILED');
    expect(candOnly).toHaveLength(20);
    // Candidate-only items must record genuine ABSENT history cells without manufacturing observations.
    for (const c of candOnly) {
      expect(c.history.map((h) => h.status)).toEqual(['ABSENT', 'ABSENT', 'ABSENT', 'FAILED']);
      expect(c.observedHistoryRuns).toBe(1);
    }
    // Every failed item receives all 4 chronologically ordered cohort launch slots and accurate streak.
    for (const p of res.items.filter((i) => i.lifecycle === 'persistent')) {
      expect(p.history.map((h) => h.launchId)).toEqual([101, 102, 103, 104]);
      expect(p.consecutiveFailures).toBe(4);
    }

    // Warm repeat within TTL reuses complete history snapshot (0 additional /item/history calls).
    await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(6);

    // Explicit `?refresh=1` bypasses cache and re-fetches all 6 pages.
    await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104, { refresh: true });
    expect(rp.historyRequests).toHaveLength(12);
  });

  it('deduplicates overlapping pages and non-statistical retryOf child rows without false AMBIGUOUS', async () => {
    const { rp, service } = await setup();
    rp.overlapPreviousPageLastCount = 10;
    rp.injectRetryChildOnAnchor = true;
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 95, reintro: 35, persistent: 20, candOnlyFail: 0 }, { putReintroLast: true });

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(res.historyRetrieval?.complete).toBe(true);
    expect(res.items.filter((i) => i.lifecycle === 'reintroduced')).toHaveLength(35);
    expect(res.items.filter((i) => i.lifecycle === 'passed_to_failed')).toHaveLength(95);
    expect(res.items.filter((i) => i.lifecycle === 'persistent')).toHaveLength(20);
    for (const it of res.items.filter((i) => i.status === 'FAILED')) {
      expect(it.history.every((h) => h.status !== 'AMBIGUOUS')).toBe(true);
      expect(it.history).toHaveLength(4);
    }
  });

  it('handles failed intermediate history page honestly: preserves succeeded pages & baseline transitions, flags uncovered items, emits warning, and does not cache partial snapshot', async () => {
    const { rp, service } = await setup();
    // 250 failed items -> 3 pages (100, 100, 50). Page 3 holds the 50 reintroduced cases.
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 150, reintro: 50, persistent: 50, candOnlyFail: 0 }, { putReintroLast: true });
    rp.failHistoryPages.set(3, 500);

    const partial = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(partial.historyRetrieval).toEqual({
      complete: false,
      pagesFetched: 2,
      totalPages: 3,
      failedItemsCovered: 200,
      failedItemsRequested: 250,
      cappedByMaxPages: false,
      failedPages: [3],
    });
    expect(partial.warnings.length).toBeGreaterThan(0);
    expect(partial.warnings[0]).toContain('2/3 pages');
    expect(partial.warnings[0]).toContain('failed page(s): 3');

    // Known P->F transitions preserved (150 verified + 50 unverified earlier history = 200 total P->F).
    const p2f = partial.items.filter((i) => i.lifecycle === 'passed_to_failed');
    expect(p2f).toHaveLength(200);
    const verifiedP2f = p2f.filter((i) => !i.historyIncomplete);
    const unverifiedP2f = p2f.filter((i) => i.historyIncomplete);
    expect(verifiedP2f).toHaveLength(150);
    expect(unverifiedP2f).toHaveLength(50);
    expect(unverifiedP2f[0].lifecycleReason).toContain('could not be established');
    // Persistent items from page 2 were covered cleanly and are NOT flagged incomplete.
    expect(partial.items.filter((i) => i.lifecycle === 'persistent' && i.historyIncomplete)).toHaveLength(0);

    // Partial result must NOT be cached: clearing the fault recovers full 50 reintroduced on next non-refresh call.
    rp.failHistoryPages.clear();
    const recovered = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(recovered.historyRetrieval?.complete).toBe(true);
    expect(recovered.warnings).toEqual([]);
    expect(recovered.items.filter((i) => i.lifecycle === 'reintroduced')).toHaveLength(50);
    expect(recovered.items.filter((i) => i.lifecycle === 'passed_to_failed')).toHaveLength(150);
    expect(recovered.items.filter((i) => i.historyIncomplete)).toHaveLength(0);
  });

  it('flags capped retrieval cleanly when totalPages exceeds historyMaxPages', async () => {
    const { rp, service } = await setup({ historyMaxPages: 2 });
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 210, reintro: 40, persistent: 0, candOnlyFail: 0 }, { putReintroLast: true });

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(2);
    expect(res.historyRetrieval?.complete).toBe(false);
    expect(res.historyRetrieval?.cappedByMaxPages).toBe(true);
    expect(res.historyRetrieval?.pagesFetched).toBe(2);
    expect(res.historyRetrieval?.totalPages).toBe(3);
    expect(res.items.filter((i) => i.historyIncomplete)).toHaveLength(50);
    expect(res.warnings.some((w) => w.includes('capped at 2 of 3 pages'))).toBe(true);
  });

  it('marks omitted history records incomplete even when page count matches totalPages', async () => {
    const { rp, service } = await setup();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 5, reintro: 3, persistent: 2, candOnlyFail: 0 });
    rp.omitTcIdsFromHistory.add('tc-reintro-0002');
    rp.omitTcIdsFromHistory.add('tc-persist-0001');

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(res.historyRetrieval?.complete).toBe(false);
    expect(res.historyRetrieval?.failedItemsCovered).toBe(8);
    expect(res.historyRetrieval?.failedItemsRequested).toBe(10);
    const omittedReintro = res.items.find((i) => i.testCaseId === 'tc-reintro-0002')!;
    expect(omittedReintro.lifecycle).toBe('passed_to_failed');
    expect(omittedReintro.historyIncomplete).toBe(true);
    const omittedPersist = res.items.find((i) => i.testCaseId === 'tc-persist-0001')!;
    expect(omittedPersist.lifecycle).toBe('persistent');
    expect(omittedPersist.historyIncomplete).toBe(true);
    expect(omittedPersist.consecutiveFailures).toBe(2);
    expect(res.warnings.some((w) => w.includes('omitted'))).toBe(true);
  });

  it('preserves exact native testCaseId matching under 32-bit testCaseHash collisions beyond page 1', async () => {
    const { rp, service } = await setup();
    // 110 newP2f (idx 0..109) + 10 reintro (idx 110..119). Collide newP2f idx 105 with reintro idx 110!
    seedFourRunCohort(
      rp,
      'stress_proj',
      { newP2f: 110, reintro: 10, persistent: 0, candOnlyFail: 0 },
      { putReintroLast: true, hashCollideIdx: [[105, 110]] },
    );

    const res = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(res.historyRetrieval?.complete).toBe(true);
    const newItem = res.items.find((i) => i.testCaseId === 'tc-new-0106')!;
    const reintroItem = res.items.find((i) => i.testCaseId === 'tc-reintro-0001')!;
    expect(newItem.lifecycle).toBe('passed_to_failed');
    expect(newItem.history.map((h) => h.status)).toEqual(['PASSED', 'PASSED', 'PASSED', 'FAILED']);
    expect(reintroItem.lifecycle).toBe('reintroduced');
    expect(reintroItem.history.map((h) => h.status)).toEqual(['FAILED', 'FAILED', 'PASSED', 'FAILED']);
  });

  it('fails closed on 401/403 mid-pagination and isolates/evicts history cache across viewers', async () => {
    const { rp, service } = await setup();
    addMember(rp, 'tok-bob', 'bob', ['stress_proj']);
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 120, reintro: 10, persistent: 0, candOnlyFail: 0 }, { putReintroLast: true });

    // Alice populates her own viewer-scoped cache (2 pages).
    await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(2);

    // Bob must NOT reuse Alice's cached history (distinct authScopeKey).
    await service.getLaunchAnalysis('tok-bob', 'stress_proj', 104);
    expect(rp.historyRequests).toHaveLength(4);

    // Mid-pagination 403 must fail closed (throw RpUpstreamError) and evict project history cache.
    rp.failHistoryPages.set(2, 403);
    await expect(service.getLaunchAnalysis('tok-alice', 'stress_proj', 104, { refresh: true })).rejects.toBeInstanceOf(
      RpUpstreamError,
    );

    // Revoking Alice's project assignment fails closed on next request (never serves stale cached data).
    rp.failHistoryPages.clear();
    addMember(rp, 'tok-alice', 'alice', ['other_proj']);
    await expect(service.getLaunchAnalysis('tok-alice', 'stress_proj', 104)).rejects.toThrow();
  });

  it('handles page-1 upstream failure and truncated empty intermediate pages without silently claiming complete history', async () => {
    const { rp, service } = await setup();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 110, reintro: 20, persistent: 10, candOnlyFail: 5 }, { putReintroLast: true });

    // Page-1 HTTP 503 failure -> preserves baseline->candidate transitions, marks all failed items incomplete, emits warning.
    rp.failHistoryPages.set(1, 503);
    const p1Fail = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104);
    expect(p1Fail.historyRetrieval).toEqual({
      complete: false,
      pagesFetched: 0,
      totalPages: 1,
      failedItemsCovered: 0,
      failedItemsRequested: 145,
      cappedByMaxPages: false,
      failedPages: [1],
    });
    expect(p1Fail.warnings[0]).toContain('failed on page 1');
    expect(p1Fail.items.filter((i) => i.lifecycle === 'passed_to_failed')).toHaveLength(130);
    expect(p1Fail.items.filter((i) => i.lifecycle === 'persistent')).toHaveLength(10);
    expect(p1Fail.items.filter((i) => i.lifecycle === 'candidate_only' && i.status === 'FAILED')).toHaveLength(5);
    expect(p1Fail.items.filter((i) => i.historyIncomplete)).toHaveLength(145);

    // Truncated empty page 2 on 250-item (3-page) response -> incomplete & uncached.
    rp.failHistoryPages.clear();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 180, reintro: 40, persistent: 30, candOnlyFail: 0 }, { putReintroLast: true });
    rp.emptyHistoryPage.add(2);
    const emptyMid = await service.getLaunchAnalysis('tok-alice', 'stress_proj', 104, { refresh: true });
    expect(emptyMid.historyRetrieval?.complete).toBe(false);
    expect(emptyMid.warnings.some((w) => w.includes('empty page before totalPages'))).toBe(true);
    expect(emptyMid.items.filter((i) => i.historyIncomplete)).toHaveLength(100);
  });

  it('fails closed on 401 unauthorized mid-pagination', async () => {
    const { rp, service } = await setup();
    seedFourRunCohort(rp, 'stress_proj', { newP2f: 120, reintro: 10, persistent: 0, candOnlyFail: 0 });
    rp.failHistoryPages.set(2, 401);
    await expect(service.getLaunchAnalysis('tok-alice', 'stress_proj', 104)).rejects.toMatchObject({
      code: 'unauthorized',
      httpStatus: 401,
    });
  });
});
