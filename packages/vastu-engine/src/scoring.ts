/**
 * Runtime implementations for every `scoring:` value in vastu-rules.md.
 * The build-time codegen fails if a rule names a function not in this
 * registry, and rules.test.ts asserts registry/corpus agreement.
 *
 * Determinism: all aggregations iterate items pre-sorted by id (the context
 * builder sorts). Reason strings are template-generated with fixed decimal
 * formatting — they are part of the determinism contract.
 */

import {
  area,
  distancePointToSegment,
  minAreaBoundingRect,
  polygonRectIntersectionArea,
  segmentLength,
} from 'plancore';
import type { Point, Polygon } from 'plancore';
import {
  COLUMN_PADA_COVERAGE,
  CORNER_CUT_WEIGHT_NE,
  CORNER_CUT_WEIGHT_OTHER,
  DENSITY_GRADIENT_K,
  EXTERIOR_TOL_PADAS,
  FRACTION_EPS,
  NEUTRAL_PADA_SCORE,
  ROAD_THRUST_SCORES,
  SLOPE_OTHER_SCORE,
  degStr,
  parsePadaValue,
  pct,
  round,
} from './constants.js';
import { footprintCentroid, sector4, sector8, type CompassContext, type ZoneFractions } from './grid.js';
import { DOOR_PADAS } from './rules.generated.js';
import type { RuleSpec, Zone } from './rules-schema.js';

export interface Outcome {
  applicable: boolean;
  satisfaction?: number;
  reasons: string[];
}

export type ScoringFn = (rule: RuleSpec, ctx: CompassContext) => Outcome;

const inapplicable = (reason: string): Outcome => ({ applicable: false, reasons: [reason] });

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function zonesOf(params: Record<string, unknown>, key: string): Zone[] {
  const raw = params[key];
  return Array.isArray(raw) ? (raw as Zone[]) : [];
}

function sumZones(fractions: ZoneFractions, zones: Zone[]): number {
  let sum = 0;
  for (const zone of zones) sum += fractions[zone] ?? 0;
  return sum;
}

interface SectorItem {
  id: string;
  name: string;
  fractions: ZoneFractions;
}

/** Collects the items a sector-graded rule's applies_to selector targets. */
function collectSectorItems(rule: RuleSpec, ctx: CompassContext): SectorItem[] {
  const items: SectorItem[] = [];
  const roomsMatch = /^rooms\[([^\]]+)\]$/.exec(rule.appliesTo);
  if (roomsMatch) {
    const labels = roomsMatch[1]!.split(',').map((s) => s.trim());
    for (const room of ctx.rooms) {
      if (labels.includes(room.label)) {
        items.push({ id: room.id, name: room.label, fractions: ctx.zoneFractions(room.grid) });
      }
    }
    return items;
  }
  const featMatch = /^features\[([^\]]+)\]$/.exec(rule.appliesTo);
  if (featMatch) {
    const kinds = featMatch[1]!.split(',').map((s) => s.trim());
    if (kinds.includes('staircase')) {
      for (const f of ctx.fixtures) {
        if (f.kind === 'staircase' && f.gridPolygon) {
          items.push({ id: f.id, name: 'staircase', fractions: ctx.zoneFractions(f.gridPolygon) });
        }
      }
    }
    if (kinds.includes('water_source')) {
      for (const f of ctx.fixtures) {
        if (f.kind === 'water_source' && f.gridPoint) {
          items.push({ id: f.id, name: 'water source', fractions: oneHot(ctx.pointZone(f.gridPoint)) });
        }
      }
    }
    if (kinds.includes('safe') || kinds.includes('treasury')) {
      for (const f of ctx.furniture) {
        if (f.kind === 'safe') {
          items.push({ id: f.id, name: 'safe', fractions: ctx.zoneFractions(f.grid) });
        }
      }
    }
  }
  return items;
}

function oneHot(zone: Zone): ZoneFractions {
  const fractions = {
    N: 0, NE: 0, E: 0, SE: 0, S: 0, SW: 0, W: 0, NW: 0, C: 0,
  } as ZoneFractions;
  fractions[zone] = 1;
  return fractions;
}

interface ExteriorOpening {
  id: string;
  kind: 'door' | 'window';
  mainEntrance: boolean;
  mid: Point;
  length: number;
}

