/**
 * DEMO DATASET — illustrative launches, not live ReportPortal data.
 *
 * Launches use the exact field shape observed on rp-2607 (service-api 5.15.6) and carry
 * the `pf.*` attribute contract proposed in 05_DATA_CONTRACT_AND_LATEST_RULES.md.
 * Times are generated relative to the moment the page loads, so freshness stays
 * meaningful whenever the prototype is opened.
 *
 * Exception: stream `sdk-acceptance` reuses three REAL launch ids/results from the
 * rp-2607 project `superadmin_personal` (ids 4088, 3937, 3478) so the Level-3 drill-down
 * opens a real ReportPortal launch. Its `pf.*` attributes are added here for the demo.
 */
import type { DefectCounts, RpLaunch, StreamConfig } from '../domain/types';

const MIN = 60_000;

// ---------- deterministic PRNG so screenshots and reviews are reproducible ----------
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const DEFAULTS = {
  excludeRunTypes: ['debug', 'adhoc', 'rerun'],
  scopeKey: 'pf.scope',
  graceMinutes: 120,
  criticalPassRate: 0.9,
  attentionDropPp: 2,
  scopeTolerance: 0.1,
};

type RunOverride = {
  status?: RpLaunch['status'];
  passed: number;
  failed?: number;
  skipped?: number;
  defects?: Partial<DefectCounts>;
};

interface StreamSpec {
  config: Omit<StreamConfig, keyof typeof DEFAULTS | 'match'> & Partial<typeof DEFAULTS>;
  runType: string;
  cycle?: string;
  runs: number;
  baseTotal: number;
  /** Total used for runs older than the latest (scope change demo). */
  olderTotal?: number;
  failProb: number;
  failRange: [number, number];
  durationMin: number;
  /** Minutes before load time when the latest qualified run finished. */
  latestAgeMin?: number;
  /** Anchor the latest finish to the most recent local hh:mm (overnight cycles). */
  latestLocalFinish?: [number, number];
  latest?: RunOverride;
  previous?: RunOverride;
  running?: { startedAgoMin: number; ratio: number; failed: number; minLatestAgeMin?: number };
  excluded?: { runType: string; agoMin: number; passed: number; failed: number; total: number }[];
}

