<p align="center">
  <img src="public/banner.png" alt="Kiln - Modern, Agile Process Mining Engine" width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?logo=tauri&logoColor=white" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-1.90%2B-DEA584?logo=rust&logoColor=white" alt="Rust 1.90+" />
  <img src="https://img.shields.io/badge/DuckDB-1.2%20Embedded-FFF000?logo=duckdb&logoColor=black" alt="DuckDB 1.2" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tests-1%2C128%20Passing-22C55E" alt="1,128 Tests Passing" />
</p>

# 🔥 Kiln — Process Mining Desktop Studio

> **Stop guessing how your business actually runs. Uncover the real truth behind your event logs in milliseconds.**

Ever wondered why that purchase order took 3 weeks, where customer applications quietly get stuck, or whether your operations actually comply with official SOPs?

**Kiln Process Mining Desktop Studio** is a blazing-fast, **100% offline**, enterprise-grade process intelligence platform built with **Tauri v2, Rust, Embedded DuckDB, React 19, TypeScript, and ELK.js**. It turns raw, messy event logs (from ERPs, CRMs, core banking, or large-scale CSVs) into interactive process maps, pinpoints hidden bottlenecks using outlier-resilient median metrics, replays historical workflows with 60 FPS animated token simulations, and audits organizational compliance—all right from your desktop.

🔒 **100% Private & Offline**: Sensitive financial, healthcare, and audit logs never leave your machine.  
🚀 **Zero Runtime Bloat**: Native Rust + bundled DuckDB compute core. No JVM, no Python environment, and no external database installation required.  
⏱️ **Enterprise Scale & Speed**: Ingests 100,000+ events directly into in-memory DuckDB via zero-IPC native file loading and computes complex Directly-Follows Graphs (DFG) in milliseconds.

---

## 📑 Table of Contents

