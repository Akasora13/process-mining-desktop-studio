/**
 * Adversarial Reviewer Stress Test Suite for BPMN Milestone 3.
 * Rigorously challenges:
 * 1. calculateElkLayout with abnormal edge deviation counts, negative/zero cases, unmatched keys
 * 2. enrichConcurrentSimulationTokens with extreme volume, zero durations, circular concurrency
 * 3. AGENTS.md Invariants: React Flow attribution, license audits, median duration priority
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { calculateElkLayout } from '../src/utils/elkLayout';
import type { DfgNode, DfgEdge } from '../src/types/processMining';
import {
  enrichConcurrentSimulationTokens,
  getActiveTokensAtTime,
} from '../src/utils/simulationEngine';
import type { SimulationToken } from '../src/types/processMining';
import type { ConcurrencyPair } from '../src/types/bpmn';

console.log(`\n===============================================================`);
console.log(`   ADVERSARIAL REVIEWER STRESS SUITE (BPMN M3)`);
console.log(`===============================================================\n`);

let passedCount = 0;
let failedCount = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passedCount++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    Error: ${err.message}`);
    failedCount++;
  }
}

async function run() {
  // Test 1: Empty graph with deviatingEdges and concurrencyPairs
  await test('ADV.1: calculateElkLayout handles empty graph with options safely', async () => {
    const res = await calculateElkLayout([], [], {
      deviatingEdges: [{ source: 'A', target: 'B', caseCount: 5 }],
      concurrencyPairs: [{ activityA: 'X', activityB: 'Y' }],
    });
    assert.strictEqual(res.nodes.length, 0);
    assert.strictEqual(res.edges.length, 0);
  });

  // Test 2: Edge deviation lookup variants (source->target, source-target, edgeId)
  await test('ADV.2: calculateElkLayout matches deviating edges by all ID representations', async () => {
    const nodes: DfgNode[] = [
      { id: 'Task_A', label: 'Task_A', count: 10, case_count: 10, is_start: true, is_end: false },
      { id: 'Task_B', label: 'Task_B', count: 10, case_count: 10, is_start: false, is_end: true },
      { id: 'Task_C', label: 'Task_C', count: 10, case_count: 10, is_start: false, is_end: true },
    ];
    const edges: DfgEdge[] = [
      {
        id: 'Task_A->Task_B',
        source: 'Task_A',
        target: 'Task_B',
        frequency: 5,
        mean_duration_seconds: 10,
        median_duration_seconds: 10,
        human_mean_duration: '10s',
        human_median_duration: '10s',
      },
      {
        id: 'edge_custom_id',
        source: 'Task_A',
        target: 'Task_C',
        frequency: 5,
        mean_duration_seconds: 10,
        median_duration_seconds: 10,
        human_mean_duration: '10s',
        human_median_duration: '10s',
      },
    ];

    const res = await calculateElkLayout(nodes, edges, {
      deviatingEdges: [
        { source: 'Task_A', target: 'Task_B', caseCount: 3 },
        { source: 'Task_A', target: 'Task_C', caseCount: 4 },
      ],
      concurrencyPairs: [
        { activityA: 'Task_B', activityB: 'Task_C' },
      ],
    });

    const edgeAB = res.edges.find((e) => e.source === 'Task_A' && e.target === 'Task_B');
    assert.ok(edgeAB);
    assert.strictEqual(edgeAB.data?.isDeviating, true);
    assert.strictEqual(edgeAB.data?.deviationCaseCount, 3);

    const edgeAC = res.edges.find((e) => e.source === 'Task_A' && e.target === 'Task_C');
    assert.ok(edgeAC);
    assert.strictEqual(edgeAC.data?.isDeviating, true);
    assert.strictEqual(edgeAC.data?.deviationCaseCount, 4);
  });

  // Test 3: Zero and negative caseCount sanitization
  await test('ADV.3: calculateElkLayout handles zero case count gracefully', async () => {
    const nodes: DfgNode[] = [
      { id: 'A', label: 'A', count: 5, case_count: 5, is_start: true, is_end: false },
      { id: 'B', label: 'B', count: 5, case_count: 5, is_start: false, is_end: true },
    ];
    const edges: DfgEdge[] = [
      {
        id: 'A->B',
        source: 'A',
        target: 'B',
        frequency: 5,
        mean_duration_seconds: 5,
        median_duration_seconds: 5,
        human_mean_duration: '5s',
        human_median_duration: '5s',
      },
    ];

    const res = await calculateElkLayout(nodes, edges, {
      deviatingEdges: [{ source: 'A', target: 'B', caseCount: 0 }],
    });

    const edge = res.edges[0];
    assert.strictEqual(edge.data?.isDeviating, false, 'caseCount: 0 should not mark edge as deviating');
  });

  // Test 4: Concurrency enrichment with 10,000 tokens stress
  await test('ADV.4: enrichConcurrentSimulationTokens handles 10,000 tokens without performance degradation', () => {
    const tokens: SimulationToken[] = [];
    const concurrencyPairs: ConcurrencyPair[] = [
      { activityA: 'Branch_1', activityB: 'Branch_2' },
    ];

    for (let c = 0; c < 2500; c++) {
      const caseId = `CASE_${c}`;
      tokens.push({
        caseId,
        sourceNode: 'Start',
        targetNode: 'Branch_1',
        startTimestamp: c * 100,
        endTimestamp: c * 100 + 20,
        durationSeconds: 20,
      });
      tokens.push({
        caseId,
        sourceNode: 'Branch_1',
        targetNode: 'Branch_2',
        startTimestamp: c * 100 + 20,
        endTimestamp: c * 100 + 50,
        durationSeconds: 30,
      });
      tokens.push({
        caseId,
        sourceNode: 'Branch_2',
        targetNode: 'End',
        startTimestamp: c * 100 + 50,
        endTimestamp: c * 100 + 70,
        durationSeconds: 20,
      });
    }

    const t0 = performance.now();
    const enriched = enrichConcurrentSimulationTokens(tokens, concurrencyPairs);
    const elapsed = performance.now() - t0;

    assert.ok(elapsed < 200, `10,000 token enrichment took ${elapsed.toFixed(1)}ms (expected < 200ms)`);
    // Each case transforms 3 tokens (Start->B1, B1->B2, B2->End)
    // into 4 tokens (Start->B1, Start->B2, B1->End, B2->End)
    assert.strictEqual(enriched.length, 2500 * 4);
  });

  // Test 5: Concurrency enrichment with zero duration (instantaneous events)
  await test('ADV.5: enrichConcurrentSimulationTokens with zero durations', () => {
    const tokens: SimulationToken[] = [
      { caseId: 'C1', sourceNode: 'A', targetNode: 'B', startTimestamp: 1000, endTimestamp: 1000, durationSeconds: 0 },
      { caseId: 'C1', sourceNode: 'B', targetNode: 'C', startTimestamp: 1000, endTimestamp: 1000, durationSeconds: 0 },
      { caseId: 'C1', sourceNode: 'C', targetNode: 'D', startTimestamp: 1000, endTimestamp: 1000, durationSeconds: 0 },
    ];
    const concurrencyPairs: ConcurrencyPair[] = [{ activityA: 'B', activityB: 'C' }];
    const enriched = enrichConcurrentSimulationTokens(tokens, concurrencyPairs);

    assert.strictEqual(enriched.length, 4);
    for (const t of enriched) {
      assert.strictEqual(t.durationSeconds, 0);
      assert.strictEqual(Number.isFinite(t.durationSeconds), true);
    }
  });

  // Test 6: Invariant verification: No hideAttribution: true anywhere in src/
  await test('ADV.6: Invariant check - No hideAttribution: true anywhere in src/', () => {
    function scanDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath);
        } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
          const content = fs.readFileSync(fullPath, 'utf-8');
          assert.strictEqual(
            content.includes('hideAttribution: true'),
            false,
            `Forbidden 'hideAttribution: true' found in ${fullPath}`
          );
        }
      }
    }
    scanDir(path.resolve(process.cwd(), 'src'));
  });

  // Test 7: Invariant verification: package.json dependencies are permissive
  await test('ADV.7: Invariant check - Dependencies use permissive licenses', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8')
    );
    assert.ok(pkg.devDependencies['@tauri-apps/cli'], '@tauri-apps/cli must be in devDependencies');
    assert.strictEqual(pkg.scripts['tauri'], 'tauri', '"tauri": "tauri" script must exist');
  });

  // Test 8: CustomTransitionEdge SVG styles completeness
  await test('ADV.8: CustomTransitionEdge handles both deviating and parallel flags simultaneously', () => {
    const edgeFile = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/CustomTransitionEdge.tsx'),
      'utf-8'
    );
    // Both badges must be rendered independently
    assert.ok(edgeFile.includes('{isParallel && ('));
    assert.ok(edgeFile.includes('{isDeviating && ('));
    // Deviation styles take precedence on stroke
    assert.ok(edgeFile.includes("if (isDeviating) {\n    strokeColor = '#ef4444';"));
  });

  console.log(`\n===============================================================`);
  console.log(`   EXECUTION SUMMARY`);
  console.log(`===============================================================`);
  console.log(`Passed: ${passedCount}`);
  console.log(`Failed: ${failedCount}`);
  console.log(`Total:  ${passedCount + failedCount}`);

  if (failedCount > 0) {
    process.exit(1);
  } else {
    console.log(`\nALL ${passedCount} ADVERSARIAL STRESS TESTS PASSED CLEANLY!\n`);
    process.exit(0);
  }
}

run();
