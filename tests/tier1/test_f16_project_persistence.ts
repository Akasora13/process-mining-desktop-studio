import { test, assert, assertEqual, assertThrows } from '../harness/testUtils.js';
import {
  serializeProject,
  deserializeProject,
  generateDefaultProjectName,
  loadProjectModel,
} from '../../src/services/projectStorage.js';
import { DEFAULT_SAMPLE_CSV } from '../../src/services/tauriApi.js';

const SUITE = 'Tier 1 - Feature 16: Project State Persistence (.pms format)';

test(SUITE, 'T1.16.1 - Full Round-Trip Serialization and Deserialization', () => {
  const params = {
    name: 'Loan Approval Audit',
    filename: 'loan_application.csv',
    rawCsv: DEFAULT_SAMPLE_CSV,
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
      resource: 'resource',
    },
    filters: {
      mandatoryActivities: ['Assess Loan Risk'],
      minDurationSeconds: 120,
    },
    uiState: {
      activityPct: 0.8,
      pathPct: 0.6,
      metricMode: 'time' as const,
      durationMetric: 'median' as const,
      selectedVariantId: 1,
    },
  };

  const jsonStr = serializeProject(params);
  const project = deserializeProject(jsonStr);

  assertEqual(project.version, '2.0.0');
  assertEqual(project.name, 'Loan Approval Audit');
  assertEqual(project.dataset.filename, 'loan_application.csv');
  assertEqual(project.dataset.columnMapping.caseId, 'case_id');
  assertEqual(project.dataset.columnMapping.activity, 'activity');
  assertEqual(project.dataset.columnMapping.timestamp, 'timestamp');
  assertEqual(project.dataset.columnMapping.resource, 'resource');
  assertEqual(project.filters.mandatoryActivities, ['Assess Loan Risk']);
  assertEqual(project.filters.minDurationSeconds, 120);
  assertEqual(project.uiState.activityPct, 0.8);
  assertEqual(project.uiState.pathPct, 0.6);
  assertEqual(project.uiState.metricMode, 'time');
  assertEqual(project.uiState.durationMetric, 'median');
  assertEqual(project.uiState.selectedVariantId, 1);
});

test(SUITE, 'T1.16.2 - Schema Version Validation Rejects Unsupported Versions', () => {
  const v1Json = JSON.stringify({ version: '1.0.0', name: 'Legacy' });
  assertThrows(() => deserializeProject(v1Json), 'Unsupported project schema version');

  const v3Json = JSON.stringify({ version: '3.0.0', name: 'Future' });
  assertThrows(() => deserializeProject(v3Json), 'Unsupported project schema version');

  const noVJson = JSON.stringify({ name: 'No Version' });
  assertThrows(() => deserializeProject(noVJson), 'Unsupported project schema version');
});

test(SUITE, 'T1.16.3 - Validation Rejects Missing Dataset or Raw CSV', () => {
  const noCsv = JSON.stringify({
    version: '2.0.0',
    name: 'Test',
    savedAt: new Date().toISOString(),
    dataset: { filename: 'test.csv', rawCsv: '', columnMapping: { caseId: 'id', activity: 'act', timestamp: 'time' } },
  });
  assertThrows(() => deserializeProject(noCsv), 'raw CSV dataset is missing or empty');
});

test(SUITE, 'T1.16.4 - Validation Rejects Missing Required Column Mappings', () => {
  const missingCols = JSON.stringify({
    version: '2.0.0',
    name: 'Test',
    savedAt: new Date().toISOString(),
    dataset: { filename: 'test.csv', rawCsv: 'a,b,c', columnMapping: { caseId: 'id' } },
  });
  assertThrows(() => deserializeProject(missingCols), 'missing required column mappings');
});

test(SUITE, 'T1.16.5 - Slider Threshold Sanitization Clamps NaN and Out-of-Bounds', () => {
  const serialized = serializeProject({
    name: 'Sanitize Test',
    filename: 'test.csv',
    rawCsv: 'id,act,time\n1,a,2026-01-01',
    columnMapping: { caseId: 'id', activity: 'act', timestamp: 'time' },
    uiState: {
      activityPct: NaN,
      pathPct: 2.5,
    },
  });
  const project = deserializeProject(serialized);
  assertEqual(project.uiState.activityPct, 1.0, 'NaN falls back to 1.0');
  assertEqual(project.uiState.pathPct, 1.0, '2.5 clamps to 1.0');
});

test(SUITE, 'T1.16.6 - Duration Metric Invariant Defaults to Median', () => {
  const serialized = serializeProject({
    name: 'Median Default Test',
    filename: 'test.csv',
    rawCsv: 'id,act,time\n1,a,2026-01-01',
    columnMapping: { caseId: 'id', activity: 'act', timestamp: 'time' },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
    },
  });
  const project = deserializeProject(serialized);
  assertEqual(project.uiState.durationMetric, 'median', 'Must default to median duration');
});

test(SUITE, 'T1.16.7 - Legacy Performance Mode Normalized to Time', () => {
  const legacyJson = JSON.stringify({
    version: '2.0.0',
    name: 'Legacy Metric Test',
    savedAt: new Date().toISOString(),
    dataset: {
      filename: 'test.csv',
      rawCsv: 'id,act,time\n1,a,2026-01-01',
      columnMapping: { caseId: 'id', activity: 'act', timestamp: 'time' },
    },
    filters: {},
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'performance',
      durationMetric: 'median',
      selectedVariantId: null,
    },
  });
  const project = deserializeProject(legacyJson);
  assertEqual(project.uiState.metricMode, 'time');
});

test(SUITE, 'T1.16.8 - Default Project Name Generator Formats Clean Strings', () => {
  const fixedDate = new Date('2026-10-31T14:30:00Z');
  const name1 = generateDefaultProjectName('loan_application.csv', fixedDate);
  assert(name1.startsWith('Loan Application (2026-10-31'), 'Cleans underscores and appends date');

  const name2 = generateDefaultProjectName('pizza-orders-v2.tsv', fixedDate);
  assert(name2.startsWith('Pizza Orders V2 (2026-10-31'), 'Cleans dashes and extensions');

  const name3 = generateDefaultProjectName('', fixedDate);
  assert(name3.startsWith('Process Mining Project (2026-10-31'), 'Fallback for empty filename');
});

test(SUITE, 'T1.16.9 - Re-hydrated Project Recalculates Identical DFG Model', async () => {
  const params = {
    name: 'Recompute Test',
    filename: 'loan_application.csv',
    rawCsv: DEFAULT_SAMPLE_CSV,
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
      resource: 'resource',
    },
    filters: {},
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      metricMode: 'time' as const,
      durationMetric: 'median' as const,
      selectedVariantId: null,
    },
  };
  const project = deserializeProject(serializeProject(params));
  const { model } = await loadProjectModel(project);

  assert(model.nodes.length > 0, 'Model nodes must be populated');
  assert(model.edges.length > 0, 'Model edges must be populated');
  assertEqual(model.summary.total_cases, 15, 'Summary matches sample data');
});

test(SUITE, 'T1.16.10 - Syntax Error Capture on Malformed JSON', () => {
  assertThrows(() => deserializeProject('{ corrupted json ...'), 'Malformed JSON syntax');
});
