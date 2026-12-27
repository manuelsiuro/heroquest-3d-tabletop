// A hero's finds: gained, worn, handed over, and what they do at the start of a quest or a round.
// The rules on a party hero come first (the camp uses them too); in a quest the same moves also
// change Body and Mind at once, and tell the table.

import { maxMana } from '../mana';
import { FINDS, type FindId } from '../../content/finds/finds';
import { slotOf, type FindSlot } from '../../content/finds/powers';
import { findRegen, findSum, type PackedFind } from '../../content/finds/sum';
import { foesAwake } from '../queries';
import type { Ctx } from '../ctx';
import { roundWard } from '../growth';
import { linkSets } from './sets';
import type { HeroClass, HeroState, PartyHero } from '../types';

type Owner = Pick<PartyHero, 'cls' | 'equipment' | 'finds'>;

export const isRune = (id: FindId): boolean => FINDS[id].kind === 'rune';

/** The uses one of a find holds (an evoker, never used up, counts as one). */
const usesOf = (id: FindId): number => {
  const r = FINDS[id];
  return r.kind === 'use' ? (r.use.uses ?? 1) : 1;
};

/** How many of a find a pile holds: two wands are kept as one pile of uses, the last of them perhaps begun. */
export const piled = (p: PackedFind): number => Math.ceil(p.left / usesOf(p.id));

export const wearable = (cls: HeroClass, id: FindId): boolean => {
  const r = FINDS[id];
  return r.kind !== 'use' && !(r.kind === 'worn' && r.forbidden?.includes(cls));
};

/** Whether the hero has a find, worn or carried. */
export const ownsFind = ({ finds }: Pick<Owner, 'finds'>, id: FindId): boolean =>
  finds.spare.includes(id) || finds.pack.some((p) => p.id === id) || Object.values(finds.worn).includes(id);

/** A find between two owners: its uses left, and how far its deed is (a relic's). */
interface Handed extends PackedFind {
  deed?: number;
}

/** Puts a find in its owner's bags (`packed`: as it was, when it changes hands). */
export function stowFind({ finds }: Owner, id: FindId, packed?: Handed) {
  const rule = FINDS[id];
  if (rule.kind !== 'use') {
    finds.spare.push(id);
    if (packed?.deed) finds.deeds = { ...finds.deeds, [id]: Math.max(packed.deed, finds.deeds?.[id] ?? 0) };
    return;
  }
  const had = finds.pack.find((p) => p.id === id);
  const got = packed ?? { id, left: usesOf(id) };
  if (!had) finds.pack.push(got);
  else {
    had.left += got.left;
    if (got.ready !== undefined) had.ready = Math.max(had.ready ?? 0, got.ready);
  }
}

/** A find just gained: marked in the bags until the player looks at it. */
export function markNew({ finds }: Pick<Owner, 'finds'>, id: FindId) {
  if (!finds.fresh?.includes(id)) finds.fresh = [...(finds.fresh ?? []), id];
}

/** Those the player has not looked at yet, of all the hero still has. */
export const newFinds = (h: Pick<Owner, 'finds'>): FindId[] => (h.finds.fresh ?? []).filter((id) => ownsFind(h, id));

/** The player has looked at these finds. */
export function lookedAt({ finds }: Pick<Owner, 'finds'>, ids: readonly FindId[]) {
  const left = finds.fresh?.filter((id) => !ids.includes(id));
  if (left?.length) finds.fresh = left;
  else delete finds.fresh;
}

/** Takes a find that is not worn out of the bags (the whole pile of one that is used; a relic with its deed), or null when it is not there. */
export function takeFind({ finds }: Owner, id: FindId): Handed | null {
  lookedAt({ finds }, [id]);
  const at = finds.spare.indexOf(id);
  if (at >= 0) {
    finds.spare.splice(at, 1);
    const deed = finds.deeds?.[id];
    if (!deed || ownsFind({ finds }, id)) return { id, left: 1 };
    const { [id]: _, ...others } = finds.deeds!;
    if (Object.keys(others).length) finds.deeds = others;
    else delete finds.deeds;
    return { id, left: 1, deed };
  }
  const packed = finds.pack.findIndex((p) => p.id === id);
  return packed < 0 ? null : finds.pack.splice(packed, 1)[0];
}

/** Takes a single one out of the bags, of a pile the one begun. False when it is not there. */
export function takeOne(h: Owner, id: FindId): boolean {
  const p = h.finds.pack.find((x) => x.id === id);
  if (!p || piled(p) === 1) return takeFind(h, id) !== null;
  p.left = (piled(p) - 1) * usesOf(id);
  return true;
}

/** Wears a find the hero carries; what was in the slot goes to the bags. */
export function putOnFind(h: Owner, id: FindId): string | null {
  const slot = FINDS[id] && slotOf(FINDS[id]);
  if (!slot || !h.finds.spare.includes(id)) return 'err.noFind';
  if (!wearable(h.cls, id)) return 'err.findForbidden';
  lookedAt(h, [id]);
  h.finds.spare.splice(h.finds.spare.indexOf(id), 1);
  takeOffFind(h, slot);
  h.finds.worn[slot] = id;
  return null;
}

/** Takes off what is worn in a slot. */
export function takeOffFind(h: Owner, slot: FindSlot): string | null {
  const was = h.finds.worn[slot];
  if (!was) return 'err.noFind';
  delete h.finds.worn[slot];
  h.finds.spare.push(was);
  return null;
}

