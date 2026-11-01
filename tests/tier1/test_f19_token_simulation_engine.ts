/**
 * Tier 1 - Feature 19: Token Simulation & Process Replay Engine Tests.
 * Verifies timeline bounds, virtual time advancement, normalized progression, and loop mechanics.
 */

import {
  TestRegistry,
  assertEqual,
  assert,
} from '../harness/testUtils.js';
import {
  calculateSimulationBounds,
  advanceSimulationTime,
  getActiveTokensAtTime,
} from '../../src/utils/simulationEngine.js';
import type { SimulationToken } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 19: Token Simulation & Process Replay Engine';

const MOCK_TOKENS: SimulationToken[] = [
  {
    caseId: 'CASE-001',
    sourceNode: 'A',
    targetNode: 'B',
    startTimestamp: 1000,
    endTimestamp: 1100,
    durationSeconds: 100,
  },
  {
    caseId: 'CASE-001',
    sourceNode: 'B',
    targetNode: 'C',
    startTimestamp: 1100,
    endTimestamp: 1300,
    durationSeconds: 200,
  },
  {
    caseId: 'CASE-002',
    sourceNode: 'A',
    targetNode: 'B',
    startTimestamp: 1050,
    endTimestamp: 1150,
    durationSeconds: 100,
  },
];

TestRegistry.register(
  SUITE,
  'T1.19.1 - calculateSimulationBounds derives accurate minTime, maxTime, and totalDuration',
  () => {
    const bounds = calculateSimulationBounds(MOCK_TOKENS);
    assertEqual(bounds.minTime, 1000, 'minTime must match lowest start timestamp 1000');
    assertEqual(bounds.maxTime, 1300, 'maxTime must match highest end timestamp 1300');
    assertEqual(bounds.totalDuration, 300, 'totalDuration must be 1300 - 1000 = 300');

    // Empty tokens safe fallback
    const emptyBounds = calculateSimulationBounds([]);
    assert(emptyBounds.totalDuration === 0, 'Empty tokens duration must be 0');
  }
);

TestRegistry.register(
  SUITE,
  'T1.19.2 - getActiveTokensAtTime accurately isolates in-flight tokens at simulated timestamp',
  () => {
    // At T_sim = 1025: only CASE-001 (A->B) is active
    const activeAt1025 = getActiveTokensAtTime(MOCK_TOKENS, 1025);
    assertEqual(activeAt1025.length, 1, 'Only 1 token active at T=1025');
    assertEqual(activeAt1025[0].token.caseId, 'CASE-001');
    assertEqual(activeAt1025[0].token.sourceNode, 'A');

    // At T_sim = 1075: both CASE-001 (A->B) and CASE-002 (A->B) are active!
    const activeAt1075 = getActiveTokensAtTime(MOCK_TOKENS, 1075);
    assertEqual(activeAt1075.length, 2, 'Both tokens active at T=1075');

    // At T_sim = 999 (before start) or 1301 (after end): 0 active
    const activeBefore = getActiveTokensAtTime(MOCK_TOKENS, 999);
    assertEqual(activeBefore.length, 0, 'No tokens active before minTime');

    const activeAfter = getActiveTokensAtTime(MOCK_TOKENS, 1301);
    assertEqual(activeAfter.length, 0, 'No tokens active after maxTime');
  }
);

TestRegistry.register(
  SUITE,
  'T1.19.3 - Normalized progression p in [0, 1] scales accurately along duration',
  () => {
    // Token 0: start=1000, end=1100. At T=1050, progress must be exactly 0.5 (50%)
    const active = getActiveTokensAtTime(MOCK_TOKENS, 1050);
    const token1 = active.find((a) => a.token.caseId === 'CASE-001');
    assert(token1 !== undefined, 'CASE-001 must be active');
    assertEqual(token1.progress, 0.5, 'Progress must be 0.5 halfway through');

    // At T=1000 (start), progress must be 0.0
    const activeStart = getActiveTokensAtTime(MOCK_TOKENS, 1000);
    assertEqual(activeStart[0].progress, 0.0, 'Progress must be 0.0 at exact start');

    // At T=1100 (end), progress must be 1.0
    const activeEnd = getActiveTokensAtTime(MOCK_TOKENS, 1100);
    const token1End = activeEnd.find((a) => a.token.sourceNode === 'A');
    assertEqual(token1End?.progress, 1.0, 'Progress must be 1.0 at exact end');
  }
);

TestRegistry.register(
  SUITE,
  'T1.19.4 - advanceSimulationTime auto-pauses at maxTime when looping is disabled',
  () => {
    const minTime = 1000;
    const maxTime = 1300;
    const isLooping = false;

    // Advance by 1 second at speed 10x -> advance 10s
    const step1 = advanceSimulationTime(1000, 1.0, 10, minTime, maxTime, isLooping);
    assertEqual(step1.nextTime, 1010, 'Must advance by 10s');
    assertEqual(step1.isFinished, false, 'Not finished yet');

    // Advance past maxTime: must clamp to maxTime and finish
    const stepEnd = advanceSimulationTime(1295, 1.0, 10, minTime, maxTime, isLooping);
    assertEqual(stepEnd.nextTime, 1300, 'Must clamp to maxTime');
    assertEqual(stepEnd.isFinished, true, 'isFinished must be true when reaching maxTime');
  }
);

TestRegistry.register(
  SUITE,
  'T1.19.5 - advanceSimulationTime wraps smoothly to minTime when infinite looping is enabled',
  () => {
    const minTime = 1000;
    const maxTime = 1300;
    const isLooping = true;

    // Advance past maxTime (1290 + 20s = 1310): should wrap to 1010
    const stepLoop = advanceSimulationTime(1290, 2.0, 10, minTime, maxTime, isLooping);
    assertEqual(stepLoop.nextTime, 1010, 'Must wrap back to 1010');
    assertEqual(stepLoop.isFinished, false, 'isFinished must remain false during infinite loop');
  }
);
