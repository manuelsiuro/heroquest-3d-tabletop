import { describe, expect, it } from 'vitest';
import { shapeMask } from '../src/content/delve/roomShapes';
import { delveId } from '../src/content/delve/spec';
import { questById, QUESTS } from '../src/content/quests';
import { boardOf, type Board } from '../src/engine/board';
import { columnRoom } from '../src/render/scene/boardPlan';

/** A board of one room (region 1) shaped by a mask, with a ring of rock round it. */
function roomBoard(mask: Uint8Array, w: number, h: number): Board {
  const W = w + 2;
  const H = h + 2;
  const region = new Int16Array(W * H).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) region[(y + 1) * W + x + 1] = 1;
  return { w: W, h: H, region } as Board;
}

const columns = (b: Board) => {
  const out: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) if (columnRoom(b, i) > 0) out.push(i);
  return out;
};

describe('carved columns (pillar tiles)', () => {
  it('a pillared hall: every 1-tile pillar, nothing else', () => {
    for (const [w, h] of [
      [7, 5],
      [10, 8],
    ]) {
      const mask = shapeMask('pillared', w, h, 0);
      const b = roomBoard(mask, w, h);
      const rockInside = mask.reduce((t, v) => t + (v ? 0 : 1), 0);
      expect(columns(b).length).toBe(rockInside);
    }
  });

  it('a ring keeps its core as walls, and other shapes have no pillars', () => {
    for (const shape of ['ring', 'octagon', 'diamond', 'cross', 'triangle', 'hex', 'ell', 'circle'] as const) {
      const mask = shapeMask(shape, 9, 9, 0);
      expect(columns(roomBoard(mask, 9, 9)), shape).toEqual([]);
    }
  });

  it('only in pillared rooms of generated floors, never in a written quest', () => {
    for (const q of QUESTS) expect(columns(boardOf(q)), q.id).toEqual([]);
    let n = 0;
    for (const id of [
      delveId({ size: 'shapes', floors: 1, floor: 0, seed: 1 }),
      delveId({ size: 'stress', floors: 1, floor: 0, seed: 1 }),
      delveId({ size: 'huge', floors: 3, floor: 2, seed: 1 }),
    ]) {
      const q = questById(id);
      const b = boardOf(q);
      for (const i of columns(b)) {
        expect(b.region[i]).toBe(-1);
        expect(q.roomShapes?.[b.letters[columnRoom(b, i)]]).toBe('pillared');
        n++;
      }
    }
    expect(n).toBeGreaterThan(0);
  });
});
