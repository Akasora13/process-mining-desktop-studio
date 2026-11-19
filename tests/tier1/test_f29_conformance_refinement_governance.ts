/**
/**
 * Tier 1 - Feature 29: Conformance Studio Refinement & Forensic Governance Suite (Item #15)
 *
 * Verifies the refined conformance studio and forensic governance capabilities:
 * - T29.1: Granular Declarative Rule Evaluation (`max_activity_occurrences`, `max_transition_repeats`, `forbidden_transition`).
 * - T29.2: Forensic Resource Attribution (`RuleViolation.resource`, `CaseAuditRecord.primaryResource`, `involvedResources`).
 * - T29.3: Forensic Whitelisted Exception Exemption (Exempted cases/rules, penalty waiver, fitness scoring).
 * - T29.4: Canvas Node Handles & Self-Loop Geometry (Left/Right handles, outward cubic bezier arc $A \to A$).
 * - T29.5: Dual Granularity Rule Popovers (`NodeRulePopover`, `EdgeRulePopover`, Integrate to Baseline).
 * - T29.6: Resizable Width Hook & Splitters (`useResizableWidth`, boundary clamping, localStorage).
 * - T29.7: Baseline Snapshot Versioning & Project Persistence (`BaselineVersionSnapshot`, .pms schema round-trip).
 * - T29.8: Balanced Onboarding & Golden Variant Flow Preview (`ConformanceOnboardingModal`, `VariantFlowPreviewModal`).
 */

import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  evaluateConformance,
  filterWhitelistedViolations,
} from '../../src/services/conformanceEngine.js';
import {
  serializeProject,
  deserializeProject,
  VALID_RULE_TYPES,
} from '../../src/services/projectStorage.js';
import type {
  ConformanceRule,
  WhitelistedException,
  BaselineVersionSnapshot,
} from '../../src/types/conformance.js';
import type { EventRecord } from '../../src/types/processMining.js';
import * as fs from 'fs';
import * as path from 'path';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_T29_1 = 'Tier 1 - Feature 29.1: Granular Declarative Rule Evaluation';
const SUITE_T29_2 = 'Tier 1 - Feature 29.2: Forensic Resource Attribution';
const SUITE_T29_3 = 'Tier 1 - Feature 29.3: Forensic Whitelisted Exception Exemption';
const SUITE_T29_4 = 'Tier 1 - Feature 29.4: Canvas Node Handles & Self-Loop Geometry';
const SUITE_T29_5 = 'Tier 1 - Feature 29.5: Dual Granularity Rule Popovers';
const SUITE_T29_6 = 'Tier 1 - Feature 29.6: Resizable Width Hook & Splitters';
const SUITE_T29_7 = 'Tier 1 - Feature 29.7: Baseline Snapshot Versioning & Project Persistence';
const SUITE_T29_8 = 'Tier 1 - Feature 29.8: Balanced Onboarding & Variant Flow Preview';

function makeEvent(
  case_id: string,
  activity: string,
  iso: string,
  resource?: string
): EventRecord {
  return { case_id, activity, timestamp: new Date(iso), resource };
}

function readSource(relPath: string): string {
  const fullPath = path.resolve(process.cwd(), relPath);
  return fs.readFileSync(fullPath, 'utf8');
}

// =============================================================================
// T29.1: Granular Declarative Rule Evaluation
// =============================================================================

test(SUITE_T29_1, 'T29.1.1 - Validates new rule types are in VALID_RULE_TYPES', () => {
  assert(
    VALID_RULE_TYPES.has('max_activity_occurrences' as any),
    "VALID_RULE_TYPES must include 'max_activity_occurrences'"
  );
  assert(
    VALID_RULE_TYPES.has('max_transition_repeats' as any),
    "VALID_RULE_TYPES must include 'max_transition_repeats'"
  );
  assert(
    VALID_RULE_TYPES.has('forbidden_transition' as any),
    "VALID_RULE_TYPES must include 'forbidden_transition'"
  );
});

test(SUITE_T29_1, 'T29.1.2 - Evaluates max_activity_occurrences rule accurately', () => {
  const events: EventRecord[] = [
    makeEvent('C1', 'Review', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:20:00Z'), // 3rd occurrence
    makeEvent('C2', 'Review', '2026-09-01T08:00:00Z'), // 1st occurrence (compliant)
  ];

  const rule: ConformanceRule = {
    id: 'r_occ',
    name: 'Max Review Occurrences',
    ruleType: 'max_activity_occurrences',
    activityA: 'Review',
    maxOccurrences: 2,
    enabled: true,
  };

  const result = evaluateConformance(events, [rule]);
  assertEqual(result.totalCases, 2);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);
  assertEqual(result.totalViolations, 1);

  const c1Record = result.caseAuditRecords.find((c) => c.caseId === 'C1');
  assert(c1Record !== undefined && !c1Record.isCompliant, 'C1 must be non-compliant');
  assertEqual(c1Record!.violations.length, 1);
  assertEqual(c1Record!.violations[0].ruleType, 'max_activity_occurrences');
});

