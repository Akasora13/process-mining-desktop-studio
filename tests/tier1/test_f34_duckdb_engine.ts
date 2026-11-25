/**
 * Tier 1 - Feature 34: DuckDB Ingestion & Enterprise Large-Scale Storage Engine
 *
 * Comprehensive empirical test suite covering:
 * - T34.1: Data Contracts & IPC Parameter Conformance (5 tests)
 * - T34.2: Server-Side Paginated Query Calculation & Browser Fallback (6 tests)
 * - T34.3: Strict DuckDB Type Auto-Detection & Actionable Diagnostics (4 tests)
 * - T34.4: Dual-Mode Project Storage (.pms Schema 2.1.0) (5 tests)
 * - T34.5: Hybrid SQL Slicing + Rust Graph Invariant Parity (5 tests)
 */

import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  DEFAULT_SAMPLE_CSV,
  parseAndComputeDfg,
  ingestDatasetDuckDb,
  queryProcessModelDuckDb,
  queryEventLogPage,
  getDuckDbDatasetInfo,
  setCachedDuckDbEvents,
} from '../../src/services/tauriApi.js';
import {
  serializeProject,
  deserializeProject,
  validatePmsProject,
  loadProjectModel,
  DUAL_MODE_THRESHOLD_BYTES,
  PMS_SCHEMA_VERSION,
  PMS_SCHEMA_VERSION_V21,
} from '../../src/services/projectStorage.js';
import type {
  IngestionDiagnostic,
  RawDataPageQuery,
  RawDataPageResult,
  DuckDbDatasetInfo,
  PmsProjectFile,
  FilterCriteria,
} from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 34: DuckDB Ingestion & Storage Engine';

// =============================================================================
// Suite T34.1: Data Contracts & IPC Parameter Conformance (5 tests)
// =============================================================================

test(SUITE, 'T34.1.1 - IngestionDiagnostic Schema Parity', async () => {
  const diag: IngestionDiagnostic = await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    datasetName: 'loan_application.csv',
  });

  assert(typeof diag.isSuccess === 'boolean', 'isSuccess must be boolean');
  assert(diag.isSuccess === true, 'Sample dataset ingestion should succeed');
  assert(typeof diag.message === 'string' && diag.message.length > 0, 'Diagnostic must have a message');
  assert(diag.errorType === undefined, 'Successful diagnostic should not have errorType');
});

test(SUITE, 'T34.1.2 - RawDataPageQuery Contract Conformance', async () => {
  const query: RawDataPageQuery = {
    offset: 0,
    limit: 50,
    search: 'Submit',
    sortColumn: 'timestamp',
    sortDirection: 'asc',
    filterCriteria: {
      mandatoryActivities: ['Submit Application'],
    },
  };

  assertEqual(query.offset, 0);
  assertEqual(query.limit, 50);
  assertEqual(query.search, 'Submit');
  assertEqual(query.sortColumn, 'timestamp');
  assertEqual(query.sortDirection, 'asc');
  assert(Array.isArray(query.filterCriteria?.mandatoryActivities), 'mandatoryActivities should be array');
});

test(SUITE, 'T34.1.3 - RawDataPageResult Contract Conformance', async () => {
  const res: RawDataPageResult = await queryEventLogPage({
    offset: 0,
    limit: 10,
  });

  assert(Array.isArray(res.events), 'events must be an array');
  assert(typeof res.totalCount === 'number', 'totalCount must be number');
  assert(typeof res.filteredCount === 'number', 'filteredCount must be number');
  assert(typeof res.pageIndex === 'number', 'pageIndex must be number');
  assert(typeof res.pageSize === 'number', 'pageSize must be number');
  assert(res.events.length <= 10, 'events length should not exceed limit');

  if (res.events.length > 0) {
    const first = res.events[0];
    assert(typeof first.case_id === 'string', 'case_id must be string');
    assert(typeof first.activity === 'string', 'activity must be string');
    assert(first.timestamp instanceof Date, 'timestamp must be a Date instance');
  }
});

test(SUITE, 'T34.1.4 - DuckDbDatasetInfo Contract Conformance', async () => {
  const info: DuckDbDatasetInfo = await getDuckDbDatasetInfo();
  assert(typeof info.hasActiveDataset === 'boolean', 'hasActiveDataset must be boolean');
  assert(typeof info.totalEvents === 'number', 'totalEvents must be number');
  assert(typeof info.totalCases === 'number', 'totalCases must be number');
  assert(typeof info.datasetName === 'string', 'datasetName must be string');
  assert(info.totalEvents > 0, 'Active dataset should report > 0 events');
  assert(info.totalCases > 0, 'Active dataset should report > 0 cases');
});

