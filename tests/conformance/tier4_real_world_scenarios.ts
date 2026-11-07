import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  buildTrace,
  ConformanceRule,
} from './conformanceHarness.js';

const SUITE_LOAN = 'Tier 4 - Real-World Scenarios: Banking Loan Approval SOP';
const SUITE_P2P = 'Tier 4 - Real-World Scenarios: Procure-to-Pay (P2P) Compliance';
const SUITE_ITIL = 'Tier 4 - Real-World Scenarios: ITIL Incident Management SLA Audit';

// =========================================================================
// 1. Banking Loan Approval SOP Audit
// =========================================================================

const LOAN_RULES: ConformanceRule[] = [
  {
    id: 'SOP-LOAN-01',
    name: 'Credit Assessment is mandatory',
    ruleType: 'mandatory',
    activityA: 'Credit Assessment',
    isEnabled: true,
  },
  {
    id: 'SOP-LOAN-02',
    name: 'Approve Application directly followed by Generate Loan Agreement',
    ruleType: 'directly_follows',
    activityA: 'Approve Application',
    activityB: 'Generate Loan Agreement',
    isEnabled: true,
  },
  {
    id: 'SOP-LOAN-03',
    name: 'Verify Identity & Documents must precede Disburse Funds',
    ruleType: 'eventually_follows',
    activityA: 'Verify Identity & Documents',
    activityB: 'Disburse Funds',
    isEnabled: true,
  },
  {
    id: 'SOP-LOAN-04',
    name: 'Manual Underwriting Bypass is strictly forbidden',
    ruleType: 'forbidden',
    activityA: 'Manual Underwriting Bypass',
    isEnabled: true,
  },
  {
    id: 'SOP-LOAN-05',
    name: 'Submit Application to Disburse Funds SLA <= 48 Hours',
    ruleType: 'sla_max_duration',
    activityA: 'Submit Application',
    activityB: 'Disburse Funds',
    maxDurationSeconds: 172800, // 48 hours = 172,800 seconds
    isEnabled: true,
  },
];

test(SUITE_LOAN, 'T4.1.1 - Compliant mortgage loan follows all SOP steps within 36 hours', () => {
  // 36 hours = 2160 minutes
  const trace = buildTrace('LOAN-HAPPY-01', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 120],  // 2h
    ['Credit Assessment', 300],            // 5h
    ['Approve Application', 600],          // 10h
    ['Generate Loan Agreement', 605],      // 10h 5m (Direct follow!)
    ['Sign Agreement', 1200],              // 20h
    ['Disburse Funds', 2160],              // 36h (Within 48h SLA)
  ]);

  const res = evaluateConformance(trace, LOAN_RULES);
  assertEqual(res.totalViolations, 0, 'Compliant loan trace has 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is 100% compliant');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Fitness is 100%');
});

test(SUITE_LOAN, 'T4.1.2 - Regulatory breach: Skipping Credit Assessment triggers mandatory defect', () => {
  const trace = buildTrace('LOAN-SKIP-CREDIT', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 60],
    // Skipped Credit Assessment!
    ['Approve Application', 120],
    ['Generate Loan Agreement', 125],
    ['Disburse Funds', 240],
  ]);

  const res = evaluateConformance(trace, LOAN_RULES);
  assertEqual(res.totalViolations, 1, 'Exactly 1 violation for missing Credit Assessment');
  assertEqual(res.nonCompliantCases, 1, 'Case is non-compliant');
  const v = res.caseAuditRecords[0].violations[0];
  assertEqual(v.ruleId, 'SOP-LOAN-01', 'Violated rule is SOP-LOAN-01');
  assertEqual(v.severity, 'critical', 'Mandatory rule violation is critical');
});

test(SUITE_LOAN, 'T4.1.3 - Process deviation: Intervening step after Approval violates directly follows', () => {
  const trace = buildTrace('LOAN-INTERRUPTED', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 60],
    ['Credit Assessment', 120],
    ['Approve Application', 180],
    ['Email Customer Marketing', 185], // Intervening step!
    ['Generate Loan Agreement', 190],
    ['Disburse Funds', 300],
  ]);

  const res = evaluateConformance(trace, LOAN_RULES);
  assertEqual(res.totalViolations, 1, 'Directly follows violation flagged');
  assertEqual(res.caseAuditRecords[0].violations[0].ruleId, 'SOP-LOAN-02', 'Violated SOP-LOAN-02');
});

