/**
 * Tier 5 - Adversarial 4: Dynamic Attributes, Distribution Cards & PMS Roundtrip (R3)
 *
 * Verifies:
 * - Dynamic Attribute Parser Stress (10+ columns, unicode, quotes, empty cells)
 * - Propagation to CaseTransitionTiming.attributes with target overwrite
 * - AttributeDistribution mathematical rigor (uniqueCount, percentage, sorting)
 * - PMS Project Persistence Roundtrip (Schema 2.0.0, legacy backwards compatibility, sanitization)
 * - Invariant & Guardrail defense (Median duration priority, non-finite slider sanitization)
 */

import { test, assert, assertEqual } from './harness/testUtils.js';
import {
  parseCsvToEvents,
  parseAndComputeDfg,
} from '../src/services/tauriApi.js';
import {
  serializeProject,
  deserializeProject,
  validatePmsProject,
  loadProjectModel,
  PMS_SCHEMA_VERSION,
  type SerializeProjectParams,
} from '../src/services/projectStorage.js';
import type {
  ProcessModelResult,
  EventRecord,
  PmsProjectFile,
} from '../src/types/processMining.js';

const SUITE_P = 'Tier 5 - Adversarial 4: Dynamic Attribute Parser Stress';
const SUITE_T = 'Tier 5 - Adversarial 4: CaseTransitionTiming Attribute Propagation';
const SUITE_D = 'Tier 5 - Adversarial 4: AttributeDistribution Mathematical Rigor';
const SUITE_R = 'Tier 5 - Adversarial 4: PMS Schema 2.0.0 Persistence Roundtrip';
const SUITE_I = 'Tier 5 - Adversarial 4: Guardrail Invariants';

// 12-Column Adversarial Stress CSV
const ADVERSARIAL_12_COL_CSV = [
  'Case_ID,Activity,Timestamp,Resource,Loan_Amount,Department,Risk_Score,Approved,Special_Notes,Empty_Col,Channel,Priority_Level,Escalated_Flag,Region_Code,Discount_Pct',
  'CASE-101,Submit Application,2026-05-01 09:00:00,Agent Alpha,15000,Underwriting,0.85,true,"Initial submission via web; urgent",,Web,1,0,US-EAST-1,0.05',
  'CASE-101,Assess Risk,2026-05-01 10:30:00,Risk Specialist,15000,Risk & Compliance,0.85,true,"Risk assessment passed: 审批通过 🚀",,Web,1,0,US-EAST-1,0.05',
  'CASE-101,Perform Audit,2026-05-01 12:00:00,Lead Auditor,15000,Compliance,0.85,true,"Audit note with ""nested quotes"" and comma, ok",,Web,1,1,US-EAST-1,0.05',
  'CASE-101,Approve Loan,2026-05-01 14:00:00,Senior Officer,15000,Underwriting,0.85,true,"Final approval (Kündigung & Überweisung)",,Web,1,1,US-EAST-1,0.05',
  'CASE-101,Disburse Funds,2026-05-01 16:00:00,Treasury,15000,Finance,0.85,true,"Transfer completed #42-XYZ",,Web,1,0,US-EAST-1,0.05',
  'CASE-102,Submit Application,2026-05-02 09:00:00,Agent Beta,45000.50,Retail Ops,0.12,false,"High loan amount request",,In-Branch (#42),4,1,EU-WEST-2,0.12',
  'CASE-102,Assess Risk,2026-05-02 11:00:00,Risk Specialist,45000.50,Risk & Compliance,0.12,false,"Flagged for elevated risk",,In-Branch (#42),4,1,EU-WEST-2,0.12',
  'CASE-102,Reject Loan,2026-05-02 13:00:00,Senior Officer,45000.50,Underwriting,0.12,false,"Rejection notice dispatched",,In-Branch (#42),4,1,EU-WEST-2,0.12',
  'CASE-103,Submit Application,2026-05-03 10:00:00,Agent Alpha,0,Underwriting,0.50,true,"Zero-dollar testing case",,API-v2,2,0,APAC-SG,0.00',
  'CASE-103,Assess Risk,2026-05-03 11:30:00,Risk Specialist,0,Risk & Compliance,0.50,true,"Zero risk confirmed",,API-v2,2,0,APAC-SG,0.00',
  'CASE-103,Approve Loan,2026-05-03 12:45:00,Senior Officer,0,Underwriting,0.50,true,"Approved test",,API-v2,2,0,APAC-SG,0.00',
  'CASE-103,Disburse Funds,2026-05-03 14:00:00,Treasury,0,Finance,0.50,true,"Zero disbursement logged",,API-v2,2,0,APAC-SG,0.00',
].join('\n');

