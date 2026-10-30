/**
 * Tier 5 Adversarial Test Suite: Process Mining Desktop Studio (Challenger 2)
 *
 * Stress-tests edge cases, boundary anomalies, and concurrency/memory invariants:
 * 1. Variant Highlighting & Dimming Logic on Cyclic/Rework Graphs
 * 2. Start and End Badge Coexistence on Single-Event Traces
 * 3. Performance vs Frequency Mode Switching with Active Variant Selection
 * 4. CSV Parsing with Windows CRLF vs Unix LF vs Mixed Endings and UTF-8 BOM
 * 5. Memory and Compute Bounds During Rapid Successive Filtering Operations
 */

import { test, assert, assertEqual, assertRoughlyEqual } from './harness/testUtils.ts';
import {
  buildProcessModel,
  parseCsvToEvents,
  detectDelimiter,
  parseCsvRows,
  formatDuration,
} from '../src/services/tauriApi.ts';
import { calculateElkLayout, NODE_WIDTH, NODE_HEIGHT } from '../src/utils/elkLayout.ts';
import type { DfgNode, DfgEdge, EventRecord } from '../src/types/processMining.ts';

// =========================================================================
// SUITE 1: Variant Highlighting & Dimming on Cyclic / Rework Graphs
// =========================================================================
const SUITE_1 = 'Tier 5 - Area 1: Variant Highlighting on Cyclic/Rework Graphs';

test(SUITE_1, 'T5.2.1.1 - Complex rework cycle (A -> B -> C -> B -> C -> D) highlights rework edges', async () => {
  const events: EventRecord[] = [
    // Case 1: Rework loop B -> C -> B -> C
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(4000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date(5000) },
    { case_id: 'C1', activity: 'D', timestamp: new Date(6000) },
    // Case 2: Straight path A -> B -> D
    { case_id: 'C2', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'D', timestamp: new Date(3000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.variants.length, 2, 'Should discover exactly 2 trace variants');

  // Variant 1 is the rework variant (higher event count or same case count sorted)
  const reworkVariant = model.variants.find((v) => v.activities.length === 6)!;
  assert(reworkVariant !== undefined, 'Rework variant must exist');

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: reworkVariant.activities,
  });

  // Verify node highlighting: A, B, C, D are all in rework variant
  for (const node of layout.nodes) {
    assert(node.data.isHighlighted === true, `Node ${node.id} must be highlighted`);
    assert(node.data.isDimmed === false, `Node ${node.id} must not be dimmed`);
    assert(typeof node.position.x === 'number' && !isNaN(node.position.x));
    assert(typeof node.position.y === 'number' && !isNaN(node.position.y));
  }

  // Verify transition edge highlighting:
  // Highlighted: A->B, B->C, C->B, C->D
  // Dimmed: B->D (only in straight path)
  const edgeAB = layout.edges.find((e) => e.id === 'A->B')!;
  const edgeBC = layout.edges.find((e) => e.id === 'B->C')!;
  const edgeCB = layout.edges.find((e) => e.id === 'C->B')!;
  const edgeCD = layout.edges.find((e) => e.id === 'C->D')!;
  const edgeBD = layout.edges.find((e) => e.id === 'B->D')!;

  assert(edgeAB?.data?.isHighlighted, 'A->B must be highlighted');
  assert(edgeBC?.data?.isHighlighted, 'B->C must be highlighted');
  assert(edgeCB?.data?.isHighlighted, 'Cycle back-edge C->B must be highlighted');
  assert(edgeCD?.data?.isHighlighted, 'C->D must be highlighted');

  assert(edgeBD?.data?.isHighlighted === false, 'Straight edge B->D must NOT be highlighted');
  assert(edgeBD?.data?.isDimmed === true, 'Straight edge B->D must be dimmed');
});

test(SUITE_1, 'T5.2.1.2 - Activity self-loop variant (A -> B -> B -> B -> C) highlights self-loop edge', async () => {
  const events: EventRecord[] = [
    // Case 1: Self-loop repeated executions
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(4000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date(5000) },
    // Case 2: Standard execution without self-loop
    { case_id: 'C2', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'C', timestamp: new Date(3000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const selfLoopEdge = model.edges.find((e) => e.source === 'B' && e.target === 'B');
  assert(selfLoopEdge !== undefined, 'Self-loop B->B transition must exist in model');
  assertEqual(selfLoopEdge!.frequency, 2, 'Self-loop frequency must be 2');

  const loopVariant = model.variants.find((v) => v.activities.length === 5)!;
  const nonLoopVariant = model.variants.find((v) => v.activities.length === 3)!;

  // 1. When self-loop variant is selected
  const loopLayout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: loopVariant.activities,
  });
  const loopEdgeInLayout = loopLayout.edges.find((e) => e.id === 'B->B')!;
  assert(loopEdgeInLayout?.data?.isHighlighted, 'Self-loop edge B->B must be highlighted when loop variant selected');
  assert(!loopEdgeInLayout?.data?.isDimmed, 'Self-loop edge must not be dimmed');

  // 2. When non-loop variant is selected
  const nonLoopLayout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: nonLoopVariant.activities,
  });
  const nonLoopEdgeInLayout = nonLoopLayout.edges.find((e) => e.id === 'B->B')!;
  assert(nonLoopEdgeInLayout?.data?.isHighlighted === false, 'Self-loop B->B must NOT be highlighted');
  assert(nonLoopEdgeInLayout?.data?.isDimmed === true, 'Self-loop B->B must be dimmed');
});

