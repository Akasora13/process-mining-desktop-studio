/**
 * Process Mining Desktop Studio — Adversarial Stress Harness for Dynamic Attributes & Persistence (R3)
 * Challenger: challenger_m1_rev_2
 *
 * Verifies:
 * 1. Dynamic Attribute Parser Stress:
 *    - Ingest CSV data with 12+ arbitrary columns (mixed numeric, strings, booleans, empty cells, special characters, unicode, quotes).
 *    - Verify all extra attributes are preserved on EventRecord.attributes and merged into CaseTransitionTiming.attributes.
 *    - Verify AttributeDistribution computes accurate unique counts, percentage distributions, and deterministic sorting.
 * 2. PMS Project Persistence Roundtrip:
 *    - Create a project file with custom additionalColumns: ['Role', 'Department', 'Loan Amount'] and uiVersion: 'celonis'.
 *    - Serialize via serializeProject and deserialize via validatePmsProject / deserializeProject.
 *    - Verify 100% data fidelity with 0 lost attributes or dropped columns under schema 2.0.0.
 *    - Verify legacy project files without additionalColumns load cleanly without crashes.
 * 3. Invariant Enforcement:
 *    - Median duration prioritization, NaN/Inf slider clamping, and React Flow attribution guardrails.
 */

import {
  parseCsvToEvents,
  buildProcessModel,
  parseAndComputeDfg,
} from '../src/services/tauriApi';
import {
  serializeProject,
  deserializeProject,
  validatePmsProject,
  loadProjectModel,
  PMS_SCHEMA_VERSION,
  type SerializeProjectParams,
} from '../src/services/projectStorage';
import type {
  ProcessModelResult,
  EventRecord,
  PmsProjectFile,
} from '../src/types/processMining';

