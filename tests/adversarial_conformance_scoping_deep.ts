/**
 * Deep Adversarial & Fuzz Stress Test for Scoped Assertions across all 5 Rule Types.
 *
 * Authored by: challenger_m3_1 (teamwork_challenger)
 */

import {
  evaluateConformance,
} from '../src/services/conformanceEngine';
import type {
  ConformanceRule,
} from '../src/types/conformance';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function runDeepStress() {
  console.log('\n======================================================');
  console.log('   DEEP ADVERSARIAL SCOPED CONFORMANCE STRESS SUITE');
  console.log('======================================================\n');

  // -------------------------------------------------------------------
  // TEST 1: All 5 Rule Types with Scoped Assertions
  // -------------------------------------------------------------------
  console.log('--- [Stress 1: All 5 Rule Types with Scoped Assertions] ---');

  // Create test cases with distinct attributes:
  // Case 1: priority='urgent', risk='high', amount=300000 -> Trace: [Submit, Review, Approve, Disburse] in 500s
  // Case 2: priority='normal', risk='low',  amount=50000  -> Trace: [Submit, Skip_Approval, Disburse] in 10000s
  // Case 3: priority='urgent', risk='low',  amount=100000 -> Trace: [Submit, Review, Disburse] in 200s (Missing Approve)
  // Case 4: priority='urgent', risk='high', amount=500000 -> Trace: [Submit, Skip_Approval, Approve, Disburse] in 100s (Forbidden Skip_Approval)
  // Case 5: priority='normal', risk='high', amount=250000 -> Trace: [Submit, Review, Approve] (Missing Disburse, SLA exceeded)
  const events = [
    // Case 1
    { case_id: 'C1', activity: 'Submit', timestamp: '2026-01-01T10:00:00Z', priority: 'urgent', risk: 'high', amount: 300000 },
    { case_id: 'C1', activity: 'Review', timestamp: '2026-01-01T10:02:00Z', priority: 'urgent', risk: 'high', amount: 300000 },
    { case_id: 'C1', activity: 'Approve', timestamp: '2026-01-01T10:05:00Z', priority: 'urgent', risk: 'high', amount: 300000 },
    { case_id: 'C1', activity: 'Disburse', timestamp: '2026-01-01T10:08:20Z', priority: 'urgent', risk: 'high', amount: 300000 }, // 500s total

    // Case 2 (low risk, normal priority)
    { case_id: 'C2', activity: 'Submit', timestamp: '2026-01-01T11:00:00Z', priority: 'normal', risk: 'low', amount: 50000 },
    { case_id: 'C2', activity: 'Skip_Approval', timestamp: '2026-01-01T11:10:00Z', priority: 'normal', risk: 'low', amount: 50000 },
    { case_id: 'C2', activity: 'Disburse', timestamp: '2026-01-01T13:46:40Z', priority: 'normal', risk: 'low', amount: 50000 }, // 10000s total

    // Case 3 (urgent, low risk, 100k)
    { case_id: 'C3', activity: 'Submit', timestamp: '2026-01-01T12:00:00Z', priority: 'urgent', risk: 'low', amount: 100000 },
    { case_id: 'C3', activity: 'Review', timestamp: '2026-01-01T12:01:00Z', priority: 'urgent', risk: 'low', amount: 100000 },
    { case_id: 'C3', activity: 'Disburse', timestamp: '2026-01-01T12:03:20Z', priority: 'urgent', risk: 'low', amount: 100000 }, // 200s total

    // Case 4 (urgent, high risk, 500k)
    { case_id: 'C4', activity: 'Submit', timestamp: '2026-01-01T14:00:00Z', priority: 'urgent', risk: 'high', amount: 500000 },
    { case_id: 'C4', activity: 'Skip_Approval', timestamp: '2026-01-01T14:00:30Z', priority: 'urgent', risk: 'high', amount: 500000 },
    { case_id: 'C4', activity: 'Approve', timestamp: '2026-01-01T14:01:00Z', priority: 'urgent', risk: 'high', amount: 500000 },
    { case_id: 'C4', activity: 'Disburse', timestamp: '2026-01-01T14:01:40Z', priority: 'urgent', risk: 'high', amount: 500000 }, // 100s total

    // Case 5 (normal, high risk, 250k)
    { case_id: 'C5', activity: 'Submit', timestamp: '2026-01-01T15:00:00Z', priority: 'normal', risk: 'high', amount: 250000 },
    { case_id: 'C5', activity: 'Review', timestamp: '2026-01-01T15:10:00Z', priority: 'normal', risk: 'high', amount: 250000 },
    { case_id: 'C5', activity: 'Approve', timestamp: '2026-01-01T15:20:00Z', priority: 'normal', risk: 'high', amount: 250000 },
  ];

  // Rule A (Directly Follows): Submit directly followed by Review (Only for urgent priority)
  const ruleDirectlyFollows: ConformanceRule = {
    id: 'r_df',
    name: 'Urgent: Submit -> Review',
    ruleType: 'directly_follows',
    activityA: 'Submit',
    activityB: 'Review',
    scopeCondition: { attribute: 'priority', operator: 'equals', value: 'urgent' },
  };

  // Rule B (Eventually Follows): Review must precede Approve (Only for amount >= 250000)
  const ruleEventuallyFollows: ConformanceRule = {
    id: 'r_ef',
    name: 'High Amount: Review precedes Approve',
    ruleType: 'eventually_follows',
    activityA: 'Review',
    activityB: 'Approve',
    scopeCondition: { attribute: 'amount', operator: 'greater_than_or_equal', value: 250000 },
  };

  // Rule C (Mandatory): Approve is mandatory (Only for amount > 150000)
  const ruleMandatory: ConformanceRule = {
    id: 'r_mand',
    name: 'Large Amount: Mandatory Approve',
    ruleType: 'mandatory',
    activityA: 'Approve',
    scopeCondition: { attribute: 'amount', operator: 'greater_than', value: 150000 },
  };

  // Rule D (Forbidden): Skip_Approval is strictly forbidden (Only for risk == 'high')
  const ruleForbidden: ConformanceRule = {
    id: 'r_forb',
    name: 'High Risk: No Skip_Approval',
    ruleType: 'forbidden',
    activityA: 'Skip_Approval',
    scopeCondition: { attribute: 'risk', operator: 'equals', value: 'high' },
  };

  // Rule E (SLA Max Duration): Max duration 600s (Only for priority == 'urgent')
  const ruleSla: ConformanceRule = {
    id: 'r_sla',
    name: 'Urgent SLA <= 600s',
    ruleType: 'sla_max_duration',
    maxDurationSeconds: 600,
    scopeCondition: { attribute: 'priority', operator: 'equals', value: 'urgent' },
  };

  const auditResult = evaluateConformance(events, [
    ruleDirectlyFollows,
    ruleEventuallyFollows,
    ruleMandatory,
    ruleForbidden,
    ruleSla,
  ]);

  // Check Rule A (Directly Follows): Urgent cases are C1, C3, C4 (3 cases)
  // C1: Submit -> Review (Compliant)
  // C3: Submit -> Review (Compliant)
  // C4: Submit -> Skip_Approval (Violation!)
  const resDF = auditResult.ruleEvaluations.find((r) => r.ruleId === 'r_df')!;
  assert(resDF.inScopeCases === 3, 'Rule DF: inScopeCases == 3 (C1, C3, C4)');
  assert(resDF.outOfScopeCases === 2, 'Rule DF: outOfScopeCases == 2 (C2, C5)');
  assert(resDF.compliantCases === 2, 'Rule DF: compliantCases == 2');
  assert(resDF.nonCompliantCases === 1, 'Rule DF: nonCompliantCases == 1 (C4)');
  assert(resDF.compliancePercentage === 66.7, 'Rule DF: compliancePercentage == 66.7%');
  console.log('  ✓ [PASS] Scoped Directly Follows: correctly evaluated across urgent traces');

  // Check Rule B (Eventually Follows): Cases with amount >= 250000 are C1 (300k), C4 (500k), C5 (250k) (3 cases)
  // C1: Review then Approve (Compliant)
  // C4: Skip_Approval then Approve, NO Review before Approve (Violation!)
  // C5: Review then Approve (Compliant)
  const resEF = auditResult.ruleEvaluations.find((r) => r.ruleId === 'r_ef')!;
  assert(resEF.inScopeCases === 3, 'Rule EF: inScopeCases == 3 (C1, C4, C5)');
  assert(resEF.outOfScopeCases === 2, 'Rule EF: outOfScopeCases == 2 (C2, C3)');
  assert(resEF.compliantCases === 2, 'Rule EF: compliantCases == 2');
  assert(resEF.nonCompliantCases === 1, 'Rule EF: nonCompliantCases == 1 (C4)');
  console.log('  ✓ [PASS] Scoped Eventually Follows: correctly evaluated across amount >= 250k traces');

  // Check Rule C (Mandatory): Cases with amount > 150000 are C1 (300k), C4 (500k), C5 (250k) (3 cases)
  // All three have Approve! C3 (100k) did not have Approve, but C3 is out-of-scope!
  const resMand = auditResult.ruleEvaluations.find((r) => r.ruleId === 'r_mand')!;
  assert(resMand.inScopeCases === 3, 'Rule Mandatory: inScopeCases == 3');
  assert(resMand.compliantCases === 3, 'Rule Mandatory: all 3 in-scope cases are compliant');
  assert(resMand.compliancePercentage === 100.0, 'Rule Mandatory: 100.0% compliance');
  console.log('  ✓ [PASS] Scoped Mandatory: C3 missing Approve does NOT trigger violation due to scope');

  // Check Rule D (Forbidden): Cases with risk == 'high' are C1, C4, C5 (3 cases)
  // C1: No Skip_Approval (Compliant)
  // C4: Skip_Approval at step 2 (Violation!)
  // C5: No Skip_Approval (Compliant)
  // C2 executed Skip_Approval, but C2 has risk == 'low' (out-of-scope)!
  const resForb = auditResult.ruleEvaluations.find((r) => r.ruleId === 'r_forb')!;
  assert(resForb.inScopeCases === 3, 'Rule Forbidden: inScopeCases == 3 (C1, C4, C5)');
  assert(resForb.compliantCases === 2, 'Rule Forbidden: compliantCases == 2');
  assert(resForb.nonCompliantCases === 1, 'Rule Forbidden: nonCompliantCases == 1 (C4)');
  console.log('  ✓ [PASS] Scoped Forbidden: C2 executing forbidden activity ignored due to low risk');

  // Check Rule E (SLA): Urgent cases are C1 (500s), C3 (200s), C4 (100s)
  // All three have total duration <= 600s! (Compliant)
  // C2 took 10000s, but C2 is normal priority (out-of-scope)!
  const resSla = auditResult.ruleEvaluations.find((r) => r.ruleId === 'r_sla')!;
  assert(resSla.inScopeCases === 3, 'Rule SLA: inScopeCases == 3 (C1, C3, C4)');
  assert(resSla.compliantCases === 3, 'Rule SLA: all 3 urgent cases <= 600s (Compliant)');
  assert(resSla.compliancePercentage === 100.0, 'Rule SLA: 100.0% compliance');
  console.log('  ✓ [PASS] Scoped SLA: C2 extreme duration ignored because out of scope');

  // -------------------------------------------------------------------
  // TEST 2: Fuzz Test with 1,000 Random Cases & Multiple Attribute Types
  // -------------------------------------------------------------------
  console.log('\n--- [Stress 2: 1,000 Fuzz Cases & Exhaustive Invariant Audit] ---');

  const fuzzEvents: any[] = [];
  const channels = ['Web', 'Mobile', 'Branch', 'API', ''];
  const tiers = ['Bronze', 'Silver', 'Gold', 'Platinum'];

  for (let i = 1; i <= 1000; i++) {
    const caseId = `FUZZ_${i}`;
    const channel = channels[i % channels.length];
    const tier = tiers[i % tiers.length];
    const amount = (i * 37) % 500000; // Deterministic pseudo-random distribution
    const score = i % 2 === 0 ? (i * 13) % 100 : undefined; // Some missing scores

    // Events in trace
    fuzzEvents.push({
      case_id: caseId,
      activity: 'Start',
      timestamp: new Date(1700000000000 + i * 1000).toISOString(),
      channel,
      tier,
      amount,
      score,
    });

    if (i % 3 !== 0) {
      fuzzEvents.push({
        case_id: caseId,
        activity: 'Process',
        timestamp: new Date(1700000000000 + i * 1000 + 5000).toISOString(),
        channel,
        tier,
        amount,
        score,
      });
    }

    fuzzEvents.push({
      case_id: caseId,
      activity: 'End',
      timestamp: new Date(1700000000000 + i * 1000 + 10000).toISOString(),
      channel,
      tier,
      amount,
      score,
    });
  }

  const fuzzRules: ConformanceRule[] = [
    {
      id: 'fz_1',
      name: 'Platinum Tier: Mandatory Process',
      ruleType: 'mandatory',
      activityA: 'Process',
      scopeCondition: { attribute: 'tier', operator: 'equals', value: 'Platinum' },
    },
    {
      id: 'fz_2',
      name: 'High Amount (> 250k): Start -> Process',
      ruleType: 'directly_follows',
      activityA: 'Start',
      activityB: 'Process',
      scopeCondition: { attribute: 'amount', operator: 'greater_than', value: 250000 },
    },
    {
      id: 'fz_3',
      name: 'Branch Channel: Contains text check',
      ruleType: 'mandatory',
      activityA: 'Start',
      scopeCondition: { attribute: 'channel', operator: 'contains', value: 'branch' },
    },
    {
      id: 'fz_4',
      name: 'Missing/Present Score (<= 50)',
      ruleType: 'mandatory',
      activityA: 'Start',
      scopeCondition: { attribute: 'score', operator: 'less_than_or_equal', value: 50 },
    },
  ];

  const fuzzAudit = evaluateConformance(fuzzEvents, fuzzRules);
  assert(fuzzAudit.totalCases === 1000, 'All 1000 cases evaluated');

  let totalAssertions = 0;
  for (const r of fuzzAudit.ruleEvaluations) {
    // Mathematical Invariants Verification:
    assert(
      (r.inScopeCases ?? 0) + (r.outOfScopeCases ?? 0) === 1000,
      `Rule ${r.ruleId}: inScopeCases + outOfScopeCases must equal totalCases (1000)`
    );
    assert(
      r.compliantCases + r.nonCompliantCases === (r.inScopeCases ?? 0),
      `Rule ${r.ruleId}: compliantCases + nonCompliantCases must equal inScopeCases`
    );

    if ((r.inScopeCases ?? 0) > 0) {
      const expectedRate = r.compliantCases / (r.inScopeCases ?? 1);
      assert(
        Math.abs(r.complianceRate - expectedRate) < 0.0001,
        `Rule ${r.ruleId}: complianceRate must match compliantCases / inScopeCases`
      );
    } else {
      assert(r.complianceRate === 1.0, `Rule ${r.ruleId}: 0 inScopeCases must default to rate 1.0`);
    }

    totalAssertions += r.inScopeCases ?? 0;
  }

  // Verify Global Fitness formula: overallFitness = 1.0 - min(totalAssertions, totalViolations) / totalAssertions
  const calculatedFitness =
    totalAssertions === 0
      ? 1.0
      : Math.max(0.0, 1.0 - Math.min(totalAssertions, fuzzAudit.totalViolations) / totalAssertions);

  assert(
    Math.abs(fuzzAudit.overallFitness - calculatedFitness) < 0.0001,
    'Global overallFitness strictly conforms to totalAssertions formula without vacuous truth distortion'
  );

  console.log(`  ✓ [PASS] 1,000 cases fuzzing: Total Assertions = ${totalAssertions}, Total Violations = ${fuzzAudit.totalViolations}`);
  console.log(`  ✓ [PASS] All mathematical invariants verified across all 4 rules and 1,000 cases`);

  console.log('\n======================================================');
  console.log('   DEEP ADVERSARIAL STRESS SUITE: 100% CLEAN SUCCESS');
  console.log('======================================================\n');
}

runDeepStress().catch((err) => {
  console.error('Fatal failure in deep stress suite:', err);
  process.exit(1);
});