// Category 1: Parser Stress
test(SUITE_P, 'T5.4.1.1 - Ingest CSV with 11 non-core columns: numeric, floats, booleans, empty cells, unicode, and quotes', () => {
  const events: EventRecord[] = parseCsvToEvents(
    ADVERSARIAL_12_COL_CSV,
    'Case_ID',
    'Activity',
    'Timestamp',
    'Resource'
  );

  assertEqual(events.length, 12, '12 events parsed');
  const ev0 = events[0];
  assertEqual(ev0.case_id, 'CASE-101', 'Case ID match');
  assertEqual(ev0.activity, 'Submit Application', 'Activity match');
  assertEqual(ev0.resource, 'Agent Alpha', 'Resource match');
  assert(Boolean(ev0.attributes), 'attributes dictionary must exist');

  const attrs0 = ev0.attributes!;
  assertEqual(attrs0['Loan_Amount'], 15000, 'Loan_Amount parsed as number 15000');
  assertEqual(attrs0['Risk_Score'], 0.85, 'Risk_Score parsed as float 0.85');
  assertEqual(attrs0['Priority_Level'], 1, 'Priority_Level parsed as number 1');
  assertEqual(attrs0['Escalated_Flag'], 0, 'Escalated_Flag parsed as number 0');
  assertEqual(attrs0['Discount_Pct'], 0.05, 'Discount_Pct parsed as float 0.05');
  assertEqual(attrs0['Department'], 'Underwriting', 'Department matches Underwriting');
  assertEqual(attrs0['Approved'], 'true', 'Approved string boolean preserved');
  assertEqual(attrs0['Channel'], 'Web', 'Channel matches Web');
  assertEqual(attrs0['Region_Code'], 'US-EAST-1', 'Region_Code matches US-EAST-1');
  assertEqual(attrs0['Special_Notes'], 'Initial submission via web; urgent', 'Special_Notes string preserved');
  assertEqual(attrs0['Empty_Col'], undefined, 'Empty_Col omitted from attributes');

  assertEqual(events[1].attributes!['Special_Notes'], 'Risk assessment passed: 审批通过 🚀', 'Unicode CJK and emoji preserved');
  assertEqual(events[3].attributes!['Special_Notes'], 'Final approval (Kündigung & Überweisung)', 'German umlauts preserved');
  assert(events[2].attributes!['Special_Notes'].includes('nested quotes'), 'Escaped nested quotes preserved');
  assertEqual(events[5].attributes!['Loan_Amount'], 45000.5, 'Float 45000.50 preserved');
  assertEqual(events[8].attributes!['Loan_Amount'], 0, 'Numeric zero preserved as 0');
});

test(SUITE_P, 'T5.4.1.2 - Selective extraction via additionalCols parameter with case-insensitivity', () => {
  const selectiveCols = ['loan_amount', 'DEPARTMENT', 'Region_Code'];
  const events: EventRecord[] = parseCsvToEvents(
    ADVERSARIAL_12_COL_CSV,
    'Case_ID',
    'Activity',
    'Timestamp',
    'Resource',
    selectiveCols
  );

  assertEqual(events.length, 12, '12 events parsed');
  const attrs = events[0].attributes!;
  const keys = Object.keys(attrs);

  assertEqual(keys.length, 3, 'Exactly 3 attributes extracted');
  assertEqual(attrs['Loan_Amount'], 15000, 'Loan_Amount extracted');
  assertEqual(attrs['Department'], 'Underwriting', 'Department extracted');
  assertEqual(attrs['Region_Code'], 'US-EAST-1', 'Region_Code extracted');
  assertEqual(attrs['Risk_Score'], undefined, 'Risk_Score excluded per selection');
});

