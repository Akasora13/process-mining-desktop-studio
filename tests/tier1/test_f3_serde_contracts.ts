import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';
import type {
  FilterParams,
  ParseCsvParams,
} from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 3: Type definitions & Serde schema conformity';

test(SUITE, 'T1.3.1 - DfgNode strictly matches Rust Serde snake_case serialization', async () => {
  const result = await invokeLoadSampleDataset();
  for (const node of result.nodes) {
    // Assert all required snake_case keys exist
    assert('id' in node, 'Node must have id');
    assert('label' in node, 'Node must have label');
    assert('absolute_frequency' in node, 'Node must have snake_case absolute_frequency');
    assert('case_frequency' in node, 'Node must have snake_case case_frequency');
    assert('is_start' in node, 'Node must have snake_case is_start');
    assert('is_end' in node, 'Node must have snake_case is_end');

    // Assert absence of camelCase keys from serialization
    assert(!('absoluteFrequency' in node), 'Node must NOT have camelCase absoluteFrequency');
    assert(!('caseFrequency' in node), 'Node must NOT have camelCase caseFrequency');
    assert(!('isStart' in node), 'Node must NOT have camelCase isStart');
    assert(!('isEnd' in node), 'Node must NOT have camelCase isEnd');

    assert(typeof node.id === 'string', 'id must be string');
    assert(typeof node.label === 'string', 'label must be string');
    assert(typeof node.absolute_frequency === 'number', 'absolute_frequency must be number');
    assert(typeof node.case_frequency === 'number', 'case_frequency must be number');
    assert(typeof node.is_start === 'boolean', 'is_start must be boolean');
    assert(typeof node.is_end === 'boolean', 'is_end must be boolean');
  }
});

test(SUITE, 'T1.3.2 - DfgEdge strictly matches Rust Serde snake_case serialization', async () => {
  const result = await invokeLoadSampleDataset();
  for (const edge of result.edges) {
    assert('id' in edge, 'Edge must have id');
    assert('source' in edge, 'Edge must have source');
    assert('target' in edge, 'Edge must have target');
    assert('frequency' in edge, 'Edge must have frequency');
    assert('mean_duration_seconds' in edge, 'Edge must have snake_case mean_duration_seconds');
    assert('median_duration_seconds' in edge, 'Edge must have snake_case median_duration_seconds');
    assert('human_mean_duration' in edge, 'Edge must have snake_case human_mean_duration');
    assert('human_median_duration' in edge, 'Edge must have snake_case human_median_duration');

    // Assert absence of camelCase keys
    assert(!('meanDuration' in edge), 'Edge must NOT have camelCase meanDuration');
    assert(!('medianDuration' in edge), 'Edge must NOT have camelCase medianDuration');

    assert(typeof edge.id === 'string', 'id must be string');
    assert(typeof edge.source === 'string', 'source must be string');
    assert(typeof edge.target === 'string', 'target must be string');
    assert(typeof edge.frequency === 'number', 'frequency must be number');
    assert(typeof edge.mean_duration_seconds === 'number', 'mean_duration_seconds must be number');
    assert(typeof edge.median_duration_seconds === 'number', 'median_duration_seconds must be number');
    assert(typeof edge.human_mean_duration === 'string', 'human_mean_duration must be string');
    assert(typeof edge.human_median_duration === 'string', 'human_median_duration must be string');
  }
});

test(SUITE, 'T1.3.3 - TraceVariant strictly matches Rust Serde schema', async () => {
  const result = await invokeLoadSampleDataset();
  for (const variant of result.variants) {
    assert('id' in variant, 'Variant must have id');
    assert('activities' in variant, 'Variant must have activities');
    assert('case_count' in variant, 'Variant must have snake_case case_count');
    assert('percentage' in variant, 'Variant must have percentage');
    assert('sample_case_ids' in variant, 'Variant must have snake_case sample_case_ids');
    assert('avg_case_duration_seconds' in variant, 'Variant must have snake_case avg_case_duration_seconds');
    assert('human_avg_case_duration' in variant, 'Variant must have snake_case human_avg_case_duration');

    // Assert absence of camelCase
    assert(!('caseCount' in variant), 'Variant must NOT have camelCase caseCount');
    assert(!('sampleCaseIds' in variant), 'Variant must NOT have camelCase sampleCaseIds');

    assert(typeof variant.id === 'number', 'id must be number');
    assert(Array.isArray(variant.activities), 'activities must be array');
    assert(typeof variant.case_count === 'number', 'case_count must be number');
    assert(typeof variant.percentage === 'number', 'percentage must be number');
    assert(Array.isArray(variant.sample_case_ids), 'sample_case_ids must be array');
    assert(typeof variant.avg_case_duration_seconds === 'number', 'avg_case_duration_seconds must be number');
    assert(typeof variant.human_avg_case_duration === 'string', 'human_avg_case_duration must be string');
  }
});

test(SUITE, 'T1.3.4 - ProcessMiningSummary strictly matches Rust Serde schema', async () => {
  const result = await invokeLoadSampleDataset();
  const summary = result.summary;

  assert('total_cases' in summary, 'Summary must have snake_case total_cases');
  assert('total_events' in summary, 'Summary must have snake_case total_events');
  assert('total_activities' in summary, 'Summary must have snake_case total_activities');
  assert('total_variants' in summary, 'Summary must have snake_case total_variants');
  assert('avg_case_duration_seconds' in summary, 'Summary must have snake_case avg_case_duration_seconds');
  assert('human_avg_case_duration' in summary, 'Summary must have snake_case human_avg_case_duration');

  assert(typeof summary.total_cases === 'number', 'total_cases must be number');
  assert(typeof summary.total_events === 'number', 'total_events must be number');
  assert(typeof summary.total_activities === 'number', 'total_activities must be number');
  assert(typeof summary.total_variants === 'number', 'total_variants must be number');
  assert(typeof summary.avg_case_duration_seconds === 'number', 'avg_case_duration_seconds must be number');
  assert(typeof summary.human_avg_case_duration === 'string', 'human_avg_case_duration must be string');
});

test(SUITE, 'T1.3.5 - FilterParams and ParseCsvParams contract compliance', () => {
  const filterParams: FilterParams = {
    activityPct: 0.8,
    pathPct: 0.6,
    selectedVariant: 2,
  };

  assertEqual(filterParams.activityPct, 0.8);
  assertEqual(filterParams.pathPct, 0.6);
  assertEqual(filterParams.selectedVariant, 2);

  const parseParams: ParseCsvParams = {
    ...filterParams,
    csvContent: 'a,b,c\n1,2,3',
    caseCol: 'a',
    activityCol: 'b',
    timeCol: 'c',
  };

  assertEqual(parseParams.caseCol, 'a');
  assertEqual(parseParams.activityCol, 'b');
  assertEqual(parseParams.timeCol, 'c');
});
