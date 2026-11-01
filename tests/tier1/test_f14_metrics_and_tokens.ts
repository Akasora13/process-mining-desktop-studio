import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  parseCsvToEvents,
  buildProcessModel,
  loadSampleDatasetSync,
} from '../harness/engine.js';
import type { EventRecord, FilterCriteria } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 14: Detailed metrics and simulation token generation';

test(SUITE, 'T1.14.1 - Edge Metrics: Comprehensive Duration Profiling (Min, Max, Mean, Median)', () => {
  const t0 = 1000000;
  const durs = [100, 200, 300, 400, 1000];
  const events: EventRecord[] = [];

  for (let i = 0; i < durs.length; i++) {
    const cid = `C${i + 1}`;
    events.push({ case_id: cid, activity: 'A', timestamp: new Date(t0 * 1000) });
    events.push({ case_id: cid, activity: 'B', timestamp: new Date((t0 + durs[i]) * 1000) });
  }

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const edgeDetail = model.edgeDetails?.find(e => e.id === 'A->B');
  assert(edgeDetail !== undefined, 'EdgeDetail for A->B must exist');

  assertEqual(edgeDetail!.minDurationSeconds, 100.0, 'Min duration 100s');
  assertEqual(edgeDetail!.maxDurationSeconds, 1000.0, 'Max duration 1000s');
  assertEqual(edgeDetail!.meanDurationSeconds, 400.0, 'Mean duration 400s');
  assertEqual(edgeDetail!.medianDurationSeconds, 300.0, 'Median duration 300s');
  assertEqual(edgeDetail!.totalCalls, 5, 'Total calls 5');
  assertEqual(edgeDetail!.caseCount, 5, 'Case count 5');
  assertEqual(edgeDetail!.humanMinDuration, '1m 40s');
  assertEqual(edgeDetail!.humanMaxDuration, '16m 40s');
  assertEqual(edgeDetail!.humanMeanDuration, '6m 40s');
  assertEqual(edgeDetail!.humanMedianDuration, '5m');
});

test(SUITE, 'T1.14.2 - Outlier Resilience Invariant on Edge Severity', () => {
  const t0 = 1000000;
  // Edge A->B: normal fast edge
  // Edge B->C: 4 cases with 60s, 1 case with 864,000s (10-day outlier)
  const events: EventRecord[] = [];
  for (let i = 1; i <= 5; i++) {
    const cid = `C${i}`;
    events.push({ case_id: cid, activity: 'A', timestamp: new Date(t0 * 1000) });
    events.push({ case_id: cid, activity: 'B', timestamp: new Date((t0 + 10) * 1000) });
    const durBC = i === 5 ? 864000 : 60;
    events.push({ case_id: cid, activity: 'C', timestamp: new Date((t0 + 10 + durBC) * 1000) });
  }

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const edgeBC = model.edgeDetails?.find(e => e.id === 'B->C');
  assert(edgeBC !== undefined, 'Edge B->C exists');

  // Median should be 60.0s (resilient), Mean should be ~172,848s
  assertEqual(edgeBC!.medianDurationSeconds, 60.0, 'Median duration is 60s');
  assertEqual(edgeBC!.meanDurationSeconds, 172848.0, 'Mean duration is 172848s');
});

test(SUITE, 'T1.14.3 - Edge Case Transition Timings Roster (CaseTransitionTiming)', () => {
  const model = loadSampleDatasetSync({ smartSliders: true });
  assert(model.edgeDetails && model.edgeDetails.length > 0, 'edgeDetails exists');

  const edge = model.edgeDetails[0];
  assert(edge.cases.length > 0, 'cases array is non-empty');

  for (const c of edge.cases) {
    assert(typeof c.caseId === 'string' && c.caseId.length > 0, 'caseId is valid');
    assert(typeof c.startTime === 'string' && c.startTime.length > 0, 'startTime is string');
    assert(typeof c.endTime === 'string' && c.endTime.length > 0, 'endTime is string');
    assert(c.durationSeconds >= 0, 'duration is non-negative');
  }
});