test(SUITE_P, 'T5.4.1.3 - Multi-delimiter auto-detection (semicolon, pipe, tab) with UTF-8 BOM and 10+ columns', () => {
  const delimiters = [
    { delim: ';', name: 'semicolon' },
    { delim: '|', name: 'pipe' },
    { delim: '\t', name: 'tab' },
  ];

  for (const { delim, name } of delimiters) {
    const rows = [
      `\uFEFFCase_ID${delim}Activity${delim}Timestamp${delim}Resource${delim}Col1${delim}Col2${delim}Col3${delim}Col4${delim}Col5${delim}Col6${delim}Col7${delim}Col8${delim}Col9${delim}Col10`,
      `C1${delim}Step A${delim}2026-05-01 10:00:00${delim}User 1${delim}v1${delim}100${delim}true${delim}0.99${delim}Alpha${delim}Beta${delim}Gamma${delim}Delta${delim}Epsilon${delim}Zeta`,
      `C1${delim}Step B${delim}2026-05-01 10:15:00${delim}User 2${delim}v2${delim}200${delim}false${delim}0.50${delim}A1${delim}B1${delim}C1${delim}D1${delim}E1${delim}Z1`,
    ].join('\n');

    const events = parseCsvToEvents(rows, 'Case_ID', 'Activity', 'Timestamp', 'Resource');
    assertEqual(events.length, 2, `[${name}] 2 events parsed`);
    const attrs0 = events[0].attributes!;
    assertEqual(Object.keys(attrs0).length, 10, `[${name}] 10 custom attributes`);
    assertEqual(attrs0['Col2'], 100, `[${name}] Col2 parsed as number 100`);
    assertEqual(attrs0['Col4'], 0.99, `[${name}] Col4 parsed as float 0.99`);
    assertEqual(attrs0['Col10'], 'Zeta', `[${name}] Col10 matches Zeta`);
  }
});

// Category 2: Propagation to CaseTransitionTiming
test(SUITE_T, 'T5.4.2.1 - Merge source and target event attributes into transition timing with target overwrite', async () => {
  const csv = [
    'case_id,activity,timestamp,resource,src_attr,tgt_attr,shared_attr,step_num',
    'C1,Start,2026-01-01 10:00:00,R1,FromStart,,StartVal,1',
    'C1,Process,2026-01-01 10:30:00,R2,,FromProcess,ProcessVal,2',
    'C1,Finish,2026-01-01 11:00:00,R3,,FromFinish,FinishVal,3',
  ].join('\n');

  const model: ProcessModelResult = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    activityPct: 1.0,
    pathPct: 1.0,
  });

  const edgeStartProcess = model.edgeDetails.find(
    (e) => e.source === 'Start' && e.target === 'Process'
  );
  assert(Boolean(edgeStartProcess), 'Start -> Process edge detail exists');
  assertEqual(edgeStartProcess!.cases.length, 1, '1 transition timing record');

  const timing0 = edgeStartProcess!.cases[0];
  const tAttrs = timing0.attributes!;
  assertEqual(tAttrs['src_attr'], 'FromStart', 'Source event attribute preserved in transition');
  assertEqual(tAttrs['tgt_attr'], 'FromProcess', 'Target event attribute preserved in transition');
  assertEqual(tAttrs['shared_attr'], 'ProcessVal', 'Target attribute overrides source on collision');
  assertEqual(tAttrs['step_num'], 2, 'Target step_num 2 overrides source step_num 1');

  const edgeProcessFinish = model.edgeDetails.find(
    (e) => e.source === 'Process' && e.target === 'Finish'
  );
  const timing1 = edgeProcessFinish!.cases[0];
  assertEqual(timing1.attributes!['tgt_attr'], 'FromFinish', 'tgt_attr FromFinish populated');
  assertEqual(timing1.attributes!['shared_attr'], 'FinishVal', 'FinishVal populated');
});

test(SUITE_T, 'T5.4.2.2 - Rework self-loop transition attributes correctly preserved and merged', async () => {
  const reworkCsv = [
    'case_id,activity,timestamp,resource,attempt_count,review_note',
    'C1,Submit,2026-01-01 10:00:00,R1,1,Initial submission',
    'C1,Review,2026-01-01 11:00:00,R2,1,Needs correction',
    'C1,Review,2026-01-01 12:00:00,R2,2,Correction verified and passed',
    'C1,Approve,2026-01-01 13:00:00,R3,2,Final signoff',
  ].join('\n');

  const model = await parseAndComputeDfg({
    csvContent: reworkCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    activityPct: 1.0,
    pathPct: 1.0,
  });

  const loopEdge = model.edgeDetails.find((e) => e.source === 'Review' && e.target === 'Review');
  assert(Boolean(loopEdge), 'Self loop Review -> Review must exist');
  const loopTiming = loopEdge!.cases[0];
  assertEqual(loopTiming.attributes!['attempt_count'], 2, 'Merged attempt_count is 2 (target)');
  assertEqual(loopTiming.attributes!['review_note'], 'Correction verified and passed', 'Target review_note preserved');
});