test(SUITE_1, 'T5.2.1.3 - Multi-cycle / Nested cyclic graph isolates active cycle transitions', async () => {
  const events: EventRecord[] = [
    // Cycle 1: Submit -> Review -> Amend -> Review -> Manager Approval -> Disburse
    { case_id: 'C1', activity: 'Submit', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Review', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Amend', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'Review', timestamp: new Date(4000) },
    { case_id: 'C1', activity: 'Manager Approval', timestamp: new Date(5000) },
    { case_id: 'C1', activity: 'Disburse', timestamp: new Date(6000) },
    // Cycle 2: Submit -> Review -> Amend -> Resubmit -> Amend -> Review -> Reject
    { case_id: 'C2', activity: 'Submit', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'Review', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'Amend', timestamp: new Date(3000) },
    { case_id: 'C2', activity: 'Resubmit', timestamp: new Date(4000) },
    { case_id: 'C2', activity: 'Amend', timestamp: new Date(5000) },
    { case_id: 'C2', activity: 'Review', timestamp: new Date(6000) },
    { case_id: 'C2', activity: 'Reject', timestamp: new Date(7000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const rejectVariant = model.variants.find((v) => v.activities.includes('Reject'))!;

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: rejectVariant.activities,
  });

  // Cycle 2 specific nodes should be highlighted
  const rejectNode = layout.nodes.find((n) => n.id === 'Reject')!;
  const resubmitNode = layout.nodes.find((n) => n.id === 'Resubmit')!;
  assert(rejectNode.data.isHighlighted === true, 'Reject node must be highlighted');
  assert(resubmitNode.data.isHighlighted === true, 'Resubmit node must be highlighted');

  // Disburse and Manager Approval are NOT in Cycle 2
  const disburseNode = layout.nodes.find((n) => n.id === 'Disburse')!;
  const mgrNode = layout.nodes.find((n) => n.id === 'Manager Approval')!;
  assert(disburseNode.data.isDimmed === true, 'Disburse node must be dimmed');
  assert(mgrNode.data.isDimmed === true, 'Manager Approval node must be dimmed');

  // Cycle 2 specific transitions highlighted
  const amendResubmitEdge = layout.edges.find((e) => e.id === 'Amend->Resubmit')!;
  const resubmitAmendEdge = layout.edges.find((e) => e.id === 'Resubmit->Amend')!;
  const reviewRejectEdge = layout.edges.find((e) => e.id === 'Review->Reject')!;
  assert(amendResubmitEdge.data?.isHighlighted === true);
  assert(resubmitAmendEdge.data?.isHighlighted === true);
  assert(reviewRejectEdge.data?.isHighlighted === true);

  // Cycle 1 branch edge dimmed
  const reviewMgrEdge = layout.edges.find((e) => e.id === 'Review->Manager Approval')!;
  assert(reviewMgrEdge.data?.isHighlighted === false);
  assert(reviewMgrEdge.data?.isDimmed === true);
});

test(SUITE_1, 'T5.2.1.4 - Single-step variant in cyclic process dims all cyclic edges safely', async () => {
  const events: EventRecord[] = [
    // Case 1 has a cycle
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'A', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date(4000) },
    // Case 2 has single event "Emergency Abort"
    { case_id: 'C2', activity: 'Emergency Abort', timestamp: new Date(1500) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const abortVariant = model.variants.find((v) => v.activities.length === 1 && v.activities[0] === 'Emergency Abort')!;
  assert(abortVariant !== undefined, 'Abort variant must exist');

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: abortVariant.activities,
  });

  const abortNode = layout.nodes.find((n) => n.id === 'Emergency Abort')!;
  assert(abortNode.data.isHighlighted === true, 'Emergency Abort node must be highlighted');
  assert(abortNode.data.isDimmed === false, 'Emergency Abort node must not be dimmed');

  // All other nodes must be dimmed
  for (const node of layout.nodes.filter((n) => n.id !== 'Emergency Abort')) {
    assert(node.data.isHighlighted === false, `Node ${node.id} must not be highlighted`);
    assert(node.data.isDimmed === true, `Node ${node.id} must be dimmed`);
  }

  // ALL edges must be dimmed (including the cycle edges A->B, B->A, A->C)
  for (const edge of layout.edges) {
    assert(edge.data?.isHighlighted === false, `Edge ${edge.id} must not be highlighted`);
    assert(edge.data?.isDimmed === true, `Edge ${edge.id} must be dimmed`);
  }
});

