# instructions.md — Vastu Scorer & Plancore

**Purpose of this file:** complete implementation instructions for building
this product from scratch. Read this file and `vastu-rules.md` in full before
writing any code. `vastu-rules.md` is the single source of truth for all
scoring behavior — no rule may exist in code that does not exist there.

---

## 1. Vision (what we are actually building)

Two products in one repo, deliberately decoupled:

1. **`plancore`** — an open-source, dependency-light TypeScript library for
   representing, editing, and analyzing architectural floor plans *in code*.
   Think "Blender's data model, but headless and for 2D floor plans": a
   versioned, serializable document model plus pure geometric operations.
   **Endgame ambition: this becomes a standard library architects reach for
   to create/exchange floor plans programmatically.** It must know nothing
   about Vastu. Design every API as if Vastu were just its first client.

2. **The Vastu app** — a static web app where a user uploads a floor-plan
   image/PDF, traces it in a keyboard-first editor built on plancore, and
   receives a deterministic Vastu compliance report (two scores + per-rule
   breakdown + counterfactual suggestions), powered by an engine that parses
   `vastu-rules.md` directly.

**Non-negotiable constraints (already decided — do not relitigate):**
- **Zero ML/LLM in the product path.** No OCR, no vision models, no API calls
  to language models. Extraction is human tracing. (A frozen auto-trace assist
  is a *future* feature and even then must never touch the scoring path.)
- **Determinism contract:** identical plan JSON + identical rules file ⇒
  identical output, bit-for-bit, on every platform. No `Math.random`, no
  `Date.now`, no locale-dependent string ops, no float-order-dependent
  reductions in scoring code. Rule evaluation order must never affect results.
- **Runs entirely client-side.** The deployed artifact is a static site
  (plain files; deployable on GitHub Pages/Netlify). "Self-hosting" must mean
  cloning the repo, `npm install && npm run build`, and opening the output.
  Modest hardware is the target; no server component in the MVP.
- **Language:** TypeScript everywhere, strict mode.
- **Two scores always:** Canonical (Tiers 1–2) and Contemporary (Tiers 1–3),
  plus coverage reporting, exactly as specified in `vastu-rules.md` §2.

---

## 2. Repository layout

```
/
├── vastu-rules.md            # source of truth (copy provided; do not rewrite)
├── instructions.md           # this file
├── packages/
│   ├── plancore/             # the architectural library (vastu-agnostic)
│   └── vastu-engine/         # rules parser + scorer + mutation search
├── apps/
│   └── web/                  # editor + report UI, builds to static files
├── fixtures/                 # golden plans + expected score JSON
└── docs/
```

npm workspaces monorepo. `vastu-engine` depends on `plancore`; `web` depends
on both. `plancore` must have zero runtime dependencies (dev deps fine).
Suggested app stack: Vite + React (or Preact) + SVG rendering for the editor.
Keep the editor's rendering layer thin enough that plancore stays headless.

---

## 3. Milestones (implement strictly in order; each has acceptance criteria)

### M0 — Scaffold
- Monorepo with workspaces, TypeScript strict, ESLint, Prettier, Vitest, CI
  (GitHub Actions: lint + typecheck + test on push).
- License: choose MIT or Apache-2.0 (flag for the human to confirm; default
  MIT). Add CONTRIBUTING.md stub referencing the verification backlog in
  `vastu-rules.md` §9 as "good first issues."
- **Accept:** `npm test` runs green with a placeholder test in each package.

### M1 — plancore: document model + serialization
The heart of the project. Design carefully; everything sits on this.

Core types (sketch — refine, but preserve the layer separation):

```ts
interface PlanDocument {
  schemaVersion: string;            // semver; migrations required for bumps
  id: string;                       // stable UUID, supplied not generated
  meta: { title?: string; createdWith?: string };
  scale: Scale;                     // see §4 (to-scale vs not-to-scale)
  north: { angleDeg: number };      // 0 = up; plan-space definition
  floors: Floor[];
}
interface Floor {
  level: number;
  footprint?: Polygon;              // outer boundary; derivable from rooms
  rooms: Room[];                    // structural layer (always present)
  fixtures: Fixture[];              // doors, windows, stairs, columns, water
  furniture: FurnitureItem[];       // OPTIONAL layer — may be empty/absent
  surroundings?: Surroundings;      // plot, roads, slope — optional
}
interface Room { id: string; polygon: Polygon; label: RoomLabel; }
type RoomLabel = 'kitchen' | 'bedroom_master' | 'bedroom_child' |
  'bedroom_guest' | 'pooja' | 'toilet' | 'bathroom' | 'living' | 'dining' |
  'study' | 'storage' | 'staircase_room' | 'garage' | 'balcony' | 'other';
```

- **Furniture is a first-class optional layer.** Nothing in plancore or the
  engine may assume it exists. (`vastu-rules.md` §1.4 and §10 define how the
  scorer handles its absence — read them.)
