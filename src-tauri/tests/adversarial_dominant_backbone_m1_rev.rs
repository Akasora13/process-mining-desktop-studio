use app_lib::process_mining::*;
use std::collections::HashSet;

/// Challenge 1: Canonical and Cascaded Diamond Topologies (0 Disconnected Islands)
#[test]
fn test_rust_diamond_topologies_zero_disconnected_islands_at_zero_path() {
    // 1.1 Canonical Diamond: A -> (B | C) -> D
    let mut events = Vec::new();
    let base_t = 1760000000i64;

    for i in 1..=10 {
        let t = base_t + (i as i64) * 3600;
        let dt1 = chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc();
        let dt2 = chrono::DateTime::from_timestamp(t + 60, 0).unwrap().naive_utc();
        let dt3 = chrono::DateTime::from_timestamp(t + 120, 0).unwrap().naive_utc();

        // Case A -> B -> D
        let c_b = format!("CB_{}", i);
        events.push(EventRecord { case_id: c_b.clone(), activity: "A".to_string(), timestamp: dt1, ..Default::default() });
        events.push(EventRecord { case_id: c_b.clone(), activity: "B".to_string(), timestamp: dt2, ..Default::default() });
        events.push(EventRecord { case_id: c_b, activity: "D".to_string(), timestamp: dt3, ..Default::default() });

        // Case A -> C -> D
        let c_c = format!("CC_{}", i);
        events.push(EventRecord { case_id: c_c.clone(), activity: "A".to_string(), timestamp: dt1, ..Default::default() });
        events.push(EventRecord { case_id: c_c.clone(), activity: "C".to_string(), timestamp: dt2, ..Default::default() });
        events.push(EventRecord { case_id: c_c, activity: "D".to_string(), timestamp: dt3, ..Default::default() });
    }

    let model = build_process_model_extended(&events, 1.0, 0.0, None, true).expect("build model");
    assert_eq!(model.nodes.len(), 4, "All 4 diamond nodes visible");

    for node in &model.nodes {
        let incident_count = model.edges.iter().filter(|e| e.source == node.id || e.target == node.id).count();
        assert!(
            incident_count >= 1,
            "Node '{}' must have >= 1 incident edge at 0% path (0 disconnected islands)",
            node.id
        );
    }
}

