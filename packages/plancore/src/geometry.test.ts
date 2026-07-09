import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  area,
  boundingBox,
  centroid,
  clipPolygonToHalfPlane,
  clipPolygonToRect,
  convexHull,
  distancePointToSegment,
  dominantAxisRotationDeg,
  minAreaBoundingRect,
  normalizePolygon,
  pointInPolygon,
  polygonRectIntersectionArea,
  rotatePolygon,
  signedArea,
} from './geometry.js';
import { EPSILON } from './constants.js';
import type { Polygon } from './types.js';

const unitSquare: Polygon = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

function approx(actual: number, expected: number, tol = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `expected ${actual} ≈ ${expected} (tol ${tol})`,
  );
}

test('signedArea and area of the unit square', () => {
  approx(area(unitSquare), 1);
  approx(Math.abs(signedArea(unitSquare)), 1);
});

test('area is winding-invariant', () => {
  const reversed = [...unitSquare].reverse();
  approx(area(reversed), area(unitSquare));
});

test('normalizePolygon is idempotent and winding-canonical', () => {
  const a = normalizePolygon(unitSquare);
  const b = normalizePolygon([...unitSquare].reverse());
  assert.deepEqual(a, b);
  assert.deepEqual(normalizePolygon(a), a);
  assert.ok(signedArea(a) > 0);
});

test('degenerate polygons: zero-area sliver', () => {
  const sliver: Polygon = [
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 10, y: 0 },
  ];
  approx(area(sliver), 0);
  const c = centroid(sliver);
  approx(c.x, 5);
  approx(c.y, 0);
  approx(polygonRectIntersectionArea(sliver, { x0: 0, y0: 0, x1: 10, y1: 10 }), 0);
});

test('degenerate polygons: repeated vertices do not break area/centroid', () => {
  const repeated: Polygon = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  approx(area(repeated), 1);
  const c = centroid(repeated);
  approx(c.x, 0.5);
  approx(c.y, 0.5);
});

test('centroid of an L-shape', () => {
  // 2x2 square missing its 1x1 top-right quadrant (y-down coords).
  const lShape: Polygon = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
  ];
  approx(area(lShape), 3);
  const c = centroid(lShape);
  // Decompose: left 1x2 column centroid (0.5,1), bottom-right 1x1 (1.5,1.5).
  approx(c.x, (2 * 0.5 + 1 * 1.5) / 3);
  approx(c.y, (2 * 1 + 1 * 1.5) / 3);
});

test('pointInPolygon: interior, exterior, boundary', () => {
  assert.equal(pointInPolygon({ x: 0.5, y: 0.5 }, unitSquare), true);
  assert.equal(pointInPolygon({ x: 1.5, y: 0.5 }, unitSquare), false);
  assert.equal(pointInPolygon({ x: 1, y: 0.5 }, unitSquare), true); // boundary
  assert.equal(pointInPolygon({ x: 0, y: 0 }, unitSquare), true); // vertex
});

test('clipPolygonToRect: full, partial, and empty overlap', () => {
  const rect = { x0: 0, y0: 0, x1: 1, y1: 1 };
  approx(area(clipPolygonToRect(unitSquare, rect)), 1);

  const shifted = unitSquare.map((p) => ({ x: p.x + 0.5, y: p.y }));
  approx(polygonRectIntersectionArea(shifted, rect), 0.5);

  const outside = unitSquare.map((p) => ({ x: p.x + 5, y: p.y }));
  approx(polygonRectIntersectionArea(outside, rect), 0);
});

test('clipPolygonToRect handles concave subjects (L-shape vs cell)', () => {
  const lShape: Polygon = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
  ];
  // Cell over the missing quadrant: zero overlap.
  approx(polygonRectIntersectionArea(lShape, { x0: 1, y0: 0, x1: 2, y1: 1 }), 0);
  // Cell over a present quadrant: full overlap.
  approx(polygonRectIntersectionArea(lShape, { x0: 0, y0: 1, x1: 1, y1: 2 }), 1);
});

