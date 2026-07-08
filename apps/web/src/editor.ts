/**
 * Keyboard-first SVG tracing editor over a plancore PlanDocument.
 * The uploaded background image is a display-only layer — never parsed.
 * Rendering is a thin view over the document model; plancore stays headless.
 */

import { pointInPolygon, centroid, distancePointToSegment } from 'plancore';
import type { Fixture, FurnitureItem, PlanDocument, Point, Polygon, Room } from 'plancore';
import { buildContext } from '@vastu/engine';
import type { Store } from './state.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRID_STEP = 5;
const MIN_ROOM_SIZE = 2;
const DOOR_WIDTH = 6;
const WINDOW_WIDTH = 8;
const EDGE_HIT_TOL_PX = 12;
const VERTEX_SNAP_PX = 10;

export type Tool =
  | 'select' | 'rect' | 'poly' | 'door' | 'window' | 'stairs' | 'column' | 'water'
  | 'bed' | 'safe' | 'storage_heavy' | 'calibrate';

export type SnapMode = 'grid' | 'ortho' | 'vertex' | 'off';

export interface Selection {
  kind: 'room' | 'fixture' | 'furniture';
  id: string;
}

interface Background {
  image: HTMLImageElement | null;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

export class Editor {
  tool: Tool = 'select';
  snapMode: SnapMode = 'grid';
  showGrid = false;
  furnitureMode = false;
  northMode = false;
  mainEntranceNext = false;
  selection: Selection | null = null;
  activeVertex = -1;

  readonly background: Background = { image: null, x: 0, y: 0, scale: 1, opacity: 0.5, visible: true };

  private view = { x: -30, y: -30, w: 300, h: 220 };
  private draftStart: Point | null = null;
  private draftPoly: Point[] = [];
  private draftCursor: Point | null = null;
  private dragging: { sel: Selection; last: Point; vertex: number } | null = null;
  private panning: { sx: number; sy: number; vx: number; vy: number } | null = null;
  private spaceHeld = false;
  private calibratePoints: Point[] = [];
  private highlightIds = new Set<string>();
  private highlightGrid = false;

  onChange: () => void = () => {};
  onCalibrate: (lengthPlanUnits: number) => void = () => {};
  onRoomCreated: (id: string) => void = () => {};

  constructor(private svg: SVGSVGElement, private store: Store) {
    svg.addEventListener('pointerdown', (e) => this.pointerDown(e));
    svg.addEventListener('pointermove', (e) => this.pointerMove(e));
    svg.addEventListener('pointerup', (e) => this.pointerUp(e));
    svg.addEventListener('dblclick', () => this.commitPolygon());
    svg.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    window.addEventListener('keydown', (e) => { if (e.key === ' ') this.spaceHeld = true; });
    window.addEventListener('keyup', (e) => { if (e.key === ' ') this.spaceHeld = false; });
    this.render();
  }

  // ---- coordinates -------------------------------------------------------

  private toPlan(e: PointerEvent | MouseEvent): Point {
    const rect = this.svg.getBoundingClientRect();
    return {
      x: this.view.x + ((e.clientX - rect.left) / rect.width) * this.view.w,
      y: this.view.y + ((e.clientY - rect.top) / rect.height) * this.view.h,
    };
  }

  private pxToPlan(px: number): number {
    const rect = this.svg.getBoundingClientRect();
    return (px / rect.width) * this.view.w;
  }

  private snap(p: Point, anchor?: Point): Point {
    switch (this.snapMode) {
      case 'grid':
        return { x: Math.round(p.x / GRID_STEP) * GRID_STEP, y: Math.round(p.y / GRID_STEP) * GRID_STEP };
      case 'ortho': {
        if (!anchor) return p;
        const dx = Math.abs(p.x - anchor.x);
        const dy = Math.abs(p.y - anchor.y);
        return dx > dy ? { x: p.x, y: anchor.y } : { x: anchor.x, y: p.y };
      }
      case 'vertex': {
        const tol = this.pxToPlan(VERTEX_SNAP_PX);
        let best: Point | null = null;
        let bestD = tol;
        for (const poly of this.allPolygons()) {
          for (const v of poly) {
            const d = Math.hypot(v.x - p.x, v.y - p.y);
            if (d < bestD) { bestD = d; best = v; }
          }
        }
        return best ? { ...best } : p;
      }
      case 'off':
        return p;
    }
  }

