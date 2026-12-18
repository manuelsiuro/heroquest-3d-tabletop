import { MonsterType } from '../engine/types';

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
  // Ways of their own (numbers in content/pieces.ts, BEHAVIOUR):
  /** Felled (not by fire or holy water, not a boss), it leaves bones that rise once. */
  rises?: boolean;
  /** Placed next to a sarcophagus, it lurks in it until a hero comes near. */
  lurks?: boolean;
  /** Bites harder when a packmate also touches its prey, and seeks such a place. */
  pack?: boolean;
  /** With no hero next to it, may begin a ritual that brings a skeleton unless wounded. */
  ritual?: boolean;
}

export const MONSTERS: Record<MonsterType, MonsterDef> = {
  goblin: { type: 'goblin', body: 1, mind: 1, atk: 2, def: 1, speed: 4 },
  orc: { type: 'orc', body: 1, mind: 2, atk: 3, def: 1, speed: 3 },
  skeleton: { type: 'skeleton', body: 1, mind: 0, atk: 2, def: 2, speed: 2, undead: true, rises: true },
  ghoul: { type: 'ghoul', body: 2, mind: 1, atk: 3, def: 1, speed: 2, undead: true, lurks: true },
  hound: { type: 'hound', body: 1, mind: 1, atk: 2, def: 1, speed: 6, pack: true },
  cultist: { type: 'cultist', body: 1, mind: 3, atk: 1, def: 1, speed: 2, ranged: { dice: 2, range: 6 }, ritual: true },
  revenant: { type: 'revenant', body: 3, mind: 2, atk: 3, def: 2, speed: 2, construct: true, undead: true },
  sentinel: { type: 'sentinel', body: 4, mind: 3, atk: 4, def: 3, speed: 1, construct: true },
  hollow_king: { type: 'hollow_king', body: 8, mind: 5, atk: 4, def: 3, speed: 3, undead: true },
};
