/**
 * The plancore document model.
 *
 * Coordinate convention (normative): plan space is screen-like ("px-like") —
 * x increases rightward, y increases DOWNWARD. "Up" on the drawing is the -y
 * direction. Angles in degrees are measured clockwise from up (so 90 = right,
 * 180 = down). `north.angleDeg = 0` means north points up on the drawing.
 *
 * Polygons are simple (non-self-intersecting) vertex lists with no repeated
 * closing vertex. The normalized orientation is positive shoelace sign (see
 * geometry.ts `normalizePolygon`).
 */

export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  a: Point;
  b: Point;
}

/** Simple polygon: at least 3 vertices, first vertex NOT repeated at the end. */
export type Polygon = Point[];

export const SCHEMA_VERSION = '0.1.0';

export type Scale =
  | { mode: 'none' }
  | {
      mode: 'calibrated';
      /** Real-world units per plan unit, e.g. mm per px. */
      unitsPerPlanUnit: number;
      unit: 'mm' | 'cm' | 'm' | 'in' | 'ft';
    };

export const ROOM_LABELS = [
  'kitchen',
  'bedroom_master',
  'bedroom_child',
  'bedroom_guest',
  'pooja',
  'toilet',
  'bathroom',
  'living',
  'dining',
  'study',
  'storage',
  'staircase_room',
  'garage',
  'balcony',
  'other',
] as const;

export type RoomLabel = (typeof ROOM_LABELS)[number];

export interface Room {
  id: string;
  polygon: Polygon;
  label: RoomLabel;
  /** Free-text label when `label` is 'other'. */
  labelText?: string;
  /** Reserved for future 3D export; not interpreted by any current consumer. */
  height?: number;
}

/**
 * Door swing: which segment endpoint carries the hinge ('a' or 'b') and
 * which side of the a→b direction the leaf opens toward. Display/plan
 * semantics only — no current scoring consumes it.
 */
export type DoorSwing = 'a-left' | 'a-right' | 'b-left' | 'b-right';

/** Fixtures: built-in, non-movable elements. */
export type Fixture =
  | {
      id: string;
      kind: 'door';
      /** The door's span along its wall. */
      segment: Segment;
      mainEntrance?: boolean;
      swing?: DoorSwing;
    }
  | { id: string; kind: 'window'; segment: Segment }
  | {
      id: string;
      kind: 'opening';
      /**
       * A wall-less passage span. Convention: a boundary between rooms is a
       * wall unless an opening fixture spans it — this is how open-plan
       * transitions (kitchen/nook) are distinguished from walled ones.
       */
      segment: Segment;
    }
  | {
      id: string;
      kind: 'staircase';
      polygon: Polygon;
      /** Ascent rotation, if the tracer encoded it. */
      rotation?: 'clockwise' | 'counterclockwise';
    }
  | { id: string; kind: 'column'; point: Point }
  | { id: string; kind: 'water_source'; point: Point };

export type FixtureKind = Fixture['kind'];

/** Furniture: the OPTIONAL movable layer. Nothing may assume it exists. */
export type FurnitureItem =
  | {
      id: string;
      kind: 'bed';
      polygon: Polygon;
      /** Direction the sleeper's head points, degrees clockwise from up. */
      headDirectionDeg: number;
    }
  | {
      id: string;
      kind: 'safe';
      polygon: Polygon;
      /** Direction the safe opens toward, degrees clockwise from up. */
      openingDirectionDeg?: number;
    }
  | { id: string; kind: 'storage_heavy'; polygon: Polygon };

export type FurnitureKind = FurnitureItem['kind'];

export interface Road {
  id: string;
  centerline: Segment;
  /** True when the road dead-ends into the plot (T-junction thrust). */
  deadEnd: boolean;
}

export interface Surroundings {
  plot?: Polygon;
  roads?: Road[];
  /** Ground slope: the downhill direction, degrees clockwise from up. */
  slope?: { downhillDirectionDeg: number };
}

export interface Floor {
  level: number;
  /** Outer boundary of the built footprint; derivable from rooms if absent. */
  footprint?: Polygon;
  /** Structural layer — always present. */
  rooms: Room[];
  fixtures: Fixture[];
  /** OPTIONAL layer — may be empty; absence must never be penalized. */
  furniture: FurnitureItem[];
  surroundings?: Surroundings;
}

export interface PlanDocument {
  /** Semver; bumps require a migration in serialize.ts. */
  schemaVersion: string;
  /** Stable UUID, supplied by the caller — plancore never generates ids. */
  id: string;
  meta: { title?: string; createdWith?: string };
  scale: Scale;
  /** Plan-space north vector: degrees clockwise from up; 0 = up. */
  north: { angleDeg: number };
  floors: Floor[];
}
