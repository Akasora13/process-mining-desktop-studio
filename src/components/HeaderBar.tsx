import React from 'react';
import {
  Activity,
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
} from 'lucide-react';
import type { ProcessMiningSummary, FilterCriteria, UiVersion } from '../types/processMining';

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
  // Milestone 4 Dual-UI Version Switcher Props
  uiVersion?: UiVersion;
  onUiVersionChange?: (version: UiVersion) => void;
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
  uiVersion = 'celonis',
  onUiVersionChange,
}) => {
  const isCelonis = uiVersion === 'celonis';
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
    <div
      className={`flex flex-col border-b z-40 select-none shrink-0 transition-colors duration-150 ${
        isCelonis
          ? 'bg-[#0B132B] border-blue-900/40 text-slate-100'
          : 'bg-slate-900 border-slate-800 text-slate-100'
      }`}
    >
      {/* Top Main Navigation Header Bar */}
      <header className="h-16 px-5 flex items-center justify-between gap-4">
        {/* Brand & Title */}
        <div className="flex items-center gap-3 min-w-max">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
              isCelonis
                ? 'bg-gradient-to-br from-blue-600 to-blue-700 shadow-md shadow-blue-950/60 border border-blue-400/30'
                : 'bg-gradient-to-tr from-emerald-600 to-teal-400 shadow-lg shadow-emerald-950/50'
            }`}
          >
            <Activity className={`w-5 h-5 font-bold ${isCelonis ? 'text-white' : 'text-slate-950'}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm tracking-tight text-white">
                Process Mining
              </h1>
              <span
                className={`text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded border transition-colors ${
                  isCelonis
                    ? 'font-mono bg-blue-500/15 text-blue-300 border-blue-500/30'
                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                }`}
              >
                {isCelonis ? 'EMS Edition' : 'Desktop Studio'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {isCelonis
                ? 'Enterprise Execution Management: DFG & Variant Analyzer'
                : 'Directly-Follows Graph & Variant Analyzer'}
            </p>
          </div>

          {/* Active Project Name Badge */}
          {projectName ? (
            <div
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs max-w-[220px] transition-colors ${
                isCelonis
                  ? 'bg-blue-950/40 border-blue-800/50 text-blue-200'
                  : 'bg-slate-800/90 border-slate-700/80 text-slate-200'
              }`}
              title={`Active Project: ${projectName}`}
            >
              <FolderArchive className={`w-3.5 h-3.5 shrink-0 ${isCelonis ? 'text-blue-400' : 'text-emerald-400'}`} />
              <span className="truncate font-medium">{projectName}</span>
            </div>
          ) : null}
        </div>

        {/* In-App Dual-UI Segmented Switcher [ ⚡ Celonis EMS ] [ ☵ Baseline UI ] */}
        <div
          role="group"
          aria-label="UI Version Switcher"
          className={`flex items-center p-0.5 rounded-lg border shadow-inner transition-colors ${
            isCelonis
              ? 'bg-[#070D1E] border-blue-900/60'
              : 'bg-slate-950/80 border-slate-800'
          }`}
        >
          <button
            type="button"
            onClick={() => onUiVersionChange?.('celonis')}
            aria-pressed={isCelonis}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              isCelonis
                ? 'bg-blue-600 text-white shadow-sm border border-blue-400/40'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
            }`}
            title="Switch to Celonis EMS Antislop UI Design System"
          >
            <span>⚡</span>
            <span>Celonis EMS</span>
          </button>
          <button
            type="button"
            onClick={() => onUiVersionChange?.('baseline')}
            aria-pressed={!isCelonis}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              !isCelonis
                ? 'bg-slate-800 text-emerald-400 shadow-sm border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent'
            }`}
            title="Switch to Classic Baseline Studio UI"
          >
            <span>☵</span>
            <span>Baseline UI</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 min-w-max">
          {/* Simulation Toggle Button */}
          {onToggleSimulation && (
            <button
              type="button"
              onClick={onToggleSimulation}
              disabled={isLoading || !summary}
              aria-pressed={isSimulationOpen}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 border cursor-pointer ${
                isSimulationOpen
                  ? isCelonis
                    ? 'bg-blue-600/25 text-blue-300 border-blue-500/50 shadow-[0_0_12px_rgba(37,99,235,0.35)]'
                    : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-[0_0_12px_rgba(34,211,238,0.35)]'
                  : isCelonis
                  ? 'bg-slate-900/90 text-slate-300 hover:text-white border-slate-700/60 hover:border-blue-500/40 hover:bg-slate-800/80'
                  : 'bg-slate-800/80 text-slate-300 hover:text-white border-slate-700/80 hover:bg-slate-700'
              } disabled:opacity-40 disabled:cursor-not-allowed`}
              title={isSimulationOpen ? 'Hide Token Simulation Timeline' : 'Launch Token Simulation Playback'}
              aria-label="Toggle Token Simulation"
            >
              <PlayCircle className={`w-3.5 h-3.5 ${isSimulationOpen ? (isCelonis ? 'text-blue-400' : 'text-cyan-400') : 'text-slate-400'}`} />
              <span className="font-semibold">Simulate</span>
            </button>
          )}

          {/* Switch / Hub Button */}
          {onOpenHub && (
            <button
              type="button"
              onClick={onOpenHub}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white border transition-colors flex items-center gap-1.5 cursor-pointer ${
                isCelonis
                  ? 'bg-slate-900/90 hover:bg-slate-800/80 border-slate-700/60 hover:border-blue-500/40'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/80'
              }`}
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
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isCelonis
                  ? 'bg-slate-900/90 hover:bg-slate-800/80 border-slate-700/60 hover:border-blue-500/40'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/80'
              }`}
              title="View raw ingested event logs in tabular format"
              aria-label="View Raw Data"
            >
              <Table className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden xl:inline">Raw Data</span>
              {rawEventCount !== undefined && rawEventCount > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono tabular-nums ${
                    isCelonis
                      ? 'bg-blue-950 text-blue-300 border border-blue-800/50'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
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
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                isCelonis
                  ? 'bg-slate-900/90 hover:bg-slate-800/80 border-slate-700/60 hover:border-blue-500/40'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/80'
              }`}
              title="Save project session to a .pms file"
              aria-label="Save Project"
            >
              <FolderDown className={`w-3.5 h-3.5 ${isCelonis ? 'text-blue-400' : 'text-emerald-400'}`} />
              <span className="hidden xl:inline">Save</span>
            </button>
          )}

          {/* Load Project Button */}
          {onLoadProjectClick && (
            <button
              type="button"
              onClick={onLoadProjectClick}
              disabled={isLoading}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isCelonis
                  ? 'bg-slate-900/90 hover:bg-slate-800/80 border-slate-700/60 hover:border-blue-500/40'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/80'
              }`}
              title="Open saved .pms project file"
              aria-label="Load Project"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden xl:inline">Load .pms</span>
            </button>
          )}

          {/* Reset / Sample Dataset Button */}
          <button
            type="button"
            onClick={onResetClick}
            disabled={isLoading}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white border transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
              isCelonis
                ? 'bg-slate-900/90 hover:bg-slate-800/80 border-slate-700/60 hover:border-blue-500/40'
                : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/80'
            }`}
            title="Reset filters and restore sample loan application dataset"
            aria-label="Reset Dataset"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Reset</span>
          </button>

          {/* Import CSV Button */}
          <button
            type="button"
            onClick={onImportClick}
            disabled={isLoading}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isCelonis
                ? 'bg-[#0052CC] hover:bg-[#0747A6] active:bg-[#172B4D] border border-blue-400/30 shadow-sm shadow-blue-950/60'
                : 'bg-emerald-600 hover:bg-emerald-500 shadow-sm shadow-emerald-950/40'
            }`}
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
                ? isCelonis
                  ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : isCelonis
                ? 'bg-slate-900/90 text-slate-300 hover:text-white border-slate-700/60 hover:border-blue-500/40 hover:bg-slate-800/80'
                : 'bg-slate-800/80 text-slate-300 hover:text-white border-slate-700/80 hover:bg-slate-700'
            }`}
            title={isSidebarOpen ? 'Collapse Studio Hub Drawer' : 'Expand Studio Hub Drawer'}
            aria-label="Toggle Studio Hub Drawer"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Studio Hub</span>
          </button>
        </div>
      </header>

      {/* Sub-Header: Interactive Slicing Filter Pills Strip */}
      {hasActiveFilters && (
        <div
          className={`px-5 py-2 border-t flex flex-wrap items-center gap-2 text-xs transition-colors ${
            isCelonis
              ? 'bg-[#070D1E] border-blue-950/70'
              : 'bg-slate-950/80 border-slate-800/60'
          }`}
        >
          <div className="flex items-center gap-1.5 text-slate-400 font-medium mr-1 text-[11px]">
            <Filter className={`w-3 h-3 ${isCelonis ? 'text-blue-400' : 'text-emerald-400'}`} />
            <span>Active Filters:</span>
          </div>

          {/* Mandatory Activities Pills */}
          {filterCriteria?.mandatoryActivities?.map((act) => (
            <span
              key={`pill-mand-${act}`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border ${
                isCelonis
                  ? 'bg-blue-500/15 text-blue-300 border-blue-500/30 font-mono'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              }`}
            >
              <span>Contains: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('mandatoryActivities', act)}
                  className="hover:text-white cursor-pointer ml-0.5"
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
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-rose-500/15 text-rose-300 border border-rose-500/30"
            >
              <span>Exclude: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('excludedActivities', act)}
                  className="hover:text-white cursor-pointer ml-0.5"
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
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border ${
                isCelonis
                  ? 'bg-blue-500/15 text-blue-300 border-blue-500/30 font-mono'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              }`}
            >
              <span>Starts: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('startActivities', act)}
                  className="hover:text-white cursor-pointer ml-0.5"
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
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border ${
                isCelonis
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-mono'
                  : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
              }`}
            >
              <span>Ends: {act}</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('endActivities', act)}
                  className="hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}

          {/* Throughput Duration Pills */}
          {filterCriteria?.minDurationSeconds !== undefined && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-teal-500/15 text-teal-300 border border-teal-500/30 ${
                isCelonis ? 'font-mono tabular-nums' : ''
              }`}
            >
              <span>Min Lead: {filterCriteria.minDurationSeconds}s</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('minDurationSeconds')}
                  className="hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}
          {filterCriteria?.maxDurationSeconds !== undefined && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-teal-500/15 text-teal-300 border border-teal-500/30 ${
                isCelonis ? 'font-mono tabular-nums' : ''
              }`}
            >
              <span>Max Lead: {filterCriteria.maxDurationSeconds}s</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('maxDurationSeconds')}
                  className="hover:text-white cursor-pointer ml-0.5"
                  title="Remove this filter"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          )}

          {/* Case IDs Filter Pill */}
          {filterCriteria?.caseIds && filterCriteria.caseIds.length > 0 && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-blue-500/15 text-blue-300 border border-blue-500/30 ${
                isCelonis ? 'font-mono tabular-nums' : ''
              }`}
            >
              <span>Cases: {filterCriteria.caseIds.length} IDs</span>
              {onRemoveFilter && (
                <button
                  type="button"
                  onClick={() => onRemoveFilter('caseIds')}
                  className="hover:text-white cursor-pointer ml-0.5"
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
              className={`ml-auto text-[11px] underline underline-offset-2 cursor-pointer font-medium ${
                isCelonis
                  ? 'text-blue-400 hover:text-blue-300 font-mono'
                  : 'text-amber-400 hover:text-amber-300'
              }`}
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
