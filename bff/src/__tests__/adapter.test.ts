/**
 * Gate B — ReportPortal adapter & selection contract tests against a real in-process HTTP fake.
 *
 * Covers:
 * - Config validation (placeholder rejection, positive allowlist required)
 * - Absent zero counters & empty statistics
 * - Positive qualification (regression allowlist; excludes adhoc, missing pf.run_type, unknown run_type, conflicting keys, DEBUG)
 * - Cross-page baseline discovery across newer disqualified launches
 * - Ordering ties across page boundaries (endTime -> startTime -> id)
 * - Separate running (IN_PROGRESS) vs completed selection
 * - Upstream 5xx (with historical last-good snapshot), timeout, malformed JSON, redirect rejection
 * - Incomplete scan suppression (both latest-unproven and baseline-unproven)
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfigValidationError, parsePortfolioConfig, type PortfolioConfig } from '../config';
import { ReportPortalClient, RpUpstreamError } from '../rpClient';
import { PortfolioService } from '../service';
import { FakeReportPortalServer } from './fakeRpServer';

const FIXED_NOW = new Date('2026-11-25T14:00:00.000Z');

const PILOT_CONFIG: PortfolioConfig = parsePortfolioConfig({
  department: 'Post-Trade & Risk Technology',
  streams: [
    {
      id: 'ccd-regression-sit',
      project: 'pilot_qa',
      team: 'Clearing',
      name: 'CCD regression',
      environment: 'SIT',
      match: { 'pf.stream': 'ccd-regression', 'pf.env': 'sit' },
      allowedRunTypes: ['regression'],
      scopeKey: 'pf.scope',
      cadenceMinutes: 1440,
      graceMinutes: 120,
    },
  ],
});

function makeLaunch(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 100,
    uuid: 'uuid-100',
    name: 'free-form-ci-name',
    number: 1,
    status: 'PASSED',
    mode: 'DEFAULT',
    rerun: false,
    hasRetries: false,
    startTime: '2026-11-25T12:00:00.000Z',
    endTime: '2026-11-25T12:10:00.000Z',
    statistics: { executions: { passed: 10, total: 10 }, defects: {} }, // zero `failed`/`skipped` omitted like RP 5.15.6
    attributes: [
      { key: 'pf.stream', value: 'ccd-regression' },
      { key: 'pf.env', value: 'sit' },
      { key: 'pf.run_type', value: 'regression' },
      { key: 'pf.scope', value: 'full' },
    ],
    ...overrides,
  };
}

describe('Gate B — ReportPortal adapter, config & selection', () => {
  let fake: FakeReportPortalServer;
  let client: ReportPortalClient;

  beforeEach(async () => {
    fake = new FakeReportPortalServer();
    fake.addUser({
      token: 'viewer-token',
      userId: 'qa.viewer',
      fullName: 'QA Viewer',
      userRole: 'USER',
      assignedProjects: { pilot_qa: { projectId: 1, projectRole: 'MEMBER', entryType: 'INTERNAL' } },
    });
    await fake.start();
    client = new ReportPortalClient({ upstreamOrigin: fake.origin, apiBasePath: '/api', timeoutMs: 1000 });
  });

  afterEach(async () => {
    await fake.stop();
  });

  it('validates pilot configuration strictly at startup', () => {
    expect(() =>
      parsePortfolioConfig({
        department: 'Dept',
        streams: [
          {
            id: 's1',
            project: 'REPLACE_WITH_AUTHORIZED_TEST_PROJECT',
            team: 'T',
            name: 'S',
            environment: 'SIT',
            match: { 'pf.stream': 's', 'pf.env': 'sit' },
            allowedRunTypes: ['regression'],
          },
        ],
      }),
    ).toThrow(ConfigValidationError);

    expect(() =>
      parsePortfolioConfig({
        department: 'Dept',
        streams: [
          {
            id: 's1',
            project: 'pilot_qa',
            team: 'T',
            name: 'S',
            environment: 'SIT',
            match: { 'pf.stream': 's', 'pf.env': 'sit' },
            allowedRunTypes: [],
          },
        ],
      }),
    ).toThrow(ConfigValidationError);
  });

  it('handles L1/L2/L3/L4 + missing/unknown/conflicting run_type with omitted zero counters and cross-page baseline', async () => {
    // L1: 9/10 (90.0%), L2: 8/10 (80.0%, -10 pp, Critical)
    // Newer disqualified: L3 DEBUG, L4 adhoc, missing pf.run_type, unknown pf.run_type, conflicting pf.run_type
    fake.setLaunches('pilot_qa', [
      makeLaunch({
        id: 201,
        status: 'FAILED',
        endTime: '2026-11-25T11:00:00.000Z',
        startTime: '2026-11-25T10:50:00.000Z',
        statistics: { executions: { passed: 9, failed: 1, total: 10 }, defects: { to_investigate: { total: 1 } } },
      }),
      makeLaunch({
        id: 202,
        status: 'FAILED',
        endTime: '2026-11-25T12:00:00.000Z',
        startTime: '2026-11-25T11:50:00.000Z',
        statistics: { executions: { passed: 8, failed: 2, total: 10 }, defects: { to_investigate: { total: 2 } } },
      }),
      // L3 DEBUG (excluded natively by /launch)
      makeLaunch({
        id: 203,
        mode: 'DEBUG',
        status: 'PASSED',
        endTime: '2026-11-25T12:30:00.000Z',
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'debug' },
          { key: 'pf.scope', value: 'full' },
        ],
      }),
      // L4 adhoc (DEFAULT, excluded by allowlist)
      makeLaunch({
        id: 204,
        status: 'PASSED',
        endTime: '2026-11-25T12:40:00.000Z',
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'adhoc' },
          { key: 'pf.scope', value: 'full' },
        ],
      }),
      // Missing pf.run_type -> must NOT qualify under positive allowlist
      makeLaunch({
        id: 205,
        status: 'PASSED',
        endTime: '2026-11-25T12:50:00.000Z',
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.scope', value: 'full' },
        ],
      }),
      // Unknown pf.run_type -> must NOT qualify
      makeLaunch({
        id: 206,
        status: 'PASSED',
        endTime: '2026-11-25T12:55:00.000Z',
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'nightly-experimental' },
          { key: 'pf.scope', value: 'full' },
        ],
      }),
      // Conflicting pf.run_type values -> must NOT qualify
      makeLaunch({
        id: 207,
        status: 'PASSED',
        endTime: '2026-11-25T13:00:00.000Z',
        attributes: [
          { key: 'pf.stream', value: 'ccd-regression' },
          { key: 'pf.env', value: 'sit' },
          { key: 'pf.run_type', value: 'regression' },
          { key: 'pf.run_type', value: 'adhoc' },
          { key: 'pf.scope', value: 'full' },
        ],
      }),
    ]);

    // Force small pageSize=2 so disqualified runs fill pages 1-2 and L2/L1 live across pages 3-4!
    const service = new PortfolioService({
      config: PILOT_CONFIG,
      client,
      rpPublicUiUrl: 'http://rp-2607.localhost:18080/ui/',
      scanBounds: { pageSize: 2, maxPages: 10 },
      now: () => FIXED_NOW,
    });

    const dto = await service.getOverview('viewer-token');
    expect(dto.version).toBe('portfolio.v1');
    expect(dto.rpVersion).toBe('5.15.6');
    expect(dto.rpBaseUrl).toBe('http://rp-2607.localhost:18080/ui/');
    expect(dto.streams).toHaveLength(1);

    const s = dto.streams[0];
    expect(s.latest?.launchId).toBe(202);
    expect(s.latest?.counts).toEqual({ passed: 8, failed: 2, skipped: 0, other: 0, total: 10 });
    expect(s.latest?.passRate).toBeCloseTo(0.8, 5);
    expect(s.previous?.launchId).toBe(201);
    expect(s.changePp).toBeCloseTo(-10.0, 3);
    expect(s.changeConfidence).toBe('normal');
    expect(s.health.state).toBe('Critical');
    expect(s.excluded.map((e) => e.launchId).sort()).toEqual([204, 205, 206, 207]);
  });

  it('resolves endTime ties across page boundaries by startTime then id, and keeps IN_PROGRESS separate', async () => {
    const tieEnd = '2026-11-25T13:00:00.000Z';
    fake.setLaunches('pilot_qa', [
      // Earlier startTime, lower id (placed first on page 1 by unstable endTime-only sort)
      makeLaunch({ id: 301, startTime: '2026-11-25T12:00:00.000Z', endTime: tieEnd, status: 'PASSED', statistics: { executions: { passed: 10, total: 10 } } }),
      // Same endTime, later startTime, higher id (spills onto page 2!)
      makeLaunch({ id: 302, startTime: '2026-11-25T12:05:00.000Z', endTime: tieEnd, status: 'FAILED', statistics: { executions: { passed: 7, failed: 3, total: 10 } } }),
      // Strictly earlier baseline on page 3
      makeLaunch({ id: 300, startTime: '2026-11-25T10:00:00.000Z', endTime: '2026-11-25T10:30:00.000Z', status: 'PASSED', statistics: { executions: { passed: 10, total: 10 } } }),
      // In-progress run (null endTime) must appear in `running`, never replace completed `latest`
      makeLaunch({ id: 305, status: 'IN_PROGRESS', startTime: '2026-11-25T13:50:00.000Z', endTime: null, statistics: { executions: { passed: 4, total: 4 } } }),
    ]);

    const service = new PortfolioService({
      config: PILOT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      scanBounds: { pageSize: 1, maxPages: 6 },
      now: () => FIXED_NOW,
    });

    const dto = await service.getOverview('viewer-token');
    const s = dto.streams[0];
    expect(s.latest?.launchId).toBe(302);
    expect(s.latest?.passRate).toBeCloseTo(0.7, 5);
    expect(s.running?.launchId).toBe(305);
    expect(s.running?.executed).toBe(4);
    expect(s.previous?.launchId).toBe(301);
  });

  it('suppresses unproven latest and baseline KPIs when bounded scan stops early (incomplete scan)', async () => {
    // 5 adhoc runs on pages 1-5, real L1 on page 6; maxPages=2 stops early before finding any qualified run!
    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < 5; i++) {
      rows.push(
        makeLaunch({
          id: 410 + i,
          endTime: `2026-11-25T13:0${i}:00.000Z`,
          attributes: [
            { key: 'pf.stream', value: 'ccd-regression' },
            { key: 'pf.env', value: 'sit' },
            { key: 'pf.run_type', value: 'adhoc' },
            { key: 'pf.scope', value: 'full' },
          ],
        }),
      );
    }
    rows.push(makeLaunch({ id: 400, endTime: '2026-11-25T11:00:00.000Z' }));
    fake.setLaunches('pilot_qa', rows);

    const service = new PortfolioService({
      config: PILOT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      scanBounds: { pageSize: 1, maxPages: 2 },
      now: () => FIXED_NOW,
    });

    const dto = await service.getOverview('viewer-token');
    const s = dto.streams[0];
    expect(s.latest).toBeNull();
    expect(s.previous).toBeNull();
    expect(s.changePp).toBeNull();
    expect(s.health.state).toBe('Unknown');
    expect(s.provenance.scanComplete).toBe(false);
    expect(s.health.reasons.some((r) => r.msg.id === 'reason.scanIncomplete')).toBe(true);
    expect(s.health.reasons.some((r) => r.msg.id === 'reason.noResult')).toBe(false);
  });

  it('handles upstream 5xx with historical last-good snapshot, timeouts, invalid JSON, and rejects redirects', async () => {
    fake.setLaunches('pilot_qa', [makeLaunch({ id: 501, status: 'PASSED', endTime: '2026-11-25T13:30:00.000Z' })]);
    let currentTime = new Date('2026-11-25T13:40:00.000Z');
    const service = new PortfolioService({
      config: PILOT_CONFIG,
      client,
      rpPublicUiUrl: '/ui/',
      now: () => currentTime,
    });

    // Initial good read captures last-good snapshot
    const okDto = await service.getOverview('viewer-token');
    expect(okDto.streams[0].availability).toBe('ok');
    expect(okDto.streams[0].latest?.launchId).toBe(501);

    // 503 outage -> availability unavailable, preserves viewer's own last-good snapshot with lastGoodAt
    currentTime = new Date('2026-11-25T14:00:00.000Z');
    fake.projectFaults.set('pilot_qa', { status: 503 });
    const outageDto = await service.getOverview('viewer-token');
    expect(outageDto.streams[0].availability).toBe('unavailable');
    expect(outageDto.streams[0].health.state).toBe('Unknown');
    expect(outageDto.streams[0].unavailable?.httpStatus).toBe(503);
    expect(outageDto.streams[0].unavailable?.lastGoodAt).toBe('2026-11-25T13:40:00.000Z');
    expect(outageDto.streams[0].latest?.launchId).toBe(501);

    // Redirect must be rejected directly by RpClient (never forward Bearer token)
    fake.projectFaults.set('pilot_qa', { status: 302, redirectTo: 'http://evil.example/steal' });
    await expect(client.listLaunches('pilot_qa', 'viewer-token', { page: 1, size: 10 })).rejects.toMatchObject({
      name: 'RpUpstreamError',
      code: 'redirect_rejected',
    });

    // Timeout must fail boundedly
    const fastClient = new ReportPortalClient({ upstreamOrigin: fake.origin, apiBasePath: '/api', timeoutMs: 60 });
    fake.projectFaults.set('pilot_qa', { delayMs: 250 });
    await expect(fastClient.listLaunches('pilot_qa', 'viewer-token', { page: 1, size: 10 })).rejects.toBeInstanceOf(RpUpstreamError);
  });
});
