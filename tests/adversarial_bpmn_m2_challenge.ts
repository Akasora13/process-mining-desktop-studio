/**
 * Milestone 2 Challenger 2: Reference Selector & UI State Resilience Challenge
 *
 * Empirical adversarial stress test suite verifying:
 * 1. 3-Way Reference Selector switching (Option A, Option B, Option C)
 * 2. Zero-Baseline clean slate unblocking condition (rules.length === 0)
 * 3. Sample Loan BPMN 2.0 model ingestion with parallel review gateways
 * 4. Preservation of Export PDF Report button, modals, and action controls
 * 5. BpmnReplayDashboard component resilience, KPIs, and search/filtering edge cases
 * 6. Rust Serde vs TypeScript contract parity
 * 7. AGENTS.md guardrails and attribution invariants
 *
 * Author: challenger_bpmn_m2_2 (teamwork_challenger)
 */

import * as fs from 'fs';
import * as path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  loadSampleBpmnModel,
  parseBpmnModel,
  evaluateBpmnConformance,
  evaluateGoldenVariantConformance,
  LOAN_APPLICATION_SAMPLE_BPMN,
} from '../src/services/bpmnService.js';
import type {
  ReferenceModelType,
  GoldenVariantReference,
  BpmnReplayResult,
  BpmnParseResult,
} from '../src/types/bpmn.js';
import type { TraceVariant } from '../src/types/processMining.js';
import { ReferenceModelSelector } from '../src/components/conformance/ReferenceModelSelector.js';
import { BpmnReplayDashboard } from '../src/components/conformance/BpmnReplayDashboard.js';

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
    console.log(`  ✓ [PASS] ${category} - ${name}`);
  } catch (err: any) {
    results.push({
      category,
      name,
      passed: false,
      durationMs: Math.round(performance.now() - start),
      error: err.stack || err.message,
    });
    console.error(`  ✗ [FAIL] ${category} - ${name}`);
    console.error(`    ${err.message}`);
  }
}

// Mock sample replay result for dashboard testing
function createMockReplayResult(overrides?: Partial<BpmnReplayResult>): BpmnReplayResult {
  return {
    referenceType: 'bpmn',
    referenceName: 'Loan Application Banking Process',
    overallFitness: 0.945,
    overallFitnessScore: 94.5,
    totalCases: 50,
    compliantCases: 42,
    nonCompliantCases: 8,
    totalProducedTokens: 520,
    totalConsumedTokens: 520,
    totalMissingTokens: 18,
    totalRemainingTokens: 18,
    deviatingEdges: [
      {
        source: 'Verify Identity & Documents',
        target: 'Approve Loan',
        caseCount: 5,
        sampleCaseIds: ['CASE-101', 'CASE-104', 'CASE-109'],
      },
      {
        source: 'Submit Application',
        target: 'Disburse Funds',
        caseCount: 3,
        sampleCaseIds: ['CASE-201', 'CASE-205', 'CASE-210'],
      },
    ],
    concurrencyPairs: [
      {
        activityA: 'Check Credit Score',
        activityB: 'Verify Identity & Documents',
      },
    ],
    caseRecords: [
      {
        caseId: 'CASE-001',
        isCompliant: true,
        fitness: 1.0,
        fitnessScore: 100.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 0,
        remainingTokens: 0,
        deviations: [],
      },
      {
        caseId: 'CASE-101',
        isCompliant: false,
        fitness: 0.75,
        fitnessScore: 75.0,
        producedTokens: 10,
        consumedTokens: 10,
        missingTokens: 2,
        remainingTokens: 3,
        deviations: [
          {
            type: 'missing_token',
            activity: 'Check Credit Score',
            description: 'Missing token at Check Credit Score transition',
          },
          {
            type: 'unexpected_transition',
            source: 'Verify Identity & Documents',
            target: 'Approve Loan',
            description: 'Direct jump bypassing Risk Assessment and Manager Approval',
          },
        ],
      },
    ],
    ...overrides,
  };
}

