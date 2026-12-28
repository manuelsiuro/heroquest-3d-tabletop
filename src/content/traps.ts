import type { Ail } from './bestiary/traits';
import { HeroDamageCause, TrapType } from '../engine/types';

export interface TrapDef {
  /** Fixed damage to the hero who springs it. */
  damage?: number;
  /** Or: attack dice rolled, each hit a wound (no defence roll). */
  dice?: number;
  /** The fixed damage also strikes every hero next to them. */
  splash?: boolean;
  cause: HeroDamageCause;
  /** What it leaves on the hero: the ailment, its strength, the rounds it lasts. */
  ail?: [Ail, number, number];
}

/** Numbers of what some traps do besides (engine/trapWays.ts). */
export const TRAP = {
  /** alarm: foes within this Chebyshev distance wake. */
  alarmRange: 5,
  /** boulder: how far it rolls. */
  boulderRoll: 4,
  /** drain: mana it drinks (from one without any: `drainHurt` damage). */
  drainMana: 2,
  drainHurt: 1,
  /** lodestone: heroes in metal armour within this many steps in sight are dragged beside it. */
  pull: 3,
  /** ash: the cloud's reach, and the rounds it hangs after this one. */
  ashReach: 1,
  ashRounds: 1,
};

/** What each trap does when a hero walks onto it (the walk ends there). */
export const TRAPS: Record<TrapType, TrapDef> = {
  pit: { damage: 1, cause: 'trap' },
  spear: { dice: 2, cause: 'trap' },
  glyph: { damage: 1, splash: true, cause: 'fire' },
  // (the Deep Vaults' own: what they do besides is in engine/trapWays.ts)
  net: { cause: 'trap', ail: ['slow', 3, 1] },
  gas: { cause: 'poison', ail: ['poison', 1, 2] },
  alarm: { cause: 'trap' },
  frost: { damage: 1, cause: 'trap' },
  boulder: { damage: 1, cause: 'trap' },
  whirl: { cause: 'trap' },
  drain: { cause: 'trap' },
  lodestone: { cause: 'trap' },
  maw: { damage: 1, cause: 'trap' },
  ash: { cause: 'trap' },
};
