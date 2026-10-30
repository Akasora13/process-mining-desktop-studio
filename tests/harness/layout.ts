import ELKConstructor from 'elkjs';
import type { Node, Edge } from '@xyflow/react';
import type {
  DfgNode,
  DfgEdge,
  MetricMode,
  DurationMetric,
} from '../../src/types/processMining.js';

export interface ActivityNodeData {
  label: string;
  absoluteFrequency: number;
  caseFrequency: number;
  isStart: boolean;
  isEnd: boolean;
  isHighlighted?: boolean;
  isDimmed?: boolean;
}

export interface TransitionEdgeData {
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
}

// Compute stroke width from frequency
export function calculateStrokeWidth(frequency: number, maxFrequency: number): number {
  const minWidth = 1.5;
  const maxWidth = 8.0;
  if (!maxFrequency || maxFrequency <= 0) return minWidth;
  const ratio = Math.max(0, Math.min(1, frequency / maxFrequency));
  return Number((minWidth + ratio * (maxWidth - minWidth)).toFixed(2));
}

// Compute bottleneck color based on duration ratio
export function calculateBottleneckColor(duration: number, maxDuration: number): string {
  if (!maxDuration || maxDuration <= 0 || duration <= 0) {
    return '#10b981'; // Emerald/Green (fast)
  }
  const ratio = Math.max(0, Math.min(1, duration / maxDuration));
  if (ratio < 0.33) {
    return '#10b981'; // Green
  } else if (ratio < 0.66) {
    return '#f59e0b'; // Amber
  } else {
    return '#ef4444'; // Red (bottleneck)
  }
}

export async function runElkLayout(
  nodes: DfgNode[],
  edges: DfgEdge[],
  options?: {
    metricMode?: MetricMode;
    durationMetric?: DurationMetric;
    selectedVariantActivities?: string[] | null;
  }
): Promise<{ nodes: Node<ActivityNodeData>[]; edges: Edge<TransitionEdgeData>[] }> {
  // If src/utils/elkLayout.ts exists and exports calculateElkLayout, try calling it!
  try {
    const mod = await import('../../src/utils/elkLayout.js');
    if (mod && typeof mod.calculateElkLayout === 'function') {
      return await mod.calculateElkLayout(nodes, edges, options);
    }
  } catch {}

  const metricMode = options?.metricMode ?? 'frequency';
  const durationMetric = options?.durationMetric ?? 'median';
  const highlightedActivities = new Set(options?.selectedVariantActivities || []);
  const hasHighlight = highlightedActivities.size > 0;

  if (nodes.length === 0) {
    return { nodes: [], edges: [] };
  }

  const maxFrequency = edges.length > 0 ? Math.max(...edges.map(e => e.frequency)) : 1;
  const maxDuration = edges.length > 0
    ? Math.max(...edges.map(e => durationMetric === 'mean' ? e.mean_duration_seconds : e.median_duration_seconds))
    : 1;

  // Use ELK.js
  const ELKClass = (ELKConstructor as any).default || ELKConstructor;
  const elk = new ELKClass();

  const nodeWidth = 220;
  const nodeHeight = 85;

  const elkNodes = nodes.map(n => ({
    id: n.id,
    width: nodeWidth,
    height: nodeHeight,
  }));

  const elkEdges = edges.map(e => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target],
  }));

  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '60',
      'elk.layered.spacing.nodeNodeBetweenLayers': '100',
      'elk.edgeRouting': 'SPLINES',
    },
    children: elkNodes,
    edges: elkEdges,
  };

  const layoutedGraph = await elk.layout(graph);

  const reactFlowNodes: Node<ActivityNodeData>[] = (layoutedGraph.children || []).map(child => {
    const dfgNode = nodes.find(n => n.id === child.id)!;
    const isHighlighted = hasHighlight && highlightedActivities.has(dfgNode.label);
    const isDimmed = hasHighlight && !highlightedActivities.has(dfgNode.label);

    return {
      id: child.id,
      type: 'customActivity',
      position: { x: child.x ?? 0, y: child.y ?? 0 },
      data: {
        label: dfgNode.label,
        absoluteFrequency: dfgNode.absolute_frequency,
        caseFrequency: dfgNode.case_frequency,
        isStart: dfgNode.is_start,
        isEnd: dfgNode.is_end,
        isHighlighted,
        isDimmed,
      },
    };
  });

  const reactFlowEdges: Edge<TransitionEdgeData>[] = edges.map(e => {
    const isHighlighted = hasHighlight &&
      highlightedActivities.has(e.source) &&
      highlightedActivities.has(e.target);
    const isDimmed = hasHighlight && !isHighlighted;

    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'customTransition',
      data: {
        frequency: e.frequency,
        maxFrequency,
        meanDurationSeconds: e.mean_duration_seconds,
        medianDurationSeconds: e.median_duration_seconds,
        maxDurationSeconds: maxDuration,
        humanMeanDuration: e.human_mean_duration,
        humanMedianDuration: e.human_median_duration,
        metricMode,
        durationMetric,
        isHighlighted,
        isDimmed,
      },
    };
  });

  return { nodes: reactFlowNodes, edges: reactFlowEdges };
}
