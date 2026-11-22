/**
 * Tier 1 - Feature 33: Conformance Auto-Whitelist & Canvas Case Inspection Overlay
 *
 * Comprehensive empirical test suite covering:
 * - T33.1: Contextual Auto-Whitelist Creation & Scoping (case-specific vs global).
 * - T33.2: Immediate Reactive Re-Audit & Forensic Violation Retention.
 * - T33.3: 1-Click Undo Reversal & State Restoration.
 * - T33.4: Augmented Case Graph Synthesis with Temporary Activities & Rework Deduplication.
 * - T33.5: ELK Hierarchical Non-Collision Sugiyama Layout.
 * - T33.6: Adoption to Baseline & .pms Persistence Round-Trip.
 */

import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  filterWhitelistedViolations,
  evaluateRuleOnCase,
} from '../../src/services/conformanceEngine.js';
import {
  buildAugmentedCaseGraph,
  calculateBpmnLayout,
  buildGoldenVariantGraph,
} from '../../src/utils/bpmnLayout.js';
import {
  serializeProject,
  deserializeProject,
} from '../../src/services/projectStorage.js';
import type {
  ConformanceRule,
  WhitelistedException,
  RuleViolation,
} from '../../src/types/conformance.js';
import type { EventRecord } from '../../src/types/processMining.js';
import type { BpmnLayoutNode, BpmnLayoutEdge } from '../../src/utils/bpmnLayout.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_T33_1 = 'Tier 1 - Feature 33.1: Contextual Auto-Whitelist Creation & Scoping';
const SUITE_T33_2 = 'Tier 1 - Feature 33.2: Immediate Reactive Re-Audit & Forensic Retention';
const SUITE_T33_3 = 'Tier 1 - Feature 33.3: 1-Click Undo Reversal';
const SUITE_T33_4 = 'Tier 1 - Feature 33.4: Augmented Case Graph Synthesis & Rework Deduplication';
const SUITE_T33_5 = 'Tier 1 - Feature 33.5: ELK Hierarchical Non-Collision Layout';
const SUITE_T33_6 = 'Tier 1 - Feature 33.6: Adoption to Baseline & .pms Persistence Round-Trip';
const SUITE_T33_7 = 'Tier 1 - Feature 33.7: Start and End Activity Badges';

function makeEv(case_id: string, activity: string, iso: string, resource: string = 'Agent_1'): EventRecord {
  return {
    case_id,
    activity,
    timestamp: iso,
    resource,
  };
}

// Baseline SOP Rules
const RULE_MANDATORY_PAYMENT: ConformanceRule = {
  id: 'rule_mandatory_payment',
  name: 'Mandatory Payment',
  ruleType: 'mandatory',
  sourceActivity: 'Payment Received',
  severity: 'critical',
  enabled: true,
};

const RULE_FOLLOWS_SHIP: ConformanceRule = {
  id: 'rule_follows_ship',
  name: 'Payment Directly Follows Order',
  ruleType: 'directly_follows',
  sourceActivity: 'Order Placed',
  targetActivity: 'Payment Received',
  severity: 'critical',
  enabled: true,
};

const RULE_FORBIDDEN_CANCEL_AFTER_SHIP: ConformanceRule = {
  id: 'rule_forbidden_transition',
  name: 'Forbidden Cancel After Ship',
  ruleType: 'forbidden_transition',
  sourceActivity: 'Order Shipped',
  targetActivity: 'Order Cancelled',
  severity: 'critical',
  enabled: true,
};

// =============================================================================
// T33.1: Contextual Auto-Whitelist Creation & Scoping
// =============================================================================

test(SUITE_T33_1, 'T33.1.1 - Case-scoped whitelist pardons only designated case while keeping peer cases penalized', async () => {
  // Case C1: Order Placed -> Payment Received -> Order Shipped
  // Case C2: Order Placed -> Manual Review -> Order Shipped (Violates rule_follows_ship & rule_mandatory_payment)
  // Case C3: Order Placed -> Manual Review -> Order Shipped (Identical violation on different case)
  const events: EventRecord[] = [
    makeEv('C1', 'Order Placed', '2026-03-01T10:00:00Z'),
    makeEv('C1', 'Payment Received', '2026-03-01T10:05:00Z'),
    makeEv('C1', 'Order Shipped', '2026-03-01T10:10:00Z'),

    makeEv('C2', 'Order Placed', '2026-03-01T11:00:00Z'),
    makeEv('C2', 'Manual Review', '2026-03-01T11:05:00Z'),
    makeEv('C2', 'Order Shipped', '2026-03-01T11:10:00Z'),

    makeEv('C3', 'Order Placed', '2026-03-01T12:00:00Z'),
    makeEv('C3', 'Manual Review', '2026-03-01T12:05:00Z'),
    makeEv('C3', 'Order Shipped', '2026-03-01T12:10:00Z'),
  ];

  const rules = [RULE_FOLLOWS_SHIP, RULE_MANDATORY_PAYMENT];

  // Initial audit: C1 compliant, C2 & C3 non-compliant
  const initialAudit = await evaluateConformance(events, rules);
  assertEqual(initialAudit.compliantCases, 1, 'Only C1 should be compliant initially');
  assertEqual(initialAudit.nonCompliantCases, 2, 'C2 and C3 must be non-compliant');

  // Auto-whitelist rule_follows_ship specifically for Case C2
  const case2Exception: WhitelistedException = {
    id: 'exc_c2_follows',
    type: 'rule',
    caseId: 'C2',
    ruleId: 'rule_follows_ship',
    reason: 'Authorized manual verification step for VIP order C2',
    approvedBy: 'Lead Auditor',
    approvedAt: new Date().toISOString(),
  };

  const reAudit = await evaluateConformance(events, rules, undefined, [case2Exception]);
  const c2Record = reAudit.caseRecords.find((r) => r.caseId === 'C2');
  const c3Record = reAudit.caseRecords.find((r) => r.caseId === 'C3');

  assert(Boolean(c2Record), 'C2 record must exist');
  assert(Boolean(c3Record), 'C3 record must exist');

  // Verify C2 active violations excludes rule_follows_ship
  const c2ActiveViolations = filterWhitelistedViolations(c2Record!.violations, [case2Exception], 'C2').activeViolations;
  const c2Whitelisted = filterWhitelistedViolations(c2Record!.violations, [case2Exception], 'C2').whitelistedViolations;
  assert(c2Whitelisted.some((v) => v.ruleId === 'rule_follows_ship'), 'rule_follows_ship must be whitelisted for C2');
  assert(!c2ActiveViolations.some((v) => v.ruleId === 'rule_follows_ship'), 'rule_follows_ship must not be active for C2');

  // Verify C3 still has rule_follows_ship active (scoping isolation)
  const c3ActiveViolations = filterWhitelistedViolations(c3Record!.violations, [case2Exception], 'C3').activeViolations;
  assert(c3ActiveViolations.some((v) => v.ruleId === 'rule_follows_ship'), 'rule_follows_ship MUST remain penalized on C3');
});