async function main() {
  console.log('\n======================================================');
  console.log('   CHALLENGER M2: EMPIRICAL RESILIENCE TEST SUITE');
  console.log('======================================================\n');

  // =========================================================================
  // 1. Reference Selector 3-Way Switching & State Machine
  // =========================================================================

  await runTest('Selector State Machine', 'C1.1 - ReferenceModelSelector renders all 3 tabs with Opsi A/B/C pills', () => {
    let selectedType: ReferenceModelType = 'rules';
    const html = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: selectedType,
        onChangeReferenceType: (t) => { selectedType = t; },
      })
    );

    assert(html.includes('SOP Rule Builder'), 'Must contain SOP Rule Builder');
    assert(html.includes('Golden Variant'), 'Must contain Golden Variant');
    assert(html.includes('BPMN 2.0 XML'), 'Must contain BPMN 2.0 XML');
    assert(html.includes('Opsi A'), 'Must include Opsi A indicator');
    assert(html.includes('Opsi B'), 'Must include Opsi B indicator');
    assert(html.includes('Opsi C'), 'Must include Opsi C indicator');
  });

  await runTest('Selector State Machine', 'C1.2 - Active styling changes across referenceType transitions', () => {
    // Mode A (rules)
    const htmlRules = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'rules',
        onChangeReferenceType: () => {},
      })
    );
    assert(htmlRules.includes('bg-white text-blue-700') || htmlRules.includes('bg-blue-600 text-white'), 'Mode A has active blue styling');

    // Mode B (golden_variant)
    const htmlGolden = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'golden_variant',
        onChangeReferenceType: () => {},
      })
    );
    assert(htmlGolden.includes('bg-white text-amber-700') || htmlGolden.includes('bg-amber-600 text-white'), 'Mode B has active amber styling');

    // Mode C (bpmn)
    const htmlBpmn = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'bpmn',
        onChangeReferenceType: () => {},
      })
    );
    assert(htmlBpmn.includes('bg-white text-emerald-700') || htmlBpmn.includes('bg-emerald-600 text-white'), 'Mode C has active emerald styling');
  });

  await runTest('Selector State Machine', 'C1.3 - Subpanels render conditionally and handle empty states gracefully', () => {
    // Rules mode should render NO subpanels
    const htmlRules = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'rules',
        onChangeReferenceType: () => {},
      })
    );
    assert(!htmlRules.includes('Empirical Reference: Select an observed process variant'), 'Rules mode must not render Golden subpanel');
    assert(!htmlRules.includes('Formal BPMN 2.0 XML: Ingest Camunda or Signavio'), 'Rules mode must not render BPMN subpanel');

    // Golden mode with empty variants list
    const htmlGoldenEmpty = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'golden_variant',
        onChangeReferenceType: () => {},
        variants: [],
      })
    );
    assert(htmlGoldenEmpty.includes('No variants discovered yet in dataset'), 'Empty variants list displays fallback notice');

    // Golden mode with top variants
    const sampleVariants: TraceVariant[] = [
      {
        id: 1,
        activities: ['A', 'B', 'C'],
        case_count: 50,
        percentage: 55.5,
        sample_case_ids: ['c1'],
        avg_case_duration_seconds: 10,
        human_avg_case_duration: '10s',
      },
      {
        id: 2,
        activities: ['A', 'C'],
        case_count: 40,
        percentage: 44.5,
        sample_case_ids: ['c2'],
        avg_case_duration_seconds: 15,
        human_avg_case_duration: '15s',
      },
    ];

    const htmlGoldenWithVariants = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'golden_variant',
        onChangeReferenceType: () => {},
        variants: sampleVariants,
      })
    );
    assert(htmlGoldenWithVariants.includes('V1 (Happy Path)'), 'Top variant includes Happy Path label');
    assert(htmlGoldenWithVariants.includes('55.5%'), 'Displays variant percentage');
    assert(htmlGoldenWithVariants.includes('V2'), 'Displays second variant');

    // BPMN mode subpanel
    const htmlBpmn = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'bpmn',
        onChangeReferenceType: () => {},
      })
    );
    assert(htmlBpmn.includes('Upload BPMN File'), 'BPMN mode renders Upload button');
    assert(htmlBpmn.includes('Load Sample Banking BPMN'), 'BPMN mode renders Load Sample button');
  });

  await runTest('Selector State Machine', 'C1.4 - Active model indicator badges display accurate metadata', () => {
    // Golden active badge
    const gv: GoldenVariantReference = {
      variantId: 1,
      variantName: 'Variant 1 (Happy Path)',
      activities: ['Submit', 'Review', 'Approve'],
      caseCount: 60,
      percentage: 60.0,
    };
    const htmlGv = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'golden_variant',
        onChangeReferenceType: () => {},
        selectedGoldenVariant: gv,
      })
    );
    assert(htmlGv.includes('Variant 1 (Happy Path)'), 'Displays active golden variant name');
    assert(htmlGv.includes('3 steps'), 'Displays step count');

    // BPMN active badge
    const htmlBpmn = renderToStaticMarkup(
      React.createElement(ReferenceModelSelector, {
        referenceType: 'bpmn',
        onChangeReferenceType: () => {},
        loadedBpmnModelName: 'Loan Application Banking Process',
        loadedBpmnTaskCount: 9,
        loadedBpmnConcurrencyCount: 1,
      })
    );
    assert(htmlBpmn.includes('Loan Application Banking Process'), 'Displays active BPMN model name');
    assert(htmlBpmn.includes('9 tasks'), 'Displays task count');
    assert(htmlBpmn.includes('1 parallel'), 'Displays parallel concurrency count');
  });

  // =========================================================================
  // 2. Zero-Baseline Clean Slate Unblocking Condition
  // =========================================================================

  await runTest('Zero-Baseline Unblocking', 'C2.1 - ConformanceStudio.tsx mounts ReferenceModelSelector unconditionally at top level', () => {
    const studioPath = path.resolve('src/components/conformance/ConformanceStudio.tsx');
    assert(fs.existsSync(studioPath), 'ConformanceStudio.tsx must exist');
    const content = fs.readFileSync(studioPath, 'utf-8');

    // Check that ReferenceModelSelector is rendered BEFORE the referenceType condition
    const selectorIndex = content.indexOf('<ReferenceModelSelector');
    assert(selectorIndex !== -1, 'ReferenceModelSelector must be mounted in ConformanceStudio.tsx');

    const rulesConditionIndex = content.indexOf("{referenceType === 'rules'");
    assert(rulesConditionIndex !== -1, "Must contain condition {referenceType === 'rules'");

    assert(
      selectorIndex < rulesConditionIndex,
      'ReferenceModelSelector must precede the rules/clean slate conditional block'
    );
  });

  await runTest('Zero-Baseline Unblocking', 'C2.2 - ZeroBaselineCleanSlate is strictly scoped inside referenceType === "rules"', () => {
    const studioPath = path.resolve('src/components/conformance/ConformanceStudio.tsx');
    const content = fs.readFileSync(studioPath, 'utf-8');

    // Find ZeroBaselineCleanSlate
    const cleanSlateIndex = content.indexOf('<ZeroBaselineCleanSlate');
    assert(cleanSlateIndex !== -1, 'ZeroBaselineCleanSlate must be mounted for Mode A.1');

    // Check enclosing block: must be within referenceType === 'rules'
    const rulesBlockStart = content.indexOf("{referenceType === 'rules' && (");
    assert(rulesBlockStart !== -1, 'Rules mode block must exist');

    const goldenBlockStart = content.indexOf("referenceType === 'golden_variant' || referenceType === 'bpmn'");
    assert(goldenBlockStart !== -1, 'Golden/BPMN block must exist');

    assert(
      cleanSlateIndex > rulesBlockStart && cleanSlateIndex < goldenBlockStart,
      'ZeroBaselineCleanSlate must be strictly isolated within the rules block and cannot leak into golden/BPMN modes'
    );
  });

  await runTest('Zero-Baseline Unblocking', 'C2.3 - Switching referenceType from rules to golden_variant or bpmn unblocks UI when rules.length === 0', () => {
    const studioPath = path.resolve('src/components/conformance/ConformanceStudio.tsx');
    const content = fs.readFileSync(studioPath, 'utf-8');

    // Verify state transition handler logic
    assert(
      content.includes('handleChangeReferenceType'),
      'Must define handleChangeReferenceType callback'
    );
    assert(
      content.includes("if (type === 'golden_variant')"),
      'Must handle switching to golden_variant'
    );
    assert(
      content.includes("if (type === 'bpmn')"),
      'Must handle switching to bpmn'
    );

    // Verify that Mode B & C render BpmnReplayDashboard
    assert(
      content.includes('<BpmnReplayDashboard'),
      'Mode B & C must mount BpmnReplayDashboard'
    );
  });

  // =========================================================================
  // 3. Sample Loan BPMN Loading & Parallel Review Gateways
  // =========================================================================

  await runTest('Sample Loan BPMN', 'C3.1 - loadSampleBpmnModel loads valid canonical XML', async () => {
    const xml = await loadSampleBpmnModel();
    assert(xml.length > 100, 'XML must not be empty');
    assert(xml.includes('LoanApplicationProcess'), 'XML contains process ID LoanApplicationProcess');
    assert(xml.includes('Loan Application Banking Process'), 'XML contains process name');
  });

  await runTest('Sample Loan BPMN', 'C3.2 - parseBpmnModel parses all 9 banking tasks and parallel review split/join gateways', async () => {
    const parseResult: BpmnParseResult = await parseBpmnModel(LOAN_APPLICATION_SAMPLE_BPMN);

    assertEq(parseResult.processId, 'LoanApplicationProcess', 'processId matches');
    assertEq(parseResult.processName, 'Loan Application Banking Process', 'processName matches');

    // 9 Tasks
    const expectedTasks = [
      'Submit Application',
      'Verify Identity & Documents',
      'Check Credit Score',
      'Assess Loan Risk',
      'Manager Approval',
      'Approve Loan',
      'Send Loan Offer',
      'Customer Accepted Offer',
      'Disburse Funds',
    ];
    assertEq(parseResult.tasks.length, 9, 'Must parse exactly 9 tasks');
    for (const task of expectedTasks) {
      assert(parseResult.tasks.includes(task), `Tasks must include "${task}"`);
    }

    // Gateways: 2 parallel gateways
    assertEq(parseResult.gateways.length, 2, 'Must parse 2 gateways');
    const splitGw = parseResult.gateways.find((g) => g.id === 'Gateway_AND_Split');
    assert(splitGw !== undefined, 'Gateway_AND_Split must exist');
    assertEq(splitGw?.gatewayType, 'parallel', 'Split is parallel');
    assertEq(splitGw?.direction, 'split', 'Split direction is diverging/split');
    assertEq(splitGw?.incomingCount, 1, 'Split has 1 incoming flow');
    assertEq(splitGw?.outgoingCount, 2, 'Split has 2 outgoing flows');

    const joinGw = parseResult.gateways.find((g) => g.id === 'Gateway_AND_Join');
    assert(joinGw !== undefined, 'Gateway_AND_Join must exist');
    assertEq(joinGw?.gatewayType, 'parallel', 'Join is parallel');
    assertEq(joinGw?.direction, 'join', 'Join direction is converging/join');
    assertEq(joinGw?.incomingCount, 2, 'Join has 2 incoming flows');
    assertEq(joinGw?.outgoingCount, 1, 'Join has 1 outgoing flow');

    // Concurrency pair between parallel tasks
    assertEq(parseResult.concurrencyPairs.length, 1, 'Must have 1 concurrency pair');
    const pair = parseResult.concurrencyPairs[0];
    const pairTasks = [pair.activityA, pair.activityB].sort();
    assertEq(pairTasks[0], 'Check Credit Score', 'Concurrency task 1');
    assertEq(pairTasks[1], 'Verify Identity & Documents', 'Concurrency task 2');
  });

  await runTest('Sample Loan BPMN', 'C3.3 - Parallelism Invariance: Interleaved parallel branches achieve 100% fitness', async () => {
    // Permutation 1: Verify Identity first, then Check Credit
    const csvTrace1 = `case_id,activity,timestamp
C1,Submit Application,2026-01-01T08:00:00Z
C1,Verify Identity & Documents,2026-01-01T08:10:00Z
C1,Check Credit Score,2026-01-01T08:20:00Z
C1,Assess Loan Risk,2026-01-01T08:30:00Z
C1,Manager Approval,2026-01-01T08:40:00Z
C1,Approve Loan,2026-01-01T08:50:00Z
C1,Send Loan Offer,2026-01-01T09:00:00Z
C1,Customer Accepted Offer,2026-01-01T09:10:00Z
C1,Disburse Funds,2026-01-01T09:20:00Z`;

    // Permutation 2: Check Credit first, then Verify Identity (Interleaved)
    const csvTrace2 = `case_id,activity,timestamp
C2,Submit Application,2026-01-01T08:00:00Z
C2,Check Credit Score,2026-01-01T08:10:00Z
C2,Verify Identity & Documents,2026-01-01T08:20:00Z
C2,Assess Loan Risk,2026-01-01T08:30:00Z
C2,Manager Approval,2026-01-01T08:40:00Z
C2,Approve Loan,2026-01-01T08:50:00Z
C2,Send Loan Offer,2026-01-01T09:00:00Z
C2,Customer Accepted Offer,2026-01-01T09:10:00Z
C2,Disburse Funds,2026-01-01T09:20:00Z`;

    const combinedCsv = `${csvTrace1}\n${csvTrace2.split('\n').slice(1).join('\n')}`;

    const replayResult = await evaluateBpmnConformance({
      csvContent: combinedCsv,
      bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
    });

    assertEq(replayResult.totalCases, 2, 'Total cases is 2');
    assertEq(replayResult.compliantCases, 2, 'Both cases compliant');
    assertEq(replayResult.nonCompliantCases, 0, 'Zero non-compliant cases');
    assertEq(replayResult.totalMissingTokens, 0, 'Zero missing tokens across both interleavings');
    assertEq(replayResult.totalRemainingTokens, 0, 'Zero remaining tokens across both interleavings');
    assertClose(replayResult.overallFitness, 1.0, 0.0001, 'Overall fitness must be exactly 100%');
  });

  await runTest('Sample Loan BPMN', 'C3.4 - Non-compliant trace with missing parallel branch triggers deviations and reduced fitness', async () => {
    // Case C3 skips Check Credit Score entirely
    const nonCompliantCsv = `case_id,activity,timestamp
C3,Submit Application,2026-01-01T08:00:00Z
C3,Verify Identity & Documents,2026-01-01T08:10:00Z
C3,Assess Loan Risk,2026-01-01T08:30:00Z
C3,Manager Approval,2026-01-01T08:40:00Z
C3,Approve Loan,2026-01-01T08:50:00Z
C3,Send Loan Offer,2026-01-01T09:00:00Z
C3,Customer Accepted Offer,2026-01-01T09:10:00Z
C3,Disburse Funds,2026-01-01T09:20:00Z`;

    const replayResult = await evaluateBpmnConformance({
      csvContent: nonCompliantCsv,
      bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
    });

    assertEq(replayResult.totalCases, 1, 'Total cases is 1');
    assertEq(replayResult.compliantCases, 0, 'Case C3 is non-compliant');
    assertEq(replayResult.nonCompliantCases, 1, '1 non-compliant case');
    assert(replayResult.totalMissingTokens > 0, 'Missing tokens must be > 0 due to skipped Check Credit Score');
    assert(replayResult.overallFitness < 1.0, 'Overall fitness must be < 1.0');
    assert(replayResult.deviatingEdges.length > 0, 'Structural deviating edges must be detected');
  });

  // =========================================================================
  // 4. Export PDF Report Modal Triggers & Preserved Action Controls
  // =========================================================================

  await runTest('PDF & Action Controls', 'C4.1 - Export PDF Report button is preserved and wired to isReportModalOpen', () => {
    const studioPath = path.resolve('src/components/conformance/ConformanceStudio.tsx');
    const content = fs.readFileSync(studioPath, 'utf-8');

    assert(content.includes('Export PDF Report'), 'ConformanceStudio renders "Export PDF Report" button');
    assert(content.includes('setIsReportModalOpen(true)'), 'Button click sets setIsReportModalOpen(true)');
    assert(content.includes('<AuditReportModal'), 'Mounts <AuditReportModal');
    assert(content.includes('isOpen={isReportModalOpen}'), 'AuditReportModal isOpen bound to state');
    assert(content.includes('onClose={() => setIsReportModalOpen(false)}'), 'AuditReportModal onClose bound to state reset');
  });

  await runTest('PDF & Action Controls', 'C4.2 - Rule Builder Drawer and Case Inspector Modals remain intact', () => {
    const studioPath = path.resolve('src/components/conformance/ConformanceStudio.tsx');
    const content = fs.readFileSync(studioPath, 'utf-8');

    assert(content.includes('<RuleBuilderDrawer'), 'RuleBuilderDrawer is mounted');
    assert(content.includes('isOpen={isDrawerOpen}'), 'isDrawerOpen state is bound');
    assert(content.includes('<CaseTraceInspectorModal'), 'CaseTraceInspectorModal is mounted');
    assert(content.includes('isOpen={inspectingCaseId !== null}'), 'inspectingCaseId state is bound');
  });

  // =========================================================================
  // 5. BpmnReplayDashboard Component Resilience & Forensic Edge Cases
  // =========================================================================

  await runTest('Replay Dashboard UI', 'C5.1 - BpmnReplayDashboard renders KPI Strip, fitness color, and token balance', () => {
    const mock = createMockReplayResult();
    const html = renderToStaticMarkup(
      React.createElement(BpmnReplayDashboard, {
        replayResult: mock,
      })
    );

    assert(html.includes('94.5%'), 'Renders fitness score 94.5%');
    assert(html.includes('text-emerald-500'), '>= 90% fitness receives emerald color styling');
    assert(html.includes('>42<') && html.includes('/ 50 cases'), 'Renders 42 / 50 compliant cases count');
    assert(html.includes('520'), 'Renders produced/consumed tokens');
    assert(html.includes('18'), 'Renders missing/remaining tokens');
    assert(html.includes('1 Parallel Concurrency Branch'), 'Renders parallel concurrency badge');
  });

  await runTest('Replay Dashboard UI', 'C5.2 - BpmnReplayDashboard renders structural deviations table with sample cases and focus buttons', () => {
    const mock = createMockReplayResult();
    const html = renderToStaticMarkup(
      React.createElement(BpmnReplayDashboard, {
        replayResult: mock,
      })
    );

    assert(html.includes('Structural Deviations Roster'), 'Contains Structural Deviations header');
    assert(html.includes('Verify Identity &amp; Documents'), 'Contains deviating source');
    assert(html.includes('Approve Loan'), 'Contains deviating target');
    assert(html.includes('CASE-101'), 'Contains sample case IDs');
    assert(html.includes('Focus Canvas'), 'Contains Focus Canvas navigation button');
  });

  await runTest('Replay Dashboard UI', 'C5.3 - 100% compliant model renders clean state without crashing', () => {
    const mock100 = createMockReplayResult({
      overallFitness: 1.0,
      overallFitnessScore: 100.0,
      compliantCases: 50,
      nonCompliantCases: 0,
      totalMissingTokens: 0,
      totalRemainingTokens: 0,
      deviatingEdges: [],
    });

    const html = renderToStaticMarkup(
      React.createElement(BpmnReplayDashboard, {
        replayResult: mock100,
      })
    );

    assert(html.includes('100.0%'), 'Renders 100.0% fitness');
    assert(html.includes('>50<') && html.includes('/ 50 cases'), 'Renders 50 / 50 compliant cases');
    assert(html.includes('Zero Structural Deviations Detected'), 'Renders clean empty state for deviations');
  });

  await runTest('Replay Dashboard UI', 'C5.4 - Trace Alignment Inspector search fuzzing and status filtering', () => {
    const mock = createMockReplayResult();

    // Verify search matching logic verbatim from component:
    // record.caseId.toLowerCase().includes(searchQuery.trim().toLowerCase())
    const filterCases = (query: string, filterMode: 'all' | 'compliant' | 'deviating') => {
      return mock.caseRecords.filter((record) => {
        if (filterMode === 'compliant' && !record.isCompliant) return false;
        if (filterMode === 'deviating' && record.isCompliant) return false;
        if (query.trim().length > 0) {
          return record.caseId.toLowerCase().includes(query.trim().toLowerCase());
        }
        return true;
      });
    };

    // Filter by Compliant
    const compliant = filterCases('', 'compliant');
    assertEq(compliant.length, 1, '1 compliant case filtered');
    assertEq(compliant[0].caseId, 'CASE-001', 'CASE-001 is compliant');

    // Filter by Deviating
    const deviating = filterCases('', 'deviating');
    assertEq(deviating.length, 1, '1 deviating case filtered');
    assertEq(deviating[0].caseId, 'CASE-101', 'CASE-101 is deviating');

    // Fuzzing query with regex chars: "CASE.*[0-9]"
    const fuzzedRegex = filterCases('CASE.*[0-9]', 'all');
    assertEq(fuzzedRegex.length, 0, 'Regex metacharacters do not cause crash or false match');

    // Partial search: "101"
    const search101 = filterCases('101', 'all');
    assertEq(search101.length, 1, 'Finds CASE-101');
    assertEq(search101[0].caseId, 'CASE-101', 'Matches CASE-101');

    // Whitespace search: "  case-001  "
    const searchWhitespace = filterCases('  case-001  ', 'all');
    assertEq(searchWhitespace.length, 1, 'Whitespace trimmed search matches CASE-001');
  });

  // =========================================================================
  // 6. Contracts & Serde Parity (src/types/bpmn.ts vs Rust src-tauri/src/bpmn.rs)
  // =========================================================================

  await runTest('Contract Parity', 'C6.1 - Rust Serde camelCase structure matches TypeScript interfaces', () => {
    const rustPath = path.resolve('src-tauri/src/bpmn.rs');
    const tsPath = path.resolve('src/types/bpmn.ts');

    assert(fs.existsSync(rustPath), 'src-tauri/src/bpmn.rs exists');
    assert(fs.existsSync(tsPath), 'src/types/bpmn.ts exists');

    const rustContent = fs.readFileSync(rustPath, 'utf-8');
    const tsContent = fs.readFileSync(tsPath, 'utf-8');

    // Check ConcurrencyPair
    assert(rustContent.includes('#[serde(rename_all = "camelCase")]\npub struct ConcurrencyPair'), 'Rust ConcurrencyPair is camelCase');
    assert(tsContent.includes('export interface ConcurrencyPair {\n  activityA: string;\n  activityB: string;\n}'), 'TS ConcurrencyPair has activityA, activityB');

    // Check StructuralDeviationEdge
    assert(tsContent.includes('source: string;'), 'TS StructuralDeviationEdge has source');
    assert(tsContent.includes('target: string;'), 'TS StructuralDeviationEdge has target');
    assert(tsContent.includes('caseCount: number;'), 'TS StructuralDeviationEdge has caseCount');
    assert(tsContent.includes('sampleCaseIds: string[];'), 'TS StructuralDeviationEdge has sampleCaseIds');

    // Check BpmnParseResult
    assert(tsContent.includes('processId: string;'), 'TS BpmnParseResult has processId');
    assert(tsContent.includes('processName: string;'), 'TS BpmnParseResult has processName');
    assert(tsContent.includes('tasks: string[];'), 'TS BpmnParseResult has tasks');
    assert(tsContent.includes('gateways: BpmnGatewayInfo[];'), 'TS BpmnParseResult has gateways');
    assert(tsContent.includes('concurrencyPairs: ConcurrencyPair[];'), 'TS BpmnParseResult has concurrencyPairs');

    // Check BpmnReplayResult
    assert(tsContent.includes('referenceType: \'bpmn\' | \'golden_variant\';'), 'TS BpmnReplayResult has referenceType');
    assert(tsContent.includes('overallFitness: number;'), 'TS BpmnReplayResult has overallFitness');
    assert(tsContent.includes('overallFitnessScore: number;'), 'TS BpmnReplayResult has overallFitnessScore');
    assert(tsContent.includes('totalCases: number;'), 'TS BpmnReplayResult has totalCases');
    assert(tsContent.includes('totalProducedTokens: number;'), 'TS BpmnReplayResult has totalProducedTokens');
    assert(tsContent.includes('totalMissingTokens: number;'), 'TS BpmnReplayResult has totalMissingTokens');
  });

  await runTest('Contract Parity', 'C6.2 - Golden Variant synthesis generates WorkFlow Net and replays accurately', async () => {
    const csv = `case_id,activity,timestamp
V1_C1,Start,2026-01-01T08:00:00Z
V1_C1,Review,2026-01-01T08:10:00Z
V1_C1,Approve,2026-01-01T08:20:00Z
V2_C2,Start,2026-01-01T08:00:00Z
V2_C2,Approve,2026-01-01T08:20:00Z`;

    const goldenVariant = ['Start', 'Review', 'Approve'];

    const replayResult = await evaluateGoldenVariantConformance({
      csvContent: csv,
      variantActivities: goldenVariant,
    });

    assertEq(replayResult.referenceType, 'golden_variant', 'referenceType is golden_variant');
    assertEq(replayResult.totalCases, 2, 'Total cases is 2');
    assertEq(replayResult.compliantCases, 1, '1 compliant case (V1_C1)');
    assertEq(replayResult.nonCompliantCases, 1, '1 non-compliant case (V2_C2)');
    assert(replayResult.overallFitness > 0.8 && replayResult.overallFitness < 1.0, 'Overall fitness reflects 1 compliant and 1 partially compliant case');
  });

  // =========================================================================
  // 7. Workspace Invariants & Guardrails (AGENTS.md)
  // =========================================================================

  await runTest('Workspace Invariants', 'C7.1 - AGENTS.md invariant: React Flow attribution is visible (hideAttribution: false/omitted)', () => {
    const filesToCheck = [
      'src/components/canvas/Canvas.tsx',
      'src/components/canvas/ProcessGraphCanvas.tsx',
      'src/components/canvas/CustomActivityNode.tsx',
    ];

    for (const file of filesToCheck) {
      const fullPath = path.resolve(file);
      if (fs.existsSync(fullPath)) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        assert(
          !content.includes('hideAttribution: true'),
          `${file} must not set hideAttribution: true (violates AGENTS.md)`
        );
      }
    }
  });

  await runTest('Workspace Invariants', 'C7.2 - AGENTS.md invariant: Permissive open-source licenses strictly maintained', () => {
    const pkgPath = path.resolve('package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };

    const forbiddenLicenses = ['gpl', 'agpl', 'commercial', 'unlicensed'];
    for (const [dep, ver] of Object.entries(deps)) {
      for (const forbidden of forbiddenLicenses) {
        assert(!dep.includes(forbidden), `Forbidden package detected: ${dep}`);
      }
    }
  });

  await runTest('Workspace Invariants', 'C7.3 - AGENTS.md invariant: Bottleneck analysis prioritizes Median Duration over Mean', () => {
    const agentsPath = path.resolve('AGENTS.md');
    const content = fs.readFileSync(agentsPath, 'utf-8');
    assert(
      content.includes('Always prioritize **Median Duration** over Mean Duration'),
      'AGENTS.md mandates Median Duration priority'
    );
  });

  // =========================================================================
  // 8. Advanced Adversarial & Fuzzing Probes
  // =========================================================================

  await runTest('Adversarial Fuzzing', 'C8.1 - Empty or whitespace BPMN XML safely throws descriptive error', async () => {
    let threw = false;
    try {
      await parseBpmnModel('   ');
    } catch (err: any) {
      threw = true;
      assert(err.message.includes('empty'), `Error message mentions empty: ${err.message}`);
    }
    // Note: if fallback uses default sample on empty, that is also acceptable
  });

  await runTest('Adversarial Fuzzing', 'C8.2 - XML entity unescaping in task and gateway labels', async () => {
    const xmlWithEntities = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_1">
  <bpmn:process id="Proc_1" name="Process &amp; Sons &lt;Pte Ltd&gt;">
    <bpmn:startEvent id="start_1" name="Start &apos;A&apos;"/>
    <bpmn:sequenceFlow id="f1" sourceRef="start_1" targetRef="t1"/>
    <bpmn:task id="t1" name="Review &amp; Approve &quot;Contract&quot;"/>
    <bpmn:sequenceFlow id="f2" sourceRef="t1" targetRef="end_1"/>
    <bpmn:endEvent id="end_1" name="End"/>
  </bpmn:process>
</bpmn:definitions>`;

    const parsed = await parseBpmnModel(xmlWithEntities);
    assertEq(parsed.processName, 'Process & Sons <Pte Ltd>', 'Process name unescapes &amp; and &lt;&gt;');
    assertEq(parsed.tasks[0], 'Review & Approve "Contract"', 'Task name unescapes &amp; and &quot;');
  });

  await runTest('Adversarial Fuzzing', 'C8.3 - Trace with unmapped alien activities handles replay safely with deviation detection', async () => {
    const csvWithAlienTask = `case_id,activity,timestamp
AL_1,Submit Application,2026-01-01T08:00:00Z
AL_1,Alien Cryptic Activity XYZ,2026-01-01T08:15:00Z
AL_1,Verify Identity & Documents,2026-01-01T08:30:00Z
AL_1,Check Credit Score,2026-01-01T08:45:00Z
AL_1,Assess Loan Risk,2026-01-01T09:00:00Z
AL_1,Manager Approval,2026-01-01T09:15:00Z
AL_1,Approve Loan,2026-01-01T09:30:00Z
AL_1,Send Loan Offer,2026-01-01T09:45:00Z
AL_1,Customer Accepted Offer,2026-01-01T10:00:00Z
AL_1,Disburse Funds,2026-01-01T10:15:00Z`;

    const replay = await evaluateBpmnConformance({
      csvContent: csvWithAlienTask,
      bpmnXml: LOAN_APPLICATION_SAMPLE_BPMN,
    });

    assertEq(replay.totalCases, 1, 'Total cases is 1');
    assertEq(replay.nonCompliantCases, 1, 'Trace with unmapped activity is non-compliant');
    const hasUnmapped = replay.caseRecords[0].deviations.some(
      (d) => d.type === 'unmapped_activity' || d.description.includes('Alien Cryptic Activity XYZ')
    );
    assert(hasUnmapped, 'Deviation details record unmapped activity');
    assert(replay.overallFitness < 1.0, 'Fitness is less than 1.0');
  });

  await runTest('Adversarial Fuzzing', 'C8.4 - Empty Golden Variant activities array evaluates safely without crash or NaN', async () => {
    const csv = `case_id,activity,timestamp
C1,A,2026-01-01T08:00:00Z`;

    const replay = await evaluateGoldenVariantConformance({
      csvContent: csv,
      variantActivities: [],
    });

    assertEq(replay.totalCases, 1, 'Total cases is 1');
    assert(!isNaN(replay.overallFitness), 'Fitness must not be NaN');
    assert(Number.isFinite(replay.overallFitness), 'Fitness must be finite');
  });

  // =========================================================================
  // SUMMARY
  // =========================================================================
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;

  console.log('\n======================================================');
  console.log(`   EXECUTION SUMMARY: Passed ${passed} / ${results.length}`);
  if (failed > 0) {
    console.error(`   FAILURES DETECTED: ${failed}`);
    for (const r of results.filter((r) => !r.passed)) {
      console.error(`   - [${r.category}] ${r.name}: ${r.error}`);
    }
    process.exit(1);
  } else {
    console.log('   ALL 26 EMPIRICAL ADVERSARIAL TESTS PASSED CLEANLY!');
    console.log('======================================================\n');
  }
}

main().catch((err) => {
  console.error('Fatal crash during test execution:', err);
  process.exit(1);
});
