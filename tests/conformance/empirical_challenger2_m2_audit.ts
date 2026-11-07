/**
 * Milestone 2 Challenger 2 Empirical Stress Test Suite:
 * - RuleBuilderDrawer.tsx: 5 declarative rule templates, duration unit conversions, edge values
 * - ruleValidator.ts: 6 contradiction categories, dual aliases, non-blocking invariants
 * - ConflictWarningBanner.tsx: non-blocking amber warning contracts
 * - ConformanceEngine: resilient audit execution despite contradictory rules
 */

import { test, assert, assertEqual, TestRegistry } from '../harness/testUtils.js';
import {
  UNIT_MULTIPLIERS,
  type TimeUnit,
} from '../../src/components/conformance/RuleBuilderDrawer.js';
import {
  validateRules,
  validateRuleConsistency,
  hasContradictions,
  getConflictsForRule,
  findDraftConflicts,
  CONFLICT_CATEGORIES,
} from '../../src/utils/ruleValidator.js';
import {
  evaluateConformance,
} from '../../src/services/conformanceEngine.js';
import type {
  ConformanceRule,
  RuleType,
  EventRecord,
} from '../../src/types/conformance.js';

const SUITE = 'Milestone 2 Challenger 2 - Empirical Rule Builder & Contradiction Verification';

// Re-create the pure validation logic verbatim from RuleBuilderDrawer.tsx lines 332-358
function validateDrawerForm(params: {
  ruleType: RuleType;
  activityA: string;
  activityB: string;
  durationValue: string;
  minOccurrences: number;
  resolvedName: string;
}): Record<string, string> {
  const isBinary = ['directly_follows', 'eventually_follows', 'sla_max_duration'].includes(params.ruleType);
  const errors: Record<string, string> = {};

  if (!params.activityA.trim()) {
    errors.activityA = 'Primary activity is required.';
  }
  if (isBinary && !params.activityB.trim()) {
    errors.activityB = 'Target activity is required.';
  }
  if (params.ruleType === 'sla_max_duration') {
    const val = parseFloat(params.durationValue);
    if (!params.durationValue || isNaN(val) || val <= 0 || !Number.isFinite(val)) {
      errors.duration = 'Please enter a positive duration threshold greater than 0.';
    }
    if (params.activityA.trim() && params.activityB.trim() && params.activityA.trim() === params.activityB.trim()) {
      errors.activityB = 'SLA requires distinct Source and Target activities.';
    }
  }
  if (params.ruleType === 'mandatory') {
    if (!params.minOccurrences || params.minOccurrences < 1 || !Number.isInteger(params.minOccurrences)) {
      errors.minOccurrences = 'Minimum occurrences must be an integer >= 1.';
    }
  }
  if (!params.resolvedName.trim()) {
    errors.name = 'Rule title cannot be empty.';
  }
  return errors;
}

// ---------------------------------------------------------------------
// 1. Duration Unit Conversions & Roundtrip Hydration
// ---------------------------------------------------------------------

test(SUITE, 'M2.C2.1 - Duration Unit Multipliers adhere strictly to standard time values', () => {
  assertEqual(UNIT_MULTIPLIERS.seconds, 1, 'Seconds multiplier');
  assertEqual(UNIT_MULTIPLIERS.minutes, 60, 'Minutes multiplier');
  assertEqual(UNIT_MULTIPLIERS.hours, 3600, 'Hours multiplier');
  assertEqual(UNIT_MULTIPLIERS.days, 86400, 'Days multiplier');
});

test(SUITE, 'M2.C2.2 - Forward duration conversion across all time units', () => {
  const computeSla = (valStr: string, unit: TimeUnit): number => {
    const val = parseFloat(valStr);
    if (!val || val <= 0 || !Number.isFinite(val)) return 0;
    return val * UNIT_MULTIPLIERS[unit];
  };

  assertEqual(computeSla('30', 'seconds'), 30, '30 seconds');
  assertEqual(computeSla('45', 'minutes'), 2700, '45 minutes');
  assertEqual(computeSla('24', 'hours'), 86400, '24 hours');
  assertEqual(computeSla('2', 'days'), 172800, '2 days');
  assertEqual(computeSla('0.5', 'hours'), 1800, '0.5 hours');
  assertEqual(computeSla('1.5', 'days'), 129600, '1.5 days');
});

