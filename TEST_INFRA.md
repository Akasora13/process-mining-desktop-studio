# E2E Test Infra: Process Mining Desktop Studio

## Test Philosophy
- Opaque-box, requirement-driven testing derived from `ORIGINAL_REQUEST.md`, `docs/PRD - Process Mining Desktop Studio.md`, and `docs/Architecture & Technical Design.md`.
- Verifies real end-user behaviors: data ingestion, IPC bridge, layout mathematics, node/edge rendering parameters, dual filtering, variant tracing, and UI assembly.
- Methodology: Category-Partition + Boundary Value Analysis (BVA) + Pairwise Combinatorial Testing + Real-World Workload Testing.

## Feature Inventory & Test Mapping
| # | Feature | Source (Requirement) | Tier 1 (Coverage) | Tier 2 (Boundary) | Tier 3 (Pairwise) |
|---|---------|----------------------|:-----------------:|:-----------------:|:-----------------:|
| 1 | IPC & Browser Mock `load_sample_dataset` | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 2 | IPC & Browser Mock `parse_and_compute_dfg` | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 3 | TypeScript Contracts (`snake_case` models) | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 4 | ELK.js Sugiyama Hierarchical Layout | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |
| 5 | Custom Activity Node & Badges (Start/End) | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |
| 6 | Custom Transition Edge & Bottlenecks | ORIGINAL_REQUEST §R2 | 5 | 5 | ✓ |
| 7 | Dual Threshold Sliders (Activity & Path %) | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ |
| 8 | Variant Sidebar & Interactive Trace Highlighting | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ |
| 9 | HeaderBar KPI Summaries & Dataset Actions | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ |
| 10 | CSV Upload Wizard & Column Mapping | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ |
| 11 | Application Assembly & Reactive State Management | ORIGINAL_REQUEST §R4 | 5 | 5 | ✓ |

## Test Architecture
- **Test Runner**: Node.js/TypeScript execution script or Vitest test runner.
- **Verification Harness**: Validates API calls, data transformations, layout calculations, and DOM structure/types.
- **Pass/Fail Semantics**: All assertions must pass with exit code 0; 0 compiler errors.

## Real-World Application Scenarios (Tier 4)
| # | Scenario | Features Exercised | Complexity |
|---|----------|--------------------|------------|
| 1 | Standard Loan Application Happy Path Audit | F1, F3, F4, F5, F6, F8, F9, F11 | High |
| 2 | Rework Loop & Self-Loop Detection | F2, F4, F5, F6, F8, F10 | High |
| 3 | Heavy Bottleneck Diagnosis in Performance Mode | F1, F6, F7, F9, F11 | High |
| 4 | Custom Multi-Delimiter CSV Upload with Non-Standard Columns | F2, F3, F4, F5, F10, F11 | High |
| 5 | Variant Isolation & Single-Case Filter Exploration | F1, F7, F8, F9, F11 | High |

## Coverage Thresholds
- Tier 1: >= 55 test cases (5 per feature across 11 core feature areas)
- Tier 2: >= 55 test cases (5 boundary cases per feature)
- Tier 3: >= 11 cross-feature pairwise combination tests
- Tier 4: >= 5 real-world workload application tests
- Total Minimum Test Cases: >= 126 test cases
