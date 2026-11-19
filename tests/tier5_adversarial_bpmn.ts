/**
 * Tier 5 - Adversarial, Boundary & Stress Test Suite for BPMN 2.0 Ingestion & Petri Net Alignment Engine
 *
 * Exhaustive adversarial stress and boundary coverage:
 * - Malformed, empty, and whitespace BPMN XML.
 * - Deeply nested and cascaded AND/XOR gateway topologies.
 * - Cyclic rework loops through XOR gateways (0, 1, 3+ iterations).
 * - Trace permutations across 3-way parallel splits ($3! = 6$ shuffles).
 * - Alien unmapped activities injected into conforming traces.
 * - Scalability stress: event logs with 1000+ events executing in under 200ms.
 * - Zero-case event logs and single-event logs without divide-by-zero or NaN.
 * - Invariant verification: `hideAttribution: true` is strictly absent across `src/`, median duration prioritized.
 */

import fs from 'node:fs';
import path from 'node:path';
import { test, assert, assertEqual } from './harness/testUtils.js';
import {
  parseBpmnModel,
  evaluateBpmnConformance,
  LOAN_APPLICATION_SAMPLE_BPMN,
} from '../src/services/bpmnService.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_XML = 'Tier 5 Adversarial - BPMN XML Corruption & Boundary Parsing';
const SUITE_TOPOLOGY = 'Tier 5 Adversarial - Deeply Nested & Cascaded Gateways';
const SUITE_LOOPS = 'Tier 5 Adversarial - Cyclic Rework Loops & Multi-Iteration Replay';
const SUITE_PERM = 'Tier 5 Adversarial - 3-Way Parallel Split Permutations (3! = 6)';
const SUITE_ALIEN = 'Tier 5 Adversarial - Alien & Unmapped Activity Injections';
const SUITE_STRESS = 'Tier 5 Adversarial - Scalability Stress (1000+ Events in <200ms)';
const SUITE_BOUNDS = 'Tier 5 Adversarial - Zero-Case & Boundary Event Logs Safety';
const SUITE_INVARIANTS = 'Tier 5 Adversarial - Licensing, Attribution & Guardrails Invariants';

// =============================================================================
// Suite 1: Malformed, Empty, and Whitespace BPMN XML
// =============================================================================

test(SUITE_XML, 'T5.BPMN.1.1 - Empty and whitespace-only BPMN XML gracefully falls back to sample model without crashing', async () => {
  const emptyWithSpaces = '    \n\r\t   ';
  const result = await parseBpmnModel(emptyWithSpaces);
  assertEqual(result.processId, 'LoanApplicationProcess');
  assertEqual(result.tasks.length, 9);
  assert(result.placesCount >= 2);
});

