import { ShortcutBinding } from './types';

const STORAGE_KEY = 'vecta_custom_shortcuts_v1';

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  // Tools
  { id: 'tool.select', label: 'Move', category: 'Tool', keys: 'v', defaultKeys: 'v' },
  { id: 'tool.lasso', label: 'Lasso Select', category: 'Tool', keys: 'q', defaultKeys: 'q' },
  { id: 'tool.frame', label: 'Frame', category: 'Tool', keys: 'f', defaultKeys: 'f' },
  { id: 'tool.rect', label: 'Rectangle', category: 'Tool', keys: 'r', defaultKeys: 'r' },
  { id: 'tool.ellipse', label: 'Ellipse', category: 'Tool', keys: 'o', defaultKeys: 'o' },
  { id: 'tool.line', label: 'Line', category: 'Tool', keys: 'l', defaultKeys: 'l' },
  { id: 'tool.arrow', label: 'Arrow', category: 'Tool', keys: 'a', defaultKeys: 'a' },
  { id: 'tool.pen', label: 'Pen', category: 'Tool', keys: 'p', defaultKeys: 'p' },
  { id: 'tool.pencil', label: 'Pencil', category: 'Tool', keys: 'n', defaultKeys: 'n' },
  { id: 'tool.text', label: 'Text', category: 'Tool', keys: 't', defaultKeys: 't' },
  { id: 'tool.brush', label: 'Brush', category: 'Tool', keys: 'b', defaultKeys: 'b' },
  { id: 'tool.eraser', label: 'Eraser', category: 'Tool', keys: 'e', defaultKeys: 'e' },
  { id: 'tool.eyedropper', label: 'Eyedropper', category: 'Tool', keys: 'i', defaultKeys: 'i' },
  { id: 'tool.measure', label: 'Measure', category: 'Tool', keys: 'm', defaultKeys: 'm' },
  { id: 'tool.hand', label: 'Hand', category: 'Tool', keys: 'h', defaultKeys: 'h' },
  { id: 'tool.zoom', label: 'Zoom', category: 'Tool', keys: 'z', defaultKeys: 'z' },
  { id: 'tool.comment', label: 'Comment', category: 'Tool', keys: 'c', defaultKeys: 'c' },
  // Edit
  { id: 'edit.undo', label: 'Undo', category: 'Edit', keys: 'mod+z', defaultKeys: 'mod+z' },
  { id: 'edit.redo', label: 'Redo', category: 'Edit', keys: 'mod+shift+z', defaultKeys: 'mod+shift+z' },
  { id: 'edit.duplicate', label: 'Duplicate', category: 'Edit', keys: 'mod+d', defaultKeys: 'mod+d' },
  { id: 'edit.selectAll', label: 'Select All', category: 'Edit', keys: 'mod+a', defaultKeys: 'mod+a' },
  { id: 'edit.copy', label: 'Copy', category: 'Edit', keys: 'mod+c', defaultKeys: 'mod+c' },
  { id: 'edit.paste', label: 'Paste', category: 'Edit', keys: 'mod+v', defaultKeys: 'mod+v' },
  { id: 'edit.copyStyle', label: 'Copy Style', category: 'Edit', keys: 'mod+alt+c', defaultKeys: 'mod+alt+c' },
  { id: 'edit.pasteStyle', label: 'Paste Style', category: 'Edit', keys: 'mod+alt+v', defaultKeys: 'mod+alt+v' },
  { id: 'edit.findReplace', label: 'Find & Replace', category: 'Edit', keys: 'mod+f', defaultKeys: 'mod+f' },
  { id: 'edit.delete', label: 'Delete', category: 'Edit', keys: 'backspace', defaultKeys: 'backspace' },
  // Arrange
  { id: 'arrange.group', label: 'Group', category: 'Arrange', keys: 'mod+g', defaultKeys: 'mod+g' },
  { id: 'arrange.ungroup', label: 'Ungroup', category: 'Arrange', keys: 'mod+shift+g', defaultKeys: 'mod+shift+g' },
  { id: 'arrange.component', label: 'Create Component', category: 'Arrange', keys: 'mod+alt+k', defaultKeys: 'mod+alt+k' },
  { id: 'arrange.autoLayout', label: 'Toggle Auto Layout', category: 'Arrange', keys: 'shift+a', defaultKeys: 'shift+a' },
  { id: 'arrange.bringFront', label: 'Bring to Front', category: 'Arrange', keys: ']', defaultKeys: ']' },
  { id: 'arrange.sendBack', label: 'Send to Back', category: 'Arrange', keys: '[', defaultKeys: '[' },
  { id: 'arrange.flipH', label: 'Flip Horizontal', category: 'Arrange', keys: 'shift+h', defaultKeys: 'shift+h' },
  { id: 'arrange.flipV', label: 'Flip Vertical', category: 'Arrange', keys: 'shift+v', defaultKeys: 'shift+v' },
  // View
  { id: 'view.fitAll', label: 'Zoom to Fit', category: 'View', keys: 'shift+1', defaultKeys: 'shift+1' },
  { id: 'view.fitSelection', label: 'Zoom to Selection', category: 'View', keys: 'shift+2', defaultKeys: 'shift+2' },
  { id: 'view.zoom100', label: 'Zoom 100%', category: 'View', keys: 'mod+0', defaultKeys: 'mod+0' },
  { id: 'view.zoomIn', label: 'Zoom In', category: 'View', keys: 'mod+=', defaultKeys: 'mod+=' },
  { id: 'view.zoomOut', label: 'Zoom Out', category: 'View', keys: 'mod+-', defaultKeys: 'mod+-' },
  { id: 'view.toggleRulers', label: 'Toggle Rulers', category: 'View', keys: 'shift+r', defaultKeys: 'shift+r' },
  { id: 'view.toggleMinimap', label: 'Toggle Minimap', category: 'View', keys: 'shift+m', defaultKeys: 'shift+m' },
  { id: 'view.toggleUI', label: 'Toggle Panels', category: 'View', keys: 'mod+\\', defaultKeys: 'mod+\\' },
  { id: 'view.commandPalette', label: 'Command Palette', category: 'View', keys: 'mod+/', defaultKeys: 'mod+/' },
  // File
  { id: 'file.saveJson', label: 'Save JSON', category: 'File', keys: 'mod+s', defaultKeys: 'mod+s' },
  { id: 'file.export', label: 'Export', category: 'File', keys: 'mod+shift+e', defaultKeys: 'mod+shift+e' },
];

