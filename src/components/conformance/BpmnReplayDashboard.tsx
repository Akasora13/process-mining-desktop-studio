import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Zap,
  Target,
  ArrowRight,
  Search,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  Gauge,
  Table,
} from 'lucide-react';
import type { BpmnReplayResult, BpmnParseResult, BpmnDeviationDetail } from '../../types/bpmn';
import type { ConformanceAuditResult } from '../../types/conformance';

export interface BpmnReplayDashboardProps {
  replayResult?: BpmnReplayResult | null;
  /** Two-stage BPMN: parsed metadata before replay is run */
  bpmnParseResult?: BpmnParseResult | null;
  /** Declarative SOP Rule Audit Result for Dual-Perspective display */
  sopAuditResult?: ConformanceAuditResult | null;
  /** Called when user clicks "Run Conformance Replay" */
  onRunReplay?: () => void;
  /** Whether replay is currently evaluating */
  isEvaluating?: boolean;
  onSelectDeviationEdge?: (source: string, target: string) => void;
  onSelectCaseTrace?: (caseId: string) => void;
  onInspectRawData?: (caseId: string) => void;
  onSelectGateway?: (gatewayId: string) => void;
  /** @deprecated Use onSelectDeviationEdge */
  onFocusDeviatingEdge?: (source: string, target: string) => void;
  /** @deprecated Use onSelectCaseTrace */
  onInspectCaseTrace?: (caseId: string) => void;
  theme?: 'dark' | 'light';
  initialTab?: 'deviations' | 'roster' | 'gateways';
  filterCaseIds?: string[] | null;
}

type SubTab = 'deviations' | 'roster' | 'gateways';
type TraceFilterMode = 'all' | 'compliant' | 'deviating';

// ─── Utility ────────────────────────────────────────────────────────────────

function fitnessBadge(score: number): string {
  if (score >= 90) return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500';
  if (score >= 70) return 'bg-amber-500/10 border-amber-500/30 text-amber-500';
  return 'bg-rose-500/10 border-rose-500/30 text-rose-500';
}

function humanizeDeviation(dev: BpmnDeviationDetail): { title: string; description: string } {
  if (dev.type === 'unmapped_activity') {
    const act = dev.activity || 'Unknown';
    return {
      title: 'Unmapped Activity (Outside Graph Baseline)',
      description: `Activity '${act}' was executed in practice, but is not defined in the Graph Baseline diagram.`,
    };
  }
  if (dev.type === 'missing_token') {
    if (
      dev.description?.toLowerCase().includes('terminal') ||
      dev.description?.toLowerCase().includes('premature') ||
      !dev.activity
    ) {
      return {
        title: 'Process Incomplete / Stalled',
        description: 'Case ended before reaching the official End Event.',
      };
    }
    const act = dev.activity;
    return {
      title: 'Prerequisite Step Skipped',
      description: `Activity '${act}' was executed before its required predecessor steps were completed.`,
    };
  }
  if (dev.type === 'remaining_token') {
    const countMatch = dev.description?.match(/^(\d+)/);
    const count = countMatch ? countMatch[1] : 'Several';
    return {
      title: 'Process Stalled / Incomplete',
      description: `${count} step(s) or branch(es) were left unfinished when the process ended.`,
    };
  }
  if (dev.type === 'unexpected_transition') {
    const src = dev.source || 'Source Activity';
    const tgt = dev.target || 'Target Activity';
    return {
      title: 'Disallowed Transition Pathway',
      description: `Direct transition from '${src}' to '${tgt}' is not permitted in the Graph Baseline model.`,
    };
  }
  return {
    title: dev.type.replace(/_/g, ' '),
    description: dev.description,
  };
}

// ─── Executive KPI Bar ───────────────────────────────────────────────────────

interface KpiBarProps {
  result: BpmnReplayResult;
  isDark: boolean;
}

