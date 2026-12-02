use app_lib::bpmn::*;
use app_lib::process_mining::{parse_csv_to_events, EventRecord};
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

const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
const SAMPLE_BPMN: &str = include_str!("../sample_data/loan_application_model.bpmn");

#[test]
fn test_bpmn_xml_parser_basic_and_namespaces() {
    let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL"
                   xmlns:camunda="http://camunda.org/schema/1.0/bpmn"
                   id="Def_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn2:process id="Proc_1" name="Simple Process" isExecutable="true">
    <bpmn2:startEvent id="Start_1" name="Start"/>
    <bpmn2:sequenceFlow id="F_1" sourceRef="Start_1" targetRef="Task_1"/>
    <bpmn2:userTask id="Task_1" name="  Step Alpha  " camunda:asyncBefore="true"/>
    <bpmn2:sequenceFlow id="F_2" sourceRef="Task_1" targetRef="End_1"/>
    <bpmn2:endEvent id="End_1" name="End"/>
  </bpmn2:process>
</bpmn2:definitions>"#;

    let model = parse_bpmn_xml(xml).expect("should parse bpmn2 namespace XML");
    assert_eq!(model.process_id, "Proc_1");
    assert_eq!(model.process_name, "Simple Process");
    assert_eq!(model.nodes.len(), 3);
    assert_eq!(model.flows.len(), 2);

    let task = model.nodes.get("Task_1").expect("task 1 should exist");
    assert_eq!(task.name, "Step Alpha"); // whitespace trimmed
    assert_eq!(task.incoming, vec!["F_1"]);
    assert_eq!(task.outgoing, vec!["F_2"]);
}

#[test]
fn test_bpmn_utf8_bom_and_fallback_name() {
    let xml_with_bom = "\u{feff}<?xml version=\"1.0\" encoding=\"UTF-8\"?>
<definitions xmlns=\"http://www.omg.org/spec/BPMN/20100524/MODEL\" id=\"Def_BOM\">
  <process id=\"Proc_BOM\">
    <startEvent id=\"S1\"/>
    <sequenceFlow id=\"F1\" sourceRef=\"S1\" targetRef=\"T1\"/>
    <task id=\"Task_No_Name\"/>
    <sequenceFlow id=\"F2\" sourceRef=\"Task_No_Name\" targetRef=\"E1\"/>
    <endEvent id=\"E1\"/>
  </process>
</definitions>";

    let model = parse_bpmn_xml(xml_with_bom).expect("should strip BOM and parse cleanly");
    assert_eq!(model.process_id, "Proc_BOM");
    let task = model.nodes.get("Task_No_Name").expect("task should exist");
    assert_eq!(task.name, "Task_No_Name"); // fallback to id
}

#[test]
fn test_bpmn_malformed_xml_returns_error() {
    let bad_xml = "<definitions><process id='1'><task id='t1'></definitions>";
    let result = parse_bpmn_xml(bad_xml);
    assert!(result.is_err());
    let err_msg = result.err().unwrap();
    assert!(err_msg.contains("XML parse error"));
}

