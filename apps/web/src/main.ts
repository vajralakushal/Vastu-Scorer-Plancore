/** App bootstrap: wires store, editor, report panel, and the keyboard map. */

import { ROOM_LABELS } from 'plancore';
import type { RoomLabel } from 'plancore';
import { scorePlan, scoreBuilding, scorePlanBase, CORPORA, VASTU_CORPUS } from '@vastu/engine';
import type { RuleResult, RulesCorpus, ScoreReport } from '@vastu/engine';
import { Editor, type Tool } from './editor.js';
import { renderReport } from './report-ui.js';
import { setupHelp } from './help.js';
import { Store, newDocument, loadAutosaved, importDocument, downloadJSON } from './state.js';

const QUICK_LABELS: RoomLabel[] = [
  'kitchen', 'bedroom_master', 'living', 'toilet', 'pooja',
  'dining', 'bedroom_child', 'study', 'storage',
];

const store = new Store(loadAutosaved() ?? newDocument());
const svg = document.getElementById('canvas') as unknown as SVGSVGElement;
const editor = new Editor(svg, store);
const help = setupHelp();

let northMode = false;
let activeRuleId: string | null = null;
let lastReport: ScoreReport | null = null;
let reportTimer: number | undefined;

// ---------------------------------------------------------------------------
// Scoring system (corpus) selection — same plan, same engine, two doctrines.
// ---------------------------------------------------------------------------

const SYSTEM_KEY = 'plancore:system';
let corpus: RulesCorpus =
  CORPORA[localStorage.getItem(SYSTEM_KEY) ?? 'vastu'] ?? VASTU_CORPUS;

function setSystem(system: string): void {
  const next = CORPORA[system];
  if (!next || next === corpus) return;
  corpus = next;
  try { localStorage.setItem(SYSTEM_KEY, system); } catch { /* best-effort */ }
  activeRuleId = null;
  editor.clearHighlight();
  stripBaseline = null;         // deltas never compare across systems
  updateSystemUI();
  computeReport();              // immediate — a toggle should feel instant
}

function updateSystemUI(): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>('#system-toggle [data-system]')) {
    btn.classList.toggle('active', btn.dataset['system'] === corpus.system);
  }
  document.getElementById('live-system')!.textContent = corpus.label;
  document.querySelector('#report h2')!.textContent = `${corpus.label} — floor ${store.level}`;
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('#system-toggle [data-system]')) {
  btn.addEventListener('click', () => setSystem(btn.dataset['system']!));
}

// ---------------------------------------------------------------------------
// Live score HUD — updates mid-drag; deltas measured against the last
// committed (pointer-up / debounce-settled) report for this floor+system.
// ---------------------------------------------------------------------------

let stripBaseline: { canonical: number | null; contemporary: number | null } | null = null;

function updateLiveStrip(
  report: ScoreReport | null,
  options?: { commit?: boolean },
): void {
  const strip = document.getElementById('live-strip')!;
  if (!report) {
    strip.hidden = true;
    stripBaseline = null;
    return;
  }
  strip.hidden = false;
  paintLiveScore('canonical', report.canonical.score, stripBaseline?.canonical ?? null);
  paintLiveScore('contemporary', report.contemporary.score, stripBaseline?.contemporary ?? null);
  if (options?.commit) {
    stripBaseline = { canonical: report.canonical.score, contemporary: report.contemporary.score };
    const fix = document.getElementById('live-fix')!;
    const top = report.suggestions[0];
    if (top) {
      const delta = top.contemporaryDelta || top.canonicalDelta;
      fix.textContent = `${top.description} (+${delta})`;
      fix.hidden = false;
    } else {
      fix.hidden = true;
    }
  }
}

function paintLiveScore(kind: 'canonical' | 'contemporary', score: number | null, baseline: number | null): void {
  document.getElementById(`live-${kind}`)!.textContent = score === null ? '—' : score.toFixed(1);
  const chip = document.getElementById(`live-${kind}-delta`)!;
  const delta = score !== null && baseline !== null ? Math.round((score - baseline) * 10) / 10 : 0;
  if (Math.abs(delta) < 0.05) {
    chip.hidden = true;
    return;
  }
  chip.textContent = delta > 0 ? `+${delta}` : String(delta);
  chip.className = `live-delta ${delta > 0 ? 'up' : 'down'}`;
  chip.hidden = false;
  // Restart the fade animation on every change.
  chip.style.animation = 'none';
  void chip.offsetWidth;
  chip.style.animation = '';
}

