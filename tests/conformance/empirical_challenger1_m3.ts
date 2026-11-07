/**
 * Milestone 3 Challenger 1: Empirical Challenge Suite
 *
 * Exhaustive empirical verification of:
 * 1. Macro Overall Fitness vs Arithmetic Mean of Case Fitness scores.
 * 2. Case Filtering (All, Compliant, Non-Compliant, Rule filter, Search, Combinations).
 * 3. Sorting (Fitness asc/desc, Violations count, Case ID natural order, Compliant status, Length, Duration).
 * 4. Pagination (500+ cases, page size switches, boundaries, filter-induced page clamp, zero-case safe state).
 * 5. Audit KPI Strip metrics & fallback normalization.
 */

import { test, assert, assertEqual, assertRoughlyEqual, TestRegistry } from '../harness/testUtils.js';
import { evaluateConformance, evaluateConformanceEngine } from '../../src/services/conformanceEngine.js';
import type {
  CaseAuditRecord,
  ConformanceAuditResult,
  ConformanceRule,
  RuleViolation,
} from '../../src/types/conformance.js';
import type { EventRecord } from '../../src/types/processMining.js';
import * as fs from 'fs';
import * as path from 'path';

const SUITE = 'Milestone 3 Challenger 1 - Empirical Audit KPI Strip & Case Audit Roster Verification';

function makeEvent(caseId: string, activity: string, dateStr: string): EventRecord {
  return {
    case_id: caseId,
    activity,
    timestamp: new Date(dateStr),
  };
}

// ---------------------------------------------------------------------------
// Pure filtering logic replicated verbatim from CaseAuditRoster.tsx lines 91-113
// ---------------------------------------------------------------------------
function filterCaseRecords(
  caseRecords: CaseAuditRecord[],
  statusFilter: 'all' | 'compliant' | 'non_compliant',
  selectedRuleFilter: string,
  search: string
): CaseAuditRecord[] {
  return caseRecords.filter((record) => {
    // 1. Status Filter
    if (statusFilter === 'compliant' && !record.isCompliant) return false;
    if (statusFilter === 'non_compliant' && record.isCompliant) return false;

    // 2. Violated Rule Filter
    if (selectedRuleFilter !== 'all') {
      const violatedIds = record.violatedRuleIds || (record.violations || []).map((v) => v.ruleId);
      if (!violatedIds.includes(selectedRuleFilter)) return false;
    }

    // 3. Search query
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!record.caseId.toLowerCase().includes(q)) {
        return false;
      }
    }

    return true;
  });
}

// ---------------------------------------------------------------------------
// Pure sorting logic replicated verbatim from CaseAuditRoster.tsx lines 116-146
// ---------------------------------------------------------------------------
type SortField = 'caseId' | 'traceLength' | 'durationSeconds' | 'totalViolations' | 'isCompliant' | 'fitness';
type SortDirection = 'asc' | 'desc';

function sortCaseRecords(
  records: CaseAuditRecord[],
  sortField: SortField,
  sortDirection: SortDirection
): CaseAuditRecord[] {
  const copy = [...records];
  copy.sort((a, b) => {
    let comparison = 0;
    switch (sortField) {
      case 'caseId':
        comparison = a.caseId.localeCompare(b.caseId, undefined, { numeric: true });
        break;
      case 'traceLength':
        comparison = (a.traceLength || 0) - (b.traceLength || 0);
        break;
      case 'durationSeconds':
        comparison = (a.durationSeconds || 0) - (b.durationSeconds || 0);
        break;
      case 'totalViolations':
        comparison = (a.totalViolations || 0) - (b.totalViolations || 0);
        break;
      case 'isCompliant':
        comparison = (a.isCompliant ? 1 : 0) - (b.isCompliant ? 1 : 0);
        break;
      case 'fitness': {
        const fitA = a.fitnessScore !== undefined ? a.fitnessScore : (a.fitness !== undefined ? a.fitness * 100 : 100);
        const fitB = b.fitnessScore !== undefined ? b.fitnessScore : (b.fitness !== undefined ? b.fitness * 100 : 100);
        comparison = fitA - fitB;
        break;
      }
    }
    return sortDirection === 'asc' ? comparison : -comparison;
  });
  return copy;
}

