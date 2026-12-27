// Where a company can walk on a quest's map before anything is played: what the check of a quest
// (validate.ts), the generator's doors and secrets (content/delve/doors.ts) and the editor ask.

import { SOLID_PIECE } from '../content/pieces';
import { type Board, EDGE_OPEN, EDGE_WALL, furnitureTiles, inside, onFloor, pieceTiles } from './board';
import { DX, DY, type KeyColor, type QuestDef } from './types';

/** The ground a quest's figures cannot cross: solid pieces and chasms; and the tiles a bridge spans. */
export interface Ground {
  solidPiece: Uint8Array;
  chasm: Uint8Array;
  bridge: Uint8Array;
}

/** A quest's ground. */
export function questGround(q: QuestDef, b: Board): Ground {
  const g: Ground = { solidPiece: new Uint8Array(b.w * b.h), chasm: new Uint8Array(b.w * b.h), bridge: new Uint8Array(b.w * b.h) };
  for (const p of q.pieces ?? []) {
    for (const [x, y] of pieceTiles(p)) {
      if (!onFloor(b, x, y)) continue;
      if (SOLID_PIECE[p.type]) g.solidPiece[y * b.w + x] = 1;
      else if (p.type === 'bridge') g.bridge[y * b.w + x] = 1;
    }
  }
  for (const t of q.terrain ?? []) if (t.type === 'chasm') for (const [x, y] of furnitureTiles(t)) if (onFloor(b, x, y)) g.chasm[y * b.w + x] = 1;
  return g;
}

/** What the company reaches from the start, and the keys it found and the doors it got open on the way. */
export interface Progress {
  reach: Uint8Array;
  keys: Set<KeyColor>;
  /** Door indices opened from afar: portcullises raised by their lever, rune seals by their switch. */
  opened: Set<number>;
}

/** The index of a door id (`d<n>`), or -1. */
export const doorIndex = (id: string | undefined) => (id && /^d\d+$/.test(id) ? Number(id.slice(1)) - 1 : -1);

/** Whether tile (x, y) is touched from `area`: a tile of it next door, with no wall or door between. */
export const touches = (b: Board, x: number, y: number, area: Uint8Array) =>
  [0, 1, 2, 3].some((d) => {
    const nx = x + DX[d];
    const ny = y + DY[d];
    return inside(b, nx, ny) && area[ny * b.w + nx] === 1 && b.edge[(y * b.w + x) * 4 + d] === EDGE_OPEN;
  });

/**
 * Where the company can walk from the first start tile: through open edges and ordinary doors,
 * never onto furniture, objects, solid pieces or chasms. `allowSecret`: secret doors count as found.
 * `strict`: every bridge is cut; a portcullis opens once its lever can be touched, a rune seal once
 * its switch can be, and a locked door once its key is reached (lying on a reached tile, in a chest
 * that can be touched, carried by a monster standing on a reached tile). Not strict: every door opens.
 */
export function progressReach(q: QuestDef, b: Board, ground: Ground, allowSecret: boolean, strict: boolean): Progress {
  const { solidPiece, chasm, bridge } = ground;
  const opened = new Set<number>();
  const keys = new Set<KeyColor>();
  const pieces = q.pieces ?? [];
  for (;;) {
    const out = new Uint8Array(b.w * b.h);
    const [sx, sy] = q.start[0];
    const queue = [sy * b.w + sx];
    out[queue[0]] = 1;
    while (queue.length) {
      const cur = queue.pop()!;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      for (let d = 0; d < 4; d++) {
        const e = b.edge[cur * 4 + d];
        if (e === EDGE_WALL || (e >= 0 && q.doors[e].secret && !allowSecret)) continue;
        if (e >= 0 && strict && q.doors[e].portcullis && !opened.has(e)) continue;
        if (e >= 0 && strict && q.doors[e].rune && !opened.has(e)) continue;
        if (e >= 0 && strict && q.doors[e].lock && !keys.has(q.doors[e].lock!)) continue;
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (out[ni] || b.solid[ni] || solidPiece[ni] || chasm[ni] || (strict && bridge[ni])) continue;
        out[ni] = 1;
        queue.push(ni);
      }
    }
    let more = false;
    for (const p of pieces) {
      const di = (p.type === 'lever' || p.type === 'runestone' || p.type === 'sconce') && p.door ? doorIndex(p.door) : -1;
      if (di < 0 || opened.has(di)) continue;
      // a sconce hangs over floor: standing under it or next to it works it
      if (!(touches(b, p.x, p.y, out) || (p.type === 'sconce' && out[p.y * b.w + p.x]))) continue;
      opened.add(di);
      more = true;
    }
    const found = (k: KeyColor | undefined, ok: boolean) => {
      if (!k || keys.has(k) || !ok) return;
      keys.add(k);
      more = true;
    };
    for (const k of q.keys ?? []) found(k.key, inside(b, k.x, k.y) && out[k.y * b.w + k.x] === 1);
    for (const c of q.chests) found(c.key, touches(b, c.x, c.y, out));
    for (const m of q.monsters) found(m.key, inside(b, m.x, m.y) && out[m.y * b.w + m.x] === 1);
    if (!more) return { reach: out, keys, opened };
  }
}
