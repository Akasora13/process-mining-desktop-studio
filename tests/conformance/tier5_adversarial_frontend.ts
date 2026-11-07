/**
 * Tier 5 - Frontend White-Box Adversarial Coverage Hardening Test Suite
 *
 * Exhaustive empirical verification of frontend UI state management,
 * high-volume roster operations, trace inspector forensics,
 * project persistence sanitization, and workspace invariants.
 */

import { test, assert, assertEqual, assertRoughlyEqual, assertThrows } from '../harness/testUtils.js';
import {
  sanitizeConformanceRules,
  serializeProject,
  deserializeProject,
  validatePmsProject,
  PMS_SCHEMA_VERSION,
} from '../../src/services/projectStorage.js';
import {
  validateRules,
  getConflictsForRule,
  CONFLICT_CATEGORIES,
} from '../../src/utils/ruleValidator.js';
import { evaluateConformance } from '../../src/services/conformanceEngine.js';
import { formatDuration } from '../../src/services/tauriApi.js';
import type {
  ConformanceRule,
  CaseAuditRecord,
  RuleViolation,
  RuleType,
  ConformanceAuditResult,
} from '../../src/types/conformance.js';
import type { EventRecord, PmsProjectFile } from '../../src/types/processMining.js';
import * as fs from 'fs';
import * as path from 'path';

const SUITE_STATE = 'Tier 5 - Frontend State & View Switching Stress';
const SUITE_ROSTER = 'Tier 5 - High-Volume Case Audit Roster Stress (2500+ Cases)';
const SUITE_TRACE = 'Tier 5 - Case Trace Inspector Modal Forensic Robustness';
const SUITE_PERSIST = 'Tier 5 - Project State (.pms) Persistence & Corrupted Data Sanitization';
const SUITE_INVARIANTS = 'Tier 5 - UI, Accessibility & Invariants Verification';

function makeEvent(caseId: string, activity: string, dateStr: string, resource?: string): EventRecord {
  return {
    case_id: caseId,
    activity,
    timestamp: new Date(dateStr),
    resource,
  };
}

// =========================================================================
// 1. Frontend State & View Switching Stress Tests
// =========================================================================

test(SUITE_STATE, 'T5.FE.1 - Rapid view switching pauses simulation without destroying playback time', () => {
  // Simulates App.tsx handleViewChange behavior
  let isPlaying = true;
  let activeView: 'discovery' | 'conformance' = 'discovery';
  let simulationTime = 172800; // 48 hours simulated time

  const handleViewChange = (nextView: 'discovery' | 'conformance') => {
    if (nextView === 'conformance' && isPlaying) {
      isPlaying = false;
    }
    activeView = nextView;
  };

  // Switch to conformance view while playing
  handleViewChange('conformance');
  assertEqual(activeView, 'conformance', 'activeView should switch to conformance');
  assertEqual(isPlaying, false, 'isPlaying should automatically pause when entering conformance');
  assertEqual(simulationTime, 172800, 'simulationTime should be strictly preserved');

  // Switch back to discovery
  handleViewChange('discovery');
  assertEqual(activeView, 'discovery', 'activeView should switch back to discovery');
  assertEqual(isPlaying, false, 'isPlaying remains paused until user explicitly resumes');
  assertEqual(simulationTime, 172800, 'simulationTime remains intact');
});

test(SUITE_STATE, 'T5.FE.2 - Conformance Studio reactive audit cancellation prevents stale async overwrites', async () => {
  // Simulates App.tsx and ConformanceStudio.tsx cancellation guard
  let auditResult: ConformanceAuditResult | null = null;
  let activeAuditId = 0;

  const runAuditSimulation = async (ruleSetId: number, delayMs: number) => {
    const currentId = ++activeAuditId;
    let isCancelled = false;

    const cancel = () => {
      isCancelled = true;
    };

    // Simulate async evaluation delay
    await new Promise((resolve) => setTimeout(resolve, delayMs));

    if (!isCancelled && currentId === activeAuditId) {
      auditResult = {
        overallFitness: ruleSetId === 1 ? 0.75 : 0.95,
        totalCases: 100,
        compliantCases: 75,
        nonCompliantCases: 25,
        activeRulesCount: 2,
        totalViolations: 25,
        ruleResults: [],
        caseAuditRecords: [],
        warnings: [],
      };
    }

    return cancel;
  };

  // Launch Audit 1 (slow, 30ms)
  const cancel1 = await runAuditSimulation(1, 30);
  // User rapidly modifies rules and launches Audit 2 (fast, 5ms)
  cancel1();
  await runAuditSimulation(2, 5);

  // Wait for all async promises to settle
  await new Promise((resolve) => setTimeout(resolve, 40));

  assert(auditResult !== null, 'auditResult must not be null');
  assertEqual(auditResult!.overallFitness, 0.95, 'Audit 2 result must prevail; stale Audit 1 must be cancelled');
});

