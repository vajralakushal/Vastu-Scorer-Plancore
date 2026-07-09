/**
 * Serialization, hand-rolled schema validation, and migrations.
 *
 * Determinism: `toJSON` emits a canonical form — object keys sorted
 * lexicographically, 2-space indentation, numbers via JSON.stringify (which
 * is fully specified by ECMA-262 and platform-independent). Identical
 * documents therefore serialize to identical bytes on every platform.
 */

import {
  ROOM_LABELS,
  SCHEMA_VERSION,
  type Fixture,
  type Floor,
  type FurnitureItem,
  type PlanDocument,
  type Point,
  type Polygon,
  type Road,
  type Room,
  type Scale,
  type Segment,
} from './types.js';

export class PlanValidationError extends Error {
  constructor(public readonly errors: readonly string[]) {
    super(`Invalid PlanDocument:\n- ${errors.join('\n- ')}`);
    this.name = 'PlanValidationError';
  }
}

/** JSON.stringify with lexicographically sorted object keys, recursively. */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(sortValue(value), null, 2);
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const v = record[key];
      if (v !== undefined) out[key] = sortValue(v);
    }
    return out;
  }
  return value;
}

export function toJSON(doc: PlanDocument): string {
  return canonicalStringify(doc);
}

export function fromJSON(json: string): PlanDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new PlanValidationError([`not valid JSON: ${(e as Error).message}`]);
  }
  const migrated = migrate(raw);
  const result = validatePlanDocument(migrated);
  if (!result.ok) throw new PlanValidationError(result.errors);
  return result.doc;
}

/**
 * Migration hook, keyed on schemaVersion. Each entry migrates from its key
 * version to the next; migrations are applied in sequence until the current
 * SCHEMA_VERSION is reached. 0.1.0 is the initial schema — no migrations yet.
 */
const MIGRATIONS: Record<string, (doc: unknown) => unknown> = {};

export function migrate(raw: unknown): unknown {
  if (raw === null || typeof raw !== 'object') return raw;
  let doc = raw as Record<string, unknown>;
  let guard = 0;
  while (
    typeof doc['schemaVersion'] === 'string' &&
    doc['schemaVersion'] !== SCHEMA_VERSION
  ) {
    const step = MIGRATIONS[doc['schemaVersion']];
    if (!step) break; // validation will report the unknown version
    doc = step(doc) as Record<string, unknown>;
    if (++guard > 100) {
      throw new PlanValidationError(['migration loop detected']);
    }
  }
  return doc;
}

export type ValidationResult =
  | { ok: true; doc: PlanDocument }
  | { ok: false; errors: string[] };

export function validatePlanDocument(value: unknown): ValidationResult {
  const errors: string[] = [];
  const v = new Validator(errors);
  const doc = v.document(value);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, doc: doc as PlanDocument };
}

class Validator {
  constructor(private readonly errors: string[]) {}

  private fail(path: string, message: string): undefined {
    this.errors.push(`${path}: ${message}`);
    return undefined;
  }

