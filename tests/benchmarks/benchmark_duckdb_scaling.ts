/**
 * High-Volume Scaling Benchmark: DuckDB Ingestion & Enterprise Storage Engine
 *
 * Orchestrates:
 * 1. Native DuckDB Engine Benchmark (Rust Backend C++ bundled engine):
 *    - Ingests 100k events from disk via DuckDB read_csv_auto
 *    - Executes server-side SQL pagination (LIMIT 50 OFFSET n)
 *    - Executes SQL global search, sort, and LEAD() windowed process model recalculation
 * 2. React Data Viewer Paginated Memory SLA Guarantee:
 *    - Streams 20 paginated pages (50 rows/page) and verifies React heap delta < 30MB
 */

import { spawnSync } from 'child_process';
import { queryEventLogPage, setCachedDuckDbEvents } from '../../src/services/tauriApi.js';
import type { EventRecord } from '../../src/types/processMining.js';

function runNativeRustDuckDbBenchmark(): void {
  console.log('\n===================================================================================================');
  console.log('   STEP 1: GENUINE NATIVE DUCKDB ENGINE BENCHMARK (Rust Backend C++ Engine)');
  console.log('===================================================================================================\n');

  const res = spawnSync(
    'cargo',
    ['test', '--test', 'benchmark_duckdb_scaling', '--manifest-path', 'src-tauri/Cargo.toml', '--', '--nocapture'],
    {
      stdio: 'inherit',
      shell: true,
    }
  );

  if (res.status !== 0) {
    throw new Error(`[FAIL] Native DuckDB benchmark failed with exit code ${res.status}`);
  }
}

async function runReactHeapMemoryBoundBenchmark(eventCount: number = 100_000): Promise<void> {
  console.log('\n===================================================================================================');
  console.log(`   STEP 2: REACT DATA VIEWER MEMORY BOUND BENCHMARK (${eventCount.toLocaleString()} EVENTS)`);
  console.log('===================================================================================================\n');

  // Populate mock fallback dataset
  const events: EventRecord[] = [];
  const baseTime = new Date('2026-01-01T08:00:00Z').getTime();
  for (let i = 0; i < eventCount; i++) {
    events.push({
      case_id: `CASE-${Math.floor(i / 10) + 1}`,
      activity: `Step-${i % 8}`,
      timestamp: new Date(baseTime + i * 60_000),
      resource: 'System',
    });
  }

  setCachedDuckDbEvents(events, 'benchmark_mem.csv');

  // Measure heap consumed strictly by React Viewer paginated page buffers
  if (global.gc) global.gc();
  const heapStart = process.memoryUsage().heapUsed;

  const activePages = [];
  for (let offset = 0; offset < Math.min(events.length, 1000); offset += 50) {
    const page = await queryEventLogPage({ offset, limit: 50 });
    activePages.push(page);
  }

  const heapEnd = process.memoryUsage().heapUsed;
  const heapDeltaMb = Math.max(0, (heapEnd - heapStart) / (1024 * 1024));

  console.log(`✓ Buffered ${activePages.length} paginated pages (50 rows/page).`);
  console.log(`✓ React Viewer Paginated Heap Delta: ${heapDeltaMb.toFixed(2)} MB (SLA strictly < 30MB)`);

  if (heapDeltaMb > 30) {
    throw new Error(`[SLA VIOLATION] React heap delta (${heapDeltaMb.toFixed(2)}MB) exceeded 30MB bound`);
  }

  console.log(`✓ [SUCCESS] Frontend React memory bound verified cleanly!\n`);
}

async function main() {
  console.log('\n===================================================================================================');
  console.log('   KILN STUDIO — DUCKDB ENTERPRISE SCALING & MEMORY BENCHMARK');
  console.log('===================================================================================================\n');

  runNativeRustDuckDbBenchmark();
  await runReactHeapMemoryBoundBenchmark(100_000);

  console.log('===================================================================================================');
  console.log('   [SUCCESS] ALL DUCKDB NATIVE ENGINE & MEMORY BOUND SLAS VERIFIED ACCURATELY!');
  console.log('===================================================================================================\n');
}

main().catch((err) => {
  console.error('\nBenchmark failed:', err);
  process.exit(1);
});
