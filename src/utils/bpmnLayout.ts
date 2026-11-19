/**
 * BPMN Layout Engine for Reference Models.
 * Uses ELK.js to compute hierarchical (x, y) positions for Golden Variant
 * linear chains and BPMN directed graphs with gateways.
 *
 * Node dimensions:
 *   Event   : 40 × 40 px
 *   Task    : 160 × 44 px
 *   Gateway : 44 × 44 px
 *
 * Layout direction: DOWN (top → bottom Sugiyama layering).
 */

import ELK from 'elkjs/lib/elk.bundled.js';
import { MarkerType } from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';

// ---------------------------------------------------------------------------
// Node dimension constants
// ---------------------------------------------------------------------------
export const EVENT_WIDTH = 40;
export const EVENT_HEIGHT = 40;
export const TASK_WIDTH = 160;
export const TASK_HEIGHT = 44;
export const GATEWAY_WIDTH = 44;
export const GATEWAY_HEIGHT = 44;

// ---------------------------------------------------------------------------
// Public data types
// ---------------------------------------------------------------------------

export type BpmnNodeKind = 'event' | 'task' | 'gateway';
export type BpmnEventSubKind = 'start' | 'end' | 'intermediate';
export type BpmnGatewaySubKind = 'parallel' | 'exclusive' | 'inclusive';

/** Input node descriptor for the layout engine. */
export interface BpmnLayoutNode {
  id: string;
  kind: BpmnNodeKind;
  label: string;
  /** For 'event' nodes: start, end, intermediate */
  eventSubKind?: BpmnEventSubKind;
  /** For 'gateway' nodes: parallel (+), exclusive (×), inclusive (○) */
  gatewaySubKind?: BpmnGatewaySubKind;
}

/** Input edge descriptor for the layout engine. */
export interface BpmnLayoutEdge {
  id: string;
  source: string;
  target: string;
}

/** Payload attached to each layouted React Flow node. */
export interface BpmnNodeData extends Record<string, unknown> {
  label: string;
  kind: BpmnNodeKind;
  eventSubKind?: BpmnEventSubKind;
  gatewaySubKind?: BpmnGatewaySubKind;
  /** Step index badge for Golden Variant sequential chains (1-based). */
  stepIndex?: number;
  isHighlighted?: boolean;
  isDeviating?: boolean;
  isTracePath?: boolean;
}

/** Payload attached to each layouted React Flow edge. */
export interface BpmnEdgeData extends Record<string, unknown> {
  isDeviating?: boolean;
  isTracePath?: boolean;
  deviationCaseCount?: number;
}

// ---------------------------------------------------------------------------
// Internal ELK instance (singleton, shared across calls)
// ---------------------------------------------------------------------------
const elk = new ELK();

const BPMN_LAYOUT_OPTIONS: Record<string, string> = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.layered.spacing.nodeNodeBetweenLayers': '80',
  'elk.spacing.nodeNode': '56',
  'elk.spacing.componentComponent': '56',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.edgeRouting': 'SPLINES',
};

// ---------------------------------------------------------------------------
// Dimension helper
// ---------------------------------------------------------------------------
function nodeDimensions(kind: BpmnNodeKind): { width: number; height: number } {
  switch (kind) {
    case 'event':
      return { width: EVENT_WIDTH, height: EVENT_HEIGHT };
    case 'gateway':
      return { width: GATEWAY_WIDTH, height: GATEWAY_HEIGHT };
    case 'task':
    default:
      return { width: TASK_WIDTH, height: TASK_HEIGHT };
  }
}

// ---------------------------------------------------------------------------
// Main layout function
// ---------------------------------------------------------------------------

/**
 * Computes ELK hierarchical layout for a BPMN or Golden Variant graph.
 *
 * @param nodes  Input node descriptors.
 * @param edges  Input edge descriptors.
 * @param options  Optional overlays (deviating edges, trace path sets).
 * @returns React Flow `{ nodes, edges }` with fully computed (x, y) positions.
 */
