/**
 * Type definitions for Process Mining Desktop Studio.
 * Matches Rust Serde JSON serialization contracts in `src-tauri/src/process_mining.rs`.
 */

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

export interface ProcessModelResult {
  summary: ProcessMiningSummary;
  nodes: DfgNode[];
  edges: DfgEdge[];
  variants: TraceVariant[];
}

export type MetricMode = 'frequency' | 'performance';
export type DurationMetric = 'median' | 'mean';

export interface FilterParams {
  activityPct: number;
  pathPct: number;
  selectedVariant: number | null;
}

export interface ParseCsvParams extends FilterParams {
  csvContent: string;
  caseCol: string;
  activityCol: string;
  timeCol: string;
}

export interface EventRecord {
  case_id: string;
  activity: string;
  timestamp: Date;
  resource?: string;
}
