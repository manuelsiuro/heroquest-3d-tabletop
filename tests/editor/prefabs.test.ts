import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copyOf, mirroredPiece, turnedRight } from '../../editor/core/fragment';
import { lay } from '../../editor/core/laying';
import { createBlankChapter, resizeMap } from '../../editor/core/grid';
import { allPrefabs, deletePrefab, exportPrefabs, importPrefabs, ownPrefabs, PREFAB_KEY, renamePrefab, savePrefab } from '../../editor/core/prefabs';
import { READY_PIECES } from '../../editor/core/readyPieces';
import type { ScenarioChapter } from '../../src/scenario/pack';
import { validateQuest } from '../../src/engine/validate';

const store = new Map<string, string>();
let full = false;
beforeEach(() => {
  store.clear();
  full = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new Error('QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** The blank chapter with rock all round, big enough for any piece beside it. */
const wide = (): ScenarioChapter => {
  const c = createBlankChapter('t');
  return { ...c, quest: resizeMap(c.quest, 60, 40, { anchor: 'nw' }) };
};

describe('the pieces that come with the editor', () => {
  it('are at least a dozen, each under its own id', () => {
    expect(READY_PIECES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(READY_PIECES.map((p) => p.id)).size).toBe(READY_PIECES.length);
  });

  for (const p of READY_PIECES)
    it(`${p.name} passes the game's checks when laid, turned all ways and mirrored`, () => {
      let f = p.fragment;
      for (let turn = 0; turn < 8; turn++) {
        if (turn === 4) f = mirroredPiece(p.fragment);
        const res = lay(wide(), f, 24, 20, { over: false, join: true });
        expect(res.reason).toBeUndefined();
        expect(validateQuest(res.chapter!.quest), `turn ${turn}`).toEqual([]);
        expect(res.notes, `turn ${turn}`).toEqual(['a corridor was dug to it']);
        f = turnedRight(f);
      }
    });

  it('can be laid one after the other on one map', () => {
    let c = wide();
    c = { ...c, quest: resizeMap(c.quest, 120, 60, { anchor: 'nw' }) };
    READY_PIECES.forEach((p, i) => {
      const res = lay(c, p.fragment, 20 + (i % 7) * 13, 4 + Math.floor(i / 7) * 16, { over: false, join: true });
      expect(res.reason, p.name).toBeUndefined();
      c = res.chapter!;
      expect(validateQuest(c.quest), p.name).toEqual([]);
    });
  });
});

describe('the author’s own pieces', () => {
  it('are kept, renamed, deleted, exported and imported', () => {
    const c = createBlankChapter('t');
    const f = copyOf(c, { kind: 'room', letter: 'B' })!;
    expect(savePrefab('  My crypt ', f)).toBe(true);
    const [mine] = ownPrefabs();
    expect(mine.name).toBe('My crypt');
    expect(mine.fragment).toEqual(JSON.parse(JSON.stringify(f)));
    renamePrefab(mine.id, 'Other');
    const file = exportPrefabs(ownPrefabs());
    deletePrefab(mine.id);
    expect(ownPrefabs()).toEqual([]);
    expect(importPrefabs(file)).toEqual({ added: 1 });
    expect(ownPrefabs()[0]).toMatchObject({ name: 'Other', fragment: mine.fragment });
    expect(allPrefabs()).toHaveLength(READY_PIECES.length + 1);
  });

  it('never throw, whatever is stored, and keep what cannot be read', () => {
    for (const bad of ['', '{', '[]', '7', '{"version":2,"pieces":[]}', '{"version":1,"pieces":{}}']) {
      store.set(PREFAB_KEY, bad);
      expect(ownPrefabs()).toEqual([]);
    }
    const broken = { id: 'x', name: 'x', quest: { map: ['AA'], biome: 'gate', start: [], doors: [], monsters: [{ type: 'dragon', x: 0, y: 0 }], chests: [], furniture: [], traps: [] } };
    store.set(PREFAB_KEY, JSON.stringify({ version: 1, pieces: [broken, null, 4] }));
    expect(ownPrefabs()).toEqual([]);
    savePrefab('ok', READY_PIECES[0].fragment);
    expect(ownPrefabs()).toHaveLength(1);
    expect((JSON.parse(store.get(PREFAB_KEY)!) as { pieces: unknown[] }).pieces).toHaveLength(4);
  });

  it('refuse a hostile file with the place of the fault, and a full storage', () => {
    expect(importPrefabs('nope').error).toMatch(/no JSON/);
    expect(importPrefabs('{"pieces":[]}').error).toMatch(/no file of map pieces/);
    const bad = JSON.parse(exportPrefabs(READY_PIECES.slice(0, 2))) as { pieces: Array<{ quest: { monsters: Array<{ x: number }> } }> };
    bad.pieces[1].quest.monsters[0].x = 400;
    expect(importPrefabs(JSON.stringify(bad)).error).toBe('Piece 2: “Barracks”: monster 1: x must be a whole number, 0 to 7');
    expect(ownPrefabs()).toEqual([]);
    full = true;
    expect(importPrefabs(exportPrefabs(READY_PIECES)).error).toMatch(/full/);
    expect(savePrefab('a', READY_PIECES[0].fragment)).toBe(false);
  });
});