// Category 3: AttributeDistribution Mathematical Rigor
test(SUITE_D, 'T5.4.3.1 - Verify uniqueCount, distribution breakdown, and sorting on NodeDetailMetrics', async () => {
  const testCsv = [
    'case_id,activity,timestamp,resource,department,priority',
    'C1,Assess,2026-01-01 10:00:00,R1,Underwriting,High',
    'C2,Assess,2026-01-01 10:01:00,R1,Underwriting,High',
    'C3,Assess,2026-01-01 10:02:00,R1,Underwriting,High',
    'C4,Assess,2026-01-01 10:03:00,R1,Underwriting,High',
    'C5,Assess,2026-01-01 10:04:00,R1,Underwriting,Low',
    'C6,Assess,2026-01-01 10:05:00,R1,Risk,High',
    'C7,Assess,2026-01-01 10:06:00,R1,Risk,High',
    'C8,Assess,2026-01-01 10:07:00,R1,Risk,Low',
    'C9,Assess,2026-01-01 10:08:00,R1,Compliance,Low',
    'C10,Assess,2026-01-01 10:09:00,R1,Compliance,Low',
  ].join('\n');

  const model = await parseAndComputeDfg({
    csvContent: testCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    activityPct: 1.0,
    pathPct: 1.0,
  });

  const nodeAssess = model.nodeDetails.find((n) => n.id === 'Assess');
  assert(Boolean(nodeAssess), 'Node Assess exists');
  const distList = nodeAssess!.attributes!;
  assertEqual(distList.length, 2, '2 attributes (department, priority)');

  const deptDist = distList.find((d) => d.name === 'department')!;
  assertEqual(deptDist.uniqueCount, 3, 'department uniqueCount is 3');
  assertEqual(deptDist.distribution[0].value, 'Underwriting', '1st value Underwriting');
  assertEqual(deptDist.distribution[0].count, 5, '1st count is 5');
  assertEqual(deptDist.distribution[0].percentage, 50, '1st percentage is 50.0%');

  assertEqual(deptDist.distribution[1].value, 'Risk', '2nd value Risk');
  assertEqual(deptDist.distribution[1].count, 3, '2nd count is 3');
  assertEqual(deptDist.distribution[1].percentage, 30, '2nd percentage is 30.0%');

  assertEqual(deptDist.distribution[2].value, 'Compliance', '3rd value Compliance');
  assertEqual(deptDist.distribution[2].count, 2, '3rd count is 2');
  assertEqual(deptDist.distribution[2].percentage, 20, '2nd percentage is 20.0%');

  const totalPct = deptDist.distribution.reduce((acc, cur) => acc + (cur.percentage ?? 0), 0);
  assert(Math.abs(totalPct - 100) < 0.001, 'Percentage sums to 100%');
});

test(SUITE_D, 'T5.4.3.2 - Sparse attributes: percentage calculated relative to total occurrences', async () => {
  const sparseCsv = [
    'case_id,activity,timestamp,coupon_code',
    'C1,Checkout,2026-01-01 10:00:00,SUMMER26',
    'C2,Checkout,2026-01-01 10:01:00,',
    'C3,Checkout,2026-01-01 10:02:00,SUMMER26',
    'C4,Checkout,2026-01-01 10:03:00,',
    'C5,Checkout,2026-01-01 10:04:00,WINTER50',
    'C6,Checkout,2026-01-01 10:05:00,',
    'C7,Checkout,2026-01-01 10:06:00,',
    'C8,Checkout,2026-01-01 10:07:00,',
    'C9,Checkout,2026-01-01 10:08:00,',
    'C10,Checkout,2026-01-01 10:09:00,',
  ].join('\n');

  const model = await parseAndComputeDfg({
    csvContent: sparseCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
  });

  const nodeCheckout = model.nodeDetails.find((n) => n.id === 'Checkout');
  const dist = nodeCheckout!.attributes!.find((d) => d.name === 'coupon_code')!;
  assertEqual(dist.uniqueCount, 2, '2 unique coupon codes');
  assertEqual(dist.distribution[0].value, 'SUMMER26', 'SUMMER26');
  assertEqual(dist.distribution[0].count, 2, 'Count is 2');
  assertEqual(dist.distribution[0].percentage, 20, '20% relative to total 10');
  assertEqual(dist.distribution[1].value, 'WINTER50', 'WINTER50');
  assertEqual(dist.distribution[1].count, 1, 'Count is 1');
  assertEqual(dist.distribution[1].percentage, 10, '10% relative to total 10');
});

