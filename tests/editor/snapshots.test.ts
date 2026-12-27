import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBlankScenario } from '../../editor/core/grid';
import { AUTO_KEPT, deleteSnapshot, freeAutoSnapshots, listSnapshots, readSnapshot, SNAPSHOT_BUDGET, SNAPSHOT_KEYS, takeSnapshot } from '../../editor/core/snapshots';
import type { ScenarioPack } from '../../editor/core/types';

const store = new Map<string, string>();
/** Characters the browser takes in all. */
let quota = Infinity;
beforeEach(() => {
  store.clear();
  quota = Infinity;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const others = [...store].reduce((n, [key, val]) => n + (key === k ? 0 : val.length), 0);
      if (others + v.length > quota) throw new Error('QuotaExceededError');
      store.set(k, v);
    },
    removeItem: (k: string) => store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

const base = createBlankScenario();
const pack = (n: number, filler = 0): ScenarioPack => ({ ...base, author: `v${n}`, chapters: [{ ...base.chapters[0], notes: 'x'.repeat(filler) }] });
const payloads = () => [...store.keys()].filter((k) => k.startsWith(SNAPSHOT_KEYS.one)).length;

describe('editor/core/snapshots', () => {
  it('keeps a version and gives it back', () => {
    expect(takeSnapshot(pack(1), ' First ', false, 5)).toEqual({ ok: true, taken: true });
    const [s] = listSnapshots();
    expect(s).toMatchObject({ name: 'First', auto: false, at: 5, packId: base.id });
    expect(readSnapshot(s.id).pack!.author).toBe('v1');
    expect(deleteSnapshot(s.id)).toEqual([]);
    expect(payloads()).toBe(0);
    expect(readSnapshot(s.id).error).toMatch(/no longer/);
  });

  it('takes no automatic version of what has not changed, and keeps only the last ones', () => {
    takeSnapshot(pack(0), 'auto', true, 1);
    expect(takeSnapshot({ ...pack(0), updatedAt: 99 }, 'auto', true, 2)).toEqual({ ok: true, taken: false });
    takeSnapshot(pack(100), 'Named', false, 3);
    for (let i = 1; i < 30; i++) takeSnapshot(pack(i), 'auto', true, 10 + i);
    const list = listSnapshots();
    expect(list.filter((s) => s.auto)).toHaveLength(AUTO_KEPT);
    expect(list.some((s) => s.name === 'Named')).toBe(true);
    expect(list[0].at).toBe(39);
    expect(payloads()).toBe(list.length);
  });

  it('stays within its room: automatic ones go first, named ones never', () => {
    const big = Math.floor(SNAPSHOT_BUDGET / 3);
    takeSnapshot(pack(1, big), 'auto', true, 1);
    takeSnapshot(pack(2, big), 'Mine', false, 2);
    expect(takeSnapshot(pack(3, big), 'Mine too', false, 3).ok).toBe(true);
    expect(listSnapshots().map((s) => s.name)).toEqual(['Mine too', 'Mine']);
    expect(takeSnapshot(pack(4, big), 'Third', false, 4)).toMatchObject({ ok: false, reason: expect.stringMatching(/delete one/) as string });
    expect(takeSnapshot(pack(5, SNAPSHOT_BUDGET), 'Huge', false, 5)).toMatchObject({ ok: false });
    expect(listSnapshots()).toHaveLength(2);
  });

  it('makes room in a full browser, and leaves nothing behind when it cannot', () => {
    for (let i = 0; i < 4; i++) takeSnapshot(pack(i, 5000), 'auto', true, i);
    quota = [...store.values()].reduce((n, v) => n + v.length, 0) + 100;
    expect(takeSnapshot(pack(9, 5000), 'Mine', false, 9).ok).toBe(true);
    expect(listSnapshots()).toHaveLength(4);
    quota = 10;
    expect(takeSnapshot(pack(10, 5000), 'No', false, 10)).toMatchObject({ ok: false, reason: expect.stringMatching(/full/) as string });
    expect(payloads()).toBe(listSnapshots().length);
    quota = Infinity;
    expect(freeAutoSnapshots()).toBe(true);
    expect(freeAutoSnapshots()).toBe(false);
  });

  it('never throws on what it finds', () => {
    for (const bad of ['{', '[]', 'null', '{"version":1,"list":[{"id":"../x"},3]}', '{"version":2,"list":[]}']) {
      store.set(SNAPSHOT_KEYS.list, bad);
      expect(listSnapshots()).toEqual([]);
    }
    store.set(`${SNAPSHOT_KEYS.one}a`, '{"version":1,"chapters":[{}]}');
    expect(readSnapshot('a').error).toMatch(/Chapter 1/);
    vi.stubGlobal('localStorage', undefined);
    expect(takeSnapshot(pack(1), 'x', false).ok).toBe(false);
    expect(listSnapshots()).toEqual([]);
    expect(deleteSnapshot('a')).toEqual([]);
  });
});