test(SUITE_1, 'T5.2.1.5 - Non-existent/invalid variant fallback and empty variant states', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'Step1', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Step2', timestamp: new Date(2000) },
  ];

  // 1. Negative or non-existent variant in buildProcessModel falls back to all cases
  const modelFallback1 = buildProcessModel(events, 1.0, 1.0, -99);
  assertEqual(modelFallback1.nodes.length, 2);
  assertEqual(modelFallback1.edges.length, 1);

  const modelFallback2 = buildProcessModel(events, 1.0, 1.0, 9999);
  assertEqual(modelFallback2.nodes.length, 2);
  assertEqual(modelFallback2.edges.length, 1);

  // 2. calculateElkLayout with null or empty selectedVariantActivities
  const layoutNull = await calculateElkLayout(modelFallback1.nodes, modelFallback1.edges, {
    selectedVariantActivities: null,
  });
  for (const n of layoutNull.nodes) {
    assertEqual(n.data.isHighlighted, false);
    assertEqual(n.data.isDimmed, false);
  }
  for (const e of layoutNull.edges) {
    assertEqual(e.data?.isHighlighted, false);
    assertEqual(e.data?.isDimmed, false);
  }

  const layoutEmpty = await calculateElkLayout(modelFallback1.nodes, modelFallback1.edges, {
    selectedVariantActivities: [],
  });
  for (const n of layoutEmpty.nodes) {
    assertEqual(n.data.isHighlighted, false);
    assertEqual(n.data.isDimmed, false);
  }
});

// =========================================================================
// SUITE 2: Start and End Badge Coexistence on Single-Event Traces
// =========================================================================
const SUITE_2 = 'Tier 5 - Area 2: Start & End Badge Coexistence on Single-Event Traces';

test(SUITE_2, 'T5.2.2.1 - Pure single-event dataset has nodes with both isStart and isEnd true', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'Instant Wire Transfer', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'Instant Wire Transfer', timestamp: new Date(2000) },
    { case_id: 'C3', activity: 'Instant Wire Transfer', timestamp: new Date(3000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.summary.total_cases, 3);
  assertEqual(model.summary.total_events, 3);
  assertEqual(model.summary.total_activities, 1);
  assertEqual(model.summary.total_variants, 1);
  assertEqual(model.summary.avg_case_duration_seconds, 0);
  assertEqual(model.summary.human_avg_case_duration, '0s');

  assertEqual(model.nodes.length, 1);
  assertEqual(model.edges.length, 0, 'No transition edges can exist for single-event cases');

  const node = model.nodes[0];
  assert(node.is_start === true, 'Single event activity must have is_start = true');
  assert(node.is_end === true, 'Single event activity must have is_end = true');
  assertEqual(node.case_frequency, 3);
  assertEqual(node.absolute_frequency, 3);

  const layout = await calculateElkLayout(model.nodes, model.edges);
  assertEqual(layout.nodes.length, 1);
  assertEqual(layout.edges.length, 0);
  assert(layout.nodes[0].data.isStart === true);
  assert(layout.nodes[0].data.isEnd === true);
  assert(layout.nodes[0].position.x >= 0);
  assert(layout.nodes[0].position.y >= 0);
});

test(SUITE_2, 'T5.2.2.2 - Heterogeneous process with mixed single-event and multi-event traces', async () => {
  const events: EventRecord[] = [
    // Case 1: Apply -> Verify -> Disburse (Apply=start, Disburse=end)
    { case_id: 'C1', activity: 'Apply', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Verify', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'Disburse', timestamp: new Date(3000) },
    // Case 2: Verify (single event -> Verify is both start and end)
    { case_id: 'C2', activity: 'Verify', timestamp: new Date(2500) },
    // Case 3: Disburse -> Audit (Disburse=start, Audit=end)
    { case_id: 'C3', activity: 'Disburse', timestamp: new Date(4000) },
    { case_id: 'C3', activity: 'Audit', timestamp: new Date(5000) },
    // Case 4: Standalone (single event isolated node)
    { case_id: 'C4', activity: 'Standalone', timestamp: new Date(6000) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const applyNode = model.nodes.find((n) => n.id === 'Apply')!;
  const verifyNode = model.nodes.find((n) => n.id === 'Verify')!;
  const disburseNode = model.nodes.find((n) => n.id === 'Disburse')!;
  const auditNode = model.nodes.find((n) => n.id === 'Audit')!;
  const standaloneNode = model.nodes.find((n) => n.id === 'Standalone')!;

  // Apply is start only
  assertEqual(applyNode.is_start, true);
  assertEqual(applyNode.is_end, false);

  // Verify is both start (from C2) and end (from C2), intermediate in C1
  assertEqual(verifyNode.is_start, true, 'Verify must have is_start = true due to C2');
  assertEqual(verifyNode.is_end, true, 'Verify must have is_end = true due to C2');

  // Disburse is end in C1, start in C3 -> both start and end!
  assertEqual(disburseNode.is_start, true, 'Disburse must have is_start = true due to C3');
  assertEqual(disburseNode.is_end, true, 'Disburse must have is_end = true due to C1');

  // Audit is end only
  assertEqual(auditNode.is_start, false);
  assertEqual(auditNode.is_end, true);

  // Standalone is isolated, both start and end
  assertEqual(standaloneNode.is_start, true);
  assertEqual(standaloneNode.is_end, true);
});

test(SUITE_2, 'T5.2.2.3 - Layout non-overlap invariant for heterogeneous start/end badge nodes', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'Alpha', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Beta', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'Beta', timestamp: new Date(1500) },
    { case_id: 'C3', activity: 'Gamma', timestamp: new Date(2500) },
    { case_id: 'C4', activity: 'Delta', timestamp: new Date(3500) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const layout = await calculateElkLayout(model.nodes, model.edges);

  // Verify bounding box non-overlap for all node pairs
  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      const n1 = layout.nodes[i];
      const n2 = layout.nodes[j];

      const r1 = {
        left: n1.position.x,
        right: n1.position.x + NODE_WIDTH,
        top: n1.position.y,
        bottom: n1.position.y + NODE_HEIGHT,
      };

      const r2 = {
        left: n2.position.x,
        right: n2.position.x + NODE_WIDTH,
        top: n2.position.y,
        bottom: n2.position.y + NODE_HEIGHT,
      };

      // Disjoint if one is strictly to the left, right, above, or below the other
      const disjoint =
        r1.right <= r2.left ||
        r2.right <= r1.left ||
        r1.bottom <= r2.top ||
        r2.bottom <= r1.top;

      assert(
        disjoint,
        `Nodes ${n1.id} and ${n2.id} must not overlap! Pos1: (${r1.left}, ${r1.top}), Pos2: (${r2.left}, ${r2.top})`
      );
    }
  }
});

test(SUITE_2, 'T5.2.2.4 - Single-event trace variant selection highlights node and dims all edges', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'Step A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Step B', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'Standalone Step', timestamp: new Date(1500) },
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const standaloneVariant = model.variants.find((v) => v.activities.includes('Standalone Step'))!;
  assert(standaloneVariant !== undefined);

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: standaloneVariant.activities,
  });

  const standaloneNode = layout.nodes.find((n) => n.id === 'Standalone Step')!;
  assert(standaloneNode.data.isHighlighted === true);
  assert(standaloneNode.data.isDimmed === false);

  const otherNodes = layout.nodes.filter((n) => n.id !== 'Standalone Step');
  for (const n of otherNodes) {
    assert(n.data.isHighlighted === false);
    assert(n.data.isDimmed === true);
  }

  // Edge Step A -> Step B must be dimmed
  const edge = layout.edges.find((e) => e.id === 'Step A->Step B')!;
  assert(edge.data?.isHighlighted === false);
  assert(edge.data?.isDimmed === true);
});

