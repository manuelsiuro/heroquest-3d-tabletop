// Ephemeral registration bridge so the real 3D World, <Game> screen, and AI bot
// can load, translate, and simulate editor-authored quests without touching src/.

import { isDelve } from '../../src/content/delve/spec';
import { QUESTS } from '../../src/content/quests';
import type { QuestDef } from '../../src/engine/types';
import { en } from '../../src/i18n/en';
import { fr } from '../../src/i18n/fr';
import type { ScenarioChapter } from '../core/types';

export interface RegisteredQuest {
  questId: string;
  quest: QuestDef;
  dispose(): void;
}

const originalQuestIds = new Set(QUESTS.map((q) => q.id));

export function isOriginalQuestId(id: string): boolean {
  return originalQuestIds.has(id);
}

/**
 * Registers a chapter temporarily into `QUESTS` and the `en`/`fr` i18n tables.
 * Always call `dispose()` when finished (on unmount, exit, or before re-registering)
 * so the game's original tables remain untouched.
 */
export function registerEditorQuest(chapter: ScenarioChapter, runtimeId?: string): RegisteredQuest {
  const srcQuest = chapter.quest;
  // Preserve delve- prefix when editing Deep Vaults floors so deep monsters, columns, and doorworks work
  const safeSuffix = (runtimeId ?? srcQuest.id).replace(/[^a-zA-Z0-9_-]/g, '_') || 'preview';
  const id = isDelve(srcQuest.id) ? (safeSuffix.startsWith('delve-') ? safeSuffix : `delve-editor-${safeSuffix}`) : safeSuffix;
  const quest: QuestDef = { ...structuredClone(srcQuest), id };

  // Snapshot any existing slot in QUESTS
  const existingIdx = QUESTS.findIndex((q) => q.id === id);
  const previousQuest = existingIdx >= 0 ? QUESTS[existingIdx] : undefined;
  if (existingIdx >= 0) QUESTS[existingIdx] = quest;
  else QUESTS.push(quest);

  // Inject i18n keys cleanly with rollback snapshots
  const enRec = en as unknown as Record<string, string>;
  const frRec = fr as unknown as Record<string, string>;
  const prevEn = new Map<string, string | undefined>();
  const prevFr = new Map<string, string | undefined>();

  const setKey = (key: string, enVal: string, frVal: string) => {
    if (!prevEn.has(key)) prevEn.set(key, key in enRec ? enRec[key] : undefined);
    if (!prevFr.has(key)) prevFr.set(key, key in frRec ? frRec[key] : undefined);
    enRec[key] = enVal;
    frRec[key] = frVal;
  };

  const { i18n } = chapter;
  const titleEn = i18n.title.en || quest.id;
  const titleFr = i18n.title.fr || titleEn;
  const briefEn = i18n.brief.en || 'Custom scenario created in the Ashen Vaults Level Editor.';
  const briefFr = i18n.brief.fr || briefEn;
  const goalEn = i18n.goal.en || 'Complete the objective.';
  const goalFr = i18n.goal.fr || goalEn;

  setKey(`quest.${id}.title`, titleEn, titleFr);
  setKey(`quest.${id}.brief`, briefEn, briefFr);
  setKey(`quest.${id}.goal`, goalEn, goalFr);

  for (const [k, v] of Object.entries(i18n.bosses)) {
    setKey(k, v.en || k, v.fr || v.en || k);
  }
  for (const [k, v] of Object.entries(i18n.relics)) {
    setKey(`relic.${k}`, v.en || k, v.fr || v.en || k);
  }
  for (const [k, v] of Object.entries(i18n.messages)) {
    setKey(k, v.en || k, v.fr || v.en || k);
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    const idx = QUESTS.findIndex((q) => q.id === id);
    if (previousQuest !== undefined) {
      if (idx >= 0) QUESTS[idx] = previousQuest;
      else QUESTS.push(previousQuest);
    } else if (idx >= 0) {
      QUESTS.splice(idx, 1);
    }
    for (const [k, v] of prevEn) {
      if (v === undefined) delete enRec[k];
      else enRec[k] = v;
    }
    for (const [k, v] of prevFr) {
      if (v === undefined) delete frRec[k];
      else frRec[k] = v;
    }
  };

  return { questId: id, quest, dispose };
}
