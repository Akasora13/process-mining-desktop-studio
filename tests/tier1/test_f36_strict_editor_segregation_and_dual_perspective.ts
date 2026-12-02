/**
 * Tier 1 - Feature 36: Strict Model Editor Segregation & Dual-Perspective Conformance UI Harmonization
 *
 * Comprehensive empirical test suite covering:
 * - T36.1: Dual-Perspective Analytics (buildDualPerspectiveCaseRecords)
 * - T36.2: Strict Graph Validation Gate (validateEditableModelGraph)
 * - T36.3: Auto-Synthesized Start/End BPMN Compilation & T28.5.1 Parity
 * - T36.4: Strict Mode Segregation, Read-Only Popovers, Verdict UI & Terminology Harmonization
 */

import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  buildDualPerspectiveCaseRecords,
  computeRankedProblemFindings,
  escapeCsvCell,
  extractViolatingDestination,
  summarizeRuleBreachTargets,
} from '../../src/utils/conformanceAnalytics.js';
import {
  validateEditableModelGraph,
  augmentDeviationOverlay,
  calculateBpmnLayout,
} from '../../src/utils/bpmnLayout.js';
import type { BpmnLayoutNode, BpmnLayoutEdge } from '../../src/utils/bpmnLayout.js';
import {
  exportGraphToBpmnXml,
  parseBpmnModel,
  evaluateBpmnConformance,
} from '../../src/services/bpmnService.js';
import { evaluateConformance } from '../../src/services/conformanceEngine.js';
import type {
  ConformanceAuditResult,
  WhitelistedException,
} from '../../src/types/conformance.js';
import type { BpmnReplayResult } from '../../src/types/bpmn.js';
import type { EventRecord } from '../../src/types/processMining.js';
import { NodeRulePopover } from '../../src/components/conformance/NodeRulePopover.js';
import { EdgeRulePopover } from '../../src/components/conformance/EdgeRulePopover.js';
import { CaseAuditRoster } from '../../src/components/conformance/CaseAuditRoster.js';
import { CaseTraceInspectorModal } from '../../src/components/conformance/CaseTraceInspectorModal.js';
import { AuditReportModal } from '../../src/components/conformance/AuditReportModal.js';

const SUITE_T36_1 = 'Tier 1 - Feature 36.1: Dual-Perspective Analytics';
const SUITE_T36_2 = 'Tier 1 - Feature 36.2: Strict Graph Validation Gate';
const SUITE_T36_3 = 'Tier 1 - Feature 36.3: Auto-Synthesized Start/End BPMN Compilation';
const SUITE_T36_4 = 'Tier 1 - Feature 36.4: Strict Mode Segregation & Verdict UI';
const SUITE_T36_5 = 'Tier 1 - Feature 36.5: Violation Destination Extraction & Breach Summary';
const SUITE_T36_6 = 'Tier 1 - Feature 36.6: Off-Baseline Deviation Overlay & Label Layout Resolution';
const SUITE_T36_7 = 'Tier 1 - Feature 36.7: Steady-Conformance Navigation & Actual Breach Target';
const SUITE_T36_8 = 'Tier 1 - Feature 36.8: Badge Clarity, Popover Breakdown & KPI Sync';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeEv(case_id: string, activity: string, iso: string): EventRecord {
  return { case_id, activity, timestamp: iso, resource: 'Analyst_1' };
}

// =============================================================================
// T36.1: Dual-Perspective Analytics (buildDualPerspectiveCaseRecords)
// =============================================================================

test(SUITE_T36_1, 'T36.1.1 - Classifies compliant, alternative_route_sop_compliant, sop_violation, and whitelisted cases', () => {
  const events: EventRecord[] = [
    makeEv('C_COMPLIANT', 'Submit', '2026-10-01T09:00:00Z'),
    makeEv('C_COMPLIANT', 'Approve', '2026-10-01T09:10:00Z'),
    makeEv('C_ALT', 'Submit', '2026-10-01T10:00:00Z'),
    makeEv('C_ALT', 'Submit', '2026-10-01T10:05:00Z'),
    makeEv('C_ALT', 'Approve', '2026-10-01T10:15:00Z'),
    makeEv('C_SLA', 'Submit', '2026-10-01T11:00:00Z'),
    makeEv('C_SLA', 'Approve', '2026-10-01T15:00:00Z'),
    makeEv('C_WL', 'Submit', '2026-10-01T12:00:00Z'),
    makeEv('C_WL', 'ManualOverride', '2026-10-01T12:10:00Z'),
  ];

  const auditResult: ConformanceAuditResult = {
    overallFitness: 0.75,
    overallFitnessScore: 75,
    totalCases: 4,
    compliantCases: 3,
    compliantCasesCount: 3,
    nonCompliantCases: 1,
    nonCompliantCasesCount: 1,
    activeRulesCount: 1,
    totalViolations: 1,
    totalViolationsCount: 1,
    ruleResults: [],
    ruleEvaluations: [],
    warnings: [],
    caseAuditRecords: [
      {
        caseId: 'C_COMPLIANT',
        isCompliant: true,
        fitness: 1,
        fitnessScore: 100,
        totalViolations: 0,
        violatedRuleIds: [],
        traceLength: 2,
        durationSeconds: 600,
        violations: [],
      },
      {
        caseId: 'C_ALT',
        isCompliant: true,
        fitness: 1,
        fitnessScore: 100,
        totalViolations: 0,
        violatedRuleIds: [],
        traceLength: 3,
        durationSeconds: 900,
        violations: [],
      },
      {
        caseId: 'C_SLA',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50,
        totalViolations: 1,
        violatedRuleIds: ['rule_sla'],
        traceLength: 2,
        durationSeconds: 14400,
        violations: [
          {
            ruleId: 'rule_sla',
            ruleName: 'SLA Submit->Approve <= 1h',
            ruleType: 'sla_max_duration',
            caseId: 'C_SLA',
            description: 'SLA exceeded',
            severity: 'critical',
          },
        ],
      },
      {
        caseId: 'C_WL',
        isCompliant: true,
        fitness: 1,
        fitnessScore: 100,
        totalViolations: 0,
        violatedRuleIds: [],
        traceLength: 2,
        durationSeconds: 600,
        violations: [
          {
            ruleId: 'rule_forbidden',
            ruleName: 'Forbidden Override',
            ruleType: 'forbidden',
            caseId: 'C_WL',
            description: 'Retained for forensics',
            severity: 'warning',
          },
        ],
        isWhitelisted: true,
        whitelistReason: 'Approved emergency bypass',
      },
    ],
    caseRecords: [],
  };

  const bpmnReplayResult: BpmnReplayResult = {
    referenceType: 'synthesized_baseline',
    referenceName: 'Baseline',
    overallFitness: 0.85,
    overallFitnessScore: 85,
    totalCases: 4,
    compliantCases: 2,
    nonCompliantCases: 2,
    deviatingEdges: [{ source: 'Submit', target: 'Submit', caseCount: 1, sampleCaseIds: ['C_ALT'] }],
    concurrencyPairs: [],
    caseRecords: [
      {
        caseId: 'C_COMPLIANT',
        isCompliant: true,
        fitness: 1,
        fitnessScore: 100,
        producedTokens: 3,
        consumedTokens: 3,
        missingTokens: 0,
        remainingTokens: 0,
        deviations: [],
      },
      {
        caseId: 'C_ALT',
        isCompliant: false,
        fitness: 0.78,
        fitnessScore: 78,
        producedTokens: 4,
        consumedTokens: 3,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          { type: 'unexpected_transition', source: 'Submit', target: 'Submit', description: 'Loop on Submit' },
        ],
      },
      {
        caseId: 'C_SLA',
        isCompliant: true,
        fitness: 1,
        fitnessScore: 100,
        producedTokens: 3,
        consumedTokens: 3,
        missingTokens: 0,
        remainingTokens: 0,
        deviations: [],
      },
      {
        caseId: 'C_WL',
        isCompliant: false,
        fitness: 0.65,
        fitnessScore: 65,
        producedTokens: 3,
        consumedTokens: 2,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [{ type: 'unmapped_activity', activity: 'ManualOverride', description: 'Unmapped' }],
      },
    ],
  };

  const whitelistedExceptions: WhitelistedException[] = [
    {
      id: 'wl_1',
      type: 'case',
      caseId: 'C_WL',
      reason: 'Approved emergency bypass',
      approvedBy: 'Auditor',
      approvedAt: '2026-10-01T12:30:00Z',
    },
  ];

  const merged = buildDualPerspectiveCaseRecords({
    events,
    auditResult,
    bpmnReplayResult,
    referenceType: 'synthesized_baseline',
    whitelistedExceptions,
  });

  assertEqual(merged.length, 4);
  const byId = new Map(merged.map((r) => [r.caseId, r]));

  assertEqual(byId.get('C_COMPLIANT')?.overallVerdict, 'compliant');
  assertEqual(byId.get('C_COMPLIANT')?.isCompliant, true);
  assertEqual(byId.get('C_COMPLIANT')?.topologyStatus?.isAligned, true);
  assertEqual(byId.get('C_COMPLIANT')?.ruleStatus?.isCompliant, true);

  assertEqual(byId.get('C_ALT')?.overallVerdict, 'alternative_route_sop_compliant');
  assertEqual(byId.get('C_ALT')?.isCompliant, false);
  assertEqual(byId.get('C_ALT')?.topologyStatus?.isAligned, false);
  assertEqual(byId.get('C_ALT')?.ruleStatus?.isCompliant, true);
  assertEqual(byId.get('C_ALT')?.ruleStatus?.violationsCount, 0);

  assertEqual(byId.get('C_SLA')?.overallVerdict, 'sop_violation');
  assertEqual(byId.get('C_SLA')?.isCompliant, false);
  assertEqual(byId.get('C_SLA')?.topologyStatus?.isAligned, true);
  assertEqual(byId.get('C_SLA')?.ruleStatus?.isCompliant, false);
  assertEqual(byId.get('C_SLA')?.ruleStatus?.violationsCount, 1);

  assertEqual(byId.get('C_WL')?.overallVerdict, 'whitelisted');
  assertEqual(byId.get('C_WL')?.isCompliant, true);
  assertEqual(byId.get('C_WL')?.totalViolations, 0);
});