- [Key Capabilities](#-key-capabilities)
- [Architecture & Tech Stack](#️-architecture--tech-stack)
- [Built-in Sample Datasets & `.pms` Format](#-built-in-sample-datasets--pms-project-format)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [Changelog & License](#-changelog--license)

---

## 🌟 Key Capabilities

### 1. 🛡️ Conformance Checking & SOP Audit Studio (Unified Baseline & Governance Engine)
* **Dedicated Audit Studio Page**: Separate studio view accessible via the top view switcher (`[ 🗺️ Process Discovery ]` vs `[ 🛡️ Conformance Audit ]`) with zero-latency state preservation.
* **3-Way Unified Reference Model**: Audit against 3 enterprise reference sources:
  * **Option A — Declarative SOP Rules**: Visual rule builder supporting declarative SOP rule evaluation (`directly_follows`, `eventually_follows`, `mandatory`, `forbidden`, `sla_max_duration`, `max_repetitions`, `max_activity_occurrences`, `max_transition_repeats`, `forbidden_transition`).
  * **Option B — Golden Variant Discovery**: 1-click golden path discovery with interactive step-by-step route preview (`A ➔ B ➔ C ➔ D`).
  * **Option C — Native BPMN 2.0 XML Ingestion**: Ingest standard BPMN 2.0 `.bpmn` or `.xml` process diagrams directly.
* **Native Rust BPMN 2.0 Engine & Petri Net Token Replay**:
  * High-performance XML parser (`quick-xml 0.37`) in `src-tauri/src/bpmn.rs` and Workflow Petri Net builder supporting parallel gateways (AND-split/join), exclusive gateways (XOR-split/join), and BPMN 2.0 uncontrolled XOR-join/XOR-split multi-edge task semantics for cyclic rework loops.
  * Rozinat & van der Aalst Token Replay calculating token production ($p$), consumption ($c$), missing ($m$), and remaining ($r$) tokens to compute *Trace Fitness* and *Global Fitness* $f = \frac{1}{2}(1 - m/c) + \frac{1}{2}(1 - r/p)$.
  * Mathematically proven **Parallelism Invariance**: All valid permutations of concurrent branches (e.g., $3!, 4!, 5!$ interleavings) replay with $100\%$ fitness without false rework loops.
* **Balanced In-Canvas Welcome Hub**: 3 equal-weight onboarding pillars with drag-and-drop BPMN upload, built-in sample loader (`loan_application_model.bpmn`), 4 industry rule presets (Banking Loan SOP, P2P Three-Way Match, Delivery SLA, Dataset Auto-Detect), and context-aware zero-log states.
* **Human-in-the-Loop (HITL) Baseline Synthesis & Auto-Replay**: 1-click synthesis of canonical reference DAG models from 100% compliant cohort traces, with automatic BPMN 2.0 XML export and instant Petri Net re-audit whenever the model is edited (`Save & Re-Audit`, `+ Add to Baseline`, `Integrate to Baseline`).
* **Interactive Model Editor, Split-Pane Workspace & Responsive Canvas HUD**:
  * Switch between `Audit View` (strictly read-only inspection) and `Model Editor` with node/edge rule popovers (`NodeRulePopover.tsx`, `EdgeRulePopover.tsx`), visual status badges (`🔁 Max Nx`, `⏱️ SLA ≤ Th`, `✓ Mandatory`, `🚫 Forbidden`), anti-duplicate activity guardrails, strict graph validation gate, and outward self-loop routing.
  * True flex split-pane workspace for right-side conformance drawers (`Model Alignment Diagnostics`, `Case Audit Roster`, `SOP Declarative Rules`) and unobstructed `RuleBuilderDrawer` (no canvas fade/blur), paired with a non-overlapping wrapping top HUD (Health Telemetry KPI strip + `Inspecting Case` pill) and centered Model Editor dock (`Save & Re-Audit` preserves editor mode and active case inspection).
  * Local editor draft adoption for `CASE EXTRA` activities (`+ Add` promotes the node in-place without prematurely re-auditing or auto-wiring edges, while filtering unadopted temporary overlays on `Save & Re-Audit`).
* **Dual-Perspective Case Audit Roster & Forensic Drill-Down**: Unified `Case Audit Roster` automatically bridges BPMN/Synthesized Baseline replay records with declarative SOP rule violations (`Aligned`, `Alternative Route (SOP Compliant)`, `SOP Violation`, `Whitelisted`), featuring 1-click `View Raw Data` drill-down directly into the Raw Event Log Viewer filtered to that Case ID.
* **Executive Overview & Ranked Problem Tracker**: High-level donut breakdown, categorized violation triage (SLA breaches, skipped mandatory steps, forbidden transitions, excessive rework, structural deviations), impact scoring, and prioritized problem cards with CSV export.
* **Contextual 1-Click Auto-Whitelist with Instant Reactive Re-Audit**: 1-click whitelist exemptions from Case Audit Roster, Case Trace Inspector, and Problem Tracker with optimistic UI updates, immediate reactive re-audit, and non-blocking toast feedback with a 1-click `[Undo]` reversal.
* **Dynamic Case Inspection Overlay on Conformance Canvas**: Temporary visual overlay for unlisted activities outside the SOP model rendered as dashed amber cards with step progression badges (`Case Extra: Step #k`), dashed amber transition edges, and `+ Add to Baseline` actions, governed by a Floating Inspector HUD.
* **Start & End Activity Badges**: Distinctive emerald `START` and purple `END` activity badges on boundary process tasks, normalized 1..N step indexing, and descriptive sublabels on circular event nodes.
* **Full English Language Standardization**: 100% standardized, clear, professional, human-understandable English UI labels, badges, and diagnostic descriptions across all conformance dashboards, inspector drawers, and modals.
* **Forensic Governance Suite**:
  * **Curated Whitelist Modal**: Review, approve, and record audit justifications for compliant business exceptions without penalizing global fitness.
  * **Baseline Version History & Rollback**: Commit frozen baseline snapshots with change descriptions and 1-click historical rollback (`VersionCommitModal.tsx`, `VersionHistoryPopover.tsx`).
  * **Dynamic Resizable Sidebars**: High-precision horizontal drag handles (`useResizableWidth.ts`) across Studio Hub and Case Audit Roster.
* **Automated Vector PDF Audit Report Generator**: Corporate-grade A4 portrait compliance audit report with Kiln branding, Executive KPI Matrix, evaluated rule tables, and critical deviations list via native zero-bloat `@media print` CSS.
* **Multi-Attribute Conditional Rules & Scoped Assertions**: Vacuous truth prevention with 7 attribute comparison operators (`equals`, `not_equals`, `greater_than`, `greater_than_or_equal`, `less_than`, `less_than_or_equal`, `contains`) ensuring out-of-scope cases are excluded from compliance denominators.
* **Step-by-Step Case Trace Inspector**: Visual timeline modal pinpointing exact chronological event sequences, resource attributions, and SLA breaches per individual case.

### 2. 🗺️ Directly-Follows Graph (DFG) Discovery
* **Real-time Graph Generation**: Discovers sequential workflows from raw event logs with sub-second Sugiyama layout re-computation.
* **Compact Anti-Bloat Node Anatomy**: High-density cards (~170px × 48px) with minimalist Start/End indicator pips and concise frequency badges (e.g. `15x`).
* **Closed Directional Arrowheads**: Prominent SVG marker arrowheads (`ArrowClosed`) on all transition edges for unambiguous workflow directionality.
* **Hierarchical Sugiyama Layout**: Powered by ELK.js for consistent downward flow with zero overlapping nodes.

### 3. ⏱️ Outlier-Resilient Bottleneck Diagnosis
* **Median Duration Prioritization**: Prioritizes **Median Duration** over Mean Duration to eliminate skew from weekend pauses, holidays, and off-hour delays.
* **Dynamic Transition Thickness**: Transition stroke width scales dynamically (`1.5px` – `4.0px`) proportional to frequency volume.
* **Bottleneck Color Gradient**: Instant transition color coding: **Sky Blue** (normal flow) → **Coral / Warm Rose** (severe bottleneck delays).
* **Instant Metric Mode Toggle**: Switch between **Frequency Mode** and **Time Mode** with a single click.

### 4. 🧭 Dominant Backbone Graph Simplification
* **0% Path Island-Free Invariant**: Mathematical guarantee of zero disconnected or isolated activity nodes at 0% Path threshold across arbitrary diamond, cascaded, or dead-end process topologies.
* **Majority Rework Cycle Retention**: Rework loops and cycles representing >50% of an activity's outbound transitions are preserved even at the minimum path threshold.
* **Deterministic Tie-Breaking**: Strict hierarchy for equal-frequency transition selection (Faster Median Duration → Lower Mean Duration → Forward Transition over Rework → Lexicographical Edge ID).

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

### 7. 🦆 DuckDB Storage Engine, `.pms` Persistence (v2.1.0) & Raw Data Forensic Matrix
* **Embedded DuckDB Compute & Storage (`src-tauri/src/duckdb_engine.rs`)**: Zero-IPC CSV ingestion directly from disk into in-memory DuckDB (`duckdb 1.2`), delivering sub-second SQL slicing with 100% Rust DFG invariant parity and actionable `IngestionDiagnostic` error recovery on malformed logs.
* **Dual-Mode Project State Persistence (`.pms` Schema `2.1.0`)**: Save and restore full analytical sessions (column mappings, active filters, slider positions, metric modes, configured conformance rules, and governance baselines) in embedded JSON mode or external file-path reference mode (`external_path`) for datasets exceeding 25 MB.
* **Server-Side Paginated Raw Data Viewer & Conjunctive Filter Matrix**: High-scale paginated audit modal (`RawDataViewerModal.tsx`) with multi-column conjunctive filtering, dynamic attribute search, filtered CSV export, and 1-click forensic drill-down (`View Raw Data`) from Conformance Studio.

### 8. 📥 Robust Multi-Delimiter CSV Parser
* **Automatic Delimiter Detection**: Comma (`,`), Semicolon (`;`), Tab (`\t`), and Pipe (`|`).
* **Flexible Timestamp Formats**: ISO 8601, RFC 3339, 12h AM/PM, Unix epoch seconds, and dot dates.
* **Format Resilience**: UTF-8 BOM stripping, leading blank lines skipping, and RFC-4180 multiline quoted field handling.

### 9. 🎨 Adaptive Dual Theme & Eye-Friendly UI
* **Clean Enterprise Light Mode (Default)**: Crisp high-contrast typography, soft slate borders, and calm enterprise accents designed for effortless daytime reading.
* **Deep Navy Dark Mode**: Soothing deep navy (`#0b1329`) canvas and slate surfaces engineered to eliminate eye fatigue during extended analytical sessions.
* **Instant HeaderBar Theme Toggle**: Seamless Sun/Moon toggle with user preference persistence in `localStorage` under `pms-theme`.

### 10. ⚡ Edge Metric Anti-Collision & Temporal Analytics Dashboard
* **Dynamic Bezier Collision Avoidance**: Euclidean distance proximity evaluation ($d < 36\text{px}$) with dynamic parameter $t$ cubic Bezier shift ($t = 0.38$ vs $t = 0.62$), eliminating badge stacking on intersecting workflow paths.
* **Executive Temporal Infographics**: Ultra-fast in-memory analytics engine (`temporalAnalytics.ts`) computing volume distributions, cycle time buckets, waiting time Pareto rankings, and rework frequency rankings.

---

## 🏗️ Architecture & Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Desktop Shell** | [Tauri v2](https://tauri.app/) (Rust) | Native desktop window management, IPC bridge, local file system security |
| **Compute & Storage Core** | [Rust](https://www.rust-lang.org/) (`src-tauri/`) & [DuckDB](https://duckdb.org/) (`1.2` bundled) | Zero-IPC CSV ingestion, server-side SQL slicing & pagination, DFG computation, Dominant Backbone algorithm, median lead times, native BPMN 2.0 XML parsing (`quick-xml 0.37`), and Petri Net token replay |
| **Canvas & Layout** | [@xyflow/react](https://reactflow.dev/) (`12.x`) & [ELK.js](https://github.com/kieler/elkjs) | Interactive canvas, Sugiyama hierarchical layered layout, token animations |
| **Frontend UI** | [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/) | Modular studio UI, ControlToolbar, StudioHubSidebar, ConformanceStudio, Lucide icons |

---

## 📦 Built-in Sample Datasets & `.pms` Project Format

Kiln ships with ready-to-explore offline datasets and reference models so you can evaluate discovery, bottleneck simulation, and BPMN conformance immediately:

| Asset | Location | Description |
| :--- | :--- | :--- |
| **Banking Loan Application Log** | `public/loan_application.csv` & `src-tauri/sample_data/loan_application.csv` | 15 cases, 130 events, includes `resource` & `loan_amount` attributes, rework loops, and approval bottlenecks |
| **Banking Loan BPMN 2.0 Model** | `src-tauri/sample_data/loan_application_model.bpmn` | Standard BPMN 2.0 XML reference model with parallel/exclusive gateways for Petri Net token replay |
| **Pizza Orders Fulfillment Log** | `public/pizza_orders.csv` & `src-tauri/sample_data/pizza_orders.csv` | 12 cases, 80+ events modeling multi-stage restaurant order preparation and delivery |

### `.pms` Project Persistence (`Schema 2.0.0` / `2.1.0`)
* **Embedded Mode (< 25 MB)**: Packages raw CSV data alongside column mappings, active slice filters, DFG threshold sliders, metric mode, conformance rules, whitelisted exceptions, and baseline version snapshots in a portable `.pms` JSON file.
* **External Path Mode (≥ 25 MB)**: Stores an `external_path` reference for large datasets so `.pms` files stay lightweight while re-ingesting directly into DuckDB on load.

---

## 📁 Project Structure

```text
├── public/                         # Static Assets, Kiln Branding, Favicons & Sample Datasets
│   ├── banner.png                  # Kiln Hero Banner
│   ├── kiln-logo.png               # Official Kiln Primary Brand Identity
│   ├── kiln-mark.png               # High-Resolution Kiln Icon Mark
│   ├── favicon.{ico,svg,png}       # Desktop & Web Favicon Suite
│   ├── loan_application.csv        # Banking Loan Sample Event Log
│   └── pizza_orders.csv            # Restaurant Fulfillment Sample Event Log
├── src/                            # React 19 + TypeScript Frontend
│   ├── components/                 # UI Components
│   │   ├── conformance/            # Conformance Studio Suite
│   │   │   ├── ActiveRulesMatrix.tsx
│   │   │   ├── AuditKpiStrip.tsx
│   │   │   ├── AuditReportModal.tsx
│   │   │   ├── BpmnReplayDashboard.tsx
│   │   │   ├── CaseAuditRoster.tsx
│   │   │   ├── CaseTraceInspectorModal.tsx
│   │   │   ├── ConflictWarningBanner.tsx
│   │   │   ├── ConformanceOnboardingModal.tsx
│   │   │   ├── ConformanceOverviewDashboard.tsx # Executive overview & category breakdowns
│   │   │   ├── ConformanceStudio.tsx
│   │   │   ├── EdgeRulePopover.tsx
│   │   │   ├── NodeRulePopover.tsx
│   │   │   ├── RankedProblemTracker.tsx        # Impact-ranked problem findings & CSV export
│   │   │   ├── ReferenceModelCanvas.tsx
│   │   │   ├── ReferenceModelSelector.tsx
│   │   │   ├── RuleBuilderDrawer.tsx
│   │   │   ├── VariantFlowPreviewModal.tsx
│   │   │   ├── VersionCommitModal.tsx
│   │   │   ├── VersionHistoryPopover.tsx
│   │   │   ├── WhitelistCuratorModal.tsx
│   │   │   └── ZeroBaselineCleanSlate.tsx
│   │   ├── ControlToolbar.tsx      # Dual sliders, metric toggles & viewport lock
│   │   ├── CustomActivityNode.tsx  # Compact activity nodes with Start/End pips
│   │   ├── CustomTransitionEdge.tsx# Anti-collision gradient transition edges
│   │   ├── FloatingInspectorPopover.tsx # Instant element inspection popover
│   │   ├── HeaderBar.tsx           # Top view switcher, project actions & filter pills
│   │   ├── OnboardingHub.tsx       # Welcome screen & dataset selector
│   │   ├── RawDataViewerModal.tsx  # Paginated tabular event log viewer & filter matrix
│   │   ├── SaveProjectModal.tsx    # Project state export modal
│   │   ├── SimulationTimelineController.tsx # Playback timeline scrubber
│   │   ├── SimulationTokenOverlay.tsx       # 60 FPS SVG token animation overlay
│   │   ├── StudioHubSidebar.tsx    # Multi-tab drawer (KPI, Variants, Inspector, Filters)
│   │   └── UploadModal.tsx         # Delimiter-aware CSV upload & column mapping wizard
│   ├── hooks/                      # Custom React Hooks
│   │   └── useResizableWidth.ts    # Precision horizontal drawer resizer
│   ├── services/
│   │   ├── bpmnService.ts          # BPMN 2.0 replay, parsing & export service
│   │   ├── conformanceEngine.ts    # Exact parity TypeScript audit engine & baseline synthesis
│   │   ├── projectStorage.ts       # .pms dual-mode serialization & validation (Schema 2.0.0 / 2.1.0)
│   │   ├── sampleDatasets.ts       # Embedded offline sample event logs (Loan & Pizza datasets)
│   │   └── tauriApi.ts             # Tauri IPC bridge + DuckDB / in-browser fallback engine
│   ├── types/
│   │   ├── bpmn.ts                 # BPMN 2.0 layout & Petri net token replay schemas
│   │   ├── conformance.ts          # Conformance rule, governance & audit contracts
│   │   └── processMining.ts        # TypeScript schemas matching Rust Serde JSON
│   ├── utils/
│   │   ├── bpmnLayout.ts           # Hierarchical Sugiyama layout for BPMN graphs
│   │   ├── conformanceAnalytics.ts # Executive problem categorization, ranking & KPI analytics
│   │   ├── elkLayout.ts            # ELK.js Sugiyama layout orchestrator
│   │   ├── ruleValidator.ts        # Static contradiction & cycle validation
│   │   ├── simulationEngine.ts     # Token timeline interpolation math
│   │   └── temporalAnalytics.ts    # High-performance in-memory temporal metrics
│   ├── App.tsx                     # Main application orchestrator & view router
│   ├── index.css                   # Tailwind CSS v4 theme tokens & print report styles
│   └── main.tsx                    # React DOM entrypoint
├── src-tauri/                      # Native Rust Core Engine (Tauri v2)
│   ├── src/
│   │   ├── bpmn.rs                 # Native Rust BPMN 2.0 XML parser & Petri Net replay
│   │   ├── conformance.rs          # Native Rust conformance checking engine
│   │   ├── duckdb_engine.rs        # Embedded DuckDB ingestion, SQL slicing & pagination engine
│   │   ├── lib.rs                  # Tauri command handlers & IPC registration
│   │   ├── main.rs                 # Tauri application entrypoint
│   │   └── process_mining.rs       # DFG algorithms, Dominant Backbone, CSV parser
│   ├── sample_data/                # Built-in sample datasets & BPMN 2.0 model
│   ├── tests/                      # Native Rust integration, adversarial & DuckDB scaling tests
│   ├── build.rs                    # Tauri build script
│   ├── Cargo.toml                  # Rust crate manifest (Edition 2024, MSRV 1.90)
│   └── tauri.conf.json             # Tauri v2 desktop configuration
└── tests/                          # Automated Unit, Integration, Adversarial & Benchmark Suites
    ├── benchmarks/                 # 100k-event DuckDB scaling & React memory benchmarks
    ├── conformance/                # Dedicated Conformance E2E, Parity & Adversarial Suites (169 tests)
    ├── harness/                    # Reference test engines and assertion helpers
    ├── tier1/                      # 38 core feature & forensic suites (F1–F37 + M2)
    ├── tier2/                      # Boundary & corner cases
    ├── tier3/                      # Pairwise interaction combinations
    ├── tier4/                      # Real-world workload scenarios
    ├── tier5_adversarial_*.ts      # Dominant backbone, BPMN & dynamic attribute stress suites
    └── runner.ts                   # Master test runner (824 tests, 100% pass rate)
```

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: `v20.19.0+` or `v22.12.0+` (required by Vite 8)
* **Rust**: `rustc` / `cargo` `v1.90` or higher (Edition 2024; required for Desktop mode and native `.exe` builds)
* **OS**: Windows 10/11 (macOS and Linux also supported by Tauri v2)

### 1. Installation
Clone the repository and install npm dependencies:
```bash
git clone https://github.com/Akasora13/process-mining-desktop-studio.git
cd process-mining-desktop-studio
npm install
```

### 2. Run in Desktop Mode (Tauri Dev)
Runs the desktop window powered by native Rust and embedded DuckDB computation:
```bash
npm run tauri dev
```

### 3. Run in Browser Mode (Fast Web Preview)
Runs the application in any modern web browser with the built-in TypeScript fallback engine:
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser. You can also preview a production build with `npm run preview`.

### 4. Build Standalone Desktop Executable (`.exe`)
Compiles a self-contained, offline production executable and installer:
```bash
npm run tauri build
```

---

## 🧪 Testing & Quality Assurance

Run the full verification suite (**1,128 automated tests**: 824 TypeScript master tests + 169 Conformance E2E tests + 135 Native Rust tests):

```bash
# Run TypeScript Master E2E & Feature test runner (824 tests)
npx tsx tests/runner.ts

# Run Dedicated Conformance E2E & Adversarial test runner (169 tests)
npx tsx tests/conformance/runner.ts

# Run Native Rust unit, IPC, adversarial, BPMN replay, and DuckDB tests (135 tests)
cargo test --manifest-path src-tauri/Cargo.toml

# Run 100k-event DuckDB ingestion & React memory scaling benchmark
npx tsx tests/benchmarks/benchmark_duckdb_scaling.ts

# Production typecheck & Vite build verification
npm run build

# Code hygiene linting
npm run lint
```

---

## 📄 Changelog & License

* **Changelog**: See [CHANGELOG.md](CHANGELOG.md) for version and milestone history.
* **License**: Permissive Open Source ([MIT](LICENSE)).
* **Attribution**: Diagram canvas powered by `@xyflow/react` (attribution strictly preserved).