/** Mid-drag scoring: cheap base report (no suggestion search), throttled. */
let liveScoreTimer: number | undefined;
function scheduleLiveScore(): void {
  if (liveScoreTimer !== undefined) return;
  liveScoreTimer = window.setTimeout(() => {
    liveScoreTimer = undefined;
    const floor = editor.doc.floors.find((f) => f.level === store.level) ?? editor.doc.floors[0]!;
    if (floor.rooms.length === 0) return;
    try {
      updateLiveStrip(scorePlanBase(editor.doc, store.level, corpus));
    } catch { /* mid-drag geometry can be transiently degenerate — skip the frame */ }
  }, 80);
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

function scheduleReport(): void {
  if (reportTimer !== undefined) window.clearTimeout(reportTimer);
  reportTimer = window.setTimeout(computeReport, 300);
}

let stripKey = '';

function computeReport(): void {
  const body = document.getElementById('report-body')!;
  const floor = store.floor;
  // Score deltas only ever compare like with like — new floor or new
  // system starts a fresh baseline.
  const key = `${corpus.system}:${store.level}`;
  if (key !== stripKey) {
    stripKey = key;
    stripBaseline = null;
  }
  if (floor.rooms.length === 0) {
    body.innerHTML = `<em>Trace at least one room on floor ${store.level} to score it.</em>`;
    lastReport = null;
    updateLiveStrip(null);
    return;
  }
  try {
    lastReport = scorePlan(store.doc, { floor: store.level, corpus });
    updateLiveStrip(lastReport, { commit: true });
    body.replaceChildren();

    // Whole-building overview when other floors also have rooms.
    const scorableFloors = store.doc.floors.filter((f) => f.rooms.length > 0);
    if (scorableFloors.length > 1) {
      const building = scoreBuilding(store.doc, { suggestions: false, corpus });
      const overall = document.createElement('div');
      overall.className = 'coverage-note';
      const lines = [`<strong>Overall building: Canonical ${building.overall.canonical ?? '—'}/100 · ` +
        `Contemporary ${building.overall.contemporary ?? '—'}/100</strong>`];
      for (const f of building.floors) {
        if (f.report.contemporary.score === null) continue;
        const marker = f.level === store.level ? ' ◀ shown below' : '';
        lines.push(`Floor ${f.level} (weight ${Math.round(f.weight * 100)}%): ` +
          `Canonical ${f.report.canonical.score ?? '—'} · Contemporary ${f.report.contemporary.score ?? '—'}${marker}`);
      }
      lines.push('<small>Area-weighted mean — an engine convention; the classical corpus defines no multi-storey aggregate.</small>');
      overall.innerHTML = lines.join('<br />');
      body.append(overall);
    }

    const floorReport = document.createElement('div');
    body.append(floorReport);
    renderReport(floorReport, lastReport, activeRuleId, onRuleClick, corpus);
  } catch (err) {
    body.textContent = `Scoring failed: ${(err as Error).message}`;
  }
}

function onRuleClick(rule: RuleResult): void {
  if (activeRuleId === rule.id) {
    activeRuleId = null;
    editor.clearHighlight();
  } else {
    activeRuleId = rule.id;
    editor.highlightRule(idsForRule(rule.id));
  }
  if (lastReport) {
    renderReport(document.getElementById('report-body')!, lastReport, activeRuleId, onRuleClick, corpus);
  }
}

/** Maps a rule's applies_to selector to the geometry ids it targets. */
function idsForRule(ruleId: string): Set<string> {
  const spec = corpus.rules.find((r) => r.id === ruleId) ??
    corpus.rules.find((r) => r.subchecks.some((s) => s.id === ruleId));
  const ids = new Set<string>();
  if (!spec) return ids;
  const floor = store.floor;
  // Whole-plan rules (rectangularity, corner cuts, mandala…) point at the
  // footprint outline when one is traced.
  if (spec.appliesTo === 'all_plans' && floor.footprint) ids.add('__footprint__');
  const roomsMatch = /^rooms\[([^\]]+)\]$/.exec(spec.appliesTo);
  if (roomsMatch) {
    const labels = roomsMatch[1]!.split(',').map((s) => s.trim());
    for (const room of floor.rooms) if (labels.includes(room.label)) ids.add(room.id);
  }
  const featMatch = /^features\[([^\]]+)\]$/.exec(spec.appliesTo);
  if (featMatch) {
    const kinds = featMatch[1]!.split(',').map((s) => s.trim());
    for (const f of floor.fixtures) {
      if (kinds.includes('main_entrance') && f.kind === 'door' && f.mainEntrance) ids.add(f.id);
      if (kinds.includes('staircase') && f.kind === 'staircase') ids.add(f.id);
      if (kinds.includes('water_source') && f.kind === 'water_source') ids.add(f.id);
    }
    for (const item of floor.furniture) {
      if (kinds.includes('bed') && item.kind === 'bed') ids.add(item.id);
      if ((kinds.includes('safe') || kinds.includes('treasury')) && item.kind === 'safe') ids.add(item.id);
    }
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Inspector
// ---------------------------------------------------------------------------

function renderInspector(): void {
  const body = document.getElementById('inspector-body')!;
  const sel = editor.selection;
  body.replaceChildren();
  if (!sel) {
    body.innerHTML = '<em>Nothing selected.</em>';
    return;
  }
  const floor = store.floor;
  const heading = document.createElement('div');
  heading.innerHTML = `<strong>${sel.id}</strong> <small>(${sel.kind})</small>`;
  body.append(heading);

  if (sel.kind === 'footprint') {
    const note = document.createElement('div');
    note.innerHTML = '<small>Outer boundary — used by rectangularity and corner-cut rules. ' +
      'Tab cycles vertices; Backspace deletes it (rooms fall back to their convex hull).</small>';
    body.append(note);
    (floor.footprint ?? []).forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'vertex-row' + (i === editor.activeVertex ? ' active' : '');
      const xi = numInput(v.x, (x) => { editor.activeVertex = i; editor.setVertex(x, v.y); });
      const yi = numInput(v.y, (y) => { editor.activeVertex = i; editor.setVertex(v.x, y); });
      const tag = document.createElement('span');
      tag.textContent = `v${i}`;
      tag.style.cursor = 'pointer';
      tag.addEventListener('click', () => { editor.activeVertex = i; editor.render(); renderInspector(); });
      row.append(tag, xi, yi);
      body.append(row);
    });
    return;
  }

  if (sel.kind === 'room') {
    const room = floor.rooms.find((r) => r.id === sel.id);
    if (!room) return;
    const labelBtn = document.createElement('button');
    labelBtn.textContent = `label: ${room.label}${room.labelText ? ` (${room.labelText})` : ''} — press L`;
    labelBtn.addEventListener('click', () => openLabelPicker(room.id));
    body.append(labelBtn);
    room.polygon.forEach((v, i) => {
      const row = document.createElement('div');
      row.className = 'vertex-row' + (i === editor.activeVertex ? ' active' : '');
      const xi = numInput(v.x, (x) => { editor.activeVertex = i; editor.setVertex(x, v.y); });
      const yi = numInput(v.y, (y) => { editor.activeVertex = i; editor.setVertex(v.x, y); });
      const tag = document.createElement('span');
      tag.textContent = `v${i}`;
      tag.style.cursor = 'pointer';
      tag.addEventListener('click', () => { editor.activeVertex = i; editor.render(); renderInspector(); });
      row.append(tag, xi, yi);
      body.append(row);
    });
  } else if (sel.kind === 'fixture') {
    const fixture = floor.fixtures.find((f) => f.id === sel.id);
    if (!fixture) return;
    if (fixture.kind === 'door') {
      const swingLabel = document.createElement('label');
      swingLabel.textContent = 'swing: ';
      const swingSelect = document.createElement('select');
      const options: Array<[string, string]> = [
        ['none', 'not shown'],
        ['a-left', 'hinge at A, opens left'],
        ['a-right', 'hinge at A, opens right'],
        ['b-left', 'hinge at B, opens left'],
        ['b-right', 'hinge at B, opens right'],
      ];
      for (const [value, text] of options) {
        const o = document.createElement('option');
        o.value = value;
        o.textContent = text;
        swingSelect.append(o);
      }
      swingSelect.value = fixture.swing ?? 'none';
      swingSelect.addEventListener('change', () => {
        store.apply((doc) => {
          const fl = doc.floors.find((f) => f.level === store.level) ?? doc.floors[0]!;
          const d = fl.fixtures.find((f) => f.id === sel.id);
          if (d && d.kind === 'door') {
            if (swingSelect.value === 'none') delete d.swing;
            else d.swing = swingSelect.value as NonNullable<typeof d.swing>;
          }
        });
        refresh();
      });
      swingLabel.append(swingSelect);
      const swingNote = document.createElement('div');
      swingNote.innerHTML = '<small>. cycles swing — display only, not scored (no rule in the corpus covers swing).</small>';
      body.append(swingLabel, swingNote);

      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = fixture.mainEntrance === true;
      cb.addEventListener('change', () => {
        store.apply((doc) => {
          const fl = doc.floors.find((f) => f.level === store.level) ?? doc.floors[0]!;
          for (const f of fl.fixtures) {
            if (f.kind === 'door') {
              if (f.id === sel.id && cb.checked) f.mainEntrance = true;
              else delete f.mainEntrance;
            }
          }
        });
        refresh();
      });
      label.append(cb, ' main entrance');
      body.append(label);
    } else if (fixture.kind === 'staircase') {
      const label = document.createElement('label');
      label.textContent = 'ascent rotation: ';
      const select = document.createElement('select');
      for (const opt of ['unspecified', 'clockwise', 'counterclockwise']) {
        const o = document.createElement('option');
        o.value = opt;
        o.textContent = opt;
        select.append(o);
      }
      select.value = fixture.rotation ?? 'unspecified';
      select.addEventListener('change', () => {
        store.apply((doc) => {
          const fl = doc.floors.find((f) => f.level === store.level) ?? doc.floors[0]!;
          const st = fl.fixtures.find((f) => f.id === sel.id);
          if (st && st.kind === 'staircase') {
            if (select.value === 'unspecified') delete st.rotation;
            else st.rotation = select.value as 'clockwise' | 'counterclockwise';
          }
        });
        refresh();
      });
      label.append(select);
      body.append(label);
    }
  } else {
    const item = floor.furniture.find((f) => f.id === sel.id);
    if (!item) return;
    if (item.kind === 'bed') {
      const label = document.createElement('label');
      label.textContent = `head direction: ${item.headDirectionDeg}° (. rotates 90°)`;
      body.append(label);
    }
    const note = document.createElement('div');
    note.innerHTML = '<small>Furniture is an optional layer — plans score fine without it.</small>';
    body.append(note);
  }
}

