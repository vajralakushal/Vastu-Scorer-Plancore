# Vastu Scorer & plancore

Trace a floor plan over its image, get a deterministic Vastu compliance
report — two scores, a per-rule breakdown with real citations, and
counterfactual "would be more vastu if…" suggestions. Runs entirely in your
browser as a static site: no server, no ML, no API calls.

Two decoupled products share this repo:

| | |
|---|---|
| **`packages/plancore`** | A Vastu-agnostic, zero-dependency TypeScript library for representing and analyzing 2D floor plans in code. [Its own README](packages/plancore/README.md). |
| **`packages/vastu-engine`** | A deterministic scoring engine whose every rule is code-generated from [`vastu-rules.md`](vastu-rules.md) — the single source of truth. |
| **`apps/web`** | The keyboard-first tracing editor + report UI, built on both. Vanilla TypeScript + SVG + import maps; no framework, no bundler. |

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

## Run it

```sh
npm install       # one dev dependency: typescript
npm run build     # codegen rules → build packages → assemble static site
npm run serve -w @vastu/web   # http://localhost:8173
```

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
`PageUp/PageDown` switch storeys, `Ctrl/Cmd+S` exports the plan as JSON —
a [plancore](packages/plancore/README.md) document, which is the app's
interchange format.

## Changing scoring behavior

Scoring lives in `vastu-rules.md`, not in code. The build parses it,
validates it (unknown scoring functions, bad tiers/weights, or
uninterpretable rules **fail the build** — nothing is silently dropped),
and generates `rules.generated.ts`. Any scoring change must regenerate the
golden reports in `/fixtures/expected/` in the same PR:

```sh
npm run regen:goldens -w @vastu/engine
```

See [CONTRIBUTING.md](CONTRIBUTING.md) — the highest-impact contributions
are citation verifications, not code.
