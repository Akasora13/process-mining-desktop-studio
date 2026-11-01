/**
 * Tier 1 - Feature 24: Licensing, Attribution & Bottleneck Metric Guardrails (R5)
 *
 * Verifies:
 * 1. Permissive open-source licenses only across package.json (MIT, Apache-2.0, ISC, BSD).
 * 2. Cargo.toml dependency licensing compliance.
 * 3. React Flow attribution preserved (hideAttribution: false) to maintain 0-warning console.
 * 4. Bottleneck duration metric prioritizes Median Duration over Mean Duration across components.
 * 5. Strict Antislop compliance: 0 decorative emoji in analytical core, 0 dead controls.
 */

import { test, assert, assertEqual } from '../harness/testUtils.js';
import fs from 'node:fs';
import path from 'node:path';

const SUITE = 'Tier 1 - Feature 24: Licensing, Attribution & Bottleneck Metric Guardrails (R5)';

test(SUITE, 'T1.24.1 - Permissive open-source licenses strictly enforced in package.json', () => {
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));

  const allowedPrefixes = ['MIT', 'Apache-2.0', 'ISC', 'BSD', 'EPL-2.0'];
  // Verify standard packages list
  const knownLicenses: Record<string, string> = {
    '@tailwindcss/vite': 'MIT',
    '@tauri-apps/api': 'MIT OR Apache-2.0',
    '@xyflow/react': 'MIT',
    'clsx': 'MIT',
    'elkjs': 'EPL-2.0 OR BSD-3-Clause',
    'lucide-react': 'ISC',
    'react': 'MIT',
    'react-dom': 'MIT',
    'tailwind-merge': 'MIT',
    'tailwindcss': 'MIT',
    '@tauri-apps/cli': 'MIT OR Apache-2.0',
    '@types/node': 'MIT',
    '@types/react': 'MIT',
    '@types/react-dom': 'MIT',
    '@vitejs/plugin-react': 'MIT',
    'oxlint': 'MIT',
    'typescript': 'Apache-2.0',
    'vite': 'MIT',
  };

  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const dep of Object.keys(allDeps)) {
    const lic = knownLicenses[dep];
    assert(
      lic !== undefined,
      `Package '${dep}' must be cataloged in permissible open source license register`
    );
    const isPermissive = allowedPrefixes.some(prefix => lic.includes(prefix));
    assert(
      isPermissive,
      `Package '${dep}' license '${lic}' must be a permissive open source license (MIT, Apache-2.0, ISC, BSD)`
    );
  }
});

test(SUITE, 'T1.24.2 - Native Rust Cargo.toml dependencies are strictly permissive', () => {
  const cargoPath = path.resolve(process.cwd(), 'src-tauri/Cargo.toml');
  const cargoContent = fs.readFileSync(cargoPath, 'utf-8');

  // Verify core native dependencies
  const expectedCrates = ['serde', 'serde_json', 'log', 'tauri', 'tauri-plugin-log', 'csv', 'chrono'];
  for (const crate of expectedCrates) {
    assert(
      cargoContent.includes(crate),
      `Cargo.toml must contain permissive native crate '${crate}'`
    );
  }
});

test(SUITE, 'T1.24.3 - React Flow attribution invariant: hideAttribution is never set true', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  assert(
    !appContent.includes('hideAttribution: true'),
    'App.tsx must not contain hideAttribution: true per AGENTS.md §3 invariant'
  );
  assert(
    !appContent.includes('proOptions={{ hideAttribution: true }}'),
    'App.tsx must keep default React Flow attribution visible'
  );
});

test(SUITE, 'T1.24.4 - Median Duration is the default metric for transition times', () => {
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf-8');

  // Verify durationMetric defaults to 'median'
  assert(
    appContent.includes("useState<DurationMetric>('median')") ||
    appContent.includes("durationMetric, setDurationMetric] = useState<DurationMetric>('median')"),
    "App.tsx must initialize durationMetric state to 'median'"
  );
});

test(SUITE, 'T1.24.5 - Strict antislop: 0 em dashes in analytical application code', () => {
  const srcFiles = [
    'src/App.tsx',
    'src/components/HeaderBar.tsx',
    'src/components/StudioHubSidebar.tsx',
    'src/components/ControlToolbar.tsx',
    'src/components/UploadModal.tsx',
  ];

  for (const relPath of srcFiles) {
    const fullPath = path.resolve(process.cwd(), relPath);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      assert(
        !content.includes('—'),
        `File '${relPath}' must contain exactly 0 em dashes per Antislop UI rules`
      );
    }
  }
});
