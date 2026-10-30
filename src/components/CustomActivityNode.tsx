/**
 * Custom Activity Node component for Process Mining Directly-Follows Graph (DFG).
 * Renders activity label, execution frequency, start/end indicators, and variant highlight glow.
 */

import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import { Play, Flag } from 'lucide-react';
import type { ActivityNodeData } from '../utils/elkLayout';

export function CustomActivityNode({ data }: NodeProps<Node<ActivityNodeData>>) {
  const isHighlighted = Boolean(data.isHighlighted);
  const isDimmed = Boolean(data.isDimmed);

  // Dynamic styling according to highlight and dim state
  const containerClasses = [
    'relative flex flex-col justify-between w-[220px] h-[72px] px-3 py-2 rounded-xl select-none transition-all duration-200 box-border',
    isHighlighted
      ? 'bg-slate-850 ring-2 ring-cyan-400 border border-cyan-400 shadow-[0_0_18px_rgba(34,211,238,0.45)] text-slate-50'
      : 'bg-slate-900 border border-slate-700/80 shadow-lg text-slate-100',
    isDimmed ? 'opacity-25 transition-opacity' : 'opacity-100',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={containerClasses}
      style={{ width: 220, height: 72 }}
      data-testid={`activity-node-${data.label}`}
    >
      {/* Top Handle: Inbound transitions */}
      <Handle
        type="target"
        position={Position.Top}
        className="w-2.5 h-2.5 !bg-slate-400 !border-2 !border-slate-900 rounded-full transition-transform hover:scale-125"
      />

      {/* Top Row: Start / End badges & Frequency count */}
      <div className="flex items-center justify-between gap-1.5 w-full h-5">
        <div className="flex items-center gap-1 overflow-hidden">
          {data.isStart && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0"
              title="Process Start Activity"
              data-testid="badge-start"
            >
              <Play className="w-2.5 h-2.5 fill-current" />
              <span>Start</span>
            </span>
          )}
          {data.isEnd && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/20 text-purple-400 border border-purple-500/30 shrink-0"
              title="Process End Activity"
              data-testid="badge-end"
            >
              <Flag className="w-2.5 h-2.5 fill-current" />
              <span>End</span>
            </span>
          )}
        </div>

        {/* Frequency count badge */}
        <span
          className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-slate-800/90 text-slate-300 border border-slate-700/70 shrink-0"
          title={`${data.absoluteFrequency} total executions across ${data.caseFrequency} cases`}
          data-testid="badge-frequency"
        >
          {data.caseFrequency > 0 ? `${data.caseFrequency} cases` : `${data.absoluteFrequency}x`}
        </span>
      </div>

      {/* Middle Row: Activity Label with Ellipsis Truncation and Tooltip */}
      <div className="w-full my-auto">
        <div
          className="text-xs font-semibold text-slate-100 truncate tracking-tight"
          title={data.label}
          data-testid="node-activity-label"
        >
          {data.label}
        </div>
      </div>

      {/* Bottom Row: Secondary Metric Detail */}
      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 w-full h-3.5">
        <span className="truncate">{data.absoluteFrequency}x</span>
        {data.caseFrequency > 0 && (
          <span className="text-slate-500 truncate">
            {data.caseFrequency} cases
          </span>
        )}
      </div>

      {/* Bottom Handle: Outbound transitions */}
      <Handle
        type="source"
        position={Position.Bottom}
        className="w-2.5 h-2.5 !bg-slate-400 !border-2 !border-slate-900 rounded-full transition-transform hover:scale-125"
      />
    </div>
  );
}

export default memo(CustomActivityNode);
