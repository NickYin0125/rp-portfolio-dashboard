/**
 * Portfolio & Project Quality Intelligence BFF process entrypoint.
 */
import { resolve } from 'node:path';
import { loadPortfolioConfigFile } from './config';
import { ProjectQualityService } from './project/service';
import { ReportPortalClient } from './rpClient';
import { createPortfolioServer } from './server';
import { PortfolioService } from './service';

function requiredEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) throw new Error(`Invalid integer for ${name}`);
  return n;
}

function main() {
  const port = intEnv('PORT', 8090);
  const host = process.env.HOST?.trim() || '0.0.0.0';
  const configPath = requiredEnv('PORTFOLIO_CONFIG');
  const upstreamOrigin = requiredEnv('RP_UPSTREAM_URL');
  const apiBasePath = process.env.RP_API_BASE_PATH ?? '/api';
  const rpPublicUiUrl = process.env.RP_PUBLIC_UI_URL?.trim() || '/ui/';
  const basePath = process.env.PORTFOLIO_BASE_PATH?.trim() || '/portfolio';
  const staticDir = resolve(process.env.STATIC_DIR?.trim() || '../prototype/dist');

  const config = loadPortfolioConfigFile(configPath);
  const client = new ReportPortalClient({
    upstreamOrigin,
    apiBasePath,
    timeoutMs: intEnv('RP_TIMEOUT_MS', 10_000),
  });

  const adminSeeAll = process.env.ADMIN_SEE_ALL_PROJECTS === 'true';

  const service = new PortfolioService({
    config,
    client,
    rpPublicUiUrl,
    cacheTtlMs: intEnv('CACHE_TTL_MS', 0),
    adminSeeAll,
    scanBounds: {
      pageSize: intEnv('SCAN_PAGE_SIZE', 50),
      maxPages: intEnv('SCAN_MAX_PAGES', 10),
      maxScanMs: intEnv('SCAN_MAX_MS', 12_000),
    },
  });

  const projectService = new ProjectQualityService({
    config,
    client,
    rpPublicUiUrl,
    cacheTtlMs: intEnv('PROJECT_CACHE_TTL_MS', 30_000),
    adminSeeAll,
  });

  const server = createPortfolioServer({ service, projectService, staticDir, basePath, rpPublicUiUrl });
  server.listen(port, host, () => {
    process.stdout.write(
      `${JSON.stringify({
        ts: new Date().toISOString(),
        event: 'listening',
        host,
        port,
        basePath,
        configuredStreams: config.streams.length,
        rpApiBasePath: apiBasePath,
      })}\n`,
    );
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main();
