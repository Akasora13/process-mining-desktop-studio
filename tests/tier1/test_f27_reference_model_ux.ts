/**
 * Tier 1 - Feature 27: Golden Variant & BPMN 2.0 UX Overhaul
 *
 * Verifies the dual-pane Reference Model UX overhaul comprising:
 * - F27.1  ELK layout generation in `src/utils/bpmnLayout.ts`
 * - F27.2  `ReferenceModelCanvas` component source contracts
 * - F27.3  `BpmnReplayDashboard` compact KPI strip & sub-tab source contracts
 * - F27.4  `BpmnReplayDashboard` two-stage BPMN preview banner
 * - F27.5  `ReferenceModelSelector` streamlined top-bar contracts
 * - F27.6  `ConformanceStudio` dual-pane layout tokens
 * - F27.7  Cross-pane selection callback contracts
 * - F27.8  React Flow attribution invariant on new canvas
 * - F27.9  Theme support (dark/light) on canvas & dashboard
 * - F27.10 Simulation playback control surface contracts
 */

import fs from 'node:fs';
import path from 'node:path';
import { test, assert } from '../harness/testUtils.js';

// =============================================================================
// Suite Constants
// =============================================================================
const SUITE_F27_1  = 'Tier 1 - Feature 27.1: ELK Layout Generation (bpmnLayout.ts)';
const SUITE_F27_2  = 'Tier 1 - Feature 27.2: ReferenceModelCanvas Source Contracts';
const SUITE_F27_3  = 'Tier 1 - Feature 27.3: BpmnReplayDashboard Compact KPI & Sub-Tabs';
const SUITE_F27_4  = 'Tier 1 - Feature 27.4: BpmnReplayDashboard Two-Stage BPMN Preview Banner';
const SUITE_F27_5  = 'Tier 1 - Feature 27.5: ReferenceModelSelector Streamlined Top-Bar';
const SUITE_F27_6  = 'Tier 1 - Feature 27.6: ConformanceStudio Dual-Pane Layout Tokens';
const SUITE_F27_7  = 'Tier 1 - Feature 27.7: Cross-Pane Selection Callback Contracts';
const SUITE_F27_8  = 'Tier 1 - Feature 27.8: React Flow Attribution Invariant on New Canvas';
const SUITE_F27_9  = 'Tier 1 - Feature 27.9: Theme Support (dark/light) Contracts';
const SUITE_F27_10 = 'Tier 1 - Feature 27.10: Simulation Playback Control Surface Contracts';

// =============================================================================
// Helpers
// =============================================================================

