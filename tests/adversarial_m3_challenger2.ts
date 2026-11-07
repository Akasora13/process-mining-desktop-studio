/**
 * Empirical Challenger 2 Test Harness for Milestone 3
 * Scope: Trace Timeline Inspector (CaseTraceInspectorModal) & PMS Persistence (projectStorage.ts)
 */

import {
  serializeProject,
  deserializeProject,
  validatePmsProject,
  sanitizeConformanceRules,
  loadProjectModel,
  PMS_SCHEMA_VERSION,
  type SerializeProjectParams,
} from '../src/services/projectStorage';
import { evaluateConformance } from '../src/services/conformanceEngine';
import type {
  ConformanceRule,
  RuleViolation,
  CaseAuditRecord,
  RuleType,
} from '../src/types/conformance';
import type { EventRecord } from '../src/types/processMining';
import { DEFAULT_SAMPLE_CSV } from '../src/services/tauriApi';

// ANSI terminal colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failureDetails: string[] = [];

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${msg}: Expected ${e}, but got ${a}`);
  }
}

function assertThrows(fn: () => void, expectedSubstring: string, testName: string) {
  let threw = false;
  try {
    fn();
  } catch (err: any) {
    threw = true;
    if (!err.message.includes(expectedSubstring)) {
      throw new Error(
        `[${testName}] Expected error containing "${expectedSubstring}", but got: "${err.message}"`
      );
    }
  }
  if (!threw) {
    throw new Error(`[${testName}] Expected function to throw error containing "${expectedSubstring}", but it succeeded without error.`);
  }
}

function runTest(name: string, fn: () => void) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ${GREEN}✓${RESET} ${name}`);
  } catch (err: any) {
    failedTests++;
    console.error(`  ${RED}✗${RESET} ${name}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    failureDetails.push(`[${name}] ${err.message}`);
  }
}

async function runAsyncTest(name: string, fn: () => Promise<void>) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  ${GREEN}✓${RESET} ${name}`);
  } catch (err: any) {
    failedTests++;
    console.error(`  ${RED}✗${RESET} ${name}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    failureDetails.push(`[${name}] ${err.message}`);
  }
}

async function runAllTests() {
  console.log(`${BOLD}${CYAN}======================================================${RESET}`);
  console.log(`${BOLD}${CYAN}   CHALLENGER 2: MILESTONE 3 EMPIRICAL HARNESS       ${RESET}`);
  console.log(`${BOLD}${CYAN}   Trace Inspector & PMS Persistence Deep Audit      ${RESET}`);
  console.log(`${BOLD}${CYAN}======================================================${RESET}\n`);

  // ============================================================================
  // PART A: PMS PERSISTENCE EMPIRICAL CHALLENGES (projectStorage.ts)
  // ============================================================================
  console.log(`${BOLD}--- Part A: PMS Conformance Persistence (.pms format) ---${RESET}`);

  runTest('A1.1 - Round-trip serialization preserves all 5 conformance rule types with 100% field fidelity', () => {
  const rules: ConformanceRule[] = [
    {
      id: 'rule_df_1',
      name: 'Credit Check Directly Follows Application',
      ruleType: 'directly_follows',
      sourceActivity: 'Submit Application',
      activityA: 'Submit Application',
      targetActivity: 'Credit Check',
      activityB: 'Credit Check',
      isEnabled: true,
      enabled: true,
      description: 'Application must immediately trigger credit check',
      createdAt: 1730000000000,
    },
    {
      id: 'rule_ef_1',
      name: 'Disbursement Eventually Follows Approval',
      ruleType: 'eventually_follows',
      sourceActivity: 'Approve Application',
      activityA: 'Approve Application',
      targetActivity: 'Disburse Funds',
      activityB: 'Disburse Funds',
      isEnabled: true,
      enabled: true,
      description: 'Approved funds must eventually be disbursed',
      createdAt: 1730000001000,
    },
    {
      id: 'rule_mand_1',
      name: 'Identity Verification Mandatory',
      ruleType: 'mandatory',
      sourceActivity: 'Verify Identity',
      activityA: 'Verify Identity',
      minOccurrences: 2,
      isEnabled: true,
      enabled: true,
      description: 'Two-factor KYC verification required',
      createdAt: 1730000002000,
    },
    {
      id: 'rule_forb_1',
      name: 'Manual Bypass Forbidden',
      ruleType: 'forbidden',
      sourceActivity: 'Manual Bypass',
      activityA: 'Manual Bypass',
      isEnabled: false,
      enabled: false,
      description: 'Disabled rule: Manual override forbidden',
      createdAt: 1730000003000,
    },
    {
      id: 'rule_sla_1',
      name: 'Assessment Max SLA 48h',
      ruleType: 'sla_max_duration',
      sourceActivity: 'Submit Application',
      activityA: 'Submit Application',
      targetActivity: 'Assess Risk',
      activityB: 'Assess Risk',
      maxDurationSeconds: 172800,
      isEnabled: true,
      enabled: true,
      description: 'Assessment SLA threshold 48 hours',
      createdAt: 1730000004000,
    },
  ];

  const params: SerializeProjectParams = {
    name: 'Comprehensive Banking Audit Project',
    filename: 'loan_sample.csv',
    rawCsv: DEFAULT_SAMPLE_CSV,
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
      resource: 'resource',
    },
    filters: {
      mandatoryActivities: ['Submit Application'],
      minDurationSeconds: 60,
    },
    uiState: {
      activityPct: 0.9,
      pathPct: 0.75,
      metricMode: 'time',
      durationMetric: 'median',
      selectedVariantId: 1,
    },
    conformanceRules: rules,
  };

  const json = serializeProject(params);
  const loaded = deserializeProject(json);

  assert(Boolean(loaded.conformanceRules), 'Loaded project must contain conformanceRules array');
  assertEqual(loaded.conformanceRules!.length, 5, 'Must contain exactly 5 rules');

  for (let i = 0; i < rules.length; i++) {
    const original = rules[i];
    const reloaded = loaded.conformanceRules![i];

    assertEqual(reloaded.id, original.id, `Rule ${i} ID match`);
    assertEqual(reloaded.name, original.name, `Rule ${i} Name match`);
    assertEqual(reloaded.ruleType, original.ruleType, `Rule ${i} RuleType match`);
    assertEqual(reloaded.sourceActivity, original.sourceActivity, `Rule ${i} sourceActivity match`);
    assertEqual(reloaded.activityA, original.activityA, `Rule ${i} activityA match`);
    assertEqual(reloaded.targetActivity, original.targetActivity, `Rule ${i} targetActivity match`);
    assertEqual(reloaded.activityB, original.activityB, `Rule ${i} activityB match`);
    assertEqual(reloaded.minOccurrences, original.minOccurrences, `Rule ${i} minOccurrences match`);
    assertEqual(reloaded.maxDurationSeconds, original.maxDurationSeconds, `Rule ${i} maxDurationSeconds match`);
    assertEqual(reloaded.isEnabled, original.isEnabled, `Rule ${i} isEnabled match`);
    assertEqual(reloaded.enabled, original.enabled, `Rule ${i} enabled match`);
    assertEqual(reloaded.description, original.description, `Rule ${i} description match`);
    assertEqual(reloaded.createdAt, original.createdAt, `Rule ${i} createdAt match`);
  }
});

runTest('A1.2 - Backward compatibility: Loads legacy Iteration 2 project without conformanceRules cleanly', () => {
  const legacyProjectJson = JSON.stringify({
    version: PMS_SCHEMA_VERSION,
    name: 'Legacy Iteration 2 Project',
    savedAt: '2026-10-25T12:00:00.000Z',
    dataset: {
      filename: 'legacy_data.csv',
      rawCsv: DEFAULT_SAMPLE_CSV,
      columnMapping: {
        caseId: 'case_id',
        activity: 'activity',
        timestamp: 'timestamp',
      },
    },
    filters: {},
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'time',
      durationMetric: 'median',
      selectedVariantId: null,
    },
    // No conformanceRules key present!
  });

  const loaded = deserializeProject(legacyProjectJson);
  assertEqual(loaded.version, PMS_SCHEMA_VERSION, 'Schema version matches');
  assertEqual(loaded.name, 'Legacy Iteration 2 Project', 'Project name intact');
  assert(loaded.conformanceRules === undefined, 'Legacy project without rules produces undefined conformanceRules');
});

runTest('A1.3 - Empty or omitted rules during serialization omits or preserves clean absence', () => {
  const paramsNoRules: SerializeProjectParams = {
    name: 'Project With No Rules',
    filename: 'test.csv',
    rawCsv: DEFAULT_SAMPLE_CSV,
    columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    uiState: { activityPct: 1.0, pathPct: 1.0 },
    conformanceRules: [],
  };

  const json = serializeProject(paramsNoRules);
  const loaded = deserializeProject(json);
  assert(loaded.conformanceRules === undefined, 'Empty rules array is cleanly omitted from serialized output');
});

runTest('A1.4 - sanitizeConformanceRules handles non-array and corrupted inputs defensively', () => {
  // 1. Non-array inputs
  assertEqual(sanitizeConformanceRules(null), [], 'null input yields empty array');
  assertEqual(sanitizeConformanceRules(undefined), [], 'undefined input yields empty array');
  assertEqual(sanitizeConformanceRules(42), [], 'number input yields empty array');
  assertEqual(sanitizeConformanceRules('invalid'), [], 'string input yields empty array');
  assertEqual(sanitizeConformanceRules({}), [], 'plain object input yields empty array');

  // 2. Corrupted array contents
  const dirtyRules = [
    null,
    undefined,
    123,
    'garbage_string',
    {
      id: '', // empty id -> should get random fallback id
      name: '   ', // blank name -> should get 'Untitled Rule'
      ruleType: 'unsupported_type_xyz', // invalid type -> fallback to 'mandatory'
      activityA: '  Task A  ', // un-trimmed
      activityB: '  Task B  ',
      maxDurationSeconds: -500, // negative duration -> undefined
      minOccurrences: 0, // < 1 -> undefined
    },
    {
      id: 'valid_rule_1',
      name: 'Valid Forbidden Rule',
      ruleType: 'forbidden',
      sourceActivity: 'Task X',
      minOccurrences: 3.7, // float -> floored to 3
      maxDurationSeconds: NaN, // NaN -> undefined
      enabled: false, // legacy alias 'enabled'
    },
    {
      id: 'valid_rule_2',
      name: 'Valid SLA Rule',
      ruleType: 'sla_max_duration',
      sourceActivity: 'Task A',
      targetActivity: 'Task B',
      maxDurationSeconds: 3600,
      isEnabled: true,
    },
  ];

  const sanitized = sanitizeConformanceRules(dirtyRules);
  assertEqual(sanitized.length, 3, 'Must filter out primitives and sanitize 3 valid object structures');

  // Rule 0 (empty object + fallbacks)
  const r0 = sanitized[0];
  assert(r0.id.startsWith('rule_'), 'Empty ID replaced with fallback starting with rule_');
  assertEqual(r0.name, 'Untitled Rule', 'Blank name replaced with Untitled Rule');
  assertEqual(r0.ruleType, 'mandatory', 'Unsupported ruleType replaced with mandatory');
  assertEqual(r0.activityA, 'Task A', 'activityA is trimmed');
  assertEqual(r0.sourceActivity, 'Task A', 'sourceActivity normalized to activityA');
  assertEqual(r0.activityB, 'Task B', 'activityB is trimmed');
  assertEqual(r0.targetActivity, 'Task B', 'targetActivity normalized to activityB');
  assertEqual(r0.maxDurationSeconds, undefined, 'Negative SLA duration cleared to undefined');
  assertEqual(r0.minOccurrences, undefined, '0 minOccurrences cleared to undefined');
  assertEqual(r0.isEnabled, true, 'Default enabled is true');

  // Rule 1 (forbidden with float minOccurrences and enabled: false)
  const r1 = sanitized[1];
  assertEqual(r1.id, 'valid_rule_1', 'ID preserved');
  assertEqual(r1.name, 'Valid Forbidden Rule', 'Name preserved');
  assertEqual(r1.ruleType, 'forbidden', 'RuleType preserved');
  assertEqual(r1.minOccurrences, 3, 'minOccurrences 3.7 floored to 3');
  assertEqual(r1.maxDurationSeconds, undefined, 'NaN SLA duration cleared to undefined');
  assertEqual(r1.isEnabled, false, 'enabled: false converted to isEnabled: false');
  assertEqual(r1.enabled, false, 'enabled maintained for backward compatibility');

  // Rule 2 (SLA rule)
  const r2 = sanitized[2];
  assertEqual(r2.id, 'valid_rule_2', 'ID preserved');
  assertEqual(r2.maxDurationSeconds, 3600, 'maxDurationSeconds preserved');
  assertEqual(r2.isEnabled, true, 'isEnabled preserved');
});

runTest('A1.5 - validatePmsProject handles malformed conformanceRules field in parsed JSON without throwing', () => {
  const jsonWithCorruptedRules = JSON.stringify({
    version: PMS_SCHEMA_VERSION,
    name: 'Corrupted Rules Project',
    dataset: {
      filename: 'data.csv',
      rawCsv: DEFAULT_SAMPLE_CSV,
      columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    },
    uiState: { activityPct: 1.0, pathPct: 1.0 },
    conformanceRules: 'this should be an array but is a string',
  });

  const parsed = deserializeProject(jsonWithCorruptedRules);
  assertEqual(parsed.name, 'Corrupted Rules Project', 'Project parses without error');
  assert(parsed.conformanceRules === undefined, 'Non-array rules safely sanitized to empty/undefined');
});

  await runAsyncTest('A1.6 - loadProjectModel successfully hydrates process model from project with conformance rules', async () => {
  const params: SerializeProjectParams = {
    name: 'Hydration Test Project',
    filename: 'sample.csv',
    rawCsv: DEFAULT_SAMPLE_CSV,
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
    },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'time',
      durationMetric: 'median',
    },
    conformanceRules: [
      {
        id: 'r_load_1',
        name: 'Mandatory Loan Assessment',
        ruleType: 'mandatory',
        sourceActivity: 'Assess Loan Risk',
        isEnabled: true,
        createdAt: Date.now(),
      },
    ],
  };

  const jsonStr = serializeProject(params);
  const project = deserializeProject(jsonStr);

  const { model, project: returnedProject } = await loadProjectModel(project);
  assert(model.summary.total_cases > 0, 'Model computed successfully with > 0 cases');
  assert(model.nodes.length > 0, 'Model has nodes');
  assertEqual(returnedProject.conformanceRules?.length, 1, 'Conformance rule preserved in returned project');
  assertEqual(returnedProject.conformanceRules?.[0].sourceActivity, 'Assess Loan Risk', 'Rule source intact');
});

runTest('A1.7 - sanitizeConformanceRules parameter resilience on edge cases and whitespace', () => {
  const raw = [
    {
      id: '  rule_edge_1  ',
      name: '  Trimmed Name  ',
      ruleType: 'directly_follows',
      activityA: '  Act A  ',
      activityB: '  Act B  ',
      description: '   ', // blank -> undefined
      createdAt: 'invalid_date', // string -> fallback to Date.now()
      maxDurationSeconds: 0, // 0 -> undefined
      minOccurrences: -10, // negative -> undefined
    },
    {
      // missing activityA and activityB
      id: 'rule_edge_2',
      name: 'No Activities',
      ruleType: 'eventually_follows',
    },
  ];

  const sanitized = sanitizeConformanceRules(raw);
  assertEqual(sanitized.length, 2, '2 rules sanitized');
  assertEqual(sanitized[0].id, 'rule_edge_1', 'ID trimmed');
  assertEqual(sanitized[0].name, 'Trimmed Name', 'Name trimmed');
  assertEqual(sanitized[0].activityA, 'Act A', 'activityA trimmed');
  assertEqual(sanitized[0].sourceActivity, 'Act A', 'sourceActivity populated from activityA');
  assertEqual(sanitized[0].activityB, 'Act B', 'activityB trimmed');
  assertEqual(sanitized[0].targetActivity, 'Act B', 'targetActivity populated from activityB');
  assertEqual(sanitized[0].description, undefined, 'Blank description cleared');
  assert(typeof sanitized[0].createdAt === 'number', 'createdAt is numeric timestamp');
  assertEqual(sanitized[0].maxDurationSeconds, undefined, '0 duration cleared');
  assertEqual(sanitized[0].minOccurrences, undefined, 'negative minOccurrences cleared');

  assertEqual(sanitized[1].activityA, undefined, 'Missing activityA is undefined');
  assertEqual(sanitized[1].activityB, undefined, 'Missing activityB is undefined');
});

runTest('A1.8 - validatePmsProject handles null, empty array, and non-array conformanceRules', () => {
  const baseObj = {
    version: PMS_SCHEMA_VERSION,
    name: 'Test Project',
    dataset: {
      filename: 'data.csv',
      rawCsv: DEFAULT_SAMPLE_CSV,
      columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
    },
    uiState: { activityPct: 1.0, pathPct: 1.0 },
  };

  // 1. conformanceRules: null
  const res1 = validatePmsProject({ ...baseObj, conformanceRules: null });
  assert(res1.conformanceRules === undefined, 'null conformanceRules yields undefined');

  // 2. conformanceRules: []
  const res2 = validatePmsProject({ ...baseObj, conformanceRules: [] });
  assert(res2.conformanceRules === undefined, 'empty array conformanceRules yields undefined');

  // 3. conformanceRules: 999 (primitive)
  const res3 = validatePmsProject({ ...baseObj, conformanceRules: 999 });
  assert(res3.conformanceRules === undefined, 'numeric conformanceRules yields undefined');

  // 4. conformanceRules with 1 valid rule
  const res4 = validatePmsProject({
    ...baseObj,
    conformanceRules: [
      { id: 'r1', name: 'R1', ruleType: 'mandatory', sourceActivity: 'Step 1' },
    ],
  });
  assert(Boolean(res4.conformanceRules), 'conformanceRules array present');
  assertEqual(res4.conformanceRules!.length, 1, '1 rule retained');
});

// ============================================================================
// PART B: TRACE INSPECTOR LOGICAL INVARIANTS (CaseTraceInspectorModal.tsx)
// ============================================================================
console.log(`\n${BOLD}--- Part B: CaseTraceInspectorModal Forensic Logic & Invariants ---${RESET}`);

// Helper simulating CaseTraceInspectorModal sorting and violation grouping logic
function computeInspectorLogic(
  caseId: string | null,
  events: EventRecord[],
  caseEvents: EventRecord[] | undefined,
  caseRecord: CaseAuditRecord | null | undefined,
  rules: ConformanceRule[] = [],
  filterMode: 'all' | 'violations_only' = 'all'
) {
  if (!caseId) {
    return {
      traceEvents: [],
      stepViolationsMap: new Map<number, RuleViolation[]>(),
      caseLevelViolations: [],
      passedRules: [],
      failedRules: [],
      displayedSteps: [],
      totalDurationSeconds: 0,
    };
  }

  // 1. Chronological event sorting (Lines 54-61 of CaseTraceInspectorModal.tsx)
  const sourceList = caseEvents && caseEvents.length > 0
    ? caseEvents
    : events.filter((e) => e.case_id === caseId);

  const traceEvents = [...sourceList].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  // 2. Total duration (Lines 64-72)
  let totalDurationSeconds = 0;
  if (caseRecord?.durationSeconds !== undefined && Number.isFinite(caseRecord.durationSeconds)) {
    totalDurationSeconds = caseRecord.durationSeconds;
  } else if (traceEvents.length > 1) {
    const start = new Date(traceEvents[0].timestamp).getTime();
    const end = new Date(traceEvents[traceEvents.length - 1].timestamp).getTime();
    totalDurationSeconds = Math.max(0, (end - start) / 1000);
  }

  // 3. Partitioning step-level vs case-level violations (Lines 75-94)
  const stepViolationsMap = new Map<number, RuleViolation[]>();
  const caseLevelViolations: RuleViolation[] = [];
  const violations = caseRecord?.violations || [];

  for (const v of violations) {
    if (
      typeof v.activityIndex === 'number' &&
      v.activityIndex >= 0 &&
      v.activityIndex < traceEvents.length
    ) {
      const list = stepViolationsMap.get(v.activityIndex) || [];
      list.push(v);
      stepViolationsMap.set(v.activityIndex, list);
    } else {
      caseLevelViolations.push(v);
    }
  }

  // 4. Passed vs Failed rules evaluation (Lines 97-118)
  const activeRules = rules.filter((r) =>
    r.isEnabled !== undefined ? r.isEnabled : r.enabled !== false
  );
  const violatedIds = new Set(
    caseRecord?.violatedRuleIds || (caseRecord?.violations || []).map((v) => v.ruleId)
  );

  const passedRules: ConformanceRule[] = [];
  const failedRules: { rule: ConformanceRule; violations: RuleViolation[] }[] = [];

  for (const r of activeRules) {
    if (violatedIds.has(r.id)) {
      const matching = (caseRecord?.violations || []).filter((v) => v.ruleId === r.id);
      failedRules.push({ rule: r, violations: matching });
    } else {
      passedRules.push(r);
    }
  }

  // 5. Filtered displayed steps (Lines 121-134)
  const displayedSteps = traceEvents
    .map((event, index) => ({
      event,
      index,
      violations: stepViolationsMap.get(index) || [],
      hasViolation: (stepViolationsMap.get(index) || []).length > 0,
      stepDeltaSeconds:
        index > 0
          ? Math.max(
              0,
              (new Date(event.timestamp).getTime() - new Date(traceEvents[index - 1].timestamp).getTime()) /
                1000
            )
          : 0,
    }))
    .filter((step) => {
      if (filterMode === 'violations_only') {
        return step.violations.length > 0;
      }
      return true;
    });

  return {
    traceEvents,
    stepViolationsMap,
    caseLevelViolations,
    passedRules,
    failedRules,
    displayedSteps,
    totalDurationSeconds,
  };
}

runTest('B1.1 - Events are strictly ordered chronologically regardless of scrambled input order', () => {
  const scrambledEvents: EventRecord[] = [
    { case_id: 'C1', activity: 'Disbursement', timestamp: '2026-10-01T15:00:00Z' },
    { case_id: 'C1', activity: 'Application Submitted', timestamp: '2026-10-01T09:00:00Z' },
    { case_id: 'C1', activity: 'Credit Evaluation', timestamp: '2026-10-01T10:30:00Z' },
    { case_id: 'C1', activity: 'Loan Approved', timestamp: '2026-10-01T14:00:00Z' },
  ];

  const result = computeInspectorLogic('C1', scrambledEvents, undefined, null);
  assertEqual(result.traceEvents.length, 4, 'All 4 events retained');
  assertEqual(result.traceEvents[0].activity, 'Application Submitted', 'Step 1 is Application Submitted (09:00)');
  assertEqual(result.traceEvents[1].activity, 'Credit Evaluation', 'Step 2 is Credit Evaluation (10:30)');
  assertEqual(result.traceEvents[2].activity, 'Loan Approved', 'Step 3 is Loan Approved (14:00)');
  assertEqual(result.traceEvents[3].activity, 'Disbursement', 'Step 4 is Disbursement (15:00)');

  // Inter-step delta check
  assertEqual(result.displayedSteps[0].stepDeltaSeconds, 0, 'First step delta is 0s');
  assertEqual(result.displayedSteps[1].stepDeltaSeconds, 5400, 'Step 2 delta is 1.5h (5400s)');
  assertEqual(result.displayedSteps[2].stepDeltaSeconds, 12600, 'Step 3 delta is 3.5h (12600s)');
  assertEqual(result.displayedSteps[3].stepDeltaSeconds, 3600, 'Step 4 delta is 1.0h (3600s)');
  assertEqual(result.totalDurationSeconds, 21600, 'Total case lead time is 6h (21600s)');
});

runTest('B1.2 - Step violations anchor accurately to activityIndex with rose defect diagnosis', () => {
  const events: EventRecord[] = [
    { case_id: 'C100', activity: 'Submit', timestamp: '2026-10-01T10:00:00Z' },
    { case_id: 'C100', activity: 'Bypass Approval', timestamp: '2026-10-01T10:15:00Z' },
    { case_id: 'C100', activity: 'Disburse', timestamp: '2026-10-01T10:30:00Z' },
  ];

  const violations: RuleViolation[] = [
    {
      ruleId: 'r_forb',
      ruleName: 'No Bypass Approval',
      ruleType: 'forbidden',
      caseId: 'C100',
      description: "Forbidden activity 'Bypass Approval' occurred at step 2.",
      activityIndex: 1, // Step 2 (0-indexed 1)
      severity: 'critical',
    },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'C100',
    isCompliant: false,
    fitness: 0.5,
    violations,
    totalViolations: 1,
    traceLength: 3,
  };

  const result = computeInspectorLogic('C100', events, undefined, caseRecord);

  assertEqual(result.caseLevelViolations.length, 0, 'No case-level violations');
  assertEqual(result.displayedSteps.length, 3, '3 steps rendered');

  // Step 0: Submit -> Conforming
  assert(!result.displayedSteps[0].hasViolation, 'Step 1 (Submit) has no violation');
  assertEqual(result.displayedSteps[0].violations.length, 0, 'Step 1 has 0 violations');

  // Step 1: Bypass Approval -> Violating
  assert(result.displayedSteps[1].hasViolation, 'Step 2 (Bypass Approval) has violation');
  assertEqual(result.displayedSteps[1].violations.length, 1, 'Step 2 has 1 violation');
  assertEqual(result.displayedSteps[1].violations[0].ruleName, 'No Bypass Approval', 'Violation rule name matches');
  assertEqual(result.displayedSteps[1].violations[0].ruleType, 'forbidden', 'Violation rule type matches');

  // Step 2: Disburse -> Conforming
  assert(!result.displayedSteps[2].hasViolation, 'Step 3 (Disburse) has no violation');
});

runTest('B1.3 - Trace-level violations (missing mandatory and case SLA) are partitioned into dedicated callout', () => {
  const events: EventRecord[] = [
    { case_id: 'C200', activity: 'Order Placed', timestamp: '2026-10-01T10:00:00Z' },
    { case_id: 'C200', activity: 'Order Shipped', timestamp: '2026-10-01T20:00:00Z' },
  ];

  const violations: RuleViolation[] = [
    // 1. Mandatory check missing -> no activityIndex
    {
      ruleId: 'r_mand',
      ruleName: 'Mandatory Payment Verification',
      ruleType: 'mandatory',
      caseId: 'C200',
      description: "Mandatory activity 'Payment Verification' missing or insufficient in trace.",
      severity: 'critical',
    },
    // 2. Case lead-time SLA exceeded -> no activityIndex
    {
      ruleId: 'r_sla_case',
      ruleName: 'Order Lead Time Max 4h',
      ruleType: 'sla_max_duration',
      caseId: 'C200',
      description: 'Case lead time of 10.0h exceeded SLA threshold 4.0h.',
      severity: 'warning',
      actualDurationSeconds: 36000,
      maxDurationSeconds: 14400,
    },
    // 3. Out-of-bounds activityIndex (e.g. step 999) defensively placed in case-level callout
    {
      ruleId: 'r_err',
      ruleName: 'Ghost Step Rule',
      ruleType: 'directly_follows',
      caseId: 'C200',
      description: 'Ghost anomaly at non-existent step index 999.',
      activityIndex: 999,
      severity: 'warning',
    },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'C200',
    isCompliant: false,
    fitness: 0.25,
    violations,
    totalViolations: 3,
    traceLength: 2,
  };

  const result = computeInspectorLogic('C200', events, undefined, caseRecord);

  // All 3 violations must be partitioned into caseLevelViolations callout
  assertEqual(result.caseLevelViolations.length, 3, 'All 3 unanchored/out-of-bounds violations placed in caseLevelViolations');
  assertEqual(result.caseLevelViolations[0].ruleType, 'mandatory', 'First callout is mandatory missing');
  assertEqual(result.caseLevelViolations[1].ruleType, 'sla_max_duration', 'Second callout is SLA breach');
  assertEqual(result.caseLevelViolations[2].ruleType, 'directly_follows', 'Third callout is out-of-bounds step');

  // Both steps in timeline remain without step-level violation tags
  assertEqual(result.stepViolationsMap.size, 0, 'No step in timeline is tagged as step violation');
  assert(!result.displayedSteps[0].hasViolation, 'Step 1 conforms to step-level checks');
  assert(!result.displayedSteps[1].hasViolation, 'Step 2 conforms to step-level checks');
});

runTest('B1.4 - Timeline filterMode toggle correctly filters "violations_only" vs "all"', () => {
  const events: EventRecord[] = [
    { case_id: 'C300', activity: 'A', timestamp: '2026-10-01T10:00:00Z' },
    { case_id: 'C300', activity: 'Forbidden_1', timestamp: '2026-10-01T10:10:00Z' },
    { case_id: 'C300', activity: 'B', timestamp: '2026-10-01T10:20:00Z' },
    { case_id: 'C300', activity: 'Forbidden_2', timestamp: '2026-10-01T10:30:00Z' },
    { case_id: 'C300', activity: 'C', timestamp: '2026-10-01T10:40:00Z' },
  ];

  const violations: RuleViolation[] = [
    {
      ruleId: 'r1',
      ruleName: 'No Forbidden_1',
      ruleType: 'forbidden',
      caseId: 'C300',
      description: 'Forbidden_1 at step 2',
      activityIndex: 1,
      severity: 'critical',
    },
    {
      ruleId: 'r2',
      ruleName: 'No Forbidden_2',
      ruleType: 'forbidden',
      caseId: 'C300',
      description: 'Forbidden_2 at step 4',
      activityIndex: 3,
      severity: 'critical',
    },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'C300',
    isCompliant: false,
    fitness: 0.6,
    violations,
    totalViolations: 2,
    traceLength: 5,
  };

  // 1. 'all' filter mode
  const allRes = computeInspectorLogic('C300', events, undefined, caseRecord, [], 'all');
  assertEqual(allRes.displayedSteps.length, 5, 'All mode shows 5 steps');

  // 2. 'violations_only' filter mode
  const violOnlyRes = computeInspectorLogic('C300', events, undefined, caseRecord, [], 'violations_only');
  assertEqual(violOnlyRes.displayedSteps.length, 2, 'Violations only mode shows exactly 2 steps');
  assertEqual(violOnlyRes.displayedSteps[0].event.activity, 'Forbidden_1', 'First shown is Forbidden_1');
  assertEqual(violOnlyRes.displayedSteps[0].index, 1, 'Index is 1 (Step 2)');
  assertEqual(violOnlyRes.displayedSteps[1].event.activity, 'Forbidden_2', 'Second shown is Forbidden_2');
  assertEqual(violOnlyRes.displayedSteps[1].index, 3, 'Index is 3 (Step 4)');

  // 3. Fully compliant trace with violations_only returns 0 steps
  const compliantRecord: CaseAuditRecord = {
    caseId: 'C300',
    isCompliant: true,
    fitness: 1.0,
    violations: [],
    totalViolations: 0,
    traceLength: 5,
  };
  const zeroViolRes = computeInspectorLogic('C300', events, undefined, compliantRecord, [], 'violations_only');
  assertEqual(zeroViolRes.displayedSteps.length, 0, 'Compliant trace in violations_only yields 0 displayed steps');
});

runTest('B1.5 - Passed vs Failed active rules summary correctly distinguishes compliant and non-compliant rules', () => {
  const rules: ConformanceRule[] = [
    { id: 'r1', name: 'Mandatory A', ruleType: 'mandatory', isEnabled: true, createdAt: 1 },
    { id: 'r2', name: 'Forbidden X', ruleType: 'forbidden', isEnabled: true, createdAt: 2 },
    { id: 'r3', name: 'A -> B', ruleType: 'directly_follows', isEnabled: true, createdAt: 3 },
    { id: 'r4', name: 'Disabled Rule', ruleType: 'forbidden', isEnabled: false, createdAt: 4 },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'C400',
    isCompliant: false,
    fitness: 0.66,
    violations: [
      {
        ruleId: 'r2',
        ruleName: 'Forbidden X',
        ruleType: 'forbidden',
        caseId: 'C400',
        description: 'Forbidden X occurred',
        activityIndex: 1,
        severity: 'critical',
      },
    ],
    violatedRuleIds: ['r2'],
    totalViolations: 1,
    traceLength: 2,
  };

  const result = computeInspectorLogic('C400', [], undefined, caseRecord, rules);

  assertEqual(result.failedRules.length, 1, 'Exactly 1 failed rule');
  assertEqual(result.failedRules[0].rule.id, 'r2', 'Failed rule is r2');
  assertEqual(result.failedRules[0].violations.length, 1, 'Failed rule has 1 violation attached');

  assertEqual(result.passedRules.length, 2, 'Exactly 2 passed rules (r1 and r3)');
  assert(result.passedRules.some((r) => r.id === 'r1'), 'r1 is passed');
  assert(result.passedRules.some((r) => r.id === 'r3'), 'r3 is passed');
  assert(!result.passedRules.some((r) => r.id === 'r4'), 'Disabled rule r4 is omitted completely');
});

runTest('B1.6 - Simultaneous events with identical timestamps maintain 0s step delta and stable order', () => {
  const events: EventRecord[] = [
    { case_id: 'C_SIM', activity: 'Step A', timestamp: '2026-10-01T10:00:00.000Z' },
    { case_id: 'C_SIM', activity: 'Step B', timestamp: '2026-10-01T10:00:00.000Z' },
    { case_id: 'C_SIM', activity: 'Step C', timestamp: '2026-10-01T10:00:00.000Z' },
  ];

  const result = computeInspectorLogic('C_SIM', events, undefined, null);
  assertEqual(result.traceEvents.length, 3, 'All 3 events present');
  assertEqual(result.totalDurationSeconds, 0, 'Total duration is exactly 0s');
  assertEqual(result.displayedSteps[0].stepDeltaSeconds, 0, 'Step 1 delta 0s');
  assertEqual(result.displayedSteps[1].stepDeltaSeconds, 0, 'Step 2 delta 0s');
  assertEqual(result.displayedSteps[2].stepDeltaSeconds, 0, 'Step 3 delta 0s');
});

runTest('B1.7 - Single event trace (N = 1) calculates 0s duration and renders conforming step marker', () => {
  const events: EventRecord[] = [
    { case_id: 'C_SINGLE', activity: 'Single Activity', timestamp: '2026-10-01T12:00:00Z' },
  ];

  const result = computeInspectorLogic('C_SINGLE', events, undefined, null);
  assertEqual(result.traceEvents.length, 1, '1 event present');
  assertEqual(result.totalDurationSeconds, 0, 'Total duration is 0s');
  assertEqual(result.displayedSteps.length, 1, '1 step rendered');
  assertEqual(result.displayedSteps[0].stepDeltaSeconds, 0, 'Step delta is 0s');
  assert(!result.displayedSteps[0].hasViolation, 'Step has no violation');
});

runTest('B1.8 - Overlapping multiple violations on the same step index are aggregated without loss', () => {
  const events: EventRecord[] = [
    { case_id: 'C_MULTI', activity: 'Start', timestamp: '2026-10-01T10:00:00Z' },
    { case_id: 'C_MULTI', activity: 'Critical Deviation', timestamp: '2026-10-01T10:30:00Z' },
  ];

  const violations: RuleViolation[] = [
    {
      ruleId: 'r_df',
      ruleName: 'Expected Review',
      ruleType: 'directly_follows',
      caseId: 'C_MULTI',
      description: 'Start followed by Critical Deviation, expected Review',
      activityIndex: 0,
      severity: 'critical',
    },
    {
      ruleId: 'r_sla',
      ruleName: 'Start to Next Step SLA Max 5m',
      ruleType: 'sla_max_duration',
      caseId: 'C_MULTI',
      description: 'SLA exceeded: 30m > 5m limit',
      activityIndex: 1,
      actualDurationSeconds: 1800,
      maxDurationSeconds: 300,
      severity: 'warning',
    },
    {
      ruleId: 'r_forb',
      ruleName: 'No Critical Deviation',
      ruleType: 'forbidden',
      caseId: 'C_MULTI',
      description: 'Forbidden activity Critical Deviation occurred at step 2',
      activityIndex: 1,
      severity: 'critical',
    },
  ];

  const caseRecord: CaseAuditRecord = {
    caseId: 'C_MULTI',
    isCompliant: false,
    fitness: 0.0,
    violations,
    totalViolations: 3,
    traceLength: 2,
  };

  const result = computeInspectorLogic('C_MULTI', events, undefined, caseRecord);

  // Step 0 (Start): has 1 violation (r_df)
  assertEqual(result.displayedSteps[0].violations.length, 1, 'Step 1 has 1 violation');
  assertEqual(result.displayedSteps[0].violations[0].ruleId, 'r_df', 'Step 1 violation is r_df');

  // Step 1 (Critical Deviation): has 2 violations (r_sla and r_forb)
  assertEqual(result.displayedSteps[1].violations.length, 2, 'Step 2 has 2 violations aggregated');
  assert(result.displayedSteps[1].violations.some((v) => v.ruleId === 'r_sla'), 'Has r_sla');
  assert(result.displayedSteps[1].violations.some((v) => v.ruleId === 'r_forb'), 'Has r_forb');
});

runTest('B1.9 - Empty caseId or null caseRecord handled safely without crashing', () => {
  // 1. null caseId
  const nullCase = computeInspectorLogic(null, [], undefined, null);
  assertEqual(nullCase.traceEvents.length, 0, 'No events for null case');
  assertEqual(nullCase.displayedSteps.length, 0, 'No steps for null case');

  // 2. valid caseId but null caseRecord
  const events: EventRecord[] = [
    { case_id: 'C_NULL', activity: 'A', timestamp: '2026-10-01T10:00:00Z' },
  ];
  const nullRecord = computeInspectorLogic('C_NULL', events, undefined, null);
  assertEqual(nullRecord.traceEvents.length, 1, '1 event present');
  assertEqual(nullRecord.caseLevelViolations.length, 0, 'No case violations');
  assertEqual(nullRecord.stepViolationsMap.size, 0, 'No step violations');
  assert(!nullRecord.displayedSteps[0].hasViolation, 'Step marked conforming');
});

// ============================================================================
  // PART C: END-TO-END CONFORMANCE + PMS PERSISTENCE + INSPECTION ROUNDTRIP
  // ============================================================================
  console.log(`\n${BOLD}--- Part C: End-to-End Conformance Audit & Forensic Inspection ---${RESET}`);

  await runAsyncTest('C1.1 - End-to-end Banking SOP evaluation, PMS persistence, and CaseTraceInspector verification', async () => {
    // 1. Setup multi-case banking event log
    const bankingEvents: EventRecord[] = [
      // Case 1: Golden Path (Compliant)
      { case_id: 'LOAN-001', activity: 'Submit Application', timestamp: '2026-10-01T08:00:00Z', resource: 'Portal' },
      { case_id: 'LOAN-001', activity: 'Verify KYC', timestamp: '2026-10-01T09:00:00Z', resource: 'Officer A' },
      { case_id: 'LOAN-001', activity: 'Credit Assessment', timestamp: '2026-10-01T11:00:00Z', resource: 'Analyst B' },
      { case_id: 'LOAN-001', activity: 'Disbursement', timestamp: '2026-10-01T15:00:00Z', resource: 'Treasury' },

      // Case 2: Regulatory defect: Skipped KYC and SLA breached
      { case_id: 'LOAN-002', activity: 'Submit Application', timestamp: '2026-10-01T08:00:00Z', resource: 'Portal' },
      { case_id: 'LOAN-002', activity: 'Credit Assessment', timestamp: '2026-10-01T09:00:00Z', resource: 'Analyst B' },
      { case_id: 'LOAN-002', activity: 'Disbursement', timestamp: '2026-10-05T08:00:00Z', resource: 'Treasury' }, // 96h lead time!

      // Case 3: Fraud defect: Executed Forbidden Activity 'Bypass KYC'
      { case_id: 'LOAN-003', activity: 'Submit Application', timestamp: '2026-10-01T08:00:00Z', resource: 'Portal' },
      { case_id: 'LOAN-003', activity: 'Bypass KYC', timestamp: '2026-10-01T08:15:00Z', resource: 'Rogue Officer' },
      { case_id: 'LOAN-003', activity: 'Disbursement', timestamp: '2026-10-01T08:30:00Z', resource: 'Treasury' },
    ];

    // 2. Define Banking SOP rules
    const rules: ConformanceRule[] = [
      {
        id: 'rule_kyc',
        name: 'Mandatory KYC Verification',
        ruleType: 'mandatory',
        sourceActivity: 'Verify KYC',
        isEnabled: true,
        createdAt: Date.now(),
      },
      {
        id: 'rule_no_bypass',
        name: 'Forbidden KYC Bypass',
        ruleType: 'forbidden',
        sourceActivity: 'Bypass KYC',
        isEnabled: true,
        createdAt: Date.now(),
      },
      {
        id: 'rule_loan_sla',
        name: 'Max Loan Turnaround 48h',
        ruleType: 'sla_max_duration',
        maxDurationSeconds: 172800, // 48h
        isEnabled: true,
        createdAt: Date.now(),
      },
    ];

    // 3. Evaluate conformance
    const auditResult = await evaluateConformance(bankingEvents, rules);

    assertEqual(auditResult.totalCases, 3, 'Audit evaluated 3 cases');
    assertEqual(auditResult.compliantCases, 1, 'Exactly 1 compliant case (LOAN-001)');
    assertEqual(auditResult.nonCompliantCases, 2, '2 non-compliant cases');

    // 4. Save to .pms format and reload
    const pmsJson = serializeProject({
      name: 'Banking SOP Conformance Project',
      filename: 'banking_events.csv',
      rawCsv: DEFAULT_SAMPLE_CSV,
      columnMapping: { caseId: 'case_id', activity: 'activity', timestamp: 'timestamp' },
      uiState: { activityPct: 1.0, pathPct: 1.0 },
      conformanceRules: rules,
    });

    const loadedProject = deserializeProject(pmsJson);
    assertEqual(loadedProject.conformanceRules?.length, 3, '3 rules preserved across .pms persistence');

    // 5. Inspect LOAN-002: Missing KYC (trace-level) + SLA breach (trace-level)
    const loan2Record = auditResult.caseAuditRecords.find((c) => c.caseId === 'LOAN-002')!;
    const loan2Events = bankingEvents.filter((e) => e.case_id === 'LOAN-002');
    const loan2Inspection = computeInspectorLogic('LOAN-002', loan2Events, undefined, loan2Record, rules);

    assertEqual(loan2Inspection.caseLevelViolations.length, 2, 'LOAN-002 has 2 trace-level violations');
    assert(
      loan2Inspection.caseLevelViolations.some((v) => v.ruleType === 'mandatory'),
      'LOAN-002 has missing mandatory KYC callout'
    );
    assert(
      loan2Inspection.caseLevelViolations.some((v) => v.ruleType === 'sla_max_duration'),
      'LOAN-002 has SLA turnaround breach callout'
    );
    assertEqual(loan2Inspection.stepViolationsMap.size, 0, 'No step-level violations for LOAN-002');

    // 6. Inspect LOAN-003: Step-level forbidden activity at step 2 (index 1) + Missing KYC
    const loan3Record = auditResult.caseAuditRecords.find((c) => c.caseId === 'LOAN-003')!;
    const loan3Events = bankingEvents.filter((e) => e.case_id === 'LOAN-003');
    const loan3Inspection = computeInspectorLogic('LOAN-003', loan3Events, undefined, loan3Record, rules);

    // Step 2 is 'Bypass KYC' which is forbidden -> step violation!
    assert(loan3Inspection.stepViolationsMap.has(1), 'Step index 1 (Bypass KYC) is tagged with violation');
    assertEqual(loan3Inspection.displayedSteps[1].event.activity, 'Bypass KYC', 'Violating step is Bypass KYC');
    assert(loan3Inspection.displayedSteps[1].hasViolation, 'Displayed step 2 marked hasViolation: true');
    // Missing KYC is trace-level
    assertEqual(loan3Inspection.caseLevelViolations.length, 1, 'LOAN-003 has 1 trace-level violation for missing KYC');
  });

  // ============================================================================
  // FINAL SUMMARY
  // ============================================================================
  console.log(`\n${BOLD}${CYAN}======================================================${RESET}`);
  console.log(`${BOLD}${CYAN}   CHALLENGER 2 EXECUTION SUMMARY                    ${RESET}`);
  console.log(`${BOLD}${CYAN}======================================================${RESET}`);
  console.log(`Total Empirical Checks: ${totalTests}`);
  console.log(`Passed:                 ${GREEN}${passedTests}${RESET}`);
  console.log(`Failed:                 ${failedTests > 0 ? RED : GREEN}${failedTests}${RESET}`);

  if (failedTests > 0) {
    console.log(`\n${RED}FAILURES DETECTED:${RESET}`);
    failureDetails.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  } else {
    console.log(`\n${GREEN}${BOLD}ALL CHALLENGER 2 EMPIRICAL TESTS PASSED CLEANLY!${RESET}\n`);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal unhandled error running Challenger 2 tests:', err);
  process.exit(1);
});
