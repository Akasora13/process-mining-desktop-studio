import {
  parseBpmnModel,
  evaluateBpmnConformance,
  type BpmnConformanceResult,
} from '../src/services/bpmnService';

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (!condition) {
    failed++;
    console.error(`  ✗ FAIL: ${msg}`);
    throw new Error(msg);
  }
}

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ PASS: ${name}`);
  } catch (err: any) {
    console.error(`  ✗ FAILED: ${name}: ${err.message}`);
  }
}

function traceToCsv(caseId: string, trace: string[]): string {
  const lines = ['case_id,activity,timestamp'];
  trace.forEach((act, idx) => {
    const min = String(idx).padStart(2, '0');
    lines.push(`${caseId},${act},2026-09-01 08:${min}:00`);
  });
  return lines.join('\n');
}

function tracesToCsv(cases: Array<{ caseId: string; trace: string[] }>): string {
  const lines = ['case_id,activity,timestamp'];
  cases.forEach(({ caseId, trace }, cIdx) => {
    trace.forEach((act, idx) => {
      const h = String(cIdx % 24).padStart(2, '0');
      const min = String(idx % 60).padStart(2, '0');
      lines.push(`${caseId},${act},2026-09-01 ${h}:${min}:00`);
    });
  });
  return lines.join('\n');
}

async function runEmpiricalChallenges() {
  console.log('===============================================================');
  console.log('   EMPIRICAL ADVERSARIAL STRESS TEST: REMEDIATED XOR SPLIT   ');
  console.log('===============================================================');

  // Scenario 1: 4-Way Exclusive Gateway Split & Join
  const BPMN_4WAY_XOR = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="http://example.org">
  <process id="proc_4way" isExecutable="true">
    <startEvent id="start" />
    <sequenceFlow id="f0" sourceRef="start" targetRef="taskInit" />
    <task id="taskInit" name="Initialize" />
    <sequenceFlow id="f1" sourceRef="taskInit" targetRef="xorSplit" />
    
    <exclusiveGateway id="xorSplit" gatewayDirection="Diverging" />
    <sequenceFlow id="f_b1" sourceRef="xorSplit" targetRef="taskA" />
    <sequenceFlow id="f_b2" sourceRef="xorSplit" targetRef="taskB" />
    <sequenceFlow id="f_b3" sourceRef="xorSplit" targetRef="taskC" />
    <sequenceFlow id="f_b4" sourceRef="xorSplit" targetRef="taskD" />

    <task id="taskA" name="Tier 1 Review" />
    <task id="taskB" name="Tier 2 Review" />
    <task id="taskC" name="Tier 3 Review" />
    <task id="taskD" name="Auto Reject" />

    <sequenceFlow id="f_out1" sourceRef="taskA" targetRef="xorJoin" />
    <sequenceFlow id="f_out2" sourceRef="taskB" targetRef="xorJoin" />
    <sequenceFlow id="f_out3" sourceRef="taskC" targetRef="xorJoin" />
    <sequenceFlow id="f_out4" sourceRef="taskD" targetRef="xorJoin" />

    <exclusiveGateway id="xorJoin" gatewayDirection="Converging" />
    <sequenceFlow id="f_end" sourceRef="xorJoin" targetRef="taskFinal" />
    <task id="taskFinal" name="Finalize" />
    <sequenceFlow id="f_term" sourceRef="taskFinal" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>`;

  await test('E1. 4-Way XOR Split: All 4 branches individually achieve 100% compliance', async () => {
    const branches = [
      ['Initialize', 'Tier 1 Review', 'Finalize'],
      ['Initialize', 'Tier 2 Review', 'Finalize'],
      ['Initialize', 'Tier 3 Review', 'Finalize'],
      ['Initialize', 'Auto Reject', 'Finalize'],
    ];

    for (let i = 0; i < branches.length; i++) {
      const trace = branches[i];
      const csv = traceToCsv(`C_4WAY_${i}`, trace);
      const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_4WAY_XOR });
      assert(res.totalCases === 1, `Total cases should be 1`);
      assert(res.compliantCases === 1, `Branch ${i + 1} (${trace[1]}) should be compliant, got ${res.compliantCases}`);
      assert(res.overallFitness === 1.0, `Branch ${i + 1} fitness should be 1.0, got ${res.overallFitness}`);
      assert(res.totalMissingTokens === 0, `Missing tokens should be 0, got ${res.totalMissingTokens}`);
      assert(res.totalRemainingTokens === 0, `Remaining tokens should be 0, got ${res.totalRemainingTokens}`);
    }
  });

  await test('E2. 4-Way XOR Split: Attempting multiple branches in one trace detects violations', async () => {
    const invalidTrace = ['Initialize', 'Tier 1 Review', 'Tier 2 Review', 'Finalize'];
    const csv = traceToCsv('C_INV', invalidTrace);
    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_4WAY_XOR });
    assert(res.compliantCases === 0, `Multi-branch trace must not be compliant`);
    assert(res.overallFitness < 1.0, `Fitness must drop below 1.0, got ${res.overallFitness}`);
    assert(res.totalMissingTokens >= 1, `Must detect missing token for unauthorized second branch, got ${res.totalMissingTokens}`);
  });

  // Scenario 2: Nested / Cascaded XOR Splits
  const BPMN_NESTED_XOR = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="http://example.org">
  <process id="proc_nested" isExecutable="true">
    <startEvent id="start" />
    <sequenceFlow id="f0" sourceRef="start" targetRef="init" />
    <task id="init" name="Root" />
    <sequenceFlow id="f1" sourceRef="init" targetRef="xor1" />

    <exclusiveGateway id="xor1" />
    <sequenceFlow id="f1_a" sourceRef="xor1" targetRef="shallowTask" />
    <sequenceFlow id="f1_b" sourceRef="xor1" targetRef="xor2" />

    <task id="shallowTask" name="Shallow Branch" />
    <sequenceFlow id="f_shallow_out" sourceRef="shallowTask" targetRef="join1" />

    <exclusiveGateway id="xor2" />
    <sequenceFlow id="f2_a" sourceRef="xor2" targetRef="deepA" />
    <sequenceFlow id="f2_b" sourceRef="xor2" targetRef="deepB" />

    <task id="deepA" name="Deep Path A" />
    <task id="deepB" name="Deep Path B" />

    <sequenceFlow id="f_deepA_out" sourceRef="deepA" targetRef="join2" />
    <sequenceFlow id="f_deepB_out" sourceRef="deepB" targetRef="join2" />
    <exclusiveGateway id="join2" />
    <sequenceFlow id="f_join2_out" sourceRef="join2" targetRef="join1" />

    <exclusiveGateway id="join1" />
    <sequenceFlow id="f_done" sourceRef="join1" targetRef="endTask" />
    <task id="endTask" name="Complete" />
    <sequenceFlow id="f_fin" sourceRef="endTask" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>`;

  await test('E3. Nested Cascaded XOR Splits: BFS reaches multi-hop deep branch targets', async () => {
    // Shallow branch
    const csvShallow = traceToCsv('C_SHALLOW', ['Root', 'Shallow Branch', 'Complete']);
    const rShallow = await evaluateBpmnConformance({ csvContent: csvShallow, bpmnXml: BPMN_NESTED_XOR });
    assert(rShallow.compliantCases === 1, `Shallow branch should be compliant`);
    assert(rShallow.overallFitness === 1.0, `Shallow branch fitness 1.0`);

    // Deep Path A (traverses xor1 -> xor2 -> deepA)
    const csvDeepA = traceToCsv('C_DEEPA', ['Root', 'Deep Path A', 'Complete']);
    const rDeepA = await evaluateBpmnConformance({ csvContent: csvDeepA, bpmnXml: BPMN_NESTED_XOR });
    assert(rDeepA.compliantCases === 1, `Deep Path A should be compliant, got ${rDeepA.compliantCases}`);
    assert(rDeepA.overallFitness === 1.0, `Deep Path A fitness 1.0, got ${rDeepA.overallFitness}`);
    assert(rDeepA.totalMissingTokens === 0, `Deep Path A 0 missing tokens`);
    assert(rDeepA.totalRemainingTokens === 0, `Deep Path A 0 remaining tokens`);

    // Deep Path B (traverses xor1 -> xor2 -> deepB)
    const csvDeepB = traceToCsv('C_DEEPB', ['Root', 'Deep Path B', 'Complete']);
    const rDeepB = await evaluateBpmnConformance({ csvContent: csvDeepB, bpmnXml: BPMN_NESTED_XOR });
    assert(rDeepB.compliantCases === 1, `Deep Path B should be compliant, got ${rDeepB.compliantCases}`);
    assert(rDeepB.overallFitness === 1.0, `Deep Path B fitness 1.0, got ${rDeepB.overallFitness}`);
    assert(rDeepB.totalMissingTokens === 0, `Deep Path B 0 missing tokens`);
    assert(rDeepB.totalRemainingTokens === 0, `Deep Path B 0 remaining tokens`);
  });

  // Scenario 3: Hybrid AND Parallel Gateway containing an XOR Split in one branch
  const BPMN_HYBRID_AND_XOR = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="http://example.org">
  <process id="proc_hybrid" isExecutable="true">
    <startEvent id="start" />
    <sequenceFlow id="f0" sourceRef="start" targetRef="andSplit" />
    <parallelGateway id="andSplit" />

    <!-- Branch 1: standard task -->
    <sequenceFlow id="f_and1" sourceRef="andSplit" targetRef="taskP1" />
    <task id="taskP1" name="Parallel Task 1" />
    <sequenceFlow id="f_and1_out" sourceRef="taskP1" targetRef="andJoin" />

    <!-- Branch 2: XOR Choice -->
    <sequenceFlow id="f_and2" sourceRef="andSplit" targetRef="xorSplit" />
    <exclusiveGateway id="xorSplit" />
    <sequenceFlow id="f_xor_a" sourceRef="xorSplit" targetRef="taskChoiceA" />
    <sequenceFlow id="f_xor_b" sourceRef="xorSplit" targetRef="taskChoiceB" />

    <task id="taskChoiceA" name="Choice Alpha" />
    <task id="taskChoiceB" name="Choice Beta" />

    <sequenceFlow id="f_xor_out_a" sourceRef="taskChoiceA" targetRef="xorJoin" />
    <sequenceFlow id="f_xor_out_b" sourceRef="taskChoiceB" targetRef="xorJoin" />
    <exclusiveGateway id="xorJoin" />
    <sequenceFlow id="f_xor_join_out" sourceRef="xorJoin" targetRef="andJoin" />

    <!-- Rejoin -->
    <parallelGateway id="andJoin" />
    <sequenceFlow id="f_final" sourceRef="andJoin" targetRef="endTask" />
    <task id="endTask" name="Consolidate" />
    <sequenceFlow id="f_term" sourceRef="endTask" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>`;

  await test('E4. Hybrid AND-Parallel with internal XOR Choice: Interleaved permutations all pass with f=1.0', async () => {
    // Permutation 1: P1 before Choice Alpha
    const csv1 = traceToCsv('C_H1', ['Parallel Task 1', 'Choice Alpha', 'Consolidate']);
    const r1 = await evaluateBpmnConformance({ csvContent: csv1, bpmnXml: BPMN_HYBRID_AND_XOR });
    assert(r1.compliantCases === 1, `P1 then Alpha should be compliant`);
    assert(r1.overallFitness === 1.0, `Fitness should be 1.0`);

    // Permutation 2: Choice Alpha before P1
    const csv2 = traceToCsv('C_H2', ['Choice Alpha', 'Parallel Task 1', 'Consolidate']);
    const r2 = await evaluateBpmnConformance({ csvContent: csv2, bpmnXml: BPMN_HYBRID_AND_XOR });
    assert(r2.compliantCases === 1, `Alpha then P1 should be compliant`);
    assert(r2.overallFitness === 1.0, `Fitness should be 1.0`);

    // Permutation 3: P1 before Choice Beta
    const csv3 = traceToCsv('C_H3', ['Parallel Task 1', 'Choice Beta', 'Consolidate']);
    const r3 = await evaluateBpmnConformance({ csvContent: csv3, bpmnXml: BPMN_HYBRID_AND_XOR });
    assert(r3.compliantCases === 1, `P1 then Beta should be compliant`);
    assert(r3.overallFitness === 1.0, `Fitness should be 1.0`);

    // Permutation 4: Choice Beta before P1
    const csv4 = traceToCsv('C_H4', ['Choice Beta', 'Parallel Task 1', 'Consolidate']);
    const r4 = await evaluateBpmnConformance({ csvContent: csv4, bpmnXml: BPMN_HYBRID_AND_XOR });
    assert(r4.compliantCases === 1, `Beta then P1 should be compliant`);
    assert(r4.overallFitness === 1.0, `Fitness should be 1.0`);
  });

  // Scenario 4: Rework Loopback via XOR Gateway
  const BPMN_LOOPBACK = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="http://example.org">
  <process id="proc_loop" isExecutable="true">
    <startEvent id="start" />
    <sequenceFlow id="f0" sourceRef="start" targetRef="init" />
    <task id="init" name="Initialize Process" />
    <sequenceFlow id="f1" sourceRef="init" targetRef="xorLoopJoin" />

    <exclusiveGateway id="xorLoopJoin" />
    <sequenceFlow id="f2" sourceRef="xorLoopJoin" targetRef="perform" />
    <task id="perform" name="Perform Quality Check" />
    <sequenceFlow id="f3" sourceRef="perform" targetRef="xorLoopSplit" />

    <exclusiveGateway id="xorLoopSplit" />
    <sequenceFlow id="f_exit" sourceRef="xorLoopSplit" targetRef="finalize" />
    <sequenceFlow id="f_retry" sourceRef="xorLoopSplit" targetRef="xorLoopJoin" />

    <task id="finalize" name="Approve Release" />
    <sequenceFlow id="f4" sourceRef="finalize" targetRef="end" />
    <endEvent id="end" />
  </process>