test(SUITE_T33_1, 'T33.1.2 - Global whitelist exception pardons all cases dataset-wide', async () => {
  const events: EventRecord[] = [
    makeEv('C1', 'Order Placed', '2026-03-01T10:00:00Z'),
    makeEv('C1', 'Payment Received', '2026-03-01T10:05:00Z'),
    makeEv('C2', 'Order Placed', '2026-03-01T11:00:00Z'),
    makeEv('C2', 'Manual Check', '2026-03-01T11:05:00Z'),
    makeEv('C3', 'Order Placed', '2026-03-01T12:00:00Z'),
    makeEv('C3', 'Manual Check', '2026-03-01T12:05:00Z'),
  ];
  const rules = [RULE_FOLLOWS_SHIP];

  // Global exception (caseId undefined)
  const globalException: WhitelistedException = {
    id: 'exc_global_follows',
    type: 'rule',
    ruleId: 'rule_follows_ship',
    reason: 'Policy change: Orders may follow alternative initial checks',
    approvedBy: 'Chief Risk Officer',
    approvedAt: new Date().toISOString(),
  };

  const reAudit = await evaluateConformance(events, rules, undefined, [globalException]);
  assertEqual(reAudit.compliantCases, 3, 'All 3 cases must be compliant under global exception');
  assertEqual(reAudit.nonCompliantCases, 0, 'No non-compliant cases remaining');
  assertRoughlyEqual(reAudit.overallFitness, 1.0, 0.01, 'Overall fitness must reach 100%');
});

test(SUITE_T33_1, 'T33.1.3 - Transition deviation whitelist matches deterministic source & target activities without regex scraping', async () => {
  const events: EventRecord[] = [
    makeEv('C1', 'Order Shipped', '2026-03-01T10:00:00Z'),
    makeEv('C1', 'Order Cancelled', '2026-03-01T10:05:00Z'),
    makeEv('C2', 'Order Shipped', '2026-03-01T11:00:00Z'),
    makeEv('C2', 'Order Cancelled', '2026-03-01T11:05:00Z'),
  ];
  const rules = [RULE_FORBIDDEN_CANCEL_AFTER_SHIP];

  // Scoped specifically to C1's Order Shipped -> Order Cancelled transition
  const deviationException: WhitelistedException = {
    id: 'exc_c1_cancel_dev',
    type: 'deviation',
    caseId: 'C1',
    sourceActivity: 'Order Shipped',
    targetActivity: 'Order Cancelled',
    reason: 'Recall notice exception for C1',
    approvedBy: 'Compliance Lead',
    approvedAt: new Date().toISOString(),
  };

  const audit = await evaluateConformance(events, rules, undefined, [deviationException]);
  const c1 = audit.caseRecords.find((c) => c.caseId === 'C1')!;
  const c2 = audit.caseRecords.find((c) => c.caseId === 'C2')!;

  assert(c1.isWhitelisted, 'C1 must be whitelisted');
  assert(c1.isCompliant, 'C1 must be compliant after whitelisting');
  assert(!c2.isWhitelisted, 'C2 must not be whitelisted');
  assert(!c2.isCompliant, 'C2 must remain non-compliant');
});

test(SUITE_T33_1, 'T33.1.4 - Reverse direction deviation isolation: Alpha -> Beta exception does NOT pardon Beta -> Alpha', async () => {
  const vReverse: RuleViolation = {
    ruleId: 'rule_forbidden_beta_alpha',
    ruleName: 'Forbidden Beta to Alpha',
    ruleType: 'forbidden_transition',
    caseId: 'C_REV',
    sourceActivity: 'Beta',
    targetActivity: 'Alpha',
    description: "Forbidden transition from 'Beta' to 'Alpha' occurred at step 1 -> 2.",
    severity: 'critical',
  };

  const excForward: WhitelistedException = {
    id: 'exc_alpha_to_beta',
    type: 'deviation',
    caseId: 'C_REV',
    ruleId: 'rule_forbidden_alpha_beta',
    sourceActivity: 'Alpha',
    targetActivity: 'Beta',
    reason: 'Waiver specifically for forward Alpha -> Beta transition',
    approvedBy: 'Lead Auditor',
    approvedAt: new Date().toISOString(),
  };

  const filterResult = filterWhitelistedViolations([vReverse], [excForward], 'C_REV');
  assertEqual(filterResult.whitelistedViolations.length, 0, 'Forward exception must NOT pardon reverse violation');
  assertEqual(filterResult.activeViolations.length, 1, 'Beta -> Alpha violation must remain strictly active');
  assertEqual(filterResult.activeViolations[0].sourceActivity, 'Beta');
  assertEqual(filterResult.activeViolations[0].targetActivity, 'Alpha');

  // Verify end-to-end conformance evaluation
  const ruleBetaAlpha: ConformanceRule = {
    id: 'rule_forbidden_beta_alpha',
    name: 'Forbidden Beta to Alpha',
    ruleType: 'forbidden_transition',
    sourceActivity: 'Beta',
    targetActivity: 'Alpha',
    severity: 'critical',
    enabled: true,
  };

  const events: EventRecord[] = [
    makeEv('C_REV', 'Start', '2026-03-01T10:00:00Z'),
    makeEv('C_REV', 'Beta', '2026-03-01T10:05:00Z'),
    makeEv('C_REV', 'Alpha', '2026-03-01T10:10:00Z'),
    makeEv('C_REV', 'End', '2026-03-01T10:15:00Z'),
  ];

  const audit = await evaluateConformance(events, [ruleBetaAlpha], undefined, [excForward]);
  const record = audit.caseRecords.find((r) => r.caseId === 'C_REV')!;
  assert(!record.isCompliant, 'Case with reverse transition must remain non-compliant');
  assert(!record.isWhitelisted, 'Case must not be marked whitelisted by opposite-direction exception');
});

