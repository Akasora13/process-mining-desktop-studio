/**
 * Process Mining Studio - Project State Persistence Service (.pms format).
 * Handles serialization, validation, backward/forward schema constraints,
 * and dual-environment file I/O (File System Access API + HTML5 Blob fallback).
 */

import type {
  PmsProjectFile,
  PmsActiveReferenceModel,
  FilterCriteria,
  MetricMode,
  DurationMetric,
  ProcessModelResult,
} from '../types/processMining';
import type {
  ConformanceRule,
  RuleType,
  WhitelistedException,
  BaselineVersionSnapshot,
} from '../types/conformance';
import {
  parseAndComputeDfg,
  ingestDatasetDuckDb,
  queryProcessModelDuckDb,
} from './tauriApi';

export const PMS_SCHEMA_VERSION = '2.0.0' as const;
export const PMS_SCHEMA_VERSION_V21 = '2.1.0' as const;
export const DUAL_MODE_THRESHOLD_BYTES = 25 * 1024 * 1024; // 25 MB

export const VALID_RULE_TYPES = new Set<RuleType>([
  'directly_follows',
  'eventually_follows',
  'mandatory',
  'forbidden',
  'sla_max_duration',
  'max_repetitions',
  'max_activity_occurrences',
  'max_transition_repeats',
  'forbidden_transition',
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

    const maxOccurrences =
      typeof ruleObj.maxOccurrences === 'number' &&
      Number.isFinite(ruleObj.maxOccurrences) &&
      ruleObj.maxOccurrences >= 1
        ? Math.floor(ruleObj.maxOccurrences)
        : undefined;

    const targetNodeId =
      typeof ruleObj.targetNodeId === 'string' && ruleObj.targetNodeId.trim()
        ? ruleObj.targetNodeId.trim()
        : undefined;

    const targetEdgeSource =
      typeof ruleObj.targetEdgeSource === 'string' && ruleObj.targetEdgeSource.trim()
        ? ruleObj.targetEdgeSource.trim()
        : undefined;

    const targetEdgeTarget =
      typeof ruleObj.targetEdgeTarget === 'string' && ruleObj.targetEdgeTarget.trim()
        ? ruleObj.targetEdgeTarget.trim()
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
      maxOccurrences,
      targetNodeId,
      targetEdgeSource,
      targetEdgeTarget,
      description,
      enabled: isEnabled,
      isEnabled,
      createdAt,
    });
  }

  return sanitized;
}

/**
 * Sanitizes and normalizes active reference model state for .pms serialization/deserialization.
 */
