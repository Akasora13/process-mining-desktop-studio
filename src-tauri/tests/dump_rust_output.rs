use app_lib::process_mining::*;

#[test]
fn dump_rust_loan_application() {
    const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
    let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").expect("parse loan app");
    
    // Config 1: Default (1.0, 1.0, None)
    let m1 = build_process_model(&events, 1.0, 1.0, None).expect("build model 1");
    let json1 = serde_json::to_string(&m1).unwrap();
    std::fs::write("target/rust_loan_model_default.json", &json1).unwrap();

    // Config 2: 50% activity, 50% path
    let m2 = build_process_model(&events, 0.5, 0.5, None).expect("build model 2");
    let json2 = serde_json::to_string(&m2).unwrap();
    std::fs::write("target/rust_loan_model_50pct.json", &json2).unwrap();

    // Config 3: Variant 1 filter
    let m3 = build_process_model(&events, 1.0, 1.0, Some(1)).expect("build model 3");
    let json3 = serde_json::to_string(&m3).unwrap();
    std::fs::write("target/rust_loan_model_v1.json", &json3).unwrap();
    
    println!("DUMP_SUCCESS: summary1={:?}", m1.summary);
}
