/**
 * Build-time codegen: parses each rules corpus (vastu-rules.md,
 * fengshui-rules.md) and emits its generated TypeScript module — the same
 * schema and machinery for every system, per vastu-rules.md §10.
 *
 * Parser contract (vastu-rules.md §10): every fenced ```yaml block whose
 * first key is `id:` is a rule; `---` separates multiple rule docs within a
 * block; everything else is documentation. The block whose first key is
 * `door_padas:` is the §8 data table (vastu corpus only).
 *
 * The YAML parser below is a deliberate, hand-rolled SUBSET (scalars, inline
 * lists, inline maps, nested block maps, block sequences) — enough for the
 * rules files, zero dependencies. Anything it cannot interpret is a BUILD
 * FAILURE, never a silent drop.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------------------
// Minimal YAML-subset parser
// ---------------------------------------------------------------------------

type YamlValue = string | number | boolean | null | YamlValue[] | YamlMap;
interface YamlMap {
  [key: string]: YamlValue;
}

class YamlError extends Error {}

function stripComment(raw: string): string {
  // Strip ' #...' comments outside quotes/brackets (the file never uses '#'
  // inside a value).
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') depth--;
    else if (ch === '#' && depth === 0 && (i === 0 || raw[i - 1] === ' ' || raw[i - 1] === '\t')) {
      return raw.slice(0, i).trimEnd();
    }
  }
  return raw.trimEnd();
}

function parseScalar(raw: string): YamlValue {
  const s = raw.trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~' || s === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

/** Split by top-level commas (ignores commas inside nested [] / {}). */
function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(s.slice(start));
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

function parseInline(raw: string): YamlValue {
  const s = raw.trim();
  if (s.startsWith('[')) {
    if (!s.endsWith(']')) throw new YamlError(`unterminated list: ${s}`);
    return splitTopLevel(s.slice(1, -1)).map(parseInline);
  }
  if (s.startsWith('{')) {
    if (!s.endsWith('}')) throw new YamlError(`unterminated map: ${s}`);
    const map: YamlMap = {};
    for (const entry of splitTopLevel(s.slice(1, -1))) {
      const idx = entry.indexOf(':');
      if (idx < 0) throw new YamlError(`bad inline map entry: ${entry}`);
      map[entry.slice(0, idx).trim()] = parseInline(entry.slice(idx + 1));
    }
    return map;
  }
  return parseScalar(s);
}

interface Line {
  indent: number;
  content: string; // trimmed, comment-stripped, non-empty
}

function toLines(text: string): Line[] {
  const lines: Line[] = [];
  for (const raw of text.split('\n')) {
    const stripped = stripComment(raw);
    const content = stripped.trim();
    if (content.length === 0) continue;
    const indent = stripped.length - stripped.trimStart().length;
    lines.push({ indent, content });
  }
  return lines;
}

/** Parses a block map from lines[i..] at the given indent. */
function parseBlockMap(lines: Line[], startIndex: number, indent: number): { value: YamlMap; next: number } {
  const map: YamlMap = {};
  let i = startIndex;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.indent < indent) break;
    if (line.indent > indent) throw new YamlError(`unexpected indent at: ${line.content}`);
    if (line.content.startsWith('- ')) break; // sequence at same indent = parent's problem
    const idx = line.content.indexOf(':');
    if (idx < 0) throw new YamlError(`expected 'key: value', got: ${line.content}`);
    const key = line.content.slice(0, idx).trim();
    const rest = line.content.slice(idx + 1).trim();
    if (rest.length > 0) {
      map[key] = parseInline(rest);
      i++;
    } else {
      // Nested block: map or sequence, determined by the next line.
      const next = lines[i + 1];
      if (!next || next.indent <= indent) {
        map[key] = null;
        i++;
      } else if (next.content.startsWith('- ')) {
        const seq = parseBlockSequence(lines, i + 1, next.indent);
        map[key] = seq.value;
        i = seq.next;
      } else {
        const nested = parseBlockMap(lines, i + 1, next.indent);
        map[key] = nested.value;
        i = nested.next;
      }
    }
  }
  return { value: map, next: i };
}