/** Doors/windows whose midpoint lies within tolerance of the footprint boundary. */
function exteriorOpenings(ctx: CompassContext): ExteriorOpening[] {
  const tol = EXTERIOR_TOL_PADAS * ctx.grid.pada;
  const boundary = ctx.footprintGrid;
  const openings: ExteriorOpening[] = [];
  for (const f of ctx.fixtures) {
    if ((f.kind === 'door' || f.kind === 'window') && f.gridMid) {
      let minDist = Infinity;
      for (let i = 0; i < boundary.length; i++) {
        const d = distancePointToSegment(f.gridMid, {
          a: boundary[i]!,
          b: boundary[(i + 1) % boundary.length]!,
        });
        if (d < minDist) minDist = d;
      }
      if (minDist <= tol) {
        openings.push({
          id: f.id,
          kind: f.kind,
          mainEntrance: f.kind === 'door' && f.mainEntrance === true,
          mid: f.gridMid,
          length: segmentLength(f.segment),
        });
      }
    }
  }
  return openings;
}

type Wall = 'N' | 'E' | 'S' | 'W';

/** Nearest bbox side to a grid-space point; ties resolve N, E, S, W. */
function wallOf(ctx: CompassContext, p: Point): Wall {
  const { bbox } = ctx.grid;
  const candidates: Array<[Wall, number]> = [
    ['N', Math.abs(p.y - bbox.y0)],
    ['E', Math.abs(p.x - bbox.x1)],
    ['S', Math.abs(p.y - bbox.y1)],
    ['W', Math.abs(p.x - bbox.x0)],
  ];
  let best = candidates[0]!;
  for (const c of candidates) if (c[1] < best[1]) best = c;
  return best[0];
}

/**
 * The 32-outer-deity ring mapped onto the 9x9 grid's boundary padas, per
 * wall, index 0..8 (corner padas shared between walls). Order: clockwise
 * from Isha at the NE corner (vastu-rules.md §8; ascii-normalized names).
 */
const WALL_PADAS: Record<Wall, readonly string[]> = {
  // North wall, west→east (col 0..8)
  N: ['vayu', 'naga', 'mukhya', 'bhallata', 'soma', 'bhujaga', 'aditi', 'diti', 'isha'],
  // East wall, north→south (row 0..8)
  E: ['isha', 'parjanya', 'jayanta', 'indra', 'surya', 'satya', 'bhrisha', 'antariksha', 'agni'],
  // South wall, west→east (col 0..8; ring runs east→west here)
  S: ['pitri', 'mriga', 'bhringaraja', 'gandharva', 'yama', 'grihakshata', 'vitatha', 'pushan', 'agni'],
  // West wall, north→south (row 0..8; ring runs south→north here)
  W: ['vayu', 'roga', 'shosha', 'asura', 'varuna', 'pushpadanta', 'sugriva', 'dauvarika', 'pitri'],
};

function padaIndexOnWall(ctx: CompassContext, wall: Wall, p: Point): number {
  const { bbox, padaW, padaH } = ctx.grid;
  const along = wall === 'N' || wall === 'S'
    ? (p.x - bbox.x0) / padaW
    : (p.y - bbox.y0) / padaH;
  return Math.min(8, Math.max(0, Math.floor(along)));
}

function findMainEntrance(ctx: CompassContext): ExteriorOpening | undefined {
  return exteriorOpenings(ctx).find((o) => o.mainEntrance);
}

// ---------------------------------------------------------------------------
// Scoring functions
// ---------------------------------------------------------------------------

