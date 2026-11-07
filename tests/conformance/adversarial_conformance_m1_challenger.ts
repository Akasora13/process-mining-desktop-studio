import { test, assert, assertEqual, assertRoughlyEqual, TestRegistry } from '../harness/testUtils.js';
import {
  evaluateConformance,
  evaluateConformanceEngine,
  validateRules,
  validateRuleConsistency,
} from '../../src/services/conformanceEngine.js';
import type { EventRecord } from '../../src/types/processMining.js';
import type { ConformanceRule } from '../../src/types/conformance.js';
import * as fs from 'fs';
import * as path from 'path';

const SUITE = 'Milestone 1 Challenger - Adversarial Empirical Verification & Parity';

function makeEvent(case_id: string, activity: string, iso: string): EventRecord {
  return {
    case_id,
    activity,
    timestamp: new Date(iso),
  };
}

// ---------------------------------------------------------------------------
// 1. Direct Rust vs TS Parity Verification from Serialized Outputs
// ---------------------------------------------------------------------------
test(SUITE, 'C1.1 - Direct parity with Rust engine across S1-S5 scenarios', () => {
  const jsonPath = path.resolve('src-tauri/target/rust_adversarial_conformance_m1.json');
  assert(fs.existsSync(jsonPath), `Rust dump file must exist at ${jsonPath}`);
  const rustDump = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

  // Scenario 1: Clean Slate
  const s1Events = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'B', '2026-09-01T08:10:00Z'),
    makeEvent('C2', 'C', '2026-09-01T08:00:00Z'),
  ];
  const s1Res = evaluateConformance(s1Events, []);
  const r1 = rustDump.S1_clean_slate;
  assertEqual(s1Res.overallFitness, r1.overallFitness, 'S1 overallFitness');
  assertEqual(s1Res.overallFitnessScore, r1.overallFitnessScore, 'S1 overallFitnessScore');
  assertEqual(s1Res.totalCases, r1.totalCases, 'S1 totalCases');
  assertEqual(s1Res.compliantCases, r1.compliantCases, 'S1 compliantCases');
  assertEqual(s1Res.nonCompliantCases, r1.nonCompliantCases, 'S1 nonCompliantCases');
  assertEqual(s1Res.totalViolations, r1.totalViolations, 'S1 totalViolations');

  // Scenario 2: Empty Log
  const s2Rules: ConformanceRule[] = [
    { id: 'r1', name: 'Mandatory A', ruleType: 'mandatory', activityA: 'A', isEnabled: true, minOccurrences: 1 },
  ];
  const s2Res = evaluateConformance([], s2Rules);
  const r2 = rustDump.S2_empty_log;
  assertEqual(s2Res.overallFitness, r2.overallFitness, 'S2 overallFitness');
  assertEqual(s2Res.totalCases, r2.totalCases, 'S2 totalCases');
  assertEqual(s2Res.compliantCases, r2.compliantCases, 'S2 compliantCases');
  assertEqual(s2Res.ruleResults[0].complianceRate, r2.ruleResults[0].complianceRate, 'S2 complianceRate');

  // Scenario 3: Single-Event Trace (N=1)
  const s3Events = [makeEvent('C1', 'A', '2026-09-01T08:00:00Z')];
  const s3Rules: ConformanceRule[] = [
    { id: 'r1', name: 'Directly A->B', ruleType: 'directly_follows', activityA: 'A', activityB: 'B', isEnabled: true },
    { id: 'r2', name: 'Mandatory A', ruleType: 'mandatory', activityA: 'A', isEnabled: true, minOccurrences: 1 },
  ];
  const s3Res = evaluateConformance(s3Events, s3Rules);
  const r3 = rustDump.S3_single_event;
  assertEqual(s3Res.overallFitness, r3.overallFitness, 'S3 overallFitness');
  assertEqual(s3Res.totalViolations, r3.totalViolations, 'S3 totalViolations');
  assertEqual(s3Res.compliantCases, r3.compliantCases, 'S3 compliantCases');
  assertEqual(s3Res.nonCompliantCases, r3.nonCompliantCases, 'S3 nonCompliantCases');

  // Scenario 4: Extreme Multi-Violation Clamping
  const s4Events = [];
  for (let i = 0; i < 10; i++) {
    s4Events.push(makeEvent('C1', 'Bad', `2026-09-01T08:${String(i).padStart(2, '0')}:00Z`));
  }
  const s4Rules: ConformanceRule[] = [
    { id: 'r_forbid', name: 'Forbidden Bad', ruleType: 'forbidden', activityA: 'Bad', isEnabled: true },
  ];
  const s4Res = evaluateConformance(s4Events, s4Rules);
  const r4 = rustDump.S4_extreme_clamp;
  assertEqual(s4Res.overallFitness, 0.0, 'S4 TS overallFitness clamped to 0.0');
  assertEqual(r4.overallFitness, 0.0, 'S4 Rust overallFitness clamped to 0.0');
  assertEqual(s4Res.totalViolations, r4.totalViolations, 'S4 totalViolations parity');
  assertEqual(s4Res.caseAuditRecords[0].fitness, r4.caseAuditRecords[0].fitness, 'S4 case fitness parity');

  // Scenario 5: Multi-case Mixed Compliance
  const s5Events = [
    makeEvent('C1', 'Start', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Assess', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Approve', '2026-09-01T08:30:00Z'),
    makeEvent('C1', 'End', '2026-09-01T09:00:00Z'),
    makeEvent('C2', 'Start', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'Approve', '2026-09-01T12:00:00Z'),
    makeEvent('C2', 'End', '2026-09-01T12:30:00Z'),
    makeEvent('C3', 'Start', '2026-09-01T08:00:00Z'),
    makeEvent('C3', 'Bypass', '2026-09-01T08:05:00Z'),
    makeEvent('C3', 'End', '2026-09-01T08:30:00Z'),
  ];
  const s5Rules: ConformanceRule[] = [
    { id: 'r1', name: 'Mandatory Assess', ruleType: 'mandatory', activityA: 'Assess', minOccurrences: 1, isEnabled: true },
    { id: 'r2', name: 'Forbidden Bypass', ruleType: 'forbidden', activityA: 'Bypass', isEnabled: true },
    { id: 'r3', name: 'Start to Approve <= 1h', ruleType: 'sla_max_duration', activityA: 'Start', activityB: 'Approve', maxDurationSeconds: 3600, isEnabled: true },
  ];
  const s5Res = evaluateConformance(s5Events, s5Rules);
  const r5 = rustDump.S5_multi_case_mixed;
  assertRoughlyEqual(s5Res.overallFitness, r5.overallFitness, 1e-6, 'S5 overallFitness');
  assertEqual(s5Res.overallFitnessScore, r5.overallFitnessScore, 'S5 overallFitnessScore');
  assertEqual(s5Res.totalCases, r5.totalCases, 'S5 totalCases');
  assertEqual(s5Res.compliantCases, r5.compliantCases, 'S5 compliantCases');
  assertEqual(s5Res.nonCompliantCases, r5.nonCompliantCases, 'S5 nonCompliantCases');
  assertEqual(s5Res.totalViolations, r5.totalViolations, 'S5 totalViolations');

  // Case audit records parity
  for (let c = 0; c < s5Res.caseAuditRecords.length; c++) {
    const tsCase = s5Res.caseAuditRecords[c];
    const rustCase = r5.caseAuditRecords[c];
    assertEqual(tsCase.caseId, rustCase.caseId, `Case ${c} ID`);
    assertEqual(tsCase.isCompliant, rustCase.isCompliant, `Case ${c} isCompliant`);
    assertRoughlyEqual(tsCase.fitness, rustCase.fitness, 1e-6, `Case ${c} fitness`);
    assertEqual(tsCase.totalViolations, rustCase.totalViolations, `Case ${c} totalViolations`);
  }
});

