---
title: Process Mining Studio - Feature Backlog
tags:
  - backlog
  - roadmap
  - process-mining
created: 2026-11-07
status: active
---

# 📋 Product & Technical Backlog

Dokumen ini mencatat seluruh fitur lanjutan, pertimbangan teknis tingkat lanjut, dan ide pengembangan yang disepakati untuk ditunda (*held / deferred*) agar tim dapat berfokus pada eksekusi tahap berjalan tanpa beban kompleksitas prematur.

---

## 📌 Backlog Iterasi 3 & Masa Depan

### 1. Multi-Attribute Conditional Rules & Scoped Assertions (Vacuous Truth Prevention)
* **Konteks:** Pembuatan aturan audit bersyarat berdasarkan atribut data kasus (contoh: *JIKA Nilai Kredit > Rp 100.000.000 MAKA Wajib Persetujuan Direktur*).
* **Alasan Ditunda:** Menghindari kompleksitas prematur pada evaluator logika (*vacuous truth trap* di mana kasus kecil tidak bersyarat bisa salah dihitung sebagai pelanggaran/lolos semu).
* **Target Penyelesaian:** Setelah evaluasi aturan deklaratif berbasis aktivitas (urutan, SLA, eksistensi) berjalan stabil dan teruji.
* **Pertimbangan Teknis:**
  - Rust engine perlu memisahkan antara `ScopeCondition` (apakah aturan berlaku untuk kasus ini) dan `AssertionCondition` (apakah kasus memenuhi syarat).
  - UI membutuhkan pemilih atribut kasus dinamis (*case-level attribute dropdown*).

---

### 2. Phase 4: Human-in-the-Loop (HITL) Baseline Synthesis from Rule Base
* **Konteks:** Menghasilkan model alur acuan (*baseline process graph*) secara otomatis dari sekumpulan aturan deklaratif yang dibuat pengguna.
* **Alasan Ditunda:** Fokus awal adalah fase eksplorasi (Phase 1 s/d Phase 3) di mana pengguna bebas membuat aturan dan mengevaluasi kepatuhan (*fitness score*) tanpa terbebani keharusan memiliki baseline model.
* **Desain Spesifikasi yang Disepakati:**
  - Sistem meminta input batas minimal: penetapan **Start Activity** dan **End Activity**.
  - Sistem menyaring kasus-kasus yang 100% lolos aturan deklaratif pengguna (*compliant cohort*).
  - Sistem mengekstrak alur dominan dan menyajikan draf visual untuk **disetujui oleh pengguna (Human-in-the-loop / ACC)** sebelum dikunci menjadi *official baseline*.

---

### 3. Full BPMN 2.0 XML Ingestion & Petri Net Alignment Engine
* **Konteks:** Kemampuan mengunggah file `.bpmn` dari tools pemodelan pihak ketiga (Camunda, Signavio, Draw.io) dan menjalankan kalkulasi $A^*$ alignment atau token replay.
* **Alasan Ditunda:** Spesifikasi XML BPMN 2.0 sangat luas dan memerlukan transformasi graf ke *Petri Net / WorkFlow Net* untuk menangani semantik *gateway* (`AND`/`XOR`).
* **Target Penyelesaian:** Setelah *Standalone Conformance Studio* berbasis aturan deklaratif selesai dan diadopsi pengguna.

---

### 4. Advanced Organizational Mining & Resource Handover Network
* **Konteks:** Analisis jejaring sosial antar staf/departemen (Social Network Analysis / SNA), deteksi *ping-pong handover*, dan distribusi beban kerja (*workload imbalance*).
* **Alasan Ditunda:** Diposisikan setelah Conformance Checking selesai sesuai prioritas roadmap produk.

---

### 5. Automated PDF Audit Report Generation
* **Konteks:** Menghasilkan berkas laporan audit kepatuhan formal berformat PDF (grafik kepatuhan, tabel pelanggar, rincian deviasi) untuk kebutuhan presentasi manajemen dan auditor eksternal.

---

### 6. Edge Metric Label Collision & Overlap on Intersecting Paths
* **Konteks:** Pada tampilan canvas DFG, label metrik transisi (berupa pill badge yang memuat nilai frekuensi seperti `15x` atau durasi bottleneck seperti `30m`) saling bertumpuk (*overlapping / colliding*) ketika dua jalur (*transition edges*) bersilangan atau memiliki koordinat titik tengah kurva (*midpoint* $t = 0.5$) yang berdekatan.
* **Bukti Visual Masalah:**  
  ![[media_edge_label_overlap.png]]  
  *(Tampak badge durasi `30m` dari dua garis biru yang bersilangan saling menimpa tepat di titik pertemuan, menyebabkan bayangan border ganda dan teks sulit dibaca).*
