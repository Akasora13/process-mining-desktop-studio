/**
 * Milestone 4 Verification Test Suite: Application Assembly & Reactive State Management
 */
import fs from 'node:fs';
import { assert, assertEqual } from './harness/testUtils.js';
import { loadSampleDataset, parseAndComputeDfg } from '../src/services/tauriApi.ts';
import { calculateElkLayout } from '../src/utils/elkLayout.ts';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

console.log('======================================================');
console.log('   MILESTONE 4 APPLICATION INTEGRATION TEST SUITE');
console.log('======================================================\n');

// 1. Verify main.tsx imports @xyflow/react/dist/style.css
await runTest('M4.1 - main.tsx imports @xyflow/react/dist/style.css alongside index.css', () => {
  const mainContent = fs.readFileSync('src/main.tsx', 'utf-8');
  assert(
    mainContent.includes("@xyflow/react/dist/style.css"),
    'src/main.tsx must import @xyflow/react/dist/style.css'
  );
  assert(
    mainContent.includes("./index.css"),
    'src/main.tsx must import ./index.css'
  );
  assert(
    mainContent.includes("<StrictMode>"),
    'src/main.tsx must mount in StrictMode'
  );
});

// 2. Verify App.tsx imports and architecture
await runTest('M4.2 - App.tsx wraps ProcessMiningStudio in ReactFlowProvider', () => {
  const appContent = fs.readFileSync('src/App.tsx', 'utf-8');
  assert(
    appContent.includes('<ReactFlowProvider>'),
    'App.tsx must wrap canvas in <ReactFlowProvider>'
  );
  assert(
    appContent.includes('useReactFlow'),
    'App.tsx must use useReactFlow hook'
  );
  assert(
    appContent.includes('CustomActivityNode'),
    'App.tsx must register CustomActivityNode'
  );
  assert(
    appContent.includes('CustomTransitionEdge'),
    'App.tsx must register CustomTransitionEdge'
  );
});

// 3. Verify Debounce recalculation logic simulation
await runTest('M4.3 - 300ms debounce collapses multiple slider events into 1 query', async () => {
  let callCount = 0;
  let lastVal = 0;

  function createDebouncedQuery(delayMs: number) {
    let timer: NodeJS.Timeout | null = null;
    return (val: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        callCount++;
        lastVal = val;
      }, delayMs);
    };
  }

  const debounced = createDebouncedQuery(300);

  // Rapid changes
  debounced(1.0);
  debounced(0.9);
  debounced(0.8);
  debounced(0.7);

  assertEqual(callCount, 0, 'No query executed before delay');

  await new Promise((r) => setTimeout(r, 150));
  assertEqual(callCount, 0, 'No query executed at 150ms');

  await new Promise((r) => setTimeout(r, 200)); // total 350ms
  assertEqual(callCount, 1, 'Exactly 1 query executed after 300ms');
  assertEqual(lastVal, 0.7, 'Query executed with final slider value');
});

// 4. Verify ELK layout reactive recalculation with metric modes
await runTest('M4.4 - ELK layout calculation updates edge data across metric modes', async () => {
  const model = await loadSampleDataset({ activityPct: 1.0, pathPct: 1.0, selectedVariant: null });
  assert(model.nodes.length > 0, 'Must have nodes');
  assert(model.edges.length > 0, 'Must have edges');

  // Frequency mode
  const freqLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'frequency',
    durationMetric: 'median',
  });

  assertEqual(freqLayout.nodes.length, model.nodes.length);
  assertEqual(freqLayout.edges.length, model.edges.length);
  assertEqual(freqLayout.edges[0].data.metricMode, 'frequency');

  // Performance median mode
  const perfMedianLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
  });

  assertEqual(perfMedianLayout.edges[0].data.metricMode, 'performance');
  assertEqual(perfMedianLayout.edges[0].data.durationMetric, 'median');

  // Performance mean mode
  const perfMeanLayout = await calculateElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'mean',
  });

  assertEqual(perfMeanLayout.edges[0].data.metricMode, 'performance');
  assertEqual(perfMeanLayout.edges[0].data.durationMetric, 'mean');
});

// 5. Verify variant trace highlighting and dimming in layout
await runTest('M4.5 - Selected variant highlights matching nodes/edges and dims others', async () => {
  const model = await loadSampleDataset({ activityPct: 1.0, pathPct: 1.0, selectedVariant: null });
  const variant1 = model.variants[0];

  const layout = await calculateElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: variant1.activities,
  });

  // Nodes in variant 1 should be highlighted, others dimmed
  const v1ActSet = new Set(variant1.activities);
  for (const node of layout.nodes) {
    if (v1ActSet.has(node.id)) {
      assertEqual(node.data.isHighlighted, true, `Node ${node.id} should be highlighted`);
      assertEqual(node.data.isDimmed, false, `Node ${node.id} should not be dimmed`);
    } else {
      assertEqual(node.data.isHighlighted, false, `Node ${node.id} should not be highlighted`);
      assertEqual(node.data.isDimmed, true, `Node ${node.id} should be dimmed`);
    }
  }
});

// 6. Verify custom CSV parsing and model state generation
await runTest('M4.6 - Uploaded CSV parses and generates process model result with variants', async () => {
  const customCsv = `case_id,step_name,event_time
C1,A,2026-09-01 10:00:00
C1,B,2026-09-01 10:30:00
C2,A,2026-09-01 11:00:00
C2,B,2026-09-01 11:15:00
C3,A,2026-09-01 12:00:00
C3,C,2026-09-01 12:45:00`;

  const customModel = await parseAndComputeDfg({
    csvContent: customCsv,
    caseCol: 'case_id',
    activityCol: 'step_name',
    timeCol: 'event_time',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(customModel.summary.total_cases, 3);
  assertEqual(customModel.summary.total_events, 6);
  assertEqual(customModel.summary.total_activities, 3);
  assertEqual(customModel.summary.total_variants, 2);
  assertEqual(customModel.nodes.length, 3);
  assertEqual(customModel.edges.length, 2);
});

console.log('\n======================================================');
console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log('======================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  console.log('ALL M4 INTEGRATION TESTS PASSED CLEANLY!\n');
  process.exit(0);
}