export function sanitizeActiveReferenceModel(raw: unknown): PmsActiveReferenceModel | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, any>;

  const validTypes = new Set(['rules', 'golden_variant', 'bpmn', 'synthesized_baseline']);
  if (!validTypes.has(obj.type)) return undefined;

  const type = obj.type as PmsActiveReferenceModel['type'];
  const modelName =
    typeof obj.modelName === 'string' && obj.modelName.trim() ? obj.modelName.trim() : undefined;
  const bpmnXml =
    typeof obj.bpmnXml === 'string' && obj.bpmnXml.trim() ? obj.bpmnXml : undefined;
  const variantActivities = Array.isArray(obj.variantActivities)
    ? obj.variantActivities.filter((a: unknown): a is string => typeof a === 'string' && Boolean(a.trim()))
    : undefined;

  let graph: PmsActiveReferenceModel['graph'] = undefined;
  if (obj.graph && typeof obj.graph === 'object') {
    const rawNodes = Array.isArray(obj.graph.nodes) ? obj.graph.nodes : [];
    const rawEdges = Array.isArray(obj.graph.edges) ? obj.graph.edges : [];

    const nodes = rawNodes
      .filter((n: any) => n && typeof n === 'object' && typeof n.id === 'string' && n.id.trim())
      .map((n: any) => ({
        id: String(n.id).trim(),
        label: typeof n.label === 'string' ? n.label.trim() : String(n.id).trim(),
        kind: n.kind === 'event' || n.kind === 'gateway' ? n.kind : 'task',
        eventSubKind: n.eventSubKind,
        gatewaySubKind: n.gatewaySubKind,
        stepIndex: typeof n.stepIndex === 'number' ? n.stepIndex : undefined,
        position:
          n.position &&
          typeof n.position === 'object' &&
          typeof n.position.x === 'number' &&
          typeof n.position.y === 'number'
            ? { x: n.position.x, y: n.position.y }
            : undefined,
      }));

    const nodeIds = new Set(nodes.map((n: { id: string }) => n.id));
    const edges = rawEdges
      .filter(
        (e: any) =>
          e &&
          typeof e === 'object' &&
          typeof e.id === 'string' &&
          e.id.trim() &&
          nodeIds.has(e.source) &&
          nodeIds.has(e.target)
      )
      .map((e: any) => ({
        id: String(e.id).trim(),
        source: String(e.source).trim(),
        target: String(e.target).trim(),
      }));

    if (nodes.length > 0) {
      graph = { nodes, edges };
    }
  }

  return {
    type,
    ...(modelName ? { modelName } : {}),
    ...(bpmnXml ? { bpmnXml } : {}),
    ...(variantActivities && variantActivities.length > 0 ? { variantActivities } : {}),
    ...(graph ? { graph } : {}),
  };
}

/**
 * Sanitizes and normalizes whitelisted audit exceptions for .pms serialization/deserialization.
 */
export function sanitizeWhitelistedExceptions(raw: unknown): WhitelistedException[] {
  if (!Array.isArray(raw)) return [];
  const sanitized: WhitelistedException[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, any>;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `wl_${Math.random().toString(36).slice(2, 9)}`;
    const type = obj.type === 'rule' || obj.type === 'deviation' ? obj.type : 'case';
    const reason =
      typeof obj.reason === 'string' && obj.reason.trim()
        ? obj.reason.trim()
        : 'Approved exception';
    const approvedBy =
      typeof obj.approvedBy === 'string' && obj.approvedBy.trim()
        ? obj.approvedBy.trim()
        : 'Auditor';
    const approvedAt =
      typeof obj.approvedAt === 'string' && obj.approvedAt.trim()
        ? obj.approvedAt.trim()
        : new Date().toISOString();

    sanitized.push({
      id,
      type,
      caseId: typeof obj.caseId === 'string' && obj.caseId.trim() ? obj.caseId.trim() : undefined,
      ruleId: typeof obj.ruleId === 'string' && obj.ruleId.trim() ? obj.ruleId.trim() : undefined,
      sourceActivity:
        typeof obj.sourceActivity === 'string' && obj.sourceActivity.trim()
          ? obj.sourceActivity.trim()
          : undefined,
      targetActivity:
        typeof obj.targetActivity === 'string' && obj.targetActivity.trim()
          ? obj.targetActivity.trim()
          : undefined,
      reason,
      approvedBy,
      approvedAt,
    });
  }
  return sanitized;
}

/**
 * Sanitizes and normalizes baseline version snapshots for .pms serialization/deserialization.
 */
