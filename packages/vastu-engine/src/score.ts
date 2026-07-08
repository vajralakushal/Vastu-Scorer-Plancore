/** Public scoring entry point: full report including suggestions. */

import type { PlanDocument } from 'plancore';
import { scorePlanBase, type ScoreReport } from './report.js';
import { computeSuggestions } from './suggest.js';

export interface ScoreOptions {
  /**
   * Which storey to score (matches Floor.level; default 0). Each floor is
   * scored independently — the rules corpus defines no cross-floor
   * aggregate, so the engine never blends storeys.
   */
  floor?: number;
}

export function scorePlan(doc: PlanDocument, options?: ScoreOptions): ScoreReport {
  const floorLevel = options?.floor ?? 0;
  const report = scorePlanBase(doc, floorLevel);
  return { ...report, suggestions: computeSuggestions(doc, report, floorLevel) };
}
