import React, { useState } from 'react';
import {
  GitCommit,
  X,
  User,
} from 'lucide-react';
import type { ConformanceRule, WhitelistedException } from '../../types/conformance';

export interface VersionCommitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCommit: (params: { name: string; description: string; committedBy: string }) => void;
  nextVersionNumber: number;
  referenceType: 'rules' | 'golden_variant' | 'bpmn' | 'synthesized_baseline';
  currentRules: ConformanceRule[];
  nodeCount: number;
  edgeCount: number;
  whitelistedExceptions: WhitelistedException[];
  theme?: 'dark' | 'light';
}

export const VersionCommitModal: React.FC<VersionCommitModalProps> = ({
  isOpen,
  onClose,
  onCommit,
  nextVersionNumber,
  referenceType,
  currentRules,
  nodeCount,
  edgeCount,
  whitelistedExceptions,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [name, setName] = useState(`Baseline v${nextVersionNumber}`);
  const [description, setDescription] = useState('');
  const [committedBy, setCommittedBy] = useState('Lead Process Auditor');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCommit({
      name: name.trim(),
      description: description.trim(),
      committedBy: committedBy.trim() || 'Auditor',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className={`w-full max-w-lg rounded-xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isDark ? 'border-slate-800 bg-slate-900/80' : 'border-slate-100 bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
              <GitCommit className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight">Commit Baseline Snapshot</h2>
                <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded-full bg-indigo-500/15 text-indigo-500 border border-indigo-500/30">
                  v{nextVersionNumber}
                </span>
              </div>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Freeze current model topology and governance rules for version-controlled auditing
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors ${
              isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-slate-200' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-700'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scope Summary Strip */}
        <div
          className={`px-6 py-3 border-b grid grid-cols-4 gap-2 text-center text-xs ${
            isDark ? 'bg-slate-800/40 border-slate-800' : 'bg-slate-50/60 border-slate-100'
          }`}
        >
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <span className="text-[11px] text-slate-500 block">Baseline Type</span>
            <span className="font-semibold text-xs capitalize truncate block">{referenceType.replace('_', ' ')}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <span className="text-[11px] text-slate-500 block">Active Rules</span>
            <span className="font-semibold text-sm">{currentRules.length}</span>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <span className="text-[11px] text-slate-500 block">Topology</span>
            <span className="font-semibold text-sm">
              {nodeCount}N / {edgeCount}E
            </span>
          </div>
          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            <span className="text-[11px] text-slate-500 block">Whitelisted</span>
            <span className="font-semibold text-sm">{whitelistedExceptions.length} Exempt</span>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-xs font-medium mb-1.5 text-slate-700 dark:text-slate-300">
              Version Name / Title *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Q4 Audited Baseline - Financial Compliance"
              className={`w-full px-3 py-2 rounded-lg border text-xs transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700 text-slate-100 placeholder:text-slate-500'
                  : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-slate-700 dark:text-slate-300">
              Change Notes & Forensic Rationale
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain model modifications, integrated deviations, or rule adjustments made in this baseline iteration..."
              className={`w-full px-3 py-2 rounded-lg border text-xs resize-none transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700 text-slate-100 placeholder:text-slate-500'
                  : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5 text-slate-700 dark:text-slate-300">
              Committed By (Author / Auditor)
            </label>
            <div className="relative">
              <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={committedBy}
                onChange={(e) => setCommittedBy(e.target.value)}
                placeholder="Auditor Name / Role"
                className={`w-full pl-8 pr-3 py-2 rounded-lg border text-xs transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                  isDark
                    ? 'bg-slate-800/80 border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-2 rounded-lg border font-medium transition-colors ${
                isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-700'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <GitCommit className="w-4 h-4" />
              <span>Freeze & Commit Snapshot</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
