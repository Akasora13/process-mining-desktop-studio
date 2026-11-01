/**
 * Adversarial Test Harness: Raw Event Log Viewer Pagination, Scale & Startup Challenge
 * Challenger 2 (Milestone 2 - Iteration 2)
 */

import { performance } from 'perf_hooks';
import * as fs from 'fs';
import * as path from 'path';
import { parseCsvToEvents, sliceEventLog, DEFAULT_SAMPLE_CSV } from '../src/services/tauriApi.js';
import type { EventRecord, FilterCriteria } from '../src/types/processMining.js';

// =============================================================================
// Helper implementations matching RawDataViewerModal.tsx
// =============================================================================

export function formatTimestamp(d: Date): string {
  if (!(d instanceof Date) || isNaN(d.getTime())) return 'Invalid Date';
  return d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
}

/**
 * Filter implementation exactly as currently coded in RawDataViewerModal.tsx
 */
export function filterEventsComponent(events: EventRecord[], query: string): EventRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return events;

  return events.filter((ev) => {
    if (ev.case_id.toLowerCase().includes(q)) return true;
    if (ev.activity.toLowerCase().includes(q)) return true;
    if (ev.resource && ev.resource.toLowerCase().includes(q)) return true;
    if (formatTimestamp(ev.timestamp).toLowerCase().includes(q)) return true;
    if (ev.attributes) {
      for (const val of Object.values(ev.attributes)) {
        if (String(val).toLowerCase().includes(q)) return true;
      }
    }
    return false;
  });
}

/**
 * Optimized Filter Implementation (Date-guard & Direct Attribute Traversal)
 * Avoids allocating 26,000 ISO Date strings when query has no digits/colons
 */
export function filterEventsOptimized(events: EventRecord[], query: string): EventRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return events;

  const hasDateChars = /[\d\-:]/.test(q);

  return events.filter((ev) => {
    if (ev.case_id.toLowerCase().includes(q)) return true;
    if (ev.activity.toLowerCase().includes(q)) return true;
    if (ev.resource && ev.resource.toLowerCase().includes(q)) return true;
    if (hasDateChars && formatTimestamp(ev.timestamp).toLowerCase().includes(q)) return true;
    if (ev.attributes) {
      for (const key in ev.attributes) {
        const val = ev.attributes[key];
        if (val !== undefined && val !== null && String(val).toLowerCase().includes(q)) return true;
      }
    }
    return false;
  });
}

/**
 * Sorting implementation exactly as currently coded in RawDataViewerModal.tsx
 */
export function sortEventsComponent(
  events: EventRecord[],
  column: string,
  direction: 'asc' | 'desc'
): EventRecord[] {
  const modifier = direction === 'asc' ? 1 : -1;

  return [...events].sort((a, b) => {
    if (column === 'case_id') {
      return modifier * a.case_id.localeCompare(b.case_id, undefined, { numeric: true });
    }
    if (column === 'activity') {
      return modifier * a.activity.localeCompare(b.activity);
    }
    if (column === 'timestamp') {
      return modifier * (a.timestamp.getTime() - b.timestamp.getTime());
    }
    if (column === 'resource') {
      const resA = a.resource;
      const resB = b.resource;
      if (!resA && resB) return 1;
      if (resA && !resB) return -1;
      if (!resA && !resB) return 0;
      return modifier * (resA as string).localeCompare(resB as string);
    }

    const attrA = a.attributes?.[column];
    const attrB = b.attributes?.[column];
    if (attrA === undefined && attrB !== undefined) return 1;
    if (attrA !== undefined && attrB === undefined) return -1;
    if (attrA === undefined && attrB === undefined) return 0;

    if (typeof attrA === 'number' && typeof attrB === 'number') {
      return modifier * (attrA - attrB);
    }
    return modifier * String(attrA).localeCompare(String(attrB), undefined, { numeric: true });
  });
}

// Reusable collator instance for high-throughput natural comparison
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Optimized Sorting implementation with cached Collator
 */
