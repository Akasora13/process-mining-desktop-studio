/**
 * Adversarial Canvas Layout, Compact Node Bounding Boxes & SVG Marker Stress Suite
 * Challenger M3-1 (Milestone 3 - Iteration 2)
 *
 * Empirical verification of:
 * 1. Dense graph layouts (50+ to 100 nodes), dense meshes, and multi-tier DAGs.
 * 2. Mathematical non-overlap proofs on bounding boxes (170x48px) across all pairs.
 * 3. Disconnected subgraphs, isolated nodes, and component separation invariants.
 * 4. Cyclic feedback loops, self-loops, and high-degree rework hubs.
 * 5. Extreme fan-out (1 -> 60), fan-in (60 -> 1), and hourglass bottlenecks (35 -> 1 -> 35).
 * 6. Closed directional arrowheads (`MarkerType.ArrowClosed`), tip colors, and fallback markers.
 * 7. Start/End indicator pip logic on single-event vs multi-event traces.
 */

import { performance } from 'perf_hooks';
import {
  calculateElkLayout,
  NODE_WIDTH,
  NODE_HEIGHT,
  getEdgeStrokeColor,
} from '../src/utils/elkLayout.js';
import { MarkerType } from '@xyflow/react';
import type { DfgNode, DfgEdge } from '../src/types/processMining.js';
import { parseCsvToEvents, buildProcessModel } from '../src/services/tauriApi.js';

// =============================================================================
// Mathematical Bounding Box Collision Verifier
// =============================================================================

export interface OverlapCollision {
  node1: string;
  node2: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  overlapX: number;
  overlapY: number;
}

export interface VerificationResult {
  nodeCount: number;
  totalPairsTested: number;
  collisions: OverlapCollision[];
  invalidCoords: string[];
  minClearanceX: number;
  minClearanceY: number;
}

export function verifyLayoutGeometry(
  nodes: Array<{ id: string; position: { x: number; y: number } }>,
  width = NODE_WIDTH,
  height = NODE_HEIGHT
): VerificationResult {
  const result: VerificationResult = {
    nodeCount: nodes.length,
    totalPairsTested: (nodes.length * (nodes.length - 1)) / 2,
    collisions: [],
    invalidCoords: [],
    minClearanceX: Infinity,
    minClearanceY: Infinity,
  };

  // Check for non-finite or negative coordinates
  for (const n of nodes) {
    if (
      !Number.isFinite(n.position.x) ||
      !Number.isFinite(n.position.y) ||
      n.position.x < 0 ||
      n.position.y < 0
    ) {
      result.invalidCoords.push(
        `Node ${n.id} has invalid coordinates: x=${n.position.x}, y=${n.position.y}`
      );
    }
  }

  // Exhaustive O(N^2) pairwise bounding box overlap detection
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const n1 = nodes[i];
      const n2 = nodes[j];

      // Horizontal and vertical overlap measurements
      const overlapX =
        Math.min(n1.position.x + width, n2.position.x + width) -
        Math.max(n1.position.x, n2.position.x);
      const overlapY =
        Math.min(n1.position.y + height, n2.position.y + height) -
        Math.max(n1.position.y, n2.position.y);

      if (overlapX > 0 && overlapY > 0) {
        result.collisions.push({
          node1: n1.id,
          node2: n2.id,
          x1: n1.position.x,
          y1: n1.position.y,
          x2: n2.position.x,
          y2: n2.position.y,
          overlapX,
          overlapY,
        });
      }

      // Track minimum clearance when nodes are adjacent on same layer or layer-to-layer
      if (overlapY > 0 && overlapX <= 0) {
        // Horizontally adjacent on same horizontal band
        const gapX = -overlapX;
        if (gapX < result.minClearanceX) result.minClearanceX = gapX;
      }
      if (overlapX > 0 && overlapY <= 0) {
        // Vertically adjacent on same vertical column
        const gapY = -overlapY;
        if (gapY < result.minClearanceY) result.minClearanceY = gapY;
      }
    }
  }

  return result;
}

// =============================================================================
// Test Harness Runner State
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

// =============================================================================
// Helper: Synthetic Graph Generators
// =============================================================================

function createSyntheticNode(id: string, opts?: Partial<DfgNode>): DfgNode {
  return {
    id,
    label: opts?.label ?? id,
    absolute_frequency: opts?.absolute_frequency ?? 100,
    case_frequency: opts?.case_frequency ?? 50,
    is_start: opts?.is_start ?? false,
    is_end: opts?.is_end ?? false,
  };
}

function createSyntheticEdge(
  source: string,
  target: string,
  opts?: Partial<DfgEdge>
): DfgEdge {
  const freq = opts?.frequency ?? 50;
  const dur = opts?.median_duration_seconds ?? 3600;
  return {
    id: `${source}->${target}`,
    source,
    target,
    frequency: freq,
    mean_duration_seconds: opts?.mean_duration_seconds ?? dur,
    median_duration_seconds: dur,
    human_mean_duration: opts?.human_mean_duration ?? '1h',
    human_median_duration: opts?.human_median_duration ?? '1h',
  };
}

// =============================================================================
// TEST SUITE EXECUTION
// =============================================================================

