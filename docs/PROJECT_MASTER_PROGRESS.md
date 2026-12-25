---
title: Kiln — Project Master Progress & Architecture Summary
tags:
  - master-summary
  - progress
  - process-mining
  - architecture
  - deployment
updated: 2026-12-25
status: active
---

# 📘 Kiln — Project Master Progress & Architecture Summary

Dokumen ini adalah rangkuman terpadu (*Single Source of Truth*) dari seluruh perkembangan proyek **Kiln — Process Mining Desktop Studio** sejak fase MVP (Iterasi 1) hingga kondisi repositori terkini, menggabungkan seluruh catatan dari PRD Iterasi 1–3, `PROJECT.md`, `Architecture & Technical Design.md`, `TEST_INFRA.md`, `TEST_READY.md`, `BACKLOG.md`, `CHANGELOG.md`, riwayat commit Git, serta analisis arsitektur deployment VPS & desktop build.

---

## 1. Ringkasan Eksekutif & Kondisi Terkini

- **Nama Produk:** Kiln — Process Mining Desktop Studio (`process-mining-prototype` / crate `process-mining` v`0.1.0`)
- **Repositori:** `https://github.com/Akasora13/process-mining-desktop-studio`
- **Lisensi:** MIT (`LICENSE`)
- **Arsitektur Inti:** Aplikasi desktop **Tauri v2** (`2.12.5`) berbasis **Rust `1.90+`** (Edition 2024) + **Embedded DuckDB `1.2`** (`bundled`) untuk pemrosesan native offline, dengan frontend **React `19.3.1` + TypeScript `~7.0.2` + Vite `8.3.5` + `@xyflow/react` `12.12.0` + `elkjs` `0.12.1` + Tailwind CSS `4.3.3`**.
- **Dual Execution Mode:** Melalui [src/services/tauriApi.ts](../src/services/tauriApi.ts), aplikasi otomatis mendeteksi runtime Tauri (`isTauriEnvironment()`). Jika dijalankan di desktop (`.exe`), seluruh kalkulasi diproses native di Rust/DuckDB; jika di-build sebagai web app (`npm run build`), aplikasi tetap berfungsi penuh menggunakan *browser TypeScript fallback engine* (`tauriApi.ts` + `conformanceEngine.ts` + `bpmnService.ts`).
- **Status Pengujian Terakhir (per `README.md`):** **1.128 automated tests**
  - `824` TypeScript Master E2E & Feature tests (`tests/runner.ts`)
  - `169` Conformance E2E & Adversarial tests (`tests/conformance/runner.ts`)
  - `135` Native Rust tests (`cargo test --manifest-path src-tauri/Cargo.toml`)
  - Benchmark DuckDB 100k-event (`tests/benchmarks/benchmark_duckdb_scaling.ts`)

---

## 2. Kronologi Progress & Fitur yang Sudah Selesai

### 🟢 Fase 1 — MVP & Fondasi Core Engine (Iterasi 1)
*Sumber historis: [PRD - Process Mining Desktop Studio.md](./archive/PRD%20-%20Process%20Mining%20Desktop%20Studio.md), [Architecture & Technical Design.md](./Architecture%20%26%20Technical%20Design.md)*

- **Event Log Parser Tangguh (`src-tauri/src/process_mining.rs`):** Auto-deteksi multi-delimiter (koma `,`, titik koma `;`, tab `\t`, pipe `|`), penghapusan UTF-8 BOM, skip baris kosong awal, serta parsing timestamp fleksibel (ISO 8601, RFC 3339, 12h AM/PM, Unix epoch, dot dates).
- **Directly-Follows Graph (DFG) & Bottleneck Matrix:**
  - Pengelompokan trace per `case_id` dan pengurutan kronologis.
  - Prioritas metrik **Median Duration** di atas Mean Duration agar tahan terhadap lonjakan outlier akhir pekan/jam non-kerja.
- **Visualisasi Interaktif & Auto-Layout:**
  - Kanvas React Flow (`@xyflow/react`) dengan layout hierarkis Sugiyama via `elkjs` (aliran atas-ke-bawah).
  - Dual threshold sliders (`Activity %` dan `Path %`) dengan sanitasi `NaN`/`±Inf` (fallback `1.0`).
  - Variant Explorer untuk clustering dan highlighting rute varian pada kanvas.
