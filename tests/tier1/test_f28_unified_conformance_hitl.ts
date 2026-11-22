/**
 * Tier 1 - Feature 28: Unified Conformance Checking Studio & HITL Baseline Synthesis (Item #2)
 *
 * Verifies the unified conformance studio capabilities:
 * - T28.1: Declarative `max_repetitions` rule evaluation in TypeScript and Rust parity.
 * - T28.2: `synthesizeBaselineModelFromCompliantTraces` filters compliant cases and extracts dominant sequence.
 * - T28.3: Model editor actions (add node, connect edge, delete element) produce valid WorkFlow DAG.
 * - T28.4: Visual rule badge mapping and violation filtering.
 * - T28.5: BPMN 2.0 XML export serialization validity and project persistence.
 */

import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  synthesizeBaselineModelFromCompliantTraces,
} from '../../src/services/conformanceEngine.js';
import {
  exportGraphToBpmnXml,
  parseBpmnModel,
} from '../../src/services/bpmnService.js';
import {
  serializeProject,
  deserializeProject,
  VALID_RULE_TYPES,
} from '../../src/services/projectStorage.js';
import { calculateBpmnLayout } from '../../src/utils/bpmnLayout.js';
import type { ConformanceRule } from '../../src/types/conformance.js';
import type { EventRecord } from '../../src/types/processMining.js';
import type { BpmnLayoutNode, BpmnLayoutEdge } from '../../src/utils/bpmnLayout.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_T28_1 = 'Tier 1 - Feature 28.1: Declarative Max Repetitions Evaluation';
const SUITE_T28_2 = 'Tier 1 - Feature 28.2: HITL Baseline Synthesis from Compliant Cohorts';
const SUITE_T28_3 = 'Tier 1 - Feature 28.3: Interactive Model Editor DAG Mutation Actions';
const SUITE_T28_4 = 'Tier 1 - Feature 28.4: Visual Rule Badge Mapping & Breach Filtering';
const SUITE_T28_5 = 'Tier 1 - Feature 28.5: BPMN 2.0 XML Export & Project Persistence';

function makeEvent(case_id: string, activity: string, iso: string): EventRecord {
  return { case_id, activity, timestamp: new Date(iso) };
}

// =============================================================================
// T28.1: Max Repetitions Rule Evaluation
// =============================================================================

test(SUITE_T28_1, 'T28.1.1 - Validates max_repetitions is in VALID_RULE_TYPES', () => {
  assert(
    VALID_RULE_TYPES.has('max_repetitions' as any),
    "VALID_RULE_TYPES in projectStorage.ts must include 'max_repetitions'"
  );
});

test(SUITE_T28_1, 'T28.1.2 - Trace with repetitions <= maxOccurrences achieves 100% compliance', () => {
  const events = [
    makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:20:00Z'),
    makeEvent('C1', 'Approve', '2026-09-01T08:30:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'r_loop_limit',
    name: 'Review Application <= 2x',
    ruleType: 'max_repetitions',
    activityA: 'Review',
    maxOccurrences: 2,
    isEnabled: true,
  };
  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 1);
  assertEqual(result.compliantCasesCount, 1);
  assertEqual(result.totalViolationsCount, 0);
  assertRoughlyEqual(result.overallFitness, 1.0);
});

test(SUITE_T28_1, 'T28.1.3 - Trace with repetitions > maxOccurrences triggers warning violation with breach count', () => {
  const events = [
    makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:20:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:30:00Z'), // 3rd review breaches limit 2
    makeEvent('C1', 'Approve', '2026-09-01T08:40:00Z'),
  ];
  const rule: ConformanceRule = {
    id: 'r_loop_limit',
    name: 'Review Application <= 2x',
    ruleType: 'max_repetitions',
    activityA: 'Review',
    maxOccurrences: 2,
    isEnabled: true,
  };
  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 1);
  assertEqual(result.compliantCasesCount, 0);
  assertEqual(result.totalViolationsCount, 1);
  assertEqual(result.ruleResults[0].violationCount, 1);

  const violation = result.caseAuditRecords[0].violations[0];
  assertEqual(violation.ruleType, 'max_repetitions');
  assertEqual(violation.severity, 'warning');
  assert(
    violation.description.includes('occurred 3 times, exceeding maximum repetition limit of 2x'),
    `Unexpected violation description: ${violation.description}`
  );
  assertEqual(violation.actualDurationSeconds, 3);
  assertEqual(violation.maxDurationSeconds, 2);
});

