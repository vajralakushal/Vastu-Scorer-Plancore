/**
 * Compass transform + 9x9 pada-grid fit (vastu-rules.md §2, normative):
 *
 * 1. Rotate the plan so the declared north vector points up ("compass
 *    space"). All directional semantics (bed head, slope, road thrust) are
 *    evaluated here.
 * 2. Measure the dominant wall-axis deviation from cardinal (scored by
 *    VR-B3), then rotate by its negation ("grid space") and fit the 9x9
 *    grid to the axis-aligned bounding box of the built footprint. The grid
 *    fit therefore does not hide misalignment — VR-B3 sees it.
 *
 * Zones: the nine 3x3-pada blocks. C (Brahmasthana) is the central block;
 * the eight outer blocks are the ring segments N, NE, E, SE, S, SW, W, NW
 * (north = up = -y, east = right = +x in grid space).
 *
 * All rotations are about the origin; every polygon aggregation iterates
 * items sorted by id (order-stability contract).
 */

import {
  boundingBox,
  centroid,
  convexHull,
  dominantAxisRotationDeg,
  polygonRectIntersectionArea,
  rotatePoint,
  area,
  type Rect,
} from 'plancore';
import type {
  Fixture,
  Floor,
  FurnitureItem,
  PlanDocument,
  Point,
  Polygon,
  Room,
} from 'plancore';
import type { Zone } from './rules-schema.js';

export const ZONES: readonly Zone[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'C'];

