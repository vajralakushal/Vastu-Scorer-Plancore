# fengshui-rules.md

**The canonical rules corpus for the Feng Shui scoring engine.**
Version 0.1.0 · License: (to match project license) · Status: draft for review

This file is the second rules corpus consumed by the same engine that scores
[`vastu-rules.md`](vastu-rules.md) — written to the identical schema and
parser contract, as proof that the engine is a *system-agnostic cultural
design-rules platform*, not a vastu one-off. Every rule carries a fenced
`yaml` block ingested directly by build-time codegen; no rule may exist in
code that does not exist in this file.

The design principles are inherited verbatim from `vastu-rules.md` §1:
**determinism** (every rule is a pure function `score(plan) → s ∈ [0,1]`),
**citation honesty** (no fabricated loci; every citation carries a
verification flag), **provenance-weighted scoring** (two scores, tiered by
distance from the primary texts), and **applicability** (rules whose inputs
are absent drop out of numerator and denominator alike).

---

## 1. Scope and honesty preface

Feng shui is a larger and more heterogeneous body of practice than
vāstuśāstra's residential core: it spans siting classics (*Zangshu*),
dwelling classics (*Huangdi Zhaijing*), Ming–Qing yangzhai manuals, the
Eight Mansions (bazhai) compass school, Form School landform analysis, and
Flying Star (xuankong feixing) temporal analysis. **This corpus deliberately
encodes only the static, floor-plan-computable subset**:

- **In scope:** the nine-palace (jiǔgōng 九宫) directional layout, room and
  stove placement by palace, door alignment, and footprint completeness.
