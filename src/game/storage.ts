// The only module that touches localStorage. Never throws: storage may be
// missing, full or blocked. Progress saved by another SAVE_VERSION is dropped on load.

import { DELVE_GEN, isDelve } from '../content/delve/spec';
import { parseWorldId, WILD_GEN } from '../content/world/ids';
import type { Campaign } from '../engine/campaign';
import type { Tally } from '../engine/tally';
import type { GameState } from '../engine/types';
import type { Settings } from './settings';

/** Every key the game keeps in localStorage starts with this. */
export const PREFIX = 'ashenvaults.';
export const SAVE_SLOTS = 3;
export const KEYS = {
  version: `${PREFIX}saveVersion`,
  settings: `${PREFIX}settings`,
  activeSlot: `${PREFIX}slot`,
  campaign: `${PREFIX}campaign`,
  quest: `${PREFIX}quest`,
  /** The company's book (game/book.ts) and today's vault under way: one for all the slots. */
  book: `${PREFIX}book`,
  daily: `${PREFIX}daily`,
} as const;

export interface SaveSlotSummary {
  slot: number;
  campaign: Campaign | null;
  quest: QuestSave | null;
}

const clampSlot = (slot: number) => Math.max(0, Math.min(SAVE_SLOTS - 1, Math.floor(Number.isFinite(slot) ? slot : 0)));

/** Storage keys for one save slot (the first has no number). */
export function slotKeys(slot: number): { campaign: string; quest: string } {
  const s = clampSlot(slot);
  return s === 0
    ? { campaign: KEYS.campaign, quest: KEYS.quest }
    : { campaign: `${PREFIX}slot${s}.campaign`, quest: `${PREFIX}slot${s}.quest` };
}

