import { evaluateBpmnConformance } from '../src/services/bpmnService.js';
import { assert, assertEqual } from './harness/testUtils.js';

async function testParallelism() {
  console.log('--- Testing Multi-Step Parallel Interleaving & Causal Inversion ---');

  // Model:
  // Start -> Split -> Branch 1: (A1 -> A2)
  //                -> Branch 2: (B1 -> B2) -> Join -> End
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="P_MultiStep" name="Multi-Step Parallel">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="andSplit"/>
      <bpmn:parallelGateway id="andSplit" name="Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fA1" sourceRef="andSplit" targetRef="tA1"/>
      <bpmn:sequenceFlow id="fB1" sourceRef="andSplit" targetRef="tB1"/>
      <bpmn:task id="tA1" name="Task A1"/>
      <bpmn:task id="tB1" name="Task B1"/>
      <bpmn:sequenceFlow id="fA2" sourceRef="tA1" targetRef="tA2"/>
      <bpmn:sequenceFlow id="fB2" sourceRef="tB1" targetRef="tB2"/>
      <bpmn:task id="tA2" name="Task A2"/>
      <bpmn:task id="tB2" name="Task B2"/>
      <bpmn:sequenceFlow id="fA_out" sourceRef="tA2" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="fB_out" sourceRef="tB2" targetRef="andJoin"/>
      <bpmn:parallelGateway id="andJoin" name="Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="andJoin" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // 1. Legal interleaved trace: A1 -> B1 -> A2 -> B2
  const csvInterleaved = `case_id,activity,timestamp
VALID_1,Task A1,2026-09-01 08:00:00
VALID_1,Task B1,2026-09-01 08:05:00
VALID_1,Task A2,2026-09-01 08:10:00
VALID_1,Task B2,2026-09-01 08:15:00
VALID_2,Task B1,2026-09-01 08:00:00
VALID_2,Task A1,2026-09-01 08:05:00
VALID_2,Task B2,2026-09-01 08:10:00
VALID_2,Task A2,2026-09-01 08:15:00`;

  const resValid = await evaluateBpmnConformance({
    csvContent: csvInterleaved,
    bpmnXml: xml,
  });

  console.log('Valid Multi-Step Interleaved Results:');
  console.log('  totalCases:', resValid.totalCases);
  console.log('  compliantCases:', resValid.compliantCases);
  console.log('  overallFitness:', resValid.overallFitness);
  console.log('  missing:', resValid.totalMissingTokens);
  console.log('  remaining:', resValid.totalRemainingTokens);

  assertEqual(resValid.compliantCases, 2);
  assertEqual(resValid.overallFitness, 1.0);
  assertEqual(resValid.totalMissingTokens, 0);
  assertEqual(resValid.totalRemainingTokens, 0);

  // 2. Illegal intra-branch inversion: A2 executed before A1 (A2 -> B1 -> A1 -> B2)
  const csvInvalid = `case_id,activity,timestamp
INVERTED,Task A2,2026-09-01 08:00:00
INVERTED,Task B1,2026-09-01 08:05:00
INVERTED,Task A1,2026-09-01 08:10:00
INVERTED,Task B2,2026-09-01 08:15:00`;

  const resInvalid = await evaluateBpmnConformance({
    csvContent: csvInvalid,
    bpmnXml: xml,
  });

  const recInv = resInvalid.caseRecords[0];
  console.log('Intra-branch Inversion (A2 before A1) Results:');
  console.log('  isCompliant:', recInv.isCompliant);
  console.log('  fitness:', recInv.fitness);
  console.log('  missingTokens:', recInv.missingTokens);
  console.log('  remainingTokens:', recInv.remainingTokens);
  console.log('  deviations:', recInv.deviations);

  assertEqual(recInv.isCompliant, false);
  assert(recInv.fitness < 1.0);
  assert(recInv.missingTokens > 0, 'Must detect missing token for A2');
  assert(recInv.remainingTokens > 0, 'Must detect remaining token from A1');
  console.log('All parallel multi-step & inversion checks passed!');
}

testParallelism().catch(console.error);
