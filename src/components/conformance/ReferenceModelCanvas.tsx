/**
 * ReferenceModelCanvas — Interactive React Flow canvas for BPMN / Golden Variant
 * reference models in Conformance Studio.
 *
 * Features:
 *  - Custom node types: referenceTask, referenceGateway, referenceEvent
 *  - Custom edge: referenceTransition (Bezier, outward self-loop arc, arrowhead, deviation overlay)
 *  - Left and Right handles on ReferenceTaskNode for rework loops and self-loops
 *  - Dual Granularity Popovers: NodeRulePopover (entity) and EdgeRulePopover (relational)
 *  - Anti-duplicate activity guardrail in Model Editor
 *  - Toolbar: Fit View, Zoom In, Zoom Out, Reset Layout
 *  - Theme support: 'dark' | 'light'
 *
 * INVARIANT: `hideAttribution` is never set on <ReactFlow> (attribution stays visible).
 */

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useReactFlow,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
  ConnectionMode,
} from '@xyflow/react';
import type {
  Node,
  Edge,
  NodeProps,
  EdgeProps,
  Connection,
  OnNodesChange,
  OnEdgesChange,
} from '@xyflow/react';
// React Flow styles are loaded globally in main.tsx
// import '@xyflow/react/dist/style.css';

import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  Plus,
  Link2,
  Trash2,
  Save,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';

import {
  calculateBpmnLayout,
  buildGoldenVariantGraph,
  buildAugmentedCaseGraph,
  augmentDeviationOverlay,
  validateEditableModelGraph,
  promoteTemporaryCaseNodeInDraft,
  sanitizeEditableGraphForSave,
} from '../../utils/bpmnLayout';
import type {
  BpmnLayoutNode,
  BpmnLayoutEdge,
  BpmnNodeData,
  BpmnEdgeData,
} from '../../utils/bpmnLayout';
import type { StructuralDeviationEdge, GoldenVariantReference } from '../../types/bpmn';
import type { ConformanceRule, ConformanceAuditResult } from '../../types/conformance';
import { getRuleSource } from '../../types/conformance';
import { summarizeRuleBreachTargets } from '../../utils/conformanceAnalytics';
import { formatDuration } from '../../services/tauriApi';
import { NodeRulePopover } from './NodeRulePopover';
import { EdgeRulePopover } from './EdgeRulePopover';

// ─────────────────────────────────────────────────────────────────────────────
// Architectural Note (Feature 29 / Item 15):
// Token replay playback controls (Play, Pause ⏸, Reset, Loop, Speed 1x/2x/5x)
// have been pruned from ReferenceModelCanvas in favor of forensic governance
// and zero-overhead declarative model auditing.
// ─────────────────────────────────────────────────────────────────────────────

export interface NodeRuleBadgeInfo {
  rule: ConformanceRule;
  badgeIcon: string;
  badgeLabel: string;
  violationCount: number;
  isBreached: boolean;
  actualTargets?: Array<{ target: string; count: number }>;
  actualTargetSummary?: string | null;
  tooltipText?: string;
}

/**
 * Validates connection semantics. Prevents connecting a handle to the exact same
 * handle instance, while permitting intra-node loops between different handles.
 */
export function isValidConnection(connection: Connection | Edge): boolean {
  if (connection.source === connection.target) {
    if (!connection.sourceHandle || !connection.targetHandle) {
      return true;
    }
    return connection.sourceHandle !== connection.targetHandle;
  }
  return true;
}

/**
 * Normalizes connection parameters for edges created on the canvas.
 * For self-loops (source === target), defaults to outgoing handle id="right" and
 * incoming loop return handle id="right-target" (while preserving explicitly dropped target handles).
 */
export function normalizeConnectionEdge(connection: {
  source?: string | null;
  target?: string | null;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}): {
  source: string;
  target: string;
  sourceHandle: string | undefined;
  targetHandle: string | undefined;
  isSelfLoop: boolean;
} {
  const isSelfLoop = Boolean(connection.source && connection.source === connection.target);
  const sourceHandle = isSelfLoop
    ? (connection.sourceHandle || 'right')
    : (connection.sourceHandle ?? undefined);
  const targetHandle = isSelfLoop
    ? (connection.targetHandle === 'right' || !connection.targetHandle ? 'right-target' : connection.targetHandle)
    : (connection.targetHandle ?? undefined);

  return {
    source: connection.source || '',
    target: connection.target || '',
    sourceHandle,
    targetHandle,
    isSelfLoop,
  };
}