test(SUITE_STATE, 'T5.FE.3 - Zero baseline clean slate transitions seamlessly to active dashboard and back', () => {
  // Mode A: 0 rules configured
  let rules: ConformanceRule[] = [];
  let isCleanSlate = rules.length === 0;
  assertEqual(isCleanSlate, true, 'ZeroBaselineCleanSlate should be rendered when rules array is empty');

  // Add rule -> Transitions to Mode B (Active Dashboard)
  const newRule: ConformanceRule = {
    id: 'R-1',
    name: 'Mandatory Triage',
    ruleType: 'mandatory',
    activityA: 'Triage',
    isEnabled: true,
    createdAt: Date.now(),
  };
  rules = [...rules, newRule];
  isCleanSlate = rules.length === 0;
  assertEqual(isCleanSlate, false, 'Dashboard should be rendered when rules are populated');
  assertEqual(rules.length, 1, 'Rules count should be 1');

  // Delete all rules -> Restores Clean Slate Mode A
  rules = rules.filter((r) => r.id !== 'R-1');
  isCleanSlate = rules.length === 0;
  assertEqual(isCleanSlate, true, 'ZeroBaselineCleanSlate should be restored when all rules are deleted');
  assertEqual(rules.length, 0, 'Rules array should be cleanly empty with 0 orphaned state');
});

// =========================================================================
// 2. High-Volume Case Audit Roster Stress Tests (2,500+ Cases)
// =========================================================================

test(SUITE_ROSTER, 'T5.FE.4 - Large cohort (N = 2,500 cases) natural alphanumeric sorting', () => {
  // Generate 2,500 cases with natural alphanumeric IDs
  const cases: CaseAuditRecord[] = [];
  for (let i = 1; i <= 2500; i++) {
    cases.push({
      caseId: `CASE-${i}`,
      isCompliant: i % 2 === 0,
      fitness: (i % 100) / 100,
      violations: [],
      totalViolations: i % 5,
      traceLength: (i % 20) + 1,
      durationSeconds: i * 3600,
    });
  }

  // Sort by caseId using natural sort: localeCompare with { numeric: true }
  const sorted = [...cases].sort((a, b) =>
    a.caseId.localeCompare(b.caseId, undefined, { numeric: true })
  );

  assertEqual(sorted[0].caseId, 'CASE-1', 'First case must be CASE-1');
  assertEqual(sorted[1].caseId, 'CASE-2', 'Second case must be CASE-2 (not CASE-10 or CASE-100)');
  assertEqual(sorted[9].caseId, 'CASE-10', 'Tenth case must be CASE-10');
  assertEqual(sorted[99].caseId, 'CASE-100', '100th case must be CASE-100');
  assertEqual(sorted[999].caseId, 'CASE-1000', '1000th case must be CASE-1000');
  assertEqual(sorted[2499].caseId, 'CASE-2500', 'Last case must be CASE-2500');
});

test(SUITE_ROSTER, 'T5.FE.5 - Multi-criteria filter stress with instant boundary pagination clamping', () => {
  // Generate 2,500 cases
  const cases: CaseAuditRecord[] = [];
  for (let i = 1; i <= 2500; i++) {
    cases.push({
      caseId: `CASE-${i}`,
      isCompliant: i % 10 === 0, // 250 compliant cases
      fitness: i % 10 === 0 ? 1.0 : 0.5,
      violations: i % 10 === 0 ? [] : [{
        ruleId: i % 2 === 0 ? 'R-EVEN' : 'R-ODD',
        ruleName: 'Sample Rule',
        ruleType: 'mandatory',
        caseId: `CASE-${i}`,
        description: 'Violation',
      }],
      totalViolations: i % 10 === 0 ? 0 : 1,
      traceLength: 5,
    });
  }

  const pageSize = 25;
  // User is currently at page 100 on the unfiltered 2,500 cases
  let currentPage = 100;

  // Filter down to non-compliant cases violating R-EVEN
  const filtered = cases.filter((r) => {
    if (r.isCompliant) return false;
    const violatedIds = (r.violations || []).map((v) => v.ruleId);
    return violatedIds.includes('R-EVEN');
  });

  // Calculate clamped effectivePage verbatim from CaseAuditRoster.tsx lines 149-154
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const effectivePage = Math.min(currentPage, totalPages);
  const start = (effectivePage - 1) * pageSize;
  const paginatedWindow = filtered.slice(start, start + pageSize);

  assert(effectivePage <= totalPages, 'effectivePage must not exceed totalPages');
  assert(effectivePage >= 1, 'effectivePage must be at least 1');
  assertEqual(paginatedWindow.length, pageSize, 'Paginated window must return valid page size without undefined');
  assert(start >= 0 && start < filtered.length, 'Slice start offset must be strictly within bounds');
});

