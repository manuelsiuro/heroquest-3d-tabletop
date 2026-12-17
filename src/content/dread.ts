/**
 * The Ash Tide: a dread meter that rises as the company lingers and falls when it brings light.
 * Every number the rules and the help text use is here.
 */
export const DREAD = {
  max: 18,
  /** Dread at or above each value reaches level 1, 2, 3. */
  levels: [6, 12, 16],

  // ---------------------------------------------------------------- rises
  /** At the start of every round from this one... */
  roundFrom: 2,
  /** ...the tide rises by this much. */
  round: 1,
  /** Searching a room for treasure. */
  search: 1,
  /** A trap springs. */
  trap: 1,

  // ---------------------------------------------------------------- falls (negative)
  /** Kindling a brazier (a hero touching it, as their action). */
  kindle: -3,
  /** Sealing a ward altar. */
  seal: -3,
  /** Burning a flask of lantern oil (belt item). */
  oil: -4,
  /** Praying at a shrine. */
  shrine: -2,

  // ---------------------------------------------------------------- effects
  /** A kindled brazier lights every dark tile within this Chebyshev distance. */
  kindleLight: 2,
  /** Level 1 and up: monsters walk this many more squares. */
  walkBonus: 1,
  /** Level 2 and up: on every round divisible by this, a wanderer rises out of sight near the party. */
  tideEvery: 5,
  /** A wanderer the tide (or an event) brings appears at least this many steps from every hero. */
  tideMinSteps: 4,
  /** Level 3: monsters roll this many more attack dice (melee and ranged). */
  attackBonus: 1,
};

/** The level (0–3) a dread value is at. */
export function dreadLevelOf(value: number): number {
  let level = 0;
  for (const t of DREAD.levels) if (value >= t) level++;
  return level;
}

/** Level at which each tide effect starts. */
export const DREAD_EFFECT_LEVEL = { walk: 1, tide: 2, attack: 3 } as const;