const SPECS: StreamSpec[] = [
  {
    config: { id: 'ccd-regression-sit', project: 'posttrade-clearing', team: 'Clearing', name: 'CCD regression', environment: 'SIT', cadenceMinutes: 1440, description: 'Continuous clearing cycle, full regression' },
    runType: 'regression', cycle: 'CCD-1', runs: 24, baseTotal: 420, failProb: 0.35, failRange: [1, 6], durationMin: 58,
    latestAgeMin: 125,
    latest: { status: 'FAILED', passed: 412, failed: 8, defects: { to_investigate: 5, product_bug: 2, automation_bug: 1 } },
    previous: { status: 'FAILED', passed: 415, failed: 5, defects: { product_bug: 3, automation_bug: 2 } },
    excluded: [
      { runType: 'debug', agoMin: 62, passed: 3, failed: 0, total: 3 },
      { runType: 'adhoc', agoMin: 2900, passed: 120, failed: 0, total: 120 },
    ],
  },
  {
    config: { id: 'ncd-regression-sit', project: 'posttrade-clearing', team: 'Clearing', name: 'NCD regression', environment: 'SIT', cadenceMinutes: 1440, description: 'Overnight net-clearing cycle; business date differs from finish date' },
    runType: 'regression', cycle: 'NCD-EOD-2', runs: 24, baseTotal: 440, failProb: 0.25, failRange: [1, 4], durationMin: 175,
    latestLocalFinish: [1, 55],
    latest: { status: 'PASSED', passed: 440 },
    previous: { status: 'FAILED', passed: 438, failed: 2, defects: { product_bug: 1, system_issue: 1 } },
    running: { startedAgoMin: 35, ratio: 0.61, failed: 2, minLatestAgeMin: 120 },
  },
  {
    config: { id: 'ncd-regression-uat', project: 'posttrade-clearing', team: 'Clearing', name: 'NCD regression', environment: 'UAT', cadenceMinutes: 1440, description: 'Overnight net-clearing cycle in UAT' },
    runType: 'regression', cycle: 'NCD-EOD-2', runs: 20, baseTotal: 460, failProb: 0.2, failRange: [1, 3], durationMin: 190,
    latestAgeMin: 300,
    latest: { status: 'FAILED', passed: 449, failed: 11, defects: { to_investigate: 9, system_issue: 2 } },
    previous: { status: 'PASSED', passed: 460 },
  },
  {
    config: { id: 'daily-regression-sit', project: 'risk-engine', team: 'Risk', name: 'Daily regression', environment: 'SIT', cadenceMinutes: 1440, description: 'Risk calculation regression, daily' },
    runType: 'regression', runs: 24, baseTotal: 480, failProb: 0.45, failRange: [2, 14], durationMin: 95,
    latestAgeMin: 430,
    latest: { status: 'FAILED', passed: 419, failed: 61, defects: { to_investigate: 52, product_bug: 6, system_issue: 3 } },
    previous: { status: 'FAILED', passed: 464, failed: 16, defects: { product_bug: 9, automation_bug: 5, to_investigate: 2 } },
    running: { startedAgoMin: 18, ratio: 0.12, failed: 3 },
  },
  {
    config: { id: 'weekly-performance-uat', project: 'risk-engine', team: 'Risk', name: 'Weekly performance', environment: 'UAT', cadenceMinutes: 10080, graceMinutes: 1440, description: 'Latency and throughput budget checks, weekly' },
    runType: 'regression', runs: 12, baseTotal: 64, failProb: 0.15, failRange: [1, 2], durationMin: 240,
    latestAgeMin: 13200,
    latest: { status: 'PASSED', passed: 64 },
    previous: { status: 'FAILED', passed: 63, failed: 1, defects: { system_issue: 1 } },
  },
  {
    config: { id: 'api-smoke-sit', project: 'settlement-gateway', team: 'Clearing', name: 'API smoke', environment: 'SIT', cadenceMinutes: 240, graceMinutes: 60, description: 'Settlement API smoke, every 4 hours' },
    runType: 'smoke', runs: 30, baseTotal: 128, failProb: 0.08, failRange: [1, 2], durationMin: 6,
    latestAgeMin: 38,
    latest: { status: 'PASSED', passed: 128 },
    previous: { status: 'PASSED', passed: 128 },
  },
  {
    config: { id: 'e2e-regression-sit', project: 'settlement-gateway', team: 'Clearing', name: 'End-to-end regression', environment: 'SIT', cadenceMinutes: 1440, graceMinutes: 180, description: 'Settlement end-to-end; scope grew with the new DvP flows' },
    runType: 'regression', runs: 20, baseTotal: 512, olderTotal: 380, failProb: 0.3, failRange: [1, 5], durationMin: 140,
    latestAgeMin: 1510,
    latest: { status: 'PASSED', passed: 509, skipped: 3 },
    previous: { status: 'FAILED', passed: 374, failed: 2, skipped: 4, defects: { automation_bug: 2 } },
  },
  {
    config: { id: 'ingest-regression-sit', project: 'market-data', team: 'Trading', name: 'Ingest regression', environment: 'SIT', cadenceMinutes: 720, graceMinutes: 60, description: 'Market data ingest, twice daily' },
    runType: 'regression', runs: 28, baseTotal: 304, failProb: 0.3, failRange: [1, 5], durationMin: 44,
    latestAgeMin: 170,
    latest: { status: 'PASSED', passed: 304 },
    previous: { status: 'FAILED', passed: 300, failed: 4, defects: { automation_bug: 3, system_issue: 1 } },
  },
  {
    config: { id: 'contract-tests-preprod', project: 'market-data', team: 'Trading', name: 'Contract tests', environment: 'PRE-PROD', cadenceMinutes: 1440, description: 'Consumer-driven contracts against pre-production' },
    runType: 'smoke', runs: 20, baseTotal: 96, failProb: 0.06, failRange: [1, 1], durationMin: 12,
    latestAgeMin: 380,
    latest: { status: 'PASSED', passed: 96 },
    previous: { status: 'PASSED', passed: 96 },
  },
  {
    config: { id: 'api-smoke-sit', project: 'pricing-service', team: 'Trading', name: 'API smoke', environment: 'SIT', cadenceMinutes: 240, graceMinutes: 60, description: 'Pricing API smoke, every 4 hours' },
    runType: 'smoke', runs: 30, baseTotal: 212, failProb: 0.12, failRange: [1, 3], durationMin: 9,
    latestAgeMin: 70,
    latest: { status: 'FAILED', passed: 210, failed: 2, defects: { to_investigate: 2 } },
    previous: { status: 'PASSED', passed: 212 },
  },
  {
    config: { id: 'curve-regression-sit', project: 'pricing-service', team: 'Trading', name: 'Curve regression', environment: 'SIT', cadenceMinutes: 1440, description: 'Yield-curve construction regression' },
    runType: 'regression', runs: 20, baseTotal: 350, failProb: 0.2, failRange: [1, 3], durationMin: 70,
    latestAgeMin: 600,
    latest: { status: 'PASSED', passed: 350 },
    previous: { status: 'PASSED', passed: 350 },
  },
  {
    config: { id: 'ui-regression-uat', project: 'member-portal', team: 'Platform', name: 'UI regression', environment: 'UAT', cadenceMinutes: 1440, description: 'Member portal browser regression' },
    runType: 'regression', runs: 20, baseTotal: 290, failProb: 0.3, failRange: [1, 5], durationMin: 82,
    latestAgeMin: 250,
    latest: { status: 'INTERRUPTED', passed: 130, failed: 7, defects: { to_investigate: 7 } },
    previous: { status: 'FAILED', passed: 286, failed: 4, defects: { automation_bug: 4 } },
  },
  {
    config: { id: 'accessibility-checks-sit', project: 'member-portal', team: 'Platform', name: 'Accessibility checks', environment: 'SIT', cadenceMinutes: 1440, description: 'New stream; formal runs not scheduled yet' },
    runType: 'regression', runs: 0, baseTotal: 42, failProb: 0, failRange: [0, 0], durationMin: 15,
    excluded: [
      { runType: 'adhoc', agoMin: 1300, passed: 40, failed: 2, total: 42 },
      { runType: 'adhoc', agoMin: 4100, passed: 31, failed: 11, total: 42 },
    ],
  },
  {
    config: { id: 'margin-regression-sit', project: 'collateral-service', team: 'Risk', name: 'Margin regression', environment: 'SIT', cadenceMinutes: 1440, description: 'Initial-margin calculation regression' },
    runType: 'regression', runs: 24, baseTotal: 640, failProb: 0.25, failRange: [1, 4], durationMin: 120,
    latestAgeMin: 540,
    latest: { status: 'PASSED', passed: 640 },
    previous: { status: 'FAILED', passed: 638, failed: 2, defects: { product_bug: 2 } },
  },
  {
    config: { id: 'eod-batch-sit', project: 'collateral-service', team: 'Risk', name: 'EOD batch', environment: 'SIT', cadenceMinutes: 1440, description: 'End-of-day collateral batch verification' },
    runType: 'regression', runs: 20, baseTotal: 58, failProb: 0.1, failRange: [1, 1], durationMin: 25,
    latestAgeMin: 610,
    latest: { status: 'FAILED', passed: 58, failed: 0 },
    previous: { status: 'PASSED', passed: 58 },
  },
  // Configured but NOT visible to the demo viewer: removed by the authorization gate.
  {
    config: { id: 'fx-regression-sit', project: 'treasury-ops', team: 'Treasury', name: 'FX regression', environment: 'SIT', cadenceMinutes: 1440 },
    runType: 'regression', runs: 10, baseTotal: 200, failProb: 0.5, failRange: [5, 20], durationMin: 60,
    latestAgeMin: 200,
  },
];

