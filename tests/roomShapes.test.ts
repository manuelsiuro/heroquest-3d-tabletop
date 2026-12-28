import { describe, expect, it } from 'vitest';
import { generateFloor } from '../src/content/delve/generate';
import { shapeMask, shapeRoom, sideTiles, startBlock } from '../src/content/delve/roomShapes';
import { delveId, type DelveSize } from '../src/content/delve/spec';
import { QUESTS } from '../src/content/quests';
import { boardOf, DIR_OF, furnitureTiles } from '../src/engine/board';
import { BIOMES, DX, DY, OPEN_AIR, ROOM_SHAPES, type FurnitureType, type QuestDef, type RoomShape, type VaultBiome } from '../src/engine/types';
import { validateQuest } from '../src/engine/validate';
import { rng } from '../src/lib/math';
import { DECOR_FLOOR, DECOR_FLOOR_ALL, DECOR_WALL, DECOR_WALL_ALL } from '../src/render/models/decor';

/** Whether the 1s of a mask are one 4-connected piece. */
function connected(m: Uint8Array, w: number, h: number): boolean {
  const first = m.indexOf(1);
  if (first < 0) return false;
  const seen = new Uint8Array(w * h);
  const queue = [first];
  seen[first] = 1;
  let n = 1;
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      const j = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !m[j] || seen[j]) continue;
      seen[j] = 1;
      n++;
      queue.push(j);
    }
  }
  return n === m.reduce((t, v) => t + v, 0);
}

/** The settings a delve is dug in (none lies under the open sky). */
const VAULTS = BIOMES.filter((b): b is VaultBiome => !(OPEN_AIR as readonly string[]).includes(b));

const floors = (size: DelveSize, seeds: number, count = 3): QuestDef[] => {
  const out: QuestDef[] = [];
  for (let seed = 1; seed <= seeds; seed++) for (let floor = 0; floor < count; floor++) out.push(generateFloor({ size, floors: count, floor, seed }, validateQuest));
  return out;
};

