/**
 * The single numeric-policy module. Every comparison epsilon used anywhere in
 * plancore (and by downstream consumers that want to match its semantics)
 * lives here. Do not define local epsilons elsewhere.
 */

/** Absolute tolerance for coordinate and length comparisons, in plan units. */
export const EPSILON = 1e-9;

/** Absolute tolerance for area comparisons, in squared plan units. */
export const AREA_EPSILON = 1e-9;

/** Returns true when |a - b| <= EPSILON. */
export function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPSILON;
}
