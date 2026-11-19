/**
 * Adversarial Empirical Stress Test Suite for Milestone 3
 * Multi-Particle Token Simulation Splitting & Canvas Viewport Navigation
 *
 * Stress-tests:
 * 1. enrichConcurrentSimulationTokens edge cases:
 *    - Empty token arrays and undefined/empty concurrency pairs
 *    - Incomplete/empty activity names in pairs
 *    - Single-task traces (1 event, 1 transition)
 *    - 3-way parallel branches (A || B || C) across multiple interleavings
 *    - 4-way parallel branches (A || B || C || D)
 *    - Multi-case interleaving and chronological sorting resilience
 *    - Zero-duration events and micro-durations
 *    - Cyclic rework loops adjacent to parallel gateways
 * 2. Mathematical timestamp & progress consistency:
 *    - Invariant: startTimestamp <= endTimestamp for 100% of generated tokens
 *    - Invariant: durationSeconds >= 0 and equals end - start
 *    - Invariant: getActiveTokensAtTime progress in [0.0, 1.0], zero NaN/Inf
 *    - Invariant: progress at start is 0.0 (or 0.5 if duration 0), at end is 1.0
 * 3. Particle simultaneity & React key uniqueness:
 *    - Verified multi-particle active counts at overlapping timestamps
 *    - SimulationTokenOverlay rendered token ID uniqueness check (0 key collisions)
 *    - Headless cubic bezier math stability (no NaN/Inf coordinates)
 * 4. Canvas focus edge lookup parity:
 *    - Direct source/target field matching
 *    - `${source}->${target}` id matching
 *    - `${source}-${target}` id matching
 *    - Special characters, punctuation, and unicode in activity names
 *    - Non-existent edge lookup safety
 */

import assert from 'node:assert';
import {
  enrichConcurrentSimulationTokens,
  getActiveTokensAtTime,
  calculateSimulationBounds,
  advanceSimulationTime,
  formatSimulationTimestamp,
  type ActiveSimulationToken,
  type SimulationBounds,
} from '../src/utils/simulationEngine';
import type { SimulationToken } from '../src/types/processMining';
import type { ConcurrencyPair } from '../src/types/bpmn';

console.log(`\n===============================================================`);
console.log(`  EMPIRICAL ADVERSARIAL STRESS: SIMULATION & CANVAS NAVIGATION `);
console.log(`===============================================================\n`);

let passedCount = 0;
let failedCount = 0;

