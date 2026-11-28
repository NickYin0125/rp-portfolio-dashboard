/**
 * Viewer authentication & authorization gate.
 *
 * Security invariants:
 * - Rechecks membership via `GET /api/users` on EVERY request (never caches raw Bearer tokens).
 * - Fails closed when membership cannot be verified.
 * - Intersects `assignedProjects` with configured portfolio projects explicitly — for
 *   administrators too by default (unless `adminSeeAll` is explicitly enabled).
 * - For single-project Quality Intelligence requests (`authorizeProjectViewer`), verifies
 *   explicitly that `project` is in `assignedProjects` (fails closed with 403 otherwise).
 * - Computes an opaque SHA-256 authorization context key (`authScopeKey`) from login +
 *   sorted authorized projects (never from the raw token) for viewer-scoped cache isolation.
 */
import { createHash } from 'node:crypto';
import type { StreamConfig, Viewer } from '../../prototype/src/domain/types';
import type { PortfolioConfig } from './config';
import { ReportPortalClient, RpUpstreamError } from './rpClient';

export interface AuthorizedContext {
  viewer: Viewer;
  /** Configured projects the viewer is authorized to read. */
  visibleProjects: string[];
  /** Non-secret scope key isolating cached snapshots to this viewer's exact authorization set. */
  authScopeKey: string;
}

export interface AuthorizedProjectContext {
  viewer: {
    login: string;
    displayName: string;
    assignedProjects: string[];
    governedProjects: string[];
  };
  project: string;
  configuredStreams: StreamConfig[];
  authScopeKey: string;
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  return match ? match[1] : null;
}

export async function authorizeViewer(
  client: ReportPortalClient,
  config: PortfolioConfig,
  token: string,
  opts: { adminSeeAll?: boolean; signal?: AbortSignal } = {},
): Promise<AuthorizedContext> {
  const user = await client.getCurrentUser(token, opts.signal);
  const assigned = new Set(Object.keys(user.assignedProjects ?? {}));
  const configuredProjects = [...new Set(config.streams.map((s) => s.project))];

  const isAdmin = user.userRole === 'ADMINISTRATOR';
  const visibleProjects =
    isAdmin && opts.adminSeeAll
      ? [...configuredProjects].sort()
      : configuredProjects.filter((p) => assigned.has(p)).sort();

  const authScopeKey = createHash('sha256')
    .update(JSON.stringify({ login: user.userId, projects: visibleProjects }))
    .digest('hex')
    .slice(0, 24);

  const viewer: Viewer = {
    login: user.userId,
    displayName: (user.fullName && user.fullName.trim()) || user.userId,
    projects: visibleProjects,
    department: config.department,
  };

  return { viewer, visibleProjects, authScopeKey };
}

/**
 * Single-project authorization gate for Project Quality Intelligence.
 * Active project from iframe hash or URL is navigation state only — never authorization proof.
 */
export async function authorizeProjectViewer(
  client: ReportPortalClient,
  config: PortfolioConfig,
  token: string,
  project: string,
  opts: { adminSeeAll?: boolean; signal?: AbortSignal } = {},
): Promise<AuthorizedProjectContext> {
  if (!/^[a-zA-Z0-9_.-]+$/.test(project)) {
    throw new RpUpstreamError('http', 400, 'Invalid project identifier');
  }
  const user = await client.getCurrentUser(token, opts.signal);
  const assignedList = Object.keys(user.assignedProjects ?? {}).sort();
  const assigned = new Set(assignedList);
  const isAdmin = user.userRole === 'ADMINISTRATOR';
  const permitted = assigned.has(project) || (isAdmin && Boolean(opts.adminSeeAll));

  if (!permitted) {
    throw new RpUpstreamError('forbidden', 403, 'Viewer is not authorized for this project');
  }

  const configuredProjects = [...new Set(config.streams.map((s) => s.project))];
  const governedProjects =
    isAdmin && opts.adminSeeAll
      ? [...configuredProjects].sort()
      : configuredProjects.filter((p) => assigned.has(p)).sort();

  const configuredStreams = config.streams.filter((s) => s.project === project);
  const authScopeKey = createHash('sha256')
    .update(JSON.stringify({ login: user.userId, project, assigned: assignedList }))
    .digest('hex')
    .slice(0, 24);

  return {
    viewer: {
      login: user.userId,
      displayName: (user.fullName && user.fullName.trim()) || user.userId,
      assignedProjects: assignedList,
      governedProjects,
    },
    project,
    configuredStreams,
    authScopeKey,
  };
}

export { RpUpstreamError };
