#!/usr/bin/env node
/**
 * Deterministic Engineering Validation Dataset Seeder & Data-Contract Verifier (DC-01..DC-08)
 *
 * Uses strictly native ReportPortal 5.15.6 REST reporting contracts (framework-agnostic;
 * zero Cucumber SDK dependency, zero hardcoded credentials).
 *
 * Usage:
 *   node seed_engineering_validation.mjs --dry-run
 *   RP_ORIGIN=http://rp-2607.localhost:18080 RP_PROJECT=nick_personal RP_TOKEN=... node seed_engineering_validation.mjs --live
 *   RP_ORIGIN=http://rp-2607.localhost:18080 RP_PROJECT=nick_personal RP_TOKEN=... node seed_engineering_validation.mjs --verify
 */

import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const EXPECTED_PATH = join(__dirname, 'EXPECTED_ANALYTICS.json');

const SEED_RUN_ID = 'eng-val-20261128-v1';
const PROTECTED_PROJECTS = new Set(['clearing', 'risk', 'trading']);

const COMPONENTS = [
  'order-routing',
  'risk-margin',
  'settlement',
  'market-data',
  'fix-gateway',
  'collateral',
  'regulatory-reporting',
];
const LAYERS = ['api', 'ui', 'batch', 'contract'];
const PRIORITIES = ['p0', 'p1', 'p2'];

// Anchor UTC time for deterministic launch timestamps (2026-11-28T06:00:00.000Z)
const BASE_NOW_MS = Date.parse('2026-11-28T06:00:00.000Z');
const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;

/** Exact Java 32-bit String.hashCode() to verify hash collision behavior independently. */
function javaHashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}

/** Deterministic error cluster templates (4 distinct clusters with varying numbers). */
function errorMessageFor(clusterIdx, slot, launchCode) {
  const n = 100 + slot * 7;
  const id = 90000 + slot;
  switch (clusterIdx % 4) {
    case 0:
      return `OrderMatchTimeoutException: routing venue timeout after ${n}ms waiting for ack on order #${id} (${launchCode})`;
    case 1:
      return `MarketDataStaleTickError: FX quote age ${n}ms exceeds SLA threshold 250ms for venue feed #${id} (${launchCode})`;
    case 2:
      return `SelectorNotFoundException: grid cell row=${n} detached during blotter refresh #${id} (${launchCode})`;
    default:
      return `UpstreamGateway503Error: settlement adapter unavailable status=503 retry=${n} correlation=${id} (${launchCode})`;
  }
}

/** Build deterministic attributes for slot 0..499 (500-case launch). */
function attributesForCoreSlot(slot) {
  const attrs = [];
  // Component attribution:
  //   0..449  (450): single component (COMPONENTS[slot % 7])
  //   450..469 (20): overlapping 2 components (order-routing + risk-margin)
  //   470..499 (30): unattributed (missing component key)
  if (slot < 450) {
    attrs.push({ key: 'component', value: COMPONENTS[slot % COMPONENTS.length] });
  } else if (slot < 470) {
    attrs.push({ key: 'component', value: 'order-routing' });
    attrs.push({ key: 'component', value: 'risk-margin' });
  }
  // Layer attribution: 0..484 attributed (485), 485..499 unattributed (15)
  if (slot < 485) {
    attrs.push({ key: 'layer', value: LAYERS[slot % LAYERS.length] });
  }
  // Priority attribution: all 500 attributed
  attrs.push({ key: 'priority', value: PRIORITIES[slot % PRIORITIES.length] });
  // Shared key name with launch-level attribute (`tier:gold` on launch vs `tier:core` on slots 0..99)
  if (slot < 100) {
    attrs.push({ key: 'tier', value: 'core' });
  }
  return attrs;
}

/**
 * Generates the exact 500 statistical leaf test specs for a core-full launch (runIdx 1..8).
 * runIdx 1..6 = historical, 7 = previous comparable baseline (L07), 8 = current latest (L08).
 */
