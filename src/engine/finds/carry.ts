// A hero's finds: gained, worn, handed over, carried down the stair (as growth is), and what they
// do at the start of a floor or a round. Beside growth: imports only content, ctx and types.

import { FINDS, type FindId } from '../../content/finds/finds';
import type { FindSlot, Powers } from '../../content/finds/powers';
import { findRegen, findSum, type HeroFinds } from '../../content/finds/sum';
import { parseDelveId } from '../../content/delve/spec';
import type { Ctx } from '../ctx';
import { delveRun, roundWard } from '../growth';
import type { HeroClass, HeroState, PartyHero } from '../types';

const fresh = (run: string): HeroFinds => ({ run, worn: {}, spare: [], pack: [], gems: [], runes: [] });
const heroOf = (ctx: Ctx, id: HeroClass) => ctx.s.heroes.find((h) => h.id === id);

export const wearable = (cls: HeroClass, id: FindId): boolean => {
  const r = FINDS[id];
  return r.kind === 'worn' && !r.forbidden?.includes(cls);
};

/** Body and Mind follow the finds at once: called with +1 when powers start to work, -1 when they stop. */
function apply(h: HeroState, p: Powers, sign: 1 | -1) {
  if (p.body) {
    h.maxBody = Math.max(1, h.maxBody + sign * p.body);
    h.body = Math.max(1, Math.min(h.maxBody, h.body + (sign * p.body > 0 ? Math.abs(p.body) : 0)));
  }
  if (p.mind) h.mind = Math.max(0, h.mind + sign * p.mind);
}

/** A floor begins: the run's finds come along (evokers rested), others are left behind. After startGrowth. */
export function startFinds(heroes: HeroState[], questId: string) {
  const d = parseDelveId(questId);
  for (const h of heroes) {
    const f = h.finds;
    if (!f) continue;
    if (!d || d.floor === 0 || f.run !== delveRun(d)) {
      delete h.finds;
      continue;
    }
    delete f.recalled;
    delete f.saved;
    for (const p of f.pack) delete p.ready;
    const body = findSum(h, 'body');
    h.maxBody = Math.max(1, h.maxBody + body);
    h.body = h.maxBody;
    h.mind = Math.max(0, h.mind + findSum(h, 'mind'));
    h.ward = dawnWard(h);
  }
}

/** The finds a hero takes to the next floor of the run (their gems were sold at the stair). */
export function carriedFinds(questId: string, h: Pick<PartyHero, 'finds'>): HeroFinds | undefined {
  const d = parseDelveId(questId);
  if (!d || !h.finds || d.floor >= d.floors - 1) return undefined;
  return { ...structuredClone(h.finds), gems: [] };
}

/** The ward a hero starts each round with, from talents and finds. */
export const dawnWard = (h: HeroState): number => Math.max(roundWard(h), findSum(h, 'ward'));

/** Healing finds work every few rounds. */
export function findRound(ctx: Ctx) {
  for (const h of ctx.s.heroes) {
    if (!h.finds || !h.alive || h.escaped || h.body >= h.maxBody) continue;
    const n = findRegen(h);
    if (!n || ctx.s.round % n !== 0) continue;
    h.body += 1;
    ctx.ev.push({ t: 'heal', to: h.id, amount: 1, cause: 'item' });
  }
}

/** Puts a find in its owner's bags. */
function pack(f: HeroFinds, id: FindId) {
  const rule = FINDS[id];
  if (rule.kind === 'rune') f.runes.push(id);
  else if (rule.kind === 'gem') f.gems.push(id);
  else if (rule.kind === 'use') {
    const had = f.pack.find((p) => p.id === id);
    if (!had) f.pack.push({ id, left: rule.use.uses ?? 1 });
    else if (rule.use.uses) had.left += rule.use.uses;
  } else f.spare.push(id);
}

/** Whether a hero puts a find on as soon as they have it: its slot is free, and it takes no Armory piece's place. */
function wearsAtOnce(h: Pick<PartyHero, 'cls' | 'equipment' | 'finds'>, id: FindId): boolean {
  const rule = FINDS[id];
  if (rule.kind !== 'worn' || h.finds?.worn[rule.slot] || !wearable(h.cls, id)) return false;
  const e = h.equipment;
  return !((rule.slot === 'weapon' && e.weapon) || (rule.slot === 'armour' && e.body) || (rule.slot === 'offhand' && e.shield));
}

