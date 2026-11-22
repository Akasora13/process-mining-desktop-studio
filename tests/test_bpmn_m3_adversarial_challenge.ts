/**
 * Empirical Adversarial Challenge Test Suite: Milestone 3 Canvas & Visual Audit Feedback
 * 
 * Tests CustomTransitionEdge.tsx, elkLayout.ts, and simulationEngine.ts under stress,
 * adversarial edge cases, and extreme inputs:
 * 
 * 1. Edge rendering with isDeviating: true and edge case counts: 0, 1, 999999, negative, undefined, NaN.
 * 2. SVG styling attributes: crimson #ef4444, strokeDasharray: '6 4', marker fill, drop shadow glow.
 * 3. Concurrency badge rendering: isParallel: true renders '⚡ Parallel [AND]' badge.
 * 4. Dual state: BOTH isDeviating: true AND isParallel: true renders cleanly in vertical stack without collision.
 * 5. Normal conforming edges without flags render standard frequency/duration metrics without distortion.
 * 6. ElkLayout anti-collision t-shifting and curve evaluation under invalid coordinates.
 * 7. Simulation engine multi-branch concurrency splitting.
 */

import assert from 'node:assert';
import React from 'react';
(globalThis as any).React = React;

import { Position } from '@xyflow/react';
import { CustomTransitionEdge, evaluateCubicBezier } from '../src/components/CustomTransitionEdge.js';
import { calculateElkLayout } from '../src/utils/elkLayout.js';
import {
  enrichConcurrentSimulationTokens,
  getActiveTokensAtTime,
  calculateSimulationBounds,
} from '../src/utils/simulationEngine.js';
import type { DfgNode, DfgEdge, SimulationToken } from '../src/types/processMining.js';
import type { ConcurrencyPair } from '../src/types/bpmn.js';

console.log(`\n======================================================================`);
console.log(`   EMPIRICAL ADVERSARIAL CHALLENGE: BPMN M3 VISUAL CANVAS & EDGES`);
console.log(`======================================================================\n`);

interface ChallengeTest {
  name: string;
  fn: () => void | Promise<void>;
}

const tests: ChallengeTest[] = [];

function challenge(name: string, fn: () => void | Promise<void>) {
  tests.push({ name, fn });
}

// Helper: Inspect VDOM elements produced by CustomTransitionEdge
function inspectEdgeVDOM(props: any) {
  const vdom: any = CustomTransitionEdge(props);
  const children = React.Children.toArray(vdom.props.children);
  const [defsEl, baseEdgeEl, labelRendererEl] = children as any[];

  const marker = defsEl.props.children;
  const polyline = marker.props.children;
  const labelContainer = labelRendererEl.props.children;
  const labelBadges = React.Children.toArray(labelContainer.props.children);

  return {
    defs: defsEl,
    marker,
    polyline,
    baseEdge: baseEdgeEl,
    labelRenderer: labelRendererEl,
    labelContainer,
    labelBadges,
  };
}

const baseProps: any = {
  id: 'edge_A_B',
  source: 'A',
  target: 'B',
  sourceX: 100,
  sourceY: 100,
  targetX: 300,
  targetY: 300,
  sourcePosition: Position.Bottom,
  targetPosition: Position.Top,
  selected: false,
  data: {
    frequency: 10,
    maxFrequency: 100,
    meanDurationSeconds: 60,
    medianDurationSeconds: 45,
    maxDurationSeconds: 200,
    humanMeanDuration: '1m',
    humanMedianDuration: '45s',
    metricMode: 'frequency',
    durationMetric: 'median',
  },
};

// ===========================================================================
// DIMENSION 1: Edge Rendering with isDeviating: true & Boundary Counts
// ===========================================================================

challenge('ADV-M3.1: Deviation count 0 renders warning badge with 0 kasus', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: 0 },
  });

  const devBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-rose-500')
  );
  assert.ok(devBadge, 'Deviation badge must exist when isDeviating is true');
  const spanText = JSON.stringify(devBadge.props.children);
  assert.ok(spanText.includes('0'), `Must display 0 kasus, got: ${spanText}`);
});

