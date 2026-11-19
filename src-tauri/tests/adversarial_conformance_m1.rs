use app_lib::conformance::*;
use app_lib::process_mining::EventRecord;
use chrono::NaiveDateTime;

fn make_dt(s: &str) -> NaiveDateTime {
    NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S")
        .unwrap_or_else(|_| panic!("Failed to parse datetime: {}", s))
}

fn make_event(case_id: &str, activity: &str, dt_str: &str) -> EventRecord {
    EventRecord {
        case_id: case_id.to_string(),
        activity: activity.to_string(),
        timestamp: make_dt(dt_str),
        resource: None,
        ..Default::default()
    }
}

/// 1. Zero rules configured (must yield 1.0 fitness, 0 violations, no crash)
#[test]
fn test_adversarial_zero_rules_configured() {
    let events = vec![
        make_event("C1", "Register", "2026-09-01 08:00:00"),
        make_event("C1", "Audit", "2026-09-01 08:10:00"),
        make_event("C2", "Register", "2026-09-01 08:00:00"),
    ];
    let rules: Vec<ConformanceRule> = Vec::new();

    let res = evaluate_conformance(&events, &rules);

    assert_eq!(res.overall_fitness, 1.0);
    assert_eq!(res.overall_fitness_score, 100.0);
    assert_eq!(res.total_cases, 2);
    assert_eq!(res.compliant_cases, 2);
    assert_eq!(res.non_compliant_cases, 0);
    assert_eq!(res.active_rules_count, 0);
    assert_eq!(res.total_violations, 0);
    assert!(res.rule_results.is_empty());
    assert_eq!(res.case_audit_records.len(), 2);
    for r in &res.case_audit_records {
        assert!(r.is_compliant);
        assert_eq!(r.fitness, 1.0);
        assert_eq!(r.total_violations, 0);
        assert!(r.violations.is_empty());
    }
}