function numInput(value: number, onCommit: (v: number) => void): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.value = String(value);
  input.addEventListener('change', () => {
    const v = Number(input.value);
    if (Number.isFinite(v)) onCommit(v);
  });
  return input;
}

// ---------------------------------------------------------------------------
// Label picker (L)
// ---------------------------------------------------------------------------

const picker = document.getElementById('label-picker')!;
const pickerInput = document.getElementById('label-filter') as HTMLInputElement;
const pickerList = document.getElementById('label-list')!;
let pickerRoomId: string | null = null;
let pickerIndex = 0;

function openLabelPicker(roomId: string): void {
  pickerRoomId = roomId;
  pickerInput.value = '';
  pickerIndex = 0;
  picker.hidden = false;
  renderPickerList();
  pickerInput.focus();
}

function closeLabelPicker(): void {
  picker.hidden = true;
  pickerRoomId = null;
  svg.focus();
}

function pickerCandidates(): string[] {
  const filter = pickerInput.value.trim().toLowerCase();
  const matches = ROOM_LABELS.filter((l) => l.includes(filter));
  if (filter && !matches.includes(filter as RoomLabel)) {
    return [...matches, `other: "${pickerInput.value.trim()}"`];
  }
  return [...matches];
}

function renderPickerList(): void {
  const candidates = pickerCandidates();
  pickerIndex = Math.max(0, Math.min(pickerIndex, candidates.length - 1));
  pickerList.replaceChildren();
  candidates.forEach((c, i) => {
    const li = document.createElement('li');
    li.textContent = c;
    if (i === pickerIndex) li.className = 'active';
    li.addEventListener('click', () => { pickerIndex = i; commitPicker(); });
    pickerList.append(li);
  });
}

