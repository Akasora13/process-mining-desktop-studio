import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  parseCsvToEvents,
  buildProcessModel,
  loadSampleDatasetSync,
} from '../harness/engine.js';
import type { EventRecord } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 13: Smart sliders with happy-path floor invariant';

test(SUITE, 'T1.13.1 - Activity Slider 0.0 Guarantees 100% Happy Path Activities (Variant #1 Floor)', () => {
  const model = loadSampleDatasetSync({ activityPct: 0.0, pathPct: 1.0, smartSliders: true });

  const hpActivities = model.variants[0].activities;
  assertEqual(model.nodes.length, hpActivities.length, 'Retains all Happy Path activities');
  assert(model.nodes.length > 1, 'Does not collapse to a single dot');

  const nodeIds = new Set(model.nodes.map(n => n.id));
  for (const act of hpActivities) {
    assert(nodeIds.has(act), `Happy path activity '${act}' must be retained at 0% activity threshold`);
  }
});

test(SUITE, 'T1.13.2 - Progressive Disclosure of Secondary Activities (Activity Slider 0.0 to 1.0)', () => {
  const m0 = loadSampleDatasetSync({ activityPct: 0.0, pathPct: 1.0, smartSliders: true });
  const m25 = loadSampleDatasetSync({ activityPct: 0.25, pathPct: 1.0, smartSliders: true });
  const m50 = loadSampleDatasetSync({ activityPct: 0.50, pathPct: 1.0, smartSliders: true });
  const m100 = loadSampleDatasetSync({ activityPct: 1.00, pathPct: 1.0, smartSliders: true });

  // Loan application has 13 activities: 9 Happy Path, 4 secondary
  assertEqual(m0.nodes.length, 9, '9 activities at 0.0');
  assertEqual(m25.nodes.length, 10, '10 activities at 0.25 (9 + ceil(4 * 0.25))');
  assertEqual(m50.nodes.length, 11, '11 activities at 0.50 (9 + ceil(4 * 0.50))');
  assertEqual(m100.nodes.length, 13, '13 activities at 1.00');

  assert(m0.nodes.length <= m25.nodes.length, 'Monotonic increase 0.0 to 0.25');
  assert(m25.nodes.length <= m50.nodes.length, 'Monotonic increase 0.25 to 0.50');
  assert(m50.nodes.length <= m100.nodes.length, 'Monotonic increase 0.50 to 1.00');
});

test(SUITE, 'T1.13.3 - Path Slider 0.0 Guarantees Canonical Forward Happy Path', () => {
  const model = loadSampleDatasetSync({ activityPct: 0.0, pathPct: 0.0, smartSliders: true });

  const hpActivities = model.variants[0].activities;
  assertEqual(model.edges.length, hpActivities.length - 1, 'Exactly 8 edges connecting 9 linear nodes');

  // Zero self loops
  assert(model.edges.every(e => e.source !== e.target), 'Zero self-loops at 0.0 path threshold');

  // Consecutive happy path transitions
  for (let i = 0; i < hpActivities.length - 1; i++) {
    const expectedEdgeId = `${hpActivities[i]}->${hpActivities[i + 1]}`;
    assert(model.edges.some(e => e.id === expectedEdgeId), `Must contain canonical transition '${expectedEdgeId}'`);
  }
});

test(SUITE, 'T1.13.4 - Path Slider 0%-50% Discloses Alternative Forward Branches Before Rework Loops', () => {
  // Controlled dataset:
  // Happy Path: A -> B -> C -> D (5 cases)
  // Forward bypass: A -> C -> D (2 cases)
  // Rework cycle: A -> B -> C -> B -> C -> D (1 case)
  const events: EventRecord[] = [];
  const addCase = (caseId: string, acts: string[]) => {
    let t = 1000000;
    for (const a of acts) {
      events.push({ case_id: caseId, activity: a, timestamp: new Date(t * 1000) });
      t += 100;
    }
  };

  for (let i = 1; i <= 5; i++) addCase(`HP-${i}`, ['A', 'B', 'C', 'D']);
  for (let i = 1; i <= 2; i++) addCase(`FWD-${i}`, ['A', 'C', 'D']);
  addCase('REW-1', ['A', 'B', 'C', 'B', 'C', 'D']);

  const model = buildProcessModel(events, 1.0, 0.35, null, true);

  const edgeIds = new Set(model.edges.map(e => e.id));
  assert(edgeIds.has('A->B'), 'Canonical A->B present');
  assert(edgeIds.has('B->C'), 'Canonical B->C present');
  assert(edgeIds.has('C->D'), 'Canonical C->D present');
  assert(edgeIds.has('A->C'), 'Forward branch A->C is disclosed at 35%');
  assert(!edgeIds.has('C->B'), 'Rework loop C->B must NOT appear under 50%');
});

test(SUITE, 'T1.13.5 - Path Slider 50%-100% Progressively Discloses Rework Cycles and Deviations', () => {
  const events: EventRecord[] = [];
  const addCase = (caseId: string, acts: string[]) => {
    let t = 1000000;
    for (const a of acts) {
      events.push({ case_id: caseId, activity: a, timestamp: new Date(t * 1000) });
      t += 100;
    }
  };

  for (let i = 1; i <= 6; i++) addCase(`HP-${i}`, ['A', 'B', 'C', 'D']);
  for (let i = 1; i <= 3; i++) addCase(`FWD-${i}`, ['A', 'C', 'D']);
  for (let i = 1; i <= 2; i++) addCase(`REW-${i}`, ['A', 'B', 'C', 'B', 'C', 'D']);
  addCase('LOOP-1', ['A', 'B', 'B', 'C', 'D']);

  const m50 = buildProcessModel(events, 1.0, 0.50, null, true);
  const m80 = buildProcessModel(events, 1.0, 0.80, null, true);
  const m100 = buildProcessModel(events, 1.0, 1.00, null, true);

  const set50 = new Set(m50.edges.map(e => e.id));
  const set80 = new Set(m80.edges.map(e => e.id));
  const set100 = new Set(m100.edges.map(e => e.id));

  assert(!set50.has('C->B') && !set50.has('B->B'), 'Rework excluded at 50%');
  assert(set80.has('C->B'), 'Rework cycle C->B appears at 80%');
  assert(set100.has('B->B'), 'Self-loop B->B appears at 100%');
});