// ANSI terminal colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failureDetails: string[] = [];

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${msg}: Expected ${e}, but got ${a}`);
  }
}

async function runTest(category: string, name: string, fn: () => void | Promise<void>) {
  totalTests++;
  const start = performance.now();
  try {
    await fn();
    const duration = (performance.now() - start).toFixed(2);
    console.log(`  ${GREEN}✓${RESET} [${category}] ${name} (${duration}ms)`);
    passedTests++;
  } catch (err: any) {
    const duration = (performance.now() - start).toFixed(2);
    console.log(`  ${RED}✗${RESET} [${category}] ${name} (${duration}ms)`);
    console.log(`    ${RED}Error: ${err.message}${RESET}`);
    failedTests++;
    failureDetails.push(`[${category}] ${name}: ${err.stack || err.message}`);
  }
}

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

async function main() {
  console.log(`\n${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}${CYAN}   CHALLENGER 2: DYNAMIC ATTRIBUTES & PERSISTENCE ADVERSARIAL HARNESS  ${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}\n`);

  // =========================================================================
  // CATEGORY 1: DYNAMIC ATTRIBUTE PARSER STRESS (10+ COLUMNS)
  // =========================================================================
  console.log(`${BOLD}--- [Category 1: Dynamic Attribute Parser Stress (10+ Columns)] ---${RESET}`);

  await runTest(
    'Parser',
    'Ingest CSV with 11 non-core columns: numeric, floats, booleans, empty cells, unicode, and quotes',
    () => {
      const events: EventRecord[] = parseCsvToEvents(
        ADVERSARIAL_12_COL_CSV,
        'Case_ID',
        'Activity',
        'Timestamp',
        'Resource'
      );

      assert(events.length === 12, `Expected 12 events, got ${events.length}`);

      // Verify CASE-101 event 0
      const ev0 = events[0];
      assert(ev0.case_id === 'CASE-101', 'Case ID match');
      assert(ev0.activity === 'Submit Application', 'Activity match');
      assert(ev0.resource === 'Agent Alpha', 'Resource match');
      assert(Boolean(ev0.attributes), 'attributes dictionary must exist on EventRecord');

      const attrs0 = ev0.attributes!;
      // Verify numeric parsing
      assert(attrs0['Loan_Amount'] === 15000, `Loan_Amount parsed as number 15000, got ${attrs0['Loan_Amount']}`);
      assert(typeof attrs0['Loan_Amount'] === 'number', 'Loan_Amount type is number');
      assert(attrs0['Risk_Score'] === 0.85, `Risk_Score parsed as float 0.85, got ${attrs0['Risk_Score']}`);
      assert(typeof attrs0['Risk_Score'] === 'number', 'Risk_Score type is number');
      assert(attrs0['Priority_Level'] === 1, 'Priority_Level parsed as number 1');
      assert(attrs0['Escalated_Flag'] === 0, 'Escalated_Flag parsed as number 0');
      assert(attrs0['Discount_Pct'] === 0.05, 'Discount_Pct parsed as float 0.05');

      // Verify string attributes
      assert(attrs0['Department'] === 'Underwriting', 'Department matches Underwriting');
      assert(attrs0['Approved'] === 'true', 'Approved string boolean preserved');
      assert(attrs0['Channel'] === 'Web', 'Channel matches Web');
      assert(attrs0['Region_Code'] === 'US-EAST-1', 'Region_Code matches US-EAST-1');
      assert(
        attrs0['Special_Notes'] === 'Initial submission via web; urgent',
        'Special_Notes string with semicolon preserved'
      );

      // Verify empty cell behavior: Empty_Col should not clutter the attributes map
      assert(attrs0['Empty_Col'] === undefined, 'Empty_Col cell is omitted from attributes');

      // Verify Unicode string in CASE-101 event 1: '审批通过 🚀'
      const ev1 = events[1];
      assert(
        ev1.attributes!['Special_Notes'] === 'Risk assessment passed: 审批通过 🚀',
        'Unicode CJK characters and emoji preserved verbatim'
      );

      // Verify German umlauts in CASE-101 event 3: 'Kündigung & Überweisung'
      const ev3 = events[3];
      assert(
        ev3.attributes!['Special_Notes'] === 'Final approval (Kündigung & Überweisung)',
        'Accented German characters preserved'
      );

      // Verify escaped RFC-4180 quotes in CASE-101 event 2
      const ev2 = events[2];
      assert(
        ev2.attributes!['Special_Notes'].includes('nested quotes'),
        'Escaped nested quotes preserved'
      );

      // Verify float and zero in CASE-102 and CASE-103
      const evCase102 = events[5];
      assert(evCase102.attributes!['Loan_Amount'] === 45000.5, 'Float 45000.50 preserved as number');
      const evCase103 = events[8];
      assert(evCase103.attributes!['Loan_Amount'] === 0, 'Numeric zero preserved as 0, not omitted');
    }
  );

  await runTest(
    'Parser',
    'Selective extraction via additionalCols parameter with case-insensitivity',
    () => {
      const selectiveCols = ['loan_amount', 'DEPARTMENT', 'Region_Code'];
      const events: EventRecord[] = parseCsvToEvents(
        ADVERSARIAL_12_COL_CSV,
        'Case_ID',
        'Activity',
        'Timestamp',
        'Resource',
        selectiveCols
      );

      assert(events.length === 12, '12 events parsed');
      const attrs = events[0].attributes!;
      const keys = Object.keys(attrs);

      assert(keys.length === 3, `Expected exactly 3 attributes, got ${keys.length}: ${keys.join(', ')}`);
      assert(attrs['Loan_Amount'] === 15000, 'Loan_Amount extracted');
      assert(attrs['Department'] === 'Underwriting', 'Department extracted');
      assert(attrs['Region_Code'] === 'US-EAST-1', 'Region_Code extracted');
      assert(attrs['Risk_Score'] === undefined, 'Risk_Score excluded per selection');
      assert(attrs['Approved'] === undefined, 'Approved excluded per selection');
    }
  );

  await runTest(
    'Parser',
    'Multi-delimiter auto-detection (semicolon, pipe, tab) with UTF-8 BOM and 10+ columns',
    () => {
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
        assert(events.length === 2, `[${name}] Expected 2 events, got ${events.length}`);
        const attrs0 = events[0].attributes!;
        assert(Object.keys(attrs0).length === 10, `[${name}] Expected 10 custom attributes, got ${Object.keys(attrs0).length}`);
        assert(attrs0['Col2'] === 100, `[${name}] Col2 parsed as number 100`);
        assert(attrs0['Col4'] === 0.99, `[${name}] Col4 parsed as float 0.99`);
        assert(attrs0['Col10'] === 'Zeta', `[${name}] Col10 matches Zeta`);
      }
    }
  );

  // =========================================================================
  // CATEGORY 2: PROPAGATION TO CASETRANSITIONTIMING.ATTRIBUTES
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 2: Propagation to CaseTransitionTiming.attributes] ---${RESET}`);

  await runTest(
    'Propagation',
    'Merge source and target event attributes into transition timing with target overwrite',
    async () => {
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

      // Find edge Start -> Process
      const edgeStartProcess = model.edgeDetails.find(
        (e) => e.source === 'Start' && e.target === 'Process'
      );
      assert(Boolean(edgeStartProcess), 'Start -> Process edge detail exists');
      assert(edgeStartProcess!.cases.length === 1, '1 transition timing record');

      const timing0 = edgeStartProcess!.cases[0];
      assert(Boolean(timing0.attributes), 'Transition timing must contain attributes map');
      const tAttrs = timing0.attributes!;

      // Verify merged attributes
      assert(tAttrs['src_attr'] === 'FromStart', 'Source event attribute preserved in transition');
      assert(tAttrs['tgt_attr'] === 'FromProcess', 'Target event attribute preserved in transition');
      // Target event shared_attr must override source event shared_attr
      assert(tAttrs['shared_attr'] === 'ProcessVal', 'Target event attribute overrides source attribute on collision');
      assert(tAttrs['step_num'] === 2, 'Target step_num 2 overrides source step_num 1');

      // Find edge Process -> Finish
      const edgeProcessFinish = model.edgeDetails.find(
        (e) => e.source === 'Process' && e.target === 'Finish'
      );
      assert(Boolean(edgeProcessFinish), 'Process -> Finish edge exists');
      const timing1 = edgeProcessFinish!.cases[0];
      const tAttrs1 = timing1.attributes!;
      assert(tAttrs1['tgt_attr'] === 'FromFinish', 'tgt_attr FromFinish populated');
      assert(tAttrs1['shared_attr'] === 'FinishVal', 'FinishVal populated');
    }
  );

  await runTest(
    'Propagation',
    'Rework self-loop transition attributes correctly preserved and merged',
    async () => {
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

      // Self-loop Review -> Review
      const loopEdge = model.edgeDetails.find((e) => e.source === 'Review' && e.target === 'Review');
      assert(Boolean(loopEdge), 'Self loop Review -> Review must exist');
      assert(loopEdge!.cases.length === 1, '1 self-loop transition timing');

      const loopTiming = loopEdge!.cases[0];
      assert(loopTiming.attributes!['attempt_count'] === 2, 'Merged attempt_count is 2 (target)');
      assert(
        loopTiming.attributes!['review_note'] === 'Correction verified and passed',
        'Merged review_note is target verified note'
      );
    }
  );

  // =========================================================================
  // CATEGORY 3: ATTRIBUTEDISTRIBUTION RIGOR (NODE & EDGE DETAILS)
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 3: AttributeDistribution Mathematical Rigor] ---${RESET}`);

  await runTest(
    'Distribution',
    'Verify uniqueCount, distribution breakdown, and sorting on NodeDetailMetrics',
    async () => {
      // Create 10 events for activity 'Assess' with controlled distribution:
      // Department: Underwriting (5), Risk (3), Compliance (2) -> 3 unique
      // Priority: High (6), Low (4) -> 2 unique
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
      assert(Boolean(nodeAssess), 'Node Assess exists in nodeDetails');
      assert(Boolean(nodeAssess!.attributes), 'nodeAssess must have attributes array');

      const distList = nodeAssess!.attributes!;
      assert(distList.length === 2, `Expected 2 attributes (department, priority), got ${distList.length}`);

      // Verify department distribution
      const deptDist = distList.find((d) => d.name === 'department');
      assert(Boolean(deptDist), 'department distribution exists');
      assertEqual(deptDist!.uniqueCount, 3, 'department uniqueCount must be 3');
      assertEqual(deptDist!.distribution.length, 3, 'distribution array length is 3');

      // Check sorting: count descending (5, 3, 2)
      assertEqual(deptDist!.distribution[0].value, 'Underwriting', '1st value Underwriting');
      assertEqual(deptDist!.distribution[0].count, 5, '1st count is 5');
      assertEqual(deptDist!.distribution[0].percentage, 50, '1st percentage is 50.0%');

      assertEqual(deptDist!.distribution[1].value, 'Risk', '2nd value Risk');
      assertEqual(deptDist!.distribution[1].count, 3, '2nd count is 3');
      assertEqual(deptDist!.distribution[1].percentage, 30, '2nd percentage is 30.0%');

      assertEqual(deptDist!.distribution[2].value, 'Compliance', '3rd value Compliance');
      assertEqual(deptDist!.distribution[2].count, 2, '3rd count is 2');
      assertEqual(deptDist!.distribution[2].percentage, 20, '3rd percentage is 20.0%');

      // Verify sum of percentages equals 100%
      const totalPct = deptDist!.distribution.reduce((acc, cur) => acc + (cur.percentage ?? 0), 0);
      assert(Math.abs(totalPct - 100) < 0.001, `Total percentage must equal 100%, got ${totalPct}`);

      // Verify priority distribution
      const prioDist = distList.find((d) => d.name === 'priority');
      assert(Boolean(prioDist), 'priority distribution exists');
      assertEqual(prioDist!.uniqueCount, 2, 'priority uniqueCount is 2');
      assertEqual(prioDist!.distribution[0].value, 'High', '1st priority High');
      assertEqual(prioDist!.distribution[0].count, 6, 'High count is 6');
      assertEqual(prioDist!.distribution[0].percentage, 60, 'High percentage is 60.0%');
      assertEqual(prioDist!.distribution[1].value, 'Low', '2nd priority Low');
      assertEqual(prioDist!.distribution[1].count, 4, 'Low count is 4');
      assertEqual(prioDist!.distribution[1].percentage, 40, 'Low percentage is 40.0%');
    }
  );

  await runTest(
    'Distribution',
    'Sparse attributes: percentage calculated relative to total occurrences',
    async () => {
      // Activity with 10 events, but custom attribute only present on 3 events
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
      assert(Boolean(nodeCheckout), 'Checkout node exists');
      const dist = nodeCheckout!.attributes!.find((d) => d.name === 'coupon_code');
      assert(Boolean(dist), 'coupon_code distribution exists');
      assertEqual(dist!.uniqueCount, 2, '2 unique coupon codes');
      assertEqual(dist!.distribution[0].value, 'SUMMER26', 'SUMMER26 count is 2');
      assertEqual(dist!.distribution[0].count, 2, 'SUMMER26 count is 2');
      // Relative to totalNodeEvents (10) -> 2/10 * 100 = 20%
      assertEqual(dist!.distribution[0].percentage, 20, '20% percentage');
      assertEqual(dist!.distribution[1].value, 'WINTER50', 'WINTER50 count is 1');
      assertEqual(dist!.distribution[1].count, 1, '1 count');
      assertEqual(dist!.distribution[1].percentage, 10, '10% percentage');
    }
  );

  await runTest(
    'Distribution',
    'Edge Detail attributes distribution verification across 12-column dataset',
    async () => {
      const model = await parseAndComputeDfg({
        csvContent: ADVERSARIAL_12_COL_CSV,
        caseCol: 'Case_ID',
        activityCol: 'Activity',
        timeCol: 'Timestamp',
        resourceCol: 'Resource',
        activityPct: 1.0,
        pathPct: 1.0,
      });

      // Edge Submit Application -> Assess Risk occurs in 3 cases (CASE-101, 102, 103)
      const edge = model.edgeDetails.find(
        (e) => e.source === 'Submit Application' && e.target === 'Assess Risk'
      );
      assert(Boolean(edge), 'Submit -> Assess edge exists');
      assert(Boolean(edge!.attributes), 'Edge must have attributes distributions');

      const deptDist = edge!.attributes!.find((a) => a.name === 'Department');
      assert(Boolean(deptDist), 'Department attribute distribution on edge exists');
      // Across the 3 cases, target event Assess Risk had departments:
      // CASE-101: Risk & Compliance
      // CASE-102: Risk & Compliance
      // CASE-103: Risk & Compliance
      // So Risk & Compliance has count 3, 100%
      assertEqual(deptDist!.uniqueCount, 1, 'Department has 1 unique value on this transition');
      assertEqual(deptDist!.distribution[0].value, 'Risk & Compliance', 'Risk & Compliance is value');
      assertEqual(deptDist!.distribution[0].count, 3, 'Count is 3');
      assertEqual(deptDist!.distribution[0].percentage, 100, 'Percentage is 100%');
    }
  );

  // =========================================================================
  // CATEGORY 4: PMS PROJECT PERSISTENCE ROUNDTRIP (SCHEMA 2.0.0)
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 4: PMS Project Persistence Roundtrip (Schema 2.0.0)] ---${RESET}`);

  await runTest(
    'Persistence',
    'Roundtrip with custom additionalColumns and uiVersion: celonis',
    async () => {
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

      // 1. Serialize
      const serializedJson = serializeProject(params);
      assert(typeof serializedJson === 'string' && serializedJson.length > 0, 'Serialized JSON is non-empty');

      // 2. Deserialize & Validate
      const project: PmsProjectFile = deserializeProject(serializedJson);

      assertEqual(project.version, PMS_SCHEMA_VERSION, 'Schema version matches 2.0.0');
      assertEqual(project.name, 'Enterprise Loan Underwriting 2026', 'Project name preserved');
      assertEqual(project.uiState.uiVersion, 'celonis', 'uiVersion celonis preserved 100% verbatim');
      assertEqual(
        project.dataset.columnMapping.additionalColumns,
        additionalColumns,
        'additionalColumns preserved 100% verbatim with 0 lost columns'
      );

      // 3. Re-instantiate model via loadProjectModel
      const { model: loadedModel } = await loadProjectModel(project);

      assert(loadedModel.summary.total_cases === 3, 'All 3 cases loaded');
      assert(loadedModel.nodes.length > 0, 'Nodes generated');
      assert(loadedModel.edges.length > 0, 'Edges generated');

      // Verify that the custom additional columns are present on loaded model
      const nodeAssess = loadedModel.nodeDetails.find((n) => n.id === 'Assess Risk');
      assert(Boolean(nodeAssess), 'Assess Risk node detail exists');
      assert(Boolean(nodeAssess!.attributes), 'Attributes exist on loaded node');

      const loadedAttrNames = nodeAssess!.attributes!.map((a) => a.name);
      for (const col of additionalColumns) {
        assert(
          loadedAttrNames.includes(col),
          `Additional column '${col}' must be present on loaded model attributes: ${loadedAttrNames.join(', ')}`
        );
      }
    }
  );

  await runTest(
    'Persistence',
    'Roundtrip with uiVersion: baseline preserved',
    () => {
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
    }
  );

  await runTest(
    'Persistence',
    'Legacy PMS project file (without additionalColumns and without uiVersion) loads cleanly',
    async () => {
      // Legacy JSON schema 2.0.0 without additionalColumns and without uiVersion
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
      assert(validated.dataset.columnMapping.additionalColumns === undefined, 'additionalColumns gracefully undefined');
      assert(validated.uiState.uiVersion === undefined, 'uiVersion gracefully undefined');

      // Load model from legacy project
      const { model } = await loadProjectModel(validated);
      assertEqual(model.summary.total_cases, 1, '1 case loaded from legacy project');
      assertEqual(model.nodes.length, 2, '2 nodes generated');
      assertEqual(model.edges.length, 1, '1 edge generated');
    }
  );

  await runTest(
    'Persistence',
    'Sanitizes additionalColumns containing empty strings, whitespace, and non-string types',
    () => {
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
      assert(Array.isArray(cols), 'additionalColumns is an array');
      assertEqual(cols, ['ValidCol', 'AnotherValidCol'], 'Sanitized blank and non-string entries');
    }
  );

  await runTest(
    'Persistence',
    'Sanitizes invalid uiVersion string to undefined',
    () => {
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
      assert(project.uiState.uiVersion === undefined, 'Invalid uiVersion safely sanitized to undefined');
    }
  );

  // =========================================================================
  // CATEGORY 5: INVARIANT & GUARDRAIL DEFENSE
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 5: Invariant & Guardrail Defense] ---${RESET}`);

  await runTest(
    'Invariants',
    'AGENTS.md Invariant: Median duration is prioritized over Mean duration across transitions',
    async () => {
      // Craft an outlier log:
      // Transition A -> B has 3 transitions: 1s, 2s, 1000s (outlier pause)
      // Median duration = 2s, Mean duration = 334.33s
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

      const edgeAB = model.edges.find((e) => e.source === 'A' && e.target === 'B');
      assert(Boolean(edgeAB), 'Edge A -> B exists');
      assertEqual(edgeAB!.median_duration_seconds, 2, 'Median duration is 2s (resilient to outlier)');
      assert(edgeAB!.mean_duration_seconds > 300, 'Mean duration is skewed by outlier (>300s)');
      assertEqual(edgeAB!.human_median_duration, '2s', 'Human median formatted as 2s');
    }
  );

  await runTest(
    'Invariants',
    'AGENTS.md Invariant: Slider non-finite inputs (NaN, +Inf, -Inf) sanitized to 1.0',
    async () => {
      const model = await parseAndComputeDfg({
        csvContent: ADVERSARIAL_12_COL_CSV,
        caseCol: 'Case_ID',
        activityCol: 'Activity',
        timeCol: 'Timestamp',
        activityPct: NaN,
        pathPct: Infinity,
      });

      // All 6 activities must be present with fallback to 1.0
      assertEqual(model.nodes.length, 6, 'NaN and +Inf sanitize to 1.0; all 6 nodes kept');
      assert(model.edges.length > 0, 'Edges present with sanitized sliders');
    }
  );

  await runTest(
    'Invariants',
    'PRD R5 Guardrail: React Flow attribution remains visible (hideAttribution: false)',
    async () => {
      // Forensically inspect React Flow components in src/
      const fs = await import('node:fs');
      const appFile = fs.readFileSync('src/App.tsx', 'utf-8');
      assert(
        !appFile.includes('hideAttribution: true') && !appFile.includes('hideAttribution={true}'),
        'src/App.tsx must not hide React Flow attribution'
      );
    }
  );

  // =========================================================================
  // EXECUTION SUMMARY
  // =========================================================================
  console.log(`\n${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}${CYAN}   CHALLENGER 2 ADVERSARIAL EXECUTION SUMMARY                           ${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`Total Adversarial Checks : ${totalTests}`);
  console.log(`Passed Checks            : ${GREEN}${passedTests}${RESET}`);
  console.log(`Failed Checks            : ${failedTests > 0 ? RED : GREEN}${failedTests}${RESET}`);

  if (failedTests > 0) {
    console.log(`\n${RED}FAILURES DETECTED:${RESET}`);
    for (const f of failureDetails) {
      console.log(`  ${RED}• ${f}${RESET}`);
    }
    process.exit(1);
  } else {
    console.log(`\n${BOLD}${GREEN}ALL EMPIRICAL ADVERSARIAL INVARIANTS & CHALLENGES PASSED PERFECTLY!${RESET}\n`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal harness error:', err);
  process.exit(1);
});
