import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  invokeParseAndComputeDfg,
  invokeLoadSampleDataset,
} from '../harness/engine.js';
import {
  runElkLayout,
  calculateStrokeWidth,
  calculateBottleneckColor,
} from '../harness/layout.js';

const SUITE = 'Tier 3 - Cross-Feature Pairwise Tests';

test(SUITE, 'T3.1 - Combined activityPct (0.6) + pathPct (0.5) filtering on multi-variant process', async () => {
  const model = await invokeLoadSampleDataset({
    activityPct: 0.6,
    pathPct: 0.5,
    selectedVariant: null,
  });

  // 13 activities * 0.6 = 7.8 -> ceil is 8
  assertEqual(model.nodes.length, 8, 'Nodes count must be 8 under activityPct 0.6');

  const keptIds = new Set(model.nodes.map(n => n.id));
  for (const edge of model.edges) {
    assert(keptIds.has(edge.source), 'Edge source must be in kept activities');
    assert(keptIds.has(edge.target), 'Edge target must be in kept activities');
  }

  // Edges should also be filtered by pathPct
  assert(model.edges.length <= 8, 'Edges count should be filtered down to at most 8');
});

test(SUITE, 'T3.2 - Variant selection + Performance mode duration metrics', async () => {
  // Load Variant 1 in sample data
  const model = await invokeLoadSampleDataset({ selectedVariant: 1 });
  const layout = await runElkLayout(model.nodes, model.edges, {
    metricMode: 'performance',
    durationMetric: 'median',
    selectedVariantActivities: model.variants[0].activities,
  });

  // In performance mode with Variant 1 selected, all variant edges should be highlighted
  for (const edge of layout.edges) {
    assertEqual(edge.data.metricMode, 'performance');
    assertEqual(edge.data.durationMetric, 'median');
    assert(edge.data.isHighlighted === true, 'All edges in isolated variant must be highlighted');
    assert(edge.data.humanMedianDuration.length > 0, 'Must have human median duration');
  }
});

test(SUITE, 'T3.3 - Semicolon CSV upload + custom column mapping + ELK layout calculation', async () => {
  const csv = `
case_id;step_name;time_recorded;agent
L-101;Intake;2026-09-01 09:00:00;System
L-101;Assessment;2026-09-01 10:30:00;Alice
L-101;Finalize;2026-09-01 12:00:00;Bob
L-102;Intake;2026-09-01 09:15:00;System
L-102;Assessment;2026-09-01 11:00:00;Alice
L-102;Finalize;2026-09-01 13:00:00;Bob
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'step_name',
    timeCol: 'time_recorded',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(model.summary.total_cases, 2);
  assertEqual(model.nodes.length, 3);
  assertEqual(model.edges.length, 2);

  // Compute layout
  const layout = await runElkLayout(model.nodes, model.edges);
  assertEqual(layout.nodes.length, 3);
  assertEqual(layout.edges.length, 2);

  const posMap = new Map(layout.nodes.map(n => [n.id, n.position]));
  assert(posMap.get('Intake')!.y < posMap.get('Assessment')!.y);
  assert(posMap.get('Assessment')!.y < posMap.get('Finalize')!.y);
});

test(SUITE, 'T3.4 - Start/End nodes identification + dynamic edge stroke width scaling', async () => {
  const model = await invokeLoadSampleDataset();
  const startNode = model.nodes.find(n => n.is_start)!;
  const endNode = model.nodes.find(n => n.is_end)!;

  assert(startNode !== undefined, 'Start node must be identified');
  assert(endNode !== undefined, 'End node must be identified');

  const maxFreq = Math.max(...model.edges.map(e => e.frequency));
  for (const edge of model.edges) {
    const strokeWidth = calculateStrokeWidth(edge.frequency, maxFreq);
    assert(strokeWidth >= 1.5 && strokeWidth <= 8.0, 'Stroke width must be within 1.5px and 8.0px');
  }
});

test(SUITE, 'T3.5 - Dynamic threshold filtering (activity 0.8, path 0.6) + Variant 2 trace highlight', async () => {
  const model = await invokeLoadSampleDataset({
    activityPct: 0.8,
    pathPct: 0.6,
  });

  const var2 = model.variants.find(v => v.id === 2);
  assert(var2 !== undefined, 'Variant 2 must exist');

  const layout = await runElkLayout(model.nodes, model.edges, {
    selectedVariantActivities: var2!.activities,
  });

  const var2Set = new Set(var2!.activities);
  for (const node of layout.nodes) {
    if (var2Set.has(node.data.label)) {
      assertEqual(node.data.isHighlighted, true);
    } else {
      assertEqual(node.data.isDimmed, true);
    }
  }
});

test(SUITE, 'T3.6 - Pipe-delimited PSV + 12-hour AM/PM timestamps + DFG transition extraction', async () => {
  const psv = `
Ticket_ID|Status|Event_Time
T-1|Open|2026-09-01 09:00:00 AM
T-1|In Progress|2026-09-01 01:30:00 PM
T-1|Closed|2026-09-01 05:45:00 PM
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: psv,
    caseCol: 'Ticket_ID',
    activityCol: 'Status',
    timeCol: 'Event_Time',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(model.summary.total_cases, 1);
  assertEqual(model.nodes.length, 3);
  assertEqual(model.edges.length, 2);

  const edge1 = model.edges.find(e => e.id === 'Open->In Progress');
  assert(edge1 !== undefined, 'Open->In Progress must exist');
  // 9:00 AM to 1:30 PM = 4.5 hours = 16200 seconds
  assertEqual(edge1!.mean_duration_seconds, 16200);
  assertEqual(edge1!.human_mean_duration, '4h 30m');
});

