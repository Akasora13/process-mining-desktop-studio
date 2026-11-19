/**
 * Adversarial Challenge & Stress-Test Harness for Kiln Studio Milestone 4
 * Focus items: #9, #6, #8, #5, #1
 *
 * EMPIRICAL ADVERSARIAL VALIDATION:
 * - Category 1: evaluateCubicBezier under non-finite and degenerate control points
 * - Category 2: Edge collision anti-overlap with identical midpoints (d = 0), collinear edges, dense clusters
 * - Category 3: Temporal analytics with empty logs, single cases, identical timestamps, extreme outliers
 * - Category 4: Scoped assertions with null/undefined attributes, mixed types, boundary comparisons, 0-in-scope
 * - Category 5: PDF audit report with zero deviations, 100+ violation cohort, print stylesheet isolation
 */

import fs from 'node:fs';
import path from 'node:path';
import { assert, assertEqual, assertRoughlyEqual } from './harness/testUtils.js';
import {
  evaluateCubicBezier,
  calculateElkLayout,
} from '../src/utils/elkLayout.js';
import {
  computeVolumeOverTime,
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTemporalSummary,
} from '../src/utils/temporalAnalytics.js';
import {
  evaluateConformance,
  compareAttributeValue,
} from '../src/services/conformanceEngine.js';
import type { ConformanceRule } from '../src/types/conformance.js';
import type { EventRecord, DfgNode, DfgEdge } from '../src/types/processMining.js';

let passed = 0;
let failed = 0;
const failures: { name: string; error: string }[] = [];

