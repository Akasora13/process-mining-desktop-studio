/**
 * BPMN 2.0 XML Ingestion & Petri Net Alignment TypeScript Contracts.
 * Conforms 100% to Rust Serde JSON serialization in `src-tauri/src/bpmn.rs`.
 */

import type { FilterCriteria } from './processMining';

/**
 * Reference Model Sources in Conformance Studio:
 * - 'rules': SOP Rule Matrix (Declarative Rule Engine)
 * - 'golden_variant': 1-click Reference Selection from Discovered Trace Variants
 * - 'bpmn': Standard BPMN 2.0 XML Model (Camunda / Signavio)
 * - 'synthesized_baseline': Synthesized WorkFlow Net from 100% compliant traces
 */
export type ReferenceModelType = 'rules' | 'golden_variant' | 'bpmn' | 'synthesized_baseline';

/**
 * Editable graph payload structure for ReferenceModelCanvas Model Editor mode,
 * project persistence, and BPMN 2.0 XML serialization.
 */
export interface EditableModelGraph {
  nodes: Array<{
    id: string;
    label: string;
    kind: 'task' | 'gateway' | 'event';
    eventSubKind?: 'start' | 'end' | 'intermediate';
    gatewaySubKind?: 'parallel' | 'exclusive' | 'inclusive';
    stepIndex?: number;
    position?: { x: number; y: number };
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
  }>;
}

export type ReferenceModelGraph = EditableModelGraph;

/**
 * Concurrency pair representing two activities structurally concurrent
 * under parallel gateways (A || B).
 */
export interface ConcurrencyPair {
  activityA: string;
  activityB: string;
}

/**
 * Structural deviation transition edge detected in non-conforming cases.
 */
export interface StructuralDeviationEdge {
  source: string;
  target: string;
  caseCount: number;
  sampleCaseIds: string[];
}

/**
 * Detailed deviation item for an individual case trace.
 */
export interface BpmnDeviationDetail {
  type: 'missing_token' | 'remaining_token' | 'unmapped_activity' | 'unexpected_transition' | string;
  activity?: string;
  source?: string;
  target?: string;
  description: string;
}

/**
 * Case-level token replay evaluation record.
 */
export interface BpmnCaseReplayRecord {
  caseId: string;
  isCompliant: boolean;
  fitness: number;       // 0.0 - 1.0
  fitnessScore: number;  // 0.0 - 100.0
  producedTokens: number;
  consumedTokens: number;
  missingTokens: number;
  remainingTokens: number;
  deviations: BpmnDeviationDetail[];
}

/**
 * Gateway structural summary.
 */
export interface BpmnGatewayInfo {
  id: string;
  name: string;
  gatewayType: 'parallel' | 'exclusive' | string;
  direction: 'split' | 'join' | 'unspecified' | string;
  incomingCount: number;
  outgoingCount: number;
}

/**
 * Summary result of parsing a BPMN 2.0 XML model.
 */
export interface BpmnParseResult {
  processId: string;
  processName: string;
  tasks: string[];
  gateways: BpmnGatewayInfo[];
  sequenceFlowsCount: number;
  placesCount: number;
  transitionsCount: number;
  concurrencyPairs: ConcurrencyPair[];
}

/**
 * Comprehensive result of token-based replay against a reference model (BPMN or Golden Variant).
 */
export interface BpmnReplayResult {
  referenceType: 'bpmn' | 'golden_variant' | 'synthesized_baseline';
  referenceName: string;
  overallFitness: number;       // 0.0 - 1.0
  overallFitnessScore: number;  // 0.0 - 100.0
  totalCases: number;
  compliantCases: number;
  nonCompliantCases: number;
  totalProducedTokens: number;
  totalConsumedTokens: number;
  totalMissingTokens: number;
  totalRemainingTokens: number;
  deviatingEdges: StructuralDeviationEdge[];
  concurrencyPairs: ConcurrencyPair[];
  caseRecords: BpmnCaseReplayRecord[];
}

/**
 * Discovered Trace Variant selected as Golden Reference.
 */
export interface GoldenVariantReference {
  variantId: number;
  variantName: string;
  activities: string[];
  caseCount: number;
  percentage?: number;
}

/**
 * Parameters for evaluating BPMN conformance.
 */
export interface EvaluateBpmnParams {
  csvContent?: string;
  caseCol?: string;
  activityCol?: string;
  timeCol?: string;
  bpmnXml?: string;
  filterCriteria?: FilterCriteria;
}

/**
 * Parameters for evaluating Golden Variant conformance.
 */
export interface EvaluateGoldenVariantParams {
  csvContent?: string;
  caseCol?: string;
  activityCol?: string;
  timeCol?: string;
  variantActivities: string[];
  filterCriteria?: FilterCriteria;
}
