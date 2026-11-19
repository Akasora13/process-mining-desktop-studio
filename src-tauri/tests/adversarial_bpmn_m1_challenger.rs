use app_lib::bpmn::*;
use app_lib::process_mining::EventRecord;
use chrono::NaiveDateTime;
use std::collections::HashSet;
use std::time::Instant;

fn make_dt(offset_secs: i64) -> NaiveDateTime {
    let base = NaiveDateTime::parse_from_str("2026-09-01 08:00:00", "%Y-%m-%d %H:%M:%S").unwrap();
    base + chrono::Duration::seconds(offset_secs)
}

fn make_event(case_id: &str, activity: &str, offset_secs: i64) -> EventRecord {
    EventRecord {
        case_id: case_id.to_string(),
        activity: activity.to_string(),
        timestamp: make_dt(offset_secs),
        resource: None,
        ..Default::default()
    }
}

/// Helper: generate all N! permutations of a slice
fn permutations<T: Clone>(items: &[T]) -> Vec<Vec<T>> {
    if items.is_empty() {
        return vec![vec![]];
    }
    let mut result = Vec::new();
    for i in 0..items.len() {
        let mut rest = items.to_vec();
        let elem = rest.remove(i);
        let sub_perms = permutations(&rest);
        for mut sub in sub_perms {
            sub.insert(0, elem.clone());
            result.push(sub);
        }
    }
    result
}

// ----------------------------------------------------------------------------
// XML Templates
// ----------------------------------------------------------------------------

const BPMN_3_PARALLEL: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_3P">
  <process id="Proc_3Parallel" name="Three-Way Parallel Process">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_Submit"/>
    <task id="Task_Submit" name="Submit Application"/>
    <sequenceFlow id="F_1" sourceRef="Task_Submit" targetRef="Split_1"/>
    <parallelGateway id="Split_1" name="AND Split 3-Way" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_B" sourceRef="Split_1" targetRef="Task_B"/>
    <sequenceFlow id="F_C" sourceRef="Split_1" targetRef="Task_C"/>
    <sequenceFlow id="F_D" sourceRef="Split_1" targetRef="Task_D"/>
    <task id="Task_B" name="Verify Income"/>
    <task id="Task_C" name="Verify Employment"/>
    <task id="Task_D" name="Verify Collateral"/>
    <sequenceFlow id="F_B_done" sourceRef="Task_B" targetRef="Join_1"/>
    <sequenceFlow id="F_C_done" sourceRef="Task_C" targetRef="Join_1"/>
    <sequenceFlow id="F_D_done" sourceRef="Task_D" targetRef="Join_1"/>
    <parallelGateway id="Join_1" name="AND Join 3-Way" gatewayDirection="Converging"/>
    <sequenceFlow id="F_2" sourceRef="Join_1" targetRef="Task_Approve"/>
    <task id="Task_Approve" name="Final Approval"/>
    <sequenceFlow id="F_3" sourceRef="Task_Approve" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

const BPMN_4_PARALLEL: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_4P">
  <process id="Proc_4Parallel" name="Four-Way Parallel Process">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_Init"/>
    <task id="Task_Init" name="Initiate Process"/>
    <sequenceFlow id="F_1" sourceRef="Task_Init" targetRef="Split_4"/>
    <parallelGateway id="Split_4" name="AND Split 4-Way" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_P1" sourceRef="Split_4" targetRef="Task_P1"/>
    <sequenceFlow id="F_P2" sourceRef="Split_4" targetRef="Task_P2"/>
    <sequenceFlow id="F_P3" sourceRef="Split_4" targetRef="Task_P3"/>
    <sequenceFlow id="F_P4" sourceRef="Split_4" targetRef="Task_P4"/>
    <task id="Task_P1" name="Task Alpha"/>
    <task id="Task_P2" name="Task Beta"/>
    <task id="Task_P3" name="Task Gamma"/>
    <task id="Task_P4" name="Task Delta"/>
    <sequenceFlow id="F_P1_done" sourceRef="Task_P1" targetRef="Join_4"/>
    <sequenceFlow id="F_P2_done" sourceRef="Task_P2" targetRef="Join_4"/>
    <sequenceFlow id="F_P3_done" sourceRef="Task_P3" targetRef="Join_4"/>
    <sequenceFlow id="F_P4_done" sourceRef="Task_P4" targetRef="Join_4"/>
    <parallelGateway id="Join_4" name="AND Join 4-Way" gatewayDirection="Converging"/>
    <sequenceFlow id="F_2" sourceRef="Join_4" targetRef="Task_Complete"/>
    <task id="Task_Complete" name="Complete Process"/>
    <sequenceFlow id="F_3" sourceRef="Task_Complete" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

