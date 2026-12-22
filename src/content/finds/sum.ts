// What a hero's finds add up to: what is worn, the gems carried, the runes won. Content only, so
// the stats, the trinkets and the engine may all ask. A hero without finds (every written quest) has 0 of everything.

import type { School } from '../../engine/types';
import type { Ail } from '../bestiary/traits';
import { FINDS, type FindId } from './finds';
import { FIND_SLOTS, type FindSlot, type PowerId, type Powers } from './powers';

/** One find in the pack that is used: the uses left, and for an evoker the round it is ready again. */
export interface PackedFind {
  id: FindId;
  left: number;
  ready?: number;
}

/** A hero's finds in a delve run (dropped when the run ends, as experience is). */
export interface HeroFinds {
  /** The run they belong to (as HeroGrowth.run). */
  run: string;
  worn: Partial<Record<FindSlot, FindId>>;
  /** Worn kinds carried but not worn. */
  spare: FindId[];
  pack: PackedFind[];
  gems: FindId[];
  runes: FindId[];
  /** This floor: spells the recall powers kept, and the lives a saver gave back. */
  recalled?: number;
  saved?: FindId[];
}

export type FindsOwner = { finds?: HeroFinds };

/** The powers at work on the hero, each with the find it comes from. */
export function activePowers(h: FindsOwner): Array<{ id: FindId; powers: Powers }> {
  const f = h.finds;
  if (!f) return [];
  const ids = [...FIND_SLOTS.flatMap((slot) => f.worn[slot] ?? []), ...f.gems, ...f.runes];
  return ids.flatMap((id) => {
    const r = FINDS[id];
    return r.kind === 'use' ? [] : [{ id, powers: r.powers }];
  });
}

type NumberPower = { [K in PowerId]-?: NonNullable<Powers[K]> extends number ? K : never }[PowerId];

/** The sum of a number power over the hero's finds. */
export function findSum(h: FindsOwner, key: NumberPower): number {
  if (!h.finds) return 0;
  return activePowers(h).reduce((n, p) => n + (p.powers[key] ?? 0), 0);
}

/** The best of a power that does not add up (healing every n rounds: the shortest). */
export const findRegen = (h: FindsOwner): number => activePowers(h).reduce((n, p) => (p.powers.regen && (!n || p.powers.regen < n) ? p.powers.regen : n), 0);

export const findHas = (h: FindsOwner, key: 'reach' | 'free'): boolean => Boolean(h.finds) && activePowers(h).some((p) => p.powers[key]);
export const findProof = (h: FindsOwner, ail: Ail): boolean => Boolean(h.finds) && activePowers(h).some((p) => p.powers.proof?.includes(ail));

/** Attack dice added to a spell of this school. */
export const findSpellDice = (h: FindsOwner, school: School): number =>
  activePowers(h).reduce((n, p) => n + (p.powers.spell ?? 0) + (p.powers.school?.[0] === school ? p.powers.school[1] : 0), 0);