test(SUITE_XML, 'T5.BPMN.1.2 - UTF-8 Byte Order Mark (BOM) is stripped and parsed cleanly', async () => {
  const bomXml = `\uFEFF<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="BOM_Def">
    <bpmn:process id="Process_BOM" name="BOM Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t"/>
      <bpmn:task id="t" name="BOM Task"/>
      <bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const result = await parseBpmnModel(bomXml);
  assertEqual(result.processId, 'Process_BOM');
  assertEqual(result.tasks[0], 'BOM Task');
});

test(SUITE_XML, 'T5.BPMN.1.3 - Non-BPMN HTML content parses safely without crashing', async () => {
  const htmlJunk = `<!DOCTYPE html>
  <html>
    <head><title>Error</title></head>
    <body><h1>404 Not Found</h1></body>
  </html>`;

  // Should extract empty tasks/gateways without crashing or throwing unhandled exceptions
  const result = await parseBpmnModel(htmlJunk);
  assertEqual(result.tasks.length, 0);
  assertEqual(result.gateways.length, 0);
  assertEqual(result.sequenceFlowsCount, 0);
});

test(SUITE_XML, 'T5.BPMN.1.4 - Disconnected model with tasks but zero sequence flows parses safely', async () => {
  const isolatedXml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Iso" name="Isolated Tasks">
      <bpmn:task id="t1" name="Island A"/>
      <bpmn:task id="t2" name="Island B"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const result = await parseBpmnModel(isolatedXml);
  assertEqual(result.tasks.length, 2);
  assertEqual(result.sequenceFlowsCount, 0);
  assert(result.placesCount >= 2, 'Must include source and sink places');
});

// =============================================================================
// Suite 2: Deeply Nested and Cascaded AND/XOR Gateway Topologies
// =============================================================================

test(SUITE_TOPOLOGY, 'T5.BPMN.2.1 - 3-level cascaded XOR splits: all 4 choice paths replay with 100% fitness', async () => {
  // Cascaded XOR splits:
  // Start -> Init -> XOR_1:
  //    branch 1: Option A -> XOR_Join
  //    branch 2: XOR_2:
  //        branch 2.1: Option B -> XOR_Join
  //        branch 2.2: XOR_3:
  //            branch 2.2.1: Option C -> XOR_Join
  //            branch 2.2.2: Option D -> XOR_Join
  // XOR_Join -> Finalize -> End
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Cascade_XOR" name="Cascaded XOR Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="tInit"/>
      <bpmn:task id="tInit" name="Init"/>
      <bpmn:sequenceFlow id="f1" sourceRef="tInit" targetRef="xor1"/>

      <bpmn:exclusiveGateway id="xor1" name="XOR 1" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fA" sourceRef="xor1" targetRef="tA"/>
      <bpmn:sequenceFlow id="fToXor2" sourceRef="xor1" targetRef="xor2"/>
      <bpmn:task id="tA" name="Option A"/>

      <bpmn:exclusiveGateway id="xor2" name="XOR 2" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fB" sourceRef="xor2" targetRef="tB"/>
      <bpmn:sequenceFlow id="fToXor3" sourceRef="xor2" targetRef="xor3"/>
      <bpmn:task id="tB" name="Option B"/>

      <bpmn:exclusiveGateway id="xor3" name="XOR 3" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fC" sourceRef="xor3" targetRef="tC"/>
      <bpmn:sequenceFlow id="fD" sourceRef="xor3" targetRef="tD"/>
      <bpmn:task id="tC" name="Option C"/>
      <bpmn:task id="tD" name="Option D"/>

      <bpmn:sequenceFlow id="fA_out" sourceRef="tA" targetRef="xorJoin"/>
      <bpmn:sequenceFlow id="fB_out" sourceRef="tB" targetRef="xorJoin"/>
      <bpmn:sequenceFlow id="fC_out" sourceRef="tC" targetRef="xorJoin"/>
      <bpmn:sequenceFlow id="fD_out" sourceRef="tD" targetRef="xorJoin"/>
      <bpmn:exclusiveGateway id="xorJoin" name="XOR Join" gatewayDirection="Converging"/>

      <bpmn:sequenceFlow id="fFin" sourceRef="xorJoin" targetRef="tFin"/>
      <bpmn:task id="tFin" name="Finalize"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="tFin" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const csv = `case_id,activity,timestamp
CASE_A,Init,2026-09-01 08:00:00
CASE_A,Option A,2026-09-01 08:10:00
CASE_A,Finalize,2026-09-01 08:20:00
CASE_B,Init,2026-09-01 09:00:00
CASE_B,Option B,2026-09-01 09:10:00
CASE_B,Finalize,2026-09-01 09:20:00
CASE_C,Init,2026-09-01 10:00:00
CASE_C,Option C,2026-09-01 10:10:00
CASE_C,Finalize,2026-09-01 10:20:00
CASE_D,Init,2026-09-01 11:00:00
CASE_D,Option D,2026-09-01 11:10:00
CASE_D,Finalize,2026-09-01 11:20:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 4);
  assertEqual(result.compliantCases, 4);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.overallFitness, 1.0);
  assertEqual(result.totalMissingTokens, 0);
  assertEqual(result.totalRemainingTokens, 0);
});