#[test]
fn test_parallel_invariance_rozinaat_van_der_aalst() {
    // Model: Start -> A -> AND-split -> (B || C) -> AND-join -> D -> End
    let bpmn_parallel = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Parallel">
  <process id="ParallelProcess" name="Parallel Review Test">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_A"/>
    <task id="Task_A" name="Activity A"/>
    <sequenceFlow id="F_1" sourceRef="Task_A" targetRef="Split_1"/>
    <parallelGateway id="Split_1" name="AND Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_B" sourceRef="Split_1" targetRef="Task_B"/>
    <sequenceFlow id="F_C" sourceRef="Split_1" targetRef="Task_C"/>
    <task id="Task_B" name="Activity B"/>
    <task id="Task_C" name="Activity C"/>
    <sequenceFlow id="F_B_done" sourceRef="Task_B" targetRef="Join_1"/>
    <sequenceFlow id="F_C_done" sourceRef="Task_C" targetRef="Join_1"/>
    <parallelGateway id="Join_1" name="AND Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_2" sourceRef="Join_1" targetRef="Task_D"/>
    <task id="Task_D" name="Activity D"/>
    <sequenceFlow id="F_3" sourceRef="Task_D" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(bpmn_parallel).expect("parallel model must parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net must build");
    let conc_pairs = extract_concurrency_matrix(&model);

    assert_eq!(conc_pairs.len(), 1);
    assert_eq!(conc_pairs[0].activity_a, "Activity B");
    assert_eq!(conc_pairs[0].activity_b, "Activity C");

    // Trace 1: A -> B -> C -> D
    let trace_bc = ["Activity A", "Activity B", "Activity C", "Activity D"];
    let (rec_bc, dev_bc) = replay_trace_against_petri_net(&trace_bc, &net, "CASE-BC");
    assert!(rec_bc.is_compliant);
    assert_eq!(rec_bc.fitness, 1.0);
    assert_eq!(rec_bc.fitness_score, 100.0);
    assert_eq!(rec_bc.missing_tokens, 0);
    assert_eq!(rec_bc.remaining_tokens, 0);
    assert!(dev_bc.is_empty());

    // Trace 2: A -> C -> B -> D (interleaved in opposite order)
    let trace_cb = ["Activity A", "Activity C", "Activity B", "Activity D"];
    let (rec_cb, dev_cb) = replay_trace_against_petri_net(&trace_cb, &net, "CASE-CB");
    assert!(rec_cb.is_compliant);
    assert_eq!(rec_cb.fitness, 1.0);
    assert_eq!(rec_cb.fitness_score, 100.0);
    assert_eq!(rec_cb.missing_tokens, 0);
    assert_eq!(rec_cb.remaining_tokens, 0);
    assert!(dev_cb.is_empty());

    // Strict Mathematical Invariance Guarantee:
    assert_eq!(rec_bc.produced_tokens, rec_cb.produced_tokens);
    assert_eq!(rec_bc.consumed_tokens, rec_cb.consumed_tokens);
    assert_eq!(rec_bc.missing_tokens, rec_cb.missing_tokens);
    assert_eq!(rec_bc.remaining_tokens, rec_cb.remaining_tokens);
}

#[test]
fn test_golden_variant_workflow_net_synthesis_and_replay() {
    let variant = vec![
        "Submit Application".to_string(),
        "Assess Loan Risk".to_string(),
        "Approve Loan".to_string(),
        "Disburse Funds".to_string(),
    ];

    let net = build_workflow_net_from_variant(&variant);
    assert_eq!(net.places.len(), 5); // p0, p1, p2, p3, p4
    assert_eq!(net.transitions.len(), 4);

    // Exact matching trace
    let trace = ["Submit Application", "Assess Loan Risk", "Approve Loan", "Disburse Funds"];
    let (record, devs) = replay_trace_against_petri_net(&trace, &net, "C1");
    assert!(record.is_compliant);
    assert_eq!(record.fitness, 1.0);
    assert_eq!(record.missing_tokens, 0);
    assert_eq!(record.remaining_tokens, 0);
    assert!(devs.is_empty());

    // Deviating trace: skips "Approve Loan" directly to "Disburse Funds"
    let dev_trace = ["Submit Application", "Assess Loan Risk", "Disburse Funds"];
    let (dev_rec, dev_edges) = replay_trace_against_petri_net(&dev_trace, &net, "C2");
    assert!(!dev_rec.is_compliant);
    assert!(dev_rec.fitness < 1.0);
    assert!(dev_rec.missing_tokens >= 1);
    assert!(dev_rec.remaining_tokens >= 1);
    assert_eq!(dev_edges.len(), 1);
    assert_eq!(dev_edges[0], ("Assess Loan Risk".to_string(), "Disburse Funds".to_string()));
}

