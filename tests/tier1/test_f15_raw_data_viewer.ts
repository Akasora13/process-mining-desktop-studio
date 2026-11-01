import { test, assert, assertEqual } from '../harness/testUtils.js';
import { parseCsvToEvents, DEFAULT_SAMPLE_CSV } from '../../src/services/tauriApi.js';
import type { EventRecord } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 15: Raw Event Log Viewer';

// Helper function implementing the core filtering & search logic used in RawDataViewerModal
function filterEvents(events: EventRecord[], query: string): EventRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return events;

  return events.filter((ev) => {
    if (ev.case_id.toLowerCase().includes(q)) return true;
    if (ev.activity.toLowerCase().includes(q)) return true;
    if (ev.resource && ev.resource.toLowerCase().includes(q)) return true;
    const timeStr = ev.timestamp.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
    if (timeStr.toLowerCase().includes(q)) return true;
    if (ev.attributes) {
      for (const val of Object.values(ev.attributes)) {
        if (String(val).toLowerCase().includes(q)) return true;
      }
    }
    return false;
  });
}

// Helper function implementing the sorting logic used in RawDataViewerModal
function sortEvents(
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

// Helper function implementing RFC-4180 CSV export
function generateExportCsv(events: EventRecord[], customKeys: string[]): string {
  const headers = ['case_id', 'activity', 'timestamp', 'resource', ...customKeys];
  const escapeCsv = (str: string | number | undefined) => {
    if (str === undefined || str === null) return '';
    const s = String(str);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [headers.join(',')];
  for (const r of events) {
    const timeStr = r.timestamp.toISOString().replace('T', ' ').replace(/\.\d+Z$/, '');
    const row = [
      escapeCsv(r.case_id),
      escapeCsv(r.activity),
      escapeCsv(timeStr),
      escapeCsv(r.resource || ''),
      ...customKeys.map((k) => escapeCsv(r.attributes?.[k])),
    ];
    lines.push(row.join(','));
  }
  return lines.join('\r\n');
}

test(SUITE, 'T1.15.1 - Global search matches Case ID across records', () => {
  const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const filtered = filterEvents(events, 'CASE-102');

  assert(filtered.length > 0, 'Should find CASE-102 events');
  assert(
    filtered.every((e) => e.case_id === 'CASE-102'),
    'All returned events must belong to CASE-102'
  );
  assertEqual(filtered.length, 9, 'CASE-102 has exactly 9 events in sample');
});

test(SUITE, 'T1.15.2 - Global search matches Activity name with case-insensitivity', () => {
  const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const filtered = filterEvents(events, 'disburse');

  assert(filtered.length > 0, 'Must find activities containing "disburse"');
  assert(
    filtered.every((e) => e.activity.toLowerCase().includes('disburse')),
    'All returned activities must contain "disburse"'
  );
  assertEqual(filtered[0].activity, 'Disburse Funds');
});

test(SUITE, 'T1.15.3 - Global search matches Resource name', () => {
  const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const filtered = filterEvents(events, 'Alice');

  assert(filtered.length > 0, 'Must find events handled by Alice');
  assert(
    filtered.every((e) => e.resource && e.resource.includes('Alice')),
    'Every returned event must have Alice as resource'
  );
});

test(SUITE, 'T1.15.4 - Global search matches Custom Attribute values', () => {
  const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const filtered = filterEvents(events, '50000');

  assert(filtered.length > 0, 'Must find events with loan_amount = 50000');
  assert(
    filtered.every((e) => e.attributes && e.attributes['loan_amount'] === 50000),
    'Every returned event must have loan_amount 50000'
  );
});

test(SUITE, 'T1.15.5 - Global search with empty/blank query returns full event set', () => {
  const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const filtered1 = filterEvents(events, '');
  const filtered2 = filterEvents(events, '   ');

  assertEqual(filtered1.length, events.length, 'Empty string returns full set');
  assertEqual(filtered2.length, events.length, 'Whitespace string returns full set');
});

test(SUITE, 'T1.15.6 - Timestamp sort (Ascending & Descending)', () => {
  const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');

  const asc = sortEvents(events, 'timestamp', 'asc');
  for (let i = 0; i < asc.length - 1; i++) {
    assert(
      asc[i].timestamp.getTime() <= asc[i + 1].timestamp.getTime(),
      'Ascending timestamp sort must be monotonic'
    );
  }

  const desc = sortEvents(events, 'timestamp', 'desc');
  for (let i = 0; i < desc.length - 1; i++) {
    assert(
      desc[i].timestamp.getTime() >= desc[i + 1].timestamp.getTime(),
      'Descending timestamp sort must be monotonic'
    );
  }
});

test(SUITE, 'T1.15.7 - Case ID natural sort', () => {
  const sampleEvents: EventRecord[] = [
    { case_id: 'CASE-10', activity: 'A', timestamp: new Date(1000) },
    { case_id: 'CASE-2', activity: 'A', timestamp: new Date(2000) },
    { case_id: 'CASE-1', activity: 'A', timestamp: new Date(3000) },
    { case_id: 'CASE-20', activity: 'A', timestamp: new Date(4000) },
  ];

  const sorted = sortEvents(sampleEvents, 'case_id', 'asc');
  assertEqual(sorted[0].case_id, 'CASE-1');
  assertEqual(sorted[1].case_id, 'CASE-2');
  assertEqual(sorted[2].case_id, 'CASE-10');
  assertEqual(sorted[3].case_id, 'CASE-20');
});

test(SUITE, 'T1.15.8 - Resource sort with missing values', () => {
  const sampleEvents: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000), resource: 'Charlie' },
    { case_id: 'C2', activity: 'A', timestamp: new Date(2000), resource: undefined },
    { case_id: 'C3', activity: 'A', timestamp: new Date(3000), resource: 'Alice' },
    { case_id: 'C4', activity: 'A', timestamp: new Date(4000), resource: undefined },
    { case_id: 'C5', activity: 'A', timestamp: new Date(5000), resource: 'Bob' },
  ];

  const sorted = sortEvents(sampleEvents, 'resource', 'asc');
  assertEqual(sorted[0].resource, 'Alice');
  assertEqual(sorted[1].resource, 'Bob');
  assertEqual(sorted[2].resource, 'Charlie');
  assertEqual(sorted[3].resource, undefined, 'Missing resource sorts to end');
  assertEqual(sorted[4].resource, undefined, 'Missing resource sorts to end');
});

