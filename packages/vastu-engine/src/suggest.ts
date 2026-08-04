/**
 * Counterfactual suggestion search ("would be more vastu if..."), per
 * vastu-rules.md §2: the engine re-scores mechanically mutated plans and
 * reports the top score deltas. No per-rule counterfactual logic exists —
 * the search reuses the pure scorer for every mutation.
 *
 * Deterministic enumeration order:
 *  1. North rotations: +45°k for k = 1..7, ascending k.
 *  2. Room-label swaps: all pairs (i < j) of rooms sorted by id whose
 *     labels differ, in (idA, idB) lexicographic order.
 *  3. Main-entrance relocation: to the midpoint of each footprint edge,
 *     ascending edge index (requires an explicit footprint + main entrance).
 *
 * Ranking: contemporary delta desc, then canonical delta desc, then
 * description lexicographic. Top 5 strictly-improving mutations.
 */

import { norm360 } from './grid.js';
import { buildContext } from './grid.js';
import { round } from './constants.js';
import { scorePlanBase, type ScoreReport, type Suggestion } from './report.js';
import type { RulesCorpus } from './rules-schema.js';
import type { PlanDocument } from 'plancore';

const TOP_N = 5;

export function computeSuggestions(
  doc: PlanDocument,
  base: ScoreReport,
  floorLevel = 0,
  corpus?: RulesCorpus,
): Suggestion[] {
  const candidates: Suggestion[] = [];
  const baseCanonical = base.canonical.score ?? 0;
  const baseContemporary = base.contemporary.score ?? 0;

  const evaluate = (mutated: PlanDocument, kind: Suggestion['kind'], description: string): void => {
    const report = scorePlanBase(mutated, floorLevel, corpus);
    const canonicalDelta = round((report.canonical.score ?? 0) - baseCanonical, 1);
    const contemporaryDelta = round((report.contemporary.score ?? 0) - baseContemporary, 1);
    if (canonicalDelta > 0 || contemporaryDelta > 0) {
      candidates.push({ kind, description, canonicalDelta, contemporaryDelta });
    }
  };

  // 1. Eight rotations of the north vector (k = 0 is the plan itself).
  for (let k = 1; k <= 7; k++) {
    const mutated = structuredClone(doc);
    mutated.north.angleDeg = norm360(doc.north.angleDeg + 45 * k);
    evaluate(
      mutated,
      'rotate_north',
      `Rotate north by +${45 * k} degrees (north angle ${mutated.north.angleDeg} degrees)`,
    );
  }

  // 2. Pairwise room-label swaps on the scored floor.
  const floorIndex = doc.floors.findIndex((f) => f.level === floorLevel);
  const fi = floorIndex >= 0 ? floorIndex : 0;
  const rooms = [...doc.floors[fi]!.rooms].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i]!;
      const b = rooms[j]!;
      if (a.label === b.label) continue;
      const mutated = structuredClone(doc);
      for (const room of mutated.floors[fi]!.rooms) {
        if (room.id === a.id) room.label = b.label;
        else if (room.id === b.id) room.label = a.label;
      }
      evaluate(
        mutated,
        'swap_labels',
        `Swap ${a.label} (${a.id}) with ${b.label} (${b.id})`,
      );
    }
  }

  // 3. Relocate the main entrance to each exterior wall midpoint.
  const floor = doc.floors[fi]!;
  const mainIndex = floor.fixtures.findIndex((f) => f.kind === 'door' && f.mainEntrance);
  if (mainIndex >= 0 && floor.footprint) {
    const main = floor.fixtures[mainIndex]!;
    const doorLength = main.kind === 'door'
      ? Math.hypot(main.segment.b.x - main.segment.a.x, main.segment.b.y - main.segment.a.y)
      : 0;
    const ctx = buildContext(doc, floorLevel);
    const n = floor.footprint.length;
    for (let e = 0; e < n; e++) {
      const p = floor.footprint[e]!;
      const q = floor.footprint[(e + 1) % n]!;
      const edgeLen = Math.hypot(q.x - p.x, q.y - p.y);
      if (edgeLen <= doorLength) continue;
      const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      const ux = (q.x - p.x) / edgeLen;
      const uy = (q.y - p.y) / edgeLen;
      const half = doorLength / 2;
      const mutated = structuredClone(doc);
      const door = mutated.floors[fi]!.fixtures[mainIndex]!;
      if (door.kind !== 'door') continue;
      door.segment = {
        a: { x: mid.x - ux * half, y: mid.y - uy * half },
        b: { x: mid.x + ux * half, y: mid.y + uy * half },
      };
      const zone = ctx.pointZone(ctx.toGrid(mid));
      evaluate(
        mutated,
        'move_entrance',
        `Move main entrance to footprint edge ${e} midpoint (${zone} side)`,
      );
    }
  }

  candidates.sort((a, b) =>
    b.contemporaryDelta - a.contemporaryDelta ||
    b.canonicalDelta - a.canonicalDelta ||
    (a.description < b.description ? -1 : a.description > b.description ? 1 : 0),
  );
  return candidates.slice(0, TOP_N);
}
