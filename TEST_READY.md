# TEST_READY

## Status
- **State**: READY
- **Total Tests**: 126
- **Passed**: 126
- **Failed**: 0
- **Execution Command**: `npx tsx tests/runner.ts`
- **Compiler/Lint Status**: Clean build (`tsc -b && vite build` succeeded in `dist/`), 0 TypeScript errors, 0 oxlint warnings.

## Test Suite Decomposition

### Tier 1: Feature Coverage (55 tests)
- **Feature 1: `load_sample_dataset`** (5 tests) — `tests/tier1/test_f1_load_sample.ts`
  - T1.1.1: Default invocation loads full sample dataset (15 cases, 130 events, 13 activities, 16 transitions, 6 variants)
  - T1.1.2: Structure conformity of `ProcessModelResult` (nodes, edges, variants, summary)
  - T1.1.3: Summary KPI calculation and lead time formatting
  - T1.1.4: Activity threshold filtering (50% reduces activities to top 7)
  - T1.1.5: Path threshold filtering (50% reduces edges to top 8)
- **Feature 2: `parse_and_compute_dfg`** (5 tests) — `tests/tier1/test_f2_parse_dfg.ts`
  - T1.2.1: Parses dynamic CSV with custom non-standard column headers
  - T1.2.2: Computes directly-follows transitions and frequency counts
  - T1.2.3: Calculates mean and median duration per transition accurately
  - T1.2.4: Chronological sorting preserves correct sequence regardless of row ordering
  - T1.2.5: Computes trace variants correctly with case counts and percentages
- **Feature 3: Type Definitions & Serde Schema Conformity** (5 tests) — `tests/tier1/test_f3_serde_contracts.ts`
  - T1.3.1: `DfgNode` strict snake_case schema compliance
  - T1.3.2: `DfgEdge` strict snake_case schema compliance
  - T1.3.3: `TraceVariant` strict schema compliance
  - T1.3.4: `ProcessMiningSummary` strict schema compliance
  - T1.3.5: `FilterParams` & `ParseCsvParams` contract validation
- **Feature 4: ELK.js Sugiyama Hierarchical Layout** (5 tests) — `tests/tier1/test_f4_elk_layout.ts`
  - T1.4.1: Non-negative coordinates computed for all nodes
  - T1.4.2: Strict downward flow hierarchy along sequential paths
  - T1.4.3: Node bounding box non-overlapping invariant (220px x 85px)
  - T1.4.4: Edges reference valid source and target node identifiers
  - T1.4.5: Diamond branching workflow renders without cycle or overlap
- **Feature 5: CustomActivityNode Props & Badges** (5 tests) — `tests/tier1/test_f5_activity_node.ts`
  - T1.5.1: Node data contains activity label and absolute frequency
  - T1.5.2: Case coverage frequency populated accurately in node data
  - T1.5.3: Start badge indicator flag `isStart` set for initial activities
  - T1.5.4: End badge indicator flag `isEnd` set for terminal activities
  - T1.5.5: Highlighting and dimming states when a variant is selected
- **Feature 6: CustomTransitionEdge Stroke Width & Color Scales** (5 tests) — `tests/tier1/test_f6_transition_edge.ts`
  - T1.6.1: Dynamic stroke width scales proportionally between 1.5px and 8.0px
  - T1.6.2: Highest volume transition edge in dataset receives maximum stroke width (8.0px)
  - T1.6.3: Bottleneck color scale computes green, amber, red based on duration threshold
  - T1.6.4: Human readable duration pill label populated accurately in performance mode
  - T1.6.5: Normalization handles 0 or negative max duration safely without NaN
- **Feature 7: Dual Threshold Slider Calculations** (5 tests) — `tests/tier1/test_f7_threshold_sliders.ts`
  - T1.7.1: `activityPct: 1.0` preserves 100% of discovered activities
  - T1.7.2: `activityPct: 0.4` retains top 40% activities by absolute frequency
  - T1.7.3: `pathPct: 1.0` retains all valid transition edges
  - T1.7.4: `pathPct: 0.25` retains top 25% edges by frequency
  - T1.7.5: Cascade pruning: dropping an activity eliminates all incident edges
- **Feature 8: Variant Sidebar Data & Trace Highlight Filtering** (5 tests) — `tests/tier1/test_f8_variant_sidebar.ts`
  - T1.8.1: Process variants sorted strictly descending by case count frequency
  - T1.8.2: Variant percentage distribution sums to ~100%
  - T1.8.3: Sample case IDs list populated for each variant
  - T1.8.4: Selecting variant restricts active graph cases strictly to that variant
  - T1.8.5: Variant selection retains only transitions along that variant path
- **Feature 9: HeaderBar KPI Metrics** (5 tests) — `tests/tier1/test_f9_header_kpis.ts`
  - T1.9.1: Total cases KPI matches count of unique case IDs
  - T1.9.2: Total events KPI matches total ingested event records
  - T1.9.3: Total activities KPI matches unique activity set count
  - T1.9.4: Total variants KPI matches count of distinct execution patterns
  - T1.9.5: Average case lead time KPI formatted into human readable string
