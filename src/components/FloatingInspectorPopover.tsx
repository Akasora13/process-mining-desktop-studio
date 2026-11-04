/**
 * Floating Inspector Popover for Process Mining Desktop Studio.
 * Renders an instant, lightweight popover anchored to a clicked Activity Node or Transition Edge.
 * Displays key metrics (calls, duration profile, severity) and sample cases,
 * with a quick action to open the comprehensive Case Roster in the Studio Sidebar.
 * Seamlessly adapts to Dark Mode (Deep Navy) and Light Mode (Crisp White Card).
 */

import React from 'react';
import {
  X,
  ArrowRight,
  Clock,
  Activity,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  User,
  Filter,
} from 'lucide-react';
import type {
  EdgeDetailMetrics,
  NodeDetailMetrics,
  DfgEdge,
  DfgNode,
} from '../types/processMining';

export interface FloatingInspectorPopoverProps {
  position: { x: number; y: number } | null;
  selectedType: 'node' | 'edge' | null;
  nodeData?: DfgNode | null;
  nodeDetails?: NodeDetailMetrics | null;
  edgeData?: DfgEdge | null;
  edgeDetails?: EdgeDetailMetrics | null;
  onClose: () => void;
  onViewInSidebar: (type: 'node' | 'edge', id: string) => void;
  onFilterCases?: (type: 'node' | 'edge', id: string, caseIds?: string[]) => void;
  theme?: 'dark' | 'light';
}