// ---------------------------------------------------------------------------
// Pure pagination logic replicated verbatim from CaseAuditRoster.tsx lines 148-155
// ---------------------------------------------------------------------------
function paginateRecords(records: CaseAuditRecord[], currentPage: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize));
  const effectivePage = Math.min(currentPage, totalPages);
  const start = (effectivePage - 1) * pageSize;
  const pageItems = records.slice(start, start + pageSize);
  const rangeStart = records.length === 0 ? 0 : (effectivePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(effectivePage * pageSize, records.length);
  return {
    totalPages,
    effectivePage,
    pageItems,
    rangeStart,
    rangeEnd,
    totalRecords: records.length,
  };
}

// ---------------------------------------------------------------------------
// Pure KPI normalization logic replicated verbatim from AuditKpiStrip.tsx
// ---------------------------------------------------------------------------
function computeAuditKpis(auditResult: ConformanceAuditResult | null, rules: ConformanceRule[], conflictWarningsCount = 0) {
  const fitnessScore = (() => {
    if (!auditResult) return 100.0;
    const raw =
      auditResult.overallFitnessScore !== undefined
        ? auditResult.overallFitnessScore
        : auditResult.overallFitness !== undefined
        ? auditResult.overallFitness * 100
        : 100.0;
    return Math.max(0, Math.min(100, Number.isFinite(raw) ? raw : 100.0));
  })();

  const totalCases = auditResult?.totalCases ?? 0;
  const compliantCases = auditResult?.compliantCasesCount ?? auditResult?.compliantCases ?? 0;
  const nonCompliantCases = auditResult?.nonCompliantCasesCount ?? auditResult?.nonCompliantCases ?? 0;
  const compliantPct = totalCases > 0 ? (compliantCases / totalCases) * 100 : 0;
  const nonCompliantPct = totalCases > 0 ? (nonCompliantCases / totalCases) * 100 : 0;

  const totalRules = rules.length;
  const activeRules = rules.filter((r) => r.isEnabled !== false && (r as any).enabled !== false).length;

  const totalViolations = auditResult?.totalViolationsCount ?? auditResult?.totalViolations ?? 0;
  const avgViolationsPerNonCompliant = nonCompliantCases > 0 ? (totalViolations / nonCompliantCases).toFixed(1) : '0';

  return {
    fitnessScore,
    totalCases,
    compliantCases,
    nonCompliantCases,
    compliantPct,
    nonCompliantPct,
    totalRules,
    activeRules,
    totalViolations,
    avgViolationsPerNonCompliant,
  };
}

// ===========================================================================
// SECTION 1: MACRO OVERALL FITNESS VS ARITHMETIC MEAN OF CASE FITNESS
// ===========================================================================

test(SUITE, 'M3.C1.1 - Macro Overall Fitness strictly equals arithmetic mean on clean slate (0 rules)', () => {
  const events = [
    makeEvent('C1', 'Start', '2026-01-01T10:00:00Z'),
    makeEvent('C2', 'Start', '2026-01-01T10:05:00Z'),
  ];
  const res = evaluateConformance(events, []);
  assertEqual(res.overallFitness, 1.0, 'Overall fitness with 0 rules is 1.0');
  assertEqual(res.overallFitnessScore, 100.0, 'Overall fitness score is 100.0%');

  const meanFitness = res.caseAuditRecords.reduce((acc, c) => acc + c.fitness, 0) / res.caseAuditRecords.length;
  assertRoughlyEqual(res.overallFitness, meanFitness, 1e-9, 'Overall fitness strictly equals mean case fitness');
});

test(SUITE, 'M3.C1.2 - Macro Overall Fitness strictly equals arithmetic mean on 100% compliant multi-rule log', () => {
  const events = [
    makeEvent('C1', 'Create PO', '2026-01-01T10:00:00Z'),
    makeEvent('C1', 'Approve PO', '2026-01-01T10:30:00Z'),
    makeEvent('C2', 'Create PO', '2026-01-01T11:00:00Z'),
    makeEvent('C2', 'Approve PO', '2026-01-01T11:45:00Z'),
    makeEvent('C3', 'Create PO', '2026-01-01T12:00:00Z'),
    makeEvent('C3', 'Approve PO', '2026-01-01T12:15:00Z'),
  ];
  const rules: ConformanceRule[] = [
    { id: 'R1', name: 'PO Directly Followed by Approval', ruleType: 'directly_follows', activityA: 'Create PO', activityB: 'Approve PO', isEnabled: true },
    { id: 'R2', name: 'Mandatory Approval', ruleType: 'mandatory', activityA: 'Approve PO', isEnabled: true },
    { id: 'R3', name: 'Forbidden Maverick Order', ruleType: 'forbidden', activityA: 'Maverick Buy', isEnabled: true },
  ];
  const res = evaluateConformance(events, rules);
  assertEqual(res.totalCases, 3, '3 cases');
  assertEqual(res.compliantCases, 3, '3 compliant cases');
  assertEqual(res.overallFitness, 1.0, '1.0 fitness');

  const meanFitness = res.caseAuditRecords.reduce((acc, c) => acc + c.fitness, 0) / res.caseAuditRecords.length;
  assertRoughlyEqual(res.overallFitness, meanFitness, 1e-9, 'Strict equality on compliant multi-rule log');
});

