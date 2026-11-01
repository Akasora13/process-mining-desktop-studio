import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  parseCsvToEvents,
  buildProcessModel,
  loadSampleDatasetSync,
} from '../harness/engine.js';
import type { EventRecord, FilterCriteria } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 12: Multi-dimensional case slicing engine';

const SAMPLE_3_CASES_CSV = `case_id,activity,timestamp
C1,Submit Application,2026-09-01 08:00:00
C1,Verify Documents,2026-09-01 09:00:00
C1,Approve Loan,2026-09-01 10:00:00
C2,Submit Application,2026-09-01 08:30:00
C2,Reject Loan,2026-09-01 09:30:00
C3,Submit Application,2026-09-01 11:00:00
C3,Verify Documents,2026-09-01 12:00:00
C3,Approve Loan,2026-09-01 13:00:00`;

const SAMPLE_ENDPOINTS_CSV = `case_id,activity,timestamp
C1,Online Portal,2026-09-01 08:00:00
C1,Assess,2026-09-01 09:00:00
C1,Disburse,2026-09-01 10:00:00
C2,Branch Walk-in,2026-09-01 08:30:00
C2,Assess,2026-09-01 09:30:00
C2,Disburse,2026-09-01 10:30:00
C3,Online Portal,2026-09-01 11:00:00
C3,Assess,2026-09-01 11:30:00
C3,Cancel,2026-09-01 12:00:00`;

test(SUITE, 'T1.12.1 - Mandatory Activity Crop (CONTAINS)', () => {
  const rawEvents = parseCsvToEvents(SAMPLE_3_CASES_CSV, 'case_id', 'activity', 'timestamp');
  const criteria: FilterCriteria = { mandatoryActivities: ['Verify Documents'] };

  const model = buildProcessModel(rawEvents, 1.0, 1.0, null, false, criteria);

  assertEqual(model.summary.total_cases, 2, 'Should retain exactly 2 cases (C1, C3)');
  assertEqual(model.summary.total_events, 6, 'Should retain 6 events total');
  assert(!model.nodes.some(n => n.id === 'Reject Loan'), 'Reject Loan node must be absent');
  assert(model.nodes.some(n => n.id === 'Verify Documents'), 'Verify Documents node must be present');
  assert(model.nodes.some(n => n.id === 'Approve Loan'), 'Approve Loan node must be present');
});

test(SUITE, 'T1.12.2 - Activity Exclusion Crop (EXCLUDES)', () => {
  const rawEvents = parseCsvToEvents(SAMPLE_3_CASES_CSV, 'case_id', 'activity', 'timestamp');
  const criteria: FilterCriteria = { excludedActivities: ['Reject Loan'] };

  const model = buildProcessModel(rawEvents, 1.0, 1.0, null, false, criteria);

  assertEqual(model.summary.total_cases, 2, 'Should eliminate case C2');
  assert(!model.nodes.some(n => n.id === 'Reject Loan'), 'Reject Loan node must be eliminated');
  assert(!model.edges.some(e => e.id.includes('Reject Loan')), 'Reject Loan transitions must be eliminated');
});

test(SUITE, 'T1.12.3 - Process Endpoints (STARTS_WITH and ENDS_WITH)', () => {
  const rawEvents = parseCsvToEvents(SAMPLE_ENDPOINTS_CSV, 'case_id', 'activity', 'timestamp');
  const criteria: FilterCriteria = {
    startActivities: ['Online Portal'],
    endActivities: ['Disburse'],
  };

  const model = buildProcessModel(rawEvents, 1.0, 1.0, null, false, criteria);

  assertEqual(model.summary.total_cases, 1, 'Only C1 satisfies both endpoints');
  assertEqual(model.variants.length, 1, 'Exactly 1 variant must be retained');
  assertEqual(model.variants[0].activities.join(' -> '), 'Online Portal -> Assess -> Disburse');
});