/** Whether a hero puts a find on as soon as they have it: its slot is free, and it takes no plain gear's place. */
function wearsAtOnce(h: Owner, id: FindId): boolean {
  const slot = slotOf(FINDS[id]);
  if (!slot || h.finds.worn[slot] || !wearable(h.cls, id)) return false;
  const e = h.equipment;
  return !((slot === 'weapon' && e.weapon) || (slot === 'armour' && e.body) || (slot === 'offhand' && e.shield));
}

/** A hero at the camp gains a find. */
export function receiveFind(h: Owner, id: FindId) {
  stowFind(h, id);
  if (wearsAtOnce(h, id)) putOnFind(h, id);
}

// ---------------------------------------------------------------- in a quest

const heroOf = (ctx: Ctx, id: HeroClass) => ctx.s.heroes.find((h) => h.id === id);

/**
 * Changes what a hero wears, their Body and Mind going up or down by as much at once: what is taken
 * off and put on again heals nothing. Refused to a hero whom it would leave without Body or Mind.
 * (A fallen hero, who still learns a rune, stays down.)
 */
function changing(h: HeroState, change: () => string | null): string | null {
  const was = structuredClone(h.finds);
  const err = change();
  if (err) return err;
  const gain = (key: 'body' | 'mind') => findSum(h, key) - findSum({ finds: was }, key);
  const body = gain('body');
  const mind = gain('mind');
  if (h.alive && ((body < 0 && h.body + body < 1) || (mind < 0 && h.mind + mind < 0))) {
    h.finds = was;
    return 'err.findNeeded';
  }
  h.maxBody = Math.max(1, h.maxBody + body);
  if (h.alive) h.body += body;
  h.mind = Math.max(0, h.mind + mind);
  h.mana = Math.min(h.mana, maxMana(h));
  return null;
}

/** A quest begins: finds are rested, and what is worn starts to work. After startGrowth. */
export function startFinds(heroes: HeroState[]) {
  linkSets(heroes);
  for (const h of heroes) {
    delete h.finds.recalled;
    delete h.finds.saved;
    for (const p of h.finds.pack) delete p.ready;
    h.maxBody = Math.max(1, h.maxBody + findSum(h, 'body'));
    h.body = h.maxBody;
    h.mind = Math.max(0, h.mind + findSum(h, 'mind'));
    h.mana = maxMana(h);
    h.ward = dawnWard(h);
  }
}

/** The ward a hero starts each round with, from talents and finds. */
export const dawnWard = (h: HeroState): number => Math.max(roundWard(h), findSum(h, 'ward'));

/** Healing finds work every few rounds. */
export function findRound(ctx: Ctx) {
  for (const h of ctx.s.heroes) {
    if (!h.alive || h.escaped || h.body >= h.maxBody) continue;
    const n = findRegen(h);
    if (!n || ctx.s.round % n !== 0) continue;
    h.body += 1;
    ctx.ev.push({ t: 'heal', to: h.id, amount: 1, cause: 'item' });
  }
}

/** Hero `who` gains find `id`, and may put it on at once (wearsAtOnce). The whole company learns a rune. */
export function gainFind(ctx: Ctx, who: HeroClass, id: FindId): string | null {
  const h = heroOf(ctx, who);
  if (!h?.alive) return 'err.noFind';
  ctx.ev.push({ t: 'findGain', hero: h.id, id });
  for (const o of isRune(id) ? ctx.s.heroes : [h]) {
    if (isRune(id) && ownsFind(o, id)) continue;
    stowFind(o, id);
    if (wearsAtOnce(o, id)) wearFind(ctx, o.id, id);
    markNew(o, id);
  }
  return null;
}

/** The hero wears a find they carry (costs no action). */
export function wearFind(ctx: Ctx, who: HeroClass, id: FindId): string | null {
  const h = heroOf(ctx, who);
  if (!h) return 'err.noFind';
  const err = changing(h, () => putOnFind(h, id));
  if (err) return err;
  linkSets(ctx.s.heroes);
  ctx.ev.push({ t: 'findWear', hero: h.id, id, slot: slotOf(FINDS[id])! });
  return null;
}

/** Takes off what is worn in a slot (costs no action). */
export function shedFind(ctx: Ctx, who: HeroClass, slot: FindSlot): string | null {
  const h = heroOf(ctx, who);
  if (!h?.alive) return 'err.noFind';
  const err = changing(h, () => takeOffFind(h, slot));
  if (err) return err;
  linkSets(ctx.s.heroes);
  ctx.ev.push({ t: 'findWear', hero: h.id, slot });
  return null;
}

/** Hands a find that is not worn (nor a rune, which each hero knows) to another hero, wherever they stand (costs no action). Not while foes are awake. */
export function giveFind(ctx: Ctx, from: HeroClass, to: HeroClass, id: FindId): string | null {
  const a = heroOf(ctx, from);
  const b = heroOf(ctx, to);
  if (from === to || !a?.alive || !b?.alive || !FINDS[id] || isRune(id)) return 'err.noFind';
  if (foesAwake(ctx.s)) return 'err.findFight';
  const given = takeFind(a, id);
  if (!given) return 'err.noFind';
  stowFind(b, id, given);
  // what it did once this quest is done, whoever wears it
  if (a.finds.saved?.includes(id)) (b.finds.saved ??= []).push(id);
  ctx.ev.push({ t: 'findGive', hero: from, to, id });
  return null;
}
