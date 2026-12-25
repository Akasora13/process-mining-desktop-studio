---
title: Architecture & Technical Design - Process Mining Desktop Studio
type: technical-specification
version: 1.0.0
status: active
created: 2026-10-30
tags:
  - architecture
  - rust
  - tauri
  - react-flow
  - elkjs
---

# 🏗️ Architecture & Technical Design
## Process Mining Desktop Studio

> [!NOTE]
> Dokumen ini menjelaskan detail implementasi tingkat rendah (low-level design) untuk backend Rust dan frontend React. Mengacu pada spesifikasi fungsional di [[PRD - Process Mining Desktop Studio]].

---

## 1. Arsitektur Komponen Sistem

Sistem mengadopsi pola **Reactive Desktop Core**:
1. **Frontend (Vite + React 19):** Bertanggung jawab atas rendering grafis, event interaksi mouse/zoom, kalkulasi posisi koordinat visual via WebAssembly/JS (ELK.js), dan manajemen state antarmuka.
2. **IPC Bridge (Tauri v2 IPC):** Saluran komunikasi biner/JSON asinkron antara webview Windows Edge WebView2 dan thread native Rust.
3. **Backend Core (Rust):** Bertanggung jawab atas parsing file CSV secara efisien, normalisasi timestamp, pengelompokan event per kasus, penghitungan matriks transisi DFG, agregasi waktu rata-rata/median, dan ekstraksi varian proses.

---

## 2. Struktur Data Backend Rust (`src-tauri/src/process_mining.rs`)

### 2.1 Model Data Input & Event
```rust
use serde::{Deserialize, Serialize};
use chrono::NaiveDateTime;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RawEvent {
    pub case_id: String,
    pub activity: String,
    pub timestamp: String,
    pub resource: Option<String>,
    pub attributes: Option<std::collections::HashMap<String, String>>,
}

#[derive(Debug, Clone)]
pub struct ParsedEvent {
    pub case_id: String,
    pub activity: String,
    pub timestamp: NaiveDateTime,
    pub resource: Option<String>,
}
```

### 2.2 Model Hasil Pemodelan Graf (DFG & Varian)
```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DfgNode {
    pub id: String,
    pub label: String,
    pub absolute_frequency: usize,
    pub case_frequency: usize,
    pub is_start: bool,
    pub is_end: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DfgEdge {
    pub id: String,
    pub source: String,
    pub target: String,
    pub frequency: usize,
    pub mean_duration_seconds: f64,
    pub median_duration_seconds: f64,
    pub human_mean_duration: String,
    pub human_median_duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TraceVariant {
    pub id: usize,
    pub activities: Vec<String>,
    pub case_count: usize,
    pub percentage: f64,
    pub sample_case_ids: Vec<String>,
    pub avg_case_duration_seconds: f64,
    pub human_avg_case_duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessMiningSummary {
    pub total_cases: usize,
    pub total_events: usize,
    pub total_activities: usize,
    pub total_variants: usize,
    pub avg_case_duration_seconds: f64,
    pub human_avg_case_duration: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessModelResult {
    pub summary: ProcessMiningSummary,
    pub nodes: Vec<DfgNode>,
    pub edges: Vec<DfgEdge>,
    pub variants: Vec<TraceVariant>,
}
```

---

## 3. Algoritma Inti di Rust

### 3.1 DFG Extraction & Sorting Pipeline
1. **Grouping by Case:** Event log dikelompokkan ke dalam `HashMap<String, Vec<ParsedEvent>>`.
2. **Chronological Sorting:** Setiap trace dalam kasus diurutkan secara strictly ascending berdasarkan `timestamp`.
3. **Transition Tracking:** Untuk setiap kasus $\langle e_1, e_2, \dots, e_k \rangle$:
   - Tandai $e_1$ sebagai *Start Activity*.
   - Tandai $e_k$ sebagai *End Activity*.
   - Untuk setiap pasang $i \in [1, k-1]$:
     - Catat transisi $(e_i.activity \to e_{i+1}.activity)$.
     - Hitung delta waktu: $\Delta t = e_{i+1}.timestamp - e_i.timestamp$ (dalam detik).
     - Simpan $\Delta t$ ke dalam vektor durasi untuk pasangan tersebut.
4. **Statistical Aggregation:**
   - **Mean Duration:** $\sum \Delta t / N$.
   - **Median Duration:** Urutkan vektor durasi, ambil elemen tengah $\Delta t_{[N/2]}$.

### 3.2 Trace Variant Hashing
* Setiap urutan aktivitas dipetakan menjadi string signature (misal: `"Submit|Verify|CheckCredit|Approve"`).
* Varian dihitung frekuensinya dan diurutkan descending ($V_1, V_2, \dots, V_m$).
* Nilai persentase coverage dihitung: $\text{coverage} = (\text{case\_count} / \text{total\_cases}) \times 100\%$.

---

## 4. Layouting Hierarkis ELK.js (Frontend)

Untuk mencegah graf tampak kusut (*spaghetti*), digunakan **ELK.js** dengan algoritma *Layered (Sugiyama)*:

```typescript
import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();

export async function layoutDfgGraph(nodes: Node[], edges: Edge[]) {
  const elkGraph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.layered.spacing.nodeNodeBetweenLayers': '100',
      'elk.spacing.nodeNode': '60',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.edgeRouting': 'SPLINES',
    },
    children: nodes.map(n => ({
      id: n.id,
      width: 220,
      height: 70,
    })),
    edges: edges.map(e => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    })),
  };

  const layout = await elk.layout(elkGraph);
  return {
    nodes: nodes.map(n => {
      const nodePos = layout.children?.find(c => c.id === n.id);
      return {
        ...n,
        position: { x: nodePos?.x || 0, y: nodePos?.y || 0 },
      };
    }),
    edges,
  };
}
```

