# Vastu Scorer & plancore

Trace a floor plan over its image, get a deterministic compliance report —
two scores, a per-rule breakdown with real citations, and counterfactual
"would be more vastu if…" suggestions — under **either of two independent
cultural design systems: Vastu and Feng Shui**, scored live as you edit.
Runs entirely in your browser as a static site: no server, no ML, no API
calls.

Two decoupled products share this repo:

| | |
|---|---|
| **`packages/plancore`** | A doctrine-agnostic, zero-dependency TypeScript library for representing and analyzing 2D floor plans in code. [Its own README](packages/plancore/README.md). |
| **`packages/vastu-engine`** | A deterministic scoring engine for cultural design corpora. Every rule is code-generated from a markdown rules file — [`vastu-rules.md`](vastu-rules.md) and [`fengshui-rules.md`](fengshui-rules.md) — the single sources of truth. One schema, N systems: the feng shui corpus adds **zero scoring code**, only rules data. |
| **`apps/web`** | The keyboard-first tracing editor + report UI, built on both. Vanilla TypeScript + SVG + import maps; no framework, no bundler. A floating score HUD re-scores the plan **while you drag**, and `Y` flips the whole report between systems. |

## Principles (the short version)

- **Determinism.** Identical plan JSON + identical rules file ⇒ identical
  report, bit for bit, on every platform. Golden-file tests fail CI on any
  byte difference.
- **Citation honesty.** Every rule carries a verification flag
  ([V] verse-verified → [T] traditional-only) displayed in the UI. No verse
  number in the corpus is fabricated; upgrading a flag requires checking a
  printed edition (see the [verification backlog](vastu-rules.md#9-verification-backlog-contributions-welcome)).
- **Two scores, always.** Canonical (tiers 1–2) and Contemporary (tiers
  1–3), so unverifiable modern rules never dilute the textual ones — the
  divergence itself is informative.
- **Human tracing, no ML.** The uploaded image is a background layer only —
  never parsed. Extraction is you, tracing, with every action reachable
  from the keyboard.
- **Applicability over penalty.** Rules whose inputs are absent (no
  furniture layer, no plot data) drop out of both numerator and
  denominator, and the coverage statement says so plainly.
- **Multi-storey.** Each floor is scored independently; the whole-building
  overall is a clearly-labeled area-weighted convention (the classical
  corpus defines no cross-floor aggregate — see
  [docs/DECISIONS.md](docs/DECISIONS.md)).
- **One engine, many doctrines.** The rules file owns the cosmology; the
  engine owns only geometry. The clearest proof: vastu and feng shui score
  the *same* corner-cut machinery with opposite worst corners (NE vs NW),
  and grade entrance directions with opposite preferences (N/E vs S) —
  while sharing, byte-for-byte, the same door-alignment predicate. Where
  the traditions disagree, both scores are shown; the divergence is the
  feature.

## Run it

```sh
npm install       # one dev dependency: typescript
npm run build     # codegen rules → build packages → assemble static site
npm run serve -w @vastu/web   # http://localhost:8173
```

Fastest first look: open the **Samples…** menu in the top bar and pick
"NE toilet — classic violation" — a scored report, citations, and a
counterfactual fix in one click (the samples are the same fixture plans
the golden tests verify). Then drag the toilet room out of the northeast
and watch both scores move.

`npm test` runs the whole suite (Node's built-in test runner — no test
framework). `plancore` and `vastu-engine` have **zero runtime
dependencies**; the web app carries exactly one — Mozilla's pdf.js
(≥ 4.2.67, patched for CVE-2024-4367, loaded lazily with
`isEvalSupported: false`), used only to draw PDF backgrounds for tracing.
It never touches the scoring path.

## Editing plans

Press `?` in the app for the full keyboard map: `R`/`P` draw rooms, `L`
labels them, `D` doors (`Shift+D` main entrance), `N` sets north, `G`
shows the 9×9 pada grid, `F` toggles the optional furniture layer,
`Y` switches the scoring system (Vastu ↔ Feng Shui),
`PageUp/PageDown` switch storeys, `Ctrl/Cmd+S` exports the plan as JSON —
a [plancore](packages/plancore/README.md) document, which is the app's
interchange format.

## Changing scoring behavior

Scoring lives in the rules markdown files (`vastu-rules.md`,
`fengshui-rules.md`), not in code. The build parses each corpus,
validates it (unknown scoring functions, bad tiers/weights, or
uninterpretable rules **fail the build** — nothing is silently dropped),
and generates one TypeScript module per corpus. Any scoring change must
regenerate the golden reports in `/fixtures/expected/` in the same PR:

```sh
npm run regen:goldens -w @vastu/engine
```

See [CONTRIBUTING.md](CONTRIBUTING.md) — the highest-impact contributions
are citation verifications, not code.
