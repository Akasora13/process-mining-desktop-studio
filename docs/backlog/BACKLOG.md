---
title: Process Mining Studio - Feature Backlog
tags:
  - backlog
  - roadmap
  - process-mining
created: 2026-11-07
updated: 2026-11-25
status: active
---

# 📋 Product & Technical Backlog

Dokumen ini mencatat seluruh fitur lanjutan, pertimbangan teknis tingkat lanjut, dan ide pengembangan yang disepakati untuk ditunda (*held / deferred*) atau yang telah selesai dikerjakan dalam milestone pengembangan Kiln Studio.

---

## 🚀 Fitur yang Telah Selesai Diimplementasikan & Lulus Verifikasi (Completed)

### ✅ 1. Multi-Attribute Conditional Rules & Scoped Assertions (Vacuous Truth Prevention)
* **Status:** `COMPLETED & VERIFIED` (Feature 25, Tier 1 Milestone Test Suite).
* **Hasil:** 
  - Dukungan 7 operator pembanding atribut kasus (`equals`, `not_equals`, `greater_than`, `greater_than_or_equal`, `less_than`, `less_than_or_equal`, `contains`).
  - Kasus *out-of-scope* otomatis dikeluarkan dari penyebut aturan kepatuhan (*denominator scoping*), mencegah lolos semu (*vacuous truth*).
  - Kontrol deklaratif diintegrasikan pada `RuleBuilderDrawer.tsx` dengan auto-suggestion atribut dinamis.

### ✅ 5. Automated PDF Audit Report Generation
* **Status:** `COMPLETED & VERIFIED` (Feature 25, Tier 1 Milestone Test Suite).
* **Hasil:**
  - Modal dokumen laporan audit resmi korporat berstandar A4 portrait (`AuditReportModal.tsx`) dengan branding resmi Kiln, Executive KPI Matrix, tabel evaluasi aturan, dan daftar deviasi kasus kritis.
  - Menggunakan engine native `@media print` CSS beresolusi vektor kristal tajam tanpa menambahkan dependensi pihak ketiga 500KB+.
  - Tombol *"Export PDF Report"* aktif pada toolbar Conformance Studio.

### ✅ 6. Edge Metric Label Collision & Overlap on Intersecting Paths
* **Status:** `COMPLETED & VERIFIED` (Feature 25, Tier 1 Milestone Test Suite).
* **Hasil:**
  - Algoritma deteksi tabrakan jarak Euclidean ($d < 36\text{px}$) pada `elkLayout.ts`.
  - Interpolasi dinamis parameter $t$ kurva kubik Bezier ($t = 0.38$ vs $t = 0.62$) pada `CustomTransitionEdge.tsx`, mengeliminasi penumpukan badge metrik saat jalur bersilangan.
  - Latar knockout solid (`bg-white dark:bg-slate-950`) mencegah garis kurva menembus teks badge.

### ✅ 8. Executive Process Summary & Temporal Infographics Dashboard
* **Status:** `COMPLETED & VERIFIED` (Feature 25, Tier 1 Milestone Test Suite).
* **Hasil:**
  - Mesin analitik in-memory performa tinggi ($< 2\text{ms}$) pada `temporalAnalytics.ts` untuk volume bucketing, distribusi cycle time, pareto waktu tunggu, dan ranking perulangan rework.
  - Tab `[KPI]` pada `StudioHubSidebar.tsx` digantikan oleh panel infografis eksekutif SVG interaktif yang adaptif terhadap Dark Mode (*Obsidian Slate*) dan Light Mode (*Porcelain*).

### ✅ 9. UI/UX Canvas: Kursor Node Bersih, Preservasi Mutlak Posisi Node, & Tombol Reset Layout Viewport
* **Status:** `COMPLETED & VERIFIED` (Feature 25, Tier 1 Milestone Test Suite).
* **Hasil:**
  - Preservasi posisi manual mutlak (`manualNodePositionsRef` di `App.tsx` + `onNodeDragStop`) yang bertahan terhadap klik elemen lain, perpindahan tab, dan perubahan metrik.
  - Decoupling status seleksi dari re-kalkulasi layout ELK.
  - Kursor node di `index.css` dinormalkan ke kursor *move* 4-arah tanpa animasi mencubit fist.
  - Aksi *"Reset Layout"* terpasang pada dropdown Viewport Controls di `ControlToolbar.tsx`.

### ✅ 10. Rebranding Proyek: Penamaan Baru (Kiln) & Identitas Logo Resmi
* **Status:** `COMPLETED & MERGED` (Commit `389b7fa`).
* **Hasil:**
  - Identitas resmi **Kiln** terpasang menyeluruh di seluruh aplikasi: logo, mark, hero banner, favicon web multi-ukuran, dan icon desktop native Tauri (`.ico`, `.png` 32x32 s/d 512x512).
  - Konfigurasi `tauri.conf.json`, `HeaderBar.tsx`, `index.html`, dan `README.md` diperbarui.

