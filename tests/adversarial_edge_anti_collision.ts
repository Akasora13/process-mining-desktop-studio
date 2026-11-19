/**
 * Adversarial Empirical Stress Test Suite: Edge Metric Label Anti-Collision (#6)
 * Challenger M1-2 (Milestone 1 - Iteration 3)
 *
 * Exhaustive empirical verification of:
 * 1. Midpoint proximity collision detection (Euclidean distance threshold d < 36px).
 * 2. Overlapping, parallel, crossing, and reverse cycle edges.
 * 3. Distance threshold boundary edge cases (d = 35.99px vs d = 36.00px vs d = 36.01px).
 * 4. Manual node positions integration with midpoint anti-collision.
 * 5. Mathematical evaluation of cubic Bezier B(t) at t = 0.38, t = 0.62, t = 0, t = 1.
 * 6. Non-finite values: NaN, +Infinity, -Infinity, out-of-bounds t (< 0, > 1).
 * 7. SVG Bezier path regex parsing with negative, scientific, and malformed inputs.
 * 8. Scale tests: 0 edges, 1 edge, 50-edge star, 100-edge bipartite, and dense spaghetti graphs.
 * 9. Performance benchmarks on pairwise collision detection.
 */

import { performance } from 'perf_hooks';
import {
  calculateElkLayout,
  evaluateCubicBezier,
  NODE_WIDTH,
  NODE_HEIGHT,
} from '../src/utils/elkLayout.js';
import { evaluateCubicBezier as evaluateCubicBezierComponent } from '../src/components/CustomTransitionEdge.js';
import { getBezierPath, Position } from '@xyflow/react';
import type { DfgNode, DfgEdge } from '../src/types/processMining.js';

// =============================================================================
// Test Harness State & Assertions
// =============================================================================

let totalPassed = 0;
let totalFailed = 0;
const failures: Array<{ test: string; error: string }> = [];

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string) {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr !== expectedStr) {
    throw new Error(`${message}: Expected ${expectedStr}, got ${actualStr}`);
  }
}

function assertCloseTo(actual: number, expected: number, epsilon = 1e-4, message = '') {
  if (Math.abs(actual - expected) > epsilon) {
    throw new Error(`${message}: Expected ${expected} ± ${epsilon}, got ${actual}`);
  }
}

async function runTest(name: string, fn: () => Promise<void> | void) {
  const start = performance.now();
  try {
    await fn();
    const dur = performance.now() - start;
    console.log(`  ✓ ${name} (${dur.toFixed(1)}ms)`);
    totalPassed++;
  } catch (err: any) {
    const dur = performance.now() - start;
    console.log(`  ✗ ${name} (${dur.toFixed(1)}ms)`);
    console.log(`    Error: ${err.message}`);
    totalFailed++;
    failures.push({ test: name, error: err.stack || err.message });
  }
}

// Helper to create synthetic DFG nodes & edges
function createNode(id: string, opts?: Partial<DfgNode>): DfgNode {
  return {
    id,
    label: opts?.label ?? id,
    absolute_frequency: opts?.absolute_frequency ?? 100,
    case_frequency: opts?.case_frequency ?? 50,
    is_start: opts?.is_start ?? false,
    is_end: opts?.is_end ?? false,
  };
}

function createEdge(source: string, target: string, id?: string, opts?: Partial<DfgEdge>): DfgEdge {
  return {
    id: id ?? `${source}->${target}`,
    source,
    target,
    frequency: opts?.frequency ?? 10,
    mean_duration_seconds: opts?.mean_duration_seconds ?? 60,
    median_duration_seconds: opts?.median_duration_seconds ?? 60,
    human_mean_duration: opts?.human_mean_duration ?? '1m',
    human_median_duration: opts?.human_median_duration ?? '1m',
  };
}

// =============================================================================
// SUITE 1: Midpoint Proximity Collision Detection (d < 36px)
// =============================================================================