test(SUITE, 'T1.14.4 - Edge Bottleneck Severity Classification (normal, moderate, bottleneck)', () => {
  // Construct 3 edges with medians: 10s, 50s, 100s
  // maxMedian is 100s:
  // Edge 1: 10/100 = 0.10 (< 0.33 => normal)
  // Edge 2: 50/100 = 0.50 (0.33..0.66 => moderate)
  // Edge 3: 100/100 = 1.00 (>= 0.66 => bottleneck)
  const t0 = 1000000;
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(t0 * 1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date((t0 + 10) * 1000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date((t0 + 10 + 50) * 1000) },
    { case_id: 'C1', activity: 'D', timestamp: new Date((t0 + 10 + 50 + 100) * 1000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const eAB = model.edgeDetails?.find(e => e.id === 'A->B');
  const eBC = model.edgeDetails?.find(e => e.id === 'B->C');
  const eCD = model.edgeDetails?.find(e => e.id === 'C->D');

  assertEqual(eAB?.severity, 'normal', '10% duration is normal');
  assertEqual(eBC?.severity, 'moderate', '50% duration is moderate');
  assertEqual(eCD?.severity, 'bottleneck', '100% duration is bottleneck');
});

test(SUITE, 'T1.14.5 - Node Detail Metrics: In-Degree, Out-Degree, Predecessors, and Successors', () => {
  // A1 -> B, A2 -> B; B -> C1, B -> C2, B -> C3
  const t0 = 1000000;
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A1', timestamp: new Date(t0 * 1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date((t0 + 10) * 1000) },
    { case_id: 'C1', activity: 'C1', timestamp: new Date((t0 + 20) * 1000) },

    { case_id: 'C2', activity: 'A2', timestamp: new Date(t0 * 1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date((t0 + 10) * 1000) },
    { case_id: 'C2', activity: 'C2', timestamp: new Date((t0 + 20) * 1000) },

    { case_id: 'C3', activity: 'A1', timestamp: new Date(t0 * 1000) },
    { case_id: 'C3', activity: 'B', timestamp: new Date((t0 + 10) * 1000) },
    { case_id: 'C3', activity: 'C3', timestamp: new Date((t0 + 20) * 1000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const nodeB = model.nodeDetails?.find(n => n.id === 'B');
  assert(nodeB !== undefined, 'Node B details exist');

  assertEqual(nodeB!.inDegree, 2, 'inDegree is 2 (from A1, A2)');
  assertEqual(nodeB!.outDegree, 3, 'outDegree is 3 (to C1, C2, C3)');
  assertEqual(nodeB!.predecessors.join(','), 'A1,A2', 'Predecessors sorted');
  assertEqual(nodeB!.successors.join(','), 'C1,C2,C3', 'Successors sorted');
});

test(SUITE, 'T1.14.6 - Node Detail Metrics: Resource Aggregation', () => {
  const t0 = 1000000;
  const events: EventRecord[] = [];
  // 6 Emma, 4 Charlie on 'Assess'
  for (let i = 1; i <= 6; i++) {
    events.push({ case_id: `CE-${i}`, activity: 'Assess', timestamp: new Date(t0 * 1000), resource: 'Emma' });
  }
  for (let i = 1; i <= 4; i++) {
    events.push({ case_id: `CC-${i}`, activity: 'Assess', timestamp: new Date(t0 * 1000), resource: 'Charlie' });
  }

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const nodeAssess = model.nodeDetails?.find(n => n.id === 'Assess');
  assert(nodeAssess !== undefined, 'Node Assess exists');

  assertEqual(nodeAssess!.resources.length, 2, '2 distinct resources');
  assertEqual(nodeAssess!.resources[0].name, 'Emma', 'Most frequent is Emma');
  assertEqual(nodeAssess!.resources[0].count, 6, 'Emma count is 6');
  assertEqual(nodeAssess!.resources[1].name, 'Charlie', 'Second is Charlie');
  assertEqual(nodeAssess!.resources[1].count, 4, 'Charlie count is 4');
});

test(SUITE, 'T1.14.7 - Simulation Tokens: Strict Chronological Order Invariant', () => {
  const model = loadSampleDatasetSync({ smartSliders: true });
  const tokens = model.simulationTokens || [];
  assert(tokens.length > 0, 'Simulation tokens generated');

  for (let i = 0; i < tokens.length - 1; i++) {
    assert(
      tokens[i].startTimestamp <= tokens[i + 1].startTimestamp,
      `Token ${i} start (${tokens[i].startTimestamp}) <= Token ${i + 1} start (${tokens[i + 1].startTimestamp})`
    );
  }
});

test(SUITE, 'T1.14.8 - Simulation Tokens: Time Span Bounds (T_min, T_max) and Durations', () => {
  const model = loadSampleDatasetSync({ smartSliders: true });
  const tokens = model.simulationTokens || [];
  assert(tokens.length > 0, 'Tokens exist');

  for (const tok of tokens) {
    assert(tok.durationSeconds >= 0, 'No negative token duration');
    assertRoughlyEqual(tok.durationSeconds, tok.endTimestamp - tok.startTimestamp, 1, 'Duration equals timestamp delta');
  }
});

test(SUITE, 'T1.14.9 - Active Token Count at Virtual Simulation Time T_sim', () => {
  const model = loadSampleDatasetSync({ smartSliders: true });
  const tokens = model.simulationTokens || [];
  assert(tokens.length > 0, 'Tokens exist');

  const tMin = Math.min(...tokens.map(t => t.startTimestamp));
  const tMax = Math.max(...tokens.map(t => t.endTimestamp));
  const tSim = tMin + 0.5 * (tMax - tMin);

  const activeTokens = tokens.filter(t => t.startTimestamp <= tSim && tSim <= t.endTimestamp);

  assert(activeTokens.length >= 0, 'Active token count is non-negative');
  for (const t of activeTokens) {
    const progress = t.durationSeconds > 0 ? (tSim - t.startTimestamp) / t.durationSeconds : 1.0;
    assert(progress >= 0.0 && progress <= 1.0, 'Token progress within [0.0, 1.0]');
  }
});

test(SUITE, 'T1.14.10 - Simulation Tokens Slicing Consistency', () => {
  // Filter by mandatory activity: "Reject Loan" (cases CASE-105, CASE-108, CASE-111)
  const criteria: FilterCriteria = { mandatoryActivities: ['Reject Loan'] };
  const model = loadSampleDatasetSync({ filterCriteria: criteria, smartSliders: true });
  const tokens = model.simulationTokens || [];

  assert(tokens.length > 0, 'Tokens generated for matching cases');
  const allowedCases = new Set(['CASE-105', 'CASE-108', 'CASE-111']);

  for (const t of tokens) {
    assert(allowedCases.has(t.caseId), `Token belongs to allowed case, got ${t.caseId}`);
  }
});
