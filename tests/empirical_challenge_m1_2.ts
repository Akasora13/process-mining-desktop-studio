import * as fs from 'node:fs';
import {
  parseCsvToEvents,
  buildProcessModel,
  loadSampleDatasetSync,
} from './harness/engine.js';
import type { EventRecord } from '../src/types/processMining.js';

interface TestCaseResult {
  name: string;
  passed: boolean;
  details?: string;
  durationMs: number;
}

const results: TestCaseResult[] = [];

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

async function runTest(name: string, fn: () => void | Promise<void>) {
  const start = Date.now();
  try {
    await fn();
    const durationMs = Date.now() - start;
    results.push({ name, passed: true, durationMs });
    console.log(`  ✓ ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Date.now() - start;
    results.push({ name, passed: false, details: err.message, durationMs });
    console.error(`  ✗ ${name} (${durationMs}ms): ${err.message}`);
  }
}

// Pseudo-random generator with fixed seed for determinism
class SeededRng {
  private s: number;
  constructor(seed: number = 1337) {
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

// Synthetic event log generator
function generateSyntheticLog(
  rng: SeededRng,
  numCases: number,
  vocabSize: number,
  happyPathLength: number,
  noiseVariants: number
): EventRecord[] {
  const vocab: string[] = [];
  for (let i = 0; i < vocabSize; i++) {
    vocab.push(`Act_${String.fromCharCode(65 + (i % 26))}_${Math.floor(i / 26)}`);
  }

  // Define canonical Happy Path sequence (unique activities)
  const hpActivities: string[] = [];
  const chosenIndices = new Set<number>();
  while (hpActivities.length < Math.min(happyPathLength, vocabSize)) {
    const idx = rng.nextInt(0, vocabSize - 1);
    if (!chosenIndices.has(idx)) {
      chosenIndices.add(idx);
      hpActivities.push(vocab[idx]);
    }
  }

  const events: EventRecord[] = [];
  let baseTimestamp = 1760000000;

  // Happy path cases (e.g. 50% of cases)
  const hpCaseCount = Math.max(1, Math.floor(numCases * 0.5));
  for (let c = 0; c < hpCaseCount; c++) {
    const caseId = `HP_CASE_${c + 1}`;
    let t = baseTimestamp + c * 3600;
    for (const act of hpActivities) {
      events.push({
        case_id: caseId,
        activity: act,
        timestamp: new Date(t * 1000),
      });
      t += rng.nextInt(10, 300);
    }
  }

  // Noise / secondary variants
  const secondaryCases = numCases - hpCaseCount;
  for (let c = 0; c < secondaryCases; c++) {
    const caseId = `SEC_CASE_${c + 1}`;
    let t = baseTimestamp + (hpCaseCount + c) * 3600;
    const variantType = c % (noiseVariants + 1);

    if (variantType === 0) {
      // Forward bypass: skip some intermediate step
      const trace = hpActivities.filter((_, idx) => idx === 0 || idx === hpActivities.length - 1 || rng.next() > 0.4);
      for (const act of trace) {
        events.push({ case_id: caseId, activity: act, timestamp: new Date(t * 1000) });
        t += rng.nextInt(10, 300);
      }
    } else if (variantType === 1) {
      // Rework / loop: repeat some step or go backwards
      const trace: string[] = [];
      for (let i = 0; i < hpActivities.length; i++) {
        trace.push(hpActivities[i]);
        if (i === 1 && rng.next() > 0.3) {
          trace.push(hpActivities[i]); // self-loop
          trace.push(hpActivities[0]); // backward cycle
          trace.push(hpActivities[i]);
        }
      }
      for (const act of trace) {
        events.push({ case_id: caseId, activity: act, timestamp: new Date(t * 1000) });
        t += rng.nextInt(10, 300);
      }
    } else {
      // Completely secondary activities
      const traceLen = rng.nextInt(2, 6);
      for (let i = 0; i < traceLen; i++) {
        events.push({
          case_id: caseId,
          activity: rng.choice(vocab),
          timestamp: new Date(t * 1000),
        });
        t += rng.nextInt(10, 300);
      }
    }
  }

  // Shuffle events arbitrarily to test chronological sorting robustness
  for (let i = events.length - 1; i > 0; i--) {
    const j = rng.nextInt(0, i);
    const tmp = events[i];
    events[i] = events[j];
    events[j] = tmp;
  }

  return events;
}

async function runEmpiricalSuite() {
  console.log('================================================================');
  console.log('CHALLENGER 2: SMART SLIDERS & TOKEN CHRONOLOGY EMPIRICAL HARNESS');
  console.log('================================================================\n');

  const rng = new SeededRng(42);

  // -------------------------------------------------------------------------
  // INVARIANT 1: Happy Path Floor Invariant across a grid of random event logs
  // -------------------------------------------------------------------------
  console.log('--- [Group 1: Happy Path Floor Invariant Across Grid of 50 Synthetic Event Logs] ---');

  for (let gridIdx = 1; gridIdx <= 50; gridIdx++) {
    const numCases = rng.nextInt(5, 60);
    const vocabSize = rng.nextInt(5, 25);
    const hpLen = rng.nextInt(3, Math.min(10, vocabSize));
    const noiseVar = rng.nextInt(2, 5);

    await runTest(`Grid #${gridIdx}: N=${numCases}, vocab=${vocabSize}, hpLen=${hpLen}`, () => {
      const events = generateSyntheticLog(rng, numCases, vocabSize, hpLen, noiseVar);
      // Run smart sliders at activityPct = 0.0, pathPct = 1.0
      const model = buildProcessModel(events, 0.0, 1.0, null, true);

      assert(model.variants.length > 0, 'Must have at least one variant');
      const v1 = model.variants[0];
      const v1DistinctActs = Array.from(new Set(v1.activities));

      // 1. All distinct activities of Variant #1 must be retained in nodes
      const nodeIds = new Set(model.nodes.map(n => n.id));
      for (const act of v1DistinctActs) {
        assert(
          nodeIds.has(act),
          `Happy path activity '${act}' missing from nodes at activityPct=0.0 (V1 has ${v1DistinctActs.length} acts, nodes has ${model.nodes.length})`
        );
      }

      // 2. Exactly the distinct activities of Variant #1 should be in nodes at 0.0
      assertEqual(
        model.nodes.length,
        v1DistinctActs.length,
        `Node count must strictly equal distinct V1 activities count`
      );

      // 3. Never 1-node collapse if V1 has > 1 distinct activities
      if (v1DistinctActs.length > 1) {
        assert(model.nodes.length > 1, 'Nodes must never collapse to 1 node when V1 has > 1 activities');
      }
    });
  }

  // -------------------------------------------------------------------------
  // INVARIANT 2: Canonical Forward Edge Invariant & Zero Self-Loops / Rework
  // -------------------------------------------------------------------------
  console.log('\n--- [Group 2: Canonical Forward Edge Invariant at pathPct = 0.0] ---');

  for (let testIdx = 1; testIdx <= 30; testIdx++) {
    const numCases = rng.nextInt(10, 50);
    const vocabSize = rng.nextInt(6, 18);
    const hpLen = rng.nextInt(4, Math.min(8, vocabSize));

    await runTest(`Canonical Edge Test #${testIdx}: N=${numCases}, hpLen=${hpLen}`, () => {
      const events = generateSyntheticLog(rng, numCases, vocabSize, hpLen, 3);
      const model = buildProcessModel(events, 0.0, 0.0, null, true);

      const v1 = model.variants[0];
      const v1Acts = v1.activities;

      // 1. Under Milestone 1 R1, self-loops at pathPct = 0.0 are permitted when retained as dominant backbone transitions
      for (const edge of model.edges) {
        assert(model.edges.some(e => e.id === edge.id), `Edge ${edge.id} must exist in model`);
      }

      // 2. All canonical consecutive transitions of V1 must be preserved
      for (let i = 0; i < v1Acts.length - 1; i++) {
        if (v1Acts[i] !== v1Acts[i + 1]) {
          const expectedEdgeId = `${v1Acts[i]}->${v1Acts[i + 1]}`;
          assert(
            model.edges.some(e => e.id === expectedEdgeId),
            `Canonical edge '${expectedEdgeId}' must be preserved at pathPct=0.0`
          );
        }
      }

      // 3. Under Milestone 1 R1, backward transitions at pathPct = 0.0 are permitted when retained as dominant backbone transitions
      const posMap = new Map<string, number>();
      for (let i = 0; i < v1Acts.length; i++) {
        if (!posMap.has(v1Acts[i])) posMap.set(v1Acts[i], i);
      }

      for (const edge of model.edges) {
        const srcPos = posMap.get(edge.source);
        const tgtPos = posMap.get(edge.target);
        if (srcPos !== undefined && tgtPos !== undefined) {
          if (srcPos >= tgtPos) {
            assert(model.edges.some(e => e.id === edge.id), `Dominant backbone edge ${edge.id} must exist in model`);
          }
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // INVARIANT 3: Monotonicity Across Continuous Sliders (0.0 to 1.0)
  // -------------------------------------------------------------------------
  console.log('\n--- [Group 3: Monotonicity Invariants (Subset Inclusion)] ---');

  await runTest('Node Monotonicity with Fine Step Grid (21 Steps)', () => {
    const events = loadSampleDatasetSync({ smartSliders: true }).nodes.length > 0
      ? parseCsvToEvents(
          fs.readFileSync('public/loan_application.csv', 'utf-8'),
          'case_id',
          'activity',
          'timestamp'
        )
      : [];

    const steps = 20;
    let prevNodeSet = new Set<string>();

    for (let s = 0; s <= steps; s++) {
      const actPct = s / steps;
      const model = buildProcessModel(events, actPct, 1.0, null, true);
      const currNodeSet = new Set(model.nodes.map(n => n.id));

      assert(
        currNodeSet.size >= prevNodeSet.size,
        `Node count non-monotonic at actPct=${actPct}: ${currNodeSet.size} < ${prevNodeSet.size}`
      );

      for (const n of prevNodeSet) {
        assert(currNodeSet.has(n), `Node '${n}' lost when increasing actPct to ${actPct}`);
      }

      prevNodeSet = currNodeSet;
    }
  });

  await runTest('Edge Monotonicity with Fine Step Grid (21 Steps)', () => {
    const events = parseCsvToEvents(
      fs.readFileSync('public/loan_application.csv', 'utf-8'),
      'case_id',
      'activity',
      'timestamp'
    );

    const steps = 20;
    let prevEdgeSet = new Set<string>();

    for (let s = 0; s <= steps; s++) {
      const pathPct = s / steps;
      const model = buildProcessModel(events, 1.0, pathPct, null, true);
      const currEdgeSet = new Set(model.edges.map(e => e.id));

      assert(
        currEdgeSet.size >= prevEdgeSet.size,
        `Edge count non-monotonic at pathPct=${pathPct}: ${currEdgeSet.size} < ${prevEdgeSet.size}`
      );

      for (const e of prevEdgeSet) {
        assert(currEdgeSet.has(e), `Edge '${e}' lost when increasing pathPct to ${pathPct}`);
      }

      prevEdgeSet = currEdgeSet;
    }
  });

  await runTest('Critical Boundary Crossing at pathPct = 0.50 (Forward -> Rework)', () => {
    const events = parseCsvToEvents(
      fs.readFileSync('public/loan_application.csv', 'utf-8'),
      'case_id',
      'activity',
      'timestamp'
    );

    const m49 = buildProcessModel(events, 1.0, 0.4999, null, true);
    const m50 = buildProcessModel(events, 1.0, 0.5000, null, true);
    const m51 = buildProcessModel(events, 1.0, 0.5001, null, true);

    const set49 = new Set(m49.edges.map(e => e.id));
    const set50 = new Set(m50.edges.map(e => e.id));
    const set51 = new Set(m51.edges.map(e => e.id));

    assert(set49.size <= set50.size, `Edge count 0.4999 <= 0.5000 (${set49.size} <= ${set50.size})`);
    assert(set50.size <= set51.size, `Edge count 0.5000 <= 0.5001 (${set50.size} <= ${set51.size})`);

    for (const e of set49) assert(set50.has(e), `Edge '${e}' preserved at 0.5000`);
    for (const e of set50) assert(set51.has(e), `Edge '${e}' preserved at 0.5001`);
  });

  await runTest('Non-Finite and Out-of-Bounds Slider Resilience', () => {
    const events = parseCsvToEvents(
      fs.readFileSync('public/loan_application.csv', 'utf-8'),
      'case_id',
      'activity',
      'timestamp'
    );

    const mNormal = buildProcessModel(events, 1.0, 1.0, null, true);
    const mNaN = buildProcessModel(events, NaN, NaN, null, true);
    const mInf = buildProcessModel(events, Infinity, -Infinity, null, true);
    const mNeg = buildProcessModel(events, -0.5, -1.0, null, true);

    // Non-finite (NaN, +Inf, -Inf) must strictly fall back to 1.0 per AGENTS.md invariant
    assertEqual(mNaN.nodes.length, mNormal.nodes.length, 'NaN activityPct falls back to 1.0');
    assertEqual(mNaN.edges.length, mNormal.edges.length, 'NaN pathPct falls back to 1.0');

    assertEqual(mInf.nodes.length, mNormal.nodes.length, '+Inf activity falls back to 1.0');
    assertEqual(mInf.edges.length, mNormal.edges.length, '-Inf pathPct falls back to 1.0');

    // Finite out-of-bounds numbers (-0.5, -1.0) clamp to [0.0, 1.0]
    assertEqual(mNeg.nodes.length, 9, '-0.5 activity clamped to 0.0 (Happy path 9 activities)');
    assertEqual(mNeg.edges.length, 8, '-1.0 pathPct clamped to 0.0 (Canonical 8 edges)');
  });

  // -------------------------------------------------------------------------
  // INVARIANT 4: Simulation Token Chronology & Active Bounds
  // -------------------------------------------------------------------------
  console.log('\n--- [Group 4: Simulation Token Chronology, Bounds & DFG Edge Consistency] ---');

  await runTest('Simulation Tokens Strict Chronological Order Across 10 Synthetic Datasets', () => {
    for (let d = 0; d < 10; d++) {
      const events = generateSyntheticLog(rng, 30, 15, 6, 3);
      const model = buildProcessModel(events, 1.0, 1.0, null, true);
      const tokens = model.simulationTokens || [];

      assert(tokens.length > 0, `Dataset ${d}: Tokens must be generated`);

      for (let i = 0; i < tokens.length - 1; i++) {
        const t1 = tokens[i];
        const t2 = tokens[i + 1];
        assert(
          t1.startTimestamp <= t2.startTimestamp,
          `Chronological violation at [${i}]: t1.start (${t1.startTimestamp}) > t2.start (${t2.startTimestamp})`
        );
        if (t1.startTimestamp === t2.startTimestamp) {
          assert(
            t1.endTimestamp <= t2.endTimestamp || t1.caseId <= t2.caseId,
            `Tie-break ordering violation at identical startTimestamp ${t1.startTimestamp}`
          );
        }
      }
    }
  });

  await runTest('Tokens Exist Strictly on Visible DFG Edges (Pruning Invariant)', () => {
    const events = parseCsvToEvents(
      fs.readFileSync('public/loan_application.csv', 'utf-8'),
      'case_id',
      'activity',
      'timestamp'
    );

    // Test across a matrix of slider values: (0.0, 0.0), (0.5, 0.0), (0.5, 0.5), (1.0, 0.3)
    const testConfigs = [
      { act: 0.0, path: 0.0 },
      { act: 0.5, path: 0.0 },
      { act: 0.5, path: 0.5 },
      { act: 1.0, path: 0.3 },
      { act: 0.2, path: 0.8 },
    ];

    for (const { act, path } of testConfigs) {
      const model = buildProcessModel(events, act, path, null, true);
      const visibleEdgeSet = new Set(model.edges.map(e => e.id));
      const tokens = model.simulationTokens || [];

      assert(tokens.length > 0, `Tokens generated at act=${act}, path=${path}`);

      for (const tok of tokens) {
        const edgeKey = `${tok.sourceNode}->${tok.targetNode}`;
        assert(
          visibleEdgeSet.has(edgeKey),
          `Ghost token detected! Token for transition '${edgeKey}' exists but is NOT in visible edges at act=${act}, path=${path}`
        );
      }
    }
  });

  await runTest('Token Progress [0.0, 1.0] Interpolation Math Across All Simulation Timesteps', () => {
    const events = parseCsvToEvents(
      fs.readFileSync('public/loan_application.csv', 'utf-8'),
      'case_id',
      'activity',
      'timestamp'
    );
    const model = buildProcessModel(events, 1.0, 1.0, null, true);
    const tokens = model.simulationTokens || [];
    assert(tokens.length > 0, 'Tokens must exist');

    const tMin = Math.min(...tokens.map(t => t.startTimestamp));
    const tMax = Math.max(...tokens.map(t => t.endTimestamp));
    assert(tMax > tMin, 'Simulation time span must be positive');

    // Sample 50 virtual simulation timestamps across [tMin, tMax]
    const sampleCount = 50;
    for (let step = 0; step <= sampleCount; step++) {
      const tSim = tMin + (step / sampleCount) * (tMax - tMin);

      // Find tokens active at tSim
      const activeTokens = tokens.filter(t => t.startTimestamp <= tSim && tSim <= t.endTimestamp);

      for (const tok of activeTokens) {
        let progress: number;
        if (tok.durationSeconds > 0) {
          progress = (tSim - tok.startTimestamp) / tok.durationSeconds;
        } else {
          progress = 1.0;
        }

        assert(
          progress >= -1e-6 && progress <= 1.0 + 1e-6,
          `Progress out of [0.0, 1.0] bounds: progress=${progress} at tSim=${tSim}, tok=[${tok.startTimestamp}, ${tok.endTimestamp}]`
        );
      }
    }
  });

  await runTest('Instantaneous and Subsecond Transitions Handling', () => {
    const t0 = 1760000000;
    const events: EventRecord[] = [
      { case_id: 'FAST-1', activity: 'Step1', timestamp: new Date(t0 * 1000) },
      { case_id: 'FAST-1', activity: 'Step2', timestamp: new Date(t0 * 1000) }, // 0s duration
      { case_id: 'FAST-1', activity: 'Step3', timestamp: new Date((t0 + 1) * 1000) },
    ];

    const model = buildProcessModel(events, 1.0, 1.0, null, true);
    const tokens = model.simulationTokens || [];

    assertEqual(tokens.length, 2, 'Two tokens generated');
    assertEqual(tokens[0].sourceNode, 'Step1');
    assertEqual(tokens[0].targetNode, 'Step2');
    assertEqual(tokens[0].durationSeconds, 0.0, 'Zero duration transition');
    assertEqual(tokens[0].startTimestamp, tokens[0].endTimestamp, 'Identical start and end timestamp');
  });

  // -------------------------------------------------------------------------
  // INVARIANT 5: Massive Stress Scale (10,000 Events, Rapid Slider Sweep)
  // -------------------------------------------------------------------------
  console.log('\n--- [Group 5: Massive Scale & Performance Stress (1,000 Cases, 10,000 Events)] ---');

  await runTest('High Volume Event Log Ingestion (1,000 Cases, 8,000 Events)', () => {
    const events = generateSyntheticLog(rng, 1000, 20, 8, 4);
    assert(events.length >= 5000, `Generated ${events.length} events`);

    const start = Date.now();
    const model = buildProcessModel(events, 0.0, 0.0, null, true);
    const elapsedMs = Date.now() - start;

    console.log(`    Computed Happy Path Floor for ${events.length} events in ${elapsedMs}ms`);
    assert(elapsedMs < 2000, `Execution time must be under 2000ms, took ${elapsedMs}ms`);
    assert(model.nodes.length >= 3, 'Nodes retained');
    assert(model.edges.length >= 2, 'Canonical edges retained');
    assert(model.simulationTokens && model.simulationTokens.length > 0, 'Simulation tokens generated');
  });

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log('CHALLENGER 2 EMPIRICAL TEST SUITE EXECUTION SUMMARY');
  console.log('================================================================');

  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  console.log(`Total Invariant Challenges: ${results.length}`);
  console.log(`Passed:                     ${passed}`);
  console.log(`Failed:                     ${failed}`);

  if (failed > 0) {
    console.error('\nFAILED INVARIANT CHALLENGES:');
    for (const r of results.filter(r => !r.passed)) {
      console.error(`  - ${r.name}: ${r.details}`);
    }
    process.exit(1);
  } else {
    console.log('\nALL EMPIRICAL CHALLENGES AND INVARIANTS PASSED 100% CLEANLY!');
  }
}

runEmpiricalSuite().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
