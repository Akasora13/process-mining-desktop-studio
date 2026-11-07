---
title: PRD & Technical Design - Iteration 3 Conformance Checking Studio
tags:
  - prd
  - technical-specification
  - conformance-checking
  - iteration-3
created: 2026-11-07
status: draft-approved
---

# 🛡️ PRD & Technical Design: Iteration 3
## Dedicated Conformance Checking & Declarative Audit Studio

**Status:** Plan Approved via `/grill-me`  
**Target Release:** Iteration 3  
**Architecture Style:** Dedicated Studio View (Celonis-style Separation)  

---

## 1. Executive Summary & Design Vision

Berdasarkan kesepakatan desain, fitur **Conformance Checking & SOP Audit** pada Iterasi 3 **tidak ditumpuk ke dalam kanvas peta proses (DFG) yang sudah ada**, melainkan dihadirkan sebagai **halaman/tampilan tersendiri (*Dedicated Conformance Studio View*)**.

Pemisahan ini mengadopsi standar industri terbaik (seperti **Celonis** dan **Apromore**), menjaga kanvas *Process Discovery* tetap bersih dan fokus pada visualisasi topologi alur, sementara *Conformance Studio* berfokus penuh pada:
1. **Zero-Baseline Exploration:** Pengguna dapat memulai dari kondisi tanpa acuan awal (*clean slate*).
2. **Declarative Rule Builder:** Menetapkan batasan bisnis secara visual dengan semantik yang jelas tanpa ambiguitas (*Directly Follows*, *Eventually Follows*, *Mandatory Existence*, *Forbidden Activity*, dan *SLA Thresholds*).
3. **Non-blocking Rule Validation:** Peringatan dini jika aturan berpotensi saling bertentangan tanpa membatasi kebebasan pengguna.
4. **Comprehensive Audit Analytics:** Perhitungan *Global Fitness Score*, rasio kasus patuh vs non-patuh, serta *Case Audit Roster* untuk melacak setiap pelanggaran hingga ke level kasus.

---

## 2. Navigasi & Arsitektur Antarmuka (UI Architecture)

### 2.1 Top View Switcher (`HeaderBar.tsx`)
Di bilah atas (*Header Bar*), ditambahkan toggle tampilan utama:
* 🗺️ **Process Discovery:** Tampilan peta DFG, pengatur waktu simulasi, slider ambang batas, dan sidebar varian (tampilan saat ini).
* 🛡️ **Conformance Audit:** Tampilan studio audit kepatuhan berbasis aturan deklaratif (tampilan baru Iterasi 3).
* 📋 **Raw Data:** Modal penampil data log mentah (sudah ada).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [Logo] Process Mining Studio | [🗺️ Process Discovery] [🛡️ Conformance Audit] | [Save]  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### 2.2 Layout Dedicated Conformance Studio

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ AUDIT KPI STRIP:                                                                       │
│ [ Overall Fitness: 84.2% ] [ Compliant Cases: 680 (68%) ] [ Non-Compliant: 320 (32%) ] │
│ [ Active Rules: 4 Rules ]  [ Total Violations: 412 ]                                   │
├────────────────────────────────────────────────────────────┬───────────────────────────┤
│ MAIN AUDIT WORKSPACE                                       │ RULE BUILDER DRAWER       │
│                                                            │                           │
│ [Tab: Active Rules Matrix]  [Tab: Case Audit Roster]       │ ➕ Tambah Aturan Baru     │
│ ────────────────────────────────────────────────────────── │ ───────────────────────── │
│ 1. [Mandatory] "Submit Form" wajib ada                     │ Tipe Aturan:              │
│    Status: ✅ 100% Compliant (0 violations)                │ [ Eventually Follows  v ] │
│                                                            │                           │
│ 2. [Eventually Follows] "Approve" harus sebelum "Disburse" │ Aktivitas Sumber:         │
│    Status: ⚠️ 88.5% Compliant (115 violations)             │ [ Approve Loan        v ] │
│                                                            │                           │
│ 3. [SLA] Max durasi "Submit" -> "Assess Risk" <= 48 Jam    │ Aktivitas Target:         │
│    Status: ❌ 62.0% Compliant (380 violations)             │ [ Disburse Funds      v ] │
│                                                            │                           │
│ ⚠️ Warning Banner (Non-blocking):                          │ [ Simpan Aturan ]         │
│ "Aturan #2 dan #4 memiliki potensi irisan sempit"          │                           │
└────────────────────────────────────────────────────────────┴───────────────────────────┘
```

---

## 3. Spesifikasi Fungsional Aturan Deklaratif (Rule Specifications)

### 3.1 Template Semantik Aturan (Unambiguous Semantics)
Untuk menghindari kebingungan pengguna (Concern #2), pilihan template aturan dibuat eksplisit:

| Tipe Aturan | Label UI | Definisi Matematika / Logika |
|---|---|---|
| **Directly Follows** | `[A] langsung diikuti oleh [B]` | Tidak boleh ada aktivitas lain di antara A dan B: $e_{i} = A \implies e_{i+1} = B$. |
| **Eventually Follows** | `[A] harus mendahului [B] (boleh ada langkah lain di antaranya)` | B hanya boleh terjadi jika sebelumnya sudah ada A: $\exists j > i \mid e_i = A \land e_j = B$. |
| **Mandatory Existence** | `[A] wajib ada di setiap kasus` | Kasus harus mengandung minimal satu kejadian A: $A \in \text{trace}$. |
| **Forbidden Activity** | `[A] dilarang keras terjadi` | Kasus tidak boleh mengandung aktivitas A sama sekali: $A \notin \text{trace}$. |
| **SLA / Max Duration** | `Jarak waktu dari [A] ke [B] maksimal [X] jam/hari` | $t(B) - t(A) \le T_{\text{max}}$. |

### 3.2 Non-Blocking Rule Validator (Pencegah Kontradiksi)
* Sistem menganalisis relasi antar-aturan sebelum kalkulasi audit dijalankan.
* Jika ditemukan aturan yang kontradiktif (misal: *A wajib ada* dan *A dilarang ada*):
  - Sistem menampilkan banner peringatan berwarna amber: `⚠️ Perhatian: Aturan #X dan #Y saling bertentangan.`
  - Pengguna **tetap diizinkan** melanjutkan kalkulasi tanpa paksaan pemblokiran (*warning, not enforcement*).

