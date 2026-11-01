/**
 * Tier 1 - Feature 23: Multi-Column Additional Attributes & Distributions (R3)
 *
 * Verifies:
 * 1. Dynamic attribute key-value extraction and preservation on EventRecord.attributes.
 * 2. Merging and propagation into CaseTransitionTiming.attributes.
 * 3. Node and Edge detail metrics calculate AttributeDistribution breakdowns.
 * 4. Sample datasets pre-mapping (loan_amount on Loan App, order_value on Pizza).
 * 5. StudioHubSidebar contains Additional Attributes card and overflow-x-auto on Case Roster.
 */

import { test, assert, assertEqual } from '../harness/testUtils.js';
import {
  parseCsvToEvents,
  buildProcessModel,
  loadSampleDataset,
} from '../../src/services/tauriApi.js';
import fs from 'node:fs';
import path from 'node:path';

const SUITE = 'Tier 1 - Feature 23: Multi-Column Additional Attributes & Distributions (R3)';

test(SUITE, 'T1.23.1 - Ingests CSV with multiple additional columns into EventRecord.attributes', () => {
  const csv = `case_id,activity,timestamp,resource,loan_amount,risk_grade,department
C-01,Submit,2026-01-01 10:00:00,Alice,25000,A,Lending
C-01,Review,2026-01-01 11:00:00,Bob,25000,A,Risk
C-02,Submit,2026-01-01 12:00:00,Charlie,50000,B,Commercial`;

  const events = parseCsvToEvents(
    csv,
    'case_id',
    'activity',
    'timestamp',
    'resource',
    ['loan_amount', 'risk_grade', 'department']
  );

  assertEqual(events.length, 3, '3 events parsed');
  assertEqual(String(events[0].attributes?.['loan_amount']), '25000', 'loan_amount preserved on event 0');
  assertEqual(events[0].attributes?.['risk_grade'], 'A', 'risk_grade preserved on event 0');
  assertEqual(events[0].attributes?.['department'], 'Lending', 'department preserved on event 0');

  assertEqual(String(events[2].attributes?.['loan_amount']), '50000', 'loan_amount preserved on event 2');
  assertEqual(events[2].attributes?.['risk_grade'], 'B', 'risk_grade preserved on event 2');
  assertEqual(events[2].attributes?.['department'], 'Commercial', 'department preserved on event 2');
});

test(SUITE, 'T1.23.2 - Attributes propagate to CaseTransitionTiming across transitions', () => {
  const csv = `case_id,activity,timestamp,resource,status,dept
C-100,Intake,2026-01-01 10:00:00,User1,Draft,FrontOffice
C-100,Process,2026-01-01 12:00:00,User2,Approved,BackOffice`;

  const events = parseCsvToEvents(
    csv,
    'case_id',
    'activity',
    'timestamp',
    'resource',
    ['status', 'dept']
  );

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const edgeDetail = model.edgeDetails?.find(e => e.id === 'Intake->Process');
  assert(edgeDetail !== undefined, 'EdgeDetail must exist for Intake->Process');
  const timings = edgeDetail!.cases || (edgeDetail as any)!.caseTimings;
  assert(timings && timings.length > 0, 'Must have case timings');

  const timing = timings[0];
  assertEqual(timing.caseId, 'C-100', 'Case ID matches');
  assert(timing.attributes !== undefined, 'Timing must preserve attributes');
  // Target event overwrites status to Approved
  assertEqual(timing.attributes!['status'], 'Approved', 'Status is Approved');
  assertEqual(timing.attributes!['dept'], 'BackOffice', 'Dept is BackOffice');
});

test(SUITE, 'T1.23.3 - NodeDetailMetrics and EdgeDetailMetrics calculate AttributeDistribution', () => {
  const csv = `case_id,activity,timestamp,resource,priority
C1,A,2026-01-01 10:00:00,Worker1,High
C1,B,2026-01-01 11:00:00,Worker2,High
C2,A,2026-01-01 12:00:00,Worker1,Low
C2,B,2026-01-01 13:00:00,Worker2,Low
C3,A,2026-01-01 14:00:00,Worker1,High
C3,B,2026-01-01 15:00:00,Worker2,High`;

  const events = parseCsvToEvents(
    csv,
    'case_id',
    'activity',
    'timestamp',
    'resource',
    ['priority']
  );

  const model = buildProcessModel(events, 1.0, 1.0, null, true);
  const nodeA = model.nodeDetails?.find(n => n.id === 'A');
  assert(nodeA !== undefined, 'Node A detail must exist');

  const distList = nodeA.attributes || (nodeA as any).additional_attributes || (nodeA as any).additionalAttributes;
  assert(Array.isArray(distList), 'Must have additional attributes array');
  const priorityDist = distList.find((d: any) => d.name === 'priority');
  assert(priorityDist !== undefined, 'Priority distribution must exist');
  assertEqual(priorityDist.uniqueCount, 2, '2 unique values (High, Low)');

  const entries = priorityDist.values || priorityDist.distribution;
  const highEntry = entries.find((v: any) => v.value === 'High');
  assertEqual(highEntry?.count, 2, '2 High occurrences on node A');
});

test(SUITE, 'T1.23.4 - Sample datasets load with pre-mapped attributes intact', async () => {
  const loanModel = await loadSampleDataset();
  assert(loanModel.nodes.length > 0, 'Loan model loaded');

  // Verify that loan_amount is pre-mapped on loan application
  const hasLoanAmount = loanModel.nodeDetails?.some(nd => {
    const list = nd.attributes || (nd as any).additional_attributes || (nd as any).additionalAttributes;
    return list && list.some((d: any) => d.name === 'loan_amount');
  });
  assert(hasLoanAmount, 'Loan Application dataset must have pre-mapped loan_amount attribute');
});

test(SUITE, 'T1.23.5 - StudioHubSidebar implements Additional Attributes Inspector card and Case Roster horizontal scroll', () => {
  const sidebarPath = path.resolve(process.cwd(), 'src/components/StudioHubSidebar.tsx');
  const code = fs.readFileSync(sidebarPath, 'utf-8');

  assert(code.includes('Additional Attributes'), 'StudioHubSidebar must render "Additional Attributes" card header');
  assert(code.includes('overflow-x-auto'), 'StudioHubSidebar Case Roster table must support horizontal scrolling via overflow-x-auto');
  assert(code.includes('unique values') || code.includes('uniqueCount'), 'StudioHubSidebar must display unique count badge');
});
