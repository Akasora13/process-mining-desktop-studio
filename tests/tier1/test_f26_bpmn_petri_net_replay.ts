/**
 * Tier 1 - Feature 26: Full BPMN 2.0 XML Ingestion & Petri Net Alignment Engine (Backlog Item #3)
 *
 * Comprehensive empirical test suite covering all 15 core features:
 * - F1: BPMN 2.0 XML parsing with prefix-agnostic matching (`bpmn:process`, `definitions`, `process`).
 * - F2: Gateway direction resolution (`split` vs `join` for AND and XOR).
 * - F3: WorkFlow Net synthesis ($P, T, F, m_0, m_f$) with start/end places and silent tau transitions.
 * - F4: Golden Variant Petri net synthesis from trace activity sequences.
 * - F5: Token-based replay tracking produced, consumed, missing, and remaining tokens.
 * - F6: Rozinat & van der Aalst (2008) fitness formula $f = 0.5(1-m/c) + 0.5(1-r/p)$ with finite clamping.
 * - F7: Parallelism invariance guarantee: interleaved concurrent traces achieve 100% fitness with $m=0, r=0$.
 * - F8: Exclusive Gateway choice replay: both compliant XOR branches fire with 100% fitness ($m=0, r=0$).
 * - F9: Structural deviation detection: non-conforming transitions correctly recorded in `deviatingEdges`.
 * - F10: Concurrency matrix extraction: concurrent pairs detected under parallel AND-gateways.
 * - F11: Sample banking loan BPMN model ingestion matching `loan_application.csv`.
 * - F12: 3-Way reference selector switching (Rule Builder, Golden Variant, BPMN XML).
 * - F13: Zero-baseline clean slate unblocking when `rules.length === 0` under Golden Variant or BPMN reference.
 * - F14: Canvas transition edge data mapping (`isDeviating`, `deviationCaseCount`, `isParallel`).
 * - F15: Multi-particle simulation token splitting across concurrent branches.
 */

import fs from 'node:fs';
import path from 'node:path';
import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  parseBpmnModel,
  evaluateBpmnConformance,
  evaluateGoldenVariantConformance,
  loadSampleBpmnModel,
} from '../../src/services/bpmnService.js';
import type {
  BpmnReplayResult,
  ReferenceModelType,
} from '../../src/types/bpmn.js';
import type { TransitionEdgeData } from '../../src/utils/elkLayout.js';
import { enrichConcurrentSimulationTokens } from '../../src/utils/simulationEngine.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_F1 = 'Tier 1 - Feature 26.1: BPMN 2.0 XML Parsing with Prefix-Agnostic Matching';
const SUITE_F2 = 'Tier 1 - Feature 26.2: Gateway Direction Resolution (Split vs Join)';
const SUITE_F3 = 'Tier 1 - Feature 26.3: WorkFlow Net Synthesis (P, T, F, m0, mf)';
const SUITE_F4 = 'Tier 1 - Feature 26.4: Golden Variant Petri Net Synthesis';
const SUITE_F5 = 'Tier 1 - Feature 26.5: Token-Based Replay Engine Token Accounting';
const SUITE_F6 = 'Tier 1 - Feature 26.6: Rozinat & van der Aalst (2008) Fitness Formulation';
const SUITE_F7 = 'Tier 1 - Feature 26.7: Parallelism Invariance Guarantee';
const SUITE_F8 = 'Tier 1 - Feature 26.8: Exclusive Gateway Choice Replay';
const SUITE_F9 = 'Tier 1 - Feature 26.9: Structural Deviation Detection & Edge Mapping';
const SUITE_F10 = 'Tier 1 - Feature 26.10: Concurrency Matrix Extraction';
const SUITE_F11 = 'Tier 1 - Feature 26.11: Sample Banking Loan BPMN Model Ingestion';
const SUITE_F12 = 'Tier 1 - Feature 26.12: 3-Way Reference Selector State Switching';
const SUITE_F13 = 'Tier 1 - Feature 26.13: Zero-Baseline Clean Slate Unblocking';
const SUITE_F14 = 'Tier 1 - Feature 26.14: Canvas Transition Edge Data Mapping';
const SUITE_F15 = 'Tier 1 - Feature 26.15: Multi-Particle Simulation Token Splitting';



// =============================================================================
// F1: BPMN 2.0 XML Parsing with Prefix-Agnostic Matching
// =============================================================================

test(SUITE_F1, 'T1.26.1.1 - Parses standard BPMN with bpmn: prefix', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Definitions_1">
    <bpmn:process id="Process_Order" name="Order Processing">
      <bpmn:startEvent id="Start_1" name="Order Placed"/>
      <bpmn:sequenceFlow id="F1" sourceRef="Start_1" targetRef="Task_Review"/>
      <bpmn:task id="Task_Review" name="Review Order"/>
      <bpmn:sequenceFlow id="F2" sourceRef="Task_Review" targetRef="End_1"/>
      <bpmn:endEvent id="End_1" name="Order Completed"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const result = await parseBpmnModel(xml);
  assertEqual(result.processId, 'Process_Order');
  assertEqual(result.processName, 'Order Processing');
  assertEqual(result.tasks.length, 1);
  assertEqual(result.tasks[0], 'Review Order');
  assertEqual(result.sequenceFlowsCount, 2);
  assert(result.placesCount >= 3, `Expected at least 3 places, got ${result.placesCount}`);
  assert(result.transitionsCount >= 3, `Expected at least 3 transitions, got ${result.transitionsCount}`);
});