/** A hero between two floors gains a find (the merchant's): what it does starts with the floor `questId`. */
export function withFind(p: PartyHero, questId: string, id: FindId): PartyHero {
  const d = parseDelveId(questId);
  if (!d) return p;
  const h = structuredClone(p);
  const f = (h.finds ??= fresh(delveRun(d)));
  const rule = FINDS[id];
  if (rule.kind === 'worn' && wearsAtOnce(h, id)) f.worn[rule.slot] = id;
  else pack(f, id);
  return h;
}

/** Hero `who` gains find `id`. A worn kind may go on at once (wearsAtOnce); a rune blesses the whole company. */
export function gainFind(ctx: Ctx, who: HeroClass, id: FindId): string | null {
  const d = parseDelveId(ctx.s.questId);
  const h = heroOf(ctx, who);
  if (!d || !h?.alive) return 'err.noFind';
  const rule = FINDS[id];
  for (const o of rule.kind === 'rune' ? ctx.s.heroes : [h]) {
    const f = (o.finds ??= fresh(delveRun(d)));
    if (f.runes.includes(id)) continue;
    pack(f, id);
    if (rule.kind === 'rune' || rule.kind === 'gem') apply(o, rule.powers, 1);
  }
  ctx.ev.push({ t: 'findGain', hero: h.id, id });
  if (wearsAtOnce(h, id)) wearFind(ctx, who, id);
  return null;
}

/** The hero wears a find they carry (costs no action); what was in the slot goes to the pack. */
export function wearFind(ctx: Ctx, who: HeroClass, id: FindId): string | null {
  const h = heroOf(ctx, who);
  const rule = FINDS[id];
  const at = h?.finds?.spare.indexOf(id) ?? -1;
  if (!h?.alive || !h.finds || at < 0 || !rule || rule.kind !== 'worn') return 'err.noFind';
  if (!wearable(h.cls, id)) return 'err.findForbidden';
  h.finds.spare.splice(at, 1);
  shed(h, rule.slot);
  h.finds.worn[rule.slot] = id;
  apply(h, rule.powers, 1);
  ctx.ev.push({ t: 'findWear', hero: h.id, id, slot: rule.slot });
  return null;
}

function shed(h: HeroState, slot: FindSlot) {
  const was = h.finds!.worn[slot];
  if (!was) return;
  const rule = FINDS[was];
  delete h.finds!.worn[slot];
  h.finds!.spare.push(was);
  if (rule.kind === 'worn') apply(h, rule.powers, -1);
}

/** Takes off what is worn in a slot. */
export function shedFind(ctx: Ctx, who: HeroClass, slot: FindSlot): string | null {
  const h = heroOf(ctx, who);
  if (!h?.alive || !h.finds?.worn[slot]) return 'err.noFind';
  shed(h, slot);
  ctx.ev.push({ t: 'findWear', hero: h.id, slot });
  return null;
}

/** Hands a find that is not worn to another hero of the company, wherever they stand (costs no action). */
export function giveFind(ctx: Ctx, from: HeroClass, to: HeroClass, id: FindId): string | null {
  const a = heroOf(ctx, from);
  const b = heroOf(ctx, to);
  if (from === to || !a?.alive || !b?.alive || !a.finds) return 'err.noFind';
  const g = (b.finds ??= fresh(a.finds.run));
  const spare = a.finds.spare.indexOf(id);
  const pack = a.finds.pack.findIndex((p) => p.id === id);
  if (spare >= 0) g.spare.push(...a.finds.spare.splice(spare, 1));
  else if (pack >= 0) {
    const [p] = a.finds.pack.splice(pack, 1);
    const had = g.pack.find((x) => x.id === id);
    if (had) {
      had.left += p.left;
      if (p.ready !== undefined) had.ready = Math.max(had.ready ?? 0, p.ready);
    } else g.pack.push(p);
  } else return 'err.noFind';
  ctx.ev.push({ t: 'findGive', hero: from, to, id });
  return null;
}

/** The recall powers keep the first spells of a floor. True when this one is kept. */
export function recalls(h: HeroState): boolean {
  const n = findSum(h, 'recall');
  if (!h.finds || (h.finds.recalled ?? 0) >= n) return false;
  h.finds.recalled = (h.finds.recalled ?? 0) + 1;
  return true;
}
