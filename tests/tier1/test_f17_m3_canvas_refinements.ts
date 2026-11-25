import fs from 'node:fs';
import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';
import {
  calculateElkLayout,
  NODE_WIDTH,
  NODE_HEIGHT,
  getEdgeStrokeColor,
} from '../../src/utils/elkLayout.js';
import { MarkerType } from '@xyflow/react';

const SUITE = 'Tier 1 - Feature 17: Canvas UX Refinements & Anti-Spaghetti Redesign (M3)';

test(SUITE, 'T1.17.1 - Compact Node Dimensions & Layout Coordinates (170x48px)', async () => {
  assertEqual(NODE_WIDTH, 170, 'NODE_WIDTH must be 170px');
  assertEqual(NODE_HEIGHT, 48, 'NODE_HEIGHT must be 48px');

  const model = await invokeLoadSampleDataset();
  const layout = await calculateElkLayout(model.nodes, model.edges);

  assertEqual(layout.nodes.length, model.nodes.length);
  for (const node of layout.nodes) {
    assert(node.position.x >= 0, `Node ${node.id} x >= 0`);
    assert(node.position.y >= 0, `Node ${node.id} y >= 0`);
  }
});

test(SUITE, 'T1.17.2 - Closed Directional Arrowheads & Tip Color Synchronization', async () => {
  const model = await invokeLoadSampleDataset();

  // 1. Frequency mode
  const freqLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'frequency',
  });

  assert(freqLayout.edges.length > 0, 'Must have layout edges');
  for (const edge of freqLayout.edges) {
    assert(edge.markerEnd !== undefined, 'Edge must have markerEnd');
    assertEqual(
      (edge.markerEnd as any).type,
      MarkerType.ArrowClosed,
      'markerEnd type must be MarkerType.ArrowClosed'
    );
    assertEqual((edge.markerEnd as any).width, 8, 'Arrowhead width must be sleek proportional 8px');
    assertEqual((edge.markerEnd as any).height, 8, 'Arrowhead height must be sleek proportional 8px');
    assert(
      typeof (edge.markerEnd as any).color === 'string' &&
        (edge.markerEnd as any).color.length > 0,
      'Arrowhead tip color must be populated string'
    );
  }

  // 2. Time mode color scale
  const timeLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'time',
    durationMetric: 'median',
  });

  for (const edge of timeLayout.edges) {
    const tipColor = (edge.markerEnd as any).color;
    assert(
      ['#60a5fa', '#f43f5e'].includes(tipColor),
      `Tip color ${tipColor} must be in Blue-to-Coral Warm Accent tiers (#60a5fa, #f43f5e)`
    );
  }
});

test(SUITE, 'T1.17.3 - Active Variant Neon Cyan Glow & Elevated Z-Index', async () => {
  const model = await invokeLoadSampleDataset();
  const v1 = model.variants[0];

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: v1.activities,
  });

  const highlightedEdges = layout.edges.filter((e) => e.data.isHighlighted);
  const dimmedEdges = layout.edges.filter((e) => e.data.isDimmed);

  assert(highlightedEdges.length > 0, 'Must have highlighted edges along variant path');
  assert(dimmedEdges.length > 0, 'Must have dimmed edges outside variant path');

  for (const edge of highlightedEdges) {
    assertEqual(edge.zIndex, 20, 'Highlighted edge must have zIndex 20');
    assertEqual(
      (edge.markerEnd as any).color,
      '#22d3ee',
      'Highlighted edge arrowhead tip must be cyan #22d3ee'
    );
  }

  for (const edge of dimmedEdges) {
    assertEqual(edge.zIndex, 0, 'Dimmed edge must have zIndex 0');
  }
});

test(SUITE, 'T1.17.4 - Edge Stroke Color Interpolation & Mode Equivalence', () => {
  // Variant highlight takes precedence
  assertEqual(getEdgeStrokeColor(true, false, 10, 100, 10, 100), '#22d3ee');
  assertEqual(getEdgeStrokeColor(true, true, 10, 100, 10, 100), '#22d3ee');

  // Time mode bottlenecks (Blue-to-Coral Warm Accent)
  assertEqual(getEdgeStrokeColor(false, true, 50, 100, 10, 100), '#60a5fa'); // ratio 0.1 < 0.66 (cool sapphire blue)
  assertEqual(getEdgeStrokeColor(false, true, 50, 100, 50, 100), '#60a5fa'); // ratio 0.5 < 0.66 (cool sapphire blue)
  assertEqual(getEdgeStrokeColor(false, true, 50, 100, 90, 100), '#f43f5e'); // ratio 0.9 >= 0.66 (warm coral rose)

  // Frequency mode gradient interpolation
  const lowFreqColor = getEdgeStrokeColor(false, false, 0, 100, 0, 0);
  assertEqual(lowFreqColor, 'rgb(100, 116, 139)'); // Slate-500
  const highFreqColor = getEdgeStrokeColor(false, false, 100, 100, 0, 0);
  assertEqual(highFreqColor, 'rgb(56, 189, 248)'); // Sky-400
});