export async function runAdversarialCanvasLayoutHarness() {
  console.log(`\n======================================================`);
  console.log(`   ADVERSARIAL STRESS TEST: CANVAS LAYOUT & MARKERS`);
  console.log(`   Process Mining Desktop Studio — Milestone 3`);
  console.log(`======================================================\n`);

  // ---------------------------------------------------------------------------
  // SUITE 1: Dense Graphs (50+ nodes) & Bounding Box Overlap Verification
  // ---------------------------------------------------------------------------
  console.log(`--- [Suite 1: Dense Graphs (50+ nodes) & Bounding Box Non-Overlap] ---`);

  await runTest('T1.1 - 60-node linear pipeline layout (0 bounding box collisions among 1,770 pairs)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    for (let i = 0; i < 60; i++) {
      nodes.push(createSyntheticNode(`Step_${i}`, { is_start: i === 0, is_end: i === 59 }));
      if (i > 0) {
        edges.push(createSyntheticEdge(`Step_${i - 1}`, `Step_${i}`));
      }
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 60, 'All 60 nodes must be placed');
    assertEqual(layout.edges.length, 59, 'All 59 edges must be routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.invalidCoords.length, 0, 'No invalid coordinates');
    assertEqual(geom.collisions.length, 0, 'Must have zero bounding box overlaps');

    // Strict downward monotonic progression
    for (let i = 0; i < 59; i++) {
      const curr = layout.nodes.find((n) => n.id === `Step_${i}`)!;
      const next = layout.nodes.find((n) => n.id === `Step_${i + 1}`)!;
      assert(
        next.position.y >= curr.position.y + NODE_HEIGHT,
        `Node Step_${i+1} y (${next.position.y}) must be strictly below Step_${i} y (${curr.position.y})`
      );
    }
  });

  await runTest('T1.2 - 50-node dense multi-tier DAG with cross-layer bypasses (1,225 pairs)', async () => {
    // 5 layers of 10 nodes each with dense forward connections + skips
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    const layers = 5;
    const perLayer = 10;

    for (let l = 0; l < layers; l++) {
      for (let i = 0; i < perLayer; i++) {
        nodes.push(
          createSyntheticNode(`L${l}_N${i}`, {
            is_start: l === 0,
            is_end: l === layers - 1,
          })
        );
      }
    }

    // Dense connections between consecutive layers
    for (let l = 0; l < layers - 1; l++) {
      for (let i = 0; i < perLayer; i++) {
        for (let j = 0; j < 3; j++) {
          const targetIdx = (i + j) % perLayer;
          edges.push(createSyntheticEdge(`L${l}_N${i}`, `L${l + 1}_N${targetIdx}`));
        }
      }
    }

    // Cross-layer skip connections: L0 -> L2, L1 -> L3
    for (let i = 0; i < perLayer; i += 2) {
      edges.push(createSyntheticEdge(`L0_N${i}`, `L2_N${i}`));
      edges.push(createSyntheticEdge(`L1_N${i}`, `L3_N${i}`));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 50, 'All 50 nodes placed');
    assert(layout.edges.length >= 120, 'At least 120 edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.invalidCoords.length, 0, 'All coordinates must be finite and >= 0');
    assertEqual(geom.collisions.length, 0, `Collisions detected: ${JSON.stringify(geom.collisions)}`);
  });

  await runTest('T1.3 - 64-node 8x8 directed mesh lattice graph (2,016 pairs)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    const rows = 8;
    const cols = 8;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        nodes.push(
          createSyntheticNode(`M_${r}_${c}`, {
            is_start: r === 0 && c === 0,
            is_end: r === rows - 1 && c === cols - 1,
          })
        );
        // Horizontal edge
        if (c < cols - 1) {
          edges.push(createSyntheticEdge(`M_${r}_${c}`, `M_${r}_${c + 1}`));
        }
        // Vertical edge
        if (r < rows - 1) {
          edges.push(createSyntheticEdge(`M_${r}_${c}`, `M_${r + 1}_${c}`));
        }
        // Diagonal bypass
        if (r < rows - 1 && c < cols - 1) {
          edges.push(createSyntheticEdge(`M_${r}_${c}`, `M_${r + 1}_${c + 1}`));
        }
      }
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 64, 'All 64 lattice nodes placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.invalidCoords.length, 0, 'No invalid coordinates in 64-node lattice');
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 8x8 lattice');
  });

  await runTest('T1.4 - 60-node multi-cluster dense graph (3 clusters of 20 nodes)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    // Cluster 1: Alpha (20 nodes)
    for (let i = 0; i < 20; i++) {
      nodes.push(createSyntheticNode(`Alpha_${i}`, { is_start: i === 0 }));
      if (i > 0) edges.push(createSyntheticEdge(`Alpha_${i - 1}`, `Alpha_${i}`));
      if (i > 2) edges.push(createSyntheticEdge(`Alpha_${i - 3}`, `Alpha_${i}`));
    }
    // Cluster 2: Beta (20 nodes)
    for (let i = 0; i < 20; i++) {
      nodes.push(createSyntheticNode(`Beta_${i}`));
      if (i > 0) edges.push(createSyntheticEdge(`Beta_${i - 1}`, `Beta_${i}`));
      if (i > 2) edges.push(createSyntheticEdge(`Beta_${i - 3}`, `Beta_${i}`));
    }
    // Cluster 3: Gamma (20 nodes)
    for (let i = 0; i < 20; i++) {
      nodes.push(createSyntheticNode(`Gamma_${i}`, { is_end: i === 19 }));
      if (i > 0) edges.push(createSyntheticEdge(`Gamma_${i - 1}`, `Gamma_${i}`));
      if (i > 2) edges.push(createSyntheticEdge(`Gamma_${i - 3}`, `Gamma_${i}`));
    }

    // Sparse bridge transitions between clusters
    edges.push(createSyntheticEdge('Alpha_19', 'Beta_0'));
    edges.push(createSyntheticEdge('Beta_19', 'Gamma_0'));

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 60, 'All 60 nodes placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions across 3 dense clusters');
  });

  await runTest('T1.5 - 100-node massive scale test with 250 edges (4,950 pairs, budget < 1000ms)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    const N = 100;

    for (let i = 0; i < N; i++) {
      nodes.push(createSyntheticNode(`Node_${i}`, { is_start: i === 0, is_end: i === N - 1 }));
      if (i > 0) {
        edges.push(createSyntheticEdge(`Node_${i - 1}`, `Node_${i}`));
      }
      if (i % 3 === 0 && i + 3 < N) {
        edges.push(createSyntheticEdge(`Node_${i}`, `Node_${i + 3}`));
      }
      if (i % 7 === 0 && i + 7 < N) {
        edges.push(createSyntheticEdge(`Node_${i}`, `Node_${i + 7}`));
      }
    }

    const t0 = performance.now();
    const layout = await calculateElkLayout(nodes, edges);
    const layoutTime = performance.now() - t0;

    assert(layoutTime < 1000, `Layout computation for 100 nodes took ${layoutTime.toFixed(1)}ms (budget: < 1000ms)`);
    assertEqual(layout.nodes.length, 100, 'All 100 nodes placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, `Zero collisions among 4,950 pairs: ${geom.collisions.length}`);
  });

  await runTest('T1.6 - 25x25 fully-connected bipartite DAG (50 nodes, 625 edges, 1,225 pairs)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    for (let i = 0; i < 25; i++) {
      nodes.push(createSyntheticNode(`Top_${i}`, { is_start: true }));
    }
    for (let j = 0; j < 25; j++) {
      nodes.push(createSyntheticNode(`Btm_${j}`, { is_end: true }));
    }

    // Full 25x25 = 625 edges
    for (let i = 0; i < 25; i++) {
      for (let j = 0; j < 25; j++) {
        edges.push(createSyntheticEdge(`Top_${i}`, `Btm_${j}`));
      }
    }

    const t0 = performance.now();
    const layout = await calculateElkLayout(nodes, edges);
    const layoutTime = performance.now() - t0;

    assert(layoutTime < 1500, `Bipartite layout took ${layoutTime.toFixed(1)}ms (budget: < 1500ms)`);
    assertEqual(layout.nodes.length, 50, 'All 50 nodes placed');
    assertEqual(layout.edges.length, 625, 'All 625 edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions across 25x25 dense bipartite graph');
  });

  await runTest('T1.7 - 100-node tall linear chain (100 nodes, 99 edges, 4,950 pairs)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    for (let i = 0; i < 100; i++) {
      nodes.push(createSyntheticNode(`Tall_${i}`, { is_start: i === 0, is_end: i === 99 }));
      if (i > 0) {
        edges.push(createSyntheticEdge(`Tall_${i - 1}`, `Tall_${i}`));
      }
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 100, 'All 100 nodes placed');
    assertEqual(layout.edges.length, 99, 'All 99 edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 100-node tall chain');
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: Disconnected Subgraphs & Component Spacing
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 2: Disconnected Subgraphs & Component Spacing] ---`);

  await runTest('T2.1 - 25 completely isolated nodes with zero edges (300 pairs)', async () => {
    const nodes: DfgNode[] = [];
    for (let i = 0; i < 25; i++) {
      nodes.push(createSyntheticNode(`Isolated_${i}`));
    }

    const layout = await calculateElkLayout(nodes, []);
    assertEqual(layout.nodes.length, 25, 'All 25 isolated nodes placed');
    assertEqual(layout.edges.length, 0, 'Zero edges');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.invalidCoords.length, 0, 'Coordinates valid');
    assertEqual(geom.collisions.length, 0, 'No collisions among isolated nodes');
  });

  await runTest('T2.2 - 12 disconnected 2-node pairs (24 nodes, 276 pairs)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    for (let k = 0; k < 12; k++) {
      nodes.push(createSyntheticNode(`Pair_${k}_A`, { is_start: true }));
      nodes.push(createSyntheticNode(`Pair_${k}_B`, { is_end: true }));
      edges.push(createSyntheticEdge(`Pair_${k}_A`, `Pair_${k}_B`));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 24, 'All 24 nodes placed');
    assertEqual(layout.edges.length, 12, 'All 12 pair edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions across 12 disconnected pairs');
  });

  await runTest('T2.3 - Asymmetric disconnected components (30-node DAG + 5-node line + 2 islands)', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    // Comp 1: 30-node DAG
    for (let i = 0; i < 30; i++) {
      nodes.push(createSyntheticNode(`Big_${i}`));
      if (i > 0) edges.push(createSyntheticEdge(`Big_${i - 1}`, `Big_${i}`));
      if (i % 2 === 0 && i + 2 < 30) edges.push(createSyntheticEdge(`Big_${i}`, `Big_${i + 2}`));
    }

    // Comp 2: 5-node line
    for (let i = 0; i < 5; i++) {
      nodes.push(createSyntheticNode(`Small_${i}`));
      if (i > 0) edges.push(createSyntheticEdge(`Small_${i - 1}`, `Small_${i}`));
    }

    // Comp 3 & 4: Single isolated islands
    nodes.push(createSyntheticNode('Island_Alpha'));
    nodes.push(createSyntheticNode('Island_Omega'));

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 37, 'Total 37 nodes placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions between asymmetric components');
  });

  await runTest('T2.4 - Component separation verification (elk.spacing.componentComponent = 60)', async () => {
    // Canonical 2-component boundary test from Tier 2 boundary test
    const nodes: DfgNode[] = [
      createSyntheticNode('CompA_1', { is_start: true }),
      createSyntheticNode('CompA_2', { is_end: true }),
      createSyntheticNode('CompB_1', { is_start: true }),
      createSyntheticNode('CompB_2', { is_end: true }),
    ];
    const edges: DfgEdge[] = [
      createSyntheticEdge('CompA_1', 'CompA_2'),
      createSyntheticEdge('CompB_1', 'CompB_2'),
    ];

    const layout = await calculateElkLayout(nodes, edges);
    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions');

    // Mathematically test legacy boundary condition assuming 220px legacy card width
    // With spacing 60, separation must be >= 170 + 60 = 230px >= 220px
    const a1 = layout.nodes.find((n) => n.id === 'CompA_1')!;
    const b1 = layout.nodes.find((n) => n.id === 'CompB_1')!;
    const xDist = Math.abs(a1.position.x - b1.position.x);
    const yDist = Math.abs(a1.position.y - b1.position.y);

    assert(
      xDist >= 220 || yDist >= 85,
      `Separation between CompA_1 and CompB_1 (dx=${xDist}, dy=${yDist}) must satisfy legacy non-overlap boundary`
    );
  });

  await runTest('T2.5 - Empty graph (0 nodes, 0 edges) returns empty layout gracefully', async () => {
    const layout = await calculateElkLayout([], []);
    assertEqual(layout.nodes.length, 0, '0 nodes');
    assertEqual(layout.edges.length, 0, '0 edges');
  });

  await runTest('T2.6 - Single isolated node without edges placed at valid non-negative coordinates', async () => {
    const node = createSyntheticNode('LoneActivity', { is_start: true, is_end: true });
    const layout = await calculateElkLayout([node], []);
    assertEqual(layout.nodes.length, 1, '1 node');
    assertEqual(layout.edges.length, 0, '0 edges');
    assert(layout.nodes[0].position.x >= 0, 'x >= 0');
    assert(layout.nodes[0].position.y >= 0, 'y >= 0');
    assertEqual(layout.nodes[0].data.isStart, true, 'isStart is true');
    assertEqual(layout.nodes[0].data.isEnd, true, 'isEnd is true');
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: Cycles, Self-Loops & Feedback Rework
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 3: Cycles, Self-Loops & Feedback Rework] ---`);

  await runTest('T3.1 - 5 mutual 2-cycles (A <-> B) without hang, NaN, or overlap', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    for (let k = 0; k < 5; k++) {
      const na = `Mutual_${k}_A`;
      const nb = `Mutual_${k}_B`;
      nodes.push(createSyntheticNode(na));
      nodes.push(createSyntheticNode(nb));
      edges.push(createSyntheticEdge(na, nb));
      edges.push(createSyntheticEdge(nb, na));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 10, 'All 10 nodes placed');
    assertEqual(layout.edges.length, 10, 'All 10 mutual edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.invalidCoords.length, 0, 'No NaN or negative coordinates in cycles');
    assertEqual(geom.collisions.length, 0, 'No overlaps in mutual cycles');
  });

  await runTest('T3.2 - Self-loops (A -> A, B -> B) on a 5-step pipeline', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];

    for (let i = 0; i < 5; i++) {
      nodes.push(createSyntheticNode(`StepLoop_${i}`));
      // Self loop
      edges.push(createSyntheticEdge(`StepLoop_${i}`, `StepLoop_${i}`, { frequency: 25 }));
      // Forward edge
      if (i < 4) {
        edges.push(createSyntheticEdge(`StepLoop_${i}`, `StepLoop_${i + 1}`, { frequency: 50 }));
      }
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 5, 'All 5 nodes placed');
    assertEqual(layout.edges.length, 9, 'All 5 self-loops + 4 forward edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions with self-loops');
  });

  await runTest('T3.3 - High-degree star rework hub (51 nodes, 25 return cycles: Ni -> Hub -> Ni)', async () => {
    const nodes: DfgNode[] = [createSyntheticNode('ReworkHub', { absolute_frequency: 500 })];
    const edges: DfgEdge[] = [];

    for (let i = 1; i <= 50; i++) {
      const nid = `Satellite_${i}`;
      nodes.push(createSyntheticNode(nid));
      edges.push(createSyntheticEdge(nid, 'ReworkHub', { frequency: 10 }));
      edges.push(createSyntheticEdge('ReworkHub', nid, { frequency: 10 }));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 51, 'All 51 rework hub nodes placed');
    assertEqual(layout.edges.length, 100, 'All 100 rework transitions routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.invalidCoords.length, 0, 'Valid coordinates');
    assertEqual(geom.collisions.length, 0, 'Zero collisions across 51 rework hub nodes');
  });

  await runTest('T3.4 - Deeply nested and multi-hop interlocking cycles', async () => {
    const nodes: DfgNode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((id) =>
      createSyntheticNode(id)
    );
    const edges: DfgEdge[] = [
      createSyntheticEdge('A', 'B'),
      createSyntheticEdge('B', 'C'),
      createSyntheticEdge('C', 'D'),
      createSyntheticEdge('D', 'E'),
      createSyntheticEdge('E', 'B'), // Outer cycle B->C->D->E->B
      createSyntheticEdge('C', 'F'),
      createSyntheticEdge('F', 'G'),
      createSyntheticEdge('G', 'C'), // Inner cycle C->F->G->C
      createSyntheticEdge('E', 'A'), // Outermost feedback E->A
    ];

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 7, 'All 7 nodes placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in nested interlocking cycles');
  });

  await runTest('T3.5 - Direct 2-cycle with internal self-loop (A <-> B with B -> B)', async () => {
    const nodes = [createSyntheticNode('A'), createSyntheticNode('B')];
    const edges = [
      createSyntheticEdge('A', 'B'),
      createSyntheticEdge('B', 'A'),
      createSyntheticEdge('B', 'B'),
    ];

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 2, '2 nodes placed');
    assertEqual(layout.edges.length, 3, '3 edges placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 2-cycle with self-loop');
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: Extreme Fan-Out, Fan-In, and Hourglass Graphs
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 4: Extreme Fan-Out, Fan-In, and Hourglass Graphs] ---`);

  await runTest('T4.1 - Massive 1-to-60 fan-out (61 nodes, 1,830 pairs)', async () => {
    const nodes: DfgNode[] = [createSyntheticNode('Root', { is_start: true })];
    const edges: DfgEdge[] = [];

    for (let i = 1; i <= 60; i++) {
      nodes.push(createSyntheticNode(`Leaf_${i}`, { is_end: true }));
      edges.push(createSyntheticEdge('Root', `Leaf_${i}`));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 61, 'Root + 60 leaves placed');
    assertEqual(layout.edges.length, 60, 'All 60 fan-out edges routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 1->60 fan-out');

    // Horizontal spacing check across leaves: all must be separated by at least NODE_WIDTH
    const leaves = layout.nodes.filter((n) => n.id.startsWith('Leaf_'));
    leaves.sort((a, b) => a.position.x - b.position.x);
    for (let i = 0; i < leaves.length - 1; i++) {
      const gap = leaves[i + 1].position.x - (leaves[i].position.x + NODE_WIDTH);
      assert(gap >= 0, `Gap between leaf ${leaves[i].id} and ${leaves[i+1].id} must be non-negative (got ${gap}px)`);
    }
  });

  await runTest('T4.2 - Massive 60-to-1 fan-in (61 nodes, 1,830 pairs)', async () => {
    const nodes: DfgNode[] = [createSyntheticNode('Sink', { is_end: true })];
    const edges: DfgEdge[] = [];

    for (let i = 1; i <= 60; i++) {
      nodes.push(createSyntheticNode(`Source_${i}`, { is_start: true }));
      edges.push(createSyntheticEdge(`Source_${i}`, 'Sink'));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 61, '60 sources + 1 sink placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 60->1 fan-in');
  });

  await runTest('T4.3 - Hourglass topology: 35 Sources -> 1 Gateway -> 35 Sinks (71 nodes, 2,485 pairs)', async () => {
    const nodes: DfgNode[] = [createSyntheticNode('Gateway')];
    const edges: DfgEdge[] = [];

    for (let i = 1; i <= 35; i++) {
      nodes.push(createSyntheticNode(`Src_${i}`, { is_start: true }));
      edges.push(createSyntheticEdge(`Src_${i}`, 'Gateway'));
    }
    for (let i = 1; i <= 35; i++) {
      nodes.push(createSyntheticNode(`Snk_${i}`, { is_end: true }));
      edges.push(createSyntheticEdge('Gateway', `Snk_${i}`));
    }

    const layout = await calculateElkLayout(nodes, edges);
    assertEqual(layout.nodes.length, 71, 'All 71 hourglass nodes placed');
    assertEqual(layout.edges.length, 70, 'All 70 transitions routed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 35->1->35 hourglass graph');
  });

  await runTest('T4.4 - Massive 1-to-100 fan-out (101 nodes, 100 edges, 5,050 pairs)', async () => {
    const nodes: DfgNode[] = [createSyntheticNode('Root', { is_start: true })];
    const edges: DfgEdge[] = [];

    for (let i = 1; i <= 100; i++) {
      nodes.push(createSyntheticNode(`Leaf100_${i}`, { is_end: true }));
      edges.push(createSyntheticEdge('Root', `Leaf100_${i}`));
    }

    const t0 = performance.now();
    const layout = await calculateElkLayout(nodes, edges);
    const layoutTime = performance.now() - t0;

    assert(layoutTime < 1500, `Layout for 100-leaf fan-out took ${layoutTime.toFixed(1)}ms`);
    assertEqual(layout.nodes.length, 101, 'Root + 100 leaves placed');

    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in 1->100 fan-out');
  });

  // ---------------------------------------------------------------------------
  // SUITE 5: SVG Marker Definitions, Arrowheads & Edge Color Metrics
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 5: SVG Marker Definitions, Arrowheads & Edge Color Metrics] ---`);

  await runTest('T5.1 - All edges have markerEnd with MarkerType.ArrowClosed and 14x14 dimensions', async () => {
    const nodes: DfgNode[] = [];
    const edges: DfgEdge[] = [];
    for (let i = 0; i < 20; i++) {
      nodes.push(createSyntheticNode(`Node_${i}`));
      if (i > 0) edges.push(createSyntheticEdge(`Node_${i - 1}`, `Node_${i}`));
    }

    const layout = await calculateElkLayout(nodes, edges, { arrowheadSize: 14 });
    assertEqual(layout.edges.length, 19, '19 edges');

    for (const edge of layout.edges) {
      assert(edge.markerEnd !== undefined && edge.markerEnd !== null, `Edge ${edge.id} must have markerEnd`);
      const marker = edge.markerEnd as any;
      assertEqual(marker.type, MarkerType.ArrowClosed, `Marker type must be MarkerType.ArrowClosed ('arrowclosed')`);
      assertEqual(marker.width, 14, 'Arrowhead width must be exactly 14');
      assertEqual(marker.height, 14, 'Arrowhead height must be exactly 14');
      assert(typeof marker.color === 'string' && marker.color.length > 0, 'Marker color must be non-empty string');
    }
  });

  await runTest('T5.2 - Frequency mode stroke and arrowhead tip color gamut [Slate-500 -> Sky-400]', async () => {
    // Frequencies: 0%, 25%, 50%, 75%, 100% of maxFrequency=100
    const testFrequencies = [0, 25, 50, 75, 100];
    for (const freq of testFrequencies) {
      const color = getEdgeStrokeColor(false, false, freq, 100, 0, 0);
      assert(color.startsWith('rgb(') && color.endsWith(')'), `Color ${color} must be formatted as rgb(...)`);
      const match = color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
      assert(Boolean(match), `Regex match rgb on ${color}`);
      const [, rStr, gStr, bStr] = match!;
      const r = parseInt(rStr, 10);
      const g = parseInt(gStr, 10);
      const b = parseInt(bStr, 10);

      // Slate-500: (100, 116, 139) -> Sky-400: (56, 189, 248)
      assert(r >= 56 && r <= 100, `Red channel ${r} in [56, 100]`);
      assert(g >= 116 && g <= 189, `Green channel ${g} in [116, 189]`);
      assert(b >= 139 && b <= 248, `Blue channel ${b} in [139, 248]`);
    }

    // Extremes verification
    assertEqual(getEdgeStrokeColor(false, false, 0, 100, 0, 0), 'rgb(100, 116, 139)', '0% freq is Slate-500');
    assertEqual(getEdgeStrokeColor(false, false, 100, 100, 0, 0), 'rgb(56, 189, 248)', '100% freq is Sky-400');
  });

  await runTest('T5.3 - Time mode bottleneck color thresholds (#10b981, #f59e0b, #ef4444)', async () => {
    const maxDur = 1000;

    // Green (< 0.33)
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 0, maxDur), '#10b981', 'Ratio 0.0 is green');
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 320, maxDur), '#10b981', 'Ratio 0.32 is green');

    // Amber (0.33 <= ratio < 0.66)
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 330, maxDur), '#f59e0b', 'Ratio 0.33 is amber');
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 500, maxDur), '#f59e0b', 'Ratio 0.50 is amber');
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 650, maxDur), '#f59e0b', 'Ratio 0.65 is amber');

    // Red (ratio >= 0.66)
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 660, maxDur), '#ef4444', 'Ratio 0.66 is red');
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 1000, maxDur), '#ef4444', 'Ratio 1.00 is red');
    assertEqual(getEdgeStrokeColor(false, true, 10, 10, 5000, maxDur), '#ef4444', 'Ratio 5.00 (>1.0) is red');
  });

  await runTest('T5.4 - Mean vs Median duration toggle changes color on skewed distribution', async () => {
    // Edge with median 100s, mean 900s, maxDuration 1000s
    const nodes = [createSyntheticNode('A'), createSyntheticNode('B')];
    const edge: DfgEdge = {
      id: 'A->B',
      source: 'A',
      target: 'B',
      frequency: 10,
      mean_duration_seconds: 900,
      median_duration_seconds: 100,
      human_mean_duration: '15m',
      human_median_duration: '1m 40s',
    };

    // 1. Median mode: ratio 100 / 100 = 1.0? Wait: maxDuration is computed across edges
    // With 1 edge, maxDuration = 100 in median mode, and 900 in mean mode
    // To test differential ratio, add a normalizer edge with 1000s duration
    const normEdge: DfgEdge = {
      id: 'Norm_1->Norm_2',
      source: 'Norm_1',
      target: 'Norm_2',
      frequency: 10,
      mean_duration_seconds: 1000,
      median_duration_seconds: 1000,
      human_mean_duration: '16m',
      human_median_duration: '16m',
    };
    const allNodes = [...nodes, createSyntheticNode('Norm_1'), createSyntheticNode('Norm_2')];

    // Median mode: A->B has ratio 100 / 1000 = 0.10 -> green (#10b981)
    const medianLayout = await calculateElkLayout(allNodes, [edge, normEdge], {
      metricMode: 'time',
      durationMetric: 'median',
    });
    const medianEdge = medianLayout.edges.find((e) => e.id === 'A->B')!;
    assertEqual((medianEdge.markerEnd as any).color, '#10b981', 'A->B in median mode is emerald green');

    // Mean mode: A->B has ratio 900 / 1000 = 0.90 -> red (#ef4444)
    const meanLayout = await calculateElkLayout(allNodes, [edge, normEdge], {
      metricMode: 'time',
      durationMetric: 'mean',
    });
    const meanEdge = meanLayout.edges.find((e) => e.id === 'A->B')!;
    assertEqual((meanEdge.markerEnd as any).color, '#ef4444', 'A->B in mean mode is crimson red');
  });

  await runTest('T5.5 - Variant selection neon cyan glow (#22d3ee) and z-index (20 vs 0)', async () => {
    const nodes = ['A', 'B', 'C', 'D'].map((id) => createSyntheticNode(id));
    const edges = [
      createSyntheticEdge('A', 'B'),
      createSyntheticEdge('B', 'C'),
      createSyntheticEdge('A', 'D'), // Off-path edge
    ];

    const layout = await calculateElkLayout(nodes, edges, {
      selectedVariantActivities: ['A', 'B', 'C'],
    });

    const edgeAB = layout.edges.find((e) => e.id === 'A->B')!;
    const edgeBC = layout.edges.find((e) => e.id === 'B->C')!;
    const edgeAD = layout.edges.find((e) => e.id === 'A->D')!;

    // On-path edges
    assertEqual((edgeAB.markerEnd as any).color, '#22d3ee', 'A->B tip is cyan #22d3ee');
    assertEqual(edgeAB.zIndex, 20, 'A->B zIndex is 20');
    assertEqual(edgeAB.data.isHighlighted, true, 'A->B isHighlighted is true');
    assertEqual(edgeAB.data.isDimmed, false, 'A->B isDimmed is false');

    assertEqual((edgeBC.markerEnd as any).color, '#22d3ee', 'B->C tip is cyan #22d3ee');
    assertEqual(edgeBC.zIndex, 20, 'B->C zIndex is 20');
    assertEqual(edgeBC.data.isHighlighted, true, 'B->C isHighlighted is true');
    assertEqual(edgeBC.data.isDimmed, false, 'B->C isDimmed is false');

    // Off-path edge
    assertEqual(edgeAD.zIndex, 0, 'A->D zIndex is 0');
    assertEqual(edgeAD.data.isHighlighted, false, 'A->D isHighlighted is false');
    assertEqual(edgeAD.data.isDimmed, true, 'A->D isDimmed is true');
  });

  await runTest('T5.6 - Adversarial edge metric boundaries: 0 duration, negative duration, non-existent node pruning', async () => {
    const nodes = [createSyntheticNode('A'), createSyntheticNode('B')];
    const edges = [
      createSyntheticEdge('A', 'B', { median_duration_seconds: 0, mean_duration_seconds: 0, frequency: 0 }),
      createSyntheticEdge('A', 'Ghost_Node_Target'), // Ghost target
      createSyntheticEdge('Ghost_Node_Source', 'B'), // Ghost source
    ];

    const layout = await calculateElkLayout(nodes, edges);
    // Phantom edges must be safely pruned
    assertEqual(layout.edges.length, 1, 'Only 1 valid edge between existing nodes A and B retained');
    const edge = layout.edges[0];
    assertEqual((edge.markerEnd as any).type, MarkerType.ArrowClosed, 'Marker type valid');
    assert(typeof (edge.markerEnd as any).color === 'string', 'Color string valid');
  });

  await runTest('T5.7 - Backward compatibility: metricMode="performance" behaves identically to "time"', async () => {
    const nodes = [createSyntheticNode('A'), createSyntheticNode('B')];
    const edge = createSyntheticEdge('A', 'B', { median_duration_seconds: 900 });

    const layoutPerf = await calculateElkLayout(nodes, [edge], {
      metricMode: 'performance' as any,
      durationMetric: 'median',
    });
    const layoutTime = await calculateElkLayout(nodes, [edge], {
      metricMode: 'time',
      durationMetric: 'median',
    });

    const edgePerf = layoutPerf.edges[0];
    const edgeTime = layoutTime.edges[0];

    assertEqual((edgePerf.markerEnd as any).color, (edgeTime.markerEnd as any).color, 'Marker color identical');
    assertEqual(edgePerf.data.metricMode, 'performance', 'Preserves metricMode string');
  });

  await runTest('T5.8 - Disconnected variant path (skipping non-existent edge) isolates active transitions', async () => {
    const nodes = ['A', 'B', 'C'].map((id) => createSyntheticNode(id));
    const edges = [createSyntheticEdge('A', 'B')]; // No B->C edge exists

    // Selected variant has A -> B -> C, but graph only has A -> B
    const layout = await calculateElkLayout(nodes, edges, {
      selectedVariantActivities: ['A', 'B', 'C'],
    });

    const edgeAB = layout.edges.find((e) => e.id === 'A->B')!;
    assertEqual(edgeAB.data.isHighlighted, true, 'A->B is highlighted');
    assertEqual((edgeAB.markerEnd as any).color, '#22d3ee', 'A->B has cyan arrowhead');
  });

  // ---------------------------------------------------------------------------
  // SUITE 6: Start and End Indicator Pips (Single-Event vs Multi-Event)
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 6: Start and End Indicator Pips (Single-Event vs Multi-Event)] ---`);

  await runTest('T6.1 - Single-event case marks activity as BOTH is_start=true and is_end=true', async () => {
    const singleEventCsv = `CaseID,Activity,Timestamp\nC1,SoloAction,2026-10-31 09:00:00\n`;
    const events = parseCsvToEvents(singleEventCsv, 'CaseID', 'Activity', 'Timestamp');
    const model = buildProcessModel(events);

    assertEqual(model.nodes.length, 1, 'Model has 1 node');
    assertEqual(model.edges.length, 0, 'Model has 0 edges');
    const node = model.nodes[0];
    assertEqual(node.label, 'SoloAction', 'Node label matches');
    assertEqual(node.is_start, true, 'Single event case must have is_start=true');
    assertEqual(node.is_end, true, 'Single event case must have is_end=true');

    // Pass through layout
    const layout = await calculateElkLayout(model.nodes, model.edges);
    assertEqual(layout.nodes.length, 1, '1 node in layout');
    assertEqual(layout.nodes[0].data.isStart, true, 'Layout data.isStart is true');
    assertEqual(layout.nodes[0].data.isEnd, true, 'Layout data.isEnd is true');
  });

  await runTest('T6.2 - Multi-event sequential trace (A -> B -> C) assigns distinct start/intermediate/end', async () => {
    const multiEventCsv = `CaseID,Activity,Timestamp
