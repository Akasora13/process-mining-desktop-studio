import React from 'react';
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
} from 'lucide-react';
import type { MetricMode, DurationMetric } from '../types/processMining';

export interface ControlToolbarProps {
  activityPct: number;
  pathPct: number;
  metricMode: MetricMode;
  durationMetric: DurationMetric;
  onActivityPctChange: (val: number) => void;
  onPathPctChange: (val: number) => void;
  onMetricModeChange: (mode: MetricMode) => void;
  onDurationMetricChange: (metric: DurationMetric) => void;
  onFitView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export const ControlToolbar: React.FC<ControlToolbarProps> = ({
  activityPct,
  pathPct,
  metricMode,
  durationMetric,
  onActivityPctChange,
  onPathPctChange,
  onMetricModeChange,
  onDurationMetricChange,
  onFitView,
  onZoomIn,
  onZoomOut,
}) => {
  // Normalize percentage for display and slider input (0 - 100)
  const displayActPct = Math.round(activityPct <= 1.0 ? activityPct * 100 : activityPct);
  const displayPathPct = Math.round(pathPct <= 1.0 ? pathPct * 100 : pathPct);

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

      {/* Metric Mode Switcher (Frequency vs Performance) */}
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
          onClick={() => onMetricModeChange('performance')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            metricMode === 'performance'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
          }`}
          title="Display transition durations and bottleneck color gradients"
          aria-pressed={metricMode === 'performance'}
        >
          <Clock className="w-3 h-3" />
          <span>Performance</span>
        </button>
      </div>

      {/* Duration Metric Switcher (Median vs Mean) - active when in Performance Mode */}
      {metricMode === 'performance' && (
        <div className="flex items-center bg-slate-800/90 rounded-lg p-0.5 border border-slate-700/60 transition-all">
          <button
            type="button"
            onClick={() => onDurationMetricChange('median')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              durationMetric === 'median'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
            }`}
            title="Display median transition duration (resilient to outliers)"
            aria-pressed={durationMetric === 'median'}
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

      {/* Canvas Navigation Controls (Fit, Zoom In, Zoom Out) */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onFitView}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-700 border border-slate-700/60 transition-colors cursor-pointer"
          title="Fit view to fit entire process graph"
          aria-label="Fit View"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onZoomIn}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-700 border border-slate-700/60 transition-colors cursor-pointer"
          title="Zoom In"
          aria-label="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onZoomOut}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-700 border border-slate-700/60 transition-colors cursor-pointer"
          title="Zoom Out"
          aria-label="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export default ControlToolbar;