test(SUITE_T33_1, 'T33.1.5 - Substring activity name collision isolation: Order -> Pay exception does NOT pardon Order Approval -> Payment Verification', async () => {
  const vLongNames: RuleViolation = {
    ruleId: 'rule_df_approval_pay',
    ruleName: 'Order Approval Directly Follows',
    ruleType: 'directly_follows',
    caseId: 'C_SUB',
    sourceActivity: 'Order Approval',
    targetActivity: 'Payment Verification',
    description: "Activity 'Order Approval' at step 1 was directly followed by 'Invoice Gen', expected 'Payment Verification'.",
    severity: 'critical',
  };

  // Exception for short substring names: 'Order' and 'Pay'
  const excShortNames: WhitelistedException = {
    id: 'exc_short_order_pay',
    type: 'deviation',
    caseId: 'C_SUB',
    sourceActivity: 'Order',
    targetActivity: 'Pay',
    reason: 'Waiver for simple Order -> Pay',
    approvedBy: 'Compliance Lead',
    approvedAt: new Date().toISOString(),
  };

  const filterResult = filterWhitelistedViolations([vLongNames], [excShortNames], 'C_SUB');
  assertEqual(filterResult.whitelistedViolations.length, 0, 'Substring match must NOT pardon Order Approval -> Payment Verification');
  assertEqual(filterResult.activeViolations.length, 1, 'Longer activity name violation must remain active');

  // Also test single source activity substring isolation
  const excSingleOrder: WhitelistedException = {
    id: 'exc_single_order',
    type: 'deviation',
    caseId: 'C_SUB',
    sourceActivity: 'Order',
    reason: 'Waiver for Order only',
    approvedBy: 'Compliance Lead',
    approvedAt: new Date().toISOString(),
  };

  const singleResult = filterWhitelistedViolations([vLongNames], [excSingleOrder], 'C_SUB');
  assertEqual(singleResult.whitelistedViolations.length, 0, 'Single sourceActivity substring must NOT match Order Approval');
  assertEqual(singleResult.activeViolations.length, 1, 'Violation must remain active against substring single activity');
});

test(SUITE_T33_1, 'T33.1.6 - Multi-violation rule isolation on single case: whitelisting Step 1 -> Step 2 deviation does NOT pardon Step 4 -> Step 5 deviation under same rule', async () => {
  const vStep1_2: RuleViolation = {
    ruleId: 'rule_forbidden_loop',
    ruleName: 'Forbidden Step Loop',
    ruleType: 'forbidden_transition',
    caseId: 'C_MULTI',
    sourceActivity: 'Step 1',
    targetActivity: 'Step 2',
    description: "Forbidden transition from 'Step 1' to 'Step 2' occurred at step 1 -> 2.",
    severity: 'critical',
  };

  const vStep4_5: RuleViolation = {
    ruleId: 'rule_forbidden_loop',
    ruleName: 'Forbidden Step Loop',
    ruleType: 'forbidden_transition',
    caseId: 'C_MULTI',
    sourceActivity: 'Step 4',
    targetActivity: 'Step 5',
    description: "Forbidden transition from 'Step 4' to 'Step 5' occurred at step 4 -> 5.",
    severity: 'critical',
  };

  // Exception scoped to Step 1 -> Step 2, carrying the same ruleId (as created by ConformanceStudio auto-whitelist)
  const excStep1_2: WhitelistedException = {
    id: 'exc_step1_to_2',
    type: 'deviation',
    caseId: 'C_MULTI',
    ruleId: 'rule_forbidden_loop',
    sourceActivity: 'Step 1',
    targetActivity: 'Step 2',
    reason: 'Approved deviation for Step 1 -> Step 2 only',
    approvedBy: 'Lead Auditor',
    approvedAt: new Date().toISOString(),
  };

  const filterResult = filterWhitelistedViolations([vStep1_2, vStep4_5], [excStep1_2], 'C_MULTI');
  assertEqual(filterResult.whitelistedViolations.length, 1, 'Exactly one deviation should be whitelisted');
  assertEqual(filterResult.whitelistedViolations[0].sourceActivity, 'Step 1');
  assertEqual(filterResult.whitelistedViolations[0].targetActivity, 'Step 2');

  assertEqual(filterResult.activeViolations.length, 1, 'Second deviation under same rule MUST remain active');
  assertEqual(filterResult.activeViolations[0].sourceActivity, 'Step 4');
  assertEqual(filterResult.activeViolations[0].targetActivity, 'Step 5');
});

test(SUITE_T33_1, 'T33.1.7 - Single-activity rule auto-whitelist pardons mandatory violation with populated sourceActivity and ruleId', async () => {
  const ruleMandatory: ConformanceRule = {
    id: 'rule_mand_pay',
    name: 'Mandatory Payment',
    ruleType: 'mandatory',
    sourceActivity: 'Payment Received',
    severity: 'critical',
    enabled: true,
  };

  const events: EventRecord[] = [
    makeEv('C_MAND_1', 'Order Placed', '2026-03-01T10:00:00Z'),
    makeEv('C_MAND_1', 'Order Shipped', '2026-03-01T10:10:00Z'),
    makeEv('C_MAND_2', 'Order Placed', '2026-03-01T11:00:00Z'),
  ];

  const before = await evaluateConformance(events, [ruleMandatory]);
  assertEqual(before.compliantCases, 0);
  assertEqual(before.nonCompliantCases, 2);
  const violation = before.caseRecords.find((c) => c.caseId === 'C_MAND_1')!.violations[0];

  // Auto-whitelist payload as produced by ConformanceStudio handleAutoWhitelistViolation
  const exc: WhitelistedException = {
    id: 'exc_mand_pay',
    type: violation.sourceActivity && violation.targetActivity ? 'deviation' : violation.ruleId ? 'rule' : 'case',
    caseId: 'C_MAND_1',
    ruleId: violation.ruleId,
    sourceActivity: violation.sourceActivity,
    targetActivity: violation.targetActivity,
    reason: 'Approved waiver for mandatory step',
    approvedBy: 'Lead Auditor',
    approvedAt: new Date().toISOString(),
  };

  const after = await evaluateConformance(events, [ruleMandatory], undefined, [exc]);
  assertEqual(after.compliantCases, 1, 'Whitelisted case C_MAND_1 must be marked compliant');
  assertEqual(after.nonCompliantCases, 1, 'Unwhitelisted case C_MAND_2 must remain non-compliant');

  const rec1 = after.caseRecords.find((c) => c.caseId === 'C_MAND_1')!;
  assertEqual(rec1.isWhitelisted, true, 'C_MAND_1 must have isWhitelisted: true');
  assertEqual(rec1.isCompliant, true, 'C_MAND_1 must have isCompliant: true');

  const rec2 = after.caseRecords.find((c) => c.caseId === 'C_MAND_2')!;
  assertEqual(rec2.isWhitelisted, false, 'C_MAND_2 must remain unwhitelisted');
  assertEqual(rec2.isCompliant, false, 'C_MAND_2 must remain non-compliant');
});