// ---------------------------------------------------------------------------
// 2. Adversarial Edge Cases: Zero-State & Single-Event Boundary
// ---------------------------------------------------------------------------
test(SUITE, 'C1.2 - Zero rules configured yields exactly 1.0 fitness and 0 violations', () => {
  const events = [
    makeEvent('C1', 'Step1', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Step2', '2026-09-01T08:10:00Z'),
  ];
  const res = evaluateConformance(events, []);
  assertEqual(res.overallFitness, 1.0);
  assertEqual(res.overallFitnessScore, 100.0);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.compliantCases, 1);
  assertEqual(res.nonCompliantCases, 0);
  assertEqual(res.activeRulesCount, 0);
});

test(SUITE, 'C1.3 - Empty event log yields exactly 1.0 fitness without divide-by-zero', () => {
  const rules: ConformanceRule[] = [
    { id: 'r1', name: 'Mandatory', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
    { id: 'r2', name: 'Forbidden', ruleType: 'forbidden', activityA: 'B', isEnabled: true },
  ];
  const res = evaluateConformance([], rules);
  assertEqual(res.overallFitness, 1.0);
  assertEqual(res.overallFitnessScore, 100.0);
  assertEqual(res.totalCases, 0);
  assertEqual(res.compliantCases, 0);
  assertEqual(res.totalViolations, 0);
  assertEqual(res.activeRulesCount, 2);
});

test(SUITE, 'C1.4 - Single-event traces (N = 1) across all 5 declarative rule types', () => {
  const events = [makeEvent('C1', 'Alpha', '2026-09-01T08:00:00Z')];

  // Directly follows: terminal Alpha without Beta -> 1 violation
  const rDf: ConformanceRule = { id: 'df', name: 'DF', ruleType: 'directly_follows', activityA: 'Alpha', activityB: 'Beta', isEnabled: true };
  const resDf = evaluateConformance(events, [rDf]);
  assertEqual(resDf.totalViolations, 1);
  assertEqual(resDf.overallFitness, 0.0);

  // Eventually follows: Alpha without subsequent Beta -> 1 violation
  const rEf: ConformanceRule = { id: 'ef', name: 'EF', ruleType: 'eventually_follows', activityA: 'Alpha', activityB: 'Beta', isEnabled: true };
  const resEf = evaluateConformance(events, [rEf]);
  assertEqual(resEf.totalViolations, 1);
  assertEqual(resEf.overallFitness, 0.0);

  // Mandatory Alpha -> 0 violations
  const rMand: ConformanceRule = { id: 'mand', name: 'M', ruleType: 'mandatory', activityA: 'Alpha', isEnabled: true };
  const resMand = evaluateConformance(events, [rMand]);
  assertEqual(resMand.totalViolations, 0);
  assertEqual(resMand.overallFitness, 1.0);

  // Forbidden Alpha -> 1 violation
  const rForb: ConformanceRule = { id: 'forb', name: 'F', ruleType: 'forbidden', activityA: 'Alpha', isEnabled: true };
  const resForb = evaluateConformance(events, [rForb]);
  assertEqual(resForb.totalViolations, 1);
  assertEqual(resForb.overallFitness, 0.0);

  // SLA Case lead time: lead time = 0s <= 100s -> 0 violations
  const rSla: ConformanceRule = { id: 'sla', name: 'SLA', ruleType: 'sla_max_duration', maxDurationSeconds: 100, isEnabled: true };
  const resSla = evaluateConformance(events, [rSla]);
  assertEqual(resSla.totalViolations, 0);
  assertEqual(resSla.overallFitness, 1.0);
});

// ---------------------------------------------------------------------------
// 3. Clamping & Arithmetic Guardrails
// ---------------------------------------------------------------------------
test(SUITE, 'C1.5 - Extreme multi-violation trace clamps strictly to 0.0 (never negative)', () => {
  const events = [];
  for (let i = 0; i < 100; i++) {
    events.push(makeEvent('C1', 'LoopDefect', `2026-09-01T08:${String(i % 60).padStart(2, '0')}:00Z`));
  }
  const rule: ConformanceRule = {
    id: 'r_def',
    name: 'Forbidden Defect',
    ruleType: 'forbidden',
    activityA: 'LoopDefect',
    isEnabled: true,
  };
  const res = evaluateConformance(events, [rule]);
  assertEqual(res.totalViolations, 100);
  assertEqual(res.overallFitness, 0.0);
  assertEqual(res.overallFitnessScore, 0.0);
  assertEqual(res.caseAuditRecords[0].fitness, 0.0);
  assert(res.overallFitness >= 0.0, 'Fitness cannot be negative');
});

// ---------------------------------------------------------------------------
// 4. SLA Boundary Edge Cases
// ---------------------------------------------------------------------------
test(SUITE, 'C1.6 - SLA duration exact boundary and simultaneous event handling', () => {
  // Exact boundary: delta == maxDurationSeconds -> compliant
  const exactEvents = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'B', '2026-09-01T09:00:00Z'), // exactly 3600s
  ];
  const rSla: ConformanceRule = {
    id: 'sla_exact',
    name: 'A to B <= 1h',
    ruleType: 'sla_max_duration',
    activityA: 'A',
    activityB: 'B',
    maxDurationSeconds: 3600,
    isEnabled: true,
  };
  const resExact = evaluateConformance(exactEvents, [rSla]);
  assertEqual(resExact.totalViolations, 0);
  assertEqual(resExact.overallFitness, 1.0);

  // Simultaneous events (delta = 0s)
  const simEvents = [
    makeEvent('C1', 'A', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'B', '2026-09-01T08:00:00Z'),
  ];
  const resSim = evaluateConformance(simEvents, [rSla]);
  assertEqual(resSim.totalViolations, 0);
  assertEqual(resSim.overallFitness, 1.0);
});