test(SUITE_T36_1, 'T36.1.2 - Empty events returns [] and non-finite fitness sanitizes cleanly', () => {
  assertEqual(
    buildDualPerspectiveCaseRecords({
      events: [],
      auditResult: null,
      bpmnReplayResult: null,
      referenceType: 'rules',
    }).length,
    0
  );

  const merged = buildDualPerspectiveCaseRecords({
    events: [makeEv('C1', 'Start', '2026-10-01T08:00:00Z')],
    auditResult: null,
    bpmnReplayResult: {
      referenceType: 'bpmn',
      referenceName: 'Model',
      overallFitness: Number.NaN,
      overallFitnessScore: Number.NaN,
      totalCases: 1,
      compliantCases: 0,
      nonCompliantCases: 1,
      deviatingEdges: [],
      concurrencyPairs: [],
      caseRecords: [
        {
          caseId: 'C1',
          isCompliant: false,
          fitness: Number.NaN,
          fitnessScore: Number.POSITIVE_INFINITY,
          producedTokens: 1,
          consumedTokens: 1,
          missingTokens: 1,
          remainingTokens: 0,
          deviations: [{ type: 'missing_token', description: 'Skipped' }],
        },
      ],
    },
    referenceType: 'bpmn',
  });

  assertEqual(merged.length, 1);
  assertEqual(merged[0].overallVerdict, 'alternative_route_sop_compliant');
  assert(Number.isFinite(merged[0].fitnessScore), 'Non-finite fitnessScore must sanitize');
});

// =============================================================================
// T36.2: Strict Graph Validation Gate (validateEditableModelGraph)
// =============================================================================

test(SUITE_T36_2, 'T36.2.1 - Rejects empty canvas, isolated nodes, disconnected islands, and dangling edges', () => {
  // Empty canvas
  const emptyRes = validateEditableModelGraph([], []);
  assertEqual(emptyRes.isValid, false);
  assert(emptyRes.errors.length > 0);

  // Isolated node in multi-node graph (even with self-loop)
  const isolatedRes = validateEditableModelGraph(
    [
      { id: 't1', data: { label: 'Submit', kind: 'task' } },
      { id: 't2', data: { label: 'Review', kind: 'task' } },
      { id: 't3', data: { label: 'Manual Check', kind: 'task' } },
    ],
    [
      { source: 't1', target: 't2' },
      { source: 't3', target: 't3' }, // self-loop only -> still isolated from main graph
    ]
  );
  assertEqual(isolatedRes.isValid, false);
  assert(isolatedRes.invalidNodeIds.includes('t3'), 'Isolated self-loop node t3 must be flagged');

  // Disconnected 2-island graph
  const islandsRes = validateEditableModelGraph(
    [
      { id: 'a1', label: 'A1', kind: 'task' },
      { id: 'a2', label: 'A2', kind: 'task' },
      { id: 'a3', label: 'A3', kind: 'task' },
      { id: 'b1', label: 'B1', kind: 'task' },
      { id: 'b2', label: 'B2', kind: 'task' },
    ],
    [
      { source: 'a1', target: 'a2' },
      { source: 'a2', target: 'a3' },
      { source: 'b1', target: 'b2' },
    ]
  );
  assertEqual(islandsRes.isValid, false);
  assert(islandsRes.disconnectedNodeIds.includes('b1'));
  assert(islandsRes.disconnectedNodeIds.includes('b2'));

  // Dangling edge
  const danglingRes = validateEditableModelGraph(
    [{ id: 't1', label: 'Only Task', kind: 'task' }],
    [{ source: 't1', target: 'missing_node' }]
  );
  assertEqual(danglingRes.isValid, false);
});

