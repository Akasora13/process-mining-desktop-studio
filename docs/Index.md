---
title: Process Mining Desktop Studio - Vault Home
tags:
  - moc
  - process-mining
  - documentation
created: 2026-10-30
status: active
---

# 🧭 Process Mining Desktop Studio (MOC)

Selamat datang di dokumentasi teknis dan produk **Process Mining Desktop Studio**. Dokumentasi ini dirancang dengan standar Obsidian (mendukung format *wikilinks*, frontmatter YAML, tags, dan callouts).

---

## 📚 Dokumen Utama

* 📄 **[[PRD - Process Mining Desktop Studio]]**
  *Dokumen Spesifikasi Produk (PRD) Iterasi 1: latar belakang, use case, spesifikasi fungsional, algoritma inti (DFG, Bottleneck, Variant Analysis), arsitektur antarmuka, hingga metrik non-fungsional.*

* 📄 **[[PRD - Iteration 2]]**
  *Dokumen Spesifikasi Produk Iterasi 2: Simulasi Token 60 FPS SVG Centering, Canvas Auto-Lock, Slicing Multi-Dimensi, Ingesti Atribut Dinamis, Persistensi Proyek (.pms Schema 2.0.0), dan Algoritma Dominant Backbone.*

* 🛡️ **[[PRD - Iteration 3 Conformance Checking]]**
  *Dokumen Spesifikasi Produk & Arsitektur Iterasi 3: Dedicated Conformance Checking Studio, Visual Declarative Rule Builder, Non-blocking Rule Validator, dan Pelacakan Kasus Pelanggar (Celonis-style).*

* ⚙️ **[[Architecture & Technical Design]]**
  *Detail rekayasa perangkat lunak: arsitektur Tauri v2 + Native Rust backend, skema IPC (Tauri Commands), layouting ELK.js, serta pipeline kalkulasi data.*

* 📊 **[[Data Dictionary & Sample Dataset]]**
  *Kamus data event log, struktur dataset bawaan `loan_application.csv`, dan pemetaan varian proses pinjaman kredit.*

* 📋 **[[BACKLOG]]**
  *Daftar fitur, pertimbangan logika lanjutan (conditional rules, HITL baseline synthesis, BPMN importer), dan ide yang ditunda untuk rilis mendatang.*

---

## 🗺️ Peta Alur Arsitektur Singkat

```
[CSV Event Log] 
      │
      ▼
[Rust Backend Engine (Tauri Core)]
  ├── CSV Parsing & Normalization (Multi-Delimiter, UTF-8 BOM)
  ├── Dynamic Attributes & CaseTransitionTiming Propagation
  ├── Dominant Backbone (0% Path Island-Free Invariant)
  ├── DFG (Directly-Follows Graph) Builder
  ├── Duration & Bottleneck Matrix (Median Prioritization)
  ├── Trace Variant Clustering & Hashing
  └── Token Simulation Math (Exact Duration Interpolation)
      │
      ▼ (Tauri IPC Invoke)
[Frontend (React + Vite + TypeScript)]
  ├── React Flow (@xyflow/react) Visual Canvas
  ├── 60 FPS Token Simulation Overlay (getPointAtLength)
  ├── Canvas Auto-Lock during Simulation (Pan/Zoom/Drag Freeze)
  ├── ELK.js Hierarchical Layout Engine (Sugiyama)
  ├── Multi-Dimensional Slicing & Filter Pill Strip
  ├── Studio Hub Drawer (Variants, Inspector, Filters, Cases)
  └── .pms Project State Persistence (Schema 2.0.0)
```
