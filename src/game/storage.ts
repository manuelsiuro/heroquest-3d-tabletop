// The only module that touches localStorage. Never throws: storage may be
// missing, full or blocked. Progress saved by another SAVE_VERSION is dropped on load.

import { DELVE_GEN, isDelve } from '../content/delve/spec';
import { parseWorldId, WILD_GEN } from '../content/world/ids';
import type { Campaign } from '../engine/campaign';
import type { ScenarioRun } from '../engine/scenario';
import type { Tally } from '../engine/tally';
import type { GameState } from '../engine/types';
import { isRaw, mendCampaign, mendGame, mendRun, soundGame } from './saveCheck';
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
  /** Followed by a pack's id: how far its campaign has come, and its chapter under way (engine/scenario.ts). */
  scenario: `${PREFIX}scenario.`,
  scenarioQuest: `${PREFIX}scenarioQuest.`,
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

/** The game's progress (the scenarios' keys aside, one for each pack): what another version's save loses, and what a sandbox never writes. */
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
const ofScenario = (key: string) => key.startsWith(KEYS.scenario) || key.startsWith(KEYS.scenarioQuest);
const held = (key: string) => inSandbox() && (ALL_PROGRESS_KEYS.includes(key) || ofScenario(key));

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
  [...ALL_PROGRESS_KEYS, ...scenarioKeys()].forEach(remove);
  kept.clear();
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
  /** A scenario's chapter: the fingerprint of its quest, which its author may have changed since. */
  print?: string;
}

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

// ---------------------------------------------------------------- two tabs on one game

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
const sharedKeys = (what: Shared): string[] =>
  what === 'daily' ? [KEYS.daily] : what === 'slot' ? Object.values(slotKeys(getActiveSlot())) : playedPack === null ? [] : [KEYS.scenario + playedPack, KEYS.scenarioQuest + playedPack];
const otherTabListeners = new Set<(what: Shared) => void>();

/** This tab goes on from what is stored under these keys. */
function goOnFrom(...keys: string[]) {
  const of = store();
  if (keptOf !== of) kept.clear();
  keptOf = of;
  for (const key of keys) {
    const raw = readRaw(key);
    kept.set(key, { ours: raw, disk: raw });
  }
}

const playedElsewhere = (key: string): boolean => {
  const k = keptOf === store() ? kept.get(key) : undefined;
  return k !== undefined && readRaw(key) !== k.disk;
};

