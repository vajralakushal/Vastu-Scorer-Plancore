/**
 * The corpus registry: every rules system the engine ships, one entry per
 * generated corpus module. Scoring machinery is shared; a corpus is pure
 * data plus display strings. Adding a system = adding a rules markdown
 * file, a codegen config entry, and a registry entry here — no scoring
 * code.
 */

import type { RulesCorpus } from './rules-schema.js';
import { RULES, RULES_SOURCE_SHA256 } from './rules.generated.js';
import { FENGSHUI_RULES, FENGSHUI_RULES_SOURCE_SHA256 } from './fengshui-rules.generated.js';

export const VASTU_CORPUS: RulesCorpus = {
  system: 'vastu',
  label: 'Vastu',
  suggestionHeading: 'Would be more vastu if…',
  rules: RULES,
  sourceSha256: RULES_SOURCE_SHA256,
};

export const FENGSHUI_CORPUS: RulesCorpus = {
  system: 'fengshui',
  label: 'Feng Shui',
  suggestionHeading: 'Would be better feng shui if…',
  rules: FENGSHUI_RULES,
  sourceSha256: FENGSHUI_RULES_SOURCE_SHA256,
};

export const CORPORA: Record<string, RulesCorpus> = {
  vastu: VASTU_CORPUS,
  fengshui: FENGSHUI_CORPUS,
};
