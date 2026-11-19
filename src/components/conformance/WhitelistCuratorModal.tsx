import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Search,
  X,
  Trash2,
  Plus,
  User,
  Clock,
} from 'lucide-react';
import type { WhitelistedException } from '../../types/conformance';

export interface WhitelistCuratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  exceptions: WhitelistedException[];
  onRevokeException: (id: string) => void;
  onAddException?: (exception: Omit<WhitelistedException, 'id' | 'approvedAt'>) => void;
  theme?: 'dark' | 'light';
}

export const WhitelistCuratorModal: React.FC<WhitelistCuratorModalProps> = ({
  isOpen,
  onClose,
  exceptions,
  onRevokeException,
  onAddException,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'case' | 'rule' | 'deviation'>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // New exception form state
  const [newType, setNewType] = useState<'case' | 'rule' | 'deviation'>('case');
  const [newCaseId, setNewCaseId] = useState('');
  const [newRuleId, setNewRuleId] = useState('');
  const [newSource, setNewSource] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newReason, setNewReason] = useState('');
  const [newApprover, setNewApprover] = useState('Compliance Officer');

  const filteredExceptions = useMemo(() => {
    return exceptions.filter((exc) => {
      if (typeFilter !== 'all' && exc.type !== typeFilter) return false;
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      return (
        (exc.caseId && exc.caseId.toLowerCase().includes(q)) ||
        (exc.ruleId && exc.ruleId.toLowerCase().includes(q)) ||
        (exc.sourceActivity && exc.sourceActivity.toLowerCase().includes(q)) ||
        (exc.targetActivity && exc.targetActivity.toLowerCase().includes(q)) ||
        exc.reason.toLowerCase().includes(q) ||
        exc.approvedBy.toLowerCase().includes(q)
      );
    });
  }, [exceptions, typeFilter, searchTerm]);

  const counts = useMemo(() => {
    return {
      all: exceptions.length,
      case: exceptions.filter((e) => e.type === 'case').length,
      rule: exceptions.filter((e) => e.type === 'rule').length,
      deviation: exceptions.filter((e) => e.type === 'deviation').length,
    };
  }, [exceptions]);

  if (!isOpen) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReason.trim()) return;
    if (newType === 'case' && !newCaseId.trim()) return;
    if (newType === 'rule' && !newRuleId.trim()) return;
    if (newType === 'deviation' && (!newSource.trim() || !newTarget.trim())) return;

    onAddException?.({
      type: newType,
      caseId: newType === 'case' ? newCaseId.trim() : undefined,
      ruleId: newType === 'rule' ? newRuleId.trim() : undefined,
      sourceActivity: newType === 'deviation' ? newSource.trim() : undefined,
      targetActivity: newType === 'deviation' ? newTarget.trim() : undefined,
      reason: newReason.trim(),
      approvedBy: newApprover.trim() || 'Auditor',
    });

    setNewCaseId('');
    setNewRuleId('');
    setNewSource('');
    setNewTarget('');
    setNewReason('');
    setShowAddForm(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`w-full max-w-3xl rounded-xl border shadow-2xl flex flex-col max-h-[85vh] overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight">Whitelisted Exceptions Curator</h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  {exceptions.length} Active
                </span>
              </div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Forensic exemptions excluded from fitness penalty and compliance failure scoring
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-slate-200' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-700'
            }`}
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar & Filter Tabs */}
        <div
          className={`px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-white'
          }`}
        >
          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'case', label: 'Cases', count: counts.case },
                { id: 'rule', label: 'Rules', count: counts.rule },
                { id: 'deviation', label: 'Deviations', count: counts.deviation },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTypeFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 ${
                  typeFilter === tab.id
                    ? isDark
                      ? 'bg-slate-700 text-white shadow-sm'
                      : 'bg-white text-slate-900 shadow-sm'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    typeFilter === tab.id
                      ? isDark
                        ? 'bg-slate-600 text-slate-200'
                        : 'bg-slate-200 text-slate-700'
                      : isDark
                      ? 'bg-slate-700/50 text-slate-400'
                      : 'bg-slate-200/60 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search Bar & Add Button */}
          <div className="flex items-center gap-2 flex-1 max-w-sm ml-auto">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search case, rule, reason, approver..."
                className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                  isDark
                    ? 'bg-slate-800/80 border-slate-700 text-slate-100 placeholder:text-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400'
                }`}
              />
            </div>
            {onAddException && (
              <button
                onClick={() => setShowAddForm((prev) => !prev)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors border ${
                  showAddForm
                    ? isDark
                      ? 'bg-slate-800 border-slate-600 text-slate-200'
                      : 'bg-slate-200 border-slate-300 text-slate-700'
                    : isDark
                    ? 'bg-indigo-600 hover:bg-indigo-500 border-transparent text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 border-transparent text-white'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddForm ? 'Cancel' : 'Add Exemption'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Add Form (if opened) */}
        {showAddForm && (
          <form
            onSubmit={handleCreate}
            className={`p-4 border-b flex flex-col gap-3 text-xs ${
              isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50/70 border-slate-200'
            }`}
          >
            <div className="font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-500" />
              <span>Grant New Forensic Exemption</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1 text-slate-500">Exemption Scope</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as any)}
                  className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <option value="case">Entire Case</option>
                  <option value="rule">Rule Exemption</option>
                  <option value="deviation">Transition Deviation</option>
                </select>
              </div>

              {newType === 'case' && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1 text-slate-500">Case ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CASE-1092"
                    value={newCaseId}
                    onChange={(e) => setNewCaseId(e.target.value)}
                    className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              )}

              {newType === 'rule' && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1 text-slate-500">Rule ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. rule-1 or SLA Review"
                    value={newRuleId}
                    onChange={(e) => setNewRuleId(e.target.value)}
                    className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                      isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              )}

              {newType === 'deviation' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium mb-1 text-slate-500">Source Activity *</label>
                    <input
                      type="text"
                      required
                      placeholder="Source activity name"
                      value={newSource}
                      onChange={(e) => setNewSource(e.target.value)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                        isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1 text-slate-500">Target Activity *</label>
                    <input
                      type="text"
                      required
                      placeholder="Target activity name"
                      value={newTarget}
                      onChange={(e) => setNewTarget(e.target.value)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                        isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                      }`}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium mb-1 text-slate-500">Auditor Justification *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Executive emergency override approved per policy SEC-09"
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1 text-slate-500">Approved By</label>
                <input
                  type="text"
                  value={newApprover}
                  onChange={(e) => setNewApprover(e.target.value)}
                  className={`w-full px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className={`px-3 py-1.5 rounded-lg border transition-colors ${
                  isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition-colors"
              >
                Save Exemption
              </button>
            </div>
          </form>
        )}

        {/* Exceptions List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {filteredExceptions.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${
                  isDark ? 'bg-slate-800 text-slate-500' : 'bg-slate-100 text-slate-400'
                }`}
              >
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-medium">No Whitelisted Exceptions Found</h3>
              <p className={`text-xs mt-1 max-w-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {searchTerm || typeFilter !== 'all'
                  ? 'No exceptions match your current search and filter criteria.'
                  : 'Grant exemptions to cases or deviations from the Case Roster or Deviation Inspector to waive compliance penalties.'}
              </p>
            </div>
          ) : (
            filteredExceptions.map((exc) => {
              const formattedDate = (() => {
                try {
                  return new Date(exc.approvedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                } catch {
                  return exc.approvedAt;
                }
              })();

              return (
                <div
                  key={exc.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isDark
                      ? 'bg-slate-800/50 border-slate-700/80 hover:border-slate-600'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 shadow-sm'
                  }`}
                >
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Scope Badge */}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase ${
                          exc.type === 'case'
                            ? 'bg-indigo-500/15 text-indigo-500 border border-indigo-500/30'
                            : exc.type === 'rule'
                            ? 'bg-purple-500/15 text-purple-500 border border-purple-500/30'
                            : 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                        }`}
                      >
                        {exc.type} Exemption
                      </span>

                      {/* Target Indicator */}
                      <span className="font-mono text-xs font-semibold">
                        {exc.type === 'case' && `Case: ${exc.caseId}`}
                        {exc.type === 'rule' && `Rule: ${exc.ruleId}`}
                        {exc.type === 'deviation' && `${exc.sourceActivity} ➔ ${exc.targetActivity}`}
                      </span>
                    </div>

                    {/* Justification Reason */}
                    <div className="text-xs italic pl-2.5 border-l-2 border-amber-400 dark:border-amber-500 text-slate-700 dark:text-slate-300">
                      "{exc.reason}"
                    </div>

                    {/* Metadata Footer */}
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />
                        <span>{exc.approvedBy}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formattedDate}</span>
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => onRevokeException(exc.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors border ${
                        isDark
                          ? 'border-rose-900/40 text-rose-400 hover:bg-rose-950/40 hover:border-rose-800'
                          : 'border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300'
                      }`}
                      title="Revoke this exemption and restore fitness penalty"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Revoke</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div
          className={`px-6 py-3 border-t flex items-center justify-between text-xs ${
            isDark ? 'border-slate-800 bg-slate-900/80 text-slate-400' : 'border-slate-100 bg-slate-50 text-slate-500'
          }`}
        >
          <span>Exemptions are automatically preserved across project save & load (.pms files).</span>
          <button
            onClick={onClose}
            className={`px-4 py-1.5 rounded-lg border font-medium transition-colors ${
              isDark
                ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                : 'border-slate-200 hover:bg-slate-100 text-slate-700'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