challenge('ADV-M3.2: Deviation count 1 renders warning badge with 1 kasus', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: 1 },
  });

  const devBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-rose-500')
  );
  assert.ok(devBadge, 'Deviation badge must exist');
  const spanText = JSON.stringify(devBadge.props.children);
  assert.ok(spanText.includes('1'), `Must display 1 kasus, got: ${spanText}`);
});

challenge('ADV-M3.3: Deviation count 999999 renders huge count without truncation or NaN', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: 999999 },
  });

  const devBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-rose-500')
  );
  assert.ok(devBadge, 'Deviation badge must exist');
  const spanText = JSON.stringify(devBadge.props.children);
  assert.ok(spanText.includes('999999'), `Must display 999999 kasus, got: ${spanText}`);
});

challenge('ADV-M3.4: Deviation count negative (-10) renders safely without throwing', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: -10 },
  });

  const devBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-rose-500')
  );
  assert.ok(devBadge, 'Deviation badge must exist');
  const spanText = JSON.stringify(devBadge.props.children);
  assert.ok(spanText.includes('-10'), `Must display -10 kasus, got: ${spanText}`);
});

challenge('ADV-M3.5: Deviation count undefined falls back to 1 kasus', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: undefined },
  });

  const devBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-rose-500')
  );
  assert.ok(devBadge, 'Deviation badge must exist');
  const spanText = JSON.stringify(devBadge.props.children);
  assert.ok(spanText.includes('1'), `Fallback must be 1 kasus, got: ${spanText}`);
});

challenge('ADV-M3.6: elkLayout calculateElkLayout maps deviating edges with caseCount', async () => {
  const sampleNodes: DfgNode[] = [
    { id: 'Start', label: 'Start', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'DevNode', label: 'DevNode', absolute_frequency: 5, case_frequency: 5, is_start: false, is_end: true },
  ];
  const sampleEdges: DfgEdge[] = [
    {
      id: 'Start->DevNode',
      source: 'Start',
      target: 'DevNode',
      frequency: 5,
      mean_duration_seconds: 10,
      median_duration_seconds: 10,
      human_mean_duration: '10s',
      human_median_duration: '10s',
    },
  ];

  // Case 1: normal deviating edge with caseCount 8
  const res1 = await calculateElkLayout(sampleNodes, sampleEdges, {
    deviatingEdges: [{ source: 'Start', target: 'DevNode', caseCount: 8 }],
  });
  assert.strictEqual(res1.edges[0].data.isDeviating, true, 'Edge should be flagged isDeviating: true');
  assert.strictEqual(res1.edges[0].data.deviationCaseCount, 8, 'Edge deviationCaseCount should be 8');

  // Case 2: caseCount <= 0 should NOT be flagged as deviating
  const res2 = await calculateElkLayout(sampleNodes, sampleEdges, {
    deviatingEdges: [{ source: 'Start', target: 'DevNode', caseCount: 0 }],
  });
  assert.strictEqual(res2.edges[0].data.isDeviating, false, 'caseCount: 0 must not flag isDeviating');

  // Case 3: caseCount undefined falls back to 1
  const res3 = await calculateElkLayout(sampleNodes, sampleEdges, {
    deviatingEdges: [{ source: 'Start', target: 'DevNode' }],
  });
  assert.strictEqual(res3.edges[0].data.isDeviating, true, 'Undefined caseCount defaults to 1 and flags true');
  assert.strictEqual(res3.edges[0].data.deviationCaseCount, 1, 'Default caseCount should be 1');
});

// ===========================================================================
// DIMENSION 2: SVG Styling Attributes & Glow Filter Precision
// ===========================================================================

challenge('ADV-M3.7: SVG attributes for unselected deviating edge (#ef4444, 6 4, 5px glow, marker fill)', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: 3 },
    selected: false,
  });

  // BaseEdge style assertions
  const style = vdom.baseEdge.props.style;
  assert.strictEqual(style.stroke, '#ef4444', 'Stroke color must be #ef4444');
  assert.strictEqual(style.strokeDasharray, '6 4', "Stroke dasharray must be '6 4'");
  assert.strictEqual(
    style.filter,
    'drop-shadow(0 0 5px rgba(239, 68, 68, 0.6))',
    'Drop shadow must be 5px glow with 0.6 opacity'
  );

  // Marker assertions
  assert.strictEqual(vdom.polyline.props.fill, '#ef4444', 'Marker arrowhead polyline fill must be #ef4444');
  assert.strictEqual(vdom.polyline.props.stroke, '#ef4444', 'Marker arrowhead polyline stroke must be #ef4444');
  assert.strictEqual(vdom.baseEdge.props.markerEnd, `url(#${vdom.marker.props.id})`, 'markerEnd must match marker id');
});

