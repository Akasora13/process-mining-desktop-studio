# Project: Process Mining Desktop Studio — Iteration 2

## Architecture
Process Mining Desktop Studio is a desktop-native process analytics tool built with Tauri v2, React 19, TypeScript, `@xyflow/react` (React Flow v12), `elkjs` (Sugiyama layout), and Tailwind CSS v4, backed by a native Rust compute engine in `src-tauri`.

Iteration 2 expands the foundation into an enterprise-ready analytical studio:
- **Rust Engine & Slicing (`src-tauri/src/process_mining.rs`)**: High-performance multi-dimensional case slicing, smart sliders with happy-path floor guarantee, detailed duration profiling (median/mean/min/max), simulation token generation, and project state serialization.
- **Onboarding Hub (`src/components/OnboardingHub.tsx`)**: Decoupled first-launch screen offering CSV upload, `.pms` project loading, and built-in sample exploration.
- **Project Persistence (`src/services/projectStorage.ts`)**: `.pms` JSON format preserving raw event logs, column mappings, and all filter/slider states.
- **Raw Data Viewer (`src/components/RawDataViewerModal.tsx`)**: Virtualized, paginated, searchable tabular audit table.
- **Simulation Timeline Controller & Overlay (`src/components/SimulationTimelineController.tsx`, `src/components/SimulationTokenOverlay.tsx`)**: Collapsible timeline bar with play/pause/loop and 60 FPS animated SVG particle replay.
- **Dual-Level Inspector (`src/components/FloatingInspectorPopover.tsx`, `src/components/StudioHubSidebar.tsx`)**: Instant canvas popover plus deep drill-down case roster in the right sidebar.
- **Refined Canvas (`src/components/CustomActivityNode.tsx`, `src/components/CustomTransitionEdge.tsx`)**: Closed directional arrowheads (`MarkerType.ArrowClosed`), compact ~170x48px node cards, and consolidated top viewport dropdown.

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                                   HeaderBar.tsx                                 │
│  [Logo] Process Mining Studio | [Save Project] [Load .pms] [Raw Data] | Pills   │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                                         ▼ (Toggleable)
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         SimulationTimelineController.tsx                        │
│  [Play/Pause] [Loop] [<< Reset] [Speed 1x-200x] |====o====| T_sim | Token Count │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
┌─────────────────────────────────────────────────┐ ┌───────────────────────────┐
│            ReactFlow Canvas Container           │ │    StudioHubSidebar.tsx   │
│  ┌───────────────────────┐ ┌─────────────────┐  │ │ [KPI] [Variants]          │
│  │ CustomActivityNode    │ │CustomTransition │  │ │ [Inspector] [Filters]     │
│  │ (~170x48px compact)   │ │Edge (Closed Arr)│  │ │                           │
│  └───────────────────────┘ └─────────────────┘  │ │ Full Case Roster &        │
│  ┌───────────────────────────────────────────┐  │ │ Multi-Dimensional Slicing │
│  │ FloatingInspectorPopover.tsx              │  │ └───────────────────────────┘
│  │ (Calls, Med/Mean/Min/Max, 3 Sample Cases) │  │
│  └───────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────┐  │
│  │ SimulationTokenOverlay.tsx (60 FPS SVG)   │  │
│  └───────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

