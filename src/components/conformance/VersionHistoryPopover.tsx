import React, { useRef, useEffect } from 'react';
import {
  History,
  GitCommit,
  RotateCcw,
  CheckCircle2,
  X,
  User,
  Plus,
} from 'lucide-react';
import type { BaselineVersionSnapshot } from '../../types/conformance';

export interface VersionHistoryPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  versions: BaselineVersionSnapshot[];
  currentVersionNumber?: number;
  onRollback: (version: BaselineVersionSnapshot) => void;
  onOpenCommitModal: () => void;
  theme?: 'dark' | 'light';
}

export const VersionHistoryPopover: React.FC<VersionHistoryPopoverProps> = ({
  isOpen,
  onClose,
  versions,
  currentVersionNumber,
  onRollback,
  onOpenCommitModal,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Sort versions descending (newest first)
  const sortedVersions = [...versions].sort(
    (a, b) => b.versionNumber - a.versionNumber || new Date(b.committedAt).getTime() - new Date(a.committedAt).getTime()
  );

  return (
    <div
      ref={popoverRef}
      className={`absolute top-full left-0 mt-2 w-96 rounded-xl border shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
        isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
      }`}
    >
      {/* Header */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between ${
          isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-100 bg-slate-50/90'
        }`}
      >
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-500" />
          <span className="font-semibold text-xs">Baseline Version History</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-500/15 text-indigo-500 font-mono">
            {versions.length}
          </span>
        </div>
        <button
          onClick={onClose}
          className={`p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Version List */}
      <div className="max-h-80 overflow-y-auto p-3 space-y-2.5">
        {sortedVersions.length === 0 ? (
          <div className="py-8 text-center">
            <GitCommit className="w-6 h-6 mx-auto mb-2 text-slate-400" />
            <p className="text-xs font-medium">No Baseline Snapshots Yet</p>
            <p className={`text-[11px] mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Commit a snapshot to freeze model state and track compliance changes across audits.
            </p>
          </div>
        ) : (
          sortedVersions.map((ver) => {
            const isActive = currentVersionNumber === ver.versionNumber;
            const dateStr = (() => {
              try {
                return new Date(ver.committedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });
              } catch {
                return ver.committedAt;
              }
            })();

            return (
              <div
                key={ver.id}
                className={`p-3 rounded-lg border text-xs transition-all ${
                  isActive
                    ? isDark
                      ? 'bg-indigo-950/30 border-indigo-500/50 ring-1 ring-indigo-500/30'
                      : 'bg-indigo-50/60 border-indigo-300 ring-1 ring-indigo-200'
                    : isDark
                    ? 'bg-slate-800/40 border-slate-700/60 hover:border-slate-600'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-indigo-500 text-xs">v{ver.versionNumber}</span>
                    <span className="font-semibold text-xs truncate max-w-[170px]" title={ver.name}>
                      {ver.name}
                    </span>
                  </div>
                  {isActive ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Active
                    </span>
                  ) : (
                    <button
                      onClick={() => onRollback(ver)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors border ${
                        isDark
                          ? 'border-slate-600 hover:bg-slate-700 text-slate-200'
                          : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                      }`}
                      title="Rollback active baseline to this version"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Rollback
                    </button>
                  )}
                </div>

                {ver.description && (
                  <p className={`text-[11px] mb-2 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {ver.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400 dark:text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="flex items-center gap-1">
                    <User className="w-3 h-3" />
                    <span>{ver.committedBy}</span>
                  </span>
                  <span>{dateStr}</span>
                </div>

                <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  <span>{ver.rules?.length || 0} rules</span>
                  <span>•</span>
                  <span>
                    {ver.modelGraph?.nodes?.length || 0}N / {ver.modelGraph?.edges?.length || 0}E
                  </span>
                  <span>•</span>
                  <span>{ver.whitelistedExceptions?.length || 0} exemptions</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Commit Button */}
      <div
        className={`p-3 border-t flex items-center justify-between ${
          isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50'
        }`}
      >
        <button
          onClick={() => {
            onClose();
            onOpenCommitModal();
          }}
          className="w-full py-1.5 px-3 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-1.5 transition-colors shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Commit New Baseline Snapshot</span>
        </button>
      </div>
    </div>
  );
};
