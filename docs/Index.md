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
  *Dokumen Spesifikasi Produk (PRD) menyeluruh: latar belakang, use case, spesifikasi fungsional, algoritma inti (DFG, Bottleneck, Variant Analysis), arsitektur antarmuka, hingga metrik non-fungsional.*

* ⚙️ **[[Architecture & Technical Design]]**
  *Detail rekayasa perangkat lunak: arsitektur Tauri v2 + Native Rust backend, skema IPC (Tauri Commands), layouting ELK.js, serta pipeline kalkulasi data.*

* 📊 **[[Data Dictionary & Sample Dataset]]**
  *Kamus data event log, struktur dataset bawaan `loan_application.csv`, dan pemetaan varian proses pinjaman kredit.*

---

## 🗺️ Peta Alur Arsitektur Singkat

```
[CSV Event Log] 
      │
      ▼
[Rust Backend Engine (Tauri Core)]
  ├── CSV Parsing & Normalization
  ├── DFG (Directly-Follows Graph) Builder
  ├── Duration & Bottleneck Matrix (Mean/Median)
  └── Trace Variant Clustering & Hashing
      │
      ▼ (Tauri IPC Invoke)
[Frontend (React + Vite + TypeScript)]
  ├── React Flow (@xyflow/react) Visual Canvas
  ├── ELK.js Hierarchical Layout Engine (Sugiyama)
  ├── Dual Sliders (Activity & Path Filters)
  └── Variant Inspector ("Highlight on Canvas")
```