describe('room shapes (delve floors)', () => {
  it('every shape, at every size the generator asks for, is one connected piece of floor in its box', () => {
    for (const biome of VAULTS)
      for (let seed = 1; seed <= 40; seed++) {
        const r = rng(seed * 31 + biome.length);
        for (let w0 = 3; w0 <= 8; w0++)
          for (let h0 = 3; h0 <= 7; h0++) {
            const room = shapeRoom(r, biome, 'hall', w0, h0, { showcase: seed });
            expect(connected(room.mask, room.w, room.h), `${room.shape} ${room.w}x${room.h}`).toBe(true);
            // it fits the drawn room's place (the generator also checks the board's edge)
            expect(room.w).toBeLessThanOrEqual(11);
            expect(room.h).toBeLessThanOrEqual(11);
            // a door can always be found on at least two sides
            expect([0, 1, 2, 3].filter((d) => sideTiles(room.mask, room.w, room.h, d).length > 0).length).toBe(4);
          }
      }
  });

  it('shapes look like themselves: a circle has no corners, a ring and a pillared hall keep rock inside', () => {
    const circle = shapeMask('circle', 7, 7, 0);
    expect([0, 6, 42, 48].map((i) => circle[i])).toEqual([0, 0, 0, 0]);
    expect(circle[3 * 7 + 3]).toBe(1);
    const ring = shapeMask('ring', 8, 7, 0);
    expect(ring[3 * 8 + 3]).toBe(0);
    expect(ring[0]).toBe(1);
    const hall = shapeMask('pillared', 9, 7, 0);
    expect(hall[2 * 9 + 2]).toBe(0);
    expect(hall[2 * 9 + 3]).toBe(1);
    // pillars never touch the walls or each other
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 9; x++) {
        if (hall[y * 9 + x]) continue;
        expect(x > 0 && y > 0 && x < 8 && y < 6).toBe(true);
        for (let d = 0; d < 4; d++) expect(hall[(y + DY[d]) * 9 + x + DX[d]]).toBe(1);
      }
    // a triangle and a diamond are narrower at the tip than at the base
    const tri = shapeMask('triangle', 9, 5, 4);
    expect(tri.slice(0, 9).reduce((a, b) => a + b, 0)).toBeLessThan(tri.slice(36, 45).reduce((a, b) => a + b, 0));
    const dia = shapeMask('diamond', 7, 7, 0);
    expect(dia.slice(0, 7).reduce((a, b) => a + b, 0)).toBe(1);
    // the company's block is four floor tiles away from the walls when the room allows it
    const oct = shapeMask('octagon', 7, 6, 0);
    const [sx, sy] = startBlock(oct, 7, 6, 0.5);
    for (const [x, y] of [
      [sx, sy],
      [sx + 1, sy],
      [sx, sy + 1],
      [sx + 1, sy + 1],
    ])
      expect(oct[y * 7 + x]).toBe(1);
  });

  it('every shape appears over a few seeds, and the shape gallery shows each one', () => {
    const seen = new Set<RoomShape>();
    for (const q of [...floors('long', 12), ...floors('vast', 3)]) Object.values(q.roomShapes!).forEach((s) => seen.add(s));
    expect([...seen].sort()).toEqual([...ROOM_SHAPES].sort());
    const gallery = generateFloor({ size: 'shapes', floors: 1, floor: 0, seed: 1 }, validateQuest);
    expect(new Set(Object.values(gallery.roomShapes!)).size).toBe(ROOM_SHAPES.length);
  });

  it('doors, furniture, the start and the stair keep to the rooms’ shapes, on every size', () => {
    const all = [
      ...floors('long', 8),
      ...floors('vast', 2),
      ...(['huge', 'stress', 'colossal', 'shapes'] as const).map((size) => generateFloor({ size, floors: 2, floor: 0, seed: 3 }, validateQuest)),
    ];
    for (const q of all) {
      expect(validateQuest(q), q.id).toEqual([]);
      const b = boardOf(q);
      // one shape for each room on the map, no more
      expect(Object.keys(q.roomShapes!).sort(), q.id).toEqual(Object.keys(q.themes).sort());
      // a door joins a floor tile to a floor tile of another region
      for (const d of q.doors) {
        const dir = DIR_OF[d.d];
        const a = b.region[d.y * b.w + d.x];
        const c = b.region[(d.y + DY[dir]) * b.w + d.x + DX[dir]];
        expect(a >= 0 && c >= 0 && a !== c, `${q.id} door ${d.x},${d.y}`).toBe(true);
      }
      // a piece of furniture stands wholly in one room
      for (const f of q.furniture) {
        const regions = new Set(furnitureTiles(f).map(([x, y]) => b.region[y * b.w + x]));
        expect(regions.size, `${q.id} ${f.type} ${f.x},${f.y}`).toBe(1);
        expect([...regions][0]).toBeGreaterThan(0);
      }
      // the company starts in the first room, in a 2×2 block; the stair is in a room
      const startRoom = new Set(q.start.map(([x, y]) => b.region[y * b.w + x]));
      expect(startRoom.size).toBe(1);
      expect([...startRoom][0]).toBeGreaterThan(0);
      if (q.exit) expect(b.region[q.exit[1] * b.w + q.exit[0]]).toBeGreaterThan(0);
    }
  });

  it('pillared halls and rings keep rock inside their rooms (columns block the way and sight)', () => {
    let pillars = 0;
    for (const q of floors('vast', 3)) {
      const b = boardOf(q);
      for (let y = 1; y < b.h - 1; y++)
        for (let x = 1; x < b.w - 1; x++) {
          if (b.region[y * b.w + x] !== -1) continue;
          // a rock tile with the same room on all four sides: a column (or a ring's core edge)
          const around = [0, 1, 2, 3].map((d) => b.region[(y + DY[d]) * b.w + x + DX[d]]);
          if (around[0] > 0 && around.every((r) => r === around[0])) {
            pillars++;
            expect(['pillared', 'ring']).toContain(q.roomShapes![b.letters[around[0]]]);
          }
        }
    }
    expect(pillars).toBeGreaterThan(0);
  });

  it('the validator catches a room without a known shape; written quests have none, and none of the new kinds but among their looks', () => {
    const q = generateFloor({ size: 'long', floors: 1, floor: 0, seed: 2 }, validateQuest);
    const bad = { ...q, roomShapes: { ...q.roomShapes!, A: 'blob' as RoomShape } };
    expect(validateQuest(bad).some((e) => e.includes('no known shape'))).toBe(true);
    expect(validateQuest({ ...q, roomShapes: { ...q.roomShapes!, '§': 'rect' } }).some((e) => e.includes('not on the map'))).toBe(true);
    const NEW: FurnitureType[] = ['fountain', 'broken_statue', 'candelabrum', 'crate_stack'];
    for (const wq of QUESTS) {
      expect(wq.roomShapes, wq.id).toBeUndefined();
      expect(
        wq.furniture.some((f) => !f.look && NEW.includes(f.type)),
        wq.id,
      ).toBe(false);
    }
    // the new decor is never in the written quests' mix
    expect(DECOR_FLOOR_ALL.length - DECOR_FLOOR.length).toBeGreaterThanOrEqual(6);
    expect(DECOR_WALL_ALL.length - DECOR_WALL.length).toBeGreaterThanOrEqual(4);
    expect(DECOR_FLOOR).toEqual(['bones', 'skull_pile', 'rubble_small', 'candles', 'puddle', 'barrel', 'crates', 'moss', 'ash_pile', 'urn']);
    expect(DECOR_WALL).toEqual(['banner', 'chains', 'cobweb']);
  });

  it('the new furniture appears on delve floors', () => {
    const kinds = new Set<FurnitureType>();
    for (const q of floors('vast', 3)) q.furniture.forEach((f) => kinds.add(f.type));
    for (const k of ['fountain', 'broken_statue', 'candelabrum', 'crate_stack'] as const) expect(kinds.has(k), k).toBe(true);
    expect(delveId({ size: 'shapes', floors: 1, floor: 0, seed: 1 })).toBe('delve-shapes-1-0-1');
  });
});