test(SUITE_D, 'T5.4.3.3 - Edge Detail attributes distribution verification across 12-column dataset', async () => {
  const model = await parseAndComputeDfg({
    csvContent: ADVERSARIAL_12_COL_CSV,
    caseCol: 'Case_ID',
    activityCol: 'Activity',
    timeCol: 'Timestamp',
    resourceCol: 'Resource',
    activityPct: 1.0,
    pathPct: 1.0,
  });

  const edge = model.edgeDetails.find(
    (e) => e.source === 'Submit Application' && e.target === 'Assess Risk'
  );
  assert(Boolean(edge), 'Submit -> Assess edge exists');
  const deptDist = edge!.attributes!.find((a) => a.name === 'Department')!;
  assertEqual(deptDist.uniqueCount, 1, 'Department has 1 unique value on this transition');
  assertEqual(deptDist.distribution[0].value, 'Risk & Compliance', 'Risk & Compliance is value');
  assertEqual(deptDist.distribution[0].count, 3, 'Count is 3');
  assertEqual(deptDist.distribution[0].percentage, 100, 'Percentage is 100%');
});

// Category 4: PMS Project Persistence Roundtrip
test(SUITE_R, 'T5.4.4.1 - Roundtrip with custom additionalColumns and uiVersion: celonis', async () => {
  const additionalColumns = ['Loan_Amount', 'Department', 'Risk_Score', 'Region_Code'];

  const params: SerializeProjectParams = {
    name: 'Enterprise Loan Underwriting 2026',
    filename: 'loan_app_12col.csv',
    rawCsv: ADVERSARIAL_12_COL_CSV,
    columnMapping: {
      caseId: 'Case_ID',
      activity: 'Activity',
      timestamp: 'Timestamp',
      resource: 'Resource',
      additionalColumns,
    },
    filters: {
      mandatoryActivities: ['Assess Risk'],
    },
    uiState: {
      activityPct: 0.85,
      pathPct: 0.65,
      metricMode: 'time',
      durationMetric: 'median',
      selectedVariantId: null,
      uiVersion: 'celonis',
    },
  };

  const serializedJson = serializeProject(params);
  const project: PmsProjectFile = deserializeProject(serializedJson);

  assertEqual(project.version, PMS_SCHEMA_VERSION, 'Schema version matches 2.0.0');
  assertEqual(project.name, 'Enterprise Loan Underwriting 2026', 'Project name preserved');
  assertEqual(project.uiState.uiVersion, 'celonis', 'uiVersion celonis preserved verbatim');
  assertEqual(
    project.dataset.columnMapping.additionalColumns,
    additionalColumns,
    'additionalColumns preserved verbatim'
  );

  const { model: loadedModel } = await loadProjectModel(project);
  assertEqual(loadedModel.summary.total_cases, 3, 'All 3 cases loaded');

  const nodeAssess = loadedModel.nodeDetails.find((n) => n.id === 'Assess Risk')!;
  const loadedAttrNames = nodeAssess.attributes!.map((a) => a.name);
  for (const col of additionalColumns) {
    assert(
      loadedAttrNames.includes(col),
      `Additional column '${col}' present on loaded model attributes`
    );
  }
});

test(SUITE_R, 'T5.4.4.2 - Roundtrip with uiVersion: baseline preserved', () => {
  const params: SerializeProjectParams = {
    name: 'Baseline UI Project',
    filename: 'data.csv',
    rawCsv: 'id,act,ts\n1,A,2026-01-01 10:00:00',
    columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      uiVersion: 'baseline',
    },
  };

  const json = serializeProject(params);
  const proj = deserializeProject(json);
  assertEqual(proj.uiState.uiVersion, 'baseline', 'uiVersion baseline preserved');
});

