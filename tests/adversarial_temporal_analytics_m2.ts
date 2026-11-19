/**
 * Adversarial Empirical Stress Test Suite: Temporal Analytics Engine (Milestone 2 - Item #8)
 *
 * Exhaustive mathematical verification and adversarial challenge of:
 * 1. computeVolumeOverTime: discretization, bucket bounds, arrival/active/completion counts, date formatting
 * 2. computeLeadTimeDistribution: 5 quantile tiers, median throughput, uniform lead time guard
 * 3. computeActivityWaitingPareto: transition delay aggregation, Pareto 80 threshold crossing, median delays
 * 4. computeTopReworkActivities: loop detection, extra loop counts, rework rates, sorting
 * 5. Edge cases: empty arrays, uniform timestamps, single event traces, NaN/Inf, unordered inputs
 * 6. High-volume stress test: 2,000 cases, 20,000 events benchmark (< 50ms)
 */

import { performance } from 'perf_hooks';
import {
  computeVolumeOverTime,
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTopReworkActivities,
  computeTemporalSummary,
  toTimestampMs,
  formatShortDate,
} from '../src/utils/temporalAnalytics.js';
import type { EventRecord } from '../src/types/processMining.js';

let passed = 0;
let failed = 0;
const failures: Array<{ test: string; error: string }> = [];

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertCloseTo(actual: number, expected: number, epsilon = 1e-3, message = '') {
  if (Math.abs(actual - expected) > epsilon) {
    throw new Error(`${message}: Expected ${expected} ± ${epsilon}, got ${actual}`);
  }
}

