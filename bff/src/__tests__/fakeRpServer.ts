/**
 * Real in-process HTTP fake ReportPortal 5.15.6 server for BFF integration and browser tests.
 *
 * Supports:
 * - GET /api/info
 * - GET /api/users (token -> viewer identity & assignedProjects)
 * - GET /api/v1/{project}/launch (AND compositeAttribute filter, status filter, endTime/startTime sort, 1-based pagination)
 * - Fault injection: per-project status overrides (503, 403, 401, 302 redirect), artificial delay (timeout),
 *   and custom raw page content (for malformed JSON or tie-boundary testing).
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export interface FakeUser {
  token: string;
  userId: string;
  fullName?: string;
  userRole?: string;
  assignedProjects: Record<string, { projectId: number; projectRole: string; entryType: string }>;
}

export interface FakeFault {
  status?: number;
  redirectTo?: string;
  delayMs?: number;
  rawBody?: string;
}

export class FakeReportPortalServer {
  private server: Server | null = null;
  public port = 0;
  public version = '5.15.6';
  public users = new Map<string, FakeUser>();
  public launchesByProject = new Map<string, Record<string, unknown>[]>();
  public projectFaults = new Map<string, FakeFault>();
  public usersFault: FakeFault | null = null;
  public requests: { method: string; path: string; query: string; auth: string | undefined }[] = [];

  get origin(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  addUser(user: FakeUser): void {
    this.users.set(user.token, user);
  }

  setLaunches(project: string, launches: Record<string, unknown>[]): void {
    this.launchesByProject.set(project, launches);
  }

  private async applyFault(res: ServerResponse, fault: FakeFault): Promise<boolean> {
    if (fault.delayMs) {
      await new Promise((r) => setTimeout(r, fault.delayMs));
    }
    if (fault.redirectTo) {
      res.writeHead(fault.status ?? 302, { Location: fault.redirectTo });
      res.end();
      return true;
    }
    if (fault.rawBody !== undefined) {
      res.writeHead(fault.status ?? 200, { 'Content-Type': 'application/json' });
      res.end(fault.rawBody);
      return true;
    }
    if (fault.status) {
      res.writeHead(fault.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ errorCode: fault.status * 10, message: `Simulated upstream ${fault.status}` }));
      return true;
    }
    return false;
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    const data = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
    res.end(data);
  }

  private authenticate(req: IncomingMessage): FakeUser | null {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return null;
    const token = auth.slice('Bearer '.length).trim();
    return this.users.get(token) ?? null;
  }

  async start(): Promise<void> {
    this.server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      this.requests.push({
        method: req.method ?? 'GET',
        path: url.pathname,
        query: url.search,
        auth: req.headers.authorization,
      });

      if (url.pathname === '/api/info') {
        this.sendJson(res, 200, { build: { name: 'API Service', version: this.version } });
        return;
      }

      if (url.pathname === '/api/users') {
        if (this.usersFault && (await this.applyFault(res, this.usersFault))) return;
        const user = this.authenticate(req);
        if (!user) {
          this.sendJson(res, 401, { error: 'unauthorized' });
          return;
        }
        this.sendJson(res, 200, {
          userId: user.userId,
          fullName: user.fullName ?? user.userId,
          userRole: user.userRole ?? 'USER',
          assignedProjects: user.assignedProjects,
        });
        return;
      }

      const launchMatch = /^\/api\/v1\/([^/]+)\/launch$/.exec(url.pathname);
      if (launchMatch) {
        const project = decodeURIComponent(launchMatch[1]);
        const fault = this.projectFaults.get(project);
        if (fault && (await this.applyFault(res, fault))) return;

        const user = this.authenticate(req);
        if (!user) {
          this.sendJson(res, 401, { error: 'unauthorized' });
          return;
        }
        const isAdmin = user.userRole === 'ADMINISTRATOR';
        if (!isAdmin && !(project in user.assignedProjects)) {
          this.sendJson(res, 403, { errorCode: 4003, message: 'ACCESS_DENIED' });
          return;
        }

        const rawList = [...(this.launchesByProject.get(project) ?? [])];
        // Native /launch excludes DEBUG mode launches (02_API_DISCOVERY EV19).
        let rows = rawList.filter((l) => String(l.mode ?? 'DEFAULT').toUpperCase() !== 'DEBUG');

        // AND compositeAttribute filter (`filter.has.compositeAttribute=k1:v1,k2:v2`).
        const attrFilter = url.searchParams.get('filter.has.compositeAttribute');
        if (attrFilter) {
          const required = attrFilter
            .split(',')
            .filter(Boolean)
            .map((pair) => {
              const i = pair.indexOf(':');
              return i >= 0 ? [pair.slice(0, i), pair.slice(i + 1)] : [undefined, pair];
            });
          rows = rows.filter((l) => {
            const list = (Array.isArray(l.attributes) ? l.attributes : []) as { key?: string; value?: string }[];
            return required.every(([k, v]) => list.some((a) => (k ? a.key === k && a.value === v : a.value === v)));
          });
        }

        const statusFilter = url.searchParams.get('filter.eq.status');
        if (statusFilter) {
          rows = rows.filter((l) => String(l.status ?? '').toUpperCase() === statusFilter.toUpperCase());
        }

        const sort = url.searchParams.get('page.sort');
        if (sort === 'endTime,DESC') {
          // Deliberately sort ONLY by endTime descending (like RP) to test tie-boundary handling!
          rows.sort((a, b) => new Date(String(b.endTime ?? 0)).getTime() - new Date(String(a.endTime ?? 0)).getTime());
        } else if (sort === 'startTime,DESC') {
          rows.sort((a, b) => new Date(String(b.startTime ?? 0)).getTime() - new Date(String(a.startTime ?? 0)).getTime());
        }

        const page = Math.max(1, Number(url.searchParams.get('page.page') ?? '1'));
        const size = Math.max(1, Number(url.searchParams.get('page.size') ?? '20'));
        const totalElements = rows.length;
        const totalPages = Math.ceil(totalElements / size);
        const start = (page - 1) * size;
        const content = rows.slice(start, start + size);

        this.sendJson(res, 200, {
          content,
          page: { number: page, size, totalElements, totalPages },
        });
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

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }
}