test(SUITE_F1, 'T1.26.1.2 - Parses bpmn2: namespace prefix commonly used by Signavio', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Signavio">
    <bpmn2:process id="Process_Signavio" name="Signavio Invoice Flow">
      <bpmn2:startEvent id="s1" name="Receive Invoice"/>
      <bpmn2:sequenceFlow id="flow1" sourceRef="s1" targetRef="userTask1"/>
      <bpmn2:userTask id="userTask1" name="Validate Invoice"/>
      <bpmn2:sequenceFlow id="flow2" sourceRef="userTask1" targetRef="serviceTask1"/>
      <bpmn2:serviceTask id="serviceTask1" name="Post to ERP"/>
      <bpmn2:sequenceFlow id="flow3" sourceRef="serviceTask1" targetRef="e1"/>
      <bpmn2:endEvent id="e1" name="Invoice Paid"/>
    </bpmn2:process>
  </bpmn2:definitions>`;

  const result = await parseBpmnModel(xml);
  assertEqual(result.processId, 'Process_Signavio');
  assertEqual(result.processName, 'Signavio Invoice Flow');
  assertEqual(result.tasks.length, 2);
  assert(result.tasks.includes('Validate Invoice'));
  assert(result.tasks.includes('Post to ERP'));
  assertEqual(result.sequenceFlowsCount, 3);
});

test(SUITE_F1, 'T1.26.1.3 - Parses default namespace without prefix (unprefixed tags)', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_NoPrefix">
    <process id="Proc_Simple" name="Simple Plain Flow">
      <startEvent id="st" name="Start"/>
      <sequenceFlow id="sf1" sourceRef="st" targetRef="tk1"/>
      <task id="tk1" name="Perform Action"/>
      <sequenceFlow id="sf2" sourceRef="tk1" targetRef="en"/>
      <endEvent id="en" name="End"/>
    </process>
  </definitions>`;

  const result = await parseBpmnModel(xml);
  assertEqual(result.processId, 'Proc_Simple');
  assertEqual(result.processName, 'Simple Plain Flow');
  assertEqual(result.tasks.length, 1);
  assertEqual(result.tasks[0], 'Perform Action');
  assertEqual(result.sequenceFlowsCount, 2);
});

test(SUITE_F1, 'T1.26.1.4 - Unescapes XML entities in activity and process names', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Entities" name="KYC &amp; AML Check &lt;Internal&gt;">
      <bpmn:startEvent id="s1" name="Start"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s1" targetRef="t1"/>
      <bpmn:task id="t1" name="Check &quot;Blacklist&quot; &amp; &apos;PEP&apos;"/>
      <bpmn:sequenceFlow id="f2" sourceRef="t1" targetRef="e1"/>
      <bpmn:endEvent id="e1" name="End"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const result = await parseBpmnModel(xml);
  assertEqual(result.processName, 'KYC & AML Check <Internal>');
  assertEqual(result.tasks[0], 'Check "Blacklist" & \'PEP\'');
});

// =============================================================================
// F2: Gateway Direction Resolution (Split vs Join)
// =============================================================================

test(SUITE_F2, 'T1.26.2.1 - Resolves explicit gatewayDirection attribute (Diverging -> split, Converging -> join)', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_GW" name="Gateway Explicit Flow">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="gw_split"/>
      <bpmn:parallelGateway id="gw_split" name="AND Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="f2" sourceRef="gw_split" targetRef="tA"/>
      <bpmn:sequenceFlow id="f3" sourceRef="gw_split" targetRef="tB"/>
      <bpmn:task id="tA" name="Task A"/>
      <bpmn:task id="tB" name="Task B"/>
      <bpmn:sequenceFlow id="f4" sourceRef="tA" targetRef="gw_join"/>
      <bpmn:sequenceFlow id="f5" sourceRef="tB" targetRef="gw_join"/>
      <bpmn:parallelGateway id="gw_join" name="AND Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="f6" sourceRef="gw_join" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const result = await parseBpmnModel(xml);
  assertEqual(result.gateways.length, 2);

  const splitGw = result.gateways.find((g) => g.id === 'gw_split');
  assert(splitGw !== undefined, 'Split gateway must be present');
  assertEqual(splitGw!.gatewayType, 'parallel');
  assertEqual(splitGw!.direction, 'split');
  assertEqual(splitGw!.incomingCount, 1);
  assertEqual(splitGw!.outgoingCount, 2);

  const joinGw = result.gateways.find((g) => g.id === 'gw_join');
  assert(joinGw !== undefined, 'Join gateway must be present');
  assertEqual(joinGw!.gatewayType, 'parallel');
  assertEqual(joinGw!.direction, 'join');
  assertEqual(joinGw!.incomingCount, 2);
  assertEqual(joinGw!.outgoingCount, 1);
});