- Geometry primitives: `Point`, `Segment`, `Polygon` (simple, CCW-normalized).
  Pure functions: area, centroid, point-in-polygon, polygon-rectangle
  intersection area, minimum-area bounding rectangle, polygon clipping against
  axis-aligned cells (needed for the 9×9 grid overlap). Implement clipping
  yourself (Sutherland–Hodgman is sufficient for convex clip cells) — no
  geometry dependency.
- Numeric policy: plan coordinates are numbers in "plan units" (px-like).
  Scoring comparisons use an explicit epsilon defined in ONE constants module.
  All reductions (sums over polygons/rules) iterate in a documented, sorted
  order (by id) so results are order-stable.
- Serialization: `toJSON`/`fromJSON` with schema validation (hand-rolled or
  zod as a dev-time-only dependency compiled in — prefer hand-rolled to keep
  zero deps) and a `migrate(oldDoc)` hook keyed on `schemaVersion`.
- **Accept:** round-trip property test (fromJSON(toJSON(d)) deep-equals d);
  geometry unit tests incl. degenerate polygons; 100% deterministic output
  verified by hashing serialized output across repeated runs.

### M2 — vastu-engine: rules parser
- Parse `vastu-rules.md` at **build time** (a codegen step producing a typed
  `rules.generated.ts`), not at runtime — keeps the runtime dependency-free
  and makes rule changes reviewable in diffs.
- Parser contract is defined in `vastu-rules.md` §10: every fenced yaml block
  whose first key is `id:` is a rule; `---` separates multiple rules per
  block; required keys `id, system, tier, citation_flag, base_weight,
  applies_to, scoring`.
- Validate: unique ids; tier ∈ {1,2,3}; weights 1–10; every `scoring` value
  has a registered scoring-function implementation; every `applies_to` maps
  to a known input class (§10 table). **Build must FAIL loudly on any rule
  the engine can't fully interpret** — silent rule-dropping is forbidden.
- **Accept:** parser ingests the current file and emits exactly the rule
  index in `vastu-rules.md` §7 (write a test asserting ids, tiers, effective
  weights match the table).

### M3 — vastu-engine: scorer
- Implement scoring exactly per `vastu-rules.md` §2: 9×9 grid fit, zone
  overlap fractions, sector-graded / overlap-penalty / binary / angle-graded /
  density-gradient / point-clearance scoring functions, provenance
  multipliers, applicability filtering, and the Canonical + Contemporary +
  coverage outputs.
- Output shape:

```ts
interface ScoreReport {
  canonical: ScoreBlock;            // tiers 1–2
  contemporary: ScoreBlock;         // tiers 1–3
  rules: RuleResult[];              // every rule: applicable?, s, w, reasons
  coverage: CoverageByInputClass;   // per vastu-rules.md §2
  suggestions: Suggestion[];        // filled in M5
}
interface RuleResult {
  id: string; applicable: boolean; satisfaction?: number;
  effectiveWeight: number;
  reasons: string[];                // human-readable, deterministic wording,
                                    // e.g. "Kitchen is 82% in NE (forbidden)"
}
```

- Reasons strings are part of the determinism contract: template-generated
  from computed numbers, fixed decimal formatting, no localization in v1.
- **Accept:** golden-file tests — ≥6 fixture plans in `/fixtures` (perfect
  plan, NE-toilet plan, rotated plan, L-shaped plan, furniture-free plan,
  kitchen-in-NE plan) with committed expected `ScoreReport` JSON. CI fails on
  any byte difference. Also property tests: rotating a plan's geometry AND
  north vector together by 90° leaves scores unchanged; removing the
  furniture layer changes only furniture-class rules' applicability.

### M4 — web app: the tracing editor
Keyboard-first, trace-over editor. This is the extraction strategy: the
uploaded image/PDF is a **background layer only** — never parsed, only
displayed (render PDFs via pdf.js to a canvas).

Core interactions:
- Upload background (png/jpeg/pdf) → drag/zoom/set opacity.
- Draw rooms: rectangle tool and polygon tool, with snapping (grid snap,
  orthogonal snap, vertex snap — each toggleable).
- Label rooms via a searchable dropdown (RoomLabel values + free text
  mapping to `other`).
- Place fixtures on walls (doors incl. main entrance, windows), and areas
  (stairs with optional rotation direction, columns, water sources).
- Optional furniture mode (bed with head-direction handle, safe, heavy
  storage) — visibly optional, skippable, and clearly marked as such.
- Set north: rotate a compass widget or type an angle.
- Undo/redo (command pattern over immutable PlanDocument states).
- Autosave to localStorage keyed by document id + explicit JSON export/import
  (the JSON is a plancore PlanDocument — this file format IS the product's
  interchange story).

**Keyboard shortcuts (implement exactly; publish in a `?` overlay):**

