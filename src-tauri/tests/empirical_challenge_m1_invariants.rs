use app_lib::process_mining::*;
use chrono::NaiveDateTime;
use std::collections::HashSet;

/// Challenge 1: Rust Slicing Case Integrity (No Partial Cases Retained)
#[test]
fn test_rust_empirical_case_integrity() {
    let mut events = Vec::new();
    let base_t = 1760000000i64;

    // 10 cases with varying trace lengths (2 to 7 events)
    let case_specs: Vec<(&str, Vec<&str>)> = vec![
        ("CASE_01", vec!["Submit", "Verify", "Approve", "Disburse"]),
        ("CASE_02", vec!["Submit", "Verify", "Reject"]),
        ("CASE_03", vec!["Submit", "Assess", "Audit", "Review", "Approve", "Disburse"]),
        ("CASE_04", vec!["Submit", "Reject"]),
        ("CASE_05", vec!["Submit", "Assess", "Review", "Approve", "Disburse"]),
        ("CASE_06", vec!["Submit", "Verify", "Audit", "Disburse"]),
        ("CASE_07", vec!["Submit", "FastTrack", "Disburse"]),
        ("CASE_08", vec!["Submit", "Verify", "Assess", "Audit", "Review", "Disburse"]),
        ("CASE_09", vec!["Submit", "Assess", "Disburse"]),
        ("CASE_10", vec!["Submit", "Verify", "Review", "Cancel"]),
    ];

    for (c_idx, (case_id, acts)) in case_specs.iter().enumerate() {
        for (s_idx, act) in acts.iter().enumerate() {
            let epoch = base_t + (c_idx as i64) * 3600 + (s_idx as i64) * 600;
            let dt = chrono::DateTime::from_timestamp(epoch, 0).unwrap().naive_utc();
            events.push(EventRecord {
                case_id: case_id.to_string(),
                activity: act.to_string(),
                timestamp: dt,
                resource: Some(format!("Worker_{}", c_idx % 3)),
                ..Default::default()
            });
        }
    }

    // Scenarios
    let scenarios = vec![
        FilterCriteria {
            mandatory_activities: Some(vec!["Audit".to_string()]),
            ..Default::default()
        },
        FilterCriteria {
            excluded_activities: Some(vec!["Reject".to_string()]),
            ..Default::default()
        },
        FilterCriteria {
            start_activities: Some(vec!["Submit".to_string()]),
            end_activities: Some(vec!["Disburse".to_string()]),
            ..Default::default()
        },
        FilterCriteria {
            min_duration_seconds: Some(1500.0),
            max_duration_seconds: Some(3000.0),
            ..Default::default()
        },
        FilterCriteria {
            case_ids: Some(vec!["CASE_03".to_string(), "CASE_07".to_string()]),
            ..Default::default()
        },
    ];

    for criteria in scenarios {
        let sliced = slice_event_log(&events, &criteria);
        let retained_case_ids: HashSet<String> = sliced.iter().map(|e| e.case_id.clone()).collect();

        for case_id in &retained_case_ids {
            let orig_case_events: Vec<&EventRecord> = events.iter().filter(|e| &e.case_id == case_id).collect();
            let sliced_case_events: Vec<&EventRecord> = sliced.iter().filter(|e| &e.case_id == case_id).collect();

            // Invariant 1: Event count for retained case must be identical
            assert_eq!(
                sliced_case_events.len(),
                orig_case_events.len(),
                "Case {} had partial events dropped: {} vs {}",
                case_id,
                sliced_case_events.len(),
                orig_case_events.len()
            );

            // Invariant 2: Event sequence must match verbatim
            for i in 0..sliced_case_events.len() {
                assert_eq!(sliced_case_events[i].activity, orig_case_events[i].activity);
                assert_eq!(sliced_case_events[i].timestamp, orig_case_events[i].timestamp);
            }
        }
    }
}

