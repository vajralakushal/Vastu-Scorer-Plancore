/** The `?` shortcut overlay — publishes the complete keyboard map. */

const SHORTCUTS: Array<[key: string, action: string]> = [
  ['R', 'Rectangle room tool'],
  ['P', 'Polygon room tool'],
  ['V', 'Select / move tool'],
  ['D', 'Door tool (Shift+D = mark as main entrance)'],
  ['W', 'Window tool'],
  ['T', 'Stairs tool'],
  ['O', 'Column tool'],
  ['U', 'Water source tool'],
  ['F', 'Toggle furniture mode (optional layer)'],
  ['1 / 2 / 3', 'In furniture mode: bed / safe / heavy storage'],
  ['H', 'Rotate selected bed head direction 90°'],
  ['L', 'Label selected room (type-to-filter, Enter commits)'],
  ['N', 'Set-north mode (arrows rotate 1°, Shift+arrows 15°)'],
  ['S', 'Cycle snapping (grid → ortho → vertex → off)'],
  ['G', 'Toggle 9×9 pada-grid overlay'],
  ['B', 'Toggle background image visibility'],
  ['[ / ]', 'Background opacity down / up'],
  ['Esc', 'Cancel current tool / drawing'],
  ['Enter', 'Close polygon / commit'],
  ['Backspace / Delete', 'Delete selected'],
  ['Ctrl/Cmd+Z', 'Undo'],
  ['Ctrl/Cmd+Shift+Z', 'Redo'],
  ['Ctrl/Cmd+S', 'Export plan JSON'],
  ['Arrows', 'Nudge selection by 1 unit (Shift = 10)'],
  ['Tab', 'Cycle vertices of the selected room'],
  ['1–9', 'Quick-assign the 9 most common room labels'],
  ['PageUp / PageDown', 'Switch floor up / down (multi-storey)'],
  ['Alt+drag / Alt+wheel', 'Move / scale background image'],
  ['Space+drag / wheel', 'Pan / zoom canvas'],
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