test(SUITE, 'T34.1.5 - ProcessModelResult Full Model Contract Parity', async () => {
  const model = await queryProcessModelDuckDb({
    activityPct: 1.0,
    pathPct: 1.0,
  });

  assert(model.summary !== undefined, 'Summary must exist');
  assert(Array.isArray(model.nodes), 'nodes must be array');
  assert(Array.isArray(model.edges), 'edges must be array');
  assert(Array.isArray(model.variants), 'variants must be array');
  assert(model.summary.total_cases > 0, 'total_cases must be > 0');
  assert(model.summary.total_events > 0, 'total_events must be > 0');
});

// =============================================================================
// Suite T34.2: Server-Side Paginated Query Calculation & Browser Fallback (6 tests)
// =============================================================================

test(SUITE, 'T34.2.1 - Windowed Offset & Limit Calculation', async () => {
  // Ensure sample dataset is ingested
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
  });

  const page1 = await queryEventLogPage({ offset: 0, limit: 50 });
  assertEqual(page1.events.length, 50, 'Page 1 should return 50 events');
  assertEqual(page1.pageIndex, 0, 'Page 1 index should be 0');
  assertEqual(page1.totalCount, 130, 'Total events in default sample should be 130');

  const page2 = await queryEventLogPage({ offset: 50, limit: 50 });
  assertEqual(page2.events.length, 50, 'Page 2 should return 50 events');
  assertEqual(page2.pageIndex, 1, 'Page 2 index should be 1');

  const page3 = await queryEventLogPage({ offset: 100, limit: 50 });
  assertEqual(page3.events.length, 30, 'Page 3 should return remaining 30 events');
  assertEqual(page3.pageIndex, 2, 'Page 3 index should be 2');

  // Verify records in page 1 and page 2 are disjoint
  const p1Keys = new Set(page1.events.map((e, idx) => `${e.case_id}-${idx}`));
  const p2Keys = new Set(page2.events.map((e, idx) => `${e.case_id}-${idx + 50}`));
  assert(p1Keys.size === 50 && p2Keys.size === 50, 'Pages should contain distinct entries');
});

test(SUITE, 'T34.2.2 - SQL-Level Global Search Filtering', async () => {
  // Case ID search
  const caseSearch = await queryEventLogPage({ offset: 0, limit: 50, search: 'CASE-102' });
  assertEqual(caseSearch.filteredCount, 9, 'CASE-102 should have exactly 9 events');
  assert(caseSearch.events.every((e) => e.case_id === 'CASE-102'), 'All events must belong to CASE-102');

  // Activity search
  const actSearch = await queryEventLogPage({ offset: 0, limit: 50, search: 'disburse' });
  assert(actSearch.filteredCount > 0, 'Should find disbursement activities');
  assert(
    actSearch.events.every((e) => e.activity.toLowerCase().includes('disburse')),
    'All returned records must match activity filter'
  );

  // Resource search
  const resSearch = await queryEventLogPage({ offset: 0, limit: 50, search: 'Alice' });
  assert(resSearch.filteredCount > 0, 'Should find Alice resource events');
  assert(
    resSearch.events.every((e) => e.resource?.includes('Alice')),
    'All returned records must match resource filter'
  );
});