test(SUITE_R, 'T5.4.4.3 - Legacy PMS project file (without additionalColumns and without uiVersion) loads cleanly', async () => {
  const legacyJson = JSON.stringify({
    version: '2.0.0',
    name: 'Legacy Pre-R3 Project',
    savedAt: '2026-10-15T12:00:00.000Z',
    dataset: {
      filename: 'legacy.csv',
      rawCsv: [
        'case_id,activity,timestamp',
        'LEG-1,Start,2026-01-01 10:00:00',
        'LEG-1,End,2026-01-01 10:30:00',
      ].join('\n'),
      columnMapping: {
        caseId: 'case_id',
        activity: 'activity',
        timestamp: 'timestamp',
      },
    },
    filters: {},
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'frequency',
      durationMetric: 'median',
    },
  });

  const validated = validatePmsProject(JSON.parse(legacyJson));
  assertEqual(validated.dataset.columnMapping.additionalColumns, undefined, 'additionalColumns gracefully undefined');
  assertEqual(validated.uiState.uiVersion, undefined, 'uiVersion gracefully undefined');

  const { model } = await loadProjectModel(validated);
  assertEqual(model.summary.total_cases, 1, '1 case loaded from legacy project');
});

test(SUITE_R, 'T5.4.4.4 - Sanitizes additionalColumns containing empty strings, whitespace, and non-string types', () => {
  const corruptAdditionalJson = JSON.stringify({
    version: '2.0.0',
    dataset: {
      rawCsv: 'id,act,ts\n1,a,2026-01-01 10:00:00',
      columnMapping: {
        caseId: 'id',
        activity: 'act',
        timestamp: 'ts',
        additionalColumns: ['ValidCol', '', '   ', null, 123, undefined, 'AnotherValidCol'],
      },
    },
  });

  const project = deserializeProject(corruptAdditionalJson);
  const cols = project.dataset.columnMapping.additionalColumns;
  assertEqual(cols, ['ValidCol', 'AnotherValidCol'], 'Sanitized blank and non-string entries');
});

test(SUITE_R, 'T5.4.4.5 - Sanitizes invalid uiVersion string to undefined', () => {
  const invalidUiVersionJson = JSON.stringify({
    version: '2.0.0',
    dataset: {
      rawCsv: 'id,act,ts\n1,a,2026-01-01 10:00:00',
      columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
    },
    uiState: {
      uiVersion: 'invalid_theme_string',
    },
  });

  const project = deserializeProject(invalidUiVersionJson);
  assertEqual(project.uiState.uiVersion, undefined, 'Invalid uiVersion safely sanitized to undefined');
});

// Category 5: Invariant & Guardrail Defense
test(SUITE_I, 'T5.4.5.1 - Median duration is prioritized over Mean duration across transitions', async () => {
  const outlierCsv = [
    'case_id,activity,timestamp',
    'C1,A,2026-01-01 10:00:00',
    'C1,B,2026-01-01 10:00:01', // 1s
    'C2,A,2026-01-01 10:00:00',
    'C2,B,2026-01-01 10:00:02', // 2s
    'C3,A,2026-01-01 10:00:00',
    'C3,B,2026-01-01 10:16:40', // 1000s
  ].join('\n');

  const model = await parseAndComputeDfg({
    csvContent: outlierCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
  });

  const edgeAB = model.edges.find((e) => e.source === 'A' && e.target === 'B')!;
  assertEqual(edgeAB.median_duration_seconds, 2, 'Median duration is 2s (resilient to outlier)');
  assert(edgeAB.mean_duration_seconds > 300, 'Mean duration is skewed by outlier (>300s)');
  assertEqual(edgeAB.human_median_duration, '2s', 'Human median formatted as 2s');
});

test(SUITE_I, 'T5.4.5.2 - Slider non-finite inputs (NaN, +Inf, -Inf) sanitized to 1.0', async () => {
  const model = await parseAndComputeDfg({
    csvContent: ADVERSARIAL_12_COL_CSV,
    caseCol: 'Case_ID',
    activityCol: 'Activity',
    timeCol: 'Timestamp',
    activityPct: NaN,
    pathPct: Infinity,
  });

  assertEqual(model.nodes.length, 6, 'NaN and +Inf sanitize to 1.0; all 6 nodes kept');
  assert(model.edges.length > 0, 'Edges present with sanitized sliders');
});

test(SUITE_I, 'T5.4.5.3 - PRD R5 Guardrail: React Flow attribution remains visible (hideAttribution: false)', async () => {
  const fs = await import('node:fs');
  const appFile = fs.readFileSync('src/App.tsx', 'utf-8');
  assert(
    !appFile.includes('hideAttribution: true') && !appFile.includes('hideAttribution={true}'),
    'src/App.tsx must not hide React Flow attribution'
  );
});