/** What "Reset progress" wipes for the active slot; settings survive it. */
const ALL_PROGRESS_KEYS = [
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
const held = (key: string) => inSandbox() && ALL_PROGRESS_KEYS.includes(key);

export const SAVE_VERSION = 3;

function store(): Storage | null {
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

export function writeJSON(key: string, value: unknown): boolean {
  if (held(key)) return true;
  try {
    store()?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    storageErrorListeners.forEach((f) => f());
    return false;
  }
}

function remove(key: string) {
  if (held(key)) return;
  try {
    store()?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Drops the progress another version of the game saved (settings stay). */
export function dropOldSaves() {
  if (readJSON<number>(KEYS.version, 0) === SAVE_VERSION) return;
  ALL_PROGRESS_KEYS.forEach(remove);
  writeJSON(KEYS.version, SAVE_VERSION);
}

// ---------------------------------------------------------------- typed accessors

export interface QuestSave {
  state: GameState;
  /** Chronicle lines (keys + params) so the log survives a reload. */
  log: unknown[];
  savedAt: number;
  /** The party's gold when the quest began, for "gold found". */
  startGold?: number;
  /** What the heroes did so far (engine/tally.ts). */
  tally?: Tally;
  /** Today's vault: the day it is of. */
  day?: string;
  /** A delve floor's generator generation (content/delve/spec.ts DELVE_GEN): its map is made again from the id. */
  delveGen?: number;
  /** The same for an ambush (content/world/ids.ts WILD_GEN). */
  wildGen?: number;
}

export const getActiveSlot = (): number => clampSlot(readJSON<number>(KEYS.activeSlot, 0));

export const setActiveSlot = (slot: number): number => {
  const s = clampSlot(slot);
  writeJSON(KEYS.activeSlot, s);
  return s;
};

export const loadCampaign = (slot = getActiveSlot()): Campaign | null => {
  const c = readJSON<Campaign | null>(slotKeys(slot).campaign, null);
  return c && c.v === 2 && Array.isArray(c.party) && Array.isArray(c.completed) ? c : null;
};
export const saveCampaign = (c: Campaign, slot = getActiveSlot()) => writeJSON(slotKeys(slot).campaign, c);

/** The generation of whatever makes a quest's board from its id (nothing: it is a written quest). */
const madeBy = (questId: string): Pick<QuestSave, 'delveGen' | 'wildGen'> =>
  isDelve(questId) ? { delveGen: DELVE_GEN } : parseWorldId(questId)?.wild ? { wildGen: WILD_GEN } : {};

/**
 * Whether a quest save holds a game this version can go on with. A delve floor or an ambush saved by another
 * generator would come back as another map under the saved doors, chests and explored tiles (door
 * indices and all): treated as no save.
 */
const playable = (q: QuestSave): boolean =>
  Boolean(q.state && typeof q.state.questId === 'string' && q.state.v === 2) && Object.entries(madeBy(q.state.questId)).every(([k, gen]) => q[k as 'delveGen' | 'wildGen'] === gen);

export const loadQuest = (slot = getActiveSlot()): QuestSave | null => readQuest(slotKeys(slot).quest);

function readQuest(key: string): QuestSave | null {
  const q = readJSON<QuestSave | null>(key, null);
  if (!q || !playable(q)) return null;
  // validate chronicle log array entries so corrupt saves never crash Chronicle
  if (!Array.isArray(q.log)) q.log = [];
  else q.log = q.log.filter((item) => Boolean(item && typeof item === 'object' && 'id' in item && 'text' in item && item.text && typeof (item.text as { k?: unknown }).k === 'string'));
  return q;
}
const writeQuest = (key: string, q: QuestSave) => writeJSON(key, { ...q, ...madeBy(q.state.questId) });
export const saveQuest = (q: QuestSave, slot = getActiveSlot()) => writeQuest(slotKeys(slot).quest, q);
export const clearQuest = (slot = getActiveSlot()) => remove(slotKeys(slot).quest);

/** Where a game under way is kept: the slot's quest, or today's vault. */
export interface QuestStore {
  save(q: QuestSave): void;
  clear(): void;
}
export const SLOT_STORE: QuestStore = { save: (q) => void saveQuest(q), clear: () => clearQuest() };
export const dailyStore = (day: string): QuestStore => ({ save: (q) => void writeQuest(KEYS.daily, { ...q, day }), clear: () => remove(KEYS.daily) });
/** Today's vault under way (another day's is over). */
export const loadDaily = (day: string): QuestSave | null => {
  const q = readQuest(KEYS.daily);
  return q?.day === day ? q : null;
};

export const deleteSaveSlot = (slot: number) => {
  const k = slotKeys(slot);
  remove(k.campaign);
  remove(k.quest);
};

export const listSaveSlots = (): SaveSlotSummary[] =>
  Array.from({ length: SAVE_SLOTS }, (_, slot) => ({
    slot,
    campaign: loadCampaign(slot),
    quest: loadQuest(slot),
  }));

export const loadSettingsRaw = () => readJSON<Partial<Settings>>(KEYS.settings, {});
export const saveSettingsRaw = (s: Partial<Settings>) => writeJSON(KEYS.settings, s);

export function exportSaveData(): string {
  return JSON.stringify(
    {
      version: SAVE_VERSION,
      campaign: loadCampaign(),
      quest: loadQuest(),
      book: readJSON<object | null>(KEYS.book, null),
      settings: loadSettingsRaw(),
      exportedAt: Date.now(),
    },
    null,
    2,
  );
}

/** Reads an exported save into the active slot; false, and nothing changed, for one that is broken or from another version. */
export function importSaveData(raw: string): boolean {
  try {
    const data = JSON.parse(raw) as { version?: number; campaign?: Campaign | null; quest?: QuestSave | null; book?: object | null; settings?: Partial<Settings> };
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return false;
    const { campaign, quest } = data;
    if (campaign && !(campaign.v === 2 && Array.isArray(campaign.party) && Array.isArray(campaign.completed))) return false;
    if (quest && !playable(quest)) return false;
    if (campaign) saveCampaign(campaign);
    if (quest) saveQuest(quest);
    else if (quest === null) clearQuest();
    if (data.book && typeof data.book === 'object' && !Array.isArray(data.book)) writeJSON(KEYS.book, data.book);
    if (data.settings && typeof data.settings === 'object') saveSettingsRaw(data.settings);
    return true;
  } catch {
    return false;
  }
}

export function resetProgress() {
  deleteSaveSlot(getActiveSlot());
}
