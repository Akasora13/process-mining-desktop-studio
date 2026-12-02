/**
 * Tier 1 - Feature 37: Conformance Studio Split-Pane, Rule Builder Visibility & Draft Adoption
 *
 * Covers:
 * - T37.1: promoteTemporaryCaseNodeInDraft single-node promotion & zero auto-created baseline edges
 * - T37.2: Sequential CASE EXTRA nodes (#8, #9) remain independent during adoption
 * - T37.3: Idempotency, case-insensitive matching, and duplicate baseline node guard
 * - T37.4: sanitizeEditableGraphForSave + validateEditableModelGraph save gate
 * - T37.5: RuleBuilderDrawer no-fade defaults, overlay vs. split mode static render
 * - T37.6: CSS stacking, + Add hit-testing isolation, flex split-pane & post-save editor retention
 */

import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Node, Edge } from '@xyflow/react';
import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  buildAugmentedCaseGraph,
  buildGoldenVariantGraph,
  calculateBpmnLayout,
  promoteTemporaryCaseNodeInDraft,
  sanitizeEditableGraphForSave,
  validateEditableModelGraph,
} from '../../src/utils/bpmnLayout.js';
import type { BpmnNodeData, BpmnEdgeData } from '../../src/utils/bpmnLayout.js';
import { RuleBuilderDrawer } from '../../src/components/conformance/RuleBuilderDrawer.js';

const ROOT = process.cwd();
const SUITE = 'F37 - Conformance Split-Pane, Rule Builder & Draft Adoption';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

function makeBaselineNode(id: string, label: string, x = 100, y = 100): Node<BpmnNodeData> {
  return {
    id,
    type: 'referenceTask',
    position: { x, y },
    data: { id, kind: 'task', label },
  };
}

function makeTempNode(
  id: string,
  label: string,
  x = 250,
  y = 220,
  steps = [8],
  selected = false
): Node<BpmnNodeData> {
  return {
    id,
    type: 'referenceTask',
    position: { x, y },
    selected,
    data: {
      label,
      kind: 'task',
      isTemporaryCaseActivity: true,
      caseStepIndices: steps,
      inspectedCaseId: 'CASE-404',
      onAdoptToBaseline: () => {},
    },
  };
}

function makeBaselineEdge(id: string, source: string, target: string): Edge<BpmnEdgeData> {
  return {
    id,
    source,
    target,
    type: 'referenceTransition',
    data: { isDeviating: false, isTracePath: false },
  };
}

function makeTempEdge(id: string, source: string, target: string): Edge<BpmnEdgeData> {
  return {
    id,
    source,
    target,
    type: 'referenceTransition',
    data: { isTemporaryCaseEdge: true },
  };
}

// =============================================================================
// T37.1: Node-only promotion & zero baseline edge auto-creation
// =============================================================================