test(SUITE_T36_2, 'T36.2.2 - Accepts valid single-task and connected cyclic graphs', () => {
  const singleRes = validateEditableModelGraph([{ id: 't1', label: 'Single Step', kind: 'task' }], []);
  assertEqual(singleRes.isValid, true);

  const cyclicRes = validateEditableModelGraph(
    [
      { id: 't1', label: 'Intake', kind: 'task' },
      { id: 't2', label: 'Review', kind: 'task' },
      { id: 't3', label: 'Close', kind: 'task' },
    ],
    [
      { source: 't1', target: 't2' },
      { source: 't2', target: 't2' },
      { source: 't2', target: 't3' },
    ]
  );
  assertEqual(cyclicRes.isValid, true);
  assertEqual(cyclicRes.invalidNodeIds.length, 0);
});

// =============================================================================
// T36.3: Auto-Synthesized Start/End BPMN Compilation & Replay Parity
// =============================================================================

test(SUITE_T36_3, 'T36.3.1 - Synthesizes startEvent/endEvent when missing and replays at 100% fitness', async () => {
  const nodes: BpmnLayoutNode[] = [
    { id: 't1', kind: 'task', label: 'Intake', position: { x: 100, y: 100 } },
    { id: 't2', kind: 'task', label: 'Verify', position: { x: 100, y: 220 } },
    { id: 't3', kind: 'task', label: 'Approve', position: { x: 100, y: 340 } },
  ];
  const edges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 't1', target: 't2' },
    { id: 'e2', source: 't2', target: 't3' },
  ];

  const xml = exportGraphToBpmnXml(nodes, edges, 'HandDrawnBaseline');
  assert(xml.includes('<bpmn:startEvent id="__auto_start_event"'), 'Missing startEvent must be synthesized');
  assert(xml.includes('<bpmn:endEvent id="__auto_end_event"'), 'Missing endEvent must be synthesized');

  const parsed = await parseBpmnModel(xml);
  assertEqual(parsed.tasks.length, 3);
  assertEqual(parsed.sequenceFlowsCount, 4);

  const csv = [
    'case_id,activity,timestamp',
    'CASE_OK,Intake,2026-10-01T08:00:00Z',
    'CASE_OK,Verify,2026-10-01T08:05:00Z',
    'CASE_OK,Approve,2026-10-01T08:10:00Z',
  ].join('\n');
  const replay = await evaluateBpmnConformance({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    bpmnXml: xml,
  });
  assertEqual(replay.compliantCases, 1, 'Matching trace must replay cleanly through auto-synthesized start/end');
  assertRoughlyEqual(replay.overallFitnessScore, 100, 0.1);
});

test(SUITE_T36_3, 'T36.3.2 - Multi-entry graph wraps entries with XOR gateway and explicit start/end emits zero synthetic events', async () => {
  // Multi-entry graph without explicit start/end
  const multiEntryXml = exportGraphToBpmnXml(
    [
      { id: 'eA', kind: 'task', label: 'Channel Web', position: { x: 50, y: 100 } },
      { id: 'eB', kind: 'task', label: 'Channel Branch', position: { x: 260, y: 100 } },
      { id: 'endT', kind: 'task', label: 'Complete', position: { x: 150, y: 240 } },
    ],
    [
      { id: 'f1', source: 'eA', target: 'endT' },
      { id: 'f2', source: 'eB', target: 'endT' },
    ],
    'MultiEntryBaseline'
  );
  assert(multiEntryXml.includes('__auto_start_xor'), 'Multi-entry auto start must synthesize XOR gateway');

  const multiCsv = [
    'case_id,activity,timestamp',
    'WEB_1,Channel Web,2026-10-01T08:00:00Z',
    'WEB_1,Complete,2026-10-01T08:10:00Z',
  ].join('\n');
  const multiReplay = await evaluateBpmnConformance({
    csvContent: multiCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    bpmnXml: multiEntryXml,
  });
  assertEqual(multiReplay.compliantCases, 1, 'Single-branch start must succeed via synthesized XOR gateway');

  // Explicit Start & End (T28.5.1 parity): zero synthetic nodes
  const explicitXml = exportGraphToBpmnXml(
    [
      { id: 'Start_1', kind: 'event', label: 'Start', eventSubKind: 'start' },
      { id: 'Task_1', kind: 'task', label: 'Work' },
      { id: 'End_1', kind: 'event', label: 'End', eventSubKind: 'end' },
    ],
    [
      { id: 's1', source: 'Start_1', target: 'Task_1' },
      { id: 's2', source: 'Task_1', target: 'End_1' },
    ],
    'ExplicitProcess'
  );
  assert(!explicitXml.includes('__auto_start_event'), 'Explicit startEvent must not emit synthetic start');
  assert(!explicitXml.includes('__auto_end_event'), 'Explicit endEvent must not emit synthetic end');
});

test(SUITE_T36_3, 'T36.3.3 - Pure cycles and exit-task loopbacks resolve end-of-trace XOR-to-sink at 100% while rejecting premature traces', async () => {
  // P2.3: Pure cycle A -> B -> A
  const cycleXml = exportGraphToBpmnXml(
    [
      { id: 'tA', kind: 'task', label: 'A', position: { x: 100, y: 100 } },
      { id: 'tB', kind: 'task', label: 'B', position: { x: 100, y: 220 } },
    ],
    [
      { id: 'f1', source: 'tA', target: 'tB' },
      { id: 'f2', source: 'tB', target: 'tA' },
    ],
    'PureCycle'
  );
  const cycleCsv = [
    'case_id,activity,timestamp',
    'CYC1,A,2026-10-01T08:00:00Z',
    'CYC1,B,2026-10-01T08:05:00Z',
    'CYC2,A,2026-10-01T09:00:00Z',
    'CYC2,B,2026-10-01T09:05:00Z',
    'CYC2,A,2026-10-01T09:10:00Z',
    'CYC2,B,2026-10-01T09:15:00Z',
    'PREM,A,2026-10-01T10:00:00Z',
  ].join('\n');
  const cycleReplay = await evaluateBpmnConformance({
    csvContent: cycleCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    bpmnXml: cycleXml,
  });
  const byCase = new Map(cycleReplay.caseRecords.map((r) => [r.caseId, r]));
  assertEqual(byCase.get('CYC1')?.isCompliant, true, '1-iteration pure cycle A->B must be 100% compliant');
  assertRoughlyEqual(byCase.get('CYC1')?.fitnessScore ?? 0, 100, 0.1);
  assertEqual(byCase.get('CYC2')?.isCompliant, true, '2-iteration pure cycle A->B->A->B must be 100% compliant');
  assertRoughlyEqual(byCase.get('CYC2')?.fitnessScore ?? 0, 100, 0.1);
  assertEqual(byCase.get('PREM')?.isCompliant, false, 'Premature trace [A] must fail');
  assert((byCase.get('PREM')?.missingTokens ?? 0) >= 1, 'Premature trace [A] must report missing token');

  // ExitLoop_C1: Submit -> Review with backward loop Review -> Submit
  const exitLoopXml = exportGraphToBpmnXml(
    [
      { id: 'tSub', kind: 'task', label: 'Submit', position: { x: 100, y: 100 } },
      { id: 'tRev', kind: 'task', label: 'Review', position: { x: 100, y: 220 } },
    ],
    [
      { id: 'e1', source: 'tSub', target: 'tRev' },
      { id: 'e2', source: 'tRev', target: 'tSub' },
    ],
    'ExitLoop'
  );
  const exitCsv = [
    'case_id,activity,timestamp',
    'EXIT1,Submit,2026-10-01T08:00:00Z',
    'EXIT1,Review,2026-10-01T08:05:00Z',
  ].join('\n');
  const exitReplay = await evaluateBpmnConformance({
    csvContent: exitCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    bpmnXml: exitLoopXml,
  });
  assertEqual(exitReplay.compliantCases, 1, 'Exit-task loopback Submit->Review must be compliant');
  assertRoughlyEqual(exitReplay.overallFitnessScore, 100, 0.1);
});