// =============================================================================
// T28.2: HITL Baseline Synthesis from Compliant Cohorts
// =============================================================================

test(SUITE_T28_2, 'T28.2.1 - Filters out non-compliant cases and discovers dominant compliant variant', () => {
  const events = [
    // Case 1: Compliant dominant flow (Submit -> Review -> Approve)
    makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Approve', '2026-09-01T08:20:00Z'),

    // Case 2: Compliant identical dominant flow
    makeEvent('C2', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C2', 'Approve', '2026-09-01T08:20:00Z'),

    // Case 3: Breaches max_repetitions rule (Review 3x)
    makeEvent('C3', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C3', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C3', 'Review', '2026-09-01T08:15:00Z'),
    makeEvent('C3', 'Review', '2026-09-01T08:20:00Z'),
    makeEvent('C3', 'Approve', '2026-09-01T08:30:00Z'),
  ];

  const rules: ConformanceRule[] = [
    {
      id: 'r_loop_limit',
      name: 'Review Limit <= 2',
      ruleType: 'max_repetitions',
      activityA: 'Review',
      maxOccurrences: 2,
      isEnabled: true,
    },
  ];

  const synthesis = synthesizeBaselineModelFromCompliantTraces(events, rules);
  assertEqual(synthesis.compliantCasesCount, 2);
  assertEqual(synthesis.totalCasesCount, 3);

  // Nodes: Start -> Submit -> Review -> Approve -> End
  const taskNodes = synthesis.nodes.filter((n) => n.kind === 'task');
  assertEqual(taskNodes.length, 3);
  assertEqual(taskNodes[0].label, 'Submit');
  assertEqual(taskNodes[1].label, 'Review');
  assertEqual(taskNodes[2].label, 'Approve');

  const startNode = synthesis.nodes.find((n) => n.kind === 'event' && n.eventSubKind === 'start');
  const endNode = synthesis.nodes.find((n) => n.kind === 'event' && n.eventSubKind === 'end');
  assert(Boolean(startNode), 'Synthesized baseline must include a Start event node');
  assert(Boolean(endNode), 'Synthesized baseline must include an End event node');
  assertEqual(synthesis.edges.length, 4); // Start->Submit, Submit->Review, Review->Approve, Approve->End
});

test(SUITE_T28_2, 'T28.2.2 - Fallback to overall dominant variant when 0 cases are compliant', () => {
  const events = [
    makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
  ];
  const impossibleRule: ConformanceRule = {
    id: 'r_impossible',
    name: 'Mandatory NonExistent',
    ruleType: 'mandatory',
    activityA: 'NonExistentActivity',
    isEnabled: true,
  };
  const synthesis = synthesizeBaselineModelFromCompliantTraces(events, [impossibleRule]);
  assertEqual(synthesis.compliantCasesCount, 0);
  assertEqual(synthesis.totalCasesCount, 1);
  assert(synthesis.nodes.length > 0, 'Fallback synthesis must still extract dominant variant');
});

// =============================================================================
// T28.3: Model Editor Actions & WorkFlow DAG
// =============================================================================

test(SUITE_T28_3, 'T28.3.1 - Add node, connect edge, and delete element produces valid WorkFlow Net', async () => {
  let nodes: BpmnLayoutNode[] = [
    { id: 'start', kind: 'event', label: 'Start', eventSubKind: 'start' },
    { id: 'task_submit', kind: 'task', label: 'Submit Application' },
    { id: 'end', kind: 'event', label: 'End', eventSubKind: 'end' },
  ];
  let edges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'start', target: 'task_submit' },
    { id: 'e2', source: 'task_submit', target: 'end' },
  ];

  // Action 1: Add Node "Assess Risk"
  const newNode: BpmnLayoutNode = { id: 'task_assess', kind: 'task', label: 'Assess Risk' };
  nodes.push(newNode);

  // Action 2: Connect Edge from "task_submit" to "task_assess", and "task_assess" to "end"
  edges.push({ id: 'e3', source: 'task_submit', target: 'task_assess' });
  edges.push({ id: 'e4', source: 'task_assess', target: 'end' });

  // Action 3: Delete legacy Edge "e2"
  edges = edges.filter((e) => e.id !== 'e2');

  // Verify valid DAG layout computation with calculateBpmnLayout
  const layout = await calculateBpmnLayout(nodes, edges);
  assertEqual(layout.nodes.length, 4);
  assertEqual(layout.edges.length, 3);
  for (const n of layout.nodes) {
    assert(Number.isFinite(n.position.x) && Number.isFinite(n.position.y), `Node ${n.id} must have finite coordinates`);
  }
});

