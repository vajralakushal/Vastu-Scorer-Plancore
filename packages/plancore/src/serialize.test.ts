import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fromJSON, toJSON, validatePlanDocument, PlanValidationError } from './serialize.js';
import { SCHEMA_VERSION, type PlanDocument } from './types.js';

/**
 * A deterministic pseudo-random generator (mulberry32) so the "property
 * test" is reproducible byte-for-byte across runs and platforms — no
 * Math.random anywhere, per the determinism contract.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function samplePlan(): PlanDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: '9c2f8a4e-0000-4000-8000-000000000001',
    meta: { title: 'Sample house', createdWith: 'plancore-tests' },
    scale: { mode: 'calibrated', unitsPerPlanUnit: 12.5, unit: 'mm' },
    north: { angleDeg: 15 },
    floors: [
      {
        level: 0,
        footprint: [
          { x: 0, y: 0 },
          { x: 90, y: 0 },
          { x: 90, y: 90 },
          { x: 0, y: 90 },
        ],
        rooms: [
          {
            id: 'room-kitchen',
            label: 'kitchen',
            polygon: [
              { x: 60, y: 60 },
              { x: 90, y: 60 },
              { x: 90, y: 90 },
              { x: 60, y: 90 },
            ],
          },
          {
            id: 'room-living',
            label: 'living',
            height: 3.1,
            polygon: [
              { x: 0, y: 0 },
              { x: 60, y: 0 },
              { x: 60, y: 60 },
              { x: 0, y: 60 },
            ],
          },
          {
            id: 'room-misc',
            label: 'other',
            labelText: 'workshop',
            polygon: [
              { x: 0, y: 60 },
              { x: 60, y: 60 },
              { x: 60, y: 90 },
              { x: 0, y: 90 },
            ],
          },
        ],
        fixtures: [
          {
            id: 'door-main',
            kind: 'door',
            segment: { a: { x: 40, y: 0 }, b: { x: 48, y: 0 } },
            mainEntrance: true,
            swing: 'a-left',
          },
          { id: 'window-1', kind: 'window', segment: { a: { x: 90, y: 20 }, b: { x: 90, y: 30 } } },
          { id: 'passage-1', kind: 'opening', segment: { a: { x: 60, y: 40 }, b: { x: 60, y: 50 } } },
          {
            id: 'stairs-1',
            kind: 'staircase',
            rotation: 'clockwise',
            polygon: [
              { x: 10, y: 70 },
              { x: 20, y: 70 },
              { x: 20, y: 85 },
              { x: 10, y: 85 },
            ],
          },
          { id: 'col-1', kind: 'column', point: { x: 45, y: 45 } },
          { id: 'well-1', kind: 'water_source', point: { x: 85, y: 5 } },
        ],
        furniture: [
          {
            id: 'bed-1',
            kind: 'bed',
            headDirectionDeg: 180,
            polygon: [
              { x: 5, y: 5 },
              { x: 15, y: 5 },
              { x: 15, y: 25 },
              { x: 5, y: 25 },
            ],
          },
          {
            id: 'safe-1',
            kind: 'safe',
            openingDirectionDeg: 0,
            polygon: [
              { x: 50, y: 5 },
              { x: 55, y: 5 },
              { x: 55, y: 10 },
              { x: 50, y: 10 },
            ],
          },
        ],
        surroundings: {
          plot: [
            { x: -10, y: -10 },
            { x: 100, y: -10 },
            { x: 100, y: 100 },
            { x: -10, y: 100 },
          ],
          roads: [
            {
              id: 'road-1',
              centerline: { a: { x: 45, y: -40 }, b: { x: 45, y: -10 } },
              deadEnd: true,
            },
          ],
          slope: { downhillDirectionDeg: 45 },
        },
      },
      { level: 1, rooms: [], fixtures: [], furniture: [] },
    ],
  };
}

function randomPlan(rand: () => number, index: number): PlanDocument {
  const roomCount = 1 + Math.floor(rand() * 4);
  const rooms = [];
  for (let r = 0; r < roomCount; r++) {
    const x = Math.floor(rand() * 100);
    const y = Math.floor(rand() * 100);
    const w = 5 + Math.floor(rand() * 40);
    const h = 5 + Math.floor(rand() * 40);
    rooms.push({
      id: `room-${index}-${r}`,
      label: 'other' as const,
      polygon: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
    });
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    meta: {},
    scale: rand() < 0.5 ? { mode: 'none' } : { mode: 'calibrated', unitsPerPlanUnit: 1 + rand() * 50, unit: 'cm' },
    north: { angleDeg: Math.floor(rand() * 360) },
    floors: [{ level: 0, rooms, fixtures: [], furniture: [] }],
  };
}

test('round-trip: fromJSON(toJSON(d)) deep-equals d (sample plan)', () => {
  const doc = samplePlan();
  assert.deepEqual(fromJSON(toJSON(doc)), doc);
});

test('round-trip property: 50 seeded random plans', () => {
  const rand = mulberry32(0x5eed);
  for (let i = 0; i < 50; i++) {
    const doc = randomPlan(rand, i);
    const json = toJSON(doc);
    assert.deepEqual(fromJSON(json), doc, `plan #${i} failed round-trip`);
    // Second round-trip is byte-stable.
    assert.equal(toJSON(fromJSON(json)), json, `plan #${i} not byte-stable`);
  }
});

test('determinism: serialized output hashes identically across repeated runs', () => {
  const hashes = new Set<string>();
  for (let i = 0; i < 20; i++) {
    // Rebuild the document from scratch each time; key insertion order in
    // the literal must not affect canonical output.
    const json = toJSON(samplePlan());
    hashes.add(createHash('sha256').update(json).digest('hex'));
  }
  assert.equal(hashes.size, 1);
});

test('canonical form sorts keys regardless of insertion order', () => {
  const a = { north: { angleDeg: 0 }, id: 'x' } as Record<string, unknown>;
  const b = { id: 'x', north: { angleDeg: 0 } } as Record<string, unknown>;
  const docA = { ...samplePlan(), ...a };
  const docB = { ...samplePlan(), ...b };
  assert.equal(toJSON(docA as PlanDocument), toJSON(docB as PlanDocument));
});

test('validation rejects malformed documents with precise paths', () => {
  const bad = samplePlan() as unknown as Record<string, unknown>;
  (bad['floors'] as Record<string, unknown>[])[0]!['rooms'] = [
    { id: 'r1', label: 'ballroom', polygon: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] },
  ];
  const result = validatePlanDocument(bad);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.some((e) => e.includes('rooms[0].label')));
  }
});

test('validation rejects: too-few vertices, closed rings, duplicate ids, bad version', () => {
  const base = samplePlan();

  const tooFew = structuredClone(base);
  tooFew.floors[0]!.rooms[0]!.polygon = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
  assert.equal(validatePlanDocument(tooFew).ok, false);

  const closedRing = structuredClone(base);
  closedRing.floors[0]!.rooms[0]!.polygon = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 0 },
  ];
  assert.equal(validatePlanDocument(closedRing).ok, false);

  const dupIds = structuredClone(base);
  dupIds.floors[0]!.rooms[1]!.id = dupIds.floors[0]!.rooms[0]!.id;
  assert.equal(validatePlanDocument(dupIds).ok, false);

  const badVersion = structuredClone(base);
  badVersion.schemaVersion = '99.0.0';
  assert.equal(validatePlanDocument(badVersion).ok, false);

  const twoMains = structuredClone(base);
  twoMains.floors[0]!.fixtures.push({
    id: 'door-2',
    kind: 'door',
    segment: { a: { x: 0, y: 10 }, b: { x: 0, y: 18 } },
    mainEntrance: true,
  });
  assert.equal(validatePlanDocument(twoMains).ok, false);
});

test('fromJSON throws PlanValidationError on garbage', () => {
  assert.throws(() => fromJSON('not json'), PlanValidationError);
  assert.throws(() => fromJSON('{"schemaVersion":"0.1.0"}'), PlanValidationError);
});

test('optional furniture layer: empty array is first-class', () => {
  const doc = samplePlan();
  doc.floors[0]!.furniture = [];
  const parsed = fromJSON(toJSON(doc));
  assert.deepEqual(parsed.floors[0]!.furniture, []);
});