## Code Layout
- `src/types/processMining.ts`: Core Serde-compatible data contracts, filter criteria, inspector metrics, simulation tokens, and `.pms` schema.
- `src-tauri/src/process_mining.rs`: Native Rust data models, slicing engine, happy-path floor logic, duration statistics, and token generation.
- `src-tauri/src/lib.rs`: Tauri command handlers exposing IPC bridge.
- `src/services/tauriApi.ts`: Tauri IPC bridge with browser mock fallback.
- `src/services/projectStorage.ts`: `.pms` project save/load serialization service.
- `src/utils/elkLayout.ts`: Sugiyama hierarchical layout updated for compact ~170x48px node dimensions.
- `src/utils/simulationEngine.ts`: Simulation clock, token interpolation math, and playback state machine.
- `src/components/OnboardingHub.tsx`: Fullscreen onboarding hub with 3 launch cards.
- `src/components/RawDataViewerModal.tsx`: Searchable, sortable, paginated event log table.
- `src/components/SaveProjectModal.tsx`: Project naming prompt before `.pms` export.
- `src/components/CustomActivityNode.tsx`: Compact ~170x48px node anatomy with status pip, activity name, and frequency badge.
- `src/components/CustomTransitionEdge.tsx`: Closed directional arrowheads (`MarkerType.ArrowClosed`), bottleneck duration gradient, and variant glow.
- `src/components/FloatingInspectorPopover.tsx`: Instant floating popover for clicked node/edge.
- `src/components/StudioHubSidebar.tsx`: Multi-tab drawer (`[KPI]`, `[Variants]`, `[Inspector]`, `[Filters]`).
- `src/components/SimulationTimelineController.tsx`: Collapsible playback bar under HeaderBar.
- `src/components/SimulationTokenOverlay.tsx`: 60 FPS SVG particle animation overlay synchronized with canvas transform.
- `src/components/ControlToolbar.tsx`: Top dropdown canvas viewport controls, metric toggle (`Frequency` vs `Time`), and sliders.
- `src/components/HeaderBar.tsx`: Minimalist top bar with project name, project actions, raw data viewer trigger, and interactive filter pills.
- `src/App.tsx`: State orchestrator wiring onboarding, simulation, slicing, and inspectors.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Multi-Dimensional Slicing Engine | Case slicing by activity crop (CONTAINS/EXCLUDES), endpoints, date range, throughput | M1 | PRD §2.6, §3.2 |
| 2 | Smart Sliders Happy-Path Floor | 0% Activity locks to Variant #1 Happy Path; 0% Path locks canonical forward flow | M1 | PRD §2.7, §7.1 |
| 3 | Granular Edge & Node Metrics | Median, Mean, Min, Max durations, severity tiers, and case transition timings | M1 | PRD §2.5, §3.3 |
| 4 | Simulation Token Chronology | Chronological event token generation for process animation replay | M1 | PRD §2.4, §3.4 |
| 5 | Rust Engine IPC & Type Contracts | Rust structs and TypeScript contracts in `src/types/processMining.ts` | M1 | PRD §3.1, Plan §3 |
| 6 | Fullscreen Onboarding Hub | Decoupled startup screen: Upload Event Log, Open .pms, Explore Samples | M2 | PRD §2.1, Plan §4 |
| 7 | Raw Event Log Viewer Modal | Searchable, sortable, paginated (50 rows/page) tabular event viewer | M2 | PRD §2.3, Plan §4 |
| 8 | Project State Persistence (.pms) | Project naming prompt + native .pms JSON export/import | M2 | PRD §2.2, Plan §4 |
| 9 | Closed Directional Arrowheads | `MarkerType.ArrowClosed` on all edges matching bottleneck color | M3 | PRD §2.8, §8.1 |
| 10 | Compact Node Anatomy (~170x48px) | Anti-bloat node cards with status pip, activity name, frequency badge | M3 | PRD §2.8, §8.2 |
| 11 | Metric Nomenclature Rename | Renamed from Performance to 'Time' (Frequency vs Time) | M3 | PRD §2.8, §8.3 |
| 12 | Top Dropdown Canvas Controls | Zoom In, Zoom Out, Fit View, Lock/Unlock canvas pan & zoom | M3 | PRD §2.8, §8.4 |
| 13 | Floating Inspector Popover | Instant floating popover on element click (top metrics + 3 sample cases) | M4 | PRD §2.5, §5.1 |
| 14 | Studio Hub Multi-Tab Sidebar | Right sidebar with `[KPI]`, `[Variants]`, `[Inspector]`, `[Filters]` tabs | M4 | PRD §2.9, §9.2 |
| 15 | Interactive HeaderBar Filter Pills | Live filter badges with quick 'x' dismiss and 'Clear All' | M4 | PRD §2.6, §9.1 |
| 16 | Collapsible Simulation Timeline | Toggleable playback bar under HeaderBar via 'Simulate' button | M5 | PRD §2.4, §4.2 |
| 17 | Simulation Playback & Loop Toggle | Play/pause, scrubber, speed multipliers (1x-200x), auto-pause at T_max, loop toggle | M5 | PRD §2.4, §4.2 |
| 18 | 60 FPS Animated Token Layer | `requestAnimationFrame` SVG particle traversal synchronized with canvas transform | M5 | PRD §2.4, §4.1 |
| 19 | Iteration 2 E2E Suite & Validation | 250+ automated tests in `tests/runner.ts` and Rust unit tests | M6 | Plan §4.6 |
| 20 | Adversarial & Forensic Hardening | Adversarial stress testing (Tier 5) + Forensic integrity audit | M6 | Plan §4.6 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Core Rust Engine & TypeScript Contracts | `src-tauri/src/process_mining.rs`, `src-tauri/src/lib.rs`, `src/types/processMining.ts`, `src/services/tauriApi.ts` | none | DONE |
| M2 | Onboarding Hub, Raw Data Viewer, & Project State (.pms) | `src/components/OnboardingHub.tsx`, `src/components/RawDataViewerModal.tsx`, `src/services/projectStorage.ts`, `src/components/SaveProjectModal.tsx` | M1 | DONE |
| M3 | Canvas UX Refinements & Anti-Spaghetti Redesign | `src/components/CustomActivityNode.tsx`, `src/components/CustomTransitionEdge.tsx`, `src/utils/elkLayout.ts`, `src/components/ControlToolbar.tsx` | M1 | DONE |
| M4 | Interactive Floating Popover & Studio Hub Right Sidebar | `src/components/FloatingInspectorPopover.tsx`, `src/components/StudioHubSidebar.tsx`, `src/components/HeaderBar.tsx` | M1, M2, M3 | DONE |
| M5 | Token Simulation & Process Animation Replay | `src/utils/simulationEngine.ts`, `src/components/SimulationTimelineController.tsx`, `src/components/SimulationTokenOverlay.tsx` | M1, M3 | DONE |
| M6 | Final Milestone: E2E Validation & Adversarial Hardening | Comprehensive test coverage (248 tests), build & lint check, Tier 5 adversarial stress testing, clean forensic audit | M1, M2, M3, M4, M5 | DONE |

