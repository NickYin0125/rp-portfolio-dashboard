/**
 * Gate C — Authorization, viewer cache isolation, revocation, and partial failure tests.
 *
 * All tests in this file run against the in-process FakeReportPortalServer (simulated viewers).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parsePortfolioConfig, type PortfolioConfig } from '../config';
import { ReportPortalClient } from '../rpClient';
import { PortfolioService } from '../service';
import { FakeReportPortalServer } from './fakeRpServer';

const TWO_PROJECT_CONFIG: PortfolioConfig = parsePortfolioConfig({
  department: 'Post-Trade & Risk Technology',
  streams: [
    {
      id: 'alpha-sit',
      project: 'proj-alpha',
      team: 'Clearing',
      name: 'Alpha regression',
      environment: 'SIT',
      match: { 'pf.stream': 'alpha', 'pf.env': 'sit' },
      allowedRunTypes: ['regression'],
    },
    {
      id: 'beta-sit',
      project: 'proj-beta',
      team: 'Risk',
      name: 'Beta regression',
      environment: 'SIT',
      match: { 'pf.stream': 'beta', 'pf.env': 'sit' },
      allowedRunTypes: ['regression'],
    },
  ],
});

function launch(id: number, stream: string, passed: number, failed: number) {
  return {
    id,
    uuid: `u-${id}`,
    name: `${stream}-${id}`,
    number: 1,
    status: failed > 0 ? 'FAILED' : 'PASSED',
    mode: 'DEFAULT',
    rerun: false,
    hasRetries: false,
    startTime: '2026-11-25T12:00:00.000Z',
    endTime: '2026-11-25T12:15:00.000Z',
    statistics: { executions: { passed, ...(failed ? { failed } : {}), total: passed + failed } },
    attributes: [
      { key: 'pf.stream', value: stream },
      { key: 'pf.env', value: 'sit' },
      { key: 'pf.run_type', value: 'regression' },
      { key: 'pf.scope', value: 'full' },
    ],
  };
}

describe('Gate C — Viewer authorization & isolation (simulated two-project suite)', () => {
  let fake: FakeReportPortalServer;
  let client: ReportPortalClient;

  beforeEach(async () => {
    fake = new FakeReportPortalServer();
    fake.addUser({
      token: 'tok-alice',
      userId: 'alice',
      fullName: 'Alice Clearing',
      userRole: 'USER',
      assignedProjects: { 'proj-alpha': { projectId: 1, projectRole: 'MEMBER', entryType: 'INTERNAL' } },
    });
    fake.addUser({
      token: 'tok-bob',
      userId: 'bob',
      fullName: 'Bob Risk',
      userRole: 'USER',
      assignedProjects: { 'proj-beta': { projectId: 2, projectRole: 'MEMBER', entryType: 'INTERNAL' } },
    });
    fake.addUser({
      token: 'tok-admin',
      userId: 'superadmin',
      fullName: 'Super Admin',
      userRole: 'ADMINISTRATOR',
      assignedProjects: { 'proj-alpha': { projectId: 1, projectRole: 'PROJECT_MANAGER', entryType: 'INTERNAL' } },
    });
    fake.setLaunches('proj-alpha', [launch(101, 'alpha', 9, 1)]);
    fake.setLaunches('proj-beta', [launch(201, 'beta', 10, 0)]);
    await fake.start();
    client = new ReportPortalClient({ upstreamOrigin: fake.origin, apiBasePath: '/api' });
  });

  afterEach(async () => {
    await fake.stop();
  });

  it('prevents a previously served snapshot from leaking to a second viewer, even with cache enabled', async () => {
    const service = new PortfolioService({
      config: TWO_PROJECT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      cacheTtlMs: 60_000,
      now: () => new Date('2026-11-25T13:00:00.000Z'),
    });

    const alice = await service.getOverview('tok-alice');
    expect(alice.viewer.projects).toEqual(['proj-alpha']);
    expect(alice.streams.map((s) => s.config.project)).toEqual(['proj-alpha']);

    const bob = await service.getOverview('tok-bob');
    expect(bob.viewer.projects).toEqual(['proj-beta']);
    expect(bob.streams.map((s) => s.config.project)).toEqual(['proj-beta']);
    expect(JSON.stringify(bob)).not.toContain('proj-alpha');
  });

  it('revocation or upstream 403 immediately drops cached rows and never falls back to stale counts', async () => {
    const service = new PortfolioService({
      config: TWO_PROJECT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      cacheTtlMs: 60_000,
      now: () => new Date('2026-11-25T13:00:00.000Z'),
    });

    // Alice initially sees proj-alpha
    const before = await service.getOverview('tok-alice');
    expect(before.streams).toHaveLength(1);

    // Case 1: membership revoked in /api/users -> next request sees empty scope immediately
    fake.addUser({ token: 'tok-alice', userId: 'alice', userRole: 'USER', assignedProjects: {} });
    const afterRevoke = await service.getOverview('tok-alice');
    expect(afterRevoke.viewer.projects).toEqual([]);
    expect(afterRevoke.streams).toEqual([]);

    // Case 2: membership still listed in /api/users but project endpoint returns 403 on refresh -> evicts & drops
    fake.addUser({
      token: 'tok-alice',
      userId: 'alice',
      userRole: 'USER',
      assignedProjects: { 'proj-alpha': { projectId: 1, projectRole: 'MEMBER', entryType: 'INTERNAL' } },
    });
    fake.projectFaults.set('proj-alpha', { status: 403 });
    const after403 = await service.getOverview('tok-alice', { refresh: true });
    expect(after403.viewer.projects).toEqual([]);
    expect(after403.streams).toEqual([]);
  });

  it('uses explicit assignedProjects intersection for ADMINISTRATOR by default', async () => {
    const service = new PortfolioService({
      config: TWO_PROJECT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      now: () => new Date('2026-11-25T13:00:00.000Z'),
    });

    const admin = await service.getOverview('tok-admin');
    expect(admin.viewer.projects).toEqual(['proj-alpha']);
    expect(admin.streams.map((s) => s.config.project)).toEqual(['proj-alpha']);
  });

  it('isolates a 503 failure on one project without breaking a healthy second project', async () => {
    fake.addUser({
      token: 'tok-both',
      userId: 'manager',
      userRole: 'USER',
      assignedProjects: {
        'proj-alpha': { projectId: 1, projectRole: 'MEMBER', entryType: 'INTERNAL' },
        'proj-beta': { projectId: 2, projectRole: 'MEMBER', entryType: 'INTERNAL' },
      },
    });
    fake.projectFaults.set('proj-alpha', { status: 503 });

    const service = new PortfolioService({
      config: TWO_PROJECT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      now: () => new Date('2026-11-25T13:00:00.000Z'),
    });

    const dto = await service.getOverview('tok-both');
    const alpha = dto.streams.find((s) => s.config.project === 'proj-alpha')!;
    const beta = dto.streams.find((s) => s.config.project === 'proj-beta')!;
    expect(alpha.availability).toBe('unavailable');
    expect(alpha.health.state).toBe('Unknown');
    expect(beta.availability).toBe('ok');
    expect(beta.health.state).toBe('Healthy');
  });
});
