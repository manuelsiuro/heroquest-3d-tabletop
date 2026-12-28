// Every command of the editor, with its name and its keys. This one table drives the key handler, the
// tool rail's hints, the command palette, the menus and the help: they cannot disagree.

import type { ToolId } from '../core/types';
import type { EdIconName } from './icons';

export interface CommandMeta {
  label: string;
  group: 'Tools' | 'Edit' | 'Selection' | 'Map' | 'View' | 'Scenario';
  /** "mod+shift+z": mod is Ctrl, or Cmd on a Mac. The first one is shown. */
  keys?: readonly string[];
  icon?: EdIconName;
}

const tool = (label: string, key: string | undefined, icon: EdIconName): CommandMeta => ({ label, group: 'Tools', keys: key ? [key] : undefined, icon });
const TOOLS: { [K in ToolId as `tool.${K}`]: CommandMeta } = {
  'tool.select': tool('Select / Move', 'v', 'select'),
  'tool.area': tool('Select Area', 'a', 'area'),
  'tool.paint': tool('Paint Tiles', 'b', 'paint'),
  'tool.line': tool('Line', 'shift+b', 'line'),
  'tool.rect': tool('Rectangle Fill', 'r', 'rect'),
  'tool.shape': tool('Stamp Room Shape', 's', 'shape'),
  'tool.fill': tool('Flood Fill', 'g', 'fill'),
  'tool.corridor': tool('Corridor', 'shift+c', 'corridor'),
  'tool.erase': tool('Erase', 'e', 'erase'),
  'tool.eyedropper': tool('Eyedropper', 'i', 'eyedropper'),
  'tool.door': tool('Door', 'd', 'door'),
  'tool.monster': tool('Monster', 'm', 'monster'),
  'tool.chest': tool('Chest', 'c', 'chest'),
  'tool.trader': tool('Trader', 'h', 'trader'),
  'tool.folk': tool('Villager', 'j', 'folk'),
  'tool.scenery': tool('Outdoor Scenery', 'y', 'scenery'),
  'tool.furniture': tool('Furniture', 'f', 'furniture'),
  'tool.decor': tool('Dungeon Scenery', 'shift+f', 'decor'),
  'tool.trap': tool('Trap', 't', 'trap'),
  'tool.prop': tool('Altar / Shrine', 'p', 'prop'),
  'tool.terrain': tool('Terrain', 'o', 'terrain'),
  'tool.piece': tool('Room Piece', 'w', 'piece'),
  'tool.key': tool('Floor Key', 'k', 'key'),
  'tool.start': tool('Hero Start', undefined, 'start'),
  'tool.exit': tool('Exit Stair', 'x', 'exit'),
  'tool.companion': tool('Companion', 'n', 'companion'),
  'tool.triggerSpawn': tool('Trigger Spawn', 'u', 'trigger'),
  'tool.measure': tool('Measure', 'shift+d', 'measure'),
  'tool.sight': tool('Line of Sight', 'shift+l', 'eye'),
};