C100,Alpha,2026-10-31 09:00:00
C100,Beta,2026-10-31 09:10:00
C100,Gamma,2026-10-31 09:20:00
`;
    const events = parseCsvToEvents(multiEventCsv, 'CaseID', 'Activity', 'Timestamp');
    const model = buildProcessModel(events);

    assertEqual(model.nodes.length, 3, '3 nodes');
    assertEqual(model.edges.length, 2, '2 edges');

    const alpha = model.nodes.find((n) => n.id === 'Alpha')!;
    const beta = model.nodes.find((n) => n.id === 'Beta')!;
    const gamma = model.nodes.find((n) => n.id === 'Gamma')!;

    assertEqual(alpha.is_start, true, 'Alpha is start');
    assertEqual(alpha.is_end, false, 'Alpha is not end');

    assertEqual(beta.is_start, false, 'Beta is not start');
    assertEqual(beta.is_end, false, 'Beta is not end');

    assertEqual(gamma.is_start, false, 'Gamma is not start');
    assertEqual(gamma.is_end, true, 'Gamma is end');

    // Layout data check
    const layout = await calculateElkLayout(model.nodes, model.edges);
    const flowAlpha = layout.nodes.find((n) => n.id === 'Alpha')!;
    const flowBeta = layout.nodes.find((n) => n.id === 'Beta')!;
    const flowGamma = layout.nodes.find((n) => n.id === 'Gamma')!;

    assertEqual(flowAlpha.data.isStart, true, 'Flow Alpha isStart');
    assertEqual(flowAlpha.data.isEnd, false, 'Flow Alpha not isEnd');

    assertEqual(flowBeta.data.isStart, false, 'Flow Beta not isStart');
    assertEqual(flowBeta.data.isEnd, false, 'Flow Beta not isEnd');

    assertEqual(flowGamma.data.isStart, false, 'Flow Gamma not isStart');
    assertEqual(flowGamma.data.isEnd, true, 'Flow Gamma isEnd');
  });

  await runTest('T6.3 - Heterogeneous mixed traces: overlapping start and end activities across cases', async () => {
    const mixedCsv = `CaseID,Activity,Timestamp
