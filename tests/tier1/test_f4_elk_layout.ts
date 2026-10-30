import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';
import { runElkLayout } from '../harness/layout.js';

const SUITE = 'Tier 1 - Feature 4: ELK.js Sugiyama hierarchical layout';

test(SUITE, 'T1.4.1 - Computes valid non-negative coordinates for all nodes', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  assertEqual(layout.nodes.length, model.nodes.length, 'Every node must receive layout positions');

  for (const node of layout.nodes) {
    assert(node.position !== undefined, `Node ${node.id} must have position`);
    assert(typeof node.position.x === 'number' && node.position.x >= 0, `Node ${node.id} x coordinate must be >= 0`);
    assert(typeof node.position.y === 'number' && node.position.y >= 0, `Node ${node.id} y coordinate must be >= 0`);
  }
});

test(SUITE, 'T1.4.2 - Strict downward flow hierarchy along sequential paths', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  const nodePosMap = new Map<string, { x: number; y: number }>();
  for (const n of layout.nodes) {
    nodePosMap.set(n.id, n.position);
  }

  // Check top-level start node "Submit Application" vs subsequent nodes
  const startPos = nodePosMap.get('Submit Application');
  const verifyPos = nodePosMap.get('Verify Identity & Documents');
  const disbursePos = nodePosMap.get('Disburse Funds');

  assert(startPos !== undefined, 'Submit Application must exist');
  assert(verifyPos !== undefined, 'Verify Identity & Documents must exist');
  assert(disbursePos !== undefined, 'Disburse Funds must exist');

  assert(startPos!.y < verifyPos!.y, `Start node y (${startPos!.y}) must be strictly less than verify node y (${verifyPos!.y})`);
  assert(verifyPos!.y < disbursePos!.y, `Verify node y (${verifyPos!.y}) must be strictly less than disburse node y (${disbursePos!.y})`);
});

test(SUITE, 'T1.4.3 - Node non-overlapping invariant across all placed nodes', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  const nodeWidth = 220;
  const nodeHeight = 85;

  const boxes = layout.nodes.map(n => ({
    id: n.id,
    left: n.position.x,
    right: n.position.x + nodeWidth,
    top: n.position.y,
    bottom: n.position.y + nodeHeight,
  }));

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const b1 = boxes[i];
      const b2 = boxes[j];

      // Two rectangles overlap iff they overlap in both horizontal and vertical projections
      const xOverlap = b1.left < b2.right && b1.right > b2.left;
      const yOverlap = b1.top < b2.bottom && b1.bottom > b2.top;

      assert(
        !(xOverlap && yOverlap),
        `Node bounding box collision detected between "${b1.id}" and "${b2.id}"!`
      );
    }
  }
});

test(SUITE, 'T1.4.4 - Edges reference valid source and target node identifiers', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  const nodeIds = new Set(layout.nodes.map(n => n.id));

  assertEqual(layout.edges.length, model.edges.length, 'Layout edges count must match input edges count');
  for (const edge of layout.edges) {
    assert(nodeIds.has(edge.source), `Edge source "${edge.source}" must exist in layout nodes`);
    assert(nodeIds.has(edge.target), `Edge target "${edge.target}" must exist in layout nodes`);
  }
});

test(SUITE, 'T1.4.5 - Diamond branching workflow renders without cycle or overlap', async () => {
  // A -> B and A -> C, then B -> D and C -> D
  const diamondNodes = [
    { id: 'A', label: 'A', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'B', label: 'B', absolute_frequency: 5, case_frequency: 5, is_start: false, is_end: false },
    { id: 'C', label: 'C', absolute_frequency: 5, case_frequency: 5, is_start: false, is_end: false },
    { id: 'D', label: 'D', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
  ];
  const diamondEdges = [
    { id: 'A->B', source: 'A', target: 'B', frequency: 5, mean_duration_seconds: 60, median_duration_seconds: 60, human_mean_duration: '1m', human_median_duration: '1m' },
    { id: 'A->C', source: 'A', target: 'C', frequency: 5, mean_duration_seconds: 60, median_duration_seconds: 60, human_mean_duration: '1m', human_median_duration: '1m' },
    { id: 'B->D', source: 'B', target: 'D', frequency: 5, mean_duration_seconds: 60, median_duration_seconds: 60, human_mean_duration: '1m', human_median_duration: '1m' },
    { id: 'C->D', source: 'C', target: 'D', frequency: 5, mean_duration_seconds: 60, median_duration_seconds: 60, human_mean_duration: '1m', human_median_duration: '1m' },
  ];

  const layout = await runElkLayout(diamondNodes, diamondEdges);
  const posMap = new Map(layout.nodes.map(n => [n.id, n.position]));

  const posA = posMap.get('A')!;
  const posB = posMap.get('B')!;
  const posC = posMap.get('C')!;
  const posD = posMap.get('D')!;

  assert(posA.y < posB.y, 'A must be above B');
  assert(posA.y < posC.y, 'A must be above C');
  assert(posB.y < posD.y, 'B must be above D');
  assert(posC.y < posD.y, 'C must be above D');

  // B and C are parallel branches, must have different X positions (no overlap)
  assert(Math.abs(posB.x - posC.x) >= 220, 'B and C must be horizontally separated by at least node width');
});