---

## 5. Saluran IPC Tauri Commands (Tauri v2)

Tauri mengekspos fungsi native Rust ke JavaScript via modul `@tauri-apps/api/core` (`invoke`):

1. **`load_sample_dataset`**:
   * **Argumen:**
     ```typescript
     {
       activityPct: number;    // 0.0 - 1.0
       pathPct: number;        // 0.0 - 1.0
       selectedVariant: number | null; // null jika semua varian
     }
     ```
   * **Return:** `Promise<ProcessModelResult>`

2. **`parse_and_compute_dfg`**:
   * **Argumen:**
     ```typescript
     {
       csvContent: string;
       caseCol: string;
       activityCol: string;
       timeCol: string;
       activityPct: number;    // 0.0 - 1.0
       pathPct: number;        // 0.0 - 1.0
       selectedVariant: number | null;
     }
     ```
   * **Return:** `Promise<ProcessModelResult>`

---

## 6. Frontend Component Architecture & Inter-Worker Contracts (Langkah 4)

Untuk memungkinkan pengerjaan paralel oleh beberapa *sub-agent / coding workers* tanpa race condition atau konflik merge, arsitektur frontend dibagi menjadi 4 paket modular yang terisolasi:

```
src/
├── types/
│   └── processMining.ts        [Paket 1: Single Source of Truth Types]
├── services/
│   └── tauriApi.ts             [Paket 1: IPC Service Layer]
├── utils/
│   └── elkLayout.ts            [Paket 2: ELK Auto-layout Converter]
├── components/
│   ├── CustomActivityNode.tsx  [Paket 2: React Flow Custom Node]
│   ├── CustomTransitionEdge.tsx[Paket 2: React Flow Custom Edge]
│   ├── HeaderBar.tsx           [Paket 3: Summary & Dataset Controls]
│   ├── ControlToolbar.tsx      [Paket 3: Dual Sliders & Mode Toggles]
│   ├── VariantSidebar.tsx      [Paket 3: Process Variant Explorer]
│   └── UploadModal.tsx         [Paket 3: CSV & Column Mapping Wizard]
└── App.tsx                     [Paket 4: State Coordinator & Canvas]
```

### 6.1 Kontrak Paket 1: Types & IPC Service (`src/types/processMining.ts` & `src/services/tauriApi.ts`)
* **Tanggung Jawab:** Menyediakan definisi antarmuka TypeScript lengkap yang cocok 100% dengan serialisasi serde JSON dari Rust, serta membungkus pemanggilan `invoke` Tauri.
* **Tipe Data Kunci:**
  ```typescript
  export interface DfgNode {
    id: string;
    label: string;
    absolute_frequency: number;
    case_frequency: number;
    is_start: bool;
    is_end: bool;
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
  ```

### 6.2 Kontrak Paket 2: Visual Canvas & Layout Engine
* **File:** `src/utils/elkLayout.ts`, `src/components/CustomActivityNode.tsx`, `src/components/CustomTransitionEdge.tsx`
* **Input Props CustomNode:**
  ```typescript
  export interface ActivityNodeData {
    label: string;
    absoluteFrequency: number;
    caseFrequency: number;
    isStart: boolean;
    isEnd: boolean;
    isHighlighted: boolean;
    maxFrequency: number;
  }
  ```
* **Input Props CustomEdge:**
  ```typescript
  export interface TransitionEdgeData {
    frequency: number;
    meanDuration: string;
    medianDuration: string;
    meanDurationSeconds: number;
    medianDurationSeconds: number;
    metricMode: MetricMode;
    durationMetric: DurationMetric;
    maxFrequency: number;
    maxDurationSeconds: number;
    isHighlighted: boolean;
  }
  ```
* **Layout Function Contract:**
  `export async function calculateElkLayout(nodes: DfgNode[], edges: DfgEdge[], highlightVariantActivities?: string[]): Promise<{ nodes: Node[]; edges: Edge[] }>`

### 6.3 Kontrak Paket 3: UI Controls & Variant Explorer Panels
* **File:** `src/components/ControlToolbar.tsx`, `src/components/VariantSidebar.tsx`, `src/components/HeaderBar.tsx`, `src/components/UploadModal.tsx`
* **Props ControlToolbar:**
  ```typescript
  interface ControlToolbarProps {
    activityPct: number;
    pathPct: number;
    metricMode: MetricMode;
    durationMetric: DurationMetric;
    onActivityPctChange: (val: number) => void;
    onPathPctChange: (val: number) => void;
    onMetricModeToggle: (mode: MetricMode) => void;
    onDurationMetricToggle: (metric: DurationMetric) => void;
    onFitView: () => void;
  }
  ```
* **Props VariantSidebar:**
  ```typescript
  interface VariantSidebarProps {
    variants: TraceVariant[];
    selectedVariantId: number | null;
    onSelectVariant: (variantId: number | null) => void;
    isOpen: boolean;
    onToggle: () => void;
  }
  ```

### 6.4 Kontrak Paket 4: App Integration (`src/App.tsx`)
* Menghubungkan state:
  * `model: ProcessModelResult | null`
  * `activityPct: number` (default: 1.0)
  * `pathPct: number` (default: 1.0)
  * `selectedVariantId: number | null` (default: null)
  * `metricMode: 'frequency' | 'performance'` (default: 'frequency')
  * `durationMetric: 'median' | 'mean'` (default: 'median')
* Menangani pemanggilan ulang `tauriApi.loadSampleDataset` atau `tauriApi.parseAndComputeDfg` ketika slider atau varian berubah dengan *debouncing* (300ms) untuk performa mulus.

