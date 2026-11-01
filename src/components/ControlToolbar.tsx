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
} from 'lucide-react';
import type { MetricMode, DurationMetric } from '../types/processMining';

export interface ControlToolbarProps {
  activityPct: number;
  pathPct: number;
  metricMode: MetricMode;
  durationMetric: DurationMetric;
  isLocked?: boolean;
  isSimulationLocked?: boolean;
  onActivityPctChange: (val: number) => void;
  onPathPctChange: (val: number) => void;
  onMetricModeChange: (mode: MetricMode) => void;
  onDurationMetricChange: (metric: DurationMetric) => void;
  onFitView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleLock?: () => void;
}

export const ControlToolbar: React.FC<ControlToolbarProps> = ({
  activityPct,
  pathPct,
  metricMode,
  durationMetric,
  isLocked = false,
  isSimulationLocked = false,
  onActivityPctChange,
  onPathPctChange,
  onMetricModeChange,
  onDurationMetricChange,
  onFitView,
  onZoomIn,
  onZoomOut,
  onToggleLock,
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

  return (
    <div
      role="toolbar"
      aria-label="Process Mining Canvas Controls"
      className="pointer-events-auto bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl p-2.5 flex flex-wrap items-center gap-3 text-xs select-none z-10"
    >
      {/* Activity Threshold Slider */}
      <div className="flex items-center gap-2.5 px-1 min-w-[170px]">
        <div className="flex items-center gap-1.5 text-slate-300 font-medium">
          <Activity className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-[11px]">Activities</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={displayActPct}
          onChange={(e) => onActivityPctChange(parseFloat(e.target.value) / 100)}
          className="w-20 sm:w-24 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400 transition-all"
          title={`Filter top ${displayActPct}% activities by frequency`}
          aria-label="Activity threshold percentage"
        />
        <span className="min-w-[34px] px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[11px] font-semibold text-center">
          {displayActPct}%
        </span>
      </div>

      <div className="w-px h-5 bg-slate-800 hidden sm:block" />

      {/* Path Threshold Slider */}
      <div className="flex items-center gap-2.5 px-1 min-w-[170px]">
        <div className="flex items-center gap-1.5 text-slate-300 font-medium">
          <Route className="w-3.5 h-3.5 text-teal-400" />
          <span className="text-[11px]">Paths</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={displayPathPct}
          onChange={(e) => onPathPctChange(parseFloat(e.target.value) / 100)}
          className="w-20 sm:w-24 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-teal-500 hover:accent-teal-400 transition-all"
          title={`Filter top ${displayPathPct}% paths by transition frequency`}
          aria-label="Path threshold percentage"
        />
        <span className="min-w-[34px] px-1.5 py-0.5 rounded bg-teal-500/10 border border-teal-500/20 text-teal-400 font-mono text-[11px] font-semibold text-center">
          {displayPathPct}%
        </span>
      </div>

      <div className="w-px h-5 bg-slate-800 hidden md:block" />

      {/* Metric Mode Switcher (Frequency vs Time) */}
      <div className="flex items-center bg-slate-800/90 rounded-lg p-0.5 border border-slate-700/60">
        <button
          type="button"
          onClick={() => onMetricModeChange('frequency')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            metricMode === 'frequency'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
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
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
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
        <div className="flex items-center bg-slate-800/90 rounded-lg p-0.5 border border-slate-700/60 transition-all">
          <button
            type="button"
            onClick={() => onDurationMetricChange('median')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              durationMetric === 'median' || !durationMetric
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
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
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
            }`}
            title="Display arithmetic mean transition duration"
            aria-pressed={durationMetric === 'mean'}
          >
            <Calculator className="w-3 h-3" />
            <span>Mean</span>
          </button>
        </div>
      )}

      <div className="w-px h-5 bg-slate-800 hidden sm:block" />

      {/* Consolidated Viewport Dropdown */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer text-xs font-medium ${
            isDropdownOpen
              ? 'bg-slate-700/80 border-slate-600 text-white shadow-sm'
              : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700/60 text-slate-300 hover:text-white'
          }`}
          title={isSimulationLocked ? 'Canvas is locked while simulation is active' : 'Canvas Viewport & Interaction Controls'}
          aria-haspopup="true"
          aria-expanded={isDropdownOpen}
          aria-label="Viewport Controls"
        >
          {isLocked ? (
            <Lock className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
          )}
          <span>Viewport</span>
          <ChevronDown
            className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${
              isDropdownOpen ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>

        {/* Dropdown Menu */}
        {isDropdownOpen && (
          <div
            role="menu"
            aria-orientation="vertical"
            aria-label="Canvas Viewport Options"
            className="absolute top-full left-0 mt-1.5 w-52 bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl p-1.5 z-50 text-xs backdrop-blur-md flex flex-col gap-0.5 animate-in fade-in-0 zoom-in-95 duration-100"
          >
            {/* Zoom In (+20%) */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onZoomIn();
                setIsDropdownOpen(false);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer group"
              aria-label="Zoom In"
            >
              <div className="flex items-center gap-2">
                <ZoomIn className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 transition-colors" />
                <span>Zoom In</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">+20%</span>
            </button>

            {/* Zoom Out (-20%) */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onZoomOut();
                setIsDropdownOpen(false);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer group"
              aria-label="Zoom Out"
            >
              <div className="flex items-center gap-2">
                <ZoomOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 transition-colors" />
                <span>Zoom Out</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">-20%</span>
            </button>

            {/* Fit to View */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onFitView();
                setIsDropdownOpen(false);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer group"
              aria-label="Fit View"
            >
              <div className="flex items-center gap-2">
                <Maximize2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-400 transition-colors" />
                <span>Fit to View</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">Auto-fit</span>
            </button>

            <div className="h-px bg-slate-800 my-1" />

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
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80 cursor-pointer group'
              }`}
              aria-label={isLocked ? 'Unlock Canvas' : 'Lock Canvas'}
              title={isSimulationLocked ? 'Canvas is locked while simulation is active' : undefined}
            >
              <div className="flex items-center gap-2">
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-200" />
                )}
                <span>{isLocked ? 'Unlock Pan & Zoom' : 'Lock Pan & Zoom'}</span>
              </div>
              <span
                className={`text-[10px] font-mono px-1 py-0.5 rounded ${
                  isSimulationLocked
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    : isLocked
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                    : 'text-slate-500'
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
