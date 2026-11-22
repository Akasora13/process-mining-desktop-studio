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
  /** Step index badge for Golden Variant sequential chains (1-based). */
  stepIndex?: number;
  /** Optional persisted position */
  position?: { x: number; y: number };
  /** Process entry / start activity flag */
  isStart?: boolean;
  /** Process exit / end activity flag */
  isEnd?: boolean;
  /** Temporary case inspection overlay flags */
  isTemporaryCaseActivity?: boolean;
  inspectedCaseId?: string;
  caseStepIndices?: number[];
  onAdoptToBaseline?: (activityName: string) => void;
}

/** Input edge descriptor for the layout engine. */
export interface BpmnLayoutEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  /** Temporary case inspection edge flag */
  isTemporaryCaseEdge?: boolean;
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
  /** Process entry / start activity flag */
  isStart?: boolean;
  /** Process exit / end activity flag */
  isEnd?: boolean;
  /** Temporary case inspection overlay flags */
  isTemporaryCaseActivity?: boolean;
  inspectedCaseId?: string;
  caseStepIndices?: number[];
  onAdoptToBaseline?: (activityName: string) => void;
}

/** Payload attached to each layouted React Flow edge. */
export interface BpmnEdgeData extends Record<string, unknown> {
  isDeviating?: boolean;
  isTracePath?: boolean;
  deviationCaseCount?: number;
  isSelfLoop?: boolean;
  /** Temporary case inspection edge flag */
  isTemporaryCaseEdge?: boolean;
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

  // Identify Start and End events for topological inference
  const startEventIds = new Set<string>();
  const endEventIds = new Set<string>();
  for (const n of nodes) {
    if (n.kind === 'event') {
      if (n.eventSubKind === 'start' || n.id.toLowerCase().includes('start')) {
        startEventIds.add(n.id);
      }
      if (n.eventSubKind === 'end' || n.id.toLowerCase().includes('end')) {
        endEventIds.add(n.id);
      }
    }
  }

  const tasksConnectedFromStart = new Set<string>();
  const tasksConnectedToEnd = new Set<string>();
  for (const e of validEdges) {
    if (startEventIds.has(e.source)) {
      tasksConnectedFromStart.add(e.target);
    }
    if (endEventIds.has(e.target)) {
      tasksConnectedToEnd.add(e.source);
    }
  }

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

    const isStart = node.isStart ?? (node.kind === 'task' && tasksConnectedFromStart.has(node.id) ? true : undefined);
    const isEnd = node.isEnd ?? (node.kind === 'task' && tasksConnectedToEnd.has(node.id) ? true : undefined);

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
        stepIndex: node.stepIndex ?? (node.kind === 'task' ? idx + 1 : undefined),
        isHighlighted: false,
        isDeviating: false,
        isTracePath: traceNodeIds.has(node.id),
        isStart,
        isEnd,
        isTemporaryCaseActivity: node.isTemporaryCaseActivity,
        inspectedCaseId: node.inspectedCaseId,
        caseStepIndices: node.caseStepIndices,
        onAdoptToBaseline: node.onAdoptToBaseline,
      },
    };
  });

  // Map to React Flow edges
  const flowEdges: Edge<BpmnEdgeData>[] = validEdges.map((edge) => {
    const isSelfLoop = edge.source === edge.target;
    const devKey = `${edge.source}->${edge.target}`;
    const devCount = deviatingMap.get(devKey);
    const isDeviating = devCount !== undefined && devCount > 0;
    const isTracePath = traceEdgeIds.has(edge.id);
    const isTemporaryCaseEdge = Boolean(edge.isTemporaryCaseEdge);

    const strokeColor = isTemporaryCaseEdge
      ? '#f59e0b'
      : isDeviating
      ? '#ef4444'
      : isTracePath
      ? '#3b82f6'
      : '#94a3b8';

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: isSelfLoop ? (edge.sourceHandle || 'right') : edge.sourceHandle,
      targetHandle: isSelfLoop
        ? (edge.targetHandle === 'right' || !edge.targetHandle ? 'right-target' : edge.targetHandle)
        : edge.targetHandle,
      type: 'referenceTransition',
      zIndex: isTemporaryCaseEdge ? 35 : isDeviating ? 30 : isTracePath ? 20 : 0,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: strokeColor,
        width: 8,
        height: 8,
      },
      style: isTemporaryCaseEdge
        ? { stroke: '#f59e0b', strokeDasharray: '6,4', strokeWidth: 2 }
        : undefined,
      data: {
        isDeviating,
        isTracePath,
        deviationCaseCount: devCount,
        isSelfLoop,
        isTemporaryCaseEdge,
      },
    };
  });

  return { nodes: flowNodes, edges: flowEdges };
}

// ---------------------------------------------------------------------------
// Augmented Case Graph Builder (Temporary inspection overlay)
// ---------------------------------------------------------------------------

export interface AugmentedCaseGraphOptions {
  inspectedCaseId?: string;
  onAdoptToBaseline?: (activityName: string) => void;
}

/**
 * Augments the baseline BPMN layout with temporary task nodes and transition edges
 * representing the exact execution sequence of an inspected case.
 * Repeated extra activities (loops/rework) are deduplicated into a single node
 * with multi-step indices to avoid React Flow key collisions.
 */
