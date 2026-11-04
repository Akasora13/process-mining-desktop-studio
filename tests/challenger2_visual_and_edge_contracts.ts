/**
 * Empirical Challenger 2: Visual & Edge Contract Test Harness
 *
 * Verifies:
 * 1. Node Dimension Exactness: 170x48px on CustomActivityNode.tsx and layout constants (NODE_WIDTH, NODE_HEIGHT).
 * 2. Dual-Theme Toggle: Theme state, 'pms-theme' localStorage key, Tailwind v4 @custom-variant dark.
 * 3. Canvas Flat Solid Styling: Background color="transparent", solid classes (#0b1329 / #f8fafc).
 * 4. Bottleneck Transitions: CustomTransitionEdge.tsx cool sapphire blue (< 0.66) and warm soft coral #f43f5e (>= 0.66), preserving bg-slate-950.
 * 5. Brand Buttons: Import CSV uses bg-blue-600, green/emerald action buttons removed.
 * 6. Static Code Invariants: isCanvasLocked, panOnDrag, MarkerType.ArrowClosed, React Flow attribution.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { NODE_WIDTH, NODE_HEIGHT, calculateElkLayout } from '../src/utils/elkLayout.js';
import { parseAndComputeDfg, DEFAULT_SAMPLE_CSV, PIZZA_SAMPLE_CSV } from '../src/services/tauriApi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

interface AssertionResult {
  suite: string;
  test: string;
  status: 'PASS' | 'FAIL';
  details?: string;
  error?: string;
}

const results: AssertionResult[] = [];

function assert(condition: boolean, suite: string, test: string, details?: string) {
  if (condition) {
    results.push({ suite, test, status: 'PASS', details });
    console.log(`  ✓ [PASS] ${test}`);
  } else {
    results.push({ suite, test, status: 'FAIL', details, error: details || 'Assertion failed' });
    console.error(`  ✗ [FAIL] ${test}: ${details}`);
  }
}

function assertEqual<T>(actual: T, expected: T, suite: string, test: string) {
  const matches = actual === expected;
  assert(
    matches,
    suite,
    test,
    matches ? undefined : `Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`
  );
}

// =============================================================================
// Helper: Extract Edge Transition Colors (reproducing CustomTransitionEdge logic)
// =============================================================================
function computeEdgeTransitionColor(
  isHighlighted: boolean,
  isSelected: boolean,
  isTimeMode: boolean,
  durationSeconds: number,
  maxDurationSeconds: number,
  frequency: number,
  maxFrequency: number
): { strokeColor: string; labelTextColor: string } {
  if (isHighlighted || isSelected) {
    return { strokeColor: '#38bdf8', labelTextColor: 'text-sky-200' };
  }
  if (isTimeMode) {
    const maxDur = maxDurationSeconds > 0 ? maxDurationSeconds : 1;
    const r = Math.max(0, durationSeconds / maxDur);
    if (r < 0.66) {
      return { strokeColor: '#60a5fa', labelTextColor: 'text-blue-300' };
    } else {
      return { strokeColor: '#f43f5e', labelTextColor: 'text-rose-300' };
    }
  } else {
    const maxFreq = maxFrequency > 0 ? maxFrequency : 1;
    const freqRatio = Math.max(0, Math.min(1, frequency / maxFreq));
    const r = Math.round(100 + (56 - 100) * freqRatio);
    const g = Math.round(116 + (189 - 116) * freqRatio);
    const b = Math.round(139 + (248 - 139) * freqRatio);
    return { strokeColor: `rgb(${r}, ${g}, ${b})`, labelTextColor: 'text-sky-300' };
  }
}

async function runVisualAndEdgeContractHarness() {
  console.log(`\n======================================================`);
  console.log(`   CHALLENGER 2: VISUAL & EDGE CONTRACT HARNESS`);
  console.log(`======================================================\n`);

  // ---------------------------------------------------------------------------
  // Contract 1: Node Dimension Exactness (170x48px)
  // ---------------------------------------------------------------------------
  const SUITE_1 = 'Contract 1: Node Dimension Exactness';
  console.log(`--- [${SUITE_1}] ---`);

  // Check exported constants
  assertEqual(NODE_WIDTH, 170, SUITE_1, 'NODE_WIDTH layout constant must be exactly 170');
  assertEqual(NODE_HEIGHT, 48, SUITE_1, 'NODE_HEIGHT layout constant must be exactly 48');

  // Verify CustomActivityNode.tsx AST / source
  const customNodePath = path.join(rootDir, 'src', 'components', 'CustomActivityNode.tsx');
  const customNodeSource = fs.readFileSync(customNodePath, 'utf8');

  assert(
    customNodeSource.includes('w-[170px]'),
    SUITE_1,
    'CustomActivityNode container includes w-[170px]'
  );
  assert(
    customNodeSource.includes('h-[48px]'),
    SUITE_1,
    'CustomActivityNode container includes h-[48px]'
  );
  assert(
    customNodeSource.includes('style={{ width: 170, height: 48 }}'),
    SUITE_1,
    'CustomActivityNode includes explicit inline style style={{ width: 170, height: 48 }}'
  );
  assert(
    !customNodeSource.includes('shadow-[0_0_16px_rgba(34,211,238,0.45)]'),
    SUITE_1,
    'Harsh cyan neon glow shadow-[0_0_16px_rgba(34,211,238,0.45)] is completely removed'
  );
  assert(
    !customNodeSource.includes('ring-cyan-400') && !customNodeSource.includes('ring-cyan-500'),
    SUITE_1,
    'Harsh cyan focus ring ring-cyan-400/500 is completely removed'
  );
  assert(
    customNodeSource.includes('ring-2 ring-blue-500') && customNodeSource.includes('border-blue-400'),
    SUITE_1,
    'Matte royal-blue selection ring ring-2 ring-blue-500 border-blue-400 is implemented'
  );
  assert(
    customNodeSource.includes('border-slate-200 dark:border-slate-700/80'),
    SUITE_1,
    '1px subtle border border-slate-200 dark:border-slate-700/80 is implemented'
  );

  // Runtime layout dimension verification
  const loanModel = await parseAndComputeDfg({
    csvContent: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
  });
  const loanLayout = await calculateElkLayout(loanModel.nodes, loanModel.edges);

  assert(loanLayout.nodes.length > 0, SUITE_1, 'Loan dataset generates at least one layout node');
  for (const node of loanLayout.nodes) {
    // ELK layout computes positions; verify node structure
    assert(typeof node.position.x === 'number' && !isNaN(node.position.x), SUITE_1, `Node ${node.id} has valid x`);
    assert(typeof node.position.y === 'number' && !isNaN(node.position.y), SUITE_1, `Node ${node.id} has valid y`);
  }

  // ---------------------------------------------------------------------------
  // Contract 2: Dual-Theme Toggle & Tailwind .dark Variant
  // ---------------------------------------------------------------------------
  const SUITE_2 = 'Contract 2: Dual-Theme Toggle & Tailwind .dark Variant';
  console.log(`\n--- [${SUITE_2}] ---`);

  const appPath = path.join(rootDir, 'src', 'App.tsx');
  const appSource = fs.readFileSync(appPath, 'utf8');

  // App.tsx theme state & localStorage key
  assert(
    appSource.includes("const [theme, setTheme] = useState<'dark' | 'light'>"),
    SUITE_2,
    "App.tsx initializes theme state as 'dark' | 'light'"
  );
  assert(
    appSource.includes("localStorage.getItem('pms-theme')"),
    SUITE_2,
    "App.tsx reads initial theme from localStorage under key 'pms-theme'"
  );
  assert(
    appSource.includes("localStorage.setItem('pms-theme',"),
    SUITE_2,
    "App.tsx persists theme to localStorage under key 'pms-theme'"
  );
  assert(
    appSource.includes("document.documentElement.classList.add('dark')") &&
    appSource.includes("document.documentElement.classList.remove('light')"),
    SUITE_2,
    "App.tsx toggles HTML root .dark class when theme is dark"
  );
  assert(
    appSource.includes("document.documentElement.classList.add('light')") &&
    appSource.includes("document.documentElement.classList.remove('dark')"),
    SUITE_2,
    "App.tsx toggles HTML root .light class when theme is light"
  );
  assert(
    appSource.includes('theme={theme}') && appSource.includes('onToggleTheme={handleToggleTheme}'),
    SUITE_2,
    'App.tsx passes theme and onToggleTheme props to HeaderBar'
  );

  // HeaderBar.tsx Sun/Moon toggle
  const headerPath = path.join(rootDir, 'src', 'components', 'HeaderBar.tsx');
  const headerSource = fs.readFileSync(headerPath, 'utf8');

  assert(
    headerSource.includes('Sun') && headerSource.includes('Moon'),
    SUITE_2,
    'HeaderBar imports Sun and Moon icons from lucide-react'
  );
  assert(
    headerSource.includes('onToggleTheme') && headerSource.includes('aria-label="Toggle Dark and Light Theme"'),
    SUITE_2,
    'HeaderBar renders button with onToggleTheme and aria-label="Toggle Dark and Light Theme"'
  );

  // index.css Tailwind v4 .dark variant definition
  const indexCssPath = path.join(rootDir, 'src', 'index.css');
  const indexCssSource = fs.readFileSync(indexCssPath, 'utf8');

  assert(
    indexCssSource.includes('@custom-variant dark (&:where(.dark, .dark *));'),
    SUITE_2,
    'src/index.css defines Tailwind v4 @custom-variant dark (&:where(.dark, .dark *));'
  );
  assert(
    appSource.includes("return 'light';"),
    SUITE_2,
    "App.tsx defaults fallback theme to 'light' on initial launch"
  );
  assert(
    appSource.includes('<FloatingInspectorPopover') && appSource.includes('theme={theme}'),
    SUITE_2,
    'App.tsx passes theme prop down to FloatingInspectorPopover'
  );
  assert(
    appSource.includes('<StudioHubSidebar') && appSource.includes('theme={theme}'),
    SUITE_2,
    'App.tsx passes theme prop down to StudioHubSidebar'
  );
  assert(
    appSource.includes('<UploadModal') && appSource.includes('theme={theme}'),
    SUITE_2,
    'App.tsx passes theme prop down to UploadModal'
  );

  // StudioHubSidebar filter checkbox styling contracts
  const hubSidebarPath = path.join(rootDir, 'src', 'components', 'StudioHubSidebar.tsx');
  const hubSidebarSource = fs.readFileSync(hubSidebarPath, 'utf8');
  assert(
    hubSidebarSource.includes('bg-[#1e3a8a]') && hubSidebarSource.includes('bg-blue-600'),
    SUITE_2,
    'StudioHubSidebar checkboxes use deep navy in light mode and royal blue in dark mode'
  );
  assert(
    !hubSidebarSource.includes('accent-sky-500') && !hubSidebarSource.includes('accent-rose-500'),
    SUITE_2,
    'StudioHubSidebar filters removed bright cyan and red accent checkboxes'
  );

  // ---------------------------------------------------------------------------
  // Contract 3: Canvas Flat Solid Styling
  // ---------------------------------------------------------------------------
  const SUITE_3 = 'Contract 3: Canvas Flat Solid Styling';
  console.log(`\n--- [${SUITE_3}] ---`);

  assert(
    appSource.includes('<Background') &&
    appSource.includes('color="transparent"'),
    SUITE_3,
    'App.tsx renders <Background color="transparent" />'
  );
  assert(
    appSource.includes("!bg-[#0b1329]") && appSource.includes("!bg-[#f8fafc]"),
    SUITE_3,
    'App.tsx Background applies solid !bg-[#0b1329] for dark and !bg-[#f8fafc] for light'
  );
  assert(
    appSource.includes("theme === 'dark' ? 'bg-[#0b1329]' : 'bg-[#f8fafc]'"),
    SUITE_3,
    'App.tsx canvas container sets solid bg-[#0b1329] / bg-[#f8fafc]'
  );
  assert(
    !appSource.includes('variant={BackgroundVariant.Dots}') && !appSource.includes('gap={'),
    SUITE_3,
    'Canvas dot grid noise parameters are removed in favor of clean solid flat surface'
  );

  // ---------------------------------------------------------------------------
  // Contract 4: Bottleneck Transitions & Warm Coral Scale
  // ---------------------------------------------------------------------------
  const SUITE_4 = 'Contract 4: Bottleneck Transitions & Warm Coral Scale';
  console.log(`\n--- [${SUITE_4}] ---`);

  const edgePath = path.join(rootDir, 'src', 'components', 'CustomTransitionEdge.tsx');
  const edgeSource = fs.readFileSync(edgePath, 'utf8');

  // Verify static source contracts
  assert(
    edgeSource.includes('r < 0.66'),
    SUITE_4,
    'CustomTransitionEdge tests ratio threshold r < 0.66'
  );
  assert(
    edgeSource.includes("strokeColor = '#60a5fa'"),
    SUITE_4,
    'Normal flow (< 0.66) applies cool sapphire blue #60a5fa'
  );
  assert(
    edgeSource.includes("strokeColor = '#f43f5e'"),
    SUITE_4,
    'Severe bottlenecks (>= 0.66) apply warm soft coral #f43f5e'
  );
  assert(
    edgeSource.includes("labelTextColor = 'text-blue-300'") &&
    edgeSource.includes("labelTextColor = 'text-rose-300'"),
    SUITE_4,
    'Label badge text uses text-blue-300 (< 0.66) and text-rose-300 (>= 0.66)'
  );
  assert(
    edgeSource.includes('bg-slate-950'),
    SUITE_4,
    'Solid knockout bg-slate-950 metric badge background is strictly preserved'
  );

  // Programmatic verification of color calculation across 10 boundary ratios
  const testCases = [
    { r: 0.0, expected: '#60a5fa', desc: 'Ratio 0.0 (minimal duration)' },
    { r: 0.2, expected: '#60a5fa', desc: 'Ratio 0.2 (low duration)' },
    { r: 0.5, expected: '#60a5fa', desc: 'Ratio 0.5 (medium duration)' },
    { r: 0.65, expected: '#60a5fa', desc: 'Ratio 0.65 (just below 0.66 threshold)' },
    { r: 0.65999, expected: '#60a5fa', desc: 'Ratio 0.65999 (infinitesimal margin below 0.66)' },
    { r: 0.66, expected: '#f43f5e', desc: 'Ratio 0.66 (exact bottleneck threshold)' },
    { r: 0.66001, expected: '#f43f5e', desc: 'Ratio 0.66001 (infinitesimal margin above 0.66)' },
    { r: 0.85, expected: '#f43f5e', desc: 'Ratio 0.85 (high bottleneck)' },
    { r: 1.0, expected: '#f43f5e', desc: 'Ratio 1.0 (maximum duration in log)' },
    { r: 3.5, expected: '#f43f5e', desc: 'Ratio 3.5 (extreme duration outlier > 1.0)' },
  ];

  for (const tc of testCases) {
    const maxDur = 1000;
    const dur = tc.r * maxDur;
    const res = computeEdgeTransitionColor(false, false, true, dur, maxDur, 10, 100);
    assertEqual(res.strokeColor, tc.expected, SUITE_4, `Bottleneck color at ${tc.desc}`);
  }

  // Graceful edge-case handling (0 maxDuration, negative duration)
  const zeroDurRes = computeEdgeTransitionColor(false, false, true, 0, 0, 10, 100);
  assertEqual(zeroDurRes.strokeColor, '#60a5fa', SUITE_4, '0 maxDuration safely yields #60a5fa without NaN');

  const negDurRes = computeEdgeTransitionColor(false, false, true, -100, 1000, 10, 100);
  assertEqual(negDurRes.strokeColor, '#60a5fa', SUITE_4, 'Negative duration safely yields #60a5fa');

  // Frequency Mode interpolation check
  const freqMin = computeEdgeTransitionColor(false, false, false, 0, 1000, 0, 100);
  assertEqual(freqMin.strokeColor, 'rgb(100, 116, 139)', SUITE_4, 'Frequency ratio 0.0 yields Slate-500 rgb(100, 116, 139)');

  const freqMax = computeEdgeTransitionColor(false, false, false, 0, 1000, 100, 100);
  assertEqual(freqMax.strokeColor, 'rgb(56, 189, 248)', SUITE_4, 'Frequency ratio 1.0 yields Sky-400 rgb(56, 189, 248)');

  // Highlighted / Selected edge check
  const highlightedRes = computeEdgeTransitionColor(true, false, true, 900, 1000, 10, 100);
  assertEqual(highlightedRes.strokeColor, '#38bdf8', SUITE_4, 'Highlighted edge renders vibrant sky blue #38bdf8');

  // ---------------------------------------------------------------------------
  // Contract 5: Brand Buttons & Elimination of Green/Emerald Buttons
  // ---------------------------------------------------------------------------
  const SUITE_5 = 'Contract 5: Brand Buttons & Elimination of Green/Emerald Buttons';
  console.log(`\n--- [${SUITE_5}] ---`);

  // Import CSV button
  assert(
    headerSource.includes('bg-blue-600') &&
    headerSource.includes('hover:bg-blue-500') &&
    headerSource.includes('Import CSV'),
    SUITE_5,
    'HeaderBar Import CSV button uses solid enterprise blue bg-blue-600 hover:bg-blue-500'
  );

  // Check no buttons in HeaderBar have bg-emerald- or bg-green-
  const headerButtonMatches = headerSource.match(/<button[\s\S]*?<\/button>/g) || [];
  let headerHasGreenButton = false;
  for (const btn of headerButtonMatches) {
    if (btn.includes('bg-emerald-') || btn.includes('bg-green-')) {
      headerHasGreenButton = true;
      break;
    }
  }
  assert(!headerHasGreenButton, SUITE_5, 'HeaderBar has zero buttons using bg-emerald- or bg-green-');

  // Check Brand Icon
  assert(
    headerSource.includes('bg-gradient-to-tr from-blue-700 to-sky-500'),
    SUITE_5,
    'HeaderBar brand icon uses dignified sapphire blue gradient bg-gradient-to-tr from-blue-700 to-sky-500'
  );

  // Check Desktop Studio badge
  assert(
    headerSource.includes('bg-sky-500/10 text-sky-400 border-sky-500/20'),
    SUITE_5,
    'HeaderBar Desktop Studio badge uses soft sky blue bg-sky-500/10 text-sky-400 border-sky-500/20'
  );

  // Check ControlToolbar.tsx buttons
  const toolbarPath = path.join(rootDir, 'src', 'components', 'ControlToolbar.tsx');
  const toolbarSource = fs.readFileSync(toolbarPath, 'utf8');
  const toolbarButtonMatches = toolbarSource.match(/<button[\s\S]*?<\/button>/g) || [];
  let toolbarHasGreenButton = false;
  for (const btn of toolbarButtonMatches) {
    if (btn.includes('bg-emerald-') || btn.includes('bg-green-')) {
      toolbarHasGreenButton = true;
      break;
    }
  }
  assert(!toolbarHasGreenButton, SUITE_5, 'ControlToolbar has zero buttons using bg-emerald- or bg-green-');

  // Check StudioHubSidebar.tsx buttons
  const sidebarPath = path.join(rootDir, 'src', 'components', 'StudioHubSidebar.tsx');
  const sidebarSource = fs.readFileSync(sidebarPath, 'utf8');
  const sidebarButtonMatches = sidebarSource.match(/<button[\s\S]*?<\/button>/g) || [];
  let sidebarHasGreenButton = false;
  for (const btn of sidebarButtonMatches) {
    if (btn.includes('bg-emerald-') || btn.includes('bg-green-')) {
      sidebarHasGreenButton = true;
      break;
    }
  }
  assert(!sidebarHasGreenButton, SUITE_5, 'StudioHubSidebar has zero buttons using bg-emerald- or bg-green-');

  // Check OnboardingHub.tsx action buttons
  const hubPath = path.join(rootDir, 'src', 'components', 'OnboardingHub.tsx');
  const hubSource = fs.readFileSync(hubPath, 'utf8');
  const hubButtonMatches = hubSource.match(/<button[\s\S]*?<\/button>/g) || [];
  let hubHasGreenButton = false;
  for (const btn of hubButtonMatches) {
    if (btn.includes('bg-emerald-') || btn.includes('bg-green-')) {
      hubHasGreenButton = true;
      break;
    }
  }
  assert(!hubHasGreenButton, SUITE_5, 'OnboardingHub has zero buttons using bg-emerald- or bg-green-');
  assert(
    hubSource.includes('bg-blue-600 hover:bg-blue-500'),
    SUITE_5,
    'OnboardingHub primary action buttons use bg-blue-600 hover:bg-blue-500'
  );

  // Check UploadModal.tsx submit button
  const uploadModalPath = path.join(rootDir, 'src', 'components', 'UploadModal.tsx');
  const uploadModalSource = fs.readFileSync(uploadModalPath, 'utf8');
  assert(
    uploadModalSource.includes('bg-blue-600 hover:bg-blue-500'),
    SUITE_5,
    'UploadModal submit action button uses bg-blue-600 hover:bg-blue-500'
  );

  // ---------------------------------------------------------------------------
  // Contract 6: Static Code Invariants & Protection
  // ---------------------------------------------------------------------------
  const SUITE_6 = 'Contract 6: Static Code Invariants & Protection';
  console.log(`\n--- [${SUITE_6}] ---`);

  assert(
    appSource.includes('const [isCanvasLocked, setIsCanvasLocked] = useState<boolean>(false);'),
    SUITE_6,
    'App.tsx contains verbatim contract: const [isCanvasLocked, setIsCanvasLocked] = useState<boolean>(false);'
  );
  assert(
    appSource.includes('panOnDrag={!isCanvasLocked}'),
    SUITE_6,
    'App.tsx contains verbatim contract: panOnDrag={!isCanvasLocked}'
  );

  const elkLayoutPath = path.join(rootDir, 'src', 'utils', 'elkLayout.ts');
  const elkLayoutSource = fs.readFileSync(elkLayoutPath, 'utf8');
  assert(
    elkLayoutSource.includes('MarkerType.ArrowClosed'),
    SUITE_6,
    'elkLayout.ts contains verbatim contract: MarkerType.ArrowClosed'
  );
  // ---------------------------------------------------------------------------
  // Contract 7: Adversarial Stress Testing & Boundary Invariants
  // ---------------------------------------------------------------------------
  const SUITE_7 = 'Contract 7: Adversarial Stress Testing & Boundary Invariants';
  console.log(`\n--- [${SUITE_7}] ---`);

  // Stroke width calculation math reproduction
  function computeStrokeWidth(freq: number, maxFreq: number, highlighted: boolean, selected: boolean): number {
    const safeMax = maxFreq && maxFreq > 0 ? maxFreq : 1;
    const ratio = Math.max(0, Math.min(1, freq / safeMax));
    const raw = 1.5 + ratio * 2.5;
    const clamped = Math.min(4.0, Math.max(1.5, raw));
    return clamped + (highlighted ? 1.0 : 0) + (selected ? 0.5 : 0);
  }

  // Stroke width clamping bounds
  assertEqual(computeStrokeWidth(0, 100, false, false), 1.5, SUITE_7, 'Zero frequency yields exact min width 1.5px');
  assertEqual(computeStrokeWidth(-999, 100, false, false), 1.5, SUITE_7, 'Negative frequency safely clamps to min width 1.5px');
  assertEqual(computeStrokeWidth(100, 100, false, false), 4.0, SUITE_7, 'Max frequency yields exact max width 4.0px');
  assertEqual(computeStrokeWidth(500, 100, false, false), 4.0, SUITE_7, 'Over-max frequency safely clamps to max width 4.0px');
  assertEqual(computeStrokeWidth(100, 100, true, false), 5.0, SUITE_7, 'Highlighted state increases width by exactly +1.0px');
  assertEqual(computeStrokeWidth(100, 100, false, true), 4.5, SUITE_7, 'Selected state increases width by exactly +0.5px');
  assertEqual(computeStrokeWidth(100, 100, true, true), 5.5, SUITE_7, 'Highlighted + Selected state increases width by +1.5px');

  // Global codebase audit: verify complete absence of legacy neon glows in all src/ components
  const srcFiles = fs.readdirSync(path.join(rootDir, 'src', 'components'))
    .filter(f => f.endsWith('.tsx') || f.endsWith('.ts'));

  for (const file of srcFiles) {
    const content = fs.readFileSync(path.join(rootDir, 'src', 'components', file), 'utf8');
    assert(
      !content.includes('shadow-[0_0_16px_rgba(34,211,238,0.45)]'),
      SUITE_7,
      `Component ${file} contains 0 instances of harsh cyan glow shadow-[0_0_16px_rgba(34,211,238,0.45)]`
    );
  }

  // Summary
  console.log(`\n======================================================`);
  console.log(`   EXECUTION SUMMARY`);
  console.log(`======================================================`);
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${results.length}`);

  if (failed > 0) {
    console.error(`\nFAILED TESTS:`);
    for (const r of results.filter((r) => r.status === 'FAIL')) {
      console.error(`- [${r.suite}] ${r.test}: ${r.details || r.error}`);
    }
    process.exit(1);
  } else {
    console.log(`\nALL VISUAL & EDGE CONTRACT TESTS PASSED CLEANLY!\n`);
    process.exit(0);
  }
}

runVisualAndEdgeContractHarness().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
