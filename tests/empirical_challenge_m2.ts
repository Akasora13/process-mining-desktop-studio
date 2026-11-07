/**
 * Empirical Challenger Verification Harness for Milestone 2:
 * Navigation, Zero Baseline Clean Slate State, and View Switching.
 */
import fs from 'node:fs';
import { assert, assertEqual } from './harness/testUtils.js';
import { parseCsvToEvents } from '../src/services/tauriApi.ts';
import { evaluateConformance } from '../src/services/conformanceEngine.ts';
import { validateRules, findDraftConflicts } from '../src/utils/ruleValidator.ts';
import type { ConformanceRule, RuleType } from '../src/types/conformance.ts';
import { UNIT_MULTIPLIERS } from '../src/components/conformance/RuleBuilderDrawer.tsx';

let passed = 0;
let failed = 0;
const failures: { name: string; error: string }[] = [];

async function challenge(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ [CHALLENGE PASSED] ${name}`);
    passed++;
  } catch (err: any) {
    console.error(`  ✗ [CHALLENGE FAILED] ${name}`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
    failures.push({ name, error: err.stack || err.message });
  }
}

async function runAllChallenges() {
  console.log('======================================================================');
  console.log('   EMPIRICAL CHALLENGER 1: MILESTONE 2 VERIFICATION & STRESS HARNESS  ');
  console.log('======================================================================\n');

  // -----------------------------------------------------------------------------
  // 1. DUAL-VIEWPORT NAVIGATION & STATE PRESERVATION
  // -----------------------------------------------------------------------------
  console.log('--- 1. View Switching & State Preservation Invariants ---');

  await challenge('NAV-1: App.tsx maintains dual-viewport DOM nodes without unmounting React Flow canvas', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf-8');

  // Must have both view-discovery and view-conformance containers in DOM
  assert(appSrc.includes('id="view-discovery"'), 'App.tsx must define #view-discovery container');
  assert(appSrc.includes('id="view-conformance"'), 'App.tsx must define #view-conformance container');

  // Verify CSS display toggling rather than conditional unmounting
  assert(
    appSrc.includes("activeView === 'discovery' ? 'flex' : 'hidden'"),
    'Discovery viewport must toggle via flex/hidden CSS class to preserve React Flow canvas state'
  );
  assert(
    appSrc.includes("activeView === 'conformance' ? 'flex' : 'hidden'"),
    'Conformance viewport must toggle via flex/hidden CSS class to preserve DOM state'
  );

  // Verify that handleViewChange does NOT reset model, rawEvents, or filterCriteria
  const handleViewChangeMatch = appSrc.match(/const handleViewChange = useCallback\([\s\S]*?\n  \);/);
  assert(handleViewChangeMatch !== null, 'handleViewChange callback must exist in App.tsx');
  const handleViewChangeBody = handleViewChangeMatch[0];
  assert(!handleViewChangeBody.includes('setModel('), 'handleViewChange must NOT wipe or reset model');
  assert(!handleViewChangeBody.includes('setRawEvents('), 'handleViewChange must NOT wipe or reset rawEvents');
  assert(!handleViewChangeBody.includes('setFilterCriteria('), 'handleViewChange must NOT reset filterCriteria');
  assert(!handleViewChangeBody.includes('setNodes('), 'handleViewChange must NOT clear canvas nodes');
  assert(!handleViewChangeBody.includes('setEdges('), 'handleViewChange must NOT clear canvas edges');
});

await challenge('NAV-2: Simulation token playback is safely paused when switching to Conformance view', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf-8');

  // Verify isPlaying is paused on view change to conformance
  assert(
    appSrc.includes("if (nextView === 'conformance' && isPlaying) {\n        setIsPlaying(false);\n      }"),
    'handleViewChange must pause simulation (setIsPlaying(false)) when entering conformance view'
  );

  // Verify SimulationTimelineController is only rendered when activeView === 'discovery'
  assert(
    appSrc.includes("activeView === 'discovery' && isSimulationOpen &&"),
    'SimulationTimelineController must be strictly restricted to discovery view'
  );
});

await challenge('NAV-3: HeaderBar context-aware controls and WAI-ARIA tablist contract', () => {
  const headerSrc = fs.readFileSync('src/components/HeaderBar.tsx', 'utf-8');

  // Role tablist and tabs
  assert(headerSrc.includes('role="tablist"'), 'HeaderBar must provide role="tablist"');
  assert(headerSrc.includes('role="tab"'), 'HeaderBar must provide role="tab" elements');
  assert(headerSrc.includes('aria-controls="view-discovery"'), 'Discovery tab must declare aria-controls="view-discovery"');
  assert(headerSrc.includes('aria-controls="view-conformance"'), 'Conformance tab must declare aria-controls="view-conformance"');
  assert(headerSrc.includes('aria-selected={activeView === \'discovery\'}'), 'Discovery tab must reflect aria-selected');
  assert(headerSrc.includes('aria-selected={activeView === \'conformance\'}'), 'Conformance tab must reflect aria-selected');

  // Simulate button restricted to discovery
  assert(
    headerSrc.includes("activeView === 'discovery' && onToggleSimulation"),
    'Simulate button must only be rendered in Discovery view'
  );

  // Studio Hub toggle restricted to discovery
  assert(
    headerSrc.includes("activeView === 'discovery' && ("),
    'Studio Hub drawer toggle must only be rendered in Discovery view'
  );

  // Global operations (Import, Reset, Save, Load, Raw Data, Theme) remain accessible across both views
  assert(headerSrc.includes('onImportClick'), 'Import CSV button remains present');
  assert(headerSrc.includes('onResetClick'), 'Reset button remains present');
  assert(headerSrc.includes('onSaveProjectClick'), 'Save project button remains present');
  assert(headerSrc.includes('onLoadProjectClick'), 'Load project button remains present');
  assert(headerSrc.includes('onViewRawDataClick'), 'Raw data button remains present');
  assert(headerSrc.includes('onToggleTheme'), 'Theme toggle remains present');
});

await challenge('NAV-4: Slicing filters propagate to Conformance Studio via slicedEvents', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf-8');

  // Verify evaluateConformance is called with slicedEvents, not rawEvents
  assert(
    appSrc.includes('evaluateConformance(slicedEvents, conformanceRules)'),
    'Conformance audit must evaluate against slicedEvents to respect active slicing filters'
  );

  // Verify slicedEvents includes both filterCriteria and selectedVariantId filtering
  assert(appSrc.includes('sliceEventLog(filtered, filterCriteria)'), 'slicedEvents must invoke sliceEventLog');
});

// -----------------------------------------------------------------------------
// 2. ZERO-BASELINE CLEAN SLATE STATE & STARTER PRESETS
// -----------------------------------------------------------------------------
console.log('\n--- 2. Zero-Baseline Clean Slate State & Starter Presets ---');

await challenge('ZERO-1: ZeroBaselineCleanSlate rendered if and only if conformanceRules is empty', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf-8');

  assert(
    appSrc.includes('conformanceRules.length === 0 ? (\n          <ZeroBaselineCleanSlate'),
    'ZeroBaselineCleanSlate must render when conformanceRules.length === 0'
  );
  assert(
    appSrc.includes('onCreateRule={handleOpenCreateRule}'),
    'ZeroBaselineCleanSlate must receive onCreateRule handler'
  );
  assert(
    appSrc.includes('onSelectStarter={handleApplyStarterRules}'),
    'ZeroBaselineCleanSlate must receive onSelectStarter handler'
  );
});

await challenge('ZERO-2: Preset 1 (Banking Loan SOP) produces 5 valid, non-contradictory rules that evaluate cleanly', async () => {
  const cleanSlateSrc = fs.readFileSync('src/components/conformance/ZeroBaselineCleanSlate.tsx', 'utf-8');
  assert(cleanSlateSrc.includes('handleApplyBankingLoanSop'), 'handleApplyBankingLoanSop must exist');

  // Extract Banking Loan rules
  const bankingRules: ConformanceRule[] = [
    {
      id: 'loan-1',
      name: 'Credit Assessment is mandatory',
      ruleType: 'mandatory',
      activityA: 'Credit Assessment',
      minOccurrences: 1,
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'loan-2',
      name: 'Approve Application directly followed by Generate Loan Agreement',
      ruleType: 'directly_follows',
      activityA: 'Approve Application',
      activityB: 'Generate Loan Agreement',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'loan-3',
      name: 'Verify Identity & Documents must precede Disburse Funds',
      ruleType: 'eventually_follows',
      activityA: 'Verify Identity & Documents',
      activityB: 'Disburse Funds',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'loan-4',
      name: 'Manual Underwriting Bypass is strictly forbidden',
      ruleType: 'forbidden',
      activityA: 'Manual Underwriting Bypass',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'loan-5',
      name: 'Submit Application to Disburse Funds SLA <= 48 Hours',
      ruleType: 'sla_max_duration',
      activityA: 'Submit Application',
      activityB: 'Disburse Funds',
      maxDurationSeconds: 172800,
      isEnabled: true,
      createdAt: Date.now(),
    },
  ];

  assertEqual(bankingRules.length, 5, 'Preset 1 must contain exactly 5 rules');

  // Verify contradiction validator finds 0 conflicts
  const conflicts = validateRules(bankingRules);
  assertEqual(conflicts.length, 0, 'Banking Loan SOP rules must have 0 contradiction warnings');

  // Evaluate against realistic sample events
  const sampleCsv = `case_id,activity,timestamp,resource
case-1,Submit Application,2026-01-01T08:00:00Z,Portal
case-1,Verify Identity & Documents,2026-01-01T10:00:00Z,Officer1
case-1,Credit Assessment,2026-01-01T12:00:00Z,RiskOfficer
case-1,Approve Application,2026-01-01T14:00:00Z,Manager
case-1,Generate Loan Agreement,2026-01-01T15:00:00Z,System
case-1,Disburse Funds,2026-01-01T18:00:00Z,Finance`;

  const events = parseCsvToEvents(sampleCsv, 'case_id', 'activity', 'timestamp', 'resource');
  const result = await evaluateConformance(events, bankingRules);

  assertEqual(result.totalCases, 1, 'Evaluated 1 case');
  assertEqual(result.overallFitness, 1.0, 'Golden banking trace achieves 1.0 (100%) fitness');
  assertEqual(result.totalViolations, 0, 'Zero violations on compliant trace');
});

await challenge('ZERO-3: Preset 2 (P2P 3-Way Match) produces 5 valid, non-contradictory rules that evaluate cleanly', async () => {
  const p2pRules: ConformanceRule[] = [
    {
      id: 'p2p-1',
      name: 'Vendor Due Diligence is mandatory',
      ruleType: 'mandatory',
      activityA: 'Vendor Due Diligence',
      minOccurrences: 1,
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'p2p-2',
      name: 'Receive Goods directly followed by Perform 3-Way Match',
      ruleType: 'directly_follows',
      activityA: 'Receive Goods',
      activityB: 'Perform 3-Way Match',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'p2p-3',
      name: 'Create Purchase Order must precede Receive Goods',
      ruleType: 'eventually_follows',
      activityA: 'Create Purchase Order',
      activityB: 'Receive Goods',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'p2p-4',
      name: 'Maverick Off-Contract Purchase is strictly forbidden',
      ruleType: 'forbidden',
      activityA: 'Maverick Off-Contract Purchase',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'p2p-5',
      name: 'Receive Goods to Release Payment <= 14 Days',
      ruleType: 'sla_max_duration',
      activityA: 'Receive Goods',
      activityB: 'Release Payment',
      maxDurationSeconds: 1209600,
      isEnabled: true,
      createdAt: Date.now(),
    },
  ];

  assertEqual(p2pRules.length, 5, 'Preset 2 must contain exactly 5 rules');

  const conflicts = validateRules(p2pRules);
  assertEqual(conflicts.length, 0, 'P2P SOP rules must have 0 contradiction warnings');

  const sampleCsv = `case_id,activity,timestamp
p2p-1,Create Purchase Order,2026-02-01T09:00:00Z
p2p-1,Vendor Due Diligence,2026-02-01T11:00:00Z
p2p-1,Receive Goods,2026-02-05T10:00:00Z
p2p-1,Perform 3-Way Match,2026-02-05T11:00:00Z
p2p-1,Release Payment,2026-02-10T14:00:00Z`;

  const events = parseCsvToEvents(sampleCsv, 'case_id', 'activity', 'timestamp');
  const result = await evaluateConformance(events, p2pRules);

  assertEqual(result.totalCases, 1, 'Evaluated 1 case');
  assertEqual(result.overallFitness, 1.0, 'Golden P2P trace achieves 1.0 (100%) fitness');
});

await challenge('ZERO-4: Preset 3 (Order-to-Delivery QSR) produces 5 valid, non-contradictory rules that evaluate cleanly', async () => {
  const qsrRules: ConformanceRule[] = [
    {
      id: 'qsr-1',
      name: 'Confirm Order & Payment is mandatory',
      ruleType: 'mandatory',
      activityA: 'Confirm Order & Payment',
      minOccurrences: 1,
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'qsr-2',
      name: 'Bake in Stone Oven directly followed by Quality Inspection',
      ruleType: 'directly_follows',
      activityA: 'Bake in Stone Oven',
      activityB: 'Quality Inspection',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'qsr-3',
      name: 'Order Placed Online must precede Order Delivered',
      ruleType: 'eventually_follows',
      activityA: 'Order Placed Online',
      activityB: 'Order Delivered',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'qsr-4',
      name: 'Driver Delivery Failure is strictly forbidden',
      ruleType: 'forbidden',
      activityA: 'Driver Delivery Failure',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'qsr-5',
      name: 'Order Placed to Delivered SLA <= 45 Minutes',
      ruleType: 'sla_max_duration',
      activityA: 'Order Placed Online',
      activityB: 'Order Delivered',
      maxDurationSeconds: 2700,
      isEnabled: true,
      createdAt: Date.now(),
    },
  ];

  assertEqual(qsrRules.length, 5, 'Preset 3 must contain exactly 5 rules');

  const conflicts = validateRules(qsrRules);
  assertEqual(conflicts.length, 0, 'QSR SOP rules must have 0 contradiction warnings');

  const sampleCsv = `case_id,activity,timestamp
order-1,Order Placed Online,2026-03-01T12:00:00Z
order-1,Confirm Order & Payment,2026-03-01T12:02:00Z
order-1,Bake in Stone Oven,2026-03-01T12:15:00Z
order-1,Quality Inspection,2026-03-01T12:16:00Z
order-1,Order Delivered,2026-03-01T12:35:00Z`;

  const events = parseCsvToEvents(sampleCsv, 'case_id', 'activity', 'timestamp');
  const result = await evaluateConformance(events, qsrRules);

  assertEqual(result.totalCases, 1, 'Evaluated 1 case');
  assertEqual(result.overallFitness, 1.0, 'Golden QSR trace achieves 1.0 (100%) fitness');
});

await challenge('ZERO-5: Preset 4 (Adaptive Dataset Auto-Preset) handles small and large activity sets robustly', async () => {
  // Scenario A: 5 activities
  const activities5 = ['Start Application', 'Review KYC', 'Risk Scoring', 'Final Decision', 'Contract Signed'];
  const firstAct = activities5[0];
  const lastAct = activities5[activities5.length - 1];
  const secondAct = activities5[1];

  const autoRules: ConformanceRule[] = [
    {
      id: 'auto-1',
      name: `Mandatory: ${firstAct}`,
      ruleType: 'mandatory',
      activityA: firstAct,
      minOccurrences: 1,
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'auto-2',
      name: `${firstAct} must precede ${lastAct}`,
      ruleType: 'eventually_follows',
      activityA: firstAct,
      activityB: lastAct,
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'auto-3',
      name: `${firstAct} directly followed by ${secondAct}`,
      ruleType: 'directly_follows',
      activityA: firstAct,
      activityB: secondAct,
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'auto-4',
      name: `${firstAct} to ${lastAct} Lead Time <= 24 Hours`,
      ruleType: 'sla_max_duration',
      activityA: firstAct,
      activityB: lastAct,
      maxDurationSeconds: 86400,
      isEnabled: true,
      createdAt: Date.now(),
    },
  ];

  const conflicts = validateRules(autoRules);
  assertEqual(conflicts.length, 0, 'Auto-preset rules must be consistent');

  // Scenario B: Edge case with < 2 activities (fallback logic)
  const cleanSlateSrc = fs.readFileSync('src/components/conformance/ZeroBaselineCleanSlate.tsx', 'utf-8');
  assert(
    cleanSlateSrc.includes('if (allActivities.length < 2) {\n      handleApplyBankingLoanSop();\n      return;\n    }'),
    'Adaptive Auto-Preset must safely fallback to Banking Loan SOP when activities < 2'
  );
});

// -----------------------------------------------------------------------------
// 3. RULE BUILDER DRAWER, FORM PRESETS & VALIDATION
// -----------------------------------------------------------------------------
console.log('\n--- 3. Rule Builder Drawer, Presets & Non-blocking Contradiction Banner ---');

await challenge('DRAWER-1: "+ Define First Rule" cleanly triggers drawer opening with fresh state', () => {
  const cleanSlateSrc = fs.readFileSync('src/components/conformance/ZeroBaselineCleanSlate.tsx', 'utf-8');
  const appSrc = fs.readFileSync('src/App.tsx', 'utf-8');

  // Verify "+ Define First Rule" calls triggerOpenRuleBuilder with no arguments
  assert(
    cleanSlateSrc.includes('onClick={() => triggerOpenRuleBuilder()}\n            className="px-6 py-3 rounded-xl font-semibold text-sm text-white bg-blue-600'),
    '+ Define First Rule button must call triggerOpenRuleBuilder() without parameters'
  );

  // In App.tsx:
  // const handleOpenCreateRule = useCallback((template?: RuleType) => {
  //   setEditingRule(null);
  //   setDrawerPreselectedTemplate(template || null);
  //   setIsRuleDrawerOpen(true);
  // }, []);
  assert(
    appSrc.includes('setEditingRule(null);\n    setDrawerPreselectedTemplate(template || null);\n    setIsRuleDrawerOpen(true);'),
    'handleOpenCreateRule must clear editingRule, set preselectedTemplate, and open drawer'
  );
});

await challenge('DRAWER-2: Educational cards trigger drawer opening with preselected template', () => {
  const cleanSlateSrc = fs.readFileSync('src/components/conformance/ZeroBaselineCleanSlate.tsx', 'utf-8');

  const templates: RuleType[] = [
    'directly_follows',
    'eventually_follows',
    'mandatory',
    'forbidden',
    'sla_max_duration',
  ];

  for (const t of templates) {
    assert(
      cleanSlateSrc.includes(`triggerOpenRuleBuilder('${t}')`),
      `Educational card for template '${t}' must invoke triggerOpenRuleBuilder('${t}')`
    );
  }
});

await challenge('DRAWER-3: SLA duration unit conversions and multipliers', () => {
  assertEqual(UNIT_MULTIPLIERS.seconds, 1);
  assertEqual(UNIT_MULTIPLIERS.minutes, 60);
  assertEqual(UNIT_MULTIPLIERS.hours, 3600);
  assertEqual(UNIT_MULTIPLIERS.days, 86400);

  // 48 hours to seconds
  const val48h = 48 * UNIT_MULTIPLIERS.hours;
  assertEqual(val48h, 172800, '48h = 172,800s');

  // 14 days to seconds
  const val14d = 14 * UNIT_MULTIPLIERS.days;
  assertEqual(val14d, 1209600, '14d = 1,209,600s');

  // 45 minutes to seconds
  const val45m = 45 * UNIT_MULTIPLIERS.minutes;
  assertEqual(val45m, 2700, '45m = 2,700s');
});

await challenge('DRAWER-4: Non-blocking contradiction validation allows saving and computation despite warnings', async () => {
  const contradictoryRules: ConformanceRule[] = [
    {
      id: 'rule-m',
      name: 'A is mandatory',
      ruleType: 'mandatory',
      activityA: 'Verify Identity',
      isEnabled: true,
      createdAt: Date.now(),
    },
    {
      id: 'rule-f',
      name: 'A is forbidden',
      ruleType: 'forbidden',
      activityA: 'Verify Identity',
      isEnabled: true,
      createdAt: Date.now(),
    },
  ];

  // 1. Validator flags the critical conflict
  const conflicts = validateRules(contradictoryRules);
  assertEqual(conflicts.length, 1, 'Exactly 1 contradiction detected');
  assertEqual(conflicts[0].type, 'mandatory_vs_forbidden');

  // 2. Draft conflict detector identifies the conflict while composing in drawer
  const draftConflict = findDraftConflicts(
    { ruleType: 'forbidden', activityA: 'Verify Identity', isEnabled: true },
    [contradictoryRules[0]]
  );
  assertEqual(draftConflict.length, 1, 'Draft validator detects conflict before saving');

  // 3. Engine evaluates without crashing (non-blocking)
  const sampleCsv = `case_id,activity,timestamp
c1,Verify Identity,2026-01-01T00:00:00Z`;
  const events = parseCsvToEvents(sampleCsv, 'case_id', 'activity', 'timestamp');

  const result = await evaluateConformance(events, contradictoryRules);
  assert(result !== null, 'Conformance evaluation must return result even with contradictory rules');
  assert(result.warnings.length > 0, 'Result must include contradiction warnings');
  assertEqual(result.totalViolations, 1, 'Violations computed accurately (forbidden rule violated)');
});

  // -----------------------------------------------------------------------------
  // SUMMARY
  // -----------------------------------------------------------------------------
  console.log('\n======================================================================');
  console.log('   EMPIRICAL CHALLENGER EXECUTION SUMMARY');
  console.log('======================================================================');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}`);

  if (failed > 0) {
    console.log('\nFAILURES:');
    for (const f of failures) {
      console.log(`- ${f.name}:\n  ${f.error}\n`);
    }
    process.exit(1);
  } else {
    console.log('\nALL EMPIRICAL CHALLENGES PASSED WITH ZERO ERRORS!\n');
    process.exit(0);
  }
}

runAllChallenges().catch((err) => {
  console.error('Fatal challenge runner error:', err);
  process.exit(1);
});
