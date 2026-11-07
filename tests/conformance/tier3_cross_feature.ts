import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  validateRuleConsistency,
  buildTrace,
  ConformanceRule,
} from './conformanceHarness.js';

const SUITE_CROSS = 'Tier 3 - Cross-Feature Combinations & Rule Interactions';

test(SUITE_CROSS, 'T3.1 - Pairwise: Mandatory Existence + Directly Follows interaction', () => {
  // Case 1: Has B -> A. Satisfies Mandatory A, satisfies Directly Follows B -> A.
  const case1 = buildTrace('CASE-P1', [
    ['Submit Application', 0],
    ['Verify Documents', 10],
  ]);
  // Case 2: Has Verify Documents without Submit. Satisfies Mandatory Verify, but fails if rule is Submit -> Verify.
  // Wait, if Submit is absent, Submit -> Verify is vacuously satisfied!
  // Case 3: Has Submit Application followed by Cancel (violates DF), but does not have Verify Documents (violates Mandatory).
  const case3 = buildTrace('CASE-P3', [
    ['Submit Application', 0],
    ['Cancel Application', 10],
  ]);

  const rules: ConformanceRule[] = [
    {
      id: 'R-MAND',
      name: 'Verify Documents is mandatory',
      ruleType: 'mandatory',
      activityA: 'Verify Documents',
      isEnabled: true,
    },
    {
      id: 'R-DF',
      name: 'Submit directly followed by Verify',
      ruleType: 'directly_follows',
      activityA: 'Submit Application',
      activityB: 'Verify Documents',
      isEnabled: true,
    },
  ];

  const res = evaluateConformance([...case1, ...case3], rules);
  assertEqual(res.totalCases, 2, '2 cases evaluated');
  assertEqual(res.compliantCases, 1, 'CASE-P1 is compliant');
  assertEqual(res.nonCompliantCases, 1, 'CASE-P3 is non-compliant');
  // CASE-P3 violates both rules: missing mandatory Verify Documents (1) and Submit followed by Cancel (1)
  const case3Record = res.caseAuditRecords.find(c => c.caseId === 'CASE-P3');
  assert(case3Record !== undefined, 'CASE-P3 record must exist');
  assertEqual(case3Record.totalViolations, 2, 'CASE-P3 must have 2 violations');
  assertEqual(case3Record.violatedRuleIds.length, 2, 'Both rule IDs flagged');
});

test(SUITE_CROSS, 'T3.2 - Pairwise: Forbidden Activity + Eventually Follows interaction', () => {
  // Rule 1: Forbidden 'Manual Bypass'
  // Rule 2: Eventually Follows: 'Credit Check' must precede 'Issue Card'
  const rules: ConformanceRule[] = [
    {
      id: 'R-FORB',
      name: 'Manual Bypass forbidden',
      ruleType: 'forbidden',
      activityA: 'Manual Bypass',
      isEnabled: true,
    },
    {
      id: 'R-EF',
      name: 'Credit Check must precede Issue Card',
      ruleType: 'eventually_follows',
      activityA: 'Credit Check',
      activityB: 'Issue Card',
      isEnabled: true,
    },
  ];

  // Trace with forbidden activity AND reversed sequence
  const trace = buildTrace('CASE-FORB-EF', [
    ['Manual Bypass', 0], // Forbidden violation (1)
    ['Issue Card', 10],   // Precedence violation: Issue Card before Credit Check (2)
    ['Credit Check', 20], // Also Credit Check has no subsequent Issue Card (3)
  ]);

  const res = evaluateConformance(trace, rules);
  assertEqual(res.nonCompliantCases, 1, 'Case must be non-compliant');
  assertEqual(res.totalViolations, 3, '1 forbidden violation + 2 eventually-follows violations');
});

