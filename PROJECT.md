# Project: Process Mining Desktop Studio Frontend Prototype

## Architecture
The Process Mining Desktop Studio frontend prototype is built with React 19, TypeScript, `@xyflow/react` (React Flow v12), `elkjs` (Sugiyama hierarchical layout), and Tailwind CSS v4. It connects to the native Tauri v2 Rust backend via IPC (`invoke` from `@tauri-apps/api/core`) with an automatic, seamless fallback to client-side mock data and CSV parsing when running in web browser environments.

```
┌────────────────────────────────────────────────────────────────────────┐
│                              App.tsx                                   │
│            (State Orchestrator, 300ms Debouncing, Layout)              │
└──────────────┬───────────────────┬───────────────────┬─────────────────┘
               │                   │                   │
               ▼                   ▼                   ▼
      ┌─────────────────┐ ┌─────────────────┐ ┌───────────────────┐
      │  HeaderBar.tsx  │ │ControlToolbar.tsx│ │ VariantSidebar.tsx│
      │ (KPI Summaries) │ │(Dual Sliders &  │ │(Variants & Case   │
      │                 │ │ Mode Toggles)   │ │  Trace Inspector) │
      └─────────────────┘ └─────────────────┘ └───────────────────┘
               │                   │                   │
               ▼                   ▼                   ▼
 ┌───────────────────────────────────────────────────────────────────────┐
 │                   ReactFlow Canvas Container                          │
 │  ┌─────────────────────────────┐   ┌───────────────────────────────┐  │
 │  │   CustomActivityNode.tsx    │   │    CustomTransitionEdge.tsx   │  │
 │  │(Frequencies, Badges: Start/ │   │ (Dynamic Stroke Width,        │  │
 │  │ End, Highlighting glow/dim) │   │  Bottleneck Color Gradient)   │  │
 │  └─────────────────────────────┘   └───────────────────────────────┘  │
 └───────────────────────────────────┬───────────────────────────────────┘
                                     │
                                     ▼
                        ┌────────────────────────┐
                        │      elkLayout.ts      │
                        │ (Sugiyama Layered Alg) │
                        └────────────┬───────────┘
                                     │
                                     ▼
                        ┌────────────────────────┐
                        │      tauriApi.ts       │
                        │ (IPC Bridge & Fallback)│
                        └────────────┬───────────┘
                                     │
                   ┌─────────────────┴─────────────────┐
                   ▼                                   ▼
        [Tauri v2 IPC (Native)]               [Browser Mock Engine]
     (load_sample_dataset /                 (loan_application.csv fetch /
      parse_and_compute_dfg)                 client-side CSV fallback)
```