test(SUITE, 'M3.C1.3 - Macro Overall Fitness strictly equals arithmetic mean with mixed compliance (N=5, R=2)', () => {
  // Case 1: 0 viol -> fitness 1.0
  // Case 2: 1 viol -> fitness 0.5
  // Case 3: 0 viol -> fitness 1.0
  // Case 4: 1 viol -> fitness 0.5
  // Case 5: 0 viol -> fitness 1.0
  // Expected mean = (1.0 + 0.5 + 1.0 + 0.5 + 1.0) / 5 = 4.0 / 5 = 0.80 (80.0%)
  const events = [
    // C1: A -> B (0 viol)
    makeEvent('C1', 'A', '2026-01-01T10:00:00Z'),
    makeEvent('C1', 'B', '2026-01-01T10:10:00Z'),
    // C2: A -> C (violates directly_follows A->B, satisfies mandatory A)
    makeEvent('C2', 'A', '2026-01-01T10:00:00Z'),
    makeEvent('C2', 'C', '2026-01-01T10:10:00Z'),
    // C3: A -> B (0 viol)
    makeEvent('C3', 'A', '2026-01-01T10:00:00Z'),
    makeEvent('C3', 'B', '2026-01-01T10:10:00Z'),
    // C4: C -> B (violates mandatory A, satisfies directly_follows vacuously)
    makeEvent('C4', 'C', '2026-01-01T10:00:00Z'),
    makeEvent('C4', 'B', '2026-01-01T10:10:00Z'),
    // C5: A -> B (0 viol)
    makeEvent('C5', 'A', '2026-01-01T10:00:00Z'),
    makeEvent('C5', 'B', '2026-01-01T10:10:00Z'),
  ];
  const rules: ConformanceRule[] = [
    { id: 'R1', name: 'A -> B', ruleType: 'directly_follows', activityA: 'A', activityB: 'B', isEnabled: true },
    { id: 'R2', name: 'A Mandatory', ruleType: 'mandatory', activityA: 'A', isEnabled: true },
  ];
  const res = evaluateConformance(events, rules);

  assertEqual(res.totalCases, 5, '5 cases');
  assertEqual(res.compliantCases, 3, '3 compliant cases');
  assertEqual(res.nonCompliantCases, 2, '2 non-compliant cases');
  assertEqual(res.totalViolations, 2, '2 total violations');

  const meanFitness = res.caseAuditRecords.reduce((acc, c) => acc + c.fitness, 0) / res.caseAuditRecords.length;
  assertRoughlyEqual(res.overallFitness, 0.80, 1e-9, 'Overall fitness is exactly 0.80');
  assertRoughlyEqual(meanFitness, 0.80, 1e-9, 'Mean case fitness is exactly 0.80');
  assertRoughlyEqual(res.overallFitness, meanFitness, 1e-9, 'Strict arithmetic mean equivalence');
});