// =============================================================================
// T33.2: Immediate Reactive Re-Audit & Forensic Retention
// =============================================================================

test(SUITE_T33_2, 'T33.2.1 - Reactive single-pass evaluation updates compliant/non-compliant metrics immediately', async () => {
  const events: EventRecord[] = [
    makeEv('CASE_A', 'Order Placed', '2026-03-01T10:00:00Z'),
    makeEv('CASE_A', 'Payment Received', '2026-03-01T10:05:00Z'),
    makeEv('CASE_B', 'Order Placed', '2026-03-01T11:00:00Z'),
  ];
  const rules = [RULE_MANDATORY_PAYMENT];

  const before = await evaluateConformance(events, rules);
  assertEqual(before.compliantCases, 1);
  assertEqual(before.nonCompliantCases, 1);

  // Auto-whitelist CASE_B
  const exc: WhitelistedException = {
    id: 'exc_case_b',
    type: 'case',
    caseId: 'CASE_B',
    reason: 'Test waiver',
    approvedBy: 'Auditor',
    approvedAt: new Date().toISOString(),
  };

  const after = await evaluateConformance(events, rules, undefined, [exc]);
  assertEqual(after.compliantCases, 2, 'Compliant cases count must immediately increment to 2');
  assertEqual(after.nonCompliantCases, 0, 'Non-compliant cases count must immediately drop to 0');
});

test(SUITE_T33_2, 'T33.2.2 - Forensic auditability invariant: caseRecord.violations retains all violations when isWhitelisted is true', async () => {
  const events: EventRecord[] = [
    makeEv('CASE_X', 'Order Placed', '2026-03-01T10:00:00Z'),
    makeEv('CASE_X', 'Manual Review', '2026-03-01T10:05:00Z'),
  ];
  const rules = [RULE_FOLLOWS_SHIP, RULE_MANDATORY_PAYMENT];

  const exc: WhitelistedException = {
    id: 'exc_x',
    type: 'case',
    caseId: 'CASE_X',
    reason: 'Complete forensic exemption for Case X',
    approvedBy: 'Legal Dept',
    approvedAt: new Date().toISOString(),
  };

  const audit = await evaluateConformance(events, rules, undefined, [exc]);
  const rec = audit.caseRecords.find((c) => c.caseId === 'CASE_X')!;

  assert(rec.isWhitelisted, 'Case must be marked isWhitelisted: true');
  assert(rec.isCompliant, 'Case must be marked isCompliant: true');
  assert(rec.violations.length >= 2, 'caseRecord.violations must preserve original forensic violation instances');
  assert(rec.violations.some((v) => v.ruleId === 'rule_follows_ship'), 'Rule violation must be preserved');
  assert(rec.violations.some((v) => v.ruleId === 'rule_mandatory_payment'), 'Mandatory violation must be preserved');
});

// =============================================================================
// T33.3: 1-Click Undo Reversal
// =============================================================================

test(SUITE_T33_3, 'T33.3.1 - 1-Click Undo revokes exception by ID and restores exact previous audit state bit-for-bit', async () => {
  const events: EventRecord[] = [
    makeEv('C1', 'Order Placed', '2026-03-01T10:00:00Z'),
    makeEv('C2', 'Order Placed', '2026-03-01T11:00:00Z'),
  ];
  const rules = [RULE_MANDATORY_PAYMENT];

  // 1. Initial State
  const initialAudit = await evaluateConformance(events, rules);
  assertEqual(initialAudit.compliantCases, 0);
  assertEqual(initialAudit.nonCompliantCases, 2);

  // 2. Whitelist C1
  const excC1: WhitelistedException = {
    id: 'exc_temp_c1',
    type: 'case',
    caseId: 'C1',
    reason: 'Temporary waiver',
    approvedBy: 'Auditor',
    approvedAt: new Date().toISOString(),
  };
  const whitelistedAudit = await evaluateConformance(events, rules, undefined, [excC1]);
  assertEqual(whitelistedAudit.compliantCases, 1);

  // 3. 1-Click Undo: remove exc_temp_c1
  const undoneExceptions = [excC1].filter((e) => e.id !== 'exc_temp_c1');
  const restoredAudit = await evaluateConformance(events, rules, undefined, undoneExceptions);

  assertEqual(restoredAudit.compliantCases, initialAudit.compliantCases, 'Compliant cases must revert bit-for-bit');
  assertEqual(restoredAudit.nonCompliantCases, initialAudit.nonCompliantCases, 'Non-compliant cases must revert bit-for-bit');
  assertEqual(restoredAudit.overallFitness, initialAudit.overallFitness, 'Overall fitness must restore with 0 numerical drift');
  const c1Restored = restoredAudit.caseRecords.find((c) => c.caseId === 'C1')!;
  assertEqual(c1Restored.isCompliant, false, 'C1 must be restored to non-compliant state');
  assertEqual(c1Restored.isWhitelisted, false, 'C1 isWhitelisted flag must be cleared');
});

