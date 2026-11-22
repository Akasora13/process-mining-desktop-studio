<p align="center">
  <img src="public/banner.png" alt="Kiln - Modern, Agile Process Mining Engine" width="100%" />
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

### 1. 🛡️ Conformance Checking & SOP Audit Studio (Unified Baseline & Governance Engine)
* **Dedicated Audit Studio Page**: Separate studio view accessible via the top view switcher (`[ 🗺️ Process Discovery ]` vs `[ 🛡️ Conformance Audit ]`) with zero-latency state preservation.
* **3-Way Unified Reference Model**: Audit against 3 enterprise reference sources:
  * **Option A — Declarative SOP Rules**: Visual rule builder supporting 7 rule types (Directly Follows, Eventually Follows, Mandatory Existence, Forbidden Activity, SLA Max Duration, Max Repetitions, Forbidden Transitions).
  * **Option B — Golden Variant Discovery**: 1-click golden path discovery with interactive step-by-step route preview (`A ➔ B ➔ C ➔ D`).
  * **Option C — Native BPMN 2.0 XML Ingestion**: Ingest standard BPMN 2.0 `.bpmn` or `.xml` process diagrams directly.
* **Native Rust BPMN 2.0 Engine & Petri Net Token Replay**:
  * High-performance XML parser (`quick-xml 0.37`) in `src-tauri/src/bpmn.rs` parsing tasks, sequence flows, parallel gateways (AND-split/join), and exclusive gateways (XOR-split/join) into Workflow Petri Nets.
  * Rozinat & van der Aalst Token Replay calculating token production ($p$), consumption ($c$), missing ($m$), and remaining ($r$) tokens to compute *Trace Fitness* and *Global Fitness* $f = \frac{1}{2}(1 - m/c) + \frac{1}{2}(1 - r/p)$.
  * Mathematically proven **Parallelism Invariance**: All valid permutations of concurrent branches (e.g., $3!, 4!, 5!$ interleavings) replay with $100\%$ fitness without false rework loops.
* **Balanced In-Canvas Welcome Hub**: 3 equal-weight onboarding pillars with drag-and-drop BPMN upload, built-in sample loader (`loan_application_model.bpmn`), 4 industry rule presets (Banking Loan SOP, P2P Three-Way Match, Delivery SLA, Dataset Auto-Detect), and context-aware zero-log states.
* **Human-in-the-Loop (HITL) Baseline Synthesis**: 1-click synthesis of canonical reference DAG models from 100% compliant cohort traces for official auditing.
* **Interactive Model Editor & Visual Rule Badges**: Switch between `Audit View` and `Model Editor` with node/edge rule popovers (`NodeRulePopover.tsx`, `EdgeRulePopover.tsx`), visual status badges (`🔁 Max Nx`, `⏱️ SLA ≤ Th`, `✓ Mandatory`, `🚫 Forbidden`), anti-duplicate activity guardrails, and outward self-loop routing.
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

### 10. ⚡ Edge Metric Anti-Collision & Temporal Analytics Dashboard
* **Dynamic Bezier Collision Avoidance**: Euclidean distance proximity evaluation ($d < 36\text{px}$) with dynamic parameter $t$ cubic Bezier shift ($t = 0.38$ vs $t = 0.62$), eliminating badge stacking on intersecting workflow paths.
* **Executive Temporal Infographics**: Ultra-fast in-memory analytics engine (`temporalAnalytics.ts`) computing volume distributions, cycle time buckets, waiting time Pareto rankings, and rework frequency rankings.

---

## 🏗️ Architecture & Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Desktop Shell** | [Tauri v2](https://tauri.app/) (Rust) | Native Windows window management, IPC bridge, local file system security |
| **Compute Core** | [Rust](https://www.rust-lang.org/) (`src-tauri/`) | High-speed CSV parsing, DFG graph computation, Dominant Backbone algorithm, median lead times, native BPMN 2.0 XML parsing (`quick-xml 0.37`), and Petri Net token replay |
| **Canvas & Layout** | [@xyflow/react](https://reactflow.dev/) & [ELK.js](https://github.com/kieler/elkjs) | Interactive canvas, Sugiyama hierarchical layered layout, token animations |
| **Frontend UI** | [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/) | Modular studio UI, ControlToolbar, StudioHubSidebar, ConformanceStudio, Lucide icons |

---

## 📁 Project Structure

```
├── public/                         # Static Assets, Kiln Branding, and Sample Datasets
│   ├── banner.png                  # Kiln Hero Banner
│   ├── kiln-logo.png               # Official Kiln Primary Brand Identity
│   ├── kiln-mark.png               # High-Resolution Kiln Icon Mark
│   ├── loan_application.csv        # Banking Loan Sample Event Log
│   └── pizza_orders.csv            # Restaurant Fulfillment Sample Event Log
├── src/                            # React 19 Frontend
│   ├── components/                 # UI Components
│   │   ├── conformance/            # Conformance Studio Suite (Iteration 3 & Phase 4)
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
│   │   ├── RawDataViewerModal.tsx  # Tabular event log viewer modal
│   │   ├── SaveProjectModal.tsx    # Project state export modal
│   │   ├── SimulationTimelineController.tsx # Playback timeline scrubber
│   │   ├── SimulationTokenOverlay.tsx       # 60 FPS SVG token animation overlay
│   │   └── StudioHubSidebar.tsx    # Multi-tab drawer (KPI, Variants, Inspector, Filters)
│   ├── hooks/                      # Custom React Hooks
│   │   └── useResizableWidth.ts    # Precision horizontal drawer resizer
│   ├── services/
│   │   ├── bpmnService.ts          # BPMN 2.0 replay, parsing & export service
│   │   ├── conformanceEngine.ts    # Exact parity TypeScript audit engine & baseline synthesis
│   │   ├── projectStorage.ts       # .pms serialization & validation (Schema 2.0.0)
│   │   └── tauriApi.ts             # Tauri IPC bridge + In-browser engine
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
│   └── main.tsx                    # React DOM entrypoint
├── src-tauri/                       # Native Rust Core Engine
│   ├── src/
│   │   ├── bpmn.rs                 # Native Rust BPMN 2.0 XML parser & Petri Net replay
│   │   ├── conformance.rs          # Native Rust conformance checking engine
│   │   ├── lib.rs                  # Tauri command handlers & IPC registration
│   │   ├── main.rs                 # Tauri application entrypoint
│   │   └── process_mining.rs       # DFG algorithms, Dominant Backbone, CSV parser
│   ├── sample_data/                # Built-in sample datasets
│   │   ├── loan_application.csv    # 15 cases, 130 events, rework loop & bottleneck
│   │   ├── loan_application_model.bpmn # Standard BPMN 2.0 reference model
│   │   └── pizza_orders.csv        # 12 cases, 80+ events, restaurant fulfillment
│   └── tauri.conf.json             # Tauri v2 desktop configuration
└── tests/                          # 649+ Automated Unit, Boundary, and Adversarial Tests
    ├── conformance/                # Dedicated Conformance E2E & Boundary Tests
    ├── harness/                    # Reference test engines and assertion helpers
    ├── tier1/                      # 30 core feature suites (F1 - F30)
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

Run the comprehensive test matrix (**726 TypeScript tests + 131 Cargo Rust tests**):
```bash
# Run TypeScript Master E2E & Conformance test runner (726 tests)
npx tsx tests/runner.ts

# Run Dedicated Conformance E2E test runner
npx tsx tests/conformance/runner.ts

# Run Native Rust unit, fuzzing, and empirical challenge tests (131 tests)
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