  private obj(value: unknown, path: string): Record<string, unknown> | undefined {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return this.fail(path, 'expected an object');
    }
    return value as Record<string, unknown>;
  }

  private str(value: unknown, path: string): string | undefined {
    if (typeof value !== 'string' || value.length === 0) {
      return this.fail(path, 'expected a non-empty string');
    }
    return value;
  }

  private num(value: unknown, path: string): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return this.fail(path, 'expected a finite number');
    }
    return value;
  }

  private arr(value: unknown, path: string): unknown[] | undefined {
    if (!Array.isArray(value)) return this.fail(path, 'expected an array');
    return value;
  }

  point(value: unknown, path: string): Point | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const x = this.num(o['x'], `${path}.x`);
    const y = this.num(o['y'], `${path}.y`);
    if (x === undefined || y === undefined) return undefined;
    return { x, y };
  }

  segment(value: unknown, path: string): Segment | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const a = this.point(o['a'], `${path}.a`);
    const b = this.point(o['b'], `${path}.b`);
    if (!a || !b) return undefined;
    return { a, b };
  }

  polygon(value: unknown, path: string): Polygon | undefined {
    const items = this.arr(value, path);
    if (!items) return undefined;
    if (items.length < 3) return this.fail(path, 'polygon needs >= 3 vertices');
    const points: Point[] = [];
    for (let i = 0; i < items.length; i++) {
      const p = this.point(items[i], `${path}[${i}]`);
      if (!p) return undefined;
      points.push(p);
    }
    const first = points[0]!;
    const last = points[points.length - 1]!;
    if (first.x === last.x && first.y === last.y) {
      return this.fail(path, 'polygon must not repeat its first vertex at the end');
    }
    return points;
  }

  scale(value: unknown, path: string): Scale | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    if (o['mode'] === 'none') return { mode: 'none' };
    if (o['mode'] === 'calibrated') {
      const upp = this.num(o['unitsPerPlanUnit'], `${path}.unitsPerPlanUnit`);
      const unit = o['unit'];
      if (unit !== 'mm' && unit !== 'cm' && unit !== 'm' && unit !== 'in' && unit !== 'ft') {
        return this.fail(`${path}.unit`, 'expected one of mm|cm|m|in|ft');
      }
      if (upp === undefined) return undefined;
      if (upp <= 0) return this.fail(`${path}.unitsPerPlanUnit`, 'must be > 0');
      return { mode: 'calibrated', unitsPerPlanUnit: upp, unit };
    }
    return this.fail(`${path}.mode`, "expected 'none' or 'calibrated'");
  }

  room(value: unknown, path: string): Room | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const id = this.str(o['id'], `${path}.id`);
    const polygon = this.polygon(o['polygon'], `${path}.polygon`);
    const label = o['label'];
    if (!(ROOM_LABELS as readonly string[]).includes(label as string)) {
      return this.fail(`${path}.label`, `unknown room label ${JSON.stringify(label)}`);
    }
    if (!id || !polygon) return undefined;
    const room: Room = { id, polygon, label: label as Room['label'] };
    if (o['labelText'] !== undefined) {
      const t = this.str(o['labelText'], `${path}.labelText`);
      if (t === undefined) return undefined;
      room.labelText = t;
    }
    if (o['height'] !== undefined) {
      const h = this.num(o['height'], `${path}.height`);
      if (h === undefined) return undefined;
      room.height = h;
    }
    return room;
  }

  fixture(value: unknown, path: string): Fixture | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const id = this.str(o['id'], `${path}.id`);
    if (!id) return undefined;
    switch (o['kind']) {
      case 'door': {
        const segment = this.segment(o['segment'], `${path}.segment`);
        if (!segment) return undefined;
        const f: Fixture = { id, kind: 'door', segment };
        if (o['mainEntrance'] !== undefined) {
          if (typeof o['mainEntrance'] !== 'boolean') {
            return this.fail(`${path}.mainEntrance`, 'expected a boolean');
          }
          f.mainEntrance = o['mainEntrance'];
        }
        if (o['swing'] !== undefined) {
          const swing = o['swing'];
          if (swing !== 'a-left' && swing !== 'a-right' && swing !== 'b-left' && swing !== 'b-right') {
            return this.fail(`${path}.swing`, 'expected a-left|a-right|b-left|b-right');
          }
          f.swing = swing;
        }
        return f;
      }
      case 'window':
      case 'opening': {
        const segment = this.segment(o['segment'], `${path}.segment`);
        if (!segment) return undefined;
        return { id, kind: o['kind'], segment };
      }
      case 'staircase': {
        const polygon = this.polygon(o['polygon'], `${path}.polygon`);
        if (!polygon) return undefined;
        const f: Fixture = { id, kind: 'staircase', polygon };
        if (o['rotation'] !== undefined) {
          if (o['rotation'] !== 'clockwise' && o['rotation'] !== 'counterclockwise') {
            return this.fail(`${path}.rotation`, "expected 'clockwise' or 'counterclockwise'");
          }
          f.rotation = o['rotation'];
        }
        return f;
      }
      case 'column':
      case 'water_source': {
        const point = this.point(o['point'], `${path}.point`);
        if (!point) return undefined;
        return { id, kind: o['kind'], point };
      }
      default:
        return this.fail(`${path}.kind`, `unknown fixture kind ${JSON.stringify(o['kind'])}`);
    }
  }

  furniture(value: unknown, path: string): FurnitureItem | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const id = this.str(o['id'], `${path}.id`);
    if (!id) return undefined;
    switch (o['kind']) {
      case 'bed': {
        const polygon = this.polygon(o['polygon'], `${path}.polygon`);
        const head = this.num(o['headDirectionDeg'], `${path}.headDirectionDeg`);
        if (!polygon || head === undefined) return undefined;
        return { id, kind: 'bed', polygon, headDirectionDeg: head };
      }
      case 'safe': {
        const polygon = this.polygon(o['polygon'], `${path}.polygon`);
        if (!polygon) return undefined;
        const f: FurnitureItem = { id, kind: 'safe', polygon };
        if (o['openingDirectionDeg'] !== undefined) {
          const d = this.num(o['openingDirectionDeg'], `${path}.openingDirectionDeg`);
          if (d === undefined) return undefined;
          f.openingDirectionDeg = d;
        }
        return f;
      }
      case 'storage_heavy': {
        const polygon = this.polygon(o['polygon'], `${path}.polygon`);
        if (!polygon) return undefined;
        return { id, kind: 'storage_heavy', polygon };
      }
      default:
        return this.fail(`${path}.kind`, `unknown furniture kind ${JSON.stringify(o['kind'])}`);
    }
  }

  road(value: unknown, path: string): Road | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const id = this.str(o['id'], `${path}.id`);
    const centerline = this.segment(o['centerline'], `${path}.centerline`);
    if (typeof o['deadEnd'] !== 'boolean') {
      return this.fail(`${path}.deadEnd`, 'expected a boolean');
    }
    if (!id || !centerline) return undefined;
    return { id, centerline, deadEnd: o['deadEnd'] };
  }

  floor(value: unknown, path: string): Floor | undefined {
    const o = this.obj(value, path);
    if (!o) return undefined;
    const level = this.num(o['level'], `${path}.level`);
    if (level === undefined || !Number.isInteger(level)) {
      return this.fail(`${path}.level`, 'expected an integer');
    }
    const roomsRaw = this.arr(o['rooms'], `${path}.rooms`);
    const fixturesRaw = this.arr(o['fixtures'], `${path}.fixtures`);
    const furnitureRaw = this.arr(o['furniture'], `${path}.furniture`);
    if (!roomsRaw || !fixturesRaw || !furnitureRaw) return undefined;

    const rooms: Room[] = [];
    const roomIds = new Set<string>();
    for (let i = 0; i < roomsRaw.length; i++) {
      const room = this.room(roomsRaw[i], `${path}.rooms[${i}]`);
      if (!room) return undefined;
      if (roomIds.has(room.id)) {
        return this.fail(`${path}.rooms[${i}].id`, `duplicate room id '${room.id}'`);
      }
      roomIds.add(room.id);
      rooms.push(room);
    }
    const fixtures: Fixture[] = [];
    const fixtureIds = new Set<string>();
    for (let i = 0; i < fixturesRaw.length; i++) {
      const fixture = this.fixture(fixturesRaw[i], `${path}.fixtures[${i}]`);
      if (!fixture) return undefined;
      if (fixtureIds.has(fixture.id)) {
        return this.fail(`${path}.fixtures[${i}].id`, `duplicate fixture id '${fixture.id}'`);
      }
      fixtureIds.add(fixture.id);
      fixtures.push(fixture);
    }
    let mainEntranceCount = 0;
    for (const f of fixtures) {
      if (f.kind === 'door' && f.mainEntrance) mainEntranceCount++;
    }
    if (mainEntranceCount > 1) {
      return this.fail(`${path}.fixtures`, 'at most one door may be the main entrance');
    }
    const furniture: FurnitureItem[] = [];
    const furnitureIds = new Set<string>();
    for (let i = 0; i < furnitureRaw.length; i++) {
      const item = this.furniture(furnitureRaw[i], `${path}.furniture[${i}]`);
      if (!item) return undefined;
      if (furnitureIds.has(item.id)) {
        return this.fail(`${path}.furniture[${i}].id`, `duplicate furniture id '${item.id}'`);
      }
      furnitureIds.add(item.id);
      furniture.push(item);
    }

    const floor: Floor = { level, rooms, fixtures, furniture };
    if (o['footprint'] !== undefined) {
      const footprint = this.polygon(o['footprint'], `${path}.footprint`);
      if (!footprint) return undefined;
      floor.footprint = footprint;
    }
    if (o['surroundings'] !== undefined) {
      const s = this.obj(o['surroundings'], `${path}.surroundings`);
      if (!s) return undefined;
      const surroundings: NonNullable<Floor['surroundings']> = {};
      if (s['plot'] !== undefined) {
        const plot = this.polygon(s['plot'], `${path}.surroundings.plot`);
        if (!plot) return undefined;
        surroundings.plot = plot;
      }
      if (s['roads'] !== undefined) {
        const roadsRaw = this.arr(s['roads'], `${path}.surroundings.roads`);
        if (!roadsRaw) return undefined;
        const roads: Road[] = [];
        for (let i = 0; i < roadsRaw.length; i++) {
          const road = this.road(roadsRaw[i], `${path}.surroundings.roads[${i}]`);
          if (!road) return undefined;
          roads.push(road);
        }
        surroundings.roads = roads;
      }
      if (s['slope'] !== undefined) {
        const slopeObj = this.obj(s['slope'], `${path}.surroundings.slope`);
        if (!slopeObj) return undefined;
        const d = this.num(
          slopeObj['downhillDirectionDeg'],
          `${path}.surroundings.slope.downhillDirectionDeg`,
        );
        if (d === undefined) return undefined;
        surroundings.slope = { downhillDirectionDeg: d };
      }
      floor.surroundings = surroundings;
    }
    return floor;
  }

  document(value: unknown): PlanDocument | undefined {
    const o = this.obj(value, 'document');
    if (!o) return undefined;
    const schemaVersion = this.str(o['schemaVersion'], 'document.schemaVersion');
    if (schemaVersion !== undefined && schemaVersion !== SCHEMA_VERSION) {
      return this.fail(
        'document.schemaVersion',
        `unsupported version '${schemaVersion}' (no migration path to ${SCHEMA_VERSION})`,
      );
    }
    const id = this.str(o['id'], 'document.id');
    const metaObj = this.obj(o['meta'], 'document.meta');
    const scale = this.scale(o['scale'], 'document.scale');
    const northObj = this.obj(o['north'], 'document.north');
    const floorsRaw = this.arr(o['floors'], 'document.floors');
    if (!schemaVersion || !id || !metaObj || !scale || !northObj || !floorsRaw) {
      return undefined;
    }
    const angleDeg = this.num(northObj['angleDeg'], 'document.north.angleDeg');
    if (angleDeg === undefined) return undefined;
    const meta: PlanDocument['meta'] = {};
    if (metaObj['title'] !== undefined) {
      const t = this.str(metaObj['title'], 'document.meta.title');
      if (t === undefined) return undefined;
      meta.title = t;
    }
    if (metaObj['createdWith'] !== undefined) {
      const c = this.str(metaObj['createdWith'], 'document.meta.createdWith');
      if (c === undefined) return undefined;
      meta.createdWith = c;
    }
    if (floorsRaw.length === 0) return this.fail('document.floors', 'at least one floor required');
    const floors: Floor[] = [];
    const levels = new Set<number>();
    for (let i = 0; i < floorsRaw.length; i++) {
      const floor = this.floor(floorsRaw[i], `document.floors[${i}]`);
      if (!floor) return undefined;
      if (levels.has(floor.level)) {
        return this.fail(`document.floors[${i}].level`, `duplicate floor level ${floor.level}`);
      }
      levels.add(floor.level);
      floors.push(floor);
    }
    return { schemaVersion, id, meta, scale, north: { angleDeg }, floors };
  }
}
