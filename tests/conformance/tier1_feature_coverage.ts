import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  buildTrace,
  ConformanceRule,
} from './conformanceHarness.js';

const SUITE_DF = 'Tier 1 - Feature Coverage: Directly Follows Rule (A -> B)';
const SUITE_EF = 'Tier 1 - Feature Coverage: Eventually Follows Rule (A ...-> B)';
const SUITE_ME = 'Tier 1 - Feature Coverage: Mandatory Existence Rule (Count(A) >= 1)';
const SUITE_FA = 'Tier 1 - Feature Coverage: Forbidden Activity Rule (Count(A) == 0)';
const SUITE_SLA = 'Tier 1 - Feature Coverage: SLA Max Duration Rule (dt <= T_max)';

// =========================================================================
// 1. Directly Follows Rule (A -> B)
// =========================================================================

test(SUITE_DF, 'T1.1.1 - Valid direct transition satisfies rule with 0 violations', () => {
  const trace = buildTrace('CASE-01', [
    ['Submit Application', 0],
    ['Verify Documents', 10],
    ['Approve Application', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-1',
    name: 'Submit directly followed by Verify',
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Verify Documents',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'No violations should occur');
  assertEqual(res.compliantCases, 1, 'Case should be compliant');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Fitness should be 100%');
});

test(SUITE_DF, 'T1.1.2 - Intervening activity triggers directly follows violation', () => {
  const trace = buildTrace('CASE-02', [
    ['Submit Application', 0],
    ['Request Missing Info', 10], // Intervening activity
    ['Verify Documents', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-1',
    name: 'Submit directly followed by Verify',
    ruleType: 'directly_follows',
    sourceActivity: 'Submit Application',
    targetActivity: 'Verify Documents',
    enabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Should record exactly 1 violation');
  assertEqual(res.nonCompliantCases, 1, 'Case must be non-compliant');
  assert(res.caseAuditRecords[0].violations[0].description.includes('Request Missing Info'), 'Violation description must cite intervening activity');
  assertRoughlyEqual(res.overallFitness, 0.0, 0.001, 'Fitness with 1 active rule and 1 violation must be 0%');
});

test(SUITE_DF, 'T1.1.3 - Terminal source activity without successor triggers violation', () => {
  const trace = buildTrace('CASE-03', [
    ['Register Customer', 0],
    ['Submit Application', 10], // Last event, nothing follows
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-1',
    name: 'Submit directly followed by Verify',
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Verify Documents',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Terminal event without target must trigger violation');
  assert(res.caseAuditRecords[0].violations[0].description.includes('terminal'), 'Description must indicate terminal step');
});

test(SUITE_DF, 'T1.1.4 - Vacuous satisfaction when source activity is absent', () => {
  const trace = buildTrace('CASE-04', [
    ['Check Identity', 0],
    ['Archive Case', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-1',
    name: 'Submit directly followed by Verify',
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Verify Documents',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Absence of source activity must be vacuously compliant');
  assertEqual(res.compliantCases, 1, 'Case must be compliant');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Fitness should be 100%');
});

test(SUITE_DF, 'T1.1.5 - Multiple occurrences in single trace: one valid, one invalid', () => {
  const trace = buildTrace('CASE-05', [
    ['Submit Application', 0],
    ['Verify Documents', 5], // First: compliant
    ['Rework Application', 10],
    ['Submit Application', 15],
    ['Cancel Application', 20], // Second: non-compliant (followed by Cancel)
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-1',
    name: 'Submit directly followed by Verify',
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Verify Documents',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Exactly 1 violation for the second invalid transition');
  assertEqual(res.compliantCases, 0, 'Case is non-compliant');
});

test(SUITE_DF, 'T1.1.6 - Self-loop repetition violates rule when target differs from source', () => {
  const trace = buildTrace('CASE-06', [
    ['Submit Application', 0],
    ['Submit Application', 5], // Self-loop repetition
    ['Verify Documents', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-DF-1',
    name: 'Submit directly followed by Verify',
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Verify Documents',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'First Submit followed by Submit instead of Verify triggers 1 violation');
});

// =========================================================================
// 2. Eventually Follows Rule (A ...-> B)
// =========================================================================

test(SUITE_EF, 'T1.2.1 - Valid precedence order with intermediate steps complies cleanly', () => {
  const trace = buildTrace('CASE-10', [
    ['Approve Loan', 0],
    ['Perform Background Check', 10],
    ['Risk Assessment', 20],
    ['Disburse Funds', 30],
  ]);
  const rule: ConformanceRule = {
    id: 'R-EF-1',
    name: 'Approve Loan must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Approve Loan',
    activityB: 'Disburse Funds',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Precedence respected, 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_EF, 'T1.2.2 - Inverted order (target occurs before source) triggers precedence violation', () => {
  const trace = buildTrace('CASE-11', [
    ['Disburse Funds', 0], // Disbursed before approval!
    ['Review Documents', 10],
    ['Approve Loan', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-EF-1',
    name: 'Approve Loan must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Approve Loan',
    activityB: 'Disburse Funds',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 2, 'Both inverted precedence and unfulfilled response must trigger violations (total 2)');
  assertEqual(res.caseAuditRecords[0].violations.length, 2, 'Should have 2 violation records');
  assert(res.caseAuditRecords[0].violations[0].description.includes('without prior'), 'Diagnostic message must mention lack of prior source');
  assert(res.caseAuditRecords[0].violations[1].description.includes('never followed'), 'Diagnostic message must mention lack of subsequent target');
});

test(SUITE_EF, 'T1.2.3 - Target activity occurs without source activity in entire trace', () => {
  const trace = buildTrace('CASE-12', [
    ['Initial Check', 0],
    ['Disburse Funds', 10], // Disbursed without any approval ever occurring
    ['Archive File', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-EF-1',
    name: 'Approve Loan must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Approve Loan',
    activityB: 'Disburse Funds',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Occurrence of target without source must trigger violation');
});

test(SUITE_EF, 'T1.2.4 - Forward expectation: source occurs but target never follows', () => {
  const trace = buildTrace('CASE-13', [
    ['Submit Application', 0],
    ['Approve Loan', 10], // Approved but never disbursed!
    ['Process Abandoned', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-EF-1',
    name: 'Approve Loan must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Approve Loan',
    activityB: 'Disburse Funds',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Approved loan without subsequent disbursement triggers violation');
  assert(res.caseAuditRecords[0].violations[0].description.includes('never followed'), 'Diagnostic message must mention unfulfilled following event');
});

test(SUITE_EF, 'T1.2.5 - Vacuous satisfaction when neither activity occurs in trace', () => {
  const trace = buildTrace('CASE-14', [
    ['Consultation Inquiry', 0],
    ['Send Brochure', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-EF-1',
    name: 'Approve Loan must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Approve Loan',
    activityB: 'Disburse Funds',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Neither occurred, vacuously compliant');
  assertEqual(res.compliantCases, 1, 'Case must be compliant');
});

test(SUITE_EF, 'T1.2.6 - Multiple source occurrences followed by target', () => {
  const trace = buildTrace('CASE-15', [
    ['Approve Loan', 0],
    ['Re-Approve Loan', 10],
    ['Approve Loan', 20],
    ['Disburse Funds', 30],
  ]);
  const rule: ConformanceRule = {
    id: 'R-EF-1',
    name: 'Approve Loan must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Approve Loan',
    activityB: 'Disburse Funds',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Target occurred after source, compliant');
});

// =========================================================================
// 3. Mandatory Existence Rule (Count(A) >= 1)
// =========================================================================

test(SUITE_ME, 'T1.3.1 - Mandatory activity present satisfies rule', () => {
  const trace = buildTrace('CASE-20', [
    ['Start', 0],
    ['KYC Identity Verification', 10],
    ['End', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-ME-1',
    name: 'KYC Identity Verification is mandatory',
    ruleType: 'mandatory',
    activityA: 'KYC Identity Verification',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Mandatory activity present, 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_ME, 'T1.3.2 - Mandatory activity absent triggers critical violation', () => {
  const trace = buildTrace('CASE-21', [
    ['Start', 0],
    ['Fast-Track Approval', 10],
    ['End', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-ME-1',
    name: 'KYC Identity Verification is mandatory',
    ruleType: 'mandatory',
    sourceActivity: 'KYC Identity Verification',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Missing mandatory activity must trigger violation');
  assertEqual(res.nonCompliantCases, 1, 'Case must be non-compliant');
  assertEqual(res.caseAuditRecords[0].violations[0].severity, 'critical', 'Severity must be critical');
});

test(SUITE_ME, 'T1.3.3 - Multiple occurrences of mandatory activity satisfies condition', () => {
  const trace = buildTrace('CASE-22', [
    ['KYC Identity Verification', 0],
    ['Document Review', 5],
    ['KYC Identity Verification', 10], // Repeated
  ]);
  const rule: ConformanceRule = {
    id: 'R-ME-1',
    name: 'KYC Identity Verification is mandatory',
    ruleType: 'mandatory',
    activityA: 'KYC Identity Verification',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Satisfies condition count >= 1');
});

test(SUITE_ME, 'T1.3.4 - Custom minOccurrences threshold (minOccurrences = 2)', () => {
  const trace = buildTrace('CASE-23', [
    ['Manager Signoff', 0], // Only 1 signoff
    ['Complete Order', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-ME-2',
    name: 'Two Manager Signoffs required',
    ruleType: 'mandatory',
    activityA: 'Manager Signoff',
    minOccurrences: 2,
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Only 1 signoff found, expected >= 2');
});

test(SUITE_ME, 'T1.3.5 - Single-event trace with mandatory activity satisfies rule', () => {
  const trace = buildTrace('CASE-24', [
    ['KYC Identity Verification', 0],
  ]);
  const rule: ConformanceRule = {
    id: 'R-ME-1',
    name: 'KYC Identity Verification is mandatory',
    ruleType: 'mandatory',
    activityA: 'KYC Identity Verification',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Single event trace with mandatory activity passes');
});

test(SUITE_ME, 'T1.3.6 - Disabled mandatory rule is ignored', () => {
  const trace = buildTrace('CASE-25', [
    ['Start', 0],
    ['End', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-ME-1',
    name: 'KYC Identity Verification is mandatory',
    ruleType: 'mandatory',
    activityA: 'KYC Identity Verification',
    isEnabled: false, // Disabled
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Disabled rule must not evaluate');
  assertEqual(res.activeRulesCount, 0, '0 active rules');
});

// =========================================================================
// 4. Forbidden Activity Rule (Count(A) == 0)
// =========================================================================

test(SUITE_FA, 'T1.4.1 - Forbidden activity absent satisfies rule', () => {
  const trace = buildTrace('CASE-30', [
    ['Standard Order Intake', 0],
    ['Normal Review', 10],
    ['Fulfill Order', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-FA-1',
    name: 'Manual Override is forbidden',
    ruleType: 'forbidden',
    activityA: 'Manual Override',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'No forbidden activity present');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_FA, 'T1.4.2 - Forbidden activity present triggers critical violation', () => {
  const trace = buildTrace('CASE-31', [
    ['Standard Order Intake', 0],
    ['Manual Override', 10], // Forbidden event
    ['Fulfill Order', 20],
  ]);
  const rule: ConformanceRule = {
    id: 'R-FA-1',
    name: 'Manual Override is forbidden',
    ruleType: 'forbidden',
    sourceActivity: 'Manual Override',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Forbidden activity must trigger violation');
  assertEqual(res.nonCompliantCases, 1, 'Case is non-compliant');
  assertEqual(res.caseAuditRecords[0].violations[0].severity, 'critical', 'Severity must be critical');
  assertEqual(res.caseAuditRecords[0].violations[0].activityIndex, 1, 'Offending index must be 1');
});

test(SUITE_FA, 'T1.4.3 - Multiple forbidden occurrences trigger multiple violations', () => {
  const trace = buildTrace('CASE-32', [
    ['Manual Override', 0], // Violation 1
    ['Normal Review', 5],
    ['Manual Override', 10], // Violation 2
    ['Manual Override', 15], // Violation 3
  ]);
  const rule: ConformanceRule = {
    id: 'R-FA-1',
    name: 'Manual Override is forbidden',
    ruleType: 'forbidden',
    activityA: 'Manual Override',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 3, 'Must record 3 violations for 3 occurrences');
});

test(SUITE_FA, 'T1.4.4 - Forbidden activity at initial position in trace', () => {
  const trace = buildTrace('CASE-33', [
    ['Manual Override', 0], // Step 1
    ['Complete Task', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-FA-1',
    name: 'Manual Override is forbidden',
    ruleType: 'forbidden',
    activityA: 'Manual Override',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Detected at step 1');
  assertEqual(res.caseAuditRecords[0].violations[0].activityIndex, 0, 'Index 0 recorded');
});

test(SUITE_FA, 'T1.4.5 - Forbidden activity at terminal position in trace', () => {
  const trace = buildTrace('CASE-34', [
    ['Start Work', 0],
    ['Manual Override', 10], // Step 2 (end)
  ]);
  const rule: ConformanceRule = {
    id: 'R-FA-1',
    name: 'Manual Override is forbidden',
    ruleType: 'forbidden',
    activityA: 'Manual Override',
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Detected at terminal step');
  assertEqual(res.caseAuditRecords[0].violations[0].activityIndex, 1, 'Index 1 recorded');
});

test(SUITE_FA, 'T1.4.6 - Disabled forbidden rule ignores forbidden activities', () => {
  const trace = buildTrace('CASE-35', [
    ['Manual Override', 0],
  ]);
  const rule: ConformanceRule = {
    id: 'R-FA-1',
    name: 'Manual Override is forbidden',
    ruleType: 'forbidden',
    activityA: 'Manual Override',
    isEnabled: false,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Disabled rule produces 0 violations');
});

// =========================================================================
// 5. SLA Max Duration Rule (dt <= T_max)
// =========================================================================

test(SUITE_SLA, 'T1.5.1 - Activity-to-activity transition within SLA passes with 0 violations', () => {
  const trace = buildTrace('CASE-40', [
    ['Submit Claim', 0],
    ['Review Claim', 15], // 15 minutes = 900 seconds
  ]);
  const rule: ConformanceRule = {
    id: 'R-SLA-1',
    name: 'Review within 30 minutes',
    ruleType: 'sla_max_duration',
    activityA: 'Submit Claim',
    activityB: 'Review Claim',
    maxDurationSeconds: 1800, // 30 minutes
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Elapsed 900s <= limit 1800s, 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_SLA, 'T1.5.2 - Activity-to-activity transition exceeding SLA triggers warning violation', () => {
  const trace = buildTrace('CASE-41', [
    ['Submit Claim', 0],
    ['Review Claim', 45], // 45 minutes = 2700 seconds
  ]);
  const rule: ConformanceRule = {
    id: 'R-SLA-1',
    name: 'Review within 30 minutes',
    ruleType: 'sla_max_duration',
    sourceActivity: 'Submit Claim',
    targetActivity: 'Review Claim',
    maxDurationSeconds: 1800, // 30 minutes
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Elapsed 2700s > limit 1800s, triggers 1 violation');
  assertEqual(res.caseAuditRecords[0].violations[0].severity, 'warning', 'SLA violations should be warnings');
  assertEqual(res.caseAuditRecords[0].violations[0].actualDurationSeconds, 2700, 'Actual duration recorded');
  assertEqual(res.caseAuditRecords[0].violations[0].maxDurationSeconds, 1800, 'Max duration recorded');
});

test(SUITE_SLA, 'T1.5.3 - Total case lead-time SLA within threshold passes', () => {
  const trace = buildTrace('CASE-42', [
    ['Start Order', 0],
    ['Process Payment', 60],
    ['Ship Order', 120], // Total lead time = 120 minutes = 7200 seconds
  ]);
  const rule: ConformanceRule = {
    id: 'R-SLA-2',
    name: 'Total case lead time <= 3 hours',
    ruleType: 'sla_max_duration',
    // Neither activityA nor activityB specified -> Case-level SLA
    maxDurationSeconds: 10800, // 3 hours
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Total lead time 7200s <= 10800s, 0 violations');
});

test(SUITE_SLA, 'T1.5.4 - Total case lead-time SLA exceeded triggers violation', () => {
  const trace = buildTrace('CASE-43', [
    ['Start Order', 0],
    ['Process Payment', 120],
    ['Ship Order', 240], // Total lead time = 240 minutes = 14400s
  ]);
  const rule: ConformanceRule = {
    id: 'R-SLA-2',
    name: 'Total case lead time <= 3 hours',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 10800, // 3 hours
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 1, 'Total lead time 14400s > 10800s, triggers violation');
});

test(SUITE_SLA, 'T1.5.5 - Inapplicable SLA: neither source nor target activity present in trace', () => {
  const trace = buildTrace('CASE-44', [
    ['Inquiry', 0],
    ['Close Inquiry', 10],
  ]);
  const rule: ConformanceRule = {
    id: 'R-SLA-1',
    name: 'Review within 30 minutes',
    ruleType: 'sla_max_duration',
    activityA: 'Submit Claim',
    activityB: 'Review Claim',
    maxDurationSeconds: 1800,
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'Neither activity present, SLA rule is inapplicable (0 violations)');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_SLA, 'T1.5.6 - Incomplete SLA: source activity occurs but target never occurs', () => {
  const trace = buildTrace('CASE-45', [
    ['Submit Claim', 0],
    ['Cancel Account', 20], // Claim never reached Review
  ]);
  const rule: ConformanceRule = {
    id: 'R-SLA-1',
    name: 'Review within 30 minutes',
    ruleType: 'sla_max_duration',
    activityA: 'Submit Claim',
    activityB: 'Review Claim',
    maxDurationSeconds: 1800,
    isEnabled: true,
  };

  const res = evaluateConformance(trace, [rule]);
  assertEqual(res.totalViolations, 0, 'SLA transition was never completed, 0 SLA violations');
});
