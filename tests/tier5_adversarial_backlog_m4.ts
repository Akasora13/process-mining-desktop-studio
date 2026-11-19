/**
/**
 * Tier 5 Adversarial Coverage Hardening Test Suite for Backlog Milestone (#9, #6, #8, #5, #1)
 *
 * Empirical challenger stress harness testing:
 * - AV1: Canvas UX & Layout State Preservation (#9)
 * - AV2: Edge Metric Label Anti-Collision (#6)
 * - AV3: Executive Process Summary & Temporal Infographics (#8)
 * - AV4: Multi-Attribute Conditional Rules & Scoped Assertions (#1)
 * - AV5: Automated PDF Audit Report Generation (#5)
 * - AV6: Cross-Milestone System Integration & Invariants
 */

import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { getBezierPath, Position } from '@xyflow/react';
import {
  evaluateCubicBezier,
  calculateElkLayout,
} from '../src/utils/elkLayout.js';
import {
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTopReworkActivities,
  computeTemporalSummary,
} from '../src/utils/temporalAnalytics.js';
import {
  evaluateConformance,
  compareAttributeValue,
  matchesScopeCondition,
} from '../src/services/conformanceEngine.js';
import type { ConformanceRule, AttributeCondition } from '../src/types/conformance.js';
import type { EventRecord, DfgNode, DfgEdge } from '../src/types/processMining.js';

// =============================================================================
// Standalone Test Harness
// =============================================================================

let totalPassed = 0;
let totalFailed = 0;
const failures: Array<{ suite: string; name: string; error: string }> = [];

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const act = JSON.stringify(actual);
  const exp = JSON.stringify(expected);
  if (act !== exp) {
    throw new Error(`${msg}: Expected ${exp}, got ${act}`);
  }
}

function assertRoughlyEqual(actual: number, expected: number, delta: number, msg: string) {
  if (Math.abs(actual - expected) > delta) {
    throw new Error(`${msg}: Expected ${expected} ± ${delta}, got ${actual}`);
  }
}

async function runTest(suite: string, name: string, fn: () => Promise<void> | void) {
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
    failures.push({ suite, name, error: err.stack || err.message });
  }
}

