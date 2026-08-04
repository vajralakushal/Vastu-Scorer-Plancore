/**
 * Report assembly: applicability filtering, provenance-weighted aggregation,
 * Canonical (tiers 1-2) + Contemporary (tiers 1-3) scores, and coverage —
 * exactly per vastu-rules.md §2.
 *
 * Determinism: rules are evaluated in sorted-id order, but no output may
 * depend on evaluation order — the weighted mean is order-independent up to
 * float association, which is fixed by the documented sorted iteration.
 */

import type { PlanDocument } from 'plancore';
import { round } from './constants.js';
import { buildContext } from './grid.js';
import { RULES, RULES_SOURCE_SHA256 } from './rules.generated.js';
import {
  effectiveWeight,
  type CitationFlag,
  type InputClass,
  type RulesCorpus,
  type Tier,
} from './rules-schema.js';
import { SCORING_FUNCTIONS } from './scoring.js';

export const ENGINE_VERSION = '0.1.0';

export interface RuleResult {
  id: string;
  tier: Tier;
  citationFlag: CitationFlag;
  inputClass: InputClass;
  applicable: boolean;
  /** Present iff applicable; rounded to 4 decimals for stable output. */
  satisfaction?: number;
  /** base_weight x provenance multiplier, rounded to 2 decimals. */
  effectiveWeight: number;
  /** Deterministic, template-generated wording. No localization in v1. */
  reasons: string[];
}

export interface ScoreBlock {
  /** 0..100, one decimal; null when no rules in the tier set are applicable. */
  score: number | null;
  applicableRules: number;
  totalRules: number;
  applicableWeight: number;
  totalWeight: number;
}

export interface CoverageEntry {
  inputClass: InputClass;
  applicable: number;
  total: number;
  applicableWeight: number;
  totalWeight: number;
}

export interface Suggestion {
  kind: 'rotate_north' | 'swap_labels' | 'move_entrance';
  description: string;
  canonicalDelta: number;
  contemporaryDelta: number;
}

export interface ScoreReport {
  engineVersion: string;
  rulesSourceSha256: string;
  /**
   * The single floor this report covers — explicit, not implicit. Each
   * storey is scored independently with the same machinery; the rules
   * corpus defines no cross-floor aggregate, so none is invented here.
   */
  scoredFloor: number;
  canonical: ScoreBlock;
  contemporary: ScoreBlock;
  rules: RuleResult[];
  coverage: { byInputClass: CoverageEntry[]; statement: string };
  suggestions: Suggestion[];
}

const INPUT_CLASS_PHRASES: Record<InputClass, string> = {
  structural: 'no matching rooms/labels',
  fixtures: 'no matching fixtures',
  furniture: 'no furniture data',
  surroundings: 'no plot/surroundings data',
  dimensions: 'no real-world dimensions',
};

/**
 * Scores one floor of a plan without the counterfactual search.
 * `corpus` selects the rules system (default: the vastu corpus) — the
 * machinery is identical for every system.
 */
