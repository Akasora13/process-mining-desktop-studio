import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  evaluateConformanceEngine,
  validateRules,
  validateRuleConsistency,
} from '../../src/services/conformanceEngine.js';
import { evaluateConformance as evaluateConformanceViaTauriApi } from '../../src/services/tauriApi.js';
import type { EventRecord } from '../../src/types/processMining.js';
import type { ConformanceRule } from '../../src/types/conformance.js';

const SUITE = 'Milestone 1 - Production Conformance Engine & Parity Verification';

function makeEvent(case_id: string, activity: string, iso: string): EventRecord {
  return {
    case_id,
    activity,
    timestamp: new Date(iso),
  };
}

test(SUITE, 'M1.1 - Directly Follows evaluation logic parity', () => {
  const events = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'B', '2026-09-01T08:10:00Z'),
    makeEvent('C2', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'C', '2026-09-01T08:05:00Z'),
    makeEvent('C2', 'B', '2026-09-01T08:10:00Z'),
    makeEvent('C3', 'A', '2026-09-01T08:00:00Z'), // terminal A
  ];
  const rule: ConformanceRule = {
    id: 'r1',
    name: 'A directly to B',
    ruleType: 'directly_follows',
    activityA: 'A',
    activityB: 'B',
    isEnabled: true,
  };
  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 3);
  assertEqual(result.compliantCasesCount, 1); // C1
  assertEqual(result.nonCompliantCasesCount, 2); // C2 and C3
  assertEqual(result.totalViolationsCount, 2);
  assertRoughlyEqual(result.overallFitness, 1 - 2 / 3);
});

test(SUITE, 'M1.2 - Eventually Follows precedence and response parity', () => {
  const events = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'X', '2026-09-01T08:05:00Z'),
    makeEvent('C1', 'B', '2026-09-01T08:10:00Z'),
    makeEvent('C2', 'B', '2026-09-01T08:00:00Z'), // B without A (precedence violation)
    makeEvent('C2', 'A', '2026-09-01T08:10:00Z'), // A without subsequent B (response violation)
    makeEvent('C3', 'A', '2026-09-01T08:00:00Z'), // A without B
    makeEvent('C4', 'Z', '2026-09-01T08:00:00Z'), // Vacuous
  ];
  const rule: ConformanceRule = {
    id: 'r1',
    name: 'A eventually to B',
    ruleType: 'eventually_follows',
    activityA: 'A',
    activityB: 'B',
    isEnabled: true,
  };
  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 4);
  assertEqual(result.compliantCasesCount, 2); // C1 and C4
  assertEqual(result.nonCompliantCasesCount, 2); // C2 and C3
  assertEqual(result.totalViolationsCount, 3); // C2 (2) + C3 (1)
  assertRoughlyEqual(result.overallFitness, 1.0 - 3 / 4);
});

test(SUITE, 'M1.3 - Mandatory Existence with custom minOccurrences', () => {
  const events = [
    makeEvent('C1', 'Sign', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Sign', '2026-09-01T08:05:00Z'),
    makeEvent('C2', 'Sign', '2026-09-01T08:00:00Z'), // only 1 sign
  ];
  const rule: ConformanceRule = {
    id: 'r_mand',
    name: 'Dual signature required',
    ruleType: 'mandatory',
    activityA: 'Sign',
    minOccurrences: 2,
    isEnabled: true,
  };
  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);
  assertEqual(result.totalViolations, 1);
});

test(SUITE, 'M1.4 - Forbidden Activity multiple violations per trace', () => {
  const events = [
    makeEvent('C1', 'Bypass', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Bypass', '2026-09-01T08:05:00Z'),
    makeEvent('C2', 'Normal', '2026-09-01T08:00:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'r_forbid',
    name: 'No Bypass allowed',
    ruleType: 'forbidden',
    activityA: 'Bypass',
    isEnabled: true,
  };
  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);
  assertEqual(result.totalViolations, 2);
});

test(SUITE, 'M1.5 - SLA Max Duration activity-to-activity and case lead time', () => {
  const events = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'B', '2026-09-01T08:30:00Z'), // 1800s <= 3600s -> OK
    makeEvent('C2', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'B', '2026-09-01T10:00:00Z'), // 7200s > 3600s -> Violation
  ];
  const rulePair: ConformanceRule = {
    id: 'r_sla_pair',
    name: 'A to B under 1 hour',
    ruleType: 'sla_max_duration',
    activityA: 'A',
    activityB: 'B',
    maxDurationSeconds: 3600,
    isEnabled: true,
  };
  const resPair = evaluateConformance(events, [rulePair]);
  assertEqual(resPair.totalCases, 2);
  assertEqual(resPair.compliantCases, 1);
  assertEqual(resPair.nonCompliantCases, 1);
  assertEqual(resPair.totalViolations, 1);

  // Case-level SLA
  const ruleCase: ConformanceRule = {
    id: 'r_sla_case',
    name: 'Total Case under 1 hour',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 3600,
    isEnabled: true,
  };
  const resCase = evaluateConformance(events, [ruleCase]);
  assertEqual(resCase.totalCases, 2);
  assertEqual(resCase.compliantCases, 1);
  assertEqual(resCase.nonCompliantCases, 1);
  assertEqual(resCase.totalViolations, 1);
});