test(SUITE_F2, 'T1.26.2.2 - Resolves implicit gateway direction from topological degree when attribute omitted', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Implicit" name="Implicit Degree Gateways">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="xor1"/>
      <bpmn:exclusiveGateway id="xor1" name="Choice Split"/> <!-- 1 incoming, 2 outgoing -->
      <bpmn:sequenceFlow id="f2" sourceRef="xor1" targetRef="t1"/>
      <bpmn:sequenceFlow id="f3" sourceRef="xor1" targetRef="t2"/>
      <bpmn:task id="t1" name="Option 1"/>
      <bpmn:task id="t2" name="Option 2"/>
      <bpmn:sequenceFlow id="f4" sourceRef="t1" targetRef="xor2"/>
      <bpmn:sequenceFlow id="f5" sourceRef="t2" targetRef="xor2"/>
      <bpmn:exclusiveGateway id="xor2" name="Choice Join"/> <!-- 2 incoming, 1 outgoing -->
      <bpmn:sequenceFlow id="f6" sourceRef="xor2" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const result = await parseBpmnModel(xml);
  const xorSplit = result.gateways.find((g) => g.id === 'xor1');
  const xorJoin = result.gateways.find((g) => g.id === 'xor2');

  assert(xorSplit !== undefined);
  assertEqual(xorSplit!.gatewayType, 'exclusive');
  assertEqual(xorSplit!.direction, 'split');

  assert(xorJoin !== undefined);
  assertEqual(xorJoin!.gatewayType, 'exclusive');
  assertEqual(xorJoin!.direction, 'join');
});

// =============================================================================
// F3: WorkFlow Net Synthesis (P, T, F, m0, mf)
// =============================================================================

test(SUITE_F3, 'T1.26.3.1 - Synthesizes formal WorkFlow Net with p_start, p_end, and silent tau transitions', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_WNet" name="WorkFlow Net Test">
      <bpmn:startEvent id="Start_A"/>
      <bpmn:sequenceFlow id="flow_1" sourceRef="Start_A" targetRef="Task_A"/>
      <bpmn:task id="Task_A" name="Process Step"/>
      <bpmn:sequenceFlow id="flow_2" sourceRef="Task_A" targetRef="End_A"/>
      <bpmn:endEvent id="End_A"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const parsed = await parseBpmnModel(xml);
  // In our WorkFlow Net construction:
  // Places = p_start, p_end, plus 1 place per sequence flow (p_flow_flow_1, p_flow_flow_2) = 4 places
  assertEqual(parsed.placesCount, 4);
  // Transitions = tau_start_0_Start_A, t_task_Task_A, tau_end_0_End_A_flow_2 = 3 transitions
  assertEqual(parsed.transitionsCount, 3);
});

// =============================================================================
// F4: Golden Variant Petri Net Synthesis
// =============================================================================

test(SUITE_F4, 'T1.26.4.1 - Synthesizes linear reference Petri Net from variant activity sequence', async () => {
  const goldenActivities = [
    'Register Claim',
    'Assess Damage',
    'Authorize Payout',
    'Disburse Funds',
  ];

  const csv = `case_id,activity,timestamp
C-10,Register Claim,2026-09-01 08:00:00
C-10,Assess Damage,2026-09-01 09:00:00
C-10,Authorize Payout,2026-09-01 10:00:00
C-10,Disburse Funds,2026-09-01 11:00:00
C-11,Register Claim,2026-09-01 08:30:00
C-11,Assess Damage,2026-09-01 09:30:00
C-11,Disburse Funds,2026-09-01 10:30:00`; // C-11 skipped Authorize Payout

  const result: BpmnReplayResult = await evaluateGoldenVariantConformance({
    csvContent: csv,
    variantActivities: goldenActivities,
  });

  assertEqual(result.referenceType, 'golden_variant');
  assertEqual(result.referenceName, 'Golden Variant (4 steps)');
  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);

  const c10 = result.caseRecords.find((c) => c.caseId === 'C-10');
  assert(c10 !== undefined);
  assertEqual(c10!.isCompliant, true);
  assertEqual(c10!.fitness, 1.0);
  assertEqual(c10!.missingTokens, 0);
  assertEqual(c10!.remainingTokens, 0);

  const c11 = result.caseRecords.find((c) => c.caseId === 'C-11');
  assert(c11 !== undefined);
  assertEqual(c11!.isCompliant, false);
  assert(c11!.missingTokens > 0, 'C-11 must have missing tokens due to skipped step');
  assert(c11!.fitness < 1.0);
});

// =============================================================================
// F5: Token-Based Replay Engine Token Accounting
// =============================================================================

