/**
 * Process Mining Desktop Studio — Adversarial Test Harness for Feature 16: Project Persistence (.pms)
 * Challenger: Challenger 1 (Milestone 2)
 *
 * Verifies:
 * 1. Round-Trip Mathematical Fidelity (Summary, Nodes, Edges, Variants) across multi-dimensional slicing,
 *    Unicode strings, extreme slider values, custom column mappings, UTF-8 BOM, and quoted CSV cells.
 * 2. Schema Validation Rigor across mutated, missing, malformed, and non-object JSON payloads.
 * 3. Invariant Enforcement: NaN/Inf clamping, durationMetric defaulting to 'median' per AGENTS.md,
 *    and legacy metricMode normalization.
 * 4. Graceful Fallbacks: Missing optional uiState, filters, filename, name, and savedAt fields.
 */

import {
  serializeProject,
  deserializeProject,
  validatePmsProject,
  generateDefaultProjectName,
  loadProjectModel,
  PMS_SCHEMA_VERSION,
  type SerializeProjectParams,
} from '../src/services/projectStorage';
import { parseAndComputeDfg, DEFAULT_SAMPLE_CSV } from '../src/services/tauriApi';
import type { FilterCriteria, ProcessModelResult } from '../src/types/processMining';

// ANSI terminal colors for empirical output
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failureDetails: string[] = [];

function assert(condition: boolean, msg: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`${msg}: Expected ${e}, but got ${a}`);
  }
}

function assertThrows(fn: () => void, expectedSubstring: string, testName: string) {
  let threw = false;
  try {
    fn();
  } catch (err: any) {
    threw = true;
    if (!err.message.includes(expectedSubstring)) {
      throw new Error(
        `[${testName}] Expected error containing "${expectedSubstring}", but got: "${err.message}"`
      );
    }
  }
  if (!threw) {
    throw new Error(`[${testName}] Expected exception was NOT thrown!`);
  }
}

async function runTest(category: string, name: string, fn: () => void | Promise<void>) {
  totalTests++;
  const start = performance.now();
  try {
    await fn();
    const duration = (performance.now() - start).toFixed(2);
    console.log(`  ${GREEN}✓${RESET} [${category}] ${name} (${duration}ms)`);
    passedTests++;
  } catch (err: any) {
    const duration = (performance.now() - start).toFixed(2);
    console.log(`  ${RED}✗${RESET} [${category}] ${name} (${duration}ms)`);
    console.log(`    ${RED}Error: ${err.message}${RESET}`);
    failedTests++;
    failureDetails.push(`[${category}] ${name}: ${err.stack || err.message}`);
  }
}

/**
 * Compare two ProcessModelResult structures for 100% mathematical identity.
 */