challenge('ADV-M3.8: SVG attributes for selected deviating edge (amplified 8px glow, thicker stroke)', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isDeviating: true, deviationCaseCount: 3 },
    selected: true,
  });

  const style = vdom.baseEdge.props.style;
  assert.strictEqual(style.stroke, '#ef4444', 'Stroke color must remain #ef4444 when selected');
  assert.strictEqual(style.strokeDasharray, '6 4', "Stroke dasharray must remain '6 4'");
  assert.strictEqual(
    style.filter,
    'drop-shadow(0 0 8px rgba(239, 68, 68, 0.9))',
    'Drop shadow must amplify to 8px glow with 0.9 opacity when selected'
  );
  assert.ok(style.strokeWidth > 1.5, 'Stroke width must include selection boost');
});

challenge('ADV-M3.9: Edge ID with special characters generates valid sanitized SVG marker ID', () => {
  const weirdId = 'edge::node/123->node#456.special';
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    id: weirdId,
    data: { ...baseProps.data, isDeviating: true },
  });

  const markerId = vdom.marker.props.id;
  assert.ok(!/[^a-zA-Z0-9_-]/.test(markerId), `Marker ID "${markerId}" must only contain alphanumeric, dash, or underscore`);
  assert.strictEqual(vdom.baseEdge.props.markerEnd, `url(#${markerId})`, 'markerEnd must link to sanitized marker ID');
});

// ===========================================================================
// DIMENSION 3: Concurrency Badge Rendering (isParallel: true)
// ===========================================================================

challenge('ADV-M3.10: isParallel: true renders concurrency badge with amber badge classes', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isParallel: true },
  });

  const parallelBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-amber-500')
  );
  assert.ok(parallelBadge, 'Concurrency badge must be rendered when isParallel: true');
  const spanText = JSON.stringify(parallelBadge.props.children);
  assert.ok(spanText.includes('⚡ Parallel [AND]'), `Badge must show ⚡ Parallel [AND], got: ${spanText}`);
});

challenge('ADV-M3.11: isParallel: false strictly omits concurrency badge', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, isParallel: false },
  });

  const parallelBadge = vdom.labelBadges.find((b: any) =>
    b?.props?.className?.includes('text-amber-500')
  );
  assert.strictEqual(parallelBadge, undefined, 'Concurrency badge must NOT exist when isParallel: false');
});