test(SUITE_2, 'T5.2.2.5 - Zero-duration delta and sub-second timestamp calculations', () => {
  // 1. Exactly 0s
  assertEqual(formatDuration(0), '0s');
  assertEqual(formatDuration(-5), '0s');
  assertEqual(formatDuration(NaN), '0s');

  // 2. Sub-second (0.4s) rounds to 0s
  assertEqual(formatDuration(0.4), '0s');

  // 3. Exactly 0.6s rounds to 1s
  assertEqual(formatDuration(0.6), '1s');

  // 4. Edge with 0 duration between two events with identical timestamps
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'Trigger', timestamp: new Date('2026-09-01T12:00:00.000Z') },
    { case_id: 'C1', activity: 'Webhook', timestamp: new Date('2026-09-01T12:00:00.000Z') },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.edges.length, 1);
  assertEqual(model.edges[0].mean_duration_seconds, 0);
  assertEqual(model.edges[0].human_mean_duration, '0s');
  assertEqual(model.edges[0].human_median_duration, '0s');
});

// =========================================================================
// SUITE 3: Performance vs Frequency Mode Switching with Active Variant
// =========================================================================
const SUITE_3 = 'Tier 5 - Area 3: Performance vs Frequency Mode Switching Invariants';

test(SUITE_3, 'T5.2.3.1 - Frequency mode with active variant selection shows frequency badges', async () => {
  const events: EventRecord[] = [
    // Variant 1 (3 cases)
    { case_id: 'C1', activity: 'Start', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Process', timestamp: new Date(61000) }, // 60s
    { case_id: 'C1', activity: 'Finish', timestamp: new Date(181000) }, // 120s
    { case_id: 'C2', activity: 'Start', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'Process', timestamp: new Date(62000) },
    { case_id: 'C2', activity: 'Finish', timestamp: new Date(182000) },
    { case_id: 'C3', activity: 'Start', timestamp: new Date(3000) },
    { case_id: 'C3', activity: 'Process', timestamp: new Date(63000) },
    { case_id: 'C3', activity: 'Finish', timestamp: new Date(183000) },
    // Variant 2 (1 case: bypass Process, 1 day duration)
    { case_id: 'C4', activity: 'Start', timestamp: new Date(0) },
    { case_id: 'C4', activity: 'Finish', timestamp: new Date(86400 * 1000) }, // 1d
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const v1 = model.variants.find((v) => v.activities.length === 3)!;

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'frequency',
    selectedVariantActivities: v1.activities,
  });

  const edgeStartProcess = layout.edges.find((e) => e.id === 'Start->Process')!;
  const edgeStartFinish = layout.edges.find((e) => e.id === 'Start->Finish')!;

  // In frequency mode:
  assertEqual(edgeStartProcess.data?.metricMode, 'frequency');
  assertEqual(edgeStartProcess.data?.frequency, 3);
  assertEqual(edgeStartProcess.data?.isHighlighted, true);
  assertEqual(edgeStartProcess.data?.isDimmed, false);

  assertEqual(edgeStartFinish.data?.metricMode, 'frequency');
  assertEqual(edgeStartFinish.data?.frequency, 1);
  assertEqual(edgeStartFinish.data?.isHighlighted, false);
  assertEqual(edgeStartFinish.data?.isDimmed, true);
});

