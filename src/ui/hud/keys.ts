// The quest's keyboard: every physical key (KeyboardEvent.code) by what it does, in the order
// Help lists them (`help.key.<id>`). The game's key handler, the action bar's key hints and Help
// all read this table, so a key changed here changes everywhere.

export const KEYS = {
  heroes: ['Digit1', 'Digit2', 'Digit3', 'Digit4'],
  roll: ['KeyR'],
  undo: ['KeyZ'],
  attack: ['KeyF'],
  skill: ['KeyQ'],
  guard: ['KeyS'],
  spells: ['KeyC'],
  treasure: ['KeyT'],
  traps: ['KeyP'],
  use: ['KeyE'],
  trade: ['KeyG'],
  talk: ['KeyH'],
  door: ['KeyO'],
  bash: ['KeyX'],
  drink: ['KeyD'],
  belt: ['KeyB'],
  inventory: ['KeyI'],
  map: ['KeyM'],
  log: ['KeyJ'],
  end: ['Space'],
  camera: ['KeyV'],
  pan: ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
  rotate: ['Comma', 'Period'],
  zoom: ['Equal', 'Minus'],
  cancel: ['Escape'],
} as const satisfies Record<string, readonly string[]>;

export type KeyId = keyof typeof KEYS;

/** The key of a one-key command. */
export const keyOf = (id: KeyId): string => KEYS[id][0];