test(SUITE_T33_3, 'T33.3.2 - Successive whitelisting and selective undo maintains accurate active whitelist subset', async () => {
  let exceptions: WhitelistedException[] = [];

  const exc1: WhitelistedException = {
    id: 'exc_1',
    type: 'case',
    caseId: 'C1',
    reason: 'First waiver',
    approvedBy: 'Auditor A',
    approvedAt: new Date().toISOString(),
  };
  const exc2: WhitelistedException = {
    id: 'exc_2',
    type: 'case',
    caseId: 'C2',
    reason: 'Second waiver',
    approvedBy: 'Auditor B',
    approvedAt: new Date().toISOString(),
  };

  // Add both
  exceptions = [exc1, ...exceptions];
  exceptions = [exc2, ...exceptions];
  assertEqual(exceptions.length, 2);

  // Undo exc_2
  exceptions = exceptions.filter((e) => e.id !== 'exc_2');
  assertEqual(exceptions.length, 1);
  assertEqual(exceptions[0].id, 'exc_1', 'Only exc_1 must remain active');
});

// =============================================================================
// T33.4: Augmented Case Graph Synthesis & Rework Deduplication
// =============================================================================

test(SUITE_T33_4, 'T33.4.1 - buildAugmentedCaseGraph discovers unmapped activities and sets isTemporaryCaseActivity: true', () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_order', kind: 'task', label: 'Order Placed' },
    { id: 'task_pay', kind: 'task', label: 'Payment Received' },
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'flow_start_order', source: 'start_1', target: 'task_order' },
    { id: 'flow_order_pay', source: 'task_order', target: 'task_pay' },
    { id: 'flow_pay_end', source: 'task_pay', target: 'end_1' },
  ];

  // Case executed an unexpected extra activity "Manual Security Audit" between Order and Payment
  const caseActivities = ['Order Placed', 'Manual Security Audit', 'Payment Received'];

  const augmented = buildAugmentedCaseGraph(baseNodes, baseEdges, caseActivities, {
    inspectedCaseId: 'CASE_999',
  });

  assertEqual(augmented.extraActivities.length, 1, 'Must detect exactly 1 extra activity');
  assertEqual(augmented.extraActivities[0], 'Manual Security Audit');

  const tempNode = augmented.nodes.find((n) => n.label === 'Manual Security Audit');
  assert(Boolean(tempNode), 'Temporary node must exist in augmented graph');
  assertEqual(tempNode!.kind, 'task');
  assertEqual(tempNode!.isTemporaryCaseActivity, true, 'isTemporaryCaseActivity must be true');
  assertEqual(tempNode!.inspectedCaseId, 'CASE_999');
  assertEqual(tempNode!.caseStepIndices?.length, 1);
  assertEqual(tempNode!.caseStepIndices?.[0], 2, 'Step index must be 2 (1-based)');

  // Verify transition edges to/from temporary node have isTemporaryCaseEdge: true
  const edgeToTemp = augmented.edges.find((e) => e.target === tempNode!.id);
  const edgeFromTemp = augmented.edges.find((e) => e.source === tempNode!.id);
  assert(Boolean(edgeToTemp), 'Edge to temp node must exist');
  assert(Boolean(edgeFromTemp), 'Edge from temp node must exist');
  assertEqual(edgeToTemp!.isTemporaryCaseEdge, true);
  assertEqual(edgeFromTemp!.isTemporaryCaseEdge, true);
});

test(SUITE_T33_4, 'T33.4.2 - Repeated extra activities (loops & rework) merge into single node with multi-step index array', () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_a', kind: 'task', label: 'Step A' },
    { id: 'task_b', kind: 'task', label: 'Step B' },
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'start_1', target: 'task_a' },
    { id: 'e2', source: 'task_a', target: 'task_b' },
    { id: 'e3', source: 'task_b', target: 'end_1' },
  ];

  // Extra activity "Inspection Rework" repeats at step 2 and step 4
  const caseActivities = ['Step A', 'Inspection Rework', 'Step B', 'Inspection Rework', 'Step B'];

  const augmented = buildAugmentedCaseGraph(baseNodes, baseEdges, caseActivities, {
    inspectedCaseId: 'CASE_LOOP_1',
  });

  // Unique extra activities must have 1 entry
  assertEqual(augmented.extraActivities.length, 1);
  assertEqual(augmented.extraActivities[0], 'Inspection Rework');

  const reworkNodes = augmented.nodes.filter((n) => n.label === 'Inspection Rework');
  assertEqual(reworkNodes.length, 1, 'Must synthesize exactly 1 unique node to prevent React Flow key collision');

  const node = reworkNodes[0];
  assertEqual(node.caseStepIndices?.length, 2, 'Must record both occurrences');
  assertEqual(node.caseStepIndices?.[0], 2, 'First occurrence at step 2');
  assertEqual(node.caseStepIndices?.[1], 4, 'Second occurrence at step 4');
});

// =============================================================================
// T33.5: ELK Hierarchical Non-Collision Layout
// =============================================================================

test(SUITE_T33_5, 'T33.5.1 - calculateBpmnLayout computes valid finite (x, y) coordinates for all augmented nodes and edges', async () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_1', kind: 'task', label: 'Receive Application' },
    { id: 'task_2', kind: 'task', label: 'Approve Application' },
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'start_1', target: 'task_1' },
    { id: 'e2', source: 'task_1', target: 'task_2' },
    { id: 'e3', source: 'task_2', target: 'end_1' },
  ];

  const caseActivities = ['Receive Application', 'Credit Check', 'Approve Application'];
  const augmented = buildAugmentedCaseGraph(baseNodes, baseEdges, caseActivities, {
    inspectedCaseId: 'CASE_ELK_1',
  });

  const layout = await calculateBpmnLayout(augmented.nodes, augmented.edges);

  assert(layout.nodes.length === 5, 'Must layout 5 nodes (Start, 3 tasks, End)');
  for (const n of layout.nodes) {
    assert(typeof n.position.x === 'number' && Number.isFinite(n.position.x) && n.position.x >= 0, `Node ${n.id} x must be valid finite number >= 0`);
    assert(typeof n.position.y === 'number' && Number.isFinite(n.position.y) && n.position.y >= 0, `Node ${n.id} y must be valid finite number >= 0`);
  }

  // Check temporary node has correct data payload
  const tempFlowNode = layout.nodes.find((n) => n.data.label === 'Credit Check');
  assert(Boolean(tempFlowNode), 'Temp node must exist in flowNodes');
  assertEqual(tempFlowNode!.data.isTemporaryCaseActivity, true);
  assertEqual(tempFlowNode!.data.inspectedCaseId, 'CASE_ELK_1');

  // Check temporary edge has stroke styling
  const tempFlowEdge = layout.edges.find((e) => e.data?.isTemporaryCaseEdge === true);
  assert(Boolean(tempFlowEdge), 'Temp edge must exist');
  assertEqual(tempFlowEdge!.style?.stroke, '#f59e0b', 'Stroke must be amber #f59e0b');
  assertEqual(tempFlowEdge!.style?.strokeDasharray, '6,4', 'Stroke dash must be 6,4');
});

