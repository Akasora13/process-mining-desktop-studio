import { test, assert, assertRoughlyEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';

const SUITE = 'Tier 1 - Feature 8: Variant sidebar & trace highlight filtering';

test(SUITE, 'T1.8.1 - Process variants sorted strictly descending by case count frequency', async () => {
  const model = await invokeLoadSampleDataset();
  assert(model.variants.length > 0, 'Must have process variants');

  for (let i = 0; i < model.variants.length - 1; i++) {
    const curr = model.variants[i];
    const next = model.variants[i + 1];
    assert(
      curr.case_count >= next.case_count,
      `Variant ${curr.id} (${curr.case_count}) must have >= cases than Variant ${next.id} (${next.case_count})`
    );
  }
});

test(SUITE, 'T1.8.2 - Variant percentage distribution sums to ~100%', async () => {
  const model = await invokeLoadSampleDataset();
  const sumPercentages = model.variants.reduce((acc, v) => acc + v.percentage, 0);
  assertRoughlyEqual(sumPercentages, 100.0, 0.5, 'Variant percentages must sum to ~100%');
});

test(SUITE, 'T1.8.3 - Sample case IDs list populated for each variant', async () => {
  const model = await invokeLoadSampleDataset();
  for (const variant of model.variants) {
    assert(Array.isArray(variant.sample_case_ids), 'sample_case_ids must be array');
    assert(variant.sample_case_ids.length > 0, `Variant ${variant.id} must have at least 1 sample case ID`);
    assert(
      variant.sample_case_ids.length <= Math.min(10, variant.case_count),
      'sample_case_ids length should be capped at sample limit'
    );
  }
});

test(SUITE, 'T1.8.4 - Selecting variant restricts active graph cases strictly to that variant', async () => {
  const fullModel = await invokeLoadSampleDataset();
  // Select Variant 1
  const var1 = fullModel.variants[0];
  const filteredModel = await invokeLoadSampleDataset({ selectedVariant: 1 });

  // Filtered graph should only contain nodes from Variant 1
  const var1ActSet = new Set(var1.activities);
  for (const node of filteredModel.nodes) {
    assert(
      var1ActSet.has(node.id),
      `Node "${node.id}" appears in graph filtered by Variant 1, but is not in Variant 1 activities!`
    );
  }
});

test(SUITE, 'T1.8.5 - Variant selection retains only transitions along that variant path', async () => {
  const fullModel = await invokeLoadSampleDataset();
  const var1 = fullModel.variants[0];
  const filteredModel = await invokeLoadSampleDataset({ selectedVariant: 1 });

  // Expected transitions in Variant 1
  const expectedTransitions = new Set<string>();
  for (let i = 0; i < var1.activities.length - 1; i++) {
    expectedTransitions.add(`${var1.activities[i]}->${var1.activities[i + 1]}`);
  }

  for (const edge of filteredModel.edges) {
    assert(
      expectedTransitions.has(edge.id),
      `Edge "${edge.id}" is present in graph filtered by Variant 1, but is not part of Variant 1 path!`
    );
  }
});