| Key | Action |
|-----|--------|
| `R` | rectangle room tool |
| `P` | polygon room tool |
| `V` | select/move tool |
| `D` | door tool (`Shift+D` = mark as main entrance) |
| `W` | window tool |
| `T` | stairs tool |
| `F` | toggle furniture mode |
| `L` | label selected room (opens dropdown, type-to-filter, Enter commits) |
| `N` | set-north mode (arrow keys rotate 1°, Shift+arrows 15°) |
| `S` | cycle snapping (grid → ortho → vertex → off) |
| `G` | toggle 9×9 pada-grid overlay |
| `B` | toggle background image visibility |
| `[` / `]` | background opacity down/up |
| `Esc` | cancel current tool/drawing |
| `Enter` | close polygon / commit |
| `Backspace/Delete` | delete selected |
| `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` | undo/redo |
| `Ctrl/Cmd+S` | export JSON |
| Arrow keys | nudge selection by 1 unit (Shift = 10) |
| `1–9` | quick-assign the 9 most common room labels to selection |
| `?` | shortcut overlay |

- Architect-endgame details: every mouse action must have a keyboard path;
  numeric coordinate entry for the selected vertex; tab cycles vertices.
- **Accept:** a user can trace the sample floor plan in `/fixtures` end-to-end
  without touching documentation; exported JSON validates against plancore;
  keyboard-only trace of a rectangle room + label + door is possible.

### M5 — report UI + counterfactual suggestions
- Score panel: both scores as gauges, tier legend, coverage statement
  (wording per `vastu-rules.md` §2 — partial-data plans must say so), and the
  per-rule table with reasons; clicking a rule highlights the offending/
  satisfying geometry on the plan with the pada grid visible.
- Citations displayed per rule, including the verification flag ([V]/[C]/
  [A]/[T]) with a tooltip explaining the flag — the honesty system is a UI
  feature, not just a docs feature.
- Counterfactuals per `vastu-rules.md` §2: re-score under (a) 8 north
  rotations, (b) all pairwise room-label swaps, (c) main entrance relocated
  to each exterior wall midpoint. Deterministic enumeration order; report the
  top 5 deltas as suggestions ("Swapping Kitchen ↔ Study: Canonical +11").
  Mutation search must reuse the pure scorer — no special-cased logic.
- **Accept:** golden tests extended to suggestion output; UI renders all six
  fixture plans' reports without errors.

### M6 — polish + release
- Static build; deploy workflow; README with GIFs; `plancore` published to
  npm as `0.x` with its own README positioning it as a general-purpose
  library (no Vastu mention in its core docs beyond "used by").
- Accessibility pass on the editor (focus management, ARIA on tools).
- **Accept:** Lighthouse ≥ 90 on the deployed site; fresh-clone-to-running
  takes ≤ 3 commands.

---

## 4. Scale: to-scale and not-to-scale plans (required in M1)

```ts
type Scale =
  | { mode: 'none' }                                  // not to scale
  | { mode: 'calibrated'; unitsPerPlanUnit: number;   // e.g. mm per px
      unit: 'mm' | 'cm' | 'm' | 'in' | 'ft' };
```

- Editor calibration flow: user draws a reference segment over the background
  and types its real length → engine computes `unitsPerPlanUnit`.
- **All MVP rules must be scale-invariant** (ratios, angles, overlap
  fractions) so `mode: 'none'` plans score identically to calibrated ones.
  Write a property test asserting this (uniformly scaling a calibrated plan's
  coordinates changes nothing).
- Rules gated on `plans_with_real_dimensions` (āyādi, VR-E3) activate only
  under `mode: 'calibrated'`. VR-E3 stays `enabled: false` until v2.

---

## 5. Future features (design for, do not build)

Keep these cheap to add later; reject any M1–M6 design that would block them:
- **Feng shui module:** a `fengshui-rules.md` in the same schema
  (`system: fengshui`), pluggable zone vocabulary (bagua grid instead of the
  9×9 maṇḍala). The engine's zone system must therefore be a parameter, not a
  constant.
- **Three.js visualization:** plancore should expose a clean geometry export
  (rooms as extrudable polygons with heights) so a 3D view is a renderer, not
  a data-model change. Add an optional `height` field to Room now, unused.
- **Āyādi scoring (v2):** already specified as VR-E3; needs calibrated mode.
- **Auto-trace assist:** a frozen, versioned model that pre-fills the editor.
  Architecturally: it may only ever produce a PlanDocument draft that the
  user confirms; the scorer must remain unable to accept raster input.
- **Multi-floor scoring:** the model supports floors[]; MVP scores floor 0
  only — make that explicit in the report, not implicit.

---

## 6. Working agreements for the implementing agent

- When `vastu-rules.md` and this file conflict on scoring semantics,
  `vastu-rules.md` wins; update this file and note it in the PR.
- Never edit rule content (weights, tiers, citations) without flagging it for
  human review — citation honesty is a project value; no verse number may be
  added from memory, only from checked sources.
- Every scoring change requires regenerating golden fixtures in the same PR,
  with the diff explained.
- Keep `plancore` publishable on its own at every commit: no imports from
  sibling packages, no Vastu vocabulary in its types (RoomLabel is the one
  deliberate seam — if it starts feeling Vastu-specific, generalize labels to
  string + a label-registry the engine owns).
- Prefer boring code. The novelty budget is spent on determinism and the
  rules corpus, not on clever abstractions.