### ✅ 3. Full BPMN 2.0 XML Ingestion & Petri Net Alignment Engine (Parallelism & Token Replay)
* **Status:** `COMPLETED & VERIFIED` (542 TypeScript E2E Tests, 120 Rust Cargo Tests).
* **Hasil:**
  - **Native Rust BPMN 2.0 Engine:** Menggunakan `quick-xml 0.37` (MIT) di `src-tauri/src/bpmn.rs` untuk parsing tasks, sequence flows, parallel gateways (AND-split/join), dan exclusive gateways (XOR-split/join) menjadi WorkFlow Petri Net.
  - **Rozinat & van der Aalst Token Replay:** Menghitung token $p, c, m, r$, *trace fitness*, dan *global fitness* $f = \frac{1}{2}(1 - m/c) + \frac{1}{2}(1 - r/p)$. Terbukti secara empiris memenuhi *parallelism invariance* ($3!, 4!, 5!$ interleaving varian menghasilkan $f = 100\%$ tanpa *false rework loop*).
  - **3-Way Unified Reference Model:** `ReferenceModelSelector.tsx` di Conformance Studio mendukung 3 sumber acuan terpadu: [Opsi A] Rule Builder, [Opsi B] Golden Variant 1-click, dan [Opsi C] BPMN 2.0 XML Ingestion.
  - **Visual Audit Feedback pada Canvas:**
    - Transisi deviasi yang melanggar model acuan otomatis dirender sebagai garis merah putus-putus (`#ef4444`, `strokeDasharray: '6 4'`) dengan badge peringatan `⚠️ Deviasi (N kasus)`.
    - Pasangan cabang paralel yang terverifikasi diberi badge `⚡ Parallel [AND]`.
    - Mengklik kasus pelanggar di Case Roster otomatis mengarahkan dan memperbesar (*zoom & focus*) viewport canvas ke edge deviasi terkait.
  - **Simulasi Multi-Partikel 60 FPS:** Partikel token pada `SimulationTokenOverlay.tsx` membelah dan meluncur secara serentak di cabang paralel.
  - **Model Sampel Bawaan:** File `loan_application_model.bpmn` disertakan pada `src-tauri/sample_data/`.

### ✅ 2. Phase 4: Human-in-the-Loop (HITL) Baseline Synthesis & Unified Conformance Studio
* **Status:** `COMPLETED & VERIFIED` (Feature 28, 617 TypeScript Tests, 46 Rust Unit Tests, Victory Confirmed).
* **Hasil:**
  - **Penyatuan Halaman (Fluid Fullscreen Canvas):** Menghapus sekat tab terpisah (`rules` vs `golden_variant` vs `bpmn`); kanvas graf acuan menjadi latar utama layar penuh dengan instrumen audit melayang (*floating toolbars & slide-over drawers*).
  - **Onboarding Modal (3 Starter Journeys):** `ConformanceOnboardingModal.tsx` menyajikan 3 pilihan awal: *Simple Rule-Based SOP*, *BPMN 2.0 XML Ingestion*, dan *Golden Variant Discovery*.
  - **HITL Baseline Synthesis from Rules:** Pengguna *Simple Rule-Based* tidak dipaksa memiliki graf di awal, namun disediakan tombol *"Sintesis Model Acuan dari Kasus Patuh"* (`synthesizeBaselineModelFromCompliantTraces`) yang mengekstrak alur dominan cohort patuh ke kanvas untuk disetujui (*Human-in-the-loop / ACC*) sebelum dikunci menjadi *official baseline*.
  - **Interactive Model Editor Mode:** Toggle mode `Audit View` vs `Model Editor` di `ReferenceModelCanvas.tsx` dengan floating toolbar untuk menambah node aktivitas, menghubungkan transisi, dan menghapus elemen dengan tombol *"Simpan & Re-Audit"*.
  - **Visual Rule Badges on Canvas:** Tipe aturan baru `max_repetitions` (maksimal perulangan aktivitas) di Rust dan TS fallback; node/edge menampilkan badge status (`🔁 Max Nx`, `⏱️ SLA ≤ Th`, `✓ Mandatory`, `🚫 Forbidden`) yang menyala merah saat terjadi pelanggaran dengan counter interaktif yang dapat diklik untuk memfilter *Case Roster*.
  - **Dual Unified KPI Strip:** Menampilkan skor *Model Alignment Fitness* (Petri Net Token Replay) dan *Rule Compliance Score* secara berdampingan, serta rasio *Strict Compliant Cases*.
  - **Persistensi & Ekspor:** Tersimpan utuh di file proyek `.pms` serta dukungan ekspor resmi ke format BPMN 2.0 XML (`exportGraphToBpmnXml`).