- **Dataset Bawaan:** `loan_application.csv` (15 kasus, `CASE-101` s/d `CASE-115`, dengan bottleneck terencana pada `Assess Loan Risk -> Manager Approval`) dan `pizza_orders.csv`.

---

### 🟢 Fase 2 — Studio Analytics, Simulasi 60 FPS & Persistensi (Iterasi 2 v2.0–v2.3)
*Sumber historis: [PRD - Iteration 2.md](./archive/PRD%20-%20Iteration%202.md), [PROJECT.md](./archive/PROJECT.md)*

- **Decoupled Onboarding Hub (`OnboardingHub.tsx`):** Layar awal mandiri dengan 3 jalur: Upload CSV, buka proyek `.pms`, atau jelajahi dataset sampel.
- **Persistensi Proyek `.pms` (`projectStorage.ts`):** Format JSON Schema `2.0.0` yang menyimpan dataset mentah, mapping kolom, filter aktif, posisi slider, dan mode tampilan.
- **Raw Event Log Viewer (`RawDataViewerModal.tsx`):** Penampil tabel data mentah dengan pencarian, sorting, dan paginasi (50 baris/halaman).
- **Simulasi Token Historis 60 FPS (`SimulationTimelineController.tsx`, `SimulationTokenOverlay.tsx`, `simulationEngine.ts`):**
  - Interpolasi partikel sepanjang kurva SVG (`pathElement.getPointAtLength`) secara sinkron dengan transformasi viewport.
  - **Dynamic Auto-Calibration:** Kecepatan dasar `1x` otomatis dikalibrasi agar 100% timeline $[T_{\min}, T_{\max}]$ selesai dalam ~45 detik, disertai multiplier kecepatan dan scrubber.
  - **Canvas Auto-Lock:** Mengunci pan, zoom, dan drag node selama simulasi berjalan agar tidak merusak keselarasan partikel SVG.
- **Multi-Dimensional Case Slicing (`FilterCriteria`):** Filter berdasarkan Case ID, mandatory/excluded activities (`CONTAINS`/`EXCLUDES`), start/end endpoints, rentang tanggal, throughput, serta 1-click *Filter Cases* langsung dari elemen node/edge.
- **Dominant Backbone & Anti-Spaghetti Canvas UX:**
  - Invarian **0% Path Island-Free**: tidak ada node terisolasi pada slider 0%, dan *majority rework cycles* (>50% outbound) tetap dipertahankan.
  - Penyusutan ukuran node menjadi kartu ringkas `~170x48px`, `MarkerType.ArrowClosed` proporsional, badge `START` (emerald) & `END` (purple), penamaan metrik `Frequency` vs `Time`, serta penghapusan MiniMap.
  - **Dual-Level Inspector:** `FloatingInspectorPopover.tsx` untuk klik instan + `StudioHubSidebar.tsx` yang dapat diubah lebarnya (`useResizableWidth.ts`, 320px–720px).
  - **Multi-Resource Ingestion & Dynamic Attributes:** Pemecahan multi-kolom/multi-delimiter resource dan propagasi atribut kasus.

---

### 🟢 Fase 3 — Conformance Checking Studio, BPMN 2.0 & Governance (Iterasi 3)
*Sumber historis: [PRD - Iteration 3 Conformance Checking.md](./archive/PRD%20-%20Iteration%203%20Conformance%20Checking.md), [TEST_INFRA.md](./archive/TEST_INFRA.md), [TEST_READY.md](./archive/TEST_READY.md), [BACKLOG.md](./backlog/BACKLOG.md), [CHANGELOG.md](../CHANGELOG.md)*

- **Dedicated Conformance Audit Studio (`ConformanceStudio.tsx`):** Pemisahan tampilan antara `[Process Discovery]` dan `[Conformance Audit]` di `HeaderBar.tsx`.
- **9 Tipe Aturan Deklaratif & Multi-Attribute Conditional Rules:**
  - Awal (5): `directly_follows`, `eventually_follows`, `mandatory`, `forbidden`, `sla_max_duration`.
  - Lanjutan (4): `max_repetitions`, `max_activity_occurrences`, `max_transition_repeats`, `forbidden_transition`.
  - **Scoped Assertions:** 7 operator atribut kasus (`equals`, `not_equals`, `greater_than`, `greater_than_or_equal`, `less_than`, `less_than_or_equal`, `contains`) untuk mencegah *vacuous truth*.
  - **Non-Blocking Contradiction Validator (`ruleValidator.ts`):** Deteksi aturan kontradiktif dengan banner peringatan tanpa memblokir eksekusi audit.
