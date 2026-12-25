---
title: Product Requirements Document (PRD) - Process Mining Desktop Studio
type: prd
version: 1.0.0
status: in-progress
author: Antigravity AI & FSOS
created: 2026-10-30
tags:
  - prd
  - process-mining
  - tauri
  - rust
  - react
  - desktop-app
---

# 📋 Product Requirements Document (PRD)
## Process Mining Desktop Studio

> [!NOTE]
> Dokumen ini dirancang untuk kompatibilitas penuh dengan **Obsidian** (mendukung frontmatter YAML, internal wikilinks `[[...]]`, alert callouts, dan tabel komprehensif).

---

## 1. Executive Summary & Visi Produk

### 1.1 Visi Produk
**Process Mining Desktop Studio** adalah aplikasi desktop modern, portabel, dan berperforma tinggi berbasis **Tauri (Rust) + React Flow** yang dirancang untuk menganalisis, memvisualisasikan, dan mendeteksi inefisiensi (bottleneck) dalam proses bisnis dari rekaman data operasional (*event log*).

Aplikasi ini menyajikan alternatif lokal yang ringan dan tangguh terhadap platform enterprise berbasis cloud yang mahal (seperti Celonis, UiPath Process Mining, Disco), tanpa memerlukan ketergantungan rumit pada Python runtime atau server database terpisah.

### 1.2 Masalah yang Diselesaikan (Problem Statement)
1. **Kompleksitas Setup Alat Open-Source:** Mayoritas pustaka process mining open-source (seperti PM4Py/bupaR) memerlukan lingkungan pemrograman Python/R, Jupyter Notebook, atau CLI yang menyulitkan analis bisnis.
2. **Ketergantungan Infrastruktur yang Berat:** Solusi berbasis web enterprise membutuhkan database OLAP terdistribusi dan server cloud mahal hanya untuk sekadar menganalisis beberapa ribu hingga ratusan ribu baris log audit.
3. **Privasi & Keamanan Data Operasional:** Event log internal (transaksi perbankan, klaim asuransi, tiket IT, log ERP SAP) sering kali sensitif dan dilarang untuk diunggah ke cloud publik pihak ketiga. Aplikasi desktop lokal mandiri (*offline-first*) menjamin 100% kepatuhan privasi data.

---

## 2. Target Pengguna & Persona

| Persona | Peran | Kebutuhan Utama |
| :--- | :--- | :--- |
| **Business Process Analyst** | Analis Operasional & Efisiensi | Menemukan jalur proses nyata (*as-is process*), membandingkan *happy path* dengan anomali, dan mengukur deviasi varian. |
| **Operations Manager** | Pimpinan Operasional / Tim Lead | Mengetahui di mana letak antrean kerja (*bottlenecks*), tahapan apa yang memakan waktu paling lama, serta aktivitas yang sering mengalami pengerjaan ulang (*rework loops*). |
| **IT Auditor & Compliance Officer** | Auditor Sistem & Kepatuhan | Memverifikasi apakah transaksi melewati jalur otorisasi resmi atau terdapat *bypass* proses yang menyalahi SOP. |

---

## 3. Cakupan Fitur & Spesifikasi Fungsional (MVP)

### 3.1 Modul 1: Data Ingestion & Smart Column Mapping
Aplikasi harus mampu membaca file rekaman log dalam format tabular dan memetakannya ke dalam skema standar process mining.

* **Format yang Didukung:** File CSV (dan TSV) dengan deteksi delimiter otomatis (koma `,`, titik koma `;`, tab `\t`).
* **Wizard Pemetaan Kolom Fleksibel:** Pengguna dapat memilih kolom dari CSV:
  * **Case ID (Wajib):** Pengidentifikasi unik untuk setiap siklus proses (misal: `case_id`, `order_no`, `ticket_id`, `application_id`).
  * **Activity (Wajib):** Nama langkah atau tugas bisnis yang dilakukan (misal: `activity`, `event_name`, `status`).
  * **Timestamp (Wajib):** Waktu pencatatan event (didukung format ISO 8601, `YYYY-MM-DD HH:MM:SS`, `DD/MM/YYYY HH:mm`, dll).
  * **Resource (Opsional):** Pelaku atau sistem yang mengeksekusi aktivitas (misal: `agent_name`, `department`, `system_id`).
  * **Attribute / Amount (Opsional):** Nilai numerik transaksi untuk analisis finansial.