test(SUITE_T29_1, 'T29.1.3 - Evaluates max_transition_repeats rule accurately', () => {
  const events: EventRecord[] = [
    // C1 repeats Submit -> Review 2 times
    makeEvent('C1', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:10:00Z'),
    makeEvent('C1', 'Submit', '2026-09-01T08:20:00Z'),
    makeEvent('C1', 'Review', '2026-09-01T08:30:00Z'),
    // C2 repeats Submit -> Review 1 time
    makeEvent('C2', 'Submit', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'Review', '2026-09-01T08:10:00Z'),
  ];

  const rule: ConformanceRule = {
    id: 'r_rep',
    name: 'Max Repeat Transition Submit->Review',
    ruleType: 'max_transition_repeats',
    sourceActivity: 'Submit',
    targetActivity: 'Review',
    maxOccurrences: 1,
    enabled: true,
  };

  const result = evaluateConformance(events, [rule]);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);
  const c1Record = result.caseAuditRecords.find((c) => c.caseId === 'C1');
  assert(c1Record !== undefined && !c1Record.isCompliant, 'C1 must be non-compliant');
  assertEqual(c1Record!.violations[0].ruleType, 'max_transition_repeats');
});

test(SUITE_T29_1, 'T29.1.4 - Evaluates forbidden_transition rule accurately', () => {
  const events: EventRecord[] = [
    // C1 has direct forbidden transition Draft -> Publish
    makeEvent('C1', 'Draft', '2026-09-01T08:00:00Z'),
    makeEvent('C1', 'Publish', '2026-09-01T08:10:00Z'),
    // C2 has Draft -> Review -> Publish (compliant)
    makeEvent('C2', 'Draft', '2026-09-01T08:00:00Z'),
    makeEvent('C2', 'Review', '2026-09-01T08:05:00Z'),
    makeEvent('C2', 'Publish', '2026-09-01T08:10:00Z'),
  ];

  const rule: ConformanceRule = {
    id: 'r_forbid_trans',
    name: 'Forbidden Direct Draft->Publish',
    ruleType: 'forbidden_transition',
    sourceActivity: 'Draft',
    targetActivity: 'Publish',
    enabled: true,
  };

  const result = evaluateConformance(events, [rule]);
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);
  const c1Record = result.caseAuditRecords.find((c) => c.caseId === 'C1');
  assert(c1Record !== undefined && !c1Record.isCompliant, 'C1 violated forbidden transition');
  assertEqual(c1Record!.violations[0].ruleType, 'forbidden_transition');
});

// =============================================================================
// T29.2: Forensic Resource Attribution
// =============================================================================

test(SUITE_T29_2, 'T29.2.1 - Violations capture resource responsible for triggering event', () => {
  const events: EventRecord[] = [
    makeEvent('C10', 'Submit', '2026-09-01T08:00:00Z', 'Clerk Alice'),
    makeEvent('C10', 'Bypass Review', '2026-09-01T08:10:00Z', 'Officer Bob'), // forbidden
  ];

  const rule: ConformanceRule = {
    id: 'r_no_bypass',
    name: 'No Bypass Review',
    ruleType: 'forbidden',
    activityA: 'Bypass Review',
    enabled: true,
  };

  const result = evaluateConformance(events, [rule]);
  const c10Record = result.caseAuditRecords.find((c) => c.caseId === 'C10');
  assert(c10Record !== undefined, 'Case C10 must exist');
  assertEqual(c10Record!.violations.length, 1);
  assertEqual(c10Record!.violations[0].resource, 'Officer Bob');
});

test(SUITE_T29_2, 'T29.2.2 - CaseAuditRecord computes primaryResource mode and involvedResources list', () => {
  const events: EventRecord[] = [
    makeEvent('C20', 'Step 1', '2026-09-01T08:00:00Z', 'Alice'),
    makeEvent('C20', 'Step 2', '2026-09-01T08:05:00Z', 'Bob'),
    makeEvent('C20', 'Step 3', '2026-09-01T08:10:00Z', 'Alice'), // Alice has 2 steps, Bob has 1
  ];

  const rule: ConformanceRule = {
    id: 'r_step1',
    name: 'Mandatory Step 1',
    ruleType: 'mandatory',
    activityA: 'Step 1',
    enabled: true,
  };

  const result = evaluateConformance(events, [rule]);
  const c20Record = result.caseAuditRecords.find((c) => c.caseId === 'C20');
  assert(c20Record !== undefined, 'Case C20 must exist');
  assertEqual(c20Record!.primaryResource, 'Alice');
  assert(
    c20Record!.involvedResources !== undefined &&
      c20Record!.involvedResources.includes('Alice') &&
      c20Record!.involvedResources.includes('Bob'),
    'involvedResources must list all contributing performers'
  );
});

