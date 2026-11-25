/**
 * Tier 1 - Feature 35: Conformance Studio Raw Data Forensic Drill-Down & Multi-Column Filter Matrix
 *
 * Comprehensive empirical test suite covering:
 * - T35.1: Data Contracts & IPC Parameter Conformance (5 tests)
 * - T35.2: Multi-Column Filter Matrix & Conjunctive Logic (6 tests)
 * - T35.3: Conformance Studio Forensic Drill-Down Routing (5 tests)
 * - T35.4: Export & Pagination Parity Under Active Filters (5 tests)
 * - T35.5: Security, Invariants & Adversarial Fuzzing (5 tests)
 */

import fs from 'node:fs';
import path from 'node:path';
import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  DEFAULT_SAMPLE_CSV,
  queryEventLogPage,
  setCachedDuckDbEvents,
  parseCsvToEvents,
} from '../../src/services/tauriApi.js';
import type {
  RawDataPageQuery,
  RawDataPageResult,
  EventRecord,
} from '../../src/types/processMining.js';
import type { RawDataViewerModalProps } from '../../src/components/RawDataViewerModal.js';
import type { BpmnReplayDashboardProps } from '../../src/components/conformance/BpmnReplayDashboard.js';
import type { CaseTraceInspectorModalProps } from '../../src/components/conformance/CaseTraceInspectorModal.js';
import type { ConformanceStudioProps } from '../../src/components/conformance/ConformanceStudio.js';

const SUITE = 'Tier 1 - Feature 35: Conformance Forensics & Raw Data Filter Matrix';

// Setup test events with known values and custom attributes
const TEST_CSV = `case_id,activity,timestamp,resource,loan_amount,risk_score
CASE-101,Submit Application,2026-09-01 09:00:00,Portal,5000,LOW
CASE-101,Review Documents,2026-09-01 10:30:00,Alice,5000,LOW
CASE-101,Approve Loan,2026-09-01 14:00:00,Bob,5000,LOW
CASE-102,Submit Application,2026-09-02 09:15:00,Portal,15000,HIGH
CASE-102,Manual Audit,2026-09-02 11:45:00,Charlie,15000,HIGH
CASE-102,Reject Loan,2026-09-02 16:30:00,Alice,15000,HIGH
CASE-103,Submit Application,2026-09-03 10:00:00,MobileApp,7500,MEDIUM
CASE-103,Review Documents,2026-09-03 12:00:00,Bob,7500,MEDIUM
`;

function initTestDataset(): EventRecord[] {
  const events = parseCsvToEvents(
    TEST_CSV,
    'case_id',
    'activity',
    'timestamp',
    'resource',
    ['loan_amount', 'risk_score']
  );
  setCachedDuckDbEvents(events, 'test_conformance_cases.csv');
  return events;
}

// =============================================================================
// Suite T35.1: Data Contracts & IPC Parameter Conformance (5 tests)
// =============================================================================

test(SUITE, 'T35.1.1 - RawDataPageQuery Contract Supports Optional columnFilters', () => {
  const queryWithFilters: RawDataPageQuery = {
    offset: 0,
    limit: 50,
    search: 'Review',
    columnFilters: {
      case_id: 'CASE-101',
      activity: 'Review Documents',
      resource: 'Alice',
      timestamp: '2026-09-01',
      loan_amount: '5000',
    },
    sortColumn: 'timestamp',
    sortDirection: 'asc',
  };

  assert(queryWithFilters.columnFilters !== undefined, 'columnFilters should be present');
  assertEqual(queryWithFilters.columnFilters?.case_id, 'CASE-101');
  assertEqual(queryWithFilters.columnFilters?.activity, 'Review Documents');
  assertEqual(queryWithFilters.columnFilters?.resource, 'Alice');
  assertEqual(queryWithFilters.columnFilters?.loan_amount, '5000');
});

test(SUITE, 'T35.1.2 - queryEventLogPage Parameter Forwarding & Default Handling', async () => {
  initTestDataset();

  // Query without columnFilters should succeed and return all events
  const resNoFilters = await queryEventLogPage({
    offset: 0,
    limit: 50,
  });
  assert(resNoFilters.totalCount === 8, 'Total count should be 8');
  assert(resNoFilters.filteredCount === 8, 'Filtered count without filters should be 8');

  // Query with empty columnFilters should behave identically
  const resEmptyFilters = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: {},
  });
  assert(resEmptyFilters.filteredCount === 8, 'Filtered count with empty filters should be 8');
});

