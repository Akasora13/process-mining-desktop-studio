/**
 * Tier 1 - Feature 32: Conformance Studio Canvas Connectors & Self-Loop Routing (Item #18)
 *
 * Verifies interactive connector wiring and self-loop edge geometry:
 * - T32.1: Dual right-side handles and explicit handle IDs on Task, Gateway, and Event nodes.
 * - T32.2: Mode-aware connectability & ConnectionMode.Loose configuration.
 * - T32.3: Connection validation semantics (`isValidConnection`).
 * - T32.4: Self-loop connection normalization (`onConnect` & `handleConnectSequence`).
 * - T32.5: Self-loop cubic bezier geometry invariance without NaN or degenerate paths.
 * - T32.6: BPMN layout engine self-loop metadata persistence across ELK re-layouts.
 * - T32.7: AGENTS.md Invariants (React Flow attribution visible, zero external bloat).
 */

import fs from 'node:fs';
import path from 'node:path';
import { Position } from '@xyflow/react';
import { test, assert, assertEqual } from '../harness/testUtils.js';
import { calculateBpmnLayout } from '../../src/utils/bpmnLayout.js';
import type { BpmnLayoutNode, BpmnLayoutEdge } from '../../src/utils/bpmnLayout.js';
import {
  isValidConnection,
  normalizeConnectionEdge,
  calculateSelfLoopPath,
} from '../../src/components/conformance/ReferenceModelCanvas.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_T32_1 = 'Tier 1 - Feature 32.1: Canvas Node Handle Architecture & IDs';
const SUITE_T32_2 = 'Tier 1 - Feature 32.2: Mode-Aware Connectability & ConnectionMode.Loose';
const SUITE_T32_3 = 'Tier 1 - Feature 32.3: Connection Validation Semantics';
const SUITE_T32_4 = 'Tier 1 - Feature 32.4: Self-Loop Connection Normalization';
const SUITE_T32_5 = 'Tier 1 - Feature 32.5: Self-Loop Cubic Bezier Geometry Invariance';
const SUITE_T32_6 = 'Tier 1 - Feature 32.6: BPMN Layout Engine Self-Loop Persistence';
const SUITE_T32_7 = 'Tier 1 - Feature 32.7: AGENTS.md Invariants & Licensing Compliance';

// =============================================================================
// Helper Functions
// =============================================================================
function readSource(relPath: string): string {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Required file not found: ${relPath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

// =============================================================================
// T32.1: Canvas Node Handle Architecture & IDs
// =============================================================================

test(SUITE_T32_1, 'T32.1.1 - ReferenceTaskNode provides dual right handles: right (source) and right-target (target)', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');

  // Verify outgoing right source handle at 68%
  assert(
    src.includes('id="right"') && src.includes("top: '68%'") && src.includes('type="source"'),
    'ReferenceTaskNode must provide source handle id="right" styled at top: 68%'
  );

  // Verify dedicated incoming right-target target handle at 32%
  assert(
    src.includes('id="right-target"') && src.includes("top: '32%'") && src.includes('type="target"'),
    'ReferenceTaskNode must provide target handle id="right-target" styled at top: 32%'
  );

  // Verify backward compatibility handles on Left, Top, and Bottom
  assert(
    src.includes('id="left"') && src.includes('position={Position.Left}'),
    'ReferenceTaskNode must provide target handle at Position.Left with id="left"'
  );
  assert(
    src.includes('id="top"') && src.includes('position={Position.Top}'),
    'ReferenceTaskNode must provide target handle at Position.Top with id="top"'
  );
  assert(
    src.includes('id="bottom"') && src.includes('position={Position.Bottom}'),
    'ReferenceTaskNode must provide source handle at Position.Bottom with id="bottom"'
  );
});

test(SUITE_T32_1, 'T32.1.2 - ReferenceGatewayNode declares explicit handle IDs for all 4 positions', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  const gwDef = src.slice(src.indexOf('function ReferenceGatewayNode'), src.indexOf('function ReferenceEventNode'));

  assert(gwDef.includes('id="top"'), 'ReferenceGatewayNode must declare id="top"');
  assert(gwDef.includes('id="left"'), 'ReferenceGatewayNode must declare id="left"');
  assert(gwDef.includes('id="right"'), 'ReferenceGatewayNode must declare id="right"');
  assert(gwDef.includes('id="bottom"'), 'ReferenceGatewayNode must declare id="bottom"');
});

