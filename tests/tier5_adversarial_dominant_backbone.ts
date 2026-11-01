/**
 * Tier 5 - Adversarial 3: Dominant Backbone (R1) Adversarial Stress Suite
 *
 * Comprehensive stress testing of Dominant Backbone invariants:
 * - Group 1: 0% Path Island Test (Zero Disconnected Islands Invariant across topologies & fuzzing)
 * - Group 2: Majority Rework Retention Invariant at 0% Path (Self-loops, multi-step rework)
 * - Group 3: 50-50 Tie-Breaking Invariant (Recursion score, median duration, mean duration, edge ID)
 * - Group 4: TypeScript TauriApi vs Engine Parity across random topologies
 */

import { test, assert, assertEqual } from './harness/testUtils.js';
import {
  buildProcessModel as buildModelTauri,
} from '../src/services/tauriApi.js';
import {
  buildProcessModel as buildModelEngine,
} from './harness/engine.js';
import type { EventRecord } from '../src/types/processMining.js';

const SUITE_G1 = 'Tier 5 - Adversarial 3: Dominant Backbone 0% Path Island Freedom';
const SUITE_G2 = 'Tier 5 - Adversarial 3: Dominant Backbone Majority Rework Retention';
const SUITE_G3 = 'Tier 5 - Adversarial 3: Dominant Backbone 50-50 Tie-Breaking Invariant';
const SUITE_G4 = 'Tier 5 - Adversarial 3: Dominant Backbone Engine Parity';

// Deterministic seeded RNG
class SeededRng {
  private s: number;
  constructor(seed: number = 424242) {
    this.s = seed % 2147483647;
    if (this.s <= 0) this.s += 2147483646;
  }
  next(): number {
    this.s = (this.s * 16807) % 2147483647;
    return (this.s - 1) / 2147483646;
  }
  nextInt(min: number, max: number): number {
    return Math.floor(min + this.next() * (max - min + 1));
  }
}

// ---------------------------------------------------------------------------
// GROUP 1: 0% Path Island Test (Zero Disconnected Islands)
// ---------------------------------------------------------------------------

test(SUITE_G1, 'T5.3.1.1 - Canonical Diamond Topology (A -> B|C -> D)', () => {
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
  assertEqual(model.nodes.length, 4, 'All 4 diamond nodes visible');

  for (const node of model.nodes) {
    const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
    assert(incident.length >= 1, `Node '${node.id}' must have at least 1 incident edge at 0% path`);
  }
});

test(SUITE_G1, 'T5.3.1.2 - Dual / Cascaded Diamond Topology (A -> B|C -> D -> E|F -> G)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  const paths = [
    ['A', 'B', 'D', 'E', 'G'],
    ['A', 'B', 'D', 'F', 'G'],
    ['A', 'C', 'D', 'E', 'G'],
    ['A', 'C', 'D', 'F', 'G'],
  ];

  for (let c = 0; c < 20; c++) {
    const p = paths[c % 4];
    const caseId = `C_${c + 1}`;
    for (let s = 0; s < p.length; s++) {
      events.push({ case_id: caseId, activity: p[s], timestamp: new Date((t + s * 100) * 1000) });
    }
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  assertEqual(model.nodes.length, 7, 'All 7 cascaded diamond nodes visible');

  for (const node of model.nodes) {
    const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
    assert(incident.length >= 1, `Node '${node.id}' must have incident edge at 0% path`);
  }
});