test(SUITE, 'T35.1.3 - BpmnReplayDashboardProps & CaseTraceInspectorModalProps Contract Verification', () => {
  // Test props contract interface typing
  const dashboardProps: BpmnReplayDashboardProps = {
    onInspectRawData: (caseId: string) => {
      assert(typeof caseId === 'string', 'caseId must be string');
    },
  };
  assert(typeof dashboardProps.onInspectRawData === 'function', 'onInspectRawData should be accepted');

  const inspectorProps: CaseTraceInspectorModalProps = {
    isOpen: true,
    onClose: () => {},
    caseId: 'CASE-101',
    onViewRawData: (caseId: string) => {
      assert(typeof caseId === 'string', 'caseId must be string');
    },
  };
  assert(typeof inspectorProps.onViewRawData === 'function', 'onViewRawData should be accepted');
});

test(SUITE, 'T35.1.4 - RawDataViewerModalProps Accepts initialCaseId & initialColumnFilters', () => {
  const modalProps: RawDataViewerModalProps = {
    isOpen: true,
    onClose: () => {},
    allEvents: [],
    initialCaseId: 'CASE-102',
    initialColumnFilters: {
      activity: 'Reject',
    },
  };

  assertEqual(modalProps.initialCaseId, 'CASE-102');
  assertEqual(modalProps.initialColumnFilters?.activity, 'Reject');
});

test(SUITE, 'T35.1.5 - ConformanceStudioProps Contract Accepts onViewRawData', () => {
  const studioProps: ConformanceStudioProps = {
    rules: [],
    events: [],
    allActivities: ['Submit Application', 'Review Documents'],
    onViewRawData: (caseId?: string) => {
      assert(caseId === 'CASE-103' || caseId === undefined, 'caseId passed');
    },
  };

  assert(typeof studioProps.onViewRawData === 'function', 'onViewRawData should be accepted on ConformanceStudio');
});

// =============================================================================
// Suite T35.2: Multi-Column Filter Matrix & Conjunctive Logic (6 tests)
// =============================================================================

test(SUITE, 'T35.2.1 - Single Column Filter on Standard Columns (case_id, activity, resource, timestamp)', async () => {
  initTestDataset();

  // 1. case_id filter
  const resCase = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { case_id: 'CASE-101' },
  });
  assertEqual(resCase.filteredCount, 3);
  assert(resCase.events.every((e) => e.case_id === 'CASE-101'), 'All events belong to CASE-101');

  // 2. activity filter
  const resAct = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { activity: 'Review' },
  });
  assertEqual(resAct.filteredCount, 2);
  assert(resAct.events.every((e) => e.activity.includes('Review')), 'All events match Review');

  // 3. resource filter
  const resRes = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { resource: 'Alice' },
  });
  assertEqual(resRes.filteredCount, 2); // CASE-101 Review Documents and CASE-102 Reject Loan
  assert(resRes.events.every((e) => e.resource === 'Alice'), 'All events have Alice');

  // 4. timestamp filter
  const resTime = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { timestamp: '2026-09-02' },
  });
  assertEqual(resTime.filteredCount, 3); // All 3 events of CASE-102
});

test(SUITE, 'T35.2.2 - Dynamic Custom Attribute Column Filtering (loan_amount, risk_score)', async () => {
  initTestDataset();

  // Filter by loan_amount = 15000
  const resAmount = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { loan_amount: '15000' },
  });
  assertEqual(resAmount.filteredCount, 3);
  assert(resAmount.events.every((e) => e.case_id === 'CASE-102'), 'Only CASE-102 has 15000');

  // Filter by risk_score = MEDIUM
  const resRisk = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { risk_score: 'medium' },
  });
  assertEqual(resRisk.filteredCount, 2);
  assert(resRisk.events.every((e) => e.case_id === 'CASE-103'), 'Only CASE-103 has MEDIUM');
});

test(SUITE, 'T35.2.3 - Conjunctive AND Filtering Across Multiple Simultaneous Column Filters', async () => {
  initTestDataset();

  // case_id = CASE-101 AND activity = Approve
  const res = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: {
      case_id: 'CASE-101',
      activity: 'Approve',
    },
  });
  assertEqual(res.filteredCount, 1);
  assertEqual(res.events[0].case_id, 'CASE-101');
  assertEqual(res.events[0].activity, 'Approve Loan');

  // case_id = CASE-102 AND resource = Alice AND risk_score = HIGH
  const resMulti = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: {
      case_id: 'CASE-102',
      resource: 'Alice',
      risk_score: 'HIGH',
    },
  });
  assertEqual(resMulti.filteredCount, 1);
  assertEqual(resMulti.events[0].activity, 'Reject Loan');

  // Unsatisfiable conjunction (case_id = CASE-101 AND resource = Charlie)
  const resNone = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: {
      case_id: 'CASE-101',
      resource: 'Charlie',
    },
  });
  assertEqual(resNone.filteredCount, 0);
  assertEqual(resNone.events.length, 0);
});