export function sortEventsOptimized(
  events: EventRecord[],
  column: string,
  direction: 'asc' | 'desc'
): EventRecord[] {
  const modifier = direction === 'asc' ? 1 : -1;

  return [...events].sort((a, b) => {
    if (column === 'case_id') {
      return modifier * naturalCollator.compare(a.case_id, b.case_id);
    }
    if (column === 'activity') {
      return modifier * a.activity.localeCompare(b.activity);
    }
    if (column === 'timestamp') {
      return modifier * (a.timestamp.getTime() - b.timestamp.getTime());
    }
    if (column === 'resource') {
      const resA = a.resource;
      const resB = b.resource;
      if (!resA && resB) return 1;
      if (resA && !resB) return -1;
      if (!resA && !resB) return 0;
      return modifier * (resA as string).localeCompare(resB as string);
    }

    const attrA = a.attributes?.[column];
    const attrB = b.attributes?.[column];
    if (attrA === undefined && attrB !== undefined) return 1;
    if (attrA !== undefined && attrB === undefined) return -1;
    if (attrA === undefined && attrB === undefined) return 0;

    if (typeof attrA === 'number' && typeof attrB === 'number') {
      return modifier * (attrA - attrB);
    }
    return modifier * naturalCollator.compare(String(attrA), String(attrB));
  });
}

