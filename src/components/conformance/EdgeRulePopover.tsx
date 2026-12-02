import React, { useState, useMemo } from 'react';
import { X, GitMerge, ShieldAlert, Plus, Trash2 } from 'lucide-react';
import type { Edge } from '@xyflow/react';
import type { ConformanceRule, ConformanceAuditResult, RuleType } from '../../types/conformance';
import { getRuleSource, getRuleTarget } from '../../types/conformance';
import type { BpmnEdgeData } from '../../utils/bpmnLayout';
import { formatDuration } from '../../services/tauriApi';

export interface EdgeRulePopoverProps {
  edge: Edge<BpmnEdgeData>;
  anchor: { x: number; y: number };
  rules: ConformanceRule[];
  auditResult?: ConformanceAuditResult | null;
  onClose: () => void;
  onSaveRule?: (rule: ConformanceRule) => void;
  onDeleteRule?: (ruleId: string) => void;
  onIntegrateToBaseline?: (source: string, target: string) => void;
  readOnly?: boolean;
  onSwitchToEditor?: () => void;
  theme?: 'dark' | 'light';
}

export const EdgeRulePopover: React.FC<EdgeRulePopoverProps> = ({
  edge,
  anchor,
  rules,
  auditResult,
  onClose,
  onSaveRule,
  onDeleteRule,
  onIntegrateToBaseline,
  readOnly = false,
  onSwitchToEditor,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const source = edge.source;
  const target = edge.target;
  const isSelfLoop = source === target || Boolean(edge.data?.isSelfLoop);
  const isDeviating = Boolean(edge.data?.isDeviating);
  const deviationCaseCount = edge.data?.deviationCaseCount || 1;

  // 1. Filter existing relational rules on this transition
  const edgeRules = useMemo(() => {
    return rules.filter((r) => {
      const srcMatch = getRuleSource(r).toLowerCase() === source.toLowerCase();
      const tgtMatch = getRuleTarget(r).toLowerCase() === target.toLowerCase();
      const isRelational = [
        'sla_max_duration',
        'max_transition_repeats',
        'directly_follows',
        'forbidden_transition',
      ].includes(r.ruleType);
      return srcMatch && tgtMatch && isRelational;
    });
  }, [rules, source, target]);

  // 2. Local state for adding rule
  const [isAdding, setIsAdding] = useState(false);
  const [ruleType, setRuleType] = useState<
    'sla_max_duration' | 'max_transition_repeats' | 'directly_follows' | 'forbidden_transition'
  >('sla_max_duration');
  const [durationValue, setDurationValue] = useState<number>(3600); // 1 hour default
  const [repeatLimit, setRepeatLimit] = useState<number>(1);

  // Viewport clamping
  const popoverWidth = 340;
  const popoverHeight = 380;
  const clampedX = Math.min(
    Math.max(16, anchor.x - 170),
    (typeof window !== 'undefined' ? window.innerWidth : 1200) - popoverWidth - 16
  );
  const clampedY = Math.min(
    Math.max(16, anchor.y + 12),
    (typeof window !== 'undefined' ? window.innerHeight : 800) - popoverHeight - 16
  );

  const handleSave = () => {
    let name = `${source} ➔ ${target}`;
    if (ruleType === 'sla_max_duration') {
      name = `SLA: ${source} ➔ ${target} ≤ ${formatDuration(durationValue)}`;
    } else if (ruleType === 'max_transition_repeats') {
      name = `Loop Limit: ${source} ➔ ${target} ≤ ${repeatLimit}x`;
    } else if (ruleType === 'directly_follows') {
      name = `Direct Sequence: ${source} ➔ ${target}`;
    } else if (ruleType === 'forbidden_transition') {
      name = `Forbidden Flow: ${source} ➔ ${target}`;
    }

    const newRule: ConformanceRule = {
      id: `rule_edge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      ruleType: ruleType as RuleType,
      sourceActivity: source,
      activityA: source,
      targetActivity: target,
      activityB: target,
      targetEdgeSource: source,
      targetEdgeTarget: target,
      maxDurationSeconds: ruleType === 'sla_max_duration' ? durationValue : undefined,
      maxOccurrences: ruleType === 'max_transition_repeats' ? repeatLimit : undefined,
      enabled: true,
      isEnabled: true,
      createdAt: Date.now(),
    };
    onSaveRule?.(newRule);
    setIsAdding(false);
  };

  return (
    <div
      style={{ left: clampedX, top: clampedY }}
      className={`fixed z-50 w-[340px] rounded-2xl border p-4 shadow-2xl backdrop-blur-xl transition-all ${
        isDark
          ? 'bg-slate-900/95 border-slate-700/80 text-slate-100'
          : 'bg-white/95 border-slate-200 text-slate-800'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
            {readOnly
              ? 'Transition Inspection (Read-Only)'
              : isSelfLoop
                ? 'Self-Loop Relational Rule'
                : 'Sequence Transition Rule'}
          </span>
          <div className="flex items-center gap-1.5 text-xs font-black truncate max-w-[240px]">
            <span className="truncate">{source}</span>
            <span className="text-slate-400">{isSelfLoop ? '↺' : '➔'}</span>
            <span className="truncate">{target}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Integrate to Baseline Banner for Deviations */}
      {isDeviating && (
        <div className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 space-y-2">
          <div className="flex items-start gap-2 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-tight">
              <span className="font-bold">Detected Structural Deviation</span>
              <p className="text-[10px] opacity-80">
                Occurred across {deviationCaseCount} case{deviationCaseCount !== 1 ? 's' : ''} outside the active baseline model.
              </p>
            </div>
          </div>
          {!readOnly && onIntegrateToBaseline && (
            <button
              type="button"
              onClick={() => {
                onIntegrateToBaseline(source, target);
                onClose();
              }}
              className="w-full py-1.5 px-3 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <GitMerge className="w-3.5 h-3.5" />
              Integrate to Baseline Model
            </button>
          )}
        </div>
      )}

      {/* Existing Rules List */}
      <div className="py-3 space-y-2 max-h-40 overflow-y-auto">
        {edgeRules.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 italic text-center py-2">
            No relational rules attached to this transition.
          </p>
        ) : (
          edgeRules.map((r) => {
            const auditRes = auditResult?.ruleResults?.find((res) => res.ruleId === r.id);
            const violationCount = auditRes?.violationCount || 0;
            return (
              <div
                key={r.id}
                className="flex items-center justify-between p-2 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <div className="truncate mr-2">
                  <div className="font-semibold truncate">{r.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {r.ruleType === 'sla_max_duration' &&
                      `SLA ≤ ${r.maxDurationSeconds ? formatDuration(r.maxDurationSeconds) : 'Th'}`}
                    {r.ruleType === 'max_transition_repeats' && `Max ${r.maxOccurrences || 1}x`}
                    {r.ruleType === 'directly_follows' && 'Directly Follows'}
                    {r.ruleType === 'forbidden_transition' && 'Forbidden Transition'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {violationCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                      ⚠️ {violationCount}
                    </span>
                  )}
                  {!readOnly && onDeleteRule && (
                    <button
                      type="button"
                      onClick={() => onDeleteRule(r.id)}
                      className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                      title="Delete rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Rule Form (Editor Only) / Read-Only Footer (Audit View) */}
      {readOnly ? (
        <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-[10px] text-slate-400 dark:text-slate-500">
            Audit View is read-only.
          </span>
          {onSwitchToEditor && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToEditor();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              Switch to Model Editor
            </button>
          )}
        </div>
      ) : isAdding ? (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Relational Rule Type
            </label>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setRuleType('sla_max_duration')}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'sla_max_duration'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                SLA Duration
              </button>
              <button
                type="button"
                onClick={() => setRuleType('max_transition_repeats')}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'max_transition_repeats'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                Loop Limit
              </button>
              <button
                type="button"
                onClick={() => setRuleType('directly_follows')}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'directly_follows'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                Direct Follows
              </button>
              <button
                type="button"
                onClick={() => setRuleType('forbidden_transition')}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'forbidden_transition'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                Forbidden
              </button>
            </div>
          </div>

          {ruleType === 'sla_max_duration' && (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Max Duration Threshold
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={durationValue}
                  onChange={(e) => setDurationValue(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                />
                <span className="text-xs text-slate-400">sec</span>
              </div>
            </div>
          )}

          {ruleType === 'max_transition_repeats' && (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Max Repeat Limit
              </label>
              <input
                type="number"
                min={1}
                value={repeatLimit}
                onChange={(e) => setRepeatLimit(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              />
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="flex-1 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 py-1 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-xs cursor-pointer"
            >
              Save Rule
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="w-full py-1.5 rounded-xl text-xs font-semibold border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 hover:text-indigo-500 flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-slate-500 dark:text-slate-400"
        >
          <Plus className="w-3.5 h-3.5" />
          Attach Transition Rule
        </button>
      )}
    </div>
  );
};

export default EdgeRulePopover;