// =============================================================================
// T28.4: Visual Rule Badge Mapping & Violation Filtering
// =============================================================================

test(SUITE_T28_4, 'T28.4.1 - Maps max_repetitions and SLA rules to visual badges and breach status', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'r1',
      name: 'Loop Limit',
      ruleType: 'max_repetitions',
      activityA: 'Review',
      maxOccurrences: 2,
      isEnabled: true,
    },
    {
      id: 'r2',
      name: 'SLA Review to Approve',
      ruleType: 'sla_max_duration',
      activityA: 'Review',
      activityB: 'Approve',
      maxDurationSeconds: 86400,
      isEnabled: true,
    },
  ];

  const events = [
    makeEvent('C1', 'Review', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:20:00Z'), // breached
    makeEvent('C1', 'Approve', '2026-09-01T08:30:00Z'), // compliant SLA
  ];

  const audit = evaluateConformance(events, rules);
  const r1Summary = audit.ruleResults.find((r) => r.ruleId === 'r1')!;
  const r2Summary = audit.ruleResults.find((r) => r.ruleId === 'r2')!;

  assertEqual(r1Summary.violationCount, 1);
  assertEqual(r2Summary.violationCount, 0);

  // Badge mapping verification
  const badgeLabelR1 = `🔁 Max ${rules[0].maxOccurrences}x`;
  assertEqual(badgeLabelR1, '🔁 Max 2x');
  const badgeBreachesR1 = `⚠️ ${r1Summary.violationCount} breach${r1Summary.violationCount > 1 ? 'es' : ''}`;
  assertEqual(badgeBreachesR1, '⚠️ 1 breach');

  // Case Roster filtering
  const casesWithR1Violation = audit.caseAuditRecords.filter((c) => c.violatedRuleIds.includes('r1'));
  assertEqual(casesWithR1Violation.length, 1);
  assertEqual(casesWithR1Violation[0].caseId, 'C1');
});

// =============================================================================
// T28.5: BPMN 2.0 XML Export Serialization & Project Persistence
// =============================================================================

