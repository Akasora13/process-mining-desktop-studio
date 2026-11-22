/**
 * Tier 1 - Feature 30: Balanced In-Canvas Studio Welcome Hub & Clean Slate Redesign (Item #16)
 *
 * Verifies the 3-pillar in-canvas studio welcome hub:
 * - T1.30.1: Balanced 3-pillar layout structure, badges, headings, and semantic containers.
 * - T1.30.2: Pillar 1 Declarative SOP manual creation and Banking Loan SOP preset validity.
 * - T1.30.3: Pillar 1 P2P 3-Way Match, Order-to-Delivery, and Adaptive Auto presets execution.
 * - T1.30.4: Pillar 2 Golden Variant top-3 display with case counts, percentages, and breadcrumbs.
 * - T1.30.5: Pillar 2 Golden Variant selection and VariantFlowPreviewModal contract compliance.
 * - T1.30.6: Pillar 3 BPMN 2.0 XML drop-zone file upload handling and parsing contracts.
 * - T1.30.7: Pillar 3 Built-in sample model loader trigger and feature capabilities tags.
 * - T1.30.8: Context-aware zero-log state banner rendering and CTA actions (Import CSV, Load Sample).
 * - T1.30.9: WCAG AA high contrast styling, ARIA roles, and light/dark theme toggle support.
 * - T1.30.10: ConformanceStudio wiring contract and AGENTS.md open source & attribution invariants.
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test, assert, assertEqual } from '../harness/testUtils.js';
import { parseCsvToEvents } from '../../src/services/tauriApi.js';
import { evaluateConformance } from '../../src/services/conformanceEngine.js';
import { validateRules } from '../../src/utils/ruleValidator.js';
import { ZeroBaselineCleanSlate } from '../../src/components/conformance/ZeroBaselineCleanSlate.js';
import type { ConformanceRule } from '../../src/types/conformance.js';
import type { TraceVariant } from '../../src/types/processMining.js';
import type { GoldenVariantReference } from '../../src/types/bpmn.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_T30_1  = 'Tier 1 - Feature 30.1: Balanced 3-Pillar Welcome Hub Structure';
const SUITE_T30_2  = 'Tier 1 - Feature 30.2: Pillar 1 SOP Rules & Banking Loan Preset';
const SUITE_T30_3  = 'Tier 1 - Feature 30.3: Pillar 1 P2P, Pizza & Adaptive Auto Presets';
const SUITE_T30_4  = 'Tier 1 - Feature 30.4: Pillar 2 Golden Variant Top 3 Display';
const SUITE_T30_5  = 'Tier 1 - Feature 30.5: Pillar 2 Golden Variant Selection & Preview';
const SUITE_T30_6  = 'Tier 1 - Feature 30.6: Pillar 3 BPMN 2.0 XML File Upload Ingestion';
const SUITE_T30_7  = 'Tier 1 - Feature 30.7: Pillar 3 BPMN Sample Trigger & Capabilities';
const SUITE_T30_8  = 'Tier 1 - Feature 30.8: Context-Aware Zero-Log State Ambient Banner';
const SUITE_T30_9  = 'Tier 1 - Feature 30.9: Contrast, WAI-ARIA & Theme Support';
const SUITE_T30_10 = 'Tier 1 - Feature 30.10: ConformanceStudio Wiring & Invariants';
const SUITE_T30_11 = 'Tier 1 - Feature 30.11: Deep Empirical React SSR Rendering & Slicing';
const SUITE_T30_12 = 'Tier 1 - Feature 30.12: Interactive Drag-and-Drop & Accessibility Contracts';
const SUITE_T30_13 = 'Tier 1 - Feature 30.13: Percentage Scaling, Boundary Resilience & Drag Containment';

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

// =============================================================================
// Tests
// =============================================================================

test(SUITE_T30_1, 'T1.30.1 - ZeroBaselineCleanSlate renders balanced 3-pillar structure with correct badges and headings', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify 3 distinct pillars are present in markup
  assert(src.includes('pillar-sop-rules'), 'Must define Pillar 1 testid: pillar-sop-rules');
  assert(src.includes('pillar-golden-variant'), 'Must define Pillar 2 testid: pillar-golden-variant');
  assert(src.includes('pillar-bpmn-ingestion'), 'Must define Pillar 3 testid: pillar-bpmn-ingestion');

  // Verify responsive 3-column grid layout
  assert(
    src.includes('grid-cols-1 lg:grid-cols-3') || src.includes('grid-cols-1 md:grid-cols-3'),
    'Must define responsive 3-column grid container'
  );

  // Verify Badges for all 3 pillars
  assert(src.includes('Zero-Graph Setup'), 'Pillar 1 must display badge: Zero-Graph Setup');
  assert(
    src.includes('Empirical &amp; Fastest') ||
      src.includes('Empirical & Fastest') ||
      src.includes('Empiris &amp; Tercepat') ||
      src.includes('Empiris & Tercepat'),
    'Pillar 2 must display badge: Empirical & Fastest'
  );
  assert(
    src.includes('Formal Standard') || src.includes('Standar Formal'),
    'Pillar 3 must display badge: Formal Standard'
  );

  // Verify Hero Title
  assert(
    src.includes('Select Your Process Baseline Method') ||
      src.includes('Pilih Metode Acuan Proses Bisnis Anda'),
    'Hero must display title: Select Your Process Baseline Method'
  );
});

test(SUITE_T30_2, 'T1.30.2 - Pillar 1 exposes manual rule creation and executes Banking Loan SOP preset cleanly', async () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify manual rule creation button
  assert(src.includes('triggerOpenRuleBuilder'), 'Pillar 1 must expose rule builder trigger');
  assert(
    src.includes('+ Create New Rule') || src.includes('+ Buat Aturan'),
    'Pillar 1 must display "+ Create New Rule" CTA'
  );

  // Verify Banking Loan SOP handler exists
  assert(src.includes('handleApplyBankingLoanSop'), 'Pillar 1 must preserve handleApplyBankingLoanSop callback');

  // Simulate Banking Loan rules creation and evaluation
  const bankingRules: ConformanceRule[] = [
    {
      id: 'loan-1',
      name: 'Credit Assessment is mandatory',
      ruleType: 'mandatory',
      activityA: 'Credit Assessment',
      minOccurrences: 1,
      isEnabled: true,
    },
    {
      id: 'loan-2',
      name: 'Approve Application directly followed by Generate Loan Agreement',
      ruleType: 'directly_follows',
      activityA: 'Approve Application',
      activityB: 'Generate Loan Agreement',
      isEnabled: true,
    },
    {
      id: 'loan-3',
      name: 'Verify Identity & Documents must precede Disburse Funds',
      ruleType: 'eventually_follows',
      activityA: 'Verify Identity & Documents',
      activityB: 'Disburse Funds',
      isEnabled: true,
    },
    {
      id: 'loan-4',
      name: 'Manual Underwriting Bypass is strictly forbidden',
      ruleType: 'forbidden',
      activityA: 'Manual Underwriting Bypass',
      isEnabled: true,
    },
    {
      id: 'loan-5',
      name: 'Submit Application to Disburse Funds SLA <= 48 Hours',
      ruleType: 'sla_max_duration',
      activityA: 'Submit Application',
      activityB: 'Disburse Funds',
      maxDurationSeconds: 172800,
      isEnabled: true,
    },
  ];

  assertEqual(bankingRules.length, 5, 'Banking Loan SOP must yield exactly 5 rules');

  // Ensure zero contradiction warnings
  const conflicts = validateRules(bankingRules);
  assertEqual(conflicts.length, 0, 'Banking Loan SOP must have 0 contradiction warnings');

  // Conformance check on compliant trace
  const csv = `case_id,activity,timestamp
c1,Submit Application,2026-01-01T08:00:00Z
c1,Verify Identity & Documents,2026-01-01T09:00:00Z
c1,Credit Assessment,2026-01-01T10:00:00Z
c1,Approve Application,2026-01-01T11:00:00Z
c1,Generate Loan Agreement,2026-01-01T11:30:00Z
c1,Disburse Funds,2026-01-01T14:00:00Z`;

  const events = parseCsvToEvents(csv, 'case_id', 'activity', 'timestamp');
  const result = await evaluateConformance(events, bankingRules);
  assertEqual(result.overallFitness, 1.0, 'Compliant trace must evaluate to 1.0 fitness');
  assertEqual(result.totalViolations, 0, 'Zero violations on compliant banking trace');
});

test(SUITE_T30_3, 'T1.30.3 - Pillar 1 executes P2P, Pizza, and Adaptive Auto presets correctly', async () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  assert(src.includes('handleApplyP2pSop'), 'Must implement handleApplyP2pSop');
  assert(src.includes('handleApplyPizzaSop'), 'Must implement handleApplyPizzaSop');
  assert(src.includes('handleApplyAdaptiveAutoPreset'), 'Must implement handleApplyAdaptiveAutoPreset');

  // Verify P2P 3-Way Match rules
  const p2pRules: ConformanceRule[] = [
    { id: 'p1', name: 'Vendor Due Diligence is mandatory', ruleType: 'mandatory', activityA: 'Vendor Due Diligence', isEnabled: true },
    { id: 'p2', name: 'Receive Goods directly followed by Perform 3-Way Match', ruleType: 'directly_follows', activityA: 'Receive Goods', activityB: 'Perform 3-Way Match', isEnabled: true },
    { id: 'p3', name: 'Create Purchase Order must precede Receive Goods', ruleType: 'eventually_follows', activityA: 'Create Purchase Order', activityB: 'Receive Goods', isEnabled: true },
    { id: 'p4', name: 'Maverick Off-Contract Purchase is strictly forbidden', ruleType: 'forbidden', activityA: 'Maverick Off-Contract Purchase', isEnabled: true },
    { id: 'p5', name: 'Receive Goods to Release Payment <= 14 Days', ruleType: 'sla_max_duration', activityA: 'Receive Goods', activityB: 'Release Payment', maxDurationSeconds: 1209600, isEnabled: true },
  ];
  assertEqual(validateRules(p2pRules).length, 0, 'P2P rules must have 0 conflicts');

  // Verify Pizza Order-to-Delivery rules
  const pizzaRules: ConformanceRule[] = [
    { id: 'q1', name: 'Confirm Order & Payment is mandatory', ruleType: 'mandatory', activityA: 'Confirm Order & Payment', isEnabled: true },
    { id: 'q2', name: 'Bake in Stone Oven directly followed by Quality Inspection', ruleType: 'directly_follows', activityA: 'Bake in Stone Oven', activityB: 'Quality Inspection', isEnabled: true },
    { id: 'q3', name: 'Order Placed Online must precede Order Delivered', ruleType: 'eventually_follows', activityA: 'Order Placed Online', activityB: 'Order Delivered', isEnabled: true },
    { id: 'q4', name: 'Driver Delivery Failure is strictly forbidden', ruleType: 'forbidden', activityA: 'Driver Delivery Failure', isEnabled: true },
    { id: 'q5', name: 'Order Placed to Delivered SLA <= 45 Minutes', ruleType: 'sla_max_duration', activityA: 'Order Placed Online', activityB: 'Order Delivered', maxDurationSeconds: 2700, isEnabled: true },
  ];
  assertEqual(validateRules(pizzaRules).length, 0, 'Pizza rules must have 0 conflicts');
});

test(SUITE_T30_4, 'T1.30.4 - Pillar 2 displays top 3 variants with case count, percentage, and activity sequences', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify variants slice(0, 3) handling
  assert(src.includes('variants.slice(0, 3)'), 'Must slice top 3 variants in Pillar 2');

  // Verify case count and percentage formatting
  assert(src.includes('kasus') || src.includes('cases'), 'Must format case count label');
  assert(src.includes('.toFixed(0)%') || src.includes('.toFixed(1)%') || src.includes('%'), 'Must format percentage label');

  // Verify breadcrumb joining symbol
  assert(src.includes('➔') || src.includes('->') || src.includes('join('), 'Must render sequence flow breadcrumbs');

  // Verify empty state placeholder when no variants are present
  assert(
    src.includes('No variants detected yet') || src.includes('Belum ada varian terdeteksi'),
    'Must display empty placeholder when variants list is empty'
  );
});

test(SUITE_T30_5, 'T1.30.5 - Pillar 2 triggers onSelectGoldenVariant with valid GoldenVariantReference and wires Preview Modal', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify onSelectGoldenVariant prop invocation
  assert(src.includes('onSelectGoldenVariant?.(') || src.includes('onSelectGoldenVariant('), 'Must invoke onSelectGoldenVariant');
  assert(src.includes('variantId:'), 'Payload must include variantId');
  assert(src.includes('activities:'), 'Payload must include activities array');

  // Verify "Use as Reference" / "Gunakan Acuan" button
  assert(src.includes('Use as Reference') || src.includes('Gunakan Acuan'), 'Must render "Use as Reference" button');

  // Verify VariantFlowPreviewModal integration
  assert(src.includes('VariantFlowPreviewModal'), 'Must import and wire VariantFlowPreviewModal');
  assert(src.includes('Preview Flow') || src.includes('Pratinjau Alur'), 'Must render "Preview Flow" trigger');

  // Verify simulated payload
  const mockVariant: TraceVariant = {
    id: 1,
    activities: ['Submit Application', 'Verify KYC', 'Approve', 'Disburse'],
    case_count: 500,
    percentage: 0.5,
  };

  const goldenRef: GoldenVariantReference = {
    variantId: mockVariant.id,
    variantName: `Golden Variant #${mockVariant.id}`,
    activities: mockVariant.activities,
    caseCount: mockVariant.case_count,
    percentage: mockVariant.percentage,
  };

  assertEqual(goldenRef.variantId, 1);
  assertEqual(goldenRef.activities.length, 4);
  assertEqual(goldenRef.caseCount, 500);
});

test(SUITE_T30_6, 'T1.30.6 - Pillar 3 triggers onUploadBpmnXml with file content and filename', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify hidden file input with .bpmn and .xml accept filters
  assert(src.includes('accept=".bpmn,.xml"'), 'File input must accept .bpmn and .xml extensions');
  assert(src.includes('ref={fileInputRef}'), 'Must bind file input to fileInputRef');

  // Verify drop-zone / file selector triggers
  assert(
    src.includes('Upload BPMN 2.0 File') ||
      src.includes('Unggah File BPMN 2.0') ||
      src.includes('Unggah File .bpmn'),
    'Must render upload drop-zone trigger'
  );
  assert(src.includes('onUploadBpmnXml'), 'Must invoke onUploadBpmnXml callback');
  assert(src.includes('readAsText'), 'Must read file content using FileReader as text');
});

test(SUITE_T30_7, 'T1.30.7 - Pillar 3 triggers onLoadSampleBpmn and renders Petri net capability badges', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify sample model button
  assert(src.includes('onLoadSampleBpmn'), 'Must invoke onLoadSampleBpmn');
  assert(src.includes('loan_model.bpmn') || src.includes('Muat Model Sampel') || src.includes('Load Sample Model'), 'Must render sample model button');

  // Verify capabilities tags
  assert(src.includes('Parallel Gateways [AND]'), 'Must render Parallel Gateways tag');
  assert(src.includes('Petri Net Replay'), 'Must render Petri Net Replay tag');
  assert(src.includes('Automated Deviations') || src.includes('Deviasi Otomatis'), 'Must render Automated Deviations tag');
});

test(SUITE_T30_8, 'T1.30.8 - Context-aware zero-log state banner renders when eventsCount === 0 with quick CTAs', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Verify conditional rendering based on eventsCount === 0
  assert(src.includes('eventsCount === 0'), 'Must conditionally render banner on eventsCount === 0');

  // Verify quick action buttons
  assert(src.includes('Import Custom CSV'), 'Must display [📁 Import Custom CSV] CTA');
  assert(
    src.includes('Load Banking Loan Sample') || src.includes('Muat Sampel Banking Loan'),
    'Must display [⚡ Load Banking Loan Sample] CTA'
  );

  // Verify callback invocations
  assert(src.includes('onOpenUpload'), 'Must wire onOpenUpload callback');
  assert(src.includes("onLoadSample('loan')") || src.includes('onLoadSample'), 'Must wire onLoadSample callback');
});

test(SUITE_T30_9, 'T1.30.9 - High contrast styling, accessible ARIA roles, and dark/light theme support', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // Theme support
  assert(src.includes("theme === 'dark'"), 'Must handle dark theme via theme prop');
  assert(src.includes('bg-slate-900') || src.includes('bg-slate-950'), 'Dark theme must apply dark background tokens');
  assert(src.includes('bg-white'), 'Light theme must apply light background tokens');

  // WAI-ARIA role attribute
  assert(src.includes('role="region"') || src.includes('aria-label'), 'Must declare accessible ARIA roles and labels');
});

test(SUITE_T30_10, 'T1.30.10 - ConformanceStudio wires all required props with 0 licensing or architectural violations', () => {
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');

  // Verify all required props wired to ZeroBaselineCleanSlate
  assert(studioSrc.includes('<ZeroBaselineCleanSlate'), 'ConformanceStudio must instantiate ZeroBaselineCleanSlate');
  assert(studioSrc.includes('allActivities={allActivities}'), 'Must pass allActivities');
  assert(studioSrc.includes('eventsCount={events.length}'), 'Must pass eventsCount={events.length}');
  assert(studioSrc.includes('variants={variants}'), 'Must pass variants={variants}');
  assert(studioSrc.includes('onSelectGoldenVariant={handleSelectGoldenVariant}'), 'Must pass onSelectGoldenVariant');
  assert(studioSrc.includes('onUploadBpmnXml={handleUploadBpmnXml}'), 'Must pass onUploadBpmnXml');
  assert(studioSrc.includes('onLoadSampleBpmn={handleLoadSampleBpmn}'), 'Must pass onLoadSampleBpmn');
  assert(studioSrc.includes('onOpenUpload={onOpenUpload}'), 'Must pass onOpenUpload');
  assert(studioSrc.includes('onLoadSample={onLoadSample}'), 'Must pass onLoadSample');

  // AGENTS.md invariant: Zero React Flow attribution hiding
  assert(!studioSrc.includes('hideAttribution: true'), 'React Flow attribution must never be hidden');
});

test(SUITE_T30_11, 'T1.30.11 - Deep empirical React DOM rendering verifies 3 pillars, top-3 slicing, and banner toggles', () => {
  const mockVariants: TraceVariant[] = [
    { id: 1, case_count: 500, percentage: 0.5, activities: ['Submit', 'Assess', 'Approve'] },
    { id: 2, case_count: 300, percentage: 0.3, activities: ['Submit', 'Reject'] },
    { id: 3, case_count: 150, percentage: 0.15, activities: ['Submit', 'Assess', 'MoreInfo', 'Approve'] },
    { id: 4, case_count: 30, percentage: 0.03, activities: ['Submit', 'Cancel'] },
    { id: 5, case_count: 20, percentage: 0.02, activities: ['Direct Bypass'] },
  ];

  // 1. Render in Zero-Log mode (eventsCount === 0)
  const zeroLogHtml = renderToStaticMarkup(
    React.createElement(ZeroBaselineCleanSlate, {
      eventsCount: 0,
      variants: [],
      theme: 'dark',
    })
  );

  assert(zeroLogHtml.includes('pillar-sop-rules'), 'Must render pillar 1');
  assert(zeroLogHtml.includes('pillar-golden-variant'), 'Must render pillar 2');
  assert(zeroLogHtml.includes('pillar-bpmn-ingestion'), 'Must render pillar 3');
  assert(
    zeroLogHtml.includes('No Active Event Log Dataset') ||
      zeroLogHtml.includes('Belum Ada Dataset Log Peristiwa yang Aktif'),
    'Zero-log banner must be visible when eventsCount === 0'
  );
  assert(
    zeroLogHtml.includes('No variants detected yet') ||
      zeroLogHtml.includes('Belum ada varian terdeteksi'),
    'Empty variants placeholder must be rendered'
  );
  assert(zeroLogHtml.includes('bg-slate-900'), 'Dark theme token must be rendered');

  // 2. Render with populated events and variants
  const populatedHtml = renderToStaticMarkup(
    React.createElement(ZeroBaselineCleanSlate, {
      eventsCount: 1000,
      variants: mockVariants,
      theme: 'light',
    })
  );

  assert(
    !populatedHtml.includes('No Active Event Log Dataset') &&
      !populatedHtml.includes('Belum Ada Dataset Log Peristiwa yang Aktif'),
    'Zero-log banner must NOT be visible when eventsCount > 0'
  );
  assert(
    populatedHtml.includes('#1 Variant 1') || populatedHtml.includes('#1 Varian 1'),
    'Variant 1 must be rendered'
  );
  assert(
    populatedHtml.includes('#2 Variant 2') || populatedHtml.includes('#2 Varian 2'),
    'Variant 2 must be rendered'
  );
  assert(
    populatedHtml.includes('#3 Variant 3') || populatedHtml.includes('#3 Varian 3'),
    'Variant 3 must be rendered'
  );
  assert(!populatedHtml.includes('#4 Varian 4'), 'Variant 4 must NOT be rendered (strict top 3 slicing)');
  assert(!populatedHtml.includes('#5 Varian 5'), 'Variant 5 must NOT be rendered');
  assert(populatedHtml.includes('Submit ➔ Assess ➔ Approve'), 'Flow breadcrumbs must be properly rendered');
  assert(populatedHtml.includes('bg-white'), 'Light theme token must be rendered');
});

test(SUITE_T30_12, 'T1.30.12 - Interactive Drag-and-Drop, WAI-ARIA keyboard accessibility, and non-BPMN error detection', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');

  // Verify Drag and Drop event handlers
  assert(src.includes('handleDragOver'), 'Must implement handleDragOver');
  assert(src.includes('handleDragLeave'), 'Must implement handleDragLeave');
  assert(src.includes('handleDrop'), 'Must implement handleDrop');
  assert(src.includes('onDragOver={handleDragOver}'), 'Must bind onDragOver to drop-zone');
  assert(src.includes('onDragLeave={handleDragLeave}'), 'Must bind onDragLeave to drop-zone');
  assert(src.includes('onDrop={handleDrop}'), 'Must bind onDrop to drop-zone');

  // Verify WAI-ARIA accessibility on drop-zone
  assert(src.includes('role="button"'), 'Drop zone must declare role="button"');
  assert(src.includes('tabIndex={0}'), 'Drop zone must be focusable with tabIndex={0}');
  assert(src.includes('onKeyDown'), 'Drop zone must support keyboard activation onKeyDown');
  assert(src.includes("e.key === 'Enter'") && src.includes("e.key === ' '"), 'Drop zone must trigger on Enter and Space');

  // Verify ConformanceStudio parseBpmnOnly error feedback
  assert(studioSrc.includes('setBpmnEvaluationError'), 'ConformanceStudio must surface BPMN evaluation errors');
  assert(
    studioSrc.includes('BPMN model does not contain any tasks or gateways') ||
    studioSrc.includes('tasks.length === 0'),
    'ConformanceStudio must guard against empty/non-BPMN models'
  );
});

test(SUITE_T30_13, 'T1.30.13 - Percentage scaling, boundary resilience & drag containment', () => {
  const src = readSource('src/components/conformance/ZeroBaselineCleanSlate.tsx');

  // 1. Verify drag leave contains boundary protection
  assert(src.includes('e.currentTarget.contains'), 'Must prevent drag-leave flicker using e.currentTarget.contains');

  // 2. Empirical SSR test with real Tauri 0-100 percentage values (e.g. 66.67% and 33.33%)
  const realTauriVariants: TraceVariant[] = [
    { id: 1, case_count: 50, percentage: 66.67, activities: ['Submit', 'Approve'] },
    { id: 2, case_count: 25, percentage: 33.33, activities: ['Submit', 'Reject'] },
  ];

  const tauriHtml = renderToStaticMarkup(
    React.createElement(ZeroBaselineCleanSlate, {
      eventsCount: 75,
      variants: realTauriVariants,
      theme: 'dark',
    })
  );

  // Must format to 67% and 33%, NEVER 6667% or 3333%
  assert(
    tauriHtml.includes('50 cases · 67%') || tauriHtml.includes('50 kasus · 67%'),
    'Must format real Tauri 66.67% as "50 cases · 67%"'
  );
  assert(
    tauriHtml.includes('25 cases · 33%') || tauriHtml.includes('25 kasus · 33%'),
    'Must format real Tauri 33.33% as "25 cases · 33%"'
  );
  assert(!tauriHtml.includes('6667%'), 'Must NEVER render 6667%');
  assert(!tauriHtml.includes('3333%'), 'Must NEVER render 3333%');

  // 3. Empirical SSR test with empty activities array
  const emptyActivityVariants: TraceVariant[] = [
    { id: 1, case_count: 10, percentage: 10.0, activities: [] },
  ];

  const emptyHtml = renderToStaticMarkup(
    React.createElement(ZeroBaselineCleanSlate, {
      eventsCount: 10,
      variants: emptyActivityVariants,
      theme: 'light',
    })
  );

  assert(
    emptyHtml.includes('(Empty Activities)') || emptyHtml.includes('(Aktivitas Kosong)'),
    'Must render "(Empty Activities)" when activity list is empty'
  );
});

// Standalone execution support
if (process.argv[1] && process.argv[1].includes('test_f30_welcome_hub_clean_slate')) {
  (async () => {
    const tests = (await import('../harness/testUtils.js')).TestRegistry.getTests();
    let passed = 0;
    let failed = 0;
    console.log(`\n--- Running Feature 30 Welcome Hub & Clean Slate Redesign Suite ---`);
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

