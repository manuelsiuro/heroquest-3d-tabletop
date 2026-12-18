import { HeroDamageCause, TrapType } from '../engine/types';

export interface TrapDef {
  /** Fixed damage to the hero who springs it. */
  damage?: number;
  /** Or: attack dice rolled, each hit a wound (no defence roll). */
  dice?: number;
  /** The fixed damage also strikes every hero next to them. */
  splash?: boolean;
  cause: HeroDamageCause;
}

/** What each trap does when a hero walks onto it (the walk ends there). */
export const TRAPS: Record<TrapType, TrapDef> = {
  pit: { damage: 1, cause: 'trap' },
  spear: { dice: 2, cause: 'trap' },
  glyph: { damage: 1, splash: true, cause: 'fire' },
};
