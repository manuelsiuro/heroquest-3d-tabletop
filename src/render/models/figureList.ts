// The figures of the game (each has a model in public/models) and what a model must contain.
// No imports: the tests and scripts read this too.

export const FIGURE_IDS = [
  'sellsword',
  'runesmith',
  'ranger',
  'arcanist',
  'companion',
  'captive',
  'goblin',
  'orc',
  'skeleton',
  'ghoul',
  'hound',
  'cultist',
  'revenant',
  'sentinel',
  'hollow_king',
  // the Deep Vaults' own
  'weaver',
  'wraith',
  'hulk',
] as const;
export type FigureId = (typeof FIGURE_IDS)[number];

/** The figures held to the boss budget (BUDGET.bossBytes, bossTris). */
export const BOSS_FIGURES: readonly FigureId[] = ['hollow_king'];

export const CLIPS = ['idle', 'walk', 'attack', 'shoot', 'cast', 'hit', 'death', 'cheer'] as const;

/** Bones every figure has, whatever its shape. */
export const BONES = ['root', 'base', 'hips', 'torso', 'head'] as const;

/** Limits for one packed .glb (eighteen figures take about 7.7 MB). */
export const BUDGET = { bytes: 600 * 1024, bossBytes: 800 * 1024, tris: 12000, bossTris: 15000, totalBytes: 9 * 1024 * 1024 };