function parseBlockSequence(lines: Line[], startIndex: number, indent: number): { value: YamlValue[]; next: number } {
  const items: YamlValue[] = [];
  let i = startIndex;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.indent !== indent || !line.content.startsWith('- ')) break;
    const inline = line.content.slice(2).trim();
    const itemIndent = line.indent + 2;
    if (inline.includes(':') && !inline.startsWith('[') && !inline.startsWith('{')) {
      // Map item: "- key: value" plus continuation lines at itemIndent.
      const idx = inline.indexOf(':');
      const map: YamlMap = {};
      map[inline.slice(0, idx).trim()] = parseInline(inline.slice(idx + 1));
      i++;
      if (i < lines.length && lines[i]!.indent === itemIndent && !lines[i]!.content.startsWith('- ')) {
        const rest = parseBlockMap(lines, i, itemIndent);
        Object.assign(map, rest.value);
        i = rest.next;
      }
      items.push(map);
    } else {
      items.push(parseInline(inline));
      i++;
    }
  }
  return { value: items, next: i };
}

function parseYamlDocument(text: string): YamlMap {
  const lines = toLines(text);
  if (lines.length === 0) return {};
  const { value, next } = parseBlockMap(lines, 0, lines[0]!.indent);
  if (next !== lines.length) {
    throw new YamlError(`trailing unparsed content at: ${lines[next]!.content}`);
  }
  return value;
}

/** Splits a fenced block into documents on top-level '---' lines. */
function splitDocuments(block: string): string[] {
  const docs: string[] = [];
  let current: string[] = [];
  for (const line of block.split('\n')) {
    if (line.trim() === '---') {
      docs.push(current.join('\n'));
      current = [];
    } else {
      current.push(line);
    }
  }
  docs.push(current.join('\n'));
  return docs.filter((d) => d.trim().length > 0);
}

// ---------------------------------------------------------------------------
// Rule extraction and validation
// ---------------------------------------------------------------------------

const TIERS = [1, 2, 3];
const CITATION_FLAGS = ['V', 'C', 'A', 'T'];
const REQUIRED_KEYS = ['id', 'system', 'tier', 'citation_flag', 'base_weight', 'applies_to', 'scoring'];

/** Must mirror the runtime registry in src/scoring.ts (asserted by tests). */
const KNOWN_SCORING = [
  'overlap_penalty',
  'point_clearance_avg',
  'angle_graded',
  'sector_graded',
  'sector_graded_orientation',
  'density_gradient',
  'pada_table_lookup',
  'direction_preference',
  'binary',
  'aperture_ratio_graded',
  'rectangularity_graded',
  'corner_deviation',
  'ayadi_modular',
  'slope_direction_graded',
  'road_thrust_graded',
];

/** Binary predicates the engine implements, keyed by exact source string. */
const KNOWN_PREDICATES = [
  'stair_rotation == clockwise',
  'not collinear(main_entrance, rear_door, tol=0.5_pada)',
];

const FURNITURE_FEATURES = ['bed', 'safe', 'treasury', 'storage_heavy'];
const FIXTURE_FEATURES = ['main_entrance', 'staircase', 'water_source', 'door', 'window', 'column'];

const ROOM_LABELS = [
  'kitchen', 'bedroom_master', 'bedroom_child', 'bedroom_guest', 'pooja',
  'toilet', 'bathroom', 'living', 'dining', 'study', 'storage',
  'staircase_room', 'garage', 'balcony', 'other',
];

/** The 32-outer-deity ring names (ascii-normalized), for §8 validation. */
const RING_NAMES = [
  'isha', 'parjanya', 'jayanta', 'indra', 'surya', 'satya', 'bhrisha', 'antariksha',
  'agni', 'pushan', 'vitatha', 'grihakshata', 'yama', 'gandharva', 'bhringaraja', 'mriga',
  'pitri', 'dauvarika', 'sugriva', 'pushpadanta', 'varuna', 'asura', 'shosha', 'roga',
  'vayu', 'naga', 'mukhya', 'bhallata', 'soma', 'bhujaga', 'aditi', 'diti',
];