test(SUITE_F5, 'T1.26.5.1 - Token accounting verifies produced, consumed, missing, and remaining invariants', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="P_Seq" name="Strict Sequence">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t1"/>
      <bpmn:task id="t1" name="Step 1"/>
      <bpmn:sequenceFlow id="f2" sourceRef="t1" targetRef="t2"/>
      <bpmn:task id="t2" name="Step 2"/>
      <bpmn:sequenceFlow id="f3" sourceRef="t2" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // Fully compliant case:
  // p_start starts with 1 token (produced=1)
  // tau_start: consumes 1 from p_start (consumed=1), produces 1 into p_flow_f1 (produced=2)
  // Step 1: consumes 1 from p_flow_f1 (consumed=2), produces 1 into p_flow_f2 (produced=3)
  // Step 2: consumes 1 from p_flow_f2 (consumed=3), produces 1 into p_flow_f3 (produced=4)
  // tau_end: consumes 1 from p_flow_f3 (consumed=4), produces 1 into p_end (produced=5)
  // sink check: consumes 1 from p_end (consumed=5)
  // Produced = 5, Consumed = 5, Missing = 0, Remaining = 0
  const csv = `case_id,activity,timestamp
CASE-1,Step 1,2026-09-01 08:00:00
CASE-1,Step 2,2026-09-01 08:15:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  const rec = result.caseRecords[0];
  assertEqual(rec.isCompliant, true);
  assertEqual(rec.producedTokens, 5);
  assertEqual(rec.consumedTokens, 5);
  assertEqual(rec.missingTokens, 0);
  assertEqual(rec.remainingTokens, 0);
  assertEqual(rec.fitness, 1.0);
  assertEqual(rec.fitnessScore, 100.0);
});

// =============================================================================
// F6: Rozinat & van der Aalst (2008) Fitness Formulation
// =============================================================================

test(SUITE_F6, 'T1.26.6.1 - Rozinat & van der Aalst (2008) formula f = 0.5(1-m/c) + 0.5(1-r/p) matches manual calculation', async () => {
  // Let us verify a trace with known missing & remaining tokens
  // Sequential model: A -> B -> C -> D
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="P_Math" name="Math Fitness Test">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="tA"/>
      <bpmn:task id="tA" name="A"/>
      <bpmn:sequenceFlow id="f2" sourceRef="tA" targetRef="tB"/>
      <bpmn:task id="tB" name="B"/>
      <bpmn:sequenceFlow id="f3" sourceRef="tB" targetRef="tC"/>
      <bpmn:task id="tC" name="C"/>
      <bpmn:sequenceFlow id="f4" sourceRef="tC" targetRef="tD"/>
      <bpmn:task id="tD" name="D"/>
      <bpmn:sequenceFlow id="f5" sourceRef="tD" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // Case with skip: A -> C -> D (skipped B)
  // A fires: marking at p_flow_f2.
  // C fires: needs token at p_flow_f3. Since missing, missing += 1, consumed += 1. Produces token at p_flow_f4.
  // D fires: consumes from p_flow_f4, produces into p_flow_f5.
  // tau_end fires into sink, sink consumed.
  // Stranded token: token at p_flow_f2 remained unconsumed (remaining = 1).
  const csv = `case_id,activity,timestamp
SKIP_CASE,A,2026-09-01 08:00:00
SKIP_CASE,C,2026-09-01 08:10:00
SKIP_CASE,D,2026-09-01 08:20:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  const rec = result.caseRecords[0];
  const m = rec.missingTokens;
  const c = rec.consumedTokens;
  const r = rec.remainingTokens;
  const p = rec.producedTokens;

  const expectedFitness = 0.5 * (1 - m / c) + 0.5 * (1 - r / p);
  const clampedExpected = Math.max(0, Math.min(1, expectedFitness));

  assertRoughlyEqual(rec.fitness, clampedExpected, 0.0001, 'Fitness must exactly match Rozinat & van der Aalst formula');
  assertEqual(rec.fitnessScore, Math.round(clampedExpected * 1000) / 10);
  assert(rec.fitness < 1.0, 'Skipped activity must penalize fitness');
});

// =============================================================================
// F7: Parallelism Invariance Guarantee
// =============================================================================