test(SUITE, 'T37.1 - promoteTemporaryCaseNodeInDraft promotes only the target node and creates zero baseline edges', () => {
  const nodes: Node<BpmnNodeData>[] = [
    makeBaselineNode('task_Start', 'Submit Application', 100, 100),
    makeTempNode('temp_task_Manual_Review_CASE_404', 'Manual Review', 310, 240, [8], true),
    makeBaselineNode('task_Approve', 'Approve Loan', 100, 380),
  ];
  const edges: Edge<BpmnEdgeData>[] = [
    makeBaselineEdge('e1', 'task_Start', 'task_Approve'),
    makeTempEdge('temp_flow_1', 'task_Start', 'temp_task_Manual_Review_CASE_404'),
    makeTempEdge('temp_flow_2', 'temp_task_Manual_Review_CASE_404', 'task_Approve'),
  ];

  const res = promoteTemporaryCaseNodeInDraft(nodes, edges, 'Manual Review');
  assert(res.promotedNodeId !== null, 'Expected promotedNodeId to be non-null');
  assert(res.promotedNodeId!.startsWith('task_Manual_Review_'), `Expected task_Manual_Review_* ID, got ${res.promotedNodeId}`);

  // Node promoted in-place with position & selection preserved and temp flags cleared
  assertEqual(res.nodes.length, 3, 'Node count must remain 3');
  const promoted = res.nodes.find((n) => n.id === res.promotedNodeId)!;
  assert(Boolean(promoted), 'Promoted node must exist by new ID');
  assertEqual(promoted.position.x, 310, 'Promoted node X position must be preserved');
  assertEqual(promoted.position.y, 240, 'Promoted node Y position must be preserved');
  assertEqual(promoted.selected, true, 'Promoted node selection must be preserved');
  assertEqual(promoted.data.isTemporaryCaseActivity, undefined, 'isTemporaryCaseActivity must be cleared');
  assertEqual(promoted.data.caseStepIndices, undefined, 'caseStepIndices must be cleared');
  assertEqual(promoted.data.inspectedCaseId, undefined, 'inspectedCaseId must be cleared');
  assertEqual(promoted.data.onAdoptToBaseline, undefined, 'onAdoptToBaseline must be cleared');
  assertEqual(promoted.data.id, res.promotedNodeId, 'data.id must sync to promotedNodeId');

  // Zero new baseline edges created; temporary guide edges remapped to newId
  const baselineEdges = res.edges.filter((e) => !e.data?.isTemporaryCaseEdge);
  assertEqual(baselineEdges.length, 1, 'Must create ZERO new baseline edges');
  assertEqual(res.edges.length, 3, 'Total edge count must remain 3');
  const temp1 = res.edges.find((e) => e.id === 'temp_flow_1')!;
  const temp2 = res.edges.find((e) => e.id === 'temp_flow_2')!;
  assertEqual(temp1.target, res.promotedNodeId, 'Incoming temp edge target must remap to promotedNodeId');
  assertEqual(temp2.source, res.promotedNodeId, 'Outgoing temp edge source must remap to promotedNodeId');
});

// =============================================================================
// T37.2: Sequential CASE EXTRA nodes (#8, #9)
// =============================================================================

test(SUITE, 'T37.2 - Sequential CASE EXTRA nodes (#8, #9): adopting one leaves the other temporary and intact', async () => {
  const gv = buildGoldenVariantGraph(['Submit', 'Approve']);
  const augmented = buildAugmentedCaseGraph(
    gv.nodes,
    gv.edges,
    ['Submit', 'Extra Step A', 'Extra Step B', 'Approve'],
    { inspectedCaseId: 'CASE-SEQ-1' }
  );
  const layout = await calculateBpmnLayout(augmented.nodes, augmented.edges);

  // Verify calculateBpmnLayout assigns zIndex: 10 on all nodes
  for (const n of layout.nodes) {
    assertEqual(n.zIndex, 10, `Node ${n.id} must have zIndex: 10`);
  }

  const step1 = promoteTemporaryCaseNodeInDraft(layout.nodes, layout.edges, 'Extra Step A');
  assert(step1.promotedNodeId !== null, 'Extra Step A must promote');

  const nodeA = step1.nodes.find((n) => n.data.label === 'Extra Step A')!;
  const nodeB = step1.nodes.find((n) => n.data.label === 'Extra Step B')!;
  assert(!nodeA.data.isTemporaryCaseActivity, 'Extra Step A should now be a baseline draft node');
  assertEqual(nodeB.data.isTemporaryCaseActivity, true, 'Extra Step B must remain temporary');

  // Temp edge between A and B should now point from new nodeA.id to temp nodeB.id
  const bridgeTempEdge = step1.edges.find(
    (e) => e.data?.isTemporaryCaseEdge && e.source === nodeA.id && e.target === nodeB.id
  );
  assert(Boolean(bridgeTempEdge), 'Temp guide edge between promoted A and unadopted B must remain connected');

  // Now promote Extra Step B sequentially
  const step2 = promoteTemporaryCaseNodeInDraft(step1.nodes, step1.edges, 'Extra Step B');
  assert(step2.promotedNodeId !== null && step2.promotedNodeId !== step1.promotedNodeId, 'Extra Step B must receive a distinct ID');
  const baselineEdgesAfterBoth = step2.edges.filter((e) => !e.data?.isTemporaryCaseEdge);
  assertEqual(
    baselineEdgesAfterBoth.length,
    layout.edges.filter((e) => !e.data?.isTemporaryCaseEdge).length,
    'Sequential adoptions must create zero baseline edges'
  );
});

// =============================================================================
// T37.3: Idempotency, case-insensitive fallback & duplicate guard
// =============================================================================

