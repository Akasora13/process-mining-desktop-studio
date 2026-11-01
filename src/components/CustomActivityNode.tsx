/**
 * Custom Activity Node component for Process Mining Directly-Follows Graph (DFG).
 * Renders compact activity card (~170x48px) with status pips, activity name,
 * compact frequency badge, and cyan glow for selection / active variants.
 */

import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { ActivityNodeData } from '../utils/elkLayout';

function formatCompactFrequency(freq: number): string {
  if (freq >= 1_000_000) {
    return `${(freq / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (freq >= 1_000) {
    return `${(freq / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${freq}x`;
}

export function CustomActivityNode({
  data,
  selected,
  targetPosition = Position.Top,
  sourcePosition = Position.Bottom,
}: NodeProps<Node<ActivityNodeData>>) {
  const isHighlighted = Boolean(data.isHighlighted) || Boolean(selected);
  const isDimmed = Boolean(data.isDimmed);
  const compactFrequency = formatCompactFrequency(data.absoluteFrequency);

  // Status indicator tooltip
  const statusTitle =
    data.isStart && data.isEnd
      ? 'Process Start & End Activity'
      : data.isStart
        ? 'Process Start Activity'
        : data.isEnd
          ? 'Process End Activity'
          : 'Intermediate Activity';

  // Dynamic styling according to highlight and dim state
  const containerClasses = [
    'relative flex items-center justify-between w-[170px] h-[48px] px-2.5 py-1.5 rounded-lg select-none transition-all duration-200 box-border',
    isHighlighted
      ? 'bg-slate-900 ring-2 ring-cyan-400 border border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.45)] text-slate-50'
      : 'bg-slate-900 border border-slate-700/80 shadow-md text-slate-100 hover:border-slate-500/80',
    isDimmed ? 'opacity-25 transition-opacity' : 'opacity-100',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={containerClasses}
      style={{ width: 170, height: 48 }}
      data-testid={`activity-node-${data.label}`}
    >
      {/* Target Handle: Inbound transitions */}
      <Handle
        type="target"
        position={targetPosition}
        className={`w-2.5 h-2.5 !border-2 !border-slate-900 rounded-full transition-transform hover:scale-125 ${
          isHighlighted ? '!bg-cyan-400' : '!bg-slate-400'
        }`}
      />

      {/* Floating Start / End Badges */}
      {(data.isStart || data.isEnd) && (
        <div className="absolute -top-2.5 left-2 flex items-center gap-1 z-10 pointer-events-none">
          {data.isStart && (
            <span
              data-testid="badge-start"
              className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-xs backdrop-blur-xs"
            >
              START
            </span>
          )}
          {data.isEnd && (
            <span
              data-testid="badge-end"
              className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-xs backdrop-blur-xs"
            >
              END
            </span>
          )}
        </div>
      )}

      {/* Main Content: Left Status Pip, Center Activity Label, Right Frequency Pill */}
      <div className="flex items-center justify-between w-full h-full gap-2 overflow-hidden">
        {/* Left: Status Indicator Pip */}
        <div className="flex items-center gap-1 shrink-0" title={statusTitle}>
          {data.isStart && (
            <span
              className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)] ring-1 ring-emerald-500/40"
              title="Process Start Activity"
            />
          )}
          {data.isEnd && (
            <span
              className="w-2 h-2 rounded-full bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.7)] ring-1 ring-purple-500/40"
              title="Process End Activity"
            />
          )}
          {!data.isStart && !data.isEnd && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-slate-600/70"
              title="Intermediate Activity"
            />
          )}
        </div>

        {/* Center: Activity Label with Ellipsis Truncation */}
        <div className="flex-1 min-w-0">
          <span
            className="block text-xs font-semibold text-slate-100 truncate tracking-tight text-left"
            title={data.label}
            data-testid="node-activity-label"
          >
            {data.label}
          </span>
        </div>

        {/* Right: Compact Frequency Pill Badge */}
        <div className="shrink-0">
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium border select-none transition-colors ${
              isHighlighted
                ? 'bg-cyan-950/80 border-cyan-500/40 text-cyan-200'
                : 'bg-slate-800/90 border-slate-700/70 text-slate-300'
            }`}
            title={`${data.absoluteFrequency.toLocaleString()} total executions across ${data.caseFrequency.toLocaleString()} cases`}
            data-testid="badge-frequency"
          >
            {compactFrequency}
          </span>
        </div>
      </div>

      {/* Source Handle: Outbound transitions */}
      <Handle
        type="source"
        position={sourcePosition}
        className={`w-2.5 h-2.5 !border-2 !border-slate-900 rounded-full transition-transform hover:scale-125 ${
          isHighlighted ? '!bg-cyan-400' : '!bg-slate-400'
        }`}
      />
    </div>
  );
}

export default memo(CustomActivityNode);