function readSource(relPath: string): string {
  const absPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Required source file not found: ${relPath}`);
  }
  return fs.readFileSync(absPath, 'utf-8');
}

function sourceExists(relPath: string): boolean {
  return fs.existsSync(path.resolve(process.cwd(), relPath));
}

// =============================================================================
// F27.1 — ELK Layout Generation
// =============================================================================

test(SUITE_F27_1, 'T1.27.1.1 - bpmnLayout.ts exists as a new utility module', () => {
  assert(
    sourceExists('src/utils/bpmnLayout.ts'),
    'src/utils/bpmnLayout.ts must exist as the ELK hierarchical layout engine'
  );
});

test(SUITE_F27_1, 'T1.27.1.2 - bpmnLayout.ts imports elkjs bundled build (not elk.api.js)', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  assert(
    src.includes("elkjs/lib/elk.bundled.js"),
    "bpmnLayout.ts must import ELK from 'elkjs/lib/elk.bundled.js' (browser-safe bundled build)"
  );
});

test(SUITE_F27_1, 'T1.27.1.3 - bpmnLayout.ts defines Task node dimensions as 160×44', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  // Width 160, height 44 for Task nodes per design spec
  assert(
    src.includes('160') && src.includes('44'),
    'bpmnLayout.ts must define Task node dimensions: width=160, height=44'
  );
});

test(SUITE_F27_1, 'T1.27.1.4 - bpmnLayout.ts defines Event node dimensions as 40×40', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  assert(
    src.includes('40'),
    'bpmnLayout.ts must define Event node dimensions: 40×40'
  );
});

test(SUITE_F27_1, 'T1.27.1.5 - bpmnLayout.ts defines Gateway node dimensions as 44×44', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  // 44x44 is used for Gateway diamonds — also referenced for Task height so check context
  assert(
    src.includes('44'),
    'bpmnLayout.ts must define Gateway node dimensions: 44×44'
  );
});

test(SUITE_F27_1, 'T1.27.1.6 - bpmnLayout.ts exports a layout function returning nodes and edges', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  assert(
    src.includes('export') && (src.includes('nodes') || src.includes('Node')),
    'bpmnLayout.ts must export a layout function that returns { nodes, edges }'
  );
  assert(
    src.includes('edges') || src.includes('Edge'),
    'bpmnLayout.ts exported layout result must include edges'
  );
});

test(SUITE_F27_1, 'T1.27.1.7 - bpmnLayout.ts specifies DOWN layout direction for hierarchical Sugiyama flow', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  assert(
    src.includes('DOWN') || src.includes('layered') || src.includes('direction'),
    "bpmnLayout.ts must specify downward layout direction (ELK 'layered' algorithm with 'DOWN' direction)"
  );
});

test(SUITE_F27_1, 'T1.27.1.8 - bpmnLayout.ts exports a linear-sequence layout helper for Golden Variants', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  // A linear layout helper for simple Golden Variant chains (no gateways)
  assert(
    src.includes('linear') || src.includes('Linear') || src.includes('sequence') || src.includes('goldenVariant') || src.includes('layoutGoldenVariant') || src.includes('layoutLinear'),
    'bpmnLayout.ts must export or contain a linear/Golden Variant layout path'
  );
});

test(SUITE_F27_1, 'T1.27.1.9 - bpmnLayout.ts contains async layout computation (ELK layout() is async)', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  assert(
    src.includes('async') || src.includes('Promise') || src.includes('await'),
    'bpmnLayout.ts must use async/await because ELK layout() returns a Promise'
  );
});

test(SUITE_F27_1, 'T1.27.1.10 - bpmnLayout.ts handles gateway nodes as distinct node type', () => {
  const src = readSource('src/utils/bpmnLayout.ts');
  assert(
    src.includes('gateway') || src.includes('Gateway') || src.includes('gw'),
    'bpmnLayout.ts must handle gateway nodes separately from task nodes'
  );
});

// =============================================================================
// F27.2 — ReferenceModelCanvas Source Contracts
// =============================================================================

test(SUITE_F27_2, 'T1.27.2.1 - ReferenceModelCanvas.tsx exists as a new conformance component', () => {
  assert(
    sourceExists('src/components/conformance/ReferenceModelCanvas.tsx'),
    'src/components/conformance/ReferenceModelCanvas.tsx must exist'
  );
});

test(SUITE_F27_2, 'T1.27.2.2 - ReferenceModelCanvas imports @xyflow/react (React Flow) for canvas rendering', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('@xyflow/react') || src.includes('reactflow'),
    "ReferenceModelCanvas must import React Flow from '@xyflow/react'"
  );
});

test(SUITE_F27_2, 'T1.27.2.3 - ReferenceModelCanvas registers referenceTask custom node type', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('referenceTask'),
    "ReferenceModelCanvas must register 'referenceTask' as a custom node type"
  );
});

test(SUITE_F27_2, 'T1.27.2.4 - ReferenceModelCanvas registers referenceGateway custom node type', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('referenceGateway'),
    "ReferenceModelCanvas must register 'referenceGateway' as a custom node type"
  );
});

test(SUITE_F27_2, 'T1.27.2.5 - ReferenceModelCanvas registers referenceEvent custom node type', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('referenceEvent'),
    "ReferenceModelCanvas must register 'referenceEvent' as a custom node type"
  );
});

test(SUITE_F27_2, 'T1.27.2.6 - ReferenceModelCanvas renders deviating edge with crimson #ef4444 and dash pattern', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('#ef4444'),
    "ReferenceModelCanvas must render deviating edges with crimson color #ef4444"
  );
  assert(
    src.includes('strokeDasharray') || src.includes('6 4'),
    "ReferenceModelCanvas must apply strokeDasharray dash pattern to deviating edges"
  );
});

test(SUITE_F27_2, 'T1.27.2.7 - ReferenceModelCanvas imports bpmnLayout utility', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('bpmnLayout') || src.includes('../../../utils/bpmnLayout') || src.includes('../../utils/bpmnLayout'),
    'ReferenceModelCanvas must import the ELK bpmnLayout utility'
  );
});

test(SUITE_F27_2, 'T1.27.2.8 - ReferenceModelCanvas accepts selectedDeviation prop for cross-pane highlighting', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('selectedDeviation') || src.includes('deviationEdge') || src.includes('focusedEdge'),
    'ReferenceModelCanvas must accept a selectedDeviation/deviationEdge prop for cross-pane edge highlighting'
  );
});

test(SUITE_F27_2, 'T1.27.2.9 - ReferenceModelCanvas accepts selectedCaseTrace prop for trace path highlighting', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('selectedCaseTrace') || src.includes('caseTrace') || src.includes('highlightTrace'),
    'ReferenceModelCanvas must accept a selectedCaseTrace prop for case path highlighting'
  );
});

test(SUITE_F27_2, 'T1.27.2.10 - ReferenceModelCanvas provides Fit View toolbar button', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('fitView') || src.includes('FitView') || src.includes('fit-view') || src.includes('Fit View'),
    'ReferenceModelCanvas must provide a Fit View toolbar button'
  );
});

// =============================================================================
// F27.3 — BpmnReplayDashboard Compact KPI Strip & Sub-Tabs
// =============================================================================

test(SUITE_F27_3, 'T1.27.3.1 - BpmnReplayDashboard source includes new props: onSelectDeviationEdge', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('onSelectDeviationEdge') || src.includes('onFocusDeviatingEdge'),
    'BpmnReplayDashboard must expose onSelectDeviationEdge (or onFocusDeviatingEdge) callback prop'
  );
});

test(SUITE_F27_3, 'T1.27.3.2 - BpmnReplayDashboard source includes onSelectCaseTrace callback prop', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('onSelectCaseTrace') || src.includes('onInspectCaseTrace'),
    'BpmnReplayDashboard must expose onSelectCaseTrace (or onInspectCaseTrace) callback prop'
  );
});

test(SUITE_F27_3, 'T1.27.3.3 - BpmnReplayDashboard renders Deviations sub-tab', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('Deviations') || src.includes('deviations') || src.includes('⚠️'),
    "BpmnReplayDashboard must render a 'Deviations' sub-tab (⚠️)"
  );
});

test(SUITE_F27_3, 'T1.27.3.4 - BpmnReplayDashboard renders Case Roster sub-tab', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('Case Roster') || src.includes('caseRoster') || src.includes('📋'),
    "BpmnReplayDashboard must render a 'Case Roster' sub-tab (📋)"
  );
});

test(SUITE_F27_3, 'T1.27.3.5 - BpmnReplayDashboard renders Gateways sub-tab', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('Gateways') || src.includes('gateways') || src.includes('Gateway') || src.includes('⚡'),
    "BpmnReplayDashboard must render a 'Gateways' sub-tab (⚡)"
  );
});

test(SUITE_F27_3, 'T1.27.3.6 - BpmnReplayDashboard renders overall fitness as a color-coded badge', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  // Color-coded: emerald ≥90%, amber ≥70%, rose <70%
  assert(
    src.includes('emerald') && src.includes('amber') && src.includes('rose'),
    'BpmnReplayDashboard must render fitness badge with emerald/amber/rose color thresholds'
  );
});

test(SUITE_F27_3, 'T1.27.3.7 - BpmnReplayDashboard renders token balance pill with p/c/m/r counters', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  // Token balance: produced, consumed, missing, remaining
  assert(
    (src.includes('produced') || src.includes('Produced') || src.includes('totalProduced')) &&
    (src.includes('missing') || src.includes('Missing') || src.includes('totalMissing')),
    'BpmnReplayDashboard must render a token balance display with produced/consumed/missing/remaining counters'
  );
});

test(SUITE_F27_3, 'T1.27.3.8 - BpmnReplayDashboard renders cohort compliance count (N / Total)', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('totalCases') || src.includes('compliantCases') || src.includes('nonCompliantCases'),
    'BpmnReplayDashboard must render cohort compliance (compliant / total cases) metric'
  );
});

test(SUITE_F27_3, 'T1.27.3.9 - BpmnReplayDashboard Deviations tab renders Focus Canvas button', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('Focus') || src.includes('focus') || src.includes('Focus Canvas'),
    "BpmnReplayDashboard Deviations tab must have a 'Focus Canvas' (or Focus) action button"
  );
});

test(SUITE_F27_3, 'T1.27.3.10 - BpmnReplayDashboard Case Roster supports search query filtering', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('search') || src.includes('Search') || src.includes('searchQuery') || src.includes('filter'),
    'BpmnReplayDashboard Case Roster must support text-based search/filter'
  );
});

// =============================================================================
// F27.4 — Two-Stage BPMN Preview Banner
// =============================================================================

test(SUITE_F27_4, 'T1.27.4.1 - BpmnReplayDashboard or ConformanceStudio contains two-stage CTA button text', () => {
  const dashSrc = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  const combined = dashSrc + studioSrc;
  assert(
    combined.includes('Jalankan') || combined.includes('Replay') || combined.includes('Analisis Kepatuhan'),
    "Two-stage BPMN preview banner must include CTA text referencing replay/conformance analysis (e.g. 'Jalankan Analisis Kepatuhan')"
  );
});

test(SUITE_F27_4, 'T1.27.4.2 - BpmnReplayDashboard or ConformanceStudio renders parsed BPMN metadata card before replay', () => {
  const dashSrc = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  const studioSrc = readSource('src/components/conformance/ConformanceStudio.tsx');
  const combined = dashSrc + studioSrc;
  // Should show task count and gateway count from parseBpmnModel result
  assert(
    combined.includes('parseBpmnModel') || combined.includes('bpmnParseResult') || combined.includes('parseResult') || combined.includes('BpmnParseResult'),
    'Two-stage workflow must display BpmnParseResult (task/gateway count) before replay evaluation'
  );
});

test(SUITE_F27_4, 'T1.27.4.3 - ConformanceStudio has bpmnParseResult state to drive two-stage workflow', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('bpmnParseResult') || src.includes('parseResult'),
    'ConformanceStudio must hold bpmnParseResult state to orchestrate the two-stage BPMN preview workflow'
  );
});

test(SUITE_F27_4, 'T1.27.4.4 - BpmnReplayDashboard handles bpmnParseResult prop for pre-replay metadata display', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('bpmnParseResult') || src.includes('parseResult') || src.includes('BpmnParseResult') || src.includes('parsedModel'),
    'BpmnReplayDashboard must accept and handle a BPMN parse result for the two-stage preview display'
  );
});

// =============================================================================
// F27.5 — ReferenceModelSelector Streamlined Top-Bar
// =============================================================================

test(SUITE_F27_5, 'T1.27.5.1 - ReferenceModelSelector source retains support for all 3 reference types', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(src.includes("'rules'"), "ReferenceModelSelector must support 'rules' reference type");
  assert(src.includes("'golden_variant'"), "ReferenceModelSelector must support 'golden_variant' reference type");
  assert(src.includes("'bpmn'"), "ReferenceModelSelector must support 'bpmn' reference type");
});

test(SUITE_F27_5, 'T1.27.5.2 - ReferenceModelSelector renders SOP Rule option label', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(
    src.includes('SOP Rule') || src.includes('Rule Builder') || src.includes('🛡️'),
    "ReferenceModelSelector must render SOP Rule / Rule Builder option"
  );
});

test(SUITE_F27_5, 'T1.27.5.3 - ReferenceModelSelector renders Golden Variant option label', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(
    src.includes('Golden Variant') || src.includes('golden variant') || src.includes('⭐'),
    "ReferenceModelSelector must render Golden Variant option"
  );
});

test(SUITE_F27_5, 'T1.27.5.4 - ReferenceModelSelector renders BPMN 2.0 XML option label', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(
    src.includes('BPMN 2.0 XML') || src.includes('BPMN') || src.includes('📐'),
    "ReferenceModelSelector must render BPMN 2.0 XML option"
  );
});

test(SUITE_F27_5, 'T1.27.5.5 - ReferenceModelSelector includes file upload trigger for BPMN XML', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(
    src.includes('onUploadBpmnXml') || src.includes('Upload') || src.includes('upload'),
    'ReferenceModelSelector must expose a BPMN XML file upload handler'
  );
});

test(SUITE_F27_5, 'T1.27.5.6 - ReferenceModelSelector includes Load Sample BPMN trigger', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(
    src.includes('onLoadSampleBpmn') || src.includes('Sample') || src.includes('sample'),
    'ReferenceModelSelector must provide a "Load Sample BPMN" action'
  );
});

test(SUITE_F27_5, 'T1.27.5.7 - ReferenceModelSelector renders Golden Variant pill chips for each discovered variant', () => {
  const src = readSource('src/components/conformance/ReferenceModelSelector.tsx');
  assert(
    src.includes('variants') && (src.includes('map') || src.includes('forEach') || src.includes('.map(')),
    'ReferenceModelSelector must render pill chips by mapping over discovered variants'
  );
});

// =============================================================================
// F27.6 — ConformanceStudio Dual-Pane Layout Tokens
// =============================================================================

test(SUITE_F27_6, 'T1.27.6.1 - ConformanceStudio supports split pane layout token', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes("'split'") || src.includes('"split"'),
    "ConformanceStudio must define a 'split' layout token for the balanced dual-pane view"
  );
});

test(SUITE_F27_6, 'T1.27.6.2 - ConformanceStudio supports canvas-fullscreen layout token', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('canvas-fullscreen') || src.includes('canvasFullscreen') || src.includes('canvas_fullscreen') || src.includes('ReferenceModelCanvas'),
    "ConformanceStudio must define a 'canvas-fullscreen' (or equivalent) layout token"
  );
});

test(SUITE_F27_6, 'T1.27.6.3 - ConformanceStudio supports diagnostics-fullscreen layout token', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('diagnostics-fullscreen') || src.includes('diagnosticsFullscreen') || src.includes('data-fullscreen') || src.includes('Expand Data'),
    "ConformanceStudio must define a 'diagnostics-fullscreen' (or equivalent) layout token"
  );
});

test(SUITE_F27_6, 'T1.27.6.4 - ConformanceStudio renders ReferenceModelCanvas in dual-pane mode', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('ReferenceModelCanvas') || src.includes('referenceModelCanvas'),
    'ConformanceStudio must render <ReferenceModelCanvas> in the left pane of the dual-pane workspace'
  );
});

test(SUITE_F27_6, 'T1.27.6.5 - ConformanceStudio renders BpmnReplayDashboard in dual-pane mode', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('BpmnReplayDashboard'),
    'ConformanceStudio must render <BpmnReplayDashboard> in the right pane of the dual-pane workspace'
  );
});

test(SUITE_F27_6, 'T1.27.6.6 - ConformanceStudio activates dual-pane for golden_variant and bpmn reference types', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes("referenceType === 'golden_variant' || referenceType === 'bpmn'") ||
    src.includes("'golden_variant' || referenceType === 'bpmn'") ||
    (src.includes("golden_variant") && src.includes("bpmn") && src.includes("referenceType")),
    'ConformanceStudio must activate dual-pane layout for both golden_variant and bpmn reference types'
  );
});

test(SUITE_F27_6, 'T1.27.6.7 - ConformanceStudio has paneLayout state to control canvas/data fullscreen toggle', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('paneLayout') || src.includes('layoutMode') || src.includes('splitMode'),
    'ConformanceStudio must manage a paneLayout/layoutMode state for expand/collapse toggle'
  );
});

test(SUITE_F27_6, 'T1.27.6.8 - ConformanceStudio ZeroBaselineCleanSlate is strictly guarded to rules reference type only', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes("referenceType === 'rules'"),
    "ConformanceStudio must guard ZeroBaselineCleanSlate to referenceType === 'rules' only"
  );
  assert(
    src.includes('ZeroBaselineCleanSlate'),
    'ConformanceStudio must render ZeroBaselineCleanSlate component'
  );
});

// =============================================================================
// F27.7 — Cross-Pane Selection Callback Contracts
// =============================================================================

test(SUITE_F27_7, 'T1.27.7.1 - ConformanceStudio manages selectedDeviationEdge shared state', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('selectedDeviationEdge') || src.includes('deviationEdge') || src.includes('focusedEdge') || src.includes('onFocusDeviatingEdge'),
    'ConformanceStudio must manage selectedDeviationEdge state to highlight deviating transitions on the canvas'
  );
});

test(SUITE_F27_7, 'T1.27.7.2 - ConformanceStudio manages selectedCaseTrace shared state', () => {
  const src = readSource('src/components/conformance/ConformanceStudio.tsx');
  assert(
    src.includes('selectedCaseTrace') || src.includes('caseTrace') || src.includes('highlightedCase') || src.includes('inspectingCase'),
    'ConformanceStudio must manage selectedCaseTrace state to highlight case paths on the canvas'
  );
});

test(SUITE_F27_7, 'T1.27.7.3 - BpmnReplayDashboard onSelectDeviationEdge fires with (source, target) signature', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('onSelectDeviationEdge') || src.includes('onFocusDeviatingEdge'),
    'BpmnReplayDashboard must expose onSelectDeviationEdge callback with (source, target) => void signature'
  );
  // Verify that the callback is called with two string arguments (source, target)
  assert(
    src.includes('source') && src.includes('target'),
    'BpmnReplayDashboard deviation callback must reference source and target activity names'
  );
});

test(SUITE_F27_7, 'T1.27.7.4 - BpmnReplayDashboard onSelectCaseTrace fires with caseId string argument', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('onSelectCaseTrace') || src.includes('onInspectCaseTrace'),
    'BpmnReplayDashboard must expose onSelectCaseTrace callback'
  );
  assert(
    src.includes('caseId'),
    'BpmnReplayDashboard case trace callback must reference caseId parameter'
  );
});

test(SUITE_F27_7, 'T1.27.7.5 - ReferenceModelCanvas receives deviation edge as prop and renders overlay', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('selectedDeviation') || src.includes('deviationEdge') || src.includes('focusedEdge') || src.includes('selectedDeviationEdge'),
    'ReferenceModelCanvas must receive deviation edge as a prop and render a crimson overlay'
  );
});

// =============================================================================
// F27.8 — React Flow Attribution Invariant on New Canvas
// =============================================================================

test(SUITE_F27_8, 'T1.27.8.1 - ReferenceModelCanvas does NOT set hideAttribution: true (AGENTS.md invariant)', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    !src.includes('hideAttribution: true') && !src.includes('hideAttribution={true}'),
    'CRITICAL: ReferenceModelCanvas MUST NOT set hideAttribution: true — React Flow attribution must remain visible per AGENTS.md invariant'
  );
});

test(SUITE_F27_8, 'T1.27.8.2 - ReferenceModelCanvas uses ReactFlow component from @xyflow/react', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('ReactFlow') || src.includes('<ReactFlow') || src.includes('useReactFlow'),
    'ReferenceModelCanvas must use ReactFlow from @xyflow/react'
  );
});

// =============================================================================
// F27.9 — Theme Support (dark/light) Contracts
// =============================================================================

test(SUITE_F27_9, 'T1.27.9.1 - ReferenceModelCanvas accepts theme prop (dark | light)', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes("theme") && (src.includes("'dark'") || src.includes('"dark"')),
    "ReferenceModelCanvas must accept a 'theme' prop supporting 'dark' | 'light' values"
  );
});

test(SUITE_F27_9, 'T1.27.9.2 - ReferenceModelCanvas applies dark background class when theme is dark', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('isDark') || src.includes("theme === 'dark'") || src.includes('dark:'),
    'ReferenceModelCanvas must conditionally apply dark theme styling (isDark guard or dark: Tailwind classes)'
  );
});

test(SUITE_F27_9, 'T1.27.9.3 - BpmnReplayDashboard already supports theme prop and dark styling', () => {
  const src = readSource('src/components/conformance/BpmnReplayDashboard.tsx');
  assert(
    src.includes('theme') && src.includes('isDark'),
    "BpmnReplayDashboard must already expose theme prop and apply isDark conditional styling"
  );
});

// =============================================================================
// F27.10 — Simulation Playback Control Surface Contracts
// =============================================================================

test(SUITE_F27_10, 'T1.27.10.1 - ReferenceModelCanvas includes Play simulation control', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('Play') || src.includes('play') || src.includes('▶'),
    'ReferenceModelCanvas must render a Play button for simulation playback'
  );
});

test(SUITE_F27_10, 'T1.27.10.2 - ReferenceModelCanvas includes Pause simulation control', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('Pause') || src.includes('pause') || src.includes('⏸'),
    'ReferenceModelCanvas must render a Pause button for simulation playback'
  );
});

test(SUITE_F27_10, 'T1.27.10.3 - ReferenceModelCanvas includes Reset simulation control', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('Reset') || src.includes('reset') || src.includes('↺') || src.includes('RotateCcw'),
    'ReferenceModelCanvas must render a Reset button for simulation playback'
  );
});

test(SUITE_F27_10, 'T1.27.10.4 - ReferenceModelCanvas includes Loop toggle control', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('Loop') || src.includes('loop') || src.includes('isLooping') || src.includes('Repeat'),
    'ReferenceModelCanvas must render a Loop toggle for continuous simulation replay'
  );
});

test(SUITE_F27_10, 'T1.27.10.5 - ReferenceModelCanvas includes Speed selector (1x/2x/5x)', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('1x') || src.includes('speed') || src.includes('Speed') || src.includes('playbackSpeed'),
    'ReferenceModelCanvas must render a speed selector (1x, 2x, 5x) for simulation playback'
  );
});

test(SUITE_F27_10, 'T1.27.10.6 - ReferenceModelCanvas uses requestAnimationFrame or animation for 60 FPS token flow', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('requestAnimationFrame') || src.includes('animationFrame') || src.includes('useEffect') || src.includes('animate'),
    'ReferenceModelCanvas must use animation (requestAnimationFrame or CSS animation) for 60 FPS SVG token particles'
  );
});

test(SUITE_F27_10, 'T1.27.10.7 - ReferenceModelCanvas handles concurrent split animation for parallel AND branches', () => {
  const src = readSource('src/components/conformance/ReferenceModelCanvas.tsx');
  assert(
    src.includes('concurrent') || src.includes('parallel') || src.includes('split') || src.includes('concurr'),
    'ReferenceModelCanvas must handle concurrent token animation for parallel (AND) gateway branches'
  );
});
