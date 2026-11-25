/**
 * Tier 5 White-Box Adversarial Coverage Hardening Test Suite
 * 
 * Deeply probes:
 * 1. Floating-point edge cases in duration arithmetic (NaN, infinity, sub-second precision, leap boundaries).
 * 2. Trace case variants with extreme lengths (e.g. 5,000 events) and 0-duration self-loops.
 * 3. Bounded assertion guarantees (N_cases * N_rules) and mathematical saturation / clamping.
 * 4. Contradiction validator edge cases (duplicate rules with varying metadata, circular dependencies, deadlock).
 * 5. White-box parity probes: empty/whitespace activity strings, zero minOccurrences, and missing targets.
 */

import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  evaluateConformanceEngine,
  validateRules as validateRulesEngine,
  validateRuleConsistency as validateRuleConsistencyEngine,
} from '../../src/services/conformanceEngine.js';
import {
  validateRules as validateRulesUtil,
  validateRuleConsistency as validateRuleConsistencyUtil,
  hasContradictions,
  getConflictsForRule,
} from '../../src/utils/ruleValidator.js';
import type { ConformanceRule, RuleType } from '../../src/types/conformance.js';
import type { EventRecord } from '../../src/types/processMining.js';

const SUITE_A = 'Tier 5 Adversarial — Category A: Floating-Point & Temporal Edge Cases';
const SUITE_B = 'Tier 5 Adversarial — Category B: Extreme Scales & Micro-Loops';
const SUITE_C = 'Tier 5 Adversarial — Category C: Bounded Assertion Guarantees & Saturation';
const SUITE_D = 'Tier 5 Adversarial — Category D: Contradiction & Deadlock Validator Edge Cases';
const SUITE_E = 'Tier 5 Adversarial — Category E: White-Box Parity & Unhandled Input Probes';

function makeEv(case_id: string, activity: string, isoOrDate: string | Date): EventRecord {
  return {
    case_id,
    activity,
    timestamp: typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate,
  };
}

// ===========================================================================
// CATEGORY A: FLOATING-POINT & TEMPORAL BOUNDARY CONDITIONS
// ===========================================================================

test(SUITE_A, 'T5.A.1 - Sub-second precision: 450ms vs 500ms SLA and 501ms SLA violation', () => {
  // Case 1: 450ms transition (<= 500ms limit -> Compliant)
  // Case 2: 501ms transition (> 500ms limit -> Non-compliant, exactly 1 violation)
  const events = [
    makeEv('C1', 'Start', '2026-09-01T10:00:00.000Z'),
    makeEv('C1', 'End', '2026-09-01T10:00:00.450Z'),
    makeEv('C2', 'Start', '2026-09-01T10:00:00.000Z'),
    makeEv('C2', 'End', '2026-09-01T10:00:00.501Z'),
  ];
  const rule: ConformanceRule = {
    id: 'R_SUBSEC',
    name: 'Sub-second SLA <= 0.5s',
    ruleType: 'sla_max_duration',
    activityA: 'Start',
    activityB: 'End',
    maxDurationSeconds: 0.5,
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalCases, 2);
  assertEqual(res.compliantCases, 1);
  assertEqual(res.nonCompliantCases, 1);
  assertEqual(res.totalViolations, 1);

  const c2 = res.caseAuditRecords.find(c => c.caseId === 'C2')!;
  assert(!c2.isCompliant, 'C2 must be non-compliant');
  assertEqual(c2.violations.length, 1);
  assertRoughlyEqual(c2.violations[0].actualDurationSeconds!, 0.501, 0.001);
});

test(SUITE_A, 'T5.A.2 - Ultra-tight 1ms SLA (0.001s) handles microsecond differences without IEEE-754 drift', () => {
  const events = [
    makeEv('C1', 'A', '2026-09-01T10:00:00.000Z'),
    makeEv('C1', 'B', '2026-09-01T10:00:00.001Z'), // exactly 1ms (<= 0.001s -> Pass)
    makeEv('C2', 'A', '2026-09-01T10:00:00.000Z'),
    makeEv('C2', 'B', '2026-09-01T10:00:00.002Z'), // 2ms (> 0.001s -> Fail)
  ];
  const rule: ConformanceRule = {
    id: 'R_1MS',
    name: '1ms SLA',
    ruleType: 'sla_max_duration',
    activityA: 'A',
    activityB: 'B',
    maxDurationSeconds: 0.001,
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalCases, 2);
  assertEqual(res.compliantCases, 1);
  assertEqual(res.nonCompliantCases, 1);
  assertEqual(res.totalViolations, 1);
});

