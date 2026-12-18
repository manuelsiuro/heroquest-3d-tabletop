// Seeded mulberry32. The generator's state is a plain number stored in GameState,
// so a game is a pure function of its seed and its actions.

import { hashStr } from '../lib/math';

export interface RngHolder {
  rng: number;
}

/** Returns a float in [0, 1) and advances the holder's state. */
export function next(h: RngHolder): number {
  let a = (h.rng + 0x6d2b79f5) | 0;
  h.rng = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Integer in [0, n). */
export function int(h: RngHolder, n: number): number {
  return Math.floor(next(h) * n);
}

export function d6(h: RngHolder): number {
  return 1 + int(h, 6);
}

/** One entry of a `[value, weight]` table, drawn with one `int` call. */
export function weighted<T>(h: RngHolder, table: ReadonlyArray<readonly [T, number]>): T {
  let roll = int(h, table.reduce((t, [, w]) => t + w, 0));
  for (const [value, w] of table) {
    if (roll < w) return value;
    roll -= w;
  }
  return table[0][0];
}

export function shuffle<T>(h: RngHolder, list: T[]): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(h, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Stable signed 32-bit hash of a string (for seeds from ids). */
export const hash = (s: string): number => hashStr(s) | 0;
