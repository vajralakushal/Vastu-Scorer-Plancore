# vastu-rules.md

**The canonical rules corpus for the Vastu scoring engine.**
Version 0.2.0 · License: (to match project license) · Status: draft for review

This file is the single source of truth for every rule the engine scores. It is
written to be *both* human-readable and machine-parseable: every rule carries a
fenced `yaml` block that the TypeScript library ingests directly. No rule may
exist in code that does not exist in this file.

---

## 1. Design principles

1. **Determinism.** Every rule must be expressible as a pure function
   `score(plan) → s ∈ [0, 1]`. No rule may require judgment, vibes, or a model.
   If a rule cannot be formalized, it lives in §9 (Backlog) until it can.
2. **Citation honesty.** No verse number in this file is fabricated. Every
   citation carries a verification flag (§3). Where a rule is traditional but
   has no locatable primary verse, the file says so plainly. Contributors who
   verify a citation against a printed edition may upgrade its flag via PR.
3. **Provenance-weighted scoring.** Rules are tiered by how close they sit to
   the primary texts (§4). Tier affects weight, and the engine emits two
   scores so canonical and contemporary views never contaminate each other.
4. **Applicability.** Rules only count when they apply. A plan with no pooja
   room is not penalized on pooja-room rules; those rules drop out of both the
   numerator and the denominator. This extends to **input completeness**:
   floor plans frequently omit furniture (beds, safes), fixtures, surroundings,
   and real-world dimensions. Every rule's `applies_to` selector maps to an
   input class (§10), and rules whose input class is absent are silently
   inapplicable — never scored as violations. A furniture-free plan is a
   first-class citizen, not a degraded one.
5. **Extensibility.** The schema is system-agnostic. A future
   `fengshui-rules.md` uses the same schema with a different `system:` key,
   and the engine scores it with the same machinery.

---

## 2. Scoring model

For a tier set *T* (see below) and a plan *P*:

```
Score_T(P) = 100 × Σ_{i ∈ applicable(T,P)} w_i · s_i(P)
                   ─────────────────────────────────────
                   Σ_{i ∈ applicable(T,P)} w_i
```

- `s_i(P) ∈ [0,1]` is the rule's satisfaction function (binary, sector-graded,
  or overlap-graded; declared per rule).
- `w_i = base_weight × provenance_multiplier`
  - Tier 1 (canonical): ×1.0
  - Tier 2 (classical-traditional): ×0.7
  - Tier 3 (modern-popular): ×0.4
- **Two scores are always emitted:**
  - **Canonical Score** — Tiers 1–2 only.
  - **Contemporary Score** — Tiers 1–3.
  This is deliberate: blending would let unverifiable modern rules dilute the
  textual ones, and hiding Tier 3 would misrepresent what most practitioners
  today actually check. Showing both makes the divergence itself informative.
- **Coverage is always emitted alongside both scores:** the count and total
  effective weight of applicable vs. total rules, broken down by input class
  (§10). A plan scored without furniture data must display something like
  "Canonical 74/100 — computed from 14 of 25 rules; 6 rules inapplicable
  (no furniture layer), 5 inapplicable (no plot/surroundings data)." Scores
  from partial data are valid but must never be presented as if computed from
  the full corpus.

**Directional geometry (normative for all rules):**
- North is defined by the plan's declared north vector (set in the editor).
- The plan is overlaid with a **9×9 pada grid (paramaśāyika maṇḍala)** fitted
  to the axis-aligned bounding box of the built footprint *after* rotating the
  plan so its dominant wall axis is cardinal (rotation angle is itself scored
  by VR-B3; the grid fit does not hide misalignment).
- A room's **zone membership** is computed by polygon-overlap: the fraction of
  the room's area falling in each of the 9 directional zones
  (N, NE, E, SE, S, SW, W, NW, C), where C = the central 3×3 padas
  (Brahmasthāna) and the eight outer zones are the surrounding ring segments.
- Sector-graded rules score `s = overlap(ideal) + 0.5 × overlap(acceptable)`,
  clamped to [0,1]. Overlap with `forbidden` zones can force `s = 0`
  (declared per rule as `forbidden_is_fatal`).
