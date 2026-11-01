/**
 * Tier 1 - Feature 21: Dominant Backbone Algorithm at 0% Path (R1)
 *
 * Verifies:
 * 1. Zero disconnected islands at 100% Activity and 0% Path.
 * 2. Pure START nodes retain dominant outbound; pure END nodes retain dominant inbound.
 * 3. Heterogeneous start/end nodes retain both dominant inbound and outbound.
 * 4. Dominant rework cycles / self-loops retained at 0% Path if majority (>50%).
 * 5. Deterministic 50%-50% tie-breaker (least recursive -> faster median lead time -> edge ID).
 * 6. Parity between TypeScript tauriApi and engine implementations.
 */

import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  parseCsvToEvents as parseCsvTauri,
  buildProcessModel as buildModelTauri,
} from '../../src/services/tauriApi.js';
import {
  buildProcessModel as buildModelEngine,
} from '../harness/engine.js';
import type { EventRecord } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 21: Dominant Backbone Algorithm at 0% Path (R1)';

test(SUITE, 'T1.21.1 - Canonical Diamond Topology: 0% Path retains dominant paths without disconnected islands', () => {
  // Diamond: A -> B -> D (10 cases), A -> C -> D (10 cases)
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 10; i++) {
    events.push({ case_id: `C_B_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C_B_${i}`, activity: 'B', timestamp: new Date((t + 60) * 1000) });
    events.push({ case_id: `C_B_${i}`, activity: 'D', timestamp: new Date((t + 120) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 10; i++) {
    events.push({ case_id: `C_C_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C_C_${i}`, activity: 'C', timestamp: new Date((t + 60) * 1000) });
    events.push({ case_id: `C_C_${i}`, activity: 'D', timestamp: new Date((t + 120) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  assertEqual(model.nodes.length, 4, 'All 4 diamond nodes visible at 100% activity');

  // Verify zero disconnected islands: every visible node has at least 1 incident edge
  for (const node of model.nodes) {
    const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
    assert(incident.length >= 1, `Node '${node.id}' must have at least 1 incident edge at 0% path`);
  }
});

test(SUITE, 'T1.21.2 - Pure START and pure END nodes retain directional dominant transitions', () => {
  // A -> B -> C -> D (all 10 cases)
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 10; i++) {
    events.push({ case_id: `C_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'C', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'D', timestamp: new Date((t + 30) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const startNode = model.nodes.find(n => n.id === 'A')!;
  const endNode = model.nodes.find(n => n.id === 'D')!;

  assertEqual(startNode.is_start, true, 'A is pure start');
  assertEqual(startNode.is_end, false, 'A is not end');
  assertEqual(endNode.is_start, false, 'D is not start');
  assertEqual(endNode.is_end, true, 'D is pure end');

  // Pure start A must have outbound edge
  const aOut = model.edges.filter(e => e.source === 'A');
  assert(aOut.length >= 1, 'Pure start A must retain dominant outbound edge');

  // Pure end D must have inbound edge
  const dIn = model.edges.filter(e => e.target === 'D');
  assert(dIn.length >= 1, 'Pure end D must retain dominant inbound edge');
});

test(SUITE, 'T1.21.3 - Heterogeneous Start/End node retains both dominant inbound and outbound transitions', () => {
  // Process with mixed traces:
  // Case 1-5: A -> B -> C
  // Case 6-10: B -> C -> D
  // Here, B is an intermediate node for Case 1-5, and a start node for Case 6-10.
  // In addition, single-event case where X is both start and end.
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 5; i++) {
    events.push({ case_id: `C1_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C1_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `C1_${i}`, activity: 'C', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 5; i++) {
    events.push({ case_id: `C2_${i}`, activity: 'B', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C2_${i}`, activity: 'C', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `C2_${i}`, activity: 'D', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const bNode = model.nodes.find(n => n.id === 'B')!;
  assertEqual(bNode.is_start, true, 'B is start for C2');

  const bIn = model.edges.filter(e => e.target === 'B');
  const bOut = model.edges.filter(e => e.source === 'B');
  assert(bIn.length >= 1, 'Heterogeneous node B must retain inbound edge from A');
  assert(bOut.length >= 1, 'Heterogeneous node B must retain outbound edge to C');
});

test(SUITE, 'T1.21.4 - Majority rework cycle (>50%) retained at 0% Path; minority rework (<50%) dropped', () => {
  // Activity B: 80% rework self-loop (B -> B), 20% forward (B -> C)
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 10; i++) {
    events.push({ case_id: `C_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    // 4 self-loops per case on B
    events.push({ case_id: `C_${i}`, activity: 'B', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'B', timestamp: new Date((t + 30) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'B', timestamp: new Date((t + 40) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'B', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'C', timestamp: new Date((t + 60) * 1000) });
    t += 3600;
  }
  // B->B occurs 40 times (80%), B->C occurs 10 times (20%)
  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const selfLoop = model.edges.find(e => e.source === 'B' && e.target === 'B');
  assert(selfLoop !== undefined, 'Dominant majority rework self-loop B->B must be retained at 0% path');

  // Negative control: minority rework (<50%) must be dropped at 0% path
  const eventsMinority: EventRecord[] = [];
  t = 1760000000;
  for (let i = 1; i <= 10; i++) {
    eventsMinority.push({ case_id: `CM_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    eventsMinority.push({ case_id: `CM_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    if (i <= 3) {
      // 3 cases have self-loop (30%)
      eventsMinority.push({ case_id: `CM_${i}`, activity: 'B', timestamp: new Date((t + 20) * 1000) });
    }
    eventsMinority.push({ case_id: `CM_${i}`, activity: 'C', timestamp: new Date((t + 30) * 1000) });
    t += 3600;
  }
  const modelMinority = buildModelTauri(eventsMinority, 1.0, 0.0, null, true);
  const minorityLoop = modelMinority.edges.find(e => e.source === 'B' && e.target === 'B');
  assert(minorityLoop === undefined, 'Minority rework (<50%) must be dropped at 0% path');
});

test(SUITE, 'T1.21.5 - Deterministic 50%-50% tie-breaker resolves least recursive then faster lead time', () => {
  // Tie-breaker 1: Forward beats self-loop when frequency is equal
  const events1: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 5; i++) {
    // 5 forward transitions B -> C
    events1.push({ case_id: `C1_${i}`, activity: 'B', timestamp: new Date(t * 1000) });
    events1.push({ case_id: `C1_${i}`, activity: 'C', timestamp: new Date((t + 10) * 1000) });
    // 5 self loops B -> B
    events1.push({ case_id: `C2_${i}`, activity: 'B', timestamp: new Date((t + 100) * 1000) });
    events1.push({ case_id: `C2_${i}`, activity: 'B', timestamp: new Date((t + 110) * 1000) });
    t += 3600;
  }
  const model1 = buildModelTauri(events1, 1.0, 0.0, null, true);
  const bOut1 = model1.edges.filter(e => e.source === 'B');
  assert(bOut1.some(e => e.target === 'C'), 'Forward transition B->C must beat self-loop on 50-50 tie');

  // Tie-breaker 2: Faster median lead time wins between two forward transitions of equal frequency
  const events2: EventRecord[] = [];
  t = 1760000000;
  for (let i = 1; i <= 5; i++) {
    // A -> B: 5 cases, lead time = 10s
    events2.push({ case_id: `CA_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events2.push({ case_id: `CA_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    // A -> C: 5 cases, lead time = 50s
    events2.push({ case_id: `CB_${i}`, activity: 'A', timestamp: new Date((t + 100) * 1000) });
    events2.push({ case_id: `CB_${i}`, activity: 'C', timestamp: new Date((t + 150) * 1000) });
    t += 3600;
  }
  const model2 = buildModelTauri(events2, 1.0, 0.0, null, true);
  const aOut2 = model2.edges.filter(e => e.source === 'A');
  assert(aOut2.some(e => e.target === 'B'), 'Faster median lead time transition A->B must beat slower A->C');
});

test(SUITE, 'T1.21.6 - Parity between tauriApi and engine on Dominant Backbone computation', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 20; i++) {
    events.push({ case_id: `C_${i}`, activity: 'Start', timestamp: new Date(t * 1000) });
    events.push({ case_id: `C_${i}`, activity: i % 2 === 0 ? 'BranchA' : 'BranchB', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: `C_${i}`, activity: 'End', timestamp: new Date((t + 60) * 1000) });
    t += 3600;
  }

  const tauriModel = buildModelTauri(events, 1.0, 0.0, null, true);
  const engineModel = buildModelEngine(events, 1.0, 0.0, null, true);

  assertEqual(tauriModel.nodes.length, engineModel.nodes.length, 'Node count parity');
  assertEqual(tauriModel.edges.length, engineModel.edges.length, 'Edge count parity');

  const tauriEdgeIds = tauriModel.edges.map(e => e.id).sort();
  const engineEdgeIds = engineModel.edges.map(e => e.id).sort();
  assertEqual(tauriEdgeIds, engineEdgeIds, 'Exact edge IDs parity between tauriApi and engine');
});
