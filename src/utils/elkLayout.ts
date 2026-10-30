/**
 * ELK.js Sugiyama Hierarchical Layout Engine for Process Mining Desktop Studio.
 * Computes layered DAG positions for DFG nodes and transitions.
 */

import ELK from 'elkjs/lib/elk.bundled.js';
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
}

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 72;

const ELK_LAYOUT_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.layered.spacing.nodeNodeBetweenLayers': '100',
  'elk.spacing.nodeNode': '60',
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
  }
): Promise<{ nodes: Node<ActivityNodeData>[]; edges: Edge<TransitionEdgeData>[] }> {
  const metricMode: MetricMode = options?.metricMode ?? 'frequency';
  const durationMetric: DurationMetric = options?.durationMetric ?? 'median';
  const selectedVariantActivities = options?.selectedVariantActivities;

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

  // Map to React Flow nodes
  const flowNodes: Node<ActivityNodeData>[] = nodes.map((node) => {
    const pos = nodePositionMap.get(node.id) ?? { x: 0, y: 0 };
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

  // Map to React Flow edges
  const flowEdges: Edge<TransitionEdgeData>[] = validEdges.map((edge) => {
    const edgeKey = `${edge.source}->${edge.target}`;
    const inVariant = isVariantActive && variantEdgePairs.has(edgeKey);

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'customTransition',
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
        isHighlighted: isVariantActive ? inVariant : false,
        isDimmed: isVariantActive ? !inVariant : false,
      },
    };
  });

  return { nodes: flowNodes, edges: flowEdges };
}