test(SUITE_CROSS, 'T3.3 - Pairwise: Multiple nested SLAs on sequential milestones', () => {
  // SLA 1: Submit to First Review <= 1800s (30m)
  // SLA 2: Submit to Final Decision <= 7200s (2h)
  const rules: ConformanceRule[] = [
    {
      id: 'R-SLA-1',
      name: 'First Review within 30m',
      ruleType: 'sla_max_duration',
      activityA: 'Submit Application',
      activityB: 'First Review',
      maxDurationSeconds: 1800,
      isEnabled: true,
    },
    {
      id: 'R-SLA-2',
      name: 'Final Decision within 2h',
      ruleType: 'sla_max_duration',
      activityA: 'Submit Application',
      activityB: 'Final Decision',
      maxDurationSeconds: 7200,
      isEnabled: true,
    },
  ];

  // Trace where First Review took 20m (1200s <= 1800s, OK), but Final Decision took 3h (10800s > 7200s, Violation)
  const trace = buildTrace('CASE-NESTED-SLA', [
    ['Submit Application', 0],
    ['First Review', 20],
    ['Second Review', 100],
    ['Final Decision', 180], // 180m = 3h = 10800s
  ]);

  const res = evaluateConformance(trace, rules);
  assertEqual(res.totalViolations, 1, 'Only SLA 2 breached');
  assertEqual(res.caseAuditRecords[0].violations[0].ruleId, 'R-SLA-2', 'SLA 2 must be identified as violated rule');
});

test(SUITE_CROSS, 'T3.4 - Contradiction Validator: Mandatory vs Forbidden on same activity', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R1',
      name: 'KYC Verification Mandatory',
      ruleType: 'mandatory',
      activityA: 'KYC Verification',
      isEnabled: true,
    },
    {
      id: 'R2',
      name: 'KYC Verification Forbidden',
      ruleType: 'forbidden',
      activityA: 'KYC Verification',
      isEnabled: true,
    },
  ];

  const warnings = validateRuleConsistency(rules);
  assertEqual(warnings.length, 1, 'Validator must detect 1 direct contradiction');
  assert(warnings[0].includes('Contradiction'), 'Warning must indicate Contradiction');
  assert(warnings[0].includes('KYC Verification'), 'Warning must cite the conflicting activity');
});

test(SUITE_CROSS, 'T3.5 - Contradiction Validator: Directly Follows with Forbidden Target', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R-DF',
      name: 'Submit -> Rework',
      ruleType: 'directly_follows',
      activityA: 'Submit Application',
      activityB: 'Rework Application',
      isEnabled: true,
    },
    {
      id: 'R-FORB',
      name: 'Rework Forbidden',
      ruleType: 'forbidden',
      activityA: 'Rework Application',
      isEnabled: true,
    },
    {
      id: 'R-MAND',
      name: 'Submit Mandatory',
      ruleType: 'mandatory',
      activityA: 'Submit Application',
      isEnabled: true,
    },
  ];

  const warnings = validateRuleConsistency(rules);
  assert(warnings.length >= 1, 'Must detect contradiction between required follow target and forbidden activity');
  assert(warnings.some(w => w.includes('Rework Application')), 'Warning must name conflicting activity');
});

test(SUITE_CROSS, 'T3.6 - Contradiction Validator: Non-deterministic sequence conflict (conflicting targets)', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R-DF1',
      name: 'Submit directly followed by FastTrack',
      ruleType: 'directly_follows',
      activityA: 'Submit Application',
      activityB: 'FastTrack Approval',
      isEnabled: true,
    },
    {
      id: 'R-DF2',
      name: 'Submit directly followed by StandardReview',
      ruleType: 'directly_follows',
      activityA: 'Submit Application',
      activityB: 'Standard Review',
      isEnabled: true,
    },
  ];

  const warnings = validateRuleConsistency(rules);
  assertEqual(warnings.length, 1, 'Must detect conflicting directly follows targets');
  assert(warnings[0].includes('conflicting directly-follows targets'), 'Warning cites conflicting targets');
});