/** 8-way compass ring, index 0 = N, clockwise. */
export const COMPASS_8: readonly Zone[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** 4-way compass ring, index 0 = N, clockwise. */
export const COMPASS_4: readonly Zone[] = ['N', 'E', 'S', 'W'];

export function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Nearest of 8 compass sectors; exact boundaries resolve clockwise. */
export function sector8(compassDeg: number): Zone {
  return COMPASS_8[Math.floor(norm360(compassDeg + 22.5) / 45) % 8]!;
}

/** Nearest of 4 cardinal sectors; exact boundaries resolve clockwise. */
export function sector4(compassDeg: number): Zone {
  return COMPASS_4[Math.floor(norm360(compassDeg + 45) / 90) % 4]!;
}

export type ZoneFractions = Record<Zone, number>;

export interface Grid {
  /** Total plan→grid rotation in degrees (about the origin). */
  rotationDeg: number;
  /** Dominant wall-axis deviation from cardinal, degrees in (-45, 45]. */
  deviationDeg: number;
  /** Grid-space AABB of the built footprint. */
  bbox: Rect;
  padaW: number;
  padaH: number;
  /** Mean pada size, used for pada-unit tolerances. */
  pada: number;
}

export interface CompassContext {
  doc: PlanDocument;
  floor: Floor;
  /** Rooms sorted by id; polygons transformed to grid space. */
  rooms: Array<Room & { grid: Polygon }>;
  /** Fixtures sorted by id; geometry transformed to grid space. */
  fixtures: Array<Fixture & { gridPolygon?: Polygon; gridPoint?: Point; gridMid?: Point }>;
  /** Furniture sorted by id; polygons transformed to grid space. */
  furniture: Array<FurnitureItem & { grid: Polygon }>;
  /** Footprint in grid space: explicit footprint, else convex hull of rooms. */
  footprintGrid: Polygon;
  /** True when the plan carried an explicit footprint polygon. */
  hasExplicitFootprint: boolean;
  grid: Grid;
  /** Converts a plan-space direction (deg cw from up) to compass degrees. */
  compassDeg(planDeg: number): number;
  toGrid(p: Point): Point;
  zoneRect(zone: Zone): Rect;
  /** Fraction of the polygon's area in each zone (grid-space polygon). */
  zoneFractions(gridPolygon: Polygon): ZoneFractions;
  /** Zone containing a grid-space point (by pada cell membership). */
  pointZone(gridPoint: Point): Zone;
}

const ORIGIN: Point = { x: 0, y: 0 };

function byId<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function buildContext(doc: PlanDocument, floorLevel = 0): CompassContext {
  const floor = doc.floors.find((f) => f.level === floorLevel) ?? doc.floors[0]!;
  const rooms = byId(floor.rooms);
  const fixtures = byId(floor.fixtures);
  const furniture = byId(floor.furniture);

  // Step 1: compass space (north up).
  const northRotation = -doc.north.angleDeg;
  const compassPoint = (p: Point): Point => rotatePoint(p, ORIGIN, northRotation);

  // Step 2: dominant-axis deviation, measured in compass space over room
  // polygons (sorted by id — order-stable), falling back to the footprint.
  const compassRoomPolys = rooms.map((r) => r.polygon.map(compassPoint));
  const axisSource = compassRoomPolys.length > 0
    ? compassRoomPolys
    : floor.footprint
      ? [floor.footprint.map(compassPoint)]
      : [];
  const deviationDeg = axisSource.length > 0 ? dominantAxisRotationDeg(axisSource) : 0;

  const rotationDeg = northRotation - deviationDeg;
  const toGrid = (p: Point): Point => rotatePoint(p, ORIGIN, rotationDeg);

  const roomsGrid = rooms.map((r) => ({ ...r, grid: r.polygon.map(toGrid) }));
  const furnitureGrid = furniture.map((f) => ({ ...f, grid: f.polygon.map(toGrid) }));
  const fixturesGrid = fixtures.map((f) => {
    switch (f.kind) {
      case 'door':
      case 'window':
      case 'opening': {
        const a = toGrid(f.segment.a);
        const b = toGrid(f.segment.b);
        return { ...f, gridMid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      }
      case 'staircase':
        return { ...f, gridPolygon: f.polygon.map(toGrid) };
      case 'column':
      case 'water_source':
        return { ...f, gridPoint: toGrid(f.point) };
    }
  });

  const hasExplicitFootprint = floor.footprint !== undefined;
  let footprintGrid: Polygon;
  if (floor.footprint) {
    footprintGrid = floor.footprint.map(toGrid);
  } else {
    const allPoints: Point[] = [];
    for (const r of roomsGrid) allPoints.push(...r.grid);
    footprintGrid = allPoints.length >= 3 ? convexHull(allPoints) : [ORIGIN, { x: 1, y: 0 }, { x: 1, y: 1 }];
  }

  const bbox = boundingBox([footprintGrid]);
  const padaW = (bbox.x1 - bbox.x0) / 9;
  const padaH = (bbox.y1 - bbox.y0) / 9;
  const grid: Grid = {
    rotationDeg,
    deviationDeg,
    bbox,
    padaW,
    padaH,
    pada: (padaW + padaH) / 2,
  };

  // Zone blocks: row 0 = north band (y smallest), col 2 = east band.
  const zoneCells: Record<Zone, [row: number, col: number]> = {
    NW: [0, 0], N: [0, 1], NE: [0, 2],
    W: [1, 0], C: [1, 1], E: [1, 2],
    SW: [2, 0], S: [2, 1], SE: [2, 2],
  };
  const zoneRect = (zone: Zone): Rect => {
    const [row, col] = zoneCells[zone];
    return {
      x0: bbox.x0 + col * 3 * padaW,
      x1: bbox.x0 + (col + 1) * 3 * padaW,
      y0: bbox.y0 + row * 3 * padaH,
      y1: bbox.y0 + (row + 1) * 3 * padaH,
    };
  };

  const zoneFractions = (gridPolygon: Polygon): ZoneFractions => {
    const total = area(gridPolygon);
    const fractions = {} as ZoneFractions;
    for (const zone of ZONES) {
      fractions[zone] = total > 0
        ? polygonRectIntersectionArea(gridPolygon, zoneRect(zone)) / total
        : 0;
    }
    return fractions;
  };

  const pointZone = (p: Point): Zone => {
    const col = Math.min(2, Math.max(0, Math.floor((p.x - bbox.x0) / (3 * padaW))));
    const row = Math.min(2, Math.max(0, Math.floor((p.y - bbox.y0) / (3 * padaH))));
    for (const zone of ZONES) {
      const [r, c] = zoneCells[zone];
      if (r === row && c === col) return zone;
    }
    return 'C';
  };

  return {
    doc,
    floor,
    rooms: roomsGrid,
    fixtures: fixturesGrid,
    furniture: furnitureGrid,
    footprintGrid,
    hasExplicitFootprint,
    grid,
    compassDeg: (planDeg: number) => norm360(planDeg - doc.north.angleDeg),
    toGrid,
    zoneRect,
    zoneFractions,
    pointZone,
  };
}

/** Grid-space centroid of the footprint (used for road-thrust direction). */
export function footprintCentroid(ctx: CompassContext): Point {
  return centroid(ctx.footprintGrid);
}
