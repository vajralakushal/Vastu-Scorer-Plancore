/** Types for the code-generated rules corpus (src/rules.generated.ts). */

export type Tier = 1 | 2 | 3;
export type CitationFlag = 'V' | 'C' | 'A' | 'T';

/** The nine directional zones of the 9x9 paramasayika mandala. */
export type Zone = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW' | 'C';

export type InputClass =
  | 'structural'
  | 'fixtures'
  | 'furniture'
  | 'surroundings'
  | 'dimensions';

export interface SubcheckSpec {
  id: string;
  baseWeight: number;
  scoring: 'binary';
  predicate: string;
}

export interface RuleSpec {
  id: string;
  /** Display title from the vastu-rules.md heading (documentation only). */
  title: string;
  system: string;
  tier: Tier;
  citationFlag: CitationFlag;
  baseWeight: number;
  /** Raw applies_to selector string from vastu-rules.md. */
  appliesTo: string;
  /** Input class the selector resolves to (vastu-rules.md §10). */
  inputClass: InputClass;
  scoring: string;
  /** false only for rules explicitly marked `enabled: false` (e.g. VR-E3). */
  enabled: boolean;
  /** Scoring-specific keys, verbatim from the rule's yaml. */
  params: Record<string, unknown>;
  subchecks: SubcheckSpec[];
}

export interface DoorPadaWallEntry {
  auspicious: string[];
  inauspicious_examples: string[];
}

export interface DoorPadaTable {
  N: DoorPadaWallEntry;
  E: DoorPadaWallEntry;
  S: DoorPadaWallEntry;
  W: DoorPadaWallEntry;
  verification: string;
}

/**
 * A complete rules corpus the scorer can run: one per system (vastu,
 * fengshui, …). The engine machinery is corpus-agnostic; the corpus owns
 * the doctrine and the display strings.
 */
export interface RulesCorpus {
  /** Machine id matching every rule's `system:` key. */
  system: string;
  /** Display label for UIs ("Vastu", "Feng Shui"). */
  label: string;
  /** Heading for the counterfactual suggestion list. */
  suggestionHeading: string;
  rules: readonly RuleSpec[];
  sourceSha256: string;
}

/** Provenance multipliers per vastu-rules.md §2. */
export const TIER_MULTIPLIER: Record<Tier, number> = {
  1: 1.0,
  2: 0.7,
  3: 0.4,
};

export function effectiveWeight(baseWeight: number, tier: Tier): number {
  return baseWeight * TIER_MULTIPLIER[tier];
}
