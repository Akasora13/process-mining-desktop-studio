import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import { invokeParseAndComputeDfg } from '../harness/engine.js';

const SUITE = 'Tier 1 - Feature 2: parse_and_compute_dfg';

test(SUITE, 'T1.2.1 - Parses dynamic CSV with non-standard custom column headers', async () => {
  const csv = `
Trace_Num,Operation,Recorded_At
CASE_A,Register,2026-09-01 10:00:00
CASE_A,Verify,2026-09-01 10:30:00
CASE_A,Complete,2026-09-01 11:00:00
CASE_B,Register,2026-09-01 12:00:00
CASE_B,Complete,2026-09-01 12:45:00
`.trim();

  const result = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'Trace_Num',
    activityCol: 'Operation',
    timeCol: 'Recorded_At',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.summary.total_cases, 2, 'Must parse 2 cases');
  assertEqual(result.summary.total_events, 5, 'Must parse 5 total events');
  assertEqual(result.summary.total_activities, 3, 'Must identify 3 distinct activities');
  assertEqual(result.nodes.length, 3, 'Must produce 3 nodes');
});

test(SUITE, 'T1.2.2 - Computes directly-follows transitions and frequency counts', async () => {
  const csv = `
case_id,activity,timestamp
C1,A,2026-09-01 10:00:00
C1,B,2026-09-01 10:10:00
C1,C,2026-09-01 10:20:00
C2,A,2026-09-01 11:00:00
C2,B,2026-09-01 11:15:00
C2,C,2026-09-01 11:30:00
C3,A,2026-09-01 12:00:00
C3,B,2026-09-01 12:05:00
C3,D,2026-09-01 12:25:00
`.trim();

  const result = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  const edgeAB = result.edges.find(e => e.id === 'A->B');
  const edgeBC = result.edges.find(e => e.id === 'B->C');
  const edgeBD = result.edges.find(e => e.id === 'B->D');

  assert(edgeAB !== undefined, 'Edge A->B must exist');
  assert(edgeBC !== undefined, 'Edge B->C must exist');
  assert(edgeBD !== undefined, 'Edge B->D must exist');

  assertEqual(edgeAB!.frequency, 3, 'A->B transition frequency must be 3');
  assertEqual(edgeBC!.frequency, 2, 'B->C transition frequency must be 2');
  assertEqual(edgeBD!.frequency, 1, 'B->D transition frequency must be 1');
});

test(SUITE, 'T1.2.3 - Calculates transition mean and median durations accurately', async () => {
  // Edge A->B has 3 occurrences:
  // C1: 10:00:00 to 10:10:00 = 600s (10m)
  // C2: 11:00:00 to 11:30:00 = 1800s (30m)
  // C3: 12:00:00 to 12:50:00 = 3000s (50m)
  // Mean = (600 + 1800 + 3000) / 3 = 1800s (30m)
  // Median = 1800s (30m)
  const csv = `
case_id,activity,timestamp
C1,A,2026-09-01 10:00:00
C1,B,2026-09-01 10:10:00
C2,A,2026-09-01 11:00:00
C2,B,2026-09-01 11:30:00
C3,A,2026-09-01 12:00:00
C3,B,2026-09-01 12:50:00
`.trim();

  const result = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  const edgeAB = result.edges.find(e => e.id === 'A->B');
  assert(edgeAB !== undefined, 'Edge A->B must exist');
  assertEqual(edgeAB!.mean_duration_seconds, 1800, 'Mean duration must be 1800 seconds');
  assertEqual(edgeAB!.median_duration_seconds, 1800, 'Median duration must be 1800 seconds');
  assertEqual(edgeAB!.human_mean_duration, '30m', 'Human mean duration must be "30m"');
  assertEqual(edgeAB!.human_median_duration, '30m', 'Human median duration must be "30m"');
});

test(SUITE, 'T1.2.4 - Chronological sorting enforces correct transition order regardless of row order', async () => {
  // Scramble lines: C1 B before C1 A, C1 C between them
  const csv = `
case_id,activity,timestamp
C1,C,2026-09-01 12:00:00
C1,A,2026-09-01 10:00:00
C1,B,2026-09-01 11:00:00
`.trim();

  const result = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  // Since A is at 10:00, B at 11:00, C at 12:00:
  // Transitions must be A->B and B->C.
  // There must NOT be C->A or A->C!
  const edgeAB = result.edges.find(e => e.id === 'A->B');
  const edgeBC = result.edges.find(e => e.id === 'B->C');
  const edgeCA = result.edges.find(e => e.id === 'C->A');

  assert(edgeAB !== undefined, 'Transition A->B must exist');
  assert(edgeBC !== undefined, 'Transition B->C must exist');
  assert(edgeCA === undefined, 'Transition C->A must NOT exist');
});

test(SUITE, 'T1.2.5 - Computes trace variants correctly with case counts and percentages', async () => {
  // 3 cases: C1 and C2 have path A->B->C (2 cases, 66.67%)
  // C3 has path A->B->D (1 case, 33.33%)
  const csv = `
case_id,activity,timestamp
C1,A,2026-09-01 10:00:00
C1,B,2026-09-01 10:05:00
C1,C,2026-09-01 10:10:00
C2,A,2026-09-01 11:00:00
C2,B,2026-09-01 11:05:00
C2,C,2026-09-01 11:10:00
C3,A,2026-09-01 12:00:00
C3,B,2026-09-01 12:05:00
C3,D,2026-09-01 12:15:00
`.trim();

  const result = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.variants.length, 2, 'Must extract 2 distinct variants');

  const variant1 = result.variants[0];
  const variant2 = result.variants[1];

  assertEqual(variant1.id, 1, 'Most frequent variant must have ID 1');
  assertEqual(variant1.case_count, 2, 'Variant 1 must have 2 cases');
  assertRoughlyEqual(variant1.percentage, 66.67, 0.02, 'Variant 1 percentage must be ~66.67%');
  assertEqual(variant1.activities, ['A', 'B', 'C'], 'Variant 1 activities must be A->B->C');

  assertEqual(variant2.id, 2, 'Variant 2 must have ID 2');
  assertEqual(variant2.case_count, 1, 'Variant 2 must have 1 case');
  assertRoughlyEqual(variant2.percentage, 33.33, 0.02, 'Variant 2 percentage must be ~33.33%');
  assertEqual(variant2.activities, ['A', 'B', 'D'], 'Variant 2 activities must be A->B->D');
});
