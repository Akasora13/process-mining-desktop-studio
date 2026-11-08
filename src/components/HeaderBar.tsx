import React from 'react';
import {
  UploadCloud,
  RotateCcw,
  PanelRight,
  FolderArchive,
  FolderDown,
  FolderOpen,
  Table,
  Home,
  PlayCircle,
  X,
  Filter,
  Sun,
  Moon,
} from 'lucide-react';
import type { ProcessMiningSummary, FilterCriteria } from '../types/processMining';

export type AppViewMode = 'discovery' | 'conformance';

export interface HeaderBarProps {
  summary: ProcessMiningSummary | null | undefined;
  onImportClick: () => void;
  onResetClick: () => void;
  onToggleSidebar: () => void;
  isSidebarOpen: boolean;
  isLoading?: boolean;
  projectName?: string | null;
  onSaveProjectClick?: () => void;
  onLoadProjectClick?: () => void;
  onViewRawDataClick?: () => void;
  onOpenHub?: () => void;
  rawEventCount?: number;
  // Iteration 2 Slicing & Simulation Props
  filterCriteria?: FilterCriteria;
  onRemoveFilter?: (key: keyof FilterCriteria, value?: string) => void;
  onClearAllFilters?: () => void;
  isSimulationOpen?: boolean;
  onToggleSimulation?: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  // Iteration 3 Conformance Navigation Props
  activeView?: AppViewMode;
  onViewChange?: (view: AppViewMode) => void;
  conformanceViolationCount?: number;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  summary,
  onImportClick,
  onResetClick,
  onToggleSidebar,
  isSidebarOpen,
  isLoading = false,
  projectName,
  onSaveProjectClick,
  onLoadProjectClick,
  onViewRawDataClick,
  onOpenHub,
  rawEventCount,
  filterCriteria,
  onRemoveFilter,
  onClearAllFilters,
  isSimulationOpen = false,
  onToggleSimulation,
  theme = 'light',
  onToggleTheme,
  activeView = 'discovery',
  onViewChange,
  conformanceViolationCount,
}) => {
  const hasActiveFilters = Boolean(
    filterCriteria &&
      ((filterCriteria.mandatoryActivities && filterCriteria.mandatoryActivities.length > 0) ||
        (filterCriteria.excludedActivities && filterCriteria.excludedActivities.length > 0) ||
        (filterCriteria.startActivities && filterCriteria.startActivities.length > 0) ||
        (filterCriteria.endActivities && filterCriteria.endActivities.length > 0) ||
        filterCriteria.minDurationSeconds !== undefined ||
        filterCriteria.maxDurationSeconds !== undefined ||
        (filterCriteria.caseIds && filterCriteria.caseIds.length > 0) ||
        filterCriteria.dateRange)
  );

  return (
    <div className="flex flex-col border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f172a] text-slate-800 dark:text-slate-100 z-40 select-none shrink-0 transition-colors duration-150">
      {/* Top Main Navigation Header Bar */}
      <header className="h-16 px-5 flex items-center justify-between gap-4">
        {/* Brand & Title */}
        <div className="flex items-center gap-2.5 min-w-max">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/60 shadow-sm overflow-hidden p-1 shrink-0 transition-colors">
            <img src="/kiln-mark.png" alt="Kiln Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
                <span className="font-extrabold tracking-normal text-slate-900 dark:text-white">Kiln</span>
                <span className="font-medium text-slate-600 dark:text-slate-300">Process Mining</span>
              </h1>
              <span className="text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded border bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20">
                Desktop Studio
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Directly-Follows Graph &amp; Variant Analyzer
            </p>
          </div>

          {/* Active Project Name Badge */}
          {projectName ? (
            <div
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs max-w-[220px] bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-800/90 dark:border-slate-700/80 dark:text-slate-200"
              title={`Active Project: ${projectName}`}
            >
              <FolderArchive className="w-3.5 h-3.5 shrink-0 text-sky-400" />
              <span className="truncate font-medium">{projectName}</span>
            </div>
          ) : null}
        </div>

        {/* Top View Switcher Segmented Control */}
        <nav
          role="tablist"
          aria-label="Workspace Views"
          className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-inner shrink-0"
        >
          <button
            type="button"
            role="tab"
            id="tab-discovery"
            aria-selected={activeView === 'discovery'}
            aria-controls="view-discovery"
            onClick={() => onViewChange?.('discovery')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              activeView === 'discovery'
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200/80 dark:bg-slate-800 dark:text-sky-300 dark:border-slate-700'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 border border-transparent'
            }`}
            title="Switch to Process Discovery Graph and Variant Analyzer"
          >
            <span className="text-sm leading-none" aria-hidden="true">🗺️</span>
            <span className="hidden lg:inline">Process Discovery</span>
            <span className="inline lg:hidden hidden sm:inline">Discovery</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-conformance"
            aria-selected={activeView === 'conformance'}
            aria-controls="view-conformance"
            onClick={() => onViewChange?.('conformance')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              activeView === 'conformance'
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200/80 dark:bg-slate-800 dark:text-sky-300 dark:border-slate-700'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 border border-transparent'
            }`}
            title="Switch to Conformance Checking and SOP Audit Studio"
          >
            <span className="text-sm leading-none" aria-hidden="true">🛡️</span>
            <span className="hidden lg:inline">Conformance Audit</span>
            <span className="inline lg:hidden hidden sm:inline">Audit</span>
            {conformanceViolationCount !== undefined && conformanceViolationCount > 0 && (
              <span
                className="px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-bold ml-0.5"
                title={`${conformanceViolationCount} rule violations detected`}
              >
                {conformanceViolationCount > 99 ? '99+' : conformanceViolationCount}
              </span>
            )}
          </button>
        </nav>

        {/* Action Controls */}
        <div className="flex items-center gap-2 min-w-max">
          {/* Simulation Toggle Button */}
          {activeView === 'discovery' && onToggleSimulation && (
            <button
              type="button"
              onClick={onToggleSimulation}
              disabled={isLoading || !summary}
              aria-pressed={isSimulationOpen}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 border cursor-pointer ${
                isSimulationOpen
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/40 shadow-sm shadow-sky-950/20'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
              title={isSimulationOpen ? 'Hide Token Simulation Timeline' : 'Launch Token Simulation Playback'}
              aria-label="Toggle Token Simulation"
            >
              <PlayCircle className={`w-3.5 h-3.5 ${isSimulationOpen ? 'text-sky-400' : 'text-slate-400'}`} />
              <span className="font-semibold">Simulate</span>
            </button>
          )}

          {/* Switch / Hub Button */}
          {onOpenHub && (
            <button
              type="button"
              onClick={onOpenHub}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700"
              title="Open Onboarding Hub to switch or import another dataset"
              aria-label="Switch Dataset"
            >
              <Home className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden xl:inline">Switch Dataset</span>
            </button>
          )}

          {/* View Raw Data Button */}
          {onViewRawDataClick && (
            <button
              type="button"
              onClick={onViewRawDataClick}
              disabled={isLoading || !summary}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              title="View raw ingested event logs in tabular format"
              aria-label="View Raw Data"
            >
              <Table className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
              <span className="hidden xl:inline">Raw Data</span>
              {rawEventCount !== undefined && rawEventCount > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-mono tabular-nums bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                  {rawEventCount.toLocaleString()}
                </span>
              )}
            </button>
          )}

          {/* Save Project Button */}
          {onSaveProjectClick && (
            <button
              type="button"
              onClick={onSaveProjectClick}
              disabled={isLoading || !summary}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Save project session to a .pms file"
              aria-label="Save Project"
            >
              <FolderDown className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden xl:inline">Save</span>
            </button>
          )}

          {/* Load Project Button */}
          {onLoadProjectClick && (
            <button
              type="button"
              onClick={onLoadProjectClick}
              disabled={isLoading}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
              title="Open saved .pms project file"
              aria-label="Load Project"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
              <span className="hidden xl:inline">Load .pms</span>
            </button>
          )}

          {/* Reset / Sample Dataset Button */}
          <button
            type="button"
            onClick={onResetClick}
            disabled={isLoading}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            title="Reset filters and restore sample loan application dataset"
            aria-label="Reset Dataset"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Reset</span>
          </button>

          {/* Instant Sun/Moon Theme Toggle */}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center justify-center cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:hover:bg-slate-700 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80"
              title={theme === 'light' ? 'Switch to Deep Navy Dark Mode' : 'Switch to Enterprise Light Mode'}
              aria-label="Toggle Dark and Light Theme"
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4 text-slate-700" />
              ) : (
                <Sun className="w-4 h-4 text-amber-400" />
              )}
            </button>
          )}

          {/* Import CSV Button */}
          <button
            type="button"
            onClick={onImportClick}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 shadow-sm shadow-blue-900/30 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Import custom CSV/TSV event log file"
            aria-label="Import CSV"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>

          {/* Toggle Sidebar Button (Discovery Only) */}
          {activeView === 'discovery' && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-pressed={isSidebarOpen}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 border cursor-pointer ${
                isSidebarOpen
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/40'
                  : 'bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-200 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white dark:border-slate-700/80 dark:hover:bg-slate-700'
              }`}
              title={isSidebarOpen ? 'Collapse Studio Hub Drawer' : 'Expand Studio Hub Drawer'}
              aria-label="Toggle Studio Hub Drawer"
            >
              <PanelRight className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Studio Hub</span>
            </button>
          )}
        </div>
      </header>

      {/* Sub-Header: Interactive Slicing Filter Pills Strip */}
      {hasActiveFilters && (
        <div className="px-5 py-2 border-t border-slate-200 dark:border-slate-800/60 bg-slate-50/90 dark:bg-[#080d1b] flex flex-wrap items-center gap-2 text-xs transition-colors">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium mr-1 text-[11px]">
            <Filter className="w-3 h-3 text-sky-400" />
            <span>Active Filters:</span>
          </div>

          {/* Mandatory Activities Pills */}
          {filterCriteria?.mandatoryActivities?.map((act) => (
            <span
              key={`pill-mand-${act}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
            >
              <span>Contains: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('mandatoryActivities', act)}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}

          {/* Excluded Activities Pills */}
          {filterCriteria?.excludedActivities?.map((act) => (
            <span
              key={`pill-excl-${act}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30"
            >
              <span>Exclude: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('excludedActivities', act)}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}

          {/* Process Endpoints Pills */}
          {filterCriteria?.startActivities?.map((act) => (
            <span
              key={`pill-start-${act}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
            >
              <span>Starts: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('startActivities', act)}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
          {filterCriteria?.endActivities?.map((act) => (
            <span
              key={`pill-end-${act}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30"
            >
              <span>Ends: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('endActivities', act)}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}

          {/* Throughput Duration Pills */}
          {filterCriteria?.minDurationSeconds !== undefined && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 tabular-nums">
              <span>Min Lead: {filterCriteria.minDurationSeconds}s</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('minDurationSeconds')}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}
          {filterCriteria?.maxDurationSeconds !== undefined && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 tabular-nums">
              <span>Max Lead: {filterCriteria.maxDurationSeconds}s</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('maxDurationSeconds')}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}

          {/* Case IDs Filter Pill */}
          {filterCriteria?.caseIds && filterCriteria.caseIds.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 tabular-nums">
              <span>Cases: {filterCriteria.caseIds.length} IDs</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('caseIds')}
                  className="hover:text-slate-900 dark:hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}

          {/* Clear All Filters Button */}
          {onClearAllFilters && (
            <button
              type="button"
              onClick={onClearAllFilters}
              className="ml-auto text-[11px] underline underline-offset-2 cursor-pointer font-medium text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300"
            >
              Clear All Filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default HeaderBar;