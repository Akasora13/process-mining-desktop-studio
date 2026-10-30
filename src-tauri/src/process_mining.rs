use std::collections::{HashMap, HashSet};
use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct EventRecord {
    pub case_id: String,
    pub activity: String,
    pub timestamp: NaiveDateTime,
    pub resource: Option<String>,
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

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProcessModelResult {
    pub summary: ProcessMiningSummary,
    pub nodes: Vec<DfgNode>,
    pub edges: Vec<DfgEdge>,
    pub variants: Vec<TraceVariant>,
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

    let resource_idx = find_col("resource")
        .or_else(|| find_col("org:resource"))
        .or_else(|| find_col("user"));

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

        let resource = resource_idx
            .and_then(|idx| record.get(idx))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        records.push(EventRecord {
            case_id: case_id.to_string(),
            activity: activity.to_string(),
            timestamp,
            resource,
        });
    }

    Ok(records)
}

/// Builds the process model (DFG nodes, edges, variants, and summary) from events.
/// Implements filtering by `activity_pct` (0.0 to 1.0), `path_pct` (0.0 to 1.0),
/// and optional `selected_variant`.
pub fn build_process_model(
    events: &[EventRecord],
    activity_pct: f64,
    path_pct: f64,
    selected_variant: Option<usize>,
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
                // If invalid variant ID provided, fallback to all cases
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

    // Map: (source, target) -> Vec<duration_seconds>
    let mut edge_durations: HashMap<(String, String), Vec<f64>> = HashMap::new();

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
        }

        for i in 0..c_events.len().saturating_sub(1) {
            let src = &c_events[i];
            let tgt = &c_events[i + 1];
            let delta = (tgt.timestamp - src.timestamp).num_milliseconds() as f64 / 1000.0;
            let dur = delta.max(0.0);
            edge_durations
                .entry((src.activity.clone(), tgt.activity.clone()))
                .or_default()
                .push(dur);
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
    let keep_act_count = if n_act == 0 {
        0
    } else {
        ((n_act as f64) * clamped_act_pct).ceil() as usize
    };
    let keep_act_count = keep_act_count.clamp(if n_act > 0 { 1 } else { 0 }, n_act);

    let kept_activities: HashSet<String> = candidate_activities[..keep_act_count]
        .iter()
        .cloned()
        .collect();

    let nodes: Vec<DfgNode> = candidate_activities[..keep_act_count]
        .iter()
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
    for ((source, target), durations) in edge_durations {
        if kept_activities.contains(&source) && kept_activities.contains(&target) {
            let freq = durations.len();
            let mean_dur = durations.iter().sum::<f64>() / freq as f64;
            let median_dur = calculate_median(&durations);
            let edge_id = format!("{}->{}", source, target);

            valid_edges.push(DfgEdge {
                id: edge_id,
                source,
                target,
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

    let edges = valid_edges[..keep_edge_count].to_vec();

    Ok(ProcessModelResult {
        summary,
        nodes,
        edges,
        variants,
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
}

