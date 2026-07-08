/**
 * @vastu/engine — deterministic Vastu scoring engine.
 *
 * Rules come exclusively from vastu-rules.md via build-time codegen
 * (npm run generate:rules); no scoring behavior exists in code that is not
 * in that file. Determinism contract: identical plan JSON + identical rules
 * file ⇒ identical ScoreReport, bit-for-bit.
 */

export { scorePlan, type ScoreOptions } from './score.js';
export { scoreBuilding } from './building.js';
export type { BuildingReport, FloorScore, BuildingOptions } from './building.js';
export { scorePlanBase, ENGINE_VERSION } from './report.js';
export type {
  ScoreReport,
  ScoreBlock,
  RuleResult,
  CoverageEntry,
  Suggestion,
} from './report.js';
export { computeSuggestions } from './suggest.js';
export { buildContext, ZONES, sector4, sector8, norm360 } from './grid.js';
export type { CompassContext, Grid, ZoneFractions } from './grid.js';
export { RULES, DOOR_PADAS, RULES_SOURCE_SHA256 } from './rules.generated.js';
export {
  TIER_MULTIPLIER,
  effectiveWeight,
  type RuleSpec,
  type SubcheckSpec,
  type Tier,
  type CitationFlag,
  type InputClass,
  type Zone,
  type DoorPadaTable,
} from './rules-schema.js';
export { SCORING_FUNCTIONS } from './scoring.js';