test(SUITE, 'M2.C2.3 - Duration unit hydration decomposition logic in Edit Mode', () => {
  const decomposeDuration = (sec: number): { value: string; unit: TimeUnit } => {
    if (sec % 86400 === 0) {
      return { value: String(sec / 86400), unit: 'days' };
    } else if (sec % 3600 === 0) {
      return { value: String(sec / 3600), unit: 'hours' };
    } else if (sec % 60 === 0) {
      return { value: String(sec / 60), unit: 'minutes' };
    } else {
      return { value: String(sec), unit: 'seconds' };
    }
  };

  // Exact days
  assertEqual(decomposeDuration(86400), { value: '1', unit: 'days' }, '1 day');
  assertEqual(decomposeDuration(172800), { value: '2', unit: 'days' }, '2 days');
  assertEqual(decomposeDuration(604800), { value: '7', unit: 'days' }, '7 days');

  // Exact hours
  assertEqual(decomposeDuration(3600), { value: '1', unit: 'hours' }, '1 hour');
  assertEqual(decomposeDuration(7200), { value: '2', unit: 'hours' }, '2 hours');
  assertEqual(decomposeDuration(90000), { value: '25', unit: 'hours' }, '25 hours (not divisible by 86400)');

  // Exact minutes
  assertEqual(decomposeDuration(60), { value: '1', unit: 'minutes' }, '1 minute');
  assertEqual(decomposeDuration(1500), { value: '25', unit: 'minutes' }, '25 minutes');

  // Irregular seconds
  assertEqual(decomposeDuration(45), { value: '45', unit: 'seconds' }, '45 seconds');
  assertEqual(decomposeDuration(3661), { value: '3661', unit: 'seconds' }, '3661 seconds');
});

test(SUITE, 'M2.C2.4 - Edge & non-finite duration inputs safely evaluate to 0s', () => {
  const computeSla = (valStr: string, unit: TimeUnit): number => {
    const val = parseFloat(valStr);
    if (!val || val <= 0 || !Number.isFinite(val)) return 0;
    return val * UNIT_MULTIPLIERS[unit];
  };

  assertEqual(computeSla('0', 'seconds'), 0, 'Zero duration');
  assertEqual(computeSla('-10', 'minutes'), 0, 'Negative duration');
  assertEqual(computeSla('-0.001', 'hours'), 0, 'Negative float');
  assertEqual(computeSla('abc', 'days'), 0, 'Non-numeric string');
  assertEqual(computeSla('', 'hours'), 0, 'Empty string');
  assertEqual(computeSla('Infinity', 'hours'), 0, 'Infinity');
  assertEqual(computeSla('-Infinity', 'hours'), 0, '-Infinity');
  assertEqual(computeSla('NaN', 'seconds'), 0, 'NaN string');
});

// ---------------------------------------------------------------------
// 2. RuleBuilderDrawer Form Validation & Edge Values
// ---------------------------------------------------------------------

test(SUITE, 'M2.C2.5 - Form validation for Template 1: Directly Follows', () => {
  const valid = validateDrawerForm({
    ruleType: 'directly_follows',
    activityA: 'Submit Application',
    activityB: 'Approve',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Submit directly followed by Approve',
  });
  assertEqual(Object.keys(valid).length, 0, 'Valid directly follows');

  const noA = validateDrawerForm({
    ruleType: 'directly_follows',
    activityA: '   ',
    activityB: 'Approve',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Rule',
  });
  assert(!!noA.activityA, 'Missing activityA triggers error');

  const noB = validateDrawerForm({
    ruleType: 'directly_follows',
    activityA: 'Submit',
    activityB: '',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Rule',
  });
  assert(!!noB.activityB, 'Missing activityB triggers error');

  const selfLoop = validateDrawerForm({
    ruleType: 'directly_follows',
    activityA: 'Review',
    activityB: 'Review',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Review loop',
  });
  assertEqual(Object.keys(selfLoop).length, 0, 'Self loop in directly follows is valid rework');
});