challenge('ADV-M3.12: elkLayout calculateElkLayout bidirectional concurrency pairs matching', async () => {
  const sampleNodes: DfgNode[] = [
    { id: 'TaskA', label: 'TaskA', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'TaskB', label: 'TaskB', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: false },
    { id: 'TaskC', label: 'TaskC', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
  ];
  const sampleEdges: DfgEdge[] = [
    {
      id: 'TaskA->TaskB',
      source: 'TaskA',
      target: 'TaskB',
      frequency: 8,
      mean_duration_seconds: 20,
      median_duration_seconds: 20,
      human_mean_duration: '20s',
      human_median_duration: '20s',
    },
    {
      id: 'TaskB->TaskA',
      source: 'TaskB',
      target: 'TaskA',
      frequency: 2,
      mean_duration_seconds: 15,
      median_duration_seconds: 15,
      human_mean_duration: '15s',
      human_median_duration: '15s',
    },
    {
      id: 'TaskB->TaskC',
      source: 'TaskB',
      target: 'TaskC',
      frequency: 10,
      mean_duration_seconds: 30,
      median_duration_seconds: 30,
      human_mean_duration: '30s',
      human_median_duration: '30s',
    },
  ];

  const res = await calculateElkLayout(sampleNodes, sampleEdges, {
    concurrencyPairs: [{ activityA: 'TaskA', activityB: 'TaskB' }],
  });

  const edgeAB = res.edges.find((e) => e.id === 'TaskA->TaskB')!;
  const edgeBA = res.edges.find((e) => e.id === 'TaskB->TaskA')!;
  const edgeBC = res.edges.find((e) => e.id === 'TaskB->TaskC')!;

  assert.strictEqual(edgeAB.data.isParallel, true, 'TaskA->TaskB must be marked parallel');
  assert.strictEqual(edgeBA.data.isParallel, true, 'TaskB->TaskA must be marked parallel (bidirectional)');
  assert.strictEqual(edgeBC.data.isParallel, false, 'TaskB->TaskC must NOT be marked parallel');
});

// ===========================================================================
// DIMENSION 4: Dual State (BOTH isDeviating AND isParallel)
// ===========================================================================

challenge('ADV-M3.13: Edge with BOTH isDeviating: true AND isParallel: true renders clean vertical stack', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: {
      ...baseProps.data,
      isDeviating: true,
      deviationCaseCount: 4,
      isParallel: true,
    },
  });

  // Verify container styling uses flex column and gap-1
  const container = vdom.labelContainer;
  assert.ok(
    container.props.className.includes('flex flex-col items-center gap-1'),
    'Label container must use flex flex-col items-center gap-1 for clean vertical stacking'
  );

  // Exactly 3 child badges
  assert.strictEqual(vdom.labelBadges.length, 3, 'Must render exactly 3 child elements in label container');

  // Child 0: Concurrency badge
  const parallelBadge: any = vdom.labelBadges[0];
  assert.ok(parallelBadge.props.className.includes('text-amber-500'), 'Top badge must be concurrency badge');
  assert.ok(JSON.stringify(parallelBadge.props.children).includes('⚡ Parallel [AND]'));

  // Child 1: Metric pill (knockout container)
  const metricBadge: any = vdom.labelBadges[1];
  assert.strictEqual(metricBadge.props['data-testid'], `edge-label-${baseProps.id}`);
  assert.ok(metricBadge.props.className.includes('border-rose-500'), 'Metric pill must have rose border for deviation');

  // Child 2: Deviation badge
  const devBadge: any = vdom.labelBadges[2];
  assert.ok(devBadge.props.className.includes('text-rose-500'), 'Bottom badge must be deviation badge');
  const devText = JSON.stringify(devBadge.props.children);
  assert.ok(
    devText.includes('4') && (devText.includes('cases') || devText.includes('case') || devText.includes('kasus')),
    `Must contain 4 and case, got ${devText}`
  );

  // Edge SVG stroke attributes remain crimson dashed
  assert.strictEqual(vdom.baseEdge.props.style.stroke, '#ef4444');
  assert.strictEqual(vdom.baseEdge.props.style.strokeDasharray, '6 4');
});

// ===========================================================================
// DIMENSION 5: Conforming Edges without Flags (Zero Distortion)
// ===========================================================================

challenge('ADV-M3.14: Conforming edge in frequency mode renders solid continuous line without badges', () => {
  const vdom = inspectEdgeVDOM({
    ...baseProps,
    data: {
      ...baseProps.data,
      frequency: 25,
      maxFrequency: 100,
      isDeviating: false,
      isParallel: false,
    },
  });

  // No dasharray
  assert.strictEqual(vdom.baseEdge.props.style.strokeDasharray, undefined, 'Stroke must be solid (no strokeDasharray)');
  assert.strictEqual(vdom.baseEdge.props.style.filter, undefined, 'No glow filter on unselected conforming edge');

  // Exactly 1 child badge: the metric pill
  assert.strictEqual(vdom.labelBadges.length, 1, 'Only the metric pill should render for normal edge');
  const metricBadge: any = vdom.labelBadges[0];
  assert.strictEqual(metricBadge.props['data-testid'], `edge-label-${baseProps.id}`);
  assert.strictEqual(metricBadge.props.children, '25x');
});

