import { parseBpmnModel, evaluateBpmnConformance } from '../src/services/bpmnService.js';

async function main() {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL">
    <bpmn:process id="P_Math" name="Math Fitness Test">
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

  const csv = `case_id,activity,timestamp
SKIP_CASE,A,2026-09-01 08:00:00
SKIP_CASE,C,2026-09-01 08:10:00
SKIP_CASE,D,2026-09-01 08:20:00`;

  const result = await evaluateBpmnConformance({
    csvContent: csv,
    bpmnXml: xml,
  });

  const rec = result.caseRecords[0];
  console.log('SKIP_CASE replay token metrics:', {
    produced: rec.producedTokens,
    consumed: rec.consumedTokens,
    missing: rec.missingTokens,
    remaining: rec.remainingTokens,
    fitness: rec.fitness,
    fitnessScore: rec.fitnessScore,
    deviations: rec.deviations,
  });
}

main().catch(console.error);
