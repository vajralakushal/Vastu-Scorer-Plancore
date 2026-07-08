/**
 * Document store: immutable-snapshot undo/redo (command pattern over
 * PlanDocument states), autosave to localStorage keyed by document id, and
 * JSON export/import. The exported JSON is a plancore PlanDocument — that
 * file format IS the interchange story.
 */

import { SCHEMA_VERSION, toJSON, fromJSON, validatePlanDocument } from 'plancore';
import type { PlanDocument } from 'plancore';

const AUTOSAVE_PREFIX = 'plancore:doc:';
const LAST_DOC_KEY = 'plancore:last-doc-id';
const HISTORY_LIMIT = 100;

export function newDocument(): PlanDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: crypto.randomUUID(),
    meta: { title: 'Untitled plan', createdWith: 'vastu-web@0.1.0' },
    scale: { mode: 'none' },
    north: { angleDeg: 0 },
    floors: [{ level: 0, rooms: [], fixtures: [], furniture: [] }],
  };
}

export class Store {
  private undoStack: PlanDocument[] = [];
  private redoStack: PlanDocument[] = [];
  private listeners: Array<() => void> = [];
  private autosaveTimer: number | undefined;

  /** The storey currently being edited/scored (matches Floor.level). */
  level = 0;

  constructor(public doc: PlanDocument) {}

  subscribe(listener: () => void): void {
    this.listeners.push(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
    this.scheduleAutosave();
  }

  /** Applies a mutation as one undoable step. */
  apply(mutate: (doc: PlanDocument) => void): void {
    const before = this.doc;
    const next = structuredClone(this.doc);
    mutate(next);
    this.undoStack.push(before);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.doc = next;
    this.emit();
  }

  undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(this.doc);
    this.doc = prev;
    this.emit();
  }

  redo(): void {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(this.doc);
    this.doc = next;
    this.emit();
  }

  /** Replaces the whole document (import / new). Clears history. */
  replace(doc: PlanDocument): void {
    this.doc = doc;
    this.undoStack = [];
    this.redoStack = [];
    this.level = doc.floors.some((f) => f.level === this.level)
      ? this.level
      : doc.floors[0]!.level;
    this.emit();
  }

  /** The floor currently being edited. */
  get floor() {
    return this.doc.floors.find((f) => f.level === this.level) ?? this.doc.floors[0]!;
  }

  setLevel(level: number): void {
    if (!this.doc.floors.some((f) => f.level === level)) return;
    this.level = level;
    for (const listener of this.listeners) listener();
  }

  /** Adds a storey above the highest existing level and switches to it. */
  addFloor(): void {
    const next = Math.max(...this.doc.floors.map((f) => f.level)) + 1;
    this.apply((doc) => {
      doc.floors.push({ level: next, rooms: [], fixtures: [], furniture: [] });
      doc.floors.sort((a, b) => a.level - b.level);
    });
    this.setLevel(next);
  }

  /** Deletes the current storey (never the last remaining one). */
  deleteFloor(): void {
    if (this.doc.floors.length <= 1) return;
    const doomed = this.level;
    this.apply((doc) => {
      doc.floors = doc.floors.filter((f) => f.level !== doomed);
    });
    this.setLevel(this.doc.floors[0]!.level);
  }

  // ---- persistence -------------------------------------------------------

  private scheduleAutosave(): void {
    if (this.autosaveTimer !== undefined) window.clearTimeout(this.autosaveTimer);
    this.autosaveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_PREFIX + this.doc.id, toJSON(this.doc));
        localStorage.setItem(LAST_DOC_KEY, this.doc.id);
      } catch {
        // Storage full or unavailable: autosave is best-effort.
      }
    }, 400);
  }

  exportJSON(): string {
    const result = validatePlanDocument(this.doc);
    if (!result.ok) {
      throw new Error(`document failed validation:\n${result.errors.join('\n')}`);
    }
    return toJSON(this.doc);
  }
}

export function loadAutosaved(): PlanDocument | null {
  try {
    const lastId = localStorage.getItem(LAST_DOC_KEY);
    if (!lastId) return null;
    const json = localStorage.getItem(AUTOSAVE_PREFIX + lastId);
    if (!json) return null;
    return fromJSON(json);
  } catch {
    return null;
  }
}

export function importDocument(json: string): PlanDocument {
  return fromJSON(json);
}

export function downloadJSON(filename: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
