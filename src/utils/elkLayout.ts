/**
 * ELK.js Sugiyama Hierarchical Layout Engine for Process Mining Desktop Studio.
 * Computes layered DAG positions for DFG nodes and transitions.
 */

import ELK from 'elkjs/lib/elk.bundled.js';
import { MarkerType, Position, getBezierPath } from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import type {
  DfgNode,
  DfgEdge,
  MetricMode,
  DurationMetric,
} from '../types/processMining';

export interface ActivityNodeData extends Record<string, unknown> {
  label: string;
  absoluteFrequency: number;
  caseFrequency: number;
  isStart: boolean;
  isEnd: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

export interface TransitionEdgeData extends Record<string, unknown> {
  frequency: number;
  maxFrequency: number;
  meanDurationSeconds: number;
  medianDurationSeconds: number;
  maxDurationSeconds: number;
  humanMeanDuration: string;
  humanMedianDuration: string;
  metricMode: MetricMode;
  durationMetric: DurationMetric;
  isHighlighted?: boolean;
  isDimmed?: boolean;
  isSelected?: boolean;
  labelT?: number;
  onSelectEdge?: (edgeId: string, event: React.MouseEvent) => void;
  // Milestone 3 Canvas & Visual Audit Feedback Extensions
  isDeviating?: boolean;
  deviationCaseCount?: number;
  isParallel?: boolean;
}

export const NODE_WIDTH = 170;
export const NODE_HEIGHT = 48;

/**
 * Evaluates coordinates along a cubic Bezier curve for a scalar coordinate at parameter t.
 * Sanitizes non-finite inputs with a fallback to t = 0.5.
 */
export function evaluateCubicBezier(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number
): number {
  const safeT = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0.5;
  const oneMinusT = 1 - safeT;
  return (
    oneMinusT * oneMinusT * oneMinusT * p0 +
    3 * oneMinusT * oneMinusT * safeT * p1 +
    3 * oneMinusT * safeT * safeT * p2 +
    safeT * safeT * safeT * p3
  );
}

/**
 * Linearly interpolates or selects stroke/tip color for process transition edges.
 */
export function getEdgeStrokeColor(
  isHighlighted: boolean,
  isTimeMode: boolean,
  frequency: number,
  maxFrequency: number,
  durationSeconds: number,
  maxDurationSeconds: number
): string {
  if (isHighlighted) {
    return '#22d3ee';
  }
  if (isTimeMode) {
    const ratio = maxDurationSeconds > 0 ? durationSeconds / maxDurationSeconds : 0;
    if (ratio < 0.66) return '#60a5fa'; // Blue-to-Coral Warm Accent: cool sapphire blue
    return '#f43f5e';                   // Severe bottleneck: warm coral rose
  }
  const ratio = maxFrequency > 0 ? Math.max(0, Math.min(1, frequency / maxFrequency)) : 0;
  const r = Math.round(100 + (56 - 100) * ratio);
  const g = Math.round(116 + (189 - 116) * ratio);
  const b = Math.round(139 + (248 - 139) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

const ELK_LAYOUT_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.layered.spacing.nodeNodeBetweenLayers': '100',
  'elk.spacing.nodeNode': '60',
  'elk.spacing.componentComponent': '60',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.edgeRouting': 'SPLINES',
};

const elk = new ELK();

/**
 * Computes hierarchical layout positions for process mining graph nodes and edges.
 *
 * @param nodes List of DFG activity nodes
 * @param edges List of DFG transition edges
 * @param options Layout and highlighting options
 * @returns React Flow nodes and edges with computed positions and visual metadata
 */
export async function calculateElkLayout(
  nodes: DfgNode[],
  edges: DfgEdge[],
  options?: {
    metricMode?: MetricMode;
    durationMetric?: DurationMetric;
    selectedVariantActivities?: string[] | null;
    arrowheadSize?: number;
    manualNodePositions?: Record<string, { x: number; y: number }>;
    deviatingEdges?: Array<{ source: string; target: string; caseCount?: number }>;
    concurrencyPairs?: Array<{ activityA: string; activityB: string }>;
  }
): Promise<{ nodes: Node<ActivityNodeData>[]; edges: Edge<TransitionEdgeData>[] }> {
  const metricMode: MetricMode = options?.metricMode ?? 'frequency';
  const durationMetric: DurationMetric = options?.durationMetric ?? 'median';
  const selectedVariantActivities = options?.selectedVariantActivities;
  const arrowheadSize = options?.arrowheadSize ?? 8;

  if (nodes.length === 0) {
    return { nodes: [], edges: [] };
  }

  // Ensure edges only reference existing nodes in the layout
  const nodeSet = new Set(nodes.map((node) => node.id));
  const validEdges = edges.filter(
    (edge) => nodeSet.has(edge.source) && nodeSet.has(edge.target)
  );

  // Build ELK graph descriptor
  const elkGraph = {
    id: 'root',
    layoutOptions: ELK_LAYOUT_OPTIONS,
    children: nodes.map((node) => ({
      id: node.id,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    })),
    edges: validEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  const layoutedGraph = await elk.layout(elkGraph);

  // Extract layouted coordinates
  const nodePositionMap = new Map<string, { x: number; y: number }>();
  if (layoutedGraph.children) {
    for (const child of layoutedGraph.children) {
      if (child.id !== undefined && child.x !== undefined && child.y !== undefined) {
        nodePositionMap.set(child.id, { x: child.x, y: child.y });
      }
    }
  }

  // Variant trace highlighting predicates
  const isVariantActive = Boolean(
    selectedVariantActivities && selectedVariantActivities.length > 0
  );
  const variantNodeSet = new Set<string>(selectedVariantActivities ?? []);

  // Consecutive transitions in selected variant trace: step[i] -> step[i+1]
  const variantEdgePairs = new Set<string>();
  if (selectedVariantActivities && selectedVariantActivities.length > 1) {
    for (let i = 0; i < selectedVariantActivities.length - 1; i++) {
      variantEdgePairs.add(
        `${selectedVariantActivities[i]}->${selectedVariantActivities[i + 1]}`
      );
    }
  }

  // Map to React Flow nodes, preserving manual coordinates if supplied
  const flowNodes: Node<ActivityNodeData>[] = nodes.map((node) => {
    const manual = options?.manualNodePositions?.[node.id];
    const pos = manual ? { ...manual } : (nodePositionMap.get(node.id) ?? { x: 0, y: 0 });
    const inVariant = isVariantActive && variantNodeSet.has(node.id);

    return {
      id: node.id,
      type: 'customActivity',
      position: { x: pos.x, y: pos.y },
      data: {
        label: node.label,
        absoluteFrequency: node.absolute_frequency,
        caseFrequency: node.case_frequency,
        isStart: node.is_start,
        isEnd: node.is_end,
        isHighlighted: isVariantActive ? inVariant : false,
        isDimmed: isVariantActive ? !inVariant : false,
      },
    };
  });

  // Calculate maximum values for relative metric scaling
  let maxFrequency = 1;
  let maxDurationSeconds = 1;
  for (const edge of validEdges) {
    if (edge.frequency > maxFrequency) {
      maxFrequency = edge.frequency;
    }
    const dur =
      durationMetric === 'mean'
        ? edge.mean_duration_seconds
        : edge.median_duration_seconds;
    if (dur > maxDurationSeconds) {
      maxDurationSeconds = dur;
    }
  }

  const isTimeMode = metricMode === 'time' || metricMode === 'performance';

  // Compute default midpoints at t = 0.5 for all edges to detect proximity collisions
  const edgeMidpoints = validEdges.map((edge) => {
    const srcPos =
      options?.manualNodePositions?.[edge.source] ??
      nodePositionMap.get(edge.source) ?? { x: 0, y: 0 };
    const tgtPos =
      options?.manualNodePositions?.[edge.target] ??
      nodePositionMap.get(edge.target) ?? { x: 0, y: 0 };

    const sourceX = srcPos.x + NODE_WIDTH / 2;
    const sourceY = srcPos.y + NODE_HEIGHT;
    const targetX = tgtPos.x + NODE_WIDTH / 2;
    const targetY = tgtPos.y;

    const [, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition: Position.Bottom,
      targetX,
      targetY,
      targetPosition: Position.Top,
    });

    return { id: edge.id, x: labelX, y: labelY };
  });

  // Midpoint collision detection: for all pairs of edges with midpoints within distance d < 36px,
  // assign labelT = 0.38 to the first edge and labelT = 0.62 to the second edge
  const labelTMap = new Map<string, number>();

  for (let i = 0; i < edgeMidpoints.length; i++) {
    for (let j = i + 1; j < edgeMidpoints.length; j++) {
      const e1 = edgeMidpoints[i];
      const e2 = edgeMidpoints[j];
      const dx = e1.x - e2.x;
      const dy = e1.y - e2.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 36) {
        if (!labelTMap.has(e1.id)) {
          labelTMap.set(e1.id, 0.38);
        }
        if (!labelTMap.has(e2.id)) {
          labelTMap.set(e2.id, 0.62);
        } else if (labelTMap.get(e2.id) === 0.38 && labelTMap.get(e1.id) === 0.38) {
          labelTMap.set(e2.id, 0.62);
        }
      }
    }
  }

  // Conformance deviation lookup map
  const deviatingMap = new Map<string, number>();
  if (options?.deviatingEdges) {
    for (const dev of options.deviatingEdges) {
      deviatingMap.set(`${dev.source}->${dev.target}`, dev.caseCount ?? 1);
      deviatingMap.set(`${dev.source}-${dev.target}`, dev.caseCount ?? 1);
    }
  }

  // Verified parallel concurrency lookup set
  const parallelPairSet = new Set<string>();
  if (options?.concurrencyPairs) {
    for (const pair of options.concurrencyPairs) {
      if (pair.activityA && pair.activityB) {
        parallelPairSet.add(`${pair.activityA}->${pair.activityB}`);
        parallelPairSet.add(`${pair.activityB}->${pair.activityA}`);
        parallelPairSet.add(`${pair.activityA}-${pair.activityB}`);
        parallelPairSet.add(`${pair.activityB}-${pair.activityA}`);
      }
    }
  }

  // Map to React Flow edges
  const flowEdges: Edge<TransitionEdgeData>[] = validEdges.map((edge) => {
    const edgeKey = `${edge.source}->${edge.target}`;
    const inVariant = isVariantActive && variantEdgePairs.has(edgeKey);
    const duration =
      durationMetric === 'mean'
        ? edge.mean_duration_seconds
        : edge.median_duration_seconds;
    const isHighlighted = isVariantActive ? inVariant : false;
    const strokeColor = getEdgeStrokeColor(
      isHighlighted,
      isTimeMode,
      edge.frequency,
      maxFrequency,
      duration,
      maxDurationSeconds
    );
    const labelT = labelTMap.get(edge.id) ?? 0.5;

    const devCount =
      deviatingMap.get(edgeKey) ??
      deviatingMap.get(`${edge.source}-${edge.target}`) ??
      deviatingMap.get(edge.id);
    const isDeviating = devCount !== undefined && devCount > 0;
    const isParallel =
      parallelPairSet.has(edgeKey) ||
      parallelPairSet.has(`${edge.source}-${edge.target}`) ||
      parallelPairSet.has(edge.id);

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'customTransition',
      zIndex: isHighlighted ? 20 : 0,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
        width: arrowheadSize,
        height: arrowheadSize,
      },
      data: {
        frequency: edge.frequency,
        maxFrequency,
        meanDurationSeconds: edge.mean_duration_seconds,
        medianDurationSeconds: edge.median_duration_seconds,
        maxDurationSeconds,
        humanMeanDuration: edge.human_mean_duration,
        humanMedianDuration: edge.human_median_duration,
        metricMode,
        durationMetric,
        isHighlighted,
        isDimmed: isVariantActive ? !inVariant : false,
        labelT,
        isDeviating,
        deviationCaseCount: devCount,
        isParallel,
      },
    };
  });

  return { nodes: flowNodes, edges: flowEdges };
}
