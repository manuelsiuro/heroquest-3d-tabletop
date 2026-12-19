// What names a delve floor: its size, how many floors the delve has, which floor, the seed.
// The quest id spells all of it out, so a saved game regenerates the same floor.

/**
 * The generator's generation: a saved delve game keeps only its state and makes its floor again
 * from the id, so a save from another generation would find another map under its doors, chests
 * and explored tiles. A save remembers this number and is dropped when it differs (storage.ts).
 * Bump DELVE_GEN when a floor's output changes (the delve-gen lines of `npm run rules:hash` move).
 */
export const DELVE_GEN = 1;

export const DELVE_SIZE_IDS = ['long', 'vast', 'huge', 'stress', 'colossal', 'shapes'] as const;
export type DelveSize = (typeof DELVE_SIZE_IDS)[number];

export interface DelveSpec {
  size: DelveSize;
  /** 1 to 3 (the stress map may have more). */
  floors: number;
  /** 0-based. */
  floor: number;
  /** A positive integer. */
  seed: number;
}

/**
 * Grid size, how many rooms to try for, how much deeper than its floor number it plays, how big
 * a room's band of foes is (1: as drawn), and (a floor too big to cross before the tide rises too
 * high) how many steps from the start the stair down is, at most: otherwise it is in the farthest
 * room. A vast floor's stair is in its farthest room, a long walk with the tide rising: its bands
 * are a little smaller. A huge floor's stair is nearer than a vast one's: its bands are bigger.
 */
export const DELVE_SIZES: Record<DelveSize, { w: number; h: number; rooms: number; depthBonus: number; foes: number; exitWalk?: number }> = {
  long: { w: 44, h: 34, rooms: 16, depthBonus: 0, foes: 1 },
  vast: { w: 72, h: 56, rooms: 40, depthBonus: 0, foes: 0.95 },
  huge: { w: 112, h: 96, rooms: 90, depthBonus: 0, foes: 1.5, exitWalk: 110 },
  // the developer's stress maps: about twelve, then fifty times the floor of the biggest written quest
  stress: { w: 128, h: 128, rooms: 150, depthBonus: 1, foes: 1, exitWalk: 110 },
  colossal: { w: 256, h: 256, rooms: 600, depthBonus: 1, foes: 1, exitWalk: 110 },
  // the developer's shape gallery: every room shape in turn (roomShapes.ts)
  shapes: { w: 60, h: 44, rooms: 24, depthBonus: 0, foes: 1 },
};

const DELVE_PREFIX = 'delve-';

export const delveId = (s: DelveSpec) => `${DELVE_PREFIX}${s.size}-${s.floors}-${s.floor}-${s.seed}`;

export function parseDelveId(id: string): DelveSpec | null {
  const m = new RegExp(`^${DELVE_PREFIX}(${DELVE_SIZE_IDS.join('|')})-(\\d+)-(\\d+)-(\\d+)$`).exec(id);
  if (!m) return null;
  const spec: DelveSpec = { size: m[1] as DelveSize, floors: Number(m[2]), floor: Number(m[3]), seed: Number(m[4]) };
  return spec.floors >= 1 && spec.floor < spec.floors ? spec : null;
}

export const isDelve = (id: string) => id.startsWith(DELVE_PREFIX);
