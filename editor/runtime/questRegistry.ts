// Ephemeral registration bridge so the real 3D World, <Game> screen, and AI bot
// can load, translate, and simulate editor-authored quests without touching src/.

import { registerCustomQuest, unregisterCustomQuest } from '../../src/content/quests';
import type { QuestDef } from '../../src/engine/types';
import { chapterTexts } from '../../src/scenario/chapterTexts';
import type { LocaleText, ScenarioChapter } from '../../src/scenario/pack';
import { EN, FR, gameText } from '../core/gameText';

export interface RegisteredQuest {
  questId: string;
  quest: QuestDef;
  dispose(): void;
}

/** The quests registered now, in order: of those with the same id, the last one is played. */
const active: QuestDef[] = [];

/** The texts each registration lays over the game's, in the same order. */
const overlays: Array<Map<string, LocaleText>> = [];
/** What the game itself says for every key laid over; undefined where it has no such key. */
const base = new Map<string, LocaleText | undefined>();

function applyOverlays() {
  for (const [key, own] of base) {
    if (own) setText(key, own);
    else {
      delete EN[key];
      delete FR[key];
    }
  }
  for (const texts of overlays) for (const [key, text] of texts) setText(key, text);
  for (const key of [...base.keys()]) if (!overlays.some((texts) => texts.has(key))) base.delete(key);
}

function setText(key: string, text: LocaleText) {
  EN[key] = text.en;
  FR[key] = text.fr;
}

/**
 * Registers a chapter temporarily under its own id, and its texts in the `en`/`fr` tables. The id is
 * the author's because a game's dice come from it (engine/casting.ts): the cast preview, the 3D view,
 * the simulator, a playtest and the published quest all draw the same for a seed.
 * Registrations are stacked, so the 3D view, a playtest and the simulator may hold the same quest and
 * let go of it in any order.
 */
export function registerEditorQuest(chapter: ScenarioChapter): RegisteredQuest {
  const quest: QuestDef = structuredClone(chapter.quest);
  const { id } = quest;
  active.push(quest);
  registerCustomQuest(quest);

  const { title, brief, goal } = chapter.i18n;
  const titleEn = title.en || id;
  const briefEn = brief.en || 'Custom scenario created in the Ashen Vaults Level Editor.';
  const goalEn = goal.en || 'Complete the objective.';
  const texts = new Map<string, LocaleText>([
    [`quest.${id}.title`, { en: titleEn, fr: title.fr || titleEn }],
    [`quest.${id}.brief`, { en: briefEn, fr: brief.fr || briefEn }],
    [`quest.${id}.goal`, { en: goalEn, fr: goal.fr || goalEn }],
  ]);
  for (const [k, v] of chapterTexts(chapter)) if (!texts.has(k)) texts.set(k, { en: v.en || k, fr: v.fr || v.en || k });
  for (const key of texts.keys()) if (!base.has(key)) base.set(key, gameText(key));

  overlays.push(texts);
  applyOverlays();

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    active.splice(active.indexOf(quest), 1);
    const left = active.filter((q) => q.id === id).pop();
    if (left) registerCustomQuest(left);
    else unregisterCustomQuest(id);
    overlays.splice(overlays.indexOf(texts), 1);
    applyOverlays();
  };

  return { questId: id, quest, dispose };
}
