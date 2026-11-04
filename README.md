# Process Mining Desktop Studio

A high-performance, offline-first desktop application for **Process Mining**, **Directly-Follows Graph (DFG)** discovery, **bottleneck diagnosis**, **trace variant analysis**, and **animated token simulation**.

Built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, and **ELK.js**.

---

## Key Features

### 1. Directly-Follows Graph (DFG) Discovery
* **Real-time Graph Generation**: Discovers sequential workflows from raw event logs with sub-second layout re-computation.
* **Compact Anti-Bloat Node Anatomy**: Sleek, high-density cards (~170px x 48px) with minimalist Start/End indicator pips and clear case frequency badges (e.g. `15x`).
* **Closed Directional Arrowheads**: Prominent SVG marker arrowheads (`ArrowClosed`) on all transition edges for unambiguous workflow directionality.
* **Hierarchical Sugiyama Layout**: Powered by ELK.js for consistent downward flow with zero overlapping nodes.

### 2. Performance & Bottleneck Diagnosis
* **Outlier-Resilient Median Duration**: Prioritizes Median Duration over Mean Duration to eliminate skew from weekend pauses, holidays, and off-hour delays.
* **Dynamic Transition Thickness**: Transition stroke width scales dynamically (1.5px - 8.0px) proportional to frequency volume.
* **Bottleneck Color Gradient**: Instant transition color coding: **Green** (fast) -> **Amber** (moderate) -> **Red** (severe delays).
* **Instant Metric Mode Toggle**: Switch between **Frequency Mode** and **Time Mode** with a single click.

### 3. Dominant Backbone Graph Simplification
* **0% Path Island-Free Invariant**: Mathematical guarantee of zero disconnected or isolated activity nodes at 0% Path threshold across arbitrary diamond, cascaded, or dead-end process topologies.
* **Majority Rework Cycle Retention**: Rework loops and cycles representing >50% of an activity's outbound transitions are preserved even at the minimum path threshold.
* **Deterministic 50-50 Tie-Breaking**: Strict hierarchy for equal-frequency transition selection (Faster Median Duration -> Lower Mean Duration -> Forward Transition over Rework -> Lexicographical Edge ID).

### 4. Animated Historical Token Simulation
* **60 FPS Historical Replay**: Exact SVG path length sampling (`pathElement.getPointAtLength`) at 60 frames per second, ensuring particles follow edge curvatures cleanly.
* **Scrubbing Timeline Controller**: Complete playback controls: play/pause, step backward/forward, jump to start, loop toggle, and variable speed multipliers (`0.5x`, `1x`, `2x`, `5x`, `10x`).
* **Canvas Auto-Lock during Simulation**: Automatically freezes canvas panning, zooming, and node dragging while the simulation timeline is active to prevent accidental viewport distortion. Clicking nodes or edges remains fully enabled for real-time inspection.
* **Smart Lock Indicator**: Control toolbar displays a `Sim Lock` badge with tooltip explanations and restores the user's manual lock preferences when simulation is closed.

### 5. Multi-Dimensional Case Slicing & Filtering
* **Comprehensive Slicing Predicates**: Filter cases across multiple operational dimensions:
  * **Case ID Filter**: Multi-select and search specific case identifiers.
  * **Activity Crop**: Mandatory inclusion (`CONTAINS`) and negative exclusion (`EXCLUDES`).
  * **Process Endpoints**: Specific Start Activity and End Activity constraints.
  * **Timeframe Bounds**: Unix timestamp range selection (`BETWEEN`).
  * **Throughput Thresholds**: Minimum and maximum case lead time constraints.
* **Interactive Filter Pill Strip**: Real-time sub-header displaying active filter pills with individual removal and "Clear All Filters" controls.

### 6. Dynamic Attributes & Distribution Inspection
* **Arbitrary Column Ingestion**: Ingests custom CSV attributes beyond core columns (e.g. loan amounts, approval channels, risk scores, resource teams).
* **Attribute Distribution Breakdown**: Inspect categorical frequency breakdowns and percentages in the Studio Hub Inspector.
* **Case Roster Table**: Paginated tabular case list with horizontal scroll support for auditing case-level attributes and timings.

