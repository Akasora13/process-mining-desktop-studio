use std::collections::{HashMap, HashSet};
use serde::{Deserialize, Serialize};
use crate::process_mining::{format_duration, EventRecord};

/// Declarative Rule Types supported by the Conformance Studio
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleType {
    DirectlyFollows,
    EventuallyFollows,
    Mandatory,
    Forbidden,
    SlaMaxDuration,
    MaxRepetitions,
    MaxActivityOccurrences,
    MaxTransitionRepeats,
    ForbiddenTransition,
}

/// Whitelisted Exception for Forensic Audit Exemption
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WhitelistedException {
    pub id: String,
    pub r#type: String, // "case" | "rule" | "deviation"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub case_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rule_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_activity: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_activity: Option<String>,
    pub reason: String,
    pub approved_by: String,
    pub approved_at: String,
}

/// Declarative Rule Model with resilient dual-accessor Serde deserialization
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConformanceRule {
    pub id: String,
    pub name: String,
    pub rule_type: RuleType,
    #[serde(default, alias = "sourceActivity", alias = "source_activity", alias = "activityA", alias = "activity_a")]
    pub activity_a: Option<String>,
    #[serde(default, alias = "targetActivity", alias = "target_activity", alias = "activityB", alias = "activity_b")]
    pub activity_b: Option<String>,
    #[serde(default, alias = "maxDurationSeconds", alias = "max_duration_seconds")]
    pub max_duration_seconds: Option<f64>,
    #[serde(default, alias = "minOccurrences", alias = "min_occurrences")]
    pub min_occurrences: Option<usize>,
    #[serde(default, alias = "maxOccurrences", alias = "max_occurrences")]
    pub max_occurrences: Option<usize>,
    #[serde(default, alias = "targetNodeId", alias = "target_node_id")]
    pub target_node_id: Option<String>,
    #[serde(default, alias = "targetEdgeSource", alias = "target_edge_source")]
    pub target_edge_source: Option<String>,
    #[serde(default, alias = "targetEdgeTarget", alias = "target_edge_target")]
    pub target_edge_target: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default = "default_true", alias = "enabled", alias = "isEnabled", alias = "is_enabled")]
    pub is_enabled: bool,
    #[serde(default, alias = "createdAt", alias = "created_at")]
    pub created_at: Option<i64>,
}

fn default_true() -> bool {
    true
}

impl Default for ConformanceRule {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            rule_type: RuleType::Mandatory,
            activity_a: None,
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            max_occurrences: None,
            target_node_id: None,
            target_edge_source: None,
            target_edge_target: None,
            description: None,
            is_enabled: true,
            created_at: None,
        }
    }
}

impl ConformanceRule {
    pub fn get_activity_a(&self) -> &str {
        self.activity_a.as_deref().unwrap_or("").trim()
    }

    pub fn get_activity_b(&self) -> &str {
        self.activity_b.as_deref().unwrap_or("").trim()
    }

    pub fn get_min_occurrences(&self) -> usize {
        self.min_occurrences.unwrap_or(1).max(1)
    }

    pub fn get_max_occurrences(&self) -> usize {
        self.max_occurrences.unwrap_or(1).max(1)
    }
}

/// Violation Severity Classification
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ViolationSeverity {
    Warning,
    Critical,
}

/// Discrete Rule Violation Instance
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleViolation {
    pub rule_id: String,
    pub rule_name: String,
    pub rule_type: RuleType,
    pub case_id: String,
    pub description: String,
    pub severity: ViolationSeverity,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timestamp: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activity_index: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub actual_duration_seconds: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_duration_seconds: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource: Option<String>,
}

/// Per-Rule Analytical Aggregate
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleEvaluationResult {
    pub rule_id: String,
    pub rule: ConformanceRule,
    pub compliant_cases: usize,
    pub non_compliant_cases: usize,
    pub total_evaluated: usize,
    pub compliance_rate: f64, // 0.0 to 1.0
    #[serde(default)]
    pub compliance_percentage: f64, // 0.0 to 100.0
    pub violation_count: usize,
    pub total_violations: usize,
    #[serde(default)]
    pub affected_case_ids: Vec<String>,
}

/// Per-Case Audit Record (Case Audit Roster Row)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CaseAuditRecord {
    pub case_id: String,
    pub is_compliant: bool,
    pub fitness: f64, // 0.0 to 1.0
    #[serde(default, alias = "fitnessScore")]
    pub fitness_score: f64, // 0.0 to 100.0
    pub total_violations: usize,
    pub violated_rule_ids: Vec<String>,
    pub trace_length: usize,
    pub duration_seconds: f64,
    pub violations: Vec<RuleViolation>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub primary_resource: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub involved_resources: Option<Vec<String>>,
    #[serde(default)]
    pub is_whitelisted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub whitelist_reason: Option<String>,
}

/// Contradiction Conflict Types
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConflictWarningType {
    MandatoryVsForbidden,
    SequenceVsForbidden,
    ConflictingSuccessors,
    MutualCycle,
    InvalidSla,
    DuplicateRule,
}

/// Contradiction Conflict Warning Severity
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConflictSeverity {
    Warning,
    Critical,
}

/// Structured Rule Conflict Warning
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleConflictWarning {
    pub r#type: ConflictWarningType,
    pub message: String,
    pub rule_ids: Vec<String>,
    pub severity: ConflictSeverity,
}

/// Top-Level Conformance Audit Result (Audit KPI Strip & Workspace)
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConformanceAuditResult {
    pub overall_fitness: f64, // 0.0 to 1.0
    #[serde(default)]
    pub overall_fitness_score: f64, // 0.0 to 100.0
    pub total_cases: usize,
    pub compliant_cases: usize,
    #[serde(default)]
    pub compliant_cases_count: usize,
    pub non_compliant_cases: usize,
    #[serde(default)]
    pub non_compliant_cases_count: usize,
    pub active_rules_count: usize,
    pub total_violations: usize,
    #[serde(default)]
    pub total_violations_count: usize,
    pub rule_results: Vec<RuleEvaluationResult>,
    #[serde(default)]
    pub rule_evaluations: Vec<RuleEvaluationResult>,
    pub case_audit_records: Vec<CaseAuditRecord>,
    #[serde(default)]
    pub case_records: Vec<CaseAuditRecord>,
    pub warnings: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub conflict_warnings: Option<Vec<RuleConflictWarning>>,
}

