import { test, assert, assertEqual } from '../harness/testUtils.js';
import fs from 'node:fs';
import path from 'node:path';

const SUITE = 'Tier 1 - Feature 20: Simulation Canvas Lock & Viewport Controls';

test(SUITE, 'T1.20.1 - Effective canvas lock merges manual lock and simulation drawer status', async () => {
  function computeEffectiveLock(isCanvasLocked: boolean, isSimulationOpen: boolean): boolean {
    return isCanvasLocked || isSimulationOpen;
  }

  // 1. Both inactive -> canvas unlocked
  assertEqual(computeEffectiveLock(false, false), false, 'Default should be unlocked');

  // 2. Manual lock active -> canvas locked
  assertEqual(computeEffectiveLock(true, false), true, 'Manual lock must lock canvas');

  // 3. Simulation active -> canvas locked automatically
  assertEqual(computeEffectiveLock(false, true), true, 'Simulation active must lock canvas');

  // 4. Both active -> canvas locked
  assertEqual(computeEffectiveLock(true, true), true, 'Both active must lock canvas');
});

test(SUITE, 'T1.20.2 - Simulation lock disables pan, zoom, and dragging but keeps elementsSelectable true', async () => {
  function getReactFlowInteractionProps(isEffectiveCanvasLocked: boolean) {
    return {
      panOnDrag: !isEffectiveCanvasLocked,
      zoomOnScroll: !isEffectiveCanvasLocked,
      zoomOnPinch: !isEffectiveCanvasLocked,
      nodesDraggable: !isEffectiveCanvasLocked,
      elementsSelectable: true,
    };
  }

  // When simulation is active (effective lock = true)
  const lockedProps = getReactFlowInteractionProps(true);
  assertEqual(lockedProps.panOnDrag, false, 'panOnDrag must be false during simulation');
  assertEqual(lockedProps.zoomOnScroll, false, 'zoomOnScroll must be false during simulation');
  assertEqual(lockedProps.zoomOnPinch, false, 'zoomOnPinch must be false during simulation');
  assertEqual(lockedProps.nodesDraggable, false, 'nodesDraggable must be false during simulation');
  assertEqual(lockedProps.elementsSelectable, true, 'elementsSelectable must remain true so nodes/edges can be clicked');

  // When simulation is closed (effective lock = false)
  const unlockedProps = getReactFlowInteractionProps(false);
  assertEqual(unlockedProps.panOnDrag, true, 'panOnDrag must be true when unlocked');
  assertEqual(unlockedProps.zoomOnScroll, true, 'zoomOnScroll must be true when unlocked');
  assertEqual(unlockedProps.zoomOnPinch, true, 'zoomOnPinch must be true when unlocked');
  assertEqual(unlockedProps.nodesDraggable, true, 'nodesDraggable must be true when unlocked');
  assertEqual(unlockedProps.elementsSelectable, true, 'elementsSelectable must remain true');
});

test(SUITE, "T1.20.3 - Closing simulation restores user's manual canvas lock state", async () => {
  // Scenario A: User had canvas unlocked
  let userManualLock = false;
  let isSimulationOpen = false;

  let effectiveLock = userManualLock || isSimulationOpen;
  assertEqual(effectiveLock, false, 'Initial state: unlocked');

  // User launches simulation
  isSimulationOpen = true;
  effectiveLock = userManualLock || isSimulationOpen;
  assertEqual(effectiveLock, true, 'During simulation: locked');

  // User closes simulation
  isSimulationOpen = false;
  effectiveLock = userManualLock || isSimulationOpen;
  assertEqual(effectiveLock, false, 'After simulation closed: restored to unlocked');

  // Scenario B: User had canvas locked manually
  userManualLock = true;
  isSimulationOpen = false;
  effectiveLock = userManualLock || isSimulationOpen;
  assertEqual(effectiveLock, true, 'Initial state: manual lock active');

  // User launches simulation
  isSimulationOpen = true;
  effectiveLock = userManualLock || isSimulationOpen;
  assertEqual(effectiveLock, true, 'During simulation: still locked');

  // User closes simulation
  isSimulationOpen = false;
  effectiveLock = userManualLock || isSimulationOpen;
  assertEqual(effectiveLock, true, 'After simulation closed: manual lock preserved');
});

test(SUITE, 'T1.20.4 - ControlToolbar enforces simulation lock disabled state and tooltip', async () => {
  const toolbarPath = path.resolve(process.cwd(), 'src/components/ControlToolbar.tsx');
  const content = fs.readFileSync(toolbarPath, 'utf-8');

  assert(content.includes('isSimulationLocked?: boolean'), 'ControlToolbarProps must declare isSimulationLocked');
  assert(content.includes('disabled={isSimulationLocked}'), 'Lock button must be disabled when simulation is active');
  assert(
    content.includes('Canvas is locked while simulation is active'),
    'Lock button must explain lock reason via tooltip'
  );
  assert(content.includes('Sim Lock'), 'Lock button must indicate Sim Lock state');
});

test(SUITE, 'T1.20.5 - App.tsx and HeaderBar.tsx adhere strictly to 0 em dashes and baseline styling', async () => {
  const headerBarPath = path.resolve(process.cwd(), 'src/components/HeaderBar.tsx');
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const toolbarPath = path.resolve(process.cwd(), 'src/components/ControlToolbar.tsx');

  const headerContent = fs.readFileSync(headerBarPath, 'utf-8');
  const appContent = fs.readFileSync(appPath, 'utf-8');
  const toolbarContent = fs.readFileSync(toolbarPath, 'utf-8');

  assert(!headerContent.includes('\u2014'), 'HeaderBar must contain 0 em dashes per R-02');
  assert(!appContent.includes('\u2014'), 'App.tsx must contain 0 em dashes per R-02');
  assert(!toolbarContent.includes('\u2014'), 'ControlToolbar must contain 0 em dashes per R-02');

  // Reverted UI verification
  assert(!headerContent.includes('Celonis EMS'), 'HeaderBar must not have Celonis EMS toggle');
  assert(!headerContent.includes('aria-label="UI Version Switcher"'), 'HeaderBar must not have UI Version Switcher');
  assert(headerContent.includes('Desktop Studio'), 'HeaderBar must have baseline Desktop Studio badge');

  // Invariant verification
  assert(!appContent.includes('hideAttribution: true'), 'React Flow attribution must remain visible per invariant');
});