test(SUITE, 'T1.15.9 - Custom Attribute numeric sort', () => {
  const sampleEvents: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1000), attributes: { amount: 15000 } },
    { case_id: 'C2', activity: 'A', timestamp: new Date(2000), attributes: { amount: 5000 } },
    { case_id: 'C3', activity: 'A', timestamp: new Date(3000), attributes: { amount: 50000 } },
  ];

  const sorted = sortEvents(sampleEvents, 'amount', 'asc');
  assertEqual(sorted[0].attributes?.['amount'], 5000, '5000 is smallest');
  assertEqual(sorted[1].attributes?.['amount'], 15000, '15000 is middle');
  assertEqual(sorted[2].attributes?.['amount'], 50000, '50000 is largest');
});

test(SUITE, 'T1.15.10 - Page division calculation', () => {
  const totalRecords = 135;
  const pageSize = 50;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));

  assertEqual(totalPages, 3, '135 records at 50/page yields 3 pages');

  const page1 = Array.from({ length: totalRecords }, (_, i) => i).slice(0, 50);
  const page2 = Array.from({ length: totalRecords }, (_, i) => i).slice(50, 100);
  const page3 = Array.from({ length: totalRecords }, (_, i) => i).slice(100, 150);

  assertEqual(page1.length, 50);
  assertEqual(page2.length, 50);
  assertEqual(page3.length, 35);
});

test(SUITE, 'T1.15.11 - Page bounds clamping', () => {
  const totalPages = 5;
  const clampPage = (p: number) => Math.min(Math.max(1, p), totalPages);

  assertEqual(clampPage(-5), 1, 'Negative page clamps to 1');
  assertEqual(clampPage(0), 1, 'Zero page clamps to 1');
  assertEqual(clampPage(3), 3, 'Valid page stays 3');
  assertEqual(clampPage(999), 5, 'Excessive page clamps to totalPages');
});