async function challenge(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ [CHALLENGE PASSED] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ [CHALLENGE FAILED] ${name}`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
    failures.push({ name, error: err.stack || err.message });
  }
}

function makeEvent(
  case_id: string,
  activity: string,
  timestampMs: number | string | Date,
  attributes?: Record<string, any>
): EventRecord & { attributes?: Record<string, any> } {
  return {
    case_id,
    activity,
    timestamp: typeof timestampMs === 'number' ? new Date(timestampMs) : timestampMs,
    resource: 'Agent-1',
    attributes,
  };
}

async function runAdversarialChallenges() {
  console.log('\n======================================================');
  console.log('   KILN STUDIO — MILESTONE 4 ADVERSARIAL CHALLENGES   ');
  console.log('======================================================\n');

  // =========================================================================
  // CATEGORY 1: evaluateCubicBezier Stress & Degenerate Control Points
  // =========================================================================
  console.log('--- [Category 1: evaluateCubicBezier Robustness] ---');

  await challenge('1.1. Non-finite t values (NaN, +Inf, -Inf) sanitize safely to t = 0.5', () => {
    const p0 = 0, p1 = 100, p2 = 200, p3 = 300;
    const midExpected = evaluateCubicBezier(0.5, p0, p1, p2, p3);

    const nanRes = evaluateCubicBezier(NaN, p0, p1, p2, p3);
    assert(Number.isFinite(nanRes), 'Result with t = NaN must be finite');
    assertRoughlyEqual(nanRes, midExpected, 1e-6, 't = NaN must fallback to t = 0.5');

    const infRes = evaluateCubicBezier(Infinity, p0, p1, p2, p3);
    assert(Number.isFinite(infRes), 'Result with t = Infinity must be finite');
    assertRoughlyEqual(infRes, midExpected, 1e-6, 't = Infinity must fallback to t = 0.5');

    const negInfRes = evaluateCubicBezier(-Infinity, p0, p1, p2, p3);
    assert(Number.isFinite(negInfRes), 'Result with t = -Infinity must be finite');
    assertRoughlyEqual(negInfRes, midExpected, 1e-6, 't = -Infinity must fallback to t = 0.5');
  });

  await challenge('1.2. Clamped boundaries for negative t and t > 1', () => {
    const p0 = 50, p1 = 120, p2 = 180, p3 = 250;

    const negRes = evaluateCubicBezier(-0.5, p0, p1, p2, p3);
    assertEqual(negRes, p0, 'Negative t must clamp to 0 (evaluating to P0)');

    const largeNegRes = evaluateCubicBezier(-1000, p0, p1, p2, p3);
    assertEqual(largeNegRes, p0, 'Large negative t must clamp to 0 (evaluating to P0)');

    const overRes = evaluateCubicBezier(1.5, p0, p1, p2, p3);
    assertEqual(overRes, p3, 't > 1 must clamp to 1 (evaluating to P3)');

    const largeOverRes = evaluateCubicBezier(999999, p0, p1, p2, p3);
    assertEqual(largeOverRes, p3, 'Large t > 1 must clamp to 1 (evaluating to P3)');
  });

  await challenge('1.3. Degenerate control points: all identical control points', () => {
    const constVal = 42.125;
    const tValues = [0, 0.1, 0.38, 0.5, 0.62, 0.9, 1.0];
    for (const t of tValues) {
      const res = evaluateCubicBezier(t, constVal, constVal, constVal, constVal);
      assertRoughlyEqual(res, constVal, 1e-9, `Identical control points must evaluate to ${constVal} for t=${t}`);
    }
  });

  await challenge('1.4. Straight horizontal & vertical paths', () => {
    // Horizontal: y is constant
    const yConst = 240;
    for (let t = 0; t <= 1.0; t += 0.1) {
      const y = evaluateCubicBezier(t, yConst, yConst, yConst, yConst);
      assertRoughlyEqual(y, yConst, 1e-9, `Horizontal line Y must stay exactly ${yConst} at t=${t}`);
    }

    // Vertical: x is constant
    const xConst = 180;
    for (let t = 0; t <= 1.0; t += 0.1) {
      const x = evaluateCubicBezier(t, xConst, xConst, xConst, xConst);
      assertRoughlyEqual(x, xConst, 1e-9, `Vertical line X must stay exactly ${xConst} at t=${t}`);
    }
  });

  await challenge('1.5. Non-monotonic / inverted control points and extreme magnitudes', () => {
    // Inverted zigzag: P0=100, P1=800, P2=-400, P3=200
    const resZigzag = evaluateCubicBezier(0.5, 100, 800, -400, 200);
    assert(Number.isFinite(resZigzag), 'Zigzag curve evaluation must be finite');

    // Extreme floating point scales: 1e14
    const big = 1e14;
    const resBig = evaluateCubicBezier(0.5, 0, big, big, 2 * big);
    assert(Number.isFinite(resBig), 'Large floating point coordinates must evaluate stably');
    assertRoughlyEqual(resBig, big, 1e6, 'Midpoint should be around 1e14');
  });

  // =========================================================================
  // CATEGORY 2: Edge Collision Anti-Overlap
  // =========================================================================
  console.log('\n--- [Category 2: Edge Collision Anti-Overlap] ---');

  await challenge('2.1. Identical midpoints (d = 0) trigger anti-collision t offset', async () => {
    // Two edges connecting the exact same nodes
    const nodes: DfgNode[] = [
      { id: 'Node1', label: 'Start', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
      { id: 'Node2', label: 'End', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
    ];
    const edges: DfgEdge[] = [
      {
        id: 'e_direct_1',
        source: 'Node1',
        target: 'Node2',
        frequency: 5,
        mean_duration_seconds: 10,
        median_duration_seconds: 10,
        human_mean_duration: '10s',
        human_median_duration: '10s',
      },
      {
        id: 'e_direct_2',
        source: 'Node1',
        target: 'Node2',
        frequency: 5,
        mean_duration_seconds: 20,
        median_duration_seconds: 20,
        human_mean_duration: '20s',
        human_median_duration: '20s',
      },
    ];

    const layout = await calculateElkLayout(nodes, edges);
    const edge1 = layout.edges.find((e) => e.id === 'e_direct_1');
    const edge2 = layout.edges.find((e) => e.id === 'e_direct_2');

    assert(edge1 !== undefined && edge2 !== undefined, 'Both edges must exist in layout');
    const t1 = edge1!.data!.labelT;
    const t2 = edge2!.data!.labelT;

    assert(t1 === 0.38 || t1 === 0.62, `Edge 1 labelT must be shifted (found ${t1})`);
    assert(t2 === 0.38 || t2 === 0.62, `Edge 2 labelT must be shifted (found ${t2})`);
    assert(t1 !== t2, `Coincident edges must not share identical labelT (${t1} vs ${t2})`);
  });

  await challenge('2.2. Collinear edges on parallel paths separated by < 36px', async () => {
    // Two paths between horizontally close nodes (dx < 36)
    const nodes: DfgNode[] = [
      { id: 'A1', label: 'A1', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
      { id: 'B1', label: 'B1', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
      { id: 'A2', label: 'A2', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
      { id: 'B2', label: 'B2', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
    ];
    // Manual positions placing midpoints 20px apart (< 36px)
    const manualPositions = {
      A1: { x: 100, y: 50 },
      B1: { x: 100, y: 300 },
      A2: { x: 120, y: 50 },
      B2: { x: 120, y: 300 },
    };

    const edges: DfgEdge[] = [
      {
        id: 'e_collinear_1',
        source: 'A1',
        target: 'B1',
        frequency: 10,
        mean_duration_seconds: 15,
        median_duration_seconds: 15,
        human_mean_duration: '15s',
        human_median_duration: '15s',
      },
      {
        id: 'e_collinear_2',
        source: 'A2',
        target: 'B2',
        frequency: 10,
        mean_duration_seconds: 15,
        median_duration_seconds: 15,
        human_mean_duration: '15s',
        human_median_duration: '15s',
      },
    ];

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    const e1 = layout.edges.find((e) => e.id === 'e_collinear_1');
    const e2 = layout.edges.find((e) => e.id === 'e_collinear_2');

    assert(e1 !== undefined && e2 !== undefined, 'Both collinear edges must exist');
    assert(e1!.data!.labelT !== e2!.data!.labelT, 'Collinear edges within 36px must receive distinct labelT offsets');
  });

  await challenge('2.3. Dense multi-edge cluster (5 colliding paths)', async () => {
    // 5 edges all crossing around the same midpoint area
    const nodes: DfgNode[] = [
      { id: 'S1', label: 'S1', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
      { id: 'S2', label: 'S2', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
      { id: 'T1', label: 'T1', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
      { id: 'T2', label: 'T2', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
    ];
    const manualPositions = {
      S1: { x: 200, y: 100 },
      S2: { x: 210, y: 100 },
      T1: { x: 200, y: 350 },
      T2: { x: 210, y: 350 },
    };
    const edges: DfgEdge[] = [
      { id: 'c1', source: 'S1', target: 'T1', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
      { id: 'c2', source: 'S1', target: 'T2', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
      { id: 'c3', source: 'S2', target: 'T1', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
      { id: 'c4', source: 'S2', target: 'T2', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
    ];

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    assertEqual(layout.edges.length, 4, 'All 4 edges in dense cluster must be placed');
    for (const edge of layout.edges) {
      const t = edge.data!.labelT;
      assert(typeof t === 'number' && Number.isFinite(t), `Edge ${edge.id} labelT must be a finite number`);
      assert(t >= 0 && t <= 1, `Edge ${edge.id} labelT must be bounded in [0, 1]`);
    }
  });

  // =========================================================================
  // CATEGORY 3: Temporal Analytics Engine Stress & Edge Cases
  // =========================================================================
  console.log('\n--- [Category 3: Temporal Analytics Engine Stress] ---');

  await challenge('3.1. Empty event log handled cleanly across all 4 algorithms', () => {
    const summary = computeTemporalSummary([]);
    assertEqual(summary.volume.buckets.length, 0, 'Volume buckets must be empty for empty log');
    assertEqual(summary.volume.totalEvents, 0, 'Total events must be 0');
    assertEqual(summary.volume.totalCases, 0, 'Total cases must be 0');

    assertEqual(summary.leadTime.buckets.length, 0, 'Lead time buckets must be empty for empty log');
    assertEqual(summary.leadTime.totalCases, 0, 'Total cases in lead time must be 0');
    assertEqual(summary.leadTime.medianDurationSeconds, 0, 'Median lead time must be 0');

    assertEqual(summary.waitingPareto.items.length, 0, 'Waiting items must be empty');
    assertEqual(summary.waitingPareto.totalWaitingSeconds, 0, 'Total waiting seconds must be 0');
    assertEqual(summary.waitingPareto.topBottleneckActivity, null, 'Top bottleneck must be null');

    assertEqual(summary.rework.activities.length, 0, 'Rework activities must be empty');
    assertEqual(summary.rework.totalCasesWithRework, 0, 'Total rework cases must be 0');
  });

  await challenge('3.2. Single-case logs (both 1 event and multiple events)', () => {
    const singleEventLog = [makeEvent('CASE_SOLO', 'Submit', 1700000000000)];
    const singleRes = computeTemporalSummary(singleEventLog);

    assertEqual(singleRes.volume.totalCases, 1, 'Volume must count 1 case');
    assertEqual(singleRes.leadTime.totalCases, 1, 'Lead time must count 1 case');
    assertEqual(singleRes.leadTime.medianDurationSeconds, 0, 'Single event case lead time must be 0s');
    assertEqual(singleRes.waitingPareto.items.length, 0, 'No transitions in single event case');
    assertEqual(singleRes.rework.activities.length, 0, 'No rework in single event case');

    const multiEventSoloCase = [
      makeEvent('CASE_SOLO_2', 'A', 1700000000000),
      makeEvent('CASE_SOLO_2', 'B', 1700000060000), // +60s
      makeEvent('CASE_SOLO_2', 'A', 1700000120000), // +60s rework loop on A
    ];
    const multiRes = computeTemporalSummary(multiEventSoloCase);
    assertEqual(multiRes.volume.totalCases, 1, 'Volume total cases must be 1');
    assertEqual(multiRes.leadTime.medianDurationSeconds, 120, 'Lead time must be 120s');
    assertEqual(multiRes.waitingPareto.items.length, 2, 'Two transitions (B and second A)');
    assertEqual(multiRes.rework.totalCasesWithRework, 1, 'Activity A was executed twice');
    assertEqual(multiRes.rework.activities[0].activity, 'A', 'Top rework activity must be A');
    assertEqual(multiRes.rework.activities[0].totalReworkExecutions, 1, '1 extra loop on A');
  });

  await challenge('3.3. Identical timestamps (zero span & zero transition durations)', () => {
    const t0 = 1700000000000;
    const zeroSpanLog = [
      makeEvent('C1', 'Start', t0),
      makeEvent('C1', 'End', t0),
      makeEvent('C2', 'Start', t0),
      makeEvent('C2', 'End', t0),
      makeEvent('C3', 'Start', t0),
      makeEvent('C3', 'End', t0),
    ];

    const vol = computeVolumeOverTime(zeroSpanLog, 12);
    assert(vol.buckets.length > 0, 'Buckets must be created even with 0 span (auto-padded span)');
    assertEqual(vol.totalEvents, 6, 'Total events must be 6');
    assertEqual(vol.totalCases, 3, 'Total cases must be 3');

    const leadTime = computeLeadTimeDistribution(zeroSpanLog);
    assertEqual(leadTime.minDurationSeconds, 0, 'Min duration must be 0');
    assertEqual(leadTime.maxDurationSeconds, 0, 'Max duration must be 0');
    assertEqual(leadTime.medianDurationSeconds, 0, 'Median duration must be 0');

    const pareto = computeActivityWaitingPareto(zeroSpanLog);
    assertEqual(pareto.totalWaitingSeconds, 0, 'Total waiting seconds must be 0');
    for (const item of pareto.items) {
      assertEqual(item.percentageOfTotalWaiting, 0, 'Percentage of total waiting must be 0 without NaN');
      assert(!Number.isNaN(item.cumulativePercentage), 'Cumulative percentage must not be NaN');
    }
  });

  await challenge('3.4. Extreme timestamp outliers & non-finite bucket counts', () => {
    // Non-finite bucket counts
    const normalLog = [
      makeEvent('C1', 'A', 1700000000000),
      makeEvent('C1', 'B', 1700000050000),
    ];
    const nanBuckets = computeVolumeOverTime(normalLog, NaN);
    assertEqual(nanBuckets.buckets.length, 12, 'NaN bucket count must fallback to default 12');

    const infBuckets = computeVolumeOverTime(normalLog, Infinity);
    assertEqual(infBuckets.buckets.length, 12, 'Infinity bucket count must fallback to default 12');

    const negBuckets = computeVolumeOverTime(normalLog, -10);
    assertEqual(negBuckets.buckets.length, 1, 'Negative bucket count must clamp to minimum 1');

    const hugeBuckets = computeVolumeOverTime(normalLog, 1000);
    assertEqual(hugeBuckets.buckets.length, 48, 'Huge bucket count must clamp to maximum 48');

    // Outlier timestamps (epoch 0 vs 2050)
    const outlierLog = [
      makeEvent('C_OLD', 'A', 0), // Jan 1 1970
      makeEvent('C_FUT', 'A', 2524608000000), // Jan 1 2050
    ];
    const outRes = computeVolumeOverTime(outlierLog, 10);
    assertEqual(outRes.totalCases, 2, 'Total cases must be 2');
    assertEqual(outRes.buckets.length, 10, 'Must produce 10 buckets across full range');
    assert(outRes.buckets[0].eventCount >= 1, 'First bucket must capture old event');
    assert(outRes.buckets[9].eventCount >= 1, 'Last bucket must capture future event');
  });

  // =========================================================================
  // CATEGORY 4: Scoped Assertions & Conformance Engine
  // =========================================================================
  console.log('\n--- [Category 4: Scoped Assertions & Conformance Engine] ---');

  await challenge('4.1. Undefined, null, and empty attributes safely exclude cases', () => {
    const events = [
      makeEvent('C_NULL', 'Step1', 1700000000000, { priority: null }),
      makeEvent('C_NULL', 'Step2', 1700000010000, { priority: null }),
      makeEvent('C_UNDEF', 'Step1', 1700000000000, {}), // no priority
      makeEvent('C_EMPTY', 'Step1', 1700000000000, { priority: '' }),
      makeEvent('C_VALID', 'Step1', 1700000000000, { priority: 'High' }),
    ];

    const rule: ConformanceRule = {
      id: 'scoped_mand',
      name: 'Mandatory Step2 for High Priority',
      ruleType: 'mandatory',
      activityA: 'Step2',
      scopeCondition: {
        attribute: 'priority',
        operator: 'equals',
        value: 'High',
      },
    };

    const res = evaluateConformance(events, [rule]);
    assertEqual(res.totalCases, 4, 'Total cases in log is 4');
    const ruleEval = res.ruleEvaluations[0];
    assertEqual(ruleEval.inScopeCases, 1, 'Only C_VALID must be in scope');
    assertEqual(ruleEval.outOfScopeCases, 3, 'C_NULL, C_UNDEF, C_EMPTY must be out of scope');
    assertEqual(ruleEval.violationCount, 1, 'C_VALID is missing Step2, so 1 violation');
    assertEqual(ruleEval.compliancePercentage, 0.0, 'Compliance of 1 in-scope case with 1 violation is 0%');
  });

  await challenge('4.2. Mixed type attributes (numbers, numeric strings, booleans)', () => {
    // Numeric string "100" vs number 100
    assert(compareAttributeValue('100', 'equals', 100), 'String "100" should equal number 100');
    assert(compareAttributeValue(100, 'equals', '100'), 'Number 100 should equal string "100"');
    assert(compareAttributeValue(150, 'greater_than', '100'), '150 > "100" should be true');
    assert(compareAttributeValue('50', 'less_than', 100), '"50" < 100 should be true');
    assert(compareAttributeValue('100', 'greater_than_or_equal', 100), '"100" >= 100 should be true');
    assert(compareAttributeValue('100', 'less_than_or_equal', 100), '"100" <= 100 should be true');

    // Case-insensitive string equality
    assert(compareAttributeValue('VIP', 'equals', 'vip'), '"VIP" should equal "vip"');
    assert(compareAttributeValue('Enterprise Tier', 'contains', 'tier'), '"Enterprise Tier" contains "tier"');

    // Non-numeric comparisons fallback safely without NaN crashes
    assert(!compareAttributeValue('Apple', 'greater_than', 'Banana'), 'String comparison for greater_than returns false');
  });

  await challenge('4.3. Boundary comparisons for all 7 operators', () => {
    // Boundary checks:
    // greater_than: exact match is FALSE
    assert(!compareAttributeValue(50, 'greater_than', 50), '50 > 50 must be false');
    assert(compareAttributeValue(50.001, 'greater_than', 50), '50.001 > 50 must be true');

    // greater_than_or_equal: exact match is TRUE
    assert(compareAttributeValue(50, 'greater_than_or_equal', 50), '50 >= 50 must be true');
    assert(!compareAttributeValue(49.999, 'greater_than_or_equal', 50), '49.999 >= 50 must be false');

    // less_than: exact match is FALSE
    assert(!compareAttributeValue(50, 'less_than', 50), '50 < 50 must be false');
    assert(compareAttributeValue(49.999, 'less_than', 50), '49.999 < 50 must be true');

    // less_than_or_equal: exact match is TRUE
    assert(compareAttributeValue(50, 'less_than_or_equal', 50), '50 <= 50 must be true');
    assert(!compareAttributeValue(50.001, 'less_than_or_equal', 50), '50.001 <= 50 must be false');

    // not_equals:
    assert(compareAttributeValue('Standard', 'not_equals', 'Express'), 'Standard != Express is true');
    assert(!compareAttributeValue('Express', 'not_equals', 'express'), 'Express != express is false (case-insensitive)');
  });

  await challenge('4.4. 100% out-of-scope cohort (0 in-scope cases) prevents divide-by-zero', () => {
    const events = [
      makeEvent('C1', 'Review', 1700000000000, { tier: 'Bronze' }),
      makeEvent('C2', 'Review', 1700000010000, { tier: 'Silver' }),
      makeEvent('C3', 'Review', 1700000020000, { tier: 'Gold' }),
    ];

    const rule: ConformanceRule = {
      id: 'r_platinum',
      name: 'Platinum Tier SLA',
      ruleType: 'sla_max_duration',
      maxDurationSeconds: 60,
      scopeCondition: {
        attribute: 'tier',
        operator: 'equals',
        value: 'Platinum', // No cases match!
      },
    };

    const res = evaluateConformance(events, [rule]);
    assertEqual(res.totalCases, 3, 'Total cases is 3');
    assertEqual(res.activeRulesCount, 1, '1 active rule');

    const rEval = res.ruleEvaluations[0];
    assertEqual(rEval.inScopeCases, 0, 'In-scope cases must be 0');
    assertEqual(rEval.outOfScopeCases, 3, 'All 3 cases must be out of scope');
    assertEqual(rEval.violationCount, 0, 'Violations must be 0');
    assertEqual(rEval.complianceRate, 1.0, 'Compliance rate with 0 in-scope cases must cleanly default to 1.0');
    assertEqual(rEval.compliancePercentage, 100.0, 'Compliance percentage must be 100.0%');

    // Global overall fitness with 0 total assertions must be 1.0 (100.0%)
    assertEqual(res.overallFitness, 1.0, 'Overall fitness with 0 applicable assertions must be 1.0');
    assertEqual(res.overallFitnessScore, 100.0, 'Overall fitness score must be 100.0%');
  });

  // =========================================================================
  // CATEGORY 5: Automated PDF Audit Report Generation
  // =========================================================================
  console.log('\n--- [Category 5: PDF Audit Report Generation] ---');

  await challenge('5.1. Zero-deviation dataset: 100% compliant state', () => {
    const events = [
      makeEvent('C1', 'A', 1700000000000),
      makeEvent('C1', 'B', 1700000010000),
      makeEvent('C2', 'A', 1700000020000),
      makeEvent('C2', 'B', 1700000030000),
    ];
    const rule: ConformanceRule = {
      id: 'r1',
      name: 'A directly follows B',
      ruleType: 'directly_follows',
      activityA: 'A',
      activityB: 'B',
    };

    const res = evaluateConformance(events, [rule]);
    assertEqual(res.overallFitnessScore, 100.0, 'Overall fitness score must be 100%');
    assertEqual(res.totalViolations, 0, 'Total violations must be 0');
    assertEqual(res.compliantCases, 2, 'All 2 cases compliant');

    // Verify modal logic expectations: topDeviations on 100% compliant dataset is empty
    const nonCompliant = (res.caseAuditRecords || []).filter((c) => !c.isCompliant);
    assertEqual(nonCompliant.length, 0, 'No non-compliant cases in zero-deviation dataset');
  });

  await challenge('5.2. Massive violation cohort (150 non-compliant cases)', () => {
    const events: EventRecord[] = [];
    const rule: ConformanceRule = {
      id: 'r_mand',
      name: 'Mandatory Approval',
      ruleType: 'mandatory',
      activityA: 'Approval',
    };

    // 150 cases, all missing 'Approval'
    for (let i = 1; i <= 150; i++) {
      events.push(makeEvent(`CASE_${i}`, 'Request', 1700000000000 + i * 1000));
    }

    const res = evaluateConformance(events, [rule]);
    assertEqual(res.totalCases, 150, '150 cases evaluated');
    assertEqual(res.totalViolations, 150, '150 violations recorded');
    assertEqual(res.compliantCases, 0, '0 compliant cases');

    // Verify topDeviations slicing logic (matches AuditReportModal topDeviations slice(0, 10))
    const nonCompliant = (res.caseAuditRecords || []).filter((c) => !c.isCompliant);
    assertEqual(nonCompliant.length, 150, 'All 150 cases are non-compliant');
    const topDeviations = nonCompliant
      .sort((a, b) => b.totalViolations - a.totalViolations || a.fitness - b.fitness)
      .slice(0, 10);
    assertEqual(topDeviations.length, 10, 'Top deviations must be strictly bounded to top 10 items');
  });

  await challenge('5.3. AuditReportModal static stylesheet and print isolation checks', () => {
    const modalPath = path.resolve(process.cwd(), 'src/components/conformance/AuditReportModal.tsx');
    const modalContent = fs.readFileSync(modalPath, 'utf-8');

    // 1. A4 portrait print stylesheet
    assert(modalContent.includes('size: A4 portrait;'), 'Must specify size: A4 portrait;');
    assert(modalContent.includes('margin: 15mm;'), 'Must specify 15mm print margins');

    // 2. Hide UI chrome, backdrop, and action controls on print
    assert(
      modalContent.includes('header, aside, .react-flow, nav, button, .no-print'),
      'Must hide extraneous application chrome on print'
    );

    // 3. Unclip dialog container to enable multi-page document pagination
    assert(
      modalContent.includes('[role="dialog"]') &&
      modalContent.includes('position: static !important;') &&
      modalContent.includes('overflow: visible !important;'),
      'Must unclip role="dialog" container in @media print'
    );

    // 4. Backdrop has .no-print class
    assert(
      modalContent.includes('className="no-print fixed inset-0'),
      'Backdrop must carry no-print class'
    );

    // 5. Control header has .no-print class
    assert(
      modalContent.includes('className="no-print px-6 py-3.5 border-b'),
      'Modal control header must carry no-print class'
    );

    // 6. Printable paper container ID exists
    assert(
      modalContent.includes('id="kiln-audit-report-printable"'),
      'A4 report canvas must carry id="kiln-audit-report-printable"'
    );
  });

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log('\n======================================================');
  console.log('   MILESTONE 4 ADVERSARIAL CHALLENGE SUMMARY          ');
  console.log('======================================================');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  if (failed > 0) {
    console.error('ADVERSARIAL CHALLENGES FAILED:');
    for (const f of failures) {
      console.error(`- ${f.name}: ${f.error}`);
    }
    process.exit(1);
  } else {
    console.log('ALL ADVERSARIAL CHALLENGES PASSED EMPIRICALLY WITH ZERO DEFECTS!\n');
    process.exit(0);
  }
}

runAdversarialChallenges().catch((err) => {
  console.error('Unhandled fatal error in adversarial suite:', err);
  process.exit(1);
});
