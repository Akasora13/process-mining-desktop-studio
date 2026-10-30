/**
 * Tauri IPC bridge and browser fallback engine for Process Mining Desktop Studio.
 * Seamlessly switches between native Tauri IPC commands and client-side execution.
 */

import { invoke } from '@tauri-apps/api/core';
import type {
  DfgEdge,
  DfgNode,
  EventRecord,
  FilterParams,
  ParseCsvParams,
  ProcessMiningSummary,
  ProcessModelResult,
  TraceVariant,
} from '../types/processMining';

export type * from '../types/processMining';

/**
 * Embedded sample dataset fallback matching `public/loan_application.csv`.
 * Ensures 100% functionality even in offline or file:// browser environments.
 */
export const DEFAULT_SAMPLE_CSV = `case_id,activity,timestamp,resource,loan_amount
CASE-101,Submit Application,2026-09-01 08:30:00,System,15000
CASE-101,Verify Identity & Documents,2026-09-01 09:15:00,Alice (Ops),15000
CASE-101,Check Credit Score,2026-09-01 09:20:00,Automated Credit Bureau,15000
CASE-101,Assess Loan Risk,2026-09-01 11:00:00,Charlie (Risk Analyst),15000
CASE-101,Manager Approval,2026-09-03 14:30:00,David (Branch Manager),15000
CASE-101,Approve Loan,2026-09-03 14:45:00,David (Branch Manager),15000
CASE-101,Send Loan Offer,2026-09-03 15:00:00,System,15000
CASE-101,Customer Accepted Offer,2026-09-04 10:20:00,Customer Portal,15000
CASE-101,Disburse Funds,2026-09-04 11:00:00,Payment Gateway,15000
CASE-102,Submit Application,2026-09-01 09:00:00,System,50000
CASE-102,Verify Identity & Documents,2026-09-01 10:30:00,Bob (Ops),50000
CASE-102,Check Credit Score,2026-09-01 10:35:00,Automated Credit Bureau,50000
CASE-102,Assess Loan Risk,2026-09-01 14:00:00,Emma (Senior Risk),50000
CASE-102,Manager Approval,2026-09-04 16:00:00,David (Branch Manager),50000
CASE-102,Approve Loan,2026-09-04 16:15:00,David (Branch Manager),50000
CASE-102,Send Loan Offer,2026-09-04 16:30:00,System,50000
CASE-102,Customer Accepted Offer,2026-09-05 09:00:00,Customer Portal,50000
CASE-102,Disburse Funds,2026-09-05 09:45:00,Payment Gateway,50000
CASE-103,Submit Application,2026-09-01 10:00:00,System,8000
CASE-103,Verify Identity & Documents,2026-09-01 11:15:00,Alice (Ops),8000
CASE-103,Check Credit Score,2026-09-01 11:20:00,Automated Credit Bureau,8000
CASE-103,Assess Loan Risk,2026-09-01 13:00:00,Charlie (Risk Analyst),8000
CASE-103,Manager Approval,2026-09-03 11:00:00,David (Branch Manager),8000
CASE-103,Approve Loan,2026-09-03 11:10:00,David (Branch Manager),8000
CASE-103,Send Loan Offer,2026-09-03 11:30:00,System,8000
CASE-103,Customer Declined Offer,2026-09-04 14:00:00,Customer Portal,8000
CASE-103,Cancel Application,2026-09-04 14:15:00,System,8000
CASE-104,Submit Application,2026-09-01 11:00:00,System,25000
CASE-104,Verify Identity & Documents,2026-09-01 13:00:00,Bob (Ops),25000
CASE-104,Request Additional Documents,2026-09-01 13:30:00,Bob (Ops),25000
CASE-104,Verify Identity & Documents,2026-09-02 10:00:00,Bob (Ops),25000
CASE-104,Check Credit Score,2026-09-02 10:10:00,Automated Credit Bureau,25000
CASE-104,Assess Loan Risk,2026-09-02 14:00:00,Charlie (Risk Analyst),25000
CASE-104,Manager Approval,2026-09-05 09:30:00,David (Branch Manager),25000
CASE-104,Approve Loan,2026-09-05 09:45:00,David (Branch Manager),25000
CASE-104,Send Loan Offer,2026-09-05 10:00:00,System,25000
CASE-104,Customer Accepted Offer,2026-09-06 11:00:00,Customer Portal,25000
CASE-104,Disburse Funds,2026-09-06 11:30:00,Payment Gateway,25000
CASE-105,Submit Application,2026-09-01 13:00:00,System,12000
CASE-105,Verify Identity & Documents,2026-09-01 14:00:00,Alice (Ops),12000
CASE-105,Check Credit Score,2026-09-01 14:05:00,Automated Credit Bureau,12000
CASE-105,Reject Loan,2026-09-01 14:10:00,Automated Risk Rule Engine,12000
CASE-106,Submit Application,2026-09-02 08:45:00,System,30000
CASE-106,Verify Identity & Documents,2026-09-02 09:30:00,Alice (Ops),30000
CASE-106,Check Credit Score,2026-09-02 09:35:00,Automated Credit Bureau,30000
CASE-106,Assess Loan Risk,2026-09-02 11:15:00,Emma (Senior Risk),30000
CASE-106,Manager Approval,2026-09-05 15:00:00,David (Branch Manager),30000
CASE-106,Approve Loan,2026-09-05 15:20:00,David (Branch Manager),30000
CASE-106,Send Loan Offer,2026-09-05 15:40:00,System,30000
CASE-106,Customer Accepted Offer,2026-09-07 10:15:00,Customer Portal,30000
CASE-106,Disburse Funds,2026-09-07 10:45:00,Payment Gateway,30000
CASE-107,Submit Application,2026-09-02 10:00:00,System,75000
CASE-107,Verify Identity & Documents,2026-09-02 11:00:00,Bob (Ops),75000
CASE-107,Check Credit Score,2026-09-02 11:05:00,Automated Credit Bureau,75000
CASE-107,Assess Loan Risk,2026-09-02 15:00:00,Emma (Senior Risk),75000
CASE-107,Manager Approval,2026-09-06 14:00:00,David (Branch Manager),75000
CASE-107,Request Additional Documents,2026-09-06 14:30:00,David (Branch Manager),75000
CASE-107,Verify Identity & Documents,2026-09-08 09:00:00,Bob (Ops),75000
CASE-107,Assess Loan Risk,2026-09-08 11:00:00,Emma (Senior Risk),75000
CASE-107,Manager Approval,2026-09-09 10:00:00,David (Branch Manager),75000
CASE-107,Approve Loan,2026-09-09 10:15:00,David (Branch Manager),75000
CASE-107,Send Loan Offer,2026-09-09 10:30:00,System,75000
CASE-107,Customer Accepted Offer,2026-09-10 13:00:00,Customer Portal,75000
CASE-107,Disburse Funds,2026-09-10 13:40:00,Payment Gateway,75000
CASE-108,Submit Application,2026-09-02 13:30:00,System,5000
CASE-108,Verify Identity & Documents,2026-09-02 14:15:00,Alice (Ops),5000
CASE-108,Check Credit Score,2026-09-02 14:20:00,Automated Credit Bureau,5000
CASE-108,Reject Loan,2026-09-02 14:25:00,Automated Risk Rule Engine,5000
CASE-109,Submit Application,2026-09-03 08:30:00,System,18000
CASE-109,Verify Identity & Documents,2026-09-03 09:15:00,Bob (Ops),18000
CASE-109,Check Credit Score,2026-09-03 09:20:00,Automated Credit Bureau,18000
CASE-109,Assess Loan Risk,2026-09-03 11:00:00,Charlie (Risk Analyst),18000
CASE-109,Manager Approval,2026-09-06 11:30:00,David (Branch Manager),18000
CASE-109,Approve Loan,2026-09-06 11:45:00,David (Branch Manager),18000
CASE-109,Send Loan Offer,2026-09-06 12:00:00,System,18000
CASE-109,Customer Accepted Offer,2026-09-07 09:30:00,Customer Portal,18000
CASE-109,Disburse Funds,2026-09-07 10:00:00,Payment Gateway,18000
CASE-110,Submit Application,2026-09-03 10:00:00,System,22000
CASE-110,Verify Identity & Documents,2026-09-03 11:00:00,Alice (Ops),22000
CASE-110,Check Credit Score,2026-09-03 11:05:00,Automated Credit Bureau,22000
CASE-110,Assess Loan Risk,2026-09-03 14:00:00,Charlie (Risk Analyst),22000
CASE-110,Manager Approval,2026-09-06 16:00:00,David (Branch Manager),22000
CASE-110,Approve Loan,2026-09-06 16:15:00,David (Branch Manager),22000
CASE-110,Send Loan Offer,2026-09-06 16:30:00,System,22000
CASE-110,Customer Accepted Offer,2026-09-08 14:00:00,Customer Portal,22000
CASE-110,Disburse Funds,2026-09-08 14:30:00,Payment Gateway,22000
CASE-111,Submit Application,2026-09-03 13:00:00,System,60000
CASE-111,Verify Identity & Documents,2026-09-03 14:00:00,Bob (Ops),60000
CASE-111,Check Credit Score,2026-09-03 14:10:00,Automated Credit Bureau,60000
CASE-111,Assess Loan Risk,2026-09-03 16:30:00,Emma (Senior Risk),60000
CASE-111,Manager Approval,2026-09-07 11:00:00,David (Branch Manager),60000
CASE-111,Reject Loan,2026-09-07 11:15:00,David (Branch Manager),60000
CASE-112,Submit Application,2026-09-04 09:00:00,System,10000
CASE-112,Verify Identity & Documents,2026-09-04 10:00:00,Alice (Ops),10000
CASE-112,Check Credit Score,2026-09-04 10:05:00,Automated Credit Bureau,10000
CASE-112,Assess Loan Risk,2026-09-04 11:30:00,Charlie (Risk Analyst),10000
CASE-112,Manager Approval,2026-09-07 14:00:00,David (Branch Manager),10000
CASE-112,Approve Loan,2026-09-07 14:10:00,David (Branch Manager),10000
CASE-112,Send Loan Offer,2026-09-07 14:30:00,System,10000
CASE-112,Customer Accepted Offer,2026-09-08 10:00:00,Customer Portal,10000
CASE-112,Disburse Funds,2026-09-08 10:30:00,Payment Gateway,10000
CASE-113,Submit Application,2026-09-04 11:00:00,System,14000
CASE-113,Verify Identity & Documents,2026-09-04 12:00:00,Bob (Ops),14000
CASE-113,Check Credit Score,2026-09-04 12:05:00,Automated Credit Bureau,14000
CASE-113,Assess Loan Risk,2026-09-04 14:00:00,Charlie (Risk Analyst),14000
CASE-113,Manager Approval,2026-09-07 16:30:00,David (Branch Manager),14000
CASE-113,Approve Loan,2026-09-07 16:40:00,David (Branch Manager),14000
CASE-113,Send Loan Offer,2026-09-07 17:00:00,System,14000
CASE-113,Customer Declined Offer,2026-09-09 11:00:00,Customer Portal,14000
CASE-113,Cancel Application,2026-09-09 11:15:00,System,14000
CASE-114,Submit Application,2026-09-05 08:30:00,System,20000
CASE-114,Verify Identity & Documents,2026-09-05 09:15:00,Alice (Ops),20000
CASE-114,Check Credit Score,2026-09-05 09:20:00,Automated Credit Bureau,20000
CASE-114,Assess Loan Risk,2026-09-05 11:00:00,Charlie (Risk Analyst),20000
CASE-114,Manager Approval,2026-09-08 14:00:00,David (Branch Manager),20000
CASE-114,Approve Loan,2026-09-08 14:15:00,David (Branch Manager),20000
CASE-114,Send Loan Offer,2026-09-08 14:30:00,System,20000
CASE-114,Customer Accepted Offer,2026-09-09 15:00:00,Customer Portal,20000
CASE-114,Disburse Funds,2026-09-09 15:30:00,Payment Gateway,20000
CASE-115,Submit Application,2026-09-05 10:00:00,System,35000
CASE-115,Verify Identity & Documents,2026-09-05 11:00:00,Bob (Ops),35000
CASE-115,Request Additional Documents,2026-09-05 11:30:00,Bob (Ops),35000
CASE-115,Verify Identity & Documents,2026-09-07 09:00:00,Bob (Ops),35000
CASE-115,Check Credit Score,2026-09-07 09:10:00,Automated Credit Bureau,35000
CASE-115,Assess Loan Risk,2026-09-07 14:00:00,Emma (Senior Risk),35000
CASE-115,Manager Approval,2026-09-10 10:00:00,David (Branch Manager),35000
CASE-115,Approve Loan,2026-09-10 10:15:00,David (Branch Manager),35000
CASE-115,Send Loan Offer,2026-09-10 10:30:00,System,35000
CASE-115,Customer Accepted Offer,2026-09-11 11:00:00,Customer Portal,35000
CASE-115,Disburse Funds,2026-09-11 11:30:00,Payment Gateway,35000`;

