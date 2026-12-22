// Safe localStorage persistence strictly under `asheneditor.*` (never touches `ashenvaults.*`).

import { getBundledScenarios } from './bundledScenarios';
import { parseScenario, parseScenarioObject } from './parseScenario';
import type { LayerFlags, ScenarioPack, ViewMode } from './types';

export const EDITOR_KEYS = {
  library: 'asheneditor.library',
  active: 'asheneditor.active',
  prefs: 'asheneditor.prefs',
  seeded: 'asheneditor.seeded',
} as const;

export interface EditorPrefs {
  viewMode: ViewMode;
  layers: Partial<LayerFlags>;
  quality: 'low' | 'medium' | 'high';
  workLight: boolean;
  showFog: boolean;
}

function getStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadActiveScenario(): ScenarioPack | null {
  try {
    const raw = getStore()?.getItem(EDITOR_KEYS.active);
    if (!raw) return null;
    const res = parseScenario(raw);
    return res.pack ?? null;
  } catch {
    return null;
  }
}

export function saveActiveScenario(pack: ScenarioPack): boolean {
  try {
    getStore()?.setItem(EDITOR_KEYS.active, JSON.stringify({ ...pack, updatedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

function readRawLibrary(store: Storage): ScenarioPack[] {
  try {
    const raw = store.getItem(EDITOR_KEYS.library);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: ScenarioPack[] = [];
    for (const item of arr) {
      const res = parseScenarioObject(item);
      if (res.pack) out.push(res.pack);
    }
    return out;
  } catch {
    return [];
  }
}

export function loadLibrary(): ScenarioPack[] {
  const store = getStore();
  if (!store) return [];
  try {
    const existing = readRawLibrary(store);
    if (store.getItem(EDITOR_KEYS.seeded) !== 'v1') {
      const seen = new Set(existing.map((p) => p.id));
      const missing = getBundledScenarios().filter((p) => !seen.has(p.id));
      const merged = [...existing, ...missing];
      saveLibrary(merged);
      store.setItem(EDITOR_KEYS.seeded, 'v1');
      return merged;
    }
    return existing;
  } catch {
    return [];
  }
}

export function restoreBundledLibrary(): { packs: ScenarioPack[]; added: number; ok: boolean } {
  const store = getStore();
  if (!store) return { packs: getBundledScenarios(), added: 10, ok: false };
  const existing = readRawLibrary(store);
  const seen = new Set(existing.map((p) => p.id));
  const missing = getBundledScenarios().filter((p) => !seen.has(p.id));
  if (missing.length === 0) return { packs: existing, added: 0, ok: true };
  const next = [...existing, ...missing];
  const ok = saveLibrary(next);
  try {
    store.setItem(EDITOR_KEYS.seeded, 'v1');
  } catch {
    // ignore
  }
  return { packs: ok ? next : existing, added: ok ? missing.length : 0, ok };
}

export function saveLibrary(packs: ScenarioPack[]): boolean {
  try {
    getStore()?.setItem(EDITOR_KEYS.library, JSON.stringify(packs));
    return true;
  } catch {
    return false;
  }
}

export function tryUpsertLibraryPack(pack: ScenarioPack): { packs: ScenarioPack[]; ok: boolean } {
  const stamped: ScenarioPack = { ...pack, updatedAt: Date.now() };
  const list = loadLibrary().filter((p) => p.id !== stamped.id);
  const next = [stamped, ...list];
  const ok = saveLibrary(next);
  return { packs: ok ? next : loadLibrary(), ok };
}

export function upsertLibraryPack(pack: ScenarioPack): ScenarioPack[] {
  return tryUpsertLibraryPack(pack).packs;
}

export function tryDeleteLibraryPack(id: string): { packs: ScenarioPack[]; ok: boolean } {
  const next = loadLibrary().filter((p) => p.id !== id);
  const ok = saveLibrary(next);
  return { packs: ok ? next : loadLibrary(), ok };
}

export function deleteLibraryPack(id: string): ScenarioPack[] {
  return tryDeleteLibraryPack(id).packs;
}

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

export function savePrefs(prefs: EditorPrefs): boolean {
  try {
    getStore()?.setItem(EDITOR_KEYS.prefs, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}
