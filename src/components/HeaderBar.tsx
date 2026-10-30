import React from 'react';
import {
  Activity,
  Layers,
  Zap,
  GitFork,
  Clock,
  UploadCloud,
  RotateCcw,
  PanelRight,
} from 'lucide-react';
import type { ProcessMiningSummary } from '../types/processMining';

export interface HeaderBarProps {
  summary: ProcessMiningSummary | null | undefined;
  onImportClick: () => void;
  onResetClick: () => void;
  onToggleSidebar: () => void;
  isSidebarOpen: boolean;
  isLoading?: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  summary,
  onImportClick,
  onResetClick,
  onToggleSidebar,
  isSidebarOpen,
  isLoading = false,
}) => {
  return (
    <header className="h-16 bg-slate-900 border-b border-slate-800 px-5 flex items-center justify-between gap-4 select-none shrink-0 z-20">
      {/* Brand & Title */}
      <div className="flex items-center gap-3 min-w-max">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-950/50">
          <Activity className="w-5 h-5 text-slate-950 font-bold" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-bold text-sm tracking-tight text-white">
              Process Mining
            </h1>
            <span className="text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Desktop Studio
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Directly-Follows Graph &amp; Variant Analyzer
          </p>
        </div>
      </div>

      {/* KPI Metric Summary Cards */}
      <div className="hidden lg:flex items-center gap-2 overflow-x-auto py-1">
        {/* Total Cases */}
        <div
          className="bg-slate-800/70 border border-slate-700/60 rounded-lg px-3 py-1.5 flex items-center gap-2.5 min-w-[105px]"
          title="Total unique process case IDs"
        >
          <div className="p-1.5 rounded-md bg-blue-500/10 text-blue-400">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
              Cases
            </div>
            <div className="text-xs font-semibold text-slate-100">
              {summary ? summary.total_cases.toLocaleString() : '—'}
            </div>
          </div>
        </div>

        {/* Total Events */}
        <div
          className="bg-slate-800/70 border border-slate-700/60 rounded-lg px-3 py-1.5 flex items-center gap-2.5 min-w-[105px]"
          title="Total ingested event log records"
        >
          <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-400">
            <Zap className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
              Events
            </div>
            <div className="text-xs font-semibold text-slate-100">
              {summary ? summary.total_events.toLocaleString() : '—'}
            </div>
          </div>
        </div>

        {/* Total Activities */}
        <div
          className="bg-slate-800/70 border border-slate-700/60 rounded-lg px-3 py-1.5 flex items-center gap-2.5 min-w-[105px]"
          title="Total distinct activity steps"
        >
          <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-400">
            <Activity className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
              Activities
            </div>
            <div className="text-xs font-semibold text-slate-100">
              {summary ? summary.total_activities.toLocaleString() : '—'}
            </div>
          </div>
        </div>

        {/* Total Variants */}
        <div
          className="bg-slate-800/70 border border-slate-700/60 rounded-lg px-3 py-1.5 flex items-center gap-2.5 min-w-[105px]"
          title="Total distinct trace variants"
        >
          <div className="p-1.5 rounded-md bg-purple-500/10 text-purple-400">
            <GitFork className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
              Variants
            </div>
            <div className="text-xs font-semibold text-slate-100">
              {summary ? summary.total_variants.toLocaleString() : '—'}
            </div>
          </div>
        </div>

        {/* Avg Lead Time */}
        <div
          className="bg-slate-800/70 border border-slate-700/60 rounded-lg px-3 py-1.5 flex items-center gap-2.5 min-w-[115px]"
          title="Average end-to-end case lead time"
        >
          <div className="p-1.5 rounded-md bg-cyan-500/10 text-cyan-400">
            <Clock className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
              Avg Lead Time
            </div>
            <div className="text-xs font-semibold text-slate-100">
              {summary && summary.human_avg_case_duration
                ? summary.human_avg_case_duration
                : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-2.5 min-w-max">
        {/* Reset / Sample Dataset Button */}
        <button
          type="button"
          onClick={onResetClick}
          disabled={isLoading}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 border border-slate-700/80 transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          title="Reset filters and restore sample loan application dataset"
          aria-label="Reset Dataset"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Reset Sample</span>
        </button>

        {/* Import CSV Button */}
        <button
          type="button"
          onClick={onImportClick}
          disabled={isLoading}
          className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 transition-colors flex items-center gap-1.5 shadow-sm shadow-emerald-950/40 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          title="Import custom CSV/TSV event log file"
          aria-label="Import CSV"
        >
          <UploadCloud className="w-3.5 h-3.5" />
          <span>Import CSV</span>
        </button>

        {/* Toggle Sidebar Button */}
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-pressed={isSidebarOpen}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 border cursor-pointer ${
            isSidebarOpen
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-slate-800/80 text-slate-300 hover:text-white border-slate-700/80 hover:bg-slate-700'
          }`}
          title={isSidebarOpen ? 'Collapse Variants Drawer' : 'Expand Variants Drawer'}
          aria-label="Toggle Variants Drawer"
        >
          <PanelRight className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Variants</span>
        </button>
      </div>
    </header>
  );
};

export default HeaderBar;
