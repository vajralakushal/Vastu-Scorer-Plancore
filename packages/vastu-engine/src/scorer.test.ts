import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalStringify, fromJSON } from 'plancore';
import type { PlanDocument, Point } from 'plancore';
import { scorePlanBase } from './report.js';
import { norm360 } from './grid.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, '..', '..', '..', 'fixtures');

function loadFixture(name: string): PlanDocument {
  return fromJSON(readFileSync(join(fixturesDir, `${name}.json`), 'utf8'));
}

/** Applies an exact point transform to every coordinate in the document. */
function mapPoints(doc: PlanDocument, fn: (p: Point) => Point): PlanDocument {
  const out = structuredClone(doc);
  const mapPoly = (poly: Point[]): Point[] => poly.map(fn);
  for (const floor of out.floors) {
    if (floor.footprint) floor.footprint = mapPoly(floor.footprint);
    for (const room of floor.rooms) room.polygon = mapPoly(room.polygon);
    for (const fixture of floor.fixtures) {
      if (fixture.kind === 'door' || fixture.kind === 'window' || fixture.kind === 'opening') {
        fixture.segment = { a: fn(fixture.segment.a), b: fn(fixture.segment.b) };
      } else if (fixture.kind === 'staircase') {
        fixture.polygon = mapPoly(fixture.polygon);
      } else {
        fixture.point = fn(fixture.point);
      }
    }
    for (const item of floor.furniture) item.polygon = mapPoly(item.polygon);
    if (floor.surroundings?.plot) floor.surroundings.plot = mapPoly(floor.surroundings.plot);
    if (floor.surroundings?.roads) {
      for (const road of floor.surroundings.roads) {
        road.centerline = { a: fn(road.centerline.a), b: fn(road.centerline.b) };
      }
    }
  }
  return out;
}

/** Exact 90° clockwise rotation of the drawing (no trig): (x,y) -> (S-y, x). */
function rotate90cw(doc: PlanDocument, size: number): PlanDocument {
  const out = mapPoints(doc, (p) => ({ x: size - p.y, y: p.x }));
  out.north.angleDeg = norm360(out.north.angleDeg + 90);
  for (const floor of out.floors) {
    for (const item of floor.furniture) {
      if (item.kind === 'bed') item.headDirectionDeg = norm360(item.headDirectionDeg + 90);
      if (item.kind === 'safe' && item.openingDirectionDeg !== undefined) {
        item.openingDirectionDeg = norm360(item.openingDirectionDeg + 90);
      }
    }
    if (floor.surroundings?.slope) {
      floor.surroundings.slope.downhillDirectionDeg = norm360(
        floor.surroundings.slope.downhillDirectionDeg + 90,
      );
    }
  }
  return out;
}

function satisfactionById(doc: PlanDocument): Map<string, { applicable: boolean; s: number | undefined }> {
  const report = scorePlanBase(doc);
  return new Map(report.rules.map((r) => [r.id, { applicable: r.applicable, s: r.satisfaction }]));
}

test('property: rotating geometry AND north together by 90° leaves scores unchanged', () => {
  for (const name of ['perfect', 'l-shaped', 'ne-toilet']) {
    const base = loadFixture(name);
    const rotated = rotate90cw(base, 90);
    const a = scorePlanBase(base);
    const b = scorePlanBase(rotated);
    assert.equal(a.canonical.score, b.canonical.score, `${name}: canonical`);
    assert.equal(a.contemporary.score, b.contemporary.score, `${name}: contemporary`);
    const sa = satisfactionById(base);
    const sb = satisfactionById(rotated);
    for (const [id, va] of sa) {
      const vb = sb.get(id)!;
      assert.equal(va.applicable, vb.applicable, `${name}/${id}: applicability`);
      if (va.s !== undefined && vb.s !== undefined) {
        assert.ok(Math.abs(va.s - vb.s) <= 1e-9, `${name}/${id}: ${va.s} vs ${vb.s}`);
      }
    }
  }
});

test('property: the committed rotated fixture equals the perfect plan, rule for rule', () => {
  const sa = satisfactionById(loadFixture('perfect'));
  const sb = satisfactionById(loadFixture('rotated'));
  for (const [id, va] of sa) {
    const vb = sb.get(id)!;
    assert.equal(va.applicable, vb.applicable, `${id}: applicability`);
    assert.equal(va.s, vb.s, `${id}: satisfaction`);
  }
});

test('property: removing the furniture layer changes only furniture-class rules', () => {
  const withFurniture = loadFixture('perfect');
  const without = structuredClone(withFurniture);
  without.floors[0]!.furniture = [];
  const a = scorePlanBase(withFurniture);
  const b = scorePlanBase(without);
  const byIdA = new Map(a.rules.map((r) => [r.id, r]));
  for (const rb of b.rules) {
    const ra = byIdA.get(rb.id)!;
    if (ra.inputClass === 'furniture') {
      assert.equal(rb.applicable, false, `${rb.id} should become inapplicable`);
    } else {
      assert.equal(rb.applicable, ra.applicable, `${rb.id}: applicability must not change`);
      assert.equal(rb.satisfaction, ra.satisfaction, `${rb.id}: satisfaction must not change`);
    }
  }
});

test('property: scale invariance — uniform scaling changes nothing', () => {
  const base = loadFixture('l-shaped');
  const scaled = mapPoints(base, (p) => ({ x: p.x * 3.7, y: p.y * 3.7 }));
  scaled.scale = { mode: 'calibrated', unitsPerPlanUnit: 10, unit: 'mm' };
  const a = scorePlanBase(base);
  const b = scorePlanBase(scaled);
  assert.equal(a.canonical.score, b.canonical.score);
  assert.equal(a.contemporary.score, b.contemporary.score);
  const sa = satisfactionById(base);
  const sb = satisfactionById(scaled);
  for (const [id, va] of sa) {
    const vb = sb.get(id)!;
    if (id === 'VR-E3') continue; // gains applicability class only in v2 (stays disabled)
    assert.equal(va.applicable, vb.applicable, `${id}: applicability`);
    if (va.s !== undefined && vb.s !== undefined) {
      assert.ok(Math.abs(va.s - vb.s) <= 1e-9, `${id}: ${va.s} vs ${vb.s}`);
    }
  }
});

test('property: input array order never affects the report (order-stability)', () => {
  const base = loadFixture('perfect');
  const shuffled = structuredClone(base);
  shuffled.floors[0]!.rooms.reverse();
  shuffled.floors[0]!.fixtures.reverse();
  shuffled.floors[0]!.furniture.reverse();
  assert.equal(
    canonicalStringify(scorePlanBase(base)),
    canonicalStringify(scorePlanBase(shuffled)),
  );
});

test('rule evaluation order does not affect scores (weighted mean is order-free)', () => {
  // Structural guarantee: RULES is sorted and aggregation is a single pass;
  // this asserts the documented invariant holds for a real plan by checking
  // the weighted mean against an independently ordered recomputation.
  const report = scorePlanBase(loadFixture('ne-toilet'));
  const applicable = report.rules.filter((r) => r.applicable && r.satisfaction !== undefined);
  const reversed = [...applicable].reverse();
  const mean = (rs: typeof applicable): number => {
    let num = 0;
    let den = 0;
    for (const r of rs.filter((x) => x.tier <= 2)) {
      num += r.effectiveWeight * r.satisfaction!;
      den += r.effectiveWeight;
    }
    return Math.round((100 * num) / den * 10) / 10;
  };
  assert.equal(mean(applicable), report.canonical.score);
  assert.equal(mean(reversed), report.canonical.score);
});