- **Native Rust BPMN 2.0 & Petri Net Token Replay (`src-tauri/src/bpmn.rs`, `src/services/bpmnService.ts`):**
  - Parser BPMN 2.0 XML via `quick-xml 0.37`, mendukung parallel gateways (`AND-split/join`), exclusive gateways (`XOR-split/join`), dan uncontrolled XOR multi-edge transitions untuk rework loops (`dc71fc9`).
  - Implementasi Rozinat & van der Aalst Token Replay ($p, c, m, r$) dengan **Parallelism Invariance** teruji pada permutasi paralel ($3!, 4!, 5!$).
  - Sampel bawaan: `src-tauri/sample_data/loan_application_model.bpmn`.
- **3-Way Unified Baseline & HITL Synthesis (`ZeroBaselineCleanSlate.tsx`):**
  - Tiga pilar onboarding seimbang: (1) SOP Declarative Rules + 4 preset industri, (2) Golden Variant 1-click preview (`VariantFlowPreviewModal.tsx`), (3) BPMN 2.0 XML Drag-and-Drop.
  - **HITL Baseline Synthesis:** Sintesis graf acuan dari cohort kasus patuh + ekspor kembali ke BPMN 2.0 XML.
- **Forensic Governance & Executive Reporting:**
  - **Visual Overview & Ranked Problem Tracker:** Donut chart kepatuhan, bar kategori deviasi, serta ranking masalah berbasis *Composite Impact Score* + ekspor CSV.
  - **Contextual Auto-Whitelist & Curator (`WhitelistCuratorModal.tsx`):** 1-click pengecualian kasus patuh dengan optimistic UI, re-audit instan, dan `[Undo]` toast (`5fbc071`).
  - **Baseline Version History (`VersionCommitModal.tsx`, `VersionHistoryPopover.tsx`):** Commit snapshot versi model dan 1-click rollback.
  - **Automated Vector PDF Report (`AuditReportModal.tsx`):** Laporan audit A4 portrait via `@media print` CSS tanpa bloat library eksternal.
- **UX & Branding Polishing:**
  - **Temporal Executive Infographics (`temporalAnalytics.ts`):** Menggantikan tab `[KPI]` statis dengan grafik SVG distribusi cycle time, pareto wait time, dan rework ranking.
  - **Edge Label Collision Avoidance (`elkLayout.ts`, `CustomTransitionEdge.tsx`):** Deteksi jarak Euclidean ($d < 36\text{px}$) dan pergeseran parameter kurva Bezier ($t = 0.38$ vs $t = 0.62$).
  - **Strict Node Position Preservation:** `manualNodePositionsRef` menjaga posisi node yang digeser manual user.
  - **Rebranding Resmi "Kiln" (`389b7fa`):** Logo, mark, banner, favicon, desktop icons, serta tema adaptif Light (*Porcelain*) / Dark (*Obsidian Slate*) dan kursor presisi tinggi.

---

### 🟢 Fase 4 — Embedded DuckDB 1.2, Raw Data Forensics & Model Editor Segregation (Nov–Des 2026)
*Sumber: Commit `dc71fc9`, `67fa771`, `05c7b89`, `5ef4c8a` & [CHANGELOG.md](../CHANGELOG.md)*