test(SUITE_TOPOLOGY, 'T5.BPMN.2.2 - Nested parallel AND within parallel branch executes with 100% fitness', async () => {
  // Outer AND split forks:
  // Branch 1: Single Task P1
  // Branch 2: Fork Inner AND split -> { Task P2A, Task P2B } -> Inner AND join
  // Outer AND join joins both -> Done
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Nested_AND" name="Nested AND Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="andOuterSplit"/>
      <bpmn:parallelGateway id="andOuterSplit" name="Outer Split" gatewayDirection="Diverging"/>
      
      <bpmn:sequenceFlow id="fP1" sourceRef="andOuterSplit" targetRef="tP1"/>
      <bpmn:task id="tP1" name="Task P1"/>
      <bpmn:sequenceFlow id="fP1_out" sourceRef="tP1" targetRef="andOuterJoin"/>

      <bpmn:sequenceFlow id="fInner" sourceRef="andOuterSplit" targetRef="andInnerSplit"/>
      <bpmn:parallelGateway id="andInnerSplit" name="Inner Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fP2A" sourceRef="andInnerSplit" targetRef="tP2A"/>
      <bpmn:sequenceFlow id="fP2B" sourceRef="andInnerSplit" targetRef="tP2B"/>
      <bpmn:task id="tP2A" name="Task P2A"/>
      <bpmn:task id="tP2B" name="Task P2B"/>
      <bpmn:sequenceFlow id="fP2A_out" sourceRef="tP2A" targetRef="andInnerJoin"/>
      <bpmn:sequenceFlow id="fP2B_out" sourceRef="tP2B" targetRef="andInnerJoin"/>
      <bpmn:parallelGateway id="andInnerJoin" name="Inner Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fInner_out" sourceRef="andInnerJoin" targetRef="andOuterJoin"/>

      <bpmn:parallelGateway id="andOuterJoin" name="Outer Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fDone" sourceRef="andOuterJoin" targetRef="tDone"/>
      <bpmn:task id="tDone" name="All Done"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="tDone" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // Trace with interleaved execution: P2A -> P1 -> P2B -> All Done
  const csv = `case_id,activity,timestamp
NEST_1,Task P2A,2026-09-01 08:00:00
NEST_1,Task P1,2026-09-01 08:05:00
NEST_1,Task P2B,2026-09-01 08:10:00
NEST_1,All Done,2026-09-01 08:20:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 1);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.caseRecords[0].fitness, 1.0);
  assertEqual(result.caseRecords[0].missingTokens, 0);
  assertEqual(result.caseRecords[0].remainingTokens, 0);
});

test(SUITE_TOPOLOGY, 'T5.BPMN.2.3 - 5-level cascaded XOR binary tree (16 choice branches): all 16 paths replay with 100% fitness', async () => {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Deep_Cascade" name="5-Level Cascaded XOR">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f_s" sourceRef="s" targetRef="split_0"/>
      <bpmn:exclusiveGateway id="split_0" name="Split 0" gatewayDirection="Diverging"/>`;

  for (let d = 0; d < 3; d++) {
    const count = Math.pow(2, d);
    for (let i = 0; i < count; i++) {
      const currId = `split_${d}_${i}`;
      const nextLeft = `split_${d + 1}_${i * 2}`;
      const nextRight = `split_${d + 1}_${i * 2 + 1}`;
      xml += `
        <bpmn:sequenceFlow id="f_${currId}_L" sourceRef="${currId === 'split_0_0' ? 'split_0' : currId}" targetRef="${nextLeft}"/>
        <bpmn:sequenceFlow id="f_${currId}_R" sourceRef="${currId === 'split_0_0' ? 'split_0' : currId}" targetRef="${nextRight}"/>
        <bpmn:exclusiveGateway id="${nextLeft}" gatewayDirection="Diverging"/>
        <bpmn:exclusiveGateway id="${nextRight}" gatewayDirection="Diverging"/>`;
    }
  }

  for (let i = 0; i < 8; i++) {
    const splitId = `split_3_${i}`;
    const tL = `Task_${i * 2}`;
    const tR = `Task_${i * 2 + 1}`;
    xml += `
      <bpmn:sequenceFlow id="f_${splitId}_TL" sourceRef="${splitId}" targetRef="${tL}"/>
      <bpmn:sequenceFlow id="f_${splitId}_TR" sourceRef="${splitId}" targetRef="${tR}"/>
      <bpmn:task id="${tL}" name="Action ${i * 2}"/>
      <bpmn:task id="${tR}" name="Action ${i * 2 + 1}"/>
      <bpmn:sequenceFlow id="f_out_${tL}" sourceRef="${tL}" targetRef="join_final"/>
      <bpmn:sequenceFlow id="f_out_${tR}" sourceRef="${tR}" targetRef="join_final"/>`;
  }

  xml += `
      <bpmn:exclusiveGateway id="join_final" name="Final Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="f_end" sourceRef="join_final" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  let csv = 'case_id,activity,timestamp\n';
  for (let i = 0; i < 16; i++) {
    csv += `CASE_CASCADE_${i},Action ${i},2026-09-01 08:00:00\n`;
  }

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 16);
  assertEqual(result.compliantCases, 16);
  assertEqual(result.overallFitness, 1.0);

  for (let i = 0; i < 16; i++) {
    assertEqual(result.caseRecords[i].fitness, 1.0, `Case Action ${i} must have 100% fitness`);
    assertEqual(result.caseRecords[i].missingTokens, 0);
    assertEqual(result.caseRecords[i].remainingTokens, 0);
  }
});

// =============================================================================
// Suite 3: Cyclic Rework Loops through XOR Gateways
// =============================================================================

test(SUITE_LOOPS, 'T5.BPMN.3.1 - Cyclic rework loop: 0, 1, and 3+ iterations replay with 100% fitness', async () => {
  // Start -> Submit -> Review -> XOR Decision:
  //    branch 1: Approve -> Disburse -> End
  //    branch 2: Request Changes -> Review (cycle)
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Loop" name="Rework Loop Flow">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="tSubmit"/>
      <bpmn:task id="tSubmit" name="Submit"/>
      <bpmn:sequenceFlow id="f1" sourceRef="tSubmit" targetRef="xorMerge"/>

      <bpmn:exclusiveGateway id="xorMerge" name="Merge Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="f2" sourceRef="xorMerge" targetRef="tReview"/>
      <bpmn:task id="tReview" name="Review"/>
      <bpmn:sequenceFlow id="f3" sourceRef="tReview" targetRef="xorDecision"/>

      <bpmn:exclusiveGateway id="xorDecision" name="Decision Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fApprove" sourceRef="xorDecision" targetRef="tDisburse"/>
      <bpmn:sequenceFlow id="fRework" sourceRef="xorDecision" targetRef="tRework"/>

      <bpmn:task id="tRework" name="Request Changes"/>
      <bpmn:sequenceFlow id="fLoopBack" sourceRef="tRework" targetRef="xorMerge"/> <!-- Backward Edge -->

      <bpmn:task id="tDisburse" name="Disburse"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="tDisburse" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // 3 Cases:
  // C_0: 0 rework loops (Submit -> Review -> Disburse)
  // C_1: 1 rework loop (Submit -> Review -> Request Changes -> Review -> Disburse)
  // C_3: 3 rework loops (Submit -> Review -> Request Changes -> Review -> Request Changes -> Review -> Request Changes -> Review -> Disburse)
  const csv = `case_id,activity,timestamp
C_0,Submit,2026-09-01 08:00:00
C_0,Review,2026-09-01 08:10:00
C_0,Disburse,2026-09-01 08:20:00
C_1,Submit,2026-09-01 09:00:00
C_1,Review,2026-09-01 09:10:00
C_1,Request Changes,2026-09-01 09:15:00
C_1,Review,2026-09-01 09:20:00
C_1,Disburse,2026-09-01 09:30:00
C_3,Submit,2026-09-01 10:00:00
C_3,Review,2026-09-01 10:05:00
C_3,Request Changes,2026-09-01 10:10:00
C_3,Review,2026-09-01 10:15:00
C_3,Request Changes,2026-09-01 10:20:00
C_3,Review,2026-09-01 10:25:00
C_3,Request Changes,2026-09-01 10:30:00
C_3,Review,2026-09-01 10:35:00
C_3,Disburse,2026-09-01 10:40:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 3);
  assertEqual(result.compliantCases, 3);
  assertEqual(result.nonCompliantCases, 0);

  for (const c of result.caseRecords) {
    assertEqual(c.isCompliant, true);
    assertEqual(c.fitness, 1.0);
    assertEqual(c.missingTokens, 0);
    assertEqual(c.remainingTokens, 0);
  }
});

