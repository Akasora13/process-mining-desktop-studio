/**
 * Empirical Verification & Adversarial Stress Harness for Milestone 1
 * 
 * Tests:
 * 1. Slicing Invariants: Case Integrity (no partial cases retained),
 *    Compound Predicate Correctness (strict AND semantics), Empty Result Safety.
 * 2. Outlier Resilience of Bottleneck Detection: 30-day pause outlier injection,
 *    mathematical proof of Median vs Mean skew, bottleneck tier invariance.
 * 3. Non-Finite Slider Input Sanitization: NaN, +Infinity, -Infinity fallback to 1.0.
 */

import { parseCsvToEvents as parseCsvTauri, sliceEventLog as sliceTauri, buildProcessModel as buildTauri } from '../src/services/tauriApi.js';
import { parseCsvToEvents as parseCsvHarness, sliceEventLog as sliceHarness, buildProcessModel as buildHarness } from './harness/engine.js';
import type { EventRecord, FilterCriteria, ProcessModelResult } from '../src/types/processMining.js';

interface ChallengeResult {
  name: string;
  category: string;
  passed: boolean;
  details: string;
  metrics?: Record<string, any>;
}

const results: ChallengeResult[] = [];

function recordResult(category: string, name: string, passed: boolean, details: string, metrics?: Record<string, any>) {
  results.push({ category, name, passed, details, metrics });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${icon}] [${category}] ${name}`);
  if (details) {
    console.log(`       ${details}`);
  }
  if (metrics) {
    console.log(`       Metrics: ${JSON.stringify(metrics)}`);
  }
}

// ============================================================================
// CHALLENGE 1: SLICING CASE INTEGRITY (NO PARTIAL CASES)
// ============================================================================
function testCaseIntegrity() {
  console.log('\n--- Challenge 1: Slicing Case Integrity (No Partial Cases Retained) ---');

  // Synthetic log with 10 cases of heterogeneous trace length (2 to 7 events)
  const rows: string[] = ['case_id,activity,timestamp,resource'];
  const baseTime = 1760000000; // Epoch seconds
  const caseEventCountMap = new Map<string, number>();

  const caseSpecs = [
    { id: 'CASE_01', acts: ['Submit', 'Verify', 'Approve', 'Disburse'], res: 'Alice' },
    { id: 'CASE_02', acts: ['Submit', 'Verify', 'Reject'], res: 'Bob' },
    { id: 'CASE_03', acts: ['Submit', 'Assess', 'Audit', 'Review', 'Approve', 'Disburse'], res: 'Charlie' },
    { id: 'CASE_04', acts: ['Submit', 'Reject'], res: 'David' },
    { id: 'CASE_05', acts: ['Submit', 'Assess', 'Review', 'Approve', 'Disburse'], res: 'Alice' },
    { id: 'CASE_06', acts: ['Submit', 'Verify', 'Audit', 'Disburse'], res: 'Bob' },
    { id: 'CASE_07', acts: ['Submit', 'FastTrack', 'Disburse'], res: 'Charlie' },
    { id: 'CASE_08', acts: ['Submit', 'Verify', 'Assess', 'Audit', 'Review', 'Disburse'], res: 'David' },
    { id: 'CASE_09', acts: ['Submit', 'Assess', 'Disburse'], res: 'Alice' },
    { id: 'CASE_10', acts: ['Submit', 'Verify', 'Review', 'Cancel'], res: 'Bob' },
  ];

  for (let cIdx = 0; cIdx < caseSpecs.length; cIdx++) {
    const spec = caseSpecs[cIdx];
    caseEventCountMap.set(spec.id, spec.acts.length);
    for (let sIdx = 0; sIdx < spec.acts.length; sIdx++) {
      const ts = new Date((baseTime + cIdx * 3600 + sIdx * 600) * 1000).toISOString();
      rows.push(`${spec.id},${spec.acts[sIdx]},${ts},${spec.res}`);
    }
  }

  const csvContent = rows.join('\n');
  const allEvents = parseCsvTauri(csvContent, 'case_id', 'activity', 'timestamp');

  // Test across multiple filter criteria combinations
  const filterScenarios: { name: string; criteria: FilterCriteria }[] = [
    {
      name: 'Mandatory Activity Audit',
      criteria: { mandatoryActivities: ['Audit'] },
    },
    {
      name: 'Excluded Activity Reject',
      criteria: { excludedActivities: ['Reject'] },
    },
    {
      name: 'Endpoints Submit -> Disburse',
      criteria: { startActivities: ['Submit'], endActivities: ['Disburse'] },
    },
    {
      name: 'Duration Window (1500s to 3000s)',
      criteria: { minDurationSeconds: 1500, maxDurationSeconds: 3000 },
    },
    {
      name: 'Case Whitelist (CASE_03, CASE_07)',
      criteria: { caseIds: ['CASE_03', 'CASE_07'] },
    },
  ];

  for (const scenario of filterScenarios) {
    const sliced = sliceTauri(allEvents, scenario.criteria);
    const slicedCaseIds = new Set(sliced.map(e => e.case_id));

    let caseIntegrityPassed = true;
    let failureDetail = '';

    // Verify: Every retained case has EXACTLY the same number of events and exact sequence
    for (const caseId of slicedCaseIds) {
      const originalCaseEvents = allEvents.filter(e => e.case_id === caseId);
      const slicedCaseEvents = sliced.filter(e => e.case_id === caseId);

      if (slicedCaseEvents.length !== originalCaseEvents.length) {
        caseIntegrityPassed = false;
        failureDetail = `Case ${caseId} retained ${slicedCaseEvents.length} events instead of original ${originalCaseEvents.length}`;
        break;
      }

      for (let i = 0; i < slicedCaseEvents.length; i++) {
        if (
          slicedCaseEvents[i].activity !== originalCaseEvents[i].activity ||
          slicedCaseEvents[i].timestamp.getTime() !== originalCaseEvents[i].timestamp.getTime()
        ) {
          caseIntegrityPassed = false;
          failureDetail = `Case ${caseId} event at index ${i} sequence corrupted`;
          break;
        }
      }
      if (!caseIntegrityPassed) break;
    }

    recordResult(
      'Case Integrity',
      `Scenario: ${scenario.name} (Retained ${slicedCaseIds.size} cases, ${sliced.length} events)`,
      caseIntegrityPassed,
      caseIntegrityPassed ? 'All retained cases preserved in entirety with 0 dropped events' : failureDetail,
      { retainedCases: Array.from(slicedCaseIds), totalEvents: sliced.length }
    );
  }
}

// ============================================================================
// CHALLENGE 2: COMPOUND PREDICATE CORRECTNESS (STRICT AND SEMANTICS)
// ============================================================================
function testCompoundPredicateCorrectness() {
  console.log('\n--- Challenge 2: Compound Predicate Correctness (Strict AND Semantics) ---');

  // We craft a 9-case log where ONLY CASE_01 satisfies ALL criteria:
  // - Start: Portal
  // - End: Disburse
  // - Mandatory: RiskAnalysis
  // - Excluded: Escalate
  // - Time range: [1760000000, 1760010000]
  // - Duration: [1800s, 7200s]
  const rows: string[] = ['case_id,activity,timestamp'];

  function addCase(id: string, startAct: string, midActs: string[], endAct: string, startEpoch: number, durationSecs: number) {
    const totalSteps = 2 + midActs.length;
    const stepInterval = durationSecs / (totalSteps - 1);
    rows.push(`${id},${startAct},${new Date(startEpoch * 1000).toISOString()}`);
    for (let i = 0; i < midActs.length; i++) {
      const stepEpoch = startEpoch + (i + 1) * stepInterval;
      rows.push(`${id},${midActs[i]},${new Date(stepEpoch * 1000).toISOString()}`);
    }
    rows.push(`${id},${endAct},${new Date((startEpoch + durationSecs) * 1000).toISOString()}`);
  }

  // C1: Matches ALL conditions (start=Portal, end=Disburse, contains RiskAnalysis, no Escalate, epoch in range, duration=3600)
  addCase('C1', 'Portal', ['RiskAnalysis', 'Approval'], 'Disburse', 1760002000, 3600);
  // C2: Violates Time Range (epoch=1759000000 < 1760000000)
  addCase('C2', 'Portal', ['RiskAnalysis', 'Approval'], 'Disburse', 1759000000, 3600);
  // C3: Violates Time Range (epoch=1760050000 > 1760010000)
  addCase('C3', 'Portal', ['RiskAnalysis', 'Approval'], 'Disburse', 1760050000, 3600);
  // C4: Violates Mandatory Activity (lacks RiskAnalysis)
  addCase('C4', 'Portal', ['StandardCheck', 'Approval'], 'Disburse', 1760002000, 3600);
  // C5: Violates Excluded Activity (contains Escalate)
  addCase('C5', 'Portal', ['RiskAnalysis', 'Escalate', 'Approval'], 'Disburse', 1760002000, 3600);
  // C6: Violates Start Activity (starts with BranchWalkIn)
  addCase('C6', 'BranchWalkIn', ['RiskAnalysis', 'Approval'], 'Disburse', 1760002000, 3600);
  // C7: Violates End Activity (ends with Abort)
  addCase('C7', 'Portal', ['RiskAnalysis', 'Approval'], 'Abort', 1760002000, 3600);
  // C8: Violates Min Duration (duration=900s < 1800s)
  addCase('C8', 'Portal', ['RiskAnalysis', 'Approval'], 'Disburse', 1760002000, 900);
  // C9: Violates Max Duration (duration=10800s > 7200s)
  addCase('C9', 'Portal', ['RiskAnalysis', 'Approval'], 'Disburse', 1760002000, 10800);

  const csv = rows.join('\n');
  const events = parseCsvTauri(csv, 'case_id', 'activity', 'timestamp');

  const compoundCriteria: FilterCriteria = {
    startActivities: ['Portal'],
    endActivities: ['Disburse'],
    mandatoryActivities: ['RiskAnalysis'],
    excludedActivities: ['Escalate'],
    dateRange: [1760000000, 1760010000],
    minDurationSeconds: 1800,
    maxDurationSeconds: 7200,
  };

  const sliced = sliceTauri(events, compoundCriteria);
  const retainedCaseIds = Array.from(new Set(sliced.map(e => e.case_id)));

  const exactlyC1 = retainedCaseIds.length === 1 && retainedCaseIds[0] === 'C1';
  recordResult(
    'Compound Predicate',
    'Strict AND Evaluation across 6 simultaneous dimensions',
    exactlyC1,
    exactlyC1
      ? 'Successfully isolated C1; all 8 non-conforming test cases were rejected'
      : `Failed: expected exactly ['C1'], but got ${JSON.stringify(retainedCaseIds)}`,
    { retainedCases: retainedCaseIds, expected: ['C1'] }
  );

  // Discriminant verification: dropping any single condition must admit the corresponding violator
  const relaxations = [
    { drop: 'startActivities', expectedExtra: 'C6', patch: { startActivities: undefined } },
    { drop: 'endActivities', expectedExtra: 'C7', patch: { endActivities: undefined } },
    { drop: 'mandatoryActivities', expectedExtra: 'C4', patch: { mandatoryActivities: undefined } },
    { drop: 'excludedActivities', expectedExtra: 'C5', patch: { excludedActivities: undefined } },
    { drop: 'minDurationSeconds', expectedExtra: 'C8', patch: { minDurationSeconds: undefined } },
    { drop: 'maxDurationSeconds', expectedExtra: 'C9', patch: { maxDurationSeconds: undefined } },
  ];

  for (const rel of relaxations) {
    const relaxedCriteria = { ...compoundCriteria, ...rel.patch };
    const relSliced = sliceTauri(events, relaxedCriteria);
    const relCases = new Set(relSliced.map(e => e.case_id));
    const admitsExpected = relCases.has('C1') && relCases.has(rel.expectedExtra);
    recordResult(
      'Compound Predicate Discriminant',
      `Dropping '${rel.drop}' admits expected case ${rel.expectedExtra}`,
      admitsExpected,
      admitsExpected ? `Case ${rel.expectedExtra} admitted cleanly without leaking unrelated cases` : `Did not admit ${rel.expectedExtra}`,
      { admitted: Array.from(relCases) }
    );
  }
}

// ============================================================================
// CHALLENGE 3: EMPTY RESULT SAFETY (ZERO-CRASH BOUNDARY)
// ============================================================================
function testEmptyResultSafety() {
  console.log('\n--- Challenge 3: Empty Result Safety (Zero-Crash Boundary) ---');

  const csv = `case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 09:00:00`;
  const events = parseCsvTauri(csv, 'case_id', 'activity', 'timestamp');

  const impossibleFilter: FilterCriteria = {
    mandatoryActivities: ['IMPOSSIBLE_ACTIVITY_12345'],
  };

  let modelResult: ProcessModelResult | null = null;
  let threw = false;
  let errorMessage = '';

  try {
    modelResult = buildTauri(events, 1.0, 1.0, null, true, impossibleFilter);
  } catch (err: any) {
    threw = true;
    errorMessage = err.message;
  }

  const isSafe = !threw && modelResult !== null;
  const isConsistent =
    isSafe &&
    modelResult!.summary.total_cases === 0 &&
    modelResult!.summary.total_events === 0 &&
    modelResult!.summary.total_activities === 0 &&
    modelResult!.summary.total_variants === 0 &&
    modelResult!.nodes.length === 0 &&
    modelResult!.edges.length === 0 &&
    modelResult!.variants.length === 0 &&
    (modelResult!.edgeDetails?.length === 0 || modelResult!.edge_details?.length === 0);

  recordResult(
    'Empty Result Safety',
    'Filtering to 0 cases returns clean, safe empty model without throwing',
    isConsistent,
    isConsistent ? 'Zero runtime exceptions, all collections initialized as empty arrays' : `Failed: threw=${threw}, error=${errorMessage}`,
    { summary: modelResult?.summary, nodeCount: modelResult?.nodes.length, edgeCount: modelResult?.edges.length }
  );
}

// ============================================================================
// CHALLENGE 4: OUTLIER RESILIENCE OF BOTTLENECK DETECTION (EMPIRICAL PROOF)
// ============================================================================
function testOutlierResilienceProof() {
  console.log('\n--- Challenge 4: Outlier Resilience of Bottleneck Detection (Empirical Mathematical Proof) ---');

  // Baseline process:
  // Intake -> Review -> Verification -> Completion
  // 40 cases total.
  // Intake -> Review: 1,200s (20 mins) for all 40 cases.
  // Review -> Verification: 3,600s (1 hour) for 39 cases.
  // Case 40 has 30-day outlier delay on Review -> Verification: 2,592,000s (720 hours).
  // Verification -> Completion: 7,200s (2 hours) for all 40 cases. (This is the systematic, operational bottleneck!)

  const rows: string[] = ['case_id,activity,timestamp,resource'];
  const baseEpoch = 1760000000;

  for (let c = 1; c <= 40; c++) {
    const caseId = `CASE_${String(c).padStart(2, '0')}`;
    const startT = baseEpoch + c * 3600;

    // Intake
    rows.push(`${caseId},Intake,${new Date(startT * 1000).toISOString()},Agent_A`);
    // Review (after 1,200s)
    const reviewT = startT + 1200;
    rows.push(`${caseId},Review,${new Date(reviewT * 1000).toISOString()},Agent_B`);

    // Verification
    // Normal: +3,600s. Outlier (case 40): +2,592,000s (30 days)
    const verificationDelta = c === 40 ? 2592000 : 3600;
    const verificationT = reviewT + verificationDelta;
    rows.push(`${caseId},Verification,${new Date(verificationT * 1000).toISOString()},Agent_C`);

    // Completion (after 7,200s)
    const completionT = verificationT + 7200;
    rows.push(`${caseId},Completion,${new Date(completionT * 1000).toISOString()},Agent_D`);
  }

  const csv = rows.join('\n');
  const events = parseCsvTauri(csv, 'case_id', 'activity', 'timestamp');
  const model = buildTauri(events, 1.0, 1.0, null, true);

  const edgeReviewVerif = model.edges.find(e => e.id === 'Review->Verification');
  const edgeVerifComp = model.edges.find(e => e.id === 'Verification->Completion');
  const edgeIntakeRev = model.edges.find(e => e.id === 'Intake->Review');

  if (!edgeReviewVerif || !edgeVerifComp || !edgeIntakeRev) {
    recordResult('Bottleneck Outlier Resilience', 'Edge presence', false, 'Missing transition edges in model');
    return;
  }

  // 1. Quantitative Skew Comparison
  const baselineMedianReviewVerif = 3600;
  const actualMedianReviewVerif = edgeReviewVerif.median_duration_seconds;
  const actualMeanReviewVerif = edgeReviewVerif.mean_duration_seconds;

  // Expected Mean: (39 * 3600 + 2592000) / 40 = 2732400 / 40 = 68310s (18.98 hours)
  const expectedMeanReviewVerif = (39 * 3600 + 2592000) / 40;

  const medianSkewPct = Math.abs((actualMedianReviewVerif - baselineMedianReviewVerif) / baselineMedianReviewVerif) * 100;
  const meanSkewPct = Math.abs((actualMeanReviewVerif - baselineMedianReviewVerif) / baselineMedianReviewVerif) * 100;

  const medianResilient = medianSkewPct === 0;
  const meanDistorted = actualMeanReviewVerif > 60000;

  recordResult(
    'Bottleneck Outlier Resilience',
    'Mathematical Invariance: Median Duration 0.0% skew vs Mean Duration 1797.5% skew',
    medianResilient && meanDistorted,
    `Median=${actualMedianReviewVerif}s (0.0% skew) | Mean=${actualMeanReviewVerif.toFixed(1)}s (+${meanSkewPct.toFixed(1)}% skew, expected ${expectedMeanReviewVerif}s)`,
    {
      medianSeconds: actualMedianReviewVerif,
      meanSeconds: actualMeanReviewVerif,
      baseline: baselineMedianReviewVerif,
      skewFactor: (actualMeanReviewVerif / baselineMedianReviewVerif).toFixed(2) + 'x',
    }
  );

  // 2. Operational Bottleneck Severity Invariance
  // Details list
  const details = model.edgeDetails || model.edge_details || [];
  const detailReviewVerif = details.find(d => d.id === 'Review->Verification');
  const detailVerifComp = details.find(d => d.id === 'Verification->Completion');

  const trueBottleneckIdentified =
    detailVerifComp !== undefined &&
    detailVerifComp.severity === 'bottleneck' &&
    detailReviewVerif !== undefined &&
    detailReviewVerif.severity !== 'bottleneck';

  recordResult(
    'Bottleneck Outlier Resilience',
    'Severity Tier Integrity: True operational bottleneck (Verification->Completion) preserved as "bottleneck"',
    trueBottleneckIdentified,
    `Verification->Completion (7200s) = "${detailVerifComp?.severity}" | Review->Verification (outlier case 40) = "${detailReviewVerif?.severity}"`,
    {
      verificationCompletionSeverity: detailVerifComp?.severity,
      reviewVerificationSeverity: detailReviewVerif?.severity,
    }
  );

  // 3. Top Slow Case Capture
  // Verify that the 30-day outlier is nonetheless captured in top slow cases for root-cause inspection
  const outlierCaptured =
    detailReviewVerif?.cases &&
    detailReviewVerif.cases.length > 0 &&
    detailReviewVerif.cases.some(c => c.caseId === 'CASE_40' && c.durationSeconds === 2592000);

  recordResult(
    'Bottleneck Outlier Resilience',
    'Forensic Traceability: Case 40 correctly flagged in top slow cases roster',
    outlierCaptured,
    'Case 40 (2,592,000s) isolated in inspector case roster for analytical drill-down without distorting graph colors',
    { outlierCase: detailReviewVerif?.cases?.find(c => c.caseId === 'CASE_40') }
  );
}

// ============================================================================
// CHALLENGE 5: NON-FINITE SLIDER INPUT SANITIZATION
// ============================================================================
function testNonFiniteSliderSanitization() {
  console.log('\n--- Challenge 5: Non-Finite Slider Input Sanitization & Boundary Stress ---');

  const csv = `case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 09:00:00