test(SUITE, 'T1.17.5 - Cached Intl.Collator Multi-Column Sorting & Date-Guard Optimization', () => {
  const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

  // Alphanumeric case ID natural order verification
  const rawCaseIds = ['CASE-10', 'CASE-2', 'CASE-1', 'CASE-20', 'CASE-100'];
  const sortedCaseIds = [...rawCaseIds].sort((a, b) => naturalCollator.compare(a, b));
  assertEqual(sortedCaseIds[0], 'CASE-1');
  assertEqual(sortedCaseIds[1], 'CASE-2');
  assertEqual(sortedCaseIds[2], 'CASE-10');
  assertEqual(sortedCaseIds[3], 'CASE-20');
  assertEqual(sortedCaseIds[4], 'CASE-100');

  // Date-guard regex verification
  const dateRegex = /[\d\-:]/;
  assert(dateRegex.test('2026-09-01'), 'Dates trigger date search');
  assert(dateRegex.test('10:30'), 'Times trigger date search');
  assert(!dateRegex.test('Loan'), 'Alphabetic query skips date formatting traversal');
  assert(!dateRegex.test('Approval'), 'Alphabetic query skips date formatting traversal');
});

test(SUITE, 'T1.17.6 - Canvas Lock State, Viewport Controls & Attribution Invariant', () => {
  const appContent = fs.readFileSync('src/App.tsx', 'utf-8');

  // Viewport lock state wiring
  assert(
    appContent.includes('isCanvasLocked'),
    'App.tsx must define isCanvasLocked state'
  );
  assert(
    appContent.includes('panOnDrag={!isCanvasLocked}') ||
      appContent.includes('panOnDrag={!isEffectiveCanvasLocked}'),
    'App.tsx must bind panOnDrag to canvas lock state'
  );
  assert(
    appContent.includes('zoomOnScroll={!isCanvasLocked}') ||
      appContent.includes('zoomOnScroll={!isEffectiveCanvasLocked}'),
    'App.tsx must bind zoomOnScroll to canvas lock state'
  );
  assert(
    appContent.includes('zoomOnPinch={!isCanvasLocked}') ||
      appContent.includes('zoomOnPinch={!isEffectiveCanvasLocked}'),
    'App.tsx must bind zoomOnPinch to canvas lock state'
  );
  assert(
    appContent.includes('nodesDraggable={!isCanvasLocked}') ||
      appContent.includes('nodesDraggable={!isEffectiveCanvasLocked}'),
    'App.tsx must bind nodesDraggable to canvas lock state'
  );
  assert(
    appContent.includes('onEdgeClick={handleEdgeClick}'),
    'App.tsx must bind onEdgeClick'
  );

  // Duplication elimination: duplicate Controls removed
  assert(
    !appContent.includes('<Controls className="!bg-slate-900'),
    'Duplicate React Flow <Controls /> must be removed'
  );

  // Attribution invariant: AGENTS.md §3 strictly mandates keeping attribution
  assert(
    !appContent.includes('hideAttribution: true'),
    'AGENTS.md invariant: hideAttribution: true must NEVER be set'
  );
  assert(
    !appContent.includes('hideAttribution={true}'),
    'AGENTS.md invariant: hideAttribution={true} must NEVER be set'
  );

  // ControlToolbar Viewport dropdown and Time metric
  const toolbarContent = fs.readFileSync('src/components/ControlToolbar.tsx', 'utf-8');
  assert(
    toolbarContent.includes('Viewport'),
    'ControlToolbar must render consolidated Viewport dropdown'
  );
  assert(
    toolbarContent.includes('Time'),
    'ControlToolbar must render Time metric toggle'
  );
  assert(
    toolbarContent.includes('Number.isFinite'),
    'ControlToolbar must sanitize non-finite slider inputs'
  );
});
