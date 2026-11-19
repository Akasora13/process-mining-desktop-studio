/**
 * Adversarial Stress Test Suite for Milestone 3 Concurrency Token Splitting
 * Run by reviewer_bpmn_m3_2
 */

import assert from 'node:assert';
import {
  enrichConcurrentSimulationTokens,
  getActiveTokensAtTime,
  calculateSimulationBounds,
} from '../src/utils/simulationEngine';
import type { SimulationToken } from '../src/types/processMining';
import type { ConcurrencyPair } from '../src/types/bpmn';

console.log('--- Adversarial Stress Test: Reviewer M3 ---');

// Stress 1: Reverse interleaving (A -> C -> B -> D)
{
  const tokens: SimulationToken[] = [
    { caseId: 'C1', sourceNode: 'A', targetNode: 'C', startTimestamp: 10, endTimestamp: 20, durationSeconds: 10 },
    { caseId: 'C1', sourceNode: 'C', targetNode: 'B', startTimestamp: 20, endTimestamp: 30, durationSeconds: 10 },
    { caseId: 'C1', sourceNode: 'B', targetNode: 'D', startTimestamp: 30, endTimestamp: 40, durationSeconds: 10 },
  ];
  const pairs: ConcurrencyPair[] = [{ activityA: 'B', activityB: 'C' }];
  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);

  // False transition C -> B must be eliminated
  assert.strictEqual(enriched.some(t => t.sourceNode === 'C' && t.targetNode === 'B'), false, 'C -> B must be eliminated');
  // Fork A -> B must be synthesized
  const forkAB = enriched.find(t => t.sourceNode === 'A' && t.targetNode === 'B');
  assert.ok(forkAB, 'Fork A -> B must be synthesized');
  assert.strictEqual(forkAB!.startTimestamp, 10);
  assert.strictEqual(forkAB!.endTimestamp, 30);
  // Join C -> D must be synthesized
  const joinCD = enriched.find(t => t.sourceNode === 'C' && t.targetNode === 'D');
  assert.ok(joinCD, 'Join C -> D must be synthesized');
  assert.strictEqual(joinCD!.startTimestamp, 20);
  assert.strictEqual(joinCD!.endTimestamp, 40);

  // Check active tokens at t = 15
  const activeAt15 = getActiveTokensAtTime(enriched, 15);
  assert.strictEqual(activeAt15.length, 2, '2 active tokens at t=15');
  console.log('✓ Reverse interleaving test passed');
}

// Stress 2: Zero-duration timestamps (instant transitions)
{
  const tokens: SimulationToken[] = [
    { caseId: 'C2', sourceNode: 'A', targetNode: 'B', startTimestamp: 100, endTimestamp: 100, durationSeconds: 0 },
    { caseId: 'C2', sourceNode: 'B', targetNode: 'C', startTimestamp: 100, endTimestamp: 100, durationSeconds: 0 },
    { caseId: 'C2', sourceNode: 'C', targetNode: 'D', startTimestamp: 100, endTimestamp: 100, durationSeconds: 0 },
  ];
  const pairs: ConcurrencyPair[] = [{ activityA: 'B', activityB: 'C' }];
  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);
  assert.strictEqual(enriched.some(t => t.sourceNode === 'B' && t.targetNode === 'C'), false);
  const active = getActiveTokensAtTime(enriched, 100);
  assert.strictEqual(active.length, 4, 'All 4 tokens active at instantaneous timestamp');
  console.log('✓ Zero-duration simultaneous transitions test passed');
}