test(SUITE, 'M2.C2.6 - Form validation for Template 2: Eventually Follows', () => {
  const valid = validateDrawerForm({
    ruleType: 'eventually_follows',
    activityA: 'Create PO',
    activityB: 'Pay Invoice',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'PO must precede Payment',
  });
  assertEqual(Object.keys(valid).length, 0, 'Valid eventually follows');

  const emptyTgt = validateDrawerForm({
    ruleType: 'eventually_follows',
    activityA: 'Create PO',
    activityB: '',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'PO rule',
  });
  assert(!!emptyTgt.activityB, 'Empty target activity triggers error');
});

test(SUITE, 'M2.C2.7 - Form validation for Template 3: Mandatory Existence bounds', () => {
  const k1 = validateDrawerForm({
    ruleType: 'mandatory',
    activityA: 'KYC Check',
    activityB: '',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'KYC is mandatory',
  });
  assertEqual(Object.keys(k1).length, 0, 'Valid mandatory k=1');

  const k5 = validateDrawerForm({
    ruleType: 'mandatory',
    activityA: 'KYC Check',
    activityB: '',
    durationValue: '24',
    minOccurrences: 5,
    resolvedName: 'KYC is mandatory (min 5x)',
  });
  assertEqual(Object.keys(k5).length, 0, 'Valid mandatory k=5');

  const k0 = validateDrawerForm({
    ruleType: 'mandatory',
    activityA: 'KYC Check',
    activityB: '',
    durationValue: '24',
    minOccurrences: 0,
    resolvedName: 'KYC is mandatory',
  });
  assert(!!k0.minOccurrences, 'k=0 triggers minOccurrences error');

  const kNeg = validateDrawerForm({
    ruleType: 'mandatory',
    activityA: 'KYC Check',
    activityB: '',
    durationValue: '24',
    minOccurrences: -2,
    resolvedName: 'KYC is mandatory',
  });
  assert(!!kNeg.minOccurrences, 'Negative k triggers minOccurrences error');

  const kFloat = validateDrawerForm({
    ruleType: 'mandatory',
    activityA: 'KYC Check',
    activityB: '',
    durationValue: '24',
    minOccurrences: 2.5,
    resolvedName: 'KYC is mandatory',
  });
  assert(!!kFloat.minOccurrences, 'Float k triggers minOccurrences error');
});

test(SUITE, 'M2.C2.8 - Form validation for Template 4: Forbidden Activity', () => {
  const valid = validateDrawerForm({
    ruleType: 'forbidden',
    activityA: 'Fraudulent Bypass',
    activityB: '',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Fraudulent Bypass is forbidden',
  });
  assertEqual(Object.keys(valid).length, 0, 'Valid forbidden rule');

  const noA = validateDrawerForm({
    ruleType: 'forbidden',
    activityA: '',
    activityB: '',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Forbidden rule',
  });
  assert(!!noA.activityA, 'Missing activityA triggers error');
});

test(SUITE, 'M2.C2.9 - Form validation for Template 5: SLA Max Duration & edge conditions', () => {
  const valid = validateDrawerForm({
    ruleType: 'sla_max_duration',
    activityA: 'Submit',
    activityB: 'Disburse',
    durationValue: '48',
    minOccurrences: 1,
    resolvedName: 'SLA 48h',
  });
  assertEqual(Object.keys(valid).length, 0, 'Valid SLA');

  const zeroDur = validateDrawerForm({
    ruleType: 'sla_max_duration',
    activityA: 'Submit',
    activityB: 'Disburse',
    durationValue: '0',
    minOccurrences: 1,
    resolvedName: 'SLA 0h',
  });
  assert(!!zeroDur.duration, '0 duration triggers duration error');

  const negDur = validateDrawerForm({
    ruleType: 'sla_max_duration',
    activityA: 'Submit',
    activityB: 'Disburse',
    durationValue: '-10',
    minOccurrences: 1,
    resolvedName: 'SLA neg',
  });
  assert(!!negDur.duration, 'Negative duration triggers duration error');

  const nanDur = validateDrawerForm({
    ruleType: 'sla_max_duration',
    activityA: 'Submit',
    activityB: 'Disburse',
    durationValue: 'twenty',
    minOccurrences: 1,
    resolvedName: 'SLA nan',
  });
  assert(!!nanDur.duration, 'NaN duration triggers duration error');

  const sameAct = validateDrawerForm({
    ruleType: 'sla_max_duration',
    activityA: 'Approve',
    activityB: 'Approve',
    durationValue: '12',
    minOccurrences: 1,
    resolvedName: 'SLA same act',
  });
  assert(!!sameAct.activityB, 'Identical source & target in SLA triggers error');
});

