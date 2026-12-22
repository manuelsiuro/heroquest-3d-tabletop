import type { BaseMonster, MonsterType } from '../engine/types';
import { CREATURE_RULES, type CreatureId } from './bestiary/creatures';
import type { Signature, Traits } from './bestiary/traits';

export interface MonsterDef {
  type: MonsterType;
  body: number;
  mind: number;
  atk: number;
  def: number;
  /** Movement is base + 1d6. */
  speed: number;
  undead?: boolean;
  construct?: boolean;
  /** Ranged attack dice and range in tiles (needs line of sight, not adjacent). */
  ranged?: { dice: number; range: number };
  // Ways of their own (numbers in BEHAVIOUR, below):
  /** Felled (not by fire or holy water, not a boss), it leaves bones that rise once. */
  rises?: boolean;
  /** Placed next to a sarcophagus, it lurks in it until a hero comes near. */
  lurks?: boolean;
  /** Bites harder when a packmate also touches its prey, and seeks such a place. */
  pack?: boolean;
  /** With no hero next to it, may begin a ritual that brings a skeleton unless wounded. */
  ritual?: boolean;
  // The Deep Vaults' own (generated floors only, see content/delve/enemies.ts):
  /** Never placed in a written quest (validateQuest checks). */
  deep?: boolean;
  /** A variant of another kind: drawn with that kind's figure (its look in render/models/variants.ts). */
  base?: MonsterType;
  /** Casts a web over a hero in sight, now and then: the hero cannot move on their next turn. */
  webs?: boolean;
  /** Drifts through closed doors (it never opens them); it strikes only with nothing between. */
  phases?: boolean;
  /** Its blow, when it wounds, chills a hero: Mind lost for the rest of the quest. */
  chills?: boolean;
  /** Its blow, when it wounds, throws the hero back a tile (or into whatever is behind them). */
  knocks?: boolean;
  /** Its blow, when it lands, deals more damage. */
  heavy?: boolean;
  /** Leads the pack: pack hunters near it bite with one more die. */
  leads?: boolean;
  /** A catalogue creature's ways (content/bestiary), and a lord's own move. */
  traits?: Traits;
  signature?: Signature;
}

const BASE: Record<BaseMonster, MonsterDef> = {
  goblin: { type: 'goblin', body: 1, mind: 1, atk: 2, def: 1, speed: 4 },
  orc: { type: 'orc', body: 1, mind: 2, atk: 3, def: 1, speed: 3 },
  skeleton: { type: 'skeleton', body: 1, mind: 0, atk: 2, def: 2, speed: 2, undead: true, rises: true },
  ghoul: { type: 'ghoul', body: 2, mind: 1, atk: 3, def: 1, speed: 2, undead: true, lurks: true },
  hound: { type: 'hound', body: 1, mind: 1, atk: 2, def: 1, speed: 6, pack: true },
  cultist: { type: 'cultist', body: 1, mind: 3, atk: 1, def: 1, speed: 2, ranged: { dice: 2, range: 6 }, ritual: true },
  revenant: { type: 'revenant', body: 3, mind: 2, atk: 3, def: 2, speed: 2, construct: true, undead: true },
  sentinel: { type: 'sentinel', body: 4, mind: 3, atk: 4, def: 3, speed: 1, construct: true },
  hollow_king: { type: 'hollow_king', body: 8, mind: 5, atk: 4, def: 3, speed: 3, undead: true },
  // the Deep Vaults' own kinds
  weaver: { type: 'weaver', deep: true, body: 2, mind: 2, atk: 3, def: 1, speed: 5, webs: true },
  wraith: { type: 'wraith', deep: true, body: 2, mind: 4, atk: 3, def: 2, speed: 3, undead: true, phases: true, chills: true },
  hulk: { type: 'hulk', deep: true, body: 3, mind: 1, atk: 3, def: 2, speed: 2, knocks: true },
  // variants: another kind's figure with a look of their own (render/models/variants.ts)
  goblin_hexer: { type: 'goblin_hexer', deep: true, base: 'goblin', body: 1, mind: 3, atk: 1, def: 1, speed: 3, ranged: { dice: 2, range: 5 } },
  orc_crusher: { type: 'orc_crusher', deep: true, base: 'orc', body: 2, mind: 1, atk: 3, def: 1, speed: 2, heavy: true },
  bone_archer: { type: 'bone_archer', deep: true, base: 'skeleton', body: 1, mind: 0, atk: 1, def: 2, speed: 2, undead: true, rises: true, ranged: { dice: 3, range: 7 } },
  bone_knight: { type: 'bone_knight', deep: true, base: 'skeleton', body: 2, mind: 1, atk: 3, def: 3, speed: 2, undead: true, rises: true },
  hound_alpha: { type: 'hound_alpha', deep: true, base: 'hound', body: 2, mind: 1, atk: 3, def: 2, speed: 6, pack: true, leads: true },
};

/** Every kind: the ones above, then the catalogue's creatures. */
export const MONSTERS: Record<MonsterType, MonsterDef> = {
  ...BASE,
  ...(Object.fromEntries(Object.entries(CREATURE_RULES).map(([id, r]) => [id, { type: id, deep: true, ...r }])) as Record<CreatureId, MonsterDef>),
};

/** Whether a kind is one of the catalogue's creatures. */
export const isCreature = (type: MonsterType): type is CreatureId => type in CREATURE_RULES;

/** The kind whose figure a monster wears: its own, or a variant's base. */
export const figureKind = (type: MonsterType): MonsterType => MONSTERS[type].base ?? type;

/** How monsters of some kinds behave (their flags in MonsterDef): every number the rules and the help texts quote. */
export const BEHAVIOUR = {
  /** A boss in its second phase (from `phase2At` Body): extra attack dice. */
  bossPhaseAtk: 1,
  /** Skeleton: Body it rises with from its bones (once). */
  riseBody: 1,
  /** Hound: extra attack dice when another monster also touches its target. */
  packDice: 1,
  /** Cultist: chance it begins a ritual in place of moving or shooting (aware, seen by the party, no hero next to it). */
  ritualChance: 0.25,
  /** Cultist: rituals it may complete in a quest. */
  ritualsMax: 1,
  /** Cultist: Ash Tide rise when a ritual completes. */
  ritualTide: 2,
  // the Deep Vaults' own kinds
  /** Gloom weaver: how far (tiles, in sight) it casts its web, and how many rounds it needs between two webs. */
  webRange: 4,
  webEvery: 3,
  /** Murk wraith: Mind its touch takes when it wounds, never below `chillFloor`. */
  chillMind: 1,
  chillFloor: 1,
  /** Stonehide hulk: damage to a hero thrown back into a wall, a figure or a hazard. */
  slamDamage: 1,
  /** Orc crusher: extra damage when its blow lands. */
  heavyDamage: 1,
  /** Pack leader: extra attack dice for pack hunters within `alphaRange` tiles (Chebyshev) of it. */
  alphaDice: 1,
  alphaRange: 3,
};
