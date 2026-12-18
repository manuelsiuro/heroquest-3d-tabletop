// What names a delve floor: its size, how many floors the delve has, which floor, the seed.
// The quest id spells all of it out, so a saved game regenerates the same floor.

export const DELVE_SIZE_IDS = ['long', 'vast', 'stress'] as const;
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

/** Grid size, how many rooms to try for, and how much deeper than its floor number it plays. */
export const DELVE_SIZES: Record<DelveSize, { w: number; h: number; rooms: number; depthBonus: number }> = {
  long: { w: 44, h: 34, rooms: 16, depthBonus: 0 },
  vast: { w: 72, h: 56, rooms: 40, depthBonus: 0 },
  // the developer's stress map: about twelve times the floor of the biggest written quest
  stress: { w: 128, h: 128, rooms: 150, depthBonus: 1 },
};

export const DELVE_PREFIX = 'delve-';

export const delveId = (s: DelveSpec) => `${DELVE_PREFIX}${s.size}-${s.floors}-${s.floor}-${s.seed}`;

export function parseDelveId(id: string): DelveSpec | null {
  const m = /^delve-(long|vast|stress)-(\d+)-(\d+)-(\d+)$/.exec(id);
  if (!m) return null;
  const spec: DelveSpec = { size: m[1] as DelveSize, floors: Number(m[2]), floor: Number(m[3]), seed: Number(m[4]) };
  return spec.floors >= 1 && spec.floor < spec.floors ? spec : null;
}

export const isDelve = (id: string) => id.startsWith(DELVE_PREFIX);