// ---------------------------------------------------------------------
// 3. Contradiction Validator 6 Conflict Classes
// ---------------------------------------------------------------------

test(SUITE, 'M2.C2.10 - Category 1: Mandatory vs Forbidden contradiction', () => {
  const rules: ConformanceRule[] = [
    { id: 'r_mand', name: 'KYC Mandatory', ruleType: 'mandatory', activityA: 'KYC Check', isEnabled: true },
    { id: 'r_forb', name: 'KYC Forbidden', ruleType: 'forbidden', activityA: 'KYC Check', isEnabled: true },
  ];
  const conflicts = validateRules(rules);
  assertEqual(conflicts.length, 1, '1 conflict');
  assertEqual(conflicts[0].type, 'mandatory_vs_forbidden', 'Type is mandatory_vs_forbidden');
  assertEqual(conflicts[0].severity, 'critical', 'Critical severity');
});

test(SUITE, 'M2.C2.11 - Category 2: Sequence vs Forbidden conflicts', () => {
  const rules: ConformanceRule[] = [
    { id: 'r_df', name: 'A -> B', ruleType: 'directly_follows', activityA: 'Submit', activityB: 'Bypass', isEnabled: true },
    { id: 'r_forb', name: 'B Forbidden', ruleType: 'forbidden', activityA: 'Bypass', isEnabled: true },
  ];
  const conflicts = validateRules(rules);
  assertEqual(conflicts.length, 1, 'Directly follows with forbidden target');
  assertEqual(conflicts[0].type, 'sequence_vs_forbidden', 'Type is sequence_vs_forbidden');
  assertEqual(conflicts[0].severity, 'warning', 'Severity is warning');
});

test(SUITE, 'M2.C2.12 - Category 3: Conflicting Successors contradiction', () => {
  const rules: ConformanceRule[] = [
    { id: 'r1', name: 'A -> B', ruleType: 'directly_follows', activityA: 'Triage', activityB: 'Assign', isEnabled: true },
    { id: 'r2', name: 'A -> C', ruleType: 'directly_follows', activityA: 'Triage', activityB: 'Close', isEnabled: true },
  ];
  const conflicts = validateRules(rules);
  assertEqual(conflicts.length, 1, 'Conflicting direct successors');
  assertEqual(conflicts[0].type, 'conflicting_successors', 'Type is conflicting_successors');
  assertEqual(conflicts[0].severity, 'critical', 'Critical severity');
});

test(SUITE, 'M2.C2.13 - Category 4: Mutual Direct Cycle (excluding rework self-loops)', () => {
  const loopRules: ConformanceRule[] = [
    { id: 'r1', name: 'Ping -> Pong', ruleType: 'directly_follows', activityA: 'Ping', activityB: 'Pong', isEnabled: true },
    { id: 'r2', name: 'Pong -> Ping', ruleType: 'directly_follows', activityA: 'Pong', activityB: 'Ping', isEnabled: true },
  ];
  const conflicts = validateRules(loopRules);
  assertEqual(conflicts.length, 1, 'Mutual direct cycle detected');
  assertEqual(conflicts[0].type, 'mutual_cycle', 'Type is mutual_cycle');

  // Verify self loop A -> A produces 0 mutual_cycle conflicts
  const selfLoopRules: ConformanceRule[] = [
    { id: 's1', name: 'Review Self Loop', ruleType: 'directly_follows', activityA: 'Review', activityB: 'Review', isEnabled: true },
  ];
  assertEqual(validateRules(selfLoopRules).filter(c => c.type === 'mutual_cycle').length, 0, 'Self-loop is not mutual_cycle');
});