/// Challenge 2: Compound Predicate Correctness (Strict AND Semantics)
#[test]
fn test_rust_empirical_compound_predicate_strict_and() {
    let mut events = Vec::new();

    let mut add_case = |id: &str, start_act: &str, mid_acts: &[&str], end_act: &str, start_epoch: i64, dur_secs: i64| {
        let total_steps = 2 + mid_acts.len();
        let step_interval = dur_secs / (total_steps as i64 - 1);

        let dt_start = chrono::DateTime::from_timestamp(start_epoch, 0).unwrap().naive_utc();
        events.push(EventRecord {
            case_id: id.to_string(),
            activity: start_act.to_string(),
            timestamp: dt_start,
            resource: None,
            ..Default::default()
        });

        for (i, act) in mid_acts.iter().enumerate() {
            let step_epoch = start_epoch + (i as i64 + 1) * step_interval;
            let dt = chrono::DateTime::from_timestamp(step_epoch, 0).unwrap().naive_utc();
            events.push(EventRecord {
                case_id: id.to_string(),
                activity: act.to_string(),
                timestamp: dt,
                resource: None,
                ..Default::default()
            });
        }

        let dt_end = chrono::DateTime::from_timestamp(start_epoch + dur_secs, 0).unwrap().naive_utc();
        events.push(EventRecord {
            case_id: id.to_string(),
            activity: end_act.to_string(),
            timestamp: dt_end,
            resource: None,
            ..Default::default()
        });
    };

    // C1: Matches ALL conditions
    add_case("C1", "Portal", &["RiskAnalysis", "Approval"], "Disburse", 1760002000, 3600);
    // C2: Violates Time Range (epoch=1759000000 < 1760000000)
    add_case("C2", "Portal", &["RiskAnalysis", "Approval"], "Disburse", 1759000000, 3600);
    // C3: Violates Time Range (epoch=1760050000 > 1760010000)
    add_case("C3", "Portal", &["RiskAnalysis", "Approval"], "Disburse", 1760050000, 3600);
    // C4: Violates Mandatory Activity (lacks RiskAnalysis)
    add_case("C4", "Portal", &["StandardCheck", "Approval"], "Disburse", 1760002000, 3600);
    // C5: Violates Excluded Activity (contains Escalate)
    add_case("C5", "Portal", &["RiskAnalysis", "Escalate", "Approval"], "Disburse", 1760002000, 3600);
    // C6: Violates Start Activity (starts with BranchWalkIn)
    add_case("C6", "BranchWalkIn", &["RiskAnalysis", "Approval"], "Disburse", 1760002000, 3600);
    // C7: Violates End Activity (ends with Abort)
    add_case("C7", "Portal", &["RiskAnalysis", "Approval"], "Abort", 1760002000, 3600);
    // C8: Violates Min Duration (duration=900s < 1800s)
    add_case("C8", "Portal", &["RiskAnalysis", "Approval"], "Disburse", 1760002000, 900);
    // C9: Violates Max Duration (duration=10800s > 7200s)
    add_case("C9", "Portal", &["RiskAnalysis", "Approval"], "Disburse", 1760002000, 10800);

    let criteria = FilterCriteria {
        start_activities: Some(vec!["Portal".to_string()]),
        end_activities: Some(vec!["Disburse".to_string()]),
        mandatory_activities: Some(vec!["RiskAnalysis".to_string()]),
        excluded_activities: Some(vec!["Escalate".to_string()]),
        date_range: Some([1760000000, 1760010000]),
        min_duration_seconds: Some(1800.0),
        max_duration_seconds: Some(7200.0),
        ..Default::default()
    };

    let sliced = slice_event_log(&events, &criteria);
    let retained_ids: HashSet<String> = sliced.iter().map(|e| e.case_id.clone()).collect();

    assert_eq!(retained_ids.len(), 1, "Expected exactly 1 retained case");
    assert!(retained_ids.contains("C1"), "Expected retained case to be C1");
}

/// Challenge 3: Empty Result Safety (Zero-Crash Boundary)
#[test]
fn test_rust_empirical_empty_result_safety() {
    let empty_events: Vec<EventRecord> = Vec::new();
    let res = build_process_model_extended(&empty_events, 1.0, 1.0, None, true).expect("build model empty");

    assert_eq!(res.summary.total_cases, 0);
    assert_eq!(res.summary.total_events, 0);
    assert_eq!(res.summary.total_activities, 0);
    assert_eq!(res.summary.total_variants, 0);
    assert!(res.nodes.is_empty());
    assert!(res.edges.is_empty());
    assert!(res.variants.is_empty());
    assert!(res.edge_details.as_ref().map_or(true, |v| v.is_empty()));
    assert!(res.node_details.as_ref().map_or(true, |v| v.is_empty()));
}

