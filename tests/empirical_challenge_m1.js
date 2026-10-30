import fs from 'node:fs';
import {
  formatDuration,
  parseFlexibleTimestamp,
  loadSampleDataset,
  parseAndComputeDfg,
} from '../src/services/tauriApi.ts';

let passedTests = 0;
let failedTests = 0;
const failures = [];

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEqual(actual, expected, message) {
  const actStr = JSON.stringify(actual);
  const expStr = JSON.stringify(expected);
  if (actStr !== expStr) {
    throw new Error(`Assertion failed: ${message}\n  Expected: ${expStr}\n  Actual:   ${actStr}`);
  }
}

function assertClose(actual, expected, tolerance = 0.001, message = '') {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`Assertion failed: ${message}\n  Expected: ${expected} ± ${tolerance}\n  Actual:   ${actual}`);
  }
}

async function test(name, fn) {
  try {
    await fn();
    console.log(`✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`✗ FAIL: ${name}`);
    console.error(`  ${err.message}`);
    failedTests++;
    failures.push({ name, error: err.message });
  }
}

console.log('====================================================');
console.log('STARTING EMPIRICAL CHALLENGE SUITE FOR MILESTONE 1');
console.log('====================================================\n');

// ----------------------------------------------------
// TEST GROUP 1: Rust Backend vs Browser Fallback Parity
// ----------------------------------------------------

await test('Parity Test 1: Default Loan Application Dataset (1.0, 1.0, None)', async () => {
  const rustJsonRaw = fs.readFileSync('src-tauri/target/rust_loan_model_default.json', 'utf8');
  const rustModel = JSON.parse(rustJsonRaw);

  const jsModel = await loadSampleDataset({ activityPct: 1.0, pathPct: 1.0, selectedVariant: null });

  // 1. Summary comparison
  assertEqual(jsModel.summary.total_cases, rustModel.summary.total_cases, 'Summary total_cases');
  assertEqual(jsModel.summary.total_events, rustModel.summary.total_events, 'Summary total_events');
  assertEqual(jsModel.summary.total_activities, rustModel.summary.total_activities, 'Summary total_activities');
  assertEqual(jsModel.summary.total_variants, rustModel.summary.total_variants, 'Summary total_variants');
  assertClose(jsModel.summary.avg_case_duration_seconds, rustModel.summary.avg_case_duration_seconds, 0.01, 'Summary avg_case_duration_seconds');
  assertEqual(jsModel.summary.human_avg_case_duration, rustModel.summary.human_avg_case_duration, 'Summary human_avg_case_duration');

  // 2. Nodes comparison
  assertEqual(jsModel.nodes.length, rustModel.nodes.length, 'Nodes length');
  for (let i = 0; i < rustModel.nodes.length; i++) {
    const rNode = rustModel.nodes[i];
    const jNode = jsModel.nodes.find(n => n.id === rNode.id);
    assert(jNode !== undefined, `Node ${rNode.id} must exist in JS model`);
    assertEqual(jNode.label, rNode.label, `Node ${rNode.id} label`);
    assertEqual(jNode.absolute_frequency, rNode.absolute_frequency, `Node ${rNode.id} absolute_frequency`);
    assertEqual(jNode.case_frequency, rNode.case_frequency, `Node ${rNode.id} case_frequency`);
    assertEqual(jNode.is_start, rNode.is_start, `Node ${rNode.id} is_start`);
    assertEqual(jNode.is_end, rNode.is_end, `Node ${rNode.id} is_end`);
  }

  // 3. Edges comparison
  assertEqual(jsModel.edges.length, rustModel.edges.length, 'Edges length');
  for (let i = 0; i < rustModel.edges.length; i++) {
    const rEdge = rustModel.edges[i];
    const jEdge = jsModel.edges.find(e => e.id === rEdge.id);
    assert(jEdge !== undefined, `Edge ${rEdge.id} must exist in JS model`);
    assertEqual(jEdge.source, rEdge.source, `Edge ${rEdge.id} source`);
    assertEqual(jEdge.target, rEdge.target, `Edge ${rEdge.id} target`);
    assertEqual(jEdge.frequency, rEdge.frequency, `Edge ${rEdge.id} frequency`);
    assertClose(jEdge.mean_duration_seconds, rEdge.mean_duration_seconds, 0.01, `Edge ${rEdge.id} mean_duration_seconds`);
    assertClose(jEdge.median_duration_seconds, rEdge.median_duration_seconds, 0.01, `Edge ${rEdge.id} median_duration_seconds`);
    assertEqual(jEdge.human_mean_duration, rEdge.human_mean_duration, `Edge ${rEdge.id} human_mean_duration`);
    assertEqual(jEdge.human_median_duration, rEdge.human_median_duration, `Edge ${rEdge.id} human_median_duration`);
  }

  // 4. Variants comparison
  assertEqual(jsModel.variants.length, rustModel.variants.length, 'Variants length');
  for (let i = 0; i < rustModel.variants.length; i++) {
    const rVar = rustModel.variants[i];
    const jVar = jsModel.variants.find(v => v.id === rVar.id);
    assert(jVar !== undefined, `Variant ${rVar.id} must exist in JS model`);
    assertEqual(jVar.activities, rVar.activities, `Variant ${rVar.id} activities`);
    assertEqual(jVar.case_count, rVar.case_count, `Variant ${rVar.id} case_count`);
    assertClose(jVar.percentage, rVar.percentage, 0.01, `Variant ${rVar.id} percentage`);
    assertEqual(jVar.sample_case_ids, rVar.sample_case_ids, `Variant ${rVar.id} sample_case_ids`);
    assertClose(jVar.avg_case_duration_seconds, rVar.avg_case_duration_seconds, 0.01, `Variant ${rVar.id} avg_case_duration_seconds`);
    assertEqual(jVar.human_avg_case_duration, rVar.human_avg_case_duration, `Variant ${rVar.id} human_avg_case_duration`);
  }
});

await test('Parity Test 2: 50% Thresholds Filtering Parity (0.5 act, 0.5 path)', async () => {
  const rustJsonRaw = fs.readFileSync('src-tauri/target/rust_loan_model_50pct.json', 'utf8');
  const rustModel = JSON.parse(rustJsonRaw);

  const jsModel = await loadSampleDataset({ activityPct: 0.5, pathPct: 0.5, selectedVariant: null });

  assertEqual(jsModel.nodes.length, rustModel.nodes.length, 'Filtered nodes count');
  assertEqual(jsModel.edges.length, rustModel.edges.length, 'Filtered edges count');

  const rustNodeIds = rustModel.nodes.map(n => n.id);
  const jsNodeIds = jsModel.nodes.map(n => n.id);
  assertEqual(jsNodeIds, rustNodeIds, 'Filtered node IDs in exact priority order');

  const rustEdgeIds = rustModel.edges.map(e => e.id);
  const jsEdgeIds = jsModel.edges.map(e => e.id);
  assertEqual(jsEdgeIds, rustEdgeIds, 'Filtered edge IDs in exact priority order');
});

await test('Parity Test 3: Variant 1 Filter Parity', async () => {
  const rustJsonRaw = fs.readFileSync('src-tauri/target/rust_loan_model_v1.json', 'utf8');
  const rustModel = JSON.parse(rustJsonRaw);

  const jsModel = await loadSampleDataset({ activityPct: 1.0, pathPct: 1.0, selectedVariant: 1 });

  assertEqual(jsModel.nodes.length, rustModel.nodes.length, 'Variant 1 nodes count');
  assertEqual(jsModel.edges.length, rustModel.edges.length, 'Variant 1 edges count');

  const rustNodeIds = rustModel.nodes.map(n => n.id);
  const jsNodeIds = jsModel.nodes.map(n => n.id);
  assertEqual(jsNodeIds, rustNodeIds, 'Variant 1 node IDs');

  const rustEdgeIds = rustModel.edges.map(e => e.id);
  const jsEdgeIds = jsModel.edges.map(e => e.id);
  assertEqual(jsEdgeIds, rustEdgeIds, 'Variant 1 edge IDs');
});

// ----------------------------------------------------
// TEST GROUP 2: Malformed Rows & Error States
// ----------------------------------------------------

await test('Error State 1: Missing case_id in data row throws descriptive error', async () => {
  const csv = `case_id,activity,timestamp
CASE-1,Submit,2026-09-01 10:00:00
,Approve,2026-09-01 10:30:00
CASE-3,Disburse,2026-09-01 11:00:00`;

  let thrown = false;
  try {
    await parseAndComputeDfg({
      csvContent: csv,
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      activityPct: 1.0,
      pathPct: 1.0,
      selectedVariant: null,
    });
  } catch (err) {
    thrown = true;
    assert(err.message.includes('Row 3: Missing case_id'), `Expected 'Row 3: Missing case_id', got: '${err.message}'`);
  }
  assert(thrown, 'Must throw error on missing case_id');
});

await test('Error State 2: Missing activity in data row throws descriptive error', async () => {
  const csv = `case_id,activity,timestamp
CASE-1,Submit,2026-09-01 10:00:00
CASE-2,,2026-09-01 10:30:00`;

  let thrown = false;
  try {
    await parseAndComputeDfg({
      csvContent: csv,
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      activityPct: 1.0,
      pathPct: 1.0,
      selectedVariant: null,
    });
  } catch (err) {
    thrown = true;
    assert(err.message.includes('Row 3: Missing activity'), `Expected 'Row 3: Missing activity', got: '${err.message}'`);
  }
  assert(thrown, 'Must throw error on missing activity');
});

await test('Error State 3: Missing timestamp in data row throws descriptive error', async () => {
  const csv = `case_id,activity,timestamp
CASE-1,Submit,2026-09-01 10:00:00
CASE-2,Review,`;

  let thrown = false;
  try {
    await parseAndComputeDfg({
      csvContent: csv,
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      activityPct: 1.0,
      pathPct: 1.0,
      selectedVariant: null,
    });
  } catch (err) {
    thrown = true;
    assert(err.message.includes('Row 3: Missing timestamp'), `Expected 'Row 3: Missing timestamp', got: '${err.message}'`);
  }
  assert(thrown, 'Must throw error on missing timestamp');
});

await test('Error State 4: Malformed timestamp format throws descriptive error', async () => {
  const csv = `case_id,activity,timestamp
CASE-1,Submit,2026-09-01 10:00:00
CASE-2,Review,INVALID_TIMESTAMP_STRING`;

  let thrown = false;
  try {
    await parseAndComputeDfg({
      csvContent: csv,
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      activityPct: 1.0,
      pathPct: 1.0,
      selectedVariant: null,
    });
  } catch (err) {
    thrown = true;
    assert(err.message.includes('Row 3') && err.message.toLowerCase().includes('parse timestamp'),
      `Expected row 3 timestamp parse error, got: '${err.message}'`);
  }
  assert(thrown, 'Must throw error on malformed timestamp');
});

await test('Error State 5: Missing header column throws descriptive error', async () => {
  const csv = `ID,Action,RecordedTime
C1,A,2026-09-01 10:00:00`;

  let thrown = false;
  try {
    await parseAndComputeDfg({
      csvContent: csv,
      caseCol: 'NonExistentCaseCol',
      activityCol: 'Action',
      timeCol: 'RecordedTime',
      activityPct: 1.0,
      pathPct: 1.0,
      selectedVariant: null,
    });
  } catch (err) {
    thrown = true;
    assert(err.message.includes("Case column 'NonExistentCaseCol' not found in CSV headers"),
      `Expected descriptive header error, got: '${err.message}'`);
  }
  assert(thrown, 'Must throw error on missing header column');
});

await test('Error State 6: Empty CSV content throws descriptive error', async () => {
  let thrown = false;
  try {
    await parseAndComputeDfg({
      csvContent: '   \n  \n  ',
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      activityPct: 1.0,
      pathPct: 1.0,
      selectedVariant: null,
    });
  } catch (err) {
    thrown = true;
    assert(err.message.includes('CSV headers are empty'), `Expected 'CSV headers are empty', got: '${err.message}'`);
  }
  assert(thrown, 'Must throw error on empty CSV');
});

// ----------------------------------------------------
// TEST GROUP 3: UTF-8 BOM, Blank Lines & Whitespace
// ----------------------------------------------------

await test('BOM Handling 1: UTF-8 BOM at start of CSV is stripped cleanly', async () => {
  const csvWithBom = '\uFEFFcase_id,activity,timestamp\nCASE-1,Start,2026-09-01 10:00:00\nCASE-1,End,2026-09-01 10:30:00\n';
  const result = await parseAndComputeDfg({
    csvContent: csvWithBom,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.summary.total_cases, 1, 'Total cases with BOM');
  assertEqual(result.summary.total_events, 2, 'Total events with BOM');
  assertEqual(result.nodes.length, 2, 'Total nodes with BOM');
  assertEqual(result.edges.length, 1, 'Total edges with BOM');
});

await test('BOM Handling 2: Leading empty lines and whitespace before headers', async () => {
  const csvLeadingBlanks = '\n\r\n   \n\uFEFFcase_id,activity,timestamp\nCASE-1,Step1,2026-09-01 10:00:00\n';
  const result = await parseAndComputeDfg({
    csvContent: csvLeadingBlanks,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.summary.total_cases, 1, 'Total cases with leading blanks');
  assertEqual(result.nodes[0].id, 'Step1', 'Node label');
});

await test('BOM Handling 3: Interspersed blank lines in data rows are gracefully skipped', async () => {
  const csvInterspersedBlanks = `case_id,activity,timestamp
CASE-1,A,2026-09-01 10:00:00

    
CASE-1,B,2026-09-01 10:15:00

CASE-1,C,2026-09-01 10:30:00
`;
  const result = await parseAndComputeDfg({
    csvContent: csvInterspersedBlanks,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.summary.total_cases, 1, 'Cases count');
  assertEqual(result.summary.total_events, 3, 'Events count (blanks skipped)');
  assertEqual(result.nodes.length, 3, 'Nodes count');
  assertEqual(result.edges.length, 2, 'Edges count');
});

// ----------------------------------------------------
// TEST GROUP 4: Delimiters, Quoting & Timestamp Variants
// ----------------------------------------------------

await test('Delimiters: Semicolon, Tab, and Pipe Delimiters Auto-Detection', async () => {
  const semiCsv = 'case_id;activity;timestamp\nC1;Action1;2026-09-01 10:00:00\nC1;Action2;2026-09-01 10:20:00\n';
  const semiRes = await parseAndComputeDfg({
    csvContent: semiCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });
  assertEqual(semiRes.edges.length, 1, 'Semicolon edge count');

  const tabCsv = 'case_id\tactivity\ttimestamp\nC1\tAction1\t2026-09-01 10:00:00\nC1\tAction2\t2026-09-01 10:20:00\n';
  const tabRes = await parseAndComputeDfg({
    csvContent: tabCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });
  assertEqual(tabRes.edges.length, 1, 'Tab edge count');

  const pipeCsv = 'case_id|activity|timestamp\nC1|Action1|2026-09-01 10:00:00\nC1|Action2|2026-09-01 10:20:00\n';
  const pipeRes = await parseAndComputeDfg({
    csvContent: pipeCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });
  assertEqual(pipeRes.edges.length, 1, 'Pipe edge count');
});

await test('Quoting: Commas inside quoted strings, escaped quotes, and trimmed headers', async () => {
  const quotedCsv = `"case_id","activity","timestamp"
"CASE-1","Create, Verify & Sign","2026-09-01 10:00:00"
"CASE-1","Say ""Approved"" loudly","2026-09-01 10:30:00"`;

  const result = await parseAndComputeDfg({
    csvContent: quotedCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.nodes.length, 2, 'Nodes length with quotes');
  assert(result.nodes.some(n => n.id === 'Create, Verify & Sign'), 'Comma preserved inside quoted activity');
  assert(result.nodes.some(n => n.id === 'Say "Approved" loudly'), 'Escaped quote preserved inside activity');
});

await test('Timestamps: Multi-format parsing (ISO, 12h AM/PM, RFC3339 with Z, epoch)', async () => {
  const d1 = parseFlexibleTimestamp('2026-09-01 08:30:00');
  assertEqual(d1.getFullYear(), 2026);
  assertEqual(d1.getMonth(), 8); // September is 8
  assertEqual(d1.getDate(), 1);
  assertEqual(d1.getHours(), 8);
  assertEqual(d1.getMinutes(), 30);

  const d2 = parseFlexibleTimestamp('2026-09-01 02:30:00 PM');
  assertEqual(d2.getHours(), 14);
  assertEqual(d2.getMinutes(), 30);

  const d3 = parseFlexibleTimestamp('2026-09-01T08:30:00Z');
  assertEqual(d3.toISOString(), '2026-09-01T08:30:00.000Z');

  const d4 = parseFlexibleTimestamp('1725179400'); // Unix epoch seconds for 2024-09-01
  assert(d4.getTime() === 1725179400000, 'Epoch seconds');

  const d5 = parseFlexibleTimestamp('2026-09-01'); // Date-only
  assertEqual(d5.getFullYear(), 2026);
  assertEqual(d5.getHours(), 0);
  assertEqual(d5.getMinutes(), 0);
});

// ----------------------------------------------------
// TEST GROUP 5: Graph Theory & Process Mining Edge Cases
// ----------------------------------------------------

await test('Edge Cases: Single event trace, zero duration, start & end node', async () => {
  const csv = `case_id,activity,timestamp
SOLO_CASE,StandaloneAction,2026-09-01 12:00:00`;

  const result = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  assertEqual(result.summary.total_cases, 1);
  assertEqual(result.summary.total_events, 1);
  assertEqual(result.summary.avg_case_duration_seconds, 0);
  assertEqual(result.summary.human_avg_case_duration, '0s');
  assertEqual(result.nodes.length, 1);
  assert(result.nodes[0].is_start, 'Single node must be start');
  assert(result.nodes[0].is_end, 'Single node must be end');
  assertEqual(result.edges.length, 0, 'No transitions in single event case');
});

await test('Edge Cases: Self-loop / rework transition', async () => {
  const csv = `case_id,activity,timestamp
C1,A,2026-09-01 10:00:00
C1,Review,2026-09-01 10:10:00
C1,Review,2026-09-01 10:20:00
C1,B,2026-09-01 10:30:00`;

  const result = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: null,
  });

  const reviewNode = result.nodes.find(n => n.id === 'Review');
  assertEqual(reviewNode.absolute_frequency, 2);
  assertEqual(reviewNode.case_frequency, 1);

  const loopEdge = result.edges.find(e => e.id === 'Review->Review');
  assert(loopEdge !== undefined, 'Self-loop edge Review->Review must exist');
  assertEqual(loopEdge.frequency, 1);
  assertEqual(loopEdge.mean_duration_seconds, 600);
  assertEqual(loopEdge.human_mean_duration, '10m');
});

await test('Edge Cases: Boundary slider values (0.0, NaN, negative)', async () => {
  const csv = `case_id,activity,timestamp
C1,A,2026-09-01 10:00:00
C1,B,2026-09-01 10:10:00
C1,C,2026-09-01 10:20:00`;

  // 0.0 activityPct clamps to at least 1 node
  const resZeroAct = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 0.0,
    pathPct: 1.0,
    selectedVariant: null,
  });
  assertEqual(resZeroAct.nodes.length, 1, 'Clamps to 1 node minimum');

  // 0.0 pathPct yields 0 edges
  const resZeroPath = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 0.0,
    selectedVariant: null,
  });
  assertEqual(resZeroPath.edges.length, 0, '0.0 pathPct yields 0 edges');

  // NaN values fallback to 1.0 safely
  const resNan = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: NaN,
    pathPct: NaN,
    selectedVariant: null,
  });
  assertEqual(resNan.nodes.length, 3, 'NaN activityPct keeps all 3 nodes');
  assertEqual(resNan.edges.length, 2, 'NaN pathPct keeps all 2 edges');

  // Non-existent variant ID falls back to all cases safely
  const resInvalidVar = await parseAndComputeDfg({
    csvContent: csv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    activityPct: 1.0,
    pathPct: 1.0,
    selectedVariant: 99999,
  });
  assertEqual(resInvalidVar.nodes.length, 3, 'Invalid variant falls back to all cases');
  assertEqual(resInvalidVar.edges.length, 2);
});

// ----------------------------------------------------
// TEST GROUP 6: Human Duration Formatter Math
// ----------------------------------------------------

await test('Duration Math: formatDuration exact representations', () => {
  assertEqual(formatDuration(0), '0s');
  assertEqual(formatDuration(-10), '0s');
  assertEqual(formatDuration(NaN), '0s');
  assertEqual(formatDuration(Infinity), '0s');
  assertEqual(formatDuration(30), '30s');
  assertEqual(formatDuration(59), '59s');
  assertEqual(formatDuration(60), '1m');
  assertEqual(formatDuration(125), '2m 5s');
  assertEqual(formatDuration(2700), '45m');
  assertEqual(formatDuration(3600), '1h');
  assertEqual(formatDuration(15300), '4h 15m');
  assertEqual(formatDuration(3599.6), '1h');
  assertEqual(formatDuration(86399.6), '1.0d');
  assertEqual(formatDuration(276480), '3.2d');
});

// ----------------------------------------------------
// SUMMARY REPORT
// ----------------------------------------------------

console.log('\n====================================================');
console.log(`EMIRICAL CHALLENGE SUITE COMPLETE`);
console.log(`Passed: ${passedTests}`);
console.log(`Failed: ${failedTests}`);
console.log('====================================================');

if (failedTests > 0) {
  console.error('\nFAILURES DETAIL:');
  for (const f of failures) {
    console.error(`- [${f.name}]: ${f.error}`);
  }
  process.exit(1);
} else {
  console.log('\nALL EMPIRICAL TESTS PASSED WITH 100% PARITY AND VALIDATION.');
  process.exit(0);
}