export function loadShortcuts(): ShortcutBinding[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SHORTCUTS.map((s) => ({ ...s }));
    const saved = JSON.parse(raw) as Record<string, string>;
    return DEFAULT_SHORTCUTS.map((s) => ({
      ...s,
      keys: typeof saved[s.id] === 'string' && saved[s.id].length > 0 ? saved[s.id] : s.defaultKeys,
    }));
  } catch {
    return DEFAULT_SHORTCUTS.map((s) => ({ ...s }));
  }
}

export function saveShortcuts(bindings: ShortcutBinding[]): void {
  try {
    const map: Record<string, string> = {};
    for (const b of bindings) {
      map[b.id] = b.keys;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function eventToShortcutString(e: KeyboardEvent): string | null {
  const key = normalizeKey(e);
  if (!key) return null;
  const parts: string[] = [];
  if (e.metaKey || e.ctrlKey) parts.push('mod');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey && !isShiftedSymbol(key)) parts.push('shift');
  parts.push(key);
  return parts.join('+');
}

function isShiftedSymbol(k: string): boolean {
  return k === '+' || k === '?' || k === '!' || k === '@' || k === '#' || k === '$';
}

function normalizeKey(e: KeyboardEvent): string | null {
  const k = e.key;
  if (k === 'Control' || k === 'Meta' || k === 'Shift' || k === 'Alt') return null;
  if (e.code.startsWith('Digit')) return e.code.slice(5);
  if (e.code.startsWith('Key')) return e.code.slice(3).toLowerCase();
  if (k === 'Backspace' || k === 'Delete') return 'backspace';
  if (k === 'Escape') return 'escape';
  if (k === 'Enter') return 'enter';
  if (k === ' ') return 'space';
  if (k === '+' || e.code === 'Equal') return '=';
  if (k === '_' || e.code === 'Minus') return '-';
  if (e.code === 'Backslash') return '\\';
  if (e.code === 'Slash') return '/';
  if (e.code === 'BracketLeft') return '[';
  if (e.code === 'BracketRight') return ']';
  return k.toLowerCase();
}

export function formatShortcutDisplay(keys: string): string {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform);
  return keys
    .split('+')
    .map((part) => {
      if (part === 'mod') return isMac ? '⌘' : 'Ctrl';
      if (part === 'shift') return isMac ? '⇧' : 'Shift';
      if (part === 'alt') return isMac ? '⌥' : 'Alt';
      if (part === 'backspace') return 'Del';
      if (part === '\\') return '\\';
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join(isMac ? '' : '+');
}

export function findShortcutAction(
  e: KeyboardEvent,
  bindings: ShortcutBinding[]
): string | null {
  const combo = eventToShortcutString(e);
  if (!combo) return null;
  const match = bindings.find((b) => b.keys === combo);
  return match ? match.id : null;
}