test(SUITE, 'T1.13.6 - Monotonicity and Subset Invariant', () => {
  const grid = [0.0, 0.2, 0.4, 0.6, 0.8, 1.0];
  const nodeSets: Set<string>[] = [];
  const edgeSets: Set<string>[] = [];

  for (const p of grid) {
    const m = loadSampleDatasetSync({ activityPct: p, pathPct: p, smartSliders: true });
    nodeSets.push(new Set(m.nodes.map(n => n.id)));
    edgeSets.push(new Set(m.edges.map(e => e.id)));
  }

  for (let i = 0; i < grid.length - 1; i++) {
    assert(nodeSets[i].size <= nodeSets[i + 1].size, `Node count monotonic at step ${i}`);
    for (const id of nodeSets[i]) {
      assert(nodeSets[i + 1].has(id), `Node set at ${grid[i]} must be subset of node set at ${grid[i + 1]}`);
    }

    assert(edgeSets[i].size <= edgeSets[i + 1].size, `Edge count monotonic at step ${i}`);
    for (const id of edgeSets[i]) {
      assert(edgeSets[i + 1].has(id), `Edge set at ${grid[i]} must be subset of edge set at ${grid[i + 1]}`);
    }
  }
});

test(SUITE, 'T1.13.7 - Non-Finite Input Sanitization Invariant (NaN / ±Inf Fallback)', () => {
  const modelNaN = loadSampleDatasetSync({
    activityPct: NaN,
    pathPct: Infinity,
    smartSliders: true,
  });

  const modelFull = loadSampleDatasetSync({
    activityPct: 1.0,
    pathPct: 1.0,
    smartSliders: true,
  });

  assertEqual(modelNaN.nodes.length, modelFull.nodes.length, 'NaN activityPct falls back to 1.0');
  assertEqual(modelNaN.edges.length, modelFull.edges.length, 'Infinity pathPct falls back to 1.0');
});

test(SUITE, 'T1.13.8 - Guaranteed Primary Connection at Activity 100% and Path 0% Eliminates Isolated Floating Nodes', async () => {
  const model = loadSampleDatasetSync({
    activityPct: 1.0,
    pathPct: 0.0,
    smartSliders: true,
  });

  assertEqual(model.nodes.length, 13, 'All 13 activities visible at activityPct 1.0');
  assert(model.edges.length > 0, 'Must have retained guaranteed primary connection edges');

  const connectedNodes = new Set<string>();
  for (const edge of model.edges) {
    connectedNodes.add(edge.source);
    connectedNodes.add(edge.target);
  }

  for (const node of model.nodes) {
    assert(
      connectedNodes.has(node.id),
      `Visible node '${node.id}' must be connected by at least 1 transition edge (Zero Floating Nodes Invariant)`
    );
  }

  // Also test tauriApi buildProcessModel directly
  const { buildProcessModel: buildTauriModel, parseCsvToEvents: parseTauriEvents, DEFAULT_SAMPLE_CSV } = await import('../../src/services/tauriApi.js');
  const tauriEvents = parseTauriEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const tauriModel = buildTauriModel(tauriEvents, 1.0, 0.0, null, true);

  assertEqual(tauriModel.nodes.length, 13, 'tauriApi model has 13 activities at 1.0');
  const tauriConnected = new Set<string>();
  for (const edge of tauriModel.edges) {
    tauriConnected.add(edge.source);
    tauriConnected.add(edge.target);
  }
  for (const node of tauriModel.nodes) {
    assert(
      tauriConnected.has(node.id),
      `tauriApi visible node '${node.id}' must have at least 1 edge at activityPct 1.0 and pathPct 0.0`
    );
  }
});

test(SUITE, 'T1.13.9 - Multi-Resource Column Ingestion and Delimiter Splitting (Comma, Semicolon, Slash)', () => {
  const csv = `case_id,activity,timestamp,role,handlers
C1,Review,2026-09-01 10:00:00,Senior Officer,Alice; Bob
C1,Approve,2026-09-01 11:00:00,Manager,Charlie/David
C2,Review,2026-09-01 12:00:00,Junior Officer,"Alice, Eve"`;

  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp', ['role', 'handlers']);
  assertEqual(events.length, 3, 'All 3 rows parsed');

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const nds = model.nodeDetails || model.node_details || [];
  const reviewNd = nds.find((n) => n.label === 'Review');
  assert(Boolean(reviewNd), 'Review node detail must exist');

  const resMap = new Map(reviewNd!.resources.map((r) => [r.name, r.count]));
  assertEqual(resMap.get('Alice'), 2, 'Alice contributed to Review twice');
  assertEqual(resMap.get('Bob'), 1, 'Bob contributed to Review once');
  assertEqual(resMap.get('Senior Officer'), 1, 'Senior Officer count');
  assertEqual(resMap.get('Junior Officer'), 1, 'Junior Officer count');
  assertEqual(resMap.get('Eve'), 1, 'Eve contributed to Review once');
});
