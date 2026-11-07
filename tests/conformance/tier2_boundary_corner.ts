import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  validateRuleConsistency,
  buildTrace,
  ConformanceRule,
  SimpleEvent,
} from './conformanceHarness.js';

const SUITE_BOUND = 'Tier 2 - Boundary & Corner Cases';

test(SUITE_BOUND, 'T2.1 - Empty event log (0 events, 0 cases) evaluates safely without divide-by-zero', () => {
  const events: SimpleEvent[] = [];
  const rules: ConformanceRule[] = [
    {
      id: 'R1',
      name: 'Mandatory KYC',
      ruleType: 'mandatory',
      activityA: 'KYC Verification',
      isEnabled: true,
    },
    {
      id: 'R2',
      name: 'Submit directly followed by Review',
      ruleType: 'directly_follows',
      activityA: 'Submit',
      activityB: 'Review',
      isEnabled: true,
    },
  ];

  const res = evaluateConformance(events, rules);
  assertEqual(res.totalCases, 0, 'Total cases should be 0');
  assertEqual(res.totalViolations, 0, 'Total violations should be 0');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Fitness must default to 1.0 (100%) when 0 cases');
  assertEqual(res.overallFitnessScore, 100.0, 'Overall fitness score must be 100%');
});

test(SUITE_BOUND, 'T2.2 - 0 rules configured evaluates cleanly with 100% fitness', () => {
  const trace = buildTrace('CASE-01', [
    ['Activity A', 0],
    ['Activity B', 10],
  ]);
  const rules: ConformanceRule[] = [];

  const res = evaluateConformance(trace, rules);
  assertEqual(res.totalCases, 1, 'Total cases should be 1');
  assertEqual(res.activeRulesCount, 0, 'Active rules count should be 0');
  assertEqual(res.totalViolations, 0, 'Total violations should be 0');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Fitness must be 1.0');
  assertEqual(res.caseAuditRecords[0].isCompliant, true, 'Case must be compliant');
});

test(SUITE_BOUND, 'T2.3 - All rules disabled (isEnabled: false) yields 0 active rules', () => {
  const trace = buildTrace('CASE-01', [
    ['Unauthorized Action', 0], // Would normally violate
  ]);
  const rules: ConformanceRule[] = [
    {
      id: 'R1',
      name: 'Forbidden Action',
      ruleType: 'forbidden',
      activityA: 'Unauthorized Action',
      isEnabled: false,
    },
    {
      id: 'R2',
      name: 'Mandatory Missing',
      ruleType: 'mandatory',
      activityA: 'NonExistent',
      enabled: false,
    },
  ];

  const res = evaluateConformance(trace, rules);
  assertEqual(res.activeRulesCount, 0, 'Active rules should be 0');
  assertEqual(res.totalViolations, 0, 'Disabled rules must not generate violations');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Fitness should be 1.0');
});

