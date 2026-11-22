/**
 * Simulation Timeline Controller for Process Mining Desktop Studio.
 * Toggleable bar mounted directly below HeaderBar.
 * Provides Play/Pause, Scrubber seeking, Speed Multipliers (1x - 200x),
 * Infinite Loop toggle, live timestamp, and in-flight case counters.
 */

import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Repeat,
  X,
  Clock,
  Activity,
} from 'lucide-react';
import { formatSimulationTimestamp } from '../utils/simulationEngine';

export interface SimulationTimelineControllerProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  currentTime: number;
  minTime: number;
  maxTime: number;
  onSeek: (time: number) => void;
  speed: 0.5 | 1 | 2 | 5 | 10;
  onChangeSpeed: (speed: 0.5 | 1 | 2 | 5 | 10) => void;
  isLooping: boolean;
  onToggleLoop: () => void;
  activeTokenCount: number;
  onClose: () => void;
  theme?: 'dark' | 'light';
}

const SPEED_OPTIONS: Array<0.5 | 1 | 2 | 5 | 10> = [0.5, 1, 2, 5, 10];

export const SimulationTimelineController: React.FC<SimulationTimelineControllerProps> = ({
  isPlaying,
  onTogglePlay,
  onReset,
  currentTime,
  minTime,
  maxTime,
  onSeek,
  speed,
  onChangeSpeed,
  isLooping,
  onToggleLoop,
  activeTokenCount,
  onClose,
  theme = 'dark',
}) => {
  return (
    <div
      id="simulation-timeline-dock"
      role="region"
      aria-label="Process Simulation Timeline Controller"
      className={`absolute bottom-6 left-1/2 -translate-x-1/2 z-20 pointer-events-auto flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl shadow-2xl backdrop-blur-md border text-xs select-none transition-all duration-300 animate-in slide-in-from-bottom-4 max-w-4xl w-[92%] sm:w-auto ${
        theme === 'light'
          ? 'bg-white/90 border-slate-200/90 shadow-slate-900/15 text-slate-800'
          : 'bg-slate-900/90 border-cyan-500/30 shadow-cyan-950/40 text-slate-200'
      }`}
    >
      {/* Left: Playback Controls (Play/Pause, Reset, Speed, Loop) */}
      <div className="flex items-center gap-2">
        {/* Play / Pause Button */}
        <button
          type="button"
          onClick={onTogglePlay}
          className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 shadow-md transition-all cursor-pointer ${
            isPlaying
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-950/40'
              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-950/40'
          }`}
          title={isPlaying ? 'Pause Simulation' : 'Start Simulation'}
        >
          {isPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play</span>
            </>
          )}
        </button>

        {/* Reset Button */}
        <button
          type="button"
          onClick={onReset}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
          title="Reset playback to beginning"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        {/* Infinite Loop Toggle */}
        <button
          type="button"
          onClick={onToggleLoop}
          aria-pressed={isLooping}
          className={`px-2 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-medium border transition-all cursor-pointer ${
            isLooping
              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-[0_0_8px_rgba(34,211,238,0.3)]'
              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200 hover:bg-slate-700'
          }`}
          title={isLooping ? 'Infinite Loop Enabled (Replays automatically at end)' : 'Enable Infinite Loop'}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Loop</span>
        </button>

        {/* Speed Selector Pills */}
        <div className="flex items-center gap-0.5 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800">
          {SPEED_OPTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSpeed(s)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                speed === s
                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title={`Simulation speed: ${s}x`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Center: Timeline Scrubber Slider */}
      <div className="flex-1 max-w-xl mx-2 flex items-center gap-3">
        <span className="text-[10px] text-slate-500 font-mono hidden md:inline">
          {formatSimulationTimestamp(minTime)}
        </span>

        <div className="flex-1 relative flex items-center">
          <input
            type="range"
            min={minTime}
            max={maxTime > minTime ? maxTime : minTime + 1}
            value={currentTime}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400 hover:accent-cyan-300 transition-all"
            aria-label="Simulation Time Scrubber"
          />
        </div>

        <span className="text-[10px] text-slate-500 font-mono hidden md:inline">
          {formatSimulationTimestamp(maxTime)}
        </span>
      </div>

      {/* Right: Live Virtual Timestamp & Active Tokens Counter */}
      <div className="flex items-center gap-2.5">
        {/* Active In-Flight Case Count Badge */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px]"
          title="Number of cases actively in-flight along transition edges at this timestamp"
        >
          <Activity className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span className="font-mono font-semibold text-teal-300">
            {activeTokenCount}
          </span>
          <span className="text-slate-400 hidden lg:inline">in-flight</span>
        </div>

        {/* Current Timestamp */}
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-cyan-500/30 text-[11px] font-mono text-cyan-300 font-medium"
          title="Current simulated time"
        >
          <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{formatSimulationTimestamp(currentTime)}</span>
        </div>

        {/* Close Timeline Button */}
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          title="Hide Timeline Controller"
          aria-label="Close Simulation Timeline"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default SimulationTimelineController;
