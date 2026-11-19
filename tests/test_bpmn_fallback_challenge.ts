/**
 * Adversarial Empirical Verification Suite for TypeScript BPMN Fallback Engine
 * Tests parseBpmnModel, evaluateBpmnConformance, and evaluateGoldenVariantConformance
 * in headless Node.js mode without Tauri binary.
 */

import {
  parseBpmnModel,
  evaluateBpmnConformance,
  evaluateGoldenVariantConformance,
  loadSampleBpmnModel,
  LOAN_APPLICATION_SAMPLE_BPMN,
} from '../src/services/bpmnService';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
  details?: Record<string, any>;
}

const results: TestResult[] = [];

function recordPass(name: string, details?: Record<string, any>) {
  console.log(`  ✓ PASS: ${name}`);
  results.push({ name, passed: true, details });
}

function recordFail(name: string, error: string, details?: Record<string, any>) {
  console.error(`  ✗ FAIL: ${name}`);
  console.error(`    Error: ${error}`);
  if (details) {
    console.error(`    Details: ${JSON.stringify(details, null, 2)}`);
  }
  results.push({ name, passed: false, error, details });
}

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

function assertRoughly(actual: number, expected: number, tol = 0.005, msg = '') {
  if (Math.abs(actual - expected) > tol) {
    throw new Error(`${msg} - Expected ${expected} approx, got ${actual} (diff: ${Math.abs(actual - expected)})`);
  }
}

// ----------------------------------------------------------------------------
// XML Models for Adversarial Testing
// ----------------------------------------------------------------------------

const BPMN_XOR_CHOICE = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_XOR">
  <bpmn:process id="Process_XOR" name="Exclusive Gateway Process">
    <bpmn:startEvent id="Start_1"/>
    <bpmn:sequenceFlow id="F1" sourceRef="Start_1" targetRef="Task_A"/>
    <bpmn:task id="Task_A" name="Task A"/>
    <bpmn:sequenceFlow id="F2" sourceRef="Task_A" targetRef="XOR_Split"/>
    <bpmn:exclusiveGateway id="XOR_Split" name="Choice Split" gatewayDirection="Diverging"/>
    <bpmn:sequenceFlow id="F3" sourceRef="XOR_Split" targetRef="Task_B"/>
    <bpmn:sequenceFlow id="F4" sourceRef="XOR_Split" targetRef="Task_C"/>
    <bpmn:task id="Task_B" name="Task B"/>
    <bpmn:task id="Task_C" name="Task C"/>
    <bpmn:sequenceFlow id="F5" sourceRef="Task_B" targetRef="XOR_Join"/>
    <bpmn:sequenceFlow id="F6" sourceRef="Task_C" targetRef="XOR_Join"/>
    <bpmn:exclusiveGateway id="XOR_Join" name="Choice Join" gatewayDirection="Converging"/>
    <bpmn:sequenceFlow id="F7" sourceRef="XOR_Join" targetRef="Task_D"/>
    <bpmn:task id="Task_D" name="Task D"/>
    <bpmn:sequenceFlow id="F8" sourceRef="Task_D" targetRef="End_1"/>
    <bpmn:endEvent id="End_1"/>
  </bpmn:process>
</bpmn:definitions>`;

const BPMN_3_PARALLEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_3P">
  <bpmn:process id="Proc_3Parallel" name="Three-Way Parallel Process">
    <bpmn:startEvent id="Start_1"/>
    <bpmn:sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_Submit"/>
    <bpmn:task id="Task_Submit" name="Submit Application"/>
    <bpmn:sequenceFlow id="F_1" sourceRef="Task_Submit" targetRef="Split_1"/>
    <bpmn:parallelGateway id="Split_1" name="AND Split 3-Way" gatewayDirection="Diverging"/>
    <bpmn:sequenceFlow id="F_B" sourceRef="Split_1" targetRef="Task_B"/>
    <bpmn:sequenceFlow id="F_C" sourceRef="Split_1" targetRef="Task_C"/>
    <bpmn:sequenceFlow id="F_D" sourceRef="Split_1" targetRef="Task_D"/>
    <bpmn:task id="Task_B" name="Verify Income"/>
    <bpmn:task id="Task_C" name="Verify Employment"/>
    <bpmn:task id="Task_D" name="Verify Collateral"/>
    <bpmn:sequenceFlow id="F_B_done" sourceRef="Task_B" targetRef="Join_1"/>
    <bpmn:sequenceFlow id="F_C_done" sourceRef="Task_C" targetRef="Join_1"/>
    <bpmn:sequenceFlow id="F_D_done" sourceRef="Task_D" targetRef="Join_1"/>
    <bpmn:parallelGateway id="Join_1" name="AND Join 3-Way" gatewayDirection="Converging"/>
    <bpmn:sequenceFlow id="F_2" sourceRef="Join_1" targetRef="Task_Approve"/>
    <bpmn:task id="Task_Approve" name="Final Approval"/>
    <bpmn:sequenceFlow id="F_3" sourceRef="Task_Approve" targetRef="End_1"/>
    <bpmn:endEvent id="End_1"/>
  </bpmn:process>
</bpmn:definitions>`;