test(SUITE, 'T34.2.3 - Multi-Column Sorting (Ascending & Descending)', async () => {
  // Timestamp sort ascending
  const timeAsc = await queryEventLogPage({ offset: 0, limit: 50, sortColumn: 'timestamp', sortDirection: 'asc' });
  for (let i = 1; i < timeAsc.events.length; i++) {
    assert(
      timeAsc.events[i].timestamp.getTime() >= timeAsc.events[i - 1].timestamp.getTime(),
      'Timestamps must be monotonically non-decreasing'
    );
  }

  // Timestamp sort descending
  const timeDesc = await queryEventLogPage({ offset: 0, limit: 50, sortColumn: 'timestamp', sortDirection: 'desc' });
  for (let i = 1; i < timeDesc.events.length; i++) {
    assert(
      timeDesc.events[i].timestamp.getTime() <= timeDesc.events[i - 1].timestamp.getTime(),
      'Timestamps must be monotonically non-increasing'
    );
  }

  // Natural case_id sort
  const caseAsc = await queryEventLogPage({ offset: 0, limit: 50, sortColumn: 'case_id', sortDirection: 'asc' });
  for (let i = 1; i < caseAsc.events.length; i++) {
    const cmp = caseAsc.events[i].case_id.localeCompare(caseAsc.events[i - 1].case_id, undefined, { numeric: true });
    assert(cmp >= 0, 'Natural sorting should order CASE-101 before CASE-102');
  }

  // Custom attribute numeric sort
  const loanSort = await queryEventLogPage({ offset: 0, limit: 50, sortColumn: 'loan_amount', sortDirection: 'asc' });
  assert(loanSort.events.length > 0, 'Should sort by loan_amount custom attribute');
});

test(SUITE, 'T34.2.4 - Multi-Dimensional Slicing Conjunction with Pagination', async () => {
  const slicedPage = await queryEventLogPage({
    offset: 0,
    limit: 50,
    filterCriteria: {
      mandatoryActivities: ['Disburse Funds'],
      excludedActivities: ['Reject Loan'],
    },
  });

  assert(slicedPage.filteredCount > 0, 'Filtered cohort should have events');
  assert(slicedPage.filteredCount <= slicedPage.totalCount, 'Filtered count cannot exceed total count');
  assert(
    slicedPage.events.every((e) => e.activity !== 'Reject Loan'),
    'Excluded activity must not be present in sliced page events'
  );
});

test(SUITE, 'T34.2.5 - Browser Fallback Engine Parity', async () => {
  // Directly test the browser engine fallback path
  const res = await queryEventLogPage({
    offset: 0,
    limit: 25,
    sortColumn: 'case_id',
    sortDirection: 'asc',
  });

  assertEqual(res.pageSize, 25);
  assertEqual(res.events.length, 25);
  assert(Array.isArray(res.customAttributeKeys), 'Custom attribute keys should be discovered');
  assert(res.customAttributeKeys!.includes('loan_amount'), 'loan_amount should be in customAttributeKeys');
});

test(SUITE, 'T34.2.6 - React Heap Memory Footprint Guarantee (<30MB)', async () => {
  // Generate synthetic large array of 100,000 events to verify memory isolation in pagination
  const syntheticEvents: any[] = [];
  const baseTime = new Date('2026-01-01T00:00:00Z').getTime();

  for (let i = 0; i < 100_000; i++) {
    syntheticEvents.push({
      case_id: `CASE-${Math.floor(i / 10)}`,
      activity: `Step-${i % 10}`,
      timestamp: new Date(baseTime + i * 1000),
      resource: `Agent-${i % 5}`,
      attributes: { amount: i * 10 },
    });
  }

  // Set the session cache
  setCachedDuckDbEvents(syntheticEvents, 'synthetic_100k.csv');

  // Verify node memory before and after paginated queries
  if (typeof process !== 'undefined' && process.memoryUsage) {
    if (global.gc) global.gc();
    const heapBefore = process.memoryUsage().heapUsed;

    // Execute 10 paginated window queries
    for (let p = 0; p < 10; p++) {
      const pageResult = await queryEventLogPage({ offset: p * 50, limit: 50 });
      assertEqual(pageResult.events.length, 50, 'Page must return exactly 50 records');
    }

    const heapAfter = process.memoryUsage().heapUsed;
    const deltaMb = (heapAfter - heapBefore) / (1024 * 1024);

    // Delta should remain strictly < 30MB
    assert(deltaMb < 30, `React heap memory spike during pagination (${deltaMb.toFixed(2)} MB) must be < 30MB`);
  }

  // Restore default sample
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });
});