- **Embedded DuckDB 1.2 Engine (`src-tauri/src/duckdb_engine.rs` — Commit `dc71fc9`):**
  - Zero-IPC ingestion via `read_csv_auto`, session cache `Mutex<DuckDbEngine>`, kalkulasi transisi via SQL windowing `LEAD(activity) OVER (PARTITION BY case_id ORDER BY timestamp ASC)`.
  - **Server-Side Paginated Raw Data & Multi-Column Filter Matrix:** Query `LIMIT 50 OFFSET n`, filter konjungtif *AND* per kolom + parameterisasi SQL `?` (anti-SQL injection), ekspor CSV terfilter, dan 1-click `View Raw Data` drill-down dari Conformance Studio.
  - **Actionable CSV Diagnostics:** Pelacakan baris & kolom error secara dinamis beserta rekomendasi perbaikan.
  - **`.pms` Schema `2.1.0` Dual-Mode:** Dataset `< 25 MB` disimpan *embedded*, sedangkan `>= 25 MB` disimpan sebagai referensi path (`external_path`).
  - **Benchmark Skala 100k Event:** Throughput ~494.713 – 517.841 events/detik, latensi paginasi ~3,27 – 3,74 ms, konsumsi memori React 5,13 – 16,39 MB.
- **Strict Model Editor Segregation & Split-Pane Ergonomics (F36 & F37 — Commit `67fa771`):**
  - **Audit View vs Model Editor:** Mode `Audit View` bersifat *read-only* murni; seluruh tombol mutasi (penambahan node/edge, edit rule) hanya aktif di `Model Editor`. *(Catatan: Item `#19` pada `BACKLOG.md` telah selesai diimplementasikan di sini.)*
  - **Dual-Perspective Case Verdicts:** Memisahkan status rute topologi graf (`Alternative Route`) vs kepatuhan aturan bisnis (`SOP Compliant` / `SOP Violation`) agar auditor tidak salah menafsirkan deviasi graf.
  - **Split-Pane Workspace & No-Fade Drawers:** Drawer Conformance (`Model Alignment Diagnostics`, `Case Audit Roster`, `SOP Declarative Rules`) dan `RuleBuilderDrawer` menggunakan flex split-pane tanpa overlay blur/fade pada kanvas.
  - **Local Draft Adoption & HUD Improvements:** Responsive wrapping top HUD, centered Model Editor dock, `Save & Re-Audit` tetap mempertahankan mode editor, tombol `+ Add` pada aktivitas `CASE EXTRA` melakukan promosi node lokal tanpa auto-wiring prematur, dan pembersihan overlay sementara saat save.
- **Discovery Edge KPI Layering Fix (Commit `5ef4c8a`):**
  - Memperbaiki layering badge KPI pada edge di mode Discovery (`CustomTransitionEdge.tsx`, `index.css`) agar selalu tampil di atas SVG strokes dan pill yang diredupkan tetap opaque.

---

## 3. Sinkronisasi Status Backlog Aktif

> **Pembaruan Status Penting:** Dalam [docs/backlog/BACKLOG.md](./backlog/BACKLOG.md) (terakhir diedit `2026-11-25`), item **#19** (*Strict Model Editor Segregation & Dual-Perspective Conformance UI*) masih tercatat di daftar P0. Per commit `67fa771` (`2026-12-02`), item **#19 sudah SELESAI & terverifikasi** (`F36` & `F37`).

Ringkasan backlog yang **masih tersisa** untuk pengembangan berikutnya:
- **🔴 P0 (Blocker Komersial / Rilis Mandiri):**
  - `#20` Native File Picker (`tauri-plugin-dialog`) & True Zero-IPC DuckDB-to-Rust Conformance Pipeline (agar file >25 MB tidak masuk RAM JS lewat `<input type="file">`).
  - `#21` Commercial Licensing Strategy & Offline License Key Activation (pemisahan lisensi/tier).
  - `#22` Windows Code Signing, Hardened CSP (`tauri.conf.json`), Installer & Auto-Updater (`1.0.0`).
- **🟠 P1 (High Value / Target v1.0–v1.1):**
  - `#23` Multi-Format Ingestion: Excel (`.xlsx` via `calamine`), IEEE `.xes`, & `.parquet` (via DuckDB).
  - `#24` High-Resolution Discovery Canvas & Metric Export (`PNG`, `SVG`, `BPMN`, `.xlsx`).
  - `#14` "One-Click Conclusion" (Automated Process Anomaly & Friction Scanner).
  - `#4` Advanced Organizational Mining & Resource Handover Network (SNA).
  - `#25` Working Calendar & Business Hours SLA Calculation.
