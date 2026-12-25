---
title: Process Mining Desktop Studio - Vault Home
tags:
  - moc
  - process-mining
  - documentation
created: 2026-10-30
updated: 2026-12-25
status: active
---

# 🧭 Kiln — Process Mining Desktop Studio (Documentation Hub)

Selamat datang di dokumentasi teknis dan produk **Kiln — Process Mining Desktop Studio**. Dokumentasi ini dirancang agar ramah dibaca langsung di GitHub maupun di Obsidian (*wikilinks* dan frontmatter YAML).

---

## ⭐ Dokumen Utama (Aktif)

* 📘 **[PROJECT_MASTER_PROGRESS.md](./PROJECT_MASTER_PROGRESS.md)** (`[[PROJECT_MASTER_PROGRESS]]`)
  *Single Source of Truth terbaru: rangkuman menyeluruh seluruh progress dari Iterasi 1 s/d terbaru (Discovery, 60 FPS Simulation, Dominant Backbone, Conformance Studio, BPMN 2.0 & Petri Net Replay, Embedded DuckDB 1.2, Model Editor Segregation, Edge KPI Layering), sinkronisasi backlog, arsitektur hosting web VPS vs desktop `.exe`, serta estimasi memori.*

* 📋 **[backlog/BACKLOG.md](./backlog/BACKLOG.md)** (`[[BACKLOG]]`)
  *Daftar lengkap fitur yang telah selesai dikerjakan beserta roadmap komersialisasi & pengembangan lanjutan (P0–P3).*

* ⚙️ **[Architecture & Technical Design.md](./Architecture%20%26%20Technical%20Design.md)** (`[[Architecture & Technical Design]]`)
  *Dokumen spesifikasi arsitektur fondasi (Iterasi 1): pola Reactive Desktop Core, skema IPC Tauri v2, struktur data Rust awal, dan layouting ELK.js.*

* 📊 **[Data Dictionary & Sample Dataset.md](./Data%20Dictionary%20%26%20Sample%20Dataset.md)** (`[[Data Dictionary & Sample Dataset]]`)
  *Kamus data event log, struktur dataset bawaan `loan_application.csv`, varian kasus, dan bottleneck yang ditanamkan.*

---

## 🗄️ Arsip Dokumen Historis (`docs/archive/`)

Dokumen di bawah ini adalah spesifikasi dan snapshot fase pengembangan awal yang sudah selesai terimplementasi dan dirangkum ke dalam [PROJECT_MASTER_PROGRESS.md](./PROJECT_MASTER_PROGRESS.md):

* 📄 **[PRD - Process Mining Desktop Studio.md](./archive/PRD%20-%20Process%20Mining%20Desktop%20Studio.md)** — PRD Iterasi 1 (MVP DFG, Median Bottleneck, Variant Explorer).
* 📄 **[PRD - Iteration 2.md](./archive/PRD%20-%20Iteration%202.md)** — PRD Iterasi 2 (v2.0–v2.3: 60 FPS Token Simulation, `.pms`, Raw Data Viewer, Slicing, Compact Nodes).
* 🛡️ **[PRD - Iteration 3 Conformance Checking.md](./archive/PRD%20-%20Iteration%203%20Conformance%20Checking.md)** — PRD Iterasi 3 (Dedicated Conformance Checking Studio & Declarative Rule Builder).
* 🧱 **[PROJECT.md](./archive/PROJECT.md)** — Catatan arsitektur, feature inventory, dan kontrak tipe saat milestone Iterasi 2 selesai.
* 🧪 **[TEST_INFRA.md](./archive/TEST_INFRA.md)** — Dokumentasi infrastruktur test suite Conformance Iterasi 3 (snapshot 384 test).
* ✅ **[TEST_READY.md](./archive/TEST_READY.md)** — Laporan verifikasi E2E Iterasi 3 (snapshot 384 test; kini telah berkembang menjadi 1.128+ test).

---

## 🗺️ Peta Alur Arsitektur Terkini

```text
[CSV Event Log / Sample Dataset / .pms Project]
      │
      ├─── (Desktop Tauri v2 Mode) ───────────────────────────────┐
      │     [Rust Backend + Embedded DuckDB 1.2 (src-tauri)]      │
      │       ├── read_csv_auto & SQL LEAD() Windowing            │
      │       ├── Server-side Paginated Raw Data Querying         │
      │       ├── Dominant Backbone & DFG Median Duration Matrix  │
      │       ├── BPMN 2.0 XML Parser (quick-xml) & Petri Replay  │
      │       └── Declarative & Multi-Attribute Conformance       │
      │                                                           │
      └─── (Web / VPS Fallback Mode — src/services/tauriApi.ts) ──┤
            [In-Browser TypeScript Parity Engine]                 │
                                                                  ▼
[Frontend React 19 + TypeScript + Tailwind v4]
  ├── Process Discovery Canvas (React Flow v12 + ELK.js Sugiyama)
  ├── 60 FPS SVG Token Simulation (getPointAtLength + Auto-Lock)
  ├── Conformance Audit Studio (3-Way Baseline, Audit View vs Model Editor)
  ├── Forensic Governance (Auto-Whitelist, Version History, A4 Vector PDF)
  └── Dual-Mode .pms Persistence (Schema 2.0.0 / 2.1.0)
```