test(SUITE_3, 'T5.2.3.2 - Switching to Performance Mode retains highlight and displays lead times', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'Start', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Process', timestamp: new Date(61000) }, // 60s = 1m
    { case_id: 'C1', activity: 'Finish', timestamp: new Date(181000) }, // 120s = 2m
    { case_id: 'C2', activity: 'Start', timestamp: new Date(0) },
    { case_id: 'C2', activity: 'Finish', timestamp: new Date(86400 * 1000) }, // 1d
  ];

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const v1 = model.variants.find((v) => v.activities.length === 3)!;

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
    selectedVariantActivities: v1.activities,
  });

  const edgeStartProcess = layout.edges.find((e) => e.id === 'Start->Process')!;
  const edgeStartFinish = layout.edges.find((e) => e.id === 'Start->Finish')!;

  assertEqual(edgeStartProcess.data?.metricMode, 'performance');
  assertEqual(edgeStartProcess.data?.durationMetric, 'median');
  assertEqual(edgeStartProcess.data?.isHighlighted, true);
  assertEqual(edgeStartProcess.data?.humanMedianDuration, '1m');

  assertEqual(edgeStartFinish.data?.metricMode, 'performance');
  assertEqual(edgeStartFinish.data?.isDimmed, true);
  assertEqual(edgeStartFinish.data?.humanMedianDuration, '1.0d');
  assert(edgeStartFinish.data!.maxDurationSeconds >= 86400);
});

test(SUITE_3, 'T5.2.3.3 - Toggling durationMetric (median vs mean) with extreme outlier delay', async () => {
  // 9 normal cases of 10s delay, 1 extreme outlier case of 86,400s delay
  const events: EventRecord[] = [];
  for (let i = 1; i <= 9; i++) {
    events.push({ case_id: `C${i}`, activity: 'Task1', timestamp: new Date(i * 100000) });
    events.push({ case_id: `C${i}`, activity: 'Task2', timestamp: new Date(i * 100000 + 10000) }); // 10s
  }
  events.push({ case_id: 'C10', activity: 'Task1', timestamp: new Date(1000000) });
  events.push({ case_id: 'C10', activity: 'Task2', timestamp: new Date(1000000 + 86400 * 1000) }); // 86,400s

  const model = buildProcessModel(events, 1.0, 1.0, null);
  const edge = model.edges.find((e) => e.id === 'Task1->Task2')!;

  // Median: middle value of [10, 10, 10, 10, 10, 10, 10, 10, 10, 86400] is 10s
  assertEqual(edge.median_duration_seconds, 10);
  assertEqual(edge.human_median_duration, '10s');

  // Mean: (9 * 10 + 86400) / 10 = 86490 / 10 = 8649s (~2h 24m)
  assertRoughlyEqual(edge.mean_duration_seconds, 8649, 0.1);
  assertEqual(edge.human_mean_duration, '2h 24m');

  // Test layout in median mode
  const layoutMedian = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
  });
  const edgeMedian = layoutMedian.edges.find((e) => e.id === 'Task1->Task2')!;
  assertEqual(edgeMedian.data?.durationMetric, 'median');
  assertEqual(edgeMedian.data?.humanMedianDuration, '10s');

  // Test layout in mean mode
  const layoutMean = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'mean',
  });
  const edgeMean = layoutMean.edges.find((e) => e.id === 'Task1->Task2')!;
  assertEqual(edgeMean.data?.durationMetric, 'mean');
  assertEqual(edgeMean.data?.humanMeanDuration, '2h 24m');
});

test(SUITE_3, 'T5.2.3.4 - Reverting from Performance back to Frequency preserves variant state', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'A', timestamp: new Date(3000) },
    { case_id: 'C2', activity: 'C', timestamp: new Date(4000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);
  const v1 = model.variants[0];

  // 1. Performance mode
  const perfLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
    selectedVariantActivities: v1.activities,
  });

  // 2. Frequency mode
  const freqLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'frequency',
    selectedVariantActivities: v1.activities,
  });

  // Node positions must be strictly identical across mode toggles
  for (const pNode of perfLayout.nodes) {
    const fNode = freqLayout.nodes.find((n) => n.id === pNode.id)!;
    assertEqual(pNode.position.x, fNode.position.x);
    assertEqual(pNode.position.y, fNode.position.y);
    assertEqual(pNode.data.isHighlighted, fNode.data.isHighlighted);
    assertEqual(pNode.data.isDimmed, fNode.data.isDimmed);
  }

  // Edge highlight/dim states preserved
  for (const pEdge of perfLayout.edges) {
    const fEdge = freqLayout.edges.find((e) => e.id === pEdge.id)!;
    assertEqual(pEdge.data?.isHighlighted, fEdge.data?.isHighlighted);
    assertEqual(pEdge.data?.isDimmed, fEdge.data?.isDimmed);
    assertEqual(fEdge.data?.metricMode, 'frequency');
  }
});

