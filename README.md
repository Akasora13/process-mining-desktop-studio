<p align="center">
  <img src="docs/banner.png" alt="Kiln - Modern, Agile Process Mining Engine" width="100%" />
</p>

# 🔥 Kiln — Process Mining Desktop Studio

> **Stop guessing how your business actually runs. Uncover the real truth behind your event logs in milliseconds.**

Ever wondered why that purchase order took 3 weeks, where customer applications quietly get stuck, or whether your operations actually comply with official SOPs? 

**Kiln Process Mining Desktop Studio** is a blazing-fast, **100% offline**, enterprise-grade process intelligence platform built with **Tauri v2, Rust, React 19, TypeScript, and ELK.js**. It turns raw, messy event logs (from ERPs, CRMs, core banking, or internal CSVs) into interactive process maps, pinpoints hidden bottlenecks using outlier-resilient median metrics, replays historical workflows with 60 FPS animated token simulations, and audits organizational compliance—all right from your desktop.

🔒 **100% Private & Offline**: Sensitive financial, healthcare, and audit logs never leave your machine.  
🚀 **Zero Runtime Bloat**: Native Rust compute core. No JVM, no Python environment, no heavy database installation required.  
⏱️ **Sub-Second Speed**: Ingests hundreds of thousands of events and computes complex Directly-Follows Graphs (DFG) in milliseconds.

---

## 🌟 Key Capabilities

### 1. 🛡️ Dedicated Conformance Checking & SOP Audit Studio *(New in Iteration 3)*
* **Dedicated Audit Studio Page**: Celonis-style separate studio view accessible via a top view switcher (`[ 🗺️ Process Discovery ]` vs `[ 🛡️ Conformance Audit ]`) with zero-latency state preservation.
* **Zero-Baseline Clean Slate**: Start auditing immediately with no pre-existing BPMN diagram required. Comes with 4 built-in industry starter presets (Banking Loan SOP, P2P Three-Way Match, Delivery SLA, and Dataset Auto-Detect).
* **Declarative Visual Rule Builder**: Slide-over drawer supporting 5 unambiguous business rule templates:
  * **Directly Follows**: `[A] immediately followed by [B]` (no intermediate steps allowed).
  * **Eventually Follows**: `[A] must precede [B]` (allows intermediate steps).
  * **Mandatory Existence**: `[A] is strictly required in every case`.
  * **Forbidden Activity**: `[A] must never occur`.
  * **SLA Max Duration**: Lead time between `[A]` and `[B]` must not exceed a specified threshold (seconds, minutes, hours, days).
* **Non-Blocking Rule Validator**: Static conflict detector that catches contradictory rules (e.g. Mandatory vs. Forbidden, cyclic deadlocks) and displays an amber warning banner without preventing analysis execution.
* **Audit KPI Strip & Case Ledger**: Real-time **Global Fitness Score** calculation ($0\% - 100\%$), compliant vs. non-compliant case breakdown, Active Rules performance matrix, and a paginated **Case Audit Roster** with multi-column sorting, violation filtering, and one-click **CSV Audit Report Export**.
* **Step-by-Step Case Trace Inspector**: Visual timeline modal pinpointing exact event sequences and SLA breaches per individual case.

### 2. 🗺️ Directly-Follows Graph (DFG) Discovery
* **Real-time Graph Generation**: Discovers sequential workflows from raw event logs with sub-second Sugiyama layout re-computation.
* **Compact Anti-Bloat Node Anatomy**: High-density cards (~170px x 48px) with minimalist Start/End indicator pips and concise frequency badges (e.g. `15x`).
* **Closed Directional Arrowheads**: Prominent SVG marker arrowheads (`ArrowClosed`) on all transition edges for unambiguous workflow directionality.
* **Hierarchical Sugiyama Layout**: Powered by ELK.js for consistent downward flow with zero overlapping nodes.

### 3. ⏱️ Outlier-Resilient Bottleneck Diagnosis
* **Median Duration Prioritization**: Prioritizes **Median Duration** over Mean Duration to eliminate skew from weekend pauses, holidays, and off-hour delays.
* **Dynamic Transition Thickness**: Transition stroke width scales dynamically (1.5px - 4.0px) proportional to frequency volume.
* **Bottleneck Color Gradient**: Instant transition color coding: **Sky Blue** (normal flow) -> **Coral / Warm Rose** (severe bottleneck delays).
* **Instant Metric Mode Toggle**: Switch between **Frequency Mode** and **Time Mode** with a single click.

### 4. 🧭 Dominant Backbone Graph Simplification
* **0% Path Island-Free Invariant**: Mathematical guarantee of zero disconnected or isolated activity nodes at 0% Path threshold across arbitrary diamond, cascaded, or dead-end process topologies.
* **Majority Rework Cycle Retention**: Rework loops and cycles representing >50% of an activity's outbound transitions are preserved even at the minimum path threshold.
* **Deterministic Tie-Breaking**: Strict hierarchy for equal-frequency transition selection (Faster Median Duration -> Lower Mean Duration -> Forward Transition over Rework -> Lexicographical Edge ID).

