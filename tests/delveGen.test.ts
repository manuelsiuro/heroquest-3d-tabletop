// Regressions of the delve floor generator and of what the validator checks on its floors.

import { describe, expect, it } from 'vitest';
import { delveId, parseDelveId, type DelveSize } from '../src/content/delve/spec';
import { questById } from '../src/content/quests';
import { buildBoard, DIR_OF } from '../src/engine/board';
import { DX, DY, type QuestDef } from '../src/engine/types';
import { progressReach, questGround } from '../src/engine/reach';
import { validateQuest } from '../src/engine/validate';

/** Whether the company reaches the Deep Warden with every locked and sealed door held shut (and no secret found). */
function wardenInTheClear(q: QuestDef): boolean {
  const shut: QuestDef = { ...q, doors: q.doors.map((d) => (d.lock || d.rune ? { ...d, secret: true } : d)) };
  const b = buildBoard(shut);
  const warden = q.monsters.find((m) => m.boss)!;
  return progressReach(shut, b, questGround(shut, b), false, true).reach[warden.y * b.w + warden.x] === 1;
}

const lastFloors = (size: DelveSize, floors: number, seeds: number) => Array.from({ length: seeds }, (_, k) => delveId({ size, floors, floor: floors - 1, seed: k + 1 }));

describe('delve generator regressions', () => {
  it('on the last floor (a one-floor delve too) no lock or seal stands across the way to the warden', () => {
    const ids = [
      // a throne floor whose warden is not in its first throne room (its room was taken for a locked vault)
      'delve-long-2-1-42',
      'delve-long-2-1-47',
      'delve-long-2-1-68',
      'delve-long-3-2-63',
      'delve-huge-3-2-30',
      'delve-shapes-2-1-2',
      // one-floor delves (doors.ts did not count them as last floors)
      'delve-long-1-0-1',
      'delve-long-1-0-2',
      'delve-huge-1-0-1',
      'delve-shapes-1-0-1',
      ...lastFloors('long', 1, 30),
      ...lastFloors('long', 2, 30),
      ...lastFloors('vast', 1, 10),
      ...lastFloors('vast', 3, 10),
    ];
    const blocked = ids.filter((id) => !wardenInTheClear(questById(id)));
    expect(blocked).toEqual([]);
  });

  it("the warden's own room, not the first throne room, keeps its treasure to the floor's chest (no heap, rack or vault)", () => {
    const ids = ['delve-long-2-1-42', 'delve-long-2-1-47', 'delve-long-3-2-63', ...lastFloors('long', 2, 40), ...lastFloors('vast', 3, 10)];
    const crowded = ids.filter((id) => {
      const q = questById(id);
      const b = buildBoard(q);
      const warden = q.monsters.find((m) => m.boss)!;
      const room = b.region[warden.y * b.w + warden.x];
      return q.chests.filter((c) => b.region[c.y * b.w + c.x] === room).length > 1;
    });
    expect(crowded).toEqual([]);
  });

  it('a two-tile piece along a side wall turns its back to that wall', () => {
    const ids = ['delve-vast-3-0-1', ...Array.from({ length: 6 }, (_, k) => delveId({ size: 'vast', floors: 2, floor: 0, seed: k + 1 }))];
    let east = 0;
    for (const id of ids) {
      const q = questById(id);
      const b = buildBoard(q);
      for (const f of q.furniture) {
        if (f.h !== 2 || f.w === 2) continue;
        // furnish turns a piece by -rot × 90°: rot 1 has its back to the east, rot 3 to the west
        expect(f.rot === 1 || f.rot === 3, `${id} ${f.type} at (${f.x},${f.y})`).toBe(true);
        const back = f.rot === 1 ? 1 : -1;
        if (back > 0) east++;
        const room = b.region[f.y * b.w + f.x];
        for (const y of [f.y, f.y + 1]) expect(b.region[y * b.w + (back > 0 ? f.x + (f.w ?? 1) : f.x - 1)], `${id} ${f.type} at (${f.x},${f.y}) rot ${f.rot}`).not.toBe(room);
      }
    }
    expect(east).toBeGreaterThan(0);
  });

  it('reads one id a floor (no leading zeros)', () => {
    expect(parseDelveId('delve-long-3-2-1')).toEqual({ size: 'long', floors: 3, floor: 2, seed: 1 });
    expect(parseDelveId('delve-long-3-02-1')).toBeNull();
    expect(parseDelveId('delve-long-03-2-1')).toBeNull();
    expect(parseDelveId('delve-long-3-2-01')).toBeNull();
  });
});

/** The first generated floor (long and vast, a few seeds) that passes `test`. */
function floorWith(test: (q: QuestDef) => boolean): QuestDef {
  for (const size of ['long', 'vast'] as const)
    for (let seed = 1; seed <= 40; seed++)
      for (let floor = 0; floor < 3; floor++) {
        const q = questById(delveId({ size, floors: 3, floor, seed }));
        if (test(q)) return q;
      }
  throw new Error('no such floor');
}

describe('the validator on delve floors', () => {
  it('refuses a hidden passage whose sconce hangs inside the secret room it opens', () => {
    const q = floorWith((qq) => (qq.pieces ?? []).some((p) => p.type === 'sconce'));
    expect(validateQuest(q)).toEqual([]);
    const k = q.pieces!.findIndex((p) => p.type === 'sconce');
    const door = q.doors[Number(q.pieces![k].door!.slice(1)) - 1];
    // the secret room's tile across the passage (the cache's chest stands on its farthest tile)
    const x = door.x + DX[DIR_OF[door.d]];
    const y = door.y + DY[DIR_OF[door.d]];
    const moved: QuestDef = { ...q, pieces: q.pieces!.map((p, i) => (i === k ? { ...p, x, y } : p)) };
    expect(validateQuest(moved).join('\n')).toMatch(/sconce cannot be reached|switch of sealed door d\d+ cannot be reached/);
  });

  it('refuses a key lying under a monster, a trap, terrain or another key', () => {
    const q = floorWith((qq) => (qq.keys ?? []).length > 0 && qq.traps.length > 0 && (qq.terrain ?? []).length > 0);
    expect(validateQuest(q)).toEqual([]);
    const key = q.keys![0];
    const onto = (x: number, y: number): QuestDef => ({ ...q, keys: q.keys!.map((k, i) => (i === 0 ? { ...k, x, y } : k)) });
    const b = buildBoard(q);
    // a monster, a trap and terrain where the company walks (so only the tile is wrong)
    const walked = progressReach(q, b, questGround(q, b), false, true).reach;
    const on = <T extends { x: number; y: number }>(list: T[]) => list.find((t) => walked[t.y * b.w + t.x] === 1)!;
    const monster = on(q.monsters);
    const trap = on(q.traps);
    const ground = on(q.terrain!);
    expect(validateQuest(onto(monster.x, monster.y)).join('\n')).toMatch(/key at .* overlaps monster/);
    expect(validateQuest(onto(trap.x, trap.y)).join('\n')).toMatch(/key at .* overlaps trap/);
    expect(validateQuest(onto(ground.x, ground.y)).join('\n')).toMatch(/key at .* lies on /);
    const twin: QuestDef = { ...q, keys: [...q.keys!, { ...key, key: key.key === 'iron' ? 'brass' : 'iron' }] };
    expect(validateQuest(twin).join('\n')).toMatch(/key at .* overlaps .* key/);
  });
});