/// 2. Empty event log / 0 cases (must yield 1.0 fitness, no divide-by-zero)
#[test]
fn test_adversarial_empty_event_log_zero_cases() {
    let empty_events: Vec<EventRecord> = Vec::new();
    let rules = vec![
        ConformanceRule {
            id: "r1".to_string(),
            name: "Directly Follows".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("A".to_string()),
            activity_b: Some("B".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r2".to_string(),
            name: "Mandatory A".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("A".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r3".to_string(),
            name: "Forbidden X".to_string(),
            rule_type: RuleType::Forbidden,
            activity_a: Some("X".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r4".to_string(),
            name: "Eventually Follows".to_string(),
            rule_type: RuleType::EventuallyFollows,
            activity_a: Some("A".to_string()),
            activity_b: Some("B".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r5".to_string(),
            name: "SLA Max".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: None,
            activity_b: None,
            max_duration_seconds: Some(3600.0),
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];

    let res = evaluate_conformance(&empty_events, &rules);

    assert_eq!(res.overall_fitness, 1.0);
    assert_eq!(res.overall_fitness_score, 100.0);
    assert_eq!(res.total_cases, 0);
    assert_eq!(res.compliant_cases, 0);
    assert_eq!(res.non_compliant_cases, 0);
    assert_eq!(res.active_rules_count, 5);
    assert_eq!(res.total_violations, 0);
    assert!(res.case_audit_records.is_empty());
    assert_eq!(res.rule_results.len(), 5);
    for r in &res.rule_results {
        assert_eq!(r.compliant_cases, 0);
        assert_eq!(r.non_compliant_cases, 0);
        assert_eq!(r.compliance_rate, 1.0);
        assert_eq!(r.compliance_percentage, 100.0);
        assert_eq!(r.total_violations, 0);
    }
}

/// 3. Single-event traces (N = 1) across all 5 rule types
#[test]
fn test_adversarial_single_event_trace_all_5_rules() {
    let events = vec![make_event("C1", "Start", "2026-09-01 08:00:00")];

    // Rule 1: Directly Follows Start -> Next (Terminal step violation)
    let r_df = ConformanceRule {
        id: "r_df".to_string(),
        name: "Start to Next".to_string(),
        rule_type: RuleType::DirectlyFollows,
        activity_a: Some("Start".to_string()),
        activity_b: Some("Next".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_df = evaluate_conformance(&events, &[r_df]);
    assert_eq!(res_df.total_cases, 1);
    assert_eq!(res_df.compliant_cases, 0);
    assert_eq!(res_df.total_violations, 1);
    assert_eq!(res_df.overall_fitness, 0.0);
    assert!(res_df.case_audit_records[0].violations[0].description.contains("terminal step 1"));

    // Rule 2: Eventually Follows Start -> Finish (Forward expectation violation)
    let r_ef = ConformanceRule {
        id: "r_ef".to_string(),
        name: "Start to Finish".to_string(),
        rule_type: RuleType::EventuallyFollows,
        activity_a: Some("Start".to_string()),
        activity_b: Some("Finish".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_ef = evaluate_conformance(&events, &[r_ef]);
    assert_eq!(res_ef.total_violations, 1);
    assert_eq!(res_ef.overall_fitness, 0.0);

    // Rule 3: Mandatory Start (Satisfied by N=1 trace)
    let r_mand = ConformanceRule {
        id: "r_mand".to_string(),
        name: "Mandatory Start".to_string(),
        rule_type: RuleType::Mandatory,
        activity_a: Some("Start".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: Some(1),
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_mand = evaluate_conformance(&events, &[r_mand]);
    assert_eq!(res_mand.compliant_cases, 1);
    assert_eq!(res_mand.total_violations, 0);
    assert_eq!(res_mand.overall_fitness, 1.0);

    // Rule 4: Forbidden Start (Violated by N=1 trace)
    let r_forb = ConformanceRule {
        id: "r_forb".to_string(),
        name: "Forbidden Start".to_string(),
        rule_type: RuleType::Forbidden,
        activity_a: Some("Start".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_forb = evaluate_conformance(&events, &[r_forb]);
    assert_eq!(res_forb.compliant_cases, 0);
    assert_eq!(res_forb.total_violations, 1);
    assert_eq!(res_forb.overall_fitness, 0.0);

    // Rule 5: SLA Case Lead Time (0s <= 3600s, Compliant)
    let r_sla = ConformanceRule {
        id: "r_sla".to_string(),
        name: "SLA Lead Time".to_string(),
        rule_type: RuleType::SlaMaxDuration,
        activity_a: None,
        activity_b: None,
        max_duration_seconds: Some(3600.0),
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_sla = evaluate_conformance(&events, &[r_sla]);
    assert_eq!(res_sla.compliant_cases, 1);
    assert_eq!(res_sla.total_violations, 0);
    assert_eq!(res_sla.overall_fitness, 1.0);
}

/// 4. Extreme violations where violations exceed assertions (must clamp strictly to 0.0, never negative)
#[test]
fn test_adversarial_extreme_violations_clamped_strictly_to_zero() {
    let mut events = Vec::new();
    for i in 0..50 {
        let ts = format!("2026-09-01 08:{:02}:00", i);
        events.push(make_event("C1", "FraudBypass", &ts));
    }

    let rule = ConformanceRule {
        id: "r_forbid".to_string(),
        name: "No Fraud Bypass".to_string(),
        rule_type: RuleType::Forbidden,
        activity_a: Some("FraudBypass".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };

    let res = evaluate_conformance(&events, &[rule]);

    assert_eq!(res.total_cases, 1);
    assert_eq!(res.total_violations, 50);
    // 1 case * 1 rule = 1 assertion. 50 violations > 1 assertion.
    assert_eq!(res.overall_fitness, 0.0, "Must clamp strictly to 0.0");
    assert_eq!(res.overall_fitness_score, 0.0);
    assert_eq!(res.case_audit_records[0].fitness, 0.0);
    assert_eq!(res.case_audit_records[0].fitness_score, 0.0);
    assert!(!res.case_audit_records[0].is_compliant);
}

/// 5. Boundary conditions for all 5 rule types
#[test]
fn test_adversarial_boundary_conditions_all_5_rules() {
    // 5.1 Cyclic loop with eventual follows
    let loop_events = vec![
        make_event("C_LOOP", "A", "2026-09-01 08:00:00"),
        make_event("C_LOOP", "B", "2026-09-01 08:05:00"),
        make_event("C_LOOP", "A", "2026-09-01 08:10:00"),
        make_event("C_LOOP", "B", "2026-09-01 08:15:00"),
    ];
    let r_df_ab = ConformanceRule {
        id: "r_df_ab".to_string(),
        name: "A directly to B".to_string(),
        rule_type: RuleType::DirectlyFollows,
        activity_a: Some("A".to_string()),
        activity_b: Some("B".to_string()),
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_loop = evaluate_conformance(&loop_events, &[r_df_ab]);
    assert_eq!(res_loop.total_violations, 0);
    assert_eq!(res_loop.overall_fitness, 1.0);

    // 5.2 Simultaneous events (dt = 0s)
    let sim_events = vec![
        make_event("C_SIM", "A", "2026-09-01 08:00:00"),
        make_event("C_SIM", "B", "2026-09-01 08:00:00"), // exactly 0.0s delta
    ];
    let r_sla = ConformanceRule {
        id: "r_sla".to_string(),
        name: "A to B under 60s".to_string(),
        rule_type: RuleType::SlaMaxDuration,
        activity_a: Some("A".to_string()),
        activity_b: Some("B".to_string()),
        max_duration_seconds: Some(60.0),
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_sim = evaluate_conformance(&sim_events, &[r_sla]);
    assert_eq!(res_sim.total_violations, 0);
    assert_eq!(res_sim.overall_fitness, 1.0);

    // 5.3 SLA exactly at boundary (diff == max_dur)
    let bound_events = vec![
        make_event("C_BOUND", "A", "2026-09-01 08:00:00"),
        make_event("C_BOUND", "B", "2026-09-01 09:00:00"), // exactly 3600s
    ];
    let r_sla_3600 = ConformanceRule {
        id: "r_sla_3600".to_string(),
        name: "A to B <= 1h".to_string(),
        rule_type: RuleType::SlaMaxDuration,
        activity_a: Some("A".to_string()),
        activity_b: Some("B".to_string()),
        max_duration_seconds: Some(3600.0),
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_bound = evaluate_conformance(&bound_events, &[r_sla_3600.clone()]);
    assert_eq!(res_bound.total_violations, 0, "diff == max_dur must not violate (<= limit)");
    assert_eq!(res_bound.overall_fitness, 1.0);

    // 5.4 Barely over boundary (diff == 3601s)
    let over_events = vec![
        make_event("C_OVER", "A", "2026-09-01 08:00:00"),
        make_event("C_OVER", "B", "2026-09-01 09:00:01"), // 3601s > 3600s
    ];
    let res_over = evaluate_conformance(&over_events, &[r_sla_3600.clone()]);
    assert_eq!(res_over.total_violations, 1);
    assert_eq!(res_over.overall_fitness, 0.0);

    // 5.5 High minOccurrences on Mandatory
    let mand_events = vec![
        make_event("C_MAND", "Sign", "2026-09-01 08:00:00"),
        make_event("C_MAND", "Sign", "2026-09-01 08:10:00"),
    ];
    let r_mand3 = ConformanceRule {
        id: "r_mand3".to_string(),
        name: "Triple sign".to_string(),
        rule_type: RuleType::Mandatory,
        activity_a: Some("Sign".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: Some(3),
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let res_mand3 = evaluate_conformance(&mand_events, &[r_mand3]);
    assert_eq!(res_mand3.total_violations, 1);
    assert!(res_mand3.case_audit_records[0].violations[0].description.contains("found 2, expected >= 3"));
}

/// 6. Non-blocking Contradiction Validator Pairwise Symmetry
#[test]
fn test_adversarial_contradiction_validator_pairwise_symmetry() {
    let r1 = ConformanceRule {
        id: "r1".to_string(),
        name: "Mandatory Review".to_string(),
        rule_type: RuleType::Mandatory,
        activity_a: Some("Review".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };
    let r2 = ConformanceRule {
        id: "r2".to_string(),
        name: "Forbidden Review".to_string(),
        rule_type: RuleType::Forbidden,
        activity_a: Some("Review".to_string()),
        activity_b: None,
        max_duration_seconds: None,
        min_occurrences: None,
        description: None,
        is_enabled: true,
        created_at: None,
        ..Default::default()
    };

    // Forward order [r1, r2]
    let (warns1, conflicts1) = validate_rule_consistency(&[r1.clone(), r2.clone()]);
    assert_eq!(conflicts1.len(), 1);
    assert_eq!(conflicts1[0].r#type, ConflictWarningType::MandatoryVsForbidden);

    // Reversed order [r2, r1]
    let (warns2, conflicts2) = validate_rule_consistency(&[r2.clone(), r1.clone()]);
    assert_eq!(conflicts2.len(), 1);
    assert_eq!(conflicts2[0].r#type, ConflictWarningType::MandatoryVsForbidden);

    assert_eq!(warns1.len(), warns2.len());
}

/// 7. Dump adversarial test cases to JSON for direct verification with TypeScript engine
#[test]
fn test_dump_adversarial_conformance_cases() {
    let mut scenarios = std::collections::BTreeMap::new();

    // S1: Clean Slate (0 rules)
    let s1_events = vec![
        make_event("C1", "A", "2026-09-01 08:00:00"),
        make_event("C1", "B", "2026-09-01 08:10:00"),
        make_event("C2", "C", "2026-09-01 08:00:00"),
    ];
    let s1_rules: Vec<ConformanceRule> = vec![];
    scenarios.insert("S1_clean_slate", evaluate_conformance(&s1_events, &s1_rules));

    // S2: Empty log (0 cases)
    let s2_events: Vec<EventRecord> = vec![];
    let s2_rules = vec![
        ConformanceRule {
            id: "r1".to_string(),
            name: "Mandatory A".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("A".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];
    scenarios.insert("S2_empty_log", evaluate_conformance(&s2_events, &s2_rules));

    // S3: Single-event trace (N = 1)
    let s3_events = vec![make_event("C1", "A", "2026-09-01 08:00:00")];
    let s3_rules = vec![
        ConformanceRule {
            id: "r1".to_string(),
            name: "Directly A->B".to_string(),
            rule_type: RuleType::DirectlyFollows,
            activity_a: Some("A".to_string()),
            activity_b: Some("B".to_string()),
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r2".to_string(),
            name: "Mandatory A".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("A".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];
    scenarios.insert("S3_single_event", evaluate_conformance(&s3_events, &s3_rules));

    // S4: Extreme multi-violation clamping
    let mut s4_events = Vec::new();
    for i in 0..10 {
        s4_events.push(make_event("C1", "Bad", &format!("2026-09-01 08:{:02}:00", i)));
    }
    let s4_rules = vec![
        ConformanceRule {
            id: "r_forbid".to_string(),
            name: "Forbidden Bad".to_string(),
            rule_type: RuleType::Forbidden,
            activity_a: Some("Bad".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];
    scenarios.insert("S4_extreme_clamp", evaluate_conformance(&s4_events, &s4_rules));

    // S5: Complex multi-case mixed compliance
    let s5_events = vec![
        // C1: Fully compliant
        make_event("C1", "Start", "2026-09-01 08:00:00"),
        make_event("C1", "Assess", "2026-09-01 08:10:00"),
        make_event("C1", "Approve", "2026-09-01 08:30:00"),
        make_event("C1", "End", "2026-09-01 09:00:00"),
        // C2: Missing Assess (Mandatory violation), slow SLA
        make_event("C2", "Start", "2026-09-01 08:00:00"),
        make_event("C2", "Approve", "2026-09-01 12:00:00"), // 4h > 1h
        make_event("C2", "End", "2026-09-01 12:30:00"),
        // C3: Forbidden Bypass present
        make_event("C3", "Start", "2026-09-01 08:00:00"),
        make_event("C3", "Bypass", "2026-09-01 08:05:00"),
        make_event("C3", "End", "2026-09-01 08:30:00"),
    ];
    let s5_rules = vec![
        ConformanceRule {
            id: "r1".to_string(),
            name: "Mandatory Assess".to_string(),
            rule_type: RuleType::Mandatory,
            activity_a: Some("Assess".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r2".to_string(),
            name: "Forbidden Bypass".to_string(),
            rule_type: RuleType::Forbidden,
            activity_a: Some("Bypass".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
        ConformanceRule {
            id: "r3".to_string(),
            name: "Start to Approve <= 1h".to_string(),
            rule_type: RuleType::SlaMaxDuration,
            activity_a: Some("Start".to_string()),
            activity_b: Some("Approve".to_string()),
            max_duration_seconds: Some(3600.0),
            min_occurrences: None,
            description: None,
            is_enabled: true,
            created_at: None,
        ..Default::default()
        },
    ];
    scenarios.insert("S5_multi_case_mixed", evaluate_conformance(&s5_events, &s5_rules));

    let json = serde_json::to_string_pretty(&scenarios).expect("serialize scenarios");
    let out_path = std::path::Path::new("target").join("rust_adversarial_conformance_m1.json");
    std::fs::write(&out_path, json).expect("write output file");
    println!("DUMP_SUCCESS: Saved scenarios to {:?}", out_path);
}

