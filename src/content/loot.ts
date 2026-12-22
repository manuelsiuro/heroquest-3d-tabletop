import type { BaseMonster, ConsumableId, MonsterType } from '../engine/types';

/**
 * What slain monsters leave behind. Every number the rules and the help text use is here.
 * A drop lies on the monster's tile; a hero gathers it by stepping there.
 */

/** Chance that a slain monster of each type drops loot. A boss always drops. */
const DROP_CHANCE: Record<BaseMonster, number> = {
  goblin: 0.3,
  orc: 0.35,
  skeleton: 0.3,
  ghoul: 0.4,
  hound: 0.25,
  cultist: 0.45,
  revenant: 0.6,
  sentinel: 0.7,
  hollow_king: 1,
  weaver: 0.45,
  wraith: 0.5,
  hulk: 0.65,
  goblin_hexer: 0.4,
  orc_crusher: 0.45,
  bone_archer: 0.35,
  bone_knight: 0.5,
  hound_alpha: 0.45,
};

/** The same for any kind: a catalogue creature's comes from its Body. */
export const dropChance = (type: MonsterType, body: number): number => (DROP_CHANCE as Partial<Record<MonsterType, number>>)[type] ?? Math.min(0.75, 0.22 + 0.09 * body);

/** Consumables a drop may hold, with their weights. */
export const DROP_ITEMS: Array<[ConsumableId, number]> = [
  ['draught', 40],
  ['fire_flask', 20],
  ['holy_water', 15],
  ['smoke_bomb', 15],
  ['ember_scroll', 10],
  ['lantern_oil', 10],
];

export const LOOT = {
  /** After this many slain monsters in a row dropped nothing, the next one drops for sure. */
  pity: 3,
  /** Gold: goldPerBody × (max Body + 1) + goldStep × a random 0..goldSteps. */
  goldPerBody: 5,
  goldStep: 5,
  goldSteps: 3,
  /** Extra gold a boss drops. */
  bossGold: 60,
  /** Chance a drop also holds one consumable (a boss's always does). */
  itemChance: 0.3,
};

/** A critical hit (every attack die a hit, with two dice or more) deals this much more damage. */
export const CRIT_BONUS = 1;