// Stress 3: Multiple cases intermixed in token array
{
  const tokens: SimulationToken[] = [
    { caseId: 'Case_Y', sourceNode: 'A', targetNode: 'B', startTimestamp: 10, endTimestamp: 20, durationSeconds: 10 },
    { caseId: 'Case_X', sourceNode: 'A', targetNode: 'B', startTimestamp: 15, endTimestamp: 25, durationSeconds: 10 },
    { caseId: 'Case_Y', sourceNode: 'B', targetNode: 'C', startTimestamp: 20, endTimestamp: 30, durationSeconds: 10 },
    { caseId: 'Case_X', sourceNode: 'B', targetNode: 'C', startTimestamp: 25, endTimestamp: 35, durationSeconds: 10 },
    { caseId: 'Case_Y', sourceNode: 'C', targetNode: 'D', startTimestamp: 30, endTimestamp: 40, durationSeconds: 10 },
    { caseId: 'Case_X', sourceNode: 'C', targetNode: 'D', startTimestamp: 35, endTimestamp: 45, durationSeconds: 10 },
  ];
  const pairs: ConcurrencyPair[] = [{ activityA: 'B', activityB: 'C' }];
  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);

  // Each case should have 3 tokens (A->B, A->C, B->D, C->D? wait, A->B, A->C, B->D, C->D = 4 tokens each)
  const caseX = enriched.filter(t => t.caseId === 'Case_X');
  const caseY = enriched.filter(t => t.caseId === 'Case_Y');
  assert.strictEqual(caseX.length, 4, 'Case X has 4 enriched tokens');
  assert.strictEqual(caseY.length, 4, 'Case Y has 4 enriched tokens');
  // Check no cross-contamination
  assert.ok(caseX.every(t => t.caseId === 'Case_X'));
  assert.ok(caseY.every(t => t.caseId === 'Case_Y'));
  console.log('✓ Intermixed cases grouping and isolation test passed');
}

// Stress 4: Edge cases: single token, no match, self loops
{
  const tokens: SimulationToken[] = [
    { caseId: 'C3', sourceNode: 'B', targetNode: 'C', startTimestamp: 5, endTimestamp: 10, durationSeconds: 5 },
  ];
  const pairs: ConcurrencyPair[] = [{ activityA: 'B', activityB: 'C' }];
  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);
  // Without prev and next, B->C is eliminated and no fork/join can be made, result is empty
  assert.strictEqual(enriched.length, 0);
  console.log('✓ Isolated token without prev/next test passed');
}

// Stress 5: Concurrency pairs with special characters
{
  const tokens: SimulationToken[] = [
    { caseId: 'C4', sourceNode: 'Start (Initiate)', targetNode: 'Review [Dept A]', startTimestamp: 10, endTimestamp: 20, durationSeconds: 10 },
    { caseId: 'C4', sourceNode: 'Review [Dept A]', targetNode: 'Review [Dept B]', startTimestamp: 20, endTimestamp: 30, durationSeconds: 10 },
    { caseId: 'C4', sourceNode: 'Review [Dept B]', targetNode: 'End / Complete', startTimestamp: 30, endTimestamp: 40, durationSeconds: 10 },
  ];
  const pairs: ConcurrencyPair[] = [{ activityA: 'Review [Dept A]', activityB: 'Review [Dept B]' }];
  const enriched = enrichConcurrentSimulationTokens(tokens, pairs);
  assert.strictEqual(enriched.length, 4);
  assert.strictEqual(enriched.some(t => t.sourceNode === 'Review [Dept A]' && t.targetNode === 'Review [Dept B]'), false);
  console.log('✓ Special characters in activity names test passed');
}

// Stress 6: Bounds calculation with empty, invalid, or infinite timestamps
{
  const emptyBounds = calculateSimulationBounds([]);
  assert.strictEqual(emptyBounds.totalDuration, 0);

  const invalidTokens: SimulationToken[] = [
    { caseId: 'C5', sourceNode: 'A', targetNode: 'B', startTimestamp: NaN, endTimestamp: Infinity, durationSeconds: NaN },
  ];
  const invalidBounds = calculateSimulationBounds(invalidTokens);
  assert.strictEqual(invalidBounds.totalDuration, 0);
  console.log('✓ Bounds calculation NaN/Infinity resilience test passed');
}

// Stress 7: getActiveTokensAtTime progress clamping
{
  const tokens: SimulationToken[] = [
    { caseId: 'C6', sourceNode: 'A', targetNode: 'B', startTimestamp: 10, endTimestamp: 20, durationSeconds: 10 },
  ];
  const atStart = getActiveTokensAtTime(tokens, 10);
  assert.strictEqual(atStart[0].progress, 0.0);
  const atEnd = getActiveTokensAtTime(tokens, 20);
  assert.strictEqual(atEnd[0].progress, 1.0);
  const atMid = getActiveTokensAtTime(tokens, 15);
  assert.strictEqual(atMid[0].progress, 0.5);
  console.log('✓ Progress clamping and interpolation test passed');
}

console.log('ALL ADVERSARIAL STRESS TESTS PASSED!');