test(SUITE_LOAN, 'T4.1.4 - Severe fraud violation: Manual Underwriting Bypass executed by officer', () => {
  const trace = buildTrace('LOAN-FRAUD-01', [
    ['Submit Application', 0],
    ['Manual Underwriting Bypass', 30], // Forbidden!
    ['Verify Identity & Documents', 60],
    ['Credit Assessment', 120],
    ['Approve Application', 180],
    ['Generate Loan Agreement', 185],
    ['Disburse Funds', 240],
  ]);

  const res = evaluateConformance(trace, LOAN_RULES);
  assertEqual(res.totalViolations, 1, 'Forbidden activity flagged');
  assertEqual(res.caseAuditRecords[0].violations[0].ruleId, 'SOP-LOAN-04', 'Violated SOP-LOAN-04');
  assertEqual(res.caseAuditRecords[0].violations[0].severity, 'critical', 'Severity is critical');
});

test(SUITE_LOAN, 'T4.1.5 - Operational SLA breach: Slow disbursement taking 72 hours', () => {
  // 72 hours = 4320 minutes = 259,200 seconds (> 172,800s limit)
  const trace = buildTrace('LOAN-SLOW-01', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 120],
    ['Credit Assessment', 300],
    ['Approve Application', 600],
    ['Generate Loan Agreement', 605],
    ['Disburse Funds', 4320], // 72 hours later!
  ]);

  const res = evaluateConformance(trace, LOAN_RULES);
  assertEqual(res.totalViolations, 1, 'SLA exceeded violation flagged');
  assertEqual(res.caseAuditRecords[0].violations[0].ruleId, 'SOP-LOAN-05', 'Violated SOP-LOAN-05');
  assertEqual(res.caseAuditRecords[0].violations[0].severity, 'warning', 'SLA severity is warning');
});

test(SUITE_LOAN, 'T4.1.6 - Loan portfolio aggregation: 5-case cohort calculates precise KPI strip metrics', () => {
  // 3 compliant cases, 2 non-compliant cases
  const c1 = buildTrace('LOAN-C1', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 60],
    ['Credit Assessment', 120],
    ['Approve Application', 180],
    ['Generate Loan Agreement', 185],
    ['Disburse Funds', 300],
  ]);
  const c2 = buildTrace('LOAN-C2', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 60],
    ['Credit Assessment', 120],
    ['Approve Application', 180],
    ['Generate Loan Agreement', 185],
    ['Disburse Funds', 300],
  ]);
  const c3 = buildTrace('LOAN-C3', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 60],
    ['Credit Assessment', 120],
    ['Approve Application', 180],
    ['Generate Loan Agreement', 185],
    ['Disburse Funds', 300],
  ]);
  const c4_noCredit = buildTrace('LOAN-C4', [
    ['Submit Application', 0],
    ['Verify Identity & Documents', 60],
    ['Approve Application', 180],
    ['Generate Loan Agreement', 185],
    ['Disburse Funds', 300],
  ]); // 1 viol
  const c5_bypass = buildTrace('LOAN-C5', [
    ['Submit Application', 0],
    ['Manual Underwriting Bypass', 30],
    ['Verify Identity & Documents', 60],
    ['Credit Assessment', 120],
    ['Approve Application', 180],
    ['Generate Loan Agreement', 185],
    ['Disburse Funds', 300],
  ]); // 1 viol

  const res = evaluateConformance([...c1, ...c2, ...c3, ...c4_noCredit, ...c5_bypass], LOAN_RULES);
  assertEqual(res.totalCases, 5, '5 cases in portfolio');
  assertEqual(res.compliantCases, 3, '3 compliant cases');
  assertEqual(res.nonCompliantCases, 2, '2 non-compliant cases');
  assertEqual(res.totalViolations, 2, '2 total violations across portfolio');

  // Total assertions = 5 cases * 5 rules = 25 assertions. Violations = 2. Fitness = 1 - 2/25 = 23/25 = 0.92 (92%)
  assertRoughlyEqual(res.overallFitness, 0.92, 0.001, 'Overall fitness is 92.0%');
  assertEqual(res.overallFitnessScore, 92.0, 'Overall fitness score is 92.0%');
});

// =========================================================================
// 2. Procure-to-Pay (P2P) Compliance Audit
// =========================================================================