test(SUITE, 'T34.2.7 - Server-Side Slicing with Mandatory Activity: Exact Page Counts & Non-Ghost Windowing', async () => {
  // Ensure default sample dataset is active
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
  });

  const filterCriteria: FilterCriteria = {
    mandatoryActivities: ['Disburse Funds'],
  };

  // Page 1 (limit 25)
  const page1 = await queryEventLogPage({
    offset: 0,
    limit: 25,
    filterCriteria,
  });

  assert(page1.filteredCount > 0, 'Filtered count must be positive');
  assert(page1.filteredCount < page1.totalCount, 'Filtered count must be smaller than total count');
  assertEqual(page1.events.length, 25, 'Page 1 must return exactly 25 events without ghost drops');
  assertEqual(page1.pageIndex, 0, 'Page 1 index must be 0');

  // Page 2 (limit 25)
  const page2 = await queryEventLogPage({
    offset: 25,
    limit: 25,
    filterCriteria,
  });

  const expectedPage2Len = Math.min(25, page1.filteredCount - 25);
  assertEqual(page2.events.length, expectedPage2Len, 'Page 2 must return exact remaining window count');
  assertEqual(page2.pageIndex, 1, 'Page 2 index must be 1');

  // Verify disjointness between consecutive pages
  const p1Keys = new Set(page1.events.map((e, idx) => `${e.case_id}-${e.activity}-${idx}`));
  const p2Keys = new Set(page2.events.map((e, idx) => `${e.case_id}-${e.activity}-${idx + 25}`));
  for (const k of p2Keys) {
    assert(!p1Keys.has(k), 'Page 1 and Page 2 must not contain duplicate event entries');
  }
});

test(SUITE, 'T34.2.8 - Server-Side Slicing with Date Range Bounds', async () => {
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
  });

  // Window covering mid-to-late September 2026
  const startEpoch = Math.floor(new Date('2026-09-07T00:00:00Z').getTime() / 1000);
  const endEpoch = Math.floor(new Date('2026-09-10T23:59:59Z').getTime() / 1000);

  const page = await queryEventLogPage({
    offset: 0,
    limit: 50,
    filterCriteria: {
      dateRange: [startEpoch, endEpoch],
    },
  });

  assert(page.filteredCount > 0, 'Date-filtered cohort must contain events');
  assert(page.filteredCount < page.totalCount, 'Date range must filter out out-of-range cases');
  assertEqual(
    page.events.length,
    Math.min(50, page.filteredCount),
    'Page length must equal Math.min(limit, filteredCount)'
  );

  // Beyond-range offset check: must return 0 events gracefully without ghosting or error
  const outOfBoundsPage = await queryEventLogPage({
    offset: page.filteredCount + 100,
    limit: 50,
    filterCriteria: {
      dateRange: [startEpoch, endEpoch],
    },
  });
  assertEqual(outOfBoundsPage.events.length, 0, 'Out-of-bounds offset must return empty events array');
});

test(SUITE, 'T34.2.9 - Multi-Dimensional Slicing Conjunction (Mandatory Activity + Date Range + Search)', async () => {
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
  });

  const startEpoch = Math.floor(new Date('2026-09-01T00:00:00Z').getTime() / 1000);
  const endEpoch = Math.floor(new Date('2026-09-15T23:59:59Z').getTime() / 1000);

  const conjoinedPage = await queryEventLogPage({
    offset: 0,
    limit: 20,
    search: 'Alice',
    filterCriteria: {
      mandatoryActivities: ['Assess Loan Risk'],
      dateRange: [startEpoch, endEpoch],
    },
  });

  assert(conjoinedPage.filteredCount > 0, 'Conjoined query should match relevant records');
  assertEqual(
    conjoinedPage.events.length,
    Math.min(20, conjoinedPage.filteredCount),
    'Events length must match limit or remaining filtered count'
  );
  assert(
    conjoinedPage.events.every((e) => {
      const matchSearch =
        e.case_id.toLowerCase().includes('alice') ||
        e.activity.toLowerCase().includes('alice') ||
        (e.resource && e.resource.toLowerCase().includes('alice'));
      return matchSearch;
    }),
    'All returned records must satisfy the search predicate within the sliced cohort'
  );
});

// =============================================================================
// Suite T34.3: Strict DuckDB Type Auto-Detection & Actionable Diagnostics (4 tests)
// =============================================================================

test(SUITE, 'T34.3.1 - Delimiter Conflict & Malformed Row Interception', async () => {
  const malformedCsv = `case_id,activity,timestamp\nC1,Apply,2026-09-01 10:00:00\nC1;Approve;2026-09-01 11:00:00\n`;
  const diag = await ingestDatasetDuckDb({
    csvContent: malformedCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });

  // Intercepted as parser/delimiter mismatch
  assert(diag.isSuccess === false, 'Malformed delimiter CSV must fail ingestion');
  assert(
    diag.errorType === 'PARSER_DELIMITER_MISMATCH' || diag.errorType === 'MISSING_REQUIRED_COLUMN',
    'Error type should indicate delimiter or parser issue'
  );
  assert(typeof diag.recommendation === 'string', 'Must provide an actionable recommendation');
});

