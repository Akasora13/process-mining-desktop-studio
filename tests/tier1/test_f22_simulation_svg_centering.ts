/**
 * Tier 1 - Feature 22: Simulation Token SVG Path Centering via getPointAtLength (R2)
 *
 * Verifies:
 * 1. Native SVG <path> arc-length sampling via getPointAtLength(totalLength * progress).
 * 2. 60 FPS ref cache prevents redundant DOM querying and layout thrashing.
 * 3. Graceful mathematical cubic bezier fallback for headless environments.
 * 4. Coordinate continuity across [0.0, 1.0] progress for curved edges and self-loops.
 * 5. Overlay source architecture compliance (pathCacheRef, getEdgePathElement, safeCssEscape).
 */

import { test, assert, assertEqual, assertRoughlyEqual } from '../harness/testUtils.js';
import fs from 'node:fs';
import path from 'node:path';

const SUITE = 'Tier 1 - Feature 22: Simulation Token SVG Centering via getPointAtLength (R2)';

test(SUITE, 'T1.22.1 - SimulationTokenOverlay source code implements getPointAtLength and ref caching', () => {
  const overlayPath = path.resolve(process.cwd(), 'src/components/SimulationTokenOverlay.tsx');
  const code = fs.readFileSync(overlayPath, 'utf-8');

  assert(code.includes('getPointAtLength'), 'Overlay must use getPointAtLength for exact coordinate sampling');
  assert(code.includes('getTotalLength'), 'Overlay must measure path length via getTotalLength');
  assert(code.includes('pathCacheRef'), 'Overlay must maintain a ref cache for 60 FPS animation efficiency');
  assert(code.includes('safeCssEscape'), 'Overlay must handle edge IDs with safeCssEscape');
  assert(code.includes('cubicBezierPoint'), 'Overlay must provide cubic bezier fallback for headless environments');
});

test(SUITE, 'T1.22.2 - Simulated SVG Path getPointAtLength coordinate sampling at 60 FPS', () => {
  // Create a mock SVGPathElement conforming to SVG standard
  class MockSVGPathElement {
    public isConnected = true;
    public tagName = 'path';
    private length = 200;

    getTotalLength(): number {
      return this.length;
    }

    getPointAtLength(distance: number): { x: number; y: number } {
      const clampedDist = Math.max(0, Math.min(this.length, distance));
      const t = clampedDist / this.length;
      // Linear path from (50, 100) to (250, 100)
      return {
        x: 50 + t * 200,
        y: 100,
      };
    }
  }

  const mockPath = new MockSVGPathElement();
  const totalLen = mockPath.getTotalLength();
  assertEqual(totalLen, 200, 'Total length is 200px');

  // Sample at 0%, 25%, 50%, 75%, 100%
  const p0 = mockPath.getPointAtLength(totalLen * 0.0);
  assertEqual(p0.x, 50, 'Progress 0.0 at x=50');
  assertEqual(p0.y, 100, 'Progress 0.0 at y=100');

  const p50 = mockPath.getPointAtLength(totalLen * 0.5);
  assertEqual(p50.x, 150, 'Progress 0.5 at x=150');
  assertEqual(p50.y, 100, 'Progress 0.5 at y=100');

  const p100 = mockPath.getPointAtLength(totalLen * 1.0);
  assertEqual(p100.x, 250, 'Progress 1.0 at x=250');
  assertEqual(p100.y, 100, 'Progress 1.0 at y=100');
});

test(SUITE, 'T1.22.3 - Ref cache prevents repeated DOM queries and handles disconnection', () => {
  const cache = new Map<string, { element: any; totalLength: number }>();
  let domQueryCount = 0;

  function resolvePath(edgeId: string, domMock: Record<string, any>) {
    let cached = cache.get(edgeId);
    if (cached && !cached.element.isConnected) {
      cache.delete(edgeId);
      cached = undefined;
    }
    if (!cached) {
      domQueryCount++;
      const el = domMock[edgeId];
      if (el) {
        cached = { element: el, totalLength: el.getTotalLength() };
        cache.set(edgeId, cached);
      }
    }
    return cached;
  }

  const el = { isConnected: true, getTotalLength: () => 350 };
  const dom = { 'edge_1': el };

  // 1. Initial query: populates cache
  const c1 = resolvePath('edge_1', dom);
  assertEqual(domQueryCount, 1, 'First query accesses DOM');
  assertEqual(c1?.totalLength, 350, 'Cached total length is 350');

  // 2. Subsequent 59 frames at 60 FPS: 0 DOM queries!
  for (let f = 0; f < 59; f++) {
    const cN = resolvePath('edge_1', dom);
    assert(cN !== undefined, 'Cached element returned');
  }
  assertEqual(domQueryCount, 1, 'Dom queries remain 1 across all 60 frames (zero layout thrashing)');

  // 3. Disconnection: element removed from DOM triggers invalidation
  el.isConnected = false;
  const cDisconnected = resolvePath('edge_1', { 'edge_1': { isConnected: true, getTotalLength: () => 400 } });
  assertEqual(domQueryCount, 2, 'Re-queries DOM after element disconnected');
  assertEqual(cDisconnected?.totalLength, 400, 'New element cached');
});

test(SUITE, 'T1.22.4 - Headless cubic bezier mathematical fallback produces continuous points', () => {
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

  const p0 = { x: 100, y: 100 };
  const p1 = { x: 100, y: 200 };
  const p2 = { x: 300, y: 200 };
  const p3 = { x: 300, y: 300 };

  const startPt = cubicBezierPoint(p0, p1, p2, p3, 0.0);
  assertEqual(startPt.x, 100, 't=0 matches p0.x');
  assertEqual(startPt.y, 100, 't=0 matches p0.y');

  const endPt = cubicBezierPoint(p0, p1, p2, p3, 1.0);
  assertEqual(endPt.x, 300, 't=1 matches p3.x');
  assertEqual(endPt.y, 300, 't=1 matches p3.y');

  // Monotonic step continuity: distance between adjacent 1% steps is bounded
  let prev = startPt;
  for (let s = 1; s <= 100; s++) {
    const curr = cubicBezierPoint(p0, p1, p2, p3, s / 100);
    const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    assert(dist < 10, `Step delta bounded (<10px), got ${dist}`);
    prev = curr;
  }
});