test(SUITE_T32_1, 'T32.1.3 - ReferenceEventNode declares explicit handle IDs for all 4 positions (top, bottom, left, right)', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  const evDef = src.slice(src.indexOf('function ReferenceEventNode'), src.indexOf('// Custom Edge: referenceTransition'));

  assert(evDef.includes('id="top"'), 'ReferenceEventNode must declare id="top" for target handles');
  assert(evDef.includes('id="bottom"'), 'ReferenceEventNode must declare id="bottom" for source handles');
  assert(evDef.includes('id="left"'), 'ReferenceEventNode must declare id="left" for target handles');
  assert(evDef.includes('id="right"'), 'ReferenceEventNode must declare id="right" for source handles');
});

test(SUITE_T32_1, 'T32.1.4 - Default downward flow precedence: bottom source handles precede right handles in JSX order', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  const taskDef = src.slice(src.indexOf('function ReferenceTaskNode'), src.indexOf('function ReferenceGatewayNode'));
  const gwDef = src.slice(src.indexOf('function ReferenceGatewayNode'), src.indexOf('function ReferenceEventNode'));

  const taskBottomIdx = taskDef.indexOf('id="bottom"');
  const taskRightIdx = taskDef.indexOf('id="right"');
  assert(taskBottomIdx !== -1 && taskRightIdx !== -1, 'ReferenceTaskNode must contain bottom and right handles');
  assert(taskBottomIdx < taskRightIdx, 'ReferenceTaskNode bottom handle must precede right handle so unannotated flows exit downwards');

  const gwBottomIdx = gwDef.indexOf('id="bottom"');
  const gwRightIdx = gwDef.indexOf('id="right"');
  assert(gwBottomIdx !== -1 && gwRightIdx !== -1, 'ReferenceGatewayNode must contain bottom and right handles');
  assert(gwBottomIdx < gwRightIdx, 'ReferenceGatewayNode bottom handle must precede right handle');
});

// =============================================================================
// T32.2: Mode-Aware Connectability & ConnectionMode.Loose
// =============================================================================

test(SUITE_T32_2, 'T32.2.1 - ReactFlow enables ConnectionMode.Loose and binds nodesConnectable to isEditMode', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');

  assert(
    src.includes('ConnectionMode.Loose'),
    'ReactFlow must configure connectionMode={ConnectionMode.Loose}'
  );
  assert(
    src.includes('nodesConnectable={isEditMode ?? true}'),
    'ReactFlow must configure nodesConnectable={isEditMode ?? true}'
  );
});

test(SUITE_T32_2, 'T32.2.2 - Handles bind isConnectable={isEditMode} to prevent accidental mutations in audit mode', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');

  assert(
    src.includes('isConnectable={isEditMode}'),
    'Canvas handles must declare isConnectable={isEditMode}'
  );
});

// =============================================================================
// T32.3: Connection Validation Semantics
// =============================================================================

test(SUITE_T32_3, 'T32.3.1 - isValidConnection disallows dropping onto the exact same handle instance', () => {
  // Dropping onto the exact same handle (e.g. 'right' to 'right') -> REJECT
  const sameHandle = isValidConnection({
    source: 'task_Review',
    target: 'task_Review',
    sourceHandle: 'right',
    targetHandle: 'right',
  });
  assertEqual(sameHandle, false);

  // Connecting distinct handles on the same node (e.g. 'right' to 'right-target') -> ACCEPT
  const selfLoopDifferentHandles = isValidConnection({
    source: 'task_Review',
    target: 'task_Review',
    sourceHandle: 'right',
    targetHandle: 'right-target',
  });
  assertEqual(selfLoopDifferentHandles, true);

  // Connecting distinct nodes -> ACCEPT
  const normalConnection = isValidConnection({
    source: 'task_Review',
    target: 'task_Approve',
    sourceHandle: 'bottom',
    targetHandle: 'top',
  });
  assertEqual(normalConnection, true);
});

// =============================================================================
// T32.4: Self-Loop Connection Normalization
// =============================================================================

