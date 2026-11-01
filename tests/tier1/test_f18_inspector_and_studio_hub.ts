/**
 * Tier 1 - Feature 18: Dual-Level Inspector & Studio Hub Multi-Tab Sidebar Tests.
 * Verifies Node/Edge detailed metrics extraction, case roster filtering, and tab structure.
 */

import {
  TestRegistry,
  assertEqual,
  assert,
} from '../harness/testUtils.js';
import {
  parseCsvToEvents,
  buildProcessModel,
  sliceEventLog,
} from '../harness/engine.js';
import { DEFAULT_SAMPLE_CSV } from '../../src/services/tauriApi.js';
import type { FilterCriteria } from '../../src/types/processMining.js';

const SUITE = 'Tier 1 - Feature 18: Inspector & Studio Hub Multi-Tab Sidebar';

TestRegistry.register(
  SUITE,
  'T1.18.1 - Element inspector popover computes accurate duration profile and calls count',
  () => {
    const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
    const model = buildProcessModel(events, 1.0, 1.0, null, true);

    const edgeDetails = model.edgeDetails || model.edge_details;
    assert(Boolean(edgeDetails), 'Model must include edgeDetails');
    assert(edgeDetails!.length > 0, 'Must have at least one edge detail');

    // Find a known transition: e.g. Submit Application -> Verify Identity & Documents
    const edge = edgeDetails!.find(
      (e) => e.source === 'Submit Application' && e.target === 'Verify Identity & Documents'
    );
    assert(Boolean(edge), 'Submit -> Verify transition detail must exist');

    assertEqual(edge!.totalCalls, 15, 'Total calls must match known count 15');
    assertEqual(edge!.caseCount, 15, 'Case count must be 15');
    assertEqual(edge!.casePct, 100, 'Case percentage must be 100%');
    assert(edge!.medianDurationSeconds > 0, 'Median duration must be positive');
    assert(edge!.minDurationSeconds <= edge!.medianDurationSeconds, 'Min <= Median invariant');
    assert(edge!.medianDurationSeconds <= edge!.maxDurationSeconds, 'Median <= Max invariant');
    assert(Boolean(edge!.severity), 'Severity status tier must be defined');
  }
);

TestRegistry.register(
  SUITE,
  'T1.18.2 - Node inspector details computes accurate topology degrees and resource allocations',
  () => {
    const events = parseCsvToEvents(
      DEFAULT_SAMPLE_CSV,
      'case_id',
      'activity',
      'timestamp',
      'resource'
    );
    const model = buildProcessModel(events, 1.0, 1.0, null, true);

    const nodeDetails = model.nodeDetails || model.node_details;
    assert(Boolean(nodeDetails), 'Model must include nodeDetails');
    assert(nodeDetails!.length > 0, 'Must have at least one node detail');

    const submitNode = nodeDetails!.find((n) => n.label === 'Submit Application');
    assert(Boolean(submitNode), 'Submit Application node detail must exist');

    assertEqual(submitNode!.inDegree, 0, 'Start activity Submit Application in-degree must be 0');
    assert(submitNode!.outDegree > 0, 'Submit Application out-degree must be > 0');
    assert(submitNode!.caseCount === 15, 'Submit Application must cover all 15 cases');
    assert(submitNode!.resources.length > 0, 'Resources must be populated when resourceCol given');
    assertEqual(submitNode!.resources[0].name, 'System', 'Top resource for submit should be System');
  }
);

TestRegistry.register(
  SUITE,
  'T1.18.3 - Slicing engine filter criteria dynamically restricts case roster',
  () => {
    const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');

    // Filter 1: Drop cases executing "Reject Loan" (EXCLUDES)
    const filter1: FilterCriteria = {
      excludedActivities: ['Reject Loan'],
    };
    const sliced1 = sliceEventLog(events, filter1);
    const model1 = buildProcessModel(sliced1, 1.0, 1.0, null, true);

    // Cases CASE-105, CASE-108, and CASE-111 were rejected, so 15 - 3 = 12 cases
    assertEqual(model1.summary.total_cases, 12, 'Excluding Reject Loan must leave exactly 12 cases');

    // Filter 2: Mandatory activity (CONTAINS "Approve Loan")
    const filter2: FilterCriteria = {
      mandatoryActivities: ['Approve Loan'],
    };
    const sliced2 = sliceEventLog(events, filter2);
    const model2 = buildProcessModel(sliced2, 1.0, 1.0, null, true);

    for (const v of model2.variants) {
      assert(v.activities.includes('Approve Loan'), 'All surviving variants must contain Approve Loan');
    }
  }
);

TestRegistry.register(
  SUITE,
  'T1.18.4 - Case roster search filtering isolates specific case transitions',
  () => {
    const events = parseCsvToEvents(
      DEFAULT_SAMPLE_CSV,
      'case_id',
      'activity',
      'timestamp',
      'resource'
    );
    const model = buildProcessModel(events, 1.0, 1.0, null, true);

    const edgeDetails = model.edgeDetails || model.edge_details;
    const edge = edgeDetails?.find(
      (e) => e.source === 'Submit Application' && e.target === 'Verify Identity & Documents'
    );
    assert(Boolean(edge), 'Edge detail must exist');

    const query = 'CASE-101';
    const filteredCases = edge!.cases.filter((c) => c.caseId.includes(query));
    assertEqual(filteredCases.length, 1, 'Only CASE-101 should match');
    assertEqual(filteredCases[0].caseId, 'CASE-101', 'Case ID must be CASE-101');
  }
);

TestRegistry.register(
  SUITE,
  'T1.18.5 - Dual-Level Inspector severity grading matches bottleneck duration ratio',
  () => {
    const events = parseCsvToEvents(DEFAULT_SAMPLE_CSV, 'case_id', 'activity', 'timestamp');
    const model = buildProcessModel(events, 1.0, 1.0, null, true);

    const edgeDetails = model.edgeDetails || model.edge_details || [];
    assert(edgeDetails.length > 0, 'Must have edge details');

    // Assess Loan Risk -> Manager Approval has massive multi-day delay
    const bottleneckEdge = edgeDetails.find(
      (e) => e.source === 'Assess Loan Risk' && e.target === 'Manager Approval'
    );
    assert(Boolean(bottleneckEdge), 'Assess -> Manager Approval edge must exist');
    assert(
      bottleneckEdge!.severity === 'bottleneck' || bottleneckEdge!.severity === 'moderate',
      'Assess -> Manager must be classified as delayed'
    );
  }
);
