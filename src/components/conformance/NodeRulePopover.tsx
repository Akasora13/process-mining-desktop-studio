import React, { useState, useMemo } from 'react';
import { X, Trash2, Plus } from 'lucide-react';
import type { Node } from '@xyflow/react';
import type { ConformanceRule, ConformanceAuditResult, RuleType } from '../../types/conformance';
import { getRuleSource, getRuleTarget } from '../../types/conformance';
import type { BpmnNodeData } from '../../utils/bpmnLayout';
import { summarizeRuleBreachTargets } from '../../utils/conformanceAnalytics';

export interface NodeRulePopoverProps {
  node: Node<BpmnNodeData>;
  anchor: { x: number; y: number };
  rules: ConformanceRule[];
  auditResult?: ConformanceAuditResult | null;
  onClose: () => void;
  onSaveRule?: (rule: ConformanceRule) => void;
  onDeleteRule?: (ruleId: string) => void;
  readOnly?: boolean;
  onSwitchToEditor?: () => void;
  theme?: 'dark' | 'light';
}

export const NodeRulePopover: React.FC<NodeRulePopoverProps> = ({
  node,
  anchor,
  rules,
  auditResult,
  onClose,
  onSaveRule,
  onDeleteRule,
  readOnly = false,
  onSwitchToEditor,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const activityLabel = node.data?.label || node.id;

  // 1. Filter existing entity & sequence rules anchored to this node
  const nodeRules = useMemo(() => {
    return rules.filter(
      (r) =>
        getRuleSource(r).trim().toLowerCase() === activityLabel.trim().toLowerCase() &&
        [
          'mandatory',
          'forbidden',
          'max_activity_occurrences',
          'max_repetitions',
          'directly_follows',
          'eventually_follows',
        ].includes(r.ruleType)
    );
  }, [rules, activityLabel]);

  // 2. Local state for adding/editing a rule
  const [isAdding, setIsAdding] = useState(false);
  const [ruleType, setRuleType] = useState<'mandatory' | 'forbidden' | 'max_activity_occurrences'>('mandatory');
  const [threshold, setThreshold] = useState<number>(1);
  const [ruleName, setRuleName] = useState<string>(`Mandatory: ${activityLabel}`);

  // Viewport clamping
  const popoverWidth = 320;
  const popoverHeight = 340;
  const clampedX = Math.min(
    Math.max(16, anchor.x - 160),
    (typeof window !== 'undefined' ? window.innerWidth : 1200) - popoverWidth - 16
  );
  const clampedY = Math.min(
    Math.max(16, anchor.y + 12),
    (typeof window !== 'undefined' ? window.innerHeight : 800) - popoverHeight - 16
  );

  const handleSave = () => {
    const newRule: ConformanceRule = {
      id: `rule_node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: ruleName.trim() || `${ruleType}: ${activityLabel}`,
      ruleType: ruleType as RuleType,
      sourceActivity: activityLabel,
      activityA: activityLabel,
      targetNodeId: node.id,
      minOccurrences: ruleType === 'mandatory' ? Math.max(1, threshold) : undefined,
      maxOccurrences: ruleType === 'max_activity_occurrences' ? Math.max(1, threshold) : undefined,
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
      className={`fixed z-50 w-80 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl transition-all ${
        isDark
          ? 'bg-slate-900/95 border-slate-700/80 text-slate-100'
          : 'bg-white/95 border-slate-200 text-slate-800'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500">
            {readOnly ? 'Node Inspection (Read-Only)' : 'Node Entity Rules'}
          </span>
          <h4 className="text-sm font-black truncate max-w-[220px]" title={activityLabel}>
            {activityLabel}
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Existing Rules List */}
      <div className="py-3 space-y-2 max-h-44 overflow-y-auto">
        {nodeRules.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 italic text-center py-2">
            No existence rules attached to this activity.
          </p>
        ) : (
          nodeRules.map((r) => {
            const auditRes =
              auditResult?.ruleResults?.find((res) => res.ruleId === r.id) ??
              auditResult?.ruleEvaluations?.find((res) => res.ruleId === r.id);
            const breachSummary = summarizeRuleBreachTargets(r, auditResult);
            const violationCount = auditRes?.violationCount ?? breachSummary.totalViolations ?? 0;
            return (
              <div
                key={r.id}
                className="flex items-center justify-between p-2 rounded-xl border border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <div className="min-w-0 flex-1 mr-2">
                  <div className="font-semibold truncate">{r.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {r.ruleType === 'mandatory' && `Mandatory (≥ ${r.minOccurrences || 1}x)`}
                    {r.ruleType === 'forbidden' && 'Forbidden (0x)'}
                    {(r.ruleType === 'max_activity_occurrences' || r.ruleType === 'max_repetitions') &&
                      `Max ${r.maxOccurrences || 1}x`}
                    {r.ruleType === 'directly_follows' && `Must Next: ${getRuleTarget(r)}`}
                    {r.ruleType === 'eventually_follows' && `Before: ${getRuleTarget(r)}`}
                  </div>
                  {violationCount > 0 && breachSummary.actualTargets.length > 0 && (
                    <div className="text-[10px] text-rose-500 dark:text-rose-400 mt-0.5 whitespace-normal break-words">
                      Actual breaches:{' '}
                      {breachSummary.actualTargets.map((t) => `→ ${t.target} (${t.count})`).join(', ')}
                    </div>
                  )}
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
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              Switch to Model Editor
            </button>
          )}
        </div>
      ) : isAdding ? (
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Rule Type
            </label>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => {
                  setRuleType('mandatory');
                  setRuleName(`Mandatory: ${activityLabel}`);
                }}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'mandatory'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                Mandatory
              </button>
              <button
                type="button"
                onClick={() => {
                  setRuleType('forbidden');
                  setRuleName(`Forbidden: ${activityLabel}`);
                }}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'forbidden'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                Forbidden
              </button>
              <button
                type="button"
                onClick={() => {
                  setRuleType('max_activity_occurrences');
                  setRuleName(`Max Occurrences: ${activityLabel}`);
                }}
                className={`py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                  ruleType === 'max_activity_occurrences'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                Limit (≤Nx)
              </button>
            </div>
          </div>

          {ruleType !== 'forbidden' && (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                {ruleType === 'mandatory' ? 'Min Occurrences' : 'Max Occurrences Limit'}
              </label>
              <input
                type="number"
                min={1}
                value={threshold}
                onChange={(e) => setThreshold(Math.max(1, parseInt(e.target.value, 10) || 1))}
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
          className="w-full py-1.5 rounded-xl text-xs font-semibold border border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-500 flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-slate-500 dark:text-slate-400"
        >
          <Plus className="w-3.5 h-3.5" />
          Attach Existence Rule
        </button>
      )}
    </div>
  );
};

export default NodeRulePopover;
