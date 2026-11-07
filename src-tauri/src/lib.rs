pub mod conformance;
pub mod process_mining;

use process_mining::{FilterCriteria, ProcessModelResult};

#[tauri::command]
fn parse_and_compute_dfg(
    csv_content: String,
    case_col: String,
    activity_col: String,
    time_col: String,
    resource_col: Option<serde_json::Value>,
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
    filter_criteria: Option<FilterCriteria>,
) -> Result<ProcessModelResult, String> {
    let res_cols_vec: Vec<String> = match resource_col {
        Some(serde_json::Value::Array(arr)) => arr
            .into_iter()
            .filter_map(|v| v.as_str().map(|s| s.to_string()))
            .collect(),
        Some(serde_json::Value::String(s)) if !s.trim().is_empty() => s
            .split(|c| c == ',' || c == ';')
            .map(|part| part.trim().to_string())
            .filter(|part| !part.is_empty())
            .collect(),
        _ => Vec::new(),
    };

    let res_cols_refs: Vec<&str> = res_cols_vec.iter().map(|s| s.as_str()).collect();
    let res_cols_opt = if res_cols_refs.is_empty() {
        None
    } else {
        Some(res_cols_refs.as_slice())
    };

    let events = process_mining::parse_csv_to_events_with_resources(
        &csv_content,
        &case_col,
        &activity_col,
        &time_col,
        res_cols_opt,
    )?;
    let filtered_events = match filter_criteria {
        Some(ref criteria) if !criteria.is_empty() => process_mining::slice_event_log(&events, criteria),
        _ => events,
    };
    process_mining::build_process_model_extended(&filtered_events, activity_pct, path_pct, selected_variant, true)
}

#[tauri::command]
fn load_sample_dataset(
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
    filter_criteria: Option<FilterCriteria>,
) -> Result<ProcessModelResult, String> {
    const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
    let events = process_mining::parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp")?;
    let filtered_events = match filter_criteria {
        Some(ref criteria) if !criteria.is_empty() => process_mining::slice_event_log(&events, criteria),
        _ => events,
    };
    process_mining::build_process_model_extended(&filtered_events, activity_pct, path_pct, selected_variant, true)
}

#[tauri::command]
fn evaluate_conformance(
    csv_content: String,
    case_col: String,
    activity_col: String,
    time_col: String,
    rules: Vec<conformance::ConformanceRule>,
    filter_criteria: Option<FilterCriteria>,
) -> Result<conformance::ConformanceAuditResult, String> {
    let events = if csv_content.trim().is_empty() {
        const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
        process_mining::parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp")?
    } else {
        process_mining::parse_csv_to_events(&csv_content, &case_col, &activity_col, &time_col)?
    };

    let filtered_events = match filter_criteria {
        Some(ref criteria) if !criteria.is_empty() => process_mining::slice_event_log(&events, criteria),
        _ => events,
    };

    Ok(conformance::evaluate_conformance(&filtered_events, &rules))
}

#[tauri::command]
fn evaluate_sample_conformance(
    rules: Vec<conformance::ConformanceRule>,
    filter_criteria: Option<FilterCriteria>,
) -> Result<conformance::ConformanceAuditResult, String> {
    const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
    let events = process_mining::parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp")?;
    let filtered_events = match filter_criteria {
        Some(ref criteria) if !criteria.is_empty() => process_mining::slice_event_log(&events, criteria),
        _ => events,
    };
    Ok(conformance::evaluate_conformance(&filtered_events, &rules))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            parse_and_compute_dfg,
            load_sample_dataset,
            evaluate_conformance,
            evaluate_sample_conformance
        ])
        .setup(|_app| {
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ipc_load_sample_dataset() {
        let res = load_sample_dataset(1.0, 1.0, None, None).expect("sample dataset should load and build");
        assert_eq!(res.summary.total_cases, 15);
        assert_eq!(res.summary.total_variants, 6);
        assert!(!res.nodes.is_empty());
        assert!(!res.edges.is_empty());
    }

    #[test]
    fn test_ipc_parse_and_compute_dfg() {
        let csv = "\
ID,Step,Time
T1,Apply,2026-09-01 10:00:00
T1,Review,2026-09-01 10:30:00
";
        let res = parse_and_compute_dfg(
            csv.to_string(),
            "ID".to_string(),
            "Step".to_string(),
            "Time".to_string(),
            None,
            1.0,
            1.0,
            None,
            None,
        ).expect("should parse dynamic csv and compute dfg");

        assert_eq!(res.summary.total_cases, 1);
        assert_eq!(res.summary.total_activities, 2);
        assert_eq!(res.edges.len(), 1);
        assert_eq!(res.edges[0].id, "Apply->Review");
    }

    #[test]
    fn test_ipc_evaluate_conformance() {
        let csv = "\
case_id,activity,timestamp
C1,Submit,2026-09-01 10:00:00
C1,Approve,2026-09-01 11:00:00
";
        let rule = conformance::ConformanceRule {
            id: "R1".to_string(),
            name: "Submit mandatory".to_string(),
            rule_type: conformance::RuleType::Mandatory,
            activity_a: Some("Submit".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        };

        let res = evaluate_conformance(
            csv.to_string(),
            "case_id".to_string(),
            "activity".to_string(),
            "timestamp".to_string(),
            vec![rule],
            None,
        ).expect("should evaluate conformance via IPC command");

        assert_eq!(res.total_cases, 1);
        assert_eq!(res.overall_fitness, 1.0);
        assert_eq!(res.compliant_cases, 1);
        assert_eq!(res.total_violations, 0);
    }

    #[test]
    fn test_ipc_evaluate_sample_conformance() {
        let rule = conformance::ConformanceRule {
            id: "R1".to_string(),
            name: "Loan Application Processed".to_string(),
            rule_type: conformance::RuleType::Mandatory,
            activity_a: Some("Submit Application".to_string()),
            activity_b: None,
            max_duration_seconds: None,
            min_occurrences: Some(1),
            description: None,
            is_enabled: true,
            created_at: None,
        };

        let res = evaluate_sample_conformance(vec![rule], None)
            .expect("should evaluate sample dataset conformance");

        assert_eq!(res.total_cases, 15);
        assert_eq!(res.compliant_cases, 15);
        assert_eq!(res.overall_fitness, 1.0);
    }
}

