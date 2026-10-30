import { test, assertEqual } from '../harness/testUtils.js';
import { detectDelimiter, parseCsvToEvents } from '../harness/engine.js';

const SUITE = 'Tier 1 - Feature 10: CSV upload wizard, delimiter detection & column mapping';

test(SUITE, 'T1.10.1 - Automatic delimiter detection identifies comma delimiter ","', () => {
  const csv = 'case_id,activity,timestamp\nC1,Submit,2026-09-01 10:00:00';
  const delim = detectDelimiter(csv, 'case_id', 'activity');
  assertEqual(delim, ',', 'Should detect comma delimiter');
});

test(SUITE, 'T1.10.2 - Automatic delimiter detection identifies semicolon delimiter ";"', () => {
  const csv = 'case_id;activity;timestamp;user\nC101;Verify Docs;2026-09-01 10:00:00;Alice';
  const delim = detectDelimiter(csv, 'case_id', 'activity');
  assertEqual(delim, ';', 'Should detect semicolon delimiter');
});

test(SUITE, 'T1.10.3 - Automatic delimiter detection identifies tab delimiter "\\t"', () => {
  const tsv = 'CaseId\tActivityName\tEventTime\n101\tAudit\t2026-09-01 10:00:00';
  const delim = detectDelimiter(tsv, 'CaseId', 'ActivityName');
  assertEqual(delim, '\t', 'Should detect tab delimiter');
});

test(SUITE, 'T1.10.4 - Automatic delimiter detection identifies pipe delimiter "|"', () => {
  const psv = 'order_id|step_name|status_time|operator\nORD-1|Pack|2026-09-01 10:00:00|Warehouse';
  const delim = detectDelimiter(psv, 'order_id', 'step_name');
  assertEqual(delim, '|', 'Should detect pipe delimiter');
});

test(SUITE, 'T1.10.5 - Column mapping identifies target columns regardless of casing or extra quotes', () => {
  const csv = '"CASE_NUMBER","ACTIVITY_TITLE","EVENT_TIMESTAMP"\n"C-99","Review","2026-09-01 10:00:00"';
  const events = parseCsvToEvents(csv, 'case_number', 'activity_title', 'event_timestamp');
  assertEqual(events.length, 1, 'Must parse 1 event');
  assertEqual(events[0].case_id, 'C-99');
  assertEqual(events[0].activity, 'Review');
});