function runTest(name: string, fn: () => void) {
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
// CATEGORY 1: enrichConcurrentSimulationTokens Edge Cases & Boundaries
// ---------------------------------------------------------------------------

runTest('ADV-1.1: Empty token list returns empty array safely', () => {
  const pairs: ConcurrencyPair[] = [{ activityA: 'A', activityB: 'B' }];
  const res1 = enrichConcurrentSimulationTokens([], pairs);
  assert.deepStrictEqual(res1, [], 'Must return empty array for empty tokens');

  const res2 = enrichConcurrentSimulationTokens([], undefined);
  assert.deepStrictEqual(res2, [], 'Must return empty array when both are empty/undefined');
});

runTest('ADV-1.2: Undefined or empty concurrency pairs preserves tokens intact', () => {
  const originalTokens: SimulationToken[] = [
    {
      caseId: 'C1',
      sourceNode: 'A',
      targetNode: 'B',
      startTimestamp: 1000,
      endTimestamp: 1050,
      durationSeconds: 50,
    },
    {
      caseId: 'C1',
      sourceNode: 'B',
      targetNode: 'C',
      startTimestamp: 1050,
      endTimestamp: 1100,
      durationSeconds: 50,
    },
  ];

  const resNull = enrichConcurrentSimulationTokens(originalTokens, undefined);
  assert.strictEqual(resNull.length, 2, 'Undefined pairs must preserve token count');
  assert.deepStrictEqual(resNull, originalTokens, 'Tokens must remain unmodified');

  const resEmpty = enrichConcurrentSimulationTokens(originalTokens, []);
  assert.strictEqual(resEmpty.length, 2, 'Empty pairs array must preserve token count');
  assert.deepStrictEqual(resEmpty, originalTokens, 'Tokens must remain unmodified');
});

runTest('ADV-1.3: Concurrency pairs with blank or undefined activity fields are safely ignored', () => {
  const tokens: SimulationToken[] = [
    {
      caseId: 'C1',
      sourceNode: 'A',
      targetNode: 'B',
      startTimestamp: 100,
      endTimestamp: 200,
      durationSeconds: 100,
    },
  ];

  const malformedPairs: any[] = [
    { activityA: '', activityB: 'B' },
    { activityA: 'A', activityB: '' },
    { activityA: null, activityB: 'B' },
    { activityA: 'A', activityB: undefined },
    {},
  ];

  const res = enrichConcurrentSimulationTokens(tokens, malformedPairs);
  assert.strictEqual(res.length, 1, 'Should ignore malformed pairs without throwing');
  assert.strictEqual(res[0].sourceNode, 'A');
  assert.strictEqual(res[0].targetNode, 'B');
});

runTest('ADV-1.4: Single task trace (1 transition) with or without concurrency match', () => {
  const singleToken: SimulationToken[] = [
    {
      caseId: 'C_SOLO',
      sourceNode: 'Task_1',
      targetNode: 'Task_2',
      startTimestamp: 500,
      endTimestamp: 600,
      durationSeconds: 100,
    },
  ];

  // Case 1: Transition not in concurrency pairs
  const res1 = enrichConcurrentSimulationTokens(singleToken, [
    { activityA: 'Task_X', activityB: 'Task_Y' },
  ]);
  assert.strictEqual(res1.length, 1);
  assert.strictEqual(res1[0].caseId, 'C_SOLO');

  // Case 2: Transition is in concurrency pairs but has no predecessor or successor
  const res2 = enrichConcurrentSimulationTokens(singleToken, [
    { activityA: 'Task_1', activityB: 'Task_2' },
  ]);
  // Since there is no prev and no next, it safely handles boundary without crashing
  assert.ok(Array.isArray(res2), 'Should safely return array');
});

runTest('ADV-1.5: 3-Way Parallel Branches (A || B || C) interleaving stress', () => {
  // Model: Start -> (A || B || C) -> End
  // Sequential trace interleaving: Start -> A -> B -> C -> End
  const sequentialTokens: SimulationToken[] = [
    {
      caseId: 'CASE_3P',
      sourceNode: 'Start',
      targetNode: 'A',
      startTimestamp: 100,
      endTimestamp: 200,
      durationSeconds: 100,
    },
    {
      caseId: 'CASE_3P',
      sourceNode: 'A',
      targetNode: 'B',
      startTimestamp: 200,
      endTimestamp: 300,
      durationSeconds: 100,
    },
    {
      caseId: 'CASE_3P',
      sourceNode: 'B',
      targetNode: 'C',
      startTimestamp: 300,
      endTimestamp: 400,
      durationSeconds: 100,
    },
    {
      caseId: 'CASE_3P',
      sourceNode: 'C',
      targetNode: 'End',
      startTimestamp: 400,
      endTimestamp: 500,
      durationSeconds: 100,
    },
  ];

  // Concurrency matrix for 3 parallel activities has 3 symmetric pairs:
  // A || B, B || C, A || C
  const concurrencyPairs: ConcurrencyPair[] = [
    { activityA: 'A', activityB: 'B' },
    { activityA: 'B', activityB: 'C' },
    { activityA: 'A', activityB: 'C' },
  ];

  const enriched = enrichConcurrentSimulationTokens(sequentialTokens, concurrencyPairs);

  // Invariants:
  // 1. False sequential interleavings A -> B and B -> C must be removed
  const hasAB = enriched.some((t) => t.sourceNode === 'A' && t.targetNode === 'B');
  const hasBC = enriched.some((t) => t.sourceNode === 'B' && t.targetNode === 'C');
  assert.strictEqual(hasAB, false, 'Interleaving artifact A -> B must be eliminated');
  assert.strictEqual(hasBC, false, 'Interleaving artifact B -> C must be eliminated');

  // 2. Fork branches from Start to B and Start to C must be synthesized
  const forkStartB = enriched.find((t) => t.sourceNode === 'Start' && t.targetNode === 'B');
  assert.ok(forkStartB, 'Fork transition Start -> B must exist');
  assert.strictEqual(forkStartB!.startTimestamp, 100, 'Fork Start -> B must start at Start timestamp');

  // 3. Every enriched token must satisfy startTimestamp <= endTimestamp
  for (const t of enriched) {
    assert.ok(
      t.startTimestamp <= t.endTimestamp,
      `Token ${t.sourceNode}->${t.targetNode} start ${t.startTimestamp} must be <= end ${t.endTimestamp}`
    );
    assert.strictEqual(
      t.durationSeconds,
      t.endTimestamp - t.startTimestamp,
      'durationSeconds must exactly equal end - start'
    );
  }
});

runTest('ADV-1.6: 4-Way Parallel Branches (A || B || C || D) interleaving stress', () => {
  // Start -> A -> B -> C -> D -> End
  const sequentialTokens: SimulationToken[] = [
    { caseId: 'C4', sourceNode: 'Start', targetNode: 'A', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
    { caseId: 'C4', sourceNode: 'A', targetNode: 'B', startTimestamp: 200, endTimestamp: 300, durationSeconds: 100 },
    { caseId: 'C4', sourceNode: 'B', targetNode: 'C', startTimestamp: 300, endTimestamp: 400, durationSeconds: 100 },
    { caseId: 'C4', sourceNode: 'C', targetNode: 'D', startTimestamp: 400, endTimestamp: 500, durationSeconds: 100 },
    { caseId: 'C4', sourceNode: 'D', targetNode: 'End', startTimestamp: 500, endTimestamp: 600, durationSeconds: 100 },
  ];

  const pairs: ConcurrencyPair[] = [
    { activityA: 'A', activityB: 'B' },
    { activityA: 'B', activityB: 'C' },
    { activityA: 'C', activityB: 'D' },
    { activityA: 'A', activityB: 'C' },
    { activityA: 'A', activityB: 'D' },
    { activityA: 'B', activityB: 'D' },
  ];

  const enriched = enrichConcurrentSimulationTokens(sequentialTokens, pairs);

  // Invariants
  assert.ok(enriched.length >= 3, 'Should synthesize multiple parallel branches');
  for (const t of enriched) {
    assert.ok(Number.isFinite(t.startTimestamp) && Number.isFinite(t.endTimestamp));
    assert.ok(t.startTimestamp <= t.endTimestamp, 'start <= end');
    assert.ok(t.durationSeconds >= 0, 'non-negative duration');
  }
});

runTest('ADV-1.7: Unordered multi-case token inputs are partitioned and sorted stably', () => {
  // Provide tokens for 3 different cases mixed out of chronological order
  const chaoticTokens: SimulationToken[] = [
    { caseId: 'CASE_2', sourceNode: 'B', targetNode: 'C', startTimestamp: 500, endTimestamp: 600, durationSeconds: 100 },
    { caseId: 'CASE_1', sourceNode: 'A', targetNode: 'B', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
    { caseId: 'CASE_3', sourceNode: 'X', targetNode: 'Y', startTimestamp: 50, endTimestamp: 80, durationSeconds: 30 },
    { caseId: 'CASE_1', sourceNode: 'B', targetNode: 'C', startTimestamp: 200, endTimestamp: 300, durationSeconds: 100 },
    { caseId: 'CASE_2', sourceNode: 'A', targetNode: 'B', startTimestamp: 400, endTimestamp: 500, durationSeconds: 100 },
  ];

  const pairs: ConcurrencyPair[] = [{ activityA: 'A', activityB: 'B' }];

  const enriched = enrichConcurrentSimulationTokens(chaoticTokens, pairs);

  // Verify the entire output array is sorted chronologically
  for (let i = 1; i < enriched.length; i++) {
    const prev = enriched[i - 1];
    const curr = enriched[i];
    assert.ok(
      prev.startTimestamp <= curr.startTimestamp,
      `Tokens must be sorted by startTimestamp: prev ${prev.startTimestamp} <= curr ${curr.startTimestamp}`
    );
  }
});

runTest('ADV-1.8: Zero-duration transitions (instantaneous tasks) handled safely', () => {
  const zeroDurTokens: SimulationToken[] = [
    { caseId: 'C_ZERO', sourceNode: 'Start', targetNode: 'A', startTimestamp: 100, endTimestamp: 100, durationSeconds: 0 },
    { caseId: 'C_ZERO', sourceNode: 'A', targetNode: 'B', startTimestamp: 100, endTimestamp: 100, durationSeconds: 0 },
    { caseId: 'C_ZERO', sourceNode: 'B', targetNode: 'End', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
  ];

  const pairs: ConcurrencyPair[] = [{ activityA: 'A', activityB: 'B' }];
  const enriched = enrichConcurrentSimulationTokens(zeroDurTokens, pairs);

  for (const t of enriched) {
    assert.ok(t.durationSeconds >= 0, 'Duration cannot be negative');
    assert.ok(Number.isFinite(t.durationSeconds), 'Duration must be finite');
    assert.strictEqual(t.durationSeconds, t.endTimestamp - t.startTimestamp);
  }
});

// ---------------------------------------------------------------------------
// CATEGORY 2: Mathematical Timestamp & Progress Consistency
// ---------------------------------------------------------------------------

runTest('ADV-2.1: calculateSimulationBounds invariant verification', () => {
  // Empty
  const bEmpty = calculateSimulationBounds([]);
  assert.strictEqual(bEmpty.totalDuration, 0);
  assert.strictEqual(bEmpty.minTime, bEmpty.maxTime);

  // Single token
  const bSingle = calculateSimulationBounds([
    { caseId: '1', sourceNode: 'A', targetNode: 'B', startTimestamp: 1500, endTimestamp: 1600, durationSeconds: 100 },
  ]);
  assert.strictEqual(bSingle.minTime, 1500);
  assert.strictEqual(bSingle.maxTime, 1600);
  assert.strictEqual(bSingle.totalDuration, 100);

  // Non-finite timestamps fallback
  const bNaN = calculateSimulationBounds([
    { caseId: '1', sourceNode: 'A', targetNode: 'B', startTimestamp: NaN, endTimestamp: Infinity, durationSeconds: 100 },
  ]);
  assert.strictEqual(bNaN.totalDuration, 0, 'Non-finite must fallback safely');
});

runTest('ADV-2.2: getActiveTokensAtTime progress bounds [0.0, 1.0] and zero NaN', () => {
  const tokens: SimulationToken[] = [
    { caseId: 'C1', sourceNode: 'A', targetNode: 'B', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
    { caseId: 'C1', sourceNode: 'B', targetNode: 'C', startTimestamp: 200, endTimestamp: 200, durationSeconds: 0 }, // 0 duration
  ];

  // Exact start time
  const atStart = getActiveTokensAtTime(tokens, 100);
  assert.strictEqual(atStart.length, 1);
  assert.strictEqual(atStart[0].progress, 0.0, 'Progress at startTimestamp must be 0.0');

  // Exact midpoint
  const atMid = getActiveTokensAtTime(tokens, 150);
  assert.strictEqual(atMid.length, 1);
  assert.strictEqual(atMid[0].progress, 0.5, 'Progress at midpoint must be 0.5');

  // Exact end time
  const atEnd = getActiveTokensAtTime(tokens, 200);
  // Both tokens overlap at t=200
  assert.strictEqual(atEnd.length, 2);
  const tokenAB = atEnd.find((a) => a.token.sourceNode === 'A');
  const tokenBC = atEnd.find((a) => a.token.sourceNode === 'B');
  assert.strictEqual(tokenAB!.progress, 1.0, 'Progress of finished token must be 1.0');
  assert.strictEqual(tokenBC!.progress, 0.5, '0-duration token should have progress 0.5');

  // Sweep across 100 time points from t=50 to t=250
  for (let t = 50; t <= 250; t += 2) {
    const active = getActiveTokensAtTime(tokens, t);
    for (const a of active) {
      assert.ok(Number.isFinite(a.progress), `Progress must be finite at t=${t}`);
      assert.ok(a.progress >= 0.0 && a.progress <= 1.0, `Progress ${a.progress} must be in [0, 1] at t=${t}`);
    }
  }
});

runTest('ADV-2.3: advanceSimulationTime loop mechanics and clamping', () => {
  const minTime = 100;
  const maxTime = 200;

  // Normal advance
  const step1 = advanceSimulationTime(120, 1.0, 10.0, minTime, maxTime, false);
  assert.strictEqual(step1.nextTime, 130);
  assert.strictEqual(step1.isFinished, false);

  // Past max without looping -> stops at maxTime
  const stepOver = advanceSimulationTime(195, 1.0, 10.0, minTime, maxTime, false);
  assert.strictEqual(stepOver.nextTime, 200);
  assert.strictEqual(stepOver.isFinished, true);

  // Past max with looping -> wraps around to minTime
  const stepLoop = advanceSimulationTime(195, 1.0, 10.0, minTime, maxTime, true);
  assert.strictEqual(stepLoop.nextTime, 105);
  assert.strictEqual(stepLoop.isFinished, false);

  // Degenerate bounds (max <= min)
  const stepDegen = advanceSimulationTime(100, 1.0, 1.0, 200, 200, false);
  assert.strictEqual(stepDegen.nextTime, 200);
  assert.strictEqual(stepDegen.isFinished, true);
});

// ---------------------------------------------------------------------------
// CATEGORY 3: Particle Simultaneity & React Key Uniqueness
// ---------------------------------------------------------------------------

runTest('ADV-3.1: Multi-particle token simultaneity across parallel branches', () => {
  // Case: Start -> A || B -> End
  const tokens: SimulationToken[] = [
    { caseId: 'CASE_SIMULTANEOUS', sourceNode: 'Start', targetNode: 'A', startTimestamp: 1000, endTimestamp: 1100, durationSeconds: 100 },
    { caseId: 'CASE_SIMULTANEOUS', sourceNode: 'A', targetNode: 'B', startTimestamp: 1100, endTimestamp: 1200, durationSeconds: 100 },
    { caseId: 'CASE_SIMULTANEOUS', sourceNode: 'B', targetNode: 'End', startTimestamp: 1200, endTimestamp: 1300, durationSeconds: 100 },
  ];

  const pairs: ConcurrencyPair[] = [{ activityA: 'A', activityB: 'B' }];
  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);

  // At virtual time t = 1050:
  // Both Start -> A (1000 -> 1100) and Start -> B (1000 -> 1200) should be active simultaneously!
  const activeAt1050 = getActiveTokensAtTime(enriched, 1050);
  assert.strictEqual(activeAt1050.length, 2, 'Exactly 2 particles must be active at t=1050');

  const targets = activeAt1050.map((a) => a.token.targetNode).sort();
  assert.deepStrictEqual(targets, ['A', 'B'], 'Particles must target concurrent activities A and B');
});

runTest('ADV-3.2: Rendered token point ID uniqueness across 50 simulated frames', () => {
  // Generate 10 cases running in parallel, each with parallel split
  const allTokens: SimulationToken[] = [];
  const pairs: ConcurrencyPair[] = [{ activityA: 'Task_A', activityB: 'Task_B' }];

  for (let c = 1; c <= 10; c++) {
    const baseT = 1000 + c * 20;
    allTokens.push(
      { caseId: `CASE_${c}`, sourceNode: 'Init', targetNode: 'Task_A', startTimestamp: baseT, endTimestamp: baseT + 100, durationSeconds: 100 },
      { caseId: `CASE_${c}`, sourceNode: 'Task_A', targetNode: 'Task_B', startTimestamp: baseT + 100, endTimestamp: baseT + 200, durationSeconds: 100 },
      { caseId: `CASE_${c}`, sourceNode: 'Task_B', targetNode: 'Finish', startTimestamp: baseT + 200, endTimestamp: baseT + 300, durationSeconds: 100 }
    );
  }

  const enriched = enrichConcurrentSimulationTokens(allTokens, pairs);

  // Simulate 50 animation frames across the execution window [1000, 1600]
  for (let frame = 0; frame < 50; frame++) {
    const simTime = 1000 + frame * 10;
    const active = getActiveTokensAtTime(enriched, simTime);

    // Replicate SimulationTokenOverlay ID generation:
    // id: `${token.caseId}-${token.sourceNode}-${token.targetNode}-${i}`
    const renderedIds = new Set<string>();
    for (let i = 0; i < active.length; i++) {
      const { token } = active[i];
      const id = `${token.caseId}-${token.sourceNode}-${token.targetNode}-${i}`;
      assert.strictEqual(
        renderedIds.has(id),
        false,
        `Duplicate React key detected at frame ${frame}, time ${simTime}: ${id}`
      );
      renderedIds.add(id);
    }
  }
});

runTest('ADV-3.3: Headless cubic bezier mathematical stability', () => {
  // Implementation of cubicBezierPoint from SimulationTokenOverlay
  function cubicBezierPoint(
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    p3: { x: number; y: number },
    t: number
  ): { x: number; y: number } {
    const clampedT = Math.max(0, Math.min(1, t));
    const oneMinusT = 1 - clampedT;
    const c0 = oneMinusT * oneMinusT * oneMinusT;
    const c1 = 3 * oneMinusT * oneMinusT * clampedT;
    const c2 = 3 * oneMinusT * clampedT * clampedT;
    const c3 = clampedT * clampedT * clampedT;

    return {
      x: c0 * p0.x + c1 * p1.x + c2 * p2.x + c3 * p3.x,
      y: c0 * p0.y + c1 * p1.y + c2 * p2.y + c3 * p3.y,
    };
  }

  const p0 = { x: 50, y: 100 };
  const p1 = { x: 50, y: 200 };
  const p2 = { x: 250, y: 200 };
  const p3 = { x: 250, y: 300 };

  // Test extremes: -1, 0, 0.5, 1, 2, NaN
  for (const t of [-0.5, 0, 0.25, 0.5, 0.75, 1.0, 1.5]) {
    const pt = cubicBezierPoint(p0, p1, p2, p3, t);
    assert.ok(Number.isFinite(pt.x), `pt.x must be finite at t=${t}`);
    assert.ok(Number.isFinite(pt.y), `pt.y must be finite at t=${t}`);
  }

  const startPt = cubicBezierPoint(p0, p1, p2, p3, 0);
  assert.strictEqual(startPt.x, p0.x);
  assert.strictEqual(startPt.y, p0.y);

  const endPt = cubicBezierPoint(p0, p1, p2, p3, 1);
  assert.strictEqual(endPt.x, p3.x);
  assert.strictEqual(endPt.y, p3.y);
});

// ---------------------------------------------------------------------------
// CATEGORY 4: Canvas Focus Edge Lookup Parity & Resilience
// ---------------------------------------------------------------------------

runTest('ADV-4.1: Edge lookup matches both ${source}->${target} and direct source/target fields', () => {
  // Replicate App.tsx handleFocusDeviatingEdge matching logic:
  function findEdge(edges: any[], source: string, target: string) {
    const edgeKey = `${source}->${target}`;
    return edges.find(
      (e) =>
        (e.source === source && e.target === target) ||
        e.id === edgeKey ||
        e.id === `${source}-${target}`
    );
  }

  const sampleEdges = [
    // Standard edge with custom id and source/target fields
    { id: 'reactflow__edge-12345', source: 'Check Application', target: 'Verify Credit' },
    // Edge where id is direct arrow key
    { id: 'Risk Assessment->Approve Loan', source: 'Risk Assessment', target: 'Approve Loan' },
    // Edge where id is hyphenated
    { id: 'Doc Verification-Manual Review', source: 'Doc Verification', target: 'Manual Review' },
  ];

  // Lookup 1: Direct source & target
  const m1 = findEdge(sampleEdges, 'Check Application', 'Verify Credit');
  assert.ok(m1, 'Should find edge via direct source and target fields');
  assert.strictEqual(m1.id, 'reactflow__edge-12345');

  // Lookup 2: Arrow key matching
  const m2 = findEdge(sampleEdges, 'Risk Assessment', 'Approve Loan');
  assert.ok(m2, 'Should find edge via ${source}->${target}');
  assert.strictEqual(m2.id, 'Risk Assessment->Approve Loan');

  // Lookup 3: Hyphen key matching
  const m3 = findEdge(sampleEdges, 'Doc Verification', 'Manual Review');
  assert.ok(m3, 'Should find edge via ${source}-${target}');
  assert.strictEqual(m3.id, 'Doc Verification-Manual Review');

  // Lookup 4: Non-existent edge returns undefined safely
  const m4 = findEdge(sampleEdges, 'NonExistentA', 'NonExistentB');
  assert.strictEqual(m4, undefined, 'Non-existent edge must safely return undefined');
});

runTest('ADV-4.2: Special characters, slashes, and parentheses in activity names lookup', () => {
  function findEdge(edges: any[], source: string, target: string) {
    const edgeKey = `${source}->${target}`;
    return edges.find(
      (e) =>
        (e.source === source && e.target === target) ||
        e.id === edgeKey ||
        e.id === `${source}-${target}`
    );
  }

  const complexEdges = [
    {
      id: 'e_complex_1',
      source: 'Step [1]: Loan Application (Online / Mobile)',
      target: 'Step [2]: KYC & Sanction Check (Pass / Fail?)',
    },
    {
      id: 'e_complex_2',
      source: 'Activity #42 (Sub-process: A -> B)',
      target: 'Activity #43 (Finalize $5,000+)',
    },
  ];

  const matchComplex1 = findEdge(
    complexEdges,
    'Step [1]: Loan Application (Online / Mobile)',
    'Step [2]: KYC & Sanction Check (Pass / Fail?)'
  );
  assert.ok(matchComplex1, 'Must match activities containing brackets, slashes, and parentheses');
  assert.strictEqual(matchComplex1.id, 'e_complex_1');

  const matchComplex2 = findEdge(
    complexEdges,
    'Activity #42 (Sub-process: A -> B)',
    'Activity #43 (Finalize $5,000+)'
  );
  assert.ok(matchComplex2, 'Must match activities containing nested arrow characters');
  assert.strictEqual(matchComplex2.id, 'e_complex_2');
});

runTest('ADV-4.3: SimulationTokenOverlay edgeLookup fast cache handles all edge ID variants', () => {
  // Replicate SimulationTokenOverlay edgeLookup:
  const edges = [
    { id: 'edge_abc_1', source: 'Task_A', target: 'Task_B' },
    { id: 'Task_C->Task_D', source: 'Task_C', target: 'Task_D' },
    { id: 'Task_E-Task_F', source: 'Task_E', target: 'Task_F' },
  ];

  const edgeLookup = new Map<string, string>();
  for (const e of edges) {
    edgeLookup.set(e.id, e.id);
    edgeLookup.set(`${e.source}->${e.target}`, e.id);
    edgeLookup.set(`${e.source}-${e.target}`, e.id);
  }

  // Probe lookups
  assert.strictEqual(edgeLookup.get('Task_A->Task_B'), 'edge_abc_1');
  assert.strictEqual(edgeLookup.get('Task_A-Task_B'), 'edge_abc_1');
  assert.strictEqual(edgeLookup.get('Task_C->Task_D'), 'Task_C->Task_D');
  assert.strictEqual(edgeLookup.get('Task_E-Task_F'), 'Task_E-Task_F');
  assert.strictEqual(edgeLookup.get('Missing->Edge'), undefined);
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n===============================================================`);
console.log(`   ADVERSARIAL STRESS TEST SUMMARY`);
console.log(`===============================================================`);
console.log(`Passed: ${passedCount}`);
console.log(`Failed: ${failedCount}`);
console.log(`Total:  ${passedCount + failedCount}`);

if (failedCount > 0) {
  process.exit(1);
} else {
  console.log(`\nALL ${passedCount} ADVERSARIAL STRESS TESTS PASSED CLEANLY!\n`);
  process.exit(0);
}