test(SUITE_G1, 'T5.3.1.3 - Dead-End Activities with Zero Outbound Transitions', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 10; i++) {
    events.push({ case_id: `Norm_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `Norm_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `Norm_${i}`, activity: 'C', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: `Norm_${i}`, activity: 'End', timestamp: new Date((t + 30) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 5; i++) {
    events.push({ case_id: `Dead1_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `Dead1_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `Dead1_${i}`, activity: 'DeadEnd1', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 5; i++) {
    events.push({ case_id: `Dead2_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `Dead2_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `Dead2_${i}`, activity: 'DeadEnd2', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  assertEqual(model.nodes.length, 6, 'All 6 nodes visible (including dead ends)');

  const deadEnd1 = model.nodes.find(n => n.id === 'DeadEnd1')!;
  const deadEnd2 = model.nodes.find(n => n.id === 'DeadEnd2')!;
  assert(deadEnd1 !== undefined, 'DeadEnd1 exists');
  assert(deadEnd2 !== undefined, 'DeadEnd2 exists');

  const incident1 = model.edges.filter(e => e.source === 'DeadEnd1' || e.target === 'DeadEnd1');
  const incident2 = model.edges.filter(e => e.source === 'DeadEnd2' || e.target === 'DeadEnd2');
  assert(incident1.length >= 1, 'DeadEnd1 has at least 1 incident edge (inbound from B)');
  assert(incident2.length >= 1, 'DeadEnd2 has at least 1 incident edge (inbound from B)');
});

test(SUITE_G1, 'T5.3.1.4 - Multi-Source and Multi-Sink Disjoint Sub-Processes', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let i = 1; i <= 10; i++) {
    events.push({ case_id: `P1_${i}`, activity: 'StartA', timestamp: new Date(t * 1000) });
    events.push({ case_id: `P1_${i}`, activity: 'MidA', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `P1_${i}`, activity: 'EndA', timestamp: new Date((t + 100) * 1000) });
    t += 3600;
    events.push({ case_id: `P2_${i}`, activity: 'StartB', timestamp: new Date(t * 1000) });
    events.push({ case_id: `P2_${i}`, activity: 'MidB', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `P2_${i}`, activity: 'EndB', timestamp: new Date((t + 100) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  assertEqual(model.nodes.length, 6, 'All 6 nodes retained across two disjoint sub-processes');

  for (const node of model.nodes) {
    const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
    assert(incident.length >= 1, `Node '${node.id}' in disjoint process must have incident edge`);
  }
});

test(SUITE_G1, 'T5.3.1.5 - 100 Randomized Complex Topologies (Fuzzing 5-15 Activities, 0 Disconnected Islands)', () => {
  const rng = new SeededRng(987654);
  let totalZeroIslandGraphs = 0;

  for (let g = 0; g < 100; g++) {
    const numActivities = rng.nextInt(5, 12);
    const activities: string[] = [];
    for (let a = 0; a < numActivities; a++) {
      activities.push(`Act_${String.fromCharCode(65 + a)}`);
    }

    const numCases = rng.nextInt(20, 50);
    const events: EventRecord[] = [];
    const baseTime = 1760000000 + g * 100000;

    for (let c = 0; c < numCases; c++) {
      const caseId = `CASE_${g}_${c}`;
      const traceLength = rng.nextInt(3, 8);
      let currActIdx = 0;
      let curTime = baseTime + c * 3600;

      events.push({ case_id: caseId, activity: activities[currActIdx], timestamp: new Date(curTime * 1000) });

      for (let step = 1; step < traceLength; step++) {
        curTime += rng.nextInt(10, 300);
        const roll = rng.next();
        if (roll < 0.70) {
          currActIdx = Math.min(activities.length - 1, currActIdx + rng.nextInt(1, 2));
        } else if (roll < 0.90) {
          currActIdx = rng.nextInt(currActIdx, activities.length - 1);
        } else {
          currActIdx = rng.nextInt(0, currActIdx);
        }
        events.push({ case_id: caseId, activity: activities[currActIdx], timestamp: new Date(curTime * 1000) });
      }
    }

    const presentActs = new Set(events.map(e => e.activity));
    for (const act of activities) {
      if (!presentActs.has(act)) {
        events.push({ case_id: `FORCED_${g}`, activity: act, timestamp: new Date((baseTime + 9999) * 1000) });
        events.push({ case_id: `FORCED_${g}`, activity: activities[0], timestamp: new Date((baseTime + 10000) * 1000) });
      }
    }

    const model = buildModelTauri(events, 1.0, 0.0, null, true);
    let graphHasIsland = false;

    for (const node of model.nodes) {
      const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
      if (incident.length === 0) {
        graphHasIsland = true;
        break;
      }
    }

    if (!graphHasIsland) {
      totalZeroIslandGraphs++;
    }
  }

  assertEqual(totalZeroIslandGraphs, 100, 'All 100 randomized graphs have 0 disconnected islands');
});

test(SUITE_G1, 'T5.3.1.6 - Heterogeneous Start+End Activity Single-Event Traces (Zero Islands Regression)', () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'X', timestamp: new Date(1760000000 * 1000) },
    { case_id: 'C2', activity: 'A', timestamp: new Date(1760003600 * 1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(1760003660 * 1000) },
    { case_id: 'C2', activity: 'C', timestamp: new Date(1760003720 * 1000) },
    { case_id: 'C3', activity: 'A', timestamp: new Date(1760007200 * 1000) },
    { case_id: 'C3', activity: 'B', timestamp: new Date(1760007260 * 1000) },
    { case_id: 'C3', activity: 'C', timestamp: new Date(1760007320 * 1000) },
    { case_id: 'C4', activity: 'A', timestamp: new Date(1760010800 * 1000) },
    { case_id: 'C4', activity: 'X', timestamp: new Date(1760010860 * 1000) },
    { case_id: 'C4', activity: 'C', timestamp: new Date(1760010920 * 1000) },
  ];

  const modelTauri = buildModelTauri(events, 1.0, 0.0, null, true);
  assertEqual(modelTauri.nodes.length, 4, 'All 4 nodes (A, B, C, X) visible');

  for (const node of modelTauri.nodes) {
    const incident = modelTauri.edges.filter(e => e.source === node.id || e.target === node.id);
    assert(incident.length >= 1, `Node '${node.id}' must have >= 1 incident edge (no disconnected island)`);
  }

  const incidentX = modelTauri.edges.filter(e => e.source === 'X' || e.target === 'X');
  assert(incidentX.some(e => e.source === 'X' && e.target === 'C'), 'Dominant outbound X->C retained');
  assert(incidentX.some(e => e.source === 'A' && e.target === 'X'), 'Dominant inbound A->X retained');
});

// ---------------------------------------------------------------------------
// GROUP 2: Majority Rework Retention Invariant at 0% Path
// ---------------------------------------------------------------------------

test(SUITE_G2, 'T5.3.2.1 - 80% Majority Self-Loop Rework (A -> A 80%, A -> B 20%)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let c = 1; c <= 20; c++) {
    const caseId = `CASE_${c}`;
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
    for (let loop = 1; loop <= 4; loop++) {
      events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + loop * 10) * 1000) });
    }
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 50) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const selfLoopA = model.edges.find(e => e.source === 'A' && e.target === 'A');
  assert(selfLoopA !== undefined, 'Self-loop A->A MUST be retained at 0% path (80% majority)');
  assertEqual(selfLoopA!.frequency, 80, 'A->A frequency is 80');
});

