# Contributing

Two products live in this repo:

- `packages/plancore` — a Vastu-agnostic, zero-dependency TypeScript library
  for representing and analyzing 2D floor plans.
- `packages/vastu-engine` — a deterministic scoring engine whose rules come
  exclusively from `vastu-rules.md`.

## Ground rules

- **`vastu-rules.md` is the single source of truth.** No scoring behavior may
  exist in code that is not in that file. Rule changes (weights, tiers,
  citations) require human review; never add a verse number from memory.
- **Determinism contract:** identical plan JSON + identical rules file must
  produce byte-identical output on every platform. No `Math.random`,
  `Date.now`, locale-dependent string ops, or order-dependent reductions in
  scoring code.
- Every scoring change must regenerate the golden fixtures in `/fixtures`
  in the same PR, with the diff explained.
- `plancore` must stay publishable on its own: zero runtime dependencies, no
  imports from sibling packages, no Vastu vocabulary.

## Good first issues: the verification backlog

The highest-impact non-code contributions are citation verifications. See
**`vastu-rules.md` §9 (Verification backlog)** — pinning chapter/verse loci
against the reference editions listed in §3 lets us upgrade citation flags
([A] → [C] → [V]) via PR. Each upgrade is a small, self-contained,
well-defined task.

## Development

```sh
npm install     # installs the single dev dependency (typescript)
npm run build   # builds all workspaces (includes rules codegen)
npm test        # builds + runs node:test suites in all workspaces
```

Tests use Node's built-in `node:test` runner — no test framework dependency.
