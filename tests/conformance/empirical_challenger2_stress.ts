/**
 * Challenger 2 Empirical Stress Test Suite for Milestone 1:
 * - Contradiction stress testing (non-blocking validator & audit engine resilience)
 * - Complex trace topologies (infinite cyclic loops, self-loops, unordered & simultaneous timestamps)
 * - Mathematical invariants & boundary clamping
 */

import {
  evaluateConformance,
  evaluateConformanceEngine,
  validateRules,
  validateRuleConsistency,
} from '../../src/services/conformanceEngine.js';
import type { EventRecord } from '../../src/types/processMining.js';
import type { ConformanceRule } from '../../src/types/conformance.js';

interface TestResult {
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, msg: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEqual<T>(actual: T, expected: T, msg: string): void {
  const aStr = JSON.stringify(actual);
  const eStr = JSON.stringify(expected);
  if (aStr !== eStr) {
    throw new Error(`${msg}: expected ${eStr}, got ${aStr}`);
  }
}

function assertRoughlyEqual(actual: number, expected: number, tolerance = 1e-5, msg = 'Values differ'): void {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`${msg}: expected ~${expected}, got ${actual}`);
  }
}

async function runTest(name: string, fn: () => void | Promise<void>): Promise<void> {
  const start = performance.now();
  try {
    await fn();
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    results.push({ name, passed: true, durationMs });
    console.log(`  ✓ ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    results.push({ name, passed: false, durationMs, error: err.message });
    console.error(`  ✗ ${name} (${durationMs}ms): ${err.message}`);
  }
}

function makeEvent(case_id: string, activity: string, isoOrDate: string | Date): EventRecord {
  return {
    case_id,
    activity,
    timestamp: typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate,
  };
}

console.log('\n======================================================');
console.log('   CHALLENGER 2: EMPIRICAL STRESS & TOPOLOGY HARNESS  ');
console.log('======================================================\n');

async function main() {
  // -------------------------------------------------------------------------
  // SECTION 1: CONTRADICTION STRESS TESTING
  // -------------------------------------------------------------------------
  console.log('--- [Section 1: Contradiction Stress Testing] ---');

  await runTest('1.1 - Mandatory vs Forbidden on same activity: emits warning & computes non-blockingly', () => {
    const rules: ConformanceRule[] = [
      { id: 'r_mand', name: 'Must Approve', ruleType: 'mandatory', activityA: 'Approve', isEnabled: true },
      { id: 'r_forb', name: 'Never Approve', ruleType: 'forbidden', activityA: 'Approve', isEnabled: true },
    ];

    // Validator check
    const warnings = validateRules(rules);
    assert(warnings.length >= 1, 'Validator must emit warning for Mandatory vs Forbidden');
    const mandForbWarning = warnings.find(w => w.type === 'mandatory_vs_forbidden');
    assert(!!mandForbWarning, 'Warning type must be mandatory_vs_forbidden');
    assertEqual(mandForbWarning?.severity, 'critical', 'Severity must be critical');
    assert(mandForbWarning?.ruleIds.includes('r_mand') && mandForbWarning?.ruleIds.includes('r_forb'), 'Must reference both rule IDs');

    // Trace 1: Has Approve -> Mandatory OK, Forbidden FAILS
    const eventsCase1 = [makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'), makeEvent('C1', 'Approve', '2026-09-01T08:10:00Z')];
    const res1 = evaluateConformance(eventsCase1, rules);
    assertEqual(res1.totalCases, 1, 'Must evaluate 1 case');
    assertEqual(res1.compliantCases, 0, 'Cannot be compliant when contradictory rules exist');
    assertEqual(res1.totalViolations, 1, 'Forbidden rule must be violated once');
    assertRoughlyEqual(res1.overallFitness, 0.5, 1e-5, 'Fitness must be exactly 0.5 (1 violation out of 2 active assertions)');
    assert(res1.warnings.length > 0, 'Warnings must be attached to audit result');

    // Trace 2: Missing Approve -> Mandatory FAILS, Forbidden OK
    const eventsCase2 = [makeEvent('C2', 'Submit', '2026-09-01T08:00:00Z'), makeEvent('C2', 'Reject', '2026-09-01T08:10:00Z')];
    const res2 = evaluateConformance(eventsCase2, rules);
    assertEqual(res2.compliantCases, 0, 'Must not be compliant');
    assertEqual(res2.totalViolations, 1, 'Mandatory rule must be violated once');
    assertRoughlyEqual(res2.overallFitness, 0.5, 1e-5, 'Fitness must be 0.5');

    // Trace 3: Multiple Approves -> Mandatory OK, Forbidden FAILS twice
    const eventsCase3 = [
      makeEvent('C3', 'Approve', '2026-09-01T08:00:00Z'),
      makeEvent('C3', 'Approve', '2026-09-01T08:05:00Z'),
    ];
    const res3 = evaluateConformance(eventsCase3, rules);
    assertEqual(res3.totalViolations, 2, 'Two forbidden violations');
    assertRoughlyEqual(res3.overallFitness, 0.0, 1e-5, 'Clamped to 0.0');

    // Trace 4: Empty trace -> Mandatory FAILS, Forbidden OK
    const res4 = evaluateConformance([], rules);
    assertEqual(res4.totalCases, 0);
    assertEqual(res4.overallFitness, 1.0, '0 cases yields 1.0 baseline');
  });

  await runTest('1.2 - Directly Follows conflicting targets (A -> B and A -> C)', () => {
    const rules: ConformanceRule[] = [
      { id: 'r_ab', name: 'A must go to B', ruleType: 'directly_follows', activityA: 'Audit', activityB: 'Pass', isEnabled: true },
      { id: 'r_ac', name: 'A must go to C', ruleType: 'directly_follows', activityA: 'Audit', activityB: 'Escalate', isEnabled: true },
    ];

    const warnings = validateRules(rules);
    const confWarning = warnings.find(w => w.type === 'conflicting_successors');
    assert(!!confWarning, 'Validator must detect conflicting_successors');
    assertEqual(confWarning?.severity, 'critical', 'Conflicting successors must be critical');

    // Trace with Audit -> Pass
    const eventsB = [
      makeEvent('C_Pass', 'Audit', '2026-09-01T08:00:00Z'),
      makeEvent('C_Pass', 'Pass', '2026-09-01T08:05:00Z'),
    ];
    const resB = evaluateConformance(eventsB, rules);
    assertEqual(resB.totalCases, 1);
    assertEqual(resB.compliantCases, 0, 'Cannot satisfy both conflicting successors');
    assertEqual(resB.totalViolations, 1, 'Rule A->C violated');
    assertRoughlyEqual(resB.overallFitness, 0.5);

    // Trace with Audit -> Escalate
    const eventsC = [
      makeEvent('C_Esc', 'Audit', '2026-09-01T08:00:00Z'),
      makeEvent('C_Esc', 'Escalate', '2026-09-01T08:05:00Z'),
    ];
    const resC = evaluateConformance(eventsC, rules);
    assertEqual(resC.compliantCases, 0);
    assertEqual(resC.totalViolations, 1, 'Rule A->B violated');
    assertRoughlyEqual(resC.overallFitness, 0.5);

    // Trace with Audit -> SomethingElse
    const eventsD = [
      makeEvent('C_Other', 'Audit', '2026-09-01T08:00:00Z'),
      makeEvent('C_Other', 'Ignore', '2026-09-01T08:05:00Z'),
    ];
    const resD = evaluateConformance(eventsD, rules);
    assertEqual(resD.totalViolations, 2, 'Both rules violated');
    assertRoughlyEqual(resD.overallFitness, 0.0);
  });

  await runTest('1.3 - Mutual direct succession cycles (A -> B and B -> A)', () => {
    const rules: ConformanceRule[] = [
      { id: 'r_ab', name: 'Ping to Pong', ruleType: 'directly_follows', activityA: 'Ping', activityB: 'Pong', isEnabled: true },
      { id: 'r_ba', name: 'Pong to Ping', ruleType: 'directly_follows', activityA: 'Pong', activityB: 'Ping', isEnabled: true },
    ];

    const warnings = validateRules(rules);
    const cycleWarning = warnings.find(w => w.type === 'mutual_cycle');
    assert(!!cycleWarning, 'Validator must detect mutual_cycle');
    assertEqual(cycleWarning?.severity, 'warning');

    // Finite trace [Ping, Pong]:
    // Ping -> Pong satisfies r_ab. But terminal Pong has no successor -> r_ba triggers terminal violation!
    const eventsPingPong = [
      makeEvent('C1', 'Ping', '2026-09-01T08:00:00Z'),
      makeEvent('C1', 'Pong', '2026-09-01T08:01:00Z'),
    ];
    const res = evaluateConformance(eventsPingPong, rules);
    assertEqual(res.totalCases, 1);
    assertEqual(res.compliantCases, 0);
    assertEqual(res.totalViolations, 1, 'Terminal event Pong violates Pong->Ping');
    assertRoughlyEqual(res.overallFitness, 0.5);

    // Finite trace [Ping, Pong, Ping, Pong]:
    // Terminal Pong violates r_ba. Total violations = 1.
    const eventsLoop4 = [
      makeEvent('C2', 'Ping', '2026-09-01T08:00:00Z'),
      makeEvent('C2', 'Pong', '2026-09-01T08:01:00Z'),
      makeEvent('C2', 'Ping', '2026-09-01T08:02:00Z'),
      makeEvent('C2', 'Pong', '2026-09-01T08:03:00Z'),
    ];
    const res4 = evaluateConformance(eventsLoop4, rules);
    assertEqual(res4.totalViolations, 1);
    assertRoughlyEqual(res4.overallFitness, 0.5);

    // Unrelated trace [Init, Complete]:
    // Neither Ping nor Pong appears -> vacuously compliant with both!
    const eventsVacuous = [
      makeEvent('C3', 'Init', '2026-09-01T08:00:00Z'),
      makeEvent('C3', 'Complete', '2026-09-01T08:01:00Z'),
    ];
    const resVac = evaluateConformance(eventsVacuous, rules);
    assertEqual(resVac.compliantCases, 1);
    assertEqual(resVac.totalViolations, 0);
    assertRoughlyEqual(resVac.overallFitness, 1.0);
  });

  await runTest('1.4 - Negative, zero, NaN, and Infinite SLA durations', () => {
    const rules: ConformanceRule[] = [
      { id: 'r_zero', name: 'Zero SLA', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: 0, isEnabled: true },
      { id: 'r_neg', name: 'Negative SLA', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: -50, isEnabled: true },
      { id: 'r_nan', name: 'NaN SLA', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: NaN, isEnabled: true },
      { id: 'r_inf', name: 'Inf SLA', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: Infinity, isEnabled: true },
    ];

    const warnings = validateRules(rules);
    const slaWarnings = warnings.filter(w => w.type === 'invalid_sla');
    assert(slaWarnings.length >= 3, `Must flag zero, negative, and NaN/Inf SLA rules (found ${slaWarnings.length})`);

    // Verify engine does not throw, does not produce NaN fitness, computes cleanly
    const events = [
      makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
      makeEvent('C1', 'B', '2026-09-01T08:10:00Z'),
    ];
    const auditRes = evaluateConformance(events, rules);
    assert(Number.isFinite(auditRes.overallFitness), 'Overall fitness must be finite');
    assert(auditRes.overallFitness >= 0.0 && auditRes.overallFitness <= 1.0, 'Fitness clamped to [0, 1]');
    assertEqual(auditRes.totalCases, 1);
  });

  // -------------------------------------------------------------------------
  // SECTION 2: COMPLEX TRACE TOPOLOGIES
  // -------------------------------------------------------------------------
  console.log('\n--- [Section 2: Complex Trace Topologies] ---');

  await runTest('2.1 - Massive cyclic loops: 1,000 cycles (2,000 events) under linear O(N) evaluation', () => {
    const loopEvents: EventRecord[] = [];
    const baseEpoch = 1760000000000;
    const cycleCount = 1000;

    for (let i = 0; i < cycleCount; i++) {
      // Step A
      loopEvents.push(makeEvent('LOOP_CASE', 'Process', new Date(baseEpoch + (i * 2) * 10000)));
      // Step B
      loopEvents.push(makeEvent('LOOP_CASE', 'Verify', new Date(baseEpoch + (i * 2 + 1) * 10000)));
    }
    assertEqual(loopEvents.length, 2000, 'Must have 2,000 events');

    // Rule 1: Process -> Verify (Directly Follows)
    const ruleDF: ConformanceRule = {
      id: 'r_loop_df',
      name: 'Process must directly go to Verify',
      ruleType: 'directly_follows',
      activityA: 'Process',
      activityB: 'Verify',
      isEnabled: true,
    };

    // Rule 2: SLA Process -> Verify <= 15s (each is exactly 10s -> all pass)
    const ruleSLA: ConformanceRule = {
      id: 'r_loop_sla',
      name: 'Process to Verify within 15s',
      ruleType: 'sla_max_duration',
      activityA: 'Process',
      activityB: 'Verify',
      maxDurationSeconds: 15,
      isEnabled: true,
    };

    const startTime = performance.now();
    const result = evaluateConformance(loopEvents, [ruleDF, ruleSLA]);
    const elapsedMs = performance.now() - startTime;

    assertEqual(result.totalCases, 1);
    assertEqual(result.compliantCases, 1, 'Trace should be 100% compliant with both rules');
    assertEqual(result.totalViolations, 0, 'Zero violations in 1,000 cycles');
    assertEqual(result.overallFitness, 1.0);
    assert(elapsedMs < 100, `Execution time must be under 100ms for 2,000 events, took ${elapsedMs.toFixed(2)}ms`);

    // Now test with SLA threshold = 5s (each transition is 10s -> every cycle violates SLA!)
    const ruleStrictSLA: ConformanceRule = {
      ...ruleSLA,
      id: 'r_strict_sla',
      maxDurationSeconds: 5,
    };
    const resStrict = evaluateConformance(loopEvents, [ruleStrictSLA]);
    assertEqual(resStrict.totalViolations, 1000, 'Must record exactly 1,000 SLA violations across 1,000 transitions');
    assertEqual(resStrict.compliantCases, 0);
    assertRoughlyEqual(resStrict.overallFitness, 0.0, 1e-5, 'Clamped to 0.0 fitness');
  });

  await runTest('2.2 - Deep self-loops: 500 consecutive identical activities (A -> A -> A)', () => {
    const selfLoopEvents: EventRecord[] = [];
    const baseEpoch = 1760000000000;
    const count = 500;

    for (let i = 0; i < count; i++) {
      selfLoopEvents.push(makeEvent('SELF_CASE', 'Rework', new Date(baseEpoch + i * 1000)));
    }

    // Rule 1: Directly Follows Rework -> Rework
    // Steps 0..498 are followed by Rework. Step 499 is terminal -> 1 violation!
    const ruleDFSelf: ConformanceRule = {
      id: 'r_self_df',
      name: 'Rework must stay in Rework',
      ruleType: 'directly_follows',
      activityA: 'Rework',
      activityB: 'Rework',
      isEnabled: true,
    };

    const resDF = evaluateConformance(selfLoopEvents, [ruleDFSelf]);
    assertEqual(resDF.totalViolations, 1, 'Terminal event has no successor');
    assertEqual(resDF.compliantCases, 0);
    assertEqual(resDF.caseRecords[0].violations[0].activityIndex, 499, 'Terminal step index is 499');

    // Rule 2: Mandatory Rework (minOccurrences = 500)
    const ruleMand500: ConformanceRule = {
      id: 'r_mand_500',
      name: 'Rework at least 500 times',
      ruleType: 'mandatory',
      activityA: 'Rework',
      minOccurrences: 500,
      isEnabled: true,
    };
    const resMand500 = evaluateConformance(selfLoopEvents, [ruleMand500]);
    assertEqual(resMand500.totalViolations, 0, 'Satisfies 500 minOccurrences');
    assertEqual(resMand500.compliantCases, 1);

    // Rule 3: Mandatory Rework (minOccurrences = 501)
    const ruleMand501: ConformanceRule = {
      id: 'r_mand_501',
      name: 'Rework at least 501 times',
      ruleType: 'mandatory',
      activityA: 'Rework',
      minOccurrences: 501,
      isEnabled: true,
    };
    const resMand501 = evaluateConformance(selfLoopEvents, [ruleMand501]);
    assertEqual(resMand501.totalViolations, 1, 'Fails 501 minOccurrences');

    // Rule 4: Forbidden Rework
    const ruleForbSelf: ConformanceRule = {
      id: 'r_forb_self',
      name: 'No Rework allowed',
      ruleType: 'forbidden',
      activityA: 'Rework',
      isEnabled: true,
    };
    const resForb = evaluateConformance(selfLoopEvents, [ruleForbSelf]);
    assertEqual(resForb.totalViolations, 500, '500 violations recorded');
    assertEqual(resForb.overallFitness, 0.0);
  });

  await runTest('2.3 - Unordered timestamps: engine stably sorts chronologically', () => {
    // 5 events presented in reverse / scrambled order:
    // Expected order: Step1 (08:00), Step2 (08:05), Step3 (08:10), Step4 (08:15), Step5 (08:20)
    const scrambledEvents: EventRecord[] = [
      makeEvent('C_Scramble', 'Step4', '2026-09-01T08:15:00Z'),
      makeEvent('C_Scramble', 'Step2', '2026-09-01T08:05:00Z'),
      makeEvent('C_Scramble', 'Step5', '2026-09-01T08:20:00Z'),
      makeEvent('C_Scramble', 'Step1', '2026-09-01T08:00:00Z'),
      makeEvent('C_Scramble', 'Step3', '2026-09-01T08:10:00Z'),
    ];

    const ruleStep1To2: ConformanceRule = {
      id: 'r_12',
      name: 'Step1 to Step2',
      ruleType: 'directly_follows',
      activityA: 'Step1',
      activityB: 'Step2',
      isEnabled: true,
    };
    const ruleStep4To5: ConformanceRule = {
      id: 'r_45',
      name: 'Step4 to Step5',
      ruleType: 'directly_follows',
      activityA: 'Step4',
      activityB: 'Step5',
      isEnabled: true,
    };

    const res = evaluateConformance(scrambledEvents, [ruleStep1To2, ruleStep4To5]);
    assertEqual(res.compliantCases, 1, 'Must be fully compliant after chronological sorting');
    assertEqual(res.totalViolations, 0);
    assertEqual(res.overallFitness, 1.0);
    assertEqual(res.caseRecords[0].durationSeconds, 1200, '20 minutes lead time');
  });

  await runTest('2.4 - Simultaneous timestamps: delta = 0s behavior and stable ordering', () => {
    const sameTs = '2026-09-01T12:00:00.000Z';
    const simultaneousEvents: EventRecord[] = [
      makeEvent('C_Simul', 'Start', sameTs),
      makeEvent('C_Simul', 'Validate', sameTs),
      makeEvent('C_Simul', 'Finish', sameTs),
    ];

    const ruleDF: ConformanceRule = {
      id: 'r_sim_df',
      name: 'Start directly to Validate',
      ruleType: 'directly_follows',
      activityA: 'Start',
      activityB: 'Validate',
      isEnabled: true,
    };
    const ruleSLA: ConformanceRule = {
      id: 'r_sim_sla',
      name: 'Start to Validate within 10s',
      ruleType: 'sla_max_duration',
      activityA: 'Start',
      activityB: 'Validate',
      maxDurationSeconds: 10,
      isEnabled: true,
    };

    const res = evaluateConformance(simultaneousEvents, [ruleDF, ruleSLA]);
    assertEqual(res.compliantCases, 1, 'Preserves stable order and delta = 0s satisfies SLA <= 10s');
    assertEqual(res.totalViolations, 0);
    assertEqual(res.overallFitness, 1.0);
    assertEqual(res.caseRecords[0].durationSeconds, 0, 'Total lead time is 0s');
  });

  // -------------------------------------------------------------------------
  // SECTION 3: MATHEMATICAL HARMONIZATION & ROBUSTNESS
  // -------------------------------------------------------------------------
  console.log('\n--- [Section 3: Mathematical Harmonization & Robustness] ---');

  await runTest('3.1 - Macro vs Micro fitness harmonization under multi-case multi-violation load', () => {
    const events: EventRecord[] = [
      // Case 1: 0 violations
      makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
      makeEvent('C1', 'B', '2026-09-01T08:10:00Z'),
      // Case 2: 1 violation (missing B)
      makeEvent('C2', 'A', '2026-09-01T08:00:00Z'),
      makeEvent('C2', 'C', '2026-09-01T08:10:00Z'),
      // Case 3: 2 violations (missing A & B, plus forbidden D)
      makeEvent('C3', 'D', '2026-09-01T08:00:00Z'),
      // Case 4: 0 violations
      makeEvent('C4', 'A', '2026-09-01T08:00:00Z'),
      makeEvent('C4', 'B', '2026-09-01T08:10:00Z'),
    ];

    const rules: ConformanceRule[] = [
      { id: 'r1', name: 'Mandatory A', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
      { id: 'r2', name: 'A directly to B', ruleType: 'directly_follows', activityA: 'A', activityB: 'B', isEnabled: true },
      { id: 'r3', name: 'Forbidden D', ruleType: 'forbidden', activityA: 'D', isEnabled: true },
    ];

    const res = evaluateConformance(events, rules);
    assertEqual(res.totalCases, 4);
    assertEqual(res.activeRulesCount, 3);

    // Sum of case fitnesses / totalCases
    const meanCaseFitness = res.caseRecords.reduce((acc, c) => acc + c.fitness, 0) / res.caseRecords.length;
    assertRoughlyEqual(res.overallFitness, meanCaseFitness, 1e-5, 'Overall Fitness must strictly equal mean Case Fitness');
    assertEqual(res.overallFitnessScore, Math.round(res.overallFitness * 1000) / 10);
  });

  await runTest('3.2 - Extreme violation clamping: 5,000 violations in single case strictly clamps to 0.0', () => {
    const extremeEvents: EventRecord[] = [];
    const baseEpoch = 1760000000000;
    for (let i = 0; i < 5000; i++) {
      extremeEvents.push(makeEvent('C_EXTREME', 'Breach', new Date(baseEpoch + i * 100)));
    }

    const rules: ConformanceRule[] = [
      { id: 'r_forb', name: 'Forbidden Breach', ruleType: 'forbidden', activityA: 'Breach', isEnabled: true },
    ];

    const res = evaluateConformance(extremeEvents, rules);
    assertEqual(res.totalViolations, 5000);
    assertEqual(res.overallFitness, 0.0, 'Must clamp to exactly 0.0');
    assertEqual(res.overallFitnessScore, 0.0);
    assertEqual(res.caseRecords[0].fitness, 0.0);
    assertEqual(res.caseRecords[0].fitnessScore, 0.0);
  });

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log('\n======================================================');
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.filter(r => !r.passed).length;
  console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  if (failedCount === 0) {
    console.log('ALL CHALLENGER 2 STRESS TESTS PASSED CLEANLY!');
  } else {
    console.error('FAILURES DETECTED IN CHALLENGER 2 SUITE');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