/** Real rp-2607 launches (superadmin_personal), stream attributes added for the demo. */
const REAL_STREAM: StreamConfig = {
  ...DEFAULTS,
  id: 'sdk-acceptance-local',
  project: 'superadmin_personal',
  team: 'Platform',
  name: 'SDK acceptance',
  environment: 'LOCAL',
  description: 'Real launches from rp-2607 (ids 4088, 3937, 3478); stream attributes added for the demo',
  cadenceMinutes: 1440,
  graceMinutes: 240,
  match: { 'pf.stream': 'sdk-acceptance', 'pf.env': 'local' },
};

function realLaunches(): RpLaunch[] {
  const pf = [
    { key: 'pf.stream', value: 'sdk-acceptance' },
    { key: 'pf.env', value: 'local' },
    { key: 'pf.run_type', value: 'regression' },
  ];
  return [
    {
      id: 4088, uuid: 'real-4088', name: 'QA133-68e81d3-c10.2.0-rich-1b5258dc', number: 1, status: 'FAILED', mode: 'DEFAULT', rerun: false, hasRetries: false,
      startTime: '2026-11-03T11:55:16.034Z', endTime: '2026-11-03T11:55:17.505Z',
      statistics: { executions: { failed: 2, passed: 3, total: 5 }, defects: { to_investigate: { total: 2 } } },
      attributes: [...pf, { key: 'sdk', value: '1.3.3' }, { key: 'cucumber', value: '10.2.0' }],
    },
    {
      id: 3937, uuid: 'real-3937', name: 'ledger-developer-QA202-INDEPENDENT-candidate-rich-F19c', number: 1, status: 'PASSED', mode: 'DEFAULT', rerun: false, hasRetries: false,
      startTime: '2026-11-02T11:57:35.052Z', endTime: '2026-11-02T11:57:35.261Z',
      statistics: { executions: { passed: 1, total: 1 } },
      attributes: [...pf, { key: 'sdk', value: '2.0.2' }, { key: 'workers', value: '4' }],
    },
    {
      id: 3478, uuid: 'real-3478', name: 'ledger-developer-final-1.3.2-cucumber9.2.1-rich-native-hooks-F15-hooks-retry', number: 3, status: 'PASSED', mode: 'DEFAULT', rerun: false, hasRetries: true,
      startTime: '2026-11-01T04:15:29.108Z', endTime: '2026-11-01T04:15:29.936Z',
      statistics: { executions: { passed: 1, total: 1 } },
      attributes: pf,
    },
  ];
}

function localDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function distributeDefects(failed: number, rnd: () => number, recent: boolean): Partial<DefectCounts> {
  const out: Partial<DefectCounts> = {};
  const weights: [keyof DefectCounts, number][] = recent
    ? [['to_investigate', 0.7], ['product_bug', 0.15], ['automation_bug', 0.1], ['system_issue', 0.05]]
    : [['product_bug', 0.4], ['automation_bug', 0.35], ['system_issue', 0.15], ['to_investigate', 0.1]];
  for (let i = 0; i < failed; i++) {
    let r = rnd();
    for (const [k, w] of weights) {
      if ((r -= w) <= 0) {
        out[k] = (out[k] ?? 0) + 1;
        break;
      }
    }
  }
  return out;
}

function toRpDefects(d: Partial<DefectCounts> | undefined): RpLaunch['statistics']['defects'] {
  if (!d) return {};
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v).map(([k, v]) => [k, { total: v as number }]));
}

// ---------- synthetic scale-test projects (UX-06) ----------
//
// Clearly labelled, deterministic projects named "scale-NN-…" that reuse the stream templates above.
// They only exist when the page is opened with ?portfolio=20 or ?portfolio=50; the default
// 8-project portfolio is unchanged.

export const BASE_PROJECTS = 8;
export const SCALE_SIZES = [20, 50] as const;
const SCALE_WORDS = ['ledger', 'payments', 'onboarding', 'reference-data', 'reporting', 'fx-hub', 'custody', 'billing', 'kyc', 'limits', 'netting', 'audit'];
const SCALE_TEAMS = ['Clearing', 'Risk', 'Trading', 'Platform', 'Payments', 'Data Services', 'Custody'];

function syntheticSpecs(count: number): StreamSpec[] {
  const templates = SPECS.filter((t) => t.config.project !== 'treasury-ops');
  const out: StreamSpec[] = [];
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(hashSeed(`scale-${i}`));
    const project = `scale-${String(i + 1).padStart(2, '0')}-${SCALE_WORDS[i % SCALE_WORDS.length]}`;
    const team = SCALE_TEAMS[i % SCALE_TEAMS.length];
    const streams = 1 + Math.floor(rnd() * 3);
    const used = new Set<string>();
    for (let j = 0; j < streams; j++) {
      const t = templates[Math.floor(rnd() * templates.length)];
      if (used.has(t.config.id)) continue;
      used.add(t.config.id);
      out.push({ ...t, config: { ...t.config, project, team, description: `Synthetic scale-test stream (template: ${t.config.project}/${t.config.id})` } });
    }
  }
  return out;
}

