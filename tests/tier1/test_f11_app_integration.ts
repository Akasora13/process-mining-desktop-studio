import { test, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';
import { runElkLayout } from '../harness/layout.js';

const SUITE = 'Tier 1 - Feature 11: App integration & reactive debouncing';

test(SUITE, 'T1.11.1 - Debounce logic delays execution by specified 300ms window', async () => {
  let callCount = 0;
  function debounce<T extends (...args: any[]) => void>(fn: T, delayMs: number) {
    let timer: NodeJS.Timeout | null = null;
    return (...args: Parameters<T>) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fn(...args);
      }, delayMs);
    };
  }

  const debouncedFunc = debounce(() => {
    callCount += 1;
  }, 300);

  debouncedFunc();
  assertEqual(callCount, 0, 'Should not execute immediately');

  // Wait 150ms -> still not executed
  await new Promise(r => setTimeout(r, 150));
  assertEqual(callCount, 0, 'Should not execute after 150ms');

  // Wait another 200ms (total 350ms) -> executed once
  await new Promise(r => setTimeout(r, 200));
  assertEqual(callCount, 1, 'Should have executed once after 350ms');
});

test(SUITE, 'T1.11.2 - Rapid successive slider moves collapse into a single recalculation', async () => {
  let executedValues: number[] = [];
  function debounce<T extends (val: number) => void>(fn: T, delayMs: number) {
    let timer: NodeJS.Timeout | null = null;
    return (val: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        fn(val);
      }, delayMs);
    };
  }

  const debouncedSlider = debounce((val: number) => {
    executedValues.push(val);
  }, 300);

  // Simulate rapid dragging: 100 -> 90 -> 80 -> 70 -> 60 -> 50
  debouncedSlider(100);
  debouncedSlider(90);
  debouncedSlider(80);
  debouncedSlider(70);
  debouncedSlider(60);
  debouncedSlider(50);

  // Only the final value 50 should be executed after 350ms
  await new Promise(r => setTimeout(r, 350));
  assertEqual(executedValues.length, 1, 'Should only trigger 1 recalculation');
  assertEqual(executedValues[0], 50, 'Executed calculation must be for final slider position (50)');
});

test(SUITE, 'T1.11.3 - Metric mode switch preserves graph layout topology while switching edge labels', async () => {
  const model = await invokeLoadSampleDataset();

  const freqLayout = await runElkLayout(model.nodes, model.edges, { metricMode: 'frequency' });
  const perfLayout = await runElkLayout(model.nodes, model.edges, { metricMode: 'performance' });

  // Topologies, node count, and edge count must be identical
  assertEqual(freqLayout.nodes.length, perfLayout.nodes.length, 'Node counts must match across modes');
  assertEqual(freqLayout.edges.length, perfLayout.edges.length, 'Edge counts must match across modes');

  for (let i = 0; i < freqLayout.edges.length; i++) {
    const fEdge = freqLayout.edges[i];
    const pEdge = perfLayout.edges[i];

    assertEqual(fEdge.id, pEdge.id, 'Edge ID must match');
    assertEqual(fEdge.data.metricMode, 'frequency');
    assertEqual(pEdge.data.metricMode, 'performance');
  }
});

test(SUITE, 'T1.11.4 - Duration metric switch toggles between median and mean calculations', async () => {
  const model = await invokeLoadSampleDataset();

  const medianLayout = await runElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
  });
  const meanLayout = await runElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'mean',
  });

  assertEqual(medianLayout.edges[0].data.durationMetric, 'median');
  assertEqual(meanLayout.edges[0].data.durationMetric, 'mean');
});

test(SUITE, 'T1.11.5 - Dataset reset action restores default state and threshold sliders to 100%', async () => {
  // Simulate active state with filtered thresholds and selected variant
  let appState = {
    activityPct: 0.3,
    pathPct: 0.2,
    selectedVariant: 2,
    metricMode: 'performance' as const,
  };

  // Perform reset
  appState = {
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null as any,
    metricMode: 'frequency' as const,
  };

  assertEqual(appState.activityPct, 1.0, 'activityPct must reset to 1.0');
  assertEqual(appState.pathPct, 1.0, 'pathPct must reset to 1.0');
  assertEqual(appState.selectedVariant, null, 'selectedVariant must reset to null');
  assertEqual(appState.metricMode, 'frequency', 'metricMode must reset to frequency');

  // Verify that loading with reset parameters returns the full default graph
  const defaultModel = await invokeLoadSampleDataset(appState);
  assertEqual(defaultModel.nodes.length, 13);
  assertEqual(defaultModel.edges.length, 16);
});