test(SUITE_T33_5, 'T33.5.2 - Non-collision invariant: no two nodes overlap in bounding box space', async () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_a', kind: 'task', label: 'Step 1' },
    { id: 'task_b', kind: 'task', label: 'Step 2' },
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'start_1', target: 'task_a' },
    { id: 'e2', source: 'task_a', target: 'task_b' },
    { id: 'e3', source: 'task_b', target: 'end_1' },
  ];

  const caseActivities = ['Step 1', 'Extra Step Alpha', 'Extra Step Beta', 'Step 2'];
  const augmented = buildAugmentedCaseGraph(baseNodes, baseEdges, caseActivities, {
    inspectedCaseId: 'CASE_COLLISION_TEST',
  });

  const { nodes } = await calculateBpmnLayout(augmented.nodes, augmented.edges);

  // Verify bounding box collision for each pair
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];

      const aW = typeof a.style?.width === 'number' ? a.style.width : 160;
      const aH = typeof a.style?.height === 'number' ? a.style.height : 44;
      const bW = typeof b.style?.width === 'number' ? b.style.width : 160;
      const bH = typeof b.style?.height === 'number' ? b.style.height : 44;

      const overlapX = a.position.x < b.position.x + bW && a.position.x + aW > b.position.x;
      const overlapY = a.position.y < b.position.y + bH && a.position.y + aH > b.position.y;

      const collides = overlapX && overlapY;
      assert(!collides, `Collision detected between ${a.id} and ${b.id}: A(${a.position.x}, ${a.position.y}) vs B(${b.position.x}, ${b.position.y})`);
    }
  }
});

// =============================================================================
// T33.6: Adoption to Baseline & .pms Persistence Round-Trip
// =============================================================================

test(SUITE_T33_6, 'T33.6.1 - Adopting temporary activity promotes it to permanent baseline task', () => {
  const currentNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_1', kind: 'task', label: 'Task A' },
    { id: 'task_2', kind: 'task', label: 'Task B' },
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];
  const currentEdges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'start_1', target: 'task_1' },
    { id: 'e2', source: 'task_1', target: 'task_2' },
    { id: 'e3', source: 'task_2', target: 'end_1' },
  ];

  const activityToAdopt = 'Quality Assurance Review';
  const inspectedTrace = ['Task A', 'Quality Assurance Review', 'Task B'];

  // Simulate handleAdoptActivityToBaseline logic
  const newNodeId = `task_Quality_Assurance_Review_new`;
  const adoptedNode: BpmnLayoutNode = { id: newNodeId, label: activityToAdopt, kind: 'task' };
  currentNodes.push(adoptedNode);

  const idx = inspectedTrace.indexOf(activityToAdopt);
  if (idx > 0) {
    const predAct = inspectedTrace[idx - 1];
    const predNode = currentNodes.find((n) => n.label === predAct);
    if (predNode) {
      currentEdges.push({ id: `flow_${predNode.id}_${newNodeId}`, source: predNode.id, target: newNodeId });
    }
  }
  if (idx < inspectedTrace.length - 1) {
    const succAct = inspectedTrace[idx + 1];
    const succNode = currentNodes.find((n) => n.label === succAct);
    if (succNode) {
      currentEdges.push({ id: `flow_${newNodeId}_${succNode.id}`, source: newNodeId, target: succNode.id });
    }
  }

  // Verifications
  assert(currentNodes.some((n) => n.label === 'Quality Assurance Review'), 'Adopted task must exist in baseline nodes');
  assert(currentEdges.some((e) => e.target === newNodeId), 'Edge to adopted task must exist');
  assert(currentEdges.some((e) => e.source === newNodeId), 'Edge from adopted task must exist');
});

test(SUITE_T33_6, 'T33.6.2 - .pms serialization and deserialization round-trips adopted baseline nodes and whitelisted exceptions cleanly', () => {
  const exceptions: WhitelistedException[] = [
    {
      id: 'exc_auto_1',
      type: 'rule',
      caseId: 'CASE_001',
      ruleId: 'rule_mandatory_payment',
      reason: 'Auto-whitelisted exception for rule_mandatory_payment',
      approvedBy: 'Lead Auditor',
      approvedAt: '2026-03-01T12:00:00.000Z',
    },
    {
      id: 'exc_auto_2',
      type: 'deviation',
      sourceActivity: 'Order Shipped',
      targetActivity: 'Order Cancelled',
      reason: 'Authorized return transition',
      approvedBy: 'Lead Auditor',
      approvedAt: '2026-03-01T12:05:00.000Z',
    },
  ];

  const adoptedGraph = {
    nodes: [
      { id: 'start_1', kind: 'event', label: 'Start' },
      { id: 'task_1', kind: 'task', label: 'Task A' },
      { id: 'task_adopted', kind: 'task', label: 'Quality Assurance Review' },
      { id: 'end_1', kind: 'event', label: 'End' },
    ],
    edges: [
      { id: 'e1', source: 'start_1', target: 'task_1' },
      { id: 'e2', source: 'task_1', target: 'task_adopted' },
      { id: 'e3', source: 'task_adopted', target: 'end_1' },
    ],
  };

  const projectJson = serializeProject({
    name: 'Auto-Whitelist & Overlay Project',
    filename: 'event_log.csv',
    rawCsv: 'case_id,activity,timestamp\nCASE_001,Order Placed,2026-03-01T12:00:00Z',
    columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
    },
    conformanceRules: [RULE_MANDATORY_PAYMENT],
    whitelistedExceptions: exceptions,
    activeReferenceModel: {
      type: 'synthesized_baseline',
      modelName: 'Synthesized SOP v2',
      graph: adoptedGraph,
    },
  });

  const deserialized = deserializeProject(projectJson);

  assert(Boolean(deserialized.whitelistedExceptions), 'whitelistedExceptions must exist in deserialized project');
  assertEqual(deserialized.whitelistedExceptions!.length, 2, 'Both exceptions must round-trip');
  assertEqual(deserialized.whitelistedExceptions![0].id, 'exc_auto_1');
  assertEqual(deserialized.whitelistedExceptions![0].caseId, 'CASE_001');
  assertEqual(deserialized.whitelistedExceptions![1].id, 'exc_auto_2');
  assertEqual(deserialized.whitelistedExceptions![1].type, 'deviation');
  assertEqual(deserialized.whitelistedExceptions![1].sourceActivity, 'Order Shipped');
  assertEqual(deserialized.whitelistedExceptions![1].targetActivity, 'Order Cancelled');

  assert(Boolean(deserialized.activeReferenceModel), 'activeReferenceModel must exist');
  assertEqual(deserialized.activeReferenceModel!.type, 'synthesized_baseline');
  assertEqual(deserialized.activeReferenceModel!.graph!.nodes.length, 4);
  assert(deserialized.activeReferenceModel!.graph!.nodes.some((n) => n.label === 'Quality Assurance Review'), 'Adopted node preserved');
});

