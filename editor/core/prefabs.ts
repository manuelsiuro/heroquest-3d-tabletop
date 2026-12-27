// The library of ready pieces: those that come with the editor, and the author's own, kept in the browser.

import { parseFragment, type Fragment } from './fragment';
import { isRaw } from '../../src/scenario/questSchema';
import { READY_PIECES, type Prefab } from './readyPieces';
import { getStore } from '../../src/scenario/library';

export type { Prefab } from './readyPieces';

export const PREFAB_KEY = 'asheneditor.prefabs';

/** One piece as stored or exported, or what is wrong with it. */
function parsePrefab(raw: unknown): { prefab?: Prefab; error?: string } {
  if (!isRaw(raw)) return { error: 'it is no piece' };
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : 'Unnamed piece';
  const { fragment, error } = parseFragment(raw);
  if (!fragment) return { error: `“${name}”: ${error}` };
  return { prefab: { id: typeof raw.id === 'string' && raw.id ? raw.id : '', name, hint: typeof raw.hint === 'string' ? raw.hint.slice(0, 200) : '', fragment } };
}

const flat = ({ id, name, hint, fragment }: Prefab) => ({ id, name, hint, quest: fragment.quest, texts: fragment.texts });

/** The author's pieces, and what is stored among them that cannot be read (kept as it is). */
function readOwn(): { own: Prefab[]; unread: unknown[] } {
  const own: Prefab[] = [];
  const unread: unknown[] = [];
  try {
    const raw = JSON.parse(getStore()?.getItem(PREFAB_KEY) ?? 'null') as unknown;
    if (isRaw(raw) && raw.version === 1 && Array.isArray(raw.pieces))
      for (const item of raw.pieces) {
        const { prefab } = parsePrefab(item);
        if (prefab?.id && !own.some((p) => p.id === prefab.id)) own.push(prefab);
        else unread.push(item);
      }
  } catch {
    // not JSON, or no storage: nothing to keep
  }
  return { own, unread };
}

export const ownPrefabs = (): Prefab[] => readOwn().own;
export const allPrefabs = (): Prefab[] => [...ownPrefabs(), ...READY_PIECES];

function changeOwn(change: (own: Prefab[]) => Prefab[]): boolean {
  const store = getStore();
  if (!store) return false;
  const { own, unread } = readOwn();
  try {
    store.setItem(PREFAB_KEY, JSON.stringify({ version: 1, pieces: [...change(own).map(flat), ...unread] }));
    return true;
  } catch {
    return false;
  }
}

const freshId = () => `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Keeps a piece under a name; false when the browser has no room. */
export const savePrefab = (name: string, fragment: Fragment, hint = ''): boolean => changeOwn((own) => [{ id: freshId(), name: name.trim() || 'Unnamed piece', hint, fragment }, ...own]);
export const renamePrefab = (id: string, name: string): boolean => changeOwn((own) => own.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)));
export const deletePrefab = (id: string): boolean => changeOwn((own) => own.filter((p) => p.id !== id));

export const exportPrefabs = (list: readonly Prefab[]): string => JSON.stringify({ kind: 'ashen-vaults-pieces', version: 1, pieces: list.map(flat) }, null, 1);

/** Pieces read from an exported file, each checked; the first fault refuses the file whole. */
export function importPrefabs(text: string): { added?: number; error?: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    return { error: `This is no JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!isRaw(raw) || raw.kind !== 'ashen-vaults-pieces' || raw.version !== 1 || !Array.isArray(raw.pieces)) return { error: 'This is no file of map pieces.' };
  const list: Prefab[] = [];
  for (let i = 0; i < raw.pieces.length; i++) {
    const { prefab, error } = parsePrefab(raw.pieces[i]);
    if (!prefab) return { error: `Piece ${i + 1}: ${error}` };
    list.push({ ...prefab, id: `${freshId()}-${i}` });
  }
  if (!list.length) return { error: 'The file holds no pieces.' };
  return changeOwn((own) => [...list, ...own]) ? { added: list.length } : { error: 'Not saved: the browser’s storage is full or blocked.' };
}