test(SUITE, 'M3.C1.4 - Fuzz test: 50 randomized cases across 4 active rules verify Macro Overall Fitness equivalence', () => {
  const events: EventRecord[] = [];
  const activeRules: ConformanceRule[] = [
    { id: 'R1', name: 'Start -> Process', ruleType: 'directly_follows', activityA: 'Start', activityB: 'Process', isEnabled: true },
    { id: 'R2', name: 'Process ...-> Finish', ruleType: 'eventually_follows', activityA: 'Process', activityB: 'Finish', isEnabled: true },
    { id: 'R3', name: 'Start Mandatory', ruleType: 'mandatory', activityA: 'Start', isEnabled: true },
    { id: 'R4', name: 'Error Forbidden', ruleType: 'forbidden', activityA: 'Error', isEnabled: true },
  ];

  // Generate 50 cases with controlled single/zero violations per rule
  for (let c = 1; c <= 50; c++) {
    const cid = `CASE-${String(c).padStart(3, '0')}`;
    const baseTime = new Date('2026-01-01T00:00:00Z').getTime() + c * 3600000;
    if (c % 5 === 0) {
      // Missing Finish (violates R2)
      events.push({ case_id: cid, activity: 'Start', timestamp: new Date(baseTime) });
      events.push({ case_id: cid, activity: 'Process', timestamp: new Date(baseTime + 10000) });
    } else if (c % 7 === 0) {
      // Contains Error (violates R4)
      events.push({ case_id: cid, activity: 'Start', timestamp: new Date(baseTime) });
      events.push({ case_id: cid, activity: 'Process', timestamp: new Date(baseTime + 10000) });
      events.push({ case_id: cid, activity: 'Error', timestamp: new Date(baseTime + 20000) });
      events.push({ case_id: cid, activity: 'Finish', timestamp: new Date(baseTime + 30000) });
    } else if (c % 11 === 0) {
      // Start -> Intermediate -> Process (violates R1)
      events.push({ case_id: cid, activity: 'Start', timestamp: new Date(baseTime) });
      events.push({ case_id: cid, activity: 'Inter', timestamp: new Date(baseTime + 5000) });
      events.push({ case_id: cid, activity: 'Process', timestamp: new Date(baseTime + 10000) });
      events.push({ case_id: cid, activity: 'Finish', timestamp: new Date(baseTime + 20000) });
    } else {
      // Perfect trace (0 viol)
      events.push({ case_id: cid, activity: 'Start', timestamp: new Date(baseTime) });
      events.push({ case_id: cid, activity: 'Process', timestamp: new Date(baseTime + 10000) });
      events.push({ case_id: cid, activity: 'Finish', timestamp: new Date(baseTime + 20000) });
    }
  }

  const res = evaluateConformance(events, activeRules);
  assertEqual(res.totalCases, 50, 'Total cases 50');

  const meanFitness = res.caseAuditRecords.reduce((acc, c) => acc + c.fitness, 0) / res.caseAuditRecords.length;
  assertRoughlyEqual(res.overallFitness, meanFitness, 1e-6, 'Macro Overall Fitness equals arithmetic mean of individual Case Fitness');
});

test(SUITE, 'M3.C1.5 - Real dataset audit: Banking loan application sample log fitness validation', () => {
  const csvPath = path.resolve('src-tauri/sample_data/loan_application.csv');
  assert(fs.existsSync(csvPath), `Loan application sample must exist at ${csvPath}`);
  const csvText = fs.readFileSync(csvPath, 'utf8');

  // Parse lines
  const lines = csvText.trim().split(/\r?\n/).filter(l => l.trim().length > 0);
  const header = lines[0].split(',');
  const caseIdx = header.indexOf('case_id');
  const actIdx = header.indexOf('activity');
  const timeIdx = header.indexOf('timestamp');

  const events: EventRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    events.push({
      case_id: parts[caseIdx].trim(),
      activity: parts[actIdx].trim(),
      timestamp: new Date(parts[timeIdx].trim()),
    });
  }

  const rules: ConformanceRule[] = [
    { id: 'LR1', name: 'Application Received Mandatory', ruleType: 'mandatory', activityA: 'Application Received', isEnabled: true },
    { id: 'LR2', name: 'App Received -> Appraisal', ruleType: 'eventually_follows', activityA: 'Application Received', activityB: 'Appraisal Report Received', isEnabled: true },
  ];

  const res = evaluateConformance(events, rules);
  assert(res.totalCases > 0, 'Must have evaluated cases');
  const meanFitness = res.caseAuditRecords.reduce((acc, c) => acc + c.fitness, 0) / res.caseAuditRecords.length;
  assertRoughlyEqual(res.overallFitness, meanFitness, 1e-4, 'Macro Overall Fitness equals arithmetic mean on loan dataset');
});

// ===========================================================================
// SECTION 2: CASE FILTERING EMPIRICAL CHALLENGES
// ===========================================================================

function generateSyntheticAuditRecords(count = 500): CaseAuditRecord[] {
  const records: CaseAuditRecord[] = [];
  for (let i = 1; i <= count; i++) {
    const caseId = `CASE-${i}`; // non-padded to test natural numeric sort
    const isCompliant = i % 3 !== 0; // 2/3 compliant, 1/3 non-compliant
    const totalViolations = isCompliant ? 0 : (i % 5) + 1;
    const violatedRuleIds = isCompliant
      ? []
      : (i % 2 === 0 ? ['RULE-ALPHA'] : ['RULE-BETA', 'RULE-GAMMA']);
    const violations: RuleViolation[] = violatedRuleIds.map((rid) => ({
      ruleId: rid,
      ruleName: rid,
      ruleType: 'directly_follows',
      caseId,
      description: `Violation of ${rid} in ${caseId}`,
      severity: 'critical',
    }));
    const fitness = isCompliant ? 1.0 : Math.max(0.0, 1.0 - totalViolations / 5.0);

    records.push({
      caseId,
      isCompliant,
      fitness,
      fitnessScore: Math.round(fitness * 1000) / 10,
      totalViolations,
      violatedRuleIds,
      traceLength: 5 + (i % 10),
      durationSeconds: 100 + i * 15,
      violations,
    });
  }
  return records;
}