export function scorePlanBase(
  doc: PlanDocument,
  floorLevel = 0,
  corpus?: Pick<RulesCorpus, 'rules' | 'sourceSha256'>,
): ScoreReport {
  const rules = corpus?.rules ?? RULES;
  const sourceSha256 = corpus?.sourceSha256 ?? RULES_SOURCE_SHA256;
  const ctx = buildContext(doc, floorLevel);
  const results: RuleResult[] = [];

  // The corpus is sorted by id (generated + asserted); iterate as-is.
  for (const rule of rules) {
    const weight = effectiveWeight(rule.baseWeight, rule.tier);
    if (!rule.enabled) {
      results.push({
        id: rule.id,
        tier: rule.tier,
        citationFlag: rule.citationFlag,
        inputClass: rule.inputClass,
        applicable: false,
        effectiveWeight: round(weight, 2),
        reasons: ['Rule is disabled in this engine version (v2 feature).'],
      });
      continue;
    }
    const fn = SCORING_FUNCTIONS[rule.scoring];
    if (!fn) {
      // Unreachable if the build ran; never silently drop a rule.
      throw new Error(`no scoring implementation for ${rule.id} ('${rule.scoring}')`);
    }
    const outcome = fn(rule, ctx);
    const result: RuleResult = {
      id: rule.id,
      tier: rule.tier,
      citationFlag: rule.citationFlag,
      inputClass: rule.inputClass,
      applicable: outcome.applicable,
      effectiveWeight: round(weight, 2),
      reasons: outcome.reasons,
    };
    if (outcome.applicable && outcome.satisfaction !== undefined) {
      result.satisfaction = round(outcome.satisfaction, 4);
    }
    results.push(result);

    for (const sub of rule.subchecks) {
      const subWeight = effectiveWeight(sub.baseWeight, rule.tier);
      const subOutcome = SCORING_FUNCTIONS['binary']!(
        {
          id: sub.id,
          title: sub.id,
          system: rule.system,
          tier: rule.tier,
          citationFlag: rule.citationFlag,
          baseWeight: sub.baseWeight,
          appliesTo: rule.appliesTo,
          inputClass: rule.inputClass,
          scoring: 'binary',
          enabled: true,
          params: { predicate: sub.predicate },
          subchecks: [],
        },
        ctx,
      );
      const subResult: RuleResult = {
        id: sub.id,
        tier: rule.tier,
        citationFlag: rule.citationFlag,
        inputClass: rule.inputClass,
        applicable: subOutcome.applicable,
        effectiveWeight: round(subWeight, 2),
        reasons: subOutcome.reasons,
      };
      if (subOutcome.applicable && subOutcome.satisfaction !== undefined) {
        subResult.satisfaction = round(subOutcome.satisfaction, 4);
      }
      results.push(subResult);
    }
  }

  const canonical = scoreBlock(results, (t) => t <= 2);
  const contemporary = scoreBlock(results, () => true);
  const coverage = buildCoverage(results, canonical, contemporary, ctx.floor.level);

  return {
    engineVersion: ENGINE_VERSION,
    rulesSourceSha256: sourceSha256,
    scoredFloor: ctx.floor.level,
    canonical,
    contemporary,
    rules: results,
    coverage,
    suggestions: [],
  };
}

function scoreBlock(results: RuleResult[], tierFilter: (tier: Tier) => boolean): ScoreBlock {
  let weightedSum = 0;
  let applicableWeight = 0;
  let totalWeight = 0;
  let applicableRules = 0;
  let totalRules = 0;
  for (const r of results) {
    if (!tierFilter(r.tier)) continue;
    totalRules++;
    totalWeight += r.effectiveWeight;
    if (r.applicable && r.satisfaction !== undefined) {
      applicableRules++;
      applicableWeight += r.effectiveWeight;
      weightedSum += r.effectiveWeight * r.satisfaction;
    }
  }
  return {
    score: applicableWeight > 0 ? round((100 * weightedSum) / applicableWeight, 1) : null,
    applicableRules,
    totalRules,
    applicableWeight: round(applicableWeight, 2),
    totalWeight: round(totalWeight, 2),
  };
}

function buildCoverage(
  results: RuleResult[],
  canonical: ScoreBlock,
  contemporary: ScoreBlock,
  floorLevel: number,
): { byInputClass: CoverageEntry[]; statement: string } {
  const classes: InputClass[] = ['structural', 'fixtures', 'furniture', 'surroundings', 'dimensions'];
  const byInputClass: CoverageEntry[] = [];
  for (const inputClass of classes) {
    const inClass = results.filter((r) => r.inputClass === inputClass);
    const applicable = inClass.filter((r) => r.applicable);
    byInputClass.push({
      inputClass,
      applicable: applicable.length,
      total: inClass.length,
      applicableWeight: round(applicable.reduce((s, r) => s + r.effectiveWeight, 0), 2),
      totalWeight: round(inClass.reduce((s, r) => s + r.effectiveWeight, 0), 2),
    });
  }

  const gaps: string[] = [];
  for (const entry of byInputClass) {
    const missing = entry.total - entry.applicable;
    if (missing > 0) {
      gaps.push(`${missing} rule(s) inapplicable (${INPUT_CLASS_PHRASES[entry.inputClass]})`);
    }
  }
  const canonicalPart = canonical.score === null
    ? 'Canonical —/100 (no applicable canonical-tier rules)'
    : `Canonical ${canonical.score}/100 — computed from ${canonical.applicableRules} of ${canonical.totalRules} canonical-tier rules`;
  const contemporaryPart = contemporary.score === null
    ? 'Contemporary —/100 (no applicable rules)'
    : `Contemporary ${contemporary.score}/100 — computed from ${contemporary.applicableRules} of ${contemporary.totalRules} rules`;
  const gapPart = gaps.length > 0 ? ` ${gaps.join('; ')}.` : ' All rules applicable.';
  const statement = `${canonicalPart}. ${contemporaryPart}. Scored floor ${floorLevel} only.${gapPart}`;
  return { byInputClass, statement };
}