test(SUITE_BOUND, 'T2.4 - Single-event trace evaluated against directly follows does not crash', () => {
  const trace = buildTrace('CASE-SINGLE', [
    ['Submit Application', 0], // Single event, terminal
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF',
    name: 'Submit -> Review',
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Review Application',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalCases, 1, '1 case evaluated');
  assertEqual(res.totalViolations, 1, 'Terminal event without target triggers 1 violation');
  assertEqual(res.caseAuditRecords[0].traceLength, 1, 'Trace length is 1');
});

test(SUITE_BOUND, 'T2.5 - Cyclic loop trace: repeated A -> B -> A -> B passes clean directly follows', () => {
  const trace = buildTrace('CASE-LOOP', [
    ['Step A', 0],
    ['Step B', 5],
    ['Step A', 10],
    ['Step B', 15],
    ['Step A', 20],
    ['Step B', 25],
    ['End Process', 30],
  ]);
  const rule: ConformanceRule = {
    id: 'R-LOOP',
    name: 'Step A directly followed by Step B',
    ruleType: 'directly_follows',
    activityA: 'Step A',
    activityB: 'Step B',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Every Step A was directly followed by Step B, 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_BOUND, 'T2.6 - Cyclic loop trace with late deviation on 3rd cycle triggers exactly 1 violation', () => {
  const trace = buildTrace('CASE-LOOP-DEV', [
    ['Step A', 0],
    ['Step B', 5],  // Cycle 1: OK
    ['Step A', 10],
    ['Step B', 15], // Cycle 2: OK
    ['Step A', 20],
    ['Step C', 25], // Cycle 3: Deviation! Step A followed by Step C instead of Step B
    ['End Process', 30],
  ]);
  const rule: ConformanceRule = {
    id: 'R-LOOP',
    name: 'Step A directly followed by Step B',
    ruleType: 'directly_follows',
    activityA: 'Step A',
    activityB: 'Step B',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Only cycle 3 deviation triggers violation');
  assertEqual(res.caseAuditRecords[0].violations[0].activityIndex, 4, 'Violation should be on 3rd Step A (index 4)');
});

test(SUITE_BOUND, 'T2.7 - Ping-pong oscillation with forbidden activity counts every occurrence', () => {
  const trace = buildTrace('CASE-PINGPONG', [
    ['Bypass Check', 0],   // 1
    ['Legitimate Action', 5],
    ['Bypass Check', 10],  // 2
    ['Legitimate Action', 15],
    ['Bypass Check', 20],  // 3
  ]);
  const rule: ConformanceRule = {
    id: 'R-FORB',
    name: 'Bypass Check is forbidden',
    ruleType: 'forbidden',
    activityA: 'Bypass Check',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 3, 'All 3 occurrences of forbidden activity must be flagged');
  assertEqual(res.caseAuditRecords[0].violations.length, 3, '3 violation records');
});

test(SUITE_BOUND, 'T2.8 - Zero and negative SLA duration triggers validator warning', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R-SLA-NEG',
      name: 'Negative SLA',
      ruleType: 'sla_max_duration',
      activityA: 'A',
      activityB: 'B',
      maxDurationSeconds: -50,
      isEnabled: true,
    },
    {
      id: 'R-SLA-ZERO',
      name: 'Zero SLA',
      ruleType: 'sla_max_duration',
      activityA: 'A',
      activityB: 'B',
      maxDurationSeconds: 0,
      isEnabled: true,
    },
  ];

  const warnings = validateRuleConsistency(rules);
  assertEqual(warnings.length, 2, 'Validator must emit warnings for both zero and negative SLA');
  assert(warnings[0].includes('non-positive'), 'Warning 1 cites non-positive threshold');
  assert(warnings[1].includes('non-positive'), 'Warning 2 cites non-positive threshold');
});

test(SUITE_BOUND, 'T2.9 - Simultaneous events (identical timestamp, delta = 0s) satisfy positive SLA', () => {
  const trace: SimpleEvent[] = [
    { caseId: 'CASE-SAME-TIME', activity: 'A', timestamp: new Date('2026-03-01T10:00:00.000Z') },
    { caseId: 'CASE-SAME-TIME', activity: 'B', timestamp: new Date('2026-03-01T10:00:00.000Z') },
  ];
  const rule: ConformanceRule = {
    id: 'R-SLA',
    name: 'A to B <= 60s',
    ruleType: 'sla_max_duration',
    activityA: 'A',
    activityB: 'B',
    maxDurationSeconds: 60,
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Delta of 0s satisfies max duration 60s');
});

test(SUITE_BOUND, 'T2.10 - Extreme multi-violation trace clamps Global Fitness strictly to 0.0 (never negative)', () => {
  // Case with 10 forbidden violations under 1 active rule
  const steps: Array<[string, number]> = [];
  for (let i = 0; i < 10; i++) {
    steps.push(['Forbidden Leak', i * 5]);
  }
  const trace = buildTrace('CASE-EXTREME', steps);
  const rule: ConformanceRule = {
    id: 'R-FORB',
    name: 'Forbidden Leak',
    ruleType: 'forbidden',
    activityA: 'Forbidden Leak',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 10, '10 violations recorded');
  assertRoughlyEqual(res.overallFitness, 0.0, 0.0001, 'Fitness must clamp strictly to 0.0, never negative');
  assertEqual(res.overallFitnessScore, 0.0, 'Fitness score must be 0%');
  assertRoughlyEqual(res.caseAuditRecords[0].fitness, 0.0, 0.0001, 'Case fitness must clamp to 0.0');
});

test(SUITE_BOUND, 'T2.11 - Activity names with Unicode, spaces, and special symbols match correctly', () => {
  const trace = buildTrace('CASE-UNICODE', [
    ['Pemeriksaan Dokumen (Tahap 1) — Revisi #2', 0],
    ['Persetujuan Direktur: [Cabang Utama]', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-UNI',
    name: 'Special unicode transition',
    ruleType: 'directly_follows',
    activityA: 'Pemeriksaan Dokumen (Tahap 1) — Revisi #2',
    activityB: 'Persetujuan Direktur: [Cabang Utama]',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Exact Unicode activity names must match cleanly');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_BOUND, 'T2.12 - Case sensitivity: exact activity casing mismatch triggers violation', () => {
  const trace = buildTrace('CASE-CASE', [
    ['approve loan', 0], // lowercase
  ]);
  const rule: ConformanceRule = {
    id: 'R-MAND',
    name: 'Mandatory Approve Loan',
    ruleType: 'mandatory',
    activityA: 'Approve Loan', // Title Case
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Casing mismatch must be treated as missing activity');
});

test(SUITE_BOUND, 'T2.13 - Trace with 50 repetitions of mandatory activity satisfies condition count >= 1', () => {
  const steps: Array<[string, number]> = [];
  for (let i = 0; i < 50; i++) {
    steps.push(['Heartbeat Activity', i]);
  }
  const trace = buildTrace('CASE-50-REPS', steps);
  const rule: ConformanceRule = {
    id: 'R-MAND',
    name: 'Heartbeat must exist',
    ruleType: 'mandatory',
    activityA: 'Heartbeat Activity',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, '50 repetitions satisfies count >= 1 with 0 violations');
});

test(SUITE_BOUND, 'T2.14 - Multiple cases with mixed compliance: Macro Overall Fitness equals mean of case fitness', () => {
  const case1 = buildTrace('CASE-C1', [['A', 0], ['B', 5]]); // Compliant (0 viol)
  const case2 = buildTrace('CASE-C2', [['A', 0], ['C', 5]]); // Non-compliant (1 viol)
  const case3 = buildTrace('CASE-C3', [['A', 0], ['B', 5]]); // Compliant (0 viol)
  const allEvents = [...case1, ...case2, ...case3];

  const rule: ConformanceRule = {
    id: 'R-DF',
    name: 'A -> B',
    ruleType: 'directly_follows',
    activityA: 'A',
    activityB: 'B',
    isEnabled: true,
  };

  const res = evaluateConformance(allEvents, [rule]);
  assertEqual(res.totalCases, 3, 'Total cases is 3');
  assertEqual(res.compliantCases, 2, '2 compliant cases');
  assertEqual(res.nonCompliantCases, 1, '1 non-compliant case');
  assertEqual(res.totalViolations, 1, '1 total violation');

  // Case fitness: case1 = 1.0, case2 = 0.0, case3 = 1.0. Mean = 2/3 = 0.6667
  const caseMean = res.caseAuditRecords.reduce((sum, c) => sum + c.fitness, 0) / 3;
  assertRoughlyEqual(res.overallFitness, caseMean, 0.001, 'Macro Overall Fitness must equal arithmetic mean of Case Fitness');
});

test(SUITE_BOUND, 'T2.15 - Chronological event ordering handles scrambled input timestamp order', () => {
  const events: SimpleEvent[] = [
    { caseId: 'CASE-SCRAMBLED', activity: 'Third Event', timestamp: new Date('2026-03-01T12:00:00Z') },
    { caseId: 'CASE-SCRAMBLED', activity: 'First Event', timestamp: new Date('2026-03-01T10:00:00Z') },
    { caseId: 'CASE-SCRAMBLED', activity: 'Second Event', timestamp: new Date('2026-03-01T11:00:00Z') },
  ];
  const rule: ConformanceRule = {
    id: 'R-DF',
    name: 'First directly followed by Second',
    ruleType: 'directly_follows',
    activityA: 'First Event',
    activityB: 'Second Event',
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 0, 'Events sorted chronologically prior to evaluation: First followed by Second');
});