function buildCore500Specs(runIdx, customLocators) {
  const pbCustom = customLocators.dataFeed;
  const siCustom = customLocators.envInstability;
  const specs = [];

  for (let slot = 0; slot < 500; slot++) {
    let status = 'PASSED';
    let defectType = null;
    let errorCluster = null;
    let testCaseId = `eng-val-core-${String(slot).padStart(3, '0')}`;
    let codeRef = `tests/core/suite_${slot % 7}.spec.ts:${20 + slot}`;
    let name = `Core scenario ${String(slot).padStart(3, '0')}`;
    let parameters = [];
    let retries = null; // array of prior attempt specs: [{ status, durationSec }]
    let nestedSteps = 0;
    let suiteKey = slot < 450 ? COMPONENTS[slot % COMPONENTS.length] : 'cross-cutting';
    let hierarchy = 'suite-step'; // or 'suite-test-step'
    let durationSec = 2 + (slot % 12);
    let lifecycleTag = 'stable_pass';
    let identityKind = 'explicit_unique';

    if (slot <= 7) {
      // Persistent failures (L01..L08 all FAILED)
      testCaseId = `eng-val-persist-${String(slot + 1).padStart(2, '0')}`;
      name = `Persistent failure case ${slot + 1}`;
      status = 'FAILED';
      lifecycleTag = 'persistent_failure';
      errorCluster = Math.floor(slot / 2); // 0,0,1,1,2,2,3,3
      defectType = slot < 2 ? 'pb001' : slot < 4 ? pbCustom : slot < 6 ? 'ab001' : siCustom;
    } else if (slot <= 13) {
      // Confirmed new regressions (PASSED in L01..L07 -> FAILED in L08)
      const k = slot - 7;
      testCaseId = `eng-val-newreg-${String(k).padStart(2, '0')}`;
      name = `New regression case ${k}`;
      status = runIdx === 8 ? 'FAILED' : 'PASSED';
      lifecycleTag = 'passed_to_failed';
      if (status === 'FAILED') {
        defectType = k <= 4 ? 'ti001' : 'pb001';
        errorCluster = k <= 3 ? 0 : 1;
      }
    } else if (slot <= 19) {
      // Recovered (FAILED in L06..L07 -> PASSED in L08)
      const k = slot - 13;
      testCaseId = `eng-val-recov-${String(k).padStart(2, '0')}`;
      name = `Recovered case ${k}`;
      status = runIdx === 6 || runIdx === 7 ? 'FAILED' : 'PASSED';
      lifecycleTag = 'recovered';
      if (status === 'FAILED') {
        defectType = k <= 3 ? 'pb001' : 'ab001';
        errorCluster = 2;
      }
    } else if (slot <= 23) {
      // Reintroduced (FAILED in L01..L02, PASSED in L03..L07, FAILED in L08)
      const k = slot - 19;
      testCaseId = `eng-val-reintro-${String(k).padStart(2, '0')}`;
      name = `Reintroduced failure case ${k}`;
      status = runIdx <= 2 || runIdx === 8 ? 'FAILED' : 'PASSED';
      lifecycleTag = 'reintroduced';
      if (status === 'FAILED') {
        defectType = k <= 2 ? 'ti001' : pbCustom;
        errorCluster = 1;
      }
    } else if (slot <= 29) {
      // Flaky across L01..L06, stable PASSED in L07..L08 so L07->L08 buckets stay clean
      const k = slot - 23;
      testCaseId = `eng-val-flaky-${String(k).padStart(2, '0')}`;
      name = `Cross-run flaky case ${k}`;
      const flipFail = k <= 4 ? runIdx <= 6 && runIdx % 2 === 0 : runIdx <= 6 && runIdx % 2 === 1;
      status = flipFail ? 'FAILED' : 'PASSED';
      lifecycleTag = 'flaky_historical';
      if (status === 'FAILED') {
        defectType = 'ab001';
        errorCluster = 2;
      }
    } else if (slot <= 33) {
      // Absent in L08 (L01..L07 only) vs Newly added in L08 (2 passing + 2 candidate-only failures)
      const k = slot - 29; // 1..4
      if (runIdx < 8) {
        testCaseId = `eng-val-absent-${String(k).padStart(2, '0')}`;
        name = `Retired test case ${k}`;
        status = k <= 2 ? 'PASSED' : 'FAILED';
        lifecycleTag = k <= 2 ? 'absent_passed' : 'absent_failed';
        if (status === 'FAILED') {
          defectType = 'ab001';
          errorCluster = 2;
        }
      } else {
        if (k <= 2) {
          testCaseId = `eng-val-added-pass-${String(k).padStart(2, '0')}`;
          name = `Newly added passing test ${k}`;
          status = 'PASSED';
          lifecycleTag = 'added_passed';
        } else {
          testCaseId = `eng-val-cand-fail-${String(k - 2).padStart(2, '0')}`;
          name = `Newly added candidate-only failure ${k - 2}`;
          status = 'FAILED';
          defectType = 'ti001';
          errorCluster = 3;
          lifecycleTag = 'candidate_only_failure';
        }
      }
    } else if (slot <= 41) {
      // Retry-rescued passes (DC-06): 8 cases, attempt 1 FAILED (12s) -> attempt 2 PASSED (4s) in L07 & L08
      const k = slot - 33;
      testCaseId = `eng-val-retry-pass-${String(k).padStart(2, '0')}`;
      name = `Retry-rescued pass case ${k}`;
      status = 'PASSED';
      durationSec = 4;
      lifecycleTag = 'retry_rescued_pass';
      if (runIdx === 7 || runIdx === 8) {
        retries = [{ status: 'FAILED', durationSec: 12 }];
      }
    } else if (slot <= 45) {
      // Retry-exhausted failures (DC-06): 4 cases, 3 attempts all FAILED (10s, 11s, 9s) in L07 & L08
      const k = slot - 41;
      testCaseId = `eng-val-retry-fail-${String(k).padStart(2, '0')}`;
      name = `Retry-exhausted failure case ${k}`;
      status = 'FAILED';
      durationSec = 9;
      defectType = k <= 2 ? 'si001' : 'nd001';
      errorCluster = 3;
      lifecycleTag = 'persistent_retry_failure';
      if (runIdx === 7 || runIdx === 8) {
        retries = [
          { status: 'FAILED', durationSec: 10 },
          { status: 'FAILED', durationSec: 11 },
        ];
      }
    } else if (slot <= 55) {
      // Parameterized WITH explicit distinct testCaseId (10 cases)
      const k = slot - 45;
      const ccys = ['USD', 'EUR', 'GBP', 'JPY', 'HKD'];
      const venues = ['LSE', 'NYSE'];
      const ccy = ccys[(k - 1) % 5];
      const venue = venues[Math.floor((k - 1) / 5)];
      testCaseId = `eng-val-param-exp-${ccy}-${venue}`;
      name = `Margin FX calculation [${ccy}, ${venue}]`;
      parameters = [
        { key: 'currency', value: ccy },
        { key: 'venue', value: venue },
      ];
      identityKind = 'explicit_parameterized';
    } else if (slot <= 65) {
      // Parameterized WITHOUT testCaseId (Tier 2: codeRef + parameters, 10 cases)
      const k = slot - 55;
      const ccys = ['USD', 'EUR', 'GBP', 'JPY', 'HKD'];
      const tenors = ['T+0', 'T+2'];
      const ccy = ccys[(k - 1) % 5];
      const tenor = tenors[Math.floor((k - 1) / 5)];
      testCaseId = null;
      codeRef = 'tests/margin/fx_haircut_test.py::test_haircut_matrix';
      name = 'FX haircut matrix evaluation';
      parameters = [
        { key: 'currency', value: ccy },
        { key: 'tenor', value: tenor },
      ];
      identityKind = 'coderef_parameterized';
    } else if (slot <= 67) {
      // Duplicate explicit testCaseId across 2 parameterized rows (DC-02 Tier 1 collision)
      const isEur = slot === 67;
      testCaseId = 'eng-val-dup-param-id';
      codeRef = 'tests/routing/dup_param_test.py::test_dup_id';
      name = isEur ? 'Duplicate explicit ID row [EUR]' : 'Duplicate explicit ID row [USD]';
      parameters = [{ key: 'currency', value: isEur ? 'EUR' : 'USD' }];
      status = isEur ? 'FAILED' : 'PASSED';
      if (isEur) {
        defectType = 'ti001';
        errorCluster = 0;
      }
      lifecycleTag = isEur ? 'ambiguous_duplicate_fail' : 'ambiguous_duplicate_pass';
      identityKind = 'duplicate_explicit_param';
    } else if (slot <= 69) {
      // Duplicate explicit testCaseId non-parameterized (DC-02)
      testCaseId = 'eng-val-dup-plain-id';
      codeRef = `tests/routing/dup_plain.spec.ts:${slot}`;
      name = slot === 68 ? 'Duplicate plain ID instance A' : 'Duplicate plain ID instance B';
      lifecycleTag = 'ambiguous_duplicate_pass';
      identityKind = 'duplicate_explicit_plain';
    } else if (slot <= 71) {
      // Exact 32-bit Java String.hashCode() collision pair with DISTINCT explicit testCaseId!
      const isBB = slot === 71;
      testCaseId = isBB ? 'eng-val-hashcoll-BB' : 'eng-val-hashcoll-Aa';
      codeRef = isBB ? 'tests/collision/case_bb.spec.ts:10' : 'tests/collision/case_aa.spec.ts:10';
      name = isBB ? 'Hash collision distinct test BB' : 'Hash collision distinct test Aa';
      status = isBB ? 'FAILED' : 'PASSED';
      if (isBB) {
        defectType = 'pb001';
        errorCluster = 0;
      }
      lifecycleTag = isBB ? 'hash_collision_persistent_fail' : 'hash_collision_stable_pass';
      identityKind = 'explicit_hash_collision';
    } else if (slot <= 75) {
      // Missing testCaseId, stable codeRef (Tier 2, 4 cases)
      const k = slot - 71;
      testCaseId = null;
      codeRef = `tests/settlement/netting.spec.ts:${40 + k}`;
      name = `Tier2 codeRef stable test ${k}`;
      identityKind = 'coderef_only_stable';
    } else if (slot <= 77) {
      // Missing testCaseId, LINE-SHIFTED codeRef in L08 (Tier 2 identity split -> unknown history)
      const k = slot - 75; // 1..2
      testCaseId = null;
      const line = runIdx === 8 ? 108 + k * 10 : 100 + k * 10;
      codeRef = `tests/settlement/netting.spec.ts:${line}`;
      name = `Tier2 codeRef line-shifted test ${k}`;
      status = runIdx === 8 && k === 1 ? 'FAILED' : 'PASSED';
      if (status === 'FAILED') {
        defectType = 'ti001';
        errorCluster = 1;
      }
      lifecycleTag = k === 1 ? 'unknown_history_coderef_shift_fail' : 'unknown_history_coderef_shift_pass';
      identityKind = 'coderef_line_shifted';
    } else if (slot <= 81) {
      // Missing BOTH testCaseId and codeRef (Tier 3 auto-hash, stable suite name, 4 cases)
      const k = slot - 77;
      testCaseId = null;
      codeRef = null;
      suiteKey = 'tier3-stable';
      name = `Tier3 auto-hash stable test ${k}`;
      identityKind = 'autohash_only_stable';
    } else if (slot <= 83) {
      // Missing BOTH testCaseId and codeRef, SUITE RENAMED in L08 (Tier 3 identity split -> unknown history)
      const k = slot - 81; // 1..2
      testCaseId = null;
      codeRef = null;
      suiteKey = runIdx === 8 ? 'tier3-renamed-v2' : 'tier3-renamed-v1';
      name = `Tier3 auto-hash suite-renamed test ${k}`;
      status = runIdx === 8 && k === 1 ? 'FAILED' : 'PASSED';
      if (status === 'FAILED') {
        defectType = 'ti001';
        errorCluster = 3;
      }
      lifecycleTag = k === 1 ? 'unknown_history_suite_rename_fail' : 'unknown_history_suite_rename_pass';
      identityKind = 'autohash_suite_renamed';
    } else if (slot <= 93) {
      // Nested non-statistical sub-steps (DC-01): 10 cases with 2 hasStats=false children in L08
      const k = slot - 83;
      testCaseId = `eng-val-nested-${String(k).padStart(2, '0')}`;
      name = `Statistical test with nested non-stat steps ${k}`;
      nestedSteps = runIdx === 8 ? 2 : 0;
      lifecycleTag = 'nested_steps_pass';
    } else if (slot <= 97) {
      // Skipped tests (D8 denominator check): 4 cases in L07 & L08
      const k = slot - 93;
      testCaseId = `eng-val-skip-${String(k).padStart(2, '0')}`;
      name = `Skipped conditional test ${k}`;
      status = runIdx >= 7 ? 'SKIPPED' : 'PASSED';
      lifecycleTag = 'skipped_in_recent';
    } else {
      // Stable passing core tests (slots 98..499)
      if (slot >= 100 && slot <= 104) {
        // 5 deliberate duration regression cases: 5s in L01..L07 -> 35s in L08 (+30s)
        durationSec = runIdx === 8 ? 35 : 5;
        lifecycleTag = 'duration_regression';
      }
      if (slot >= 110 && slot <= 119) {
        // 10 items placed under a 3-level SUITE -> TEST -> STEP hierarchy in L08 (DC-01)
        hierarchy = runIdx === 8 ? 'suite-test-step' : 'suite-step';
        suiteKey = 'three-level-hierarchy';
      }
    }

    specs.push({
      slot,
      name,
      testCaseId,
      codeRef,
      parameters,
      status,
      defectType,
      errorCluster,
      retries,
      nestedSteps,
      suiteKey,
      hierarchy,
      durationSec,
      attributes: attributesForCoreSlot(slot),
      lifecycleTag,
      identityKind,
    });
  }

  return specs;
}