test(SUITE_G2, 'T5.3.2.2 - Multi-Step 75% Majority Rework Cycle (B -> A 75% vs B -> C 25%)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let c = 1; c <= 25; c++) {
    const caseId = `CYCLE_${c}`;
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 30) * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 40) * 1000) });
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 60) * 1000) });
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 70) * 1000) });
    events.push({ case_id: caseId, activity: 'C', timestamp: new Date((t + 80) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const reworkEdge = model.edges.find(e => e.source === 'B' && e.target === 'A');
  assert(reworkEdge !== undefined, 'Rework cycle B->A must be retained at 0% path (75% majority)');
  assertEqual(reworkEdge!.frequency, 75, 'B->A frequency is 75');
});

test(SUITE_G2, 'T5.3.2.3 - Boundary 51% Majority Rework (Retained) vs 49% Minority Forward', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let c = 1; c <= 26; c++) {
    const caseId = `REW_${c}`;
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: caseId, activity: 'End', timestamp: new Date((t + 30) * 1000) });
    t += 3600;
  }
  for (let c = 1; c <= 50; c++) {
    const caseId = `FWD_${c}`;
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: caseId, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const hasLoop = model.edges.some(e => e.source === 'A' && e.target === 'A');
  assert(hasLoop, 'Majority rework A->A (freq 52 vs 50) MUST be retained at 0% path');
});

test(SUITE_G2, 'T5.3.2.4 - Negative Control: 49% Minority Rework (Dropped at 0% Path)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;
  for (let c = 1; c <= 26; c++) {
    const caseId = `REW_${c}`;
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: caseId, activity: 'End', timestamp: new Date((t + 30) * 1000) });
    t += 3600;
  }
  for (let c = 1; c <= 54; c++) {
    const caseId = `FWD_${c}`;
    events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: caseId, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const hasLoop = model.edges.some(e => e.source === 'A' && e.target === 'A');
  assert(!hasLoop, 'Minority rework A->A (52 < 54) must NOT be retained at 0% path');
  const hasFwd = model.edges.some(e => e.source === 'A' && e.target === 'B');
  assert(hasFwd, 'Dominant forward A->B (54) must be retained');
});

// ---------------------------------------------------------------------------
// GROUP 3: 50-50 Tie-Breaking Invariant
// ---------------------------------------------------------------------------