### 5. 🎞️ 60 FPS Historical Token Simulation
* **Animated Historical Replay**: Exact SVG path length sampling (`pathElement.getPointAtLength`) at 60 FPS, ensuring particles follow edge curvatures cleanly.
* **Scrubbing Timeline Controller**: Complete playback controls: play/pause, step backward/forward, jump to start, loop toggle, and variable speed multipliers (`1x` to `200x`).
* **Canvas Auto-Lock during Simulation**: Automatically freezes canvas panning, zooming, and node dragging while the simulation timeline is active to prevent accidental viewport distortion. Clicking nodes or edges remains fully enabled for real-time inspection.

### 6. 🔍 Multi-Dimensional Case Slicing & Filtering
* **Comprehensive Slicing Predicates**: Filter cases across multiple operational dimensions:
  * **Case ID Filter**: Multi-select and search specific case identifiers.
  * **Activity Crop**: Mandatory inclusion (`CONTAINS`) and negative exclusion (`EXCLUDES`).
  * **Process Endpoints**: Specific Start Activity and End Activity constraints.
  * **Timeframe Bounds**: Unix timestamp range selection (`BETWEEN`).
  * **Throughput Thresholds**: Minimum and maximum case lead time constraints.
* **Interactive Filter Pill Strip**: Real-time sub-header displaying active filter pills with individual removal and "Clear All Filters" controls.

### 7. 💾 Project State Persistence (.pms) & Raw Data Viewer
* **PMS Schema 2.0.0**: Save and restore full analytical sessions (dataset, column mappings, active filters, slider positions, metric modes, and configured conformance rules) in a standalone `.pms` JSON file.
* **Raw Event Log Viewer**: In-memory searchable, paginated modal to audit raw ingested CSV records.

### 8. 📥 Robust Multi-Delimiter CSV Parser
* **Automatic Delimiter Detection**: Comma (`,`), Semicolon (`;`), Tab (`\t`), and Pipe (`|`).
* **Flexible Timestamp Formats**: ISO 8601, RFC 3339, 12h AM/PM, Unix epoch seconds, and dot dates.
* **Format Resilience**: UTF-8 BOM stripping, leading blank lines skipping, and RFC-4180 multiline quoted field handling.

### 9. 🎨 Adaptive Dual Theme & Eye-Friendly UI
* **Clean Enterprise Light Mode (Default)**: Crisp high-contrast typography, soft slate borders, and calm enterprise accents designed for effortless daytime reading.
* **Deep Navy Dark Mode**: Soothing deep navy (`#0b1329`) canvas and slate surfaces engineered to eliminate eye fatigue during extended analytical sessions.
* **Instant HeaderBar Theme Toggle**: Seamless Sun/Moon toggle with user preference persistence in `localStorage` under `pms-theme`.

---