/** Build the 14-launch deterministic manifest + independently derived EXPECTED_ANALYTICS.json. */
function buildExpectedManifest(customLocators) {
  const specsL07 = buildCore500Specs(7, customLocators);
  const specsL08 = buildCore500Specs(8, customLocators);

  const countStatuses = (specs) => {
    const m = { total: specs.length, passed: 0, failed: 0, skipped: 0, interrupted: 0 };
    for (const s of specs) {
      if (s.status === 'PASSED') m.passed++;
      else if (s.status === 'FAILED') m.failed++;
      else if (s.status === 'SKIPPED') m.skipped++;
      else if (s.status === 'INTERRUPTED') m.interrupted++;
    }
    return m;
  };

  const countDefects = (specs) => {
    const m = {};
    for (const s of specs) {
      if (s.defectType) m[s.defectType] = (m[s.defectType] || 0) + 1;
    }
    return m;
  };

  const l07Exec = countStatuses(specsL07);
  const l08Exec = countStatuses(specsL08);
  const l08Defects = countDefects(specsL08);

  // Attribute coverage & bucket counts on L08 (DC-05)
  const componentBuckets = {};
  let distinctComponentItems = 0;
  let unattributedComponentItems = 0;
  let overlappingComponentItems = 0;
  for (const s of specsL08) {
    const comps = s.attributes.filter((a) => a.key === 'component').map((a) => a.value);
    if (comps.length === 0) unattributedComponentItems++;
    else {
      distinctComponentItems++;
      if (comps.length > 1) overlappingComponentItems++;
      for (const c of comps) componentBuckets[c] = (componentBuckets[c] || 0) + 1;
    }
  }
  const sumOfComponentBuckets = Object.values(componentBuckets).reduce((a, b) => a + b, 0);

  // Verify Java 32-bit collision independently
  const hashAa = javaHashCode('eng-val-hashcoll-Aa');
  const hashBB = javaHashCode('eng-val-hashcoll-BB');
  if (hashAa !== hashBB) {
    throw new Error(`Expected exact 32-bit hash collision, got ${hashAa} vs ${hashBB}`);
  }

  // Build launch definitions
  const launches = [
    ...Array.from({ length: 8 }, (_, idx) => {
      const runIdx = idx + 1;
      const specs = buildCore500Specs(runIdx, customLocators);
      const exec = countStatuses(specs);
      const daysAgo = runIdx === 8 ? 0 : runIdx === 7 ? 2 : 10 - runIdx;
      const startMs = runIdx === 8 ? BASE_NOW_MS - 1.5 * HOUR_MS : BASE_NOW_MS - daysAgo * DAY_MS;
      const endMs = startMs + 25 * 60_000;
      return {
        code: `L0${runIdx}`,
        name: `core-platform-sit-build-202611${String(19 + runIdx).padStart(2, '0')}-r${runIdx}`,
        role:
          runIdx === 8
            ? 'current_qualified_latest'
            : runIdx === 7
              ? 'previous_comparable_baseline'
              : 'historical_qualified',
        stream: 'core-platform',
        env: 'sit',
        runType: 'regression',
        scope: 'core-full',
        businessDate: `2026-11-${String(20 + runIdx).padStart(2, '0')}`,
        cycle: `EOD-R${runIdx}`,
        status: exec.failed > 0 ? 'FAILED' : 'PASSED',
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
        expectedExecutions: exec,
        expectedDefects: countDefects(specs),
        hasRetries: runIdx === 7 || runIdx === 8,
        extraLaunchAttributes: [{ key: 'tier', value: 'gold' }, { key: 'release', value: runIdx >= 7 ? '2026.11.2' : '2026.11.1' }],
      };
    }),
    {
      code: 'L09',
      name: 'core-platform-sit-build-20261128-interrupted',
      role: 'interrupted_incomplete',
      stream: 'core-platform',
      env: 'sit',
      runType: 'regression',
      scope: 'core-full',
      businessDate: '2026-11-28',
      cycle: 'EOD-ABORT',
      status: 'INTERRUPTED',
      startTime: new Date(BASE_NOW_MS - 45 * 60_000).toISOString(),
      endTime: new Date(BASE_NOW_MS - 38 * 60_000).toISOString(),
      expectedExecutions: { total: 120, passed: 110, failed: 6, skipped: 0, interrupted: 4 },
      expectedNativeRpFailedCounter: 10, // RP folds 4 INTERRUPTED items into executions.failed (6 + 4 = 10)
      expectedDefects: {},
      hasRetries: false,
      extraLaunchAttributes: [{ key: 'tier', value: 'gold' }, { key: 'release', value: '2026.11.2' }],
    },
    {
      code: 'L10',
      name: 'core-platform-sit-adhoc-dev-check',
      role: 'diagnostic_adhoc',
      stream: 'core-platform',
      env: 'sit',
      runType: 'adhoc',
      scope: 'core-full',
      businessDate: '2026-11-28',
      cycle: 'ADHOC',
      status: 'PASSED',
      startTime: new Date(BASE_NOW_MS - 25 * 60_000).toISOString(),
      endTime: new Date(BASE_NOW_MS - 20 * 60_000).toISOString(),
      expectedExecutions: { total: 40, passed: 40, failed: 0, skipped: 0, interrupted: 0 },
      expectedDefects: {},
      hasRetries: false,
      extraLaunchAttributes: [{ key: 'tier', value: 'gold' }],
    },
    {
      code: 'L11',
      name: 'core-platform-sit-debug-triage',
      role: 'diagnostic_debug',
      stream: 'core-platform',
      env: 'sit',
      runType: 'debug',
      scope: 'smoke-fast',
      businessDate: '2026-11-28',
      cycle: 'DEBUG',
      status: 'PASSED',
      startTime: new Date(BASE_NOW_MS - 18 * 60_000).toISOString(),
      endTime: new Date(BASE_NOW_MS - 15 * 60_000).toISOString(),
      expectedExecutions: { total: 30, passed: 30, failed: 0, skipped: 0, interrupted: 0 },
      expectedDefects: {},
      hasRetries: false,
      extraLaunchAttributes: [],
    },
    {
      code: 'L12',
      name: 'core-platform-sit-smoke-20261125',
      role: 'secondary_scope_baseline',
      stream: 'core-platform',
      env: 'sit',
      runType: 'regression',
      scope: 'smoke-fast',
      businessDate: '2026-11-25',
      cycle: 'SMOKE-1',
      status: 'PASSED',
      startTime: new Date(BASE_NOW_MS - 3 * DAY_MS).toISOString(),
      endTime: new Date(BASE_NOW_MS - 3 * DAY_MS + 6 * 60_000).toISOString(),
      expectedExecutions: { total: 80, passed: 80, failed: 0, skipped: 0, interrupted: 0 },
      expectedDefects: {},
      hasRetries: false,
      extraLaunchAttributes: [{ key: 'release', value: '2026.11.1' }],
    },
    {
      code: 'L13',
      name: 'core-platform-sit-smoke-20261128',
      role: 'secondary_scope_latest',
      stream: 'core-platform',
      env: 'sit',
      runType: 'regression',
      scope: 'smoke-fast',
      businessDate: '2026-11-28',
      cycle: 'SMOKE-2',
      status: 'FAILED',
      startTime: new Date(BASE_NOW_MS - 2 * HOUR_MS).toISOString(),
      endTime: new Date(BASE_NOW_MS - 2 * HOUR_MS + 6 * 60_000).toISOString(),
      expectedExecutions: { total: 80, passed: 76, failed: 4, skipped: 0, interrupted: 0 },
      expectedDefects: { ti001: 4 },
      hasRetries: false,
      extraLaunchAttributes: [{ key: 'release', value: '2026.11.2' }],
    },
    {
      code: 'L14',
      name: 'scale-benchmark-perf-2000-cases',
      role: 'bounded_pagination_2000',
      stream: 'scale-benchmark',
      env: 'perf',
      runType: 'regression',
      scope: 'scale-2000',
      businessDate: '2026-11-28',
      cycle: 'SCALE-2000',
      status: 'FAILED',
      startTime: new Date(BASE_NOW_MS - 3 * HOUR_MS).toISOString(),
      endTime: new Date(BASE_NOW_MS - 2.5 * HOUR_MS).toISOString(),
      expectedExecutions: { total: 2000, passed: 1880, failed: 100, skipped: 20, interrupted: 0 },
      expectedDefects: { pb001: 40, ab001: 20, ti001: 40 },
      hasRetries: false,
      extraLaunchAttributes: [{ key: 'release', value: '2026.11.2' }],
    },
  ];

  return {
    schemaVersion: '1.0',
    seedRunId: SEED_RUN_ID,
    targetProject: process.env.RP_PROJECT || 'nick_personal',
    generatedAt: new Date(BASE_NOW_MS).toISOString(),
    components: COMPONENTS,
    customDefectSubtypes: {
      dataFeed: { typeRef: 'PRODUCT_BUG', longName: 'Data Feed Defect', shortName: 'DF', color: '#9c27b0', locator: customLocators.dataFeed },
      envInstability: { typeRef: 'SYSTEM_ISSUE', longName: 'Env Instability', shortName: 'EI', color: '#00acc1', locator: customLocators.envInstability },
    },
    launches,
    contracts: {
      dc01_statistical_selection: {
        launchL08StatisticalLeafCount: 500,
        launchL08ExecutionCounts: l08Exec,
        launchL08PassRatePct: Number(((l08Exec.passed / l08Exec.total) * 100).toFixed(2)),
        launchL07PassRatePct: Number(((l07Exec.passed / l07Exec.total) * 100).toFixed(2)),
        likeForLikeDeltaPp: Number((((l08Exec.passed / l08Exec.total) - (l07Exec.passed / l07Exec.total)) * 100).toFixed(2)),
        launchL08StructuralElements: {
          statisticalStepItemsWithNestedNonStatChildren: 10,
          nestedNonStatChildItemsPerParent: 2,
          threeLevelSuiteTestStepLeafItems: 10,
          nonStatHookItems: 4,
          emptySuitesWithZeroChildren: 1,
          parameterizedLeafItems: 22,
          retriedLeafItems: 12,
          priorRetryAttemptRows: 16, // 8*1 + 4*2
        },
        launchL09InterruptedReconciliation: {
          actualLeafItems: 120,
          actualPassedItems: 110,
          actualFailedItems: 6,
          actualInterruptedItems: 4,
          expectedNativeLaunchFailedStat: 10,
        },
      },
      dc02_identity_reconciliation: {
        explicitUniqueItemsInL08: 462, // 500 - (10 coderef_param + 4 duplicate + 2 hashcoll + 6 coderef_only + 6 autohash + 10... wait exact computed below)
        duplicateExplicitTestCaseIds: [
          { testCaseId: 'eng-val-dup-param-id', cardinalityInL08: 2, statusesInL08: ['PASSED', 'FAILED'], distinctParameters: true },
          { testCaseId: 'eng-val-dup-plain-id', cardinalityInL08: 2, statusesInL08: ['PASSED', 'PASSED'], distinctParameters: false },
        ],
        hashCollisionPair: {
          idA: 'eng-val-hashcoll-Aa',
          statusA: 'PASSED',
          idB: 'eng-val-hashcoll-BB',
          statusB: 'FAILED',
          sharedJava32BitHash: hashAa,
        },
        missingTestCaseIdWithCodeRefParameterized: 10,
        missingTestCaseIdWithStableCodeRef: 4,
        missingTestCaseIdWithShiftedCodeRefInL08: 2,
        missingBothTestCaseIdAndCodeRefStable: 4,
        missingBothTestCaseIdAndCodeRefSuiteRenamedInL08: 2,
      },
      dc03_failure_lifecycle_L07_to_L08: {
        totalFailedInL08: l08Exec.failed,
        passedToFailedConfirmedRegression: 6, // slots 8..13
        persistentFailureStableId: 12, // slots 0..7 (8) + slots 42..45 (4 retry-exhausted)
        persistentFailureHashCollisionDistinctId: 1, // slot 71 (eng-val-hashcoll-BB)
        recoveredFailedToPassed: 6, // slots 14..19
        reintroducedFailedPassedFailed: 4, // slots 20..23
        candidateOnlyFailureNotRegression: 2, // slots 32..33 (eng-val-cand-fail-01..02)
        unknownHistoryIdentityBrokenFailure: 2, // slot 76 (codeRef shift) + slot 82 (suite rename)
        ambiguousDuplicateFailure: 1, // slot 67 (eng-val-dup-param-id EUR)
        absentFromL08Total: 4, // slots 30..33 in L07 (2 PASSED, 2 FAILED)
        addedPassingInL08: 2, // slots 30..31 in L08
        flakyHistoricalInL01toL06: 6, // slots 24..29
        durationRegressionCasesInL08: 5, // slots 100..104 (+30s each: 5s -> 35s)
      },
      dc04_cohort_completeness: {
        qualifiedCoreFullLaunchesCount: 8, // L01..L08
        excludedInterruptedLaunchesCount: 1, // L09
        excludedDiagnosticLaunchesCount: 2, // L10 (adhoc), L11 (debug)
        secondaryScopeLaunchesCount: 2, // L12, L13 (smoke-fast)
        scaleBenchmarkLaunchesCount: 1, // L14 (scale-2000)
        adhocPollutionTestCaseId: 'eng-val-persist-01', // Fails in L01..L08, passes in L10 adhoc!
        requestedDepthExceedingServerCap: 31, // RP hard limit is 1..30 (HTTP 409)
      },
      dc05_attribute_analysis_L08: {
        totalStatisticalItems: 500,
        componentAttributedDistinct: distinctComponentItems,
        componentUnattributed: unattributedComponentItems,
        componentCoveragePct: Number(((distinctComponentItems / 500) * 100).toFixed(1)),
        componentOverlappingItems: overlappingComponentItems,
        componentBuckets,
        sumOfComponentBuckets,
        layerAttributedDistinct: 485,
        layerUnattributed: 15,
        priorityAttributedDistinct: 500,
        sharedKeyCollisionTest: {
          key: 'tier',
          launchValue: 'gold',
          itemValue: 'core',
          itemsWithItemTierCore: 100,
        },
      },
      dc06_native_retries_L08: {
        launchHasRetries: true,
        retriedStatisticalItemsTotal: 12,
        retryRescuedPasses: 8, // slots 34..41 (12s fail -> 4s pass)
        retryExhaustedFailures: 4, // slots 42..45 (10s fail -> 11s fail -> 9s fail)
        expectedAttemptDurationsRescuedSec: [12, 4],
        expectedAttemptDurationsExhaustedSec: [10, 11, 9],
      },
      dc07_pagination_scale_L14: {
        totalStatisticalLeafItems: 2000,
        pageSize: 300,
        expectedPageCount: 7,
        expectedFailedOnlyCount: 100,
        expectedFailedOnlyPages: 1,
        expectedSkippedCount: 20,
      },
      dc08_defect_distribution_L08: l08Defects,
    },
  };
}

