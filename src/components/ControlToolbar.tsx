import React, { useState, useRef, useEffect } from 'react';
import {
  Route,
  Activity,
  Hash,
  Clock,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Divide,
  Calculator,
  ChevronDown,
  Lock,
  Unlock,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import type { MetricMode, DurationMetric } from '../types/processMining';

export interface ControlToolbarProps {
  activityPct: number;
  pathPct: number;
  metricMode: MetricMode;
  durationMetric: DurationMetric;
  isLocked?: boolean;
  isSimulationLocked?: boolean;
  theme?: 'dark' | 'light';
  onActivityPctChange: (val: number) => void;
  onPathPctChange: (val: number) => void;
  onMetricModeChange: (mode: MetricMode) => void;
  onDurationMetricChange: (metric: DurationMetric) => void;
  onFitView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleLock?: () => void;
  onResetLayout?: () => void;
}

export const ControlToolbar: React.FC<ControlToolbarProps> = ({
  activityPct,
  pathPct,
  metricMode,
  durationMetric,
  isLocked = false,
  isSimulationLocked = false,
  theme = 'light',
  onActivityPctChange,
  onPathPctChange,
  onMetricModeChange,
  onDurationMetricChange,
  onFitView,
  onZoomIn,
  onZoomOut,
  onToggleLock,
  onResetLayout,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  // Sanitize non-finite inputs with fallback to 1.0 (AGENTS.md §2)
  const safeActPct = Number.isFinite(activityPct) ? activityPct : 1.0;
  const safePathPct = Number.isFinite(pathPct) ? pathPct : 1.0;
  const displayActPct = Math.round(safeActPct <= 1.0 ? safeActPct * 100 : safeActPct);
  const displayPathPct = Math.round(safePathPct <= 1.0 ? safePathPct * 100 : safePathPct);

  const isTimeActive = metricMode === 'time' || metricMode === 'performance';
  const isDark = theme === 'dark';

  return (
    <div
      role="toolbar"
      aria-label="Process Mining Canvas Controls"
      className={`pointer-events-auto backdrop-blur-md rounded-xl p-2.5 flex flex-wrap items-center gap-3 text-xs select-none z-10 transition-colors shadow-2xl border ${
        isDark
          ? 'bg-slate-900/95 border-slate-700/80 text-slate-200'
          : 'bg-white/95 border-slate-200 text-slate-800 shadow-slate-300/40'
      }`}
    >
      {/* Activity Threshold Slider */}
      <div className="flex items-center gap-2.5 px-1 min-w-[170px]">
        <div className={`flex items-center gap-1.5 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          <Activity className="w-3.5 h-3.5 text-sky-400" />
          <span className="text-[11px]">Activities</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={displayActPct}
          onChange={(e) => onActivityPctChange(parseFloat(e.target.value) / 100)}
          className={`w-20 sm:w-24 h-1.5 rounded-lg appearance-none cursor-pointer accent-sky-500 hover:accent-sky-400 transition-all ${
            isDark ? 'bg-slate-700' : 'bg-slate-200'
          }`}
          title={`Filter top ${displayActPct}% activities by frequency`}
          aria-label="Activity threshold percentage"
        />
        <span className="min-w-[34px] px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/20 text-sky-400 font-mono text-[11px] font-semibold text-center">
          {displayActPct}%
        </span>
      </div>

      <div className={`w-px h-5 hidden sm:block ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

      {/* Path Threshold Slider */}
      <div className="flex items-center gap-2.5 px-1 min-w-[170px]">
        <div className={`flex items-center gap-1.5 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          <Route className="w-3.5 h-3.5 text-sky-400" />
          <span className="text-[11px]">Paths</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={displayPathPct}
          onChange={(e) => onPathPctChange(parseFloat(e.target.value) / 100)}
          className={`w-20 sm:w-24 h-1.5 rounded-lg appearance-none cursor-pointer accent-sky-500 hover:accent-sky-400 transition-all ${
            isDark ? 'bg-slate-700' : 'bg-slate-200'
          }`}
          title={`Filter top ${displayPathPct}% paths by transition frequency`}
          aria-label="Path threshold percentage"
        />
        <span className="min-w-[34px] px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/20 text-sky-400 font-mono text-[11px] font-semibold text-center">
          {displayPathPct}%
        </span>
      </div>

      <div className={`w-px h-5 hidden md:block ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

      {/* Metric Mode Switcher (Frequency vs Time) */}
      <div
        className={`flex items-center rounded-lg p-0.5 border transition-colors ${
          isDark ? 'bg-slate-800/90 border-slate-700/60' : 'bg-slate-100 border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => onMetricModeChange('frequency')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            metricMode === 'frequency'
              ? 'bg-blue-600 text-white shadow-sm'
              : isDark
              ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
          title="Display transition execution counts"
          aria-pressed={metricMode === 'frequency'}
        >
          <Hash className="w-3 h-3" />
          <span>Frequency</span>
        </button>

        <button
          type="button"
          onClick={() => onMetricModeChange('time')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            isTimeActive
              ? 'bg-blue-600 text-white shadow-sm'
              : isDark
              ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
          title="Display transition durations and bottleneck color gradients (Time)"
          aria-pressed={isTimeActive}
        >
          <Clock className="w-3 h-3" />
          <span>Time</span>
        </button>
      </div>

      {/* Secondary Duration Metric Switcher (Median vs Mean) - active when in Time Mode */}
      {isTimeActive && (
        <div
          className={`flex items-center rounded-lg p-0.5 border transition-all ${
            isDark ? 'bg-slate-800/90 border-slate-700/60' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => onDurationMetricChange('median')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              durationMetric === 'median' || !durationMetric
                ? 'bg-sky-600 text-white shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Display median transition duration (resilient to outlier pauses - recommended)"
            aria-pressed={durationMetric === 'median' || !durationMetric}
          >
            <Divide className="w-3 h-3" />
            <span>Median</span>
          </button>

          <button
            type="button"
            onClick={() => onDurationMetricChange('mean')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              durationMetric === 'mean'
                ? 'bg-sky-600 text-white shadow-sm'
                : isDark
                ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
            title="Display arithmetic mean transition duration"
            aria-pressed={durationMetric === 'mean'}
          >
            <Calculator className="w-3 h-3" />
            <span>Mean</span>
          </button>
        </div>
      )}

      <div className={`w-px h-5 hidden sm:block ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

      {/* Consolidated Viewport Dropdown */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer text-xs font-medium ${
            isDark
              ? isDropdownOpen
                ? 'bg-slate-700/80 border-slate-600 text-white shadow-sm'
                : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/60 text-slate-300 hover:text-white'
              : isDropdownOpen
              ? 'bg-slate-200 border-slate-300 text-slate-900 shadow-sm'
              : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700 hover:text-slate-900'
          }`}
          title={isSimulationLocked ? 'Canvas is locked while simulation is active' : 'Canvas Viewport & Interaction Controls'}
          aria-haspopup="true"
          aria-expanded={isDropdownOpen}
          aria-label="Viewport Controls"
        >
          {isLocked ? (
            <Lock className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <SlidersHorizontal className={`w-3.5 h-3.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
          )}
          <span>Viewport</span>
          <ChevronDown
            className={`w-3 h-3 transition-transform duration-200 ${
              isDropdownOpen ? 'rotate-180 text-sky-400' : isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          />
        </button>

        {/* Dropdown Menu */}
        {isDropdownOpen && (
          <div
            role="menu"
            aria-orientation="vertical"
            aria-label="Canvas Viewport Options"
            className={`absolute top-full left-0 mt-1.5 w-52 rounded-xl shadow-2xl p-1.5 z-50 text-xs backdrop-blur-md flex flex-col gap-0.5 animate-in fade-in-0 zoom-in-95 duration-100 border ${
              isDark
                ? 'bg-[#0f172a] border-slate-700/80 text-slate-200'
                : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            {/* Zoom In (+20%) */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onZoomIn();
                setIsDropdownOpen(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between transition-colors cursor-pointer group ${
                isDark
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label="Zoom In"
            >
              <div className="flex items-center gap-2">
                <ZoomIn className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-400 transition-colors" />
                <span>Zoom In</span>
              </div>
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>+20%</span>
            </button>

            {/* Zoom Out (-20%) */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onZoomOut();
                setIsDropdownOpen(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between transition-colors cursor-pointer group ${
                isDark
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label="Zoom Out"
            >
              <div className="flex items-center gap-2">
                <ZoomOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-400 transition-colors" />
                <span>Zoom Out</span>
              </div>
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>-20%</span>
            </button>

            {/* Fit to View */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onFitView();
                setIsDropdownOpen(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between transition-colors cursor-pointer group ${
                isDark
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label="Fit View"
            >
              <div className="flex items-center gap-2">
                <Maximize2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-400 transition-colors" />
                <span>Fit to View</span>
              </div>
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Auto-fit</span>
            </button>

            {/* Reset Layout */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onResetLayout?.();
                setIsDropdownOpen(false);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between transition-colors cursor-pointer group ${
                isDark
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label="Reset Layout"
            >
              <div className="flex items-center gap-2">
                <RotateCcw className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-400 transition-colors" />
                <span>Reset Layout</span>
              </div>
              <span className={`text-[10px] font-mono ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>Auto-layout</span>
            </button>

            <div className={`h-px my-1 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />

            {/* Lock / Unlock Canvas Pan & Zoom */}
            <button
              type="button"
              role="menuitem"
              disabled={isSimulationLocked}
              onClick={() => {
                if (!isSimulationLocked) {
                  onToggleLock?.();
                  setIsDropdownOpen(false);
                }
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between transition-colors ${
                isSimulationLocked
                  ? 'opacity-60 cursor-not-allowed text-slate-400'
                  : isDark
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/80 cursor-pointer group'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 cursor-pointer group'
              }`}
              aria-label={isLocked ? 'Unlock Canvas' : 'Lock Canvas'}
              title={isSimulationLocked ? 'Canvas is locked while simulation is active' : undefined}
            >
              <div className="flex items-center gap-2">
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Unlock className={`w-3.5 h-3.5 ${isDark ? 'text-slate-400 group-hover:text-slate-200' : 'text-slate-500 group-hover:text-slate-800'}`} />
                )}
                <span>{isLocked ? 'Unlock Pan & Zoom' : 'Lock Pan & Zoom'}</span>
              </div>
              <span
                className={`text-[10px] font-mono px-1 py-0.5 rounded ${
                  isSimulationLocked
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : isLocked
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                    : isDark
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                {isSimulationLocked ? 'Sim Lock' : isLocked ? 'Locked' : 'Unlocked'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ControlToolbar;