/// Challenge 2: Dead-End Activities with Zero Outbound Transitions
#[test]
fn test_rust_dead_end_activities_zero_islands_at_zero_path() {
    let mut events = Vec::new();
    let base_t = 1760000000i64;

    // Normal path: A -> B -> C -> End (10 cases)
    for i in 1..=10 {
        let t = base_t + (i as i64) * 3600;
        let c = format!("NORM_{}", i);
        events.push(EventRecord { case_id: c.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c.clone(), activity: "C".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 30, 0).unwrap().naive_utc(), ..Default::default() });
    }
    // DeadEnd 1: A -> B -> DeadEnd1 (5 cases)
    for i in 1..=5 {
        let t = base_t + 100000 + (i as i64) * 3600;
        let c = format!("DEAD1_{}", i);
        events.push(EventRecord { case_id: c.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c, activity: "DeadEnd1".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
    }
    // DeadEnd 2: A -> B -> DeadEnd2 (5 cases)
    for i in 1..=5 {
        let t = base_t + 200000 + (i as i64) * 3600;
        let c = format!("DEAD2_{}", i);
        events.push(EventRecord { case_id: c.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events.push(EventRecord { case_id: c, activity: "DeadEnd2".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model = build_process_model_extended(&events, 1.0, 0.0, None, true).expect("build model");
    assert_eq!(model.nodes.len(), 6, "All 6 activities visible");

    for node in &model.nodes {
        let has_incident = model.edges.iter().any(|e| e.source == node.id || e.target == node.id);
        assert!(has_incident, "Dead-end activity node '{}' must have an incident edge", node.id);
    }

    assert!(model.edges.iter().any(|e| e.id == "B->DeadEnd1"), "Dominant transition B->DeadEnd1 retained");
    assert!(model.edges.iter().any(|e| e.id == "B->DeadEnd2"), "Dominant transition B->DeadEnd2 retained");
}

/// Challenge 3: 100 Randomized Complex Topologies (Fuzzing 5-12 Activities, 0 Disconnected Islands)
#[test]
fn test_rust_100_random_topologies_fuzzing_zero_islands_at_zero_path() {
    let mut rng_state: u64 = 777123;
    let mut next_rng = || -> f64 {
        rng_state = rng_state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        ((rng_state >> 33) as f64) / ((1u64 << 31) as f64)
    };

    let mut total_graphs = 0;
    let mut total_nodes = 0;

    for g in 0..100 {
        let num_acts = 5 + ((next_rng() * 8.0) as usize).min(7); // 5 to 12
        let acts: Vec<String> = (0..num_acts).map(|a| format!("Act_{}", (b'A' + a as u8) as char)).collect();

        let num_cases = 20 + ((next_rng() * 30.0) as usize);
        let mut events = Vec::new();
        let base_t = 1760000000i64 + (g as i64) * 100000;

        for c in 0..num_cases {
            let case_id = format!("C_{}_{}", g, c);
            let trace_len = 3 + ((next_rng() * 6.0) as usize);
            let mut cur_idx = 0;
            let mut cur_t = base_t + (c as i64) * 3600;

            events.push(EventRecord {
                case_id: case_id.clone(),
                activity: acts[cur_idx].clone(),
                timestamp: chrono::DateTime::from_timestamp(cur_t, 0).unwrap().naive_utc(),
                ..Default::default()
            });

            for _ in 1..trace_len {
                cur_t += 10 + ((next_rng() * 200.0) as i64);
                let roll = next_rng();
                if roll < 0.70 {
                    cur_idx = (cur_idx + 1 + ((next_rng() * 2.0) as usize)).min(acts.len() - 1);
                } else if roll < 0.90 {
                    cur_idx = cur_idx + ((next_rng() * (acts.len() - cur_idx) as f64) as usize).min(acts.len() - cur_idx - 1);
                } else {
                    cur_idx = ((next_rng() * (cur_idx + 1) as f64) as usize).min(cur_idx);
                }

                events.push(EventRecord {
                    case_id: case_id.clone(),
                    activity: acts[cur_idx].clone(),
                    timestamp: chrono::DateTime::from_timestamp(cur_t, 0).unwrap().naive_utc(),
                    ..Default::default()
                });
            }
        }

        // Ensure all activities have at least 1 appearance
        let present: HashSet<String> = events.iter().map(|e| e.activity.clone()).collect();
        for a in &acts {
            if !present.contains(a) {
                events.push(EventRecord {
                    case_id: format!("FORCED_{}", g),
                    activity: a.clone(),
                    timestamp: chrono::DateTime::from_timestamp(base_t + 9999, 0).unwrap().naive_utc(),
                    ..Default::default()
                });
                events.push(EventRecord {
                    case_id: format!("FORCED_{}", g),
                    activity: acts[0].clone(),
                    timestamp: chrono::DateTime::from_timestamp(base_t + 10000, 0).unwrap().naive_utc(),
                    ..Default::default()
                });
            }
        }

        let model = build_process_model_extended(&events, 1.0, 0.0, None, true).expect("build model");
        total_graphs += 1;

        for node in &model.nodes {
            total_nodes += 1;
            let incident_count = model.edges.iter().filter(|e| e.source == node.id || e.target == node.id).count();
            assert!(
                incident_count >= 1,
                "Fuzz Graph #{} node '{}' has 0 incident edges at 0% path!",
                g,
                node.id
            );
        }
    }

    assert_eq!(total_graphs, 100);
    println!("Rust Fuzzing: Verified 100 graphs ({} total nodes) have 0 disconnected islands at 0% path", total_nodes);
}

/// Challenge 4: Majority Rework Retention (80% Self-Loop & 75% Cycle at 0% Path)
#[test]
fn test_rust_majority_rework_retention_at_zero_path() {
    // 4.1 80% Majority Self-Loop: A -> A (80 times) vs A -> B (20 times)
    let mut events = Vec::new();
    let base_t = 1760000000i64;

    for c in 1..=20 {
        let case_id = format!("C_{}", c);
        let mut t = base_t + (c as i64) * 3600;
        events.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        for _ in 1..=4 {
            t += 10;
            events.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        }
        t += 10;
        events.push(EventRecord { case_id: case_id, activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model = build_process_model_extended(&events, 1.0, 0.0, None, true).expect("build model");
    let loop_edge = model.edges.iter().find(|e| e.source == "A" && e.target == "A");
    assert!(loop_edge.is_some(), "80% majority self-loop A->A MUST be retained at 0% path");
    assert_eq!(loop_edge.unwrap().frequency, 80);

    // 4.2 Multi-step 75% Majority Rework Cycle: B -> A (75 times) vs B -> C (25 times)
    let mut events_cycle = Vec::new();
    for c in 1..=25 {
        let case_id = format!("CYC_{}", c);
        let mut t = base_t + (c as i64) * 3600;
        events_cycle.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        for _ in 0..3 {
            t += 10;
            events_cycle.push(EventRecord { case_id: case_id.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
            t += 10;
            events_cycle.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        }
        t += 10;
        events_cycle.push(EventRecord { case_id: case_id.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        t += 10;
        events_cycle.push(EventRecord { case_id: case_id, activity: "C".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_cycle = build_process_model_extended(&events_cycle, 1.0, 0.0, None, true).expect("build model cycle");
    let rework_edge = model_cycle.edges.iter().find(|e| e.source == "B" && e.target == "A");
    assert!(rework_edge.is_some(), "75% majority rework cycle B->A MUST be retained at 0% path");
    assert_eq!(rework_edge.unwrap().frequency, 75);

    // 4.3 Boundary: 52% Majority Rework (Retained) vs 50% Forward
    let mut events_bnd = Vec::new();
    for c in 1..=26 {
        let case_id = format!("REW_{}", c);
        let t = base_t + (c as i64) * 3600;
        events_bnd.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_bnd.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_bnd.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
        events_bnd.push(EventRecord { case_id: case_id, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 30, 0).unwrap().naive_utc(), ..Default::default() });
    }
    for c in 1..=50 {
        let case_id = format!("FWD_{}", c);
        let t = base_t + 100000 + (c as i64) * 3600;
        events_bnd.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_bnd.push(EventRecord { case_id: case_id.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_bnd.push(EventRecord { case_id: case_id, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_bnd = build_process_model_extended(&events_bnd, 1.0, 0.0, None, true).expect("build model boundary");
    assert!(model_bnd.edges.iter().any(|e| e.source == "A" && e.target == "A"), "52% majority rework A->A must be retained");

    // 4.4 Negative Control: 49% Minority Rework (Dropped at 0% Path)
    let mut events_neg = Vec::new();
    for c in 1..=26 {
        let case_id = format!("REW_{}", c);
        let t = base_t + (c as i64) * 3600;
        events_neg.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_neg.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_neg.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
        events_neg.push(EventRecord { case_id: case_id, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 30, 0).unwrap().naive_utc(), ..Default::default() });
    }
    for c in 1..=54 {
        let case_id = format!("FWD_{}", c);
        let t = base_t + 100000 + (c as i64) * 3600;
        events_neg.push(EventRecord { case_id: case_id.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_neg.push(EventRecord { case_id: case_id.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_neg.push(EventRecord { case_id: case_id, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_neg = build_process_model_extended(&events_neg, 1.0, 0.0, None, true).expect("build model neg");
    assert!(!model_neg.edges.iter().any(|e| e.source == "A" && e.target == "A"), "Minority rework A->A (52 < 54) must NOT be retained");
    assert!(model_neg.edges.iter().any(|e| e.source == "A" && e.target == "B"), "Majority forward A->B (54) must be retained");
}

/// Challenge 5: 50-50 Tie-Breaking Invariants (Median Lead Time, Mean, Recursion, Determinism)
#[test]
fn test_rust_50_50_tie_breaking_invariants() {
    let base_t = 1760000000i64;

    // 5.1 Faster Median Lead Time Wins
    let mut events_med = Vec::new();
    for i in 1..=50 {
        let t = base_t + (i as i64) * 3600;
        let c_b = format!("AB_{}", i);
        events_med.push(EventRecord { case_id: c_b.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_b.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 180, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_b, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 200, 0).unwrap().naive_utc(), ..Default::default() });

        let c_c = format!("AC_{}", i);
        events_med.push(EventRecord { case_id: c_c.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_c.clone(), activity: "C".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 30, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_c, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 200, 0).unwrap().naive_utc(), ..Default::default() });
    }
    for i in 1..=60 {
        let t = base_t + 500000 + (i as i64) * 3600;
        let c_xb = format!("XB_{}", i);
        events_med.push(EventRecord { case_id: c_xb.clone(), activity: "X".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_xb.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 50, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_xb, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 100, 0).unwrap().naive_utc(), ..Default::default() });

        let c_yc = format!("YC_{}", i);
        events_med.push(EventRecord { case_id: c_yc.clone(), activity: "Y".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_yc.clone(), activity: "C".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 50, 0).unwrap().naive_utc(), ..Default::default() });
        events_med.push(EventRecord { case_id: c_yc, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 100, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_med = build_process_model_extended(&events_med, 1.0, 0.0, None, true).expect("build model med");
    let out_a: Vec<&DfgEdge> = model_med.edges.iter().filter(|e| e.source == "A").collect();
    assert_eq!(out_a.len(), 1, "Only 1 dominant outbound transition from A");
    assert_eq!(out_a[0].target, "C", "Faster lead time A->C (30s) must win tie over slower A->B (180s)");

    // 5.2 Equal Frequency: Forward Transition Beats Self-Loop (rec_score 0 < 2)
    let mut events_fwd_loop = Vec::new();
    for i in 1..=50 {
        let t = base_t + (i as i64) * 3600;
        let c_loop = format!("LOOP_{}", i);
        events_fwd_loop.push(EventRecord { case_id: c_loop.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_loop.push(EventRecord { case_id: c_loop.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_loop.push(EventRecord { case_id: c_loop, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });

        let c_fwd = format!("FWD_{}", i);
        events_fwd_loop.push(EventRecord { case_id: c_fwd.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_loop.push(EventRecord { case_id: c_fwd.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_loop.push(EventRecord { case_id: c_fwd, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
    }
    for i in 1..=60 {
        let t = base_t + 500000 + (i as i64) * 3600;
        let c_xb = format!("XB_{}", i);
        events_fwd_loop.push(EventRecord { case_id: c_xb.clone(), activity: "X".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_loop.push(EventRecord { case_id: c_xb.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_loop.push(EventRecord { case_id: c_xb, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_fwd_loop = build_process_model_extended(&events_fwd_loop, 1.0, 0.0, None, true).expect("build model fwd loop");
    let out_a_loop: Vec<&DfgEdge> = model_fwd_loop.edges.iter().filter(|e| e.source == "A").collect();
    assert_eq!(out_a_loop.len(), 1);
    assert_eq!(out_a_loop[0].target, "B", "Forward transition A->B must beat self-loop A->A on 50-50 tie");

    // 5.3 Forward Transition Beats Backward Rework Cycle
    let mut events_fwd_rew = Vec::new();
    for i in 1..=50 {
        let t = base_t + (i as i64) * 3600;
        let c_a = format!("CA_{}", i);
        events_fwd_rew.push(EventRecord { case_id: c_a.clone(), activity: "Start".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_a.clone(), activity: "Mid".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_a.clone(), activity: "Target".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_a, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 30, 0).unwrap().naive_utc(), ..Default::default() });

        let c_b = format!("CB_{}", i);
        events_fwd_rew.push(EventRecord { case_id: c_b.clone(), activity: "Start".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_b.clone(), activity: "Mid".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_b.clone(), activity: "Start".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 20, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_b.clone(), activity: "Target".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 30, 0).unwrap().naive_utc(), ..Default::default() });
        events_fwd_rew.push(EventRecord { case_id: c_b, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 40, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_fwd_rew = build_process_model_extended(&events_fwd_rew, 1.0, 0.0, None, true).expect("build model fwd rew");
    let out_mid: Vec<&DfgEdge> = model_fwd_rew.edges.iter().filter(|e| e.source == "Mid").collect();
    assert_eq!(out_mid.len(), 1);
    assert_eq!(out_mid[0].target, "Target", "Forward Mid->Target must beat backward rework Mid->Start on 50-50 tie");

    // 5.4 Backward Rework Beats Self-Loop
    let mut events_rew_loop = Vec::new();
    for i in 1..=100 {
        let t = base_t + (i as i64) * 3600;
        let c = format!("INIT_{}", i);
        events_rew_loop.push(EventRecord { case_id: c.clone(), activity: "Start".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 5, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 10, 0).unwrap().naive_utc(), ..Default::default() });
    }
    for i in 1..=50 {
        let t = base_t + 500000 + (i as i64) * 3600;
        let c_rew = format!("REW_{}", i);
        events_rew_loop.push(EventRecord { case_id: c_rew.clone(), activity: "Start".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c_rew.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 5, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c_rew.clone(), activity: "A".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 15, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c_rew, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 25, 0).unwrap().naive_utc(), ..Default::default() });

        let c_loop = format!("LOOP_{}", i);
        events_rew_loop.push(EventRecord { case_id: c_loop.clone(), activity: "Start".to_string(), timestamp: chrono::DateTime::from_timestamp(t, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c_loop.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 5, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c_loop.clone(), activity: "B".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 15, 0).unwrap().naive_utc(), ..Default::default() });
        events_rew_loop.push(EventRecord { case_id: c_loop, activity: "End".to_string(), timestamp: chrono::DateTime::from_timestamp(t + 25, 0).unwrap().naive_utc(), ..Default::default() });
    }

    let model_rew_loop = build_process_model_extended(&events_rew_loop, 1.0, 0.0, None, true).expect("build model rew loop");
    let out_b: Vec<&DfgEdge> = model_rew_loop.edges.iter().filter(|e| e.source == "B").collect();
    assert_eq!(out_b.len(), 1);
    assert_eq!(out_b[0].target, "A", "Backward rework B->A (rec_score 1) must beat self-loop B->B (rec_score 2)");

    // 5.5 Deterministic Edge ID Ordering across 100 Runs
    for _ in 0..100 {
        let m = build_process_model_extended(&events_med, 1.0, 0.0, None, true).expect("build model run");
        let out: Vec<&DfgEdge> = m.edges.iter().filter(|e| e.source == "A").collect();
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].target, "C");
    }
}