## Code Layout
- `src/types/processMining.ts`: TypeScript contracts matching Rust Serde snake_case JSON serialization.
- `src/services/tauriApi.ts`: Tauri v2 IPC bridge wrapping invoke calls with browser fallback engine.
- `src/utils/elkLayout.ts`: ELK.js Sugiyama layered hierarchical layout computation.
- `src/components/CustomActivityNode.tsx`: React Flow node with activity badges and start/end tags.
- `src/components/CustomTransitionEdge.tsx`: React Flow edge with frequency stroke and bottleneck duration gradient.
- `src/components/HeaderBar.tsx`: Top bar with 5 KPI summary metrics, CSV import button, reset action, and sidebar toggle.
- `src/components/ControlToolbar.tsx`: Floating canvas toolbar with dual threshold sliders (0-100%), metric mode toggle, and zoom controls.
- `src/components/VariantSidebar.tsx`: Right drawer displaying process variants, frequencies, sample case IDs, and trace highlight trigger.
- `src/components/UploadModal.tsx`: CSV drag & drop modal with delimiter auto-detection and smart column mapping wizard.
- `src/App.tsx`: Main application entry assembling all components with reactive state management and 300ms debouncing.
- `src/main.tsx`: React DOM mount point importing `@xyflow/react/dist/style.css` and `index.css`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | IPC `load_sample_dataset` | Loads and parses built-in loan application dataset | M1 | `src-tauri/src/lib.rs:20`, PRD §3.1 |
| 2 | IPC `parse_and_compute_dfg` | Parses user CSV with dynamic column mappings | M1 | `src-tauri/src/lib.rs:6`, PRD §3.1 |
| 3 | TypeScript Serde Contracts | `DfgNode`, `DfgEdge`, `TraceVariant`, `ProcessMiningSummary` | M1 | `src-tauri/src/process_mining.rs:5` |
| 4 | Browser Fallback Engine | Automatically provides sample data & parsing when Tauri unavailable | M1 | `ORIGINAL_REQUEST.md §R1` |
| 5 | Multi-delimiter Ingestion | Auto-detects `,`, `;`, `\t`, `\|` in browser fallback | M1 | `src-tauri/src/process_mining.rs:254` |
| 6 | Flexible Timestamp Parsing | Parses ISO8601, RFC3339, 12h/24h, epoch in fallback | M1 | `src-tauri/src/process_mining.rs:123` |
| 7 | Chronological Trace Sorting | Sorts each case's events by timestamp ascending | M1 | `src-tauri/src/process_mining.rs:451` |
| 8 | Directly-Follows Graph Matrix | Extracts source->target transitions with counts | M1 | `src-tauri/src/process_mining.rs:587` |
| 9 | Duration Statistics Math | Computes mean and median duration for edges/cases | M1 | `src-tauri/src/process_mining.rs:108` |
| 10 | Human Duration Formatter | Converts seconds to `"30s"`, `"45m"`, `"4h 15m"`, `"3.2d"` | M1 | `src-tauri/src/process_mining.rs:66` |
| 11 | Variant Clustering & Hashing | Groups identical execution traces into numbered variants | M1 | `src-tauri/src/process_mining.rs:455` |
| 12 | Activity Threshold Math | Filters top N% activities by absolute frequency | M1 | `src-tauri/src/process_mining.rs:608` |
| 13 | Path Threshold Math | Filters top N% edges by transition frequency | M1 | `src-tauri/src/process_mining.rs:666` |
| 14 | Variant Subgraph Math | Filters graph to only events belonging to `selectedVariant` | M1 | `src-tauri/src/process_mining.rs:544` |
| 15 | ELK.js Sugiyama Layout | Computes layered hierarchical node positions (DOWN direction) | M2 | `elkLayout.ts`, PRD §3.3 |
| 16 | Node Overlap Prevention | Configures 100px layer spacing and 60px node spacing | M2 | `elkLayout.ts`, Architecture §4 |
| 17 | Custom Activity Node | Displays activity name, execution count, hover tooltip | M2 | `CustomActivityNode.tsx`, PRD §3.3 |
| 18 | Start & End Badges | Emerald badge for `is_start`, Purple badge for `is_end` | M2 | `CustomActivityNode.tsx`, PRD §3.3 |
| 19 | Custom Transition Edge | Bezier edge with dynamic stroke width (1.5px to 8px) | M2 | `CustomTransitionEdge.tsx`, PRD §3.3 |
| 20 | Bottleneck Color Scale | Colors edges Green -> Amber -> Red based on duration ratio | M2 | `CustomTransitionEdge.tsx`, PRD §3.3 |
| 21 | Interactive Edge Labels | Centered pill badge showing frequency count or lead time | M2 | `CustomTransitionEdge.tsx`, PRD §3.3 |
| 22 | Variant Canvas Highlighting | Glowing Cyan/Emerald route for selected variant, dims others | M2 | `CustomActivityNode.tsx`, `CustomTransitionEdge.tsx` |
| 23 | HeaderBar KPI Cards | 5 summary cards: Cases, Events, Activities, Variants, Lead Time | M3 | `HeaderBar.tsx`, PRD §3.1 |
| 24 | HeaderBar Action Controls | CSV import button, sample dataset reset, sidebar toggle | M3 | `HeaderBar.tsx`, PRD §3.1 |
| 25 | ControlToolbar Dual Sliders | 0-100% sliders for Activity % and Path % with live badges | M3 | `ControlToolbar.tsx`, PRD §3.4 |
| 26 | Frequency/Performance Mode | Toggles canvas between count view and duration view | M3 | `ControlToolbar.tsx`, PRD §3.4 |
| 27 | Median/Mean Metric Switch | Toggles between median and mean transition durations | M3 | `ControlToolbar.tsx`, PRD §3.4 |
| 28 | Canvas Fit View & Zoom | Action buttons to fit view, zoom in, and zoom out | M3 | `ControlToolbar.tsx`, Architecture §6.3 |
| 29 | Variant Explorer Drawer | Scrollable card list of process variants sorted by frequency | M3 | `VariantSidebar.tsx`, PRD §3.5 |
| 30 | Case Inspector Chip List | Expandable chip list of sample case IDs per variant | M3 | `VariantSidebar.tsx`, PRD §3.5 |
| 31 | CSV Upload & File Dropzone | Drag-and-drop file picker accepting `.csv`, `.tsv`, `.txt` | M3 | `UploadModal.tsx`, PRD §3.1 |
| 32 | Smart Column Mapping Wizard | Dropdowns for Case ID, Activity, Timestamp with auto-match | M3 | `UploadModal.tsx`, PRD §3.1 |
| 33 | CSV Schema Preview Table | Top 3 rows table previewing mapped data before submission | M3 | `UploadModal.tsx`, PRD §3.1 |
| 34 | Full Application Assembly | Integrates ReactFlowProvider, Background, Controls, MiniMap | M4 | `App.tsx`, `ORIGINAL_REQUEST.md §R4` |
| 35 | 300ms Debounced State | Debounces slider changes to prevent lag and IPC spam | M4 | `App.tsx`, Architecture §6.4 |
| 36 | Reactive Layout Recalculation | Automatically recalculates ELK layout on dataset/filter change | M4 | `App.tsx`, Architecture §6.4 |
| 37 | Loading & Error Overlays | Displays accessible loading spinners and error alerts | M4 | `App.tsx`, PRD §3.1 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Paket 1: Type Definitions & IPC Bridge | `src/types/processMining.ts`, `src/services/tauriApi.ts` (with browser mock fallback) | none | DONE |
| M2 | Paket 2: Visual Graph Rendering & Hierarchical Layout | `src/utils/elkLayout.ts`, `src/components/CustomActivityNode.tsx`, `src/components/CustomTransitionEdge.tsx` | M1 | DONE |
| M3 | Paket 3: Interactive Controls, Variant Sidebar & Upload Wizard | `src/components/HeaderBar.tsx`, `src/components/ControlToolbar.tsx`, `src/components/VariantSidebar.tsx`, `src/components/UploadModal.tsx` | M1 | DONE |
| M4 | Paket 4: Application Assembly & Reactive State Management | `src/App.tsx`, `src/main.tsx` style integration | M1, M2, M3 | DONE |
| M5 | Final Milestone: E2E Validation & Adversarial Hardening | Pass 100% E2E tests (Tiers 1-4) + Adversarial hardening (Tier 5) | M4, E2E Test Suite | DONE (181/181 Tests Passed, Clean Victory Audit) |

