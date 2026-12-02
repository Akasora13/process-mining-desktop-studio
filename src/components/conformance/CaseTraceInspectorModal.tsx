import React, { useState, useEffect, useMemo, useId } from 'react';
import {
  X,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  User,
  ArrowDown,
  Layers,
  Check,
  AlertOctagon,
  Calendar,
  Compass,
  Table,
} from 'lucide-react';
import type { CaseAuditRecord, ConformanceRule, RuleViolation } from '../../types/conformance';
import type { EventRecord } from '../../types/processMining';
import { formatDuration } from '../../services/tauriApi';

export interface CaseTraceInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseId: string | null;
  caseRecord?: CaseAuditRecord | null;
  events?: EventRecord[];
  caseEvents?: EventRecord[];
  rules?: ConformanceRule[];
  theme?: 'dark' | 'light';
  /** Feature 33 Extensions */
  onInspectOnCanvas?: (caseId: string) => void;
  onViewRawData?: (caseId: string) => void;
  onWhitelistViolation?: (caseId: string, violation: RuleViolation) => void;
}

export const CaseTraceInspectorModal: React.FC<CaseTraceInspectorModalProps> = ({
  isOpen,
  onClose,
  caseId,
  caseRecord,
  events = [],
  caseEvents,
  rules = [],
  theme = 'light',
  onInspectOnCanvas,
  onViewRawData,
  onWhitelistViolation,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'violations_only'>('all');
  const titleId = useId();

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Extract and sort chronological events for the selected case
  const traceEvents = useMemo(() => {
    if (!caseId) return [];
    const sourceList = caseEvents && caseEvents.length > 0
      ? caseEvents
      : events.filter((e) => e.case_id === caseId);

    return [...sourceList].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [events, caseEvents, caseId]);

  // Calculate total case duration
  const totalDurationSeconds = useMemo(() => {
    if (caseRecord?.durationSeconds !== undefined && Number.isFinite(caseRecord.durationSeconds)) {
      return caseRecord.durationSeconds;
    }
    if (traceEvents.length <= 1) return 0;
    const start = new Date(traceEvents[0].timestamp).getTime();
    const end = new Date(traceEvents[traceEvents.length - 1].timestamp).getTime();
    return Math.max(0, (end - start) / 1000);
  }, [caseRecord, traceEvents]);

  // Group violations by activityIndex (step index) and partition case-level violations
  const { stepViolationsMap, caseLevelViolations } = useMemo(() => {
    const map = new Map<number, RuleViolation[]>();
    const unanchored: RuleViolation[] = [];
    const violations = caseRecord?.violations || [];

    for (const v of violations) {
      if (
        typeof v.activityIndex === 'number' &&
        v.activityIndex >= 0 &&
        v.activityIndex < traceEvents.length
      ) {
        const list = map.get(v.activityIndex) || [];
        list.push(v);
        map.set(v.activityIndex, list);
      } else {
        unanchored.push(v);
      }
    }
    return { stepViolationsMap: map, caseLevelViolations: unanchored };
  }, [caseRecord, traceEvents]);

  // Evaluate passed vs failed rules for this case
  const { passedRules, failedRules } = useMemo(() => {
    const activeRules = rules.filter((r) =>
      r.isEnabled !== undefined ? r.isEnabled : r.enabled !== false
    );
    const violatedIds = new Set(
      caseRecord?.violatedRuleIds || (caseRecord?.violations || []).map((v) => v.ruleId)
    );

    const passed: ConformanceRule[] = [];
    const failed: { rule: ConformanceRule; violations: RuleViolation[] }[] = [];

    for (const r of activeRules) {
      if (violatedIds.has(r.id)) {
        const matchingViolations = (caseRecord?.violations || []).filter((v) => v.ruleId === r.id);
        failed.push({ rule: r, violations: matchingViolations });
      } else {
        passed.push(r);
      }
    }

    return { passedRules: passed, failedRules: failed };
  }, [rules, caseRecord]);

  // Filtered timeline steps
  const displayedSteps = useMemo(() => {
    return traceEvents
      .map((ev, idx) => ({
        event: ev,
        index: idx,
        violations: stepViolationsMap.get(idx) || [],
      }))
      .filter((step) => {
        if (filterMode === 'violations_only') {
          return step.violations.length > 0;
        }
        return true;
      });
  }, [traceEvents, stepViolationsMap, filterMode]);

  const isDark = theme === 'dark';

  if (!isOpen || !caseId) return null;

  const isCompliant = caseRecord ? caseRecord.isCompliant : true;
  const rawFitness = caseRecord?.fitnessScore !== undefined ? caseRecord.fitnessScore : (caseRecord?.fitness !== undefined ? caseRecord.fitness * 100 : 100);
  const fitnessScore = Math.max(0, Math.min(100, Number.isFinite(rawFitness) ? rawFitness : 100));
  const totalViolations = caseRecord?.totalViolations ?? (caseRecord?.violations?.length ?? 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 backdrop-blur-xs select-none ${
        isDark ? 'bg-slate-950/80' : 'bg-slate-900/60'
      }`}
      onClick={onClose}
    >
      <div
        className={`border rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
          isDark
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between backdrop-blur-md ${
            isDark
              ? 'border-slate-800 bg-slate-900/90'
              : 'border-slate-200 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-3">
            {(() => {
              const isWhitelisted = Boolean(caseRecord?.isWhitelisted);
              const isAltRoute = caseRecord?.overallVerdict === 'alternative_route_sop_compliant';
              const isSopViolation = Boolean(caseRecord?.ruleStatus && !caseRecord.ruleStatus.isCompliant);

              const badgeStyle = isWhitelisted || isAltRoute
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                : isCompliant
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30';

              const badgeLabel = isWhitelisted
                ? 'Whitelisted'
                : isAltRoute
                  ? 'Alternative Route • SOP Compliant'
                  : isCompliant
                    ? 'Compliant'
                    : isSopViolation
                      ? 'SOP Violation'
                      : 'Non-Compliant';

              return (
                <>
                  <div className={`p-2 rounded-xl border ${badgeStyle}`}>
                    {isCompliant || isWhitelisted ? (
                      <ShieldCheck className="w-5 h-5" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 id={titleId} className="text-base font-bold font-mono">
                        {caseId}
                      </h2>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badgeStyle}`}>
                        {badgeLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Case Trace Forensic Inspector &bull; {traceEvents.length} total events
                    </p>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="flex items-center gap-4">
            {/* KPI Badges */}
            <div className="hidden sm:flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">Fitness:</span>
                <span
                  className={`font-bold font-mono ${
                    fitnessScore >= 90
                      ? 'text-emerald-500'
                      : fitnessScore >= 70
                      ? 'text-amber-500'
                      : 'text-rose-500'
                  }`}
                >
                  {fitnessScore.toFixed(1)}%
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-mono text-slate-600 dark:text-slate-300">
                  {formatDuration(totalDurationSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">Violations:</span>
                <span
                  className={`font-bold font-mono ${
                    totalViolations > 0 ? 'text-rose-500' : 'text-emerald-500'
                  }`}
                >
                  {totalViolations}
                </span>
              </div>
            </div>

            {onInspectOnCanvas && caseId && (
              <button
                type="button"
                onClick={() => {
                  onInspectOnCanvas(caseId);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 transition-colors cursor-pointer"
                title="Inspect this case trace on the Conformance Canvas overlay"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Inspect on Canvas</span>
              </button>
            )}

            {onViewRawData && caseId && (
              <button
                type="button"
                onClick={() => onViewRawData(caseId)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 transition-colors cursor-pointer"
                title="View raw ingested event logs for this case"
              >
                <Table className="w-3.5 h-3.5" />
                <span>View Raw Data</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close trace inspector"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Dual-Perspective Verdict Strip */}
          {(caseRecord?.topologyStatus || caseRecord?.ruleStatus) && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                {caseRecord.topologyStatus && (
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                      caseRecord.topologyStatus.isAligned
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    }`}
                  >
                    <span>
                      Topological Route:{' '}
                      {caseRecord.topologyStatus.isAligned
                        ? '✅ Aligned with Graph Baseline'
                        : `⚠️ Alternative Route (${caseRecord.topologyStatus.deviationsCount} deviation${caseRecord.topologyStatus.deviationsCount === 1 ? '' : 's'})`}
                    </span>
                  </div>
                )}
                {caseRecord.ruleStatus && (
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                      caseRecord.ruleStatus.isCompliant
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                    }`}
                  >
                    <span>
                      Business Rules:{' '}
                      {caseRecord.ruleStatus.isCompliant
                        ? '✅ 100% SOP Compliant'
                        : `❌ ${caseRecord.ruleStatus.violationsCount} Rule Breach${caseRecord.ruleStatus.violationsCount === 1 ? '' : 'es'}`}
                    </span>
                  </div>
                )}
              </div>

              {caseRecord.overallVerdict === 'alternative_route_sop_compliant' && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Alternative Route • SOP Compliant: </span>
                    This case followed an alternative or looping sequence compared to the Graph Baseline diagram, while satisfying 100% of active SOP Business Rules.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Rules Summary Card */}
          <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[11px]">
                Rule Evaluation Summary for this Case
              </span>
              <span className="text-slate-400 font-mono text-[11px]">
                {passedRules.length} Passed &bull; {failedRules.length} Failed
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {failedRules.map(({ rule, violations }) => (
                <div
                  key={rule.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-medium"
                  title={violations.map((v) => v.description).join('\n')}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{rule.name}</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500/20 text-[10px] font-bold">
                    {violations.length}
                  </span>
                </div>
              ))}

              {passedRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-medium"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{rule.name}</span>
                </div>
              ))}

              {rules.length === 0 && (
                <span className="text-xs text-slate-400 italic">No active rules configured.</span>
              )}
            </div>
          </div>

          {/* Case-Level Violations Callout (Missing Mandatory or Case SLA breach) */}
          {caseLevelViolations.length > 0 && (
            <div className="space-y-2">
              {caseLevelViolations.map((v, i) => (
                <div
                  key={`case-v-${i}`}
                  className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <AlertOctagon className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-bold flex items-center gap-2">
                        <span>Trace-Level Violation:</span>
                        <span className="px-1.5 py-0.2 text-[10px] uppercase font-mono rounded bg-rose-500/20 text-rose-500">
                          {v.ruleType.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{v.description}</p>
                    </div>
                  </div>
                  {onWhitelistViolation && caseId && (
                    <button
                      type="button"
                      onClick={() => onWhitelistViolation(caseId, v)}
                      className="shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors cursor-pointer flex items-center gap-1"
                      title="Whitelist this case-level violation"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Whitelist Violation</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Timeline View Filter Controls */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Layers className="w-4 h-4 text-slate-400" />
              <span>Step-by-Step Execution Sequence</span>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Steps ({traceEvents.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('violations_only')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  filterMode === 'violations_only'
                    ? 'bg-rose-500 text-white shadow-xs font-bold'
                    : 'text-slate-500 hover:text-rose-500'
                }`}
              >
                Violations Only ({caseRecord?.totalViolations ?? (caseRecord?.violations?.length ?? 0)})
              </button>
            </div>
          </div>

          {/* Chronological Vertical Timeline */}
          {displayedSteps.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              No steps match the active filter criteria.
            </div>
          ) : (
            <div className="relative pl-6 space-y-6 before:absolute before:left-2.75 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
              {displayedSteps.map(({ event, index, violations }) => {
                const hasViolation = violations.length > 0;
                const prevEvent = index > 0 ? traceEvents[index - 1] : null;
                const stepDeltaSeconds = prevEvent
                  ? Math.max(
                      0,
                      (new Date(event.timestamp).getTime() - new Date(prevEvent.timestamp).getTime()) /
                        1000
                    )
                  : 0;

                return (
                  <div key={`${event.activity}-${index}`} className="relative group">
                    {/* Step Node Marker on Vertical Line */}
                    <div
                      className={`absolute -left-6 top-1.5 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold font-mono border-2 transition-transform group-hover:scale-110 ${
                        hasViolation
                          ? 'bg-rose-50 dark:bg-rose-950 border-rose-500 text-rose-500 ring-4 ring-rose-500/10'
                          : 'bg-emerald-50 dark:bg-emerald-950 border-emerald-500 text-emerald-500'
                      }`}
                    >
                      {hasViolation ? '!' : index + 1}
                    </div>

                    {/* Step Event Card */}
                    <div
                      className={`p-3.5 rounded-xl border transition-all ${
                        hasViolation
                          ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/60 shadow-xs'
                          : 'bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-slate-400 font-semibold">
                              Step {index + 1}
                            </span>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {event.activity}
                            </h4>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1 font-mono text-[11px]">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              <span>{new Date(event.timestamp).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')}</span>
                            </div>

                            {index > 0 && (
                              <div className="flex items-center gap-1 font-mono text-[11px] text-slate-400">
                                <ArrowDown className="w-3 h-3" />
                                <span>+ {formatDuration(stepDeltaSeconds)}</span>
                              </div>
                            )}

                            {event.resource && (
                              <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]">
                                <User className="w-3 h-3 text-slate-400" />
                                <span>{event.resource}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Status Checkmark / Warning Icon */}
                        <div>
                          {hasViolation ? (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/30">
                              <AlertTriangle className="w-3 h-3" />
                              Violation
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              Conforming
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Step Violations Callout Box */}
                      {hasViolation && (
                        <div className="mt-3 pt-3 border-t border-rose-200 dark:border-rose-900/50 space-y-2">
                          {violations.map((v, vIdx) => (
                            <div
                              key={`step-violation-${vIdx}`}
                              className="p-2.5 rounded-lg bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2.5"
                            >
                              <div className="flex items-start gap-2.5">
                                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold">{v.ruleName}</span>
                                    <span className="px-1.5 py-0.2 rounded text-[9px] uppercase font-mono font-bold bg-rose-500/20 text-rose-500">
                                      {v.ruleType.replace('_', ' ')}
                                    </span>
                                    {v.actualDurationSeconds !== undefined &&
                                      v.maxDurationSeconds !== undefined && (
                                        <span className="font-mono text-[10px] text-rose-400">
                                          (Actual: {formatDuration(v.actualDurationSeconds)} &gt; Max:{' '}
                                          {formatDuration(v.maxDurationSeconds)})
                                        </span>
                                      )}
                                  </div>
                                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                    {v.description}
                                  </p>
                                </div>
                              </div>
                              {onWhitelistViolation && caseId && (
                                <button
                                  type="button"
                                  onClick={() => onWhitelistViolation(caseId, v)}
                                  className="shrink-0 px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-800 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors cursor-pointer flex items-center gap-1"
                                  title="Whitelist this step violation"
                                >
                                  <ShieldCheck className="w-3 h-3 text-amber-500" />
                                  <span>Whitelist Violation</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div>
            Case Trace Length: <span className="font-bold text-slate-700 dark:text-slate-200">{traceEvents.length} events</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl font-medium text-slate-700 dark:text-slate-200 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};

export default CaseTraceInspectorModal;