// =============================================================================
// T33.7: Start and End Activity Badges
// =============================================================================

test(SUITE_T33_7, 'T33.7.1 - buildGoldenVariantGraph sets isStart: true on first task, isEnd: true on last task, and normalizes task step indices 1..N', () => {
  // Test case 1: Standard multi-step sequence
  const activities = ['Order Placed', 'Payment Received', 'Invoice Generated', 'Order Shipped'];
  const gv = buildGoldenVariantGraph(activities);

  // Validate node topology (Start event + 4 tasks + End event = 6 nodes)
  assertEqual(gv.nodes.length, 6, 'Must generate exactly 6 nodes');
  const taskNodes = gv.nodes.filter((n) => n.kind === 'task');
  assertEqual(taskNodes.length, 4, 'Must have 4 task nodes');

  // Verify normalized 1-based sequential stepIndex on tasks (1..4 instead of starting at 2)
  assertEqual(taskNodes[0].stepIndex, 1, 'First task must have stepIndex: 1');
  assertEqual(taskNodes[1].stepIndex, 2, 'Second task must have stepIndex: 2');
  assertEqual(taskNodes[2].stepIndex, 3, 'Third task must have stepIndex: 3');
  assertEqual(taskNodes[3].stepIndex, 4, 'Fourth task must have stepIndex: 4');

  // Verify boundary tagging
  assertEqual(taskNodes[0].isStart, true, 'First task must have isStart: true');
  assertEqual(Boolean(taskNodes[0].isEnd), false, 'First task must not have isEnd: true');

  assertEqual(Boolean(taskNodes[1].isStart), false, 'Intermediate task 1 must not have isStart: true');
  assertEqual(Boolean(taskNodes[1].isEnd), false, 'Intermediate task 1 must not have isEnd: true');

  assertEqual(Boolean(taskNodes[2].isStart), false, 'Intermediate task 2 must not have isStart: true');
  assertEqual(Boolean(taskNodes[2].isEnd), false, 'Intermediate task 2 must not have isEnd: true');

  assertEqual(Boolean(taskNodes[3].isStart), false, 'Last task must not have isStart: true');
  assertEqual(taskNodes[3].isEnd, true, 'Last task must have isEnd: true');

  // Test case 2: Single-activity edge case (Start == End)
  const single = buildGoldenVariantGraph(['Single Step Order']);
  const singleTasks = single.nodes.filter((n) => n.kind === 'task');
  assertEqual(singleTasks.length, 1);
  assertEqual(singleTasks[0].stepIndex, 1, 'Single task must have stepIndex: 1');
  assertEqual(singleTasks[0].isStart, true, 'Single task must have isStart: true');
  assertEqual(singleTasks[0].isEnd, true, 'Single task must have isEnd: true');

  // Test case 3: Empty activities edge case
  const empty = buildGoldenVariantGraph([]);
  assertEqual(empty.nodes.length, 2, 'Empty variant should contain Start and End event nodes');
  assertEqual(empty.edges.length, 1, 'Empty variant should contain direct Start -> End transition');
});