test(SUITE_3, 'T5.2.3.5 - Clearing variant selection in Performance mode restores full opacity', async () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(3000) },
    { case_id: 'C2', activity: 'C', timestamp: new Date(4000) },
  ];
  const model = buildProcessModel(events, 1.0, 1.0, null);

  const clearedLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
    selectedVariantActivities: null,
  });

  for (const n of clearedLayout.nodes) {
    assertEqual(n.data.isHighlighted, false);
    assertEqual(n.data.isDimmed, false);
  }
  for (const e of clearedLayout.edges) {
    assertEqual(e.data?.isHighlighted, false);
    assertEqual(e.data?.isDimmed, false);
    assertEqual(e.data?.metricMode, 'performance');
  }
});

// =========================================================================
// SUITE 4: CSV Parsing with CRLF, LF, Mixed Endings & UTF-8 BOM
// =========================================================================
const SUITE_4 = 'Tier 5 - Area 4: CSV Parsing with CRLF, Mixed Endings & UTF-8 BOM';

test(SUITE_4, 'T5.2.4.1 - Windows CRLF (\\r\\n) with UTF-8 BOM byte sequence', () => {
  const csv = '\uFEFFcase_id,activity,timestamp\r\nCASE-01,Submit,2026-09-01 08:00:00\r\nCASE-01,Approve,2026-09-01 09:00:00\r\n';
  const delim = detectDelimiter(csv, 'case_id', 'activity');
  assertEqual(delim, ',');

  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 2);
  assertEqual(events[0].case_id, 'CASE-01');
  assertEqual(events[0].activity, 'Submit');
  assert(!events[0].case_id.includes('\r'), 'case_id must not retain \\r carriage return');
  assert(!events[0].activity.includes('\r'), 'activity must not retain \\r carriage return');
});

test(SUITE_4, 'T5.2.4.2 - Mixed line endings (\\r\\n and \\n) within the same CSV file', () => {
  const csv = 'case_id,activity,timestamp\r\nC1,Step A,2026-09-01 08:00:00\nC1,Step B,2026-09-01 08:30:00\r\nC2,Step A,2026-09-01 09:00:00\nC2,Step C,2026-09-01 09:45:00\r\n';
  const rows = parseCsvRows(csv, ',');
  assertEqual(rows.length, 5, 'Must parse exactly 1 header + 4 data rows');

  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 4);
  const model = buildProcessModel(events, 1.0, 1.0, null);
  assertEqual(model.summary.total_cases, 2);
  assertEqual(model.summary.total_events, 4);
});

test(SUITE_4, 'T5.2.4.3 - RFC-4180 complex quoting with CRLF inside quoted values', () => {
  const csv = 'case_id,activity,timestamp\r\nC101,"Verify\r\nIdentity\r\nDocuments",2026-09-01 08:00:00\r\nC101,"Approve\nLoan",2026-09-01 09:00:00\r\n';
  const rows = parseCsvRows(csv, ',');
  assertEqual(rows.length, 3, 'Must treat multi-line quoted cell as a single record');

  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 2);
  assertEqual(events[0].case_id, 'C101');
  assert(events[0].activity.includes('Verify'), 'First activity must contain Verify');
  assert(events[0].activity.includes('Documents'), 'First activity must contain Documents');
  assertEqual(events[1].activity, 'Approve\nLoan');
});

test(SUITE_4, 'T5.2.4.4 - Semicolon, Tab, and Pipe delimiters with CRLF and UTF-8 BOM', () => {
  // Semicolon
  const psv1 = '\uFEFFcase_id;activity;timestamp\r\nC1;Task 1;2026-09-01 08:00:00\r\nC1;Task 2;2026-09-01 09:00:00\r\n';
  assertEqual(detectDelimiter(psv1, 'case_id', 'activity'), ';');
  assertEqual(parseCsvToEvents(psv1, 'case_id', 'activity', 'timestamp').length, 2);

  // Tab
  const psv2 = '\uFEFFcase_id\tactivity\ttimestamp\r\nC1\tTask 1\t2026-09-01 08:00:00\r\nC1\tTask 2\t2026-09-01 09:00:00\r\n';
  assertEqual(detectDelimiter(psv2, 'case_id', 'activity'), '\t');
  assertEqual(parseCsvToEvents(psv2, 'case_id', 'activity', 'timestamp').length, 2);

  // Pipe
  const psv3 = '\uFEFFcase_id|activity|timestamp\r\nC1|Task 1|2026-09-01 08:00:00\r\nC1|Task 2|2026-09-01 09:00:00\r\n';
  assertEqual(detectDelimiter(psv3, 'case_id', 'activity'), '|');
  assertEqual(parseCsvToEvents(psv3, 'case_id', 'activity', 'timestamp').length, 2);
});

test(SUITE_4, 'T5.2.4.5 - Leading blank lines, trailing CRLFs, and escaped quotes with CRLF', () => {
  const csv = '\r\n\r\ncase_id,activity,timestamp\r\n\r\nC1,"Assess ""High Value"" Risk",2026-09-01 08:00:00\r\n\r\nC1,Disburse,2026-09-01 09:00:00\r\n\r\n\r\n';
  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  assertEqual(events.length, 2);
  assertEqual(events[0].activity, 'Assess "High Value" Risk');
  assertEqual(events[1].activity, 'Disburse');
});

