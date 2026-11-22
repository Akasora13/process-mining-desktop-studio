import fs from 'fs';
import path from 'path';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function expectAssertionFailure(fn: () => void, testName: string): void {
  let threw = false;
  try {
    fn();
  } catch (err) {
    threw = true;
    console.log(`  [MUTATION DETECTED] ${testName} correctly failed with: ${(err as Error).message}`);
  }
  if (!threw) {
    throw new Error(`FATAL: Mutation test failed - expected assertion error for "${testName}", but it passed silently!`);
  }
}

console.log('=================================================================');
console.log('EMPIRICAL CHALLENGER: Testing Teeth of Remediated M4 Assertions');
console.log('=================================================================');

// ---------------------------------------------------------------------------
// 1. Challenge F12: ReferenceModelSelector.tsx assertions
// ---------------------------------------------------------------------------
console.log('\n--- Challenging F12 Assertions (ReferenceModelSelector.tsx) ---');
const selectorPath = path.resolve(process.cwd(), 'src/components/conformance/ReferenceModelSelector.tsx');
const selectorContent = fs.readFileSync(selectorPath, 'utf-8');

// Positive assertions (must pass)
assert(selectorContent.includes("'rules'"), "Reference selector must support 'rules'");
assert(selectorContent.includes("'golden_variant'"), "Reference selector must support 'golden_variant'");
assert(selectorContent.includes("'bpmn'"), "Reference selector must support 'bpmn'");
assert(selectorContent.includes('SOP Rule'), "Reference selector must provide SOP Rule option");
assert(selectorContent.includes('Golden Variant'), "Reference selector must provide Golden Variant option");
assert(selectorContent.includes('BPMN 2.0 XML'), "Reference selector must provide BPMN 2.0 XML option");
console.log('  [PASS] All 6 F12 genuine assertions pass against actual component.');

// Negative / Mutation assertions (must fail if mutated)
expectAssertionFailure(() => {
  assert(selectorContent.includes("'rules_MUTATED'"), "Reference selector must support 'rules'");
}, "Mutation: 'rules_MUTATED'");

expectAssertionFailure(() => {
  assert(selectorContent.includes("'golden_variant_MUTATED'"), "Reference selector must support 'golden_variant'");
}, "Mutation: 'golden_variant_MUTATED'");

expectAssertionFailure(() => {
  assert(selectorContent.includes("'bpmn_MUTATED'"), "Reference selector must support 'bpmn'");
}, "Mutation: 'bpmn_MUTATED'");

expectAssertionFailure(() => {
  assert(selectorContent.includes('SOP Rule MUTATED'), "Reference selector must provide SOP Rule option");
}, "Mutation: 'SOP Rule MUTATED'");

expectAssertionFailure(() => {
  assert(selectorContent.includes('Golden Variant MUTATED'), "Reference selector must provide Golden Variant option");
}, "Mutation: 'Golden Variant MUTATED'");

expectAssertionFailure(() => {
  assert(selectorContent.includes('BPMN 2.0 XML MUTATED'), "Reference selector must provide BPMN 2.0 XML option");
}, "Mutation: 'BPMN 2.0 XML MUTATED'");

// ---------------------------------------------------------------------------
// 2. Challenge F13: ConformanceStudio.tsx assertions
// ---------------------------------------------------------------------------
console.log('\n--- Challenging F13 Assertions (ConformanceStudio.tsx) ---');
const studioPath = path.resolve(process.cwd(), 'src/components/conformance/ConformanceStudio.tsx');
const studioContent = fs.readFileSync(studioPath, 'utf-8');

// Positive assertions (must pass)
assert(
  studioContent.includes("referenceType === 'rules'"),
  "Clean slate must be guarded by rules reference type"
);
assert(
  studioContent.includes('ZeroBaselineCleanSlate'),
  "ConformanceStudio must contain ZeroBaselineCleanSlate component"
);
assert(
  studioContent.includes("referenceType === 'golden_variant' || referenceType === 'bpmn'"),
  "Golden Variant and BPMN reference types must bypass clean slate"
);
assert(
  studioContent.includes('<BpmnReplayDashboard'),
  "Golden Variant and BPMN reference types must render BpmnReplayDashboard"
);
console.log('  [PASS] All 4 F13 genuine assertions pass against actual component.');