const sectorGraded: ScoringFn = (rule, ctx) => {
  const items = collectSectorItems(rule, ctx);
  if (items.length === 0) {
    return inapplicable(`No ${rule.appliesTo} present in this plan.`);
  }
  const ideal = zonesOf(rule.params, 'ideal');
  const acceptable = zonesOf(rule.params, 'acceptable');
  const forbidden = zonesOf(rule.params, 'forbidden');
  const fatal = rule.params['forbidden_is_fatal'] === true;
  const reasons: string[] = [];
  let total = 0;
  for (const item of items) {
    const inIdeal = sumZones(item.fractions, ideal);
    const inAcceptable = sumZones(item.fractions, acceptable);
    const inForbidden = sumZones(item.fractions, forbidden);
    let s: number;
    if (fatal && inForbidden > FRACTION_EPS) {
      s = 0;
      reasons.push(
        `${item.name} '${item.id}' is ${pct(inForbidden)} in forbidden zones (${forbidden.join('/')}) — fatal, s = 0.`,
      );
    } else {
      s = clamp01(inIdeal + 0.5 * inAcceptable);
      const parts = [`${pct(inIdeal)} in ideal (${ideal.join('/') || 'none'})`];
      if (acceptable.length > 0) parts.push(`${pct(inAcceptable)} in acceptable (${acceptable.join('/')})`);
      if (forbidden.length > 0) parts.push(`${pct(inForbidden)} in forbidden (${forbidden.join('/')})`);
      reasons.push(`${item.name} '${item.id}': ${parts.join(', ')}.`);
    }
    total += s;
  }
  return { applicable: true, satisfaction: total / items.length, reasons };
};

