/**
 * Engine-side numeric policy. Every scoring constant that vastu-rules.md
 * delegates to "the library" lives HERE, in one module, with its rationale.
 * See docs/DECISIONS.md for the full interpretation notes.
 */

import type { Zone } from './rules-schema.js';

/** Minimum zone-overlap fraction that "counts" (guards float noise). */
export const FRACTION_EPS = 1e-6;

/** VR-C9: gain k in s = clamp(0.5 + k*(d_SW - d_NE), 0, 1). */
export const DENSITY_GRADIENT_K = 2.0;

/** VR-D1a: score for a main entrance on a pada that is not in the auspicious list. */
export const NEUTRAL_PADA_SCORE = 0.3;

/** VR-A1: score when downhill is neither ideal (NE/N/E) nor worst (SW). */
export const SLOPE_OTHER_SCORE = 0.4;

/** VR-A2: road-thrust grading by struck zone (SW worst, NE least harmful). */
export const ROAD_THRUST_SCORES: Record<Zone, number> = {
  NE: 0.6,
  N: 0.5,
  E: 0.5,
  SE: 0.4,
  NW: 0.4,
  S: 0.2,
  W: 0.2,
  SW: 0.0,
  C: 0.0, // unreachable for an exterior strike; listed for exhaustiveness
};

/**
 * A door/window counts as exterior when its midpoint lies within this many
 * padas of the footprint boundary.
 */
export const EXTERIOR_TOL_PADAS = 0.25;

/**
 * VR-B1: interior walls are not modeled in the MVP document model, so a
 * column standing in the Brahmasthana is charged as covering one pada of
 * the central zone (the central zone is 3x3 = 9 padas).
 */
export const COLUMN_PADA_COVERAGE = 1;

/** VR-E2: cut weights — an NE cut is the worst-case defect. */
export const CORNER_CUT_WEIGHT_NE = 1.0;
export const CORNER_CUT_WEIGHT_OTHER = 0.4;

/** Parses rule-file pada-unit values like '0.25_pada' into a number. */
export function parsePadaValue(raw: unknown): number {
  const match = /^(\d+(?:\.\d+)?)_pada$/.exec(String(raw));
  if (!match) {
    throw new Error(`cannot parse pada-unit value: ${String(raw)}`);
  }
  return Number(match[1]);
}

/** Round for report output; deterministic, fixed decimal places. */
export function round(value: number, places: number): number {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

/** "82%" — fixed integer-percent formatting for reason strings. */
export function pct(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

/** "12.3°" — fixed one-decimal degree formatting for reason strings. */
export function degStr(deg: number): string {
  return `${round(deg, 1)}°`;
}
