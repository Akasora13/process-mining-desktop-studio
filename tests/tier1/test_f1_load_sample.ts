import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';

const SUITE = 'Tier 1 - Feature 1: load_sample_dataset';

test(SUITE, 'T1.1.1 - Default invocation loads complete sample dataset', async () => {
  const result = await invokeLoadSampleDataset();
  assert(result !== null && result !== undefined, 'Result must be returned');
  assertEqual(result.summary.total_cases, 15, 'Sample dataset must contain 15 cases');
  assertEqual(result.summary.total_events, 130, 'Sample dataset must contain 130 events');
  assertEqual(result.nodes.length, 13, 'Sample dataset must contain 13 distinct activities');
  assertEqual(result.edges.length, 16, 'Sample dataset must contain 16 transitions at 100% path threshold');
  assertEqual(result.variants.length, 6, 'Sample dataset must contain 6 distinct process variants');
});

test(SUITE, 'T1.1.2 - ProcessModelResult structure strictly conforms to contract', async () => {
  const result = await invokeLoadSampleDataset();
  assert(Array.isArray(result.nodes), 'Nodes must be an array');
  assert(Array.isArray(result.edges), 'Edges must be an array');
  assert(Array.isArray(result.variants), 'Variants must be an array');
  assert(typeof result.summary === 'object', 'Summary must be an object');

  // Verify first node structure
  const firstNode = result.nodes[0];
  assert(typeof firstNode.id === 'string' && firstNode.id.length > 0, 'Node ID must be non-empty string');
  assert(typeof firstNode.label === 'string' && firstNode.label.length > 0, 'Node label must be non-empty string');
  assert(typeof firstNode.absolute_frequency === 'number' && firstNode.absolute_frequency > 0, 'Node absolute_frequency must be positive number');
  assert(typeof firstNode.case_frequency === 'number' && firstNode.case_frequency > 0, 'Node case_frequency must be positive number');
  assert(typeof firstNode.is_start === 'boolean', 'Node is_start must be boolean');
  assert(typeof firstNode.is_end === 'boolean', 'Node is_end must be boolean');

  // Verify first edge structure
  const firstEdge = result.edges[0];
  assert(typeof firstEdge.id === 'string' && firstEdge.id.includes('->'), 'Edge ID must be source->target');
  assert(typeof firstEdge.source === 'string' && firstEdge.source.length > 0, 'Edge source must be non-empty');
  assert(typeof firstEdge.target === 'string' && firstEdge.target.length > 0, 'Edge target must be non-empty');
  assert(typeof firstEdge.frequency === 'number' && firstEdge.frequency > 0, 'Edge frequency must be positive');
  assert(typeof firstEdge.mean_duration_seconds === 'number', 'mean_duration_seconds must be number');
  assert(typeof firstEdge.median_duration_seconds === 'number', 'median_duration_seconds must be number');
  assert(typeof firstEdge.human_mean_duration === 'string', 'human_mean_duration must be string');
  assert(typeof firstEdge.human_median_duration === 'string', 'human_median_duration must be string');
});

test(SUITE, 'T1.1.3 - Summary KPI metrics calculation and lead time formatting', async () => {
  const result = await invokeLoadSampleDataset();
  const summary = result.summary;

  assert(summary.avg_case_duration_seconds > 0, 'avg_case_duration_seconds must be greater than 0');
  assert(summary.human_avg_case_duration.length > 0, 'human_avg_case_duration must not be empty');
  // In loan_application.csv, average case duration is several days (e.g. ~3.2d)
  assert(/(\d+(\.\d+)?[smhd])/.test(summary.human_avg_case_duration), 'human_avg_case_duration must be formatted e.g. "3.2d"');
  assertEqual(summary.total_activities, result.nodes.length, 'Summary activities count must match nodes count at 100%');
});

test(SUITE, 'T1.1.4 - Activity percentage filtering reduces visible nodes', async () => {
  const fullResult = await invokeLoadSampleDataset({ activityPct: 1.0 });
  const filteredResult = await invokeLoadSampleDataset({ activityPct: 0.5 });

  const totalActivities = fullResult.nodes.length; // 13
  const expectedKept = Math.ceil(totalActivities * 0.5); // ceil(6.5) = 7

  assertEqual(filteredResult.nodes.length, expectedKept, `Filtered nodes count must be ${expectedKept}`);
  assert(filteredResult.nodes.length < fullResult.nodes.length, 'Filtered nodes must be fewer than total');

  // Verify that the kept activities are the highest frequency ones
  const highestFreqNode = fullResult.nodes[0];
  assertEqual(filteredResult.nodes[0].id, highestFreqNode.id, 'Most frequent node must be retained in top 50%');
});

test(SUITE, 'T1.1.5 - Path percentage filtering reduces visible edges', async () => {
  const fullResult = await invokeLoadSampleDataset({ pathPct: 1.0 });
  const filteredResult = await invokeLoadSampleDataset({ pathPct: 0.5 });

  const totalEdges = fullResult.edges.length; // 16
  const expectedKeptEdges = Math.round(totalEdges * 0.5); // 8

  assertEqual(filteredResult.edges.length, expectedKeptEdges, `Filtered edges count must be ${expectedKeptEdges}`);
  assert(filteredResult.edges.length < fullResult.edges.length, 'Filtered edges must be fewer than total');

  // Verify that the kept edge has the highest frequency
  const highestFreqEdge = fullResult.edges[0];
  assertEqual(filteredResult.edges[0].id, highestFreqEdge.id, 'Most frequent transition must be retained');
});