test(SUITE_F7, 'T1.26.7.1 - Parallelism invariance guarantee: interleaved concurrent traces achieve 100% fitness with m=0, r=0', async () => {
  // Parallel diamond model: Submit -> { VerifyDocs || CheckCredit } -> Approve
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Parallel" name="Parallel Diamond Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="tSubmit"/>
      <bpmn:task id="tSubmit" name="Submit Application"/>
      <bpmn:sequenceFlow id="f2" sourceRef="tSubmit" targetRef="andSplit"/>
      <bpmn:parallelGateway id="andSplit" name="Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="f3" sourceRef="andSplit" targetRef="tDocs"/>
      <bpmn:sequenceFlow id="f4" sourceRef="andSplit" targetRef="tCredit"/>
      <bpmn:task id="tDocs" name="Verify Documents"/>
      <bpmn:task id="tCredit" name="Check Credit"/>
      <bpmn:sequenceFlow id="f5" sourceRef="tDocs" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="f6" sourceRef="tCredit" targetRef="andJoin"/>
      <bpmn:parallelGateway id="andJoin" name="Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="f7" sourceRef="andJoin" targetRef="tApprove"/>
      <bpmn:task id="tApprove" name="Approve Application"/>
      <bpmn:sequenceFlow id="f8" sourceRef="tApprove" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // In DFG, having both interleavings creates a false cycle VerifyDocs <-> CheckCredit
  // Petri Net token replay MUST evaluate BOTH cases with 100% fitness, m=0, r=0
  const csv = `case_id,activity,timestamp
ORDER_1,Submit Application,2026-09-01 08:00:00
ORDER_1,Verify Documents,2026-09-01 08:10:00
ORDER_1,Check Credit,2026-09-01 08:15:00
ORDER_1,Approve Application,2026-09-01 08:30:00
ORDER_2,Submit Application,2026-09-01 09:00:00
ORDER_2,Check Credit,2026-09-01 09:10:00
ORDER_2,Verify Documents,2026-09-01 09:15:00
ORDER_2,Approve Application,2026-09-01 09:30:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 2);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.overallFitness, 1.0);
  assertEqual(result.overallFitnessScore, 100.0);
  assertEqual(result.totalMissingTokens, 0);
  assertEqual(result.totalRemainingTokens, 0);

  for (const c of result.caseRecords) {
    assertEqual(c.isCompliant, true);
    assertEqual(c.fitness, 1.0);
    assertEqual(c.missingTokens, 0);
    assertEqual(c.remainingTokens, 0);
    assertEqual(c.deviations.length, 0);
  }
});

// =============================================================================
// F8: Exclusive Gateway Choice Replay
// =============================================================================

test(SUITE_F8, 'T1.26.8.1 - Exclusive gateway choice replay: both compliant XOR branches fire with 100% fitness', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_XOR" name="Exclusive Choice Flow">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="tReview"/>
      <bpmn:task id="tReview" name="Review Claim"/>
      <bpmn:sequenceFlow id="f2" sourceRef="tReview" targetRef="xorSplit"/>
      <bpmn:exclusiveGateway id="xorSplit" name="Decision Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="f3" sourceRef="xorSplit" targetRef="tApprove"/>
      <bpmn:sequenceFlow id="f4" sourceRef="xorSplit" targetRef="tReject"/>
      <bpmn:task id="tApprove" name="Approve Claim"/>
      <bpmn:task id="tReject" name="Reject Claim"/>
      <bpmn:sequenceFlow id="f5" sourceRef="tApprove" targetRef="xorJoin"/>
      <bpmn:sequenceFlow id="f6" sourceRef="tReject" targetRef="xorJoin"/>
      <bpmn:exclusiveGateway id="xorJoin" name="Decision Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="f7" sourceRef="xorJoin" targetRef="tNotify"/>
      <bpmn:task id="tNotify" name="Notify Customer"/>
      <bpmn:sequenceFlow id="f8" sourceRef="tNotify" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const csv = `case_id,activity,timestamp
CASE_APP,Review Claim,2026-09-01 08:00:00
CASE_APP,Approve Claim,2026-09-01 08:15:00
CASE_APP,Notify Customer,2026-09-01 08:30:00
CASE_REJ,Review Claim,2026-09-01 09:00:00
CASE_REJ,Reject Claim,2026-09-01 09:15:00
CASE_REJ,Notify Customer,2026-09-01 09:30:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 2);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.totalMissingTokens, 0);
  assertEqual(result.totalRemainingTokens, 0);

  const appCase = result.caseRecords.find((c) => c.caseId === 'CASE_APP');
  const rejCase = result.caseRecords.find((c) => c.caseId === 'CASE_REJ');

  assert(appCase !== undefined && appCase.isCompliant && appCase.fitness === 1.0);
  assert(rejCase !== undefined && rejCase.isCompliant && rejCase.fitness === 1.0);
});