## 🏗️ Architecture & Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Desktop Shell** | [Tauri v2](https://tauri.app/) (Rust) | Native Windows window management, IPC bridge, local file system security |
| **Compute Core** | [Rust](https://www.rust-lang.org/) (`src-tauri/`) | High-speed CSV parsing, DFG graph computation, Dominant Backbone algorithm, median lead times, and $O(N)$ linear conformance rule evaluation |
| **Canvas & Layout** | [@xyflow/react](https://reactflow.dev/) & [ELK.js](https://github.com/kieler/elkjs) | Interactive canvas, Sugiyama hierarchical layered layout, token animations |
| **Frontend UI** | [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/) | Modular studio UI, ControlToolbar, StudioHubSidebar, ConformanceStudio, Lucide icons |

---

## 📁 Project Structure

```
├── docs/                           # Architecture, PRDs, Vault Index & Backlog
│   ├── PRD - Process Mining Desktop Studio.md  # Iteration 1 PRD
│   ├── PRD - Iteration 2.md                    # Advanced Simulation & Slicing PRD
│   ├── PRD - Iteration 3 Conformance Checking.md # Dedicated Audit Studio PRD
│   ├── backlog/                                # Formal Product & UX Backlog
│   │   ├── BACKLOG.md
│   │   └── media_edge_label_overlap.png
│   ├── Architecture & Technical Design.md
│   ├── Data Dictionary & Sample Dataset.md
│   └── Index.md
├── src/                            # React 19 Frontend
│   ├── components/                 # UI Components
│   │   ├── conformance/            # Conformance Studio Suite (Iteration 3)
│   │   │   ├── ActiveRulesMatrix.tsx
│   │   │   ├── AuditKpiStrip.tsx
│   │   │   ├── CaseAuditRoster.tsx
│   │   │   ├── CaseTraceInspectorModal.tsx
│   │   │   ├── ConflictWarningBanner.tsx
│   │   │   ├── ConformanceStudio.tsx
│   │   │   ├── RuleBuilderDrawer.tsx
│   │   │   └── ZeroBaselineCleanSlate.tsx
│   │   ├── ControlToolbar.tsx      # Dual sliders, metric toggles & viewport lock
│   │   ├── CustomActivityNode.tsx  # Compact activity nodes with Start/End pips
│   │   ├── CustomTransitionEdge.tsx# Bottleneck gradient transition edges
│   │   ├── FloatingInspectorPopover.tsx # Instant element inspection popover
│   │   ├── HeaderBar.tsx           # Top view switcher, project actions & filter pills
│   │   ├── OnboardingHub.tsx       # Welcome screen & dataset selector
│   │   ├── RawDataViewerModal.tsx  # Tabular event log viewer modal
│   │   ├── SaveProjectModal.tsx    # Project state export modal
│   │   ├── SimulationTimelineController.tsx # Playback timeline scrubber
│   │   ├── SimulationTokenOverlay.tsx       # 60 FPS SVG token animation overlay
│   │   └── StudioHubSidebar.tsx    # Multi-tab drawer (KPI, Variants, Inspector, Filters)
│   ├── services/
│   │   ├── conformanceEngine.ts    # Exact parity TypeScript audit engine
│   │   ├── projectStorage.ts       # .pms serialization & validation (Schema 2.0.0)
│   │   └── tauriApi.ts             # Tauri IPC bridge + In-browser engine
│   ├── types/
│   │   ├── conformance.ts          # Conformance rule & audit contracts
│   │   └── processMining.ts        # TypeScript schemas matching Rust Serde JSON
│   ├── utils/
│   │   ├── elkLayout.ts            # ELK.js Sugiyama layout orchestrator
│   │   ├── ruleValidator.ts        # Static contradiction & cycle validation
│   │   └── simulationEngine.ts     # Token timeline interpolation math
│   ├── App.tsx                     # Main application orchestrator & view router
│   └── main.tsx                    # React DOM entrypoint
├── src-tauri/                       # Native Rust Core Engine
│   ├── src/
│   │   ├── conformance.rs          # Native Rust conformance checking engine
│   │   ├── lib.rs                  # Tauri command handlers & IPC registration
│   │   ├── main.rs                 # Tauri application entrypoint
│   │   └── process_mining.rs       # DFG algorithms, Dominant Backbone, CSV parser
│   ├── sample_data/                # Built-in sample datasets
│   │   ├── loan_application.csv    # 15 cases, 130 events, rework loop & bottleneck
│   │   └── pizza_orders.csv        # 12 cases, 80+ events, restaurant fulfillment
│   └── tauri.conf.json             # Tauri v2 desktop configuration
└── tests/                          # 477+ Automated Unit, Boundary, and Adversarial Tests
    ├── conformance/                # 169 Dedicated Conformance E2E & Boundary Tests
    ├── harness/                    # Reference test engines and assertion helpers
    ├── tier1/                      # 24 core feature suites (F1 - F24)
    ├── tier2/                      # Boundary & corner cases
    ├── tier3/                      # Pairwise interaction combinations
    ├── tier4/                      # Real-world workload scenarios
    ├── tier5_adversarial_*.ts      # Dominant backbone & dynamic attribute stress suites
    └── runner.ts                   # Master test runner (100% pass rate)
```

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: v18.0.0 or higher
* **Rust**: `rustc` and `cargo` (required for Desktop mode and building `.exe`)
* **OS**: Windows 10/11 (macOS and Linux also supported by Tauri v2)

### 1. Installation
Clone the repository and install npm dependencies:
```bash
git clone https://github.com/Akasora13/process-mining-desktop-studio.git
cd process-mining-desktop-studio
npm install
```

### 2. Run in Desktop Mode (Tauri Dev)
Runs the desktop window powered by native Rust backend computation:
```bash
npm run tauri dev
```

### 3. Run in Browser Mode (Fast Web Preview)
Runs the application in any modern web browser with the built-in in-browser engine:
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 4. Build Standalone Desktop Executable (`.exe`)
Compiles a self-contained, offline production executable and installer:
```bash
npm run tauri build
```

---

## 🧪 Testing & Quality Assurance

Run the comprehensive test matrix (**477 TypeScript tests + 76 Cargo Rust tests**):
```bash
# Run TypeScript Master E2E & Conformance test runner (477 tests)
npx tsx tests/runner.ts

# Run Dedicated Conformance E2E test runner (169 tests)
npx tsx tests/conformance/runner.ts

# Run Native Rust unit, fuzzing, and empirical challenge tests (76 tests)
cargo test --manifest-path src-tauri/Cargo.toml

# Production typecheck & Vite build verification
npm run build

# Code hygiene linting
npm run lint
```

---

## 📄 License & Attribution

* **License**: Permissive Open Source ([MIT](LICENSE)).
* **Attribution**: Diagram canvas powered by `@xyflow/react` (attribution strictly preserved).