// =========================================================================
// SUITE 5: Memory and Compute Bounds During Rapid Successive Filtering
// =========================================================================
const SUITE_5 = 'Tier 5 - Area 5: Memory & Compute Bounds During Rapid Filtering';

test(SUITE_5, 'T5.2.5.1 - Debounced filter calculation cancellation simulation', async () => {
  // Simulate 10 rapid slider updates where only the final one completes
  let executedCount = 0;
  let lastValue = 0;

  function simulateDebounce(values: number[], delayMs = 15): Promise<number> {
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      let pendingVal = 0;

      for (let i = 0; i < values.length; i++) {
        const val = values[i];
        if (timer) clearTimeout(timer);
        pendingVal = val;
        timer = setTimeout(() => {
          executedCount++;
          lastValue = pendingVal;
          resolve(lastValue);
        }, delayMs);
      }
    });
  }

  const finalVal = await simulateDebounce([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]);
  assertEqual(finalVal, 1.0, 'Final debounced value must be 1.0');
  assertEqual(executedCount, 1, 'Only exactly 1 execution should occur after rapid debounce');
});

test(SUITE_5, 'T5.2.5.2 - Stress testing rapid successive buildProcessModel on 10,000-event log', () => {
  // Synthesize 1,000 cases, 10,000 events across 20 activities
  const activities = [
    'Submit', 'Check Identity', 'Credit Check', 'Risk Scoring', 'Manual Review',
    'Docs Request', 'Docs Upload', 'Docs Verify', 'Compliance Audit', 'Manager Review',
    'Director Signoff', 'Legal Check', 'Approve Offer', 'Issue Offer', 'Customer Review',
    'Customer Sign', 'Security Check', 'Escrow Transfer', 'Disburse Funds', 'Archive Case',
  ];

  const events: EventRecord[] = [];
  const baseTime = new Date('2026-09-01T08:00:00Z').getTime();

  for (let c = 1; c <= 1000; c++) {
    const caseId = `STRESS-CASE-${c}`;
    const traceLen = 6 + (c % 8); // 6 to 13 events per case
    for (let step = 0; step < traceLen; step++) {
      const actIdx = (step * 2 + (c % 5)) % activities.length;
      events.push({
        case_id: caseId,
        activity: activities[actIdx],
        timestamp: new Date(baseTime + c * 3600000 + step * 60000),
      });
    }
  }

  assertEqual(events.length >= 6000, true, 'Synthesized large event log');

  const startTime = Date.now();
  const runCount = 25;

  for (let r = 0; r < runCount; r++) {
    const actPct = 0.2 + (r % 8) * 0.1; // 0.2 to 0.9
    const pathPct = 0.1 + (r % 9) * 0.1; // 0.1 to 0.9
    const model = buildProcessModel(events, actPct, pathPct, null);

    // Invariant assertions
    assert(model.nodes.length > 0 && model.nodes.length <= activities.length);
    assert(model.edges.length <= model.nodes.length * (model.nodes.length));
    assert(model.summary.total_cases === 1000);
    assert(model.summary.total_events === events.length);
  }

  const elapsedMs = Date.now() - startTime;
  const avgMsPerRun = elapsedMs / runCount;

  // Must complete 25 runs under 2500ms total (average < 100ms per run)
  assert(
    elapsedMs < 2500,
    `Stress test of 25 runs took ${elapsedMs}ms (avg ${avgMsPerRun.toFixed(1)}ms/run), expected < 2500ms`
  );
});

test(SUITE_5, 'T5.2.5.3 - Graph structural invariants under rapid threshold variations', () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(2000) },
    { case_id: 'C1', activity: 'C', timestamp: new Date(3000) },
    { case_id: 'C1', activity: 'D', timestamp: new Date(4000) },
    { case_id: 'C2', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(2500) },
    { case_id: 'C3', activity: 'A', timestamp: new Date(1000) },
  ];

  const testThresholds = [
    { a: 0.1, p: 0.1 },
    { a: 0.25, p: 0.5 },
    { a: 0.5, p: 0.25 },
    { a: 0.75, p: 0.75 },
    { a: 1.0, p: 0.0 },
    { a: 0.0, p: 1.0 },
    { a: 1.0, p: 1.0 },
  ];

  for (const { a, p } of testThresholds) {
    const model = buildProcessModel(events, a, p, null);
    const nodeIds = new Set(model.nodes.map((n) => n.id));

    // Cascade pruning invariant: every edge source and target must be present in visible nodes
    for (const edge of model.edges) {
      assert(
        nodeIds.has(edge.source),
        `Dangling edge source '${edge.source}' not found in visible nodes at a=${a}, p=${p}`
      );
      assert(
        nodeIds.has(edge.target),
        `Dangling edge target '${edge.target}' not found in visible nodes at a=${a}, p=${p}`
      );
    }
  }
});

