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
  /** Read-only off-baseline deviation overlay flag */
  isOffBaselineDeviation?: boolean;
  inspectedCaseId?: string;
  caseStepIndices?: number[];
  onAdoptToBaseline?: (activityName: string) => void;
  /** Strict Model Editor Save Gate validation highlight */
  isValidationError?: boolean;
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
  id?: string;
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
  /** Read-only off-baseline deviation overlay flag */
  isOffBaselineDeviation?: boolean;
  inspectedCaseId?: string;
  caseStepIndices?: number[];
  onAdoptToBaseline?: (activityName: string) => void;
  /** Strict Model Editor Save Gate validation highlight */
  isValidationError?: boolean;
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

  // Build node id -> normalized label map for label-based endpoint resolution
  const nodeLabelById = new Map<string, string>();
  for (const n of nodes) {
    nodeLabelById.set(n.id, (n.label || '').trim().toLowerCase());
  }

  // Build deviation lookup (by both exact id key and normalized label key)
  const deviatingMap = new Map<string, number>();
  const terminalDevSources = new Set<string>();
  if (options?.deviatingEdges) {
    for (const dev of options.deviatingEdges) {
      const count = dev.caseCount ?? 1;
      const srcRaw = (dev.source || '').trim();
      const tgtRaw = (dev.target || '').trim();
      if (!srcRaw) continue;
      if (!tgtRaw || tgtRaw === '(Terminal / End)') {
        terminalDevSources.add(srcRaw);
        terminalDevSources.add(srcRaw.toLowerCase());
        continue;
      }
      deviatingMap.set(`${dev.source}->${dev.target}`, count);
      deviatingMap.set(`${srcRaw.toLowerCase()}->${tgtRaw.toLowerCase()}`, count);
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
    const normLabel = nodeLabelById.get(node.id) || '';
    const isDeviatingNode = Boolean(
      node.isOffBaselineDeviation ||
      terminalDevSources.has(node.id) ||
      (normLabel && terminalDevSources.has(normLabel))
    );

    return {
      id: node.id,
      type,
      position: { x: pos.x, y: pos.y },
      style: { width, height },
      zIndex: 10,
      data: {
        label: node.label,
        kind: node.kind,
        eventSubKind: node.eventSubKind,
        gatewaySubKind: node.gatewaySubKind,
        stepIndex: node.stepIndex ?? (node.kind === 'task' ? idx + 1 : undefined),
        isHighlighted: false,
        isDeviating: isDeviatingNode,
        isTracePath: traceNodeIds.has(node.id),
        isStart,
        isEnd,
        isTemporaryCaseActivity: node.isTemporaryCaseActivity,
        isOffBaselineDeviation: node.isOffBaselineDeviation,
        inspectedCaseId: node.inspectedCaseId,
        caseStepIndices: node.caseStepIndices,
        onAdoptToBaseline: node.onAdoptToBaseline,
      },
    };
  });

  // Map to React Flow edges
  const flowEdges: Edge<BpmnEdgeData>[] = validEdges.map((edge) => {
    const isSelfLoop = edge.source === edge.target;
    const devIdKey = `${edge.source}->${edge.target}`;
    const srcLabel = nodeLabelById.get(edge.source) || '';
    const tgtLabel = nodeLabelById.get(edge.target) || '';
    const devLabelKey = `${srcLabel}->${tgtLabel}`;
    const devCount = deviatingMap.get(devIdKey) ?? deviatingMap.get(devLabelKey);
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

/**
 * Augments baseline nodes and edges with read-only off-baseline deviation nodes/edges
 * when a selected deviation references activities or transitions missing from the baseline.
 * Resolves endpoints by exact `id` or case-insensitive trimmed `label`.
 */
export function augmentDeviationOverlay(
  nodes: BpmnLayoutNode[],
  edges: BpmnLayoutEdge[],
  deviation?: { source?: string | null; target?: string | null; caseCount?: number } | null
): { nodes: BpmnLayoutNode[]; edges: BpmnLayoutEdge[] } {
  const srcRaw = deviation?.source?.trim() || '';
  if (!srcRaw || srcRaw === '(Terminal / End)') {
    return { nodes, edges };
  }

  const resolveEndpoint = (list: BpmnLayoutNode[], key: string): BpmnLayoutNode | undefined => {
    const raw = key.trim();
    const norm = raw.toLowerCase();
    return (
      list.find((n) => n.id === raw) ||
      list.find((n) => (n.label || '').trim().toLowerCase() === norm)
    );
  };

  const outNodes: BpmnLayoutNode[] = [...nodes];
  const outEdges: BpmnLayoutEdge[] = [...edges];

  let srcNode = resolveEndpoint(outNodes, srcRaw);
  let srcId = srcNode?.id;
  if (!srcId) {
    const sanitizedSrc = srcRaw.replace(/[^a-zA-Z0-9_]/g, '_');
    srcId = `__dev_src_${sanitizedSrc}`;
    srcNode = {
      id: srcId,
      kind: 'task',
      label: srcRaw,
      isOffBaselineDeviation: true,
    };
    outNodes.push(srcNode);
  }

  const tgtRaw = deviation?.target?.trim() || '';
  if (!tgtRaw || tgtRaw === '(Terminal / End)') {
    return { nodes: outNodes, edges: outEdges };
  }

  let tgtNode = resolveEndpoint(outNodes, tgtRaw);
  let tgtId = tgtNode?.id;
  if (!tgtId) {
    const sanitizedTgt = tgtRaw.replace(/[^a-zA-Z0-9_]/g, '_');
    tgtId = `__dev_target_${sanitizedTgt}`;
    tgtNode = {
      id: tgtId,
      kind: 'task',
      label: tgtRaw,
      isOffBaselineDeviation: true,
    };
    outNodes.push(tgtNode);
  }

  const edgeExists = outEdges.some((e) => e.source === srcId && e.target === tgtId);
  if (!edgeExists) {
    outEdges.push({
      id: `__dev_edge_${srcId}_${tgtId}`,
      source: srcId,
      target: tgtId,
    });
  }

  return { nodes: outNodes, edges: outEdges };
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

// ---------------------------------------------------------------------------
// Strict Model Editor Graph Validation Gate
// ---------------------------------------------------------------------------

export interface GraphValidationResult {
  isValid: boolean;
  invalidNodeIds: string[];
  disconnectedNodeIds: string[];
  errors: string[];
}

/**
 * Pure structural validation gate for ReferenceModelCanvas Model Editor.
 * Blocks empty canvases, dangling flows, isolated nodes, and disconnected components.
 */
export function validateEditableModelGraph(
  nodes: Array<{ id: string; label?: string; kind?: string; data?: { label?: string; kind?: string } }>,
  edges: Array<{ source: string; target: string }>
): GraphValidationResult {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const errors: string[] = [];
  const invalidSet = new Set<string>();
  const disconnectedSet = new Set<string>();

  if (safeNodes.length === 0) {
    errors.push('Model canvas must contain at least one activity node.');
    return { isValid: false, invalidNodeIds: [], disconnectedNodeIds: [], errors };
  }

  const getKind = (n: (typeof safeNodes)[number]): string =>
    String(n.data?.kind || n.kind || 'task');
  const getLabel = (n: (typeof safeNodes)[number]): string =>
    String(n.data?.label || n.label || n.id);

  const taskNodes = safeNodes.filter((n) => getKind(n) === 'task');
  if (taskNodes.length === 0) {
    errors.push('Model canvas must contain at least one activity node.');
    return {
      isValid: false,
      invalidNodeIds: safeNodes.map((n) => n.id),
      disconnectedNodeIds: [],
      errors,
    };
  }

  const nodeMap = new Map(safeNodes.map((n) => [n.id, n]));
  const extIn = new Map<string, number>();
  const extOut = new Map<string, number>();
  const adj = new Map<string, Set<string>>();

  for (const n of safeNodes) {
    extIn.set(n.id, 0);
    extOut.set(n.id, 0);
    adj.set(n.id, new Set());
  }

  let danglingCount = 0;
  for (const e of safeEdges) {
    if (!e || !nodeMap.has(e.source) || !nodeMap.has(e.target)) {
      danglingCount += 1;
      continue;
    }
    if (e.source !== e.target) {
      extOut.set(e.source, (extOut.get(e.source) || 0) + 1);
      extIn.set(e.target, (extIn.get(e.target) || 0) + 1);
      adj.get(e.source)!.add(e.target);
      adj.get(e.target)!.add(e.source);
    }
  }

  if (danglingCount > 0) {
    errors.push(`Graph contains ${danglingCount} sequence flow(s) referencing missing nodes.`);
  }

  // In multi-node graphs, flag completely isolated nodes (external inDegree === 0 && outDegree === 0)
  if (safeNodes.length > 1) {
    const isolatedLabels: string[] = [];
    for (const n of safeNodes) {
      if ((extIn.get(n.id) || 0) === 0 && (extOut.get(n.id) || 0) === 0) {
        invalidSet.add(n.id);
        disconnectedSet.add(n.id);
        isolatedLabels.push(`'${getLabel(n)}'`);
      }
    }
    if (isolatedLabels.length > 0) {
      errors.push(
        `Cannot save: ${isolatedLabels.length} isolated node(s) (${isolatedLabels.slice(0, 3).join(', ')}${isolatedLabels.length > 3 ? ', ...' : ''}) have no incoming or outgoing sequence flow.`
      );
    }
  }

  // Undirected connected-component check across all nodes
  const visited = new Set<string>();
  const components: string[][] = [];
  for (const n of safeNodes) {
    if (visited.has(n.id)) continue;
    const comp: string[] = [];
    const queue: string[] = [n.id];
    visited.add(n.id);
    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      comp.push(curr);
      for (const next of adj.get(curr) || []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    components.push(comp);
  }

  if (components.length > 1) {
    // Keep the largest component as primary; flag all nodes outside it
    let primaryIdx = 0;
    for (let i = 1; i < components.length; i++) {
      if (components[i].length > components[primaryIdx].length) {
        primaryIdx = i;
      }
    }
    const extraNodes: string[] = [];
    components.forEach((comp, idx) => {
      if (idx === primaryIdx) return;
      for (const id of comp) {
        invalidSet.add(id);
        disconnectedSet.add(id);
        if (!((extIn.get(id) || 0) === 0 && (extOut.get(id) || 0) === 0)) {
          extraNodes.push(`'${getLabel(nodeMap.get(id)!)}'`);
        }
      }
    });
    if (extraNodes.length > 0 || components.length > 1) {
      errors.push(
        `Graph contains ${components.length} disconnected components. Connect all activities into a single workflow.`
      );
    }
  }

  const invalidNodeIds = Array.from(invalidSet);
  const disconnectedNodeIds = Array.from(disconnectedSet);
  return {
    isValid: errors.length === 0 && invalidNodeIds.length === 0 && disconnectedNodeIds.length === 0,
    invalidNodeIds,
    disconnectedNodeIds,
    errors,
  };
}

// ---------------------------------------------------------------------------
// Local Model Editor Draft Adoption & Save Sanitization (Feature 37)
// ---------------------------------------------------------------------------

/**
 * Promotes a single temporary `CASE EXTRA` node into a baseline task node
 * inside the local Model Editor draft without creating baseline edges.
 * If a non-temporary baseline node with the same label already exists,
 * removes the redundant temporary node and remaps temporary edges to it.
 */
export function promoteTemporaryCaseNodeInDraft(
  nodes: Node<BpmnNodeData>[],
  edges: Edge<BpmnEdgeData>[],
  activityName: string
): {
  nodes: Node<BpmnNodeData>[];
  edges: Edge<BpmnEdgeData>[];
  promotedNodeId: string | null;
} {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const targetName = (activityName || '').trim();
  const targetNorm = targetName.toLowerCase();
  if (!targetName) {
    return { nodes: safeNodes, edges: safeEdges, promotedNodeId: null };
  }

  const tempNode =
    safeNodes.find(
      (n) => Boolean(n.data?.isTemporaryCaseActivity) && (n.data?.label || '').trim() === targetName
    ) ||
    safeNodes.find(
      (n) =>
        Boolean(n.data?.isTemporaryCaseActivity) &&
        (n.data?.label || '').trim().toLowerCase() === targetNorm
    );

  if (!tempNode) {
    return { nodes: safeNodes, edges: safeEdges, promotedNodeId: null };
  }

  const oldId = tempNode.id;
  const existingBaseline = safeNodes.find(
    (n) =>
      n.id !== oldId &&
      !n.data?.isTemporaryCaseActivity &&
      (n.data?.label || '').trim().toLowerCase() === targetNorm
  );

  if (existingBaseline) {
    const filteredNodes = safeNodes.filter((n) => n.id !== oldId);
    const remappedEdges = safeEdges.map((e) => {
      if (!e.data?.isTemporaryCaseEdge) return e;
      if (e.source !== oldId && e.target !== oldId) return e;
      return {
        ...e,
        source: e.source === oldId ? existingBaseline.id : e.source,
        target: e.target === oldId ? existingBaseline.id : e.target,
      };
    });
    return { nodes: filteredNodes, edges: remappedEdges, promotedNodeId: existingBaseline.id };
  }

  const sanitized = targetName.replace(/[^a-zA-Z0-9_]/g, '_') || 'activity';
  const existingIds = new Set(safeNodes.map((n) => n.id));
  const basePrefix = `task_${sanitized}`;
  let newId = `${basePrefix}_${Date.now().toString(36).slice(-4)}`;
  let counter = 1;
  while (existingIds.has(newId)) {
    newId = `${basePrefix}_${counter++}`;
  }

  const promotedNodes = safeNodes.map((n) => {
    if (n.id !== oldId) return n;
    const nextData: BpmnNodeData = {
      ...n.data,
      id: newId,
      kind: n.data.kind || 'task',
      isTemporaryCaseActivity: undefined,
      caseStepIndices: undefined,
      inspectedCaseId: undefined,
      onAdoptToBaseline: undefined,
    };
    return {
      ...n,
      id: newId,
      data: nextData,
    };
  });

  const remappedEdges = safeEdges.map((e) => {
    if (!e.data?.isTemporaryCaseEdge) return e;
    if (e.source !== oldId && e.target !== oldId) return e;
    return {
      ...e,
      source: e.source === oldId ? newId : e.source,
      target: e.target === oldId ? newId : e.target,
    };
  });

  return { nodes: promotedNodes, edges: remappedEdges, promotedNodeId: newId };
}

/**
 * Filters out all unadopted temporary `CASE EXTRA` nodes, temporary case edges,
 * and any edges referencing filtered-out nodes prior to validation and saving.
 */
export function sanitizeEditableGraphForSave(
  nodes: Node<BpmnNodeData>[],
  edges: Edge<BpmnEdgeData>[]
): {
  baselineNodes: Node<BpmnNodeData>[];
  baselineEdges: Edge<BpmnEdgeData>[];
} {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const baselineNodes = safeNodes.filter((n) => !n.data?.isTemporaryCaseActivity);
  const baselineIdSet = new Set(baselineNodes.map((n) => n.id));
  const baselineEdges = safeEdges.filter(
    (e) =>
      !e.data?.isTemporaryCaseEdge &&
      baselineIdSet.has(e.source) &&
      baselineIdSet.has(e.target)
  );
  return { baselineNodes, baselineEdges };
}
