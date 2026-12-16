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
}

export const MONSTERS: Record<MonsterType, MonsterDef> = {
  goblin: { type: 'goblin', body: 1, mind: 1, atk: 2, def: 1, speed: 4 },
  orc: { type: 'orc', body: 1, mind: 2, atk: 3, def: 1, speed: 3 },
  skeleton: { type: 'skeleton', body: 1, mind: 0, atk: 2, def: 2, speed: 2, undead: true },
  ghoul: { type: 'ghoul', body: 2, mind: 1, atk: 3, def: 1, speed: 2, undead: true },
  hound: { type: 'hound', body: 1, mind: 1, atk: 2, def: 1, speed: 6 },
  cultist: { type: 'cultist', body: 1, mind: 3, atk: 1, def: 1, speed: 2, ranged: { dice: 2, range: 6 } },
  revenant: { type: 'revenant', body: 3, mind: 2, atk: 3, def: 2, speed: 2, construct: true, undead: true },
  sentinel: { type: 'sentinel', body: 4, mind: 3, atk: 4, def: 3, speed: 1, construct: true },
  hollow_king: { type: 'hollow_king', body: 8, mind: 5, atk: 4, def: 3, speed: 3, undead: true },
};