---

## 4. Struktur Data & Kontrak Teknis (Rust & TypeScript)

### 4.1 TypeScript Contract (`src/types/conformance.ts`)
```typescript
export type RuleType = 
  | 'directly_follows'
  | 'eventually_follows'
  | 'mandatory'
  | 'forbidden'
  | 'sla_max_duration';

export interface ConformanceRule {
  id: string;
  name: string;
  ruleType: RuleType;
  sourceActivity?: string;
  targetActivity?: string;
  maxDurationSeconds?: number;
  enabled: boolean;
}

export interface RuleViolation {
  ruleId: string;
  caseId: string;
  ruleName: string;
  description: string;
  severity: 'warning' | 'critical';
  timestamp?: string;
}

export interface CaseAuditRecord {
  caseId: string;
  isCompliant: boolean;
  fitnessScore: number;
  totalViolations: number;
  violatedRuleIds: string[];
  traceLength: number;
  durationSeconds: number;
}

export interface ConformanceAuditResult {
  overallFitnessScore: number;
  totalCases: number;
  compliantCasesCount: number;
  nonCompliantCasesCount: number;
  activeRulesCount: number;
  totalViolationsCount: number;
  ruleEvaluations: {
    ruleId: string;
    compliancePercentage: number;
    violationCount: number;
    affectedCaseIds: string[];
  }[];
  caseRecords: CaseAuditRecord[];
  warnings: string[];
}
```

### 4.2 Rust Conformance Engine (`src-tauri/src/conformance.rs`)
* **Kinerja:** Evaluasi linier $O(N)$ per trace menggunakan iterator berkinerja tinggi di Rust dengan paralelisasi `rayon`.
* **Formula Global Fitness Score:**
  $$\text{Global Fitness} = 1 - \frac{\sum \text{Violations}}{\sum \text{Evaluated Assertions}}$$
  (Jika tidak ada pelanggaran, skor adalah 100%).

---

## 5. Rencana Pentahapan Eksekusi (Execution Plan)

* **Tahap 1: Fondasi Navigasi & Tampilan Bersih (Clean Slate)**
  - Penambahan toggle tampilan di `HeaderBar.tsx`: `[Process Discovery]` vs `[Conformance Audit]`.
  - Halaman `ConformanceAuditStudio.tsx` dengan keadaan kosong (*empty state*) yang menyambut pengguna untuk mulai bereksplorasi.
* **Tahap 2: Visual Rule Builder & Non-blocking Validator**
  - Komponen laci pembangun aturan dengan dropdown semantik eksplisit.
  - Modul pendeteksi kontradiksi aturan (peringatan banner amber).
* **Tahap 3: Rust Conformance Compute Engine & Audit Studio Dashboard**
  - Command Tauri IPC `evaluate_conformance_rules`.
  - Tampilan *Audit KPI Strip*, *Active Rules Matrix*, dan *Case Audit Roster*.
* **Tahap 4 (Ditunda ke Backlog): Human-in-the-Loop Baseline Synthesis**
  - Mengonversi kelompok kasus patuh menjadi *Baseline Graph* resmi dengan konfirmasi pengguna (*HITL/ACC*).
