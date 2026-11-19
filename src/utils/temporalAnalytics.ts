/**
 * Fast in-memory temporal analytics engine for Process Mining Desktop Studio.
 * Zero external charting library dependencies. Pure TypeScript algorithms for discrete
 * volume bucketing, cycle time distributions, waiting time Pareto analysis, and rework loop detection.
 */

import { formatDuration, calculateMedian, parseFlexibleTimestamp } from '../services/tauriApi';
import type { EventRecord } from '../types/processMining';

// =============================================================================
// Contracts & Interfaces
// =============================================================================

export interface TimeBucketVolume {
  index: number;
  startTime: number;        // Unix ms
  endTime: number;          // Unix ms
  label: string;            // e.g. "Sep 1 08:30"
  formattedRange: string;   // e.g. "Sep 1 08:30 – Sep 2 12:00"
  eventCount: number;       // total events in bucket
  newCasesCount: number;    // arrival rate: cases starting in this bucket
  activeCasesCount: number; // cases active in this bucket
  completedCasesCount: number;
}

export interface VolumeOverTimeResult {
  buckets: TimeBucketVolume[];
  tMin: number;
  tMax: number;
  totalEvents: number;
  totalCases: number;
  peakEventCount: number;
  peakNewCasesCount: number;
}

export type LeadTimeCategory = 'very_fast' | 'fast' | 'normal' | 'slow' | 'outlier';

export interface LeadTimeBucket {
  category: LeadTimeCategory;
  label: string;                 // "Very Fast (< 20%)", "Fast", "Normal", "Slow", "Outlier (> 90%)"
  caseCount: number;
  percentage: number;            // 0 - 100
  medianDurationSeconds: number;
  humanMedianDuration: string;
  minSeconds: number;
  maxSeconds: number;
}

export interface LeadTimeDistributionResult {
  buckets: LeadTimeBucket[];
  minDurationSeconds: number;
  maxDurationSeconds: number;
  medianDurationSeconds: number;
  meanDurationSeconds: number;
  humanMedianDuration: string;
  humanMeanDuration: string;
  totalCases: number;
}

export interface ActivityWaitingMetric {
  activity: string;
  occurrenceCount: number;
  totalWaitingSeconds: number;
  medianWaitingSeconds: number;
  meanWaitingSeconds: number;
  humanMedianWaiting: string;
  humanTotalWaiting: string;
  percentageOfTotalWaiting: number; // 0 - 100
  cumulativePercentage: number;     // 0 - 100
  isPareto80: boolean;              // true if part of cumulative <= 80% (or boundary item crossing 80%)
}

export interface ActivityWaitingParetoResult {
  items: ActivityWaitingMetric[];
  totalWaitingSeconds: number;
  humanTotalWaiting: string;
  topBottleneckActivity: string | null;
  pareto80Count: number;
}

export interface ReworkActivityMetric {
  activity: string;
  reworkCaseCount: number;       // cases with >1 execution of this activity
  reworkCasePercentage: number;  // (reworkCaseCount / totalCases) * 100
  totalReworkExecutions: number; // total redundant loops
  totalExecutions: number;       // total occurrences across all cases
  reworkRate: number;            // (totalReworkExecutions / totalExecutions) * 100
  maxReworkInSingleCase: number; // max extra loops in any single case
}

export interface TopReworkResult {
  activities: ReworkActivityMetric[];
  totalCasesWithRework: number;
  reworkCasePercentage: number;
  totalReworkOccurrences: number;
}

export interface TemporalSummaryResult {
  volume: VolumeOverTimeResult;
  leadTime: LeadTimeDistributionResult;
  waitingPareto: ActivityWaitingParetoResult;
  rework: TopReworkResult;
}

// =============================================================================
// Helper Functions
// =============================================================================

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Robust timestamp coercion supporting Date objects, numeric epoch (ms or s), and formatted strings.
 */