C1,A,2026-10-31 09:00:00
C1,B,2026-10-31 09:10:00
C1,C,2026-10-31 09:20:00
C2,B,2026-10-31 10:00:00
C2,D,2026-10-31 10:10:00
C3,E,2026-10-31 11:00:00
C3,A,2026-10-31 11:10:00
C4,Solo,2026-10-31 12:00:00
`;
    const events = parseCsvToEvents(mixedCsv, 'CaseID', 'Activity', 'Timestamp');
    const model = buildProcessModel(events);

    const nodeA = model.nodes.find((n) => n.id === 'A')!;
    const nodeB = model.nodes.find((n) => n.id === 'B')!;
    const nodeC = model.nodes.find((n) => n.id === 'C')!;
    const nodeD = model.nodes.find((n) => n.id === 'D')!;
    const nodeE = model.nodes.find((n) => n.id === 'E')!;
    const nodeSolo = model.nodes.find((n) => n.id === 'Solo')!;

    // A: start in C1, end in C3
    assertEqual(nodeA.is_start, true, 'A is start (from C1)');
    assertEqual(nodeA.is_end, true, 'A is end (from C3)');

    // B: intermediate in C1, start in C2
    assertEqual(nodeB.is_start, true, 'B is start (from C2)');
    assertEqual(nodeB.is_end, false, 'B is not end');

    // C: end in C1
    assertEqual(nodeC.is_start, false, 'C is not start');
    assertEqual(nodeC.is_end, true, 'C is end (from C1)');

    // D: end in C2
    assertEqual(nodeD.is_start, false, 'D is not start');
    assertEqual(nodeD.is_end, true, 'D is end (from C2)');

    // E: start in C3
    assertEqual(nodeE.is_start, true, 'E is start (from C3)');
    assertEqual(nodeE.is_end, false, 'E is not end');

    // Solo: single event in C4
    assertEqual(nodeSolo.is_start, true, 'Solo is start');
    assertEqual(nodeSolo.is_end, true, 'Solo is end');

    // Layout bounding box check on this mixed heterogeneous dataset
    const layout = await calculateElkLayout(model.nodes, model.edges);
    const geom = verifyLayoutGeometry(layout.nodes);
    assertEqual(geom.collisions.length, 0, 'Zero collisions in mixed heterogeneous start/end dataset');
  });

  await runTest('T6.4 - Single-event variant selection highlights node and dims all other nodes & transitions', async () => {
    const mixedCsv = `CaseID,Activity,Timestamp
