import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../helpers';
import { listScenarios } from '../../src/scenario/customScenarios';
import { getBundledScenarios } from '../../src/scenario/bundled';
import { createBlankScenario } from '../../editor/core/grid';
import { EDITOR_KEYS, loadActiveScenario, saveActiveScenario } from '../../editor/core/storage';
import { LIBRARY_KEYS, deleteLibraryPack, loadLibrary, restoreBundledLibrary, upsertLibraryPack } from '../../src/scenario/library';

let store: Map<string, string>;
let full = false;
const stored = () => JSON.parse(store.get(LIBRARY_KEYS.library)!) as Array<{ id: string }>;

beforeEach(() => {
  full = false;
  store = memoryStorage(() => !full);
});

describe('editor/core/storage', () => {
  it('seeds the library once, and restores deleted starter packs beside the user’s', () => {
    expect(loadLibrary()).toHaveLength(getBundledScenarios().length);
    upsertLibraryPack({ ...createBlankScenario(), id: 'mine' });
    deleteLibraryPack('pack_watchfire_gate');
    const ids = loadLibrary().map((p) => p.id);
    expect(ids).toContain('mine');
    expect(ids).not.toContain('pack_watchfire_gate');

    const restored = restoreBundledLibrary();
    expect(restored.added).toBe(1);
    expect(restored.packs).toHaveLength(getBundledScenarios().length + 1);
    expect(restoreBundledLibrary().added).toBe(0);
  });

  it('replaces the starter packs of an older version, but not those the user saved', () => {
    const [a, b, ...rest] = getBundledScenarios();
    const old = { ...a, title: { en: 'Old', fr: 'Vieux' } };
    const edited = { ...b, title: { en: 'Mine', fr: 'À moi' }, updatedAt: b.updatedAt + 1e6 };
    store.set(LIBRARY_KEYS.library, JSON.stringify([old, edited, ...rest]));
    store.set(LIBRARY_KEYS.seeded, 'v1');
    // the game may be opened before the editor
    const inGame = listScenarios().map((x) => x.pack);
    expect(inGame.find((p) => p.id === a.id)!.title.en).toBe(a.title.en);
    expect(inGame.find((p) => p.id === b.id)!.title.en).toBe('Mine');
    const lib = loadLibrary();
    expect(lib).toHaveLength(getBundledScenarios().length);
    expect(lib.find((p) => p.id === a.id)!.title.en).toBe(a.title.en);
    expect(lib.find((p) => p.id === b.id)!.title.en).toBe('Mine');
  });

  it('never drops what it cannot read', () => {
    store.set(LIBRARY_KEYS.library, JSON.stringify([{ id: 'broken', version: 9 }]));
    loadLibrary();
    upsertLibraryPack({ ...createBlankScenario(), id: 'mine' });
    expect(stored().map((p) => p.id)).toEqual(expect.arrayContaining(['broken', 'mine']));
    expect(loadLibrary().some((p) => p.id === 'broken')).toBe(false);

    saveActiveScenario(createBlankScenario());
    expect(loadActiveScenario().pack).toBeDefined();
    store.set(EDITOR_KEYS.active, '{"version":1,"chapters":[{}]}');
    expect(loadActiveScenario().error).toMatch(/Chapter 1/);
    expect(store.get(EDITOR_KEYS.refused)).toBe('{"version":1,"chapters":[{}]}');
  });

  it('says so when the browser’s storage is full', () => {
    loadLibrary();
    full = true;
    const res = upsertLibraryPack({ ...createBlankScenario(), id: 'mine' });
    expect(res.ok).toBe(false);
    expect(res.packs).toHaveLength(getBundledScenarios().length);
  });

  it('says so when the browser gives no storage at all', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(saveActiveScenario(createBlankScenario())).toBe(false);
    vi.unstubAllGlobals();
  });

  it('offers the player no unfinished scenario', () => {
    const wip = createBlankScenario();
    wip.chapters[0].quest.start = [];
    const cut = createBlankScenario();
    cut.chapters[0].quest.exit = undefined;
    const fine = createBlankScenario();
    store.set(LIBRARY_KEYS.library, JSON.stringify([wip, cut, fine]));
    const ids = listScenarios().map((x) => x.pack).map((p) => p.id);
    expect(ids).toContain(fine.id);
    expect(ids).not.toContain(wip.id);
    expect(ids).not.toContain(cut.id);
  });
});