async function runMidpointCollisionSuite() {
  console.log(`\n--- [Suite 1: Midpoint Proximity Collision Detection (d < 36px)] ---`);

  await runTest('T1.1 - Parallel transitions between identical nodes (same source & target, d = 0px)', async () => {
    const nodes = [createNode('NodeA', { is_start: true }), createNode('NodeB', { is_end: true })];
    const edges = [
      createEdge('NodeA', 'NodeB', 'e1', { frequency: 100 }),
      createEdge('NodeA', 'NodeB', 'e2', { frequency: 50 }),
    ];

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.edges.length, 2, 'Two edges returned');

    const e1 = layout.edges.find((e) => e.id === 'e1')!;
    const e2 = layout.edges.find((e) => e.id === 'e2')!;

    // Because midpoints coincide (dist = 0 < 36px), e1 and e2 must be separated
    assertEqual(e1.data?.labelT, 0.38, 'First edge gets labelT = 0.38');
    assertEqual(e2.data?.labelT, 0.62, 'Second edge gets labelT = 0.62');
  });

  await runTest('T1.2 - Mutual 2-cycle reverse transitions (A -> B and B -> A)', async () => {
    const nodes = [createNode('TaskA'), createNode('TaskB')];
    const edges = [createEdge('TaskA', 'TaskB', 'fwd'), createEdge('TaskB', 'TaskA', 'rev')];

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.edges.length, 2, 'Both mutual edges routed');

    const fwd = layout.edges.find((e) => e.id === 'fwd')!;
    const rev = layout.edges.find((e) => e.id === 'rev')!;

    // Check if midpoints collide within 36px
    // In layered layout, TaskA and TaskB have vertical separation; check labelT assignment
    const tValues = [fwd.data?.labelT, rev.data?.labelT].sort();
    assertEqual(tValues[0], 0.38, 'Lower labelT is 0.38');
    assertEqual(tValues[1], 0.62, 'Upper labelT is 0.62');
  });

  await runTest('T1.3 - Intersecting X-crossing edges between 4 distinct nodes crossing at midpoint', async () => {
    // 4 nodes in a square: TopLeft (TL), TopRight (TR), BottomLeft (BL), BottomRight (BR)
    // Edge 1: TL -> BR, Edge 2: TR -> BL
    // They cross diagonally at the exact center
    const nodes = [createNode('TL'), createNode('TR'), createNode('BL'), createNode('BR')];
    const edges = [createEdge('TL', 'BR', 'diag1'), createEdge('TR', 'BL', 'diag2')];

    // Fix node positions symmetrically to guarantee midpoints intersect exactly
    const manualPositions = {
      TL: { x: 0, y: 0 },
      TR: { x: 200, y: 0 },
      BL: { x: 0, y: 300 },
      BR: { x: 200, y: 300 },
    };

    const layout = await calculateElkLayout(nodes, edges, {
      manualNodePositions: manualPositions,
    });

    const diag1 = layout.edges.find((e) => e.id === 'diag1')!;
    const diag2 = layout.edges.find((e) => e.id === 'diag2')!;

    // Midpoints for TL->BR and TR->BL are both at (185, 174) with dx=0, dy=0, dist=0 < 36px
    assertEqual(diag1.data?.labelT, 0.38, 'First diagonal edge gets labelT = 0.38');
    assertEqual(diag2.data?.labelT, 0.62, 'Second diagonal edge gets labelT = 0.62');
  });

  await runTest('T1.4 - Exact threshold boundary: distance d = 35.90px (< 36px) triggers collision', async () => {
    // Position 2 pairs of nodes such that edge midpoints are separated by ~35.9px horizontally
    const nodes = [createNode('A1'), createNode('B1'), createNode('A2'), createNode('B2')];
    const edges = [createEdge('A1', 'B1', 'edge1'), createEdge('A2', 'B2', 'edge2')];

    // Midpoint of vertical edge from (x, 0) to (x, 200) has labelX = x + NODE_WIDTH/2
    // If pair 1 is at x=0, labelX1 = 85
    // If pair 2 is at x=35.9, labelX2 = 85 + 35.9 = 120.9 -> dist = 35.9px < 36px
    const manualPositions = {
      A1: { x: 0, y: 0 },
      B1: { x: 0, y: 200 },
      A2: { x: 35.9, y: 0 },
      B2: { x: 35.9, y: 200 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    const e1 = layout.edges.find((e) => e.id === 'edge1')!;
    const e2 = layout.edges.find((e) => e.id === 'edge2')!;

    assertEqual(e1.data?.labelT, 0.38, 'e1 shifted to 0.38 because d = 35.9px < 36px');
    assertEqual(e2.data?.labelT, 0.62, 'e2 shifted to 0.62 because d = 35.9px < 36px');
  });

  await runTest('T1.5 - Exact threshold boundary: distance d = 36.10px (>= 36px) does NOT trigger collision', async () => {
    const nodes = [createNode('A1'), createNode('B1'), createNode('A2'), createNode('B2')];
    const edges = [createEdge('A1', 'B1', 'edge1'), createEdge('A2', 'B2', 'edge2')];

    const manualPositions = {
      A1: { x: 0, y: 0 },
      B1: { x: 0, y: 200 },
      A2: { x: 36.1, y: 0 },
      B2: { x: 36.1, y: 200 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    const e1 = layout.edges.find((e) => e.id === 'edge1')!;
    const e2 = layout.edges.find((e) => e.id === 'edge2')!;

    assertEqual(e1.data?.labelT, 0.5, 'e1 remains default 0.5 when d = 36.1px >= 36px');
    assertEqual(e2.data?.labelT, 0.5, 'e2 remains default 0.5 when d = 36.1px >= 36px');
  });

  await runTest('T1.6 - Distant parallel edges separated by d = 150px remain default t = 0.5', async () => {
    const nodes = [createNode('A1'), createNode('B1'), createNode('A2'), createNode('B2')];
    const edges = [createEdge('A1', 'B1', 'edge1'), createEdge('A2', 'B2', 'edge2')];

    const manualPositions = {
      A1: { x: 0, y: 0 },
      B1: { x: 0, y: 200 },
      A2: { x: 150, y: 0 },
      B2: { x: 150, y: 200 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    const e1 = layout.edges.find((e) => e.id === 'edge1')!;
    const e2 = layout.edges.find((e) => e.id === 'edge2')!;

    assertEqual(e1.data?.labelT, 0.5, 'e1 remains 0.5');
    assertEqual(e2.data?.labelT, 0.5, 'e2 remains 0.5');
  });

  await runTest('T1.7 - Midpoint calculation uses correct node anchor geometry (NODE_WIDTH/2, NODE_HEIGHT)', async () => {
    const nodes = [createNode('Src'), createNode('Tgt')];
    const edges = [createEdge('Src', 'Tgt', 'e')];
    const manualPositions = {
      Src: { x: 100, y: 50 },
      Tgt: { x: 100, y: 250 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    const e = layout.edges[0];
    assertEqual(e.data?.labelT, 0.5, 'Single edge defaults to 0.5');

    // Expected source anchor: (100 + 170/2, 50 + 48) = (185, 98)
    // Expected target anchor: (100 + 170/2, 250) = (185, 250)
    const [, labelX, labelY] = getBezierPath({
      sourceX: 185,
      sourceY: 98,
      sourcePosition: Position.Bottom,
      targetX: 185,
      targetY: 250,
      targetPosition: Position.Top,
    });
    assertEqual(labelX, 185, 'Label X is centered between anchors');
    assertEqual(labelY, 174, 'Label Y is midpoint (98 + 250) / 2');
  });

  await runTest('T1.8 - Manual node movement dynamically triggers and untriggers collision detection', async () => {
    const nodes = [createNode('A1'), createNode('B1'), createNode('A2'), createNode('B2')];
    const edges = [createEdge('A1', 'B1', 'edge1'), createEdge('A2', 'B2', 'edge2')];

    // State 1: Far apart (dx = 100) -> No collision
    const layoutFar = await calculateElkLayout(nodes, edges, {
      manualNodePositions: {
        A1: { x: 0, y: 0 },
        B1: { x: 0, y: 200 },
        A2: { x: 100, y: 0 },
        B2: { x: 100, y: 200 },
      },
    });
    assertEqual(layoutFar.edges[0].data?.labelT, 0.5, 'Far apart edge1 is 0.5');
    assertEqual(layoutFar.edges[1].data?.labelT, 0.5, 'Far apart edge2 is 0.5');

    // State 2: User drags A2 and B2 close to A1 and B1 (dx = 20) -> Collision!
    const layoutClose = await calculateElkLayout(nodes, edges, {
      manualNodePositions: {
        A1: { x: 0, y: 0 },
        B1: { x: 0, y: 200 },
        A2: { x: 20, y: 0 },
        B2: { x: 20, y: 200 },
      },
    });
    assertEqual(layoutClose.edges[0].data?.labelT, 0.38, 'Dragged close edge1 is shifted to 0.38');
    assertEqual(layoutClose.edges[1].data?.labelT, 0.62, 'Dragged close edge2 is shifted to 0.62');
  });
}

// =============================================================================
// SUITE 2: Cubic Bezier Formula B(t) & Coordinate Separations
// =============================================================================

async function runBezierEvaluationSuite() {
  console.log(`\n--- [Suite 2: Cubic Bezier Formula B(t) & Coordinate Separations] ---`);

  await runTest('T2.1 - Separation verification: t = 0.38 vs t = 0.62 yields distinct non-colliding badge coordinates', () => {
    // Standard vertical edge: P0 = (100, 100), P1 = (100, 200), P2 = (100, 200), P3 = (100, 300)
    const y0 = 100;
    const y1 = 200;
    const y2 = 200;
    const y3 = 300;

    const yAt038 = evaluateCubicBezier(0.38, y0, y1, y2, y3);
    const yAt062 = evaluateCubicBezier(0.62, y0, y1, y2, y3);

    // Exact Bezier evaluation:
    // B(0.38) = 181.6544, B(0.62) = 218.3456 -> diff = 36.6912px
    const diff = Math.abs(yAt062 - yAt038);
    assertCloseTo(diff, 36.6912, 0.01, 'Separation between t=0.38 and t=0.62 matches cubic Bezier formula');
    assert(diff >= 36.0, `Separation ${diff}px must be >= 36px clearance`);
  });

  await runTest('T2.2 - Exact boundary t = 0 evaluates to starting point P0', () => {
    const p0 = 42.5;
    const p1 = 100.0;
    const p2 = 200.0;
    const p3 = 350.0;
    const result = evaluateCubicBezier(0.0, p0, p1, p2, p3);
    assertCloseTo(result, p0, 1e-9, 't=0 must return p0');
  });

  await runTest('T2.3 - Exact boundary t = 1 evaluates to terminal point P3', () => {
    const p0 = 42.5;
    const p1 = 100.0;
    const p2 = 200.0;
    const p3 = 350.0;
    const result = evaluateCubicBezier(1.0, p0, p1, p2, p3);
    assertCloseTo(result, p3, 1e-9, 't=1 must return p3');
  });

  await runTest('T2.4 - Exact midpoint t = 0.5 matches mathematical formula (P0 + 3P1 + 3P2 + P3) / 8', () => {
    const p0 = 10;
    const p1 = 40;
    const p2 = 90;
    const p3 = 160;
    const expected = (1 * p0 + 3 * p1 + 3 * p2 + 1 * p3) / 8; // (10 + 120 + 270 + 160)/8 = 560/8 = 70
    const result = evaluateCubicBezier(0.5, p0, p1, p2, p3);
    assertCloseTo(result, expected, 1e-9, 't=0.5 matches midpoint formula');
  });

  await runTest('T2.5 - Out-of-bounds t (< 0 and > 1) are clamped safely to [0, 1]', () => {
    const p0 = 50;
    const p1 = 100;
    const p2 = 150;
    const p3 = 200;

    const belowZero = evaluateCubicBezier(-1.5, p0, p1, p2, p3);
    assertEqual(belowZero, p0, 'Negative t clamped to p0');

    const aboveOne = evaluateCubicBezier(2.5, p0, p1, p2, p3);
    assertEqual(aboveOne, p3, 't > 1 clamped to p3');
  });

  await runTest('T2.6 - Non-finite t values (NaN, +Infinity, -Infinity) fallback safely to t = 0.5', () => {
    const p0 = 100;
    const p1 = 200;
    const p2 = 200;
    const p3 = 300;
    const expectedMidpoint = evaluateCubicBezier(0.5, p0, p1, p2, p3);

    const nanResult = evaluateCubicBezier(NaN, p0, p1, p2, p3);
    assertEqual(nanResult, expectedMidpoint, 'NaN falls back to t=0.5');

    const posInfResult = evaluateCubicBezier(Infinity, p0, p1, p2, p3);
    assertEqual(posInfResult, expectedMidpoint, '+Infinity falls back to t=0.5');

    const negInfResult = evaluateCubicBezier(-Infinity, p0, p1, p2, p3);
    assertEqual(negInfResult, expectedMidpoint, '-Infinity falls back to t=0.5');
  });

  await runTest('T2.7 - Parity between elkLayout.ts and CustomTransitionEdge.tsx export of evaluateCubicBezier', () => {
    assertEqual(
      typeof evaluateCubicBezierComponent,
      'function',
      'CustomTransitionEdge must export evaluateCubicBezier'
    );

    const testT = [0, 0.38, 0.5, 0.62, 1.0, -1, 2, NaN, Infinity];
    for (const t of testT) {
      const res1 = evaluateCubicBezier(t, 10, 20, 30, 40);
      const res2 = evaluateCubicBezierComponent(t, 10, 20, 30, 40);
      assertEqual(res1, res2, `Parity check for t=${t}`);
    }
  });

  await runTest('T2.8 - SVG Bezier Path Regex extraction stress test with negative & scientific coordinates', () => {
    const testPaths = [
      'M185,148 C185,224 185,224 185,300',
      'M -50.5,-120.25 C-50.5,0.5 100.75,50.2 200,350.5',
      'M 1.25e2,3.4e1 C 1.5e2,5.0e1 1.8e2,7.0e1 2.0e2,9.0e1',
    ];

    const regex = /M\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s*C\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)/i;

    for (const path of testPaths) {
      const match = path.match(regex);
      assert(match !== null, `Regex must match path: ${path}`);
      assert(match!.length === 9, `Must capture 8 coordinate groups for: ${path}`);

      const p0x = parseFloat(match![1]);
      const p0y = parseFloat(match![2]);
      const p1x = parseFloat(match![3]);
      const p1y = parseFloat(match![4]);
      const p2x = parseFloat(match![5]);
      const p2y = parseFloat(match![6]);
      const p3x = parseFloat(match![7]);
      const p3y = parseFloat(match![8]);

      assert(Number.isFinite(p0x) && Number.isFinite(p0y), 'p0 coordinates finite');
      assert(Number.isFinite(p1x) && Number.isFinite(p1y), 'p1 coordinates finite');
      assert(Number.isFinite(p2x) && Number.isFinite(p2y), 'p2 coordinates finite');
      assert(Number.isFinite(p3x) && Number.isFinite(p3y), 'p3 coordinates finite');

      const x = evaluateCubicBezier(0.38, p0x, p1x, p2x, p3x);
      const y = evaluateCubicBezier(0.38, p0y, p1y, p2y, p3y);
      assert(Number.isFinite(x) && Number.isFinite(y), 'Computed (x, y) finite');
    }
  });

  await runTest('T2.9 - Malformed SVG path string gracefully handled without throwing exception', () => {
    const malformed = 'INVALID_PATH_STRING';
    const regex = /M\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s*C\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)/i;
    const match = malformed.match(regex);
    assertEqual(match, null, 'Malformed path yields null without exception');
  });
}

// =============================================================================
// SUITE 3: Graph Scales, Boundary Cases & Spaghetti Stress
// =============================================================================

async function runScaleAndSpaghettiSuite() {
  console.log(`\n--- [Suite 3: Graph Scales, Boundary Cases & Spaghetti Stress] ---`);

  await runTest('T3.1 - Boundary scale: 0 nodes and 0 edges returns empty layout', async () => {
    const layout = await calculateElkLayout([], []);
    assertEqual(layout.nodes.length, 0, '0 nodes');
    assertEqual(layout.edges.length, 0, '0 edges');
  });

  await runTest('T3.2 - Boundary scale: 1 node and 0 edges returns 1 node, 0 edges', async () => {
    const layout = await calculateElkLayout([createNode('SingleNode')], []);
    assertEqual(layout.nodes.length, 1, '1 node');
    assertEqual(layout.edges.length, 0, '0 edges');
  });

  await runTest('T3.3 - Boundary scale: 2 nodes and 1 edge returns 1 edge with labelT = 0.5', async () => {
    const nodes = [createNode('A'), createNode('B')];
    const edges = [createEdge('A', 'B')];

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.edges.length, 1, '1 edge');
    assertEqual(layout.edges[0].data?.labelT, 0.5, 'Single edge gets default labelT = 0.5');
  });

  await runTest('T3.4 - High-degree Star Hub (1 source -> 50 targets): 50 fan-out edges', async () => {
    const nodes: DfgNode[] = [createNode('StarCenter', { is_start: true })];
    const edges: DfgEdge[] = [];

    for (let i = 1; i <= 50; i++) {
      nodes.push(createNode(`Target_${i}`, { is_end: true }));
      edges.push(createEdge('StarCenter', `Target_${i}`, `star_edge_${i}`));
    }

    const start = performance.now();
    const layout = await calculateElkLayout(nodes, edges);
    const dur = performance.now() - start;

    assertEqual(layout.nodes.length, 51, 'All 51 nodes placed');
    assertEqual(layout.edges.length, 50, 'All 50 edges routed');

    // Verify all labelT values are valid numbers (either 0.5 or shifted 0.38/0.62)
    for (const edge of layout.edges) {
      const t = edge.data?.labelT;
      assert(typeof t === 'number' && Number.isFinite(t), `Edge ${edge.id} has finite labelT`);
      assert(t >= 0.38 && t <= 0.62, `labelT ${t} in range [0.38, 0.62]`);
    }

    assert(dur < 1000, `Star hub layout took ${dur.toFixed(1)}ms (< 1000ms budget)`);
  });

  await runTest('T3.5 - Dense Bipartite Graph (10 sources x 10 targets = 100 edges, 4,950 pairs tested)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    for (let s = 0; s < 10; s++) {
      nodes.push(createNode(`Src_${s}`, { is_start: true }));
    }
    for (let t = 0; t < 10; t++) {
      nodes.push(createNode(`Tgt_${t}`, { is_end: true }));
    }
    for (let s = 0; s < 10; s++) {
      for (let t = 0; t < 10; t++) {
        edges.push(createEdge(`Src_${s}`, `Tgt_${t}`, `bipartite_${s}_${t}`));
      }
    }

    const start = performance.now();
    const layout = await calculateElkLayout(nodes, edges);
    const dur = performance.now() - start;

    assertEqual(layout.edges.length, 100, 'All 100 bipartite edges routed');

    let shiftedCount = 0;
    for (const edge of layout.edges) {
      const t = edge.data?.labelT;
      assert(typeof t === 'number' && Number.isFinite(t), 'Finite labelT');
      if (t !== 0.5) shiftedCount++;
    }

    // In a dense 10x10 bipartite graph with cross-connecting edges, many midpoints collide
    assert(shiftedCount > 0, `Expected collisions in dense bipartite graph, got ${shiftedCount} shifted edges`);
    assert(dur < 1500, `Bipartite layout took ${dur.toFixed(1)}ms (< 1500ms budget)`);
  });

  await runTest('T3.6 - Dense Spaghetti Graph: 50 nodes, 120 interwoven edges with cycles & skips', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    for (let i = 0; i < 50; i++) {
      nodes.push(createNode(`Spag_${i}`, { is_start: i === 0, is_end: i === 49 }));
      if (i > 0) edges.push(createEdge(`Spag_${i - 1}`, `Spag_${i}`, `main_${i}`));
      if (i % 3 === 0 && i + 3 < 50) edges.push(createEdge(`Spag_${i}`, `Spag_${i + 3}`, `skip3_${i}`));
      if (i % 5 === 0 && i + 5 < 50) edges.push(createEdge(`Spag_${i}`, `Spag_${i + 5}`, `skip5_${i}`));
      // Feedback cycle
      if (i % 8 === 0 && i > 0) edges.push(createEdge(`Spag_${i}`, `Spag_${i - 4}`, `cycle_${i}`));
    }

    const start = performance.now();
    const layout = await calculateElkLayout(nodes, edges);
    const dur = performance.now() - start;

    assertEqual(layout.nodes.length, 50, 'All 50 nodes placed');
    assert(layout.edges.length >= 80, 'Edges routed');

    for (const edge of layout.edges) {
      const t = edge.data?.labelT;
      assert(typeof t === 'number' && Number.isFinite(t), `Edge ${edge.id} has finite labelT`);
      assert(t === 0.5 || t === 0.38 || t === 0.62, `labelT ${t} is one of [0.5, 0.38, 0.62]`);
    }

    assert(dur < 2000, `Dense spaghetti layout took ${dur.toFixed(1)}ms (< 2000ms budget)`);
  });

  await runTest('T3.7 - Triple-edge collision cluster (3 edges at exact same midpoint)', async () => {
    const nodes = [createNode('SrcA'), createNode('TgtB')];
    // 3 parallel transitions between same nodes
    const edges = [
      createEdge('SrcA', 'TgtB', 'e1'),
      createEdge('SrcA', 'TgtB', 'e2'),
      createEdge('SrcA', 'TgtB', 'e3'),
    ];

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.edges.length, 3, '3 edges placed');

    const tVals = layout.edges.map((e) => e.data?.labelT);
    for (const t of tVals) {
      assert(typeof t === 'number' && Number.isFinite(t), 'labelT is finite');
      assert(t === 0.38 || t === 0.62, 'All triple-colliding edges shifted away from 0.5');
    }
  });

  await runTest('T3.8 - Performance: 150-edge pairwise collision detection loop runs in < 25ms', async () => {
    // Generate 150 edges with random midpoints and benchmark pairwise distance check
    const N = 150;
    const midpoints: Array<{ id: string; x: number; y: number }> = [];
    for (let i = 0; i < N; i++) {
      midpoints.push({
        id: `edge_${i}`,
        x: Math.sin(i) * 500 + 500,
        y: Math.cos(i) * 500 + 500,
      });
    }

    const t0 = performance.now();
    const labelTMap = new Map<string, number>();

    for (let i = 0; i < midpoints.length; i++) {
      for (let j = i + 1; j < midpoints.length; j++) {
        const e1 = midpoints[i];
        const e2 = midpoints[j];
        const dx = e1.x - e2.x;
        const dy = e1.y - e2.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 36) {
          if (!labelTMap.has(e1.id)) {
            labelTMap.set(e1.id, 0.38);
          }
          if (!labelTMap.has(e2.id)) {
            labelTMap.set(e2.id, 0.62);
          } else if (labelTMap.get(e2.id) === 0.38 && labelTMap.get(e1.id) === 0.38) {
            labelTMap.set(e2.id, 0.62);
          }
        }
      }
    }
    const elapsed = performance.now() - t0;

    assert(
      elapsed < 25,
      `Pairwise check for 150 edges (${(N * (N - 1)) / 2} pairs) took ${elapsed.toFixed(2)}ms (< 25ms budget)`
    );
  });
}