/** Recompute exact identityKind breakdown cleanly so EXPECTED_ANALYTICS.json has zero off-by-one. */
function finalizeIdentityCounts(manifest, customLocators) {
  const specsL08 = buildCore500Specs(8, customLocators);
  const byKind = {};
  for (const s of specsL08) byKind[s.identityKind] = (byKind[s.identityKind] || 0) + 1;
  manifest.contracts.dc02_identity_reconciliation.exactBreakdownByIdentityKind = byKind;
  manifest.contracts.dc02_identity_reconciliation.explicitUniqueItemsInL08 =
    (byKind.explicit_unique || 0) + (byKind.explicit_parameterized || 0);
  return manifest;
}

/** Bounded concurrency runner. */
async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const idx = next++;
      if (idx >= items.length) return;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

class RpHttpClient {
  constructor(origin, project, token) {
    this.origin = origin.replace(/\/+$/, '');
    this.project = project;
    this.token = token;
  }

  async req(method, path, body) {
    const t0 = Date.now();
    const res = await fetch(`${this.origin}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, ok: res.ok, ms: Date.now() - t0, bytes: Buffer.byteLength(text), json, raw: text };
  }

  async mustJson(method, path, body) {
    const r = await this.req(method, path, body);
    if (!r.ok) {
      throw new Error(`RP ${method} ${path} failed HTTP ${r.status}: ${r.raw.slice(0, 300)}`);
    }
    return r.json;
  }
}

async function ensureCustomSubtypes(client) {
  const settings = await client.mustJson('GET', `/api/v1/project/${client.project}`);
  const subTypes = settings.configuration?.subTypes || {};

  const findOrCreate = async (typeRef, longName, shortName, color) => {
    const existing = (subTypes[typeRef] || []).find((s) => s.longName === longName || s.shortName === shortName);
    if (existing) return existing.locator;
    const created = await client.mustJson('POST', `/api/v1/${client.project}/settings/sub-type`, {
      typeRef,
      longName,
      shortName,
      color,
    });
    return created.locator;
  };

  const dataFeed = await findOrCreate('PRODUCT_BUG', 'Data Feed Defect', 'DF', '#9c27b0');
  const envInstability = await findOrCreate('SYSTEM_ISSUE', 'Env Instability', 'EI', '#00acc1');
  return { dataFeed, envInstability };
}

async function seedSingleCoreLaunch(client, launchDef, specs, runIdx) {
  const launchAttrs = [
    { key: 'pf.seed_run', value: SEED_RUN_ID },
    { key: 'pf.seed_code', value: launchDef.code },
    { key: 'pf.stream', value: launchDef.stream },
    { key: 'pf.env', value: launchDef.env },
    { key: 'pf.run_type', value: launchDef.runType },
    { key: 'pf.scope', value: launchDef.scope },
    { key: 'pf.business_date', value: launchDef.businessDate },
    { key: 'pf.cycle', value: launchDef.cycle },
    ...launchDef.extraLaunchAttributes,
  ];

  const launchStartMs = Date.parse(launchDef.startTime);
  const started = await client.mustJson('POST', `/api/v1/${client.project}/launch`, {
    name: launchDef.name,
    startTime: launchDef.startTime,
    mode: 'DEFAULT',
    description: `Deterministic validation launch ${launchDef.code} (${launchDef.role})`,
    attributes: launchAttrs,
  });
  const launchUuid = started.id;

  // Group specs by suiteKey
  const suiteKeys = [...new Set(specs.map((s) => s.suiteKey))];
  const suiteUuids = new Map();
  const testContainerUuids = new Map();

  for (const sk of suiteKeys) {
    const sRes = await client.mustJson('POST', `/api/v1/${client.project}/item`, {
      launchUuid,
      name: `Suite: ${sk}`,
      type: 'SUITE',
      startTime: new Date(launchStartMs + 500).toISOString(),
      hasStats: true,
    });
    suiteUuids.set(sk, sRes.id);

    if (sk === 'three-level-hierarchy' && runIdx === 8) {
      // Create 2 TEST intermediate containers for 3-level SUITE -> TEST -> STEP verification (DC-01)
      for (let t = 0; t < 2; t++) {
        const tRes = await client.mustJson('POST', `/api/v1/${client.project}/item/${sRes.id}`, {
          launchUuid,
          name: `TestGroup: Level2-${t + 1}`,
          type: 'TEST',
          startTime: new Date(launchStartMs + 700 + t * 100).toISOString(),
          hasStats: true,
        });
        testContainerUuids.set(`three-level-${t}`, tRes.id);
      }
    }
  }

  // DC-01 structural extras inside L08 ONLY:
  // 1) 4 non-statistical hooks (BEFORE_CLASS, BEFORE_METHOD, AFTER_METHOD, AFTER_CLASS)
  // 2) 1 empty SUITE with 0 children (tests whether hasStats=true&hasChildren=false catches empty containers!)
  let emptySuiteUuid = null;
  if (runIdx === 8) {
    const firstSuite = suiteUuids.get(suiteKeys[0]);
    for (const hookType of ['BEFORE_CLASS', 'BEFORE_METHOD', 'AFTER_METHOD', 'AFTER_CLASS']) {
      const hStart = new Date(launchStartMs + 800).toISOString();
      const hRes = await client.mustJson('POST', `/api/v1/${client.project}/item/${firstSuite}`, {
        launchUuid,
        name: `Hook: ${hookType}`,
        type: hookType,
        startTime: hStart,
        hasStats: false,
      });
      await client.mustJson('PUT', `/api/v1/${client.project}/item/${hRes.id}`, {
        launchUuid,
        endTime: new Date(launchStartMs + 950).toISOString(),
        status: 'PASSED',
      });
    }

    const eRes = await client.mustJson('POST', `/api/v1/${client.project}/item`, {
      launchUuid,
      name: 'Suite: Empty Container Zero Children',
      type: 'SUITE',
      startTime: new Date(launchStartMs + 900).toISOString(),
      hasStats: true,
    });
    emptySuiteUuid = eRes.id;
  }

  // Seed all 500 leaf items with bounded concurrency (16)
  await runPool(specs, 16, async (spec) => {
    let parentUuid = suiteUuids.get(spec.suiteKey);
    if (spec.hierarchy === 'suite-test-step') {
      parentUuid = testContainerUuids.get(`three-level-${spec.slot % 2}`);
    }

    let cursorMs = launchStartMs + 1000 + spec.slot * 1500;
    let prevAttemptUuid = null;

    // Submit native retries sequentially for this item (DC-06)
    if (spec.retries && spec.retries.length > 0) {
      for (let rIdx = 0; rIdx < spec.retries.length; rIdx++) {
        const attempt = spec.retries[rIdx];
        const aStart = new Date(cursorMs).toISOString();
        const aEnd = new Date(cursorMs + attempt.durationSec * 1000).toISOString();
        cursorMs += attempt.durationSec * 1000 + 500;

        const payload = {
          launchUuid,
          name: spec.name,
          type: 'STEP',
          startTime: aStart,
          hasStats: true,
          attributes: spec.attributes,
          ...(spec.testCaseId ? { testCaseId: spec.testCaseId } : {}),
          ...(spec.codeRef ? { codeRef: spec.codeRef } : {}),
          ...(spec.parameters.length ? { parameters: spec.parameters } : {}),
          ...(rIdx > 0 ? { retry: true, retryOf: prevAttemptUuid } : {}),
        };
        const startedAttempt = await client.mustJson('POST', `/api/v1/${client.project}/item/${parentUuid}`, payload);
        await client.mustJson('POST', `/api/v1/${client.project}/log`, {
          launchUuid,
          itemUuid: startedAttempt.id,
          time: aEnd,
          level: 'ERROR',
          message: `TransientRetryFailure attempt=${rIdx + 1}: ${errorMessageFor(3, spec.slot, launchDef.code)}`,
        });
        await client.mustJson('PUT', `/api/v1/${client.project}/item/${startedAttempt.id}`, {
          launchUuid,
          endTime: aEnd,
          status: attempt.status,
        });
        prevAttemptUuid = startedAttempt.id;
      }
    }

    // Final (or only) attempt
    const startIso = new Date(cursorMs).toISOString();
    const endIso = new Date(cursorMs + spec.durationSec * 1000).toISOString();
    const itemPayload = {
      launchUuid,
      name: spec.name,
      type: 'STEP',
      startTime: startIso,
      hasStats: true,
      attributes: spec.attributes,
      ...(spec.testCaseId ? { testCaseId: spec.testCaseId } : {}),
      ...(spec.codeRef ? { codeRef: spec.codeRef } : {}),
      ...(spec.parameters.length ? { parameters: spec.parameters } : {}),
      ...(prevAttemptUuid ? { retry: true, retryOf: prevAttemptUuid } : {}),
    };
    const itemStarted = await client.mustJson('POST', `/api/v1/${client.project}/item/${parentUuid}`, itemPayload);

    // Nested non-statistical sub-steps (DC-01)
    if (spec.nestedSteps > 0) {
      for (let n = 0; n < spec.nestedSteps; n++) {
        const nsStart = new Date(cursorMs + 200 + n * 400).toISOString();
        const nsEnd = new Date(cursorMs + 500 + n * 400).toISOString();
        const ns = await client.mustJson('POST', `/api/v1/${client.project}/item/${itemStarted.id}`, {
          launchUuid,
          name: `Nested sub-step ${n + 1}`,
          type: 'STEP',
          startTime: nsStart,
          hasStats: false,
        });
        await client.mustJson('PUT', `/api/v1/${client.project}/item/${ns.id}`, {
          launchUuid,
          endTime: nsEnd,
          status: 'PASSED',
        });
      }
    }

    // Error log for failed items (enables unique error clusters)
    if (spec.status === 'FAILED') {
      await client.mustJson('POST', `/api/v1/${client.project}/log`, {
        launchUuid,
        itemUuid: itemStarted.id,
        time: endIso,
        level: 'ERROR',
        message: errorMessageFor(spec.errorCluster ?? 0, spec.slot, launchDef.code),
      });
    }

    const finishBody = {
      launchUuid,
      endTime: endIso,
      status: spec.status,
      ...(spec.status === 'FAILED' && spec.defectType
        ? {
            issue: {
              issueType: spec.defectType,
              comment: `[${launchDef.code}] Deterministic classification (${spec.lifecycleTag})`,
            },
          }
        : {}),
    };
    await client.mustJson('PUT', `/api/v1/${client.project}/item/${itemStarted.id}`, finishBody);
  });

  // Finish containers & launch
  for (const [, tUuid] of testContainerUuids) {
    await client.mustJson('PUT', `/api/v1/${client.project}/item/${tUuid}`, {
      launchUuid,
      endTime: launchDef.endTime,
      status: 'PASSED',
    });
  }
  if (emptySuiteUuid) {
    await client.mustJson('PUT', `/api/v1/${client.project}/item/${emptySuiteUuid}`, {
      launchUuid,
      endTime: launchDef.endTime,
      status: 'PASSED',
    });
  }
  for (const [, sUuid] of suiteUuids) {
    await client.mustJson('PUT', `/api/v1/${client.project}/item/${sUuid}`, {
      launchUuid,
      endTime: launchDef.endTime,
    });
  }

  const finished = await client.mustJson('PUT', `/api/v1/${client.project}/launch/${launchUuid}/finish`, {
    endTime: launchDef.endTime,
  });
  return { code: launchDef.code, uuid: launchUuid, id: finished.id, number: finished.number };
}

async function seedAuxiliaryLaunch(client, launchDef, customLocators) {
  const launchAttrs = [
    { key: 'pf.seed_run', value: SEED_RUN_ID },
    { key: 'pf.seed_code', value: launchDef.code },
    { key: 'pf.stream', value: launchDef.stream },
    { key: 'pf.env', value: launchDef.env },
    { key: 'pf.run_type', value: launchDef.runType },
    { key: 'pf.scope', value: launchDef.scope },
    { key: 'pf.business_date', value: launchDef.businessDate },
    { key: 'pf.cycle', value: launchDef.cycle },
    ...launchDef.extraLaunchAttributes,
  ];
  const startMs = Date.parse(launchDef.startTime);
  const started = await client.mustJson('POST', `/api/v1/${client.project}/launch`, {
    name: launchDef.name,
    startTime: launchDef.startTime,
    mode: 'DEFAULT',
    description: `Deterministic validation launch ${launchDef.code} (${launchDef.role})`,
    attributes: launchAttrs,
  });
  const launchUuid = started.id;

  const total = launchDef.expectedExecutions.total;
  const numSuites = launchDef.code === 'L14' ? 8 : 1;
  const suites = [];
  for (let i = 0; i < numSuites; i++) {
    const s = await client.mustJson('POST', `/api/v1/${client.project}/item`, {
      launchUuid,
      name: `Suite: ${launchDef.code}-${i + 1}`,
      type: 'SUITE',
      startTime: new Date(startMs + 200).toISOString(),
      hasStats: true,
    });
    suites.push(s.id);
  }

  const items = Array.from({ length: total }, (_, idx) => idx);
  await runPool(items, 20, async (idx) => {
    const suiteUuid = suites[idx % numSuites];
    const t0 = new Date(startMs + 1000 + idx * 100).toISOString();
    const t1 = new Date(startMs + 1000 + idx * 100 + (2 + (idx % 10)) * 1000).toISOString();

    let status = 'PASSED';
    let defectType = null;
    let testCaseId = `eng-val-${launchDef.code.toLowerCase()}-${String(idx + 1).padStart(4, '0')}`;
    let name = `${launchDef.code} scenario ${idx + 1}`;
    let attrs = [{ key: 'component', value: COMPONENTS[idx % COMPONENTS.length] }, { key: 'layer', value: LAYERS[idx % LAYERS.length] }];

    if (launchDef.code === 'L09') {
      // Interrupted launch: 110 PASSED, 6 FAILED, 4 INTERRUPTED; reuse core persistent IDs for first 8
      if (idx < 8) testCaseId = `eng-val-persist-${String(idx + 1).padStart(2, '0')}`;
      if (idx >= 110 && idx < 116) {
        status = 'FAILED';
        defectType = 'ti001';
      } else if (idx >= 116) {
        status = 'INTERRUPTED';
      }
    } else if (launchDef.code === 'L10') {
      // Ad-hoc diagnostic run reusing core failing testCaseIds (passing here to test history pollution!)
      if (idx < 8) testCaseId = `eng-val-persist-${String(idx + 1).padStart(2, '0')}`;
      else if (idx < 14) testCaseId = `eng-val-newreg-${String(idx - 7).padStart(2, '0')}`;
      else if (idx < 18) testCaseId = `eng-val-reintro-${String(idx - 13).padStart(2, '0')}`;
    } else if (launchDef.code === 'L13') {
      // Secondary scope latest: 76 PASSED, 4 FAILED
      if (idx >= 76) {
        status = 'FAILED';
        defectType = 'ti001';
      }
    } else if (launchDef.code === 'L14') {
      // 2,000-case pagination launch: 1880 PASSED, 100 FAILED (40 pb001, 20 ab001, 40 ti001), 20 SKIPPED
      // 120 unattributed (1880..1999), 80 overlapping (1800..1879)
      if (idx >= 1880) attrs = [{ key: 'layer', value: LAYERS[idx % LAYERS.length] }];
      else if (idx >= 1800) attrs = [{ key: 'component', value: 'order-routing' }, { key: 'component', value: 'risk-margin' }, { key: 'layer', value: LAYERS[idx % LAYERS.length] }];
      if (idx < 100) {
        status = 'FAILED';
        defectType = idx < 40 ? 'pb001' : idx < 60 ? 'ab001' : 'ti001';
      } else if (idx < 120) {
        status = 'SKIPPED';
      }
    }

    const st = await client.mustJson('POST', `/api/v1/${client.project}/item/${suiteUuid}`, {
      launchUuid,
      name,
      type: 'STEP',
      startTime: t0,
      hasStats: true,
      testCaseId,
      codeRef: `tests/${launchDef.code.toLowerCase()}/case_${idx % 20}.spec.ts:${10 + idx}`,
      attributes: attrs,
    });
    if (status === 'FAILED') {
      await client.mustJson('POST', `/api/v1/${client.project}/log`, {
        launchUuid,
        itemUuid: st.id,
        time: t1,
        level: 'ERROR',
        message: errorMessageFor(idx % 4, idx, launchDef.code),
      });
    }
    await client.mustJson('PUT', `/api/v1/${client.project}/item/${st.id}`, {
      launchUuid,
      endTime: t1,
      status,
      ...(status === 'FAILED' && defectType ? { issue: { issueType: defectType, comment: `[${launchDef.code}] Validation failure` } } : {}),
    });
  });

  for (const sUuid of suites) {
    await client.mustJson('PUT', `/api/v1/${client.project}/item/${sUuid}`, {
      launchUuid,
      endTime: launchDef.endTime,
      ...(launchDef.code === 'L09' ? { status: 'INTERRUPTED' } : {}),
    });
  }

  const finished = await client.mustJson('PUT', `/api/v1/${client.project}/launch/${launchUuid}/finish`, {
    endTime: launchDef.endTime,
    ...(launchDef.code === 'L09' ? { status: 'INTERRUPTED' } : {}),
  });
  return { code: launchDef.code, uuid: launchUuid, id: finished.id, number: finished.number };
}

/** Run read-only live verification of DC-01..DC-08 against seeded nick_personal. */
async function verifyLive(client, expected) {
  const report = { project: client.project, seedRunId: SEED_RUN_ID, verifiedAt: new Date().toISOString() };

  // Fetch all seeded launches
  const lResp = await client.req(
    'GET',
    `/api/v1/${client.project}/launch?filter.has.compositeAttribute=pf.seed_run:${SEED_RUN_ID}&page.size=50&page.sort=startTime,ASC`,
  );
  const launches = lResp.json?.content || [];
  const byCode = new Map();
  for (const l of launches) {
    const code = (l.attributes || []).find((a) => a.key === 'pf.seed_code')?.value;
    if (code) byCode.set(code, l);
  }
  report.seededLaunchCount = launches.length;
  report.launchIds = Object.fromEntries([...byCode.entries()].map(([k, v]) => [k, { id: v.id, status: v.status, exec: v.statistics?.executions, hasRetries: v.hasRetries }]));

  const L07 = byCode.get('L07');
  const L08 = byCode.get('L08');
  const L09 = byCode.get('L09');
  const L10 = byCode.get('L10');
  const L14 = byCode.get('L14');
  if (!L07 || !L08 || !L09 || !L14) {
    throw new Error(`Missing required seeded launches (found: ${[...byCode.keys()].join(',')})`);
  }

  // Helper to fetch all pages for an item query
  async function fetchAllPages(basePath, pageSize = 300) {
    const items = [];
    let page = 1, totalPages = 1, totalBytes = 0, totalMs = 0, reqs = 0;
    while (page <= totalPages) {
      const sep = basePath.includes('?') ? '&' : '?';
      const r = await client.req('GET', `${basePath}${sep}page.size=${pageSize}&page.page=${page}`);
      reqs++;
      totalBytes += r.bytes;
      totalMs += r.ms;
      if (!r.ok) throw new Error(`Query failed HTTP ${r.status}: ${r.raw.slice(0, 200)}`);
      items.push(...(r.json?.content || []));
      totalPages = r.json?.page?.totalPages ?? 1;
      page++;
    }
    return { items, reqs, totalBytes, totalMs, totalPages };
  }

  // === DC-01: Statistical Test Item Selection ===
  const l08All = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}`);
  const l08HasStatsOnly = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true`);
  const l08HasStatsNoChildren = await fetchAllPages(
    `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.eq.hasChildren=false`,
  );
  const l08StepsHasStats = await fetchAllPages(
    `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.in.type=STEP,SCENARIO,TEST`,
  );
  // Inspect how RP sets hasChildren & hasNestedSteps on our 10 nested-step items AND empty SUITE!
  const nestedObserved = l08HasStatsOnly.items.filter((x) => (x.testCaseId || '').startsWith('eng-val-nested-'));
  const emptySuiteObserved = l08HasStatsOnly.items.find((x) => x.name === 'Suite: Empty Container Zero Children');
  const hooksObserved = l08All.items.filter((x) => x.type.startsWith('BEFORE_') || x.type.startsWith('AFTER_'));
  const threeLevelContainers = l08HasStatsOnly.items.filter((x) => x.name.startsWith('TestGroup: Level2-'));
  const trueStatisticalLeaves = l08HasStatsOnly.items.filter(
    (x) => x.hasStats === true && x.type !== 'SUITE' && x.type !== 'TEST' && !x.retryOf,
  );
  const l09Leaves = await fetchAllPages(
    `/api/v1/${client.project}/item?filter.eq.launchId=${L09.id}&filter.eq.hasStats=true&filter.eq.hasChildren=false`,
  );
  const l09StatusBreakdown = {};
  for (const x of l09Leaves.items) l09StatusBreakdown[x.status] = (l09StatusBreakdown[x.status] || 0) + 1;

  report.dc01 = {
    nativeL08LaunchStats: L08.statistics?.executions,
    allItemsInL08: l08All.items.length,
    hasStatsOnlyCount: l08HasStatsOnly.items.length,
    hasStatsAndHasChildrenFalseCount: l08HasStatsNoChildren.items.length,
    hasStatsAndTypeStepCount: l08HasStatsOnly.items.filter((x) => x.type === 'STEP').length,
    trueStatisticalLeafCount: trueStatisticalLeaves.length,
    emptySuiteSample: emptySuiteObserved
      ? { id: emptySuiteObserved.id, type: emptySuiteObserved.type, hasStats: emptySuiteObserved.hasStats, hasChildren: emptySuiteObserved.hasChildren, stats: emptySuiteObserved.statistics?.executions }
      : null,
    nestedStepParentSample: nestedObserved[0]
      ? { id: nestedObserved[0].id, type: nestedObserved[0].type, hasStats: nestedObserved[0].hasStats, hasChildren: nestedObserved[0].hasChildren, hasNestedSteps: nestedObserved[0].hasNestedSteps }
      : null,
    nestedStepParentsMissingFromHasChildrenFalse: nestedObserved.filter((x) => x.hasChildren !== false).length,
    emptySuiteIncludedInHasChildrenFalse: Boolean(l08HasStatsNoChildren.items.find((x) => x.name === 'Suite: Empty Container Zero Children')),
    hooksCountInAllItems: hooksObserved.length,
    threeLevelTestContainerSample: threeLevelContainers[0]
      ? { type: threeLevelContainers[0].type, hasStats: threeLevelContainers[0].hasStats, hasChildren: threeLevelContainers[0].hasChildren }
      : null,
    l09InterruptedNativeLaunchStats: L09.statistics?.executions,
    l09InterruptedLeafStatuses: l09StatusBreakdown,
  };

  // === DC-02: Identity Reconciliation ===
  const leafItemsL08 = trueStatisticalLeaves;
  const leafItemsL07 = (await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L07.id}&filter.eq.hasStats=true`)).items.filter(
    (x) => x.type !== 'SUITE' && x.type !== 'TEST',
  );
  const dupParamItems = leafItemsL08.filter((x) => x.testCaseId === 'eng-val-dup-param-id');
  const dupPlainItems = leafItemsL08.filter((x) => x.testCaseId === 'eng-val-dup-plain-id');
  const collAa = leafItemsL08.find((x) => x.testCaseId === 'eng-val-hashcoll-Aa');
  const collBB = leafItemsL08.find((x) => x.testCaseId === 'eng-val-hashcoll-BB');
  const tier2ParamItems = leafItemsL08.filter((x) => x.codeRef === 'tests/margin/fx_haircut_test.py::test_haircut_matrix');
  const tier2ShiftedL07 = leafItemsL07.filter((x) => x.name.startsWith('Tier2 codeRef line-shifted'));
  const tier2ShiftedL08 = leafItemsL08.filter((x) => x.name.startsWith('Tier2 codeRef line-shifted'));
  const tier3RenamedL07 = leafItemsL07.filter((x) => x.name.startsWith('Tier3 auto-hash suite-renamed'));
  const tier3RenamedL08 = leafItemsL08.filter((x) => x.name.startsWith('Tier3 auto-hash suite-renamed'));

  // Test /item/history on hash collision item Aa — does RP mix BB into Aa's history?!
  const collHistory = collAa
    ? await client.req('GET', `/api/v1/${client.project}/item/history?filter.eq.id=${collAa.id}&historyDepth=10&type=table`)
    : null;
  const collHistoryResources = collHistory?.json?.content?.[0]?.resources || [];

  report.dc02 = {
    dupParamObserved: dupParamItems.map((x) => ({ id: x.id, testCaseId: x.testCaseId, testCaseHash: x.testCaseHash, status: x.status, params: x.parameters })),
    dupPlainObserved: dupPlainItems.map((x) => ({ id: x.id, testCaseId: x.testCaseId, testCaseHash: x.testCaseHash, status: x.status })),
    hashCollisionLiveProof: {
      aa: collAa ? { id: collAa.id, testCaseId: collAa.testCaseId, testCaseHash: collAa.testCaseHash, status: collAa.status } : null,
      bb: collBB ? { id: collBB.id, testCaseId: collBB.testCaseId, testCaseHash: collBB.testCaseHash, status: collBB.status } : null,
      same32BitHash: Boolean(collAa && collBB && collAa.testCaseHash === collBB.testCaseHash),
      historyOnAaPollutedByBB: collHistoryResources.some((r) => r.testCaseId === 'eng-val-hashcoll-BB'),
      historyOnAaDistinctTestCaseIds: [...new Set(collHistoryResources.map((r) => r.testCaseId))],
    },
    tier2ParameterizedAutoTestCaseIds: tier2ParamItems.slice(0, 3).map((x) => ({ testCaseId: x.testCaseId, testCaseHash: x.testCaseHash, params: x.parameters })),
    tier2ParameterizedDistinctHashCount: new Set(tier2ParamItems.map((x) => x.testCaseHash)).size,
    tier2CodeRefLineShiftSplitsHash: tier2ShiftedL08.every((x8) => !tier2ShiftedL07.some((x7) => x7.testCaseHash === x8.testCaseHash)),
    tier3SuiteRenameSplitsHash: tier3RenamedL08.every((x8) => !tier3RenamedL07.some((x7) => x7.testCaseHash === x8.testCaseHash)),
    tier3AutoHashHasNullTestCaseId: tier3RenamedL08.every((x) => x.testCaseId === null || x.testCaseId === undefined),
  };

  // === DC-03: Failure Lifecycle Reconciliation (using exact key = testCaseId || `hash:${testCaseHash}`) ===
  const indexLaunch = (items) => {
    const byExactKey = new Map();
    for (const x of items) {
      const key = x.testCaseId ? `id:${x.testCaseId}` : `hash:${x.testCaseHash}`;
      if (!byExactKey.has(key)) byExactKey.set(key, []);
      byExactKey.get(key).push(x);
    }
    return byExactKey;
  };
  const idx07 = indexLaunch(leafItemsL07);
  const idx08 = indexLaunch(leafItemsL08);

  // Also load qualified history L01..L06 for reintroduced check on L08 failed items
  const qualifiedPriorIds = new Set(['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07'].map((c) => byCode.get(c)?.id).filter(Boolean));
  const l08Failed = leafItemsL08.filter((x) => x.status === 'FAILED');
  const l08FailedHistory = await client.req(
    'GET',
    `/api/v1/${client.project}/item/history?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.eq.status=FAILED&historyDepth=15&type=table&page.size=100`,
  );
  const histByItemId = new Map();
  for (const grp of l08FailedHistory.json?.content || []) {
    for (const res of grp.resources || []) {
      if (res.launchId === L08.id) {
        histByItemId.set(
          res.id,
          (grp.resources || []).filter((r) => qualifiedPriorIds.has(r.launchId) && (res.testCaseId ? r.testCaseId === res.testCaseId : r.testCaseHash === res.testCaseHash)),
        );
      }
    }
  }

  const lifecycle = {
    passedToFailed: 0,
    persistentFailure: 0,
    recovered: 0,
    reintroduced: 0,
    candidateOnlyFailure: 0,
    unknownHistoryFailure: 0,
    ambiguousDuplicateFailure: 0,
    absentTotal: 0,
    addedPassing: 0,
  };
  for (const [key, list08] of idx08.entries()) {
    const list07 = idx07.get(key) || [];
    if (list08.length > 1 || list07.length > 1) {
      lifecycle.ambiguousDuplicateFailure += list08.filter((x) => x.status === 'FAILED').length;
      continue;
    }
    const curr = list08[0];
    const prev = list07[0] || null;
    if (curr.status === 'FAILED') {
      if (!prev) {
        // Distinguish brand-new candidate-only vs identity-broken unknown history
        if (curr.name.includes('line-shifted') || curr.name.includes('suite-renamed')) lifecycle.unknownHistoryFailure++;
        else lifecycle.candidateOnlyFailure++;
      } else if (prev.status === 'FAILED') {
        lifecycle.persistentFailure++;
      } else if (prev.status === 'PASSED') {
        const priorQual = histByItemId.get(curr.id) || [];
        const failedEarlier = priorQual.some((r) => r.launchId !== L07.id && r.status === 'FAILED');
        if (failedEarlier) lifecycle.reintroduced++;
        else lifecycle.passedToFailed++;
      }
    } else if (curr.status === 'PASSED') {
      if (!prev && !curr.name.includes('line-shifted') && !curr.name.includes('suite-renamed')) lifecycle.addedPassing++;
      else if (prev && prev.status === 'FAILED') lifecycle.recovered++;
    }
  }
  for (const [key, list07] of idx07.entries()) {
    if (!idx08.has(key) && list07.length === 1 && !list07[0].name.includes('line-shifted') && !list07[0].name.includes('suite-renamed')) {
      lifecycle.absentTotal++;
    }
  }
  report.dc03 = { observedLifecycleL07toL08: lifecycle, expectedLifecycleL07toL08: expected.contracts.dc03_failure_lifecycle_L07_to_L08 };

  // === DC-04: Historical Cohort Completeness ===
  const persist01InL10 = (await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L10.id}&filter.eq.hasStats=true`)).items.find(
    (x) => x.testCaseId === 'eng-val-persist-01',
  );
  const persist01InL08 = leafItemsL08.find((x) => x.testCaseId === 'eng-val-persist-01');
  const histFromL10Table = persist01InL10
    ? await client.req('GET', `/api/v1/${client.project}/item/history?filter.eq.id=${persist01InL10.id}&historyDepth=15&type=table`)
    : null;
  const histFromL08Table = persist01InL08
    ? await client.req('GET', `/api/v1/${client.project}/item/history?filter.eq.id=${persist01InL08.id}&historyDepth=15&type=table`)
    : null;
  const histFromL08Line = persist01InL08
    ? await client.req('GET', `/api/v1/${client.project}/item/history?filter.eq.id=${persist01InL08.id}&historyDepth=15&type=line`)
    : null;
  const histDepth31 = persist01InL08
    ? await client.req('GET', `/api/v1/${client.project}/item/history?filter.eq.id=${persist01InL08.id}&historyDepth=31&type=table`)
    : null;

  const qualifiedIdsAll = new Set(['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08'].map((c) => byCode.get(c)?.id));
  const rawFromL10 = histFromL10Table?.json?.content?.[0]?.resources || [];
  report.dc04 = {
    requestedDepth: 15,
    fromL10TableRawCount: rawFromL10.length,
    fromL10TableLaunchCodes: rawFromL10.map((r) => [...byCode.entries()].find(([, l]) => l.id === r.launchId)?.[0] || r.launchId),
    fromL10IncludesAdhocAndInterrupted: rawFromL10.some((r) => r.launchId === L10.id) && rawFromL10.some((r) => r.launchId === L09.id),
    fromL10EligibleQualifiedCount: rawFromL10.filter((r) => qualifiedIdsAll.has(r.launchId)).length,
    fromL08TableRawCount: (histFromL08Table?.json?.content?.[0]?.resources || []).length,
    fromL08LineRawCountDynamicNames: (histFromL08Line?.json?.content?.[0]?.resources || []).length,
    depth31Status: histDepth31?.status,
    depth31Error: histDepth31?.json?.message,
  };

  // === DC-05: Attribute-Driven Analysis ===
  const itemKeysL08 = await client.req('GET', `/api/v1/${client.project}/item/attribute/keys?launch=${L08.id}&filter.cnt.attributeKey=`);
  const itemStepKeysL08 = await client.req('GET', `/api/v1/${client.project}/item/step/attribute/keys?launch=${L08.id}&filter.cnt.attributeKey=`);
  const itemCompValuesL08 = await client.req('GET', `/api/v1/${client.project}/item/attribute/values?launch=${L08.id}&filter.eq.attributeKey=component&filter.cnt.attributeValue=`);
  const itemCompOrder = await client.req(
    'GET',
    `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.has.compositeAttribute=component:order-routing&page.size=300`,
  );
  const itemCompBothAnd = await client.req(
    'GET',
    `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.has.compositeAttribute=component:order-routing,component:risk-margin&page.size=300`,
  );
  const itemTierGoldLaunchInherited = await client.req(
    'GET',
    `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.has.compositeAttribute=tier:gold&page.size=5`,
  );
  const itemTierCoreItemOnly = await client.req(
    'GET',
    `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.has.compositeAttribute=tier:core&page.size=300`,
  );
  // Client-side grouping of L08 leaves
  const obsBuckets = {};
  let obsDistinctComp = 0, obsUnattrComp = 0, obsOverlapComp = 0;
  for (const x of leafItemsL08) {
    const cs = (x.attributes || []).filter((a) => a.key === 'component').map((a) => a.value);
    if (cs.length === 0) obsUnattrComp++;
    else {
      obsDistinctComp++;
      if (cs.length > 1) obsOverlapComp++;
      for (const c of cs) obsBuckets[c] = (obsBuckets[c] || 0) + 1;
    }
  }
  report.dc05 = {
    discoveredItemKeysL08: itemKeysL08.json,
    discoveredNestedStepKeysL08: itemStepKeysL08.json,
    discoveredComponentValuesL08: itemCompValuesL08.json,
    filterOrderRoutingTotal: itemCompOrder.json?.page?.totalElements,
    filterOrderRoutingAndRiskMarginTotal: itemCompBothAnd.json?.page?.totalElements,
    launchAttrTierGoldInheritedOnItemsTotal: itemTierGoldLaunchInherited.json?.page?.totalElements,
    itemAttrTierCoreTotal: itemTierCoreItemOnly.json?.page?.totalElements,
    observedGroupingL08: {
      totalLeaves: leafItemsL08.length,
      distinctAttributed: obsDistinctComp,
      unattributed: obsUnattrComp,
      overlapping: obsOverlapComp,
      sumOfBuckets: Object.values(obsBuckets).reduce((a, b) => a + b, 0),
      buckets: obsBuckets,
    },
  };

  // === DC-06: Native Retry Semantics ===
  const retryRescuedSample = leafItemsL08.find((x) => x.testCaseId === 'eng-val-retry-pass-01');
  const retryExhaustedSample = leafItemsL08.find((x) => x.testCaseId === 'eng-val-retry-fail-01');
  const retryRescuedDetail = retryRescuedSample ? await client.req('GET', `/api/v1/${client.project}/item/${retryRescuedSample.id}`) : null;
  const retryExhaustedDetail = retryExhaustedSample ? await client.req('GET', `/api/v1/${client.project}/item/${retryExhaustedSample.id}`) : null;
  const itemsWithRetriesInList = leafItemsL08.filter((x) => Array.isArray(x.retries) && x.retries.length > 0);
  const retryFilterProbe = await client.req('GET', `/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasRetries=true&page.size=50`);
  report.dc06 = {
    launchHasRetriesFlag: L08.hasRetries,
    itemsWithRetriesPopulatedInListQuery: itemsWithRetriesInList.length,
    filterEqHasRetriesProbe: { status: retryFilterProbe.status, total: retryFilterProbe.json?.page?.totalElements, error: retryFilterProbe.status !== 200 ? retryFilterProbe.raw.slice(0, 180) : null },
    rescuedSampleFromList: retryRescuedSample
      ? {
          id: retryRescuedSample.id,
          status: retryRescuedSample.status,
          startTime: retryRescuedSample.startTime,
          endTime: retryRescuedSample.endTime,
          finalAttemptDurationSec: (Date.parse(retryRescuedSample.endTime) - Date.parse(retryRescuedSample.startTime)) / 1000,
          retriesCount: retryRescuedSample.retries?.length ?? 0,
          retries: (retryRescuedSample.retries || []).map((r) => ({
            id: r.id,
            status: r.status,
            hasStats: r.hasStats,
            startTime: r.startTime,
            endTime: r.endTime,
            durationSec: r.startTime && r.endTime ? (Date.parse(r.endTime) - Date.parse(r.startTime)) / 1000 : null,
          })),
        }
      : null,
    exhaustedSampleFromDetail: retryExhaustedDetail?.json
      ? {
          id: retryExhaustedDetail.json.id,
          status: retryExhaustedDetail.json.status,
          finalAttemptDurationSec: (Date.parse(retryExhaustedDetail.json.endTime) - Date.parse(retryExhaustedDetail.json.startTime)) / 1000,
          retriesCount: retryExhaustedDetail.json.retries?.length ?? 0,
          retries: (retryExhaustedDetail.json.retries || []).map((r) => ({
            id: r.id,
            status: r.status,
            hasStats: r.hasStats,
            durationSec: r.startTime && r.endTime ? (Date.parse(r.endTime) - Date.parse(r.startTime)) / 1000 : null,
          })),
        }
      : null,
  };

  // === DC-07: Bounded Query Budget Measurements (500-case & 2,000-case + 8-launch sweep) ===
  // 1) L08 (500 cases) sequential vs failed-only vs error clusters
  const l08Seq = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.eq.hasChildren=false`, 300);
  const l08FailOnly = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L08.id}&filter.eq.hasStats=true&filter.eq.status=FAILED`, 300);
  const l08Clusters = await client.req('GET', `/api/v1/${client.project}/launch/cluster/${L08.id}`);

  // 2) L14 (2,000 cases) sequential pagination (7 pages @ 300) vs bounded concurrency (c=4) vs failed-only
  const l14Seq = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L14.id}&filter.eq.hasStats=true&filter.eq.hasChildren=false`, 300);
  const tConc0 = Date.now();
  const l14P1 = await client.req('GET', `/api/v1/${client.project}/item?filter.eq.launchId=${L14.id}&filter.eq.hasStats=true&filter.eq.hasChildren=false&page.size=300&page.page=1`);
  const remPages = Array.from({ length: Math.max(0, (l14P1.json?.page?.totalPages || 1) - 1) }, (_, i) => i + 2);
  let l14ConcBytes = l14P1.bytes;
  let l14ConcItems = (l14P1.json?.content || []).length;
  await runPool(remPages, 4, async (pg) => {
    const r = await client.req('GET', `/api/v1/${client.project}/item?filter.eq.launchId=${L14.id}&filter.eq.hasStats=true&filter.eq.hasChildren=false&page.size=300&page.page=${pg}`);
    l14ConcBytes += r.bytes;
    l14ConcItems += (r.json?.content || []).length;
  });
  const l14ConcMs = Date.now() - tConc0;
  const l14FailOnly = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${L14.id}&filter.eq.hasStats=true&filter.eq.status=FAILED`, 300);

  // 3) 8-launch qualified stability sweep (L01..L08 = 4,000 leaf items) sequential vs c=4
  const qualLaunchIds = ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08'].map((c) => byCode.get(c).id);
  const tSweepSeq0 = Date.now();
  let sweepSeqReqs = 0, sweepSeqItems = 0, sweepSeqBytes = 0;
  for (const lid of qualLaunchIds) {
    const r = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${lid}&filter.eq.hasStats=true&filter.eq.hasChildren=false`, 300);
    sweepSeqReqs += r.reqs;
    sweepSeqItems += r.items.length;
    sweepSeqBytes += r.totalBytes;
  }
  const sweepSeqMs = Date.now() - tSweepSeq0;

  const tSweepC40 = Date.now();
  let sweepC4Reqs = 0, sweepC4Items = 0, sweepC4Bytes = 0;
  await runPool(qualLaunchIds, 4, async (lid) => {
    const r = await fetchAllPages(`/api/v1/${client.project}/item?filter.eq.launchId=${lid}&filter.eq.hasStats=true&filter.eq.hasChildren=false`, 300);
    sweepC4Reqs += r.reqs;
    sweepC4Items += r.items.length;
    sweepC4Bytes += r.totalBytes;
  });
  const sweepC4Ms = Date.now() - tSweepC40;

  // 4) Custom defect subtypes + launch defect rollup verification
  const projSettings = await client.req('GET', `/api/v1/project/${client.project}`);
  const unauthCrossProj = await client.req('GET', `/api/v1/superadmin_personal/launch?page.size=1`);

  report.dc07_query_budget = {
    l08_500_seq: { reqs: l08Seq.reqs, pages: l08Seq.totalPages, records: l08Seq.items.length, bytes: l08Seq.totalBytes, ms: l08Seq.totalMs },
    l08_failed_only: { reqs: l08FailOnly.reqs, records: l08FailOnly.items.length, bytes: l08FailOnly.totalBytes, ms: l08FailOnly.totalMs },
    l08_clusters: { status: l08Clusters.status, count: l08Clusters.json?.page?.totalElements, bytes: l08Clusters.bytes, ms: l08Clusters.ms, sampleMessages: (l08Clusters.json?.content || []).slice(0, 4).map((c) => ({ id: c.id, matchedTests: c.matchedTests, message: c.message?.slice(0, 100) })) },
    l14_2000_seq: { reqs: l14Seq.reqs, pages: l14Seq.totalPages, records: l14Seq.items.length, bytes: l14Seq.totalBytes, ms: l14Seq.totalMs },
    l14_2000_c4: { reqs: 1 + remPages.length, records: l14ConcItems, bytes: l14ConcBytes, ms: l14ConcMs },
    l14_failed_only: { reqs: l14FailOnly.reqs, records: l14FailOnly.items.length, bytes: l14FailOnly.totalBytes, ms: l14FailOnly.totalMs },
    sweep_8x500_seq: { reqs: sweepSeqReqs, records: sweepSeqItems, bytes: sweepSeqBytes, ms: sweepSeqMs },
    sweep_8x500_c4: { reqs: sweepC4Reqs, records: sweepC4Items, bytes: sweepC4Bytes, ms: sweepC4Ms },
  };
  report.dc08_auth_and_defects = {
    l08NativeLaunchDefects: L08.statistics?.defects,
    customSubTypesConfigured: {
      PRODUCT_BUG: (projSettings.json?.configuration?.subTypes?.PRODUCT_BUG || []).map((s) => ({ locator: s.locator, shortName: s.shortName, longName: s.longName })),
      SYSTEM_ISSUE: (projSettings.json?.configuration?.subTypes?.SYSTEM_ISSUE || []).map((s) => ({ locator: s.locator, shortName: s.shortName, longName: s.longName })),
    },
    unassignedProjectAuthzStatus: unauthCrossProj.status,
  };

  return report;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const mode = args.has('--live') ? 'live' : args.has('--verify') ? 'verify' : 'dry-run';

  if (mode === 'dry-run') {
    const placeholderLocators = { dataFeed: 'pb_custom_df', envInstability: 'si_custom_ei' };
    const manifest = finalizeIdentityCounts(buildExpectedManifest(placeholderLocators), placeholderLocators);
    writeFileSync(EXPECTED_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    console.log(`DRY-RUN complete. Wrote deterministic manifest to ${EXPECTED_PATH}`);
    return;
  }

  const origin = process.env.RP_ORIGIN || 'http://rp-2607.localhost:18080';
  const project = process.env.RP_PROJECT || 'nick_personal';
  const token = process.env.RP_TOKEN;
  if (!token) {
    console.error('ERROR: RP_TOKEN environment variable is required for --live / --verify mode.');
    process.exit(2);
  }
  if (mode === 'live' && PROTECTED_PROJECTS.has(project)) {
    console.error(`REFUSED: Target project "${project}" is a protected Portfolio demonstration project.`);
    process.exit(3);
  }

  const client = new RpHttpClient(origin, project, token);

  if (mode === 'live') {
    // Idempotency check
    const existing = await client.mustJson(
      'GET',
      `/api/v1/${project}/launch?filter.has.compositeAttribute=pf.seed_run:${SEED_RUN_ID}&page.size=20`,
    );
    const customLocators = await ensureCustomSubtypes(client);
    const manifest = finalizeIdentityCounts(buildExpectedManifest(customLocators), customLocators);
    writeFileSync(EXPECTED_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    const alreadyCodes = new Set(
      (existing.content || []).map((l) => (l.attributes || []).find((a) => a.key === 'pf.seed_code')?.value).filter(Boolean),
    );
    if (alreadyCodes.size === manifest.launches.length) {
      console.log(`Dataset ${SEED_RUN_ID} already seeded completely in ${project} (${alreadyCodes.size} launches). Updated ${EXPECTED_PATH}.`);
      return;
    }

    const t0 = Date.now();
    const seeded = [];
    for (const launchDef of manifest.launches) {
      if (alreadyCodes.has(launchDef.code)) {
        console.log(`Skipping already seeded ${launchDef.code}`);
        continue;
      }
      const lt0 = Date.now();
      let res;
      if (/^L0[1-8]$/.test(launchDef.code)) {
        const runIdx = Number(launchDef.code.slice(2));
        const specs = buildCore500Specs(runIdx, customLocators);
        res = await seedSingleCoreLaunch(client, launchDef, specs, runIdx);
      } else {
        res = await seedAuxiliaryLaunch(client, launchDef, customLocators);
      }
      seeded.push(res);
      console.log(`Seeded ${launchDef.code} (${launchDef.expectedExecutions.total} cases) -> launchId=${res.id} in ${Date.now() - lt0}ms`);
    }
    console.log(`LIVE SEED COMPLETE: ${seeded.length} launches created in ${((Date.now() - t0) / 1000).toFixed(1)}s. Wrote ${EXPECTED_PATH}.`);
    return;
  }

  if (mode === 'verify') {
    if (!existsSync(EXPECTED_PATH)) {
      throw new Error(`Missing ${EXPECTED_PATH}; run --dry-run or --live first.`);
    }
    const expected = JSON.parse(readFileSync(EXPECTED_PATH, 'utf8'));
    const report = await verifyLive(client, expected);
    console.log(JSON.stringify(report, null, 2));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