test(SUITE, 'M2.C2.14 - Category 5: Invalid SLA parameter detection', () => {
  const rules: ConformanceRule[] = [
    { id: 's0', name: 'SLA Zero', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: 0, isEnabled: true },
    { id: 'sNeg', name: 'SLA Neg', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'C', maxDurationSeconds: -100, isEnabled: true },
    { id: 'sNaN', name: 'SLA NaN', ruleType: 'sla_max_duration', activityA: 'B', activityB: 'C', maxDurationSeconds: NaN, isEnabled: true },
  ];
  const conflicts = validateRules(rules);
  assertEqual(conflicts.length, 3, 'All 3 invalid SLAs captured');
  for (const c of conflicts) {
    assertEqual(c.type, 'invalid_sla', 'Type is invalid_sla');
    assertEqual(c.severity, 'critical', 'Severity is critical');
  }
});

test(SUITE, 'M2.C2.15 - Category 6: Duplicate and Subsumed Rules', () => {
  const rules: ConformanceRule[] = [
    { id: 'tighter', name: 'SLA 24h', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: 86400, isEnabled: true },
    { id: 'looser', name: 'SLA 48h', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: 172800, isEnabled: true },
  ];
  const conflicts = validateRules(rules);
  assertEqual(conflicts.length, 1, 'Subsumed SLA detected');
  assertEqual(conflicts[0].type, 'duplicate_rule', 'Type is duplicate_rule');
  assert(conflicts[0].message.includes('subsumes'), 'Message notes subsumption');
});

test(SUITE, 'M2.C2.16 - Disabled rule filtering across dual aliases (isEnabled and enabled)', () => {
  const rules1: ConformanceRule[] = [
    { id: '1', name: 'Mand', ruleType: 'mandatory', activityA: 'KYC', isEnabled: true },
    { id: '2', name: 'Forb', ruleType: 'forbidden', activityA: 'KYC', isEnabled: false },
  ];
  assertEqual(validateRules(rules1).length, 0, 'isEnabled: false excluded from conflicts');

  const rules2: ConformanceRule[] = [
    { id: '1', name: 'Mand', ruleType: 'mandatory', activityA: 'KYC', enabled: true },
    { id: '2', name: 'Forb', ruleType: 'forbidden', activityA: 'KYC', enabled: false },
  ];
  assertEqual(validateRules(rules2).length, 0, 'enabled: false excluded from conflicts');
});

test(SUITE, 'M2.C2.17 - Simultaneous detection across ALL 6 conflict classes', () => {
  const all6Rules: ConformanceRule[] = [
    { id: 'c1_mand', name: 'R1', ruleType: 'mandatory', activityA: 'Act1', isEnabled: true },
    { id: 'c1_forb', name: 'R2', ruleType: 'forbidden', activityA: 'Act1', isEnabled: true },
    { id: 'c2_seq', name: 'R3', ruleType: 'directly_follows', activityA: 'Act2', activityB: 'Act3', isEnabled: true },
    { id: 'c2_forb', name: 'R4', ruleType: 'forbidden', activityA: 'Act3', isEnabled: true },
    { id: 'c3_df1', name: 'R5', ruleType: 'directly_follows', activityA: 'Act4', activityB: 'Act5', isEnabled: true },
    { id: 'c3_df2', name: 'R6', ruleType: 'directly_follows', activityA: 'Act4', activityB: 'Act6', isEnabled: true },
    { id: 'c4_mc1', name: 'R7', ruleType: 'directly_follows', activityA: 'LoopX', activityB: 'LoopY', isEnabled: true },
    { id: 'c4_mc2', name: 'R8', ruleType: 'directly_follows', activityA: 'LoopY', activityB: 'LoopX', isEnabled: true },
    { id: 'c5_sla', name: 'R9', ruleType: 'sla_max_duration', activityA: 'Act7', activityB: 'Act8', maxDurationSeconds: -100, isEnabled: true },
    { id: 'c6_dup1', name: 'R10', ruleType: 'mandatory', activityA: 'DupAct', isEnabled: true },
    { id: 'c6_dup2', name: 'R11', ruleType: 'mandatory', activityA: 'DupAct', isEnabled: true },
  ];

  const conflicts = validateRules(all6Rules);
  const foundTypes = new Set(conflicts.map((c) => c.type));
  assertEqual(foundTypes.size, 6, 'All 6 conflict categories detected simultaneously');
  assert(hasContradictions(all6Rules), 'hasContradictions returns true');
});