/**
 * Checks if the application is running inside a Tauri runtime environment.
 */
export function isTauriEnvironment(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return Boolean(
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ ||
    (window as unknown as { __TAURI__?: unknown }).__TAURI__
  );
}

/**
 * Strips quotes and trims whitespace from a string.
 */
function cleanStr(s: string): string {
  return s.trim().replace(/^["'](.*)["']$/, '$1').trim();
}

/**
 * Formats a duration in seconds into human-readable representation:
 * e.g. "30s", "45m", "4h 15m", "3.2d".
 * Mirrors Rust `format_duration` in `src-tauri/src/process_mining.rs`.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0s';
  }

  const totalSecs = Math.round(seconds);
  if (totalSecs < 60) {
    return `${totalSecs}s`;
  }

  if (totalSecs < 3600) {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    if (secs === 0) {
      return `${mins}m`;
    }
    return `${mins}m ${secs}s`;
  }

  if (totalSecs < 86400) {
    let hours = Math.floor(totalSecs / 3600);
    const remSecs = totalSecs % 3600;
    let mins = Math.round(remSecs / 60);
    if (mins === 60) {
      hours += 1;
      mins = 0;
    }
    if (hours >= 24) {
      const days = totalSecs / 86400;
      return `${days.toFixed(1)}d`;
    }
    if (mins === 0) {
      return `${hours}h`;
    }
    return `${hours}h ${mins}m`;
  }

  const days = totalSecs / 86400;
  return `${days.toFixed(1)}d`;
}

/**
 * Computes median value of an array of durations.
 * Mirrors Rust `calculate_median` in `src-tauri/src/process_mining.rs`.
 */
export function calculateMedian(durations: number[]): number {
  if (durations.length === 0) {
    return 0.0;
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const len = sorted.length;
  if (len % 2 === 1) {
    return sorted[Math.floor(len / 2)];
  }
  return (sorted[Math.floor(len / 2) - 1] + sorted[Math.floor(len / 2)]) / 2.0;
}

/**
 * Parses flexible timestamp formats:
 * - Unix epoch (seconds <= 10 digits, milliseconds <= 13 digits)
 * - ISO8601 / RFC3339 ("YYYY-MM-DDTHH:mm:ssZ" / "YYYY-MM-DD HH:mm:ssZ")
 * - Standard 24h: "YYYY-MM-DD HH:mm:ss[.SSS]", "YYYY/MM/DD HH:mm:ss", "DD/MM/YYYY HH:mm:ss"
 * - 12h AM/PM formats: "YYYY-MM-DD hh:mm:ss AM/PM", "MM/DD/YYYY hh:mm:ss AM/PM"
 * - Date-only formats: "YYYY-MM-DD", "DD/MM/YYYY" (defaulting to 00:00:00)
 */
export function parseFlexibleTimestamp(val: string): Date {
  const s = cleanStr(val);
  if (!s) {
    throw new Error('Empty timestamp');
  }

  // 1. Unix epoch
  if (/^\d+$/.test(s)) {
    const epoch = parseInt(s, 10);
    if (s.length <= 10 && epoch > 0) {
      return new Date(epoch * 1000);
    }
    if (s.length <= 13 && epoch > 0) {
      return new Date(epoch);
    }
  }

  // 2. RFC3339 / ISO8601 with space before timezone: "2026-09-01 08:30:00Z"
  if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const iso = s.replace(' ', 'T');
    const d = new Date(iso);
    if (!isNaN(d.getTime())) return d;
  }

  // 3. 12-hour AM/PM formats
  const ampmRegex = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(AM|PM)$/i;
  const ampmMatch = s.match(ampmRegex);
  if (ampmMatch) {
    const p1 = parseInt(ampmMatch[1], 10);
    const p2 = parseInt(ampmMatch[2], 10);
    const p3 = parseInt(ampmMatch[3], 10);
    let hours = ampmMatch[4] ? parseInt(ampmMatch[4], 10) : 0;
    const minutes = ampmMatch[5] ? parseInt(ampmMatch[5], 10) : 0;
    const seconds = ampmMatch[6] ? parseInt(ampmMatch[6], 10) : 0;
    const ms = ampmMatch[7] ? parseInt(ampmMatch[7].padEnd(3, '0').slice(0, 3), 10) : 0;
    const isPM = ampmMatch[8].toUpperCase() === 'PM';

    if (isPM && hours < 12) hours += 12;
    if (!isPM && hours === 12) hours = 0;

    let year = 0;
    let month = 0;
    let day = 0;
    if (p1 > 1000) {
      year = p1;
      month = p2 - 1;
      day = p3;
    } else if (p3 > 1000) {
      year = p3;
      if (p1 > 12) {
        day = p1;
        month = p2 - 1;
      } else {
        month = p1 - 1;
        day = p2;
      }
    }
    const d = new Date(year, month, day, hours, minutes, seconds, ms);
    if (!isNaN(d.getTime())) return d;
  }

  // 4. ISO8601 / standard YYYY-MM-DD [HH:mm[:ss[.SSS]]]
  const ymdRegex = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?(?:(Z)|([+-]\d{2}(?::?\d{2})?))?$/i;
  const ymdMatch = s.match(ymdRegex);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const hours = ymdMatch[4] ? parseInt(ymdMatch[4], 10) : 0;
    const minutes = ymdMatch[5] ? parseInt(ymdMatch[5], 10) : 0;
    const seconds = ymdMatch[6] ? parseInt(ymdMatch[6], 10) : 0;
    const ms = ymdMatch[7] ? parseInt(ymdMatch[7].padEnd(3, '0').slice(0, 3), 10) : 0;
    const isUtc = Boolean(ymdMatch[8]);
    const offset = ymdMatch[9];

    if (isUtc) {
      return new Date(Date.UTC(year, month, day, hours, minutes, seconds, ms));
    }
    if (offset) {
      const d = new Date(s.replace(' ', 'T'));
      if (!isNaN(d.getTime())) return d;
    } else {
      const d = new Date(year, month, day, hours, minutes, seconds, ms);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 5. Day-First or Month-First: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyRegex = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/;
  const dmyMatch = s.match(dmyRegex);
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    const hours = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
    const minutes = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const seconds = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
    const ms = dmyMatch[7] ? parseInt(dmyMatch[7].padEnd(3, '0').slice(0, 3), 10) : 0;

    let day = p1;
    let month = p2 - 1;
    if (p1 <= 12 && p2 > 12) {
      month = p1 - 1;
      day = p2;
    }
    const d = new Date(year, month, day, hours, minutes, seconds, ms);
    if (!isNaN(d.getTime())) return d;
  }

  // 6. Generic JS Date.parse fallback
  const parsed = Date.parse(s);
  if (!isNaN(parsed)) {
    return new Date(parsed);
  }

  throw new Error(`Unable to parse timestamp: '${s}'`);
}

/**
 * Detects the delimiter (',', ';', '\t', '|') from CSV content.
 * Mirrors Rust `detect_delimiter` in `src-tauri/src/process_mining.rs`.
 */
export function detectDelimiter(csvContent: string, caseCol: string, activityCol: string): string {
  const clean = csvContent.replace(/^\uFEFF/, '').trimStart();
  const candidates = [',', ';', '\t', '|'];
  const firstLine = clean.split(/\r?\n/).find(l => l.trim().length > 0) || '';

  const targetCase = cleanStr(caseCol).toLowerCase();
  const targetAct = cleanStr(activityCol).toLowerCase();

  // 1. If candidate delimiter parses headers containing case_col & activity_col, use it!
  for (const delim of candidates) {
    const tokens = firstLine.split(delim).map(t => cleanStr(t).toLowerCase());
    if (tokens.includes(targetCase) && tokens.includes(targetAct)) {
      return delim;
    }
  }

  // 2. Frequency fallback on the first line
  let bestDelim = ',';
  let maxCount = 0;
  for (const delim of candidates) {
    let count = 0;
    for (let i = 0; i < firstLine.length; i++) {
      if (firstLine[i] === delim) {
        count++;
      }
    }
    if (count > maxCount) {
      maxCount = count;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

/**
 * Robust RFC-4180 CSV parser supporting quoted values, escaped quotes, and multiple delimiters.
 */
export function parseCsvRows(csvContent: string, delimiter: string): string[][] {
  const clean = csvContent.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < clean.length && clean[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === delimiter) {
        currentRow.push(cleanStr(currentCell));
        currentCell = '';
      } else if (char === '\r') {
        if (i + 1 < clean.length && clean[i + 1] === '\n') {
          i++;
        }
        currentRow.push(cleanStr(currentCell));
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else if (char === '\n') {
        currentRow.push(cleanStr(currentCell));
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(cleanStr(currentCell));
    rows.push(currentRow);
  }

  return rows.filter(row => row.some(cell => cell.length > 0));
}

/**
 * Parses raw CSV string into strongly typed EventRecords.
 * Mirrors Rust `parse_csv_to_events` in `src-tauri/src/process_mining.rs`.
 */
export function parseCsvToEvents(
  csvContent: string,
  caseCol: string,
  activityCol: string,
  timeCol: string
): EventRecord[] {
  const delimiter = detectDelimiter(csvContent, caseCol, activityCol);
  const rows = parseCsvRows(csvContent, delimiter);

  if (rows.length === 0) {
    throw new Error('CSV headers are empty');
  }

  const headers = rows[0];

  const findColIndex = (name: string): number => {
    const target = cleanStr(name);
    const targetLower = target.toLowerCase();
    const exact = headers.findIndex(h => cleanStr(h) === target);
    if (exact !== -1) return exact;
    return headers.findIndex(h => cleanStr(h).toLowerCase() === targetLower);
  };

  const caseIdx = findColIndex(caseCol);
  if (caseIdx === -1) {
    throw new Error(`Case column '${caseCol}' not found in CSV headers: [${headers.join(', ')}]`);
  }

  const actIdx = findColIndex(activityCol);
  if (actIdx === -1) {
    throw new Error(`Activity column '${activityCol}' not found in CSV headers: [${headers.join(', ')}]`);
  }

  const timeIdx = findColIndex(timeCol);
  if (timeIdx === -1) {
    throw new Error(`Timestamp column '${timeCol}' not found in CSV headers: [${headers.join(', ')}]`);
  }

  let resourceIdx = findColIndex('resource');
  if (resourceIdx === -1) resourceIdx = findColIndex('org:resource');
  if (resourceIdx === -1) resourceIdx = findColIndex('user');

  const records: EventRecord[] = [];
  const dataRows = rows.slice(1);

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    const rowNum = r + 2;

    const caseId = row[caseIdx] ? cleanStr(row[caseIdx]) : '';
    const activity = row[actIdx] ? cleanStr(row[actIdx]) : '';
    const timeStr = row[timeIdx] ? cleanStr(row[timeIdx]) : '';

    if (!caseId && !activity && !timeStr) {
      continue;
    }

    if (!caseId) {
      throw new Error(`Row ${rowNum}: Missing case_id`);
    }
    if (!activity) {
      throw new Error(`Row ${rowNum}: Missing activity`);
    }
    if (!timeStr) {
      throw new Error(`Row ${rowNum}: Missing timestamp`);
    }

    let timestamp: Date;
    try {
      timestamp = parseFlexibleTimestamp(timeStr);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`Row ${rowNum}: ${msg}`);
    }

    const resource = resourceIdx !== -1 && row[resourceIdx] ? cleanStr(row[resourceIdx]) : undefined;

    records.push({
      case_id: caseId,
      activity,
      timestamp,
      resource: resource || undefined,
    });
  }

  return records;
}

function compareStringArrays(a: string[], b: string[]): number {
  const minLen = Math.min(a.length, b.length);
  for (let i = 0; i < minLen; i++) {
    const cmp = a[i].localeCompare(b[i]);
    if (cmp !== 0) return cmp;
  }
  return a.length - b.length;
}

/**
 * Builds the complete process model (nodes, edges, variants, summary).
 * Implements filtering by activityPct, pathPct, and selectedVariant.
 * Mirrors Rust `build_process_model` in `src-tauri/src/process_mining.rs`.
 */
export function buildProcessModel(
  events: EventRecord[],
  activityPct: number,
  pathPct: number,
  selectedVariant: number | null
): ProcessModelResult {
  if (events.length === 0) {
    return {
      summary: {
        total_cases: 0,
        total_events: 0,
        total_activities: 0,
        total_variants: 0,
        avg_case_duration_seconds: 0,
        human_avg_case_duration: '0s',
      },
      nodes: [],
      edges: [],
      variants: [],
    };
  }

  // 1. Group events by case_id, preserving encounter order
  const caseOrder: string[] = [];
  const caseEventsMap = new Map<string, EventRecord[]>();

  for (const ev of events) {
    if (!caseEventsMap.has(ev.case_id)) {
      caseOrder.push(ev.case_id);
      caseEventsMap.set(ev.case_id, []);
    }
    caseEventsMap.get(ev.case_id)!.push(ev);
  }

  // 2. Sort each case's events chronologically (stable sort)
  for (const cEvents of caseEventsMap.values()) {
    cEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  // 3. Extract variants and calculate case durations across ALL cases
  // Key: JSON representation of activities array
  const variantGroups = new Map<string, { trace: string[]; caseIds: string[]; durations: number[] }>();
  const allCaseDurations: number[] = [];
  const uniqueActivitiesSet = new Set<string>();

  for (const caseId of caseOrder) {
    const cEvents = caseEventsMap.get(caseId)!;
    const trace = cEvents.map(e => e.activity);
    for (const act of trace) {
      uniqueActivitiesSet.add(act);
    }

    let caseDuration = 0;
    if (cEvents.length > 1) {
      const startT = cEvents[0].timestamp.getTime();
      const endT = cEvents[cEvents.length - 1].timestamp.getTime();
      caseDuration = Math.max(0, (endT - startT) / 1000.0);
    }

    allCaseDurations.push(caseDuration);

    const traceKey = JSON.stringify(trace);
    let group = variantGroups.get(traceKey);
    if (!group) {
      group = { trace, caseIds: [], durations: [] };
      variantGroups.set(traceKey, group);
    }
    group.caseIds.push(caseId);
    group.durations.push(caseDuration);
  }

  const totalCases = caseOrder.length;
  const totalEvents = events.length;
  const totalActivities = uniqueActivitiesSet.size;
  const totalVariants = variantGroups.size;

  const avgCaseDurationSeconds =
    totalCases > 0 ? allCaseDurations.reduce((a, b) => a + b, 0) / totalCases : 0;
  const humanAvgCaseDuration = formatDuration(avgCaseDurationSeconds);

  const summary: ProcessMiningSummary = {
    total_cases: totalCases,
    total_events: totalEvents,
    total_activities: totalActivities,
    total_variants: totalVariants,
    avg_case_duration_seconds: avgCaseDurationSeconds,
    human_avg_case_duration: humanAvgCaseDuration,
  };

  // Sort variants by case count descending, then trace length ascending, then trace contents
  const sortedVariantsRaw = Array.from(variantGroups.values());
  sortedVariantsRaw.sort((a, b) => {
    const countDiff = b.caseIds.length - a.caseIds.length;
    if (countDiff !== 0) return countDiff;
    const lenDiff = a.trace.length - b.trace.length;
    if (lenDiff !== 0) return lenDiff;
    return compareStringArrays(a.trace, b.trace);
  });

  const variants: TraceVariant[] = [];
  const variantAllCaseIds = new Map<number, Set<string>>();

  for (let idx = 0; idx < sortedVariantsRaw.length; idx++) {
    const item = sortedVariantsRaw[idx];
    const variantId = idx + 1;
    const caseCount = item.caseIds.length;
    const percentage = totalCases > 0 ? (caseCount / totalCases) * 100.0 : 0;
    const avgDur =
      item.durations.length > 0 ? item.durations.reduce((a, b) => a + b, 0) / item.durations.length : 0;
    const sampleCaseIds = item.caseIds.slice(0, 10);

    variantAllCaseIds.set(variantId, new Set(item.caseIds));

    variants.push({
      id: variantId,
      activities: item.trace,
      case_count: caseCount,
      percentage,
      sample_case_ids: sampleCaseIds,
      avg_case_duration_seconds: avgDur,
      human_avg_case_duration: formatDuration(avgDur),
    });
  }

  // 4. Determine active cases based on `selectedVariant`
  let activeCaseIds: Set<string>;
  if (selectedVariant !== null && selectedVariant !== undefined) {
    const variantSet = variantAllCaseIds.get(selectedVariant);
    if (variantSet) {
      activeCaseIds = variantSet;
    } else {
      activeCaseIds = new Set(caseOrder);
    }
  } else {
    activeCaseIds = new Set(caseOrder);
  }

  // 5. Extract DFG nodes and transitions from active cases
  const nodeAbsFreq = new Map<string, number>();
  const nodeCaseSet = new Map<string, Set<string>>();
  const startActivities = new Set<string>();
  const endActivities = new Set<string>();
  const edgeDurations = new Map<string, { source: string; target: string; durations: number[] }>();

  for (const caseId of caseOrder) {
    if (!activeCaseIds.has(caseId)) {
      continue;
    }
    const cEvents = caseEventsMap.get(caseId)!;
    if (cEvents.length === 0) {
      continue;
    }

    const firstAct = cEvents[0].activity;
    const lastAct = cEvents[cEvents.length - 1].activity;
    startActivities.add(firstAct);
    endActivities.add(lastAct);

    for (const ev of cEvents) {
      nodeAbsFreq.set(ev.activity, (nodeAbsFreq.get(ev.activity) || 0) + 1);
      if (!nodeCaseSet.has(ev.activity)) {
        nodeCaseSet.set(ev.activity, new Set());
      }
      nodeCaseSet.get(ev.activity)!.add(caseId);
    }

    for (let i = 0; i < cEvents.length - 1; i++) {
      const src = cEvents[i];
      const tgt = cEvents[i + 1];
      const delta = Math.max(0, (tgt.timestamp.getTime() - src.timestamp.getTime()) / 1000.0);
      const edgeKey = `${src.activity}->${tgt.activity}`;

      let edgeItem = edgeDurations.get(edgeKey);
      if (!edgeItem) {
        edgeItem = { source: src.activity, target: tgt.activity, durations: [] };
        edgeDurations.set(edgeKey, edgeItem);
      }
      edgeItem.durations.push(delta);
    }
  }

  // 6. Filter activities based on `activityPct`
  const candidateActivities = Array.from(nodeAbsFreq.keys());
  candidateActivities.sort((a, b) => {
    const freqDiff = (nodeAbsFreq.get(b) || 0) - (nodeAbsFreq.get(a) || 0);
    if (freqDiff !== 0) return freqDiff;
    return a.localeCompare(b);
  });

  const nAct = candidateActivities.length;
  const clampedActPct = Number.isFinite(activityPct) ? Math.min(1.0, Math.max(0.0, activityPct)) : 1.0;
  let keepActCount = nAct === 0 ? 0 : Math.ceil(nAct * clampedActPct);
  keepActCount = Math.min(nAct, Math.max(nAct > 0 ? 1 : 0, keepActCount));

  const keptActivities = new Set(candidateActivities.slice(0, keepActCount));

  const nodes: DfgNode[] = candidateActivities.slice(0, keepActCount).map(act => ({
    id: act,
    label: act,
    absolute_frequency: nodeAbsFreq.get(act) || 0,
    case_frequency: nodeCaseSet.get(act)?.size || 0,
    is_start: startActivities.has(act),
    is_end: endActivities.has(act),
  }));

  // 7. Filter edges based on `pathPct` and `keptActivities`
  const validEdges: DfgEdge[] = [];
  for (const [edgeKey, { source, target, durations }] of edgeDurations.entries()) {
    if (keptActivities.has(source) && keptActivities.has(target)) {
      const freq = durations.length;
      const meanDur = durations.reduce((acc, d) => acc + d, 0) / freq;
      const medianDur = calculateMedian(durations);

      validEdges.push({
        id: edgeKey,
        source,
        target,
        frequency: freq,
        mean_duration_seconds: meanDur,
        median_duration_seconds: medianDur,
        human_mean_duration: formatDuration(meanDur),
        human_median_duration: formatDuration(medianDur),
      });
    }
  }

  validEdges.sort((a, b) => {
    const freqDiff = b.frequency - a.frequency;
    if (freqDiff !== 0) return freqDiff;
    return a.id.localeCompare(b.id);
  });

  const nEdges = validEdges.length;
  const clampedPathPct = Number.isFinite(pathPct) ? Math.min(1.0, Math.max(0.0, pathPct)) : 1.0;
  let keepEdgeCount = Math.round(nEdges * clampedPathPct);
  if (clampedPathPct > 0.0 && keepEdgeCount === 0 && nEdges > 0) {
    keepEdgeCount = 1;
  }
  keepEdgeCount = Math.min(nEdges, keepEdgeCount);

  const edges = validEdges.slice(0, keepEdgeCount);

  return {
    summary,
    nodes,
    edges,
    variants,
  };
}

/**
 * Loads the loan application sample dataset.
 * In Tauri: invokes 'load_sample_dataset'.
 * In Browser: fetches '/loan_application.csv' or uses embedded default dataset and parses genuinely.
 */
export async function loadSampleDataset(params?: Partial<FilterParams>): Promise<ProcessModelResult> {
  const filterParams: FilterParams = {
    activityPct: params?.activityPct ?? 1.0,
    pathPct: params?.pathPct ?? 1.0,
    selectedVariant: params?.selectedVariant ?? null,
  };

  if (isTauriEnvironment()) {
    try {
      return await invoke<ProcessModelResult>('load_sample_dataset', {
        activityPct: filterParams.activityPct,
        pathPct: filterParams.pathPct,
        selectedVariant: filterParams.selectedVariant,
      });
    } catch (err) {
      console.warn('Tauri invoke load_sample_dataset failed, falling back to browser engine:', err);
    }
  }

  let csvContent = DEFAULT_SAMPLE_CSV;
  if (typeof fetch === 'function') {
    try {
      const response = await fetch('/loan_application.csv');
      if (response.ok) {
        csvContent = await response.text();
      }
    } catch {
      // In offline / restricted sandbox environments, use DEFAULT_SAMPLE_CSV
    }
  }

  return parseAndComputeDfg({
    csvContent,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    ...filterParams,
  });
}

/**
 * Parses user CSV and computes the Directly-Follows Graph.
 * In Tauri: invokes 'parse_and_compute_dfg'.
 * In Browser: genuinely parses CSV, sorts chronologically, and computes DFG with statistics.
 */
export async function parseAndComputeDfg(params: ParseCsvParams): Promise<ProcessModelResult> {
  if (isTauriEnvironment()) {
    try {
      return await invoke<ProcessModelResult>('parse_and_compute_dfg', {
        csvContent: params.csvContent,
        caseCol: params.caseCol,
        activityCol: params.activityCol,
        timeCol: params.timeCol,
        activityPct: params.activityPct,
        pathPct: params.pathPct,
        selectedVariant: params.selectedVariant,
      });
    } catch (err) {
      console.warn('Tauri invoke parse_and_compute_dfg failed, falling back to browser engine:', err);
    }
  }

  const events = parseCsvToEvents(params.csvContent, params.caseCol, params.activityCol, params.timeCol);
  return buildProcessModel(events, params.activityPct, params.pathPct, params.selectedVariant);
}
