// Board tiles in world space: one tile = 1.0, the board centred on the origin.

import * as THREE from 'three';
import type { QuestDef } from '../../engine/types';

/** A rectangle of tiles, `x1` and `y1` excluded. */
export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const tileToWorld = (b: { w: number; h: number }, x: number, y: number) =>
  new THREE.Vector3(x - (b.w - 1) / 2, 0, y - (b.h - 1) / 2);

/** The middle of tile `i`. */
export const indexToWorld = (b: { w: number; h: number }, i: number) => tileToWorld(b, i % b.w, Math.floor(i / b.w));

/** A fixed, scattered turn (0..6.28 rad) for something lying on tile `i`; `mul` picks another scatter. */
export const tileYaw = (i: number, mul = 2654435761) => ((i * mul) % 628) / 100;

/** The tiles a quest's map lays terrain on (a chasm, water, rubble), by index. */
export function terrainTiles(q: Pick<QuestDef, 'map' | 'terrain'>): Set<number> {
  const w = q.map[0].length;
  const out = new Set<number>();
  for (const t of q.terrain ?? []) for (let y = 0; y < (t.h ?? 1); y++) for (let x = 0; x < (t.w ?? 1); x++) out.add((t.y + y) * w + t.x + x);
  return out;
}