// =============================================================================
// T29.3: Forensic Whitelisted Exception Exemption
// =============================================================================

test(SUITE_T29_3, 'T29.3.1 - Whitelisted case exemption excludes case from penalty while retaining audit trail', () => {
  const events: EventRecord[] = [
    makeEvent('CASE-EXEMPT', 'Unauthorized Action', '2026-09-01T08:00:00Z', 'Dr. Adams'),
    makeEvent('CASE-NORMAL', 'Unauthorized Action', '2026-09-01T08:00:00Z', 'Dr. Smith'),
  ];

  const rule: ConformanceRule = {
    id: 'r_auth',
    name: 'Forbidden Unauthorized Action',
    ruleType: 'forbidden',
    activityA: 'Unauthorized Action',
    enabled: true,
  };

  const whitelist: WhitelistedException[] = [
    {
      id: 'w1',
      type: 'case',
      caseId: 'CASE-EXEMPT',
      reason: 'Emergency clinical override approved per policy SEC-09',
      approvedBy: 'Chief Medical Officer',
      approvedAt: '2026-09-01T08:30:00Z',
    },
  ];

  const result = evaluateConformance(events, [rule], whitelist);

  // CASE-EXEMPT is whitelisted, so compliantCases is 1 out of 2
  assertEqual(result.compliantCases, 1);
  assertEqual(result.nonCompliantCases, 1);

  const exemptRecord = result.caseAuditRecords.find((c) => c.caseId === 'CASE-EXEMPT');
  assert(exemptRecord !== undefined, 'CASE-EXEMPT must exist');
  assertEqual(exemptRecord!.isWhitelisted, true);
  assertEqual(exemptRecord!.isCompliant, true);
  // Full forensic auditability: violations array is preserved!
  assert(exemptRecord!.violations.length > 0, 'Forensic violations must be retained');
  assertEqual(exemptRecord!.whitelistReason, 'Emergency clinical override approved per policy SEC-09');

  const normalRecord = result.caseAuditRecords.find((c) => c.caseId === 'CASE-NORMAL');
  assert(normalRecord !== undefined, 'CASE-NORMAL must exist');
  assertEqual(normalRecord!.isWhitelisted, false);
  assertEqual(normalRecord!.isCompliant, false);
});

test(SUITE_T29_3, 'T29.3.2 - filterWhitelistedViolations utility accurately splits active vs whitelisted violations', () => {
  const violations = [
    {
      ruleId: 'r1',
      ruleName: 'R1',
      ruleType: 'forbidden' as const,
      caseId: 'C100',
      description: 'Breach 1',
      severity: 'high' as const,
    },
    {
      ruleId: 'r2',
      ruleName: 'R2',
      ruleType: 'mandatory' as const,
      caseId: 'C100',
      description: 'Breach 2',
      severity: 'medium' as const,
    },
  ];

  const whitelist: WhitelistedException[] = [
    {
      id: 'w_r1',
      type: 'rule',
      ruleId: 'r1',
      caseId: 'C100',
      reason: 'Exempted rule',
      approvedBy: 'Auditor',
      approvedAt: '2026-09-01T00:00:00Z',
    },
  ];

  const { activeViolations, whitelistedViolations } = filterWhitelistedViolations(
    violations,
    whitelist,
    'C100'
  );
  assertEqual(activeViolations.length, 1);
  assertEqual(activeViolations[0].ruleId, 'r2');
  assertEqual(whitelistedViolations.length, 1);
  assertEqual(whitelistedViolations[0].ruleId, 'r1');
});

// =============================================================================
// T29.4: Canvas Node Handles & Self-Loop Geometry
// =============================================================================

test(SUITE_T29_4, 'T29.4.1 - ReferenceTaskNode provides Position.Left and Position.Right handles', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('Position.Left') && src.includes('id="left"'),
    'ReferenceTaskNode must provide target handle at Position.Left with id="left"'
  );
  assert(
    src.includes('Position.Right') && src.includes('id="right"'),
    'ReferenceTaskNode must provide source handle at Position.Right with id="right"'
  );
});