export const FloatingInspectorPopover: React.FC<FloatingInspectorPopoverProps> = ({
  position,
  selectedType,
  nodeData,
  nodeDetails,
  edgeData,
  edgeDetails,
  onClose,
  onViewInSidebar,
  onFilterCases,
  theme = 'light',
}) => {
  if (!position || !selectedType) return null;

  const isDark = theme === 'dark';

  // Clamp popover position so it stays within viewport
  const popoverWidth = 320;
  const popoverHeight = 360;
  const padding = 16;
  const clampedX = Math.min(
    Math.max(padding, position.x + 12),
    window.innerWidth - popoverWidth - padding
  );
  const clampedY = Math.min(
    Math.max(padding + 64, position.y + 12),
    window.innerHeight - popoverHeight - padding
  );

  return (
    <div
      role="dialog"
      aria-label="Canvas Inspector Popover"
      className={`fixed z-40 backdrop-blur-md rounded-xl p-3.5 text-xs select-none animate-in fade-in zoom-in-95 duration-150 border ${
        isDark
          ? 'bg-[#0f172a]/95 border-slate-700/80 text-slate-200 shadow-2xl'
          : 'bg-white/95 border-slate-200 text-slate-800 shadow-xl'
      }`}
      style={{
        left: clampedX,
        top: clampedY,
        width: popoverWidth,
      }}
    >
      {/* Popover Header */}
      <div
        className={`flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {selectedType === 'edge' ? (
            <div
              className={`p-1 rounded shrink-0 ${
                isDark ? 'bg-blue-500/10 text-blue-400' : 'bg-blue-50 text-blue-600'
              }`}
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          ) : (
            <div
              className={`p-1 rounded shrink-0 ${
                isDark ? 'bg-blue-500/10 text-blue-400' : 'bg-blue-50 text-blue-600'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
            </div>
          )}
          <div
            className={`truncate font-semibold text-xs ${
              isDark ? 'text-slate-100' : 'text-slate-900'
            }`}
          >
            {selectedType === 'edge'
              ? edgeData
                ? `${edgeData.source} → ${edgeData.target}`
                : 'Transition Details'
              : nodeData?.label || 'Activity Details'}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className={`p-1 rounded-md transition-colors cursor-pointer ${
            isDark
              ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
          }`}
          aria-label="Close Inspector Popover"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* EDGE INSPECTION VIEW */}
      {selectedType === 'edge' && (
        <div className="space-y-3">
          {/* Severity & Invocations Row */}
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Bottleneck Severity
            </span>
            {edgeDetails?.severity === 'bottleneck' ? (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                <AlertCircle className={`w-3 h-3 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                Critical Bottleneck
              </span>
            ) : edgeDetails?.severity === 'moderate' ? (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                <AlertTriangle className={`w-3 h-3 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                Moderate Delay
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                <CheckCircle2 className={`w-3 h-3 ${isDark ? 'text-blue-400' : 'text-blue-600'}`} />
                Normal Speed
              </span>
            )}
          </div>

          {/* Quick Metrics Grid */}
          <div
            className={`grid grid-cols-2 gap-2 p-2 rounded-lg border ${
              isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div>
              <div
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Calls Count
              </div>
              <div
                className={`font-semibold font-mono text-xs mt-0.5 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                {(edgeDetails?.totalCalls ?? edgeData?.frequency ?? 0).toLocaleString()}x
              </div>
            </div>
            <div>
              <div
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Case Coverage
              </div>
              <div
                className={`font-semibold font-mono text-xs mt-0.5 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                {edgeDetails ? `${edgeDetails.caseCount} (${edgeDetails.casePct.toFixed(1)}%)` : '-'}
              </div>
            </div>
          </div>

          {/* Duration Breakdown (Median Duration Prioritized per Invariant) */}
          <div
            className={`p-2.5 rounded-lg border space-y-1.5 ${
              isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="text-[10px] font-medium flex items-center justify-between">
              <span className={`flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <Clock className={`w-3 h-3 ${isDark ? 'text-blue-400' : 'text-blue-600'}`} />
                Transition Duration Profile
              </span>
              <span className={`text-[9px] font-medium ${isDark ? 'text-blue-400' : 'text-blue-700 font-semibold'}`}>
                Median Prioritized
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div
                className={`p-1.5 rounded border ${
                  isDark ? 'bg-blue-500/10 border-blue-500/30' : 'bg-blue-50 border-blue-200'
                }`}
              >
                <div
                  className={`text-[9px] uppercase tracking-wider font-semibold ${
                    isDark ? 'text-blue-400' : 'text-blue-700'
                  }`}
                >
                  Median (Primary)
                </div>
                <div
                  className={`font-bold font-mono text-xs mt-0.5 ${
                    isDark ? 'text-blue-300' : 'text-blue-800'
                  }`}
                >
                  {edgeDetails?.humanMedianDuration || edgeData?.human_median_duration || '0s'}
                </div>
              </div>
              <div
                className={`p-1.5 rounded border ${
                  isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div
                  className={`text-[9px] uppercase tracking-wider font-semibold ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Mean (Average)
                </div>
                <div
                  className={`font-semibold font-mono text-xs mt-0.5 ${
                    isDark ? 'text-slate-200' : 'text-slate-800'
                  }`}
                >
                  {edgeDetails?.humanMeanDuration || edgeData?.human_mean_duration || '0s'}
                </div>
              </div>
              <div
                className={`p-1.5 rounded border ${
                  isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div
                  className={`text-[9px] uppercase tracking-wider font-semibold ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Min (Fastest)
                </div>
                <div
                  className={`font-medium font-mono text-xs mt-0.5 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  {edgeDetails?.humanMinDuration || '0s'}
                </div>
              </div>
              <div
                className={`p-1.5 rounded border ${
                  isDark ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div
                  className={`text-[9px] uppercase tracking-wider font-semibold ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  Max (Slowest)
                </div>
                <div
                  className={`font-medium font-mono text-xs mt-0.5 ${
                    isDark ? 'text-slate-300' : 'text-slate-700'
                  }`}
                >
                  {edgeDetails?.humanMaxDuration || '0s'}
                </div>
              </div>
            </div>
          </div>

          {/* Sample Cases Preview */}
          {edgeDetails && edgeDetails.cases && edgeDetails.cases.length > 0 && (
            <div>
              <div
                className={`text-[10px] mb-1 flex items-center justify-between ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span>Sample In-Flight Cases</span>
                <span className={`font-mono text-[9px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  {edgeDetails.cases.length} total
                </span>
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                {edgeDetails.cases.slice(0, 3).map((c, i) => (
                  <div
                    key={`${c.caseId}-${i}`}
                    className={`flex items-center justify-between text-[11px] px-2 py-1 rounded border font-mono ${
                      isDark
                        ? 'bg-slate-950/40 border-slate-800/60'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <span className={`truncate max-w-[120px] ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {c.caseId}
                    </span>
                    <span className={`font-medium ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
                      {edgeDetails.humanMedianDuration || `${c.durationSeconds}s`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Row: Filter Cases + View Full Details */}
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={() => {
                const caseIds = edgeDetails?.cases.map((c) => c.caseId) || [];
                onFilterCases?.('edge', edgeData?.id || '', caseIds);
              }}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs border ${
                isDark
                  ? 'text-sky-300 bg-sky-950/50 border-sky-500/30 hover:bg-sky-900/50'
                  : 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100'
              }`}
              title="Filter cases traversing this transition edge"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter Cases</span>
            </button>
            <button
              type="button"
              onClick={() => edgeData && onViewInSidebar('edge', edgeData.id)}
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-all shadow-md shadow-blue-900/30 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Full Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* NODE INSPECTION VIEW */}
      {selectedType === 'node' && nodeData && (
        <div className="space-y-3">
          {/* Start / End Status */}
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Process Role
            </span>
            {nodeData.is_start && nodeData.is_end ? (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                Single-Step Case
              </span>
            ) : nodeData.is_start ? (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                Start Activity
              </span>
            ) : nodeData.is_end ? (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                    : 'bg-purple-50 text-purple-700 border-purple-200'
                }`}
              >
                End Activity
              </span>
            ) : (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isDark
                    ? 'bg-slate-800 text-slate-300 border-slate-700'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                Intermediate Step
              </span>
            )}
          </div>

          {/* Frequency & Case Coverage Grid */}
          <div
            className={`grid grid-cols-2 gap-2 p-2 rounded-lg border ${
              isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div>
              <div
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Absolute Freq
              </div>
              <div
                className={`font-semibold font-mono text-xs mt-0.5 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                {nodeData.absolute_frequency.toLocaleString()}x
              </div>
            </div>
            <div>
              <div
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Case Coverage
              </div>
              <div
                className={`font-semibold font-mono text-xs mt-0.5 ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                {nodeDetails
                  ? `${nodeDetails.caseCount} (${nodeDetails.casePct.toFixed(1)}%)`
                  : `${nodeData.case_frequency} cases`}
              </div>
            </div>
          </div>

          {/* Topology Degrees */}
          <div className="grid grid-cols-2 gap-2">
            <div
              className={`p-2 rounded-lg border ${
                isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                In-Degree
              </div>
              <div
                className={`font-semibold font-mono text-xs mt-0.5 ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}
              >
                {nodeDetails?.inDegree ?? 0} predecessors
              </div>
            </div>
            <div
              className={`p-2 rounded-lg border ${
                isDark ? 'bg-slate-950/60 border-slate-800/80' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div
                className={`text-[10px] uppercase tracking-wider ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Out-Degree
              </div>
              <div
                className={`font-semibold font-mono text-xs mt-0.5 ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}
              >
                {nodeDetails?.outDegree ?? 0} successors
              </div>
            </div>
          </div>

          {/* Top Resources Preview */}
          {nodeDetails && nodeDetails.resources && nodeDetails.resources.length > 0 && (
            <div>
              <div
                className={`text-[10px] mb-1 flex items-center justify-between ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <span className="flex items-center gap-1">
                  <User className={`w-3 h-3 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                  Primary Performers
                </span>
                <span className={`font-mono text-[9px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  {nodeDetails.resources.length} actors
                </span>
              </div>
              <div className="space-y-1 max-h-20 overflow-y-auto pr-1">
                {nodeDetails.resources.slice(0, 3).map((r) => (
                  <div
                    key={r.name}
                    className={`flex items-center justify-between text-[11px] px-2 py-1 rounded border ${
                      isDark
                        ? 'bg-slate-950/40 border-slate-800/60'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <span className={`truncate max-w-[170px] ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {r.name}
                    </span>
                    <span className={`font-mono text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {r.count}x
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Row: Filter Cases + View Full Details */}
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={() => onFilterCases?.('node', nodeData.label || nodeData.id)}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs border ${
                isDark
                  ? 'text-sky-300 bg-sky-950/50 border-sky-500/30 hover:bg-sky-900/50'
                  : 'text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100'
              }`}
              title="Filter cases containing this activity"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter Cases</span>
            </button>
            <button
              type="button"
              onClick={() => onViewInSidebar('node', nodeData.id)}
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-all shadow-md shadow-blue-900/30 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Full Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default FloatingInspectorPopover;