- All geometry uses exact rational arithmetic where feasible; ties broken by
  fixed lexicographic order (documented in the library, not here).

**Counterfactuals ("would be more vastu if…"):** not encoded per rule. The
engine re-scores mutated plans — 8 rotations of the north vector, pairwise
room-label swaps, entrance relocation to each exterior wall segment — and
reports the top score deltas. This keeps the rules file declarative and the
suggestion feature purely mechanical.

---

## 3. Citation verification flags

| Flag | Meaning |
|------|---------|
| **[V]** | Verse-verified: the verse text/translation was checked against a cited edition. |
| **[C]** | Chapter-verified: the chapter demonstrably covers this topic; exact verse not yet pinned. |
| **[A]** | Attributed: consistently attributed to this text in secondary literature; primary locus not yet verified. Treat verse/chapter numbers as provisional. |
| **[T]** | Traditional: no locatable primary source; rule exists in living tradition / modern practice only. |

**Edition note (Bṛhat Saṃhitā):** the vāstuvidyā chapter is numbered **53** in
the common English editions (M. Ramakrishna Bhat, Motilal Banarsidass 2010;
N. Chidambaram Iyer) but **52** in the wisdomlib Sanskrit e-text (Achyutananda
Jha ed.). Verse numbers below follow the wisdomlib Sanskrit numbering and are
written "BS 52/53.NN" to signal the variance. The subsequent chapter (52/53+1)
is dakārgala (water divination), also relevant to well placement.

**Reference editions (cite these, in this order of preference):**
- *Bṛhat Saṃhitā* of Varāhamihira (6th c. CE) — tr. M. Ramakrishna Bhat,
  Motilal Banarsidass, 2010, ISBN 978-8120810600. Sanskrit e-text: wisdomlib.
- *Mayamata* (South Indian, ~10th–11th c.) — tr. Bruno Dagens, *Mayamata: An
  Indian Treatise on Housing Architecture and Iconography*, 36 chapters;
  bilingual ed. *Mayamatam* (2 vols., IGNCA/Motilal Banarsidass).
- *Samarāṅgaṇa Sūtradhāra* of Bhoja (11th c.) — 83 adhyāyas; residential
  chapters tr. Felix Otter, *Residential Architecture in Bhoja's
  Samarāṅgaṇasūtradhāra*, Motilal Banarsidass, 2009. Maṇḍala chapters: 11–15;
  house architecture: ch. 37.
- *Mānasāra* — tr. P. K. Acharya (7 vols.). Pada-vinyāsa (mandala) treatment
  incl. 32 mandala types.
- *Viśvakarma Prakāśa* — North Indian residential tradition; no standard
  critical English edition; cite with [A] only.
- Purāṇic loci (Matsya Purāṇa chs. on vāstu; Viṣṇu Purāṇa III on sadācāra) — [A].

---

## 4. Tier definitions

- **Tier 1 — Canonical.** The rule, as stated, is in a primary vāstuśāstra
  text ([V] or [C]).