/// Challenge 4: Outlier Resilience of Bottleneck Detection (Median vs Mean Skew)
#[test]
fn test_rust_empirical_outlier_resilience() {
    let mut events = Vec::new();
    let base_epoch = 1760000000i64;

    for c in 1..=40 {
        let case_id = format!("CASE_{:02}", c);
        let start_t = base_epoch + (c as i64) * 3600;

        let dt1 = chrono::DateTime::from_timestamp(start_t, 0).unwrap().naive_utc();
        events.push(EventRecord {
            case_id: case_id.clone(),
            activity: "Intake".to_string(),
            timestamp: dt1,
            resource: Some("Worker_A".to_string()),
            ..Default::default()
        });

        let dt2 = chrono::DateTime::from_timestamp(start_t + 1200, 0).unwrap().naive_utc();
        events.push(EventRecord {
            case_id: case_id.clone(),
            activity: "Review".to_string(),
            timestamp: dt2,
            resource: Some("Worker_B".to_string()),
            ..Default::default()
        });

        let delta = if c == 40 { 2592000 } else { 3600 };
        let dt3 = chrono::DateTime::from_timestamp(start_t + 1200 + delta, 0).unwrap().naive_utc();
        events.push(EventRecord {
            case_id: case_id.clone(),
            activity: "Verification".to_string(),
            timestamp: dt3,
            resource: Some("Worker_C".to_string()),
            ..Default::default()
        });

        let dt4 = chrono::DateTime::from_timestamp(start_t + 1200 + delta + 7200, 0).unwrap().naive_utc();
        events.push(EventRecord {
            case_id: case_id.clone(),
            activity: "Completion".to_string(),
            timestamp: dt4,
            resource: Some("Worker_D".to_string()),
            ..Default::default()
        });
    }

    let model = build_process_model_extended(&events, 1.0, 1.0, None, true).expect("build model");

    let edge_rv = model.edges.iter().find(|e| e.id == "Review->Verification").expect("Review->Verification edge");
    let edge_vc = model.edges.iter().find(|e| e.id == "Verification->Completion").expect("Verification->Completion edge");

    // Verification->Completion median must be exactly 7200.0s
    assert_eq!(edge_vc.median_duration_seconds, 7200.0);

    // Median Duration must be exactly 3600.0s (0.0% distortion)
    assert_eq!(edge_rv.median_duration_seconds, 3600.0);

    // Mean Duration must be severely skewed by outlier case 40: (39*3600 + 2592000) / 40 = 68310.0s
    assert!((edge_rv.mean_duration_seconds - 68310.0).abs() < 1e-4);

    // Detail metrics check
    let details = model.edge_details.as_ref().expect("edge details");
    let detail_rv = details.iter().find(|d| d.id == "Review->Verification").expect("detail RV");
    let detail_vc = details.iter().find(|d| d.id == "Verification->Completion").expect("detail VC");

    // True operational bottleneck is Verification->Completion (7200s median vs 3600s median)
    assert_eq!(detail_vc.severity, "bottleneck");
    assert_eq!(detail_rv.severity, "moderate");

    // Top slow case captures Case 40
    assert!(detail_rv.cases.iter().any(|c| c.case_id == "CASE_40" && c.duration_seconds == 2592000.0));
}

/// Challenge 5: Rust Non-Finite Slider Sanitization
#[test]
fn test_rust_empirical_non_finite_sliders() {
    let mut events = Vec::new();
    let dt = NaiveDateTime::parse_from_str("2026-09-01 08:00:00", "%Y-%m-%d %H:%M:%S").unwrap();
    events.push(EventRecord { case_id: "C1".to_string(), activity: "A".to_string(), timestamp: dt, resource: None, ..Default::default() });
    events.push(EventRecord { case_id: "C1".to_string(), activity: "B".to_string(), timestamp: dt, resource: None, ..Default::default() });

    let adversarial_configs = vec![
        (f64::NAN, 1.0),
        (1.0, f64::NAN),
        (f64::NAN, f64::NAN),
        (f64::INFINITY, 1.0),
        (1.0, f64::INFINITY),
        (f64::NEG_INFINITY, 1.0),
        (1.0, f64::NEG_INFINITY),
        (-999.0, 999.0),
    ];

    for (act, path) in adversarial_configs {
        let m = build_process_model_extended(&events, act, path, None, true).expect("should not panic");
        assert!(!m.nodes.is_empty(), "Nodes should not be empty");
        assert!(!m.edges.is_empty(), "Edges should not be empty");
        for n in &m.nodes {
            assert!(n.absolute_frequency > 0);
        }
    }
}
