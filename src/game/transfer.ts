// The player's save as a file: written out, and read back into the active slot.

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
  // (a floor this version makes otherwise is over: the campaign is still taken)
  const quest = outgrown(data.quest) ? null : (data.quest ?? null);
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
  if (data.quest === null || outgrown(data.quest)) clearQuest();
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