* **Instant Sample Loader:** Satu klik untuk memuat dataset bawaan `loan_application.csv` tanpa perlu file manual.

### 3.2 Modul 2: Directly-Follows Graph (DFG) Core Engine
Engine berbasis Rust yang menghitung keterhubungan langsung antar-aktivitas dari event log yang telah diurutkan berdasarkan `(case_id, timestamp)`.

* **Spesifikasi Algoritma DFG:**
  * Diberikan sebuah trace $T = \langle a_1, a_2, \dots, a_n \rangle$, pasangan berurutan $(a_i, a_{i+1})$ didefinisikan sebagai *Directly-Follows Relation* $a_i \to a_{i+1}$.
  * **Node Metrics:**
    * `absolute_frequency`: Total kemunculan aktivitas di seluruh event log.
    * `case_frequency`: Jumlah kasus unik yang setidaknya melewati aktivitas tersebut satu kali.
  * **Edge Metrics:**
    * `transition_frequency`: Berapa kali perpindahan langsung $a_i \to a_{i+1}$ terjadi.
    * `mean_duration_seconds`: Rata-rata waktu perpindahan:
      $$\text{Mean} = \frac{1}{N} \sum_{k=1}^N (t_{i+1}^{(k)} - t_i^{(k)})$$
    * `median_duration_seconds`: Nilai median waktu perpindahan (kebal terhadap pencilan/outlier ekstrem).

### 3.3 Modul 3: Visual Canvas & Auto-Layouting (React Flow + ELK.js)
Kanvas visual interaktif tempat graf proses dirender secara jelas.

* **Layout Otomatis Berbasis Hierarki (Sugiyama Layout via ELK.js):**
  * Node disusun mengalir dari atas ke bawah (Top-to-Bottom) atau kiri ke kanan (Left-to-Right).
  * Menangani siklus (*rework cycles*) secara elegan tanpa menyebabkan garis tumpang tindih.
* **Custom Interactive Nodes:**
  * Menampilkan nama aktivitas secara jelas.
  * Menampilkan lencana (badge) frekuensi kemunculan.
  * Menampilkan lencana indikator durasi jika dalam mode performa.
  * Titik awal (*Start Node*) dan titik akhir (*End Node*) ditandai dengan styling visual khusus.
* **Custom Interactive Edges:**
  * Ketebalan garis panah merefleksikan frekuensi (jalur gemuk = volume tinggi).
  * Warna garis panah pada mode performa merefleksikan durasi (Skala warna: Hijau $\to$ Oranye $\to$ Merah untuk bottleneck).
  * Label interaktif di tengah garis yang menampilkan angka metrik terpilih.

### 3.4 Modul 4: Kontrol Penyaringan & Simplifikasi Graf (Dual Sliders)
Mencegah tampilan graf menjadi diagram "spaghetti" ketika menghadapi ribuan jalur variasi:

* **Slider 1: Activity Threshold (0% - 100%):**
  * Mengatur persentase aktivitas paling sering yang dipertahankan di layar (menyingkirkan aktivitas langka yang tidak signifikan).
* **Slider 2: Paths / Transitions Threshold (0% - 100%):**
  * Mengatur persentase edge/jalur yang ditampilkan, mulai dari *100% Happy Path* murni hingga seluruh percabangan variasi minor.
* **Dual-Mode Switcher:**
  * **Frequency Mode:** Menampilkan volume kasus pada setiap node dan edge.
  * **Performance Mode:** Menampilkan durasi throughput (Mean / Median waktu tunggu antar-tahap).

### 3.5 Modul 5: Variant Explorer & Case Inspector
Panel samping untuk mengurai struktur variasi kasus:

