import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  CaseTransitionTiming,
  DfgNode,
  DfgEdge,
  EdgeDetailMetrics,
  NodeDetailMetrics,
  SimulationToken,
  TraceVariant,
  ProcessMiningSummary,
  ProcessModelResult,
  FilterCriteria,
  FilterParams,
  ParseCsvParams,
  EventRecord,
  AttributeDistribution,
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
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (char === '\r') {
        if (i + 1 < clean.length && clean[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else if (char === '\n') {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

export function parseCsvToEvents(
  csvContent: string,
  caseCol: string,
  activityCol: string,
  timeCol: string,
  resourceCol?: string | string[],
  additionalCols?: string[]
): EventRecord[] {
  let clean = csvContent.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  const delim = detectDelimiter(clean, caseCol, activityCol);
  const rows = parseCsvRows(clean, delim);
  if (rows.length < 2) return [];

  // Parse header
  const headers = rows[0].map(h => h.trim().replace(/^["']|["']$/g, '').trim());
  const caseIdx = headers.findIndex(h => h.toLowerCase() === caseCol.trim().toLowerCase());
  const actIdx = headers.findIndex(h => h.toLowerCase() === activityCol.trim().toLowerCase());
  const timeIdx = headers.findIndex(h => h.toLowerCase() === timeCol.trim().toLowerCase());

  if (caseIdx === -1) throw new Error(`Missing case column: '${caseCol}'`);
  if (actIdx === -1) throw new Error(`Missing activity column: '${activityCol}'`);
  if (timeIdx === -1) throw new Error(`Missing timestamp column: '${timeCol}'`);

  const rawResourceCols = Array.isArray(resourceCol)
    ? resourceCol
    : resourceCol
    ? resourceCol.split(/[,;]/).map(s => s.trim()).filter(Boolean)
    : [];

  const resourceIndices: number[] = [];
  for (const rc of rawResourceCols) {
    const idx = headers.findIndex(h => h.toLowerCase() === rc.toLowerCase());
    if (idx !== -1 && !resourceIndices.includes(idx)) {
      resourceIndices.push(idx);
    }
  }

  if (resourceIndices.length === 0) {
    for (const cand of ['resource', 'org:resource', 'user', 'role', 'staff_or_station']) {
      const idx = headers.findIndex(h => h.toLowerCase() === cand);
      if (idx !== -1 && !resourceIndices.includes(idx)) {
        resourceIndices.push(idx);
        break;
      }
    }
  }

  // Discover all custom attribute column indices
  const attributeIndices: { name: string; idx: number }[] = [];
  for (let i = 0; i < headers.length; i++) {
    if (i !== caseIdx && i !== actIdx && i !== timeIdx && !resourceIndices.includes(i)) {
      const colName = headers[i];
      if (colName) {
        if (!additionalCols || additionalCols.length === 0 || additionalCols.some(c => c.toLowerCase() === colName.toLowerCase())) {
          attributeIndices.push({ name: colName, idx: i });
        }
      }
    }
  }

  const events: EventRecord[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i].map(c => c.trim().replace(/^["']|["']$/g, '').trim());
    if (cols.length <= Math.max(caseIdx, actIdx, timeIdx)) continue;

    const caseId = cols[caseIdx];
    const activity = cols[actIdx];
    const timeRaw = cols[timeIdx];

    if (!caseId || !activity || !timeRaw) continue;

    const timestamp = parseFlexibleTimestamp(timeRaw);
    const collectedResources: string[] = [];
    for (const rIdx of resourceIndices) {
      if (cols[rIdx]) {
        const parts = cols[rIdx].split(/[,;/]/).map(p => p.trim()).filter(Boolean);
        for (const p of parts) {
          if (!collectedResources.includes(p)) {
            collectedResources.push(p);
          }
        }
      }
    }
    const resource = collectedResources.length > 0 ? collectedResources.join(', ') : undefined;

    let attributes: Record<string, string | number> | undefined = undefined;
    if (attributeIndices.length > 0) {
      attributes = {};
      for (const attr of attributeIndices) {
        if (cols[attr.idx] !== undefined) {
          const valStr = cols[attr.idx];
          if (valStr !== '') {
            const num = Number(valStr);
            attributes[attr.name] = !isNaN(num) && valStr.trim() !== '' ? num : valStr;
          }
        }
      }
    }

    events.push({
      case_id: caseId,
      activity,
      timestamp,
      resource,
      attributes,
    });
  }

  return events;
}

export function sliceEventLog(
  events: EventRecord[],
  filter?: FilterCriteria
): EventRecord[] {
  if (!filter) return events;

  const caseMap = new Map<string, EventRecord[]>();
  for (const ev of events) {
    let arr = caseMap.get(ev.case_id);
    if (!arr) {
      arr = [];
      caseMap.set(ev.case_id, arr);
    }
    arr.push(ev);
  }

  const retainedCaseIds = new Set<string>();

  for (const [caseId, cEvents] of caseMap.entries()) {
    if (cEvents.length === 0) continue;

    if (filter.caseIds && filter.caseIds.length > 0) {
      if (!filter.caseIds.includes(caseId)) continue;
    }

    cEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const activities = cEvents.map(e => e.activity);
    const actSet = new Set(activities);

    if (filter.mandatoryActivities && filter.mandatoryActivities.length > 0) {
      const containsAll = filter.mandatoryActivities.every(act => actSet.has(act));
      if (!containsAll) continue;
    }

    if (filter.excludedActivities && filter.excludedActivities.length > 0) {
      const containsAny = filter.excludedActivities.some(act => actSet.has(act));
      if (containsAny) continue;
    }

    if (filter.startActivities && filter.startActivities.length > 0) {
      if (!filter.startActivities.includes(activities[0])) continue;
    }
    if (filter.endActivities && filter.endActivities.length > 0) {
      if (!filter.endActivities.includes(activities[activities.length - 1])) continue;
    }

    const startSec = Math.floor(cEvents[0].timestamp.getTime() / 1000);
    const endSec = Math.floor(cEvents[cEvents.length - 1].timestamp.getTime() / 1000);
    if (filter.dateRange && filter.dateRange.length === 2) {
      const [rMin, rMax] = filter.dateRange;
      if (endSec < rMin || startSec > rMax) continue;
    }

    const durationSec = Math.max(0, (cEvents[cEvents.length - 1].timestamp.getTime() - cEvents[0].timestamp.getTime()) / 1000);
    if (filter.minDurationSeconds !== undefined && durationSec < filter.minDurationSeconds) {
      continue;
    }
    if (filter.maxDurationSeconds !== undefined && durationSec > filter.maxDurationSeconds) {
      continue;
    }

    retainedCaseIds.add(caseId);
  }

  return events.filter(e => retainedCaseIds.has(e.case_id));
}

export function buildProcessModel(
  events: EventRecord[],
  activityPct = 1.0,
  pathPct = 1.0,
  selectedVariant: number | null = null,
  smartSliders = false,
  filterCriteria?: FilterCriteria
): ProcessModelResult {
  if (filterCriteria) {
    events = sliceEventLog(events, filterCriteria);
  }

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
      edgeDetails: [],
      nodeDetails: [],
      simulationTokens: [],
      filterCriteria,
      edge_details: [],
      node_details: [],
      simulation_tokens: [],
      filter_criteria: filterCriteria,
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
  const nodeResourceCounts = new Map<string, Map<string, number>>();
  const nodeAttrCounts = new Map<string, Map<string, Map<string, number>>>();
  const edgeDurations = new Map<string, number[]>();
  const edgeCaseTimings = new Map<string, CaseTransitionTiming[]>();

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

      if (ev.resource) {
        let rMap = nodeResourceCounts.get(ev.activity);
        if (!rMap) {
          rMap = new Map();
          nodeResourceCounts.set(ev.activity, rMap);
        }
        const parts = ev.resource.split(/[,;/]/).map(p => p.trim()).filter(Boolean);
        for (const p of parts) {
          rMap.set(p, (rMap.get(p) || 0) + 1);
        }
      }

      if (ev.attributes) {
        let attrMap = nodeAttrCounts.get(ev.activity);
        if (!attrMap) {
          attrMap = new Map();
          nodeAttrCounts.set(ev.activity, attrMap);
        }
        for (const [key, val] of Object.entries(ev.attributes)) {
          let valMap = attrMap.get(key);
          if (!valMap) {
            valMap = new Map();
            attrMap.set(key, valMap);
          }
          const valStr = String(val);
          valMap.set(valStr, (valMap.get(valStr) || 0) + 1);
        }
      }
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

      const combinedAttrs: Record<string, string | number> = {};
      if (src.attributes) {
        Object.assign(combinedAttrs, src.attributes);
      }
      if (tgt.attributes) {
        Object.assign(combinedAttrs, tgt.attributes);
      }

      let timings = edgeCaseTimings.get(edgeKey);
      if (!timings) {
        timings = [];
        edgeCaseTimings.set(edgeKey, timings);
      }
      timings.push({
        caseId,
        startTime: src.timestamp.toISOString(),
        endTime: tgt.timestamp.toISOString(),
        durationSeconds: dur,
        resource: tgt.resource || src.resource,
        attributes: Object.keys(combinedAttrs).length > 0 ? combinedAttrs : undefined,
      });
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

  let keptActivities: Set<string>;
  if (smartSliders && traceVariants.length > 0) {
    const happyPath = traceVariants[0].activities;
    const hpSet = new Set(happyPath);
    const secondary = candidateActivities.filter(a => !hpSet.has(a));
    const keepSecCount = Math.min(secondary.length, Math.ceil(secondary.length * clampedActPct));
    keptActivities = new Set([...happyPath, ...secondary.slice(0, keepSecCount)]);
  } else {
    let keepActCount = nAct === 0 ? 0 : Math.ceil(nAct * clampedActPct);
    keepActCount = Math.max(nAct > 0 ? 1 : 0, Math.min(nAct, keepActCount));
    keptActivities = new Set(candidateActivities.slice(0, keepActCount));
  }

  const nodes: DfgNode[] = candidateActivities
    .filter(act => keptActivities.has(act))
    .map(act => ({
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

  let edges: DfgEdge[];
  if (smartSliders) {
    const hpForwardSet = new Set<string>();
    const posMap = new Map<string, number>();
    if (traceVariants.length > 0) {
      const hp = traceVariants[0].activities;
      for (let i = 0; i < hp.length; i++) {
        if (!posMap.has(hp[i])) posMap.set(hp[i], i);
        if (i + 1 < hp.length && hp[i] !== hp[i + 1]) {
          hpForwardSet.add(`${hp[i]}->${hp[i + 1]}`);
        }
      }
    }

    for (let p = 0; p < 5; p++) {
      for (const edge of validEdges) {
        const srcPos = posMap.get(edge.source);
        if (srcPos !== undefined && !posMap.has(edge.target)) {
          posMap.set(edge.target, srcPos + 0.5);
        }
        const tgtPos = posMap.get(edge.target);
        if (tgtPos !== undefined && !posMap.has(edge.source)) {
          posMap.set(edge.source, Math.max(0, tgtPos - 0.5));
        }
      }
    }

    const eHpForward: DfgEdge[] = [];
    const eForwardBranches: DfgEdge[] = [];
    const eRework: DfgEdge[] = [];

    for (const edge of validEdges) {
      if (hpForwardSet.has(edge.id)) {
        eHpForward.push(edge);
      } else {
        const srcPos = posMap.get(edge.source) ?? 999;
        const tgtPos = posMap.get(edge.target) ?? 999;
        if (edge.source === edge.target || srcPos >= tgtPos) {
          eRework.push(edge);
        } else {
          eForwardBranches.push(edge);
        }
      }
    }

    eForwardBranches.sort((a, b) => b.frequency - a.frequency || a.id.localeCompare(b.id));
    eRework.sort((a, b) => b.frequency - a.frequency || a.id.localeCompare(b.id));

    // 7a. Dominant Backbone Algorithm:
    // Ensure every visible activity retains its dominant inbound and outbound transitions so that
    // zero disconnected islands form at 0% Path.
    const dominantEdgeIds = new Set<string>();
    const dominantEdges: DfgEdge[] = [];

    const edgeComparator = (a: DfgEdge, b: DfgEdge): number => {
      // 1. Primary: Frequency descending (highest volume first)
      if (b.frequency !== a.frequency) {
        return b.frequency - a.frequency;
      }
      // 2. Tie-break: Least recursive path (forward transition > backward rework > self-loop)
      const aIsLoop = a.source === a.target;
      const bIsLoop = b.source === b.target;
      const aSrcPos = posMap.get(a.source) ?? 999;
      const aTgtPos = posMap.get(a.target) ?? 999;
      const bSrcPos = posMap.get(b.source) ?? 999;
      const bTgtPos = posMap.get(b.target) ?? 999;
      const aIsFwd = !aIsLoop && aSrcPos < aTgtPos;
      const bIsFwd = !bIsLoop && bSrcPos < bTgtPos;

      const aRecScore = aIsFwd ? 0 : (!aIsLoop ? 1 : 2);
      const bRecScore = bIsFwd ? 0 : (!bIsLoop ? 1 : 2);
      if (aRecScore !== bRecScore) {
        return aRecScore - bRecScore;
      }

      // 3. Tie-break: Faster lead time (lower median duration, then lower mean duration)
      if (a.median_duration_seconds !== b.median_duration_seconds) {
        return a.median_duration_seconds - b.median_duration_seconds;
      }
      if (a.mean_duration_seconds !== b.mean_duration_seconds) {
        return a.mean_duration_seconds - b.mean_duration_seconds;
      }

      // 4. Deterministic edge ID ascending
      return a.id.localeCompare(b.id);
    };

    for (const act of candidateActivities) {
      if (!keptActivities.has(act)) continue;

      const isStartNode = startActivities.has(act);
      const isEndNode = endActivities.has(act);
      const isPureStart = isStartNode && !isEndNode;
      const isPureEnd = isEndNode && !isStartNode;

      // Dominant Outbound Transition:
      // Mandatory for intermediate activities and pure start nodes; optional for pure end nodes.
      const candidateOut = validEdges.filter(
        (e) => e.source === act && keptActivities.has(e.target)
      );

      // Dominant Inbound Transition:
      // Mandatory for intermediate activities and pure end nodes; optional for pure start nodes.
      const candidateIn = validEdges.filter(
        (e) => e.target === act && keptActivities.has(e.source)
      );

      const needsOut = (!isPureEnd || candidateIn.length === 0) && candidateOut.length > 0;
      const needsIn = (!isPureStart || candidateOut.length === 0) && candidateIn.length > 0;

      if (needsOut) {
        candidateOut.sort(edgeComparator);
        const bestOut = candidateOut[0];
        if (!dominantEdgeIds.has(bestOut.id)) {
          dominantEdgeIds.add(bestOut.id);
          dominantEdges.push(bestOut);
        }
      }

      if (needsIn) {
        candidateIn.sort(edgeComparator);
        const bestIn = candidateIn[0];
        if (!dominantEdgeIds.has(bestIn.id)) {
          dominantEdgeIds.add(bestIn.id);
          dominantEdges.push(bestIn);
        }
      }
    }

    const baseEdges = [...eHpForward];
    for (const dEdge of dominantEdges) {
      if (!baseEdges.some(e => e.id === dEdge.id)) {
        baseEdges.push(dEdge);
      }
    }

    const baseEdgeIds = new Set(baseEdges.map(e => e.id));
    const remainingForward = eForwardBranches.filter(e => !baseEdgeIds.has(e.id));
    const remainingRework = eRework.filter(e => !baseEdgeIds.has(e.id));

    const clampedPath = Number.isFinite(pathPct) ? Math.min(1.0, Math.max(0.0, pathPct)) : 1.0;
    const keptE = [...baseEdges];
    if (clampedPath <= 0.5) {
      const alpha = clampedPath / 0.5;
      const kForward = Math.min(remainingForward.length, Math.round(remainingForward.length * alpha));
      keptE.push(...remainingForward.slice(0, kForward));
    } else {
      keptE.push(...remainingForward);
      const beta = (clampedPath - 0.5) / 0.5;
      const kRework = Math.min(remainingRework.length, Math.round(remainingRework.length * beta));
      keptE.push(...remainingRework.slice(0, kRework));
    }
    edges = keptE;
  } else {
    const clampedPathPct = Number.isFinite(pathPct) ? Math.max(0, Math.min(1, pathPct)) : 1.0;
    let keepEdgeCount = Math.round(validEdges.length * clampedPathPct);
    if (clampedPathPct > 0 && keepEdgeCount === 0 && validEdges.length > 0) {
      keepEdgeCount = 1;
    }
    keepEdgeCount = Math.min(validEdges.length, keepEdgeCount);
    edges = validEdges.slice(0, keepEdgeCount);
  }

  // 7. Compute Edge Details
  const maxMedianDur = Math.max(1.0, ...edges.map(e => e.median_duration_seconds));
  const edgeDetails: EdgeDetailMetrics[] = edges.map(edge => {
    const timings = edgeCaseTimings.get(edge.id) || [];
    const uniqueCases = new Set(timings.map(t => t.caseId)).size;
    const casePct = totalCases > 0 ? (uniqueCases / totalCases) * 100 : 0;
    const durations = timings.map(t => t.durationSeconds);
    const minDur = durations.length > 0 ? Math.min(...durations) : 0;
    const maxDur = durations.length > 0 ? Math.max(...durations) : 0;

    const ratio = edge.median_duration_seconds / maxMedianDur;
    const severity: 'normal' | 'moderate' | 'bottleneck' =
      ratio < 0.33 ? 'normal' : ratio < 0.66 ? 'moderate' : 'bottleneck';

    const attrValueCounts = new Map<string, Map<string, number>>();
    for (const t of timings) {
      if (t.attributes) {
        for (const [k, v] of Object.entries(t.attributes)) {
          let valMap = attrValueCounts.get(k);
          if (!valMap) {
            valMap = new Map();
            attrValueCounts.set(k, valMap);
          }
          const valStr = String(v);
          valMap.set(valStr, (valMap.get(valStr) || 0) + 1);
        }
      }
    }
    const edgeAttributes: AttributeDistribution[] = [];
    for (const [colName, valMap] of attrValueCounts.entries()) {
      const total = Array.from(valMap.values()).reduce((a, b) => a + b, 0);
      const values = Array.from(valMap.entries())
        .map(([value, count]) => ({
          value,
          count,
          percentage: Number(((count / total) * 100).toFixed(2)),
        }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
      edgeAttributes.push({
        column_name: colName,
        total_count: total,
        unique_count: values.length,
        values,
      });
    }
    edgeAttributes.sort((a, b) => a.column_name.localeCompare(b.column_name));

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      totalCalls: edge.frequency,
      caseCount: uniqueCases,
      casePct,
      medianDurationSeconds: edge.median_duration_seconds,
      meanDurationSeconds: edge.mean_duration_seconds,
      minDurationSeconds: minDur,
      maxDurationSeconds: maxDur,
      humanMedianDuration: edge.human_median_duration,
      humanMeanDuration: edge.human_mean_duration,
      humanMinDuration: formatDuration(minDur),
      humanMaxDuration: formatDuration(maxDur),
      severity,
      cases: timings,
      attributes: edgeAttributes.length > 0 ? edgeAttributes : undefined,
    };
  });

  // 8. Compute Node Details
  const edgeIdSet = new Set(edges.map(e => e.id));
  const nodeDetails: NodeDetailMetrics[] = nodes.map(node => {
    let inDegree = 0;
    let outDegree = 0;
    const preds = new Set<string>();
    const succs = new Set<string>();

    for (const edge of edges) {
      if (edge.target === node.id) {
        inDegree++;
        preds.add(edge.source);
      }
      if (edge.source === node.id) {
        outDegree++;
        succs.add(edge.target);
      }
    }

    const sortedPreds = Array.from(preds).sort((a, b) => a.localeCompare(b));
    const sortedSuccs = Array.from(succs).sort((a, b) => a.localeCompare(b));
    const caseIds = Array.from(nodeCaseSet.get(node.id) || []).sort((a, b) => a.localeCompare(b));
    const caseCount = caseIds.length;
    const casePct = totalCases > 0 ? (caseCount / totalCases) * 100 : 0;

    const resMap = nodeResourceCounts.get(node.id);
    const resources = resMap
      ? Array.from(resMap.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      : [];

    const nodeAttrs: AttributeDistribution[] = [];
    const rawAttrMap = nodeAttrCounts.get(node.id);
    if (rawAttrMap) {
      for (const [colName, valMap] of rawAttrMap.entries()) {
        const total = Array.from(valMap.values()).reduce((a, b) => a + b, 0);
        const values = Array.from(valMap.entries())
          .map(([value, count]) => ({
            value,
            count,
            percentage: Number(((count / total) * 100).toFixed(2)),
          }))
          .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
        nodeAttrs.push({
          column_name: colName,
          total_count: total,
          unique_count: values.length,
          values,
        });
      }
    }
    nodeAttrs.sort((a, b) => a.column_name.localeCompare(b.column_name));

    return {
      id: node.id,
      label: node.label,
      absoluteFrequency: node.absolute_frequency,
      caseCount,
      casePct,
      inDegree,
      outDegree,
      predecessors: sortedPreds,
      successors: sortedSuccs,
      resources,
      caseIds,
      attributes: nodeAttrs.length > 0 ? nodeAttrs : undefined,
    };
  });

  // 9. Compute Simulation Tokens
  const simulationTokens: SimulationToken[] = [];
  for (const caseId of caseOrder) {
    if (!activeCases.has(caseId)) continue;
    const cEvents = caseMap.get(caseId)!;
    for (let i = 0; i < cEvents.length - 1; i++) {
      const src = cEvents[i];
      const tgt = cEvents[i + 1];
      const edgeKey = `${src.activity}->${tgt.activity}`;
      if (edgeIdSet.has(edgeKey)) {
        const startTimestamp = Math.floor(src.timestamp.getTime() / 1000);
        const endTimestamp = Math.floor(tgt.timestamp.getTime() / 1000);
        const durationSeconds = Math.max(0, (tgt.timestamp.getTime() - src.timestamp.getTime()) / 1000);
        simulationTokens.push({
          caseId,
          sourceNode: src.activity,
          targetNode: tgt.activity,
          startTimestamp,
          endTimestamp,
          durationSeconds,
        });
      }
    }
  }

  simulationTokens.sort((a, b) => {
    const startDiff = a.startTimestamp - b.startTimestamp;
    if (startDiff !== 0) return startDiff;
    const endDiff = a.endTimestamp - b.endTimestamp;
    if (endDiff !== 0) return endDiff;
    return a.caseId.localeCompare(b.caseId);
  });

  return {
    summary,
    nodes,
    edges,
    variants: traceVariants,
    edgeDetails,
    nodeDetails,
    simulationTokens,
    filterCriteria,
    edge_details: edgeDetails,
    node_details: nodeDetails,
    simulation_tokens: simulationTokens,
    filter_criteria: filterCriteria,
  };
}

export function loadSampleDatasetSync(params?: Partial<FilterParams>): ProcessModelResult {
  const filePath = path.resolve(process.cwd(), 'public/loan_application.csv');
  const csvContent = fs.readFileSync(filePath, 'utf-8');
  let events = parseCsvToEvents(csvContent, 'case_id', 'activity', 'timestamp');
  if (params?.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }
  return buildProcessModel(
    events,
    params?.activityPct ?? 1.0,
    params?.pathPct ?? 1.0,
    params?.selectedVariant ?? null,
    params?.smartSliders ?? false,
    params?.filterCriteria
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

  let events = parseCsvToEvents(
    params.csvContent,
    params.caseCol,
    params.activityCol,
    params.timeCol,
    params.resourceCol,
    params.additionalCols
  );
  if (params.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }
  return buildProcessModel(
    events,
    params.activityPct,
    params.pathPct,
    params.selectedVariant,
    params.smartSliders ?? false,
    params.filterCriteria
  );
}
