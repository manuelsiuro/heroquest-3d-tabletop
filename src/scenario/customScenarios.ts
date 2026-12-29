// The level editor's packs in the game: the bundled ones, and those of the library kept under
// `asheneditor.library` (made in the editor, or imported from a file). While one is played its quests
// and texts stand beside the game's own, which they never replace. Of the editor
// itself nothing is imported.

import { getBundledScenarios, isBundledCopy } from './bundled';
import { chapterTexts, isBlank, talkKeys } from './chapterTexts';
import { parseScenario } from './parseScenario';
import { libraryPacks, upsertLibraryPack } from './library';
import type { LocaleText, ScenarioChapter, ScenarioPack } from './pack';
import { hasCamp, type ScenarioRun } from './run';
import { isGameKey, removeI18nOverlayKeys, setI18nOverlay } from '../i18n';
import { huntOf } from '../engine/orders';
import { createGame } from '../engine/state';
import type { GameState, QuestDef } from '../engine/types';
import { validateQuest } from '../engine/validate';
import { FOLK_IDS } from '../content/world/folk';
import { isGameQuest, questById, registerCustomQuest, unregisterCustomQuest } from '../content/quests';

/** A quest that bears the id of one of the game (a changed copy of it), or of a place of a land, whose words it would have, plays under another. */
const playedId = (questId: string): string => (isGameQuest(questId) || isGameKey(`quest.${questId}.title`) ? `custom.${questId}` : questId);

/** Why a chapter cannot be played: the engine finds fault with it, or it shares its id with one before. */
export interface ChapterFault {
  chapter: number;
  why: 'broken' | 'twice';
}

export function faultsOf(pack: ScenarioPack): ChapterFault[] {
  const ids = pack.chapters.map((c) => playedId(c.quest.id));
  return pack.chapters.flatMap(({ quest }, chapter): ChapterFault[] => {
    if (ids.indexOf(ids[chapter]) < chapter) return [{ chapter, why: 'twice' }];
    try {
      return validateQuest(quest).length ? [{ chapter, why: 'broken' }] : [];
    } catch {
      return [{ chapter, why: 'broken' }];
    }
  });
}

export interface ListedScenario {
  pack: ScenarioPack;
  /** It cannot be played while it has any. */
  faults: ChapterFault[];
  /** It is in the library, and may be taken out of it. */
  own: boolean;
}

const isUnfinished = ({ pack, faults }: Pick<ListedScenario, 'pack' | 'faults'>) => faults.length === pack.chapters.length;

/** Whether a pack of this id would take another's place: one of the list, or a draft too unfinished to be on it. */
export const isPackId = (id: string): boolean => [...getBundledScenarios(), ...libraryPacks()].some((p) => p.id === id);

/** The bundled scenarios, and those of the library: it holds unfinished ones too, left out while no chapter of them can be played. */
export function listScenarios(): ListedScenario[] {
  const byId = new Map<string, ListedScenario>();
  for (const pack of getBundledScenarios()) byId.set(pack.id, { pack, faults: [], own: false });
  for (const pack of libraryPacks()) {
    if (isBundledCopy(pack)) continue;
    const listed = { pack, faults: faultsOf(pack), own: true };
    if (!isUnfinished(listed)) byId.set(pack.id, listed);
  }
  return [...byId.values()];
}

// ---------------------------------------------------------------- a pack from a file

/** The biggest file that is read: the browser's storage would not hold much more. */
export const PACK_FILE_MAX = 2_000_000;

/** `detail`: what the reader found wrong, in English like the editor. */
export type PackFile = { pack: ScenarioPack; error?: undefined } | { pack?: undefined; error: 'size' | 'broken' | 'unplayable'; detail?: string };

/** Reads a pack somebody made. Nothing of it is trusted, and nothing is kept yet. */
export function readPackFile(text: string): PackFile {
  if (text.length > PACK_FILE_MAX) return { error: 'size' };
  let read: ReturnType<typeof parseScenario>;
  try {
    read = parseScenario(text);
  } catch {
    return { error: 'broken' }; // lists nested so deep that nothing can copy them
  }
  const { pack, error } = read;
  if (!pack) return { error: 'broken', detail: error };
  return isUnfinished({ pack, faults: faultsOf(pack) }) ? { error: 'unplayable' } : { pack };
}

