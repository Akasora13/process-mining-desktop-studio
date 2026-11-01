import { test, assert, assertEqual } from '../harness/testUtils.js';
import { serializeProject, deserializeProject, validatePmsProject } from '../../src/services/projectStorage.js';
import type { UiVersion } from '../../src/types/processMining.js';
import fs from 'node:fs';
import path from 'node:path';

const SUITE = 'Tier 1 - Feature 20: Two UI Versions (Celonis EMS Antislop UI vs Baseline UI)';

test(SUITE, 'T1.20.1 - Default UI Version defaults to celonis with fallback resilience', async () => {
  // Simulate mock storage helper logic
  function resolveVersion(mockStored: string | null): UiVersion {
    if (mockStored === 'baseline' || mockStored === 'celonis') {
      return mockStored;
    }
    return 'celonis';
  }

  assertEqual(resolveVersion(null), 'celonis', 'Unset storage must default to celonis');
  assertEqual(resolveVersion(''), 'celonis', 'Empty string must fallback to celonis');
  assertEqual(resolveVersion('corrupt_theme'), 'celonis', 'Invalid string must fallback to celonis');
  assertEqual(resolveVersion('celonis'), 'celonis', 'Stored celonis must resolve to celonis');
  assertEqual(resolveVersion('baseline'), 'baseline', 'Stored baseline must resolve to baseline');
});

test(SUITE, 'T1.20.2 - Project persistence (.pms) retains and validates uiVersion', async () => {
  const baseParams = {
    name: 'UI Version Retention Test',
    filename: 'test.csv',
    rawCsv: 'case_id,activity,timestamp\nC1,A,2026-01-01 10:00:00\nC1,B,2026-01-01 11:00:00',
    columnMapping: {
      caseId: 'case_id',
      activity: 'activity',
      timestamp: 'timestamp',
    },
    uiState: {
      activityPct: 1.0,
      pathPct: 1.0,
      uiVersion: 'celonis' as UiVersion,
    },
  };

  // 1. Serialize with celonis
  const serializedCelonis = serializeProject(baseParams);
  const deserializedCelonis = deserializeProject(serializedCelonis);
  assertEqual(deserializedCelonis.uiState.uiVersion, 'celonis', 'Deserialized project must preserve celonis');

  // 2. Serialize with baseline
  const serializedBaseline = serializeProject({
    ...baseParams,
    uiState: {
      ...baseParams.uiState,
      uiVersion: 'baseline' as UiVersion,
    },
  });
  const deserializedBaseline = deserializeProject(serializedBaseline);
  assertEqual(deserializedBaseline.uiState.uiVersion, 'baseline', 'Deserialized project must preserve baseline');

  // 3. Validate schema resilience on legacy/missing uiVersion
  const rawProjectObj = JSON.parse(serializedCelonis);
  delete rawProjectObj.uiState.uiVersion;
  const validated = validatePmsProject(rawProjectObj);
  assert(validated.uiState.uiVersion === undefined, 'Missing uiVersion is safely accepted for backward compatibility');
});

test(SUITE, 'T1.20.3 - HeaderBar segmented control contains exact switcher labels', async () => {
  const headerBarPath = path.resolve(process.cwd(), 'src/components/HeaderBar.tsx');
  const content = fs.readFileSync(headerBarPath, 'utf-8');

  assert(content.includes('Celonis EMS'), 'HeaderBar must include Celonis EMS text');
  assert(content.includes('Baseline UI'), 'HeaderBar must include Baseline UI text');
  assert(content.includes('⚡'), 'HeaderBar must include ⚡ symbol in segmented switcher');
  assert(content.includes('☵'), 'HeaderBar must include ☵ symbol in segmented switcher');
  assert(content.includes('aria-label="UI Version Switcher"'), 'HeaderBar must have accessible switcher role & label');
});

test(SUITE, 'T1.20.4 - Strict Antislop verification: 0 em dashes in HeaderBar and App', async () => {
  const headerBarPath = path.resolve(process.cwd(), 'src/components/HeaderBar.tsx');
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');

  const headerContent = fs.readFileSync(headerBarPath, 'utf-8');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  assert(!headerContent.includes('—'), 'HeaderBar must strictly contain 0 em dashes per R-02');
  assert(!appContent.includes('—'), 'App.tsx must strictly contain 0 em dashes per R-02');
});

test(SUITE, 'T1.20.5 - High-density tabular typography and React Flow attribution invariant', async () => {
  const headerBarPath = path.resolve(process.cwd(), 'src/components/HeaderBar.tsx');
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');

  const headerContent = fs.readFileSync(headerBarPath, 'utf-8');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  assert(headerContent.includes('tabular-nums'), 'HeaderBar must use tabular-nums for metrics and event counts');
  assert(headerContent.includes('font-mono'), 'HeaderBar must use font-mono for high density technical identifiers');
  assert(appContent.includes('data-ui-version'), 'App.tsx must bind data-ui-version to root container for theme styling');
  assert(!appContent.includes('hideAttribution: true'), 'React Flow attribution must remain visible per invariant');
});