export function toTimestampMs(ts: Date | string | number | undefined): number {
  if (!ts) return 0;
  if (ts instanceof Date) {
    const t = ts.getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof ts === 'number') {
    if (!Number.isFinite(ts)) return 0;
    return ts < 10000000000 ? Math.round(ts * 1000) : Math.round(ts);
  }
  if (typeof ts === 'string') {
    try {
      const d = parseFlexibleTimestamp(ts);
      const t = d.getTime();
      if (Number.isFinite(t)) return t;
    } catch {
      const parsed = new Date(ts).getTime();
      if (Number.isFinite(parsed)) return parsed;
      const num = Number(ts);
      if (Number.isFinite(num)) {
        return num < 10000000000 ? Math.round(num * 1000) : Math.round(num);
      }
    }
  }
  return 0;
}

/**
 * Compact date-time formatter without locale dependencies.
 */
export function formatShortDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '-';
  const d = new Date(timestampMs);
  const month = MONTH_NAMES[d.getMonth()] ?? 'Jan';
  const day = d.getDate();
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${month} ${day} ${hours}:${mins}`;
}

// =============================================================================
// Algorithm 1: computeVolumeOverTime
// =============================================================================

export function computeVolumeOverTime(
  events: EventRecord[],
  bucketCount = 12
): VolumeOverTimeResult {
  const rawCount = Number.isFinite(bucketCount) ? Math.floor(bucketCount) : 12;
  const safeBucketCount = Math.max(1, Math.min(48, rawCount));
  if (!events || events.length === 0) {
    return {
      buckets: [],
      tMin: 0,
      tMax: 0,
      totalEvents: 0,
      totalCases: 0,
      peakEventCount: 0,
      peakNewCasesCount: 0,
    };
  }

  // 1. Group events by case and determine global temporal bounds
  let tMin = Infinity;
  let tMax = -Infinity;
  const caseMap = new Map<string, { start: number; end: number }>();

  for (const e of events) {
    const t = toTimestampMs(e.timestamp);
    if (t < tMin) tMin = t;
    if (t > tMax) tMax = t;

    const c = caseMap.get(e.case_id);
    if (!c) {
      caseMap.set(e.case_id, { start: t, end: t });
    } else {
      if (t < c.start) c.start = t;
      if (t > c.end) c.end = t;
    }
  }

  if (caseMap.size === 0 || !Number.isFinite(tMin) || !Number.isFinite(tMax)) {
    return {
      buckets: [],
      tMin: 0,
      tMax: 0,
      totalEvents: 0,
      totalCases: 0,
      peakEventCount: 0,
      peakNewCasesCount: 0,
    };
  }

  // Guard: if span is zero (single timestamp or identical events), pad by 60,000ms
  const rawSpan = tMax - tMin;
  const span = rawSpan <= 0 ? 60000 : rawSpan;
  const step = span / safeBucketCount;

  // 2. Initialize discrete uniform buckets
  const buckets: TimeBucketVolume[] = [];
  for (let i = 0; i < safeBucketCount; i++) {
    const bStart = Math.round(tMin + i * step);
    const bEnd =
      i === safeBucketCount - 1
        ? Math.max(Math.round(tMax), Math.round(tMin + (i + 1) * step))
        : Math.round(tMin + (i + 1) * step);

    buckets.push({
      index: i,
      startTime: bStart,
      endTime: bEnd,
      label: formatShortDate(bStart),
      formattedRange: `${formatShortDate(bStart)} – ${formatShortDate(bEnd)}`,
      eventCount: 0,
      newCasesCount: 0,
      activeCasesCount: 0,
      completedCasesCount: 0,
    });
  }

  // 3. Populate event counts
  for (const e of events) {
    const t = toTimestampMs(e.timestamp);
    const bucketIdx = Math.min(
      safeBucketCount - 1,
      Math.max(0, Math.floor((t - tMin) / step))
    );
    buckets[bucketIdx].eventCount++;
  }

  // 4. Populate case arrivals (earliest timestamp), completions, and active intervals
  for (const c of caseMap.values()) {
    const startIdx = Math.min(
      safeBucketCount - 1,
      Math.max(0, Math.floor((c.start - tMin) / step))
    );
    buckets[startIdx].newCasesCount++;

    const endIdx = Math.min(
      safeBucketCount - 1,
      Math.max(0, Math.floor((c.end - tMin) / step))
    );
    buckets[endIdx].completedCasesCount++;

    for (let b = startIdx; b <= endIdx; b++) {
      buckets[b].activeCasesCount++;
    }
  }

  let peakEventCount = 0;
  let peakNewCasesCount = 0;
  for (const b of buckets) {
    if (b.eventCount > peakEventCount) peakEventCount = b.eventCount;
    if (b.newCasesCount > peakNewCasesCount) peakNewCasesCount = b.newCasesCount;
  }

  return {
    buckets,
    tMin,
    tMax,
    totalEvents: events.length,
    totalCases: caseMap.size,
    peakEventCount,
    peakNewCasesCount,
  };
}

// =============================================================================
// Algorithm 2: computeLeadTimeDistribution
// =============================================================================

export function computeLeadTimeDistribution(
  events: EventRecord[]
): LeadTimeDistributionResult {
  if (!events || events.length === 0) {
    return {
      buckets: [],
      minDurationSeconds: 0,
      maxDurationSeconds: 0,
      medianDurationSeconds: 0,
      meanDurationSeconds: 0,
      humanMedianDuration: '0s',
      humanMeanDuration: '0s',
      totalCases: 0,
    };
  }

  // 1. Group events by case and compute individual case lead times
  const caseMap = new Map<string, { start: number; end: number }>();
  for (const e of events) {
    const t = toTimestampMs(e.timestamp);
    const c = caseMap.get(e.case_id);
    if (!c) {
      caseMap.set(e.case_id, { start: t, end: t });
    } else {
      if (t < c.start) c.start = t;
      if (t > c.end) c.end = t;
    }
  }

  const caseDurations: number[] = [];
  for (const c of caseMap.values()) {
    caseDurations.push(Math.max(0, (c.end - c.start) / 1000));
  }
  caseDurations.sort((a, b) => a - b);

  const totalCases = caseDurations.length;
  if (totalCases === 0) {
    return {
      buckets: [],
      minDurationSeconds: 0,
      maxDurationSeconds: 0,
      medianDurationSeconds: 0,
      meanDurationSeconds: 0,
      humanMedianDuration: '0s',
      humanMeanDuration: '0s',
      totalCases: 0,
    };
  }

  const minDurationSeconds = caseDurations[0];
  const maxDurationSeconds = caseDurations[totalCases - 1];
  const medianDurationSeconds = calculateMedian(caseDurations);
  const sumDuration = caseDurations.reduce((sum, d) => sum + d, 0);
  const meanDurationSeconds = sumDuration / totalCases;

  // 2. Classify into 5 logical tiers:
  // - Very Fast (< 20% quantile)
  // - Fast (20% – 40% quantile)
  // - Normal (40% – 75% quantile)
  // - Slow (75% – 90% quantile)
  // - Outlier (> 90% quantile)
  const q20 = caseDurations[Math.min(totalCases - 1, Math.floor(totalCases * 0.20))];
  const q40 = caseDurations[Math.min(totalCases - 1, Math.floor(totalCases * 0.40))];
  const q75 = caseDurations[Math.min(totalCases - 1, Math.floor(totalCases * 0.75))];
  const q90 = caseDurations[Math.min(totalCases - 1, Math.floor(totalCases * 0.90))];

  const bucketBuckets: Record<LeadTimeCategory, number[]> = {
    very_fast: [],
    fast: [],
    normal: [],
    slow: [],
    outlier: [],
  };

  if (minDurationSeconds === maxDurationSeconds) {
    bucketBuckets.normal = [...caseDurations];
  } else {
    for (const d of caseDurations) {
      if (d <= q20) {
        bucketBuckets.very_fast.push(d);
      } else if (d <= q40) {
        bucketBuckets.fast.push(d);
      } else if (d <= q75) {
        bucketBuckets.normal.push(d);
      } else if (d <= q90) {
        bucketBuckets.slow.push(d);
      } else {
        bucketBuckets.outlier.push(d);
      }
    }
  }

  const configs: { category: LeadTimeCategory; label: string }[] = [
    { category: 'very_fast', label: 'Very Fast (< 20%)' },
    { category: 'fast', label: 'Fast (20% – 40%)' },
    { category: 'normal', label: 'Normal (40% – 75%)' },
    { category: 'slow', label: 'Slow (75% – 90%)' },
    { category: 'outlier', label: 'Outlier (> 90%)' },
  ];

  const buckets: LeadTimeBucket[] = configs.map(({ category, label }) => {
    const list = bucketBuckets[category];
    const count = list.length;
    const med = calculateMedian(list);
    return {
      category,
      label,
      caseCount: count,
      percentage: totalCases > 0 ? (count / totalCases) * 100 : 0,
      medianDurationSeconds: med,
      humanMedianDuration: formatDuration(med),
      minSeconds: count > 0 ? list[0] : 0,
      maxSeconds: count > 0 ? list[count - 1] : 0,
    };
  });

  return {
    buckets,
    minDurationSeconds,
    maxDurationSeconds,
    medianDurationSeconds,
    meanDurationSeconds,
    humanMedianDuration: formatDuration(medianDurationSeconds),
    humanMeanDuration: formatDuration(meanDurationSeconds),
    totalCases,
  };
}

// =============================================================================
// Algorithm 3: computeActivityWaitingPareto
// =============================================================================

export function computeActivityWaitingPareto(
  events: EventRecord[]
): ActivityWaitingParetoResult {
  if (!events || events.length === 0) {
    return {
      items: [],
      totalWaitingSeconds: 0,
      humanTotalWaiting: '0s',
      topBottleneckActivity: null,
      pareto80Count: 0,
    };
  }

  // 1. Group events by case and sort chronologically
  const caseMap = new Map<string, EventRecord[]>();
  for (const e of events) {
    let arr = caseMap.get(e.case_id);
    if (!arr) {
      arr = [];
      caseMap.set(e.case_id, arr);
    }
    arr.push(e);
  }

  // 2. Measure transition waiting times into each activity
  const waitingMap = new Map<string, number[]>();
  let grandTotalWaitingSeconds = 0;

  for (const cEvents of caseMap.values()) {
    if (cEvents.length <= 1) continue;
    cEvents.sort((a, b) => toTimestampMs(a.timestamp) - toTimestampMs(b.timestamp));

    for (let i = 1; i < cEvents.length; i++) {
      const act = cEvents[i].activity;
      const prevTime = toTimestampMs(cEvents[i - 1].timestamp);
      const currTime = toTimestampMs(cEvents[i].timestamp);
      const deltaSec = Math.max(0, (currTime - prevTime) / 1000);
      grandTotalWaitingSeconds += deltaSec;

      let list = waitingMap.get(act);
      if (!list) {
        list = [];
        waitingMap.set(act, list);
      }
      list.push(deltaSec);
    }
  }

  // 3. Calculate summary metrics per activity and rank descending by total delay
  const items: ActivityWaitingMetric[] = [];
  for (const [activity, delays] of waitingMap.entries()) {
    delays.sort((a, b) => a - b);
    const totalSec = delays.reduce((acc, d) => acc + d, 0);
    const medSec = calculateMedian(delays);
    const meanSec = totalSec / delays.length;
    const pct = grandTotalWaitingSeconds > 0 ? (totalSec / grandTotalWaitingSeconds) * 100 : 0;

    items.push({
      activity,
      occurrenceCount: delays.length,
      totalWaitingSeconds: totalSec,
      medianWaitingSeconds: medSec,
      meanWaitingSeconds: meanSec,
      humanMedianWaiting: formatDuration(medSec),
      humanTotalWaiting: formatDuration(totalSec),
      percentageOfTotalWaiting: pct,
      cumulativePercentage: 0,
      isPareto80: false,
    });
  }

  items.sort((a, b) => b.totalWaitingSeconds - a.totalWaitingSeconds);

  // 4. Compute cumulative Pareto percentages & mark 80% boundary
  let runningSum = 0;
  let pareto80Count = 0;
  let crossed80 = false;

  if (grandTotalWaitingSeconds > 0) {
    for (const item of items) {
      runningSum += item.percentageOfTotalWaiting;
      item.cumulativePercentage = Math.min(100, runningSum);

      if (!crossed80) {
        item.isPareto80 = true;
        pareto80Count++;
        if (runningSum >= 80) {
          crossed80 = true;
        }
      }
    }
  }

  return {
    items,
    totalWaitingSeconds: grandTotalWaitingSeconds,
    humanTotalWaiting: formatDuration(grandTotalWaitingSeconds),
    topBottleneckActivity: items.length > 0 ? items[0].activity : null,
    pareto80Count,
  };
}

// =============================================================================
// Algorithm 4: computeTopReworkActivities
// =============================================================================

export function computeTopReworkActivities(
  events: EventRecord[]
): TopReworkResult {
  if (!events || events.length === 0) {
    return {
      activities: [],
      totalCasesWithRework: 0,
      reworkCasePercentage: 0,
      totalReworkOccurrences: 0,
    };
  }

  const caseMap = new Map<string, Map<string, number>>();
  const globalActCounts = new Map<string, number>();

  for (const e of events) {
    let cActs = caseMap.get(e.case_id);
    if (!cActs) {
      cActs = new Map<string, number>();
      caseMap.set(e.case_id, cActs);
    }
    cActs.set(e.activity, (cActs.get(e.activity) || 0) + 1);
    globalActCounts.set(e.activity, (globalActCounts.get(e.activity) || 0) + 1);
  }

  const reworkMap = new Map<
    string,
    { reworkCases: number; totalExtra: number; maxExtra: number }
  >();
  const casesWithAnyRework = new Set<string>();

  for (const [caseId, cActs] of caseMap.entries()) {
    for (const [act, count] of cActs.entries()) {
      if (count > 1) {
        casesWithAnyRework.add(caseId);
        let r = reworkMap.get(act);
        if (!r) {
          r = { reworkCases: 0, totalExtra: 0, maxExtra: 0 };
          reworkMap.set(act, r);
        }
        r.reworkCases++;
        const extra = count - 1;
        r.totalExtra += extra;
        if (extra > r.maxExtra) r.maxExtra = extra;
      }
    }
  }

  const totalCases = caseMap.size;
  const activities: ReworkActivityMetric[] = [];
  let totalReworkOccurrences = 0;

  for (const [activity, r] of reworkMap.entries()) {
    const totalExec = globalActCounts.get(activity) || (r.reworkCases + r.totalExtra);
    totalReworkOccurrences += r.totalExtra;
    activities.push({
      activity,
      reworkCaseCount: r.reworkCases,
      reworkCasePercentage: totalCases > 0 ? (r.reworkCases / totalCases) * 100 : 0,
      totalReworkExecutions: r.totalExtra,
      totalExecutions: totalExec,
      reworkRate: totalExec > 0 ? (r.totalExtra / totalExec) * 100 : 0,
      maxReworkInSingleCase: r.maxExtra,
    });
  }

  activities.sort(
    (a, b) =>
      b.totalReworkExecutions - a.totalReworkExecutions ||
      b.reworkCaseCount - a.reworkCaseCount
  );

  return {
    activities,
    totalCasesWithRework: casesWithAnyRework.size,
    reworkCasePercentage: totalCases > 0 ? (casesWithAnyRework.size / totalCases) * 100 : 0,
    totalReworkOccurrences,
  };
}

// =============================================================================
// Unified High-Performance Aggregator
// =============================================================================

export function computeTemporalSummary(
  events: EventRecord[],
  bucketCount = 12
): TemporalSummaryResult {
  return {
    volume: computeVolumeOverTime(events, bucketCount),
    leadTime: computeLeadTimeDistribution(events),
    waitingPareto: computeActivityWaitingPareto(events),
    rework: computeTopReworkActivities(events),
  };
}
