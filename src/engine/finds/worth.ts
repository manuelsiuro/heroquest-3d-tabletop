// How well a hero is equipped, as one rough number: whom a find suits best (the item cards), and what
// the bot compares two pieces by.

import { FINDS, type FindId } from '../../content/finds/finds';
import { isRelic, RELICS } from '../../content/finds/legends';
import { slotOf, type PowerId, type Powers } from '../../content/finds/powers';
import { activePowers, isAwake, type FindsOwner } from '../../content/finds/sum';
import { heroAtk, heroDef, heroRanged, heroSpeed } from '../stats';
import type { HeroClass, PartyHero } from '../types';
import { isRune, putOnFind, wearable } from './carry';

/** What one more of a power is worth beside the stats' dice (an attack or defence die: 2). */
const POWER_WORTH: Partial<Record<PowerId, number>> = {
  body: 1,
  undead: 0.7, construct: 0.4, lord: 0.4, fresh: 0.8, cull: 0.6, solo: 0.5, gang: 0.7, brink: 0.5, gloam: 0.4,
  guard: 0.5, brace: 0.8, pierce: 1.2, sear: 2, stun: 0.06, leech: 1.2, cleave: 0.5, rend: 0.7, cow: 0.7,
  feast: 1, spoils: 0.05, hush: 0.4, surge: 0.2, spikes: 0.6, grit: 0.8, slip: 0.08, saver: 1.5, ward: 2, herbs: 0.4,
  purse: 0.01, eyes: 0.3, mind: 0.3,
};
const CASTER: Partial<Record<HeroClass, number>> = { arcanist: 1.6, ranger: 0.7 };

/** What a relic's second power is worth while it still sleeps, as a share. */
const ASLEEP = 0.3;

/** What powers are worth to a hero. */
function powersWorth(h: PartyHero, powers: Powers): number {
  const caster = CASTER[h.cls] ?? 0;
  let n = 0;
  for (const [k, v] of Object.entries(powers)) {
    if (typeof v === 'number') n += k === 'spell' ? v * caster : k === 'recall' ? v * caster * 0.4 : k === 'regen' ? 4 / v : (POWER_WORTH[k as PowerId] ?? 0) * v;
    else if (k === 'school') n += h.schools.includes((v as [PartyHero['schools'][number], number])[0]) ? (v as [string, number])[1] * caster * 0.6 : 0;
    else n += k === 'proof' ? 0.3 * (v as string[]).length : 0.4;
  }
  return n;
}

export function worth(h: PartyHero): number {
  const caster = CASTER[h.cls] ?? 0;
  let n = heroDef(h) * 2 + heroSpeed(h) * 0.3 + (h.equipment.focus ?? 0) * caster;
  // the arcanist casts more than they strike
  n += h.cls === 'ranger' ? Math.max(heroRanged(h), heroAtk(h)) * 2 : heroAtk(h) * (h.cls === 'arcanist' ? 1 : 2);
  for (const { powers } of activePowers(h)) n += powersWorth(h, powers);
  for (const id of Object.values(h.finds.worn)) if (isRelic(id) && !isAwake(h, id)) n += powersWorth(h, RELICS[id].wakes) * ASLEEP;
  return n;
}

/** The hero with find `id` on, from the bags of `owner` (a relic with its deed), their own if it does not say. */
export function wearing(h: PartyHero, id: FindId, owner: FindsOwner = h): PartyHero {
  const deed = owner.finds.deeds?.[id];
  const n = { ...h, finds: { ...h.finds, worn: { ...h.finds.worn }, spare: [...h.finds.spare, id], ...(deed ? { deeds: { ...h.finds.deeds, [id]: deed } } : {}) } };
  putOnFind(n, id);
  return n;
}

/** What a hero gains by wearing a find: nothing if it is not worn, or not by them. */
export const wearGain = (h: PartyHero, id: FindId, owner?: FindsOwner): number => (slotOf(FINDS[id]) && wearable(h.cls, id) ? worth(wearing(h, id, owner)) - worth(h) : 0);

/** Who in the company gains the most by wearing a find, and how much. */
export const bestFor = (party: readonly PartyHero[], id: FindId): { cls: HeroClass; gain: number } =>
  party.map((h) => ({ cls: h.cls, gain: wearGain(h, id) })).reduce((a, b) => (b.gain > a.gain ? b : a));

/** The companion who gains more than hero `h` from a find that may change hands, or null. */
export function betterFor(party: readonly PartyHero[], h: PartyHero, id: FindId): HeroClass | null {
  if (isRune(id)) return null;
  let most = Math.max(0, wearGain(h, id)) + 0.01;
  let who: HeroClass | null = null;
  for (const o of party) {
    const gain = o.cls === h.cls ? 0 : wearGain(o, id, h);
    if (gain > most) [most, who] = [gain, o.cls];
  }
  return who;
}