function commitPicker(): void {
  const candidates = pickerCandidates();
  const choice = candidates[pickerIndex];
  if (!choice || !pickerRoomId) { closeLabelPicker(); return; }
  if (choice.startsWith('other: ')) {
    editor.setRoomLabel(pickerRoomId, 'other', pickerInput.value.trim());
  } else {
    editor.setRoomLabel(pickerRoomId, choice as RoomLabel);
  }
  closeLabelPicker();
  refresh();
}

pickerInput.addEventListener('input', () => { pickerIndex = 0; renderPickerList(); });
pickerInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { pickerIndex++; renderPickerList(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { pickerIndex--; renderPickerList(); e.preventDefault(); }
  else if (e.key === 'Enter') { commitPicker(); e.preventDefault(); }
  else if (e.key === 'Escape') { closeLabelPicker(); e.preventDefault(); }
  e.stopPropagation();
});

// ---------------------------------------------------------------------------
// Toolbar + top bar wiring
// ---------------------------------------------------------------------------

function setTool(tool: Tool): void {
  editor.setTool(tool);
  updateToolUI();
}

function updateToolUI(): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-tool]')) {
    btn.classList.toggle('active', btn.dataset['tool'] === editor.tool);
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-ftool]')) {
    btn.classList.toggle('active', btn.dataset['ftool'] === editor.tool);
  }
  document.getElementById('btn-furniture')!.classList.toggle('active', editor.furnitureMode);
  document.getElementById('btn-grid')!.classList.toggle('active', editor.showGrid);
  document.getElementById('status-tool')!.textContent =
    (northMode ? 'set north — arrows rotate · ' : '') + editor.tool +
    (editor.furnitureMode ? ' (furniture mode)' : '') +
    (editor.mainEntranceNext ? ' [main entrance]' : '');
  const hiddenNote = editor.hiddenIds.size > 0
    ? ` · ${editor.hiddenIds.size} hidden (Shift+, unhides — hidden items still score)`
    : '';
  document.getElementById('status-snap')!.textContent =
    `snap: ${editor.snapDescription()}${hiddenNote}`;
  document.getElementById('btn-xray')?.classList.toggle('active', editor.xray);
  const scale = store.doc.scale;
  document.getElementById('scale-indicator')!.textContent =
    scale.mode === 'calibrated'
      ? `1 unit = ${scale.unitsPerPlanUnit} ${scale.unit}`
      : 'not to scale';
  document.getElementById('north-indicator')!.textContent = `north ${store.doc.north.angleDeg}°`;
  document.getElementById('north-needle')!.setAttribute('transform', `rotate(${store.doc.north.angleDeg})`);
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-tool]')) {
  btn.addEventListener('click', () => setTool(btn.dataset['tool'] as Tool));
}
for (const btn of document.querySelectorAll<HTMLButtonElement>('#toolbar [data-ftool]')) {
  btn.addEventListener('click', () => {
    editor.furnitureMode = true;
    document.getElementById('furniture-tools')!.hidden = false;
    setTool(btn.dataset['ftool'] as Tool);
  });
}