- **Out of scope, stated plainly:**
  - *Eight Mansions personalization* — auspicious directions per occupant
    require a birth year (mìng guà 命卦). No occupant data exists in a plan
    document; the engine scores only the house-level conventions. (v2
    candidate, analogous to vastu's āyādi system: deterministic, but needs
    an input the plan doesn't carry.)
  - *Flying Star charts* — require construction period and precise facing
    degrees; temporal, not purely spatial.
  - *Form School relational rules* (commanding position, door sight-lines)
    — need door-relative geometry predicates the engine does not yet
    implement; see §8 backlog.

A floor-plan feng shui score from this corpus is therefore a **partial**
assessment by design, and the engine's coverage statement says so — the
same honesty contract the vastu corpus operates under.

---

## 2. Scoring model

Identical to `vastu-rules.md` §2 — same formula, same tier multipliers
(Tier 1 ×1.0, Tier 2 ×0.7, Tier 3 ×0.4), same two emitted scores:

- **Canonical Score** — Tiers 1–2: rules grounded in classical texts and
  uniformly attested yangzhai tradition.
- **Contemporary Score** — Tiers 1–3: adds modern-popular practice
  (Western "life-area" bagua, aquarium placement), which is what most
  practitioners today actually check.

**Directional geometry:** the engine's nine directional zones
(N, NE, E, SE, S, SW, W, NW, C) are read as the **nine palaces of the
Later-Heaven (hòutiān 后天) bagua** — the eight trigram palaces around the
taiji center. The 3×3 palace layout is structurally identical to the Lo Shu
magic square that classical sources overlay on dwellings, so the shared
grid machinery (zone membership by polygon overlap, sector grading) carries
over without modification. This structural identity — one grid, two
cosmologies — is the entire point of the shared schema.

Counterfactuals ("would be better feng shui if…") are not encoded per rule;
the engine re-scores mutated plans exactly as it does for vastu.

---

## 3. Citation verification flags

Same flag vocabulary as `vastu-rules.md` §3: **[V]** verse-verified,
**[C]** chapter-verified, **[A]** attributed, **[T]** traditional/modern
only. **This corpus currently ships with no [V] flags** — pinning loci
against the editions below is the top item in the §8 backlog, exactly as
the door-pada table is for vastu.

**Reference editions (cite these, in this order of preference):**

- *Yijing*, Shuōguà zhuàn (说卦传, "Explanation of the Trigrams") — the
  textual source for trigram→direction and trigram→family-member
  assignments. Tr. Wilhelm/Baynes, *The I Ching or Book of Changes*,
  Princeton (Bollingen), 3rd ed. 1967; also Rutt, *The Book of Changes
  (Zhouyi)*, Curzon 1996.
- *Huangdi Zhaijing* (黄帝宅经, "Yellow Emperor's Classic of House
  Siting", Tang-era, Daozang) — tr. Michael Paton, *Five Classics of
  Fengshui*, Brill 2013, ISBN 978-9004251458.
- *Zangshu* (葬书, "Book of Burial", attrib. Guo Pu, 4th c.) — locus of
  the "contain wind, gather qi" (cáng fēng jù qì 藏风聚气) principle.
  Tr. in Paton (above); also Field, *The Zangshu, or Book of Burial*.
- *Yangzhai Shiyu* (阳宅十书, "Ten Books on the Yang Dwelling", Ming) —
  house-shape and layout luck diagrams. No standard English edition; cite
  with [A] only.
- *Yang Zhai San Yao* (阳宅三要, "Three Essentials of the Yang Dwelling",
  Zhao Jiufeng, Qing) — the door–master-room–stove (mén–zhǔ–zào 门主灶)
  triad. No standard English edition; [A] only.
- *Bazhai Mingjing* (八宅明镜, "Bright Mirror of the Eight Mansions",
  Qing) — East/West-group house doctrine; personalization source. [A] only.

---

## 4. Tier definitions

- **Tier 1 — Canonical.** The rule, as stated, is in a classical fengshui
  or yangzhai text ([V] or [C]). *Currently empty* — candidates (cardinal
  orientation, center prescriptions) await chapter/verse verification and
  are conservatively held at Tier 2 until then. Compare vastu's Tier 1,
  which earned its [V]/[C] flags through the §9 verification process this
  corpus has not yet undergone.
- **Tier 2 — Classical-traditional.** A derivation whose premise is
  textual (e.g., "Qián occupies the NW" is Shuogua-textual; "therefore the
  stove must not burn the NW palace" is the yangzhai-manual inference), or
  a rule uniformly attested in Ming–Qing yangzhai manuals ([A]).
- **Tier 3 — Modern-popular.** Widespread in contemporary practice with no
  classical locus ([T]) — notably the Western/BTB "life-area" bagua
  (wealth-SE, career-N, etc. as room prescriptions) and object placements
  (aquariums, mirrors).

---

## 5. Directional anchors (the Later-Heaven bagua substrate)

The trigram–direction assignments below are the textual bedrock from which
the placement rules derive; they are not scored directly. The Later-Heaven
arrangement — the one all compass-school practice uses — is set out in
Shuōguà zhuàn §5 ("The Lord goes forth in Zhèn…"), which walks the eight
trigrams around the compass; family-member associations are Shuōguà §10.
Element correlations are Han correlative cosmology, uniform across the
tradition. Modern "life areas" are listed for transparency but justify
only Tier-3 rules.

| Zone | Trigram (palace) | Element | Family member (Shuōguà) | Modern life-area [T] |
|------|------------------|---------|-------------------------|----------------------|
| N | Kǎn 坎 | Water | middle son | career |
| NE | Gèn 艮 | Earth | youngest son | knowledge |
| E | Zhèn 震 | Wood | eldest son | family/health |
| SE | Xùn 巽 | Wood | eldest daughter | wealth |
| S | Lí 离 | Fire | middle daughter | fame |
| SW | Kūn 坤 | Earth | mother | relationships |
| W | Duì 兑 | Metal | youngest daughter | children |
| NW | Qián 乾 | Metal | father | helpful people |
| C | — (tàijí / central palace) | Earth | the household as a whole | health |

Trigram→direction and →family member: Shuōguà zhuàn §5, §10 [C — chapter
demonstrably covers this; Wilhelm/Baynes pagination not yet pinned, see
§8.1]. Nine-palace overlay on dwellings: yangzhai tradition, Lo Shu
correspondence [A]. Life areas: [T].

---

## 6. Rules

Categories mirror the vastu corpus: **B** palaces/center · **C** room
placement · **D** openings & entrance · **E** geometry/footprint.
Base weights are 1–10; rationale in one line under each rule.

---

### B. Palaces and center

#### FS-B1 — Tàijí center kept light and open
The central palace (tàijí) belongs to the household as a whole; burdening
it with sanitation, stairs, the stove, or heavy mass afflicts everything
the other palaces govern.
- **Tier 2.** The center-as-pivot is structural to the nine-palace scheme
  [A]; toilet-at-center and stove-at-center ("fire burning the heart") are
  uniformly condemned across yangzhai manuals and modern schools alike
  [A]. Paton's Zhaijing translation is the verification target (§8.4).
- **Weight 8** — the strongest cross-school agreement in the corpus.
- Scoring: overlap-graded, same machinery as vastu's VR-B1; toilets or
  staircases overlapping the center are fatal.

```yaml
id: FS-B1
system: fengshui
tier: 2
citation_flag: A
base_weight: 8
applies_to: all_plans
scoring: overlap_penalty
zone: C
center_name: 'taiji (central palace)'
fatal_occupants: [toilet, staircase]
penalized_occupants: [column, kitchen, storage_heavy]
```

#### FS-B2 — Cardinal orientation
The dwelling's walls should run on the cardinal axes; the nine-palace
overlay and the luópán compass presuppose it, and the classical siting
ideal is "sitting north, facing south" (zuò běi cháo nán 坐北朝南).
- **Tier 2.** Cardinal siting is pervasive from the earliest siting
  practice through imperial convention [A]; a Zhaijing locus is the
  verification target.
- **Weight 5.**

```yaml
id: FS-B2
system: fengshui
tier: 2
citation_flag: A
base_weight: 5
applies_to: all_plans
scoring: angle_graded
max_penalty_angle_deg: 45
```

---

### C. Room placement

> Tiering logic: the trigram anchors (§5) are chapter-verifiable; the
> room→palace inferences are Tier 2 where the yangzhai manuals attest them
> uniformly, Tier 3 where the prescription is modern-popular.

#### FS-C1 — Kitchen/stove in the E or SE; never the NW ("fire burns the Heaven Gate")
The stove is one of the three essentials (mén–zhǔ–zào). Wood palaces (E
Zhèn, SE Xùn) feed the stove's fire; a stove in the NW burns Qián — the
Heaven Gate and the father's palace (huǒ shāo tiān mén 火烧天门).
- **Tier 2.** Stove placement as a primary determinant: Yang Zhai San Yao
  [A]. The NW prohibition is uniformly attested in yangzhai practice [A];
  the wood-feeds-fire preference is standard five-phase reasoning [A].
- **Weight 8** — co-heaviest with the center rule, mirroring the
  mén–zhǔ–zào triad's weighting of the stove.
- **Honesty note:** plan documents model the *kitchen room*, not the stove
  appliance; the engine scores the kitchen's palace as a stove proxy and
  says so here rather than pretending sub-room precision.

```yaml
id: FS-C1
system: fengshui
tier: 2
citation_flag: A
base_weight: 8
applies_to: rooms[kitchen]
scoring: sector_graded
ideal: [E, SE]
acceptable: [S]
forbidden: [NW, C]
forbidden_is_fatal: true
```

#### FS-C2 — Master bedroom in the SW (Kūn) or NW (Qián)
The parents' palaces: Qián NW (father), Kūn SW (mother). The zhǔ
(master-room) essential favors the household heads occupying their own
trigram palaces.
- **Tier 2.** Family-member↔trigram assignments are Shuōguà-textual [C
  anchor]; the room-placement inference is yangzhai-traditional [A].
  **Honesty note:** Eight Mansions would personalize this by the
  occupant's mìng guà — data a floor plan does not carry (§1); the engine
  scores the house-level convention only.
- **Weight 6.**

```yaml
id: FS-C2
system: fengshui
tier: 2
citation_flag: A
base_weight: 6
applies_to: rooms[bedroom_master]
scoring: sector_graded
ideal: [NW, SW]
acceptable: [W, S]
forbidden: [C]
forbidden_is_fatal: false
```

#### FS-C3 — Toilets/baths: never the center; keep from the wealth and fame palaces
Modern-popular consensus: sanitation drains qi from whatever palace it
occupies — worst at the tàijí center (fatal, also covered by FS-B1),
discouraged in SE (Xùn, "flushing wealth away") and S (Lí, water dousing
fire); tolerable in N, W, NW, E.
- **Tier 3.** Indoor plumbing postdates every classical source; as stated
  this is modern extrapolation [T] — the same honest classification the
  vastu corpus gives its toilet rule (VR-C5).
- **Weight 7** — among the most-checked rules in contemporary practice;
  the two-score split keeps it out of the Canonical figure.

```yaml
id: FS-C3
system: fengshui
tier: 3
citation_flag: T
base_weight: 7
applies_to: rooms[toilet, bathroom]
scoring: sector_graded
ideal: [N, W]
acceptable: [E, NW]
forbidden: [C]
forbidden_is_fatal: true
```

#### FS-C4 — Water features in the N (Kǎn) or SE (Xùn)
Aquariums/fountains: N is the Water palace; SE is the modern wealth area
("water = wealth"). Water in the S clashes with Lí fire.
- **Tier 3.** Indoor water-feature placement is modern-popular [T]
  (classical water doctrine — *Zangshu*, water-dragon classics — concerns
  external watercourses, not aquariums; conflating them here would be
  citation dishonesty).
- **Weight 3.** Applies only if the plan encodes a water source.

```yaml
id: FS-C4
system: fengshui
tier: 3
citation_flag: T
base_weight: 3
applies_to: features[water_source]
scoring: sector_graded
ideal: [N, SE]
acceptable: [E]
forbidden: [S]
forbidden_is_fatal: false
```

#### FS-C5 — Children's/study rooms in the E (Zhèn, growth) or NE (Gèn, knowledge)
- **Tier 3.** The "knowledge area" reading of Gèn is modern-popular [T];
  Zhèn-as-eldest-son is textual but the room prescription is not. Weight 3.

```yaml
id: FS-C5
system: fengshui
tier: 3
citation_flag: T
base_weight: 3
applies_to: rooms[bedroom_child, study]
scoring: sector_graded
ideal: [E, NE]
acceptable: [SE, N]
forbidden: []
```

---

### D. Openings and entrance

#### FS-D1 — Front and back doors not aligned (chuān táng 穿堂)
Qi entering the main door and rushing straight out an aligned rear door
cannot gather — the "piercing hall" defect, the inverse of the Zangshu
ideal of containing wind and gathering qi.
- **Tier 2.** The gather-qi principle is classical (*Zangshu* [A], Paton
  tr. available — §8.3 verification target); the door-alignment
  application is uniform yangzhai doctrine [A].
- **Weight 6.**
- Scoring: binary; **the identical predicate the vastu corpus uses for
  VR-D2** — one implementation, two traditions that independently
  converged on the same geometric taboo. (Note the tier asymmetry, argued
  from the sources: classical yangzhai manuals attest the alignment taboo
  directly, so it is Tier 2 here, while the vastu corpus finds it only in
  modern practice and honestly files it as Tier 3.)

```yaml
id: FS-D1
system: fengshui
tier: 2
citation_flag: A
base_weight: 6
applies_to: plans_with_two_exterior_doors
scoring: binary
predicate: not collinear(main_entrance, rear_door, tol=0.5_pada)
```

#### FS-D2 — Facing direction: S > E > N > W
The classical siting ideal faces the dwelling south (zuò běi cháo nán);
east (sunrise, Zhèn) is next favored.
- **Tier 2.** Southern orientation as the yang ideal is pervasive in the
  siting tradition [A]. **Contrast displayed, not hidden:** the vastu
  corpus grades N ≈ E > W > S — the two systems *disagree about south*,
  and showing both scores honestly is more informative than any blended
  number. (Contrast is a feature of the two-corpus design, not a bug.)
- **Weight 5.**

```yaml
id: FS-D2
system: fengshui
tier: 2
citation_flag: A
base_weight: 5
applies_to: features[main_entrance]
scoring: direction_preference
preference_order: [S, E, N, W]
scores: [1.0, 0.7, 0.5, 0.3]
```

---

### E. Geometry and footprint

#### FS-E1 — Complete, regular footprint (no missing palaces)
A square/rectangular plan gives every palace its place; an irregular
footprint leaves palaces missing (quē jiǎo 缺角) — the life-domain of a
missing palace is held to be structurally absent from the dwelling.
- **Tier 2.** House-shape luck diagrams are a fixture of the Ming yangzhai
  manuals (*Yangzhai Shiyu*) [A].
- **Weight 7.**

```yaml
id: FS-E1
system: fengshui
tier: 2
citation_flag: A
base_weight: 7
applies_to: all_plans
scoring: rectangularity_graded
aspect_ratio_soft_max: 2.0
```

#### FS-E2 — Missing-corner severity: NW cut worst
Among missing corners, the NW (Qián — the father/patriarch palace) is
popularly held the most severe, with SW (Kūn) close behind.
- **Tier 3.** The per-corner severity ranking as practiced today is
  modern-systematized [T] (the classical diagrams rank whole shapes, not
  corners). Weight 4.
- Scoring: same corner machinery as vastu's VR-E2 — which weights the
  **NE** corner worst. Same geometry, different cosmology, opposite
  corner: the cleanest demonstration in either corpus that the rules file,
  not the engine, owns the doctrine.

```yaml
id: FS-E2
system: fengshui
tier: 3
citation_flag: T
base_weight: 4
applies_to: all_plans
scoring: corner_deviation
worst_cut: NW
favorable_extension: NW
penalized_extensions: [SW, SE, NE]
```

---

## 7. Rule index and weight audit

| ID | Rule | Tier | Flag | Base w | Multiplier | Effective w |
|-------|------|------|------|--------|------------|-------------|
| FS-B1 | Tàijí center open | 2 | A | 8 | 0.7 | 5.6 |
| FS-B2 | Cardinal orientation | 2 | A | 5 | 0.7 | 3.5 |
| FS-C1 | Stove/kitchen E/SE, ¬NW | 2 | A | 8 | 0.7 | 5.6 |
| FS-C2 | Master bedroom NW/SW | 2 | A | 6 | 0.7 | 4.2 |
| FS-C3 | Toilet ¬C/¬SE/¬S | 3 | T | 7 | 0.4 | 2.8 |
| FS-C4 | Water feature N/SE | 3 | T | 3 | 0.4 | 1.2 |
| FS-C5 | Child/study E/NE | 3 | T | 3 | 0.4 | 1.2 |
| FS-D1 | Doors not aligned | 2 | A | 6 | 0.7 | 4.2 |
| FS-D2 | Facing S > E | 2 | A | 5 | 0.7 | 3.5 |
| FS-E1 | Complete footprint | 2 | A | 7 | 0.7 | 4.9 |
| FS-E2 | NW corner integrity | 3 | T | 4 | 0.4 | 1.6 |

Weight-rationale summary: the mén–zhǔ–zào triad (door via FS-D1/D2, master
via FS-C2, stove via FS-C1) plus the center and footprint rules carry the
top effective weights, per the Qing yangzhai synthesis; modern-popular
placements (toilet, aquarium, study) keep visible base weights so the
Contemporary Score reflects lived practice, while the ×0.4 multiplier and
the two-score split prevent them from masquerading as canon.

---

## 8. Verification backlog (contributions welcome)

Ordered by impact on citation quality:

1. Pin Shuōguà zhuàn §5/§10 loci (Wilhelm/Baynes pagination) for the
   trigram→direction and trigram→family assignments; upgrade the §5
   anchors and FS-C2 to [C]/[V].
2. Locate the stove-placement and NW-prohibition passages in *Yang Zhai
   San Yao* (chapter structure: mén/zhǔ/zào essentials); upgrade FS-C1.
3. Pin the "contain wind, gather qi" locus in Paton's *Zangshu*
   translation for FS-D1's premise.
4. Work through Paton's *Huangdi Zhaijing* for center, orientation, and
   completeness prescriptions (FS-B1, FS-B2, FS-E1) — the most likely
   source of this corpus's first [V] flags and Tier-1 promotions.
5. Verify the house-shape diagrams attribution in *Yangzhai Shiyu* for
   FS-E1/FS-E2.
6. **Eight Mansions (v2):** mìng-guà personalization from occupant birth
   year — deterministic and well-specified in *Bazhai Mingjing* [A], but
   requires an occupant-data input class the plan schema does not yet
   define. The flagship v2 candidate, structurally parallel to vastu's
   āyādi system.
7. **Form School (v2):** commanding-position and door-sightline rules need
   a door-relative geometry predicate family (`door_relation`) in the
   engine; the schema accommodates it without changes to this file's
   existing rules.

---

## 9. Schema notes

Parser contract, required keys, input classes, and determinism contract:
identical to `vastu-rules.md` §10 — one schema, N systems. This file adds
no schema extensions beyond one optional scoring parameter:
`center_name` on `overlap_penalty`, which localizes the center zone's
display name in reason strings ("taiji (central palace)" here,
"Brahmasthana" by default for the vastu corpus).