const BPMN_5_PARALLEL: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_5P">
  <process id="Proc_5Parallel" name="Five-Way Parallel Process">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_Init"/>
    <task id="Task_Init" name="Start Task"/>
    <sequenceFlow id="F_1" sourceRef="Task_Init" targetRef="Split_5"/>
    <parallelGateway id="Split_5" name="AND Split 5-Way" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_1A" sourceRef="Split_5" targetRef="Task_Q1"/>
    <sequenceFlow id="F_1B" sourceRef="Split_5" targetRef="Task_Q2"/>
    <sequenceFlow id="F_1C" sourceRef="Split_5" targetRef="Task_Q3"/>
    <sequenceFlow id="F_1D" sourceRef="Split_5" targetRef="Task_Q4"/>
    <sequenceFlow id="F_1E" sourceRef="Split_5" targetRef="Task_Q5"/>
    <task id="Task_Q1" name="Branch 1"/>
    <task id="Task_Q2" name="Branch 2"/>
    <task id="Task_Q3" name="Branch 3"/>
    <task id="Task_Q4" name="Branch 4"/>
    <task id="Task_Q5" name="Branch 5"/>
    <sequenceFlow id="F_1A_done" sourceRef="Task_Q1" targetRef="Join_5"/>
    <sequenceFlow id="F_1B_done" sourceRef="Task_Q2" targetRef="Join_5"/>
    <sequenceFlow id="F_1C_done" sourceRef="Task_Q3" targetRef="Join_5"/>
    <sequenceFlow id="F_1D_done" sourceRef="Task_Q4" targetRef="Join_5"/>
    <sequenceFlow id="F_1E_done" sourceRef="Task_Q5" targetRef="Join_5"/>
    <parallelGateway id="Join_5" name="AND Join 5-Way" gatewayDirection="Converging"/>
    <sequenceFlow id="F_2" sourceRef="Join_5" targetRef="Task_End"/>
    <task id="Task_End" name="Finish Task"/>
    <sequenceFlow id="F_3" sourceRef="Task_End" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

const BPMN_NESTED_PARALLEL: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Nested">
  <process id="Proc_Nested" name="Nested Parallel Process">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_Start"/>
    <task id="Task_Start" name="Task Start"/>
    <sequenceFlow id="F_1" sourceRef="Task_Start" targetRef="Outer_Split"/>
    <parallelGateway id="Outer_Split" name="Outer AND Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_Outer_X" sourceRef="Outer_Split" targetRef="Task_X"/>
    <sequenceFlow id="F_Outer_Inner" sourceRef="Outer_Split" targetRef="Inner_Split"/>
    <task id="Task_X" name="Branch Outer X"/>
    
    <parallelGateway id="Inner_Split" name="Inner AND Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_Inner_Y1" sourceRef="Inner_Split" targetRef="Task_Y1"/>
    <sequenceFlow id="F_Inner_Y2" sourceRef="Inner_Split" targetRef="Task_Y2"/>
    <task id="Task_Y1" name="Branch Inner Y1"/>
    <task id="Task_Y2" name="Branch Inner Y2"/>
    <sequenceFlow id="F_Inner_Y1_done" sourceRef="Task_Y1" targetRef="Inner_Join"/>
    <sequenceFlow id="F_Inner_Y2_done" sourceRef="Task_Y2" targetRef="Inner_Join"/>
    <parallelGateway id="Inner_Join" name="Inner AND Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_Inner_done" sourceRef="Inner_Join" targetRef="Outer_Join"/>

    <sequenceFlow id="F_Outer_X_done" sourceRef="Task_X" targetRef="Outer_Join"/>
    <parallelGateway id="Outer_Join" name="Outer AND Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_Final" sourceRef="Outer_Join" targetRef="Task_Finish"/>
    <task id="Task_Finish" name="Task Finish"/>
    <sequenceFlow id="F_End" sourceRef="Task_Finish" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

// ----------------------------------------------------------------------------
// Tests
// ----------------------------------------------------------------------------