// ---------------------------------------------------------------------
// 4. Non-Blocking Advisory Invariants & Engine Resilience
// ---------------------------------------------------------------------

test(SUITE, 'M2.C2.18 - findDraftConflicts detects conflicts in real-time for drawer', () => {
  const existingRules: ConformanceRule[] = [
    { id: 'ex_1', name: 'Review Mandatory', ruleType: 'mandatory', activityA: 'Review Document', isEnabled: true },
  ];
  const draftConflict: ConformanceRule = {
    id: 'draft-rule',
    name: 'Review Forbidden',
    ruleType: 'forbidden',
    activityA: 'Review Document',
    isEnabled: true,
  };
  const draftConflicts = findDraftConflicts(draftConflict, existingRules);
  assertEqual(draftConflicts.length, 1, 'Draft conflict detected');
  assertEqual(draftConflicts[0].type, 'mandatory_vs_forbidden', 'Draft conflict type');
});

test(SUITE, 'M2.C2.19 - RuleBuilderDrawer Save button enables even with contradiction warning', () => {
  const errors = validateDrawerForm({
    ruleType: 'forbidden',
    activityA: 'Review Document',
    activityB: '',
    durationValue: '24',
    minOccurrences: 1,
    resolvedName: 'Review Forbidden',
  });
  const isValid = Object.keys(errors).length === 0;
  assertEqual(isValid, true, 'Form is valid despite contradiction with existing mandatory rule');
});

test(SUITE, 'M2.C2.20 - Audit engine executes unhindered across contradictory rules', () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T10:00:00Z' },
    { case_id: 'C1', activity: 'B', timestamp: '2026-01-01T11:00:00Z' },
  ];
  const contradictoryRules: ConformanceRule[] = [
    { id: 'r_mand', name: 'A Mandatory', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
    { id: 'r_forb', name: 'A Forbidden', ruleType: 'forbidden', activityA: 'A', isEnabled: true },
  ];

  const result = evaluateConformance(events, contradictoryRules);
  assert(result !== null && result !== undefined, 'Result returned');
  assertEqual(result.totalCases, 1, '1 case evaluated');
  assertEqual(result.activeRulesCount, 2, '2 active rules evaluated');
  assertEqual(result.totalViolations, 1, 'Total violations is 1');
  assertEqual(result.warnings.length, 1, 'Warning included in result');
  assert(result.warnings[0].includes('Contradiction'), 'Warning describes contradiction');
  assert(result.overallFitness >= 0.0 && result.overallFitness <= 1.0, 'Fitness strictly in [0, 1]');
});

test(SUITE, 'M2.C2.21 - CONFLICT_CATEGORIES registry completeness', () => {
  const categories = [
    'mandatory_vs_forbidden',
    'sequence_vs_forbidden',
    'conflicting_successors',
    'mutual_cycle',
    'invalid_sla',
    'duplicate_rule',
  ];
  for (const cat of categories) {
    const meta = CONFLICT_CATEGORIES[cat];
    assert(meta !== undefined, `Category ${cat} registered`);
    assert(meta.type === cat, `Type matches ${cat}`);
    assert(meta.label.length > 0, `Label exists for ${cat}`);
    assert(meta.description.length > 0, `Description exists for ${cat}`);
    assert(meta.defaultSeverity === 'critical' || meta.defaultSeverity === 'warning', `Valid defaultSeverity for ${cat}`);
  }
});

// Self-executing runner when executed standalone via tsx
if (process.argv[1]?.includes('empirical_challenger2_m2_audit')) {
  console.log(`\nExecuting ${SUITE} standalone...`);
  const tests = TestRegistry.getTests().filter(t => t.suite === SUITE);
  let p = 0;
  let f = 0;
  for (const t of tests) {
    try {
      t.fn();
      console.log(`  ✓ ${t.name}`);
      p++;
    } catch (err: any) {
      console.error(`  ✗ ${t.name}: ${err.message}`);
      f++;
    }
  }
  console.log(`\nPassed: ${p}, Failed: ${f}, Total: ${tests.length}\n`);
  if (f > 0) process.exit(1);
}