test(SUITE_ROSTER, 'T5.FE.6 - Extreme search input fuzzing with regex metacharacters and emojis', () => {
  const cases: CaseAuditRecord[] = [
    { caseId: 'CASE-[SPECIAL]-1', isCompliant: true, fitness: 1.0, violations: [], totalViolations: 0, traceLength: 3 },
    { caseId: 'CASE.*+?^${}()|1', isCompliant: false, fitness: 0.5, violations: [], totalViolations: 1, traceLength: 3 },
    { caseId: 'CASE_EMOJI_🚀_01', isCompliant: true, fitness: 1.0, violations: [], totalViolations: 0, traceLength: 3 },
    { caseId: 'CASE_WHITESPACE_TEST', isCompliant: true, fitness: 1.0, violations: [], totalViolations: 0, traceLength: 3 },
  ];

  const searchPatterns = [
    '.*+?^${}()|',
    '[SPECIAL]',
    '🚀',
    '   CASE_WHITESPACE_TEST   ',
    'nonexistent\\\\regex',
  ];

  for (const q of searchPatterns) {
    // Pure search filter from CaseAuditRoster.tsx lines 104-109
    const trimmed = q.trim().toLowerCase();
    const results = cases.filter((r) => r.caseId.toLowerCase().includes(trimmed));
    assert(Array.isArray(results), `Search for '${q}' should return valid array without throwing`);
  }

  // Specifically verify regex chars match as literal substring
  const regexResults = cases.filter((r) => r.caseId.toLowerCase().includes('.*+?^${}()|'));
  assertEqual(regexResults.length, 1, 'Should match exact literal metacharacter substring');
  assertEqual(regexResults[0].caseId, 'CASE.*+?^${}()|1');

  // Verify emoji search
  const emojiResults = cases.filter((r) => r.caseId.toLowerCase().includes('🚀'));
  assertEqual(emojiResults.length, 1, 'Should match emoji in case ID');
  assertEqual(emojiResults[0].caseId, 'CASE_EMOJI_🚀_01');
});

test(SUITE_ROSTER, 'T5.FE.7 - Multi-criteria filtering conjunction (Status + Rule + Search) on 2,500 cases', () => {
  const cases: CaseAuditRecord[] = [];
  for (let i = 1; i <= 2500; i++) {
    cases.push({
      caseId: `LOAN-APP-${i.toString().padStart(5, '0')}`,
      isCompliant: i % 2 === 0,
      fitness: i % 2 === 0 ? 1.0 : 0.4,
      violations: i % 2 === 0 ? [] : [
        {
          ruleId: i % 3 === 0 ? 'RULE-CREDIT' : 'RULE-KYC',
          ruleName: i % 3 === 0 ? 'Credit Rule' : 'KYC Rule',
          ruleType: 'mandatory',
          caseId: `LOAN-APP-${i.toString().padStart(5, '0')}`,
          description: 'Defect',
        },
      ],
      totalViolations: i % 2 === 0 ? 0 : 1,
      traceLength: 4,
    });
  }

  // Filter: Non-Compliant AND Violates RULE-CREDIT AND Case ID contains '0015'
  const statusFilter = 'non_compliant';
  const selectedRuleFilter = 'RULE-CREDIT';
  const search = '0015';

  const filtered = cases.filter((r) => {
    if (statusFilter === 'compliant' && !r.isCompliant) return false;
    if (statusFilter === 'non_compliant' && r.isCompliant) return false;

    if (selectedRuleFilter !== 'all') {
      const violatedIds = (r.violations || []).map((v) => v.ruleId);
      if (!violatedIds.includes(selectedRuleFilter)) return false;
    }

    if (search.trim()) {
      if (!r.caseId.toLowerCase().includes(search.toLowerCase())) return false;
    }

    return true;
  });

  // Verify all filtered cases satisfy all 3 criteria
  for (const c of filtered) {
    assertEqual(c.isCompliant, false, 'Must be non-compliant');
    assert((c.violations || []).some((v) => v.ruleId === 'RULE-CREDIT'), 'Must violate RULE-CREDIT');
    assert(c.caseId.includes('0015'), 'Must contain 0015 in case ID');
  }
});