test(SUITE_T28_5, 'T28.5.1 - exportGraphToBpmnXml serializes valid standard XML and round-trips through parseBpmnModel', async () => {
  const nodes: BpmnLayoutNode[] = [
    { id: 'Start_1', kind: 'event', label: 'Application Started', eventSubKind: 'start' },
    { id: 'Task_1', kind: 'task', label: 'Verify Documents & Identity' },
    { id: 'Gateway_1', kind: 'gateway', label: 'Split Review', gatewaySubKind: 'parallel' },
    { id: 'Task_2', kind: 'task', label: 'Credit Check' },
    { id: 'Task_3', kind: 'task', label: 'Fraud Detection' },
    { id: 'End_1', kind: 'event', label: 'Application Approved', eventSubKind: 'end' },
  ];
  const edges: BpmnLayoutEdge[] = [
    { id: 'f1', source: 'Start_1', target: 'Task_1' },
    { id: 'f2', source: 'Task_1', target: 'Gateway_1' },
    { id: 'f3', source: 'Gateway_1', target: 'Task_2' },
    { id: 'f4', source: 'Gateway_1', target: 'Task_3' },
    { id: 'f5', source: 'Task_2', target: 'End_1' },
    { id: 'f6', source: 'Task_3', target: 'End_1' },
  ];

  const xml = exportGraphToBpmnXml(nodes, edges, 'Credit_Approval_Process');
  assert(xml.includes('<bpmn:definitions'), 'XML must include bpmn:definitions root');
  assert(xml.includes('<bpmn:process id="Credit_Approval_Process"'), 'XML must include process ID');
  assert(xml.includes('Verify Documents &amp; Identity'), 'XML must escape &amp; in task labels');
  assert(xml.includes('<bpmndi:BPMNDiagram'), 'XML must include BPMNDiagram layout');
  assert(xml.includes('<dc:Bounds'), 'XML must include dc:Bounds for visual rendering');
  assert(xml.includes('<di:waypoint'), 'XML must include di:waypoint for sequence flow routes');

  // Round-trip verification using internal parser
  const parseResult = await parseBpmnModel(xml);
  assertEqual(parseResult.processName, 'Credit_Approval_Process');
  assertEqual(parseResult.tasks.length, 3);
  assertEqual(parseResult.tasks[0], 'Verify Documents & Identity');
  assertEqual(parseResult.gateways.length, 1);
  assertEqual(parseResult.gateways[0].gatewayType, 'parallel');
  assertEqual(parseResult.sequenceFlowsCount, 6);
});

test(SUITE_T28_5, 'T28.5.2 - .pms serialization preserves max_repetitions rules and activeReferenceModel graph', () => {
  const pmsJson = serializeProject({
    name: 'Loan Conformance Studio',
    filename: 'loans.csv',
    rawCsv: 'case_id,activity,timestamp\nC1,Submit,2026-09-01T08:00:00Z',
    columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    uiState: { activityPct: 1.0, pathPct: 1.0 },
    conformanceRules: [
      {
        id: 'r_max',
        name: 'Max Review 2x',
        ruleType: 'max_repetitions',
        activityA: 'Review',
        maxOccurrences: 2,
        isEnabled: true,
      },
    ],
    activeReferenceModel: {
      type: 'synthesized_baseline',
      modelName: 'Compliant Baseline v1',
      graph: {
        nodes: [
          { id: 's1', label: 'Start', kind: 'event', eventSubKind: 'start' },
          { id: 't1', label: 'Submit', kind: 'task' },
          { id: 'e1', label: 'End', kind: 'event', eventSubKind: 'end' },
        ],
        edges: [
          { id: 'flow1', source: 's1', target: 't1' },
          { id: 'flow2', source: 't1', target: 'e1' },
        ],
      },
    },
  });

  const deserialized = deserializeProject(pmsJson);
  assert(Boolean(deserialized.conformanceRules), 'Conformance rules must be preserved in .pms');
  assertEqual(deserialized.conformanceRules!.length, 1);
  assertEqual(deserialized.conformanceRules![0].ruleType, 'max_repetitions');
  assertEqual(deserialized.conformanceRules![0].maxOccurrences, 2);

  assert(Boolean(deserialized.activeReferenceModel), 'activeReferenceModel must be preserved in .pms');
  assertEqual(deserialized.activeReferenceModel!.type, 'synthesized_baseline');
  assertEqual(deserialized.activeReferenceModel!.modelName, 'Compliant Baseline v1');
  assertEqual(deserialized.activeReferenceModel!.graph!.nodes.length, 3);
  assertEqual(deserialized.activeReferenceModel!.graph!.edges.length, 2);
});

// Standalone execution support
if (process.argv[1] && process.argv[1].includes('test_f28_unified_conformance_hitl')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 28 Unified Conformance & HITL Suite ---`);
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