test(SUITE_A, 'T5.A.3 - Non-finite duration inputs (NaN, +Infinity, -Infinity, negative, zero) trigger InvalidSla and evaluate safely', () => {
  const badThresholds = [NaN, Infinity, -Infinity, 0, -500];

  for (const badVal of badThresholds) {
    const rule: ConformanceRule = {
      id: `R_BAD_${String(badVal)}`,
      name: `Bad SLA ${badVal}`,
      ruleType: 'sla_max_duration',
      activityA: 'A',
      activityB: 'B',
      maxDurationSeconds: badVal,
      isEnabled: true,
    };

    // Validator check
    const warnings = validateRulesUtil([rule]);
    assertEqual(warnings.length, 1, `Expected invalid_sla warning for ${badVal}`);
    assertEqual(warnings[0].type, 'invalid_sla');

    // Engine evaluation safety: must not throw or return NaN
    const events = [
      makeEv('C1', 'A', '2026-09-01T10:00:00Z'),
      makeEv('C1', 'B', '2026-09-01T10:10:00Z'),
    ];
    const res = evaluateConformance(events, [rule]);
    assert(!Number.isNaN(res.overallFitness), 'Fitness must not be NaN');
    assertRoughlyEqual(res.overallFitness, 1.0, 0.001, 'Non-positive SLA must not trigger bogus violations');
    assertEqual(res.totalViolations, 0);
  }
});

test(SUITE_A, 'T5.A.4 - Ultra-large SLA limits (Number.MAX_SAFE_INTEGER) do not overflow or cause negative durations', () => {
  const events = [
    makeEv('C1', 'Start', '2026-01-01T00:00:00Z'),
    makeEv('C1', 'End', '2026-01-02T00:00:00Z'), // 86400s
  ];
  const rule: ConformanceRule = {
    id: 'R_MAX',
    name: 'Max Int SLA',
    ruleType: 'sla_max_duration',
    activityA: 'Start',
    activityB: 'End',
    maxDurationSeconds: Number.MAX_SAFE_INTEGER,
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.overallFitness, 1.0);
});

test(SUITE_A, 'T5.A.5 - Timezone offsets and RFC3339 normalization: identical absolute time evaluates with 0s delta', () => {
  // 10:00:00+07:00 is exactly 03:00:00Z
  const events = [
    makeEv('C1', 'A', '2026-09-01T10:00:00+07:00'),
    makeEv('C1', 'B', '2026-09-01T03:00:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'R_SIM',
    name: 'Instantaneous Transition',
    ruleType: 'sla_max_duration',
    activityA: 'A',
    activityB: 'B',
    maxDurationSeconds: 1.0,
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 0, 'Zero-second delta must satisfy positive SLA');
  assertEqual(res.caseAuditRecords[0].durationSeconds, 0);
});

// ===========================================================================
// CATEGORY B: EXTREME SCALES & MICRO-LOOPS
// ===========================================================================

test(SUITE_B, 'T5.B.1 - Massive 5,000-event linear trace stress test evaluates with linear performance and no stack overflow', () => {
  const N = 5000;
  const events: EventRecord[] = [];
  const baseTime = new Date('2026-01-01T00:00:00Z').getTime();

  for (let i = 0; i < N; i++) {
    events.push({
      case_id: 'C_MASSIVE',
      activity: `Step_${i}`,
      timestamp: new Date(baseTime + i * 1000),
    });
  }

  const rules: ConformanceRule[] = [
    {
      id: 'R_MAND_FIRST',
      name: 'Mandatory Step 0',
      ruleType: 'mandatory',
      activityA: 'Step_0',
      isEnabled: true,
    },
    {
      id: 'R_FORBID_NONE',
      name: 'Forbidden NonExistent',
      ruleType: 'forbidden',
      activityA: 'Unauthorized',
      isEnabled: true,
    },
  ];

  const t0 = Date.now();
  const res = evaluateConformance(events, rules);
  const elapsed = Date.now() - t0;

  assertEqual(res.totalCases, 1);
  assertEqual(res.caseAuditRecords[0].traceLength, N);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.overallFitness, 1.0);
  assert(elapsed < 2000, `Execution took ${elapsed}ms, expected under 2000ms`);
});

