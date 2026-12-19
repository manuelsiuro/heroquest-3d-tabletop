// Ephemeral registration bridge so the real 3D World, <Game> screen, and AI bot
// can load, translate, and simulate editor-authored quests without touching src/.

import { delveId, isDelve, parseDelveId } from '../../src/content/delve/spec';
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
let delveSeq = 0;

interface ActiveOverlay {
  en: Map<string, string>;
  fr: Map<string, string>;
}

const activeOverlays: ActiveOverlay[] = [];
const baseEn = new Map<string, string | undefined>();
const baseFr = new Map<string, string | undefined>();

function applyOverlays() {
  const enRec = en as unknown as Record<string, string>;
  const frRec = fr as unknown as Record<string, string>;
  // First restore every tracked key back to its original baseline
  for (const [k, v] of baseEn) {
    if (v === undefined) delete enRec[k];
    else enRec[k] = v;
  }
  for (const [k, v] of baseFr) {
    if (v === undefined) delete frRec[k];
    else frRec[k] = v;
  }
  // Then replay remaining active overlays in registration order
  for (const ov of activeOverlays) {
    for (const [k, v] of ov.en) enRec[k] = v;
    for (const [k, v] of ov.fr) frRec[k] = v;
  }
  // Garbage-collect baseline entries no longer used by any active overlay
  if (activeOverlays.length === 0) {
    baseEn.clear();
    baseFr.clear();
  } else {
    for (const k of [...baseEn.keys()]) {
      if (!activeOverlays.some((ov) => ov.en.has(k))) baseEn.delete(k);
    }
    for (const k of [...baseFr.keys()]) {
      if (!activeOverlays.some((ov) => ov.fr.has(k))) baseFr.delete(k);
    }
  }
}

export function isOriginalQuestId(id: string): boolean {
  return originalQuestIds.has(id);
}

/**
 * Registers a chapter temporarily into `QUESTS` and the `en`/`fr` i18n tables.
 * Uses a stacked overlay so concurrent 3D viewport / Playtest / Simulator registrations
 * never leak i18n keys when disposed out of order.
 */
export function registerEditorQuest(chapter: ScenarioChapter, runtimeId?: string): RegisteredQuest {
  const srcQuest = chapter.quest;
  let id: string;
  if (isDelve(srcQuest.id)) {
    const parsed = parseDelveId(srcQuest.id) ?? { size: 'long' as const, floors: 3, floor: 0, seed: 1 };
    id = delveId({ size: parsed.size, floors: parsed.floors, floor: parsed.floor, seed: 900000 + ++delveSeq });
  } else {
    const safeSuffix = (runtimeId ?? srcQuest.id).replace(/[^a-zA-Z0-9_-]/g, '_') || 'preview';
    id = safeSuffix;
  }
  const quest: QuestDef = { ...structuredClone(srcQuest), id };

  // Snapshot any existing slot in QUESTS
  const existingIdx = QUESTS.findIndex((q) => q.id === id);
  const previousQuest = existingIdx >= 0 ? QUESTS[existingIdx] : undefined;
  if (existingIdx >= 0) QUESTS[existingIdx] = quest;
  else QUESTS.push(quest);

  // Inject i18n keys cleanly through the stacked overlay
  const enRec = en as unknown as Record<string, string>;
  const frRec = fr as unknown as Record<string, string>;
  const overlay: ActiveOverlay = { en: new Map(), fr: new Map() };

  const setKey = (key: string, enVal: string, frVal: string) => {
    if (!baseEn.has(key)) baseEn.set(key, key in enRec ? enRec[key] : undefined);
    if (!baseFr.has(key)) baseFr.set(key, key in frRec ? frRec[key] : undefined);
    overlay.en.set(key, enVal);
    overlay.fr.set(key, frVal);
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
  for (const [k, v] of Object.entries(i18n.captives ?? {})) {
    setKey(`captive.${k}`, v.en || k, v.fr || v.en || k);
  }
  for (const [k, v] of Object.entries(i18n.champions ?? {})) {
    setKey(`champion.${k}`, v.en || k, v.fr || v.en || k);
  }

  activeOverlays.push(overlay);
  applyOverlays();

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
    const ovIdx = activeOverlays.indexOf(overlay);
    if (ovIdx >= 0) activeOverlays.splice(ovIdx, 1);
    applyOverlays();
  };

  return { questId: id, quest, dispose };
}
