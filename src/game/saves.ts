// The game's progress in storage: each slot's campaign and quest under way, today's vault, and how far
// the scenarios have come. Progress saved by another SAVE_VERSION is dropped on load.

import { DELVE_GEN, isDelve } from '../content/delve/spec';
import { CHAPTERS, QUEST_GEN } from '../content/quests';
import { parseWorldId, WILD_GEN } from '../content/world/ids';
import type { Campaign } from '../engine/campaign';
import type { Tally } from '../engine/tally';
import type { GameState } from '../engine/types';
import type { ScenarioRun } from '../scenario/run';
import { isRaw, mendCampaign, mendGame, mendRun, soundGame } from './saveCheck';
import { ALL_PROGRESS_KEYS, getActiveSlot, KEYS, readJSON, readRaw, remove, SAVE_SLOTS, SAVE_VERSION, scenarioKeys, slotKeys, writeJSON } from './storage';
import { goOnFrom, letGo, playPack, sharedKeys, writeShared } from './tabs';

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
  /** The same for a chapter of a land's campaign (content/quests QUEST_GEN), whose boards an update may change. */
  questGen?: number;
  /** A scenario's chapter: the fingerprint of its quest, which its author may have changed since. */
  print?: string;
}

export interface SaveSlotSummary {
  slot: number;
  campaign: Campaign | null;
  quest: QuestSave | null;
}

/** Drops the progress another version of the game saved (settings stay). */
export function dropOldSaves() {
  if (readJSON<number>(KEYS.version, 0) === SAVE_VERSION) return;
  [...ALL_PROGRESS_KEYS, ...scenarioKeys()].forEach(remove);
  letGo();
  writeJSON(KEYS.version, SAVE_VERSION);
}

// ---------------------------------------------------------------- the slots' campaigns and quests

/** A slot's campaign, to look at. */
export const readCampaign = (slot: number): Campaign | null => mendCampaign(readJSON<unknown>(slotKeys(slot).campaign, null));

/** The slot's campaign, for this tab to go on from. */
export const loadCampaign = (slot = getActiveSlot()): Campaign | null => {
  goOnFrom(slotKeys(slot).campaign);
  return readCampaign(slot);
};
export const saveCampaign = (c: Campaign, slot = getActiveSlot()) => writeShared(slotKeys(slot).campaign, c);

/** The generation of a quest's board, by what makes it (nothing: a place of a land, a scenario). */
const madeBy = (questId: string): Pick<QuestSave, 'delveGen' | 'wildGen' | 'questGen'> => {
  if (isDelve(questId)) return { delveGen: DELVE_GEN };
  if (parseWorldId(questId)?.wild) return { wildGen: WILD_GEN };
  return CHAPTERS.has(questId) ? { questGen: QUEST_GEN } : {};
};

/**
 * Whether a quest save holds a game this version can go on with. A delve floor or an ambush saved by another
 * generator would come back as another map under the saved doors, chests and explored tiles (door
 * indices and all): treated as no save.
 */
const isSave = (q: unknown): q is QuestSave => isRaw(q) && isRaw(q.state) && typeof q.state.questId === 'string';
export const playable = (q: unknown): q is QuestSave => isSave(q) && sameMaker(q) && soundGame(q.state);
/** Whether it is a game on a floor or an ambush of another generator, over with it. */
export const outgrown = (q: unknown): boolean => isSave(q) && !sameMaker(q);
const sameMaker = (q: QuestSave): boolean => Object.entries(madeBy(q.state.questId)).every(([k, gen]) => q[k as 'delveGen' | 'wildGen' | 'questGen'] === gen);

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

/** The quest kept under a key, to look at; null when this version cannot go on with it. */
export function readQuest(key: string): QuestSave | null {
  return mendQuest(readJSON<unknown>(key, null));
}

/** The same, wherever it was kept. */
export function mendQuest(q: unknown): QuestSave | null {
  if (!playable(q)) return null;
  q.state = mendGame(q.state);
  // validate chronicle log array entries so corrupt saves never crash Chronicle
  if (!Array.isArray(q.log)) q.log = [];
  else q.log = q.log.filter((item) => Boolean(item && typeof item === 'object' && 'id' in item && 'text' in item && item.text && typeof (item.text as { k?: unknown }).k === 'string'));
  return q;
}

/** With the generation of what made its board. */
export const marked = (q: QuestSave): QuestSave => ({ ...q, ...madeBy(q.state.questId) });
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

/** Goes on with the slot as another tab left it: its campaign (loadQuest has its quest; loadDaily, today's vault). */
export function takeTheirs(): Campaign | null {
  goOnFrom(...sharedKeys('slot'));
  return loadCampaign();
}

// ---------------------------------------------------------------- scenarios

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
  playPack(pack);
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
  save: (q) => void writeShared(KEYS.scenarioQuest + pack, marked({ ...q, print })),
  clear: () => void writeShared(KEYS.scenarioQuest + pack, null),
});

/** The player's own choice: it goes over what another tab stored. */
export const forgetRun = (pack: string) => {
  const keys = [KEYS.scenario + pack, KEYS.scenarioQuest + pack];
  keys.forEach(remove);
  goOnFrom(...keys);
};

/** Erases the slot's progress and every scenario's. */
export function resetProgress() {
  deleteSaveSlot(getActiveSlot());
  // (by their keys: a damaged run, or a chapter left without its run, is no part of listRuns)
  const keys = scenarioKeys();
  keys.forEach(remove);
  goOnFrom(...keys);
}
