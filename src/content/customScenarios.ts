// Loads standalone custom scenarios (the 10 bundled Studio packs + any user-created packs
// saved under `asheneditor.library`) into the runtime quest registry without touching QUESTS
// or the player's campaign save. Pure data imports only (no editor/ui or src/dev leaks).

import { getBundledScenarios, isBundledCopy } from '../../editor/core/bundledScenarios';
import { chapterTexts, isBlank, talkKeys } from '../../editor/core/chapterTexts';
import { parseScenarioObject } from '../../editor/core/parseScenario';
import { EDITOR_KEYS } from '../../editor/core/storage';
import type { ScenarioPack } from '../../editor/core/types';
import { isGameKey, removeI18nOverlayKeys, setI18nOverlay } from '../i18n';
import { validateQuest } from '../engine/validate';
import { FOLK_IDS } from './world/folk';
import { isGameQuest, registerCustomQuest, unregisterCustomQuest } from './quests';

/** The library holds unfinished scenarios too: only a chapter the engine finds no fault with is played. */
function playable(pack: ScenarioPack): boolean {
  try {
    return validateQuest(pack.chapters[0].quest).length === 0;
  } catch {
    return false;
  }
}

/** Returns bundled scenarios plus any playable user scenarios stored by the Level Editor. */
export function listCustomScenarios(): ScenarioPack[] {
  const bundled = getBundledScenarios();
  const byId = new Map<string, ScenarioPack>();
  for (const p of bundled) byId.set(p.id, p);
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(EDITOR_KEYS.library) : null;
    if (raw) {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr)) {
        for (const item of arr) {
          const { pack } = parseScenarioObject(item);
          if (pack && !isBundledCopy(pack) && playable(pack)) byId.set(pack.id, pack);
        }
      }
    }
  } catch {
    /* ignore blocked or malformed editor storage */
  }
  return [...byId.values()];
}

/** What is said with the people of the board, and what the company may answer. */
const SAID = new RegExp(`^talk\\.(any|${FOLK_IDS.join('|')})\\.`);
/** The game's own texts a scenario may put its words in place of, while it is played. */
const NAMES = new RegExp(`^(boss|msg|relic|captive|champion)\\.|^folk\\.(${FOLK_IDS.join('|')})\\.(name|title)$|${SAID.source}`);

const activeOverlayKeys = new Map<string, string[]>();

/** Registers a scenario's first chapter as a playable quest and installs its EN/FR i18n strings. */
export function activateCustomScenario(pack: ScenarioPack): string {
  const ch = pack.chapters[0];
  // one that bears the id of a quest of the game (a changed copy of it) plays under another
  const id = isGameQuest(ch.quest.id) ? `custom.${ch.quest.id}` : ch.quest.id;
  registerCustomQuest({ ...ch.quest, id });

  const enEntries: Record<string, string> = {};
  const frEntries: Record<string, string> = {};
  const keys: string[] = [];
  // an answer without words of its own is one the game knows, or still to be written
  const unsaid = talkKeys(ch.quest).answers.filter((ways) => !ways.some((k) => isGameKey(k) || !isBlank(ch.i18n.talks?.[k])));
  for (const [key, val] of [...chapterTexts(ch, id), ...unsaid.map(([own]) => [own, { en: '', fr: '' }] as const)]) {
    // a scenario names what is its own, or a boss, a relic, a trigger or a villager of the game; never the interface's words
    if (isGameKey(key) && !NAMES.test(key)) continue;
    // (a villager's words still to be written: better a silence than the vale's)
    const enVal = val.en || (SAID.test(key) ? val.fr || '…' : '');
    const frVal = val.fr || enVal;
    if (enVal) enEntries[key] = enVal;
    if (frVal) frEntries[key] = frVal;
    if (enVal || frVal) keys.push(key);
  }
  setI18nOverlay(enEntries, 'en');
  setI18nOverlay(frEntries, 'fr');
  activeOverlayKeys.set(id, keys);
  return id;
}

/** Removes a custom quest and its registered i18n keys when exiting standalone play. */
export function deactivateCustomScenario(questId: string): void {
  unregisterCustomQuest(questId);
  const keys = activeOverlayKeys.get(questId);
  if (keys) {
    removeI18nOverlayKeys(keys);
    activeOverlayKeys.delete(questId);
  }
}
