// Loads standalone custom scenarios (the 10 bundled Studio packs + any user-created packs
// saved under `asheneditor.library`) into the runtime quest registry without touching QUESTS
// or the player's campaign save. Pure data imports only (no editor/ui or src/dev leaks).

import { getBundledScenarios } from '../../editor/core/bundledScenarios';
import { parseScenarioObject } from '../../editor/core/codec';
import { EDITOR_KEYS } from '../../editor/core/storage';
import type { ScenarioPack } from '../../editor/core/types';
import { clearI18nOverlay, setI18nOverlay } from '../i18n';
import { registerCustomQuest, unregisterCustomQuest } from './quests';

/** Returns bundled scenarios plus any valid user scenarios stored by the Level Editor. */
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
          const parsed = parseScenarioObject(item);
          if (parsed.pack && parsed.pack.chapters.length > 0 && !byId.has(parsed.pack.id)) {
            byId.set(parsed.pack.id, parsed.pack);
          }
        }
      }
    }
  } catch {
    /* ignore blocked or malformed editor storage */
  }
  return [...byId.values()];
}

const OVERLAY_PREFIX = 'custom:';

/** Registers a scenario's first chapter as a playable quest and installs its EN/FR i18n strings. */
export function activateCustomScenario(pack: ScenarioPack): string {
  const ch = pack.chapters[0];
  const id = ch.quest.id;
  registerCustomQuest(ch.quest);

  const enEntries: Record<string, string> = {};
  const frEntries: Record<string, string> = {};
  const setBoth = (key: string, val: { en: string; fr: string }) => {
    if (val.en) enEntries[key] = val.en;
    if (val.fr) frEntries[key] = val.fr;
  };
  setBoth(`quest.${id}.title`, ch.i18n.title);
  setBoth(`quest.${id}.brief`, ch.i18n.brief);
  setBoth(`quest.${id}.goal`, ch.i18n.goal);
  for (const [k, v] of Object.entries(ch.i18n.bosses ?? {})) setBoth(k, v);
  for (const [k, v] of Object.entries(ch.i18n.relics ?? {})) setBoth(k, v);
  for (const [k, v] of Object.entries(ch.i18n.messages ?? {})) setBoth(k, v);
  setI18nOverlay(enEntries, 'en');
  setI18nOverlay(frEntries, 'fr');
  return id;
}

/** Removes a custom quest from the runtime registry when exiting standalone play. */
export function deactivateCustomScenario(questId: string): void {
  unregisterCustomQuest(questId);
  clearI18nOverlay(`quest.${questId}.`);
  clearI18nOverlay(OVERLAY_PREFIX);
}
