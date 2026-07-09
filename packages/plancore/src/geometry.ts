/**
 * Pure geometric operations on the plancore primitives. No state, no I/O,
 * no randomness — every function is deterministic for identical inputs.
 *
 * All functions take vertex lists as given; callers that need order-stable
 * aggregate results over many polygons must iterate in a documented, sorted
 * order themselves (plancore does not reorder inputs).
 */

import { EPSILON, AREA_EPSILON } from './constants.js';
import type { Point, Polygon, Segment } from './types.js';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Shoelace signed area (positive for the normalized orientation). */
export function signedArea(polygon: Polygon): number {
  let sum = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const p = polygon[i]!;
    const q = polygon[(i + 1) % n]!;
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
}

export function area(polygon: Polygon): number {
  return Math.abs(signedArea(polygon));
}

/**
 * Normalizes a polygon to positive shoelace orientation and rotates the
 * vertex list so the lexicographically smallest vertex (x, then y) comes
 * first. Idempotent; two equal polygons normalize identically.
 */
export function normalizePolygon(polygon: Polygon): Polygon {
  const oriented =
    signedArea(polygon) < 0 ? [...polygon].reverse() : [...polygon];
  let start = 0;
  for (let i = 1; i < oriented.length; i++) {
    const p = oriented[i]!;
    const s = oriented[start]!;
    if (p.x < s.x || (p.x === s.x && p.y < s.y)) start = i;
  }
  return oriented.slice(start).concat(oriented.slice(0, start));
}

/** Area centroid; falls back to the vertex mean for degenerate polygons. */
export function centroid(polygon: Polygon): Point {
  const a = signedArea(polygon);
  if (Math.abs(a) <= AREA_EPSILON) {
    let sx = 0;
    let sy = 0;
    for (const p of polygon) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / polygon.length, y: sy / polygon.length };
  }
  let cx = 0;
  let cy = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const p = polygon[i]!;
    const q = polygon[(i + 1) % n]!;
    const cross = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

/** Even-odd ray casting. Points exactly on the boundary count as inside. */
export function pointInPolygon(point: Point, polygon: Polygon): boolean {
  const n = polygon.length;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = polygon[i]!;
    const pj = polygon[j]!;
    if (distancePointToSegment(point, { a: pi, b: pj }) <= EPSILON) {
      return true;
    }
    const intersects =
      pi.y > point.y !== pj.y > point.y &&
      point.x < ((pj.x - pi.x) * (point.y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distancePointToSegment(p: Point, s: Segment): number {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPSILON * EPSILON) return distance(p, s.a);
  let t = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return distance(p, { x: s.a.x + t * dx, y: s.a.y + t * dy });
}

export function segmentMidpoint(s: Segment): Point {
  return { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
}

export function segmentLength(s: Segment): number {
  return distance(s.a, s.b);
}

/**
 * Sutherland–Hodgman clip of an arbitrary simple polygon against an
 * axis-aligned rectangle (a convex clip region, for which the algorithm is
 * exact up to floating point). Returns the clipped vertex list, possibly
 * empty. For concave subjects the result may contain zero-width bridge
 * edges; shoelace area over it is still correct.
 */
export function clipPolygonToRect(polygon: Polygon, rect: Rect): Polygon {
  type Edge = { inside: (p: Point) => boolean; intersect: (a: Point, b: Point) => Point };
  const edges: Edge[] = [
    {
      inside: (p) => p.x >= rect.x0,
      intersect: (a, b) => ({
        x: rect.x0,
        y: a.y + ((b.y - a.y) * (rect.x0 - a.x)) / (b.x - a.x),
      }),
    },
    {
      inside: (p) => p.x <= rect.x1,
      intersect: (a, b) => ({
        x: rect.x1,
        y: a.y + ((b.y - a.y) * (rect.x1 - a.x)) / (b.x - a.x),
      }),
    },
    {
      inside: (p) => p.y >= rect.y0,
      intersect: (a, b) => ({
        x: a.x + ((b.x - a.x) * (rect.y0 - a.y)) / (b.y - a.y),
        y: rect.y0,
      }),
    },
    {
      inside: (p) => p.y <= rect.y1,
      intersect: (a, b) => ({
        x: a.x + ((b.x - a.x) * (rect.y1 - a.y)) / (b.y - a.y),
        y: rect.y1,
      }),
    },
  ];
  let output: Point[] = polygon.slice();
  for (const edge of edges) {
    if (output.length === 0) break;
    const input = output;
    output = [];
    for (let i = 0; i < input.length; i++) {
      const current = input[i]!;
      const previous = input[(i + input.length - 1) % input.length]!;
      const currentInside = edge.inside(current);
      const previousInside = edge.inside(previous);
      if (currentInside) {
        if (!previousInside) output.push(edge.intersect(previous, current));
        output.push(current);
      } else if (previousInside) {
        output.push(edge.intersect(previous, current));
      }
    }
  }
  return output;
}

/**
 * Clips a polygon to one side of the infinite directed line a→b: keeps the
 * region where cross(b−a, p−a) ≥ 0 (in plancore's y-down convention).
 * Calling with (a, b) and (b, a) yields the two complementary pieces — the
 * building block for splitting a room along a chord. Sutherland–Hodgman
 * against a single half-plane; exact for convex subjects, area-correct for
 * concave ones.
 */
export function clipPolygonToHalfPlane(polygon: Polygon, a: Point, b: Point): Polygon {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const f = (p: Point): number => dx * (p.y - a.y) - dy * (p.x - a.x);
  const output: Point[] = [];
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const current = polygon[i]!;
    const previous = polygon[(i + n - 1) % n]!;
    const fc = f(current);
    const fp = f(previous);
    const currentInside = fc >= 0;
    const previousInside = fp >= 0;
    if (currentInside !== previousInside) {
      const t = fp / (fp - fc);
      output.push({
        x: previous.x + t * (current.x - previous.x),
        y: previous.y + t * (current.y - previous.y),
      });
    }
    if (currentInside) output.push(current);
  }
  return output;
}

/** Area of polygon ∩ rect, via Sutherland–Hodgman clipping. */
export function polygonRectIntersectionArea(polygon: Polygon, rect: Rect): number {
  const clipped = clipPolygonToRect(polygon, rect);
  if (clipped.length < 3) return 0;
  return area(clipped);
}

/** Axis-aligned bounding box of one or more polygons (at least one point). */
export function boundingBox(polygons: readonly Polygon[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const polygon of polygons) {
    for (const p of polygon) {
      if (p.x < x0) x0 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x;
      if (p.y > y1) y1 = p.y;
    }
  }
  return { x0, y0, x1, y1 };
}

/** Monotone-chain convex hull. Returns hull in positive orientation. */
export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const unique: Point[] = [];
  for (const p of sorted) {
    const last = unique[unique.length - 1];
    if (!last || Math.abs(last.x - p.x) > EPSILON || Math.abs(last.y - p.y) > EPSILON) {
      unique.push(p);
    }
  }
  if (unique.length <= 2) return unique;
  const cross = (o: Point, a: Point, b: Point): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of unique) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    const p = unique[i]!;
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

export interface MinAreaRect {
  /** Rect rotation, degrees in [0, 90), measured clockwise from the x axis. */
  angleDeg: number;
  width: number;
  height: number;
  area: number;
}

/**
 * Minimum-area bounding rectangle via rotating calipers over the convex
 * hull. Ties are broken by the first (lowest-index) hull edge encountered,
 * which is deterministic because the hull itself is deterministically
 * ordered.
 */
export function minAreaBoundingRect(points: readonly Point[]): MinAreaRect {
  const hull = convexHull(points);
  if (hull.length < 3) {
    const box = boundingBox([hull.length ? hull : [{ x: 0, y: 0 }]]);
    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    return { angleDeg: 0, width: w, height: h, area: w * h };
  }
  let best: MinAreaRect | null = null;
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i]!;
    const q = hull[(i + 1) % hull.length]!;
    const edgeLen = distance(p, q);
    if (edgeLen <= EPSILON) continue;
    const ux = (q.x - p.x) / edgeLen;
    const uy = (q.y - p.y) / edgeLen;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const h of hull) {
      const u = h.x * ux + h.y * uy;
      const v = -h.x * uy + h.y * ux;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const width = maxU - minU;
    const height = maxV - minV;
    const a = width * height;
    if (best === null || a < best.area - AREA_EPSILON) {
      let angleDeg = (Math.atan2(uy, ux) * 180) / Math.PI;
      angleDeg = ((angleDeg % 90) + 90) % 90;
      best = { angleDeg, width, height, area: a };
    }
  }
  return best!;
}

