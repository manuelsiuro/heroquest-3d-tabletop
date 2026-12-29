// The player's save as a file: written out, and read back into the active slot.

import type { Campaign } from '../engine/campaign';
import type { ScenarioRun } from '../scenario/run';
import { isRaw, mendCampaign, mendRun } from './saveCheck';
import { clearQuest, listRuns, outgrown, playable, type QuestSave, readCampaign, readQuest, saveCampaign, saveQuest, saveRun } from './saves';
import { getActiveSlot, KEYS, loadSettingsRaw, readJSON, readRaw, restoreRaw, SAVE_VERSION, saveSettingsRaw, slotKeys, writeJSON } from './storage';
import { goOnFrom, writeShared } from './tabs';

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

interface SaveFile {
  campaign: Campaign | null;
  /** Null: none is under way; undefined: the file says nothing of it. */
  quest: QuestSave | null | undefined;
  book: object | null;
  runs: Array<{ run: ScenarioRun; quest: object | null }>;
  settings: object | null;
}

/** What an exported save holds, or why it cannot be read. */
export function readSaveFile(raw: string): SaveFile | 'broken' | 'version' {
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
  // (a floor this version makes otherwise is over: the campaign is still taken)
  const quest = outgrown(data.quest) ? null : data.quest;
  if (quest && !playable(quest)) return 'broken';
  // (a chapter under way is checked when it is gone on with: its pack may not be on this device yet)
  const runs = (Array.isArray(data.scenarios) ? data.scenarios : []).flatMap((x: unknown) => {
    const run = isRaw(x) ? mendRun(x.run) : null;
    return run ? [{ run, quest: isRaw(x) && isRaw(x.quest) ? x.quest : null }] : [];
  });
  return { campaign, quest: quest as QuestSave | null | undefined, book: isRaw(data.book) ? data.book : null, runs, settings: isRaw(data.settings) ? data.settings : null };
}

/** Reads an exported save into the active slot. Whatever is not `ok` has changed nothing. */
export function importSaveData(raw: string): ImportResult {
  const file = readSaveFile(raw);
  if (typeof file === 'string') return file;
  const { campaign, quest, book, runs, settings } = file;
  const runKeys = runs.flatMap(({ run }) => [KEYS.scenario + run.pack, KEYS.scenarioQuest + run.pack]);
  const slot = slotKeys(getActiveSlot());
  // (the player's own choice: it goes over whatever another tab stored)
  goOnFrom(slot.campaign, slot.quest, ...runKeys);
  const was = [slot.campaign, slot.quest, KEYS.book, KEYS.settings, ...runKeys].map((key) => [key, readRaw(key)] as const);
  // (a quest under way first: it is the biggest, and what it replaces makes room)
  if (quest === null) clearQuest();
  const stored =
    (!quest || saveQuest(quest)) &&
    (!campaign || saveCampaign(campaign)) &&
    (!book || writeJSON(KEYS.book, book)) &&
    runs.every(({ run, quest: q }) => saveRun(run) && writeShared(KEYS.scenarioQuest + run.pack, q)) &&
    (!settings || saveSettingsRaw(settings as Record<string, unknown>));
  if (!stored) for (const [key, v] of was) restoreRaw(key, v);
  goOnFrom(slot.campaign, slot.quest, ...runKeys);
  return stored ? 'ok' : 'full';
}
