import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  invokeParseAndComputeDfg,
  invokeLoadSampleDataset,
} from '../harness/engine.js';
import {
  runElkLayout,
  calculateBottleneckColor,
} from '../harness/layout.js';

const SUITE = 'Tier 4 - Real-World Application Scenarios';

test(SUITE, 'T4.1 - Standard Loan Application Happy Path Audit', async () => {
  // Ingest full loan application dataset
  const model = await invokeLoadSampleDataset();

  // 1. Audit high-level KPIs
  assertEqual(model.summary.total_cases, 15, 'Total cases must be 15');
  assertEqual(model.summary.total_events, 130, 'Total events must be 130');
  assertEqual(model.summary.total_activities, 13, 'Total activities must be 13');
  assertEqual(model.summary.total_variants, 6, 'Total variants must be 6');

  // 2. Audit Variant 1 (The Happy Path)
  const happyPath = model.variants[0];
  assertEqual(happyPath.id, 1);
  assertEqual(happyPath.case_count, 7, 'Happy path must represent 7 out of 15 cases');
  assertRoughlyEqual(happyPath.percentage, 46.67, 0.05);

  const expectedHappyActivities = [
    'Submit Application',
    'Verify Identity & Documents',
    'Check Credit Score',
    'Assess Loan Risk',
    'Manager Approval',
    'Approve Loan',
    'Send Loan Offer',
    'Customer Accepted Offer',
    'Disburse Funds',
  ];
  assertEqual(happyPath.activities, expectedHappyActivities);

  // 3. Compute hierarchical ELK layout
  const layout = await runElkLayout(model.nodes, model.edges);
  assertEqual(layout.nodes.length, 13);
  assertEqual(layout.edges.length, 16);

  // Verify downward hierarchy along happy path
  const posMap = new Map(layout.nodes.map(n => [n.id, n.position]));
  for (let i = 0; i < expectedHappyActivities.length - 1; i++) {
    const parent = posMap.get(expectedHappyActivities[i])!;
    const child = posMap.get(expectedHappyActivities[i + 1])!;
    assert(parent.y < child.y, `Node "${expectedHappyActivities[i]}" must be positioned above "${expectedHappyActivities[i + 1]}"`);
  }

  // Verify start badge on initial activity and end badge on terminal activity
  const startNode = layout.nodes.find(n => n.id === 'Submit Application')!;
  const endNode = layout.nodes.find(n => n.id === 'Disburse Funds')!;
  assertEqual(startNode.data.isStart, true, 'Submit Application must have isStart = true');
  assertEqual(endNode.data.isEnd, true, 'Disburse Funds must have isEnd = true');
});

test(SUITE, 'T4.2 - Document Rework Loop & Cycle Detection', async () => {
  const reworkCsv = `
case_id,activity,timestamp
CASE-1,Intake Application,2026-09-01 09:00:00
CASE-1,Document Review,2026-09-01 10:00:00
CASE-1,Request Additional Docs,2026-09-01 11:00:00
CASE-1,Document Review,2026-09-02 09:00:00
CASE-1,Request Additional Docs,2026-09-02 11:00:00
CASE-1,Document Review,2026-09-03 10:00:00
CASE-1,Final Approval,2026-09-03 14:00:00
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: reworkCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(model.summary.total_cases, 1);
  assertEqual(model.summary.total_events, 7);
  assertEqual(model.nodes.length, 4);

  // Transitions:
  // Intake -> Document Review (1)
  // Document Review -> Request Additional Docs (2)
  // Request Additional Docs -> Document Review (2)
  // Document Review -> Final Approval (1)
  const edgeReviewToDocs = model.edges.find(e => e.id === 'Document Review->Request Additional Docs');
  const edgeDocsToReview = model.edges.find(e => e.id === 'Request Additional Docs->Document Review');

  assert(edgeReviewToDocs !== undefined, 'Forward rework edge must exist');
  assert(edgeDocsToReview !== undefined, 'Backward rework edge must exist');

  assertEqual(edgeReviewToDocs!.frequency, 2, 'Rework cycle frequency must be 2');
  assertEqual(edgeDocsToReview!.frequency, 2, 'Rework cycle return frequency must be 2');

  // Verify ELK layout calculates coordinates without crashing on the cyclic graph
  const layout = await runElkLayout(model.nodes, model.edges);
  assertEqual(layout.nodes.length, 4);
  assertEqual(layout.edges.length, 4);
});

test(SUITE, 'T4.3 - Heavy Bottleneck Diagnosis in Performance Mode', async () => {
  // Scenario: Assess Loan Risk -> Manager Approval takes 3.5 days on average
  const bottleneckCsv = `
case_id,activity,timestamp
C1,Submit,2026-09-01 08:00:00
C1,Assess Loan Risk,2026-09-01 10:00:00
C1,Manager Approval,2026-09-04 22:00:00
C1,Disburse,2026-09-05 09:00:00
C2,Submit,2026-09-01 09:00:00
C2,Assess Loan Risk,2026-09-01 11:00:00
C2,Manager Approval,2026-09-05 03:00:00
C2,Disburse,2026-09-05 10:00:00
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: bottleneckCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  const bottleneckEdge = model.edges.find(e => e.id === 'Assess Loan Risk->Manager Approval');
  assert(bottleneckEdge !== undefined, 'Bottleneck edge must exist');

  // Duration: ~3.5 days = ~302,400s
  assert(bottleneckEdge!.mean_duration_seconds > 250000, 'Duration must be > 250,000s (> 2.8d)');
  assert(bottleneckEdge!.human_mean_duration.includes('d'), 'Human duration must indicate days ("d")');

  // Compute performance mode layout
  const layout = await runElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'mean',
  });

  const maxDur = Math.max(...model.edges.map(e => e.mean_duration_seconds));
  const bottleneckLayoutEdge = layout.edges.find(e => e.id === 'Assess Loan Risk->Manager Approval')!;

  const color = calculateBottleneckColor(bottleneckLayoutEdge.data.meanDurationSeconds, maxDur);
  assertEqual(color, '#ef4444', 'Severe bottleneck edge must be colored red (#ef4444)');
});

