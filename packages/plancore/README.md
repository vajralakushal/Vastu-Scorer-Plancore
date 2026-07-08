# plancore

A zero-dependency TypeScript library for representing, editing, and
analyzing 2D architectural floor plans *in code* — a versioned, serializable
document model plus pure geometric operations. Think of it as a headless
data model for floor plans: no renderer, no framework, no opinions about
what you build on top.

```sh
npm install plancore
```

## What you get

- **Document model** — `PlanDocument` → `Floor[]` → rooms (labeled simple
  polygons), fixtures (doors, windows, stairs, columns, water sources), an
  *optional* furniture layer, optional surroundings (plot, roads, slope),
  declared north, and a to-scale/not-to-scale `Scale` type with explicit
  calibration. Multi-storey by construction (`floors[]`, unique levels).
- **Geometry** — pure functions, no dependencies: area, centroid,
  point-in-polygon, Sutherland–Hodgman polygon/rect clipping, convex hull,
  minimum-area bounding rectangle (rotating calipers), dominant wall-axis
  detection, rotations, distances.
- **Serialization** — canonical JSON (`toJSON`/`fromJSON`): sorted keys,
  byte-stable across platforms, hand-rolled validation with precise error
  paths, and a `migrate` hook keyed on `schemaVersion`.
- **Determinism** — no randomness, no clocks, no locale-dependent
  operations. Identical input ⇒ byte-identical output, verified by hashing
  in the test suite.

## Quick start

```ts
import { fromJSON, toJSON, area, centroid } from 'plancore';
import type { PlanDocument } from 'plancore';

const doc: PlanDocument = fromJSON(json);      // validates + migrates
const kitchen = doc.floors[0].rooms.find(r => r.label === 'kitchen');
console.log(area(kitchen.polygon), centroid(kitchen.polygon));
const bytes = toJSON(doc);                     // canonical, diff-friendly
```

## Conventions

- Plan space is screen-like: x right, **y down**; angles are degrees
  clockwise from "up". `north.angleDeg = 0` means north is up.
- Polygons are simple vertex lists (no repeated closing vertex).
- Coordinates are unitless "plan units"; real-world units come from the
  `Scale` calibration, never from assumptions.

## Status

`0.x` — the schema carries a version and a migration hook, so documents you
write today remain readable. Used by the Vastu Scorer floor-plan analysis
app, and designed so that any rules engine, renderer, or exchange tool can
sit on top without plancore knowing about it.

MIT license.