const OTHERS = {
  start1: { label: 'Place Hero Start 1', group: 'Tools', keys: ['1'] },
  start2: { label: 'Place Hero Start 2', group: 'Tools', keys: ['2'] },
  start3: { label: 'Place Hero Start 3', group: 'Tools', keys: ['3'] },
  start4: { label: 'Place Hero Start 4', group: 'Tools', keys: ['4'] },
  paintPath: { label: 'Paint a Path', group: 'Tools', keys: [','], icon: 'paint' },
  brushSmaller: { label: 'Smaller Brush', group: 'Tools', keys: ['['] },
  brushLarger: { label: 'Larger Brush', group: 'Tools', keys: [']'] },

  undo: { label: 'Undo', group: 'Edit', keys: ['mod+z'], icon: 'undo' },
  redo: { label: 'Redo', group: 'Edit', keys: ['mod+shift+z', 'mod+y'], icon: 'redo' },
  cut: { label: 'Cut', group: 'Edit', keys: ['mod+x'] },
  copy: { label: 'Copy', group: 'Edit', keys: ['mod+c'], icon: 'copy' },
  paste: { label: 'Paste', group: 'Edit', keys: ['mod+v'] },
  duplicate: { label: 'Duplicate', group: 'Edit', keys: ['mod+d'], icon: 'copy' },
  delete: { label: 'Delete', group: 'Edit', keys: ['delete', 'backspace'], icon: 'trash' },
  rotate: { label: 'Rotate (selection, or what is being placed)', group: 'Edit', keys: ['q'], icon: 'rotate' },
  mirror: { label: 'Mirror (selection, or what is being placed)', group: 'Edit', keys: ['shift+q'], icon: 'mirror' },
  place: { label: 'Put Down What Is Held', group: 'Edit', keys: ['enter'], icon: 'check' },
  replace: { label: 'Replace…', group: 'Edit', keys: ['shift+r'], icon: 'refresh' },
  pieces: { label: 'Ready Pieces…', group: 'Edit', keys: ['shift+p'], icon: 'pieces' },
  savePiece: { label: 'Save Selection as a Piece…', group: 'Edit', icon: 'pieces' },

  cancel: { label: 'Cancel, or Select Nothing', group: 'Selection', keys: ['escape'] },
  selectAll: { label: 'Select Every Object', group: 'Selection', keys: ['mod+a'] },
  selectAlike: { label: 'Select All Alike', group: 'Selection', keys: ['shift+a'] },
  selectRoom: { label: 'Select What Is in the Room', group: 'Selection', keys: ['shift+s'], icon: 'area' },
  nudgeLeft: { label: 'Move West (nothing selected: scroll)', group: 'Selection', keys: ['arrowleft'] },
  nudgeRight: { label: 'Move East', group: 'Selection', keys: ['arrowright'] },
  nudgeUp: { label: 'Move North', group: 'Selection', keys: ['arrowup'] },
  nudgeDown: { label: 'Move South', group: 'Selection', keys: ['arrowdown'] },
  leapLeft: { label: 'Move 5 West', group: 'Selection', keys: ['shift+arrowleft'] },
  leapRight: { label: 'Move 5 East', group: 'Selection', keys: ['shift+arrowright'] },
  leapUp: { label: 'Move 5 North', group: 'Selection', keys: ['shift+arrowup'] },
  leapDown: { label: 'Move 5 South', group: 'Selection', keys: ['shift+arrowdown'] },

  turnMap: { label: 'Rotate the Whole Map', group: 'Map', icon: 'rotate' },
  mirrorMap: { label: 'Mirror the Whole Map', group: 'Map', icon: 'mirror' },
  crop: { label: 'Crop the Map to Its Content', group: 'Map' },
  wallOff: { label: 'Wall Off the Selected Area as a Room', group: 'Map', icon: 'rect' },
  doorsRound: { label: 'Doors to Every Neighbour of the Room', group: 'Map', icon: 'door' },
  clearObjects: { label: 'Clear the Area’s Objects, Keep Its Floor', group: 'Map', icon: 'erase' },

  palette: { label: 'Find Anything…', group: 'View', keys: ['mod+k'], icon: 'search' },
  help: { label: 'Keyboard Help', group: 'View', keys: ['?'], icon: 'help' },
  map: { label: 'Map', group: 'View', keys: ['shift+1'], icon: 'fit' },
  campaign: { label: 'Campaign', group: 'View', keys: ['shift+2'], icon: 'campaign' },
  story: { label: 'Story', group: 'View', keys: ['shift+3'], icon: 'speech' },
  inspector: { label: 'Inspect Tab', group: 'View', keys: ['shift+i'], icon: 'select' },
  outline: { label: 'Outline Tab', group: 'View', keys: ['shift+o'], icon: 'layers' },
  questTab: { label: 'Quest Tab', group: 'View', keys: ['shift+u'], icon: 'edit' },
  eventsTab: { label: 'Events Tab', group: 'View', keys: ['shift+e'], icon: 'trigger' },
  castTab: { label: 'Cast Tab', group: 'View', keys: ['shift+t'], icon: 'cast' },
  scenarioTab: { label: 'Scenario Tab', group: 'View', keys: ['shift+n'], icon: 'template' },
  toolNames: { label: 'Show or Hide the Tools’ Names', group: 'View' },
  fit: { label: 'Fit Map to View', group: 'View', keys: ['0'], icon: 'fit' },
  zoomIn: { label: 'Zoom In', group: 'View', keys: ['+', '='], icon: 'zoomIn' },
  zoomOut: { label: 'Zoom Out', group: 'View', keys: ['-'], icon: 'zoomOut' },
  zoomSelection: { label: 'Zoom to Selection', group: 'View', keys: ['z'], icon: 'zoomIn' },
  cast: { label: 'Show or Hide the Cast Preview', group: 'View', keys: ['l'], icon: 'cast' },
  minimap: { label: 'Show or Hide the Small Map', group: 'View', keys: ['shift+m'] },
  view2d: { label: 'Blueprint Only', group: 'View', keys: ['shift+4'] },
  viewSplit: { label: 'Blueprint and 3D', group: 'View', keys: ['shift+5'] },
  view3d: { label: '3D Only', group: 'View', keys: ['shift+6'] },

  save: { label: 'Save to Library', group: 'Scenario', keys: ['mod+s'], icon: 'library' },
  versions: { label: 'Versions and History…', group: 'Scenario', keys: ['shift+h'], icon: 'history' },
  library: { label: 'Library…', group: 'Scenario', icon: 'library' },
  templates: { label: 'Templates…', group: 'Scenario', icon: 'template' },
  io: { label: 'Import / Export…', group: 'Scenario', icon: 'download' },
  balance: { label: 'Balance Simulation…', group: 'Scenario', icon: 'bot' },
  playtest: { label: 'Playtest', group: 'Scenario', keys: ['mod+enter'], icon: 'play' },
  playFrom: { label: 'Play From…', group: 'Scenario', keys: ['mod+shift+enter'], icon: 'play' },
  talks: { label: 'Story: Conversations…', group: 'Scenario', icon: 'speech' },
  texts: { label: 'Story: All Texts…', group: 'Scenario', icon: 'speech' },
  addChapter: { label: 'Add a Chapter', group: 'Scenario', icon: 'plus' },
  nextChapter: { label: 'Next Chapter', group: 'Scenario', keys: ['pagedown'] },
  previousChapter: { label: 'Previous Chapter', group: 'Scenario', keys: ['pageup'] },
} satisfies Record<string, CommandMeta>;

