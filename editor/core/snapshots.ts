// Versions of a scenario kept aside: those the author names, and those taken before something big. Each lies
// under its own key and only a short list is read to show them, for a scenario may be large. They share the
// browser's few megabytes with the scenario itself, so they are bounded, and the automatic ones go first.

import { parseScenario } from '../../src/scenario/parseScenario';
import { isRaw } from '../../src/scenario/questSchema';
import { getStore } from '../../src/scenario/library';
import type { ScenarioPack } from '../../src/scenario/pack';

export const SNAPSHOT_KEYS = { list: 'asheneditor.snapshots', one: 'asheneditor.snapshot.' } as const;

export interface Snapshot {
  id: string;
  packId: string;
  /** The scenario's title then. */
  title: string;
  name: string;
  auto: boolean;
  at: number;
  /** Characters it takes. */
  size: number;
}

/** What all of them may take together, in characters (a browser gives some five million in all), and how many automatic ones are kept. */
export const SNAPSHOT_BUDGET = 1_600_000;
export const AUTO_KEPT = 12;

const isSnapshot = (v: unknown): v is Snapshot =>
  isRaw(v) && typeof v.id === 'string' && /^[\w-]+$/.test(v.id) && typeof v.packId === 'string' && typeof v.title === 'string' && typeof v.name === 'string' && typeof v.auto === 'boolean' && Number.isFinite(v.at) && Number.isFinite(v.size);

/** Every version kept, the newest first. */
export function listSnapshots(): Snapshot[] {
  try {
    const raw = JSON.parse(getStore()?.getItem(SNAPSHOT_KEYS.list) ?? 'null') as unknown;
    if (!isRaw(raw) || raw.version !== 1 || !Array.isArray(raw.list)) return [];
    return raw.list.filter(isSnapshot).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

function writeList(store: Storage, list: Snapshot[]): boolean {
  try {
    store.setItem(SNAPSHOT_KEYS.list, JSON.stringify({ version: 1, list }));
    return true;
  } catch {
    return false;
  }
}

/** Takes versions away: first from the list, so that nothing listed is ever missing. */
function drop(store: Storage, list: Snapshot[], ids: ReadonlySet<string>): Snapshot[] {
  if (!ids.size) return list;
  const next = list.filter((s) => !ids.has(s.id));
  if (!writeList(store, next)) return list;
  for (const id of ids) store.removeItem(SNAPSHOT_KEYS.one + id);
  return next;
}

const oldestAuto = (list: Snapshot[]) => list.filter((s) => s.auto).at(-1);

/** Keeps the scenario as it is now under a name. An automatic one is skipped when nothing changed since the last. */
export function takeSnapshot(pack: ScenarioPack, name: string, auto: boolean, now = Date.now()): { ok: boolean; taken: boolean; reason?: string } {
  const store = getStore();
  if (!store) return { ok: false, taken: false, reason: 'the browser’s storage is blocked' };
  try {
    // the time of the last edit would make every version look new
    const text = JSON.stringify({ ...pack, updatedAt: 0 });
    if (text.length > SNAPSHOT_BUDGET) return { ok: false, taken: false, reason: 'the scenario is too large to keep versions of' };
    let list = listSnapshots();
    const last = list.find((s) => s.packId === pack.id);
    if (auto && last && last.size === text.length && store.getItem(SNAPSHOT_KEYS.one + last.id) === text) return { ok: true, taken: false };
    const room = () => list.reduce((n, s) => n + s.size, 0) + text.length <= SNAPSHOT_BUDGET;
    while (!room() || (auto && list.filter((s) => s.auto).length >= AUTO_KEPT)) {
      const old = oldestAuto(list);
      if (!old) return { ok: false, taken: false, reason: 'the versions you named fill the room there is: delete one' };
      const next = drop(store, list, new Set([old.id]));
      if (next === list) return { ok: false, taken: false, reason: 'the browser’s storage is full' };
      list = next;
    }
    const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    for (;;) {
      try {
        store.setItem(SNAPSHOT_KEYS.one + id, text);
        break;
      } catch {
        // full: the oldest automatic one makes room
        const old = oldestAuto(list);
        const next = old && drop(store, list, new Set([old.id]));
        if (!next || next === list) return { ok: false, taken: false, reason: 'the browser’s storage is full' };
        list = next;
      }
    }
    if (writeList(store, [{ id, packId: pack.id, title: pack.title.en || pack.id, name: name.trim() || 'Untitled', auto, at: now, size: text.length }, ...list])) return { ok: true, taken: true };
    store.removeItem(SNAPSHOT_KEYS.one + id);
    return { ok: false, taken: false, reason: 'the browser’s storage is full' };
  } catch {
    return { ok: false, taken: false, reason: 'the browser’s storage is blocked' };
  }
}

/** A version read back, checked like any file. */
export function readSnapshot(id: string): { pack?: ScenarioPack; error?: string } {
  try {
    const text = getStore()?.getItem(SNAPSHOT_KEYS.one + id);
    if (!text) return { error: 'This version is no longer there.' };
    return parseScenario(text);
  } catch {
    return { error: 'The browser’s storage is blocked.' };
  }
}

export function deleteSnapshot(id: string): Snapshot[] {
  try {
    const store = getStore();
    return store ? drop(store, listSnapshots(), new Set([id])) : [];
  } catch {
    return listSnapshots();
  }
}

/** Gives the automatic versions' room back, when the scenario itself no longer fits. True when there were any. */
export function freeAutoSnapshots(): boolean {
  try {
    const store = getStore();
    const list = listSnapshots();
    const autos = new Set(list.filter((s) => s.auto).map((s) => s.id));
    return Boolean(store && autos.size && drop(store, list, autos).length < list.length);
  } catch {
    return false;
  }
}