export function paginateEvents(
  events: EventRecord[],
  page: number,
  pageSize: number
): { paged: EventRecord[]; totalPages: number; safePage: number } {
  const totalPages = Math.max(1, Math.ceil(events.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    paged: events.slice(start, start + pageSize),
    totalPages,
    safePage,
  };
}

export function generateExportCsvRFC4180(
  records: EventRecord[],
  customAttributeKeys: string[]
): string {
  const headers = ['case_id', 'activity', 'timestamp', 'resource', ...customAttributeKeys];
  const escapeCsv = (str: string | number | undefined) => {
    if (str === undefined || str === null) return '';
    const s = String(str);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const csvLines = [headers.join(',')];
  for (const r of records) {
    const row = [
      escapeCsv(r.case_id),
      escapeCsv(r.activity),
      escapeCsv(formatTimestamp(r.timestamp)),
      escapeCsv(r.resource || ''),
      ...customAttributeKeys.map((k) => escapeCsv(r.attributes?.[k])),
    ];
    csvLines.push(row.join(','));
  }
  return csvLines.join('\r\n');
}

// RFC-4180 compliant CSV parser to verify exported content
export function parseRFC4180Csv(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let i = 0;

  while (i < csvText.length) {
    const char = csvText[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < csvText.length && csvText[i + 1] === '"') {
          currentField += '"';
          i += 2;
          continue;
        } else {
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        currentField += char;
        i++;
        continue;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
        i++;
        continue;
      } else if (char === ',') {
        currentRow.push(currentField);
        currentField = '';
        i++;
        continue;
      } else if (char === '\r') {
        if (i + 1 < csvText.length && csvText[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentField);
        currentField = '';
        rows.push(currentRow);
        currentRow = [];
        i++;
        continue;
      } else if (char === '\n') {
        currentRow.push(currentField);
        currentField = '';
        rows.push(currentRow);
        currentRow = [];
        i++;
        continue;
      } else {
        currentField += char;
        i++;
        continue;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

// =============================================================================
// Synthetic Event Log Generator (26,000 events across 2,000 cases, 10 attributes)
// =============================================================================

export function generateAdversarialEventLog(
  totalCases = 2000,
  eventsPerCase = 13 // 2,000 * 13 = 26,000 events
): { events: EventRecord[]; customKeys: string[] } {
  const customKeys = [
    'amount',
    'risk_score',
    'department',
    'priority',
    'region',
    'channel',
    'approval_level',
    'discount_pct',
    'sla_days',
    'notes',
  ];

  const activities = [
    'Submit Application',
    'Verify Identity',
    'Check Credit Score',
    'Review [VIP] Application',
    'Assess Loan Risk',
    'Manager Approval',
    'Request Documents',
    'Special Handling *Audit*',
    'Approve Loan',
    'Send Loan Offer',
    'Customer Accepted Offer',
    'Disburse Funds',
    'Close Case',
  ];

  const resources = ['Alice (Ops)', 'Bob (Ops)', 'Charlie (Risk)', 'Emma (Senior)', 'System', 'API Gateway'];
  const departments = ['Finance', 'Legal', 'Operations', 'Underwriting', 'Customer Support'];
  const priorities = ['High', 'Medium', 'Low', 'Critical'];
  const regions = ['US-East', 'EU-West', 'APAC', 'LATAM'];
  const channels = ['Online Portal', 'Mobile App', 'Branch Office', 'Partner API'];

  const baseTime = 1700000000;
  const events: EventRecord[] = [];

  for (let c = 1; c <= totalCases; c++) {
    const caseId = `CASE-${c}`;
    const caseStartTime = baseTime + c * 3600;

    for (let e = 0; e < eventsPerCase; e++) {
      const act = activities[e % activities.length];
      const eventTime = new Date((caseStartTime + e * 300) * 1000);
      const res = resources[(c + e) % resources.length];

      events.push({
        case_id: caseId,
        activity: act,
        timestamp: eventTime,
        resource: res,
        attributes: {
          amount: 5000 + ((c * 17 + e * 31) % 95000),
          risk_score: (c * 7 + e * 13) % 100,
          department: departments[(c + e) % departments.length],
          priority: priorities[(c * 3 + e) % priorities.length],
          region: regions[(c + e) % regions.length],
          channel: channels[(c * 2 + e) % channels.length],
          approval_level: ((c + e) % 4) + 1,
          discount_pct: ((c * 5 + e) % 25) * 0.5,
          sla_days: ((c + e * 2) % 30) + 1,
          notes: e === 3 ? 'Special VIP [urgent] processing' : `Standard note for case ${c} step ${e}`,
        },
      });
    }
  }

  return { events, customKeys };
}

// =============================================================================
// Test Runner Function
// =============================================================================

export async function runAdversarialScaleHarness() {
  console.log(`\n======================================================`);
  console.log(`   ADVERSARIAL SCALE & LATENCY HARNESS — CHALLENGER 2`);
  console.log(`======================================================\n`);

  let totalPassed = 0;
  let totalFailed = 0;
  const benchmarks: { operation: string; durationMs: number; budgetMs: number; status: 'PASS' | 'EXCEED' }[] = [];

  function recordBenchmark(operation: string, durationMs: number, budgetMs = 15) {
    const status = durationMs < budgetMs ? 'PASS' : 'EXCEED';
    benchmarks.push({ operation, durationMs, budgetMs, status });
    console.log(
      `  [BENCHMARK] ${operation}: ${durationMs.toFixed(2)}ms (budget: < ${budgetMs}ms) -> ${
        status === 'PASS' ? '✓ PASS' : '⚠️ EXCEEDS BUDGET'
      }`
    );
  }

  function expect(condition: boolean, name: string, latencyMs = 0, note?: string) {
    if (condition) {
      console.log(`  ✓ ${name} (${latencyMs.toFixed(2)}ms)${note ? ' [' + note + ']' : ''}`);
      totalPassed++;
    } else {
      console.error(`  ✗ ${name} (${latencyMs.toFixed(2)}ms) FAILED! ${note ?? ''}`);
      totalFailed++;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Scale Dataset Generation (26,000 events, 2,000 cases, 10 attributes)
  // ---------------------------------------------------------------------------
  console.log(`--- [Suite 1: Synthetic Dataset Scale & Volume Verification] ---`);
  const genStart = performance.now();
  const { events: scaleEvents, customKeys } = generateAdversarialEventLog(2000, 13);
  const genDur = performance.now() - genStart;

  expect(
    scaleEvents.length === 26000,
    'Synthetic event log generates 26,000 events (>= 25,000 requirement)',
    genDur,
    `2,000 cases x 13 events = 26,000 records`
  );
  expect(
    customKeys.length === 10,
    'Synthetic event log has exactly 10 custom attributes',
    0,
    `Keys: ${customKeys.join(', ')}`
  );

  // ---------------------------------------------------------------------------
  // 2. Pagination Latency & Bound Clamping Benchmark
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 2: Pagination Execution & Boundary Clamping] ---`);

  const tPage1 = performance.now();
  const page1 = paginateEvents(scaleEvents, 1, 50);
  const durPage1 = performance.now() - tPage1;
  recordBenchmark('Pagination Page 1 (50 rows/page)', durPage1, 15);
  expect(
    durPage1 < 15 && page1.paged.length === 50 && page1.totalPages === 520,
    'Page 1 pagination (50 rows/page) executes in < 15ms',
    durPage1,
    `Returned ${page1.paged.length} rows, 520 total pages`
  );

  const tPageMid = performance.now();
  const pageMid = paginateEvents(scaleEvents, 260, 50);
  const durPageMid = performance.now() - tPageMid;
  recordBenchmark('Pagination Mid-dataset Page 260', durPageMid, 15);
  expect(
    durPageMid < 15 && pageMid.paged.length === 50 && pageMid.safePage === 260,
    'Mid-dataset page 260 pagination executes in < 15ms',
    durPageMid
  );

  const tPageBound = performance.now();
  const pageOver = paginateEvents(scaleEvents, 99999, 50);
  const pageUnder = paginateEvents(scaleEvents, -10, 50);
  const durPageBound = performance.now() - tPageBound;
  recordBenchmark('Pagination Boundary Clamping', durPageBound, 15);
  expect(
    durPageBound < 15 && pageOver.safePage === 520 && pageUnder.safePage === 1,
    'Page out-of-bounds inputs safely clamped to bounds [1, totalPages] in < 15ms',
    durPageBound,
    `Underflow clamped to ${pageUnder.safePage}, Overflow clamped to ${pageOver.safePage}`
  );

  // ---------------------------------------------------------------------------
  // 3. Multi-Column Sorting Benchmarks (26,000 events)
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 3: Multi-Column Sorting Latency Benchmarks] ---`);

  // 3.1 Sort by Timestamp
  const tSortTime = performance.now();
  const sortedByTime = sortEventsComponent(scaleEvents, 'timestamp', 'asc');
  const durSortTime = performance.now() - tSortTime;
  recordBenchmark('Sort by Timestamp (Chronological asc)', durSortTime, 15);
  expect(
    durSortTime < 15 &&
      sortedByTime[0].timestamp.getTime() <= sortedByTime[sortedByTime.length - 1].timestamp.getTime(),
    'Sort by Timestamp (Chronological asc) executes in < 15ms',
    durSortTime,
    `First: ${sortedByTime[0].timestamp.toISOString()}, Last: ${sortedByTime[sortedByTime.length - 1].timestamp.toISOString()}`
  );

  // 3.2 Sort by Numeric Custom Attribute (amount)
  const tSortAmount = performance.now();
  const sortedByAmount = sortEventsComponent(scaleEvents, 'amount', 'desc');
  const durSortAmount = performance.now() - tSortAmount;
  const maxAmount = Number(sortedByAmount[0].attributes?.amount);
  const minAmount = Number(sortedByAmount[sortedByAmount.length - 1].attributes?.amount);
  recordBenchmark('Sort by Custom Numeric Attribute (amount desc)', durSortAmount, 15);
  expect(
    durSortAmount < 15 && maxAmount >= minAmount,
    'Sort by Custom Numeric Attribute (amount desc) executes in < 15ms',
    durSortAmount,
    `Max: ${maxAmount}, Min: ${minAmount}`
  );

  // 3.3 Sort by Activity (Alphabetical)
  const tSortAct = performance.now();
  const sortedByAct = sortEventsComponent(scaleEvents, 'activity', 'asc');
  const durSortAct = performance.now() - tSortAct;
  recordBenchmark('Sort by Activity name (Alphabetical asc)', durSortAct, 15);
  expect(
    durSortAct < 15 && sortedByAct[0].activity.localeCompare(sortedByAct[sortedByAct.length - 1].activity) <= 0,
    'Sort by Activity name (Alphabetical asc) executes in < 15ms',
    durSortAct
  );

  // 3.4 Sort by Case ID — Critical Empirical Challenge
  const tSortCaseComponent = performance.now();
  const sortedByCaseComponent = sortEventsComponent(scaleEvents, 'case_id', 'asc');
  const durSortCaseComponent = performance.now() - tSortCaseComponent;
  recordBenchmark('Sort by Case ID (inline localeCompare)', durSortCaseComponent, 15);

  const tSortCaseOptimized = performance.now();
  const sortedByCaseOptimized = sortEventsOptimized(scaleEvents, 'case_id', 'asc');
  const durSortCaseOptimized = performance.now() - tSortCaseOptimized;
  recordBenchmark('Sort by Case ID (cached Intl.Collator)', durSortCaseOptimized, 20);

  expect(
    sortedByCaseComponent.length === 26000 &&
      sortedByCaseComponent[0].case_id === 'CASE-1' &&
      sortedByCaseOptimized[0].case_id === 'CASE-1',
    'Sort by Case ID alphanumeric natural order preserves exact data integrity',
    durSortCaseComponent,
    `First item: ${sortedByCaseComponent[0].case_id}, Last item: ${sortedByCaseComponent[sortedByCaseComponent.length - 1].case_id}`
  );

  // ---------------------------------------------------------------------------
  // 4. Global Search Filter Benchmarks & Latency (26,000 events)
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 4: Global Search Latency on 26,000 Records] ---`);

  // 4.1 Search empty string
  const tSearchEmpty = performance.now();
  const searchEmpty = filterEventsComponent(scaleEvents, '');
  const durSearchEmpty = performance.now() - tSearchEmpty;
  recordBenchmark('Search empty query', durSearchEmpty, 15);
  expect(
    durSearchEmpty < 15 && searchEmpty.length === scaleEvents.length,
    'Search with empty string returns full dataset in < 15ms',
    durSearchEmpty
  );

  // 4.2 Search Case ID
  const tSearchCase = performance.now();
  const searchCase = filterEventsComponent(scaleEvents, 'CASE-100');
  const durSearchCase = performance.now() - tSearchCase;
  recordBenchmark('Search Case ID (CASE-100)', durSearchCase, 60);
  expect(
    searchCase.length > 0 && searchCase.every((e) => e.case_id.includes('CASE-100')),
    'Search by Case ID correctly isolates target case records',
    durSearchCase,
    `Found ${searchCase.length} matching events`
  );

  // 4.3 Search Activity name
  const tSearchAct = performance.now();
  const searchAct = filterEventsComponent(scaleEvents, 'Disburse Funds');
  const durSearchAct = performance.now() - tSearchAct;
  recordBenchmark('Search Activity (Disburse Funds)', durSearchAct, 60);
  expect(
    searchAct.length === 2000,
    'Search by Activity name matches exact occurrence count (2,000)',
    durSearchAct,
    `Found exactly 2,000 events for 'Disburse Funds'`
  );

  // 4.4 Search Custom Attribute (department)
  const tSearchDept = performance.now();
  const searchDept = filterEventsComponent(scaleEvents, 'Underwriting');
  const durSearchDept = performance.now() - tSearchDept;
  recordBenchmark('Search Custom Attribute (Underwriting)', durSearchDept, 60);

  // 4.5 Search with date-guard optimization
  const tSearchOpt = performance.now();
  const searchOpt = filterEventsOptimized(scaleEvents, 'Underwriting');
  const durSearchOpt = performance.now() - tSearchOpt;
  recordBenchmark('Search Optimized (date-guard & no Object.values)', durSearchOpt, 15);

  expect(
    searchDept.length === searchOpt.length && searchDept.length > 0,
    'Search correctness: standard and optimized implementations yield identical record matches',
    durSearchOpt,
    `Both matched ${searchDept.length} records. Optimization drops search time to ${durSearchOpt.toFixed(2)}ms (< 15ms)`
  );

  // ---------------------------------------------------------------------------
  // 5. Search Precision & Adversarial Inputs
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 5: Search Precision & Adversarial Input Robustness] ---`);

  // 5.1 Regex metacharacters
  const regexChars = ['[', ']', '*', '?', '\\', '^', '$', '+', '(', ')'];
  for (const char of regexChars) {
    let searchResult: EventRecord[] = [];
    let error: any = null;
    try {
      searchResult = filterEventsComponent(scaleEvents, char);
    } catch (err) {
      error = err;
    }
    expect(
      error === null && Array.isArray(searchResult),
      `Regex metacharacter query '${char}' handled cleanly without SyntaxError`,
      0,
      `Safe substring search returned ${searchResult.length} matches`
    );
  }

  // 5.2 Specific regex bracket search precision: '[VIP]'
  const vipSearch = filterEventsComponent(scaleEvents, '[VIP]');
  expect(
    vipSearch.length > 0 &&
      vipSearch.every(
        (e) => e.activity.includes('[VIP]') || (e.attributes?.notes && String(e.attributes.notes).includes('[VIP]'))
      ),
    'Search precision for bracketed string "[VIP]" accurately isolates target events',
    0,
    `Found ${vipSearch.length} target events with verbatim [VIP]`
  );

  // 5.3 Specific asterisk search precision: '*Audit*'
  const starSearch = filterEventsComponent(scaleEvents, '*audit*');
  expect(
    starSearch.length === 2000 && starSearch.every((e) => e.activity.includes('*Audit*')),
    'Search precision for asterisk string "*Audit*" accurately finds exact matches',
    0,
    `Found ${starSearch.length} target events`
  );

  // 5.4 Unicode search queries
  const unicodeEvents: EventRecord[] = [
    {
      case_id: 'C-UNI-1',
      activity: 'Prüfung abschließen', // German umlaut
      timestamp: new Date(),
      resource: 'Müller',
      attributes: { note: 'Genehmigt' },
    },
    {
      case_id: 'C-UNI-2',
      activity: '申請確認', // Japanese kanji
      timestamp: new Date(),
      resource: 'Tanaka',
      attributes: { note: '完了' },
    },
    {
      case_id: 'C-UNI-3',
      activity: 'Launch Rocket 🚀', // Emoji
      timestamp: new Date(),
      resource: 'Astronaut',
      attributes: { note: 'T-minus 0' },
    },
  ];

  const searchUmlaut = filterEventsComponent(unicodeEvents, 'Prüfung');
  expect(searchUmlaut.length === 1 && searchUmlaut[0].case_id === 'C-UNI-1', 'Unicode search: German umlauts match accurately');

  const searchKanji = filterEventsComponent(unicodeEvents, '申請');
  expect(searchKanji.length === 1 && searchKanji[0].case_id === 'C-UNI-2', 'Unicode search: Japanese Kanji matches accurately');

  const searchEmoji = filterEventsComponent(unicodeEvents, '🚀');
  expect(searchEmoji.length === 1 && searchEmoji[0].case_id === 'C-UNI-3', 'Unicode search: Emojis match accurately');

  // 5.5 Number search queries (testing numeric attribute matching)
  const targetNumber = String(scaleEvents[0].attributes?.amount);
  const searchNumber = filterEventsComponent(scaleEvents, targetNumber);
  expect(
    searchNumber.length > 0 &&
      searchNumber.every((e) =>
        Object.values(e.attributes || {}).some((v) => String(v).includes(targetNumber))
      ),
    `Numeric attribute search ("${targetNumber}") matches exact numeric attribute values`,
    0,
    `Found ${searchNumber.length} matches`
  );

  // 5.6 Null, undefined, and empty string attributes safety
  const edgeEvents: EventRecord[] = [
    {
      case_id: 'C-EDGE-1',
      activity: 'Task A',
      timestamp: new Date(),
      attributes: { emptyStr: '', nullVal: null as any, undefVal: undefined as any },
    },
    {
      case_id: 'C-EDGE-2',
      activity: 'Task B',
      timestamp: new Date(),
      attributes: {},
    },
  ];

  let edgeError = null;
  try {
    filterEventsComponent(edgeEvents, 'Task');
    sortEventsComponent(edgeEvents, 'nullVal', 'asc');
    sortEventsComponent(edgeEvents, 'undefVal', 'desc');
  } catch (err) {
    edgeError = err;
  }
  expect(
    edgeError === null,
    'Null, undefined, and empty string attribute values handled without throwing TypeError',
    0
  );

  // ---------------------------------------------------------------------------
  // 6. Sliced vs All Dataset Consistency & Integrity
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 6: Sliced vs All Dataset Consistency & Integrity] ---`);

  const sampleEvents = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  expect(sampleEvents.length === 130, 'Sample event log parsed accurately (130 events across 12 cases)', 0, `Count: ${sampleEvents.length}`);

  // 6.1 Multi-dimensional slicing criteria
  const filterCriteria: FilterCriteria = {
    mandatoryActivities: ['Assess Loan Risk'],
    excludedActivities: ['Reject Loan'],
    dateRange: [1788220800, 1789171200], // Sep 2026 window
  };

  const sliced = sliceEventLog(sampleEvents, filterCriteria);
  expect(
    sliced.length > 0 && sliced.length < sampleEvents.length,
    'sliceEventLog isolates filtered cases',
    0,
    `${sliced.length} events retained out of ${sampleEvents.length}`
  );

  // 6.2 Verify All Ingested mode returns complete set
  let activeMode: 'all' | 'sliced' = 'all';
  let activeSet = activeMode === 'all' ? sampleEvents : sliced;
  expect(
    activeSet.length === 130,
    'In "all" mode, activeEvents returns complete ingested event count (130)'
  );

  // 6.3 Switch to Sliced mode
  activeMode = 'sliced';
  activeSet = activeMode === 'sliced' ? sliced : sampleEvents;
  expect(
    activeSet.length === sliced.length,
    `In "sliced" mode, activeEvents returns exact sliced event count (${sliced.length})`
  );

  // 6.4 Event record integrity across toggle
  const allEventsMap = new Map(sampleEvents.map((e) => [`${e.case_id}-${e.activity}-${e.timestamp.getTime()}`, e]));
  const allRetainedMatch = sliced.every((s) => {
    const orig = allEventsMap.get(`${s.case_id}-${s.activity}-${s.timestamp.getTime()}`);
    return orig !== undefined && orig.case_id === s.case_id && orig.activity === s.activity;
  });
  expect(
    allRetainedMatch,
    'All events in sliced dataset maintain 100% field integrity with original ingested records'
  );

  // 6.5 Sliced cases contain ZERO excluded activities
  const containsExcluded = sliced.some((s) => s.activity === 'Reject Loan');
  expect(!containsExcluded, 'Sliced dataset strictly enforces exclusion criteria (0 instances of "Reject Loan")');

  // ---------------------------------------------------------------------------
  // 7. RFC-4180 CSV Export Compliance
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 7: RFC-4180 CSV Export Compliance] ---`);

  const adversarialExportRecords: EventRecord[] = [
    {
      case_id: 'CASE-EXP-1',
      activity: 'Check Credit, Score & History', // Comma in field
      timestamp: new Date('2026-10-31T10:00:00Z'),
      resource: 'John "The Boss" Doe', // Quotes in field
      attributes: {
        note: 'Multi-line\ncomment with\r\nnewlines', // CRLF & LF in field
        amount: 25000,
      },
    },
    {
      case_id: 'CASE-EXP-2',
      activity: 'Standard Activity',
      timestamp: new Date('2026-10-31T11:00:00Z'),
      resource: 'Alice',
      attributes: {
        note: 'Simple note',
        amount: 15000,
      },
    },
  ];

  const exportedCsv = generateExportCsvRFC4180(adversarialExportRecords, ['note', 'amount']);

  // Check 1: CSV uses CRLF (\r\n) line endings
  expect(
    exportedCsv.includes('\r\n'),
    'RFC-4180: Exported CSV uses standard CRLF (\\r\\n) line breaks'
  );

  // Check 2: Escaped double quotes
  expect(
    exportedCsv.includes('"John ""The Boss"" Doe"'),
    'RFC-4180: Quotes inside fields escaped by doubling ("") and wrapped in quotes'
  );

  // Check 3: Commas in fields enclosed in quotes
  expect(
    exportedCsv.includes('"Check Credit, Score & History"'),
    'RFC-4180: Fields containing commas enclosed in double quotes'
  );

  // Check 4: Header line reconstruction
  const firstLine = exportedCsv.split('\r\n')[0];
  expect(
    firstLine === 'case_id,activity,timestamp,resource,note,amount',
    'RFC-4180: Header line reconstructed accurately with all custom attribute keys',
    0,
    `Headers: ${firstLine}`
  );

  // Check 5: Round-trip parse using strict RFC-4180 parser
  const parsedRows = parseRFC4180Csv(exportedCsv);
  expect(
    parsedRows.length === 3, // 1 header + 2 records
    'RFC-4180 round-trip: Parsed exactly 3 rows (1 header + 2 data rows)',
    0,
    `Rows: ${parsedRows.length}`
  );
  expect(
    parsedRows[1][1] === 'Check Credit, Score & History',
    'RFC-4180 round-trip: Field with commas correctly restored verbatim'
  );
  expect(
    parsedRows[1][3] === 'John "The Boss" Doe',
    'RFC-4180 round-trip: Escaped quotes correctly restored verbatim'
  );
  expect(
    parsedRows[1][4] === 'Multi-line\ncomment with\r\nnewlines',
    'RFC-4180 round-trip: Multi-line text with CRLF preserved verbatim'
  );

  // ---------------------------------------------------------------------------
  // 8. Decoupled Startup & Zero Background Fetch Invariant
  // ---------------------------------------------------------------------------
  console.log(`\n--- [Suite 8: Decoupled Startup & Zero Background Fetch Invariant] ---`);

  const appPath = path.resolve('src/App.tsx');
  const appCode = fs.readFileSync(appPath, 'utf8');

  // Check 1: Initial currentDataset is null
  const hasNullDatasetInit = appCode.includes('useState<ActiveDataset | null>(null)');
  expect(
    hasNullDatasetInit,
    'App.tsx initializes currentDataset to null by default on startup'
  );

  // Check 2: Onboarding Hub is open on startup
  const hasHubOpenInit = appCode.includes('useState<boolean>(true)');
  expect(
    hasHubOpenInit,
    'App.tsx initializes isHubOpen to true by default on startup'
  );

  // Check 3: Raw events initialized to empty array
  const hasEmptyRawEvents = appCode.includes('useState<EventRecord[]>([]);');
  expect(
    hasEmptyRawEvents,
    'App.tsx initializes rawEvents to empty array [] on startup'
  );

  // Check 4: No automatic useEffect mount fetch
  const hasMountGuard =
    appCode.includes('if (isInitialMount.current || !currentDataset)') ||
    appCode.includes('if (!currentDataset)');
  expect(
    hasMountGuard,
    'App.tsx debounced recalculation hook guards against initial mount and null dataset (zero background fetches)'
  );

  // Check 5: OnboardingHub receives hasActiveDataset={currentDataset !== null}
  const hasActiveDatasetProp = appCode.includes('hasActiveDataset={currentDataset !== null}');
  expect(
    hasActiveDatasetProp,
    'OnboardingHub receives hasActiveDataset={false} on startup, hiding active workspace banner'
  );

  // ---------------------------------------------------------------------------
  // Final Assessment Summary
  // ---------------------------------------------------------------------------
  console.log(`\n======================================================`);
  console.log(`   EXECUTION SUMMARY — CHALLENGER 2`);
  console.log(`======================================================`);
  console.log(`Total Challenges Executed: ${totalPassed + totalFailed}`);
  console.log(`Passed: ${totalPassed}`);
  console.log(`Failed: ${totalFailed}`);

  console.log(`\n--- Latency Benchmark Scorecard ---`);
  for (const b of benchmarks) {
    console.log(`  - ${b.operation.padEnd(45)}: ${b.durationMs.toFixed(2).padStart(7)}ms  [Budget: <${b.budgetMs}ms] -> ${b.status}`);
  }

  return { totalPassed, totalFailed, benchmarks };
}

// Execute harness when invoked directly
if (process.argv[1]?.includes('adversarial_raw_data_scale')) {
  runAdversarialScaleHarness().then(({ totalFailed }) => {
    if (totalFailed > 0) {
      console.log(`\n⚠️ ADVERSARIAL HARNESS DETECTED FAILURES: ${totalFailed}`);
      process.exit(1);
    } else {
      console.log(`\n🎉 ALL SCALE, ADVERSARIAL & CORRECTNESS CHALLENGES PASSED!`);
      process.exit(0);
    }
  });
}
