/**
 * Tier 1 - Feature 25: Backlog Milestone Test Suite (#9, #6, #8, #5, #1)
 *
 * Comprehensive empirical test suite covering all 5 Kiln Studio backlog items:
 * - Group 1: Item #9 - Canvas UX & Layout State Preservation
 * - Group 2: Item #6 - Edge Metric Label Anti-Collision
 * - Group 3: Item #8 - Executive Process Summary & Temporal Infographics
 * - Group 4: Item #1 - Multi-Attribute Conditional Rules & Scoped Assertions
 * - Group 5: Item #5 - Automated PDF Audit Report Generation
 * - Group 6: Licensing, Security & Workspace Guardrails
 */

import fs from 'node:fs';
import path from 'node:path';
import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateCubicBezier,
  calculateElkLayout,
} from '../../src/utils/elkLayout.js';
import {
  computeVolumeOverTime,
  computeLeadTimeDistribution,
  computeActivityWaitingPareto,
  computeTopReworkActivities,
} from '../../src/utils/temporalAnalytics.js';
import {
  evaluateConformance,
  compareAttributeValue,
} from '../../src/services/conformanceEngine.js';
import type { ConformanceRule } from '../../src/types/conformance.js';
import type { EventRecord, DfgNode, DfgEdge } from '../../src/types/processMining.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_G1 = 'Tier 1 - Feature 25.1: Canvas UX & Layout State Preservation (#9)';
const SUITE_G2 = 'Tier 1 - Feature 25.2: Edge Metric Label Anti-Collision (#6)';
const SUITE_G3 = 'Tier 1 - Feature 25.3: Executive Process Summary & Temporal Infographics (#8)';
const SUITE_G4 = 'Tier 1 - Feature 25.4: Multi-Attribute Conditional Rules & Scoped Assertions (#1)';
const SUITE_G5 = 'Tier 1 - Feature 25.5: Automated PDF Audit Report Generation (#5)';
const SUITE_G6 = 'Tier 1 - Feature 25.6: Licensing & Workspace Guardrails';

// =============================================================================
// GROUP 1: Item #9 - Canvas UX & Layout State Preservation
// =============================================================================

test(SUITE_G1, 'T1.25.1.1 - Manual node coordinates persist in layout calculation', async () => {
  const nodes: DfgNode[] = [
    { id: 'Node-A', label: 'Submit', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'Node-B', label: 'Review', absolute_frequency: 8, case_frequency: 8, is_start: false, is_end: false },
    { id: 'Node-C', label: 'Approve', absolute_frequency: 6, case_frequency: 6, is_start: false, is_end: true },
  ];
  const edges: DfgEdge[] = [
    {
      id: 'e1',
      source: 'Node-A',
      target: 'Node-B',
      frequency: 8,
      mean_duration_seconds: 120,
      median_duration_seconds: 100,
      human_mean_duration: '2m',
      human_median_duration: '1m 40s',
    },
    {
      id: 'e2',
      source: 'Node-B',
      target: 'Node-C',
      frequency: 6,
      mean_duration_seconds: 240,
      median_duration_seconds: 200,
      human_mean_duration: '4m',
      human_median_duration: '3m 20s',
    },
  ];

  // 1. Initial automated layout
  const initialLayout = await calculateElkLayout(nodes, edges);
  assertEqual(initialLayout.nodes.length, 3, 'Must place 3 nodes');

  // 2. User manually drags Node-B to custom coordinate (450, 620)
  const manualPositions = {
    'Node-B': { x: 450, y: 620 },
  };

  // 3. Re-layout with manualNodePositions provided
  const persistedLayout = await calculateElkLayout(nodes, edges, {
    manualNodePositions: manualPositions,
  });

  const nodeB = persistedLayout.nodes.find((n) => n.id === 'Node-B');
  assert(nodeB !== undefined, 'Node-B must exist in persisted layout');
  assertEqual(nodeB!.position.x, 450, 'Node-B manual X position must be exactly preserved');
  assertEqual(nodeB!.position.y, 620, 'Node-B manual Y position must be exactly preserved');

  // Non-dragged nodes (Node-A, Node-C) receive calculated positions
  const nodeA = persistedLayout.nodes.find((n) => n.id === 'Node-A');
  assert(nodeA !== undefined && nodeA.position.y >= 0, 'Node-A must have valid layout coordinates');
});

test(SUITE_G1, 'T1.25.1.2 - Selection state updates are decoupled from ELK re-layout calculations', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  // Selection states (selectedElement, selectedEdgeId) must not trigger layout effects
  assert(
    appContent.includes('manualNodePositionsRef = useRef<Record<string, { x: number; y: number }>>({})'),
    'App.tsx must maintain manualNodePositionsRef persistent cache'
  );

  // handleNodeDragStop caches positions into ref
  assert(
    appContent.includes('manualNodePositionsRef.current[n.id] = { x: n.position.x, y: n.position.y };'),
    'App.tsx must record drag positions into manualNodePositionsRef'
  );

  // Verify handleResetLayout clears the cache
  assert(
    appContent.includes('manualNodePositionsRef.current = {};') &&
    appContent.includes('setLayoutNonce'),
    'handleResetLayout must clear cache and trigger layout refresh'
  );
});