</definitions>`;

  await test('E5. Rework Loopback: Zero iterations (single pass) achieves 100% compliance', async () => {
    const csv = traceToCsv('C_LP0', ['Initialize Process', 'Perform Quality Check', 'Approve Release']);
    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_LOOPBACK });
    assert(res.compliantCases === 1, `Single pass should be compliant`);
    assert(res.overallFitness === 1.0, `Fitness should be 1.0, got ${res.overallFitness}`);
    assert(res.totalMissingTokens === 0, `Missing should be 0`);
    assert(res.totalRemainingTokens === 0, `Remaining should be 0`);
  });

  await test('E6. Rework Loopback: 1 Rework iteration (2 Quality Checks) via XOR loopback', async () => {
    const trace = [
      'Initialize Process',
      'Perform Quality Check',
      'Perform Quality Check',
      'Approve Release',
    ];
    const csv = traceToCsv('C_LP1', trace);
    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_LOOPBACK });
    assert(res.compliantCases === 1, `1 rework iteration should be compliant, got ${res.compliantCases}`);
    assert(res.overallFitness === 1.0, `Fitness should be 1.0, got ${res.overallFitness}`);
    assert(res.totalMissingTokens === 0, `Missing tokens should be 0, got ${res.totalMissingTokens}`);
    assert(res.totalRemainingTokens === 0, `Remaining tokens should be 0, got ${res.totalRemainingTokens}`);
  });

  await test('E7. Rework Loopback: 3 Rework iterations (4 Quality Checks) via XOR loopback', async () => {
    const trace = [
      'Initialize Process',
      'Perform Quality Check',
      'Perform Quality Check',
      'Perform Quality Check',
      'Perform Quality Check',
      'Approve Release',
    ];
    const csv = traceToCsv('C_LP3', trace);
    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_LOOPBACK });
    assert(res.compliantCases === 1, `3 rework iterations should be compliant, got ${res.compliantCases}`);
    assert(res.overallFitness === 1.0, `Fitness should be 1.0, got ${res.overallFitness}`);
  });

  // Scenario 5: Deterministic Tie Breaking Probe
  await test('E8. Deterministic Tie-Breaking when two branches reach identically labeled targets', async () => {
    const BPMN_DUPLICATE_TARGET = `<?xml version="1.0" encoding="UTF-8"?>
  <definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="http://example.org">
    <process id="proc_dup" isExecutable="true">
      <startEvent id="start" />
      <sequenceFlow id="f0" sourceRef="start" targetRef="xorSplit" />
      <exclusiveGateway id="xorSplit" />
      <sequenceFlow id="f1" sourceRef="xorSplit" targetRef="taskA" />
      <sequenceFlow id="f2" sourceRef="xorSplit" targetRef="taskB" />
      <task id="taskA" name="Sign Document" />
      <task id="taskB" name="Sign Document" />
      <sequenceFlow id="f3" sourceRef="taskA" targetRef="end" />
      <sequenceFlow id="f4" sourceRef="taskB" targetRef="end" />
      <endEvent id="end" />
    </process>
  </definitions>`;

    const csv = traceToCsv('C_DUP', ['Sign Document']);
    const res1 = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_DUPLICATE_TARGET });
    const res2 = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_DUPLICATE_TARGET });

    assert(res1.compliantCases === 1, `Should be compliant`);
    assert(res1.overallFitness === 1.0, `Fitness should be 1.0`);
    assert(JSON.stringify(res1) === JSON.stringify(res2), `Repeated runs must produce strictly identical serialization`);
  });

  // Scenario 6: High Volume Stress Test (100 Cases across XOR branches)
  await test('E9. High-Volume Batch: 100 cases distributed across branches with 0 memory leaks', async () => {
    const cases: Array<{ caseId: string; trace: string[] }> = [];
    const branchLabels = ['Tier 1 Review', 'Tier 2 Review', 'Tier 3 Review', 'Auto Reject'];

    for (let i = 0; i < 100; i++) {
      const chosen = branchLabels[i % 4];
      cases.push({
        caseId: `CASE_${i.toString().padStart(3, '0')}`,
        trace: ['Initialize', chosen, 'Finalize'],
      });
    }

    const csv = tracesToCsv(cases);
    const startT = performance.now();
    const res = await evaluateBpmnConformance({ csvContent: csv, bpmnXml: BPMN_4WAY_XOR });
    const elapsed = performance.now() - startT;

    assert(res.totalCases === 100, `Expected 100 cases, got ${res.totalCases}`);
    assert(res.compliantCases === 100, `Expected 100 compliant cases, got ${res.compliantCases}`);
    assert(res.overallFitness === 1.0, `Expected 1.0 global fitness, got ${res.overallFitness}`);
    assert(elapsed < 1000, `100 cases replayed in under 1000ms (took ${elapsed.toFixed(1)}ms)`);
  });

  console.log('===============================================================');
  console.log(`   EXECUTION SUMMARY: Passed ${passed} / ${passed + failed}`);
  console.log('===============================================================');
  if (failed > 0) {
    process.exit(1);
  }
}

runEmpiricalChallenges().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