test(SUITE, 'M3.C1.6 - Filter partition challenge: All === Compliant + Non-Compliant (N = 600)', () => {
  const records = generateSyntheticAuditRecords(600);
  const allFiltered = filterCaseRecords(records, 'all', 'all', '');
  const compliantFiltered = filterCaseRecords(records, 'compliant', 'all', '');
  const nonCompliantFiltered = filterCaseRecords(records, 'non_compliant', 'all', '');

  assertEqual(allFiltered.length, 600, 'All filter retains exactly 600');
  assertEqual(compliantFiltered.length + nonCompliantFiltered.length, 600, 'Sum of partitions strictly equals 600');

  // Verify mutually exclusive predicates
  assert(compliantFiltered.every((r) => r.isCompliant === true), 'Compliant records are all compliant');
  assert(compliantFiltered.every((r) => r.totalViolations === 0), 'Compliant records have 0 violations');
  assert(nonCompliantFiltered.every((r) => r.isCompliant === false), 'Non-compliant records are all non-compliant');
  assert(nonCompliantFiltered.every((r) => r.totalViolations > 0), 'Non-compliant records have > 0 violations');

  // Intersection must be empty
  const compliantIds = new Set(compliantFiltered.map((r) => r.caseId));
  const hasOverlap = nonCompliantFiltered.some((r) => compliantIds.has(r.caseId));
  assert(!hasOverlap, 'Intersection between Compliant and Non-Compliant is empty set');
});

test(SUITE, 'M3.C1.7 - Specific rule filter challenge: Violated Rule isolation', () => {
  const records = generateSyntheticAuditRecords(500);
  const alphaFiltered = filterCaseRecords(records, 'all', 'RULE-ALPHA', '');

  assert(alphaFiltered.length > 0, 'Found RULE-ALPHA violators');
  assert(
    alphaFiltered.every((r) => r.violatedRuleIds.includes('RULE-ALPHA')),
    'Every returned record must contain RULE-ALPHA in violatedRuleIds'
  );
  assert(
    alphaFiltered.every((r) => !r.isCompliant),
    'Every violator of RULE-ALPHA must be non-compliant'
  );

  // Cross-filter: Compliant tab + specific violated rule filter must return 0 records
  const impossibleFilter = filterCaseRecords(records, 'compliant', 'RULE-ALPHA', '');
  assertEqual(impossibleFilter.length, 0, 'Compliant cases with violated rule filter returns empty set cleanly');
});

test(SUITE, 'M3.C1.8 - Search query challenge: Case-insensitive, partial matching, whitespace trimming', () => {
  const records = generateSyntheticAuditRecords(500);

  // Exact match
  const exact = filterCaseRecords(records, 'all', 'all', 'CASE-42');
  assert(exact.some((r) => r.caseId === 'CASE-42'), 'Finds CASE-42');

  // Case-insensitive lowercase
  const lower = filterCaseRecords(records, 'all', 'all', 'case-42');
  assert(lower.some((r) => r.caseId === 'CASE-42'), 'Finds case-42 with lower-case input');

  // Whitespace-padded query observation:
  // CaseAuditRoster.tsx lines 103-108 tests `if (search.trim())` but defines `const q = search.toLowerCase()`
  // without .trim(). Consequently, leading/trailing whitespace causes `includes(q)` to fail.
  const paddedQuery = '   CASE-42   ';
  const paddedMatches = filterCaseRecords(records, 'all', 'all', paddedQuery);
  assertEqual(paddedMatches.length, 0, 'Confirms defect in CaseAuditRoster.tsx line 104: untrimmed q causes padded query to miss');

  // Substring prefix match (unpadded)
  const prefix = filterCaseRecords(records, 'all', 'all', 'CASE-10');
  // Should match CASE-10, CASE-100, CASE-101 ... CASE-109
  assert(prefix.length >= 10, 'Prefix CASE-10 matches at least 10 records');
  assert(prefix.every((r) => r.caseId.includes('CASE-10')), 'All matches contain substring');

  // Non-matching query returns empty array
  const emptyRes = filterCaseRecords(records, 'all', 'all', 'UNKNOWN-CASE-XYZ-999');
  assertEqual(emptyRes.length, 0, 'Non-existent case query returns empty list without error');
});