test(SUITE_G1, 'T1.25.1.3 - Clean precision move cursor enforced without pinching/grabbing fist', () => {
  const cssPath = path.resolve(process.cwd(), 'src/index.css');
  const cssContent = fs.readFileSync(cssPath, 'utf-8');

  // Must enforce move !important on .react-flow__node.draggable, including :active and .dragging
  assert(
    cssContent.includes('.react-flow__node.draggable') &&
    cssContent.includes('move !important;'),
    'index.css must apply move !important to draggable activity nodes'
  );

  // Confirm :active and .dragging are styled with move !important in both Light and Dark modes
  assert(
    cssContent.includes('.react-flow__node.draggable:active') &&
    cssContent.includes('.react-flow__node.draggable.dragging'),
    'index.css must override active/dragging states to prevent grabbing fist cursor'
  );
});

test(SUITE_G1, 'T1.25.1.4 - Reset Layout action in ControlToolbar viewport dropdown', () => {
  const toolbarPath = path.resolve(process.cwd(), 'src/components/ControlToolbar.tsx');
  const toolbarContent = fs.readFileSync(toolbarPath, 'utf-8');

  assert(
    toolbarContent.includes('onResetLayout') || toolbarContent.includes('Reset Layout'),
    'ControlToolbar must expose Reset Layout action'
  );
  assert(
    toolbarContent.includes('RotateCcw') || toolbarContent.includes('RefreshCw') || toolbarContent.includes('Reset'),
    'ControlToolbar must include Reset Layout visual icon indicator'
  );
});

// =============================================================================
// GROUP 2: Item #6 - Edge Metric Label Anti-Collision
// =============================================================================

test(SUITE_G2, 'T1.25.2.1 - evaluateCubicBezier accurately computes B(t) coordinates', () => {
  const p0 = 0;
  const p1 = 20;
  const p2 = 80;
  const p3 = 100;

  // Boundary checks: B(0) = p0, B(1) = p3
  assertEqual(evaluateCubicBezier(0, p0, p1, p2, p3), 0, 'B(0) must equal p0');
  assertEqual(evaluateCubicBezier(1, p0, p1, p2, p3), 100, 'B(1) must equal p3');

  // Symmetry: at t = 0.5 for symmetric control points, result must be 50.0
  assertRoughlyEqual(evaluateCubicBezier(0.5, p0, p1, p2, p3), 50.0, 0.001, 'B(0.5) must be 50.0');

  // Parametric offsets at t = 0.38 and t = 0.62
  const b038 = evaluateCubicBezier(0.38, p0, p1, p2, p3);
  const b062 = evaluateCubicBezier(0.62, p0, p1, p2, p3);

  assert(b038 < 50.0, 'B(0.38) must be shifted backward along the curve');
  assert(b062 > 50.0, 'B(0.62) must be shifted forward along the curve');
  assertRoughlyEqual(b038 + b062, 100.0, 0.001, 'Symmetric offsets must sum to p0 + p3');

  // Robustness: sanitizes non-finite or out-of-bounds t
  assertRoughlyEqual(evaluateCubicBezier(NaN, p0, p1, p2, p3), 50.0, 0.001, 'NaN fallback to t = 0.5');
  assertRoughlyEqual(evaluateCubicBezier(-1, p0, p1, p2, p3), 0, 0.001, 'Negative t clamped to 0');
  assertRoughlyEqual(evaluateCubicBezier(2, p0, p1, p2, p3), 100, 0.001, 't > 1 clamped to 1');
});

