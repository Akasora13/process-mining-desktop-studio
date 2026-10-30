import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  DfgNode,
  DfgEdge,
  TraceVariant,
  ProcessMiningSummary,
  ProcessModelResult,
  FilterParams,
  ParseCsvParams,
  EventRecord,
} from '../../src/types/processMining.js';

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
    return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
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
    return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
  }

  const days = totalSecs / 86400;
  return `${days.toFixed(1)}d`;
}

export function calculateMedian(durations: number[]): number {
  if (!durations || durations.length === 0) {
    return 0.0;
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const len = sorted.length;
  if (len % 2 === 1) {
    return sorted[Math.floor(len / 2)];
  }
  return (sorted[len / 2 - 1] + sorted[len / 2]) / 2.0;
}

export function parseFlexibleTimestamp(val: string): Date {
  let s = val.trim().replace(/^["']|["']$/g, '').trim();
  if (!s) {
    throw new Error('Empty timestamp');
  }

  // Pure digits: Unix epoch
  if (/^\d+$/.test(s)) {
    const num = parseInt(s, 10);
    if (s.length <= 10) {
      return new Date(num * 1000);
    }
    return new Date(num);
  }

  // 12-hour AM/PM formats
  // e.g. "2026-09-01 08:30:00 PM", "09/01/2026 02:15 PM"
  const ampmMatch = s.match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let [, p1, p2, p3, hStr, mStr, sStr, meridiem] = ampmMatch;
    let year = parseInt(p1, 10);
    let month = parseInt(p2, 10);
    let day = parseInt(p3, 10);
    if (p1.length <= 2 && p3.length === 4) {
      // mm/dd/yyyy or dd/mm/yyyy
      year = parseInt(p3, 10);
      month = parseInt(p1, 10);
      day = parseInt(p2, 10);
    }
    let hours = parseInt(hStr, 10);
    const minutes = parseInt(mStr, 10);
    const seconds = sStr ? parseInt(sStr, 10) : 0;
    if (meridiem.toUpperCase() === 'PM' && hours < 12) hours += 12;
    if (meridiem.toUpperCase() === 'AM' && hours === 12) hours = 0;
    return new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
  }

  // Normalize space before Z or offset
  if (s.includes(' ') && (s.endsWith('Z') || s.endsWith('z') || /[+-]\d{2}:?\d{2}$/.test(s))) {
    s = s.replace(' ', 'T');
  }

  // Try standard ISO Date.parse
  const parsed = Date.parse(s);
  if (!isNaN(parsed)) {
    return new Date(parsed);
  }

  // Common date-only "YYYY-MM-DD"
  const dateOnlyMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Date.UTC(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10), 0, 0, 0));
  }

  throw new Error(`Unable to parse timestamp: '${val}'`);
}

