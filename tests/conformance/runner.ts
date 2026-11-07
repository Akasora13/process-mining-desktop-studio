import { TestRegistry } from '../harness/testUtils.js';

// Conformance Test Suites
import './test_conformance_engine_parity.js';
import './adversarial_conformance_m1_challenger.js';
import './empirical_challenger2_m2_audit.js';
import './empirical_challenger1_m3.js';
import './tier1_feature_coverage.js';
import './tier2_boundary_corner.js';
import './tier3_cross_feature.js';
import './tier4_real_world_scenarios.js';
import './tier5_adversarial_frontend.js';
import './tier5_adversarial_backend.js';

async function runConformanceTests() {
  const tests = TestRegistry.getTests();
  console.log(`\n======================================================`);
  console.log(`   CONFORMANCE & SOP AUDIT STUDIO — E2E TEST RUNNER`);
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
    console.log(`\nALL CONFORMANCE TESTS PASSED CLEANLY!\n`);
    process.exit(0);
  }
}

runConformanceTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