const P2P_RULES: ConformanceRule[] = [
  {
    id: 'P2P-01',
    name: 'Create Purchase Order must precede Receive Goods',
    ruleType: 'eventually_follows',
    activityA: 'Create Purchase Order',
    activityB: 'Receive Goods',
    isEnabled: true,
  },
  {
    id: 'P2P-02',
    name: 'Receive Goods directly followed by Perform 3-Way Match',
    ruleType: 'directly_follows',
    activityA: 'Receive Goods',
    activityB: 'Perform 3-Way Match',
    isEnabled: true,
  },
  {
    id: 'P2P-03',
    name: 'Vendor Due Diligence is mandatory',
    ruleType: 'mandatory',
    activityA: 'Vendor Due Diligence',
    isEnabled: true,
  },
  {
    id: 'P2P-04',
    name: 'Maverick Off-Contract Purchase is strictly forbidden',
    ruleType: 'forbidden',
    activityA: 'Maverick Off-Contract Purchase',
    isEnabled: true,
  },
  {
    id: 'P2P-05',
    name: 'Receive Goods to Release Payment <= 14 Days',
    ruleType: 'sla_max_duration',
    activityA: 'Receive Goods',
    activityB: 'Release Payment',
    maxDurationSeconds: 1209600, // 14 days = 1,209,600s
    isEnabled: true,
  },
];

test(SUITE_P2P, 'T4.2.1 - Standard compliant P2P cycle satisfies all procurement policies', () => {
  const trace = buildTrace('P2P-ORDER-01', [
    ['Vendor Due Diligence', 0],
    ['Create Purchase Order', 100],
    ['Receive Goods', 2000],
    ['Perform 3-Way Match', 2010], // Directly follows!
    ['Approve Invoice', 3000],
    ['Release Payment', 5000],      // Within 14 days
  ]);

  const res = evaluateConformance(trace, P2P_RULES);
  assertEqual(res.totalViolations, 0, '0 violations for compliant P2P trace');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
});

test(SUITE_P2P, 'T4.2.2 - Maverick buying: Goods received prior to Purchase Order creation', () => {
  const trace = buildTrace('P2P-MAVERICK-01', [
    ['Vendor Due Diligence', 0],
    ['Receive Goods', 100],          // Received before PO created!
    ['Perform 3-Way Match', 110],
    ['Create Purchase Order', 500],  // Reactive PO
    ['Release Payment', 1000],
  ]);

  const res = evaluateConformance(trace, P2P_RULES);
  // Precedence violated (Receive Goods occurred before Create PO) + Create PO has no subsequent Receive Goods
  assert(res.totalViolations >= 1, 'Precedence violation must be detected');
  assertEqual(res.compliantCases, 0, 'Case is non-compliant');
});

test(SUITE_P2P, 'T4.2.3 - Direct payment skipping 3-Way Match violates SOP', () => {
  const trace = buildTrace('P2P-SKIP-MATCH', [
    ['Vendor Due Diligence', 0],
    ['Create Purchase Order', 100],
    ['Receive Goods', 500],
    ['Release Payment', 510], // Directly followed by payment, skipped 3-Way Match!
  ]);

  const res = evaluateConformance(trace, P2P_RULES);
  const dfViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'P2P-02');
  assert(dfViolation !== undefined, 'Directly follows violation must be recorded for skipped 3-Way Match');
});

test(SUITE_P2P, 'T4.2.4 - Unvetted vendor: Missing Vendor Due Diligence flags mandatory defect', () => {
  const trace = buildTrace('P2P-UNVETTED', [
    ['Create Purchase Order', 0],
    ['Receive Goods', 1000],
    ['Perform 3-Way Match', 1010],
    ['Release Payment', 2000],
  ]);

  const res = evaluateConformance(trace, P2P_RULES);
  const mandViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'P2P-03');
  assert(mandViolation !== undefined, 'Mandatory missing Vendor Due Diligence flagged');
});

test(SUITE_P2P, 'T4.2.5 - Payment SLA breach: Invoice paid after 20 days exceeds 14-day limit', () => {
  // 20 days = 28,800 minutes = 1,728,000s (> 1,209,600s)
  const trace = buildTrace('P2P-LATE-PAY', [
    ['Vendor Due Diligence', 0],
    ['Create Purchase Order', 100],
    ['Receive Goods', 1000],
    ['Perform 3-Way Match', 1010],
    ['Release Payment', 29800], // 20 days after Receive Goods
  ]);

  const res = evaluateConformance(trace, P2P_RULES);
  const slaViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'P2P-05');
  assert(slaViolation !== undefined, 'SLA 14-day exceeded violation flagged');
  assertEqual(slaViolation?.severity, 'warning', 'SLA warning severity');
});

// =========================================================================
// 3. ITIL Incident Management SLA & Conformance Audit
// =========================================================================

