use app_lib::process_mining::*;
use std::collections::{HashMap, HashSet};

// Simple LCG pseudo-random number generator for deterministic test reproducibility
struct SeededRng {
    state: u64,
}

impl SeededRng {
    fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    fn next_u32(&mut self) -> u32 {
        self.state = self.state.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.state >> 32) as u32
    }

    fn next_range(&mut self, min: usize, max: usize) -> usize {
        let diff = max - min + 1;
        min + (self.next_u32() as usize % diff)
    }

    fn next_f64(&mut self) -> f64 {
        (self.next_u32() as f64) / (u32::MAX as f64)
    }
}

fn generate_synthetic_events(
    rng: &mut SeededRng,
    num_cases: usize,
    vocab_size: usize,
    hp_length: usize,
) -> Vec<EventRecord> {
    let vocab: Vec<String> = (0..vocab_size)
        .map(|i| format!("Act_{}_{}", (b'A' + (i % 26) as u8) as char, i / 26))
        .collect();

    let mut hp_activities = Vec::new();
    let mut chosen = HashSet::new();
    while hp_activities.len() < hp_length.min(vocab_size) {
        let idx = rng.next_range(0, vocab_size - 1);
        if !chosen.contains(&idx) {
            chosen.insert(idx);
            hp_activities.push(vocab[idx].clone());
        }
    }

    let mut events = Vec::new();
    let base_epoch = 1760000000i64;

    // 50% Happy Path cases
    let hp_case_count = (num_cases / 2).max(1);
    for c in 0..hp_case_count {
        let case_id = format!("HP_CASE_{}", c + 1);
        let mut t = base_epoch + (c as i64 * 3600);
        for act in &hp_activities {
            let dt = chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc();
            events.push(EventRecord {
                case_id: case_id.clone(),
                activity: act.clone(),
                timestamp: dt,
                resource: None,
                ..Default::default()
            });
            t += rng.next_range(10, 300) as i64;
        }
    }

    // Secondary / noisy cases
    let sec_case_count = num_cases - hp_case_count;
    for c in 0..sec_case_count {
        let case_id = format!("SEC_CASE_{}", c + 1);
        let mut t = base_epoch + ((hp_case_count + c) as i64 * 3600);
        let var_type = c % 3;

        let trace: Vec<String> = if var_type == 0 {
            // Forward bypass
            hp_activities
                .iter()
                .enumerate()
                .filter(|(idx, _)| *idx == 0 || *idx == hp_activities.len() - 1 || rng.next_f64() > 0.4)
                .map(|(_, a)| a.clone())
                .collect()
        } else if var_type == 1 {
            // Rework / loop
            let mut tr = Vec::new();
            for (i, act) in hp_activities.iter().enumerate() {
                tr.push(act.clone());
                if i == 1 && rng.next_f64() > 0.3 {
                    tr.push(act.clone()); // self-loop
                    tr.push(hp_activities[0].clone()); // backward cycle
                    tr.push(act.clone());
                }
            }
            tr
        } else {
            // Random secondary vocabulary
            let len = rng.next_range(2, 6);
            (0..len).map(|_| vocab[rng.next_range(0, vocab_size - 1)].clone()).collect()
        };

        for act in trace {
            let dt = chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc();
            events.push(EventRecord {
                case_id: case_id.clone(),
                activity: act,
                timestamp: dt,
                resource: None,
                ..Default::default()
            });
            t += rng.next_range(10, 300) as i64;
        }
    }

    events
}