export function sanitizeBaselineVersions(raw: unknown): BaselineVersionSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const sanitized: BaselineVersionSnapshot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, any>;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `v_${Math.random().toString(36).slice(2, 9)}`;
    const versionNumber =
      typeof obj.versionNumber === 'number' && Number.isFinite(obj.versionNumber)
        ? obj.versionNumber
        : 1;
    const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : `v${versionNumber}`;
    const description = typeof obj.description === 'string' ? obj.description.trim() : '';
    const committedAt =
      typeof obj.committedAt === 'string' && obj.committedAt.trim()
        ? obj.committedAt.trim()
        : new Date().toISOString();
    const committedBy =
      typeof obj.committedBy === 'string' && obj.committedBy.trim()
        ? obj.committedBy.trim()
        : 'Lead Auditor';
    const referenceType = ['rules', 'golden_variant', 'bpmn', 'synthesized_baseline'].includes(
      obj.referenceType
    )
      ? obj.referenceType
      : 'rules';

    const rawGraph =
      obj.modelGraph && typeof obj.modelGraph === 'object' ? obj.modelGraph : { nodes: [], edges: [] };
    const nodes = Array.isArray(rawGraph.nodes)
      ? rawGraph.nodes
          .filter((n: any) => n && typeof n === 'object' && typeof n.id === 'string' && n.id.trim())
          .map((n: any) => ({
            id: String(n.id).trim(),
            label: typeof n.label === 'string' ? n.label.trim() : String(n.id).trim(),
            kind: typeof n.kind === 'string' ? n.kind : 'task',
            x: typeof n.x === 'number' ? n.x : undefined,
            y: typeof n.y === 'number' ? n.y : undefined,
          }))
      : [];
    const edges = Array.isArray(rawGraph.edges)
      ? rawGraph.edges
          .filter((e: any) => e && typeof e === 'object' && typeof e.id === 'string' && e.id.trim() && e.source && e.target)
          .map((e: any) => ({
            id: String(e.id).trim(),
            source: String(e.source).trim(),
            target: String(e.target).trim(),
          }))
      : [];

    const rules = sanitizeConformanceRules(obj.rules);
    const whitelistedExceptions = sanitizeWhitelistedExceptions(obj.whitelistedExceptions);

    sanitized.push({
      id,
      versionNumber,
      name,
      description,
      committedAt,
      committedBy,
      referenceType,
      modelGraph: { nodes, edges },
      rules,
      whitelistedExceptions,
    });
  }
  return sanitized;
}

export interface SerializeProjectParams {
  name: string;
  filename: string;
  rawCsv?: string;
  datasetPath?: string;
  storageMode?: 'embedded' | 'external_path';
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
  /** Feature 28: Conformance Studio Active Reference Model Persistence */
  activeReferenceModel?: PmsActiveReferenceModel;
  /** Item #15: Whitelisted Exceptions Persistence */
  whitelistedExceptions?: WhitelistedException[];
  /** Item #15: Baseline Version Snapshots History */
  baselineVersions?: BaselineVersionSnapshot[];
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
  if (obj.version !== PMS_SCHEMA_VERSION && obj.version !== PMS_SCHEMA_VERSION_V21) {
    throw new Error(
      `Unsupported project schema version: '${obj.version}'. Expected ${PMS_SCHEMA_VERSION}.`
    );
  }

  // Check dataset object and rawCsv
  if (!obj.dataset || typeof obj.dataset !== 'object') {
    throw new Error('Invalid project file: dataset configuration is missing.');
  }

  const storageMode: 'embedded' | 'external_path' =
    obj.dataset.storageMode === 'external_path' ? 'external_path' : 'embedded';

  const rawCsv = obj.dataset.rawCsv;
  const datasetPath = obj.dataset.datasetPath;