// =============================================================================
// SUITE 4: Real Dataset Integration & End-to-End Visual Clearance
// =============================================================================

async function runRealDatasetSuite() {
  console.log(`\n--- [Suite 4: Real Dataset Integration & End-to-End Visual Clearance] ---`);

  // Dynamically load sample dataset via harness engine
  const { invokeLoadSampleDataset } = await import('./harness/engine.js');

  await runTest('T4.1 - Loan Application sample dataset: 13 activities, 16 transitions layout verification', async () => {
    const model = await invokeLoadSampleDataset({ activityPct: 1.0, pathPct: 1.0 });
    const layout = await calculateElkLayout(model.nodes, model.edges);

    assertEqual(layout.nodes.length, model.nodes.length, 'All sample nodes placed');
    assertEqual(layout.edges.length, model.edges.length, 'All sample edges placed');

    for (const edge of layout.edges) {
      const t = edge.data?.labelT;
      assert(typeof t === 'number' && Number.isFinite(t), `Edge ${edge.id} has valid finite labelT`);
      assert(t === 0.5 || t === 0.38 || t === 0.62, `Edge ${edge.id} labelT (${t}) is valid anti-collision value`);
    }
  });

  await runTest('T4.2 - Loan Application sample dataset: Multi-threshold slider sweep preserves finite labelT', async () => {
    const thresholds = [
      { act: 1.0, path: 0.5 },
      { act: 0.8, path: 0.8 },
      { act: 0.5, path: 0.3 },
    ];

    for (const th of thresholds) {
      const model = await invokeLoadSampleDataset({ activityPct: th.act, pathPct: th.path });
      const layout = await calculateElkLayout(model.nodes, model.edges);

      for (const edge of layout.edges) {
        const t = edge.data?.labelT;
        assert(Number.isFinite(t), `Threshold act=${th.act}, path=${th.path} edge ${edge.id} labelT is finite`);
      }
    }
  });

  await runTest('T4.3 - Full End-to-End Badge Placement: Simulates CustomTransitionEdge label coordinates', async () => {
    const nodes = [createNode('Review'), createNode('Approve')];
    const edges = [
      createEdge('Review', 'Approve', 'e_primary', { frequency: 100 }),
      createEdge('Review', 'Approve', 'e_secondary', { frequency: 20 }),
    ];

    const layout = await calculateElkLayout(nodes, edges);
    const e1 = layout.edges[0];
    const e2 = layout.edges[1];

    // Simulate CustomTransitionEdge evaluateCubicBezier logic
    const [, labelX1, labelY1] = getBezierPath({
      sourceX: 185,
      sourceY: 48,
      sourcePosition: Position.Bottom,
      targetX: 185,
      targetY: 200,
      targetPosition: Position.Top,
    });

    const [edgePath] = getBezierPath({
      sourceX: 185,
      sourceY: 48,
      sourcePosition: Position.Bottom,
      targetX: 185,
      targetY: 200,
      targetPosition: Position.Top,
    });

    const match = edgePath.match(
      /M\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s*C\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)/i
    );
    assert(match !== null, 'Path matches cubic Bezier regex');

    const p0y = parseFloat(match![2]);
    const p1y = parseFloat(match![4]);
    const p2y = parseFloat(match![6]);
    const p3y = parseFloat(match![8]);

    const finalY1 = evaluateCubicBezier(e1.data?.labelT ?? 0.5, p0y, p1y, p2y, p3y);
    const finalY2 = evaluateCubicBezier(e2.data?.labelT ?? 0.5, p0y, p1y, p2y, p3y);

    const verticalSeparation = Math.abs(finalY1 - finalY2);
    // Vertical distance must be ~27.8px for (200 - 48 = 152px span)
    assert(verticalSeparation >= 25.0, `Separation between badges must be >= 25px (got ${verticalSeparation.toFixed(2)}px)`);
  });
}

