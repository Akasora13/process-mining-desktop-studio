/**
 * Type definitions for Process Mining Desktop Studio.
 * Matches Rust Serde JSON serialization contracts in `src-tauri/src/process_mining.rs`.
 */

// =============================================================================
// 1. Iteration 1 Core Contracts (Preserved in snake_case for Serde conformity)
// =============================================================================

export interface DfgNode {
  id: string;
  label: string;
  absolute_frequency: number;
  case_frequency: number;
  is_start: boolean;
  is_end: boolean;
}

export interface DfgEdge {
  id: string;
  source: string;
  target: string;
  frequency: number;
  mean_duration_seconds: number;
  median_duration_seconds: number;
  human_mean_duration: string;
  human_median_duration: string;
}

export interface TraceVariant {
  id: number;
  activities: string[];
  case_count: number;
  percentage: number;
  sample_case_ids: string[];
  avg_case_duration_seconds: number;
  human_avg_case_duration: string;
}

export interface ProcessMiningSummary {
  total_cases: number;
  total_events: number;
  total_activities: number;
  total_variants: number;
  avg_case_duration_seconds: number;
  human_avg_case_duration: string;
}

// =============================================================================
// 2. Iteration 2 Multi-Dimensional Slicing & Filter Contracts
// =============================================================================

export interface FilterCriteria {
  caseIds?: string[];               // IN [id1, id2, ...]
  mandatoryActivities?: string[];    // CONTAINS (must contain all specified)
  excludedActivities?: string[];     // EXCLUDES (drops if contains any)
  startActivities?: string[];        // STARTS_WITH
  endActivities?: string[];          // ENDS_WITH
  dateRange?: [number, number];      // BETWEEN(unix_start, unix_end)
  minDurationSeconds?: number;       // Lead time >= min
  maxDurationSeconds?: number;       // Lead time <= max
}

export interface FilterParams {
  activityPct: number;
  pathPct: number;
  selectedVariant: number | null;
  filterCriteria?: FilterCriteria;
  smartSliders?: boolean;
}

export interface ParseCsvParams extends FilterParams {
  csvContent: string;
  filePath?: string; // Native file system path for DuckDB direct ingestion
  caseCol: string;
  activityCol: string;
  timeCol: string;
  resourceCol?: string | string[];
  additionalCols?: string[];
}

// =============================================================================
// 3. Iteration 2 Detailed Node & Edge Inspector Contracts
// =============================================================================

export interface ValueDistribution {
  value: string;
  count: number;
  percentage?: number;
}

export interface AttributeDistribution {
  name: string;
  key?: string;
  uniqueCount: number;
  distribution: ValueDistribution[];
  summary?: { min: number; max: number; median: number; mean: number };
}

export interface CaseTransitionTiming {
  caseId: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  resource?: string;
  attributes?: Record<string, string | number>;
}

export interface EdgeDetailMetrics {
  id: string;
  source: string;
  target: string;
  totalCalls: number;
  caseCount: number;
  casePct: number;
  medianDurationSeconds: number;
  meanDurationSeconds: number;
  minDurationSeconds: number;
  maxDurationSeconds: number;
  humanMedianDuration: string;
  humanMeanDuration: string;
  humanMinDuration: string;
  humanMaxDuration: string;
  severity: 'normal' | 'moderate' | 'bottleneck';
  cases: CaseTransitionTiming[];
  attributes?: AttributeDistribution[];
}

export interface NodeDetailMetrics {
  id: string;
  label: string;
  absoluteFrequency: number;
  caseCount: number;
  casePct: number;
  inDegree: number;
  outDegree: number;
  predecessors: string[];
  successors: string[];
  resources: { name: string; count: number }[];
  caseIds: string[];
  attributes?: AttributeDistribution[];
}

// =============================================================================
// 4. Iteration 2 Token Simulation Contracts
// =============================================================================

export interface SimulationToken {
  caseId: string;
  sourceNode: string;
  targetNode: string;
  startTimestamp: number; // Unix seconds
  endTimestamp: number;   // Unix seconds
  durationSeconds: number;
}

export interface SimulationPlaybackState {
  isPlaying: boolean;
  isLooping: boolean; // Continuous infinite replay toggle
  speed: 0.5 | 1 | 2 | 5 | 10 | 20 | 50 | 200;
  currentTime: number; // Virtual timestamp in unix seconds
  minTime: number;
  maxTime: number;
  activeTokenCount: number;
}

