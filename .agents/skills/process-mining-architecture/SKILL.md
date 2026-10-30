---
name: process-mining-architecture
description: >-
  Actionable guidelines, mathematical formulations, and best practices for building
  Process Mining applications (Directly-Follows Graph / DFG, Bottleneck analysis,
  trace variants, and ELK.js Sugiyama layouting) using Tauri, Rust, and React Flow.
---

# Process Mining Architecture & Engineering Runbook

Use this skill when designing or implementing Process Mining algorithms, event log parsers, or visual process graph interfaces.

## 1. Directly-Follows Graph (DFG) Computation
- **Definition:** For every chronologically sorted trace $\langle e_1, e_2, \dots, e_k \rangle$ per case, record directed transitions $(e_i \to e_{i+1})$.
- **Start & End Activities:** $e_1$ is marked as Start Activity, $e_k$ is marked as End Activity.
- **Metrics:**
  - Transition Frequency: Count of occurrences.
  - Duration: $\Delta t = e_{i+1}.\text{timestamp} - e_i.\text{timestamp}$.
  - Median Duration: Sort $\Delta t$, select middle element. Kebal terhadap outlier.

## 2. Trace Variant Clustering
- Generate variant signature by joining activity sequence: `act_1 -> act_2 -> ... -> act_k`.
- Count case frequency per variant, sort descending ($V_1$ is typically the Happy Path covering 30-60% of cases).

## 3. ELK.js Hierarchical Layout (Sugiyama)
Configure ELK.js layered layout:
- `elk.algorithm`: `'layered'`
- `elk.direction`: `'DOWN'`
- `elk.layered.spacing.nodeNodeBetweenLayers`: `'100'`
- `elk.spacing.nodeNode`: `'60'`
- `elk.layered.nodePlacement.strategy`: `'BRANDES_KOEPF'`
- `elk.edgeRouting`: `'SPLINES'`

## 4. Dual-Slider Graph Simplification
- **Activity Threshold (0.0 to 1.0):** Retain top activities by absolute frequency: $\lceil N_{\text{act}} \times \text{pct} \rceil$.
- **Path Threshold (0.0 to 1.0):** Retain top transitions by frequency among valid nodes: $\lceil N_{\text{edges}} \times \text{pct} \rceil$.