#[test]
fn test_challenge_3way_parallelism_invariance_all_6_permutations() {
    let model = parse_bpmn_xml(BPMN_3_PARALLEL).expect("3-way parallel BPMN must parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net must build");

    let parallel_tasks = vec!["Verify Income", "Verify Employment", "Verify Collateral"];
    let all_perms = permutations(&parallel_tasks);
    assert_eq!(all_perms.len(), 6, "3! must equal 6 permutations");

    let mut baseline_produced = None;
    let mut baseline_consumed = None;

    for (perm_idx, branch_order) in all_perms.iter().enumerate() {
        let mut full_trace = vec!["Submit Application"];
        for task in branch_order {
            full_trace.push(task);
        }
        full_trace.push("Final Approval");

        let case_id = format!("CASE-3P-PERM-{}", perm_idx + 1);
        let (rec, dev_edges) = replay_trace_against_petri_net(&full_trace, &net, &case_id);

        assert!(
            rec.is_compliant,
            "Permutation {:?} must be 100% compliant. Deviations: {:?}",
            full_trace, rec.deviations
        );
        assert_eq!(rec.fitness, 1.0);
        assert_eq!(rec.fitness_score, 100.0);
        assert_eq!(rec.missing_tokens, 0, "Missing tokens must be strictly 0");
        assert_eq!(rec.remaining_tokens, 0, "Remaining tokens must be strictly 0");
        assert!(dev_edges.is_empty(), "No deviating edges on valid permutation");
        assert!(rec.deviations.is_empty());

        // Check exact tally invariance across permutations
        if let Some(p) = baseline_produced {
            assert_eq!(
                rec.produced_tokens, p,
                "Produced tokens must be mathematically invariant across permutations (perm {})",
                perm_idx
            );
        } else {
            baseline_produced = Some(rec.produced_tokens);
        }

        if let Some(c) = baseline_consumed {
            assert_eq!(
                rec.consumed_tokens, c,
                "Consumed tokens must be mathematically invariant across permutations (perm {})",
                perm_idx
            );
        } else {
            baseline_consumed = Some(rec.consumed_tokens);
        }
    }
}

#[test]
fn test_challenge_4way_parallelism_invariance_all_24_permutations() {
    let model = parse_bpmn_xml(BPMN_4_PARALLEL).expect("4-way parallel BPMN must parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net must build");

    let parallel_tasks = vec!["Task Alpha", "Task Beta", "Task Gamma", "Task Delta"];
    let all_perms = permutations(&parallel_tasks);
    assert_eq!(all_perms.len(), 24, "4! must equal 24 permutations");

    let mut baseline_p = None;
    let mut baseline_c = None;

    for (idx, perm) in all_perms.iter().enumerate() {
        let mut full_trace = vec!["Initiate Process"];
        for t in perm {
            full_trace.push(t);
        }
        full_trace.push("Complete Process");

        let case_id = format!("CASE-4P-{}", idx);
        let (rec, dev_edges) = replay_trace_against_petri_net(&full_trace, &net, &case_id);

        assert!(rec.is_compliant, "Trace {:?} must be compliant", full_trace);
        assert_eq!(rec.fitness, 1.0);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
        assert!(dev_edges.is_empty());

        if let Some(p) = baseline_p {
            assert_eq!(rec.produced_tokens, p);
        } else {
            baseline_p = Some(rec.produced_tokens);
        }

        if let Some(c) = baseline_c {
            assert_eq!(rec.consumed_tokens, c);
        } else {
            baseline_c = Some(rec.consumed_tokens);
        }
    }
}

#[test]
fn test_challenge_5way_parallelism_all_120_permutations_event_log_replay() {
    let parallel_tasks = vec!["Branch 1", "Branch 2", "Branch 3", "Branch 4", "Branch 5"];
    let all_perms = permutations(&parallel_tasks);
    assert_eq!(all_perms.len(), 120, "5! must equal 120 permutations");

    let mut events: Vec<EventRecord> = Vec::with_capacity(120 * 7);
    let mut time_sec: i64 = 0;

    for (case_idx, perm) in all_perms.iter().enumerate() {
        let case_id = format!("CASE-5P-{:03}", case_idx + 1);
        events.push(make_event(&case_id, "Start Task", time_sec));
        time_sec += 10;

        for task in perm {
            events.push(make_event(&case_id, task, time_sec));
            time_sec += 10;
        }

        events.push(make_event(&case_id, "Finish Task", time_sec));
        time_sec += 10;
    }

    let start_time = Instant::now();
    let result = evaluate_bpmn_conformance(&events, BPMN_5_PARALLEL)
        .expect("5-way parallel event log replay must succeed");
    let duration = start_time.elapsed();

    assert_eq!(result.total_cases, 120);
    assert_eq!(result.compliant_cases, 120, "All 120 permutations must be 100% compliant");
    assert_eq!(result.non_compliant_cases, 0);
    assert_eq!(result.overall_fitness, 1.0);
    assert_eq!(result.overall_fitness_score, 100.0);
    assert_eq!(result.total_missing_tokens, 0);
    assert_eq!(result.total_remaining_tokens, 0);
    assert!(result.deviating_edges.is_empty());

    // Performance assertion: 120 permutations (840 events) replay in < 50ms
    assert!(
        duration.as_millis() < 50,
        "120 permutations took {}ms (expected < 50ms)",
        duration.as_millis()
    );
}

