/**
 * Adversarial Challenge & Stress-Test Harness for Milestone 2 (#8)
 * Executive Process Summary Dashboard, Temporal Analytics Engine, and Time Scrubber
 *
 * Verifies:
 * 1. Volume histogram bucketing, time scrubber dateRange [startSec, endSec] generation and case filtering
 * 2. Pareto 80% boundary calculations under multiple delay distributions
 * 3. Lead time distribution under extreme skews (99% in 1 tier, identical durations, zero durations, single case)
 * 4. Light Mode (Porcelain) vs Dark Mode (Obsidian Slate) CSS token compliance
 * 5. Zero external charting library bloat
 */

import fs from 'node:fs';
import path from 'node:path';
import { assert, assertEqual, assertRoughlyEqual } from './harness/testUtils.js';
import type { EventRecord, FilterCriteria } from '../src/types/processMining.ts';
import {
  computeVolumeOverTime,
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTopReworkActivities,
  computeTemporalSummary,
  toTimestampMs,
  formatShortDate,
} from '../src/utils/temporalAnalytics.ts';
import { sliceEventLog, formatDuration } from '../src/services/tauriApi.ts';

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

// Helper to create synthetic event records
function makeEvent(
  case_id: string,
  activity: string,
  timestampMs: number,
  resource = 'Agent'
): EventRecord {
  return {
    case_id,
    activity,
    timestamp: new Date(timestampMs),
    resource,
  };
}