// =============================================================================
// Suite 4: Trace Permutations Across 3-Way Parallel Splits (3! = 6 Shuffles)
// =============================================================================

test(SUITE_PERM, 'T5.BPMN.4.1 - All 3! = 6 permutations of 3-way parallel split achieve 100% fitness with m=0, r=0', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_3Way" name="3-Way Parallel Flow">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="tStart"/>
      <bpmn:task id="tStart" name="Start Action"/>
      <bpmn:sequenceFlow id="f1" sourceRef="tStart" targetRef="andSplit"/>
      <bpmn:parallelGateway id="andSplit" name="Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fA" sourceRef="andSplit" targetRef="tA"/>
      <bpmn:sequenceFlow id="fB" sourceRef="andSplit" targetRef="tB"/>
      <bpmn:sequenceFlow id="fC" sourceRef="andSplit" targetRef="tC"/>
      <bpmn:task id="tA" name="Branch A"/>
      <bpmn:task id="tB" name="Branch B"/>
      <bpmn:task id="tC" name="Branch C"/>
      <bpmn:sequenceFlow id="fA_out" sourceRef="tA" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="fB_out" sourceRef="tB" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="fC_out" sourceRef="tC" targetRef="andJoin"/>
      <bpmn:parallelGateway id="andJoin" name="Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="andJoin" targetRef="tFinish"/>
      <bpmn:task id="tFinish" name="Finish Action"/>
      <bpmn:sequenceFlow id="fOut" sourceRef="tFinish" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // 6 Permutations of [Branch A, Branch B, Branch C]:
  const perms = [
    ['Branch A', 'Branch B', 'Branch C'],
    ['Branch A', 'Branch C', 'Branch B'],
    ['Branch B', 'Branch A', 'Branch C'],
    ['Branch B', 'Branch C', 'Branch A'],
    ['Branch C', 'Branch A', 'Branch B'],
    ['Branch C', 'Branch B', 'Branch A'],
  ];

  let csv = 'case_id,activity,timestamp\n';
  perms.forEach((p, idx) => {
    const caseId = `PERM_${idx + 1}`;
    csv += `${caseId},Start Action,2026-09-01 08:00:00\n`;
    csv += `${caseId},${p[0]},2026-09-01 08:10:00\n`;
    csv += `${caseId},${p[1]},2026-09-01 08:15:00\n`;
    csv += `${caseId},${p[2]},2026-09-01 08:20:00\n`;
    csv += `${caseId},Finish Action,2026-09-01 08:30:00\n`;
  });

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 6);
  assertEqual(result.compliantCases, 6);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.overallFitness, 1.0);
  assertEqual(result.totalMissingTokens, 0);
  assertEqual(result.totalRemainingTokens, 0);

  for (let i = 0; i < 6; i++) {
    const rec = result.caseRecords[i];
    assertEqual(rec.isCompliant, true, `Permutation ${i + 1} must be compliant`);
    assertEqual(rec.fitness, 1.0);
  }
});