- **Tier 2 — Classical-traditional.** The rule is a *derivation* whose premise
  is Tier 1 (e.g., "Agni occupies the SE pada" is textual; "therefore the
  kitchen goes SE" is the classical inference), or it is uniformly attested in
  classical commentary/regional manuals ([A]).
- **Tier 3 — Modern-popular.** Widespread in contemporary practice, no
  classical locus ([T]). Often extrapolations to features the texts predate
  (indoor toilets, attached garages, mirrors).

---

## 5. Directional anchors (Tier 1 substrate)

The deity–direction assignments below are the textual bedrock from which most
room-placement rules derive. They are not scored directly; they justify tiers.

| Zone | Deity (guardian) | Element association | Source |
|------|------------------|--------------------|--------|
| NE (Īśānya) | Īśa/Īśāna | Water (jala) | BS 52/53, deity layout vv. ~42–54 [C]; Mayamata pada-devatā ch. [A: ch. 7] |
| E (Pūrva) | Indra / Āditya | — | same [C] |
| SE (Āgneya) | Agni | Fire (agni) | same [C] |
| S (Dakṣiṇa) | Yama | — | same [C] |
| SW (Nairṛtya) | Nirṛti | Earth (pṛthvī) | same [C] |
| W (Paścima) | Varuṇa | — | same [C] |
| NW (Vāyavya) | Vāyu | Air (vāyu) | same [C] |
| N (Uttara) | Soma / Kubera | — | same [C] |
| C (Brahmasthāna) | Brahmā | Space (ākāśa) | BS 52/53.55 ("brahmā catuṣpado'smin", 8×8 grid) [V] |

Grid construction: 8×8 (maṇḍūka, 64 padas — temple use) and 9×9
(paramaśāyika, 81 padas — dwellings) are both textual; BS 52/53.55 [V]
describes the 8×8 with diagonal lines; the 9×9 with 32 outer + 12 inner
deities + Brahmā (45 devatās) is standard across Mayamata/Mānasāra [C].
**This engine uses 9×9 for dwellings**, per the dominant residential
convention.

---

## 6. Rules

Categories: **B** mandala/center · **C** room placement · **D** openings &
entrance · **E** geometry/proportion · **A** site/plot (often N/A for a
floor-plan-only MVP).

Base weights are 1–10. Rationale in one line under each rule; challenge via PR.

---

### B. Maṇḍala and center

#### VR-B1 — Brahmasthāna kept open
The central 3×3 padas should be unbuilt/open: no walls, pillars, staircases,
toilets, kitchens, or heavy storage over the center.
- **Tier 1.** Brahmā occupies the center of the maṇḍala: BS 52/53.55 [V];
  Mayamata pada-devatā chapter [A: ch. 7]; SS maṇḍala chs. 11–15 [C]. The
  *prescription* to keep it unburdened is classical and universal in
  commentary [C].
- **Weight 9** — the single most cross-attested spatial rule in the corpus.
- Scoring: overlap-graded. `s = 1 − f`, where `f` = fraction of the central
  zone covered by walls/columns/stairs/wet areas; toilets in C force `s = 0`.

```yaml
id: VR-B1
system: vastu
tier: 1
citation_flag: V
base_weight: 9
applies_to: all_plans
scoring: overlap_penalty
zone: C
fatal_occupants: [toilet, staircase]
penalized_occupants: [wall, column, kitchen, storage_heavy]
```

#### VR-B2 — Marma points unpierced
The nine mahā-marma points (intersections of the six diagonals/vaṃśas of the
maṇḍala) must not be pierced by pillars, posts, nails, or heavy structural
members.
- **Tier 1.** BS 52/53.57–58 [V]: marmas lie at the intersections of the
  vaṃśas; piercing them by pillars/nails/impure objects afflicts the
  corresponding limb of the householder. Vaṃśa terminology also in
  Samarāṅgaṇa Sūtradhāra and Vāstu Saukhyam [A].
- **Weight 6** — verse-verified but affects point-features most plans don't
  encode precisely; weight reflects real-world discriminating power.
- Scoring: binary per marma point (column/load-bearing-wall within tolerance
  radius r = pada/4), averaged over the nine points.

```yaml
id: VR-B2
system: vastu
tier: 1
citation_flag: V
base_weight: 6
applies_to: plans_with_structural_elements
scoring: point_clearance_avg
points: maha_marma_9
clearance_radius: 0.25_pada
```

#### VR-B3 — Cardinal alignment
Walls should run parallel to the N–S and E–W axes; the maṇḍala presumes
cardinal orientation.
- **Tier 1 (structural).** Every maṇḍala construction in BS/Mayamata/Mānasāra
  presupposes cardinal alignment [C]; direction-testing by gnomon (śaṅku) is
  textual [C].
- **Weight 7.**
- Scoring: graded by θ = angular deviation of the dominant wall axis from
  cardinal, `s = 1 − min(θ, 45°)/45°`.

```yaml
id: VR-B3
system: vastu
tier: 1
citation_flag: C
base_weight: 7
applies_to: all_plans
scoring: angle_graded
max_penalty_angle_deg: 45
```

---

### C. Room placement

> Tiering logic for this whole section: the deity anchors (§5) are Tier 1;
> the room→deity inferences are Tier 2 unless a primary locus is verified;
> rules about features the texts predate are Tier 3.

#### VR-C1 — Kitchen in the SE (āgneya)
Ideal SE; acceptable NW; NE placement is a violation.
- **Tier 2.** Derivation from Agni-in-SE [C anchor]. Room-disposition lists
  appear in SS ch. 37 (Otter) [A: verse unverified] and Viśvakarma Prakāśa
  [A]. Note honestly: classical texts do not prescribe apartment-style layouts
  verbatim; this is the classical inference, uniformly held.
- **Weight 8** — among the most heavily weighted placements in every school.
- Scoring: sector-graded; NE overlap fatal.

```yaml
id: VR-C1
system: vastu
tier: 2
citation_flag: A
base_weight: 8
applies_to: rooms[kitchen]
scoring: sector_graded
ideal: [SE]
acceptable: [NW]
forbidden: [NE, C]
forbidden_is_fatal: true
```

#### VR-C2 — Master bedroom in the SW (nairṛtya)
- **Tier 2.** Derivation: SW = Nirṛti = earth/heaviness/stability; the senior
  occupant anchors the heaviest quarter. Attested in residential tradition and
  attributed to SS ch. 37 dispositions [A].
- **Weight 7.**
- Scoring: sector-graded.

```yaml
id: VR-C2
system: vastu
tier: 2
citation_flag: A
base_weight: 7
applies_to: rooms[bedroom_master]
scoring: sector_graded
ideal: [SW]
acceptable: [S, W]
forbidden: [NE]
forbidden_is_fatal: false
```

#### VR-C3 — Pūjā/prayer room in the NE (īśānya)
- **Tier 2.** Derivation from Īśāna-in-NE [C anchor]; NE-for-sacred is
  uniform across classical commentary [A].
- **Weight 7.**

```yaml
id: VR-C3
system: vastu
tier: 2
citation_flag: A
base_weight: 7
applies_to: rooms[pooja]
scoring: sector_graded
ideal: [NE]
acceptable: [E, N]
forbidden: [SW, S, C]
forbidden_is_fatal: false
```

#### VR-C4 — Water source/storage in the NE
Wells, borewells, underground tanks: NE ideal; SW/SE discouraged.
- **Tier 2.** NE = jala anchor [C]; well-siting is textual territory (the
  dakārgala chapter immediately follows vāstuvidyā in BS [C]) but the
  NE-specific prescription is verified only to tradition [A].
- **Weight 6.** Applies only if the plan encodes a water feature.

```yaml
id: VR-C4
system: vastu
tier: 2
citation_flag: A
base_weight: 6
applies_to: features[water_source]
scoring: sector_graded
ideal: [NE]
acceptable: [N, E]
forbidden: [SE, SW]
forbidden_is_fatal: false
```

#### VR-C5 — Toilets never in the NE or center
Preferred NW (secondary: W, S-of-SW per some schools); NE and Brahmasthāna are
severe violations.
- **Tier 3.** Indoor plumbing postdates all primary texts; the rule is a
  modern extrapolation (impurity kept from the sacred NE/center). The
  *negative* logic inherits Tier-2 premises, but as stated it is [T].
- **Weight 8** — weighted high because it is the single most-checked rule in
  contemporary practice; the Canonical/Contemporary split (§2) keeps this from
  inflating the canonical score.
- Scoring: sector-graded with fatal zones.

```yaml
id: VR-C5
system: vastu
tier: 3
citation_flag: T
base_weight: 8
applies_to: rooms[toilet, bathroom]
scoring: sector_graded
ideal: [NW]
acceptable: [W, S]
forbidden: [NE, C]
forbidden_is_fatal: true
```

#### VR-C6 — Staircase in the S/W/SW, never NE or center
Clockwise ascent preferred.
- **Tier 3** (placement) with Tier-2 heaviness logic; clockwise-ascent is [T].
- **Weight 5.** Clockwise sub-check weight 1 (scored only if the plan encodes
  stair direction).

```yaml
id: VR-C6
system: vastu
tier: 3
citation_flag: T
base_weight: 5
applies_to: features[staircase]
scoring: sector_graded
ideal: [SW, S, W]
acceptable: [SE, NW]
forbidden: [NE, C]
forbidden_is_fatal: true
subchecks:
  - id: VR-C6a
    base_weight: 1
    scoring: binary
    predicate: stair_rotation == clockwise
```

#### VR-C7 — Living/reception room in the N/E/NE
- **Tier 3.** [T]. Weight 4.

```yaml
id: VR-C7
system: vastu
tier: 3
citation_flag: T
base_weight: 4
applies_to: rooms[living]
scoring: sector_graded
ideal: [N, NE, E]
acceptable: [NW]
forbidden: []
```

#### VR-C8 — Dining room in the W (secondary: E, SE-adjacent to kitchen)
- **Tier 3.** [T]. Weight 2.

```yaml
id: VR-C8
system: vastu
tier: 3
citation_flag: T
base_weight: 2
applies_to: rooms[dining]
scoring: sector_graded
ideal: [W]
acceptable: [E, SE]
forbidden: []
```

#### VR-C9 — Mass gradient: heavy toward SW, light/open toward NE
Heavy storage, tall built mass in S/W/SW; the NE quarter kept lower, lighter,
more open.
- **Tier 2.** Height/openness asymmetry favoring N/E openness has classical
  attestation in residential tradition [A]; consistent with slope prescriptions
  (VR-A2) [C-adjacent].
- **Weight 6.**
- Scoring: compare built-area density (and storey count if encoded) of the SW
  quadrant vs NE quadrant; `s = clamp(0.5 + k·(d_SW − d_NE), 0, 1)`.

```yaml
id: VR-C9
system: vastu
tier: 2
citation_flag: A
base_weight: 6
applies_to: all_plans
scoring: density_gradient
heavy_quadrant: SW
light_quadrant: NE
```

#### VR-C10 — Children's/study room in the W or NW (secondary: E)
- **Tier 3.** [T]. Weight 3.

```yaml
id: VR-C10
system: vastu
tier: 3
citation_flag: T
base_weight: 3
applies_to: rooms[bedroom_child, study]
scoring: sector_graded
ideal: [W, NW]
acceptable: [E, N]
forbidden: []
```

#### VR-C11 — Guest bedroom in the NW
- **Tier 3.** [T] (Vāyu/transience logic). Weight 2.

```yaml
id: VR-C11
system: vastu
tier: 3
citation_flag: T
base_weight: 2
applies_to: rooms[bedroom_guest]
scoring: sector_graded
ideal: [NW]
acceptable: [W]
forbidden: [SW]
```

#### VR-C12 — Valuables/safe in the N (Kubera), opening northward
- **Tier 3** placement resting on the Tier-1 Kubera-north anchor [C]. Weight 3.

```yaml
id: VR-C12
system: vastu
tier: 3
citation_flag: T
base_weight: 3
applies_to: features[safe, treasury]
scoring: sector_graded
ideal: [N]
acceptable: [NE]
forbidden: [S]
```

#### VR-C13 — Bed orientation: head toward S (or E); never toward N
- **Tier 2.** Sleeping with the head northward is proscribed in purāṇic
  sadācāra literature (commonly attributed to Viṣṇu Purāṇa III and parallel
  smṛti passages) [A].
- **Weight 3.** Applies only if bed orientation is encoded.

```yaml
id: VR-C13
system: vastu
tier: 2
citation_flag: A
base_weight: 3
applies_to: features[bed]
scoring: sector_graded_orientation
ideal_head: [S]
acceptable_head: [E, W]
forbidden_head: [N]
forbidden_is_fatal: true
```

---

### D. Openings and entrance

#### VR-D1 — Main entrance placement
The main door should sit on an auspicious pada of its wall. Classical texts
prescribe door positions per direction; the maṇḍala's exterior padas are
individually favorable/unfavorable.
- **Tier 1 (principle) [C]:** door-placement prescriptions are genuinely
  textual (Mayamata's house chapters treat door position; SS ch. 37 [C]).
  **Tier 3 (popular simplification) [T]:** "N/E-facing good, S-facing bad."
  Notably, BS assigns favored directions by occupant class rather than a
  universal good/bad — the popular simplification is *not* what the texts say.
- **Encoded as two rules** so the tiers stay clean:
  - **VR-D1a (Tier 1, weight 8):** door centered on the auspicious padas of
    its wall — the classical scheme favors the padas slightly *off-center
    toward the auspicious end* of each wall (e.g., Indra/Jayanta padas on the
    E wall). The full pada table ships in §8 as data with [A] flags per entry
    pending verse verification.
  - **VR-D1b (Tier 3, weight 4):** entrance wall direction preference
    N ≈ E > W > S.

```yaml
id: VR-D1a
system: vastu
tier: 1
citation_flag: C
base_weight: 8
applies_to: features[main_entrance]
scoring: pada_table_lookup
table: door_padas   # §8
---
id: VR-D1b
system: vastu
tier: 3
citation_flag: T
base_weight: 4
applies_to: features[main_entrance]
scoring: direction_preference
preference_order: [N, E, W, S]
scores: [1.0, 1.0, 0.5, 0.2]
```

#### VR-D2 — Main door not axially aligned with rear door
- **Tier 3.** [T]. Weight 2.
- Scoring: binary; front/back door center-lines collinear within tolerance.

```yaml
id: VR-D2
system: vastu
tier: 3
citation_flag: T
base_weight: 2
applies_to: plans_with_two_exterior_doors
scoring: binary
predicate: not collinear(main_entrance, rear_door, tol=0.5_pada)
```

#### VR-D3 — Openness asymmetry: more openings/open floor area toward N and E
- **Tier 2.** Same substrate as VR-C9 [A].
- **Weight 5.**
- Scoring: (window+door aperture length on N+E walls) vs (S+W walls), graded.

```yaml
id: VR-D3
system: vastu
tier: 2
citation_flag: A
base_weight: 5
applies_to: plans_with_openings
scoring: aperture_ratio_graded
favored_walls: [N, E]
```

---

### E. Geometry and proportion

#### VR-E1 — Regular footprint
Square or rectangular footprint preferred; L-shapes, notches, and irregular
polygons penalized.
- **Tier 1.** Site/building shape prescriptions favoring the square family are
  textual (Mayamata site-examination and building chapters [C]; BS 52/53 site
  rules [C]).
- **Weight 8.**
- Scoring: `s = area(footprint) / area(min_area_bounding_rect)`, with an
  aspect-ratio penalty beyond 1:2.

```yaml
id: VR-E1
system: vastu
tier: 1
citation_flag: C
base_weight: 8
applies_to: all_plans
scoring: rectangularity_graded
aspect_ratio_soft_max: 2.0
```

#### VR-E2 — Corner integrity: NE cut is severe; extensions except NE penalized
A truncated/cut NE corner is the worst-case footprint defect; a modest NE
extension is traditionally favorable; extensions elsewhere (esp. SW) are
defects.
- **Tier 3** with Tier-2 substrate (sanctity of the NE / completeness of the
  maṇḍala). As stated (cuts/extensions calculus), it is modern-systematized [T].
- **Weight 7** — dominant in contemporary plot assessment.
- Scoring: per-corner deviation of footprint from bounding rectangle,
  signed by corner identity.

```yaml
id: VR-E2
system: vastu
tier: 3
citation_flag: T
base_weight: 7
applies_to: all_plans
scoring: corner_deviation
worst_cut: NE
favorable_extension: NE
penalized_extensions: [SW, SE, NW]
```

#### VR-E3 — Āyādi proportion system (documented; not scored in MVP)
Length/breadth/perimeter of the dwelling should satisfy the āyādi ṣaḍvarga
computations (āya, vyaya, yoni, etc. — modular-arithmetic tests on dimensions
in hasta units).
- **Tier 1.** Genuinely textual and *gloriously deterministic* — Mānasāra and
  Mayamata devote chapters to it [C]. Excluded from MVP scoring only because
  it requires true real-world dimensions and a unit convention (hasta), which
  a traced plan may not carry. This is the flagship candidate for v2: it is
  the most quantitative subsystem in the entire literature.
- **Weight 6 (reserved).**

```yaml
id: VR-E3
system: vastu
tier: 1
citation_flag: C
base_weight: 6
applies_to: plans_with_real_dimensions
scoring: ayadi_modular   # v2
enabled: false
```

---

### A. Site and plot (scored only when plot data is provided)

#### VR-A1 — Ground slope toward N/NE/E
- **Tier 1.** Site-examination (bhūparīkṣā) prescriptions on slope are textual
  (Mayamata site chapters [C]; BS 52/53 site rules [C]).
- **Weight 5.** Almost always N/A for a floor-plan-only upload.

```yaml
id: VR-A1
system: vastu
tier: 1
citation_flag: C
base_weight: 5
applies_to: plans_with_elevation
scoring: slope_direction_graded
ideal_downhill: [NE, N, E]
worst_downhill: [SW]
```

#### VR-A2 — Vīthī-śūla (road thrust / T-junction facing the plot)
A road dead-ending into the plot is inauspicious, graded by which zone it
strikes (NE-striking least harmful in some schools; SW worst).
- **Tier 2.** Vīthī/road-configuration rules appear in classical town-planning
  material [A]; the popular T-junction phobia as stated is [T]; encoded at the
  classical grading. **Weight 3.** Requires surroundings data (usually N/A).

```yaml
id: VR-A2
system: vastu
tier: 2
citation_flag: A
base_weight: 3
applies_to: plans_with_surroundings
scoring: road_thrust_graded
```

---

## 7. Rule index and weight audit

| ID | Rule | Tier | Flag | Base w | Multiplier | Effective w |
|-----|------|------|------|--------|------------|-------------|
| VR-B1 | Brahmasthāna open | 1 | V | 9 | 1.0 | 9.0 |
| VR-B2 | Marma unpierced | 1 | V | 6 | 1.0 | 6.0 |
| VR-B3 | Cardinal alignment | 1 | C | 7 | 1.0 | 7.0 |
| VR-C1 | Kitchen SE | 2 | A | 8 | 0.7 | 5.6 |
| VR-C2 | Master bedroom SW | 2 | A | 7 | 0.7 | 4.9 |
| VR-C3 | Pūjā NE | 2 | A | 7 | 0.7 | 4.9 |
| VR-C4 | Water NE | 2 | A | 6 | 0.7 | 4.2 |
| VR-C5 | Toilet ¬NE/¬C | 3 | T | 8 | 0.4 | 3.2 |
| VR-C6 | Stairs SW/S/W | 3 | T | 5 | 0.4 | 2.0 |
| VR-C7 | Living N/E/NE | 3 | T | 4 | 0.4 | 1.6 |
| VR-C8 | Dining W | 3 | T | 2 | 0.4 | 0.8 |
| VR-C9 | Mass gradient SW→NE | 2 | A | 6 | 0.7 | 4.2 |
| VR-C10 | Child/study W/NW | 3 | T | 3 | 0.4 | 1.2 |
| VR-C11 | Guest NW | 3 | T | 2 | 0.4 | 0.8 |
| VR-C12 | Safe N | 3 | T | 3 | 0.4 | 1.2 |
| VR-C13 | Bed head S | 2 | A | 3 | 0.7 | 2.1 |
| VR-D1a | Door pada | 1 | C | 8 | 1.0 | 8.0 |
| VR-D1b | Door direction N/E | 3 | T | 4 | 0.4 | 1.6 |
| VR-D2 | Doors not axial | 3 | T | 2 | 0.4 | 0.8 |
| VR-D3 | Openness N/E | 2 | A | 5 | 0.7 | 3.5 |
| VR-E1 | Regular footprint | 1 | C | 8 | 1.0 | 8.0 |
| VR-E2 | Corner cuts/ext. | 3 | T | 7 | 0.4 | 2.8 |
| VR-E3 | Āyādi (v2) | 1 | C | 6 | 1.0 | — (disabled) |
| VR-A1 | Slope N/E | 1 | C | 5 | 1.0 | 5.0 |
| VR-A2 | Road thrust | 2 | A | 3 | 0.7 | 2.1 |

Weight-rationale summary: Tier-1 spatial universals (Brahmasthāna, footprint,
door pada, alignment) carry the top effective weights; the famous popular
rules (toilet, corner cuts) keep high *base* weights so the Contemporary Score
reflects lived practice, while the ×0.4 multiplier and the two-score split
prevent them from masquerading as canon.

---

## 8. Data appendix: door-pada table (skeleton)

Per-wall auspicious/inauspicious exterior padas for VR-D1a. Names follow the
standard 32-outer-deity ring (Īśa … Aditi, clockwise from NE). **Every row
ships flagged [A] until verified against Mayamata/Mānasāra verse loci** —
this table is the top verification target in §9.

```yaml
door_padas:
  E:  { auspicious: [indra, jayanta], inauspicious_examples: [surya_adjacent_extremes] }
  N:  { auspicious: [bhallata, soma], inauspicious_examples: [] }
  W:  { auspicious: [pushpadanta, varuna], inauspicious_examples: [] }
  S:  { auspicious: [vitatha_adjacent, grihakshata], inauspicious_examples: [] }
  verification: A
```

---

## 9. Verification backlog (contributions welcome)

Ordered by impact on citation quality:

1. Pin Mayamata chapter/verse numbers in the Dagens edition for: pada-devatā
   diagram (believed ch. 7), site examination, house chapters, door placement.
2. Pin SS ch. 37 (Otter tr.) verse loci for room dispositions (VR-C1, VR-C2).
3. Verify the door-pada table (§8) against Mayamata/Mānasāra.
4. Locate the sleeping-direction proscription in Viṣṇu Purāṇa III (VR-C13).
5. Verify BS 52/53 deity-layout verse range (currently cited as ~42–54).
6. Obtain a citable Viśvakarma Prakāśa edition or drop it to [A]-by-name only.
7. Cross-check the 9-marma diagonal endpoints (Śikhī→Pitṛ, Aditi→Sugrīva,
   Jayanta→Bhṛṅgarāja, Roga→Anila, Mukhya→Bhṛśa, Śoṣa→Vitatha) against a
   primary locus.

---

## 10. Schema notes for the engine (and future systems)

- **Input classes.** Every `applies_to` selector resolves to one input class;
  the engine derives applicability from the plan's populated layers:

  | Input class | Populated by | Example selectors | Example rules |
  |-------------|--------------|-------------------|---------------|
  | `structural` | walls, room polygons + labels, north vector (always present) | `all_plans`, `rooms[kitchen]` | VR-B1, VR-C1, VR-E1 |
  | `fixtures` | doors, windows, stairs, columns, built-in water sources | `features[main_entrance]`, `features[staircase]` | VR-D1a, VR-C6, VR-B2 |
  | `furniture` | optional movable layer: beds, safes, heavy storage items | `features[bed]`, `features[safe]` | VR-C13, VR-C12 |
  | `surroundings` | plot boundary, roads, elevation | `plans_with_elevation`, `plans_with_surroundings` | VR-A1, VR-A2 |
  | `dimensions` | real-world scale calibration | `plans_with_real_dimensions` | VR-E3 |

  Room-*label* rules (e.g., master bedroom SW) are `structural` — they need
  only the labeled polygon, not a drawn bed. Furniture rules activate only if
  the user chose to place furniture; the editor must treat the furniture layer
  as optional and clearly skippable.
- Parser contract: every fenced `yaml` block whose first key is `id:` is a
  rule (multiple docs per block separated by `---` allowed). Everything else
  in this file is documentation.
- Required keys: `id, system, tier, citation_flag, base_weight, applies_to,
  scoring`. Scoring-specific keys per `scoring` type are defined in the
  library's `scoring/` module docs.
- `system: vastu` today; `system: fengshui` later reuses `sector_graded`,
  `overlap_penalty`, etc. — zone vocabularies are pluggable (bagua ≠ maṇḍala,
  same machinery).
- Determinism contract: identical plan JSON + identical rules file ⇒
  identical scores, bit-for-bit. Rule evaluation order never affects results.