### 7. Interactive Inspector & Studio Hub
* **Instant Floating Popovers**: Clicking any activity node or transition edge immediately opens a lightweight floating inspector with frequency, median/mean duration, and case counts.
* **Multi-Tab Studio Hub**: Slide-out drawer with dedicated tabs for **Variants** (with Happy Path isolation), **Inspector** (deep metric analysis), **Filters** (multi-dimensional slicing), and **Case Roster**.

### 8. Project State Persistence (.pms) & Raw Data Viewer
* **PMS Schema 2.0.0**: Save and restore full analytical sessions (dataset, column mappings, active filters, slider positions, and metric modes) in a standalone `.pms` JSON file.
* **Raw Event Log Viewer**: In-memory searchable, paginated modal to audit raw ingested CSV records.

### 9. Robust Multi-Delimiter CSV Parser
* **Automatic Delimiter Detection**: Comma (`,`), Semicolon (`;`), Tab (`\t`), and Pipe (`|`).
* **Flexible Timestamp Formats**: ISO 8601, RFC 3339, 12h AM/PM, Unix epoch seconds, and dot dates.
* **Format Resilience**: UTF-8 BOM stripping, leading blank lines skipping, and RFC-4180 multiline quoted field handling.

### 10. Adaptive Dual Theme & Eye-Friendly UI
* **Clean Enterprise Light Mode (Default)**: Crisp high-contrast typography, soft slate-200 borders, and calm enterprise blue accents designed for effortless daytime reading.
* **Deep Navy Dark Mode**: Soothing deep navy (`#0b1329`) canvas and slate surfaces engineered to eliminate eye fatigue during extended analytical sessions.
* **Instant HeaderBar Theme Toggle**: Seamless Sun/Moon toggle with user preference persistence in `localStorage` under `pms-theme`.
* **Pure Flat Solid Canvas**: 100% clean canvas without distracting dot grid textures.
* **High-Contrast Canvas Cursors**: Crisp black-bordered grab, grabbing, and pointer SVG cursors for razor-sharp navigation visibility on bright canvases.

### 11. Zero External Runtime Dependencies
* 100% self-contained native Rust engine (Tauri v2). No Python runtime, JVM, or database server required.
* Dual-engine architecture: Native Rust for high-speed computation, plus an in-browser TypeScript engine for rapid web preview.

---

