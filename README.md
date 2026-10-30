# Process Mining Desktop Studio

A high-performance, offline-first desktop application for **Process Mining**, **Directly-Follows Graph (DFG)** discovery, **bottleneck diagnosis**, and **trace variant analysis**. 

Built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, and **ELK.js**.

---

## 🌟 Key Features

* **Directly-Follows Graph (DFG) Discovery**:
  * Real-time graph generation from raw event logs.
  * Start and End activity indicators with distinct visual badges.
  * Activity frequency counts and case coverage metrics.

* **Performance & Bottleneck Diagnosis**:
  * Outlier-resilient **Median Duration** prioritized over Mean Duration to eliminate distortion from weekends and off-hours.
  * Dynamic transition edge stroke width (1.5px – 8.0px) proportional to volume.
  * Bottleneck color grading: **Green** (fast) $\rightarrow$ **Amber** (moderate) $\rightarrow$ **Red** (severe delays).
  * 1-click toggle between **Frequency Mode** and **Performance Mode**.

* **Interactive Graph Simplification**:
  * Dual sliders for **Activity %** and **Path %** with 300ms debouncing.
  * Cascade pruning: dropping low-frequency activities cleanly prunes all incident transitions.

* **Trace Variant Analysis**:
  * Variant drawer clustering identical process execution traces.
  * Automatic **Happy Path** detection (Variant #1 by volume).
  * Interactive **"Highlight on Canvas"** to isolate and visually audit individual variants.

* **Robust Event Log Parser**:
  * Multi-delimiter auto-detection: Comma (`,`), Semicolon (`;`), Tab (`\t`), Pipe (`|`).
  * Flexible timestamp parsing: ISO 8601, RFC 3339, 12h AM/PM, Unix epoch seconds, and dot dates.
  * UTF-8 BOM stripping and leading blank line resilience.
  * Interactive column mapping wizard (Case ID, Activity, Timestamp, Resource).

* **Zero External Dependencies**:
  * 100% self-contained native Rust engine—no Python runtime or external database required.
  * Full in-browser fallback engine for rapid web development.

---

## 🏗️ Architecture & Tech Stack

| Layer | Technologies | Responsibility |
| :--- | :--- | :--- |
| **Desktop Shell** | [Tauri v2](https://tauri.app/) (Rust) | Native Windows window management, IPC bridge, security |
| **Compute Engine** | [Rust](https://www.rust-lang.org/) (`src-tauri/`) | High-speed CSV parsing, DFG graph computation, median calculations |
| **Canvas & Layout** | [@xyflow/react](https://reactflow.dev/) & [ELK.js](https://github.com/kieler/elkjs) | Interactive canvas, Sugiyama hierarchical layered layout |
| **Frontend UI** | [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/) | Modular UI, responsive controls, Lucide icons |

---

## 📁 Project Structure

```
├── docs/                           # Architecture, PRD, and Data Dictionary
│   ├── PRD - Process Mining Desktop Studio.md
│   ├── Architecture & Technical Design.md
│   ├── Data Dictionary & Sample Dataset.md
│   └── Index.md
├── src/                            # React 19 Frontend
│   ├── components/                 # UI Components
│   │   ├── ControlToolbar.tsx      # Dual sliders & metric toggles
│   │   ├── CustomActivityNode.tsx  # Activity nodes with Start/End badges
│   │   ├── CustomTransitionEdge.tsx# Bottleneck gradient transition edges
│   │   ├── HeaderBar.tsx           # KPI summary cards & dataset switcher
│   │   ├── UploadModal.tsx         # CSV upload & column mapping wizard
│   │   └── VariantSidebar.tsx      # Trace variants drawer & Happy Path
│   ├── services/
│   │   └── tauriApi.ts             # Tauri IPC bridge + In-browser fallback engine
│   ├── types/
│   │   └── processMining.ts        # TypeScript schemas matching Rust Serde JSON
│   ├── utils/
│   │   └── elkLayout.ts            # ELK.js Sugiyama layout orchestrator
│   ├── App.tsx                     # Main application container
│   └── main.tsx                    # React DOM entrypoint
├── src-tauri/                       # Native Rust Core Engine
│   ├── src/
│   │   ├── lib.rs                  # Tauri command handlers & IPC registration
│   │   ├── main.rs                 # Tauri application entrypoint
│   │   └── process_mining.rs       # DFG algorithms, CSV parser, median metrics
│   ├── sample_data/                # Built-in realistic sample datasets
│   │   ├── loan_application.csv    # 15 cases, 130 events, rework loop & bottleneck
│   │   └── pizza_orders.csv        # 12 cases, 80+ events, restaurant fulfillment
│   └── tauri.conf.json             # Tauri v2 desktop configuration
├── public/                         # Public web assets and sample CSVs
└── tests/                          # 181 Automated Unit, Boundary, and E2E Tests
    ├── harness/                    # Reference test engines and assertion helpers
    ├── tier1/                      # Feature verification tests
    ├── tier2/                      # Boundary & corner cases
    ├── tier3/                      # Pairwise interaction combinations
    ├── tier4/                      # Real-world workload scenarios
    └── runner.ts                   # Unified test runner
```

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: v18.0.0 or higher
* **Rust**: `rustc` and `cargo` (only required for Desktop mode and building `.exe`)
* **OS**: Windows 10/11 (macOS and Linux also supported by Tauri v2)

### 1. Installation
Clone the repository and install npm dependencies:
```bash
git clone https://github.com/Akasora13/process-mining-desktop-studio.git
cd process-mining-desktop-studio
npm install
```

### 2. Run in Browser Mode (Fast Web Preview)
Runs the application in any modern web browser with the built-in in-browser fallback engine:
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

## 🧪 Testing & Quality Assurance

Run the comprehensive 181-test automated suite:
```bash
# Run TypeScript / Frontend & Boundary test suites
npx tsx tests/runner.ts

# Run Rust engine unit & integration tests
cd src-tauri
cargo test
```

---

## 📄 License & Attribution

* **License**: Permissive Open Source ([MIT](LICENSE)).
* **Attribution**: Diagram canvas powered by `@xyflow/react`.