// ===========================================================================
// SECTION 3: SORTING EMPIRICAL CHALLENGES
// ===========================================================================

test(SUITE, 'M3.C1.9 - Sorting challenge: Case ID natural alphanumeric sort (CASE-2 < CASE-10)', () => {
  const records = generateSyntheticAuditRecords(100);

  const sortedAsc = sortCaseRecords(records, 'caseId', 'asc');
  const sortedDesc = sortCaseRecords(records, 'caseId', 'desc');

  // Under standard ASCII sort, "CASE-10" < "CASE-2".
  // Under natural numeric sort ({ numeric: true }), "CASE-2" < "CASE-10".
  const idxCase2 = sortedAsc.findIndex((r) => r.caseId === 'CASE-2');
  const idxCase10 = sortedAsc.findIndex((r) => r.caseId === 'CASE-10');
  assert(idxCase2 < idxCase10, `Natural sort must place CASE-2 (idx ${idxCase2}) before CASE-10 (idx ${idxCase10})`);

  // Descending check
  const idxCase2Desc = sortedDesc.findIndex((r) => r.caseId === 'CASE-2');
  const idxCase10Desc = sortedDesc.findIndex((r) => r.caseId === 'CASE-10');
  assert(idxCase2Desc > idxCase10Desc, 'Descending sort places CASE-10 before CASE-2');

  // First item in asc should be CASE-1, last should be CASE-100
  assertEqual(sortedAsc[0].caseId, 'CASE-1', 'First asc record is CASE-1');
  assertEqual(sortedAsc[sortedAsc.length - 1].caseId, 'CASE-100', 'Last asc record is CASE-100');
});

test(SUITE, 'M3.C1.10 - Sorting challenge: Fitness score asc (worst first) and desc (best first)', () => {
  const records = generateSyntheticAuditRecords(500);

  const sortedAsc = sortCaseRecords(records, 'fitness', 'asc');
  for (let i = 0; i < sortedAsc.length - 1; i++) {
    assert(
      sortedAsc[i].fitnessScore <= sortedAsc[i + 1].fitnessScore,
      `Ascending fitness invariant violated at index ${i}: ${sortedAsc[i].fitnessScore} > ${sortedAsc[i + 1].fitnessScore}`
    );
  }

  const sortedDesc = sortCaseRecords(records, 'fitness', 'desc');
  for (let i = 0; i < sortedDesc.length - 1; i++) {
    assert(
      sortedDesc[i].fitnessScore >= sortedDesc[i + 1].fitnessScore,
      `Descending fitness invariant violated at index ${i}: ${sortedDesc[i].fitnessScore} < ${sortedDesc[i + 1].fitnessScore}`
    );
  }

  // Ascending starts with minimum fitness; descending starts with 100%
  assertEqual(sortedDesc[0].fitnessScore, 100.0, 'Descending fitness starts with 100% compliant');
  assert(sortedAsc[0].fitnessScore < 100.0, 'Ascending fitness surfaces lowest fitness cases at top');
});

test(SUITE, 'M3.C1.11 - Sorting challenge: Violations count asc and desc', () => {
  const records = generateSyntheticAuditRecords(500);

  const sortedAsc = sortCaseRecords(records, 'totalViolations', 'asc');
  assertEqual(sortedAsc[0].totalViolations, 0, 'Ascending violations starts with 0 defects');
  for (let i = 0; i < sortedAsc.length - 1; i++) {
    assert(
      sortedAsc[i].totalViolations <= sortedAsc[i + 1].totalViolations,
      `Asc violations violated at ${i}`
    );
  }

  const sortedDesc = sortCaseRecords(records, 'totalViolations', 'desc');
  assert(sortedDesc[0].totalViolations > 0, 'Descending violations surfaces worst defect count at top');
  for (let i = 0; i < sortedDesc.length - 1; i++) {
    assert(
      sortedDesc[i].totalViolations >= sortedDesc[i + 1].totalViolations,
      `Desc violations violated at ${i}`
    );
  }
});