test(SUITE, 'T4.4 - Custom Multi-Delimiter TSV Ingestion with Non-Standard Columns', async () => {
  const tsv = [
    'Process_Instance_Id\tOperation_Name\tEvent_Timestamp\tOperator',
    'ORD-101\tGenerate PO\t2026-09-01T08:00:00Z\tSystem',
    'ORD-101\tSupplier Acknowledge\t2026-09-01 09:30:00 AM\tVendor',
    'ORD-101\tGoods Received\t1725192000\tDock Worker',
    'ORD-102\tGenerate PO\t2026-09-01T08:30:00Z\tSystem',
    'ORD-102\tSupplier Acknowledge\t2026-09-01 10:00:00 AM\tVendor',
    'ORD-102\tGoods Received\t1725195600\tDock Worker',
  ].join('\n');

  const model = await invokeParseAndComputeDfg({
    csvContent: tsv,
    caseCol: 'Process_Instance_Id',
    activityCol: 'Operation_Name',
    timeCol: 'Event_Timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(model.summary.total_cases, 2);
  assertEqual(model.summary.total_events, 6);
  assertEqual(model.nodes.length, 3);
  assertEqual(model.edges.length, 2);

  const layout = await runElkLayout(model.nodes, model.edges);
  assertEqual(layout.nodes.length, 3);
  assertEqual(layout.edges.length, 2);

  // Verify non-overlapping
  const n1 = layout.nodes[0];
  const n2 = layout.nodes[1];
  const ySeparation = Math.abs(n1.position.y - n2.position.y);
  assert(ySeparation >= 85, 'Layered nodes must maintain vertical spacing >= node height');
});

test(SUITE, 'T4.5 - Variant Isolation & Single-Case Filter Exploration', async () => {
  const model = await invokeLoadSampleDataset();

  // In loan dataset, find a smaller variant (e.g. Variant 2)
  const variant2 = model.variants.find(v => v.id === 2);
  assert(variant2 !== undefined, 'Variant 2 must exist');

  // Filter the process model to Variant 2
  const isolatedModel = await invokeLoadSampleDataset({
    selectedVariant: 2,
    activityPct: 1.0,
    pathPct: 1.0,
  });

  assertEqual(isolatedModel.nodes.length, variant2!.activities.length, 'Isolated model must contain only activities from Variant 2');

  const var2Acts = new Set(variant2!.activities);
  for (const node of isolatedModel.nodes) {
    assert(var2Acts.has(node.id), `Node "${node.id}" must belong to Variant 2 activities`);
    assertEqual(node.case_frequency, variant2!.case_count, 'Case frequency must match Variant 2 case count');
  }

  // Layout isolated model
  const layout = await runElkLayout(isolatedModel.nodes, isolatedModel.edges, {
    selectedVariantActivities: variant2!.activities,
  });

  for (const node of layout.nodes) {
    assertEqual(node.data.isHighlighted, true, 'All nodes in isolated variant should be highlighted');
  }
});
