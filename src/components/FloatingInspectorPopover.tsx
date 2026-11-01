/**
 * Floating Inspector Popover for Process Mining Desktop Studio.
 * Renders an instant, lightweight popover anchored to a clicked Activity Node or Transition Edge.
 * Displays key metrics (calls, duration profile, severity) and sample cases,
 * with a quick action to open the comprehensive Case Roster in the Studio Sidebar.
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
}) => {
  if (!position || !selectedType) return null;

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
      className="fixed z-40 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-xl shadow-2xl p-3.5 text-xs text-slate-200 select-none animate-in fade-in zoom-in-95 duration-150"
      style={{
        left: clampedX,
        top: clampedY,
        width: popoverWidth,
      }}
    >
      {/* Popover Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          {selectedType === 'edge' ? (
            <div className="p-1 rounded bg-teal-500/10 text-teal-400 shrink-0">
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          ) : (
            <div className="p-1 rounded bg-emerald-500/10 text-emerald-400 shrink-0">
              <Activity className="w-3.5 h-3.5" />
            </div>
          )}
          <div className="truncate font-semibold text-slate-100 text-xs">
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
          className="p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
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
            <span className="text-[11px] text-slate-400">Bottleneck Severity</span>
            {edgeDetails?.severity === 'bottleneck' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                <AlertCircle className="w-3 h-3 text-rose-400" />
                Critical Bottleneck
              </span>
            ) : edgeDetails?.severity === 'moderate' ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                <AlertTriangle className="w-3 h-3 text-amber-400" />
                Moderate Delay
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                Normal Speed
              </span>
            )}
          </div>

          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Calls Count</div>
              <div className="font-semibold text-slate-100 font-mono text-xs mt-0.5">
                {(edgeDetails?.totalCalls ?? edgeData?.frequency ?? 0).toLocaleString()}x
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Case Coverage</div>
              <div className="font-semibold text-slate-100 font-mono text-xs mt-0.5">
                {edgeDetails ? `${edgeDetails.caseCount} (${edgeDetails.casePct.toFixed(1)}%)` : '-'}
              </div>
            </div>
          </div>

          {/* Duration Breakdown (Median Duration Prioritized per Invariant) */}
          <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80 space-y-1.5">
            <div className="text-[10px] font-medium text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-teal-400" />
                Transition Duration Profile
              </span>
              <span className="text-[9px] text-emerald-400 font-medium">Median Prioritized</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="bg-slate-900/90 p-1.5 rounded border border-emerald-500/30">
                <div className="text-[9px] uppercase tracking-wider text-emerald-400 font-semibold">
                  Median (Primary)
                </div>
                <div className="font-bold text-emerald-300 font-mono text-xs mt-0.5">
                  {edgeDetails?.humanMedianDuration || edgeData?.human_median_duration || '0s'}
                </div>
              </div>
              <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Mean (Average)
                </div>
                <div className="font-semibold text-slate-200 font-mono text-xs mt-0.5">
                  {edgeDetails?.humanMeanDuration || edgeData?.human_mean_duration || '0s'}
                </div>
              </div>
              <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Min (Fastest)
                </div>
                <div className="font-medium text-slate-300 font-mono text-xs mt-0.5">
                  {edgeDetails?.humanMinDuration || '0s'}
                </div>
              </div>
              <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Max (Slowest)
                </div>
                <div className="font-medium text-slate-300 font-mono text-xs mt-0.5">
                  {edgeDetails?.humanMaxDuration || '0s'}
                </div>
              </div>
            </div>
          </div>

          {/* Sample Cases Preview */}
          {edgeDetails && edgeDetails.cases && edgeDetails.cases.length > 0 && (
            <div>
              <div className="text-[10px] text-slate-400 mb-1 flex items-center justify-between">
                <span>Sample In-Flight Cases</span>
                <span className="font-mono text-[9px] text-slate-500">
                  {edgeDetails.cases.length} total
                </span>
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                {edgeDetails.cases.slice(0, 3).map((c, i) => (
                  <div
                    key={`${c.caseId}-${i}`}
                    className="flex items-center justify-between text-[11px] bg-slate-950/40 px-2 py-1 rounded border border-slate-800/60 font-mono"
                  >
                    <span className="text-slate-300 truncate max-w-[120px]">{c.caseId}</span>
                    <span className="text-teal-400 font-medium">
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
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-cyan-300 bg-cyan-950/80 border border-cyan-500/40 hover:bg-cyan-900/60 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              title="Filter cases traversing this transition edge"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter Cases</span>
            </button>
            <button
              type="button"
              onClick={() => edgeData && onViewInSidebar('edge', edgeData.id)}
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 transition-all shadow-md shadow-emerald-950/40 flex items-center justify-center gap-1.5 cursor-pointer"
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
            <span className="text-[11px] text-slate-400">Process Role</span>
            {nodeData.is_start && nodeData.is_end ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Single-Step Case
              </span>
            ) : nodeData.is_start ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Start Activity
              </span>
            ) : nodeData.is_end ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                End Activity
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                Intermediate Step
              </span>
            )}
          </div>

          {/* Frequency & Case Coverage Grid */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Absolute Freq</div>
              <div className="font-semibold text-slate-100 font-mono text-xs mt-0.5">
                {nodeData.absolute_frequency.toLocaleString()}x
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Case Coverage</div>
              <div className="font-semibold text-slate-100 font-mono text-xs mt-0.5">
                {nodeDetails
                  ? `${nodeDetails.caseCount} (${nodeDetails.casePct.toFixed(1)}%)`
                  : `${nodeData.case_frequency} cases`}
              </div>
            </div>
          </div>

          {/* Topology Degrees */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">In-Degree</div>
              <div className="font-semibold text-slate-200 font-mono text-xs mt-0.5">
                {nodeDetails?.inDegree ?? 0} predecessors
              </div>
            </div>
            <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/80">
              <div className="text-[10px] text-slate-400 uppercase tracking-wider">Out-Degree</div>
              <div className="font-semibold text-slate-200 font-mono text-xs mt-0.5">
                {nodeDetails?.outDegree ?? 0} successors
              </div>
            </div>
          </div>

          {/* Top Resources Preview */}
          {nodeDetails && nodeDetails.resources && nodeDetails.resources.length > 0 && (
            <div>
              <div className="text-[10px] text-slate-400 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <User className="w-3 h-3 text-slate-400" />
                  Primary Performers
                </span>
                <span className="font-mono text-[9px] text-slate-500">
                  {nodeDetails.resources.length} actors
                </span>
              </div>
              <div className="space-y-1 max-h-20 overflow-y-auto pr-1">
                {nodeDetails.resources.slice(0, 3).map((r) => (
                  <div
                    key={r.name}
                    className="flex items-center justify-between text-[11px] bg-slate-950/40 px-2 py-1 rounded border border-slate-800/60"
                  >
                    <span className="text-slate-300 truncate max-w-[170px]">{r.name}</span>
                    <span className="font-mono text-slate-400 text-[10px]">{r.count}x</span>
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
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 hover:bg-emerald-900/60 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              title="Filter cases containing this activity"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter Cases</span>
            </button>
            <button
              type="button"
              onClick={() => onViewInSidebar('node', nodeData.id)}
              className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 transition-all shadow-md shadow-emerald-950/40 flex items-center justify-center gap-1.5 cursor-pointer"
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
