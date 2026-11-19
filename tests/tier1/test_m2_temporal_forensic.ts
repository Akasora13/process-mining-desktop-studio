import {
  computeVolumeOverTime,
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTopReworkActivities,
  computeTemporalSummary,
  toTimestampMs,
  formatShortDate,
} from '../../src/utils/temporalAnalytics';
import type { EventRecord } from '../../src/types/processMining';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

console.log('=== FORENSIC INTEGRITY AUDIT: TEMPORAL ANALYTICS ENGINE ===');

// Test 1: Timestamp coercion robustness
console.log('Test 1: Timestamp coercion robustness');
assert(toTimestampMs(1700000000) === 1700000000000, 'Epoch seconds coerced to ms');
assert(toTimestampMs(1700000000123) === 1700000000123, 'Epoch ms preserved');
assert(toTimestampMs(new Date('2026-01-01T00:00:00Z')) === 1767225600000, 'Date object parsed');
assert(toTimestampMs('2026-01-01T00:00:00Z') === 1767225600000, 'ISO string parsed');
assert(toTimestampMs(undefined) === 0, 'Undefined returns 0');
assert(toTimestampMs(NaN) === 0, 'NaN returns 0');
assert(toTimestampMs('invalid-date') === 0, 'Invalid string returns 0');

