import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalStringify, fromJSON } from 'plancore';
import { scorePlan } from './score.js';
import { scoreBuilding } from './building.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, '..', '..', '..', 'fixtures');

const fixtureNames = readdirSync(fixturesDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

test('at least the six required fixture plans exist', () => {
  for (const required of ['perfect', 'ne-toilet', 'rotated', 'l-shaped', 'furniture-free', 'kitchen-ne']) {
    assert.ok(fixtureNames.includes(`${required}.json`), `missing fixture ${required}.json`);
  }
});

for (const name of fixtureNames) {
  test(`golden: ${name} scores byte-identically to its committed report`, () => {
    const doc = fromJSON(readFileSync(join(fixturesDir, name), 'utf8'));
    const report = scorePlan(doc);
    const actual = canonicalStringify(report) + '\n';
    const expectedPath = join(fixturesDir, 'expected', name.replace(/\.json$/, '.report.json'));
    const expected = readFileSync(expectedPath, 'utf8');
    assert.equal(
      actual,
      expected,
      `byte difference vs golden — if the scoring change is intentional, regenerate with node tools-dist/regen-goldens.js and explain the diff in the PR`,
    );
  });

  test(`golden (building): ${name} whole-building report matches, when multi-storey`, () => {
    const doc = fromJSON(readFileSync(join(fixturesDir, name), 'utf8'));
    if (doc.floors.length <= 1) return;
    const actual = canonicalStringify(scoreBuilding(doc)) + '\n';
    const expectedPath = join(fixturesDir, 'expected', name.replace(/\.json$/, '.building.json'));
    const expected = readFileSync(expectedPath, 'utf8');
    assert.equal(actual, expected, 'building golden byte difference — regenerate and explain');
  });
}

test('scoring is idempotent and deterministic across repeated calls', () => {
  const doc = fromJSON(readFileSync(join(fixturesDir, 'l-shaped.json'), 'utf8'));
  const a = canonicalStringify(scorePlan(doc));
  const b = canonicalStringify(scorePlan(doc));
  assert.equal(a, b);
});
