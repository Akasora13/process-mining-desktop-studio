import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';
import { runElkLayout, calculateStrokeWidth, calculateBottleneckColor } from '../harness/layout.js';

const SUITE = 'Tier 1 - Feature 6: CustomTransitionEdge stroke width & color scales';

test(SUITE, 'T1.6.1 - Dynamic stroke width scales proportionally between 1.5px and 8.0px', () => {
  const maxFreq = 100;
  // min frequency (0) -> 1.5
  assertEqual(calculateStrokeWidth(0, maxFreq), 1.5);
  // half frequency (50) -> 1.5 + 0.5 * 6.5 = 4.75
  assertEqual(calculateStrokeWidth(50, maxFreq), 4.75);
  // max frequency (100) -> 8.0
  assertEqual(calculateStrokeWidth(100, maxFreq), 8.0);
});

test(SUITE, 'T1.6.2 - Highest volume transition edge in dataset receives maximum stroke width', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  const maxFreq = Math.max(...model.edges.map(e => e.frequency));
  const topEdges = layout.edges.filter(e => e.data.frequency === maxFreq);

  assert(topEdges.length > 0, 'Must have at least one top edge');
  for (const edge of topEdges) {
    const strokeWidth = calculateStrokeWidth(edge.data.frequency, edge.data.maxFrequency);
    assertEqual(strokeWidth, 8.0, 'Top frequency edge must have stroke width 8.0px');
  }
});

test(SUITE, 'T1.6.3 - Bottleneck color scale computes green, amber, red based on duration threshold', () => {
  const maxDuration = 1000;
  // ratio = 100/1000 = 0.1 (< 0.33) -> Green (#10b981)
  assertEqual(calculateBottleneckColor(100, maxDuration), '#10b981');
  // ratio = 500/1000 = 0.5 (>= 0.33 and < 0.66) -> Amber (#f59e0b)
  assertEqual(calculateBottleneckColor(500, maxDuration), '#f59e0b');
  // ratio = 900/1000 = 0.9 (>= 0.66) -> Red (#ef4444)
  assertEqual(calculateBottleneckColor(900, maxDuration), '#ef4444');
});

test(SUITE, 'T1.6.4 - Human readable duration pill label populated accurately in performance mode', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
  });

  for (const edge of layout.edges) {
    assertEqual(edge.data.metricMode, 'performance');
    assert(edge.data.humanMedianDuration.length > 0, 'humanMedianDuration must be non-empty');
    assert(
      /(\d+(\.\d+)?[smhd])/.test(edge.data.humanMedianDuration),
      `humanMedianDuration "${edge.data.humanMedianDuration}" must match duration format`
    );
  }
});

test(SUITE, 'T1.6.5 - Normalization handles 0 or negative max duration safely without NaN', () => {
  // Edge cases: maxFrequency = 0
  const widthZero = calculateStrokeWidth(0, 0);
  assertEqual(widthZero, 1.5, 'Must return minimum 1.5 when maxFrequency is 0');

  // maxDuration = 0
  const colorZero = calculateBottleneckColor(0, 0);
  assertEqual(colorZero, '#10b981', 'Must return green #10b981 when maxDuration is 0');

  // Negative inputs clamp safely
  const widthNeg = calculateStrokeWidth(-10, 100);
  assertEqual(widthNeg, 1.5, 'Negative frequency must clamp to min width');
});