challenge('ADV-M3.15: Conforming edge in performance mode renders duration and bottleneck colors', () => {
  // Test fast transition (< 0.66)
  const vdomFast = inspectEdgeVDOM({
    ...baseProps,
    data: {
      ...baseProps.data,
      metricMode: 'performance',
      durationMetric: 'median',
      medianDurationSeconds: 10,
      maxDurationSeconds: 100,
      humanMedianDuration: '10s',
      isDeviating: false,
      isParallel: false,
    },
  });
  assert.strictEqual(vdomFast.baseEdge.props.style.stroke, '#60a5fa', 'Fast bottleneck (<0.66) must be sapphire blue #60a5fa');
  const metricFast: any = vdomFast.labelBadges[0];
  assert.strictEqual(metricFast.props.children, '10s');

  // Test severe bottleneck (>= 0.66)
  const vdomSlow = inspectEdgeVDOM({
    ...baseProps,
    data: {
      ...baseProps.data,
      metricMode: 'performance',
      durationMetric: 'median',
      medianDurationSeconds: 85,
      maxDurationSeconds: 100,
      humanMedianDuration: '1m 25s',
      isDeviating: false,
      isParallel: false,
    },
  });
  assert.strictEqual(vdomSlow.baseEdge.props.style.stroke, '#f43f5e', 'Severe bottleneck (>=0.66) must be warm rose #f43f5e');
  const metricSlow: any = vdomSlow.labelBadges[0];
  assert.strictEqual(metricSlow.props.children, '1m 25s');
});

// ===========================================================================
// DIMENSION 6: Anti-Collision Layout & Bezier Coordinate Mathematics
// ===========================================================================

challenge('ADV-M3.16: evaluateCubicBezier handles extreme, NaN, and infinite inputs safely', () => {
  // Safe bounds [0, 1]
  const mid = evaluateCubicBezier(0.5, 0, 0, 100, 100);
  assert.strictEqual(mid, 50, 'Midpoint of symmetric bezier should be 50');

  // NaN input falls back to 0.5 safely
  const nanRes = evaluateCubicBezier(NaN, 0, 0, 100, 100);
  assert.strictEqual(nanRes, 50, 'NaN t should fallback to 0.5 evaluation');

  // Infinite input falls back to 0.5 safely
  const infRes = evaluateCubicBezier(Infinity, 0, 0, 100, 100);
  assert.strictEqual(infRes, 50, 'Infinite t should fallback to 0.5 evaluation');

  // Clamp t > 1 to 1 and t < 0 to 0
  const clampUpper = evaluateCubicBezier(1.5, 0, 25, 75, 100);
  assert.strictEqual(clampUpper, 100, 't > 1 should clamp to 1');
  const clampLower = evaluateCubicBezier(-0.5, 0, 25, 75, 100);
  assert.strictEqual(clampLower, 0, 't < 0 should clamp to 0');
});

challenge('ADV-M3.17: CustomTransitionEdge with custom labelT shifts badge coordinates along curve', () => {
  const vdomNormal = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, labelT: 0.5 },
  });
  const vdomShifted = inspectEdgeVDOM({
    ...baseProps,
    data: { ...baseProps.data, labelT: 0.38 },
  });

  const transformNormal = vdomNormal.labelContainer.props.style.transform;
  const transformShifted = vdomShifted.labelContainer.props.style.transform;

  assert.notStrictEqual(
    transformNormal,
    transformShifted,
    'Shifted labelT (0.38) must compute distinct label coordinates compared to default (0.5)'
  );
});

// ===========================================================================
// DIMENSION 7: Simulation Engine Multi-Branch Concurrency Splitting
// ===========================================================================

