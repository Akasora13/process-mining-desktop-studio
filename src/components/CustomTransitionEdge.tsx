/**
 * Custom Transition Edge component for Process Mining Directly-Follows Graph (DFG).
 * Renders cubic bezier paths with closed arrowheads, frequency-proportional stroke widths,
 * bottleneck lead-time color scales (Green -> Amber -> Red), solid knockout metric badges,
 * cyan drop-shadow glow for selected variants, and click interaction for popover inspection.
 */

import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react';
import type { EdgeProps, Edge } from '@xyflow/react';
import type { TransitionEdgeData } from '../utils/elkLayout';

/**
 * Linearly interpolates between Slate-500 (#64748b) and Sky-400 (#38bdf8)
 * for transition frequency visualization.
 */
function getFrequencyColor(ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  // Slate-500: rgb(100, 116, 139) -> Sky-400: rgb(56, 189, 248)
  const r = Math.round(100 + (56 - 100) * clamped);
  const g = Math.round(116 + (189 - 116) * clamped);
  const b = Math.round(139 + (248 - 139) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

export function CustomTransitionEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps<Edge<TransitionEdgeData>>) {
  // 1. Calculate Bezier path and centered label coordinates
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isHighlighted = Boolean(data?.isHighlighted);
  const isDimmed = Boolean(data?.isDimmed);
  const isSelected = Boolean(selected) || Boolean(data?.isSelected);
  const isTimeMode = data?.metricMode === 'time' || data?.metricMode === 'performance';

  // 2. Dynamic stroke width: clamp(1.5 + (frequency / maxFrequency) * 2.5, 1.5, 4.0)
  const frequency = data?.frequency ?? 1;
  const maxFrequency =
    data?.maxFrequency && data.maxFrequency > 0 ? data.maxFrequency : 1;
  const freqRatio = Math.max(0, Math.min(1, frequency / maxFrequency));

  const rawStrokeWidth = 1.5 + freqRatio * 2.5;
  const clampedStrokeWidth = Math.min(4.0, Math.max(1.5, rawStrokeWidth));
  const strokeWidth = clampedStrokeWidth + (isHighlighted ? 1.0 : 0) + (isSelected ? 0.5 : 0);

  // 3. Color coding logic
  let strokeColor: string;
  let labelTextColor = 'text-sky-300';

  if (isHighlighted || isSelected) {
    strokeColor = '#22d3ee'; // High-contrast cyan glow
    labelTextColor = 'text-cyan-300';
  } else if (isTimeMode) {
    // Time / Performance Mode: Bottleneck duration ratio
    const durationSeconds =
      data?.durationMetric === 'mean'
        ? (data?.meanDurationSeconds ?? 0)
        : (data?.medianDurationSeconds ?? 0);
    const maxDurationSeconds =
      data?.maxDurationSeconds && data.maxDurationSeconds > 0
        ? data.maxDurationSeconds
        : 1;
    const r = Math.max(0, durationSeconds / maxDurationSeconds);

    if (r < 0.33) {
      strokeColor = '#10b981'; // Green (Fast / Normal)
      labelTextColor = 'text-emerald-400';
    } else if (r < 0.66) {
      strokeColor = '#f59e0b'; // Amber / Orange (Moderate delay)
      labelTextColor = 'text-amber-400';
    } else {
      strokeColor = '#ef4444'; // Crimson Red (Severe bottleneck)
      labelTextColor = 'text-rose-400';
    }
  } else {
    // Frequency Mode: Slate to Sky Blue (#38bdf8)
    strokeColor = getFrequencyColor(freqRatio);
    labelTextColor = 'text-sky-300';
  }

  // 4. Centered label string determination
  let labelText: string;
  if (isTimeMode) {
    const humanDuration =
      data?.durationMetric === 'mean'
        ? data?.humanMeanDuration
        : data?.humanMedianDuration;
    labelText = humanDuration || '0s';
  } else {
    labelText = `${frequency}x`;
  }

  // 5. Compose edge SVG style with drop-shadow for highlighted/selected states
  const edgeStyle: React.CSSProperties = {
    ...style,
    strokeWidth,
    stroke: strokeColor,
    opacity: isDimmed ? 0.15 : (style.opacity ?? 1),
    filter: (isHighlighted || isSelected)
      ? 'drop-shadow(0 0 6px rgba(34, 211, 238, 0.8)) drop-shadow(0 0 12px rgba(6, 182, 212, 0.45))'
      : undefined,
    transition: 'stroke 0.2s, stroke-width 0.2s, opacity 0.2s, filter 0.2s',
  };

  // Fallback inline SVG marker if markerEnd prop is missing
  const fallbackMarkerId = `pm-arrow-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const resolvedMarkerEnd = markerEnd ?? `url(#${fallbackMarkerId})`;

  return (
    <>
      {!markerEnd && (
        <defs>
          <marker
            id={fallbackMarkerId}
            viewBox="-10 -10 20 20"
            refX="0"
            refY="0"
            markerWidth="8"
            markerHeight="8"
            markerUnits="strokeWidth"
            orient="auto-start-reverse"
          >
            <polyline
              points="-5,-4 0,0 -5,4 -5,-4"
              fill={strokeColor}
              stroke={strokeColor}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </marker>
        </defs>
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        style={edgeStyle}
        markerEnd={resolvedMarkerEnd}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className={`nodrag nopan transition-opacity duration-200 cursor-pointer ${
            isDimmed ? 'opacity-20' : 'opacity-100'
          }`}
          onClick={(e) => {
            e.stopPropagation();
            if (typeof data?.onSelectEdge === 'function') {
              data.onSelectEdge(id, e);
            }
          }}
        >
          <div
            className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium shadow-lg select-none transition-all border ${
              isHighlighted || isSelected
                ? 'bg-slate-950 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/50 shadow-[0_0_12px_rgba(34,211,238,0.45)]'
                : 'bg-slate-950 border-slate-700/80 shadow-black/80 hover:border-slate-500 hover:scale-105'
            } ${!(isHighlighted || isSelected) ? labelTextColor : ''}`}
            data-testid={`edge-label-${id}`}
            title={`Transition: ${id} | Frequency: ${frequency} | Lead Time: ${
              data?.humanMedianDuration ?? 'N/A'
            }`}
          >
            {labelText}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

export default memo(CustomTransitionEdge);