- **Feature 10: CSV Upload Wizard & Delimiter Detection** (5 tests) — `tests/tier1/test_f10_upload_wizard.ts`
  - T1.10.1: Automatic delimiter detection identifies comma delimiter `,`
  - T1.10.2: Automatic delimiter detection identifies semicolon delimiter `;`
  - T1.10.3: Automatic delimiter detection identifies tab delimiter `\t`
  - T1.10.4: Automatic delimiter detection identifies pipe delimiter `|`
  - T1.10.5: Column mapping identifies target columns regardless of casing or extra quotes
- **Feature 11: App Integration & Reactive Debouncing** (5 tests) — `tests/tier1/test_f11_app_integration.ts`
  - T1.11.1: Debounce logic delays execution by specified 300ms window
  - T1.11.2: Rapid successive slider moves collapse into a single recalculation
  - T1.11.3: Metric mode switch preserves graph layout topology while switching edge labels
  - T1.11.4: Duration metric switch toggles between median and mean calculations
  - T1.11.5: Dataset reset action restores default state and threshold sliders to 100%

### Tier 2: Boundary & Corner Cases (55 tests) — `tests/tier2/test_tier2_boundaries.ts`
- **B1 (Threshold Sliders)**: 0.0 activity clamping, 0.0 path zero-edges, 1.0 full preservation, NaN/negative clamping
- **B2 (Single-Event Cases)**: is_start & is_end both true, 0 transition edges, 0s duration, single activity variant
- **B3 (Self-Loops & Rework)**: source == target self-loops, repetition frequencies, successive duration delta, cycle ELK layout
- **B4 (0-Duration Edges)**: identical timestamps, formatDuration(0) = "0s", clock drift clamping, sub-second rounding
- **B5 (Bottlenecks)**: 2.5d formatting, 10.2d formatting, 1h boundary, 3599.6s rounding to 1h, red color threshold
- **B6 (Multi-Delimiter CSVs)**: semicolons with quotes, tabs with whitespace, pipes with optional fields, leading blank lines, UTF-8 BOM
- **B7 (Flexible Timestamps)**: ISO 8601 Zulu, RFC 3339 offset, 12h AM/PM, Unix epoch seconds, date-only formats
- **B8 (Invalid Columns)**: missing case col, missing activity col, missing time col, malformed timestamp error, quoted trim
- **B9 (Empty Traces)**: empty CSV string, header-only CSV, empty layout, formatDuration non-finite values, empty slice median
- **B10 (Variant IDs)**: non-existent variant fallback, negative ID fallback, single-case variant, tie-break ordering, sum integrity
- **B11 (ELK Layout Constraints)**: single node position, disconnected components spacing, fan-out spacing, fan-in routing, cycle safety

### Tier 3: Pairwise Combinations (11 tests) — `tests/tier3/test_tier3_pairwise.ts`
- T3.1: Combined activityPct (0.6) + pathPct (0.5) filtering
- T3.2: Variant selection + Performance mode duration metrics
- T3.3: Semicolon CSV upload + custom column mapping + ELK layout calculation
- T3.4: Start/End nodes identification + dynamic edge stroke width scaling
- T3.5: Dynamic threshold filtering + Variant 2 trace highlight
- T3.6: Pipe-delimited PSV + 12-hour AM/PM timestamps + DFG transition extraction
- T3.7: Self-loop rework trace + ELK Sugiyama downward layout verification
- T3.8: Single-event cases + HeaderBar 5 KPI summary cards + Start/End badges
- T3.9: Severe bottleneck (> 4 days) + bottleneck color gradient ratio calculation
- T3.10: Pruned low-frequency activities cascade-pruning incident edges + variant percentage integrity
- T3.11: Tab-delimited TSV + Unix epoch timestamps + debounced filter state updates

### Tier 4: Real-World Workload Scenarios (5 tests) — `tests/tier4/test_tier4_scenarios.ts`
- T4.1: Standard Loan Application Happy Path Audit (15 cases, 130 events, Variant 1 happy path, downward layout hierarchy)
- T4.2: Document Rework Loop & Cycle Detection (multiple rework iterations between Review and Docs)
- T4.3: Heavy Bottleneck Diagnosis in Performance Mode (3.5 day delay at Risk Assessment, red bottleneck badge)
- T4.4: Custom Enterprise TSV Ingestion with Non-Standard Columns (multi-delimiter TSV, mixed timestamps)
- T4.5: Variant Isolation & Single-Case Filter Exploration (Variant 2 isolation, active graph restriction)

## Test Directory Structure
```
tests/
├── harness/
│   ├── engine.ts              # Process mining algorithm & Serde reference engine
│   ├── layout.ts              # ELK.js Sugiyama layout harness & color/stroke calculators
│   └── testUtils.ts           # Assertion utilities & test registry
├── tier1/
│   ├── test_f1_load_sample.ts
│   ├── test_f2_parse_dfg.ts
│   ├── test_f3_serde_contracts.ts
│   ├── test_f4_elk_layout.ts
│   ├── test_f5_activity_node.ts
│   ├── test_f6_transition_edge.ts
│   ├── test_f7_threshold_sliders.ts
│   ├── test_f8_variant_sidebar.ts
│   ├── test_f9_header_kpis.ts
│   ├── test_f10_upload_wizard.ts
│   └── test_f11_app_integration.ts
├── tier2/
│   └── test_tier2_boundaries.ts
├── tier3/
│   └── test_tier3_pairwise.ts
├── tier4/
│   └── test_tier4_scenarios.ts
└── runner.ts                  # Test runner script (exits 0 on pass, 1 on fail)
```