  if (storageMode === 'external_path') {
    if (typeof datasetPath !== 'string' || !datasetPath.trim()) {
      throw new Error('Invalid project file: external dataset path is missing or empty.');
    }
  } else {
    if (typeof rawCsv !== 'string' || !rawCsv.trim()) {
      throw new Error('Invalid project file: raw CSV dataset is missing or empty.');
    }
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

  let sanitizedRefModel: PmsActiveReferenceModel | undefined = undefined;
  if (obj.activeReferenceModel !== undefined && obj.activeReferenceModel !== null) {
    sanitizedRefModel = sanitizeActiveReferenceModel(obj.activeReferenceModel);
  }

  let sanitizedWhitelist: WhitelistedException[] | undefined = undefined;
  if (obj.whitelistedExceptions !== undefined && obj.whitelistedExceptions !== null) {
    sanitizedWhitelist = sanitizeWhitelistedExceptions(obj.whitelistedExceptions);
  }

  let sanitizedVersions: BaselineVersionSnapshot[] | undefined = undefined;
  if (obj.baselineVersions !== undefined && obj.baselineVersions !== null) {
    sanitizedVersions = sanitizeBaselineVersions(obj.baselineVersions);
  }

  const project: PmsProjectFile = {
    version: obj.version === '2.1.0' ? '2.1.0' : '2.0.0',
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
      ...(rawCsv ? { rawCsv } : {}),
      ...(datasetPath ? { datasetPath } : {}),
      storageMode,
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
    ...(sanitizedRefModel ? { activeReferenceModel: sanitizedRefModel } : {}),
    ...(sanitizedWhitelist !== undefined && sanitizedWhitelist.length > 0
      ? { whitelistedExceptions: sanitizedWhitelist }
      : {}),
    ...(sanitizedVersions !== undefined && sanitizedVersions.length > 0
      ? { baselineVersions: sanitizedVersions }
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

  const isExternal =
    params.storageMode === 'external_path' ||
    (!params.storageMode &&
      params.datasetPath &&
      ((params.rawCsv?.length ?? 0) >= DUAL_MODE_THRESHOLD_BYTES || !params.rawCsv));

  const effectiveStorageMode: 'embedded' | 'external_path' = isExternal ? 'external_path' : 'embedded';
  const effectiveVersion = isExternal ? PMS_SCHEMA_VERSION_V21 : PMS_SCHEMA_VERSION;

  const project: PmsProjectFile = {
    version: effectiveVersion,
    name: params.name.trim() || 'Process Mining Project',
    savedAt: new Date().toISOString(),
    dataset: {
      filename: params.filename.trim() || 'event_log.csv',
      ...(effectiveStorageMode === 'embedded' ? { rawCsv: params.rawCsv || '' } : {}),
      ...(params.datasetPath ? { datasetPath: params.datasetPath } : {}),
      storageMode: effectiveStorageMode,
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
    ...(params.activeReferenceModel
      ? { activeReferenceModel: sanitizeActiveReferenceModel(params.activeReferenceModel) }
      : {}),
    ...(params.whitelistedExceptions && params.whitelistedExceptions.length > 0
      ? { whitelistedExceptions: sanitizeWhitelistedExceptions(params.whitelistedExceptions) }
      : {}),
    ...(params.baselineVersions && params.baselineVersions.length > 0
      ? { baselineVersions: sanitizeBaselineVersions(params.baselineVersions) }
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
  if (project.dataset.storageMode === 'external_path') {
    if (project.dataset.rawCsv && project.dataset.rawCsv.trim()) {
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

    if (project.dataset.datasetPath) {
      if (typeof window !== 'undefined' && ((window as any).__TAURI_INTERNALS__ || (window as any).__TAURI__)) {
        const diag = await ingestDatasetDuckDb({
          filePath: project.dataset.datasetPath,
          caseCol: project.dataset.columnMapping.caseId,
          activityCol: project.dataset.columnMapping.activity,
          timeCol: project.dataset.columnMapping.timestamp,
          resourceCol: project.dataset.columnMapping.resource,
          additionalCols: project.dataset.columnMapping.additionalColumns,
          datasetName: project.dataset.filename,
        });

        if (!diag.isSuccess) {
          throw new Error(`Failed to load external dataset: ${diag.message}`);
        }

        const model = await queryProcessModelDuckDb({
          activityPct: project.uiState.activityPct,
          pathPct: project.uiState.pathPct,
          selectedVariant: project.uiState.selectedVariantId,
          filterCriteria: project.filters,
        });

        return { model, project };
      } else {
        throw new Error(
          `External dataset file not found: '${project.dataset.datasetPath}'. Please re-locate the event log CSV.`
        );
      }
    }
  }

  const model = await parseAndComputeDfg({
    csvContent: project.dataset.rawCsv || '',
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
