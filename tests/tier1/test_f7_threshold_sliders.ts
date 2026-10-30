import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';

const SUITE = 'Tier 1 - Feature 7: Dual threshold slider calculations';

test(SUITE, 'T1.7.1 - activityPct 1.0 preserves 100% of activities', async () => {
  const model = await invokeLoadSampleDataset({ activityPct: 1.0 });
  assertEqual(model.nodes.length, 13, 'Must retain all 13 activities');
  assertEqual(model.summary.total_activities, 13);
});

test(SUITE, 'T1.7.2 - activityPct 0.4 retains top 40% activities by absolute frequency', async () => {
  const fullModel = await invokeLoadSampleDataset({ activityPct: 1.0 });
  const filteredModel = await invokeLoadSampleDataset({ activityPct: 0.4 });

  // 13 activities * 0.4 = 5.2 -> ceil is 6
  assertEqual(filteredModel.nodes.length, 6, 'Should retain exactly 6 activities');

  // Verify that all retained activities have frequencies >= any excluded activity
  const retainedIds = new Set(filteredModel.nodes.map(n => n.id));
  const excludedNodes = fullModel.nodes.filter(n => !retainedIds.has(n.id));

  const minRetainedFreq = Math.min(...filteredModel.nodes.map(n => n.absolute_frequency));
  const maxExcludedFreq = Math.max(...excludedNodes.map(n => n.absolute_frequency));

  assert(minRetainedFreq >= maxExcludedFreq, 'Retained activities must have >= frequency than excluded');
});

test(SUITE, 'T1.7.3 - pathPct 1.0 retains all valid transition edges', async () => {
  const model = await invokeLoadSampleDataset({ activityPct: 1.0, pathPct: 1.0 });
  assertEqual(model.edges.length, 16, 'Must retain all 16 edges');
});

test(SUITE, 'T1.7.4 - pathPct 0.25 retains top 25% edges by frequency', async () => {
  const fullModel = await invokeLoadSampleDataset({ activityPct: 1.0, pathPct: 1.0 });
  const filteredModel = await invokeLoadSampleDataset({ activityPct: 1.0, pathPct: 0.25 });

  // 16 edges * 0.25 = 4
  assertEqual(filteredModel.edges.length, 4, 'Should retain exactly 4 edges');

  const retainedEdgeIds = new Set(filteredModel.edges.map(e => e.id));
  const excludedEdges = fullModel.edges.filter(e => !retainedEdgeIds.has(e.id));

  const minRetainedFreq = Math.min(...filteredModel.edges.map(e => e.frequency));
  const maxExcludedFreq = Math.max(...excludedEdges.map(e => e.frequency));

  assert(minRetainedFreq >= maxExcludedFreq, 'Retained edges must have >= frequency than excluded edges');
});

test(SUITE, 'T1.7.5 - Cascade pruning: dropping activity removes all incident edges', async () => {
  // Filter activities down to top 30% (ceil(13 * 0.3) = 4 activities)
  const filteredModel = await invokeLoadSampleDataset({ activityPct: 0.3, pathPct: 1.0 });
  const keptNodeIds = new Set(filteredModel.nodes.map(n => n.id));

  for (const edge of filteredModel.edges) {
    assert(
      keptNodeIds.has(edge.source),
      `Edge source "${edge.source}" was pruned from nodes but still appears in edges!`
    );
    assert(
      keptNodeIds.has(edge.target),
      `Edge target "${edge.target}" was pruned from nodes but still appears in edges!`
    );
  }
});
