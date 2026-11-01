use app_lib::process_mining::*;

const ADVERSARIAL_12_COL_CSV: &str = r#"Case_ID,Activity,Timestamp,Resource,Loan_Amount,Department,Risk_Score,Approved,Special_Notes,Empty_Col,Channel,Priority_Level,Escalated_Flag,Region_Code,Discount_Pct
CASE-101,Submit Application,2026-05-01 09:00:00,Agent Alpha,15000,Underwriting,0.85,true,"Initial submission via web; urgent",,Web,1,0,US-EAST-1,0.05
CASE-101,Assess Risk,2026-05-01 10:30:00,Risk Specialist,15000,Risk & Compliance,0.85,true,"Risk assessment passed: 审批通过 🚀",,Web,1,0,US-EAST-1,0.05
CASE-101,Perform Audit,2026-05-01 12:00:00,Lead Auditor,15000,Compliance,0.85,true,"Audit note with ""nested quotes"" and comma, ok",,Web,1,1,US-EAST-1,0.05
CASE-101,Approve Loan,2026-05-01 14:00:00,Senior Officer,15000,Underwriting,0.85,true,"Final approval (Kündigung & Überweisung)",,Web,1,1,US-EAST-1,0.05
CASE-101,Disburse Funds,2026-05-01 16:00:00,Treasury,15000,Finance,0.85,true,"Transfer completed #42-XYZ",,Web,1,0,US-EAST-1,0.05
CASE-102,Submit Application,2026-05-02 09:00:00,Agent Beta,45000.50,Retail Ops,0.12,false,"High loan amount request",,In-Branch (#42),4,1,EU-WEST-2,0.12
CASE-102,Assess Risk,2026-05-02 11:00:00,Risk Specialist,45000.50,Risk & Compliance,0.12,false,"Flagged for elevated risk",,In-Branch (#42),4,1,EU-WEST-2,0.12
CASE-102,Reject Loan,2026-05-02 13:00:00,Senior Officer,45000.50,Underwriting,0.12,false,"Rejection notice dispatched",,In-Branch (#42),4,1,EU-WEST-2,0.12
CASE-103,Submit Application,2026-05-03 10:00:00,Agent Alpha,0,Underwriting,0.50,true,"Zero-dollar testing case",,API-v2,2,0,APAC-SG,0.00
CASE-103,Assess Risk,2026-05-03 11:30:00,Risk Specialist,0,Risk & Compliance,0.50,true,"Zero risk confirmed",,API-v2,2,0,APAC-SG,0.00
CASE-103,Approve Loan,2026-05-03 12:45:00,Senior Officer,0,Underwriting,0.50,true,"Approved test",,API-v2,2,0,APAC-SG,0.00
CASE-103,Disburse Funds,2026-05-03 14:00:00,Treasury,0,Finance,0.50,true,"Zero disbursement logged",,API-v2,2,0,APAC-SG,0.00
"#;

#[test]
fn test_rust_dynamic_attributes_12_columns_ingestion() {
    let events = parse_csv_to_events_with_resources(
        ADVERSARIAL_12_COL_CSV,
        "Case_ID",
        "Activity",
        "Timestamp",
        Some(&["Resource"]),
    )
    .expect("Failed to parse 12-column CSV in Rust");

    assert_eq!(events.len(), 12, "All 12 events parsed");

    let ev0 = &events[0];
    assert_eq!(ev0.case_id, "CASE-101");
    assert_eq!(ev0.activity, "Submit Application");
    assert_eq!(ev0.resource.as_deref(), Some("Agent Alpha"));

    // Check non-core attribute presence
    let attrs = &ev0.attributes;
    assert_eq!(attrs.get("Loan_Amount").map(|s| s.as_str()), Some("15000"));
    assert_eq!(attrs.get("Department").map(|s| s.as_str()), Some("Underwriting"));
    assert_eq!(attrs.get("Risk_Score").map(|s| s.as_str()), Some("0.85"));
    assert_eq!(attrs.get("Approved").map(|s| s.as_str()), Some("true"));
    assert_eq!(attrs.get("Channel").map(|s| s.as_str()), Some("Web"));
    assert_eq!(attrs.get("Priority_Level").map(|s| s.as_str()), Some("1"));
    assert_eq!(attrs.get("Escalated_Flag").map(|s| s.as_str()), Some("0"));
    assert_eq!(attrs.get("Region_Code").map(|s| s.as_str()), Some("US-EAST-1"));
    assert_eq!(attrs.get("Discount_Pct").map(|s| s.as_str()), Some("0.05"));

    // Empty cell omitted
    assert!(!attrs.contains_key("Empty_Col"), "Empty_Col omitted from attributes map");

    // Unicode CJK and emoji preserved
    let ev1 = &events[1];
    assert_eq!(
        ev1.attributes.get("Special_Notes").map(|s| s.as_str()),
        Some("Risk assessment passed: 审批通过 🚀")
    );

    // Accented German characters preserved
    let ev3 = &events[3];
    assert_eq!(
        ev3.attributes.get("Special_Notes").map(|s| s.as_str()),
        Some("Final approval (Kündigung & Überweisung)")
    );

    // Nested quotes preserved
    let ev2 = &events[2];
    assert!(
        ev2.attributes.get("Special_Notes").unwrap().contains("nested quotes"),
        "Nested quotes preserved"
    );
}

#[test]
fn test_rust_transition_timing_attribute_propagation_and_overwrite() {
    let csv = r#"case_id,activity,timestamp,resource,src_attr,tgt_attr,shared_attr,step_num
C1,Start,2026-01-01 10:00:00,R1,FromStart,,StartVal,1
C1,Process,2026-01-01 10:30:00,R2,,FromProcess,ProcessVal,2
C1,Finish,2026-01-01 11:00:00,R3,,FromFinish,FinishVal,3
"#;

    let events = parse_csv_to_events_with_resources(
        csv,
        "case_id",
        "activity",
        "timestamp",
        Some(&["resource"]),
    )
    .expect("Parse events");

    let model = build_process_model_extended(&events, 1.0, 1.0, None, false)
        .expect("build model");

    let edge_details = model.edge_details.as_ref().expect("edge_details");

    // Find edge Start -> Process
    let edge_sp = edge_details
        .iter()
        .find(|e| e.source == "Start" && e.target == "Process")
        .expect("Start -> Process edge detail");

    let timings = &edge_sp.cases;
    assert_eq!(timings.len(), 1);
    let t_attrs = &timings[0].attributes;

    assert_eq!(t_attrs.get("src_attr").map(|s| s.as_str()), Some("FromStart"));
    assert_eq!(t_attrs.get("tgt_attr").map(|s| s.as_str()), Some("FromProcess"));
    // Target overrides source on shared_attr
    assert_eq!(t_attrs.get("shared_attr").map(|s| s.as_str()), Some("ProcessVal"));
    assert_eq!(t_attrs.get("step_num").map(|s| s.as_str()), Some("2"));
}

#[test]
fn test_rust_attribute_distributions_node_and_edge() {
    let test_csv = r#"case_id,activity,timestamp,resource,department,priority
C1,Assess,2026-01-01 10:00:00,R1,Underwriting,High
C2,Assess,2026-01-01 10:01:00,R1,Underwriting,High
C3,Assess,2026-01-01 10:02:00,R1,Underwriting,High
C4,Assess,2026-01-01 10:03:00,R1,Underwriting,High
C5,Assess,2026-01-01 10:04:00,R1,Underwriting,Low
C6,Assess,2026-01-01 10:05:00,R1,Risk,High
C7,Assess,2026-01-01 10:06:00,R1,Risk,High
C8,Assess,2026-01-01 10:07:00,R1,Risk,Low
C9,Assess,2026-01-01 10:08:00,R1,Compliance,Low
C10,Assess,2026-01-01 10:09:00,R1,Compliance,Low
"#;

    let events = parse_csv_to_events_with_resources(
        test_csv,
        "case_id",
        "activity",
        "timestamp",
        Some(&["resource"]),
    )
    .expect("Parse events");

    let model = build_process_model_extended(&events, 1.0, 1.0, None, false)
        .expect("build model");

    let node_details = model.node_details.as_ref().expect("node_details");
    let node_assess = node_details
        .iter()
        .find(|n| n.id == "Assess")
        .expect("Assess node detail");

    let attrs = node_assess.attributes.as_ref().expect("attributes exists");
    assert_eq!(attrs.len(), 2, "2 attributes (department, priority)");

    let dept = attrs.iter().find(|a| a.name == "department").expect("department dist");
    assert_eq!(dept.unique_count, 3, "3 unique departments");
    assert_eq!(dept.distribution.len(), 3);

    // Sorted descending by count
    assert_eq!(dept.distribution[0].value, "Underwriting");
    assert_eq!(dept.distribution[0].count, 5);
    assert_eq!(dept.distribution[0].percentage, Some(50.0));

    assert_eq!(dept.distribution[1].value, "Risk");
    assert_eq!(dept.distribution[1].count, 3);
    assert_eq!(dept.distribution[1].percentage, Some(30.0));

    assert_eq!(dept.distribution[2].value, "Compliance");
    assert_eq!(dept.distribution[2].count, 2);
    assert_eq!(dept.distribution[2].percentage, Some(20.0));

    let prio = attrs.iter().find(|a| a.name == "priority").expect("priority dist");
    assert_eq!(prio.unique_count, 2);
    assert_eq!(prio.distribution[0].value, "High");
    assert_eq!(prio.distribution[0].count, 6);
    assert_eq!(prio.distribution[0].percentage, Some(60.0));
    assert_eq!(prio.distribution[1].value, "Low");
    assert_eq!(prio.distribution[1].count, 4);
    assert_eq!(prio.distribution[1].percentage, Some(40.0));
}

#[test]
fn test_rust_dynamic_attributes_with_slicing_and_dominant_backbone() {
    let events = parse_csv_to_events_with_resources(
        ADVERSARIAL_12_COL_CSV,
        "Case_ID",
        "Activity",
        "Timestamp",
        Some(&["Resource"]),
    )
    .expect("Parse 12-col CSV");

    // Filter to cases that contain "Assess Risk"
    let criteria = FilterCriteria {
        mandatory_activities: Some(vec!["Assess Risk".to_string()]),
        ..Default::default()
    };

    let sliced = slice_event_log(&events, &criteria);
    assert_eq!(sliced.len(), 12, "All 3 cases contain Assess Risk");

    // Build model at 0% Path with Smart Sliders (Dominant Backbone Algorithm)
    let model = build_process_model_extended(&sliced, 1.0, 0.0, None, true)
        .expect("build model");

    // Zero disconnected islands: every kept node has incident edges
    for node in &model.nodes {
        let has_incident = model
            .edges
            .iter()
            .any(|e| e.source == node.id || e.target == node.id);
        assert!(
            has_incident,
            "Node '{}' must have at least one incident edge under Dominant Backbone at 0% path",
            node.id
        );
    }

    // Verify attribute distributions are populated on edge details under Dominant Backbone
    let edge_details = model.edge_details.as_ref().expect("edge_details");
    for edge_detail in edge_details {
        assert!(
            edge_detail.attributes.is_some(),
            "Edge detail '{}' must retain attribute distributions under Dominant Backbone",
            edge_detail.id
        );
    }
}