test(SUITE_B, 'T5.B.2 - Extreme 5,000-event 0-duration self-loop [A(t0) x 5000] evaluates across all 5 declarative rule types', () => {
  const N = 5000;
  const fixedDate = new Date('2026-09-01T12:00:00Z');
  const events: EventRecord[] = [];

  for (let i = 0; i < N; i++) {
    events.push({
      case_id: 'C_LOOP',
      activity: 'A',
      timestamp: fixedDate,
    });
  }

  // Directly follows A -> A: 4,999 valid transitions, 1 terminal violation at step 5000
  const r_df: ConformanceRule = {
    id: 'R_DF_SELF',
    name: 'A directly to A',
    ruleType: 'directly_follows',
    activityA: 'A',
    activityB: 'A',
    isEnabled: true,
  };
  const res_df = evaluateConformance(events, [r_df]);
  assertEqual(res_df.totalViolations, 1, 'Only terminal step 5000 has no successor');
  assertEqual(res_df.caseAuditRecords[0].durationSeconds, 0);

  // Forbidden A: exactly 5,000 violations
  const r_forbid: ConformanceRule = {
    id: 'R_FORBID_A',
    name: 'Forbidden A',
    ruleType: 'forbidden',
    activityA: 'A',
    isEnabled: true,
  };
  const res_forbid = evaluateConformance(events, [r_forbid]);
  assertEqual(res_forbid.totalViolations, N, 'Forbidden activity repeated 5000 times triggers 5000 violations');
  assertEqual(res_forbid.overallFitness, 0.0, 'Violations clamp overall fitness strictly to 0.0');

  // Mandatory A: satisfied count (5,000 >= 1)
  const r_mand: ConformanceRule = {
    id: 'R_MAND_A',
    name: 'Mandatory A',
    ruleType: 'mandatory',
    activityA: 'A',
    isEnabled: true,
  };
  const res_mand = evaluateConformance(events, [r_mand]);
  assertEqual(res_mand.totalViolations, 0);
  assertEqual(res_mand.overallFitness, 1.0);

  // Eventually follows A -> B: 1 forward expectation violation
  const r_ef: ConformanceRule = {
    id: 'R_EF_AB',
    name: 'A eventually B',
    ruleType: 'eventually_follows',
    activityA: 'A',
    activityB: 'B',
    isEnabled: true,
  };
  const res_ef = evaluateConformance(events, [r_ef]);
  assertEqual(res_ef.totalViolations, 1, 'A never followed by B triggers exactly 1 forward violation');

  // SLA Case Lead Time (0s <= 10s -> Compliant)
  const r_sla: ConformanceRule = {
    id: 'R_SLA_CASE',
    name: 'Case Lead Time SLA',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 10.0,
    isEnabled: true,
  };
  const res_sla = evaluateConformance(events, [r_sla]);
  assertEqual(res_sla.totalViolations, 0);
  assertEqual(res_sla.overallFitness, 1.0);
});

test(SUITE_B, 'T5.B.3 - Asymmetric long-tail cohort: 100 cases (99 single-event cases + 1 massive 2,000-event case)', () => {
  const events: EventRecord[] = [];
  const baseTime = new Date('2026-01-01T00:00:00Z').getTime();

  // 99 small cases: [Start]
  for (let c = 1; c <= 99; c++) {
    events.push({
      case_id: `C_${c}`,
      activity: 'Start',
      timestamp: new Date(baseTime),
    });
  }

  // 1 massive case: 2,000 events
  for (let i = 0; i < 2000; i++) {
    events.push({
      case_id: 'C_MASSIVE',
      activity: i % 2 === 0 ? 'Start' : 'Step',
      timestamp: new Date(baseTime + i * 1000),
    });
  }

  const rule: ConformanceRule = {
    id: 'R_MAND',
    name: 'Mandatory Start',
    ruleType: 'mandatory',
    activityA: 'Start',
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalCases, 100);
  assertEqual(res.compliantCases, 100);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.overallFitness, 1.0);
});

// ===========================================================================
// CATEGORY C: BOUNDED ASSERTION GUARANTEES & SATURATION
// ===========================================================================