test(SUITE, 'T37.3 - Idempotency, case-insensitive matching, and duplicate baseline node guard', () => {
  const baseNodes: Node<BpmnNodeData>[] = [
    makeBaselineNode('task_A', 'Verify Identity', 100, 100),
    makeTempNode('temp_task_Extra_1', 'Audit Override', 220, 220, [4]),
  ];
  const baseEdges: Edge<BpmnEdgeData>[] = [
    makeTempEdge('temp_1', 'task_A', 'temp_task_Extra_1'),
  ];

  // Case-insensitive + whitespace-trimmed match
  const first = promoteTemporaryCaseNodeInDraft(baseNodes, baseEdges, '  audit override  ');
  assert(first.promotedNodeId !== null, 'Case-insensitive fallback must match');

  // Second click on already-promoted activity is a safe no-op
  const second = promoteTemporaryCaseNodeInDraft(first.nodes, first.edges, 'Audit Override');
  assertEqual(second.promotedNodeId, null, 'Second click must be a no-op');
  assertEqual(second.nodes.length, 2, 'No duplicate node should be created');

  // Duplicate baseline guard: if a baseline node with the same label already exists alongside a stale temp node
  const dupNodes: Node<BpmnNodeData>[] = [
    makeBaselineNode('task_existing', 'Fraud Check', 100, 100),
    makeTempNode('temp_task_Fraud_Check_1', 'Fraud Check', 260, 260, [5]),
  ];
  const dupEdges: Edge<BpmnEdgeData>[] = [
    makeTempEdge('temp_dup', 'task_existing', 'temp_task_Fraud_Check_1'),
  ];
  const dedup = promoteTemporaryCaseNodeInDraft(dupNodes, dupEdges, 'Fraud Check');
  assertEqual(dedup.promotedNodeId, 'task_existing', 'Duplicate guard must resolve to existing baseline node ID');
  assertEqual(dedup.nodes.length, 1, 'Redundant temporary node must be removed without creating a duplicate baseline');
  assertEqual(dedup.edges[0].target, 'task_existing', 'Temp edge must remap to existing baseline ID');
});

// =============================================================================
// T37.4: Save sanitization + strict graph validation gate
// =============================================================================

test(SUITE, 'T37.4 - sanitizeEditableGraphForSave strips temporary nodes/edges before validateEditableModelGraph', () => {
  const nodes: Node<BpmnNodeData>[] = [
    makeBaselineNode('__gv_start__', 'Start', 0, 0),
    makeBaselineNode('task_Submit', 'Submit', 0, 100),
    makeTempNode('temp_adopted', 'Escalated Review', 200, 100, [3]),
    makeTempNode('temp_unadopted', 'Unadopted Step', 200, 200, [4]),
    makeBaselineNode('__gv_end__', 'End', 0, 300),
  ];
  nodes[0].data.kind = 'event';
  nodes[0].data.eventSubKind = 'start';
  nodes[4].data.kind = 'event';
  nodes[4].data.eventSubKind = 'end';

  const edges: Edge<BpmnEdgeData>[] = [
    makeBaselineEdge('e_start_sub', '__gv_start__', 'task_Submit'),
    makeBaselineEdge('e_sub_end', 'task_Submit', '__gv_end__'),
    makeTempEdge('temp_1', 'task_Submit', 'temp_adopted'),
    makeTempEdge('temp_2', 'temp_adopted', 'temp_unadopted'),
    makeTempEdge('temp_3', 'temp_unadopted', '__gv_end__'),
  ];

  // Step 1: Adopt 'Escalated Review' without connecting baseline edges
  const adopted = promoteTemporaryCaseNodeInDraft(nodes, edges, 'Escalated Review');
  const sanitizedDisconnected = sanitizeEditableGraphForSave(adopted.nodes, adopted.edges);

  // Unadopted temp node and all temp edges must be removed
  assertEqual(sanitizedDisconnected.baselineNodes.length, 4, 'Unadopted temp node must be stripped on save');
  assertEqual(sanitizedDisconnected.baselineEdges.length, 2, 'All temporary case edges must be stripped on save');

  // Adopted node without manual baseline edges must fail validateEditableModelGraph as isolated
  const invalidCheck = validateEditableModelGraph(
    sanitizedDisconnected.baselineNodes,
    sanitizedDisconnected.baselineEdges
  );
  assertEqual(invalidCheck.isValid, false, 'Adopted node without manual baseline edges must fail save validation');
  assert(
    invalidCheck.invalidNodeIds.includes(adopted.promotedNodeId!),
    'Validation must highlight the isolated adopted node'
  );

  // Step 2: Manually connect baseline edges to/from the adopted node
  const withManualEdges: Edge<BpmnEdgeData>[] = [
    ...adopted.edges,
    makeBaselineEdge('manual_1', 'task_Submit', adopted.promotedNodeId!),
    makeBaselineEdge('manual_2', adopted.promotedNodeId!, '__gv_end__'),
  ];
  const sanitizedConnected = sanitizeEditableGraphForSave(adopted.nodes, withManualEdges);
  assertEqual(sanitizedConnected.baselineNodes.length, 4, 'Baseline nodes should still be 4');
  assertEqual(sanitizedConnected.baselineEdges.length, 4, 'Baseline edges should include the 2 manual edges only');

  const validCheck = validateEditableModelGraph(
    sanitizedConnected.baselineNodes,
    sanitizedConnected.baselineEdges
  );
  assertEqual(validCheck.isValid, true, 'Connected adopted node must pass save validation cleanly');
});

