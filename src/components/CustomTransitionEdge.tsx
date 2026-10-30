/**
 * Custom Transition Edge component for Process Mining Directly-Follows Graph (DFG).
 * Renders cubic bezier paths with frequency-proportional stroke widths, bottleneck lead-time
 * color scales (Green -> Amber -> Red), centered metric pill badges, and cyan glow for selected variants.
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
  const isPerformance = data?.metricMode === 'performance';

  // 2. Dynamic stroke width: clamp(1.5 + (frequency / maxFrequency) * 6.5, 1.5, 8.0)
  const frequency = data?.frequency ?? 1;
  const maxFrequency =
    data?.maxFrequency && data.maxFrequency > 0 ? data.maxFrequency : 1;
  const freqRatio = Math.max(0, Math.min(1, frequency / maxFrequency));

  const rawStrokeWidth = 1.5 + freqRatio * 6.5;
  const clampedStrokeWidth = Math.min(8.0, Math.max(1.5, rawStrokeWidth));
  const strokeWidth = clampedStrokeWidth + (isHighlighted ? 1.5 : 0);

  // 3. Color coding logic
  let strokeColor: string;
  let labelTextColor = 'text-sky-300';

  if (isHighlighted) {
    strokeColor = '#22d3ee'; // High-contrast cyan glow
    labelTextColor = 'text-cyan-300';
  } else if (isPerformance) {
    // Performance Mode: Bottleneck duration ratio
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
  if (isPerformance) {
    const humanDuration =
      data?.durationMetric === 'mean'
        ? data?.humanMeanDuration
        : data?.humanMedianDuration;
    labelText = humanDuration || '0s';
  } else {
    labelText = `${frequency}x`;
  }

  // 5. Compose edge SVG style
  const edgeStyle: React.CSSProperties = {
    ...style,
    strokeWidth,
    stroke: strokeColor,
    strokeDasharray: isHighlighted ? '6 4' : undefined,
    opacity: isDimmed ? 0.2 : (style.opacity ?? 1),
    transition: 'stroke 0.2s, stroke-width 0.2s, opacity 0.2s',
  };

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={edgeStyle}
        markerEnd={markerEnd}
      />

      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className={`nodrag nopan transition-opacity duration-200 ${
            isDimmed ? 'opacity-20' : 'opacity-100'
          }`}
        >
          <div
            className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium shadow-md border backdrop-blur-xs select-none transition-all ${
              isHighlighted
                ? 'bg-slate-900 border-cyan-400 text-cyan-300 ring-1 ring-cyan-400/50 shadow-[0_0_10px_rgba(34,211,238,0.35)]'
                : 'bg-slate-900/90 border-slate-700/80'
            } ${!isHighlighted ? labelTextColor : ''}`}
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
