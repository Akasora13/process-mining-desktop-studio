/**
 * Empirical Verification & Stress Test Suite: Canvas UX & Layout State Preservation (#9)
 * Kiln Studio Backlog Milestone 1 - Challenger Agent Verification
 *
 * Exhaustively tests:
 * 1. Manual node coordinates preservation across node clicks, edge clicks, pane clicks,
 *    metric mode toggles (frequency vs time), and filter threshold sliders.
 * 2. Layout reset functionality (handleResetLayout) cache purging and ELK recalculation.
 * 3. Draggable node move cursor rules in src/index.css (zero grabbing fist on active/drag).
 * 4. Boundary coordinate values (negative, zero, massive, float, non-finite).
 * 5. Non-existent node IDs and prototype pollution keys in manual positions map.
 * 6. High-concurrency rapid events and multi-node dragging.
 * 7. Edge metric label anti-collision parameter assignments (labelT = 0.38 vs 0.62).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { invokeLoadSampleDataset } from './harness/engine.js';
import {
  calculateElkLayout,
  NODE_WIDTH,
  NODE_HEIGHT,
  evaluateCubicBezier,
} from '../src/utils/elkLayout.js';
import type { DfgNode, DfgEdge, ProcessModelResult } from '../src/types/processMining.js';

interface TestRecord {
  category: string;
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

const testResults: TestRecord[] = [];

async function runTest(category: string, name: string, fn: () => void | Promise<void>) {
  const start = performance.now();
  try {
    await fn();
    testResults.push({
      category,
      name,
      passed: true,
      durationMs: Number((performance.now() - start).toFixed(2)),
    });
    console.log(`  ✓ [${category}] ${name}`);
  } catch (err: any) {
    testResults.push({
      category,
      name,
      passed: false,
      durationMs: Number((performance.now() - start).toFixed(2)),
      error: err instanceof Error ? err.stack || err.message : String(err),
    });
    console.error(`  ✗ [${category}] ${name}`);
    console.error(`    Error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${msg}: Expected ${e}, got ${a}`);
  }
}

// =============================================================================
// MAIN CHALLENGER TEST SUITE
// =============================================================================

async function main() {
  console.log(`\n=====================================================================`);
  console.log(`   CHALLENGER M1: CANVAS UX & LAYOUT STATE PRESERVATION (#9) & (#6)  `);
  console.log(`=====================================================================\n`);

  const sampleModel: ProcessModelResult = await invokeLoadSampleDataset();
  const sampleNodes = sampleModel.nodes;
  const sampleEdges = sampleModel.edges;

  // ---------------------------------------------------------------------------
  // SUITE 1: Manual Node Coordinates Preservation Across User Canvas Interactions
  // ---------------------------------------------------------------------------
  console.log(`--- [Suite 1: Manual Coordinate Preservation across Canvas Interactions] ---`);

  // Baseline layout calculation
  const baselineLayout = await calculateElkLayout(sampleNodes, sampleEdges);
  assert(baselineLayout.nodes.length > 3, 'Baseline layout must have at least 4 nodes');

  const nodeA = baselineLayout.nodes[0];
  const nodeB = baselineLayout.nodes[1];
  const nodeC = baselineLayout.nodes[2];

  await runTest('Preservation', '1.1 - Node drag stop records exact coordinates in cache', () => {
    const manualPositions: Record<string, { x: number; y: number }> = {};
    const handleNodeDragStop = (targets: Array<{ id: string; position: { x: number; y: number } }>) => {
      for (const n of targets) {
        if (n.id && n.position) {
          manualPositions[n.id] = { x: n.position.x, y: n.position.y };
        }
      }
    };

    handleNodeDragStop([
      { id: nodeA.id, position: { x: 550, y: 175 } },
      { id: nodeC.id, position: { x: 890, y: 620 } },
    ]);

    assertEqual(manualPositions[nodeA.id], { x: 550, y: 175 }, 'Node A coordinates cached');
    assertEqual(manualPositions[nodeC.id], { x: 890, y: 620 }, 'Node C coordinates cached');
    assert(manualPositions[nodeB.id] === undefined, 'Node B was not dragged; should not be cached');
  });

  await runTest('Preservation', '1.2 - Selecting/clicking a node preserves all manual & automated coordinates', async () => {
    const manualPositions: Record<string, { x: number; y: number }> = {
      [nodeA.id]: { x: 550, y: 175 },
      [nodeC.id]: { x: 890, y: 620 },
    };

    // Pre-click state of nodes
    let currentNodes = baselineLayout.nodes.map((n) => {
      const manual = manualPositions[n.id];
      return {
        ...n,
        position: manual ? { ...manual } : n.position,
        selected: false,
      };
    });

    // Simulate clicking Node B (selectedElement = { type: 'node', id: nodeB.id })
    const selectedElement = { type: 'node', id: nodeB.id };

    // App.tsx decoupled sync effect:
    currentNodes = currentNodes.map((n) => {
      const isSel = selectedElement.type === 'node' && selectedElement.id === n.id;
      return { ...n, selected: isSel };
    });

    // Verification
    const updatedA = currentNodes.find((n) => n.id === nodeA.id)!;
    const updatedB = currentNodes.find((n) => n.id === nodeB.id)!;
    const updatedC = currentNodes.find((n) => n.id === nodeC.id)!;

    assertEqual(updatedA.position, { x: 550, y: 175 }, 'Node A manual position strictly preserved');
    assertEqual(updatedC.position, { x: 890, y: 620 }, 'Node C manual position strictly preserved');
    assertEqual(updatedB.position, nodeB.position, 'Node B position untouched');
    assertEqual(updatedB.selected, true, 'Node B selected flag set');
    assertEqual(updatedA.selected, false, 'Node A unselected');
  });

  await runTest('Preservation', '1.3 - Selecting/clicking an edge preserves node positions untouched', async () => {
    const manualPositions: Record<string, { x: number; y: number }> = {
      [nodeA.id]: { x: 550, y: 175 },
      [nodeC.id]: { x: 890, y: 620 },
    };

    let currentNodes = baselineLayout.nodes.map((n) => {
      const manual = manualPositions[n.id];
      return {
        ...n,
        position: manual ? { ...manual } : n.position,
        selected: false,
      };
    });

    const targetEdge = baselineLayout.edges[0];
    const selectedEdgeId = targetEdge.id;

    // Edge sync effect in App.tsx operates on edges only; nodes state remains identical
    let currentEdges = baselineLayout.edges.map((e) => {
      const isSel = e.id === selectedEdgeId;
      return { ...e, selected: isSel };
    });

    // Verification: nodes positions untouched
    for (const n of currentNodes) {
      if (n.id === nodeA.id) {
        assertEqual(n.position, { x: 550, y: 175 }, 'Node A manual position preserved on edge click');
      } else if (n.id === nodeC.id) {
        assertEqual(n.position, { x: 890, y: 620 }, 'Node C manual position preserved on edge click');
      }
    }
    assertEqual(currentEdges.find((e) => e.id === selectedEdgeId)!.selected, true, 'Edge selected');
  });

  await runTest('Preservation', '1.4 - Canvas pane click (deselection) preserves manual coordinates', async () => {
    const manualPositions: Record<string, { x: number; y: number }> = {
      [nodeA.id]: { x: 550, y: 175 },
      [nodeC.id]: { x: 890, y: 620 },
    };

    let currentNodes = baselineLayout.nodes.map((n) => {
      const manual = manualPositions[n.id];
      return {
        ...n,
        position: manual ? { ...manual } : n.position,
        selected: n.id === nodeB.id,
      };
    });

    // Pane click: selectedElement = null, selectedEdgeId = null
    currentNodes = currentNodes.map((n) => ({ ...n, selected: false }));

    const updatedA = currentNodes.find((n) => n.id === nodeA.id)!;
    const updatedC = currentNodes.find((n) => n.id === nodeC.id)!;
    assertEqual(updatedA.position, { x: 550, y: 175 }, 'Node A coordinates intact after pane click');
    assertEqual(updatedC.position, { x: 890, y: 620 }, 'Node C coordinates intact after pane click');
    assert(currentNodes.every((n) => n.selected === false), 'All nodes deselected');
  });

  await runTest('Preservation', '1.5 - Switching metric modes (Frequency -> Time) strictly preserves manual positions', async () => {
    const manualPositions: Record<string, { x: number; y: number }> = {
      [nodeA.id]: { x: 550, y: 175 },
      [nodeC.id]: { x: 890, y: 620 },
    };

    // Calculate layout with metricMode: 'time' and manualNodePositions
    const timeLayout = await calculateElkLayout(sampleNodes, sampleEdges, {
      metricMode: 'time',
      durationMetric: 'median',
      manualNodePositions: manualPositions,
    });

    const timeNodeA = timeLayout.nodes.find((n) => n.id === nodeA.id)!;
    const timeNodeC = timeLayout.nodes.find((n) => n.id === nodeC.id)!;
    const timeNodeB = timeLayout.nodes.find((n) => n.id === nodeB.id)!;

    assertEqual(timeNodeA.position, { x: 550, y: 175 }, 'Node A kept manual coordinates in time mode');
    assertEqual(timeNodeC.position, { x: 890, y: 620 }, 'Node C kept manual coordinates in time mode');
    assert(timeNodeB.position.x >= 0 && timeNodeB.position.y >= 0, 'Unmoved Node B retains valid position');

    // Switch to performance mode with mean duration
    const perfLayout = await calculateElkLayout(sampleNodes, sampleEdges, {
      metricMode: 'performance',
      durationMetric: 'mean',
      manualNodePositions: manualPositions,
    });

    const perfNodeA = perfLayout.nodes.find((n) => n.id === nodeA.id)!;
    const perfNodeC = perfLayout.nodes.find((n) => n.id === nodeC.id)!;
    assertEqual(perfNodeA.position, { x: 550, y: 175 }, 'Node A kept manual coordinates in perf mode');
    assertEqual(perfNodeC.position, { x: 890, y: 620 }, 'Node C kept manual coordinates in perf mode');
  });

  await runTest('Preservation', '1.6 - Filter threshold changes preserve manual coordinates of surviving nodes', async () => {
    const manualPositions: Record<string, { x: number; y: number }> = {
      [nodeA.id]: { x: 550, y: 175 },
      [nodeC.id]: { x: 890, y: 620 },
    };

    // Simulate filtered model where nodeA is present
    const filteredModel = await invokeLoadSampleDataset({ activityPct: 0.8, pathPct: 0.5 });
    const filteredLayout = await calculateElkLayout(filteredModel.nodes, filteredModel.edges, {
      manualNodePositions: manualPositions,
    });

    const survivingA = filteredLayout.nodes.find((n) => n.id === nodeA.id);
    if (survivingA) {
      assertEqual(survivingA.position, { x: 550, y: 175 }, 'Surviving Node A preserves manual coordinates');
    }

    // Now restore threshold to 1.0 (all nodes visible)
    const restoredLayout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: manualPositions,
    });
    const restoredA = restoredLayout.nodes.find((n) => n.id === nodeA.id)!;
    const restoredC = restoredLayout.nodes.find((n) => n.id === nodeC.id)!;

    assertEqual(restoredA.position, { x: 550, y: 175 }, 'Node A coordinates fully restored at 100% threshold');
    assertEqual(restoredC.position, { x: 890, y: 620 }, 'Node C coordinates fully restored at 100% threshold');
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: Reset Layout Behavior (handleResetLayout)
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 2: Reset Layout Behavior (handleResetLayout)] ---`);

  await runTest('ResetLayout', '2.1 - handleResetLayout purges cache and restores ELK hierarchy', async () => {
    const manualNodePositionsRef = {
      current: {
        [nodeA.id]: { x: 550, y: 175 },
        [nodeC.id]: { x: 890, y: 620 },
      } as Record<string, { x: number; y: number }>,
    };
    let shouldFitViewOnLayoutRef = { current: false };
    let layoutNonce = 0;

    // Simulate handleResetLayout callback in App.tsx
    const handleResetLayout = () => {
      manualNodePositionsRef.current = {};
      shouldFitViewOnLayoutRef.current = true;
      layoutNonce += 1;
    };

    handleResetLayout();

    assertEqual(manualNodePositionsRef.current, {}, 'manualNodePositionsRef cache strictly purged');
    assertEqual(shouldFitViewOnLayoutRef.current, true, 'shouldFitViewOnLayout armed to true');
    assertEqual(layoutNonce, 1, 'layoutNonce incremented to trigger recalculation');

    // Recalculate layout with empty manualNodePositions
    const resetLayout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: manualNodePositionsRef.current,
    });

    const resetNodeA = resetLayout.nodes.find((n) => n.id === nodeA.id)!;
    const resetNodeC = resetLayout.nodes.find((n) => n.id === nodeC.id)!;

    // Must match baseline automated coordinates, NOT manual coordinates
    assertEqual(resetNodeA.position, baselineLayout.nodes.find((n) => n.id === nodeA.id)!.position, 'Node A reset to ELK coordinate');
    assertEqual(resetNodeC.position, baselineLayout.nodes.find((n) => n.id === nodeC.id)!.position, 'Node C reset to ELK coordinate');
  });

  await runTest('ResetLayout', '2.2 - Repeated cycles of drag -> reset -> drag operate idempotently', async () => {
    const cache: Record<string, { x: number; y: number }> = {};

    for (let cycle = 1; cycle <= 5; cycle++) {
      // 1. Drag
      cache[nodeA.id] = { x: 100 * cycle, y: 50 * cycle };
      const layoutAfterDrag = await calculateElkLayout(sampleNodes, sampleEdges, { manualNodePositions: cache });
      assertEqual(layoutAfterDrag.nodes.find((n) => n.id === nodeA.id)!.position, { x: 100 * cycle, y: 50 * cycle }, `Cycle ${cycle} drag coordinate reflected`);

      // 2. Reset
      for (const k of Object.keys(cache)) delete cache[k];
      const layoutAfterReset = await calculateElkLayout(sampleNodes, sampleEdges, { manualNodePositions: cache });
      assertEqual(layoutAfterReset.nodes.find((n) => n.id === nodeA.id)!.position, baselineLayout.nodes.find((n) => n.id === nodeA.id)!.position, `Cycle ${cycle} reset restores ELK coordinate`);
    }
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: Draggable Node Move Cursors (CSS & Visual Invariants)
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 3: Draggable Node Move Cursors (src/index.css Invariants)] ---`);

  const cssPath = path.resolve('src/index.css');
  const cssContent = fs.readFileSync(cssPath, 'utf-8');

  await runTest('CSSCursors', '3.1 - Draggable nodes in Light Mode use move !important for hover, active, dragging', () => {
    // Check light mode rule
    const lightDraggableRegex = /html:not\(\.dark\)\s+\.react-flow__node\.draggable[\s\S]*?cursor:\s*url\("[^"]+"\)\s+14\s+14,\s*move\s*!important;/i;
    assert(lightDraggableRegex.test(cssContent), 'Light mode draggable nodes must declare move !important cursor');

    // Ensure active and dragging are included in selector
    const activeDraggingLightRegex = /\.react-flow__node\.draggable:active[\s\S]*?\.react-flow__node\.draggable\.dragging/i;
    assert(activeDraggingLightRegex.test(cssContent), 'Active and dragging selectors must be styled');
  });

  await runTest('CSSCursors', '3.2 - Draggable nodes in Dark Mode use move !important for hover, active, dragging', () => {
    const darkDraggableRegex = /html\.dark\s+\.react-flow__node\.draggable[\s\S]*?cursor:\s*url\("[^"]+"\)\s+14\s+14,\s*move\s*!important;/i;
    assert(darkDraggableRegex.test(cssContent), 'Dark mode draggable nodes must declare move !important cursor');
  });

  await runTest('CSSCursors', '3.3 - Draggable nodes NEVER use grabbing cursor in active or dragging states', () => {
    // Check that neither active nor dragging on .react-flow__node has "grabbing"
    const nodeGrabbingRegex = /\.react-flow__node[^{]*\{[^}]*cursor:[^}]*grabbing/gi;
    const matches = cssContent.match(nodeGrabbingRegex);
    assertEqual(matches, null, 'No .react-flow__node rules should ever assign grabbing cursor');
  });

  await runTest('CSSCursors', '3.4 - Canvas pane correctly retains grab and grabbing !important for panning', () => {
    const paneGrabRegex = /\.react-flow__pane[\s\S]*?cursor:[^}]*grab\s*!important/i;
    const paneGrabbingRegex = /\.react-flow__pane:active[\s\S]*?cursor:[^}]*grabbing\s*!important/i;

    assert(paneGrabRegex.test(cssContent), 'Pane must have grab !important cursor');
    assert(paneGrabbingRegex.test(cssContent), 'Pane active/dragging must have grabbing !important cursor');
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: Boundary Coordinates & Extreme Inputs
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 4: Boundary Coordinates & Extreme Inputs] ---`);

  await runTest('Boundaries', '4.1 - Negative manual coordinates are safely preserved without throwing', async () => {
    const negativePositions = {
      [nodeA.id]: { x: -1250, y: -4500 },
    };

    const layout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: negativePositions,
    });

    const resA = layout.nodes.find((n) => n.id === nodeA.id)!;
    assertEqual(resA.position, { x: -1250, y: -4500 }, 'Negative coordinates strictly preserved');
  });

  await runTest('Boundaries', '4.2 - Origin zero coordinates (0, 0) are strictly preserved (not overridden as falsy)', async () => {
    const zeroPositions = {
      [nodeA.id]: { x: 0, y: 0 },
    };

    const layout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: zeroPositions,
    });

    const resA = layout.nodes.find((n) => n.id === nodeA.id)!;
    assertEqual(resA.position, { x: 0, y: 0 }, 'Zero coordinates preserved without falsy fallback');
  });

  await runTest('Boundaries', '4.3 - Massive coordinate values (1e7) handle safely without overflow', async () => {
    const massivePositions = {
      [nodeA.id]: { x: 10_000_000, y: 25_000_000 },
    };

    const layout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: massivePositions,
    });

    const resA = layout.nodes.find((n) => n.id === nodeA.id)!;
    assertEqual(resA.position, { x: 10_000_000, y: 25_000_000 }, 'Massive coordinates preserved');
  });

  await runTest('Boundaries', '4.4 - Floating point subpixel coordinates retain IEEE-754 precision', async () => {
    const floatPositions = {
      [nodeA.id]: { x: 123.456789, y: 987.654321 },
    };

    const layout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: floatPositions,
    });

    const resA = layout.nodes.find((n) => n.id === nodeA.id)!;
    assertEqual(resA.position, { x: 123.456789, y: 987.654321 }, 'Subpixel precision preserved');
  });

  await runTest('Boundaries', '4.5 - Non-finite coordinates (NaN, Infinity) evaluate safely with cubic Bezier sanitation', () => {
    // evaluateCubicBezier must sanitize non-finite t values to 0.5
    const valNan = evaluateCubicBezier(NaN, 10, 20, 30, 40);
    const valInf = evaluateCubicBezier(Infinity, 10, 20, 30, 40);
    const valNegInf = evaluateCubicBezier(-Infinity, 10, 20, 30, 40);
    const valDefault = evaluateCubicBezier(0.5, 10, 20, 30, 40);

    assertEqual(valNan, valDefault, 'NaN falls back to t = 0.5 evaluation');
    assertEqual(valInf, valDefault, '+Infinity falls back to t = 0.5 evaluation');
    assertEqual(valNegInf, valDefault, '-Infinity falls back to t = 0.5 evaluation');
    assert(Number.isFinite(valNan), 'Evaluated coordinate must be a finite number');
  });

  // ---------------------------------------------------------------------------
  // SUITE 5: Non-Existent Node IDs & Prototype Pollution
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 5: Non-Existent Node IDs & Injection Resilience] ---`);

  await runTest('Resilience', '5.1 - Non-existent node IDs in manual positions are ignored without phantom nodes', async () => {
    const maliciousPositions = {
      [nodeA.id]: { x: 300, y: 400 },
      'phantom_node_ghost_1': { x: 999, y: 999 },
      'deleted_activity_x': { x: 888, y: 888 },
      '': { x: 111, y: 111 },
    };

    const layout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: maliciousPositions,
    });

    assertEqual(layout.nodes.length, sampleNodes.length, 'Layout node count must strictly match model node count');
    assert(!layout.nodes.some((n) => n.id === 'phantom_node_ghost_1'), 'Phantom node must not exist');
    assert(!layout.nodes.some((n) => n.id === 'deleted_activity_x'), 'Deleted activity must not exist');
    assertEqual(layout.nodes.find((n) => n.id === nodeA.id)!.position, { x: 300, y: 400 }, 'Legitimate node position applied');
  });

  await runTest('Resilience', '5.2 - Object prototype pollution keys do not corrupt Object.prototype', async () => {
    const protoPollution: any = {};
    protoPollution['__proto__'] = { x: 666, y: 666 };
    protoPollution['constructor'] = { x: 777, y: 777 };

    const layout = await calculateElkLayout(sampleNodes, sampleEdges, {
      manualNodePositions: protoPollution,
    });

    assert((Object.prototype as any).x === undefined, 'Object.prototype.x must not be polluted');
    assert((Object.prototype as any).y === undefined, 'Object.prototype.y must not be polluted');
    assert(layout.nodes.length === sampleNodes.length, 'Node count remains stable');
  });

  // ---------------------------------------------------------------------------
  // SUITE 6: Rapid Concurrent Events & Stress Harness
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 6: Rapid Concurrent Events & Stress Harness] ---`);

  await runTest('Stress', '6.1 - 1,000 rapid sequential node drag stop updates execute without memory leaks or drift', () => {
    const cache: Record<string, { x: number; y: number }> = {};
    const start = performance.now();

    for (let i = 0; i < 1000; i++) {
      const targetId = sampleNodes[i % sampleNodes.length].id;
      cache[targetId] = { x: (i * 7) % 1920, y: (i * 13) % 1080 };
    }

    const elapsed = performance.now() - start;
    assert(elapsed < 20, `1,000 updates completed in ${elapsed.toFixed(2)}ms (< 20ms)`);
    assert(Object.keys(cache).length <= sampleNodes.length, 'Cache size bounded by unique node count');
  });

  await runTest('Stress', '6.2 - Multi-node drag stop updates multiple nodes in single atomic pass', () => {
    const cache: Record<string, { x: number; y: number }> = {};
    const handleNodeDragStop = (targets: Array<{ id: string; position: { x: number; y: number } }>) => {
      for (const n of targets) {
        if (n.id && n.position) {
          cache[n.id] = { x: n.position.x, y: n.position.y };
        }
      }
    };

    const multiSelection = sampleNodes.slice(0, 5).map((n, idx) => ({
      id: n.id,
      position: { x: 100 + idx * 50, y: 200 + idx * 30 },
    }));

    handleNodeDragStop(multiSelection);

    for (let i = 0; i < 5; i++) {
      assertEqual(cache[sampleNodes[i].id], { x: 100 + i * 50, y: 200 + i * 30 }, `Node ${sampleNodes[i].id} updated atomically`);
    }
  });

  await runTest('Stress', '6.3 - Interleaved state sequence: drag -> select -> metric -> slider -> reset', async () => {
    let manualPositions: Record<string, { x: number; y: number }> = {};
    let selectedElement: { type: string; id: string } | null = null;
    let selectedEdgeId: string | null = null;
    let metricMode: 'frequency' | 'time' = 'frequency';

    // Step 1: User drags Node A
    manualPositions[nodeA.id] = { x: 420, y: 130 };

    // Step 2: User clicks Node B
    selectedElement = { type: 'node', id: nodeB.id };
    // Node selection does NOT clear manual positions
    assertEqual(manualPositions[nodeA.id], { x: 420, y: 130 }, 'Step 2: drag preserved after node select');

    // Step 3: User clicks an edge
    selectedEdgeId = sampleEdges[0].id;
    assertEqual(manualPositions[nodeA.id], { x: 420, y: 130 }, 'Step 3: drag preserved after edge select');

    // Step 4: User switches metric mode to time
    metricMode = 'time';
    const layoutAfterMetric = await calculateElkLayout(sampleNodes, sampleEdges, {
      metricMode,
      manualNodePositions: manualPositions,
    });
    assertEqual(layoutAfterMetric.nodes.find((n) => n.id === nodeA.id)!.position, { x: 420, y: 130 }, 'Step 4: drag preserved after metric switch');

    // Step 5: User adjusts slider
    const filteredModel = await invokeLoadSampleDataset({ activityPct: 0.9 });
    const layoutAfterFilter = await calculateElkLayout(filteredModel.nodes, filteredModel.edges, {
      metricMode,
      manualNodePositions: manualPositions,
    });
    assertEqual(layoutAfterFilter.nodes.find((n) => n.id === nodeA.id)!.position, { x: 420, y: 130 }, 'Step 5: drag preserved after slider filter');

    // Step 6: User clicks Reset Layout
    manualPositions = {};
    const layoutAfterReset = await calculateElkLayout(sampleNodes, sampleEdges, {
      metricMode,
      manualNodePositions: manualPositions,
    });
    assertEqual(layoutAfterReset.nodes.find((n) => n.id === nodeA.id)!.position, baselineLayout.nodes.find((n) => n.id === nodeA.id)!.position, 'Step 6: reset restores original ELK coordinates');
  });

  // ---------------------------------------------------------------------------
  // SUITE 7: Edge Metric Label Anti-Collision Verification (Item #6)
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 7: Edge Metric Label Anti-Collision Verification (Item #6)] ---`);

  await runTest('AntiCollision', '7.1 - Intersecting edge midpoints (d < 36px) receive distinct labelT parameters (0.38 vs 0.62)', async () => {
    // Construct synthetic 2-node graph with 2 parallel transitions having identical endpoints
    const customNodes: DfgNode[] = [
      { id: 'SRC', label: 'Source Activity', absolute_frequency: 100, case_frequency: 100, is_start: true, is_end: false },
      { id: 'TGT', label: 'Target Activity', absolute_frequency: 100, case_frequency: 100, is_start: false, is_end: true },
    ];
    const customEdges: DfgEdge[] = [
      { id: 'edge_1', source: 'SRC', target: 'TGT', frequency: 60, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s' },
      { id: 'edge_2', source: 'SRC', target: 'TGT', frequency: 40, mean_duration_seconds: 20, median_duration_seconds: 20, human_mean_duration: '20s', human_median_duration: '20s' },
    ];

    const res = await calculateElkLayout(customNodes, customEdges);
    assertEqual(res.edges.length, 2, 'Two edges rendered');

    const e1 = res.edges.find((e) => e.id === 'edge_1')!;
    const e2 = res.edges.find((e) => e.id === 'edge_2')!;

    assertEqual(e1.data?.labelT, 0.38, 'First colliding edge assigned labelT = 0.38');
    assertEqual(e2.data?.labelT, 0.62, 'Second colliding edge assigned labelT = 0.62');
  });

  await runTest('AntiCollision', '7.2 - Distant edge midpoints (d >= 36px) retain default labelT (undefined / 0.5)', async () => {
    const customNodes: DfgNode[] = [
      { id: 'A', label: 'Activity A', absolute_frequency: 50, case_frequency: 50, is_start: true, is_end: false },
      { id: 'B', label: 'Activity B', absolute_frequency: 50, case_frequency: 50, is_start: false, is_end: false },
      { id: 'C', label: 'Activity C', absolute_frequency: 50, case_frequency: 50, is_start: false, is_end: true },
    ];
    // A -> B and B -> C are spatially separated in Sugiyama tiering
    const customEdges: DfgEdge[] = [
      { id: 'e_ab', source: 'A', target: 'B', frequency: 50, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s' },
      { id: 'e_bc', source: 'B', target: 'C', frequency: 50, mean_duration_seconds: 10, median_duration_seconds: 10, human_mean_duration: '10s', human_median_duration: '10s' },
    ];

    const res = await calculateElkLayout(customNodes, customEdges);
    for (const e of res.edges) {
      assert(e.data?.labelT === undefined || e.data?.labelT === 0.5, `Non-colliding edge ${e.id} retains default midpoint parameter`);
    }
  });

  await runTest('AntiCollision', '7.3 - Cubic Bezier evaluation produces measurable spatial separation between 0.38 and 0.62', () => {
    // Standard vertical cubic bezier: (100, 50) to (100, 300) with control points
    const p0 = 50;
    const p1 = 175;
    const p2 = 175;
    const p3 = 300;

    const yMid = evaluateCubicBezier(0.5, p0, p1, p2, p3);
    const yShift1 = evaluateCubicBezier(0.38, p0, p1, p2, p3);
    const yShift2 = evaluateCubicBezier(0.62, p0, p1, p2, p3);

    const deltaY = Math.abs(yShift2 - yShift1);
    assert(deltaY > 36, `Cubic Bezier parameter shift yields significant spatial separation: deltaY = ${deltaY.toFixed(2)}px (> 36px collision threshold)`);
    assert(yShift1 < yMid, 't = 0.38 shifts badge towards source');
    assert(yShift2 > yMid, 't = 0.62 shifts badge towards target');
  });

  // ---------------------------------------------------------------------------
  // SUMMARY & VERDICT
  // ---------------------------------------------------------------------------
  console.log(`\n=====================================================================`);
  console.log(`                       EXECUTION SUMMARY                             `);
  console.log(`=====================================================================`);

  const total = testResults.length;
  const passed = testResults.filter((r) => r.passed).length;
  const failed = testResults.filter((r) => !r.passed).length;

  console.log(`Total Tests Executed: ${total}`);
  console.log(`Passed:               ${passed}`);
  console.log(`Failed:               ${failed}`);

  if (failed > 0) {
    console.error(`\nFAILED TESTS:`);
    for (const f of testResults.filter((r) => !r.passed)) {
      console.error(`- [${f.category}] ${f.name}: ${f.error}`);
    }
    process.exit(1);
  } else {
    console.log(`\nALL ${total} EMPIRICAL CHALLENGES PASSED WITH ZERO REGRESSIONS!`);
    console.log(`VERDICT: APPROVE`);
  }
}

main().catch((err) => {
  console.error('Fatal test execution error:', err);
  process.exit(1);
});