## Architecture & Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Desktop Shell** | [Tauri v2](https://tauri.app/) (Rust) | Native Windows window management, IPC bridge, local file system security |
| **Compute Engine** | [Rust](https://www.rust-lang.org/) (`src-tauri/`) | High-speed CSV parsing, DFG graph computation, Dominant Backbone algorithm, median lead times |
| **Canvas & Layout** | [@xyflow/react](https://reactflow.dev/) & [ELK.js](https://github.com/kieler/elkjs) | Interactive canvas, Sugiyama hierarchical layered layout, token animations |
| **Frontend UI** | [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/) | Modular studio UI, ControlToolbar, StudioHubSidebar, Lucide icons |

---

## Project Structure

```
├── docs/                           # Architecture, PRD, and Data Dictionary
│   ├── PRD - Process Mining Desktop Studio.md
│   ├── PRD - Iteration 2.md        # Advanced Simulation, Slicing & Persistence PRD
│   ├── Architecture & Technical Design.md
│   ├── Data Dictionary & Sample Dataset.md
│   └── Index.md
├── src/                            # React 19 Frontend
│   ├── components/                 # UI Components
│   │   ├── ControlToolbar.tsx      # Dual sliders, metric toggles & viewport lock
│   │   ├── CustomActivityNode.tsx  # Compact activity nodes with Start/End pips
│   │   ├── CustomTransitionEdge.tsx# Bottleneck gradient transition edges
│   │   ├── FloatingInspectorPopover.tsx # Instant element inspection popover
│   │   ├── HeaderBar.tsx           # KPI summary header & filter pills strip
│   │   ├── OnboardingHub.tsx       # Welcome screen & dataset selector
│   │   ├── RawDataViewerModal.tsx  # Tabular event log viewer modal
│   │   ├── SaveProjectModal.tsx    # Project state export modal
│   │   ├── SimulationTimelineController.tsx # Playback timeline scrubber
│   │   ├── SimulationTokenOverlay.tsx       # 60 FPS SVG token animation overlay
│   │   ├── StudioHubSidebar.tsx    # Multi-tab drawer (Variants, Inspector, Filters, Cases)
│   │   └── UploadModal.tsx         # Multi-column CSV upload wizard
│   ├── services/
│   │   ├── projectStorage.ts       # .pms serialization & validation (Schema 2.0.0)
│   │   └── tauriApi.ts             # Tauri IPC bridge + In-browser engine
│   ├── types/
│   │   └── processMining.ts        # TypeScript schemas matching Rust Serde JSON
│   ├── utils/
│   │   ├── elkLayout.ts            # ELK.js Sugiyama layout orchestrator
│   │   └── simulationEngine.ts     # Token timeline interpolation math
│   ├── App.tsx                     # Main application orchestrator & canvas lock
│   └── main.tsx                    # React DOM entrypoint
├── src-tauri/                       # Native Rust Core Engine
│   ├── src/
│   │   ├── lib.rs                  # Tauri command handlers & IPC registration
│   │   ├── main.rs                 # Tauri application entrypoint
│   │   └── process_mining.rs       # DFG algorithms, Dominant Backbone, CSV parser
│   ├── sample_data/                # Built-in sample datasets
│   │   ├── loan_application.csv    # 15 cases, 130 events, rework loop & bottleneck
│   │   └── pizza_orders.csv        # 12 cases, 80+ events, restaurant fulfillment
│   └── tauri.conf.json             # Tauri v2 desktop configuration
└── tests/                          # 308 Automated Unit, Boundary, and Adversarial Tests
    ├── harness/                    # Reference test engines and assertion helpers
    ├── tier1/                      # 24 core feature suites (F1 - F24)
    ├── tier2/                      # Boundary & corner cases
    ├── tier3/                      # Pairwise interaction combinations
    ├── tier4/                      # Real-world workload scenarios
    ├── tier5_adversarial_*.ts      # Dominant backbone & dynamic attribute stress suites
    └── runner.ts                   # Unified test runner
```

---

## Getting Started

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

### 2. Run in Browser Mode (Fast Web Preview)
Runs the application in any modern web browser with the built-in in-browser engine:
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 3. Run in Desktop Mode (Tauri Dev)
Runs the desktop window powered by native Rust backend computation:
```bash
npm run tauri dev
```

### 4. Build Standalone Desktop Executable (`.exe`)
Compiles a self-contained, offline production executable and installer:
```bash
npm run tauri build
```
Output binaries:
* **Standalone Portable `.exe`**: `src-tauri/target/release/app.exe`
* **Windows NSIS Installer**: `src-tauri/target/release/bundle/nsis/process-mining_0.1.0_x64-setup.exe`
* **Enterprise MSI Package**: `src-tauri/target/release/bundle/msi/process-mining_0.1.0_x64_en-US.msi`

---

## Testing & Quality Assurance

Run the comprehensive test matrix (308 TypeScript tests + 48 Cargo Rust tests):
```bash
# Run TypeScript / Frontend & Adversarial test runner (308 tests)
npx tsx tests/runner.ts

# Run Native Rust unit, fuzzing, and empirical challenge tests (48 tests)
cargo test --manifest-path src-tauri/Cargo.toml

# Production typecheck & Vite build verification
npm run build

# Code hygiene linting
npm run lint
```

---

## License & Attribution

* **License**: Permissive Open Source ([MIT](LICENSE)).
* **Attribution**: Diagram canvas powered by `@xyflow/react` (attribution strictly preserved).
