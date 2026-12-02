import { TestRegistry } from './harness/testUtils.js';

// Tier 1 imports
import './tier1/test_f1_load_sample.js';
import './tier1/test_f2_parse_dfg.js';
import './tier1/test_f3_serde_contracts.js';
import './tier1/test_f4_elk_layout.js';
import './tier1/test_f5_activity_node.js';
import './tier1/test_f6_transition_edge.js';
import './tier1/test_f7_threshold_sliders.js';
import './tier1/test_f8_variant_sidebar.js';
import './tier1/test_f9_header_kpis.js';
import './tier1/test_f10_upload_wizard.js';
import './tier1/test_f11_app_integration.js';
import './tier1/test_f12_slicing.js';
import './tier1/test_f13_smart_sliders.js';
import './tier1/test_f14_metrics_and_tokens.js';
import './tier1/test_f15_raw_data_viewer.js';
import './tier1/test_f16_project_persistence.js';
import './tier1/test_f17_m3_canvas_refinements.js';
import './tier1/test_f18_inspector_and_studio_hub.js';
import './tier1/test_f19_token_simulation_engine.js';
import './tier1/test_f20_simulation_canvas_lock.js';
import './tier1/test_f21_dominant_backbone.js';
import './tier1/test_f22_simulation_svg_centering.js';
import './tier1/test_f23_dynamic_attributes_and_distributions.js';
import './tier1/test_f24_guardrails_and_licensing.js';
import './tier1/test_f25_backlog_milestone.js';
import './tier1/test_f26_bpmn_petri_net_replay.js';
import './tier1/test_f27_reference_model_ux.js';
import './tier1/test_f28_unified_conformance_hitl.js';
import './tier1/test_f29_conformance_refinement_governance.js';
import './tier1/test_f30_welcome_hub_clean_slate.js';
import './tier1/test_f31_conformance_overview_and_problem_tracker.js';
import './tier1/test_f32_conformance_canvas_connectors.js';
import './tier1/test_f33_conformance_autowhitelist_overlay.js';
import './tier1/test_f34_duckdb_engine.js';
import './tier1/test_f35_conformance_forensics_and_raw_data_filter.js';
import './tier1/test_f36_strict_editor_segregation_and_dual_perspective.js';
import './tier1/test_f37_conformance_split_pane_and_draft_adoption.js';

// Tier 2 imports
import './tier2/test_tier2_boundaries.js';

// Tier 3 imports
import './tier3/test_tier3_pairwise.js';

// Tier 4 imports
import './tier4/test_tier4_scenarios.js';

// Tier 5 Adversarial imports
import './tier5_adversarial_1.js';
import './tier5_adversarial_2.js';
import './tier5_adversarial_dominant_backbone.js';
import './tier5_adversarial_dynamic_attributes.js';
import './tier5_adversarial_bpmn.js';

// Iteration 3: Conformance Checking & SOP Audit Studio Imports
import './conformance/test_conformance_engine_parity.js';
import './conformance/adversarial_conformance_m1_challenger.js';
import './conformance/empirical_challenger2_m2_audit.js';
import './conformance/empirical_challenger1_m3.js';
import './conformance/tier1_feature_coverage.js';
import './conformance/tier2_boundary_corner.js';
import './conformance/tier3_cross_feature.js';
import './conformance/tier4_real_world_scenarios.js';
import './conformance/tier5_adversarial_backend.js';
import './conformance/tier5_adversarial_frontend.js';

async function runAllTests() {
  const tests = TestRegistry.getTests();
  console.log(`\n======================================================`);
  console.log(`   PROCESS MINING STUDIO — E2E TEST SUITE RUNNER`);
  console.log(`======================================================\n`);
  console.log(`Total Registered Tests: ${tests.length}\n`);

  let passed = 0;
  let failed = 0;
  const failures: { name: string; suite: string; error: string }[] = [];

  let currentSuite = '';

  for (const t of tests) {
    if (t.suite !== currentSuite) {
      currentSuite = t.suite;
      console.log(`\n--- [${currentSuite}] ---`);
    }

    const start = Date.now();
    try {
      await t.fn();
      const dur = Date.now() - start;
      console.log(`  ✓ ${t.name} (${dur}ms)`);
      passed++;
    } catch (err: any) {
      const dur = Date.now() - start;
      console.log(`  ✗ ${t.name} (${dur}ms)`);
      console.log(`    Error: ${err.message}`);
      failed++;
      failures.push({ name: t.name, suite: t.suite, error: err.stack || err.message });
    }
  }

  console.log(`\n======================================================`);
  console.log(`   EXECUTION SUMMARY`);
  console.log(`======================================================`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${tests.length}`);

  if (failed > 0) {
    console.log(`\nFAILURES DETAIL:`);
    for (const f of failures) {
      console.log(`\n[${f.suite}] ${f.name}`);
      console.log(f.error);
    }
    process.exit(1);
  } else {
    console.log(`\nALL TESTS PASSED CLEANLY!\n`);
    process.exit(0);
  }
}

runAllTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