test(SUITE_T36_3, 'T36.3.4 - Intermediate event without startEvent synthesizes __auto_start_event, emits intermediateThrowEvent, and replays at 100%', async () => {
  const xml = exportGraphToBpmnXml(
    [
      { id: 't1', kind: 'task', label: 'T1', position: { x: 100, y: 100 } },
      { id: 'ev', kind: 'event', label: 'Wait', eventSubKind: 'intermediate', position: { x: 100, y: 200 } },
      { id: 'end', kind: 'event', label: 'End', eventSubKind: 'end', position: { x: 100, y: 300 } },
    ],
    [
      { id: 'f1', source: 't1', target: 'ev' },
      { id: 'f2', source: 'ev', target: 'end' },
    ],
    'IntermediateEventTest'
  );
  assert(xml.includes('<bpmn:startEvent id="__auto_start_event"'), 'Missing startEvent must still synthesize __auto_start_event when intermediate event is present');
  assert(xml.includes('<bpmn:intermediateThrowEvent id="ev"'), 'Intermediate event must emit <bpmn:intermediateThrowEvent>');
  assert(!xml.includes('<bpmn:startEvent id="ev"'), 'Intermediate event must not be emitted as startEvent');

  const csv = [
    'case_id,activity,timestamp',
    'IE1,T1,2026-10-01T08:00:00Z',
  ].join('\n');
  const replay = await evaluateBpmnConformance({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    bpmnXml: xml,
  });
  assertEqual(replay.compliantCases, 1, 'Trace through intermediate event must replay cleanly at 100%');
  assertRoughlyEqual(replay.overallFitnessScore, 100, 0.1);
});

// =============================================================================
// T36.4: Strict Mode Segregation, Verdict UI & Terminology Harmonization
// =============================================================================

test(SUITE_T36_4, 'T36.4.1 - Read-only popovers suppress mutation controls and expose Switch to Model Editor', () => {
  const nodeHtml = renderToStaticMarkup(
    React.createElement(NodeRulePopover, {
      node: {
        id: 't1',
        position: { x: 0, y: 0 },
        data: { label: 'Approve', kind: 'task' },
      } as any,
      anchor: { x: 100, y: 100 },
      rules: [
        {
          id: 'r1',
          name: 'Mandatory Approve',
          ruleType: 'mandatory',
          sourceActivity: 'Approve',
          enabled: true,
        },
      ],
      onClose: () => {},
      onSaveRule: () => {},
      onDeleteRule: () => {},
      readOnly: true,
      onSwitchToEditor: () => {},
    })
  );
  assert(nodeHtml.includes('Node Inspection (Read-Only)'));
  assert(nodeHtml.includes('Switch to Model Editor'));
  assert(!nodeHtml.includes('Attach Existence Rule'), 'Read-only node popover must hide Attach Existence Rule');
  assert(!nodeHtml.includes('Delete rule'), 'Read-only node popover must hide delete button');

  const edgeHtml = renderToStaticMarkup(
    React.createElement(EdgeRulePopover, {
      edge: {
        id: 'e1',
        source: 'Submit',
        target: 'Approve',
        data: { isDeviating: true, deviationCaseCount: 2 },
      } as any,
      anchor: { x: 100, y: 100 },
      rules: [],
      onClose: () => {},
      onSaveRule: () => {},
      onDeleteRule: () => {},
      onIntegrateToBaseline: () => {},
      readOnly: true,
      onSwitchToEditor: () => {},
    })
  );
  assert(edgeHtml.includes('Transition Inspection (Read-Only)'));
  assert(edgeHtml.includes('Switch to Model Editor'));
  assert(!edgeHtml.includes('Integrate to Baseline Model'), 'Read-only edge popover must suppress Integrate button');
  assert(!edgeHtml.includes('Attach Transition Rule'), 'Read-only edge popover must hide Attach Transition Rule');
});

test(SUITE_T36_4, 'T36.4.2 - Dual-Perspective Verdict UI renders Alternative Route • SOP Compliant across Roster, Inspector & Report', () => {
  const altCase = {
    caseId: 'CASE_ALT_1',
    isCompliant: false,
    fitness: 0.78,
    fitnessScore: 78,
    totalViolations: 1,
    violatedRuleIds: ['bpmn_dev_0'],
    traceLength: 3,
    durationSeconds: 300,
    violations: [
      {
        ruleId: 'bpmn_dev_0',
        ruleName: 'Structural Deviation',
        ruleType: 'directly_follows' as const,
        caseId: 'CASE_ALT_1',
        description: 'Loop transition executed',
        severity: 'critical' as const,
      },
    ],
    topologyStatus: {
      isAligned: false,
      fitnessScore: 78,
      deviationsCount: 1,
      hasAlternativeOrLoop: true,
    },
    ruleStatus: {
      isCompliant: true,
      complianceScore: 100,
      violationsCount: 0,
    },
    overallVerdict: 'alternative_route_sop_compliant' as const,
  };

  const rosterHtml = renderToStaticMarkup(
    React.createElement(CaseAuditRoster, {
      caseRecords: [altCase],
      rules: [],
    })
  );
  assert(rosterHtml.includes('Alternative Route • SOP Compliant'));
  assert(rosterHtml.includes('Route: ⚠️ Loop/Alt'));
  assert(rosterHtml.includes('Rules: ✅ 100% SOP'));

  const inspectorHtml = renderToStaticMarkup(
    React.createElement(CaseTraceInspectorModal, {
      isOpen: true,
      onClose: () => {},
      caseId: 'CASE_ALT_1',
      caseRecord: altCase,
      caseEvents: [makeEv('CASE_ALT_1', 'Submit', '2026-10-01T08:00:00Z')],
      rules: [],
    })
  );
  assert(inspectorHtml.includes('Alternative Route • SOP Compliant'));
  assert(inspectorHtml.includes('Topological Route:'));
  assert(inspectorHtml.includes('Business Rules:'));

  const reportHtml = renderToStaticMarkup(
    React.createElement(AuditReportModal, {
      isOpen: true,
      onClose: () => {},
      auditResult: {
        overallFitness: 0.78,
        overallFitnessScore: 78,
        totalCases: 1,
        compliantCases: 0,
        compliantCasesCount: 0,
        nonCompliantCases: 1,
        nonCompliantCasesCount: 1,
        activeRulesCount: 0,
        totalViolations: 1,
        totalViolationsCount: 1,
        ruleResults: [],
        ruleEvaluations: [],
        caseAuditRecords: [],
        caseRecords: [],
        warnings: [],
      },
      dualPerspectiveCases: [altCase],
      rules: [],
    })
  );
  assert(reportHtml.includes('Top Critical Non-Compliant Cases'));
  assert(reportHtml.includes('Alternative Route • 100% SOP Compliant'));
});