#[test]
fn test_challenge_nested_parallel_gateways_interleaving() {
    let model = parse_bpmn_xml(BPMN_NESTED_PARALLEL).expect("nested parallel BPMN must parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net must build");
    let conc_pairs = extract_concurrency_matrix(&model);

    // Verify concurrency pairs across outer and inner splits
    let mut pair_set = HashSet::new();
    for p in &conc_pairs {
        pair_set.insert((p.activity_a.clone(), p.activity_b.clone()));
    }

    // Outer X is concurrent with Inner Y1 and Inner Y2
    assert!(
        pair_set.contains(&("Branch Inner Y1".to_string(), "Branch Outer X".to_string()))
            || pair_set.contains(&("Branch Outer X".to_string(), "Branch Inner Y1".to_string()))
    );
    assert!(
        pair_set.contains(&("Branch Inner Y2".to_string(), "Branch Outer X".to_string()))
            || pair_set.contains(&("Branch Outer X".to_string(), "Branch Inner Y2".to_string()))
    );
    // Inner Y1 is concurrent with Inner Y2
    assert!(
        pair_set.contains(&("Branch Inner Y1".to_string(), "Branch Inner Y2".to_string()))
            || pair_set.contains(&("Branch Inner Y2".to_string(), "Branch Inner Y1".to_string()))
    );

    // Interleavings of {Outer X, Inner Y1, Inner Y2}
    let interleavings = vec![
        vec!["Task Start", "Branch Outer X", "Branch Inner Y1", "Branch Inner Y2", "Task Finish"],
        vec!["Task Start", "Branch Outer X", "Branch Inner Y2", "Branch Inner Y1", "Task Finish"],
        vec!["Task Start", "Branch Inner Y1", "Branch Outer X", "Branch Inner Y2", "Task Finish"],
        vec!["Task Start", "Branch Inner Y1", "Branch Inner Y2", "Branch Outer X", "Task Finish"],
        vec!["Task Start", "Branch Inner Y2", "Branch Outer X", "Branch Inner Y1", "Task Finish"],
        vec!["Task Start", "Branch Inner Y2", "Branch Inner Y1", "Branch Outer X", "Task Finish"],
    ];

    for (idx, trace) in interleavings.iter().enumerate() {
        let (rec, devs) = replay_trace_against_petri_net(trace, &net, &format!("NESTED-{}", idx));
        assert!(
            rec.is_compliant,
            "Nested trace {:?} failed compliance. Deviations: {:?}",
            trace, rec.deviations
        );
        assert_eq!(rec.fitness, 1.0);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
        assert!(devs.is_empty());
    }
}

