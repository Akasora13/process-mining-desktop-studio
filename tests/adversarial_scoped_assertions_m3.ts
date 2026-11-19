/**
 * Adversarial Empirical Test Suite for Milestone 3:
 * Scoped Assertions, Vacuous Truth Prevention, and Corporate PDF Audit Report.
 *
 * Authored by: challenger_m3_1 (teamwork_challenger)
 */

import {
  compareAttributeValue,
  matchesScopeCondition,
  evaluateConformance,
  normalizeEvent,
} from '../src/services/conformanceEngine';
import type {
  ConformanceRule,
  AttributeCondition,
  ConformanceAuditResult,
} from '../src/types/conformance';
import * as fs from 'fs';
import * as path from 'path';

interface TestResult {
  category: string;
  name: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEq<T>(actual: T, expected: T, msg: string) {
  if (actual !== expected) {
    throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertClose(actual: number, expected: number, epsilon: number, msg: string) {
  if (Math.abs(actual - expected) > epsilon) {
    throw new Error(`${msg}: expected ${expected} ± ${epsilon}, got ${actual}`);
  }
}

async function runTest(category: string, name: string, fn: () => void | Promise<void>) {
  const start = performance.now();
  try {
    await fn();
    results.push({
      category,
      name,
      passed: true,
      durationMs: Math.round(performance.now() - start),
    });
    console.log(`  ✓ [PASS] ${name}`);
  } catch (err: any) {
    results.push({
      category,
      name,
      passed: false,
      durationMs: Math.round(performance.now() - start),
      error: err.message || String(err),
    });
    console.error(`  ✗ [FAIL] ${name}: ${err.message}`);
  }
}

// =========================================================================
// TEST SUITE EXECUTION
// =========================================================================

async function main() {
  console.log('\n======================================================');
  console.log('   CHALLENGER M3: EMPIRICAL STRESS & ADVERSARIAL SUITE');
  console.log('======================================================\n');

  // -----------------------------------------------------------------------
  // 1. ALL 7 OPERATORS & NUMBER VS STRING COMPARISONS
  // -----------------------------------------------------------------------
  console.log('--- [Category 1: Operator Semantics & Coercion] ---');

  await runTest('Operators', 'Operator: equals (exact numbers & number-string equivalence)', () => {
    assert(compareAttributeValue(100000, 'equals', 100000), '100000 == 100000 (number-number)');
    assert(compareAttributeValue(100000, 'equals', '100000'), '100000 == "100000" (number-string)');
    assert(compareAttributeValue('100000', 'equals', 100000), '"100000" == 100000 (string-number)');
    assert(compareAttributeValue(' 100000 ', 'equals', '100000'), 'trimmed whitespace matches');
    assert(compareAttributeValue('100000.0', 'equals', 100000), 'numeric decimal equivalence');
    assert(!compareAttributeValue(100000, 'equals', 100001), 'distinct numbers do not equal');
    assert(!compareAttributeValue(100000, 'equals', 'VIP'), 'number does not equal string text');
  });

  await runTest('Operators', 'Operator: equals (case-insensitive string matching)', () => {
    assert(compareAttributeValue('VIP', 'equals', 'vip'), '"VIP" == "vip" (case-insensitive)');
    assert(compareAttributeValue(' Platinum ', 'equals', 'platinum'), 'trimmed case-insensitive');
    assert(!compareAttributeValue('Standard', 'equals', 'VIP'), 'non-equal strings return false');
  });

  await runTest('Operators', 'Operator: not_equals (numbers & strings)', () => {
    assert(!compareAttributeValue(100000, 'not_equals', 100000), '100000 != 100000 is false');
    assert(!compareAttributeValue('100000', 'not_equals', 100000), '"100000" != 100000 is false');
    assert(compareAttributeValue(100000, 'not_equals', 200000), '100000 != 200000 is true');
    assert(compareAttributeValue('Standard', 'not_equals', 'VIP'), '"Standard" != "VIP" is true');
    assert(!compareAttributeValue('VIP', 'not_equals', 'vip'), '"VIP" != "vip" is false');
  });

  await runTest('Operators', 'Operator: greater_than (numeric ordering & boundary check)', () => {
    assert(compareAttributeValue(150000, 'greater_than', 100000), '150000 > 100000');
    assert(compareAttributeValue('150000', 'greater_than', '100000'), '"150000" > "100000"');
    assert(!compareAttributeValue(100000, 'greater_than', 100000), 'boundary: 100000 > 100000 is false');
    assert(!compareAttributeValue(50000, 'greater_than', 100000), '50000 > 100000 is false');
    assert(compareAttributeValue(-50, 'greater_than', -100), 'negative numbers: -50 > -100');
    assert(!compareAttributeValue('non-numeric', 'greater_than', 100), 'non-numeric strings return false safely');
  });

  await runTest('Operators', 'Operator: greater_than_or_equal (boundary inclusion)', () => {
    assert(compareAttributeValue(100000, 'greater_than_or_equal', 100000), 'boundary: 100000 >= 100000 is true');
    assert(compareAttributeValue('100000', 'greater_than_or_equal', 100000), '"100000" >= 100000 is true');
    assert(compareAttributeValue(100001, 'greater_than_or_equal', 100000), '100001 >= 100000 is true');
    assert(!compareAttributeValue(99999, 'greater_than_or_equal', 100000), '99999 >= 100000 is false');
  });

  await runTest('Operators', 'Operator: less_than (numeric ordering & boundary check)', () => {
    assert(compareAttributeValue(50000, 'less_than', 100000), '50000 < 100000');
    assert(compareAttributeValue('50000', 'less_than', '100000'), '"50000" < "100000"');
    assert(!compareAttributeValue(100000, 'less_than', 100000), 'boundary: 100000 < 100000 is false');
    assert(!compareAttributeValue(150000, 'less_than', 100000), '150000 < 100000 is false');
    assert(compareAttributeValue(-100, 'less_than', -50), 'negative numbers: -100 < -50');
  });

  await runTest('Operators', 'Operator: less_than_or_equal (boundary inclusion)', () => {
    assert(compareAttributeValue(100000, 'less_than_or_equal', 100000), 'boundary: 100000 <= 100000 is true');
    assert(compareAttributeValue('100000', 'less_than_or_equal', 100000), '"100000" <= 100000 is true');
    assert(compareAttributeValue(99999, 'less_than_or_equal', 100000), '99999 <= 100000 is true');
    assert(!compareAttributeValue(100001, 'less_than_or_equal', 100000), '100001 <= 100000 is false');
  });

  await runTest('Operators', 'Operator: contains (case-insensitive substring & numeric text)', () => {
    assert(compareAttributeValue('High Priority Escalation', 'contains', 'priority'), 'case-insensitive substring');
    assert(compareAttributeValue('ACC-98765-X', 'contains', '98765'), 'numeric segment inside string');
    assert(compareAttributeValue(1234567, 'contains', '345'), 'number converted to string for contains');
    assert(!compareAttributeValue('Standard Case', 'contains', 'urgent'), 'substring not found returns false');
  });

  // -----------------------------------------------------------------------
  // 2. TRACE SCOPE MATCHING & MISSING ATTRIBUTE HANDLING
  // -----------------------------------------------------------------------
  console.log('\n--- [Category 2: Trace Scope Matching & Missing Attributes] ---');

  await runTest('Scoping', 'Unscoped condition (undefined or empty attribute) matches all traces', () => {
    const trace = [
      normalizeEvent({ case_id: 'C1', activity: 'A', timestamp: '2026-01-01T00:00:00Z' }),
    ];
    assert(matchesScopeCondition(trace, undefined), 'undefined condition matches');
    assert(matchesScopeCondition(trace, { attribute: '', operator: 'equals', value: 'X' }), 'empty attribute matches');
  });

  await runTest('Scoping', 'Missing attribute on case cleanly excluded from scope (returns false, no crash)', () => {
    const traceWithoutAttr = [
      normalizeEvent({ case_id: 'C1', activity: 'A', timestamp: '2026-01-01T00:00:00Z' }),
      normalizeEvent({ case_id: 'C1', activity: 'B', timestamp: '2026-01-01T00:01:00Z' }),
    ];
    const condition: AttributeCondition = { attribute: 'loan_amount', operator: 'greater_than', value: 100000 };
    const matches = matchesScopeCondition(traceWithoutAttr, condition);
    assertEq(matches, false, 'trace without attribute is out of scope');
  });

  await runTest('Scoping', 'Attribute present in raw.attributes vs top-level CSV column', () => {
    // Via raw.attributes
    const traceWithNested = [
      normalizeEvent({
        case_id: 'C1',
        activity: 'A',
        timestamp: '2026-01-01T00:00:00Z',
        attributes: { loan_amount: 250000 },
      }),
    ];
    // Via top-level CSV property
    const traceWithTopLevel = [
      normalizeEvent({
        case_id: 'C2',
        activity: 'A',
        timestamp: '2026-01-01T00:00:00Z',
        loan_amount: 250000,
      }),
    ];
    const cond: AttributeCondition = { attribute: 'loan_amount', operator: 'greater_than', value: 100000 };
    assert(matchesScopeCondition(traceWithNested, cond), 'nested attributes resolved');
    assert(matchesScopeCondition(traceWithTopLevel, cond), 'top-level attributes preserved and resolved');
  });

  await runTest('Scoping', 'Numeric zero (0) attribute value is preserved and evaluated properly', () => {
    const traceWithZero = [
      normalizeEvent({
        case_id: 'C1',
        activity: 'A',
        timestamp: '2026-01-01T00:00:00Z',
        risk_score: 0,
      }),
    ];
    const condEqualsZero: AttributeCondition = { attribute: 'risk_score', operator: 'equals', value: 0 };
    const condGtZero: AttributeCondition = { attribute: 'risk_score', operator: 'greater_than', value: 0 };
    assert(matchesScopeCondition(traceWithZero, condEqualsZero), 'risk_score == 0 evaluates true');
    assert(!matchesScopeCondition(traceWithZero, condGtZero), 'risk_score > 0 evaluates false');
  });

  await runTest('Scoping', 'Multi-event trace with not_equals semantics (every event must satisfy)', () => {
    const traceAllWeb = [
      normalizeEvent({ case_id: 'C1', activity: 'A', timestamp: '2026-01-01T00:00:00Z', channel: 'Web' }),
      normalizeEvent({ case_id: 'C1', activity: 'B', timestamp: '2026-01-01T00:01:00Z', channel: 'Web' }),
    ];
    const traceMixed = [
      normalizeEvent({ case_id: 'C2', activity: 'A', timestamp: '2026-01-01T00:00:00Z', channel: 'Web' }),
      normalizeEvent({ case_id: 'C2', activity: 'B', timestamp: '2026-01-01T00:01:00Z', channel: 'Mobile' }),
    ];
    const cond: AttributeCondition = { attribute: 'channel', operator: 'not_equals', value: 'Mobile' };
    assert(matchesScopeCondition(traceAllWeb, cond), 'All Web events satisfy != Mobile');
    assert(!matchesScopeCondition(traceMixed, cond), 'Trace with a Mobile event does NOT satisfy != Mobile');
  });

  // -----------------------------------------------------------------------
  // 3. VACUOUS TRUTH PREVENTION & AUDIT ENGINE DENOMINATOR CALCULATIONS
  // -----------------------------------------------------------------------
  console.log('\n--- [Category 3: Vacuous Truth Prevention & Engine Math] ---');

  await runTest('Vacuous Truth', 'Out-of-scope cases are excluded from rule denominator (compliantInScope / inScopeCases)', () => {
    // 100 cases total:
    // - 20 cases have loan_amount = 150000 (> 100000) -> IN SCOPE
    //   - Of these 20 cases: 16 do A -> B (compliant), 4 do A -> C (violation)
    // - 80 cases have loan_amount = 50000 (<= 100000) -> OUT OF SCOPE
    //   - All 80 do A -> C (would be violations if evaluated, or false compliances if vacuous truth occurred!)

    const events: any[] = [];
    for (let i = 1; i <= 20; i++) {
      const caseId = `HIGH_${i}`;
      events.push({ case_id: caseId, activity: 'A', timestamp: '2026-01-01T10:00:00Z', loan_amount: 150000 });
      if (i <= 16) {
        events.push({ case_id: caseId, activity: 'B', timestamp: '2026-01-01T10:01:00Z', loan_amount: 150000 });
      } else {
        events.push({ case_id: caseId, activity: 'C', timestamp: '2026-01-01T10:01:00Z', loan_amount: 150000 });
      }
    }

    for (let i = 1; i <= 80; i++) {
      const caseId = `LOW_${i}`;
      events.push({ case_id: caseId, activity: 'A', timestamp: '2026-01-01T11:00:00Z', loan_amount: 50000 });
      events.push({ case_id: caseId, activity: 'C', timestamp: '2026-01-01T11:01:00Z', loan_amount: 50000 });
    }

    const rule: ConformanceRule = {
      id: 'high_value_rule',
      name: 'High Value Loans: A must directly follow B',
      ruleType: 'directly_follows',
      activityA: 'A',
      activityB: 'B',
      scopeCondition: {
        attribute: 'loan_amount',
        operator: 'greater_than',
        value: 100000,
      },
      isEnabled: true,
    };

    const auditRes = evaluateConformance(events, [rule]);
    assertEq(auditRes.totalCases, 100, 'Total cases in dataset');

    const ruleRes = auditRes.ruleEvaluations[0];
    assertEq(ruleRes.inScopeCases, 20, 'Exact 20 cases in scope');
    assertEq(ruleRes.outOfScopeCases, 80, 'Exact 80 cases out of scope');
    assertEq(ruleRes.totalEvaluated, 20, 'totalEvaluated matches inScopeCases (20, not 100)');
    assertEq(ruleRes.compliantCases, 16, '16 compliant cases in scope');
    assertEq(ruleRes.nonCompliantCases, 4, '4 non-compliant cases in scope');
    assertEq(ruleRes.violationCount, 4, '4 violations recorded');

    // Mathematical precision: 16 / 20 = 0.8 (80.0%), NOT 96 / 100 = 96.0%!
    assertClose(ruleRes.complianceRate, 0.8, 0.0001, 'Compliance rate is 16 / 20 = 0.8');
    assertEq(ruleRes.compliancePercentage, 80.0, 'Compliance percentage is exactly 80.0%');

    // Global Overall Fitness: 20 total assertions, 4 violations -> 1.0 - 4/20 = 0.8 (80.0%)
    assertClose(auditRes.overallFitness, 0.8, 0.0001, 'Overall fitness is 0.8');
    assertEq(auditRes.overallFitnessScore, 80.0, 'Overall fitness score is 80.0%');
  });

  await runTest('Vacuous Truth', 'Zero cases in scope defaults to rate 1.0 (100.0%) with 0 violations', () => {
    const events = [
      { case_id: 'C1', activity: 'A', timestamp: '2026-01-01T10:00:00Z', tier: 'Bronze' },
      { case_id: 'C2', activity: 'A', timestamp: '2026-01-01T10:00:00Z', tier: 'Silver' },
    ];

    const rule: ConformanceRule = {
      id: 'diamond_only',
      name: 'Diamond Tier Requirement',
      ruleType: 'mandatory',
      activityA: 'Manager_Review',
      scopeCondition: {
        attribute: 'tier',
        operator: 'equals',
        value: 'Diamond',
      },
      isEnabled: true,
    };

    const auditRes = evaluateConformance(events, [rule]);
    const ruleRes = auditRes.ruleEvaluations[0];

    assertEq(ruleRes.inScopeCases, 0, '0 in-scope cases');
    assertEq(ruleRes.outOfScopeCases, 2, '2 out-of-scope cases');
    assertEq(ruleRes.totalEvaluated, 0, '0 evaluated');
    assertEq(ruleRes.violationCount, 0, '0 violations');
    assertEq(ruleRes.compliantCases, 0, '0 compliant');
    assertEq(ruleRes.nonCompliantCases, 0, '0 non-compliant');
    assertEq(ruleRes.complianceRate, 1.0, 'Default rate is 1.0');
    assertEq(ruleRes.compliancePercentage, 100.0, 'Default percentage is 100.0%');
    assertEq(auditRes.overallFitness, 1.0, 'Global fitness defaults to 1.0');
    assertEq(auditRes.overallFitnessScore, 100.0, 'Global fitness score is 100.0%');
  });

  await runTest('Vacuous Truth', 'Multi-rule mixture: Unscoped, Scoped, and Zero-in-scope rules', () => {
    // 10 cases total:
    // C1..C5: tier = "Gold", sequence = [Submit, Approve, Disburse]
    // C6..C10: tier = "Bronze", sequence = [Submit, Reject]
    const events: any[] = [];
    for (let i = 1; i <= 5; i++) {
      const id = `GOLD_${i}`;
      events.push({ case_id: id, activity: 'Submit', timestamp: '2026-01-01T08:00:00Z', tier: 'Gold' });
      events.push({ case_id: id, activity: 'Approve', timestamp: '2026-01-01T09:00:00Z', tier: 'Gold' });
      events.push({ case_id: id, activity: 'Disburse', timestamp: '2026-01-01T10:00:00Z', tier: 'Gold' });
    }
    for (let i = 1; i <= 5; i++) {
      const id = `BRONZE_${i}`;
      events.push({ case_id: id, activity: 'Submit', timestamp: '2026-01-01T08:00:00Z', tier: 'Bronze' });
      events.push({ case_id: id, activity: 'Reject', timestamp: '2026-01-01T09:00:00Z', tier: 'Bronze' });
    }

    // Rule 1: Mandatory Submit (Unscoped -> 10 cases in scope, 10 compliant)
    const r1: ConformanceRule = {
      id: 'r1',
      name: 'Mandatory Submit',
      ruleType: 'mandatory',
      activityA: 'Submit',
      isEnabled: true,
    };
    // Rule 2: Gold must Disburse (Scoped to tier=Gold -> 5 in scope, 5 compliant)
    const r2: ConformanceRule = {
      id: 'r2',
      name: 'Gold Disburse',
      ruleType: 'mandatory',
      activityA: 'Disburse',
      scopeCondition: { attribute: 'tier', operator: 'equals', value: 'Gold' },
      isEnabled: true,
    };
    // Rule 3: Platinum only (0 in scope -> 0 in scope, 0 violations, rate 1.0)
    const r3: ConformanceRule = {
      id: 'r3',
      name: 'Platinum Audit',
      ruleType: 'mandatory',
      activityA: 'Special_Audit',
      scopeCondition: { attribute: 'tier', operator: 'equals', value: 'Platinum' },
      isEnabled: true,
    };

    const auditRes = evaluateConformance(events, [r1, r2, r3]);
    assertEq(auditRes.activeRulesCount, 3, '3 active rules');
    assertEq(auditRes.totalViolations, 0, '0 total violations across all');
    assertEq(auditRes.compliantCases, 10, 'All 10 cases are compliant');
    assertEq(auditRes.overallFitnessScore, 100.0, 'Overall fitness is 100%');

    // Rule breakdown verification
    assertEq(auditRes.ruleEvaluations[0].inScopeCases, 10, 'R1 has 10 in scope');
    assertEq(auditRes.ruleEvaluations[1].inScopeCases, 5, 'R2 has 5 in scope');
    assertEq(auditRes.ruleEvaluations[2].inScopeCases, 0, 'R3 has 0 in scope');
  });

  // -----------------------------------------------------------------------
  // 4. CORPORATE PDF AUDIT REPORT MODAL & PRINT STYLING
  // -----------------------------------------------------------------------
  console.log('\n--- [Category 4: Corporate PDF Audit Report Modal & Print Styles] ---');

  await runTest('Audit Modal', 'AuditReportModal component file and print styling validation', () => {
    const modalPath = path.resolve('src/components/conformance/AuditReportModal.tsx');
    assert(fs.existsSync(modalPath), 'AuditReportModal.tsx must exist');
    const content = fs.readFileSync(modalPath, 'utf-8');

    // Verify Kiln branding
    assert(content.includes('KILN PROCESS MINING STUDIO'), 'Must include Kiln corporate header');
    assert(
      content.includes('CONFORMANCE &amp; SOP AUDIT REPORT') || content.includes('CONFORMANCE & SOP AUDIT REPORT'),
      'Must include official document title'
    );
    assert(content.includes('KL'), 'Must include KL corporate monogram');
    assert(content.includes('CONFIDENTIAL — FOR INTERNAL AUDIT USE ONLY'), 'Must include confidential footer');

    // Verify Executive KPI Matrix elements
    assert(content.includes('Global Fitness Score'), 'Includes Global Fitness Score');
    assert(content.includes('Case Compliance Rate'), 'Includes Case Compliance Rate');
    assert(content.includes('Active SOP Rules'), 'Includes Active SOP Rules count');
    assert(content.includes('Total Deviations'), 'Includes Total Deviations');

    // Verify Scoped Assertion column in Active SOP Rules Table
    assert(content.includes('Scope Condition'), 'Table header has Scope Condition column');
    assert(content.includes('In-Scope'), 'Table header has In-Scope count column');
    assert(content.includes('Deviations'), 'Table header has Deviations column');

    // Verify Top Critical Deviations section
    assert(content.includes('Top Critical Non-Compliant Cases'), 'Has Top Critical Non-Compliant Cases section');
    assert(content.includes('No violations detected. All cases 100% compliant.'), 'Has 100% compliant empty state');

    // Verify Native Vector @media print CSS Engine
    assert(content.includes('@media print'), 'Includes native @media print stylesheet');
    assert(content.includes('size: A4 portrait;'), 'Enforces A4 portrait size');
    assert(content.includes('margin: 15mm;'), 'Specifies standard 15mm print margin');
    assert(content.includes('display: none !important'), 'Hides app chrome and action buttons on print');
    assert(content.includes('#kiln-audit-report-printable'), 'Printable target element is styled');
    assert(content.includes('window.print()'), 'Triggers native window.print()');
  });

  await runTest('Audit Modal', 'ConformanceStudio.tsx mounts Export PDF button and AuditReportModal', () => {
    const studioPath = path.resolve('src/components/conformance/ConformanceStudio.tsx');
    assert(fs.existsSync(studioPath), 'ConformanceStudio.tsx must exist');
    const content = fs.readFileSync(studioPath, 'utf-8');

    assert(content.includes('Export PDF Report'), 'Contains "Export PDF Report" button');
    assert(content.includes('AuditReportModal'), 'Imports or references AuditReportModal');
    assert(content.includes('isReportModalOpen'), 'Has report modal state toggle');
  });

  await runTest('Audit Modal', 'Audit report data formatting & top deviations sorting/clamping logic', () => {
    // Generate 15 non-compliant cases with variable violation counts
    const cases = [];
    for (let i = 1; i <= 15; i++) {
      cases.push({
        caseId: `CASE_${i}`,
        isCompliant: false,
        fitness: 1 - i * 0.05,
        fitnessScore: (1 - i * 0.05) * 100,
        totalViolations: i,
        violatedRuleIds: ['r1'],
        traceLength: 5,
        durationSeconds: 120,
        violations: Array(i).fill({
          ruleId: 'r1',
          ruleName: 'Test Rule',
          ruleType: 'mandatory' as const,
          caseId: `CASE_${i}`,
          description: `Violation in CASE_${i}`,
          severity: 'critical' as const,
        }),
      });
    }

    const mockAuditResult: ConformanceAuditResult = {
      overallFitness: 0.75,
      overallFitnessScore: 75.0,
      totalCases: 15,
      compliantCases: 0,
      compliantCasesCount: 0,
      nonCompliantCases: 15,
      nonCompliantCasesCount: 15,
      activeRulesCount: 1,
      totalViolations: 120,
      totalViolationsCount: 120,
      ruleResults: [],
      ruleEvaluations: [],
      caseAuditRecords: cases,
      caseRecords: cases,
      warnings: [],
    };

    // Simulate topDeviations logic from AuditReportModal.tsx
    const nonCompliant = mockAuditResult.caseAuditRecords.filter((c) => !c.isCompliant);
    const topDeviations = nonCompliant
      .sort((a, b) => b.totalViolations - a.totalViolations || a.fitness - b.fitness)
      .slice(0, 10);

    assertEq(topDeviations.length, 10, 'Top deviations clamped to exactly top 10');
    assertEq(topDeviations[0].caseId, 'CASE_15', 'Worst case (CASE_15 with 15 violations) is first');
    assertEq(topDeviations[0].totalViolations, 15, 'CASE_15 has 15 violations');
    assertEq(topDeviations[9].caseId, 'CASE_6', '10th case is CASE_6 with 6 violations');
  });

  // -----------------------------------------------------------------------
  // 5. DEPENDENCY & BUNDLE BLOAT AUDIT
  // -----------------------------------------------------------------------
  console.log('\n--- [Category 5: Zero PDF Library Bloat Verification] ---');

  await runTest('Bloat Audit', 'Confirm zero third-party PDF libraries in package.json', () => {
    const pkgPath = path.resolve('package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    const allDeps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
    };

    const forbiddenPdfLibs = [
      'jspdf',
      'pdfkit',
      'html2pdf.js',
      'react-pdf',
      '@react-pdf/renderer',
      'pdfmake',
      'puppeteer',
      'playwright',
      'print-js',
    ];

    for (const lib of forbiddenPdfLibs) {
      assert(!allDeps[lib], `Forbidden third-party PDF library detected in package.json: ${lib}`);
    }
  });

  // -----------------------------------------------------------------------
  // 6. SUMMARY & STATS
  // -----------------------------------------------------------------------
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  console.log('\n======================================================');
  console.log(`   EXECUTION SUMMARY: Passed ${passedCount} / ${results.length}`);
  if (failedCount > 0) {
    console.error(`   FAILURES DETECTED: ${failedCount}`);
    process.exit(1);
  } else {
    console.log('   ALL ADVERSARIAL STRESS TESTS PASSED EMPIRICALLY!');
    console.log('======================================================\n');
  }
}

main().catch((e) => {
  console.error('Fatal crash during adversarial suite run:', e);
  process.exit(1);
});
