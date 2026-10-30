import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';

const SUITE = 'Tier 1 - Feature 9: HeaderBar KPI metrics';

test(SUITE, 'T1.9.1 - Total cases KPI matches count of unique case IDs', async () => {
  const model = await invokeLoadSampleDataset();
  assertEqual(model.summary.total_cases, 15, 'Total cases KPI must be 15');
});

test(SUITE, 'T1.9.2 - Total events KPI matches total ingested event records', async () => {
  const model = await invokeLoadSampleDataset();
  assertEqual(model.summary.total_events, 130, 'Total events KPI must be 130');
  // Sum of absolute node frequencies across all nodes must equal total_events
  const sumNodeFrequencies = model.nodes.reduce((acc, n) => acc + n.absolute_frequency, 0);
  assertEqual(sumNodeFrequencies, model.summary.total_events, 'Sum of node frequencies must equal total events');
});

test(SUITE, 'T1.9.3 - Total activities KPI matches unique activity set count', async () => {
  const model = await invokeLoadSampleDataset();
  assertEqual(model.summary.total_activities, 13, 'Total activities KPI must be 13');
  assertEqual(model.summary.total_activities, model.nodes.length, 'KPI must equal node count at 100% threshold');
});

test(SUITE, 'T1.9.4 - Total variants KPI matches count of distinct execution patterns', async () => {
  const model = await invokeLoadSampleDataset();
  assertEqual(model.summary.total_variants, 6, 'Total variants KPI must be 6');
  assertEqual(model.summary.total_variants, model.variants.length, 'KPI must equal extracted variants array length');
});

test(SUITE, 'T1.9.5 - Average case lead time KPI formatted into human readable string', async () => {
  const model = await invokeLoadSampleDataset();
  assert(model.summary.avg_case_duration_seconds > 0, 'avg_case_duration_seconds must be positive');
  assert(
    model.summary.human_avg_case_duration.length > 0,
    'human_avg_case_duration must be non-empty'
  );
  assert(
    /(\d+(\.\d+)?[smhd])/.test(model.summary.human_avg_case_duration),
    'human_avg_case_duration must match human duration regex'
  );
});