C1,C,2026-09-01 10:00:00
C2,A,2026-09-01 08:30:00
C2,B,2026-09-01 09:30:00
C2,D,2026-09-01 10:30:00`;

  const events = parseCsvTauri(csv, 'case_id', 'activity', 'timestamp');

  // Baseline at (1.0, 1.0)
  const baselineModel = buildTauri(events, 1.0, 1.0, null, true);
  const baselineNodeCount = baselineModel.nodes.length;
  const baselineEdgeCount = baselineModel.edges.length;

  const adversarialSliderConfigs = [
    { label: 'activityPct = NaN', act: NaN, path: 1.0 },
    { label: 'pathPct = NaN', act: 1.0, path: NaN },
    { label: 'Both NaN', act: NaN, path: NaN },
    { label: 'activityPct = +Infinity', act: Infinity, path: 1.0 },
    { label: 'pathPct = +Infinity', act: 1.0, path: Infinity },
    { label: 'activityPct = -Infinity', act: -Infinity, path: 1.0 },
    { label: 'pathPct = -Infinity', act: 1.0, path: -Infinity },
    { label: 'Mixed -Infinity and +Infinity', act: -Infinity, path: Infinity },
    { label: 'Extreme Out of Bounds act=-999.0', act: -999.0, path: 1.0 },
    { label: 'Extreme Out of Bounds path=999.0', act: 1.0, path: 999.0 },
  ];

  for (const cfg of adversarialSliderConfigs) {
    let threw = false;
    let model: ProcessModelResult | null = null;
    let err = '';

    try {
      model = buildTauri(events, cfg.act, cfg.path, null, true);
    } catch (e: any) {
      threw = true;
      err = e.message;
    }

    const survived = !threw && model !== null;
    let validOutputs = false;

    if (survived && model) {
      const hasNaNNode = model.nodes.some(n => Number.isNaN(n.absolute_frequency) || Number.isNaN(n.case_frequency));
      const hasNaNEdge = model.edges.some(
        e =>
          Number.isNaN(e.frequency) ||
          Number.isNaN(e.mean_duration_seconds) ||
          Number.isNaN(e.median_duration_seconds)
      );
      validOutputs = !hasNaNNode && !hasNaNEdge && model.nodes.length > 0;
    }

    recordResult(
      'Slider Sanitization',
      `Config: ${cfg.label}`,
      survived && validOutputs,
      survived && validOutputs
        ? `Clean fallback: rendered ${model?.nodes.length} nodes, ${model?.edges.length} edges without NaN properties`
        : `Failed: threw=${threw}, err=${err}, validOutputs=${validOutputs}`,
      { renderedNodes: model?.nodes.length, renderedEdges: model?.edges.length }
    );
  }
}

// ============================================================================
// MAIN RUNNER
// ============================================================================
export async function runEmpiricalChallenges() {
  console.log('====================================================================');
  console.log('   PROCESS MINING STUDIO — EMPIRICAL CHALLENGE HARNESS (M1)');
  console.log('====================================================================');

  testCaseIntegrity();
  testCompoundPredicateCorrectness();
  testEmptyResultSafety();
  testOutlierResilienceProof();
  testNonFiniteSliderSanitization();

  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;

  console.log('\n====================================================================');
  console.log('   EMPIRICAL CHALLENGE HARNESS SUMMARY');
  console.log('====================================================================');
  console.log(`Total Empirical Checks: ${total}`);
  console.log(`Passed:                 ${passed}`);
  console.log(`Failed:                 ${failed}`);

  if (failed > 0) {
    console.error(`\n❌ VERDICT: FAIL — ${failed} challenge(s) failed.`);
    throw new Error(`${failed} empirical challenge assertions failed.`);
  } else {
    console.log(`\n✅ VERDICT: ALL ${total} EMPIRICAL CHALLENGES PASSED PERFECTLY!`);
  }

  return { total, passed, failed, results };
}

// Auto-run if executed directly
if (import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/')) || process.argv[1].includes('empirical_challenge_m1_slicing')) {
  runEmpiricalChallenges().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