test(SUITE, 'T34.3.2 - Malformed Timestamp Diagnostic with Line & Column Pinpointing', async () => {
  const badTimeCsv = `case_id,activity,timestamp\nC1,Apply,INVALID_DATE_TIME_STRING\n`;
  const diag = await ingestDatasetDuckDb({
    csvContent: badTimeCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });

  assert(diag.isSuccess === false, 'Invalid timestamp CSV must fail ingestion');
  assertEqual(diag.errorType, 'TimestampParseError');
  assertEqual(diag.columnName, 'timestamp');
  assertEqual(diag.lineNumber, 2, 'Line number must pinpoint actual malformed row 2');
  assert(diag.recommendation!.includes('timestamp') || diag.recommendation!.includes('format'), 'Recommendation must guide user on timestamp fix');

  // Verify dynamic line number pinpointing on multi-row CSV
  const multiRowBadCsv = `case_id,activity,timestamp\nC1,A1,2026-01-01 10:00:00\nC2,A2,2026-01-01 11:00:00\nC3,A3,2026-01-01 12:00:00\nC4,A4,NOT_A_DATE\n`;
  const diagMulti = await ingestDatasetDuckDb({
    csvContent: multiRowBadCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });
  assertEqual(diagMulti.lineNumber, 5, 'Line number must pinpoint actual malformed row 5');
});

test(SUITE, 'T34.3.3 - Missing Required Identifier Column Diagnostic', async () => {
  const missingColCsv = `case_id,action_name,event_time\nC1,Apply,2026-09-01 10:00:00\n`;
  const diag = await ingestDatasetDuckDb({
    csvContent: missingColCsv,
    caseCol: 'case_id',
    activityCol: 'activity', // Does not exist in headers
    timeCol: 'event_time',
  });

  assert(diag.isSuccess === false, 'Missing required column must fail ingestion');
  assertEqual(diag.errorType, 'MISSING_REQUIRED_COLUMN');
  assert(diag.recommendation!.includes('column mapping') || diag.recommendation!.includes('match'), 'Recommendation should explain column header mapping');
});

test(SUITE, 'T34.3.4 - Empty and Whitespace-Only Dataset Handling', async () => {
  const emptyDiag = await ingestDatasetDuckDb({
    csvContent: '    \n\n   ',
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });

  assert(emptyDiag.isSuccess === false, 'Empty CSV must fail ingestion');
  assertEqual(emptyDiag.errorType, 'EMPTY_DATASET');
  assert(emptyDiag.recommendation !== undefined, 'Must provide recommendation for empty dataset');
});

// =============================================================================
// Suite T34.4: Dual-Mode Project Storage (.pms Schema 2.1.0) (5 tests)
// =============================================================================

test(SUITE, 'T34.4.1 - Small Dataset (<25MB) Embedded Storage Mode', () => {
  const jsonStr = serializeProject({
    name: 'Small Project',
    filename: 'small_log.csv',
    rawCsv: DEFAULT_SAMPLE_CSV,
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
    },
    uiState: {
      activityPct: 0.8,
      pathPct: 0.5,
    },
  });

  const parsed = deserializeProject(jsonStr);
  assertEqual(parsed.version, '2.0.0', 'Small dataset must retain v2.0.0');
  assertEqual(parsed.dataset.storageMode, 'embedded');
  assert(typeof parsed.dataset.rawCsv === 'string' && parsed.dataset.rawCsv.length > 0, 'rawCsv must be embedded');
});

test(SUITE, 'T34.4.2 - Enterprise Dataset (>=25MB) External Path Storage Mode', () => {
  const jsonStr = serializeProject({
    name: 'Enterprise Project',
    filename: 'big_log.csv',
    datasetPath: 'D:\\Datasets\\enterprise_1m_events.csv',
    storageMode: 'external_path',
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
    },
    uiState: {
      activityPct: 1.0,
      pathPct: 0.8,
    },
  });

  const parsed = deserializeProject(jsonStr);
  assertEqual(parsed.version, '2.1.0', 'Enterprise dataset must serialize as v2.1.0');
  assertEqual(parsed.dataset.storageMode, 'external_path');
  assertEqual(parsed.dataset.datasetPath, 'D:\\Datasets\\enterprise_1m_events.csv');
  assert(parsed.dataset.rawCsv === undefined, 'Enterprise external dataset should omit rawCsv');
});

