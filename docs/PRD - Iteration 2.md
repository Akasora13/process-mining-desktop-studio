# PRD & Technical Design: Iteration 2
## Process Mining Desktop Studio — Advanced Simulation, Multi-Dimensional Slicing & Inspector Hub

**Author**: Antigravity Pair Programmer & Product Architect  
**Status**: Approved Specification  
**Version**: 2.1.0 (Updated with Canvas Controls, Arrowheads, Compact Nodes & Floating Inspector)  
**Target Date**: Iteration 2  
**Repository**: [Akasora13/process-mining-desktop-studio](https://github.com/Akasora13/process-mining-desktop-studio)

---

## 1. Executive Summary & Iteration 2 Scope

Iteration 1 successfully established the core foundation: Tauri v2 desktop shell, high-performance native Rust Directly-Follows Graph (DFG) engine, outlier-resilient **Median Duration** bottleneck detection, dual threshold sliders, variant clustering, and multi-delimiter CSV ingestion.

**Iteration 2 transforms this prototype into an ergonomic, dynamic investigation studio.** Rather than viewing a static graph, analysts can watch events unfold in simulated time, inspect specific bottlenecks and activities with floating drill-down windows, filter cases across multiple operational dimensions (Celonis-style), navigate with directional arrowheads, and explore graph topology with intelligent threshold sliders that guarantee a Happy-Path floor.

### In-Scope for Iteration 2:
1. **Token Simulation & Process Animation Replay**: Animated SVG particles traversing edges based on historical timestamps with play/pause/scrubbing and speed controls (`1x`, `5x`, `20x`, `50x`).
2. **Interactive Node & Edge Inspector (Floating Window + Studio Sidebar)**:
   - Clicking an Activity Node or Transition Edge opens an instant **Floating Detail Popover / Window** and populates the **Studio Sidebar** with granular metrics (Frequency, Mean, Median, Min, Max durations, Resources, and Case IDs).
3. **Multi-Dimensional Case Slicing Engine (Celonis-Style)**:
   - Case ID multi-select / search.
   - Activity Crop: Mandatory (`CONTAINS`) vs Exclude (`EXCLUDES`).
   - Timeframe / Date Range picker (`BETWEEN`).
   - Throughput / Lead time threshold filters.
4. **Smart Sliders with Happy-Path Floor Invariant**: 
   - **0% Activity Slider**: Guarantees preservation of all Happy Path activities (never produces an empty/broken graph).
   - **0% Path Slider**: Displays the canonical non-cyclic forward path, smoothly expanding into alternative branches and recursive rework loops as the slider increases to 100%.
5. **Canvas UX Refinements & Anti-Spaghetti Node Redesign**:
   - **Directional Arrowheads**: Prominent arrowheads (`markerEnd: MarkerType.ArrowClosed`) on all transition edges to eliminate flow ambiguity.
   - **Compact Node Anatomy (Anti-Bloat)**: Downsize nodes from 220px x 85px to sleek ~170px x 48px cards. Eliminate redundant repeating "cases" text; display clear activity name, concise frequency badge (e.g. `15x`), and minimalist Start/End indicator pips.
   - **Metric Toggle Rename**: Rename toggle from `Performance` to **`Time`** (toggles between **Frequency** vs **Time**).
   - **Deduplicated Canvas Controls**: Remove duplicate bottom-left zoom controls. Consolidate into a sleek top toolbar control group/dropdown containing **Zoom In**, **Zoom Out**, **Fit View**, and **Toggle Interactivity** (Lock/Unlock Pan & Zoom).
6. **Modernized UI Layout & Studio Hub Sidebar**: Relocate top KPI summary cards into an integrated multi-tab Right Sidebar (`[KPI] [Variants] [Inspector] [Filters]`), freeing vertical canvas height for the simulation timeline controller.

### Deferred to Iteration 3:
* Conformance Checking & Deviation Matrix (Fitness against normative models).
* Root Cause Analysis (RCA) & Attribute Correlation.
* Resource / Social Mining (Organizational handover networks & resource workload analysis) — *to be unified with RCA in Iteration 3*.
* High-resolution Export (PNG/SVG/PDF).

---

## 2. Feature Specifications

```
+---------------------------------------------------------------------------------------------------------------+
|                                                HEADER BAR                                                     |
|  [Logo] Process Mining Studio | Dataset: [Loan App v] | [Upload CSV] | Active Filters: [2 Active] (Reset)     |
+---------------------------------------------------------------------------------------------------------------+
|                                     SIMULATION TIMELINE CONTROLLER                                            |
|  [> Play] [|| Pause] [<< Reset] [Speed: 5x v]  |====o===================| 2026-03-15 14:30:00                 |
+----------------------------------------------------------------------------------------------+----------------+
|  TOOLBAR: Metric: [Freq | Time v] | Sliders: Act [====o] Path [==o===] | Canvas: [View Controls v]| STUDIO SIDEBAR |
+----------------------------------------------------------------------------------------------+ [KPI][Var][Ins]|
|                                                                                              |----------------|
|   (Start)                                                                                    | Selected Edge: |
|      |                                                                                       | Assess -> Appr |
|      v  (Clear Directional Arrow)                                                            | Calls: 15x     |
|   +-----------------------+                                                                  | Median: 2.1d   |
|   | 1. Submit Form   [15x]|                                                                  | Mean:   2.6d   |
|   +-----------------------+                                                                  | Min:    1.2d   |
|      |                                                                                       | Max:    4.8d   |
|      v                                                                                       | Severity: High |
|   +-----------------------+       (Bottleneck Arrow + Flowing Tokens)        +--------------+| Cases:         |
|   | 2. Assess Risk   [15x]| ===============================================> | 3. Appr [14x]|| #1001, #1004...|
|   +-----------------------+                                                  +--------------+|                |
|      |                                                                              |        |                |
|      +-- (Rework loop: 0% hides, 100% reveals) <------------------------------------+        |                |
|                                                                                              |                |
+----------------------------------------------------------------------------------------------+----------------+
```

---

### Feature 1: Token Simulation & Process Animation Replay

#### 1.1 Objective & Mathematical Model
Simulate chronological process execution as animated SVG particles traveling along transition edges.
* Let each event $e_i = (c, a, t)$ represent Case $c$, Activity $a$, and Timestamp $t$.
* A transition edge between $(a_i \to a_{i+1})$ in Case $c$ spans time window $[t_i, t_{i+1}]$.
* Virtual simulation time advances linearly:
  $$T_{sim}(\tau) = T_{min} + \tau \cdot \text{speed\_multiplier}$$
* A token is active on edge $e = (a_i \to a_{i+1})$ if $t_i \le T_{sim}(\tau) \le t_{i+1}$.
* Normalized position $p \in [0, 1]$ of the token along the SVG edge path:
  $$p = \frac{T_{sim}(\tau) - t_i}{t_{i+1} - t_i}$$
* Rendered at 60 FPS using requestAnimationFrame with token pooling to prevent memory spikes on large logs.

#### 1.2 User Controls
* **Play / Pause**: Toggle simulation playback.
* **Timeline Scrubber**: Drag slider across $[T_{min}, T_{max}]$ to jump to specific points in time.
* **Speed Multipliers**: `1x`, `5x`, `20x`, `50x`, `200x`.
* **Active Token Counter**: Displays currently active in-flight cases.

---

### Feature 2: Interactive Node & Edge Inspector (Floating Window + Studio Sidebar)

#### 2.1 Interactive Click Behavior & Floating Window
* When any Activity Node or Transition Edge is clicked:
  1. An instant **Floating Detail Window / Popover** anchors adjacent to the clicked item on the canvas.
  2. The **Studio Sidebar** switches automatically to the **Inspector** tab for persistent, deep analysis.

#### 2.2 Edge Inspector Metrics
* **Identity**: Source Activity $\to$ Target Activity (e.g. `Assess Loan Risk` $\to$ `Manager Approval`).
* **Volume Metrics**: Total Invocations (Calls count), Case Percentage (% of cases taking this path).
* **Comprehensive Duration Profile**:
  * **Median Duration** (Primary metric, outlier-resistant).
  * **Mean Duration** (Average transition time).
  * **Min Duration** (Fastest execution record).
  * **Max Duration** (Slowest bottleneck outlier).
* **Severity Status**: Normal (Green) / Moderate (Amber) / Critical Bottleneck (Red).
* **Case Roster**: List of individual Case IDs with their specific start time, end time, and delta.

#### 2.3 Node Inspector Metrics
* **Identity**: Activity Name, Absolute Frequency, Case Coverage percentage.
* **Topology**: In-Degree (predecessors) and Out-Degree (successors) with volume deltas.
* **Resources**: Actors/roles executing this activity.
* **Case Roster**: Clickable Case IDs passing through this node.

---

### Feature 3: Multi-Dimensional Case Slicing Engine (Celonis-Style)

#### 3.1 Filter Dimensions
Acts as a reactive pre-filter before DFG graph generation and metric calculation:

| Filter Type | Operator | Behavior |
| :--- | :--- | :--- |
| **Activity Crop (Mandatory)** | `CONTAINS` | Retains only cases that executed specified activity. |
| **Activity Exclusion** | `EXCLUDES` | Drops cases that executed specified activity (e.g. remove rework cases). |
| **Process Endpoints** | `STARTS_WITH` / `ENDS_WITH` | Filters cases by initial or final activity. |
| **Timeframe / Date Range** | `BETWEEN(t_start, t_end)` | Filters cases active within a defined chronological window. |
| **Throughput Time** | `DURATION >= X` / `<= Y` | Identifies cases exceeding lead time thresholds. |
| **Case ID Search** | `IN [id1, id2, ...]` | Search / multi-select specific case identifiers. |

#### 3.2 Reactive Cascade
Applying or removing any filter triggers immediate graph recomputation, variant re-clustering, and layout update, with an active filter badge in the HeaderBar.

---

### Feature 4: Smart Threshold Sliders with Happy-Path Floor Invariant

#### 4.1 Activity Slider (Happy-Path Baseline Guarantee)
* **Floor Rule**: At `activityPct = 0%`, the active activity set $A_{active}$ is guaranteed to include **100% of the Happy Path activities** (Variant #1):
  $$A_{active}(0\%) = HP_{activities}$$
* Moving the slider towards $100\%$ progressively introduces secondary activities ordered strictly by descending frequency.

#### 4.2 Path Slider (Canonical vs Rework Progressive Disclosure)
* **At `pathPct = 0%`**: Display **only the canonical non-cyclic forward transitions** connecting active nodes in the Happy Path (hides self-loops $A \to A$ and backward cycles $B \to A$).
* **At `0% - 50%`**: Introduces alternative forward branches connecting active nodes.
* **At `50% - 100%`**: Progressively reveals recursive loops, rework cycles, and low-frequency edge deviations.
* **At `100%`**: Displays all discovered transitions between active nodes.

---

### Feature 5: Canvas UX Refinements & Anti-Spaghetti Redesign

#### 5.1 Clear Directional Arrowheads
* All edges render with prominent, high-contrast closed arrowheads (`markerEnd: { type: MarkerType.ArrowClosed }`).
* Arrowhead colors match edge bottleneck status (Green $\to$ Amber $\to$ Red) to clearly communicate both **flow direction** and **delay severity**.

#### 5.2 Compact Node Anatomy (Anti-Bloat)
* Node dimensions reduced from 220px x 85px to a streamlined ~170px x 48px card.
* **Eliminate Text Bloat**: Remove redundant repeating words like `"cases"`, `"cases"`, `"cases"`.
* **Clean Card Layout**:
  * Left: Status pip / dot (Green for Start, Slate for Internal, Red for End).
  * Center: Activity Name (clean font, bold, truncated with tooltip if necessary).
  * Right: Compact Frequency Pill (e.g. `15x`).
* Drastically reduces canvas crowding, preventing spaghetti-diagram confusion on complex event logs.

#### 5.3 Metric Nomenclature
* Rename metric toggle from `Performance` to **`Time`** in the control toolbar (options: **Frequency** vs **Time**, with Median vs Mean duration selection).

#### 5.4 Deduplicated Canvas Controls & Dropdown
* Remove the redundant bottom-left zoom controls overlay (`<Controls />`).
* Move canvas viewport management into the top control toolbar as a compact button group or dropdown:
  * **Zoom In** (`+`)
  * **Zoom Out** (`-`)
  * **Fit View** (`[ ]`)
  * **Toggle Interactivity** (`Lock / Unlock` canvas dragging & zooming)

---

### Feature 6: Modernized UI Layout & Studio Hub Sidebar

#### 6.1 Clean HeaderBar
* Strip the 5 top summary cards from the top bar to reclaim vertical screen space.
* Retain: Logo/Title, Dataset Switcher, Active Filter Pills, and CSV Upload trigger.

#### 6.2 Studio Hub (Right Sidebar)
Consolidated multi-tab drawer:
1. **Summary & KPIs Tab**: Total Cases, Total Events, Distinct Activities, Variants, Lead Time.
2. **Variants Tab**: Ranked execution traces, Happy Path badge, "Highlight on Canvas" toggle.
3. **Inspector Tab**: Contextual deep-dive for selected Node or Edge.
4. **Slicing & Filters Tab**: Accordion controls for Activity Crop, Date Range, and Case Search.

---

## 3. Data Contracts & Rust Engine Enhancements

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilterCriteria {
    pub activity_pct: f64,
    pub path_pct: f64,
    pub selected_variant_id: Option<usize>,
    pub date_range: Option<(i64, i64)>,
    pub include_activities: Vec<String>,
    pub exclude_activities: Vec<String>,
    pub case_ids: Vec<String>,
    pub min_lead_time_sec: Option<f64>,
    pub max_lead_time_sec: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EdgeDetailMetrics {
    pub source: String,
    pub target: String,
    pub total_calls: usize,
    pub case_count: usize,
    pub case_pct: f64,
    pub median_duration_sec: f64,
    pub mean_duration_sec: f64,
    pub min_duration_sec: f64,
    pub max_duration_sec: f64,
    pub cases: Vec<CaseTransitionTiming>,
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

---

## 4. Verification & Testing Strategy

1. **Canvas & Layout Verification**:
   - Verify closed arrowheads render at the target node of every transition edge.
   - Verify compact node dimensions (170px x 48px) prevent overlap during ELK.js Sugiyama layout.
   - Verify bottom-left zoom controls are removed and top control dropdown executes Zoom In/Out, Fit View, and Interactivity Toggle cleanly.
2. **Floating Inspector & Metric Naming**:
   - Verify clicking an edge renders floating window with Median, Mean, Min, and Max duration.
   - Verify toolbar metric toggle reads "Time" instead of "Performance".
3. **Happy Path Floor & Slicing Invariants**:
   - Slider at 0% activity retains 100% of Happy Path activities.
   - Slider at 0% path contains 0 self-loops and 0 backward cycles.
   - Activity exclude filter drops target cases accurately.