* **Grouping Varian Proses:**
  * Setiap urutan aktivitas unik $V = \langle a_1, a_2, \dots, a_k \rangle$ dikelompokkan menjadi satu varian.
  * Varian diurutkan dari yang paling dominan (Varian #1 = biasanya *Happy Path* yang mencakup 30-60% kasus) hingga varian anomali (1 kasus per varian).
* **Fitur "Highlight on Canvas":**
  * Mengklik salah satu varian pada daftar akan secara instan menyorot (*highlight*) rute perjalanan varian tersebut pada kanvas graf dengan warna kontras (misal: Cyan/Emerald), meredupkan jalur lainnya.
* **Detail Kasus (Trace Inspector):**
  * Menampilkan daftar Case ID yang termasuk ke dalam varian tersebut beserta total *lead time* masing-masing kasus.

---

## 4. Arsitektur Teknis & Tech Stack

> Detail lengkap arsitektur dapat dibaca pada [[Architecture & Technical Design]].

```
┌─────────────────────────────────────────────────────────────┐
│                      DESKTOP WINDOW                         │
│                                                             │
│   ┌─────────────────────────────────────────────────────┐   │
│   │               React 19 + TypeScript                 │   │
│   │                                                     │   │
│   │  ┌───────────────────────┐  ┌────────────────────┐  │   │
│   │  │   React Flow Canvas   │  │  Variant Explorer  │  │   │
│   │  │   (Custom Nodes/Edges)│  │  & Metrics Panel   │  │   │
│   │  └───────────┬───────────┘  └────────────────────┘  │   │
│   │              │ (ELK.js Layouting)                   │   │
│   └──────────────┼──────────────────────────────────────┘   │
│                  │ IPC Channel (invoke / listen)            │
│   ┌──────────────┼──────────────────────────────────────┐   │
│   │              ▼                                      │   │
│   │         TAURI CORE (Rust Backend)                   │   │
│   │                                                     │   │
│   │  ┌───────────────────────┐  ┌────────────────────┐  │   │
│   │  │ CSV & Timestamp Parser│  │ DFG Matrix Engine  │  │   │
│   │  │ (csv + chrono crate)  │  │ (Mean/Median Rust) │  │   │
│   │  └───────────────────────┘  └────────────────────┘  │   │
│   │                                                     │   │
│   └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

* **Frontend:**
  * React 19, TypeScript, Vite
  * `@xyflow/react` (React Flow v12+)
  * `elkjs` (Eclipse Layout Kernel WebAssembly/JS)
  * `tailwindcss` v4 + `lucide-react`
* **Desktop Shell & Backend:**
  * **Tauri v2** (`src-tauri`)
  * Bahasa Backend: **Rust 1.90+**
  * Crates: `tauri`, `serde`, `serde_json`, `csv`, `chrono`
* **Distribusi:** File executable tunggal Windows (`.exe`) via `cargo tauri build`.

---

## 5. Non-Functional Requirements (NFR)

1. **Performa (Performance):**
   * Kalkulasi DFG dan varian untuk file log berukuran 100.000 event harus selesai dalam waktu kurang dari **1,5 detik** di mesin Rust.
   * Auto-layouting kanvas di frontend harus selesai dalam waktu kurang dari **500 ms** untuk graf dengan hingga 50 node.
2. **Kemandirian (Zero External Dependencies):**
   * Aplikasi tidak boleh memerlukan instalasi Python, runtime JVM, atau Docker di mesin pengguna.
   * Pengguna cukup mengunduh dan menjalankan file `.exe`.
3. **Efisiensi Memori (Memory Footprint):**
   * Penggunaan memori saat idle harus berada di bawah **80 MB RAM**.
   * Saat memproses log skala menengah, memori tidak boleh melebihi **250 MB RAM**.
4. **Keamanan & Privasi (Privacy-by-Design):**
   * 100% pemrosesan dilakukan secara offline (*on-device*). Tidak ada data event log yang dikirim ke jaringan luar.

---

## 6. Dataset Sampel: Proses Pengajuan Pinjaman

> Detail lengkap data sampel dapat dibaca pada [[Data Dictionary & Sample Dataset]].

Aplikasi dilengkapi sampel terintegrasi:
* **File:** `loan_application.csv`
* **Kasus:** 15 Kasus Pinjaman (`CASE-101` s/d `CASE-115`).
* **Karakteristik Kunci:**
  * Bottleneck terencana pada tahapan `Assess Loan Risk` $\to$ `Manager Approval` (rata-rata 3 hari).
  * Siklus rework pada `Request Additional Documents` $\to$ `Verify Identity & Documents`.
  * Multi-outcome: Pencairan dana (`Disburse Funds`), Penolakan (`Reject Loan`), dan Pembatalan Nasabah (`Cancel Application`).

---

## 7. Rencana Pengembangan (Roadmap)

```
[Phase 1: MVP] ◄ (Posisi Sekarang)
  ├── Setup Tauri + React Flow + Rust Toolchain (Selesai - Langkah 1 & 2)
  ├── Dataset Sampel Realistis (Selesai - Langkah 2)
  ├── Rust DFG & Variant Calculation Engine (Selesai - Langkah 3, 14 Tests Passed)
  ├── Interactive Visual Canvas dengan Dual Sliders (Langkah 4 - In Progress)
  └── Panel Variant Explorer dengan Fitur Highlight (Langkah 4 - In Progress)

[Phase 2: Advanced Analytics]
  ├── Visualisasi Animasi Pergerakan Token Kasus (Process Replay)
  ├── Analisis Beban Kerja Sumber Daya (Social Network / Handover Analysis)
  └── Filter Berdasarkan Atribut Dinamis (Nilai Pinjaman, Tanggal)

[Phase 3: Conformance & Enterprise Reporting]
  ├── Conformance Checking terhadap Model Referensi SOP
  ├── Ekspor Graf ke format BPMN 2.0 XML dan Gambar SVG/PNG
  └── Ekspor Laporan Audit Bottleneck ke format PDF / Markdown
```

---

## 8. Multi-Worker Parallel Execution & Inter-Agent Contracts

Untuk mempercepat pengerjaan tanpa risiko bentrok file (*race condition*), pengembangan Frontend (Langkah 4) dibagi menjadi 4 paket modular independen dengan batas kontrak yang ketat:

| Paket / Modul | File yang Dikelola | Input / Dependensi | Output / Kontrak |
| :--- | :--- | :--- | :--- |
| **Paket 1: IPC & Types** | `src/types/processMining.ts`, `src/services/tauriApi.ts` | Rust Serde schema di `src-tauri` | Tipe data `ProcessModelResult` & fungsi pemanggil IPC `invoke()` dengan fallback browser mode. |
| **Paket 2: Canvas & Layout** | `src/utils/elkLayout.ts`, `src/components/CustomActivityNode.tsx`, `src/components/CustomTransitionEdge.tsx` | Paket 1 (`DfgNode`, `DfgEdge`, `MetricMode`) | Custom React Flow Nodes/Edges & fungsi auto-layout Sugiyama ELK.js (`calculateElkLayout`). |
| **Paket 3: Panels & Controls** | `src/components/ControlToolbar.tsx`, `src/components/VariantSidebar.tsx`, `src/components/HeaderBar.tsx`, `src/components/UploadModal.tsx` | Paket 1 (`TraceVariant`, `ProcessMiningSummary`) | Komponen toolbar slider, filter panel varian, modal upload CSV, dan header metrik ringkasan. |
| **Paket 4: App Coordinator** | `src/App.tsx` | Paket 1, 2, dan 3 | Penggabungan state reaktif, rendering kanvas React Flow, dan debounced re-fetch saat slider digeser. |

> Kontrak antarmuka TypeScript lengkap didefinisikan secara mengikat di [[Architecture & Technical Design#6. Frontend Component Architecture & Inter-Worker Contracts]].