// ----------------------------------------------------------------------------
// Test Runner Main
// ----------------------------------------------------------------------------

async function runAdversarialSuite() {
  console.log('\n===============================================================');
  console.log('   EMPIRICAL ADVERSARIAL CHALLENGE: TS BPMN FALLBACK ENGINE');
  console.log('===============================================================\n');

  // Test 1: Sample model load & AST parsing
  try {
    const rawXml = await loadSampleBpmnModel();
    assert(rawXml.includes('LoanApplicationProcess'), 'Sample model XML missing process ID');
    const parsed = await parseBpmnModel(rawXml);
    assert(parsed.processId === 'LoanApplicationProcess', `Expected LoanApplicationProcess, got ${parsed.processId}`);
    assert(parsed.tasks.length === 9, `Expected 9 tasks, got ${parsed.tasks.length}`);
    assert(parsed.gateways.length === 2, `Expected 2 gateways, got ${parsed.gateways.length}`);
    assert(parsed.concurrencyPairs.length === 1, `Expected 1 concurrency pair, got ${parsed.concurrencyPairs.length}`);
    assert(parsed.concurrencyPairs[0].activityA === 'Check Credit Score', `Pair activityA mismatch`);
    assert(parsed.concurrencyPairs[0].activityB === 'Verify Identity & Documents', `Pair activityB mismatch`);
    recordPass('T1: Sample BPMN Model Parsing & AST Validation', { tasks: parsed.tasks.length, gateways: parsed.gateways.length });
  } catch (err: any) {
    recordFail('T1: Sample BPMN Model Parsing & AST Validation', err.message);
  }

  // Test 2: Happy Path Direct Trace
  try {
    const csv = `case_id,activity,timestamp
C1,Submit Application,2026-09-01 08:30:00
C1,Verify Identity & Documents,2026-09-01 09:15:00
C1,Check Credit Score,2026-09-01 09:20:00
C1,Assess Loan Risk,2026-09-01 11:00:00
C1,Manager Approval,2026-09-03 14:30:00
C1,Approve Loan,2026-09-03 14:45:00
C1,Send Loan Offer,2026-09-03 15:00:00
C1,Customer Accepted Offer,2026-09-04 10:20:00
C1,Disburse Funds,2026-09-04 11:00:00`;

    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN });
    assert(res.totalCases === 1, 'Total cases should be 1');
    assert(res.compliantCases === 1, 'Compliant cases should be 1');
    assert(res.nonCompliantCases === 0, 'Non-compliant cases should be 0');
    assertRoughly(res.overallFitness, 1.0, 0.001, 'Overall fitness should be 1.0');
    assertRoughly(res.overallFitnessScore, 100.0, 0.1, 'Overall fitness score should be 100.0');
    assert(res.totalMissingTokens === 0, `Expected 0 missing tokens, got ${res.totalMissingTokens}`);
    assert(res.totalRemainingTokens === 0, `Expected 0 remaining tokens, got ${res.totalRemainingTokens}`);
    assert(res.deviatingEdges.length === 0, 'Expected 0 deviating edges');
    const rec = res.caseRecords[0];
    assert(rec.isCompliant === true, 'Case should be compliant');
    assert(rec.missingTokens === 0, 'Missing tokens should be 0');
    assert(rec.remainingTokens === 0, 'Remaining tokens should be 0');
    assert(rec.deviations.length === 0, 'Deviations should be empty');
    recordPass('T2: Happy Path Direct Trace Parity (f=1.0, m=0, r=0)', {
      fitness: res.overallFitness,
      produced: res.totalProducedTokens,
      consumed: res.totalConsumedTokens,
    });
  } catch (err: any) {
    recordFail('T2: Happy Path Direct Trace Parity (f=1.0, m=0, r=0)', err.message);
  }

  // Test 3: Interleaved Parallel Trace (Reverse Order of Parallel Tasks)
  try {
    const csv = `case_id,activity,timestamp
C2,Submit Application,2026-09-01 08:30:00
C2,Check Credit Score,2026-09-01 09:15:00
C2,Verify Identity & Documents,2026-09-01 09:20:00
C2,Assess Loan Risk,2026-09-01 11:00:00
C2,Manager Approval,2026-09-03 14:30:00
C2,Approve Loan,2026-09-03 14:45:00
C2,Send Loan Offer,2026-09-03 15:00:00
C2,Customer Accepted Offer,2026-09-04 10:20:00
C2,Disburse Funds,2026-09-04 11:00:00`;

    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN });
    assert(res.compliantCases === 1, 'Reverse parallel interleaving should be compliant');
    assertRoughly(res.overallFitness, 1.0, 0.001, 'Fitness should be 1.0');
    assert(res.totalMissingTokens === 0, `Missing tokens should be 0, got ${res.totalMissingTokens}`);
    assert(res.totalRemainingTokens === 0, `Remaining tokens should be 0, got ${res.totalRemainingTokens}`);
    recordPass('T3: Interleaved Parallel Trace Invariance (Reverse Order)', {
      fitness: res.overallFitness,
      missing: res.totalMissingTokens,
      remaining: res.totalRemainingTokens,
    });
  } catch (err: any) {
    recordFail('T3: Interleaved Parallel Trace Invariance (Reverse Order)', err.message);
  }

  // Test 4: 3-Way Parallel All Interleavings (3! = 6 permutations)
  try {
    const perms = [
      ['Verify Income', 'Verify Employment', 'Verify Collateral'],
      ['Verify Income', 'Verify Collateral', 'Verify Employment'],
      ['Verify Employment', 'Verify Income', 'Verify Collateral'],
      ['Verify Employment', 'Verify Collateral', 'Verify Income'],
      ['Verify Collateral', 'Verify Income', 'Verify Employment'],
      ['Verify Collateral', 'Verify Employment', 'Verify Income'],
    ];

    let csv = 'case_id,activity,timestamp\n';
    let baseTime = new Date('2026-09-01T08:00:00Z').getTime();
    perms.forEach((perm, i) => {
      const cid = `CASE_P3_${i}`;
      baseTime += 10000;
      csv += `${cid},Submit Application,${new Date(baseTime).toISOString().replace('T', ' ').slice(0, 19)}\n`;
      perm.forEach((act) => {
        baseTime += 10000;
        csv += `${cid},${act},${new Date(baseTime).toISOString().replace('T', ' ').slice(0, 19)}\n`;
      });
      baseTime += 10000;
      csv += `${cid},Final Approval,${new Date(baseTime).toISOString().replace('T', ' ').slice(0, 19)}\n`;
    });

    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_3_PARALLEL });
    assert(res.totalCases === 6, `Expected 6 cases, got ${res.totalCases}`);
    assert(res.compliantCases === 6, `Expected 6 compliant cases across all permutations, got ${res.compliantCases}`);
    assertRoughly(res.overallFitness, 1.0, 0.001, `Overall fitness for all 6 parallel permutations should be 1.0`);
    assert(res.totalMissingTokens === 0, `Missing tokens should be 0 across all permutations, got ${res.totalMissingTokens}`);
    assert(res.totalRemainingTokens === 0, `Remaining tokens should be 0, got ${res.totalRemainingTokens}`);
    recordPass('T4: Multi-Way Parallel All 6 Permutations Conformance (f=1.0, m=0, r=0)', {
      cases: res.totalCases,
      compliant: res.compliantCases,
      fitness: res.overallFitness,
    });
  } catch (err: any) {
    recordFail('T4: Multi-Way Parallel All 6 Permutations Conformance (f=1.0, m=0, r=0)', err.message);
  }

  // Test 5: Missing Steps & Premature Exit
  try {
    // Case 1: Skipped 'Assess Loan Risk'
    // Case 2: Truncated prematurely after 'Submit Application'
    const csv = `case_id,activity,timestamp
C_SKIP,Submit Application,2026-09-01 08:30:00
C_SKIP,Verify Identity & Documents,2026-09-01 09:15:00
C_SKIP,Check Credit Score,2026-09-01 09:20:00
C_SKIP,Manager Approval,2026-09-03 14:30:00
C_SKIP,Approve Loan,2026-09-03 14:45:00
C_SKIP,Send Loan Offer,2026-09-03 15:00:00
C_SKIP,Customer Accepted Offer,2026-09-04 10:20:00
C_SKIP,Disburse Funds,2026-09-04 11:00:00
C_EARLY,Submit Application,2026-09-01 08:30:00`;

    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN });
    assert(res.totalCases === 2, 'Expected 2 cases');
    assert(res.compliantCases === 0, 'Expected 0 compliant cases');
    assert(res.nonCompliantCases === 2, 'Expected 2 non-compliant cases');
    assert(res.totalMissingTokens >= 2, `Expected >= 2 missing tokens, got ${res.totalMissingTokens}`);
    assert(res.overallFitness < 1.0, `Expected fitness < 1.0, got ${res.overallFitness}`);
    assert(res.overallFitness > 0.0, `Expected fitness > 0.0, got ${res.overallFitness}`);
    assert(res.deviatingEdges.length > 0, 'Expected deviating edges to be captured');
    recordPass('T5: Missing Steps & Premature Termination Detection', {
      overallFitness: res.overallFitness,
      missing: res.totalMissingTokens,
      remaining: res.totalRemainingTokens,
      deviatingEdges: res.deviatingEdges.length,
    });
  } catch (err: any) {
    recordFail('T5: Missing Steps & Premature Termination Detection', err.message);
  }

  // Test 6: Boundary Event Logs (Empty, 0 events, single event, whitespace)
  try {
    // 6A: Empty event log (0 events)
    const emptyRes = await evaluateBpmnConformance({ csvContent: 'case_id,activity,timestamp\n', bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN });
    assert(emptyRes.totalCases === 0, 'Expected 0 cases for empty CSV');
    assert(emptyRes.overallFitness === 1.0, 'Expected 1.0 fitness for empty log default');
    assert(emptyRes.overallFitnessScore === 100.0, 'Expected 100.0 fitness score');
    assert(emptyRes.totalMissingTokens === 0, 'Expected 0 missing tokens');
    assert(emptyRes.caseRecords.length === 0, 'Expected 0 case records');

    // 6B: Single unmapped event
    const singleUnmappedCsv = `case_id,activity,timestamp\nC1,Unknown Activity,2026-09-01 10:00:00`;
    const singleUnmappedRes = await evaluateBpmnConformance({ csvContent: singleUnmappedCsv, bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN });
    assert(singleUnmappedRes.totalCases === 1, 'Expected 1 case');
    assert(singleUnmappedRes.compliantCases === 0, 'Expected 0 compliant cases');
    assert(singleUnmappedRes.totalMissingTokens >= 1, 'Expected >= 1 missing token for unmapped activity');
    assert(singleUnmappedRes.caseRecords[0].deviations.some(d => d.type === 'unmapped_activity'), 'Expected unmapped_activity deviation');

    recordPass('T6: Boundary Event Logs (0 cases, empty CSV, single unmapped event)', {
      emptyCases: emptyRes.totalCases,
      singleUnmappedFitness: singleUnmappedRes.overallFitness,
    });
  } catch (err: any) {
    recordFail('T6: Boundary Event Logs (0 cases, empty CSV, single unmapped event)', err.message);
  }

  // Test 7: Scalability Stress Test: 1,000 Unmapped Activities
  try {
    const startTime = Date.now();
    let stressCsv = 'case_id,activity,timestamp\n';
    let baseTime = new Date('2026-09-01T08:00:00Z').getTime();
    for (let i = 0; i < 1000; i++) {
      baseTime += 1000;
      stressCsv += `CASE_STRESS_1000,Unmapped_Step_${i},${new Date(baseTime).toISOString().replace('T', ' ').slice(0, 19)}\n`;
    }

    const stressRes = await evaluateBpmnConformance({ csvContent: stressCsv, bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN });
    const durationMs = Date.now() - startTime;

    assert(stressRes.totalCases === 1, 'Expected 1 case');
    assert(stressRes.compliantCases === 0, 'Expected 0 compliant cases');
    assert(stressRes.totalMissingTokens >= 1000, `Expected >= 1000 missing tokens, got ${stressRes.totalMissingTokens}`);
    assert(Number.isFinite(stressRes.overallFitness), 'Overall fitness must be finite (not NaN or Inf)');
    assert(stressRes.overallFitness >= 0.0 && stressRes.overallFitness <= 1.0, `Fitness out of bounds: ${stressRes.overallFitness}`);
    assert(stressRes.caseRecords[0].deviations.length >= 1000, `Expected >= 1000 deviations, got ${stressRes.caseRecords[0].deviations.length}`);
    assert(durationMs < 3000, `Replay took too long: ${durationMs}ms (threshold 3000ms)`);

    recordPass('T7: Scalability Stress Test: 1,000 Unmapped Activities', {
      durationMs,
      missingTokens: stressRes.totalMissingTokens,
      fitness: stressRes.overallFitness,
    });
  } catch (err: any) {
    recordFail('T7: Scalability Stress Test: 1,000 Unmapped Activities', err.message);
  }

  // Test 8: Golden Variant Conformance Replay
  try {
    const goldenVariant = [
      'Submit Application',
      'Assess Loan Risk',
      'Manager Approval',
      'Approve Loan',
      'Disburse Funds',
    ];

    const csvCompliant = `case_id,activity,timestamp
C_G1,Submit Application,2026-09-01 08:30:00
C_G1,Assess Loan Risk,2026-09-01 11:00:00
C_G1,Manager Approval,2026-09-03 14:30:00
C_G1,Approve Loan,2026-09-03 14:45:00
C_G1,Disburse Funds,2026-09-04 11:00:00`;

    const gResCompliant = await evaluateGoldenVariantConformance({
      csvContent: csvCompliant,
      variantActivities: goldenVariant,
    });

    assert(gResCompliant.totalCases === 1, 'Expected 1 case');
    assert(gResCompliant.compliantCases === 1, 'Expected 1 compliant case');
    assertRoughly(gResCompliant.overallFitness, 1.0, 0.001, 'Expected 1.0 fitness');
    assert(gResCompliant.totalMissingTokens === 0, 'Expected 0 missing tokens');
    assert(gResCompliant.totalRemainingTokens === 0, 'Expected 0 remaining tokens');

    const csvDeviating = `case_id,activity,timestamp
C_G2,Submit Application,2026-09-01 08:30:00
C_G2,Approve Loan,2026-09-03 14:45:00
C_G2,Disburse Funds,2026-09-04 11:00:00`;

    const gResDev = await evaluateGoldenVariantConformance({
      csvContent: csvDeviating,
      variantActivities: goldenVariant,
    });

    assert(gResDev.compliantCases === 0, 'Expected 0 compliant cases for skipped steps');
    assert(gResDev.totalMissingTokens >= 1, 'Expected missing tokens for skipped steps');
    assert(gResDev.overallFitness < 1.0, 'Expected fitness < 1.0');

    recordPass('T8: Golden Variant Token Replay Parity (Compliant & Deviating)', {
      compliantFitness: gResCompliant.overallFitness,
      deviatingFitness: gResDev.overallFitness,
    });
  } catch (err: any) {
    recordFail('T8: Golden Variant Token Replay Parity (Compliant & Deviating)', err.message);
  }

  // Test 9: Adversarial Challenge: Exclusive Gateway (XOR Split & Join) Replay
  try {
    const csvXorBranch1 = `case_id,activity,timestamp
C_XOR_1,Task A,2026-09-01 08:00:00
C_XOR_1,Task B,2026-09-01 08:10:00
C_XOR_1,Task D,2026-09-01 08:20:00`;

    const csvXorBranch2 = `case_id,activity,timestamp
C_XOR_2,Task A,2026-09-01 08:00:00
C_XOR_2,Task C,2026-09-01 08:10:00
C_XOR_2,Task D,2026-09-01 08:20:00`;

    const resB1 = await evaluateBpmnConformance({ csvContent: csvXorBranch1, bpmnXml: BPMN_XOR_CHOICE });
    const resB2 = await evaluateBpmnConformance({ csvContent: csvXorBranch2, bpmnXml: BPMN_XOR_CHOICE });

    console.log(`    [XOR B1 Test] Compliant: ${resB1.compliantCases}/${resB1.totalCases}, Fitness: ${resB1.overallFitness}, Missing: ${resB1.totalMissingTokens}, Remaining: ${resB1.totalRemainingTokens}`);
    console.log(`    [XOR B2 Test] Compliant: ${resB2.compliantCases}/${resB2.totalCases}, Fitness: ${resB2.overallFitness}, Missing: ${resB2.totalMissingTokens}, Remaining: ${resB2.totalRemainingTokens}`);

    assert(resB1.compliantCases === 1, `XOR Branch 1 trace should be compliant, but got ${resB1.compliantCases} compliant cases`);
    assert(resB2.compliantCases === 1, `XOR Branch 2 trace should be compliant, but got ${resB2.compliantCases} compliant cases`);
    assertRoughly(resB1.overallFitness, 1.0, 0.001, 'XOR Branch 1 fitness should be 1.0');
    assertRoughly(resB2.overallFitness, 1.0, 0.001, 'XOR Branch 2 fitness should be 1.0');
    assert(resB1.totalMissingTokens === 0, `XOR Branch 1 missing tokens should be 0, got ${resB1.totalMissingTokens}`);
    assert(resB2.totalMissingTokens === 0, `XOR Branch 2 missing tokens should be 0, got ${resB2.totalMissingTokens}`);
    assert(resB1.totalRemainingTokens === 0, `XOR Branch 1 remaining tokens should be 0, got ${resB1.totalRemainingTokens}`);
    assert(resB2.totalRemainingTokens === 0, `XOR Branch 2 remaining tokens should be 0, got ${resB2.totalRemainingTokens}`);

    recordPass('T9: Exclusive Gateway (XOR Split & Join) Choice Replay', {
      branch1Fitness: resB1.overallFitness,
      branch2Fitness: resB2.overallFitness,
    });
  } catch (err: any) {
    recordFail('T9: Exclusive Gateway (XOR Split & Join) Choice Replay', err.message, {
      note: 'Investigating if TS fallback engine supports XOR-splits or only AND-gateways',
    });
  }

  // Test 10: XML Parsing Edge Cases & Namespaces
  try {
    const camundaXml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"
             xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
             id="Definitions_Camunda">
  <process id="CamundaProcess" name="Camunda Banking Workflow">
    <startEvent id="Start_1" name="Start"/>
    <sequenceFlow id="F1" sourceRef="Start_1" targetRef="UserTask_1"/>
    <userTask id="UserTask_1" name="Review Application"/>
    <sequenceFlow id="F2" sourceRef="UserTask_1" targetRef="ServiceTask_1"/>
    <serviceTask id="ServiceTask_1" name="Execute Automated Check"/>
    <sequenceFlow id="F3" sourceRef="ServiceTask_1" targetRef="End_1"/>
    <endEvent id="End_1" name="End"/>
  </process>
</definitions>`;

    const parsedCamunda = await parseBpmnModel(camundaXml);
    assert(parsedCamunda.processId === 'CamundaProcess', 'Camunda process ID mismatch');
    assert(parsedCamunda.tasks.includes('Review Application'), 'UserTask not parsed');
    assert(parsedCamunda.tasks.includes('Execute Automated Check'), 'ServiceTask not parsed');
    assert(parsedCamunda.tasks.length === 2, `Expected 2 tasks, got ${parsedCamunda.tasks.length}`);

    recordPass('T10: Task Subtypes (userTask, serviceTask) & Namespace Ingestion', {
      tasks: parsedCamunda.tasks,
    });
  } catch (err: any) {
    recordFail('T10: Task Subtypes (userTask, serviceTask) & Namespace Ingestion', err.message);
  }

  // Test 11: Real-world Loan Application Dataset Parity with Rust Engine
  try {
    const res = await evaluateBpmnConformance({
      csvContent: '', // defaults to DEFAULT_SAMPLE_CSV
      bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
    });

    console.log(`    [Loan App Parity] Total: ${res.totalCases}, Compliant: ${res.compliantCases}, Non-Compliant: ${res.nonCompliantCases}, Fitness: ${res.overallFitnessScore}%`);
    assert(res.totalCases === 15, `Expected 15 cases matching Rust, got ${res.totalCases}`);
    assert(res.compliantCases === 7, `Expected 7 compliant cases matching Rust, got ${res.compliantCases}`);
    assert(res.nonCompliantCases === 8, `Expected 8 non-compliant cases matching Rust, got ${res.nonCompliantCases}`);
    assert(res.concurrencyPairs.length === 1, `Expected 1 concurrency pair, got ${res.concurrencyPairs.length}`);
    assert(res.concurrencyPairs[0].activityA === 'Check Credit Score', 'Pair A mismatch');
    assert(res.concurrencyPairs[0].activityB === 'Verify Identity & Documents', 'Pair B mismatch');
    assert(res.deviatingEdges.some(e => e.target === 'Request Additional Documents'), 'Expected Request Additional Documents deviating edge');

    recordPass('T11: Banking Loan Application Full Dataset Parity with Rust (15 cases, 7 compliant)', {
      totalCases: res.totalCases,
      compliantCases: res.compliantCases,
      fitnessScore: res.overallFitnessScore,
      concurrencyPairs: res.concurrencyPairs.length,
      deviatingEdges: res.deviatingEdges.length,
    });
  } catch (err: any) {
    recordFail('T11: Banking Loan Application Full Dataset Parity with Rust (15 cases, 7 compliant)', err.message);
  }

  // Test 12: Golden Variant Edge Cases (0 activities, 1 activity)
  try {
    // 0 activities
    const gEmpty = await evaluateGoldenVariantConformance({
      csvContent: `case_id,activity,timestamp\nC1,A,2026-09-01 10:00:00`,
      variantActivities: [],
    });
    assert(gEmpty.totalCases === 1, 'Expected 1 case');
    assert(Number.isFinite(gEmpty.overallFitness), 'Fitness must be finite');

    // 1 activity matching
    const gSingle = await evaluateGoldenVariantConformance({
      csvContent: `case_id,activity,timestamp\nC1,Task1,2026-09-01 10:00:00`,
      variantActivities: ['Task1'],
    });
    assert(gSingle.compliantCases === 1, 'Expected 1 compliant case');
    assertRoughly(gSingle.overallFitness, 1.0, 0.001, 'Fitness should be 1.0');
    assert(gSingle.totalMissingTokens === 0, 'Missing should be 0');
    assert(gSingle.totalRemainingTokens === 0, 'Remaining should be 0');

    recordPass('T12: Golden Variant Boundary & Edge Cases (0 activities, 1 activity)', {
      emptyFitness: gEmpty.overallFitness,
      singleFitness: gSingle.overallFitness,
    });
  } catch (err: any) {
    recordFail('T12: Golden Variant Boundary & Edge Cases (0 activities, 1 activity)', err.message);
  }

  // Test 13: FilterCriteria Integration
  try {
    const resFiltered = await evaluateBpmnConformance({
      csvContent: '',
      bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
      filterCriteria: {
        selectedActivities: ['Submit Application', 'Assess Loan Risk'],
      },
    });

    assert(resFiltered.totalCases > 0, 'Filtered log should have cases');
    // Because parallel activities and others are filtered out, traces are truncated/deviating
    assert(resFiltered.overallFitness < 1.0, 'Filtered subset should have deviations');

    recordPass('T13: Slicing FilterCriteria Integration in Fallback Engine', {
      totalCases: resFiltered.totalCases,
      fitness: resFiltered.overallFitness,
    });
  } catch (err: any) {
    recordFail('T13: Slicing FilterCriteria Integration in Fallback Engine', err.message);
  }
  console.log('\n===============================================================');
  console.log('   EMPIRICAL CHALLENGE SUMMARY');
  console.log('===============================================================');
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  console.log(`Passed: ${passed} / ${results.length}`);
  console.log(`Failed: ${failed} / ${results.length}`);

  if (failed > 0) {
    console.log('\nFAILED CHALLENGES:');
    for (const r of results.filter((r) => !r.passed)) {
      console.log(`  - ${r.name}: ${r.error}`);
    }
  }

  return { passed, failed, total: results.length, results };
}

runAdversarialSuite().catch(console.error);
