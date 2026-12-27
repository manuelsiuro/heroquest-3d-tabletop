// Safe localStorage persistence strictly under `asheneditor.*` (never touches `ashenvaults.*`).

import { getBundledScenarios, isBundledCopy } from './bundledScenarios';
import { parseScenario, parseScenarioObject } from './parseScenario';
import type { LayerFlags, ScenarioPack, ViewMode } from './types';

export const EDITOR_KEYS = {
  library: 'asheneditor.library',
  active: 'asheneditor.active',
  prefs: 'asheneditor.prefs',
  seeded: 'asheneditor.seeded',
  /** An active scenario that could not be read, kept as it was. */
  refused: 'asheneditor.refused',
} as const;

/** Bump it when the bundled scenarios change: the library's copies nobody edited are replaced. */
const SEED = 'v2';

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
}

export function getStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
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

function savePlain(key: string, text: string): boolean {
  try {
    getStore()?.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

export const saveActiveScenario = (pack: ScenarioPack) => savePlain(EDITOR_KEYS.active, JSON.stringify({ ...pack, updatedAt: Date.now() }));

/** The library as stored: the packs that can be read, and the entries that cannot (kept as they are, never shown). */
function readLibrary(store: Storage): { packs: ScenarioPack[]; unread: unknown[] } {
  const packs: ScenarioPack[] = [];
  const unread: unknown[] = [];
  try {
    const list = JSON.parse(store.getItem(EDITOR_KEYS.library) ?? '[]') as unknown;
    for (const item of Array.isArray(list) ? list : []) {
      const { pack } = parseScenarioObject(item);
      if (pack) packs.push(pack);
      else unread.push(item);
    }
  } catch {
    // not JSON: nothing to keep
  }
  return { packs, unread };
}

/** The library after a change: `packs` as saved, or as they still are when the browser's storage refuses. */
function changeLibrary(change: (packs: ScenarioPack[]) => ScenarioPack[]): { packs: ScenarioPack[]; ok: boolean } {
  const store = getStore();
  if (!store) return { packs: change(getBundledScenarios()), ok: false };
  const { packs, unread } = readLibrary(store);
  const next = change(packs);
  try {
    store.setItem(EDITOR_KEYS.library, JSON.stringify([...next, ...unread]));
    return { packs: next, ok: true };
  } catch {
    return { packs, ok: false };
  }
}

const withBundled = (packs: ScenarioPack[]) => [...packs, ...getBundledScenarios().filter((b) => !packs.some((p) => p.id === b.id))];

export function loadLibrary(): ScenarioPack[] {
  const store = getStore();
  if (!store) return getBundledScenarios();
  if (store.getItem(EDITOR_KEYS.seeded) === SEED) return readLibrary(store).packs;
  const { packs, ok } = changeLibrary((now) => withBundled(now.filter((p) => !isBundledCopy(p))));
  if (ok) savePlain(EDITOR_KEYS.seeded, SEED);
  return packs;
}

export function restoreBundledLibrary(): { packs: ScenarioPack[]; added: number; ok: boolean } {
  const before = loadLibrary().length;
  const res = changeLibrary(withBundled);
  return { ...res, added: res.packs.length - before };
}

/** Adds the pack to the library, or replaces the one with its id. */
export const upsertLibraryPack = (pack: ScenarioPack) => changeLibrary((packs) => [{ ...pack, updatedAt: Date.now() }, ...packs.filter((p) => p.id !== pack.id)]);

export const deleteLibraryPack = (id: string) => changeLibrary((packs) => packs.filter((p) => p.id !== id));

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