### ✅ 15. Conformance Studio Refinement & Forensic Governance Suite
* **Status:** `COMPLETED & VERIFIED` (Feature 29, 636 TypeScript Tests, 119 Rust Cargo Tests, Victory Confirmed).
* **Hasil:**
  - **Prune Token Replay dari Conformance:** Menghapus engine animasi token replay di `ReferenceModelCanvas.tsx` (~250 baris kode terpangkas), menjadikan kanvas ringan, responsif, dan fokus murni pada topologi alur acuan, garis deviasi merah putus-putus, serta visual rule badges (sekaligus mengeliminasi bug Item #7 secara tuntas).
  - **Balanced 3-Pillar Onboarding & Interactive Variant Preview:** `ConformanceOnboardingModal.tsx` dan `VariantFlowPreviewModal.tsx` memberikan bobot visual seimbang dan profesional (SOP Rules, Golden Variant, BPMN 2.0 Upload) dengan modal interaktif pratinjau alur langkah-demi-langkah varian sebelum dipilih (3x UX passes via `/impeccable`).
  - **Dual Granularity Contextual Rules:** Menghapus tombol hover `+ rules` pada node; `NodeRulePopover.tsx` untuk aturan entitas (*Mandatory*, *Forbidden*, *Max Occurrences*); `EdgeRulePopover.tsx` untuk aturan relasi (*SLA Duration*, *Max Transition/Self-Loop Repeats*, *Directly Follows*, *Forbidden Transition*).
  - **Smart Outward Self-Loop Arc & Side Handle Routing:** Edge rekursif $A \to A$ melengkung keluar secara visual di sisi luar node dengan panah arah tegas; penambahan handle samping kiri/kanan pada node untuk routing rework yang bersih.
  - **Anti-Duplicate Activity Guardrail:** Dropdown *Add Activity* pada Model Editor otomatis menyaring aktivitas yang sudah ada di kanvas untuk mencegah duplikasi node.
  - **Dynamic Resizable Sidebars across Kiln:** Reusable hook `useResizableWidth.ts` terintegrasi dengan handle drag horizontal berpresisi tinggi (`col-resize`) dan persistensi `localStorage` pada `StudioHubSidebar.tsx` dan `CaseAuditRoster.tsx`.
  - **Forensic Case Roster & Resource Attribution:** Menampilkan identitas aktor/departemen penanggung jawab (`👤 Resource / Role / Department`) pada daftar pelanggaran kasus.
  - **Curated Whitelist Floating Window:** `WhitelistCuratorModal.tsx` memungkinkan auditor meninjau, memfilter, menambahkan catatan alasan persetujuan (*approval note*), dan mencabut status whitelist tanpa merusak audit trail.
  - **Integrate to Baseline:** Aksi 1-klik untuk menyerap alur deviasi ke dalam model acuan aktif dan memicu re-alignment instan.
  - **Manual Baseline Version Check-in Modal:** `VersionCommitModal.tsx` dan `VersionHistoryPopover.tsx` menyediakan modal komit versi dengan deskripsi perubahan serta riwayat linimasa untuk *rollback* 1-klik.

### ✅ 16. Balanced In-Canvas Studio Welcome Hub & Clean Slate Redesign
* **Status:** `COMPLETED & VERIFIED` (Feature 30, 649 TypeScript Tests, 128 Rust Cargo Tests, Victory Confirmed).
* **Hasil:**
  - **In-Canvas Balanced 3-Pillar Layout:** Menggantikan tampilan lama yang bias ke *rule-based* dengan 3 kartu pilar sejajar yang seimbang dan berbobot setara:
    1. *Pillar 1 (SOP Declarative Rules):* 4 preset instan (*Banking Loan SOP*, *P2P 3-Way Match*, *Order-to-Delivery*, *Dataset Auto-Preset*) serta tombol pembuat aturan manual. Menjamin kompatibilitas penuh dengan memelihara callback `handleApplyBankingLoanSop`.
    2. *Pillar 2 (Golden Variant Baseline):* In-card selector untuk 3 varian teratas (#1, #2, #3) dengan visualisasi rute langkah demi langkah instan (`A ➔ B ➔ C ➔ D`), volume kasus, persentase ternormalisasi, dan tombol 1-klik *"Gunakan Acuan"*.
    3. *Pillar 3 (BPMN 2.0 Ingestion):* Area interaktif *drag-and-drop* dengan file picker (`.bpmn`, `.xml`), mitigasi event *child boundary containment* (`e.currentTarget.contains`), aksesibilitas keyboard ARIA, tombol muat sampel `loan_application_model.bpmn`, badge kapabilitas alur, dan propagasi error inline.
  - **Context-Aware Zero-Log State:** Menghadirkan banner ambient berwarna amber saat data log belum dimuat (`eventsCount === 0`) dengan tombol cepat `[📁 Import Custom CSV]` dan `[⚡ Muat Sampel Banking Loan]`.
  - **Pensiunkan Kode Usang:** Memangkas kode `ZeroBaselineCleanSlate.tsx` dari 841 baris monolitik menjadi ~350 baris bersih, berkinerja tinggi, dan adaptif terhadap Dark/Light mode sesuai standar `/impeccable`.

### ✅ 17. Conformance Overview Dashboard, Ranked Problem & Urgency Tracker, & Studio UI Consolidation
* **Status:** `COMPLETED & VERIFIED` (Features 31–33, Commit `5fbc071`).
* **Hasil:**
  - **Visual Conformance Dashboard:** Donut chart SVG native untuk kasus patuh vs melanggar, executive KPI grid, dan bar breakdown 4 kategori pelanggaran.
  - **Ranked Problem & Urgency Tracker:** Peringkat temuan pelanggaran berbasis *Composite Impact Score* dan tingkat urgensi (Critical, Major, Minor) dengan statistik selisih durasi $\Delta$ presisi, drill-down kasus, dan 1-klik integrasi whitelist.
  - **UI Consolidation:** Memangkas command bar atas menjadi header minimalis; kontrol Conformance dikonsolidasikan ke dalam *Unified Left Sidebar*; memindahkan *Simulation Timeline Controller* ke *in-canvas dock* melayang di Process Discovery.
  - **Forensic Overlays:** Auto-whitelist overlay, canvas inspection popover, start/end activity badges, dan standardisasi bahasa Inggris.

### ✅ 11. DuckDB Ingestion & Enterprise Large-Scale Storage Engine
* **Status:** `COMPLETED & VERIFIED` (Feature 34, 771 TypeScript E2E Tests, 138 Rust Cargo Tests, Victory Confirmed).
* **Hasil:**
  - **Native Ingestion & Session Cache:** Integrasi crate `duckdb = "1.2"` (*bundled*, lisensi MIT). File CSV lokal di-load langsung melalui `read_csv_auto` native DuckDB tanpa melewati IPC string, mengeliminasi memory bloat browser pada file ratusan MB. Objek koneksi di-cache dalam `tauri::State<Mutex<DuckDbEngine>>` untuk respon query sub-milidetik.
  - **Hybrid SQL Slicing + Rust Graph Engine:** Perhitungan transisi directly-follows dieksekusi langsung di DuckDB via SQL windowing `LEAD(activity) OVER (PARTITION BY case_id ORDER BY timestamp ASC)`, memangkas transfer memori dari $\mathcal{O}(N)$ ke $\mathcal{O}(|E|)$ dan menjamin 100% paritas matematis dengan Dominant Backbone, kalkulasi Median $P_{50}$ (tahan outlier 22,5x dibanding mean), dan token replay Petri Net.
  - **Server-Side Paginated Raw Data Viewer:** `RawDataViewerModal` terhubung ke command IPC `query_event_log_page` (`LIMIT 50 OFFSET n`) dengan pencarian dan sorting multi-kolom di level SQL. Memori React tetap hemat di kisaran **5,13 MB – 16,39 MB** (<30MB SLA) saat menavigasi log jutaan baris.
  - **Actionable Diagnostics & Dynamic Line Pinpointing:** Error parsing CSV ditangkap secara dinamis via query `row_number() OVER ()` dan parser regex untuk memberi tahu pengguna letak nomor baris dan kolom yang salah beserta rekomendasi perbaikannya.
  - **Penyimpanan Proyek Dual-Mode (`.pms` v2.1.0):** Dataset $<25\text{MB}$ tetap disimpan *embedded* (100% kompatibel mundur), sedangkan dataset $\ge 25\text{MB}$ disimpan sebagai referensi file path untuk mencegah crash memori V8 JSON.
  - **High-Volume Scaling Benchmark:** Modul pengujian native Rust dan TypeScript membuktikan throughput rilis mencapai **494.713 – 517.841 events/detik** dan latensi paginasi hanya **3,27 – 3,74 ms**.

### ✅ 18. Conformance Audit Forensic Inspection & Multi-Column Raw Data Filter Matrix
* **Status:** `COMPLETED & VERIFIED` (Feature 35, 797 TypeScript Tests, 58 Rust Cargo Tests, Victory Confirmed).
* **Hasil:**
  - **Pensiunkan Tombol "Show on Canvas":** Tombol kuning *"Show on Canvas"* pada kartu deviasi kasus (`BpmnReplayDashboard.tsx`) dihapus tuntas, mengeliminasi kebingungan pengguna karena kanvas acuan telah otomatis menampilkan transisi deviasi dan aktivitas tak terpetakan (*unmapped activities*).
  - **Forensic Raw Data Drill-Down:** Tombol *"View Raw Data"* disematkan pada kartu deviasi kasus dan header `CaseTraceInspectorModal.tsx` yang langsung membuka `RawDataViewerModal` ter-filter ke Case ID terkait (misal: `CASE-107`) tanpa kehilangan konteks audit.
  - **Multi-Column Filter Matrix:** Baris filter inline mandiri di `RawDataViewerModal.tsx` di bawah header tiap kolom (Case ID, Activity, Timestamp, Resource, dan dynamic custom attributes) dengan konjungsi *AND* bersama Global Search, tombol *"Clear All Filters"*, dan ekspor CSV yang adaptif terhadap filter aktif.
  - **Paritas Backend DuckDB:** Parameterisasi kueri SQL terparameterisasi (`?`) di `duckdb_engine.rs` dan `lib.rs` untuk keamanan mutlak terhadap SQL injection dan paritas 100% antara mode in-memory browser dan desktop server DuckDB.

---

## 📌 Backlog Aktif Tersisa & Roadmap Komersialisasi

> [!IMPORTANT]
> **Klasifikasi Urgensi (Asumsi Target Jual Komersial):**
> - 🔴 **P0 — BLOCKER KOMERSIAL:** Wajib selesai sebelum produk dijual sebagai software desktop mandiri (*self-serve / B2B license*). Berdampak langsung pada stabilitas dataset besar, izin IT korporat, dan proteksi legal/monetisasi.
> - 🟠 **P1 — HIGH VALUE / SELLING POINT:** Fitur pembeda utama yang paling dicari pembeli korporat/konsultan saat demo produk & penentu konversi rilis `v1.0`.
> - 🟡 **P2 — GROWTH & RETENTION:** Meningkatkan nilai tambah untuk paket *Team/Enterprise*, skalabilitas kode jangka panjang, dan retensi tahunan.
> - 🔵 **P3 — LONG-TERM / SCALE:** Ekspansi arsitektur setelah versi Desktop meraih traksi pasar dan pendapatan awal.

### 🗺️ Matriks Ringkas Prioritas Backlog

| Urgensi | ID | Item Backlog | Kategori | Kesiapan Jual |
| :--- | :--- | :--- | :--- | :--- |
| 🔴 **P0** | **#20** | Native File Picker & True Zero-IPC DuckDB + Rust Conformance | Performance & Stability | Blocker rilis B2B |
| 🔴 **P0** | **#21** | Commercial Licensing Strategy & Offline License Activation | Legal & Monetization | Blocker rilis berbayar |
| 🔴 **P0** | **#22** | Windows Code Signing, Hardened CSP, Installer & Auto-Updater | Distribution & IT Trust | Blocker IT korporat |
| 🔴 **P0** | **#19** | Strict Model Editor Segregation & Dual-Perspective Conformance UI | Core UX / Audit Clarity | Blocker UX auditor |
| 🟠 **P1** | **#23** | Multi-Format Ingestion: Excel (`.xlsx`), IEEE `.xes`, & `.parquet` | Data Compatibility | Target rilis `v1.0` |
| 🟠 **P1** | **#24** | High-Resolution Discovery Canvas & Metric Export (`PNG`, `SVG`, `BPMN`, `.xlsx`) | Reporting & Sharing | Target rilis `v1.0` |
| 🟠 **P1** | **#14** | "One-Click Conclusion" (Automated Anomaly & Friction Scanner) | Executive AI/Insight | Target rilis `v1.0` |
| 🟠 **P1** | **#4** | Advanced Organizational Mining & Resource Handover Network | Process Analytics | Target rilis `v1.0` / `v1.1` |
| 🟠 **P1** | **#25** | Working Calendar & Business Hours SLA Calculation | Audit Accuracy | Target rilis `v1.1` |
| 🟡 **P2** | **#26** | Period / Cohort Comparison (Before-vs-After Benchmarking) | ROI / Management | Target rilis `v1.2` |
| 🟡 **P2** | **#27** | Root Cause Analysis (RCA) & Attribute Correlation | Advanced Analytics | Target rilis `v1.2` |
| 🟡 **P2** | **#12** | Custom Analytics Dashboard & Modular View Builder | Executive UX | Target rilis `v1.2+` |
| 🟡 **P2** | **#28** | Frontend Modularization & Commercial Localization (`EN/ID` + Local SOP) | Tech Debt & Local Market | Paralel `v1.1+` |
| 🔵 **P3** | **#13** | Dual Distribution Architecture (Desktop Standalone & Server Edition) | Platform Expansion | Pasca-traksi Desktop |
| ⚪ **—** | **#7** | Token Replay Rendering on Golden Variant Mode | Bug Fix (Legacy) | *Subsumed into #15* |

---

### 🔴 P0 — BLOCKER KOMERSIAL (Wajib Sebelum Jual Produk Mandiri)

#### 🔴 #20. Native File Picker & True Zero-IPC DuckDB + Rust Conformance Pipeline
* **Urgensi:** `P0 — BLOCKER KOMERSIAL`
* **Akar Masalah Teknis Saat Ini:**
  - Di `src/components/UploadModal.tsx`, pemilihan file masih memakai `<input type="file">` + `FileReader.readAsText()` dengan pembacaan `(file as any).path`. Pada Tauri v2 WebView2 tanpa `tauri-plugin-dialog`, `.path` bernilai `undefined` sehingga file CSV besar tetap terbaca penuh ke RAM JavaScript dan jatuh ke fallback non-DuckDB.
  - Di `src/App.tsx`, saat mode DuckDB aktif, evaluasi conformance memanggil `queryAllEventsDuckDb()` yang menarik seluruh event kembali melintasi IPC ke memori JavaScript sebelum menjalankan `evaluateConformance()`.
* **Target Perbaikan:**
  - Integrasikan `tauri-plugin-dialog` & Tauri native drag-drop event (`onDragDropEvent`) agar OS file path selalu didapat tanpa membaca file ke heap JS.
  - Sambungkan evaluasi conformance & BPMN replay pada dataset DuckDB agar dieksekusi langsung di backend Rust (`src-tauri/src/conformance.rs` & `bpmn.rs`) tanpa transfer seluruh event mentah ke frontend.
* **Dampak Bisnis:** Menghilangkan risiko crash/lag memori saat pembeli korporat mengunggah log ERP/SAP berukuran 50 MB – 1 GB+.

#### 🔴 #21. Commercial Licensing Strategy, Repository Separation & Offline License Activation
* **Urgensi:** `P0 — BLOCKER KOMERSIAL`
* **Akar Masalah Saat Ini:**
  - `LICENSE`, `package.json`, dan `src-tauri/Cargo.toml` saat ini berlisensi **MIT** (open-source permisif). Jika seluruh source code dirilis publik dengan MIT, pihak lain bebas mendistribusikan ulang atau menjual ulang tanpa izin.
* **Target Perbaikan:**
  - Tentukan model lisensi komersial: **Open-Core** (engine dasar MIT, modul Pro/Conformance/DuckDB Scale/PDF Export di repo privat komersial) atau **Proprietary Commercial License** untuk binary rilis berbayar.
  - Bangun sistem aktivasi **Offline License Key** (signed cryptographic token, misal Ed25519) yang mendukung pembatasan tier (*Community/Trial* max 20k events vs *Pro* vs *Team/Enterprise*) tanpa memerlukan koneksi internet (*air-gapped friendly*).
* **Dampak Bisnis:** Melindungi hak kekayaan intelektual (IP) dan memungkinkan skema monetisasi berbayar (per-seat / annual / perpetual).

#### 🔴 #22. Windows Code Signing, Hardened CSP, Installer & Auto-Updater
* **Urgensi:** `P0 — BLOCKER KOMERSIAL`
* **Akar Masalah Saat Ini:**
  - `src-tauri/tauri.conf.json` masih versi `0.1.0` dengan `"csp": null` dan belum memiliki mekanisme pembaruan otomatis (*auto-updater*).
* **Target Perbaikan:**
  - Konfigurasikan **Content Security Policy (CSP)** yang ketat di `tauri.conf.json` dan audit `capabilities/default.json` sesuai prinsip *least privilege*.
  - Siapkan pipeline build installer Windows (NSIS/MSI) beserta **Authenticode Code Signing Certificate** agar tidak diblokir Windows SmartScreen (*"Unknown Publisher"*) di laptop korporat.
  - Integrasikan `tauri-plugin-updater` (atau mekanisme offline update package untuk lingkungan tertutup) dan bump versi rilis ke `1.0.0`.
* **Dampak Bisnis:** Syarat mutlak agar tim IT Security perusahaan mengizinkan instalasi aplikasi di perangkat kantor.

#### 🔴 #19. Strict Model Editor Segregation & Dual-Perspective Conformance UI Harmonization
* **Urgensi:** `P0 — BLOCKER KOMERSIAL`
* **Konteks:** Menghilangkan kebingungan auditor (*misconception*) antara deviasi topologi graf (Petri Net / Golden Variant Token Replay) versus kepatuhan aturan bisnis deklaratif (SOP Rules), serta menegakkan batas interaksi yang tegas antara *Audit View* dan *Model Editor*.
* **Hasil Kesepakatan `/grill-me-boost`:**
  1. **Pemisahan Mode Interaksi Ketat (Strict Mode Segregation):**
     - **Audit View (Read-Only & Inspeksi Murni):** Kanvas acuan di mode audit hanya berfungsi untuk inspeksi visual analitik (frekuensi, durasi median, status aturan aktif). Seluruh tombol mutasi—seperti tombol "+ Add" (`onAdoptToBaseline`) pada aktivitas tak terpetakan (*unmapped activities*), tombol "+ Rule", dan popover edit aturan—dihapus total dari Audit View.
     - **Model Editor (Satu-satunya Pintu Mutasi):** Penambahan aktivitas baru, penyambungan panah transisi, dan perakitan aturan pada node/edge hanya dapat dilakukan setelah pengguna secara sadar mengaktifkan mode *Model Editor*.
  2. **Harmonisasi UI & Rekonsiliasi Dual-Perspective (Graph vs SOP Rules):**
     - Perubahan label: Ubah teks `Unmapped Activity (Outside SOP)` menjadi `Unmapped Activity (Outside Graph Baseline)` agar pengguna tidak lagi salah mengartikan deviasi graf sebagai pelanggaran aturan bisnis.
     - **Dual-Perspective Verdict Strip:** Setiap temuan kartu kasus menyajikan dua status berdampingan yang jelas:
       - `[Topological Route: ⚠️ Alternative Route (Loop/Deviation)]` (Kuning / Informasional).
       - `[Business Rules: ✅ 100% SOP Compliant]` (Hijau / Memenuhi Seluruh Aturan Bisnis).
     - Menghadirkan catatan kontekstual ramah: *"Kasus mengambil rute perulangan/alternatif, namun seluruh batasan aturan bisnis SOP terpenuhi secara sah."*
  3. **Auto-Recompile Graf Kanvas ke Petri Net Token Replay saat "Save & Re-Audit":**
     - Saat tombol *"Save & Re-Audit"* ditekan di Model Editor, topologi graf kanvas (node dan transisi) otomatis dikonversi secara dinamis menjadi WorkFlow Net / BPMN aktif dan dievaluasi ulang seketika.
  4. **Gerbang Validasi Ketat (Strict Gate Validation) saat Save:**
     - Sistem memvalidasi kelengkapan graf sebelum disimpan. Jika terdapat node melayang (*disconnected node* tanpa panah masuk atau keluar), proses simpan diblokir dengan penanda visual merah pada node terkait.

---

### 🟠 P1 — HIGH VALUE / SELLING POINT (Target Rilis `v1.0` – `v1.1`)

#### 🟠 #23. Multi-Format Event Log Ingestion: Excel (`.xlsx`), IEEE `.xes`, & `.parquet`
* **Urgensi:** `P1 — HIGH VALUE`
* **Konteks:** Mayoritas analis bisnis non-teknis menyimpan data ekspor ERP/operasional dalam format **Excel (`.xlsx`)**, praktisi process mining/akademisi memakai standar **IEEE `.xes`**, dan tim data engineering memakai **`.parquet`**.
* **Scope Teknis:**
  - Tambahkan parser Excel native Rust berlisensi permisif (misal crate `calamine` — MIT) dengan pemilih *sheet* pada `UploadModal.tsx`.
  - Tambahkan parser XML `.xes` di Rust (`quick-xml` sudah tersedia di `Cargo.toml`).
  - Aktifkan pembacaan langsung `.parquet` melalui DuckDB (`read_parquet(...)`) yang sudah tertanam di `duckdb_engine.rs`.
* **Dampak Bisnis:** Menghilangkan friksi adopsi bagi pengguna bisnis yang tidak mau repot mengonversi Excel ke CSV secara manual.

#### 🟠 #24. High-Resolution Discovery Canvas & Metric Export (`PNG`, `SVG`, `BPMN`, `.xlsx`)
* **Urgensi:** `P1 — HIGH VALUE`
* **Konteks:** Modul Conformance sudah memiliki ekspor BPMN 2.0 XML, CSV temuan, dan Print-to-PDF Audit Report. Namun pada tampilan **Process Discovery**, pengguna belum bisa mengekspor graf DFG atau tabel varian langsung ke bahan presentasi manajemen.
* **Scope Teknis:**
  - Tambah tombol Export pada `ControlToolbar.tsx` / `HeaderBar.tsx` di Discovery Mode untuk ekspor peta proses ke **PNG resolusi tinggi**, **SVG vektor**, dan **BPMN 2.0 XML** (hasil *discovered process*).
  - Tambah ekspor ringkasan KPI, daftar varian, dan daftar bottleneck ke format **Excel (`.xlsx`) / CSV**.
* **Dampak Bisnis:** Analis dan konsultan dapat langsung menempelkan hasil analisis Kiln ke slide presentasi klien atau direksi.

#### 🟠 #14. "One-Click Conclusion" (Automated Process Anomaly & Friction Scanner)
* **Urgensi:** `P1 — HIGH VALUE`
* **Konteks:** Fitur analisis otomatis satu-klik (*zero-setup instant insight*) yang ditujukan bagi pengguna eksekutif atau pengguna non-teknis yang tidak ingin mengonfigurasi aturan kepatuhan audit secara manual.
* **Mekanisme & Kemampuan:**
  - **Zero Conformance Input Required:** Sistem langsung memindai pola event log begitu data diunggah tanpa menuntut pengguna menyusun aturan terlebih dahulu.
  - **Automated Anomaly Detection:** Deteksi lonjakan keterlambatan ekstrem (*delay spikes*), *excessive ping-pong rework loops*, *abnormal case drop-offs & dead ends*, dan *resource bottlenecks*.
  - **Executive Summary & Actionable Recommendations:** Menyajikan 3–5 titik gesekan proses terparah dalam bahasa manusia yang lugas beserta estimasi dampak waktu/biayanya.
* **Dampak Bisnis:** Menjadi fitur *"wow moment"* terkuat dalam 5 menit pertama demo produk ke calon pembeli.

#### 🟠 #4. Advanced Organizational Mining & Resource Handover Network
* **Urgensi:** `P1 — HIGH VALUE`
* **Konteks:** Kolom `resource` sudah di-parse oleh engine, tetapi belum divisualisasikan dalam perspektif organisasi. Manajer operasional & auditor sangat membutuhkan analisis jejaring sosial antar staf/departemen (*Social Network Analysis / SNA*), deteksi *ping-pong handover*, dan analisis ketimpangan beban kerja (*workload imbalance*).
* **Scope Teknis:**
  - Tambah tab atau sub-view **Resource & Handover** berisi: grafik workload per resource/departemen, matriks serah-terima (*handover-of-work*), dan skor *ping-pong rework* antar tim.

#### 🟠 #25. Working Calendar & Business Hours SLA Calculation
* **Urgensi:** `P1 — HIGH VALUE`
* **Konteks:** Saat ini seluruh durasi transisi dan SLA dihitung secara 24/7 (`t2 - t1`). Meskipun metrik *Median* membantu meredam efek akhir pekan, pengecekan kepatuhan SLA (misal `SLA <= 4 jam kerja`) tetap menghasilkan *false positive* jika kasus masuk di Jumat sore dan diproses Senin pagi.
* **Scope Teknis:**
  - Tambahkan konfigurasi jam kerja (*Business Hours*, misal Senin–Jumat 08:00–17:00, zona waktu, & daftar hari libur) pada engine durasi di Rust & TS.
  - Opsi toggle `Calendar Time (24/7)` vs `Business Hours` pada Discovery Time Mode dan Rule SLA di Conformance Studio.

---

### 🟡 P2 — GROWTH & RETENTION (Meningkatkan Nilai Jual & Skalabilitas)

#### 🟡 #26. Period / Cohort Comparison (Before-vs-After Benchmarking)
* **Urgensi:** `P2 — GROWTH & RETENTION`
* **Konteks:** Perusahaan yang sudah menjalankan perbaikan SOP ingin membuktikan dampaknya secara kuantitatif.
* **Scope Teknis:** Perbandingan berdampingan (*side-by-side* atau *diff overlay*) antara 2 cohort/periode waktu (misal Q1 vs Q2, atau Cabang A vs Cabang B) untuk melihat delta median lead time, perubahan fitness score, dan pergeseran jalur proses.

#### 🟡 #27. Root Cause Analysis (RCA) & Automated Attribute Correlation
* **Urgensi:** `P2 — GROWTH & RETENTION` *(sebelumnya tercatat sebagai deferred di Iteration 2 PRD)*
* **Konteks:** Menjawab pertanyaan *"Mengapa kasus tertentu lambat atau melanggar SOP?"* berdasarkan atribut kasus yang sudah diekstrak (misal nilai pinjaman, wilayah, jenis produk, atau channel).
* **Scope Teknis:** Kalkulasi otomatis fitur/atribut yang paling berkorelasi secara statistik dengan kasus *bottleneck* atau *non-compliant* (misal decision rule / lift / chi-square ranking sederhana di Rust/TS).

#### 🟡 #12. Custom Analytics Dashboard & Modular View Builder
* **Urgensi:** `P2 — GROWTH & RETENTION`
* **Konteks:** Ruang dashboard analitik visual yang modular dan dapat disesuaikan oleh pengguna (*user-configurable dashboard*) dengan widget *Metric Cards*, *Distribution Charts*, dan *Activity & Resource Tables*, lengkap dengan penyimpanan tata letak (*View Dashboard*).

#### 🟡 #28. Frontend Monolith Modularization & Commercial Localization (`EN/ID` + Local SOP Presets)
* **Urgensi:** `P2 — GROWTH & RETENTION`
* **Konteks:**
  - Dari sisi engineering, file inti frontend sudah sangat besar (`ConformanceStudio.tsx` ~2.608 baris, `StudioHubSidebar.tsx` ~1.999 baris, `tauriApi.ts` ~1.910 baris, `App.tsx` ~1.592 baris) sehingga perlu dipecah ke custom hooks & sub-modules agar tim/developer dapat merilis fitur lebih cepat tanpa regresi.
  - Dari sisi pasar lokal Indonesia/SEA, dukungan multi-bahasa (`EN` / `ID`) serta template preset SOP lokal (Pengadaan Barang & Jasa / PBJ, Klaim Asuransi/BPJS, Proses Kredit Mikro, ITSM Helpdesk) akan mempermudah penetrasi ke BUMN dan korporat lokal.

---

### 🔵 P3 — LONG-TERM / SCALE (Pasca-Traksi Desktop)

#### 🔵 #13. Dual Distribution Architecture: Desktop Standalone & Enterprise Server Edition
* **Urgensi:** `P3 — LONG-TERM`
* **Konteks:** Menyiapkan strategi rilis dua edisi setelah versi Desktop Standalone terbukti secara komersial:
  1. **Kiln Standalone Desktop Edition (Tauri v2):** Aplikasi native desktop lokal, 100% privat, offline, portabel, dengan zero-installation runtime untuk analis proses dan auditor independen.
  2. **Kiln Server / Web Edition:** Arsitektur terdistribusi berbasis backend service Rust *headless* (REST / WebSocket IPC) dengan web client untuk deployment server korporat, kolaborasi multi-user, dan koneksi terpusat ke database enterprise (PostgreSQL / SAP / ODBC).

---

### ⚪ Arsip / Tertutup (Subsumed)

#### ⚪ #7. Bug Fix: Token Replay Rendering on Golden Variant Mode (Left Canvas Offset Bug)
* **Status:** `SUBSUMED INTO ITEM #15` (Sesuai kesepakatan desain `/grill-me-boost`, fitur token replay dihapus seluruhnya dari Conformance Studio sehingga bug koordinat tereliminasi secara tuntas di akarnya).




