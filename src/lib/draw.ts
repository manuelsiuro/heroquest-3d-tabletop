// Draws from a seeded random stream. (The engine's own dice are engine/rng.ts: their state is in the game's.)

/** A random stream of numbers in [0, 1) (math.ts rng). */
export type Rand = () => number;

/** One entry of a `[value, weight, ...]` table, by weight (one draw). */
export function pick<T>(r: Rand, table: ReadonlyArray<readonly [T, number, ...unknown[]]>): T {
  let roll = r() * table.reduce((t, row) => t + row[1], 0);
  for (const row of table) {
    roll -= row[1];
    if (roll < 0) return row[0];
  }
  return table[table.length - 1][0];
}

/** Shuffles `a` in place (Fisher-Yates, one draw per element but the first) and returns it. */
export function shuffle<T>(r: Rand, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A whole number for `n`: what is left over is the chance of one more (one draw). */
export const roundByChance = (r: Rand, n: number): number => Math.floor(n) + (r() < n % 1 ? 1 : 0);