export type CommandId = keyof typeof TOOLS | keyof typeof OTHERS;
export const COMMANDS: Record<CommandId, CommandMeta> = { ...TOOLS, ...OTHERS };
export const COMMAND_IDS = Object.keys(COMMANDS) as CommandId[];
/** What each command does. False: nothing to do here, and the key keeps its usual meaning. */
export type Actions = Record<CommandId, () => boolean | void>;

/** What the pointer does on the map, for the help. */
export const GESTURES: ReadonlyArray<readonly [string, string]> = [
  ['Click', 'Select; again on the same tile: what lies below'],
  ['Shift+Click', 'Add to the selection, or take out; on a bare floor: its room'],
  ['Shift+Drag', 'Select all objects in a rectangle'],
  ['Drag', 'Move what is selected'],
  ['Drag the map’s edge', 'Make the map larger or smaller on that side'],
  ['Alt+Click', 'Take up the tool that makes what is there'],
  ['Right-click', 'Menu with the Select, Area, Measure and Sight tools; erase with the others'],
  ['Space+Drag, middle button', 'Scroll'],
  ['Wheel', 'Zoom'],
  ['Shift+Click with a held piece', 'Put it down and keep it in hand'],
  ['One finger, held still', 'Menu'],
  ['Two fingers', 'Scroll and zoom'],
];

// ---------------------------------------------------------------- keys

interface KeyPress {
  key: string;
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const BY_KEY = new Map<string, CommandId>(COMMAND_IDS.flatMap((id) => (COMMANDS[id].keys ?? []).map((k): [string, CommandId] => [k, id])));

/**
 * The name of the key pressed. A letter is the one written on the key, so that a French keyboard's Z is
 * undo too; digits go by their place, for that keyboard writes others there.
 */
function keyName(e: KeyPress): { name: string; typed: boolean } {
  if (/^[a-z]$/i.test(e.key)) return { name: e.key.toLowerCase(), typed: false };
  const place = /^(?:Key([A-Z])|Digit(\d)|Numpad(\d))$/.exec(e.code);
  if (/^[?,+=[\]-]$/.test(e.key)) return { name: e.key, typed: true };
  if (place) return { name: (place[1] ?? place[2] ?? place[3]).toLowerCase(), typed: false };
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') return { name: e.code === 'BracketLeft' ? '[' : ']', typed: true };
  return { name: e.key.toLowerCase(), typed: false };
}

/** The command a key press asks for, or null. */
export function commandFor(e: KeyPress): CommandId | null {
  if (e.altKey && !/^[?+=[\]-]$/.test(e.key)) return null;
  const { name, typed } = keyName(e);
  const mod = e.metaKey || e.ctrlKey ? 'mod+' : '';
  // Shift is only a way to type ? or +
  if (e.shiftKey && !typed) return BY_KEY.get(`${mod}shift+${name}`) ?? (mod ? null : BY_KEY.get(name) ?? null);
  return BY_KEY.get(mod + name) ?? null;
}

const SHOWN: Record<string, string> = {
  escape: 'Esc', delete: 'Del', backspace: 'Backspace', enter: 'Enter', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', pageup: 'Page Up', pagedown: 'Page Down', shift: 'Shift',
};
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

/** A key as it is written for the reader: "Ctrl+Shift+Z", or "⌘⇧Z" on a Mac. */
export const keyLabel = (key: string, onMac = mac): string => {
  const parts = key.split('+').filter(Boolean).map((p) => (p === 'mod' ? (onMac ? '⌘' : 'Ctrl') : p === 'shift' && onMac ? '⇧' : (SHOWN[p] ?? p.toUpperCase())));
  return key === '+' ? '+' : parts.join(onMac ? '' : '+');
};

/** The first key of a command as it is shown, or ''. */
export const keyOf = (id: CommandId): string => (id === 'tool.start' ? '1–4' : COMMANDS[id].keys ? keyLabel(COMMANDS[id].keys[0]) : '');
/** "Undo (⌘Z)": what a button says of itself. */
export const titleOf = (id: CommandId): string => (keyOf(id) ? `${COMMANDS[id].label} (${keyOf(id)})` : COMMANDS[id].label);