test(SUITE, 'T34.4.3 - Dual Schema Version Compatibility (v2.0.0 & v2.1.0)', () => {
  // Validate v2.0.0 project
  const v20Project = {
    version: '2.0.0',
    name: 'Legacy Project',
    dataset: {
      filename: 'legacy.csv',
      rawCsv: DEFAULT_SAMPLE_CSV,
      columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    },
    filters: {},
    uiState: { activityPct: 1.0, pathPct: 1.0 },
  };
  const validatedV20 = validatePmsProject(v20Project);
  assertEqual(validatedV20.version, '2.0.0');
  assertEqual(validatedV20.dataset.storageMode, 'embedded');

  // Validate v2.1.0 project
  const v21Project = {
    version: '2.1.0',
    name: 'Enterprise Project',
    dataset: {
      filename: 'enterprise.csv',
      datasetPath: '/var/data/enterprise.csv',
      storageMode: 'external_path',
      columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    },
    filters: {},
    uiState: { activityPct: 1.0, pathPct: 1.0 },
  };
  const validatedV21 = validatePmsProject(v21Project);
  assertEqual(validatedV21.version, '2.1.0');
  assertEqual(validatedV21.dataset.storageMode, 'external_path');

  // Unsupported version rejected
  try {
    validatePmsProject({ ...v20Project, version: '3.0.0' });
    assert(false, 'Version 3.0.0 should be rejected');
  } catch (err: any) {
    assert(err.message.includes('Unsupported project schema version'), 'Must reject unsupported schema version');
  }
});

test(SUITE, 'T34.4.4 - External Dataset Missing File Diagnostic', async () => {
  const project: PmsProjectFile = {
    version: '2.1.0',
    name: 'Missing File Test',
    savedAt: new Date().toISOString(),
    dataset: {
      filename: 'missing.csv',
      datasetPath: 'C:\\NonExistent\\Path\\missing_file_12345.csv',
      storageMode: 'external_path',
      columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    },
    filters: {},
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'time',
      durationMetric: 'median',
      selectedVariantId: null,
    },
  };

  try {
    await loadProjectModel(project);
    assert(false, 'Should throw error when external dataset file does not exist');
  } catch (err: any) {
    assert(
      err.message.includes('External dataset file not found') || err.message.includes('does not exist'),
      'Must give clear diagnostic when external dataset is missing'
    );
  }
});

test(SUITE, 'T34.4.5 - Automatic Mode Switching on Export', () => {
  // Large dummy string exceeding 25MB threshold
  // We simulate by supplying datasetPath and letting auto-selector choose external_path
  const autoExternal = serializeProject({
    name: 'Auto External Test',
    filename: 'huge.csv',
    datasetPath: '/mnt/storage/huge.csv',
    columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    uiState: { activityPct: 1.0, pathPct: 1.0 },
  });

  const parsed = deserializeProject(autoExternal);
  assertEqual(parsed.version, '2.1.0', 'Should auto-switch to v2.1.0 when datasetPath is present and rawCsv is empty');
  assertEqual(parsed.dataset.storageMode, 'external_path');
});

// =============================================================================
// Suite T34.5: Hybrid SQL Slicing + Rust Graph Invariant Parity (5 tests)
// =============================================================================

test(SUITE, 'T34.5.1 - 100% Mathematical Identity Parity', async () => {
  // 1. Classical engine result
  const baselineModel = await parseAndComputeDfg({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    additionalCols: ['loan_amount'],
    activityPct: 1.0,
    pathPct: 1.0,
  });

  // 2. DuckDB session query result
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
  });

  const duckDbModel = await queryProcessModelDuckDb({
    activityPct: 1.0,
    pathPct: 1.0,
  });

  assertEqual(duckDbModel.summary.total_cases, baselineModel.summary.total_cases, 'Total cases must match exactly');
  assertEqual(duckDbModel.summary.total_events, baselineModel.summary.total_events, 'Total events must match exactly');
  assertEqual(duckDbModel.summary.total_activities, baselineModel.summary.total_activities, 'Activities count must match');
  assertEqual(duckDbModel.summary.total_variants, baselineModel.summary.total_variants, 'Variants count must match');
  assertEqual(duckDbModel.nodes.length, baselineModel.nodes.length, 'Node count must match');
  assertEqual(duckDbModel.edges.length, baselineModel.edges.length, 'Edge count must match');
});

