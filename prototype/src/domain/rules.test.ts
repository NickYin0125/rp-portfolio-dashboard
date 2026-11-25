/**
 * Parity test: the TypeScript rules engine must reproduce the scenarios that validated
 * the Python reference (../../tools/latest_rules.py) on ../../fixtures/acceptance_fixtures.json.
 */
import { describe, expect, it } from 'vitest';
import fixtures from '../../../fixtures/acceptance_fixtures.json';
import { evaluateStream, filterForViewer } from './rules';
import type { RpLaunch, StreamConfig, StreamSnapshot } from './types';

type FxStream = Record<string, unknown> & { id: string; project: string; match: Record<string, string> };

function toConfig(s: FxStream): StreamConfig {
  const d = { ...(fixtures.stream_defaults as Record<string, unknown>), ...s } as Record<string, unknown>;
  return {
    id: s.id,
    project: s.project,
    team: 'fixture',
    name: s.id,
    environment: String(s.match['pf.env'] ?? ''),
    match: s.match,
    excludeRunTypes: d.exclude_run_types as string[],
    scopeKey: d.scope_key as string,
    logicalKey: (d.logical_key as string | undefined) ?? undefined,
    cadenceMinutes: d.cadence_minutes as number,
    graceMinutes: d.grace_minutes as number,
    criticalPassRate: d.critical_pass_rate as number,
    attentionDropPp: d.attention_drop_pp as number,
    scopeTolerance: d.scope_tolerance as number,
  };
}

function launchesFor(c: (typeof fixtures.cases)[number]): RpLaunch[] {
  const raw = typeof c.launches === 'string' ? (c.launches === '@real' ? fixtures.real_rows : fixtures.real_edge_rows) : c.launches;
  return (raw as unknown as Partial<RpLaunch>[]).map((l) => ({ rerun: false, hasRetries: false, mode: 'DEFAULT', number: 1, uuid: String(l.id), ...l }) as RpLaunch);
}

/** Map Python snapshot paths onto the TS snapshot. */
function pick(row: StreamSnapshot | undefined, path: string): unknown {
  if (!row) return undefined;
  const l = row.latest;
  const iso = (d: Date | null | undefined) => (d ? d.toISOString().replace('.000Z', 'Z') : d);
  const table: Record<string, () => unknown> = {
    'latest_completed': () => l,
    'latest_completed.launch_id': () => l?.launchId,
    'latest_completed.launch_ids': () => l?.launchIds,
    'latest_completed.status': () => l?.status.toLowerCase(),
    'latest_completed.finished_at': () => iso(l?.finishedAt),
    'latest_completed.business_date': () => l?.businessDate,
    'latest_completed.cycle_id': () => l?.cycleId,
    'latest_completed.rerun': () => l?.rerun,
    'latest_completed.has_retries': () => l?.hasRetries,
    'latest_completed.counts.total': () => l?.counts.total,
    'latest_completed.counts.failed': () => l?.counts.failed,
    'latest_completed.counts.skipped': () => l?.counts.skipped,
    'latest_completed.pass_rate': () => l?.passRate,
    'running.launch_id': () => row.running?.launchId ?? null,
    'previous_comparable': () => row.previous,
    'change_percentage_points': () => row.changePp,
    'change_confidence': () => row.changeConfidence,
    'freshness.state': () => row.freshness.state,
    'health.state': () => row.health.state,
    'availability': () => row.availability,
    'provenance.attempt_policy': () => 'final attempt (RP launch-level statistics)',
  };
  if (!(path in table)) throw new Error(`unmapped path ${path}`);
  return table[path]();
}

describe('latest qualified execution rules (parity with Python reference)', () => {
  const now = new Date(fixtures.now);
  for (const c of fixtures.cases) {
    it(`${c.id}: ${c.title}`, () => {
      const launches = launchesFor(c);
      let rows = (c.streams as FxStream[]).map((s) => {
        const cfg = toConfig(s);
        const failing = ((c as { failing_projects?: string[] }).failing_projects ?? []).includes(cfg.project);
        return evaluateStream(cfg, launches, now, {
          rpVersion: '5.15.6',
          source: 'fixture',
          unavailable: failing ? { httpStatus: 503, since: now, lastAttemptAt: now, lastGoodAt: null } : null,
        });
      });
      const viewer = (c as { viewer_projects?: string[] }).viewer_projects;
      if (viewer) rows = filterForViewer(rows, viewer);
      for (const exp of c.expect as { stream: string; absent?: boolean; fields?: Record<string, unknown> }[]) {
        const row = rows.find((r) => r.config.id === exp.stream);
        if (exp.absent) {
          expect(row).toBeUndefined();
          continue;
        }
        for (const [path, want] of Object.entries(exp.fields ?? {})) {
          const got = pick(row, path);
          if (want === null) expect(got ?? null).toBeNull();
          else if (typeof want === 'number') expect(got).toBeCloseTo(want, 3);
          else expect(got).toEqual(want);
        }
      }
    });
  }
});
