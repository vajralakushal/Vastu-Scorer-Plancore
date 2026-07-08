import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromJSON } from 'plancore';
import type { PlanDocument } from 'plancore';
import { scorePlan } from './score.js';
import { scoreBuilding } from './building.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, '..', '..', '..', 'fixtures');

function twoStorey(): PlanDocument {
  return fromJSON(readFileSync(join(fixturesDir, 'two-storey.json'), 'utf8'));
}

test('per-floor scoring: each storey is scored independently and explicitly', () => {
  const doc = twoStorey();
  const ground = scorePlan(doc, { floor: 0 });
  const upper = scorePlan(doc, { floor: 1 });
  assert.equal(ground.scoredFloor, 0);
  assert.equal(upper.scoredFloor, 1);
  assert.match(ground.coverage.statement, /Scored floor 0 only/);
  assert.match(upper.coverage.statement, /Scored floor 1 only/);
  // Ground floor is the clean plan; the upper floor has an NE toilet.
  assert.ok(ground.contemporary.score! > upper.contemporary.score!,
    `expected ground (${ground.contemporary.score}) > upper (${upper.contemporary.score})`);
  const upperToilet = upper.rules.find((r) => r.id === 'VR-C5')!;
  assert.equal(upperToilet.satisfaction, 0, 'NE toilet upstairs must be fatal for VR-C5');
});

test('scorePlan default remains floor 0 (backwards compatible)', () => {
  const doc = twoStorey();
  assert.equal(scorePlan(doc).scoredFloor, 0);
});

test('building report: area-weighted overall sits between floor scores', () => {
  const doc = twoStorey();
  const building = scoreBuilding(doc, { suggestions: false });
  assert.equal(building.floors.length, 2);
  const [g, u] = building.floors;
  assert.equal(g!.level, 0);
  assert.equal(u!.level, 1);
  // Ground 90x90 = 8100, upper 90x60 = 5400 → weights 0.6 / 0.4.
  assert.equal(g!.weight, 0.6);
  assert.equal(u!.weight, 0.4);
  const overall = building.overall;
  const lo = Math.min(g!.report.contemporary.score!, u!.report.contemporary.score!);
  const hi = Math.max(g!.report.contemporary.score!, u!.report.contemporary.score!);
  assert.ok(overall.contemporary! >= lo && overall.contemporary! <= hi,
    `overall ${overall.contemporary} outside [${lo}, ${hi}]`);
  assert.equal(overall.method, 'area_weighted_mean');
  assert.match(overall.statement, /engine convention/);
  assert.match(overall.statement, /no multi-storey aggregate/);
});

test('building report: floors without rooms carry zero weight and are named', () => {
  const doc = twoStorey();
  doc.floors.push({ level: 2, rooms: [], fixtures: [], furniture: [] });
  const building = scoreBuilding(doc, { suggestions: false });
  const empty = building.floors.find((f) => f.level === 2)!;
  assert.equal(empty.weight, 0);
  assert.match(building.overall.statement, /Floor 2 unscored/);
});

test('building report: single-floor building equals its floor score', () => {
  const doc = fromJSON(readFileSync(join(fixturesDir, 'perfect.json'), 'utf8'));
  const building = scoreBuilding(doc, { suggestions: false });
  assert.equal(building.floors.length, 1);
  assert.equal(building.floors[0]!.weight, 1);
  assert.equal(building.overall.canonical, building.floors[0]!.report.canonical.score);
  assert.equal(building.overall.contemporary, building.floors[0]!.report.contemporary.score);
});
