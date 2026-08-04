import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalStringify, fromJSON } from 'plancore';
import { FENGSHUI_RULES, FENGSHUI_RULES_SOURCE_SHA256 } from './fengshui-rules.generated.js';
import { RULES } from './rules.generated.js';
import { CORPORA, FENGSHUI_CORPUS, VASTU_CORPUS } from './corpora.js';
import { effectiveWeight, type Tier } from './rules-schema.js';
import { SCORING_FUNCTIONS } from './scoring.js';
import { scorePlan } from './score.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, '..', '..', '..', 'fixtures');

/**
 * The parsed feng shui corpus must reproduce the rule index in
 * fengshui-rules.md §7 exactly — ids, tiers, and effective weights.
 */
const EXPECTED_INDEX: Array<[id: string, tier: Tier, effectiveW: number]> = [
  ['FS-B1', 2, 5.6],
  ['FS-B2', 2, 3.5],
  ['FS-C1', 2, 5.6],
  ['FS-C2', 2, 4.2],
  ['FS-C3', 3, 2.8],
  ['FS-C4', 3, 1.2],
  ['FS-C5', 3, 1.2],
  ['FS-D1', 2, 4.2],
  ['FS-D2', 2, 3.5],
  ['FS-E1', 2, 4.9],
  ['FS-E2', 3, 1.6],
];

test('feng shui corpus matches the fengshui-rules.md §7 index exactly', () => {
  assert.equal(FENGSHUI_RULES.length, EXPECTED_INDEX.length, 'rule count mismatch vs §7');
  const byId = new Map(FENGSHUI_RULES.map((r) => [r.id, r]));
  for (const [id, tier, effW] of EXPECTED_INDEX) {
    const rule = byId.get(id);
    assert.ok(rule, `missing rule ${id}`);
    assert.equal(rule.tier, tier, `${id}: tier`);
    const actual = Math.round(effectiveWeight(rule.baseWeight, rule.tier) * 100) / 100;
    assert.equal(actual, effW, `${id}: effective weight`);
    assert.equal(rule.enabled, true, `${id}: enabled flag`);
    assert.equal(rule.system, 'fengshui', `${id}: system`);
  }
});

test('every feng shui scoring key has a registered runtime implementation', () => {
  for (const rule of FENGSHUI_RULES) {
    assert.ok(
      rule.scoring in SCORING_FUNCTIONS,
      `${rule.id}: scoring '${rule.scoring}' has no runtime implementation`,
    );
  }
});

test('FENGSHUI_RULES iteration order is sorted by id (order-stability contract)', () => {
  const ids = FENGSHUI_RULES.map((r) => r.id);
  assert.deepEqual(ids, [...ids].sort());
});

test('corpus registry: distinct systems, distinct source hashes', () => {
  assert.ok(CORPORA['vastu']);
  assert.ok(CORPORA['fengshui']);
  assert.notEqual(CORPORA['vastu']!.sourceSha256, CORPORA['fengshui']!.sourceSha256);
  assert.equal(CORPORA['fengshui']!.sourceSha256, FENGSHUI_RULES_SOURCE_SHA256);
});

test('the two corpora share the engine but disagree where the doctrines do', () => {
  // Entrance direction: vastu favors N/E, feng shui favors S — the same
  // scoring function scores opposite preferences, proving the rules file,
  // not the engine, owns the doctrine.
  const vastuDoor = RULES.find((r) => r.id === 'VR-D1b')!;
  const fsDoor = FENGSHUI_RULES.find((r) => r.id === 'FS-D2')!;
  assert.equal(vastuDoor.scoring, 'direction_preference');
  assert.equal(fsDoor.scoring, 'direction_preference');
  assert.equal((vastuDoor.params['preference_order'] as string[])[0], 'N');
  assert.equal((fsDoor.params['preference_order'] as string[])[0], 'S');

  // Corner severity: vastu's worst cut is NE, feng shui's is NW.
  const vastuCorner = RULES.find((r) => r.id === 'VR-E2')!;
  const fsCorner = FENGSHUI_RULES.find((r) => r.id === 'FS-E2')!;
  assert.equal(vastuCorner.params['worst_cut'], 'NE');
  assert.equal(fsCorner.params['worst_cut'], 'NW');

  // Door alignment: byte-identical predicate string, shared implementation.
  const vastuAxial = RULES.find((r) => r.id === 'VR-D2')!;
  const fsAxial = FENGSHUI_RULES.find((r) => r.id === 'FS-D1')!;
  assert.equal(vastuAxial.params['predicate'], fsAxial.params['predicate']);
});

test('feng shui scoring is deterministic and reports its own corpus hash', () => {
  const doc = fromJSON(readFileSync(join(fixturesDir, 'perfect.json'), 'utf8'));
  const a = scorePlan(doc, { corpus: FENGSHUI_CORPUS });
  const b = scorePlan(doc, { corpus: FENGSHUI_CORPUS });
  assert.equal(canonicalStringify(a), canonicalStringify(b));
  assert.equal(a.rulesSourceSha256, FENGSHUI_RULES_SOURCE_SHA256);
  assert.ok(a.contemporary.score !== null, 'perfect.json must be scorable under feng shui');
  for (const r of a.rules) assert.match(r.id, /^FS-/);
});

test('feng shui center reasons say taiji, never Brahmasthana', () => {
  const doc = fromJSON(readFileSync(join(fixturesDir, 'perfect.json'), 'utf8'));
  const report = scorePlan(doc, { corpus: FENGSHUI_CORPUS });
  const b1 = report.rules.find((r) => r.id === 'FS-B1');
  assert.ok(b1 && b1.applicable);
  for (const reason of b1.reasons) {
    assert.ok(!reason.includes('Brahmasthana'), `vastu term leaked into feng shui reason: ${reason}`);
  }
});

test('default (vastu) scoring is untouched by the corpus parameter machinery', () => {
  const doc = fromJSON(readFileSync(join(fixturesDir, 'perfect.json'), 'utf8'));
  const implicit = canonicalStringify(scorePlan(doc));
  const explicit = canonicalStringify(scorePlan(doc, { corpus: VASTU_CORPUS }));
  assert.equal(implicit, explicit);
});
