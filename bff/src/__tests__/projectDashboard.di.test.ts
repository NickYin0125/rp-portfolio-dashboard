/**
 * Independent Decision Integrity Acceptance & Regression Suite (BFF — PD-DI-01 .. PD-DI-34).
 *
 * Authored independently by Agent B (Independent Test Agent).
 * Invariants:
 * - Expected analytical values are derived strictly from controlled test fixture definitions,
 *   NEVER by importing production analytics functions as an oracle.
 * - Uses an in-process fake ReportPortal 5.15.6 HTTP server modeling verified RP 5.15.6 quirks
 *   (row-capped `historyDepth`, `filter.eq.id` anchor ordering, 32-bit `testCaseHash` collisions,
 *   empty SUITE `hasStats=true, hasChildren=false`, skipped auto-TI, custom subtypes, pagination).
 * - Zero hardcoded live credentials; zero external network dependencies.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { PortfolioConfig } from '../config';
import { ProjectQualityService } from '../project/service';
import { ReportPortalClient } from '../rpClient';
import { createPortfolioServer } from '../server';
import { PortfolioService } from '../service';

// ============================================================================
// Self-contained Fake ReportPortal 5.15.6 Server (models real RP 5.15.6 quirks)
// ============================================================================

interface FakeRpUser {
  token: string;
  userId: string;
  fullName?: string;
  userRole: 'USER' | 'ADMINISTRATOR';
  assignedProjects: Record<string, { projectId: number; projectRole: string; entryType: string }>;
}

interface FakeRpItem {
  id: number;
  launchId: number;
  name: string;
  type: 'SUITE' | 'TEST' | 'STEP' | 'BEFORE_CLASS' | 'BEFORE_METHOD' | 'AFTER_METHOD' | 'AFTER_CLASS';
  status: 'PASSED' | 'FAILED' | 'SKIPPED' | 'INTERRUPTED';
  hasStats: boolean;
  hasChildren: boolean;
  startTime: string;
  endTime: string;
  testCaseId?: string | null;
  testCaseHash?: number;
  codeRef?: string;
  parameters?: Array<{ key?: string; value: string }>;
  attributes?: Array<{ key?: string; value: string }>;
  issue?: { issueType: string; comment?: string; autoAnalyzed?: boolean };
  retries?: Array<{
    id: number;
    status: string;
    startTime: string;
    endTime: string;
    issue?: { issueType: string };
  }>;
  statistics?: {
    executions?: Record<string, number>;
  };
  pathNames?: {
    launchPathName?: { name: string; number: number };
    itemPaths?: Array<{ id: number; name: string }>;
  };
}

interface FakeRpLaunch {
  id: number;
  name: string;
  number: number;
  status: 'PASSED' | 'FAILED' | 'INTERRUPTED' | 'IN_PROGRESS' | 'STOPPED';
  mode: 'DEFAULT' | 'DEBUG';
  startTime: string;
  endTime?: string;
  attributes?: Array<{ key?: string; value: string }>;
  statistics?: {
    executions: { total: number; passed?: number; failed?: number; skipped?: number };
    defects?: Record<string, Record<string, number>>;
  };
}

class RealisticFakeRp515Server {
  private server: Server | null = null;
  public port = 0;
  public users = new Map<string, FakeRpUser>();
  public launchesByProject = new Map<string, FakeRpLaunch[]>();
  public itemsByProject = new Map<string, FakeRpItem[]>();
  public logsByItem = new Map<number, Array<{ id: number; time: string; level: string; message: string }>>();
  public subtypesByProject = new Map<string, Record<string, Array<{ locator: string; typeRef: string; longName: string; shortName: string; color: string }>>>();
  public itemPageFaults = new Map<number, { truncateAfterPage?: number; duplicateIdsOnPage?: number; httpStatusOnPage?: { page: number; status: number } }>();
  public projectStatusFaults = new Map<string, number>();
  public requests: Array<{ path: string; query: string }> = [];

  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    const raw = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(raw) });
    res.end(raw);
  }

  private authUser(req: IncomingMessage): FakeRpUser | null {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) return null;
    return this.users.get(h.slice('Bearer '.length).trim()) ?? null;
  }

  private checkProjectAccess(user: FakeRpUser, project: string): boolean {
    if (user.userRole === 'ADMINISTRATOR') return true;
    return Object.prototype.hasOwnProperty.call(user.assignedProjects, project);
  }

  async start(): Promise<void> {
    this.server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      this.requests.push({ path: url.pathname, query: url.search });

      if (url.pathname === '/api/info') {
        this.sendJson(res, 200, { build: { name: 'API Service', version: '5.15.6' } });
        return;
      }

      if (url.pathname === '/api/users') {
        const user = this.authUser(req);
        if (!user) {
          this.sendJson(res, 401, { error: 'unauthorized' });
          return;
        }
        this.sendJson(res, 200, {
          userId: user.userId,
          fullName: user.fullName ?? user.userId,
          userRole: user.userRole,
          assignedProjects: user.assignedProjects,
        });
        return;
      }

      // GET /api/v1/project/:project
      const projCfgMatch = /^\/api\/v1\/project\/([^/]+)$/.exec(url.pathname);
      if (projCfgMatch) {
        const project = decodeURIComponent(projCfgMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const fault = this.projectStatusFaults.get(project);
        if (fault) return void this.sendJson(res, fault, { errorCode: fault * 10 });
        const subTypes = this.subtypesByProject.get(project) ?? defaultRpSubtypes();
        this.sendJson(res, 200, { projectName: project, configuration: { subTypes } });
        return;
      }

      // GET /api/v1/:project/launch/mode (DEBUG launches)
      const dbgMatch = /^\/api\/v1\/([^/]+)\/launch\/mode$/.exec(url.pathname);
      if (dbgMatch) {
        const project = decodeURIComponent(dbgMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const fault = this.projectStatusFaults.get(project);
        if (fault) return void this.sendJson(res, fault, { errorCode: fault * 10 });
        const modeFilter = (url.searchParams.get('filter.eq.mode') ?? 'DEBUG').toUpperCase();
        const rows = (this.launchesByProject.get(project) ?? []).filter((l) => l.mode === modeFilter);
        this.paginateAndSend(res, rows, url);
        return;
      }

      // GET /api/v1/:project/launch/:id
      const singleLaunchMatch = /^\/api\/v1\/([^/]+)\/launch\/(\d+)$/.exec(url.pathname);
      if (singleLaunchMatch) {
        const project = decodeURIComponent(singleLaunchMatch[1]);
        const id = Number(singleLaunchMatch[2]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const hit = (this.launchesByProject.get(project) ?? []).find((l) => l.id === id);
        if (!hit) return void this.sendJson(res, 404, { error: 'not_found' });
        this.sendJson(res, 200, hit);
        return;
      }

      // GET /api/v1/:project/launch (DEFAULT launches only)
      const launchListMatch = /^\/api\/v1\/([^/]+)\/launch$/.exec(url.pathname);
      if (launchListMatch) {
        const project = decodeURIComponent(launchListMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const fault = this.projectStatusFaults.get(project);
        if (fault) return void this.sendJson(res, fault, { errorCode: fault * 10 });

        let rows = (this.launchesByProject.get(project) ?? []).filter((l) => l.mode !== 'DEBUG');
        const attrFilter = url.searchParams.get('filter.has.compositeAttribute');
        if (attrFilter) {
          const reqAttrs = attrFilter.split(',').filter(Boolean).map((p) => {
            const idx = p.indexOf(':');
            return idx >= 0 ? [p.slice(0, idx), p.slice(idx + 1)] : [undefined, p];
          });
          rows = rows.filter((l) => {
            const list = l.attributes ?? [];
            return reqAttrs.every(([k, v]) => list.some((a) => (k ? a.key === k && a.value === v : a.value === v)));
          });
        }
        const statusFilter = url.searchParams.get('filter.eq.status');
        if (statusFilter) rows = rows.filter((l) => l.status === statusFilter.toUpperCase());
        const sort = url.searchParams.get('page.sort');
        if (sort === 'endTime,DESC') {
          rows = [...rows].sort((a, b) => Date.parse(b.endTime ?? b.startTime) - Date.parse(a.endTime ?? a.startTime));
        } else if (sort === 'startTime,DESC') {
          rows = [...rows].sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
        }
        this.paginateAndSend(res, rows, url);
        return;
      }

      // GET /api/v1/:project/item/attribute/keys
      const attrKeysMatch = /^\/api\/v1\/([^/]+)\/item\/attribute\/keys$/.exec(url.pathname);
      if (attrKeysMatch) {
        const project = decodeURIComponent(attrKeysMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        if (!url.searchParams.has('filter.cnt.attributeKey')) {
          return void this.sendJson(res, 400, { message: 'Missing required filter.cnt.attributeKey' });
        }
        const launchId = Number(url.searchParams.get('launch') ?? '0');
        const keys = new Set<string>();
        for (const it of this.itemsByProject.get(project) ?? []) {
          if (it.launchId !== launchId || !it.hasStats) continue;
          for (const a of it.attributes ?? []) {
            if (a.key) keys.add(a.key);
          }
        }
        this.sendJson(res, 200, [...keys]);
        return;
      }

      // GET /api/v1/:project/item/history — models REAL RP 5.15.6 quirks:
      // 1) Groups by 32-bit testCaseHash (so hash collisions mix in resources[]).
      // 2) historyDepth=N caps TOTAL ITEM ROWS in resources[], NOT number of launches!
      // 3) filter.eq.id=<anchorId> walks backwards from anchor item's startTime/id (omitting later siblings in same launch!).
      const histMatch = /^\/api\/v1\/([^/]+)\/item\/history$/.exec(url.pathname);
      if (histMatch) {
        const project = decodeURIComponent(histMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const depth = Number(url.searchParams.get('historyDepth') ?? '10');
        if (depth > 30 || depth < 1) {
          return void this.sendJson(res, 409, { errorCode: 409, message: 'historyDepth must be 1..30' });
        }

        const allItems = this.itemsByProject.get(project) ?? [];
        const allLaunches = new Map((this.launchesByProject.get(project) ?? []).map((l) => [l.id, l]));
        const filterId = url.searchParams.get('filter.eq.id');
        const filterLaunchId = url.searchParams.get('filter.eq.launchId');
        const filterStatus = url.searchParams.get('filter.eq.status');
        const filterHasStats = url.searchParams.get('filter.eq.hasStats');
        const filterHasChildren = url.searchParams.get('filter.eq.hasChildren');

        let seedItems: FakeRpItem[];
        if (filterId) {
          const hit = allItems.find((x) => x.id === Number(filterId));
          seedItems = hit ? [hit] : [];
        } else {
          seedItems = allItems.filter((it) => {
            if (filterLaunchId && it.launchId !== Number(filterLaunchId)) return false;
            if (filterStatus && it.status !== filterStatus.toUpperCase()) return false;
            if (filterHasStats === 'true' && !it.hasStats) return false;
            if (filterHasChildren === 'false' && it.hasChildren) return false;
            return true;
          });
        }

        const content = seedItems.map((seed) => {
          const hash = seed.testCaseHash;
          const seedLaunch = allLaunches.get(seed.launchId);
          const seedLaunchTs = seedLaunch ? Date.parse(seedLaunch.startTime) : Number.MAX_SAFE_INTEGER;
          // RP matches items by 32-bit testCaseHash across launches <= seedLaunch, ordered newest first,
          // and for single-item filter.eq.id walks from seed's id/startTime backwards, capped at `depth` TOTAL rows!
          const matching = allItems
            .filter((cand) => {
              if (hash === undefined || cand.testCaseHash !== hash) return false;
              const candLaunch = allLaunches.get(cand.launchId);
              if (!candLaunch || candLaunch.mode === 'DEBUG') return false;
              const candTs = Date.parse(candLaunch.startTime);
              if (candTs > seedLaunchTs) return false;
              if (filterId && cand.launchId === seed.launchId && cand.id > seed.id) return false;
              return true;
            })
            .sort((a, b) => b.launchId - a.launchId || b.id - a.id)
            .slice(0, depth);
          return { groupingField: String(hash ?? seed.id), resources: matching };
        });

        this.sendJson(res, 200, {
          content,
          page: { number: 1, size: content.length || 50, totalElements: content.length, totalPages: 1 },
        });
        return;
      }

      // GET /api/v1/:project/item/:id
      const singleItemMatch = /^\/api\/v1\/([^/]+)\/item\/(\d+)$/.exec(url.pathname);
      if (singleItemMatch) {
        const project = decodeURIComponent(singleItemMatch[1]);
        const id = Number(singleItemMatch[2]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const hit = (this.itemsByProject.get(project) ?? []).find((x) => x.id === id);
        if (!hit) return void this.sendJson(res, 404, { error: 'not_found' });
        this.sendJson(res, 200, hit);
        return;
      }

      // GET /api/v1/:project/item
      const itemListMatch = /^\/api\/v1\/([^/]+)\/item$/.exec(url.pathname);
      if (itemListMatch) {
        const project = decodeURIComponent(itemListMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const fault = this.projectStatusFaults.get(project);
        if (fault) return void this.sendJson(res, fault, { errorCode: fault * 10 });

        // Enforce RP 5.15.6 sort guardrail (duration/endTime/issueType -> HTTP 500)
        const sort = url.searchParams.get('page.sort') ?? '';
        if (/\b(duration|endTime|issueType)\b/i.test(sort)) {
          return void this.sendJson(res, 500, { message: 'RP 5.15.6 GROUP BY error' });
        }
        const launchId = Number(url.searchParams.get('filter.eq.launchId') ?? '0');
        const page = Math.max(1, Number(url.searchParams.get('page.page') ?? '1'));
        const size = Math.max(1, Number(url.searchParams.get('page.size') ?? '300'));
        const pageFault = this.itemPageFaults.get(launchId);
        if (pageFault?.httpStatusOnPage && pageFault.httpStatusOnPage.page === page) {
          return void this.sendJson(res, pageFault.httpStatusOnPage.status, { message: 'Simulated mid-pagination fault' });
        }

        let rows = (this.itemsByProject.get(project) ?? []).filter((it) => it.launchId === launchId);
        if (url.searchParams.get('filter.eq.hasStats') === 'true') rows = rows.filter((it) => it.hasStats);
        if (url.searchParams.get('filter.eq.hasChildren') === 'false') rows = rows.filter((it) => !it.hasChildren);
        if (url.searchParams.get('filter.eq.status')) {
          const st = url.searchParams.get('filter.eq.status')!.toUpperCase();
          rows = rows.filter((it) => it.status === st);
        }
        rows = [...rows].sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime) || a.id - b.id);

        const totalElements = rows.length;
        const totalPages = Math.max(1, Math.ceil(totalElements / size));
        const start = (page - 1) * size;
        let content = rows.slice(start, start + size);

        if (pageFault?.truncateAfterPage && page > pageFault.truncateAfterPage) {
          content = [];
        }
        if (pageFault?.duplicateIdsOnPage === page && content.length >= 2) {
          // Simulate shifting pagination repeating previous page's first item
          content = [rows[0], ...content.slice(1)];
        }

        this.sendJson(res, 200, {
          content,
          page: { number: page, size, totalElements, totalPages },
        });
        return;
      }

      // GET /api/v1/:project/log
      const logMatch = /^\/api\/v1\/([^/]+)\/log$/.exec(url.pathname);
      if (logMatch) {
        const project = decodeURIComponent(logMatch[1]);
        const user = this.authUser(req);
        if (!user) return void this.sendJson(res, 401, { error: 'unauthorized' });
        if (!this.checkProjectAccess(user, project)) return void this.sendJson(res, 403, { errorCode: 4003 });
        const itemId = Number(url.searchParams.get('filter.eq.item') ?? '0');
        const logs = this.logsByItem.get(itemId) ?? [];
        this.sendJson(res, 200, { content: logs, page: { number: 1, size: 20, totalElements: logs.length, totalPages: 1 } });
        return;
      }

      // GET /api/v1/:project/launch/cluster/:id
      if (/^\/api\/v1\/([^/]+)\/launch\/cluster\/\d+$/.test(url.pathname)) {
        this.sendJson(res, 200, { content: [] });
        return;
      }

      this.sendJson(res, 404, { error: 'not_found' });
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', () => {
        const addr = this.server!.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  }

  private paginateAndSend(res: ServerResponse, rows: unknown[], url: URL): void {
    const page = Math.max(1, Number(url.searchParams.get('page.page') ?? '1'));
    const size = Math.max(1, Number(url.searchParams.get('page.size') ?? '20'));
    const totalElements = rows.length;
    const totalPages = Math.ceil(totalElements / size);
    const content = rows.slice((page - 1) * size, page * size);
    this.sendJson(res, 200, { content, page: { number: page, size, totalElements, totalPages } });
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }
}

// ============================================================================
// Independent Fixture Helpers (NO production analytics imports!)
// ============================================================================

function defaultRpSubtypes() {
  return {
    PRODUCT_BUG: [
      { locator: 'pb001', typeRef: 'PRODUCT_BUG', longName: 'Product Bug', shortName: 'PB', color: '#ec3900' },
      { locator: 'pb_df01', typeRef: 'PRODUCT_BUG', longName: 'Data Feed Defect', shortName: 'DF', color: '#c43e00' },
    ],
    AUTOMATION_BUG: [
      { locator: 'ab001', typeRef: 'AUTOMATION_BUG', longName: 'Automation Bug', shortName: 'AB', color: '#f7d63e' },
    ],
    SYSTEM_ISSUE: [
      { locator: 'si001', typeRef: 'SYSTEM_ISSUE', longName: 'System Issue', shortName: 'SI', color: '#0274d1' },
      { locator: 'si_ei01', typeRef: 'SYSTEM_ISSUE', longName: 'Env Instability', shortName: 'EI', color: '#3b82f6' },
    ],
    NO_DEFECT: [
      { locator: 'nd001', typeRef: 'NO_DEFECT', longName: 'No Defect', shortName: 'ND', color: '#777777' },
    ],
    TO_INVESTIGATE: [
      { locator: 'ti001', typeRef: 'TO_INVESTIGATE', longName: 'To Investigate', shortName: 'TI', color: '#ffb743' },
    ],
  };
}

function javaHash32(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}

function makeLaunch(
  id: number,
  name: string,
  startIso: string,
  endIso: string,
  status: FakeRpLaunch['status'],
  counts: { passed: number; failed: number; skipped: number },
  attrs: Array<{ key?: string; value: string }>,
  mode: 'DEFAULT' | 'DEBUG' = 'DEFAULT',
): FakeRpLaunch {
  return {
    id,
    name,
    number: 1,
    status,
    mode,
    startTime: startIso,
    endTime: endIso,
    attributes: attrs,
    statistics: {
      executions: {
        total: counts.passed + counts.failed + counts.skipped,
        passed: counts.passed,
        failed: counts.failed,
        skipped: counts.skipped,
      },
    },
  };
}

function makeItem(partial: Partial<FakeRpItem> & Pick<FakeRpItem, 'id' | 'launchId' | 'name' | 'status'>): FakeRpItem {
  const start = partial.startTime ?? '2026-11-27T04:00:00.000Z';
  const end = partial.endTime ?? '2026-11-27T04:00:05.000Z';
  const tcId = partial.testCaseId === undefined ? `tc-${partial.id}` : partial.testCaseId;
  const type = partial.type ?? 'STEP';
  const hasStats = partial.hasStats ?? true;
  const hasChildren = partial.hasChildren ?? false;
  // Real RP 5.15.6: statistical leaf items carry `statistics.executions.total = 1`;
  // empty SUITEs & non-stat hooks/nested steps carry `statistics.executions = {}` (total = 0).
  const isStatLeaf = hasStats && !hasChildren && (type === 'STEP' || type === 'TEST');
  const statusKey = partial.status.toLowerCase();
  const defaultStats: FakeRpItem['statistics'] = isStatLeaf ? { executions: { total: 1, [statusKey]: 1 } } : { executions: {} };
  return {
    type,
    hasStats,
    hasChildren,
    startTime: start,
    endTime: end,
    testCaseId: tcId,
    testCaseHash: partial.testCaseHash ?? (tcId ? javaHash32(tcId) : javaHash32(partial.name)),
    statistics: partial.statistics ?? defaultStats,
    ...partial,
  };
}

const EMPTY_PORTFOLIO_CONFIG: PortfolioConfig = {
  department: 'Independent DI Test Portfolio',
  streams: [],
};

// ============================================================================
// Test Suites — Strict 1:1 Coverage of PD-DI-01 .. PD-DI-34 (BFF Layer)
// ============================================================================

describe('Project Quality Intelligence — Independent BFF Decision Integrity (PD-DI-01 .. PD-DI-34)', () => {
  const activeServers: Array<{ stop: () => Promise<void> }> = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (activeServers.length > 0) {
      await activeServers.pop()!.stop();
    }
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  async function bootRp(): Promise<RealisticFakeRp515Server> {
    const rp = new RealisticFakeRp515Server();
    await rp.start();
    activeServers.push(rp);
    rp.users.set('tok-eng', {
      token: 'tok-eng',
      userId: 'eng_user',
      fullName: 'Engineering User',
      userRole: 'USER',
      assignedProjects: {
        proj_alpha: { projectId: 101, projectRole: 'MEMBER', entryType: 'INTERNAL' },
        clearing: { projectId: 102, projectRole: 'MEMBER', entryType: 'INTERNAL' },
      },
    });
    rp.users.set('tok-other', {
      token: 'tok-other',
      userId: 'other_user',
      fullName: 'Other User',
      userRole: 'USER',
      assignedProjects: {
        proj_beta: { projectId: 201, projectRole: 'MEMBER', entryType: 'INTERNAL' },
      },
    });
    rp.users.set('tok-admin', {
      token: 'tok-admin',
      userId: 'superadmin',
      fullName: 'Admin User',
      userRole: 'ADMINISTRATOR',
      assignedProjects: {
        clearing: { projectId: 102, projectRole: 'PROJECT_MANAGER', entryType: 'INTERNAL' },
      },
    });
    return rp;
  }

  function createService(rp: RealisticFakeRp515Server, opts?: { config?: PortfolioConfig; now?: () => Date; adminSeeAll?: boolean; cacheTtlMs?: number }) {
    const client = new ReportPortalClient({ upstreamOrigin: rp.origin, apiBasePath: '/api', timeoutMs: 4000 });
    return new ProjectQualityService({
      config: opts?.config ?? EMPTY_PORTFOLIO_CONFIG,
      client,
      rpPublicUiUrl: 'http://rp-test.local',
      adminSeeAll: opts?.adminSeeAll ?? false,
      cacheTtlMs: opts?.cacheTtlMs ?? 30_000,
      now: opts?.now ?? (() => new Date('2026-11-28T06:00:00.000Z')),
    });
  }

  // --------------------------------------------------------------------------
  // PD-DI-01, PD-DI-02, PD-DI-03, PD-DI-05, PD-DI-06:
  // Leaf selection (including statistical type:TEST!), non-leaf exclusion,
  // retry non-inflation, skipped auto-TI exclusion, dynamic custom subtypes.
  // --------------------------------------------------------------------------
  it('PD-DI-01/02/03/05/06: selects exact statistical leaves (STEP + TEST), excludes empty SUITE/hooks/nested steps, separates skipped auto-TI, and resolves custom subtypes', async () => {
    const rp = await bootRp();
    const attrs = [
      { key: 'env', value: 'sit' },
      { key: 'suite', value: 'regression' },
      { key: 'stream', value: 'core-full' },
    ];
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(1001, 'sit-core-r1', '2026-11-27T04:00:00.000Z', '2026-11-27T04:10:00.000Z', 'FAILED', { passed: 3, failed: 3, skipped: 1 }, attrs),
    ]);

    // Independent expected leaf inventory = exactly 7 leaves:
    // 1) STEP PASSED (with 2 prior retries -> still counts as 1 leaf!)
    // 2) TEST PASSED (hasStats=true, hasChildren=false -> MUST be included per AUDIT-03!)
    // 3) STEP PASSED
    // 4) STEP FAILED (pb_df01 custom subtype DF)
    // 5) STEP FAILED (si_ei01 custom subtype EI)
    // 6) STEP FAILED (no issue -> unclassifiedCount = 1)
    // 7) STEP SKIPPED (ti001 auto-TI -> MUST NOT enter failed triage toInvestigateCount!)
    // Non-leaves that MUST BE EXCLUDED:
    // - Empty SUITE container (`hasStats: true, hasChildren: false, type: 'SUITE'`)
    // - SUITE with children (`hasStats: true, hasChildren: true, type: 'SUITE'`)
    // - BEFORE_METHOD hook (`hasStats: false, hasChildren: false`)
    // - Nested sub-step (`hasStats: false, hasChildren: false, type: 'STEP'`)
    rp.itemsByProject.set('proj_alpha', [
      makeItem({ id: 1, launchId: 1001, name: 'Empty Suite', type: 'SUITE', status: 'PASSED', hasStats: true, hasChildren: false, testCaseId: null }),
      makeItem({ id: 2, launchId: 1001, name: 'Parent Suite', type: 'SUITE', status: 'FAILED', hasStats: true, hasChildren: true, testCaseId: null }),
      makeItem({ id: 3, launchId: 1001, name: 'Setup hook', type: 'BEFORE_METHOD', status: 'PASSED', hasStats: false, hasChildren: false, testCaseId: null }),
      makeItem({ id: 4, launchId: 1001, name: 'Nested sub-step', type: 'STEP', status: 'PASSED', hasStats: false, hasChildren: false, testCaseId: null }),
      makeItem({
        id: 11, launchId: 1001, name: 'Retried pass case', type: 'STEP', status: 'PASSED',
        testCaseId: 'id-retried-pass',
        startTime: '2026-11-27T04:01:00.000Z', endTime: '2026-11-27T04:01:10.000Z',
        retries: [
          { id: 110, status: 'FAILED', startTime: '2026-11-27T04:00:30.000Z', endTime: '2026-11-27T04:00:40.000Z' },
          { id: 111, status: 'FAILED', startTime: '2026-11-27T04:00:45.000Z', endTime: '2026-11-27T04:00:55.000Z' },
        ],
      }),
      makeItem({
        id: 12, launchId: 1001, name: 'Statistical TEST leaf', type: 'TEST', status: 'PASSED',
        testCaseId: 'id-test-leaf',
        startTime: '2026-11-27T04:01:20.000Z', endTime: '2026-11-27T04:01:25.000Z',
      }),
      makeItem({
        id: 13, launchId: 1001, name: 'Plain pass leaf', type: 'STEP', status: 'PASSED',
        testCaseId: 'id-plain-pass',
      }),
      makeItem({
        id: 14, launchId: 1001, name: 'Custom DF fail', type: 'STEP', status: 'FAILED',
        testCaseId: 'id-fail-df', issue: { issueType: 'pb_df01' },
      }),
      makeItem({
        id: 15, launchId: 1001, name: 'Custom EI fail', type: 'STEP', status: 'FAILED',
        testCaseId: 'id-fail-ei', issue: { issueType: 'si_ei01' },
      }),
      makeItem({
        id: 16, launchId: 1001, name: 'Unclassified fail', type: 'STEP', status: 'FAILED',
        testCaseId: 'id-fail-unclass', issue: undefined,
      }),
      makeItem({
        id: 17, launchId: 1001, name: 'Skipped auto-TI leaf', type: 'STEP', status: 'SKIPPED',
        testCaseId: 'id-skip-autoti', issue: { issueType: 'ti001' },
      }),
    ]);

    const svc = createService(rp);
    const analysis = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 1001);

    // PD-DI-01 & PD-DI-02 & PD-DI-03: exact 7 leaves (reconciles 100% with launch statistics total=7)
    expect(analysis.reconciliation.paginationComplete).toBe(true);
    expect(analysis.items).toHaveLength(7);
    expect(analysis.items.some((i) => i.testCaseId === 'id-test-leaf')).toBe(true);
    expect(analysis.items.some((i) => i.name === 'Empty Suite')).toBe(false);
    expect(analysis.items.some((i) => i.name === 'Setup hook')).toBe(false);
    expect(analysis.items.some((i) => i.name === 'Nested sub-step')).toBe(false);
    expect(analysis.launch.counts).toMatchObject({ total: 7, passed: 3, failed: 3, skipped: 1 });

    // PD-DI-05: Skipped auto-TI MUST be isolated from failed defect triage!
    expect(analysis.failedTriage.totalFailedLeaves).toBe(3);
    expect(analysis.failedTriage.toInvestigateCount).toBe(0);
    expect(analysis.failedTriage.skippedAutoTiCount).toBe(1);
    expect(analysis.failedTriage.investigatedCount).toBe(2);
    expect(analysis.failedTriage.unclassifiedCount).toBe(1);

    // PD-DI-06: Dynamic custom subtypes resolved from project config
    const dfSub = analysis.failedTriage.bySubtype.find((s) => s.locator === 'pb_df01');
    const eiSub = analysis.failedTriage.bySubtype.find((s) => s.locator === 'si_ei01');
    expect(dfSub).toMatchObject({ shortName: 'DF', longName: 'Data Feed Defect', typeRef: 'PRODUCT_BUG', count: 1 });
    expect(eiSub).toMatchObject({ shortName: 'EI', longName: 'Env Instability', typeRef: 'SYSTEM_ISSUE', count: 1 });
  });

  // --------------------------------------------------------------------------
  // PD-DI-04, PD-DI-08, PD-DI-10, PD-DI-11:
  // Scope qualification excludes INTERRUPTED, ad-hoc, debug, DEBUG-mode;
  // Unconfigured project declares governance.configured=false;
  // Ineligible compare pairs withhold official aggregate delta.
  // --------------------------------------------------------------------------
  it('PD-DI-04/08/10/11: isolates INTERRUPTED/ad-hoc/debug/DEBUG-mode from qualified cohort, stays honest when unconfigured, and withholds official delta on ineligible comparisons', async () => {
    const rp = await bootRp();
    const coreAttrs = [{ key: 'env', value: 'sit' }, { key: 'pf.run_type', value: 'regression' }, { key: 'pf.scope', value: 'core-full' }];
    const secAttrs = [{ key: 'env', value: 'uat' }, { key: 'pf.run_type', value: 'smoke' }, { key: 'pf.scope', value: 'gateway' }];
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(2001, 'core-r1', '2026-11-26T04:00:00.000Z', '2026-11-26T04:10:00.000Z', 'PASSED', { passed: 10, failed: 0, skipped: 0 }, coreAttrs),
      makeLaunch(2002, 'core-r2', '2026-11-27T04:00:00.000Z', '2026-11-27T04:10:00.000Z', 'FAILED', { passed: 8, failed: 2, skipped: 0 }, coreAttrs),
      makeLaunch(2003, 'core-interrupted', '2026-11-28T04:00:00.000Z', '2026-11-28T04:03:00.000Z', 'INTERRUPTED', { passed: 3, failed: 0, skipped: 0 }, coreAttrs),
      makeLaunch(2004, 'core-adhoc', '2026-11-28T04:30:00.000Z', '2026-11-28T04:31:00.000Z', 'PASSED', { passed: 2, failed: 0, skipped: 0 }, [{ key: 'env', value: 'sit' }, { key: 'pf.run_type', value: 'adhoc' }, { key: 'pf.scope', value: 'core-full' }]),
      makeLaunch(2005, 'core-debug-mode', '2026-11-28T05:00:00.000Z', '2026-11-28T05:01:00.000Z', 'FAILED', { passed: 1, failed: 1, skipped: 0 }, coreAttrs, 'DEBUG'),
      makeLaunch(2006, 'secondary-scope', '2026-11-27T05:00:00.000Z', '2026-11-27T05:05:00.000Z', 'PASSED', { passed: 10, failed: 0, skipped: 0 }, secAttrs),
    ]);

    // Seed items for compare eligibility tests
    const items: FakeRpItem[] = [];
    for (let i = 1; i <= 10; i++) {
      items.push(makeItem({ id: 200100 + i, launchId: 2001, name: `Case ${i}`, status: 'PASSED', testCaseId: `c-${i}` }));
      items.push(makeItem({ id: 200200 + i, launchId: 2002, name: `Case ${i}`, status: i <= 8 ? 'PASSED' : 'FAILED', testCaseId: `c-${i}` }));
      items.push(makeItem({ id: 200600 + i, launchId: 2006, name: `Sec ${i}`, status: 'PASSED', testCaseId: `s-${i}` }));
    }
    for (let i = 1; i <= 3; i++) {
      items.push(makeItem({ id: 200300 + i, launchId: 2003, name: `Case ${i}`, status: 'PASSED', testCaseId: `c-${i}` }));
    }
    rp.itemsByProject.set('proj_alpha', items);

    const svc = createService(rp);
    const ov = await svc.getProjectOverview('tok-eng', 'proj_alpha');

    // PD-DI-10: unconfigured project must stay observed-only (zero fabricated cadence gaps!)
    expect(ov.governance.configured).toBe(false);
    expect(Object.values(ov.gapsByScope).every((gaps) => gaps.length === 0)).toBe(true);

    // PD-DI-04 & PD-DI-08: qualified cohort has ONLY 2001 & 2002; 2003 (INTERRUPTED), 2004 (adhoc), 2005 (DEBUG) excluded
    const coreScope = ov.scopes.find((s) => s.id === 'obs:sit|regression|core-full')!;
    expect(coreScope).toBeDefined();
    expect(coreScope.qualifiedCount).toBe(2);
    expect(coreScope.launchCount - coreScope.qualifiedCount).toBeGreaterThanOrEqual(2);
    expect(ov.launches.find((l) => l.launchId === 2003)?.qualified).toBe(false);
    expect(ov.launches.find((l) => l.launchId === 2004)?.qualified).toBe(false);
    expect(ov.launches.find((l) => l.launchId === 2005)?.qualified).toBe(false);

    // PD-DI-11 + PD-DI-21: Comparing 2002 -> 2003 (INTERRUPTED) MUST withhold official delta AND mark 7 unobserved cases as `unobserved_incomplete`
    const cmpInt = await svc.compareLaunches('tok-eng', 'proj_alpha', 2002, 2003);
    expect(cmpInt.eligibility.status).toBe('ineligible');
    expect(cmpInt.eligibility.officialDeltaPp).toBeNull();
    expect(cmpInt.eligibility.isIncompleteCandidate).toBe(true);
    expect(cmpInt.confidence.unobservedIncompleteCount).toBe(7);
    expect(cmpInt.confidence.baselineOnlyCount).toBe(0);

    // PD-DI-11: Comparing cross-scope 2002 -> 2006 MUST withhold official delta
    const cmpCross = await svc.compareLaunches('tok-eng', 'proj_alpha', 2002, 2006);
    expect(cmpCross.eligibility.status).toBe('ineligible');
    expect(cmpCross.eligibility.officialDeltaPp).toBeNull();
    expect(cmpCross.eligibility.isCrossScope).toBe(true);
  });

  // --------------------------------------------------------------------------
  // PD-DI-12, PD-DI-13, PD-DI-14, PD-DI-15, PD-DI-16, PD-DI-17, PD-DI-18, PD-DI-19:
  // Exact 3x3 reconciliation, equal-rate hidden swaps, 32-bit hash collisions (Aa/BB),
  // null testCaseId outside 3x3 (with hash-only diagnostic & withheld duration),
  // duplicate IDs preserved with withheld duration, renamed/shifted neutral names NOT
  // matched by name, and no-baseline failure investigation.
  // --------------------------------------------------------------------------
  it('PD-DI-12..19: enforces exact identity reconciliation (3x3, equal-rate swaps, Aa/BB hash collision, null testCaseId, duplicates, neutral-named renames, no-baseline)', async () => {
    const rp = await bootRp();
    const attrs = [{ key: 'env', value: 'sit' }, { key: 'pf.run_type', value: 'regression' }, { key: 'pf.scope', value: 'recon' }];
    // Base (3001) and Cand (3002) BOTH have 9/14 passed, 4/14 failed, 1/14 skipped (equal pass rate!) yet hide P->F and F->P swaps!
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(3001, 'recon-base', '2026-11-26T04:00:00.000Z', '2026-11-26T04:05:00.000Z', 'FAILED', { passed: 9, failed: 4, skipped: 1 }, attrs),
      makeLaunch(3002, 'recon-cand', '2026-11-27T04:00:00.000Z', '2026-11-27T04:05:00.000Z', 'FAILED', { passed: 9, failed: 4, skipped: 1 }, attrs),
    ]);

    const sharedCollisionHash = javaHash32('Aa'); // Aa and BB share exact Java 32-bit hashCode = 2112!
    expect(javaHash32('BB')).toBe(sharedCollisionHash);

    const baseItems: FakeRpItem[] = [
      // Unique 3x3 transitions (7 unique cases):
      makeItem({ id: 3101, launchId: 3001, name: 'Stable pass', status: 'PASSED', testCaseId: 'u-pp', startTime: '2026-11-26T04:00:00.000Z', endTime: '2026-11-26T04:00:05.000Z' }),
      makeItem({ id: 3102, launchId: 3001, name: 'Swapped regression', status: 'PASSED', testCaseId: 'u-pf', startTime: '2026-11-26T04:00:05.000Z', endTime: '2026-11-26T04:00:10.000Z' }),
      makeItem({ id: 3103, launchId: 3001, name: 'Swapped recovery', status: 'FAILED', testCaseId: 'u-fp', issue: { issueType: 'pb001' } }),
      makeItem({ id: 3104, launchId: 3001, name: 'Persistent fail', status: 'FAILED', testCaseId: 'u-ff', issue: { issueType: 'si001' } }),
      makeItem({ id: 3105, launchId: 3001, name: 'Skipped steady', status: 'SKIPPED', testCaseId: 'u-ss', issue: { issueType: 'ti001' } }),
      // PD-DI-14: Hash collision pair (distinct testCaseId 'Aa' vs 'BB', identical 32-bit hash 2112)
      makeItem({ id: 3106, launchId: 3001, name: 'Collision alpha', status: 'PASSED', testCaseId: 'Aa', testCaseHash: sharedCollisionHash }),
      makeItem({ id: 3107, launchId: 3001, name: 'Collision beta', status: 'FAILED', testCaseId: 'BB', testCaseHash: sharedCollisionHash, issue: { issueType: 'ab001' } }),
      // PD-DI-16/17: Duplicate testCaseId pair in both launches (USD PASSED + EUR FAILED)
      makeItem({ id: 3108, launchId: 3001, name: 'Dup param case', status: 'PASSED', testCaseId: 'dup-id', parameters: [{ key: 'ccy', value: 'USD' }], attributes: [{ key: 'component', value: 'comp-a' }] }),
      makeItem({ id: 3109, launchId: 3001, name: 'Dup param case', status: 'FAILED', testCaseId: 'dup-id', parameters: [{ key: 'ccy', value: 'EUR' }], attributes: [{ key: 'component', value: 'comp-b' }], issue: { issueType: 'ti001' } }),
      // PD-DI-15: Missing testCaseId (1 hash-only diagnostic pair + 1 unmatched baseline)
      makeItem({ id: 3110, launchId: 3001, name: 'Legacy no-id A', status: 'PASSED', testCaseId: null, testCaseHash: 777001, startTime: '2026-11-26T04:01:00.000Z', endTime: '2026-11-26T04:01:04.000Z' }),
      makeItem({ id: 3111, launchId: 3001, name: 'Legacy no-id B', status: 'PASSED', testCaseId: null, testCaseHash: 777002 }),
      // PD-DI-18: Neutral-named identity shift (NO "renamed"/"shifted" words in name!)
      makeItem({ id: 3112, launchId: 3001, name: 'Settlement netting check', status: 'PASSED', testCaseId: 'tests/netting.spec.ts:110' }),
      makeItem({ id: 3113, launchId: 3001, name: 'Margin check', status: 'PASSED', testCaseId: 'id-before-v1' }),
      // Extra stable pass to balance total=14
      makeItem({ id: 3114, launchId: 3001, name: 'Extra stable', status: 'PASSED', testCaseId: 'u-pp2' }),
    ];

    const candItems: FakeRpItem[] = [
      makeItem({ id: 3201, launchId: 3002, name: 'Stable pass', status: 'PASSED', testCaseId: 'u-pp', startTime: '2026-11-27T04:00:00.000Z', endTime: '2026-11-27T04:00:06.000Z' }),
      makeItem({ id: 3202, launchId: 3002, name: 'Swapped regression', status: 'FAILED', testCaseId: 'u-pf', issue: { issueType: 'ti001' } }),
      makeItem({ id: 3203, launchId: 3002, name: 'Swapped recovery', status: 'PASSED', testCaseId: 'u-fp' }),
      makeItem({ id: 3204, launchId: 3002, name: 'Persistent fail', status: 'FAILED', testCaseId: 'u-ff', issue: { issueType: 'si001' } }),
      makeItem({ id: 3205, launchId: 3002, name: 'Skipped steady', status: 'SKIPPED', testCaseId: 'u-ss', issue: { issueType: 'ti001' } }),
      // Hash collision pair: Aa stays PASSED, BB stays FAILED (NEVER merged!)
      makeItem({ id: 3206, launchId: 3002, name: 'Collision alpha', status: 'PASSED', testCaseId: 'Aa', testCaseHash: sharedCollisionHash }),
      makeItem({ id: 3207, launchId: 3002, name: 'Collision beta', status: 'FAILED', testCaseId: 'BB', testCaseHash: sharedCollisionHash, issue: { issueType: 'ab001' } }),
      // Duplicate pair preserved in candidate (both USD PASSED and EUR FAILED)
      makeItem({ id: 3208, launchId: 3002, name: 'Dup param case', status: 'PASSED', testCaseId: 'dup-id', parameters: [{ key: 'ccy', value: 'USD' }], attributes: [{ key: 'component', value: 'comp-a' }] }),
      makeItem({ id: 3209, launchId: 3002, name: 'Dup param case', status: 'FAILED', testCaseId: 'dup-id', parameters: [{ key: 'ccy', value: 'EUR' }], attributes: [{ key: 'component', value: 'comp-b' }], issue: { issueType: 'ti001' } }),
      // Missing testCaseId: 1 shares hash 777001, 1 has new hash 777003
      makeItem({ id: 3210, launchId: 3002, name: 'Legacy no-id A', status: 'PASSED', testCaseId: null, testCaseHash: 777001, startTime: '2026-11-27T04:01:00.000Z', endTime: '2026-11-27T04:01:12.000Z' }),
      makeItem({ id: 3211, launchId: 3002, name: 'Legacy no-id C', status: 'PASSED', testCaseId: null, testCaseHash: 777003 }),
      // Neutral-named identity shift: IDENTICAL display name 'Settlement netting check' & 'Margin check' but NEW testCaseId!
      makeItem({ id: 3212, launchId: 3002, name: 'Settlement netting check', status: 'PASSED', testCaseId: 'tests/netting.spec.ts:118' }),
      makeItem({ id: 3213, launchId: 3002, name: 'Margin check', status: 'PASSED', testCaseId: 'id-after-v2' }),
      // Extra stable pass
      makeItem({ id: 3214, launchId: 3002, name: 'Extra stable', status: 'PASSED', testCaseId: 'u-pp2' }),
    ];

    rp.itemsByProject.set('proj_alpha', [...baseItems, ...candItems]);
    const svc = createService(rp);

    // PD-DI-19: Base launch (3001) has NO prior baseline -> all 4 failures still investigable with unknown_history (or ambiguous for dup)!
    const baseAnalysis = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 3001);
    expect(baseAnalysis.baseline).toBeNull();
    expect(baseAnalysis.items.filter((i) => i.status === 'FAILED')).toHaveLength(4);

    // Compare 3001 -> 3002
    const cmp = await svc.compareLaunches('tok-eng', 'proj_alpha', 3001, 3002);
    const c = cmp.confidence;

    // PD-DI-12: Equal aggregate pass rate (9/14 -> 9/14, 0pp) STILL reveals exact P->F and F->P swaps!
    expect(cmp.eligibility.officialDeltaPp).toBe(0);
    expect(cmp.matrix.PASSED.FAILED).toBe(1); // u-pf
    expect(cmp.matrix.FAILED.PASSED).toBe(1); // u-fp

    // PD-DI-13: Exact 3x3 matched count = 8 (u-pp, u-pp2, u-pf, u-fp, u-ff, u-ss, Aa, BB)
    expect(c.uniqueMatchedCount).toBe(8);
    expect(cmp.matrix.PASSED.PASSED).toBe(3); // u-pp, u-pp2, Aa
    expect(cmp.matrix.FAILED.FAILED).toBe(2); // u-ff, BB
    expect(cmp.matrix.SKIPPED.SKIPPED).toBe(1); // u-ss

    // PD-DI-14: Hash collision Aa/BB separated cleanly
    expect(c.hashCollisionPairsSeparated).toBe(1);

    // PD-DI-15: Null testCaseId kept strictly outside 3x3; hash-only diagnostic withholds duration delta
    expect(c.missingIdentityBase).toBe(2);
    expect(c.missingIdentityCand).toBe(2);
    expect(c.hashOnlyDiagnosticPairs).toBe(1);
    const hashDiagRow = cmp.rows.find((row) => row.hashOnlyDiagnostic);
    expect(hashDiagRow).toBeDefined();
    expect(hashDiagRow!.durDeltaWithheld).toBe(true);
    expect(hashDiagRow!.durDeltaMs).toBeNull();

    // PD-DI-16 & PD-DI-17: Duplicate testCaseId preserves ALL 2 base + 2 cand records & withholds duration delta
    expect(c.ambiguousGroupCount).toBe(1);
    expect(c.ambiguousBaseRecords).toBe(2);
    expect(c.ambiguousCandRecords).toBe(2);
    const ambigRow = cmp.rows.find((row) => row.category === 'ambiguous');
    expect(ambigRow).toBeDefined();
    expect(ambigRow!.baseItems).toHaveLength(2);
    expect(ambigRow!.candItems).toHaveLength(2);
    expect(ambigRow!.durDeltaWithheld).toBe(true);
    expect(ambigRow!.durDeltaMs).toBeNull();

    // PD-DI-18: Neutral-named renamed/shifted cases MUST NOT be magically matched by display name!
    expect(c.candidateOnlyCount).toBe(2); // tests/netting.spec.ts:118 + id-after-v2
    expect(c.baselineOnlyCount).toBe(2);  // tests/netting.spec.ts:110 + id-before-v1
    const shiftedRow = cmp.rows.find((row) => row.testCaseId === 'tests/netting.spec.ts:118');
    expect(shiftedRow?.category).toBe('candidate_only');

    // Exact leaf conservation on BOTH sides:
    expect(c.uniqueMatchedCount + c.baselineOnlyCount + c.missingIdentityBase + c.ambiguousBaseRecords).toBe(14);
    expect(c.uniqueMatchedCount + c.candidateOnlyCount + c.missingIdentityCand + c.ambiguousCandRecords).toBe(14);
  });

  // --------------------------------------------------------------------------
  // PD-DI-16 / AUDIT-09 [TEST-05] — Component table Failure Lifecycle must NOT
  // count passing duplicate-ID items inside failure-lifecycle ambiguous count.
  // --------------------------------------------------------------------------
  it('PD-DI-16 [TEST-05]: passing duplicate-ID item in a zero-failure component does not inflate failure-lifecycle ambiguous count', async () => {
    const rp = await bootRp();
    const attrs = [{ key: 'env', value: 'sit' }, { key: 'pf.run_type', value: 'regression' }, { key: 'pf.scope', value: 'dup-comp' }];
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(3501, 'dup-comp-r1', '2026-11-27T04:00:00.000Z', '2026-11-27T04:05:00.000Z', 'FAILED', { passed: 1, failed: 1, skipped: 0 }, attrs),
    ]);
    rp.itemsByProject.set('proj_alpha', [
      makeItem({ id: 3511, launchId: 3501, name: 'Dup [USD]', status: 'PASSED', testCaseId: 'dup-x', attributes: [{ key: 'component', value: 'comp-pass-only' }] }),
      makeItem({ id: 3512, launchId: 3501, name: 'Dup [EUR]', status: 'FAILED', testCaseId: 'dup-x', attributes: [{ key: 'component', value: 'comp-fail' }], issue: { issueType: 'ti001' } }),
    ]);
    const svc = createService(rp);
    const analysis = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 3501);
    // Launch-level duplicate cardinality IS computed globally (both items have launchCardinality=2):
    expect(analysis.items.every((i) => i.launchCardinality === 2)).toBe(true);
    const passOnlyComp = analysis.groupsByDimension.component.rows.find((g) => g.key === 'comp-pass-only')!;
    expect(passOnlyComp.failed).toBe(0);
    // Strict truthful assertion (TEST-05): failure-lifecycle `ambiguous` MUST be 0 when component has 0 failures!
    expect(passOnlyComp.ambiguous).toBe(0);
  });

  // --------------------------------------------------------------------------
  // PD-DI-16 / PD-DI-22 — TEST-01 REGRESSION TEST (UNWEAKENED!)
  // Models RP 5.15.6's REAL row-capped `historyDepth` AND `filter.eq.id` behavior.
  // Duplicate-ID pair across 8 runs = 16 rows. Querying Evidence Inspector on the
  // FIRST duplicate sibling in run #8 MUST NOT falsely report:
  //   - Run #8 as PASS (it has a FAILED duplicate sibling in Run #8!)
  //   - Run #2 as single-record FAILED/PASS (row cap sliced the pair in half!)
  //   - Run #1 as ABSENT (row cap dropped run #1!)
  // --------------------------------------------------------------------------
  it('PD-DI-16/22 [TEST-01]: duplicate testCaseId across 8 runs preserves AMBIGUOUS across every run without row-cap or anchor-sibling falsification', async () => {
    const rp = await bootRp();
    const attrs = [{ key: 'env', value: 'sit' }, { key: 'suite', value: 'regression' }, { key: 'stream', value: 'dup-hist' }];
    const launches: FakeRpLaunch[] = [];
    const items: FakeRpItem[] = [];
    const dupId = 'eng-dup-pair';
    const dupHash = javaHash32(dupId);

    for (let r = 1; r <= 8; r++) {
      const lid = 4000 + r;
      const day = String(19 + r).padStart(2, '0');
      launches.push(makeLaunch(lid, `run-${r}`, `2026-11-${day}T04:00:00.000Z`, `2026-11-${day}T04:10:00.000Z`, 'FAILED', { passed: 1, failed: 1, skipped: 0 }, attrs));
      // First sibling (lower itemId): USD PASSED; Second sibling (higher itemId): EUR FAILED
      items.push(makeItem({
        id: lid * 10 + 1, launchId: lid, name: 'Dup param [USD]', status: 'PASSED',
        testCaseId: dupId, testCaseHash: dupHash, parameters: [{ key: 'ccy', value: 'USD' }],
      }));
      items.push(makeItem({
        id: lid * 10 + 2, launchId: lid, name: 'Dup param [EUR]', status: 'FAILED',
        testCaseId: dupId, testCaseHash: dupHash, parameters: [{ key: 'ccy', value: 'EUR' }], issue: { issueType: 'ti001' },
      }));
    }
    rp.launchesByProject.set('proj_alpha', launches);
    rp.itemsByProject.set('proj_alpha', items);

    const svc = createService(rp);
    // Open Evidence Inspector on the FIRST duplicate sibling in run #8 (40081, PASSED) — exactly what Compare does!
    const evFirst = await svc.getItemEvidence('tok-eng', 'proj_alpha', 40081, { launchId: 4008 });
    expect(evFirst.ambiguousLaunchRecords).toHaveLength(2);
    expect(evFirst.history).toHaveLength(8);
    // Strict truthful assertion (NEVER weakened!): every one of the 8 runs had 2 records -> ALL 8 must be AMBIGUOUS!
    for (const h of evFirst.history) {
      expect(h.status, `Launch #${h.launchId} in dup-pair history was falsified as ${h.status}`).toBe('AMBIGUOUS');
      expect(h.records.length, `Launch #${h.launchId} preserved records count`).toBe(2);
    }
  });

  // --------------------------------------------------------------------------
  // PD-DI-20, PD-DI-26, PD-DI-27:
  // Multi-run cohort lifecycle (reintroduced, persistent, anchor cutoff),
  // retry-recovered vs retry-exhausted, first-attempt vs final pass rate,
  // wall-clock vs final vs cumulative duration & retry overhead.
  // --------------------------------------------------------------------------
  it('PD-DI-20/26/27: classifies reintroduced & persistent failures respecting anchor cutoff, and reconciles retry-recovered, retry-exhausted, and duration metrics', async () => {
    const rp = await bootRp();
    const attrs = [{ key: 'env', value: 'sit' }, { key: 'suite', value: 'regression' }, { key: 'stream', value: 'multi' }];
    const launches: FakeRpLaunch[] = [];
    const items: FakeRpItem[] = [];

    // 6 runs (L1..L6):
    // - tc-reintro: FAIL in L1, PASS in L2..L5, FAIL in L6 -> reintroduced in L6 (and PASS when anchored at L5!)
    // - tc-persist: FAIL in L1..L6 -> persistent_failure with streak 6 at L6 (and streak 5 at L5!)
    // - tc-retry-rec: PASSED in L6 with 1 FAILED retry (10s prior + 5s final = 15s cumulative, 10s overhead)
    // - tc-retry-exh: FAILED in L6 with 2 FAILED retries (6s + 6s prior + 8s final = 20s cumulative, 12s overhead)
    // - tc-flaky: alternates P/F/P/F/P/F across L1..L6 (5 transitions)
    for (let r = 1; r <= 6; r++) {
      const lid = 5000 + r;
      const day = String(20 + r).padStart(2, '0');
      const reintroStatus = r === 1 || r === 6 ? 'FAILED' : 'PASSED';
      const flakyStatus = r % 2 === 1 ? 'PASSED' : 'FAILED';
      const passedCount = (reintroStatus === 'PASSED' ? 1 : 0) + 1 + (flakyStatus === 'PASSED' ? 1 : 0);
      const failedCount = 5 - passedCount;
      // Wall clock = 120s (2m)
      launches.push(makeLaunch(lid, `m-r${r}`, `2026-11-${day}T04:00:00.000Z`, `2026-11-${day}T04:02:00.000Z`, 'FAILED', { passed: passedCount, failed: failedCount, skipped: 0 }, attrs));

      items.push(makeItem({
        id: lid * 10 + 1, launchId: lid, name: 'Reintro case', status: reintroStatus, testCaseId: 'tc-reintro',
        startTime: `2026-11-${day}T04:00:00.000Z`, endTime: `2026-11-${day}T04:00:04.000Z`,
        issue: reintroStatus === 'FAILED' ? { issueType: 'pb001' } : undefined,
      }));
      items.push(makeItem({
        id: lid * 10 + 2, launchId: lid, name: 'Persist case', status: 'FAILED', testCaseId: 'tc-persist',
        startTime: `2026-11-${day}T04:00:10.000Z`, endTime: `2026-11-${day}T04:00:14.000Z`,
        issue: { issueType: 'si001' },
      }));
      items.push(makeItem({
        id: lid * 10 + 3, launchId: lid, name: 'Retry recovered case', status: 'PASSED', testCaseId: 'tc-retry-rec',
        startTime: `2026-11-${day}T04:00:30.000Z`, endTime: `2026-11-${day}T04:00:35.000Z`,
        retries: r === 6 ? [{ id: 991, status: 'FAILED', startTime: `2026-11-${day}T04:00:15.000Z`, endTime: `2026-11-${day}T04:00:25.000Z` }] : [],
      }));
      items.push(makeItem({
        id: lid * 10 + 4, launchId: lid, name: 'Retry exhausted case', status: 'FAILED', testCaseId: 'tc-retry-exh',
        startTime: `2026-11-${day}T04:00:50.000Z`, endTime: `2026-11-${day}T04:00:58.000Z`,
        issue: { issueType: 'ti001' },
        retries: r === 6
          ? [
              { id: 992, status: 'FAILED', startTime: `2026-11-${day}T04:00:36.000Z`, endTime: `2026-11-${day}T04:00:42.000Z` },
              { id: 993, status: 'FAILED', startTime: `2026-11-${day}T04:00:43.000Z`, endTime: `2026-11-${day}T04:00:49.000Z` },
            ]
          : [],
      }));
      items.push(makeItem({
        id: lid * 10 + 5, launchId: lid, name: 'Flaky case', status: flakyStatus, testCaseId: 'tc-flaky',
        startTime: `2026-11-${day}T04:01:00.000Z`, endTime: `2026-11-${day}T04:01:05.000Z`,
        issue: flakyStatus === 'FAILED' ? { issueType: 'ab001' } : undefined,
      }));
    }

    rp.launchesByProject.set('proj_alpha', launches);
    rp.itemsByProject.set('proj_alpha', items);
    const svc = createService(rp);

    // At L6 (5006): tc-reintro is reintroduced, tc-persist has consecutiveFailures=6
    const l6 = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 5006);
    expect(l6.items.find((i) => i.testCaseId === 'tc-reintro')?.lifecycle).toBe('reintroduced');
    const persistL6 = l6.items.find((i) => i.testCaseId === 'tc-persist')!;
    expect(persistL6.lifecycle).toBe('persistent');
    expect(persistL6.consecutiveFailures).toBe(6);

    // PD-DI-20 anchor cutoff: At L5 (5005), history MUST stop at L5 (streak = 5, never contaminated by L6!)
    const l5 = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 5005);
    const persistL5 = l5.items.find((i) => i.testCaseId === 'tc-persist')!;
    expect(persistL5.consecutiveFailures).toBe(5);
    expect(persistL5.history.every((c) => c.launchId <= 5005)).toBe(true);

    // PD-DI-26 & PD-DI-27: Exact retry & duration decomposition on L6
    // Final durations: 4s + 4s + 5s + 8s + 5s = 26s (26,000ms)
    // Retry overhead: 10s (tc-retry-rec) + 12s (tc-retry-exh) = 22s (22,000ms)
    // Cumulative duration: 26s + 22s = 48s (48,000ms); wall clock = 120,000ms
    expect(l6.retrySummary.retriedCases).toBe(2);
    expect(l6.retrySummary.retryRecovered).toBe(1);
    expect(l6.retrySummary.retryExhausted).toBe(1);
    expect(l6.retrySummary.firstAttemptPassed).toBe(0); // only tc-retry-rec passed finally, and its first attempt failed!
    expect(l6.retrySummary.firstAttemptPassRate).toBeCloseTo(0, 6);
    expect(l6.retrySummary.finalPassRate).toBeCloseTo(1 / 5, 6);
    expect(l6.retrySummary.sumFinalAttemptMs).toBe(26_000);
    expect(l6.retrySummary.totalRetryOverheadMs).toBe(22_000);
    expect(l6.retrySummary.sumCumulativeAttemptMs).toBe(48_000);
    expect(l6.launch.wallClockDurationMs).toBe(120_000);

    // Stability L3 analytics on L1..L6:
    const stab = await svc.getStability('tok-eng', 'proj_alpha', { launchIds: [5001, 5002, 5003, 5004, 5005, 5006] });
    expect(stab.cases.filter((c) => c.isFlakyCandidate)).toHaveLength(2); // tc-flaky (5 flips) + tc-reintro (2 flips)
    expect(stab.cases.filter((c) => c.anchorRetryRecovered)).toHaveLength(1);
    expect(stab.cases.filter((c) => c.anchorRetryExhausted)).toHaveLength(1);
    const l6Point = stab.launchDurations.find((p) => p.launchId === 5006)!;
    expect(l6Point.sumFinalAttemptMs).toBe(26_000);
    expect(l6Point.sumCumulativeAttemptMs).toBe(48_000);
    expect(l6Point.retryOverheadMs).toBe(22_000);
  });

  // --------------------------------------------------------------------------
  // PD-DI-23, PD-DI-24, PD-DI-25:
  // Multi-valued attribute overlap non-inflation, 0-attribute graceful fallback to
  // __SUITE__, and launch-level `tier:gold` NEVER leaking into item-level `tier:core`.
  // --------------------------------------------------------------------------
  it('PD-DI-23/24/25: handles overlapping multi-valued attributes honestly, degrades 0-attr launches to __SUITE__, and never leaks launch-level tier into item tier', async () => {
    const rp = await bootRp();
    // Launch 6001: has launch-level `tier:gold` + 4 items (1 overlapping component, 1 unattributed, 2 item `tier:core`)
    // Launch 6002: has ZERO item attributes (metadata-poor governed project pattern)
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(6001, 'attr-test', '2026-11-27T04:00:00.000Z', '2026-11-27T04:05:00.000Z', 'PASSED', { passed: 4, failed: 0, skipped: 0 }, [
        { key: 'env', value: 'sit' }, { key: 'suite', value: 'reg' }, { key: 'stream', value: 'attrs' }, { key: 'tier', value: 'gold' },
      ]),
      makeLaunch(6002, 'no-attr-test', '2026-11-27T05:00:00.000Z', '2026-11-27T05:05:00.000Z', 'PASSED', { passed: 2, failed: 0, skipped: 0 }, [
        { key: 'env', value: 'uat' }, { key: 'suite', value: 'smoke' }, { key: 'stream', value: 'bare' },
      ]),
    ]);

    rp.itemsByProject.set('proj_alpha', [
      makeItem({
        id: 6101, launchId: 6001, name: 'Overlap item', status: 'PASSED', testCaseId: 'ov-1',
        attributes: [{ key: 'component', value: 'comp-x' }, { key: 'component', value: 'comp-y' }, { key: 'tier', value: 'core' }],
      }),
      makeItem({
        id: 6102, launchId: 6001, name: 'Single comp item', status: 'PASSED', testCaseId: 'ov-2',
        attributes: [{ key: 'component', value: 'comp-x' }, { key: 'tier', value: 'core' }],
      }),
      makeItem({
        id: 6103, launchId: 6001, name: 'Single comp item 2', status: 'PASSED', testCaseId: 'ov-3',
        attributes: [{ key: 'component', value: 'comp-y' }],
      }),
      makeItem({
        id: 6104, launchId: 6001, name: 'Unattributed item', status: 'PASSED', testCaseId: 'ov-4',
        attributes: [],
      }),
      // Bare launch items (no item attributes, only suite pathNames)
      makeItem({
        id: 6201, launchId: 6002, name: 'Bare test 1', status: 'PASSED', testCaseId: 'bare-1',
        attributes: [], pathNames: { itemPaths: [{ id: 90, name: 'SettlementSuite' }] },
      }),
      makeItem({
        id: 6202, launchId: 6002, name: 'Bare test 2', status: 'PASSED', testCaseId: 'bare-2',
        attributes: [], pathNames: { itemPaths: [{ id: 91, name: 'ClearingSuite' }] },
      }),
    ]);

    const svc = createService(rp);
    const a1 = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 6001);

    // PD-DI-23: 4 total leaves, 3 distinct attributed, 4 bucket memberships (overlap=1), 1 unattributed
    const compGrp = a1.groupsByDimension.component;
    expect(compGrp.totalDistinct).toBe(4);
    expect(compGrp.distinctAttributed).toBe(3);
    expect(compGrp.distinctUnattributed).toBe(1);
    expect(compGrp.overlappingItems).toBe(1);
    expect(compGrp.bucketSum).toBe(4); // 2 in comp-x + 2 in comp-y

    // PD-DI-25: Launch-level `tier:gold` MUST NOT leak into item-level `tier` dimension!
    const tierGrp = a1.groupsByDimension.tier;
    expect(tierGrp.rows.some((r) => r.key === 'gold')).toBe(false);
    expect(tierGrp.rows.find((r) => r.key === 'core')?.total).toBe(2);
    expect(tierGrp.distinctUnattributed).toBe(2);

    // PD-DI-24: 0 item attributes degrade cleanly to __SUITE__
    const a2 = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 6002);
    expect(a2.defaultGroupBy).toBe('__SUITE__');
    expect(a2.dimensions.filter((d) => d.key !== '__SUITE__')).toHaveLength(0);
    expect(a2.groupsByDimension.__SUITE__.rows.map((r) => r.label).sort()).toEqual(['ClearingSuite', 'SettlementSuite']);
  });

  // --------------------------------------------------------------------------
  // PD-DI-29: Partial pagination failure & duplicate page IDs NEVER return
  // `paginationComplete: true` and are NEVER cached as complete!
  // --------------------------------------------------------------------------
  it('PD-DI-29: marks truncated/failed multi-page item fetch as incomplete and never caches partial snapshot as complete', async () => {
    const rp = await bootRp();
    const attrs = [{ key: 'env', value: 'perf' }, { key: 'suite', value: 'scale' }, { key: 'stream', value: 'big' }];
    // 350 items -> 2 pages (300 + 50)
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(7001, 'big-run', '2026-11-27T04:00:00.000Z', '2026-11-27T04:20:00.000Z', 'PASSED', { passed: 350, failed: 0, skipped: 0 }, attrs),
    ]);
    const bigItems: FakeRpItem[] = [];
    for (let i = 1; i <= 350; i++) {
      bigItems.push(makeItem({ id: 70000 + i, launchId: 7001, name: `Scale ${i}`, status: 'PASSED', testCaseId: `sc-${i}` }));
    }
    rp.itemsByProject.set('proj_alpha', bigItems);

    // 1) Inject silent empty-page truncation on page 2 (HTTP 200 content: [] while totalPages=2)
    rp.itemPageFaults.set(7001, { truncateAfterPage: 1 });

    const svc = createService(rp);
    const partial = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 7001);
    expect(partial.reconciliation.paginationComplete).toBe(false);
    expect(partial.items.length).toBeLessThan(350);
    expect(partial.warnings.length).toBeGreaterThan(0);

    // 2) Inject HTTP 503 on page 2 -> must fail closed (reject) rather than returning partial as complete!
    rp.itemPageFaults.set(7001, { httpStatusOnPage: { page: 2, status: 503 } });
    await expect(svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 7001)).rejects.toThrow(/503/);

    // 3) Clear the fault: next request WITHOUT refresh MUST re-fetch (proving partial was NOT cached!) and get all 350!
    rp.itemPageFaults.delete(7001);
    const full = await svc.getLaunchAnalysis('tok-eng', 'proj_alpha', 7001);
    expect(full.reconciliation.paginationComplete).toBe(true);
    expect(full.items).toHaveLength(350);
  });

  // --------------------------------------------------------------------------
  // PD-DI-32 & PD-DI-33:
  // Viewer isolation, ADMIN_SEE_ALL_PROJECTS=false fail-closed 403, mid-session
  // 403 revocation evicting cache, zero token leakage in logs, and `?refresh=1`
  // refreshing mutable defect classifications + newly added custom subtypes.
  // --------------------------------------------------------------------------
  it('PD-DI-32/33: enforces fail-closed 401/403 (including ADMIN_SEE_ALL=false), evicts cache on revocation, never logs tokens, and refreshes mutable defects on ?refresh=1', async () => {
    const rp = await bootRp();
    const attrs = [{ key: 'env', value: 'sit' }, { key: 'suite', value: 'reg' }, { key: 'stream', value: 'sec' }];
    rp.launchesByProject.set('proj_alpha', [
      makeLaunch(8001, 'sec-run', '2026-11-27T04:00:00.000Z', '2026-11-27T04:05:00.000Z', 'FAILED', { passed: 1, failed: 1, skipped: 0 }, attrs),
    ]);
    rp.itemsByProject.set('proj_alpha', [
      makeItem({ id: 8101, launchId: 8001, name: 'Pass item', status: 'PASSED', testCaseId: 's-1' }),
      makeItem({ id: 8102, launchId: 8001, name: 'Fail item', status: 'FAILED', testCaseId: 's-2', issue: { issueType: 'ti001' } }),
    ]);

    const logs: Record<string, unknown>[] = [];
    const client = new ReportPortalClient({ upstreamOrigin: rp.origin, apiBasePath: '/api', timeoutMs: 4000 });
    const pfService = new PortfolioService({ config: EMPTY_PORTFOLIO_CONFIG, client, rpPublicUiUrl: 'http://rp-test.local', adminSeeAll: false });
    const pjService = new ProjectQualityService({ config: EMPTY_PORTFOLIO_CONFIG, client, rpPublicUiUrl: 'http://rp-test.local', adminSeeAll: false, cacheTtlMs: 60_000 });
    const staticDir = mkdtempSync(join(tmpdir(), 'rp-di-static-'));
    tempDirs.push(staticDir);
    writeFileSync(join(staticDir, 'index.html'), '<!doctype html><html><body>ok</body></html>', 'utf8');

    const httpServer = createPortfolioServer({
      service: pfService,
      projectService: pjService,
      staticDir,
      rpPublicUiUrl: 'http://rp-test.local',
      logger: (e) => logs.push(e),
    });
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    activeServers.push({ stop: () => new Promise<void>((resolve) => httpServer.close(() => resolve())) });
    const addr = httpServer.address();
    const bffOrigin = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

    // 1) Missing token -> 401 + Cache-Control: private, no-store
    const r401 = await fetch(`${bffOrigin}/portfolio/api/projects/proj_alpha/overview`);
    expect(r401.status).toBe(401);
    expect(r401.headers.get('cache-control')).toBe('private, no-store');

    // 2) Unassigned USER -> 403
    const r403User = await fetch(`${bffOrigin}/portfolio/api/projects/proj_alpha/overview`, { headers: { Authorization: 'Bearer tok-other' } });
    expect(r403User.status).toBe(403);

    // 3) ADMINISTRATOR unassigned to proj_alpha with ADMIN_SEE_ALL_PROJECTS=false -> 403 fail-closed!
    const r403Admin = await fetch(`${bffOrigin}/portfolio/api/projects/proj_alpha/overview`, { headers: { Authorization: 'Bearer tok-admin' } });
    expect(r403Admin.status).toBe(403);

    // 4) Authorized user loads L2 analysis (populates cache: item 8102 is TI)
    const r200a = await fetch(`${bffOrigin}/portfolio/api/projects/proj_alpha/launches/8001/analysis`, { headers: { Authorization: 'Bearer tok-eng' } });
    expect(r200a.status).toBe(200);
    expect(r200a.headers.get('cache-control')).toBe('private, no-store');
    const aBefore = (await r200a.json()) as { failedTriage: { toInvestigateCount: number; bySubtype: Array<{ locator: string }> } };
    expect(aBefore.failedTriage.toInvestigateCount).toBe(1);

    // 5) PD-DI-33: Mutate defect classification in RP to a brand-new custom subtype (`pb_new99`), verify `?refresh=1` bypasses cache!
    const updatedSubs = defaultRpSubtypes();
    updatedSubs.PRODUCT_BUG.push({ locator: 'pb_new99', typeRef: 'PRODUCT_BUG', longName: 'Fresh Subtype', shortName: 'FS', color: '#990000' });
    rp.subtypesByProject.set('proj_alpha', updatedSubs);
    rp.itemsByProject.get('proj_alpha')![1].issue = { issueType: 'pb_new99' };

    const r200Ref = await fetch(`${bffOrigin}/portfolio/api/projects/proj_alpha/launches/8001/analysis?refresh=1`, { headers: { Authorization: 'Bearer tok-eng' } });
    expect(r200Ref.status).toBe(200);
    const aAfter = (await r200Ref.json()) as { failedTriage: { toInvestigateCount: number; bySubtype: Array<{ locator: string; shortName: string }> } };
    expect(aAfter.failedTriage.toInvestigateCount).toBe(0);
    expect(aAfter.failedTriage.bySubtype.some((s) => s.locator === 'pb_new99' && s.shortName === 'FS')).toBe(true);

    // 6) Mid-session revocation: remove proj_alpha from eng_user -> immediate 403 (never returns cached snapshot!)
    delete rp.users.get('tok-eng')!.assignedProjects.proj_alpha;
    const rRevoked = await fetch(`${bffOrigin}/portfolio/api/projects/proj_alpha/launches/8001/analysis`, { headers: { Authorization: 'Bearer tok-eng' } });
    expect(rRevoked.status).toBe(403);

    // 7) Zero raw Bearer tokens anywhere in structured server logs!
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain('tok-eng');
    expect(serializedLogs).not.toContain('tok-other');
    expect(serializedLogs).not.toContain('tok-admin');
  });

  // --------------------------------------------------------------------------
  // PD-DI-09 & PD-DI-34:
  // Governed project cadence gaps + exact Portfolio <-> Project Quality parity
  // (including INTERRUPTED and overdue streams!).
  // --------------------------------------------------------------------------
  it('PD-DI-09/34: preserves exact Portfolio <-> Project Quality governance parity and expected cadence gap detection', async () => {
    const rp = await bootRp();
    const now = () => new Date('2026-11-28T06:00:00.000Z');
    const governedConfig: PortfolioConfig = {
      department: 'Governed Parity Test',
      streams: [
        {
          id: 'clearing-eod-batch-preprod',
          project: 'clearing',
          team: 'Post-Trade',
          name: 'EOD clearing batch',
          environment: 'Pre-Prod',
          match: { env: 'preprod', suite: 'eod' },
          excludeRunTypes: ['debug', 'adhoc', 'rerun'],
          scopeKey: 'pf.scope',
          cadenceMinutes: 1440,
          graceMinutes: 120,
          criticalPassRate: 0.9,
          attentionDropPp: 2.0,
          scopeTolerance: 0.1,
        },
        {
          id: 'ccd-regression-sit',
          project: 'clearing',
          team: 'Post-Trade',
          name: 'CCD regression',
          environment: 'SIT',
          match: { env: 'sit', suite: 'ccd' },
          excludeRunTypes: ['debug', 'adhoc', 'rerun'],
          scopeKey: 'pf.scope',
          cadenceMinutes: 1440,
          graceMinutes: 120,
          criticalPassRate: 0.9,
          attentionDropPp: 2.0,
          scopeTolerance: 0.1,
        },
      ],
    };

    // clearing-eod-batch-preprod: #9001 PASSED (Nov 25), #9002 INTERRUPTED (Nov 26 — overdue on Nov 28 AND interrupted!)
    // ccd-regression-sit: #9011 PASSED (Nov 24), GAP on Nov 25, #9012 FAILED 80% (Nov 27 — within 26h of Nov 28 06:00!)
    rp.launchesByProject.set('clearing', [
      makeLaunch(9001, 'eod-r1', '2026-11-25T02:00:00.000Z', '2026-11-25T02:10:00.000Z', 'PASSED', { passed: 20, failed: 0, skipped: 0 }, [{ key: 'env', value: 'preprod' }, { key: 'suite', value: 'eod' }]),
      makeLaunch(9002, 'eod-r2', '2026-11-26T02:00:00.000Z', '2026-11-26T02:04:00.000Z', 'INTERRUPTED', { passed: 8, failed: 0, skipped: 0 }, [{ key: 'env', value: 'preprod' }, { key: 'suite', value: 'eod' }]),
      makeLaunch(9011, 'ccd-r1', '2026-11-24T04:00:00.000Z', '2026-11-24T04:10:00.000Z', 'PASSED', { passed: 20, failed: 0, skipped: 0 }, [{ key: 'env', value: 'sit' }, { key: 'suite', value: 'ccd' }]),
      makeLaunch(9012, 'ccd-r2', '2026-11-27T12:00:00.000Z', '2026-11-27T12:10:00.000Z', 'FAILED', { passed: 16, failed: 4, skipped: 0 }, [{ key: 'env', value: 'sit' }, { key: 'suite', value: 'ccd' }]),
    ]);

    const client = new ReportPortalClient({ upstreamOrigin: rp.origin, apiBasePath: '/api', timeoutMs: 4000 });
    const pfSvc = new PortfolioService({ config: governedConfig, client, rpPublicUiUrl: 'http://rp-test.local', now });
    const pjSvc = new ProjectQualityService({ config: governedConfig, client, rpPublicUiUrl: 'http://rp-test.local', now });

    const pf = await pfSvc.getOverview('tok-eng');
    const pj = await pjSvc.getProjectOverview('tok-eng', 'clearing');

    expect(pj.governance.configured).toBe(true);
    // PD-DI-09: multi-day gap detected between Nov 24 (#9011) and Nov 27 (#9012) on 26h governed cadence
    expect((pj.gapsByScope['stream:ccd-regression-sit'] ?? []).length).toBeGreaterThanOrEqual(1);

    // PD-DI-34: Exact parity on every governed stream between Portfolio and Project Quality!
    for (const ps of pf.streams) {
      const gj = pj.governance.streams.find((g) => g.streamId === ps.config.id);
      expect(gj).toBeDefined();
      expect(gj!.latestLaunchId).toBe(ps.latest?.launchId ?? null);
      expect(gj!.latestStatus).toBe(ps.latest?.status ?? null);
      expect(gj!.latestPassRate).toBe(ps.latest?.passRate ?? null);
    }
    const eodParity = pj.governance.streams.find((g) => g.streamId === 'clearing-eod-batch-preprod')!;
    expect(eodParity.executionSignal).toBe('interrupted');
    expect(eodParity.latestStatus).toBe('INTERRUPTED');
    expect(eodParity.reportingCoverage).toBe('overdue');
  });

  // --------------------------------------------------------------------------
  // 0.4.3 Stabilization — ST-01: Launch-heavy bounded retrieval, exact launch-name
  // fallback scopes (`name:<exactName>`), and heterogeneous `obs:all` delta refusal.
  // --------------------------------------------------------------------------
  it('ST-01 (0.4.3): discloses bounded launch retrieval (totalAvailableLaunches), builds exact repeated launch-name scopes without speculative regex, and withholds official delta across differing names in obs:all', async () => {
    const rp = await bootRp();
    // Seed 450 unattributed launches (> 4 pages × 100 = 400 cap) in proj_alpha:
    // - 2 exact repeated names: 'Trial 2.0.2 · UI' (×2) and 'Nightly Smoke' (×2)
    // - 446 distinct similar-prefix names 'ci-pr-run-001' .. 'ci-pr-run-446' (MUST NOT be speculatively grouped by regex!)
    const heavyLaunches: FakeRpLaunch[] = [];
    const baseTs = Date.parse('2026-11-28T00:00:00.000Z');
    // Put the newest launches first (ids 10450 down to 10001)
    for (let idx = 1; idx <= 450; idx++) {
      const id = 10000 + idx;
      let name = `ci-pr-run-${String(idx).padStart(3, '0')}`;
      if (idx === 449 || idx === 448) name = 'Trial 2.0.2 · UI';
      if (idx === 447 || idx === 446) name = 'Nightly Smoke';
      const endMs = baseTs - (450 - idx) * 3600_000; // 1h apart
      const startIso = new Date(endMs - 60_000).toISOString();
      const endIso = new Date(endMs).toISOString();
      heavyLaunches.push(
        makeLaunch(id, name, startIso, endIso, idx % 5 === 0 ? 'FAILED' : 'PASSED', { passed: idx % 5 === 0 ? 9 : 10, failed: idx % 5 === 0 ? 1 : 0, skipped: 0 }, []),
      );
    }
    rp.launchesByProject.set('proj_alpha', heavyLaunches);
    // Seed items for the two newest differing-name launches (#10450 and #10449) AND the exact-name pair (#10448 and #10449)
    const items: FakeRpItem[] = [];
    for (const lid of [10448, 10449, 10450]) {
      for (let i = 1; i <= 10; i++) {
        items.push(makeItem({
          id: lid * 100 + i,
          launchId: lid,
          name: `Case ${i}`,
          status: lid === 10450 && i === 10 ? 'FAILED' : 'PASSED',
          testCaseId: `heavy-${i}`,
          issue: lid === 10450 && i === 10 ? { issueType: 'ti001' } : undefined,
        }));
      }
    }
    rp.itemsByProject.set('proj_alpha', items);

    const svc = createService(rp);
    const ov = await svc.getProjectOverview('tok-eng', 'proj_alpha');

    // 1) Bounded scan honestly disclosed with exact totalAvailableLaunches = 450
    expect(ov.scanIncomplete).toBe(true);
    expect(ov.totalAvailableLaunches).toBe(450);
    expect(ov.launches.length).toBe(400);
    expect(ov.warnings.some((w) => w.includes('450'))).toBe(true);

    // 2) Exact repeated launch-name fallback scopes ONLY (never speculative regex grouping of ci-pr-run-*)
    const obsAll = ov.scopes.find((s) => s.id === 'obs:all');
    expect(obsAll).toBeDefined();
    expect(obsAll!.heterogeneous).toBe(true);
    const nameScopes = ov.scopes.filter((s) => s.id.startsWith('name:'));
    expect(nameScopes.map((s) => s.id).sort()).toEqual(['name:Nightly Smoke', 'name:Trial 2.0.2 · UI']);
    expect(nameScopes.every((s) => s.qualifiedCount === 2 && !s.heterogeneous)).toBe(true);
    expect(ov.scopes.some((s) => s.id.includes('ci-pr-run'))).toBe(false);

    // 3) Comparing two differing-name launches in heterogeneous `obs:all` (#10449 vs #10450) MUST withhold official delta!
    const heteroCmp = await svc.compareLaunches('tok-eng', 'proj_alpha', 10449, 10450);
    expect(heteroCmp.eligibility.allowOfficialDelta).toBe(false);
    expect(heteroCmp.eligibility.officialDeltaPp).toBeNull();
    expect(heteroCmp.eligibility.status).toBe('ineligible');

    // 4) Comparing exact same-name repeated launches (#10448 vs #10449, both 'Trial 2.0.2 · UI') IS eligible!
    const exactNameCmp = await svc.compareLaunches('tok-eng', 'proj_alpha', 10448, 10449);
    expect(exactNameCmp.eligibility.allowOfficialDelta).toBe(true);
    expect(exactNameCmp.eligibility.officialDeltaPp).toBe(0);
  });
});