function fail(source: string, errors: string[]): never {
  process.stderr.write(`\nRULES BUILD FAILED for ${source} (${errors.length} error(s)):\n`);
  for (const e of errors) process.stderr.write(`  - ${e}\n`);
  process.stderr.write(`\nNo rule may be silently dropped; fix ${source} or the engine.\n`);
  process.exit(1);
}

function inputClassFor(appliesTo: string, errors: string[], id: string): string {
  if (appliesTo === 'all_plans') return 'structural';
  const roomsMatch = /^rooms\[([^\]]+)\]$/.exec(appliesTo);
  if (roomsMatch) {
    for (const label of roomsMatch[1]!.split(',').map((s) => s.trim())) {
      if (!ROOM_LABELS.includes(label)) {
        errors.push(`${id}: applies_to references unknown room label '${label}'`);
      }
    }
    return 'structural';
  }
  const featMatch = /^features\[([^\]]+)\]$/.exec(appliesTo);
  if (featMatch) {
    const kinds = featMatch[1]!.split(',').map((s) => s.trim());
    const allFurniture = kinds.every((k) => FURNITURE_FEATURES.includes(k));
    const allFixture = kinds.every((k) => FIXTURE_FEATURES.includes(k));
    if (allFurniture) return 'furniture';
    if (allFixture) return 'fixtures';
    errors.push(`${id}: applies_to '${appliesTo}' mixes or references unknown feature kinds`);
    return 'fixtures';
  }
  switch (appliesTo) {
    case 'plans_with_structural_elements':
    case 'plans_with_two_exterior_doors':
    case 'plans_with_openings':
      return 'fixtures';
    case 'plans_with_elevation':
    case 'plans_with_surroundings':
      return 'surroundings';
    case 'plans_with_real_dimensions':
      return 'dimensions';
    default:
      errors.push(`${id}: applies_to '${appliesTo}' does not map to a known input class (§10)`);
      return 'structural';
  }
}

interface SubcheckOut {
  id: string;
  baseWeight: number;
  scoring: string;
  predicate: string;
}

interface RuleOut {
  id: string;
  system: string;
  tier: number;
  citationFlag: string;
  baseWeight: number;
  appliesTo: string;
  inputClass: string;
  scoring: string;
  enabled: boolean;
  params: Record<string, YamlValue>;
  subchecks: SubcheckOut[];
}

/** One generated module per rules corpus; identical schema and validation. */
interface CorpusConfig {
  /** Markdown source at the repo root. */
  source: string;
  /** Output module name in src/. */
  out: string;
  /** Export identifier for the rules array. */
  rulesExport: string;
  /** Export identifier for the source hash. */
  shaExport: string;
  /** Every rule's `system:` key must equal this. */
  system: string;
  /** Emit the DOOR_PADAS table (required true for the vastu corpus). */
  emitDoorPadas: boolean;
}

const CORPUS_CONFIGS: CorpusConfig[] = [
  {
    source: 'vastu-rules.md',
    out: 'rules.generated.ts',
    rulesExport: 'RULES',
    shaExport: 'RULES_SOURCE_SHA256',
    system: 'vastu',
    emitDoorPadas: true,
  },
  {
    source: 'fengshui-rules.md',
    out: 'fengshui-rules.generated.ts',
    rulesExport: 'FENGSHUI_RULES',
    shaExport: 'FENGSHUI_RULES_SOURCE_SHA256',
    system: 'fengshui',
    emitDoorPadas: false,
  },
];

function main(): void {
  for (const config of CORPUS_CONFIGS) generate(config);
}