test(SUITE, 'T35.2.4 - Dual Conjunction: Global Search AND Column Filters Matrix', async () => {
  initTestDataset();

  // Global search "Submit" AND column filter resource = "MobileApp"
  const res = await queryEventLogPage({
    offset: 0,
    limit: 50,
    search: 'Submit',
    columnFilters: {
      resource: 'MobileApp',
    },
  });
  assertEqual(res.filteredCount, 1);
  assertEqual(res.events[0].case_id, 'CASE-103');
  assertEqual(res.events[0].activity, 'Submit Application');

  // Global search matches CASE-101, but column filter restricts to CASE-102 -> 0 results
  const resMismatch = await queryEventLogPage({
    offset: 0,
    limit: 50,
    search: 'Approve',
    columnFilters: {
      case_id: 'CASE-102',
    },
  });
  assertEqual(resMismatch.filteredCount, 0);
});

test(SUITE, 'T35.2.5 - Empty Filter Strings and Whitespace-Only Inputs Are No-Op', async () => {
  initTestDataset();

  const res = await queryEventLogPage({
    offset: 0,
    limit: 50,
    search: '   ',
    columnFilters: {
      case_id: '',
      activity: '   ',
      resource: '  \t  ',
    },
  });
  assertEqual(res.filteredCount, 8);
  assertEqual(res.events.length, 8);
});

test(SUITE, 'T35.2.6 - Clear All Filters Restores Full Active Dataset View', async () => {
  initTestDataset();

  // Filter down to 1 event
  const resFiltered = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { activity: 'Reject Loan' },
  });
  assertEqual(resFiltered.filteredCount, 1);

  // Clear filters
  const resCleared = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: {},
  });
  assertEqual(resCleared.filteredCount, 8);
});

// =============================================================================
// Suite T35.3: Conformance Studio Forensic Drill-Down Routing (5 tests)
// =============================================================================

test(SUITE, 'T35.3.1 - initialCaseId Pre-populates Case ID Column Filter Logic', async () => {
  initTestDataset();

  const initialCaseId = 'CASE-101';
  const simulatedFilters: Record<string, string> = {};
  if (initialCaseId) simulatedFilters['case_id'] = initialCaseId;

  const res = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: simulatedFilters,
  });

  assertEqual(res.filteredCount, 3);
  assert(res.events.every((e) => e.case_id === 'CASE-101'), 'Only CASE-101 events returned');
});

test(SUITE, 'T35.3.2 - BpmnReplayDashboard Source Contains View Raw Data Button', () => {
  const filePath = path.resolve(process.cwd(), 'src/components/conformance/BpmnReplayDashboard.tsx');
  const content = fs.readFileSync(filePath, 'utf-8');

  assert(content.includes('onInspectRawData?.(rec.caseId)'), 'onInspectRawData must be called with rec.caseId');
  assert(content.includes('View Raw Data'), 'Button text must be View Raw Data');
  assert(content.includes('onInspectRawData?: (caseId: string) => void'), 'onInspectRawData prop exposed in interface');
});

test(SUITE, 'T35.3.3 - CaseTraceInspectorModal Header Contains View Raw Data Button', () => {
  const filePath = path.resolve(process.cwd(), 'src/components/conformance/CaseTraceInspectorModal.tsx');
  const content = fs.readFileSync(filePath, 'utf-8');

  assert(content.includes('onViewRawData(caseId)'), 'onViewRawData must be called with caseId');
  assert(content.includes('View Raw Data'), 'Button text must be View Raw Data');
  assert(content.includes('onViewRawData?: (caseId: string) => void'), 'onViewRawData prop exposed in interface');
});

test(SUITE, 'T35.3.4 - ConformanceStudio and App.tsx Drill-Down Callback Routing', () => {
  const studioPath = path.resolve(process.cwd(), 'src/components/conformance/ConformanceStudio.tsx');
  const studioContent = fs.readFileSync(studioPath, 'utf-8');
  assert(studioContent.includes('onInspectRawData={onViewRawData}'), 'ConformanceStudio forwards to BpmnReplayDashboard');
  assert(studioContent.includes('onViewRawData={onViewRawData}'), 'ConformanceStudio forwards to CaseTraceInspectorModal');

  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');
  assert(appContent.includes('rawDataInitialCaseId'), 'App.tsx maintains rawDataInitialCaseId state');
  assert(appContent.includes('initialCaseId={rawDataInitialCaseId}'), 'App.tsx passes initialCaseId to RawDataViewerModal');
});

