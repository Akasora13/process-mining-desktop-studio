/**
 * Conformance Checking & SOP Audit Studio TypeScript Contracts.
 * Conforms 100% to Rust Serde JSON serialization in `src-tauri/src/conformance.rs`.
 */

export type RuleType =
  | 'directly_follows'
  | 'eventually_follows'
  | 'mandatory'
  | 'forbidden'
  | 'sla_max_duration'
  | 'max_repetitions'
  | 'max_activity_occurrences'
  | 'max_transition_repeats'
  | 'forbidden_transition';

export type ViolationSeverity = 'warning' | 'critical';

// Backward-compatible alias
export type RuleSeverity = ViolationSeverity;

export type AttributeOperator =
  | 'equals'
  | 'not_equals'
  | 'greater_than'
  | 'greater_than_or_equal'
  | 'less_than'
  | 'less_than_or_equal'
  | 'contains';

export interface AttributeCondition {
  attribute: string;
  operator: AttributeOperator;
  value: string | number;
}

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
  /** Maximum occurrence count for max_repetitions rule (default 1) */
  maxOccurrences?: number;
  /** Visual canvas binding: target node ID in reference graph */
  targetNodeId?: string;
  /** Visual canvas binding: target transition edge source in reference graph */
  targetEdgeSource?: string;
  /** Visual canvas binding: target transition edge target in reference graph */
  targetEdgeTarget?: string;
  /** Optional user or SOP description */
  description?: string;
  /** Primary toggle flag */
  enabled?: boolean;
  /** Backward/UI compatibility alias for enabled */
  isEnabled?: boolean;
  /** Creation timestamp in milliseconds */
  createdAt?: number;
  /** Optional case-level attribute scope condition (Vacuous Truth Prevention) */
  scopeCondition?: AttributeCondition;
}

export const VALID_RULE_TYPES = new Set<RuleType>([
  'directly_follows',
  'eventually_follows',
  'mandatory',
  'forbidden',
  'sla_max_duration',
  'max_repetitions',
  'max_activity_occurrences',
  'max_transition_repeats',
  'forbidden_transition',
]);

/**
 * Whitelisted Exception for Forensic Audit Exemption.
 */
export interface WhitelistedException {
  id: string;
  type: 'case' | 'rule' | 'deviation';
  caseId?: string;
  ruleId?: string;
  sourceActivity?: string;
  targetActivity?: string;
  reason: string;
  approvedBy: string;
  approvedAt: string;
}

/**
 * Frozen Baseline Version Snapshot for Model Governance.
 */
export interface BaselineVersionSnapshot {
  id: string;
  versionNumber: number;
  name: string;
  description: string;
  committedAt: string;
  committedBy: string;
  referenceType: 'rules' | 'golden_variant' | 'bpmn' | 'synthesized_baseline';
  modelGraph: {
    nodes: Array<{ id: string; label: string; kind: string; x?: number; y?: number }>;
    edges: Array<{ id: string; source: string; target: string }>;
  };
  rules: ConformanceRule[];
  whitelistedExceptions: WhitelistedException[];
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
  resource?: string;
  /** Explicit source activity for transition deviations */
  sourceActivity?: string;
  /** Explicit target activity for transition deviations */
  targetActivity?: string;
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
  /** Number of cases matching the scope condition (denominator) */
  inScopeCases?: number;
  /** Number of cases excluded by the scope condition */
  outOfScopeCases?: number;
}

// Backward-compatible alias
export type RuleEvaluationSummary = RuleEvaluationResult;

/**
 * Dual-Perspective Verdict Classification (Topology vs. SOP Business Rules).
 */
export type DualPerspectiveVerdict =
  | 'compliant'
  | 'alternative_route_sop_compliant'
  | 'sop_violation'
  | 'whitelisted';

export interface TopologyVerdictStatus {
  isAligned: boolean;
  fitnessScore: number; // 0.0 - 100.0
  deviationsCount: number;
  hasAlternativeOrLoop: boolean;
}

export interface RuleVerdictStatus {
  isCompliant: boolean;
  complianceScore: number; // 0.0 - 100.0
  violationsCount: number;
}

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
  primaryResource?: string;
  involvedResources?: string[];
  isWhitelisted?: boolean;
  whitelistReason?: string;
  topologyStatus?: TopologyVerdictStatus;
  ruleStatus?: RuleVerdictStatus;
  overallVerdict?: DualPerspectiveVerdict;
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

/**
 * Problem Categorization for Conformance Violations.
 */
export type ProblemCategory =
  | 'sla_breach'
  | 'skipped_mandatory'
  | 'forbidden_transition'
  | 'excessive_rework'
  | 'structural_deviation';

/**
 * Three-tier Severity Classification for Prioritized Problem Triage.
 */
export type ProblemSeverity = 'critical' | 'major' | 'minor';

/**
 * Ranked Problem Finding Model with Impact Scoring and SLA Overrun.
 */
export interface RankedProblemFinding {
  id: string;
  category: ProblemCategory;
  severity: ProblemSeverity;
  title: string;
  description: string;
  ruleId?: string;
  ruleType?: RuleType;
  sourceActivity?: string;
  targetActivity?: string;
  affectedCaseCount: number;
  affectedCasePercentage: number; // 0.0 - 100.0
  affectedCaseIds: string[];
  impactScore: number;
  // SLA & Duration Metrics (omitted or undefined for non-duration rules)
  slaTargetSeconds?: number;
  actualMedianSeconds?: number;
  actualMeanSeconds?: number;
  deltaOverrunSeconds?: number;
  // Resource Attribution (sorted descending by violation frequency)
  responsibleResources: string[];
  // Governance & Whitelist
  isWhitelisted?: boolean;
}

/**
 * Conformance Category Breakdown for Executive Overview.
 */
export interface ConformanceCategoryBreakdown {
  category: ProblemCategory;
  label: string;
  violationCount: number;
  caseCount: number;
  percentageOfViolations: number; // 0.0 - 100.0
  severity: ProblemSeverity;
}

/**
 * Executive Conformance Overview Summary KPIs and Donut Metrics.
 */
export interface ConformanceOverviewSummary {
  overallFitnessScore: number;       // 0.0 - 100.0
  caseComplianceRate: number;        // 0.0 - 100.0
  totalCases: number;
  compliantCasesCount: number;
  nonCompliantCasesCount: number;
  strictCompliantCasesCount: number;
  strictComplianceRate: number;      // 0.0 - 100.0
  totalViolationsCount: number;
  activeRulesCount: number;
  categoryBreakdowns: ConformanceCategoryBreakdown[];
  criticalProblemsCount: number;
  majorProblemsCount: number;
  minorProblemsCount: number;
  // Backward compatibility aliases
  overallFitness?: number;           // 0.0 - 1.0
  totalViolations?: number;
  compliantCases?: number;
  nonCompliantCases?: number;
}