test(SUITE_F8, 'T1.26.8.2 - Multi-incoming task loop-back evaluates as XOR-join and XOR-split with 100% fitness', async () => {
  // Model with loopback without gateways:
  // s -> Submit -> Verify -> Review
  // Review -> Approve -> End
  // Review -> RequestDocs -> Verify (loop back to Verify)
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Loop" name="Loopback Rework Process">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f_s" sourceRef="s" targetRef="tSubmit"/>
      <bpmn:task id="tSubmit" name="Submit Application"/>
      <bpmn:sequenceFlow id="f_sub_ver" sourceRef="tSubmit" targetRef="tVerify"/>
      <bpmn:task id="tVerify" name="Verify Documents"/>
      <bpmn:sequenceFlow id="f_ver_rev" sourceRef="tVerify" targetRef="tReview"/>
      <bpmn:task id="tReview" name="Review Application"/>
      <bpmn:sequenceFlow id="f_rev_app" sourceRef="tReview" targetRef="tApprove"/>
      <bpmn:task id="tApprove" name="Approve Application"/>
      <bpmn:sequenceFlow id="f_app_e" sourceRef="tApprove" targetRef="e"/>
      <bpmn:endEvent id="e"/>
      <!-- Loopback branch -->
      <bpmn:sequenceFlow id="f_rev_req" sourceRef="tReview" targetRef="tReqDocs"/>
      <bpmn:task id="tReqDocs" name="Request Additional Documents"/>
      <bpmn:sequenceFlow id="f_req_ver" sourceRef="tReqDocs" targetRef="tVerify"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const csv = `case_id,activity,timestamp
CASE_HAPPY,Submit Application,2026-09-01 08:00:00
CASE_HAPPY,Verify Documents,2026-09-01 08:10:00
CASE_HAPPY,Review Application,2026-09-01 08:20:00
CASE_HAPPY,Approve Application,2026-09-01 08:30:00
CASE_REWORK,Submit Application,2026-09-01 09:00:00
CASE_REWORK,Verify Documents,2026-09-01 09:10:00
CASE_REWORK,Review Application,2026-09-01 09:20:00
CASE_REWORK,Request Additional Documents,2026-09-01 09:30:00
CASE_REWORK,Verify Documents,2026-09-01 09:40:00
CASE_REWORK,Review Application,2026-09-01 09:50:00
CASE_REWORK,Approve Application,2026-09-01 10:00:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 2);
  assertEqual(result.nonCompliantCases, 0);
  assertEqual(result.totalMissingTokens, 0);
  assertEqual(result.totalRemainingTokens, 0);

  const happyCase = result.caseRecords.find((c) => c.caseId === 'CASE_HAPPY');
  const reworkCase = result.caseRecords.find((c) => c.caseId === 'CASE_REWORK');

  assert(happyCase !== undefined && happyCase.isCompliant && happyCase.fitness === 1.0);
  assert(reworkCase !== undefined && reworkCase.isCompliant && reworkCase.fitness === 1.0);
  assertEqual(reworkCase!.deviations.length, 0);
});

// =============================================================================
// F9: Structural Deviation Detection & Edge Mapping
// =============================================================================

test(SUITE_F9, 'T1.26.9.1 - Non-conforming transitions recorded in deviatingEdges with case counts and sample IDs', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_Seq" name="Sequential Audit Flow">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="tA"/>
      <bpmn:task id="tA" name="Intake"/>
      <bpmn:sequenceFlow id="f2" sourceRef="tA" targetRef="tB"/>
      <bpmn:task id="tB" name="Triage"/>
      <bpmn:sequenceFlow id="f3" sourceRef="tB" targetRef="tC"/>
      <bpmn:task id="tC" name="Resolution"/>
      <bpmn:sequenceFlow id="f4" sourceRef="tC" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // Trace with skip: Intake -> Resolution (skipped Triage)
  const csv = `case_id,activity,timestamp
DEV-01,Intake,2026-09-01 08:00:00
DEV-01,Resolution,2026-09-01 08:30:00
DEV-02,Intake,2026-09-01 09:00:00
DEV-02,Resolution,2026-09-01 09:30:00
DEV-03,Intake,2026-09-01 10:00:00
DEV-03,Ghost Step,2026-09-01 10:15:00
DEV-03,Resolution,2026-09-01 10:30:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  assertEqual(result.totalCases, 3);
  assertEqual(result.nonCompliantCases, 3);
  assert(result.deviatingEdges.length > 0, 'Deviating edges must be populated');

  // Intake -> Resolution was observed in DEV-01 and DEV-02
  const intakeResEdge = result.deviatingEdges.find(
    (e) => e.source === 'Intake' && e.target === 'Resolution'
  );
  assert(intakeResEdge !== undefined, 'Intake -> Resolution deviating edge must exist');
  assertEqual(intakeResEdge!.caseCount, 2);
  assert(intakeResEdge!.sampleCaseIds.includes('DEV-01'));
  assert(intakeResEdge!.sampleCaseIds.includes('DEV-02'));

  // DEV-03 had unmapped activity 'Ghost Step'
  const dev3 = result.caseRecords.find((c) => c.caseId === 'DEV-03');
  assert(dev3 !== undefined);
  const unmapped = dev3!.deviations.find((d) => d.type === 'unmapped_activity');
  assert(unmapped !== undefined, 'Must record unmapped_activity deviation');
  assertEqual(unmapped!.activity, 'Ghost Step');
});

// =============================================================================
// F10: Concurrency Matrix Extraction
// =============================================================================