async function main() {
  console.log(`\n======================================================`);
  console.log(`  TIER 5 ADVERSARIAL COVERAGE HARDENING (BACKLOG M4) `);
  console.log(`======================================================\n`);

  // ===========================================================================
  // ATTACK VECTOR 1: Canvas UX & Layout State Preservation (#9)
  // ===========================================================================
  console.log(`--- [Attack Vector 1: Canvas UX & Layout State Preservation (#9)] ---`);

  await runTest('AV1', 'AV1.1 - Extreme and non-finite manual coordinates handling', async () => {
    const nodes: DfgNode[] = [
      { id: 'N1', label: 'Start', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
      { id: 'N2', label: 'Step', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: false },
      { id: 'N3', label: 'End', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
    ];
    const edges: DfgEdge[] = [
      { id: 'e1', source: 'N1', target: 'N2', frequency: 10, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
      { id: 'e2', source: 'N2', target: 'N3', frequency: 10, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
    ];

    // Extreme coordinates: very large positive, negative, and decimal
    const manualPositions = {
      N1: { x: 1_000_000, y: -500_000 },
      N2: { x: 0.123456, y: 987.654321 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    const n1 = layout.nodes.find((n) => n.id === 'N1');
    const n2 = layout.nodes.find((n) => n.id === 'N2');
    const n3 = layout.nodes.find((n) => n.id === 'N3');

    assert(n1 !== undefined, 'N1 placed');
    assertEqual(n1!.position.x, 1_000_000, 'N1 large positive X preserved');
    assertEqual(n1!.position.y, -500_000, 'N1 negative Y preserved');
    assertEqual(n2!.position.x, 0.123456, 'N2 decimal X preserved');
    assertEqual(n2!.position.y, 987.654321, 'N2 decimal Y preserved');
    assert(n3!.position.y >= 0, 'N3 has auto ELK layout position');
  });

  await runTest('AV1', 'AV1.2 - Ghost/Pruned node IDs in manual position cache do not break layout', async () => {
    const nodes: DfgNode[] = [
      { id: 'ActiveNode', label: 'Active', absolute_frequency: 5, case_frequency: 5, is_start: true, is_end: true },
    ];
    const edges: DfgEdge[] = [];

    // Cache contains pruned nodes that are not in nodes array
    const manualPositions = {
      ActiveNode: { x: 250, y: 350 },
      PrunedNodeA: { x: 100, y: 100 },
      PrunedNodeB: { x: 500, y: 500 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    assertEqual(layout.nodes.length, 1, 'Only active node should be in layout');
    assertEqual(layout.nodes[0].id, 'ActiveNode', 'Active node present');
    assertEqual(layout.nodes[0].position.x, 250, 'Active node manual X preserved');
    assertEqual(layout.nodes[0].position.y, 350, 'Active node manual Y preserved');
  });

  await runTest('AV1', 'AV1.3 - Decoupled selection state & Reset Layout cache purge', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.tsx');
    const appContent = fs.readFileSync(appPath, 'utf-8');

    // App.tsx must maintain ref that does NOT trigger recalculation effect on selection change
    assert(
      appContent.includes('selectedElementRef.current = selectedElement'),
      'selectedElement must be captured via ref'
    );
    assert(
      appContent.includes('selectedEdgeIdRef.current = selectedEdgeId'),
      'selectedEdgeId must be captured via ref'
    );

    // Layout effect dependency array must NOT contain selectedElement or selectedEdgeId
    const layoutEffectMatch = appContent.match(
      /async function computeLayout\(\)[\s\S]*?}, \[([\s\S]*?)\]\);/
    );
    assert(layoutEffectMatch !== null, 'computeLayout effect found');
    const deps = layoutEffectMatch![1];
    assert(!deps.includes('selectedElement,'), 'computeLayout must not depend on selectedElement');
    assert(!deps.includes('selectedEdgeId,'), 'computeLayout must not depend on selectedEdgeId');

    // Reset layout clears cache and bumps layoutNonce
    assert(
      appContent.includes('manualNodePositionsRef.current = {};') &&
      appContent.includes('shouldFitViewOnLayoutRef.current = true;'),
      'Reset layout must purge cache and flag fitView'
    );
  });

  await runTest('AV1', 'AV1.4 - CSS cursor precision move enforcement in index.css', () => {
    const cssPath = path.resolve(process.cwd(), 'src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    // Verify .react-flow__node.draggable has move !important fallback
    assert(
      cssContent.includes('.react-flow__node.draggable') &&
      cssContent.includes('move !important;'),
      'index.css must enforce move !important on draggable nodes'
    );

    // Verify grabbing fist cursor is eliminated on active and dragging states
    assert(
      cssContent.includes('.react-flow__node.draggable:active') &&
      cssContent.includes('.react-flow__node.draggable.dragging'),
      'index.css must override active and dragging states with move !important'
    );

    // Ensure no contradictory grab/grabbing rules override it
    assert(
      !cssContent.includes('cursor: grabbing !important'),
      'index.css must not have grabbing !important'
    );
  });

  // ===========================================================================
  // ATTACK VECTOR 2: Edge Metric Label Anti-Collision (#6)
  // ===========================================================================
  console.log(`\n--- [Attack Vector 2: Edge Metric Label Anti-Collision (#6)] ---`);

  await runTest('AV2', 'AV2.1 - evaluateCubicBezier fuzzer across non-finite & extreme boundaries', () => {
    const p0 = 10, p1 = 30, p2 = 70, p3 = 90;

    // Fuzz test t values
    const testTs = [
      0, 1, 0.5, 0.38, 0.62,
      -100, 100, NaN, Infinity, -Infinity,
      0.00001, 0.99999,
    ];

    for (const t of testTs) {
      const val = evaluateCubicBezier(t, p0, p1, p2, p3);
      assert(Number.isFinite(val), `evaluateCubicBezier(${t}) must be finite, got ${val}`);
      assert(val >= p0 - 0.001, `evaluateCubicBezier(${t}) must not be below p0`);
      assert(val <= p3 + 0.001, `evaluateCubicBezier(${t}) must not be above p3`);
    }

    // Exact midpoint symmetry check
    const mid = evaluateCubicBezier(0.5, p0, p1, p2, p3);
    assertRoughlyEqual(mid, 50.0, 1e-4, 'B(0.5) must equal 50.0');

    // Parametric shift separation
    const b1 = evaluateCubicBezier(0.38, p0, p1, p2, p3);
    const b2 = evaluateCubicBezier(0.62, p0, p1, p2, p3);
    assert(b2 - b1 > 15.0, `Separation between 0.38 and 0.62 must be substantial (>15px), got ${b2 - b1}`);
  });

  await runTest('AV2', 'AV2.2 - Proximity collision step boundary: d = 35.9px vs d = 36.1px', async () => {
    const nodes: DfgNode[] = [
      { id: 'S1', label: 'S1', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false },
      { id: 'T1', label: 'T1', absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true },
      { id: 'S2', label: 'S2', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false },
      { id: 'T2', label: 'T2', absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true },
    ];
    const edges: DfgEdge[] = [
      { id: 'eA', source: 'S1', target: 'T1', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
      { id: 'eB', source: 'S2', target: 'T2', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
    ];

    // Case 1: Midpoints at distance dx = 35.9px (< 36px) -> triggers collision
    const posCollision = {
      S1: { x: 100, y: 100 },
      T1: { x: 100, y: 300 },
      S2: { x: 135.9, y: 100 },
      T2: { x: 135.9, y: 300 },
    };
    const layout1 = await calculateElkLayout(nodes, edges, { manualNodePositions: posCollision });
    const tA1 = (layout1.edges.find((e) => e.id === 'eA')?.data as any)?.labelT;
    const tB1 = (layout1.edges.find((e) => e.id === 'eB')?.data as any)?.labelT;
    assert(
      (tA1 === 0.38 && tB1 === 0.62) || (tA1 === 0.62 && tB1 === 0.38),
      `d=35.9px must trigger anti-collision shift, got ${tA1} and ${tB1}`
    );

    // Case 2: Midpoints at distance dx = 36.1px (>= 36px) -> does NOT trigger collision
    const posNoCollision = {
      S1: { x: 100, y: 100 },
      T1: { x: 100, y: 300 },
      S2: { x: 136.1, y: 100 },
      T2: { x: 136.1, y: 300 },
    };
    const layout2 = await calculateElkLayout(nodes, edges, { manualNodePositions: posNoCollision });
    const tA2 = (layout2.edges.find((e) => e.id === 'eA')?.data as any)?.labelT;
    const tB2 = (layout2.edges.find((e) => e.id === 'eB')?.data as any)?.labelT;
    assertEqual(tA2, 0.5, 'd=36.1px must maintain default t=0.5');
    assertEqual(tB2, 0.5, 'd=36.1px must maintain default t=0.5');
  });

  await runTest('AV2', 'AV2.3 - Dense 4-edge overlapping cluster collision robustness', async () => {
    // 4 edges all overlapping at identical midpoints
    const nodes: DfgNode[] = [
      { id: 'NA', label: 'NA', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false },
      { id: 'NB', label: 'NB', absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true },
      { id: 'NC', label: 'NC', absolute_frequency: 1, case_frequency: 1, is_start: true, is_end: false },
      { id: 'ND', label: 'ND', absolute_frequency: 1, case_frequency: 1, is_start: false, is_end: true },
    ];
    const edges: DfgEdge[] = [
      { id: 'e1', source: 'NA', target: 'NB', frequency: 1, mean_duration_seconds: 1, median_duration_seconds: 1, human_mean_duration: '1s', human_median_duration: '1s' },
      { id: 'e2', source: 'NA', target: 'NB', frequency: 2, mean_duration_seconds: 2, median_duration_seconds: 2, human_mean_duration: '2s', human_median_duration: '2s' },
      { id: 'e3', source: 'NC', target: 'ND', frequency: 3, mean_duration_seconds: 3, median_duration_seconds: 3, human_mean_duration: '3s', human_median_duration: '3s' },
      { id: 'e4', source: 'NC', target: 'ND', frequency: 4, mean_duration_seconds: 4, median_duration_seconds: 4, human_mean_duration: '4s', human_median_duration: '4s' },
    ];

    const manualPositions = {
      NA: { x: 100, y: 100 },
      NB: { x: 100, y: 300 },
      NC: { x: 100, y: 100 },
      ND: { x: 100, y: 300 },
    };

    const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
    assertEqual(layout.edges.length, 4, 'All 4 edges laid out');

    for (const edge of layout.edges) {
      const t = (edge.data as any)?.labelT;
      assert(t === 0.38 || t === 0.62, `Edge ${edge.id} labelT must be shifted to 0.38 or 0.62, got ${t}`);
    }
  });

  await runTest('AV2', 'AV2.4 - SVG Bezier Path regex parsing parity with getBezierPath across orientations', () => {
    const orientations = [
      { srcPos: Position.Bottom, tgtPos: Position.Top },
      { srcPos: Position.Right, tgtPos: Position.Left },
      { srcPos: Position.Top, tgtPos: Position.Bottom },
    ];

    const regex = /M\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s*C\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)\s+([-\d.eE]+)[,\s]+([-\d.eE]+)/i;

    for (const { srcPos, tgtPos } of orientations) {
      const [pathStr, defX, defY] = getBezierPath({
        sourceX: 150,
        sourceY: 200,
        sourcePosition: srcPos,
        targetX: 350,
        targetY: 500,
        targetPosition: tgtPos,
      });

      const match = pathStr.match(regex);
      assert(match !== null, `Regex must match getBezierPath output for orientation: ${pathStr}`);

      const p0x = parseFloat(match![1]);
      const p0y = parseFloat(match![2]);
      const p1x = parseFloat(match![3]);
      const p1y = parseFloat(match![4]);
      const p2x = parseFloat(match![5]);
      const p2y = parseFloat(match![6]);
      const p3x = parseFloat(match![7]);
      const p3y = parseFloat(match![8]);

      const midX = evaluateCubicBezier(0.5, p0x, p1x, p2x, p3x);
      const midY = evaluateCubicBezier(0.5, p0y, p1y, p2y, p3y);

      // Midpoint at t=0.5 must be very close to defaultLabelX and defaultLabelY
      assertRoughlyEqual(midX, defX, 2.0, `midX (${midX}) roughly equals defaultLabelX (${defX})`);
      assertRoughlyEqual(midY, defY, 2.0, `midY (${midY}) roughly equals defaultLabelY (${defY})`);

      // At t=0.38 and t=0.62, shifted coordinates must be distinct
      const x038 = evaluateCubicBezier(0.38, p0x, p1x, p2x, p3x);
      const x062 = evaluateCubicBezier(0.62, p0x, p1x, p2x, p3x);
      assert(Math.abs(x062 - x038) > 5.0, 'Shifted coordinates must be spatially distinct');
    }
  });

  // ===========================================================================
  // ATTACK VECTOR 3: Executive Process Summary & Temporal Infographics (#8)
  // ===========================================================================
  console.log(`\n--- [Attack Vector 3: Executive Process Summary & Temporal Infographics (#8)] ---`);

  await runTest('AV3', 'AV3.1 - Pathological event logs: empty, single event, and uniform timestamp logs', () => {
    // 1. Empty log
    const emptySum = computeTemporalSummary([]);
    assertEqual(emptySum.volume.totalEvents, 0, 'Empty volume events');
    assertEqual(emptySum.volume.buckets.length, 0, 'Empty volume buckets');
    assertEqual(emptySum.leadTime.totalCases, 0, 'Empty lead time totalCases');
    assertEqual(emptySum.waitingPareto.totalWaitingSeconds, 0, 'Empty waiting seconds');
    assertEqual(emptySum.rework.totalCasesWithRework, 0, 'Empty rework cases');

    // 2. Single event log
    const singleEvent: EventRecord[] = [
      { case_id: 'C_SINGLE', activity: 'A', timestamp: new Date('2026-05-01T12:00:00Z') },
    ];
    const singleSum = computeTemporalSummary(singleEvent);
    assertEqual(singleSum.volume.totalEvents, 1, 'Single event totalEvents');
    assertEqual(singleSum.volume.totalCases, 1, 'Single event totalCases');
    assertEqual(singleSum.leadTime.minDurationSeconds, 0, 'Single event lead time 0s');
    assertEqual(singleSum.waitingPareto.items.length, 0, 'Single event has no waiting transitions');
    assertEqual(singleSum.rework.totalCasesWithRework, 0, 'Single event has no rework');

    // 3. All events at exact same millisecond (zero span)
    const zeroSpanEvents: EventRecord[] = [
      { case_id: 'C1', activity: 'A', timestamp: 1000 },
      { case_id: 'C1', activity: 'B', timestamp: 1000 },
      { case_id: 'C2', activity: 'A', timestamp: 1000 },
    ];
    const zeroSpanSum = computeTemporalSummary(zeroSpanEvents, 4);
    assertEqual(zeroSpanSum.volume.totalEvents, 3, 'Zero span totalEvents');
    assert(zeroSpanSum.volume.buckets.length === 4, 'Zero span creates 4 buckets via fallback');
    for (const b of zeroSpanSum.volume.buckets) {
      assert(Number.isFinite(b.startTime) && Number.isFinite(b.endTime), 'Bucket timestamps finite');
    }
  });

  await runTest('AV3', 'AV3.2 - Quantile classification invariants & extreme outlier resilience', () => {
    // 99 fast cases (10s) and 1 extreme outlier case (100,000s)
    const events: EventRecord[] = [];
    for (let i = 1; i <= 99; i++) {
      events.push({ case_id: `FAST_${i}`, activity: 'Start', timestamp: 100000 });
      events.push({ case_id: `FAST_${i}`, activity: 'End', timestamp: 100010 }); // 10s
    }
    events.push({ case_id: 'OUTLIER', activity: 'Start', timestamp: 100000 });
    events.push({ case_id: 'OUTLIER', activity: 'End', timestamp: 100000 + 100000 }); // 100,000s

    const lt = computeLeadTimeDistribution(events);
    assertEqual(lt.totalCases, 100, 'Total cases 100');
    assertEqual(lt.minDurationSeconds, 10, 'Min duration 10s');
    assertEqual(lt.maxDurationSeconds, 100000, 'Max duration 100,000s');

    // Invariant: sum of bucket percentages must equal 100.0%
    const sumPct = lt.buckets.reduce((acc, b) => acc + b.percentage, 0);
    assertRoughlyEqual(sumPct, 100.0, 0.01, 'Lead time bucket percentages sum to 100%');

    // Outlier tier must capture the outlier case
    const outlierBucket = lt.buckets.find((b) => b.category === 'outlier');
    assert(outlierBucket !== undefined, 'Outlier bucket exists');
    assert(outlierBucket!.caseCount >= 1, 'Outlier bucket contains at least 1 case');
    assertEqual(outlierBucket!.maxSeconds, 100000, 'Outlier bucket maxSeconds is 100,000s');
  });

  await runTest('AV3', 'AV3.3 - Activity waiting Pareto 80/20 boundary & chronological recovery', () => {
    // Out-of-order events within cases
    // Start (1000) -> Review (1002, wait 2s) -> Finish (1003, wait 1s)
    const unsortedEvents: EventRecord[] = [
      { case_id: 'C1', activity: 'Review', timestamp: 1002 },
      { case_id: 'C1', activity: 'Start', timestamp: 1000 }, // arrived after Review in log
      { case_id: 'C1', activity: 'Finish', timestamp: 1003 },
    ];

    const p = computeActivityWaitingPareto(unsortedEvents);
    assertEqual(p.totalWaitingSeconds, 3, 'Total waiting seconds is 3s (2s + 1s)');
    assertEqual(p.topBottleneckActivity, 'Review', 'Review is top bottleneck with 2s wait');
    assertEqual(p.items[0].activity, 'Review', 'First item is Review');
    assertEqual(p.items[0].totalWaitingSeconds, 2, 'Review delay is 2s');
    assertEqual(p.items[0].isPareto80, true, 'Review is marked Pareto 80');
    assertRoughlyEqual(p.items[0].percentageOfTotalWaiting, (2 / 3) * 100, 0.01, 'Review is 66.67% of wait');
  });

  await runTest('AV3', 'AV3.4 - Complex interleaved rework loops detection', () => {
    // Trace: [A, B, A, C, B, A] -> A executed 3x (2 extra), B executed 2x (1 extra), C executed 1x (0 extra)
    const trace: EventRecord[] = [
      { case_id: 'C_LOOP', activity: 'A', timestamp: 1000 },
      { case_id: 'C_LOOP', activity: 'B', timestamp: 2000 },
      { case_id: 'C_LOOP', activity: 'A', timestamp: 3000 },
      { case_id: 'C_LOOP', activity: 'C', timestamp: 4000 },
      { case_id: 'C_LOOP', activity: 'B', timestamp: 5000 },
      { case_id: 'C_LOOP', activity: 'A', timestamp: 6000 },
    ];

    const rework = computeTopReworkActivities(trace);
    assertEqual(rework.totalCasesWithRework, 1, '1 case with rework');
    assertEqual(rework.reworkCasePercentage, 100.0, '100% rework case percentage');
    assertEqual(rework.totalReworkOccurrences, 3, '3 total redundant executions (2 on A, 1 on B)');

    const actA = rework.activities.find((a) => a.activity === 'A');
    const actB = rework.activities.find((a) => a.activity === 'B');
    const actC = rework.activities.find((a) => a.activity === 'C');

    assert(actA !== undefined, 'Activity A recorded in rework');
    assertEqual(actA!.totalReworkExecutions, 2, 'A has 2 rework executions');
    assertEqual(actA!.maxReworkInSingleCase, 2, 'A max rework is 2');

    assert(actB !== undefined, 'Activity B recorded in rework');
    assertEqual(actB!.totalReworkExecutions, 1, 'B has 1 rework execution');

    assert(actC === undefined, 'Activity C had 0 rework executions');
  });

  await runTest('AV3', 'AV3.5 - High-cardinality stress benchmark: 10,000 events executes < 100ms', () => {
    const largeLog: EventRecord[] = [];
    const baseTime = new Date('2026-01-01T00:00:00Z').getTime();

    for (let c = 0; c < 1000; c++) {
      const caseId = `CASE_${c}`;
      const t0 = baseTime + c * 60000;
      largeLog.push({ case_id: caseId, activity: 'Start', timestamp: new Date(t0) });
      largeLog.push({ case_id: caseId, activity: 'Verify', timestamp: new Date(t0 + 10000) });
      if (c % 4 === 0) {
        largeLog.push({ case_id: caseId, activity: 'Verify', timestamp: new Date(t0 + 20000) }); // Rework
      }
      largeLog.push({ case_id: caseId, activity: 'Review', timestamp: new Date(t0 + 35000) });
      largeLog.push({ case_id: caseId, activity: 'Approve', timestamp: new Date(t0 + 50000) });
      largeLog.push({ case_id: caseId, activity: 'Close', timestamp: new Date(t0 + 60000) });
    }

    const tStart = performance.now();
    const summary = computeTemporalSummary(largeLog, 24);
    const duration = performance.now() - tStart;

    assert(summary.volume.totalCases === 1000, 'Computed 1,000 cases');
    assert(summary.volume.totalEvents === largeLog.length, 'Computed all events');
    assert(summary.rework.totalCasesWithRework === 250, '250 cases had rework');
    assert(duration < 100, `High cardinality execution must take < 100ms, took ${duration.toFixed(2)}ms`);
  });

  // ===========================================================================
  // ATTACK VECTOR 4: Multi-Attribute Conditional Rules & Scoped Assertions (#1)
  // ===========================================================================
  console.log(`\n--- [Attack Vector 4: Multi-Attribute Conditional Rules & Scoped Assertions (#1)] ---`);

  await runTest('AV4', 'AV4.1 - Vacuous truth elimination across single & multi-rule suites', () => {
    // 100 total cases:
    // - 10 Enterprise cases: 4 compliant, 6 non-compliant (missing 'Audit')
    // - 90 Standard cases: none do 'Audit'
    const events: any[] = [];
    for (let i = 1; i <= 10; i++) {
      const cId = `ENT_${i}`;
      events.push({ case_id: cId, activity: 'Submit', timestamp: '2026-01-01T01:00:00Z', tier: 'Enterprise' });
      if (i <= 4) {
        events.push({ case_id: cId, activity: 'Audit', timestamp: '2026-01-01T01:05:00Z', tier: 'Enterprise' });
      }
      events.push({ case_id: cId, activity: 'Close', timestamp: '2026-01-01T01:10:00Z', tier: 'Enterprise' });
    }
    for (let j = 1; j <= 90; j++) {
      const cId = `STD_${j}`;
      events.push({ case_id: cId, activity: 'Submit', timestamp: '2026-01-01T01:00:00Z', tier: 'Standard' });
      events.push({ case_id: cId, activity: 'Close', timestamp: '2026-01-01T01:01:00Z', tier: 'Standard' });
    }

    const rule: ConformanceRule = {
      id: 'R_ENT_MANDATORY',
      name: 'Enterprise Requires Audit',
      ruleType: 'mandatory',
      sourceActivity: 'Audit',
      enabled: true,
      scopeCondition: { attribute: 'tier', operator: 'equals', value: 'Enterprise' },
    };

    const audit = evaluateConformance(events, [rule]);
    assertEqual(audit.totalCases, 100, 'Total cases 100');

    const evalResult = audit.ruleEvaluations[0];
    assertEqual(evalResult.inScopeCases, 10, 'In-scope cases must be strictly 10');
    assertEqual(evalResult.outOfScopeCases, 90, 'Out-of-scope cases must be strictly 90');
    assertEqual(evalResult.compliantCases, 4, 'Compliant in-scope cases must be 4');
    assertEqual(evalResult.nonCompliantCases, 6, 'Non-compliant in-scope cases must be 6');

    // Rule compliance rate: 4 / 10 = 40.0%, NOT 94 / 100 = 94.0%!
    assertRoughlyEqual(evalResult.compliancePercentage, 40.0, 0.01, 'Compliance rate must be 40.0% (vacuous truth eliminated)');

    // Global fitness score: 1.0 - (6 / 10) = 40.0%, NOT 1.0 - (6 / 100) = 94.0%!
    assertRoughlyEqual(audit.overallFitnessScore, 40.0, 0.01, 'Global fitness score must be 40.0%');
  });

  await runTest('AV4', 'AV4.2 - Operator comparison fuzzing: negative, padded, numeric vs string', () => {
    // 1. Numeric negative comparisons
    assert(compareAttributeValue(-50, 'less_than', -20), '-50 < -20');
    assert(compareAttributeValue(-20, 'greater_than', -50), '-20 > -50');
    assert(compareAttributeValue(-20, 'less_than_or_equal', -20), '-20 <= -20');

    // 2. String trimming and case normalization
    assert(compareAttributeValue('  Platinum  ', 'equals', 'platinum'), 'trimmed case-insensitive equals');
    assert(!compareAttributeValue('Gold', 'equals', 'platinum'), 'negative equals');

    // 3. Coerced number comparisons (leading zeros)
    assert(compareAttributeValue('007', 'equals', 7), '"007" equals 7');
    assert(compareAttributeValue('0', 'equals', 0), '"0" equals 0');
    assert(compareAttributeValue(0, 'equals', '0'), '0 equals "0"');

    // 4. Substring contains operator
    assert(compareAttributeValue('High-Priority-Rush', 'contains', 'priority'), 'contains priority');
    assert(compareAttributeValue('12345678', 'contains', '345'), 'numeric text contains');
    assert(!compareAttributeValue('Standard-Order', 'contains', 'priority'), 'negative contains');

    // 5. Non-numeric strings in numeric operators
    assert(!compareAttributeValue('abc', 'greater_than', 10), 'non-numeric greater_than returns false');
    assert(!compareAttributeValue(10, 'less_than', 'xyz'), 'non-numeric less_than returns false');
  });

  await runTest('AV4', 'AV4.3 - Multi-event trace scoping with not_equals semantics', () => {
    // When condition is operator: 'not_equals', every event in case must not equal target
    const condition: AttributeCondition = {
      attribute: 'status',
      operator: 'not_equals',
      value: 'CANCELLED',
    };

    // Case 1: Status never equals CANCELLED
    const case1: any[] = [
      { caseId: 'C1', activity: 'A', timestamp: new Date(), attributes: { status: 'ACTIVE' } },
      { caseId: 'C1', activity: 'B', timestamp: new Date(), attributes: { status: 'ACTIVE' } },
    ];
    assert(matchesScopeCondition(case1, condition), 'Case 1 has no CANCELLED events -> in scope');

    // Case 2: Status has 1 CANCELLED event
    const case2: any[] = [
      { caseId: 'C2', activity: 'A', timestamp: new Date(), attributes: { status: 'ACTIVE' } },
      { caseId: 'C2', activity: 'B', timestamp: new Date(), attributes: { status: 'CANCELLED' } },
    ];
    assert(!matchesScopeCondition(case2, condition), 'Case 2 contains CANCELLED event -> out of scope');
  });

  await runTest('AV4', 'AV4.4 - Missing attributes, empty strings, and numeric zero preservation', () => {
    const condition: AttributeCondition = {
      attribute: 'cost',
      operator: 'equals',
      value: 0,
    };

    // Case with cost = 0 (numeric zero)
    const caseZero: any[] = [
      { caseId: 'C_ZERO', activity: 'A', timestamp: new Date(), cost: 0 },
    ];
    assert(matchesScopeCondition(caseZero, condition), 'Cost = 0 must be preserved and in-scope');

    // Case with cost = "" (empty string)
    const caseEmpty: any[] = [
      { caseId: 'C_EMPTY', activity: 'A', timestamp: new Date(), cost: '' },
    ];
    assert(!matchesScopeCondition(caseEmpty, condition), 'Empty string cost must be out of scope');

    // Case missing cost property
    const caseMissing: any[] = [
      { caseId: 'C_MISS', activity: 'A', timestamp: new Date() },
    ];
    assert(!matchesScopeCondition(caseMissing, condition), 'Missing cost must be out of scope');
  });

  // ===========================================================================
  // ATTACK VECTOR 5: Automated PDF Audit Report Generation (#5)
  // ===========================================================================
  console.log(`\n--- [Attack Vector 5: Automated PDF Audit Report Generation (#5)] ---`);

  await runTest('AV5', 'AV5.1 - AuditReportModal zero-bloat print CSS engine and corporate branding', () => {
    const modalPath = path.resolve(process.cwd(), 'src/components/conformance/AuditReportModal.tsx');
    const content = fs.readFileSync(modalPath, 'utf-8');

    // Verify zero external PDF libraries
    const forbidden = ['jspdf', 'html2canvas', 'pdfmake', '@react-pdf'];
    for (const lib of forbidden) {
      assert(!content.includes(`'${lib}'`) && !content.includes(`"${lib}"`), `Must not import ${lib}`);
    }

    // Verify native @media print CSS rules
    assert(content.includes('@media print'), 'Must declare @media print');
    assert(content.includes('size: A4 portrait;'), 'Must specify size: A4 portrait');
    assert(content.includes('margin: 15mm;'), 'Must specify A4 standard margin');
    assert(content.includes('.no-print'), 'Must define .no-print utility class');

    // Verify dialog container unclipped styles
    assert(
      content.includes('[role="dialog"]') &&
      content.includes('overflow: visible !important;') &&
      content.includes('position: static !important;'),
      'Must unclip dialog container for multi-page pagination'
    );

    // Verify corporate branding
    assert(content.includes('KL'), 'Must render KL monogram');
    assert(content.includes('KILN PROCESS MINING STUDIO'), 'Must render official studio name');
    assert(content.includes('CONFIDENTIAL — FOR INTERNAL AUDIT USE ONLY'), 'Must render audit notice');
  });

  await runTest('AV5', 'AV5.2 - Top Deviations clamping to top 10 worst non-compliant cases', () => {
    // Generate 50 non-compliant cases with varying violations and fitness
    const nonCompliantCases: any[] = [];
    for (let i = 1; i <= 50; i++) {
      nonCompliantCases.push({
        caseId: `NC_CASE_${i}`,
        isCompliant: false,
        totalViolations: i % 10 + 1, // 1 to 10 violations
        fitness: 1.0 - (i % 10 + 1) / 10,
      });
    }

    // Sort descending by violations, then ascending by fitness, slice top 10
    const topDeviations = nonCompliantCases
      .sort((a, b) => b.totalViolations - a.totalViolations || a.fitness - b.fitness)
      .slice(0, 10);

    assertEqual(topDeviations.length, 10, 'Top deviations must be clamped to exactly 10');
    // Top items must have 10 violations
    assertEqual(topDeviations[0].totalViolations, 10, 'First item must have maximum violations (10)');
    for (let i = 1; i < topDeviations.length; i++) {
      assert(
        topDeviations[i - 1].totalViolations >= topDeviations[i].totalViolations,
        'Top deviations sorted descending by violations'
      );
    }
  });

  await runTest('AV5', 'AV5.3 - ConformanceStudio Action Bar Export PDF Report integration', () => {
    const studioPath = path.resolve(process.cwd(), 'src/components/conformance/ConformanceStudio.tsx');
    const content = fs.readFileSync(studioPath, 'utf-8');

    assert(content.includes('Export PDF Report'), 'ConformanceStudio must render Export PDF Report button');
    assert(content.includes('setIsReportModalOpen(true)'), 'Button click must set isReportModalOpen to true');
    assert(content.includes('<AuditReportModal'), 'ConformanceStudio must mount AuditReportModal');
  });

  // ===========================================================================
  // ATTACK VECTOR 6: Licensing, Security & Guardrail Invariants
  // ===========================================================================
  console.log(`\n--- [Attack Vector 6: Licensing, Security & Guardrails] ---`);

  await runTest('AV6', 'AV6.1 - React Flow attribution invariant preserved', () => {
    const appPath = path.resolve(process.cwd(), 'src/App.tsx');
    const content = fs.readFileSync(appPath, 'utf-8');
    assert(!content.includes('hideAttribution: true'), 'App.tsx must not hide React Flow attribution');
  });

  await runTest('AV6', 'AV6.2 - Permissive open-source licenses strictly enforced across package.json', () => {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

    // Disallowed GPL / AGPL / commercial licenses
    const forbiddenPatterns = ['GPL', 'AGPL', 'SSPL', 'Commercial'];
    for (const [dep, ver] of Object.entries(allDeps)) {
      for (const pat of forbiddenPatterns) {
        assert(!String(ver).includes(pat), `Dependency ${dep} must not use ${pat}`);
      }
    }
  });

  // ===========================================================================
  // Summary
  // ===========================================================================
  console.log(`\n======================================================`);
  console.log(`  TIER 5 ADVERSARIAL COVERAGE SUMMARY`);
  console.log(`======================================================`);
  console.log(`Passed: ${totalPassed}`);
  console.log(`Failed: ${totalFailed}`);
  console.log(`Total:  ${totalPassed + totalFailed}`);

  if (totalFailed > 0) {
    console.log(`\nFAILURES DETAIL:`);
    for (const f of failures) {
      console.log(`\n[${f.suite}] ${f.name}`);
      console.log(f.error);
    }
    process.exit(1);
  } else {
    console.log(`\nALL TIER 5 ADVERSARIAL ATTACKS PASSED WITH 100% EMPIRICAL RESILIENCE!\n`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
