// Seeded mulberry32. The generator's state is a plain number stored in GameState,
// so a game is a pure function of its seed and its actions.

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

export function shuffle<T>(h: RngHolder, list: T[]): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(h, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Stable 32-bit hash of a string (for seeds from ids). */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}
