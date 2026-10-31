# PRD & Technical Design: Iteration 2
## Process Mining Desktop Studio — Advanced Simulation, Multi-Dimensional Slicing & Inspector Hub

**Author**: Antigravity Pair Programmer & Product Architect  
**Status**: Approved Specification  
**Version**: 2.0.0  
**Target Date**: Iteration 2  
**Repository**: [Akasora13/process-mining-desktop-studio](https://github.com/Akasora13/process-mining-desktop-studio)

---

## 1. Executive Summary & Iteration 2 Scope

Iteration 1 successfully established the core foundation: Tauri v2 desktop shell, high-performance native Rust Directly-Follows Graph (DFG) engine, outlier-resilient **Median Duration** bottleneck detection, dual threshold sliders, variant clustering, and multi-delimiter CSV ingestion.

**Iteration 2 transforms this prototype into a dynamic investigation studio.** Rather than viewing a static graph, analysts can watch events unfold in simulated time, inspect specific bottlenecks and activities with granular drill-down metrics, filter cases across multiple operational dimensions (Celonis-style), and explore graph topology with intelligent threshold sliders that guarantee a Happy-Path floor.

### In-Scope for Iteration 2:
1. **Token Simulation & Process Animation Replay**: Animated tokens traversing edges based on historical timestamps with play/pause/scrubbing and speed controls.
2. **Interactive Node & Edge Inspector**: Granular drill-down drawer revealing durations, frequency, resources, and associated Case IDs upon clicking any node or edge.
3. **Multi-Dimensional Case Slicing Engine**: Rich multi-filter system supporting Case ID search, Activity inclusion/exclusion, Timeframe / Date range, and Throughput time.
4. **Smart Sliders with Happy-Path Floor Invariant**: 
   - 0% Activity slider guarantees preservation of all Happy Path activities.
   - 0% Path slider displays the canonical non-cyclic forward path, smoothly expanding into alternative branches and recursive rework loops as the slider increases to 100%.
5. **Modernized UI Layout & Studio Sidebar**: Relocation of top KPI summary cards into an integrated multi-tab Right Sidebar, freeing vertical screen real estate for the canvas and simulation timeline.

### Deferred to Iteration 3:
* Conformance Checking & Deviation Matrix (Fitness against normative models).
* Root Cause Analysis (RCA) & Attribute Correlation.
* Resource / Social Mining (Organizational handover networks & resource workload analysis) — *to be unified with RCA in Iteration 3*.
* High-resolution Export (PNG/SVG/PDF).

---

## 2. Feature Specifications

```
+---------------------------------------------------------------------------------------------------+
|                                            HEADER BAR                                             |
|  [Logo] Process Mining Studio | Dataset: [Loan App v] | [Upload CSV] | Active Filters: [2 Active] |
+---------------------------------------------------------------------------------------------------+
|                                 SIMULATION TIMELINE CONTROLLER                                    |
|  [> Play] [|| Pause] [<< Reset] [Speed: 5x v]  |====o===================| 2026-03-15 14:30:00     |
+----------------------------------------------------------------------------------+----------------+
|                                                                                  | STUDIO SIDEBAR |
|                                                                                  | [KPI][Var][Ins]|
|                               CANVAS WORKSPACE                                   |----------------|
|                                                                                  | Selected Node: |
|   (Start)                                                                        | Assess Risk    |
|      |                                                                           | Frequency: 15  |
|      v                                                                           | Median: 2.1d   |
|   [Submit Form]                                                                  | Inflow / Out:  |
|      |                                                                           | - From Review  |
|      v                                                                           | - To Approval  |
|   [Assess Risk] ===== (Red Bottleneck / Tokens Flowing) ====> [Manager Approval] | Cases (15):    |
|      |                                                               |           | #1001, #1004...|
|      +-- (Rework loop: 0% hides, 100% shows) <-----------------------+           |                |
|                                                                                  |                |
+----------------------------------------------------------------------------------+----------------+
|  SLIDERS: Activity % [========o] (Min: Happy Path) | Path % [====o=====] (0%: Clean -> 100%: All)|
+---------------------------------------------------------------------------------------------------+
```

### Feature 1: Token Simulation & Process Animation Replay

#### 1.1 Objective & Mathematical Model
Simulate the chronological execution of cases as visible moving tokens (SVG particles) traveling across transition edges.
* Let each event $e_i = (c, a, t)$ represent Case $c$, Activity $a$, and Timestamp $t$.
* A transition edge between $(a_i \to a_{i+1})$ in Case $c$ spans time window $[t_i, t_{i+1}]$.
* Virtual simulation time $T_{sim}(\tau)$ advances linearly:
  $$T_{sim}(\tau) = T_{min} + \tau \cdot \text{speed\_multiplier}$$
* A token for Case $c$ is active on edge $e = (a_i \to a_{i+1})$ if:
  $$t_i \le T_{sim}(\tau) \le t_{i+1}$$
* Normalized position $p \in [0, 1]$ of the token along the SVG edge path:
  $$p = \frac{T_{sim}(\tau) - t_i}{t_{i+1} - t_i}$$
* In performance-critical graphs, tokens on identical edges during identical timeframes batch-render without dropping below 60 FPS.

#### 1.2 User Controls
* **Play / Pause**: Start/pause playback.
* **Timeline Scrubber**: Drag slider across $[T_{min}, T_{max}]$ to jump to specific points in time.
* **Speed Multiplier**: Toggle between `1x`, `5x`, `20x`, `50x`, `200x` real-time compression.
* **Active Token Counter**: Displays how many cases are currently in-flight.

---

### Feature 2: Interactive Node & Edge Inspector Panel

#### 2.1 Node Inspector (Triggered by clicking an Activity Node)
When an analyst selects a node in the diagram:
1. **Activity Identity**: Name, absolute frequency, case coverage (% of all cases touching this activity).
2. **Start / End Classification**: Whether this activity acts as a process initiation or terminal node.
3. **Inflow Transitions**: List of immediate predecessor activities, transition counts, and median durations.
4. **Outflow Transitions**: List of immediate successor activities, transition counts, and median durations.
5. **Resources Involved**: Frequency of events handled by each actor/role for this activity.
6. **Case IDs**: Clickable list of Case IDs that executed this activity (clicking a Case ID filters canvas to that case).

#### 2.2 Edge Inspector (Triggered by clicking a Transition Edge)
When an analyst selects a transition arrow:
1. **Source & Target**: e.g., `Assess Loan Risk` $\to$ `Manager Approval`.
2. **Transition Metrics**: Total count, percentage of cases traversing this edge.
3. **Duration Profile**:
   * **Median Duration** (Primary metric)
   * **Mean Duration**
   * **Min & Max Duration** (identifies outliers)
4. **Bottleneck Status**: Green (Healthy) / Amber (Moderate) / Red (Severe bottleneck, $> 75\text{th}$ percentile).
5. **Case Breakdown Table**: Case ID, actual start timestamp, completion timestamp, and transition duration.

---

### Feature 3: Multi-Dimensional Case Slicing Engine (Celonis-Style)

#### 3.1 Filter Dimensions
The slicing engine acts as a pre-filter before DFG graph generation and metric calculation:

| Filter Type | Operator | Behavior |
| :--- | :--- | :--- |
| **Activity Crop (Mandatory)** | `CONTAINS` | Retains only cases that passed through specified activity (e.g. `Assess Loan Risk`). |
| **Activity Exclusion** | `EXCLUDES` | Drops cases that executed specified activity (e.g. exclude cases requiring `Request Additional Documents`). |
| **Process Endpoints** | `STARTS_WITH` / `ENDS_WITH` | Filters cases by their exact entry or exit activity. |
| **Timeframe / Date Range** | `BETWEEN(t_start, t_end)` | Filters cases active within a defined chronological window. |
| **Throughput Time** | `DURATION >= X` / `<= Y` | Identifies cases taking longer or shorter than threshold (e.g. lead time $> 5 \text{ days}$). |
| **Case ID Search** | `IN [id1, id2, ...]` | Direct search / multi-select of specific case identifiers. |

#### 3.2 Reactive Cascade
When any filter is applied or removed:
1. Filtered event subset $E_{filtered}$ is determined.
2. DFG transitions, median bottleneck durations, and trace variants are recalculated instantly.
3. ELK.js layout refreshes smoothly, preserving user zoom/pan state where possible.
4. Active filter count badge displayed in HeaderBar (`"2 Filters Active"` with 1-click Reset).

---

### Feature 4: Smart Threshold Sliders with Happy-Path Floor Invariant

#### 4.1 Activity Slider (Happy-Path Baseline Guarantee)
* **Problem in Iteration 1**: Sliding Activity % down to 0% could reduce the graph to a single disconnected node or empty canvas, which provides zero analytical value.
* **Iteration 2 Invariant**:
  * Let $HP_{activities} = \{ a \in \text{Variant \#1} \}$ be the set of unique activities belonging to the most frequent execution trace (**Happy Path**).
  * Let $k_{min} = |HP_{activities}|$.
  * **Floor Rule**: At `activityPct = 0%`, the active activity set $A_{active}$ is guaranteed to include **100% of $HP_{activities}$**:
    $$A_{active}(0\%) = HP_{activities}$$
  * For $\text{activityPct} > 0\%$, additional activities outside the Happy Path are introduced ordered strictly by descending total frequency:
    $$|A_{active}(p)| = k_{min} + \lceil (|A_{total}| - k_{min}) \times p \rceil$$

#### 4.2 Path Slider (Canonical vs Rework Progressive Disclosure)
* **Problem in Iteration 1**: Path filtering pruned edges purely by arbitrary volume, sometimes severing necessary process continuity.
* **Iteration 2 Invariant**:
  * **At `pathPct = 0%`**: Display **only the canonical non-cyclic forward transitions** connecting active nodes in the Happy Path. Self-loops ($A \to A$) and backward/rework edges ($B \to A$ where $B$ is downstream) are hidden to reveal the pure forward process flow.
  * **As `pathPct` increases from $0\% \to 50\%$**: Secondary forward alternative branches connecting active nodes are revealed.
  * **As `pathPct` increases from $50\% \to 100\%$**: Recursive loops, rework cycles, and low-frequency edge deviations are progressively rendered.
  * **At `pathPct = 100%`**: All discovered transitions between active nodes are displayed.

---

### Feature 5: Modernized UI Layout & Studio Sidebar

#### 5.1 Clean HeaderBar
* Strip the 5 top summary cards out of the top navigation bar to reclaim ~90px of vertical canvas height.
* Retain:
  * Brand & Title: `Process Mining Desktop Studio`
  * Dataset Switcher: Quick toggle between `Loan Application`, `Pizza Orders`, and `Upload Custom CSV`.
  * Active Filter Indicator: Pill badge showing active filters with quick-clear button.
  * Simulation Playback Bar: Integrated playback controls and speed toggle.

#### 5.2 Studio Hub (Right Sidebar)
Consolidated tabbed drawer containing 4 functional tabs:
1. **Summary & KPIs Tab**:
   * Total Cases, Total Events, Distinct Activities, Distinct Variants.
   * Process Lead Time (Median & Mean).
   * Filtered vs Total Case ratio (e.g. `12 / 15 Cases (80%)`).
2. **Variants Tab**:
   * Ranked list of execution patterns.
   * Happy Path badge on Variant #1.
   * "Highlight on Canvas" toggle.
3. **Inspector Tab**:
   * Context-sensitive: switches automatically between **Node Inspector** and **Edge Inspector** upon canvas click.
   * Detail statistics, transition times, resource lists, and affected Case IDs.
4. **Slicing & Filters Tab**:
   * Accordion controls for Activity Crop (Contains/Excludes), Date Range Picker, and Case Search.

---

## 3. Data Contracts & Rust Engine Enhancements

### 3.1 Updated Serde Rust IPC Contracts (`src-tauri/src/process_mining.rs`)

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilterCriteria {
    pub activity_pct: f64,
    pub path_pct: f64,
    pub selected_variant_id: Option<usize>,
    pub date_range: Option<(i64, i64)>, // Unix timestamp range (min, max)
    pub include_activities: Vec<String>,
    pub exclude_activities: Vec<String>,
    pub case_ids: Vec<String>,
    pub min_lead_time_sec: Option<f64>,
    pub max_lead_time_sec: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SimulationToken {
    pub case_id: String,
    pub source_node: String,
    pub target_node: String,
    pub start_timestamp: i64,
    pub end_timestamp: i64,
    pub duration_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SimulationData {
    pub min_timestamp: i64,
    pub max_timestamp: i64,
    pub total_cases: usize,
    pub tokens: Vec<SimulationToken>,
}
```

### 3.2 Dual Engine Parity (Rust & In-Browser TypeScript)
All slicing algorithms and token extraction methods will be implemented natively in:
1. `src-tauri/src/process_mining.rs` (high-speed compiled Rust for desktop production).
2. `src/services/tauriApi.ts` (TypeScript fallback engine for browser dev mode & tests).

---

## 4. Verification & Testing Strategy

1. **Unit & Mathematical Verification**:
   - Verify Happy Path floor invariant: slider at 0% produces exactly $|HP_{activities}|$ nodes.
   - Verify Path slider non-cyclic filter: 0% path threshold contains 0 self-loops and 0 backward cycles.
2. **Slicing Invariants**:
   - Verify `EXCLUDE("Request Additional Documents")` drops Case #1002 and Case #1009 from loan application dataset.
   - Verify Date Range filter correctly bounds event timestamps.
3. **Simulation Continuity**:
   - Verify token positions $p \in [0.0, 1.0]$ with monotonic time increment.
   - Ensure 0 negative duration tokens.
4. **Automated Test Suite Expansion**:
   - Add Tier 6 test suites (`tests/tier6_iteration2/`) covering simulation, inspector data structure, slicing combinations, and happy-path floor logic.

---

## 5. Architectural Agreement & Next Steps

* **Iteration 2 Focus**: Token Simulation, Drill-down Inspector, Celonis Slicing, Happy-Path Slider Baseline, and Sidebar Hub.
* **Deferred to Iteration 3**: Conformance Checking, Root Cause Analysis, Resource/Social Mining, and High-res Export.