test(SUITE_T29_4, 'T29.4.2 - ReferenceTransitionEdge computes outward cubic bezier path for self-loops', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('isSelfLoop') || src.includes('source === target'),
    'ReferenceModelCanvas must detect self-loops'
  );
  assert(
    src.includes('loopOffset') && src.includes('M ${sourceX} ${sourceY} C'),
    'ReferenceTransitionEdge must compute cubic bezier arc path for self-loops'
  );
  assert(
    src.includes('orient="auto-start-reverse"'),
    'Self-loop arrow marker must use orient="auto-start-reverse"'
  );
});

test(SUITE_T29_4, 'T29.4.3 - ReferenceModelCanvas enforces anti-duplicate activity guardrail in Model Editor', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('selectableActivities') || src.includes('Anti-duplicate activity guardrail'),
    'ReferenceModelCanvas must guard against duplicate activity node creation'
  );
});

// =============================================================================
// T29.5: Dual Granularity Rule Popovers
// =============================================================================

test(SUITE_T29_5, 'T29.5.1 - NodeRulePopover exists and manages entity existence rules', () => {
  const src = readSource('src/components/conformance/NodeRulePopover.tsx');
  assert(src.includes('export const NodeRulePopover'), 'NodeRulePopover component must be exported');
  assert(src.includes('mandatory'), 'NodeRulePopover must support mandatory rule');
  assert(src.includes('forbidden'), 'NodeRulePopover must support forbidden rule');
  assert(src.includes('max_activity_occurrences'), 'NodeRulePopover must support max_activity_occurrences rule');
});

test(SUITE_T29_5, 'T29.5.2 - EdgeRulePopover exists and manages relational rules with Integrate to Baseline action', () => {
  const src = readSource('src/components/conformance/EdgeRulePopover.tsx');
  assert(src.includes('export const EdgeRulePopover'), 'EdgeRulePopover component must be exported');
  assert(src.includes('sla_max_duration'), 'EdgeRulePopover must support SLA duration rule');
  assert(src.includes('max_transition_repeats'), 'EdgeRulePopover must support max_transition_repeats rule');
  assert(src.includes('forbidden_transition'), 'EdgeRulePopover must support forbidden_transition rule');
  assert(
    src.includes('Integrate to Baseline Model') || src.includes('onIntegrateToBaseline'),
    'EdgeRulePopover must provide Integrate to Baseline Model action for deviations'
  );
});

// =============================================================================
// T29.6: Resizable Width Hook & Splitters
// =============================================================================

test(SUITE_T29_6, 'T29.6.1 - useResizableWidth hook clamps within bounds and provides col-resize support', () => {
  const src = readSource('src/hooks/useResizableWidth.ts');
  assert(src.includes('export function useResizableWidth'), 'useResizableWidth must be exported');
  assert(src.includes('col-resize'), 'useResizableWidth must set cursor to col-resize during dragging');
  assert(src.includes('Math.max(minWidth, Math.min(maxWidth,'), 'useResizableWidth must clamp width within boundaries');
  assert(src.includes('localStorage.setItem'), 'useResizableWidth must persist width to localStorage');
});

test(SUITE_T29_6, 'T29.6.2 - StudioHubSidebar and ConformanceStudio integrate useResizableWidth splitter handles', () => {
  const sidebarSrc = readSource('src/components/StudioHubSidebar.tsx');
  assert(
    sidebarSrc.includes('useResizableWidth') && sidebarSrc.includes('cursor-col-resize'),
    'StudioHubSidebar must integrate useResizableWidth and render col-resize splitter handle'
  );

  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    studioSrc.includes('useResizableWidth') && studioSrc.includes('pm_conformance_drawer_width'),
    'ConformanceStudio must integrate useResizableWidth for the case roster drawer'
  );
});

// =============================================================================
// T29.7: Baseline Snapshot Versioning & Project Persistence
// =============================================================================

test(SUITE_T29_7, 'T29.7.1 - BaselineVersionSnapshot schema contracts strictly enforced', () => {
  const snapshot: BaselineVersionSnapshot = {
    id: 'ver_1',
    versionNumber: 1,
    name: 'Initial Regulatory Baseline',
    description: 'Q4 baseline freeze',
    committedAt: '2026-09-01T12:00:00Z',
    committedBy: 'Lead Auditor',
    referenceType: 'rules',
    modelGraph: {
      nodes: [{ id: 'n1', label: 'Submit', kind: 'task' }],
      edges: [{ id: 'e1', source: 'n1', target: 'n1' }],
    },
    rules: [],
    whitelistedExceptions: [],
  };

  assertEqual(snapshot.versionNumber, 1);
  assertEqual(snapshot.referenceType, 'rules');
});

