# Engine interpretation decisions

`vastu-rules.md` is the source of truth for *what* is scored; this file
records the deterministic interpretations the engine had to pin down where
the rules file delegates detail to "the library." Every constant named here
lives in `packages/vastu-engine/src/constants.ts`.

## Coordinate and compass conventions

- Plan space is screen-like: x right, y **down**; angles are degrees
  clockwise from "up". `north.angleDeg = 0` means north is up.
- Compass space = plan rotated by `-north.angleDeg` (north up). Directional
  semantics (bed head, slope, road thrust) are evaluated here.
- Grid space = compass space rotated by the negated dominant-axis deviation
  (VR-B3 scores that deviation; the grid fit does not hide it). The 9x9 grid
  fits the AABB of the built footprint in grid space.
- Zones are the nine 3x3-pada blocks; C is the central block.

## Per-rule interpretation notes

- **VR-B1 (Brahmasthana):** interior walls are not modeled as entities, so
  the `wall` occupant contributes zero coverage in the MVP. Columns are
  charged as `COLUMN_PADA_COVERAGE` (1) pada each. `staircase` fatal
  occupant = staircase fixtures and `staircase_room` rooms.
- **Wall convention (model-level):** a boundary between rooms IS a wall
  unless an `opening` fixture spans it (open-plan transitions). Openings
  are currently unscored — no rule in the corpus consumes them — but they
  are the seam through which a future wall-aware VR-B1 (room-edge coverage
  of the central zone, minus openings) becomes computable without a schema
  change.
- **VR-B2 (marma):** the nine maha-marma points are taken as the
  corner/edge-midpoint/center intersections of the Brahmasthana (grid lines
  3, 4.5, 6 in pada units) — a documented approximation pending §9.7
  verification of the vamsa diagonal endpoints. Only columns count as
  piercing members in the MVP; walls are not classified load-bearing.
- **VR-C9 (mass gradient):** heavy-mass proxies are storage /
  staircase_room / garage rooms, staircase fixtures, and heavy-storage
  furniture. Quadrants are the SW/NE quarters of the grid bbox;
  `s = clamp(0.5 + 2.0 * (d_SW - d_NE))`. No heavy mass at all → neutral 0.5.
- **VR-C13 (bed head):** head direction is snapped to the nearest of the
  four cardinals (ties resolve clockwise) since the rule's lists are
  cardinal-only.
- **VR-D1a (door pada):** the 32-deity ring is mapped clockwise from Isha at
  the NE corner, 9 padas per wall with shared corners. `X_adjacent` names
  resolve to X. `inauspicious_examples` entries are documentation-only. A
  main entrance on a non-auspicious pada scores `NEUTRAL_PADA_SCORE` (0.3).
- **VR-D2 (axial doors):** exterior doors are those whose midpoint lies
  within `EXTERIOR_TOL_PADAS` (0.25) padas of the footprint boundary;
  axial alignment = midpoints within 0.5 pada on either axis (the tolerance
  is bound to the exact predicate string in the rule).
- **VR-E1 (rectangularity):** with no explicit footprint the built area is
  the sum of room areas (rooms assumed pairwise disjoint) over the
  min-area bounding rectangle of the room points.
- **VR-E2 (corners):** cut fraction per corner = uncovered fraction of the
  corner 3x3 zone. NE cut weight 1.0, other corners 0.4. Extensions beyond
  the bounding box cannot be represented by a simple footprint polygon and
  are NOT modeled in the MVP — stated honestly rather than approximated.
- **VR-A1 (slope):** 8-way sector; ideal → 1, worst (SW) → 0, otherwise
  `SLOPE_OTHER_SCORE` (0.4).
- **VR-A2 (road thrust):** per dead-end road, the struck zone is the 8-way
  sector of the vector from footprint centroid to the nearer centerline
  endpoint; grading table `ROAD_THRUST_SCORES` (NE 0.6 … SW 0.0); average
  over dead-end roads sorted by id; no dead-end roads → 1.
- **Sector-graded rules with multiple matching items** average item scores
  in sorted-id order.

## Multi-storey scoring

- Every floor is scored **independently** with the ordinary scorer
  (`scorePlan(doc, { floor: n })`); each report names its floor explicitly.
- The whole-building "overall" score (`scoreBuilding`) is an **engine
  convention, not a rule**: a built-area-weighted mean of per-floor scores
  (floor weight = footprint area, else sum of room areas; roomless floors
  weigh 0 and are named as unscored). The classical corpus scores a floor
  plan and defines no multi-storey aggregate — the report statement says so
  verbatim. If a textual basis for multi-floor treatment is ever verified,
  it belongs in vastu-rules.md first (human review) and supersedes this.

## Determinism mechanics

- Rules are code-generated sorted by id and evaluated in that order; all
  aggregations iterate items sorted by id.
- Satisfactions are rounded to 4 decimals, weights to 2, scores to 1 —
  fixed, locale-free formatting; reason strings are template-generated.
- Golden reports are canonical JSON (sorted keys); CI fails on any byte
  difference. Regenerate with `npm run regen:goldens -w @vastu/engine` and
  explain the diff in the same PR.

## Multi-corpus scoring (feng shui)

- **One schema, N systems.** `fengshui-rules.md` compiles through the same
  codegen and scores through the same runtime as the vastu corpus; the
  corpus registry lives in `packages/vastu-engine/src/corpora.ts`. The
  engine's nine zones are read as the Later-Heaven bagua's nine palaces —
  the 3x3 palace grid and the pada-grid zone blocks are structurally the
  same object, which is what makes the machinery shareable.
- **`center_name` scoring param.** `overlap_penalty` reason strings name
  the center zone from the rule's `center_name` param (default
  'Brahmasthana', so all vastu golden reports are byte-identical); the
  feng shui corpus passes 'taiji (central palace)'. The rules file, not
  the engine, owns the cosmological vocabulary.
- **Stove proxy.** Plan documents model rooms, not appliances; FS-C1
  scores the kitchen room's palace as a proxy for stove position, and the
  rules file says so rather than implying sub-room precision.
- **No feng shui golden fixtures yet.** The vastu corpus keeps its
  byte-identical goldens; the feng shui corpus is covered by index/
  determinism tests (`fengshui.test.ts`). Adding `*.fengshui.report.json`
  goldens (and teaching regen-goldens.ts about corpora) is the natural
  next step once the corpus stabilizes past v0.1.
- **Live scoring HUD.** The editor exposes `onLiveChange` (fired on every
  live-drag mutation while `editor.doc` reflects in-flight geometry); the
  app scores it with `scorePlanBase` (no counterfactual search) throttled
  to ~80 ms, and runs the full suggestion search only on the settled
  300 ms debounce. Score deltas always compare within one (floor, system)
  pair — switching either resets the baseline.