test(SUITE_PERM, 'T5.BPMN.4.2 - All 4! = 24 permutations of 4-way parallel split achieve 100% fitness with m=0, r=0 and C(4,2)=6 concurrency pairs', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_4Way" name="4-Way Parallel Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="andSplit"/>
      <bpmn:parallelGateway id="andSplit" name="Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="f1" sourceRef="andSplit" targetRef="tA"/>
      <bpmn:sequenceFlow id="f2" sourceRef="andSplit" targetRef="tB"/>
      <bpmn:sequenceFlow id="f3" sourceRef="andSplit" targetRef="tC"/>
      <bpmn:sequenceFlow id="f4" sourceRef="andSplit" targetRef="tD"/>
      <bpmn:task id="tA" name="Task Alpha"/>
      <bpmn:task id="tB" name="Task Beta"/>
      <bpmn:task id="tC" name="Task Gamma"/>
      <bpmn:task id="tD" name="Task Delta"/>
      <bpmn:sequenceFlow id="f1_out" sourceRef="tA" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="f2_out" sourceRef="tB" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="f3_out" sourceRef="tC" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="f4_out" sourceRef="tD" targetRef="andJoin"/>
      <bpmn:parallelGateway id="andJoin" name="Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="andJoin" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const items = ['Task Alpha', 'Task Beta', 'Task Gamma', 'Task Delta'];
  function permute(arr: string[]): string[][] {
    if (arr.length <= 1) return [arr];
    const res: string[][] = [];
    for (let i = 0; i < arr.length; i++) {
      const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
      for (const p of permute(rest)) {
        res.push([arr[i], ...p]);
      }
    }
    return res;
  }
  const all24 = permute(items);
  assertEqual(all24.length, 24);

  let csv = 'case_id,activity,timestamp\n';
  all24.forEach((perm, idx) => {
    const cId = `PERM_4WAY_${idx + 1}`;
    perm.forEach((act, stepIdx) => {
      csv += `${cId},${act},2026-09-01 08:${stepIdx.toString().padStart(2, '0')}:00\n`;
    });
  });

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 24);
  assertEqual(result.compliantCases, 24);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.overallFitness, 1.0);
  assertEqual(result.totalMissingTokens, 0);
  assertEqual(result.totalRemainingTokens, 0);
  assertEqual(result.concurrencyPairs.length, 6, 'Must extract C(4,2) = 6 concurrency pairs');

  for (let i = 0; i < 24; i++) {
    const rec = result.caseRecords[i];
    assertEqual(rec.isCompliant, true);
    assertEqual(rec.fitness, 1.0);
  }
});

// =============================================================================
// Suite 5: Alien Unmapped Activities Injected into Conforming Traces
// =============================================================================

