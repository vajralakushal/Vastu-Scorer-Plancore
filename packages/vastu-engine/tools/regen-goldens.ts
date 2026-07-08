/**
 * Regenerates the golden expected reports in /fixtures/expected/ from the
 * fixture plans in /fixtures/. Run AFTER building the engine:
 *
 *   npm run build && node tools-dist/regen-goldens.js
 *
 * Every scoring change must regenerate goldens in the same PR, with the
 * diff explained (working agreement in instructions.md §6).
 *
 * Dynamic variable-specifier imports keep this tool compilable before the
 * package dists exist (types resolve at runtime, not compile time).
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function main(): Promise<void> {
  const plancoreSpec = 'plancore';
  const engineSpec = '@vastu/engine';
  const plancore = (await import(plancoreSpec)) as {
    fromJSON(json: string): unknown;
    canonicalStringify(value: unknown): string;
  };
  const engine = (await import(engineSpec)) as {
    scorePlan(doc: unknown): unknown;
    scoreBuilding(doc: unknown): unknown;
  };

  const here = dirname(fileURLToPath(import.meta.url));
  const fixturesDir = join(here, '..', '..', '..', 'fixtures');
  const expectedDir = join(fixturesDir, 'expected');
  mkdirSync(expectedDir, { recursive: true });

  const names = readdirSync(fixturesDir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  if (names.length === 0) {
    process.stderr.write('no fixture plans found\n');
    process.exit(1);
  }
  for (const name of names) {
    const doc = plancore.fromJSON(readFileSync(join(fixturesDir, name), 'utf8')) as { floors: unknown[] };
    const report = engine.scorePlan(doc);
    const outName = name.replace(/\.json$/, '.report.json');
    writeFileSync(join(expectedDir, outName), plancore.canonicalStringify(report) + '\n');
    const r = report as { canonical: { score: number | null }; contemporary: { score: number | null } };
    process.stdout.write(
      `${name}: canonical ${String(r.canonical.score)}, contemporary ${String(r.contemporary.score)}\n`,
    );
    // Multi-storey fixtures additionally get a whole-building golden.
    if (doc.floors.length > 1) {
      const building = engine.scoreBuilding(doc) as {
        overall: { canonical: number | null; contemporary: number | null };
      };
      const buildingName = name.replace(/\.json$/, '.building.json');
      writeFileSync(join(expectedDir, buildingName), plancore.canonicalStringify(building) + '\n');
      process.stdout.write(
        `${name}: overall canonical ${String(building.overall.canonical)}, contemporary ${String(building.overall.contemporary)}\n`,
      );
    }
  }
}

await main();