// Test 2: computeVolumeOverTime mathematical invariants
console.log('Test 2: computeVolumeOverTime mathematical invariants');
const sampleEvents: EventRecord[] = [
  { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T10:00:00Z' },
  { case_id: 'C1', activity: 'B', timestamp: '2026-01-01T11:00:00Z' },
  { case_id: 'C2', activity: 'A', timestamp: '2026-01-01T10:30:00Z' },
  { case_id: 'C2', activity: 'C', timestamp: '2026-01-01T12:00:00Z' },
  { case_id: 'C3', activity: 'A', timestamp: '2026-01-01T11:15:00Z' },
  { case_id: 'C3', activity: 'B', timestamp: '2026-01-01T11:45:00Z' },
];

const vol = computeVolumeOverTime(sampleEvents, 4);
assert(vol.totalEvents === 6, 'Total events matches');
assert(vol.totalCases === 3, 'Total cases matches');
assert(vol.buckets.length === 4, 'Requested bucket count matches safeBucketCount');
const sumEventsInBuckets = vol.buckets.reduce((acc, b) => acc + b.eventCount, 0);
assert(sumEventsInBuckets === 6, `Bucket event sum (${sumEventsInBuckets}) strictly equals totalEvents (6)`);
const sumArrivals = vol.buckets.reduce((acc, b) => acc + b.newCasesCount, 0);
assert(sumArrivals === 3, `Bucket arrival sum (${sumArrivals}) strictly equals totalCases (3)`);
assert(vol.peakEventCount >= 1, 'Peak event count computed');

// Test 2b: Edge case - empty events
const volEmpty = computeVolumeOverTime([]);
assert(volEmpty.buckets.length === 0, 'Empty events yields 0 buckets');
assert(volEmpty.totalEvents === 0, 'Empty events yields 0 totalEvents');

// Test 2c: Edge case - identical timestamps
const volIdentical = computeVolumeOverTime([
  { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T10:00:00Z' },
  { case_id: 'C2', activity: 'A', timestamp: '2026-01-01T10:00:00Z' },
], 12);
assert(volIdentical.buckets.length === 12, 'Span 0 is padded to prevent divide by zero');
assert(volIdentical.totalEvents === 2, 'Total events preserved');

// Test 3: computeLeadTimeDistribution mathematical invariants & Median priority
console.log('Test 3: computeLeadTimeDistribution mathematical invariants & Median priority');
const leadEvents: EventRecord[] = [
  // C1: 10s duration
  { case_id: 'C1', activity: 'A', timestamp: 1000 },
  { case_id: 'C1', activity: 'B', timestamp: 1010 },
  // C2: 20s duration
  { case_id: 'C2', activity: 'A', timestamp: 1000 },
  { case_id: 'C2', activity: 'B', timestamp: 1020 },
  // C3: 30s duration
  { case_id: 'C3', activity: 'A', timestamp: 1000 },
  { case_id: 'C3', activity: 'B', timestamp: 1030 },
  // C4: 40s duration
  { case_id: 'C4', activity: 'A', timestamp: 1000 },
  { case_id: 'C4', activity: 'B', timestamp: 1040 },
  // C5: 1000s extreme outlier pause (e.g. weekend/holiday)
  { case_id: 'C5', activity: 'A', timestamp: 1000 },
  { case_id: 'C5', activity: 'B', timestamp: 2000 },
];

const lead = computeLeadTimeDistribution(leadEvents);
assert(lead.totalCases === 5, 'Total cases matches 5');
assert(lead.minDurationSeconds === 10, 'Min duration is 10s');
assert(lead.maxDurationSeconds === 1000, 'Max duration is 1000s');
assert(lead.medianDurationSeconds === 30, `Median duration is 30s (calculated: ${lead.medianDurationSeconds})`);
assert(lead.meanDurationSeconds === 220, `Mean duration is 220s (calculated: ${lead.meanDurationSeconds})`);
// Verify AGENTS.md invariant: Median (30s) resists 1000s outlier pause while Mean (220s) is skewed by 733%
assert(
  lead.medianDurationSeconds < lead.meanDurationSeconds,
  'Median duration provides extreme resilience against outlier pauses compared to Mean'
);
assert(lead.buckets.length === 5, 'Partitioned into 5 tiers');
const leadPercentageSum = lead.buckets.reduce((acc, b) => acc + b.percentage, 0);
assert(Math.abs(leadPercentageSum - 100) < 0.01, `Lead time percentage sum (${leadPercentageSum}%) ~ 100%`);

// Test 4: computeActivityWaitingPareto mathematical invariants & 80% boundary
console.log('Test 4: computeActivityWaitingPareto mathematical invariants & 80% boundary');
const paretoEvents: EventRecord[] = [
  // C1: A -> (100s wait) -> B -> (10s wait) -> C
  { case_id: 'C1', activity: 'A', timestamp: 1000 },
  { case_id: 'C1', activity: 'B', timestamp: 1100 },
  { case_id: 'C1', activity: 'C', timestamp: 1110 },
  // C2: A -> (100s wait) -> B -> (10s wait) -> C
  { case_id: 'C2', activity: 'A', timestamp: 2000 },
  { case_id: 'C2', activity: 'B', timestamp: 2100 },
  { case_id: 'C2', activity: 'C', timestamp: 2110 },
];
// Waiting times:
// Activity B: 100s + 100s = 200s total, median = 100s
// Activity C: 10s + 10s = 20s total, median = 10s
// Grand total waiting: 220s
// B percentage: 200/220 = 90.91% (>= 80%, so B is marked isPareto80: true)
// C percentage: 20/220 = 9.09% (cumulative 100%, crossed 80 already, so C is Pareto80: false)
const pareto = computeActivityWaitingPareto(paretoEvents);
assert(pareto.totalWaitingSeconds === 220, `Total waiting seconds is 220 (got ${pareto.totalWaitingSeconds})`);
assert(pareto.topBottleneckActivity === 'B', `Top bottleneck is B (got ${pareto.topBottleneckActivity})`);
assert(pareto.items.length === 2, 'Two transition activities found');
assert(pareto.items[0].activity === 'B', 'Item 0 is B');
assert(pareto.items[0].medianWaitingSeconds === 100, 'Median waiting for B is 100s');
assert(pareto.items[0].isPareto80 === true, 'B crosses 80% threshold and is marked Pareto80');
assert(pareto.items[1].activity === 'C', 'Item 1 is C');
assert(pareto.items[1].isPareto80 === false, 'C is beyond 80% threshold and is not marked Pareto80');
assert(pareto.pareto80Count === 1, `Pareto 80 count is 1 (got ${pareto.pareto80Count})`);

// Test 5: computeTopReworkActivities loop detection
console.log('Test 5: computeTopReworkActivities loop detection');
const reworkEvents: EventRecord[] = [
  // C1: A -> B -> A -> B -> A (A appears 3 times = 2 loops; B appears 2 times = 1 loop)
  { case_id: 'C1', activity: 'A', timestamp: 1 },
  { case_id: 'C1', activity: 'B', timestamp: 2 },
  { case_id: 'C1', activity: 'A', timestamp: 3 },
  { case_id: 'C1', activity: 'B', timestamp: 4 },
  { case_id: 'C1', activity: 'A', timestamp: 5 },
  // C2: A -> B -> C (Clean trace, no rework)
  { case_id: 'C2', activity: 'A', timestamp: 10 },
  { case_id: 'C2', activity: 'B', timestamp: 11 },
  { case_id: 'C2', activity: 'C', timestamp: 12 },
];

const rework = computeTopReworkActivities(reworkEvents);
assert(rework.totalCasesWithRework === 1, `1 case with rework (got ${rework.totalCasesWithRework})`);
assert(rework.reworkCasePercentage === 50, `50% rework case percentage (got ${rework.reworkCasePercentage}%)`);
assert(rework.totalReworkOccurrences === 3, `Total redundant loops is 3 (2 for A + 1 for B, got ${rework.totalReworkOccurrences})`);
assert(rework.activities.length === 2, '2 activities have rework');
assert(rework.activities[0].activity === 'A', 'A has most rework');
assert(rework.activities[0].totalReworkExecutions === 2, 'A has 2 extra executions');
assert(rework.activities[0].maxReworkInSingleCase === 2, 'Max extra in single case is 2');
assert(rework.activities[1].activity === 'B', 'B has 1 extra execution');
assert(rework.activities[1].totalReworkExecutions === 1, 'B has 1 extra execution');

// Test 5b: Zero rework case
const zeroReworkEvents: EventRecord[] = [
  { case_id: 'C1', activity: 'A', timestamp: 1 },
  { case_id: 'C1', activity: 'B', timestamp: 2 },
  { case_id: 'C2', activity: 'A', timestamp: 3 },
  { case_id: 'C2', activity: 'B', timestamp: 4 },
];
const zeroRework = computeTopReworkActivities(zeroReworkEvents);
assert(zeroRework.activities.length === 0, 'Zero rework activities detected');
assert(zeroRework.totalCasesWithRework === 0, '0 cases with rework');
assert(zeroRework.totalReworkOccurrences === 0, '0 redundant loops');

// Test 6: Unified computeTemporalSummary execution
console.log('Test 6: Unified computeTemporalSummary execution');
const summary = computeTemporalSummary(sampleEvents, 8);
assert(summary.volume.buckets.length === 8, 'Summary volume has 8 buckets');
assert(summary.leadTime.totalCases === 3, 'Summary leadTime has 3 cases');
assert(summary.waitingPareto.items.length > 0, 'Summary waitingPareto has items');
assert(summary.rework !== undefined, 'Summary rework is defined');

console.log('ALL FORENSIC TESTS PASSED EMPIRICALLY WITH 100% ACCURACY!');
