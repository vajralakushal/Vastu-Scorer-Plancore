/** The `?` shortcut overlay — publishes the complete keyboard map. */

const SHORTCUTS: Array<[key: string, action: string]> = [
  ['R', 'Rectangle room tool'],
  ['P', 'Polygon room tool'],
  ['Shift+P', 'Footprint (outer boundary) tool — Enter closes'],
  ['X', 'Split room: click two points across a room (open-plan divider — no wall needed)'],
  ['V', 'Select / move tool'],
  ['H', 'Pan / hand tool (Space+drag and middle-drag also pan)'],
  ['+ / −', 'Zoom in / out'],
  ['D', 'Door tool (Shift+D = mark as main entrance)'],
  ['W', 'Window tool'],
  ['A', 'Opening / passage: marks a boundary as wall-less (boundaries are walls otherwise)'],
  ['T', 'Stairs tool'],
  ['O', 'Column tool'],
  ['U', 'Water source tool'],
  ['F', 'Toggle furniture mode (optional layer)'],
  ['1 / 2 / 3', 'In furniture mode: bed / safe / heavy storage'],
  ['.', 'Cycle orientation of selection: bed head 90°, door swing, stairs rotation'],
  ['E', 'X-ray mode: room fills go transparent (see the background through rooms)'],
  [',', 'Hide selected object for this session (it still scores)'],
  ['Shift+,', 'Unhide everything'],
  ['L', 'Label selected room (type-to-filter, Enter commits)'],
  ['N', 'Set-north mode (arrows rotate 1°, Shift+arrows 15°)'],
  ['S', 'Cycle snapping (grid → ortho → vertex → off). OFF by default — trace freely; grid step adapts to zoom'],
  ['Shift (hold while placing)', 'Lock horizontal/vertical from the previous point (straight walls)'],
  ['(always on)', 'Magnet: points pull onto nearby corners (green marker) and walls (blue) — how shared walls line up exactly'],
  ['Ctrl/Cmd (hold)', 'Invert snapping momentarily: grid-snap while free, free while snapped'],
  ['G', 'Toggle 9×9 pada-grid overlay'],
  ['Y', 'Toggle scoring system (Vastu ↔ Feng Shui) — same plan, both traditions'],
  ['B', 'Toggle background image visibility'],
  ['[ / ]', 'Background opacity down / up'],
  ['Esc', 'Cancel current tool / drawing'],
  ['Enter', 'Close polygon / commit'],
  ['Backspace / Delete', 'Delete selected; while drawing, remove the last placed point'],
  ['Ctrl/Cmd+Z', 'Undo'],
  ['Ctrl/Cmd+Shift+Z', 'Redo'],
  ['Ctrl/Cmd+S', 'Export plan JSON'],
  ['Arrows', 'Nudge selection by 1 unit (Shift = 10, Alt = 0.1); pan the canvas when nothing is selected'],
  ['Tab', 'Cycle vertices of the selected room'],
  ['1–9', 'Quick-assign the 9 most common room labels'],
  ['PageUp / PageDown', 'Switch floor up / down (multi-storey)'],
  ['Alt+drag / Alt+wheel', 'Move / scale background image'],
  ['Scroll / two-finger swipe', 'Pan the canvas (works mid-placement)'],
  ['Pinch or Ctrl/Cmd+scroll', 'Zoom at the cursor'],
  ['Space+drag', 'Pan from inside any tool'],
  ['?', 'This overlay'],
];

export function setupHelp(): { toggle: () => void; isOpen: () => boolean } {
  const overlay = document.getElementById('help-overlay')!;
  const columns = document.getElementById('help-columns')!;
  for (const [key, action] of SHORTCUTS) {
    const row = document.createElement('div');
    const kbd = document.createElement('kbd');
    kbd.textContent = key;
    row.append(kbd, ` ${action}`);
    columns.append(row);
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.hidden = true;
  });
  return {
    toggle: () => { overlay.hidden = !overlay.hidden; },
    isOpen: () => !overlay.hidden,
  };
}
