// What the editor alone keeps in the browser, under `asheneditor.*`: the open scenario and the preferences
// (the library, which the game reads too: src/scenario/library.ts).

import { getStore, savePlain } from '../../src/scenario/library';
import type { ScenarioPack } from '../../src/scenario/pack';
import { parseScenario } from '../../src/scenario/parseScenario';
import type { LayerFlags, ViewMode } from './types';

export const EDITOR_KEYS = {
  active: 'asheneditor.active',
  prefs: 'asheneditor.prefs',
  /** An active scenario that could not be read, kept as it was. */
  refused: 'asheneditor.refused',
} as const;

export interface EditorPrefs {
  viewMode: ViewMode;
  layers: Partial<LayerFlags>;
  quality: 'low' | 'medium' | 'high';
  workLight: boolean;
  showFog: boolean;
  /** Kinds of objects the outliner hides or locks. */
  hidden: readonly string[];
  locked: readonly string[];
  minimap: boolean;
  /** The names beside the tools; unset: by the window's width. */
  toolNames?: boolean;
  /** The last place (lastPlace.ts): `chapter` is one of the scenario `pack`. */
  pack: string;
  chapter: number;
  tab: string;
  tool: string;
}

/** The scenario open last time. When its text can no longer be read, why, and the text is set aside: the next autosave would replace it. */
export function loadActiveScenario(): { pack?: ScenarioPack; error?: string } {
  try {
    const store = getStore();
    const raw = store?.getItem(EDITOR_KEYS.active);
    if (!store || !raw) return {};
    const res = parseScenario(raw);
    if (res.error) store.setItem(EDITOR_KEYS.refused, raw);
    return res;
  } catch {
    return {};
  }
}

export const saveActiveScenario = (pack: ScenarioPack) => savePlain(EDITOR_KEYS.active, JSON.stringify({ ...pack, updatedAt: Date.now() }));

export function loadPrefs(): Partial<EditorPrefs> {
  try {
    const raw = getStore()?.getItem(EDITOR_KEYS.prefs);
    if (!raw) return {};
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Partial<EditorPrefs>) : {};
  } catch {
    return {};
  }
}

export const savePrefs = (prefs: EditorPrefs) => savePlain(EDITOR_KEYS.prefs, JSON.stringify(prefs));