## Interface Contracts

### M1 Contracts (`src/types/processMining.ts`)
```typescript
export interface FilterCriteria {
  caseIds?: string[];
  mandatoryActivities?: string[];
  excludedActivities?: string[];
  startActivities?: string[];
  endActivities?: string[];
  dateRange?: [number, number];
  minDurationSeconds?: number;
  maxDurationSeconds?: number;
}

export interface CaseTransitionTiming {
  caseId: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  resource?: string;
}

export interface EdgeDetailMetrics {
  id: string;
  source: string;
  target: string;
  totalCalls: number;
  caseCount: number;
  casePct: number;
  medianDurationSeconds: number;
  meanDurationSeconds: number;
  minDurationSeconds: number;
  maxDurationSeconds: number;
  humanMedianDuration: string;
  humanMeanDuration: string;
  humanMinDuration: string;
  humanMaxDuration: string;
  severity: 'normal' | 'moderate' | 'bottleneck';
  cases: CaseTransitionTiming[];
}

export interface NodeDetailMetrics {
  id: string;
  label: string;
  absoluteFrequency: number;
  caseCount: number;
  casePct: number;
  inDegree: number;
  outDegree: number;
  predecessors: string[];
  successors: string[];
  resources: { name: string; count: number }[];
  caseIds: string[];
}

export interface SimulationToken {
  caseId: string;
  sourceNode: string;
  targetNode: string;
  startTimestamp: number;
  endTimestamp: number;
  durationSeconds: number;
}

export interface PmsProjectFile {
  version: '2.0.0';
  name: string;
  savedAt: string;
  dataset: {
    filename: string;
    rawCsv: string;
    columnMapping: {
      caseId: string;
      activity: string;
      timestamp: string;
      resource?: string;
    };
  };
  filters: FilterCriteria;
  uiState: {
    activityPct: number;
    pathPct: number;
    metricMode: 'frequency' | 'time';
    durationMetric: 'median' | 'mean';
    selectedVariantId: number | null;
  };
}
```