export function detectDelimiter(csvContent: string, caseCol: string, activityCol: string): string {
  // Strip BOM if present
  let clean = csvContent.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length === 0) return ',';

  const candidates = [',', ';', '\t', '|'];
  const targetCase = caseCol.trim().toLowerCase();
  const targetAct = activityCol.trim().toLowerCase();

  for (const delim of candidates) {
    const headers = lines[0].split(delim).map(h => h.trim().replace(/^["']|["']$/g, '').trim().toLowerCase());
    if (headers.includes(targetCase) && headers.includes(targetAct)) {
      return delim;
    }
  }

  // Frequency on first line fallback
  const firstLine = lines[0];
  let bestDelim = ',';
  let bestCount = -1;
  for (const delim of candidates) {
    const count = (firstLine.match(new RegExp(`\\${delim}`, 'g')) || []).length;
    if (count > bestCount) {
      bestCount = count;
      bestDelim = delim;
    }
  }

  return bestCount > 0 ? bestDelim : ',';
}

export function parseCsvToEvents(
  csvContent: string,
  caseCol: string,
  activityCol: string,
  timeCol: string
): EventRecord[] {
  let clean = csvContent.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  const delim = detectDelimiter(clean, caseCol, activityCol);
  const lines = clean.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) return [];

  // Parse header
  const headers = lines[0].split(delim).map(h => h.trim().replace(/^["']|["']$/g, '').trim());
  const caseIdx = headers.findIndex(h => h.toLowerCase() === caseCol.trim().toLowerCase());
  const actIdx = headers.findIndex(h => h.toLowerCase() === activityCol.trim().toLowerCase());
  const timeIdx = headers.findIndex(h => h.toLowerCase() === timeCol.trim().toLowerCase());

  if (caseIdx === -1) throw new Error(`Missing case column: '${caseCol}'`);
  if (actIdx === -1) throw new Error(`Missing activity column: '${activityCol}'`);
  if (timeIdx === -1) throw new Error(`Missing timestamp column: '${timeCol}'`);

  const events: EventRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delim).map(c => c.trim().replace(/^["']|["']$/g, '').trim());
    if (cols.length <= Math.max(caseIdx, actIdx, timeIdx)) continue;

    const caseId = cols[caseIdx];
    const activity = cols[actIdx];
    const timeRaw = cols[timeIdx];

    if (!caseId || !activity || !timeRaw) continue;

    const timestamp = parseFlexibleTimestamp(timeRaw);
    events.push({
      case_id: caseId,
      activity,
      timestamp,
    });
  }

  return events;
}

export function buildProcessModel(
  events: EventRecord[],
  activityPct = 1.0,
  pathPct = 1.0,
  selectedVariant: number | null = null
): ProcessModelResult {
  if (!events || events.length === 0) {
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

  // 1. Group events by case_id and sort chronologically
  const caseMap = new Map<string, EventRecord[]>();
  for (const ev of events) {
    if (!caseMap.has(ev.case_id)) {
      caseMap.set(ev.case_id, []);
    }
    caseMap.get(ev.case_id)!.push(ev);
  }

  const caseOrder: string[] = [];
  for (const [caseId, cEvents] of caseMap.entries()) {
    caseOrder.push(caseId);
    cEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  // 2. Compute trace variants
  // Variant signature -> { cases: string[], durations: number[] }
  const variantMap = new Map<string, { activities: string[]; cases: string[]; durations: number[] }>();

  let totalCaseDurationSum = 0;
  for (const [caseId, cEvents] of caseMap.entries()) {
    const actList = cEvents.map(e => e.activity);
    const key = actList.join('|||');
    const caseDuration = cEvents.length > 1
      ? Math.max(0, (cEvents[cEvents.length - 1].timestamp.getTime() - cEvents[0].timestamp.getTime()) / 1000)
      : 0;

    totalCaseDurationSum += caseDuration;

    if (!variantMap.has(key)) {
      variantMap.set(key, { activities: actList, cases: [], durations: [] });
    }
    const entry = variantMap.get(key)!;
    entry.cases.push(caseId);
    entry.durations.push(caseDuration);
  }

  const sortedVariants = Array.from(variantMap.values()).sort((a, b) => {
    if (b.cases.length !== a.cases.length) {
      return b.cases.length - a.cases.length;
    }
    return a.activities.join(' -> ').localeCompare(b.activities.join(' -> '));
  });

  const totalCases = caseMap.size;
  const traceVariants: TraceVariant[] = sortedVariants.map((v, idx) => {
    const avgDur = v.durations.reduce((acc, d) => acc + d, 0) / v.cases.length;
    return {
      id: idx + 1,
      activities: v.activities,
      case_count: v.cases.length,
      percentage: Number(((v.cases.length / totalCases) * 100).toFixed(2)),
      sample_case_ids: v.cases.slice(0, 10),
      avg_case_duration_seconds: Number(avgDur.toFixed(2)),
      human_avg_case_duration: formatDuration(avgDur),
    };
  });

  const avgCaseDuration = totalCases > 0 ? totalCaseDurationSum / totalCases : 0;
  const uniqueActivitiesAll = new Set(events.map(e => e.activity));

  const summary: ProcessMiningSummary = {
    total_cases: totalCases,
    total_events: events.length,
    total_activities: uniqueActivitiesAll.size,
    total_variants: traceVariants.length,
    avg_case_duration_seconds: Number(avgCaseDuration.toFixed(2)),
    human_avg_case_duration: formatDuration(avgCaseDuration),
  };

  // 3. Active cases based on selectedVariant
  let activeCases: Set<string>;
  if (selectedVariant !== null) {
    const foundVar = traceVariants.find(v => v.id === selectedVariant);
    if (foundVar) {
      const vEntry = sortedVariants[selectedVariant - 1];
      activeCases = new Set(vEntry.cases);
    } else {
      activeCases = new Set(caseOrder);
    }
  } else {
    activeCases = new Set(caseOrder);
  }

  // 4. Extract DFG nodes and transitions from active cases
  const nodeAbsFreq = new Map<string, number>();
  const nodeCaseSet = new Map<string, Set<string>>();
  const startActivities = new Set<string>();
  const endActivities = new Set<string>();
  const edgeDurations = new Map<string, number[]>();

  for (const caseId of caseOrder) {
    if (!activeCases.has(caseId)) continue;
    const cEvents = caseMap.get(caseId)!;
    if (cEvents.length === 0) continue;

    startActivities.add(cEvents[0].activity);
    endActivities.add(cEvents[cEvents.length - 1].activity);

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
      const dur = Math.max(0, (tgt.timestamp.getTime() - src.timestamp.getTime()) / 1000);
      const edgeKey = `${src.activity}->${tgt.activity}`;
      if (!edgeDurations.has(edgeKey)) {
        edgeDurations.set(edgeKey, []);
      }
      edgeDurations.get(edgeKey)!.push(dur);
    }
  }

  // 5. Filter activities by activityPct
  const candidateActivities = Array.from(nodeAbsFreq.keys()).sort((a, b) => {
    const freqA = nodeAbsFreq.get(a)!;
    const freqB = nodeAbsFreq.get(b)!;
    if (freqB !== freqA) return freqB - freqA;
    return a.localeCompare(b);
  });

  const nAct = candidateActivities.length;
  const clampedActPct = Number.isFinite(activityPct) ? Math.max(0, Math.min(1, activityPct)) : 1.0;
  let keepActCount = nAct === 0 ? 0 : Math.ceil(nAct * clampedActPct);
  keepActCount = Math.max(nAct > 0 ? 1 : 0, Math.min(nAct, keepActCount));

  const keptActivities = new Set(candidateActivities.slice(0, keepActCount));

  const nodes: DfgNode[] = candidateActivities.slice(0, keepActCount).map(act => ({
    id: act,
    label: act,
    absolute_frequency: nodeAbsFreq.get(act) || 0,
    case_frequency: nodeCaseSet.get(act)?.size || 0,
    is_start: startActivities.has(act),
    is_end: endActivities.has(act),
  }));

  // 6. Filter edges by pathPct and keptActivities
  const validEdges: DfgEdge[] = [];
  for (const [edgeKey, durations] of edgeDurations.entries()) {
    const [source, target] = edgeKey.split('->');
    if (keptActivities.has(source) && keptActivities.has(target)) {
      const freq = durations.length;
      const meanDur = durations.reduce((a, b) => a + b, 0) / freq;
      const medianDur = calculateMedian(durations);

      validEdges.push({
        id: edgeKey,
        source,
        target,
        frequency: freq,
        mean_duration_seconds: Number(meanDur.toFixed(2)),
        median_duration_seconds: Number(medianDur.toFixed(2)),
        human_mean_duration: formatDuration(meanDur),
        human_median_duration: formatDuration(medianDur),
      });
    }
  }

  validEdges.sort((a, b) => {
    if (b.frequency !== a.frequency) {
      return b.frequency - a.frequency;
    }
    return a.id.localeCompare(b.id);
  });

  const nEdges = validEdges.length;
  const clampedPathPct = Number.isFinite(pathPct) ? Math.max(0, Math.min(1, pathPct)) : 1.0;
  let keepEdgeCount = Math.round(nEdges * clampedPathPct);
  if (clampedPathPct > 0 && keepEdgeCount === 0 && nEdges > 0) {
    keepEdgeCount = 1;
  }
  keepEdgeCount = Math.min(nEdges, keepEdgeCount);

  const edges = validEdges.slice(0, keepEdgeCount);

  return {
    summary,
    nodes,
    edges,
    variants: traceVariants,
  };
}

export function loadSampleDatasetSync(params?: Partial<FilterParams>): ProcessModelResult {
  const filePath = path.resolve(process.cwd(), 'public/loan_application.csv');
  const csvContent = fs.readFileSync(filePath, 'utf-8');
  const events = parseCsvToEvents(csvContent, 'case_id', 'activity', 'timestamp');
  return buildProcessModel(
    events,
    params?.activityPct ?? 1.0,
    params?.pathPct ?? 1.0,
    params?.selectedVariant ?? null
  );
}

export async function invokeLoadSampleDataset(params?: Partial<FilterParams>): Promise<ProcessModelResult> {
  // If src/services/tauriApi.ts is available and exports loadSampleDataset, test it!
  try {
    const mod = await import('../../src/services/tauriApi.js');
    if (mod && typeof mod.loadSampleDataset === 'function') {
      return await mod.loadSampleDataset(params);
    }
  } catch {}
  return loadSampleDatasetSync(params);
}

export async function invokeParseAndComputeDfg(params: ParseCsvParams): Promise<ProcessModelResult> {
  try {
    const mod = await import('../../src/services/tauriApi.js');
    if (mod && typeof mod.parseAndComputeDfg === 'function') {
      return await mod.parseAndComputeDfg(params);
    }
  } catch {}

  const events = parseCsvToEvents(params.csvContent, params.caseCol, params.activityCol, params.timeCol);
  return buildProcessModel(events, params.activityPct, params.pathPct, params.selectedVariant);
}
