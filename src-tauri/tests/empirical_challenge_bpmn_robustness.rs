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

// -------------------------------------------------------------------------
// CHALLENGE 1: Malformed & Fuzzed XML Ingestion Stress Matrix
// -------------------------------------------------------------------------
#[test]
fn test_empirical_fuzz_malformed_xml_matrix() {
    let adversarial_xml_inputs = vec![
        "",                                    // Empty
        "   \n\t  \r\n  ",                    // Whitespace only
        "\u{feff}",                            // BOM only
        "<",                                   // Incomplete tag start
        "</>",                                 // Broken closing tag
        "<?xml",                               // Truncated XML declaration
        "<?xml version=\"1.0\"?>",             // XML header with no root element
        "<definitions>",                       // Unclosed root
        "<definitions><process id='1'>",       // Unclosed nested tags
        "<definitions><process id='1'></definitions>", // Mismatched nesting
        "<definitions attr=\"unclosed quote>", // Unclosed attribute quote
        "<bpmn:definitions><unknownElement/><///broken>", // Broken characters
        "Random non-XML binary garbage string \x00\x01\x02\x03\u{00FF}\u{00FE}", // Control chars
        "<!DOCTYPE bpmn [ <!ENTITY lol \"lol\"> <!ENTITY lol2 \"&lol;&lol;\"> ]><bpmn/>", // Entity
        "<!-- unclosed comment <definitions><process id='p1'/>", // Unclosed comment
        "<definitions><process id=''><task id=''/></process></definitions>", // Empty IDs
    ];

    for (idx, bad_xml) in adversarial_xml_inputs.iter().enumerate() {
        let parse_res = parse_bpmn_xml(bad_xml);
        match parse_res {
            Err(e) => {
                println!("Input #{:2} correctly rejected with error: {}", idx, e);
                assert!(!e.is_empty());
            }
            Ok(model) => {
                println!(
                    "Input #{:2} was accepted as empty model: id={}, nodes={}, flows={}",
                    idx,
                    model.process_id,
                    model.nodes.len(),
                    model.flows.len()
                );
                // If accepted, it MUST at least be a safe empty model with 0 nodes/flows
                assert_eq!(model.nodes.len(), 0);
                assert_eq!(model.flows.len(), 0);
            }
        }
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 2: Missing or Corrupted Structural Elements in Valid XML
// -------------------------------------------------------------------------
#[test]
fn test_empirical_missing_or_corrupted_structural_elements() {
    // Case A: <definitions> with NO <process>
    let xml_no_process = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Empty">
</definitions>"#;
    let model = parse_bpmn_xml(xml_no_process).expect("definitions with no process should parse AST");
    assert_eq!(model.nodes.len(), 0);
    assert_eq!(model.flows.len(), 0);
    assert!(model.start_events.is_empty());
    assert!(model.end_events.is_empty());

    let net = build_workflow_net_from_bpmn(&model).expect("net should build even if empty");
    assert_eq!(net.places.len(), 2); // p_start, p_end
    assert_eq!(net.transitions.len(), 0);

    // Case B: Process with tasks and sequence flows referencing NON-EXISTENT nodes
    let xml_orphan_flows = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Orphan">
  <process id="Proc_Orphan">
    <sequenceFlow id="F_Ghost1" sourceRef="NonExistentSource" targetRef="Task_Real"/>
    <task id="Task_Real" name="Real Task"/>
    <sequenceFlow id="F_Ghost2" sourceRef="Task_Real" targetRef="NonExistentTarget"/>
  </process>
</definitions>"#;
    let model_orphan = parse_bpmn_xml(xml_orphan_flows).expect("orphan flows should parse");
    assert_eq!(model_orphan.flows.len(), 2);
    let net_orphan = build_workflow_net_from_bpmn(&model_orphan).expect("orphan flow net should build");
    assert!(net_orphan.places.contains_key("p_flow_F_Ghost1"));
    assert!(net_orphan.places.contains_key("p_flow_F_Ghost2"));

    // Case C: BPMN with Multiple Start Events and Multiple End Events
    let xml_multi_endpoints = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Multi">
  <process id="Proc_Multi">
    <startEvent id="Start_A"/>
    <startEvent id="Start_B"/>
    <sequenceFlow id="F_S1" sourceRef="Start_A" targetRef="Task_Common"/>
    <sequenceFlow id="F_S2" sourceRef="Start_B" targetRef="Task_Common"/>
    <task id="Task_Common" name="Common Step"/>
    <sequenceFlow id="F_E1" sourceRef="Task_Common" targetRef="End_A"/>
    <sequenceFlow id="F_E2" sourceRef="Task_Common" targetRef="End_B"/>
    <endEvent id="End_A"/>
    <endEvent id="End_B"/>
  </process>
</definitions>"#;
    let model_multi = parse_bpmn_xml(xml_multi_endpoints).expect("multi endpoints should parse");
    assert_eq!(model_multi.start_events.len(), 2);
    assert_eq!(model_multi.end_events.len(), 2);

    let net_multi = build_workflow_net_from_bpmn(&model_multi).expect("multi net should build");
    // Deterministic start transitions: tau_start_0_Start_A and tau_start_1_Start_B
    assert!(net_multi.transitions.contains_key("tau_start_0_Start_A"));
    assert!(net_multi.transitions.contains_key("tau_start_1_Start_B"));
}

// -------------------------------------------------------------------------
// CHALLENGE 3: 3-Way Parallelism Interleaving Invariance Guarantee
// -------------------------------------------------------------------------
#[test]
fn test_empirical_3_way_parallelism_all_interleavings() {
    // Model: Start -> Split -> (A || B || C) -> Join -> End
    let bpmn_3way = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_3Way">
  <process id="Proc_3Way" name="3-Way Parallel Engine">
    <startEvent id="S"/>
    <sequenceFlow id="F_S" sourceRef="S" targetRef="Split"/>
    <parallelGateway id="Split" name="AND Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A" sourceRef="Split" targetRef="Task_A"/>
    <sequenceFlow id="F_B" sourceRef="Split" targetRef="Task_B"/>
    <sequenceFlow id="F_C" sourceRef="Split" targetRef="Task_C"/>
    <task id="Task_A" name="Branch A"/>
    <task id="Task_B" name="Branch B"/>
    <task id="Task_C" name="Branch C"/>
    <sequenceFlow id="F_A_End" sourceRef="Task_A" targetRef="Join"/>
    <sequenceFlow id="F_B_End" sourceRef="Task_B" targetRef="Join"/>
    <sequenceFlow id="F_C_End" sourceRef="Task_C" targetRef="Join"/>
    <parallelGateway id="Join" name="AND Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_J_End" sourceRef="Join" targetRef="E"/>
    <endEvent id="E"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(bpmn_3way).expect("3-way parallel model must parse");
    let net = build_workflow_net_from_bpmn(&model).expect("workflow net must build");
    let conc_pairs = extract_concurrency_matrix(&model);

    // Pairwise combinations: 3 branches -> 3 pairs: (Branch A, Branch B), (Branch A, Branch C), (Branch B, Branch C)
    assert_eq!(conc_pairs.len(), 3, "Expected 3 concurrency pairs: {:?}", conc_pairs);
    assert_eq!(conc_pairs[0].activity_a, "Branch A");
    assert_eq!(conc_pairs[0].activity_b, "Branch B");
    assert_eq!(conc_pairs[1].activity_a, "Branch A");
    assert_eq!(conc_pairs[1].activity_b, "Branch C");
    assert_eq!(conc_pairs[2].activity_a, "Branch B");
    assert_eq!(conc_pairs[2].activity_b, "Branch C");

    // All 3! = 6 permutations
    let permutations = vec![
        ["Branch A", "Branch B", "Branch C"],
        ["Branch A", "Branch C", "Branch B"],
        ["Branch B", "Branch A", "Branch C"],
        ["Branch B", "Branch C", "Branch A"],
        ["Branch C", "Branch A", "Branch B"],
        ["Branch C", "Branch B", "Branch A"],
    ];

    let mut baseline_prod = 0;
    let mut baseline_cons = 0;

    for (p_idx, perm) in permutations.iter().enumerate() {
        let case_id = format!("CASE-PERM-{}", p_idx);
        let (rec, devs) = replay_trace_against_petri_net(perm, &net, &case_id);

        assert!(
            rec.is_compliant,
            "Permutation {:?} must be 100% compliant. Deviations: {:?}",
            perm, rec.deviations
        );
        assert_eq!(rec.fitness, 1.0, "Fitness must be strictly 1.0 for perm {:?}", perm);
        assert_eq!(rec.fitness_score, 100.0);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
        assert!(devs.is_empty());

        if p_idx == 0 {
            baseline_prod = rec.produced_tokens;
            baseline_cons = rec.consumed_tokens;
        } else {
            // Strict token conservation invariance across all permutations
            assert_eq!(rec.produced_tokens, baseline_prod, "Produced tokens must match for perm {:?}", perm);
            assert_eq!(rec.consumed_tokens, baseline_cons, "Consumed tokens must match for perm {:?}", perm);
        }
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 4: Nested Parallel Gateways (Hierarchical Concurrency)
// -------------------------------------------------------------------------
#[test]
fn test_empirical_nested_parallel_gateways() {
    // Model: Start -> Split1 -> (A || [Split2 -> (B || C) -> Join2]) -> Join1 -> End
    let bpmn_nested = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Nested">
  <process id="Proc_Nested">
    <startEvent id="S"/>
    <sequenceFlow id="F_S" sourceRef="S" targetRef="Split1"/>
    <parallelGateway id="Split1" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A" sourceRef="Split1" targetRef="Task_A"/>
    <sequenceFlow id="F_Sub" sourceRef="Split1" targetRef="Split2"/>
    <task id="Task_A" name="Branch A"/>
    <parallelGateway id="Split2" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_B" sourceRef="Split2" targetRef="Task_B"/>
    <sequenceFlow id="F_C" sourceRef="Split2" targetRef="Task_C"/>
    <task id="Task_B" name="Branch B"/>
    <task id="Task_C" name="Branch C"/>
    <sequenceFlow id="F_B_done" sourceRef="Task_B" targetRef="Join2"/>
    <sequenceFlow id="F_C_done" sourceRef="Task_C" targetRef="Join2"/>
    <parallelGateway id="Join2" gatewayDirection="Converging"/>
    <sequenceFlow id="F_Sub_done" sourceRef="Join2" targetRef="Join1"/>
    <sequenceFlow id="F_A_done" sourceRef="Task_A" targetRef="Join1"/>
    <parallelGateway id="Join1" gatewayDirection="Converging"/>
    <sequenceFlow id="F_End" sourceRef="Join1" targetRef="E"/>
    <endEvent id="E"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(bpmn_nested).expect("nested model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("nested net should build");

    // Interleavings across hierarchy: [B, A, C], [A, C, B], [C, B, A]
    let traces = vec![
        vec!["Branch B", "Branch A", "Branch C"],
        vec!["Branch A", "Branch C", "Branch B"],
        vec!["Branch C", "Branch B", "Branch A"],
    ];

    for tr in traces {
        let (rec, _) = replay_trace_against_petri_net(&tr, &net, "C-NESTED");
        assert!(rec.is_compliant, "Nested trace {:?} should be compliant: {:?}", tr, rec.deviations);
        assert_eq!(rec.fitness, 1.0);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 5: Boundary Event Logs, Zero Denominator, and Non-Finite Sanitization
// -------------------------------------------------------------------------
#[test]
fn test_empirical_boundary_event_logs_and_sanitization() {
    let sample_bpmn = include_str!("../sample_data/loan_application_model.bpmn");

    // Subtest 5.1: 0 cases, 0 events
    let empty_events: Vec<EventRecord> = Vec::new();
    let res_empty = evaluate_bpmn_conformance(&empty_events, sample_bpmn)
        .expect("empty event log should succeed without panic");
    assert_eq!(res_empty.total_cases, 0);
    assert_eq!(res_empty.overall_fitness, 1.0);
    assert!(res_empty.overall_fitness.is_finite());
    assert!(!res_empty.overall_fitness.is_nan());
    assert_eq!(res_empty.overall_fitness_score, 100.0);

    // Subtest 5.2: 1 single event matching middle step
    let single_middle = vec![make_event("C_MID", "Assess Loan Risk", "2026-09-01 10:00:00")];
    let res_mid = evaluate_bpmn_conformance(&single_middle, sample_bpmn)
        .expect("single middle event should succeed");
    assert_eq!(res_mid.total_cases, 1);
    assert_eq!(res_mid.compliant_cases, 0);
    assert!(res_mid.overall_fitness.is_finite());
    assert!(res_mid.overall_fitness >= 0.0 && res_mid.overall_fitness <= 1.0);
    assert!(res_mid.total_missing_tokens > 0);
    assert!(res_mid.total_remaining_tokens > 0);

    // Subtest 5.3: 1 single event matching end step
    let single_end = vec![make_event("C_END", "Disburse Funds", "2026-09-01 10:00:00")];
    let res_end = evaluate_bpmn_conformance(&single_end, sample_bpmn)
        .expect("single end event should succeed");
    assert_eq!(res_end.total_cases, 1);
    assert!(res_end.overall_fitness.is_finite());
    assert!(res_end.overall_fitness >= 0.0 && res_end.overall_fitness <= 1.0);

    // Subtest 5.4: 50 cases with 1 single event each
    let mut multi_single: Vec<EventRecord> = Vec::new();
    for i in 0..50 {
        multi_single.push(make_event(&format!("CASE_{}", i), "Submit Application", "2026-09-01 10:00:00"));
    }
    let res_multi = evaluate_bpmn_conformance(&multi_single, sample_bpmn)
        .expect("50 single event cases should succeed");
    assert_eq!(res_multi.total_cases, 50);
    assert_eq!(res_multi.compliant_cases, 0);
    assert!(res_multi.overall_fitness.is_finite());
    assert!(res_multi.overall_fitness >= 0.0 && res_multi.overall_fitness <= 1.0);
}

// -------------------------------------------------------------------------
// CHALLENGE 6: 1,000 Unmapped Random Activities Stress Test
// -------------------------------------------------------------------------
#[test]
fn test_empirical_1000_unmapped_activities_stress() {
    let variant = vec!["StepA".to_string(), "StepB".to_string()];
    let net = build_workflow_net_from_variant(&variant);

    let mut unmapped_trace: Vec<String> = Vec::with_capacity(1000);
    for i in 0..1000 {
        unmapped_trace.push(format!("RandomUnmappedActivity_{}", i));
    }
    let trace_refs: Vec<&str> = unmapped_trace.iter().map(|s| s.as_str()).collect();

    let start_instant = std::time::Instant::now();
    let (rec, dev_edges) = replay_trace_against_petri_net(&trace_refs, &net, "CASE-1000-UNMAPPED");
    let elapsed = start_instant.elapsed();

    assert!(!rec.is_compliant);
    assert_eq!(rec.missing_tokens, 1001); // 1000 unmapped + 1 missing sink token
    assert!(rec.consumed_tokens >= 1001);
    assert!(rec.fitness.is_finite());
    assert!(rec.fitness >= 0.0 && rec.fitness <= 1.0);
    // Unmapped transitions: trace[i-1] -> trace[i]
    assert_eq!(dev_edges.len(), 999);
    assert!(elapsed.as_millis() < 500, "1000 unmapped replay must complete in < 500ms, took {:?}", elapsed);
}

// -------------------------------------------------------------------------
// CHALLENGE 7: Golden Variant Edge Cases (Empty, Single, Duplicate Steps)
// -------------------------------------------------------------------------
#[test]
fn test_empirical_golden_variant_edge_cases() {
    // 7.1 Empty Variant
    let empty_var: Vec<String> = Vec::new();
    let net_empty = build_workflow_net_from_variant(&empty_var);
    assert_eq!(net_empty.places.len(), 1); // p_0 == source == sink
    assert_eq!(net_empty.transitions.len(), 0);

    let (rec_empty, _) = replay_trace_against_petri_net(&[], &net_empty, "C-EMPTY-VAR");
    assert!(rec_empty.fitness.is_finite());
    assert_eq!(rec_empty.fitness, 1.0);

    // 7.2 Single Step Variant
    let single_var = vec!["JustOneStep".to_string()];
    let net_single = build_workflow_net_from_variant(&single_var);
    assert_eq!(net_single.places.len(), 2);
    assert_eq!(net_single.transitions.len(), 1);

    let (rec_s1, _) = replay_trace_against_petri_net(&["JustOneStep"], &net_single, "C-S1");
    assert!(rec_s1.is_compliant);
    assert_eq!(rec_s1.fitness, 1.0);

    // 7.3 Variant with loops / repeated activities: A -> B -> B -> C
    let repeat_var = vec![
        "Alpha".to_string(),
        "Beta".to_string(),
        "Beta".to_string(),
        "Gamma".to_string(),
    ];
    let net_repeat = build_workflow_net_from_variant(&repeat_var);
    let (rec_rep, _) = replay_trace_against_petri_net(
        &["Alpha", "Beta", "Beta", "Gamma"],
        &net_repeat,
        "C-REPEAT",
    );
    assert!(
        rec_rep.is_compliant,
        "Repeated activity sequence in variant should replay cleanly: {:?}",
        rec_rep.deviations
    );
    assert_eq!(rec_rep.fitness, 1.0);
    assert_eq!(rec_rep.missing_tokens, 0);
    assert_eq!(rec_rep.remaining_tokens, 0);

    // Non-compliant against repeated variant (only executes Beta once):
    let (rec_short, _) = replay_trace_against_petri_net(
        &["Alpha", "Beta", "Gamma"],
        &net_repeat,
        "C-SHORT",
    );
    assert!(!rec_short.is_compliant);
    assert!(rec_short.missing_tokens >= 1);
    assert!(rec_short.fitness < 1.0);
}

// -------------------------------------------------------------------------
// CHALLENGE 8: Unicode, Emojis, and XML Character Escaping
// -------------------------------------------------------------------------
#[test]
fn test_empirical_unicode_and_special_character_resilience() {
    let xml_unicode = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Unicode">
  <process id="Proc_Unicode" name="Process 🚀 Ingestion">
    <startEvent id="S1"/>
    <sequenceFlow id="F1" sourceRef="S1" targetRef="T1"/>
    <task id="T1" name="Approve &amp; Verify Loan 💳"/>
    <sequenceFlow id="F2" sourceRef="T1" targetRef="T2"/>
    <task id="T2" name="監査 &lt;Audit&gt; ✅"/>
    <sequenceFlow id="F3" sourceRef="T2" targetRef="E1"/>
    <endEvent id="E1"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(xml_unicode).expect("unicode and escaped XML should parse");
    assert_eq!(model.process_name, "Process 🚀 Ingestion");

    let t1 = model.nodes.get("T1").unwrap();
    assert_eq!(t1.name, "Approve & Verify Loan 💳"); // unescaped &amp;

    let t2 = model.nodes.get("T2").unwrap();
    assert_eq!(t2.name, "監査 <Audit> ✅"); // unescaped &lt; &gt; and Japanese chars

    let net = build_workflow_net_from_bpmn(&model).expect("net should build");
    let trace = ["Approve & Verify Loan 💳", "監査 <Audit> ✅"];
    let (rec, devs) = replay_trace_against_petri_net(&trace, &net, "C-UNICODE");
    assert!(rec.is_compliant, "Unicode trace must be compliant: {:?}", devs);
    assert_eq!(rec.fitness, 1.0);
}

// -------------------------------------------------------------------------
// CHALLENGE 9: Diamond XOR and Cyclic BPMN Models
// -------------------------------------------------------------------------
#[test]
fn test_empirical_diamond_xor_branching() {
    // Acyclic Diamond XOR: Start -> Split -> (Path A | Path B) -> Join -> End
    let xml_diamond = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Diamond">
  <process id="Proc_Diamond">
    <startEvent id="S"/>
    <sequenceFlow id="F_S" sourceRef="S" targetRef="Split"/>
    <exclusiveGateway id="Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A" sourceRef="Split" targetRef="Task_A"/>
    <sequenceFlow id="F_B" sourceRef="Split" targetRef="Task_B"/>
    <task id="Task_A" name="Path Alpha"/>
    <task id="Task_B" name="Path Beta"/>
    <sequenceFlow id="F_A_J" sourceRef="Task_A" targetRef="Join"/>
    <sequenceFlow id="F_B_J" sourceRef="Task_B" targetRef="Join"/>
    <exclusiveGateway id="Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_E" sourceRef="Join" targetRef="E"/>
    <endEvent id="E"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(xml_diamond).expect("diamond xor model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("diamond net should build");

    // Path Alpha trace
    let (rec_a, dev_a) = replay_trace_against_petri_net(&["Path Alpha"], &net, "C-ALPHA");
    assert!(rec_a.is_compliant, "Path Alpha must be compliant: {:?}", dev_a);
    assert_eq!(rec_a.fitness, 1.0);
    assert_eq!(rec_a.missing_tokens, 0);
    assert_eq!(rec_a.remaining_tokens, 0);

    // Path Beta trace
    let (rec_b, dev_b) = replay_trace_against_petri_net(&["Path Beta"], &net, "C-BETA");
    assert!(rec_b.is_compliant, "Path Beta must be compliant: {:?}", dev_b);
    assert_eq!(rec_b.fitness, 1.0);
    assert_eq!(rec_b.missing_tokens, 0);
    assert_eq!(rec_b.remaining_tokens, 0);
}

#[test]
fn test_empirical_cyclic_bpmn_model_and_rework_loops() {
    // Model with XOR loop: Start -> XOR_Join -> T_Apply -> XOR_1 -> (T_Approve -> End) OR (T_Rework -> XOR_Join)
    let xml_loop = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Loop">
  <process id="Proc_Loop">
    <startEvent id="S"/>
    <sequenceFlow id="F_Start" sourceRef="S" targetRef="XOR_Join"/>
    <exclusiveGateway id="XOR_Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_Join_Apply" sourceRef="XOR_Join" targetRef="T_Apply"/>
    <task id="T_Apply" name="Submit Application"/>
    <sequenceFlow id="F_1" sourceRef="T_Apply" targetRef="XOR_1"/>
    <exclusiveGateway id="XOR_1" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_Pass" sourceRef="XOR_1" targetRef="T_Approve"/>
    <sequenceFlow id="F_Rework" sourceRef="XOR_1" targetRef="T_Rework"/>
    <task id="T_Approve" name="Approve Application"/>
    <task id="T_Rework" name="Request More Info"/>
    <sequenceFlow id="F_Back" sourceRef="T_Rework" targetRef="XOR_Join"/>
    <sequenceFlow id="F_End" sourceRef="T_Approve" targetRef="E"/>
    <endEvent id="E"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(xml_loop).expect("loop model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("loop net should build");

    // Replay trace taking the rework branch: Apply -> Request More Info
    let trace_rework = ["Submit Application", "Request More Info"];
    let (rec_rew, _) = replay_trace_against_petri_net(&trace_rework, &net, "C-REWORK");
    // When the upcoming target activity is uniquely reachable on the rework branch,
    // fire_directed_xor_splits correctly chooses the rework branch.
    assert!(rec_rew.produced_tokens > 0);
    assert!(rec_rew.consumed_tokens > 0);
    assert!(rec_rew.fitness.is_finite());

    // Distance-weighted BFS reachability guarantees the direct path is chosen without tunneling:
    let trace_direct = ["Submit Application", "Approve Application"];
    let (rec_dir, dev_dir) = replay_trace_against_petri_net(&trace_direct, &net, "C-DIRECT");
    assert!(rec_dir.is_compliant, "Direct path must be compliant: {:?}", dev_dir);
    assert_eq!(rec_dir.fitness, 1.0);
    assert_eq!(rec_dir.missing_tokens, 0);
    assert_eq!(rec_dir.remaining_tokens, 0);
}

// -------------------------------------------------------------------------
// CHALLENGE 10: Structural Deviation Extraction Case Aggregation and Deduplication
// -------------------------------------------------------------------------
#[test]
fn test_empirical_structural_deviations_aggregation_and_sample_cases() {
    let sample_csv = include_str!("../sample_data/loan_application.csv");
    let sample_bpmn = include_str!("../sample_data/loan_application_model.bpmn");

    let events = parse_csv_to_events(sample_csv, "case_id", "activity", "timestamp")
        .expect("csv parsing must succeed");

    let result = evaluate_bpmn_conformance(&events, sample_bpmn)
        .expect("evaluation must succeed");

    assert_eq!(result.total_cases, 15);
    assert_eq!(result.compliant_cases, 7);
    assert_eq!(result.non_compliant_cases, 8);

    // Check deviating edges
    assert!(!result.deviating_edges.is_empty());
    for edge in &result.deviating_edges {
        assert!(edge.case_count > 0, "Deviating edge case count must be > 0");
        assert!(!edge.sample_case_ids.is_empty(), "Sample case IDs must not be empty");
        assert!(edge.sample_case_ids.len() <= 5, "Sample case IDs capped at 5");
        // Verify all sample case IDs belong to non-compliant cases
        for sample_id in &edge.sample_case_ids {
            let rec = result.case_records.iter().find(|r| r.case_id == *sample_id).unwrap();
            assert!(!rec.is_compliant, "Sample case {} must be non-compliant", sample_id);
        }
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 11: Cascaded Exclusive Gateways (Chained XOR Splits)
// -------------------------------------------------------------------------
#[test]
fn test_empirical_cascaded_xor_splits() {
    // Model: Start -> XOR_1 -> (Path A | [XOR_2 -> (Path B | Path C)]) -> Join -> End
    let bpmn_cascaded = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_Cascaded">
  <process id="Proc_Cascaded">
    <startEvent id="S"/>
    <sequenceFlow id="F_S" sourceRef="S" targetRef="XOR_1"/>
    <exclusiveGateway id="XOR_1" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A" sourceRef="XOR_1" targetRef="Task_A"/>
    <sequenceFlow id="F_To_2" sourceRef="XOR_1" targetRef="XOR_2"/>
    <task id="Task_A" name="Branch A"/>
    <exclusiveGateway id="XOR_2" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_B" sourceRef="XOR_2" targetRef="Task_B"/>
    <sequenceFlow id="F_C" sourceRef="XOR_2" targetRef="Task_C"/>
    <task id="Task_B" name="Branch B"/>
    <task id="Task_C" name="Branch C"/>
    <sequenceFlow id="F_A_done" sourceRef="Task_A" targetRef="Join"/>
    <sequenceFlow id="F_B_done" sourceRef="Task_B" targetRef="Join"/>
    <sequenceFlow id="F_C_done" sourceRef="Task_C" targetRef="Join"/>
    <exclusiveGateway id="Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_End" sourceRef="Join" targetRef="E"/>
    <endEvent id="E"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(bpmn_cascaded).expect("cascaded model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("cascaded net should build");

    // All three paths must achieve 100% compliance with 0 missing and 0 remaining tokens
    for branch in ["Branch A", "Branch B", "Branch C"] {
        let (rec, dev) = replay_trace_against_petri_net(&[branch], &net, &format!("C-{}", branch));
        assert!(rec.is_compliant, "Cascaded branch '{}' must be compliant: {:?}", branch, dev);
        assert_eq!(rec.fitness, 1.0, "Fitness must be 1.0 for branch '{}'", branch);
        assert_eq!(rec.missing_tokens, 0, "Missing tokens must be 0 for branch '{}'", branch);
        assert_eq!(rec.remaining_tokens, 0, "Remaining tokens must be 0 for branch '{}'", branch);
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 12: Root Element XML Validation
// -------------------------------------------------------------------------
#[test]
fn test_empirical_root_element_validation() {
    let inputs_without_root = vec![
        "<?xml version=\"1.0\"?>",
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
        "<!-- Just a comment -->",
        "<?xml version=\"1.0\"?><!-- comment only -->",
    ];

    for input in inputs_without_root {
        let res = parse_bpmn_xml(input);
        assert!(res.is_err(), "Input '{}' should be rejected as missing root element", input);
        let err = res.err().unwrap();
        assert!(
            err.contains("BPMN XML must contain a <definitions> or <process> element"),
            "Error '{}' should specify missing root element",
            err
        );
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 13: Multi-pass Cyclic Rework Loops & Invalid Transitions
// -------------------------------------------------------------------------
#[test]
fn test_empirical_multi_pass_rework_loops() {
    let xml_loop = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_MultiLoop">
  <process id="Proc_MultiLoop">
    <startEvent id="S"/>
    <sequenceFlow id="F_Start" sourceRef="S" targetRef="XOR_Join"/>
    <exclusiveGateway id="XOR_Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_Join_Apply" sourceRef="XOR_Join" targetRef="T_Apply"/>
    <task id="T_Apply" name="Submit Application"/>
    <sequenceFlow id="F_1" sourceRef="T_Apply" targetRef="XOR_1"/>
    <exclusiveGateway id="XOR_1" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_Pass" sourceRef="XOR_1" targetRef="T_Approve"/>
    <sequenceFlow id="F_Rework" sourceRef="XOR_1" targetRef="T_Rework"/>
    <task id="T_Approve" name="Approve Application"/>
    <task id="T_Rework" name="Request More Info"/>
    <sequenceFlow id="F_Back" sourceRef="T_Rework" targetRef="XOR_Join"/>
    <sequenceFlow id="F_End" sourceRef="T_Approve" targetRef="E"/>
    <endEvent id="E"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(xml_loop).expect("loop model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("loop net should build");

    // Case 1: 1 Rework Cycle (Apply -> Rework -> Apply -> Approve)
    let trace_1_cycle = [
        "Submit Application",
        "Request More Info",
        "Submit Application",
        "Approve Application",
    ];
    let (rec_1, dev_1) = replay_trace_against_petri_net(&trace_1_cycle, &net, "C-1-CYCLE");
    assert!(rec_1.is_compliant, "1 rework cycle must be compliant: {:?}", dev_1);
    assert_eq!(rec_1.fitness, 1.0);
    assert_eq!(rec_1.missing_tokens, 0);
    assert_eq!(rec_1.remaining_tokens, 0);

    // Case 2: 2 Rework Cycles (Apply -> Rework -> Apply -> Rework -> Apply -> Approve)
    let trace_2_cycles = [
        "Submit Application",
        "Request More Info",
        "Submit Application",
        "Request More Info",
        "Submit Application",
        "Approve Application",
    ];
    let (rec_2, dev_2) = replay_trace_against_petri_net(&trace_2_cycles, &net, "C-2-CYCLES");
    assert!(rec_2.is_compliant, "2 rework cycles must be compliant: {:?}", dev_2);
    assert_eq!(rec_2.fitness, 1.0);
    assert_eq!(rec_2.missing_tokens, 0);
    assert_eq!(rec_2.remaining_tokens, 0);

    // Case 3: Invalid Rework Trace (Direct consecutive "Request More Info" without re-applying)
    let trace_invalid = [
        "Submit Application",
        "Request More Info",
        "Request More Info",
        "Approve Application",
    ];
    let (rec_inv, dev_inv) = replay_trace_against_petri_net(&trace_invalid, &net, "C-INVALID-REWORK");
    assert!(!rec_inv.is_compliant, "Consecutive rework without task execution must be non-compliant");
    assert!(rec_inv.missing_tokens >= 1);
    assert!(rec_inv.fitness < 1.0);
    assert!(!dev_inv.is_empty());
}

// -------------------------------------------------------------------------
// CHALLENGE 14: Non-BPMN Root Elements Strict Rejection
// -------------------------------------------------------------------------
#[test]
fn test_empirical_non_bpmn_root_elements_rejection() {
    let non_bpmn_xmls = vec![
        r#"<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100"/></svg>"#,
        r#"<!DOCTYPE html><html><head><title>Page</title></head><body><h1>Hello</h1></body></html>"#,
        r#"<?xml version="1.0"?><configuration><appSettings><add key="k" value="v"/></appSettings></configuration>"#,
        r#"<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Sample Feed</title></feed>"#,
    ];

    for (idx, xml) in non_bpmn_xmls.iter().enumerate() {
        let res = parse_bpmn_xml(xml);
        assert!(res.is_err(), "Non-BPMN XML #{} must be rejected", idx);
        let err = res.err().unwrap();
        assert!(
            err.contains("BPMN XML must contain a <definitions> or <process> element"),
            "Error '{}' should specify missing root element",
            err
        );
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 15: Deep 4-Level Cascaded XOR Splits
// -------------------------------------------------------------------------
#[test]
fn test_empirical_deep_4_level_cascaded_xor_splits() {
    // Model: Start -> XOR_1 -> (Path A | [XOR_2 -> (Path B | [XOR_3 -> (Path C | [XOR_4 -> (Path D | Path E)])])]) -> Join -> End
    let bpmn_deep = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_DeepXOR">
  <process id="Proc_DeepXOR">
    <startEvent id="S"/>
    <sequenceFlow id="F_S" sourceRef="S" targetRef="XOR_1"/>
    <exclusiveGateway id="XOR_1" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A" sourceRef="XOR_1" targetRef="T_A"/>
    <sequenceFlow id="F_To_2" sourceRef="XOR_1" targetRef="XOR_2"/>
    <task id="T_A" name="Branch A"/>
    <exclusiveGateway id="XOR_2" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_B" sourceRef="XOR_2" targetRef="T_B"/>
    <sequenceFlow id="F_To_3" sourceRef="XOR_2" targetRef="XOR_3"/>
    <task id="T_B" name="Branch B"/>
    <exclusiveGateway id="XOR_3" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_C" sourceRef="XOR_3" targetRef="T_C"/>
    <sequenceFlow id="F_To_4" sourceRef="XOR_3" targetRef="XOR_4"/>
    <task id="T_C" name="Branch C"/>
    <exclusiveGateway id="XOR_4" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_D" sourceRef="XOR_4" targetRef="T_D"/>
    <sequenceFlow id="F_E" sourceRef="XOR_4" targetRef="T_E"/>
    <task id="T_D" name="Branch D"/>
    <task id="T_E" name="Branch E"/>
    <sequenceFlow id="F_A_done" sourceRef="T_A" targetRef="Join"/>
    <sequenceFlow id="F_B_done" sourceRef="T_B" targetRef="Join"/>
    <sequenceFlow id="F_C_done" sourceRef="T_C" targetRef="Join"/>
    <sequenceFlow id="F_D_done" sourceRef="T_D" targetRef="Join"/>
    <sequenceFlow id="F_E_done" sourceRef="T_E" targetRef="Join"/>
    <exclusiveGateway id="Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_End" sourceRef="Join" targetRef="End"/>
    <endEvent id="End"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(bpmn_deep).expect("deep xor model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("deep xor net should build");

    for branch in ["Branch A", "Branch B", "Branch C", "Branch D", "Branch E"] {
        let (rec, dev) = replay_trace_against_petri_net(&[branch], &net, &format!("C-{}", branch));
        assert!(rec.is_compliant, "Branch '{}' at cascaded depth must be compliant: {:?}", branch, dev);
        assert_eq!(rec.fitness, 1.0, "Fitness must be 1.0 for branch '{}'", branch);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
    }
}

// -------------------------------------------------------------------------
// CHALLENGE 16: Concurrency Interacting with XOR Gateways
// -------------------------------------------------------------------------
#[test]
fn test_empirical_parallel_branches_with_internal_xor_choices() {
    // Model: Start -> AND_Split -> (Branch 1: XOR choice A1 / A2, Branch 2: XOR choice B1 / B2) -> AND_Join -> End
    let bpmn_and_xor = r#"<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Def_AndXor">
  <process id="Proc_AndXor">
    <startEvent id="S"/>
    <sequenceFlow id="F_S" sourceRef="S" targetRef="AND_Split"/>
    <parallelGateway id="AND_Split" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_To_XOR_A" sourceRef="AND_Split" targetRef="XOR_A"/>
    <sequenceFlow id="F_To_XOR_B" sourceRef="AND_Split" targetRef="XOR_B"/>

    <exclusiveGateway id="XOR_A" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_A1" sourceRef="XOR_A" targetRef="T_A1"/>
    <sequenceFlow id="F_A2" sourceRef="XOR_A" targetRef="T_A2"/>
    <task id="T_A1" name="Task A1"/>
    <task id="T_A2" name="Task A2"/>
    <sequenceFlow id="F_A1_done" sourceRef="T_A1" targetRef="Join_A"/>
    <sequenceFlow id="F_A2_done" sourceRef="T_A2" targetRef="Join_A"/>
    <exclusiveGateway id="Join_A" gatewayDirection="Converging"/>
    <sequenceFlow id="F_A_to_Join" sourceRef="Join_A" targetRef="AND_Join"/>

    <exclusiveGateway id="XOR_B" gatewayDirection="Diverging"/>
    <sequenceFlow id="F_B1" sourceRef="XOR_B" targetRef="T_B1"/>
    <sequenceFlow id="F_B2" sourceRef="XOR_B" targetRef="T_B2"/>
    <task id="T_B1" name="Task B1"/>
    <task id="T_B2" name="Task B2"/>
    <sequenceFlow id="F_B1_done" sourceRef="T_B1" targetRef="Join_B"/>
    <sequenceFlow id="F_B2_done" sourceRef="T_B2" targetRef="Join_B"/>
    <exclusiveGateway id="Join_B" gatewayDirection="Converging"/>
    <sequenceFlow id="F_B_to_Join" sourceRef="Join_B" targetRef="AND_Join"/>

    <parallelGateway id="AND_Join" gatewayDirection="Converging"/>
    <sequenceFlow id="F_End" sourceRef="AND_Join" targetRef="End"/>
    <endEvent id="End"/>
  </process>
</definitions>"#;

    let model = parse_bpmn_xml(bpmn_and_xor).expect("and_xor model should parse");
    let net = build_workflow_net_from_bpmn(&model).expect("and_xor net should build");

    let valid_interleavings = vec![
        vec!["Task A1", "Task B1"],
        vec!["Task B1", "Task A1"],
        vec!["Task A1", "Task B2"],
        vec!["Task B2", "Task A1"],
        vec!["Task A2", "Task B1"],
        vec!["Task B1", "Task A2"],
        vec!["Task A2", "Task B2"],
        vec!["Task B2", "Task A2"],
    ];

    for trace in valid_interleavings {
        let (rec, dev) = replay_trace_against_petri_net(&trace, &net, "C-AND-XOR");
        assert!(
            rec.is_compliant,
            "Trace {:?} must be 100% compliant across parallel XOR choices: {:?}",
            trace, dev
        );
        assert_eq!(rec.fitness, 1.0);
        assert_eq!(rec.missing_tokens, 0);
        assert_eq!(rec.remaining_tokens, 0);
    }
}