/** Portfolio size requested by ?portfolio=20|50; anything else keeps the 8-project demo. */
export function requestedPortfolioSize(search: string): number {
  const n = Number(new URLSearchParams(search).get('portfolio'));
  return (SCALE_SIZES as readonly number[]).includes(n) ? n : BASE_PROJECTS;
}

export interface GeneratedDataset {
  generatedAt: Date;
  streams: StreamConfig[];
  launchesByProject: Map<string, RpLaunch[]>;
  /** Running launches and the rate (cases/min) at which the demo advances them. */
  runningRates: Map<number, { perMinute: number; cap: number }>;
  /** Synthetic scale-test projects (empty for the default demo). */
  syntheticProjects: string[];
}

export function generateDataset(now: Date, portfolioSize = BASE_PROJECTS): GeneratedDataset {
  const synthetic = syntheticSpecs(Math.max(0, portfolioSize - BASE_PROJECTS));
  const streams: StreamConfig[] = [];
  const byProject = new Map<string, RpLaunch[]>();
  const runningRates = new Map<number, { perMinute: number; cap: number }>();
  const push = (p: string, l: Omit<RpLaunch, 'id' | 'number'> & { id?: number; number?: number }) =>
    byProject.set(p, [...(byProject.get(p) ?? []), l as RpLaunch]);

  for (const spec of [...SPECS, ...synthetic]) {
    const config: StreamConfig = {
      ...DEFAULTS,
      ...spec.config,
      match: { 'pf.stream': spec.config.id.replace(/-(sit|uat|preprod|local)$/, ''), 'pf.env': spec.config.environment.toLowerCase() },
    };
    streams.push(config);
    const rnd = mulberry32(hashSeed(`${config.project}/${config.id}`));
    const attrsFor = (runType: string, start: Date, ciRun: string) => [
      { key: 'pf.stream', value: config.match['pf.stream'] },
      { key: 'pf.env', value: config.match['pf.env'] },
      { key: 'pf.run_type', value: runType },
      { key: 'pf.scope', value: 'full' },
      ...(spec.cycle ? [{ key: 'pf.cycle', value: spec.cycle }, { key: 'pf.business_date', value: localDateIso(start) }] : []),
      { key: 'ci.run_id', value: ciRun },
    ];
    const sha = () => Math.floor(rnd() * 0xfffffff).toString(16).padStart(7, '0');

    let latestFinish: Date;
    if (spec.latestLocalFinish) {
      const [h, m] = spec.latestLocalFinish;
      latestFinish = new Date(now);
      latestFinish.setHours(h, m, 0, 0);
      if (latestFinish > now) latestFinish = new Date(latestFinish.getTime() - 1440 * MIN);
    } else {
      latestFinish = new Date(now.getTime() - (spec.latestAgeMin ?? 60) * MIN);
    }

    for (let i = 0; i < spec.runs; i++) {
      const jitter = i === 0 ? 0 : (rnd() - 0.5) * 0.06 * spec.config.cadenceMinutes;
      const finish = new Date(latestFinish.getTime() - (i * spec.config.cadenceMinutes + jitter) * MIN);
      const duration = spec.durationMin * (i === 0 ? 1 : 0.9 + rnd() * 0.2);
      const start = new Date(finish.getTime() - duration * MIN);
      const total = i === 0 || !spec.olderTotal ? spec.baseTotal : spec.olderTotal;
      let o: RunOverride | undefined = i === 0 ? spec.latest : i === 1 ? spec.previous : undefined;
      if (!o) {
        const failed = rnd() < spec.failProb ? spec.failRange[0] + Math.floor(rnd() * (spec.failRange[1] - spec.failRange[0] + 1)) : 0;
        o = { status: failed ? 'FAILED' : 'PASSED', passed: total - failed, failed, defects: distributeDefects(failed, rnd, false) };
      }
      const failed = o.failed ?? 0;
      const skipped = o.skipped ?? 0;
      const execTotal = o.passed + failed + skipped;
      const ex: Record<string, number> = { total: execTotal };
      if (o.passed) ex.passed = o.passed;
      if (failed) ex.failed = failed;
      if (skipped) ex.skipped = skipped;
      push(config.project, {
        uuid: `${config.id}-${i}`,
        name: `${config.match['pf.stream']}-${config.match['pf.env']}-${sha()}`,
        status: o.status ?? (failed ? 'FAILED' : 'PASSED'),
        mode: 'DEFAULT',
        rerun: false,
        hasRetries: rnd() < 0.1,
        startTime: start.toISOString(),
        endTime: finish.toISOString(),
        statistics: { executions: ex, defects: toRpDefects(o.defects) },
        attributes: attrsFor(spec.runType, start, `gl-${880000 + Math.floor(rnd() * 9000)}`),
      });
    }

    if (spec.running) {
      const latestAge = (now.getTime() - latestFinish.getTime()) / MIN;
      if (!spec.running.minLatestAgeMin || latestAge > spec.running.minLatestAgeMin) {
        const start = new Date(now.getTime() - spec.running.startedAgoMin * MIN);
        const executed = Math.round(spec.baseTotal * spec.running.ratio);
        const uuid = `${config.id}-running`;
        push(config.project, {
          uuid,
          name: `${config.match['pf.stream']}-${config.match['pf.env']}-${sha()}`,
          status: 'IN_PROGRESS',
          mode: 'DEFAULT',
          rerun: false,
          hasRetries: false,
          startTime: start.toISOString(),
          endTime: null,
          statistics: { executions: { total: executed, passed: executed - spec.running.failed, failed: spec.running.failed } },
          attributes: attrsFor(spec.runType, start, `gl-${890000 + Math.floor(rnd() * 9000)}`),
        });
        runningRates.set(hashSeed(uuid), { perMinute: spec.baseTotal / spec.durationMin, cap: spec.baseTotal - 1 });
      }
    }

    for (const ex of spec.excluded ?? []) {
      const finish = new Date(now.getTime() - ex.agoMin * MIN);
      const start = new Date(finish.getTime() - spec.durationMin * 0.6 * MIN);
      const e: Record<string, number> = { total: ex.total };
      if (ex.passed) e.passed = ex.passed;
      if (ex.failed) e.failed = ex.failed;
      push(config.project, {
        uuid: `${config.id}-ex-${ex.agoMin}`,
        name: `${config.match['pf.stream']}-${ex.runType}-${sha()}`,
        status: ex.failed ? 'FAILED' : 'PASSED',
        mode: 'DEFAULT',
        rerun: false,
        hasRetries: false,
        startTime: start.toISOString(),
        endTime: finish.toISOString(),
        statistics: { executions: e, defects: ex.failed ? { to_investigate: { total: ex.failed } } : {} },
        attributes: attrsFor(ex.runType, start, `gl-local-${ex.agoMin}`),
      });
    }
  }

  // Assign RP-like ids (ascending by start time) and per-name numbers, per project.
  for (const [project, launches] of byProject) {
    launches.sort((a, b) => a.startTime.localeCompare(b.startTime));
    let id = 1000 + (hashSeed(project) % 7000);
    launches.forEach((l) => {
      l.id = id;
      l.number = 1;
      id += 1 + (hashSeed(l.uuid) % 3);
    });
    for (const l of launches) {
      const rate = runningRates.get(hashSeed(l.uuid));
      if (rate) {
        runningRates.delete(hashSeed(l.uuid));
        runningRates.set(l.id, rate);
      }
    }
  }

  streams.push(REAL_STREAM);
  byProject.set('superadmin_personal', realLaunches());

  return { generatedAt: now, streams, launchesByProject: byProject, runningRates, syntheticProjects: [...new Set(synthetic.map((s) => s.config.project))] };
}

/** Demo viewer: member of every project except `treasury-ops`. */
export const DEMO_VIEWER = {
  login: 'm.chen',
  displayName: 'Mei Chen',
  department: 'Post-Trade & Risk Technology',
  projects: [
    'posttrade-clearing',
    'risk-engine',
    'settlement-gateway',
    'market-data',
    'pricing-service',
    'member-portal',
    'collateral-service',
    'superadmin_personal',
  ],
};

/** Demo outage: the pricing-service project API answers 503. */
export const DEMO_OUTAGES: Record<string, { httpStatus: number; sinceMinAgo: number; lastGoodMinAgo: number }> = {
  'pricing-service': { httpStatus: 503, sinceMinAgo: 18, lastGoodMinAgo: 62 },
};