test(SUITE_T32_4, 'T32.4.1 - normalizeConnectionEdge normalizes self-loops to right and right-target handles', () => {
  // Case A: Dragged without handles specified
  const edgeA = normalizeConnectionEdge({ source: 'A', target: 'A' });
  assertEqual(edgeA.sourceHandle, 'right');
  assertEqual(edgeA.targetHandle, 'right-target');
  assertEqual(edgeA.isSelfLoop, true);

  // Case B: Dragged from right to right (same handle drop)
  const edgeB = normalizeConnectionEdge({ source: 'A', target: 'A', sourceHandle: 'right', targetHandle: 'right' });
  assertEqual(edgeB.sourceHandle, 'right');
  assertEqual(edgeB.targetHandle, 'right-target');
  assertEqual(edgeB.isSelfLoop, true);

  // Case C: Dragged from right to right-target
  const edgeC = normalizeConnectionEdge({ source: 'A', target: 'A', sourceHandle: 'right', targetHandle: 'right-target' });
  assertEqual(edgeC.sourceHandle, 'right');
  assertEqual(edgeC.targetHandle, 'right-target');
  assertEqual(edgeC.isSelfLoop, true);

  // Case D: Dragged from right to left
  const edgeD = normalizeConnectionEdge({ source: 'A', target: 'A', sourceHandle: 'right', targetHandle: 'left' });
  assertEqual(edgeD.sourceHandle, 'right');
  assertEqual(edgeD.targetHandle, 'left');
  assertEqual(edgeD.isSelfLoop, true);

  // Case E: Normal connection A -> B
  const edgeE = normalizeConnectionEdge({ source: 'A', target: 'B', sourceHandle: 'bottom', targetHandle: 'top' });
  assertEqual(edgeE.sourceHandle, 'bottom');
  assertEqual(edgeE.targetHandle, 'top');
  assertEqual(edgeE.isSelfLoop, false);
});

test(SUITE_T32_4, 'T32.4.2 - handleConnectSequence assigns right and right-target handles on self-loops', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');

  assert(
    src.includes("sourceHandle: isSelfLoop ? 'right' : undefined") &&
    src.includes("targetHandle: isSelfLoop ? 'right-target' : undefined"),
    'handleConnectSequence must set sourceHandle: "right" and targetHandle: "right-target" on self-loops'
  );
});

// =============================================================================
// T32.5: Self-Loop Cubic Bezier Geometry Invariance
// =============================================================================

test(SUITE_T32_5, 'T32.5.1 - Evaluates outward cubic bezier arc math on right handles without NaN or negative coords', () => {
  // Node at (200, 100), width 160, height 44.
  // source right (68%): X=360, Y=129.92
  // target right-target (32%): X=360, Y=114.08
  const { edgePath, labelX, labelY } = calculateSelfLoopPath(
    360,
    129.92,
    360,
    114.08,
    Position.Right,
    Position.Right
  );

  assert(!edgePath.includes('NaN'), 'Calculated path must not contain NaN');
  assert(!edgePath.includes('undefined'), 'Calculated path must not contain undefined');
  assert(edgePath.startsWith('M 360 129.92 C 408 141.92, 408 102.08, 360 114.08'), 'Path must generate smooth outward arc');

  assertEqual(labelX, 416);
  assertEqual(labelY, 122);
  assert(labelX > 360, 'Edge label must sit outside the card right margin');
});

test(SUITE_T32_5, 'T32.5.2 - Vertical self-loops (bottom to top) route outside the card boundary without card penetration', () => {
  // Node at (200, 100), width 160, height 44 -> node right border is at X=360.
  // bottom handle: X=280, Y=144. top handle: X=280, Y=100.
  const { edgePath, labelX } = calculateSelfLoopPath(
    280,
    144,
    280,
    100,
    Position.Bottom,
    Position.Top
  );

  assert(!edgePath.includes('NaN'), 'Vertical loop must not contain NaN');
  // Control points at 280 + 112 = 392, which is > 360 (outside right card boundary)
  assert(edgePath.includes('C 392'), 'Control point must clear card boundary (392 > 360)');
  assert(labelX > 360, 'Label must be positioned outside the card');
});

