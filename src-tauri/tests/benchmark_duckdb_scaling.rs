use app_lib::duckdb_engine::DuckDbEngine;
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::time::Instant;

fn generate_synthetic_benchmark_csv(path: &PathBuf, target_events: usize) -> std::io::Result<usize> {
    let file = File::create(path)?;
    let mut writer = BufWriter::new(file);
    writeln!(writer, "case_id,activity,timestamp,resource,loan_amount,department")?;

    let activities = [
        "Submit Application",
        "Verify Identity & Documents",
        "Check Credit Score",
        "Assess Loan Risk",
        "Manager Approval",
        "Send Loan Offer",
        "Customer Accepted Offer",
        "Disburse Funds",
    ];
    let resources = [
        "Automated System",
        "Alice (Operations)",
        "Bob (Senior Analyst)",
        "Charlie (Risk Officer)",
        "David (Branch Manager)",
    ];

    let base_time = 1767254400; // 2026-01-01 08:00:00 UTC
    let mut written = 0;
    let mut case_idx = 1;

    while written < target_events {
        let case_id = format!("CASE-{}", case_idx);
        let mut event_time = base_time + (case_idx as i64) * 60;
        let loan_amount = 5000 + (case_idx % 50) * 1000;
        let dept = if case_idx % 2 == 0 { "Retail" } else { "Commercial" };

        for (s_idx, &activity) in activities.iter().enumerate() {
            if written >= target_events {
                break;
            }
            let resource = resources[s_idx % resources.len()];
            let dt = chrono::DateTime::from_timestamp(event_time, 0)
                .expect("valid timestamp")
                .naive_utc();
            let time_str = dt.format("%Y-%m-%d %H:%M:%S");

            writeln!(
                writer,
                "{},{},{},{},{},{}",
                case_id, activity, time_str, resource, loan_amount, dept
            )?;
            written += 1;
            event_time += (15 + (s_idx as i64) * 10) * 60;
        }
        case_idx += 1;
    }
    writer.flush()?;
    Ok(written)
}

#[test]
fn test_duckdb_scaling_benchmark_100k() {
    let target_events = 100_000;
    let temp_path = std::env::temp_dir().join(format!("kiln_bench_{}.csv", target_events));

    // 1. Generate synthetic CSV
    let t_gen = Instant::now();
    let written = generate_synthetic_benchmark_csv(&temp_path, target_events)
        .expect("should generate synthetic CSV");
    let gen_dur = t_gen.elapsed();
    assert_eq!(written, target_events);
    println!("✓ Generated {} events in {:.1}ms", target_events, gen_dur.as_secs_f64() * 1000.0);

    // 2. Initialize native DuckDbEngine & Ingest CSV via DuckDB read_csv_auto
    let mut engine = DuckDbEngine::new().expect("DuckDbEngine should initialize");
    let t_ingest = Instant::now();
    let diag = engine.ingest_dataset(
        Some(temp_path.to_str().unwrap()),
        None,
        "case_id",
        "activity",
        "timestamp",
        Some("resource"),
        Some("bench_100k.csv"),
    );
    let ingest_dur = t_ingest.elapsed();
    assert!(diag.is_success, "Ingestion must succeed: {:?}", diag.message);

    let info = engine.get_info();
    assert_eq!(info.total_events, target_events);
    assert!(info.total_cases > 0);

    // 3. Measure Server-Side Pagination
    // 3.1 Page 1 (offset 0, limit 50)
    let t_p1 = Instant::now();
    let p1 = engine.query_page(0, 50, None, None, None, None, None)
        .expect("should query page 1");
    let p1_dur = t_p1.elapsed();
    assert_eq!(p1.events.len(), 50);

    // 3.2 Mid Page
    let mid_offset = target_events / 2;
    let t_mid = Instant::now();
    let p_mid = engine.query_page(mid_offset, 50, None, None, None, None, None)
        .expect("should query mid page");
    let mid_dur = t_mid.elapsed();
    assert_eq!(p_mid.events.len(), 50);

    // 3.3 End Page
    let end_offset = target_events - 50;
    let t_end = Instant::now();
    let p_end = engine.query_page(end_offset, 50, None, None, None, None, None)
        .expect("should query end page");
    let _end_dur = t_end.elapsed();
    assert_eq!(p_end.events.len(), 50);

    // 3.4 SQL Global Search
    let t_search = Instant::now();
    let p_search = engine.query_page(0, 50, Some("CASE-10"), None, None, None, None)
        .expect("should execute global search");
    let search_dur = t_search.elapsed();
    assert!(p_search.filtered_count > 0);

    // 3.5 SQL Multi-Column Sort
    let t_sort = Instant::now();
    let p_sort = engine.query_page(0, 50, None, None, Some("timestamp"), Some("desc"), None)
        .expect("should execute sort");
    let _sort_dur = t_sort.elapsed();
    assert_eq!(p_sort.events.len(), 50);

    // 4. Measure SQL LEAD Process Model Recalculation
    let t_model = Instant::now();
    let model = engine.query_process_model(0.8, 0.5, None, None)
        .expect("should compute process model");
    let model_dur = t_model.elapsed();
    assert!(!model.nodes.is_empty());
    assert!(!model.edges.is_empty());

    // Clean up temporary file
    let _ = std::fs::remove_file(&temp_path);

    // Output Performance Report
    let throughput = (target_events as f64 / ingest_dur.as_secs_f64()) as u64;
    println!("\n===================================================================================================");
    println!("   GENUINE NATIVE DUCKDB SCALING BENCHMARK ({} EVENTS)", target_events);
    println!("===================================================================================================");
    println!("| Workload Tier   | Ingest (evt/s) | Page 1 Latency | Mid Page Latency | Search Latency | Model Recalc  |");
    println!("|-----------------|----------------|----------------|------------------|----------------|---------------|");
    println!(
        "| {:<15} | {:<14} | {:<14} | {:<16} | {:<14} | {:<13} |",
        format!("{}k Events", target_events / 1000),
        format!("{}/s", throughput),
        format!("{:.2}ms", p1_dur.as_secs_f64() * 1000.0),
        format!("{:.2}ms", mid_dur.as_secs_f64() * 1000.0),
        format!("{:.2}ms", search_dur.as_secs_f64() * 1000.0),
        format!("{:.2}ms", model_dur.as_secs_f64() * 1000.0),
    );
    println!("===================================================================================================\n");

    // Enterprise SLAs (calibrated for debug vs release profiles)
    let (max_p1, max_mid, max_search, max_model) = if cfg!(debug_assertions) {
        (100, 500, 500, 1500)
    } else {
        (50, 50, 100, 500)
    };

    assert!(throughput >= 50_000, "Ingestion throughput ({}/s) must exceed 50k events/sec", throughput);
    assert!(p1_dur.as_millis() < max_p1, "Page 1 latency ({:?}) must be under {}ms", p1_dur, max_p1);
    assert!(mid_dur.as_millis() < max_mid, "Mid-page latency ({:?}) must be under {}ms", mid_dur, max_mid);
    assert!(search_dur.as_millis() < max_search, "Search latency ({:?}) must be under {}ms", search_dur, max_search);
    assert!(model_dur.as_millis() < max_model, "Model recalc latency ({:?}) must be under {}ms", model_dur, max_model);
}