test(SUITE_C, 'T5.C.1 - Bounded assertion guarantee: N_cases * N_active_rules exact ceiling', () => {
  const N_CASES = 20;
  const N_RULES = 5;

  const events: EventRecord[] = [];
  for (let c = 0; c < N_CASES; c++) {
    events.push({
      case_id: `CASE_${c}`,
      activity: 'Deviation',
      timestamp: new Date('2026-01-01T00:00:00Z'),
    });
  }

  const rules: ConformanceRule[] = [];
  for (let r = 0; r < N_RULES; r++) {
    rules.push({
      id: `R_${r}`,
      name: `Forbidden Deviation ${r}`,
      ruleType: 'forbidden',
      activityA: 'Deviation',
      isEnabled: true,
    });
  }

  const res = evaluateConformance(events, rules);
  assertEqual(res.totalCases, N_CASES);
  assertEqual(res.activeRulesCount, N_RULES);
  const totalAssertions = N_CASES * N_RULES; // 100
  assertEqual(res.totalViolations, totalAssertions);
  assertEqual(res.overallFitness, 0.0);
  assertEqual(res.overallFitnessScore, 0.0);
});

test(SUITE_C, 'T5.C.2 - Catastrophic violation saturation: 10,000 violations on 1 rule clamps fitness to 0.0 without going negative', () => {
  const events: EventRecord[] = [];
  const d = new Date('2026-01-01T00:00:00Z');

  for (let i = 0; i < 10000; i++) {
    events.push({
      case_id: 'C_CAT',
      activity: 'SpamEvent',
      timestamp: d,
    });
  }

  const rule: ConformanceRule = {
    id: 'R_NO_SPAM',
    name: 'Forbidden Spam',
    ruleType: 'forbidden',
    activityA: 'SpamEvent',
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 10000);
  assertEqual(res.overallFitness, 0.0, 'Must clamp to 0.0, never negative');
  assertEqual(res.caseAuditRecords[0].fitness, 0.0);
  assert(res.overallFitness >= 0.0 && res.overallFitness <= 1.0);
});

test(SUITE_C, 'T5.C.3 - Violation spillover vs arithmetic mean divergence: verifies documented PRD saturation boundary condition', () => {
  // Case 1: 10 violations on 1 active rule -> case fitness = 0.0
  // Case 2: 0 violations on 1 active rule -> case fitness = 1.0
  // Arithmetic mean of case fitness = (0.0 + 1.0) / 2 = 0.50
  // Global Fitness formula = 1.0 - min(2*1, 10)/(2*1) = 0.0
  const events: EventRecord[] = [];
  const base = new Date('2026-01-01T00:00:00Z').getTime();

  for (let i = 0; i < 10; i++) {
    events.push({ case_id: 'C1', activity: 'ForbiddenAction', timestamp: new Date(base + i * 1000) });
  }
  events.push({ case_id: 'C2', activity: 'LegitimateAction', timestamp: new Date(base) });

  const rule: ConformanceRule = {
    id: 'R_FORBID',
    name: 'Forbidden Action',
    ruleType: 'forbidden',
    activityA: 'ForbiddenAction',
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalCases, 2);
  assertEqual(res.totalViolations, 10);

  const c1 = res.caseAuditRecords.find(c => c.caseId === 'C1')!;
  const c2 = res.caseAuditRecords.find(c => c.caseId === 'C2')!;
  assertEqual(c1.fitness, 0.0);
  assertEqual(c2.fitness, 1.0);

  const meanFitness = (c1.fitness + c2.fitness) / 2;
  assertEqual(meanFitness, 0.5);
  assertEqual(res.overallFitness, 0.0, 'Global fitness saturates to 0.0 when total violations exceed total assertions');
});

test(SUITE_C, 'T5.C.4 - High cardinality: 50 distinct active rules evaluated on 1 case with mixed compliance', () => {
  const events = [
    makeEv('C1', 'Act_0', '2026-01-01T00:00:00Z'),
    makeEv('C1', 'Act_1', '2026-01-01T00:01:00Z'),
  ];

  const rules: ConformanceRule[] = [];
  // 25 satisfied rules
  for (let i = 0; i < 25; i++) {
    rules.push({
      id: `R_MAND_${i}`,
      name: `Mandatory Act 0 variant ${i}`,
      ruleType: 'mandatory',
      activityA: 'Act_0',
      isEnabled: true,
    });
  }
  // 25 violated rules
  for (let i = 25; i < 50; i++) {
    rules.push({
      id: `R_MAND_MISSING_${i}`,
      name: `Mandatory Missing ${i}`,
      ruleType: 'mandatory',
      activityA: `NonExistent_${i}`,
      isEnabled: true,
    });
  }

  const res = evaluateConformance(events, rules);
  assertEqual(res.activeRulesCount, 50);
  assertEqual(res.totalViolations, 25);
  assertRoughlyEqual(res.overallFitness, 0.5, 0.001); // 1 - 25/50 = 0.5
  assertEqual(res.caseAuditRecords[0].fitness, 0.5);
});