const ITIL_RULES: ConformanceRule[] = [
  {
    id: 'ITIL-01',
    name: 'Incident Triage is mandatory',
    ruleType: 'mandatory',
    activityA: 'Incident Triage',
    isEnabled: true,
  },
  {
    id: 'ITIL-02',
    name: 'Identify Root Cause directly followed by Deploy Hotfix',
    ruleType: 'directly_follows',
    activityA: 'Identify Root Cause',
    activityB: 'Deploy Hotfix',
    isEnabled: true,
  },
  {
    id: 'ITIL-03',
    name: 'Direct Production DB Hotfix is strictly prohibited',
    ruleType: 'forbidden',
    activityA: 'Direct Production DB Hotfix',
    isEnabled: true,
  },
  {
    id: 'ITIL-04',
    name: 'Notify Incident Commander must precede Close Incident',
    ruleType: 'eventually_follows',
    activityA: 'Notify Incident Commander',
    activityB: 'Close Incident',
    isEnabled: true,
  },
  {
    id: 'ITIL-05',
    name: 'P1 Incident Resolution SLA <= 2 Hours',
    ruleType: 'sla_max_duration',
    // Case-level SLA: total lead time <= 7200s (2h)
    maxDurationSeconds: 7200,
    isEnabled: true,
  },
];

test(SUITE_ITIL, 'T4.3.1 - Rapid P1 incident resolved cleanly under 1 hour', () => {
  // 45 minutes = 2700s
  const trace = buildTrace('INC-P1-001', [
    ['Detect Alert', 0],
    ['Incident Triage', 5],
    ['Notify Incident Commander', 10],
    ['Identify Root Cause', 20],
    ['Deploy Hotfix', 25], // Directly follows!
    ['Verify Service Recovery', 35],
    ['Close Incident', 45], // Preceded by Notify IC, total duration 45m <= 2h
  ]);

  const res = evaluateConformance(trace, ITIL_RULES);
  assertEqual(res.totalViolations, 0, 'Clean resolution has 0 violations');
  assertEqual(res.compliantCases, 1, 'Case is compliant');
  assertRoughlyEqual(res.overallFitness, 1.0, 0.001, '100% Fitness');
});

test(SUITE_ITIL, 'T4.3.2 - Rogue action: Direct Production DB Hotfix triggers critical security violation', () => {
  const trace = buildTrace('INC-ROGUE-002', [
    ['Detect Alert', 0],
    ['Incident Triage', 5],
    ['Direct Production DB Hotfix', 15], // Forbidden activity!
    ['Close Incident', 30],
  ]);

  const res = evaluateConformance(trace, ITIL_RULES);
  const forbViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'ITIL-03');
  assert(forbViolation !== undefined, 'Forbidden DB hotfix flagged');
  assertEqual(forbViolation?.severity, 'critical', 'Critical security violation');
});

test(SUITE_ITIL, 'T4.3.3 - Unnotified closure: Incident Closed without Commander notification', () => {
  const trace = buildTrace('INC-UNNOTIFIED-003', [
    ['Detect Alert', 0],
    ['Incident Triage', 5],
    ['Identify Root Cause', 15],
    ['Deploy Hotfix', 20],
    ['Close Incident', 30], // Closed without Notify Incident Commander!
  ]);

  const res = evaluateConformance(trace, ITIL_RULES);
  const precViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'ITIL-04');
  assert(precViolation !== undefined, 'Missing Commander notification before close flagged');
});

test(SUITE_ITIL, 'T4.3.4 - Skipped Triage: Engineer attempts direct resolution without triage', () => {
  const trace = buildTrace('INC-NO-TRIAGE-004', [
    ['Detect Alert', 0],
    ['Identify Root Cause', 15],
    ['Deploy Hotfix', 20],
    ['Notify Incident Commander', 25],
    ['Close Incident', 30],
  ]);

  const res = evaluateConformance(trace, ITIL_RULES);
  const mandViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'ITIL-01');
  assert(mandViolation !== undefined, 'Missing Incident Triage flagged');
});

test(SUITE_ITIL, 'T4.3.5 - Outage SLA breach: Prolonged incident lasting 5 hours exceeds 2-hour SLA', () => {
  // 300 minutes = 18,000s (> 7,200s limit)
  const trace = buildTrace('INC-OUTAGE-005', [
    ['Detect Alert', 0],
    ['Incident Triage', 10],
    ['Notify Incident Commander', 20],
    ['Identify Root Cause', 120],
    ['Deploy Hotfix', 130],
    ['Close Incident', 300], // 5 hours later
  ]);

  const res = evaluateConformance(trace, ITIL_RULES);
  const slaViolation = res.caseAuditRecords[0].violations.find(v => v.ruleId === 'ITIL-05');
  assert(slaViolation !== undefined, 'Case-level SLA violation flagged');
  assert(slaViolation?.description.includes('exceeded SLA threshold'), 'Diagnostic mentions case lead time');
});