test(SUITE_F10, 'T1.26.10.1 - Extracts concurrent activity pairs under parallel AND-gateways', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="Proc_AND_3Way" name="3-Way Concurrency Model">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="t0"/>
      <bpmn:task id="t0" name="Start Task"/>
      <bpmn:sequenceFlow id="f1" sourceRef="t0" targetRef="gw_split"/>
      <bpmn:parallelGateway id="gw_split" name="Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fA" sourceRef="gw_split" targetRef="tA"/>
      <bpmn:sequenceFlow id="fB" sourceRef="gw_split" targetRef="tB"/>
      <bpmn:sequenceFlow id="fC" sourceRef="gw_split" targetRef="tC"/>
      <bpmn:task id="tA" name="Alpha"/>
      <bpmn:task id="tB" name="Beta"/>
      <bpmn:task id="tC" name="Gamma"/>
      <bpmn:sequenceFlow id="fA2" sourceRef="tA" targetRef="gw_join"/>
      <bpmn:sequenceFlow id="fB2" sourceRef="tB" targetRef="gw_join"/>
      <bpmn:sequenceFlow id="fC2" sourceRef="tC" targetRef="gw_join"/>
      <bpmn:parallelGateway id="gw_join" name="Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="gw_join" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  const parsed = await parseBpmnModel(xml);
  // Combinations among {Alpha, Beta, Gamma} = 3 pairs: (Alpha, Beta), (Alpha, Gamma), (Beta, Gamma)
  assertEqual(parsed.concurrencyPairs.length, 3);
  assertEqual(parsed.concurrencyPairs[0].activityA, 'Alpha');
  assertEqual(parsed.concurrencyPairs[0].activityB, 'Beta');
  assertEqual(parsed.concurrencyPairs[1].activityA, 'Alpha');
  assertEqual(parsed.concurrencyPairs[1].activityB, 'Gamma');
  assertEqual(parsed.concurrencyPairs[2].activityA, 'Beta');
  assertEqual(parsed.concurrencyPairs[2].activityB, 'Gamma');
});

// =============================================================================
// F11: Sample Banking Loan BPMN Model Ingestion
// =============================================================================

test(SUITE_F11, 'T1.26.11.1 - Ingests sample banking loan BPMN model and replays loan_application.csv dataset', async () => {
  const sampleXml = await loadSampleBpmnModel();
  assert(sampleXml.length > 0, 'Sample BPMN model string must be loaded');

  const parsed = await parseBpmnModel(sampleXml);
  assertEqual(parsed.processId, 'LoanApplicationProcess');
  assertEqual(parsed.tasks.length, 9);
  assertEqual(parsed.gateways.length, 2);

  // Concurrency pair Verify Identity & Documents || Check Credit Score
  assertEqual(parsed.concurrencyPairs.length, 1);
  assertEqual(parsed.concurrencyPairs[0].activityA, 'Check Credit Score');
  assertEqual(parsed.concurrencyPairs[0].activityB, 'Verify Identity & Documents');

  // Read actual loan_application.csv from disk
  const csvPath = path.resolve(process.cwd(), 'src-tauri/sample_data/loan_application.csv');
  const csvContent = fs.readFileSync(csvPath, 'utf-8');

  const replayResult = await evaluateBpmnConformance({
    csvContent,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    bpmnXml: sampleXml,
  });

  assertEqual(replayResult.totalCases, 15);
  // Compliant cases (such as CASE-101, CASE-102, CASE-104, CASE-105) conform 100%
  const case101 = replayResult.caseRecords.find((c) => c.caseId === 'CASE-101');
  assert(case101 !== undefined);
  assertEqual(case101!.isCompliant, true);
  assertEqual(case101!.fitness, 1.0);

  // Non-compliant case CASE-103 has Customer Declined Offer and Cancel Application
  const case103 = replayResult.caseRecords.find((c) => c.caseId === 'CASE-103');
  assert(case103 !== undefined);
  assertEqual(case103!.isCompliant, false);
  assert(case103!.fitness < 1.0);
  assert(case103!.deviations.some((d) => d.activity === 'Customer Declined Offer'));
});

// =============================================================================
// F12: 3-Way Reference Selector State Switching
// =============================================================================

test(SUITE_F12, 'T1.26.12.1 - 3-Way reference selector switching adheres to ReferenceModelType contracts', () => {
  const selectorPath = path.resolve(process.cwd(), 'src/components/conformance/ReferenceModelSelector.tsx');
  const selectorContent = fs.readFileSync(selectorPath, 'utf-8');

  // Verify selector contract supports all 3 reference sources
  assert(selectorContent.includes("'rules'"), "Reference selector must support 'rules'");
  assert(selectorContent.includes("'golden_variant'"), "Reference selector must support 'golden_variant'");
  assert(selectorContent.includes("'bpmn'"), "Reference selector must support 'bpmn'");
  assert(selectorContent.includes('SOP Rule'), "Reference selector must provide SOP Rule option");
  assert(selectorContent.includes('Golden Variant'), "Reference selector must provide Golden Variant option");
  assert(selectorContent.includes('BPMN 2.0 XML'), "Reference selector must provide BPMN 2.0 XML option");
});

// =============================================================================
// F13: Zero-Baseline Clean Slate Unblocking
// =============================================================================

test(SUITE_F13, 'T1.26.13.1 - Conformance Studio unblocks dashboard when rules.length === 0 in Golden Variant or BPMN mode', () => {
  const studioPath = path.resolve(process.cwd(), 'src/components/conformance/ConformanceStudio.tsx');
  const studioContent = fs.readFileSync(studioPath, 'utf-8');

  // Verify ZeroBaselineCleanSlate is strictly isolated to referenceType === 'rules'
  assert(
    studioContent.includes("referenceType === 'rules'"),
    "Clean slate must be guarded by rules reference type"
  );
  assert(
    studioContent.includes('ZeroBaselineCleanSlate'),
    "ConformanceStudio must contain ZeroBaselineCleanSlate component"
  );

  // Verify Golden Variant and BPMN unblock BpmnReplayDashboard even when rules array is empty
  assert(
    studioContent.includes("referenceType === 'golden_variant' || referenceType === 'bpmn'"),
    "Golden Variant and BPMN reference types must bypass clean slate"
  );
  assert(
    studioContent.includes('<BpmnReplayDashboard'),
    "Golden Variant and BPMN reference types must render BpmnReplayDashboard"
  );
});