const overlapPenalty: ScoringFn = (rule, ctx) => {
  const zone = (rule.params['zone'] as Zone) ?? 'C';
  // Display name for the center zone in reason strings — the rules file owns
  // the cosmology ("Brahmasthana" for vastu, "taiji" for feng shui).
  const centerName = String(rule.params['center_name'] ?? 'Brahmasthana');
  const rect = ctx.zoneRect(zone);
  const zoneArea = (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
  if (zoneArea <= 0) return inapplicable('Degenerate grid; central zone has no area.');
  const reasons: string[] = [];

  // Fatal occupants: toilet rooms; staircases (fixtures or staircase rooms).
  const fatalKinds = (rule.params['fatal_occupants'] as string[]) ?? [];
  for (const room of ctx.rooms) {
    const isToilet = fatalKinds.includes('toilet') && room.label === 'toilet';
    const isStair = fatalKinds.includes('staircase') && room.label === 'staircase_room';
    if (!isToilet && !isStair) continue;
    const frac = ctx.zoneFractions(room.grid)[zone] ?? 0;
    if (frac > FRACTION_EPS) {
      return {
        applicable: true,
        satisfaction: 0,
        reasons: [`${room.label} '${room.id}' overlaps the ${centerName} (${pct(frac)} of the room) — fatal occupant, s = 0.`],
      };
    }
  }
  if (fatalKinds.includes('staircase')) {
    for (const f of ctx.fixtures) {
      if (f.kind === 'staircase' && f.gridPolygon) {
        const frac = ctx.zoneFractions(f.gridPolygon)[zone] ?? 0;
        if (frac > FRACTION_EPS) {
          return {
            applicable: true,
            satisfaction: 0,
            reasons: [`staircase '${f.id}' overlaps the ${centerName} (${pct(frac)} of it) — fatal occupant, s = 0.`],
          };
        }
      }
    }
  }

  // Penalized occupants cover fraction f of the central zone; s = 1 - f.
  // Interior walls are not modeled in the MVP document model (documented in
  // docs/DECISIONS.md); columns are charged as one pada each.
  const penalized = (rule.params['penalized_occupants'] as string[]) ?? [];
  let covered = 0;
  if (penalized.includes('kitchen')) {
    for (const room of ctx.rooms) {
      if (room.label === 'kitchen') {
        const a = (ctx.zoneFractions(room.grid)[zone] ?? 0) * area(room.grid);
        if (a > 0) {
          covered += a;
          reasons.push(`kitchen '${room.id}' covers ${pct(a / zoneArea)} of the central zone.`);
        }
      }
    }
  }
  if (penalized.includes('storage_heavy')) {
    for (const item of ctx.furniture) {
      if (item.kind === 'storage_heavy') {
        const a = (ctx.zoneFractions(item.grid)[zone] ?? 0) * area(item.grid);
        if (a > 0) {
          covered += a;
          reasons.push(`heavy storage '${item.id}' covers ${pct(a / zoneArea)} of the central zone.`);
        }
      }
    }
  }
  if (penalized.includes('column')) {
    const padaArea = ctx.grid.padaW * ctx.grid.padaH;
    for (const f of ctx.fixtures) {
      if (f.kind === 'column' && f.gridPoint && ctx.pointZone(f.gridPoint) === zone) {
        covered += COLUMN_PADA_COVERAGE * padaArea;
        reasons.push(`column '${f.id}' stands in the central zone (charged as ${COLUMN_PADA_COVERAGE} pada).`);
      }
    }
  }
  const f = clamp01(covered / zoneArea);
  if (reasons.length === 0) reasons.push(`${centerName} is unburdened by penalized occupants.`);
  return { applicable: true, satisfaction: 1 - f, reasons };
};

const angleGraded: ScoringFn = (rule, ctx) => {
  const maxPenalty = typeof rule.params['max_penalty_angle_deg'] === 'number'
    ? (rule.params['max_penalty_angle_deg'] as number)
    : 45;
  const theta = Math.abs(ctx.grid.deviationDeg);
  const s = 1 - Math.min(theta, maxPenalty) / maxPenalty;
  return {
    applicable: true,
    satisfaction: s,
    reasons: [`Dominant wall axis deviates ${degStr(theta)} from cardinal.`],
  };
};

const pointClearanceAvg: ScoringFn = (rule, ctx) => {
  const columns = ctx.fixtures.filter((f) => f.kind === 'column' && f.gridPoint);
  if (columns.length === 0) {
    return inapplicable('No structural point elements (columns) encoded in this plan.');
  }
  const radius = parsePadaValue(rule.params['clearance_radius'] ?? '0.25_pada') * ctx.grid.pada;
  // The nine maha-marma points, taken as the corner/edge-midpoint/center
  // intersections of the Brahmasthana (grid lines 3, 4.5, 6 in pada units).
  // This is the engine's documented deterministic approximation pending the
  // §9.7 verification of the vamsa diagonal endpoints.
  const { bbox, padaW, padaH } = ctx.grid;
  const marks: Point[] = [];
  for (const gy of [3, 4.5, 6]) {
    for (const gx of [3, 4.5, 6]) {
      marks.push({ x: bbox.x0 + gx * padaW, y: bbox.y0 + gy * padaH });
    }
  }
  let clear = 0;
  const reasons: string[] = [];
  for (let i = 0; i < marks.length; i++) {
    const marma = marks[i]!;
    let pierced: string | null = null;
    for (const col of columns) {
      const d = Math.hypot(col.gridPoint!.x - marma.x, col.gridPoint!.y - marma.y);
      if (d <= radius) {
        pierced = col.id;
        break;
      }
    }
    if (pierced) {
      reasons.push(`Marma point ${i + 1}/9 is pierced by column '${pierced}'.`);
    } else {
      clear++;
    }
  }
  if (reasons.length === 0) reasons.push('All nine maha-marma points are clear of columns.');
  return { applicable: true, satisfaction: clear / 9, reasons };
};

const densityGradient: ScoringFn = (rule, ctx) => {
  const { bbox } = ctx.grid;
  const xc = (bbox.x0 + bbox.x1) / 2;
  const yc = (bbox.y0 + bbox.y1) / 2;
  const swRect = { x0: bbox.x0, x1: xc, y0: yc, y1: bbox.y1 };
  const neRect = { x0: xc, x1: bbox.x1, y0: bbox.y0, y1: yc };
  const quadArea = (xc - bbox.x0) * (bbox.y1 - yc);
  if (quadArea <= 0) return inapplicable('Degenerate footprint; quadrants have no area.');

  // "Heavy mass" proxies (docs/DECISIONS.md): storage/staircase/garage
  // rooms, staircase fixtures, heavy-storage furniture.
  const heavyPolys: Array<{ id: string; poly: Polygon }> = [];
  for (const room of ctx.rooms) {
    if (room.label === 'storage' || room.label === 'staircase_room' || room.label === 'garage') {
      heavyPolys.push({ id: room.id, poly: room.grid });
    }
  }
  for (const f of ctx.fixtures) {
    if (f.kind === 'staircase' && f.gridPolygon) heavyPolys.push({ id: f.id, poly: f.gridPolygon });
  }
  for (const item of ctx.furniture) {
    if (item.kind === 'storage_heavy') heavyPolys.push({ id: item.id, poly: item.grid });
  }

  let swMass = 0;
  let neMass = 0;
  for (const { poly } of heavyPolys) {
    swMass += rectOverlap(poly, swRect);
    neMass += rectOverlap(poly, neRect);
  }
  const dSW = swMass / quadArea;
  const dNE = neMass / quadArea;
  const s = clamp01(0.5 + DENSITY_GRADIENT_K * (dSW - dNE));
  const reasons = heavyPolys.length === 0
    ? ['No heavy-mass elements encoded; gradient is neutral (s = 0.5).']
    : [`Heavy-mass density: SW quadrant ${pct(dSW)}, NE quadrant ${pct(dNE)}.`];
  return { applicable: true, satisfaction: s, reasons };
};

function rectOverlap(poly: Polygon, rect: { x0: number; y0: number; x1: number; y1: number }): number {
  return polygonRectIntersectionArea(poly, rect);
}

const sectorGradedOrientation: ScoringFn = (rule, ctx) => {
  const beds = ctx.furniture.filter((f) => f.kind === 'bed');
  if (beds.length === 0) {
    return inapplicable('No bed with encoded orientation in this plan.');
  }
  const ideal = zonesOf(rule.params, 'ideal_head');
  const acceptable = zonesOf(rule.params, 'acceptable_head');
  const forbidden = zonesOf(rule.params, 'forbidden_head');
  const fatal = rule.params['forbidden_is_fatal'] === true;
  const reasons: string[] = [];
  let total = 0;
  for (const bed of beds) {
    if (bed.kind !== 'bed') continue;
    const compass = ctx.compassDeg(bed.headDirectionDeg);
    const sector = sector4(compass);
    let s: number;
    if (forbidden.includes(sector)) {
      s = 0;
      reasons.push(
        `bed '${bed.id}' head points ${sector} (forbidden${fatal ? ', fatal' : ''}) — s = 0.`,
      );
    } else if (ideal.includes(sector)) {
      s = 1;
      reasons.push(`bed '${bed.id}' head points ${sector} (ideal).`);
    } else if (acceptable.includes(sector)) {
      s = 0.5;
      reasons.push(`bed '${bed.id}' head points ${sector} (acceptable).`);
    } else {
      s = 0;
      reasons.push(`bed '${bed.id}' head points ${sector} (neither ideal nor acceptable).`);
    }
    total += s;
  }
  return { applicable: true, satisfaction: total / beds.length, reasons };
};

const padaTableLookup: ScoringFn = (rule, ctx) => {
  const entrance = findMainEntrance(ctx);
  if (!entrance) {
    return inapplicable('No main entrance marked on an exterior wall.');
  }
  const wall = wallOf(ctx, entrance.mid);
  const index = padaIndexOnWall(ctx, wall, entrance.mid);
  const pada = WALL_PADAS[wall][index]!;
  const auspicious = DOOR_PADAS[wall].auspicious.map((n) => n.replace(/_adjacent$/, ''));
  const hit = auspicious.includes(pada);
  const s = hit ? 1 : NEUTRAL_PADA_SCORE;
  return {
    applicable: true,
    satisfaction: s,
    reasons: [
      `Main entrance on the ${wall} wall, pada '${pada}' (${hit ? 'auspicious' : 'not in the auspicious set'} per §8 table, verification [${DOOR_PADAS.verification}]).`,
    ],
  };
};

const directionPreference: ScoringFn = (rule, ctx) => {
  const entrance = findMainEntrance(ctx);
  if (!entrance) {
    return inapplicable('No main entrance marked on an exterior wall.');
  }
  const wall = wallOf(ctx, entrance.mid);
  const order = (rule.params['preference_order'] as string[]) ?? [];
  const scores = (rule.params['scores'] as number[]) ?? [];
  const index = order.indexOf(wall);
  const s = index >= 0 && typeof scores[index] === 'number' ? scores[index]! : 0;
  return {
    applicable: true,
    satisfaction: s,
    reasons: [`Main entrance faces ${wall} (preference ${order.join(' > ')}).`],
  };
};

/** Binary predicates, keyed by the EXACT predicate string in the rule file. */
const PREDICATES: Record<string, ScoringFn> = {
  'stair_rotation == clockwise': (_rule, ctx) => {
    const stairs = ctx.fixtures.filter((f) => f.kind === 'staircase' && f.rotation !== undefined);
    if (stairs.length === 0) {
      return inapplicable('No staircase with encoded rotation direction.');
    }
    let clockwise = 0;
    for (const s of stairs) {
      if (s.kind === 'staircase' && s.rotation === 'clockwise') clockwise++;
    }
    return {
      applicable: true,
      satisfaction: clockwise / stairs.length,
      reasons: [`${clockwise} of ${stairs.length} staircase(s) ascend clockwise.`],
    };
  },
  'not collinear(main_entrance, rear_door, tol=0.5_pada)': (_rule, ctx) => {
    const openings = exteriorOpenings(ctx).filter((o) => o.kind === 'door');
    const main = openings.find((o) => o.mainEntrance);
    const others = openings.filter((o) => !o.mainEntrance);
    if (!main || others.length === 0) {
      return inapplicable('Fewer than two exterior doors encoded.');
    }
    const tolX = 0.5 * ctx.grid.padaW;
    const tolY = 0.5 * ctx.grid.padaH;
    for (const other of others) {
      const dx = Math.abs(other.mid.x - main.mid.x);
      const dy = Math.abs(other.mid.y - main.mid.y);
      if (dx <= tolX || dy <= tolY) {
        return {
          applicable: true,
          satisfaction: 0,
          reasons: [`Main entrance and door '${other.id}' are axially aligned (within 0.5 pada).`],
        };
      }
    }
    return {
      applicable: true,
      satisfaction: 1,
      reasons: ['No rear door is axially aligned with the main entrance.'],
    };
  },
};

const binary: ScoringFn = (rule, ctx) => {
  const predicate = String(rule.params['predicate'] ?? '');
  const impl = PREDICATES[predicate];
  if (!impl) {
    // Unreachable if codegen validation ran; fail loudly, never skip.
    throw new Error(`${rule.id}: binary predicate not implemented: '${predicate}'`);
  }
  return impl(rule, ctx);
};

const apertureRatioGraded: ScoringFn = (rule, ctx) => {
  const favored = (rule.params['favored_walls'] as string[]) ?? ['N', 'E'];
  const openings = exteriorOpenings(ctx);
  if (openings.length === 0) {
    return inapplicable('No exterior openings (doors/windows) encoded.');
  }
  let favoredLen = 0;
  let totalLen = 0;
  for (const o of openings) {
    const wall = wallOf(ctx, o.mid);
    totalLen += o.length;
    if (favored.includes(wall)) favoredLen += o.length;
  }
  if (totalLen <= 0) return inapplicable('Exterior openings have zero total length.');
  const s = favoredLen / totalLen;
  return {
    applicable: true,
    satisfaction: s,
    reasons: [`${pct(s)} of exterior aperture length is on the ${favored.join('/')} walls.`],
  };
};

const rectangularityGraded: ScoringFn = (rule, ctx) => {
  const softMax = typeof rule.params['aspect_ratio_soft_max'] === 'number'
    ? (rule.params['aspect_ratio_soft_max'] as number)
    : 2;
  const footprint = ctx.footprintGrid;
  const builtArea = ctx.hasExplicitFootprint
    ? area(footprint)
    : ctx.rooms.reduce((sum, r) => sum + area(r.grid), 0);
  const mar = minAreaBoundingRect(footprint);
  if (mar.area <= 0) return inapplicable('Degenerate footprint.');
  let s = clamp01(builtArea / mar.area);
  const reasons = [`Footprint fills ${pct(builtArea / mar.area)} of its minimum bounding rectangle.`];
  const longSide = Math.max(mar.width, mar.height);
  const shortSide = Math.min(mar.width, mar.height);
  if (shortSide > 0) {
    const aspect = longSide / shortSide;
    if (aspect > softMax) {
      s = clamp01(s * (softMax / aspect));
      reasons.push(`Aspect ratio ${round(aspect, 2)}:1 exceeds the soft maximum ${softMax}:1.`);
    }
  }
  return { applicable: true, satisfaction: s, reasons };
};

const cornerDeviation: ScoringFn = (rule, ctx) => {
  // Coverage of each corner 3x3 zone by the built footprint. Cuts are
  // detected; extensions beyond the bounding box cannot exist by
  // construction and are not modeled in the MVP (docs/DECISIONS.md).
  const worstCut = (rule.params['worst_cut'] as Zone) ?? 'NE';
  const corners: Zone[] = ['NE', 'NW', 'SE', 'SW'];
  const coverSource: Polygon[] = ctx.hasExplicitFootprint
    ? [ctx.footprintGrid]
    : ctx.rooms.map((r) => r.grid);
  const cuts: Partial<Record<Zone, number>> = {};
  for (const corner of corners) {
    const rect = ctx.zoneRect(corner);
    const zoneArea = (rect.x1 - rect.x0) * (rect.y1 - rect.y0);
    if (zoneArea <= 0) return inapplicable('Degenerate grid.');
    let covered = 0;
    for (const poly of coverSource) covered += rectOverlap(poly, rect);
    cuts[corner] = clamp01(1 - covered / zoneArea);
  }
  let weighted = 0;
  let weightSum = 0;
  const reasons: string[] = [];
  for (const corner of corners) {
    const w = corner === worstCut ? CORNER_CUT_WEIGHT_NE : CORNER_CUT_WEIGHT_OTHER;
    weighted += w * cuts[corner]!;
    weightSum += w;
    if (cuts[corner]! > FRACTION_EPS) {
      reasons.push(`${corner} corner is ${pct(cuts[corner]!)} cut.`);
    }
  }
  if (reasons.length === 0) reasons.push('All four corners are intact.');
  return { applicable: true, satisfaction: 1 - weighted / weightSum, reasons };
};

const ayadiModular: ScoringFn = () =>
  inapplicable('Ayadi scoring is disabled until v2 (requires calibrated real-world dimensions).');

const slopeDirectionGraded: ScoringFn = (rule, ctx) => {
  const slope = ctx.floor.surroundings?.slope;
  if (!slope) return inapplicable('No elevation/slope data encoded.');
  const ideal = zonesOf(rule.params, 'ideal_downhill');
  const worst = zonesOf(rule.params, 'worst_downhill');
  const sector = sector8(ctx.compassDeg(slope.downhillDirectionDeg));
  let s: number;
  if (ideal.includes(sector)) s = 1;
  else if (worst.includes(sector)) s = 0;
  else s = SLOPE_OTHER_SCORE;
  return {
    applicable: true,
    satisfaction: s,
    reasons: [`Ground slopes downhill toward ${sector}.`],
  };
};

const roadThrustGraded: ScoringFn = (_rule, ctx) => {
  const roads = ctx.floor.surroundings?.roads ?? [];
  if (roads.length === 0) return inapplicable('No surroundings/road data encoded.');
  const deadEnds = [...roads]
    .filter((r) => r.deadEnd)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (deadEnds.length === 0) {
    return {
      applicable: true,
      satisfaction: 1,
      reasons: ['No road dead-ends into the plot.'],
    };
  }
  const center = footprintCentroid(ctx);
  const reasons: string[] = [];
  let total = 0;
  for (const road of deadEnds) {
    const a = ctx.toGrid(road.centerline.a);
    const b = ctx.toGrid(road.centerline.b);
    const strike = Math.hypot(a.x - center.x, a.y - center.y) <= Math.hypot(b.x - center.x, b.y - center.y) ? a : b;
    // Direction from footprint center to the striking end, as compass angle.
    const angle = (Math.atan2(strike.x - center.x, -(strike.y - center.y)) * 180) / Math.PI;
    const sector = sector8(angle);
    const s = ROAD_THRUST_SCORES[sector];
    total += s;
    reasons.push(`Road '${road.id}' thrusts at the ${sector} (graded ${s}).`);
  }
  return { applicable: true, satisfaction: total / deadEnds.length, reasons };
};

export const SCORING_FUNCTIONS: Record<string, ScoringFn> = {
  sector_graded: sectorGraded,
  overlap_penalty: overlapPenalty,
  angle_graded: angleGraded,
  point_clearance_avg: pointClearanceAvg,
  density_gradient: densityGradient,
  sector_graded_orientation: sectorGradedOrientation,
  pada_table_lookup: padaTableLookup,
  direction_preference: directionPreference,
  binary,
  aperture_ratio_graded: apertureRatioGraded,
  rectangularity_graded: rectangularityGraded,
  corner_deviation: cornerDeviation,
  ayadi_modular: ayadiModular,
  slope_direction_graded: slopeDirectionGraded,
  road_thrust_graded: roadThrustGraded,
};