test(SUITE_T36_4, 'T36.4.3 - Static segregation, attribution invariant, and Graph Baseline terminology harmonization', () => {
  const canvasSrc = readSrc('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(canvasSrc.includes('proOptions={{ hideAttribution: false }}'), 'React Flow attribution must remain visible');
  assert(canvasSrc.includes('isEditMode && isTemporary && typeof onAdoptToBaseline'), '+ Add must be gated on isEditMode');
  assert(canvasSrc.includes("deleteKeyCode={isEditMode ? ['Backspace', 'Delete'] : null}"), 'deleteKeyCode must be disabled in Audit View');
  assert(canvasSrc.includes('nodesConnectable={isEditMode ?? true}') && canvasSrc.includes('isEditMode = false'), 'nodesConnectable must bind to isEditMode with false default');
  assert(canvasSrc.includes('readOnly={!isEditMode}'), 'Popovers must receive readOnly={!isEditMode}');

  const studioSrc = readSrc('src/components/conformance/ConformanceStudio.tsx');
  assert(studioSrc.includes('buildDualPerspectiveCaseRecords('), 'ConformanceStudio must wire buildDualPerspectiveCaseRecords');
  assert(studioSrc.includes("canvasMode === 'editor' ? handleAdoptActivityToBaseline : undefined"), 'Audit View must not receive onAdoptActivityToBaseline');
  assert(studioSrc.includes("canvasMode === 'editor' ? handleIntegrateDeviationToBaseline : undefined"), 'Audit View must not receive onIntegrateToBaseline');

  // Verify zero remaining "Outside SOP" / "official SOP diagram" across src/
  const analyticsSrc = readSrc('src/utils/conformanceAnalytics.ts');
  const dashboardSrc = readSrc('src/components/conformance/BpmnReplayDashboard.tsx');
  for (const [name, content] of [
    ['conformanceAnalytics.ts', analyticsSrc],
    ['BpmnReplayDashboard.tsx', dashboardSrc],
    ['ConformanceStudio.tsx', studioSrc],
  ]) {
    assert(!content.includes('Outside SOP'), `${name} must not contain "Outside SOP"`);
    assert(!content.includes('official SOP diagram'), `${name} must not contain "official SOP diagram"`);
  }

  // Verify computeRankedProblemFindings uses Graph Baseline wording while preserving T31 title
  const findings = computeRankedProblemFindings(
    null,
    [makeEv('C1', 'RogueStep', '2026-10-01T09:00:00Z')],
    [],
    [],
    {
      bpmnReplayResult: {
        referenceType: 'bpmn',
        referenceName: 'Baseline',
        overallFitness: 0.5,
        overallFitnessScore: 50,
        totalCases: 1,
        compliantCases: 0,
        nonCompliantCases: 1,
        deviatingEdges: [{ source: 'A', target: 'B', caseCount: 1, sampleCaseIds: ['C1'] }],
        concurrencyPairs: [],
        caseRecords: [
          {
            caseId: 'C1',
            isCompliant: false,
            fitness: 0.5,
            fitnessScore: 50,
            producedTokens: 1,
            consumedTokens: 0,
            missingTokens: 1,
            remainingTokens: 0,
            deviations: [{ type: 'unmapped_activity', activity: 'RogueStep', description: 'Unmapped' }],
          },
        ],
      },
    }
  );
  const unmapped = findings.find((f) => f.title === 'Unmapped Activity: RogueStep');
  assert(Boolean(unmapped), 'Unmapped Activity title must remain intact for T31');
  assert(unmapped!.description.includes('Graph Baseline'), 'Unmapped Activity description must reference Graph Baseline');

  // Verify CaseAuditRoster uses escapeCsvCell and escapeCsvCell neutralizes commas, quotes, and formula prefixes
  const rosterSrc = readSrc('src/components/conformance/CaseAuditRoster.tsx');
  assert(rosterSrc.includes("escapeCsvCell"), 'CaseAuditRoster must import and apply escapeCsvCell');
  assert(rosterSrc.includes('escapeCsvCell(r.caseId)'), 'CaseAuditRoster must escape caseId cells');
  assertEqual(escapeCsvCell('=CMD|calc'), "'=CMD|calc");
  assertEqual(escapeCsvCell('CASE,"A"'), '"CASE,""A"""');
});

// =============================================================================
// T36.5: Violation Destination Extraction & Breach Summary
// =============================================================================

test(SUITE_T36_5, 'T36.5.1 - extractViolatingDestination handles TS targetActivity, Rust descriptions, and terminal breaches', () => {
  // Terminal breach must check 'has no following activity' BEFORE targetActivity (TS sets targetActivity to expected target!)
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_df',
      ruleName: 'Must Next',
      ruleType: 'directly_follows',
      caseId: 'C1',
      description: "Activity 'Review Loan Application' at terminal step 2 has no following activity, expected 'Assess Loan Risk'.",
      severity: 'critical',
      sourceActivity: 'Review Loan Application',
      targetActivity: 'Assess Loan Risk',
    }),
    '(Terminal / End)'
  );

  // TS misdirected successor
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_df',
      ruleName: 'Must Next',
      ruleType: 'directly_follows',
      caseId: 'C2',
      description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Reject Loan', expected 'Assess Loan Risk'.",
      severity: 'critical',
      sourceActivity: 'Review Loan Application',
      targetActivity: 'Reject Loan',
    }),
    'Reject Loan'
  );

  // Rust directly_follows without targetActivity
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_df',
      ruleName: 'Must Next',
      ruleType: 'directly_follows',
      caseId: 'C3',
      description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Escalate Case', expected 'Assess Loan Risk'.",
      severity: 'critical',
    }),
    'Escalate Case'
  );

  // Rust eventually_follows precedence & forward + forbidden_transition
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_ef',
      ruleName: 'Before',
      ruleType: 'eventually_follows',
      caseId: 'C4',
      description: "Activity 'Approve' at step 3 occurred without prior 'Review'.",
      severity: 'warning',
    }),
    'Approve'
  );
  // TS and Rust eventually_follows precedence parity (no self-loop on Verify Identity)
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_ef_parity',
      ruleName: 'Before',
      ruleType: 'eventually_follows',
      caseId: 'C4b',
      description: "Activity 'Approve Loan' at step 1 occurred without prior 'Verify Identity'.",
      severity: 'critical',
      sourceActivity: 'Verify Identity',
      targetActivity: 'Approve Loan',
    }),
    'Approve Loan'
  );
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_ef_parity',
      ruleName: 'Before',
      ruleType: 'eventually_follows',
      caseId: 'C4c',
      description: "Activity 'Approve Loan' at step 1 occurred without prior 'Verify Identity'.",
      severity: 'critical',
    }),
    'Approve Loan'
  );
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_ef2',
      ruleName: 'Before',
      ruleType: 'eventually_follows',
      caseId: 'C5',
      description: "Activity 'Review' occurred at step 1 but was never followed by 'Approve'.",
      severity: 'warning',
    }),
    'Approve'
  );
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_ft',
      ruleName: 'Forbidden Transition',
      ruleType: 'forbidden_transition',
      caseId: 'C6',
      description: "Forbidden transition from 'Submit' to 'Approve' occurred at step 1 -> 2.",
      severity: 'critical',
    }),
    'Approve'
  );
  // Activity names containing apostrophes extract cleanly without truncation
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_df_quote',
      ruleName: 'Must Next',
      ruleType: 'directly_follows',
      caseId: 'C6b',
      description: "Activity 'Submit' at step 1 was directly followed by 'Manager's Approval', expected 'Verify'.",
      severity: 'critical',
    }),
    "Manager's Approval"
  );
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_ft_quote',
      ruleName: 'Forbidden Transition',
      ruleType: 'forbidden_transition',
      caseId: 'C6c',
      description: "Forbidden transition from 'Staff Review' to 'Manager's Approval' occurred at step 1 -> 2.",
      severity: 'critical',
    }),
    "Manager's Approval"
  );
  assertEqual(
    extractViolatingDestination({
      ruleId: 'r_mand',
      ruleName: 'Mandatory',
      ruleType: 'mandatory',
      caseId: 'C7',
      description: "Mandatory activity 'Verify ID' was never executed.",
      severity: 'critical',
    }),
    null
  );
});