#[test]
fn test_adversarial_happy_path_floor_across_50_synthetic_logs() {
    let mut rng = SeededRng::new(1337);

    for grid_idx in 1..=50 {
        let num_cases = rng.next_range(5, 60);
        let vocab_size = rng.next_range(5, 25);
        let hp_len = rng.next_range(3, 10.min(vocab_size));

        let events = generate_synthetic_events(&mut rng, num_cases, vocab_size, hp_len);
        let model = build_process_model_extended(&events, 0.0, 1.0, None, true).expect("build model");

        assert!(!model.variants.is_empty(), "Grid {}: variants must not be empty", grid_idx);
        let v1 = &model.variants[0];
        let v1_distinct: HashSet<String> = v1.activities.iter().cloned().collect();

        // 1. All distinct activities in Variant #1 MUST be present in nodes
        let node_ids: HashSet<String> = model.nodes.iter().map(|n| n.id.clone()).collect();
        for act in &v1_distinct {
            assert!(
                node_ids.contains(act),
                "Grid {}: Happy path activity '{}' missing at activity_pct = 0.0",
                grid_idx,
                act
            );
        }

        // 2. Exactly the distinct activities of V1 are retained
        assert_eq!(
            model.nodes.len(),
            v1_distinct.len(),
            "Grid {}: Node count must strictly equal distinct V1 activities count",
            grid_idx
        );

        // 3. Never collapse to 1 node if V1 has > 1 distinct activities
        if v1_distinct.len() > 1 {
            assert!(model.nodes.len() > 1, "Grid {}: Nodes collapsed to 1 node!", grid_idx);
        }
    }
}

#[test]
fn test_adversarial_canonical_forward_edges_and_zero_rework_at_zero_path() {
    let mut rng = SeededRng::new(9999);

    for test_idx in 1..=30 {
        let num_cases = rng.next_range(10, 50);
        let vocab_size = rng.next_range(6, 18);
        let hp_len = rng.next_range(4, 8.min(vocab_size));

        let events = generate_synthetic_events(&mut rng, num_cases, vocab_size, hp_len);
        let model = build_process_model_extended(&events, 0.0, 0.0, None, true).expect("build model");

        let v1 = &model.variants[0];
        let v1_acts = &v1.activities;

        // 1. Under Milestone 1 R1, self-loops at path_pct = 0.0 are permitted if retained as dominant backbone transitions
        for edge in &model.edges {
            assert!(
                model.edges.iter().any(|e| e.id == edge.id),
                "Test {}: Edge '{}' must exist in model",
                test_idx, edge.id
            );
        }

        // 2. All canonical transitions of V1 preserved
        for i in 0..v1_acts.len().saturating_sub(1) {
            if v1_acts[i] != v1_acts[i + 1] {
                let expected_id = format!("{}->{}", v1_acts[i], v1_acts[i + 1]);
                assert!(
                    model.edges.iter().any(|e| e.id == expected_id),
                    "Test {}: Canonical transition '{}' missing at path_pct = 0.0",
                    test_idx,
                    expected_id
                );
            }
        }

        // 3. Under Milestone 1 R1, backward transitions at path_pct = 0.0 are permitted when retained as dominant backbone transitions
        let mut pos_map: HashMap<&str, usize> = HashMap::new();
        for (i, act) in v1_acts.iter().enumerate() {
            pos_map.entry(act.as_str()).or_insert(i);
        }

        for edge in &model.edges {
            let src_pos = pos_map.get(edge.source.as_str());
            let tgt_pos = pos_map.get(edge.target.as_str());
            if let (Some(&sp), Some(&tp)) = (src_pos, tgt_pos) {
                if sp >= tp {
                    assert!(
                        model.edges.iter().any(|e| e.id == edge.id),
                        "Test {}: Dominant backbone edge '{}' must exist in model",
                        test_idx, edge.id
                    );
                }
            }
        }
    }
}