function generate(config: CorpusConfig): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = join(here, '..', '..', '..');
  const sourcePath = join(repoRoot, config.source);
  const source = readFileSync(sourcePath, 'utf8');
  const errors: string[] = [];

  const blocks: string[] = [];
  const fence = /```yaml\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = fence.exec(source)) !== null) blocks.push(m[1]!);
  if (blocks.length === 0) fail(config.source, [`no fenced yaml blocks found in ${config.source}`]);

  // Rule titles from the '#### XX-YY — Title' headings (display only).
  const titles = new Map<string, string>();
  const heading = /^####\s+([A-Z]{2}-[A-Za-z0-9]+)\s+—\s+(.+)$/gm;
  let h: RegExpExecArray | null;
  while ((h = heading.exec(source)) !== null) titles.set(h[1]!, h[2]!.trim());
  const titleFor = (id: string): string => {
    if (titles.has(id)) return titles.get(id)!;
    const parent = id.replace(/[a-z]+$/, '');
    return titles.get(parent) ?? id;
  };

  const rules: RuleOut[] = [];
  let doorPadas: YamlMap | null = null;

  for (const block of blocks) {
    for (const docText of splitDocuments(block)) {
      const firstKey = toLines(docText)[0]?.content.split(':')[0]?.trim();
      let doc: YamlMap;
      try {
        doc = parseYamlDocument(docText);
      } catch (e) {
        errors.push(`yaml parse error in block starting '${firstKey}': ${(e as Error).message}`);
        continue;
      }
      if (firstKey === 'id') {
        rules.push(toRule(doc, errors));
      } else if (firstKey === 'door_padas') {
        doorPadas = doc['door_padas'] as YamlMap;
      } else {
        errors.push(`unrecognized yaml block starting with key '${firstKey}' — not a rule (id:) or known data table`);
      }
    }
  }

  // Cross-rule validation.
  const seen = new Set<string>();
  for (const rule of rules) {
    if (seen.has(rule.id)) errors.push(`duplicate rule id '${rule.id}'`);
    seen.add(rule.id);
    if (rule.system !== config.system) {
      errors.push(`${rule.id}: system must be '${config.system}' in ${config.source} (got '${rule.system}')`);
    }
    for (const sub of rule.subchecks) {
      if (seen.has(sub.id)) errors.push(`duplicate rule id '${sub.id}' (subcheck)`);
      seen.add(sub.id);
    }
    if (rule.scoring === 'pada_table_lookup') {
      const table = rule.params['table'];
      if (table !== 'door_padas') {
        errors.push(`${rule.id}: unknown pada table '${String(table)}'`);
      } else if (!doorPadas) {
        errors.push(`${rule.id}: references door_padas but the §8 table was not found`);
      }
    }
    if (rule.scoring === 'binary') {
      const predicate = String(rule.params['predicate'] ?? '');
      if (!KNOWN_PREDICATES.includes(predicate)) {
        errors.push(`${rule.id}: binary predicate not implemented by the engine: '${predicate}'`);
      }
    }
  }

  // Validate the door-pada table: auspicious names must resolve to ring
  // names ('X_adjacent' resolves to X). inauspicious_examples are
  // documentation-only and deliberately not validated as ring names.
  if (doorPadas) {
    validateDoorPadas(doorPadas, errors);
  } else if (config.emitDoorPadas) {
    errors.push('door_padas table (§8) not found');
  }

  if (errors.length > 0) fail(config.source, errors);

  const hash = createHash('sha256').update(source).digest('hex');
  const withTitles = rules.map((r) => ({ ...r, title: titleFor(r.id) }));
  const sortedRules = withTitles.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const typeImports = config.emitDoorPadas ? 'DoorPadaTable, RuleSpec' : 'RuleSpec';
  let out = `/**
 * AUTO-GENERATED from ${config.source} — DO NOT EDIT BY HAND.
 * Regenerate with: npm run generate:rules (workspace @vastu/engine)
 *
 * Source sha256: ${hash}
 */

import type { ${typeImports} } from './rules-schema.js';

export const ${config.shaExport} = '${hash}';

export const ${config.rulesExport}: readonly RuleSpec[] = ${JSON.stringify(sortedRules, null, 2)} as unknown as readonly RuleSpec[];
`;
  if (config.emitDoorPadas) {
    out += `