test(SUITE_T36_5, 'T36.5.2 - summarizeRuleBreachTargets handles empty, single, and multi-target +N more summaries', () => {
  const rule = {
    id: 'r_df_review',
    name: 'Review Must Next Assess',
    ruleType: 'directly_follows' as const,
    sourceActivity: 'Review Loan Application',
    targetActivity: 'Assess Loan Risk',
    enabled: true,
  };

  const emptySummary = summarizeRuleBreachTargets(rule, null);
  assertEqual(emptySummary.totalViolations, 0);
  assertEqual(emptySummary.actualTargets.length, 0);
  assertEqual(emptySummary.primaryTargetLabel, null);
  assertEqual(emptySummary.tooltipDetails, '');

  const singleAudit: ConformanceAuditResult = {
    overallFitness: 0.8,
    overallFitnessScore: 80,
    totalCases: 2,
    compliantCases: 0,
    compliantCasesCount: 0,
    nonCompliantCases: 2,
    nonCompliantCasesCount: 2,
    activeRulesCount: 1,
    totalViolations: 2,
    totalViolationsCount: 2,
    ruleResults: [],
    ruleEvaluations: [],
    warnings: [],
    caseRecords: [],
    caseAuditRecords: [
      {
        caseId: 'C1',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50,
        totalViolations: 1,
        violatedRuleIds: ['r_df_review'],
        traceLength: 2,
        durationSeconds: 10,
        violations: [
          {
            ruleId: 'r_df_review',
            ruleName: 'Review Must Next Assess',
            ruleType: 'directly_follows',
            caseId: 'C1',
            description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Reject Loan', expected 'Assess Loan Risk'.",
            severity: 'critical',
          },
        ],
      },
      {
        caseId: 'C2',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50,
        totalViolations: 1,
        violatedRuleIds: ['r_df_review'],
        traceLength: 2,
        durationSeconds: 10,
        violations: [
          {
            ruleId: 'r_df_review',
            ruleName: 'Review Must Next Assess',
            ruleType: 'directly_follows',
            caseId: 'C2',
            description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Reject Loan', expected 'Assess Loan Risk'.",
            severity: 'critical',
          },
        ],
      },
    ],
  };

  const singleSummary = summarizeRuleBreachTargets(rule, singleAudit);
  assertEqual(singleSummary.totalViolations, 2);
  assertEqual(singleSummary.primaryTargetLabel, '→ Reject Loan');
  assert(singleSummary.tooltipDetails.includes('→ Reject Loan (2)'));

  const multiAudit: ConformanceAuditResult = {
    ...singleAudit,
    totalViolations: 5,
    totalViolationsCount: 5,
    caseAuditRecords: [
      ...singleAudit.caseAuditRecords,
      {
        caseId: 'C3',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50,
        totalViolations: 3,
        violatedRuleIds: ['r_df_review'],
        traceLength: 4,
        durationSeconds: 20,
        violations: [
          {
            ruleId: 'r_df_review',
            ruleName: 'Review Must Next Assess',
            ruleType: 'directly_follows',
            caseId: 'C3',
            description: "Activity 'Review Loan Application' at step 1 was directly followed by 'Reject Loan', expected 'Assess Loan Risk'.",
            severity: 'critical',
          },
          {
            ruleId: 'r_df_review',
            ruleName: 'Review Must Next Assess',
            ruleType: 'directly_follows',
            caseId: 'C3',
            description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Cancel', expected 'Assess Loan Risk'.",
            severity: 'critical',
          },
          {
            ruleId: 'r_df_review',
            ruleName: 'Review Must Next Assess',
            ruleType: 'directly_follows',
            caseId: 'C3',
            description: "Activity 'Review Loan Application' at step 3 was directly followed by 'Escalate', expected 'Assess Loan Risk'.",
            severity: 'critical',
          },
        ],
      },
    ],
  };

  const multiSummary = summarizeRuleBreachTargets(rule, multiAudit);
  assertEqual(multiSummary.totalViolations, 5);
  assertEqual(multiSummary.actualTargets[0].target, 'Reject Loan');
  assertEqual(multiSummary.actualTargets[0].count, 3);
  assertEqual(multiSummary.actualTargets[1].target, 'Cancel');
  assertEqual(multiSummary.actualTargets[2].target, 'Escalate');
  assertEqual(multiSummary.primaryTargetLabel, '→ Reject Loan (+2 more)');

  // Case-whitelisted evaluateConformance result retains forensic violations, yet summarizeRuleBreachTargets returns 0
  const whitelistedAudit = evaluateConformance(
    [
      makeEv('C_WL', 'Check Credit Score', '2026-01-01T10:00:00Z'),
      makeEv('C_WL', 'Reject Loan', '2026-01-01T10:05:00Z'),
    ],
    [
      {
        id: 'r_df_wl',
        name: 'Credit Must Next Approve',
        ruleType: 'directly_follows',
        sourceActivity: 'Check Credit Score',
        targetActivity: 'Approve Loan',
        enabled: true,
      },
    ],
    [
      {
        id: 'wl_case_1',
        type: 'case',
        caseId: 'C_WL',
        reason: 'Approved exception',
        approvedBy: 'Auditor',
        approvedAt: '2026-01-01T12:00:00Z',
      },
    ]
  );
  assertEqual(whitelistedAudit.caseRecords[0].isWhitelisted, true);
  assert(whitelistedAudit.caseRecords[0].violations.length > 0, 'Forensic violations remain retained');
  const wlSummary = summarizeRuleBreachTargets(
    {
      id: 'r_df_wl',
      name: 'Credit Must Next Approve',
      ruleType: 'directly_follows',
      sourceActivity: 'Check Credit Score',
      targetActivity: 'Approve Loan',
      enabled: true,
    },
    whitelistedAudit
  );
  assertEqual(wlSummary.totalViolations, 0);
  assertEqual(wlSummary.actualTargets.length, 0);
  assertEqual(wlSummary.primaryTargetLabel, null);
});