  private allPolygons(): Polygon[] {
    const floor = this.store.floor;
    const polys: Polygon[] = floor.rooms.map((r) => r.polygon);
    if (floor.footprint) polys.push(floor.footprint);
    return polys;
  }

  // ---- pointer handling --------------------------------------------------

  private pointerDown(e: PointerEvent): void {
    this.svg.focus();
    if (e.button === 1 || this.spaceHeld) {
      this.panning = { sx: e.clientX, sy: e.clientY, vx: this.view.x, vy: this.view.y };
      return;
    }
    if (e.altKey && this.background.image) {
      this.panning = null;
      this.dragging = { sel: { kind: 'fixture', id: '__bg__' }, last: this.toPlan(e), vertex: -1 };
      return;
    }
    const raw = this.toPlan(e);
    const p = this.snap(raw, this.draftPoly[this.draftPoly.length - 1]);

    switch (this.tool) {
      case 'rect':
      case 'stairs':
      case 'bed':
      case 'safe':
      case 'storage_heavy':
        this.draftStart = p;
        break;
      case 'poly':
        this.draftPoly.push(p);
        this.render();
        break;
      case 'door':
      case 'window':
        this.placeOpening(raw, this.tool);
        break;
      case 'column':
        this.addFixture({ id: this.nextId('col'), kind: 'column', point: p });
        break;
      case 'water':
        this.addFixture({ id: this.nextId('water'), kind: 'water_source', point: p });
        break;
      case 'calibrate':
        this.calibratePoints.push(raw);
        if (this.calibratePoints.length === 2) {
          const [a, b] = this.calibratePoints as [Point, Point];
          this.calibratePoints = [];
          this.setTool('select');
          this.onCalibrate(Math.hypot(b.x - a.x, b.y - a.y));
        }
        this.render();
        break;
      case 'select': {
        const target = e.target as Element;
        const vertexAttr = target.getAttribute('data-vertex');
        const id = target.getAttribute('data-id');
        const kind = target.getAttribute('data-kind') as Selection['kind'] | null;
        if (vertexAttr !== null && this.selection) {
          this.activeVertex = Number(vertexAttr);
          this.dragging = { sel: this.selection, last: p, vertex: this.activeVertex };
        } else if (id && kind) {
          this.selection = { kind, id };
          this.activeVertex = -1;
          this.dragging = { sel: this.selection, last: p, vertex: -1 };
        } else {
          this.selection = null;
          this.activeVertex = -1;
        }
        this.render();
        this.onChange();
        break;
      }
    }
  }

  private pointerMove(e: PointerEvent): void {
    const raw = this.toPlan(e);
    this.draftCursor = this.snap(raw, this.draftStart ?? this.draftPoly[this.draftPoly.length - 1]);
    this.updateCoords(raw);

    if (this.panning) {
      const rect = this.svg.getBoundingClientRect();
      this.view.x = this.panning.vx - ((e.clientX - this.panning.sx) / rect.width) * this.view.w;
      this.view.y = this.panning.vy - ((e.clientY - this.panning.sy) / rect.height) * this.view.h;
      this.render();
      return;
    }
    if (this.dragging) {
      if (this.dragging.sel.id === '__bg__') {
        const d = { x: raw.x - this.dragging.last.x, y: raw.y - this.dragging.last.y };
        this.background.x += d.x;
        this.background.y += d.y;
        this.dragging.last = raw;
        this.render();
        return;
      }
      const p = this.snap(raw);
      const d = { x: p.x - this.dragging.last.x, y: p.y - this.dragging.last.y };
      if (d.x === 0 && d.y === 0) return;
      this.dragging.last = p;
      const { sel, vertex } = this.dragging;
      // Live-drag without history spam: mutate a working copy directly and
      // only push one undo step at pointerup.
      this.mutateLive((doc) => this.translateTarget(doc, sel, d, vertex));
      this.render();
      return;
    }
    if (this.draftStart || this.draftPoly.length > 0 || this.tool === 'calibrate') this.render();
  }

