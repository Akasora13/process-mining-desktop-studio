---
title: Data Dictionary & Sample Dataset - Loan Application
type: data-dictionary
version: 1.0.0
status: active
created: 2026-10-30
tags:
  - dataset
  - loan-application
  - event-log
  - process-mining
---

# 📊 Data Dictionary & Sample Dataset
## Dataset: Pengajuan Pinjaman (`loan_application.csv`)

> [!NOTE]
> File data sampel ini tersimpan di:
> - [`public/loan_application.csv`](file:///d:/Antigravity%20Project%20Space/Process%20Mining%20Prototype/public/loan_application.csv)
> - [`src-tauri/sample_data/loan_application.csv`](file:///d:/Antigravity%20Project%20Space/Process%20Mining%20Prototype/src-tauri/sample_data/loan_application.csv)

---

## 1. Skema Kolom Event Log

| Nama Kolom | Tipe Data | Kategori | Deskripsi | Contoh Nilai |
| :--- | :--- | :--- | :--- | :--- |
| `case_id` | String | Identitas Kasus (Wajib) | ID unik permohonan pinjaman nasabah. | `CASE-101`, `CASE-102` |
| `activity` | String | Nama Tahapan (Wajib) | Nama aktivitas/tugas bisnis yang dicatat sistem. | `Submit Application`, `Check Credit Score` |
| `timestamp` | Datetime | Waktu Event (Wajib) | Waktu penyelesaian aktivitas (`YYYY-MM-DD HH:MM:SS`). | `2026-09-01 08:30:00` |
| `resource` | String | Aktor / Eksekutor (Opsional) | Petugas, departemen, atau sub-sistem yang mengeksekusi tugas. | `Alice (Ops)`, `Charlie (Risk Analyst)`, `System` |
| `loan_amount`| Numerik | Atribut Kasus (Opsional) | Nilai nominal pinjaman yang diajukan nasabah. | `15000`, `50000`, `75000` |

---

## 2. Katalog Aktivitas Bisnis

| Aktivitas | Peran / Tim | Deskripsi Fungsi |
| :--- | :--- | :--- |
| **`Submit Application`** | Sistem / Nasabah | Pengajuan awal formulir pinjaman secara online. |
| **`Verify Identity & Documents`** | Operasional (Alice/Bob) | Verifikasi keabsahan KTP, NPWP, slip gaji, dan dokumen pendukung. |
| **`Request Additional Documents`** | Operasional / Manajer | Permintaan revisi dokumen jika terdapat berkas yang tidak lengkap (*Rework Trigger*). |
| **`Check Credit Score`** | Automated Bureau | Pengecekan riwayat kredit debitur (SLIK OJK / Credit Bureau). |
| **`Assess Loan Risk`** | Analis Risiko (Charlie/Emma) | Analisis kemampuan bayar, rasio hutang (*DSR*), dan skor risiko kredit. |
| **`Manager Approval`** | Branch Manager (David) | Peninjauan dan tanda tangan persetujuan limit oleh pimpinan cabang. |
| **`Approve Loan`** | Branch Manager | Status persetujuan resmi pinjaman. |
| **`Reject Loan`** | Sistem / Manajer | Penolakan permohonan pinjaman karena skor kredit buruk atau risiko tinggi. |
| **`Send Loan Offer`** | Sistem | Pengiriman surat penawaran kredit (SPK) dan rincian bunga ke nasabah. |
| **`Customer Accepted Offer`** | Nasabah | Nasabah menyetujui syarat pinjaman. |
| **`Customer Declined Offer`** | Nasabah | Nasabah membatalkan/menolak syarat pinjaman yang ditawarkan. |
| **`Disburse Funds`** | Payment Gateway | Pencairan dana pinjaman langsung ke rekening nasabah. |
| **`Cancel Application`** | Sistem | Penutupan berkas permohonan yang dibatalkan. |

---

## 3. Ringkasan Varian Kasus dalam Dataset Sampel

| Varian # | Pola Aktivitas Utama | Jumlah Kasus | Karakteristik |
| :--- | :--- | :--- | :--- |
| **Varian 1** *(Happy Path Standard)* | Submit $\to$ Verify $\to$ Check Credit $\to$ Risk Assess $\to$ Mgr Approval $\to$ Approve $\to$ Send Offer $\to$ Accepted $\to$ Disburse | 7 kasus (46.7%) | Jalur standar proses normal tanpa kendala dokumen. |
| **Varian 2** *(Rework Loop Dokumen)* | Submit $\to$ Verify $\to$ **Request Docs $\to$ Verify** $\to$ Check Credit $\to$ Risk Assess $\to$ Mgr Approval $\to$ Approve $\to$ Send Offer $\to$ Accepted $\to$ Disburse | 2 kasus (13.3%) | Terjadi revisi kelengkapan dokumen sebelum analisis risiko. |
| **Varian 3** *(Penolakan Otomatis)* | Submit $\to$ Verify $\to$ Check Credit $\to$ **Reject Loan** | 2 kasus (13.3%) | Riwayat kredit buruk, permohonan langsung ditolak otomatis. |
| **Varian 4** *(Batal oleh Nasabah)* | Submit $\to$ Verify $\to$ Check Credit $\to$ Risk Assess $\to$ Mgr Approval $\to$ Approve $\to$ Send Offer $\to$ **Declined $\to$ Cancel** | 2 kasus (13.3%) | Nasabah tidak sepakat dengan bunga/tenor pada penawaran. |
| **Varian 5** *(Rework Loop Manajer)* | Submit $\to$ Verify $\to$ Check Credit $\to$ Risk Assess $\to$ Mgr Approval $\to$ **Request Docs $\to$ Verify $\to$ Risk Assess $\to$ Mgr Approval** $\to$ Approve $\to$ Disburse | 1 kasus (6.7%) | Manajer cabang meminta dokumen tambahan saat approval akhir. |
| **Varian 6** *(Penolakan Manual Manajer)* | Submit $\to$ Verify $\to$ Check Credit $\to$ Risk Assess $\to$ Mgr Approval $\to$ **Reject Loan** | 1 kasus (6.7%) | Pinjaman limit besar ($60,000) ditolak oleh manajer cabang. |

---

## 4. Bottleneck yang Sengaja Ditanamkan

* **Titik Bottleneck:** Transisi dari **`Assess Loan Risk` $\to$ `Manager Approval`**.
* **Observasi Waktu:**
  * Langkah operasional lain rata-rata selesai dalam **15 menit hingga 2 jam**.
  * Waktu tunggu menuju `Manager Approval` memakan waktu **48 hingga 96 jam (2–4 hari)**.
* **Hasil di Aplikasi:** Pada mode visualisasi *Performance/Duration*, garis panah transisi ini akan menyala merah pekat dengan label median durasi sekitar **2.5 - 3.2 days**, dengan mudah mengidentifikasi area inefisiensi kepada pengguna.