* **Penyebab Teknis:**  
  Komponen [CustomTransitionEdge.tsx](file:///d:/Antigravity%20Project%20Space/Process%20Mining%20Prototype/src/components/CustomTransitionEdge.tsx) menggunakan fungsi `getBezierPath()` bawaan React Flow yang secara default selalu menempatkan `labelX` dan `labelY` tepat di titik tengah kurva ($t = 0.5$). Jika dua kurva bersilangan di titik tengah, kedua label ditaruh di koordinat $(X, Y)$ yang persis sama.
* **Target Penyelesaian:** Iterasi penyempurnaan UI Canvas / Anti-Collision Layouting.
* **Opsi Solusi Rekayasa:**
  1. **Dynamic Offset along Bezier Curve ($t$-interpolation):**  
     Lakukan deteksi tabrakan jarak antarlampiran label edge ($d < 35\text{px}$). Jika bertabrakan, geser parameter posisi kurva Bezier: satu edge menggunakan $t = 0.35$ (mendekati source) dan edge lainnya menggunakan $t = 0.65$ (mendekati target).
  2. **Perpendicular Normal Vector Offset:**  
     Tambahkan offset arah tegak lurus (*normal vector*) terhadap garis tangen kurva sehingga salah satu badge bergeser sedikit ke kiri-atas dan badge lainnya ke kanan-bawah.
  3. **ELK.js Edge Label Integration:**  
     Memanfaatkan opsi `org.eclipse.elk.edgeLabels.placement` saat layouting hierarchical di [elkLayout.ts](file:///d:/Antigravity%20Project%20Space/Process%20Mining%20Prototype/src/utils/elkLayout.ts) agar solver Sugiyama memperhitungkan ruang fisik kotak label edge sejak awal kalkulasi graf.

---

### 7. Simplifikasi UI Conformance: Hapus / Konsolidasikan View Spesifik Rules Matrix & Case Roster
* **Konteks:** Pada `ConformanceStudio.tsx` saat ini, terdapat pembagian tab terpisah khusus untuk *Active Rules Matrix* dan *Case Audit Roster*. Pengguna menginginkan agar view spesifik untuk kedua bagian ini dihapus atau disederhanakan/dikonsolidasikan agar antarmuka tidak terlalu terkotak-kotak, lebih ramping, dan alur inspeksinya lebih terpadu.
* **Target Penyelesaian:** Sprint Simplifikasi UI & Refactoring Tata Letak Conformance Studio.
* **Pertimbangan Teknis:**
  - Evaluasi apakah data metrik aturan dapat ditampilkan lebih ringkas (misalnya dalam kartu ringkasan atau panel samping laci *Rule Builder*).
  - Evaluasi apakah daftar kasus pelanggar (*Case Roster*) dapat disatukan ke dalam modal audit atau terintegrasi langsung saat pengguna mengklik aturan tertentu, tanpa memerlukan tab halaman penuh yang terpisah.

---

### 8. Executive Process Summary & Temporal Infographics Dashboard (Pengganti Tab KPI)
* **Konteks:** Mengganti tab `[KPI]` yang ada di Process Discovery saat ini menjadi **Summary Page / Panel Infografis Eksekutif**. Tujuannya adalah menyajikan ringkasan visual yang jauh lebih informatif dan kaya secara analitik mengenai apa yang terjadi secara umum sepanjang waktu pelaksanaan proses mining (tidak sekadar angka statis total kasus dan rata-rata durasi).
* **Komponen & Infografis yang Diusulkan:**
  1. **Case Arrival & Volume Over Time (Time Slider & Histogram):**  
     Visualisasi sebaran jumlah kasus yang masuk/dimulai per hari, per minggu, atau per bulan. Dilengkapi *interactive timeline slider/scrubber* (misal: melihat pergerakan kasus di minggu ke-1 vs minggu ke-4 dalam satu bulan).
  2. **Case Lead Time & Duration Distribution:**  
     Histogram sebaran durasi penyelesaian kasus (mengelompokkan kasus cepat, normal, dan outlier yang lambat).
  3. **Active vs Completed Cases Dynamics (Throughput Trend):**  
     Grafik perbandingan kasus yang masih berjalan (*in-flight/work-in-progress*) vs kasus yang sudah selesai (*completed*) untuk mengidentifikasi lonjakan antrean kerja (*operational backlog spike*).
  4. **Activity Waiting Time Pareto & Top Rework Activities:**  
     Peringkat aktivitas yang menyumbang waktu tunggu terlama dan tingkat pengulangan tertinggi.
  5. **Dynamic vs Static Telemetry Synchronization:**  
     Opsi analisis statis (ringkasan keseluruhan dataset) atau dinamis (menghubungkan interaksi grafik infografis langsung dengan pemfilteran graf DFG / *slicing sync* saat rentang waktu digeser).
* **Target Penyelesaian:** Iterasi Pengembangan Analitik Lanjutan / Executive Discovery Dashboard.
* **Pertimbangan Teknis:**
  - **Backend Rust (`src-tauri`):** Menambahkan fungsi agregasi bucket temporal (harian/mingguan/bulanan) super cepat berkinerja tinggi ($< 5\text{ ms}$) menggunakan iterator Rust.
  - **Frontend React:** Implementasi komponen visualisasi grafik berbasis SVG/Canvas interaktif yang ringan, berlisensi permisif (MIT/Apache-2.0), dan mendukung tema gelap/terang.

---

### 9. UI/UX Canvas: Kursor Node Bersih, Preservasi Mutlak Posisi Node (Anti-Reset Across All Interactions), & Tombol Reset Layout Viewport
* **Konteks & Masalah UX Saat Ini:**  
  1. **Animasi Kursor Saat Drag:** Saat node dipindahkan (*drag/move*), kursor saat ini berubah menjadi emoji tangan mencubit (*grabbing hand cursor*). Perubahan ini terasa berlebihan; kursor saat hover sudah cukup merepresentasikan affordance bahwa node bisa dipindahkan tanpa perlu efek mencubit saat digeser.
  2. **Masalah Reset Posisi Menyeluruh (By Default Ter-reset):** Saat pengguna mengubah posisi node secara manual di canvas, posisi node tersebut ter-reset kembali ke koordinat awal ELK layout bukan hanya saat memilih node atau edge, melainkan pada **hampir semua interaksi** (misal: membuka case inspector, beralih tab sidebar, mengubah metrik, interaksi filter, dll). Sistem saat ini memperlakukan kalkulasi ulang layout otomatis sebagai perilaku baku (*default behavior*) yang terus-menerus menimpa koordinat posisi node.
* **Perilaku yang Diharapkan (Invarian Baku Baru):**  
  * **Preservasi Posisi Mutlak (*Stay by Default*):** Sekali posisi node diubah/digeser oleh pengguna, koordinat node tersebut **wajib bertahan (*stay*) terhadap APAPUN interaksi yang terjadi di aplikasi** (klik elemen lain, membuka/menutup popover/sidebar, toggle filter, atau perubahan tampilan). Posisi manual pengguna menjadi *source of truth*.
  * **Satu-satunya Pemicu Reset:** Posisi node hanya boleh diatur ulang kembali ke tata letak otomatis jika:
    1. Pengguna secara sadar menekan tombol **"Reset Layout"**.
    2. Pengguna memuat dataset baru secara keseluruhan.
  * **Kursor Tenang & Bersih:** Kursor saat memindahkan node tidak menampilkan animasi cubit, cukup cursor pointer/grab standar pada hover.
  * **Tombol "Reset Layout" Terintegrasi:** Tombol aksi reset disatukan ke dalam **dropdown Viewport Controls** di toolbar atas (bergabung bersama *Zoom In*, *Zoom Out*, *Fit View*, dan *Lock/Unlock Canvas*).
* **Target Penyelesaian:** Sprint Polish UI/UX Canvas & Layout State Management.
* **Pertimbangan Teknis:**
  - **Penyimpanan Posisi Manual (Manual Position Cache / Ref Map):** Simpan koordinat `{ [nodeId: string]: { x: number, y: number } }` yang diperbarui saat event `onNodeDragStop`.
  - **Deduplikasi Kalkulasi ELK di `App.tsx`:** Pisahkan kalkulasi topologi graf dari manipulasi state UI lainnya. Saat layout ELK baru dihitung, lakukan *merge* dengan posisi manual yang tersimpan di cache: jika node memiliki koordinat manual, pertahankan koordinat tersebut daripada menimpanya dengan hasil ELK baru.
  - **Aksi Reset Eksplisit:** Fungsi *"Reset Layout"* akan menghapus manual position cache, memicu ulang kalkulasi ELK segar, dan memposisikan ulang seluruh node ke posisi bawaan algoritma Sugiyama.
  - **Pembaruan Toolbar (`ControlToolbar.tsx`):** Tambahkan item menu *"Reset Layout"* pada menu dropdown Viewport Controls.
