/**
 * Portfolio & Project Quality Intelligence HTTP server:
 * Serves the built React UI under `/portfolio/` and the read-only BFF APIs under `/portfolio/api/*`.
 *
 * Route contract:
 * - GET /portfolio                                         -> 302 Location: /portfolio/
 * - GET /portfolio/healthz                                 -> 200 {"status":"ok"}
 * - GET /portfolio/rp-plugin-manifest.json                 -> 200 REMOTE manifest (Portfolio + Project Quality)
 * - GET /portfolio/api/overview                            -> PortfolioSnapshotDto (unchanged)
 * - GET /portfolio/api/projects/:project/overview          -> ProjectOverviewDto (L1)
 * - GET /portfolio/api/projects/:project/launches/:id/analysis -> LaunchAnalysisDto (L2)
 * - GET /portfolio/api/projects/:project/compare           -> CompareDto (L2)
 * - GET /portfolio/api/projects/:project/items/:id/evidence -> ItemEvidenceDto (L2 on-demand)
 * - GET /portfolio/api/projects/:project/history-matrix    -> HistoryMatrixDto (L3 on-demand)
 * - GET /portfolio/api/projects/:project/stability         -> StabilityDto (L3 on-demand)
 * - GET /portfolio/api/*                                   -> 404 JSON (strictly separated from SPA fallback)
 * - GET /portfolio/*                                       -> static assets + SPA fallback
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { extractBearerToken } from './auth';
import { buildRpRemotePluginManifest } from './manifest';
import type { ProjectQualityService } from './project/service';
import { RpUpstreamError } from './rpClient';
import type { PortfolioService } from './service';

export interface PortfolioServerOptions {
  service: PortfolioService;
  projectService?: ProjectQualityService;
  staticDir: string;
  basePath?: string;
  rpPublicUiUrl?: string;
  logger?: (entry: Record<string, unknown>) => void;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
};

const UI_HTML_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'",
};

function sendJson(res: ServerResponse, status: number, body: unknown, extraHeaders: Record<string, string> = {}): void {
  if (res.writableEnded) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}

function safeStaticFile(rootDir: string, relativePath: string): string | null {
  const cleaned = relativePath.replace(/^\/+/, '');
  const resolvedRoot = resolve(rootDir);
  const candidate = resolve(resolvedRoot, normalize(cleaned));
  if (candidate !== resolvedRoot && !candidate.startsWith(`${resolvedRoot}/`)) return null;
  if (!existsSync(candidate)) return null;
  const st = statSync(candidate);
  return st.isFile() ? candidate : null;
}

function parsePositiveIntParam(raw: string | null | undefined): number | null {
  if (!raw) return null;
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseIntListParam(raw: string | null): number[] {
  if (!raw) return [];
  const out: number[] = [];
  for (const part of raw.split(',')) {
    const n = parsePositiveIntParam(part);
    if (n !== null && !out.includes(n)) out.push(n);
  }
  return out;
}

function handleUpstreamError(
  res: ServerResponse,
  err: unknown,
  finishLog: (status: number, extra?: Record<string, unknown>) => void,
): void {
  if (err instanceof RpUpstreamError) {
    if (err.code === 'aborted') {
      if (!res.writableEnded) res.end();
      finishLog(499, { reason: 'client_aborted' });
      return;
    }
    if (err.code === 'unauthorized') {
      sendJson(
        res,
        401,
        { error: 'unauthorized', message: 'ReportPortal session rejected' },
        { 'Cache-Control': 'private, no-store', Vary: 'Authorization', 'WWW-Authenticate': 'Bearer' },
      );
      finishLog(401, { reason: 'upstream_401' });
      return;
    }
    if (err.code === 'forbidden') {
      sendJson(
        res,
        403,
        { error: 'forbidden', message: 'Viewer is not authorized to access this project' },
        { 'Cache-Control': 'private, no-store', Vary: 'Authorization' },
      );
      finishLog(403, { reason: 'forbidden' });
      return;
    }
    if (err.code === 'http' && (err.httpStatus === 400 || err.httpStatus === 404)) {
      sendJson(
        res,
        err.httpStatus,
        { error: err.httpStatus === 400 ? 'bad_request' : 'not_found', message: err.message },
        { 'Cache-Control': 'private, no-store', Vary: 'Authorization' },
      );
      finishLog(err.httpStatus, { reason: 'client_error' });
      return;
    }
    const status = err.code === 'timeout' ? 504 : 502;
    sendJson(
      res,
      status,
      { error: 'upstream_unavailable', message: 'ReportPortal request failed' },
      { 'Cache-Control': 'private, no-store', Vary: 'Authorization' },
    );
    finishLog(status, { reason: err.code });
    return;
  }
  sendJson(res, 500, { error: 'internal_error', message: 'Quality Intelligence service error' }, { 'Cache-Control': 'private, no-store' });
  finishLog(500);
}

export function createPortfolioServer(opts: PortfolioServerOptions): Server {
  const basePath = (opts.basePath ?? '/portfolio').replace(/\/+$/, '');
  const staticRoot = resolve(opts.staticDir);
  const log = opts.logger ?? ((entry) => process.stdout.write(`${JSON.stringify(entry)}\n`));

  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const startedMs = Date.now();
    const method = req.method ?? 'GET';
    const rawUrl = req.url ?? '/';
    const parsed = new URL(rawUrl, 'http://portfolio.local');
    const pathname = parsed.pathname;

    const finishLog = (status: number, extra: Record<string, unknown> = {}) => {
      log({
        ts: new Date().toISOString(),
        method,
        path: pathname,
        status,
        durationMs: Date.now() - startedMs,
        ...extra,
      });
    };

    if (method !== 'GET' && method !== 'HEAD') {
      sendJson(res, 405, { error: 'method_not_allowed' }, { 'Cache-Control': 'no-store', Allow: 'GET, HEAD' });
      finishLog(405);
      return;
    }

    if (pathname === basePath) {
      res.writeHead(302, {
        ...SECURITY_HEADERS,
        Location: `${basePath}/${parsed.search}`,
        'Cache-Control': 'no-store',
      });
      res.end();
      finishLog(302);
      return;
    }

    if (pathname === `${basePath}/healthz` || pathname === '/healthz') {
      sendJson(res, 200, { status: 'ok' }, { 'Cache-Control': 'no-store' });
      finishLog(200);
      return;
    }

    if (pathname === `${basePath}/rp-plugin-manifest.json`) {
      const hostHeader = req.headers.host;
      const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
      const requestOrigin = hostHeader ? `${proto}://${hostHeader}` : undefined;
      const manifest = buildRpRemotePluginManifest({
        publicUiUrl: opts.rpPublicUiUrl ?? '/ui/',
        basePath,
        requestOrigin,
      });
      sendJson(res, 200, manifest, { 'Cache-Control': 'no-store' });
      finishLog(200);
      return;
    }

    // BFF API routes — strictly separated from SPA fallback.
    if (pathname === `${basePath}/api` || pathname.startsWith(`${basePath}/api/`)) {
      const apiSubpath = pathname.slice(`${basePath}/api`.length);

      // Existing Portfolio Overview endpoint (100% preserved).
      if (apiSubpath === '/overview') {
        const token = extractBearerToken(req.headers.authorization);
        if (!token) {
          sendJson(
            res,
            401,
            { error: 'unauthorized', message: 'Bearer session required' },
            { 'Cache-Control': 'private, no-store', Vary: 'Authorization', 'WWW-Authenticate': 'Bearer' },
          );
          finishLog(401, { reason: 'missing_token' });
          return;
        }

        const refresh = parsed.searchParams.get('refresh') === '1' || parsed.searchParams.get('refresh') === 'true';
        try {
          const dto = await opts.service.getOverview(token, { refresh });
          sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
          finishLog(200, { streams: dto.streams.length, refresh });
        } catch (err) {
          handleUpstreamError(res, err, finishLog);
        }
        return;
      }

      // Project Quality Intelligence routes: /api/projects/:project/*
      const projectRouteMatch = /^\/projects\/([^/]+)\/(.+)$/.exec(apiSubpath);
      if (projectRouteMatch && opts.projectService) {
        const project = decodeURIComponent(projectRouteMatch[1]);
        const tail = projectRouteMatch[2];
        const token = extractBearerToken(req.headers.authorization);
        if (!token) {
          sendJson(
            res,
            401,
            { error: 'unauthorized', message: 'Bearer session required' },
            { 'Cache-Control': 'private, no-store', Vary: 'Authorization', 'WWW-Authenticate': 'Bearer' },
          );
          finishLog(401, { reason: 'missing_token', project });
          return;
        }

        const refresh = parsed.searchParams.get('refresh') === '1' || parsed.searchParams.get('refresh') === 'true';
        const reqAbort = new AbortController();
        const onClose = () => {
          if (!res.writableEnded) reqAbort.abort();
        };
        res.on('close', onClose);

        try {
          // 1. L1: /overview
          if (tail === 'overview') {
            const dto = await opts.projectService.getProjectOverview(token, project, {
              refresh,
              signal: reqAbort.signal,
            });
            sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
            finishLog(200, { project, launches: dto.launches.length, refresh });
            return;
          }

          // 2. L2: /launches/:launchId/analysis
          const analysisMatch = /^launches\/(\d+)\/analysis$/.exec(tail);
          if (analysisMatch) {
            const launchId = parsePositiveIntParam(analysisMatch[1]);
            if (!launchId) {
              sendJson(res, 400, { error: 'bad_request', message: 'Invalid launchId' }, { 'Cache-Control': 'private, no-store' });
              finishLog(400, { project });
              return;
            }
            const rawBase = parsed.searchParams.get('baselineId');
            const baselineId = rawBase === 'none' ? null : parsePositiveIntParam(rawBase) ?? undefined;
            const scopeId = parsed.searchParams.get('scopeId') || undefined;
            const dto = await opts.projectService.getLaunchAnalysis(token, project, launchId, {
              baselineId,
              scopeId,
              refresh,
              signal: reqAbort.signal,
            });
            sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
            finishLog(200, { project, launchId, items: dto.items.length, refresh });
            return;
          }

          // 3. L2: /compare?base=&cand=
          if (tail === 'compare') {
            const baseId = parsePositiveIntParam(parsed.searchParams.get('base'));
            const candId = parsePositiveIntParam(parsed.searchParams.get('cand'));
            if (!baseId || !candId) {
              sendJson(
                res,
                400,
                { error: 'bad_request', message: 'Query parameters base and cand must be positive integers' },
                { 'Cache-Control': 'private, no-store' },
              );
              finishLog(400, { project });
              return;
            }
            const dto = await opts.projectService.compareLaunches(token, project, baseId, candId, {
              refresh,
              signal: reqAbort.signal,
            });
            sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
            finishLog(200, { project, baseId, candId, rows: dto.rows.length, refresh });
            return;
          }

          // 4. L2 On-demand: /items/:itemId/evidence?launchId=&baselineId=
          const evMatch = /^items\/(\d+)\/evidence$/.exec(tail);
          if (evMatch) {
            const itemId = parsePositiveIntParam(evMatch[1]);
            const launchId = parsePositiveIntParam(parsed.searchParams.get('launchId'));
            if (!itemId || !launchId) {
              sendJson(
                res,
                400,
                { error: 'bad_request', message: 'itemId and launchId query parameter are required' },
                { 'Cache-Control': 'private, no-store' },
              );
              finishLog(400, { project });
              return;
            }
            const rawBase = parsed.searchParams.get('baselineId');
            const baselineId = rawBase === 'none' ? null : parsePositiveIntParam(rawBase) ?? undefined;
            const dto = await opts.projectService.getItemEvidence(token, project, itemId, {
              launchId,
              baselineId,
              refresh,
              signal: reqAbort.signal,
            });
            sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
            finishLog(200, { project, itemId, launchId, logs: dto.logs.length });
            return;
          }

          // 5. L3 On-demand: /history-matrix?launchIds=...&groupBy=...
          if (tail === 'history-matrix') {
            const launchIds = parseIntListParam(parsed.searchParams.get('launchIds'));
            const groupBy = parsed.searchParams.get('groupBy')?.trim() || 'component';
            if (launchIds.length === 0) {
              sendJson(
                res,
                400,
                { error: 'bad_request', message: 'launchIds query parameter is required' },
                { 'Cache-Control': 'private, no-store' },
              );
              finishLog(400, { project });
              return;
            }
            const dto = await opts.projectService.getHistoryMatrix(token, project, {
              launchIds,
              groupBy,
              refresh,
              signal: reqAbort.signal,
            });
            sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
            finishLog(200, { project, runs: dto.loadedLaunchIds.length, groupBy, refresh });
            return;
          }

          // 6. L3 On-demand: /stability?launchIds=...&anchorId=...
          if (tail === 'stability') {
            const launchIds = parseIntListParam(parsed.searchParams.get('launchIds'));
            const anchorLaunchId = parsePositiveIntParam(parsed.searchParams.get('anchorId')) ?? undefined;
            if (launchIds.length === 0) {
              sendJson(
                res,
                400,
                { error: 'bad_request', message: 'launchIds query parameter is required' },
                { 'Cache-Control': 'private, no-store' },
              );
              finishLog(400, { project });
              return;
            }
            const dto = await opts.projectService.getStability(token, project, {
              launchIds,
              anchorLaunchId,
              refresh,
              signal: reqAbort.signal,
            });
            sendJson(res, 200, dto, { 'Cache-Control': 'private, no-store', Vary: 'Authorization' });
            finishLog(200, { project, runs: dto.loadedLaunchIds.length, cases: dto.cases.length, refresh });
            return;
          }

          sendJson(res, 404, { error: 'not_found' }, { 'Cache-Control': 'private, no-store' });
          finishLog(404, { project });
        } catch (err) {
          handleUpstreamError(res, err, finishLog);
        } finally {
          res.off('close', onClose);
        }
        return;
      }

      sendJson(res, 404, { error: 'not_found' }, { 'Cache-Control': 'private, no-store' });
      finishLog(404);
      return;
    }

    // Static UI under /portfolio/
    if (!pathname.startsWith(`${basePath}/`)) {
      sendJson(res, 404, { error: 'not_found' }, { 'Cache-Control': 'no-store' });
      finishLog(404);
      return;
    }

    const rel = pathname.slice(basePath.length + 1);
    const isAssetRequest = rel.startsWith('assets/') || /\.[a-zA-Z0-9]{1,8}$/.test(rel);
    const filePath = rel ? safeStaticFile(staticRoot, rel) : safeStaticFile(staticRoot, 'index.html');

    if (filePath) {
      const ext = extname(filePath).toLowerCase();
      const body = readFileSync(filePath);
      const isHtml = ext === '.html';
      res.writeHead(200, {
        ...(isHtml ? UI_HTML_HEADERS : SECURITY_HEADERS),
        'Content-Type': MIME[ext] ?? 'application/octet-stream',
        'Content-Length': body.byteLength,
        'Cache-Control': isHtml ? 'no-cache' : 'public, max-age=31536000, immutable',
      });
      res.end(method === 'HEAD' ? undefined : body);
      finishLog(200);
      return;
    }

    if (isAssetRequest) {
      sendJson(res, 404, { error: 'asset_not_found' }, { 'Cache-Control': 'no-store' });
      finishLog(404);
      return;
    }

    const indexPath = join(staticRoot, 'index.html');
    if (existsSync(indexPath)) {
      const body = readFileSync(indexPath);
      res.writeHead(200, {
        ...UI_HTML_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': body.byteLength,
        'Cache-Control': 'no-cache',
      });
      res.end(method === 'HEAD' ? undefined : body);
      finishLog(200);
      return;
    }

    sendJson(res, 503, { error: 'ui_bundle_missing' }, { 'Cache-Control': 'no-store' });
    finishLog(503);
  });
}