function compareModelFidelity(direct: ProcessModelResult, loaded: ProcessModelResult, label: string) {
  // 1. Summary Metrics
  assertEqual(loaded.summary.total_cases, direct.summary.total_cases, `${label} -> total_cases`);
  assertEqual(loaded.summary.total_events, direct.summary.total_events, `${label} -> total_events`);
  assertEqual(loaded.summary.total_activities, direct.summary.total_activities, `${label} -> total_activities`);
  assertEqual(loaded.summary.total_variants, direct.summary.total_variants, `${label} -> total_variants`);

  // 2. Node Set Identity
  assertEqual(loaded.nodes.length, direct.nodes.length, `${label} -> node count`);
  const directNodesSorted = [...direct.nodes].sort((a, b) => a.id.localeCompare(b.id));
  const loadedNodesSorted = [...loaded.nodes].sort((a, b) => a.id.localeCompare(b.id));

  for (let i = 0; i < directNodesSorted.length; i++) {
    const dNode = directNodesSorted[i];
    const lNode = loadedNodesSorted[i];
    assertEqual(lNode.id, dNode.id, `${label} -> Node[${i}].id`);
    assertEqual(lNode.label, dNode.label, `${label} -> Node[${i}].label`);
    assertEqual(lNode.frequency, dNode.frequency, `${label} -> Node[${i}].frequency`);
    assertEqual(lNode.is_start, dNode.is_start, `${label} -> Node[${i}].is_start`);
    assertEqual(lNode.is_end, dNode.is_end, `${label} -> Node[${i}].is_end`);

    if (dNode.details && lNode.details) {
      assertEqual(lNode.details.absoluteFrequency, dNode.details.absoluteFrequency, `${label} -> Node[${i}].details.absoluteFrequency`);
      assertEqual(lNode.details.caseCount, dNode.details.caseCount, `${label} -> Node[${i}].details.caseCount`);
      assertEqual(lNode.details.inDegree, dNode.details.inDegree, `${label} -> Node[${i}].details.inDegree`);
      assertEqual(lNode.details.outDegree, dNode.details.outDegree, `${label} -> Node[${i}].details.outDegree`);
    }
  }

  // 3. Edge Set Identity
  assertEqual(loaded.edges.length, direct.edges.length, `${label} -> edge count`);
  const edgeKey = (e: any) => `${e.source}->${e.target}`;
  const directEdgesSorted = [...direct.edges].sort((a, b) => edgeKey(a).localeCompare(edgeKey(b)));
  const loadedEdgesSorted = [...loaded.edges].sort((a, b) => edgeKey(a).localeCompare(edgeKey(b)));

  for (let i = 0; i < directEdgesSorted.length; i++) {
    const dEdge = directEdgesSorted[i];
    const lEdge = loadedEdgesSorted[i];
    assertEqual(lEdge.source, dEdge.source, `${label} -> Edge[${i}].source`);
    assertEqual(lEdge.target, dEdge.target, `${label} -> Edge[${i}].target`);
    assertEqual(lEdge.frequency, dEdge.frequency, `${label} -> Edge[${i}].frequency`);
    assertEqual(lEdge.duration_median, dEdge.duration_median, `${label} -> Edge[${i}].duration_median`);
    assertEqual(lEdge.duration_mean, dEdge.duration_mean, `${label} -> Edge[${i}].duration_mean`);

    if (dEdge.details && lEdge.details) {
      assertEqual(lEdge.details.caseCount, dEdge.details.caseCount, `${label} -> Edge[${i}].details.caseCount`);
      assertEqual(lEdge.details.totalCalls, dEdge.details.totalCalls, `${label} -> Edge[${i}].details.totalCalls`);
      assertEqual(lEdge.details.severity, dEdge.details.severity, `${label} -> Edge[${i}].details.severity`);
    }
  }

  // 4. Variant Set Identity
  assertEqual(loaded.variants.length, direct.variants.length, `${label} -> variants count`);
  for (let i = 0; i < direct.variants.length; i++) {
    const dVar = direct.variants[i];
    const lVar = loaded.variants[i];
    assertEqual(lVar.variant_id, dVar.variant_id, `${label} -> Variant[${i}].variant_id`);
    assertEqual(lVar.frequency, dVar.frequency, `${label} -> Variant[${i}].frequency`);
    assertEqual(lVar.case_count, dVar.case_count, `${label} -> Variant[${i}].case_count`);
    assertEqual(lVar.activities, dVar.activities, `${label} -> Variant[${i}].activities`);
  }
}