test(SUITE, 'T1.12.4 - Timeframe / Date Range (BETWEEN)', () => {
  // C1: 2026-09-01 (1788249600..1788264000)
  // C2: 2026-09-02 (1788336000..1788350400)
  // C3: 2026-09-03 (1788422400..1788436800)
  const events: EventRecord[] = [
    { case_id: 'C1', activity: 'A', timestamp: new Date(1788249600 * 1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date(1788264000 * 1000) },
    { case_id: 'C2', activity: 'A', timestamp: new Date(1788336000 * 1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date(1788350400 * 1000) },
    { case_id: 'C3', activity: 'A', timestamp: new Date(1788422400 * 1000) },
    { case_id: 'C3', activity: 'B', timestamp: new Date(1788436800 * 1000) },
  ];

  const criteria: FilterCriteria = { dateRange: [1788300000, 1788380000] };
  const model = buildProcessModel(events, 1.0, 1.0, null, false, criteria);

  assertEqual(model.summary.total_cases, 1, 'Only C2 falls in the Sept 2 range');
  assertEqual(model.summary.total_events, 2, 'C2 has 2 events');
  assertEqual(model.variants[0].sample_case_ids[0], 'C2');
});

test(SUITE, 'T1.12.5 - Throughput / Lead Time Filtering (DURATION >= X / <= Y)', () => {
  const t0 = 1000000000;
  const events: EventRecord[] = [
    // C1: lead time = 300s
    { case_id: 'C1', activity: 'A', timestamp: new Date(t0 * 1000) },
    { case_id: 'C1', activity: 'B', timestamp: new Date((t0 + 300) * 1000) },
    // C2: lead time = 3600s
    { case_id: 'C2', activity: 'A', timestamp: new Date(t0 * 1000) },
    { case_id: 'C2', activity: 'B', timestamp: new Date((t0 + 3600) * 1000) },
    // C3: lead time = 86400s
    { case_id: 'C3', activity: 'A', timestamp: new Date(t0 * 1000) },
    { case_id: 'C3', activity: 'B', timestamp: new Date((t0 + 86400) * 1000) },
  ];

  const criteria: FilterCriteria = {
    minDurationSeconds: 1800,
    maxDurationSeconds: 7200,
  };
  const model = buildProcessModel(events, 1.0, 1.0, null, false, criteria);

  assertEqual(model.summary.total_cases, 1, 'Only C2 has lead time between 1800s and 7200s');
  assertEqual(model.variants[0].sample_case_ids[0], 'C2');
});

test(SUITE, 'T1.12.6 - Case ID Multi-Select / Search (caseIds)', () => {
  const baseModel = loadSampleDatasetSync();
  const criteria: FilterCriteria = { caseIds: ['CASE-102', 'CASE-104'] };

  const model = loadSampleDatasetSync({ filterCriteria: criteria });

  assertEqual(model.summary.total_cases, 2, 'Exactly 2 cases selected');
  const allSampleCases = model.variants.flatMap(v => v.sample_case_ids);
  assert(allSampleCases.every(id => id === 'CASE-102' || id === 'CASE-104'), 'Only selected cases present');
});

test(SUITE, 'T1.12.7 - Compound Slicing Criteria (Combined Multi-Dimension Filter)', () => {
  const criteria: FilterCriteria = {
    mandatoryActivities: ['Assess Loan Risk'],
    excludedActivities: ['Reject Loan'],
    minDurationSeconds: 86400,
    startActivities: ['Submit Application'],
  };

  const model = loadSampleDatasetSync({ filterCriteria: criteria });

  assert(model.summary.total_cases > 0, 'Qualifying cases must exist');
  assert(!model.nodes.some(n => n.id === 'Reject Loan'), 'Reject Loan must be excluded');
  assert(model.nodes.some(n => n.id === 'Assess Loan Risk'), 'Assess Loan Risk must be present');
  for (const v of model.variants) {
    assertEqual(v.activities[0], 'Submit Application', 'Every retained trace starts with Submit Application');
    assert(v.activities.includes('Assess Loan Risk'), 'Every retained trace includes Assess Loan Risk');
    assert(!v.activities.includes('Reject Loan'), 'No retained trace includes Reject Loan');
  }
});

test(SUITE, 'T1.12.8 - Empty Match Boundary Handling (Zero Matching Cases)', () => {
  const criteria: FilterCriteria = {
    mandatoryActivities: ['NonExistentActivity_XYZ'],
  };

  const model = loadSampleDatasetSync({ filterCriteria: criteria });

  assertEqual(model.summary.total_cases, 0, 'total_cases should be 0');
  assertEqual(model.summary.total_events, 0, 'total_events should be 0');
  assertEqual(model.nodes.length, 0, 'nodes should be empty');
  assertEqual(model.edges.length, 0, 'edges should be empty');
  assertEqual(model.variants.length, 0, 'variants should be empty');
  assertEqual(model.summary.avg_case_duration_seconds, 0, 'avg_case_duration_seconds should be 0');
  assertEqual(model.summary.human_avg_case_duration, '0s', 'human_avg_case_duration should be 0s');
});
