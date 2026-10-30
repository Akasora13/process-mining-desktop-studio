import { test, assert, assertEqual, assertRoughlyEqual, assertThrows } from '../harness/testUtils.js';
import {
  formatDuration,
  calculateMedian,
  parseFlexibleTimestamp,
  parseCsvToEvents,
  buildProcessModel,
  invokeLoadSampleDataset,
} from '../harness/engine.js';
import { runElkLayout, calculateBottleneckColor } from '../harness/layout.js';

// =========================================================================
// B1: 0% and 100% threshold sliders
// =========================================================================
const SUITE_B1 = 'Tier 2 - Boundary: 0% and 100% threshold sliders';

test(SUITE_B1, 'T2.1.1 - activityPct 0.0 clamps to at least 1 node (most frequent)', () => {
  const events = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'A', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 0.0, 1.0, null);
  assertEqual(model.nodes.length, 1, 'Should clamp to 1 node at 0% activity threshold');
  assertEqual(model.nodes[0].id, 'A', 'Retained node must be most frequent activity A');
});

test(SUITE_B1, 'T2.1.2 - pathPct 0.0 yields 0 edges', () => {
  const events = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 1.0, 0.0, null);
  assertEqual(model.edges.length, 0, 'Should yield 0 edges at 0% path threshold');
  assertEqual(model.nodes.length, 3, 'All nodes should remain visible');
});

test(SUITE_B1, 'T2.1.3 - activityPct 1.0 preserves all discovered activities', () => {
  const events = [
    { case_id: 'C1', activity: 'X', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Y', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Z', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.nodes.length, 3, 'Must retain all 3 nodes at 100%');
});

test(SUITE_B1, 'T2.1.4 - pathPct 1.0 preserves all candidate transition edges', () => {
  const events = [
    { case_id: 'C1', activity: 'X', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Y', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Z', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.edges.length, 2, 'Must retain both X->Y and Y->Z edges at 100%');
});

test(SUITE_B1, 'T2.1.5 - NaN and negative threshold percentages clamp safely', () => {
  const events = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
  ];
  const modelNaN = buildProcessModel(events, NaN, NaN, null);
  assertEqual(modelNaN.nodes.length, 2, 'NaN activityPct should fallback safely to 1.0');
  assertEqual(modelNaN.edges.length, 1, 'NaN pathPct should fallback safely to 1.0');

  const modelNeg = buildProcessModel(events, -0.5, -1.0, null);
  assertEqual(modelNeg.nodes.length, 1, 'Negative activityPct should clamp to 1 node');
  assertEqual(modelNeg.edges.length, 0, 'Negative pathPct should clamp to 0 edges');
});

// =========================================================================
// B2: Single-event cases
// =========================================================================
const SUITE_B2 = 'Tier 2 - Boundary: Single-event cases';

test(SUITE_B2, 'T2.2.1 - Case with single event has both is_start = true and is_end = true', () => {
  const events = [{ case_id: 'SOLO_1', activity: 'SingleTask', timestamp: new Date(1000) }];
  const model = buildProcessModel(events, 1.0, 1.0, null);

  assertEqual(model.nodes.length, 1);
  const node = model.nodes[0];
  assertEqual(node.is_start, true, 'Single event case must have is_start = true');
  assertEqual(node.is_end, true, 'Single event case must have is_end = true');
});

test(SUITE_B2, 'T2.2.2 - Single event case produces exactly 0 transition edges', () => {
  const events = [{ case_id: 'SOLO_1', activity: 'SingleTask', timestamp: new Date(1000) }];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.edges.length, 0, 'Must produce 0 edges');
});

test(SUITE_B2, 'T2.2.3 - Single event case lead time duration is 0 seconds ("0s")', () => {
  const events = [{ case_id: 'SOLO_1', activity: 'SingleTask', timestamp: new Date(1000) }];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.summary.avg_case_duration_seconds, 0);
  assertEqual(model.summary.human_avg_case_duration, '0s');
});

test(SUITE_B2, 'T2.2.4 - TraceVariant for single-event case contains exactly 1 activity', () => {
  const events = [{ case_id: 'SOLO_1', activity: 'SingleTask', timestamp: new Date(1000) }];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.variants.length, 1);
  assertEqual(model.variants[0].activities, ['SingleTask']);
  assertEqual(model.variants[0].case_count, 1);
  assertEqual(model.variants[0].percentage, 100);
});

