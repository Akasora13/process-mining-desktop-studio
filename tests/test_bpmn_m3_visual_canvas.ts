/**
 * Milestone 3 Test Suite: Canvas & Visual Audit Feedback for BPMN Conformance Checking.
 * Validates:
 * 1. TransitionEdgeData extensions (isDeviating, deviationCaseCount, isParallel).
 * 2. CustomTransitionEdge visual rendering (crimson dashed, red glow, deviation pill, concurrency pill).
 * 3. Multi-particle token simulation splitting across concurrent branches.
 * 4. Interactive canvas focus wiring in App.tsx and ConformanceStudio.
 * 5. Strict adherence to AGENTS.md invariants (attribution, median duration, zero NaN).
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import type { TransitionEdgeData } from '../src/utils/elkLayout';
import {
  enrichConcurrentSimulationTokens,
  getActiveTokensAtTime,
  calculateSimulationBounds,
} from '../src/utils/simulationEngine';
import type { SimulationToken } from '../src/types/processMining';
import type { ConcurrencyPair, BpmnReplayResult } from '../src/types/bpmn';

console.log(`\n===============================================================`);
console.log(`   MILESTONE 3: CANVAS & VISUAL AUDIT FEEDBACK VERIFICATION`);
console.log(`===============================================================\n`);

let passedCount = 0;
let failedCount = 0;

function test(name: string, fn: () => void | Promise<void>) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedCount++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    failedCount++;
  }
}

// ---------------------------------------------------------------------------
// 1. TransitionEdgeData Contract
// ---------------------------------------------------------------------------
test('M3.1: TransitionEdgeData interface supports isDeviating, deviationCaseCount, isParallel', () => {
  const edgeData: TransitionEdgeData = {
    frequency: 42,
    maxFrequency: 100,
    meanDurationSeconds: 120,
    medianDurationSeconds: 95,
    maxDurationSeconds: 300,
    humanMeanDuration: '2m',
    humanMedianDuration: '1m 35s',
    metricMode: 'time',
    durationMetric: 'median',
    isDeviating: true,
    deviationCaseCount: 7,
    isParallel: true,
  };

  assert.strictEqual(edgeData.isDeviating, true, 'isDeviating should be true');
  assert.strictEqual(edgeData.deviationCaseCount, 7, 'deviationCaseCount should be 7');
  assert.strictEqual(edgeData.isParallel, true, 'isParallel should be true');
});

// ---------------------------------------------------------------------------
// 2. CustomTransitionEdge Source Code Contract
// ---------------------------------------------------------------------------
test('M3.2: CustomTransitionEdge.tsx renders crimson dashed edge with glow on isDeviating', () => {
  const edgeFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx'),
    'utf-8'
  );

  // Check strokeColor crimson red '#ef4444'
  assert.ok(
    edgeFile.includes("strokeColor = '#ef4444'"),
    'Must set strokeColor to #ef4444 on deviation'
  );

  // Check dashed line '6 4'
  assert.ok(
    edgeFile.includes("strokeDasharray = '6 4'"),
    "Must set strokeDasharray to '6 4' on deviation"
  );

  // Check drop-shadow glow filter
  assert.ok(
    edgeFile.includes('drop-shadow(0 0 5px rgba(239, 68, 68, 0.6))'),
    'Must include red drop-shadow glow filter on deviation'
  );

  // Check deviation warning badge pill
  assert.ok(
    edgeFile.includes('⚠️ Deviation (') || edgeFile.includes('⚠️ Deviasi ('),
    'Must render deviation warning badge pill'
  );
  assert.ok(
    edgeFile.includes('bg-rose-500/10 text-rose-500 border border-rose-500/30'),
    'Must style deviation warning badge with rose classes'
  );
});

test('M3.3: CustomTransitionEdge.tsx renders concurrency badge pill on isParallel', () => {
  const edgeFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx'),
    'utf-8'
  );

  assert.ok(
    edgeFile.includes('⚡ Parallel [AND]'),
    'Must render ⚡ Parallel [AND] badge on parallel transitions'
  );
  assert.ok(
    edgeFile.includes('bg-amber-500/10 text-amber-500 border border-amber-500/30'),
    'Must style concurrency badge with amber classes'
  );
});

test('M3.4: CustomTransitionEdge preserves backward compatibility with metrics and data-testid', () => {
  const edgeFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx'),
    'utf-8'
  );

  assert.ok(
    edgeFile.includes('data-testid={`edge-label-${id}`}'),
    'Must preserve data-testid={`edge-label-${id}`}'
  );
  assert.ok(
    edgeFile.includes('humanMedianDuration'),
    'Must maintain median duration metric display'
  );
  assert.ok(
    edgeFile.includes('bg-slate-950'),
    'Must preserve dark mode bg-slate-950 for static contract compliance'
  );
});

// ---------------------------------------------------------------------------
// 3. Multi-Particle Token Simulation Splitting
// ---------------------------------------------------------------------------
test('M3.5: enrichConcurrentSimulationTokens splits concurrent branches into simultaneous tokens', () => {
  // Trace: A -> B -> C -> D, where B and C are concurrent (B || C)
  // In the sequential log:
  // T0: A -> B (t=100 -> 200)
  // T1: B -> C (t=200 -> 300) [false sequential transition artifact]
  // T2: C -> D (t=300 -> 400)
  const sequentialTokens: SimulationToken[] = [
    {
      caseId: 'CASE_001',
      sourceNode: 'Task_A',
      targetNode: 'Task_B',
      startTimestamp: 100,
      endTimestamp: 200,
      durationSeconds: 100,
    },
    {
      caseId: 'CASE_001',
      sourceNode: 'Task_B',
      targetNode: 'Task_C',
      startTimestamp: 200,
      endTimestamp: 300,
      durationSeconds: 100,
    },
    {
      caseId: 'CASE_001',
      sourceNode: 'Task_C',
      targetNode: 'Task_D',
      startTimestamp: 300,
      endTimestamp: 400,
      durationSeconds: 100,
    },
  ];

  const concurrencyPairs: ConcurrencyPair[] = [
    { activityA: 'Task_B', activityB: 'Task_C' },
  ];

  const enriched = enrichConcurrentSimulationTokens(sequentialTokens, concurrencyPairs);

  // Assert false transition B -> C was eliminated
  const hasBC = enriched.some(
    (t) => t.sourceNode === 'Task_B' && t.targetNode === 'Task_C'
  );
  assert.strictEqual(hasBC, false, 'Interleaving artifact B -> C must NOT be present in enriched tokens');

  // Assert parallel fork A -> C was synthesized
  const forkAC = enriched.find(
    (t) => t.sourceNode === 'Task_A' && t.targetNode === 'Task_C'
  );
  assert.ok(forkAC, 'Parallel fork A -> C must be present');
  assert.strictEqual(forkAC!.startTimestamp, 100, 'Fork A -> C should start at t=100 (simultaneously with A -> B)');
  assert.strictEqual(forkAC!.endTimestamp, 300, 'Fork A -> C should end at t=300 (when C finishes)');

  // Assert parallel join B -> D was synthesized
  const joinBD = enriched.find(
    (t) => t.sourceNode === 'Task_B' && t.targetNode === 'Task_D'
  );
  assert.ok(joinBD, 'Parallel join B -> D must be present');
  assert.strictEqual(joinBD!.startTimestamp, 200, 'Join B -> D should start at t=200 (when B finishes)');
  assert.strictEqual(joinBD!.endTimestamp, 400, 'Join B -> D should end at t=400 (when D is reached)');

  // Assert simultaneous particle execution at t=150
  const activeAt150 = getActiveTokensAtTime(enriched, 150);
  assert.strictEqual(activeAt150.length, 2, 'At t=150, exactly 2 particles must be active simultaneously');
  const sourcesAt150 = activeAt150.map((a) => a.token.targetNode).sort();
  assert.deepStrictEqual(sourcesAt150, ['Task_B', 'Task_C'], 'Simultaneous particles should be heading to Task_B and Task_C');
});

test('M3.6: enrichConcurrentSimulationTokens is safe on empty or undefined concurrencyPairs', () => {
  const tokens: SimulationToken[] = [
    {
      caseId: 'C1',
      sourceNode: 'A',
      targetNode: 'B',
      startTimestamp: 10,
      endTimestamp: 20,
      durationSeconds: 10,
    },
  ];

  const same1 = enrichConcurrentSimulationTokens(tokens, []);
  assert.strictEqual(same1.length, 1, 'Should return unchanged tokens when concurrencyPairs is empty');

  const same2 = enrichConcurrentSimulationTokens(tokens, undefined);
  assert.strictEqual(same2.length, 1, 'Should return unchanged tokens when concurrencyPairs is undefined');

  const bounds = calculateSimulationBounds(same1);
  assert.strictEqual(bounds.minTime, 10, 'Min time should be 10');
  assert.strictEqual(bounds.maxTime, 20, 'Max time should be 20');
});

// ---------------------------------------------------------------------------
// 4. Interactive Focus Canvas & Conformance Wiring
// ---------------------------------------------------------------------------
test('M3.7: App.tsx implements handleFocusDeviatingEdge and passes it to ConformanceStudio', () => {
  const appFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf-8'
  );

  assert.ok(
    appFile.includes('handleFocusDeviatingEdge'),
    'handleFocusDeviatingEdge must be defined in App.tsx'
  );
  assert.ok(
    appFile.includes("setActiveView('discovery')"),
    "handleFocusDeviatingEdge must switch active view to 'discovery'"
  );
  assert.ok(
    appFile.includes('fitView({'),
    'handleFocusDeviatingEdge must call fitView'
  );
  assert.ok(
    appFile.includes('onFocusDeviatingEdge={handleFocusDeviatingEdge}'),
    'Must pass onFocusDeviatingEdge to ConformanceStudio'
  );
  assert.ok(
    appFile.includes('onBpmnReplayResult={setBpmnReplayResult}'),
    'Must pass onBpmnReplayResult to ConformanceStudio'
  );
});

test('M3.8: ConformanceStudio wires onFocusDeviatingEdge to BpmnReplayDashboard and CaseAuditRoster', () => {
  const studioFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/conformance/ConformanceStudio.tsx'),
    'utf-8'
  );

  assert.ok(
    studioFile.includes('onFocusDeviatingEdge={onFocusDeviatingEdge}'),
    'ConformanceStudio must pass onFocusDeviatingEdge to BpmnReplayDashboard'
  );
  assert.ok(
    studioFile.includes('onInspectCaseTrace'),
    'ConformanceStudio must wire onInspectCaseTrace to focus deviating edges on case inspection'
  );
  assert.ok(
    studioFile.includes('handleInspectTrace = (caseId: string) => {'),
    'handleInspectTrace must be defined in ConformanceStudio'
  );
});

// ---------------------------------------------------------------------------
// 5. Workspace Guardrails & Attribution
// ---------------------------------------------------------------------------
test('M3.9: React Flow attribution is strictly visible (hideAttribution: true is forbidden)', () => {
  const appFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf-8'
  );

  assert.strictEqual(
    appFile.includes('hideAttribution: true'),
    false,
    'hideAttribution: true MUST NOT exist in App.tsx'
  );
});

test('M3.10: Median Duration is prioritized over Mean Duration in elkLayout and edge data', () => {
  const elkFile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/utils/elkLayout.ts'),
    'utf-8'
  );

  assert.ok(
    elkFile.includes("durationMetric: DurationMetric = options?.durationMetric ?? 'median'"),
    'Default duration metric must be median in elkLayout.ts'
  );
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n===============================================================`);
console.log(`   EXECUTION SUMMARY`);
console.log(`===============================================================`);
console.log(`Passed: ${passedCount}`);
console.log(`Failed: ${failedCount}`);
console.log(`Total:  ${passedCount + failedCount}`);

if (failedCount > 0) {
  process.exit(1);
} else {
  console.log(`\nALL 10 MILESTONE 3 TESTS PASSED CLEANLY!\n`);
  process.exit(0);
}