export function buildAugmentedCaseGraph(
  baseNodes: BpmnLayoutNode[],
  baseEdges: BpmnLayoutEdge[],
  caseActivities: string[],
  optionsOrCaseId?: string | AugmentedCaseGraphOptions
): {
  nodes: BpmnLayoutNode[];
  edges: BpmnLayoutEdge[];
  extraActivities: string[];
} {
  const options: AugmentedCaseGraphOptions =
    typeof optionsOrCaseId === 'string'
      ? { inspectedCaseId: optionsOrCaseId }
      : (optionsOrCaseId ?? {});

  const baseTaskMap = new Map<string, BpmnLayoutNode>();
  for (const n of baseNodes) {
    if (n.kind === 'task') {
      baseTaskMap.set(n.label.trim().toLowerCase(), n);
    }
  }

  // Collect unique extra activities and their 1-based step occurrences
  const extraActivitySteps = new Map<string, number[]>();
  const extraActivities: string[] = [];

  caseActivities.forEach((act, idx) => {
    const norm = act.trim().toLowerCase();
    if (!baseTaskMap.has(norm)) {
      if (!extraActivitySteps.has(act)) {
        extraActivitySteps.set(act, []);
        extraActivities.push(act);
      }
      extraActivitySteps.get(act)!.push(idx + 1);
    }
  });

  const augmentedNodes: BpmnLayoutNode[] = [...baseNodes];
  const tempNodeIdMap = new Map<string, string>();

  const startNode = baseNodes.find(
    (n) => n.kind === 'event' && (n.eventSubKind === 'start' || n.id.toLowerCase().includes('start'))
  );
  const endNode = baseNodes.find(
    (n) => n.kind === 'event' && (n.eventSubKind === 'end' || n.id.toLowerCase().includes('end'))
  );

  const firstActNorm = caseActivities.length > 0 ? caseActivities[0].trim().toLowerCase() : null;
  const lastActNorm = caseActivities.length > 0 ? caseActivities[caseActivities.length - 1].trim().toLowerCase() : null;

  for (const act of extraActivities) {
    const actNorm = act.trim().toLowerCase();
    const sanitized = act.replace(/[^a-zA-Z0-9_]/g, '_');
    const caseSuffix = options.inspectedCaseId
      ? options.inspectedCaseId.replace(/[^a-zA-Z0-9_]/g, '_')
      : 'case';
    const tempId = `temp_task_${sanitized}_${caseSuffix}`;
    tempNodeIdMap.set(actNorm, tempId);

    const isStart = Boolean(startNode && actNorm === firstActNorm);
    const isEnd = Boolean(endNode && actNorm === lastActNorm);

    augmentedNodes.push({
      id: tempId,
      kind: 'task',
      label: act,
      isTemporaryCaseActivity: true,
      isStart: isStart ? true : undefined,
      isEnd: isEnd ? true : undefined,
      inspectedCaseId: options.inspectedCaseId,
      caseStepIndices: extraActivitySteps.get(act) || [],
      onAdoptToBaseline: options.onAdoptToBaseline,
    });
  }

  function resolveNodeId(act: string): string | null {
    const norm = act.trim().toLowerCase();
    const baseTask = baseTaskMap.get(norm);
    if (baseTask) return baseTask.id;
    return tempNodeIdMap.get(norm) || null;
  }

  const augmentedEdges: BpmnLayoutEdge[] = [...baseEdges];
  const existingEdgeKeys = new Set<string>();
  for (const e of baseEdges) {
    existingEdgeKeys.add(`${e.source}->${e.target}`);
  }

  if (caseActivities.length > 0 && startNode) {
    const firstId = resolveNodeId(caseActivities[0]);
    if (firstId && !existingEdgeKeys.has(`${startNode.id}->${firstId}`)) {
      augmentedEdges.push({
        id: `temp_flow_${startNode.id}_${firstId}`,
        source: startNode.id,
        target: firstId,
        isTemporaryCaseEdge: true,
      });
      existingEdgeKeys.add(`${startNode.id}->${firstId}`);
    }
  }

  for (let i = 0; i < caseActivities.length - 1; i++) {
    const srcId = resolveNodeId(caseActivities[i]);
    const tgtId = resolveNodeId(caseActivities[i + 1]);
    if (!srcId || !tgtId) continue;

    const edgeKey = `${srcId}->${tgtId}`;
    if (!existingEdgeKeys.has(edgeKey)) {
      const isSelfLoop = srcId === tgtId;
      augmentedEdges.push({
        id: `temp_flow_${srcId}_${tgtId}_step${i + 1}`,
        source: srcId,
        target: tgtId,
        sourceHandle: isSelfLoop ? 'right' : undefined,
        targetHandle: isSelfLoop ? 'right-target' : undefined,
        isTemporaryCaseEdge: true,
      });
      existingEdgeKeys.add(edgeKey);
    }
  }

  if (caseActivities.length > 0 && endNode) {
    const lastId = resolveNodeId(caseActivities[caseActivities.length - 1]);
    if (lastId && !existingEdgeKeys.has(`${lastId}->${endNode.id}`)) {
      augmentedEdges.push({
        id: `temp_flow_${lastId}_${endNode.id}`,
        source: lastId,
        target: endNode.id,
        isTemporaryCaseEdge: true,
      });
      existingEdgeKeys.add(`${lastId}->${endNode.id}`);
    }
  }

  return { nodes: augmentedNodes, edges: augmentedEdges, extraActivities };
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
    nodes.push({
      id: taskIds[i],
      kind: 'task',
      label: activities[i],
      stepIndex: i + 1,
      isStart: i === 0 ? true : undefined,
      isEnd: i === activities.length - 1 ? true : undefined,
    });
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