/** Keeps an imported pack in the library (false: the browser has no room for it). */
export const keepPack = (pack: ScenarioPack): boolean => upsertLibraryPack(pack).ok;

// ---------------------------------------------------------------- the pack on the table

/** What is registered now, to be taken away again. */
let active: { quests: string[]; keys: string[] } | null = null;

/** What is said with the people of the board, and what the company may answer. */
const SAID = new RegExp(`^talk\\.(any|${FOLK_IDS.join('|')})\\.`);
/** The game's own texts a scenario may put its words in place of, while it is played. */
const NAMES = new RegExp(`^(boss|msg|relic|captive|champion)\\.|^folk\\.(${FOLK_IDS.join('|')})\\.(name|title)$|${SAID.source}`);

/** Every text of a chapter by its key; an answer without words of its own, nor any the game knows, is there blank. */
function textsOf(ch: ScenarioChapter, id: string): Array<[string, LocaleText]> {
  const unsaid = talkKeys(ch.quest).answers.filter((ways) => !ways.some((k) => isGameKey(k) || !isBlank(ch.i18n.talks?.[k])));
  return [...chapterTexts(ch, id), ...unsaid.map(([own]): [string, LocaleText] => [own, { en: '', fr: '' }])];
}

/**
 * Puts all of a pack's quests and texts in the game, in place of the pack before. The names and the
 * talks are those of `chapter` (the one to be played). Returns the id it plays under.
 */
export function activateCustomScenario(pack: ScenarioPack, chapter = 0): string {
  deactivateCustomScenario();
  const words = { en: {} as Record<string, string>, fr: {} as Record<string, string> };
  const order = [...pack.chapters.filter((_, i) => i !== chapter), pack.chapters[chapter]];
  for (const ch of order) {
    const id = playedId(ch.quest.id);
    registerCustomQuest({ ...ch.quest, id });
    const played = ch === pack.chapters[chapter];
    for (const [key, val] of textsOf(ch, id)) {
      // of the other chapters only their own titles and briefings: a name or an answer may be worded otherwise there
      if (!played && !key.startsWith('quest.')) continue;
      // a scenario names what is its own, or a boss, a relic, a trigger or a villager of the game; never the interface's words, nor a creature's
      if (isGameKey(key) && !NAMES.test(key)) continue;
      // (a villager's words still to be written: better a silence than the land's)
      const en = val.en || val.fr || (SAID.test(key) ? '…' : '');
      // (a title or briefing never written: its key would be shown)
      if (en || key.startsWith(`quest.${id}.`)) {
        words.en[key] = en || (key.endsWith('.title') ? ch.quest.id : '');
        words.fr[key] = val.fr || words.en[key];
      }
    }
  }
  setI18nOverlay(words.en, 'en');
  setI18nOverlay(words.fr, 'fr');
  active = { quests: order.map((ch) => playedId(ch.quest.id)), keys: Object.keys(words.en) };
  return playedId(pack.chapters[chapter].quest.id);
}

/** Takes the pack on the table away: its quests and its words. */
export function deactivateCustomScenario(): void {
  active?.quests.forEach(unregisterCustomQuest);
  removeI18nOverlayKeys(active?.keys ?? []);
  active = null;
}

/** The pack in the game again for a quest of it that is under way, or just over. */
export function activateFor(pack: ScenarioPack, questId: string): void {
  const chapter = pack.chapters.findIndex((c) => playedId(c.quest.id) === questId);
  activateCustomScenario(pack, Math.max(0, chapter));
}

/** A new game of a chapter with the run's company; its pack is active from now on. */
export function chapterGame(pack: ScenarioPack, run: ScenarioRun, chapter: number, seed: (quest: QuestDef) => number): GameState {
  const c = run.campaign;
  const quest = questById(activateCustomScenario(pack, chapter));
  return createGame(quest, c.party, seed(quest), { difficulty: c.difficulty, blessing: c.blessing, facts: run.facts, hunt: hasCamp(pack) ? huntOf(c, quest.id) : 0 });
}
