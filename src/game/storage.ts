// The only module that touches localStorage. Never throws: storage may be
// missing, full or blocked. Saves are versioned and migrated on load.

import { DELVE_GEN, isDelve } from '../content/delve/spec';
import type { Campaign } from '../engine/campaign';
import { upgradeState } from '../engine/state';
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
} as const;

export interface SaveSlotSummary {
  slot: number;
  campaign: Campaign | null;
  quest: QuestSave | null;
}

const clampSlot = (slot: number) => Math.max(0, Math.min(SAVE_SLOTS - 1, Math.floor(Number.isFinite(slot) ? slot : 0)));

/** Storage keys for one save slot (slot 0 preserves the legacy campaign/quest keys). */
export function slotKeys(slot: number): { campaign: string; quest: string } {
  const s = clampSlot(slot);
  return s === 0
    ? { campaign: KEYS.campaign, quest: KEYS.quest }
    : { campaign: `${PREFIX}slot${s}.campaign`, quest: `${PREFIX}slot${s}.quest` };
}

/** What "Reset progress" wipes for the active slot; settings survive it. */
const ALL_PROGRESS_KEYS = [
  KEYS.activeSlot,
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

export const SAVE_VERSION = 2;
const MIGRATIONS: Array<() => boolean> = [
  // index i migrates version i+1 → i+2
  // 1 → 2: settings used to be saved whole; keep only what differs from the defaults the
  // player could not have chosen, so reduced motion follows the system again
  () => {
    const s = readJSON<Record<string, unknown> | null>(KEYS.settings, null);
    if (s && s.reducedMotion === false) {
      delete s.reducedMotion;
      return writeJSON(KEYS.settings, s) !== false;
    }
    return true;
  },
];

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

export function migrate() {
  const from = readJSON<number>(KEYS.version, 0) || (store()?.getItem(KEYS.campaign) ? 1 : SAVE_VERSION);
  if (from > SAVE_VERSION) return; // a newer build saved this: leave it alone
  for (let v = from; v < SAVE_VERSION; v++) {
    if (!MIGRATIONS[v - 1]?.()) return;
  }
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
  /** A delve floor's generator generation (content/delve/spec.ts DELVE_GEN): its map is made again from the id. */
  delveGen?: number;
}

export const getActiveSlot = (): number => clampSlot(readJSON<number>(KEYS.activeSlot, 0));

export const setActiveSlot = (slot: number): number => {
  const s = clampSlot(slot);
  writeJSON(KEYS.activeSlot, s);
  return s;
};

export const loadCampaign = (slot = getActiveSlot()): Campaign | null => {
  const c = readJSON<Campaign | null>(slotKeys(slot).campaign, null);
  return c && Array.isArray(c.party) && Array.isArray(c.completed) ? c : null;
};
export const saveCampaign = (c: Campaign, slot = getActiveSlot()) => writeJSON(slotKeys(slot).campaign, c);

export const loadQuest = (slot = getActiveSlot()): QuestSave | null => {
  const q = readJSON<QuestSave | null>(slotKeys(slot).quest, null);
  if (!(q && q.state && typeof q.state.questId === 'string' && q.state.v === 1)) return null;
  // a delve floor saved by another generator would come back as another map under the saved doors,
  // chests and explored tiles (door indices and all): treated as no save
  if (isDelve(q.state.questId) && q.delveGen !== DELVE_GEN) return null;
  // games saved before 0.6 lack loot, smoke and the belt; before 0.7 terrain, the Ash Tide and the event deck
  upgradeState(q.state);
  // validate chronicle log array entries so corrupt saves never crash Chronicle
  if (!Array.isArray(q.log)) q.log = [];
  else q.log = q.log.filter((item) => Boolean(item && typeof item === 'object' && 'id' in item && 'text' in item && item.text && typeof (item.text as { k?: unknown }).k === 'string'));
  return q;
};
export const saveQuest = (q: QuestSave, slot = getActiveSlot()) =>
  writeJSON(slotKeys(slot).quest, isDelve(q.state.questId) ? { ...q, delveGen: DELVE_GEN } : q);
export const clearQuest = (slot = getActiveSlot()) => remove(slotKeys(slot).quest);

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
      settings: loadSettingsRaw(),
      exportedAt: Date.now(),
    },
    null,
    2,
  );
}

export function importSaveData(raw: string): boolean {
  try {
    const data = JSON.parse(raw) as { campaign?: Campaign | null; quest?: QuestSave | null; settings?: Partial<Settings> };
    if (!data || typeof data !== 'object') return false;
    if (data.campaign !== undefined && data.campaign !== null) {
      if (!Array.isArray(data.campaign.party) || !Array.isArray(data.campaign.completed)) return false;
      saveCampaign(data.campaign);
    }
    if (data.quest !== undefined) {
      if (data.quest === null) clearQuest();
      else if (data.quest.state && typeof data.quest.state.questId === 'string' && data.quest.state.v === 1) saveQuest(data.quest);
      else return false;
    }
    if (data.settings && typeof data.settings === 'object') saveSettingsRaw(data.settings);
    return true;
  } catch {
    return false;
  }
}


export function resetProgress() {
  deleteSaveSlot(getActiveSlot());
}