export const DOOR_PADAS: DoorPadaTable = ${JSON.stringify(doorPadas, null, 2)} as unknown as DoorPadaTable;
`;
  }

  const outPath = join(here, '..', 'src', config.out);
  writeFileSync(outPath, out);
  process.stdout.write(`generated ${sortedRules.length} rules (${config.system}) -> src/${config.out}\n`);
}

function validateDoorPadas(doorPadas: YamlMap, errors: string[]): void {
  for (const wall of ['N', 'E', 'S', 'W']) {
    const entry = doorPadas[wall];
    if (entry === undefined || entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`door_padas: missing or malformed wall entry '${wall}'`);
      continue;
    }
    const auspicious = (entry as YamlMap)['auspicious'];
    if (!Array.isArray(auspicious) || auspicious.length === 0) {
      errors.push(`door_padas.${wall}: 'auspicious' must be a non-empty list`);
      continue;
    }
    for (const name of auspicious) {
      const resolved = String(name).replace(/_adjacent$/, '');
      if (!RING_NAMES.includes(resolved)) {
        errors.push(`door_padas.${wall}: auspicious pada '${String(name)}' does not resolve to a known ring deity`);
      }
    }
  }
}

function toRule(doc: YamlMap, errors: string[]): RuleOut {
  const id = String(doc['id'] ?? '?');
  for (const key of REQUIRED_KEYS) {
    if (doc[key] === undefined || doc[key] === null) {
      errors.push(`${id}: missing required key '${key}'`);
    }
  }
  const tier = doc['tier'];
  if (typeof tier !== 'number' || !TIERS.includes(tier)) {
    errors.push(`${id}: tier must be 1, 2, or 3 (got ${String(tier)})`);
  }
  const weight = doc['base_weight'];
  if (typeof weight !== 'number' || !Number.isInteger(weight) || weight < 1 || weight > 10) {
    errors.push(`${id}: base_weight must be an integer in 1..10 (got ${String(weight)})`);
  }
  const flag = String(doc['citation_flag'] ?? '');
  if (!CITATION_FLAGS.includes(flag)) {
    errors.push(`${id}: citation_flag must be one of V|C|A|T (got '${flag}')`);
  }
  const scoring = String(doc['scoring'] ?? '');
  if (!KNOWN_SCORING.includes(scoring)) {
    errors.push(`${id}: no registered scoring function '${scoring}'`);
  }
  const appliesTo = String(doc['applies_to'] ?? '');
  const inputClass = inputClassFor(appliesTo, errors, id);
  const enabled = doc['enabled'] === false ? false : true;

  const subchecks: SubcheckOut[] = [];
  const rawSubs = doc['subchecks'];
  if (rawSubs !== undefined && rawSubs !== null) {
    if (!Array.isArray(rawSubs)) {
      errors.push(`${id}: subchecks must be a sequence`);
    } else {
      for (const raw of rawSubs) {
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
          errors.push(`${id}: malformed subcheck entry`);
          continue;
        }
        const sub = raw as YamlMap;
        const subScoring = String(sub['scoring'] ?? '');
        if (subScoring !== 'binary') {
          errors.push(`${id}: subcheck scoring '${subScoring}' not supported (binary only)`);
        }
        const subWeight = sub['base_weight'];
        if (typeof subWeight !== 'number' || subWeight < 1 || subWeight > 10) {
          errors.push(`${id}: subcheck base_weight must be 1..10`);
        }
        subchecks.push({
          id: String(sub['id'] ?? `${id}-sub`),
          baseWeight: typeof subWeight === 'number' ? subWeight : 1,
          scoring: subScoring,
          predicate: String(sub['predicate'] ?? ''),
        });
      }
    }
  }

  const params: Record<string, YamlValue> = {};
  const consumed = new Set([...REQUIRED_KEYS, 'enabled', 'subchecks']);
  for (const key of Object.keys(doc).sort()) {
    if (!consumed.has(key)) params[key] = doc[key]!;
  }

  return {
    id,
    system: String(doc['system'] ?? ''),
    tier: typeof tier === 'number' ? tier : 1,
    citationFlag: flag,
    baseWeight: typeof weight === 'number' ? weight : 1,
    appliesTo,
    inputClass,
    scoring,
    enabled,
    params,
    subchecks,
  };
}

main();
