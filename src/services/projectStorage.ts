/**
 * Process Mining Studio - Project State Persistence Service (.pms format).
 * Handles serialization, validation, backward/forward schema constraints,
 * and dual-environment file I/O (File System Access API + HTML5 Blob fallback).
 */

import type {
  PmsProjectFile,
  FilterCriteria,
  MetricMode,
  DurationMetric,
  ProcessModelResult,
} from '../types/processMining';
import type { ConformanceRule, RuleType } from '../types/conformance';
import { parseAndComputeDfg } from './tauriApi';

export const PMS_SCHEMA_VERSION = '2.0.0' as const;

export const VALID_RULE_TYPES = new Set<RuleType>([
  'directly_follows',
  'eventually_follows',
  'mandatory',
  'forbidden',
  'sla_max_duration',
]);

/**
 * Sanitizes and normalizes an array of conformance rules for .pms serialization/deserialization.
 * Drops null/undefined or non-object entries, assigns fallback IDs, validates RuleType,
 * and normalizes dual-accessor aliases (sourceActivity/activityA, targetActivity/activityB, enabled/isEnabled).
 */
export function sanitizeConformanceRules(rules: unknown): ConformanceRule[] {
  if (!Array.isArray(rules)) return [];
  const sanitized: ConformanceRule[] = [];

  for (const r of rules) {
    if (!r || typeof r !== 'object') continue;
    const ruleObj = r as Record<string, any>;

    const id =
      typeof ruleObj.id === 'string' && ruleObj.id.trim()
        ? ruleObj.id.trim()
        : `rule_${Math.random().toString(36).slice(2, 9)}`;

    const name =
      typeof ruleObj.name === 'string' && ruleObj.name.trim()
        ? ruleObj.name.trim()
        : 'Untitled Rule';

    const ruleType: RuleType = VALID_RULE_TYPES.has(ruleObj.ruleType)
      ? ruleObj.ruleType
      : 'mandatory';

    const source =
      typeof ruleObj.sourceActivity === 'string' && ruleObj.sourceActivity.trim()
        ? ruleObj.sourceActivity.trim()
        : typeof ruleObj.activityA === 'string' && ruleObj.activityA.trim()
        ? ruleObj.activityA.trim()
        : undefined;

    const target =
      typeof ruleObj.targetActivity === 'string' && ruleObj.targetActivity.trim()
        ? ruleObj.targetActivity.trim()
        : typeof ruleObj.activityB === 'string' && ruleObj.activityB.trim()
        ? ruleObj.activityB.trim()
        : undefined;

    const maxDurationSeconds =
      typeof ruleObj.maxDurationSeconds === 'number' &&
      Number.isFinite(ruleObj.maxDurationSeconds) &&
      ruleObj.maxDurationSeconds > 0
        ? ruleObj.maxDurationSeconds
        : undefined;

    const minOccurrences =
      typeof ruleObj.minOccurrences === 'number' &&
      Number.isFinite(ruleObj.minOccurrences) &&
      ruleObj.minOccurrences >= 1
        ? Math.floor(ruleObj.minOccurrences)
        : undefined;

    const isEnabled =
      ruleObj.isEnabled !== undefined
        ? Boolean(ruleObj.isEnabled)
        : ruleObj.enabled !== undefined
        ? Boolean(ruleObj.enabled)
        : true;

    const description =
      typeof ruleObj.description === 'string' && ruleObj.description.trim()
        ? ruleObj.description.trim()
        : undefined;

    const createdAt =
      typeof ruleObj.createdAt === 'number' && Number.isFinite(ruleObj.createdAt)
        ? ruleObj.createdAt
        : Date.now();

    sanitized.push({
      id,
      name,
      ruleType,
      sourceActivity: source,
      activityA: source,
      targetActivity: target,
      activityB: target,
      maxDurationSeconds,
      minOccurrences,
      description,
      enabled: isEnabled,
      isEnabled,
      createdAt,
    });
  }

  return sanitized;
}