/// Validates active conformance rules for contradictions, cycles, and invalid parameters.
/// Non-blocking: returns warnings list, never halts or errors out.
pub fn validate_rule_consistency(rules: &[ConformanceRule]) -> (Vec<String>, Vec<RuleConflictWarning>) {
    let mut warning_strings: Vec<String> = Vec::new();
    let mut conflict_warnings: Vec<RuleConflictWarning> = Vec::new();

    let active_rules: Vec<&ConformanceRule> = rules.iter().filter(|r| r.is_enabled).collect();
    let n = active_rules.len();
    if n == 0 {
        return (warning_strings, conflict_warnings);
    }

    // 1. Single-rule validations (Invalid SLA)
    for rule in &active_rules {
        if rule.rule_type == RuleType::SlaMaxDuration {
            match rule.max_duration_seconds {
                Some(dur) if dur > 0.0 && dur.is_finite() => {}
                Some(dur) => {
                    let msg = format!(
                        "Invalid SLA: Rule '{}' specifies non-positive duration threshold: {}s.",
                        rule.name, dur
                    );
                    warning_strings.push(msg.clone());
                    conflict_warnings.push(RuleConflictWarning {
                        r#type: ConflictWarningType::InvalidSla,
                        message: msg,
                        rule_ids: vec![rule.id.clone()],
                        severity: ConflictSeverity::Critical,
                    });
                }
                None => {
                    let msg = format!(
                        "Invalid SLA: Rule '{}' specifies non-positive duration threshold: 0s.",
                        rule.name
                    );
                    warning_strings.push(msg.clone());
                    conflict_warnings.push(RuleConflictWarning {
                        r#type: ConflictWarningType::InvalidSla,
                        message: msg,
                        rule_ids: vec![rule.id.clone()],
                        severity: ConflictSeverity::Critical,
                    });
                }
            }
        }
    }

    // 2. Pairwise rule comparisons
    for i in 0..n {
        for j in (i + 1)..n {
            let r1 = active_rules[i];
            let r2 = active_rules[j];

            let r1_src = r1.get_activity_a();
            let r1_tgt = r1.get_activity_b();
            let r2_src = r2.get_activity_a();
            let r2_tgt = r2.get_activity_b();

            // Duplicate & Subsumed Rules
            if r1.rule_type == r2.rule_type && r1_src == r2_src && r1_tgt == r2_tgt && !r1_src.is_empty() {
                if r1.rule_type == RuleType::SlaMaxDuration {
                    let d1 = r1.max_duration_seconds.unwrap_or(0.0);
                    let d2 = r2.max_duration_seconds.unwrap_or(0.0);
                    if (d1 - d2).abs() < f64::EPSILON {
                        let msg = format!(
                            "Redundancy: Rule '{}' and rule '{}' define identical SLA thresholds ({}s) for '{}' -> '{}'.",
                            r1.name, r2.name, d1, r1_src, r1_tgt
                        );
                        warning_strings.push(msg.clone());
                        conflict_warnings.push(RuleConflictWarning {
                            r#type: ConflictWarningType::DuplicateRule,
                            message: msg,
                            rule_ids: vec![r1.id.clone(), r2.id.clone()],
                            severity: ConflictSeverity::Warning,
                        });
                    } else {
                        let (tighter, looser) = if d1 < d2 { (r1, r2) } else { (r2, r1) };
                        let msg = format!(
                            "Redundancy: Rule '{}' (SLA <= {}s) subsumes rule '{}' (SLA <= {}s) for '{}' -> '{}'.",
                            tighter.name,
                            tighter.max_duration_seconds.unwrap_or(0.0),
                            looser.name,
                            looser.max_duration_seconds.unwrap_or(0.0),
                            r1_src,
                            r1_tgt
                        );
                        warning_strings.push(msg.clone());
                        conflict_warnings.push(RuleConflictWarning {
                            r#type: ConflictWarningType::DuplicateRule,
                            message: msg,
                            rule_ids: vec![tighter.id.clone(), looser.id.clone()],
                            severity: ConflictSeverity::Warning,
                        });
                    }
                } else {
                    let msg = format!(
                        "Redundancy: Rule '{}' and rule '{}' define identical constraints on '{}'. Evaluating duplicate rules skews Global Fitness.",
                        r1.name, r2.name, r1_src
                    );
                    warning_strings.push(msg.clone());
                    conflict_warnings.push(RuleConflictWarning {
                        r#type: ConflictWarningType::DuplicateRule,
                        message: msg,
                        rule_ids: vec![r1.id.clone(), r2.id.clone()],
                        severity: ConflictSeverity::Warning,
                    });
                }
            }

            // Mandatory vs Forbidden
            let mut check_mand_forb = |mand: &ConformanceRule, forb: &ConformanceRule| {
                if mand.rule_type == RuleType::Mandatory && forb.rule_type == RuleType::Forbidden {
                    let m_act = mand.get_activity_a();
                    let f_act = forb.get_activity_a();
                    if !m_act.is_empty() && m_act == f_act {
                        let msg = format!(
                            "Contradiction: Rule '{}' (Mandatory) and Rule '{}' (Forbidden) conflict on activity '{}'. No trace can satisfy both.",
                            mand.name, forb.name, m_act
                        );
                        warning_strings.push(msg.clone());
                        conflict_warnings.push(RuleConflictWarning {
                            r#type: ConflictWarningType::MandatoryVsForbidden,
                            message: msg,
                            rule_ids: vec![mand.id.clone(), forb.id.clone()],
                            severity: ConflictSeverity::Critical,
                        });
                    }
                }
            };
            check_mand_forb(r1, r2);
            check_mand_forb(r2, r1);

            // MaxRepetitions Pairwise Duplicate / Subsumed Check
            if r1.rule_type == RuleType::MaxRepetitions && r2.rule_type == RuleType::MaxRepetitions && r1_src == r2_src && !r1_src.is_empty() {
                let l1 = r1.get_max_occurrences();
                let l2 = r2.get_max_occurrences();
                if l1 == l2 {
                    let msg = format!(
                        "Redundancy: Rule '{}' and rule '{}' define identical repetition limits (<= {}x) on '{}'.",
                        r1.name, r2.name, l1, r1_src
                    );
                    warning_strings.push(msg.clone());
                    conflict_warnings.push(RuleConflictWarning {
                        r#type: ConflictWarningType::DuplicateRule,
                        message: msg,
                        rule_ids: vec![r1.id.clone(), r2.id.clone()],
                        severity: ConflictSeverity::Warning,
                    });
                } else {
                    let (tighter, looser) = if l1 < l2 { (r1, r2) } else { (r2, r1) };
                    let msg = format!(
                        "Redundancy: Rule '{}' (Limit <= {}x) subsumes rule '{}' (Limit <= {}x) on '{}'.",
                        tighter.name, tighter.get_max_occurrences(), looser.name, looser.get_max_occurrences(), r1_src
                    );
                    warning_strings.push(msg.clone());
                    conflict_warnings.push(RuleConflictWarning {
                        r#type: ConflictWarningType::DuplicateRule,
                        message: msg,
                        rule_ids: vec![tighter.id.clone(), looser.id.clone()],
                        severity: ConflictSeverity::Warning,
                    });
                }
            }

            // Mandatory vs MaxRepetitions Contradiction
            let mut check_mand_max_rep = |mand: &ConformanceRule, max_rep: &ConformanceRule| {
                if mand.rule_type == RuleType::Mandatory && max_rep.rule_type == RuleType::MaxRepetitions {
                    let m_act = mand.get_activity_a();
                    let r_act = max_rep.get_activity_a();
                    if !m_act.is_empty() && m_act == r_act {
                        let min_req = mand.get_min_occurrences();
                        let max_lim = max_rep.get_max_occurrences();
                        if min_req > max_lim {
                            let msg = format!(
                                "Contradiction: Rule '{}' requires >= {} occurrences of '{}', but Rule '{}' restricts it to <= {}x. No trace can satisfy both.",
                                mand.name, min_req, m_act, max_rep.name, max_lim
                            );
                            warning_strings.push(msg.clone());
                            conflict_warnings.push(RuleConflictWarning {
                                r#type: ConflictWarningType::MandatoryVsForbidden,
                                message: msg,
                                rule_ids: vec![mand.id.clone(), max_rep.id.clone()],
                                severity: ConflictSeverity::Critical,
                            });
                        }
                    }
                }
            };
            check_mand_max_rep(r1, r2);
            check_mand_max_rep(r2, r1);

            // Sequence vs Forbidden
            let mut check_seq_forb = |seq: &ConformanceRule, forb: &ConformanceRule| {
                if (seq.rule_type == RuleType::DirectlyFollows || seq.rule_type == RuleType::EventuallyFollows)
                    && forb.rule_type == RuleType::Forbidden
                {
                    let s_src = seq.get_activity_a();
                    let s_tgt = seq.get_activity_b();
                    let f_act = forb.get_activity_a();

                    if !s_tgt.is_empty() && !f_act.is_empty() && s_tgt == f_act {
                        let msg = format!(
                            "Conflict: Rule '{}' requires following '{}', but '{}' is forbidden by '{}'.",
                            seq.name, s_tgt, s_tgt, forb.name
                        );
                        warning_strings.push(msg.clone());
                        conflict_warnings.push(RuleConflictWarning {
                            r#type: ConflictWarningType::SequenceVsForbidden,
                            message: msg,
                            rule_ids: vec![seq.id.clone(), forb.id.clone()],
                            severity: ConflictSeverity::Warning,
                        });
                    }

                    if seq.rule_type == RuleType::EventuallyFollows && !s_src.is_empty() && !f_act.is_empty() && s_src == f_act {
                        let msg = format!(
                            "Conflict: Rule '{}' requires '{}' to precede '{}', but '{}' is strictly forbidden by '{}'.",
                            seq.name, s_src, s_tgt, s_src, forb.name
                        );
                        warning_strings.push(msg.clone());
                        conflict_warnings.push(RuleConflictWarning {
                            r#type: ConflictWarningType::SequenceVsForbidden,
                            message: msg,
                            rule_ids: vec![seq.id.clone(), forb.id.clone()],
                            severity: ConflictSeverity::Warning,
                        });
                    }
                }
            };
            check_seq_forb(r1, r2);
            check_seq_forb(r2, r1);

            // Conflicting Successors
            if r1.rule_type == RuleType::DirectlyFollows
                && r2.rule_type == RuleType::DirectlyFollows
                && !r1_src.is_empty()
                && r1_src == r2_src
                && !r1_tgt.is_empty()
                && !r2_tgt.is_empty()
                && r1_tgt != r2_tgt
            {
                let msg = format!(
                    "Non-deterministic sequence conflict: Activity '{}' has multiple conflicting directly-follows targets ('{}', '{}') defined in '{}', '{}'.",
                    r1_src, r1_tgt, r2_tgt, r1.name, r2.name
                );
                warning_strings.push(msg.clone());
                conflict_warnings.push(RuleConflictWarning {
                    r#type: ConflictWarningType::ConflictingSuccessors,
                    message: msg,
                    rule_ids: vec![r1.id.clone(), r2.id.clone()],
                    severity: ConflictSeverity::Critical,
                });
            }

            // Mutual Cycle
            if r1.rule_type == RuleType::DirectlyFollows
                && r2.rule_type == RuleType::DirectlyFollows
                && !r1_src.is_empty()
                && !r1_tgt.is_empty()
                && !r2_src.is_empty()
                && !r2_tgt.is_empty()
                && r1_src == r2_tgt
                && r1_tgt == r2_src
                && r1_src != r1_tgt
            {
                let msg = format!(
                    "Circular Dependency: Rule '{}' ({} -> {}) and rule '{}' ({} -> {}) form an immediate mutual loop. Finite non-looping traces will trigger termination violations.",
                    r1.name, r1_src, r1_tgt, r2.name, r2_src, r2_tgt
                );
                warning_strings.push(msg.clone());
                conflict_warnings.push(RuleConflictWarning {
                    r#type: ConflictWarningType::MutualCycle,
                    message: msg,
                    rule_ids: vec![r1.id.clone(), r2.id.clone()],
                    severity: ConflictSeverity::Warning,
                });
            }
        }
    }

    (warning_strings, conflict_warnings)
}