test(SUITE, 'M1.6 - Global Fitness mathematical invariants and zero-state clamping', () => {
  const events = [makeEvent('C1', 'A', '2026-09-01T08:00:00Z')];

  // 0 rules configured
  const res0 = evaluateConformanceEngine(events, []);
  assertEqual(res0.overallFitness, 1.0, '0 rules must yield 1.0 fitness');
  assertEqual(res0.overallFitnessScore, 100.0);

  // 0 events in log
  const resEmpty = evaluateConformanceEngine([], [
    { id: 'r1', name: 'M', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
  ]);
  assertEqual(resEmpty.overallFitness, 1.0, '0 cases must yield 1.0 fitness');
  assertEqual(resEmpty.totalCases, 0);

  // Extreme violations clamped strictly to 0.0
  const extremeEvents = [
    makeEvent('C1', 'Bad', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Bad', '2026-09-01T08:01:00Z'),
    makeEvent('C1', 'Bad', '2026-09-01T08:02:00Z'),
  ];
  const resExtreme = evaluateConformance(extremeEvents, [
    { id: 'r1', name: 'Forbidden Bad', ruleType: 'forbidden', activityA: 'Bad', isEnabled: true },
  ]);
  assertEqual(resExtreme.overallFitness, 0.0, 'Must clamp to 0.0');

  // Arithmetic mean invariant
  const multiEvents = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'B', '2026-09-01T08:00:00Z'),
  ];
  const rules: ConformanceRule[] = [
    { id: 'r1', name: 'Mandatory A', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
    { id: 'r2', name: 'Mandatory B', ruleType: 'mandatory', activityA: 'B', isEnabled: true },
  ];
  const resMulti = evaluateConformance(multiEvents, rules);
  const meanCaseFitness =
    resMulti.caseRecords.reduce((acc, c) => acc + c.fitness, 0) / resMulti.caseRecords.length;
  assertRoughlyEqual(resMulti.overallFitness, meanCaseFitness, 1e-5, 'Overall Fitness must equal mean of Case Fitness');
});

test(SUITE, 'M1.7 - Contradiction Validator detects all 6 conflict categories non-blockingly', () => {
  const rules: ConformanceRule[] = [
    // 1. Mandatory vs Forbidden
    { id: 'r1', name: 'Review Mandatory', ruleType: 'mandatory', activityA: 'Review', isEnabled: true },
    { id: 'r2', name: 'Review Forbidden', ruleType: 'forbidden', activityA: 'Review', isEnabled: true },
    // 2. Sequence vs Forbidden
    { id: 'r3', name: 'Submit to Cancel', ruleType: 'directly_follows', activityA: 'Submit', activityB: 'Cancel', isEnabled: true },
    { id: 'r4', name: 'Cancel Forbidden', ruleType: 'forbidden', activityA: 'Cancel', isEnabled: true },
    // 3. Conflicting Successors
    { id: 'r5', name: 'A to B', ruleType: 'directly_follows', activityA: 'Approve', activityB: 'Notify', isEnabled: true },
    { id: 'r6', name: 'A to C', ruleType: 'directly_follows', activityA: 'Approve', activityB: 'Archive', isEnabled: true },
    // 4. Mutual Cycle
    { id: 'r7', name: 'Ping to Pong', ruleType: 'directly_follows', activityA: 'Ping', activityB: 'Pong', isEnabled: true },
    { id: 'r8', name: 'Pong to Ping', ruleType: 'directly_follows', activityA: 'Pong', activityB: 'Ping', isEnabled: true },
    // 5. Invalid SLA
    { id: 'r9', name: 'Invalid SLA', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: -10, isEnabled: true },
    // 6. Duplicate Rule
    { id: 'r10', name: 'Review Mandatory Dupe', ruleType: 'mandatory', activityA: 'Review', isEnabled: true },
  ];

  const conflictWarnings = validateRules(rules);
  assert(conflictWarnings.length >= 6, 'Must detect all contradiction classes');
  assert(conflictWarnings.some(w => w.type === 'mandatory_vs_forbidden'));
  assert(conflictWarnings.some(w => w.type === 'sequence_vs_forbidden'));
  assert(conflictWarnings.some(w => w.type === 'conflicting_successors'));
  assert(conflictWarnings.some(w => w.type === 'mutual_cycle'));
  assert(conflictWarnings.some(w => w.type === 'invalid_sla'));
  assert(conflictWarnings.some(w => w.type === 'duplicate_rule'));

  const stringWarnings = validateRuleConsistency(rules);
  assertEqual(stringWarnings.length, conflictWarnings.length);

  // Non-blocking execution
  const events = [makeEvent('C1', 'Review', '2026-09-01T08:00:00Z')];
  const auditRes = evaluateConformance(events, rules);
  assert(auditRes.warnings.length > 0, 'Must attach warnings');
  assertEqual(auditRes.totalCases, 1, 'Audit must proceed successfully');
});

test(SUITE, 'M1.8 - evaluateConformance via tauriApi with dual signature', async () => {
  const events = [
    makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Approve', '2026-09-01T08:30:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'r_api',
    name: 'Submit Mandatory',
    ruleType: 'mandatory',
    activityA: 'Submit',
    isEnabled: true,
  };

  // Signature 1: (events, rules)
  const res1 = await evaluateConformanceViaTauriApi(events, [rule]);
  assertEqual(res1.totalCases, 1);
  assertEqual(res1.compliantCases, 1);
  assertEqual(res1.overallFitness, 1.0);

  // Signature 2: ({ events, rules })
  const res2 = await evaluateConformanceViaTauriApi({ events, rules: [rule] });
  assertEqual(res2.totalCases, 1);
  assertEqual(res2.compliantCases, 1);
  assertEqual(res2.overallFitness, 1.0);
});
