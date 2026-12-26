// Loads standalone custom scenarios (the 10 bundled Studio packs + any user-created packs
// saved under `asheneditor.library`) into the runtime quest registry without touching QUESTS
// or the player's campaign save. Pure data imports only (no editor/ui or src/dev leaks).

import { getBundledScenarios, isBundledCopy } from '../../editor/core/bundledScenarios';
import { parseScenarioObject } from '../../editor/core/parseScenario';
import { EDITOR_KEYS } from '../../editor/core/storage';
import type { ScenarioPack } from '../../editor/core/types';
import { hasKey, removeI18nOverlayKeys, setI18nOverlay } from '../i18n';
import { validateQuest } from '../engine/validate';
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
  const setBoth = (key: string, val: { en: string; fr: string }) => {
    // a scenario names what is its own, or a boss, a relic or a trigger of the game; never the interface's words
    if (hasKey(key) && !/^(boss|msg|relic|captive|champion)\./.test(key)) return;
    const enVal = val.en || '';
    const frVal = val.fr || enVal;
    if (enVal) enEntries[key] = enVal;
    if (frVal) frEntries[key] = frVal;
    if (enVal || frVal) keys.push(key);
  };
  setBoth(`quest.${id}.title`, ch.i18n.title);
  setBoth(`quest.${id}.brief`, ch.i18n.brief);
  setBoth(`quest.${id}.goal`, ch.i18n.goal);
  for (const [k, v] of Object.entries(ch.i18n.bosses ?? {})) setBoth(k, v);
  for (const [k, v] of Object.entries(ch.i18n.relics ?? {})) setBoth(`relic.${k}`, v);
  for (const [k, v] of Object.entries(ch.i18n.messages ?? {})) setBoth(k, v);
  for (const [k, v] of Object.entries(ch.i18n.captives ?? {})) setBoth(`captive.${k}`, v);
  for (const [k, v] of Object.entries(ch.i18n.champions ?? {})) setBoth(`champion.${k}`, v);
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