// =============================================================================
// 5. Iteration 2 Project State Persistence (.pms Schema)
// =============================================================================

export interface PmsActiveReferenceModel {
  type: 'rules' | 'golden_variant' | 'bpmn' | 'synthesized_baseline';
  modelName?: string;
  bpmnXml?: string;
  variantActivities?: string[];
  graph?: {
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
  };
}

export interface PmsProjectFile {
  version: '2.0.0' | '2.1.0';
  name: string;
  savedAt: string;
  dataset: {
    filename: string;
    rawCsv?: string;
    datasetPath?: string;
    storageMode?: 'embedded' | 'external_path';
    columnMapping: {
      caseId: string;
      activity: string;
      timestamp: string;
      resource?: string | string[];
      additionalColumns?: string[];
    };
  };
  filters: FilterCriteria;
  uiState: {
    activityPct: number;
    pathPct: number;
    metricMode: 'frequency' | 'time' | 'performance';
    durationMetric: 'median' | 'mean';
    selectedVariantId: number | null;
    uiVersion?: string;
  };
  /** Iteration 3: Conformance Rules State Persistence */
  conformanceRules?: import('./conformance').ConformanceRule[];
  /** Feature 28: Conformance Studio Active Reference Model Persistence */
  activeReferenceModel?: PmsActiveReferenceModel;
  /** Item #15: Whitelisted Exceptions Persistence */
  whitelistedExceptions?: import('./conformance').WhitelistedException[];
  /** Item #15: Baseline Version Snapshots History */
  baselineVersions?: import('./conformance').BaselineVersionSnapshot[];
}

// =============================================================================
// 5b. DuckDB Enterprise Ingestion & Pagination Contracts (Item #11)
// =============================================================================

export interface IngestionDiagnostic {
  isSuccess: boolean;
  errorType?: string;
  message: string;
  lineNumber?: number;
  columnName?: string;
  recommendation?: string;
}

export interface RawDataPageQuery {
  offset: number;
  limit: number;
  search?: string;
  columnFilters?: Record<string, string>;
  sortColumn?: string;
  sortDirection?: 'asc' | 'desc';
  filterCriteria?: FilterCriteria;
}

export interface RawDataPageResult {
  events: EventRecord[];
  totalCount: number;
  filteredCount: number;
  pageIndex: number;
  pageSize: number;
  customAttributeKeys?: string[];
}

export interface DuckDbDatasetInfo {
  hasActiveDataset: boolean;
  totalEvents: number;
  totalCases: number;
  datasetName: string;
}

export interface IngestDuckDbParams {
  filePath?: string;
  csvContent?: string;
  caseCol: string;
  activityCol: string;
  timeCol: string;
  resourceCol?: string | string[];
  additionalCols?: string[];
  datasetName?: string;
}

// =============================================================================
// 6. Complete Model Result (Extended with Iteration 2 & Backward Compatible Aliases)
// =============================================================================

export interface ProcessModelResult {
  summary: ProcessMiningSummary;
  nodes: DfgNode[];
  edges: DfgEdge[];
  variants: TraceVariant[];
  // Iteration 2 extensions (camelCase primary):
  edgeDetails?: EdgeDetailMetrics[];
  nodeDetails?: NodeDetailMetrics[];
  simulationTokens?: SimulationToken[];
  filterCriteria?: FilterCriteria;
  // Backward compatibility aliases (snake_case):
  edge_details?: EdgeDetailMetrics[];
  node_details?: NodeDetailMetrics[];
  simulation_tokens?: SimulationToken[];
  filter_criteria?: FilterCriteria;
}

// =============================================================================
// 7. UI Utility & Ingestion Types
// =============================================================================

export type MetricMode = 'frequency' | 'performance' | 'time';
export type DurationMetric = 'median' | 'mean';

export interface EventRecord {
  case_id: string;
  activity: string;
  timestamp: Date;
  resource?: string;
  attributes?: Record<string, string | number>;
}

// =============================================================================
// 8. Iteration 3 Conformance Checking & SOP Audit Contracts
// =============================================================================
export * from './conformance';