#[test]
fn test_challenge_missing_token_and_skip_detection() {
    let model = parse_bpmn_xml(BPMN_3_PARALLEL).expect("parse");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    // Case 1: Skips 1 parallel branch ("Verify Collateral")
    // Trace: Submit Application -> Verify Income -> Verify Employment -> Final Approval
    let trace_skip_1 = ["Submit Application", "Verify Income", "Verify Employment", "Final Approval"];
    let (rec1, dev_edges1) = replay_trace_against_petri_net(&trace_skip_1, &net, "C_SKIP_1");
    assert!(!rec1.is_compliant, "Skip must NOT be compliant");
    assert!(rec1.fitness < 1.0, "Fitness must be < 1.0: {}", rec1.fitness);
    assert!(rec1.missing_tokens >= 1, "Must record missing token: {}", rec1.missing_tokens);
    assert!(rec1.remaining_tokens >= 1, "Must record remaining token: {}", rec1.remaining_tokens);
    assert!(
        rec1.deviations.iter().any(|d| d.r#type == "missing_token"),
        "Missing token deviation must be explicitly logged"
    );
    assert!(
        rec1.deviations.iter().any(|d| d.r#type == "remaining_token"),
        "Remaining token deviation must be explicitly logged"
    );
    assert!(!dev_edges1.is_empty(), "Must record deviating edge");

    // Case 2: Skips 2 parallel branches
    let trace_skip_2 = ["Submit Application", "Verify Income", "Final Approval"];
    let (rec2, _) = replay_trace_against_petri_net(&trace_skip_2, &net, "C_SKIP_2");
    assert!(!rec2.is_compliant);
    assert!(rec2.fitness < rec1.fitness, "Skipping 2 branches must have lower fitness than skipping 1");
    assert!(rec2.missing_tokens >= 1);
    assert!(rec2.remaining_tokens >= 1);

    // Case 3: Skips entire parallel section
    let trace_skip_all = ["Submit Application", "Final Approval"];
    let (rec3, dev3) = replay_trace_against_petri_net(&trace_skip_all, &net, "C_SKIP_ALL");
    assert!(!rec3.is_compliant);
    assert!(rec3.fitness < rec2.fitness);
    assert!(dev3.contains(&("Submit Application".to_string(), "Final Approval".to_string())));

    // Case 4: Skips initial task (starts immediately inside parallel branch)
    let trace_skip_init = ["Verify Income", "Verify Employment", "Verify Collateral", "Final Approval"];
    let (rec4, _) = replay_trace_against_petri_net(&trace_skip_init, &net, "C_SKIP_INIT");
    assert!(!rec4.is_compliant);
    assert!(rec4.missing_tokens >= 1);
    assert!(rec4.remaining_tokens >= 1);

    // Case 5: Skips final task (premature termination)
    let trace_premature = ["Submit Application", "Verify Income", "Verify Employment", "Verify Collateral"];
    let (rec5, _) = replay_trace_against_petri_net(&trace_premature, &net, "C_PREMATURE");
    assert!(!rec5.is_compliant);
    assert!(rec5.missing_tokens >= 1, "Missing sink token at p_end");
    assert!(rec5.remaining_tokens >= 1, "Remaining token at Final Approval preset");
}

#[test]
fn test_challenge_rework_loop_repeating_parallel_step() {
    let model = parse_bpmn_xml(BPMN_3_PARALLEL).expect("parse");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    // Trace repeats "Verify Income" twice
    let trace_repeat = [
        "Submit Application",
        "Verify Income",
        "Verify Employment",
        "Verify Income", // Rework repeat!
        "Verify Collateral",
        "Final Approval",
    ];
    let (rec, dev_edges) = replay_trace_against_petri_net(&trace_repeat, &net, "C_REWORK");

    assert!(!rec.is_compliant, "Rework trace must NOT be compliant");
    assert!(rec.fitness < 1.0);
    assert!(rec.missing_tokens >= 1, "Repeated step must synthesize missing token");
    assert!(rec.remaining_tokens >= 1, "Repeated step must leave surplus remaining token");

    // Verify deviation detail logs missing token for "Verify Income"
    let rework_dev = rec.deviations.iter().find(|d| {
        d.r#type == "missing_token" && d.activity.as_deref() == Some("Verify Income")
    });
    assert!(rework_dev.is_some(), "Must pinpoint rework missing token on Verify Income");
    assert!(dev_edges.contains(&("Verify Employment".to_string(), "Verify Income".to_string())));
}

#[test]
fn test_challenge_out_of_order_causal_inversion() {
    let model = parse_bpmn_xml(BPMN_3_PARALLEL).expect("parse");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    // Inverted trace: Final Approval fired before parallel checks
    let trace_inverted = [
        "Submit Application",
        "Final Approval", // Inverted!
        "Verify Income",
        "Verify Employment",
        "Verify Collateral",
    ];
    let (rec, dev_edges) = replay_trace_against_petri_net(&trace_inverted, &net, "C_INVERTED");

    assert!(!rec.is_compliant);
    assert!(rec.fitness < 1.0);
    assert!(rec.missing_tokens >= 1);
    assert!(rec.remaining_tokens >= 1);
    assert!(dev_edges.contains(&("Submit Application".to_string(), "Final Approval".to_string())));
}

#[test]
fn test_challenge_unmapped_activity_injection_resilience() {
    let model = parse_bpmn_xml(BPMN_3_PARALLEL).expect("parse");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    let trace_injected = [
        "Submit Application",
        "Verify Income",
        "MALICIOUS_ROGUE_STEP_999", // Unmapped alien task
        "Verify Employment",
        "Verify Collateral",
        "Final Approval",
    ];
    let (rec, dev_edges) = replay_trace_against_petri_net(&trace_injected, &net, "C_ROGUE");

    assert!(!rec.is_compliant);
    assert!(rec.fitness < 1.0);
    assert_eq!(rec.missing_tokens, 1, "Alien activity must count as exactly 1 missing token");
    assert_eq!(rec.remaining_tokens, 0, "No stranded tokens if legitimate steps completed");

    let unmapped_dev = rec.deviations.iter().find(|d| {
        d.r#type == "unmapped_activity" && d.activity.as_deref() == Some("MALICIOUS_ROGUE_STEP_999")
    });
    assert!(unmapped_dev.is_some(), "Must log unmapped_activity deviation detail");
    assert!(dev_edges.contains(&("Verify Income".to_string(), "MALICIOUS_ROGUE_STEP_999".to_string())));
}

#[test]
fn test_challenge_concurrency_matrix_combinatorics() {
    // 3-way split: 3 combinations: (Income, Collateral), (Income, Employment), (Employment, Collateral)
    let m3 = parse_bpmn_xml(BPMN_3_PARALLEL).expect("parse 3P");
    let pairs3 = extract_concurrency_matrix(&m3);
    assert_eq!(pairs3.len(), 3, "3-way split must have C(3,2) = 3 concurrency pairs");

    // 4-way split: C(4,2) = 6 pairs
    let m4 = parse_bpmn_xml(BPMN_4_PARALLEL).expect("parse 4P");
    let pairs4 = extract_concurrency_matrix(&m4);
    assert_eq!(pairs4.len(), 6, "4-way split must have C(4,2) = 6 concurrency pairs");

    // 5-way split: C(5,2) = 10 pairs
    let m5 = parse_bpmn_xml(BPMN_5_PARALLEL).expect("parse 5P");
    let pairs5 = extract_concurrency_matrix(&m5);
    assert_eq!(pairs5.len(), 10, "5-way split must have C(5,2) = 10 concurrency pairs");

    // Check that sequential tasks (Start, Finish) NEVER leak into concurrency pairs
    for p in &pairs3 {
        assert_ne!(p.activity_a, "Submit Application");
        assert_ne!(p.activity_b, "Submit Application");
        assert_ne!(p.activity_a, "Final Approval");
        assert_ne!(p.activity_b, "Final Approval");
        assert!(p.activity_a < p.activity_b, "Concurrency pairs must be sorted lexicographically");
    }
}

#[test]
fn test_challenge_mathematical_bounds_and_empty_edge_cases() {
    let model = parse_bpmn_xml(BPMN_3_PARALLEL).expect("parse");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    // 1. Empty trace
    let (rec_empty, dev_empty) = replay_trace_against_petri_net(&[], &net, "C_EMPTY");
    assert!(!rec_empty.is_compliant);
    assert!(rec_empty.fitness.is_finite());
    assert!(rec_empty.fitness >= 0.0 && rec_empty.fitness <= 1.0);
    assert!(rec_empty.produced_tokens > 0, "Produced must be >= 1 (initial token)");
    assert!(rec_empty.consumed_tokens > 0, "Consumed must be >= 1 (sink attempt)");
    assert!(dev_empty.is_empty(), "Empty trace has no transition edges");

    // 2. Single event trace (only start step)
    let (rec_single, _) = replay_trace_against_petri_net(&["Submit Application"], &net, "C_SINGLE");
    assert!(!rec_single.is_compliant);
    assert!(rec_single.fitness.is_finite());
    assert!(rec_single.fitness > 0.0 && rec_single.fitness < 1.0);

    // 3. Mathematical bound verification on 10,000 extreme non-compliant events
    let alien_trace: Vec<&str> = (0..10_000).map(|_| "NON_EXISTENT_STEP").collect();
    let (rec_extreme, _) = replay_trace_against_petri_net(&alien_trace, &net, "C_EXTREME");
    assert!(!rec_extreme.is_compliant);
    assert!(rec_extreme.fitness.is_finite());
    assert!(rec_extreme.fitness >= 0.0 && rec_extreme.fitness <= 1.0);
    assert_eq!(rec_extreme.missing_tokens, 10_001); // 10000 unmapped + 1 missing sink
    assert!(rec_extreme.consumed_tokens >= rec_extreme.missing_tokens);
}

const BPMN_MULTISTEP_BRANCHES: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_MSB">
  <process id="Proc_MSB" name="MultiStep Branch Process">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Split_MSB"/>
    <parallelGateway id="Split_MSB" name="AND Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A1" sourceRef="Split_MSB" targetRef="Task_A1"/>
    <sequenceFlow id="F_B1" sourceRef="Split_MSB" targetRef="Task_B1"/>
    
    <task id="Task_A1" name="Step A1"/>
    <sequenceFlow id="F_A1_A2" sourceRef="Task_A1" targetRef="Task_A2"/>
    <task id="Task_A2" name="Step A2"/>
    <sequenceFlow id="F_A2_Join" sourceRef="Task_A2" targetRef="Join_MSB"/>

    <task id="Task_B1" name="Step B1"/>
    <sequenceFlow id="F_B1_B2" sourceRef="Task_B1" targetRef="Task_B2"/>
    <task id="Task_B2" name="Step B2"/>
    <sequenceFlow id="F_B2_Join" sourceRef="Task_B2" targetRef="Join_MSB"/>

    <parallelGateway id="Join_MSB" name="AND Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_End" sourceRef="Join_MSB" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

#[test]
fn test_challenge_multistep_parallel_branches_all_valid_shuffles() {
    let model = parse_bpmn_xml(BPMN_MULTISTEP_BRANCHES).expect("parse multistep");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    // All 6 valid interleavings of the two partial orders (A1 < A2) and (B1 < B2)
    let valid_shuffles = vec![
        vec!["Step A1", "Step A2", "Step B1", "Step B2"],
        vec!["Step A1", "Step B1", "Step A2", "Step B2"],
        vec!["Step A1", "Step B1", "Step B2", "Step A2"],
        vec!["Step B1", "Step A1", "Step A2", "Step B2"],
        vec!["Step B1", "Step A1", "Step B2", "Step A2"],
        vec!["Step B1", "Step B2", "Step A1", "Step A2"],
    ];

    let mut baseline_p = None;
    let mut baseline_c = None;

    for (idx, trace) in valid_shuffles.iter().enumerate() {
        let (rec, dev_edges) = replay_trace_against_petri_net(trace, &net, &format!("SHUFFLE-{}", idx));
        assert!(
            rec.is_compliant,
            "Valid shuffle {:?} must be 100% compliant. Deviations: {:?}",
            trace, rec.deviations
        );
        assert_eq!(rec.fitness, 1.0);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
        assert!(dev_edges.is_empty());

        if let Some(p) = baseline_p {
            assert_eq!(rec.produced_tokens, p);
        } else {
            baseline_p = Some(rec.produced_tokens);
        }

        if let Some(c) = baseline_c {
            assert_eq!(rec.consumed_tokens, c);
        } else {
            baseline_c = Some(rec.consumed_tokens);
        }
    }
}

#[test]
fn test_challenge_multistep_parallel_branches_intra_branch_inversion_detected() {
    let model = parse_bpmn_xml(BPMN_MULTISTEP_BRANCHES).expect("parse multistep");
    let net = build_workflow_net_from_bpmn(&model).expect("build net");

    // Violate intra-branch sequence: Step A2 executes BEFORE Step A1 (after Step B1)
    let invalid_trace = vec!["Step B1", "Step A2", "Step A1", "Step B2"];
    let (rec, dev_edges) = replay_trace_against_petri_net(&invalid_trace, &net, "INVALID-INTRA");

    assert!(!rec.is_compliant, "Intra-branch inversion must NOT be compliant");
    assert!(rec.fitness < 1.0);
    assert!(rec.missing_tokens >= 1, "Must synthesize missing token for A2 without A1");
    assert!(rec.remaining_tokens >= 1);
    assert!(rec.deviations.iter().any(|d| d.r#type == "missing_token" && d.activity.as_deref() == Some("Step A2")));
    assert!(!dev_edges.is_empty(), "Deviating edge must be recorded when idx > 0");
    assert_eq!(dev_edges[0], ("Step B1".to_string(), "Step A2".to_string()));
}