// =============================================================================
// T36.6: Off-Baseline Deviation Overlay & Label Layout Resolution
// =============================================================================

test(SUITE_T36_6, 'T36.6.1 - augmentDeviationOverlay resolves baseline labels, injects off-baseline nodes, and skips Terminal/End', () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'start_1', kind: 'event', label: 'Start', eventSubKind: 'start' },
    { id: 'task_review_1', kind: 'task', label: 'Review Loan Application' },
    { id: 'task_assess_2', kind: 'task', label: 'Assess Loan Risk' },
    { id: 'end_1', kind: 'event', label: 'End', eventSubKind: 'end' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'start_1', target: 'task_review_1' },
    { id: 'e2', source: 'task_review_1', target: 'task_assess_2' },
    { id: 'e3', source: 'task_assess_2', target: 'end_1' },
  ];

  // Missing target 'Reject Loan' should be injected with isOffBaselineDeviation: true and linked from task_review_1
  const aug = augmentDeviationOverlay(baseNodes, baseEdges, {
    source: '  review loan application  ',
    target: 'Reject Loan',
    caseCount: 2,
  });
  const injectedTarget = aug.nodes.find((n) => n.label === 'Reject Loan');
  assert(Boolean(injectedTarget), 'Missing target Reject Loan must be injected');
  assertEqual(injectedTarget!.isOffBaselineDeviation, true);
  assertEqual(injectedTarget!.id, '__dev_target_Reject_Loan');
  const injectedEdge = aug.edges.find(
    (e) => e.source === 'task_review_1' && e.target === '__dev_target_Reject_Loan'
  );
  assert(Boolean(injectedEdge), 'Edge from resolved baseline source to injected target must be created');

  // Terminal/End target must NOT create a fake node or edge
  const termAug = augmentDeviationOverlay(baseNodes, baseEdges, {
    source: 'Review Loan Application',
    target: '(Terminal / End)',
  });
  assertEqual(termAug.nodes.length, baseNodes.length);
  assertEqual(termAug.edges.length, baseEdges.length);
});

test(SUITE_T36_6, 'T36.6.2 - calculateBpmnLayout matches label-keyed deviatingEdges and propagates isOffBaselineDeviation', async () => {
  const baseNodes: BpmnLayoutNode[] = [
    { id: 'task_review_1', kind: 'task', label: 'Review Loan Application' },
    { id: 'task_assess_2', kind: 'task', label: 'Assess Loan Risk' },
  ];
  const baseEdges: BpmnLayoutEdge[] = [
    { id: 'e1', source: 'task_review_1', target: 'task_assess_2' },
  ];

  const { nodes: augNodes, edges: augEdges } = augmentDeviationOverlay(baseNodes, baseEdges, {
    source: 'Review Loan Application',
    target: 'Reject Loan',
    caseCount: 3,
  });

  const laidOut = await calculateBpmnLayout(augNodes, augEdges, {
    deviatingEdges: [{ source: 'Review Loan Application', target: 'Reject Loan', caseCount: 3 }],
  });

  const devNode = laidOut.nodes.find((n) => n.data.label === 'Reject Loan');
  assert(Boolean(devNode), 'Laid-out nodes must include Reject Loan');
  assertEqual(devNode!.data.isOffBaselineDeviation, true);
  assertEqual(devNode!.data.isDeviating, true);

  const devEdge = laidOut.edges.find(
    (e) => e.source === 'task_review_1' && e.target === '__dev_target_Reject_Loan'
  );
  assert(Boolean(devEdge), 'Laid-out edges must include __dev_edge');
  assertEqual(devEdge!.data?.isDeviating, true);
  assertEqual(devEdge!.data?.deviationCaseCount, 3);
});

// =============================================================================
// T36.7: Steady-Conformance Navigation & Actual Breach Target
// =============================================================================

test(SUITE_T36_7, 'T36.7.1 - Conformance Studio handlers and App handleFocusDeviatingEdge never switch to Discovery', () => {
  const appSrc = readSrc('src/App.tsx');
  const handleFocusBlock = appSrc.slice(
    appSrc.indexOf('const handleFocusDeviatingEdge = useCallback('),
    appSrc.indexOf('const handleEdgeClick = useCallback(')
  );
  assert(
    !handleFocusBlock.includes("setActiveView('discovery')"),
    'handleFocusDeviatingEdge in App.tsx must never call setActiveView(\'discovery\')'
  );

  const studioSrc = readSrc('src/components/conformance/ConformanceStudio.tsx');
  assert(
    !studioSrc.includes("setActiveView('discovery')"),
    'ConformanceStudio.tsx must never call setActiveView(\'discovery\')'
  );

  const selectDevBlock = studioSrc.slice(
    studioSrc.indexOf('const handleSelectDeviationEdge = useCallback('),
    studioSrc.indexOf('const handleSelectCaseTrace = useCallback(')
  );
  assert(!selectDevBlock.includes('onFocusDeviatingEdge'), 'handleSelectDeviationEdge must not call onFocusDeviatingEdge');

  const locateBlock = studioSrc.slice(
    studioSrc.indexOf('const handleLocateOnCanvas = useCallback('),
    studioSrc.indexOf('const handleViewCases = useCallback(')
  );
  assert(!locateBlock.includes('onFocusDeviatingEdge'), 'handleLocateOnCanvas must not call onFocusDeviatingEdge');

  const investigateBlock = studioSrc.slice(
    studioSrc.indexOf('const handleInvestigateFinding = useCallback('),
    studioSrc.indexOf('const canvasInspectedActivities = useMemo')
  );
  assert(!investigateBlock.includes('onFocusDeviatingEdge'), 'handleInvestigateFinding must not call onFocusDeviatingEdge');
  assert(investigateBlock.includes('extractViolatingDestination('), 'handleInvestigateFinding must resolve actual violating destination via extractViolatingDestination');

  const inspectBlock = studioSrc.slice(
    studioSrc.indexOf('const handleInspectTrace ='),
    studioSrc.indexOf('const handleCloseInspector =')
  );
  assert(!inspectBlock.includes('onFocusDeviatingEdge'), 'handleInspectTrace must not call onFocusDeviatingEdge');
});