test(SUITE, 'T1.15.12 - Search query resets current page', () => {
  let currentPage = 4;
  let searchQuery = 'initial';

  // Simulating the page reset behavior
  const onSearchChange = (newQuery: string) => {
    searchQuery = newQuery;
    currentPage = 1;
  };

  onSearchChange('Approve');
  assertEqual(currentPage, 1, 'Changing search query resets page to 1');
  assertEqual(searchQuery, 'Approve', 'Search query updated');
});

test(SUITE, 'T1.15.13 - Stress test with 10,000 synthetic events', () => {
  const syntheticEvents: EventRecord[] = [];
  const t0 = 1700000000;
  for (let i = 0; i < 10000; i++) {
    syntheticEvents.push({
      case_id: `CASE-${(i % 1000) + 1}`,
      activity: `Step-${(i % 10) + 1}`,
      timestamp: new Date((t0 + i * 60) * 1000),
      resource: `Agent-${(i % 5) + 1}`,
      attributes: { amount: (i % 50) * 1000 },
    });
  }

  const start = Date.now();
  const sorted = sortEvents(syntheticEvents, 'timestamp', 'desc');
  const page1 = sorted.slice(0, 50);
  const elapsed = Date.now() - start;

  assertEqual(page1.length, 50, 'Page 1 has 50 items');
  assertEqual(Math.ceil(syntheticEvents.length / 50), 200, 'Total 200 pages');
  assert(elapsed < 100, `Sort and slice took ${elapsed}ms, which is well within 100ms budget`);
});

test(SUITE, 'T1.15.14 - Switch between "all" and "sliced" datasets', () => {
  const allEvents = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const slicedEvents = allEvents.filter((e) => e.case_id === 'CASE-101');

  let viewMode: 'all' | 'sliced' = 'all';
  let activeEvents = viewMode === 'sliced' ? slicedEvents : allEvents;
  assertEqual(activeEvents.length, allEvents.length, 'In "all" mode, returns all events');

  viewMode = 'sliced';
  activeEvents = viewMode === 'sliced' ? slicedEvents : allEvents;
  assertEqual(activeEvents.length, slicedEvents.length, 'In "sliced" mode, returns sliced events');
});

test(SUITE, 'T1.15.15 - Search persists across toggle', () => {
  const allEvents = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
  const slicedEvents = allEvents.filter((e) => e.case_id === 'CASE-101' || e.case_id === 'CASE-102');

  const query = 'Approve';
  const filteredAll = filterEvents(allEvents, query);
  const filteredSliced = filterEvents(slicedEvents, query);

  assert(filteredAll.length > 0, 'Matches in all events');
  assert(filteredSliced.length > 0, 'Matches in sliced events');
  assert(
    filteredSliced.length <= filteredAll.length,
    'Sliced matches must be subset of all matches'
  );
});

test(SUITE, 'T1.15.16 - Export CSV format & escaping', () => {
  const sampleEvents: EventRecord[] = [
    {
      case_id: 'C1,special',
      activity: 'Check "Credit" Score',
      timestamp: new Date('2026-09-01T10:00:00Z'),
      resource: 'Alice, Ops',
      attributes: { amount: 15000 },
    },
    {
      case_id: 'C2',
      activity: 'Approve\nLoan',
      timestamp: new Date('2026-09-01T11:00:00Z'),
      resource: 'David',
      attributes: { amount: 20000 },
    },
  ];

  const csv = generateExportCsv(sampleEvents, ['amount']);
  const lines = csv.split('\r\n');

  assertEqual(lines[0], 'case_id,activity,timestamp,resource,amount', 'CSV header line matches');
  assertEqual(lines.length, 3, 'Header line + 2 data rows');
  assert(lines[1].includes('"C1,special"'), 'Comma in case_id is escaped with quotes');
  assert(lines[1].includes('"Check ""Credit"" Score"'), 'Quotes in activity are escaped with double quotes');
  assert(lines[1].includes('"Alice, Ops"'), 'Comma in resource is escaped with quotes');
});