challenge('ADV-M3.18: enrichConcurrentSimulationTokens handles 2-way parallel split with simultaneous particles', () => {
  // Trace: A -> B -> C -> D, where B and C are concurrent (loan application model pattern)
  const sequentialTokens: SimulationToken[] = [
    { caseId: 'C1', sourceNode: 'A', targetNode: 'B', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
    { caseId: 'C1', sourceNode: 'B', targetNode: 'C', startTimestamp: 200, endTimestamp: 300, durationSeconds: 100 },
    { caseId: 'C1', sourceNode: 'C', targetNode: 'D', startTimestamp: 300, endTimestamp: 400, durationSeconds: 100 },
  ];

  const concurrencyPairs: ConcurrencyPair[] = [
    { activityA: 'B', activityB: 'C' },
  ];

  const enriched = enrichConcurrentSimulationTokens(sequentialTokens, concurrencyPairs);

  // Interleaving artifact B->C eliminated
  const hasBC = enriched.some((t) => t.sourceNode === 'B' && t.targetNode === 'C');
  assert.strictEqual(hasBC, false, 'Interleaving artifact B->C must be eliminated');

  // Parallel fork A->C generated
  const forkAC = enriched.find((t) => t.sourceNode === 'A' && t.targetNode === 'C');
  assert.ok(forkAC, 'Fork A->C must be generated');
  assert.strictEqual(forkAC!.startTimestamp, 100, 'Fork A->C starts simultaneously with A->B');

  // Parallel join B->D generated
  const joinBD = enriched.find((t) => t.sourceNode === 'B' && t.targetNode === 'D');
  assert.ok(joinBD, 'Join B->D must be generated');
  assert.strictEqual(joinBD!.endTimestamp, 400, 'Join B->D reaches D at t=400');

  // At virtual time t=150, exactly 2 particles travel simultaneously
  const activeAt150 = getActiveTokensAtTime(enriched, 150);
  assert.strictEqual(activeAt150.length, 2, 'Exactly 2 particles active at t=150');

  // Bounds
  const bounds = calculateSimulationBounds(enriched);
  assert.strictEqual(bounds.minTime, 100);
  assert.strictEqual(bounds.maxTime, 400);
});

challenge('ADV-M3.19: enrichConcurrentSimulationTokens boundary with multiple cases in parallel', () => {
  // Case C1 and Case C2 executing concurrently
  const multiCaseTokens: SimulationToken[] = [
    { caseId: 'C1', sourceNode: 'A', targetNode: 'B', startTimestamp: 100, endTimestamp: 200, durationSeconds: 100 },
    { caseId: 'C1', sourceNode: 'B', targetNode: 'C', startTimestamp: 200, endTimestamp: 300, durationSeconds: 100 },
    { caseId: 'C1', sourceNode: 'C', targetNode: 'D', startTimestamp: 300, endTimestamp: 400, durationSeconds: 100 },
    { caseId: 'C2', sourceNode: 'A', targetNode: 'B', startTimestamp: 120, endTimestamp: 220, durationSeconds: 100 },
    { caseId: 'C2', sourceNode: 'B', targetNode: 'C', startTimestamp: 220, endTimestamp: 320, durationSeconds: 100 },
    { caseId: 'C2', sourceNode: 'C', targetNode: 'D', startTimestamp: 320, endTimestamp: 420, durationSeconds: 100 },
  ];

  const enriched = enrichConcurrentSimulationTokens(multiCaseTokens, [
    { activityA: 'B', activityB: 'C' },
  ]);

  // Both cases must have B->C eliminated and fork/joins generated
  const c1Tokens = enriched.filter((t) => t.caseId === 'C1');
  const c2Tokens = enriched.filter((t) => t.caseId === 'C2');

  assert.strictEqual(c1Tokens.some((t) => t.sourceNode === 'B' && t.targetNode === 'C'), false);
  assert.strictEqual(c2Tokens.some((t) => t.sourceNode === 'B' && t.targetNode === 'C'), false);

  // Active tokens at t=160 across both cases
  const activeAt160 = getActiveTokensAtTime(enriched, 160);
  assert.strictEqual(activeAt160.length, 4, '4 particles active across 2 concurrent cases at t=160');
});

async function runAll() {
  let passedCount = 0;
  let failedCount = 0;

  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  ✓ PASS: ${t.name}`);
      passedCount++;
    } catch (err: any) {
      console.error(`  ✗ FAIL: ${t.name}`);
      console.error(`    Error: ${err.message}`);
      failedCount++;
    }
  }

  console.log(`\n======================================================================`);
  console.log(`   ADVERSARIAL CHALLENGE EXECUTION SUMMARY`);
  console.log(`======================================================================`);
  console.log(`Passed: ${passedCount}`);
  console.log(`Failed: ${failedCount}`);
  console.log(`Total:  ${passedCount + failedCount}`);

  if (failedCount > 0) {
    process.exit(1);
  } else {
    console.log(`\nALL ${passedCount} ADVERSARIAL CHALLENGE TESTS PASSED CLEANLY!\n`);
    process.exit(0);
  }
}

runAll().catch((err) => {
  console.error('Fatal test execution failure:', err);
  process.exit(1);
});
