/**
 * Custom Activity Node component for Process Mining Directly-Follows Graph (DFG).
 * Renders compact activity card (strictly 170x48px) with status pips, activity name,
 * compact frequency badge, matte royal-blue selection ring, and adaptive dual theme.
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

  // Dynamic styling according to highlight, dim state, and dual theme
  const containerClasses = [
    'relative flex items-center justify-between w-[170px] h-[48px] px-2.5 py-1.5 rounded-lg select-none transition-all duration-200 box-border',
    isHighlighted
      ? 'bg-blue-50/80 dark:bg-slate-900 ring-2 ring-blue-500 border border-blue-400 text-blue-950 dark:text-white shadow-md shadow-blue-500/15 dark:shadow-blue-950/40'
      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-xs dark:shadow-md text-slate-900 dark:text-slate-100 hover:border-blue-400 dark:hover:border-sky-500/40',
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
        className={`w-2.5 h-2.5 !border-2 !border-white dark:!border-slate-900 rounded-full transition-transform hover:scale-125 ${
          isHighlighted ? '!bg-blue-500 dark:!bg-blue-400' : '!bg-slate-300 dark:!bg-slate-500'
        }`}
      />

      {/* Floating Start / End Badges */}
      {(data.isStart || data.isEnd) && (
        <div className="absolute -top-2.5 left-2 flex items-center gap-1 z-10 pointer-events-none">
          {data.isStart && (
            <span
              data-testid="badge-start"
              className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 shadow-xs backdrop-blur-xs"
            >
              START
            </span>
          )}
          {data.isEnd && (
            <span
              data-testid="badge-end"
              className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-500/40 shadow-xs backdrop-blur-xs"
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
              className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 ring-1 ring-emerald-500/30"
              title="Process Start Activity"
            />
          )}
          {data.isEnd && (
            <span
              className="w-2 h-2 rounded-full bg-purple-500 dark:bg-purple-400 ring-1 ring-purple-500/30"
              title="Process End Activity"
            />
          )}
          {!data.isStart && !data.isEnd && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-slate-400/80 dark:bg-slate-600/70"
              title="Intermediate Activity"
            />
          )}
        </div>

        {/* Center: Activity Label with Ellipsis Truncation */}
        <div className="flex-1 min-w-0">
          <span
            className={`block text-xs font-semibold truncate tracking-tight text-left ${
              isHighlighted
                ? 'text-blue-950 dark:text-white font-bold'
                : 'text-slate-800 dark:text-slate-100'
            }`}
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
                ? 'bg-blue-100 dark:bg-blue-950/80 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-200'
                : 'bg-slate-100 dark:bg-slate-800/90 border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-300'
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
        className={`w-2.5 h-2.5 !border-2 !border-white dark:!border-slate-900 rounded-full transition-transform hover:scale-125 ${
          isHighlighted ? '!bg-blue-500 dark:!bg-blue-400' : '!bg-slate-300 dark:!bg-slate-500'
        }`}
      />
    </div>
  );
}

export default memo(CustomActivityNode);