test(SUITE_B2, 'T2.2.5 - Summary total_events and total_cases both equal 1', () => {
  const events = [{ case_id: 'SOLO_1', activity: 'SingleTask', timestamp: new Date(1000) }];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.summary.total_cases, 1);
  assertEqual(model.summary.total_events, 1);
  assertEqual(model.summary.total_activities, 1);
  assertEqual(model.summary.total_variants, 1);
});

// =========================================================================
// B3: Self-loops (rework cycles)
// =========================================================================
const SUITE_B3 = 'Tier 2 - Boundary: Self-loops & rework cycles';

test(SUITE_B3, 'T2.3.1 - Consecutive identical activity creates self-loop edge where source == target', () => {
  const events = [
    { case_id: 'C1', activity: 'Submit', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'Approve', timestamp: new Date(4000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);

  const selfEdge = model.edges.find(e => e.source === 'Verify' && e.target === 'Verify');
  assert(selfEdge !== undefined, 'Self-loop edge Verify->Verify must exist');
  assertEqual(selfEdge!.id, 'Verify->Verify');
});

test(SUITE_B3, 'T2.3.2 - Self-loop frequency matches consecutive repetition count', () => {
  // Verify appears 3 times consecutively (2 self-transitions)
  const events = [
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  const selfEdge = model.edges.find(e => e.id === 'Verify->Verify');
  assert(selfEdge !== undefined, 'Self-loop edge must exist');
  assertEqual(selfEdge!.frequency, 2, 'Self-loop transition frequency must be 2');
});

test(SUITE_B3, 'T2.3.3 - Self-loop transition duration is measured between successive occurrences', () => {
  // Delta = 3000ms - 1000ms = 2000ms = 2s
  const events = [
    { case_id: 'C1', activity: 'Audit', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Audit', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  const selfEdge = model.edges.find(e => e.id === 'Audit->Audit');
  assert(selfEdge !== undefined, 'Self-loop edge must exist');
  assertEqual(selfEdge!.mean_duration_seconds, 2.0);
  assertEqual(selfEdge!.human_mean_duration, '2s');
});

test(SUITE_B3, 'T2.3.4 - ELK layout handles self-loop edges without crash or layout failure', async () => {
  const events = [
    { case_id: 'C1', activity: 'Submit', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'Approve', timestamp: new Date(4000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  const layout = await runElkLayout(model.nodes, model.edges);

  assertEqual(layout.nodes.length, 3);
  assertEqual(layout.edges.length, 3); // Submit->Verify, Verify->Verify, Verify->Approve
  const selfLayoutEdge = layout.edges.find(e => e.source === e.target);
  assert(selfLayoutEdge !== undefined, 'Self loop edge must be retained in layout');
});

test(SUITE_B3, 'T2.3.5 - Path percentage filtering correctly includes or excludes self-loops by frequency', () => {
  // A->B has freq 10, B->B has freq 1
  const events: any[] = [];
  for (let i = 0; i < 10; i++) {
    events.push({ case_id: `C${i}`, activity: 'A', timestamp: new Date(i * 10000) });
    events.push({ case_id: `C${i}`, activity: 'B', timestamp: new Date(i * 10000 + 5000) });
  }
  // 1 self loop
  events.push({ case_id: 'C99', activity: 'B', timestamp: new Date(200000) });
  events.push({ case_id: 'C99', activity: 'B', timestamp: new Date(205000) });

  // At pathPct 0.5 (top 50%), only A->B (freq 10) is kept, B->B (freq 1) is pruned
  const model = buildProcessModel(events, 1.0, 0.5, null);
  assertEqual(model.edges.length, 1);
  assertEqual(model.edges[0].id, 'A->B');
});

// =========================================================================
// B4: 0-duration edges & sub-second transitions
// =========================================================================
const SUITE_B4 = 'Tier 2 - Boundary: 0-duration edges & sub-second transitions';

test(SUITE_B4, 'T2.4.1 - Consecutive events with identical timestamps produce duration 0.0s', () => {
  const events = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(1000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.edges[0].mean_duration_seconds, 0);
  assertEqual(model.edges[0].median_duration_seconds, 0);
  assertEqual(model.edges[0].human_mean_duration, '0s');
});

test(SUITE_B4, 'T2.4.2 - formatDuration(0.0) yields "0s"', () => {
  assertEqual(formatDuration(0.0), '0s');
  assertEqual(formatDuration(0), '0s');
});

test(SUITE_B4, 'T2.4.3 - Negative duration delta clamps to 0.0s', () => {
  // Event B timestamp is earlier than A (e.g. clock drift)
  const events = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(1000) },
  ];
  // Chronological sort puts B first then A, so B->A duration is 1s
  // If identical chronological sorting puts equal, delta.max(0.0) ensures non-negative
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assert(model.edges[0].mean_duration_seconds >= 0);
});

test(SUITE_B4, 'T2.4.4 - Sub-second duration (0.4s) rounds to "0s" per format boundary rounding', () => {
  assertEqual(formatDuration(0.4), '0s');
  assertEqual(formatDuration(0.49), '0s');
  assertEqual(formatDuration(0.5), '1s');
});

test(SUITE_B4, 'T2.4.5 - calculateMedian of empty array safely yields 0.0', () => {
  assertEqual(calculateMedian([]), 0.0);
});

// =========================================================================
// B5: High-duration bottlenecks (> 2-4 days)
// =========================================================================
const SUITE_B5 = 'Tier 2 - Boundary: High-duration bottlenecks (> 2-4 days)';

test(SUITE_B5, 'T2.5.1 - Duration of 2.5 days (216,000s) formats as "2.5d"', () => {
  assertEqual(formatDuration(216000), '2.5d');
});

test(SUITE_B5, 'T2.5.2 - Duration of 10.2 days (881,280s) formats as "10.2d"', () => {
  assertEqual(formatDuration(881280), '10.2d');
});

test(SUITE_B5, 'T2.5.3 - Exact hour boundary 3600s formats as "1h"', () => {
  assertEqual(formatDuration(3600), '1h');
});

test(SUITE_B5, 'T2.5.4 - Boundary rounding at 3599.6s rounds to "1h"', () => {
  assertEqual(formatDuration(3599.6), '1h');
});

test(SUITE_B5, 'T2.5.5 - Extreme bottleneck duration ratio evaluates to red color #ef4444', () => {
  const redColor = calculateBottleneckColor(500000, 500000);
  assertEqual(redColor, '#ef4444');
});

// =========================================================================
// B6: Multi-delimiter CSVs
// =========================================================================
const SUITE_B6 = 'Tier 2 - Boundary: Multi-delimiter CSVs';

test(SUITE_B6, 'T2.6.1 - Semicolon-delimited file with quoted strings containing spaces', () => {
  const csv = 'case_id;activity;timestamp\n"CASE 101";"Detailed Review";"2026-09-01 10:00:00"\n';
  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 1);
  assertEqual(events[0].case_id, 'CASE 101');
  assertEqual(events[0].activity, 'Detailed Review');
});

test(SUITE_B6, 'T2.6.2 - Tab-delimited (TSV) file with trailing whitespace', () => {
  const tsv = 'case_id\tactivity\ttimestamp  \tresource\nC1\tStep 1\t2026-09-01 10:00:00\tBot\n';
  const events = parseCsvToEvents(tsv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 1);
  assertEqual(events[0].case_id, 'C1');
  assertEqual(events[0].activity, 'Step 1');
});

test(SUITE_B6, 'T2.6.3 - Pipe-delimited file with optional empty columns', () => {
  const psv = 'case_id|activity|timestamp|extra\nC1|Step 1|2026-09-01 10:00:00|\n';
  const events = parseCsvToEvents(psv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 1);
  assertEqual(events[0].case_id, 'C1');
});

test(SUITE_B6, 'T2.6.4 - Leading and trailing blank lines in CSV stripped before parsing', () => {
  const csv = '\n\n   \r\ncase_id,activity,timestamp\nC1,Task1,2026-09-01 10:00:00\n\n  \r\n';
  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 1);
  assertEqual(events[0].case_id, 'C1');
  assertEqual(events[0].activity, 'Task1');
});

test(SUITE_B6, 'T2.6.5 - UTF-8 BOM byte sequence at start of CSV file handled cleanly', () => {
  const csvWithBom = '\uFEFFcase_id,activity,timestamp\nC1,Task1,2026-09-01 10:00:00\n';
  const events = parseCsvToEvents(csvWithBom, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 1);
  assertEqual(events[0].case_id, 'C1');
});

// =========================================================================
// B7: Flexible timestamp formats
// =========================================================================
const SUITE_B7 = 'Tier 2 - Boundary: Flexible timestamp formats';

test(SUITE_B7, 'T2.7.1 - ISO 8601 with Zulu timezone ("2026-09-01T08:30:00Z")', () => {
  const dt = parseFlexibleTimestamp('2026-09-01T08:30:00Z');
  assertEqual(dt.getUTCFullYear(), 2026);
  assertEqual(dt.getUTCMonth(), 8); // 0-indexed September is 8
  assertEqual(dt.getUTCDate(), 1);
  assertEqual(dt.getUTCHours(), 8);
  assertEqual(dt.getUTCMinutes(), 30);
});

test(SUITE_B7, 'T2.7.2 - RFC 3339 with timezone offset ("2026-09-01 08:30:00+07:00")', () => {
  const dt = parseFlexibleTimestamp('2026-09-01 08:30:00+07:00');
  // 08:30 in +07:00 is 01:30 UTC
  assertEqual(dt.getUTCHours(), 1);
  assertEqual(dt.getUTCMinutes(), 30);
});

test(SUITE_B7, 'T2.7.3 - 12-hour format with AM/PM ("2026-09-01 02:30:00 PM")', () => {
  const dt = parseFlexibleTimestamp('2026-09-01 02:30:00 PM');
  assertEqual(dt.getUTCHours(), 14);
  assertEqual(dt.getUTCMinutes(), 30);
});

test(SUITE_B7, 'T2.7.4 - Unix epoch integer timestamp in seconds ("1725179400")', () => {
  const dt = parseFlexibleTimestamp('1725179400');
  assertEqual(dt.getTime(), 1725179400 * 1000);
});

test(SUITE_B7, 'T2.7.5 - Date-only format ("2026-09-01" defaulting to midnight 00:00:00)', () => {
  const dt = parseFlexibleTimestamp('2026-09-01');
  assertEqual(dt.getUTCFullYear(), 2026);
  assertEqual(dt.getUTCHours(), 0);
  assertEqual(dt.getUTCMinutes(), 0);
});

// =========================================================================
// B8: Invalid column names & missing columns
// =========================================================================
const SUITE_B8 = 'Tier 2 - Boundary: Invalid column names & missing columns';

test(SUITE_B8, 'T2.8.1 - Missing specified case column throws descriptive error', () => {
  const csv = 'wrong_col,activity,timestamp\n1,Task,2026-09-01 10:00:00';
  assertThrows(() => {
    parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  }, 'Missing case column');
});

test(SUITE_B8, 'T2.8.2 - Missing specified activity column throws descriptive error', () => {
  const csv = 'case_id,wrong_act,timestamp\n1,Task,2026-09-01 10:00:00';
  assertThrows(() => {
    parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  }, 'Missing activity column');
});

test(SUITE_B8, 'T2.8.3 - Missing specified timestamp column throws descriptive error', () => {
  const csv = 'case_id,activity,wrong_time\n1,Task,2026-09-01 10:00:00';
  assertThrows(() => {
    parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  }, 'Missing timestamp column');
});

test(SUITE_B8, 'T2.8.4 - Malformed timestamp string in row throws actionable error', () => {
  const csv = 'case_id,activity,timestamp\n1,Task,invalid-time-format-here';
  assertThrows(() => {
    parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  }, 'Unable to parse timestamp');
});

test(SUITE_B8, 'T2.8.5 - Column names with quotes and whitespace trimmed cleanly', () => {
  const csv = ' "case_id" , "activity" , "timestamp" \nC1,Task1,2026-09-01 10:00:00';
  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 1);
  assertEqual(events[0].case_id, 'C1');
});

// =========================================================================
// B9: Empty traces & 0 events
// =========================================================================
const SUITE_B9 = 'Tier 2 - Boundary: Empty traces & 0 events';

test(SUITE_B9, 'T2.9.1 - Completely empty CSV string returns empty model with 0 cases', () => {
  const events = parseCsvToEvents('', 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 0);
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.summary.total_cases, 0);
  assertEqual(model.summary.total_events, 0);
  assertEqual(model.nodes.length, 0);
  assertEqual(model.edges.length, 0);
  assertEqual(model.variants.length, 0);
});

test(SUITE_B9, 'T2.9.2 - CSV with only header row returns 0 cases, nodes, edges', () => {
  const csv = 'case_id,activity,timestamp\n';
  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 0);
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.nodes.length, 0);
  assertEqual(model.edges.length, 0);
});