test(SUITE, 'T35.3.5 - Verification of Decommissioned Show on Canvas Button Removal', () => {
  const dashboardPath = path.resolve(process.cwd(), 'src/components/conformance/BpmnReplayDashboard.tsx');
  const content = fs.readFileSync(dashboardPath, 'utf-8');

  assert(!content.includes('Show on Canvas'), 'Yellow "Show on Canvas" button must be completely removed');
  assert(!content.includes('title="Show case flow & unmapped activities on canvas"'), 'Old tooltip removed');
});

// =============================================================================
// Suite T35.4: Export & Pagination Parity Under Active Filters (5 tests)
// =============================================================================

test(SUITE, 'T35.4.1 - Paginated Slicing with Active Column Filters (filteredCount & pageSize)', async () => {
  initTestDataset();

  // Page 1 of CASE-101 with limit 2
  const p1 = await queryEventLogPage({
    offset: 0,
    limit: 2,
    columnFilters: { case_id: 'CASE-101' },
  });
  assertEqual(p1.totalCount, 8);
  assertEqual(p1.filteredCount, 3);
  assertEqual(p1.events.length, 2);
  assertEqual(p1.pageIndex, 0);
  assertEqual(p1.pageSize, 2);

  // Page 2 with limit 2
  const p2 = await queryEventLogPage({
    offset: 2,
    limit: 2,
    columnFilters: { case_id: 'CASE-101' },
  });
  assertEqual(p2.filteredCount, 3);
  assertEqual(p2.events.length, 1);
  assertEqual(p2.pageIndex, 1);
});

test(SUITE, 'T35.4.2 - Pagination Page Index Navigation Retains Active Column Filters', async () => {
  initTestDataset();

  const p1 = await queryEventLogPage({
    offset: 0,
    limit: 1,
    columnFilters: { activity: 'Application' },
  });
  assertEqual(p1.filteredCount, 3);
  assertEqual(p1.events[0].case_id, 'CASE-101');

  const p2 = await queryEventLogPage({
    offset: 1,
    limit: 1,
    columnFilters: { activity: 'Application' },
  });
  assertEqual(p2.filteredCount, 3);
  assertEqual(p2.events[0].case_id, 'CASE-102');

  const p3 = await queryEventLogPage({
    offset: 2,
    limit: 1,
    columnFilters: { activity: 'Application' },
  });
  assertEqual(p3.filteredCount, 3);
  assertEqual(p3.events[0].case_id, 'CASE-103');
});

test(SUITE, 'T35.4.3 - Sorting Stability with Active Column Filters', async () => {
  initTestDataset();

  // Ascending timestamp for CASE-102
  const asc = await queryEventLogPage({
    offset: 0,
    limit: 10,
    columnFilters: { case_id: 'CASE-102' },
    sortColumn: 'timestamp',
    sortDirection: 'asc',
  });
  assertEqual(asc.events[0].activity, 'Submit Application');
  assertEqual(asc.events[2].activity, 'Reject Loan');

  // Descending timestamp for CASE-102
  const desc = await queryEventLogPage({
    offset: 0,
    limit: 10,
    columnFilters: { case_id: 'CASE-102' },
    sortColumn: 'timestamp',
    sortDirection: 'desc',
  });
  assertEqual(desc.events[0].activity, 'Reject Loan');
  assertEqual(desc.events[2].activity, 'Submit Application');
});

test(SUITE, 'T35.4.4 - Filtered CSV Export Generates Only Records Matching Active Filters', async () => {
  initTestDataset();

  const res = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { case_id: 'CASE-101' },
  });

  const keys = ['loan_amount', 'risk_score'];
  const headers = ['case_id', 'activity', 'timestamp', 'resource', ...keys];
  const csvLines = [headers.join(',')];
  for (const r of res.events) {
    const timeStr = r.timestamp.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
    csvLines.push([r.case_id, r.activity, timeStr, r.resource, r.attributes?.loan_amount, r.attributes?.risk_score].join(','));
  }

  const csvOutput = csvLines.join('\n');
  assert(csvOutput.includes('CASE-101,Submit Application'), 'Contains CASE-101 Submit');
  assert(csvOutput.includes('CASE-101,Approve Loan'), 'Contains CASE-101 Approve');
  assert(!csvOutput.includes('CASE-102'), 'Must not contain CASE-102');
  assert(!csvOutput.includes('CASE-103'), 'Must not contain CASE-103');
  assertEqual(csvLines.length, 4); // 1 header + 3 data rows
});