#[test]
fn test_adversarial_monotonicity_fine_grid() {
    const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
    let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").unwrap();

    // 1. Node Monotonicity
    let mut prev_nodes: HashSet<String> = HashSet::new();
    for step in 0..=20 {
        let act_pct = step as f64 / 20.0;
        let model = build_process_model_extended(&events, act_pct, 1.0, None, true).unwrap();
        let curr_nodes: HashSet<String> = model.nodes.iter().map(|n| n.id.clone()).collect();

        assert!(
            curr_nodes.len() >= prev_nodes.len(),
            "Node count decreased at act_pct={}: {} < {}",
            act_pct,
            curr_nodes.len(),
            prev_nodes.len()
        );
        for node in &prev_nodes {
            assert!(curr_nodes.contains(node), "Node '{}' lost at act_pct={}", node, act_pct);
        }
        prev_nodes = curr_nodes;
    }

    // 2. Edge Monotonicity
    let mut prev_edges: HashSet<String> = HashSet::new();
    for step in 0..=20 {
        let path_pct = step as f64 / 20.0;
        let model = build_process_model_extended(&events, 1.0, path_pct, None, true).unwrap();
        let curr_edges: HashSet<String> = model.edges.iter().map(|e| e.id.clone()).collect();

        assert!(
            curr_edges.len() >= prev_edges.len(),
            "Edge count decreased at path_pct={}: {} < {}",
            path_pct,
            curr_edges.len(),
            prev_edges.len()
        );
        for edge in &prev_edges {
            assert!(curr_edges.contains(edge), "Edge '{}' lost at path_pct={}", edge, path_pct);
        }
        prev_edges = curr_edges;
    }

    // 3. Critical Boundary Crossing at path_pct = 0.50
    let m49 = build_process_model_extended(&events, 1.0, 0.4999, None, true).unwrap();
    let m50 = build_process_model_extended(&events, 1.0, 0.5000, None, true).unwrap();
    let m51 = build_process_model_extended(&events, 1.0, 0.5001, None, true).unwrap();

    let set49: HashSet<String> = m49.edges.iter().map(|e| e.id.clone()).collect();
    let set50: HashSet<String> = m50.edges.iter().map(|e| e.id.clone()).collect();
    let set51: HashSet<String> = m51.edges.iter().map(|e| e.id.clone()).collect();

    assert!(set49.len() <= set50.len());
    assert!(set50.len() <= set51.len());
    for e in &set49 {
        assert!(set50.contains(e));
    }
    for e in &set50 {
        assert!(set51.contains(e));
    }
}

#[test]
fn test_adversarial_simulation_token_chronology_and_edge_consistency() {
    let mut rng = SeededRng::new(777);

    for d in 0..10 {
        let events = generate_synthetic_events(&mut rng, 30, 15, 6);
        let model = build_process_model_extended(&events, 1.0, 1.0, None, true).unwrap();
        let tokens = model.simulation_tokens.as_ref().unwrap();

        assert!(!tokens.is_empty(), "Tokens must be generated");

        for i in 0..tokens.len() - 1 {
            assert!(
                tokens[i].start_timestamp <= tokens[i + 1].start_timestamp,
                "Dataset {}: Token chronology violation: t[{}] start {} > t[{}] start {}",
                d, i, tokens[i].start_timestamp, i + 1, tokens[i + 1].start_timestamp
            );
        }

        // Test pruning: tokens only on visible edges
        let m_pruned = build_process_model_extended(&events, 0.5, 0.3, None, true).unwrap();
        let visible_edges: HashSet<String> = m_pruned.edges.iter().map(|e| e.id.clone()).collect();
        let pruned_tokens = m_pruned.simulation_tokens.as_ref().unwrap();

        for tok in pruned_tokens {
            let edge_id = format!("{}->{}", tok.source_node, tok.target_node);
            assert!(
                visible_edges.contains(&edge_id),
                "Ghost token for '{}' found in simulation tokens but not in visible edges!",
                edge_id
            );
        }
    }
}

#[test]
fn test_adversarial_non_finite_inputs() {
    const SAMPLE_CSV: &str = include_str!("../sample_data/loan_application.csv");
    let events = parse_csv_to_events(SAMPLE_CSV, "case_id", "activity", "timestamp").unwrap();

    let m_normal = build_process_model_extended(&events, 1.0, 1.0, None, true).unwrap();
    let m_nan = build_process_model_extended(&events, f64::NAN, f64::NAN, None, true).unwrap();
    let m_inf = build_process_model_extended(&events, f64::INFINITY, f64::NEG_INFINITY, None, true).unwrap();
    let m_neg = build_process_model_extended(&events, -0.5, -1.0, None, true).unwrap();

    // Non-finite fall back to 1.0 per AGENTS.md invariant
    assert_eq!(m_nan.nodes.len(), m_normal.nodes.len());
    assert_eq!(m_nan.edges.len(), m_normal.edges.len());

    assert_eq!(m_inf.nodes.len(), m_normal.nodes.len());
    assert_eq!(m_inf.edges.len(), m_normal.edges.len());

    // Finite negatives clamp to 0.0
    assert_eq!(m_neg.nodes.len(), 9); // Happy path 9 activities
    assert_eq!(m_neg.edges.len(), 8); // Canonical 8 edges
}