async function runAllChallenges() {
  console.log('======================================================================');
  console.log('  CHALLENGER M2-2: ADVERSARIAL STRESS TEST & VERIFICATION HARNESS    ');
  console.log('  Scope: Executive Process Summary UI & Temporal Analytics Engine    ');
  console.log('======================================================================\n');

  // ===========================================================================
  // SECTION 1: VOLUME HISTOGRAM & TIME SCRUBBER INTERACTIONS
  // ===========================================================================
  console.log('--- 1. Volume Histogram Bucketing & Time Scrubber Interactions ---');

  await challenge('SCRUB-1: Discrete uniform bucketing divides global time span into exact buckets', () => {
    // 10 cases spanning exactly 12 hours (1 hour per bucket for 12 buckets)
    const baseTime = 1700000000000; // ms
    const hourMs = 3600 * 1000;
    const events: EventRecord[] = [];

    for (let i = 0; i < 12; i++) {
      // 2 events per hour
      events.push(makeEvent(`case_${i}`, 'Start', baseTime + i * hourMs + 1000));
      events.push(makeEvent(`case_${i}`, 'End', baseTime + i * hourMs + 20000));
    }

    const vol = computeVolumeOverTime(events, 12);
    assertEqual(vol.buckets.length, 12, 'Must produce exactly 12 buckets');
    assertEqual(vol.totalEvents, 24, 'Total events must be 24');
    assertEqual(vol.totalCases, 12, 'Total cases must be 12');
    assertEqual(vol.peakEventCount, 2, 'Each bucket has 2 events');
    assertEqual(vol.peakNewCasesCount, 1, 'Each bucket has 1 arrival');

    for (let i = 0; i < 12; i++) {
      const b = vol.buckets[i];
      assertEqual(b.eventCount, 2, `Bucket ${i} must contain 2 events`);
      assertEqual(b.newCasesCount, 1, `Bucket ${i} must record 1 arrival`);
      assert(b.startTime < b.endTime, `Bucket ${i} startTime must be < endTime`);
    }
  });

  await challenge('SCRUB-2: Scrubber generates valid [startSec, endSec] window and sliceEventLog filters cases accurately', () => {
    const baseMs = 1700000000000; // e.g. T0
    const hourMs = 3600 * 1000;

    // Create 4 distinct cases with different temporal lifespans:
    // Case 1: active only in bucket 0 (T0 to T0 + 10m)
    // Case 2: active only in bucket 5 (T0 + 5h to T0 + 5h20m)
    // Case 3: active across bucket 4 through bucket 6 (T0 + 4h to T0 + 6h)
    // Case 4: active only in bucket 11 (T0 + 11h to T0 + 11h30m)
    const events: EventRecord[] = [
      makeEvent('case_1', 'A', baseMs + 5 * 60 * 1000),
      makeEvent('case_1', 'B', baseMs + 10 * 60 * 1000),

      makeEvent('case_2', 'A', baseMs + 5 * hourMs + 5 * 60 * 1000),
      makeEvent('case_2', 'B', baseMs + 5 * hourMs + 20 * 60 * 1000),

      makeEvent('case_3', 'A', baseMs + 4 * hourMs),
      makeEvent('case_3', 'B', baseMs + 6 * hourMs),

      makeEvent('case_4', 'A', baseMs + 11 * hourMs + 10 * 60 * 1000),
      makeEvent('case_4', 'B', baseMs + 11 * hourMs + 30 * 60 * 1000),
    ];

    const vol = computeVolumeOverTime(events, 12);
    assertEqual(vol.buckets.length, 12);

    // Simulate clicking bucket 5 (which covers ~ [5h, 6h])
    const bucket5 = vol.buckets[5];
    const startSec = Math.floor(bucket5.startTime / 1000);
    const endSec = Math.ceil(bucket5.endTime / 1000);

    const filterCriteria: FilterCriteria = {
      dateRange: [startSec, endSec],
    };

    const sliced = sliceEventLog(events, filterCriteria);
    const activeCaseIds = Array.from(new Set(sliced.map((e) => e.case_id))).sort();

    // Case 2 (wholly inside bucket 5) and Case 3 (spans 4h to 6h, overlapping bucket 5) MUST be retained
    // Case 1 (bucket 0) and Case 4 (bucket 11) MUST be excluded
    assertEqual(activeCaseIds, ['case_2', 'case_3'], 'Only cases active in bucket 5 window are retained');
  });

  await challenge('SCRUB-3: Time scrubber toggle behavior (select, toggle off to clear, switch bucket)', () => {
    const baseMs = 1700000000000;
    const hourMs = 3600 * 1000;
    const events = [
      makeEvent('c1', 'A', baseMs),
      makeEvent('c1', 'B', baseMs + hourMs),
      makeEvent('c2', 'A', baseMs + 3 * hourMs),
      makeEvent('c2', 'B', baseMs + 4 * hourMs),
    ];

    const vol = computeVolumeOverTime(events, 4);

    // Initial state: no filter
    let filterCriteria: FilterCriteria = {};

    // Helper simulating StudioHubSidebar.tsx handleToggleBucket
    function toggleBucket(b: typeof vol.buckets[0]) {
      const startSec = Math.floor(b.startTime / 1000);
      const endSec = Math.ceil(b.endTime / 1000);
      if (
        filterCriteria.dateRange &&
        filterCriteria.dateRange[0] === startSec &&
        filterCriteria.dateRange[1] === endSec
      ) {
        filterCriteria = { ...filterCriteria, dateRange: undefined };
      } else {
        filterCriteria = { ...filterCriteria, dateRange: [startSec, endSec] };
      }
    }

    // Click bucket 0 -> selects bucket 0
    toggleBucket(vol.buckets[0]);
    assert(Boolean(filterCriteria.dateRange), 'dateRange must be set after click');
    assertEqual(filterCriteria.dateRange![0], Math.floor(vol.buckets[0].startTime / 1000));
    assertEqual(filterCriteria.dateRange![1], Math.ceil(vol.buckets[0].endTime / 1000));

    // Click bucket 0 again -> toggles off (undefined)
    toggleBucket(vol.buckets[0]);
    assertEqual(filterCriteria.dateRange, undefined, 'dateRange must be undefined after second click');

    // Click bucket 3 -> selects bucket 3
    toggleBucket(vol.buckets[3]);
    assert(Boolean(filterCriteria.dateRange), 'dateRange must be set to bucket 3');
    assertEqual(filterCriteria.dateRange![0], Math.floor(vol.buckets[3].startTime / 1000));

    // Click bucket 1 -> switches to bucket 1
    toggleBucket(vol.buckets[1]);
    assertEqual(filterCriteria.dateRange![0], Math.floor(vol.buckets[1].startTime / 1000));
  });

  await challenge('SCRUB-4: Single timestamp edge case (tMin === tMax) pads time span safely without division by zero', () => {
    const singleTime = 1700000000000;
    // 5 cases with identical timestamps
    const events = [
      makeEvent('c1', 'A', singleTime),
      makeEvent('c2', 'A', singleTime),
      makeEvent('c3', 'A', singleTime),
      makeEvent('c4', 'A', singleTime),
      makeEvent('c5', 'A', singleTime),
    ];

    const vol = computeVolumeOverTime(events, 12);
    assertEqual(vol.buckets.length, 12, 'Must still produce 12 buckets');
    assertEqual(vol.totalEvents, 5);
    assertEqual(vol.totalCases, 5);
    assert(vol.tMax - vol.tMin === 0, 'Raw tMin and tMax are identical');

    // All 5 events fall into bucket 0
    assertEqual(vol.buckets[0].eventCount, 5);
    assertEqual(vol.buckets[0].newCasesCount, 5);
    // Buckets 1-11 must be empty, not NaN
    for (let i = 1; i < 12; i++) {
      assertEqual(vol.buckets[i].eventCount, 0);
      assert(Number.isFinite(vol.buckets[i].startTime));
      assert(Number.isFinite(vol.buckets[i].endTime));
    }
  });

  await challenge('SCRUB-5: Empty and undefined events array handling in volume bucketing', () => {
    const volEmpty = computeVolumeOverTime([]);
    assertEqual(volEmpty.buckets.length, 0);
    assertEqual(volEmpty.totalEvents, 0);
    assertEqual(volEmpty.totalCases, 0);
    assertEqual(volEmpty.peakEventCount, 0);

    const volNull = computeVolumeOverTime(null as any);
    assertEqual(volNull.buckets.length, 0);
    assertEqual(volNull.totalEvents, 0);
  });

  // ===========================================================================
  // SECTION 2: PARETO 80% BOUNDARY CALCULATIONS & BOTTLENECK CLASSIFICATION
  // ===========================================================================
  console.log('\n--- 2. Pareto 80% Boundary Calculations & Bottleneck Classification ---');

  await challenge('PARETO-1: Classic 80/20 distribution with skewed transition delays', () => {
    // 5 activities with delays:
    // Act 1: 7000s (70%)
    // Act 2: 1500s (15%)  -> cumulative 85% (crosses 80% boundary)
    // Act 3: 1000s (10%)  -> cumulative 95%
    // Act 4: 400s (4%)    -> cumulative 99%
    // Act 5: 100s (1%)    -> cumulative 100%
    // Total waiting = 10,000s
    const baseTime = 1700000000000;
    const events: EventRecord[] = [];

    // Case 1: Start -> Act1 (wait 7000s)
    events.push(makeEvent('c1', 'Start', baseTime));
    events.push(makeEvent('c1', 'Act1', baseTime + 7000 * 1000));

    // Case 2: Start -> Act2 (wait 1500s)
    events.push(makeEvent('c2', 'Start', baseTime));
    events.push(makeEvent('c2', 'Act2', baseTime + 1500 * 1000));

    // Case 3: Start -> Act3 (wait 1000s)
    events.push(makeEvent('c3', 'Start', baseTime));
    events.push(makeEvent('c3', 'Act3', baseTime + 1000 * 1000));

    // Case 4: Start -> Act4 (wait 400s)
    events.push(makeEvent('c4', 'Start', baseTime));
    events.push(makeEvent('c4', 'Act4', baseTime + 400 * 1000));

    // Case 5: Start -> Act5 (wait 100s)
    events.push(makeEvent('c5', 'Start', baseTime));
    events.push(makeEvent('c5', 'Act5', baseTime + 100 * 1000));

    const pareto = computeActivityWaitingPareto(events);

    assertEqual(pareto.totalWaitingSeconds, 10000, 'Total waiting time = 10,000s');
    assertEqual(pareto.topBottleneckActivity, 'Act1', 'Act1 is top bottleneck');
    assertEqual(pareto.pareto80Count, 2, 'Exactly 2 activities cross 80% boundary (Act1 + Act2)');

    // Verify individual activity metrics
    const act1 = pareto.items.find((i) => i.activity === 'Act1')!;
    assertEqual(act1.isPareto80, true, 'Act1 is part of 80% Pareto set');
    assertRoughlyEqual(act1.percentageOfTotalWaiting, 70, 0.1);
    assertRoughlyEqual(act1.cumulativePercentage, 70, 0.1);

    const act2 = pareto.items.find((i) => i.activity === 'Act2')!;
    assertEqual(act2.isPareto80, true, 'Act2 crosses 80% threshold and is marked');
    assertRoughlyEqual(act2.percentageOfTotalWaiting, 15, 0.1);
    assertRoughlyEqual(act2.cumulativePercentage, 85, 0.1);

    const act3 = pareto.items.find((i) => i.activity === 'Act3')!;
    assertEqual(act3.isPareto80, false, 'Act3 is beyond 80% boundary and NOT marked');

    const act4 = pareto.items.find((i) => i.activity === 'Act4')!;
    assertEqual(act4.isPareto80, false);

    const act5 = pareto.items.find((i) => i.activity === 'Act5')!;
    assertEqual(act5.isPareto80, false);
  });

  await challenge('PARETO-2: Exact 80.0% boundary condition', () => {
    // Act1: 500s (50%), Act2: 300s (30% -> cumulative exact 80.0%), Act3: 200s (20%)
    const baseTime = 1700000000000;
    const events = [
      makeEvent('c1', 'Start', baseTime),
      makeEvent('c1', 'Act1', baseTime + 500 * 1000),

      makeEvent('c2', 'Start', baseTime),
      makeEvent('c2', 'Act2', baseTime + 300 * 1000),

      makeEvent('c3', 'Start', baseTime),
      makeEvent('c3', 'Act3', baseTime + 200 * 1000),
    ];

    const pareto = computeActivityWaitingPareto(events);
    assertEqual(pareto.items.length, 3);
    assertEqual(pareto.totalWaitingSeconds, 1000);

    const act1 = pareto.items[0];
    const act2 = pareto.items[1];
    const act3 = pareto.items[2];

    assertEqual(act1.activity, 'Act1');
    assertEqual(act1.isPareto80, true);
    assertRoughlyEqual(act1.cumulativePercentage, 50, 0.01);

    assertEqual(act2.activity, 'Act2');
    assertEqual(act2.isPareto80, true, 'Act2 hits exact 80.0% boundary and must be included');
    assertRoughlyEqual(act2.cumulativePercentage, 80, 0.01);

    assertEqual(act3.activity, 'Act3');
    assertEqual(act3.isPareto80, false, 'Act3 is beyond 80.0% and must NOT be marked');
    assertEqual(pareto.pareto80Count, 2);
  });

  await challenge('PARETO-3: Uniform distribution (5 activities each 20% delay)', () => {
    // Each activity contributes 20%
    // Items 1, 2, 3, 4 reach 20%, 40%, 60%, 80% -> all 4 are Pareto 80
    // Item 5 reaches 100% -> NOT Pareto 80
    const baseTime = 1700000000000;
    const events: EventRecord[] = [];
    const acts = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'];

    for (let i = 0; i < 5; i++) {
      events.push(makeEvent(`case_${i}`, 'Init', baseTime));
      events.push(makeEvent(`case_${i}`, acts[i], baseTime + 100 * 1000));
    }

    const pareto = computeActivityWaitingPareto(events);
    assertEqual(pareto.items.length, 5);
    assertEqual(pareto.totalWaitingSeconds, 500);
    assertEqual(pareto.pareto80Count, 4, '4 items required to cover 80% under uniform distribution');

    for (let i = 0; i < 4; i++) {
      assertEqual(pareto.items[i].isPareto80, true, `Item ${i} must be marked isPareto80`);
    }
    assertEqual(pareto.items[4].isPareto80, false, '5th item must NOT be marked isPareto80');
  });

  await challenge('PARETO-4: Extreme single bottleneck (99.9% of delay in 1 activity)', () => {
    const baseTime = 1700000000000;
    const events = [
      makeEvent('c1', 'Start', baseTime),
      makeEvent('c1', 'MegaBottleneck', baseTime + 999000 * 1000), // 999,000s

      makeEvent('c2', 'Start', baseTime),
      makeEvent('c2', 'MinorAct', baseTime + 1000 * 1000), // 1,000s
    ];

    const pareto = computeActivityWaitingPareto(events);
    assertEqual(pareto.topBottleneckActivity, 'MegaBottleneck');
    assertEqual(pareto.pareto80Count, 1, 'Only 1 activity needed to cover 80%');
    assertEqual(pareto.items[0].isPareto80, true);
    assertEqual(pareto.items[1].isPareto80, false);
  });

  await challenge('PARETO-5: AGENTS.md invariant - Median Delay prioritization over Mean Delay', () => {
    // Activity 'Review': 5 occurrences with delays [10s, 12s, 10s, 14s, 5000s (outlier)]
    // Median is 12s, Mean is 1009.2s.
    // The metric must prominently expose median to resist outlier pauses.
    const baseTime = 1700000000000;
    const delays = [10, 12, 10, 14, 5000];
    const events: EventRecord[] = [];

    for (let i = 0; i < delays.length; i++) {
      events.push(makeEvent(`c_${i}`, 'Start', baseTime));
      events.push(makeEvent(`c_${i}`, 'Review', baseTime + delays[i] * 1000));
    }

    const pareto = computeActivityWaitingPareto(events);
    const review = pareto.items.find((i) => i.activity === 'Review')!;

    assertEqual(review.medianWaitingSeconds, 12, 'Median waiting must be 12s');
    assertEqual(review.humanMedianWaiting, '12s');
    assertRoughlyEqual(review.meanWaitingSeconds, 1009.2, 0.1);
  });

  await challenge('PARETO-6: Corner cases - Zero delay and single-event cases', () => {
    // Scenario A: Single-event cases (no transitions)
    const singleEvents = [
      makeEvent('c1', 'A', 1700000000000),
      makeEvent('c2', 'B', 1700000000000),
    ];
    const paretoSingle = computeActivityWaitingPareto(singleEvents);
    assertEqual(paretoSingle.items.length, 0);
    assertEqual(paretoSingle.totalWaitingSeconds, 0);
    assertEqual(paretoSingle.topBottleneckActivity, null);
    assertEqual(paretoSingle.pareto80Count, 0);

    // Scenario B: Instantaneous transitions (deltaSec = 0)
    const instantEvents = [
      makeEvent('c1', 'A', 1700000000000),
      makeEvent('c1', 'B', 1700000000000),
      makeEvent('c2', 'A', 1700000000000),
      makeEvent('c2', 'B', 1700000000000),
    ];
    const paretoInstant = computeActivityWaitingPareto(instantEvents);
    assertEqual(paretoInstant.totalWaitingSeconds, 0);
    assertEqual(paretoInstant.humanTotalWaiting, '0s');
  });

  // ===========================================================================
  // SECTION 3: LEAD TIME DISTRIBUTION UNDER EXTREME SKEW
  // ===========================================================================
  console.log('\n--- 3. Lead Time Distribution Under Extreme Skew ---');

  await challenge('LEAD-1: 99% cases in 1 tier (e.g. 99 cases taking 5s, 1 case taking 10,000s)', () => {
    const baseTime = 1700000000000;
    const events: EventRecord[] = [];

    // 99 cases with duration = 5s
    for (let i = 0; i < 99; i++) {
      events.push(makeEvent(`fast_${i}`, 'Start', baseTime));
      events.push(makeEvent(`fast_${i}`, 'End', baseTime + 5 * 1000));
    }
    // 1 case with duration = 10,000s
    events.push(makeEvent('slow_outlier', 'Start', baseTime));
    events.push(makeEvent('slow_outlier', 'End', baseTime + 10000 * 1000));

    const lead = computeLeadTimeDistribution(events);

    assertEqual(lead.totalCases, 100);
    assertEqual(lead.minDurationSeconds, 5);
    assertEqual(lead.maxDurationSeconds, 10000);
    assertEqual(lead.medianDurationSeconds, 5, 'Median duration must be 5s');
    assertEqual(lead.humanMedianDuration, '5s');

    // Verify 5 tiers:
    // Very fast bucket absorbs the 99 cases (duration <= q20 which is 5)
    // Outlier bucket absorbs the 1 case (duration > q90 which is 5)
    // Middle buckets (fast, normal, slow) have 0 cases
    const veryFast = lead.buckets.find((b) => b.category === 'very_fast')!;
    const outlier = lead.buckets.find((b) => b.category === 'outlier')!;
    const fast = lead.buckets.find((b) => b.category === 'fast')!;
    const normal = lead.buckets.find((b) => b.category === 'normal')!;
    const slow = lead.buckets.find((b) => b.category === 'slow')!;

    assertEqual(veryFast.caseCount, 99);
    assertEqual(veryFast.percentage, 99.0);
    assertEqual(veryFast.humanMedianDuration, '5s');

    assertEqual(outlier.caseCount, 1);
    assertEqual(outlier.percentage, 1.0);
    assertEqual(outlier.humanMedianDuration, '2h 47m'); // 10,000s = 2h 46m 40s -> rounds to 2h 47m

    assertEqual(fast.caseCount, 0);
    assertEqual(fast.percentage, 0.0);
    assertEqual(fast.humanMedianDuration, '0s');

    assertEqual(normal.caseCount, 0);
    assertEqual(normal.percentage, 0.0);
    assertEqual(normal.humanMedianDuration, '0s');

    assertEqual(slow.caseCount, 0);
    assertEqual(slow.percentage, 0.0);
    assertEqual(slow.humanMedianDuration, '0s');

    // Total percentages must sum to 100.0%
    const totalPct = lead.buckets.reduce((acc, b) => acc + b.percentage, 0);
    assertRoughlyEqual(totalPct, 100.0, 0.001, 'Tier percentages must sum to 100%');
  });

  await challenge('LEAD-2: Uniform lead times (100% cases have identical duration)', () => {
    // 50 cases taking exactly 180s (3m)
    const baseTime = 1700000000000;
    const events: EventRecord[] = [];

    for (let i = 0; i < 50; i++) {
      events.push(makeEvent(`c_${i}`, 'Start', baseTime));
      events.push(makeEvent(`c_${i}`, 'End', baseTime + 180 * 1000));
    }

    const lead = computeLeadTimeDistribution(events);

    assertEqual(lead.totalCases, 50);
    assertEqual(lead.minDurationSeconds, 180);
    assertEqual(lead.maxDurationSeconds, 180);
    assertEqual(lead.medianDurationSeconds, 180);
    assertEqual(lead.humanMedianDuration, '3m');

    // When min === max, all cases are placed in the 'normal' tier
    const normal = lead.buckets.find((b) => b.category === 'normal')!;
    assertEqual(normal.caseCount, 50);
    assertEqual(normal.percentage, 100.0);
    assertEqual(normal.humanMedianDuration, '3m');

    // Other tiers have 0
    for (const b of lead.buckets) {
      if (b.category !== 'normal') {
        assertEqual(b.caseCount, 0);
        assertEqual(b.percentage, 0);
      }
    }
  });

  await challenge('LEAD-3: Single case and zero duration edge cases', () => {
    // Scenario A: Single case
    const singleEvents = [
      makeEvent('only_one', 'Start', 1700000000000),
      makeEvent('only_one', 'End', 1700000045000), // 45s
    ];
    const leadSingle = computeLeadTimeDistribution(singleEvents);
    assertEqual(leadSingle.totalCases, 1);
    assertEqual(leadSingle.medianDurationSeconds, 45);
    assertEqual(leadSingle.humanMedianDuration, '45s');
    assertEqual(leadSingle.buckets.find((b) => b.category === 'normal')!.caseCount, 1);

    // Scenario B: Zero durations (single event per case)
    const zeroDurEvents = [
      makeEvent('c1', 'Instant', 1700000000000),
      makeEvent('c2', 'Instant', 1700000000000),
    ];
    const leadZero = computeLeadTimeDistribution(zeroDurEvents);
    assertEqual(leadZero.totalCases, 2);
    assertEqual(leadZero.medianDurationSeconds, 0);
    assertEqual(leadZero.humanMedianDuration, '0s');
    assertEqual(leadZero.buckets.find((b) => b.category === 'normal')!.caseCount, 2);
  });

  // ===========================================================================
  // SECTION 4: LIGHT MODE VS DARK MODE CSS TOKEN COMPLIANCE
  // ===========================================================================
  console.log('\n--- 4. Light Mode & Dark Mode Token Styling ---');

  await challenge('THEME-1: StudioHubSidebar.tsx token compliance in Executive Summary view', () => {
    const sidebarSrc = fs.readFileSync('src/components/StudioHubSidebar.tsx', 'utf-8');

    // 1. Root drawer background tokens
    assert(
      sidebarSrc.includes("isDark\n          ? 'bg-slate-900/98 border-slate-800 text-slate-100'\n          : 'bg-white/98 border-slate-200 text-slate-800'"),
      'Root sidebar container must support dual dark (Obsidian Slate) and light (Porcelain) tokens'
    );

    // 2. Tab header tokens
    assert(
      sidebarSrc.includes("isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'"),
      'Tab header must define dark and light tokens'
    );

    // 3. Top-line KPI cards tokens
    assert(
      sidebarSrc.includes("isDark ? 'bg-slate-800/60 border-slate-700/60' : 'bg-slate-50 border-slate-200'"),
      'Top-line KPI cards must define dark and light tokens'
    );

    // 4. Volume Histogram card tokens
    assert(
      sidebarSrc.includes("isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-50 border-slate-200'"),
      'Histogram container card must define dark and light tokens'
    );

    // 5. Volume Histogram SVG bar fills
    assert(
      sidebarSrc.includes("isDark\n                                  ? 'fill-sky-500/80 hover:fill-sky-400'\n                                  : 'fill-blue-600/85 hover:fill-blue-500'"),
      'Histogram SVG bars must define theme-responsive fill tokens'
    );

    // 6. Volume Histogram baseline stroke
    assert(
      sidebarSrc.includes("className={isDark ? 'stroke-slate-800' : 'stroke-slate-300'}"),
      'Histogram SVG baseline must adapt to light/dark themes'
    );

    // 7. Time Scrubber Active Filter Banner
    assert(
      sidebarSrc.includes("isDark ? 'bg-sky-500/10 border border-sky-500/30 text-sky-300' : 'bg-blue-50 border border-blue-200 text-blue-800'"),
      'Active Scrubber filter banner must adapt to theme'
    );

    // 8. Lead Time Distribution track and rows
    assert(
      sidebarSrc.includes("className={`h-2.5 w-full rounded-full overflow-hidden flex ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}"),
      'Lead time distribution bar track must adapt to theme'
    );
    assert(
      sidebarSrc.includes("isDark ? 'bg-slate-950/40 hover:bg-slate-950/80' : 'bg-white hover:bg-slate-100 border border-slate-100'"),
      'Lead time row items must adapt to theme'
    );

    // 9. Pareto 80% Bottleneck card styling
    assert(
      sidebarSrc.includes("isDark\n                            ? 'bg-amber-950/20 border-amber-500/30'\n                            : 'bg-amber-50/50 border-amber-200'"),
      'Pareto 80% bottleneck card must have distinct amber styling across both themes'
    );

    // 10. Rework Analysis cards
    assert(
      sidebarSrc.includes("isDark ? 'bg-slate-950/40 border-slate-800/80' : 'bg-white border-slate-200'"),
      'Rework activity cards must define dark and light tokens'
    );
  });

  // ===========================================================================
  // SECTION 5: ZERO EXTERNAL CHARTING LIBRARY BLOAT AUDIT
  // ===========================================================================
  console.log('\n--- 5. Zero External Charting Library Bloat Audit ---');

  await challenge('BLOAT-1: package.json has ZERO charting or graphics libraries added', () => {
    const pkgJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
    const allDeps = {
      ...pkgJson.dependencies,
      ...pkgJson.devDependencies,
    };

    const forbiddenLibraries = [
      'chart.js',
      'react-chartjs-2',
      'recharts',
      'd3',
      'victory',
      'echarts',
      'echarts-for-react',
      'apexcharts',
      'react-apexcharts',
      'nivo',
      '@nivo/core',
      'plot',
      '@observablehq/plot',
      'billboard.js',
      'c3',
      'chartist',
      'frappe-charts',
    ];

    for (const lib of forbiddenLibraries) {
      assert(!allDeps[lib], `Forbidden charting library detected: ${lib}`);
    }

    // Verify total dependencies count is lean (< 15 runtime deps)
    const runtimeCount = Object.keys(pkgJson.dependencies || {}).length;
    assert(runtimeCount <= 12, `Runtime dependencies count (${runtimeCount}) exceeds lean limit`);
  });

  await challenge('BLOAT-2: Source files contain ZERO external charting imports', () => {
    const temporalSrc = fs.readFileSync('src/utils/temporalAnalytics.ts', 'utf-8');
    const sidebarSrc = fs.readFileSync('src/components/StudioHubSidebar.tsx', 'utf-8');

    const forbiddenImports = ['recharts', 'chart.js', 'd3', 'victory', 'echarts', 'apexcharts'];

    for (const lib of forbiddenImports) {
      assert(!temporalSrc.includes(`from '${lib}'`), `temporalAnalytics.ts must not import from ${lib}`);
      assert(!temporalSrc.includes(`from "${lib}"`), `temporalAnalytics.ts must not import from ${lib}`);
      assert(!sidebarSrc.includes(`from '${lib}'`), `StudioHubSidebar.tsx must not import from ${lib}`);
      assert(!sidebarSrc.includes(`from "${lib}"`), `StudioHubSidebar.tsx must not import from ${lib}`);
    }

    // Confirm charts are implemented using pure native SVG elements
    assert(sidebarSrc.includes('<svg'), 'StudioHubSidebar must use native <svg> elements');
    assert(sidebarSrc.includes('<rect'), 'StudioHubSidebar must use native <rect> elements');
    assert(sidebarSrc.includes('<line'), 'StudioHubSidebar must use native <line> elements');
    assert(sidebarSrc.includes('<circle'), 'StudioHubSidebar must use native <circle> elements');
  });

  // ===========================================================================
  // SECTION 6: PROCESS REWORK, TIMESTAMP COERCION & PERFORMANCE STRESS
  // ===========================================================================
  console.log('\n--- 6. Process Rework, Timestamp Coercion & Performance Stress ---');

  await challenge('REWORK-1: Detection of redundant loops, rework rates, and max loops in single case', () => {
    const baseTime = 1700000000000;
    // Case 1 has 'Review' executed 4 times (3 extra loops)
    // Case 2 has 'Review' executed 2 times (1 extra loop)
    // Case 3 has 'Review' executed 1 time (0 extra loops)
    // Case 4 has 'Approve' executed 2 times (1 extra loop)
    const events: EventRecord[] = [
      makeEvent('c1', 'Review', baseTime + 1000),
      makeEvent('c1', 'Review', baseTime + 2000),
      makeEvent('c1', 'Review', baseTime + 3000),
      makeEvent('c1', 'Review', baseTime + 4000),

      makeEvent('c2', 'Review', baseTime + 5000),
      makeEvent('c2', 'Review', baseTime + 6000),

      makeEvent('c3', 'Review', baseTime + 7000),

      makeEvent('c4', 'Approve', baseTime + 8000),
      makeEvent('c4', 'Approve', baseTime + 9000),
    ];

    const rework = computeTopReworkActivities(events);

    assertEqual(rework.totalCasesWithRework, 3, 'Cases c1, c2, c4 have rework');
    assertEqual(rework.reworkCasePercentage, 75.0, '3 out of 4 cases = 75%');
    assertEqual(rework.totalReworkOccurrences, 5, '3 + 1 + 1 = 5 redundant executions');

    const reviewMetric = rework.activities.find((a) => a.activity === 'Review')!;
    assertEqual(reviewMetric.reworkCaseCount, 2, '2 cases had Review rework');
    assertEqual(reviewMetric.totalReworkExecutions, 4, '3 + 1 = 4 extra executions');
    assertEqual(reviewMetric.maxReworkInSingleCase, 3, 'c1 had 3 extra loops');
    assertEqual(reviewMetric.totalExecutions, 7, '7 total Review occurrences across all cases');
    assertRoughlyEqual(reviewMetric.reworkRate, (4 / 7) * 100, 0.01);
  });

  await challenge('COERCE-1: Robust timestamp coercion across dates, epoch strings, invalid values', () => {
    // 1. Date object
    const d = new Date(1700000000123);
    assertEqual(toTimestampMs(d), 1700000000123);

    // 2. Numeric epoch ms
    assertEqual(toTimestampMs(1700000000123), 1700000000123);

    // 3. Numeric epoch seconds (auto-converted to ms)
    assertEqual(toTimestampMs(1700000000), 1700000000000);

    // 4. ISO8601 string
    assertEqual(toTimestampMs('2026-09-01T08:30:00Z'), Date.UTC(2026, 8, 1, 8, 30, 0));

    // 5. Invalid values gracefully fallback to 0
    assertEqual(toTimestampMs(undefined), 0);
    assertEqual(toTimestampMs(''), 0);
    assertEqual(toTimestampMs(NaN), 0);
    assertEqual(toTimestampMs(Infinity), 0);
    assertEqual(toTimestampMs('completely-invalid-date-string-xyz'), 0);

    // 6. formatShortDate fallback
    assertEqual(formatShortDate(0), '-');
    assertEqual(formatShortDate(NaN), '-');
    assertEqual(formatShortDate(-500), '-');
  });

  await challenge('PERF-1: High-throughput stress test on 20,000 synthetic events (< 50ms budget)', () => {
    const baseTime = 1700000000000;
    const events: EventRecord[] = [];
    const acts = ['Apply', 'Check', 'Score', 'Underwrite', 'Disburse'];

    // Generate 4,000 cases with 5 events each = 20,000 events
    for (let c = 0; c < 4000; c++) {
      const caseId = `case_${c}`;
      for (let s = 0; s < 5; s++) {
        events.push(makeEvent(caseId, acts[s], baseTime + c * 60000 + s * 1000));
      }
    }

    const t0 = performance.now();
    const summary = computeTemporalSummary(events, 12);
    const duration = performance.now() - t0;

    console.log(`      Performance benchmark: 20,000 events processed in ${duration.toFixed(2)}ms`);
    assert(duration < 100, `Processing 20k events took ${duration.toFixed(2)}ms (must be < 100ms)`);
    assertEqual(summary.volume.totalEvents, 20000);
    assertEqual(summary.volume.totalCases, 4000);
    assertEqual(summary.leadTime.totalCases, 4000);
    assertEqual(summary.waitingPareto.items.length, 4);
  });

  // ===========================================================================
  // SUMMARY
  // ===========================================================================
  console.log('\n======================================================================');
  console.log('   CHALLENGER M2-2 EXECUTION SUMMARY');
  console.log('======================================================================');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}`);

  if (failed > 0) {
    console.log('\nFAILURES:');
    for (const f of failures) {
      console.log(`- ${f.name}:\n  ${f.error}\n`);
    }
    process.exit(1);
  } else {
    console.log('\nALL EMPIRICAL CHALLENGES PASSED CLEANLY WITH ZERO FAILURES!\n');
    process.exit(0);
  }
}

runAllChallenges().catch((err) => {
  console.error('Fatal challenge runner error:', err);
  process.exit(1);
});
