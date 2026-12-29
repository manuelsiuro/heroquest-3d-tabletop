// The figures of the game (each has a model in public/models) and what a model must contain.
// No imports: the tests and scripts read this too.

/** People who talk and trade, never fight: packed like the catalogue's creatures (BUDGET.lightBytes, lightTris). */
const TOWNSFOLK = [
  // the traders (content/traders.ts), met at the camp and on quests' maps
  'smith',
  'apothecary',
  'jeweller',
  'scribe',
  'peddler',
  // the people of the vale (content/world/folk.ts)
  'reeve',
  'innkeeper',
  'priest',
  'shepherd',
  'burner',
  'keeper',
  'pell',
  'wendle',
  // the drowned coast
  'harbourmaster',
  'lampwright',
  'netwife',
  'bellringer',
  'ferryman',
  'wrecker',
  'chandler',
  'saltchild',
  // the dunes
  'wellwarden',
  'glasswright',
  'waterseller',
  'porter',
  'caravaner',
  'astronomer',
  'mirrorer',
  'exile',
  // the rime
  'hearthkeeper',
  'trapper',
  'runecarver',
  'skald',
  'sledder',
  'icefisher',
  'mourner',
  'housecarl',
  // the deep woods
  'sawyer',
  'herbwife',
  'forgetter',
  'beekeeper',
  'boughwarden',
  'grafter',
  'toadcatcher',
  'rootsinger',
] as const;

export const FIGURE_IDS = [
  'sellsword',
  'runesmith',
  'ranger',
  'arcanist',
  'companion',
  'captive',
  'lad',
  'goblin',
  'orc',
  'skeleton',
  'ghoul',
  'hound',
  'cultist',
  'revenant',
  'sentinel',
  'hollow_king',
  // the later monsters
  'weaver',
  'wraith',
  'hulk',
  ...TOWNSFOLK,
] as const;
export type FigureId = (typeof FIGURE_IDS)[number];

/** The figures packed with smaller textures and held to a tighter budget. */
export const LIGHT_FIGURES: readonly FigureId[] = [...TOWNSFOLK, 'lad'];

/** The figures held to the boss budget (BUDGET.bossBytes, bossTris). */
export const BOSS_FIGURES: readonly FigureId[] = ['hollow_king'];

export const CLIPS = ['idle', 'walk', 'attack', 'shoot', 'cast', 'hit', 'death', 'cheer'] as const;

/** Bones every figure has, whatever its shape. */
export const BONES = ['root', 'base', 'hips', 'torso', 'head'] as const;

/** Limits for one packed .glb (the sixty-four figures take about 17.7 MB, each fetched when a map first needs it). */
export const BUDGET = { bytes: 600 * 1024, bossBytes: 800 * 1024, lightBytes: 320 * 1024, tris: 12000, bossTris: 15000, lightTris: 8400, totalBytes: 17.9 * 1024 * 1024 };