// ---------------------------------------------------------------------------
// 5. Contradiction Validator Non-blocking Integrity
// ---------------------------------------------------------------------------
test(SUITE, 'C1.7 - Contradiction Validator captures all 6 conflict categories non-blockingly', () => {
  const rules: ConformanceRule[] = [
    { id: 'r1', name: 'Mandatory Review', ruleType: 'mandatory', activityA: 'Review', isEnabled: true },
    { id: 'r2', name: 'Forbidden Review', ruleType: 'forbidden', activityA: 'Review', isEnabled: true },
    { id: 'r3', name: 'Submit to Cancel', ruleType: 'directly_follows', activityA: 'Submit', activityB: 'Cancel', isEnabled: true },
    { id: 'r4', name: 'Forbidden Cancel', ruleType: 'forbidden', activityA: 'Cancel', isEnabled: true },
    { id: 'r5', name: 'Approve to Notify', ruleType: 'directly_follows', activityA: 'Approve', activityB: 'Notify', isEnabled: true },
    { id: 'r6', name: 'Approve to Archive', ruleType: 'directly_follows', activityA: 'Approve', activityB: 'Archive', isEnabled: true },
    { id: 'r7', name: 'Ping to Pong', ruleType: 'directly_follows', activityA: 'Ping', activityB: 'Pong', isEnabled: true },
    { id: 'r8', name: 'Pong to Ping', ruleType: 'directly_follows', activityA: 'Pong', activityB: 'Ping', isEnabled: true },
    { id: 'r9', name: 'Negative SLA', ruleType: 'sla_max_duration', activityA: 'A', activityB: 'B', maxDurationSeconds: -10, isEnabled: true },
    { id: 'r10', name: 'Duplicate Mandatory', ruleType: 'mandatory', activityA: 'Review', isEnabled: true },
  ];

  const warnings = validateRules(rules);
  assert(warnings.length >= 6, 'Must detect all 6 contradiction classes');
  assert(warnings.some(w => w.type === 'mandatory_vs_forbidden'));
  assert(warnings.some(w => w.type === 'sequence_vs_forbidden'));
  assert(warnings.some(w => w.type === 'conflicting_successors'));
  assert(warnings.some(w => w.type === 'mutual_cycle'));
  assert(warnings.some(w => w.type === 'invalid_sla'));
  assert(warnings.some(w => w.type === 'duplicate_rule'));

  // Execution must not crash or halt
  const events = [makeEvent('C1', 'Review', '2026-09-01T08:00:00Z')];
  const audit = evaluateConformance(events, rules);
  assertEqual(audit.totalCases, 1);
  assert(audit.warnings.length > 0);
});

// Self-executing runner when executed standalone
if (process.argv[1] && process.argv[1].includes('adversarial_conformance_m1_challenger')) {
  async function run() {
    const tests = TestRegistry.getTests().filter(t => t.suite === SUITE);
    console.log(`\nRunning ${tests.length} Challenger tests for: ${SUITE}`);
    let passed = 0;
    for (const t of tests) {
      const t0 = Date.now();
      try {
        await t.fn();
        console.log(`  ✓ ${t.name} (${Date.now() - t0}ms)`);
        passed++;
      } catch (err: any) {
        console.error(`  ✗ ${t.name} failed:`, err.message);
        process.exit(1);
      }
    }
    console.log(`\nALL ${passed} ADVERSARIAL CHALLENGER TESTS PASSED!\n`);
  }

  run().catch(err => {
    console.error('Test execution failed:', err);
    process.exit(1);
  });
}