  private pointerUp(e: PointerEvent): void {
    if (this.panning) { this.panning = null; return; }
    if (this.dragging) {
      this.commitLive();
      this.dragging = null;
      this.onChange();
      return;
    }
    if (this.draftStart) {
      const p = this.snap(this.toPlan(e), this.draftStart);
      const start = this.draftStart;
      this.draftStart = null;
      const x0 = Math.min(start.x, p.x);
      const y0 = Math.min(start.y, p.y);
      const x1 = Math.max(start.x, p.x);
      const y1 = Math.max(start.y, p.y);
      if (x1 - x0 >= MIN_ROOM_SIZE && y1 - y0 >= MIN_ROOM_SIZE) {
        const rectPoly: Polygon = [
          { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
        ];
        this.createFromRect(rectPoly);
      }
      this.render();
    }
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    if (e.altKey && this.background.image) {
      this.background.scale *= e.deltaY < 0 ? 1.05 : 1 / 1.05;
      this.render();
      return;
    }
    const factor = e.deltaY < 0 ? 0.9 : 1 / 0.9;
    const focus = this.toPlan(e);
    this.view.x = focus.x - (focus.x - this.view.x) * factor;
    this.view.y = focus.y - (focus.y - this.view.y) * factor;
    this.view.w *= factor;
    this.view.h *= factor;
    this.render();
  }

  // ---- live drag helpers -------------------------------------------------

  private liveDoc: PlanDocument | null = null;

  private mutateLive(mutate: (doc: PlanDocument) => void): void {
    if (!this.liveDoc) this.liveDoc = structuredClone(this.store.doc);
    mutate(this.liveDoc);
  }

  private commitLive(): void {
    const live = this.liveDoc;
    this.liveDoc = null;
    if (!live) return;
    this.store.apply((doc) => {
      doc.floors = structuredClone(live.floors);
    });
  }

  get doc(): PlanDocument {
    return this.liveDoc ?? this.store.doc;
  }

  private translateTarget(doc: PlanDocument, sel: Selection, d: Point, vertex: number): void {
    const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
    const movePoly = (poly: Polygon): void => {
      if (vertex >= 0 && vertex < poly.length) {
        poly[vertex]!.x += d.x;
        poly[vertex]!.y += d.y;
      } else {
        for (const v of poly) { v.x += d.x; v.y += d.y; }
      }
    };
    if (sel.kind === 'room') {
      const room = floor.rooms.find((r) => r.id === sel.id);
      if (room) movePoly(room.polygon);
    } else if (sel.kind === 'fixture') {
      const fixture = floor.fixtures.find((f) => f.id === sel.id);
      if (!fixture) return;
      if (fixture.kind === 'door' || fixture.kind === 'window') {
        fixture.segment.a.x += d.x; fixture.segment.a.y += d.y;
        fixture.segment.b.x += d.x; fixture.segment.b.y += d.y;
      } else if (fixture.kind === 'staircase') {
        movePoly(fixture.polygon);
      } else {
        fixture.point.x += d.x; fixture.point.y += d.y;
      }
    } else {
      const item = floor.furniture.find((f) => f.id === sel.id);
      if (item) movePoly(item.polygon);
    }
  }

  // ---- creation ----------------------------------------------------------

  private nextId(prefix: string): string {
    const floor = this.store.floor;
    const taken = new Set<string>([
      ...floor.rooms.map((r) => r.id),
      ...floor.fixtures.map((f) => f.id),
      ...floor.furniture.map((f) => f.id),
    ]);
    let n = 1;
    while (taken.has(`${prefix}-${n}`)) n++;
    return `${prefix}-${n}`;
  }

  private createFromRect(poly: Polygon): void {
    if (this.tool === 'rect') {
      const id = this.nextId('room');
      this.store.apply((doc) => {
        const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
        floor.rooms.push({ id, polygon: poly, label: 'other' });
      });
      this.selection = { kind: 'room', id };
      this.onChange();
      this.onRoomCreated(id);
    } else if (this.tool === 'stairs') {
      this.addFixture({ id: this.nextId('stairs'), kind: 'staircase', polygon: poly });
    } else if (this.tool === 'bed') {
      this.addFurniture({ id: this.nextId('bed'), kind: 'bed', polygon: poly, headDirectionDeg: 0 });
    } else if (this.tool === 'safe') {
      this.addFurniture({ id: this.nextId('safe'), kind: 'safe', polygon: poly });
    } else if (this.tool === 'storage_heavy') {
      this.addFurniture({ id: this.nextId('storage'), kind: 'storage_heavy', polygon: poly });
    }
  }

  commitPolygon(): void {
    if (this.tool !== 'poly' || this.draftPoly.length < 3) return;
    const poly = this.draftPoly;
    this.draftPoly = [];
    const id = this.nextId('room');
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      floor.rooms.push({ id, polygon: poly, label: 'other' });
    });
    this.selection = { kind: 'room', id };
    this.onChange();
    this.onRoomCreated(id);
  }

