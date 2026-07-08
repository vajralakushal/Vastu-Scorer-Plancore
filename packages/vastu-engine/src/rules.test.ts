import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, DOOR_PADAS } from './rules.generated.js';
import { effectiveWeight, type Tier } from './rules-schema.js';
import { SCORING_FUNCTIONS } from './scoring.js';

/**
 * M2 acceptance: the parsed corpus must reproduce the rule index in
 * vastu-rules.md §7 exactly — ids, tiers, and effective weights.
 * VR-E3 is present but disabled ("—" in the table).
 */
const EXPECTED_INDEX: Array<[id: string, tier: Tier, effectiveW: number, disabled?: boolean]> = [
  ['VR-B1', 1, 9.0],
  ['VR-B2', 1, 6.0],
  ['VR-B3', 1, 7.0],
  ['VR-C1', 2, 5.6],
  ['VR-C2', 2, 4.9],
  ['VR-C3', 2, 4.9],
  ['VR-C4', 2, 4.2],
  ['VR-C5', 3, 3.2],
  ['VR-C6', 3, 2.0],
  ['VR-C7', 3, 1.6],
  ['VR-C8', 3, 0.8],
  ['VR-C9', 2, 4.2],
  ['VR-C10', 3, 1.2],
  ['VR-C11', 3, 0.8],
  ['VR-C12', 3, 1.2],
  ['VR-C13', 2, 2.1],
  ['VR-D1a', 1, 8.0],
  ['VR-D1b', 3, 1.6],
  ['VR-D2', 3, 0.8],
  ['VR-D3', 2, 3.5],
  ['VR-E1', 1, 8.0],
  ['VR-E2', 3, 2.8],
  ['VR-E3', 1, 6.0, true],
  ['VR-A1', 1, 5.0],
  ['VR-A2', 2, 2.1],
];

test('rule corpus matches the vastu-rules.md §7 index exactly', () => {
  assert.equal(RULES.length, EXPECTED_INDEX.length, 'rule count mismatch vs §7');
  const byId = new Map(RULES.map((r) => [r.id, r]));
  for (const [id, tier, effW, disabled] of EXPECTED_INDEX) {
    const rule = byId.get(id);
    assert.ok(rule, `missing rule ${id}`);
    assert.equal(rule.tier, tier, `${id}: tier`);
    const actual = Math.round(effectiveWeight(rule.baseWeight, rule.tier) * 100) / 100;
    assert.equal(actual, effW, `${id}: effective weight`);
    assert.equal(rule.enabled, !disabled, `${id}: enabled flag`);
  }
});

test('rule ids are unique (including subchecks)', () => {
  const ids = new Set<string>();
  for (const rule of RULES) {
    assert.ok(!ids.has(rule.id), `duplicate ${rule.id}`);
    ids.add(rule.id);
    for (const sub of rule.subchecks) {
      assert.ok(!ids.has(sub.id), `duplicate ${sub.id}`);
      ids.add(sub.id);
    }
  }
  assert.ok(ids.has('VR-C6a'), 'VR-C6a subcheck must be parsed');
});

test('every scoring key has a registered runtime implementation', () => {
  for (const rule of RULES) {
    assert.ok(
      rule.scoring in SCORING_FUNCTIONS,
      `${rule.id}: scoring '${rule.scoring}' has no runtime implementation`,
    );
  }
});

test('RULES iteration order is sorted by id (order-stability contract)', () => {
  const ids = RULES.map((r) => r.id);
  assert.deepEqual(ids, [...ids].sort());
});

test('door-pada table shipped with [A] verification flag', () => {
  assert.equal(DOOR_PADAS.verification, 'A');
  assert.deepEqual(DOOR_PADAS.E.auspicious, ['indra', 'jayanta']);
  assert.deepEqual(DOOR_PADAS.N.auspicious, ['bhallata', 'soma']);
});