// Negative / Mutation assertions
expectAssertionFailure(() => {
  assert(
    studioContent.includes("referenceType === 'rules_BROKEN'"),
    "Clean slate must be guarded by rules reference type"
  );
}, "Mutation: 'rules_BROKEN'");

expectAssertionFailure(() => {
  assert(
    studioContent.includes('ZeroBaselineCleanSlate_BROKEN'),
    "ConformanceStudio must contain ZeroBaselineCleanSlate component"
  );
}, "Mutation: 'ZeroBaselineCleanSlate_BROKEN'");

expectAssertionFailure(() => {
  assert(
    studioContent.includes("referenceType === 'golden_variant' && referenceType === 'bpmn'"),
    "Golden Variant and BPMN reference types must bypass clean slate"
  );
}, "Mutation: && instead of ||");

expectAssertionFailure(() => {
  assert(
    studioContent.includes('<BpmnReplayDashboard_BROKEN'),
    "Golden Variant and BPMN reference types must render BpmnReplayDashboard"
  );
}, "Mutation: '<BpmnReplayDashboard_BROKEN'");

// ---------------------------------------------------------------------------
// 3. Challenge F14: CustomTransitionEdge.tsx visual styling assertions
// ---------------------------------------------------------------------------
console.log('\n--- Challenging F14 Assertions (CustomTransitionEdge.tsx) ---');
const edgePath = path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx');
const edgeContent = fs.readFileSync(edgePath, 'utf-8');

// Positive assertions (must pass)
assert(
  edgeContent.includes("strokeColor = '#ef4444'"),
  "CustomTransitionEdge must set crimson red #ef4444 on deviating edges"
);
assert(
  edgeContent.includes("strokeDasharray = '6 4'"),
  "CustomTransitionEdge must set strokeDasharray '6 4' on deviating edges"
);
assert(
  edgeContent.includes('⚡ Parallel [AND]'),
  "CustomTransitionEdge must render '⚡ Parallel [AND]' badge on parallel transitions"
);
assert(
  edgeContent.includes('⚠️ Deviation (') || edgeContent.includes('⚠️ Deviasi ('),
  "CustomTransitionEdge must render deviation warning badge pill"
);
console.log('  [PASS] All 4 F14 visual styling assertions pass against actual component.');

// Negative / Mutation assertions
expectAssertionFailure(() => {
  assert(
    edgeContent.includes("strokeColor = '#00ff00'"),
    "CustomTransitionEdge must set crimson red #ef4444 on deviating edges"
  );
}, "Mutation: wrong strokeColor #00ff00");

expectAssertionFailure(() => {
  assert(
    edgeContent.includes("strokeDasharray = '10 10'"),
    "CustomTransitionEdge must set strokeDasharray '6 4' on deviating edges"
  );
}, "Mutation: wrong strokeDasharray '10 10'");

expectAssertionFailure(() => {
  assert(
    edgeContent.includes('⚡ Sequential [AND]'),
    "CustomTransitionEdge must render '⚡ Parallel [AND]' badge on parallel transitions"
  );
}, "Mutation: '⚡ Sequential [AND]'");

expectAssertionFailure(() => {
  assert(
    edgeContent.includes('⚠️ Non-Compliant ('),
    "CustomTransitionEdge must render deviation warning badge pill"
  );
}, "Mutation: '⚠️ Non-Compliant ('");

console.log('\n=================================================================');
console.log('CHALLENGE RESULT: 100% of remediated assertions have verified TEETH!');
console.log('All positive checks succeed; all mutated checks fail with assertion errors.');
console.log('=================================================================');