/** Writes (null: removes) such a key, unless another tab has written it since this one did. */
function writeShared(key: string, value: unknown): boolean {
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

/** Goes on with the slot as another tab left it: its campaign (loadQuest has its quest; loadDaily, today's vault). */
export function takeTheirs(): Campaign | null {
  goOnFrom(...sharedKeys('slot'));
  return loadCampaign();
}

/** Puts this tab's progress back over the other tab's. */
export function keepOurs(what: Shared = 'slot') {
  for (const key of sharedKeys(what)) {
    if (!playedElsewhere(key)) continue;
    restoreRaw(key, kept.get(key)!.ours);
    goOnFrom(key);
  }
}

// ---------------------------------------------------------------- the slot's campaign and quest

const readCampaign = (slot: number): Campaign | null => mendCampaign(readJSON<unknown>(slotKeys(slot).campaign, null));
/** The slot's campaign, for this tab to go on from. */
export const loadCampaign = (slot = getActiveSlot()): Campaign | null => {
  goOnFrom(slotKeys(slot).campaign);
  return readCampaign(slot);
};
export const saveCampaign = (c: Campaign, slot = getActiveSlot()) => writeShared(slotKeys(slot).campaign, c);

/** The generation of whatever makes a quest's board from its id (nothing: it is a written quest). */
const madeBy = (questId: string): Pick<QuestSave, 'delveGen' | 'wildGen'> =>
  isDelve(questId) ? { delveGen: DELVE_GEN } : parseWorldId(questId)?.wild ? { wildGen: WILD_GEN } : {};

/**
 * Whether a quest save holds a game this version can go on with. A delve floor or an ambush saved by another
 * generator would come back as another map under the saved doors, chests and explored tiles (door
 * indices and all): treated as no save.
 */
const playable = (q: unknown): q is QuestSave =>
  isRaw(q) && isRaw(q.state) && typeof q.state.questId === 'string' && sameMaker(q as unknown as QuestSave) && soundGame(q.state);
const sameMaker = (q: QuestSave): boolean => Object.entries(madeBy(q.state.questId)).every(([k, gen]) => q[k as 'delveGen' | 'wildGen'] === gen);

/** The slot's quest under way, for this tab to go on from. */
export const loadQuest = (slot = getActiveSlot()): QuestSave | null => {
  goOnFrom(slotKeys(slot).quest);
  return readQuest(slotKeys(slot).quest);
};

let under: { raw: string | null; state: GameState | null } = { raw: null, state: null };
/** The state of the slot's quest under way, to look at (read again only when another is stored: screens ask at every render). */
export function questUnderWay(): GameState | null {
  const key = slotKeys(getActiveSlot()).quest;
  const raw = readRaw(key);
  if (raw !== under.raw) under = { raw, state: readQuest(key)?.state ?? null };
  return under.state;
}

function readQuest(key: string): QuestSave | null {
  const q = readJSON<unknown>(key, null);
  if (!playable(q)) return null;
  q.state = mendGame(q.state);
  // validate chronicle log array entries so corrupt saves never crash Chronicle
  if (!Array.isArray(q.log)) q.log = [];
  else q.log = q.log.filter((item) => Boolean(item && typeof item === 'object' && 'id' in item && 'text' in item && item.text && typeof (item.text as { k?: unknown }).k === 'string'));
  return q;
}
const marked = (q: QuestSave): QuestSave => ({ ...q, ...madeBy(q.state.questId) });
export const saveQuest = (q: QuestSave, slot = getActiveSlot()) => writeShared(slotKeys(slot).quest, marked(q));
export const clearQuest = (slot = getActiveSlot()) => void writeShared(slotKeys(slot).quest, null);

/** Where a game under way is kept: the slot's quest, today's vault, or a scenario's chapter. */
export interface QuestStore {
  save(q: QuestSave): void;
  clear(): void;
}
export const SLOT_STORE: QuestStore = { save: (q) => void saveQuest(q), clear: () => clearQuest() };
export const dailyStore = (day: string): QuestStore => ({ save: (q) => void writeShared(KEYS.daily, marked({ ...q, day })), clear: () => void writeShared(KEYS.daily, null) });
/** Today's vault under way (another day's is over), for this tab to go on from. */
export const loadDaily = (day: string): QuestSave | null => {
  goOnFrom(KEYS.daily);
  const q = readQuest(KEYS.daily);
  return q?.day === day ? q : null;
};

// ---------------------------------------------------------------- scenarios

const scenarioKeys = (): string[] => {
  try {
    const of = store();
    return Array.from({ length: of?.length ?? 0 }, (_, i) => of!.key(i)!).filter(ofScenario);
  } catch {
    return [];
  }
};

const readRun = (pack: string): ScenarioRun | null => {
  const run = mendRun(readJSON<unknown>(KEYS.scenario + pack, null));
  return run?.pack === pack ? run : null;
};

/** Every scenario begun, to look at. */
export const listRuns = (): ScenarioRun[] =>
  scenarioKeys()
    .filter((key) => key.startsWith(KEYS.scenario))
    .flatMap((key) => readRun(key.slice(KEYS.scenario.length)) ?? []);

/** How far a pack was played, for this tab to go on from. */
export const loadRun = (pack: string): ScenarioRun | null => {
  playedPack = pack;
  goOnFrom(...sharedKeys('scenario'));
  return readRun(pack);
};
export const saveRun = (run: ScenarioRun) => writeShared(KEYS.scenario + run.pack, run);

/** Whether a chapter of this pack was left half played. */
export const chapterUnderWay = (pack: string): boolean => readRaw(KEYS.scenarioQuest + pack) !== null;

/** That chapter, if it is still the quest it was (`print`). Its pack must be active: a save is checked against its board. */
export const loadChapter = (pack: string, print: string): QuestSave | null => {
  const q = readQuest(KEYS.scenarioQuest + pack);
  return q?.print === print ? q : null;
};
export const chapterStore = (pack: string, print: string): QuestStore => ({
  save: (q) => void writeShared(KEYS.scenarioQuest + pack, { ...q, print }),
  clear: () => void writeShared(KEYS.scenarioQuest + pack, null),
});

/** The player's own choice: it goes over what another tab stored. */
export const forgetRun = (pack: string) => {
  const keys = [KEYS.scenario + pack, KEYS.scenarioQuest + pack];
  keys.forEach(remove);
  goOnFrom(...keys);
};

export const deleteSaveSlot = (slot: number) => {
  const k = slotKeys(slot);
  remove(k.campaign);
  remove(k.quest);
  goOnFrom(k.campaign, k.quest);
};

export const listSaveSlots = (): SaveSlotSummary[] =>
  Array.from({ length: SAVE_SLOTS }, (_, slot) => ({
    slot,
    campaign: readCampaign(slot),
    quest: readQuest(slotKeys(slot).quest),
  }));

export const loadSettingsRaw = () => readJSON<Partial<Settings>>(KEYS.settings, {});
export const saveSettingsRaw = (s: Partial<Settings>) => writeJSON(KEYS.settings, s);

export function exportSaveData(): string {
  return JSON.stringify(
    {
      version: SAVE_VERSION,
      campaign: readCampaign(getActiveSlot()),
      quest: readQuest(slotKeys(getActiveSlot()).quest),
      book: readJSON<object | null>(KEYS.book, null),
      scenarios: listRuns().map((run) => ({ run, quest: readJSON<object | null>(KEYS.scenarioQuest + run.pack, null) })),
      settings: loadSettingsRaw(),
      exportedAt: Date.now(),
    },
    null,
    2,
  );
}

/** `broken`: not a save, or a damaged one; `version`: another version's; `full`: storage has no room for it, or is blocked. */
export type ImportResult = 'ok' | 'broken' | 'version' | 'full';

/** Reads an exported save into the active slot. Whatever is not `ok` has changed nothing. */
export function importSaveData(raw: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return 'broken';
  }
  if (!isRaw(data) || typeof data.version !== 'number') return 'broken';
  if (data.version !== SAVE_VERSION) return 'version';
  const campaign = data.campaign ? mendCampaign(data.campaign) : null;
  if (data.campaign && !campaign) return 'broken';
  const quest = data.quest ?? null;
  if (quest && !playable(quest)) return 'broken';
  // (a chapter under way is checked when it is gone on with: its pack may not be on this device yet)
  const runs = (Array.isArray(data.scenarios) ? data.scenarios : []).flatMap((x: unknown) => {
    const run = isRaw(x) ? mendRun(x.run) : null;
    return run ? [{ run, quest: isRaw(x) && isRaw(x.quest) ? x.quest : null }] : [];
  });
  const runKeys = runs.flatMap(({ run }) => [KEYS.scenario + run.pack, KEYS.scenarioQuest + run.pack]);
  const slot = slotKeys(getActiveSlot());
  // (the player's own choice: it goes over whatever another tab stored)
  goOnFrom(slot.campaign, slot.quest, ...runKeys);
  const was = [slot.campaign, slot.quest, KEYS.book, KEYS.settings, ...runKeys].map((key) => [key, readRaw(key)] as const);
  // (a quest under way first: it is the biggest, and what it replaces makes room)
  if (data.quest === null) clearQuest();
  const stored =
    (!quest || saveQuest(quest as QuestSave)) &&
    (!campaign || saveCampaign(campaign)) &&
    (!isRaw(data.book) || writeJSON(KEYS.book, data.book)) &&
    runs.every(({ run, quest: q }) => saveRun(run) && writeShared(KEYS.scenarioQuest + run.pack, q)) &&
    (!isRaw(data.settings) || saveSettingsRaw(data.settings));
  if (!stored) for (const [key, v] of was) restoreRaw(key, v);
  goOnFrom(slot.campaign, slot.quest, ...runKeys);
  return stored ? 'ok' : 'full';
}

const readRaw = (key: string): string | null => {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
function restoreRaw(key: string, v: string | null) {
  // (what was never replaced is not touched: storage may refuse to take it again)
  if (readRaw(key) === v) return;
  remove(key);
  if (v === null || held(key)) return;
  try {
    store()?.setItem(key, v);
  } catch {
    /* it was there a moment ago */
  }
}

export function resetProgress() {
  deleteSaveSlot(getActiveSlot());
  for (const run of listRuns()) forgetRun(run.pack);
}
