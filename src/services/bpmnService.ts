/**
 * BPMN 2.0 Ingestion & Petri Net Alignment Service.
 * Provides Tauri IPC invocation with pure TypeScript in-memory fallback engine
 * for headless Node.js test runners and browser sandbox environments.
 */

import { invoke } from '@tauri-apps/api/core';
import type {
  BpmnParseResult,
  BpmnReplayResult,
  BpmnGatewayInfo,
  ConcurrencyPair,
  StructuralDeviationEdge,
  BpmnCaseReplayRecord,
  BpmnDeviationDetail,
  EvaluateBpmnParams,
  EvaluateGoldenVariantParams,
} from '../types/bpmn';
import type { EventRecord, FilterCriteria } from '../types/processMining';
import {
  isTauriEnvironment,
  parseCsvToEvents,
  sliceEventLog,
  DEFAULT_SAMPLE_CSV,
} from './tauriApi';

export type * from '../types/bpmn';

/**
 * Embedded canonical sample BPMN 2.0 XML model matching `loan_application_model.bpmn`.
 * Features an AND-split parallel gateway between "Verify Identity & Documents" and "Check Credit Score".
 */
export const LOAN_APPLICATION_SAMPLE_BPMN = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  id="Definitions_LoanApp"
                  targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="LoanApplicationProcess" name="Loan Application Banking Process" isExecutable="true">
    <bpmn:startEvent id="StartEvent_1" name="Application Received"/>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="Task_Submit"/>
    
    <bpmn:task id="Task_Submit" name="Submit Application"/>
    <bpmn:sequenceFlow id="Flow_2" sourceRef="Task_Submit" targetRef="Gateway_AND_Split"/>
    
    <bpmn:parallelGateway id="Gateway_AND_Split" name="Parallel Review Split" gatewayDirection="Diverging"/>
    <bpmn:sequenceFlow id="Flow_3" sourceRef="Gateway_AND_Split" targetRef="Task_VerifyDocs"/>
    <bpmn:sequenceFlow id="Flow_4" sourceRef="Gateway_AND_Split" targetRef="Task_CheckCredit"/>
    
    <bpmn:task id="Task_VerifyDocs" name="Verify Identity &amp; Documents"/>
    <bpmn:task id="Task_CheckCredit" name="Check Credit Score"/>
    
    <bpmn:sequenceFlow id="Flow_5" sourceRef="Task_VerifyDocs" targetRef="Gateway_AND_Join"/>
    <bpmn:sequenceFlow id="Flow_6" sourceRef="Task_CheckCredit" targetRef="Gateway_AND_Join"/>
    <bpmn:parallelGateway id="Gateway_AND_Join" name="Parallel Review Join" gatewayDirection="Converging"/>
    
    <bpmn:sequenceFlow id="Flow_7" sourceRef="Gateway_AND_Join" targetRef="Task_AssessRisk"/>
    <bpmn:task id="Task_AssessRisk" name="Assess Loan Risk"/>
    
    <bpmn:sequenceFlow id="Flow_8" sourceRef="Task_AssessRisk" targetRef="Task_ManagerApproval"/>
    <bpmn:task id="Task_ManagerApproval" name="Manager Approval"/>
    
    <bpmn:sequenceFlow id="Flow_9" sourceRef="Task_ManagerApproval" targetRef="Task_ApproveLoan"/>
    <bpmn:task id="Task_ApproveLoan" name="Approve Loan"/>
    
    <bpmn:sequenceFlow id="Flow_10" sourceRef="Task_ApproveLoan" targetRef="Task_SendOffer"/>
    <bpmn:task id="Task_SendOffer" name="Send Loan Offer"/>
    
    <bpmn:sequenceFlow id="Flow_11" sourceRef="Task_SendOffer" targetRef="Task_AcceptOffer"/>
    <bpmn:task id="Task_AcceptOffer" name="Customer Accepted Offer"/>
    
    <bpmn:sequenceFlow id="Flow_12" sourceRef="Task_AcceptOffer" targetRef="Task_Disburse"/>
    <bpmn:task id="Task_Disburse" name="Disburse Funds"/>
    
    <bpmn:sequenceFlow id="Flow_13" sourceRef="Task_Disburse" targetRef="EndEvent_1"/>
    <bpmn:endEvent id="EndEvent_1" name="Loan Completed"/>
  </bpmn:process>