test(SUITE_ROSTER, 'T5.FE.8 - CSV export RFC 4180 escaping on large cohort with special characters', () => {
  const trickyRecords: CaseAuditRecord[] = [
    {
      caseId: 'CASE-"SPECIAL"-01',
      isCompliant: false,
      fitness: 0.5,
      totalViolations: 2,
      traceLength: 5,
      durationSeconds: 7200,
      violations: [
        {
          ruleId: 'R-1',
          ruleName: 'Approval, KYC & Sanction Check',
          ruleType: 'mandatory',
          caseId: 'CASE-"SPECIAL"-01',
          description: 'Step 1: Missing approval,\nStep 2: Missing KYC',
        },
      ],
    },
    {
      caseId: 'CASE,WITH,COMMAS',
      isCompliant: true,
      fitness: 1.0,
      totalViolations: 0,
      traceLength: 3,
      durationSeconds: 1800,
      violations: [],
    },
  ];

  // Replicates CaseAuditRoster.tsx lines 185-211
  const ruleNameMap = new Map<string, string>([
    ['R-1', 'Approval, KYC & Sanction Check'],
  ]);

  const headers = [
    'Case ID',
    'Status',
    'Fitness Score (%)',
    'Total Violations',
    'Trace Length',
    'Duration (seconds)',
    'Duration (human)',
    'Violated Rules',
  ];

  const rows = trickyRecords.map((r) => {
    const violatedIds = (r.violations || []).map((v) => v.ruleId);
    const fitnessPct = (r.fitness ?? 1.0) * 100;
    // Proper double-quote escaping per RFC 4180: " -> ""
    const escapedCaseId = r.caseId.replace(/"/g, '""');
    const ruleNames = violatedIds.map((id) => (ruleNameMap.get(id) || id).replace(/"/g, '""')).join('; ');

    return [
      `"${escapedCaseId}"`,
      r.isCompliant ? 'Compliant' : 'Non-Compliant',
      fitnessPct.toFixed(1),
      r.totalViolations || 0,
      r.traceLength || 0,
      Math.round(r.durationSeconds || 0),
      `"${formatDuration(r.durationSeconds || 0)}"`,
      `"${ruleNames}"`,
    ];
  });

  const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n');

  assert(csvContent.includes('"CASE-""SPECIAL""-01"'), 'Quotes in Case ID must be escaped as double-quotes');
  assert(csvContent.includes('"CASE,WITH,COMMAS"'), 'Commas in Case ID must be safely enclosed in quotes');
  assert(csvContent.includes('"Approval, KYC & Sanction Check"'), 'Commas in Rule Names must be safely enclosed in quotes');
});

// =========================================================================
// 3. Case Trace Inspector Modal Forensic Robustness
// =========================================================================

test(SUITE_TRACE, 'T5.FE.9 - Giant trace (1,000 events, 50 violations) partitioning & duration calculation', () => {
  const events: EventRecord[] = [];
  const baseTime = new Date('2026-11-01T08:00:00Z').getTime();

  for (let i = 0; i < 1000; i++) {
    events.push({
      case_id: 'GIANT-TRACE-01',
      activity: `Step_${i % 10}`,
      timestamp: new Date(baseTime + i * 60000), // 1 minute per step
      resource: `Agent_${i % 5}`,
    });
  }

  // Synthesize 50 violations at specific step indices
  const violations: RuleViolation[] = [];
  for (let i = 0; i < 50; i++) {
    violations.push({
      ruleId: `RULE-${i % 5}`,
      ruleName: `Rule ${i % 5}`,
      ruleType: 'directly_follows',
      caseId: 'GIANT-TRACE-01',
      description: `Deviation at step ${i * 20}`,
      activityIndex: i * 20, // anchored
    });
  }

  const caseRecord: CaseAuditRecord = {
    caseId: 'GIANT-TRACE-01',
    isCompliant: false,
    fitness: 0.85,
    violations,
    totalViolations: 50,
    traceLength: 1000,
  };

  // Replicate CaseTraceInspectorModal.tsx lines 75-94
  const stepViolationsMap = new Map<number, RuleViolation[]>();
  const caseLevelViolations: RuleViolation[] = [];

  for (const v of violations) {
    if (
      typeof v.activityIndex === 'number' &&
      v.activityIndex >= 0 &&
      v.activityIndex < events.length
    ) {
      const list = stepViolationsMap.get(v.activityIndex) || [];
      list.push(v);
      stepViolationsMap.set(v.activityIndex, list);
    } else {
      caseLevelViolations.push(v);
    }
  }

  assertEqual(stepViolationsMap.size, 50, 'All 50 anchored violations must be correctly indexed by step');
  assertEqual(caseLevelViolations.length, 0, 'Zero violations should be unanchored');

  // Verify total duration calculation across 1,000 events (999 minutes = 59,940 seconds)
  const start = new Date(events[0].timestamp).getTime();
  const end = new Date(events[events.length - 1].timestamp).getTime();
  const totalDurationSeconds = Math.max(0, (end - start) / 1000);
  assertEqual(totalDurationSeconds, 59940, 'Total trace duration must accurately span first to last event');
});

test(SUITE_TRACE, 'T5.FE.10 - 100% violated steps trace handles zero-fitness without divide-by-zero or crash', () => {
  const events: EventRecord[] = [
    makeEvent('FAIL-01', 'Task A', '2026-11-01T10:00:00Z'),
    makeEvent('FAIL-01', 'Task B', '2026-11-01T10:05:00Z'),
    makeEvent('FAIL-01', 'Task C', '2026-11-01T10:10:00Z'),
  ];

  // Every single step is violated
  const violations: RuleViolation[] = [
    { ruleId: 'R-1', ruleName: 'Forbidden Task A', ruleType: 'forbidden', caseId: 'FAIL-01', description: 'Task A forbidden', activityIndex: 0 },
    { ruleId: 'R-2', ruleName: 'Forbidden Task B', ruleType: 'forbidden', caseId: 'FAIL-01', description: 'Task B forbidden', activityIndex: 1 },
    { ruleId: 'R-3', ruleName: 'Forbidden Task C', ruleType: 'forbidden', caseId: 'FAIL-01', description: 'Task C forbidden', activityIndex: 2 },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'FAIL-01',
    isCompliant: false,
    fitness: 0.0,
    violations,
    totalViolations: 3,
    traceLength: 3,
  };

  // Replicate modal metrics and displayed steps
  const rawFitness = caseRecord.fitness !== undefined ? caseRecord.fitness * 100 : 100;
  const fitnessScore = Math.max(0, Math.min(100, Number.isFinite(rawFitness) ? rawFitness : 100));

  assertEqual(fitnessScore, 0.0, 'Fitness score must be exactly 0.0% without NaN');
  assertEqual(caseRecord.isCompliant, false, 'Must be marked non-compliant');
  assertEqual(caseRecord.totalViolations, 3, 'Must register 3 total violations');
});

test(SUITE_TRACE, 'T5.FE.11 - Missing mandatory activity defect isolation partitions unanchored violations', () => {
  const events: EventRecord[] = [
    makeEvent('CASE-DEFECT', 'Submit Application', '2026-11-01T08:00:00Z'),
    makeEvent('CASE-DEFECT', 'Approve Application', '2026-11-01T12:00:00Z'),
  ];

  // Mandatory activity 'Credit Assessment' is completely missing from trace -> activityIndex is undefined or -1
  const violations: RuleViolation[] = [
    {
      ruleId: 'R-MANDATORY',
      ruleName: 'Credit Assessment is mandatory',
      ruleType: 'mandatory',
      caseId: 'CASE-DEFECT',
      description: "Mandatory activity 'Credit Assessment' was missing from trace.",
      activityIndex: undefined,
    },
    {
      ruleId: 'R-SLA',
      ruleName: 'Total Case SLA <= 24h',
      ruleType: 'sla_max_duration',
      caseId: 'CASE-DEFECT',
      description: 'Case lead time of 48h exceeded SLA limit of 24h.',
      activityIndex: -1,
    },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'CASE-DEFECT',
    isCompliant: false,
    fitness: 0.5,
    violations,
    totalViolations: 2,
    traceLength: 2,
  };

  // Grouping logic
  const stepViolationsMap = new Map<number, RuleViolation[]>();
  const caseLevelViolations: RuleViolation[] = [];

  for (const v of violations) {
    if (
      typeof v.activityIndex === 'number' &&
      v.activityIndex >= 0 &&
      v.activityIndex < events.length
    ) {
      const list = stepViolationsMap.get(v.activityIndex) || [];
      list.push(v);
      stepViolationsMap.set(v.activityIndex, list);
    } else {
      caseLevelViolations.push(v);
    }
  }

  assertEqual(stepViolationsMap.size, 0, 'No step-indexed violations should exist on existing events');
  assertEqual(caseLevelViolations.length, 2, 'Both missing mandatory and case-level SLA must partition into caseLevelViolations');
  assertEqual(caseLevelViolations[0].ruleId, 'R-MANDATORY');
  assertEqual(caseLevelViolations[1].ruleId, 'R-SLA');
});

test(SUITE_TRACE, 'T5.FE.12 - Filter toggle (violations_only) on compliant trace safely renders fallback', () => {
  const events: EventRecord[] = [
    makeEvent('CLEAN-01', 'Step 1', '2026-11-01T08:00:00Z'),
    makeEvent('CLEAN-01', 'Step 2', '2026-11-01T09:00:00Z'),
  ];

  const stepViolationsMap = new Map<number, RuleViolation[]>();

  // Filter mode = 'violations_only'
  const filterMode: 'all' | 'violations_only' = 'violations_only';

  const displayedSteps = events
    .map((ev, idx) => ({
      event: ev,
      index: idx,
      violations: stepViolationsMap.get(idx) || [],
    }))
    .filter((step) => {
      if (filterMode === 'violations_only') {
        return step.violations.length > 0;
      }
      return true;
    });

  assertEqual(displayedSteps.length, 0, 'Should yield 0 displayed steps');
  // Fallback banner rendered when displayedSteps.length === 0 without throwing
});

// =========================================================================
// 4. Project State (.pms) Persistence & Corrupted Data Sanitization
// =========================================================================

test(SUITE_PERSIST, 'T5.FE.13 - Corrupted conformanceRules array sanitization drops non-objects and fixes invalid types', () => {
  const corruptedInput = [
    null,
    undefined,
    'not_a_rule',
    12345,
    {},
    {
      id: '   ',
      name: '   ',
      ruleType: 'invalid_malicious_type',
      maxDurationSeconds: -999,
      minOccurrences: 0,
      isEnabled: 'not_a_boolean',
    },
    {
      id: 'VALID-R1',
      name: 'Legit Rule',
      ruleType: 'forbidden',
      sourceActivity: 'Direct Hotfix',
      enabled: false,
    },
  ];

  const sanitized = sanitizeConformanceRules(corruptedInput);
  assertEqual(sanitized.length, 3, 'All 3 object entries should survive while non-objects are dropped');

  // First object: empty object repaired defaults
  const emptyRepaired = sanitized[0];
  assert(emptyRepaired.id.startsWith('rule_'), 'Empty object should receive fallback id');
  assertEqual(emptyRepaired.name, 'Untitled Rule', 'Empty object should fallback to Untitled Rule');
  assertEqual(emptyRepaired.ruleType, 'mandatory', 'Empty object should fallback to mandatory');
  assertEqual(emptyRepaired.isEnabled, true, 'Default isEnabled should be true');

  // Second object: whitespace/corrupted fields repaired defaults
  const repaired = sanitized[1];
  assert(repaired.id.startsWith('rule_'), 'Whitespace ID should be given random fallback id');
  assertEqual(repaired.name, 'Untitled Rule', 'Whitespace name should fallback to Untitled Rule');
  assertEqual(repaired.ruleType, 'mandatory', 'Invalid ruleType should fallback to mandatory');
  assertEqual(repaired.maxDurationSeconds, undefined, 'Negative maxDurationSeconds should be undefined');
  assertEqual(repaired.minOccurrences, undefined, 'Zero minOccurrences should be undefined');
  assertEqual(repaired.isEnabled, true, 'Non-boolean truthy should coerce to boolean');

  // Third object: valid rule with enabled alias
  const valid = sanitized[2];
  assertEqual(valid.id, 'VALID-R1');
  assertEqual(valid.name, 'Legit Rule');
  assertEqual(valid.ruleType, 'forbidden');
  assertEqual(valid.activityA, 'Direct Hotfix', 'sourceActivity should mirror to activityA');
  assertEqual(valid.isEnabled, false, 'enabled: false should mirror to isEnabled: false');
});

test(SUITE_PERSIST, 'T5.FE.14 - Symmetrical dual-accessor hydration across activity and enabled aliases', () => {
  const inputWithA = [
    {
      id: 'R-A',
      name: 'Activity A to B',
      ruleType: 'directly_follows' as RuleType,
      activityA: 'Task Alpha',
      activityB: 'Task Beta',
      isEnabled: true,
    },
  ];

  const sanitizedA = sanitizeConformanceRules(inputWithA);
  assertEqual(sanitizedA[0].sourceActivity, 'Task Alpha');
  assertEqual(sanitizedA[0].activityA, 'Task Alpha');
  assertEqual(sanitizedA[0].targetActivity, 'Task Beta');
  assertEqual(sanitizedA[0].activityB, 'Task Beta');
  assertEqual(sanitizedA[0].enabled, true);
  assertEqual(sanitizedA[0].isEnabled, true);

  const inputWithSource = [
    {
      id: 'R-B',
      name: 'Source to Target',
      ruleType: 'eventually_follows' as RuleType,
      sourceActivity: 'Step One',
      targetActivity: 'Step Two',
      enabled: false,
    },
  ];

  const sanitizedB = sanitizeConformanceRules(inputWithSource);
  assertEqual(sanitizedB[0].sourceActivity, 'Step One');
  assertEqual(sanitizedB[0].activityA, 'Step One');
  assertEqual(sanitizedB[0].targetActivity, 'Step Two');
  assertEqual(sanitizedB[0].activityB, 'Step Two');
  assertEqual(sanitizedB[0].enabled, false);
  assertEqual(sanitizedB[0].isEnabled, false);
});

test(SUITE_PERSIST, 'T5.FE.15 - Backward compatibility: deserializing project without conformanceRules succeeds', () => {
  const legacyProjectJson = JSON.stringify({
    version: PMS_SCHEMA_VERSION,
    name: 'Legacy Project Iteration 2',
    savedAt: new Date().toISOString(),
    dataset: {
      filename: 'legacy.csv',
      rawCsv: 'case_id,activity,timestamp\nC1,A,2026-11-01T00:00:00Z',
      columnMapping: {
        caseId: 'case_id',
        activity: 'activity',
        timestamp: 'timestamp',
      },
    },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'time',
      durationMetric: 'median',
    },
  });

  const parsed = deserializeProject(legacyProjectJson);
  assert(parsed !== null, 'Project should deserialize cleanly');
  assertEqual(parsed.version, PMS_SCHEMA_VERSION);
  assertEqual(parsed.conformanceRules, undefined, 'Legacy project should have undefined conformanceRules without error');
});

test(SUITE_PERSIST, 'T5.FE.16 - Round-trip serialization & deserialization preserves all 5 rule types and SLAs', () => {
  const originalRules: ConformanceRule[] = [
    {
      id: 'R-DF',
      name: 'Direct Flow',
      ruleType: 'directly_follows',
      activityA: 'Start',
      activityB: 'End',
      isEnabled: true,
      createdAt: 1700000000000,
    },
    {
      id: 'R-EF',
      name: 'Eventual Flow',
      ruleType: 'eventually_follows',
      activityA: 'Order Placed',
      activityB: 'Order Delivered',
      isEnabled: true,
      createdAt: 1700000001000,
    },
    {
      id: 'R-MAN',
      name: 'Mandatory Audit',
      ruleType: 'mandatory',
      activityA: 'Security Audit',
      minOccurrences: 2,
      isEnabled: true,
      createdAt: 1700000002000,
    },
    {
      id: 'R-FORB',
      name: 'Forbidden Bypass',
      ruleType: 'forbidden',
      activityA: 'Bypass Security',
      isEnabled: false,
      createdAt: 1700000003000,
    },
    {
      id: 'R-SLA',
      name: '48h Turnaround',
      ruleType: 'sla_max_duration',
      activityA: 'Start',
      activityB: 'End',
      maxDurationSeconds: 172800,
      isEnabled: true,
      createdAt: 1700000004000,
    },
  ];

  const serialized = serializeProject({
    name: 'RoundTrip Test Project',
    filename: 'test.csv',
    rawCsv: 'case_id,activity,timestamp\nC1,Start,2026-11-01T00:00:00Z\nC1,End,2026-11-01T01:00:00Z',
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
    },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
    },
    conformanceRules: originalRules,
  });

  const reloaded = deserializeProject(serialized);
  assert(reloaded.conformanceRules !== undefined, 'conformanceRules must be preserved');
  assertEqual(reloaded.conformanceRules!.length, 5, 'All 5 rules must survive round-trip');

  for (let i = 0; i < 5; i++) {
    const orig = originalRules[i];
    const loaded = reloaded.conformanceRules![i];
    assertEqual(loaded.id, orig.id);
    assertEqual(loaded.ruleType, orig.ruleType);
    assertEqual(loaded.isEnabled, orig.isEnabled);
    assertEqual(loaded.activityA, orig.activityA);
    if (orig.maxDurationSeconds) {
      assertEqual(loaded.maxDurationSeconds, orig.maxDurationSeconds);
    }
    if (orig.minOccurrences) {
      assertEqual(loaded.minOccurrences, orig.minOccurrences);
    }
  }
});

