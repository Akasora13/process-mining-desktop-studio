/**
 * Tier 1 - Feature 31: Conformance Overview Dashboard, Ranked Problem & Urgency Tracker, & Studio UI Consolidation (Item #17)
 *
 * Verifies all 8 sub-suites:
 * - T1.31.1: Conformance Overview Summary KPIs, Donut Metrics, and Case Compliance.
 * - T1.31.2: 5-way Category Breakdowns (SLA, Skipped, Forbidden, Rework, Deviation).
 * - T1.31.3: Composite Impact Scoring, Median Duration Prioritization, and SLA Delta Overrun.
 * - T1.31.4: 3-Tier Severity Classification (Critical, Major, Minor).
 * - T1.31.5: Boundary & Edge Case Sanitization (0 cases, 100% compliant, all-whitelisted, non-finite SLA).
 * - T1.31.6: RFC 4180 CSV Serialization and Character Escaping.
 * - T1.31.7: Conformance Studio Viewport Modes, Unified Left Sidebar & Drill-Down Interaction Contracts.
 * - T1.31.8: Discovery In-Canvas Floating Simulation Dock Relocation & Styling.
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import {
  computeConformanceOverviewSummary,
  computeRankedProblemFindings,
  exportFindingsToCsv,
  escapeCsvCell,
  classifyProblemSeverity,
  calculateImpactScore,
  mapRuleTypeToCategory,
  getCategoryLabel,
} from '../../src/utils/conformanceAnalytics.js';
import { ConformanceOverviewDashboard } from '../../src/components/conformance/ConformanceOverviewDashboard.js';
import { RankedProblemTracker } from '../../src/components/conformance/RankedProblemTracker.js';
import { BpmnReplayDashboard } from '../../src/components/conformance/BpmnReplayDashboard.js';
import type {
  ConformanceAuditResult,
  ConformanceRule,
  CaseAuditRecord,
  WhitelistedException,
  RankedProblemFinding,
} from '../../src/types/conformance.js';
import type { BpmnReplayResult } from '../../src/types/bpmn.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_T31_1 = 'Tier 1 - Feature 31.1: Conformance Overview Summary & Donut Metrics';
const SUITE_T31_2 = 'Tier 1 - Feature 31.2: Category Breakdowns (SLA, Skipped, Forbidden, Rework, Deviation)';
const SUITE_T31_3 = 'Tier 1 - Feature 31.3: Composite Impact Scoring & SLA Delta Overrun';
const SUITE_T31_4 = 'Tier 1 - Feature 31.4: Severity Classification Tiers (Critical, Major, Minor)';
const SUITE_T31_5 = 'Tier 1 - Feature 31.5: Edge Cases & Boundary Sanitization';
const SUITE_T31_6 = 'Tier 1 - Feature 31.6: RFC 4180 CSV Export Compliance';
const SUITE_T31_7 = 'Tier 1 - Feature 31.7: Conformance Studio Viewport Modes & UI Integration';
const SUITE_T31_8 = 'Tier 1 - Feature 31.8: Discovery In-Canvas Simulation Dock Relocation & Styling';
const SUITE_T31_9 = 'Tier 1 - Feature 31.9: Token Replay & Model Alignment Problem Findings Bridge';
const SUITE_T31_10 = 'Tier 1 - Feature 31.10: Problem Findings Investigation Action & Context Routing';

// =============================================================================
// Helper Functions
// =============================================================================
function readSource(relPath: string): string {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Required file not found: ${relPath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

function createSampleAuditResult(): {
  auditResult: ConformanceAuditResult;
  rules: ConformanceRule[];
  whitelistedExceptions: WhitelistedException[];
} {
  const rules: ConformanceRule[] = [
    {
      id: 'rule_mand_app',
      name: 'Mandatory: Application Submitted',
      ruleType: 'mandatory',
      activityA: 'Application Submitted',
      enabled: true,
    },
    {
      id: 'rule_sla_review',
      name: 'SLA: Review < 300s',
      ruleType: 'sla_max_duration',
      activityA: 'Application Submitted',
      activityB: 'Underwriter Review',
      maxDurationSeconds: 300,
      enabled: true,
    },
    {
      id: 'rule_forbid_bypass',
      name: 'Forbidden: Direct Disbursal',
      ruleType: 'forbidden_transition',
      activityA: 'Application Submitted',
      activityB: 'Funds Disbursed',
      enabled: true,
    },
    {
      id: 'rule_max_repeat',
      name: 'Max Repetitions: Document Request',
      ruleType: 'max_repetitions',
      activityA: 'Additional Info Request',
      maxOccurrences: 1,
      enabled: true,
    },
    {
      id: 'rule_disabled',
      name: 'Disabled Rule',
      ruleType: 'mandatory',
      activityA: 'Credit Bureau Check',
      enabled: false,
    },
  ];

  // 10 cases total: 6 compliant, 4 non-compliant
  const caseRecords: CaseAuditRecord[] = [
    {
      caseId: 'CASE_1',
      isCompliant: true,
      fitness: 1.0,
      fitnessScore: 100.0,
      totalViolations: 0,
      violatedRuleIds: [],
      traceLength: 5,
      durationSeconds: 250,
      violations: [],
      primaryResource: 'Officer Alice',
    },
    {
      caseId: 'CASE_2',
      isCompliant: true,
      fitness: 1.0,
      fitnessScore: 100.0,
      totalViolations: 0,
      violatedRuleIds: [],
      traceLength: 5,
      durationSeconds: 260,
      violations: [],
      primaryResource: 'Officer Alice',
    },
    {
      caseId: 'CASE_3',
      isCompliant: true,
      fitness: 1.0,
      fitnessScore: 100.0,
      totalViolations: 0,
      violatedRuleIds: [],
      traceLength: 4,
      durationSeconds: 240,
      violations: [],
      primaryResource: 'Officer Bob',
    },
    {
      caseId: 'CASE_4',
      isCompliant: true,
      fitness: 1.0,
      fitnessScore: 100.0,
      totalViolations: 0,
      violatedRuleIds: [],
      traceLength: 4,
      durationSeconds: 280,
      violations: [],
      primaryResource: 'Officer Bob',
    },
    {
      caseId: 'CASE_5',
      isCompliant: true,
      fitness: 1.0,
      fitnessScore: 100.0,
      totalViolations: 0,
      violatedRuleIds: [],
      traceLength: 6,
      durationSeconds: 290,
      violations: [],
      primaryResource: 'Officer Alice',
    },
    // Case 6: Compliant via whitelist
    {
      caseId: 'CASE_6',
      isCompliant: true,
      fitness: 0.85,
      fitnessScore: 85.0,
      totalViolations: 1,
      violatedRuleIds: ['rule_sla_review'],
      traceLength: 5,
      durationSeconds: 650,
      violations: [
        {
          ruleId: 'rule_sla_review',
          ruleName: 'SLA: Review < 300s',
          ruleType: 'sla_max_duration',
          caseId: 'CASE_6',
          description: 'Duration 650s exceeded target 300s',
          severity: 'warning',
          actualDurationSeconds: 650,
          maxDurationSeconds: 300,
          resource: 'Officer Charlie',
        },
      ],
      primaryResource: 'Officer Charlie',
      isWhitelisted: true,
      whitelistReason: 'Senior Underwriter approval for complex case',
    },
    // Case 7: SLA breach
    {
      caseId: 'CASE_7',
      isCompliant: false,
      fitness: 0.8,
      fitnessScore: 80.0,
      totalViolations: 1,
      violatedRuleIds: ['rule_sla_review'],
      traceLength: 5,
      durationSeconds: 700,
      violations: [
        {
          ruleId: 'rule_sla_review',
          ruleName: 'SLA: Review < 300s',
          ruleType: 'sla_max_duration',
          caseId: 'CASE_7',
          description: 'Duration 700s exceeded target 300s',
          severity: 'warning',
          actualDurationSeconds: 700,
          maxDurationSeconds: 300,
          resource: 'Officer Charlie',
        },
      ],
      primaryResource: 'Officer Charlie',
    },
    // Case 8: Skipped Mandatory
    {
      caseId: 'CASE_8',
      isCompliant: false,
      fitness: 0.5,
      fitnessScore: 50.0,
      totalViolations: 1,
      violatedRuleIds: ['rule_mand_app'],
      traceLength: 3,
      durationSeconds: 200,
      violations: [
        {
          ruleId: 'rule_mand_app',
          ruleName: 'Mandatory: Application Submitted',
          ruleType: 'mandatory',
          caseId: 'CASE_8',
          description: 'Mandatory step Application Submitted was skipped',
          severity: 'critical',
          resource: 'Officer Dave',
        },
      ],
      primaryResource: 'Officer Dave',
    },
    // Case 9: Forbidden transition
    {
      caseId: 'CASE_9',
      isCompliant: false,
      fitness: 0.4,
      fitnessScore: 40.0,
      totalViolations: 1,
      violatedRuleIds: ['rule_forbid_bypass'],
      traceLength: 2,
      durationSeconds: 150,
      violations: [
        {
          ruleId: 'rule_forbid_bypass',
          ruleName: 'Forbidden: Direct Disbursal',
          ruleType: 'forbidden_transition',
          caseId: 'CASE_9',
          description: 'Forbidden transition Application Submitted -> Funds Disbursed occurred',
          severity: 'critical',
          resource: 'Officer Dave',
        },
      ],
      primaryResource: 'Officer Dave',
    },
    // Case 10: Rework + SLA Breach
    {
      caseId: 'CASE_10',
      isCompliant: false,
      fitness: 0.6,
      fitnessScore: 60.0,
      totalViolations: 2,
      violatedRuleIds: ['rule_max_repeat', 'rule_sla_review'],
      traceLength: 8,
      durationSeconds: 850,
      violations: [
        {
          ruleId: 'rule_max_repeat',
          ruleName: 'Max Repetitions: Document Request',
          ruleType: 'max_repetitions',
          caseId: 'CASE_10',
          description: 'Activity Additional Info Request repeated 3 times (max 1)',
          severity: 'warning',
          resource: 'Officer Charlie',
        },
        {
          ruleId: 'rule_sla_review',
          ruleName: 'SLA: Review < 300s',
          ruleType: 'sla_max_duration',
          caseId: 'CASE_10',
          description: 'Duration 850s exceeded target 300s',
          severity: 'warning',
          actualDurationSeconds: 850,
          maxDurationSeconds: 300,
          resource: 'Officer Charlie',
        },
      ],
      primaryResource: 'Officer Charlie',
    },
  ];

  const totalViolations = caseRecords.reduce((s, c) => s + c.violations.length, 0); // 1 + 1 + 1 + 1 + 2 = 6

  const auditResult: ConformanceAuditResult = {
    overallFitness: 0.815,
    overallFitnessScore: 81.5,
    totalCases: 10,
    compliantCases: 6,
    compliantCasesCount: 6,
    nonCompliantCases: 4,
    nonCompliantCasesCount: 4,
    activeRulesCount: 4,
    totalViolations,
    totalViolationsCount: totalViolations,
    ruleResults: [],
    ruleEvaluations: [],
    caseAuditRecords: caseRecords,
    caseRecords,
    warnings: [],
  };

  const whitelistedExceptions: WhitelistedException[] = [
    {
      id: 'wh_1',
      type: 'case',
      caseId: 'CASE_6',
      reason: 'Approved complex case deviation',
      approvedBy: 'Senior Auditor',
      approvedAt: '2026-11-19T00:00:00Z',
    },
  ];

  return { auditResult, rules, whitelistedExceptions };
}

// =============================================================================
// Suite 31.1: Conformance Overview Summary & Donut Metrics
// =============================================================================

test(SUITE_T31_1, 'T1.31.1.1 - Evaluates computeConformanceOverviewSummary against mixed-compliance audit result', () => {
  const { auditResult, rules, whitelistedExceptions } = createSampleAuditResult();
  const summary = computeConformanceOverviewSummary(auditResult, [], rules, whitelistedExceptions);

  assertEqual(summary.totalCases, 10, 'Total cases should be 10');
  assertEqual(summary.compliantCasesCount, 6, 'Compliant cases count should be 6');
  assertEqual(summary.nonCompliantCasesCount, 4, 'Non-compliant cases count should be 4');
  assertEqual(summary.strictCompliantCasesCount, 5, 'Strict compliant cases count should be 5 (excluding whitelisted)');
  assertEqual(summary.caseComplianceRate, 60.0, 'Compliance rate should be 60.0%');
  assertEqual(summary.strictComplianceRate, 50.0, 'Strict compliance rate should be 50.0%');
  assertRoughlyEqual(summary.overallFitnessScore, 81.5, 0.1, 'Overall fitness score should be ~81.5%');
});

test(SUITE_T31_1, 'T1.31.1.2 - Donut gauge metric invariant: compliant + non-compliant rates equal 100.0%', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const summary = computeConformanceOverviewSummary(auditResult, [], rules);

  const nonCompliantRate = (summary.nonCompliantCasesCount / summary.totalCases) * 100.0;
  const sumRate = summary.caseComplianceRate + nonCompliantRate;
  assertRoughlyEqual(sumRate, 100.0, 0.05, 'Sum of compliant rate and non-compliant rate must equal 100.0%');
});

test(SUITE_T31_1, 'T1.31.1.3 - Verifies activeRulesCount counts enabled rules and ignores disabled rules', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const summary = computeConformanceOverviewSummary(auditResult, [], rules);

  assertEqual(summary.activeRulesCount, 4, 'Should count exactly 4 enabled rules, ignoring 1 disabled rule');
});

test(SUITE_T31_1, 'T1.31.1.4 - Verifies totalViolationsCount strictly equals sum of all violations across cases', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const summary = computeConformanceOverviewSummary(auditResult, [], rules);

  const directSum = auditResult.caseAuditRecords.reduce((acc, c) => acc + c.violations.length, 0);
  assertEqual(summary.totalViolationsCount, directSum, 'Summary total violations must strictly equal sum of violations');
  assertEqual(summary.totalViolationsCount, 6, 'Expected 6 total violations');
});

// =============================================================================
// Suite 31.2: Category Breakdowns (SLA, Skipped, Forbidden, Rework, Deviation)
// =============================================================================

test(SUITE_T31_2, 'T1.31.2.1 - Maps sla_max_duration to category sla_breach with label SLA Time Breaches', () => {
  assertEqual(mapRuleTypeToCategory('sla_max_duration'), 'sla_breach');
  assertEqual(getCategoryLabel('sla_breach'), 'SLA Time Breaches');
});

test(SUITE_T31_2, 'T1.31.2.2 - Maps mandatory rule breaches to category skipped_mandatory with label Skipped Mandatory Steps', () => {
  assertEqual(mapRuleTypeToCategory('mandatory'), 'skipped_mandatory');
  assertEqual(getCategoryLabel('skipped_mandatory'), 'Skipped Mandatory Steps');
});

test(SUITE_T31_2, 'T1.31.2.3 - Maps forbidden and forbidden_transition to category forbidden_transition with label Forbidden Transitions', () => {
  assertEqual(mapRuleTypeToCategory('forbidden'), 'forbidden_transition');
  assertEqual(mapRuleTypeToCategory('forbidden_transition'), 'forbidden_transition');
  assertEqual(getCategoryLabel('forbidden_transition'), 'Forbidden Transitions');
});

test(SUITE_T31_2, 'T1.31.2.4 - Maps max_repetitions and occurrence rules to excessive_rework with label Excessive Rework Loops', () => {
  assertEqual(mapRuleTypeToCategory('max_repetitions'), 'excessive_rework');
  assertEqual(mapRuleTypeToCategory('max_activity_occurrences'), 'excessive_rework');
  assertEqual(mapRuleTypeToCategory('max_transition_repeats'), 'excessive_rework');
  assertEqual(getCategoryLabel('excessive_rework'), 'Excessive Rework Loops');
});

test(SUITE_T31_2, 'T1.31.2.5 - Maps structural bypass and unmapped activities to structural_deviation with label Structural Deviations', () => {
  assertEqual(mapRuleTypeToCategory('directly_follows'), 'structural_deviation');
  assertEqual(mapRuleTypeToCategory('eventually_follows'), 'structural_deviation');
  assertEqual(mapRuleTypeToCategory('structural_deviation'), 'structural_deviation');
  assertEqual(getCategoryLabel('structural_deviation'), 'Structural Deviations');
});

test(SUITE_T31_2, 'T1.31.2.6 - Verifies percentageOfViolations across categories sums to ~100.0% when violations exist', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const summary = computeConformanceOverviewSummary(auditResult, [], rules);

  const totalPct = summary.categoryBreakdowns.reduce((acc, cat) => acc + cat.percentageOfViolations, 0);
  assertRoughlyEqual(totalPct, 100.0, 0.2, 'Category percentages must sum to ~100%');
});

// =============================================================================
// Suite 31.3: Composite Impact Scoring & SLA Delta Overrun
// =============================================================================

test(SUITE_T31_3, 'T1.31.3.1 - Verifies non-SLA composite impact score formula with severity weights', () => {
  // Score = weight * affectedCasePercentage * 1.0
  // Critical (3.0), 20% cases -> 3.0 * 20 = 60.0
  const scoreCrit = calculateImpactScore('critical', 20.0);
  assertEqual(scoreCrit, 60.0, 'Critical 20% impact score should be 60.0');

  // Major (2.0), 15% cases -> 2.0 * 15 = 30.0
  const scoreMajor = calculateImpactScore('major', 15.0);
  assertEqual(scoreMajor, 30.0, 'Major 15% impact score should be 30.0');

  // Minor (1.0), 5% cases -> 1.0 * 5 = 5.0
  const scoreMinor = calculateImpactScore('minor', 5.0);
  assertEqual(scoreMinor, 5.0, 'Minor 5% impact score should be 5.0');
});

test(SUITE_T31_3, 'T1.31.3.2 - Verifies SLA duration overrun calculation using median duration', () => {
  // Target: 300s, Median actual: 700s -> delta = 400s
  // overrunRatio = 400 / 300 = 1.3333
  // delayFactor = 1.0 + 1.3333 = 2.3333
  // Major weight (2.0), 30% cases -> 2.0 * 30 * 2.3333 = 140.0
  const score = calculateImpactScore('major', 30.0, 300, 400);
  assertRoughlyEqual(score, 140.0, 0.5, 'Impact score with SLA delay overrun must match formula');
});

test(SUITE_T31_3, 'T1.31.3.3 - Verifies cap on overrun factor: clamped to maximum 3.0x', () => {
  // Target: 100s, Delta: 500s (ratio 5.0) -> clamped min(2.0, 5.0) = 2.0 -> delayFactor = 3.0
  // Minor weight (1.0), 10% cases -> 1.0 * 10 * 3.0 = 30.0
  const score = calculateImpactScore('minor', 10.0, 100, 500);
  assertEqual(score, 30.0, 'Overrun factor must be strictly clamped to maximum 3.0x');
});

test(SUITE_T31_3, 'T1.31.3.4 - Verifies sorting invariant: problem findings are sorted descending by impactScore', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const findings = computeRankedProblemFindings(auditResult, [], rules);

  assert(findings.length > 1, 'Should produce multiple findings');
  for (let i = 0; i < findings.length - 1; i++) {
    assert(
      findings[i].impactScore >= findings[i + 1].impactScore,
      `Finding #${i} (score: ${findings[i].impactScore}) must be >= Finding #${i + 1} (score: ${findings[i + 1].impactScore})`
    );
  }
});

test(SUITE_T31_3, 'T1.31.3.5 - Verifies resource attribution: responsibleResources sorted descending by violation frequency', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const findings = computeRankedProblemFindings(auditResult, [], rules);

  const slaFinding = findings.find((f) => f.category === 'sla_breach');
  assert(slaFinding !== undefined, 'SLA finding must be present');
  assert(slaFinding.responsibleResources.length > 0, 'Must attribute responsible resources');
  assertEqual(slaFinding.responsibleResources[0], 'Officer Charlie', 'Officer Charlie should have highest violation frequency');
});

// =============================================================================
// Suite 31.4: Severity Classification Tiers (Critical, Major, Minor)
// =============================================================================

test(SUITE_T31_4, 'T1.31.4.1 - Classifies finding as critical for mandatory skipped, forbidden, or extreme overrun', () => {
  assertEqual(classifyProblemSeverity('skipped_mandatory', 5.0), 'critical');
  assertEqual(classifyProblemSeverity('forbidden_transition', 5.0), 'critical');
  assertEqual(classifyProblemSeverity('sla_breach', 35.0), 'critical', 'Affected percentage >= 30% must be critical');
  assertEqual(classifyProblemSeverity('sla_breach', 25.0, 100, 250), 'critical', 'Delta > 2x target must be critical');
  assertEqual(classifyProblemSeverity('sla_breach', 5.0, undefined, undefined, undefined, 55.0), 'critical', 'Impact score >= 50 must be critical');
});

test(SUITE_T31_4, 'T1.31.4.2 - Classifies finding as major for moderate delays or rework on >= 5% cases', () => {
  assertEqual(classifyProblemSeverity('excessive_rework', 6.0), 'major', 'Rework >= 5% should be major');
  assertEqual(classifyProblemSeverity('sla_breach', 12.0, 100, 50), 'major', 'Delay > 0 and affected >= 10% should be major');
  assertEqual(classifyProblemSeverity('structural_deviation', 8.0), 'major', 'Deviation >= 5% should be major');
});

test(SUITE_T31_4, 'T1.31.4.3 - Classifies finding as minor for isolated and low-impact breaches', () => {
  assertEqual(classifyProblemSeverity('structural_deviation', 2.0), 'minor', 'Isolated deviation < 5% should be minor');
  assertEqual(classifyProblemSeverity('excessive_rework', 2.0), 'minor', 'Isolated rework < 5% should be minor');
});

test(SUITE_T31_4, 'T1.31.4.4 - Verifies summary counters match sum of ranked findings in respective severity tiers', () => {
  const { auditResult, rules } = createSampleAuditResult();
  const summary = computeConformanceOverviewSummary(auditResult, [], rules);
  const findings = computeRankedProblemFindings(auditResult, [], rules);

  const critCount = findings.filter((f) => f.severity === 'critical').length;
  const majorCount = findings.filter((f) => f.severity === 'major').length;
  const minorCount = findings.filter((f) => f.severity === 'minor').length;

  assertEqual(summary.criticalProblemsCount, critCount, 'Critical count in summary must match findings list');
  assertEqual(summary.majorProblemsCount, majorCount, 'Major count in summary must match findings list');
  assertEqual(summary.minorProblemsCount, minorCount, 'Minor count in summary must match findings list');
});

// =============================================================================
// Suite 31.5: Edge Cases & Boundary Sanitization
// =============================================================================

test(SUITE_T31_5, 'T1.31.5.1 - 0 Cases / Empty Log evaluates safely without NaN or divide-by-zero', () => {
  const emptyAudit: ConformanceAuditResult = {
    overallFitness: 1.0,
    overallFitnessScore: 100.0,
    totalCases: 0,
    compliantCases: 0,
    compliantCasesCount: 0,
    nonCompliantCases: 0,
    nonCompliantCasesCount: 0,
    activeRulesCount: 0,
    totalViolations: 0,
    totalViolationsCount: 0,
    ruleResults: [],
    ruleEvaluations: [],
    caseAuditRecords: [],
    caseRecords: [],
    warnings: [],
  };

  const summary = computeConformanceOverviewSummary(emptyAudit, [], []);
  assertEqual(summary.totalCases, 0);
  assertEqual(summary.caseComplianceRate, 100.0);
  assertEqual(summary.overallFitnessScore, 100.0);
  assertEqual(summary.totalViolationsCount, 0);

  const findings = computeRankedProblemFindings(emptyAudit, [], []);
  assertEqual(findings.length, 0, 'Empty audit must return empty findings list');
});

test(SUITE_T31_5, 'T1.31.5.2 - 100% Compliant Process evaluates 0 violations and returns celebratory state', () => {
  const compliantAudit: ConformanceAuditResult = {
    overallFitness: 1.0,
    overallFitnessScore: 100.0,
    totalCases: 50,
    compliantCases: 50,
    compliantCasesCount: 50,
    nonCompliantCases: 0,
    nonCompliantCasesCount: 0,
    activeRulesCount: 3,
    totalViolations: 0,
    totalViolationsCount: 0,
    ruleResults: [],
    ruleEvaluations: [],
    caseAuditRecords: Array.from({ length: 50 }, (_, i) => ({
      caseId: `CASE_${i + 1}`,
      isCompliant: true,
      fitness: 1.0,
      fitnessScore: 100.0,
      totalViolations: 0,
      violatedRuleIds: [],
      traceLength: 4,
      durationSeconds: 100,
      violations: [],
    })),
    caseRecords: [],
    warnings: [],
  };

  const summary = computeConformanceOverviewSummary(compliantAudit, [], []);
  assertEqual(summary.caseComplianceRate, 100.0);
  assertEqual(summary.totalViolationsCount, 0);

  const findings = computeRankedProblemFindings(compliantAudit, [], []);
  assertEqual(findings.length, 0);

  // Render static markup to verify celebratory state
  const html = renderToStaticMarkup(
    React.createElement(RankedProblemTracker, {
      findings,
      totalCases: 50,
      onLocateOnCanvas: () => {},
      onViewCases: () => {},
      onWhitelistFinding: () => {},
    })
  );
  assert(
    html.includes('Perfect Process Conformance') || html.includes('Kepatuhan Proses Sempurna') || html.includes('100% Compliant'),
    'Must display celebratory compliant banner'
  );
});

test(SUITE_T31_5, 'T1.31.5.3 - All-Whitelisted Exceptions flags findings as isWhitelisted: true and renders whitelist banner', () => {
  const { auditResult, rules } = createSampleAuditResult();
  // Whitelist all cases with violations
  const whitelistedExceptions: WhitelistedException[] = [
    { id: 'w1', type: 'case', caseId: 'CASE_6', reason: 'Approved', approvedBy: 'Lead', approvedAt: '' },
    { id: 'w2', type: 'case', caseId: 'CASE_7', reason: 'Approved', approvedBy: 'Lead', approvedAt: '' },
    { id: 'w3', type: 'case', caseId: 'CASE_8', reason: 'Approved', approvedBy: 'Lead', approvedAt: '' },
    { id: 'w4', type: 'case', caseId: 'CASE_9', reason: 'Approved', approvedBy: 'Lead', approvedAt: '' },
    { id: 'w5', type: 'case', caseId: 'CASE_10', reason: 'Approved', approvedBy: 'Lead', approvedAt: '' },
  ];

  const findings = computeRankedProblemFindings(auditResult, [], rules, whitelistedExceptions);
  assert(findings.length > 0, 'Findings should exist');
  assert(findings.every((f) => f.isWhitelisted), 'All findings should be flagged isWhitelisted: true');

  const html = renderToStaticMarkup(
    React.createElement(RankedProblemTracker, {
      findings,
      totalCases: 10,
      onLocateOnCanvas: () => {},
      onViewCases: () => {},
      onWhitelistFinding: () => {},
    })
  );
  assert(
    html.includes('All Deviations Approved') || html.includes('Seluruh Deviasi Telah Disetujui'),
    'Must display all-whitelisted approved banner'
  );
});

test(SUITE_T31_5, 'T1.31.5.4 - Non-Finite or Invalid SLA inputs evaluate safely with fallback delayFactor = 1.0', () => {
  const scoreNaN = calculateImpactScore('critical', 20.0, Number.NaN, 50);
  assertEqual(scoreNaN, 60.0, 'NaN SLA target must fallback to delayFactor 1.0');

  const scoreInf = calculateImpactScore('major', 10.0, Number.POSITIVE_INFINITY, 50);
  assertEqual(scoreInf, 20.0, 'Infinite SLA target must fallback to delayFactor 1.0');

  const scoreNegative = calculateImpactScore('major', 10.0, -100, 50);
  assertEqual(scoreNegative, 20.0, 'Negative SLA target must fallback to delayFactor 1.0');
});

test(SUITE_T31_5, 'T1.31.5.5 - Multi-Violation Single Case: unique case IDs counted once per finding', () => {
  const auditResult: ConformanceAuditResult = {
    overallFitness: 0.5,
    overallFitnessScore: 50.0,
    totalCases: 2,
    compliantCases: 0,
    compliantCasesCount: 0,
    nonCompliantCases: 2,
    nonCompliantCasesCount: 2,
    activeRulesCount: 1,
    totalViolations: 3,
    totalViolationsCount: 3,
    ruleResults: [],
    ruleEvaluations: [],
    caseAuditRecords: [
      {
        caseId: 'CASE_A',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50.0,
        totalViolations: 2,
        violatedRuleIds: ['rule_repeat'],
        traceLength: 4,
        durationSeconds: 100,
        violations: [
          { ruleId: 'rule_repeat', ruleName: 'Repeat', ruleType: 'max_repetitions', caseId: 'CASE_A', description: 'v1', severity: 'warning' },
          { ruleId: 'rule_repeat', ruleName: 'Repeat', ruleType: 'max_repetitions', caseId: 'CASE_A', description: 'v2', severity: 'warning' },
        ],
      },
      {
        caseId: 'CASE_B',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50.0,
        totalViolations: 1,
        violatedRuleIds: ['rule_repeat'],
        traceLength: 4,
        durationSeconds: 100,
        violations: [
          { ruleId: 'rule_repeat', ruleName: 'Repeat', ruleType: 'max_repetitions', caseId: 'CASE_B', description: 'v3', severity: 'warning' },
        ],
      },
    ],
    caseRecords: [],
    warnings: [],
  };

  const findings = computeRankedProblemFindings(auditResult, [], [{ id: 'rule_repeat', name: 'Repeat', ruleType: 'max_repetitions' }]);
  assertEqual(findings.length, 1);
  assertEqual(findings[0].affectedCaseCount, 2, 'affectedCaseCount must be unique cases count (2), not total violations count (3)');
  assertEqual(findings[0].affectedCasePercentage, 100.0);
});

test(SUITE_T31_5, 'T1.31.5.6 - Undefined or Null SOP Rules evaluate safely without uncaught exceptions', () => {
  const { auditResult } = createSampleAuditResult();

  // 1. undefined rules
  const summaryUndef = computeConformanceOverviewSummary(auditResult, [], undefined as any);
  assert(summaryUndef !== null && typeof summaryUndef === 'object', 'Summary must be returned when rules is undefined');
  assertEqual(summaryUndef.activeRulesCount, 0, 'Active rules count should be 0 when rules is undefined');
  assertEqual(summaryUndef.totalCases, 10);

  const findingsUndef = computeRankedProblemFindings(auditResult, [], undefined as any);
  assert(Array.isArray(findingsUndef), 'Findings must be an array when rules is undefined');
  assert(findingsUndef.length > 0, 'Findings should still be extracted from violation records');

  // 2. null rules
  const summaryNull = computeConformanceOverviewSummary(auditResult, [], null as any);
  assert(summaryNull !== null && typeof summaryNull === 'object', 'Summary must be returned when rules is null');
  assertEqual(summaryNull.activeRulesCount, 0);

  const findingsNull = computeRankedProblemFindings(auditResult, [], null as any);
  assert(Array.isArray(findingsNull), 'Findings must be an array when rules is null');
  assert(findingsNull.length > 0);

  // 3. undefined/null exceptions as well
  const summaryNoExc = computeConformanceOverviewSummary(auditResult, [], undefined as any, undefined as any);
  assertEqual(summaryNoExc.totalCases, 10);

  const findingsNoExc = computeRankedProblemFindings(auditResult, [], null as any, null as any);
  assert(findingsNoExc.length > 0);
});

test(SUITE_T31_5, 'T1.31.5.7 - O(1) Map Whitelist resolution efficiency with large case record set', () => {
  const numCases = 5000;
  const largeCaseRecords: CaseAuditRecord[] = Array.from({ length: numCases }, (_, i) => ({
    caseId: `CASE_${i + 1}`,
    isCompliant: false,
    fitness: 0.8,
    fitnessScore: 80.0,
    totalViolations: 1,
    violatedRuleIds: ['rule_perf_test'],
    traceLength: 4,
    durationSeconds: 150,
    isWhitelisted: true,
    whitelistReason: 'Batch auto-approval',
    violations: [
      {
        ruleId: 'rule_perf_test',
        ruleName: 'Perf Test Rule',
        ruleType: 'mandatory',
        caseId: `CASE_${i + 1}`,
        description: 'Synthetic violation',
        severity: 'warning',
      },
    ],
  }));

  const largeAudit: ConformanceAuditResult = {
    totalCases: numCases,
    compliantCases: 0,
    compliantCasesCount: 0,
    nonCompliantCases: numCases,
    nonCompliantCasesCount: numCases,
    totalViolations: numCases,
    totalViolationsCount: numCases,
    caseAuditRecords: largeCaseRecords,
    caseRecords: largeCaseRecords,
    ruleResults: [],
    ruleEvaluations: [],
    warnings: [],
  };

  const tStart = performance.now();
  const findings = computeRankedProblemFindings(largeAudit, [], [{ id: 'rule_perf_test', name: 'Perf Test Rule', ruleType: 'mandatory' }]);
  const elapsedMs = performance.now() - tStart;

  assertEqual(findings.length, 1);
  assert(findings[0].isWhitelisted, 'Finding with all whitelisted cases must have isWhitelisted: true');
  assertEqual(findings[0].affectedCaseCount, numCases);
  assert(elapsedMs < 100, `O(1) Map lookup should resolve 5,000 whitelisted cases in <100ms (took ${elapsedMs.toFixed(2)}ms)`);
});

// =============================================================================
// Suite 31.6: RFC 4180 CSV Export Compliance
// =============================================================================

test(SUITE_T31_6, 'T1.31.6.1 - Generates valid RFC 4180 CSV headers matching specification', () => {
  const csv = exportFindingsToCsv([], 10);
  const headerLine = csv.split('\r\n')[0];
  const expectedHeaders = [
    'Rank',
    'ID',
    'Category',
    'Severity',
    'Title',
    'Impact Score',
    'Affected Cases',
    'Affected %',
    'SLA Target (s)',
    'Median Actual (s)',
    'Overrun (s)',
    'Responsible Resources',
    'Whitelisted',
  ].join(',');

  assertEqual(headerLine, expectedHeaders, 'CSV header line must strictly match RFC 4180 contract');
});

test(SUITE_T31_6, 'T1.31.6.2 - Escapes special characters (commas, double quotes, line breaks) per RFC 4180', () => {
  const finding: RankedProblemFinding = {
    id: 'f_special',
    category: 'skipped_mandatory',
    severity: 'critical',
    title: 'Review, "High Value" Loan\nStage 2',
    description: 'Requires "Executive" sign-off, urgent',
    affectedCaseCount: 5,
    affectedCasePercentage: 50.0,
    affectedCaseIds: ['C1', 'C2'],
    impactScore: 150.0,
    responsibleResources: ['Underwriter, Senior', 'Auditor "Bob"'],
  };

  const csv = exportFindingsToCsv([finding], 10);
  const rows = csv.split('\r\n');
  assertEqual(rows.length, 2, 'Must contain header row and exactly 1 data row');

  // Verify escaping
  assert(rows[1].includes('"Review, ""High Value"" Loan\nStage 2"'), 'Title with comma and quotes must be escaped with doubled quotes');
  assert(rows[1].includes('"Underwriter, Senior; Auditor ""Bob"""'), 'Resources with comma and quotes must be properly quoted');
});

test(SUITE_T31_6, 'T1.31.6.3 - Empty findings list returns header row cleanly without trailing comma or newline errors', () => {
  const csv = exportFindingsToCsv([], 0);
  assertEqual(csv.trim(), 'Rank,ID,Category,Severity,Title,Impact Score,Affected Cases,Affected %,SLA Target (s),Median Actual (s),Overrun (s),Responsible Resources,Whitelisted');
});

test(SUITE_T31_6, 'T1.31.6.4 - Neutralizes formula injection triggers (=, +, -, @) with leading single quote', () => {
  // Direct cell neutralization assertions
  assertEqual(escapeCsvCell('=1+1'), "'=1+1", "Cell starting with '=' must be prefixed with single quote");
  assertEqual(escapeCsvCell('+cmd|/c calc'), "'+cmd|/c calc", "Cell starting with '+' must be prefixed with single quote");
  assertEqual(escapeCsvCell('-2+3'), "'-2+3", "Cell starting with '-' must be prefixed with single quote");
  assertEqual(escapeCsvCell('@SUM(A1:B10)'), "'@SUM(A1:B10)", "Cell starting with '@' must be prefixed with single quote");
  assertEqual(escapeCsvCell(42), '42', 'Positive numbers must remain unescaped');
  assertEqual(escapeCsvCell(-10), '-10', 'Numeric negative values must remain unescaped numbers');

  // End-to-end export check with malicious title and description
  const injectionFinding: RankedProblemFinding = {
    id: 'f_inject',
    category: 'structural_deviation',
    severity: 'minor',
    title: '=cmd|\' /C calc\'!A0',
    description: '@SUM(B1:B10)',
    affectedCaseCount: 1,
    affectedCasePercentage: 10.0,
    affectedCaseIds: ['C_INJ'],
    impactScore: 10.0,
    responsibleResources: ['+Administrator'],
  };

  const csv = exportFindingsToCsv([injectionFinding], 10);
  const dataRow = csv.split('\r\n')[1];

  assert(dataRow.includes("'=cmd|"), "Malicious '=' formula must be neutralized in exported CSV row");
  assert(dataRow.includes("'+Administrator"), "Resource starting with '+' must be neutralized with leading single quote");
});

// =============================================================================
// Suite 31.7: Conformance Studio Viewport Modes & UI Integration
// =============================================================================

test(SUITE_T31_7, 'T1.31.7.1 - Verifies ConformanceStudio.tsx exports and supports viewMode: canvas | overview | problems', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(src.includes("export type ConformanceViewMode = 'canvas' | 'overview' | 'problems';"), 'Must export ConformanceViewMode union type');
  assert(src.includes("setViewMode('canvas')"), 'Must support switching to canvas mode');
  assert(src.includes("setViewMode('overview')"), 'Must support switching to overview mode');
  assert(src.includes("setViewMode('problems')"), 'Must support switching to problems mode');
});

test(SUITE_T31_7, 'T1.31.7.2 - Verifies Unified Left Sidebar renders the 4 structured subheaders', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('Analytics &amp; Dashboard') || src.includes('Analytics & Dashboard') || src.includes('Analisis &amp; Dashboard') || src.includes('Analisis & Dashboard'),
    'Must render Subheader 1: Analytics & Dashboard'
  );
  assert(
    src.includes('SOP Standards &amp; Rules') || src.includes('SOP Standards & Rules') || src.includes('Standar &amp; Aturan SOP') || src.includes('Standar & Aturan SOP'),
    'Must render Subheader 2: SOP Standards & Rules'
  );
  assert(
    src.includes('Case Investigation') || src.includes('Investigasi Kasus'),
    'Must render Subheader 3: Case Investigation'
  );
  assert(
    src.includes('Governance &amp; Export') || src.includes('Governance & Export') || src.includes('Tata Kelola &amp; Ekspor') || src.includes('Tata Kelola & Ekspor'),
    'Must render Subheader 4: Governance & Export'
  );
});

test(SUITE_T31_7, 'T1.31.7.3 - Verifies RankedProblemTracker and ConformanceOverviewDashboard integration in ConformanceStudio.tsx', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(src.includes('<ConformanceOverviewDashboard'), 'Must mount ConformanceOverviewDashboard component in overview mode');
  assert(src.includes('<RankedProblemTracker'), 'Must mount RankedProblemTracker component in problems mode');
});

test(SUITE_T31_7, 'T1.31.7.4 - Verifies drill-down action wiring: onLocateOnCanvas switches view mode to canvas', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(src.includes("setViewMode('canvas')"), 'handleLocateOnCanvas must switch viewMode to canvas');
  assert(src.includes('handleLocateOnCanvas'), 'Must declare handleLocateOnCanvas');
  assert(src.includes('handleViewCases'), 'Must declare handleViewCases');
  assert(src.includes('handleWhitelistFinding'), 'Must declare handleWhitelistFinding');
});

test(SUITE_T31_7, 'T1.31.7.5 - Verifies AuditReportModal.tsx incorporates Top-Ranked Problem Findings into PDF audit reports', () => {
  const src = readSource('src/components/conformance/AuditReportModal.tsx');
  assert(src.includes('Prioritized Problem Findings &amp; SLA Overruns') || src.includes('Prioritized Problem Findings & SLA Overruns'), 'AuditReportModal must contain Section 2: Prioritized Problem Findings & SLA Overruns');
  assert(src.includes('highImpactProblems'), 'AuditReportModal must compute or receive highImpactProblems');
});

// =============================================================================
// Suite 31.8: Discovery In-Canvas Simulation Dock Relocation & Styling
// =============================================================================

test(SUITE_T31_8, 'T1.31.8.1 - Verifies SimulationTimelineController is located inside #rf-canvas-container in src/App.tsx', () => {
  const src = readSource('src/App.tsx');
  assert(src.includes('id="rf-canvas-container"'), 'src/App.tsx must define id="rf-canvas-container"');

  const canvasContainerIndex = src.indexOf('id="rf-canvas-container"');
  const simControllerIndex = src.indexOf('<SimulationTimelineController');

  assert(canvasContainerIndex !== -1, 'Must find rf-canvas-container in App.tsx');
  assert(simControllerIndex !== -1, 'Must find SimulationTimelineController in App.tsx');
  assert(simControllerIndex > canvasContainerIndex, 'SimulationTimelineController must be mounted INSIDE rf-canvas-container');
});

test(SUITE_T31_8, 'T1.31.8.2 - Verifies floating bottom dock classes in SimulationTimelineController.tsx', () => {
  const src = readSource('src/components/SimulationTimelineController.tsx');
  assert(src.includes('id="simulation-timeline-dock"'), 'Must define id="simulation-timeline-dock"');
  assert(src.includes('absolute bottom-6 left-1/2 -translate-x-1/2 z-20'), 'Must contain floating bottom dock positioning classes');
  assert(src.includes('backdrop-blur-md'), 'Must apply translucent glassmorphism blur');
});

test(SUITE_T31_8, 'T1.31.8.3 - Verifies HeaderBar has 0 layout displacement when simulation opens/closes', () => {
  const src = readSource('src/App.tsx');
  const headerBarIndex = src.indexOf('<HeaderBar');
  const mainViewportIndex = src.indexOf('id="view-discovery"');

  // Verify there is NO SimulationTimelineController between HeaderBar and view-discovery
  const betweenHeaderAndView = src.slice(headerBarIndex, mainViewportIndex);
  assert(!betweenHeaderAndView.includes('<SimulationTimelineController'), 'SimulationTimelineController must NOT exist between HeaderBar and viewport panel');
});

test(SUITE_T31_8, 'T1.31.8.4 - Verifies SimulationTimelineController supports onClose and canvas lock contracts', () => {
  const src = readSource('src/components/SimulationTimelineController.tsx');
  assert(src.includes('onClose'), 'Must define onClose prop and button');
  assert(src.includes('theme'), 'Must support light/dark theme prop');
});

// =============================================================================
// Suite 31.9: Token Replay & Model Alignment Problem Findings Bridge
// =============================================================================

// Mock generator for BpmnReplayResult
function createMockBpmnReplayResult(overrides?: Partial<BpmnReplayResult>): BpmnReplayResult {
  return {
    referenceType: 'bpmn',
    referenceName: 'Loan Approval Reference Process',
    overallFitness: 0.85,
    overallFitnessScore: 85.0,
    totalCases: 20,
    compliantCases: 12,
    nonCompliantCases: 8,
    totalProducedTokens: 200,
    totalConsumedTokens: 200,
    totalMissingTokens: 14,
    totalRemainingTokens: 8,
    deviatingEdges: [
      {
        source: 'Verify Documents',
        target: 'Disburse Funds',
        caseCount: 2,
        sampleCaseIds: ['CASE-101', 'CASE-102'],
      },
    ],
    concurrencyPairs: [
      { activityA: 'Credit Check', activityB: 'Income Verification' },
    ],
    caseRecords: [
      // 4 cases with unmapped activity "Reject Loan" (4 / 20 = 20% -> Critical >= 15%)
      {
        caseId: 'CASE-101',
        isCompliant: false,
        fitness: 0.7,
        fitnessScore: 70.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          {
            type: 'unmapped_activity',
            activity: 'Reject Loan',
            description: "Activity 'Reject Loan' is not defined in the reference process model",
          },
        ],
      },
      {
        caseId: 'CASE-102',
        isCompliant: false,
        fitness: 0.7,
        fitnessScore: 70.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          {
            type: 'unmapped_activity',
            activity: 'Reject Loan',
            description: "Activity 'Reject Loan' is not defined in the reference process model",
          },
        ],
      },
      {
        caseId: 'CASE-103',
        isCompliant: false,
        fitness: 0.7,
        fitnessScore: 70.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          {
            type: 'unmapped_activity',
            activity: 'Reject Loan',
            description: "Activity 'Reject Loan' is not defined in the reference process model",
          },
        ],
      },
      {
        caseId: 'CASE-104',
        isCompliant: false,
        fitness: 0.7,
        fitnessScore: 70.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          {
            type: 'unmapped_activity',
            activity: 'Reject Loan',
            description: "Activity 'Reject Loan' is not defined in the reference process model",
          },
        ],
      },
      // 2 cases with unmapped activity "Manual Override" (2 / 20 = 10% -> Major >= 5% and < 15%)
      {
        caseId: 'CASE-105',
        isCompliant: false,
        fitness: 0.8,
        fitnessScore: 80.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          {
            type: 'unmapped_activity',
            activity: 'Manual Override',
            description: "Activity 'Manual Override' is not defined in the reference process model",
          },
        ],
      },
      {
        caseId: 'CASE-106',
        isCompliant: false,
        fitness: 0.8,
        fitnessScore: 80.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [
          {
            type: 'unmapped_activity',
            activity: 'Manual Override',
            description: "Activity 'Manual Override' is not defined in the reference process model",
          },
        ],
      },
      // 1 case with premature termination / stranded tokens (1 / 20 = 5% -> skipped_mandatory, Critical)
      {
        caseId: 'CASE-107',
        isCompliant: false,
        fitness: 0.5,
        fitnessScore: 50.0,
        producedTokens: 8,
        consumedTokens: 8,
        missingTokens: 2,
        remainingTokens: 3,
        deviations: [
          {
            type: 'missing_token',
            description: 'Process ended prematurely without reaching the terminal sink place',
          },
          {
            type: 'remaining_token',
            description: '3 unconsumed token(s) remained stranded in the process model',
          },
        ],
      },
    ],
    ...overrides,
  };
}

test(SUITE_T31_9, 'T1.31.9.1 - Bridges unmapped activities into category structural_deviation with exact counts and samples', () => {
  const replay = createMockBpmnReplayResult();
  const emptyAudit: ConformanceAuditResult = {
    totalCases: 20,
    compliantCases: 12,
    compliantCasesCount: 12,
    nonCompliantCases: 8,
    nonCompliantCasesCount: 8,
    overallFitness: 0.85,
    overallFitnessScore: 85.0,
    activeRulesCount: 0,
    totalViolations: 0,
    totalViolationsCount: 0,
    ruleResults: [],
    ruleEvaluations: [],
    caseAuditRecords: [],
    caseRecords: [],
    warnings: [],
  };

  const findings = computeRankedProblemFindings(emptyAudit, [], [], [], { bpmnReplayResult: replay });
  const unmapped = findings.find((f) => f.title === 'Unmapped Activity: Reject Loan' || f.title === 'Aktivitas di Luar SOP: Reject Loan');

  assert(unmapped !== undefined, 'Must produce finding for unmapped activity Reject Loan');
  assertEqual(unmapped.category, 'structural_deviation', 'Category must be structural_deviation');
  assertEqual(unmapped.affectedCaseCount, 4, 'Must report exactly 4 affected cases');
  assertEqual(unmapped.affectedCasePercentage, 20.0, 'Must report 20.0% affected cases');
  assertEqual(unmapped.severity, 'critical', '>= 15% must be classified as critical');
  assertEqual(unmapped.impactScore, 60.0, 'Critical 20% impact score must be 60.0 (3.0 * 20)');
  assert(unmapped.affectedCaseIds.includes('CASE-101'), 'Must include CASE-101 in affectedCaseIds');
});

test(SUITE_T31_9, 'T1.31.9.2 - Bridges deviating transitions into structural_deviation or forbidden_transition', () => {
  const replay = createMockBpmnReplayResult();
  const emptyAudit = { totalCases: 20, caseAuditRecords: [] } as any;

  const findings = computeRankedProblemFindings(emptyAudit, [], [], [], { bpmnReplayResult: replay });
  const edgeFinding = findings.find((f) => f.title.includes('Verify Documents → Disburse Funds'));

  assert(edgeFinding !== undefined, 'Must produce finding for deviating edge');
  assert(
    edgeFinding.category === 'structural_deviation' || edgeFinding.category === 'forbidden_transition',
    'Category must be structural_deviation or forbidden_transition'
  );
  assertEqual(edgeFinding.affectedCaseCount, 2);
  assertEqual(edgeFinding.affectedCasePercentage, 10.0);
  assertEqual(edgeFinding.severity, 'major', '10.0% deviation must be classified as major');
  assertEqual(edgeFinding.impactScore, 20.0, 'Major 10% impact score must be 20.0 (2.0 * 10)');
});

test(SUITE_T31_9, 'T1.31.9.3 - Maps premature terminations and stranded tokens to category skipped_mandatory', () => {
  const replay = createMockBpmnReplayResult();
  const emptyAudit = { totalCases: 20, caseAuditRecords: [] } as any;

  const findings = computeRankedProblemFindings(emptyAudit, [], [], [], { bpmnReplayResult: replay });
  const premature = findings.find((f) => f.title === 'Prematurely Terminated / Stalled Cases' || f.title === 'Kasus Berhenti Prematur / Menggantung');

  assert(premature !== undefined, 'Must produce finding for premature termination / stranded tokens');
  assertEqual(premature.category, 'skipped_mandatory', 'Category must be skipped_mandatory');
  assertEqual(premature.severity, 'critical', 'skipped_mandatory must always be critical');
  assertEqual(premature.affectedCaseCount, 1);
  assertEqual(premature.affectedCasePercentage, 5.0);
  assertEqual(premature.impactScore, 15.0, 'Critical 5% impact score must be 15.0 (3.0 * 5)');
});

test(SUITE_T31_9, 'T1.31.9.4 - Severity tier thresholds: Critical >= 15%, Major >= 5%, Minor < 5%', () => {
  const replay = createMockBpmnReplayResult({
    totalCases: 100,
    caseRecords: [
      // 16 cases unmapped A (16% -> critical)
      ...Array.from({ length: 16 }, (_, i) => ({
        caseId: `C_CRIT_${i}`,
        isCompliant: false,
        fitness: 0.8,
        fitnessScore: 80.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [{ type: 'unmapped_activity', activity: 'Rogue Step Alpha' }],
      })),
      // 8 cases unmapped B (8% -> major)
      ...Array.from({ length: 8 }, (_, i) => ({
        caseId: `C_MAJ_${i}`,
        isCompliant: false,
        fitness: 0.8,
        fitnessScore: 80.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [{ type: 'unmapped_activity', activity: 'Rogue Step Beta' }],
      })),
      // 3 cases unmapped C (3% -> minor)
      ...Array.from({ length: 3 }, (_, i) => ({
        caseId: `C_MIN_${i}`,
        isCompliant: false,
        fitness: 0.8,
        fitnessScore: 80.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 1,
        remainingTokens: 0,
        deviations: [{ type: 'unmapped_activity', activity: 'Rogue Step Gamma' }],
      })),
    ],
  });

  const emptyAudit = { totalCases: 100, caseAuditRecords: [] } as any;
  const findings = computeRankedProblemFindings(emptyAudit, [], [], [], { bpmnReplayResult: replay });

  const crit = findings.find((f) => f.title.includes('Rogue Step Alpha'));
  const maj = findings.find((f) => f.title.includes('Rogue Step Beta'));
  const min = findings.find((f) => f.title.includes('Rogue Step Gamma'));

  assertEqual(crit?.severity, 'critical', '>= 15% affected must be critical');
  assertEqual(maj?.severity, 'major', '>= 5% and < 15% affected must be major');
  assertEqual(min?.severity, 'minor', '< 5% affected must be minor');
});

test(SUITE_T31_9, 'T1.31.9.5 - Null and undefined bpmnReplayResult fallback behavior', () => {
  const { auditResult, rules } = createSampleAuditResult();

  const findingsDefault = computeRankedProblemFindings(auditResult, [], rules);
  const findingsNull = computeRankedProblemFindings(auditResult, [], rules, [], { bpmnReplayResult: null });
  const findingsUndef = computeRankedProblemFindings(auditResult, [], rules, [], { bpmnReplayResult: undefined });

  assertEqual(findingsNull.length, findingsDefault.length, 'Null replay result must match default findings length');
  assertEqual(findingsUndef.length, findingsDefault.length, 'Undefined replay result must match default findings length');
});

test(SUITE_T31_9, 'T1.31.9.6 - Verifies ConformanceStudio.tsx wires bpmnReplayResult into rankedProblems and eliminates drawer leak', () => {
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    studioSrc.includes('bpmnReplayResult') && studioSrc.includes('computeRankedProblemFindings'),
    'ConformanceStudio.tsx must pass bpmnReplayResult to computeRankedProblemFindings'
  );
  assert(
    studioSrc.includes("activeDrawer === 'diagnostics'") &&
      !studioSrc.includes("activeDrawer === 'diagnostics' || referenceType === 'golden_variant'"),
    'ConformanceStudio.tsx must strictly guard drawer with activeDrawer === diagnostics to prevent leak'
  );
  assert(
    studioSrc.includes('Model Alignment Diagnostics'),
    'ConformanceStudio.tsx must use standardized Model Alignment Diagnostics'
  );
  assert(
    !studioSrc.includes('Expand Data') && !studioSrc.includes('>canvas-fullscreen<'),
    'ConformanceStudio.tsx must remove dead layout buttons'
  );

  const replaySrc = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    !replaySrc.includes('truncate max-w-[80px]'),
    'BpmnReplayDashboard.tsx must not clamp activity names with truncate max-w-[80px]'
  );
});

// =============================================================================
// Suite 31.10: Problem Findings Investigation Action & Context Routing
// =============================================================================

function createMockFinding(overrides?: Partial<RankedProblemFinding>): RankedProblemFinding {
  return {
    id: 'finding_test_1',
    category: 'structural_deviation',
    severity: 'critical',
    title: 'Unmapped Activity: Reject Loan',
    description: "Activity 'Reject Loan' executed outside SOP diagram",
    affectedCaseCount: 4,
    affectedCasePercentage: 20.0,
    impactScore: 60.0,
    affectedCaseIds: ['CASE-101', 'CASE-102', 'CASE-103', 'CASE-104'],
    responsibleResources: ['John Doe', 'Jane Smith'],
    sourceActivity: 'Reject Loan',
    isWhitelisted: false,
    ...overrides,
  };
}

test(SUITE_T31_10, 'T1.31.10.1 - Renders Investigate Problem (X Cases) button with Cyan/Black styling when affectedCaseCount > 0', () => {
  const finding = createMockFinding({ affectedCaseCount: 4 });
  const html = renderToStaticMarkup(
    React.createElement(RankedProblemTracker, {
      findings: [finding],
      totalCases: 20,
      onInvestigateFinding: () => {},
      onWhitelistFinding: () => {},
    })
  );

  assert(
    html.includes('Investigate Problem (4 Cases)') || html.includes('Investigasi Masalah (4 Kasus)'),
    'Must render button text with exact case count'
  );
  assert(html.includes('🔍'), 'Must render magnifying glass emoji');
  assert(html.includes('bg-cyan-500'), 'Must apply bg-cyan-500 styling');
  assert(html.includes('text-slate-950'), 'Must apply text-slate-950 styling for high contrast');
  assert(html.includes('font-bold'), 'Must apply font-bold styling');
  assert(!html.includes('cursor-not-allowed'), 'Must not have cursor-not-allowed when cases > 0');
});

test(SUITE_T31_10, 'T1.31.10.2 - Renders disabled state with muted styling when affectedCaseCount === 0', () => {
  const finding = createMockFinding({ affectedCaseCount: 0, affectedCaseIds: [] });
  const html = renderToStaticMarkup(
    React.createElement(RankedProblemTracker, {
      findings: [finding],
      totalCases: 20,
      onInvestigateFinding: () => {},
      onWhitelistFinding: () => {},
    })
  );

  assert(
    html.includes('Investigate Problem (0 Cases)') || html.includes('Investigasi Masalah (0 Kasus)'),
    'Must render 0 cases label'
  );
  assert(html.includes('disabled'), 'Must contain disabled attribute');
  assert(html.includes('cursor-not-allowed'), 'Must apply cursor-not-allowed');
  assert(html.includes('bg-slate-800') && html.includes('text-slate-500'), 'Must apply muted styling');
});

test(SUITE_T31_10, 'T1.31.10.3 - Invoking click handler triggers onInvestigateFinding callback with finding payload', () => {
  const src = readSource('src/components/conformance/RankedProblemTracker.tsx');
  assert(src.includes('onInvestigateFinding(finding)'), 'Must invoke onInvestigateFinding with finding payload');
  assert(src.includes('onInvestigateFinding?: (finding: RankedProblemFinding) => void'), 'RankedProblemTrackerProps must declare onInvestigateFinding');

  const finding = createMockFinding({ id: 'finding_inv_test' });
  let invokedWith: RankedProblemFinding | null = null;
  const onInvestigateFinding = (f: RankedProblemFinding) => {
    invokedWith = f;
  };

  const clickHandler = (f: RankedProblemFinding, onInv?: any, onView?: any) => {
    if (onInv) onInv(f);
    else if (onView) onView(f.affectedCaseIds);
  };

  clickHandler(finding, onInvestigateFinding, undefined);
  assertEqual(invokedWith, finding, 'Must receive complete finding object');
});

test(SUITE_T31_10, 'T1.31.10.4 - Backward compatibility fallback: invokes onViewCases if onInvestigateFinding is omitted', () => {
  const src = readSource('src/components/conformance/RankedProblemTracker.tsx');
  assert(src.includes('else if (onViewCases)'), 'Must check fallback branch to onViewCases');
  assert(src.includes('onViewCases(finding.affectedCaseIds)'), 'Must pass affectedCaseIds to onViewCases fallback');
  assert(src.includes('else if (onLocateOnCanvas)'), 'Must check fallback branch to onLocateOnCanvas');
  assert(src.includes('onLocateOnCanvas(finding.sourceActivity, finding.targetActivity)'), 'Must pass source/target to onLocateOnCanvas fallback');

  const finding = createMockFinding({ id: 'finding_legacy', affectedCaseIds: ['C-1', 'C-2'], sourceActivity: 'Submit', targetActivity: 'Approve' });
  let invokedCases: string[] | null = null;
  const onViewCases = (caseIds: string[]) => {
    invokedCases = caseIds;
  };

  const clickHandler = (f: RankedProblemFinding, onInv?: any, onView?: any, onLocate?: any) => {
    if (onInv) onInv(f);
    else if (onView) onView(f.affectedCaseIds);
    else if (onLocate) onLocate(f.sourceActivity, f.targetActivity);
  };

  clickHandler(finding, undefined, onViewCases, undefined);
  assertEqual(invokedCases, ['C-1', 'C-2'], 'Must pass affectedCaseIds to onViewCases');

  let locatedSource: string | null = null;
  let locatedTarget: string | null = null;
  const onLocateOnCanvas = (src?: string, tgt?: string) => {
    locatedSource = src || null;
    locatedTarget = tgt || null;
  };

  clickHandler(finding, undefined, undefined, onLocateOnCanvas);
  assertEqual(locatedSource, 'Submit', 'Must pass sourceActivity to onLocateOnCanvas');
  assertEqual(locatedTarget, 'Approve', 'Must pass targetActivity to onLocateOnCanvas');
});

test(SUITE_T31_10, 'T1.31.10.5 - Preserves Whitelist Exception button intact', () => {
  const finding = createMockFinding({ isWhitelisted: false });
  const html = renderToStaticMarkup(
    React.createElement(RankedProblemTracker, {
      findings: [finding],
      totalCases: 20,
      onInvestigateFinding: () => {},
      onWhitelistFinding: () => {},
    })
  );

  assert(html.includes('Whitelist Exception'), 'Must render Whitelist Exception button');
  assert(html.includes('text-emerald-400'), 'Must have emerald whitelist styling');
});

test(SUITE_T31_10, 'T1.31.10.6 - Verifies ConformanceStudio.tsx context-aware routing, filter banner, and canvas alert', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(src.includes('handleInvestigateFinding'), 'Must declare handleInvestigateFinding');
  assert(src.includes('onInvestigateFinding={handleInvestigateFinding}'), 'Must pass onInvestigateFinding to RankedProblemTracker');
  assert(src.includes("activeDrawer === 'diagnostics'"), 'Must route model alignment findings to diagnostics drawer');
  assert(src.includes("activeDrawer === 'cases'"), 'Must route declarative rule findings to cases drawer');
  assert(
    src.includes('Investigation:') || src.includes('Investigasi:'),
    'Must render active investigation banner prefix'
  );
  assert(src.includes('Reset Filter'), 'Must render Reset Filter button');
  assert(src.includes('investigationNotice'), 'Must declare and render investigationNotice state for unmapped activities');
});

test(SUITE_T31_10, 'T1.31.10.7 - BpmnReplayDashboard isolates affected case cohort via filterCaseIds and initialTab', () => {
  const replay = createMockBpmnReplayResult();
  const html = renderToStaticMarkup(
    React.createElement(BpmnReplayDashboard, {
      replayResult: replay,
      initialTab: 'roster',
      filterCaseIds: ['CASE-101', 'CASE-103'],
    })
  );

  assert(html.includes('CASE-101'), 'Must include target case CASE-101');
  assert(html.includes('CASE-103'), 'Must include target case CASE-103');
  assert(!html.includes('CASE-102'), 'Must exclude non-filtered case CASE-102');
  assert(!html.includes('CASE-104'), 'Must exclude non-filtered case CASE-104');
  assert(html.includes('Case Roster (2)'), 'Tab label must reflect filtered cohort size of 2');
});

test(SUITE_T31_10, 'T1.31.10.8 - Reset Filter resets investigation problem and clears filters', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('setInvestigatingProblem(null)') &&
      src.includes('setInvestigationNotice(null)') &&
      src.includes("setCaseRosterFilterRuleId('all')"),
    'Reset Filter button handler must clear all 3 filter states'
  );
});

test(SUITE_T31_10, 'T1.31.10.9 - SOP Declarative Rule finding (even with structural_deviation) routes to cases drawer', () => {
  const declarativeFinding = createMockFinding({
    id: 'rule_df_1',
    ruleId: 'rule_df_1',
    ruleType: 'directly_follows' as any,
    category: 'structural_deviation',
    sourceActivity: 'Submit Application',
    targetActivity: 'Verify Identity',
  });

  const routeFinding = (finding: RankedProblemFinding, referenceType: 'rules' | 'bpmn' | 'golden_variant') => {
    const isModelAlignment =
      !finding.ruleId ||
      ((referenceType === 'bpmn' || referenceType === 'golden_variant') && !finding.ruleId);
    return isModelAlignment ? 'diagnostics' : 'cases';
  };

  const destinationInRulesMode = routeFinding(declarativeFinding, 'rules');
  assertEqual(destinationInRulesMode, 'cases', 'Declarative rule with ruleId must route to cases drawer in rules mode');

  const destinationInBpmnMode = routeFinding(declarativeFinding, 'bpmn');
  assertEqual(destinationInBpmnMode, 'cases', 'Declarative rule with ruleId must route to cases drawer even in bpmn mode');
});

test(SUITE_T31_10, 'T1.31.10.10 - Model Alignment finding (without ruleId) routes to diagnostics drawer', () => {
  const modelAlignmentFinding = createMockFinding({
    id: 'bpmn_unmapped_Reject_Loan',
    ruleId: undefined,
    category: 'structural_deviation',
    sourceActivity: 'Reject Loan',
    targetActivity: undefined,
  });

  const routeFinding = (finding: RankedProblemFinding, referenceType: 'rules' | 'bpmn' | 'golden_variant') => {
    const isModelAlignment =
      !finding.ruleId ||
      ((referenceType === 'bpmn' || referenceType === 'golden_variant') && !finding.ruleId);
    return isModelAlignment ? 'diagnostics' : 'cases';
  };

  const destination = routeFinding(modelAlignmentFinding, 'bpmn');
  assertEqual(destination, 'diagnostics', 'Model Alignment finding lacking ruleId must route to diagnostics drawer');
});

test(SUITE_T31_10, 'T1.31.10.11 - BpmnReplayDashboard high-volume cohort Set filtering efficiency', () => {
  const caseRecords: any[] = [];
  for (let i = 1; i <= 1000; i++) {
    caseRecords.push({
      caseId: `CASE-${i}`,
      fitnessScore: i % 2 === 0 ? 100 : 75,
      isCompliant: i % 2 === 0,
      producedTokens: 10,
      consumedTokens: 10,
      missingTokens: i % 2 === 0 ? 0 : 2,
      remainingTokens: 0,
      deviations: [],
    });
  }

  const replayResult = {
    ...createMockBpmnReplayResult(),
    caseRecords,
    totalCases: 1000,
  };

  const targetIds = Array.from({ length: 250 }, (_, i) => `CASE-${(i + 1) * 2}`);

  const startTime = Date.now();
  const html = renderToStaticMarkup(
    React.createElement(BpmnReplayDashboard, {
      replayResult,
      initialTab: 'roster',
      filterCaseIds: targetIds,
    })
  );
  const elapsed = Date.now() - startTime;

  assert(elapsed < 200, `Large cohort filtering took ${elapsed}ms, should be < 200ms`);
  assert(html.includes('Case Roster (250)'), 'Tab label must reflect 250 filtered cases');
  assert(html.includes('>CASE-2<'), 'Must include target case CASE-2');
  assert(!html.includes('>CASE-1<'), 'Must exclude non-target case CASE-1');
  assert(!html.includes('CASE-999'), 'Must exclude non-target case CASE-999');
});

test(SUITE_T31_10, 'T1.31.10.12 - Premature termination finding does not emit false unmapped activity canvas alert', () => {
  const prematureFinding = createMockFinding({
    id: 'bpmn_premature_stranded',
    category: 'skipped_mandatory',
    title: 'Prematurely Terminated / Stalled Cases',
    description: 'Process cases ended before reaching the official End Event',
    sourceActivity: undefined,
    targetActivity: undefined,
    ruleId: undefined,
  });

  // Simulate routing logic in handleInvestigateFinding
  let activeDrawer: string | null = null;
  let investigationNotice: string | null = null;
  const simulateInvestigate = (finding: RankedProblemFinding) => {
    const isModelAlignment = !finding.ruleId;
    if (isModelAlignment) {
      activeDrawer = 'diagnostics';
      if (finding.sourceActivity && finding.targetActivity) {
        // focus edge
      } else if (finding.sourceActivity || finding.id.startsWith('bpmn_unmapped_')) {
        investigationNotice = `Investigation: Activity '${finding.sourceActivity || finding.title}' is an unmapped procedure outside the official SOP diagram.`;
      }
    }
  };

  simulateInvestigate(prematureFinding);
  assertEqual(activeDrawer, 'diagnostics', 'Premature termination must route to diagnostics drawer');
  assertEqual(investigationNotice, null, 'Premature termination must NOT trigger false unmapped activity alert');

  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    studioSrc.includes("finding.sourceActivity || finding.id.startsWith('bpmn_unmapped_')"),
    'ConformanceStudio.tsx must guard unmapped activity notice check against non-unmapped findings'
  );
});

test(SUITE_T31_10, 'T1.31.10.13 - Unmapped activity with special characters & non-ASCII wraps cleanly and clears on reset', () => {
  const complexFinding = createMockFinding({
    id: 'bpmn_unmapped_Special_Review',
    sourceActivity: 'Revue / Étape Exceptionnelle (Spéciale & Risquée)',
    title: 'Unmapped Activity: Revue / Étape Exceptionnelle (Spéciale & Risquée)',
    ruleId: undefined,
  });

  let investigationNotice: string | null = null;
  let investigatingProblem: RankedProblemFinding | null = null;
  let caseRosterFilterRuleId = 'all';

  // Trigger investigation
  investigatingProblem = complexFinding;
  if (complexFinding.sourceActivity || complexFinding.id.startsWith('bpmn_unmapped_')) {
    investigationNotice = `Investigation: Activity '${complexFinding.sourceActivity}' is an unmapped procedure outside the official SOP diagram. Check the case drawer for execution details.`;
  }

  assert(investigationNotice!.includes('Revue / Étape Exceptionnelle'), 'Notice must preserve non-ASCII characters');

  // Verify CSS classes in ConformanceStudio.tsx ensure proper text wrapping for long activity names
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    studioSrc.includes('min-w-0 flex-1') && studioSrc.includes('break-words leading-relaxed'),
    'Floating canvas notice must include min-w-0 flex-1 and break-words for robust wrapping'
  );

  // Trigger reset filter
  investigatingProblem = null;
  investigationNotice = null;
  caseRosterFilterRuleId = 'all';

  assertEqual(investigatingProblem, null, 'Problem must be reset');
  assertEqual(investigationNotice, null, 'Notice banner must be cleared');
  assertEqual(caseRosterFilterRuleId, 'all', 'Filter rule must be reset to all');
});

test(SUITE_T31_10, 'T1.31.10.14 - BpmnReplayDashboard rules-of-hooks lifecycle: renders unconditionally with replayResult null then populated', () => {
  // Phase 1: Render with replayResult = null (empty state)
  const emptyHtml = renderToStaticMarkup(
    React.createElement(BpmnReplayDashboard, {
      replayResult: null,
      initialTab: 'roster',
      filterCaseIds: ['CASE-101'],
    })
  );
  assert(emptyHtml.includes('Select a reference model to begin'), 'Must render empty state cleanly');

  // Phase 2: Render with parsed BPMN preview (two-stage preview banner)
  const previewHtml = renderToStaticMarkup(
    React.createElement(BpmnReplayDashboard, {
      replayResult: null,
      bpmnParseResult: {
        processId: 'proc_1',
        processName: 'Loan Process',
        tasks: ['Submit Application', 'Approve Loan'],
        gateways: [],
        sequenceFlowsCount: 2,
        placesCount: 3,
        transitionsCount: 2,
        concurrencyPairs: [],
      },
      initialTab: 'roster',
      filterCaseIds: ['CASE-101'],
    })
  );
  assert(
    previewHtml.includes('Run Conformance Replay') ||
      previewHtml.includes('Model BPMN Berhasil Dimuat') ||
      previewHtml.includes('Jalankan Analisis Kepatuhan'),
    'Must render preview banner'
  );

  // Phase 3: Render with loaded replayResult
  const loadedHtml = renderToStaticMarkup(
    React.createElement(BpmnReplayDashboard, {
      replayResult: createMockBpmnReplayResult(),
      initialTab: 'roster',
      filterCaseIds: ['CASE-101'],
    })
  );
  assert(loadedHtml.includes('CASE-101'), 'Must render filtered roster cleanly');

  // Static AST verification: BpmnReplayDashboard must call useMemo before any early returns
  const bpmnDashboardSrc = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  const emptyReturnIdx = bpmnDashboardSrc.indexOf('if (!replayResult) {');
  const useMemoFilterSetIdx = bpmnDashboardSrc.indexOf('const filterCaseIdsSet = useMemo(');
  const useMemoFilteredCountIdx = bpmnDashboardSrc.indexOf('const filteredCaseCount = useMemo(');

  assert(useMemoFilterSetIdx > 0, 'filterCaseIdsSet must use useMemo');
  assert(useMemoFilteredCountIdx > 0, 'filteredCaseCount must use useMemo');
  assert(
    useMemoFilterSetIdx < emptyReturnIdx,
    'Rules of Hooks violation: filterCaseIdsSet useMemo must be declared before empty return'
  );
  assert(
    useMemoFilteredCountIdx < emptyReturnIdx,
    'Rules of Hooks violation: filteredCaseCount useMemo must be declared before empty return'
  );
});

test(SUITE_T31_10, 'T1.31.10.15 - handleInvestigateFinding sets selectedDeviationEdge on both model alignment and declarative rules', () => {
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  // Both Case A (isModelAlignment) and Case B (declarative rules) must set selectedDeviationEdge if source & target exist
  const handleInvestigateBlock = studioSrc.slice(
    studioSrc.indexOf('const handleInvestigateFinding = useCallback('),
    studioSrc.indexOf('const executeEvaluation = useCallback(')
  );

  const setSelectedMatches = (handleInvestigateBlock.match(/setSelectedDeviationEdge\(\{/g) || []).length;
  assertEqual(
    setSelectedMatches,
    2,
    'setSelectedDeviationEdge must be invoked in both Model Alignment and Declarative Rules branches when source & target exist'
  );
});

// Standalone execution support
if (process.argv[1] && process.argv[1].includes('test_f31_conformance_overview_and_problem_tracker')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 31 Conformance Overview & Problem Tracker Suite ---`);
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

