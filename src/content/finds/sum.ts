// What a hero's finds add up to: what is worn in each slot, a relic's second power once it is awake
// (./legends.ts), and the sets (./sets.ts). Content only, so the stats, the trinkets and the engine may
// all ask.

import type { School } from '../../engine/types';
import type { Ail } from '../bestiary/traits';
import { FINDS, type FindId } from './finds';
import { relicOf } from './legends';
import { FIND_SLOTS, type FindSlot, type PowerId, type Powers } from './powers';
import { setOf, setRule, type SetId } from './sets';

/** One find in the pack that is used: the uses left, and for an evoker the round it is ready again. */
export interface PackedFind {
  id: FindId;
  left: number;
  ready?: number;
}

/** A hero's finds: kept from quest to quest. */
export interface HeroFinds {
  worn: Partial<Record<FindSlot, FindId>>;
  /** Wearable finds carried but not worn (gems and runes too). */
  spare: FindId[];
  pack: PackedFind[];
  /** Gained, and not looked at in the bags yet. */
  fresh?: FindId[];
  /** This quest: spells the recall powers paid for, and the lives a saver gave back. */
  recalled?: number;
  saved?: FindId[];
  /** How far a relic's deed is, for the relics the hero has: it goes with them from hand to hand. */
  deeds?: Partial<Record<FindId, number>>;
  /** The pieces of shared sets the companions wear (linkSets, engine/finds/relics.ts). */
  kin?: FindId[];
}

export const noFinds = (): HeroFinds => ({ worn: {}, spare: [], pack: [] });

export type FindsOwner = { finds: HeroFinds };

/** Every find the hero has, worn or carried: one entry a slot, a place in the bags or a pile. */
export const findsHeld = ({ finds }: FindsOwner): FindId[] => [...Object.values(finds.worn), ...finds.spare, ...finds.pack.map((p) => p.id)];

/** Whether a hero's relic has woken. */
export const isAwake = ({ finds }: FindsOwner, id: FindId): boolean => {
  const relic = relicOf(id);
  return relic !== null && (finds.deeds?.[id] ?? 0) >= relic.n;
};

/** The pieces of a set that count for the hero. */
export function setPieces({ finds }: FindsOwner, set: SetId): FindId[] {
  const { pieces, shared } = setRule(set);
  return pieces.filter((id) => Object.values(finds.worn).includes(id) || (shared && finds.kin?.includes(id)));
}

/** The powers at work on the hero, each with the find or the set it comes from. */
export function activePowers(h: FindsOwner): Array<{ id: FindId | SetId; powers: Powers }> {
  const out: Array<{ id: FindId | SetId; powers: Powers }> = [];
  const sets = new Set<SetId>();
  for (const slot of FIND_SLOTS) {
    const id = h.finds.worn[slot];
    if (!id) continue;
    const r = FINDS[id];
    if (r.kind === 'use') continue;
    out.push({ id, powers: r.powers });
    if (isAwake(h, id)) out.push({ id, powers: relicOf(id)!.wakes });
    const set = setOf(id);
    if (set) sets.add(set);
  }
  for (const id of sets) {
    const { two, three } = setRule(id);
    const n = setPieces(h, id).length;
    if (n >= 2) out.push({ id, powers: two });
    if (n >= 3 && three) out.push({ id, powers: three });
  }
  return out;
}

type NumberPower = { [K in PowerId]-?: NonNullable<Powers[K]> extends number ? K : never }[PowerId];

/** The sum of a number power over the hero's finds. */
export function findSum(h: FindsOwner, key: NumberPower): number {
  return activePowers(h).reduce((n, p) => n + (p.powers[key] ?? 0), 0);
}

/** The best of a power that does not add up (healing every n rounds: the shortest). */
export const findRegen = (h: FindsOwner): number => activePowers(h).reduce((n, p) => (p.powers.regen && (!n || p.powers.regen < n) ? p.powers.regen : n), 0);

export const findHas = (h: FindsOwner, key: 'reach' | 'free'): boolean => activePowers(h).some((p) => p.powers[key]);
export const findProof = (h: FindsOwner, ail: Ail): boolean => activePowers(h).some((p) => p.powers.proof?.includes(ail));

/** Attack dice added to a spell of this school. */
export const findSpellDice = (h: FindsOwner, school: School): number =>
  activePowers(h).reduce((n, p) => n + (p.powers.spell ?? 0) + (p.powers.school?.[0] === school ? p.powers.school[1] : 0), 0);