export interface SerializeProjectParams {
  name: string;
  filename: string;
  rawCsv: string;
  columnMapping: {
    caseId: string;
    activity: string;
    timestamp: string;
    resource?: string | string[];
    additionalColumns?: string[];
  };
  filters?: FilterCriteria;
  uiState: {
    activityPct: number;
    pathPct: number;
    metricMode?: MetricMode;
    durationMetric?: DurationMetric;
    selectedVariantId?: number | null;
    uiVersion?: string;
  };
  /** Iteration 3: Conformance Rules State Persistence */
  conformanceRules?: ConformanceRule[];
}

/**
 * Sanitizes graph slider percentages.
 * Invariant: Non-finite inputs (NaN, ±Inf) fallback to 1.0; numbers outside [0.0, 1.0] are clamped.
 */
function sanitizePercentage(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || Number.isNaN(val)) {
    return 1.0;
  }
  return Math.min(1.0, Math.max(0.0, val));
}

/**
 * Normalizes metric mode to modern Iteration 2 conventions ('frequency' | 'time').
 * Transparently upgrades legacy 'performance' mode to 'time'.
 */
function sanitizeMetricMode(mode: unknown): 'frequency' | 'time' {
  if (mode === 'performance' || mode === 'time') {
    return 'time';
  }
  return 'frequency';
}

/**
 * Enforces duration metric invariant.
 * Prioritizes median duration over mean as default outlier-resilient metric.
 */
function sanitizeDurationMetric(metric: unknown): 'median' | 'mean' {
  if (metric === 'mean') {
    return 'mean';
  }
  return 'median';
}

/**
 * Validates any parsed object against PmsProjectFile schema v2.0.0.
 * Throws a descriptive Error identifying the exact failure condition if validation fails.
 */