test(SUITE_T33_7, 'T33.7.2 - calculateBpmnLayout transfers isStart and isEnd to flowNodes.data (pre-tagged and topological inference)', async () => {
  // Sub-case A: Pre-tagged Golden Variant flow nodes
  const gv = buildGoldenVariantGraph(['Draft Document', 'Review Document', 'Publish Document']);
  const gvLayout = await calculateBpmnLayout(gv.nodes, gv.edges);

  const draft = gvLayout.nodes.find((n) => n.data.label === 'Draft Document');
  const review = gvLayout.nodes.find((n) => n.data.label === 'Review Document');
  const publish = gvLayout.nodes.find((n) => n.data.label === 'Publish Document');

  assert(Boolean(draft), 'Draft node must exist');
  assert(Boolean(review), 'Review node must exist');
  assert(Boolean(publish), 'Publish node must exist');

  assertEqual(draft!.data.isStart, true, 'Draft Document data.isStart must be true');
  assertEqual(Boolean(draft!.data.isEnd), false, 'Draft Document data.isEnd must be false');
  assertEqual(draft!.data.stepIndex, 1, 'Draft Document data.stepIndex must be 1');

  assertEqual(Boolean(review!.data.isStart), false, 'Review Document data.isStart must be false');
  assertEqual(Boolean(review!.data.isEnd), false, 'Review Document data.isEnd must be false');
  assertEqual(review!.data.stepIndex, 2, 'Review Document data.stepIndex must be 2');

  assertEqual(Boolean(publish!.data.isStart), false, 'Publish Document data.isStart must be false');
  assertEqual(publish!.data.isEnd, true, 'Publish Document data.isEnd must be true');
  assertEqual(publish!.data.stepIndex, 3, 'Publish Document data.stepIndex must be 3');

  // Sub-case B: Arbitrary BPMN graph with topological boundary inference (isStart/isEnd omitted on inputs)
  const bpmnNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_entry', kind: 'task', label: 'Intake Request' }, // untagged
    { id: 'gw_split', kind: 'gateway', gatewaySubKind: 'exclusive', label: 'XOR Split' },
    { id: 'task_fast', kind: 'task', label: 'Fast Processing' },
    { id: 'task_std', kind: 'task', label: 'Standard Processing' },
    { id: 'gw_join', kind: 'gateway', gatewaySubKind: 'exclusive', label: 'XOR Join' },
    { id: 'task_exit', kind: 'task', label: 'Dispatch Notification' }, // untagged
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];

  const bpmnEdges: BpmnLayoutEdge[] = [
    { id: 'e_start_entry', source: 'start_1', target: 'task_entry' },
    { id: 'e_entry_gw', source: 'task_entry', target: 'gw_split' },
    { id: 'e_gw_fast', source: 'gw_split', target: 'task_fast' },
    { id: 'e_gw_std', source: 'gw_split', target: 'task_std' },
    { id: 'e_fast_join', source: 'task_fast', target: 'gw_join' },
    { id: 'e_std_join', source: 'task_std', target: 'gw_join' },
    { id: 'e_join_exit', source: 'gw_join', target: 'task_exit' },
    { id: 'e_exit_end', source: 'task_exit', target: 'end_1' },
  ];

  const bpmnLayout = await calculateBpmnLayout(bpmnNodes, bpmnEdges);

  const entryFlow = bpmnLayout.nodes.find((n) => n.id === 'task_entry')!;
  const exitFlow = bpmnLayout.nodes.find((n) => n.id === 'task_exit')!;
  const fastFlow = bpmnLayout.nodes.find((n) => n.id === 'task_fast')!;
  const startEvent = bpmnLayout.nodes.find((n) => n.id === 'start_1')!;

  assertEqual(entryFlow.data.isStart, true, 'Topological inference: task_entry has incoming edge from start event');
  assertEqual(Boolean(entryFlow.data.isEnd), false, 'task_entry must not be flagged isEnd');

  assertEqual(exitFlow.data.isEnd, true, 'Topological inference: task_exit has outgoing edge to end event');
  assertEqual(Boolean(exitFlow.data.isStart), false, 'task_exit must not be flagged isStart');

  assertEqual(Boolean(fastFlow.data.isStart), false, 'Intermediate branch task must not be isStart');
  assertEqual(Boolean(fastFlow.data.isEnd), false, 'Intermediate branch task must not be isEnd');

  assertEqual(Boolean(startEvent.data.isStart), false, 'Event nodes must not receive task isStart flag');
});

test(SUITE_T33_7, 'T33.7.3 - buildAugmentedCaseGraph tags start and end activities when temporary case activities occur at boundaries', async () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', eventSubKind: 'start', label: 'Start' },
    { id: 'task_core', kind: 'task', label: 'Core Fulfillment' },
    { id: 'end_1', kind: 'event', eventSubKind: 'end', label: 'End' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'e_start_core', source: 'start_1', target: 'task_core' },
    { id: 'e_core_end', source: 'task_core', target: 'end_1' },
  ];

  // Case with unmapped activities at both boundary positions:
  // Step 1: "Expedited Intake" (boundary start)
  // Step 2: "Core Fulfillment" (baseline)
  // Step 3: "White Glove Handover" (boundary end)
  const caseActivities = ['Expedited Intake', 'Core Fulfillment', 'White Glove Handover'];

  const augmented = buildAugmentedCaseGraph(baseNodes, baseEdges, caseActivities, {
    inspectedCaseId: 'CASE_BOUNDARY_EXTRAS',
  });

  assertEqual(augmented.extraActivities.length, 2, 'Must detect 2 unmapped activities');
  assertEqual(augmented.extraActivities[0], 'Expedited Intake');
  assertEqual(augmented.extraActivities[1], 'White Glove Handover');

  const startTempNode = augmented.nodes.find((n) => n.label === 'Expedited Intake')!;
  const endTempNode = augmented.nodes.find((n) => n.label === 'White Glove Handover')!;
  const coreNode = augmented.nodes.find((n) => n.label === 'Core Fulfillment')!;

  assert(Boolean(startTempNode), 'Temporary start node must exist');
  assert(Boolean(endTempNode), 'Temporary end node must exist');
  assert(Boolean(coreNode), 'Core node must exist');

  assertEqual(startTempNode.isTemporaryCaseActivity, true);
  assertEqual(startTempNode.isStart, true, 'Temporary activity at index 0 connecting from start event must have isStart: true');
  assertEqual(Boolean(startTempNode.isEnd), false, 'Temporary activity at index 0 must not have isEnd: true');

  assertEqual(endTempNode.isTemporaryCaseActivity, true);
  assertEqual(endTempNode.isEnd, true, 'Temporary activity at final index connecting to end event must have isEnd: true');
  assertEqual(Boolean(endTempNode.isStart), false, 'Temporary activity at final index must not have isStart: true');

  // Verify through calculateBpmnLayout that data payload carries over
  const layout = await calculateBpmnLayout(augmented.nodes, augmented.edges);
  const startFlowNode = layout.nodes.find((n) => n.data.label === 'Expedited Intake')!;
  const endFlowNode = layout.nodes.find((n) => n.data.label === 'White Glove Handover')!;

  assertEqual(startFlowNode.data.isStart, true, 'flowNode data.isStart must be true');
  assertEqual(startFlowNode.data.isTemporaryCaseActivity, true, 'flowNode data.isTemporaryCaseActivity must be true');

  assertEqual(endFlowNode.data.isEnd, true, 'flowNode data.isEnd must be true');
  assertEqual(endFlowNode.data.isTemporaryCaseActivity, true, 'flowNode data.isTemporaryCaseActivity must be true');
});

// =============================================================================
// Standalone Runner Block
// =============================================================================
if (process.argv[1] && process.argv[1].includes('test_f33_conformance_autowhitelist_overlay')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 33 Conformance Auto-Whitelist & Case Graph Overlay Suite ---`);
    for (const t of tests) {
      try {
        await t.fn();
        console.log(`  ✓ ${t.name}`);
        passed++;
      } catch (err: any) {
        console.log(`  ✗ ${t.name}: ${err.message}`);
        failed++;
      }
    }
    console.log(`\nResult: ${passed} passed, ${failed} failed out of ${tests.length} tests.\n`);
    if (failed > 0) process.exit(1);
  })();
}