test(SUITE_ALIEN, 'T5.BPMN.5.1 - Injected alien activities penalize fitness and generate structural deviation edges', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Alien" name="Alien Injection Flow">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="tA"/>
      <bpmn:task id="tA" name="Task Alpha"/>
      <bpmn:sequenceFlow id="f2" sourceRef="tA" targetRef="tB"/>
      <bpmn:task id="tB" name="Task Beta"/>
      <bpmn:sequenceFlow id="f3" sourceRef="tB" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // Case with alien activity "Hacker Backdoor" inserted in the middle
  const csv = `case_id,activity,timestamp
AL_CASE,Task Alpha,2026-09-01 08:00:00
AL_CASE,Hacker Backdoor,2026-09-01 08:10:00
AL_CASE,Task Beta,2026-09-01 08:20:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 1);
  assertEqual(result.compliantCases, 0);
  assertEqual(result.nonCompliantCases, 1);

  const rec = result.caseRecords[0];
  assertEqual(rec.isCompliant, false);
  assert(rec.fitness < 1.0, 'Fitness must drop due to unmapped activity');
  assert(rec.fitness >= 0.0, 'Fitness must not drop below zero');

  // Check deviations
  const unmapped = rec.deviations.find((d) => d.type === 'unmapped_activity');
  assert(unmapped !== undefined, 'Unmapped deviation must be registered');
  assertEqual(unmapped!.activity, 'Hacker Backdoor');

  // Structural deviation edge Task Alpha -> Hacker Backdoor
  const devEdge = result.deviatingEdges.find(
    (e) => e.source === 'Task Alpha' && e.target === 'Hacker Backdoor'
  );
  assert(devEdge !== undefined, 'Deviating transition edge Task Alpha -> Hacker Backdoor must exist');
});

// =============================================================================
// Suite 6: Scalability Stress (1000+ Events in <200ms)
// =============================================================================

test(SUITE_STRESS, 'T5.BPMN.6.1 - Massive 1,000+ events event log evaluates in under 200ms', async () => {
  // Generate 120 cases x 9 steps = 1,080 events replayed against the banking loan BPMN model
  const steps = [
    'Submit Application',
    'Verify Identity & Documents',
    'Check Credit Score',
    'Assess Loan Risk',
    'Manager Approval',
    'Approve Loan',
    'Send Loan Offer',
    'Customer Accepted Offer',
    'Disburse Funds',
  ];

  let csv = 'case_id,activity,timestamp\n';
  let t = 1725177600; // 2026-09-01 08:00:00 UTC

  for (let c = 1; c <= 120; c++) {
    const caseId = `STRESS_CASE_${c.toString().padStart(4, '0')}`;
    for (let s = 0; s < steps.length; s++) {
      const act = steps[s];
      const iso = new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 19);
      csv += `${caseId},${act},${iso}\n`;
      t += 60;
    }
    t += 3600;
  }

  const startTime = Date.now();
  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });
  const elapsedMs = Date.now() - startTime;

  assertEqual(result.totalCases, 120);
  assertEqual(result.compliantCases, 120);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.overallFitness, 1.0);
  assertEqual(result.overallFitnessScore, 100.0);

  // Scalability assertion: < 200ms
  assert(
    elapsedMs < 200,
    `Replay of 1,080 events must finish in < 200ms, actual duration was ${elapsedMs}ms`
  );
});

test(SUITE_STRESS, 'T5.BPMN.6.2 - Extreme scaling: 2,520 events (280 cases) and 1,000-rework loops single trace (2,003 events) replay in < 200ms', async () => {
  const steps = [
    'Submit Application',
    'Verify Identity & Documents',
    'Check Credit Score',
    'Assess Loan Risk',
    'Manager Approval',
    'Approve Loan',
    'Send Loan Offer',
    'Customer Accepted Offer',
    'Disburse Funds',
  ];

  let csv = 'case_id,activity,timestamp\n';
  let t = 1725177600;
  for (let c = 1; c <= 280; c++) {
    const caseId = `SCALE_2500_${c.toString().padStart(4, '0')}`;
    for (const act of steps) {
      const iso = new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 19);
      csv += `${caseId},${act},${iso}\n`;
      t += 60;
    }
    t += 3600;
  }

  const t0 = Date.now();
  const res = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });
  const elapsed = Date.now() - t0;

  assertEqual(res.totalCases, 280);
  assertEqual(res.compliantCases, 280);
  assertEqual(res.overallFitness, 1.0);
  assert(elapsed < 200, `2,520 events must execute in < 200ms, actual was ${elapsed}ms`);

  // Pathological single-case 1,000 loops (2,003 events)
  const xmlLoop = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_DeepLoop" name="Deep Loop Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="tStart"/>
      <bpmn:task id="tStart" name="Start"/>
      <bpmn:sequenceFlow id="f1" sourceRef="tStart" targetRef="xorMerge"/>
      <bpmn:exclusiveGateway id="xorMerge" name="Merge" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="f2" sourceRef="xorMerge" targetRef="tWork"/>
      <bpmn:task id="tWork" name="Work"/>
      <bpmn:sequenceFlow id="f3" sourceRef="tWork" targetRef="xorSplit"/>
      <bpmn:exclusiveGateway id="xorSplit" name="Decision" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fRework" sourceRef="xorSplit" targetRef="tRework"/>
      <bpmn:task id="tRework" name="Rework"/>
      <bpmn:sequenceFlow id="fBack" sourceRef="tRework" targetRef="xorMerge"/>
      <bpmn:sequenceFlow id="fDone" sourceRef="xorSplit" targetRef="tDone"/>
      <bpmn:task id="tDone" name="Done"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="tDone" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  let csvLoop = 'case_id,activity,timestamp\n';
  let tL = 1725177600;
  csvLoop += `C_DEEP,Start,${new Date(tL * 1000).toISOString()}\n`;
  for (let i = 0; i < 1000; i++) {
    tL += 10;
    csvLoop += `C_DEEP,Work,${new Date(tL * 1000).toISOString()}\n`;
    tL += 10;
    csvLoop += `C_DEEP,Rework,${new Date(tL * 1000).toISOString()}\n`;
  }
  tL += 10;
  csvLoop += `C_DEEP,Work,${new Date(tL * 1000).toISOString()}\n`;
  tL += 10;
  csvLoop += `C_DEEP,Done,${new Date(tL * 1000).toISOString()}\n`;

  const t0Loop = Date.now();
  const resLoop = await evaluateBpmnConformance({
    csvContent: csvLoop,
    bpmnXml: xmlLoop,
  });
  const elapsedLoop = Date.now() - t0Loop;

  assertEqual(resLoop.totalCases, 1);
  assertEqual(resLoop.compliantCases, 1);
  assertEqual(resLoop.caseRecords[0].fitness, 1.0);
  assertEqual(resLoop.caseRecords[0].missingTokens, 0);
  assertEqual(resLoop.caseRecords[0].remainingTokens, 0);
  assert(elapsedLoop < 200, `2,003-event cyclic trace must finish in < 200ms, actual was ${elapsedLoop}ms`);
});

// =============================================================================
// Suite 7: Zero-Case & Boundary Event Logs Safety
// =============================================================================

test(SUITE_BOUNDS, 'T5.BPMN.7.1 - Empty event log evaluates safely without divide-by-zero or NaN', async () => {
  const result = await evaluateBpmnConformance({
    csvContent: 'case_id,activity,timestamp\n',
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });

  assertEqual(result.totalCases, 0);
  assertEqual(result.compliantCases, 0);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.overallFitness, 1.0);
  assertEqual(result.overallFitnessScore, 100.0);
  assert(Number.isFinite(result.overallFitness), 'Fitness must be finite');
  assert(Number.isFinite(result.overallFitnessScore), 'Fitness score must be finite');
});

test(SUITE_BOUNDS, 'T5.BPMN.7.2 - Single-event case terminating prematurely handles missing tokens safely', async () => {
  const csv = `case_id,activity,timestamp
SINGLE_CASE,Submit Application,2026-09-01 08:00:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });

  assertEqual(result.totalCases, 1);
  assertEqual(result.compliantCases, 0);
  assertEqual(result.nonCompliantCases, 1);

  const rec = result.caseRecords[0];
  assert(Number.isFinite(rec.fitness), 'Fitness must be finite');
  assert(Number.isFinite(rec.fitnessScore), 'Fitness score must be finite');
  assert(rec.fitness >= 0.0 && rec.fitness <= 1.0, `Fitness ${rec.fitness} must be clamped in [0, 1]`);
  assert(rec.missingTokens > 0, 'Premature termination must record missing sink token');
});