export function validatePmsProject(data: unknown): PmsProjectFile {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid project file: expected a JSON object.');
  }

  const obj = data as Record<string, any>;

  // Check version invariant
  if (obj.version !== PMS_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported project schema version: '${obj.version}'. Expected ${PMS_SCHEMA_VERSION}.`
    );
  }

  // Check dataset object and rawCsv
  if (!obj.dataset || typeof obj.dataset !== 'object') {
    throw new Error('Invalid project file: dataset configuration is missing.');
  }

  const rawCsv = obj.dataset.rawCsv;
  if (typeof rawCsv !== 'string' || !rawCsv.trim()) {
    throw new Error('Invalid project file: raw CSV dataset is missing or empty.');
  }

  // Check column mapping
  const columnMapping = obj.dataset.columnMapping;
  if (!columnMapping || typeof columnMapping !== 'object') {
    throw new Error(
      'Invalid project file: missing required column mappings (caseId, activity, timestamp).'
    );
  }

  const { caseId, activity, timestamp } = columnMapping;
  if (
    !caseId ||
    typeof caseId !== 'string' ||
    !caseId.trim() ||
    !activity ||
    typeof activity !== 'string' ||
    !activity.trim() ||
    !timestamp ||
    typeof timestamp !== 'string' ||
    !timestamp.trim()
  ) {
    throw new Error(
      'Invalid project file: missing required column mappings (caseId, activity, timestamp).'
    );
  }

  const uiState = obj.uiState || {};
  const sanitizedUiState = {
    activityPct: sanitizePercentage(uiState.activityPct),
    pathPct: sanitizePercentage(uiState.pathPct),
    metricMode: sanitizeMetricMode(uiState.metricMode),
    durationMetric: sanitizeDurationMetric(uiState.durationMetric),
    selectedVariantId:
      typeof uiState.selectedVariantId === 'number' ? uiState.selectedVariantId : null,
    uiVersion:
      uiState.uiVersion === 'celonis'
        ? 'celonis'
        : uiState.uiVersion === 'baseline'
        ? 'baseline'
        : undefined,
  };

  // Validate optional conformance rules without rejecting files lacking them
  let sanitizedRules: ConformanceRule[] | undefined = undefined;
  if (obj.conformanceRules !== undefined && obj.conformanceRules !== null) {
    if (Array.isArray(obj.conformanceRules)) {
      sanitizedRules = sanitizeConformanceRules(obj.conformanceRules);
    } else {
      // Graceful fallback for non-array conformanceRules
      sanitizedRules = [];
    }
  }

  const project: PmsProjectFile = {
    version: PMS_SCHEMA_VERSION,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Process Mining Project',
    savedAt:
      typeof obj.savedAt === 'string' && obj.savedAt.trim()
        ? obj.savedAt
        : new Date().toISOString(),
    dataset: {
      filename:
        typeof obj.dataset.filename === 'string' && obj.dataset.filename.trim()
          ? obj.dataset.filename.trim()
          : 'event_log.csv',
      rawCsv,
      columnMapping: {
        caseId: caseId.trim(),
        activity: activity.trim(),
        timestamp: timestamp.trim(),
        resource:
          Array.isArray(columnMapping.resource)
            ? columnMapping.resource.filter((r: unknown): r is string => typeof r === 'string' && Boolean(r.trim()))
            : typeof columnMapping.resource === 'string' && columnMapping.resource.trim()
            ? columnMapping.resource.trim()
            : undefined,
        additionalColumns:
          Array.isArray(columnMapping.additionalColumns)
            ? columnMapping.additionalColumns.filter((c: unknown): c is string => typeof c === 'string' && Boolean(c.trim()))
            : undefined,
      },
    },
    filters: obj.filters && typeof obj.filters === 'object' ? obj.filters : {},
    uiState: sanitizedUiState,
    ...(sanitizedRules !== undefined && sanitizedRules.length > 0
      ? { conformanceRules: sanitizedRules }
      : {}),
  };

  return project;
}

/**
 * Serializes project parameters into formatted .pms JSON text.
 */
export function serializeProject(params: SerializeProjectParams): string {
  const uiState = {
    activityPct: sanitizePercentage(params.uiState.activityPct),
    pathPct: sanitizePercentage(params.uiState.pathPct),
    metricMode: sanitizeMetricMode(params.uiState.metricMode),
    durationMetric: sanitizeDurationMetric(params.uiState.durationMetric),
    selectedVariantId: params.uiState.selectedVariantId ?? null,
    uiVersion: params.uiState.uiVersion,
  };

  const project: PmsProjectFile = {
    version: PMS_SCHEMA_VERSION,
    name: params.name.trim() || 'Process Mining Project',
    savedAt: new Date().toISOString(),
    dataset: {
      filename: params.filename.trim() || 'event_log.csv',
      rawCsv: params.rawCsv,
      columnMapping: {
        caseId: params.columnMapping.caseId.trim(),
        activity: params.columnMapping.activity.trim(),
        timestamp: params.columnMapping.timestamp.trim(),
        resource: Array.isArray(params.columnMapping.resource)
          ? params.columnMapping.resource.map((r) => r.trim()).filter(Boolean)
          : params.columnMapping.resource?.trim() || undefined,
        additionalColumns: Array.isArray(params.columnMapping.additionalColumns)
          ? params.columnMapping.additionalColumns.map((c) => c.trim()).filter(Boolean)
          : undefined,
      },
    },
    filters: params.filters || {},
    uiState,
    ...(params.conformanceRules && params.conformanceRules.length > 0
      ? { conformanceRules: sanitizeConformanceRules(params.conformanceRules) }
      : {}),
  };

  validatePmsProject(project);

  return JSON.stringify(project, null, 2);
}

/**
 * Parses and validates raw JSON text into a strongly typed PmsProjectFile.
 */
export function deserializeProject(jsonContent: string): PmsProjectFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonContent);
  } catch {
    throw new Error('Invalid project file: Malformed JSON syntax.');
  }
  return validatePmsProject(parsed);
}

/**
 * Formats a clean default project name based on the dataset filename and timestamp.
 * e.g. "loan_application.csv" -> "Loan Application (2026-10-31 14:30)"
 */
export function generateDefaultProjectName(filename?: string, now?: Date): string {
  const d = now ?? new Date();
  const dateStr = d.toISOString().slice(0, 10);
  const timeStr = d.toISOString().slice(11, 16);
  const timestampStr = `${dateStr} ${timeStr}`;

  if (!filename || !filename.trim()) {
    return `Process Mining Project (${timestampStr})`;
  }

  // Strip file extension
  const base = filename.trim().replace(/\.[^/.]+$/, '');
  if (!base) {
    return `Process Mining Project (${timestampStr})`;
  }

  // Replace underscores and hyphens with spaces, capitalize words
  const words = base
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));

  const cleanName = words.join(' ');
  return `${cleanName} (${timestampStr})`;
}

/**
 * Re-instantiates the process model from a loaded project file,
 * re-applying column mapping, filters, sliders, and variant selections.
 */
export async function loadProjectModel(
  project: PmsProjectFile
): Promise<{ model: ProcessModelResult; project: PmsProjectFile }> {
  const model = await parseAndComputeDfg({
    csvContent: project.dataset.rawCsv,
    caseCol: project.dataset.columnMapping.caseId,
    activityCol: project.dataset.columnMapping.activity,
    timeCol: project.dataset.columnMapping.timestamp,
    resourceCol: project.dataset.columnMapping.resource,
    additionalCols: project.dataset.columnMapping.additionalColumns,
    activityPct: project.uiState.activityPct,
    pathPct: project.uiState.pathPct,
    selectedVariant: project.uiState.selectedVariantId,
    filterCriteria: project.filters,
    smartSliders: true,
  });

  return { model, project };
}

/**
 * Saves a .pms project file using native File System Access API or HTML5 Blob download fallback.
 */
export async function exportProjectToFile(
  project: PmsProjectFile,
  suggestedFilename?: string
): Promise<void> {
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const filename = suggestedFilename || `${safeName || 'process_project'}.pms`;
  const jsonText = JSON.stringify(project, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json' });

  // 1. Try File System Access API (Chromium / Tauri WebView2)
  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: 'Process Mining Studio Project (*.pms)',
            accept: { 'application/json': ['.pms', '.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        // User cancelled file dialog
        return;
      }
      // Other errors fall through to HTML5 download fallback
    }
  }

  // 2. Fallback to HTML5 Blob download
  if (typeof document !== 'undefined') {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

/**
 * Prompts user to select a .pms file, reads its text, and parses it.
 * Returns null if the user cancels the picker dialog.
 */
export async function importProjectFromFile(): Promise<PmsProjectFile | null> {
  // 1. Try File System Access API
  if (typeof window !== 'undefined' && 'showOpenFilePicker' in window) {
    try {
      const [handle] = await (window as any).showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Process Mining Studio Project (*.pms, *.json)',
            accept: { 'application/json': ['.pms', '.json'] },
          },
        ],
      });
      const file = await handle.getFile();
      const text = await file.text();
      return deserializeProject(text);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return null;
      }
      // Fallback on error
    }
  }

  // 2. Fallback to HTML file input
  if (typeof document === 'undefined') {
    return null;
  }

  return new Promise<PmsProjectFile | null>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pms,.json';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.onchange = async () => {
      try {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        const text = await file.text();
        const project = deserializeProject(text);
        resolve(project);
      } catch (err) {
        reject(err);
      } finally {
        if (input.parentNode) {
          document.body.removeChild(input);
        }
      }
    };

    input.oncancel = () => {
      if (input.parentNode) {
        document.body.removeChild(input);
      }
      resolve(null);
    };

    input.click();
  });
}