test('grid partition property: 9x9 cell overlaps sum to polygon area', () => {
  const lShape: Polygon = [
    { x: 0, y: 0 },
    { x: 6, y: 0 },
    { x: 6, y: 3 },
    { x: 9, y: 3 },
    { x: 9, y: 9 },
    { x: 0, y: 9 },
  ];
  const box = boundingBox([lShape]);
  let sum = 0;
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const w = (box.x1 - box.x0) / 9;
      const h = (box.y1 - box.y0) / 9;
      sum += polygonRectIntersectionArea(lShape, {
        x0: box.x0 + col * w,
        y0: box.y0 + row * h,
        x1: box.x0 + (col + 1) * w,
        y1: box.y0 + (row + 1) * h,
      });
    }
  }
  approx(sum, area(lShape), 1e-6);
});

test('clipPolygonToHalfPlane: complementary pieces partition the polygon', () => {
  const a = { x: 0.5, y: -1 };
  const b = { x: 0.5, y: 2 };
  const left = clipPolygonToHalfPlane(unitSquare, a, b);
  const right = clipPolygonToHalfPlane(unitSquare, b, a);
  approx(area(left), 0.5);
  approx(area(right), 0.5);
  approx(area(left) + area(right), area(unitSquare));

  // Diagonal split of an L-shape: pieces still partition the area.
  const lShape: Polygon = [
    { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 0, y: 2 },
  ];
  const p = clipPolygonToHalfPlane(lShape, { x: 0, y: 0 }, { x: 2, y: 2 });
  const q = clipPolygonToHalfPlane(lShape, { x: 2, y: 2 }, { x: 0, y: 0 });
  approx(area(p) + area(q), area(lShape), 1e-9);

  // Line entirely outside: one piece is everything, the other empty.
  const all = clipPolygonToHalfPlane(unitSquare, { x: -5, y: 10 }, { x: -5, y: -10 });
  const none = clipPolygonToHalfPlane(unitSquare, { x: -5, y: -10 }, { x: -5, y: 10 });
  approx(area(all), 1);
  assert.ok(none.length < 3 || area(none) <= 1e-12);
});

test('convexHull of a square with interior point', () => {
  const hull = convexHull([...unitSquare, { x: 0.5, y: 0.5 }]);
  assert.equal(hull.length, 4);
});

test('minAreaBoundingRect: axis-aligned and rotated rectangles', () => {
  const axisAligned = minAreaBoundingRect(unitSquare);
  approx(axisAligned.area, 1, 1e-9);

  const rotated = rotatePolygon(
    [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 2 },
      { x: 0, y: 2 },
    ],
    { x: 0, y: 0 },
    30,
  );
  const rect = minAreaBoundingRect(rotated);
  approx(rect.area, 8, 1e-6);
  approx(Math.min(rect.width, rect.height), 2, 1e-6);
});

test('distancePointToSegment', () => {
  const seg = { a: { x: 0, y: 0 }, b: { x: 10, y: 0 } };
  approx(distancePointToSegment({ x: 5, y: 3 }, seg), 3);
  approx(distancePointToSegment({ x: -4, y: 3 }, seg), 5);
});

test('dominantAxisRotationDeg detects rotation and is zero when aligned', () => {
  approx(dominantAxisRotationDeg([unitSquare]), 0, 1e-9);
  const rotated = rotatePolygon(unitSquare, { x: 0, y: 0 }, 10);
  approx(dominantAxisRotationDeg([rotated]), 10, 1e-6);
  // Fold: rotations 90 degrees apart are the same axis.
  const rotated100 = rotatePolygon(unitSquare, { x: 0, y: 0 }, 100);
  approx(dominantAxisRotationDeg([rotated100]), 10, 1e-6);
});

test('EPSILON is small and positive', () => {
  assert.ok(EPSILON > 0 && EPSILON < 1e-6);
});