// =============================================================================
// T36.8: Badge Clarity, Popover Breakdown & KPI Sync
// =============================================================================

test(SUITE_T36_8, 'T36.8.1 - ReferenceModelCanvas badge clarity, NodeRulePopover actual breakdown, and KPI sync', () => {
  const canvasSrc = readSrc('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(canvasSrc.includes('Must Next: '), 'directly_follows badge must use Must Next: prefix');
  assert(canvasSrc.includes('actualTargetSummary'), 'ReferenceTaskNode must render actualTargetSummary on breached badges');
  assert(canvasSrc.includes('augmentDeviationOverlay'), 'ReferenceModelCanvas must call augmentDeviationOverlay');
  assert(canvasSrc.includes('Off-Baseline'), 'ReferenceTaskNode must render Off-Baseline badge');
  assert(canvasSrc.includes('border-rose-500 border-dashed'), 'ReferenceTaskNode must style off-baseline nodes with crimson dashed border');
  assert(canvasSrc.includes('proOptions={{ hideAttribution: false }}'), 'Attribution must remain visible');

  const studioSrc = readSrc('src/components/conformance/ConformanceStudio.tsx');
  assert(
    studioSrc.includes('effectiveCaseRecords.filter((c) => c.isCompliant).length'),
    'Top-left COMPLIANT CASES KPI must sync with effectiveCaseRecords'
  );

  // Render NodeRulePopover with a breached directly_follows rule
  const html = renderToStaticMarkup(
    React.createElement(NodeRulePopover, {
      node: {
        id: 'task_review_1',
        position: { x: 0, y: 0 },
        data: { label: 'Review Loan Application', kind: 'task' },
      } as any,
      anchor: { x: 100, y: 100 },
      rules: [
        {
          id: 'r_df_1',
          name: 'Review Must Next Assess',
          ruleType: 'directly_follows',
          sourceActivity: 'Review Loan Application',
          targetActivity: 'Assess Loan Risk',
          enabled: true,
        },
      ],
      auditResult: {
        overallFitness: 0.5,
        overallFitnessScore: 50,
        totalCases: 2,
        compliantCases: 0,
        compliantCasesCount: 0,
        nonCompliantCases: 2,
        nonCompliantCasesCount: 2,
        activeRulesCount: 1,
        totalViolations: 2,
        totalViolationsCount: 2,
        ruleResults: [
          {
            ruleId: 'r_df_1',
            compliancePercentage: 0,
            complianceRate: 0,
            violationCount: 2,
            totalViolations: 2,
            affectedCaseIds: ['C1', 'C2'],
            compliantCases: 0,
            nonCompliantCases: 2,
            totalEvaluated: 2,
          },
        ],
        ruleEvaluations: [],
        warnings: [],
        caseRecords: [],
        caseAuditRecords: [
          {
            caseId: 'C1',
            isCompliant: false,
            fitness: 0.5,
            fitnessScore: 50,
            totalViolations: 1,
            violatedRuleIds: ['r_df_1'],
            traceLength: 2,
            durationSeconds: 10,
            violations: [
              {
                ruleId: 'r_df_1',
                ruleName: 'Review Must Next Assess',
                ruleType: 'directly_follows',
                caseId: 'C1',
                description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Reject Loan', expected 'Assess Loan Risk'.",
                severity: 'critical',
              },
            ],
          },
          {
            caseId: 'C2',
            isCompliant: false,
            fitness: 0.5,
            fitnessScore: 50,
            totalViolations: 1,
            violatedRuleIds: ['r_df_1'],
            traceLength: 2,
            durationSeconds: 10,
            violations: [
              {
                ruleId: 'r_df_1',
                ruleName: 'Review Must Next Assess',
                ruleType: 'directly_follows',
                caseId: 'C2',
                description: "Activity 'Review Loan Application' at step 2 was directly followed by 'Reject Loan', expected 'Assess Loan Risk'.",
                severity: 'critical',
              },
            ],
          },
        ],
      },
      onClose: () => {},
      readOnly: true,
      onSwitchToEditor: () => {},
    })
  );
  assert(html.includes('Node Inspection (Read-Only)'));
  assert(html.includes('Must Next: Assess Loan Risk'));
  assert(html.includes('→ Reject Loan (2)'));
  assert(!html.includes('Delete rule'));

  // Whitelisted evaluateConformance result must suppress ⚠️ and Actual breaches: in NodeRulePopover
  const wlRule = {
    id: 'r_df_wl_ui',
    name: 'Credit Must Next Approve',
    ruleType: 'directly_follows' as const,
    sourceActivity: 'Check Credit Score',
    targetActivity: 'Approve Loan',
    enabled: true,
  };
  const wlAudit = evaluateConformance(
    [
      makeEv('C_WL_UI', 'Check Credit Score', '2026-01-01T10:00:00Z'),
      makeEv('C_WL_UI', 'Reject Loan', '2026-01-01T10:05:00Z'),
    ],
    [wlRule],
    [
      {
        id: 'wl_ui_1',
        type: 'case',
        caseId: 'C_WL_UI',
        reason: 'Approved exception',
        approvedBy: 'Auditor',
        approvedAt: '2026-01-01T12:00:00Z',
      },
    ]
  );
  const wlHtml = renderToStaticMarkup(
    React.createElement(NodeRulePopover, {
      node: {
        id: 'task_credit_1',
        position: { x: 0, y: 0 },
        data: { label: 'Check Credit Score', kind: 'task' },
      } as any,
      anchor: { x: 100, y: 100 },
      rules: [wlRule],
      auditResult: wlAudit,
      onClose: () => {},
      readOnly: true,
    })
  );
  assert(wlHtml.includes('Must Next: Approve Loan'));
  assert(!wlHtml.includes('⚠️'), 'Whitelisted rule must not render ⚠️ warning badge');
  assert(!wlHtml.includes('Actual breaches:'), 'Whitelisted rule must not render Actual breaches:');
});

// =============================================================================
// Standalone Runner Block
// =============================================================================
if (process.argv[1] && process.argv[1].includes('test_f36_strict_editor_segregation_and_dual_perspective')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 36 Strict Editor Segregation & Dual-Perspective Suite ---`);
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
