// The only module that touches localStorage. Never throws: storage may be
// missing, full or blocked. What is kept in it: saves.ts; two tabs on one save: tabs.ts.

import type { Settings } from './settings';

/** Every key the game keeps in localStorage starts with this. */
export const PREFIX = 'ashenvaults.';
export const SAVE_SLOTS = 6;
export const KEYS = {
  version: `${PREFIX}saveVersion`,
  settings: `${PREFIX}settings`,
  activeSlot: `${PREFIX}slot`,
  campaign: `${PREFIX}campaign`,
  quest: `${PREFIX}quest`,
  /** How many quests a hero has opened with a word (ui/barks.ts): whose turn it is next. */
  starts: `${PREFIX}starts`,
  /** The company's book (game/book.ts) and today's vault under way: one for all the slots. */
  book: `${PREFIX}book`,
  daily: `${PREFIX}daily`,
  /** Followed by a pack's id: how far its campaign has come, and its chapter under way (src/scenario/run.ts). */
  scenario: `${PREFIX}scenario.`,
  scenarioQuest: `${PREFIX}scenarioQuest.`,
  /** What a host on the home network calls this device (src/ui/lan). */
  lan: `${PREFIX}lan`,
} as const;

const clampSlot = (slot: number) => Math.max(0, Math.min(SAVE_SLOTS - 1, Math.floor(Number.isFinite(slot) ? slot : 0)));

/** Storage keys for one save slot (the first has no number). */
export function slotKeys(slot: number): { campaign: string; quest: string } {
  const s = clampSlot(slot);
  return s === 0
    ? { campaign: KEYS.campaign, quest: KEYS.quest }
    : { campaign: `${PREFIX}slot${s}.campaign`, quest: `${PREFIX}slot${s}.quest` };
}

/** The game's progress (the scenarios' keys aside, one for each pack): what another version's save loses, and what a sandbox never writes. */
export const ALL_PROGRESS_KEYS = [
  KEYS.activeSlot,
  KEYS.book,
  KEYS.daily,
  ...Array.from({ length: SAVE_SLOTS }, (_, i) => {
    const k = slotKeys(i);
    return [k.campaign, k.quest];
  }).flat(),
];

/**
 * Developer tool (dev server only): once a cheat is used the session becomes a sandbox and
 * progress is neither written nor removed, so a reload brings back the real save.
 */
let sandbox = false;
export function setSandbox(on: boolean) {
  sandbox = on;
}
export const inSandbox = () => import.meta.env.DEV && sandbox;
export const ofScenario = (key: string) => key.startsWith(KEYS.scenario) || key.startsWith(KEYS.scenarioQuest);
export const held = (key: string) => inSandbox() && (ALL_PROGRESS_KEYS.includes(key) || ofScenario(key));

export const SAVE_VERSION = 3;

export function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = store()?.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw) as unknown;
    if (fallback !== null && typeof fallback === 'object' && !Array.isArray(fallback)) {
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : fallback;
    }
    if (Array.isArray(fallback)) return Array.isArray(v) ? (v as T) : fallback;
    return v as T;
  } catch {
    return fallback;
  }
}

const storageErrorListeners = new Set<() => void>();
export function onStorageError(fn: () => void): () => void {
  storageErrorListeners.add(fn);
  return () => storageErrorListeners.delete(fn);
}

/** With no storage at all (blocked by the browser) the player is told once, not at every step. */
let toldBlocked = false;

export function writeJSON(key: string, value: unknown): boolean {
  if (held(key)) return true;
  const to = store();
  try {
    if (to) {
      to.setItem(key, JSON.stringify(value));
      return true;
    }
    if (toldBlocked) return false;
    toldBlocked = true;
  } catch {
    // full, or refused
  }
  storageErrorListeners.forEach((f) => f());
  return false;
}

export function remove(key: string) {
  if (held(key)) return;
  try {
    store()?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** What is stored under a key, as it is written there. */
export const readRaw = (key: string): string | null => {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

/** Stores what `readRaw` gave (null: nothing was there). What is refused changes nothing, and the player is told. */
export function writeRaw(key: string, v: string | null): boolean {
  if (held(key) || readRaw(key) === v) return true;
  if (v === null) {
    remove(key);
    return true;
  }
  try {
    store()?.setItem(key, v);
    return true;
  } catch {
    storageErrorListeners.forEach((f) => f());
    return false;
  }
}

/** Puts several keys back as they were. */
export function restoreRaw(was: ReadonlyArray<readonly [key: string, v: string | null]>) {
  // (what was never replaced is not touched: storage may refuse to take it again)
  const changed = was.filter(([key, v]) => readRaw(key) !== v);
  // all that came instead goes first: beside it, what was there before might not fit
  for (const [key] of changed) remove(key);
  for (const [key, v] of changed) writeRaw(key, v);
}

/** The keys of every scenario begun. */
export const scenarioKeys = (): string[] => {
  try {
    const of = store();
    return Array.from({ length: of?.length ?? 0 }, (_, i) => of!.key(i)!).filter(ofScenario);
  } catch {
    return [];
  }
};

/**
 * The slot this tab plays: read once, then its own. Another tab may change the stored one, and this
 * one's progress must not land in that slot. (`of`: the storage it was read from.)
 */
let mine: { slot: number; of: Storage | null } | null = null;

export const getActiveSlot = (): number => {
  const of = store();
  if (!mine || mine.of !== of) mine = { slot: clampSlot(readJSON<number>(KEYS.activeSlot, 0)), of };
  return mine.slot;
};

export const setActiveSlot = (slot: number): number => {
  const s = clampSlot(slot);
  if (!held(KEYS.activeSlot)) mine = { slot: s, of: store() };
  writeJSON(KEYS.activeSlot, s);
  return s;
};

export const loadSettingsRaw = () => readJSON<Partial<Settings>>(KEYS.settings, {});
export const saveSettingsRaw = (s: Partial<Settings>) => writeJSON(KEYS.settings, s);