/** Rotates a point about a center by `angleDeg` clockwise (screen coords). */
export function rotatePoint(p: Point, center: Point, angleDeg: number): Point {
  const rad = (angleDeg * Math.PI) / 180;
  // Screen coordinates (y down): clockwise visual rotation uses the standard
  // mathematical CCW matrix.
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function rotatePolygon(polygon: Polygon, center: Point, angleDeg: number): Polygon {
  return polygon.map((p) => rotatePoint(p, center, angleDeg));
}

/**
 * Dominant wall-axis angle of a set of polygons, in degrees in [0, 45].
 * Returned as the smallest rotation (absolute value of a signed rotation in
 * (-45, 45]) that would align the dominant axis with the coordinate axes is
 * `dominantAxisRotationDeg`; this function returns the signed value.
 *
 * Method: length-weighted circular mean of edge directions on the 4θ circle
 * (axis directions are 90°-periodic). Deterministic for a given input order —
 * callers must pass polygons in a documented, sorted order.
 */
export function dominantAxisRotationDeg(polygons: readonly Polygon[]): number {
  let sx = 0;
  let sy = 0;
  for (const polygon of polygons) {
    const n = polygon.length;
    for (let i = 0; i < n; i++) {
      const p = polygon[i]!;
      const q = polygon[(i + 1) % n]!;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy);
      if (len <= EPSILON) continue;
      const theta = Math.atan2(dy, dx);
      sx += len * Math.cos(4 * theta);
      sy += len * Math.sin(4 * theta);
    }
  }
  if (Math.hypot(sx, sy) <= EPSILON) return 0;
  let deg = (Math.atan2(sy, sx) / 4) * (180 / Math.PI);
  // Fold into (-45, 45].
  while (deg <= -45) deg += 90;
  while (deg > 45) deg -= 90;
  return deg;
}

/**
 * Union area of a set of polygons against a rectangle, computed by clipping
 * each polygon to the rect and summing pairwise-overlap-free via a uniform
 * grid sample is NOT acceptable under the determinism contract; instead this
 * computes the union exactly by inclusion-exclusion over clipped polygons
 * when they are disjoint (the common floor-plan case: rooms do not overlap).
 * Callers must ensure inputs are pairwise disjoint; overlapping inputs are
 * summed (over-counted) — documented behavior, not a bug.
 */
export function disjointPolygonsRectCoverage(
  polygons: readonly Polygon[],
  rect: Rect,
): number {
  let sum = 0;
  for (const polygon of polygons) {
    sum += polygonRectIntersectionArea(polygon, rect);
  }
  return sum;
}