function toggleFurnitureMode(): void {
  editor.furnitureMode = !editor.furnitureMode;
  document.getElementById('furniture-tools')!.hidden = !editor.furnitureMode;
  setTool(editor.furnitureMode ? 'bed' : 'select');
}
document.getElementById('btn-furniture')!.addEventListener('click', toggleFurnitureMode);
document.getElementById('btn-grid')!.addEventListener('click', () => { editor.toggleGrid(); updateToolUI(); });
document.getElementById('btn-snap')!.addEventListener('click', () => { editor.cycleSnap(); updateToolUI(); });
document.getElementById('btn-help')!.addEventListener('click', () => help.toggle());
document.getElementById('btn-xray')!.addEventListener('click', () => { editor.toggleXray(); updateToolUI(); });

document.getElementById('btn-new')!.addEventListener('click', () => {
  if (store.floor.rooms.length > 0 && !window.confirm('Start a new plan? The current plan stays in browser autosave.')) return;
  store.replace(newDocument());
  refresh();
});

document.getElementById('btn-export')!.addEventListener('click', exportPlan);
function exportPlan(): void {
  try {
    const title = store.doc.meta.title?.replace(/[^\w-]+/g, '-') ?? 'plan';
    downloadJSON(`${title}.plancore.json`, store.exportJSON());
  } catch (err) {
    window.alert((err as Error).message);
  }
}

// Sample plans (fixtures shipped with the site) — one-click demo content.
const sampleSelect = document.getElementById('sample-select') as HTMLSelectElement;
sampleSelect.addEventListener('change', () => {
  const name = sampleSelect.value;
  sampleSelect.value = '';
  if (name) void loadSample(name);
});

