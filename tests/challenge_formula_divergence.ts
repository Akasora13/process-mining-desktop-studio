import { evaluateBpmnConformance } from '../src/services/bpmnService.js';

async function main() {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="P_Math2" name="Math Fitness Test 2">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="tA"/>
      <bpmn:task id="tA" name="A"/>
      <bpmn:sequenceFlow id="f2" sourceRef="tA" targetRef="tB"/>
      <bpmn:task id="tB" name="B"/>
      <bpmn:sequenceFlow id="f3" sourceRef="tB" targetRef="tC"/>
      <bpmn:task id="tC" name="C"/>
      <bpmn:sequenceFlow id="f4" sourceRef="tC" targetRef="tD"/>
      <bpmn:task id="tD" name="D"/>
      <bpmn:sequenceFlow id="f5" sourceRef="tD" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // 1. Premature termination: A -> B
  const csvPremature = `case_id,activity,timestamp
PREMATURE,A,2026-09-01 08:00:00
PREMATURE,B,2026-09-01 08:10:00`;

  // 2. Extra unmapped or looping activity
  const resPremature = await evaluateBpmnConformance({
    csvContent: csvPremature,
    bpmnXml: xml,
  });

  const rec1 = resPremature.caseRecords[0];
  console.log('PREMATURE (A -> B) token metrics:', {
    produced: rec1.producedTokens,
    consumed: rec1.consumedTokens,
    missing: rec1.missingTokens,
    remaining: rec1.remainingTokens,
    fitness: rec1.fitness,
    fitnessScore: rec1.fitnessScore,
  });

  const m = rec1.missingTokens;
  const c = rec1.consumedTokens;
  const r = rec1.remainingTokens;
  const p = rec1.producedTokens;

  const rozinat = 0.5 * (1 - m / c) + 0.5 * (1 - r / p);
  const naiveSingleFraction = 1 - (m + r) / (c + p);
  console.log('Formula Comparison for PREMATURE:');
  console.log('  Rozinat & van der Aalst (2008):', rozinat);
  console.log('  Naive single fraction:', naiveSingleFraction);
  console.log('  Actual engine fitness:', rec1.fitness);

  // 3. Extra activity or parallel branch with skip on one side
  const xmlParallel = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="P_Asym" name="Asymmetric Parallel">
      <bpmn:startEvent id="s"/>
      <bpmn:sequenceFlow id="f0" sourceRef="s" targetRef="andSplit"/>
      <bpmn:parallelGateway id="andSplit" name="Split" gatewayDirection="Diverging"/>
      <bpmn:sequenceFlow id="fA" sourceRef="andSplit" targetRef="tA"/>
      <bpmn:sequenceFlow id="fB" sourceRef="andSplit" targetRef="tB"/>
      <bpmn:task id="tA" name="Branch A"/>
      <bpmn:task id="tB" name="Branch B"/>
      <bpmn:sequenceFlow id="fB2" sourceRef="tB" targetRef="tB2"/>
      <bpmn:task id="tB2" name="Branch B2"/>
      <bpmn:sequenceFlow id="fA_out" sourceRef="tA" targetRef="andJoin"/>
      <bpmn:sequenceFlow id="fB_out" sourceRef="tB2" targetRef="andJoin"/>
      <bpmn:parallelGateway id="andJoin" name="Join" gatewayDirection="Converging"/>
      <bpmn:sequenceFlow id="fEnd" sourceRef="andJoin" targetRef="e"/>
      <bpmn:endEvent id="e"/>
    </bpmn:process>
  </bpmn:definitions>`;

  // Asymmetric skip: executed Branch A, but omitted Branch B and B2
  const csvAsym = `case_id,activity,timestamp
ASYM,Branch A,2026-09-01 08:00:00`;

  const resAsym = await evaluateBpmnConformance({
    csvContent: csvAsym,
    bpmnXml: xmlParallel,
  });

  const rec2 = resAsym.caseRecords[0];
  console.log('ASYM (Branch A only) token metrics:', {
    produced: rec2.producedTokens,
    consumed: rec2.consumedTokens,
    missing: rec2.missingTokens,
    remaining: rec2.remainingTokens,
    fitness: rec2.fitness,
    fitnessScore: rec2.fitnessScore,
  });

  const m2 = rec2.missingTokens;
  const c2 = rec2.consumedTokens;
  const r2 = rec2.remainingTokens;
  const p2 = rec2.producedTokens;

  const rozinat2 = 0.5 * (1 - m2 / c2) + 0.5 * (1 - r2 / p2);
  const naiveSingleFraction2 = 1 - (m2 + r2) / (c2 + p2);
  console.log('Formula Comparison for ASYM:');
  console.log('  Rozinat & van der Aalst (2008):', rozinat2);
  console.log('  Naive single fraction:', naiveSingleFraction2);
  console.log('  Actual engine fitness:', rec2.fitness);
}

main().catch(console.error);
