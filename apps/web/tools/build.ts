/**
 * Assembles the static site in dist/: copies index.html + styles.css, and
 * vendors the compiled plancore + engine packages so the import map
 * resolves them — no bundler, plain ES modules all the way down.
 */

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = join(here, '..');
const repoRoot = join(appRoot, '..', '..');
const dist = join(appRoot, 'dist');

mkdirSync(dist, { recursive: true });
cpSync(join(appRoot, 'index.html'), join(dist, 'index.html'));
cpSync(join(appRoot, 'styles.css'), join(dist, 'styles.css'));
cpSync(
  join(repoRoot, 'packages', 'plancore', 'dist'),
  join(dist, 'vendor', 'plancore'),
  { recursive: true },
);
cpSync(
  join(repoRoot, 'packages', 'vastu-engine', 'dist'),
  join(dist, 'vendor', 'vastu-engine'),
  { recursive: true },
);

// Test files never run in the browser — do not ship them.
for (const pkg of ['plancore', 'vastu-engine']) {
  const dir = join(dist, 'vendor', pkg);
  for (const file of readdirSync(dir)) {
    if (file.includes('.test.')) rmSync(join(dir, file));
  }
}

// Sample plans: the fixture corpus doubles as one-click demo content —
// the same files the golden tests score, so what a visitor sees is
// exactly what CI verifies.
const fixturesDir = join(repoRoot, 'fixtures');
mkdirSync(join(dist, 'samples'), { recursive: true });
for (const file of readdirSync(fixturesDir)) {
  if (file.endsWith('.json')) cpSync(join(fixturesDir, file), join(dist, 'samples', file));
}

// pdf.js (lazy-loaded PDF-to-image rendering for background tracing).
const pdfjsBuild = join(repoRoot, 'node_modules', 'pdfjs-dist', 'build');
if (!existsSync(join(pdfjsBuild, 'pdf.mjs'))) {
  process.stderr.write('pdfjs-dist not installed — run npm install at the repo root\n');
  process.exit(1);
}
mkdirSync(join(dist, 'vendor', 'pdfjs'), { recursive: true });
cpSync(join(pdfjsBuild, 'pdf.mjs'), join(dist, 'vendor', 'pdfjs', 'pdf.mjs'));
cpSync(join(pdfjsBuild, 'pdf.worker.mjs'), join(dist, 'vendor', 'pdfjs', 'pdf.worker.mjs'));

process.stdout.write('static site assembled in apps/web/dist\n');
