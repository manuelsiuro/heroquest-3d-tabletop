// The scenario library in the browser's storage: the editor fills it, the game lists and plays it.
// It never touches the game's own saves (`ashenvaults.*`).

import { getBundledScenarios, isBundledCopy } from './bundled';
import type { ScenarioPack } from './pack';
import { parseScenarioObject } from './parseScenario';

export const LIBRARY_KEYS = { library: 'asheneditor.library', seeded: 'asheneditor.seeded' } as const;

/** Bump it when the bundled scenarios change: the library's copies nobody edited are replaced. */
const SEED = 'v3';

export function getStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** False: the browser's storage refuses, or there is none. */
export function savePlain(key: string, text: string): boolean {
  const store = getStore();
  if (!store) return false;
  try {
    store.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/** The library as stored: the packs that can be read, and the entries that cannot (kept as they are, never shown). */
function readLibrary(store: Storage): { packs: ScenarioPack[]; unread: unknown[] } {
  const packs: ScenarioPack[] = [];
  const unread: unknown[] = [];
  try {
    const list = JSON.parse(store.getItem(LIBRARY_KEYS.library) ?? '[]') as unknown;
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

/** The packs of the library that can be read. */
export function libraryPacks(): ScenarioPack[] {
  const store = getStore();
  return store ? readLibrary(store).packs : [];
}

/** The library after a change: `packs` as saved, or as they still are when the browser's storage refuses. */
function changeLibrary(change: (packs: ScenarioPack[]) => ScenarioPack[]): { packs: ScenarioPack[]; ok: boolean } {
  const store = getStore();
  if (!store) return { packs: change(getBundledScenarios()), ok: false };
  const { packs, unread } = readLibrary(store);
  const next = change(packs);
  try {
    store.setItem(LIBRARY_KEYS.library, JSON.stringify([...next, ...unread]));
    return { packs: next, ok: true };
  } catch {
    return { packs, ok: false };
  }
}

const withBundled = (packs: ScenarioPack[]) => [...packs, ...getBundledScenarios().filter((b) => !packs.some((p) => p.id === b.id))];

export function loadLibrary(): ScenarioPack[] {
  const store = getStore();
  if (!store) return getBundledScenarios();
  if (store.getItem(LIBRARY_KEYS.seeded) === SEED) return readLibrary(store).packs;
  const { packs, ok } = changeLibrary((now) => withBundled(now.filter((p) => !isBundledCopy(p))));
  if (ok) savePlain(LIBRARY_KEYS.seeded, SEED);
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