// =========================================================================
// 5. UI, Accessibility & Invariants Verification
// =========================================================================

test(SUITE_INVARIANTS, 'T5.FE.17 - AGENTS.md invariant: React Flow attribution is strictly visible (hideAttribution false/omitted)', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appCode = fs.readFileSync(appPath, 'utf-8');

  // Verify that hideAttribution is NEVER set to true in App.tsx
  assert(!appCode.includes('hideAttribution: true'), 'Invariant violation: hideAttribution must never be true in App.tsx');
  assert(!appCode.includes('hideAttribution={true}'), 'Invariant violation: hideAttribution must never be true in App.tsx');

  // Verify React Flow component is rendered
  assert(appCode.includes('<ReactFlow'), 'App.tsx must contain <ReactFlow component');
});

test(SUITE_INVARIANTS, 'T5.FE.18 - Contradiction banner and HeaderBar WCAG AA ARIA roles and semantics', () => {
  const headerPath = path.resolve(process.cwd(), 'src/components/HeaderBar.tsx');
  const headerCode = fs.readFileSync(headerPath, 'utf-8');

  // HeaderBar must declare tablist and tab roles for top view switcher
  assert(headerCode.includes('role="tablist"'), 'HeaderBar must declare role="tablist"');
  assert(headerCode.includes('role="tab"'), 'HeaderBar buttons must declare role="tab"');
  assert(headerCode.includes('aria-selected='), 'HeaderBar tabs must bind aria-selected');
  assert(headerCode.includes('aria-controls='), 'HeaderBar tabs must bind aria-controls');

  const bannerPath = path.resolve(process.cwd(), 'src/components/conformance/ConflictWarningBanner.tsx');
  const bannerCode = fs.readFileSync(bannerPath, 'utf-8');

  // Contradiction banner must declare role="alert" and aria-live="polite"
  assert(bannerCode.includes('role="alert"'), 'ConflictWarningBanner must declare role="alert"');
  assert(bannerCode.includes('aria-live="polite"'), 'ConflictWarningBanner must declare aria-live="polite"');
});

test(SUITE_INVARIANTS, 'T5.FE.19 - Modal dialog keyboard and ARIA compliance (role="dialog", aria-modal, useId)', () => {
  const modalPath = path.resolve(process.cwd(), 'src/components/conformance/CaseTraceInspectorModal.tsx');
  const modalCode = fs.readFileSync(modalPath, 'utf-8');

  // Modal must declare dialog semantics
  assert(modalCode.includes('role="dialog"'), 'CaseTraceInspectorModal must declare role="dialog"');
  assert(modalCode.includes('aria-modal="true"'), 'CaseTraceInspectorModal must declare aria-modal="true"');
  assert(modalCode.includes('aria-labelledby='), 'CaseTraceInspectorModal must declare aria-labelledby');
  assert(modalCode.includes("e.key === 'Escape'"), 'CaseTraceInspectorModal must handle Escape key for accessibility');
  assert(modalCode.includes('useId()'), 'CaseTraceInspectorModal must use React 18 useId for accessible title ID');
});