async function loadSample(name: string): Promise<void> {
  if (store.floor.rooms.length > 0 &&
      !window.confirm('Load the sample plan? The current plan stays in browser autosave.')) {
    return;
  }
  try {
    const response = await fetch(`./samples/${name}.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    store.replace(importDocument(await response.text()));
    editor.selection = null;
    editor.activeVertex = -1;
    editor.fitContent();
    refresh();
    svg.focus();
  } catch (err) {
    window.alert(`Could not load the sample: ${(err as Error).message}`);
  }
}

const fileImport = document.getElementById('file-import') as HTMLInputElement;
document.getElementById('btn-import')!.addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', async () => {
  const file = fileImport.files?.[0];
  if (!file) return;
  try {
    store.replace(importDocument(await file.text()));
    editor.fitContent();
    refresh();
  } catch (err) {
    window.alert(`Import failed:\n${(err as Error).message}`);
  } finally {
    fileImport.value = '';
  }
});

// ---------------------------------------------------------------------------
// Background import: images directly; PDFs rendered to images locally via a
// lazily-loaded pdf.js (never loaded unless a PDF is actually opened).
// ---------------------------------------------------------------------------

interface PdfViewport { width: number; height: number }
interface PdfPage {
  getViewport(options: { scale: number }): PdfViewport;
  render(options: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }): { promise: Promise<void> };
}
interface PdfDocument { numPages: number; getPage(n: number): Promise<PdfPage> }
interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(source: { data: ArrayBuffer; isEvalSupported: boolean }): { promise: Promise<PdfDocument> };
}

let pdfjsModule: PdfJsModule | null = null;
let currentPdf: PdfDocument | null = null;
const bgPage = document.getElementById('bg-page') as HTMLSelectElement;
const btnBgAll = document.getElementById('btn-bg-all') as HTMLButtonElement;

async function loadPdfJs(): Promise<PdfJsModule> {
  if (pdfjsModule) return pdfjsModule;
  // Variable specifier: resolved in the browser against the vendored copy,
  // invisible to the TypeScript module graph.
  const specifier = '../vendor/pdfjs/pdf.mjs';
  pdfjsModule = (await import(specifier)) as PdfJsModule;
  pdfjsModule.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.mjs';
  return pdfjsModule;
}

async function renderPdfPage(pageNumber: number): Promise<void> {
  if (!currentPdf) return;
  const page = await currentPdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  // Render at up to ~2400px on the long edge — crisp enough to trace.
  const scale = Math.min(4, Math.max(1, 2400 / Math.max(base.width, base.height)));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d')!;
  await page.render({ canvasContext: context, viewport }).promise;
  const img = new Image();
  img.onload = () => {
    editor.setBackgroundImage(img);
    updateBackgroundUI();
  };
  img.src = canvas.toDataURL('image/png');
}

async function openPdf(file: File): Promise<void> {
  try {
    const pdfjs = await loadPdfJs();
    const data = await file.arrayBuffer();
    // isEvalSupported:false — tracing needs no PDF scripting/font eval;
    // hardens against the CVE-2024-4367 class regardless of library version.
    currentPdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
    bgPage.replaceChildren();
    for (let n = 1; n <= currentPdf.numPages; n++) {
      const option = document.createElement('option');
      option.value = String(n);
      option.textContent = `page ${n}/${currentPdf.numPages}`;
      bgPage.append(option);
    }
    bgPage.hidden = currentPdf.numPages <= 1;
    await renderPdfPage(1);
  } catch (err) {
    window.alert(
      `Could not render the PDF: ${(err as Error).message}\n` +
      'As a fallback, export the page as PNG/JPEG and load that instead.',
    );
  }
}

function updateBackgroundUI(): void {
  btnBgAll.hidden = !editor.background.image || store.doc.floors.length <= 1;
  (document.getElementById('bg-opacity') as HTMLInputElement).value =
    String(Math.round(editor.background.opacity * 100));
}

const fileBg = document.getElementById('file-bg') as HTMLInputElement;
document.getElementById('btn-bg')!.addEventListener('click', () => fileBg.click());
fileBg.addEventListener('change', () => {
  const file = fileBg.files?.[0];
  if (!file) return;
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    void openPdf(file);
  } else {
    currentPdf = null;
    bgPage.hidden = true;
    const img = new Image();
    img.onload = () => {
      editor.setBackgroundImage(img);
      updateBackgroundUI();
    };
    img.src = URL.createObjectURL(file);
  }
  fileBg.value = '';
});

bgPage.addEventListener('change', () => {
  // Re-render the chosen page onto the CURRENT floor — one PDF upload can
  // back any number of floors, one page each.
  void renderPdfPage(Number(bgPage.value));
});

btnBgAll.addEventListener('click', () => {
  editor.applyBackgroundToAllFloors();
  window.alert(
    'Background applied to all floors. On each floor, Alt+drag / Alt+wheel to align its part of the drawing.',
  );
});

document.getElementById('btn-bg-toggle')!.addEventListener('click', () => editor.toggleBackground());
(document.getElementById('bg-opacity') as HTMLInputElement).addEventListener('input', (e) => {
  editor.background.opacity = Number((e.target as HTMLInputElement).value) / 100;
  editor.render();
});

// ---------------------------------------------------------------------------
// Floors
// ---------------------------------------------------------------------------

const floorSelect = document.getElementById('floor-select') as HTMLSelectElement;

function renderFloorSelect(): void {
  floorSelect.replaceChildren();
  for (const floor of [...store.doc.floors].sort((a, b) => a.level - b.level)) {
    const option = document.createElement('option');
    option.value = String(floor.level);
    option.textContent = `floor ${floor.level}${floor.rooms.length === 0 ? ' (empty)' : ''}`;
    floorSelect.append(option);
  }
  floorSelect.value = String(store.level);
}

floorSelect.addEventListener('change', () => {
  store.setLevel(Number(floorSelect.value));
  editor.selection = null;
  editor.activeVertex = -1;
  refresh();
});

document.getElementById('btn-floor-add')!.addEventListener('click', () => {
  store.addFloor();
  editor.selection = null;
  refresh();
});

document.getElementById('btn-floor-del')!.addEventListener('click', () => {
  if (store.doc.floors.length <= 1) {
    window.alert('A plan needs at least one floor.');
    return;
  }
  if (!window.confirm(`Delete floor ${store.level} and everything on it?`)) return;
  store.deleteFloor();
  editor.selection = null;
  refresh();
});

function stepFloor(direction: 1 | -1): void {
  const levels = [...store.doc.floors].map((f) => f.level).sort((a, b) => a - b);
  const index = levels.indexOf(store.level);
  const next = levels[index + direction];
  if (next !== undefined) {
    store.setLevel(next);
    editor.selection = null;
    refresh();
  }
}

document.getElementById('btn-calibrate')!.addEventListener('click', () => {
  setTool('calibrate');
  window.alert('Click the two ends of a segment whose real-world length you know.');
});
editor.onCalibrate = (planUnits) => {
  const answer = window.prompt('Real length of the segment (e.g. "3.5 m", "12 ft"):');
  if (!answer) return;
  const match = /^([\d.]+)\s*(mm|cm|m|in|ft)$/.exec(answer.trim());
  if (!match || planUnits <= 0) {
    window.alert('Could not parse — use e.g. "3.5 m" (units: mm, cm, m, in, ft).');
    return;
  }
  const unit = match[2] as 'mm' | 'cm' | 'm' | 'in' | 'ft';
  store.apply((doc) => {
    doc.scale = { mode: 'calibrated', unitsPerPlanUnit: Number(match[1]) / planUnits, unit };
  });
  refresh();
};

// ---------------------------------------------------------------------------
// Keyboard dispatcher (the published map — see help overlay)
// ---------------------------------------------------------------------------

window.addEventListener('keydown', (e) => {
  const active = document.activeElement;
  const typing = active instanceof HTMLInputElement || active instanceof HTMLSelectElement || active instanceof HTMLTextAreaElement;
  if (typing) return;
  if (help.isOpen() && e.key !== 'Escape' && e.key !== '?') return;

  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) store.redo(); else store.undo();
    refresh();
    return;
  }
  if (mod && e.key.toLowerCase() === 's') {
    e.preventDefault();
    exportPlan();
    return;
  }
  if (mod) return;

  if (northMode && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    const step = e.shiftKey ? 15 : 1;
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1;
    store.apply((doc) => {
      doc.north.angleDeg = ((doc.north.angleDeg + dir * step) % 360 + 360) % 360;
    });
    refresh();
    return;
  }

  switch (e.key) {
    case '?':
      help.toggle();
      break;
    case 'Escape':
      if (help.isOpen()) { help.toggle(); break; }
      if (!picker.hidden) { closeLabelPicker(); break; }
      if (northMode) { northMode = false; updateToolUI(); break; }
      activeRuleId = null;
      editor.cancel();
      break;
    case 'Enter':
      editor.commitPolygon();
      refresh();
      break;
    case 'Backspace':
    case 'Delete':
      // While drawing, Backspace un-places the last point instead of
      // deleting the selection — a misplaced vertex never costs the draft.
      if (!editor.popDraftVertex()) editor.deleteSelection();
      break;
    case 'PageUp':
      e.preventDefault();
      stepFloor(1);
      break;
    case 'PageDown':
      e.preventDefault();
      stepFloor(-1);
      break;
    case 'Tab':
      if (editor.selection?.kind === 'room') {
        e.preventDefault();
        editor.cycleVertex();
        renderInspector();
      }
      break;
    case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
      e.preventDefault();
      const dxSign = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const dySign = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (editor.selection && !editor.hasDraft()) {
        const step = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
        editor.nudgeSelection(dxSign * step, dySign * step);
      } else {
        // Keyboard panning: with nothing selected, arrows move the view.
        const fraction = e.shiftKey ? 0.25 : 0.08;
        editor.panByFraction(dxSign * fraction, dySign * fraction);
      }
      break;
    }
    default: {
      const k = e.key.toLowerCase();
      if (k === 'r' && !editor.furnitureMode) setTool('rect');
      else if (k === 'p') setTool(e.shiftKey ? 'footprint' : 'poly');
      else if (k === 'v') setTool('select');
      else if (k === 'h') setTool('pan');
      else if (k === 'x') setTool('split');
      else if (k === 'd') {
        editor.mainEntranceNext = e.shiftKey || e.key === 'D';
        setTool('door');
      } else if (k === 'w') setTool('window');
      else if (k === 'a') setTool('opening');
      else if (k === 't') setTool('stairs');
      else if (k === 'o') setTool('column');
      else if (k === 'u') setTool('water');
      else if (k === 'f') toggleFurnitureMode();
      else if (k === 'e') { editor.toggleXray(); updateToolUI(); }
      else if (e.key === ',') editor.hideSelected();
      else if (e.key === '<') editor.unhideAll();
      else if (e.key === '.') editor.cycleOrientation();
      else if (e.key === '+' || e.key === '=') editor.zoomBy(0.8);
      else if (e.key === '-' || e.key === '_') editor.zoomBy(1.25);
      else if (k === 'l') {
        if (editor.selection?.kind === 'room') openLabelPicker(editor.selection.id);
      } else if (k === 'n') {
        northMode = !northMode;
        updateToolUI();
      } else if (k === 'y') {
        setSystem(corpus.system === 'vastu' ? 'fengshui' : 'vastu');
      } else if (k === 's') { editor.cycleSnap(); updateToolUI(); }
      else if (k === 'g') { editor.toggleGrid(); updateToolUI(); }
      else if (k === 'b') editor.toggleBackground();
      else if (e.key === '[') editor.adjustBackgroundOpacity(-0.1);
      else if (e.key === ']') editor.adjustBackgroundOpacity(0.1);
      else if (/^[1-9]$/.test(e.key)) {
        const n = Number(e.key);
        if (editor.furnitureMode && n <= 3) {
          setTool((['bed', 'safe', 'storage_heavy'] as Tool[])[n - 1]!);
        } else if (editor.selection?.kind === 'room') {
          editor.setRoomLabel(editor.selection.id, QUICK_LABELS[n - 1]!);
          refresh();
        }
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Refresh loop
// ---------------------------------------------------------------------------

function refresh(): void {
  editor.render();
  renderInspector();
  updateToolUI();
  updateBackgroundUI();
  renderFloorSelect();
  updateSystemUI();
  scheduleReport();
}

store.subscribe(() => {
  renderInspector();
  updateToolUI();
  renderFloorSelect();
  updateSystemUI();
  scheduleReport();
});
editor.onChange = () => {
  renderInspector();
  updateToolUI();
  scheduleReport();
};
editor.onLiveChange = scheduleLiveScore;
editor.onViewChange = () => updateToolUI();
editor.onRoomCreated = (id) => openLabelPicker(id);

editor.fitContent();
refresh();
svg.focus();