test(SUITE_B9, 'T2.9.3 - Empty dataset layout returns empty nodes and edges arrays without error', async () => {
  const layout = await runElkLayout([], []);
  assertEqual(layout.nodes.length, 0);
  assertEqual(layout.edges.length, 0);
});

test(SUITE_B9, 'T2.9.4 - formatDuration(Infinity) and formatDuration(-10) safely return "0s"', () => {
  assertEqual(formatDuration(Infinity), '0s');
  assertEqual(formatDuration(-Infinity), '0s');
  assertEqual(formatDuration(-10), '0s');
  assertEqual(formatDuration(NaN), '0s');
});

test(SUITE_B9, 'T2.9.5 - calculateMedian on empty slice safely returns 0.0', () => {
  assertEqual(calculateMedian([]), 0.0);
  assertEqual(calculateMedian(null as any), 0.0);
});

// =========================================================================
// B10: Boundary variant IDs
// =========================================================================
const SUITE_B10 = 'Tier 2 - Boundary: Boundary variant IDs';

test(SUITE_B10, 'T2.10.1 - Non-existent variant ID (e.g. 999) falls back safely to all cases', async () => {
  const model = await invokeLoadSampleDataset({ selectedVariant: 999 });
  // Should fall back to all cases (13 nodes, 16 edges)
  assertEqual(model.nodes.length, 13);
  assertEqual(model.edges.length, 16);
});

