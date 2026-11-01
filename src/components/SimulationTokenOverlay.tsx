/**
 * Simulation Token Overlay for Process Mining Desktop Studio.
 * Renders animated particles traversing visible edge paths in simulated time.
 * Synchronized with React Flow canvas viewport (pan and zoom).
 * Uses native SVG <path> arc-length sampling (getPointAtLength) at 60 FPS
 * with ref caching and mathematical cubic bezier fallback for headless environments.
 */

import React, { useMemo, useRef, useEffect } from 'react';
import { useViewport } from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import type { ActiveSimulationToken } from '../utils/simulationEngine';
import type { ActivityNodeData, TransitionEdgeData } from '../utils/elkLayout';

export interface SimulationTokenOverlayProps {
  activeTokens: ActiveSimulationToken[];
  nodes: Node<ActivityNodeData>[];
  edges: Edge<TransitionEdgeData>[];
}

export interface RenderedTokenPoint {
  id: string;
  caseId: string;
  source: string;
  target: string;
  x: number;
  y: number;
  progress: number;
}

/**
 * Escapes characters for CSS querySelector in older or non-standard environments.
 */
function safeCssEscape(str: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(str);
  }
  return str.replace(/([ #;?%&,.+*~':"!^$[\]()=>|/@\\])/g, '\\$1');
}

/**
 * Queries rendered React Flow SVG <path> element by edge ID.
 * Direct getElementById lookup works natively for ID attributes containing special characters.
 * QuerySelector fallback handles container wrappers or data-id selectors.
 */
function getEdgePathElement(edgeId: string): SVGPathElement | null {
  if (typeof document === 'undefined') return null;

  // 1. Direct getElementById lookup (fastest O(1))
  const elById = document.getElementById(edgeId);
  if (elById instanceof SVGPathElement) {
    return elById;
  }
  if (elById) {
    if (elById.tagName?.toLowerCase() === 'path') {
      return elById as unknown as SVGPathElement;
    }
    const childPath =
      elById.querySelector('path.react-flow__edge-path') ||
      elById.querySelector('path');
    if (childPath instanceof SVGPathElement) {
      return childPath;
    }
  }

  // 2. Query selector with CSS escaping
  try {
    const escaped = safeCssEscape(edgeId);
    const selector =
      `[data-id="${escaped}"] path.react-flow__edge-path, ` +
      `.react-flow__edge[data-id="${escaped}"] path.react-flow__edge-path, ` +
      `[data-id="${escaped}"] path, ` +
      `path.react-flow__edge-path[id="${escaped}"], ` +
      `path[id="${escaped}"]`;
    const el = document.querySelector(selector);
    if (el instanceof SVGPathElement) {
      return el;
    }
    if (el && (el as Element).tagName?.toLowerCase() === 'path') {
      return el as unknown as SVGPathElement;
    }
  } catch {
    // Ignore querySelector syntax error if any
  }

  return null;
}

/**
 * Computes cubic bezier point at t in [0, 1].
 * Used as fallback for headless test environments or unmounted SVG paths.
 */
function cubicBezierPoint(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  t: number
): { x: number; y: number } {
  const clampedT = Math.max(0, Math.min(1, t));
  const oneMinusT = 1 - clampedT;
  const c0 = oneMinusT * oneMinusT * oneMinusT;
  const c1 = 3 * oneMinusT * oneMinusT * clampedT;
  const c2 = 3 * oneMinusT * clampedT * clampedT;
  const c3 = clampedT * clampedT * clampedT;

  return {
    x: c0 * p0.x + c1 * p1.x + c2 * p2.x + c3 * p3.x,
    y: c0 * p0.y + c1 * p1.y + c2 * p2.y + c3 * p3.y,
  };
}

export const SimulationTokenOverlay: React.FC<SimulationTokenOverlayProps> = ({
  activeTokens,
  nodes,
  edges,
}) => {
  const { x: viewportX, y: viewportY, zoom } = useViewport();

  // Cache queried elements and measured getTotalLength() so DOM queries and length
  // measurements are NOT repeated on every animation frame at 60 FPS
  const pathCacheRef = useRef<Map<string, { element: SVGPathElement; totalLength: number }>>(
    new Map()
  );

  // Invalidate cache when edges change (e.g. graph layout or filtering changes)
  useEffect(() => {
    pathCacheRef.current.clear();
  }, [edges]);

  // Clear cache on unmount
  useEffect(() => {
    const cache = pathCacheRef.current;
    return () => {
      cache.clear();
    };
  }, []);

  // Fast node lookup table for handle coordinates (used for fallback bezier math)
  const nodeMap = useMemo(() => {
    const map = new Map<string, Node<ActivityNodeData>>();
    for (const n of nodes) {
      map.set(n.id, n);
    }
    return map;
  }, [nodes]);

  // Fast edge lookup table for existing visible edges
  const edgeLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of edges) {
      map.set(e.id, e.id);
      map.set(`${e.source}->${e.target}`, e.id);
      map.set(`${e.source}-${e.target}`, e.id);
    }
    return map;
  }, [edges]);

  // Map each active token to its (x, y) canvas coordinate
  const renderedPoints = useMemo(() => {
    if (!activeTokens || activeTokens.length === 0) return [];

    const points: RenderedTokenPoint[] = [];

    for (let i = 0; i < activeTokens.length; i++) {
      const { token, progress } = activeTokens[i];
      const edgeKey = `${token.sourceNode}->${token.targetNode}`;

      // Invariant: only render tokens on currently visible transition paths
      const edgeId =
        edgeLookup.get(edgeKey) ||
        edgeLookup.get(`${token.sourceNode}-${token.targetNode}`);
      if (!edgeId) {
        continue;
      }

      const clampedProgress = Number.isFinite(progress)
        ? Math.max(0, Math.min(1, progress))
        : 0;

      let pt: { x: number; y: number } | null = null;

      // 1. Retrieve or query cached SVG path element and totalLength
      let cached = pathCacheRef.current.get(edgeId);
      if (cached && !cached.element.isConnected) {
        pathCacheRef.current.delete(edgeId);
        cached = undefined;
      }

      if (!cached) {
        const pathElement = getEdgePathElement(edgeId);
        if (pathElement && typeof pathElement.getTotalLength === 'function') {
          try {
            const totalLen = pathElement.getTotalLength();
            if (Number.isFinite(totalLen) && totalLen > 0) {
              cached = { element: pathElement, totalLength: totalLen };
              pathCacheRef.current.set(edgeId, cached);
            }
          } catch {
            // SVG measurement failed, fallback
          }
        }
      }

      // 2. Sample exact coordinates via pathElement.getPointAtLength(totalLength * progress)
      if (cached && typeof cached.element.getPointAtLength === 'function') {
        try {
          const sampleDist = cached.totalLength * clampedProgress;
          const svgPoint = cached.element.getPointAtLength(sampleDist);
          if (
            svgPoint &&
            Number.isFinite(svgPoint.x) &&
            Number.isFinite(svgPoint.y)
          ) {
            pt = { x: svgPoint.x, y: svgPoint.y };
          }
        } catch {
          pt = null;
        }
      }

      // 3. Fallback: mathematical cubic bezier interpolation if SVG path is not yet mounted
      // or when running in headless test environments (jsdom/Vitest)
      if (!pt) {
        const sourceNode = nodeMap.get(token.sourceNode);
        const targetNode = nodeMap.get(token.targetNode);
        if (!sourceNode || !targetNode) continue;

        const nodeW = 170;
        const nodeH = 48;

        const sourceX = sourceNode.position.x + nodeW / 2;
        const sourceY = sourceNode.position.y + nodeH;
        const targetX = targetNode.position.x + nodeW / 2;
        const targetY = targetNode.position.y;

        if (token.sourceNode === token.targetNode) {
          // Self-loop rework bezier
          const p0 = {
            x: sourceNode.position.x + nodeW,
            y: sourceNode.position.y + nodeH / 2,
          };
          const p1 = {
            x: sourceNode.position.x + nodeW + 50,
            y: sourceNode.position.y - 10,
          };
          const p2 = {
            x: sourceNode.position.x + nodeW + 50,
            y: sourceNode.position.y + nodeH + 10,
          };
          const p3 = {
            x: sourceNode.position.x + nodeW / 2,
            y: sourceNode.position.y + nodeH,
          };
          pt = cubicBezierPoint(p0, p1, p2, p3, clampedProgress);
        } else {
          // Standard vertical bezier
          const deltaY = targetY - sourceY;
          const p0 = { x: sourceX, y: sourceY };
          const p1 = { x: sourceX, y: sourceY + deltaY * 0.5 };
          const p2 = { x: targetX, y: targetY - deltaY * 0.5 };
          const p3 = { x: targetX, y: targetY };
          pt = cubicBezierPoint(p0, p1, p2, p3, clampedProgress);
        }
      }

      points.push({
        id: `${token.caseId}-${token.sourceNode}-${token.targetNode}-${i}`,
        caseId: token.caseId,
        source: token.sourceNode,
        target: token.targetNode,
        x: pt.x,
        y: pt.y,
        progress: clampedProgress,
      });
    }

    return points;
  }, [activeTokens, edgeLookup, nodeMap]);

  if (renderedPoints.length === 0) {
    return null;
  }

  return (
    <svg
      className="pointer-events-none absolute inset-0 w-full h-full z-20 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        {/* Token glow filter */}
        <filter id="token-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        {/* Cyan radial gradient for particle */}
        <radialGradient id="particle-gradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="70%" stopColor="#06b6d4" />
          <stop offset="100%" stopColor="#0891b2" />
        </radialGradient>
      </defs>

      {/* Viewport Transform Group (Scales and Pans exactly with React Flow) */}
      <g transform={`translate(${viewportX}, ${viewportY}) scale(${zoom})`}>
        {renderedPoints.map((pt) => (
          <g key={pt.id} transform={`translate(${pt.x}, ${pt.y})`}>
            {/* Outer Pulsing Halo */}
            <circle
              r={7}
              fill="#22d3ee"
              fillOpacity={0.25}
              className="animate-ping"
              style={{ animationDuration: '1.5s' }}
            />
            {/* Core Glowing Dot */}
            <circle
              r={4.5}
              fill="url(#particle-gradient)"
              stroke="#e0f2fe"
              strokeWidth={1.5}
              filter="url(#token-glow)"
            />
          </g>
        ))}
      </g>
    </svg>
  );
};

export default SimulationTokenOverlay;