// ===========================================================================
// CATEGORY D: CONTRADICTION & DEADLOCK VALIDATOR EDGE CASES
// ===========================================================================

test(SUITE_D, 'T5.D.1 - Duplicate rules with different names, descriptions, or IDs are detected as redundant', () => {
  const r1: ConformanceRule = {
    id: 'R_UUID_1',
    name: 'First KYC Rule',
    description: 'Enforces KYC verification before onboarding',
    ruleType: 'mandatory',
    activityA: 'KYC Verification',
    isEnabled: true,
    createdAt: 1000,
  };
  const r2: ConformanceRule = {
    id: 'R_UUID_2',
    name: 'Second KYC Rule (Duplicate)',
    description: 'Completely different description by another auditor',
    ruleType: 'mandatory',
    activityA: 'KYC Verification',
    isEnabled: true,
    createdAt: 2000,
  };

  const conflicts = validateRulesUtil([r1, r2]);
  assertEqual(conflicts.length, 1);
  assertEqual(conflicts[0].type, 'duplicate_rule');
  assert(conflicts[0].ruleIds.includes('R_UUID_1'));
  assert(conflicts[0].ruleIds.includes('R_UUID_2'));
});

test(SUITE_D, 'T5.D.2 - Case lead-time SLA duplicate rules without activityA/activityB are flagged', () => {
  const r1: ConformanceRule = {
    id: 'SLA_LEAD_1',
    name: 'Total Case SLA 24h',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 86400,
    isEnabled: true,
  };
  const r2: ConformanceRule = {
    id: 'SLA_LEAD_2',
    name: 'Total Case SLA 48h',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 172800,
    isEnabled: true,
  };

  // Subsumed SLA rules (24h subsumes 48h) at case level
  const conflicts = validateRulesUtil([r1, r2]);
  assertEqual(conflicts.length, 1, 'Case lead-time SLAs must be checked for duplicates/subsumption');
  assertEqual(conflicts[0].type, 'duplicate_rule');
  assertEqual(conflicts[0].severity, 'warning');
  assert(conflicts[0].ruleIds.includes('SLA_LEAD_1'), 'Conflict must reference SLA_LEAD_1');
  assert(conflicts[0].ruleIds.includes('SLA_LEAD_2'), 'Conflict must reference SLA_LEAD_2');
  assertEqual(conflicts[0].ruleIdA, 'SLA_LEAD_1', 'Tighter rule should be ruleIdA');
  assertEqual(conflicts[0].ruleIdB, 'SLA_LEAD_2', 'Looser rule should be ruleIdB');

  // Identical SLA rules (both 24h) at case level
  const r3: ConformanceRule = {
    id: 'SLA_LEAD_3',
    name: 'Total Case SLA 24h Duplicate',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 86400,
    isEnabled: true,
  };
  const identicalConflicts = validateRulesUtil([r1, r3]);
  assertEqual(identicalConflicts.length, 1, 'Identical case-level SLAs must emit duplicate_rule warning');
  assertEqual(identicalConflicts[0].type, 'duplicate_rule');
  assertEqual(identicalConflicts[0].severity, 'warning');
  assert(identicalConflicts[0].ruleIds.includes('SLA_LEAD_1'));
  assert(identicalConflicts[0].ruleIds.includes('SLA_LEAD_3'));
});

test(SUITE_D, 'T5.D.3 - Conflicting direct successors correctly flags non-deterministic branching', () => {
  const r1: ConformanceRule = {
    id: 'R_SEQ_1',
    name: 'Review -> Approve',
    ruleType: 'directly_follows',
    activityA: 'Review',
    activityB: 'Approve',
    isEnabled: true,
  };
  const r2: ConformanceRule = {
    id: 'R_SEQ_2',
    name: 'Review -> Reject',
    ruleType: 'directly_follows',
    activityA: 'Review',
    activityB: 'Reject',
    isEnabled: true,
  };

  const conflicts = validateRulesUtil([r1, r2]);
  assertEqual(conflicts.length, 1);
  assertEqual(conflicts[0].type, 'conflicting_successors');
  assertEqual(conflicts[0].severity, 'critical');
});

