use std::collections::{HashMap, HashSet};
use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct EventRecord {
    pub case_id: String,
    pub activity: String,
    pub timestamp: NaiveDateTime,
    pub resource: Option<String>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub attributes: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DfgNode {
    pub id: String,
    pub label: String,
    pub absolute_frequency: usize,
    pub case_frequency: usize,
    pub is_start: bool,
    pub is_end: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DfgEdge {
    pub id: String,
    pub source: String,
    pub target: String,
    pub frequency: usize,
    pub mean_duration_seconds: f64,
    pub median_duration_seconds: f64,
    pub human_mean_duration: String,
    pub human_median_duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TraceVariant {
    pub id: usize,
    pub activities: Vec<String>,
    pub case_count: usize,
    pub percentage: f64,
    pub sample_case_ids: Vec<String>,
    pub avg_case_duration_seconds: f64,
    pub human_avg_case_duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProcessMiningSummary {
    pub total_cases: usize,
    pub total_events: usize,
    pub total_activities: usize,
    pub total_variants: usize,
    pub avg_case_duration_seconds: f64,
    pub human_avg_case_duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FilterCriteria {
    #[serde(default)]
    pub case_ids: Option<Vec<String>>,
    #[serde(default)]
    pub mandatory_activities: Option<Vec<String>>,
    #[serde(default)]
    pub excluded_activities: Option<Vec<String>>,
    #[serde(default)]
    pub start_activities: Option<Vec<String>>,
    #[serde(default)]
    pub end_activities: Option<Vec<String>>,
    #[serde(default)]
    pub date_range: Option<[i64; 2]>,
    #[serde(default)]
    pub min_duration_seconds: Option<f64>,
    #[serde(default)]
    pub max_duration_seconds: Option<f64>,
}

impl FilterCriteria {
    pub fn is_empty(&self) -> bool {
        self.case_ids.as_ref().map_or(true, |v| v.is_empty())
            && self.mandatory_activities.as_ref().map_or(true, |v| v.is_empty())
            && self.excluded_activities.as_ref().map_or(true, |v| v.is_empty())
            && self.start_activities.as_ref().map_or(true, |v| v.is_empty())
            && self.end_activities.as_ref().map_or(true, |v| v.is_empty())
            && self.date_range.is_none()
            && self.min_duration_seconds.is_none()
            && self.max_duration_seconds.is_none()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct ValueCount {
    pub value: String,
    pub count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub percentage: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AttributeDistribution {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    pub unique_count: usize,
    pub distribution: Vec<ValueCount>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct CaseTransitionTiming {
    pub case_id: String,
    pub start_time: String,
    pub end_time: String,
    pub duration_seconds: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resource: Option<String>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub attributes: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EdgeDetailMetrics {
    pub id: String,
    pub source: String,
    pub target: String,
    pub total_calls: usize,
    pub case_count: usize,
    pub case_pct: f64,
    pub median_duration_seconds: f64,
    pub mean_duration_seconds: f64,
    pub min_duration_seconds: f64,
    pub max_duration_seconds: f64,
    pub human_median_duration: String,
    pub human_mean_duration: String,
    pub human_min_duration: String,
    pub human_max_duration: String,
    pub severity: String,
    pub cases: Vec<CaseTransitionTiming>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attributes: Option<Vec<AttributeDistribution>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResourceCount {
    pub name: String,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NodeDetailMetrics {
    pub id: String,
    pub label: String,
    pub absolute_frequency: usize,
    pub case_count: usize,
    pub case_pct: f64,
    pub in_degree: usize,
    pub out_degree: usize,
    pub predecessors: Vec<String>,
    pub successors: Vec<String>,
    pub resources: Vec<ResourceCount>,
    pub case_ids: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub attributes: Option<Vec<AttributeDistribution>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TransitionRecord {
    pub source: String,
    pub target: String,
    pub frequency: usize,
    pub case_count: usize,
    pub median_duration_seconds: f64,
    pub mean_duration_seconds: f64,
    pub min_duration_seconds: f64,
    pub max_duration_seconds: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SimulationToken {
    pub case_id: String,
    pub source_node: String,
    pub target_node: String,
    pub start_timestamp: i64,
    pub end_timestamp: i64,
    pub duration_seconds: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectState {
    pub version: String,
    pub name: String,
    pub saved_at: String,
    pub raw_csv: String,
    pub filter_criteria: FilterCriteria,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProcessModelResult {
    pub summary: ProcessMiningSummary,
    pub nodes: Vec<DfgNode>,
    pub edges: Vec<DfgEdge>,
    pub variants: Vec<TraceVariant>,
    #[serde(default, rename = "edgeDetails", alias = "edge_details")]
    pub edge_details: Option<Vec<EdgeDetailMetrics>>,
    #[serde(default, rename = "nodeDetails", alias = "node_details")]
    pub node_details: Option<Vec<NodeDetailMetrics>>,
    #[serde(default, rename = "simulationTokens", alias = "simulation_tokens")]
    pub simulation_tokens: Option<Vec<SimulationToken>>,
    #[serde(default, rename = "filterCriteria", alias = "filter_criteria")]
    pub filter_criteria: Option<FilterCriteria>,
}

/// Formats duration in seconds into human readable representations:
/// e.g. "30s", "45m", "4h 15m", "3.2d".
pub fn format_duration(seconds: f64) -> String {
    if !seconds.is_finite() || seconds <= 0.0 {
        return "0s".to_string();
    }

    let total_secs = seconds.round() as u64;
    if total_secs < 60 {
        return format!("{}s", total_secs);
    }

    if total_secs < 3600 {
        let mins = total_secs / 60;
        let secs = total_secs % 60;
        if secs == 0 {
            format!("{}m", mins)
        } else {
            format!("{}m {}s", mins, secs)
        }
    } else if total_secs < 86400 {
        let hours = total_secs / 3600;
        let rem_secs = total_secs % 3600;
        let mins = (rem_secs as f64 / 60.0).round() as u64;
        let (hours, mins) = if mins == 60 {
            (hours + 1, 0)
        } else {
            (hours, mins)
        };
        if hours >= 24 {
            let days = total_secs as f64 / 86400.0;
            format!("{:.1}d", days)
        } else if mins == 0 {
            format!("{}h", hours)
        } else {
            format!("{}h {}m", hours, mins)
        }
    } else {
        let days = total_secs as f64 / 86400.0;
        format!("{:.1}d", days)
    }
}

/// Computes the median value of a slice of f64 durations.
pub fn calculate_median(durations: &[f64]) -> f64 {
    if durations.is_empty() {
        return 0.0;
    }
    let mut sorted = durations.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let len = sorted.len();
    if len % 2 == 1 {
        sorted[len / 2]
    } else {
        (sorted[len / 2 - 1] + sorted[len / 2]) / 2.0
    }
}

/// Parses date/time strings supporting ISO8601/RFC3339, standard formats, 12h AM/PM, epoch, and date-only strings.
pub fn parse_flexible_timestamp(val: &str) -> Result<NaiveDateTime, String> {
    let s = val.trim().trim_matches('"').trim_matches('\'').trim();
    if s.is_empty() {
        return Err("Empty timestamp".to_string());
    }

    // Try Unix epoch (seconds <= 10 digits, milliseconds <= 13 digits)
    if s.chars().all(|c| c.is_ascii_digit()) {
        if let Ok(epoch) = s.parse::<i64>() {
            if s.len() <= 10 && epoch > 0 {
                if let Some(dt) = chrono::DateTime::from_timestamp(epoch, 0) {
                    return Ok(dt.naive_local());
                }
            } else if s.len() <= 13 && epoch > 0 {
                let secs = epoch / 1000;
                let nsecs = ((epoch % 1000) * 1_000_000) as u32;
                if let Some(dt) = chrono::DateTime::from_timestamp(secs, nsecs) {
                    return Ok(dt.naive_local());
                }
            }
        }
    }

    // Try RFC3339 / ISO 8601 with timezone (e.g. 2026-09-01T08:30:00Z or +07:00)
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(s) {
        return Ok(dt.naive_local());
    }

    // Try RFC3339 where space is used instead of 'T' (e.g. "2026-09-01 08:30:00Z" or "+07:00")
    if s.contains(' ')
        && (s.ends_with('Z')
            || s.ends_with('z')
            || s.contains('+')
            || s.rfind('-').map(|i| i > 10).unwrap_or(false))
    {
        let rfc_candidate = s.replacen(' ', "T", 1);
        if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(&rfc_candidate) {
            return Ok(dt.naive_local());
        }
    }

    // Try DateTime with explicit timezone offsets
    let tz_formats = [
        "%Y-%m-%d %H:%M:%S%.f %z",
        "%Y-%m-%d %H:%M:%S %z",
        "%Y-%m-%d %H:%M:%S%.f%z",
        "%Y-%m-%d %H:%M:%S%z",
        "%Y/%m/%d %H:%M:%S %z",
        "%d/%m/%Y %H:%M:%S %z",
    ];
    for fmt in tz_formats {
        if let Ok(dt) = chrono::DateTime::parse_from_str(s, fmt) {
            return Ok(dt.naive_local());
        }
    }

    let formats = [
        // 24-hour formats
        "%Y-%m-%d %H:%M:%S%.f",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S%.f",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%dT%H:%M",
        "%d/%m/%Y %H:%M:%S%.f",
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M",
        "%m/%d/%Y %H:%M:%S%.f",
        "%m/%d/%Y %H:%M:%S",
        "%m/%d/%Y %H:%M",
        "%Y/%m/%d %H:%M:%S%.f",
        "%Y/%m/%d %H:%M:%S",
        "%Y/%m/%d %H:%M",
        "%d-%m-%Y %H:%M:%S%.f",
        "%d-%m-%Y %H:%M:%S",
        "%d-%m-%Y %H:%M",
        "%d.%m.%Y %H:%M:%S%.f",
        "%d.%m.%Y %H:%M:%S",
        "%d.%m.%Y %H:%M",
        "%Y.%m.%d %H:%M:%S",
        "%Y.%m.%d %H:%M",
        // 12-hour AM/PM formats
        "%Y-%m-%d %I:%M:%S %p",
        "%Y-%m-%d %I:%M %p",
        "%m/%d/%Y %I:%M:%S %p",
        "%m/%d/%Y %I:%M %p",
        "%d/%m/%Y %I:%M:%S %p",
        "%d/%m/%Y %I:%M %p",
    ];

    for fmt in formats {
        if let Ok(dt) = NaiveDateTime::parse_from_str(s, fmt) {
            return Ok(dt);
        }
    }

    // Try date-only formats (default to 00:00:00)
    let date_formats = [
        "%Y-%m-%d",
        "%d/%m/%Y",
        "%m/%d/%Y",
        "%Y/%m/%d",
        "%d-%m-%Y",
        "%d.%m.%Y",
        "%Y.%m.%d",
    ];

    for fmt in date_formats {
        if let Ok(d) = chrono::NaiveDate::parse_from_str(s, fmt) {
            if let Some(dt) = d.and_hms_opt(0, 0, 0) {
                return Ok(dt);
            }
        }
    }

    Err(format!("Unable to parse timestamp: '{}'", s))
}

fn strip_leading_blank_lines(s: &str) -> &str {
    let mut remainder = s;
    while let Some(line_end) = remainder.find('\n') {
        let line = &remainder[..line_end];
        if line.trim().is_empty() {
            remainder = &remainder[line_end + 1..];
        } else {
            break;
        }
    }
    remainder
}

fn detect_delimiter(csv_content: &str, case_col: &str, activity_col: &str) -> u8 {
    let clean = strip_leading_blank_lines(csv_content);
    let candidates = [b',', b';', b'\t', b'|'];

    // 1. If candidate delimiter parses headers containing case_col & activity_col, use it!
    for &delim in &candidates {
        let mut rdr = csv::ReaderBuilder::new()
            .delimiter(delim)
            .flexible(true)
            .trim(csv::Trim::All)
            .from_reader(clean.as_bytes());
        if let Ok(headers) = rdr.headers() {
            let has_case = headers.iter().any(|h| {
                let h_clean = h.trim().trim_matches('"').trim_matches('\'').trim().to_lowercase();
                h_clean == case_col.trim().trim_matches('"').trim_matches('\'').trim().to_lowercase()
            });
            let has_act = headers.iter().any(|h| {
                let h_clean = h.trim().trim_matches('"').trim_matches('\'').trim().to_lowercase();
                h_clean == activity_col.trim().trim_matches('"').trim_matches('\'').trim().to_lowercase()
            });
            if has_case && has_act {
                return delim;
            }
        }
    }

    // 2. Frequency fallback on the first line
    if let Some(first_line) = clean.lines().find(|l| !l.trim().is_empty()) {
        let mut counts = [
            (b',', first_line.chars().filter(|&c| c == ',').count()),
            (b';', first_line.chars().filter(|&c| c == ';').count()),
            (b'\t', first_line.chars().filter(|&c| c == '\t').count()),
            (b'|', first_line.chars().filter(|&c| c == '|').count()),
        ];
        counts.sort_by(|a, b| b.1.cmp(&a.1));
        if counts[0].1 > 0 {
            return counts[0].0;
        }
    }

    b','
}

fn clean_str(s: &str) -> &str {
    s.trim().trim_matches('"').trim_matches('\'').trim()
}

/// Parses a CSV string with dynamic column names for case_id, activity, and timestamp.
pub fn parse_csv_to_events(
    csv_content: &str,
    case_col: &str,
    activity_col: &str,
    time_col: &str,
) -> Result<Vec<EventRecord>, String> {
    parse_csv_to_events_with_resources(csv_content, case_col, activity_col, time_col, None)
}

pub fn parse_csv_to_events_with_resources(
    csv_content: &str,
    case_col: &str,
    activity_col: &str,
    time_col: &str,
    resource_cols: Option<&[&str]>,
) -> Result<Vec<EventRecord>, String> {
    let clean_csv = csv_content.strip_prefix('\u{feff}').unwrap_or(csv_content);
    let clean_csv = strip_leading_blank_lines(clean_csv);

    let delimiter = detect_delimiter(clean_csv, case_col, activity_col);

    let mut reader = csv::ReaderBuilder::new()
        .delimiter(delimiter)
        .flexible(true)
        .trim(csv::Trim::All)
        .from_reader(clean_csv.as_bytes());

    let headers = reader
        .headers()
        .map_err(|e| format!("Failed to read CSV headers: {}", e))?
        .clone();

    if headers.is_empty() {
        return Err("CSV headers are empty".to_string());
    }

    let find_col = |name: &str| -> Option<usize> {
        let target = clean_str(name);
        let target_lower = target.to_lowercase();
        // Exact match
        if let Some(idx) = headers.iter().position(|h| clean_str(h) == target) {
            return Some(idx);
        }
        // Case-insensitive match
        headers.iter().position(|h| clean_str(h).to_lowercase() == target_lower)
    };

    let case_idx = find_col(case_col).ok_or_else(|| {
        format!(
            "Case column '{}' not found in CSV headers: {:?}",
            case_col,
            headers.iter().collect::<Vec<_>>()
        )
    })?;
    let activity_idx = find_col(activity_col).ok_or_else(|| {
        format!(
            "Activity column '{}' not found in CSV headers: {:?}",
            activity_col,
            headers.iter().collect::<Vec<_>>()
        )
    })?;
    let time_idx = find_col(time_col).ok_or_else(|| {
        format!(
            "Timestamp column '{}' not found in CSV headers: {:?}",
            time_col,
            headers.iter().collect::<Vec<_>>()
        )
    })?;

    let mut resource_indices: Vec<usize> = Vec::new();
    if let Some(cols) = resource_cols {
        for col_name in cols {
            if let Some(idx) = find_col(col_name) {
                if !resource_indices.contains(&idx) {
                    resource_indices.push(idx);
                }
            }
        }
    }

    if resource_indices.is_empty() {
        for cand in &["resource", "org:resource", "user", "role", "staff_or_station"] {
            if let Some(idx) = find_col(cand) {
                if !resource_indices.contains(&idx) {
                    resource_indices.push(idx);
                    break;
                }
            }
        }
    }

    // Discover all non-core custom attribute column indices
    let mut attribute_indices: Vec<(String, usize)> = Vec::new();
    for (idx, header) in headers.iter().enumerate() {
        if idx != case_idx && idx != activity_idx && idx != time_idx && !resource_indices.contains(&idx) {
            let col_name = clean_str(header).to_string();
            if !col_name.is_empty() {
                attribute_indices.push((col_name, idx));
            }
        }
    }

    let mut records = Vec::new();
    for (row_idx, result) in reader.records().enumerate() {
        let record = match result {
            Ok(r) => r,
            Err(e) => return Err(format!("CSV row {} parsing error: {}", row_idx + 2, e)),
        };

        let case_id = record.get(case_idx).map(|s| s.trim()).unwrap_or("");
        let activity = record.get(activity_idx).map(|s| s.trim()).unwrap_or("");
        let time_str = record.get(time_idx).map(|s| s.trim()).unwrap_or("");

        // Skip completely blank lines
        if case_id.is_empty() && activity.is_empty() && time_str.is_empty() {
            continue;
        }

        if case_id.is_empty() {
            return Err(format!("Row {}: Missing case_id", row_idx + 2));
        }
        if activity.is_empty() {
            return Err(format!("Row {}: Missing activity", row_idx + 2));
        }
        if time_str.is_empty() {
            return Err(format!("Row {}: Missing timestamp", row_idx + 2));
        }

        let timestamp = parse_flexible_timestamp(time_str)
            .map_err(|e| format!("Row {}: {}", row_idx + 2, e))?;

        let mut collected_resources: Vec<String> = Vec::new();
        for &r_idx in &resource_indices {
            if let Some(raw_val) = record.get(r_idx) {
                let cleaned = clean_str(raw_val);
                if !cleaned.is_empty() {
                    for part in cleaned.split(|c| c == ',' || c == ';' || c == '/') {
                        let trimmed = part.trim();
                        if !trimmed.is_empty() && !collected_resources.iter().any(|existing| existing == trimmed) {
                            collected_resources.push(trimmed.to_string());
                        }
                    }
                }
            }
        }

        let resource = if !collected_resources.is_empty() {
            Some(collected_resources.join(", "))
        } else {
            None
        };

        let mut attributes: HashMap<String, String> = HashMap::new();
        for (col_name, attr_idx) in &attribute_indices {
            if let Some(raw_val) = record.get(*attr_idx) {
                let cleaned = clean_str(raw_val);
                if !cleaned.is_empty() {
                    attributes.insert(col_name.clone(), cleaned.to_string());
                }
            }
        }

        records.push(EventRecord {
            case_id: case_id.to_string(),
            activity: activity.to_string(),
            timestamp,
            resource,
            attributes,
        });
    }

    Ok(records)
}

/// Slices the event log according to multi-dimensional filter criteria.
/// Cases that do not satisfy all criteria are dropped completely as entire traces.
pub fn slice_event_log(events: &[EventRecord], criteria: &FilterCriteria) -> Vec<EventRecord> {
    if events.is_empty() || criteria.is_empty() {
        return events.to_vec();
    }

    let mut case_order: Vec<String> = Vec::new();
    let mut case_events_map: HashMap<String, Vec<&EventRecord>> = HashMap::new();

    for ev in events {
        if !case_events_map.contains_key(&ev.case_id) {
            case_order.push(ev.case_id.clone());
        }
        case_events_map.entry(ev.case_id.clone()).or_default().push(ev);
    }

    let case_ids_filter: Option<HashSet<&str>> = criteria
        .case_ids
        .as_ref()
        .map(|v| v.iter().map(|s| s.as_str()).collect());

    let mandatory_filter: Option<Vec<&str>> = criteria
        .mandatory_activities
        .as_ref()
        .map(|v| v.iter().map(|s| s.as_str()).collect());

    let excluded_filter: Option<HashSet<&str>> = criteria
        .excluded_activities
        .as_ref()
        .map(|v| v.iter().map(|s| s.as_str()).collect());

    let start_filter: Option<HashSet<&str>> = criteria
        .start_activities
        .as_ref()
        .map(|v| v.iter().map(|s| s.as_str()).collect());

    let end_filter: Option<HashSet<&str>> = criteria
        .end_activities
        .as_ref()
        .map(|v| v.iter().map(|s| s.as_str()).collect());

    let mut qualifying_cases: HashSet<String> = HashSet::new();

    for case_id in &case_order {
        let c_events = &case_events_map[case_id];
        if c_events.is_empty() {
            continue;
        }

        if let Some(ref set) = case_ids_filter {
            if !set.contains(case_id.as_str()) {
                continue;
            }
        }

        let mut sorted_events = c_events.clone();
        sorted_events.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));

        let first_act = &sorted_events.first().unwrap().activity;
        let last_act = &sorted_events.last().unwrap().activity;

        if let Some(ref set) = start_filter {
            if !set.contains(first_act.as_str()) {
                continue;
            }
        }

        if let Some(ref set) = end_filter {
            if !set.contains(last_act.as_str()) {
                continue;
            }
        }

        let case_acts: HashSet<&str> = sorted_events.iter().map(|e| e.activity.as_str()).collect();

        if let Some(ref req_acts) = mandatory_filter {
            if !req_acts.iter().all(|req| case_acts.contains(req)) {
                continue;
            }
        }

        if let Some(ref ex_acts) = excluded_filter {
            if ex_acts.iter().any(|ex| case_acts.contains(ex)) {
                continue;
            }
        }

        let first_ts = sorted_events.first().unwrap().timestamp.and_utc().timestamp();
        let last_ts = sorted_events.last().unwrap().timestamp.and_utc().timestamp();

        if let Some([start_ts, end_ts]) = criteria.date_range {
            if last_ts < start_ts || first_ts > end_ts {
                continue;
            }
        }

        let duration_secs = if sorted_events.len() > 1 {
            let start = sorted_events.first().unwrap().timestamp;
            let end = sorted_events.last().unwrap().timestamp;
            (end - start).num_milliseconds() as f64 / 1000.0
        } else {
            0.0
        };

        if let Some(min_dur) = criteria.min_duration_seconds {
            if duration_secs < min_dur {
                continue;
            }
        }

        if let Some(max_dur) = criteria.max_duration_seconds {
            if duration_secs > max_dur {
                continue;
            }
        }

        qualifying_cases.insert(case_id.clone());
    }

    events
        .iter()
        .filter(|e| qualifying_cases.contains(&e.case_id))
        .cloned()
        .collect()
}

/// Preserves legacy signature for existing tests and callers
pub fn build_process_model(
    events: &[EventRecord],
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
) -> Result<ProcessModelResult, String> {
    build_process_model_extended(events, activity_pct, path_pct, selected_variant, false)
}

/// Computes the active edges from candidate valid edges applying smart sliders and the Dominant Backbone algorithm
/// ensuring 0 disconnected islands at 0% Path.
pub fn compute_dominant_backbone_edges(
    valid_edges: &[DfgEdge],
    candidate_activities: &[String],
    kept_activities: &HashSet<String>,
    variants: &[TraceVariant],
    start_activities: &HashSet<String>,
    end_activities: &HashSet<String>,
    path_pct: f64,
    smart_sliders: bool,
) -> Vec<DfgEdge> {
    if smart_sliders {
        let mut hp_forward_set = HashSet::new();
        let mut pos_map: HashMap<String, f64> = HashMap::new();
        if !variants.is_empty() {
            let hp = &variants[0].activities;
            for (i, act) in hp.iter().enumerate() {
                pos_map.entry(act.clone()).or_insert(i as f64);
                if i + 1 < hp.len() && act != &hp[i + 1] {
                    hp_forward_set.insert((act.clone(), hp[i + 1].clone()));
                }
            }
        }

        for _ in 0..5 {
            for edge in valid_edges {
                if let Some(&src_pos) = pos_map.get(&edge.source) {
                    if !pos_map.contains_key(&edge.target) {
                        pos_map.insert(edge.target.clone(), src_pos + 0.5);
                    }
                }
                if let Some(&tgt_pos) = pos_map.get(&edge.target) {
                    if !pos_map.contains_key(&edge.source) {
                        pos_map.insert(edge.source.clone(), (tgt_pos - 0.5).max(0.0));
                    }
                }
            }
        }

        let mut e_hp_forward = Vec::new();
        let mut e_forward_branches = Vec::new();
        let mut e_rework = Vec::new();

        for edge in valid_edges {
            if hp_forward_set.contains(&(edge.source.clone(), edge.target.clone())) {
                e_hp_forward.push(edge.clone());
            } else {
                let src_pos = pos_map.get(&edge.source).copied().unwrap_or(999.0);
                let tgt_pos = pos_map.get(&edge.target).copied().unwrap_or(999.0);

                if edge.source == edge.target || src_pos >= tgt_pos {
                    e_rework.push(edge.clone());
                } else {
                    e_forward_branches.push(edge.clone());
                }
            }
        }

        e_forward_branches.sort_by(|a, b| {
            b.frequency.cmp(&a.frequency).then_with(|| a.id.cmp(&b.id))
        });
        e_rework.sort_by(|a, b| {
            b.frequency.cmp(&a.frequency).then_with(|| a.id.cmp(&b.id))
        });

        // Dominant Backbone Algorithm:
        let mut dominant_edge_ids: HashSet<String> = HashSet::new();
        let mut dominant_edges: Vec<DfgEdge> = Vec::new();

        let edge_comparator = |a: &&DfgEdge, b: &&DfgEdge| -> std::cmp::Ordering {
            // 1. Primary: Frequency descending
            if b.frequency != a.frequency {
                return b.frequency.cmp(&a.frequency);
            }
            // 2. Tie-break: Least recursive path
            let a_is_loop = a.source == a.target;
            let b_is_loop = b.source == b.target;
            let a_src_pos = pos_map.get(&a.source).copied().unwrap_or(999.0);
            let a_tgt_pos = pos_map.get(&a.target).copied().unwrap_or(999.0);
            let b_src_pos = pos_map.get(&b.source).copied().unwrap_or(999.0);
            let b_tgt_pos = pos_map.get(&b.target).copied().unwrap_or(999.0);
            let a_is_fwd = !a_is_loop && a_src_pos < a_tgt_pos;
            let b_is_fwd = !b_is_loop && b_src_pos < b_tgt_pos;

            let a_rec_score = if a_is_fwd { 0 } else if !a_is_loop { 1 } else { 2 };
            let b_rec_score = if b_is_fwd { 0 } else if !b_is_loop { 1 } else { 2 };
            if a_rec_score != b_rec_score {
                return a_rec_score.cmp(&b_rec_score);
            }

            // 3. Tie-break: Faster lead time
            let med_cmp = a.median_duration_seconds.partial_cmp(&b.median_duration_seconds).unwrap_or(std::cmp::Ordering::Equal);
            if med_cmp != std::cmp::Ordering::Equal {
                return med_cmp;
            }
            let mean_cmp = a.mean_duration_seconds.partial_cmp(&b.mean_duration_seconds).unwrap_or(std::cmp::Ordering::Equal);
            if mean_cmp != std::cmp::Ordering::Equal {
                return mean_cmp;
            }

            // 4. Deterministic edge ID ascending
            a.id.cmp(&b.id)
        };

        for act in candidate_activities {
            if !kept_activities.contains(act) {
                continue;
            }

            let is_start_node = start_activities.contains(act);
            let is_end_node = end_activities.contains(act);
            let is_pure_start = is_start_node && !is_end_node;
            let is_pure_end = is_end_node && !is_start_node;

            let mut candidate_out: Vec<&DfgEdge> = valid_edges
                .iter()
                .filter(|e| &e.source == act && kept_activities.contains(&e.target))
                .collect();

            let mut candidate_in: Vec<&DfgEdge> = valid_edges
                .iter()
                .filter(|e| &e.target == act && kept_activities.contains(&e.source))
                .collect();

            let needs_out = (!is_pure_end || candidate_in.is_empty()) && !candidate_out.is_empty();
            let needs_in = (!is_pure_start || candidate_out.is_empty()) && !candidate_in.is_empty();

            if needs_out {
                candidate_out.sort_by(edge_comparator);
                let best_out = candidate_out[0];
                if dominant_edge_ids.insert(best_out.id.clone()) {
                    dominant_edges.push(best_out.clone());
                }
            }

            if needs_in {
                candidate_in.sort_by(edge_comparator);
                let best_in = candidate_in[0];
                if dominant_edge_ids.insert(best_in.id.clone()) {
                    dominant_edges.push(best_in.clone());
                }
            }
        }

        let mut base_edges = e_hp_forward;
        for d_edge in dominant_edges {
            if !base_edges.iter().any(|e| e.id == d_edge.id) {
                base_edges.push(d_edge);
            }
        }

        let base_edge_ids: HashSet<String> = base_edges.iter().map(|e| e.id.clone()).collect();
        let remaining_forward: Vec<DfgEdge> = e_forward_branches
            .into_iter()
            .filter(|e| !base_edge_ids.contains(&e.id))
            .collect();
        let remaining_rework: Vec<DfgEdge> = e_rework
            .into_iter()
            .filter(|e| !base_edge_ids.contains(&e.id))
            .collect();

        let clamped_path_pct = if path_pct.is_finite() {
            path_pct.clamp(0.0, 1.0)
        } else {
            1.0
        };

        let mut kept_e = base_edges;
        if clamped_path_pct <= 0.5 {
            let alpha = clamped_path_pct / 0.5;
            let k_forward = ((remaining_forward.len() as f64) * alpha).round() as usize;
            let k_forward = k_forward.min(remaining_forward.len());
            kept_e.extend(remaining_forward[..k_forward].iter().cloned());
        } else {
            kept_e.extend(remaining_forward);
            let beta = (clamped_path_pct - 0.5) / 0.5;
            let k_rework = ((remaining_rework.len() as f64) * beta).round() as usize;
            let k_rework = k_rework.min(remaining_rework.len());
            kept_e.extend(remaining_rework[..k_rework].iter().cloned());
        }
        kept_e
    } else {
        let n_edges = valid_edges.len();
        let clamped_path_pct = if path_pct.is_finite() {
            path_pct.clamp(0.0, 1.0)
        } else {
            1.0
        };
        let mut keep_edge_count = ((n_edges as f64) * clamped_path_pct).round() as usize;
        if clamped_path_pct > 0.0 && keep_edge_count == 0 && n_edges > 0 {
            keep_edge_count = 1;
        }
        let keep_edge_count = keep_edge_count.min(n_edges);
        valid_edges[..keep_edge_count].to_vec()
    }
}

/// Builds the complete ProcessModelResult from DuckDB-aggregated transition cohorts
/// preserving 100% mathematical parity for Dominant Backbone and Smart Sliders.
pub fn build_process_model_from_transitions(
    summary: ProcessMiningSummary,
    variants: Vec<TraceVariant>,
    nodes: Vec<DfgNode>,
    transitions: Vec<TransitionRecord>,
    activity_pct: f64,
    path_pct: f64,
    smart_sliders: bool,
    simulation_tokens: Option<Vec<SimulationToken>>,
) -> Result<ProcessModelResult, String> {
    if nodes.is_empty() {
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

    // 1. Filter activities based on activity_pct with Happy Path floor
    let candidate_activities: Vec<String> = nodes.iter().map(|n| n.id.clone()).collect();
    let n_act = candidate_activities.len();
    let clamped_act_pct = if activity_pct.is_finite() {
        activity_pct.clamp(0.0, 1.0)
    } else {
        1.0
    };

    let kept_activities: HashSet<String> = if smart_sliders && !variants.is_empty() {
        let hp = &variants[0].activities;
        let hp_set: HashSet<String> = hp.iter().cloned().collect();
        let secondary: Vec<String> = candidate_activities
            .iter()
            .filter(|a| !hp_set.contains(*a))
            .cloned()
            .collect();
        let k_sec = ((secondary.len() as f64) * clamped_act_pct).ceil() as usize;
        let k_sec = k_sec.min(secondary.len());

        let mut kept = hp_set;
        for sec in &secondary[..k_sec] {
            kept.insert(sec.clone());
        }
        kept
    } else {
        let keep_act_count = if n_act == 0 {
            0
        } else {
            ((n_act as f64) * clamped_act_pct).ceil() as usize
        };
        let keep_act_count = keep_act_count.clamp(if n_act > 0 { 1 } else { 0 }, n_act);
        candidate_activities[..keep_act_count].iter().cloned().collect()
    };

    let filtered_nodes: Vec<DfgNode> = nodes
        .into_iter()
        .filter(|n| kept_activities.contains(&n.id))
        .collect();

    // 2. Form valid candidate edges from transitions
    let mut valid_edges: Vec<DfgEdge> = Vec::new();
    let mut transition_metrics_map: HashMap<(String, String), &TransitionRecord> = HashMap::new();

    for tr in &transitions {
        if kept_activities.contains(&tr.source) && kept_activities.contains(&tr.target) {
            let edge_id = format!("{}->{}", tr.source, tr.target);
            valid_edges.push(DfgEdge {
                id: edge_id,
                source: tr.source.clone(),
                target: tr.target.clone(),
                frequency: tr.frequency,
                mean_duration_seconds: tr.mean_duration_seconds,
                median_duration_seconds: tr.median_duration_seconds,
                human_mean_duration: format_duration(tr.mean_duration_seconds),
                human_median_duration: format_duration(tr.median_duration_seconds),
            });
            transition_metrics_map.insert((tr.source.clone(), tr.target.clone()), tr);
        }
    }

    valid_edges.sort_by(|a, b| b.frequency.cmp(&a.frequency).then_with(|| a.id.cmp(&b.id)));

    // 3. Dominant Backbone & Path Percentage Filter
    let start_activities: HashSet<String> = filtered_nodes.iter().filter(|n| n.is_start).map(|n| n.id.clone()).collect();
    let end_activities: HashSet<String> = filtered_nodes.iter().filter(|n| n.is_end).map(|n| n.id.clone()).collect();

    let edges = compute_dominant_backbone_edges(
        &valid_edges,
        &candidate_activities,
        &kept_activities,
        &variants,
        &start_activities,
        &end_activities,
        path_pct,
        smart_sliders,
    );

    // 4. Compute Node & Edge Detail Metrics
    let max_median = edges.iter().map(|e| e.median_duration_seconds).fold(0.0_f64, f64::max).max(1.0);
    let mut edge_details = Vec::new();

    for edge in &edges {
        let tr = transition_metrics_map.get(&(edge.source.clone(), edge.target.clone()));
        let min_dur = tr.map(|t| t.min_duration_seconds).unwrap_or(0.0);
        let max_dur = tr.map(|t| t.max_duration_seconds).unwrap_or(0.0);
        let case_count = tr.map(|t| t.case_count).unwrap_or(edge.frequency);
        let case_pct = if summary.total_cases > 0 {
            (case_count as f64 / summary.total_cases as f64) * 100.0
        } else {
            0.0
        };

        let ratio = edge.median_duration_seconds / max_median;
        let severity = if ratio < 0.33 {
            "normal"
        } else if ratio < 0.66 {
            "moderate"
        } else {
            "bottleneck"
        };

        edge_details.push(EdgeDetailMetrics {
            id: edge.id.clone(),
            source: edge.source.clone(),
            target: edge.target.clone(),
            total_calls: edge.frequency,
            case_count,
            case_pct,
            median_duration_seconds: edge.median_duration_seconds,
            mean_duration_seconds: edge.mean_duration_seconds,
            min_duration_seconds: min_dur,
            max_duration_seconds: max_dur,
            human_median_duration: edge.human_median_duration.clone(),
            human_mean_duration: edge.human_mean_duration.clone(),
            human_min_duration: format_duration(min_dur),
            human_max_duration: format_duration(max_dur),
            severity: severity.to_string(),
            cases: Vec::new(),
            attributes: None,
        });
    }

    let mut node_details = Vec::new();
    for node in &filtered_nodes {
        let mut in_deg = 0;
        let mut out_deg = 0;
        let mut preds = Vec::new();
        let mut succs = Vec::new();

        for edge in &edges {
            if edge.target == node.id {
                in_deg += 1;
                preds.push(edge.source.clone());
            }
            if edge.source == node.id {
                out_deg += 1;
                succs.push(edge.target.clone());
            }
        }
        preds.sort();
        preds.dedup();
        succs.sort();
        succs.dedup();

        let case_pct = if summary.total_cases > 0 {
            (node.case_frequency as f64 / summary.total_cases as f64) * 100.0
        } else {
            0.0
        };

        node_details.push(NodeDetailMetrics {
            id: node.id.clone(),
            label: node.label.clone(),
            absolute_frequency: node.absolute_frequency,
            case_count: node.case_frequency,
            case_pct,
            in_degree: in_deg,
            out_degree: out_deg,
            predecessors: preds,
            successors: succs,
            resources: Vec::new(),
            case_ids: Vec::new(),
            attributes: None,
        });
    }

    Ok(ProcessModelResult {
        summary,
        nodes: filtered_nodes,
        edges,
        variants,
        edge_details: Some(edge_details),
        node_details: Some(node_details),
        simulation_tokens,
        filter_criteria: None,
    })
}

/// Extended builder supporting smart sliders, detailed metrics, and simulation tokens.
pub fn build_process_model_extended(
    events: &[EventRecord],
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
    smart_sliders: bool,
) -> Result<ProcessModelResult, String> {
    if events.is_empty() {
        return Ok(ProcessModelResult {
            summary: ProcessMiningSummary {
                total_cases: 0,
                total_events: 0,
                total_activities: 0,
                total_variants: 0,
                avg_case_duration_seconds: 0.0,
                human_avg_case_duration: "0s".to_string(),
            },
            nodes: Vec::new(),
            edges: Vec::new(),
            variants: Vec::new(),
            edge_details: Some(Vec::new()),
            node_details: Some(Vec::new()),
            simulation_tokens: Some(Vec::new()),
            filter_criteria: None,
        });
    }

    // 1. Group events by case_id, preserving encounter order
    let mut case_order: Vec<String> = Vec::new();
    let mut case_events_map: HashMap<String, Vec<EventRecord>> = HashMap::new();

    for ev in events {
        if !case_events_map.contains_key(&ev.case_id) {
            case_order.push(ev.case_id.clone());
        }
        case_events_map
            .entry(ev.case_id.clone())
            .or_default()
            .push(ev.clone());
    }

    // 2. Sort each case's events chronologically (stable sort)
    for case_events in case_events_map.values_mut() {
        case_events.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));
    }

    // 3. Extract variants and calculate case durations across ALL cases
    let mut variant_groups: HashMap<Vec<String>, (Vec<String>, Vec<f64>)> = HashMap::new();
    let mut all_case_durations: Vec<f64> = Vec::new();
    let mut unique_activities_set: HashSet<String> = HashSet::new();

    for case_id in &case_order {
        let c_events = &case_events_map[case_id];
        let trace: Vec<String> = c_events.iter().map(|e| e.activity.clone()).collect();
        for act in &trace {
            unique_activities_set.insert(act.clone());
        }

        let case_duration = if c_events.len() > 1 {
            let start_t = c_events.first().unwrap().timestamp;
            let end_t = c_events.last().unwrap().timestamp;
            let dur = (end_t - start_t).num_milliseconds() as f64 / 1000.0;
            dur.max(0.0)
        } else {
            0.0
        };

        all_case_durations.push(case_duration);

        let entry = variant_groups.entry(trace).or_insert_with(|| (Vec::new(), Vec::new()));
        entry.0.push(case_id.clone());
        entry.1.push(case_duration);
    }

    let total_cases = case_order.len();
    let total_events = events.len();
    let total_activities = unique_activities_set.len();
    let total_variants = variant_groups.len();

    let avg_case_duration_seconds = if total_cases > 0 {
        all_case_durations.iter().sum::<f64>() / total_cases as f64
    } else {
        0.0
    };
    let human_avg_case_duration = format_duration(avg_case_duration_seconds);

    let summary = ProcessMiningSummary {
        total_cases,
        total_events,
        total_activities,
        total_variants,
        avg_case_duration_seconds,
        human_avg_case_duration,
    };

    // Sort variants by case count descending, then trace length ascending, then alphabetical
    let mut sorted_variants_raw: Vec<(Vec<String>, Vec<String>, Vec<f64>)> = variant_groups
        .into_iter()
        .map(|(trace, (cids, durs))| (trace, cids, durs))
        .collect();

    sorted_variants_raw.sort_by(|a, b| {
        b.1.len()
            .cmp(&a.1.len())
            .then_with(|| a.0.len().cmp(&b.0.len()))
            .then_with(|| a.0.cmp(&b.0))
    });

    let mut variants: Vec<TraceVariant> = Vec::new();
    let mut variant_all_case_ids: HashMap<usize, HashSet<String>> = HashMap::new();

    for (idx, (trace, cids, durs)) in sorted_variants_raw.into_iter().enumerate() {
        let variant_id = idx + 1;
        let case_count = cids.len();
        let percentage = (case_count as f64 / total_cases as f64) * 100.0;
        let avg_dur = if !durs.is_empty() {
            durs.iter().sum::<f64>() / durs.len() as f64
        } else {
            0.0
        };
        let sample_case_ids = cids.iter().take(10).cloned().collect();

        variant_all_case_ids.insert(variant_id, cids.into_iter().collect());

        variants.push(TraceVariant {
            id: variant_id,
            activities: trace,
            case_count,
            percentage,
            sample_case_ids,
            avg_case_duration_seconds: avg_dur,
            human_avg_case_duration: format_duration(avg_dur),
        });
    }

    // 4. Determine active cases based on `selected_variant`
    let active_case_ids: HashSet<String> = match selected_variant {
        Some(vid) => {
            if let Some(cids) = variant_all_case_ids.get(&vid) {
                cids.clone()
            } else {
                case_order.iter().cloned().collect()
            }
        }
        None => case_order.iter().cloned().collect(),
    };

    // 5. Extract DFG nodes and transitions from active cases
    let mut node_abs_freq: HashMap<String, usize> = HashMap::new();
    let mut node_case_set: HashMap<String, HashSet<String>> = HashMap::new();
    let mut start_activities: HashSet<String> = HashSet::new();
    let mut end_activities: HashSet<String> = HashSet::new();
    let mut node_resource_counts: HashMap<String, HashMap<String, usize>> = HashMap::new();
    let mut node_attr_counts: HashMap<String, HashMap<String, HashMap<String, usize>>> = HashMap::new();

    // Map: (source, target) -> Vec<duration_seconds>
    let mut edge_durations: HashMap<(String, String), Vec<f64>> = HashMap::new();
    // Map: (source, target) -> Vec<CaseTransitionTiming>
    let mut edge_case_timings: HashMap<(String, String), Vec<CaseTransitionTiming>> = HashMap::new();

    for case_id in &case_order {
        if !active_case_ids.contains(case_id) {
            continue;
        }
        let c_events = &case_events_map[case_id];
        if c_events.is_empty() {
            continue;
        }

        let first_act = &c_events[0].activity;
        let last_act = &c_events[c_events.len() - 1].activity;
        start_activities.insert(first_act.clone());
        end_activities.insert(last_act.clone());

        for ev in c_events {
            *node_abs_freq.entry(ev.activity.clone()).or_insert(0) += 1;
            node_case_set
                .entry(ev.activity.clone())
                .or_default()
                .insert(case_id.clone());

            for (k, v) in &ev.attributes {
                *node_attr_counts
                    .entry(ev.activity.clone())
                    .or_default()
                    .entry(k.clone())
                    .or_default()
                    .entry(v.clone())
                    .or_insert(0) += 1;
            }

            if let Some(ref r) = ev.resource {
                for part in r.split(|c| c == ',' || c == ';' || c == '/') {
                    let trimmed = part.trim();
                    if !trimmed.is_empty() {
                        *node_resource_counts
                            .entry(ev.activity.clone())
                            .or_default()
                            .entry(trimmed.to_string())
                            .or_insert(0) += 1;
                    }
                }
            }
        }

        for i in 0..c_events.len().saturating_sub(1) {
            let src = &c_events[i];
            let tgt = &c_events[i + 1];
            let delta = (tgt.timestamp - src.timestamp).num_milliseconds() as f64 / 1000.0;
            let dur = delta.max(0.0);
            let key = (src.activity.clone(), tgt.activity.clone());

            edge_durations
                .entry(key.clone())
                .or_default()
                .push(dur);

            let mut timing_attrs = src.attributes.clone();
            for (k, v) in &tgt.attributes {
                timing_attrs.insert(k.clone(), v.clone());
            }

            edge_case_timings
                .entry(key)
                .or_default()
                .push(CaseTransitionTiming {
                    case_id: case_id.clone(),
                    start_time: src.timestamp.format("%Y-%m-%dT%H:%M:%S").to_string(),
                    end_time: tgt.timestamp.format("%Y-%m-%dT%H:%M:%S").to_string(),
                    duration_seconds: dur,
                    resource: tgt.resource.clone().or_else(|| src.resource.clone()),
                    attributes: timing_attrs,
                });
        }
    }

    // 6. Filter activities based on `activity_pct`
    let mut candidate_activities: Vec<String> = node_abs_freq.keys().cloned().collect();
    candidate_activities.sort_by(|a, b| {
        node_abs_freq[b]
            .cmp(&node_abs_freq[a])
            .then_with(|| a.cmp(b))
    });

    let n_act = candidate_activities.len();
    let clamped_act_pct = if activity_pct.is_finite() {
        activity_pct.clamp(0.0, 1.0)
    } else {
        1.0
    };

    let kept_activities: HashSet<String> = if smart_sliders && !variants.is_empty() {
        let hp = &variants[0].activities;
        let hp_set: HashSet<String> = hp.iter().cloned().collect();
        let secondary: Vec<String> = candidate_activities
            .iter()
            .filter(|a| !hp_set.contains(*a))
            .cloned()
            .collect();
        let k_sec = ((secondary.len() as f64) * clamped_act_pct).ceil() as usize;
        let k_sec = k_sec.min(secondary.len());

        let mut kept = hp_set;
        for sec in &secondary[..k_sec] {
            kept.insert(sec.clone());
        }
        kept
    } else {
        let keep_act_count = if n_act == 0 {
            0
        } else {
            ((n_act as f64) * clamped_act_pct).ceil() as usize
        };
        let keep_act_count = keep_act_count.clamp(if n_act > 0 { 1 } else { 0 }, n_act);
        candidate_activities[..keep_act_count].iter().cloned().collect()
    };

    let nodes: Vec<DfgNode> = candidate_activities
        .iter()
        .filter(|act| kept_activities.contains(*act))
        .map(|act| DfgNode {
            id: act.clone(),
            label: act.clone(),
            absolute_frequency: *node_abs_freq.get(act).unwrap_or(&0),
            case_frequency: node_case_set.get(act).map(|s| s.len()).unwrap_or(0),
            is_start: start_activities.contains(act),
            is_end: end_activities.contains(act),
        })
        .collect();

    // 7. Filter edges based on `path_pct` and `kept_activities`
    let mut valid_edges: Vec<DfgEdge> = Vec::new();
    for ((source, target), durations) in &edge_durations {
        if kept_activities.contains(source) && kept_activities.contains(target) {
            let freq = durations.len();
            let mean_dur = durations.iter().sum::<f64>() / freq as f64;
            let median_dur = calculate_median(durations);
            let edge_id = format!("{}->{}", source, target);

            valid_edges.push(DfgEdge {
                id: edge_id,
                source: source.clone(),
                target: target.clone(),
                frequency: freq,
                mean_duration_seconds: mean_dur,
                median_duration_seconds: median_dur,
                human_mean_duration: format_duration(mean_dur),
                human_median_duration: format_duration(median_dur),
            });
        }
    }

    valid_edges.sort_by(|a, b| {
        b.frequency
            .cmp(&a.frequency)
            .then_with(|| a.id.cmp(&b.id))
    });

    let edges: Vec<DfgEdge> = compute_dominant_backbone_edges(
        &valid_edges,
        &candidate_activities,
        &kept_activities,
        &variants,
        &start_activities,
        &end_activities,
        path_pct,
        smart_sliders,
    );

    // 8. Compute Edge Details
    let max_median_duration = edges
        .iter()
        .map(|e| e.median_duration_seconds)
        .fold(0.0_f64, f64::max);
    let max_median_duration = if max_median_duration <= 0.0 { 1.0 } else { max_median_duration };

    let mut edge_details = Vec::new();
    for edge in &edges {
        let key = (edge.source.clone(), edge.target.clone());
        let timings = edge_case_timings.get(&key).cloned().unwrap_or_default();
        let unique_cases: HashSet<&str> = timings.iter().map(|t| t.case_id.as_str()).collect();
        let case_count = unique_cases.len();
        let case_pct = if total_cases > 0 {
            (case_count as f64 / total_cases as f64) * 100.0
        } else {
            0.0
        };

        let mut min_dur = timings.iter().map(|t| t.duration_seconds).fold(f64::INFINITY, f64::min);
        let max_dur = timings.iter().map(|t| t.duration_seconds).fold(0.0_f64, f64::max);
        if min_dur.is_infinite() {
            min_dur = 0.0;
        }

        let ratio = edge.median_duration_seconds / max_median_duration;
        let severity = if ratio < 0.33 {
            "normal"
        } else if ratio < 0.66 {
            "moderate"
        } else {
            "bottleneck"
        };

        let mut attr_val_counts: HashMap<String, HashMap<String, usize>> = HashMap::new();
        for t in &timings {
            for (k, v) in &t.attributes {
                *attr_val_counts
                    .entry(k.clone())
                    .or_default()
                    .entry(v.clone())
                    .or_insert(0) += 1;
            }
        }
        let edge_attrs: Option<Vec<AttributeDistribution>> = if !attr_val_counts.is_empty() {
            let mut list = Vec::new();
            let mut keys: Vec<String> = attr_val_counts.keys().cloned().collect();
            keys.sort();
            for k in keys {
                let v_map = &attr_val_counts[&k];
                let mut dist: Vec<ValueCount> = v_map
                    .iter()
                    .map(|(val, &count)| {
                        let pct = if timings.is_empty() {
                            0.0
                        } else {
                            (count as f64 / timings.len() as f64) * 100.0
                        };
                        ValueCount {
                            value: val.clone(),
                            count,
                            percentage: Some(pct),
                        }
                    })
                    .collect();
                dist.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.value.cmp(&b.value)));
                list.push(AttributeDistribution {
                    name: k.clone(),
                    key: Some(k),
                    unique_count: dist.len(),
                    distribution: dist,
                });
            }
            Some(list)
        } else {
            None
        };

        edge_details.push(EdgeDetailMetrics {
            id: edge.id.clone(),
            source: edge.source.clone(),
            target: edge.target.clone(),
            total_calls: edge.frequency,
            case_count,
            case_pct,
            median_duration_seconds: edge.median_duration_seconds,
            mean_duration_seconds: edge.mean_duration_seconds,
            min_duration_seconds: min_dur,
            max_duration_seconds: max_dur,
            human_median_duration: edge.human_median_duration.clone(),
            human_mean_duration: edge.human_mean_duration.clone(),
            human_min_duration: format_duration(min_dur),
            human_max_duration: format_duration(max_dur),
            severity: severity.to_string(),
            cases: timings,
            attributes: edge_attrs,
        });
    }

    // 9. Compute Node Details
    let edge_id_set: HashSet<(String, String)> = edges
        .iter()
        .map(|e| (e.source.clone(), e.target.clone()))
        .collect();

    let mut node_details = Vec::new();
    for node in &nodes {
        let mut in_deg = 0;
        let mut out_deg = 0;
        let mut preds = HashSet::new();
        let mut succs = HashSet::new();

        for edge in &edges {
            if edge.target == node.id {
                in_deg += 1;
                preds.insert(edge.source.clone());
            }
            if edge.source == node.id {
                out_deg += 1;
                succs.insert(edge.target.clone());
            }
        }

        let mut sorted_preds: Vec<String> = preds.into_iter().collect();
        sorted_preds.sort();
        let mut sorted_succs: Vec<String> = succs.into_iter().collect();
        sorted_succs.sort();

        let mut cids: Vec<String> = node_case_set
            .get(&node.id)
            .map(|s| s.iter().cloned().collect())
            .unwrap_or_default();
        cids.sort();

        let case_count = cids.len();
        let case_pct = if total_cases > 0 {
            (case_count as f64 / total_cases as f64) * 100.0
        } else {
            0.0
        };

        let resources: Vec<ResourceCount> = node_resource_counts
            .get(&node.id)
            .map(|map| {
                let mut list: Vec<ResourceCount> = map
                    .iter()
                    .map(|(k, v)| ResourceCount {
                        name: k.clone(),
                        count: *v,
                    })
                    .collect();
                list.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.name.cmp(&b.name)));
                list
            })
            .unwrap_or_default();

        let node_attrs: Option<Vec<AttributeDistribution>> = node_attr_counts.get(&node.id).and_then(|map| {
            if map.is_empty() {
                return None;
            }
            let mut list = Vec::new();
            let mut keys: Vec<String> = map.keys().cloned().collect();
            keys.sort();
            let total_node_events = node.absolute_frequency;
            for k in keys {
                let v_map = &map[&k];
                let mut dist: Vec<ValueCount> = v_map
                    .iter()
                    .map(|(val, &count)| {
                        let pct = if total_node_events == 0 {
                            0.0
                        } else {
                            (count as f64 / total_node_events as f64) * 100.0
                        };
                        ValueCount {
                            value: val.clone(),
                            count,
                            percentage: Some(pct),
                        }
                    })
                    .collect();
                dist.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.value.cmp(&b.value)));
                list.push(AttributeDistribution {
                    name: k.clone(),
                    key: Some(k),
                    unique_count: dist.len(),
                    distribution: dist,
                });
            }
            if list.is_empty() {
                None
            } else {
                Some(list)
            }
        });

        node_details.push(NodeDetailMetrics {
            id: node.id.clone(),
            label: node.label.clone(),
            absolute_frequency: node.absolute_frequency,
            case_count,
            case_pct,
            in_degree: in_deg,
            out_degree: out_deg,
            predecessors: sorted_preds,
            successors: sorted_succs,
            resources,
            case_ids: cids,
            attributes: node_attrs,
        });
    }

    // 10. Compute Simulation Tokens
    let mut simulation_tokens = Vec::new();
    for case_id in &case_order {
        if !active_case_ids.contains(case_id) {
            continue;
        }
        let c_events = &case_events_map[case_id];
        for i in 0..c_events.len().saturating_sub(1) {
            let src = &c_events[i];
            let tgt = &c_events[i + 1];
            if edge_id_set.contains(&(src.activity.clone(), tgt.activity.clone())) {
                let start_ts = src.timestamp.and_utc().timestamp();
                let end_ts = tgt.timestamp.and_utc().timestamp();
                let dur = (tgt.timestamp - src.timestamp).num_milliseconds() as f64 / 1000.0;
                simulation_tokens.push(SimulationToken {
                    case_id: case_id.clone(),
                    source_node: src.activity.clone(),
                    target_node: tgt.activity.clone(),
                    start_timestamp: start_ts,
                    end_timestamp: end_ts,
                    duration_seconds: dur.max(0.0),
                });
            }
        }
    }

    simulation_tokens.sort_by(|a, b| {
        a.start_timestamp
            .cmp(&b.start_timestamp)
            .then_with(|| a.end_timestamp.cmp(&b.end_timestamp))
            .then_with(|| a.case_id.cmp(&b.case_id))
    });

    Ok(ProcessModelResult {
        summary,
        nodes,
        edges,
        variants,
        edge_details: Some(edge_details),
        node_details: Some(node_details),
        simulation_tokens: Some(simulation_tokens),
        filter_criteria: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_flexible_timestamp() {
        // Space separated
        let dt1 = parse_flexible_timestamp("2026-09-01 08:30:00").unwrap();
        assert_eq!(dt1.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // ISO format
        let dt2 = parse_flexible_timestamp("2026-09-01T08:30:00").unwrap();
        assert_eq!(dt2.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // RFC3339 with timezone
        let dt3 = parse_flexible_timestamp("2026-09-01T08:30:00Z").unwrap();
        assert_eq!(dt3.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // Subseconds
        let dt4 = parse_flexible_timestamp("2026-09-01 08:30:00.500").unwrap();
        assert_eq!(dt4.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // Date only
        let dt5 = parse_flexible_timestamp("2026-09-01").unwrap();
        assert_eq!(dt5.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 00:00:00");

        // Slash date
        let dt6 = parse_flexible_timestamp("01/09/2026 08:30:00").unwrap();
        assert_eq!(dt6.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // Invalid
        assert!(parse_flexible_timestamp("not-a-date").is_err());
        assert!(parse_flexible_timestamp("").is_err());
    }

    #[test]
    fn test_format_duration() {
        assert_eq!(format_duration(0.0), "0s");
        assert_eq!(format_duration(-5.0), "0s");
        assert_eq!(format_duration(f64::NAN), "0s");
        assert_eq!(format_duration(30.0), "30s");
        assert_eq!(format_duration(59.0), "59s");
        assert_eq!(format_duration(60.0), "1m");
        assert_eq!(format_duration(125.0), "2m 5s");
        assert_eq!(format_duration(2700.0), "45m");
        assert_eq!(format_duration(3600.0), "1h");
        assert_eq!(format_duration(15300.0), "4h 15m");
        assert_eq!(format_duration(276480.0), "3.2d");
    }

    #[test]
    fn test_calculate_median() {
        assert_eq!(calculate_median(&[]), 0.0);
        assert_eq!(calculate_median(&[42.0]), 42.0);
        assert_eq!(calculate_median(&[10.0, 30.0, 20.0]), 20.0);
        assert_eq!(calculate_median(&[10.0, 40.0, 20.0, 30.0]), 25.0);
    }

    #[test]
    fn test_parse_csv_to_events_dynamic() {
        let csv_data = "\
case_num,activity_name,occurred_at,worker
CASE-1,Start,2026-09-01 08:00:00,Alice
CASE-1,End,2026-09-01 09:00:00,Bob
CASE-2,Start,2026-09-01 08:30:00,Alice
";
        let events = parse_csv_to_events(csv_data, "case_num", "activity_name", "occurred_at").unwrap();
        assert_eq!(events.len(), 3);
        assert_eq!(events[0].case_id, "CASE-1");
        assert_eq!(events[0].activity, "Start");
        assert_eq!(events[0].resource.as_deref(), None); // worker is not standard resource header

        let csv_with_resource = "\
case_id,activity,timestamp,resource
CASE-1,Start,2026-09-01 08:00:00,Alice
";
        let ev2 = parse_csv_to_events(csv_with_resource, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(ev2[0].resource.as_deref(), Some("Alice"));
    }

    #[test]
    fn test_process_model_dfg_and_variants() {
        let csv_data = "\
case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 08:30:00
C1,C,2026-09-01 09:00:00
C2,A,2026-09-01 09:00:00
C2,B,2026-09-01 09:30:00
C2,C,2026-09-01 10:00:00
C3,A,2026-09-01 10:00:00
C3,C,2026-09-01 11:00:00
";
        let events = parse_csv_to_events(csv_data, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model(&events, 1.0, 1.0, None).unwrap();

        // Check summary
        assert_eq!(model.summary.total_cases, 3);
        assert_eq!(model.summary.total_events, 8);
        assert_eq!(model.summary.total_activities, 3);
        assert_eq!(model.summary.total_variants, 2);

        // Check variants
        assert_eq!(model.variants.len(), 2);
        assert_eq!(model.variants[0].id, 1);
        assert_eq!(model.variants[0].activities, vec!["A", "B", "C"]);
        assert_eq!(model.variants[0].case_count, 2);
        assert!((model.variants[0].percentage - 66.666).abs() < 0.1);

        assert_eq!(model.variants[1].id, 2);
        assert_eq!(model.variants[1].activities, vec!["A", "C"]);
        assert_eq!(model.variants[1].case_count, 1);
        assert!((model.variants[1].percentage - 33.333).abs() < 0.1);

        // Check nodes
        let a_node = model.nodes.iter().find(|n| n.id == "A").unwrap();
        assert!(a_node.is_start);
        assert!(!a_node.is_end);
        assert_eq!(a_node.absolute_frequency, 3);
        assert_eq!(a_node.case_frequency, 3);

        let b_node = model.nodes.iter().find(|n| n.id == "B").unwrap();
        assert!(!b_node.is_start);
        assert!(!b_node.is_end);
        assert_eq!(b_node.absolute_frequency, 2);

        let c_node = model.nodes.iter().find(|n| n.id == "C").unwrap();
        assert!(!c_node.is_start);
        assert!(c_node.is_end);
        assert_eq!(c_node.absolute_frequency, 3);

        // Check edges
        assert_eq!(model.edges.len(), 3);
        let ab_edge = model.edges.iter().find(|e| e.id == "A->B").unwrap();
        assert_eq!(ab_edge.frequency, 2);
        assert_eq!(ab_edge.mean_duration_seconds, 1800.0);
        assert_eq!(ab_edge.median_duration_seconds, 1800.0);
        assert_eq!(ab_edge.human_mean_duration, "30m");

        let ac_edge = model.edges.iter().find(|e| e.id == "A->C").unwrap();
        assert_eq!(ac_edge.frequency, 1);
        assert_eq!(ac_edge.mean_duration_seconds, 3600.0);
        assert_eq!(ac_edge.human_mean_duration, "1h");
    }

    #[test]
    fn test_process_model_filtering() {
        let csv_data = "\
case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 08:30:00
C1,C,2026-09-01 09:00:00
C2,A,2026-09-01 09:00:00
C2,B,2026-09-01 09:30:00
C2,C,2026-09-01 10:00:00
C3,A,2026-09-01 10:00:00
C3,C,2026-09-01 11:00:00
";
        let events = parse_csv_to_events(csv_data, "case_id", "activity", "timestamp").unwrap();

        // 1. Filter by selected_variant: Variant 2 (A -> C)
        let model_v2 = build_process_model(&events, 1.0, 1.0, Some(2)).unwrap();
        assert_eq!(model_v2.nodes.len(), 2);
        assert!(model_v2.nodes.iter().any(|n| n.id == "A"));
        assert!(model_v2.nodes.iter().any(|n| n.id == "C"));
        assert!(!model_v2.nodes.iter().any(|n| n.id == "B"));
        assert_eq!(model_v2.edges.len(), 1);
        assert_eq!(model_v2.edges[0].id, "A->C");

        // 2. Filter by path_pct: 0.5 should only keep highest frequency edges
        let model_half_paths = build_process_model(&events, 1.0, 0.5, None).unwrap();
        // 3 edges total (A->B freq 2, B->C freq 2, A->C freq 1). At 0.5 (round 3 * 0.5 = 2 edges)
        assert_eq!(model_half_paths.edges.len(), 2);
        assert!(model_half_paths.edges.iter().any(|e| e.id == "A->B"));
        assert!(model_half_paths.edges.iter().any(|e| e.id == "B->C"));
        assert!(!model_half_paths.edges.iter().any(|e| e.id == "A->C"));

        // 3. Filter by activity_pct: 0.6 of 3 activities = ceil(1.8) = 2 activities kept
        let model_fewer_nodes = build_process_model(&events, 0.6, 1.0, None).unwrap();
        assert_eq!(model_fewer_nodes.nodes.len(), 2);
    }

    #[test]
    fn test_sample_loan_application() {
        const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
        let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(events.len(), 130);

        let model = build_process_model(&events, 1.0, 1.0, None).unwrap();
        assert_eq!(model.summary.total_cases, 15);
        assert_eq!(model.summary.total_events, 130);
        assert_eq!(model.summary.total_variants, 6);
        assert!(model.summary.avg_case_duration_seconds > 0.0);

        // Variant 1 should be the most common
        assert_eq!(model.variants[0].case_count, 7);

        // Nodes must contain Submit Application as start
        let start_node = model.nodes.iter().find(|n| n.id == "Submit Application").unwrap();
        assert!(start_node.is_start);
    }

    #[test]
    fn test_empty_events() {
        let model = build_process_model(&[], 1.0, 1.0, None).unwrap();
        assert_eq!(model.summary.total_cases, 0);
        assert_eq!(model.summary.total_events, 0);
        assert_eq!(model.nodes.len(), 0);
        assert_eq!(model.edges.len(), 0);
        assert_eq!(model.variants.len(), 0);
    }

    #[test]
    fn test_single_event_case() {
        let csv = "\
case_id,activity,timestamp
SINGLE,SoleActivity,2026-09-01 12:00:00
";
        let events = parse_csv_to_events(csv, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model(&events, 1.0, 1.0, None).unwrap();

        assert_eq!(model.summary.total_cases, 1);
        assert_eq!(model.summary.total_events, 1);
        assert_eq!(model.summary.avg_case_duration_seconds, 0.0);
        assert_eq!(model.nodes.len(), 1);
        assert!(model.nodes[0].is_start);
        assert!(model.nodes[0].is_end);
        assert_eq!(model.edges.len(), 0);
    }

    #[test]
    fn test_zero_and_boundary_filters() {
        let csv = "\
case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 08:30:00
C1,C,2026-09-01 09:00:00
";
        let events = parse_csv_to_events(csv, "case_id", "activity", "timestamp").unwrap();

        // path_pct = 0.0 should yield 0 edges
        let model_zero_path = build_process_model(&events, 1.0, 0.0, None).unwrap();
        assert_eq!(model_zero_path.edges.len(), 0);
        assert_eq!(model_zero_path.nodes.len(), 3);

        // activity_pct = 0.0 should clamp to at least 1 node
        let model_zero_act = build_process_model(&events, 0.0, 1.0, None).unwrap();
        assert_eq!(model_zero_act.nodes.len(), 1);

        // Non-existent variant id falls back safely to all cases
        let model_invalid_var = build_process_model(&events, 1.0, 1.0, Some(999)).unwrap();
        assert_eq!(model_invalid_var.nodes.len(), 3);
        assert_eq!(model_invalid_var.edges.len(), 2);
    }

    #[test]
    fn test_filter_nan_percentages() {
        let csv = "\
case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 08:30:00
";
        let events = parse_csv_to_events(csv, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model(&events, f64::NAN, f64::NAN, None).unwrap();
        assert_eq!(model.nodes.len(), 2);
        assert_eq!(model.edges.len(), 1);
    }

    #[test]
    fn test_format_duration_boundary_rounding() {
        assert_eq!(format_duration(3599.6), "1h");
        assert_eq!(format_duration(86399.6), "1.0d");
        assert_eq!(format_duration(f64::INFINITY), "0s");
        assert_eq!(format_duration(f64::NEG_INFINITY), "0s");
        assert_eq!(format_duration(0.4), "0s");
    }

    #[test]
    fn test_csv_delimiters_and_blank_lines() {
        // Semicolon separated
        let semi_csv = "case_id;activity;timestamp\nC1;Step1;2026-09-01 10:00:00\nC1;Step2;2026-09-01 10:30:00\n";
        let ev1 = parse_csv_to_events(semi_csv, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(ev1.len(), 2);
        assert_eq!(ev1[0].activity, "Step1");

        // Tab separated (TSV)
        let tsv = "case_id\tactivity\ttimestamp\nC1\tStep1\t2026-09-01 10:00:00\n";
        let ev2 = parse_csv_to_events(tsv, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(ev2.len(), 1);
        assert_eq!(ev2[0].case_id, "C1");

        // Pipe separated
        let pipe_csv = "case_id|activity|timestamp\nC1|Step1|2026-09-01 10:00:00\n";
        let ev3 = parse_csv_to_events(pipe_csv, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(ev3.len(), 1);

        // Leading blank lines
        let blank_csv = "\n\n  \r\ncase_id,activity,timestamp\nC1,Task1,2026-09-01 10:00:00\n";
        let ev4 = parse_csv_to_events(blank_csv, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(ev4.len(), 1);

        // Quoted columns and quotes in headers
        let quoted_csv = "\"case_id\",\"activity\",\"timestamp\"\n\"C1\",\"Action, with comma\",\"2026-09-01 10:00:00\"\n";
        let ev5 = parse_csv_to_events(quoted_csv, "\"case_id\"", "activity", "timestamp").unwrap();
        assert_eq!(ev5.len(), 1);
        assert_eq!(ev5[0].activity, "Action, with comma");
    }

    #[test]
    fn test_timestamps_extended_formats() {
        // Space with Z
        let dt1 = parse_flexible_timestamp("2026-09-01 08:30:00Z").unwrap();
        assert_eq!(dt1.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // Space with offset +07:00
        let dt2 = parse_flexible_timestamp("2026-09-01 08:30:00+07:00").unwrap();
        assert_eq!(dt2.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");

        // 12-hour AM/PM
        let dt3 = parse_flexible_timestamp("2026-09-01 08:30:00 AM").unwrap();
        assert_eq!(dt3.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");
        let dt4 = parse_flexible_timestamp("2026-09-01 02:30:00 PM").unwrap();
        assert_eq!(dt4.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 14:30:00");

        // Unix epoch seconds
        let dt5 = parse_flexible_timestamp("1725179400").unwrap();
        assert_eq!(dt5.format("%Y-%m-%d").to_string(), "2024-09-01");

        // European dot format
        let dt6 = parse_flexible_timestamp("01.09.2026 08:30:00").unwrap();
        assert_eq!(dt6.format("%Y-%m-%d %H:%M:%S").to_string(), "2026-09-01 08:30:00");
    }

    #[test]
    fn test_rework_self_loop() {
        let csv = "\
case_id,activity,timestamp
C1,Submit,2026-09-01 08:00:00
C1,Verify,2026-09-01 08:30:00
C1,Verify,2026-09-01 09:00:00
C1,Approve,2026-09-01 09:30:00
";
        let events = parse_csv_to_events(csv, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model(&events, 1.0, 1.0, None).unwrap();

        // Verify node frequency
        let verify_node = model.nodes.iter().find(|n| n.id == "Verify").unwrap();
        assert_eq!(verify_node.absolute_frequency, 2);
        assert_eq!(verify_node.case_frequency, 1);

        // Verify self-loop edge
        let self_edge = model.edges.iter().find(|e| e.id == "Verify->Verify").unwrap();
        assert_eq!(self_edge.frequency, 1);
        assert_eq!(self_edge.mean_duration_seconds, 1800.0);
        assert_eq!(self_edge.human_mean_duration, "30m");
    }

    #[test]
    fn test_csv_with_utf8_bom_and_whitespace() {
        let csv_bom = "\u{feff}case_id,activity,timestamp\nC1,Task1,2026-09-01 09:00:00\n";
        let events = parse_csv_to_events(csv_bom, "case_id", "activity", "timestamp").unwrap();
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].case_id, "C1");
        assert_eq!(events[0].activity, "Task1");
    }

    #[test]
    fn test_csv_errors() {
        // Missing column in header
        let csv = "foo,bar\n1,2\n";
        assert!(parse_csv_to_events(csv, "case_id", "activity", "timestamp").is_err());

        // Row missing required field
        let csv_bad_row = "case_id,activity,timestamp\n,Task,2026-09-01 09:00:00\n";
        assert!(parse_csv_to_events(csv_bad_row, "case_id", "activity", "timestamp").is_err());

        // Invalid timestamp format
        let csv_bad_time = "case_id,activity,timestamp\nC1,Task,invalid-time\n";
        assert!(parse_csv_to_events(csv_bad_time, "case_id", "activity", "timestamp").is_err());
    }

    #[test]
    fn test_slice_event_log_multi_dimension() {
        let csv = "\
case_id,activity,timestamp
C1,Submit Application,2026-09-01 08:00:00
C1,Verify Documents,2026-09-01 09:00:00
C1,Approve Loan,2026-09-01 10:00:00
C2,Submit Application,2026-09-01 08:30:00
C2,Reject Loan,2026-09-01 09:30:00
C3,Submit Application,2026-09-01 11:00:00
C3,Verify Documents,2026-09-01 12:00:00
C3,Approve Loan,2026-09-01 13:00:00
";
        let events = parse_csv_to_events(csv, "case_id", "activity", "timestamp").unwrap();

        // 1. Mandatory activities: must contain Verify Documents
        let mut criteria = FilterCriteria::default();
        criteria.mandatory_activities = Some(vec!["Verify Documents".to_string()]);
        let sliced = slice_event_log(&events, &criteria);
        let cases: HashSet<String> = sliced.iter().map(|e| e.case_id.clone()).collect();
        assert_eq!(cases.len(), 2);
        assert!(cases.contains("C1"));
        assert!(cases.contains("C3"));
        assert!(!cases.contains("C2"));

        // 2. Excluded activities: reject cases with Reject Loan
        let mut criteria_ex = FilterCriteria::default();
        criteria_ex.excluded_activities = Some(vec!["Reject Loan".to_string()]);
        let sliced_ex = slice_event_log(&events, &criteria_ex);
        let cases_ex: HashSet<String> = sliced_ex.iter().map(|e| e.case_id.clone()).collect();
        assert_eq!(cases_ex.len(), 2);
        assert!(!cases_ex.contains("C2"));

        // 3. Process endpoints
        let mut criteria_end = FilterCriteria::default();
        criteria_end.start_activities = Some(vec!["Submit Application".to_string()]);
        criteria_end.end_activities = Some(vec!["Reject Loan".to_string()]);
        let sliced_end = slice_event_log(&events, &criteria_end);
        let cases_end: HashSet<String> = sliced_end.iter().map(|e| e.case_id.clone()).collect();
        assert_eq!(cases_end.len(), 1);
        assert!(cases_end.contains("C2"));

        // 4. Case IDs
        let mut criteria_ids = FilterCriteria::default();
        criteria_ids.case_ids = Some(vec!["C3".to_string()]);
        let sliced_ids = slice_event_log(&events, &criteria_ids);
        assert_eq!(sliced_ids.len(), 3);
        assert!(sliced_ids.iter().all(|e| e.case_id == "C3"));

        // 5. Duration filtering: C1 lead time = 7200s, C2 lead time = 3600s
        let mut criteria_dur = FilterCriteria::default();
        criteria_dur.min_duration_seconds = Some(5000.0);
        let sliced_dur = slice_event_log(&events, &criteria_dur);
        let cases_dur: HashSet<String> = sliced_dur.iter().map(|e| e.case_id.clone()).collect();
        assert_eq!(cases_dur.len(), 2); // C1 and C3 (each 2h = 7200s)
        assert!(!cases_dur.contains("C2")); // C2 is 1h = 3600s
    }

    #[test]
    fn test_smart_sliders_happy_path_floor_and_path_progress() {
        const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
        let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").unwrap();

        // With smart_sliders = true, activity_pct = 0.0 must preserve 100% of Variant #1 activities
        let model_smart_zero = build_process_model_extended(&events, 0.0, 1.0, None, true).unwrap();
        assert_eq!(model_smart_zero.variants[0].id, 1);
        let hp_acts = &model_smart_zero.variants[0].activities;
        assert_eq!(model_smart_zero.nodes.len(), hp_acts.len());
        for act in hp_acts {
            assert!(model_smart_zero.nodes.iter().any(|n| &n.id == act));
        }

        // At path_pct = 0.0, canonical forward edges of Variant #1 must be retained (8 transitions connecting 9 nodes)
        let model_path_zero = build_process_model_extended(&events, 0.0, 0.0, None, true).unwrap();
        assert_eq!(model_path_zero.edges.len(), hp_acts.len() - 1);
        assert!(model_path_zero.edges.iter().all(|e| e.source != e.target));

        // Monotonicity check
        let model_p25 = build_process_model_extended(&events, 0.0, 0.25, None, true).unwrap();
        let model_p50 = build_process_model_extended(&events, 0.0, 0.50, None, true).unwrap();
        let model_p100 = build_process_model_extended(&events, 0.0, 1.00, None, true).unwrap();

        assert!(model_path_zero.edges.len() <= model_p25.edges.len());
        assert!(model_p25.edges.len() <= model_p50.edges.len());
        assert!(model_p50.edges.len() <= model_p100.edges.len());

        let set_zero: HashSet<String> = model_path_zero.edges.iter().map(|e| e.id.clone()).collect();
        let set_25: HashSet<String> = model_p25.edges.iter().map(|e| e.id.clone()).collect();
        let set_50: HashSet<String> = model_p50.edges.iter().map(|e| e.id.clone()).collect();
        let set_100: HashSet<String> = model_p100.edges.iter().map(|e| e.id.clone()).collect();

        assert!(set_zero.is_subset(&set_25));
        assert!(set_25.is_subset(&set_50));
        assert!(set_50.is_subset(&set_100));
    }

    #[test]
    fn test_detail_metrics_and_simulation_tokens() {
        const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
        let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model_extended(&events, 1.0, 1.0, None, true).unwrap();

        let edge_details = model.edge_details.as_ref().unwrap();
        assert!(!edge_details.is_empty());

        for ed in edge_details {
            assert!(ed.median_duration_seconds >= 0.0);
            assert!(ed.mean_duration_seconds >= 0.0);
            assert!(ed.min_duration_seconds <= ed.max_duration_seconds);
            assert!(["normal", "moderate", "bottleneck"].contains(&ed.severity.as_str()));
            assert!(!ed.cases.is_empty());
        }

        let node_details = model.node_details.as_ref().unwrap();
        assert!(!node_details.is_empty());
        for nd in node_details {
            assert_eq!(nd.case_count, nd.case_ids.len());
            assert!(!nd.label.is_empty());
        }

        let tokens = model.simulation_tokens.as_ref().unwrap();
        assert!(!tokens.is_empty());
        // Verify strict chronological order
        for i in 0..tokens.len() - 1 {
            assert!(tokens[i].start_timestamp <= tokens[i + 1].start_timestamp);
            assert!(tokens[i].duration_seconds >= 0.0);
        }
    }

    #[test]
    fn test_guaranteed_primary_connection_zero_isolated_nodes() {
        const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
        let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").unwrap();
        // At activity_pct = 1.0 and path_pct = 0.0, every visible node must be connected by at least 1 edge
        let model = build_process_model_extended(&events, 1.0, 0.0, None, true).unwrap();

        assert_eq!(model.nodes.len(), 13, "All 13 unique activities should be visible");
        assert!(!model.edges.is_empty(), "Must have retained guaranteed edges");

        let mut connected_nodes: HashSet<String> = HashSet::new();
        for edge in &model.edges {
            connected_nodes.insert(edge.source.clone());
            connected_nodes.insert(edge.target.clone());
        }

        for node in &model.nodes {
            assert!(
                connected_nodes.contains(&node.id),
                "Activity node '{}' must have at least one incident edge (zero floating nodes invariant)",
                node.id
            );
        }
    }

    #[test]
    fn test_parse_csv_with_multi_resources_and_delimiter_splitting() {
        let csv_data = "\
case_id,activity,timestamp,role,handlers
C1,Review,2026-09-01 10:00:00,Senior Officer,Alice; Bob
C1,Approve,2026-09-01 11:00:00,Manager,Charlie/David
C2,Review,2026-09-01 12:00:00,Junior Officer,\"Alice, Eve\"
";
        let cols = ["role", "handlers"];
        let events = parse_csv_to_events_with_resources(
            csv_data,
            "case_id",
            "activity",
            "timestamp",
            Some(&cols),
        ).unwrap();

        assert_eq!(events.len(), 3);
        let model = build_process_model_extended(&events, 1.0, 1.0, None, true).unwrap();
        let nds = model.node_details.unwrap();

        let review_nd = nds.iter().find(|n| n.label == "Review").unwrap();
        let res_map: HashMap<String, usize> = review_nd.resources.iter().map(|r| (r.name.clone(), r.count)).collect();

        assert_eq!(res_map.get("Alice"), Some(&2));
        assert_eq!(res_map.get("Bob"), Some(&1));
        assert_eq!(res_map.get("Senior Officer"), Some(&1));
        assert_eq!(res_map.get("Junior Officer"), Some(&1));
        assert_eq!(res_map.get("Eve"), Some(&1));
    }

    #[test]
    fn test_dynamic_attributes_capture_and_propagation() {
        let csv_data = "\
case_id,activity,timestamp,resource,loan_amount,risk_rating
C1,Intake,2026-09-01 10:00:00,Alice,15000,Low
C1,Review,2026-09-01 11:00:00,Bob,15000,Low
C2,Intake,2026-09-01 12:00:00,Alice,50000,High
C2,Review,2026-09-01 14:00:00,Charlie,50000,High
";
        let events = parse_csv_to_events_with_resources(
            csv_data,
            "case_id",
            "activity",
            "timestamp",
            Some(&["resource"]),
        ).unwrap();

        assert_eq!(events.len(), 4);
        assert_eq!(events[0].attributes.get("loan_amount").map(|s| s.as_str()), Some("15000"));
        assert_eq!(events[0].attributes.get("risk_rating").map(|s| s.as_str()), Some("Low"));

        let model = build_process_model_extended(&events, 1.0, 1.0, None, true).unwrap();

        // Edge details have propagated attributes
        let edge_details = model.edge_details.unwrap();
        let intake_review_edge = edge_details.iter().find(|e| e.id == "Intake->Review").unwrap();
        assert_eq!(intake_review_edge.cases.len(), 2);
        assert_eq!(intake_review_edge.cases[0].attributes.get("loan_amount").map(|s| s.as_str()), Some("15000"));

        let edge_attrs = intake_review_edge.attributes.as_ref().unwrap();
        let loan_attr = edge_attrs.iter().find(|a| a.name == "loan_amount").unwrap();
        assert_eq!(loan_attr.unique_count, 2);

        // Node details have attribute distributions
        let node_details = model.node_details.unwrap();
        let intake_node = node_details.iter().find(|n| n.label == "Intake").unwrap();
        let node_attrs = intake_node.attributes.as_ref().unwrap();
        let risk_attr = node_attrs.iter().find(|a| a.name == "risk_rating").unwrap();
        assert_eq!(risk_attr.unique_count, 2);
    }

    #[test]
    fn test_dominant_backbone_retains_majority_rework_at_zero_path() {
        // Activity B has rework cycle (B -> B) occurring 10 times, and forward transition (B -> C) occurring only 2 times.
        // At 0% Path, B -> B is the dominant majority path and must be retained!
        let csv_data = "\
case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 08:10:00
C1,B,2026-09-01 08:20:00
C1,B,2026-09-01 08:30:00
C1,B,2026-09-01 08:40:00
C1,B,2026-09-01 08:50:00
C1,B,2026-09-01 09:00:00
C1,B,2026-09-01 09:10:00
C1,B,2026-09-01 09:20:00
C1,B,2026-09-01 09:30:00
C1,B,2026-09-01 09:40:00
C1,C,2026-09-01 10:00:00
C2,A,2026-09-01 11:00:00
C2,B,2026-09-01 11:10:00
C2,B,2026-09-01 11:20:00
C2,C,2026-09-01 12:00:00
";
        let events = parse_csv_to_events(csv_data, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model_extended(&events, 1.0, 0.0, None, true).unwrap();

        // B -> B occurs 10 times, B -> C occurs 2 times.
        // At path_pct = 0.0, B -> B MUST be retained as B's dominant outbound transition!
        let has_self_loop = model.edges.iter().any(|e| e.source == "B" && e.target == "B");
        assert!(has_self_loop, "Dominant rework self-loop B->B must be retained at 0% Path");

        // Zero disconnected islands: every visible node has incident edges
        for node in &model.nodes {
            let has_incident = model.edges.iter().any(|e| e.source == node.id || e.target == node.id);
            assert!(has_incident, "Node {} must have an incident edge", node.id);
        }
    }

    #[test]
    fn test_dominant_backbone_tie_breaking_lead_time_and_recursion() {
        // Equal frequency candidate outbound edges from A:
        // A -> B (freq 2, duration 100s)
        // A -> C (freq 2, duration 10s)
        // B has higher frequency inbound from X (freq 5), so B's dominant inbound is X -> B.
        // Therefore, A's dominant outbound selection between A -> B and A -> C must break tie
        // in favor of faster lead time (A -> C).
        let csv_data = "\
case_id,activity,timestamp
C1,A,2026-09-01 08:00:00
C1,B,2026-09-01 08:01:40
C2,A,2026-09-01 09:00:00
C2,B,2026-09-01 09:01:40
C3,A,2026-09-01 10:00:00
C3,C,2026-09-01 10:00:10
C4,A,2026-09-01 11:00:00
C4,C,2026-09-01 11:00:10
C5,X,2026-09-01 12:00:00
C5,B,2026-09-01 12:00:30
C6,X,2026-09-01 12:10:00
C6,B,2026-09-01 12:10:30
C7,X,2026-09-01 12:20:00
C7,B,2026-09-01 12:20:30
C8,X,2026-09-01 12:30:00
C8,B,2026-09-01 12:30:30
C9,X,2026-09-01 12:40:00
C9,B,2026-09-01 12:40:30
";
        let events = parse_csv_to_events(csv_data, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model_extended(&events, 1.0, 0.0, None, true).unwrap();

        let out_from_a: Vec<&DfgEdge> = model.edges.iter().filter(|e| e.source == "A").collect();
        assert_eq!(out_from_a.len(), 1);
        assert_eq!(out_from_a[0].target, "C", "A->C should be selected due to faster median lead time");
    }

    #[test]
    fn test_dominant_backbone_single_event_trace_heterogeneous_no_island() {
        // Heterogeneous log with single-event case C1: [X] and multi-event cases C2, C3: [A, B, C], C4: [A, X, C].
        // Activity X is both a start node and an end node in the log.
        // At activity_pct = 1.0 and path_pct = 0.0, node X must NOT be suppressed into a disconnected island.
        // It must retain its dominant transitions (A -> X and X -> C), guaranteeing 0 disconnected islands.
        let csv_data = "\
case_id,activity,timestamp
C1,X,2026-09-01 08:00:00
C2,A,2026-09-01 09:00:00
C2,B,2026-09-01 09:10:00
C2,C,2026-09-01 09:20:00
C3,A,2026-09-01 10:00:00
C3,B,2026-09-01 10:10:00
C3,C,2026-09-01 10:20:00
C4,A,2026-09-01 11:00:00
C4,X,2026-09-01 11:10:00
C4,C,2026-09-01 11:20:00
";
        let events = parse_csv_to_events(csv_data, "case_id", "activity", "timestamp").unwrap();
        let model = build_process_model_extended(&events, 1.0, 0.0, None, true).unwrap();

        assert_eq!(model.nodes.len(), 4, "All 4 activities A, B, C, X must be visible");

        // Every visible node must have at least 1 incident edge (zero disconnected islands)
        for node in &model.nodes {
            let incident_count = model.edges.iter().filter(|e| e.source == node.id || e.target == node.id).count();
            assert!(
                incident_count >= 1,
                "Node {} has {} incident edges; expected >= 1 to prevent disconnected island",
                node.id,
                incident_count
            );
        }

        // Specifically verify incident edges on node X
        let incident_on_x: Vec<&DfgEdge> = model.edges.iter().filter(|e| e.source == "X" || e.target == "X").collect();
        assert!(!incident_on_x.is_empty(), "Node X must retain incident edges");
        assert!(incident_on_x.iter().any(|e| e.source == "X" && e.target == "C"), "X->C dominant outbound retained");
        assert!(incident_on_x.iter().any(|e| e.source == "A" && e.target == "X"), "A->X dominant inbound retained");
    }
}


