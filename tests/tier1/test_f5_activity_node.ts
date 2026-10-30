import { test, assert, assertEqual } from '../harness/testUtils.js';
import { invokeLoadSampleDataset } from '../harness/engine.js';
import { runElkLayout } from '../harness/layout.js';

const SUITE = 'Tier 1 - Feature 5: CustomActivityNode & Start/End badges';

test(SUITE, 'T1.5.1 - Node data contains activity label and absolute frequency', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  for (const node of layout.nodes) {
    assert(node.data.label.length > 0, `Node ${node.id} label must be non-empty`);
    assert(node.data.absoluteFrequency > 0, `Node ${node.id} absolute frequency must be > 0`);

    const sourceDfgNode = model.nodes.find(n => n.id === node.id)!;
    assertEqual(node.data.label, sourceDfgNode.label);
    assertEqual(node.data.absoluteFrequency, sourceDfgNode.absolute_frequency);
  }
});

test(SUITE, 'T1.5.2 - Case coverage frequency populated accurately in node data', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  for (const node of layout.nodes) {
    const sourceDfgNode = model.nodes.find(n => n.id === node.id)!;
    assertEqual(node.data.caseFrequency, sourceDfgNode.case_frequency);
    assert(node.data.caseFrequency <= model.summary.total_cases, 'Case frequency cannot exceed total cases');
  }
});

test(SUITE, 'T1.5.3 - Start badge flag isStart set true for initial process activities', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  const startNodes = layout.nodes.filter(n => n.data.isStart);
  assert(startNodes.length > 0, 'Must have at least one start activity node');

  // "Submit Application" is the start node in loan_application.csv
  const submitNode = layout.nodes.find(n => n.id === 'Submit Application');
  assert(submitNode !== undefined, 'Submit Application must exist');
  assert(submitNode!.data.isStart, 'Submit Application must have isStart = true');
});

test(SUITE, 'T1.5.4 - End badge flag isEnd set true for terminal process activities', async () => {
  const model = await invokeLoadSampleDataset();
  const layout = await runElkLayout(model.nodes, model.edges);

  const endNodes = layout.nodes.filter(n => n.data.isEnd);
  assert(endNodes.length > 0, 'Must have at least one end activity node');

  // "Disburse Funds" is a terminal node
  const disburseNode = layout.nodes.find(n => n.id === 'Disburse Funds');
  assert(disburseNode !== undefined, 'Disburse Funds must exist');
  assert(disburseNode!.data.isEnd, 'Disburse Funds must have isEnd = true');

  // Intermediate node like "Assess Loan Risk" must NOT be start or end
  const riskNode = layout.nodes.find(n => n.id === 'Assess Loan Risk');
  assert(riskNode !== undefined, 'Assess Loan Risk must exist');
  assert(!riskNode!.data.isStart, 'Assess Loan Risk must not be start');
  assert(!riskNode!.data.isEnd, 'Assess Loan Risk must not be end');
});

test(SUITE, 'T1.5.5 - Highlighting and dimming states when a variant is selected', async () => {
  const model = await invokeLoadSampleDataset();
  // Variant 1 activities
  const variant1 = model.variants[0];
  const layout = await runElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: variant1.activities,
  });

  for (const node of layout.nodes) {
    const shouldBeHighlighted = variant1.activities.includes(node.data.label);
    assertEqual(node.data.isHighlighted, shouldBeHighlighted, `Node ${node.id} highlight flag mismatch`);
    assertEqual(node.data.isDimmed, !shouldBeHighlighted, `Node ${node.id} dim flag mismatch`);
  }
});