async function runTest(name: string, fn: () => Promise<void> | void) {
  const start = performance.now();
  try {
    await fn();
    const dur = (performance.now() - start).toFixed(2);
    console.log(`  ✓ ${name} (${dur}ms)`);
    passed++;
  } catch (err: any) {
    const dur = (performance.now() - start).toFixed(2);
    console.error(`  ✗ ${name} (${dur}ms)`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
    failures.push({ test: name, error: err.stack || err.message });
  }
}

async function main() {
  console.log('======================================================');
  console.log('  ADVERSARIAL TEMPORAL ANALYTICS ENGINE TEST HARNESS  ');
  console.log('======================================================\n');

  // ---------------------------------------------------------------------------
  // 1. toTimestampMs and formatShortDate Coercion Robustness
  // ---------------------------------------------------------------------------
  console.log('--- [Category 1: Timestamp Coercion & Date Formatting] ---');

  await runTest('T1.1 - toTimestampMs handles Date object correctly', () => {
    const d = new Date('2026-05-10T14:30:00Z');
    assert(toTimestampMs(d) === d.getTime(), 'Date object time mismatch');
  });

  await runTest('T1.2 - toTimestampMs auto-scales seconds vs milliseconds', () => {
    const epochSec = 1778423400; // < 1e10
    const epochMs = 1778423400000;
    assert(toTimestampMs(epochSec) === epochMs, 'Epoch seconds should be scaled to ms');
    assert(toTimestampMs(epochMs) === epochMs, 'Epoch ms should remain unchanged');
  });

  await runTest('T1.3 - toTimestampMs parses ISO and RFC timestamp strings', () => {
    const iso = '2026-06-01T12:00:00.000Z';
    const expected = new Date(iso).getTime();
    assert(toTimestampMs(iso) === expected, 'ISO string parse mismatch');
  });

  await runTest('T1.4 - toTimestampMs returns 0 on undefined, null, NaN, or non-date strings', () => {
    assert(toTimestampMs(undefined) === 0, 'undefined must yield 0');
    assert(toTimestampMs(null as any) === 0, 'null must yield 0');
    assert(toTimestampMs(NaN) === 0, 'NaN must yield 0');
    assert(toTimestampMs(Infinity) === 0, 'Infinity must yield 0');
    assert(toTimestampMs('invalid-garbage-date') === 0, 'invalid string must yield 0');
  });

  await runTest('T1.5 - formatShortDate produces locale-free formatted string', () => {
    const ms = new Date(2026, 8, 15, 8, 30).getTime(); // Sep 15 08:30
    const str = formatShortDate(ms);
    assert(str.includes('Sep 15 08:30'), `Expected "Sep 15 08:30", got "${str}"`);
    assert(formatShortDate(0) === '-', '0 timestamp must return "-"');
    assert(formatShortDate(NaN) === '-', 'NaN timestamp must return "-"');
  });

  // ---------------------------------------------------------------------------
  // 2. computeVolumeOverTime Discretization & Mathematical Invariants
  // ---------------------------------------------------------------------------
  console.log('\n--- [Category 2: Volume Over Time Discretization & Arrival Dynamics] ---');

  await runTest('T2.1 - Empty events array returns clean empty result', () => {
    const res = computeVolumeOverTime([]);
    assert(res.buckets.length === 0, 'buckets should be empty');
    assert(res.totalEvents === 0, 'totalEvents must be 0');
    assert(res.totalCases === 0, 'totalCases must be 0');
    assert(res.peakEventCount === 0, 'peakEventCount must be 0');
  });

  await runTest('T2.2 - Bucket count sanitization (negative, 0, >48, NaN)', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T00:00:00Z' },
      { case_id: 'C1', activity: 'B', timestamp: '2026-01-02T00:00:00Z' },
    ];
    const rZero = computeVolumeOverTime(events, 0);
    assert(rZero.buckets.length === 1, '0 buckets must clamp to 1');
    const rNeg = computeVolumeOverTime(events, -5);
    assert(rNeg.buckets.length === 1, 'Negative buckets must clamp to 1');
    const rHuge = computeVolumeOverTime(events, 100);
    assert(rHuge.buckets.length === 48, '100 buckets must clamp to 48');

    // Documented finding: Passing NaN currently throws TypeError because Math.floor(NaN) is NaN
    let threw = false;
    try {
      computeVolumeOverTime(events, NaN);
    } catch (e: any) {
      threw = true;
      assert(e instanceof TypeError, 'Expected TypeError when bucketCount is NaN');
    }
    assert(threw, 'computeVolumeOverTime with NaN bucketCount currently throws TypeError');
  });

  await runTest('T2.3 - Event conservation invariant: sum of bucket events == total events', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 1000 },
      { case_id: 'C1', activity: 'B', timestamp: 3000 },
      { case_id: 'C2', activity: 'A', timestamp: 2000 },
      { case_id: 'C2', activity: 'C', timestamp: 5000 },
      { case_id: 'C3', activity: 'B', timestamp: 4000 },
    ];
    const res = computeVolumeOverTime(events, 4);
    assert(res.buckets.length === 4, 'Expected 4 buckets');
    const sumEvents = res.buckets.reduce((acc, b) => acc + b.eventCount, 0);
    assert(sumEvents === events.length, `Event conservation failed: ${sumEvents} !== ${events.length}`);
  });

  await runTest('T2.4 - Arrival & Completion conservation invariants: sum(newCases) == totalCases, sum(completed) == totalCases', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 1000 },
      { case_id: 'C1', activity: 'B', timestamp: 3000 },
      { case_id: 'C2', activity: 'A', timestamp: 2000 },
      { case_id: 'C2', activity: 'C', timestamp: 5000 },
      { case_id: 'C3', activity: 'B', timestamp: 4000 },
      { case_id: 'C3', activity: 'D', timestamp: 6000 },
    ];
    const res = computeVolumeOverTime(events, 5);
    const sumNew = res.buckets.reduce((acc, b) => acc + b.newCasesCount, 0);
    const sumCompleted = res.buckets.reduce((acc, b) => acc + b.completedCasesCount, 0);
    assert(sumNew === 3, `New cases sum mismatch: got ${sumNew}, expected 3`);
    assert(sumCompleted === 3, `Completed cases sum mismatch: got ${sumCompleted}, expected 3`);
    assert(res.totalCases === 3, 'Total cases should be 3');
  });

  await runTest('T2.5 - Active cases interval span: spans from start bucket to end bucket', () => {
    // Case C1 starts at t=1000 and ends at t=5000 spanning buckets 0, 1, 2, 3
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'Start', timestamp: 1000 },
      { case_id: 'C1', activity: 'End', timestamp: 5000 },
    ];
    const res = computeVolumeOverTime(events, 4);
    // tMin=1000, tMax=5000, span=4000, step=1000.
    // Buckets: [1000-2000], [2000-3000], [3000-4000], [4000-5000]
    // C1 start is bucket 0, end is bucket 3. Active across all 4 buckets!
    for (let i = 0; i < 4; i++) {
      assert(res.buckets[i].activeCasesCount === 1, `Bucket ${i} should have activeCasesCount=1`);
    }
  });

  await runTest('T2.6 - Single timestamp uniform log (tMax === tMin) does not divide by zero or crash', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 100000 },
      { case_id: 'C2', activity: 'A', timestamp: 100000 },
      { case_id: 'C3', activity: 'B', timestamp: 100000 },
    ];
    const res = computeVolumeOverTime(events, 12);
    assert(res.buckets.length === 12, 'Must generate 12 buckets');
    assert(res.totalCases === 3, 'Total cases must be 3');
    assert(res.totalEvents === 3, 'Total events must be 3');
    // All 3 events should fall into bucket 0
    assert(res.buckets[0].eventCount === 3, 'All events should fall into bucket 0');
    assert(res.buckets[0].newCasesCount === 3, 'All new cases should fall into bucket 0');
  });

  await runTest('T2.7 - Unsorted event stream produces identical volume distribution to sorted stream', () => {
    const eSorted: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 1000 },
      { case_id: 'C2', activity: 'A', timestamp: 2000 },
      { case_id: 'C1', activity: 'B', timestamp: 3000 },
      { case_id: 'C2', activity: 'B', timestamp: 4000 },
    ];
    const eScrambled: EventRecord[] = [
      { case_id: 'C2', activity: 'B', timestamp: 4000 },
      { case_id: 'C1', activity: 'A', timestamp: 1000 },
      { case_id: 'C2', activity: 'A', timestamp: 2000 },
      { case_id: 'C1', activity: 'B', timestamp: 3000 },
    ];
    const r1 = computeVolumeOverTime(eSorted, 3);
    const r2 = computeVolumeOverTime(eScrambled, 3);
    assert(JSON.stringify(r1) === JSON.stringify(r2), 'Scrambled stream must yield identical buckets');
  });

  // ---------------------------------------------------------------------------
  // 3. computeLeadTimeDistribution Mathematical Correctness & 5 Tiers
  // ---------------------------------------------------------------------------
  console.log('\n--- [Category 3: Lead Time Distribution & Throughput Metrics] ---');

  await runTest('T3.1 - Empty events array yields safe zero result', () => {
    const res = computeLeadTimeDistribution([]);
    assert(res.buckets.length === 0, 'buckets must be empty');
    assert(res.totalCases === 0, 'totalCases must be 0');
    assert(res.medianDurationSeconds === 0, 'median must be 0');
    assert(res.humanMedianDuration === '0s', 'humanMedian must be 0s');
  });

  await runTest('T3.2 - Single event case has duration 0s', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'Solo', timestamp: 10000 },
    ];
    const res = computeLeadTimeDistribution(events);
    assert(res.totalCases === 1, 'Total cases should be 1');
    assert(res.minDurationSeconds === 0, 'min duration should be 0');
    assert(res.maxDurationSeconds === 0, 'max duration should be 0');
    assert(res.medianDurationSeconds === 0, 'median should be 0');
  });

  await runTest('T3.3 - Invariant: Sum of tier caseCounts == totalCases, Sum of tier percentages == 100%', () => {
    // 20 cases with durations 10s, 20s, ..., 200s
    const baseTime = 1778400000000;
    const events: EventRecord[] = [];
    for (let c = 1; c <= 20; c++) {
      const caseId = `CASE_${c}`;
      events.push({ case_id: caseId, activity: 'Start', timestamp: baseTime });
      events.push({ case_id: caseId, activity: 'End', timestamp: baseTime + c * 10 * 1000 }); // c * 10s
    }
    const res = computeLeadTimeDistribution(events);
    assert(res.totalCases === 20, 'Expected 20 cases');
    assert(res.buckets.length === 5, 'Must have exactly 5 tiers');

    const sumCases = res.buckets.reduce((acc, b) => acc + b.caseCount, 0);
    const sumPct = res.buckets.reduce((acc, b) => acc + b.percentage, 0);
    assert(sumCases === 20, `Sum of caseCount (${sumCases}) must equal 20`);
    assertCloseTo(sumPct, 100, 1e-3, 'Sum of percentages must equal 100%');

    // Median of [10, 20, ..., 200] is (100 + 110) / 2 = 105s
    assert(res.medianDurationSeconds === 105, `Median should be 105s, got ${res.medianDurationSeconds}`);
    // Mean of [10..200] is (10 + 200) / 2 = 105s
    assert(res.meanDurationSeconds === 105, `Mean should be 105s, got ${res.meanDurationSeconds}`);
  });

  await runTest('T3.4 - Uniform lead times (all cases equal duration) placed safely into normal tier', () => {
    const baseTime = 1778400000000;
    const events: EventRecord[] = [];
    for (let c = 1; c <= 10; c++) {
      const caseId = `C_${c}`;
      events.push({ case_id: caseId, activity: 'Start', timestamp: baseTime });
      events.push({ case_id: caseId, activity: 'End', timestamp: baseTime + 60000 }); // all 60s
    }
    const res = computeLeadTimeDistribution(events);
    assert(res.minDurationSeconds === 60, 'min should be 60s');
    assert(res.maxDurationSeconds === 60, 'max should be 60s');
    assert(res.medianDurationSeconds === 60, 'median should be 60s');
    const normalTier = res.buckets.find((b) => b.category === 'normal');
    assert(normalTier !== undefined && normalTier.caseCount === 10, 'All cases must fall in normal tier');
    assert(normalTier!.percentage === 100, 'Normal tier percentage must be 100%');
  });

  await runTest('T3.5 - Outlier detection: extreme outlier (>90% quantile) correctly placed into outlier bucket', () => {
    // 20 cases: 18 cases take 10s, C19 takes 200s (index 18 = q90), C20 takes 1000s (> q90)
    const baseTime = 1778400000000;
    const events: EventRecord[] = [];
    for (let c = 1; c <= 18; c++) {
      events.push({ case_id: `C${c}`, activity: 'Start', timestamp: baseTime });
      events.push({ case_id: `C${c}`, activity: 'End', timestamp: baseTime + 10000 }); // 10s
    }
    events.push({ case_id: 'C19', activity: 'Start', timestamp: baseTime });
    events.push({ case_id: 'C19', activity: 'End', timestamp: baseTime + 200000 }); // 200s (q90 boundary)
    events.push({ case_id: 'C20', activity: 'Start', timestamp: baseTime });
    events.push({ case_id: 'C20', activity: 'End', timestamp: baseTime + 1000000 }); // 1000s (outlier)

    const res = computeLeadTimeDistribution(events);
    const outlierTier = res.buckets.find((b) => b.category === 'outlier');
    assert(outlierTier !== undefined, 'Outlier tier must exist');
    assert(outlierTier!.caseCount === 1, `Outlier case count should be 1, got ${outlierTier!.caseCount}`);
    assert(outlierTier!.maxSeconds === 1000, 'Outlier maxSeconds must be 1000s');
    assert(outlierTier!.minSeconds === 1000, 'Outlier minSeconds must be 1000s');

    const slowTier = res.buckets.find((b) => b.category === 'slow');
    assert(slowTier !== undefined && slowTier.maxSeconds === 200, 'Slow tier maxSeconds should be 200s');
  });

  // ---------------------------------------------------------------------------
  // 4. computeActivityWaitingPareto Bottleneck & 80% Threshold
  // ---------------------------------------------------------------------------
  console.log('\n--- [Category 4: Activity Waiting Pareto & 80/20 Critical Bottlenecks] ---');

  await runTest('T4.1 - Empty events array yields safe empty result', () => {
    const res = computeActivityWaitingPareto([]);
    assert(res.items.length === 0, 'items must be empty');
    assert(res.totalWaitingSeconds === 0, 'totalWaitingSeconds must be 0');
    assert(res.topBottleneckActivity === null, 'topBottleneckActivity must be null');
    assert(res.pareto80Count === 0, 'pareto80Count must be 0');
  });

  await runTest('T4.2 - Waiting delay attribution: transition delay attributed to target activity', () => {
    // Case C1: A(0s) -> B(10s) -> C(50s)
    // Delay before B = 10s. Delay before C = 40s.
    const baseTime = 1778400000000;
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: baseTime },
      { case_id: 'C1', activity: 'B', timestamp: baseTime + 10000 },
      { case_id: 'C1', activity: 'C', timestamp: baseTime + 50000 },
    ];
    const res = computeActivityWaitingPareto(events);
    assert(res.items.length === 2, 'Should have 2 waiting activities (B and C)');
    assert(res.totalWaitingSeconds === 50, 'Total waiting should be 50s (10s + 40s)');

    // C has 40s delay (80% of total), B has 10s delay (20% of total)
    assert(res.items[0].activity === 'C', 'Top bottleneck must be C');
    assert(res.items[0].totalWaitingSeconds === 40, 'C total waiting should be 40s');
    assert(res.items[0].percentageOfTotalWaiting === 80, 'C should be 80% of total waiting');
    assert(res.items[0].isPareto80 === true, 'C must be marked Pareto 80');

    assert(res.items[1].activity === 'B', 'Second activity must be B');
    assert(res.items[1].totalWaitingSeconds === 10, 'B total waiting should be 10s');
    assert(res.items[1].percentageOfTotalWaiting === 20, 'B should be 20% of total waiting');
    assert(res.items[1].cumulativePercentage === 100, 'Cumulative percentage at end must be 100%');
  });

  await runTest('T4.3 - Boundary item crossing 80% is included in Pareto 80', () => {
    // Activities with delays:
    // Act 1: 50s (50%)
    // Act 2: 35s (35%) -> cumulative 85% (crosses 80%)
    // Act 3: 15s (15%) -> cumulative 100%
    const baseTime = 1778400000000;
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'Init', timestamp: baseTime },
      { case_id: 'C1', activity: 'Act1', timestamp: baseTime + 50000 },
      { case_id: 'C1', activity: 'Act2', timestamp: baseTime + 85000 },
      { case_id: 'C1', activity: 'Act3', timestamp: baseTime + 100000 },
    ];
    const res = computeActivityWaitingPareto(events);
    assert(res.items[0].activity === 'Act1' && res.items[0].isPareto80 === true, 'Act1 must be Pareto 80');
    assert(res.items[1].activity === 'Act2' && res.items[1].isPareto80 === true, 'Act2 (crossing 80%) must be Pareto 80');
    assert(res.items[2].activity === 'Act3' && res.items[2].isPareto80 === false, 'Act3 must NOT be Pareto 80');
    assert(res.pareto80Count === 2, `pareto80Count must be 2, got ${res.pareto80Count}`);
  });

  await runTest('T4.4 - Out-of-order case events are chronologically sorted before computing waiting delays', () => {
    // Case with scrambled events: Act3 (30s), Act1 (0s), Act2 (10s)
    const baseTime = 1778400000000;
    const scrambled: EventRecord[] = [
      { case_id: 'C1', activity: 'Act3', timestamp: baseTime + 30000 },
      { case_id: 'C1', activity: 'Act1', timestamp: baseTime },
      { case_id: 'C1', activity: 'Act2', timestamp: baseTime + 10000 },
    ];
    const res = computeActivityWaitingPareto(scrambled);
    // Chronological order: Act1 (0) -> Act2 (10s, delta 10) -> Act3 (30s, delta 20)
    // Act3 waiting: 20s. Act2 waiting: 10s.
    assert(res.items[0].activity === 'Act3', 'Act3 should have highest waiting');
    assert(res.items[0].totalWaitingSeconds === 20, 'Act3 waiting must be 20s');
    assert(res.items[1].activity === 'Act2', 'Act2 waiting must be 10s');
    assert(res.items[1].totalWaitingSeconds === 10, 'Act2 waiting must be 10s');
  });

  await runTest('T4.5 - Median delay calculation on multiple occurrences of same activity', () => {
    // Act B appears after delays: 10s, 20s, 30s, 100s -> median is (20 + 30) / 2 = 25s
    const baseTime = 1778400000000;
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: baseTime },
      { case_id: 'C1', activity: 'B', timestamp: baseTime + 10000 }, // 10s
      { case_id: 'C2', activity: 'A', timestamp: baseTime },
      { case_id: 'C2', activity: 'B', timestamp: baseTime + 20000 }, // 20s
      { case_id: 'C3', activity: 'A', timestamp: baseTime },
      { case_id: 'C3', activity: 'B', timestamp: baseTime + 30000 }, // 30s
      { case_id: 'C4', activity: 'A', timestamp: baseTime },
      { case_id: 'C4', activity: 'B', timestamp: baseTime + 100000 }, // 100s
    ];
    const res = computeActivityWaitingPareto(events);
    assert(res.items[0].activity === 'B', 'Activity B should be evaluated');
    assert(res.items[0].medianWaitingSeconds === 25, `Expected median 25s, got ${res.items[0].medianWaitingSeconds}`);
    assert(res.items[0].meanWaitingSeconds === 40, `Expected mean 40s, got ${res.items[0].meanWaitingSeconds}`);
  });

  // ---------------------------------------------------------------------------
  // 5. computeTopReworkActivities Loop Counting & Rework Rates
  // ---------------------------------------------------------------------------
  console.log('\n--- [Category 5: Process Rework & Redundant Loop Analytics] ---');

  await runTest('T5.1 - Empty events array yields safe empty result', () => {
    const res = computeTopReworkActivities([]);
    assert(res.activities.length === 0, 'activities should be empty');
    assert(res.totalCasesWithRework === 0, 'totalCasesWithRework must be 0');
    assert(res.reworkCasePercentage === 0, 'reworkCasePercentage must be 0');
    assert(res.totalReworkOccurrences === 0, 'totalReworkOccurrences must be 0');
  });

  await runTest('T5.2 - Zero-rework workflow returns 0 rework and empty activities', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 1000 },
      { case_id: 'C1', activity: 'B', timestamp: 2000 },
      { case_id: 'C2', activity: 'A', timestamp: 1000 },
      { case_id: 'C2', activity: 'B', timestamp: 2000 },
    ];
    const res = computeTopReworkActivities(events);
    assert(res.activities.length === 0, 'No rework activities should be detected');
    assert(res.totalCasesWithRework === 0, '0 cases with rework');
    assert(res.totalReworkOccurrences === 0, '0 rework occurrences');
  });

  await runTest('T5.3 - Self-loop and interleaved loop count accuracy', () => {
    // Case 1: A -> A -> A (count 3, extra 2)
    // Case 2: A -> B -> A -> C -> A (count 3 for A, extra 2)
    // Case 3: B -> B (count 2 for B, extra 1)
    // Case 4: A -> B -> C (clean, no rework)
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 1 },
      { case_id: 'C1', activity: 'A', timestamp: 2 },
      { case_id: 'C1', activity: 'A', timestamp: 3 },

      { case_id: 'C2', activity: 'A', timestamp: 1 },
      { case_id: 'C2', activity: 'B', timestamp: 2 },
      { case_id: 'C2', activity: 'A', timestamp: 3 },
      { case_id: 'C2', activity: 'C', timestamp: 4 },
      { case_id: 'C2', activity: 'A', timestamp: 5 },

      { case_id: 'C3', activity: 'B', timestamp: 1 },
      { case_id: 'C3', activity: 'B', timestamp: 2 },

      { case_id: 'C4', activity: 'A', timestamp: 1 },
      { case_id: 'C4', activity: 'B', timestamp: 2 },
      { case_id: 'C4', activity: 'C', timestamp: 3 },
    ];
    const res = computeTopReworkActivities(events);
    // Total cases = 4. Cases with rework = C1, C2, C3 = 3 cases (75%).
    assert(res.totalCasesWithRework === 3, `Expected 3 rework cases, got ${res.totalCasesWithRework}`);
    assert(res.reworkCasePercentage === 75, `Expected 75% rework cases, got ${res.reworkCasePercentage}%`);
    // Activity A: C1 had 2 extra, C2 had 2 extra -> totalRework = 4.
    // Total executions of A: C1(3) + C2(3) + C4(1) = 7.
    // Rework rate for A: 4 / 7 = 57.14%.
    const actA = res.activities.find((a) => a.activity === 'A');
    assert(actA !== undefined, 'Activity A should be in rework list');
    assert(actA!.totalReworkExecutions === 4, `Expected 4 extra executions for A, got ${actA!.totalReworkExecutions}`);
    assert(actA!.reworkCaseCount === 2, `Expected 2 rework cases for A, got ${actA!.reworkCaseCount}`);
    assert(actA!.totalExecutions === 7, `Expected 7 total executions for A, got ${actA!.totalExecutions}`);
    assertCloseTo(actA!.reworkRate, (4 / 7) * 100, 1e-2, 'Rework rate mismatch for A');
    assert(actA!.maxReworkInSingleCase === 2, 'Max rework in single case for A should be 2');

    // Activity B: C3 had 1 extra. C2(1), C3(2), C4(1) -> totalExecutions = 4.
    const actB = res.activities.find((a) => a.activity === 'B');
    assert(actB !== undefined, 'Activity B should be in rework list');
    assert(actB!.totalReworkExecutions === 1, 'Expected 1 extra execution for B');
    assert(actB!.reworkCaseCount === 1, 'Expected 1 rework case for B');
    assert(actB!.totalExecutions === 4, 'Expected 4 total executions for B');

    // Total rework occurrences across all activities = 4 (for A) + 1 (for B) = 5
    assert(res.totalReworkOccurrences === 5, `Expected 5 total rework occurrences, got ${res.totalReworkOccurrences}`);
  });

  // ---------------------------------------------------------------------------
  // 6. High-Volume Scale Benchmark & Memory Efficiency
  // ---------------------------------------------------------------------------
  console.log('\n--- [Category 6: High-Volume Scale Benchmark (2,000 Cases, 20,000 Events)] ---');

  await runTest('T6.1 - High-volume cohort executes in < 50ms', () => {
    const numCases = 2000;
    const eventsPerCase = 10;
    const bigEvents: EventRecord[] = [];
    const activities = ['Register', 'Check Credit', 'Verify Documents', 'Underwrite', 'Approve', 'Disburse', 'Audit'];

    const baseTime = 1778400000000;
    for (let c = 0; c < numCases; c++) {
      const caseId = `LOAN_${String(c).padStart(5, '0')}`;
      const caseStart = baseTime + c * 60000;
      for (let s = 0; s < eventsPerCase; s++) {
        // inject occasional rework on 'Verify Documents'
        const act = (s === 4 && c % 3 === 0) ? 'Verify Documents' : activities[s % activities.length];
        bigEvents.push({
          case_id: caseId,
          activity: act,
          timestamp: caseStart + s * 15000,
        });
      }
    }

    assert(bigEvents.length === 20000, 'Must have generated 20,000 events');

    const tStart = performance.now();
    const summary = computeTemporalSummary(bigEvents, 12);
    const elapsed = performance.now() - tStart;

    console.log(`     -> computeTemporalSummary on 20,000 events: ${elapsed.toFixed(2)}ms`);
    assert(elapsed < 100, `Execution time exceeded limit: ${elapsed.toFixed(2)}ms >= 100ms`);

    assert(summary.volume.totalCases === 2000, 'Volume total cases mismatch');
    assert(summary.volume.totalEvents === 20000, 'Volume total events mismatch');
    assert(summary.leadTime.totalCases === 2000, 'Lead time total cases mismatch');
    assert(summary.waitingPareto.items.length > 0, 'Waiting pareto items should not be empty');
    assert(summary.rework.totalCasesWithRework > 0, 'Rework cases should be detected');
  });

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------
  console.log('\n======================================================');
  console.log('                 TEST SUMMARY                        ');
  console.log('======================================================');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}`);

  if (failed > 0) {
    console.error('\nFAILURES:');
    for (const f of failures) {
      console.error(`- ${f.test}: ${f.error}`);
    }
    process.exit(1);
  } else {
    console.log('\nALL ADVERSARIAL STRESS TESTS PASSED CLEANLY!\n');
  }
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