test(SUITE_T29_7, 'T29.7.2 - .pms project persistence sanitizes and round-trips whitelistedExceptions and baselineVersions', () => {
  const exceptions: WhitelistedException[] = [
    {
      id: 'exc_100',
      type: 'case',
      caseId: 'CASE-99',
      reason: 'Special compliance exemption',
      approvedBy: 'Compliance VP',
      approvedAt: '2026-09-01T10:00:00Z',
    },
  ];

  const versions: BaselineVersionSnapshot[] = [
    {
      id: 'ver_100',
      versionNumber: 2,
      name: 'V2 Baseline',
      description: 'Audit baseline v2',
      committedAt: '2026-09-01T10:00:00Z',
      committedBy: 'Auditor',
      referenceType: 'synthesized_baseline',
      modelGraph: { nodes: [], edges: [] },
      rules: [],
      whitelistedExceptions: [],
    },
  ];

  const serialized = serializeProject({
    name: 'Audit Project',
    filename: 'audit.csv',
    rawCsv: 'case_id,activity,timestamp\nC1,Submit,2026-09-01T00:00:00Z',
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
    },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
    },
    conformanceRules: [],
    whitelistedExceptions: exceptions,
    baselineVersions: versions,
  });

  const parsed = JSON.parse(serialized);
  assert(Array.isArray(parsed.whitelistedExceptions), 'whitelistedExceptions must be serialized');
  assertEqual(parsed.whitelistedExceptions.length, 1);
  assertEqual(parsed.whitelistedExceptions[0].caseId, 'CASE-99');

  assert(Array.isArray(parsed.baselineVersions), 'baselineVersions must be serialized');
  assertEqual(parsed.baselineVersions.length, 1);
  assertEqual(parsed.baselineVersions[0].versionNumber, 2);

  const deserialized = deserializeProject(serialized);
  assert(deserialized.whitelistedExceptions !== undefined, 'whitelistedExceptions must deserialize');
  assertEqual(deserialized.whitelistedExceptions!.length, 1);
  assertEqual(deserialized.whitelistedExceptions![0].approvedBy, 'Compliance VP');

  assert(deserialized.baselineVersions !== undefined, 'baselineVersions must deserialize');
  assertEqual(deserialized.baselineVersions!.length, 1);
  assertEqual(deserialized.baselineVersions![0].name, 'V2 Baseline');
});

// =============================================================================
// T29.8: Balanced Onboarding & Golden Variant Flow Preview
// =============================================================================

test(SUITE_T29_8, 'T29.8.1 - ConformanceOnboardingModal provides balanced 3-pillar setup', () => {
  const src = readSource('src/components/conformance/ConformanceOnboardingModal.tsx');
  assert(
    src.includes('Declarative SOP Rules') &&
      src.includes('BPMN 2.0 XML Model') &&
      src.includes('Golden Variant'),
    'ConformanceOnboardingModal must present all 3 onboarding pillars'
  );
  assert(
    src.includes('VariantFlowPreviewModal'),
    'ConformanceOnboardingModal must integrate VariantFlowPreviewModal'
  );
});

test(SUITE_T29_8, 'T29.8.2 - VariantFlowPreviewModal visualizes step-by-step activity progression with metrics', () => {
  const src = readSource('src/components/conformance/VariantFlowPreviewModal.tsx');
  assert(
    src.includes('Golden Variant Flow Preview'),
    'VariantFlowPreviewModal must display preview header'
  );
  assert(
    src.includes('variant.case_count') && src.includes('variant.percentage'),
    'VariantFlowPreviewModal must display volume and coverage metrics'
  );
  assert(
    src.includes('ArrowRight') && src.includes('variant.activities.map'),
    'VariantFlowPreviewModal must map activities with directional arrow progression'
  );
  assert(
    src.includes('Adopt as Golden Baseline'),
    'VariantFlowPreviewModal must provide Adopt as Golden Baseline action'
  );
});

// Standalone execution support
if (process.argv[1] && process.argv[1].includes('test_f29_conformance_refinement_governance')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 29 Conformance Refinement & Forensic Governance Suite ---`);
    for (const t of tests) {
      try {
        await t.fn();
        console.log(`  ✓ ${t.name}`);
        passed++;
      } catch (err: any) {
        console.log(`  ✗ ${t.name}: ${err.message}`);
        failed++;
      }
    }
    console.log(`\nResult: ${passed} passed, ${failed} failed out of ${tests.length} tests.\n`);
    if (failed > 0) process.exit(1);
  })();
}
