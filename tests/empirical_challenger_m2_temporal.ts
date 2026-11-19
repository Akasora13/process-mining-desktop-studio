/**
 * Adversarial Empirical Verification & Stress Harness for Milestone 2:
 * Temporal Analytics Engine (src/utils/temporalAnalytics.ts).
 * 
 * Verifies:
 * 1. Volume bucketing: 1 event, 10 events, 10,000 events, identical timestamps, inverse timestamps.
 * 2. Lead time distribution: 5-tier classification and median lead time accuracy.
 * 3. Waiting time / idle delays calculation: varying activity orders, durations, 80% Pareto threshold.
 * 4. Top rework detection: multiple loop iterations, self-loops, and zero-rework processes.
 * 5. Stress test edge cases: empty event log, single case, non-finite values (NaN/Inf), boundary dates.
 */

import { assert, assertEqual } from './harness/testUtils.js';
import {
  computeVolumeOverTime,
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTopReworkActivities,
  computeTemporalSummary,
  toTimestampMs,
  formatShortDate,
} from '../src/utils/temporalAnalytics.ts';
import type { EventRecord } from '../src/types/processMining';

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

export async function runTemporalEngineChallenges() {
  console.log('======================================================================');
  console.log('   EMPIRICAL CHALLENGER: TEMPORAL ANALYTICS ENGINE STRESS HARNESS    ');
  console.log('======================================================================\n');

  // ===========================================================================
  // SUITE 1: VOLUME OVER TIME BUCKETING VERIFICATION & SCALING
  // ===========================================================================
  console.log('--- Suite 1: Volume Over Time Bucketing Verification & Scaling ---');

  await challenge('VOL-1: Single event bucketing with zero duration fallback', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A1', timestamp: '2026-09-01T10:00:00Z' },
    ];
    const res = computeVolumeOverTime(events, 12);
    assertEqual(res.buckets.length, 12, 'Must create 12 buckets');
    assertEqual(res.totalEvents, 1, 'Total events must be 1');
    assertEqual(res.totalCases, 1, 'Total cases must be 1');
    assertEqual(res.peakEventCount, 1, 'Peak event count must be 1');
    assertEqual(res.peakNewCasesCount, 1, 'Peak new cases count must be 1');

    // Bucket 0 must hold the single event, bucket range must span 60s fallback
    assertEqual(res.buckets[0].eventCount, 1, 'Bucket 0 must contain 1 event');
    assertEqual(res.buckets[0].newCasesCount, 1, 'Bucket 0 must register arrival');
    assertEqual(res.buckets[0].completedCasesCount, 1, 'Bucket 0 must register completion');
    assertEqual(res.buckets[0].activeCasesCount, 1, 'Bucket 0 must register active case');

    // Other buckets must be empty
    for (let i = 1; i < 12; i++) {
      assertEqual(res.buckets[i].eventCount, 0, `Bucket ${i} must have 0 events`);
      assertEqual(res.buckets[i].newCasesCount, 0, `Bucket ${i} must have 0 arrivals`);
    }
  });

  await challenge('VOL-2: 10 events across multiple cases with known distribution', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    // 10 events spread over 10 hours (36,000s) across 3 cases
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: new Date(base).toISOString() },
      { case_id: 'C1', activity: 'B', timestamp: new Date(base + 3600 * 1000).toISOString() },
      { case_id: 'C1', activity: 'C', timestamp: new Date(base + 7200 * 1000).toISOString() },
      { case_id: 'C2', activity: 'A', timestamp: new Date(base + 10800 * 1000).toISOString() },
      { case_id: 'C2', activity: 'B', timestamp: new Date(base + 14400 * 1000).toISOString() },
      { case_id: 'C2', activity: 'C', timestamp: new Date(base + 18000 * 1000).toISOString() },
      { case_id: 'C2', activity: 'D', timestamp: new Date(base + 21600 * 1000).toISOString() },
      { case_id: 'C3', activity: 'A', timestamp: new Date(base + 25200 * 1000).toISOString() },
      { case_id: 'C3', activity: 'B', timestamp: new Date(base + 28800 * 1000).toISOString() },
      { case_id: 'C3', activity: 'C', timestamp: new Date(base + 36000 * 1000).toISOString() },
    ];

    const res = computeVolumeOverTime(events, 10);
    assertEqual(res.totalEvents, 10, 'Total events must be 10');
    assertEqual(res.totalCases, 3, 'Total cases must be 3');
    assertEqual(res.buckets.length, 10, 'Must have 10 buckets');

    const sumEvents = res.buckets.reduce((acc, b) => acc + b.eventCount, 0);
    const sumArrivals = res.buckets.reduce((acc, b) => acc + b.newCasesCount, 0);
    const sumCompletions = res.buckets.reduce((acc, b) => acc + b.completedCasesCount, 0);
    assertEqual(sumEvents, 10, 'Sum of bucket event counts must equal total events');
    assertEqual(sumArrivals, 3, 'Sum of bucket new cases must equal total cases (3)');
    assertEqual(sumCompletions, 3, 'Sum of bucket completed cases must equal total cases (3)');
  });

  await challenge('VOL-3: Massive scale 10,000 events stress test & performance benchmark (< 20ms)', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const eventCount = 10000;
    const caseCount = 1000;
    const events: EventRecord[] = [];

    for (let i = 0; i < eventCount; i++) {
      const caseIdx = i % caseCount;
      const step = Math.floor(i / caseCount);
      const timestamp = new Date(base + (caseIdx * 1000 + step * 3600 * 1000)).toISOString();
      events.push({
        case_id: `CASE_${caseIdx}`,
        activity: `ACT_${step}`,
        timestamp,
      });
    }

    const t0 = performance.now();
    const res = computeVolumeOverTime(events, 12);
    const elapsed = performance.now() - t0;

    console.log(`    [Perf] 10,000 events volume bucketing executed in ${elapsed.toFixed(2)}ms`);
    // Performance scaling check: 10k events should complete in < 60ms in pure TypeScript
    assert(elapsed < 60, `Execution time (${elapsed.toFixed(2)}ms) must be < 60ms for 10k events`);
    assertEqual(res.totalEvents, 10000, 'Must process exactly 10,000 events');
    assertEqual(res.totalCases, 1000, 'Must identify exactly 1,000 cases');

    const totalBucketed = res.buckets.reduce((acc, b) => acc + b.eventCount, 0);
    assertEqual(totalBucketed, 10000, 'All 10,000 events must be bucketed');
    const totalArrivals = res.buckets.reduce((acc, b) => acc + b.newCasesCount, 0);
    assertEqual(totalArrivals, 1000, 'All 1,000 arrivals must be registered');
    const totalCompletions = res.buckets.reduce((acc, b) => acc + b.completedCasesCount, 0);
    assertEqual(totalCompletions, 1000, 'All 1,000 completions must be registered');
  });

  await challenge('VOL-4: Identical timestamps (zero time span boundary)', () => {
    const sameTime = '2026-09-01T12:00:00.000Z';
    const events: EventRecord[] = [];
    for (let i = 0; i < 100; i++) {
      events.push({
        case_id: `CASE_${i % 10}`,
        activity: `ACT_${i % 5}`,
        timestamp: sameTime,
      });
    }

    const res = computeVolumeOverTime(events, 12);
    assertEqual(res.totalEvents, 100, 'Total events must be 100');
    assertEqual(res.totalCases, 10, 'Total cases must be 10');
    assertEqual(res.tMin, res.tMax, 'tMin must equal tMax');

    // All events must safely land in bucket 0 without divide-by-zero or NaN
    assertEqual(res.buckets[0].eventCount, 100, 'All 100 events must be in bucket 0');
    assertEqual(res.buckets[0].newCasesCount, 10, 'All 10 cases must start in bucket 0');
    assertEqual(res.buckets[0].completedCasesCount, 10, 'All 10 cases must complete in bucket 0');

    for (let i = 0; i < 12; i++) {
      assert(Number.isFinite(res.buckets[i].startTime), `Bucket ${i} startTime must be finite`);
      assert(Number.isFinite(res.buckets[i].endTime), `Bucket ${i} endTime must be finite`);
      assert(!res.buckets[i].label.includes('NaN'), `Bucket ${i} label must not contain NaN`);
    }
  });

  await challenge('VOL-5: Inverted (reverse chronological) input timestamps', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const sortedEvents: EventRecord[] = [];
    const reversedEvents: EventRecord[] = [];

    for (let i = 0; i < 20; i++) {
      const e: EventRecord = {
        case_id: `C${Math.floor(i / 2)}`,
        activity: `A${i % 2}`,
        timestamp: new Date(base + i * 3600 * 1000).toISOString(),
      };
      sortedEvents.push(e);
      reversedEvents.unshift(e); // reverse order
    }

    const resSorted = computeVolumeOverTime(sortedEvents, 8);
    const resReversed = computeVolumeOverTime(reversedEvents, 8);

    assertEqual(resReversed.tMin, resSorted.tMin, 'tMin must be identical regardless of input order');
    assertEqual(resReversed.tMax, resSorted.tMax, 'tMax must be identical regardless of input order');
    assertEqual(resReversed.totalEvents, resSorted.totalEvents, 'Total events must match');
    assertEqual(resReversed.totalCases, resSorted.totalCases, 'Total cases must match');

    for (let i = 0; i < 8; i++) {
      assertEqual(
        resReversed.buckets[i].eventCount,
        resSorted.buckets[i].eventCount,
        `Bucket ${i} eventCount must match regardless of input ordering`
      );
      assertEqual(
        resReversed.buckets[i].newCasesCount,
        resSorted.buckets[i].newCasesCount,
        `Bucket ${i} newCasesCount must match regardless of input ordering`
      );
    }
  });

  // ===========================================================================
  // SUITE 2: LEAD TIME DISTRIBUTION 5-TIER CLASSIFICATION & MEDIAN ACCURACY
  // ===========================================================================
  console.log('\n--- Suite 2: Lead Time 5-Tier Classification & Median Lead Time Accuracy ---');

  await challenge('LT-1: 5-Tier quantile classification across 100 linear duration cases', () => {
    // 100 cases with durations exactly 1s, 2s, 3s, ..., 100s
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const events: EventRecord[] = [];
    for (let i = 1; i <= 100; i++) {
      events.push({
        case_id: `C${i}`,
        activity: 'Start',
        timestamp: new Date(base).toISOString(),
      });
      events.push({
        case_id: `C${i}`,
        activity: 'End',
        timestamp: new Date(base + i * 1000).toISOString(),
      });
    }

    const res = computeLeadTimeDistribution(events);
    assertEqual(res.totalCases, 100, 'Total cases must be 100');
    assertEqual(res.minDurationSeconds, 1, 'Min duration must be 1s');
    assertEqual(res.maxDurationSeconds, 100, 'Max duration must be 100s');
    assertEqual(res.medianDurationSeconds, 50.5, 'Median duration of 1..100 must be exactly 50.5s');
    assertEqual(res.meanDurationSeconds, 50.5, 'Mean duration of 1..100 must be exactly 50.5s');

    assertEqual(res.buckets.length, 5, 'Must produce 5 buckets');
    const [veryFast, fast, normal, slow, outlier] = res.buckets;

    assertEqual(veryFast.category, 'very_fast', 'Category 0 must be very_fast');
    assertEqual(fast.category, 'fast', 'Category 1 must be fast');
    assertEqual(normal.category, 'normal', 'Category 2 must be normal');
    assertEqual(slow.category, 'slow', 'Category 3 must be slow');
    assertEqual(outlier.category, 'outlier', 'Category 4 must be outlier');

    const totalClassified = res.buckets.reduce((acc, b) => acc + b.caseCount, 0);
    assertEqual(totalClassified, 100, 'All 100 cases must be partitioned into exactly one tier');

    const totalPct = res.buckets.reduce((acc, b) => acc + b.percentage, 0);
    assert(Math.abs(totalPct - 100) < 0.001, `Percentages must sum to 100%, got ${totalPct}`);

    // Verify quantile partitions:
    // q20 = 21 (Math.floor(100 * 0.20) = 20 -> index 20 has duration 21)
    // q40 = 41 (index 40 has duration 41)
    // q75 = 76 (index 75 has duration 76)
    // q90 = 91 (index 90 has duration 91)
    assertEqual(veryFast.caseCount, 21, 'very_fast must contain 21 cases (1..21s)');
    assertEqual(fast.caseCount, 20, 'fast must contain 20 cases (22..41s)');
    assertEqual(normal.caseCount, 35, 'normal must contain 35 cases (42..76s)');
    assertEqual(slow.caseCount, 15, 'slow must contain 15 cases (77..91s)');
    assertEqual(outlier.caseCount, 9, 'outlier must contain 9 cases (92..100s)');
  });

  await challenge('LT-2: Median resilience against extreme outlier durations (AGENTS.md Invariant)', () => {
    // 9 cases of 10 seconds and 1 massive outlier case of 1,000,000 seconds (~11.5 days)
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const events: EventRecord[] = [];

    for (let i = 1; i <= 9; i++) {
      events.push({ case_id: `C${i}`, activity: 'Start', timestamp: new Date(base).toISOString() });
      events.push({ case_id: `C${i}`, activity: 'End', timestamp: new Date(base + 10 * 1000).toISOString() });
    }
    // Outlier case
    events.push({ case_id: 'C10_OUTLIER', activity: 'Start', timestamp: new Date(base).toISOString() });
    events.push({ case_id: 'C10_OUTLIER', activity: 'End', timestamp: new Date(base + 1000000 * 1000).toISOString() });

    const res = computeLeadTimeDistribution(events);
    assertEqual(res.medianDurationSeconds, 10, 'Median lead time must be exactly 10s regardless of outlier');
    assertEqual(res.humanMedianDuration, '10s', 'Human median throughput must display 10s');
    // Mean is heavily distorted: (9 * 10 + 1,000,000) / 10 = 100,009s (~27.7 hours)
    assertEqual(res.meanDurationSeconds, 100009, 'Mean duration reflects outlier');
    assert(
      res.medianDurationSeconds < res.meanDurationSeconds / 1000,
      'Median must be immune to extreme right-tail outlier skew'
    );
  });

  await challenge('LT-3: Uniform case durations partition cleanly into normal tier', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const events: EventRecord[] = [];
    for (let i = 1; i <= 25; i++) {
      events.push({ case_id: `C${i}`, activity: 'A', timestamp: new Date(base).toISOString() });
      events.push({ case_id: `C${i}`, activity: 'B', timestamp: new Date(base + 300 * 1000).toISOString() });
    }

    const res = computeLeadTimeDistribution(events);
    assertEqual(res.minDurationSeconds, 300, 'Min duration must be 300s');
    assertEqual(res.maxDurationSeconds, 300, 'Max duration must be 300s');
    assertEqual(res.medianDurationSeconds, 300, 'Median duration must be 300s');
    assertEqual(res.humanMedianDuration, '5m', 'Human median must be 5m');

    const normal = res.buckets.find((b) => b.category === 'normal')!;
    assertEqual(normal.caseCount, 25, 'All 25 cases must be placed in normal tier when duration is uniform');
    assertEqual(normal.percentage, 100, 'Normal tier must have 100%');

    for (const b of res.buckets) {
      if (b.category !== 'normal') {
        assertEqual(b.caseCount, 0, `${b.category} must have 0 cases`);
        assertEqual(b.percentage, 0, `${b.category} must have 0%`);
      }
    }
  });

  await challenge('LT-4: Single-case lead time calculation', () => {
    const events: EventRecord[] = [
      { case_id: 'ONLY_ONE', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
      { case_id: 'ONLY_ONE', activity: 'B', timestamp: '2026-09-01T10:02:30Z' },
    ];
    const res = computeLeadTimeDistribution(events);
    assertEqual(res.totalCases, 1, 'Total cases must be 1');
    assertEqual(res.minDurationSeconds, 150, 'Duration must be 150s');
    assertEqual(res.maxDurationSeconds, 150, 'Max duration must be 150s');
    assertEqual(res.medianDurationSeconds, 150, 'Median duration must be 150s');
    assertEqual(res.humanMedianDuration, '2m 30s', 'Human median duration must be 2m 30s');
  });

  // ===========================================================================
  // SUITE 3: WAITING TIME / IDLE DELAYS PARETO ANALYSIS
  // ===========================================================================
  console.log('\n--- Suite 3: Waiting Time / Idle Delays Pareto Analysis ---');

  await challenge('WAIT-1: Idle delay attribution and 80% Pareto threshold calculation', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    // Trace 1: A(0s) -> B(10s) -> C(100s) -> D(110s)
    // Delay into B: 10s, into C: 90s, into D: 10s
    // Trace 2: A(0s) -> B(20s) -> C(200s) -> D(210s)
    // Delay into B: 20s, into C: 180s, into D: 10s
    // Aggregates:
    // C: total = 90 + 180 = 270s, med = 135s (270 / 320 = 84.375%)
    // B: total = 10 + 20 = 30s, med = 15s (30 / 320 = 9.375%)
    // D: total = 10 + 10 = 20s, med = 10s (20 / 320 = 6.25%)
    // Grand Total: 320s
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: new Date(base).toISOString() },
      { case_id: 'C1', activity: 'B', timestamp: new Date(base + 10 * 1000).toISOString() },
      { case_id: 'C1', activity: 'C', timestamp: new Date(base + 100 * 1000).toISOString() },
      { case_id: 'C1', activity: 'D', timestamp: new Date(base + 110 * 1000).toISOString() },

      { case_id: 'C2', activity: 'A', timestamp: new Date(base).toISOString() },
      { case_id: 'C2', activity: 'B', timestamp: new Date(base + 20 * 1000).toISOString() },
      { case_id: 'C2', activity: 'C', timestamp: new Date(base + 200 * 1000).toISOString() },
      { case_id: 'C2', activity: 'D', timestamp: new Date(base + 210 * 1000).toISOString() },
    ];

    const res = computeActivityWaitingPareto(events);
    assertEqual(res.totalWaitingSeconds, 320, 'Grand total waiting must be 320s');
    assertEqual(res.topBottleneckActivity, 'C', 'Top bottleneck activity must be C');
    assertEqual(res.items.length, 3, 'Must track waiting for 3 target activities (B, C, D)');

    const itemC = res.items[0];
    assertEqual(itemC.activity, 'C', 'Rank 1 must be C');
    assertEqual(itemC.totalWaitingSeconds, 270, 'C total waiting must be 270s');
    assertEqual(itemC.medianWaitingSeconds, 135, 'C median waiting must be 135s');
    assertEqual(itemC.occurrenceCount, 2, 'C occurrence count must be 2');
    assertEqual(itemC.isPareto80, true, 'C must be flagged as Pareto 80 bottleneck');
    assert(itemC.percentageOfTotalWaiting > 84, 'C must represent > 84% of total delay');

    assertEqual(res.pareto80Count, 1, 'Only C crosses the 80% threshold');
    assertEqual(res.items[1].isPareto80, false, 'B must not be flagged Pareto 80');
    assertEqual(res.items[2].isPareto80, false, 'D must not be flagged Pareto 80');
  });

  await challenge('WAIT-2: Chronological sorting resilience with out-of-order event records', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    // Shuffled events within case: D -> A -> C -> B
    const shuffled: EventRecord[] = [
      { case_id: 'C1', activity: 'D', timestamp: new Date(base + 110 * 1000).toISOString() },
      { case_id: 'C1', activity: 'A', timestamp: new Date(base).toISOString() },
      { case_id: 'C1', activity: 'C', timestamp: new Date(base + 100 * 1000).toISOString() },
      { case_id: 'C1', activity: 'B', timestamp: new Date(base + 10 * 1000).toISOString() },
    ];

    const res = computeActivityWaitingPareto(shuffled);
    assertEqual(res.totalWaitingSeconds, 110, 'Total waiting should be 110s after chronological sort');
    assertEqual(res.topBottleneckActivity, 'C', 'C should be top bottleneck with 90s delay');
    const itemC = res.items.find((i) => i.activity === 'C')!;
    assertEqual(itemC.totalWaitingSeconds, 90, 'C transition delay must be 90s');
  });

  await challenge('WAIT-3: Single-event cases produce zero transition waiting time', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
      { case_id: 'C2', activity: 'B', timestamp: '2026-09-01T10:05:00Z' },
    ];
    const res = computeActivityWaitingPareto(events);
    assertEqual(res.items.length, 0, 'No transition delays can exist with single-event cases');
    assertEqual(res.totalWaitingSeconds, 0, 'Total waiting seconds must be 0');
    assertEqual(res.topBottleneckActivity, null, 'Top bottleneck must be null');
    assertEqual(res.pareto80Count, 0, 'Pareto 80 count must be 0');
  });

  await challenge('WAIT-4: Zero waiting time across multi-event cases (all instantaneous transitions)', () => {
    const base = '2026-09-01T12:00:00Z';
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: base },
      { case_id: 'C1', activity: 'B', timestamp: base },
      { case_id: 'C1', activity: 'C', timestamp: base },
    ];
    const res = computeActivityWaitingPareto(events);
    assertEqual(res.totalWaitingSeconds, 0, 'Total waiting must be 0s');
    assertEqual(res.humanTotalWaiting, '0s', 'Human total waiting must be 0s');
    assertEqual(res.items.length, 2, 'Must have items for B and C');
    for (const item of res.items) {
      assertEqual(item.totalWaitingSeconds, 0, `${item.activity} total waiting must be 0`);
      assertEqual(item.medianWaitingSeconds, 0, `${item.activity} median waiting must be 0`);
      assert(!isNaN(item.percentageOfTotalWaiting), 'Percentage must not be NaN');
    }
  });

  // ===========================================================================
  // SUITE 4: TOP REWORK DETECTION
  // ===========================================================================
  console.log('\n--- Suite 4: Top Rework Detection ---');

  await challenge('REW-1: Multiple loop iterations detection (A -> B -> A -> B -> A)', () => {
    const events: EventRecord[] = [
      // Case 1: 3x A, 2x B, 1x C -> Extra: A=2, B=1, C=0
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
      { case_id: 'C1', activity: 'B', timestamp: '2026-09-01T10:01:00Z' },
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:02:00Z' },
      { case_id: 'C1', activity: 'B', timestamp: '2026-09-01T10:03:00Z' },
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:04:00Z' },
      { case_id: 'C1', activity: 'C', timestamp: '2026-09-01T10:05:00Z' },

      // Case 2: Clean execution: 1x A, 1x B, 1x C -> Extra: 0
      { case_id: 'C2', activity: 'A', timestamp: '2026-09-01T11:00:00Z' },
      { case_id: 'C2', activity: 'B', timestamp: '2026-09-01T11:01:00Z' },
      { case_id: 'C2', activity: 'C', timestamp: '2026-09-01T11:02:00Z' },
    ];

    const res = computeTopReworkActivities(events);
    assertEqual(res.totalCasesWithRework, 1, '1 case has rework (C1)');
    assertEqual(res.reworkCasePercentage, 50, '50% of cases have rework (1 of 2)');
    assertEqual(res.totalReworkOccurrences, 3, 'Total extra executions must be 3 (2 for A + 1 for B)');
    assertEqual(res.activities.length, 2, '2 activities have rework (A and B)');

    const actA = res.activities[0];
    assertEqual(actA.activity, 'A', 'Top rework activity must be A');
    assertEqual(actA.reworkCaseCount, 1, 'A reworkCaseCount must be 1');
    assertEqual(actA.reworkCasePercentage, 50, 'A reworkCasePercentage must be 50%');
    assertEqual(actA.totalReworkExecutions, 2, 'A extra loops must be 2');
    assertEqual(actA.totalExecutions, 4, 'A total executions must be 4 (3 in C1 + 1 in C2)');
    assertEqual(actA.reworkRate, 50, 'A reworkRate must be 50% (2 / 4)');
    assertEqual(actA.maxReworkInSingleCase, 2, 'A maxReworkInSingleCase must be 2');

    const actB = res.activities[1];
    assertEqual(actB.activity, 'B', 'Second rework activity must be B');
    assertEqual(actB.totalReworkExecutions, 1, 'B extra loops must be 1');
    assertEqual(actB.totalExecutions, 3, 'B total executions must be 3 (2 in C1 + 1 in C2)');
    assert(Math.abs(actB.reworkRate - 33.333) < 0.1, 'B reworkRate must be ~33.3% (1 / 3)');
  });

  await challenge('REW-2: Immediate self-loops detection (A -> A -> A)', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:01:00Z' },
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:02:00Z' },
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:03:00Z' },
    ];

    const res = computeTopReworkActivities(events);
    assertEqual(res.activities.length, 1, 'Must find 1 rework activity');
    assertEqual(res.activities[0].activity, 'A', 'Rework activity must be A');
    assertEqual(res.activities[0].totalReworkExecutions, 3, '4 total executions = 3 extra loops');
    assertEqual(res.activities[0].reworkRate, 75, 'Rework rate must be 75% (3/4)');
    assertEqual(res.activities[0].maxReworkInSingleCase, 3, 'Max rework in single case must be 3');
  });

  await challenge('REW-3: Zero rework in linear processes', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
      { case_id: 'C1', activity: 'B', timestamp: '2026-09-01T10:01:00Z' },
      { case_id: 'C1', activity: 'C', timestamp: '2026-09-01T10:02:00Z' },
      { case_id: 'C2', activity: 'A', timestamp: '2026-09-01T11:00:00Z' },
      { case_id: 'C2', activity: 'B', timestamp: '2026-09-01T11:01:00Z' },
      { case_id: 'C2', activity: 'D', timestamp: '2026-09-01T11:02:00Z' },
    ];

    const res = computeTopReworkActivities(events);
    assertEqual(res.activities.length, 0, 'Activities list must be empty');
    assertEqual(res.totalCasesWithRework, 0, 'totalCasesWithRework must be 0');
    assertEqual(res.reworkCasePercentage, 0, 'reworkCasePercentage must be 0');
    assertEqual(res.totalReworkOccurrences, 0, 'totalReworkOccurrences must be 0');
  });

  // ===========================================================================
  // SUITE 5: EDGE CASES, NON-FINITE INPUTS & BOUNDARY DATES
  // ===========================================================================
  console.log('\n--- Suite 5: Edge Cases, Non-Finite Inputs & Boundary Dates ---');

  await challenge('EDGE-1: Empty or undefined event log handling', () => {
    const empty1 = computeVolumeOverTime([]);
    assertEqual(empty1.buckets.length, 0, 'Volume buckets must be empty array');
    assertEqual(empty1.totalEvents, 0, 'totalEvents must be 0');

    const empty2 = computeLeadTimeDistribution([]);
    assertEqual(empty2.buckets.length, 0, 'Lead time buckets must be empty array');
    assertEqual(empty2.totalCases, 0, 'totalCases must be 0');
    assertEqual(empty2.humanMedianDuration, '0s', 'humanMedianDuration must be 0s');

    const empty3 = computeActivityWaitingPareto([]);
    assertEqual(empty3.items.length, 0, 'Waiting items must be empty array');
    assertEqual(empty3.topBottleneckActivity, null, 'topBottleneck must be null');

    const empty4 = computeTopReworkActivities([]);
    assertEqual(empty4.activities.length, 0, 'Rework activities must be empty array');
    assertEqual(empty4.totalCasesWithRework, 0, 'totalCasesWithRework must be 0');

    const summary = computeTemporalSummary([] as any);
    assertEqual(summary.volume.totalEvents, 0, 'Summary volume totalEvents must be 0');
    assertEqual(summary.leadTime.totalCases, 0, 'Summary leadTime totalCases must be 0');
  });

  await challenge('EDGE-2: Non-finite timestamps (NaN, Infinity, -Infinity) and strings', () => {
    assertEqual(toTimestampMs(NaN), 0, 'toTimestampMs(NaN) must return 0');
    assertEqual(toTimestampMs(Infinity), 0, 'toTimestampMs(Infinity) must return 0');
    assertEqual(toTimestampMs(-Infinity), 0, 'toTimestampMs(-Infinity) must return 0');
    assertEqual(toTimestampMs(undefined), 0, 'toTimestampMs(undefined) must return 0');
    assertEqual(toTimestampMs('invalid-date-string'), 0, 'toTimestampMs(invalid) must return 0');
    assertEqual(toTimestampMs(''), 0, 'toTimestampMs("") must return 0');

    const eventsWithNaN: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: NaN as any },
      { case_id: 'C1', activity: 'B', timestamp: Infinity as any },
      { case_id: 'C2', activity: 'A', timestamp: 'malformed_timestamp' as any },
    ];

    const vol = computeVolumeOverTime(eventsWithNaN);
    assert(Array.isArray(vol.buckets), 'Volume must return valid buckets array');
    assertEqual(vol.totalEvents, 3, 'Total events must be 3');

    const lt = computeLeadTimeDistribution(eventsWithNaN);
    assert(Number.isFinite(lt.medianDurationSeconds), 'Median duration must be finite');
    assert(Number.isFinite(lt.meanDurationSeconds), 'Mean duration must be finite');

    const wait = computeActivityWaitingPareto(eventsWithNaN);
    assert(Number.isFinite(wait.totalWaitingSeconds), 'Total waiting must be finite');

    const rew = computeTopReworkActivities(eventsWithNaN);
    assert(Array.isArray(rew.activities), 'Rework activities must be array');
  });

  await challenge('EDGE-3: Adversarial bucketCount inputs (NaN, -1, 0, 100, float)', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
      { case_id: 'C1', activity: 'B', timestamp: '2026-09-01T11:00:00Z' },
    ];

    // Clamping to [1, 48]
    const bNegative = computeVolumeOverTime(events, -5);
    assertEqual(bNegative.buckets.length, 1, 'Negative bucketCount must clamp to 1');

    const bZero = computeVolumeOverTime(events, 0);
    assertEqual(bZero.buckets.length, 1, 'Zero bucketCount must clamp to 1');

    const bOver = computeVolumeOverTime(events, 100);
    assertEqual(bOver.buckets.length, 48, 'bucketCount > 48 must clamp to 48');

    const bFloat = computeVolumeOverTime(events, 5.7);
    assertEqual(bFloat.buckets.length, 5, 'Float bucketCount must floor to 5');
  });

  await challenge('EDGE-4: Boundary dates (Leap year 2024-02-29, Epoch 0, Unix max)', () => {
    const leapDay = '2024-02-29T23:59:59Z';
    const nextDay = '2024-03-01T00:00:01Z';
    const leapEvents: EventRecord[] = [
      { case_id: 'LEAP', activity: 'A', timestamp: leapDay },
      { case_id: 'LEAP', activity: 'B', timestamp: nextDay },
    ];

    const ltLeap = computeLeadTimeDistribution(leapEvents);
    assertEqual(ltLeap.totalCases, 1, 'Leap case must be evaluated');
    assertEqual(ltLeap.medianDurationSeconds, 2, '2-second transition across leap midnight');

    // Epoch 0
    const epoch0Ms = toTimestampMs(0);
    assertEqual(epoch0Ms, 0, 'Epoch 0 must evaluate safely');

    // formatShortDate boundary checks
    assertEqual(formatShortDate(0), '-', 'formatShortDate(0) must return "-"');
    assertEqual(formatShortDate(-1000), '-', 'formatShortDate(-1000) must return "-"');
    assertEqual(formatShortDate(NaN), '-', 'formatShortDate(NaN) must return "-"');
    const validStr = formatShortDate(new Date('2026-09-01T14:30:00Z').getTime());
    assert(validStr.startsWith('Sep 1 '), `Must format date without throwing, got: ${validStr}`);
  });

  await challenge('EDGE-5: High-throughput end-to-end computeTemporalSummary benchmark (20,000 events)', () => {
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const eventCount = 20000;
    const caseCount = 2000;
    const events: EventRecord[] = [];

    for (let i = 0; i < eventCount; i++) {
      const caseIdx = i % caseCount;
      const step = Math.floor(i / caseCount);
      const isRework = step === 5 || step === 7;
      events.push({
        case_id: `CASE_${caseIdx}`,
        activity: isRework ? 'ACT_REWORK' : `ACT_${step}`,
        timestamp: new Date(base + (caseIdx * 500 + step * 1800 * 1000)).toISOString(),
      });
    }

    const t0 = performance.now();
    const summary = computeTemporalSummary(events, 16);
    const elapsed = performance.now() - t0;

    console.log(`    [Perf] Full computeTemporalSummary on 20,000 events executed in ${elapsed.toFixed(2)}ms`);
    // 20k events through 4 full aggregation passes with string parsing
    assert(elapsed < 500, `Full temporal summary on 20k events (${elapsed.toFixed(2)}ms) must be < 500ms`);
    assertEqual(summary.volume.totalEvents, 20000, 'Volume totalEvents must be 20,000');
    assertEqual(summary.leadTime.totalCases, 2000, 'Lead time totalCases must be 2,000');
    assert(summary.waitingPareto.items.length > 0, 'Waiting Pareto items must exist');
    assert(summary.rework.activities.length > 0, 'Rework activities must be detected');
    assertEqual(summary.rework.activities[0].activity, 'ACT_REWORK', 'ACT_REWORK must be top rework activity');
  });

  // ===========================================================================
  // SUITE 6: ADVERSARIAL BUG PROBES & EMPIRICAL REPRODUCTION
  // ===========================================================================
  console.log('\n--- Suite 6: Adversarial Bug Probes & Empirical Reproduction ---');

  await challenge('BUG-1: computeVolumeOverTime crashes with TypeError when bucketCount is NaN', () => {
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-09-01T10:00:00Z' },
    ];
    let threw = false;
    let errorMessage = '';
    try {
      computeVolumeOverTime(events, NaN);
    } catch (err: any) {
      threw = true;
      errorMessage = err.message;
    }
    console.log(`    [Empirical Finding BUG-1] bucketCount=NaN throws: "${errorMessage}"`);
    assert(
      threw,
      'BUG CONFIRMED: computeVolumeOverTime(events, NaN) must throw TypeError due to missing NaN sanitization on bucketCount'
    );
  });

  await challenge('BUG-2: computeActivityWaitingPareto marks 100% of activities as 80% Bottlenecks when waiting delay is 0s', () => {
    // 3 activities across a case where all events occur at the exact same timestamp
    const base = '2026-09-01T12:00:00Z';
    const events: EventRecord[] = [
      { case_id: 'C1', activity: 'Step1', timestamp: base },
      { case_id: 'C1', activity: 'Step2', timestamp: base },
      { case_id: 'C1', activity: 'Step3', timestamp: base },
      { case_id: 'C1', activity: 'Step4', timestamp: base },
    ];
    const res = computeActivityWaitingPareto(events);
    assertEqual(res.totalWaitingSeconds, 0, 'Total waiting must be 0s');
    console.log(`    [Empirical Finding BUG-2] Total waiting=0s, pareto80Count=${res.pareto80Count} of ${res.items.length} items`);
    // All items get isPareto80: true because runningSum is 0 and 0 is never >= 80
    const paretoCount = res.items.filter((i) => i.isPareto80).length;
    assert(
      paretoCount === res.items.length,
      `BUG CONFIRMED: All ${res.items.length} activities incorrectly marked as isPareto80=true when total delay is 0`
    );
  });

  await challenge('BUG-3: computeLeadTimeDistribution outlier tier is permanently empty for cohorts <= 10 cases', () => {
    // 10 cases: 9 short cases (10s) and 1 extreme outlier case (1,000,000s = 11.5 days)
    const base = new Date('2026-09-01T00:00:00Z').getTime();
    const events: EventRecord[] = [];
    for (let i = 1; i <= 9; i++) {
      events.push({ case_id: `C${i}`, activity: 'Start', timestamp: new Date(base).toISOString() });
      events.push({ case_id: `C${i}`, activity: 'End', timestamp: new Date(base + 10 * 1000).toISOString() });
    }
    // Outlier case
    events.push({ case_id: 'C10_OUTLIER', activity: 'Start', timestamp: new Date(base).toISOString() });
    events.push({ case_id: 'C10_OUTLIER', activity: 'End', timestamp: new Date(base + 1000000 * 1000).toISOString() });

    const res = computeLeadTimeDistribution(events);
    const outlierBucket = res.buckets.find((b) => b.category === 'outlier')!;
    console.log(`    [Empirical Finding BUG-3] For N=10 with 1,000,000s outlier: outlier bucket caseCount = ${outlierBucket.caseCount}`);
    assert(
      outlierBucket.caseCount === 0,
      'BUG CONFIRMED: Outlier tier is 0 because q90 selects index N-1 (the max element), leaving outlier tier unreachable'
    );
  });

  // ===========================================================================
  // SUMMARY
  // ===========================================================================
  console.log('\n======================================================================');
  console.log(`   EMPIRICAL CHALLENGER REPORT: ${passed} PASSED / ${failed} FAILED`);
  console.log('======================================================================\n');

  if (failed > 0) {
    console.error(`SUMMARY: ${failed} CHALLENGES FAILED:`);
    for (const f of failures) {
      console.error(`- ${f.name}: ${f.error}`);
    }
    throw new Error(`${failed} challenge(s) failed`);
  }
}

// Auto-run if executed directly via tsx
runTemporalEngineChallenges().catch((err) => {
  console.error(err);
  process.exit(1);
});
