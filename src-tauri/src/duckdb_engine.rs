use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use chrono::NaiveDateTime;
use duckdb::Connection;
use serde::{Deserialize, Serialize};

use crate::process_mining::{
    self, DfgNode, EventRecord, FilterCriteria, ProcessMiningSummary, ProcessModelResult,
    SimulationToken, TraceVariant, TransitionRecord,
};

static TEMP_CSV_COUNTER: AtomicUsize = AtomicUsize::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IngestionDiagnostic {
    pub is_success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_type: Option<String>,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line_number: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recommendation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawDataPageResult {
    pub events: Vec<EventRecord>,
    pub total_count: usize,
    pub filtered_count: usize,
    pub page_index: usize,
    pub page_size: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub custom_attribute_keys: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuckDbDatasetInfo {
    pub has_active_dataset: bool,
    pub total_events: usize,
    pub total_cases: usize,
    pub dataset_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub all_activities: Option<Vec<String>>,
}

pub struct DuckDbEngine {
    conn: Connection,
    has_active_dataset: bool,
    active_dataset_name: String,
    total_events: usize,
    total_cases: usize,
    case_column: String,
    activity_column: String,
    timestamp_column: String,
    resource_column: Option<String>,
    attribute_columns: Vec<String>,
    all_activities: Vec<String>,
}

impl DuckDbEngine {
    /// Creates a new in-memory DuckDB storage session.
    pub fn new() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("Failed to initialize DuckDB in-memory database: {}", e))?;
        Ok(Self {
            conn,
            has_active_dataset: false,
            active_dataset_name: String::new(),
            total_events: 0,
            total_cases: 0,
            case_column: "case_id".to_string(),
            activity_column: "activity".to_string(),
            timestamp_column: "timestamp".to_string(),
            resource_column: None,
            attribute_columns: Vec::new(),
            all_activities: Vec::new(),
        })
    }

    /// Ingests a CSV dataset via native file path (zero IPC transfer) or in-memory string fallback.
    pub fn ingest_dataset(
        &mut self,
        file_path: Option<&str>,
        csv_content: Option<&str>,
        case_col: &str,
        act_col: &str,
        time_col: &str,
        res_col: Option<&str>,
        dataset_name: Option<&str>,
    ) -> IngestionDiagnostic {
        let trimmed_case = case_col.trim();
        let trimmed_act = act_col.trim();
        let trimmed_time = time_col.trim();

        if trimmed_case.is_empty() || trimmed_act.is_empty() || trimmed_time.is_empty() {
            let missing = if trimmed_case.is_empty() {
                "case_id"
            } else if trimmed_act.is_empty() {
                "activity"
            } else {
                "timestamp"
            };
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("MISSING_REQUIRED_COLUMN".to_string()),
                message: format!("Required column identifier '{}' cannot be empty.", missing),
                line_number: Some(1),
                column_name: Some(missing.to_string()),
                recommendation: Some("Verify that your column mappings are configured correctly.".to_string()),
            };
        }

        // 1. Resolve path to read
        let (resolved_path, is_temp) = match (file_path, csv_content) {
            (Some(path), _) if !path.trim().is_empty() => {
                if !Path::new(path).exists() {
                    return IngestionDiagnostic {
                        is_success: false,
                        error_type: Some("FILE_NOT_FOUND".to_string()),
                        message: format!("CSV file does not exist at path: '{}'", path),
                        line_number: None,
                        column_name: None,
                        recommendation: Some("Please verify the file path and local permissions.".to_string()),
                    };
                }
                (path.to_string(), false)
            }
            (_, Some(content)) => {
                if content.trim().is_empty() {
                    return IngestionDiagnostic {
                        is_success: false,
                        error_type: Some("EMPTY_DATASET".to_string()),
                        message: "Dataset is empty or contains only whitespace.".to_string(),
                        line_number: None,
                        column_name: None,
                        recommendation: Some("Ensure the CSV file contains headers and valid event records.".to_string()),
                    };
                }
                let temp_id = TEMP_CSV_COUNTER.fetch_add(1, Ordering::Relaxed);
                let temp_path = std::env::temp_dir().join(format!("kiln_duckdb_ingest_{}_{}.csv", std::process::id(), temp_id));
                if let Err(e) = fs::write(&temp_path, content) {
                    return IngestionDiagnostic {
                        is_success: false,
                        error_type: Some("IO_ERROR".to_string()),
                        message: format!("Failed to write temporary buffer for DuckDB ingestion: {}", e),
                        line_number: None,
                        column_name: None,
                        recommendation: Some("Check free disk space and write permissions in your system temp directory.".to_string()),
                    };
                }
                (temp_path.to_string_lossy().to_string(), true)
            }
            _ => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("EMPTY_DATASET".to_string()),
                    message: "No CSV content or file path provided.".to_string(),
                    line_number: None,
                    column_name: None,
                    recommendation: Some("Please specify a valid CSV file path or content string.".to_string()),
                };
            }
        };

        // 2. Load into raw_events table via DuckDB read_csv_auto
        let normalized_path = resolved_path.replace('\\', "/");
        let load_query = format!(
            "CREATE OR REPLACE TABLE raw_events AS SELECT * FROM read_csv_auto('{}', header = true, all_varchar = true);",
            normalized_path.replace('\'', "''")
        );

        let exec_res = self.conn.execute_batch(&load_query);

        if is_temp {
            let _ = fs::remove_file(&resolved_path);
        }

        if let Err(err) = exec_res {
            return Self::diagnose_duckdb_error(&err.to_string(), trimmed_time);
        }

        // 3. Inspect raw_events schema and column existence
        let mut pragma_stmt = match self.conn.prepare("PRAGMA table_info('raw_events');") {
            Ok(stmt) => stmt,
            Err(e) => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("SCHEMA_ERROR".to_string()),
                    message: format!("Failed to inspect table schema: {}", e),
                    line_number: None,
                    column_name: None,
                    recommendation: Some("Verify that DuckDB can query the loaded dataset schema.".to_string()),
                };
            }
        };

        let column_names: Vec<String> = match pragma_stmt.query_map([], |row| row.get::<_, String>(1)) {
            Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
            Err(e) => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("SCHEMA_ERROR".to_string()),
                    message: format!("Failed to read table columns: {}", e),
                    line_number: None,
                    column_name: None,
                    recommendation: Some("Ensure the CSV headers are readable.".to_string()),
                };
            }
        };

        if column_names.is_empty() {
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("EMPTY_DATASET".to_string()),
                message: "No columns found in parsed CSV dataset.".to_string(),
                line_number: Some(1),
                column_name: None,
                recommendation: Some("Ensure the CSV contains valid column headers.".to_string()),
            };
        }

        // Helper to find column case-insensitively
        let find_col = |name: &str| -> Option<String> {
            let target = name.to_lowercase();
            column_names.iter().find(|c| c.to_lowercase() == target).cloned()
        };

        let resolved_case_col = match find_col(trimmed_case) {
            Some(c) => c,
            None => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("MISSING_REQUIRED_COLUMN".to_string()),
                    message: format!("Required Case ID column '{}' not found in CSV headers.", trimmed_case),
                    line_number: Some(1),
                    column_name: Some(trimmed_case.to_string()),
                    recommendation: Some(format!("Available columns: {}. Update your column mapping to match.", column_names.join(", "))),
                };
            }
        };

        let resolved_act_col = match find_col(trimmed_act) {
            Some(c) => c,
            None => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("MISSING_REQUIRED_COLUMN".to_string()),
                    message: format!("Required Activity column '{}' not found in CSV headers.", trimmed_act),
                    line_number: Some(1),
                    column_name: Some(trimmed_act.to_string()),
                    recommendation: Some(format!("Available columns: {}. Update your column mapping to match.", column_names.join(", "))),
                };
            }
        };

        let resolved_time_col = match find_col(trimmed_time) {
            Some(c) => c,
            None => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("MISSING_REQUIRED_COLUMN".to_string()),
                    message: format!("Required Timestamp column '{}' not found in CSV headers.", trimmed_time),
                    line_number: Some(1),
                    column_name: Some(trimmed_time.to_string()),
                    recommendation: Some(format!("Available columns: {}. Update your column mapping to match.", column_names.join(", "))),
                };
            }
        };

        // Split res_col on comma or semicolon and resolve matches
        let mut resolved_res_cols = Vec::new();
        if let Some(raw_res) = res_col {
            for part in raw_res.split(|c| c == ',' || c == ';') {
                let trimmed = part.trim();
                if !trimmed.is_empty() {
                    if let Some(matched) = find_col(trimmed) {
                        if !resolved_res_cols.contains(&matched) {
                            resolved_res_cols.push(matched);
                        }
                    }
                }
            }
        }

        // Identify custom attribute columns (excluding all resolved resource columns)
        let mut custom_cols = Vec::new();
        for col in &column_names {
            if col != &resolved_case_col
                && col != &resolved_act_col
                && col != &resolved_time_col
                && !resolved_res_cols.contains(col)
            {
                custom_cols.push(col.clone());
            }
        }

        // 4. Construct standardized `events` table
        let escape_ident = |id: &str| format!("\"{}\"", id.replace('"', "\"\""));

        let res_expr = match resolved_res_cols.len() {
            0 => "NULL::VARCHAR AS resource".to_string(),
            1 => format!("CAST({} AS VARCHAR) AS resource", escape_ident(&resolved_res_cols[0])),
            _ => {
                let casted: Vec<String> = resolved_res_cols
                    .iter()
                    .map(|c| format!("CAST({} AS VARCHAR)", escape_ident(c)))
                    .collect();
                format!("NULLIF(CONCAT_WS(' / ', {}), '') AS resource", casted.join(", "))
            }
        };

        let mut custom_select_parts = Vec::new();
        for c in &custom_cols {
            custom_select_parts.push(format!("CAST({} AS VARCHAR) AS {}", escape_ident(c), escape_ident(c)));
        }

        let custom_select_str = if custom_select_parts.is_empty() {
            String::new()
        } else {
            format!(", {}", custom_select_parts.join(", "))
        };

        let create_events_sql = format!(
            "CREATE OR REPLACE TABLE events AS
             SELECT
                 CAST({case} AS VARCHAR) AS case_id,
                 CAST({act} AS VARCHAR) AS activity,
                 TRY_CAST({time} AS TIMESTAMP) AS timestamp,
                 {res}
                 {custom}
             FROM raw_events;",
            case = escape_ident(&resolved_case_col),
            act = escape_ident(&resolved_act_col),
            time = escape_ident(&resolved_time_col),
            res = res_expr,
            custom = custom_select_str,
        );

        if let Err(e) = self.conn.execute_batch(&create_events_sql) {
            return Self::diagnose_duckdb_error(&e.to_string(), trimmed_time);
        }

        // 5. Verify total events and timestamp parsing success
        let count_row: (usize, usize) = match self.conn.query_row(
            "SELECT COUNT(*), COUNT(timestamp) FROM events;",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ) {
            Ok(pair) => pair,
            Err(e) => {
                return IngestionDiagnostic {
                    is_success: false,
                    error_type: Some("QUERY_ERROR".to_string()),
                    message: format!("Failed to count events in standardized table: {}", e),
                    line_number: None,
                    column_name: None,
                    recommendation: None,
                };
            }
        };

        let total_events = count_row.0;
        let valid_timestamps = count_row.1;

        if total_events == 0 {
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("EMPTY_DATASET".to_string()),
                message: "CSV dataset contained zero rows after ingestion.".to_string(),
                line_number: Some(1),
                column_name: None,
                recommendation: Some("Verify that the CSV file contains data rows beneath the header line.".to_string()),
            };
        }

        if valid_timestamps < total_events && total_events > 0 {
            let time_col_ident = escape_ident(&resolved_time_col);
            let find_query = format!(
                "SELECT row_number() OVER () AS rnum, {} FROM raw_events WHERE TRY_CAST({} AS TIMESTAMP) IS NULL LIMIT 1;",
                time_col_ident, time_col_ident
            );
            let (rnum, bad_val): (usize, Option<String>) = match self.conn.query_row(&find_query, [], |row| {
                let r: usize = row.get(0)?;
                let val: Option<String> = row.get(1)?;
                Ok((r, val))
            }) {
                Ok((r, val)) => (r + 1, val), // +1 because line 1 is the CSV header
                Err(_) => (2, None),
            };

            let bad_val_str = bad_val.unwrap_or_else(|| "NULL".to_string());
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("TimestampParseError".to_string()),
                message: format!(
                    "Failed to parse timestamp '{}' in column '{}' at line {}.",
                    bad_val_str, trimmed_time, rnum
                ),
                line_number: Some(rnum),
                column_name: Some(trimmed_time.to_string()),
                recommendation: Some(
                    "Ensure timestamp format is consistent (YYYY-MM-DD HH:mm:ss, ISO 8601, RFC 3339, or standard date formats).".to_string()
                ),
            };
        }

        let total_cases: usize = match self.conn.query_row(
            "SELECT COUNT(DISTINCT case_id) FROM events;",
            [],
            |row| row.get(0),
        ) {
            Ok(c) => c,
            Err(_) => 0,
        };

        let _ = self.conn.execute_batch("CREATE INDEX IF NOT EXISTS idx_events_ts ON events(timestamp);");

        // Cache distinct activities
        let all_activities: Vec<String> = match self.conn.prepare("SELECT DISTINCT activity FROM events ORDER BY activity ASC;") {
            Ok(mut stmt) => {
                match stmt.query_map([], |row| row.get::<_, String>(0)) {
                    Ok(rows) => rows.filter_map(|r| r.ok()).collect(),
                    Err(_) => Vec::new(),
                }
            }
            Err(_) => Vec::new(),
        };

        self.has_active_dataset = true;
        self.active_dataset_name = dataset_name.unwrap_or("dataset.csv").to_string();
        self.total_events = total_events;
        self.total_cases = total_cases;
        self.case_column = resolved_case_col;
        self.activity_column = resolved_act_col;
        self.timestamp_column = resolved_time_col;
        self.resource_column = if resolved_res_cols.is_empty() {
            None
        } else {
            Some(resolved_res_cols.join(";"))
        };
        self.attribute_columns = custom_cols;
        self.all_activities = all_activities;

        IngestionDiagnostic {
            is_success: true,
            error_type: None,
            message: format!(
                "Successfully ingested {} events across {} cases into DuckDB session cache.",
                total_events, total_cases
            ),
            line_number: None,
            column_name: None,
            recommendation: None,
        }
    }

    pub fn build_sql_filter_conditions(criteria: Option<&FilterCriteria>) -> Vec<String> {
        let Some(criteria) = criteria else {
            return Vec::new();
        };
        if criteria.is_empty() {
            return Vec::new();
        }

        let mut conds = Vec::new();

        // 1. case_ids
        if let Some(ref cids) = criteria.case_ids {
            if !cids.is_empty() {
                let list = cids
                    .iter()
                    .map(|c| format!("'{}'", c.replace('\'', "''")))
                    .collect::<Vec<_>>()
                    .join(", ");
                conds.push(format!("case_id IN ({})", list));
            }
        }

        // 2. mandatory_activities: case must contain each of these
        if let Some(ref acts) = criteria.mandatory_activities {
            for act in acts {
                conds.push(format!(
                    "case_id IN (SELECT case_id FROM events WHERE activity = '{}')",
                    act.replace('\'', "''")
                ));
            }
        }

        // 3. excluded_activities: case must not contain any of these
        if let Some(ref acts) = criteria.excluded_activities {
            if !acts.is_empty() {
                let list = acts
                    .iter()
                    .map(|a| format!("'{}'", a.replace('\'', "''")))
                    .collect::<Vec<_>>()
                    .join(", ");
                conds.push(format!(
                    "case_id NOT IN (SELECT case_id FROM events WHERE activity IN ({}))",
                    list
                ));
            }
        }

        // 4. start_activities: first activity in case must be in list
        if let Some(ref acts) = criteria.start_activities {
            if !acts.is_empty() {
                let list = acts
                    .iter()
                    .map(|a| format!("'{}'", a.replace('\'', "''")))
                    .collect::<Vec<_>>()
                    .join(", ");
                conds.push(format!(
                    "case_id IN (
                        SELECT case_id FROM (
                            SELECT case_id, FIRST_VALUE(activity) OVER (PARTITION BY case_id ORDER BY timestamp ASC) AS first_act FROM events
                        ) WHERE first_act IN ({})
                    )",
                    list
                ));
            }
        }

        // 5. end_activities: last activity in case must be in list
        if let Some(ref acts) = criteria.end_activities {
            if !acts.is_empty() {
                let list = acts
                    .iter()
                    .map(|a| format!("'{}'", a.replace('\'', "''")))
                    .collect::<Vec<_>>()
                    .join(", ");
                conds.push(format!(
                    "case_id IN (
                        SELECT case_id FROM (
                            SELECT case_id, FIRST_VALUE(activity) OVER (PARTITION BY case_id ORDER BY timestamp DESC) AS last_act FROM events
                        ) WHERE last_act IN ({})
                    )",
                    list
                ));
            }
        }

        // 6. date_range: [start_epoch, end_epoch]
        if let Some([start_ts, end_ts]) = criteria.date_range {
            conds.push(format!(
                "case_id IN (
                    SELECT case_id FROM events GROUP BY case_id HAVING CAST(EXTRACT(epoch FROM MAX(timestamp)) AS BIGINT) >= {} AND CAST(EXTRACT(epoch FROM MIN(timestamp)) AS BIGINT) <= {}
                )",
                start_ts, end_ts
            ));
        }

        // 7. duration bounds
        if let Some(min_dur) = criteria.min_duration_seconds {
            conds.push(format!(
                "case_id IN (
                    SELECT case_id FROM events GROUP BY case_id HAVING GREATEST(0.0, date_diff('millisecond', MIN(timestamp), MAX(timestamp))::DOUBLE / 1000.0) >= {}
                )",
                min_dur
            ));
        }
        if let Some(max_dur) = criteria.max_duration_seconds {
            conds.push(format!(
                "case_id IN (
                    SELECT case_id FROM events GROUP BY case_id HAVING GREATEST(0.0, date_diff('millisecond', MIN(timestamp), MAX(timestamp))::DOUBLE / 1000.0) <= {}
                )",
                max_dur
            ));
        }

        conds
    }

    pub fn build_sql_filter_where_clause(criteria: Option<&FilterCriteria>) -> String {
        let conds = Self::build_sql_filter_conditions(criteria);
        if conds.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conds.join(" AND "))
        }
    }

    /// Queries the ProcessModelResult with SQL slicing and windowed transition extractions via DuckDB LEAD(),
    /// executing the verified Dominant Backbone and Median Duration algorithms in Rust.
    pub fn query_process_model(
        &self,
        activity_pct: f64,
        path_pct: f64,
        selected_variant: Option<usize>,
        filter_criteria: Option<&FilterCriteria>,
    ) -> Result<ProcessModelResult, String> {
        if !self.has_active_dataset {
            return Err("No active dataset in DuckDB session cache. Ingest a dataset first.".to_string());
        }

        let where_clause = Self::build_sql_filter_where_clause(filter_criteria);

        // 1. Extract Summary & Trace Variants in SQL
        let variants_query = format!(
            "WITH filtered AS (
                SELECT case_id, activity, timestamp FROM events {where_clause}
            ),
            case_traces AS (
                SELECT
                    case_id,
                    string_agg(activity, '§' ORDER BY timestamp ASC) AS trace_key,
                    CASE WHEN COUNT(*) > 1 THEN
                        GREATEST(0.0, date_diff('millisecond', MIN(timestamp), MAX(timestamp))::DOUBLE / 1000.0)
                    ELSE 0.0 END AS case_duration
                FROM filtered
                GROUP BY case_id
            )
            SELECT
                trace_key,
                COUNT(*) AS case_count,
                AVG(case_duration) AS avg_duration,
                string_agg(case_id, ',' ORDER BY case_id ASC) AS sample_cases
            FROM case_traces
            GROUP BY trace_key
            ORDER BY case_count DESC, length(trace_key) ASC, trace_key ASC;"
        );

        let mut stmt_var = self.conn.prepare(&variants_query).map_err(|e| e.to_string())?;
        let var_rows = stmt_var.query_map([], |row| {
            let trace_key: String = row.get(0)?;
            let case_count: usize = row.get(1)?;
            let avg_duration: f64 = row.get(2).unwrap_or(0.0);
            let sample_cases: Option<String> = row.get(3)?;
            Ok((trace_key, case_count, avg_duration, sample_cases))
        }).map_err(|e| e.to_string())?;

        let mut variants: Vec<TraceVariant> = Vec::new();
        let mut total_cases = 0;
        let mut selected_trace_key: Option<String> = None;

        for (idx, r) in var_rows.enumerate() {
            let (trace_key, case_count, avg_duration, sample_cases) = r.map_err(|e| e.to_string())?;
            total_cases += case_count;

            let activities: Vec<String> = trace_key.split('§').map(|s| s.to_string()).collect();
            let sample_case_ids: Vec<String> = match sample_cases {
                Some(s) => s.split(',').take(10).map(|id| id.to_string()).collect(),
                None => Vec::new(),
            };

            let variant_id = idx + 1;
            if Some(variant_id) == selected_variant {
                selected_trace_key = Some(trace_key);
            }

            variants.push(TraceVariant {
                id: variant_id,
                activities,
                case_count,
                percentage: 0.0,
                sample_case_ids,
                avg_case_duration_seconds: avg_duration,
                human_avg_case_duration: process_mining::format_duration(avg_duration),
            });
        }

        if total_cases > 0 {
            for v in &mut variants {
                v.percentage = (v.case_count as f64 / total_cases as f64) * 100.0;
            }
        }

        // Summary metrics
        let summary_query = format!(
            "WITH filtered AS (
                SELECT case_id, activity, timestamp FROM events {where_clause}
            ),
            case_traces AS (
                SELECT
                    case_id,
                    CASE WHEN COUNT(*) > 1 THEN
                        GREATEST(0.0, date_diff('millisecond', MIN(timestamp), MAX(timestamp))::DOUBLE / 1000.0)
                    ELSE 0.0 END AS case_duration
                FROM filtered
                GROUP BY case_id
            )
            SELECT
                (SELECT COUNT(DISTINCT case_id) FROM filtered) AS total_cases,
                (SELECT COUNT(*) FROM filtered) AS total_events,
                (SELECT COUNT(DISTINCT activity) FROM filtered) AS total_activities,
                COALESCE((SELECT AVG(case_duration) FROM case_traces), 0.0) AS avg_duration;"
        );

        let (total_cases_sum, total_events_sum, total_activities_sum, avg_case_dur): (usize, usize, usize, f64) =
            self.conn.query_row(&summary_query, [], |row| {
                Ok((
                    row.get(0).unwrap_or(0),
                    row.get(1).unwrap_or(0),
                    row.get(2).unwrap_or(0),
                    row.get(3).unwrap_or(0.0),
                ))
            }).unwrap_or((0, 0, 0, 0.0));

        let summary = ProcessMiningSummary {
            total_cases: total_cases_sum,
            total_events: total_events_sum,
            total_activities: total_activities_sum,
            total_variants: variants.len(),
            avg_case_duration_seconds: avg_case_dur,
            human_avg_case_duration: process_mining::format_duration(avg_case_dur),
        };

        if total_events_sum == 0 {
            return Ok(ProcessModelResult {
                summary,
                nodes: Vec::new(),
                edges: Vec::new(),
                variants,
                edge_details: Some(Vec::new()),
                node_details: Some(Vec::new()),
                simulation_tokens: Some(Vec::new()),
                filter_criteria: None,
            });
        }

        // 2. Build effective WHERE clause if selected_variant is filtered
        let variant_filter_clause = if let Some(ref tk) = selected_trace_key {
            let escaped_tk = tk.replace('\'', "''");
            let prefix = if where_clause.is_empty() { "WHERE" } else { "AND" };
            format!(
                "{} case_id IN (
                    SELECT case_id FROM (
                        SELECT case_id, string_agg(activity, '§' ORDER BY timestamp ASC) AS tkey
                        FROM events {where_clause}
                        GROUP BY case_id
                    ) WHERE tkey = '{}'
                )",
                prefix, escaped_tk
            )
        } else {
            String::new()
        };

        let effective_where = if where_clause.is_empty() {
            if variant_filter_clause.is_empty() {
                String::new()
            } else {
                variant_filter_clause
            }
        } else if variant_filter_clause.is_empty() {
            where_clause
        } else {
            format!("{} {}", where_clause, variant_filter_clause)
        };

        // 3. Extract Node Frequencies & Start/End Flags in SQL
        let nodes_query = format!(
            "WITH filtered AS (
                SELECT case_id, activity, timestamp FROM events {effective_where}
            ),
            case_endpoints AS (
                SELECT
                    case_id,
                    FIRST_VALUE(activity) OVER (PARTITION BY case_id ORDER BY timestamp ASC) AS first_act,
                    FIRST_VALUE(activity) OVER (PARTITION BY case_id ORDER BY timestamp DESC) AS last_act
                FROM filtered
            ),
            start_nodes AS (SELECT DISTINCT first_act AS act FROM case_endpoints),
            end_nodes AS (SELECT DISTINCT last_act AS act FROM case_endpoints)
            SELECT
                f.activity,
                COUNT(*) AS absolute_frequency,
                COUNT(DISTINCT f.case_id) AS case_frequency,
                MAX(CASE WHEN s.act IS NOT NULL THEN 1 ELSE 0 END) AS is_start,
                MAX(CASE WHEN e.act IS NOT NULL THEN 1 ELSE 0 END) AS is_end
            FROM filtered f
            LEFT JOIN start_nodes s ON f.activity = s.act
            LEFT JOIN end_nodes e ON f.activity = e.act
            GROUP BY f.activity
            ORDER BY absolute_frequency DESC, f.activity ASC;"
        );

        let mut stmt_nodes = self.conn.prepare(&nodes_query).map_err(|e| e.to_string())?;
        let node_rows = stmt_nodes.query_map([], |row| {
            let act: String = row.get(0)?;
            let abs_freq: usize = row.get(1)?;
            let case_freq: usize = row.get(2)?;
            let is_start_int: i32 = row.get(3)?;
            let is_end_int: i32 = row.get(4)?;
            Ok(DfgNode {
                id: act.clone(),
                label: act,
                absolute_frequency: abs_freq,
                case_frequency: case_freq,
                is_start: is_start_int == 1,
                is_end: is_end_int == 1,
            })
        }).map_err(|e| e.to_string())?;

        let mut nodes: Vec<DfgNode> = Vec::new();
        for nr in node_rows {
            nodes.push(nr.map_err(|e| e.to_string())?);
        }

        // 4. Extract Windowed Transitions using LEAD()
        let transitions_query = format!(
            "WITH filtered AS (
                SELECT case_id, activity, timestamp FROM events {effective_where}
            ),
            ordered_events AS (
                SELECT
                    case_id,
                    activity AS source,
                    LEAD(activity) OVER (PARTITION BY case_id ORDER BY timestamp ASC) AS target,
                    timestamp AS source_time,
                    LEAD(timestamp) OVER (PARTITION BY case_id ORDER BY timestamp ASC) AS target_time
                FROM filtered
            ),
            transitions AS (
                SELECT
                    case_id,
                    source,
                    target,
                    GREATEST(0.0, date_diff('millisecond', source_time, target_time)::DOUBLE / 1000.0) AS duration_seconds
                FROM ordered_events
                WHERE target IS NOT NULL
            )
            SELECT
                source,
                target,
                COUNT(*) AS frequency,
                COUNT(DISTINCT case_id) AS case_count,
                COALESCE(MEDIAN(duration_seconds), 0.0) AS median_duration_seconds,
                COALESCE(AVG(duration_seconds), 0.0) AS mean_duration_seconds,
                COALESCE(MIN(duration_seconds), 0.0) AS min_duration_seconds,
                COALESCE(MAX(duration_seconds), 0.0) AS max_duration_seconds
            FROM transitions
            GROUP BY source, target
            ORDER BY frequency DESC, source ASC, target ASC;"
        );

        let mut stmt_trans = self.conn.prepare(&transitions_query).map_err(|e| e.to_string())?;
        let trans_rows = stmt_trans.query_map([], |row| {
            let source: String = row.get(0)?;
            let target: String = row.get(1)?;
            let frequency: usize = row.get(2)?;
            let case_count: usize = row.get(3)?;
            let median_duration_seconds: f64 = row.get(4)?;
            let mean_duration_seconds: f64 = row.get(5)?;
            let min_duration_seconds: f64 = row.get(6)?;
            let max_duration_seconds: f64 = row.get(7)?;
            Ok(TransitionRecord {
                source,
                target,
                frequency,
                case_count,
                median_duration_seconds,
                mean_duration_seconds,
                min_duration_seconds,
                max_duration_seconds,
            })
        }).map_err(|e| e.to_string())?;

        let mut transitions: Vec<TransitionRecord> = Vec::new();
        for tr in trans_rows {
            transitions.push(tr.map_err(|e| e.to_string())?);
        }

        // 5. Build ProcessModelResult via Rust Graph Engine
        let mut model = process_mining::build_process_model_from_transitions(
            summary,
            variants,
            nodes,
            transitions,
            activity_pct,
            path_pct,
            true,
            None,
        )?;

        // 6. Query Simulation Tokens in SQL for visible edges
        if !model.edges.is_empty() {
            let edge_conds: Vec<String> = model
                .edges
                .iter()
                .map(|e| {
                    format!(
                        "(source = '{}' AND target = '{}')",
                        e.source.replace('\'', "''"),
                        e.target.replace('\'', "''")
                    )
                })
                .collect();

            let tokens_query = format!(
                "WITH filtered AS (
                    SELECT case_id, activity, timestamp FROM events {effective_where}
                ),
                ordered AS (
                    SELECT
                        case_id,
                        activity AS source,
                        LEAD(activity) OVER (PARTITION BY case_id ORDER BY timestamp ASC) AS target,
                        timestamp AS source_time,
                        LEAD(timestamp) OVER (PARTITION BY case_id ORDER BY timestamp ASC) AS target_time
                    FROM filtered
                )
                SELECT
                    case_id,
                    source,
                    target,
                    CAST(EXTRACT(epoch FROM source_time) AS BIGINT) AS start_ts,
                    CAST(EXTRACT(epoch FROM target_time) AS BIGINT) AS end_ts,
                    GREATEST(0.0, date_diff('millisecond', source_time, target_time)::DOUBLE / 1000.0) AS dur
                FROM ordered
                WHERE target IS NOT NULL AND ({})
                ORDER BY start_ts ASC, end_ts ASC, case_id ASC
                LIMIT 10000;",
                edge_conds.join(" OR ")
            );

            if let Ok(mut stmt_tokens) = self.conn.prepare(&tokens_query) {
                if let Ok(token_rows) = stmt_tokens.query_map([], |row| {
                    let case_id: String = row.get(0)?;
                    let source_node: String = row.get(1)?;
                    let target_node: String = row.get(2)?;
                    let start_timestamp: i64 = row.get(3)?;
                    let end_timestamp: i64 = row.get(4)?;
                    let duration_seconds: f64 = row.get(5)?;
                    Ok(SimulationToken {
                        case_id,
                        source_node,
                        target_node,
                        start_timestamp,
                        end_timestamp,
                        duration_seconds,
                    })
                }) {
                    let mut tokens = Vec::new();
                    for t in token_rows.flatten() {
                        tokens.push(t);
                    }
                    model.simulation_tokens = Some(tokens);
                }
            }
        }

        Ok(model)
    }

    /// Queries server-side paginated event log records (`LIMIT limit OFFSET offset`) with global search, column filters, and sorting.
    pub fn query_page(
        &self,
        offset: usize,
        limit: usize,
        search: Option<&str>,
        column_filters: Option<&std::collections::HashMap<String, String>>,
        sort_column: Option<&str>,
        sort_direction: Option<&str>,
        filter_criteria: Option<&FilterCriteria>,
    ) -> Result<RawDataPageResult, String> {
        if !self.has_active_dataset {
            return Ok(RawDataPageResult {
                events: Vec::new(),
                total_count: 0,
                filtered_count: 0,
                page_index: 0,
                page_size: limit,
                custom_attribute_keys: Some(Vec::new()),
            });
        }

        let escape_ident = |id: &str| format!("\"{}\"", id.replace('"', "\"\""));

        // Build WHERE clause
        let mut where_clauses = Vec::new();
        let mut param_values: Vec<String> = Vec::new();

        if let Some(s) = search {
            let trimmed = s.trim();
            if !trimmed.is_empty() {
                let search_pattern = format!("%{}%", trimmed.to_lowercase());
                where_clauses.push(
                    "(LOWER(case_id) LIKE ? OR LOWER(activity) LIKE ? OR (resource IS NOT NULL AND LOWER(resource) LIKE ?))".to_string()
                );
                param_values.push(search_pattern.clone());
                param_values.push(search_pattern.clone());
                param_values.push(search_pattern);
            }
        }

        if let Some(col_filters) = column_filters {
            let mut sorted_keys: Vec<&String> = col_filters.keys().collect();
            sorted_keys.sort();
            for key in sorted_keys {
                if let Some(val) = col_filters.get(key) {
                    let trimmed = val.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let pattern = format!("%{}%", trimmed.to_lowercase());
                    match key.as_str() {
                        "case_id" => {
                            where_clauses.push("LOWER(CAST(case_id AS VARCHAR)) LIKE ?".to_string());
                            param_values.push(pattern);
                        }
                        "activity" => {
                            where_clauses.push("LOWER(CAST(activity AS VARCHAR)) LIKE ?".to_string());
                            param_values.push(pattern);
                        }
                        "resource" => {
                            where_clauses.push("(resource IS NOT NULL AND LOWER(CAST(resource AS VARCHAR)) LIKE ?)".to_string());
                            param_values.push(pattern);
                        }
                        "timestamp" => {
                            where_clauses.push("STRFTIME(timestamp, '%Y-%m-%d %H:%M:%S') LIKE ?".to_string());
                            param_values.push(format!("%{}%", trimmed));
                        }
                        custom_col => {
                            if let Some(valid_col) = self.attribute_columns.iter().find(|c| c.as_str() == custom_col) {
                                let escaped = escape_ident(valid_col);
                                where_clauses.push(format!("({} IS NOT NULL AND LOWER(CAST({} AS VARCHAR)) LIKE ?)", escaped, escaped));
                                param_values.push(pattern);
                            }
                        }
                    }
                }
            }
        }

        if let Some(criteria) = filter_criteria {
            where_clauses.extend(Self::build_sql_filter_conditions(Some(criteria)));
        }

        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        // Determine sanitized sort column and direction
        let valid_sort_col = match sort_column {
            Some("case_id") => "case_id",
            Some("activity") => "activity",
            Some("timestamp") => "timestamp",
            Some("resource") => "resource",
            Some(other) => {
                if self.attribute_columns.iter().any(|c| c == other) {
                    other
                } else {
                    "timestamp"
                }
            }
            None => "timestamp",
        };

        let valid_sort_dir = match sort_direction {
            Some(d) if d.eq_ignore_ascii_case("desc") => "DESC",
            _ => "ASC",
        };

        let order_by_sql = format!("ORDER BY {} {}", escape_ident(valid_sort_col), valid_sort_dir);

        // 1. Query filtered count
        let filtered_count: usize = if where_clauses.is_empty() {
            self.total_events
        } else {
            let count_sql = format!("SELECT COUNT(*) FROM events {};", where_sql);
            let mut count_stmt = self.conn.prepare(&count_sql).map_err(|e| e.to_string())?;
            let params_slice: Vec<&dyn duckdb::ToSql> = param_values.iter().map(|s| s as &dyn duckdb::ToSql).collect();
            count_stmt.query_row(params_slice.as_slice(), |row| row.get(0)).map_err(|e| e.to_string())?
        };

        // 2. Query paginated slice
        let mut select_cols = vec![
            "case_id".to_string(),
            "activity".to_string(),
            "strftime(timestamp, '%Y-%m-%dT%H:%M:%S')".to_string(),
            "resource".to_string(),
        ];
        for col in &self.attribute_columns {
            select_cols.push(escape_ident(col));
        }
        let select_clause = select_cols.join(", ");

        let page_sql = format!(
            "SELECT {} FROM events {} {} LIMIT ? OFFSET ?;",
            select_clause, where_sql, order_by_sql
        );

        let mut page_stmt = self.conn.prepare(&page_sql).map_err(|e| e.to_string())?;

        let mut page_params: Vec<&dyn duckdb::ToSql> = Vec::new();
        for p in &param_values {
            page_params.push(p);
        }
        let limit_val = limit as i64;
        let offset_val = offset as i64;
        page_params.push(&limit_val);
        page_params.push(&offset_val);

        let attr_cols = self.attribute_columns.clone();
        let rows = page_stmt.query_map(page_params.as_slice(), move |row| {
            let case_id: String = row.get(0)?;
            let activity: String = row.get(1)?;
            let time_str: Option<String> = row.get(2)?;
            let resource: Option<String> = row.get(3)?;
            let mut attributes = HashMap::new();
            for (idx, col) in attr_cols.iter().enumerate() {
                let val: Option<String> = row.get(4 + idx)?;
                if let Some(v) = val {
                    attributes.insert(col.clone(), v);
                }
            }
            Ok((case_id, activity, time_str, resource, attributes))
        }).map_err(|e| e.to_string())?;

        let mut events = Vec::new();
        for r in rows {
            let (case_id, activity, time_str, resource, attributes) = r.map_err(|e| e.to_string())?;
            let timestamp = match time_str {
                Some(ref s) => NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S")
                    .unwrap_or_else(|_| NaiveDateTime::default()),
                None => NaiveDateTime::default(),
            };
            events.push(EventRecord {
                case_id,
                activity,
                timestamp,
                resource,
                attributes,
            });
        }

        let page_index = if limit > 0 { offset / limit } else { 0 };

        Ok(RawDataPageResult {
            events,
            total_count: self.total_events,
            filtered_count,
            page_index,
            page_size: limit,
            custom_attribute_keys: Some(self.attribute_columns.clone()),
        })
    }

    /// Returns session dataset metadata.
    pub fn get_info(&self) -> DuckDbDatasetInfo {
        DuckDbDatasetInfo {
            has_active_dataset: self.has_active_dataset,
            total_events: self.total_events,
            total_cases: self.total_cases,
            dataset_name: self.active_dataset_name.clone(),
            all_activities: if self.all_activities.is_empty() {
                None
            } else {
                Some(self.all_activities.clone())
            },
        }
    }

    /// Returns all distinct activities present in the ingested dataset.
    pub fn get_all_activities(&self) -> Vec<String> {
        self.all_activities.clone()
    }

    /// Queries all events from the standardized `events` table with SQL slicing applied,
    /// ordered chronologically (`case_id ASC, timestamp ASC`).
    pub fn query_all_events(
        &self,
        filter_criteria: Option<&FilterCriteria>,
    ) -> Result<Vec<EventRecord>, String> {
        if !self.has_active_dataset {
            return Ok(Vec::new());
        }

        let where_clause = Self::build_sql_filter_where_clause(filter_criteria);

        let escape_ident = |id: &str| format!("\"{}\"", id.replace('"', "\"\""));

        let mut select_cols = vec![
            "case_id".to_string(),
            "activity".to_string(),
            "strftime(timestamp, '%Y-%m-%dT%H:%M:%S')".to_string(),
            "resource".to_string(),
        ];
        for col in &self.attribute_columns {
            select_cols.push(escape_ident(col));
        }
        let select_clause = select_cols.join(", ");

        let sql = format!(
            "SELECT {} FROM events {} ORDER BY case_id ASC, timestamp ASC;",
            select_clause, where_clause
        );

        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;

        let attr_cols = self.attribute_columns.clone();
        let rows = stmt.query_map([], move |row| {
            let case_id: String = row.get(0)?;
            let activity: String = row.get(1)?;
            let time_str: Option<String> = row.get(2)?;
            let resource: Option<String> = row.get(3)?;
            let mut attributes = HashMap::new();
            for (idx, col) in attr_cols.iter().enumerate() {
                let val: Option<String> = row.get(4 + idx)?;
                if let Some(v) = val {
                    attributes.insert(col.clone(), v);
                }
            }
            Ok((case_id, activity, time_str, resource, attributes))
        }).map_err(|e| e.to_string())?;

        let mut events = Vec::new();
        for r in rows {
            let (case_id, activity, time_str, resource, attributes) = r.map_err(|e| e.to_string())?;
            let timestamp = match time_str {
                Some(ref s) => NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S")
                    .unwrap_or_else(|_| NaiveDateTime::default()),
                None => NaiveDateTime::default(),
            };
            events.push(EventRecord {
                case_id,
                activity,
                timestamp,
                resource,
                attributes,
            });
        }

        Ok(events)
    }

    /// Parses raw DuckDB errors into human-readable actionable diagnostics.
    pub fn diagnose_duckdb_error(err_str: &str, time_col: &str) -> IngestionDiagnostic {
        let lower = err_str.to_lowercase();

        // 1. Timestamp parse error
        if lower.contains("timestamp") || lower.contains("could not convert string") || lower.contains("date") {
            let line_num = Self::extract_line_number(err_str);
            let col_name = Self::extract_column_name(err_str).unwrap_or_else(|| time_col.to_string());
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("TimestampParseError".to_string()),
                message: format!("Failed to parse timestamp in event log: {}", err_str),
                line_number: line_num,
                column_name: Some(col_name),
                recommendation: Some(
                    "Ensure timestamp format is consistent (YYYY-MM-DD HH:mm:ss, ISO 8601, RFC 3339).".to_string()
                ),
            };
        }

        // 2. Delimiter mismatch or ragged rows
        if lower.contains("delimiter") || lower.contains("expected") || lower.contains("columns") || lower.contains("parser") {
            let line_num = Self::extract_line_number(err_str);
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("PARSER_DELIMITER_MISMATCH".to_string()),
                message: format!("CSV delimiter mismatch or uneven column count: {}", err_str),
                line_number: line_num,
                column_name: None,
                recommendation: Some(
                    "Check that the delimiter is uniform across all rows and no unescaped quotes exist.".to_string()
                ),
            };
        }

        // 3. Column not found
        if lower.contains("not found") || lower.contains("binder") {
            let col_name = Self::extract_column_name(err_str);
            return IngestionDiagnostic {
                is_success: false,
                error_type: Some("MISSING_REQUIRED_COLUMN".to_string()),
                message: format!("Column resolution error: {}", err_str),
                line_number: Some(1),
                column_name: col_name,
                recommendation: Some("Verify that the column headers in your CSV match the configured column mappings.".to_string()),
            };
        }

        // 4. Default fallback
        IngestionDiagnostic {
            is_success: false,
            error_type: Some("DUCKDB_INGESTION_ERROR".to_string()),
            message: err_str.to_string(),
            line_number: Self::extract_line_number(err_str),
            column_name: Self::extract_column_name(err_str),
            recommendation: Some("Verify that the file is a valid CSV and is not corrupted.".to_string()),
        }
    }

    fn extract_line_number(err: &str) -> Option<usize> {
        let lower = err.to_lowercase();
        for pattern in &["line ", "line: ", "line #", "row ", "row: ", "row #", "line:", "row:"] {
            if let Some(pos) = lower.find(pattern) {
                let substr = &err[pos + pattern.len()..];
                let trimmed = substr.trim_start();
                let num_str: String = trimmed.chars().take_while(|c| c.is_ascii_digit()).collect();
                if let Ok(num) = num_str.parse::<usize>() {
                    if num > 0 {
                        return Some(num);
                    }
                }
            }
        }
        None
    }

    fn extract_column_name(err: &str) -> Option<String> {
        if let Some(start) = err.find('\'') {
            if let Some(end) = err[start + 1..].find('\'') {
                let candidate = &err[start + 1..start + 1 + end];
                if !candidate.trim().is_empty() && candidate.len() < 50 {
                    return Some(candidate.to_string());
                }
            }
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_duckdb_engine_initialization() {
        let engine = DuckDbEngine::new().expect("engine should initialize");
        let info = engine.get_info();
        assert!(!info.has_active_dataset);
        assert_eq!(info.total_events, 0);
        assert_eq!(info.total_cases, 0);
    }

    #[test]
    fn test_duckdb_engine_ingest_from_csv_string() {
        let mut engine = DuckDbEngine::new().expect("engine should initialize");
        let csv = "\
case_id,activity,timestamp,resource,loan_amount
C1,Apply,2026-09-01 10:00:00,System,10000
C1,Approve,2026-09-01 11:00:00,Alice,10000
C2,Apply,2026-09-01 12:00:00,System,20000
";
        let diag = engine.ingest_dataset(
            None,
            Some(csv),
            "case_id",
            "activity",
            "timestamp",
            Some("resource"),
            Some("test.csv"),
        );

        assert!(diag.is_success);
        let info = engine.get_info();
        assert!(info.has_active_dataset);
        assert_eq!(info.total_events, 3);
        assert_eq!(info.total_cases, 2);
    }

    #[test]
    fn test_duckdb_engine_query_page_and_sort() {
        let mut engine = DuckDbEngine::new().expect("engine should initialize");
        let csv = "\
case_id,activity,timestamp,resource
C1,Apply,2026-09-01 10:00:00,System
C1,Approve,2026-09-01 11:00:00,Alice
C2,Apply,2026-09-01 12:00:00,System
";
        let diag = engine.ingest_dataset(None, Some(csv), "case_id", "activity", "timestamp", Some("resource"), None);
        assert!(diag.is_success);

        let page = engine.query_page(0, 2, None, None, Some("case_id"), Some("asc"), None)
            .expect("should query page");

        assert_eq!(page.total_count, 3);
        assert_eq!(page.filtered_count, 3);
        assert_eq!(page.events.len(), 2);
    }

    #[test]
    fn test_duckdb_engine_query_page_column_filters() {
        let mut engine = DuckDbEngine::new().expect("engine should initialize");
        let csv = "\
case_id,activity,timestamp,resource,loan_amount
C1,Apply,2026-09-01 10:00:00,System,5000
C1,Approve,2026-09-01 11:00:00,Alice,5000
C2,Apply,2026-09-01 12:00:00,System,7500
C2,Reject,2026-09-02 09:30:00,Bob,7500
";
        let diag = engine.ingest_dataset(None, Some(csv), "case_id", "activity", "timestamp", Some("resource"), None);
        assert!(diag.is_success);

        // 1. Filter by case_id
        let mut filters = HashMap::new();
        filters.insert("case_id".to_string(), "C1".to_string());
        let page_c1 = engine.query_page(0, 50, None, Some(&filters), None, None, None).expect("filter case_id");
        assert_eq!(page_c1.filtered_count, 2);
        assert_eq!(page_c1.events.len(), 2);
        assert!(page_c1.events.iter().all(|e| e.case_id == "C1"));

        // 2. Filter conjunctively: case_id = C2 AND activity = reject
        filters.insert("case_id".to_string(), "C2".to_string());
        filters.insert("activity".to_string(), "Reject".to_string());
        let page_c2_rej = engine.query_page(0, 50, None, Some(&filters), None, None, None).expect("conjunction");
        assert_eq!(page_c2_rej.filtered_count, 1);
        assert_eq!(page_c2_rej.events[0].activity, "Reject");

        // 3. Dynamic custom column filter: loan_amount = 7500
        let mut custom_filters = HashMap::new();
        custom_filters.insert("loan_amount".to_string(), "7500".to_string());
        let page_custom = engine.query_page(0, 50, None, Some(&custom_filters), None, None, None).expect("custom filter");
        assert_eq!(page_custom.filtered_count, 2);
        assert_eq!(page_custom.events[0].attributes.get("loan_amount").map(|s| s.as_str()), Some("7500"));

        // 4. Timestamp substring filter: "2026-09-02"
        let mut time_filters = HashMap::new();
        time_filters.insert("timestamp".to_string(), "2026-09-02".to_string());
        let page_time = engine.query_page(0, 50, None, Some(&time_filters), None, None, None).expect("time filter");
        assert_eq!(page_time.filtered_count, 1);
        assert_eq!(page_time.events[0].case_id, "C2");

        // 5. Adversarial: SQL injection and malicious column identifier
        let mut malicious_filters = HashMap::new();
        malicious_filters.insert("case_id".to_string(), "' OR '1'='1".to_string());
        malicious_filters.insert("non_existent_col".to_string(), "injection".to_string());
        let page_injection = engine.query_page(0, 50, None, Some(&malicious_filters), None, None, None).expect("injection safe");
        assert_eq!(page_injection.filtered_count, 0); // No case has literal "' OR '1'='1"
    }

    #[test]
    fn test_duckdb_engine_missing_column_diagnostic() {
        let mut engine = DuckDbEngine::new().expect("engine should initialize");
        let csv = "case_id,action,timestamp\nC1,Apply,2026-09-01 10:00:00\n";
        let diag = engine.ingest_dataset(None, Some(csv), "case_id", "activity", "timestamp", None, None);

        assert!(!diag.is_success);
        assert_eq!(diag.error_type.as_deref(), Some("MISSING_REQUIRED_COLUMN"));
        assert!(diag.recommendation.is_some());
    }

    #[test]
    fn test_duckdb_engine_empty_csv_diagnostic() {
        let mut engine = DuckDbEngine::new().expect("engine should initialize");
        let diag = engine.ingest_dataset(None, Some("   \n\n  "), "case_id", "activity", "timestamp", None, None);

        assert!(!diag.is_success);
        assert_eq!(diag.error_type.as_deref(), Some("EMPTY_DATASET"));
    }
}