test(SUITE_B10, 'T2.10.2 - Negative variant ID falls back safely to all cases', async () => {
  const model = await invokeLoadSampleDataset({ selectedVariant: -1 });
  assertEqual(model.nodes.length, 13);
  assertEqual(model.edges.length, 16);
});

test(SUITE_B10, 'T2.10.3 - Variant with single case isolates exactly that 1 case', async () => {
  // In sample data, Variant 5 has exactly 1 case
  const model = await invokeLoadSampleDataset({ selectedVariant: 5 });
  // All nodes must have case_frequency = 1
  for (const node of model.nodes) {
    assertEqual(node.case_frequency, 1, 'In single case variant, all nodes must have case_frequency 1');
  }
});

test(SUITE_B10, 'T2.10.4 - Variants with tied frequency maintain deterministic ordering', () => {
  // Two variants each with 1 case: tie-breaking by alphabetical activity sequence
  const events = [
    { case_id: 'C1', activity: 'Beta', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'Alpha', timestamp: new Date(2000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.variants.length, 2);
  // 'Alpha' should sort before 'Beta' in tie-break
  assertEqual(model.variants[0].activities, ['Alpha']);
  assertEqual(model.variants[1].activities, ['Beta']);
});

test(SUITE_B10, 'T2.10.5 - Variant percentage rounding preserves sum integrity', () => {
  // 3 cases each with distinct variant (1/3 = 33.33% each)
  const events = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C3', activity: 'C', timestamp: new Date(3000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  const sum = model.variants.reduce((acc, v) => acc + v.percentage, 0);
  assertRoughlyEqual(sum, 100.0, 0.1);
});

// =========================================================================
// B11: ELK layout boundary constraints
// =========================================================================
const SUITE_B11 = 'Tier 2 - Boundary: ELK layout boundary constraints';

test(SUITE_B11, 'T2.11.1 - Single node layout produces valid coordinate at origin offset', async () => {
  const singleNode = [
    { id: 'Solo', label: 'Solo', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: true },
  ];
  const layout = await runElkLayout(singleNode, []);
  assertEqual(layout.nodes.length, 1);
  assert(layout.nodes[0].position.x >= 0);
  assert(layout.nodes[0].position.y >= 0);
});

test(SUITE_B11, 'T2.11.2 - Disconnected graph components laid out without overlap', async () => {
  // Component 1: A -> B. Component 2: X -> Y.
  const nodes = [
    { id: 'A', label: 'A', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false },
    { id: 'B', label: 'B', absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true },
    { id: 'X', label: 'X', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false },
    { id: 'Y', label: 'Y', absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true },
  ];
  const edges = [
    { id: 'A->B', source: 'A', target: 'B', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
    { id: 'X->Y', source: 'X', target: 'Y', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
  ];

  const layout = await runElkLayout(nodes, edges);
  assertEqual(layout.nodes.length, 4);

  // Check no overlap
  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      const n1 = layout.nodes[i];
      const n2 = layout.nodes[j];
      const xOverlap = n1.position.x < n2.position.x + 220 && n1.position.x + 220 > n2.position.x;
      const yOverlap = n1.position.y < n2.position.y + 85 && n1.position.y + 85 > n2.position.y;
      assert(!(xOverlap && yOverlap), `Collision between ${n1.id} and ${n2.id}`);
    }
  }
});

test(SUITE_B11, 'T2.11.3 - Large fan-out (1 node -> 5 nodes) laid out with adequate spacing', async () => {
  const nodes = [
    { id: 'Root', label: 'Root', absolute_frequency: 5, case_frequency: 5, is_start: true, is_end: false },
    ...[1, 2, 3, 4, 5].map(i => ({
      id: `Leaf_${i}`, label: `Leaf_${i}`, absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true
    })),
  ];
  const edges = [1, 2, 3, 4, 5].map(i => ({
    id: `Root->Leaf_${i}`, source: 'Root', target: `Leaf_${i}`, frequency: 1, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s'
  }));

  const layout = await runElkLayout(nodes, edges);
  assertEqual(layout.nodes.length, 6);

  const rootPos = layout.nodes.find(n => n.id === 'Root')!.position;
  for (let i = 1; i <= 5; i++) {
    const leafPos = layout.nodes.find(n => n.id === `Leaf_${i}`)!.position;
    assert(rootPos.y < leafPos.y, `Root must be above Leaf_${i}`);
  }
});

test(SUITE_B11, 'T2.11.4 - Large fan-in (5 nodes -> 1 node) routed cleanly', async () => {
  const nodes = [
    ...[1, 2, 3, 4, 5].map(i => ({
      id: `Src_${i}`, label: `Src_${i}`, absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false
    })),
    { id: 'Sink', label: 'Sink', absolute_frequency: 5, case_frequency: 5, is_start: false, is_end: true },
  ];
  const edges = [1, 2, 3, 4, 5].map(i => ({
    id: `Src_${i}->Sink`, source: `Src_${i}`, target: 'Sink', frequency: 1, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s'
  }));

  const layout = await runElkLayout(nodes, edges);
  assertEqual(layout.nodes.length, 6);

  const sinkPos = layout.nodes.find(n => n.id === 'Sink')!.position;
  for (let i = 1; i <= 5; i++) {
    const srcPos = layout.nodes.find(n => n.id === `Src_${i}`)!.position;
    assert(srcPos.y < sinkPos.y, `Src_${i} must be above Sink`);
  }
});

test(SUITE_B11, 'T2.11.5 - Cycle graph (A -> B -> C -> A) laid out hierarchically without infinite loop', async () => {
  const nodes = [
    { id: 'A', label: 'A', absolute_frequency: 5, case_frequency: 5, is_start: true, is_end: false },
    { id: 'B', label: 'B', absolute_frequency: 5, case_frequency: 5, is_start: false, is_end: false },
    { id: 'C', label: 'C', absolute_frequency: 5, case_frequency: 5, is_start: false, is_end: true },
  ];
  const edges = [
    { id: 'A->B', source: 'A', target: 'B', frequency: 5, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s' },
    { id: 'B->C', source: 'B', target: 'C', frequency: 5, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s' },
    { id: 'C->A', source: 'C', target: 'A', frequency: 2, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s' },
  ];

  const layout = await runElkLayout(nodes, edges);
  assertEqual(layout.nodes.length, 3);
  assertEqual(layout.edges.length, 3);
  for (const n of layout.nodes) {
    assert(typeof n.position.x === 'number');
    assert(typeof n.position.y === 'number');
  }
});
