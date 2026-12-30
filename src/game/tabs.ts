// Two tabs on one game: a tab's writes never go over progress another tab has saved since it last
// read or wrote that save, until the player says which to keep.

import { getActiveSlot, held, KEYS, ofScenario, readRaw, remove, slotKeys, store, writeJSON, writeRaw } from './storage';

/**
 * What this tab last read or wrote under a key of its slot, or of today's vault. When something else is
 * stored there now, another tab has played it since: this one's writes are held back (`ours`) until the player
 * says which progress to keep.
 */
const kept = new Map<string, { ours: string | null; disk: string | null }>();
let keptOf: Storage | null = null;
/** What two tabs may both play: the slot's campaign and quest, today's vault, or a scenario. */
export type Shared = 'slot' | 'daily' | 'scenario';
/** The pack this tab plays. */
let playedPack: string | null = null;
export const playPack = (pack: string) => {
  playedPack = pack;
};
export const sharedKeys = (what: Shared): string[] =>
  what === 'daily' ? [KEYS.daily] : what === 'slot' ? Object.values(slotKeys(getActiveSlot())) : playedPack === null ? [] : [KEYS.scenario + playedPack, KEYS.scenarioQuest + playedPack];
const otherTabListeners = new Set<(what: Shared) => void>();

/** This tab goes on from what is stored under these keys. */
export function goOnFrom(...keys: string[]) {
  const of = store();
  if (keptOf !== of) kept.clear();
  keptOf = of;
  for (const key of keys) {
    const raw = readRaw(key);
    kept.set(key, { ours: raw, disk: raw });
  }
}

/** Nothing is held back any more. */
export const letGo = () => kept.clear();

const playedElsewhere = (key: string): boolean => {
  const k = keptOf === store() ? kept.get(key) : undefined;
  return k !== undefined && readRaw(key) !== k.disk;
};

/** Writes (null: removes) such a key, unless another tab has written it since this one did. */
export function writeShared(key: string, value: unknown): boolean {
  if (held(key)) return true;
  if (playedElsewhere(key)) {
    kept.get(key)!.ours = value === null ? null : JSON.stringify(value);
    otherTabListeners.forEach((f) => f(key === KEYS.daily ? 'daily' : ofScenario(key) ? 'scenario' : 'slot'));
    return false;
  }
  if (value === null) remove(key);
  const stored = value === null || writeJSON(key, value);
  goOnFrom(key);
  return stored;
}

/** `fn` runs when another tab changes the slot this one plays or today's vault, and when a write of this one is held back for it. */
export function onOtherTab(fn: (what: Shared) => void): () => void {
  const on = (e: StorageEvent) => {
    for (const what of ['slot', 'daily', 'scenario'] as const) if (sharedKeys(what).some((key) => (e.key === null || e.key === key) && playedElsewhere(key))) fn(what);
  };
  otherTabListeners.add(fn);
  window.addEventListener('storage', on);
  return () => {
    otherTabListeners.delete(fn);
    window.removeEventListener('storage', on);
  };
}

/** Puts this tab's progress back over the other tab's. */
export function keepOurs(what: Shared = 'slot') {
  for (const key of sharedKeys(what)) {
    if (!playedElsewhere(key)) continue;
    // (no room for it: the other tab's stays, and this one's is still held for the next write to say so)
    if (writeRaw(key, kept.get(key)!.ours)) goOnFrom(key);
  }
}