#[test]
fn test_structural_deviations_and_unmapped_activities() {
    let variant = vec![
        "Step 1".to_string(),
        "Step 2".to_string(),
        "Step 3".to_string(),
    ];
    let net = build_workflow_net_from_variant(&variant);

    // Trace contains unmapped activity "Rogue Step"
    let trace = ["Step 1", "Rogue Step", "Step 2", "Step 3"];
    let (rec, dev_edges) = replay_trace_against_petri_net(&trace, &net, "C-ROGUE");

    assert!(!rec.is_compliant);
    assert!(rec.fitness < 1.0);
    assert!(rec.deviations.iter().any(|d| d.r#type == "unmapped_activity" && d.activity.as_deref() == Some("Rogue Step")));
    assert!(dev_edges.contains(&("Step 1".to_string(), "Rogue Step".to_string())));
}

#[test]
fn test_premature_termination_leaves_remaining_tokens() {
    let variant = vec![
        "A".to_string(),
        "B".to_string(),
        "C".to_string(),
        "D".to_string(),
    ];
    let net = build_workflow_net_from_variant(&variant);

    // Trace ends after B (C and D never executed)
    let trace = ["A", "B"];
    let (rec, _) = replay_trace_against_petri_net(&trace, &net, "C-PREMATURE");

    assert!(!rec.is_compliant);
    assert!(rec.fitness < 1.0);
    assert!(rec.remaining_tokens >= 1);
    assert!(rec.missing_tokens >= 1); // missing final sink token
    assert!(rec.deviations.iter().any(|d| d.r#type == "remaining_token"));
}

#[test]
fn test_sample_loan_application_full_conformance() {
    let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp")
        .expect("sample csv should parse cleanly");

    let result = evaluate_bpmn_conformance(&events, SAMPLE_BPMN)
        .expect("sample bpmn evaluation should succeed");

    assert_eq!(result.total_cases, 15);
    assert_eq!(result.reference_type, "bpmn");
    assert_eq!(result.reference_name, "Loan Application Banking Process");
    assert!(result.overall_fitness > 0.85);
    assert_eq!(result.compliant_cases, 7); // Exactly 7 standard happy paths without rework/rejection/cancellation
    assert_eq!(result.non_compliant_cases, 8);
    assert_eq!(result.concurrency_pairs.len(), 1);
    assert_eq!(result.concurrency_pairs[0].activity_a, "Check Credit Score");
    assert_eq!(result.concurrency_pairs[0].activity_b, "Verify Identity & Documents");

    assert!(!result.deviating_edges.is_empty());

    // Deviating edge sample case IDs must contain affected cases
    let rework_edge = result.deviating_edges.iter().find(|e| e.target == "Request Additional Documents");
    assert!(rework_edge.is_some(), "Request Additional Documents should be detected as deviating edge");
}

#[test]
fn test_empty_event_log_and_edge_cases() {
    let empty_events: Vec<EventRecord> = Vec::new();
    let result = evaluate_bpmn_conformance(&empty_events, SAMPLE_BPMN)
        .expect("empty event log should return clean zero baseline");

    assert_eq!(result.total_cases, 0);
    assert_eq!(result.compliant_cases, 0);
    assert_eq!(result.overall_fitness, 1.0);
    assert_eq!(result.overall_fitness_score, 100.0);
    assert!(result.deviating_edges.is_empty());
}

#[test]
fn test_single_event_trace_handling() {
    let events = vec![make_event("CASE-SINGLE", "Submit Application", "2026-09-01 08:00:00")];
    let result = evaluate_bpmn_conformance(&events, SAMPLE_BPMN)
        .expect("single event trace should evaluate safely");

    assert_eq!(result.total_cases, 1);
    assert_eq!(result.compliant_cases, 0);
    assert!(result.overall_fitness < 1.0);
    assert!(result.overall_fitness > 0.0);
    assert!(result.overall_fitness.is_finite());
}

#[test]
fn test_exclusive_gateway_xor_branching() {
    let xor_xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_XOR">
  <process id="XORProcess" name="XOR Branching Test">
    <startEvent id="Start_1"/>
    <sequenceFlow id="F_0" sourceRef="Start_1" targetRef="Task_Review"/>
    <task id="Task_Review" name="Review Application"/>
    <sequenceFlow id="F_1" sourceRef="Task_Review" targetRef="XOR_1"/>
    <exclusiveGateway id="XOR_1" name="Approve or Reject?" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_Approve" sourceRef="XOR_1" targetRef="Task_Approve"/>
    <sequenceFlow id="F_Reject" sourceRef="XOR_1" targetRef="Task_Reject"/>
    <task id="Task_Approve" name="Approve"/>
    <task id="Task_Reject" name="Reject"/>
    <sequenceFlow id="F_A_End" sourceRef="Task_Approve" targetRef="End_1"/>
    <sequenceFlow id="F_R_End" sourceRef="Task_Reject" targetRef="End_1"/>
    <endEvent id="End_1"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(xor_xml).expect("xor model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net should build");

    // Path 1: Review -> Approve
    let trace_approve = ["Review Application", "Approve"];
    let (rec_app, _) = replay_trace_against_petri_net(&trace_approve, &net, "C-APP");
    assert!(rec_app.is_compliant, "Approve branch should be 100% compliant: {:?}", rec_app.deviations);
    assert_eq!(rec_app.fitness, 1.0);

    // Path 2: Review -> Reject
    let trace_reject = ["Review Application", "Reject"];
    let (rec_rej, _) = replay_trace_against_petri_net(&trace_reject, &net, "C-REJ");
    assert!(rec_rej.is_compliant, "Reject branch should be 100% compliant: {:?}", rec_rej.deviations);
    assert_eq!(rec_rej.fitness, 1.0);
}

#[test]
fn test_stress_adversarial_1000_events_replay() {
    let variant = vec![
        "Init".to_string(),
        "Process".to_string(),
        "Validate".to_string(),
        "Complete".to_string(),
    ];
    let net = build_workflow_net_from_variant(&variant);

    let mut large_trace: Vec<&str> = Vec::with_capacity(1000);
    for _ in 0..250 {
        large_trace.extend_from_slice(&["Init", "Process", "Validate", "Complete"]);
    }

    let (rec, _) = replay_trace_against_petri_net(&large_trace, &net, "C-STRESS");
    assert!(rec.fitness.is_finite());
    assert!(rec.fitness >= 0.0 && rec.fitness <= 1.0);
    assert!(rec.produced_tokens > 0);
    assert!(rec.consumed_tokens > 0);
}

#[test]
fn test_pure_cycle_exit_loopback_and_intermediate_event_replay() {
    // Pure cycle A -> B -> A with auto-synthesized start & end (B has 2 out, A has 2 in)
    let cycle_xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Cycle">
  <process id="CycleProcess" name="Cycle Process">
    <startEvent id="__auto_start_event" name="Start"/>
    <task id="tA" name="A"/>
    <task id="tB" name="B"/>
    <endEvent id="__auto_end_event" name="End"/>
    <sequenceFlow id="f0" sourceRef="__auto_start_event" targetRef="tA"/>
    <sequenceFlow id="f1" sourceRef="tA" targetRef="tB"/>
    <sequenceFlow id="f2" sourceRef="tB" targetRef="tA"/>
    <sequenceFlow id="f3" sourceRef="tB" targetRef="__auto_end_event"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(cycle_xml).expect("cycle model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net should build");

    let (rec_1, _) = replay_trace_against_petri_net(&["A", "B"], &net, "CYC1");
    assert!(rec_1.is_compliant, "A->B should be 100% compliant: {:?}", rec_1.deviations);
    assert_eq!(rec_1.fitness_score, 100.0);
    assert_eq!(rec_1.missing_tokens, 0);
    assert_eq!(rec_1.remaining_tokens, 0);

    let (rec_2, _) = replay_trace_against_petri_net(&["A", "B", "A", "B"], &net, "CYC2");
    assert!(rec_2.is_compliant, "A->B->A->B should be 100% compliant: {:?}", rec_2.deviations);
    assert_eq!(rec_2.fitness_score, 100.0);
    assert_eq!(rec_2.missing_tokens, 0);
    assert_eq!(rec_2.remaining_tokens, 0);

    let (rec_premature, _) = replay_trace_against_petri_net(&["A"], &net, "PREM");
    assert!(!rec_premature.is_compliant, "Premature [A] trace must be rejected");
    assert!(rec_premature.missing_tokens >= 1);

    // Intermediate event pass-through parity
    let ie_xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_IE">
  <process id="IEProcess" name="IE Process">
    <startEvent id="__auto_start_event" name="Start"/>
    <task id="t1" name="T1"/>
    <intermediateThrowEvent id="ev" name="Wait"/>
    <endEvent id="end" name="End"/>
    <sequenceFlow id="f0" sourceRef="__auto_start_event" targetRef="t1"/>
    <sequenceFlow id="f1" sourceRef="t1" targetRef="ev"/>
    <sequenceFlow id="f2" sourceRef="ev" targetRef="end"/>
  </process>
</definitions>"#;

    let ie_model = parse_bpmn_xml(ie_xml).expect("intermediate model should parse");
    let ie_net = build_workflow_net_from_bpmn(&ie_model).expect("ie net should build");
    let (rec_ie, _) = replay_trace_against_petri_net(&["T1"], &ie_net, "IE1");
    assert!(rec_ie.is_compliant, "Intermediate event pass-through should be 100% compliant: {:?}", rec_ie.deviations);
    assert_eq!(rec_ie.fitness_score, 100.0);
}