  private addFixture(fixture: Fixture): void {
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      floor.fixtures.push(fixture);
    });
    this.selection = { kind: 'fixture', id: fixture.id };
    this.onChange();
    this.render();
  }

  private addFurniture(item: FurnitureItem): void {
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      floor.furniture.push(item);
    });
    this.selection = { kind: 'furniture', id: item.id };
    this.onChange();
    this.render();
  }

  /** Doors/windows snap onto the nearest room/footprint edge. */
  private placeOpening(p: Point, kind: 'door' | 'window'): void {
    const tol = this.pxToPlan(EDGE_HIT_TOL_PX);
    let best: { a: Point; b: Point; d: number } | null = null;
    for (const poly of this.allPolygons()) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!;
        const b = poly[(i + 1) % poly.length]!;
        const d = distancePointToSegment(p, { a, b });
        if (d <= tol && (best === null || d < best.d)) best = { a, b, d };
      }
    }
    if (!best) return;
    const { a, b } = best;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) return;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    let t = ((p.x - a.x) * ux + (p.y - a.y) * uy);
    const width = kind === 'door' ? DOOR_WIDTH : WINDOW_WIDTH;
    t = Math.max(width / 2, Math.min(len - width / 2, t));
    const mid = { x: a.x + ux * t, y: a.y + uy * t };
    const half = width / 2;
    const segment = {
      a: { x: mid.x - ux * half, y: mid.y - uy * half },
      b: { x: mid.x + ux * half, y: mid.y + uy * half },
    };
    const id = this.nextId(kind);
    if (kind === 'door') {
      const makeMain = this.mainEntranceNext;
      this.mainEntranceNext = false;
      this.store.apply((doc) => {
        const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
        if (makeMain) {
          for (const f of floor.fixtures) {
            if (f.kind === 'door') delete f.mainEntrance;
          }
        }
        const door: Fixture = { id, kind: 'door', segment };
        if (makeMain) door.mainEntrance = true;
        floor.fixtures.push(door);
      });
    } else {
      this.store.apply((doc) => {
        const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
        floor.fixtures.push({ id, kind: 'window', segment });
      });
    }
    this.selection = { kind: 'fixture', id };
    this.onChange();
    this.render();
  }

  // ---- commands from the keyboard dispatcher -----------------------------

  setTool(tool: Tool): void {
    this.tool = tool;
    this.draftStart = null;
    this.draftPoly = [];
    this.calibratePoints = [];
    this.render();
    this.onChange();
  }

  cycleSnap(): void {
    const order: SnapMode[] = ['grid', 'ortho', 'vertex', 'off'];
    this.snapMode = order[(order.indexOf(this.snapMode) + 1) % order.length]!;
    this.onChange();
  }

  toggleGrid(): void {
    this.showGrid = !this.showGrid;
    this.render();
  }

  cancel(): void {
    this.draftStart = null;
    this.draftPoly = [];
    this.calibratePoints = [];
    this.mainEntranceNext = false;
    if (this.tool !== 'select') this.setTool('select');
    this.clearHighlight();
    this.render();
    this.onChange();
  }

  deleteSelection(): void {
    const sel = this.selection;
    if (!sel) return;
    this.selection = null;
    this.activeVertex = -1;
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      if (sel.kind === 'room') floor.rooms = floor.rooms.filter((r) => r.id !== sel.id);
      else if (sel.kind === 'fixture') floor.fixtures = floor.fixtures.filter((f) => f.id !== sel.id);
      else floor.furniture = floor.furniture.filter((f) => f.id !== sel.id);
    });
    this.render();
    this.onChange();
  }

  nudgeSelection(dx: number, dy: number): void {
    const sel = this.selection;
    if (!sel) return;
    const vertex = this.activeVertex;
    this.store.apply((doc) => this.translateTarget(doc, sel, { x: dx, y: dy }, vertex));
    this.render();
    this.onChange();
  }

  cycleVertex(): void {
    if (!this.selection || this.selection.kind !== 'room') return;
    const room = this.store.floor.rooms.find((r) => r.id === this.selection!.id);
    if (!room) return;
    this.activeVertex = (this.activeVertex + 1) % room.polygon.length;
    this.render();
    this.onChange();
  }

  setVertex(x: number, y: number): void {
    const sel = this.selection;
    const vertex = this.activeVertex;
    if (!sel || sel.kind !== 'room' || vertex < 0) return;
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      const room = floor.rooms.find((r) => r.id === sel.id);
      const v = room?.polygon[vertex];
      if (v) { v.x = x; v.y = y; }
    });
    this.render();
    this.onChange();
  }

  rotateBedHead(): void {
    const sel = this.selection;
    if (!sel || sel.kind !== 'furniture') return;
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      const item = floor.furniture.find((f) => f.id === sel.id);
      if (item && item.kind === 'bed') {
        item.headDirectionDeg = (item.headDirectionDeg + 90) % 360;
      }
    });
    this.render();
    this.onChange();
  }

  setRoomLabel(roomId: string, label: Room['label'], labelText?: string): void {
    this.store.apply((doc) => {
      const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
      const room = floor.rooms.find((r) => r.id === roomId);
      if (!room) return;
      room.label = label;
      if (labelText !== undefined) room.labelText = labelText;
      else delete room.labelText;
    });
    this.render();
    this.onChange();
  }

  adjustBackgroundOpacity(delta: number): void {
    this.background.opacity = Math.max(0, Math.min(1, this.background.opacity + delta));
    this.render();
    this.onChange();
  }

  toggleBackground(): void {
    this.background.visible = !this.background.visible;
    this.render();
  }

  setBackgroundImage(image: HTMLImageElement): void {
    this.background.image = image;
    this.background.x = 0;
    this.background.y = 0;
    this.background.scale = 200 / Math.max(image.naturalWidth, 1);
    this.render();
  }

  highlightRule(ids: Set<string>): void {
    this.highlightIds = ids;
    this.highlightGrid = true;
    this.render();
  }

  clearHighlight(): void {
    this.highlightIds = new Set();
    this.highlightGrid = false;
    this.render();
  }

  fitContent(): void {
    const polys = this.allPolygons();
    if (polys.length === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const poly of polys) {
      for (const p of poly) {
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      }
    }
    const pad = Math.max((x1 - x0), (y1 - y0)) * 0.15 + 10;
    this.view = { x: x0 - pad, y: y0 - pad, w: (x1 - x0) + 2 * pad, h: (y1 - y0) + 2 * pad };
    this.render();
  }

  // ---- rendering ---------------------------------------------------------

  private updateCoords(p: Point): void {
    const el = document.getElementById('status-coords');
    if (el) el.textContent = `${p.x.toFixed(1)}, ${p.y.toFixed(1)}`;
  }

  render(): void {
    const doc = this.doc;
    const floor = doc.floors.find((f) => f.level === this.store.level) ?? doc.floors[0]!;
    this.svg.setAttribute('viewBox', `${this.view.x} ${this.view.y} ${this.view.w} ${this.view.h}`);
    const children: SVGElement[] = [];

    // Background image (display-only layer).
    const bg = this.background;
    if (bg.image && bg.visible) {
      const image = el('image', {
        href: bg.image.src,
        x: String(bg.x),
        y: String(bg.y),
        width: String(bg.image.naturalWidth * bg.scale),
        height: String(bg.image.naturalHeight * bg.scale),
        opacity: String(bg.opacity),
        preserveAspectRatio: 'none',
      });
      children.push(image);
    }

    // Footprint.
    if (floor.footprint) {
      children.push(el('polygon', {
        points: pointsAttr(floor.footprint),
        fill: 'none', stroke: '#888', 'stroke-width': '1.2', 'stroke-dasharray': '4 3',
      }));
    }

    // Rooms.
    for (const room of floor.rooms) {
      const classes = ['room', room.label];
      if (this.isSelected('room', room.id)) classes.push('selected');
      if (this.highlightIds.has(room.id)) classes.push('highlighted');
      children.push(el('polygon', {
        points: pointsAttr(room.polygon),
        class: classes.join(' '),
        'data-id': room.id, 'data-kind': 'room',
      }));
      const c = centroid(room.polygon);
      const label = room.label === 'other' && room.labelText ? room.labelText : room.label;
      children.push(el('text', { x: String(c.x), y: String(c.y), class: 'room-label' }, label));
    }

    // Fixtures.
    for (const fixture of floor.fixtures) {
      const selected = this.isSelected('fixture', fixture.id);
      const highlighted = this.highlightIds.has(fixture.id);
      const extra = `${selected ? ' selected' : ''}${highlighted ? ' highlighted' : ''}`;
      if (fixture.kind === 'door' || fixture.kind === 'window') {
        const cls = fixture.kind === 'door'
          ? `fixture-door${fixture.mainEntrance ? ' main' : ''}`
          : 'fixture-window';
        children.push(el('line', {
          x1: String(fixture.segment.a.x), y1: String(fixture.segment.a.y),
          x2: String(fixture.segment.b.x), y2: String(fixture.segment.b.y),
          class: cls + extra, 'data-id': fixture.id, 'data-kind': 'fixture',
        }));
        if (fixture.kind === 'door' && fixture.mainEntrance) {
          const mid = { x: (fixture.segment.a.x + fixture.segment.b.x) / 2, y: (fixture.segment.a.y + fixture.segment.b.y) / 2 };
          children.push(el('circle', {
            cx: String(mid.x), cy: String(mid.y), r: '2', fill: '#c0392b', 'pointer-events': 'none',
          }));
        }
      } else if (fixture.kind === 'staircase') {
        children.push(el('polygon', {
          points: pointsAttr(fixture.polygon),
          class: 'fixture-stairs' + extra, 'data-id': fixture.id, 'data-kind': 'fixture',
        }));
        const c = centroid(fixture.polygon);
        children.push(el('text', {
          x: String(c.x), y: String(c.y), class: 'room-label',
        }, fixture.rotation === 'clockwise' ? '↻' : fixture.rotation === 'counterclockwise' ? '↺' : '≡'));
      } else {
        const cls = fixture.kind === 'column' ? 'fixture-column' : 'fixture-water';
        children.push(el('circle', {
          cx: String(fixture.point.x), cy: String(fixture.point.y),
          r: fixture.kind === 'column' ? '1.6' : '2.4',
          class: cls + extra, 'data-id': fixture.id, 'data-kind': 'fixture',
        }));
      }
    }

    // Furniture (optional layer).
    for (const item of floor.furniture) {
      const selected = this.isSelected('furniture', item.id);
      const highlighted = this.highlightIds.has(item.id);
      const extra = `${selected ? ' selected' : ''}${highlighted ? ' highlighted' : ''}`;
      children.push(el('polygon', {
        points: pointsAttr(item.polygon),
        class: `furniture-item ${item.kind}` + extra,
        'data-id': item.id, 'data-kind': 'furniture',
      }));
      if (item.kind === 'bed') {
        const c = centroid(item.polygon);
        const rad = ((item.headDirectionDeg - 90) * Math.PI) / 180;
        const hx = c.x + Math.cos(rad) * 6;
        const hy = c.y + Math.sin(rad) * 6;
        children.push(el('line', {
          x1: String(c.x), y1: String(c.y), x2: String(hx), y2: String(hy),
          class: 'bed-head', 'pointer-events': 'none',
        }));
        children.push(el('circle', { cx: String(hx), cy: String(hy), r: '1.2', fill: '#8a6aa8', 'pointer-events': 'none' }));
      }
    }

    // 9x9 pada grid overlay (computed by the engine's grid fit).
    if ((this.showGrid || this.highlightGrid) && floor.rooms.length > 0) {
      children.push(this.renderPadaGrid(doc));
    }

    // Drafts.
    if (this.draftStart && this.draftCursor) {
      const x0 = Math.min(this.draftStart.x, this.draftCursor.x);
      const y0 = Math.min(this.draftStart.y, this.draftCursor.y);
      children.push(el('rect', {
        x: String(x0), y: String(y0),
        width: String(Math.abs(this.draftCursor.x - this.draftStart.x)),
        height: String(Math.abs(this.draftCursor.y - this.draftStart.y)),
        class: 'draft',
      }));
    }
    if (this.draftPoly.length > 0) {
      const pts = this.draftCursor ? [...this.draftPoly, this.draftCursor] : this.draftPoly;
      children.push(el('polyline', { points: pointsAttr(pts), class: 'draft', fill: 'none' }));
      for (const v of this.draftPoly) {
        children.push(el('circle', { cx: String(v.x), cy: String(v.y), r: '1.4', class: 'vertex-handle' }));
      }
    }
    for (const cp of this.calibratePoints) {
      children.push(el('circle', { cx: String(cp.x), cy: String(cp.y), r: '2', class: 'snap-marker' }));
    }

    // Vertex handles for the selected room.
    if (this.selection?.kind === 'room') {
      const room = floor.rooms.find((r) => r.id === this.selection!.id);
      if (room) {
        room.polygon.forEach((v, i) => {
          children.push(el('circle', {
            cx: String(v.x), cy: String(v.y), r: '1.6',
            class: `vertex-handle${i === this.activeVertex ? ' active' : ''}`,
            'data-vertex': String(i),
          }));
        });
      }
    }

    this.svg.replaceChildren(...children);
  }

  private renderPadaGrid(doc: PlanDocument): SVGElement {
    const ctx = buildContext(doc);
    const { bbox, rotationDeg } = ctx.grid;
    const g = el('g', {
      class: 'pada-grid',
      transform: `rotate(${-rotationDeg})`,
      'pointer-events': 'none',
    });
    const w = bbox.x1 - bbox.x0;
    const h = bbox.y1 - bbox.y0;
    for (let i = 0; i <= 9; i++) {
      const x = bbox.x0 + (i * w) / 9;
      const y = bbox.y0 + (i * h) / 9;
      const zone = i % 3 === 0 ? ' zone-line' : '';
      g.append(el('line', { x1: String(x), y1: String(bbox.y0), x2: String(x), y2: String(bbox.y1), class: zone.trim() || 'pada' }));
      g.append(el('line', { x1: String(bbox.x0), y1: String(y), x2: String(bbox.x1), y2: String(y), class: zone.trim() || 'pada' }));
    }
    g.append(el('rect', {
      x: String(bbox.x0 + w / 3), y: String(bbox.y0 + h / 3),
      width: String(w / 3), height: String(h / 3),
      class: 'brahmasthana',
    }));
    // Zone letters along the ring.
    const zones: Array<[string, number, number]> = [
      ['NW', 1 / 6, 1 / 6], ['N', 3 / 6, 1 / 6], ['NE', 5 / 6, 1 / 6],
      ['W', 1 / 6, 3 / 6], ['C', 3 / 6, 3 / 6], ['E', 5 / 6, 3 / 6],
      ['SW', 1 / 6, 5 / 6], ['S', 3 / 6, 5 / 6], ['SE', 5 / 6, 5 / 6],
    ];
    for (const [name, fx, fy] of zones) {
      g.append(el('text', {
        x: String(bbox.x0 + fx * w), y: String(bbox.y0 + fy * h),
        class: 'room-label', fill: '#b09050', opacity: '0.8',
      }, name));
    }
    return g;
  }

  private isSelected(kind: Selection['kind'], id: string): boolean {
    return this.selection?.kind === kind && this.selection.id === id;
  }

  /** Room under a plan-space point (topmost = last drawn). */
  roomAt(p: Point): Room | undefined {
    const rooms = this.store.floor.rooms;
    for (let i = rooms.length - 1; i >= 0; i--) {
      if (pointInPolygon(p, rooms[i]!.polygon)) return rooms[i];
    }
    return undefined;
  }
}

function el(tag: string, attrs: Record<string, string>, text?: string): SVGElement {
  const node = document.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function pointsAttr(points: readonly Point[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}