async function main() {
  console.log(`\n${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}${CYAN}   CHALLENGER 1: PROJECT STATE PERSISTENCE (.PMS) ADVERSARIAL HARNESS  ${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}\n`);

  // =========================================================================
  // CATEGORY 1: ROUND-TRIP MATHEMATICAL FIDELITY
  // =========================================================================
  console.log(`${BOLD}--- [Category 1: Round-Trip Mathematical Fidelity] ---${RESET}`);

  await runTest(
    'Fidelity',
    'Complex multi-dimensional slice with Unicode name and special chars',
    async () => {
      const filters: FilterCriteria = {
        mandatoryActivities: ['Assess Loan Risk'],
        excludedActivities: ['Reject Loan'],
        startActivities: ['Submit Application'],
        endActivities: ['Disburse Funds', 'Cancel Application'],
        minDurationSeconds: 300,
        maxDurationSeconds: 1000000,
        caseIds: ['CASE-101', 'CASE-102', 'CASE-103', 'CASE-104', 'CASE-106', 'CASE-107'],
      };

      const complexName =
        '流程挖掘 (Process Mining) 🔥 [Q3-Audit] — "Special Case" & <Escapes> \t\n äöü ÄÖÜß עִבְרִית';

      const params: SerializeProjectParams = {
        name: complexName,
        filename: 'loan_app_complex.csv',
        rawCsv: DEFAULT_SAMPLE_CSV,
        columnMapping: {
          caseId: 'case_id',
          activity: 'activity',
          timestamp: 'timestamp',
          resource: 'resource',
        },
        filters,
        uiState: {
          activityPct: 0.75,
          pathPct: 0.55,
          metricMode: 'time',
          durationMetric: 'median',
          selectedVariantId: 1,
        },
      };

      // Direct calculation baseline
      const directModel = await parseAndComputeDfg({
        csvContent: params.rawCsv,
        caseCol: params.columnMapping.caseId,
        activityCol: params.columnMapping.activity,
        timeCol: params.columnMapping.timestamp,
        resourceCol: params.columnMapping.resource,
        activityPct: params.uiState.activityPct,
        pathPct: params.uiState.pathPct,
        selectedVariant: params.uiState.selectedVariantId,
        filterCriteria: params.filters,
        smartSliders: true,
      });

      // Round-trip persistence
      const serializedJson = serializeProject(params);
      const deserializedProject = deserializeProject(serializedJson);

      assertEqual(
        deserializedProject.name,
        complexName.trim(),
        'Project name with Unicode, quotes, CJK, and emojis preserved intact'
      );
      assertEqual(deserializedProject.version, PMS_SCHEMA_VERSION, 'Schema version matches 2.0.0');

      const { model: loadedModel } = await loadProjectModel(deserializedProject);

      // Verify 100% mathematical fidelity
      compareModelFidelity(directModel, loadedModel, 'ComplexSlice-Fidelity');
    }
  );

  await runTest(
    'Fidelity',
    'Custom delimiter CSV, non-standard column headers, and resource missing',
    async () => {
      const customCsv = [
        'trace_num;step_desc;event_time',
        'T-001;Login Portal;2026-01-01 10:00:00',
        'T-001;Select Item;2026-01-01 10:05:00',
        'T-001;Checkout;2026-01-01 10:15:00',
        'T-002;Login Portal;2026-01-01 11:00:00',
        'T-002;Select Item;2026-01-01 11:08:00',
        'T-002;Checkout;2026-01-01 11:20:00',
        'T-003;Login Portal;2026-01-01 12:00:00',
        'T-003;Browse FAQ;2026-01-01 12:02:00',
        'T-003;Logout;2026-01-01 12:05:00',
      ].join('\n');

      const params: SerializeProjectParams = {
        name: 'Webshop User Journey',
        filename: 'custom_traces.csv',
        rawCsv: customCsv,
        columnMapping: {
          caseId: 'trace_num',
          activity: 'step_desc',
          timestamp: 'event_time',
        },
        filters: {},
        uiState: {
          activityPct: 1.0,
          pathPct: 1.0,
          metricMode: 'frequency',
          durationMetric: 'median',
        },
      };

      const directModel = await parseAndComputeDfg({
        csvContent: params.rawCsv,
        caseCol: params.columnMapping.caseId,
        activityCol: params.columnMapping.activity,
        timeCol: params.columnMapping.timestamp,
        resourceCol: undefined,
        activityPct: params.uiState.activityPct,
        pathPct: params.uiState.pathPct,
        selectedVariant: null,
        filterCriteria: {},
        smartSliders: true,
      });

      const serialized = serializeProject(params);
      const deserialized = deserializeProject(serialized);
      const { model: loadedModel } = await loadProjectModel(deserialized);

      compareModelFidelity(directModel, loadedModel, 'CustomHeaders-Fidelity');
      assertEqual(loadedModel.summary.total_cases, 3, 'All 3 cases parsed cleanly');
      assertEqual(loadedModel.summary.total_events, 9, 'All 9 events parsed cleanly');
    }
  );

  await runTest('Fidelity', 'Boundary slider thresholds (0.0 and 1.0)', async () => {
    for (const [actPct, pathPct] of [
      [0.0, 0.0],
      [1.0, 1.0],
      [0.0001, 0.9999],
    ]) {
      const params: SerializeProjectParams = {
        name: `Boundary Slider [${actPct}, ${pathPct}]`,
        filename: 'boundary_test.csv',
        rawCsv: DEFAULT_SAMPLE_CSV,
        columnMapping: {
          caseId: 'case_id',
          activity: 'activity',
          timestamp: 'timestamp',
        },
        uiState: {
          activityPct: actPct,
          pathPct: pathPct,
          metricMode: 'time',
          durationMetric: 'median',
        },
      };

      const directModel = await parseAndComputeDfg({
        csvContent: params.rawCsv,
        caseCol: params.columnMapping.caseId,
        activityCol: params.columnMapping.activity,
        timeCol: params.columnMapping.timestamp,
        activityPct: actPct,
        pathPct: pathPct,
        smartSliders: true,
      });

      const serialized = serializeProject(params);
      const deserialized = deserializeProject(serialized);
      const { model: loadedModel } = await loadProjectModel(deserialized);

      compareModelFidelity(directModel, loadedModel, `Boundary-[${actPct},${pathPct}]`);
    }
  });

  await runTest('Fidelity', 'UTF-8 BOM and escaped RFC-4180 quotes in rawCsv', async () => {
    // CSV with UTF-8 BOM, escaped quotes in activity names, and multi-word resource
    const bomCsv =
      '\uFEFF"case_id","activity","timestamp","resource"\n' +
      '"C-1","Register, Verify","2026-05-01 09:00:00","Agent ""Smith"""\n' +
      '"C-1","Perform ""Deep"" Audit","2026-05-01 10:00:00","Agent ""Smith"""\n' +
      '"C-1","Final Sign-off","2026-05-01 12:00:00","Lead Auditor"\n';

    const params: SerializeProjectParams = {
      name: 'BOM & Quoted Escapes Project',
      filename: 'bom_escapes.csv',
      rawCsv: bomCsv,
      columnMapping: {
        caseId: 'case_id',
        activity: 'activity',
        timestamp: 'timestamp',
        resource: 'resource',
      },
      uiState: {
        activityPct: 1.0,
        pathPct: 1.0,
        metricMode: 'time',
        durationMetric: 'median',
      },
    };

    const directModel = await parseAndComputeDfg({
      csvContent: bomCsv,
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      resourceCol: 'resource',
      smartSliders: true,
    });

    const serialized = serializeProject(params);
    const deserialized = deserializeProject(serialized);
    const { model: loadedModel } = await loadProjectModel(deserialized);

    compareModelFidelity(directModel, loadedModel, 'BOM-Quoted-Fidelity');
    assertEqual(loadedModel.summary.total_cases, 1, '1 case parsed');
    assertEqual(loadedModel.summary.total_events, 3, '3 events parsed');
  });

  await runTest('Fidelity', 'Specific trace variant selection is preserved and re-applied', async () => {
    const params: SerializeProjectParams = {
      name: 'Variant Selection Test',
      filename: 'loan_app.csv',
      rawCsv: DEFAULT_SAMPLE_CSV,
      columnMapping: {
        caseId: 'case_id',
        activity: 'activity',
        timestamp: 'timestamp',
      },
      uiState: {
        activityPct: 1.0,
        pathPct: 1.0,
        selectedVariantId: 2, // Variant #2 selected
      },
    };

    const directModel = await parseAndComputeDfg({
      csvContent: DEFAULT_SAMPLE_CSV,
      caseCol: 'case_id',
      activityCol: 'activity',
      timeCol: 'timestamp',
      selectedVariant: 2,
      smartSliders: true,
    });

    const serialized = serializeProject(params);
    const deserialized = deserializeProject(serialized);
    assertEqual(deserialized.uiState.selectedVariantId, 2, 'selectedVariantId preserved');

    const { model: loadedModel } = await loadProjectModel(deserialized);
    compareModelFidelity(directModel, loadedModel, 'Variant-2-Fidelity');
  });

  // =========================================================================
  // CATEGORY 2: SCHEMA VALIDATION RIGOR & CORRUPTION MATRIX
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 2: Schema Validation Rigor & Corruption Matrix] ---${RESET}`);

  // 2.1 Non-object and primitive payloads
  const primitivePayloads = [null, undefined, 12345, 'string payload', true, false];
  for (const p of primitivePayloads) {
    await runTest('Validation', `Rejects non-object payload: ${JSON.stringify(p)}`, () => {
      assertThrows(
        () => validatePmsProject(p),
        'Invalid project file: expected a JSON object.',
        `NonObject-${p}`
      );
    });
  }

  // 2.2 Array payload
  await runTest('Validation', 'Rejects array payload []', () => {
    assertThrows(
      () => validatePmsProject([]),
      'Unsupported project schema version',
      'ArrayPayload'
    );
  });

  // 2.3 Unsupported versions
  const badVersions = ['1.0.0', '3.0.0', '2.1.0', '2.0.1', '', null, undefined, 2, false];
  for (const v of badVersions) {
    await runTest('Validation', `Rejects invalid schema version: ${JSON.stringify(v)}`, () => {
      const payload = {
        version: v,
        name: 'Bad Version Project',
        dataset: { rawCsv: 'a,b,c\n1,2,3', columnMapping: { caseId: 'a', activity: 'b', timestamp: 'c' } },
      };
      assertThrows(
        () => validatePmsProject(payload),
        'Unsupported project schema version',
        `BadVersion-${v}`
      );
    });
  }

  // 2.4 Missing or invalid dataset configuration
  const badDatasets = [undefined, null, '', 123, true, []];
  for (const d of badDatasets) {
    await runTest('Validation', `Rejects invalid dataset configuration: ${JSON.stringify(d)}`, () => {
      const payload: any = {
        version: '2.0.0',
        name: 'Missing Dataset',
      };
      if (d !== undefined) payload.dataset = d;
      const expectedSubstring = Array.isArray(d)
        ? 'raw CSV dataset is missing or empty'
        : 'dataset configuration is missing';
      assertThrows(
        () => validatePmsProject(payload),
        expectedSubstring,
        `BadDataset-${d}`
      );
    });
  }

  // 2.5 Missing or empty rawCsv
  const badCsvs = [undefined, null, '', '   \n\t   ', 12345, {}, []];
  for (const c of badCsvs) {
    await runTest('Validation', `Rejects invalid rawCsv content: ${JSON.stringify(c)}`, () => {
      const payload: any = {
        version: '2.0.0',
        name: 'Empty CSV Project',
        dataset: {
          filename: 'log.csv',
          columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
        },
      };
      if (c !== undefined) payload.dataset.rawCsv = c;
      assertThrows(
        () => validatePmsProject(payload),
        'raw CSV dataset is missing or empty',
        `BadCsv-${c}`
      );
    });
  }

  // 2.6 Missing or invalid columnMapping object
  const badMappings = [undefined, null, '', 42, false];
  for (const m of badMappings) {
    await runTest('Validation', `Rejects invalid columnMapping container: ${JSON.stringify(m)}`, () => {
      const payload: any = {
        version: '2.0.0',
        name: 'Missing Col Mapping',
        dataset: {
          rawCsv: 'id,act,ts\n1,a,2026-01-01',
        },
      };
      if (m !== undefined) payload.dataset.columnMapping = m;
      assertThrows(
        () => validatePmsProject(payload),
        'missing required column mappings',
        `BadMappingContainer-${m}`
      );
    });
  }

  // 2.7 Incomplete required column mappings (caseId, activity, timestamp)
  const missingColCases = [
    { caseId: '', activity: 'act', timestamp: 'ts' },
    { caseId: '   ', activity: 'act', timestamp: 'ts' },
    { caseId: 'id', activity: '', timestamp: 'ts' },
    { caseId: 'id', activity: '   ', timestamp: 'ts' },
    { caseId: 'id', activity: 'act', timestamp: '' },
    { caseId: 'id', activity: 'act', timestamp: '   ' },
    { caseId: null, activity: 'act', timestamp: 'ts' },
    { caseId: 'id', activity: 123, timestamp: 'ts' },
    { caseId: 'id', activity: 'act', timestamp: undefined },
  ];
  for (let idx = 0; idx < missingColCases.length; idx++) {
    const colObj = missingColCases[idx];
    await runTest('Validation', `Rejects missing/blank required column: case #${idx + 1}`, () => {
      const payload = {
        version: '2.0.0',
        dataset: {
          rawCsv: 'id,act,ts\n1,a,2026-01-01',
          columnMapping: colObj,
        },
      };
      assertThrows(
        () => validatePmsProject(payload),
        'missing required column mappings',
        `MissingCol-${idx}`
      );
    });
  }

  // 2.8 JSON Syntax errors and corrupt text
  const corruptJsonSnippets = [
    '{ version: "2.0.0" }', // Unquoted keys
    '{"version": "2.0.0", "dataset": ', // Truncated JSON
    '{"version": "2.0.0", "dataset": {}} trailing garbage',
    '<html><body>Not JSON</body></html>',
    '', // Empty file
    '   ', // Whitespace file
  ];
  for (let idx = 0; idx < corruptJsonSnippets.length; idx++) {
    const snippet = corruptJsonSnippets[idx];
    await runTest('Validation', `Rejects syntax corruption snippet #${idx + 1}`, () => {
      assertThrows(
        () => deserializeProject(snippet),
        'Malformed JSON syntax',
        `CorruptSyntax-${idx}`
      );
    });
  }

  // =========================================================================
  // CATEGORY 3: INVARIANT ENFORCEMENT & CLAMPING
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 3: Invariant Enforcement & Clamping] ---${RESET}`);

  await runTest('Invariants', 'Slider non-finite values (NaN, +Inf, -Inf) clamp to 1.0', () => {
    const serialized = serializeProject({
      name: 'NonFinite Slider Test',
      filename: 'test.csv',
      rawCsv: 'id,act,ts\n1,a,2026-01-01',
      columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
      uiState: {
        activityPct: NaN,
        pathPct: Infinity,
      },
    });

    const parsed = deserializeProject(serialized);
    assertEqual(parsed.uiState.activityPct, 1.0, 'activityPct NaN must clamp to 1.0');
    assertEqual(parsed.uiState.pathPct, 1.0, 'pathPct +Inf must clamp to 1.0');

    // Test -Infinity
    const negInfJson = JSON.stringify({
      version: '2.0.0',
      dataset: {
        rawCsv: 'id,act,ts\n1,a,2026-01-01',
        columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
      },
      uiState: {
        activityPct: -Infinity,
        pathPct: -Infinity,
      },
    });
    // JSON.stringify serializes +/-Infinity to null in standard JSON
    const fromNull = deserializeProject(negInfJson);
    assertEqual(fromNull.uiState.activityPct, 1.0, '-Infinity serialized to null clamps to 1.0');
    assertEqual(fromNull.uiState.pathPct, 1.0, '-Infinity serialized to null clamps to 1.0');
  });

  await runTest('Invariants', 'Slider out-of-bounds numbers clamp to [0.0, 1.0]', () => {
    const serialized = serializeProject({
      name: 'OutOfBounds Slider Test',
      filename: 'test.csv',
      rawCsv: 'id,act,ts\n1,a,2026-01-01',
      columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
      uiState: {
        activityPct: -0.5,
        pathPct: 2.5,
      },
    });

    const parsed = deserializeProject(serialized);
    assertEqual(parsed.uiState.activityPct, 0.0, '-0.5 clamps to 0.0');
    assertEqual(parsed.uiState.pathPct, 1.0, '2.5 clamps to 1.0');
  });

  await runTest('Invariants', 'durationMetric strictly defaults to median per AGENTS.md', () => {
    // 1. Missing durationMetric in serializeProject
    const p1 = deserializeProject(
      serializeProject({
        name: 'Default Duration Test',
        filename: 'test.csv',
        rawCsv: 'id,act,ts\n1,a,2026-01-01',
        columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
        uiState: { activityPct: 0.5, pathPct: 0.5 },
      })
    );
    assertEqual(p1.uiState.durationMetric, 'median', 'Must default to median when omitted');

    // 2. Invalid string in raw JSON
    const rawJson = JSON.stringify({
      version: '2.0.0',
      dataset: {
        rawCsv: 'id,act,ts\n1,a,2026-01-01',
        columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
      },
      uiState: {
        durationMetric: 'maximum_duration_outlier',
      },
    });
    const p2 = deserializeProject(rawJson);
    assertEqual(p2.uiState.durationMetric, 'median', 'Must sanitize invalid duration metric to median');

    // 3. Explicit 'mean' is preserved
    const p3 = deserializeProject(
      serializeProject({
        name: 'Mean Duration Test',
        filename: 'test.csv',
        rawCsv: 'id,act,ts\n1,a,2026-01-01',
        columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
        uiState: { activityPct: 0.5, pathPct: 0.5, durationMetric: 'mean' },
      })
    );
    assertEqual(p3.uiState.durationMetric, 'mean', 'Explicit mean must be preserved');
  });

  await runTest('Invariants', 'metricMode normalization: performance -> time, unknown -> frequency', () => {
    // Legacy 'performance' mode
    const legacyProject = deserializeProject(
      JSON.stringify({
        version: '2.0.0',
        dataset: {
          rawCsv: 'id,act,ts\n1,a,2026-01-01',
          columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
        },
        uiState: { metricMode: 'performance' },
      })
    );
    assertEqual(legacyProject.uiState.metricMode, 'time', 'performance normalizes to time');

    // Unknown string mode
    const unknownProject = deserializeProject(
      JSON.stringify({
        version: '2.0.0',
        dataset: {
          rawCsv: 'id,act,ts\n1,a,2026-01-01',
          columnMapping: { caseId: 'id', activity: 'act', timestamp: 'ts' },
        },
        uiState: { metricMode: 'arbitrary_mode_string' },
      })
    );
    assertEqual(unknownProject.uiState.metricMode, 'frequency', 'unknown normalizes to frequency');
  });

  await runTest('Invariants', 'Default project name generator robustness', () => {
    const fixedDate = new Date('2026-10-31T08:30:00Z');

    // Simple filename
    const n1 = generateDefaultProjectName('sample_event_log.csv', fixedDate);
    assertEqual(n1, 'Sample Event Log (2026-10-31 08:30)', 'Capitalizes words, formats date');

    // Complex filename with multiple separators and double extensions
    const n2 = generateDefaultProjectName('proc-mining_q1-v2.final.tsv', fixedDate);
    assertEqual(n2, 'Proc Mining Q1 V2.final (2026-10-31 08:30)', 'Handles complex extensions');

    // Empty and whitespace filename
    const n3 = generateDefaultProjectName('', fixedDate);
    assertEqual(n3, 'Process Mining Project (2026-10-31 08:30)', 'Empty string fallback');

    const n4 = generateDefaultProjectName('   ', fixedDate);
    assertEqual(n4, 'Process Mining Project (2026-10-31 08:30)', 'Whitespace fallback');

    // Extension only
    const n5 = generateDefaultProjectName('.csv', fixedDate);
    assertEqual(n5, 'Process Mining Project (2026-10-31 08:30)', 'Extension only fallback');
  });

  // =========================================================================
  // CATEGORY 4: GRACEFUL FALLBACKS FOR MINIMAL / PERMISSIVE PAYLOADS
  // =========================================================================
  console.log(`\n${BOLD}--- [Category 4: Graceful Fallbacks for Minimal / Permissive Payloads] ---${RESET}`);

  await runTest('Fallbacks', 'Omits uiState, filters, filename, and name safely', () => {
    const minimalJson = JSON.stringify({
      version: '2.0.0',
      dataset: {
        rawCsv: 'id,activity,timestamp\nCASE-1,Login,2026-01-01 10:00:00',
        columnMapping: { caseId: 'id', activity: 'activity', timestamp: 'timestamp' },
      },
    });

    const project = deserializeProject(minimalJson);
    assertEqual(project.name, 'Process Mining Project', 'Default name assigned');
    assertEqual(project.dataset.filename, 'event_log.csv', 'Default filename assigned');
    assertEqual(project.filters, {}, 'Default empty filters assigned');
    assertEqual(project.uiState.activityPct, 1.0, 'Default activityPct 1.0');
    assertEqual(project.uiState.pathPct, 1.0, 'Default pathPct 1.0');
    assertEqual(project.uiState.metricMode, 'frequency', 'Default metricMode frequency');
    assertEqual(project.uiState.durationMetric, 'median', 'Default durationMetric median');
    assertEqual(project.uiState.selectedVariantId, null, 'Default selectedVariantId null');
    assert(typeof project.savedAt === 'string' && project.savedAt.length > 0, 'savedAt populated');
  });

  // =========================================================================
  // EXECUTION SUMMARY
  // =========================================================================
  console.log(`\n${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`${BOLD}${CYAN}   CHALLENGER 1 ADVERSARIAL EXECUTION SUMMARY                           ${RESET}`);
  console.log(`${BOLD}${CYAN}========================================================================${RESET}`);
  console.log(`Total Adversarial Checks : ${totalTests}`);
  console.log(`Passed Checks            : ${GREEN}${passedTests}${RESET}`);
  console.log(`Failed Checks            : ${failedTests > 0 ? RED : GREEN}${failedTests}${RESET}`);

  if (failedTests > 0) {
    console.log(`\n${RED}FAILURES DETECTED:${RESET}`);
    for (const f of failureDetails) {
      console.log(`  ${RED}• ${f}${RESET}`);
    }
    process.exit(1);
  } else {
    console.log(`\n${BOLD}${GREEN}ALL ADVERSARIAL PERSISTENCE INVARIANT CHALLENGES PASSED EMPIRICALLY!${RESET}\n`);
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal harness error:', err);
  process.exit(1);
});