// =============================================================================
// T37.5: RuleBuilderDrawer no-fade defaults & split/overlay modes
// =============================================================================

test(SUITE, 'T37.5 - RuleBuilderDrawer omits backdrop fade by default and supports split vs overlay modes', () => {
  // Overlay mode (default) with showBackdrop defaulting to false must NOT render blurred backdrop
  const overlayHtml = renderToStaticMarkup(
    React.createElement(RuleBuilderDrawer, {
      isOpen: true,
      onClose: () => {},
      onSaveRule: () => {},
      allActivities: ['Submit', 'Approve'],
      theme: 'dark',
    })
  );
  assert(!overlayHtml.includes('backdrop-blur-xs'), 'Overlay mode default must NOT render dimmed/blurred backdrop');
  assert(!overlayHtml.includes('fixed inset-0'), 'Overlay mode default must NOT render full-screen backdrop overlay');
  assert(overlayHtml.includes('aria-modal="false"'), 'Overlay mode without backdrop must set aria-modal="false"');
  assert(overlayHtml.includes('fixed inset-y-0 right-0'), 'Overlay mode must dock on the right');

  // Opt-in showBackdrop: true renders the backdrop cleanly
  const overlayWithBackdropHtml = renderToStaticMarkup(
    React.createElement(RuleBuilderDrawer, {
      isOpen: true,
      onClose: () => {},
      onSaveRule: () => {},
      allActivities: ['Submit', 'Approve'],
      showBackdrop: true,
    })
  );
  assert(
    overlayWithBackdropHtml.includes('fixed inset-0') && overlayWithBackdropHtml.includes('backdrop-blur-xs'),
    'Explicit showBackdrop={true} should render backdrop'
  );
  assert(overlayWithBackdropHtml.includes('aria-modal="true"'), 'Explicit showBackdrop={true} should set aria-modal="true"');

  // Split mode closed returns empty markup
  const splitClosedHtml = renderToStaticMarkup(
    React.createElement(RuleBuilderDrawer, {
      isOpen: false,
      onClose: () => {},
      onSaveRule: () => {},
      allActivities: ['Submit', 'Approve'],
      layoutMode: 'split',
      showBackdrop: false,
    })
  );
  assertEqual(splitClosedHtml, '', 'Split mode when closed must return null');

  // Split mode open renders non-fixed flex aside without backdrop
  const splitOpenHtml = renderToStaticMarkup(
    React.createElement(RuleBuilderDrawer, {
      isOpen: true,
      onClose: () => {},
      onSaveRule: () => {},
      allActivities: ['Submit', 'Approve'],
      layoutMode: 'split',
      showBackdrop: false,
    })
  );
  assert(!splitOpenHtml.includes('fixed inset-y-0 right-0'), 'Split mode must NOT use fixed positioning');
  assert(!splitOpenHtml.includes('backdrop-blur-xs'), 'Split mode must NOT render backdrop');
  assert(splitOpenHtml.includes('h-full w-full flex flex-col'), 'Split mode must fill its right split container');
  assert(splitOpenHtml.includes('aria-modal="false"'), 'Split mode must set aria-modal="false"');
});