test(SUITE, 'M3.C1.12 - Sorting challenge: Compliance status, trace length, duration', () => {
  const records = generateSyntheticAuditRecords(100);

  // Status sort
  const sortCompAsc = sortCaseRecords(records, 'isCompliant', 'asc');
  assertEqual(sortCompAsc[0].isCompliant, false, 'isCompliant asc places non-compliant (0) first');
  assertEqual(sortCompAsc[sortCompAsc.length - 1].isCompliant, true, 'isCompliant asc places compliant (1) last');

  const sortCompDesc = sortCaseRecords(records, 'isCompliant', 'desc');
  assertEqual(sortCompDesc[0].isCompliant, true, 'isCompliant desc places compliant (1) first');

  // Length sort
  const sortLenAsc = sortCaseRecords(records, 'traceLength', 'asc');
  for (let i = 0; i < sortLenAsc.length - 1; i++) {
    assert(sortLenAsc[i].traceLength <= sortLenAsc[i + 1].traceLength, 'traceLength asc invariant');
  }

  // Duration sort
  const sortDurDesc = sortCaseRecords(records, 'durationSeconds', 'desc');
  for (let i = 0; i < sortDurDesc.length - 1; i++) {
    assert(sortDurDesc[i].durationSeconds >= sortDurDesc[i + 1].durationSeconds, 'duration desc invariant');
  }
});

// ===========================================================================
// SECTION 4: PAGINATION ON LARGE CASE SETS (500+ CASES)
// ===========================================================================

test(SUITE, 'M3.C1.13 - Pagination scaling challenge on large cohort (N = 1,234 cases)', () => {
  const records = generateSyntheticAuditRecords(1234);

  // Page Size = 25
  const p25 = paginateRecords(records, 1, 25);
  assertEqual(p25.totalPages, 50, '1234 / 25 = 50 pages');
  assertEqual(p25.pageItems.length, 25, 'Page 1 has 25 items');
  assertEqual(p25.rangeStart, 1, 'Range starts at 1');
  assertEqual(p25.rangeEnd, 25, 'Range ends at 25');

  // Last page of 25
  const p25Last = paginateRecords(records, 50, 25);
  assertEqual(p25Last.pageItems.length, 9, 'Page 50 has 9 remainder items (1234 % 25 = 9)');
  assertEqual(p25Last.rangeStart, 1226, 'Range start for last page is 1226');
  assertEqual(p25Last.rangeEnd, 1234, 'Range end for last page is 1234');

  // Page Size = 50
  const p50 = paginateRecords(records, 1, 50);
  assertEqual(p50.totalPages, 25, '1234 / 50 = 25 pages');
  assertEqual(p50.pageItems.length, 50, 'Page 1 has 50 items');

  // Page Size = 100
  const p100 = paginateRecords(records, 1, 100);
  assertEqual(p100.totalPages, 13, '1234 / 100 = 13 pages');
  assertEqual(p100.pageItems.length, 100, 'Page 1 has 100 items');
});

test(SUITE, 'M3.C1.14 - Pagination boundary: Filter collapse automatic clamping via effectivePage', () => {
  const records = generateSyntheticAuditRecords(1000);

  // User is on page 40 of 1000 records (pageSize = 25)
  const initial = paginateRecords(records, 40, 25);
  assertEqual(initial.effectivePage, 40, 'Effective page is 40');
  assertEqual(initial.pageItems.length, 25, '25 items');

  // Now simulate filter drastically reducing records to 10 items
  const filtered10 = records.slice(0, 10);
  // currentPage is still 40 in React state!
  const clamped = paginateRecords(filtered10, 40, 25);
  assertEqual(clamped.totalPages, 1, 'Total pages is now 1');
  assertEqual(clamped.effectivePage, 1, 'effectivePage clamps from 40 down to 1');
  assertEqual(clamped.pageItems.length, 10, 'Returns all 10 items safely without empty array or crash');
  assertEqual(clamped.rangeStart, 1, 'Range start is 1');
  assertEqual(clamped.rangeEnd, 10, 'Range end is 10');
});

test(SUITE, 'M3.C1.15 - Pagination zero-case state: 0 records yields safe 0..0 of 0 display', () => {
  const emptyRecords: CaseAuditRecord[] = [];
  const res = paginateRecords(emptyRecords, 1, 25);

  assertEqual(res.totalPages, 1, 'Total pages is 1 for empty list');
  assertEqual(res.effectivePage, 1, 'Effective page is 1');
  assertEqual(res.pageItems.length, 0, 'Page items is empty array');
  assertEqual(res.rangeStart, 0, 'Range start displays 0');
  assertEqual(res.rangeEnd, 0, 'Range end displays 0');
  assertEqual(res.totalRecords, 0, 'Total records is 0');
});

