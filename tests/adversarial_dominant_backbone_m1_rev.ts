import {
  parseCsvToEvents as parseCsvTauri,
  buildProcessModel as buildModelTauri,
} from '../src/services/tauriApi.js';
import {
  parseCsvToEvents as parseCsvEngine,
  buildProcessModel as buildModelEngine,
} from './harness/engine.js';
import type { EventRecord, ProcessModelResult } from '../src/types/processMining.js';

interface TestCaseResult {
  group: string;
  name: string;
  passed: boolean;
  details?: string;
  durationMs: number;
}

const testResults: TestCaseResult[] = [];

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const aStr = JSON.stringify(actual);
  const eStr = JSON.stringify(expected);
  if (aStr !== eStr) {
    throw new Error(`${msg}: expected ${eStr}, got ${aStr}`);
  }
}

async function runTest(group: string, name: string, fn: () => void | Promise<void>) {
  const start = Date.now();
  try {
    await fn();
    const durationMs = Date.now() - start;
    testResults.push({ group, name, passed: true, durationMs });
    console.log(`  [PASS] [${group}] ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Date.now() - start;
    testResults.push({ group, name, passed: false, details: err.message, durationMs });
    console.error(`  [FAIL] [${group}] ${name} (${durationMs}ms): ${err.message}`);
  }
}

// Pseudo-random generator with fixed seed for determinism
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
  choice<T>(arr: T[]): T {
    return arr[this.nextInt(0, arr.length - 1)];
  }
}

async function runDominantBackboneTestSuite() {
  console.log('========================================================================');
  console.log('EMPIRICAL CHALLENGER: DOMINANT BACKBONE (R1) ADVERSARIAL STRESS SUITE');
  console.log('========================================================================\n');

  // ---------------------------------------------------------------------------
  // GROUP 1: 0% Path Island Test (Zero Disconnected Islands Invariant)
  // ---------------------------------------------------------------------------
  console.log('--- [Group 1: 0% Path Island Test (Zero Disconnected Islands)] ---');

  await runTest('Group 1', 'T1.1 - Canonical Diamond Topology (A -> B|C -> D)', () => {
    // 10 cases of A -> B -> D, 10 cases of A -> C -> D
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
      assert(incident.length >= 1, `Node '${node.id}' must have at least 1 incident edge at 0% path (no island)`);
    }
  });

  await runTest('Group 1', 'T1.2 - Dual / Cascaded Diamond Topology (A -> B|C -> D -> E|F -> G)', () => {
    const events: EventRecord[] = [];
    let t = 1760000000;
    const paths = [
      ['A', 'B', 'D', 'E', 'G'],
      ['A', 'B', 'D', 'F', 'G'],
      ['A', 'C', 'D', 'E', 'G'],
      ['A', 'C', 'D', 'F', 'G'],
    ];

    for (let c = 0; c < 20; c++) {
      const path = paths[c % 4];
      const caseId = `C_${c + 1}`;
      for (let s = 0; s < path.length; s++) {
        events.push({ case_id: caseId, activity: path[s], timestamp: new Date((t + s * 100) * 1000) });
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

  await runTest('Group 1', 'T1.3 - Dead-End Activities with Zero Outbound Transitions', () => {
    // Normal: A -> B -> C -> End (10 cases)
    // DeadEnd 1: A -> B -> DeadEnd1 (5 cases, no further step)
    // DeadEnd 2: A -> B -> DeadEnd2 (5 cases, no further step)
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
    assert(incident1.some(e => e.id === 'B->DeadEnd1'), 'B->DeadEnd1 retained in DFG');
    assert(incident2.some(e => e.id === 'B->DeadEnd2'), 'B->DeadEnd2 retained in DFG');
  });

  await runTest('Group 1', 'T1.4 - Multi-Source and Multi-Sink Disjoint Sub-Processes', () => {
    // Process 1: StartA -> MidA -> EndA (10 cases)
    // Process 2: StartB -> MidB -> EndB (10 cases)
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

  await runTest('Group 1', 'T1.5 - 100 Randomized Complex Topologies (Fuzzing 5-15 Activities, 0 Disconnected Islands)', () => {
    const rng = new SeededRng(987654);
    let totalGraphsEvaluated = 0;
    let totalNodesChecked = 0;
    let totalZeroIslandGraphs = 0;

    for (let g = 0; g < 100; g++) {
      const numActivities = rng.nextInt(5, 12);
      const activities: string[] = [];
      for (let a = 0; a < numActivities; a++) {
        activities.push(`Act_${String.fromCharCode(65 + a)}`);
      }

      // Generate 20-50 cases per graph with random branches
      const numCases = rng.nextInt(20, 50);
      const events: EventRecord[] = [];
      let baseTime = 1760000000 + g * 100000;

      for (let c = 0; c < numCases; c++) {
        const caseId = `CASE_${g}_${c}`;
        const traceLength = rng.nextInt(3, 8);
        let currActIdx = 0; // start at Act_A
        let curTime = baseTime + c * 3600;

        events.push({ case_id: caseId, activity: activities[currActIdx], timestamp: new Date(curTime * 1000) });

        for (let step = 1; step < traceLength; step++) {
          curTime += rng.nextInt(10, 300);
          // 70% forward transition, 20% jump, 10% rework
          const roll = rng.next();
          if (roll < 0.70) {
            currActIdx = Math.min(activities.length - 1, currActIdx + rng.nextInt(1, 2));
          } else if (roll < 0.90) {
            currActIdx = rng.nextInt(currActIdx, activities.length - 1);
          } else {
            // rework
            currActIdx = rng.nextInt(0, currActIdx);
          }
          events.push({ case_id: caseId, activity: activities[currActIdx], timestamp: new Date(curTime * 1000) });
        }
      }

      // Ensure every activity is visited at least once
      const presentActs = new Set(events.map(e => e.activity));
      for (const act of activities) {
        if (!presentActs.has(act)) {
          events.push({ case_id: `FORCED_${g}`, activity: act, timestamp: new Date((baseTime + 9999) * 1000) });
          events.push({ case_id: `FORCED_${g}`, activity: activities[0], timestamp: new Date((baseTime + 10000) * 1000) });
        }
      }

      const model = buildModelTauri(events, 1.0, 0.0, null, true);
      totalGraphsEvaluated++;
      let graphHasIsland = false;

      for (const node of model.nodes) {
        totalNodesChecked++;
        const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
        if (incident.length === 0) {
          graphHasIsland = true;
          throw new Error(`Graph #${g} contains disconnected island node '${node.id}' at 0% path!`);
        }
      }

      if (!graphHasIsland) {
        totalZeroIslandGraphs++;
      }
    }

    assertEqual(totalZeroIslandGraphs, 100, 'All 100 randomized graphs have 0 disconnected islands');
    console.log(`    [Metric] Evaluated ${totalGraphsEvaluated} complex graphs, ${totalNodesChecked} total nodes. Zero islands: 100%`);
  });

  await runTest('Group 1', 'T1.6 - Heterogeneous Start+End Activity Single-Event Traces (Zero Islands Regression)', () => {
    // Regression test for reviewer_m1_rev finding:
    // When an activity appears in a single-event trace [X], it is marked both as a start activity
    // and an end activity. In other traces, [A, X, C], it participates as an intermediate node.
    // Under 100% Activity and 0% Path, node X must retain incident transitions (no disconnected islands).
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
    const modelEngine = buildModelEngine(events, 1.0, 0.0, null, true);

    assertEqual(modelTauri.nodes.length, 4, 'All 4 nodes (A, B, C, X) visible in tauriApi');
    assertEqual(modelEngine.nodes.length, 4, 'All 4 nodes (A, B, C, X) visible in engine');

    for (const node of modelTauri.nodes) {
      const incident = modelTauri.edges.filter(e => e.source === node.id || e.target === node.id);
      assert(incident.length >= 1, `Node '${node.id}' in tauriApi must have >= 1 incident edge (no disconnected island)`);
    }

    for (const node of modelEngine.nodes) {
      const incident = modelEngine.edges.filter(e => e.source === node.id || e.target === node.id);
      assert(incident.length >= 1, `Node '${node.id}' in engine must have >= 1 incident edge (no disconnected island)`);
    }

    const incidentX = modelTauri.edges.filter(e => e.source === 'X' || e.target === 'X');
    assert(incidentX.length >= 1, 'Node X has incident edges');
    assert(incidentX.some(e => e.source === 'X' && e.target === 'C'), 'Dominant outbound X->C retained');
    assert(incidentX.some(e => e.source === 'A' && e.target === 'X'), 'Dominant inbound A->X retained');
  });

  // ---------------------------------------------------------------------------
  // GROUP 2: Majority Rework Retention Invariant at 0% Path
  // ---------------------------------------------------------------------------
  console.log('\n--- [Group 2: Majority Rework Retention at 0% Path] ---');

  await runTest('Group 2', 'T2.1 - 80% Majority Self-Loop Rework (A -> A 80%, A -> B 20%)', () => {
    // 80 occurrences of A -> A, 20 occurrences of A -> B
    const events: EventRecord[] = [];
    let t = 1760000000;
    // 20 cases of: A -> A -> A -> A -> A -> B (5 self loops + 1 forward = 100 loops vs 20 forward)
    // To be precise: exactly 80 A -> A transitions and 20 A -> B transitions:
    // 20 cases of: A -> (repeat 4 times) -> B
    // In each case: A -> A (4 times), A -> B (1 time). Total A->A = 80, A->B = 20.
    for (let c = 1; c <= 20; c++) {
      const caseId = `CASE_${c}`;
      // A (step 0)
      events.push({ case_id: caseId, activity: 'A', timestamp: new Date(t * 1000) });
      for (let loop = 1; loop <= 4; loop++) {
        events.push({ case_id: caseId, activity: 'A', timestamp: new Date((t + loop * 10) * 1000) });
      }
      events.push({ case_id: caseId, activity: 'B', timestamp: new Date((t + 50) * 1000) });
      t += 3600;
    }

    const model = buildModelTauri(events, 1.0, 0.0, null, true);
    const selfLoopA = model.edges.find(e => e.source === 'A' && e.target === 'A');
    assert(selfLoopA !== undefined, 'Self-loop A->A MUST be retained at 0% path because it is the 80% majority!');
    assertEqual(selfLoopA!.frequency, 80, 'A->A frequency is 80');

    // Both A and B must have incident edges
    for (const node of model.nodes) {
      const incident = model.edges.filter(e => e.source === node.id || e.target === node.id);
      assert(incident.length >= 1, `Node '${node.id}' must have incident edge`);
    }
  });

  await runTest('Group 2', 'T2.2 - Multi-Step 75% Majority Rework Cycle (B -> A 75% vs B -> C 25%)', () => {
    // We want B -> A to occur 75 times, and B -> C to occur 25 times.
    // 25 cases of: A -> B -> A -> B -> A -> B -> A -> B -> C
    // In each case:
    // B(1) -> A(2) (1st)
    // B(3) -> A(4) (2nd)
    // B(5) -> A(6) (3rd)
    // B(7) -> C(8) (1st)
    // Total per case: 3 B->A, 1 B->C.
    // Across 25 cases: 75 B->A rework transitions, 25 B->C forward transitions.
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

  await runTest('Group 2', 'T2.3 - Boundary 51% Majority Rework (Retained) vs 49% Minority Forward', () => {
    // 26 cases of A -> A -> A -> End
    // Outbound from A: A -> A (26 * 2 = 52 times), A -> End (26 times)
    // 50 cases of A -> B -> End
    // Outbound from A: A -> B (50 times), B -> End (50 times)
    // Candidates outbound from A:
    // A -> A: frequency 52 (strictly greater than A -> B at 50, and A -> End at 26)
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

  await runTest('Group 2', 'T2.4 - Negative Control: 49% Minority Rework (Dropped at 0% Path)', () => {
    // 26 cases of A -> A -> A -> End (A->A occurs 52 times, A->End occurs 26 times)
    // 54 cases of A -> B -> End (A->B occurs 54 times)
    // Dominant outbound from A should be A -> B (54 times), beating A -> A (52 times).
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
    assert(!hasLoop, 'Minority rework A->A (52 < 54) must NOT be retained at 0% path (A->B is dominant)');
    const hasFwd = model.edges.some(e => e.source === 'A' && e.target === 'B');
    assert(hasFwd, 'Dominant forward A->B (54) must be retained');
  });

  // ---------------------------------------------------------------------------
  // GROUP 3: 50-50 Tie-Breaking Invariant
  // ---------------------------------------------------------------------------
  console.log('\n--- [Group 3: 50-50 Tie-Breaking Invariant] ---');

  await runTest('Group 3', 'T3.1 - Faster Median Lead Time Wins (Forward vs Forward)', () => {
    // Activity A has two candidate forward transitions with identical frequency (50 vs 50):
    // A -> B: 50 cases, each taking 180 seconds
    // A -> C: 50 cases, each taking 30 seconds
    // To ensure B and C have higher inbound from other sources:
    // X -> B (60 cases)
    // Y -> C (60 cases)
    // Thus neither B nor C pulls A->B or A->C as their dominant inbound!
    const events: EventRecord[] = [];
    let t = 1760000000;

    // 50 cases of A -> B (180s)
    for (let i = 1; i <= 50; i++) {
      events.push({ case_id: `AB_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
      events.push({ case_id: `AB_${i}`, activity: 'B', timestamp: new Date((t + 180) * 1000) });
      events.push({ case_id: `AB_${i}`, activity: 'End', timestamp: new Date((t + 200) * 1000) });
      t += 3600;
    }
    // 50 cases of A -> C (30s)
    for (let i = 1; i <= 50; i++) {
      events.push({ case_id: `AC_${i}`, activity: 'A', timestamp: new Date(t * 1000) });
      events.push({ case_id: `AC_${i}`, activity: 'C', timestamp: new Date((t + 30) * 1000) });
      events.push({ case_id: `AC_${i}`, activity: 'End', timestamp: new Date((t + 200) * 1000) });
      t += 3600;
    }
    // 60 cases of X -> B (dominant inbound for B)
    for (let i = 1; i <= 60; i++) {
      events.push({ case_id: `XB_${i}`, activity: 'X', timestamp: new Date(t * 1000) });
      events.push({ case_id: `XB_${i}`, activity: 'B', timestamp: new Date((t + 50) * 1000) });
      events.push({ case_id: `XB_${i}`, activity: 'End', timestamp: new Date((t + 100) * 1000) });
      t += 3600;
    }
    // 60 cases of Y -> C (dominant inbound for C)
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

  await runTest('Group 3', 'T3.2 - Lower Mean Duration Wins when Median is Identical', () => {
    // A -> B: 50 cases with durations: 49 cases of 50s, 1 case of 1000s (median = 50s, mean = 69s)
    // A -> C: 50 cases with durations: 49 cases of 50s, 1 case of 60s (median = 50s, mean = 50.2s)
    // Inbound buffers for B and C:
    // X -> B: 60 cases
    // Y -> C: 60 cases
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

  await runTest('Group 3', 'T3.3 - Forward Transition Beats Self-Loop Rework (Equal Frequency & Duration)', () => {
    // 50 cases: A -> A (self-loop, 10s)
    // 50 cases: A -> B (forward transition, 10s)
    // B has higher inbound from X -> B (60 cases)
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

  await runTest('Group 3', 'T3.4 - Forward Transition Beats Backward Rework Cycle (Equal Frequency & Duration)', () => {
    // Topologies:
    // Variant A (50 cases): Start -> Mid -> Target -> End
    // Variant B (50 cases): Start -> Mid -> Start -> Target -> End
    // In both variants: posMap establishes Start(0), Mid(1), Target(2), End(3).
    // From Mid (pos 1):
    // Candidate 1: forward Mid -> Target (freq 50, duration 10s, rec_score 0)
    // Candidate 2: backward rework Mid -> Start (freq 50, duration 10s, rec_score 1)
    // At 50-50 tie, forward Mid -> Target MUST beat backward rework Mid -> Start!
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
    assertEqual(outFromMid[0].target, 'Target', 'Forward transition Mid->Target must beat backward rework Mid->Start on 50-50 tie');
  });

  await runTest('Group 3', 'T3.5 - Backward Rework Beats Self-Loop (Equal Frequency & Duration)', () => {
    // Sequence order: Start -> A -> B -> End
    // At B: Candidate 1: backward rework B -> A (50 times, 10s, rec score 1)
    // Candidate 2: self loop B -> B (50 times, 10s, rec score 2)
    // B is an intermediate node: Start -> B -> ... -> End
    // A has higher inbound from Start -> A (100 times)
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
    assertEqual(outFromB[0].target, 'A', 'Backward rework B->A (rec score 1) must beat self-loop B->B (rec score 2)');
  });

  await runTest('Group 3', 'T3.6 - Deterministic Edge ID Ascending across 100 Consecutive Runs', () => {
    // A -> B (50 times, 10s) vs A -> C (50 times, 10s).
    // Both are forward transitions, identical durations, identical frequencies.
    // Comparator tier 4: 'A->B'.localeCompare('A->C') < 0 -> 'A->B' must win 100% of the time.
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
  console.log('\n--- [Group 4: TypeScript TauriApi vs Engine Parity] ---');

  await runTest('Group 4', 'T4.1 - 100% Parity across All Topologies between tauriApi.ts and engine.ts', () => {
    // Generate 20 test datasets and ensure model outputs from tauriApi.ts and engine.ts match verbatim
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

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log('\n========================================================================');
  console.log('ADVERSARIAL STRESS SUITE RESULTS SUMMARY');
  console.log('========================================================================');

  const passed = testResults.filter(r => r.passed).length;
  const failed = testResults.filter(r => !r.passed).length;

  console.log(`Total Invariant Checks: ${testResults.length}`);
  console.log(`Passed:                 ${passed}`);
  console.log(`Failed:                 ${failed}`);

  if (failed > 0) {
    console.error('\nFAILED CHECKS:');
    for (const r of testResults.filter(r => !r.passed)) {
      console.error(`  - [${r.group}] ${r.name}: ${r.details}`);
    }
    process.exit(1);
  } else {
    console.log('\nALL DOMINANT BACKBONE ADVERSARIAL STRESS CHECKS PASSED EMPIRICALLY!');
  }
}

runDominantBackboneTestSuite().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