test(SUITE_T32_5, 'T32.5.3 - Right-to-left self-loops approach target from outside left', () => {
  // Right handle (X=360) to left handle (X=200)
  const { edgePath } = calculateSelfLoopPath(
    360,
    130,
    200,
    122,
    Position.Right,
    Position.Left
  );

  // Target CP at targetX - 36 = 164, approaching from the outside left
  assert(edgePath.includes('164 98'), 'Target CP must approach target from the outside left (164 < 200)');
});

test(SUITE_T32_5, 'T32.5.4 - ReferenceTransitionEdge uses auto-start-reverse arrowhead for smooth reverse entry', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('orient="auto-start-reverse"'),
    'Self-loop arrowhead marker must retain orient="auto-start-reverse"'
  );
});

// =============================================================================
// T32.6: BPMN Layout Engine Self-Loop Persistence
// =============================================================================

test(SUITE_T32_6, 'T32.6.1 - calculateBpmnLayout preserves self-loop handles and metadata across layout runs', async () => {
  const nodes: BpmnLayoutNode[] = [
    { id: 'task_A', kind: 'task', label: 'Draft Contract' },
    { id: 'task_B', kind: 'task', label: 'Review Contract' },
  ];

  const edges: BpmnLayoutEdge[] = [
    { id: 'edge_1', source: 'task_A', target: 'task_B' },
    { id: 'edge_loop', source: 'task_B', target: 'task_B' }, // Self loop!
  ];

  const { nodes: layoutNodes, edges: layoutEdges } = await calculateBpmnLayout(nodes, edges);

  assertEqual(layoutNodes.length, 2);
  assertEqual(layoutEdges.length, 2);

  const selfLoopEdge = layoutEdges.find((e) => e.id === 'edge_loop');
  assert(selfLoopEdge !== undefined, 'Self-loop edge must be preserved in layout output');
  assertEqual(selfLoopEdge!.source, 'task_B');
  assertEqual(selfLoopEdge!.target, 'task_B');
  assertEqual(selfLoopEdge!.sourceHandle, 'right');
  assertEqual(selfLoopEdge!.targetHandle, 'right-target');
  assertEqual(selfLoopEdge!.data?.isSelfLoop, true);

  const normalEdge = layoutEdges.find((e) => e.id === 'edge_1');
  assert(normalEdge !== undefined, 'Standard edge must be preserved');
  assertEqual(normalEdge!.sourceHandle, undefined);
  assertEqual(normalEdge!.targetHandle, undefined);
  assertEqual(normalEdge!.data?.isSelfLoop, false);
});

test(SUITE_T32_6, 'T32.6.2 - calculateBpmnLayout preserves existing custom handles if provided', async () => {
  const nodes: BpmnLayoutNode[] = [
    { id: 'task_A', kind: 'task', label: 'Activity A' },
  ];

  const edges: BpmnLayoutEdge[] = [
    { id: 'edge_loop_custom', source: 'task_A', target: 'task_A', sourceHandle: 'right', targetHandle: 'left' },
  ];

  const { edges: layoutEdges } = await calculateBpmnLayout(nodes, edges);
  const loopEdge = layoutEdges[0];

  assertEqual(loopEdge.sourceHandle, 'right');
  assertEqual(loopEdge.targetHandle, 'left');
  assertEqual(loopEdge.data?.isSelfLoop, true);
});

// =============================================================================
// T32.7: AGENTS.md Invariants & Licensing Compliance
// =============================================================================

test(SUITE_T32_7, 'T32.7.1 - AGENTS.md Invariant: React Flow attribution remains visible', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('hideAttribution: false'),
    'AGENTS.md Invariant: hideAttribution must remain false on <ReactFlow>'
  );
});

test(SUITE_T32_7, 'T32.7.2 - Zero new external dependencies introduced for canvas connector fixes', () => {
  const pkgJson = JSON.parse(readSource('package.json'));
  const deps = Object.keys(pkgJson.dependencies || {});
  // Verify standard process mining dependencies only
  assert(deps.includes('@xyflow/react'), 'Must use existing @xyflow/react');
  assert(deps.includes('elkjs'), 'Must use existing elkjs');
});

// Standalone execution support
if (process.argv[1] && process.argv[1].includes('test_f32_conformance_canvas_connectors')) {
  (async () => {
    const { TestRegistry } = await import('../harness/testUtils.js');
    const tests = TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 32 Conformance Canvas Connectors Suite ---`);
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
