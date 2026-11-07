/**
 * Conformance Checking & SOP Audit Studio TypeScript Contracts.
 * Conforms 100% to Rust Serde JSON serialization in `src-tauri/src/conformance.rs`.
 */

export type RuleType =
  | 'directly_follows'
  | 'eventually_follows'
  | 'mandatory'
  | 'forbidden'
  | 'sla_max_duration';

export type ViolationSeverity = 'warning' | 'critical';

// Backward-compatible alias
export type RuleSeverity = ViolationSeverity;

/**
 * Declarative Conformance Rule Definition.
 * Supports dual accessor aliases (sourceActivity/activityA, targetActivity/activityB, enabled/isEnabled).
 */
export interface ConformanceRule {
  id: string;
  name: string;
  ruleType: RuleType;
  /** Primary source/first activity name */
  sourceActivity?: string;
  /** Primary target/second activity name */
  targetActivity?: string;
  /** Backward/UI compatibility alias for sourceActivity */
  activityA?: string;
  /** Backward/UI compatibility alias for targetActivity */
  activityB?: string;
  /** Max duration threshold in seconds for sla_max_duration */
  maxDurationSeconds?: number;
  /** Minimum occurrence count for mandatory rule (default 1) */
  minOccurrences?: number;
  /** Optional user or SOP description */
  description?: string;
  /** Primary toggle flag */
  enabled?: boolean;
  /** Backward/UI compatibility alias for enabled */
  isEnabled?: boolean;
  /** Creation timestamp in milliseconds */
  createdAt?: number;
}

/**
 * Discrete Rule Violation Instance.
 */
export interface RuleViolation {
  ruleId: string;
  ruleName: string;
  ruleType: RuleType;
  caseId: string;
  description: string;
  severity: ViolationSeverity;
  timestamp?: string;
  activityIndex?: number;
  actualDurationSeconds?: number;
  maxDurationSeconds?: number;
}

/**
 * Analytical Aggregate per Rule.
 */
export interface RuleEvaluationResult {
  ruleId: string;
  rule?: ConformanceRule;
  compliancePercentage: number; // 0.0 - 100.0
  complianceRate: number;       // 0.0 - 1.0
  violationCount: number;
  totalViolations: number;
  affectedCaseIds: string[];
  compliantCases: number;
  nonCompliantCases: number;
  totalEvaluated: number;
}

// Backward-compatible alias
export type RuleEvaluationSummary = RuleEvaluationResult;

/**
 * Per-Case Audit Record (Case Audit Roster Row).
 */
export interface CaseAuditRecord {
  caseId: string;
  isCompliant: boolean;
  fitness: number;       // 0.0 - 1.0
  fitnessScore: number;  // 0.0 - 100.0
  totalViolations: number;
  violatedRuleIds: string[];
  traceLength: number;
  durationSeconds: number;
  violations: RuleViolation[];
}

export type ConflictType =
  | 'mandatory_vs_forbidden'
  | 'sequence_vs_forbidden'
  | 'conflicting_successors'
  | 'mutual_cycle'
  | 'invalid_sla'
  | 'duplicate_rule'
  | 'mandatory_and_forbidden'
  | 'sequence_with_forbidden'
  | 'conflicting_direct_successors'
  | 'mutual_direct_deadlock';

export type ConflictWarningType = ConflictType;

/**
 * Non-blocking rule contradiction warning model.
 */
export interface RuleConflictWarning {
  type: ConflictType;
  conflictType?: ConflictType;
  message: string;
  ruleIds: string[];
  ruleIdA?: string;
  ruleIdB?: string;
  ruleNameA?: string;
  ruleNameB?: string;
  severity?: 'amber' | 'warning' | 'critical';
}

/**
 * Top-Level Conformance Audit Result (Audit KPI Strip & Studio Workspace).
 */
export interface ConformanceAuditResult {
  overallFitness: number;       // 0.0 - 1.0
  overallFitnessScore: number; // 0.0 - 100.0
  totalCases: number;
  compliantCases: number;
  compliantCasesCount: number;
  nonCompliantCases: number;
  nonCompliantCasesCount: number;
  activeRulesCount: number;
  totalViolations: number;
  totalViolationsCount: number;
  ruleResults: RuleEvaluationResult[];
  ruleEvaluations: RuleEvaluationResult[];
  caseAuditRecords: CaseAuditRecord[];
  caseRecords: CaseAuditRecord[];
  warnings: string[];
  conflictWarnings?: RuleConflictWarning[];
}

/**
 * Normalizes rule source activity accessor.
 */
export function getRuleSource(rule: ConformanceRule): string {
  return (rule.sourceActivity || rule.activityA || '').trim();
}

/**
 * Normalizes rule target activity accessor.
 */
export function getRuleTarget(rule: ConformanceRule): string {
  return (rule.targetActivity || rule.activityB || '').trim();
}

/**
 * Normalizes rule active/enabled state.
 */
export function isRuleActive(rule: ConformanceRule): boolean {
  if (rule.isEnabled !== undefined) return rule.isEnabled;
  if (rule.enabled !== undefined) return rule.enabled;
  return true;
}
