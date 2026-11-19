import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  ArrowRight,
  ChevronsRight,
  CheckCircle2,
  Ban,
  Clock,
  AlertTriangle,
  Edit2,
  Copy,
  Trash2,
  X,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import type {
  ConformanceRule,
  RuleEvaluationResult,
  RuleConflictWarning,
  RuleType,
} from '../../types/conformance';
import {
  getRuleSource,
  getRuleTarget,
  isRuleActive,
} from '../../types/conformance';
import { getConflictsForRule } from '../../utils/ruleValidator';
import { formatDuration } from '../../services/tauriApi';

export interface ActiveRulesMatrixProps {
  rules: ConformanceRule[];
  ruleResults?: RuleEvaluationResult[];
  ruleEvaluations?: RuleEvaluationResult[];
  conflictWarnings?: RuleConflictWarning[];
  onToggleRule: (ruleId: string) => void;
  onEditRule: (rule: ConformanceRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onDuplicateRule?: (rule: ConformanceRule) => void;
  onAddRule: () => void;
  isLoading?: boolean;
  theme?: 'dark' | 'light';
}

export const ActiveRulesMatrix: React.FC<ActiveRulesMatrixProps> = ({
  rules,
  ruleResults,
  ruleEvaluations,
  conflictWarnings: _externalWarnings,
  onToggleRule,
  onEditRule,
  onDeleteRule,
  onDuplicateRule,
  onAddRule,
  isLoading = false,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [search, setSearch] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [activeConflictRuleId, setActiveConflictRuleId] = useState<string | null>(null);

  // Accept either ruleResults or ruleEvaluations
  const evaluationsList = useMemo(() => {
    return ruleResults || ruleEvaluations || [];
  }, [ruleResults, ruleEvaluations]);

  // Map rule evaluations by ruleId for fast O(1) lookup
  const evalMap = useMemo(() => {
    const map = new Map<string, RuleEvaluationResult>();
    for (const res of evaluationsList) {
      map.set(res.ruleId, res);
    }
    return map;
  }, [evaluationsList]);

  // Map conflicts by ruleId using getConflictsForRule
  const conflictsByRule = useMemo(() => {
    const map = new Map<string, RuleConflictWarning[]>();
    for (const rule of rules) {
      const list = getConflictsForRule(rule.id, rules);
      if (list.length > 0) {
        map.set(rule.id, list);
      }
    }
    return map;
  }, [rules]);

  // Filtered rules
  const filteredRules = useMemo(() => {
    return rules.filter((rule) => {
      // Type Filter
      if (selectedTypeFilter === 'with_conflicts') {
        if (!conflictsByRule.has(rule.id)) return false;
      } else if (selectedTypeFilter !== 'all' && rule.ruleType !== selectedTypeFilter) {
        return false;
      }

      // Keyword Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const src = getRuleSource(rule).toLowerCase();
        const tgt = getRuleTarget(rule).toLowerCase();
        const name = (rule.name || '').toLowerCase();
        const desc = (rule.description || '').toLowerCase();
        return name.includes(q) || src.includes(q) || tgt.includes(q) || desc.includes(q);
      }

      return true;
    });
  }, [rules, selectedTypeFilter, search, conflictsByRule]);

  // Helper for rule formula representation
  const getRuleFormula = (rule: ConformanceRule) => {
    const src = getRuleSource(rule) || '[Activity A]';
    const tgt = getRuleTarget(rule) || '[Activity B]';
    switch (rule.ruleType) {
      case 'directly_follows':
        return `${src} ──▶ ${tgt}`;
      case 'eventually_follows':
        return `${src} ┄(···)┄▶ ${tgt}`;
      case 'mandatory':
        return `${src} ∈ Trace${(rule.minOccurrences || 1) > 1 ? ` (min ${rule.minOccurrences}x)` : ''}`;
      case 'forbidden':
        return `${src} ∉ Trace`;
      case 'sla_max_duration':
        if (rule.sourceActivity || rule.targetActivity || rule.activityA || rule.activityB) {
          return `Δt(${src} → ${tgt}) ≤ ${formatDuration(rule.maxDurationSeconds || 0)}`;
        }
        return `Case Lead Time ≤ ${formatDuration(rule.maxDurationSeconds || 0)}`;
    }
  };

  // Helper for rule badge metadata
  const getRuleTypeBadge = (type: RuleType) => {
    switch (type) {
      case 'directly_follows':
        return {
          label: 'Directly Follows',
          icon: ArrowRight,
          colorClass: isDark
            ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
            : 'bg-cyan-50 text-cyan-700 border-cyan-200',
        };
      case 'eventually_follows':
        return {
          label: 'Eventually Follows',
          icon: ChevronsRight,
          colorClass: isDark
            ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
            : 'bg-blue-50 text-blue-700 border-blue-200',
        };
      case 'mandatory':
        return {
          label: 'Mandatory',
          icon: CheckCircle2,
          colorClass: isDark
            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        };
      case 'forbidden':
        return {
          label: 'Forbidden',
          icon: Ban,
          colorClass: isDark
            ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
            : 'bg-rose-50 text-rose-700 border-rose-200',
        };
      case 'sla_max_duration':
        return {
          label: 'SLA Max Duration',
          icon: Clock,
          colorClass: isDark
            ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
            : 'bg-purple-50 text-purple-700 border-purple-200',
        };
      case 'max_repetitions':
        return {
          label: 'Max Repetitions',
          icon: RotateCcw,
          colorClass: isDark
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            : 'bg-amber-50 text-amber-700 border-amber-200',
        };
      default:
        return {
          label: 'Custom Rule',
          icon: CheckCircle2,
          colorClass: isDark
            ? 'bg-slate-500/10 text-slate-400 border-slate-500/20'
            : 'bg-slate-50 text-slate-700 border-slate-200',
        };
    }
  };

  const activeCount = rules.filter(isRuleActive).length;

  return (
    <div className="space-y-4">
      {/* Matrix Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">Active Rules Matrix</h3>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-semibold border ${
                isDark
                  ? 'bg-sky-500/10 text-sky-400 border-sky-500/20'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {activeCount} active / {rules.length} total
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Declarative constraints evaluated across all trace cases in dataset
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View mode toggle */}
          <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-800 p-0.5 bg-slate-100 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-xs'
                    : 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-xs'
                    : 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {/* + Add Rule CTA */}
          <button
            type="button"
            onClick={onAddRule}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 shadow-sm cursor-pointer transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Rule</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar - Stacked (Filter Chips on top, Search Bar underneath) */}
      <div className="flex flex-col gap-2.5">
        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {[
            { id: 'all', label: `All (${rules.length})` },
            { id: 'directly_follows', label: 'Directly Follows' },
            { id: 'eventually_follows', label: 'Eventually Follows' },
            { id: 'mandatory', label: 'Mandatory' },
            { id: 'forbidden', label: 'Forbidden' },
            { id: 'sla_max_duration', label: 'SLA' },
            ...(conflictsByRule.size > 0
              ? [{ id: 'with_conflicts', label: `⚠️ Conflicts (${conflictsByRule.size})` }]
              : []),
          ].map((tab) => {
            const isSelected = selectedTypeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTypeFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? isDark
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/40'
                      : 'bg-blue-100 text-blue-800 font-semibold border border-blue-200'
                    : isDark
                    ? 'bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search Bar (Underneath Filter Chips) */}
        <div className="relative w-full">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rules by name or activity..."
            className={`w-full pl-8 pr-8 py-1.5 rounded-xl text-xs border outline-none transition-colors ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-slate-100 focus:border-sky-500'
                : 'bg-white border-slate-300 text-slate-800 focus:border-blue-500'
            }`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Rules Content: Grid or List */}
      {filteredRules.length === 0 ? (
        <div
          className={`p-8 text-center rounded-2xl border border-dashed ${
            isDark ? 'border-slate-800 bg-slate-900/40 text-slate-400' : 'border-slate-300 bg-slate-50 text-slate-500'
          }`}
        >
          <SlidersHorizontal className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-semibold">No conformance rules match current filter</p>
          <p className="text-xs mt-1">Try clearing your search query or switching rule categories.</p>
          {(search || selectedTypeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedTypeFilter('all');
              }}
              className="mt-3 px-3 py-1 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5'
              : 'flex flex-col gap-3'
          }
        >
          {filteredRules.map((rule) => {
            const isActive = isRuleActive(rule);
            const badgeMeta = getRuleTypeBadge(rule.ruleType);
            const BadgeIcon = badgeMeta.icon;
            const evalResult = evalMap.get(rule.id);
            const conflicts = conflictsByRule.get(rule.id) || [];
            const hasConflict = conflicts.length > 0;
            const isDeleting = confirmDeleteId === rule.id;

            // Compliance percentage calculation
            const rawCompliance =
              evalResult?.compliancePercentage !== undefined
                ? evalResult.compliancePercentage
                : evalResult?.complianceRate !== undefined
                ? evalResult.complianceRate * 100
                : 100;
            const compliancePct = Math.max(0, Math.min(100, Number.isFinite(rawCompliance) ? rawCompliance : 100));
            const violationCount = evalResult?.totalViolations ?? evalResult?.violationCount ?? 0;
            const compliantCases = evalResult?.compliantCases ?? 0;
            const totalEval = evalResult?.totalEvaluated ?? 0;

            const progressColor =
              compliancePct >= 90
                ? 'bg-emerald-500'
                : compliancePct >= 70
                ? 'bg-amber-500'
                : 'bg-rose-500';

            return (
              <div
                key={rule.id}
                className={`relative rounded-2xl border p-4 sm:p-4.5 flex flex-col justify-between transition-all duration-200 min-w-0 ${
                  isActive
                    ? isDark
                      ? 'bg-slate-900/80 border-slate-800 hover:border-slate-700 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
                    : isDark
                    ? 'bg-slate-950/40 border-slate-800/60 opacity-60'
                    : 'bg-slate-50 border-slate-200/70 opacity-65'
                }`}
              >
                {/* Top Section */}
                <div className="space-y-2.5">
                  {/* Card Header: Type Badge, Conflict Chip, Active Toggle */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1 shrink-0 ${badgeMeta.colorClass}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badgeMeta.label}</span>
                      </span>

                      {/* Conflict Badge */}
                      {hasConflict && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveConflictRuleId(
                                activeConflictRuleId === rule.id ? null : rule.id
                              )
                            }
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-500 dark:text-amber-400 border-amber-500/30 flex items-center gap-1 cursor-pointer hover:bg-amber-500/20 shrink-0"
                            title="Click to view contradiction details"
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-500" />
                            <span>Conflict ({conflicts.length})</span>
                          </button>

                          {/* Inline Conflict Popover */}
                          {activeConflictRuleId === rule.id && (
                            <div
                              className={`absolute left-0 top-full mt-1.5 z-40 w-72 p-2.5 rounded-xl border shadow-xl text-xs space-y-1.5 animate-in fade-in zoom-in-95 ${
                                isDark
                                  ? 'bg-slate-900 border-amber-500/40 text-slate-100'
                                  : 'bg-white border-amber-300 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between text-amber-500 font-bold text-[11px]">
                                <span>Contradiction Warning</span>
                                <button
                                  type="button"
                                  onClick={() => setActiveConflictRuleId(null)}
                                  className="text-slate-400 hover:text-slate-200 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <ul className="space-y-1 text-[11px] list-disc list-inside text-amber-600 dark:text-amber-200/90">
                                {conflicts.map((c, i) => (
                                  <li key={i} className="leading-snug">
                                    {c.message}
                                  </li>
                                ))}
                              </ul>
                              <p className="text-[10px] text-slate-400 italic pt-1 border-t border-slate-200 dark:border-slate-800">
                                Non-blocking: You may disable or edit this rule to resolve.
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Active Toggle Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isActive}
                      onClick={() => onToggleRule(rule.id)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        isActive ? 'bg-blue-600' : isDark ? 'bg-slate-700' : 'bg-slate-300'
                      }`}
                      title={isActive ? 'Click to disable rule' : 'Click to enable rule'}
                    >
                      <span className="sr-only">Toggle rule participation</span>
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          isActive ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Rule Name & Semantic Formula */}
                  <div className="space-y-1">
                    <h4
                      className="text-xs sm:text-sm font-bold leading-snug break-words"
                      title={rule.name}
                    >
                      {rule.name}
                    </h4>
                    <div className="font-mono text-[11px] text-sky-600 dark:text-sky-400 break-words leading-relaxed">
                      {getRuleFormula(rule)}
                    </div>
                  </div>

                  {/* SOP Description */}
                  {rule.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed italic break-words">
                      "{rule.description}"
                    </p>
                  )}
                </div>

                {/* Middle Analytics: Compliance Progress Bar */}
                <div className="pt-3 pb-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Compliance
                    </span>
                    <span
                      className={`text-xs font-bold font-mono ${
                        !isActive
                          ? 'text-slate-400'
                          : compliancePct >= 90
                          ? 'text-emerald-500'
                          : compliancePct >= 70
                          ? 'text-amber-500'
                          : 'text-rose-500'
                      }`}
                    >
                      {isActive ? `${compliancePct.toFixed(1)}%` : 'Excluded'}
                    </span>
                  </div>

                  {/* Progress Bar Container */}
                  <div
                    className={`h-2 w-full rounded-full overflow-hidden ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  >
                    {isActive ? (
                      isLoading ? (
                        <div className="h-full w-full bg-blue-500 animate-pulse" />
                      ) : (
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${progressColor}`}
                          style={{ width: `${Math.min(100, Math.max(0, compliancePct))}%` }}
                        />
                      )
                    ) : (
                      <div className="h-full w-full bg-slate-600/30" />
                    )}
                  </div>

                  {/* Case Breakdown */}
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium pt-0.5">
                    <span>
                      {isActive
                        ? `${compliantCases.toLocaleString()} / ${totalEval.toLocaleString()} cases`
                        : 'Rule is disabled'}
                    </span>
                    {isActive && (
                      <span className={violationCount > 0 ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                        {violationCount === 0 ? '0 defects' : `${violationCount} violations`}
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer Action Bar */}
                <div
                  className={`pt-2.5 mt-1 border-t flex items-center justify-between text-xs ${
                    isDark ? 'border-slate-800/80' : 'border-slate-100'
                  }`}
                >
                  <span className="text-[10px] text-slate-400 truncate max-w-[130px]">
                    {rule.ruleType === 'sla_max_duration' && rule.maxDurationSeconds
                      ? `Limit: ${formatDuration(rule.maxDurationSeconds)}`
                      : 'Declarative SOP'}
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Duplicate Action */}
                    {onDuplicateRule && (
                      <button
                        type="button"
                        onClick={() => onDuplicateRule(rule)}
                        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                          isDark
                            ? 'hover:bg-slate-800 text-slate-400 hover:text-slate-200'
                            : 'hover:bg-slate-100 text-slate-500 hover:text-slate-800'
                        }`}
                        title="Duplicate rule"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Edit Action */}
                    <button
                      type="button"
                      onClick={() => onEditRule(rule)}
                      className={`px-2 py-1 rounded-md font-semibold text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-slate-800 hover:bg-slate-700 text-sky-400'
                          : 'bg-slate-100 hover:bg-slate-200 text-blue-700'
                      }`}
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>

                    {/* Delete Action */}
                    {isDeleting ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onDeleteRule(rule.id)}
                          className="px-2 py-1 rounded-md text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rule.id)}
                        className="p-1.5 rounded-md transition-colors cursor-pointer text-rose-500 hover:bg-rose-500/10"
                        title="Delete rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ActiveRulesMatrix;
