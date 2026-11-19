/**
 * Forensic Stress & Boundary Test for Milestone 3 (BPMN Conformance Canvas & Visual Feedback).
 * Adversarially challenges:
 * 1. Multi-particle concurrency splitting under edge cases (3-way concurrency, zero duration, identical timestamps).
 * 2. Simulation boundary calculations under empty, single, and negative/infinite inputs.
 * 3. Point interpolation safety in SimulationTokenOverlay math (zero NaN, zero Inf).
 * 4. ELK layout options mapping for deviating and parallel edge lookups (reverse keys, dashes, arrows).
 * 5. AGENTS.md guardrails: React Flow attribution check, median duration priority.
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  enrichConcurrentSimulationTokens,
  getActiveTokensAtTime,
  calculateSimulationBounds,
  advanceSimulationTime,
  calculateSimulationBaseRate,
} from '../src/utils/simulationEngine';
import type { SimulationToken } from '../src/types/processMining';
import type { ConcurrencyPair } from '../src/types/bpmn';
import { calculateElkLayout, evaluateCubicBezier } from '../src/utils/elkLayout';

console.log('----------------------------------------------------');
console.log(' FORENSIC AUDIT ADVERSARIAL STRESS SUITE (M3)');
console.log('----------------------------------------------------');

let passed = 0;
let failed = 0;

function runForensicCheck(desc: string, fn: () => void | Promise<void>) {
  try {
    const res = fn();
    if (res && typeof (res as any).then === 'function') {
      (res as any).then(
        () => {
          console.log(`[PASS] ${desc}`);
          passed++;
        },
        (err: any) => {
          console.error(`[FAIL] ${desc}: ${err.message}`);
          failed++;
        }
      );
    } else {
      console.log(`[PASS] ${desc}`);
      passed++;
    }
  } catch (err: any) {
    console.error(`[FAIL] ${desc}: ${err.message}`);
    failed++;
  }
}

// 1. Stress: Multi-particle concurrency with 0-duration transitions and identical timestamps
runForensicCheck('Forensic 1: Concurrency splitting with zero duration and identical timestamps', () => {
  const tokens: SimulationToken[] = [
    { caseId: 'C1', sourceNode: 'Start', targetNode: 'A', startTimestamp: 1000, endTimestamp: 1000, durationSeconds: 0 },
    { caseId: 'C1', sourceNode: 'A', targetNode: 'B', startTimestamp: 1000, endTimestamp: 1000, durationSeconds: 0 },
    { caseId: 'C1', sourceNode: 'B', targetNode: 'End', startTimestamp: 1000, endTimestamp: 1000, durationSeconds: 0 },
  ];
  const pairs: ConcurrencyPair[] = [{ activityA: 'A', activityB: 'B' }];

  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);
  assert.ok(Array.isArray(enriched), 'Must return array');
  // False transition A -> B must be eliminated
  const hasAB = enriched.some((t) => t.sourceNode === 'A' && t.targetNode === 'B');
  assert.strictEqual(hasAB, false, 'A -> B artifact must be eliminated');

  // Active tokens at timestamp 1000
  const active = getActiveTokensAtTime(enriched, 1000);
  assert.ok(Array.isArray(active), 'Must return active tokens array');
  for (const act of active) {
    assert.ok(Number.isFinite(act.progress), 'Progress must be finite');
    assert.ok(act.progress >= 0 && act.progress <= 1, 'Progress must be within [0, 1]');
  }
});

// 2. Stress: Multi-particle concurrency with 3-way parallel interleaving
runForensicCheck('Forensic 2: 3-way concurrent tasks A || B and B || C', () => {
  // A -> B -> C sequential in log
  const tokens: SimulationToken[] = [
    { caseId: 'CASE_3WAY', sourceNode: 'Init', targetNode: 'A', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
    { caseId: 'CASE_3WAY', sourceNode: 'A', targetNode: 'B', startTimestamp: 200, endTimestamp: 300, durationSeconds: 100 },
    { caseId: 'CASE_3WAY', sourceNode: 'B', targetNode: 'C', startTimestamp: 300, endTimestamp: 400, durationSeconds: 100 },
    { caseId: 'CASE_3WAY', sourceNode: 'C', targetNode: 'Done', startTimestamp: 400, endTimestamp: 500, durationSeconds: 100 },
  ];
  const pairs: ConcurrencyPair[] = [
    { activityA: 'A', activityB: 'B' },
    { activityA: 'B', activityB: 'C' },
    { activityA: 'A', activityB: 'C' },
  ];

  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);
  // Fork Init -> B and Init -> C should be created
  const forkInitB = enriched.find((t) => t.sourceNode === 'Init' && t.targetNode === 'B');
  assert.ok(forkInitB, 'Init -> B fork branch synthesized');
  assert.strictEqual(forkInitB!.startTimestamp, 100, 'Starts with predecessor Init');
});

// 3. Stress: Simulation bounds with non-finite / corrupted timestamps
runForensicCheck('Forensic 3: Simulation bounds robust against NaN and Infinity', () => {
  const corruptedTokens: SimulationToken[] = [
    { caseId: 'C1', sourceNode: 'A', targetNode: 'B', startTimestamp: NaN, endTimestamp: Infinity, durationSeconds: 0 },
  ];
  const bounds = calculateSimulationBounds(corruptedTokens);
  assert.ok(Number.isFinite(bounds.minTime), 'minTime must be finite');
  assert.ok(Number.isFinite(bounds.maxTime), 'maxTime must be finite');
  assert.strictEqual(bounds.totalDuration, 0, 'totalDuration must be 0 for invalid inputs');
});

// 4. Stress: advanceSimulationTime boundaries and looping
runForensicCheck('Forensic 4: advanceSimulationTime boundary and looping clamp', () => {
  // Finished without loop
  const res1 = advanceSimulationTime(100, 10, 1, 100, 105, false, false);
  assert.strictEqual(res1.isFinished, true, 'Must mark finished when exceeding maxTime');
  assert.strictEqual(res1.nextTime, 105, 'Must clamp to maxTime when not looping');

  // Looping wrap-around
  const res2 = advanceSimulationTime(100, 10, 1, 100, 105, true, false);
  assert.strictEqual(res2.isFinished, false, 'Must not be finished when looping');
  assert.ok(res2.nextTime >= 100 && res2.nextTime < 105, 'Wrapped time within range');
});

// 5. Stress: evaluateCubicBezier boundary and sanitization
runForensicCheck('Forensic 5: evaluateCubicBezier handles non-finite t safely with fallback to t=0.5', () => {
  const valNaN = evaluateCubicBezier(NaN, 10, 20, 30, 40);
  assert.strictEqual(valNaN, 25, 'Fallback for NaN must be evaluated at t = 0.5 (25)');
  const valInf = evaluateCubicBezier(Infinity, 10, 20, 30, 40);
  assert.strictEqual(valInf, 25, 'Fallback for +Infinity must be evaluated at t = 0.5 (25)');
  const valNeg = evaluateCubicBezier(-Infinity, 10, 20, 30, 40);
  assert.strictEqual(valNeg, 25, 'Fallback for -Infinity must be evaluated at t = 0.5 (25)');
  // Finite out-of-range clamping:
  const valClampedHigh = evaluateCubicBezier(5.0, 10, 20, 30, 40);
  assert.strictEqual(valClampedHigh, 40, 'Finite t > 1 clamps to t = 1 (40)');
  const valClampedLow = evaluateCubicBezier(-2.0, 10, 20, 30, 40);
  assert.strictEqual(valClampedLow, 10, 'Finite t < 0 clamps to t = 0 (10)');
});

// 6. Verification: ELK layout incorporates deviatingEdges and concurrencyPairs accurately
runForensicCheck('Forensic 6: calculateElkLayout embeds deviation and parallel metadata', async () => {
  const nodes = [
    { id: 'Approve', label: 'Approve', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'Disburse', label: 'Disburse', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
  ];
  const edges = [
    {
      id: 'Approve->Disburse',
      source: 'Approve',
      target: 'Disburse',
      frequency: 10,
      mean_duration_seconds: 50,
      median_duration_seconds: 40,
      human_mean_duration: '50s',
      human_median_duration: '40s',
    },
  ];

  const layoutResult = await calculateElkLayout(nodes, edges, {
    deviatingEdges: [{ source: 'Approve', target: 'Disburse', caseCount: 5 }],
    concurrencyPairs: [{ activityA: 'Approve', activityB: 'Disburse' }],
  });

  assert.strictEqual(layoutResult.edges.length, 1);
  const edge = layoutResult.edges[0];
  assert.strictEqual(edge.data?.isDeviating, true, 'Edge must be marked as isDeviating');
  assert.strictEqual(edge.data?.deviationCaseCount, 5, 'Edge deviation case count must be 5');
  assert.strictEqual(edge.data?.isParallel, true, 'Edge must be marked as isParallel');
  assert.strictEqual(edge.data?.durationMetric, 'median', 'Default durationMetric must be median');
});

// 7. Verification: AGENTS.md guardrails static forensic probe across all modified files
runForensicCheck('Forensic 7: Workspace guardrails forensic verification', () => {
  const filesToCheck = [
    'src/App.tsx',
    'src/components/CustomTransitionEdge.tsx',
    'src/components/SimulationTokenOverlay.tsx',
    'src/utils/elkLayout.ts',
    'src/utils/simulationEngine.ts',
    'src/components/conformance/ConformanceStudio.tsx',
    'src/components/conformance/BpmnReplayDashboard.tsx',
  ];

  for (const f of filesToCheck) {
    const fullPath = path.resolve(process.cwd(), f);
    const content = fs.readFileSync(fullPath, 'utf-8');

    // Invariant 1: No hideAttribution: true
    assert.strictEqual(
      content.includes('hideAttribution: true'),
      false,
      `Violation in ${f}: hideAttribution: true is strictly prohibited`
    );
    assert.strictEqual(
      content.includes('hideAttribution={true}'),
      false,
      `Violation in ${f}: hideAttribution={true} is strictly prohibited`
    );

    // Invariant 2: No dummy facade shortcuts
    assert.strictEqual(
      content.includes('return "CLEAN"'),
      false,
      `Violation in ${f}: hardcoded return shortcut`
    );
  }
});

setTimeout(() => {
  console.log('\n----------------------------------------------------');
  console.log(` RESULTS: Passed ${passed}, Failed ${failed}`);
  console.log('----------------------------------------------------');
  if (failed > 0) process.exit(1);
  else process.exit(0);
}, 200);