test(SUITE_CROSS, 'T3.7 - Non-blocking execution: Audit computes successfully despite contradiction warnings', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R1',
      name: 'KYC Mandatory',
      ruleType: 'mandatory',
      activityA: 'KYC',
      isEnabled: true,
    },
    {
      id: 'R2',
      name: 'KYC Forbidden',
      ruleType: 'forbidden',
      activityA: 'KYC',
      isEnabled: true,
    },
  ];

  const traceWithKYC = buildTrace('CASE-WITH', [['KYC', 0]]);
  const traceWithoutKYC = buildTrace('CASE-WITHOUT', [['Other', 0]]);

  // Non-blocking execution must not throw
  const res = evaluateConformance([...traceWithKYC, ...traceWithoutKYC], rules);
  assertEqual(res.totalCases, 2, 'Both cases evaluated');
  assert(res.warnings.length > 0, 'Audit result contains contradiction warning');
  assertEqual(res.nonCompliantCases, 2, 'Both cases fail (impossible to satisfy both rules)');
  // Case with KYC violates Forbidden KYC
  // Case without KYC violates Mandatory KYC
  assertEqual(res.totalViolations, 2, '2 total violations across the 2 cases');
});

test(SUITE_CROSS, 'T3.8 - Rule toggle isolation: Disabling a rule recalculates fitness instantaneously', () => {
  const trace = buildTrace('CASE-TOGGLE', [
    ['Submit', 0],
    ['Intermediary', 10], // Violates DF Submit -> Review
  ]);

  const rules: ConformanceRule[] = [
    {
      id: 'R-DF',
      name: 'Submit -> Review',
      ruleType: 'directly_follows',
      activityA: 'Submit',
      activityB: 'Review',
      isEnabled: true,
    },
    {
      id: 'R-MAND',
      name: 'Submit is Mandatory',
      ruleType: 'mandatory',
      activityA: 'Submit',
      isEnabled: true,
    },
  ];

  // Both active
  const resBoth = evaluateConformance(trace, rules);
  assertEqual(resBoth.activeRulesCount, 2, '2 active rules');
  assertEqual(resBoth.totalViolations, 1, '1 violation for DF');
  assertRoughlyEqual(resBoth.overallFitness, 0.5, 0.001, 'Fitness with 1 violation out of 2 assertions is 50%');

  // Disable DF rule
  rules[0].isEnabled = false;
  const resOne = evaluateConformance(trace, rules);
  assertEqual(resOne.activeRulesCount, 1, '1 active rule');
  assertEqual(resOne.totalViolations, 0, '0 violations (Mandatory Submit satisfied)');
  assertRoughlyEqual(resOne.overallFitness, 1.0, 0.001, 'Fitness restored to 100%');
});

test(SUITE_CROSS, 'T3.9 - Compound catastrophe: Trace violating all 5 rule types simultaneously', () => {
  const rules: ConformanceRule[] = [
    { id: 'R1', name: 'Mandatory M', ruleType: 'mandatory', activityA: 'M', isEnabled: true },
    { id: 'R2', name: 'Forbidden F', ruleType: 'forbidden', activityA: 'F', isEnabled: true },
    { id: 'R3', name: 'A directly followed by B', ruleType: 'directly_follows', activityA: 'A', activityB: 'B', isEnabled: true },
    { id: 'R4', name: 'A precedes B', ruleType: 'eventually_follows', activityA: 'A', activityB: 'B', isEnabled: true },
    { id: 'R5', name: 'Case lead time <= 60s', ruleType: 'sla_max_duration', maxDurationSeconds: 60, isEnabled: true },
  ];

  // Trace: has F (violates R2), has B without prior A (violates R4), has A followed by C (violates R3), total lead time 3600s (violates R5), lacks M (violates R1)
  const trace = buildTrace('CASE-DOOM', [
    ['F', 0],
    ['B', 10],
    ['A', 20],
    ['C', 60], // 60 minutes = 3600 seconds
  ]);

  const res = evaluateConformance(trace, rules);
  assertEqual(res.activeRulesCount, 5, '5 active rules');
  assertEqual(res.nonCompliantCases, 1, 'Case non-compliant');
  assert(res.totalViolations >= 5, 'At least 5 violations across all 5 rules');
  assertRoughlyEqual(res.overallFitness, 0.0, 0.0001, 'Global fitness clamped to 0.0');
});