test(SUITE, 'T35.4.5 - Browser Fallback Custom Attribute Keys Discovery', async () => {
  initTestDataset();

  const res = await queryEventLogPage({
    offset: 0,
    limit: 10,
  });

  assert(Array.isArray(res.customAttributeKeys), 'customAttributeKeys should be array');
  assert(res.customAttributeKeys?.includes('loan_amount'), 'loan_amount should be discovered');
  assert(res.customAttributeKeys?.includes('risk_score'), 'risk_score should be discovered');
});

// =============================================================================
// Suite T35.5: Security, Invariants & Adversarial Fuzzing (5 tests)
// =============================================================================

test(SUITE, 'T35.5.1 - SQL Injection Payload Fuzzing in Column Filter Values', async () => {
  initTestDataset();

  // Test SQL injection payloads in column filter values
  const injectionPayloads = [
    "' OR '1'='1",
    "'; DROP TABLE events; --",
    "' UNION SELECT * FROM events --",
    "CASE-101' AND (SELECT 1)=1 --",
    "1'; EXEC xp_cmdshell('dir');--",
    '" OR 1=1 --',
  ];

  for (const payload of injectionPayloads) {
    const res = await queryEventLogPage({
      offset: 0,
      limit: 50,
      columnFilters: { case_id: payload },
    });
    // None of the records have this literal injection string as case_id
    assertEqual(res.filteredCount, 0, `Payload '${payload}' must yield 0 records without error`);
  }
});

test(SUITE, 'T35.5.2 - Non-Existent and Malicious Column Identifiers Safely Ignored', async () => {
  initTestDataset();

  const res = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: {
      "non_existent_column'; DROP TABLE events; --": 'test',
      "": 'empty',
    },
  });
  // Unknown column filters safely ignored or return 0, without crash or corruption
  assert(res.totalCount === 8, 'Dataset integrity maintained');
});

test(SUITE, 'T35.5.3 - Case-Insensitive Substring Matching Consistency', async () => {
  initTestDataset();

  // Lowercase
  const lower = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { activity: 'audit' },
  });
  assertEqual(lower.filteredCount, 1);
  assertEqual(lower.events[0].activity, 'Manual Audit');

  // UPPERCASE
  const upper = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { activity: 'AUDIT' },
  });
  assertEqual(upper.filteredCount, 1);
  assertEqual(upper.events[0].activity, 'Manual Audit');

  // MixedCase
  const mixed = await queryEventLogPage({
    offset: 0,
    limit: 50,
    columnFilters: { activity: 'AuDiT' },
  });
  assertEqual(mixed.filteredCount, 1);
  assertEqual(mixed.events[0].activity, 'Manual Audit');
});

test(SUITE, 'T35.5.4 - Special Regex & Metacharacter Resilience in Filter Inputs', async () => {
  initTestDataset();

  // Metacharacters like ( ) [ ] * + ? ^ $ . \ |
  const specialChars = ['(', ')', '[', ']', '*', '+', '?', '^', '$', '.', '\\', '|'];
  for (const char of specialChars) {
    const res = await queryEventLogPage({
      offset: 0,
      limit: 50,
      columnFilters: { activity: char },
    });
    assert(typeof res.filteredCount === 'number', `Char '${char}' handled cleanly`);
  }
});

test(SUITE, 'T35.5.5 - Permissive Open Source Licensing Invariant (Zero GPL / Proprietary Bloat)', () => {
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const pkgContent = fs.readFileSync(pkgPath, 'utf-8');
  const pkg = JSON.parse(pkgContent);

  // Assert required Tauri v2 & invariant scripts from AGENTS.md
  assert(pkg.devDependencies?.['@tauri-apps/cli'] !== undefined, '@tauri-apps/cli must be present in devDependencies');
  assertEqual(pkg.scripts?.tauri, 'tauri', '"tauri": "tauri" script must be present in package.json');

  // Assert no banned GPL or unauthorized packages
  const allDeps = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
  };

  const bannedPatterns = [/gpl/i, /agpl/i, /commercial/i];
  for (const depName of Object.keys(allDeps)) {
    for (const pat of bannedPatterns) {
      assert(!pat.test(depName), `Package '${depName}' must not violate permissive open source licensing`);
    }
  }
});

// =============================================================================
// Standalone Runner Block
// =============================================================================
if (process.argv[1] && process.argv[1].includes('test_f35_conformance_forensics_and_raw_data_filter')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    const suiteTests = tests.filter((t) => t.suite === SUITE);
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 35 Conformance Forensics & Raw Data Filter Matrix Suite ---`);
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