/// Evaluates event log against conformance rules, returning Global Fitness and detailed audit breakdown.
pub fn evaluate_conformance(
    events: &[EventRecord],
    rules: &[ConformanceRule],
) -> ConformanceAuditResult {
    evaluate_conformance_with_whitelist(events, rules, None)
}

/// Evaluates event log against conformance rules with whitelisted exceptions filtering.
pub fn evaluate_conformance_with_whitelist(
    events: &[EventRecord],
    rules: &[ConformanceRule],
    whitelisted_exceptions: Option<&[WhitelistedException]>,
) -> ConformanceAuditResult {
    let (warnings, conflict_warnings) = validate_rule_consistency(rules);
    let active_rules: Vec<&ConformanceRule> = rules.iter().filter(|r| r.is_enabled).collect();
    let active_rules_count = active_rules.len();

    // 1. Group events by case preserving encounter order
    let mut case_order: Vec<String> = Vec::new();
    let mut case_map: HashMap<String, Vec<&EventRecord>> = HashMap::new();

    for ev in events {
        if !case_map.contains_key(&ev.case_id) {
            case_order.push(ev.case_id.clone());
        }
        case_map.entry(ev.case_id.clone()).or_default().push(ev);
    }

    // 2. Stable chronological sort per case
    for ev_list in case_map.values_mut() {
        ev_list.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));
    }

    let total_cases = case_order.len();
    let mut case_audit_records: Vec<CaseAuditRecord> = Vec::with_capacity(total_cases);
    let mut rule_violations_map: HashMap<String, usize> = HashMap::new();
    let mut rule_affected_cases_map: HashMap<String, HashSet<String>> = HashMap::new();

    for rule in &active_rules {
        rule_violations_map.insert(rule.id.clone(), 0);
        rule_affected_cases_map.insert(rule.id.clone(), HashSet::new());
    }

    let mut total_violations = 0;
    let mut compliant_cases = 0;

    // 3. Evaluate each case trace
    for case_id in &case_order {
        let case_events = &case_map[case_id];
        let trace_length = case_events.len();

        let duration_seconds = if trace_length > 1 {
            let start = case_events.first().unwrap().timestamp;
            let end = case_events.last().unwrap().timestamp;
            let diff_ms = (end - start).num_milliseconds();
            (diff_ms as f64 / 1000.0).max(0.0)
        } else {
            0.0
        };

        // Trace resource attribution
        let mut involved_set = HashSet::new();
        let mut res_counts: HashMap<String, usize> = HashMap::new();
        for ev in case_events {
            if let Some(ref r) = ev.resource {
                let trimmed = r.trim();
                if !trimmed.is_empty() {
                    involved_set.insert(trimmed.to_string());
                    *res_counts.entry(trimmed.to_string()).or_insert(0) += 1;
                }
            }
        }
        let mut involved_resources: Vec<String> = involved_set.into_iter().collect();
        involved_resources.sort();
        let primary_resource = res_counts
            .into_iter()
            .max_by(|a, b| a.1.cmp(&b.1).then_with(|| b.0.cmp(&a.0)))
            .map(|(r, _)| r);

        let mut case_violations: Vec<RuleViolation> = Vec::new();

        for rule in &active_rules {
            match rule.rule_type {
                RuleType::DirectlyFollows => {
                    let act_a = rule.get_activity_a();
                    let act_b = rule.get_activity_b();
                    if !act_a.is_empty() && !act_b.is_empty() {
                        for (i, ev) in case_events.iter().enumerate() {
                            if ev.activity == act_a {
                                if i + 1 < case_events.len() {
                                    let next_ev = case_events[i + 1];
                                    if next_ev.activity != act_b {
                                        let resource = next_ev.resource.clone().or_else(|| ev.resource.clone());
                                        case_violations.push(RuleViolation {
                                            rule_id: rule.id.clone(),
                                            rule_name: rule.name.clone(),
                                            rule_type: RuleType::DirectlyFollows,
                                            case_id: case_id.clone(),
                                            description: format!(
                                                "Activity '{}' at step {} was directly followed by '{}', expected '{}'.",
                                                act_a, i + 1, next_ev.activity, act_b
                                            ),
                                            severity: ViolationSeverity::Critical,
                                            timestamp: Some(ev.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                            activity_index: Some(i),
                                            actual_duration_seconds: None,
                                            max_duration_seconds: None,
                                            resource,
                                        });
                                    }
                                } else {
                                    // Terminal activity with no successor
                                    case_violations.push(RuleViolation {
                                        rule_id: rule.id.clone(),
                                        rule_name: rule.name.clone(),
                                        rule_type: RuleType::DirectlyFollows,
                                        case_id: case_id.clone(),
                                        description: format!(
                                            "Activity '{}' at terminal step {} has no following activity, expected '{}'.",
                                            act_a, i + 1, act_b
                                        ),
                                        severity: ViolationSeverity::Critical,
                                        timestamp: Some(ev.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                        activity_index: Some(i),
                                        actual_duration_seconds: None,
                                        max_duration_seconds: None,
                                        resource: ev.resource.clone(),
                                    });
                                }
                            }
                        }
                    }
                }

                RuleType::EventuallyFollows => {
                    let act_a = rule.get_activity_a();
                    let act_b = rule.get_activity_b();
                    if !act_a.is_empty() && !act_b.is_empty() {
                        // 1. Precedence: each occurrence of B must be preceded by prior A
                        for (k, ev) in case_events.iter().enumerate() {
                            if ev.activity == act_b {
                                let has_prior_a = case_events[..k].iter().any(|prior| prior.activity == act_a);
                                if !has_prior_a {
                                    case_violations.push(RuleViolation {
                                        rule_id: rule.id.clone(),
                                        rule_name: rule.name.clone(),
                                        rule_type: RuleType::EventuallyFollows,
                                        case_id: case_id.clone(),
                                        description: format!(
                                            "Activity '{}' at step {} occurred without prior '{}'.",
                                            act_b, k + 1, act_a
                                        ),
                                        severity: ViolationSeverity::Critical,
                                        timestamp: Some(ev.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                        activity_index: Some(k),
                                        actual_duration_seconds: None,
                                        max_duration_seconds: None,
                                        resource: ev.resource.clone(),
                                    });
                                }
                            }
                        }

                        // 2. Forward expectation: if A occurs, B must eventually occur after A
                        if let Some((first_a_idx, ev_a)) = case_events.iter().enumerate().find(|(_, e)| e.activity == act_a) {
                            let has_subsequent_b = case_events[first_a_idx + 1..].iter().any(|sub| sub.activity == act_b);
                            if !has_subsequent_b {
                                case_violations.push(RuleViolation {
                                    rule_id: rule.id.clone(),
                                    rule_name: rule.name.clone(),
                                    rule_type: RuleType::EventuallyFollows,
                                    case_id: case_id.clone(),
                                    description: format!(
                                        "Activity '{}' occurred at step {} but was never followed by '{}'.",
                                        act_a, first_a_idx + 1, act_b
                                    ),
                                    severity: ViolationSeverity::Critical,
                                    timestamp: Some(ev_a.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                    activity_index: Some(first_a_idx),
                                    actual_duration_seconds: None,
                                    max_duration_seconds: None,
                                    resource: ev_a.resource.clone(),
                                });
                            }
                        }
                    }
                }

                RuleType::Mandatory => {
                    let act_a = rule.get_activity_a();
                    let min_req = rule.get_min_occurrences();
                    if !act_a.is_empty() {
                        let count = case_events.iter().filter(|e| e.activity == act_a).count();
                        if count < min_req {
                            let desc = format!(
                                "Mandatory activity '{}' missing or insufficient in case trace (found {}, expected >= {}).",
                                act_a, count, min_req
                            );
                            let last_ev = case_events.last();
                            let last_ts = last_ev.map(|e| e.timestamp.format("%Y-%m-%d %H:%M:%S").to_string());
                            let resource = last_ev.and_then(|e| e.resource.clone());
                            case_violations.push(RuleViolation {
                                rule_id: rule.id.clone(),
                                rule_name: rule.name.clone(),
                                rule_type: RuleType::Mandatory,
                                case_id: case_id.clone(),
                                description: desc,
                                severity: ViolationSeverity::Critical,
                                timestamp: last_ts,
                                activity_index: None,
                                actual_duration_seconds: None,
                                max_duration_seconds: None,
                                resource,
                            });
                        }
                    }
                }

                RuleType::Forbidden => {
                    let act_a = rule.get_activity_a();
                    if !act_a.is_empty() {
                        for (i, ev) in case_events.iter().enumerate() {
                            if ev.activity == act_a {
                                case_violations.push(RuleViolation {
                                    rule_id: rule.id.clone(),
                                    rule_name: rule.name.clone(),
                                    rule_type: RuleType::Forbidden,
                                    case_id: case_id.clone(),
                                    description: format!(
                                        "Forbidden activity '{}' occurred at step {} ({}).",
                                        act_a, i + 1, ev.timestamp.format("%Y-%m-%d %H:%M:%S")
                                    ),
                                    severity: ViolationSeverity::Critical,
                                    timestamp: Some(ev.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                    activity_index: Some(i),
                                    actual_duration_seconds: None,
                                    max_duration_seconds: None,
                                    resource: ev.resource.clone(),
                                });
                            }
                        }
                    }
                }

                RuleType::SlaMaxDuration => {
                    let act_a = rule.get_activity_a();
                    let act_b = rule.get_activity_b();
                    let max_dur = rule.max_duration_seconds.unwrap_or(0.0);
                    if max_dur > 0.0 {
                        if !act_a.is_empty() && !act_b.is_empty() {
                            // Activity-to-activity transition SLA
                            let mut active_src_ev: Option<&EventRecord> = None;
                            for (k, ev) in case_events.iter().enumerate() {
                                if ev.activity == act_a && active_src_ev.is_none() {
                                    active_src_ev = Some(ev);
                                } else if ev.activity == act_b {
                                    if let Some(src_ev) = active_src_ev {
                                        let diff_ms = (ev.timestamp - src_ev.timestamp).num_milliseconds();
                                        let diff_secs = (diff_ms as f64 / 1000.0).max(0.0);
                                        if diff_secs > max_dur {
                                            let resource = ev.resource.clone().or_else(|| src_ev.resource.clone());
                                            case_violations.push(RuleViolation {
                                                rule_id: rule.id.clone(),
                                                rule_name: rule.name.clone(),
                                                rule_type: RuleType::SlaMaxDuration,
                                                case_id: case_id.clone(),
                                                description: format!(
                                                    "SLA exceeded between '{}' and '{}': {} ({:.1}s) > limit {} ({:.0}s).",
                                                    act_a, act_b,
                                                    format_duration(diff_secs), diff_secs,
                                                    format_duration(max_dur), max_dur
                                                ),
                                                severity: ViolationSeverity::Warning,
                                                timestamp: Some(ev.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                                activity_index: Some(k),
                                                actual_duration_seconds: Some(diff_secs),
                                                max_duration_seconds: Some(max_dur),
                                                resource,
                                            });
                                        }
                                        active_src_ev = None;
                                    }
                                }
                            }
                        } else {
                            // Case lead-time SLA
                            if duration_seconds > max_dur {
                                let last_ev = case_events.last();
                                let last_ts = last_ev.map(|e| e.timestamp.format("%Y-%m-%d %H:%M:%S").to_string());
                                let resource = last_ev.and_then(|e| e.resource.clone());
                                case_violations.push(RuleViolation {
                                    rule_id: rule.id.clone(),
                                    rule_name: rule.name.clone(),
                                    rule_type: RuleType::SlaMaxDuration,
                                    case_id: case_id.clone(),
                                    description: format!(
                                        "Case lead time of {} exceeded SLA threshold {}.",
                                        format_duration(duration_seconds),
                                        format_duration(max_dur)
                                    ),
                                    severity: ViolationSeverity::Warning,
                                    timestamp: last_ts,
                                    activity_index: None,
                                    actual_duration_seconds: Some(duration_seconds),
                                    max_duration_seconds: Some(max_dur),
                                    resource,
                                });
                            }
                        }
                    }
                }

                RuleType::MaxRepetitions => {
                    let act_a = rule.get_activity_a();
                    let max_limit = rule.get_max_occurrences();
                    if !act_a.is_empty() {
                        let matching_events: Vec<(usize, &EventRecord)> = case_events
                            .iter()
                            .enumerate()
                            .filter(|(_, e)| e.activity == act_a)
                            .map(|(idx, &e)| (idx, e))
                            .collect();
                        let count = matching_events.len();
                        if count > max_limit {
                            let violating_entry = matching_events.get(max_limit);
                            let timestamp = violating_entry
                                .map(|(_, e)| e.timestamp.format("%Y-%m-%d %H:%M:%S").to_string());
                            let activity_index = violating_entry.map(|(idx, _)| *idx);
                            let resource = violating_entry.and_then(|(_, e)| e.resource.clone());

                            case_violations.push(RuleViolation {
                                rule_id: rule.id.clone(),
                                rule_name: rule.name.clone(),
                                rule_type: RuleType::MaxRepetitions,
                                case_id: case_id.clone(),
                                description: format!(
                                    "Activity '{}' occurred {} times, exceeding maximum repetition limit of {}x.",
                                    act_a, count, max_limit
                                ),
                                severity: ViolationSeverity::Warning,
                                timestamp,
                                activity_index,
                                actual_duration_seconds: Some(count as f64),
                                max_duration_seconds: Some(max_limit as f64),
                                resource,
                            });
                        }
                    }
                }

                RuleType::MaxActivityOccurrences => {
                    let act_a = rule.get_activity_a();
                    let max_limit = rule.get_max_occurrences();
                    if !act_a.is_empty() {
                        let matching_events: Vec<(usize, &EventRecord)> = case_events
                            .iter()
                            .enumerate()
                            .filter(|(_, e)| e.activity == act_a)
                            .map(|(idx, &e)| (idx, e))
                            .collect();
                        let count = matching_events.len();
                        if count > max_limit {
                            let violating_entry = matching_events.get(max_limit);
                            let timestamp = violating_entry
                                .map(|(_, e)| e.timestamp.format("%Y-%m-%d %H:%M:%S").to_string());
                            let activity_index = violating_entry.map(|(idx, _)| *idx);
                            let resource = violating_entry.and_then(|(_, e)| e.resource.clone());

                            case_violations.push(RuleViolation {
                                rule_id: rule.id.clone(),
                                rule_name: rule.name.clone(),
                                rule_type: RuleType::MaxActivityOccurrences,
                                case_id: case_id.clone(),
                                description: format!(
                                    "Activity '{}' occurred {} times, exceeding maximum allowed occurrences of {}x.",
                                    act_a, count, max_limit
                                ),
                                severity: ViolationSeverity::Warning,
                                timestamp,
                                activity_index,
                                actual_duration_seconds: Some(count as f64),
                                max_duration_seconds: Some(max_limit as f64),
                                resource,
                            });
                        }
                    }
                }

                RuleType::MaxTransitionRepeats => {
                    let act_a = rule.get_activity_a();
                    let act_b = rule.get_activity_b();
                    let max_limit = rule.get_max_occurrences();
                    if !act_a.is_empty() && !act_b.is_empty() {
                        let mut count = 0;
                        let mut first_breach_idx: Option<usize> = None;
                        let mut first_breach_ev: Option<&EventRecord> = None;

                        for idx in 0..case_events.len().saturating_sub(1) {
                            if case_events[idx].activity == act_a && case_events[idx + 1].activity == act_b {
                                count += 1;
                                if count > max_limit && first_breach_idx.is_none() {
                                    first_breach_idx = Some(idx + 1);
                                    first_breach_ev = Some(case_events[idx + 1]);
                                }
                            }
                        }

                        if count > max_limit {
                            let desc = if act_a == act_b {
                                format!(
                                    "Self-loop transition on '{}' repeated {} times, exceeding loop limit of {}x.",
                                    act_a, count, max_limit
                                )
                            } else {
                                format!(
                                    "Transition from '{}' to '{}' repeated {} times, exceeding maximum limit of {}x.",
                                    act_a, act_b, count, max_limit
                                )
                            };

                            let timestamp = first_breach_ev
                                .map(|e| e.timestamp.format("%Y-%m-%d %H:%M:%S").to_string());
                            let resource = first_breach_ev.and_then(|e| e.resource.clone());

                            case_violations.push(RuleViolation {
                                rule_id: rule.id.clone(),
                                rule_name: rule.name.clone(),
                                rule_type: RuleType::MaxTransitionRepeats,
                                case_id: case_id.clone(),
                                description: desc,
                                severity: ViolationSeverity::Warning,
                                timestamp,
                                activity_index: first_breach_idx,
                                actual_duration_seconds: Some(count as f64),
                                max_duration_seconds: Some(max_limit as f64),
                                resource,
                            });
                        }
                    }
                }

                RuleType::ForbiddenTransition => {
                    let act_a = rule.get_activity_a();
                    let act_b = rule.get_activity_b();
                    if !act_a.is_empty() && !act_b.is_empty() {
                        for idx in 0..case_events.len().saturating_sub(1) {
                            if case_events[idx].activity == act_a && case_events[idx + 1].activity == act_b {
                                let next_ev = case_events[idx + 1];
                                let resource = next_ev.resource.clone().or_else(|| case_events[idx].resource.clone());
                                case_violations.push(RuleViolation {
                                    rule_id: rule.id.clone(),
                                    rule_name: rule.name.clone(),
                                    rule_type: RuleType::ForbiddenTransition,
                                    case_id: case_id.clone(),
                                    description: format!(
                                        "Forbidden transition from '{}' to '{}' occurred at step {} -> {}.",
                                        act_a, act_b, idx + 1, idx + 2
                                    ),
                                    severity: ViolationSeverity::Critical,
                                    timestamp: Some(next_ev.timestamp.format("%Y-%m-%d %H:%M:%S").to_string()),
                                    activity_index: Some(idx + 1),
                                    actual_duration_seconds: None,
                                    max_duration_seconds: None,
                                    resource,
                                });
                            }
                        }
                    }
                }
            }
        }

        // Whitelist Filtering:
        let whitelist_slice = whitelisted_exceptions.unwrap_or(&[]);
        let case_whitelist_reason = whitelist_slice.iter().find(|w| {
            (w.r#type == "case" && w.case_id.as_deref() == Some(case_id))
                || (w.case_id.as_deref() == Some(case_id) && w.rule_id.is_none() && w.source_activity.is_none())
        }).map(|w| w.reason.clone());

        let mut active_violations_count = 0;
        let mut has_whitelisted_violation = case_whitelist_reason.is_some();
        let mut active_violated_rule_ids_set = HashSet::new();

        for viol in &case_violations {
            let is_viol_whitelisted = case_whitelist_reason.is_some() || whitelist_slice.iter().any(|w| {
                if let Some(ref w_rule) = w.rule_id {
                    if w_rule == &viol.rule_id {
                        return w.case_id.is_none() || w.case_id.as_deref() == Some(case_id);
                    }
                }
                if let (Some(src), Some(tgt)) = (&w.source_activity, &w.target_activity) {
                    if viol.description.contains(src) && viol.description.contains(tgt) {
                        return w.case_id.is_none() || w.case_id.as_deref() == Some(case_id);
                    }
                }
                false
            });

            if is_viol_whitelisted {
                has_whitelisted_violation = true;
            } else {
                active_violations_count += 1;
                active_violated_rule_ids_set.insert(viol.rule_id.clone());
                *rule_violations_map.entry(viol.rule_id.clone()).or_insert(0) += 1;
                rule_affected_cases_map.entry(viol.rule_id.clone()).or_default().insert(case_id.clone());
            }
        }

        let is_case_compliant = active_violations_count == 0;
        if is_case_compliant {
            compliant_cases += 1;
        }
        total_violations += active_violations_count;

        let case_fitness = if active_rules_count == 0 {
            1.0
        } else {
            (1.0 - ((active_violations_count.min(active_rules_count)) as f64 / active_rules_count as f64)).clamp(0.0, 1.0)
        };

        let mut violated_rule_ids: Vec<String> = active_violated_rule_ids_set.into_iter().collect();
        violated_rule_ids.sort();

        case_audit_records.push(CaseAuditRecord {
            case_id: case_id.clone(),
            is_compliant: is_case_compliant,
            fitness: case_fitness,
            fitness_score: (case_fitness * 1000.0).round() / 10.0,
            total_violations: active_violations_count,
            violated_rule_ids,
            trace_length,
            duration_seconds,
            violations: case_violations, // Retain full forensic violations
            primary_resource,
            involved_resources: if involved_resources.is_empty() { None } else { Some(involved_resources) },
            is_whitelisted: has_whitelisted_violation,
            whitelist_reason: case_whitelist_reason,
        });
    }

    let non_compliant_cases = total_cases - compliant_cases;

    // 4. Overall Fitness Score
    let overall_fitness = if total_cases == 0 || active_rules_count == 0 {
        1.0
    } else {
        let total_assertions = (total_cases * active_rules_count) as f64;
        (1.0 - ((total_violations as f64).min(total_assertions) / total_assertions)).clamp(0.0, 1.0)
    };
    let overall_fitness_score = (overall_fitness * 1000.0).round() / 10.0;

    // 5. Per-Rule Evaluations
    let mut rule_results: Vec<RuleEvaluationResult> = Vec::with_capacity(active_rules_count);
    for rule in &active_rules {
        let viol_count = rule_violations_map.get(&rule.id).copied().unwrap_or(0);
        let affected_cases = rule_affected_cases_map.get(&rule.id).cloned().unwrap_or_default();
        let affected_count = affected_cases.len();
        let rule_compliant_cases = total_cases.saturating_sub(affected_count);
        let compliance_rate = if total_cases == 0 {
            1.0
        } else {
            rule_compliant_cases as f64 / total_cases as f64
        };

        let mut affected_case_ids: Vec<String> = affected_cases.into_iter().collect();
        affected_case_ids.sort();

        rule_results.push(RuleEvaluationResult {
            rule_id: rule.id.clone(),
            rule: (*rule).clone(),
            compliant_cases: rule_compliant_cases,
            non_compliant_cases: affected_count,
            total_evaluated: total_cases,
            compliance_rate,
            compliance_percentage: (compliance_rate * 1000.0).round() / 10.0,
            violation_count: viol_count,
            total_violations: viol_count,
            affected_case_ids,
        });
    }

    ConformanceAuditResult {
        overall_fitness,
        overall_fitness_score,
        total_cases,
        compliant_cases,
        compliant_cases_count: compliant_cases,
        non_compliant_cases,
        non_compliant_cases_count: non_compliant_cases,
        active_rules_count,
        total_violations,
        total_violations_count: total_violations,
        rule_results: rule_results.clone(),
        rule_evaluations: rule_results,
        case_audit_records: case_audit_records.clone(),
        case_records: case_audit_records,
        warnings,
        conflict_warnings: if conflict_warnings.is_empty() { None } else { Some(conflict_warnings) },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDateTime;
    use std::collections::HashMap;

    fn make_event(case_id: &str, activity: &str, time_str: &str) -> EventRecord {
        let timestamp = NaiveDateTime::parse_from_str(time_str, "%Y-%m-%d %H:%M:%S")
            .unwrap_or_else(|_| panic!("Failed to parse test timestamp: {}", time_str));
        EventRecord {
            case_id: case_id.to_string(),
            activity: activity.to_string(),
            timestamp,
            resource: None,
            attributes: HashMap::new(),
        }
    }

    #[test]
    fn test_zero_baseline_clean_slate() {
        let events = vec![
            make_event("C1", "Apply", "2026-09-01 10:00:00"),
            make_event("C1", "Approve", "2026-09-01 11:00:00"),
        ];
        let rules: Vec<ConformanceRule> = vec![];
        let res = evaluate_conformance(&events, &rules);

        assert_eq!(res.overall_fitness, 1.0);
        assert_eq!(res.overall_fitness_score, 100.0);
        assert_eq!(res.total_cases, 1);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 0);
        assert_eq!(res.active_rules_count, 0);
        assert_eq!(res.total_violations, 0);
        assert!(res.rule_results.is_empty());
        assert_eq!(res.case_audit_records.len(), 1);
        assert_eq!(res.case_audit_records[0].fitness, 1.0);
        assert!(res.warnings.is_empty());
    }

    #[test]
    fn test_empty_event_log_clean_slate() {
        let events: Vec<EventRecord> = vec![];
        let rules = vec![
            ConformanceRule {
                id: "R1".to_string(),
                name: "Mandatory Apply".to_string(),
                rule_type: RuleType::Mandatory,
                activity_a: Some("Apply".to_string()),
                activity_b: None,
                max_duration_seconds: None,
                min_occurrences: Some(1),
                description: None,
                is_enabled: true,
                created_at: None,
                ..Default::default()
            }
        ];
        let res = evaluate_conformance(&events, &rules);
        assert_eq!(res.overall_fitness, 1.0);
        assert_eq!(res.total_cases, 0);
        assert_eq!(res.total_violations, 0);
    }

    #[test]
    fn test_mandatory_rule() {
        let events = vec![
            make_event("C1", "Submit", "2026-09-01 10:00:00"),
            make_event("C1", "Approve", "2026-09-01 11:00:00"),
            make_event("C2", "Submit", "2026-09-01 10:00:00"),
        ];
        let rule = ConformanceRule {
            id: "R1".to_string(),
            name: "Approve Wajib".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("Approve".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 2);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 1);
        assert_eq!(res.total_violations, 1);
        assert_eq!(res.overall_fitness, 0.5); // 1 - 1/(2*1)

        let c2_record = res.case_audit_records.iter().find(|c| c.case_id == "C2").unwrap();
        assert!(!c2_record.is_compliant);
        assert_eq!(c2_record.fitness, 0.0);
        assert_eq!(c2_record.violations.len(), 1);
        assert_eq!(c2_record.violations[0].rule_id, "R1");
    }

    #[test]
    fn test_forbidden_rule() {
        let events = vec![
            make_event("C1", "Submit", "2026-09-01 10:00:00"),
            make_event("C1", "Cancel", "2026-09-01 11:00:00"),
            make_event("C1", "Cancel", "2026-09-01 12:00:00"),
            make_event("C2", "Submit", "2026-09-01 10:00:00"),
        ];
        let rule = ConformanceRule {
            id: "R_FORBID".to_string(),
            name: "Tidak Boleh Batal".to_string(),
            rule_type: RuleType::Forbidden,
            activity_a: Some("Cancel".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 2);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 1);
        assert_eq!(res.total_violations, 2); // C1 violated twice
        assert_eq!(res.overall_fitness, 0.0); // clamped (1 - 2/(2*1) = 0.0)

        let c1 = res.case_audit_records.iter().find(|c| c.case_id == "C1").unwrap();
        assert_eq!(c1.violations.len(), 2);
        assert_eq!(c1.violations[0].activity_index, Some(1));
        assert_eq!(c1.violations[1].activity_index, Some(2));
    }

    #[test]
    fn test_directly_follows_rule() {
        let events = vec![
            make_event("C1", "Apply", "2026-09-01 10:00:00"),
            make_event("C1", "Review", "2026-09-01 10:30:00"), // Valid
            make_event("C2", "Apply", "2026-09-01 10:00:00"),
            make_event("C2", "Reject", "2026-09-01 10:30:00"), // Invalid next
            make_event("C3", "Review", "2026-09-01 10:00:00"), // Apply absent -> vacuously compliant
            make_event("C4", "Review", "2026-09-01 10:00:00"),
            make_event("C4", "Apply", "2026-09-01 11:00:00"),  // Apply at terminal step -> invalid
        ];
        let rule = ConformanceRule {
            id: "R_DF".to_string(),
            name: "Apply -> Review".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("Apply".to_string()),
            activity_b: Some("Review".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 4);
        assert_eq!(res.compliant_cases, 2); // C1, C3
        assert_eq!(res.non_compliant_cases, 2); // C2, C4
        assert_eq!(res.total_violations, 2);
        assert_eq!(res.overall_fitness, 0.5); // 1 - 2/(4*1)
    }

    #[test]
    fn test_eventually_follows_precedence_and_forward() {
        let events = vec![
            make_event("C1", "Apply", "2026-09-01 10:00:00"),
            make_event("C1", "Inspect", "2026-09-01 11:00:00"),
            make_event("C1", "Approve", "2026-09-01 12:00:00"), // Compliant: Apply before Approve
            make_event("C2", "Approve", "2026-09-01 10:00:00"),
            make_event("C2", "Apply", "2026-09-01 11:00:00"),   // Violation: Approve before Apply
            make_event("C3", "Inspect", "2026-09-01 10:00:00"), // Compliant: neither Apply nor Approve
            make_event("C4", "Apply", "2026-09-01 10:00:00"),   // Violation: Apply without subsequent Approve
        ];
        let rule = ConformanceRule {
            id: "R_EF".to_string(),
            name: "Apply before Approve".to_string(),
            rule_type: RuleType::EventuallyFollows,
            activity_a: Some("Apply".to_string()),
            activity_b: Some("Approve".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 4);
        assert_eq!(res.compliant_cases, 2); // C1, C3
        assert_eq!(res.non_compliant_cases, 2); // C2, C4
        assert_eq!(res.total_violations, 3); // C2 has 2 violations (no prior + no subsequent), C4 has 1
    }

    #[test]
    fn test_sla_max_duration() {
        let events = vec![
            make_event("C1", "Submit", "2026-09-01 10:00:00"),
            make_event("C1", "Approve", "2026-09-01 10:30:00"), // 1800s <= 3600s -> OK
            make_event("C2", "Submit", "2026-09-01 10:00:00"),
            make_event("C2", "Approve", "2026-09-01 12:00:00"), // 7200s > 3600s -> Violation
            make_event("C3", "Submit", "2026-09-01 10:00:00"),  // Missing target -> OK
        ];
        let rule = ConformanceRule {
            id: "R_SLA".to_string(),
            name: "Submit to Approve SLA".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: Some("Submit".to_string()),
            activity_b: Some("Approve".to_string()),
            max_duration_seconds: Some(3600.0), // 1 hour
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 3);
        assert_eq!(res.compliant_cases, 2); // C1, C3
        assert_eq!(res.non_compliant_cases, 1); // C2
        assert_eq!(res.total_violations, 1);

        let c2 = res.case_audit_records.iter().find(|c| c.case_id == "C2").unwrap();
        assert_eq!(c2.violations.len(), 1);
        assert_eq!(c2.violations[0].actual_duration_seconds, Some(7200.0));
        assert_eq!(c2.violations[0].max_duration_seconds, Some(3600.0));
        assert!(c2.violations[0].description.contains("2h"));
    }

    #[test]
    fn test_sla_case_level_lead_time() {
        let events = vec![
            make_event("C1", "Start", "2026-09-01 10:00:00"),
            make_event("C1", "End", "2026-09-01 11:00:00"), // 3600s <= 7200s -> OK
            make_event("C2", "Start", "2026-09-01 10:00:00"),
            make_event("C2", "End", "2026-09-01 13:00:00"), // 10800s > 7200s -> Violation
        ];
        let rule = ConformanceRule {
            id: "R_CASE_SLA".to_string(),
            name: "Total Case SLA".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: None,
            activity_b: None,
            max_duration_seconds: Some(7200.0),
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 2);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 1);
        assert_eq!(res.total_violations, 1);
    }

    #[test]
    fn test_non_blocking_contradiction_validator() {
        let rules = vec![
            ConformanceRule {
                id: "R1".to_string(),
                name: "Review Mandatory".to_string(),
                rule_type: RuleType::Mandatory,
                activity_a: Some("Review".to_string()),
                activity_b: None,
                max_duration_seconds: None,
                min_occurrences: Some(1),
                description: None,
                is_enabled: true,
                created_at: None,
                ..Default::default()
            },
            ConformanceRule {
                id: "R2".to_string(),
                name: "Review Forbidden".to_string(),
                rule_type: RuleType::Forbidden,
                activity_a: Some("Review".to_string()),
                activity_b: None,
                max_duration_seconds: None,
                min_occurrences: None,
                description: None,
                is_enabled: true,
                created_at: None,
                ..Default::default()
            },
        ];

        let (warnings, conflict_warnings) = validate_rule_consistency(&rules);
        assert_eq!(warnings.len(), 1);
        assert_eq!(conflict_warnings.len(), 1);
        assert!(warnings[0].contains("Mandatory"));
        assert_eq!(conflict_warnings[0].r#type, ConflictWarningType::MandatoryVsForbidden);

        // Evaluation still executes without panicking
        let events = vec![make_event("C1", "Review", "2026-09-01 10:00:00")];
        let res = evaluate_conformance(&events, &rules);
        assert_eq!(res.warnings.len(), 1);
        assert_eq!(res.total_cases, 1);
        assert_eq!(res.total_violations, 1); // violates Forbidden, satisfies Mandatory
    }

    #[test]
    fn test_macro_and_micro_fitness_harmonization() {
        let events = vec![
            make_event("C1", "A", "2026-09-01 10:00:00"),
            make_event("C1", "B", "2026-09-01 10:30:00"), // 0 violations
            make_event("C2", "A", "2026-09-01 10:00:00"), // 1 violation
            make_event("C3", "C", "2026-09-01 10:00:00"), // 1 violation
        ];
        let rule = ConformanceRule {
            id: "R1".to_string(),
            name: "B Mandatory".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("B".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 3);
        assert_eq!(res.total_violations, 2);

        // Average of case fitnesses:
        let avg_case_fitness: f64 = res.case_audit_records.iter().map(|c| c.fitness).sum::<f64>() / 3.0;
        let diff = (avg_case_fitness - res.overall_fitness).abs();
        assert!(diff < 1e-9, "Average case fitness must equal overall fitness");
    }

    #[test]
    fn test_disabled_rules_are_ignored() {
        let events = vec![make_event("C1", "Apply", "2026-09-01 10:00:00")];
        let rule = ConformanceRule {
            id: "R_DISABLED".to_string(),
            name: "Disabled Rule".to_string(),
            rule_type: RuleType::Forbidden,
            activity_a: Some("Apply".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: false,
            created_at: None,
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.active_rules_count, 0);
        assert_eq!(res.total_violations, 0);
        assert_eq!(res.overall_fitness, 1.0);
    }

    #[test]
    fn test_max_repetitions_rule() {
        let events = vec![
            make_event("C1", "Submit", "2026-09-01 10:00:00"),
            make_event("C1", "Review", "2026-09-01 10:10:00"),
            make_event("C1", "Review", "2026-09-01 10:20:00"),
            make_event("C1", "Approve", "2026-09-01 10:30:00"),
            make_event("C2", "Submit", "2026-09-01 10:00:00"),
            make_event("C2", "Review", "2026-09-01 10:10:00"),
            make_event("C2", "Review", "2026-09-01 10:20:00"),
            make_event("C2", "Review", "2026-09-01 10:30:00"),
            make_event("C2", "Approve", "2026-09-01 10:40:00"),
        ];
        let rule = ConformanceRule {
            id: "R_MAX_REP".to_string(),
            name: "Review <= 2x".to_string(),
            rule_type: RuleType::MaxRepetitions,
            activity_a: Some("Review".to_string()),
            max_occurrences: Some(2),
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 2);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 1);
        assert_eq!(res.total_violations, 1);

        let c2 = res.case_audit_records.iter().find(|c| c.case_id == "C2").unwrap();
        assert!(!c2.is_compliant);
        assert_eq!(c2.violations.len(), 1);
        assert_eq!(c2.violations[0].rule_type, RuleType::MaxRepetitions);
        assert_eq!(c2.violations[0].actual_duration_seconds, Some(3.0));
        assert_eq!(c2.violations[0].max_duration_seconds, Some(2.0));
    }

    fn make_event_with_res(case_id: &str, activity: &str, time_str: &str, resource: &str) -> EventRecord {
        let timestamp = chrono::NaiveDateTime::parse_from_str(time_str, "%Y-%m-%d %H:%M:%S")
            .unwrap_or_else(|_| panic!("Failed to parse test timestamp: {}", time_str));
        EventRecord {
            case_id: case_id.to_string(),
            activity: activity.to_string(),
            timestamp,
            resource: Some(resource.to_string()),
            attributes: HashMap::new(),
        }
    }

    #[test]
    fn test_max_activity_occurrences_rule() {
        let events = vec![
            make_event_with_res("C1", "Submit", "2026-09-01 10:00:00", "Alice"),
            make_event_with_res("C1", "Review", "2026-09-01 10:10:00", "Bob"),
            make_event_with_res("C1", "Approve", "2026-09-01 10:20:00", "Charlie"),
            make_event_with_res("C2", "Submit", "2026-09-01 10:00:00", "Alice"),
            make_event_with_res("C2", "Review", "2026-09-01 10:10:00", "Bob"),
            make_event_with_res("C2", "Review", "2026-09-01 10:20:00", "Bob"),
            make_event_with_res("C2", "Review", "2026-09-01 10:30:00", "Bob"),
            make_event_with_res("C2", "Approve", "2026-09-01 10:40:00", "Charlie"),
        ];
        let rule = ConformanceRule {
            id: "R_OCCUR".to_string(),
            name: "Max Review 2x".to_string(),
            rule_type: RuleType::MaxActivityOccurrences,
            activity_a: Some("Review".to_string()),
            max_occurrences: Some(2),
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.total_cases, 2);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 1);
        let c2 = res.case_audit_records.iter().find(|c| c.case_id == "C2").unwrap();
        assert!(!c2.is_compliant);
        assert_eq!(c2.violations.len(), 1);
        assert_eq!(c2.violations[0].resource.as_deref(), Some("Bob"));
    }

    #[test]
    fn test_max_transition_repeats_rule() {
        let events = vec![
            make_event_with_res("C1", "Review", "2026-09-01 10:00:00", "Bob"),
            make_event_with_res("C1", "Review", "2026-09-01 10:10:00", "Bob"), // 1 repeat
            make_event_with_res("C1", "Review", "2026-09-01 10:20:00", "Bob"), // 2 repeats (exceeds limit 1)
        ];
        let rule = ConformanceRule {
            id: "R_LOOP".to_string(),
            name: "Review->Review <= 1x".to_string(),
            rule_type: RuleType::MaxTransitionRepeats,
            activity_a: Some("Review".to_string()),
            activity_b: Some("Review".to_string()),
            max_occurrences: Some(1),
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.compliant_cases, 0);
        assert_eq!(res.total_violations, 1);
        let c1 = &res.case_audit_records[0];
        assert_eq!(c1.violations[0].rule_type, RuleType::MaxTransitionRepeats);
        assert_eq!(c1.violations[0].resource.as_deref(), Some("Bob"));
    }

    #[test]
    fn test_forbidden_transition_rule() {
        let events = vec![
            make_event_with_res("C1", "Submit", "2026-09-01 10:00:00", "Alice"),
            make_event_with_res("C1", "Approve", "2026-09-01 10:10:00", "Charlie"), // Bypass Review -> Forbidden
        ];
        let rule = ConformanceRule {
            id: "R_FORB_TRANS".to_string(),
            name: "No Direct Submit->Approve".to_string(),
            rule_type: RuleType::ForbiddenTransition,
            activity_a: Some("Submit".to_string()),
            activity_b: Some("Approve".to_string()),
            ..Default::default()
        };

        let res = evaluate_conformance(&events, &[rule]);
        assert_eq!(res.compliant_cases, 0);
        assert_eq!(res.total_violations, 1);
        assert_eq!(res.case_audit_records[0].violations[0].severity, ViolationSeverity::Critical);
        assert_eq!(res.case_audit_records[0].violations[0].resource.as_deref(), Some("Charlie"));
    }

    #[test]
    fn test_resource_attribution_and_case_record() {
        let events = vec![
            make_event_with_res("C1", "Submit", "2026-09-01 10:00:00", "Alice"),
            make_event_with_res("C1", "Review", "2026-09-01 10:10:00", "Bob"),
            make_event_with_res("C1", "Review", "2026-09-01 10:20:00", "Bob"),
            make_event_with_res("C1", "Approve", "2026-09-01 10:30:00", "Alice"),
        ];
        let res = evaluate_conformance(&events, &[]);
        let c1 = &res.case_audit_records[0];
        assert_eq!(c1.involved_resources, Some(vec!["Alice".to_string(), "Bob".to_string()]));
        // Alice and Bob both have 2 events. Tie-breaking sorts descending by count then ascending by name
        assert!(c1.primary_resource.is_some());
    }

    #[test]
    fn test_whitelisted_exceptions_filtering() {
        let events = vec![
            make_event_with_res("C1", "Submit", "2026-09-01 10:00:00", "Alice"),
            make_event_with_res("C1", "Approve", "2026-09-01 10:10:00", "Charlie"),
            make_event_with_res("C2", "Submit", "2026-09-01 10:00:00", "Alice"),
            make_event_with_res("C2", "Approve", "2026-09-01 10:10:00", "Charlie"),
        ];
        let rule = ConformanceRule {
            id: "R_FORB".to_string(),
            name: "Forbidden Bypass".to_string(),
            rule_type: RuleType::ForbiddenTransition,
            activity_a: Some("Submit".to_string()),
            activity_b: Some("Approve".to_string()),
            ..Default::default()
        };

        // Whitelist case C1
        let whitelist = vec![
            WhitelistedException {
                id: "WL1".to_string(),
                r#type: "case".to_string(),
                case_id: Some("C1".to_string()),
                rule_id: None,
                source_activity: None,
                target_activity: None,
                reason: "Emergency fast-track waiver".to_string(),
                approved_by: "Risk Officer".to_string(),
                approved_at: "2026-09-01 11:00:00".to_string(),
            }
        ];

        let res = evaluate_conformance_with_whitelist(&events, &[rule], Some(&whitelist));
        // C1 should be compliant because it is whitelisted!
        let c1 = res.case_audit_records.iter().find(|c| c.case_id == "C1").unwrap();
        assert!(c1.is_compliant);
        assert!(c1.is_whitelisted);
        assert_eq!(c1.fitness, 1.0);
        assert_eq!(c1.whitelist_reason.as_deref(), Some("Emergency fast-track waiver"));
        assert_eq!(c1.violations.len(), 1); // Full forensic violations preserved

        // C2 should still be non-compliant
        let c2 = res.case_audit_records.iter().find(|c| c.case_id == "C2").unwrap();
        assert!(!c2.is_compliant);
        assert!(!c2.is_whitelisted);
        assert_eq!(c2.fitness, 0.0);

        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.non_compliant_cases, 1);
        assert_eq!(res.total_violations, 1);
        assert_eq!(res.overall_fitness, 0.5);
    }
}
