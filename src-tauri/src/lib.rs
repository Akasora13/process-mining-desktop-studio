pub mod process_mining;

use process_mining::ProcessModelResult;

#[tauri::command]
fn parse_and_compute_dfg(
    csv_content: String,
    case_col: String,
    activity_col: String,
    time_col: String,
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
) -> Result<ProcessModelResult, String> {
    let events = process_mining::parse_csv_to_events(&csv_content, &case_col, &activity_col, &time_col)?;
    process_mining::build_process_model(&events, activity_pct, path_pct, selected_variant)
}

#[tauri::command]
fn load_sample_dataset(
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
) -> Result<ProcessModelResult, String> {
    const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
    let events = process_mining::parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp")?;
    process_mining::build_process_model(&events, activity_pct, path_pct, selected_variant)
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
            load_sample_dataset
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
        let res = load_sample_dataset(1.0, 1.0, None).expect("sample dataset should load and build");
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
            1.0,
            1.0,
            None,
        ).expect("should parse dynamic csv and compute dfg");

        assert_eq!(res.summary.total_cases, 1);
        assert_eq!(res.summary.total_activities, 2);
        assert_eq!(res.edges.len(), 1);
        assert_eq!(res.edges[0].id, "Apply->Review");
    }
}