// =============================================================================
// F14: Canvas Transition Edge Data Mapping
// =============================================================================

test(SUITE_F14, 'T1.26.14.1 - TransitionEdgeData correctly reflects isDeviating, deviationCaseCount, and isParallel', () => {
  const normalEdge: TransitionEdgeData = {
    frequency: 10,
    maxFrequency: 20,
    meanDurationSeconds: 60,
    medianDurationSeconds: 50,
    maxDurationSeconds: 100,
    humanMeanDuration: '1m',
    humanMedianDuration: '50s',
    metricMode: 'frequency',
    durationMetric: 'median',
    isDeviating: false,
    isParallel: false,
  };
  assertEqual(normalEdge.isDeviating, false);
  assertEqual(normalEdge.isParallel, false);

  const deviatingEdge: TransitionEdgeData = {
    ...normalEdge,
    isDeviating: true,
    deviationCaseCount: 4,
  };
  assertEqual(deviatingEdge.isDeviating, true);
  assertEqual(deviatingEdge.deviationCaseCount, 4);

  const parallelEdge: TransitionEdgeData = {
    ...normalEdge,
    isParallel: true,
  };
  assertEqual(parallelEdge.isParallel, true);

  // Visual contract assertions in CustomTransitionEdge.tsx
  const edgePath = path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx');
  const edgeContent = fs.readFileSync(edgePath, 'utf-8');

  assert(
    edgeContent.includes("strokeColor = '#ef4444'"),
    "CustomTransitionEdge must set crimson red #ef4444 on deviating edges"
  );
  assert(
    edgeContent.includes("strokeDasharray = '6 4'"),
    "CustomTransitionEdge must set strokeDasharray '6 4' on deviating edges"
  );
  assert(
    edgeContent.includes('⚡ Parallel [AND]'),
    "CustomTransitionEdge must render '⚡ Parallel [AND]' badge on parallel transitions"
  );
  assert(
    edgeContent.includes('⚠️ Deviation (') || edgeContent.includes('⚠️ Deviasi ('),
    "CustomTransitionEdge must render deviation warning badge pill"
  );
});

// =============================================================================
// F15: Multi-Particle Simulation Token Splitting
// =============================================================================

test(SUITE_F15, 'T1.26.15.1 - enrichConcurrentSimulationTokens splits sequential tokens across concurrent branches', () => {
  // Trace: A -> B, then B -> C, then C -> D where B and C are concurrent (B || C)
  // enrichConcurrentSimulationTokens converts this into concurrent parallel branches A -> B and A -> C,
  // then joins B -> D and C -> D, removing the interleaving B -> C token.
  const rawTokens = [
    {
      caseId: 'CASE-01',
      sourceNode: 'Task_Submit',
      targetNode: 'Task_VerifyDocs',
      startTimestamp: 1000,
      endTimestamp: 2000,
      durationSeconds: 1000,
    },
    {
      caseId: 'CASE-01',
      sourceNode: 'Task_VerifyDocs',
      targetNode: 'Task_CheckCredit', // Interleaving artifact between concurrent tasks
      startTimestamp: 2000,
      endTimestamp: 3000,
      durationSeconds: 1000,
    },
    {
      caseId: 'CASE-01',
      sourceNode: 'Task_CheckCredit',
      targetNode: 'Task_AssessRisk',
      startTimestamp: 3000,
      endTimestamp: 4000,
      durationSeconds: 1000,
    },
  ];

  const concurrencyPairs = [
    { activityA: 'Task_CheckCredit', activityB: 'Task_VerifyDocs' },
  ];

  const enriched = enrichConcurrentSimulationTokens(rawTokens, concurrencyPairs);

  // Must not have Task_VerifyDocs -> Task_CheckCredit token
  const interleavingToken = enriched.find(
    (t) => t.sourceNode === 'Task_VerifyDocs' && t.targetNode === 'Task_CheckCredit'
  );
  assertEqual(interleavingToken, undefined, 'Interleaving artifact must be pruned');

  // Must have fork to concurrent branch Task_Submit -> Task_CheckCredit
  const forkToken = enriched.find(
    (t) => t.sourceNode === 'Task_Submit' && t.targetNode === 'Task_CheckCredit'
  );
  assert(forkToken !== undefined, 'Fork token Task_Submit -> Task_CheckCredit must be created');

  // Must have join token Task_VerifyDocs -> Task_AssessRisk
  const joinToken = enriched.find(
    (t) => t.sourceNode === 'Task_VerifyDocs' && t.targetNode === 'Task_AssessRisk'
  );
  assert(joinToken !== undefined, 'Join token Task_VerifyDocs -> Task_AssessRisk must be created');
});