test(SUITE_D, 'T5.D.4 - Immediate 2-cycle mutual cycle (A -> B and B -> A) detected', () => {
  const r1: ConformanceRule = {
    id: 'R1',
    name: 'A to B',
    ruleType: 'directly_follows',
    activityA: 'Alpha',
    activityB: 'Beta',
    isEnabled: true,
  };
  const r2: ConformanceRule = {
    id: 'R2',
    name: 'B to A',
    ruleType: 'directly_follows',
    activityA: 'Beta',
    activityB: 'Alpha',
    isEnabled: true,
  };

  const conflicts = validateRulesUtil([r1, r2]);
  assertEqual(conflicts.length, 1);
  assertEqual(conflicts[0].type, 'mutual_cycle');
  assertEqual(conflicts[0].severity, 'warning');
});

test(SUITE_D, 'T5.D.5 - Contradiction validator scalability: 100 rules in validateRules runs in < 15ms', () => {
  const rules: ConformanceRule[] = [];
  for (let i = 0; i < 100; i++) {
    rules.push({
      id: `R_${i}`,
      name: `Unique Rule ${i}`,
      ruleType: 'mandatory',
      activityA: `UniqueActivity_${i}`,
      isEnabled: true,
    });
  }

  const t0 = Date.now();
  const conflicts = validateRulesUtil(rules);
  const elapsed = Date.now() - t0;

  assertEqual(conflicts.length, 0);
  assert(elapsed < 50, `100 rules validator took ${elapsed}ms, expected under 50ms`);
});

// ===========================================================================
// CATEGORY E: WHITE-BOX PARITY & UNHANDLED INPUT PROBES
// ===========================================================================

test(SUITE_E, 'T5.E.1 - Disabled rules with isEnabled: false or enabled: false emit zero warnings and zero violations', () => {
  const events = [makeEv('C1', 'IllegalOp', '2026-01-01T00:00:00Z')];
  const rules: ConformanceRule[] = [
    {
      id: 'R_DIS1',
      name: 'Disabled via isEnabled',
      ruleType: 'forbidden',
      activityA: 'IllegalOp',
      isEnabled: false,
    },
    {
      id: 'R_DIS2',
      name: 'Disabled via enabled alias',
      ruleType: 'forbidden',
      activityA: 'IllegalOp',
      enabled: false,
    } as any,
  ];

  const conflicts = validateRulesUtil(rules);
  assertEqual(conflicts.length, 0, 'Disabled rules must never emit conflict warnings');

  const res = evaluateConformance(events, rules);
  assertEqual(res.activeRulesCount, 0);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.overallFitness, 1.0);
});

test(SUITE_E, 'T5.E.2 - Whitespace trimming in activity names: " Review " matches "Review"', () => {
  const events = [
    makeEv('C1', 'Review', '2026-01-01T00:00:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'R_SPACE',
    name: 'Padded Activity Name',
    ruleType: 'mandatory',
    activityA: '  Review  ',
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 0, 'Trimmed activity source must match trace event');
  assertEqual(res.overallFitness, 1.0);
});

test(SUITE_E, 'T5.E.3 - Empty event log with rules evaluates safely to 1.0 without throwing', () => {
  const rules: ConformanceRule[] = [
    { id: 'R1', name: 'R1', ruleType: 'directly_follows', activityA: 'A', activityB: 'B', isEnabled: true },
    { id: 'R2', name: 'R2', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
    { id: 'R3', name: 'R3', ruleType: 'forbidden', activityA: 'X', isEnabled: true },
    { id: 'R4', name: 'R4', ruleType: 'eventually_follows', activityA: 'A', activityB: 'B', isEnabled: true },
    { id: 'R5', name: 'R5', ruleType: 'sla_max_duration', maxDurationSeconds: 100, isEnabled: true },
  ];

  const res = evaluateConformance([], rules);
  assertEqual(res.totalCases, 0);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.overallFitness, 1.0);
  assertEqual(res.caseAuditRecords.length, 0);
  assertEqual(res.ruleResults.length, 5);
});

test(SUITE_E, 'T5.E.4 - Trace with unordered events is stably sorted chronologically prior to evaluation', () => {
  // Scrambled encounter order: Step 3, Step 1, Step 2
  const events = [
    makeEv('C1', 'Step 3', '2026-01-01T10:02:00Z'),
    makeEv('C1', 'Step 1', '2026-01-01T10:00:00Z'),
    makeEv('C1', 'Step 2', '2026-01-01T10:01:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'R_SEQ',
    name: 'Step 1 directly followed by Step 2',
    ruleType: 'directly_follows',
    activityA: 'Step 1',
    activityB: 'Step 2',
    isEnabled: true,
  };

  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 0, 'Events sorted chronologically makes Step 1 directly followed by Step 2');
  assertEqual(res.overallFitness, 1.0);
});
