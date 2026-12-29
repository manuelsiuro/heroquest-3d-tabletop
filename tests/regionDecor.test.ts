// What stands and lies about on the four lands' boards, for the eye only (regions/<land>/decor.ts): models
// that exist, where they can stand, few enough to load, and in nobody's way.

import { describe, expect, it } from 'vitest';
import { questLooks, sceneryPiece } from '../src/content/scenery';
import { REGIONS } from '../src/content/world/regions';
import { buildBoard, furnitureTiles } from '../src/engine/board';
import type { QuestDef } from '../src/engine/types';
import { BIOME_DEFS } from '../src/render/biomes';

const LANDS = (['coast', 'dunes', 'rime', 'deep'] as const).flatMap((id) => [...REGIONS[id].chapters, ...REGIONS[id].quests]);

/** Every fault of its decor, in words. */
function faults(q: QuestDef): string[] {
  const b = buildBoard(q);
  const out: string[] = [];
  const open = Boolean(BIOME_DEFS[q.biome].open);
  const furnished = new Set(q.furniture.flatMap((f) => furnitureTiles(f)).map(([x, y]) => y * b.w + x));
  const stood = new Set<number>();
  for (const s of q.scenery ?? []) for (let y = s.y; y < s.y + (s.h ?? 1); y++) for (let x = s.x; x < s.x + (s.w ?? 1); x++) stood.add(y * b.w + x);
  for (const d of q.decor ?? []) {
    const m = sceneryPiece(d.look);
    const at = `${d.look}@${d.x},${d.y}`;
    if (!m) {
      out.push(`${at}: no such model`);
      continue;
    }
    if (open && b.region[d.y * b.w + d.x] === 0 && (m.place === 'wall' || m.place === 'overhead')) out.push(`${at}: hangs on nothing in the open`);
    const solid = m.place === 'solid';
    const [w, h] = solid ? ((d.rot ?? 0) % 2 ? [m.d ?? 1, m.w ?? 1] : [m.w ?? 1, m.d ?? 1]) : [1, 1];
    for (let y = d.y; y < d.y + h; y++)
      for (let x = d.x; x < d.x + w; x++) {
        const i = y * b.w + x;
        if (x < 0 || y < 0 || x >= b.w || y >= b.h) out.push(`${at}: off the board`);
        else if (solid === b.region[i] >= 0) out.push(`${at}: ${solid ? 'in the way at' : 'inside the rock at'} ${x},${y}`);
        else if (solid && stood.has(i)) out.push(`${at}: in something else at ${x},${y}`);
        else if (m.place === 'floor' && furnished.has(i)) out.push(`${at}: under furniture`);
        if (solid) stood.add(i);
      }
  }
  return out;
}

describe("the lands' decor", () => {
  it.each(LANDS.map((q) => [q.id, q] as const))('%s: in its place, and light enough', (_, q) => {
    expect(q.decor?.length ?? 0).toBeGreaterThan(5);
    expect(faults(q)).toEqual([]);
    expect(questLooks(q).length).toBeLessThanOrEqual(50);
  });
});