test(SUITE_5, 'T5.2.5.4 - Rapid alternating between extreme boundary states (0.0 vs 1.0)', () => {
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'X', timestamp: new Date(1000) },
    { case_id: 'C1', activity: 'Y', timestamp: new Date(2000) },
    { case_id: 'C2', activity: 'X', timestamp: new Date(1500) },
    { case_id: 'C2', activity: 'Z', timestamp: new Date(2500) },
  ];

  for (let i = 0; i < 10; i++) {
    // 0.0 boundary
    const minModel = buildProcessModel(events, 0.0, 0.0, null);
    assertEqual(minModel.nodes.length, 1, 'At 0.0 activity threshold, clamp retains 1 most frequent node');
    assertEqual(minModel.nodes[0].id, 'X');
    assertEqual(minModel.edges.length, 0, 'At 0.0 path threshold, edges must be 0');

    // 1.0 boundary
    const maxModel = buildProcessModel(events, 1.0, 1.0, null);
    assertEqual(maxModel.nodes.length, 3);
    assertEqual(maxModel.edges.length, 2);
  }
});

test(SUITE_5, 'T5.2.5.5 - Memory heap delta measurement during rapid layout re-computation', async () => {
  const nodes: DfgNode[] = [
    { id: 'Node1', label: 'Node1', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'Node2', label: 'Node2', absolute_frequency: 8, case_frequency: 8, is_start: false, is_end: false },
    { id: 'Node3', label: 'Node3', absolute_frequency: 6, case_frequency: 6, is_start: false, is_end: false },
    { id: 'Node4', label: 'Node4', absolute_frequency: 4, case_frequency: 4, is_start: false, is_end: true },
  ];

  const edges: DfgEdge[] = [
    { id: 'Node1->Node2', source: 'Node1', target: 'Node2', frequency: 8, mean_duration_seconds: 60, median_duration_seconds: 60, human_mean_duration: '1m', human_median_duration: '1m' },
    { id: 'Node2->Node3', source: 'Node2', target: 'Node3', frequency: 6, mean_duration_seconds: 120, median_duration_seconds: 120, human_mean_duration: '2m', human_median_duration: '2m' },
    { id: 'Node3->Node4', source: 'Node3', target: 'Node4', frequency: 4, mean_duration_seconds: 180, median_duration_seconds: 180, human_mean_duration: '3m', human_median_duration: '3m' },
    { id: 'Node3->Node2', source: 'Node3', target: 'Node2', frequency: 2, mean_duration_seconds: 30, median_duration_seconds: 30, human_mean_duration: '30s', human_median_duration: '30s' }, // Cycle back-edge
  ];

  const initialMemory = process.memoryUsage().heapUsed;

  // Execute 10 successive layout computations
  for (let i = 0; i < 10; i++) {
    const layout = await calculateElkLayout(nodes, edges, {
      metricMode: i % 2 === 0 ? 'frequency' : 'performance',
      durationMetric: i % 4 === 0 ? 'median' : 'mean',
      selectedVariantActivities: i % 3 === 0 ? ['Node1', 'Node2', 'Node3', 'Node4'] : null,
    });
    assertEqual(layout.nodes.length, 4);
    assertEqual(layout.edges.length, 4);
  }

  const finalMemory = process.memoryUsage().heapUsed;
  const memoryDeltaMB = (finalMemory - initialMemory) / (1024 * 1024);

  // Memory delta should be modest (< 50MB for 10 layouts)
  assert(
    memoryDeltaMB < 50,
    `Memory delta of ${memoryDeltaMB.toFixed(2)} MB exceeded threshold of 50 MB`
  );
});

// =========================================================================
// TEST RUNNER EXECUTION (When executed directly via tsx)
// =========================================================================
async function runDirectly() {
  const { TestRegistry } = await import('./harness/testUtils.ts');
  const allTests = TestRegistry.getTests().filter((t) => t.suite.startsWith('Tier 5 - Area'));

  console.log('\n======================================================');
  console.log('   TIER 5 ADVERSARIAL TEST SUITE (CHALLENGER 2)');
  console.log('======================================================\n');
  console.log(`Total Adversarial Tests Registered: ${allTests.length}\n`);

  let passed = 0;
  let failed = 0;
  let currentSuite = '';

  for (const t of allTests) {
    if (t.suite !== currentSuite) {
      currentSuite = t.suite;
      console.log(`\n--- [${currentSuite}] ---`);
    }

    const start = Date.now();
    try {
      await t.fn();
      const dur = Date.now() - start;
      console.log(`  ✓ ${t.name} (${dur}ms)`);
      passed++;
    } catch (err: any) {
      const dur = Date.now() - start;
      console.log(`  ✗ ${t.name} (${dur}ms)`);
      console.error(`    Error: ${err.message}`);
      failed++;
    }
  }

  console.log('\n======================================================');
  console.log('   TIER 5 ADVERSARIAL EXECUTION SUMMARY');
  console.log('======================================================');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${allTests.length}`);

  if (failed > 0) {
    console.log('\nVERDICT: REJECT (Adversarial test failure detected)');
    process.exit(1);
  } else {
    console.log('\nVERDICT: APPROVE (All 25 adversarial test cases passed cleanly!)\n');
    process.exit(0);
  }
}

// Execute when invoked directly as entry script
if (process.argv[1] && (process.argv[1].endsWith('tier5_adversarial_2.ts') || process.argv[1].endsWith('tier5_adversarial_2.js') || process.argv[1].includes('tier5_adversarial_2'))) {
  runDirectly().catch((err) => {
    console.error('Fatal error in Tier 5 Adversarial Suite:', err);
    process.exit(1);
  });
}

export { runDirectly };