test(SUITE_CROSS, 'T3.10 - Golden Path trace: Fully satisfies all 5 rule types with 100% Fitness', () => {
  const rules: ConformanceRule[] = [
    { id: 'R1', name: 'Mandatory KYC', ruleType: 'mandatory', activityA: 'KYC Check', isEnabled: true },
    { id: 'R2', name: 'Forbidden Fraud', ruleType: 'forbidden', activityA: 'Fraud Flag', isEnabled: true },
    { id: 'R3', name: 'Apply -> KYC', ruleType: 'directly_follows', activityA: 'Apply', activityB: 'KYC Check', isEnabled: true },
    { id: 'R4', name: 'KYC precedes Disburse', ruleType: 'eventually_follows', activityA: 'KYC Check', activityB: 'Disburse', isEnabled: true },
    { id: 'R5', name: 'Apply to Disburse <= 3600s', ruleType: 'sla_max_duration', activityA: 'Apply', activityB: 'Disburse', maxDurationSeconds: 3600, isEnabled: true },
  ];

  // Golden path trace: Apply (0m) -> KYC Check (5m = 300s) -> Review (15m = 900s) -> Disburse (30m = 1800s)
  const trace = buildTrace('CASE-GOLDEN', [
    ['Apply', 0],
    ['KYC Check', 5],
    ['Review', 15],
    ['Disburse', 30],
  ]);

  const res = evaluateConformance(trace, rules);
  assertEqual(res.totalViolations, 0, 'Golden path satisfies all 5 rules with 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.0001, 'Global fitness is 100%');
  assertEqual(res.caseAuditRecords[0].violations.length, 0, 'No violation records');
});

test(SUITE_CROSS, 'T3.11 - Per-rule compliance rate divergence across 4 cases', () => {
  const rule1: ConformanceRule = { id: 'R1', name: 'Mandatory X', ruleType: 'mandatory', activityA: 'X', isEnabled: true };
  const rule2: ConformanceRule = { id: 'R2', name: 'Forbidden Y', ruleType: 'forbidden', activityA: 'Y', isEnabled: true };

  // Case 1: has X, no Y (Complies with R1 and R2)
  const c1 = buildTrace('C1', [['X', 0]]);
  // Case 2: no X, no Y (Fails R1, complies with R2)
  const c2 = buildTrace('C2', [['Z', 0]]);
  // Case 3: has X, has Y (Complies with R1, fails R2)
  const c3 = buildTrace('C3', [['X', 0], ['Y', 5]]);
  // Case 4: no X, has Y (Fails R1, fails R2)
  const c4 = buildTrace('C4', [['Y', 0]]);

  const res = evaluateConformance([...c1, ...c2, ...c3, ...c4], [rule1, rule2]);
  assertEqual(res.totalCases, 4, '4 total cases');
  assertEqual(res.compliantCases, 1, 'Only C1 is compliant');
  assertEqual(res.nonCompliantCases, 3, '3 non-compliant cases');

  // Rule 1: satisfied by C1 and C3 -> 2/4 = 50%
  const r1Eval = res.ruleEvaluations.find(r => r.ruleId === 'R1');
  assert(r1Eval !== undefined, 'R1 eval must exist');
  assertEqual(r1Eval.compliancePercentage, 50.0, 'R1 compliance percentage is 50%');
  assertEqual(r1Eval.compliantCases, 2, 'R1 compliant cases is 2');

  // Rule 2: satisfied by C1 and C2 -> 2/4 = 50%
  const r2Eval = res.ruleEvaluations.find(r => r.ruleId === 'R2');
  assert(r2Eval !== undefined, 'R2 eval must exist');
  assertEqual(r2Eval.compliancePercentage, 50.0, 'R2 compliance percentage is 50%');

  // Total assertions = 4 * 2 = 8. Total violations = 4 (C2:1, C3:1, C4:2). Fitness = 1 - 4/8 = 50%
  assertRoughlyEqual(res.overallFitness, 0.5, 0.001, 'Overall fitness is 50%');
});

test(SUITE_CROSS, 'T3.12 - Violation records preserve exact rule metadata and diagnostic strings', () => {
  const trace = buildTrace('CASE-DIAG', [
    ['Activity Alpha', 0],
    ['Activity Gamma', 10], // violates Alpha -> Beta
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-CUSTOM',
    name: 'Alpha directly followed by Beta SOP #42',
    ruleType: 'directly_follows',
    activityA: 'Activity Alpha',
    activityB: 'Activity Beta',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  const v = res.caseAuditRecords[0].violations[0];
  assertEqual(v.ruleId, 'R-DF-CUSTOM', 'Violation retains exact ruleId');
  assertEqual(v.ruleName, 'Alpha directly followed by Beta SOP #42', 'Violation retains rule name');
  assertEqual(v.ruleType, 'directly_follows', 'Violation retains rule type');
  assert(v.description.includes('Activity Gamma'), 'Diagnostic mentions observed activity Gamma');
  assert(v.description.includes('Activity Beta'), 'Diagnostic mentions expected activity Beta');
});

test(SUITE_CROSS, 'T3.13 - Case Lead Time calculation accurately reflects elapsed time between first and last event', () => {
  const trace = buildTrace('CASE-TIME', [
    ['Start', 0],
    ['Middle', 45],
    ['End', 90], // 90 minutes = 5400 seconds
  ]);
  const rule: ConformanceRule = {
    id: 'R-DUMMY',
    name: 'Dummy mandatory',
    ruleType: 'mandatory',
    activityA: 'Start',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.caseAuditRecords[0].durationSeconds, 5400, 'Lead time must equal 5400 seconds');
});

test(SUITE_CROSS, 'T3.14 - Eventually Follows with Forbidden Source and Mandatory Target contradiction warning', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R-EF',
      name: 'Order must precede Delivery',
      ruleType: 'eventually_follows',
      activityA: 'Place Order',
      activityB: 'Deliver Goods',
      isEnabled: true,
    },
    {
      id: 'R-FORB',
      name: 'Place Order Forbidden',
      ruleType: 'forbidden',
      activityA: 'Place Order',
      isEnabled: true,
    },
    {
      id: 'R-MAND',
      name: 'Deliver Goods Mandatory',
      ruleType: 'mandatory',
      activityA: 'Deliver Goods',
      isEnabled: true,
    },
  ];

  const warnings = validateRuleConsistency(rules);
  assert(warnings.some(w => w.includes('Place Order') && w.includes('Deliver Goods')), 'Warning must cite the impossible precedence pairing');
});

test(SUITE_CROSS, 'T3.15 - Mixed Enabled and Disabled rules: disabled rules emit no contradiction warnings', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'R1',
      name: 'Mandatory Task',
      ruleType: 'mandatory',
      activityA: 'Task Alpha',
      isEnabled: true,
    },
    {
      id: 'R2',
      name: 'Forbidden Task',
      ruleType: 'forbidden',
      activityA: 'Task Alpha',
      isEnabled: false, // Disabled!
    },
  ];

  const warnings = validateRuleConsistency(rules);
  assertEqual(warnings.length, 0, 'Disabled contradictory rule must not trigger warnings');
});
