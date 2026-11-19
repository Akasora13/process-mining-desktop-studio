use app_lib::conformance::*;
use app_lib::process_mining::EventRecord;
use std::time::Instant;

fn make_event(case_id: &str, activity: &str, epoch_secs: i64) -> EventRecord {
    let dt = chrono::DateTime::from_timestamp(epoch_secs, 0)
        .expect("valid epoch")
        .naive_utc();
    EventRecord {
        case_id: case_id.to_string(),
        activity: activity.to_string(),
        timestamp: dt,
        ..Default::default()
    }
}

/// 1.1 Contradiction Stress: Mandatory vs Forbidden on same activity
#[test]
fn test_rust_contradiction_mandatory_vs_forbidden() {
    let rules = vec![
        ConformanceRule {
            id: "r_mand".to_string(),
            name: "Must Approve".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("Approve".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r_forb".to_string(),
            name: "Never Approve".to_string(),
            rule_type: RuleType::Forbidden,
            activity_a: Some("Approve".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];

    // Validator check
    let (warning_strings, conflict_warnings) = validate_rule_consistency(&rules);
    assert!(!warning_strings.is_empty(), "Must produce warning strings");
    assert!(!conflict_warnings.is_empty(), "Must produce structured conflict warnings");

    let mand_forb = conflict_warnings
        .iter()
        .find(|w| w.r#type == ConflictWarningType::MandatoryVsForbidden)
        .expect("Must detect MandatoryVsForbidden");
    assert_eq!(mand_forb.severity, ConflictSeverity::Critical);
    assert!(mand_forb.rule_ids.contains(&"r_mand".to_string()));
    assert!(mand_forb.rule_ids.contains(&"r_forb".to_string()));

    // Trace 1: Has Approve -> Mandatory passes, Forbidden fails
    let events1 = vec![
        make_event("C1", "Submit", 1760000000),
        make_event("C1", "Approve", 1760000600),
    ];
    let res1 = evaluate_conformance(&events1, &rules);
    assert_eq!(res1.total_cases, 1);
    assert_eq!(res1.compliant_cases, 0);
    assert_eq!(res1.total_violations, 1);
    assert!((res1.overall_fitness - 0.5).abs() < 1e-5);
    assert!(!res1.warnings.is_empty());

    // Trace 2: Missing Approve -> Mandatory fails, Forbidden passes
    let events2 = vec![
        make_event("C2", "Submit", 1760000000),
        make_event("C2", "Reject", 1760000600),
    ];
    let res2 = evaluate_conformance(&events2, &rules);
    assert_eq!(res2.compliant_cases, 0);
    assert_eq!(res2.total_violations, 1);
    assert!((res2.overall_fitness - 0.5).abs() < 1e-5);

    // Trace 3: Multiple Approves -> Mandatory passes, Forbidden fails twice
    let events3 = vec![
        make_event("C3", "Approve", 1760000000),
        make_event("C3", "Approve", 1760000300),
    ];
    let res3 = evaluate_conformance(&events3, &rules);
    assert_eq!(res3.total_violations, 2);
    assert_eq!(res3.overall_fitness, 0.0);

    // Trace 4: Empty log
    let res4 = evaluate_conformance(&[], &rules);
    assert_eq!(res4.total_cases, 0);
    assert_eq!(res4.overall_fitness, 1.0);
}

/// 1.2 Contradiction Stress: Directly Follows conflicting targets (A -> B and A -> C)
#[test]
fn test_rust_contradiction_conflicting_successors() {
    let rules = vec![
        ConformanceRule {
            id: "r_ab".to_string(),
            name: "A to B".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("Audit".to_string()),
            activity_b: Some("Pass".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r_ac".to_string(),
            name: "A to C".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("Audit".to_string()),
            activity_b: Some("Escalate".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];

    let (_, conflict_warnings) = validate_rule_consistency(&rules);
    let conf = conflict_warnings
        .iter()
        .find(|w| w.r#type == ConflictWarningType::ConflictingSuccessors)
        .expect("Must detect ConflictingSuccessors");
    assert_eq!(conf.severity, ConflictSeverity::Critical);

    // Case 1: Trace has Audit -> Pass
    let events_b = vec![
        make_event("C_Pass", "Audit", 1760000000),
        make_event("C_Pass", "Pass", 1760000300),
    ];
    let res_b = evaluate_conformance(&events_b, &rules);
    assert_eq!(res_b.compliant_cases, 0);
    assert_eq!(res_b.total_violations, 1);
    assert!((res_b.overall_fitness - 0.5).abs() < 1e-5);

    // Case 2: Trace has Audit -> Escalate
    let events_c = vec![
        make_event("C_Esc", "Audit", 1760000000),
        make_event("C_Esc", "Escalate", 1760000300),
    ];
    let res_c = evaluate_conformance(&events_c, &rules);
    assert_eq!(res_c.compliant_cases, 0);
    assert_eq!(res_c.total_violations, 1);
    assert!((res_c.overall_fitness - 0.5).abs() < 1e-5);
}

/// 1.3 Contradiction Stress: Mutual direct succession cycles (A -> B and B -> A)
#[test]
fn test_rust_contradiction_mutual_cycle() {
    let rules = vec![
        ConformanceRule {
            id: "r_ab".to_string(),
            name: "Ping to Pong".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("Ping".to_string()),
            activity_b: Some("Pong".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r_ba".to_string(),
            name: "Pong to Ping".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("Pong".to_string()),
            activity_b: Some("Ping".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];

    let (_, conflict_warnings) = validate_rule_consistency(&rules);
    let cycle = conflict_warnings
        .iter()
        .find(|w| w.r#type == ConflictWarningType::MutualCycle)
        .expect("Must detect MutualCycle");
    assert_eq!(cycle.severity, ConflictSeverity::Warning);

    // Finite trace [Ping, Pong]: Terminal Pong triggers Pong->Ping violation
    let events = vec![
        make_event("C1", "Ping", 1760000000),
        make_event("C1", "Pong", 1760000060),
    ];
    let res = evaluate_conformance(&events, &rules);
    assert_eq!(res.total_cases, 1);
    assert_eq!(res.compliant_cases, 0);
    assert_eq!(res.total_violations, 1);
    assert!((res.overall_fitness - 0.5).abs() < 1e-5);
}

/// 1.4 Contradiction Stress: Negative, zero, and non-finite SLA durations
#[test]
fn test_rust_contradiction_invalid_sla_parameters() {
    let rules = vec![
        ConformanceRule {
            id: "r_zero".to_string(),
            name: "Zero SLA".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: Some("A".to_string()),
            activity_b: Some("B".to_string()),
            max_duration_seconds: Some(0.0),
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r_neg".to_string(),
            name: "Negative SLA".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: Some("A".to_string()),
            activity_b: Some("B".to_string()),
            max_duration_seconds: Some(-10.0),
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r_nan".to_string(),
            name: "NaN SLA".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: Some("A".to_string()),
            activity_b: Some("B".to_string()),
            max_duration_seconds: Some(f64::NAN),
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];

    let (_, conflict_warnings) = validate_rule_consistency(&rules);
    let sla_warnings: Vec<_> = conflict_warnings
        .iter()
        .filter(|w| w.r#type == ConflictWarningType::InvalidSla)
        .collect();
    assert_eq!(sla_warnings.len(), 3, "Must flag all 3 invalid SLA rules");

    // Engine must not panic, must produce finite fitness in [0, 1]
    let events = vec![
        make_event("C1", "A", 1760000000),
        make_event("C1", "B", 1760000600),
    ];
    let res = evaluate_conformance(&events, &rules);
    assert!(res.overall_fitness.is_finite());
    assert!(res.overall_fitness >= 0.0 && res.overall_fitness <= 1.0);
    assert_eq!(res.total_cases, 1);
}

/// 2.1 Complex Topology: Massive cyclic loops (1,000 cycles = 2,000 events)
#[test]
fn test_rust_massive_cyclic_loops_linear_performance() {
    let mut loop_events = Vec::with_capacity(2000);
    let base_t = 1760000000i64;

    for i in 0..1000 {
        loop_events.push(make_event("LOOP_CASE", "Process", base_t + (i * 2) * 10));
        loop_events.push(make_event("LOOP_CASE", "Verify", base_t + (i * 2 + 1) * 10));
    }
    assert_eq!(loop_events.len(), 2000);

    let rule_df = ConformanceRule {
        id: "r_df".to_string(),
        name: "Process to Verify".to_string(),
        rule_type: RuleType::DirectlyFollows,
        activity_a: Some("Process".to_string()),
        activity_b: Some("Verify".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };

    let rule_sla_pass = ConformanceRule {
        id: "r_sla_pass".to_string(),
        name: "SLA 15s".to_string(),
        rule_type: RuleType::SlaMaxDuration,
        activity_a: Some("Process".to_string()),
        activity_b: Some("Verify".to_string()),
        max_duration_seconds: Some(15.0),
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };

    let start = Instant::now();
    let res = evaluate_conformance(&loop_events, &[rule_df, rule_sla_pass]);
    let elapsed = start.elapsed();

    assert_eq!(res.total_cases, 1);
    assert_eq!(res.compliant_cases, 1);
    assert_eq!(res.total_violations, 0);
    assert_eq!(res.overall_fitness, 1.0);
    assert!(elapsed.as_millis() < 50, "Evaluation of 2,000 events took {:?}", elapsed);

    // Now strict SLA (5s limit vs 10s actual) -> 1,000 SLA violations
    let rule_sla_fail = ConformanceRule {
        id: "r_sla_fail".to_string(),
        name: "SLA 5s".to_string(),
        rule_type: RuleType::SlaMaxDuration,
        activity_a: Some("Process".to_string()),
        activity_b: Some("Verify".to_string()),
        max_duration_seconds: Some(5.0),
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_fail = evaluate_conformance(&loop_events, &[rule_sla_fail]);
    assert_eq!(res_fail.total_violations, 1000);
    assert_eq!(res_fail.compliant_cases, 0);
    assert_eq!(res_fail.overall_fitness, 0.0);
}

/// 2.2 Complex Topology: Deep self-loops (500 consecutive identical activities)
#[test]
fn test_rust_deep_self_loops() {
    let mut self_events = Vec::with_capacity(500);
    let base_t = 1760000000i64;
    for i in 0..500 {
        self_events.push(make_event("SELF_CASE", "Rework", base_t + i));
    }

    // 1. Directly follows Rework -> Rework: 499 pass, terminal step 499 fails
    let rule_df_self = ConformanceRule {
        id: "r_self_df".to_string(),
        name: "Rework to Rework".to_string(),
        rule_type: RuleType::DirectlyFollows,
        activity_a: Some("Rework".to_string()),
        activity_b: Some("Rework".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_df = evaluate_conformance(&self_events, &[rule_df_self]);
    assert_eq!(res_df.total_violations, 1);
    assert_eq!(res_df.case_audit_records[0].violations[0].activity_index, Some(499));

    // 2. Mandatory Rework >= 500: passes
    let rule_mand_500 = ConformanceRule {
        id: "r_m500".to_string(),
        name: "Mandatory 500".to_string(),
        rule_type: RuleType::Mandatory,
        activity_a: Some("Rework".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: Some(500),
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_m500 = evaluate_conformance(&self_events, &[rule_mand_500]);
    assert_eq!(res_m500.compliant_cases, 1);
    assert_eq!(res_m500.total_violations, 0);

    // 3. Mandatory Rework >= 501: fails
    let rule_mand_501 = ConformanceRule {
        id: "r_m501".to_string(),
        name: "Mandatory 501".to_string(),
        rule_type: RuleType::Mandatory,
        activity_a: Some("Rework".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: Some(501),
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_m501 = evaluate_conformance(&self_events, &[rule_mand_501]);
    assert_eq!(res_m501.total_violations, 1);

    // 4. Forbidden Rework: 500 violations
    let rule_forb = ConformanceRule {
        id: "r_forb".to_string(),
        name: "No Rework".to_string(),
        rule_type: RuleType::Forbidden,
        activity_a: Some("Rework".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_forb = evaluate_conformance(&self_events, &[rule_forb]);
    assert_eq!(res_forb.total_violations, 500);
    assert_eq!(res_forb.overall_fitness, 0.0);
}

/// 2.3 Complex Topology: Unordered timestamps and simultaneous timestamps
#[test]
fn test_rust_unordered_and_simultaneous_timestamps() {
    // Unordered
    let scrambled_events = vec![
        make_event("C_Scramble", "Step4", 1760000090),
        make_event("C_Scramble", "Step2", 1760000030),
        make_event("C_Scramble", "Step5", 1760000120),
        make_event("C_Scramble", "Step1", 1760000000),
        make_event("C_Scramble", "Step3", 1760000060),
    ];
    let rule_12 = ConformanceRule {
        id: "r_12".to_string(),
        name: "Step1 to Step2".to_string(),
        rule_type: RuleType::DirectlyFollows,
        activity_a: Some("Step1".to_string()),
        activity_b: Some("Step2".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_scramble = evaluate_conformance(&scrambled_events, &[rule_12]);
    assert_eq!(res_scramble.compliant_cases, 1);
    assert_eq!(res_scramble.total_violations, 0);

    // Simultaneous timestamps (delta = 0s)
    let sim_events = vec![
        make_event("C_Sim", "Start", 1760000000),
        make_event("C_Sim", "Validate", 1760000000),
        make_event("C_Sim", "Finish", 1760000000),
    ];
    let rule_sim_df = ConformanceRule {
        id: "r_sim_df".to_string(),
        name: "Start to Validate".to_string(),
        rule_type: RuleType::DirectlyFollows,
        activity_a: Some("Start".to_string()),
        activity_b: Some("Validate".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let rule_sim_sla = ConformanceRule {
        id: "r_sim_sla".to_string(),
        name: "Start to Validate in 10s".to_string(),
        rule_type: RuleType::SlaMaxDuration,
        activity_a: Some("Start".to_string()),
        activity_b: Some("Validate".to_string()),
        max_duration_seconds: Some(10.0),
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_sim = evaluate_conformance(&sim_events, &[rule_sim_df, rule_sim_sla]);
    assert_eq!(res_sim.compliant_cases, 1);
    assert_eq!(res_sim.total_violations, 0);
    assert_eq!(res_sim.overall_fitness, 1.0);
    assert_eq!(res_sim.case_audit_records[0].duration_seconds, 0.0);
}

/// 3.1 Mathematical Harmonization and Clamping Under Massive Load
#[test]
fn test_rust_fitness_harmonization_and_extreme_clamping() {
    let mut extreme_events = Vec::with_capacity(5000);
    let base_t = 1760000000i64;
    for i in 0..5000 {
        extreme_events.push(make_event("C_EXTREME", "Breach", base_t + i));
    }

    let rule_forb = ConformanceRule {
        id: "r_forb".to_string(),
        name: "No Breach".to_string(),
        rule_type: RuleType::Forbidden,
        activity_a: Some("Breach".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };

    let res = evaluate_conformance(&extreme_events, &[rule_forb]);
    assert_eq!(res.total_violations, 5000);
    assert_eq!(res.overall_fitness, 0.0);
    assert_eq!(res.overall_fitness_score, 0.0);
    assert_eq!(res.case_audit_records[0].fitness, 0.0);
}