export async function calculateBpmnLayout(
  nodes: BpmnLayoutNode[],
  edges: BpmnLayoutEdge[],
  options?: {
    /** Deviation edges to overlay as crimson dashed. */
    deviatingEdges?: Array<{ source: string; target: string; caseCount?: number }>;
    /** Set of node ids belonging to the selected case trace highlight. */
    traceNodeIds?: Set<string>;
    /** Set of edge ids belonging to the selected case trace highlight. */
    traceEdgeIds?: Set<string>;
  }
): Promise<{ nodes: Node<BpmnNodeData>[]; edges: Edge<BpmnEdgeData>[] }> {
  if (nodes.length === 0) {
    return { nodes: [], edges: [] };
  }

  // Filter out edges whose endpoints do not exist in the node list
  const nodeSet = new Set(nodes.map((n) => n.id));
  const validEdges = edges.filter(
    (e) => nodeSet.has(e.source) && nodeSet.has(e.target)
  );

  // Build ELK graph descriptor
  const elkGraph = {
    id: 'bpmn-root',
    layoutOptions: BPMN_LAYOUT_OPTIONS,
    children: nodes.map((node) => {
      const { width, height } = nodeDimensions(node.kind);
      return { id: node.id, width, height };
    }),
    edges: validEdges.map((edge) => ({
      id: edge.id,
      sources: [edge.source],
      targets: [edge.target],
    })),
  };

  const layoutedGraph = await elk.layout(elkGraph);

  // Extract position map
  const positionMap = new Map<string, { x: number; y: number }>();
  if (layoutedGraph.children) {
    for (const child of layoutedGraph.children) {
      if (child.id !== undefined && child.x !== undefined && child.y !== undefined) {
        positionMap.set(child.id, { x: child.x, y: child.y });
      }
    }
  }

  // Build deviation lookup (source->target key)
  const deviatingMap = new Map<string, number>();
  if (options?.deviatingEdges) {
    for (const dev of options.deviatingEdges) {
      deviatingMap.set(`${dev.source}->${dev.target}`, dev.caseCount ?? 1);
    }
  }

  const traceNodeIds = options?.traceNodeIds ?? new Set<string>();
  const traceEdgeIds = options?.traceEdgeIds ?? new Set<string>();

  // Map to React Flow nodes
  const flowNodes: Node<BpmnNodeData>[] = nodes.map((node, idx) => {
    const pos = positionMap.get(node.id) ?? { x: 0, y: 0 };
    const { width, height } = nodeDimensions(node.kind);

    // Determine React Flow node type string
    let type: string;
    switch (node.kind) {
      case 'event':
        type = 'referenceEvent';
        break;
      case 'gateway':
        type = 'referenceGateway';
        break;
      case 'task':
      default:
        type = 'referenceTask';
        break;
    }

    return {
      id: node.id,
      type,
      position: { x: pos.x, y: pos.y },
      style: { width, height },
      data: {
        label: node.label,
        kind: node.kind,
        eventSubKind: node.eventSubKind,
        gatewaySubKind: node.gatewaySubKind,
        stepIndex: node.kind === 'task' ? idx + 1 : undefined,
        isHighlighted: false,
        isDeviating: false,
        isTracePath: traceNodeIds.has(node.id),
      },
    };
  });

  // Map to React Flow edges
  const flowEdges: Edge<BpmnEdgeData>[] = validEdges.map((edge) => {
    const devKey = `${edge.source}->${edge.target}`;
    const devCount = deviatingMap.get(devKey);
    const isDeviating = devCount !== undefined && devCount > 0;
    const isTracePath = traceEdgeIds.has(edge.id);

    const strokeColor = isDeviating ? '#ef4444' : isTracePath ? '#3b82f6' : '#94a3b8';

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'referenceTransition',
      zIndex: isDeviating ? 30 : isTracePath ? 20 : 0,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
        width: 8,
        height: 8,
      },
      data: {
        isDeviating,
        isTracePath,
        deviationCaseCount: devCount,
      },
    };
  });

  return { nodes: flowNodes, edges: flowEdges };
}

// ---------------------------------------------------------------------------
// Convenience builder: Golden Variant linear chain
// ---------------------------------------------------------------------------

/**
 * Converts a Golden Variant activities array into layout input descriptors.
 * Wraps the sequence with a Start event → tasks → End event.
 */
export function buildGoldenVariantGraph(activities: string[]): {
  nodes: BpmnLayoutNode[];
  edges: BpmnLayoutEdge[];
} {
  const nodes: BpmnLayoutNode[] = [];
  const edges: BpmnLayoutEdge[] = [];

  const startId = '__gv_start__';
  const endId = '__gv_end__';

  nodes.push({ id: startId, kind: 'event', label: 'Start', eventSubKind: 'start' });

  const taskIds: string[] = activities.map((act) => `task_${act.replace(/\s+/g, '_')}`);

  for (let i = 0; i < activities.length; i++) {
    nodes.push({ id: taskIds[i], kind: 'task', label: activities[i] });
  }

  nodes.push({ id: endId, kind: 'event', label: 'End', eventSubKind: 'end' });

  // Start → first task (or directly End if no tasks)
  const chain = [startId, ...taskIds, endId];
  for (let i = 0; i < chain.length - 1; i++) {
    edges.push({
      id: `gv_edge_${i}`,
      source: chain[i],
      target: chain[i + 1],
    });
  }

  return { nodes, edges };
}