## Interface Contracts

### M1 ↔ M2 & M3 & M4 (`src/types/processMining.ts`)
```typescript
export interface DfgNode {
  id: string;
  label: string;
  absolute_frequency: number;
  case_frequency: number;
  is_start: boolean;
  is_end: boolean;
}

export interface DfgEdge {
  id: string;
  source: string;
  target: string;
  frequency: number;
  mean_duration_seconds: number;
  median_duration_seconds: number;
  human_mean_duration: string;
  human_median_duration: string;
}

export interface TraceVariant {
  id: number;
  activities: string[];
  case_count: number;
  percentage: number;
  sample_case_ids: string[];
  avg_case_duration_seconds: number;
  human_avg_case_duration: string;
}

export interface ProcessMiningSummary {
  total_cases: number;
  total_events: number;
  total_activities: number;
  total_variants: number;
  avg_case_duration_seconds: number;
  human_avg_case_duration: string;
}

export interface ProcessModelResult {
  summary: ProcessMiningSummary;
  nodes: DfgNode[];
  edges: DfgEdge[];
  variants: TraceVariant[];
}

export type MetricMode = 'frequency' | 'performance';
export type DurationMetric = 'median' | 'mean';

export interface FilterParams {
  activityPct: number;
  pathPct: number;
  selectedVariant: number | null;
}

export interface ParseCsvParams extends FilterParams {
  csvContent: string;
  caseCol: string;
  activityCol: string;
  timeCol: string;
}
```

### M1 ↔ Frontend Components (`src/services/tauriApi.ts`)
```typescript
export function isTauriEnvironment(): boolean;
export function loadSampleDataset(params?: Partial<FilterParams>): Promise<ProcessModelResult>;
export function parseAndComputeDfg(params: ParseCsvParams): Promise<ProcessModelResult>;
```

### M2 ↔ M4 (`src/utils/elkLayout.ts`)
```typescript
import type { Node, Edge } from '@xyflow/react';

export interface ActivityNodeData {
  label: string;
  absoluteFrequency: number;
  caseFrequency: number;
  isStart: boolean;
  isEnd: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

export interface TransitionEdgeData {
  frequency: number;
  maxFrequency: number;
  meanDurationSeconds: number;
  medianDurationSeconds: number;
  maxDurationSeconds: number;
  humanMeanDuration: string;
  humanMedianDuration: string;
  metricMode: MetricMode;
  durationMetric: DurationMetric;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

export async function calculateElkLayout(
  nodes: DfgNode[],
  edges: DfgEdge[],
  options?: {
    metricMode?: MetricMode;
    durationMetric?: DurationMetric;
    selectedVariantActivities?: string[] | null;
  }
): Promise<{ nodes: Node<ActivityNodeData>[]; edges: Edge<TransitionEdgeData>[] }>;
```

### M3 ↔ M4 Component Props
- `HeaderBarProps`:
  `{ summary: ProcessMiningSummary; onImportClick: () => void; onResetClick: () => void; onToggleSidebar: () => void; isSidebarOpen: boolean; }`
- `ControlToolbarProps`:
  `{ activityPct: number; pathPct: number; metricMode: MetricMode; durationMetric: DurationMetric; onActivityPctChange: (val: number) => void; onPathPctChange: (val: number) => void; onMetricModeChange: (mode: MetricMode) => void; onDurationMetricChange: (metric: DurationMetric) => void; onFitView: () => void; onZoomIn: () => void; onZoomOut: () => void; }`
- `VariantSidebarProps`:
  `{ variants: TraceVariant[]; selectedVariantId: number | null; onSelectVariant: (id: number | null) => void; isOpen: boolean; onClose: () => void; }`
- `UploadModalProps`:
  `{ isOpen: boolean; onClose: () => void; onSubmit: (params: ParseCsvParams) => Promise<void>; }`
