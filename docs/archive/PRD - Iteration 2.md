# PRD & Technical Design: Iteration 2
## Process Mining Desktop Studio — Advanced Simulation, Multi-Dimensional Slicing, Data Viewer & Project State

**Author**: Antigravity Pair Programmer & Product Architect  
**Status**: Approved Specification (Updated via /grill-me)  
**Version**: 2.3.0 (Iteration 2 Refinements Edition: Resizable Sidebar, Dynamic Replay, Multi-Resource & Slicing)  
**Target Date**: Iteration 2  
**Repository**: [Akasora13/process-mining-desktop-studio](https://github.com/Akasora13/process-mining-desktop-studio)

---

## 1. Executive Summary & Iteration 2 Scope

Iteration 1 successfully established the core foundation: Tauri v2 desktop shell, high-performance native Rust Directly-Follows Graph (DFG) engine, outlier-resilient **Median Duration** bottleneck detection, dual threshold sliders, variant clustering, and multi-delimiter CSV ingestion.

**Iteration 2 transforms this prototype into a full-featured, professional process mining studio.** Rather than viewing a static graph tied to hardcoded sample data, analysts can:
1. Start cleanly from a welcoming onboarding hub (uploading custom data, loading saved projects, or exploring samples).
2. Save and load their analytical sessions (`.pms` project files).
3. Inspect raw event logs in a dedicated tabular data viewer.
4. Watch chronological event propagation in simulated time (Token Simulation).
5. Interactively inspect nodes and edges with instant floating popovers and sidebar drill-down.
6. Slice cases across multiple operational dimensions (Celonis-style).
7. Navigate an ultra-clean canvas with closed directional arrowheads, anti-bloat compact nodes, and consolidated top viewport controls.

---

### In-Scope for Iteration 2:
1. **Welcome / Onboarding Hub & Decoupled Dataset Initialization**:
   - Eliminate hardcoded compile-time sample file dependence.
   - Clean initial screen offering 3 paths: **Upload Custom Event Log**, **Open Saved Project (.pms)**, or **Try Sample Dataset**.
2. **Project Persistence (Save & Load Project `.pms`)**:
   - Serialize/deserialize entire analysis state (raw data, column mappings, active filters, slider positions, metric modes) to a `.pms` JSON file.
3. **Raw Event Log Viewer (Tabular Data Modal)**:
   - Searchable, sortable, paginated table view of ingested event logs for auditing raw records behind the process graph.
4. **Token Simulation & Process Animation Replay**:
   - Animated SVG particles traversing edges based on historical timestamps with play/pause/scrubbing and speed controls (`1x`, `5x`, `20x`, `50x`).
5. **Interactive Node & Edge Inspector (Floating Window + Studio Sidebar)**:
   - Clicking an Activity Node or Transition Edge opens an instant **Floating Detail Popover / Window** and populates the **Studio Sidebar** with granular metrics (Frequency, Mean, Median, Min, Max durations, Resources, and Case IDs).
6. **Multi-Dimensional Case Slicing Engine (Celonis-Style)**:
   - Case ID multi-select / search.
   - Activity Crop: Mandatory (`CONTAINS`) vs Exclude (`EXCLUDES`).
   - Timeframe / Date Range picker (`BETWEEN`).
   - Throughput / Lead time threshold filters.
7. **Smart Sliders with Happy-Path Floor Invariant**: 
   - **0% Activity Slider**: Guarantees preservation of all Happy Path activities (never produces an empty/broken graph).
   - **0% Path Slider**: Displays the canonical non-cyclic forward path, smoothly expanding into alternative branches and recursive rework loops as the slider increases to 100%.
8. **Canvas UX Refinements & Anti-Spaghetti Node Redesign**:
   - **Directional Arrowheads**: Prominent closed arrowheads (`markerEnd: MarkerType.ArrowClosed`) on all transition edges.
   - **Compact Node Anatomy (Anti-Bloat)**: Downsize nodes from 220px x 85px to sleek ~170px x 48px cards. Eliminate redundant repeating "cases" text; display clear activity name, concise frequency badge (e.g. `15x`), and minimalist Start/End indicator pips.
   - **Metric Toggle Rename**: Rename toggle from `Performance` to **`Time`** (toggles between **Frequency** vs **Time**).
   - **Deduplicated Canvas Controls**: Remove duplicate bottom-left zoom controls and bottom-right badges. Consolidate canvas controls into a top toolbar dropdown: **Zoom In**, **Zoom Out**, **Fit View**, and **Toggle Interactivity** (Lock/Unlock Pan & Zoom).
9. **Modernized UI Layout & Studio Hub Sidebar**:
   - Relocate top KPI summary cards into an integrated multi-tab Right Sidebar (`[KPI] [Variants] [Inspector] [Filters]`), freeing vertical canvas height for the simulation timeline controller.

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
|  [Logo] Process Mining Studio | [Save Project] [Load .pms] [View Raw Data] | Active Filters: [2 Active]       |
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

### Feature 1: Welcome / Onboarding Hub & Decoupled Dataset Initialization

#### 1.1 Objective
Eliminate compile-time sample data dependencies and provide a welcoming, error-proof entry experience for first-time or returning users.

#### 1.2 Onboarding Hub Actions
When no dataset is currently active (or via `File -> New`):
1. **"Upload Event Log" Card**:
   - Drag-and-drop CSV, TSV, or PSV file.
   - Automatic delimiter detection and interactive column mapping wizard.
2. **"Open Project (.pms)" Card**:
   - Browse and load a previously saved project file.
3. **"Explore Sample Data" Card**:
   - 1-click launch of pre-bundled realistic business logs:
     - **Loan Application Process** (Banking, rework cycles, risk assessment bottleneck).
     - **Pizza Orders Fulfillment** (Hospitality, parallel kitchen/delivery branches).

---

### Feature 2: Project State Persistence (Save & Load Project `.pms`)

#### 2.1 Project Schema (`.pms`)
```json
{
  "version": "2.0.0",
  "name": "Loan Approval Audit Q1",
  "savedAt": "2026-03-31T14:30:00Z",
  "dataset": {
    "filename": "loan_application.csv",
    "rawCsv": "Case ID,Activity,Timestamp,Resource\n...",
    "columnMapping": {
      "caseId": "Case ID",
      "activity": "Activity",
      "timestamp": "Timestamp",
      "resource": "Resource"
    }
  },
  "filters": {
    "activityPct": 0.8,
    "pathPct": 0.6,
    "metricMode": "time",
    "durationMetric": "median",
    "includeActivities": ["Assess Loan Risk"],
    "excludeActivities": [],
    "dateRange": [1710489600, 1711785600],
    "selectedVariantId": 1
  }
}
```

#### 2.2 Save & Load UX
* **Save Project**: Exports current session to a `.pms` file via native desktop file save dialog.
* **Load Project**: Ingests `.pms` file, restores raw events, reapplies filters, and updates the canvas immediately.

---

### Feature 3: Raw Event Log Viewer (Tabular Data Modal)

#### 3.1 Objective
Allow analysts to inspect the ground-truth tabular data backing the process model without needing external spreadsheet software.

#### 3.2 Capabilities
* **Full Data Table**: Columns for `Case ID`, `Activity`, `Timestamp`, `Resource`, and custom attributes.
* **Global Search**: Instant filtering across all records as the user types.
* **Column Sorting**: Sort chronologically or alphabetically by clicking table headers.
* **Pagination**: Virtualized rendering (50 rows per page) to smoothly handle 10,000+ events.
* **Filter Alignment**: Option to view "All Raw Events" or "Currently Filtered Events Only".

---

### Feature 4: Token Simulation & Process Animation Replay

#### 4.1 Objective & Mathematical Model
Simulate chronological process execution as animated SVG particles traveling along transition edges.
* Virtual simulation time advances linearly:
  $$T_{sim}(\tau) = T_{min} + \tau \cdot \text{speed\_multiplier}$$
* Normalized position $p \in [0, 1]$ of the token along the SVG edge path:
  $$p = \frac{T_{sim}(\tau) - t_i}{t_{i+1} - t_i}$$
* Rendered at 60 FPS using `requestAnimationFrame` with SVG token pooling.

#### 4.2 User Controls
* **Play / Pause**: Toggle simulation playback.
* **Timeline Scrubber**: Drag slider across $[T_{min}, T_{max}]$ to jump to specific points in time.
* **Speed Multipliers**: `1x`, `5x`, `20x`, `50x`, `200x`.
* **Active Token Counter**: Displays currently active in-flight cases.

---

### Feature 5: Interactive Node & Edge Inspector (Floating Window + Studio Sidebar)

#### 5.1 Interactive Click Behavior & Floating Window
* Clicking an Activity Node or Transition Edge triggers:
  1. An instant **Floating Detail Window / Popover** anchored to the clicked element.
  2. Automatic switch of the **Studio Sidebar** to the **Inspector** tab.

#### 5.2 Edge Inspector Metrics
* **Identity**: Source Activity $\to$ Target Activity.
* **Volume Metrics**: Total Invocations (Calls count), Case Percentage.
* **Comprehensive Duration Profile**:
  * **Median Duration** (Primary metric, outlier-resistant).
  * **Mean Duration** (Average transition time).
  * **Min Duration** (Fastest execution record).
  * **Max Duration** (Slowest bottleneck outlier).
* **Severity Status**: Normal (Green) / Moderate (Amber) / Critical Bottleneck (Red).
* **Case Roster**: Individual Case IDs with start time, completion time, and transition duration.

#### 5.3 Node Inspector Metrics
* **Identity**: Activity Name, Absolute Frequency, Case Coverage percentage.
* **Topology**: In-Degree (predecessors) and Out-Degree (successors).
* **Resources**: Actors/roles executing this activity.
* **Case Roster**: Clickable Case IDs passing through this node.

---

### Feature 6: Multi-Dimensional Case Slicing Engine (Celonis-Style)

#### 6.1 Filter Dimensions
Acts as a reactive pre-filter before DFG graph generation and metric calculation:

| Filter Type | Operator | Behavior |
| :--- | :--- | :--- |
| **Activity Crop (Mandatory)** | `CONTAINS` | Retains only cases that executed specified activity. |
| **Activity Exclusion** | `EXCLUDES` | Drops cases that executed specified activity (e.g. remove rework cases). |
| **Process Endpoints** | `STARTS_WITH` / `ENDS_WITH` | Filters cases by initial or final activity. |
| **Timeframe / Date Range** | `BETWEEN(t_start, t_end)` | Filters cases active within a defined chronological window. |
| **Throughput Time** | `DURATION >= X` / `<= Y` | Identifies cases exceeding lead time thresholds. |
| **Case ID Search** | `IN [id1, id2, ...]` | Search / multi-select specific case identifiers. |

---

### Feature 7: Smart Threshold Sliders with Happy-Path Floor Invariant

#### 7.1 Activity Slider (Happy-Path Baseline Guarantee)
* **Floor Rule**: At `activityPct = 0%`, the active activity set $A_{active}$ is guaranteed to include **100% of the Happy Path activities** (Variant #1):
  $$A_{active}(0\%) = HP_{activities}$$
* Moving the slider towards $100\%$ progressively introduces secondary activities ordered strictly by descending frequency.

#### 7.2 Path Slider (Canonical vs Rework Progressive Disclosure)
* **At `pathPct = 0%`**: Display **only the canonical non-cyclic forward transitions** connecting active nodes in the Happy Path (hides self-loops $A \to A$ and backward cycles $B \to A$).
* **At `0% - 50%`**: Introduces alternative forward branches connecting active nodes.
* **At `50% - 100%`**: Progressively reveals recursive loops, rework cycles, and low-frequency edge deviations.
* **At `100%`**: Displays all discovered transitions between active nodes.

---

### Feature 8: Canvas UX Refinements & Anti-Spaghetti Redesign

#### 8.1 Clear Directional Arrowheads
* All edges render with prominent, closed arrowheads (`markerEnd: { type: MarkerType.ArrowClosed }`).
* Arrowhead colors match edge bottleneck status (Green $\to$ Amber $\to$ Red).

#### 8.2 Compact Node Anatomy (Anti-Bloat)
* Node dimensions reduced from 220px x 85px to a streamlined ~170px x 48px card.
* **Eliminate Text Bloat**: Remove redundant repeating words like `"cases"`, `"cases"`.
* **Clean Card Layout**: Status pip / dot on left, Activity Name in center, compact Frequency Pill (e.g. `15x`) on right.

#### 8.3 Metric Nomenclature
* Rename metric toggle from `Performance` to **`Time`** (options: **Frequency** vs **Time**, with Median vs Mean duration selection).

#### 8.4 Deduplicated Canvas Controls & Attribution Cleanup
* Remove duplicate bottom-left zoom controls and bottom-right attribution/badges.
* Move canvas viewport controls to top control toolbar dropdown:
  * **Zoom In** (`+`)
  * **Zoom Out** (`-`)
  * **Fit View** (`[ ]`)
  * **Toggle Interactivity** (`Lock / Unlock` canvas dragging & zooming)

---

### Feature 9: Modernized UI Layout & Studio Hub Sidebar

#### 9.1 Clean HeaderBar
* Strip the 5 top summary cards from the top bar to reclaim vertical screen space.
* Retain: Logo/Title, [Save Project], [Load Project], [View Raw Data], Dataset Switcher, and Active Filter Pills.

#### 9.2 Studio Hub (Right Sidebar)
Consolidated multi-tab drawer:
1. **Summary & KPIs Tab**: Total Cases, Total Events, Distinct Activities, Variants, Lead Time.
2. **Variants Tab**: Ranked execution traces, Happy Path badge, "Highlight on Canvas" toggle.
3. **Inspector Tab**: Contextual deep-dive for selected Node or Edge.
4. **Slicing & Filters Tab**: Accordion controls for Activity Crop, Date Range, and Case Search.

---

## 3. Data Contracts & Rust Engine Enhancements

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectState {
    pub version: String,
    pub name: String,
    pub saved_at: String,
    pub raw_csv: String,
    pub filter_criteria: FilterCriteria,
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
```

---

## 4. Verification & Testing Strategy

1. **Project Persistence Verification**:
   - Save session with custom filters and verify that loading `.pms` restores exact graph topology, slider positions, and filter chips.
2. **Raw Data Viewer Verification**:
   - Verify pagination renders smoothly on 10,000+ events.
   - Verify search bar filters rows across Case ID, Activity, and Timestamp.
3. **Onboarding Decoupling**:
   - Verify app launches without error even when no sample file is present in working directory.
   - Verify user can drag-and-drop CSV immediately on first launch.
4. **Canvas & Floating Inspector**:
   - Verify bottom-right and bottom-left widgets are removed.
   - Verify clicking edge renders floating popover with Min, Max, Mean, and Median.

---

## 5. Iteration 2.3 Refinements & User Experience Enhancements

**Status**: Agreed via `/grill-me` Review  
**Version**: 2.3.0

### 5.1 Dynamic Replay & Simulation Engine Speed Auto-Calibration
* **Problem**: In real datasets spanning days/weeks (e.g. 6 days = 518,400s), linear calendar speed (`speed * dt`) at 200x takes 45 minutes to finish replay.
* **Specification**: 
  - **Dynamic Auto-Calibration (Base 1x)**: Base simulation advancement is calibrated automatically so that a 100% full replay through the chronological window $[T_{min}, T_{max}]$ takes approximately **45 seconds** at `1x` speed:
    $$\text{base\_rate} = \frac{T_{max} - T_{min}}{45.0 \text{ sec}}$$
    $$\text{advance} = \Delta t \cdot \text{base\_rate} \cdot \text{speed\_multiplier}$$
  - **Speed Multipliers**: `[0.5x, 1x, 2x, 5x, 10x]` (plus interactive scrubber).
  - Real dates and times remain displayed on the scrubber and timeline readout.

### 5.2 Guaranteed Primary Connection at 0% Path Slider
* **Problem**: At `activityPct = 100%` and `pathPct = 0%`, activities outside Variant #1 (Happy Path) appear as disconnected, floating nodes without incoming or outgoing edges.
* **Specification**:
  - The path filter guarantees **Zero Isolated Nodes**: Every visible node $v \in A_{active}$ must retain at least one primary transition edge (highest frequency incident edge) connecting it to the graph.
  - As `pathPct` increases, additional forward branches ($0\% - 50\%$) and rework cycles ($50\% - 100\%$) are revealed progressively.

### 5.3 Sleek Node Header Badges & Proportional Arrowheads
* **Node Badges**:
  - Restore explicit text badges: `"START"` in emerald (`bg-emerald-500/20 text-emerald-300 border-emerald-500/40`) and `"END"` in purple (`bg-purple-500/20 text-purple-300 border-purple-500/40`), rendered as sleek sub-badges floating on top of the compact node card (~170x48px).
* **Arrowhead & Stroke Scaling**:
  - Clamp transition edge `strokeWidth` between `1.5px` and `4.0px` (down from previous 8.0px - 10.5px maximum).
  - Proportional marker arrowhead sizing (`8x8px` to `10x10px`) so high frequency transitions never render giant arrowheads.
* **MiniMap Elimination**:
  - Remove React Flow `<MiniMap>` completely to maximize usable canvas space and eliminate clutter.

### 5.4 HeaderBar & Resizable Studio Sidebar Architecture
* **Z-Index & Layout Hierarchy**:
  - `HeaderBar` is docked permanently at the top (`z-40`, full-width). Action buttons (`Simulate`, `Switch Dataset`, `Raw Data`, `Save`, `Load`, `Reset`, `Import CSV`, `Studio Hub`) are never covered by the sidebar.
  - `StudioHubSidebar` is positioned below HeaderBar (`top-[65px] bottom-0 z-30`).
  - **Resizable Sidebar**: Equipped with a draggable border handle on its left edge allowing users to dynamically adjust sidebar width (range: `320px` to `720px`, default `420px`).

### 5.5 One-Click Filter by Element (Node & Edge)
* **Direct Slicing Action**:
  - **Node**: A prominent `"Filter Cases"` button in both Floating Popover and Sidebar Inspector. Clicking it immediately applies `mandatoryActivities: [activityName]` (`CONTAINS`), slicing the active dataset to cases containing that activity.
  - **Edge/Path**: A `"Filter Cases"` button in both Floating Popover and Sidebar Inspector. Clicking it immediately slices the active dataset by `caseIds` that traversed that transition.
  - Generates reactive filter pills in `HeaderBar` with one-click `x` dismissal.

### 5.6 Multi-Resource Column Ingestion & Inspector Representation
* **CSV Wizard**:
  - Multi-select capability for resource columns (e.g. `Resource`, `Role`, `Department`, `Handler`).
  - Automatic delimiter splitting (comma, semicolon, slash) within resource cells.
* **Data Model & Inspector**:
  - Store combined resource contributions per activity/case.
  - Aggregate and display full breakdown of contributors with frequency counts and percentages in the Inspector tab.