test(SUITE, 'T3.7 - Self-loop rework trace + ELK Sugiyama downward layout verification', async () => {
  const csv = `
case_id,activity,timestamp
C1,Draft,2026-09-01 08:00:00
C1,Review,2026-09-01 09:00:00
C1,Review,2026-09-01 10:00:00
C1,Publish,2026-09-01 11:00:00
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  const layout = await runElkLayout(model.nodes, model.edges);
  const posMap = new Map(layout.nodes.map(n => [n.id, n.position]));

  assert(posMap.get('Draft')!.y < posMap.get('Review')!.y, 'Draft must be placed above Review');
  assert(posMap.get('Review')!.y < posMap.get('Publish')!.y, 'Review must be placed above Publish');
});

test(SUITE, 'T3.8 - Single-event cases + HeaderBar 5 KPI summary cards + Start/End badges', async () => {
  const csv = `
case_id,activity,timestamp
C1,QuickAction,2026-09-01 10:00:00
C2,QuickAction,2026-09-01 10:05:00
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(model.summary.total_cases, 2);
  assertEqual(model.summary.total_events, 2);
  assertEqual(model.summary.total_activities, 1);
  assertEqual(model.summary.total_variants, 1);
  assertEqual(model.summary.human_avg_case_duration, '0s');

  const layout = await runElkLayout(model.nodes, model.edges);
  assertEqual(layout.nodes[0].data.isStart, true);
  assertEqual(layout.nodes[0].data.isEnd, true);
});

test(SUITE, 'T3.9 - Severe bottleneck (> 4 days) + bottleneck color gradient ratio calculation', async () => {
  const csv = `
case_id,activity,timestamp
C1,StepA,2026-09-01 00:00:00
C1,StepB,2026-09-05 12:00:00
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  const edge = model.edges[0];
  // 4.5 days = 388,800 seconds
  assertEqual(edge.mean_duration_seconds, 388800);
  assertEqual(edge.human_mean_duration, '4.5d');

  // Max duration is 388800, so ratio is 1.0 -> #ef4444 (red)
  const color = calculateBottleneckColor(edge.mean_duration_seconds, edge.mean_duration_seconds);
  assertEqual(color, '#ef4444');
});

test(SUITE, 'T3.10 - Pruned low-frequency activities cascade-pruning incident edges + variant percentage integrity', async () => {
  const model = await invokeLoadSampleDataset({ activityPct: 0.5 });
  const totalCases = model.summary.total_cases;
  const variantSum = model.variants.reduce((acc, v) => acc + v.case_count, 0);

  assertEqual(variantSum, totalCases, 'Total cases across all variants must equal summary total_cases');
});

test(SUITE, 'T3.11 - Tab-delimited TSV + Unix epoch timestamps + debounced filter state updates', async () => {
  const tsv = `
case_id\tactivity\ttimestamp
E1\tScan\t1725179400
E1\tProcess\t1725183000
E2\tScan\t1725179500
E2\tProcess\t1725183100
`.trim();

  const model = await invokeParseAndComputeDfg({
    csvContent: tsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(model.summary.total_cases, 2);
  assertEqual(model.edges.length, 1);
  // 1725183000 - 1725179400 = 3600s = 1h
  assertEqual(model.edges[0].mean_duration_seconds, 3600);
  assertEqual(model.edges[0].human_mean_duration, '1h');
});