// =============================================================================
// T37.6: Static component & CSS stacking contracts
// =============================================================================

test(SUITE, 'T37.6 - CSS stacking, + Add pointer isolation, flex split-pane & post-save editor retention contracts', () => {
  const cssSrc = readSrc('src/index.css');
  assert(cssSrc.includes('.react-flow__edges') && cssSrc.includes('z-index: 1 !important'), 'index.css must layer edges at z-index 1');
  assert(cssSrc.includes('.react-flow__nodes') && cssSrc.includes('z-index: 2 !important'), 'index.css must layer nodes at z-index 2');
  assert(cssSrc.includes('.react-flow__node .nodrag') && cssSrc.includes('pointer-events: auto'), 'index.css must enforce pointer-events: auto on .nodrag');

  const canvasSrc = readSrc('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(canvasSrc.includes('promoteTemporaryCaseNodeInDraft'), 'ReferenceModelCanvas must import/use promoteTemporaryCaseNodeInDraft');
  assert(canvasSrc.includes('sanitizeEditableGraphForSave'), 'ReferenceModelCanvas must import/use sanitizeEditableGraphForSave');
  assert(canvasSrc.includes('nodrag nopan relative z-30'), 'ReferenceTaskNode interactive buttons must include nodrag nopan relative z-30');
  assert(canvasSrc.includes('onPointerDown={(e) => e.stopPropagation()}'), 'ReferenceTaskNode buttons must stop pointerdown propagation');
  assert(canvasSrc.includes('onMouseDown={(e) => e.stopPropagation()}'), 'ReferenceTaskNode buttons must stop mousedown propagation');
  assert(canvasSrc.includes('elevateNodesOnSelect={true}'), 'ReactFlow must enable elevateNodesOnSelect');
  assert(canvasSrc.includes('proOptions={{ hideAttribution: false }}'), 'ReactFlow attribution invariant must remain visible');
  assert(canvasSrc.includes('isEditMode && isTemporary && typeof onAdoptToBaseline'), 'T36.4.3 + Add edit-mode gating must remain intact');

  const studioSrc = readSrc('src/components/conformance/ConformanceStudio.tsx');
  assert(studioSrc.includes('flex flex-row'), 'ConformanceStudio canvas view must use flex-row split-pane');
  assert(studioSrc.includes('flex-1 min-w-0 h-full overflow-hidden'), 'Canvas left split-pane must use flex-1 min-w-0');
  assert(studioSrc.includes('layoutMode="split"') && studioSrc.includes('showBackdrop={false}'), 'Canvas view must dock RuleBuilderDrawer in split mode without backdrop fade');
  assert(studioSrc.includes('layoutMode="overlay"'), 'Non-canvas views must render RuleBuilderDrawer in overlay mode without backdrop fade');
  assert(studioSrc.includes('pendingAuditSwitchAfterSaveRef'), 'ConformanceStudio must gate Audit View transition on pendingAuditSwitchAfterSaveRef');
  assert(studioSrc.includes('onSaveValidationFailed'), 'ConformanceStudio must clear pending audit switch if save validation fails');

  // Verify onSaveModel block no longer unconditionally calls setCanvasMode('audit')
  const onSaveBlockStart = studioSrc.indexOf('onSaveModel={async (nodes, edges) => {');
  const onSaveBlockEnd = studioSrc.indexOf('rules={rules}', onSaveBlockStart);
  assert(onSaveBlockStart !== -1 && onSaveBlockEnd !== -1, 'Could not locate onSaveModel block');
  const onSaveBlock = studioSrc.slice(onSaveBlockStart, onSaveBlockEnd);
  assert(onSaveBlock.includes('if (shouldSwitchToAudit)'), 'onSaveModel must only switch to audit when shouldSwitchToAudit is true');
  assert(!onSaveBlock.includes('\n                        setCanvasMode(\'audit\');'), 'onSaveModel must NOT unconditionally call setCanvasMode(\'audit\')');
});

// =============================================================================
// Standalone Runner Block
// =============================================================================
if (process.argv[1] && process.argv[1].includes('test_f37_conformance_split_pane_and_draft_adoption')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 37 Conformance Split-Pane & Draft Adoption Suite ---`);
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