test(SUITE_G3, 'T5.3.3.1 - Faster Median Lead Time Wins (Forward vs Forward)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;

  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `AB_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `AB_${i}`, activity: 'B', timestamp: new Date((t + 180) * 1000) });
    events.push({ case_id: `AB_${i}`, activity: 'End', timestamp: new Date((t + 200) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `AC_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `AC_${i}`, activity: 'C', timestamp: new Date((t + 30) * 1000) });
    events.push({ case_id: `AC_${i}`, activity: 'End', timestamp: new Date((t + 200) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `XB_${i}`, activity: 'X', timestamp: new Date(t * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'B', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'End', timestamp: new Date((t + 100) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `YC_${i}`, activity: 'Y', timestamp: new Date(t * 1000) });
    events.push({ case_id: `YC_${i}`, activity: 'C', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `YC_${i}`, activity: 'End', timestamp: new Date((t + 100) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const outFromA = model.edges.filter(e => e.source === 'A');

  assertEqual(outFromA.length, 1, 'Exactly 1 dominant outbound transition from A retained');
  assertEqual(outFromA[0].target, 'C', 'Faster lead time A->C (30s) must win over slower A->B (180s)');
});

test(SUITE_G3, 'T5.3.3.2 - Lower Mean Duration Wins when Median is Identical', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;

  for (let i = 1; i <= 50; i++) {
    const dur = i === 50 ? 1000 : 50;
    events.push({ case_id: `AB_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `AB_${i}`, activity: 'B', timestamp: new Date((t + dur) * 1000) });
    events.push({ case_id: `AB_${i}`, activity: 'End', timestamp: new Date((t + dur + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    const dur = i === 50 ? 60 : 50;
    events.push({ case_id: `AC_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `AC_${i}`, activity: 'C', timestamp: new Date((t + dur) * 1000) });
    events.push({ case_id: `AC_${i}`, activity: 'End', timestamp: new Date((t + dur + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `XB_${i}`, activity: 'X', timestamp: new Date(t * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'B', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'End', timestamp: new Date((t + 100) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `YC_${i}`, activity: 'Y', timestamp: new Date(t * 1000) });
    events.push({ case_id: `YC_${i}`, activity: 'C', timestamp: new Date((t + 50) * 1000) });
    events.push({ case_id: `YC_${i}`, activity: 'End', timestamp: new Date((t + 100) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const outFromA = model.edges.filter(e => e.source === 'A');

  assertEqual(outFromA.length, 1, 'Exactly 1 dominant outbound transition from A retained');
  assertEqual(outFromA[0].target, 'C', 'Lower mean duration A->C must win tie over higher mean A->B');
});

test(SUITE_G3, 'T5.3.3.3 - Forward Transition Beats Self-Loop Rework (Equal Frequency & Duration)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;

  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `Loop_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `Loop_${i}`, activity: 'A', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `Loop_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `Fwd_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `Fwd_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `Fwd_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `XB_${i}`, activity: 'X', timestamp: new Date(t * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const outFromA = model.edges.filter(e => e.source === 'A');

  assertEqual(outFromA.length, 1, 'Only dominant transition from A retained');
  assertEqual(outFromA[0].target, 'B', 'Forward transition A->B must beat self-loop A->A on 50-50 tie');
});

test(SUITE_G3, 'T5.3.3.4 - Forward Transition Beats Backward Rework Cycle (Equal Frequency & Duration)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;

  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `CaseA_${i}`, activity: 'Start', timestamp: new Date(t * 1000) });
    events.push({ case_id: `CaseA_${i}`, activity: 'Mid', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `CaseA_${i}`, activity: 'Target', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: `CaseA_${i}`, activity: 'End', timestamp: new Date((t + 30) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `CaseB_${i}`, activity: 'Start', timestamp: new Date(t * 1000) });
    events.push({ case_id: `CaseB_${i}`, activity: 'Mid', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `CaseB_${i}`, activity: 'Start', timestamp: new Date((t + 20) * 1000) });
    events.push({ case_id: `CaseB_${i}`, activity: 'Target', timestamp: new Date((t + 30) * 1000) });
    events.push({ case_id: `CaseB_${i}`, activity: 'End', timestamp: new Date((t + 40) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const outFromMid = model.edges.filter(e => e.source === 'Mid');

  assertEqual(outFromMid.length, 1, 'Only dominant outbound from Mid retained');
  assertEqual(outFromMid[0].target, 'Target', 'Forward transition Mid->Target must beat backward rework Mid->Start');
});

test(SUITE_G3, 'T5.3.3.5 - Backward Rework Beats Self-Loop (Equal Frequency & Duration)', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;

  for (let i = 1; i <= 100; i++) {
    events.push({ case_id: `Init_${i}`, activity: 'Start', timestamp: new Date(t * 1000) });
    events.push({ case_id: `Init_${i}`, activity: 'A', timestamp: new Date((t + 5) * 1000) });
    events.push({ case_id: `Init_${i}`, activity: 'End', timestamp: new Date((t + 10) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `RewBA_${i}`, activity: 'Start', timestamp: new Date(t * 1000) });
    events.push({ case_id: `RewBA_${i}`, activity: 'B', timestamp: new Date((t + 5) * 1000) });
    events.push({ case_id: `RewBA_${i}`, activity: 'A', timestamp: new Date((t + 15) * 1000) });
    events.push({ case_id: `RewBA_${i}`, activity: 'End', timestamp: new Date((t + 25) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `LoopBB_${i}`, activity: 'Start', timestamp: new Date(t * 1000) });
    events.push({ case_id: `LoopBB_${i}`, activity: 'B', timestamp: new Date((t + 5) * 1000) });
    events.push({ case_id: `LoopBB_${i}`, activity: 'B', timestamp: new Date((t + 15) * 1000) });
    events.push({ case_id: `LoopBB_${i}`, activity: 'End', timestamp: new Date((t + 25) * 1000) });
    t += 3600;
  }

  const model = buildModelTauri(events, 1.0, 0.0, null, true);
  const outFromB = model.edges.filter(e => e.source === 'B');

  assertEqual(outFromB.length, 1, 'Only dominant outbound from B retained');
  assertEqual(outFromB[0].target, 'A', 'Backward rework B->A must beat self-loop B->B');
});

test(SUITE_G3, 'T5.3.3.6 - Deterministic Edge ID Ascending across 100 Consecutive Runs', () => {
  const events: EventRecord[] = [];
  let t = 1760000000;

  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `AB_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `AB_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `AB_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 50; i++) {
    events.push({ case_id: `AC_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
    events.push({ case_id: `AC_${i}`, activity: 'C', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `AC_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `XB_${i}`, activity: 'X', timestamp: new Date(t * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'B', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `XB_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }
  for (let i = 1; i <= 60; i++) {
    events.push({ case_id: `YC_${i}`, activity: 'Y', timestamp: new Date(t * 1000) });
    events.push({ case_id: `YC_${i}`, activity: 'C', timestamp: new Date((t + 10) * 1000) });
    events.push({ case_id: `YC_${i}`, activity: 'End', timestamp: new Date((t + 20) * 1000) });
    t += 3600;
  }

  for (let run = 1; run <= 100; run++) {
    const model = buildModelTauri(events, 1.0, 0.0, null, true);
    const outFromA = model.edges.filter(e => e.source === 'A');
    assertEqual(outFromA.length, 1, `Run ${run}: Exactly 1 dominant outbound`);
    assertEqual(outFromA[0].target, 'B', `Run ${run}: A->B must consistently win tie-breaker`);
  }
});

// ---------------------------------------------------------------------------
// GROUP 4: TypeScript TauriApi vs Engine Parity
// ---------------------------------------------------------------------------

test(SUITE_G4, 'T5.3.4.1 - 100% Parity across All Topologies between tauriApi.ts and engine.ts', () => {
  const rng = new SeededRng(12345);
  for (let i = 0; i < 20; i++) {
    const events: EventRecord[] = [];
    let t = 1760000000;
    for (let c = 0; c < 15; c++) {
      const caseId = `CASE_${c}`;
      const acts = ['Start', 'Step1', 'Step2', 'End'];
      for (const act of acts) {
        events.push({ case_id: caseId, activity: act, timestamp: new Date((t + rng.nextInt(1, 100)) * 1000) });
      }
      t += 3600;
    }

    const m1 = buildModelTauri(events, 1.0, 0.0, null, true);
    const m2 = buildModelEngine(events, 1.0, 0.0, null, true);

    assertEqual(m1.nodes.length, m2.nodes.length, `Iteration ${i}: Node count parity`);
    assertEqual(m1.edges.length, m2.edges.length, `Iteration ${i}: Edge count parity`);

    const edgeSet1 = new Set(m1.edges.map(e => e.id));
    const edgeSet2 = new Set(m2.edges.map(e => e.id));
    assertEqual(edgeSet1, edgeSet2, `Iteration ${i}: Edge IDs set parity`);
  }
});