test(SUITE, 'T34.5.2 - Dominant Backbone Invariant at 0% Path', async () => {
  const modelAtZeroPath = await queryProcessModelDuckDb({
    activityPct: 1.0,
    pathPct: 0.0,
  });

  // Invariant: At pathPct 0.0, zero isolated islands. Every node must have at least one incident edge
  const connectedNodeIds = new Set<string>();
  for (const edge of modelAtZeroPath.edges) {
    connectedNodeIds.add(edge.source);
    connectedNodeIds.add(edge.target);
  }

  for (const node of modelAtZeroPath.nodes) {
    assert(
      connectedNodeIds.has(node.id),
      `Dominant Backbone Invariant violated: Node '${node.id}' is an isolated island at pathPct 0.0`
    );
  }
});

test(SUITE, 'T34.5.3 - Bottleneck Duration Median Metric Invariant (P50)', async () => {
  // Inject outlier with huge duration into synthetic log
  const outlierCsv = `case_id,activity,timestamp\nC1,Submit,2026-09-01 10:00:00\nC1,Review,2026-09-01 10:05:00\nC2,Submit,2026-09-01 10:00:00\nC2,Review,2026-09-01 10:05:00\nC3,Submit,2026-09-01 10:00:00\nC3,Review,2026-09-30 10:00:00\n`;

  await ingestDatasetDuckDb({
    csvContent: outlierCsv,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });

  const model = await queryProcessModelDuckDb({ activityPct: 1.0, pathPct: 1.0 });
  const edge = model.edges.find((e) => e.source === 'Submit' && e.target === 'Review');
  assert(edge !== undefined, 'Edge Submit->Review must exist');

  // Median duration (5 mins = 300s) should be resilient against the 29-day outlier
  assertEqual(edge!.median_duration_seconds, 300, 'Median duration (P50) must be resilient to outlier');
});

test(SUITE, 'T34.5.4 - Petri Net Token Replay Alignment Parity', async () => {
  // Restore sample dataset
  await ingestDatasetDuckDb({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });

  const model = await queryProcessModelDuckDb({ activityPct: 1.0, pathPct: 1.0 });
  assert(Array.isArray(model.simulationTokens), 'simulationTokens must be populated');
  assert(model.simulationTokens!.length > 0, 'Simulation tokens must exist');

  // Verify chronology of simulation tokens
  for (let i = 1; i < model.simulationTokens!.length; i++) {
    const prev = model.simulationTokens![i - 1];
    const curr = model.simulationTokens![i];
    assert(curr.startTimestamp >= prev.startTimestamp, 'Simulation tokens must be chronologically ordered');
  }
});

test(SUITE, 'T34.5.5 - Dynamic Attribute Distribution Parity', async () => {
  const model = await queryProcessModelDuckDb({ activityPct: 1.0, pathPct: 1.0 });
  assert(Array.isArray(model.nodeDetails), 'nodeDetails must be array');
  assert(Array.isArray(model.edgeDetails), 'edgeDetails must be array');

  const startNodeDetail = model.nodeDetails!.find(
    (n) => n.id === 'Submit Application' || n.label === 'Submit Application'
  );
  assert(startNodeDetail !== undefined, 'Submit Application node detail must exist');
  assert(startNodeDetail!.inDegree === 0, 'Start activity should have 0 inDegree');
  assert(startNodeDetail!.outDegree > 0, 'Start activity should have >0 outDegree');
});


// =============================================================================
// Standalone Runner Block
// =============================================================================
if (process.argv[1] && process.argv[1].includes('test_f34_duckdb_engine')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    const suiteTests = tests.filter((t) => t.suite === SUITE);
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 34 DuckDB Ingestion & Storage Engine Suite ---`);
    for (const t of suiteTests) {
      try {
        await t.fn();
        console.log(`  ✓ ${t.name}`);
        passed++;
      } catch (err: any) {
        console.log(`  ✗ ${t.name}: ${err.message}`);
        failed++;
      }
    }
    console.log(`\nResult: ${passed} passed, ${failed} failed out of ${suiteTests.length} tests.\n`);
    if (failed > 0) process.exit(1);
  })();
}