const KpiBar: React.FC<KpiBarProps> = ({ result, isDark }) => {
  const fScore = result.overallFitnessScore;
  const compliancePct =
    result.totalCases > 0
      ? ((result.compliantCases / result.totalCases) * 100).toFixed(0)
      : '0';

  const bar = isDark
    ? 'bg-slate-900/80 border-slate-800'
    : 'bg-white border-slate-200 shadow-xs';

  const fitnessColor =
    fScore >= 90 ? 'text-emerald-500' : fScore >= 70 ? 'text-amber-500' : 'text-rose-500';
  const fitnessBg =
    fScore >= 90
      ? 'bg-emerald-500/10 border-emerald-500/30'
      : fScore >= 70
      ? 'bg-amber-500/10 border-amber-500/30'
      : 'bg-rose-500/10 border-rose-500/30';

  return (
    <div
      className={`flex flex-wrap items-center gap-2 px-3 border rounded-xl transition-colors ${bar}`}
      style={{ minHeight: 48 }}
    >
      {/* Global Fitness */}
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${fitnessBg} ${fitnessColor}`}
        title="Global Model Fitness — f = 0.5*(1 − m/c) + 0.5*(1 − r/p)"
      >
        <Gauge className="w-3.5 h-3.5" />
        {fScore.toFixed(1)}% Fitness
      </span>

      {/* Cohort Compliance */}
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-500 text-xs font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {result.compliantCases}/{result.totalCases} Cases ({compliancePct}%)
      </span>

      {/* Token Balance */}
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300/50 dark:border-slate-700/60 bg-slate-100/70 dark:bg-slate-800/60 text-xs font-mono text-slate-600 dark:text-slate-300">
        p:{result.totalProducedTokens.toLocaleString()}
        <span className="mx-0.5 text-slate-400">·</span>
        c:{result.totalConsumedTokens.toLocaleString()}
        {result.totalMissingTokens > 0 && (
          <span className="text-rose-500 font-bold ml-0.5">
            &nbsp;· m:{result.totalMissingTokens}
          </span>
        )}
        {result.totalRemainingTokens > 0 && (
          <span className="text-amber-500 font-bold ml-0.5">
            &nbsp;· r:{result.totalRemainingTokens}
          </span>
        )}
      </span>

      {/* Parallel Concurrency */}
      {result.concurrencyPairs.length > 0 && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-500 dark:text-amber-400 text-xs font-semibold">
          <Zap className="w-3.5 h-3.5 fill-amber-500" />
          {result.concurrencyPairs.length} Parallel (AND)
        </span>
      )}

      {/* Reference Badge */}
      <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
        {result.referenceType === 'bpmn'
          ? 'BPMN 2.0'
          : result.referenceType === 'synthesized_baseline'
          ? 'Synthesized Baseline'
          : 'Golden Variant'}
      </span>
    </div>
  );
};

// ─── Two-Stage Preview Banner ─────────────────────────────────────────────────

interface PreviewBannerProps {
  parseResult: BpmnParseResult;
  onRunReplay?: () => void;
  isEvaluating?: boolean;
  isDark: boolean;
}

const PreviewBanner: React.FC<PreviewBannerProps> = ({
  parseResult,
  onRunReplay,
  isEvaluating,
  isDark,
}) => {
  const card = isDark
    ? 'bg-slate-900/80 border-slate-800'
    : 'bg-white border-slate-200 shadow-xs';

  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${card}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-500 mb-1">
            BPMN Model Preview
          </p>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {parseResult.processName || parseResult.processId || 'Unnamed Process'}
          </h3>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0">
          Parsed ✓
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: 'Tasks', value: parseResult.tasks?.length ?? 0 },
          { label: 'Gateways', value: parseResult.gateways?.length ?? 0 },
          { label: 'Parallel Paths', value: parseResult.concurrencyPairs?.length ?? 0 },
        ].map(({ label, value }) => (
          <div
            key={label}
            className={`rounded-lg py-2 px-1 ${
              isDark ? 'bg-slate-800/60' : 'bg-slate-50 border border-slate-200'
            }`}
          >
            <p className="text-lg font-extrabold text-slate-900 dark:text-white">{value}</p>
            <p className="text-[10px] text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onRunReplay}
        disabled={isEvaluating}
        className={`w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
          isEvaluating
            ? 'bg-emerald-500/50 text-white cursor-not-allowed'
            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
        }`}
      >
        <PlayCircle className="w-4 h-4" />
        {isEvaluating
          ? 'Evaluating...'
          : '▶️ Run Conformance Replay (Replay against Event Log)'}
      </button>
    </div>
  );
};

// ─── Deviations Tab ─────────────────────────────────────────────────────────

interface DeviationsTabProps {
  result: BpmnReplayResult;
  onSelectDeviationEdge?: (source: string, target: string) => void;
  isDark: boolean;
}

const DeviationsTab: React.FC<DeviationsTabProps> = ({ result, onSelectDeviationEdge, isDark }) => {
  if (result.deviatingEdges.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <CheckCircle2 className="w-9 h-9 text-emerald-500 mb-2" />
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          Zero Structural Deviations
        </p>
        <p className="text-xs text-slate-400 mt-1">
          All traces strictly adhere to the reference model.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr
            className={`border-b text-slate-500 dark:text-slate-400 font-semibold ${
              isDark
                ? 'border-slate-800 bg-slate-900/50'
                : 'border-slate-200 bg-slate-50/60'
            }`}
          >
            <th className="py-2.5 px-3">Transition</th>
            <th className="py-2.5 px-3">Cases</th>
            <th className="py-2.5 px-3">Prevalence</th>
            <th className="py-2.5 px-3">Sample IDs</th>
            <th className="py-2.5 px-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className={`divide-y ${isDark ? 'divide-slate-800/60' : 'divide-slate-100'}`}>
          {result.deviatingEdges.map((edge, idx) => {
            const pct =
              result.totalCases > 0
                ? ((edge.caseCount / result.totalCases) * 100).toFixed(1)
                : '0.0';
            return (
              <tr
                key={idx}
                className={`transition-colors ${
                  isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50/80'
                }`}
              >
                <td className="py-2.5 px-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-sans font-medium text-slate-800 dark:text-slate-200 flex-wrap">
                    <span
                      title={edge.source}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-normal break-words max-w-xs"
                    >
                      {edge.source}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span
                      title={edge.target}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-normal break-words max-w-xs"
                    >
                      {edge.target}
                    </span>
                  </div>
                </td>
                <td className="py-2.5 px-3 font-semibold text-rose-500">
                  {edge.caseCount}
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-1.5">
                    <div className="w-12 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${Math.min(100, Number(pct))}%` }}
                      />
                    </div>
                    <span className="font-mono text-slate-500">{pct}%</span>
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-1 flex-wrap">
                    {edge.sampleCaseIds.slice(0, 3).map((id, sIdx) => (
                      <span
                        key={sIdx}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      >
                        {id}
                      </span>
                    ))}
                    {edge.sampleCaseIds.length > 3 && (
                      <span className="text-[10px] text-slate-400">
                        +{edge.sampleCaseIds.length - 3}
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectDeviationEdge?.(edge.source, edge.target)}
                    className="px-2 py-1 rounded-md text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 transition-colors inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Target className="w-3 h-3" />
                    Focus Canvas
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

// ─── Case Roster Tab ─────────────────────────────────────────────────────────

interface CaseRosterTabProps {
  result: BpmnReplayResult;
  onSelectCaseTrace?: (caseId: string) => void;
  onInspectRawData?: (caseId: string) => void;
  isDark: boolean;
  filterCaseIds?: string[] | null;
  sopStatusByCase?: Map<string, { isCompliant: boolean; violationsCount: number }>;
}

const CaseRosterTab: React.FC<CaseRosterTabProps> = ({
  result,
  onSelectCaseTrace,
  onInspectRawData,
  isDark,
  filterCaseIds,
  sopStatusByCase,
}) => {
  const [filter, setFilter] = useState<TraceFilterMode>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const targetRecords = useMemo(() => {
    if (filterCaseIds && filterCaseIds.length > 0) {
      const allowed = new Set(filterCaseIds);
      return result.caseRecords.filter((rec) => allowed.has(rec.caseId));
    }
    return result.caseRecords;
  }, [result.caseRecords, filterCaseIds]);

  const counts = useMemo(() => {
    if (filterCaseIds && filterCaseIds.length > 0) {
      let compliant = 0;
      let deviating = 0;
      for (const rec of targetRecords) {
        if (rec.isCompliant) compliant++;
        else deviating++;
      }
      return { all: targetRecords.length, compliant, deviating };
    }
    return {
      all: result.caseRecords.length,
      compliant: result.compliantCases,
      deviating: result.nonCompliantCases,
    };
  }, [targetRecords, filterCaseIds, result]);

  const filtered = useMemo(() => {
    return targetRecords.filter((rec) => {
      if (filter === 'compliant' && !rec.isCompliant) return false;
      if (filter === 'deviating' && rec.isCompliant) return false;
      if (search.trim()) {
        return rec.caseId.toLowerCase().includes(search.trim().toLowerCase());
      }
      return true;
    });
  }, [targetRecords, filter, search]);

  const seg = isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200';

  return (
    <div className="flex flex-col gap-2">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
        <div className="relative flex-1 min-w-[140px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search case ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`pl-8 pr-3 py-1 rounded-lg text-xs border w-full outline-hidden transition-colors ${
              isDark
                ? 'bg-slate-800/80 border-slate-700 text-white placeholder-slate-500 focus:border-blue-500'
                : 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-blue-500'
            }`}
          />
        </div>
        <div className={`flex items-center p-0.5 rounded-lg border text-xs ${seg}`}>
          {(['all', 'compliant', 'deviating'] as TraceFilterMode[]).map((f) => {
            const count = counts[f];
            const isActive = f === filter;
            const cls = isActive
              ? f === 'all'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 shadow-xs'
                  : 'bg-white text-slate-900 shadow-xs'
                : f === 'compliant'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-rose-600 text-white shadow-xs'
              : f === 'compliant'
              ? 'text-emerald-600 dark:text-emerald-400'
              : f === 'deviating'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-slate-500';
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer capitalize ${cls}`}
              >
                {f === 'all' ? 'All' : f === 'compliant' ? 'Compliant' : 'Deviating'} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Case List */}
      <div
        className={`divide-y overflow-y-auto max-h-72 ${
          isDark ? 'divide-slate-800/60' : 'divide-slate-100'
        }`}
      >
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No cases match filter.
          </div>
        ) : (
          filtered.map((rec) => {
            const expanded = expandedId === rec.caseId;
            const sopInfo = sopStatusByCase?.get(rec.caseId);
            const sopCompliant = sopInfo ? sopInfo.isCompliant : true;
            const isAltRouteSopCompliant = !rec.isCompliant && sopCompliant;
            return (
              <div
                key={rec.caseId}
                className={`transition-colors ${
                  isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50/60'
                }`}
              >
                <div
                  className="p-3 px-4 flex items-center justify-between cursor-pointer select-none"
                  onClick={() => {
                    const nextExpanded = expanded ? null : rec.caseId;
                    setExpandedId(nextExpanded);
                    onSelectCaseTrace?.(nextExpanded ? rec.caseId : '');
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    {rec.isCompliant && sopCompliant ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : isAltRouteSopCompliant ? (
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    )}
                    <div>
                      <span className="font-mono font-bold text-xs text-slate-800 dark:text-slate-200">
                        {rec.caseId}
                      </span>
                      <div
                        className="flex items-center gap-1.5 mt-1 flex-wrap"
                        title={`Token Balance: ${rec.producedTokens} produced, ${rec.consumedTokens} consumed, ${rec.missingTokens} missing, ${rec.remainingTokens} remaining`}
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            rec.isCompliant
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                          }`}
                        >
                          Topological Route: {rec.isCompliant ? '✅ Aligned' : '⚠️ Alternative Route'}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            sopCompliant
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                          }`}
                        >
                          Business Rules: {sopCompliant ? '✅ 100% SOP Compliant' : `❌ ${sopInfo?.violationsCount ?? 0} Rule Breaches`}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {rec.consumedTokens} Steps Processed
                        </span>
                        {rec.missingTokens > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                            {rec.missingTokens} Steps Skipped
                          </span>
                        )}
                        {rec.remainingTokens > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            {rec.remainingTokens} Stalled
                          </span>
                        )}
                      </div>
                      {isAltRouteSopCompliant && (
                        <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                          Case took an alternative or looping route, but all SOP Business Rules were satisfied.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${fitnessBadge(
                        rec.fitnessScore
                      )}`}
                    >
                      {rec.fitnessScore.toFixed(1)}%
                    </span>
                    {rec.deviations.length > 0 ? (
                      <div className="flex items-center gap-1 text-xs text-slate-400">
                        <span>{rec.deviations.length}d</span>
                        {expanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-emerald-500 font-medium">100% Fit</span>
                    )}
                  </div>
                </div>

                {expanded && rec.deviations.length > 0 && (
                  <div
                    className={`px-4 pb-3 pt-2 border-t space-y-2 ${
                      isDark
                        ? 'bg-slate-900/50 border-slate-800'
                        : 'bg-slate-50/50 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200/50 dark:border-slate-800/50">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Deviations & Extra Activities:
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectRawData?.(rec.caseId);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 transition-colors cursor-pointer"
                        title={`View raw ground-truth events for ${rec.caseId}`}
                      >
                        <Table className="w-3.5 h-3.5" />
                        <span>View Raw Data</span>
                      </button>
                    </div>
                    {rec.deviations.map((dev, dIdx) => {
                      const hDev = humanizeDeviation(dev);
                      return (
                        <div
                          key={dIdx}
                          className="flex items-start gap-2.5 text-xs p-2.5 rounded-lg bg-rose-500/5 border border-rose-500/15 text-rose-700 dark:text-rose-300"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          <div className="space-y-0.5 flex-1 min-w-0">
                            <span className="font-bold text-[11px] tracking-wide text-rose-600 dark:text-rose-400 block">
                              {hDev.title}
                            </span>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed block break-words">
                              {hDev.description}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// ─── Gateways Tab ────────────────────────────────────────────────────────────

interface GatewaysTabProps {
  result: BpmnReplayResult;
  onSelectGateway?: (gatewayId: string) => void;
  isDark: boolean;
}

const GatewaysTab: React.FC<GatewaysTabProps> = ({ result, onSelectGateway, isDark }) => {
  if (result.concurrencyPairs.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-400">
        No parallel gateways detected in this reference model.
      </div>
    );
  }

  return (
    <div className="p-3 flex flex-wrap gap-2">
      {result.concurrencyPairs.map((pair, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => onSelectGateway?.(`${pair.activityA}||${pair.activityB}`)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
            isDark
              ? 'bg-amber-500/10 border-amber-500/20 text-amber-300 hover:bg-amber-500/20'
              : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
          }`}
        >
          <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
          <span className="font-semibold">{pair.activityA}</span>
          <span className="text-amber-500 font-bold">‖</span>
          <span className="font-semibold">{pair.activityB}</span>
        </button>
      ))}
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

export const BpmnReplayDashboard: React.FC<BpmnReplayDashboardProps> = ({
  replayResult,
  bpmnParseResult,
  sopAuditResult,
  onRunReplay,
  isEvaluating = false,
  onSelectDeviationEdge,
  onSelectCaseTrace,
  onInspectRawData,
  onSelectGateway,
  onFocusDeviatingEdge,
  onInspectCaseTrace,
  theme = 'light',
  initialTab,
  filterCaseIds,
}) => {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<SubTab>(initialTab || 'deviations');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, filterCaseIds]);

  const filterCaseIdsSet = useMemo(
    () => (filterCaseIds && filterCaseIds.length > 0 ? new Set(filterCaseIds) : null),
    [filterCaseIds]
  );

  const filteredCaseCount = useMemo(() => {
    if (!replayResult) return 0;
    if (!filterCaseIdsSet) return replayResult.caseRecords.length;
    return replayResult.caseRecords.filter((r) => filterCaseIdsSet.has(r.caseId)).length;
  }, [replayResult, filterCaseIdsSet]);

  const sopStatusByCase = useMemo(() => {
    const map = new Map<string, { isCompliant: boolean; violationsCount: number }>();
    const records = sopAuditResult?.caseAuditRecords || sopAuditResult?.caseRecords || [];
    for (const ar of records) {
      if (!ar || !ar.caseId) continue;
      const violationsCount = typeof ar.totalViolations === 'number' ? ar.totalViolations : (ar.violations?.length ?? 0);
      const isCompliant = Boolean(ar.isWhitelisted) || (typeof ar.isCompliant === 'boolean' ? ar.isCompliant : violationsCount === 0);
      map.set(ar.caseId, { isCompliant, violationsCount: isCompliant ? 0 : violationsCount });
    }
    return map;
  }, [sopAuditResult]);

  // Merge legacy callbacks
  const handleSelectDeviation = onSelectDeviationEdge ?? onFocusDeviatingEdge;
  const handleSelectCase = onSelectCaseTrace ?? onInspectCaseTrace;

  const container = isDark
    ? 'bg-slate-950 border-slate-800'
    : 'bg-slate-50 border-slate-200';

  const tabBar = isDark
    ? 'bg-slate-900/80 border-slate-800'
    : 'bg-white border-slate-200 shadow-xs';

  const tabActive = isDark
    ? 'bg-slate-800 text-sky-400 shadow-xs'
    : 'bg-white text-blue-600 shadow-xs border border-slate-200';

  const tabInactive = 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white';

  // ── Two-Stage: show preview banner if BPMN parsed but replay not done ──
  if (!replayResult && bpmnParseResult) {
    return (
      <div className={`flex-1 flex flex-col h-full border-l transition-colors ${container}`}>
        <div className="p-4">
          <PreviewBanner
            parseResult={bpmnParseResult}
            onRunReplay={onRunReplay}
            isEvaluating={isEvaluating}
            isDark={isDark}
          />
        </div>
      </div>
    );
  }

  // ── Empty state ───────────────────────────────────────────────────────────
  if (!replayResult) {
    return (
      <div
        className={`flex-1 flex items-center justify-center h-full border-l text-xs text-slate-400 ${container}`}
      >
        Select a reference model to begin.
      </div>
    );
  }

  const devCount = replayResult.deviatingEdges.length;
  const gatewayCount = replayResult.concurrencyPairs.length;

  const tabs: { key: SubTab; label: string }[] = [
    { key: 'deviations', label: `\u26a0\ufe0f Deviations (${devCount})` },
    { key: 'roster', label: `\ud83d\udccb Case Roster (${filteredCaseCount})` },
    { key: 'gateways', label: `\u26a1 Gateways (${gatewayCount})` },
  ];

  return (
    <div
      className={`flex-1 flex flex-col h-full border-l overflow-hidden transition-colors ${container}`}
    >
      {/* Executive KPI Bar */}
      <div className="px-3 pt-2.5 pb-1 shrink-0">
        <KpiBar result={replayResult} isDark={isDark} />
      </div>

      {/* Sub-Tab Bar */}
      <div
        className={`flex items-center gap-1 px-3 py-1.5 border-b shrink-0 transition-colors ${tabBar}`}
      >
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeTab === key ? tabActive : tabInactive
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'deviations' && (
          <DeviationsTab
            result={replayResult}
            onSelectDeviationEdge={handleSelectDeviation}
            isDark={isDark}
          />
        )}
        {activeTab === 'roster' && (
          <CaseRosterTab
            result={replayResult}
            onSelectCaseTrace={handleSelectCase}
            onInspectRawData={onInspectRawData}
            isDark={isDark}
            filterCaseIds={filterCaseIds}
            sopStatusByCase={sopStatusByCase}
          />
        )}
        {activeTab === 'gateways' && (
          <GatewaysTab
            result={replayResult}
            onSelectGateway={onSelectGateway}
            isDark={isDark}
          />
        )}
      </div>
    </div>
  );
};

export default BpmnReplayDashboard;