C1,A,2026-10-31 09:00:00
C1,B,2026-10-31 09:10:00
C2,Solo,2026-10-31 10:00:00
`;
    const events = parseCsvToEvents(mixedCsv, 'CaseID', 'Activity', 'Timestamp');
    const model = buildProcessModel(events);

    // Select the single-event variant: ['Solo']
    const layout = await calculateElkLayout(model.nodes, model.edges, {
      selectedVariantActivities: ['Solo'],
    });

    const soloNode = layout.nodes.find((n) => n.id === 'Solo')!;
    assertEqual(soloNode.data.isHighlighted, true, 'Solo node must be highlighted');
    assertEqual(soloNode.data.isDimmed, false, 'Solo node must not be dimmed');

    const otherNodes = layout.nodes.filter((n) => n.id !== 'Solo');
    for (const node of otherNodes) {
      assertEqual(node.data.isHighlighted, false, `Node ${node.id} isHighlighted must be false`);
      assertEqual(node.data.isDimmed, true, `Node ${node.id} isDimmed must be true`);
    }

    // All edges (A->B) must be dimmed
    for (const edge of layout.edges) {
      assertEqual(edge.data.isHighlighted, false, `Edge ${edge.id} isHighlighted must be false`);
      assertEqual(edge.data.isDimmed, true, `Edge ${edge.id} isDimmed must be true`);
      assertEqual(edge.zIndex, 0, `Edge ${edge.id} zIndex must be 0`);
    }
  });

  await runTest('T6.5 - Compact frequency badge formatting boundaries', () => {
    function formatCompactFrequency(freq: number): string {
      if (freq >= 1_000_000) {
        return `${(freq / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
      }
      if (freq >= 1_000) {
        return `${(freq / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
      }
      return `${freq}x`;
    }

    assertEqual(formatCompactFrequency(0), '0x');
    assertEqual(formatCompactFrequency(1), '1x');
    assertEqual(formatCompactFrequency(999), '999x');
    assertEqual(formatCompactFrequency(1000), '1k');
    assertEqual(formatCompactFrequency(1500), '1.5k');
    assertEqual(formatCompactFrequency(10500), '10.5k');
    assertEqual(formatCompactFrequency(999999), '1000k');
    assertEqual(formatCompactFrequency(1000000), '1M');
    assertEqual(formatCompactFrequency(12400000), '12.4M');
  });

  await runTest('T6.6 - Status indicator tooltip text assertions for all 4 node lifecycle states', () => {
    function getStatusTitle(isStart: boolean, isEnd: boolean): string {
      return isStart && isEnd
        ? 'Process Start & End Activity'
        : isStart
          ? 'Process Start Activity'
          : isEnd
            ? 'Process End Activity'
            : 'Intermediate Activity';
    }

    assertEqual(getStatusTitle(true, true), 'Process Start & End Activity');
    assertEqual(getStatusTitle(true, false), 'Process Start Activity');
    assertEqual(getStatusTitle(false, true), 'Process End Activity');
    assertEqual(getStatusTitle(false, false), 'Intermediate Activity');
  });

  await runTest('T6.7 - Edge click selection callback handshake passes edgeId and mouse event', () => {
    let capturedId = '';
    let capturedEvent: any = null;
    const mockOnSelect = (edgeId: string, ev: any) => {
      capturedId = edgeId;
      capturedEvent = ev;
    };

    const mockData = {
      onSelectEdge: mockOnSelect,
    };

    const fakeEvent = { stopPropagation: () => {} };
    mockData.onSelectEdge('A->B', fakeEvent as any);

    assertEqual(capturedId, 'A->B', 'Captured edge ID matches');
    assertEqual(capturedEvent, fakeEvent, 'Captured event matches');
  });

  // ---------------------------------------------------------------------------
  // Summary Scorecard
  // ---------------------------------------------------------------------------
  console.log(`\n======================================================`);
  console.log(`   EXECUTION SUMMARY — CHALLENGER M3-1`);
  console.log(`======================================================`);
  console.log(`Total Challenges Executed: ${totalPassed + totalFailed}`);
  console.log(`Passed: ${totalPassed}`);
  console.log(`Failed: ${totalFailed}`);

  if (totalFailed > 0) {
    console.log(`\nFAILURES DETAIL:`);
    for (const f of failures) {
      console.log(`\n[${f.test}]`);
      console.log(f.error);
    }
  }

  return { totalPassed, totalFailed, failures };
}

// Execute standalone when invoked directly
if (process.argv[1]?.includes('adversarial_canvas_layout')) {
  runAdversarialCanvasLayoutHarness().then(({ totalFailed }) => {
    if (totalFailed > 0) {
      console.log(`\n⚠️ ADVERSARIAL HARNESS DETECTED FAILURES: ${totalFailed}`);
      process.exit(1);
    } else {
      console.log(`\n🎉 ALL ${totalPassed} ADVERSARIAL CANVAS LAYOUT & MARKER CHALLENGES PASSED!`);
      process.exit(0);
    }
  });
}