function clsx(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom Node: referenceTask
// ─────────────────────────────────────────────────────────────────────────────

function ReferenceTaskNode({ data }: NodeProps<Node<BpmnNodeData>>) {
  const isStart = Boolean(data.isStart);
  const isEnd = Boolean(data.isEnd);
  const isDeviating = Boolean(data.isDeviating);
  const isTracePath = Boolean(data.isTracePath);
  const isEditMode = Boolean((data as any).isEditMode);
  const isTemporary = Boolean((data as any).isTemporaryCaseActivity);
  const isOffBaselineDeviation = Boolean(data.isOffBaselineDeviation);
  const isValidationError = Boolean(data.isValidationError);
  const caseStepIndices = (data as any).caseStepIndices as number[] | undefined;
  const onAdoptToBaseline = (data as any).onAdoptToBaseline as ((act: string) => void) | undefined;
  const nodeRules = ((data as any).nodeRules as NodeRuleBadgeInfo[]) || [];
  const onRuleClick = (data as any).onRuleClick as ((rule: ConformanceRule) => void) | undefined;
  const onAttachRule = (data as any).onAttachRule as ((act: string) => void) | undefined;

  const statusTitle =
    isValidationError
      ? 'Disconnected / Invalid Node'
      : isOffBaselineDeviation
      ? 'Off-Baseline Deviation Activity (Read-Only)'
      : isStart && isEnd
      ? 'Process Start & End Activity'
      : isStart
      ? 'Process Start Activity'
      : isEnd
      ? 'Process End Activity'
      : isTemporary
      ? 'Case Extra Activity'
      : isDeviating
      ? 'Deviating Activity'
      : isTracePath
      ? 'Trace Path Activity'
      : undefined;

  return (
    <div className="relative group">
      {/* Floating Start / End, Case Extra, Off-Baseline & Validation Error Badges */}
      {(isStart || isEnd || isTemporary || isOffBaselineDeviation || isValidationError) && (
        <div className="absolute -top-2.5 left-2 flex items-center gap-1 z-20 pointer-events-none">
          {isValidationError && (
            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-rose-600 text-white shadow-xs">
              Disconnected
            </span>
          )}
          {isOffBaselineDeviation && (
            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-rose-600 text-white shadow-xs">
              Off-Baseline
            </span>
          )}
          {isStart && (
            <span
              data-testid="badge-conformance-start"
              className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 shadow-xs backdrop-blur-xs"
            >
              START
            </span>
          )}
          {isEnd && (
            <span
              data-testid="badge-conformance-end"
              className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-500/40 shadow-xs backdrop-blur-xs"
            >
              END
            </span>
          )}
          {isTemporary && (
            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs">
              Case Extra{caseStepIndices && caseStepIndices.length > 0 ? `: #${caseStepIndices.join(', #')}` : ''}
            </span>
          )}
        </div>
      )}

      <div
        style={{ width: 160, height: 44 }}
        className={clsx(
          'relative flex items-center px-3 rounded-lg border select-none transition-all duration-200',
          isValidationError
            ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 ring-2 ring-rose-500/50 text-rose-800 dark:text-rose-200'
            : isOffBaselineDeviation
            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 border-dashed ring-1 ring-rose-400/40 text-rose-800 dark:text-rose-200'
            : isTemporary
            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 border-dashed ring-1 ring-amber-400/40 text-amber-800 dark:text-amber-200'
            : isDeviating
            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-1 ring-rose-400/40'
            : isTracePath
            ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 ring-1 ring-blue-400/40'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80 hover:border-blue-400 dark:hover:border-sky-500/40'
        )}
      >
        {/* Top Handle: standard sequence target */}
        <Handle
          type="target"
          position={Position.Top}
          id="top"
          isConnectable={isEditMode}
          className="!w-2.5 !h-2.5 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
        />

        {/* Left Handle: horizontal rework / loop target */}
        <Handle
          type="target"
          position={Position.Left}
          id="left"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500 hover:!bg-blue-500 transition-colors"
          style={{ top: '50%' }}
        />

        {/* Step index badge */}
        {data.stepIndex !== undefined && (
          <span
            className={clsx(
              'shrink-0 mr-2 w-5 h-5 flex items-center justify-center rounded-full text-[10px] font-bold border',
              isTemporary
                ? 'bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border-amber-400'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            )}
          >
            {data.stepIndex}
          </span>
        )}

        {/* Activity label */}
        <span
          className={clsx(
            'flex-1 text-xs font-semibold truncate tracking-tight',
            isOffBaselineDeviation
              ? 'text-rose-700 dark:text-rose-300'
              : isTemporary
              ? 'text-amber-900 dark:text-amber-200'
              : isDeviating
              ? 'text-rose-700 dark:text-rose-300'
              : isTracePath
              ? 'text-blue-800 dark:text-blue-200'
              : 'text-slate-800 dark:text-slate-100'
          )}
          title={data.label}
        >
          {data.label}
        </span>

        {/* Quick Adopt to Baseline Button for Temporary Activity (Model Editor Only) */}
        {isEditMode && isTemporary && typeof onAdoptToBaseline === 'function' && !isOffBaselineDeviation && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAdoptToBaseline(data.label);
            }}
            className="nodrag nopan relative z-30 shrink-0 ml-1 px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold shadow-xs cursor-pointer flex items-center gap-0.5 transition-colors"
            title={`Adopt "${data.label}" into baseline SOP`}
          >
            <Plus className="w-2.5 h-2.5 stroke-[3]" />
            <span>Add</span>
          </button>
        )}

        {/* Quick Add Rule Context Button (Editor Mode) */}
        {isEditMode && typeof onAttachRule === 'function' && !isOffBaselineDeviation && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAttachRule(data.label);
            }}
            className="nodrag nopan relative z-30 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-blue-500 text-white hover:bg-blue-600 transition-opacity text-[10px] cursor-pointer"
            title="Attach Rule to this Activity"
          >
            +Rule
          </button>
        )}

        {/* Status indicator pip */}
        <span
          title={statusTitle}
          className={clsx(
            'shrink-0 ml-1.5 w-1.5 h-1.5 rounded-full',
            isOffBaselineDeviation
              ? 'bg-rose-500'
              : isTemporary
              ? 'bg-amber-500'
              : isDeviating
              ? 'bg-rose-500'
              : isTracePath
              ? 'bg-blue-500'
              : 'bg-slate-300 dark:bg-slate-600'
          )}
        />

        {/* Bottom Handle: standard sequence source */}
        <Handle
          type="source"
          position={Position.Bottom}
          id="bottom"
          isConnectable={isEditMode}
          className="!w-2.5 !h-2.5 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
        />

        {/* Right Target Handle: dedicated self-loop return target */}
        <Handle
          type="target"
          position={Position.Right}
          id="right-target"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500 hover:!bg-blue-500 transition-colors"
          style={{ top: '32%' }}
          title="Loop target"
        />

        {/* Right Source Handle: outgoing rework & self-loop source */}
        <Handle
          type="source"
          position={Position.Right}
          id="right"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500 hover:!bg-blue-500 transition-colors"
          style={{ top: '68%' }}
          title="Outgoing transition / loop source"
        />
      </div>

      {/* Visual Rule Badges Container */}
      {nodeRules.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 flex flex-wrap gap-1 z-20 pointer-events-auto">
          {nodeRules.map((rb) => (
            <button
              key={rb.rule.id}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (typeof onRuleClick === 'function') {
                  onRuleClick(rb.rule);
                }
              }}
              className={clsx(
                'nodrag nopan relative z-30 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium border shadow-xs transition-colors cursor-pointer select-none',
                rb.isBreached
                  ? 'bg-rose-50 dark:bg-rose-950/80 border-rose-400 text-rose-700 dark:text-rose-300 hover:bg-rose-100 hover:border-rose-500'
                  : 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 text-blue-700 dark:text-blue-300 hover:bg-blue-100'
              )}
              title={rb.tooltipText || rb.rule.name}
            >
              <span>{rb.badgeIcon}</span>
              <span>{rb.badgeLabel}</span>
              {rb.isBreached && rb.actualTargetSummary && (
                <span className="truncate max-w-[200px] font-semibold text-rose-700 dark:text-rose-200">
                  ({rb.actualTargetSummary})
                </span>
              )}
              {rb.isBreached && (
                <span className="font-bold text-rose-600 dark:text-rose-400 ml-0.5">
                  ⚠️ {rb.violationCount}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom Node: referenceGateway  (diamond)
// ─────────────────────────────────────────────────────────────────────────────

function ReferenceGatewayNode({ data }: NodeProps<Node<BpmnNodeData>>) {
  const isEditMode = Boolean((data as any)?.isEditMode);
  const symbol =
    data.gatewaySubKind === 'parallel'
      ? '+'
      : data.gatewaySubKind === 'inclusive'
      ? '○'
      : '×';
  const colorClass =
    data.gatewaySubKind === 'parallel'
      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-600 dark:text-amber-300'
      : 'bg-violet-50 dark:violet-950/50 border-violet-400 text-violet-600 dark:text-violet-300';

  const title =
    data.gatewaySubKind === 'parallel'
      ? 'Parallel (AND) Gateway'
      : data.gatewaySubKind === 'inclusive'
      ? 'Inclusive (OR) Gateway'
      : 'Exclusive (XOR) Gateway';

  return (
    <div
      style={{ width: 44, height: 44 }}
      className="relative flex items-center justify-center select-none"
      title={title}
    >
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        isConnectable={isEditMode}
        className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        isConnectable={isEditMode}
        className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
      />

      <div
        className={clsx(
          'w-9 h-9 rotate-45 rounded border flex items-center justify-center shadow-xs transition-colors',
          colorClass
        )}
      >
        <span className="-rotate-45 font-bold text-base leading-none select-none">
          {symbol}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        isConnectable={isEditMode}
        className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        isConnectable={isEditMode}
        className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom Node: referenceEvent  (circle)
// ─────────────────────────────────────────────────────────────────────────────

function ReferenceEventNode({ data }: NodeProps<Node<BpmnNodeData>>) {
  const isEnd = data.eventSubKind === 'end';
  const isStart = data.eventSubKind === 'start';
  const isEditMode = Boolean((data as any)?.isEditMode);

  const circleCls = isStart
    ? 'border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300'
    : isEnd
    ? 'border-4 border-slate-700 dark:border-slate-300 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
    : 'border-2 border-blue-400 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300';

  return (
    <div
      style={{ width: 36, height: 36 }}
      className="relative flex items-center justify-center select-none"
      title={isStart ? 'Start Event' : isEnd ? 'End Event' : 'Intermediate Event'}
    >
      {!isStart && (
        <Handle
          type="target"
          position={Position.Top}
          id="top"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
        />
      )}
      {!isStart && (
        <Handle
          type="target"
          position={Position.Left}
          id="left"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
        />
      )}

      <div
        className={clsx(
          'w-8 h-8 rounded-full flex items-center justify-center shadow-xs transition-colors',
          circleCls
        )}
      >
        {isStart ? (
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
        ) : isEnd ? (
          <span className="w-2.5 h-2.5 rounded-full bg-slate-700 dark:bg-slate-300" />
        ) : null}
      </div>

      {!isEnd && (
        <Handle
          type="source"
          position={Position.Bottom}
          id="bottom"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
        />
      )}
      {!isEnd && (
        <Handle
          type="source"
          position={Position.Right}
          id="right"
          isConnectable={isEditMode}
          className="!w-2 !h-2 !border-2 !border-white dark:!border-slate-900 rounded-full !bg-slate-300 dark:!bg-slate-500"
        />
      )}

      {/* Clean text label underneath event circle */}
      <span className="absolute top-full mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap pointer-events-none">
        {isStart ? 'Start' : isEnd ? 'End' : 'Event'}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom Edge: referenceTransition
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Computes cubic bezier path and label coordinates for a self-loop transition.
 * When anchored to right-side handles (id="right" -> id="right-target"), renders
 * an outward cubic bezier arc on the right margin.
 * When connecting across sides or vertically, routes cleanly around card boundaries.
 */
export function calculateSelfLoopPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourcePosition?: Position,
  targetPosition?: Position
): { edgePath: string; labelX: number; labelY: number } {
  const isRightAnchored =
    (sourcePosition === Position.Right && targetPosition === Position.Right) ||
    (Math.abs(sourceX - targetX) < 10 && sourcePosition !== Position.Bottom && sourcePosition !== Position.Top);

  if (isRightAnchored) {
    // Anchored to right border handles: outward cubic bezier arc from right (68%) to right-target (32%)
    const loopOffset = 48;
    const edgePath = `M ${sourceX} ${sourceY} C ${sourceX + loopOffset} ${sourceY + 12}, ${targetX + loopOffset} ${targetY - 12}, ${targetX} ${targetY}`;
    const labelX = sourceX + loopOffset + 8;
    const labelY = (sourceY + targetY) / 2;
    return { edgePath, labelX, labelY };
  }

  // Cross-side or vertical self-loop: ensure arc clears card boundaries
  const isVertical = sourcePosition === Position.Bottom || targetPosition === Position.Top;
  const loopOffset = isVertical ? 112 : 64;
  const targetOffset = targetPosition === Position.Left ? -36 : loopOffset;

  const edgePath = `M ${sourceX} ${sourceY} C ${sourceX + loopOffset} ${sourceY + 24}, ${targetX + targetOffset} ${targetY - 24}, ${targetX} ${targetY}`;
  const labelX = sourceX + loopOffset * 0.75 + 10;
  const labelY = (sourceY + targetY) / 2;
  return { edgePath, labelX, labelY };
}

function ReferenceTransitionEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<Edge<BpmnEdgeData>>) {
  const isTemporary = Boolean(data?.isTemporaryCaseEdge);
  const isDeviating = Boolean(data?.isDeviating);
  const isTracePath = Boolean(data?.isTracePath);
  const isSelfLoop =
    source === target ||
    Boolean(data?.isSelfLoop) ||
    (Math.abs(sourceX - targetX) < 1 && Math.abs(sourceY - targetY) < 1);
  const deviationCaseCount = data?.deviationCaseCount ?? 1;

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (isSelfLoop) {
    const loop = calculateSelfLoopPath(
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition
    );
    edgePath = loop.edgePath;
    labelX = loop.labelX;
    labelY = loop.labelY;
  } else {
    [edgePath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });
  }

  const strokeColor = isTemporary
    ? '#f59e0b'
    : isDeviating
    ? '#ef4444'
    : isTracePath
    ? '#3b82f6'
    : '#94a3b8';
  const strokeDash = isTemporary ? '6 4' : isDeviating ? '6 4' : undefined;
  const strokeWidth = isTemporary || isDeviating || isTracePath ? 2 : 1.5;
  const markerId = `ref-arrow-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

  const filter = isTemporary
    ? 'drop-shadow(0 0 4px rgba(245,158,11,0.5))'
    : isDeviating
    ? 'drop-shadow(0 0 5px rgba(239,68,68,0.55))'
    : isTracePath
    ? 'drop-shadow(0 0 4px rgba(59,130,246,0.5))'
    : undefined;

  return (
    <>
      <defs>
        <marker
          id={markerId}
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

      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray: strokeDash,
          filter,
          transition: 'stroke 0.2s, stroke-width 0.2s',
        }}
        markerEnd={`url(#${markerId})`}
      />

      {/* Deviation warning badge */}
      {isDeviating && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'none',
            }}
            className="nodrag nopan"
          >
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/80 border border-rose-500 text-rose-600 dark:text-rose-300 shadow-xs whitespace-nowrap">
              ⚠️ {deviationCaseCount} case{deviationCaseCount !== 1 ? 's' : ''}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Viewport Toolbar  (Fit / Zoom In / Zoom Out / Reset Layout)
// ─────────────────────────────────────────────────────────────────────────────

interface CanvasToolbarProps {
  onFitView: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetLayout: () => void;
}

const CanvasToolbar = memo(function CanvasToolbar({
  onFitView,
  onZoomIn,
  onZoomOut,
  onResetLayout,
}: CanvasToolbarProps) {
  const btnCls =
    'flex items-center justify-center w-7 h-7 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:border-sky-500 dark:hover:text-sky-400 transition-colors cursor-pointer';

  return (
    <div className="flex flex-col gap-1">
      <button className={btnCls} onClick={onFitView} title="Fit view">
        <Maximize2 size={13} />
      </button>
      <button className={btnCls} onClick={onZoomIn} title="Zoom in">
        <ZoomIn size={13} />
      </button>
      <button className={btnCls} onClick={onZoomOut} title="Zoom out">
        <ZoomOut size={13} />
      </button>
      <button className={btnCls} onClick={onResetLayout} title="Reset layout">
        <RefreshCw size={13} />
      </button>
    </div>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Custom node / edge type maps
// ─────────────────────────────────────────────────────────────────────────────

const NODE_TYPES = {
  referenceTask: memo(ReferenceTaskNode),
  referenceGateway: memo(ReferenceGatewayNode),
  referenceEvent: memo(ReferenceEventNode),
};

const EDGE_TYPES = {
  referenceTransition: memo(ReferenceTransitionEdge),
};

// ─────────────────────────────────────────────────────────────────────────────
// Inner canvas  (requires ReactFlowProvider context)
// ─────────────────────────────────────────────────────────────────────────────

interface InnerCanvasProps {
  nodes: Node<BpmnNodeData>[];
  edges: Edge<BpmnEdgeData>[];
  theme: 'dark' | 'light';
  isEditMode?: boolean;
  allActivities?: string[];
  rules?: ConformanceRule[];
  auditResult?: ConformanceAuditResult | null;
  onSaveRule?: (rule: ConformanceRule) => void;
  onDeleteRule?: (ruleId: string) => void;
  onIntegrateToBaseline?: (source: string, target: string) => void;
  onResetLayout: () => void;
  onAddActivity?: (act: string) => void;
  onConnectSequence?: (src: string, tgt: string) => void;
  onDeleteSelected?: () => void;
  onSaveAndReAudit?: () => void;
  onConnect?: (connection: Connection) => void;
  onNodesChange?: OnNodesChange<Node<BpmnNodeData>>;
  onEdgesChange?: OnEdgesChange<Edge<BpmnEdgeData>>;
  onSwitchToEditor?: () => void;
  validationErrors?: string[];
  hasUnsavedChanges?: boolean;
  onDiscardChanges?: () => void;
  /** Feature 33 Case Inspection Overlay */
  inspectedCaseId?: string | null;
  inspectedCaseActivities?: string[] | null;
  inspectedCaseViolationsCount?: number;
  onExitInspection?: () => void;
  onOpenTraceModal?: () => void;
  /** In-canvas auto-focus targets */
  selectedDeviation?: StructuralDeviationEdge | null;
  selectedCaseTrace?: string[] | null;
  /** Optional responsive top-left HUD content (e.g. KPI strip) */
  topLeftHud?: React.ReactNode;
}

function InnerCanvas({
  nodes,
  edges,
  theme,
  isEditMode = false,
  allActivities = [],
  rules = [],
  auditResult = null,
  onSaveRule,
  onDeleteRule,
  onIntegrateToBaseline,
  onResetLayout,
  onAddActivity,
  onConnectSequence,
  onDeleteSelected,
  onSaveAndReAudit,
  onConnect,
  onNodesChange,
  onEdgesChange,
  onSwitchToEditor,
  validationErrors = [],
  hasUnsavedChanges = false,
  onDiscardChanges,
  inspectedCaseId,
  inspectedCaseActivities,
  inspectedCaseViolationsCount,
  onExitInspection,
  onOpenTraceModal,
  selectedDeviation,
  selectedCaseTrace,
  topLeftHud,
}: InnerCanvasProps) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const [isAddNodeOpen, setIsAddNodeOpen] = useState(false);
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [connectSource, setConnectSource] = useState('');
  const [connectTarget, setConnectTarget] = useState('');
  const lastFocusedKeyRef = useRef<string>('');

  useEffect(() => {
    if (nodes.length === 0) return;

    let focusKey = '';
    const targetKeys: string[] = [];

    if (selectedDeviation?.source) {
      const src = selectedDeviation.source.trim();
      const tgt = selectedDeviation.target?.trim() || '';
      focusKey = `dev:${src}->${tgt}`;
      if (src && src !== '(Terminal / End)') targetKeys.push(src);
      if (tgt && tgt !== '(Terminal / End)') targetKeys.push(tgt);
    } else if (selectedCaseTrace && selectedCaseTrace.length > 0) {
      focusKey = `trace:${selectedCaseTrace.join('|')}`;
      for (const item of selectedCaseTrace) {
        const trimmed = item.trim();
        if (trimmed && trimmed !== '(Terminal / End)') targetKeys.push(trimmed);
      }
    }

    if (!focusKey) {
      lastFocusedKeyRef.current = '';
      return;
    }

    if (lastFocusedKeyRef.current === focusKey) return;

    const matchesKey = (key: string) => {
      const norm = key.toLowerCase();
      return nodes.some(
        (n) => n.id === key || (n.data?.label && n.data.label.trim().toLowerCase() === norm)
      );
    };

    if (!isEditMode && selectedDeviation && targetKeys.length > 0 && !targetKeys.every(matchesKey)) {
      return;
    }

    const normTargets = new Set(targetKeys.map((k) => k.toLowerCase()));
    const matchedNodes = nodes.filter(
      (n) =>
        targetKeys.includes(n.id) ||
        (n.data?.label && normTargets.has(n.data.label.trim().toLowerCase()))
    );

    if (matchedNodes.length === 0) return;

    lastFocusedKeyRef.current = focusKey;
    const rafId = requestAnimationFrame(() => {
      void fitView({
        nodes: matchedNodes.map((n) => ({ id: n.id })),
        padding: 0.45,
        duration: 350,
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [nodes, isEditMode, selectedDeviation, selectedCaseTrace, fitView]);

  // Dual Granularity Popover State
  const [activeNodePopover, setActiveNodePopover] = useState<{
    node: Node<BpmnNodeData>;
    anchor: { x: number; y: number };
  } | null>(null);

  const [activeEdgePopover, setActiveEdgePopover] = useState<{
    edge: Edge<BpmnEdgeData>;
    anchor: { x: number; y: number };
  } | null>(null);

  const handleFitView = useCallback(() => fitView({ duration: 300 }), [fitView]);
  const handleZoomIn = useCallback(() => zoomIn({ duration: 200 }), [zoomIn]);
  const handleZoomOut = useCallback(() => zoomOut({ duration: 200 }), [zoomOut]);

  // Anti-duplicate activity filter: activities not yet present in existing canvas task nodes
  const existingActivityLabels = useMemo(() => {
    const set = new Set<string>();
    for (const n of nodes) {
      if (n.data?.label) {
        set.add(n.data.label.trim().toLowerCase());
      }
    }
    return set;
  }, [nodes]);

  const selectableActivities = useMemo(() => {
    return allActivities.filter(
      (act) => !existingActivityLabels.has(act.trim().toLowerCase())
    );
  }, [allActivities, existingActivityLabels]);

  const isValidConnectionProp = useCallback((connection: Connection | Edge) => {
    return isValidConnection(connection);
  }, []);

  return (
    <div className="relative w-full h-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={isEditMode ? onConnect : undefined}
        connectionMode={ConnectionMode.Loose}
        isValidConnection={isValidConnectionProp}
        nodesConnectable={isEditMode ?? true}
        elementsSelectable={true}
        deleteKeyCode={isEditMode ? ['Backspace', 'Delete'] : null}
        onNodeClick={(e, node) => {
          if (node.type === 'referenceTask') {
            setActiveNodePopover({ node, anchor: { x: e.clientX, y: e.clientY } });
            setActiveEdgePopover(null);
          }
        }}
        onEdgeClick={(e, edge) => {
          setActiveEdgePopover({ edge, anchor: { x: e.clientX, y: e.clientY } });
          setActiveNodePopover(null);
        }}
        onPaneClick={() => {
          setActiveNodePopover(null);
          setActiveEdgePopover(null);
        }}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.25, duration: 400 }}
        minZoom={0.15}
        maxZoom={2.5}
        elevateNodesOnSelect={true}
        colorMode={theme === 'dark' ? 'dark' : 'light'}
        proOptions={{ hideAttribution: false }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1}
          color={theme === 'dark' ? '#334155' : '#e2e8f0'}
        />
        {/* Keep React Flow's native Controls visible for accessibility */}
        <Controls showInteractive={false} />
      </ReactFlow>

      {/* Empty Canvas Prompt in Editor Mode */}
      {isEditMode && nodes.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-30">
          <div
            className={clsx(
              'pointer-events-auto flex flex-col items-center text-center p-6 rounded-3xl border shadow-xl max-w-sm backdrop-blur-md transition-all',
              theme === 'dark'
                ? 'bg-slate-900/90 border-slate-800 text-slate-100'
                : 'bg-white/95 border-slate-200 text-slate-900 shadow-slate-200/50'
            )}
          >
            <button
              type="button"
              onClick={() => setIsAddNodeOpen(true)}
              className="w-14 h-14 rounded-2xl bg-blue-500/10 hover:bg-blue-500/20 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 border border-blue-500/30 hover:border-blue-500/50 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-3 shadow-sm transition-all cursor-pointer group hover:scale-105"
              title="Add Activity"
            >
              <Plus className="w-7 h-7 stroke-[2.5] group-hover:scale-110 transition-transform" />
            </button>
            <h4 className="text-sm font-bold">Model Canvas is Empty</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Start assembling your reference process diagram by adding your first activity.
            </p>
            <button
              type="button"
              onClick={() => setIsAddNodeOpen(true)}
              className="mt-4 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Activity
            </button>
          </div>
        </div>
      )}

      {/* Validation Error Banner (Strict Save Gate) */}
      {isEditMode && validationErrors.length > 0 && (
        <div className="absolute bottom-20 left-4 right-4 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-lg w-full px-3.5 py-2.5 rounded-xl bg-rose-50/95 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 shadow-xl backdrop-blur-md flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <div className="font-bold">Model Validation Failed — Cannot Save &amp; Re-Audit</div>
              {validationErrors.map((err, idx) => (
                <div key={idx} className="text-[11px] leading-snug opacity-90">
                  {err}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Editor Floating Toolbar — bottom-center dock */}
      {isEditMode && (
        <div className="absolute bottom-6 left-4 right-4 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-2xl transition-all max-w-full">
            {/* Add Activity Button & Popover (Opens Upward) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsAddNodeOpen(!isAddNodeOpen)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Activity
              </button>
              {isAddNodeOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-64 max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <div className="p-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Available Activities
                  </div>
                  {selectableActivities.length === 0 ? (
                    <p className="px-2.5 py-3 text-xs italic text-slate-400 text-center">
                      All activities already placed in model
                    </p>
                  ) : (
                    selectableActivities.map((act) => (
                      <button
                        key={act}
                        type="button"
                        onClick={() => {
                          if (onAddActivity) onAddActivity(act);
                          setIsAddNodeOpen(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 truncate transition-colors cursor-pointer"
                      >
                        {act}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Connect Transition (Opens Upward) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsConnectOpen(!isConnectOpen)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-indigo-500" />
                Connect Sequence
              </button>
              {isConnectOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 z-50 space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Connect Sequence Transition
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 block mb-0.5">Source Node</label>
                    <select
                      value={connectSource}
                      onChange={(e) => setConnectSource(e.target.value)}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      <option value="">Select source...</option>
                      {nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.data.label || n.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 block mb-0.5">Target Node</label>
                    <select
                      value={connectTarget}
                      onChange={(e) => setConnectTarget(e.target.value)}
                      className="w-full px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                    >
                      <option value="">Select target...</option>
                      {nodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.data.label || n.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={!connectSource || !connectTarget}
                    onClick={() => {
                      if (onConnectSequence) onConnectSequence(connectSource, connectTarget);
                      setIsConnectOpen(false);
                      setConnectSource('');
                      setConnectTarget('');
                    }}
                    className="w-full py-1 text-xs font-bold rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
                  >
                    Create Edge
                  </button>
                </div>
              )}
            </div>

            {/* Delete Element */}
            <button
              type="button"
              onClick={onDeleteSelected}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Selected
            </button>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 my-auto" />

            {hasUnsavedChanges && onDiscardChanges && (
              <button
                type="button"
                onClick={onDiscardChanges}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors cursor-pointer"
                title="Discard unsaved model edits"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Discard
              </button>
            )}

            {/* Save & Re-Audit */}
            <button
              type="button"
              onClick={onSaveAndReAudit}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              Save & Re-Audit
            </button>
          </div>
        </div>
      )}

      {/* Responsive Top HUD — KPI Strip + Case Inspection Pill */}
      {(topLeftHud || inspectedCaseId) && (
        <div className="absolute top-4 left-4 right-14 z-40 pointer-events-none flex flex-wrap items-start justify-between gap-2.5">
          {topLeftHud ? <div className="pointer-events-auto max-w-full">{topLeftHud}</div> : <div />}

          {inspectedCaseId && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 sm:gap-3 px-3.5 py-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-amber-400 dark:border-amber-600 shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200 max-w-full">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  🔍 Inspecting Case: <span className="font-mono text-amber-600 dark:text-amber-400">{inspectedCaseId}</span>
                </span>
                {inspectedCaseActivities && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap hidden sm:inline">
                    • {inspectedCaseActivities.length} steps
                  </span>
                )}
                {typeof inspectedCaseViolationsCount === 'number' && inspectedCaseViolationsCount > 0 && (
                  <span className="text-[11px] text-rose-500 font-semibold whitespace-nowrap">
                    • {inspectedCaseViolationsCount} violation{inspectedCaseViolationsCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />
              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenTraceModal && (
                  <button
                    type="button"
                    onClick={onOpenTraceModal}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer transition-colors whitespace-nowrap"
                    title="View full trace details in modal"
                  >
                    View Trace Details
                  </button>
                )}
                {onExitInspection && (
                  <button
                    type="button"
                    onClick={onExitInspection}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer transition-colors whitespace-nowrap"
                    title="Exit case inspection overlay"
                  >
                    ✕ Exit Inspection
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Viewport Toolbar — top-right */}
      <div className="absolute top-4 right-4 z-40">
        <CanvasToolbar
          onFitView={handleFitView}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetLayout={onResetLayout}
        />
      </div>

      {/* Dual Granularity Contextual Popovers */}
      {activeNodePopover && (
        <NodeRulePopover
          node={activeNodePopover.node}
          anchor={activeNodePopover.anchor}
          rules={rules}
          auditResult={auditResult}
          onClose={() => setActiveNodePopover(null)}
          onSaveRule={isEditMode ? onSaveRule : undefined}
          onDeleteRule={isEditMode ? onDeleteRule : undefined}
          readOnly={!isEditMode}
          onSwitchToEditor={onSwitchToEditor}
          theme={theme}
        />
      )}

      {activeEdgePopover && (
        <EdgeRulePopover
          edge={activeEdgePopover.edge}
          anchor={activeEdgePopover.anchor}
          rules={rules}
          auditResult={auditResult}
          onClose={() => setActiveEdgePopover(null)}
          onSaveRule={isEditMode ? onSaveRule : undefined}
          onDeleteRule={isEditMode ? onDeleteRule : undefined}
          onIntegrateToBaseline={isEditMode ? onIntegrateToBaseline : undefined}
          readOnly={!isEditMode}
          onSwitchToEditor={onSwitchToEditor}
          theme={theme}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Public component props
// ─────────────────────────────────────────────────────────────────────────────

export interface ReferenceModelCanvasProps {
  /** Golden Variant reference model — builds a linear chain. */
  goldenVariant?: GoldenVariantReference | null;
  /** Raw BPMN layout nodes/edges (from bpmnService parser). */
  bpmnNodes?: BpmnLayoutNode[];
  bpmnEdges?: BpmnLayoutEdge[];
  /** Deviation edges to highlight (crimson dashed overlay). */
  selectedDeviation?: StructuralDeviationEdge | null;
  /** Case trace node IDs to highlight (blue path). */
  selectedCaseTrace?: string[] | null;
  /** Theme toggle. */
  theme?: 'dark' | 'light';
  /** Feature 28 & Item 15 additions */
  isEditMode?: boolean;
  onSaveModel?: (nodes: BpmnLayoutNode[], edges: BpmnLayoutEdge[]) => void;
  rules?: ConformanceRule[];
  auditResult?: ConformanceAuditResult | null;
  onNodeRuleClick?: (rule: ConformanceRule) => void;
  onAttachRuleToNode?: (activityName: string) => void;
  onSaveRule?: (rule: ConformanceRule) => void;
  onDeleteRule?: (ruleId: string) => void;
  onIntegrateToBaseline?: (source: string, target: string) => void;
  allActivities?: string[];
  onOpenOnboarding?: () => void;
  onSwitchToEditor?: () => void;
  /** Feature 33 Case Inspection Overlay */
  inspectedCaseId?: string | null;
  inspectedCaseActivities?: string[] | null;
  inspectedCaseViolationsCount?: number;
  onExitInspection?: () => void;
  onAdoptActivityToBaseline?: (activityName: string) => void;
  onOpenTraceModal?: () => void;
  /** Feature 36 Strict Model Editor Segregation & Dirty Draft Protection */
  onDirtyChange?: (dirty: boolean) => void;
  discardDraftSignal?: number;
  saveDraftSignal?: number;
  /** Optional responsive top-left HUD content (e.g. KPI strip) */
  topLeftHud?: React.ReactNode;
  /** Invoked when Save & Re-Audit validation blocks saving */
  onSaveValidationFailed?: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// ReferenceModelCanvas  (outer: owns layout state)
// ─────────────────────────────────────────────────────────────────────────────

export const ReferenceModelCanvas: React.FC<ReferenceModelCanvasProps> = ({
  goldenVariant,
  bpmnNodes,
  bpmnEdges,
  selectedDeviation,
  selectedCaseTrace,
  theme = 'light',
  isEditMode = false,
  onSaveModel,
  rules = [],
  auditResult = null,
  onNodeRuleClick,
  onAttachRuleToNode,
  onSaveRule,
  onDeleteRule,
  onIntegrateToBaseline,
  allActivities = [],
  onOpenOnboarding,
  onSwitchToEditor,
  inspectedCaseId,
  inspectedCaseActivities,
  inspectedCaseViolationsCount,
  onExitInspection,
  onAdoptActivityToBaseline,
  onOpenTraceModal,
  onDirtyChange,
  discardDraftSignal,
  saveDraftSignal,
  topLeftHud,
  onSaveValidationFailed,
}) => {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<BpmnNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<BpmnEdgeData>>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const isDirtyRef = useRef(false);
  const nodesRef = useRef<Node<BpmnNodeData>[]>(nodes);
  const edgesRef = useRef<Edge<BpmnEdgeData>[]>(edges);
  const inspectedCaseKey = inspectedCaseId
    ? `${inspectedCaseId}::${(inspectedCaseActivities || []).join('|')}`
    : '';
  const prevInspectedCaseKeyRef = useRef<string>(inspectedCaseKey);
  const lastDiscardSignalRef = useRef<number | undefined>(discardDraftSignal);
  const lastSaveSignalRef = useRef<number | undefined>(saveDraftSignal);

  useEffect(() => {
    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [nodes, edges]);

  const markDirty = useCallback(
    (dirty: boolean) => {
      isDirtyRef.current = dirty;
      setHasUnsavedChanges(dirty);
      onDirtyChange?.(dirty);
    },
    [onDirtyChange]
  );

  const clearValidationErrors = useCallback(() => {
    setValidationErrors((prev) => (prev.length > 0 ? [] : prev));
    setNodes((nds) =>
      nds.some((n) => n.data?.isValidationError)
        ? nds.map((n) =>
            n.data?.isValidationError ? { ...n, data: { ...n.data, isValidationError: false } } : n
          )
        : nds
    );
  }, [setNodes]);

  // ── Layout computation ──────────────────────────────────────────────────────

  const computeLayout = useCallback(async () => {
    if (isEditMode && isDirtyRef.current) {
      if (prevInspectedCaseKeyRef.current === inspectedCaseKey) {
        return;
      }
      prevInspectedCaseKeyRef.current = inspectedCaseKey;

      // Re-synthesize only the temporary case overlay onto the current dirty draft,
      // preserving all unsaved baseline nodes, edges, positions, and selections.
      const { baselineNodes, baselineEdges } = sanitizeEditableGraphForSave(
        nodesRef.current,
        edgesRef.current
      );
      const preservedById = new Map(
        baselineNodes.map((n) => [
          n.id,
          {
            position: n.position,
            selected: n.selected,
            isValidationError: n.data?.isValidationError,
          },
        ])
      );

      let draftNodes: BpmnLayoutNode[] = baselineNodes.map((n) => ({
        id: n.id,
        label: n.data.label,
        kind: n.data.kind || 'task',
        eventSubKind: n.data.eventSubKind,
        gatewaySubKind: n.data.gatewaySubKind,
        stepIndex: n.data.stepIndex,
        position: { x: n.position.x, y: n.position.y },
        isStart: n.data.isStart,
        isEnd: n.data.isEnd,
        isValidationError: n.data.isValidationError,
      }));
      let draftEdges: BpmnLayoutEdge[] = baselineEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? undefined,
        targetHandle: e.targetHandle ?? undefined,
      }));

      if (inspectedCaseId && inspectedCaseActivities && inspectedCaseActivities.length > 0) {
        const augmented = buildAugmentedCaseGraph(
          draftNodes,
          draftEdges,
          inspectedCaseActivities,
          {
            inspectedCaseId,
            onAdoptToBaseline: onAdoptActivityToBaseline,
          }
        );
        draftNodes = augmented.nodes;
        draftEdges = augmented.edges;
      }

      try {
        const { nodes: n, edges: e } = await calculateBpmnLayout(draftNodes, draftEdges);
        const mergedNodes = n.map((node) => {
          const preserved = preservedById.get(node.id);
          if (!preserved) return node;
          return {
            ...node,
            position: preserved.position,
            selected: preserved.selected,
            data: {
              ...node.data,
              isValidationError: preserved.isValidationError,
            },
          };
        });
        nodesRef.current = mergedNodes;
        edgesRef.current = e;
        setNodes(mergedNodes);
        setEdges(e);
      } catch (err) {
        console.error('[ReferenceModelCanvas] Dirty draft overlay layout error:', err);
      }
      return;
    }
    prevInspectedCaseKeyRef.current = inspectedCaseKey;

    let layoutNodes: BpmnLayoutNode[];
    let layoutEdges: BpmnLayoutEdge[];

    if (goldenVariant && goldenVariant.activities.length > 0) {
      const graph = buildGoldenVariantGraph(goldenVariant.activities);
      layoutNodes = graph.nodes;
      layoutEdges = graph.edges;
    } else if (bpmnNodes && bpmnEdges) {
      layoutNodes = bpmnNodes;
      layoutEdges = bpmnEdges;
    } else {
      nodesRef.current = [];
      edgesRef.current = [];
      setNodes([]);
      setEdges([]);
      return;
    }

    // Build deviation and trace sets
    const deviatingEdges = selectedDeviation
      ? [
          {
            source: selectedDeviation.source,
            target: selectedDeviation.target,
            caseCount: selectedDeviation.caseCount,
          },
        ]
      : undefined;

    // Feature 33: Augment graph if case inspection overlay is active
    if (inspectedCaseId && inspectedCaseActivities && inspectedCaseActivities.length > 0) {
      const augmented = buildAugmentedCaseGraph(
        layoutNodes,
        layoutEdges,
        inspectedCaseActivities,
        {
          inspectedCaseId,
          onAdoptToBaseline: isEditMode ? onAdoptActivityToBaseline : undefined,
        }
      );
      layoutNodes = augmented.nodes;
      layoutEdges = augmented.edges;
    }

    // Augment read-only off-baseline deviation node/edge when investigating a missing activity
    if (!isEditMode && selectedDeviation) {
      const devOverlay = augmentDeviationOverlay(layoutNodes, layoutEdges, selectedDeviation);
      layoutNodes = devOverlay.nodes;
      layoutEdges = devOverlay.edges;
    }

    // Derive trace node ids from activities list (best-effort id match)
    const traceNodeIds = new Set<string>();
    if (selectedCaseTrace && selectedCaseTrace.length > 0) {
      for (const act of selectedCaseTrace) {
        traceNodeIds.add(`task_${act.replace(/\s+/g, '_')}`);
        // Also add verbatim id in case bpmnNodes use original ids
        traceNodeIds.add(act);
      }
    }

    try {
      const { nodes: n, edges: e } = await calculateBpmnLayout(
        layoutNodes,
        layoutEdges,
        { deviatingEdges, traceNodeIds }
      );
      nodesRef.current = n;
      edgesRef.current = e;
      setNodes(n);
      setEdges(e);
    } catch (err) {
      console.error('[ReferenceModelCanvas] Layout error:', err);
    }
  }, [
    isEditMode,
    goldenVariant,
    bpmnNodes,
    bpmnEdges,
    selectedDeviation,
    selectedCaseTrace,
    inspectedCaseId,
    inspectedCaseActivities,
    inspectedCaseKey,
    onAdoptActivityToBaseline,
    setNodes,
    setEdges,
  ]);

  useEffect(() => {
    if (!isEditMode && isDirtyRef.current) {
      markDirty(false);
      setValidationErrors([]);
    }
    void computeLayout();
  }, [isEditMode, computeLayout, markDirty]);

  const handleNodesChange: OnNodesChange<Node<BpmnNodeData>> = useCallback(
    (changes) => {
      onNodesChange(changes);
      if (
        isEditMode &&
        changes.some((c) => c.type === 'remove' || c.type === 'add' || (c.type === 'position' && c.dragging))
      ) {
        markDirty(true);
        clearValidationErrors();
      }
    },
    [isEditMode, onNodesChange, markDirty, clearValidationErrors]
  );

  const handleEdgesChange: OnEdgesChange<Edge<BpmnEdgeData>> = useCallback(
    (changes) => {
      onEdgesChange(changes);
      if (isEditMode && changes.some((c) => c.type === 'remove' || c.type === 'add')) {
        markDirty(true);
        clearValidationErrors();
      }
    },
    [isEditMode, onEdgesChange, markDirty, clearValidationErrors]
  );

  const handleAdoptTemporaryNode = useCallback(
    (activityName: string) => {
      if (!isEditMode) return;
      const result = promoteTemporaryCaseNodeInDraft(
        nodesRef.current,
        edgesRef.current,
        activityName
      );
      if (!result.promotedNodeId) return;
      nodesRef.current = result.nodes;
      edgesRef.current = result.edges;
      setNodes(result.nodes);
      setEdges(result.edges);
      markDirty(true);
      clearValidationErrors();
    },
    [isEditMode, setNodes, setEdges, markDirty, clearValidationErrors]
  );

  // Enrich nodes with rules & callbacks
  const enrichedNodes = useMemo(() => {
    return nodes.map((node) => {
      const actName = node.data.label;
      const matchingRules = (rules || []).filter(
        (r) => getRuleSource(r).trim().toLowerCase() === actName.trim().toLowerCase()
      );

      const nodeRules: NodeRuleBadgeInfo[] = matchingRules.map((r) => {
        let badgeIcon = '📋';
        let badgeLabel = r.name;
        if (r.ruleType === 'max_repetitions' || r.ruleType === 'max_activity_occurrences') {
          badgeIcon = '🔁';
          badgeLabel = `Max ${r.maxOccurrences || 1}x`;
        } else if (r.ruleType === 'sla_max_duration') {
          badgeIcon = '⏱️';
          badgeLabel = `SLA ≤ ${r.maxDurationSeconds ? formatDuration(r.maxDurationSeconds) : 'Th'}`;
        } else if (r.ruleType === 'mandatory') {
          badgeIcon = '✓';
          badgeLabel = 'Mandatory';
        } else if (r.ruleType === 'forbidden') {
          badgeIcon = '🚫';
          badgeLabel = 'Forbidden';
        } else if (r.ruleType === 'directly_follows') {
          badgeIcon = '→';
          badgeLabel = `Must Next: ${r.targetActivity || r.activityB || ''}`;
        } else if (r.ruleType === 'eventually_follows') {
          badgeIcon = '┄▶';
          badgeLabel = `Before: ${r.targetActivity || r.activityB || ''}`;
        }

        const rRes =
          auditResult?.ruleResults?.find((res) => res.ruleId === r.id) ??
          auditResult?.ruleEvaluations?.find((res) => res.ruleId === r.id);
        const breachSummary = summarizeRuleBreachTargets(r, auditResult);
        const violationCount = rRes?.violationCount ?? breachSummary.totalViolations ?? 0;
        const isBreached = violationCount > 0;

        return {
          rule: r,
          badgeIcon,
          badgeLabel,
          violationCount,
          isBreached,
          actualTargets: isBreached ? breachSummary.actualTargets : [],
          actualTargetSummary: isBreached ? breachSummary.primaryTargetLabel : null,
          tooltipText: (isBreached && breachSummary.tooltipDetails) || r.name,
        };
      });

      return {
        ...node,
        data: {
          ...node.data,
          isEditMode,
          nodeRules,
          onRuleClick: onNodeRuleClick,
          onAttachRule: isEditMode ? onAttachRuleToNode : undefined,
          onAdoptToBaseline:
            isEditMode &&
            (typeof onAdoptActivityToBaseline === 'function' ||
              typeof (node.data as any).onAdoptToBaseline === 'function')
              ? handleAdoptTemporaryNode
              : undefined,
        },
      };
    });
  }, [nodes, rules, auditResult, isEditMode, onNodeRuleClick, onAttachRuleToNode, onAdoptActivityToBaseline, handleAdoptTemporaryNode]);

  // Model Editor Actions
  const onConnect = useCallback(
    (connection: Connection) => {
      if (!isEditMode || !connection.source || !connection.target) return;
      const { sourceHandle, targetHandle, isSelfLoop } = normalizeConnectionEdge(connection);

      const newEdge: Edge<BpmnEdgeData> = {
        id: `flow_${connection.source}_${connection.target}_${Date.now()}`,
        source: connection.source,
        target: connection.target,
        sourceHandle,
        targetHandle,
        type: 'referenceTransition',
        data: {
          isDeviating: false,
          isTracePath: false,
          isSelfLoop,
        },
      };
      setEdges((eds) => [...eds, newEdge]);
      markDirty(true);
      clearValidationErrors();
    },
    [isEditMode, setEdges, markDirty, clearValidationErrors]
  );

  const handleAddActivity = useCallback(
    (act: string) => {
      if (!isEditMode) return;
      const sanitized = act.replace(/[^a-zA-Z0-9_]/g, '_');
      // Anti-duplicate activity guardrail
      if (
        nodes.some(
          (n) => n.data?.label?.trim().toLowerCase() === act.trim().toLowerCase()
        )
      ) {
        return;
      }

      const id = `task_${sanitized}_${Date.now().toString(36).slice(2, 6)}`;
      const maxY = nodes.reduce((max, n) => Math.max(max, n.position.y), 0);
      const newNode: Node<BpmnNodeData> = {
        id,
        type: 'referenceTask',
        position: { x: 200, y: maxY + 100 },
        data: {
          id,
          kind: 'task',
          label: act,
        },
      };
      setNodes((nds) => [...nds, newNode]);
      markDirty(true);
      clearValidationErrors();
    },
    [isEditMode, nodes, setNodes, markDirty, clearValidationErrors]
  );

  const handleConnectSequence = useCallback(
    (src: string, tgt: string) => {
      if (!isEditMode || !src || !tgt) return;
      const isSelfLoop = src === tgt;
      const newEdge: Edge<BpmnEdgeData> = {
        id: `flow_${src}_${tgt}_${Date.now()}`,
        source: src,
        target: tgt,
        sourceHandle: isSelfLoop ? 'right' : undefined,
        targetHandle: isSelfLoop ? 'right-target' : undefined,
        type: 'referenceTransition',
        data: {
          isDeviating: false,
          isTracePath: false,
          isSelfLoop,
        },
      };
      setEdges((eds) => [...eds, newEdge]);
      markDirty(true);
      clearValidationErrors();
    },
    [isEditMode, setEdges, markDirty, clearValidationErrors]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!isEditMode) return;
    setNodes((nds) => nds.filter((n) => !n.selected));
    setEdges((eds) => eds.filter((e) => !e.selected));
    markDirty(true);
    clearValidationErrors();
  }, [isEditMode, setNodes, setEdges, markDirty, clearValidationErrors]);

  const handleSaveAndReAudit = useCallback(() => {
    if (!isEditMode) return;
    const { baselineNodes, baselineEdges } = sanitizeEditableGraphForSave(nodes, edges);
    const validation = validateEditableModelGraph(baselineNodes, baselineEdges);
    if (!validation.isValid) {
      const invalidSet = new Set(validation.invalidNodeIds);
      setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          data: {
            ...n.data,
            isValidationError: invalidSet.has(n.id),
          },
        }))
      );
      setValidationErrors(validation.errors);
      onSaveValidationFailed?.();
      return;
    }

    clearValidationErrors();
    markDirty(false);
    if (onSaveModel) {
      const layoutNodes: BpmnLayoutNode[] = baselineNodes.map((n) => ({
        id: n.id,
        label: n.data.label,
        kind: n.data.kind || 'task',
        eventSubKind: n.data.eventSubKind,
        gatewaySubKind: n.data.gatewaySubKind,
        stepIndex: n.data.stepIndex,
        position: { x: n.position.x, y: n.position.y },
      }));
      const layoutEdges: BpmnLayoutEdge[] = baselineEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? undefined,
        targetHandle: e.targetHandle ?? undefined,
      }));
      onSaveModel(layoutNodes, layoutEdges);
    }
  }, [isEditMode, nodes, edges, onSaveModel, onSaveValidationFailed, setNodes, clearValidationErrors, markDirty]);

  const handleDiscardChanges = useCallback(() => {
    markDirty(false);
    setValidationErrors([]);
    void computeLayout();
  }, [markDirty, computeLayout]);

  useEffect(() => {
    if (
      typeof discardDraftSignal === 'number' &&
      discardDraftSignal > 0 &&
      discardDraftSignal !== lastDiscardSignalRef.current
    ) {
      lastDiscardSignalRef.current = discardDraftSignal;
      handleDiscardChanges();
    }
  }, [discardDraftSignal, handleDiscardChanges]);

  useEffect(() => {
    if (
      typeof saveDraftSignal === 'number' &&
      saveDraftSignal > 0 &&
      saveDraftSignal !== lastSaveSignalRef.current
    ) {
      lastSaveSignalRef.current = saveDraftSignal;
      handleSaveAndReAudit();
    }
  }, [saveDraftSignal, handleSaveAndReAudit]);

  const handleResetLayout = useCallback(() => {
    markDirty(false);
    setValidationErrors([]);
    void computeLayout();
  }, [markDirty, computeLayout]);

  // ── Empty-state ─────────────────────────────────────────────────────────────

  if (!goldenVariant && (!bpmnNodes || bpmnNodes.length === 0) && nodes.length === 0 && !isEditMode) {
    return (
      <div
        className={clsx(
          'relative flex flex-col items-center justify-center w-full h-full gap-4 select-none px-4',
          theme === 'dark' ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-700'
        )}
      >
        {topLeftHud && (
          <div className="absolute top-4 left-4 right-4 z-40 pointer-events-none flex flex-wrap items-start justify-between gap-2.5">
            <div className="pointer-events-auto max-w-full">{topLeftHud}</div>
          </div>
        )}
        <div
          className={clsx(
            'flex flex-col items-center text-center p-8 rounded-3xl border shadow-xl max-w-md backdrop-blur-md transition-all',
            theme === 'dark'
              ? 'bg-slate-900/90 border-slate-800'
              : 'bg-white/95 border-slate-200 shadow-slate-200/50'
          )}
        >
          {/* Prominent High-Contrast Plus Button */}
          <button
            type="button"
            onClick={onOpenOnboarding || onSwitchToEditor}
            className="w-16 h-16 rounded-2xl bg-blue-500/10 hover:bg-blue-500/20 dark:bg-blue-500/20 dark:hover:bg-blue-500/30 border border-blue-500/30 hover:border-blue-500/50 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-4 shadow-sm transition-all cursor-pointer group hover:scale-105"
            title="Select Reference Model"
          >
            <Plus className="w-8 h-8 stroke-[2.5] group-hover:scale-110 transition-transform" />
          </button>

          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Select Reference Model
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
            No active reference model on the canvas. Click the plus button above to choose a process baseline method or start designing in the editor.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
            {onOpenOnboarding && (
              <button
                type="button"
                onClick={onOpenOnboarding}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Select Reference Model
              </button>
            )}
            {onSwitchToEditor && (
              <button
                type="button"
                onClick={onSwitchToEditor}
                className={clsx(
                  'flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer',
                  theme === 'dark'
                    ? 'border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                )}
              >
                Open Model Editor
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <InnerCanvas
        nodes={enrichedNodes}
        edges={edges}
        theme={theme}
        isEditMode={isEditMode}
        allActivities={allActivities}
        rules={rules}
        auditResult={auditResult}
        onSaveRule={isEditMode ? onSaveRule : undefined}
        onDeleteRule={isEditMode ? onDeleteRule : undefined}
        onIntegrateToBaseline={isEditMode ? onIntegrateToBaseline : undefined}
        onResetLayout={handleResetLayout}
        onAddActivity={handleAddActivity}
        onConnectSequence={handleConnectSequence}
        onDeleteSelected={handleDeleteSelected}
        onSaveAndReAudit={handleSaveAndReAudit}
        onConnect={onConnect}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onSwitchToEditor={onSwitchToEditor}
        validationErrors={validationErrors}
        hasUnsavedChanges={hasUnsavedChanges}
        onDiscardChanges={handleDiscardChanges}
        inspectedCaseId={inspectedCaseId}
        inspectedCaseActivities={inspectedCaseActivities}
        inspectedCaseViolationsCount={inspectedCaseViolationsCount}
        onExitInspection={onExitInspection}
        onOpenTraceModal={onOpenTraceModal}
        selectedDeviation={selectedDeviation}
        selectedCaseTrace={selectedCaseTrace}
        topLeftHud={topLeftHud}
      />
    </ReactFlowProvider>
  );
};

export default ReferenceModelCanvas;