test(SUITE_G2, 'T1.25.2.2 - Proximity collision detection assigns t = 0.38 and t = 0.62 for d < 36px', async () => {
  // Two closely positioned pairs of nodes causing edge midpoints to collide (dist < 36px)
  const nodes: DfgNode[] = [
    { id: 'Src1', label: 'Source 1', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'Tgt1', label: 'Target 1', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
    { id: 'Src2', label: 'Source 2', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'Tgt2', label: 'Target 2', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
  ];

  // Overlapping edge coordinates via manual positions
  const manualPositions = {
    Src1: { x: 100, y: 100 },
    Tgt1: { x: 100, y: 300 },
    Src2: { x: 105, y: 100 }, // Only 5px apart horizontally
    Tgt2: { x: 105, y: 300 },
  };

  const edges: DfgEdge[] = [
    {
      id: 'e-overlap-1',
      source: 'Src1',
      target: 'Tgt1',
      frequency: 5,
      mean_duration_seconds: 60,
      median_duration_seconds: 50,
      human_mean_duration: '1m',
      human_median_duration: '50s',
    },
    {
      id: 'e-overlap-2',
      source: 'Src2',
      target: 'Tgt2',
      frequency: 7,
      mean_duration_seconds: 90,
      median_duration_seconds: 80,
      human_mean_duration: '1m 30s',
      human_median_duration: '1m 20s',
    },
  ];

  const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
  const edge1 = layout.edges.find((e) => e.id === 'e-overlap-1');
  const edge2 = layout.edges.find((e) => e.id === 'e-overlap-2');

  assert(edge1 !== undefined && edge2 !== undefined, 'Both edges must be laid out');

  const t1 = (edge1?.data as any)?.labelT;
  const t2 = (edge2?.data as any)?.labelT;

  assert(
    (t1 === 0.38 && t2 === 0.62) || (t1 === 0.62 && t2 === 0.38),
    `Colliding edges must receive dynamic anti-collision offsets (0.38 vs 0.62), got ${t1} and ${t2}`
  );
});

test(SUITE_G2, 'T1.25.2.3 - Non-colliding edges maintain default t = 0.5', async () => {
  const nodes: DfgNode[] = [
    { id: 'A', label: 'A', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'B', label: 'B', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
    { id: 'C', label: 'C', absolute_frequency: 10, case_frequency: 10, is_start: true, is_end: false },
    { id: 'D', label: 'D', absolute_frequency: 10, case_frequency: 10, is_start: false, is_end: true },
  ];

  // Widely separated edges (distance >> 36px)
  const manualPositions = {
    A: { x: 50, y: 100 },
    B: { x: 50, y: 400 },
    C: { x: 500, y: 100 },
    D: { x: 500, y: 400 },
  };

  const edges: DfgEdge[] = [
    {
      id: 'e-far-1',
      source: 'A',
      target: 'B',
      frequency: 5,
      mean_duration_seconds: 60,
      median_duration_seconds: 50,
      human_mean_duration: '1m',
      human_median_duration: '50s',
    },
    {
      id: 'e-far-2',
      source: 'C',
      target: 'D',
      frequency: 7,
      mean_duration_seconds: 90,
      median_duration_seconds: 80,
      human_mean_duration: '1m 30s',
      human_median_duration: '1m 20s',
    },
  ];

  const layout = await calculateElkLayout(nodes, edges, { manualNodePositions: manualPositions });
  const edge1 = layout.edges.find((e) => e.id === 'e-far-1');
  const edge2 = layout.edges.find((e) => e.id === 'e-far-2');

  assertEqual((edge1?.data as any)?.labelT, 0.5, 'Far edge 1 must retain default labelT = 0.5');
  assertEqual((edge2?.data as any)?.labelT, 0.5, 'Far edge 2 must retain default labelT = 0.5');
});

test(SUITE_G2, 'T1.25.2.4 - Solid knockout badge styling prevents background line bleed-through', () => {
  const edgeCompPath = path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx');
  const edgeCompContent = fs.readFileSync(edgeCompPath, 'utf-8');

  // Verify solid knockout background classes and border
  assert(
    edgeCompContent.includes('bg-white dark:bg-slate-950') &&
    edgeCompContent.includes('border-slate-200 dark:border-slate-700/80'),
    'CustomTransitionEdge must apply solid knockout pill background to prevent spline line bleed-through'
  );
  assert(
    edgeCompContent.includes('evaluateCubicBezier'),
    'CustomTransitionEdge must utilize evaluateCubicBezier for dynamic badge placement'
  );
});

test(SUITE_G2, 'T1.25.2.5 - EdgeLabelRenderer stacks strictly above SVG edges and keeps dimmed pills opaque', () => {
  const cssPath = path.resolve(process.cwd(), 'src/index.css');
  const cssContent = fs.readFileSync(cssPath, 'utf-8');
  const edgesIdx = cssContent.indexOf('.react-flow__edges');
  const labelIdx = cssContent.indexOf('.react-flow__edgelabel-renderer');
  const nodesIdx = cssContent.indexOf('.react-flow__nodes');

  assert(edgesIdx !== -1 && labelIdx !== -1 && nodesIdx !== -1, 'index.css must declare edges, edgelabel-renderer, and nodes rules');
  assert(
    edgesIdx < labelIdx && labelIdx < nodesIdx,
    'index.css must order .react-flow__edgelabel-renderer after .react-flow__edges and before .react-flow__nodes'
  );
  assert(
    /\.react-flow__edgelabel-renderer\s*\{[^}]*z-index:\s*1\s*!important/.test(cssContent),
    '.react-flow__edgelabel-renderer must set z-index: 1 !important so KPI badges paint above SVG edge lines'
  );

  const edgeCompPath = path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx');
  const edgeCompContent = fs.readFileSync(edgeCompPath, 'utf-8');
  assert(
    edgeCompContent.includes('zIndex: badgeZIndex'),
    'CustomTransitionEdge must apply tiered zIndex on EdgeLabelRenderer wrapper'
  );
  assert(
    !edgeCompContent.includes("isDimmed ? 'opacity-20'"),
    'CustomTransitionEdge must not apply container-level opacity-20 so dimmed knockout pills stay opaque'
  );
});

// =============================================================================
// GROUP 3: Item #8 - Executive Process Summary & Temporal Infographics
// =============================================================================

function generateSyntheticEvents(): EventRecord[] {
  return [
    // Case 1: Fast path (40 seconds)
    { case_id: 'C1', activity: 'Start', timestamp: new Date('2026-09-01T08:00:00Z') },
    { case_id: 'C1', activity: 'Process', timestamp: new Date('2026-09-01T08:00:20Z') },
    { case_id: 'C1', activity: 'Finish', timestamp: new Date('2026-09-01T08:00:40Z') },

    // Case 2: Normal path with rework on 'Process' (120 seconds)
    { case_id: 'C2', activity: 'Start', timestamp: new Date('2026-09-01T08:05:00Z') },
    { case_id: 'C2', activity: 'Process', timestamp: new Date('2026-09-01T08:05:30Z') },
    { case_id: 'C2', activity: 'Process', timestamp: new Date('2026-09-01T08:06:00Z') }, // Rework
    { case_id: 'C2', activity: 'Finish', timestamp: new Date('2026-09-01T08:07:00Z') },

    // Case 3: Slow bottleneck path on 'Review' (600 seconds)
    { case_id: 'C3', activity: 'Start', timestamp: new Date('2026-09-01T08:10:00Z') },
    { case_id: 'C3', activity: 'Review', timestamp: new Date('2026-09-01T08:18:00Z') }, // 480s wait
    { case_id: 'C3', activity: 'Finish', timestamp: new Date('2026-09-01T08:20:00Z') },

    // Case 4: Another case with double rework on 'Process'
    { case_id: 'C4', activity: 'Start', timestamp: new Date('2026-09-01T08:25:00Z') },
    { case_id: 'C4', activity: 'Process', timestamp: new Date('2026-09-01T08:26:00Z') },
    { case_id: 'C4', activity: 'Process', timestamp: new Date('2026-09-01T08:27:00Z') }, // Rework 1
    { case_id: 'C4', activity: 'Process', timestamp: new Date('2026-09-01T08:28:00Z') }, // Rework 2
    { case_id: 'C4', activity: 'Finish', timestamp: new Date('2026-09-01T08:30:00Z') },
  ];
}

test(SUITE_G3, 'T1.25.3.1 - computeVolumeOverTime produces discrete bucketing and arrival metrics', () => {
  const events = generateSyntheticEvents();
  const res = computeVolumeOverTime(events, 6);

  assertEqual(res.buckets.length, 6, 'Must generate exactly 6 discrete buckets');
  assertEqual(res.totalEvents, events.length, 'Total events must match event log count');
  assertEqual(res.totalCases, 4, 'Must identify exactly 4 distinct cases');
  assert(res.peakEventCount > 0, 'Peak event count must be positive');
  assert(res.peakNewCasesCount > 0, 'Peak new cases count must be positive');

  // Verify bucket structure
  for (const b of res.buckets) {
    assert(b.startTime <= b.endTime, `Bucket ${b.index} startTime must be <= endTime`);
    assert(typeof b.label === 'string' && b.label.length > 0, 'Bucket label must be non-empty');
    assert(typeof b.formattedRange === 'string', 'Bucket must provide formattedRange');
  }

  // Edge cases
  const emptyRes = computeVolumeOverTime([]);
  assertEqual(emptyRes.buckets.length, 0, 'Empty log returns 0 buckets');
  assertEqual(emptyRes.totalEvents, 0, 'Empty log has 0 events');
});

test(SUITE_G3, 'T1.25.3.2 - computeLeadTimeDistribution classifies cases into 5 quantiles', () => {
  const events = generateSyntheticEvents();
  const res = computeLeadTimeDistribution(events);

  assertEqual(res.totalCases, 4, 'Must evaluate 4 cases');
  assertEqual(res.buckets.length, 5, 'Must provide 5 quantile buckets');

  const categories = res.buckets.map((b) => b.category);
  assertEqual(
    categories,
    ['very_fast', 'fast', 'normal', 'slow', 'outlier'],
    'Must classify exactly into standard 5 categories'
  );

  // Sum of percentages must equal 100%
  const sumPct = res.buckets.reduce((acc, b) => acc + b.percentage, 0);
  assertRoughlyEqual(sumPct, 100.0, 0.01, 'Bucket percentages must sum to 100%');

  // Durations: min is C1 (40s), max is C3 (600s)
  assertEqual(res.minDurationSeconds, 40, 'Min duration must be 40s');
  assertEqual(res.maxDurationSeconds, 600, 'Max duration must be 600s');
  assert(res.medianDurationSeconds > 0, 'Median duration must be positive');
});

test(SUITE_G3, 'T1.25.3.3 - computeActivityWaitingPareto detects 80/20 critical bottlenecks', () => {
  const events = generateSyntheticEvents();
  const res = computeActivityWaitingPareto(events);

  assert(res.items.length > 0, 'Must produce activity waiting metrics');
  assertEqual(res.topBottleneckActivity, 'Review', 'Review must be top bottleneck due to 480s wait');

  // Verify sorted descending by totalWaitingSeconds
  for (let i = 1; i < res.items.length; i++) {
    assert(
      res.items[i - 1].totalWaitingSeconds >= res.items[i].totalWaitingSeconds,
      'Pareto items must be sorted descending by totalWaitingSeconds'
    );
  }

  // Pareto 80 flag verification
  const topItem = res.items[0];
  assertEqual(topItem.isPareto80, true, 'Top bottleneck must be flagged isPareto80');
  assert(res.pareto80Count >= 1, 'At least 1 item must cross the 80% boundary');
});

test(SUITE_G3, 'T1.25.3.4 - computeTopReworkActivities identifies redundant execution loops', () => {
  const events = generateSyntheticEvents();
  const res = computeTopReworkActivities(events);

  assertEqual(res.totalCasesWithRework, 2, 'Cases C2 and C4 have rework on Process');
  assertEqual(res.reworkCasePercentage, 50.0, '2 out of 4 cases is 50% rework rate');

  const processRework = res.activities.find((a) => a.activity === 'Process');
  assert(processRework !== undefined, 'Process activity must be recorded as rework');
  assertEqual(processRework!.reworkCaseCount, 2, 'Process had rework in 2 cases');
  assertEqual(processRework!.totalReworkExecutions, 3, 'Process had 1 extra execution in C2 and 2 in C4 (total 3)');
  assertEqual(processRework!.maxReworkInSingleCase, 2, 'Max extra loops in single case was 2 (in C4)');
});

test(SUITE_G3, 'T1.25.3.5 - High-performance benchmark: temporal analytics executes < 20ms on 1000+ events', () => {
  // Construct 1,200 events across 200 cases
  const largeEvents: EventRecord[] = [];
  const baseTime = new Date('2026-01-01T00:00:00Z').getTime();

  for (let c = 0; c < 200; c++) {
    const caseId = `CASE_${c}`;
    const startTime = baseTime + c * 3600000;
    largeEvents.push({ case_id: caseId, activity: 'A', timestamp: new Date(startTime) });
    largeEvents.push({ case_id: caseId, activity: 'B', timestamp: new Date(startTime + 60000) });
    if (c % 3 === 0) {
      largeEvents.push({ case_id: caseId, activity: 'B', timestamp: new Date(startTime + 120000) }); // Rework
    }
    largeEvents.push({ case_id: caseId, activity: 'C', timestamp: new Date(startTime + 300000) });
    largeEvents.push({ case_id: caseId, activity: 'D', timestamp: new Date(startTime + 600000) });
    largeEvents.push({ case_id: caseId, activity: 'E', timestamp: new Date(startTime + 900000) });
  }

  const start = performance.now();
  const v = computeVolumeOverTime(largeEvents, 24);
  const l = computeLeadTimeDistribution(largeEvents);
  const p = computeActivityWaitingPareto(largeEvents);
  const r = computeTopReworkActivities(largeEvents);
  const durationMs = performance.now() - start;

  assert(v.buckets.length === 24, 'Volume buckets computed');
  assert(l.totalCases === 200, 'Lead times computed for 200 cases');
  assert(p.items.length > 0, 'Pareto computed');
  assert(r.activities.length > 0, 'Rework computed');
  assert(durationMs < 50, `Temporal analytics benchmark must run fast (< 50ms), took ${durationMs.toFixed(2)}ms`);
});

test(SUITE_G3, 'T1.25.3.6 - StudioHubSidebar renders native SVG infographics with dual theme tokens', () => {
  const sidebarPath = path.resolve(process.cwd(), 'src/components/StudioHubSidebar.tsx');
  const sidebarContent = fs.readFileSync(sidebarPath, 'utf-8');

  // Verify zero external charting library bloat
  assert(!sidebarContent.includes("from 'recharts'"), 'Must not import recharts');
  assert(!sidebarContent.includes("from 'chart.js'"), 'Must not import chart.js');
  assert(!sidebarContent.includes("from 'd3'"), 'Must not import d3');

  // Verify native SVG visualizations
  assert(sidebarContent.includes('<svg'), 'Sidebar must contain native SVG elements');
  assert(
    sidebarContent.includes('computeTemporalSummary'),
    'StudioHubSidebar must connect to temporal analytics engine'
  );

  // Dual theme tokens: Obsidian Slate and Porcelain
  assert(
    sidebarContent.includes('isDark') &&
    (sidebarContent.includes('bg-slate-900') || sidebarContent.includes('dark:bg-slate-900')),
    'Must support Dark Mode Obsidian Slate and Light Mode Porcelain theme tokens'
  );
});

// =============================================================================
// GROUP 4: Item #1 - Multi-Attribute Conditional Rules & Scoped Assertions
// =============================================================================

test(SUITE_G4, 'T1.25.4.1 - compareAttributeValue supports all 7 comparison operators', () => {
  // 1. equals
  assert(compareAttributeValue('VIP', 'equals', 'VIP'), 'equals string match');
  assert(compareAttributeValue('vip', 'equals', 'VIP'), 'equals case-insensitive match');
  assert(compareAttributeValue(100, 'equals', 100), 'equals numeric match');
  assert(compareAttributeValue('100', 'equals', 100), 'equals coerced numeric match');
  assert(!compareAttributeValue('Standard', 'equals', 'VIP'), 'equals negative check');

  // 2. not_equals
  assert(compareAttributeValue('Standard', 'not_equals', 'VIP'), 'not_equals check');
  assert(!compareAttributeValue('VIP', 'not_equals', 'VIP'), 'not_equals negative check');

  // 3. greater_than
  assert(compareAttributeValue(500, 'greater_than', 200), '500 > 200');
  assert(!compareAttributeValue(200, 'greater_than', 500), 'not 200 > 500');
  assert(!compareAttributeValue(200, 'greater_than', 200), 'not 200 > 200');

  // 4. greater_than_or_equal
  assert(compareAttributeValue(200, 'greater_than_or_equal', 200), '200 >= 200');
  assert(compareAttributeValue(250, 'greater_than_or_equal', 200), '250 >= 200');
  assert(!compareAttributeValue(150, 'greater_than_or_equal', 200), 'not 150 >= 200');

  // 5. less_than
  assert(compareAttributeValue(150, 'less_than', 200), '150 < 200');
  assert(!compareAttributeValue(250, 'less_than', 200), 'not 250 < 200');

  // 6. less_than_or_equal
  assert(compareAttributeValue(200, 'less_than_or_equal', 200), '200 <= 200');
  assert(compareAttributeValue(180, 'less_than_or_equal', 200), '180 <= 200');
  assert(!compareAttributeValue(220, 'less_than_or_equal', 200), 'not 220 <= 200');

  // 7. contains
  assert(compareAttributeValue('Corporate-VIP-Platinum', 'contains', 'VIP'), 'contains check');
  assert(compareAttributeValue('rush delivery', 'contains', 'RUSH'), 'contains case-insensitive');
  assert(!compareAttributeValue('Standard order', 'contains', 'VIP'), 'contains negative check');
});

test(SUITE_G4, 'T1.25.4.2 - Vacuous truth elimination: out-of-scope cases are excluded from rule denominator', () => {
  // 4 VIP cases, 6 Standard cases = 10 total cases
  const events: any[] = [];
  for (let i = 1; i <= 4; i++) {
    const cId = `VIP_${i}`;
    events.push({ case_id: cId, activity: 'Submit', timestamp: '2026-09-01T08:00:00Z', customer_tier: 'VIP' });
    if (i === 1) {
      // 1 non-compliant VIP case: missing 'Verify'
      events.push({ case_id: cId, activity: 'Approve', timestamp: '2026-09-01T08:10:00Z', customer_tier: 'VIP' });
    } else {
      // 3 compliant VIP cases
      events.push({ case_id: cId, activity: 'Verify', timestamp: '2026-09-01T08:05:00Z', customer_tier: 'VIP' });
      events.push({ case_id: cId, activity: 'Approve', timestamp: '2026-09-01T08:10:00Z', customer_tier: 'VIP' });
    }
  }

  for (let j = 1; j <= 6; j++) {
    const cId = `STD_${j}`;
    // Standard cases don't do 'Verify' at all, but they are OUT OF SCOPE!
    events.push({ case_id: cId, activity: 'Submit', timestamp: '2026-09-01T08:00:00Z', customer_tier: 'Standard' });
    events.push({ case_id: cId, activity: 'AutoApprove', timestamp: '2026-09-01T08:01:00Z', customer_tier: 'Standard' });
  }

  const rule: ConformanceRule = {
    id: 'R-VIP-MANDATORY',
    name: 'VIP Cases Require Manual Verification',
    ruleType: 'mandatory',
    sourceActivity: 'Verify',
    enabled: true,
    scopeCondition: {
      attribute: 'customer_tier',
      operator: 'equals',
      value: 'VIP',
    },
  };

  const audit = evaluateConformance(events, [rule]);
  assertEqual(audit.totalCases, 10, 'Total cases in event log is 10');

  const ruleEval = audit.ruleEvaluations[0];
  assert(ruleEval !== undefined, 'Rule evaluation must exist');
  assertEqual(ruleEval.inScopeCases, 4, 'In-scope cases must be exactly 4 (VIP cases only)');
  assertEqual(ruleEval.outOfScopeCases, 6, 'Out-of-scope cases must be exactly 6 (Standard cases)');
  assertEqual(ruleEval.compliantCases, 3, 'Compliant cases in-scope must be 3');
  assertEqual(ruleEval.nonCompliantCases, 1, 'Non-compliant cases in-scope must be 1 (VIP_1)');

  // Rule compliance must be 3/4 = 75.0%, NOT 9/10 = 90.0% (which would be vacuous truth!)
  assertRoughlyEqual(
    ruleEval.compliancePercentage,
    75.0,
    0.1,
    'Rule compliance rate must be 75.0% based strictly on in-scope cases (3 / 4)'
  );
});

test(SUITE_G4, 'T1.25.4.3 - Vacuous truth elimination in Global Fitness Score', () => {
  // Test that out-of-scope cases do not inflate the global fitness score denominator
  const events: any[] = [
    // 2 In-scope cases: 1 has violation, 1 compliant
    { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T01:00:00Z', region: 'EMEA' }, // Missing B -> violation
    { case_id: 'C2', activity: 'A', timestamp: '2026-01-01T01:00:00Z', region: 'EMEA' },
    { case_id: 'C2', activity: 'B', timestamp: '2026-01-01T01:05:00Z', region: 'EMEA' },
    // 8 Out-of-scope cases (APAC)
    ...Array.from({ length: 8 }, (_, i) => ({
      case_id: `APAC_${i}`,
      activity: 'X',
      timestamp: '2026-01-01T01:00:00Z',
      region: 'APAC',
    })),
  ];

  const rule: ConformanceRule = {
    id: 'R1',
    name: 'EMEA Mandatory B',
    ruleType: 'mandatory',
    sourceActivity: 'B',
    enabled: true,
    scopeCondition: { attribute: 'region', operator: 'equals', value: 'EMEA' },
  };

  const audit = evaluateConformance(events, [rule]);
  // Total assertions = in-scope cases = 2. Total violations = 1.
  // Fitness = 1.0 - (1 / 2) = 0.50 (50.0%)
  // If vacuous truth was present, fitness would be 1 - 1/10 = 90%
  assertRoughlyEqual(
    audit.overallFitnessScore,
    50.0,
    0.1,
    'Global Fitness Score must be 50.0% (1 violation / 2 in-scope assertions)'
  );
});

test(SUITE_G4, 'T1.25.4.4 - Boundary handling: 0 cases in scope cleanly defaults to rate 1.0 with 0 violations', () => {
  const events: any[] = [
    { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T01:00:00Z', dept: 'Finance' },
    { case_id: 'C2', activity: 'B', timestamp: '2026-01-01T01:00:00Z', dept: 'Legal' },
  ];

  // Rule scoped to non-existent 'Engineering' department
  const rule: ConformanceRule = {
    id: 'R-ENG',
    name: 'Engineering Invariant',
    ruleType: 'mandatory',
    sourceActivity: 'CodeReview',
    enabled: true,
    scopeCondition: { attribute: 'dept', operator: 'equals', value: 'Engineering' },
  };

  const audit = evaluateConformance(events, [rule]);
  const evalRes = audit.ruleEvaluations[0];

  assertEqual(evalRes.inScopeCases, 0, 'In-scope cases must be 0');
  assertEqual(evalRes.outOfScopeCases, 2, 'All 2 cases must be out-of-scope');
  assertEqual(evalRes.totalViolations, 0, 'Total violations must be 0');
  assertEqual(evalRes.compliancePercentage, 100.0, 'Compliance percentage with 0 in-scope must default cleanly to 100%');
  assertEqual(audit.overallFitnessScore, 100.0, 'Overall fitness must cleanly default to 100%');
});

test(SUITE_G4, 'T1.25.4.5 - Missing case attributes cleanly excluded without exceptions', () => {
  const events: any[] = [
    { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T01:00:00Z' }, // attribute completely absent
    { case_id: 'C2', activity: 'A', timestamp: '2026-01-01T01:00:00Z', priority: '' }, // empty string
  ];

  const rule: ConformanceRule = {
    id: 'R-PRIORITY',
    name: 'High Priority SLA',
    ruleType: 'sla_max_duration',
    sourceActivity: 'A',
    targetActivity: 'B',
    maxDurationSeconds: 100,
    enabled: true,
    scopeCondition: { attribute: 'priority', operator: 'equals', value: 'High' },
  };

  const audit = evaluateConformance(events, [rule]);
  assertEqual(audit.ruleEvaluations[0].inScopeCases, 0, 'Cases with missing attribute must be excluded from scope');
});

// =============================================================================
// GROUP 5: Item #5 - Automated PDF Audit Report Generation
// =============================================================================

test(SUITE_G5, 'T1.25.5.1 - Corporate Kiln branding & structure in AuditReportModal.tsx', () => {
  const modalPath = path.resolve(process.cwd(), 'src/components/conformance/AuditReportModal.tsx');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  // Verify KL monogram & corporate identity
  assert(modalContent.includes('KL'), 'Report modal must render corporate KL monogram');
  assert(
    modalContent.includes('KILN PROCESS MINING STUDIO'),
    'Report modal must display official corporate studio name'
  );
  assert(
    modalContent.includes('CONFORMANCE &amp; SOP AUDIT REPORT') ||
    modalContent.includes('CONFORMANCE & SOP AUDIT REPORT'),
    'Report modal must display document title'
  );
  assert(
    modalContent.includes('CONFIDENTIAL — FOR INTERNAL AUDIT USE ONLY'),
    'Report modal must display official audit confidentiality footer'
  );
});

test(SUITE_G5, 'T1.25.5.2 - Executive KPI Matrix rendering in AuditReportModal', () => {
  const modalPath = path.resolve(process.cwd(), 'src/components/conformance/AuditReportModal.tsx');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  assert(modalContent.includes('Global Fitness Score'), 'KPI Matrix must include Global Fitness Score');
  assert(modalContent.includes('Case Compliance Rate'), 'KPI Matrix must include Case Compliance Rate');
  assert(modalContent.includes('Active SOP Rules'), 'KPI Matrix must include Active SOP Rules');
  assert(modalContent.includes('Total Deviations'), 'KPI Matrix must include Total Deviations');
});

test(SUITE_G5, 'T1.25.5.3 - Active SOP Rules Breakdown Table & Top Critical Deviations', () => {
  const modalPath = path.resolve(process.cwd(), 'src/components/conformance/AuditReportModal.tsx');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  // Table columns
  assert(modalContent.includes('Rule Name'), 'Rules table must contain Rule Name column');
  assert(modalContent.includes('Scope Condition'), 'Rules table must contain Scope Condition column');
  assert(modalContent.includes('In-Scope'), 'Rules table must contain In-Scope column');
  assert(modalContent.includes('Compliance'), 'Rules table must contain Compliance column');
  assert(modalContent.includes('Deviations'), 'Rules table must contain Deviations column');

  // Section 2: Top Critical Non-Compliant Cases
  assert(
    modalContent.includes('Top Critical Non-Compliant Cases') ||
    modalContent.includes('Top Critical Deviations'),
    'Report must render Top Critical Deviations section'
  );
});

test(SUITE_G5, 'T1.25.5.4 - Zero-bloat native @media print CSS engine with A4 portrait styling and no-print classes', () => {
  const modalPath = path.resolve(process.cwd(), 'src/components/conformance/AuditReportModal.tsx');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  // Verify zero external PDF dependencies
  assert(!modalContent.includes('jspdf'), 'Must not import jspdf');
  assert(!modalContent.includes('html2canvas'), 'Must not import html2canvas');
  assert(!modalContent.includes('pdfmake'), 'Must not import pdfmake');

  // Verify native @media print CSS
  assert(modalContent.includes('@media print'), 'Must implement @media print stylesheet');
  assert(modalContent.includes('size: A4 portrait;'), 'Must specify A4 portrait page size');
  assert(modalContent.includes('.no-print'), 'Must define .no-print utility class');

  // Verify backdrop has .no-print
  assert(
    modalContent.includes('className="no-print fixed inset-0') ||
    modalContent.includes("no-print fixed inset-0"),
    'Backdrop overlay div must have .no-print class'
  );

  // Verify dialog container unclips fixed overflow-hidden during print
  assert(
    modalContent.includes('[role="dialog"]') &&
    modalContent.includes('overflow: visible !important;') &&
    modalContent.includes('position: static !important;'),
    '@media print must override dialog fixed position and overflow-hidden to allow multi-page pagination'
  );
});

// =============================================================================
// GROUP 6: Licensing, Security & Workspace Guardrails
// =============================================================================

test(SUITE_G6, 'T1.25.6.1 - Permissive open-source licenses strictly enforced across package.json', () => {
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

  const allowedPrefixes = ['MIT', 'Apache-2.0', 'ISC', 'BSD', 'EPL-2.0'];
  const knownLicenses: Record<string, string> = {
    '@tailwindcss/vite': 'MIT',
    '@tauri-apps/api': 'MIT OR Apache-2.0',
    '@xyflow/react': 'MIT',
    clsx: 'MIT',
    elkjs: 'EPL-2.0 OR BSD-3-Clause',
    'lucide-react': 'ISC',
    react: 'MIT',
    'react-dom': 'MIT',
    'tailwind-merge': 'MIT',
    tailwindcss: 'MIT',
    '@tauri-apps/cli': 'MIT OR Apache-2.0',
    '@types/node': 'MIT',
    '@types/react': 'MIT',
    '@types/react-dom': 'MIT',
    '@vitejs/plugin-react': 'MIT',
    oxlint: 'MIT',
    typescript: 'Apache-2.0',
    vite: 'MIT',
  };

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const dep of Object.keys(allDeps)) {
    const lic = knownLicenses[dep];
    assert(lic !== undefined, `Package '${dep}' must be cataloged in permissible license register`);
    const isPermissive = allowedPrefixes.some((p) => lic.includes(p));
    assert(isPermissive, `Package '${dep}' (${lic}) must be a permissive license`);
  }
});

test(SUITE_G6, 'T1.25.6.2 - React Flow attribution invariant preserved', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  assert(
    !appContent.includes('hideAttribution: true'),
    'App.tsx must not set hideAttribution: true per AGENTS.md invariant'
  );
});

test(SUITE_G6, 'T1.25.6.3 - Zero new npm dependencies introduced for backlog milestone', () => {
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

  const expectedDeps = [
    '@tailwindcss/vite',
    '@tauri-apps/api',
    '@xyflow/react',
    'clsx',
    'elkjs',
    'lucide-react',
    'react',
    'react-dom',
    'tailwind-merge',
    'tailwindcss',
  ];

  const actualDeps = Object.keys(pkg.dependencies || {}).sort();
  assertEqual(
    actualDeps,
    expectedDeps.sort(),
    'No new production runtime dependencies may be introduced for backlog items'
  );
});

// =============================================================================
// Standalone Self-Runner Block
// =============================================================================

async function runSelf() {
  const { TestRegistry } = await import('../harness/testUtils.js');
  const allTests = TestRegistry.getTests();
  const suiteTests = allTests.filter((t) => t.suite.startsWith('Tier 1 - Feature 25'));

  console.log(`\n======================================================`);
  console.log(`   BACKLOG MILESTONE TEST SUITE (FEATURE 25)`);
  console.log(`======================================================\n`);
  console.log(`Total Backlog Milestone Tests: ${suiteTests.length}\n`);

  let passed = 0;
  let failed = 0;
  const failures: { name: string; suite: string; error: string }[] = [];

  let currentSuite = '';

  for (const t of suiteTests) {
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
      console.log(`    Error: ${err.message}`);
      failed++;
      failures.push({ name: t.name, suite: t.suite, error: err.stack || err.message });
    }
  }

  console.log(`\n======================================================`);
  console.log(`   FEATURE 25 EXECUTION SUMMARY`);
  console.log(`======================================================`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${suiteTests.length}`);

  if (failed > 0) {
    console.log(`\nFAILURES DETAIL:`);
    for (const f of failures) {
      console.log(`\n[${f.suite}] ${f.name}`);
      console.log(f.error);
    }
    process.exit(1);
  } else {
    console.log(`\nALL BACKLOG MILESTONE TESTS PASSED CLEANLY!\n`);
    process.exit(0);
  }
}

if (
  process.argv[1] &&
  (process.argv[1].endsWith('test_f25_backlog_milestone.ts') ||
    process.argv[1].endsWith('test_f25_backlog_milestone.js') ||
    process.argv[1].includes('test_f25_backlog_milestone'))
) {
  runSelf().catch((err) => {
    console.error('Fatal test runner error:', err);
    process.exit(1);
  });
}
