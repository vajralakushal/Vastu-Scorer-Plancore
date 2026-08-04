/** Public scoring entry point: full report including suggestions. */

import type { PlanDocument } from 'plancore';
import type { RulesCorpus } from './rules-schema.js';
import { scorePlanBase, type ScoreReport } from './report.js';
import { computeSuggestions } from './suggest.js';

export interface ScoreOptions {
  /**
   * Which storey to score (matches Floor.level; default 0). Each floor is
   * scored independently — the rules corpus defines no cross-floor
   * aggregate, so the engine never blends storeys.
   */
  floor?: number;
  /**
   * The rules system to score with (default: the vastu corpus). Same
   * machinery, different doctrine — see corpora.ts.
   */
  corpus?: RulesCorpus;
}

export function scorePlan(doc: PlanDocument, options?: ScoreOptions): ScoreReport {
  const floorLevel = options?.floor ?? 0;
  const corpus = options?.corpus;
  const report = scorePlanBase(doc, floorLevel, corpus);
  return { ...report, suggestions: computeSuggestions(doc, report, floorLevel, corpus) };
}