test(SUITE_BOUNDS, 'T5.BPMN.7.3 - Duplicate events and out-of-order timestamps evaluate safely without NaN or Infinity', async () => {
  const csvDup = `case_id,activity,timestamp
DUP_1,Submit Application,2026-09-01 08:00:00
DUP_1,Submit Application,2026-09-01 08:00:00
DUP_1,Submit Application,2026-09-01 08:00:00`;
  const resDup = await evaluateBpmnConformance({
    csvContent: csvDup,
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });
  assertEqual(resDup.totalCases, 1);
  assertEqual(resDup.compliantCases, 0);
  assert(Number.isFinite(resDup.overallFitness));
  assert(resDup.overallFitness >= 0.0 && resDup.overallFitness <= 1.0);

  // Out of order timestamps within a case
  const csvOrd = `case_id,activity,timestamp
ORD_1,Assess Loan Risk,2026-09-01 08:30:00
ORD_1,Submit Application,2026-09-01 08:00:00
ORD_1,Check Credit Score,2026-09-01 08:20:00
ORD_1,Verify Identity & Documents,2026-09-01 08:10:00`;
  const resOrd = await evaluateBpmnConformance({
    csvContent: csvOrd,
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });
  assertEqual(resOrd.totalCases, 1);
  assertEqual(resOrd.caseRecords[0].missingTokens, 1, 'Only terminal sink place missing due to premature termination');
  assert(Number.isFinite(resOrd.overallFitness));
});