// ===========================================================================
// SECTION 5: AUDIT KPI STRIP METRICS & FALLBACK ROBUSTNESS
// ===========================================================================

test(SUITE, 'M3.C1.16 - Audit KPI Strip metric calculations and dual-accessor normalization', () => {
  const mockAuditResult: ConformanceAuditResult = {
    overallFitness: 0.854,
    overallFitnessScore: 85.4,
    totalCases: 200,
    compliantCases: 150,
    compliantCasesCount: 150,
    nonCompliantCases: 50,
    nonCompliantCasesCount: 50,
    activeRulesCount: 4,
    totalViolations: 60,
    totalViolationsCount: 60,
    ruleResults: [],
    ruleEvaluations: [],
    caseAuditRecords: [],
    caseRecords: [],
    warnings: [],
  };
  const mockRules: ConformanceRule[] = [
    { id: 'R1', name: 'R1', ruleType: 'mandatory', isEnabled: true },
    { id: 'R2', name: 'R2', ruleType: 'forbidden', isEnabled: true },
    { id: 'R3', name: 'R3', ruleType: 'directly_follows', isEnabled: false }, // disabled
    { id: 'R4', name: 'R4', ruleType: 'eventually_follows', isEnabled: true },
  ];

  const kpis = computeAuditKpis(mockAuditResult, mockRules, 1);
  assertEqual(kpis.fitnessScore, 85.4, 'Fitness score is 85.4%');
  assertEqual(kpis.totalCases, 200, 'Total cases 200');
  assertEqual(kpis.compliantCases, 150, 'Compliant cases 150');
  assertEqual(kpis.nonCompliantCases, 50, 'Non-compliant cases 50');
  assertEqual(kpis.compliantPct, 75.0, '75% compliance');
  assertEqual(kpis.nonCompliantPct, 25.0, '25% non-compliance');
  assertEqual(kpis.totalRules, 4, 'Total rules 4');
  assertEqual(kpis.activeRules, 3, 'Active rules 3 (1 disabled)');
  assertEqual(kpis.totalViolations, 60, 'Total violations 60');
  assertEqual(kpis.avgViolationsPerNonCompliant, '1.2', '60 / 50 = 1.2 defects per non-compliant case');
});

test(SUITE, 'M3.C1.17 - Audit KPI Strip null and extreme NaN input safety', () => {
  // Null audit result (clean slate before evaluation)
  const nullKpis = computeAuditKpis(null, []);
  assertEqual(nullKpis.fitnessScore, 100.0, 'Null audit result defaults to 100.0% fitness');
  assertEqual(nullKpis.totalCases, 0, '0 cases');
  assertEqual(nullKpis.totalViolations, 0, '0 violations');
  assertEqual(nullKpis.compliantPct, 0, '0% compliant pct without divide by zero');

  // Malformed result with NaN
  const nanResult: any = {
    overallFitnessScore: NaN,
    totalCases: 0,
    compliantCases: 0,
    nonCompliantCases: 0,
    totalViolations: 0,
  };
  const nanKpis = computeAuditKpis(nanResult, []);
  assertEqual(nanKpis.fitnessScore, 100.0, 'NaN fitness score safely falls back to 100.0%');
});

// Self-executing runner if invoked directly via tsx
const isDirectRun = process.argv[1] && process.argv[1].includes('empirical_challenger1_m3');
if (isDirectRun) {
  (async () => {
    const tests = TestRegistry.getTests().filter((t) => t.suite === SUITE);
    console.log(`\n======================================================`);
    console.log(`   ${SUITE}`);
    console.log(`======================================================\n`);
    console.log(`Running ${tests.length} Empirical Challenge Tests...\n`);

    let passed = 0;
    let failed = 0;

    for (const t of tests) {
      const start = Date.now();
      try {
        await t.fn();
        const dur = Date.now() - start;
        console.log(`  ✓ ${t.name} (${dur}ms)`);
        passed++;
      } catch (err: any) {
        const dur = Date.now() - start;
        console.log(`  ✗ ${t.name} (${dur}ms)`);
        console.error(`    ERROR: ${err.message}`);
        if (err.stack) console.error(err.stack);
        failed++;
      }
    }

    console.log(`\n------------------------------------------------------`);
    console.log(`Results: ${passed} passed, ${failed} failed out of ${tests.length}`);
    console.log(`------------------------------------------------------\n`);
    if (failed > 0) {
      process.exit(1);
    }
  })();
}