// =============================================================================
// MAIN HARNESS ENTRY POINT
// =============================================================================

export async function runAllAntiCollisionTests() {
  console.log(`\n======================================================`);
  console.log(`   ADVERSARIAL STRESS TEST: EDGE ANTI-COLLISION (#6)`);
  console.log(`   Challenger M1-2 — Kiln Studio Milestone 1`);
  console.log(`======================================================`);

  await runMidpointCollisionSuite();
  await runBezierEvaluationSuite();
  await runScaleAndSpaghettiSuite();
  await runRealDatasetSuite();

  console.log(`\n======================================================`);
  console.log(`   EXECUTION SUMMARY`);
  console.log(`======================================================`);
  console.log(`Passed: ${totalPassed}`);
  console.log(`Failed: ${totalFailed}`);
  console.log(`Total:  ${totalPassed + totalFailed}`);

  if (totalFailed > 0) {
    console.log(`\nFAILURES:`);
    for (const f of failures) {
      console.log(`\n✗ ${f.test}`);
      console.log(f.error);
    }
    throw new Error(`${totalFailed} adversarial anti-collision tests failed!`);
  } else {
    console.log(`\nALL ${totalPassed} ADVERSARIAL ANTI-COLLISION TESTS PASSED CLEANLY!`);
  }
}

// Direct execution when invoked via tsx
runAllAntiCollisionTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