test(SUITE_BOUNDS, 'T5.BPMN.7.4 - Massive 1,000 unmapped alien activities in single trace handles finite fitness and exact deviation accounting', async () => {
  let csv = 'case_id,activity,timestamp\n';
  let t = 1725177600;
  for (let i = 1; i <= 1000; i++) {
    const iso = new Date((t + i * 10) * 1000).toISOString().replace('T', ' ').slice(0, 19);
    csv += `C_ALIEN_1000,Alien_Task_${i},${iso}\n`;
  }

  const res = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
  });

  assertEqual(res.totalCases, 1);
  assertEqual(res.compliantCases, 0);
  const rec = res.caseRecords[0];
  assert(Number.isFinite(rec.fitness), 'Fitness must be finite');
  assert(!isNaN(rec.fitness), 'Fitness must not be NaN');
  assert(rec.fitness >= 0.0 && rec.fitness <= 1.0, `Fitness ${rec.fitness} in [0, 1]`);
  assert(rec.missingTokens >= 1000);
  assertEqual(rec.deviations.filter((d) => d.type === 'unmapped_activity').length, 1000);
  assertEqual(rec.deviations.filter((d) => d.type === 'missing_token').length, 1);
  assertEqual(rec.deviations.filter((d) => d.type === 'remaining_token').length, 1);
  assertEqual(rec.deviations.length, 1002);
});

// =============================================================================
// Suite 8: Licensing, Attribution & Guardrails Invariants
// =============================================================================

test(SUITE_INVARIANTS, 'T5.BPMN.8.1 - Invariant check: hideAttribution: true is strictly absent across src/', () => {
  const srcDir = path.resolve(process.cwd(), 'src');

  function scanDir(dir: string): string[] {
    const violations: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        violations.push(...scanDir(fullPath));
      } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        if (/hideAttribution\s*:\s*true/i.test(content)) {
          violations.push(fullPath);
        }
      }
    }
    return violations;
  }

  const foundViolations = scanDir(srcDir);
  assertEqual(
    foundViolations.length,
    0,
    `AGENTS.md guardrail violation: hideAttribution: true found in files: ${foundViolations.join(', ')}`
  );
});

test(SUITE_INVARIANTS, 'T5.BPMN.8.2 - Invariant check: Median Duration prioritized over Mean Duration in transition timing', () => {
  const elkLayoutPath = path.resolve(process.cwd(), 'src/utils/elkLayout.ts');
  const elkContent = fs.readFileSync(elkLayoutPath, 'utf-8');
  assert(
    elkContent.includes('medianDurationSeconds'),
    'elkLayout.ts must expose medianDurationSeconds on TransitionEdgeData'
  );

  const edgeComponentPath = path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx');
  const edgeContent = fs.readFileSync(edgeComponentPath, 'utf-8');
  assert(
    edgeContent.includes('medianDurationSeconds'),
    'CustomTransitionEdge.tsx must prioritize median duration'
  );
});

test(SUITE_INVARIANTS, 'T5.BPMN.8.3 - Invariant check: All dependencies in package.json use permissive open-source licenses', () => {
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

  const allowedDependencies = [
    '@tailwindcss/vite',
    '@tauri-apps/api',
    '@xyflow/react',
    'clsx',
    'elkjs',
    'lucide-react',
    'react',
    'react-dom',
    'tailwind-merge',
    'tailwindcss',
  ];

  for (const dep of Object.keys(pkg.dependencies || {})) {
    assert(
      allowedDependencies.includes(dep),
      `Dependency '${dep}' must be on the verified permissive open-source whitelist`
    );
  }
});
