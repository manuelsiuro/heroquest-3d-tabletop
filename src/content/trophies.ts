// Trophies: what a slain foe leaves for the traders' orders (content/orders.ts), by the family it is
// of. They lie with the rest of a foe's loot and go to one pouch the whole company shares. Pictures:
// blender/items.py (public/items/trophy_<id>.webp); names and words: `trophy.<id>.*` texts.

import type { MonsterType } from '../engine/types';
import { CATALOGUE } from './catalogue';
import type { CreatureId } from './bestiary/creatures';
import { HABITATS, LORDS, NAMED, type HabitatId } from './bestiary/habitats';
import type { Grade } from './finds/grades';
import { MONSTERS } from './monsters';

export const TROPHY_IDS = ['scale', 'bone', 'ember', 'claw', 'glass', 'token'] as const;
export type TrophyId = (typeof TROPHY_IDS)[number];

/** What the pouch holds: trophies, and the fittings a find is broken down into. */
export const PART_IDS = [...TROPHY_IDS, 'fitting'] as const;
export type PartId = (typeof PART_IDS)[number];
export type Parts = Partial<Record<PartId, number>>;

export const TROPHY = {
  /** Chance that an ordinary foe's loot holds a trophy (a boss's, a named foe's and an elite's always does), and how many of those a quest gives at most. */
  chance: 0.2,
  common: 3,
  /** The most trophies one quest gives; and all the floors of a descent into the Deep Vaults together. */
  quest: 12,
  delve: 6,
  /** Those the lands' roads and places fought for again give between two first victories. */
  road: 2,
  /** Fittings a find is broken down into, by its grade (1 to 5). */
  fittings: [0, 1, 1, 2, 3, 4],
} as const;

/** Those whose habitat says more than their shape. */
const OF_HABITAT: Partial<Record<HabitatId, TrophyId>> = {
  drakehold: 'scale',
  watchers: 'glass',
  slimes: 'glass',
  orbhall: 'glass',
  foundry: 'glass',
  abyss: 'glass',
  hells: 'ember',
  pandemonium: 'ember',
};

const OF_SHAPE: Record<string, TrophyId> = {
  dragon: 'scale', serpent: 'scale', snakefolk: 'scale', merfolk: 'scale', turtle: 'scale', lizard: 'scale', manyheaded: 'scale', kraken: 'scale',
  quadruped: 'claw', winged: 'claw', arthropod: 'claw', frog: 'claw', slug: 'claw', plant: 'claw',
  eye: 'glass', slime: 'glass', elemental: 'glass', spectre: 'glass', construct: 'glass',
  humanoid: 'token', robed: 'token', giant: 'token', centaur: 'token',
};

/** Those written one by one: the first kinds, the named foes and the lords their shape would misplace. */
const OF_KIND: Partial<Record<MonsterType, TrophyId>> = {
  goblin: 'token', goblin_hexer: 'token', orc: 'token', orc_crusher: 'token', cultist: 'token',
  hound: 'claw', hound_alpha: 'claw', weaver: 'claw',
  hulk: 'glass',
  meathook_imp: 'ember', emberskirt_warlock: 'ember', scorchsilk_battlewitch: 'ember', emberwright: 'ember', hellspark_orc: 'ember',
  moltencrown_tyrant: 'ember', cinderscale_salamander: 'ember', emberbarb_crawler: 'ember',
  brokenhalo_herald: 'ember', slagwing_archfiend: 'ember', ironspire_archduke: 'ember', crimsonrobe_hellmonarch: 'ember', threebrow_warlord: 'ember', blazecrown_warlord: 'ember',
  flamescale_paragon: 'scale',
  deepspawn_colossus: 'glass', starmask_binder: 'glass', thousandeyed_harlequin: 'glass', sixwinged_radiance: 'glass',
  manymaw_abomination: 'glass',
};

const SHAPE = new Map(CATALOGUE.map((e) => [e.id, e.family]));
const HABITAT = new Map((Object.keys(HABITATS) as HabitatId[]).flatMap((h) => HABITATS[h].kinds.map((k): [MonsterType, HabitatId] => [k, h])));

/** What a kind of foe leaves: the undead their bones, wherever they are met, the rest by where they live, then by their shape. */
export function trophyOf(type: MonsterType): TrophyId {
  const { undead, construct } = MONSTERS[type];
  return OF_KIND[type] ?? (undead ? 'bone' : null) ?? OF_HABITAT[HABITAT.get(type)!] ?? (construct ? 'glass' : OF_SHAPE[SHAPE.get(type)!]);
}

/** A foe with a name of its own. */
export const isNamed = (type: MonsterType): boolean => NAMED.includes(type as CreatureId);

/** The kinds that leave one every time, whoever they stand with: the named foes, the lords and the king. */
export const leavesAlways = (type: MonsterType): boolean => isNamed(type) || type in LORDS || type === 'hollow_king';

export const fittingsOf = (grade: Grade): number => TROPHY.fittings[grade];