- **🟡 P2 (Growth & Retention):**
  - `#26` Period / Cohort Comparison (Before-vs-After Benchmarking).
  - `#27` Root Cause Analysis (RCA) & Automated Attribute Correlation.
  - `#12` Custom Analytics Dashboard & Modular View Builder.
  - `#28` Frontend Monolith Modularization (`ConformanceStudio.tsx`, `StudioHubSidebar.tsx`, `tauriApi.ts`, `App.tsx`) & Commercial Localization (`EN/ID`).
- **🔵 P3 (Long-Term):**
  - `#13` Dual Distribution Architecture: Desktop Standalone (Tauri v2) + Enterprise Server/Web Edition (Rust headless API).

---

## 4. Arsitektur Hosting VPS, Estimasi Memori & Build `.exe`

Ringkasan teknis dari analisis kesiapan deployment repo saat ini:

### A. Hosting di VPS sebagai Web App (Paling Hemat)
- **Mekanisme:** Clone repo → `npm ci` → `npm run build` → serve folder `dist/` melalui Nginx/Caddy.
- **Runtime:** Di browser, [src/services/tauriApi.ts](../src/services/tauriApi.ts) otomatis beralih ke *in-browser TypeScript fallback engine* (tanpa butuh backend Rust/Tauri di VPS).
- **Kebutuhan VPS:** Node.js `^20.19.0 || >=22.12.0` untuk build. Karena [vite.config.ts](../vite.config.ts) memakai base root `/`, host di root domain/subdomain (atau set `base` jika ditaruh di subpath).
- **Estimasi Memori untuk Dataset Simpel (1.000–2.000 Log):**
  - Ukuran mentah CSV hanya **~100–500 KB**; di memori struktur data/graf/ELK hanya **~2–15 MB**.
  - **RAM di VPS (Nginx/Caddy):** hanya **~10–30 MB** (+ OS Linux ~100–200 MB), karena komputasi berjalan di browser klien. **VPS 512 MB** sudah mencukupi.
  - Jika menjalankan mode GUI Tauri lengkap via VNC/Xvfb di VPS Linux, total RAM VPS (OS + WebView + Rust/DuckDB) berkisar **~450–900 MB** (disarankan minimal **VPS 1–2 GB**).

### B. Build Ulang Aplikasi Desktop Windows (`.exe`)
- Binary `.exe` sengaja tidak disimpan di Git (`.gitignore`), namun selalu dapat dibuat ulang kapan saja dari source code di mesin Windows (atau GitHub Actions `windows-latest`) dengan:
  ```bash
  npm install
  npm run tauri build
  ```
- Prasyarat Windows: Node.js `v20.19.0+`/`v22.12.0+`, Rust `1.90+`, serta Visual Studio C++ Build Tools (karena crate `duckdb` memakai fitur `bundled`).
- Output berada di `src-tauri/target/release/` (`Kiln.exe`) dan installer di `src-tauri/target/release/bundle/`.

---

## 5. Peta Dokumentasi Repositori

| Lokasi | Status | Keterangan |
| :--- | :--- | :--- |
| [README.md](../README.md) | Aktif | Gambaran utama produk, fitur, dan perintah testing/build. |
| [CHANGELOG.md](../CHANGELOG.md) | Aktif | Catatan perubahan tiap milestone & commit rilis. |
| [docs/PROJECT_MASTER_PROGRESS.md](./PROJECT_MASTER_PROGRESS.md) | **Aktif (Master)** | Rangkuman menyeluruh seluruh progress, sinkronisasi backlog, & catatan VPS/`.exe`. |
| [docs/Index.md](./Index.md) | Aktif | Gerbang navigasi dokumentasi (`docs/` & `docs/archive/`). |
| [docs/backlog/BACKLOG.md](./backlog/BACKLOG.md) | Aktif | Daftar fitur selesai & backlog prioritas P0–P3. |
| [docs/Architecture & Technical Design.md](./Architecture%20%26%20Technical%20Design.md) | Aktif (Fondasi) | Desain teknis awal Rust/IPC/ELK Iterasi 1. |
| [docs/Data Dictionary & Sample Dataset.md](./Data%20Dictionary%20%26%20Sample%20Dataset.md) | Aktif | Kamus kolom & skenario dataset sampel `loan_application.csv`. |
| `docs/archive/` | Arsip Historis | PRD Iterasi 1–3, `PROJECT.md`, `TEST_INFRA.md`, dan `TEST_READY.md` yang sudah selesai/tergantikan. |