</bpmn:definitions>`;

// =============================================================================
// Public API
// =============================================================================

/**
 * Loads the built-in sample BPMN 2.0 XML model.
 * In Tauri: invokes 'load_sample_bpmn_model'.
 * In Browser/Node: returns embedded LOAN_APPLICATION_SAMPLE_BPMN string.
 */
export async function loadSampleBpmnModel(): Promise<string> {
  if (isTauriEnvironment()) {
    try {
      return await invoke<string>('load_sample_bpmn_model');
    } catch (err) {
      console.warn('Tauri invoke load_sample_bpmn_model failed, falling back:', err);
    }
  }
  return LOAN_APPLICATION_SAMPLE_BPMN;
}

/**
 * Parses BPMN 2.0 XML into structural AST summary.
 * In Tauri: invokes 'parse_bpmn_model'.
 * In Browser/Node: parses XML using pure TypeScript parser.
 */
export async function parseBpmnModel(bpmnXml: string): Promise<BpmnParseResult> {
  const xml = bpmnXml && bpmnXml.trim().length > 0 ? bpmnXml : LOAN_APPLICATION_SAMPLE_BPMN;

  if (isTauriEnvironment()) {
    try {
      return await invoke<BpmnParseResult>('parse_bpmn_model', { bpmnXml: xml });
    } catch (err) {
      console.warn('Tauri invoke parse_bpmn_model failed, falling back to TS parser:', err);
    }
  }

  return parseBpmnXmlPureTs(xml);
}

/**
 * Evaluates BPMN 2.0 XML conformance across an event log using token-based Petri Net replay.
 * In Tauri: invokes 'evaluate_bpmn_conformance'.
 * In Browser/Node: executes full pure TS Petri Net replay with parallelism invariance.
 */
export async function evaluateBpmnConformance(
  csvContentOrParams: string | EvaluateBpmnParams,
  caseCol?: string,
  activityCol?: string,
  timeCol?: string,
  bpmnXml?: string,
  filterCriteria?: FilterCriteria
): Promise<BpmnReplayResult> {
  let params: EvaluateBpmnParams;
  if (typeof csvContentOrParams === 'object') {
    params = csvContentOrParams;
  } else {
    params = {
      csvContent: csvContentOrParams,
      caseCol,
      activityCol,
      timeCol,
      bpmnXml,
      filterCriteria,
    };
  }

  const csv = params.csvContent && params.csvContent.trim().length > 0 ? params.csvContent : DEFAULT_SAMPLE_CSV;
  const cCol = params.caseCol && params.caseCol.trim().length > 0 ? params.caseCol : 'case_id';
  const aCol = params.activityCol && params.activityCol.trim().length > 0 ? params.activityCol : 'activity';
  const tCol = params.timeCol && params.timeCol.trim().length > 0 ? params.timeCol : 'timestamp';
  const xml = params.bpmnXml && params.bpmnXml.trim().length > 0 ? params.bpmnXml : LOAN_APPLICATION_SAMPLE_BPMN;

  if (isTauriEnvironment()) {
    try {
      return await invoke<BpmnReplayResult>('evaluate_bpmn_conformance', {
        csvContent: csv,
        caseCol: cCol,
        activityCol: aCol,
        timeCol: tCol,
        bpmnXml: xml,
        filterCriteria: params.filterCriteria,
      });
    } catch (err) {
      console.warn('Tauri invoke evaluate_bpmn_conformance failed, falling back to TS replay:', err);
    }
  }

  let events = parseCsvToEvents(csv, cCol, aCol, tCol);
  if (params.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }

  return replayBpmnPureTs(events, xml);
}

/**
 * Evaluates Golden Variant conformance across an event log by converting
 * the variant activity sequence into a canonical WorkFlow Net.
 * In Tauri: invokes 'evaluate_golden_variant_conformance'.
 * In Browser/Node: executes pure TS linear Petri Net token replay.
 */
export async function evaluateGoldenVariantConformance(
  csvContentOrParams: string | EvaluateGoldenVariantParams,
  caseCol?: string,
  activityCol?: string,
  timeCol?: string,
  variantActivities?: string[],
  filterCriteria?: FilterCriteria
): Promise<BpmnReplayResult> {
  let params: EvaluateGoldenVariantParams;
  if (typeof csvContentOrParams === 'object') {
    params = csvContentOrParams;
  } else {
    params = {
      csvContent: csvContentOrParams,
      caseCol,
      activityCol,
      timeCol,
      variantActivities: variantActivities ?? [],
      filterCriteria,
    };
  }

  const csv = params.csvContent && params.csvContent.trim().length > 0 ? params.csvContent : DEFAULT_SAMPLE_CSV;
  const cCol = params.caseCol && params.caseCol.trim().length > 0 ? params.caseCol : 'case_id';
  const aCol = params.activityCol && params.activityCol.trim().length > 0 ? params.activityCol : 'activity';
  const tCol = params.timeCol && params.timeCol.trim().length > 0 ? params.timeCol : 'timestamp';
  const activities = params.variantActivities ?? [];

  if (isTauriEnvironment()) {
    try {
      return await invoke<BpmnReplayResult>('evaluate_golden_variant_conformance', {
        csvContent: csv,
        caseCol: cCol,
        activityCol: aCol,
        timeCol: tCol,
        variantActivities: activities,
        filterCriteria: params.filterCriteria,
      });
    } catch (err) {
      console.warn('Tauri invoke evaluate_golden_variant_conformance failed, falling back to TS replay:', err);
    }
  }

  let events = parseCsvToEvents(csv, cCol, aCol, tCol);
  if (params.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }

  return replayGoldenVariantPureTs(events, activities);
}

// =============================================================================
// Pure TypeScript Fallback Engine (Zero External Dependencies)
// =============================================================================

interface ParsedBpmnInternal {
  processId: string;
  processName: string;
  tasks: Array<{ id: string; name: string }>;
  startEvents: Array<{ id: string; name: string }>;
  endEvents: Array<{ id: string; name: string }>;
  intermediateEvents: Array<{ id: string; name: string }>;
  parallelGateways: Array<{ id: string; name: string; direction: string }>;
  exclusiveGateways: Array<{ id: string; name: string; direction: string }>;
  sequenceFlows: Array<{ id: string; name?: string; sourceRef: string; targetRef: string }>;
  nodeIncoming: Map<string, string[]>;
  nodeOutgoing: Map<string, string[]>;
}

export interface PetriNetPlace {
  id: string;
  name?: string;
}

export interface PetriNetTransition {
  id: string;
  label?: string; // Visible task name, or undefined for silent tau transition
  isSilent: boolean;
  preset: string[];  // input places
  postset: string[]; // output places
}

export interface TsWorkFlowNet {
  places: Map<string, PetriNetPlace>;
  transitions: Map<string, PetriNetTransition>;
  sourcePlace: string;
  sinkPlace: string;
}

function unescapeXml(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

/**
 * Pure TypeScript regex-based BPMN 2.0 XML parser.
 * Handles Camunda, Signavio, and standard OMG namespaces without requiring DOMParser.
 */
function parseBpmnXmlPureTs(xmlString: string): BpmnParseResult {
  const cleanXml = xmlString.replace(/^\uFEFF/, '').trim();
  if (!cleanXml) {
    throw new Error('BPMN XML content is empty');
  }

  const model = parseBpmnXmlInternal(cleanXml);
  const net = buildWorkFlowNetFromParsed(model);
  const concurrencyPairs = extractConcurrencyPairsTs(model);

  const gateways: BpmnGatewayInfo[] = [
    ...model.parallelGateways.map((g) => ({
      id: g.id,
      name: g.name,
      gatewayType: 'parallel',
      direction: g.direction,
      incomingCount: (model.nodeIncoming.get(g.id) || []).length,
      outgoingCount: (model.nodeOutgoing.get(g.id) || []).length,
    })),
    ...model.exclusiveGateways.map((g) => ({
      id: g.id,
      name: g.name,
      gatewayType: 'exclusive',
      direction: g.direction,
      incomingCount: (model.nodeIncoming.get(g.id) || []).length,
      outgoingCount: (model.nodeOutgoing.get(g.id) || []).length,
    })),
  ];

  return {
    processId: model.processId,
    processName: model.processName,
    tasks: model.tasks.map((t) => t.name),
    gateways,
    sequenceFlowsCount: model.sequenceFlows.length,
    placesCount: net.places.size,
    transitionsCount: net.transitions.size,
    concurrencyPairs,
  };
}

function parseBpmnXmlInternal(xml: string): ParsedBpmnInternal {
  // Extract process tag
  let processId = 'process_1';
  let processName = 'BPMN Process';
  const processMatch = xml.match(/<(?:\w+:)?process\s+([^>]+)>/i);
  if (processMatch) {
    const attrs = processMatch[1];
    const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
    if (idMatch) processId = idMatch[1];
    const nameMatch = attrs.match(/\bname=["']([^"']+)["']/i);
    if (nameMatch) processName = unescapeXml(nameMatch[1]);
  }

  // Helper to extract elements by tag regex
  const extractElements = (tagPattern: RegExp) => {
    const items: Array<{ id: string; name: string; rawAttrs: string; body: string }> = [];
    const re = new RegExp(tagPattern.source, 'gi');
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) !== null) {
      const rawAttrs = m[1] || '';
      const body = m[2] || '';
      const idM = rawAttrs.match(/\bid=["']([^"']+)["']/i);
      const nameM = rawAttrs.match(/\bname=["']([^"']+)["']/i);
      if (idM) {
        let name = nameM ? unescapeXml(nameM[1]) : idM[1];
        // If name attribute was empty, check for inner <name> tag
        if (!nameM) {
          const innerNameM = body.match(/<(?:\w+:)?name>([^<]+)<\//i);
          if (innerNameM) name = unescapeXml(innerNameM[1]);
        }
        items.push({ id: idM[1], name, rawAttrs, body });
      }
    }
    return items;
  };

  // 1. Start Events
  const rawStartEvents = extractElements(/<(?:\w+:)?startEvent\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?startEvent>)/);
  const startEvents = rawStartEvents.map((e) => ({ id: e.id, name: e.name }));

  // 2. End Events
  const rawEndEvents = extractElements(/<(?:\w+:)?endEvent\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?endEvent>)/);
  const endEvents = rawEndEvents.map((e) => ({ id: e.id, name: e.name }));

  // 2b. Intermediate Events
  const rawIntermediateEvents = extractElements(
    /<(?:\w+:)?(?:intermediateCatchEvent|intermediateThrowEvent)\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?(?:intermediateCatchEvent|intermediateThrowEvent)>)/
  );
  const intermediateEvents = rawIntermediateEvents.map((e) => ({ id: e.id, name: e.name }));

  // 3. Tasks (task, userTask, serviceTask, sendTask, receiveTask, manualTask, businessRuleTask, scriptTask)
  const rawTasks = extractElements(
    /<(?:\w+:)?(?:task|userTask|serviceTask|sendTask|receiveTask|manualTask|businessRuleTask|scriptTask)\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?(?:task|userTask|serviceTask|sendTask|receiveTask|manualTask|businessRuleTask|scriptTask)>)/
  );
  const tasks = rawTasks.map((t) => ({ id: t.id, name: t.name }));

  // 4. Parallel Gateways
  const rawParallelGateways = extractElements(
    /<(?:\w+:)?parallelGateway\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?parallelGateway>)/
  );
  const parallelGateways = rawParallelGateways.map((g) => {
    let dir = 'unspecified';
    const dirM = g.rawAttrs.match(/\bgatewayDirection=["']([^"']+)["']/i);
    if (dirM) {
      const d = dirM[1].toLowerCase();
      if (d === 'diverging') dir = 'split';
      else if (d === 'converging') dir = 'join';
    }
    return { id: g.id, name: g.name, direction: dir };
  });

  // 5. Exclusive Gateways
  const rawExclusiveGateways = extractElements(
    /<(?:\w+:)?exclusiveGateway\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?exclusiveGateway>)/
  );
  const exclusiveGateways = rawExclusiveGateways.map((g) => {
    let dir = 'unspecified';
    const dirM = g.rawAttrs.match(/\bgatewayDirection=["']([^"']+)["']/i);
    if (dirM) {
      const d = dirM[1].toLowerCase();
      if (d === 'diverging') dir = 'split';
      else if (d === 'converging') dir = 'join';
    }
    return { id: g.id, name: g.name, direction: dir };
  });

  // 6. Sequence Flows
  const rawFlows = extractElements(
    /<(?:\w+:)?sequenceFlow\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?sequenceFlow>)/
  );
  const sequenceFlows: Array<{ id: string; name?: string; sourceRef: string; targetRef: string }> = [];
  const nodeIncoming = new Map<string, string[]>();
  const nodeOutgoing = new Map<string, string[]>();

  for (const f of rawFlows) {
    const srcM = f.rawAttrs.match(/\bsourceRef=["']([^"']+)["']/i);
    const tgtM = f.rawAttrs.match(/\btargetRef=["']([^"']+)["']/i);
    if (srcM && tgtM) {
      const flow = {
        id: f.id,
        name: f.name !== f.id ? f.name : undefined,
        sourceRef: srcM[1],
        targetRef: tgtM[1],
      };
      sequenceFlows.push(flow);

      const outList = nodeOutgoing.get(flow.sourceRef) || [];
      outList.push(flow.id);
      nodeOutgoing.set(flow.sourceRef, outList);

      const inList = nodeIncoming.get(flow.targetRef) || [];
      inList.push(flow.id);
      nodeIncoming.set(flow.targetRef, inList);
    }
  }

  // Refine gateway directions if unspecified based on degree
  for (const g of parallelGateways) {
    if (g.direction === 'unspecified') {
      const inCnt = (nodeIncoming.get(g.id) || []).length;
      const outCnt = (nodeOutgoing.get(g.id) || []).length;
      if (inCnt <= 1 && outCnt > 1) g.direction = 'split';
      else if (inCnt > 1 && outCnt <= 1) g.direction = 'join';
    }
  }

  for (const g of exclusiveGateways) {
    if (g.direction === 'unspecified') {
      const inCnt = (nodeIncoming.get(g.id) || []).length;
      const outCnt = (nodeOutgoing.get(g.id) || []).length;
      if (inCnt <= 1 && outCnt > 1) g.direction = 'split';
      else if (inCnt > 1 && outCnt <= 1) g.direction = 'join';
    }
  }

  return {
    processId,
    processName,
    tasks,
    startEvents,
    endEvents,
    intermediateEvents,
    parallelGateways,
    exclusiveGateways,
    sequenceFlows,
    nodeIncoming,
    nodeOutgoing,
  };
}

function buildWorkFlowNetFromParsed(model: ParsedBpmnInternal): TsWorkFlowNet {
  const sourcePlace = 'p_start';
  const sinkPlace = 'p_end';

  const places = new Map<string, PetriNetPlace>();
  places.set(sourcePlace, { id: sourcePlace, name: 'Start' });
  places.set(sinkPlace, { id: sinkPlace, name: 'End' });

  // Map each sequence flow to an intermediate place
  for (const flow of model.sequenceFlows) {
    const pId = `p_flow_${flow.id}`;
    places.set(pId, { id: pId, name: `Flow ${flow.id}` });
  }

  const transitions = new Map<string, PetriNetTransition>();

  // Start events
  model.startEvents.forEach((se, idx) => {
    const outFlows = model.nodeOutgoing.get(se.id) || [];
    const postset = outFlows.map((f) => `p_flow_${f}`);
    transitions.set(`tau_start_${idx}_${se.id}`, {
      id: `tau_start_${idx}_${se.id}`,
      isSilent: true,
      preset: [sourcePlace],
      postset,
    });
  });

  // End events
  model.endEvents.forEach((ee, idx) => {
    const inFlows = model.nodeIncoming.get(ee.id) || [];
    inFlows.forEach((flowId) => {
      transitions.set(`tau_end_${idx}_${ee.id}_${flowId}`, {
        id: `tau_end_${idx}_${ee.id}_${flowId}`,
        isSilent: true,
        preset: [`p_flow_${flowId}`],
        postset: [sinkPlace],
      });
    });
  });

  // Intermediate events (silent pass-through)
  for (const ie of model.intermediateEvents) {
    const inFlows = model.nodeIncoming.get(ie.id) || [];
    const outFlows = model.nodeOutgoing.get(ie.id) || [];
    if (inFlows.length === 0 || outFlows.length === 0) continue;
    inFlows.forEach((inF, i) => {
      transitions.set(`tau_intermediate_${ie.id}_${i}`, {
        id: `tau_intermediate_${ie.id}_${i}`,
        isSilent: true,
        preset: [`p_flow_${inF}`],
        postset: outFlows.map((outF) => `p_flow_${outF}`),
      });
    });
  }

  // Tasks
  for (const task of model.tasks) {
    const inFlows = model.nodeIncoming.get(task.id) || [];
    const outFlows = model.nodeOutgoing.get(task.id) || [];

    // Place for task input
    let taskInPlace: string;
    if (inFlows.length <= 1) {
      taskInPlace = inFlows.length === 1 ? `p_flow_${inFlows[0]}` : sourcePlace;
    } else {
      // BPMN 2.0 Uncontrolled XOR-Join: multiple incoming flows merge into a single task entry place
      taskInPlace = `p_task_in_${task.id}`;
      places.set(taskInPlace, { id: taskInPlace, name: `${task.name} Input` });
      inFlows.forEach((flowId, i) => {
        transitions.set(`tau_task_xor_in_${task.id}_${i}`, {
          id: `tau_task_xor_in_${task.id}_${i}`,
          isSilent: true,
          preset: [`p_flow_${flowId}`],
          postset: [taskInPlace],
        });
      });
    }

    // Place for task output
    let taskOutPlaces: string[];
    if (outFlows.length <= 1) {
      taskOutPlaces = outFlows.length === 1 ? [`p_flow_${outFlows[0]}`] : [sinkPlace];
    } else {
      // BPMN 2.0 / Process Diagram XOR-Split: task finishes and routes token to the active branch via directed XOR split
      const taskOutPlace = `p_task_out_${task.id}`;
      places.set(taskOutPlace, { id: taskOutPlace, name: `${task.name} Output` });
      outFlows.forEach((flowId, i) => {
        transitions.set(`tau_xor_split_task_${task.id}_${i}`, {
          id: `tau_xor_split_task_${task.id}_${i}`,
          isSilent: true,
          preset: [taskOutPlace],
          postset: [`p_flow_${flowId}`],
        });
      });
      taskOutPlaces = [taskOutPlace];
    }

    transitions.set(`t_task_${task.id}`, {
      id: `t_task_${task.id}`,
      label: task.name,
      isSilent: false,
      preset: [taskInPlace],
      postset: taskOutPlaces,
    });
  }

  // Parallel Gateways (AND)
  for (const gw of model.parallelGateways) {
    const inFlows = model.nodeIncoming.get(gw.id) || [];
    const outFlows = model.nodeOutgoing.get(gw.id) || [];
    const inPlaces = inFlows.map((f) => `p_flow_${f}`);
    const outPlaces = outFlows.map((f) => `p_flow_${f}`);

    if (gw.direction === 'split') {
      transitions.set(`tau_and_split_${gw.id}`, {
        id: `tau_and_split_${gw.id}`,
        isSilent: true,
        preset: inPlaces,
        postset: outPlaces,
      });
    } else {
      // join or converging
      transitions.set(`tau_and_join_${gw.id}`, {
        id: `tau_and_join_${gw.id}`,
        isSilent: true,
        preset: inPlaces,
        postset: outPlaces,
      });
    }
  }

  // Exclusive Gateways (XOR)
  for (const gw of model.exclusiveGateways) {
    const inFlows = model.nodeIncoming.get(gw.id) || [];
    const outFlows = model.nodeOutgoing.get(gw.id) || [];
    const inPlaces = inFlows.map((f) => `p_flow_${f}`);
    const outPlaces = outFlows.map((f) => `p_flow_${f}`);

    if (gw.direction === 'split') {
      // One choice transition per outgoing flow
      outPlaces.forEach((outP, i) => {
        transitions.set(`tau_xor_split_${gw.id}_${i}`, {
          id: `tau_xor_split_${gw.id}_${i}`,
          isSilent: true,
          preset: inPlaces,
          postset: [outP],
        });
      });
    } else {
      // Join: one transition per incoming flow
      inPlaces.forEach((inP, i) => {
        transitions.set(`tau_xor_join_${gw.id}_${i}`, {
          id: `tau_xor_join_${gw.id}_${i}`,
          isSilent: true,
          preset: [inP],
          postset: outPlaces,
        });
      });
    }
  }

  return { places, transitions, sourcePlace, sinkPlace };
}

function extractConcurrencyPairsTs(model: ParsedBpmnInternal): ConcurrencyPair[] {
  const pairsMap = new Map<string, ConcurrencyPair>();
  const flowMap = new Map<string, { sourceRef: string; targetRef: string }>();
  for (const f of model.sequenceFlows) {
    flowMap.set(f.id, f);
  }

  const taskMap = new Map<string, string>();
  for (const t of model.tasks) {
    taskMap.set(t.id, t.name);
  }

  for (const gw of model.parallelGateways) {
    if (gw.direction !== 'split') continue;

    const outFlows = model.nodeOutgoing.get(gw.id) || [];
    if (outFlows.length <= 1) continue;

    const branchTasks: Set<string>[] = [];

    for (const flowId of outFlows) {
      const tasksInBranch = new Set<string>();
      const visited = new Set<string>();
      const queue: string[] = [];

      const flow = flowMap.get(flowId);
      if (flow) queue.push(flow.targetRef);

      while (queue.length > 0) {
        const currId = queue.shift()!;
        if (visited.has(currId)) continue;
        visited.add(currId);

        if (taskMap.has(currId)) {
          tasksInBranch.add(taskMap.get(currId)!);
          const outF = model.nodeOutgoing.get(currId) || [];
          for (const fId of outF) {
            const nextFlow = flowMap.get(fId);
            if (nextFlow) queue.push(nextFlow.targetRef);
          }
        } else {
          // Check if parallel gateway join
          const isAndJoin = model.parallelGateways.some(
            (pg) => pg.id === currId && pg.direction === 'join'
          );
          if (!isAndJoin) {
            const outF = model.nodeOutgoing.get(currId) || [];
            for (const fId of outF) {
              const nextFlow = flowMap.get(fId);
              if (nextFlow) queue.push(nextFlow.targetRef);
            }
          }
        }
      }
      branchTasks.push(tasksInBranch);
    }

    // Pairwise combinations
    for (let i = 0; i < branchTasks.length; i++) {
      for (let j = i + 1; j < branchTasks.length; j++) {
        for (const actA of branchTasks[i]) {
          for (const actB of branchTasks[j]) {
            if (actA !== actB) {
              const [first, second] = actA < actB ? [actA, actB] : [actB, actA];
              const key = `${first}||${second}`;
              pairsMap.set(key, { activityA: first, activityB: second });
            }
          }
        }
      }
    }
  }

  const result = Array.from(pairsMap.values());
  result.sort((a, b) => a.activityA.localeCompare(b.activityA) || a.activityB.localeCompare(b.activityB));
  return result;
}

/**
 * Calculates the shortest silent-path distance (number of intermediate silent transitions)
 * from `fromPlace` to a transition labeled with `targetActivity` (or `net.sinkPlace` when `targetActivity === null`).
 * Traversal strictly terminates at visible transitions (does NOT traverse through intermediate tasks).
 */
export function activityReachabilityDistanceTs(
  net: TsWorkFlowNet,
  fromPlace: string,
  targetActivity: string | null
): number | null {
  const visitedPlaces = new Set<string>();
  const queue: Array<{ place: string; dist: number }> = [{ place: fromPlace, dist: 0 }];

  while (queue.length > 0) {
    const { place: currPlace, dist } = queue.shift()!;
    if (visitedPlaces.has(currPlace)) {
      continue;
    }
    visitedPlaces.add(currPlace);

    if (targetActivity === null && currPlace === net.sinkPlace) {
      return dist;
    }

    for (const t of net.transitions.values()) {
      if (t.preset.includes(currPlace)) {
        if (t.label !== undefined) {
          if (targetActivity !== null && t.label === targetActivity) {
            return dist;
          }
          // Visible activity with a different label:
          // STRICTLY STOP BFS traversal. Do not enqueue postset places!
        } else if (t.isSilent) {
          // Silent transition (AND split/join, XOR join, cascaded XOR split, tau_end):
          // Advance token along silent path with distance increment.
          for (const outP of t.postset) {
            if (targetActivity === null && outP === net.sinkPlace) {
              return dist + 1;
            }
            if (!visitedPlaces.has(outP)) {
              queue.push({ place: outP, dist: dist + 1 });
            }
          }
        }
      }
    }
  }

  return null;
}

/**
 * Attempts to fire XOR-splits directed towards an upcoming target activity (or terminal sink when `targetActivity === null`).
 * Prioritizes transitions with shortest silent distance to targetActivity (immediate enablement dist=0 first),
 * breaking ties deterministically by transition ID.
 */
export function fireDirectedXorSplitsTs(
  marking: Map<string, number>,
  net: TsWorkFlowNet,
  targetActivity: string | null,
  counters: { produced: number; consumed: number }
): boolean {
  const candidates: Array<{ dist: number; tId: string; transition: PetriNetTransition }> = [];

  for (const [tId, t] of net.transitions) {
    if (!t.isSilent || !tId.startsWith('tau_xor_split_')) {
      continue;
    }

    const isEnabled = t.preset.length > 0 && t.preset.every((p) => (marking.get(p) ?? 0) >= 1);

    if (isEnabled) {
      // Find minimum silent distance across all postset places to target_activity
      let minDist: number | null = null;
      for (const p of t.postset) {
        const d = activityReachabilityDistanceTs(net, p, targetActivity);
        if (d !== null) {
          if (minDist === null || d < minDist) {
            minDist = d;
          }
        }
      }

      if (minDist !== null) {
        candidates.push({ dist: minDist, tId, transition: t });
      }
    }
  }

  if (candidates.length === 0) {
    return false;
  }

  // Sort: primary key = minimum distance ascending (immediate enablement dist=0 first),
  //       secondary key = transition ID lexicographical (deterministic tie-breaking)
  candidates.sort((a, b) => {
    if (a.dist !== b.dist) {
      return a.dist - b.dist;
    }
    return a.tId.localeCompare(b.tId);
  });

  const bestT = candidates[0].transition;

  for (const p of bestT.preset) {
    const cur = marking.get(p) ?? 0;
    if (cur > 0) {
      marking.set(p, cur - 1);
      counters.consumed++;
    }
  }

  for (const p of bestT.postset) {
    marking.set(p, (marking.get(p) ?? 0) + 1);
    counters.produced++;
  }

  return true;
}

export function fireConfluentSilentTs(
  marking: Map<string, number>,
  net: TsWorkFlowNet,
  counters: { produced: number; consumed: number }
): boolean {
  let anyFired = false;
  let loops = 0;
  const maxLoops = 1000;

  while (loops < maxLoops) {
    loops++;
    let firedInPass = false;

    for (const [tId, t] of net.transitions) {
      if (!t.isSilent || tId.startsWith('tau_end_') || tId.startsWith('tau_xor_split_')) {
        continue;
      }

      const isEnabled = t.preset.length > 0 && t.preset.every((p) => (marking.get(p) ?? 0) >= 1);
      if (isEnabled) {
        for (const p of t.preset) {
          const cur = marking.get(p) ?? 0;
          if (cur > 0) {
            marking.set(p, cur - 1);
            counters.consumed++;
          }
        }
        for (const p of t.postset) {
          marking.set(p, (marking.get(p) ?? 0) + 1);
          counters.produced++;
        }
        firedInPass = true;
        anyFired = true;
      }
    }

    if (!firedInPass) break;
  }

  return anyFired;
}

export function replayTraceTs(
  trace: string[],
  net: TsWorkFlowNet,
  caseId: string
): { record: BpmnCaseReplayRecord; deviatingTransitions: Array<[string, string]> } {
  const marking = new Map<string, number>();
  marking.set(net.sourcePlace, 1);

  const counters = { produced: 1, consumed: 0, missing: 0 };
  const deviations: BpmnDeviationDetail[] = [];
  const deviatingTransitions: Array<[string, string]> = [];

  fireConfluentSilentTs(marking, net, counters);

  for (let idx = 0; idx < trace.length; idx++) {
    const act = trace[idx].trim();

    // Fire directed XOR splits if needed to reach target activity (bounded loop for cascaded splits)
    let xorLoops = 0;
    while (fireDirectedXorSplitsTs(marking, net, act, counters) && xorLoops < 50) {
      fireConfluentSilentTs(marking, net, counters);
      xorLoops++;
    }

    // Matching visible transitions
    const matching: PetriNetTransition[] = [];
    for (const t of net.transitions.values()) {
      if (!t.isSilent && t.label === act) {
        matching.push(t);
      }
    }

    if (matching.length === 0) {
      counters.missing++;
      counters.consumed++;
      deviations.push({
        type: 'unmapped_activity',
        activity: act,
        description: `Activity '${act}' is not defined in the reference process model`,
      });
      if (idx > 0) {
        deviatingTransitions.push([trace[idx - 1].trim(), act]);
      }
      continue;
    }

    // Best transition is one with highest number of marked input places
    let bestT = matching[0];
    let bestCount = -1;
    for (const cand of matching) {
      const cnt = cand.preset.filter((p) => (marking.get(p) ?? 0) >= 1).length;
      if (cnt > bestCount) {
        bestCount = cnt;
        bestT = cand;
      }
    }

    let stepHadMissing = false;
    for (const p of bestT.preset) {
      const cur = marking.get(p) ?? 0;
      if (cur > 0) {
        marking.set(p, cur - 1);
        counters.consumed++;
      } else {
        counters.missing++;
        counters.consumed++;
        stepHadMissing = true;
        deviations.push({
          type: 'missing_token',
          activity: act,
          description: `Missing token at place '${p}' prior to executing activity '${act}'`,
        });
      }
    }

    for (const p of bestT.postset) {
      marking.set(p, (marking.get(p) ?? 0) + 1);
      counters.produced++;
    }

    if (stepHadMissing && idx > 0) {
      deviatingTransitions.push([trace[idx - 1].trim(), act]);
    }

    fireConfluentSilentTs(marking, net, counters);
  }

  // End of trace: fire remaining confluent transitions & tau_end transitions
  const fireEndEvents = () => {
    for (const [tId, t] of net.transitions) {
      if (tId.startsWith('tau_end_')) {
        const isEnabled = t.preset.length > 0 && t.preset.every((p) => (marking.get(p) ?? 0) >= 1);
        if (isEnabled) {
          for (const p of t.preset) {
            const cur = marking.get(p) ?? 0;
            if (cur > 0) {
              marking.set(p, cur - 1);
              counters.consumed++;
            }
          }
          for (const p of t.postset) {
            marking.set(p, (marking.get(p) ?? 0) + 1);
            counters.produced++;
          }
        }
      }
    }
  };

  fireConfluentSilentTs(marking, net, counters);
  fireEndEvents();

  let endXorLoops = 0;
  while (
    (marking.get(net.sinkPlace) ?? 0) === 0 &&
    fireDirectedXorSplitsTs(marking, net, null, counters) &&
    endXorLoops < 50
  ) {
    fireConfluentSilentTs(marking, net, counters);
    fireEndEvents();
    endXorLoops++;
  }

  // Check sink place
  const sinkCur = marking.get(net.sinkPlace) ?? 0;
  if (sinkCur > 0) {
    marking.set(net.sinkPlace, sinkCur - 1);
    counters.consumed++;
  } else {
    counters.missing++;
    counters.consumed++;
    deviations.push({
      type: 'missing_token',
      description: 'Process ended prematurely without reaching the terminal sink place',
    });
  }

  // Count remaining tokens
  let remaining = 0;
  for (const [, cnt] of marking) {
    remaining += cnt;
  }

  if (remaining > 0) {
    deviations.push({
      type: 'remaining_token',
      description: `${remaining} unconsumed token(s) remained stranded in the process model`,
    });
  }

  // Trace Fitness: f = 0.5 * (1 - m/c) + 0.5 * (1 - r/p)
  const fc = counters.consumed === 0 ? 0 : counters.missing / counters.consumed;
  const fp = counters.produced === 0 ? 0 : remaining / counters.produced;
  const rawFitness = 0.5 * (1 - fc) + 0.5 * (1 - fp);
  const fitness = Number.isFinite(rawFitness) ? Math.max(0, Math.min(1, rawFitness)) : 1.0;
  const fitnessScore = Math.round(fitness * 1000) / 10;
  const isCompliant = counters.missing === 0 && remaining === 0 && deviations.length === 0;

  const record: BpmnCaseReplayRecord = {
    caseId,
    isCompliant,
    fitness,
    fitnessScore,
    producedTokens: counters.produced,
    consumedTokens: counters.consumed,
    missingTokens: counters.missing,
    remainingTokens: remaining,
    deviations,
  };

  return { record, deviatingTransitions };
}

function replayBpmnPureTs(events: EventRecord[], xml: string): BpmnReplayResult {
  const model = parseBpmnXmlInternal(xml);
  const net = buildWorkFlowNetFromParsed(model);
  const concurrencyPairs = extractConcurrencyPairsTs(model);

  return replayEventLogTs(events, net, 'bpmn', model.processName, concurrencyPairs);
}

function replayGoldenVariantPureTs(events: EventRecord[], variantActivities: string[]): BpmnReplayResult {
  const sourcePlace = 'p_0';
  const sinkPlace = `p_${variantActivities.length}`;

  const places = new Map<string, PetriNetPlace>();
  places.set(sourcePlace, { id: sourcePlace, name: 'Start' });
  places.set(sinkPlace, { id: sinkPlace, name: 'End' });

  for (let i = 1; i < variantActivities.length; i++) {
    const pId = `p_${i}`;
    places.set(pId, { id: pId, name: `Step ${i}` });
  }

  const transitions = new Map<string, PetriNetTransition>();
  for (let i = 0; i < variantActivities.length; i++) {
    const act = variantActivities[i];
    const pIn = `p_${i}`;
    const pOut = `p_${i + 1}`;
    transitions.set(`t_step_${i}_${act}`, {
      id: `t_step_${i}_${act}`,
      label: act,
      isSilent: false,
      preset: [pIn],
      postset: [pOut],
    });
  }

  const net: TsWorkFlowNet = { places, transitions, sourcePlace, sinkPlace };
  const refName = `Golden Variant (${variantActivities.length} steps)`;

  return replayEventLogTs(events, net, 'golden_variant', refName, []);
}

function replayEventLogTs(
  events: EventRecord[],
  net: TsWorkFlowNet,
  referenceType: 'bpmn' | 'golden_variant',
  referenceName: string,
  concurrencyPairs: ConcurrencyPair[]
): BpmnReplayResult {
  // Group events by case preserving encounter order
  const caseOrder: string[] = [];
  const caseMap = new Map<string, EventRecord[]>();

  for (const ev of events) {
    if (!caseMap.has(ev.case_id)) {
      caseOrder.push(ev.case_id);
      caseMap.set(ev.case_id, []);
    }
    caseMap.get(ev.case_id)!.push(ev);
  }

  for (const evList of caseMap.values()) {
    evList.sort((a, b) => {
      const timeA = a.timestamp instanceof Date ? a.timestamp.getTime() : new Date(a.timestamp).getTime();
      const timeB = b.timestamp instanceof Date ? b.timestamp.getTime() : new Date(b.timestamp).getTime();
      return timeA - timeB;
    });
  }

  const totalCases = caseOrder.length;
  if (totalCases === 0) {
    return {
      referenceType,
      referenceName,
      overallFitness: 1.0,
      overallFitnessScore: 100.0,
      totalCases: 0,
      compliantCases: 0,
      nonCompliantCases: 0,
      totalProducedTokens: 0,
      totalConsumedTokens: 0,
      totalMissingTokens: 0,
      totalRemainingTokens: 0,
      deviatingEdges: [],
      concurrencyPairs,
      caseRecords: [],
    };
  }

  const caseRecords: BpmnCaseReplayRecord[] = [];
  let totalProduced = 0;
  let totalConsumed = 0;
  let totalMissing = 0;
  let totalRemaining = 0;
  let compliantCount = 0;

  // Track deviations: map 'source->target' -> { count, sampleCaseIds }
  const deviationMap = new Map<string, { source: string; target: string; count: number; sampleCaseIds: string[] }>();

  for (const caseId of caseOrder) {
    const caseEvents = caseMap.get(caseId)!;
    const trace = caseEvents.map((e) => e.activity);

    const { record, deviatingTransitions } = replayTraceTs(trace, net, caseId);

    totalProduced += record.producedTokens;
    totalConsumed += record.consumedTokens;
    totalMissing += record.missingTokens;
    totalRemaining += record.remainingTokens;

    if (record.isCompliant) {
      compliantCount += 1;
    }

    const seenTransitionsThisCase = new Set<string>();
    for (const [src, tgt] of deviatingTransitions) {
      const key = `${src}->${tgt}`;
      if (!seenTransitionsThisCase.has(key)) {
        seenTransitionsThisCase.add(key);
        const existing = deviationMap.get(key) || {
          source: src,
          target: tgt,
          count: 0,
          sampleCaseIds: [],
        };
        existing.count += 1;
        if (existing.sampleCaseIds.length < 5) {
          existing.sampleCaseIds.push(caseId);
        }
        deviationMap.set(key, existing);
      }
    }

    caseRecords.push(record);
  }

  // Global Fitness: F = 0.5 * (1 - sum m / sum c) + 0.5 * (1 - sum r / sum p)
  const fc = totalConsumed === 0 ? 0 : totalMissing / totalConsumed;
  const fp = totalProduced === 0 ? 0 : totalRemaining / totalProduced;
  const rawOverall = 0.5 * (1 - fc) + 0.5 * (1 - fp);
  const overallFitness = Number.isFinite(rawOverall) ? Math.max(0, Math.min(1, rawOverall)) : 1.0;
  const overallFitnessScore = Math.round(overallFitness * 1000) / 10;

  const deviatingEdges: StructuralDeviationEdge[] = Array.from(deviationMap.values())
    .map((d) => ({
      source: d.source,
      target: d.target,
      caseCount: d.count,
      sampleCaseIds: d.sampleCaseIds,
    }))
    .sort((a, b) => b.caseCount - a.caseCount);

  return {
    referenceType,
    referenceName,
    overallFitness,
    overallFitnessScore,
    totalCases,
    compliantCases: compliantCount,
    nonCompliantCases: totalCases - compliantCount,
    totalProducedTokens: totalProduced,
    totalConsumedTokens: totalConsumed,
    totalMissingTokens: totalMissing,
    totalRemainingTokens: totalRemaining,
    deviatingEdges,
    concurrencyPairs,
    caseRecords,
  };
}

// =============================================================================
// BPMN 2.0 XML Export Serialization Engine
// =============================================================================

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Serializes reference graph nodes and edges into valid standard BPMN 2.0 XML.
 * Generates both semantic execution flow elements and visual diagram layout (BPMN DI)
 * with 100% interoperability with Camunda Modeler, Signavio, bpmn-js, and internal parseBpmnModel.
 *
 * @param nodesOrGraph - Array of BpmnLayoutNode / Node<BpmnNodeData> OR an object { nodes, edges }
 * @param edgesOrProcessName - Array of BpmnLayoutEdge / Edge<BpmnEdgeData> OR process name string
 * @param processNameParam - Optional process name string
 */
export function exportGraphToBpmnXml(
  nodesOrGraph: any[] | { nodes: any[]; edges: any[] },
  edgesOrProcessName?: any[] | string,
  processNameParam?: string
): string {
  let rawNodes: any[];
  let rawEdges: any[];
  let processName: string;

  if (
    nodesOrGraph &&
    typeof nodesOrGraph === 'object' &&
    !Array.isArray(nodesOrGraph) &&
    'nodes' in nodesOrGraph
  ) {
    rawNodes = (nodesOrGraph as any).nodes || [];
    rawEdges = (nodesOrGraph as any).edges || [];
    processName =
      typeof edgesOrProcessName === 'string'
        ? edgesOrProcessName
        : processNameParam || 'Process_1';
  } else {
    rawNodes = Array.isArray(nodesOrGraph) ? nodesOrGraph : [];
    rawEdges = Array.isArray(edgesOrProcessName) ? edgesOrProcessName : [];
    processName =
      processNameParam ||
      (typeof edgesOrProcessName === 'string' ? edgesOrProcessName : 'Process_1');
  }

  const cleanProcessId = (processName || 'Process_1')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^_+/, '') || 'Process_1';
  const processId = /^[a-zA-Z_]/.test(cleanProcessId)
    ? cleanProcessId
    : `proc_${cleanProcessId}`;

  // Track degrees for gateways
  const incomingMap = new Map<string, number>();
  const outgoingMap = new Map<string, number>();
  for (const edge of rawEdges) {
    if (edge.source) {
      outgoingMap.set(edge.source, (outgoingMap.get(edge.source) || 0) + 1);
    }
    if (edge.target) {
      incomingMap.set(edge.target, (incomingMap.get(edge.target) || 0) + 1);
    }
  }

  // Normalize node properties and positions
  interface NormalizedNode {
    id: string;
    label: string;
    kind: 'event' | 'task' | 'gateway';
    eventSubKind?: 'start' | 'end' | 'intermediate';
    gatewaySubKind?: 'parallel' | 'exclusive' | 'inclusive';
    x: number;
    y: number;
    width: number;
    height: number;
  }

  const normalizedNodes: NormalizedNode[] = rawNodes.map((n, idx) => {
    const data = n.data || n;
    const kind: 'event' | 'task' | 'gateway' =
      data.kind === 'event' || data.kind === 'gateway' ? data.kind : 'task';
    const label: string = data.label || n.label || n.id || `Node_${idx + 1}`;
    const eventSubKind = data.eventSubKind || n.eventSubKind;
    const gatewaySubKind = data.gatewaySubKind || n.gatewaySubKind;

    // Position handling
    const pos = n.position || (typeof n.x === 'number' ? { x: n.x, y: n.y } : null);
    const x = pos ? pos.x : 100 + (idx % 4) * 200;
    const y = pos ? pos.y : 100 + Math.floor(idx / 4) * 120;

    // Dimensions
    let width = 160;
    let height = 44;
    if (kind === 'event') {
      width = 40;
      height = 40;
    } else if (kind === 'gateway') {
      width = 44;
      height = 44;
    } else if (n.style && typeof n.style.width === 'number') {
      width = n.style.width;
      height = typeof n.style.height === 'number' ? n.style.height : 44;
    }

    return {
      id: String(n.id || `node_${idx + 1}`),
      label,
      kind,
      eventSubKind,
      gatewaySubKind,
      x,
      y,
      width,
      height,
    };
  });

  const nodeLookup = new Map<string, NormalizedNode>();
  for (const n of normalizedNodes) {
    nodeLookup.set(n.id, n);
  }

  // Normalize valid edges
  const normalizedEdges = rawEdges
    .filter((e) => e && e.source && e.target && nodeLookup.has(e.source) && nodeLookup.has(e.target))
    .map((e, idx) => ({
      id: String(e.id || `flow_${idx + 1}`),
      source: String(e.source),
      target: String(e.target),
    }));

  // Auto-synthesize Start/End boundaries only when explicit events are missing
  const hasStartEvent = normalizedNodes.some(
    (n) =>
      n.kind === 'event' &&
      (n.eventSubKind === 'start' || (!n.eventSubKind && !n.id.toLowerCase().includes('end')))
  );
  const hasEndEvent = normalizedNodes.some(
    (n) => n.kind === 'event' && n.eventSubKind === 'end'
  );

  if (normalizedNodes.length > 0 && (!hasStartEvent || !hasEndEvent)) {
    const extInCount = new Map<string, number>();
    const extOutCount = new Map<string, number>();
    for (const n of normalizedNodes) {
      extInCount.set(n.id, 0);
      extOutCount.set(n.id, 0);
    }
    for (const e of normalizedEdges) {
      if (e.source !== e.target) {
        extOutCount.set(e.source, (extOutCount.get(e.source) || 0) + 1);
        extInCount.set(e.target, (extInCount.get(e.target) || 0) + 1);
      }
    }

    const nonEventNodes = normalizedNodes.filter((n) => n.kind !== 'event' || n.eventSubKind === 'intermediate');
    let edgeSeq = normalizedEdges.length + 1;

    if (!hasStartEvent && nonEventNodes.length > 0) {
      let entryNodes = nonEventNodes.filter((n) => (extInCount.get(n.id) || 0) === 0);
      if (entryNodes.length === 0) {
        const sorted = [...nonEventNodes].sort((a, b) => a.y - b.y || a.x - b.x);
        entryNodes = [sorted[0]];
      }
      const avgX = entryNodes.reduce((s, n) => s + n.x + n.width / 2, 0) / entryNodes.length;
      const minY = Math.min(...entryNodes.map((n) => n.y));
      const startId = nodeLookup.has('__auto_start_event')
        ? `__auto_start_event_${normalizedNodes.length}`
        : '__auto_start_event';

      if (entryNodes.length === 1) {
        const startNode: NormalizedNode = {
          id: startId,
          label: 'Start',
          kind: 'event',
          eventSubKind: 'start',
          x: Math.round(avgX - 20),
          y: Math.round(minY - 80),
          width: 40,
          height: 40,
        };
        normalizedNodes.unshift(startNode);
        nodeLookup.set(startId, startNode);
        normalizedEdges.push({
          id: `auto_flow_${edgeSeq++}`,
          source: startId,
          target: entryNodes[0].id,
        });
      } else {
        // Multi-entry needs an exclusiveGateway because startEvent has AND-split semantics in Petri Net replay
        const xorId = nodeLookup.has('__auto_start_xor')
          ? `__auto_start_xor_${normalizedNodes.length}`
          : '__auto_start_xor';
        const startNode: NormalizedNode = {
          id: startId,
          label: 'Start',
          kind: 'event',
          eventSubKind: 'start',
          x: Math.round(avgX - 20),
          y: Math.round(minY - 150),
          width: 40,
          height: 40,
        };
        const xorNode: NormalizedNode = {
          id: xorId,
          label: 'Entry Gateway',
          kind: 'gateway',
          gatewaySubKind: 'exclusive',
          x: Math.round(avgX - 22),
          y: Math.round(minY - 80),
          width: 44,
          height: 44,
        };
        normalizedNodes.unshift(xorNode);
        normalizedNodes.unshift(startNode);
        nodeLookup.set(startId, startNode);
        nodeLookup.set(xorId, xorNode);
        normalizedEdges.push({
          id: `auto_flow_${edgeSeq++}`,
          source: startId,
          target: xorId,
        });
        for (const entry of entryNodes) {
          normalizedEdges.push({
            id: `auto_flow_${edgeSeq++}`,
            source: xorId,
            target: entry.id,
          });
        }
      }
    }

    if (!hasEndEvent && nonEventNodes.length > 0) {
      let exitNodes = nonEventNodes.filter((n) => (extOutCount.get(n.id) || 0) === 0);
      if (exitNodes.length === 0) {
        const sorted = [...nonEventNodes].sort((a, b) => b.y - a.y || b.x - a.x);
        exitNodes = [sorted[0]];
      }
      const avgX = exitNodes.reduce((s, n) => s + n.x + n.width / 2, 0) / exitNodes.length;
      const maxY = Math.max(...exitNodes.map((n) => n.y + n.height));
      const endId = nodeLookup.has('__auto_end_event')
        ? `__auto_end_event_${normalizedNodes.length}`
        : '__auto_end_event';
      const endNode: NormalizedNode = {
        id: endId,
        label: 'End',
        kind: 'event',
        eventSubKind: 'end',
        x: Math.round(avgX - 20),
        y: Math.round(maxY + 40),
        width: 40,
        height: 40,
      };
      normalizedNodes.push(endNode);
      nodeLookup.set(endId, endNode);
      for (const exit of exitNodes) {
        normalizedEdges.push({
          id: `auto_flow_${edgeSeq++}`,
          source: exit.id,
          target: endId,
        });
      }
    }

    // Refresh gateway degree counts with synthesized sequence flows
    incomingMap.clear();
    outgoingMap.clear();
    for (const edge of normalizedEdges) {
      outgoingMap.set(edge.source, (outgoingMap.get(edge.source) || 0) + 1);
      incomingMap.set(edge.target, (incomingMap.get(edge.target) || 0) + 1);
    }
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"',
    '                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"',
    '                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"',
    '                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"',
    `                  id="Definitions_${processId}"`,
    '                  targetNamespace="http://bpmn.io/schema/bpmn">',
    `  <bpmn:process id="${processId}" name="${escapeXml(processName)}" isExecutable="true">`,
  ];

  // Emit flow nodes
  for (const node of normalizedNodes) {
    const escId = escapeXml(node.id);
    const escName = escapeXml(node.label);

    if (node.kind === 'event') {
      if (node.eventSubKind === 'end') {
        lines.push(`    <bpmn:endEvent id="${escId}" name="${escName}" />`);
      } else if (node.eventSubKind === 'intermediate') {
        lines.push(`    <bpmn:intermediateThrowEvent id="${escId}" name="${escName}" />`);
      } else {
        lines.push(`    <bpmn:startEvent id="${escId}" name="${escName}" />`);
      }
    } else if (node.kind === 'gateway') {
      const inCnt = incomingMap.get(node.id) || 0;
      const outCnt = outgoingMap.get(node.id) || 0;
      let dir = 'Unspecified';
      if (inCnt <= 1 && outCnt > 1) dir = 'Diverging';
      else if (inCnt > 1 && outCnt <= 1) dir = 'Converging';

      if (node.gatewaySubKind === 'parallel') {
        lines.push(`    <bpmn:parallelGateway id="${escId}" name="${escName}" gatewayDirection="${dir}" />`);
      } else {
        lines.push(`    <bpmn:exclusiveGateway id="${escId}" name="${escName}" gatewayDirection="${dir}" />`);
      }
    } else {
      lines.push(`    <bpmn:task id="${escId}" name="${escName}" />`);
    }
  }

  // Emit sequence flows
  for (const edge of normalizedEdges) {
    lines.push(
      `    <bpmn:sequenceFlow id="${escapeXml(edge.id)}" sourceRef="${escapeXml(edge.source)}" targetRef="${escapeXml(edge.target)}" />`
    );
  }

  lines.push('  </bpmn:process>');

  // Emit BPMNDiagram layout
  lines.push(`  <bpmndi:BPMNDiagram id="BPMNDiagram_${processId}">`);
  lines.push(`    <bpmndi:BPMNPlane id="BPMNPlane_${processId}" bpmnElement="${processId}">`);

  for (const node of normalizedNodes) {
    const escId = escapeXml(node.id);
    lines.push(`      <bpmndi:BPMNShape id="${escId}_di" bpmnElement="${escId}">`);
    lines.push(
      `        <dc:Bounds x="${Math.round(node.x)}" y="${Math.round(node.y)}" width="${Math.round(node.width)}" height="${Math.round(node.height)}" />`
    );
    lines.push('      </bpmndi:BPMNShape>');
  }

  for (const edge of normalizedEdges) {
    const escId = escapeXml(edge.id);
    const srcNode = nodeLookup.get(edge.source)!;
    const tgtNode = nodeLookup.get(edge.target)!;

    const srcCenterX = Math.round(srcNode.x + srcNode.width / 2);
    const srcCenterY = Math.round(srcNode.y + srcNode.height);
    const tgtCenterX = Math.round(tgtNode.x + tgtNode.width / 2);
    const tgtCenterY = Math.round(tgtNode.y);

    lines.push(`      <bpmndi:BPMNEdge id="${escId}_di" bpmnElement="${escId}">`);
    lines.push(`        <di:waypoint x="${srcCenterX}" y="${srcCenterY}" />`);
    lines.push(`        <di:waypoint x="${tgtCenterX}" y="${tgtCenterY}" />`);
    lines.push('      </bpmndi:BPMNEdge>');
  }

  lines.push('    </bpmndi:BPMNPlane>');
  lines.push('  </bpmndi:BPMNDiagram>');
  lines.push('</bpmn:definitions>');

  return lines.join('\n');
}
