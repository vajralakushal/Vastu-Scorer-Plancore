/**
 * Whole-building scoring across storeys.
 *
 * HONESTY NOTE (do not remove): the classical corpus (vastu-rules.md)
 * defines rules for a plan/floor and no cross-floor aggregation. The
 * overall score below is therefore an ENGINE CONVENTION, not a rule:
 * each floor is scored independently by the ordinary scorer, then combined
 * as a built-area-weighted mean. The convention is stated in the report
 * statement itself and in docs/DECISIONS.md. If a textual basis for
 * multi-floor treatment is ever verified, it belongs in vastu-rules.md
 * first (flag for human review), and this convention yields to it.
 *
 * Determinism: floors iterate sorted by level; per-floor built area sums
 * room areas in sorted-id order (or uses the explicit footprint).
 */

import { area } from 'plancore';
import type { PlanDocument } from 'plancore';
import { round } from './constants.js';
import { scorePlanBase, type ScoreReport } from './report.js';
import type { RulesCorpus } from './rules-schema.js';
import { computeSuggestions } from './suggest.js';

export interface FloorScore {
  level: number;
  /** Normalized weight of this floor in the overall score (0..1, 4 dp). */
  weight: number;
  report: ScoreReport;
}

export interface BuildingReport {
  engineVersion: string;
  rulesSourceSha256: string;
  /** Per-floor reports, ascending level. Empty floors carry weight 0. */
  floors: FloorScore[];
  overall: {
    /** null when no floor has rooms to score. */
    canonical: number | null;
    contemporary: number | null;
    method: 'area_weighted_mean';
    statement: string;
  };
}

export interface BuildingOptions {
  /** Include per-floor counterfactual suggestions (default true). */
  suggestions?: boolean;
  /** The rules system to score with (default: the vastu corpus). */
  corpus?: RulesCorpus;
}

export function scoreBuilding(doc: PlanDocument, options?: BuildingOptions): BuildingReport {
  const withSuggestions = options?.suggestions !== false;
  const corpus = options?.corpus;
  const levels = [...doc.floors].sort((a, b) => a.level - b.level);

  const scored: Array<{ level: number; builtArea: number; report: ScoreReport }> = [];
  for (const floor of levels) {
    const report = scorePlanBase(doc, floor.level, corpus);
    const builtArea = floor.footprint
      ? area(floor.footprint)
      : [...floor.rooms]
          .sort((a, b) => (a.id < b.id ? -1 : 1))
          .reduce((sum, room) => sum + area(room.polygon), 0);
    scored.push({
      level: floor.level,
      builtArea: floor.rooms.length > 0 ? builtArea : 0,
      report: withSuggestions && floor.rooms.length > 0
        ? { ...report, suggestions: computeSuggestions(doc, report, floor.level, corpus) }
        : report,
    });
  }

  const totalArea = scored.reduce((sum, f) => sum + f.builtArea, 0);
  const floors: FloorScore[] = scored.map((f) => ({
    level: f.level,
    weight: totalArea > 0 ? round(f.builtArea / totalArea, 4) : 0,
    report: f.report,
  }));

  const overall = aggregate(scored);
  return {
    engineVersion: floors[0]?.report.engineVersion ?? '',
    rulesSourceSha256: floors[0]?.report.rulesSourceSha256 ?? '',
    floors,
    overall,
  };
}

function aggregate(
  scored: Array<{ level: number; builtArea: number; report: ScoreReport }>,
): BuildingReport['overall'] {
  let canonicalNum = 0;
  let canonicalDen = 0;
  let contemporaryNum = 0;
  let contemporaryDen = 0;
  const included: number[] = [];
  const excluded: number[] = [];
  for (const f of scored) {
    if (f.builtArea <= 0) {
      excluded.push(f.level);
      continue;
    }
    included.push(f.level);
    if (f.report.canonical.score !== null) {
      canonicalNum += f.builtArea * f.report.canonical.score;
      canonicalDen += f.builtArea;
    }
    if (f.report.contemporary.score !== null) {
      contemporaryNum += f.builtArea * f.report.contemporary.score;
      contemporaryDen += f.builtArea;
    }
  }
  const canonical = canonicalDen > 0 ? round(canonicalNum / canonicalDen, 1) : null;
  const contemporary = contemporaryDen > 0 ? round(contemporaryNum / contemporaryDen, 1) : null;

  const parts: string[] = [];
  if (canonical === null && contemporary === null) {
    parts.push('Overall — no scorable floors.');
  } else {
    parts.push(
      `Overall building: Canonical ${canonical ?? '—'}/100, Contemporary ${contemporary ?? '—'}/100 ` +
      `(built-area-weighted mean across floor${included.length === 1 ? '' : 's'} ${included.join(', ')}).`,
    );
  }
  if (excluded.length > 0) {
    parts.push(`Floor${excluded.length === 1 ? '' : 's'} ${excluded.join(', ')} unscored (no rooms traced).`);
  }
  parts.push(
    'Aggregation is an engine convention — the classical corpus scores each floor plan; it defines no multi-storey aggregate.',
  );
  return {
    canonical,
    contemporary,
    method: 'area_weighted_mean',
    statement: parts.join(' '),
  };
}
