// Mana: what spells cost. A caster's pool comes from their Mind; some comes back every round, more
// from potions and shrines (numbers: content/spells.ts MANA, content/items.ts, content/events.ts).

import { HEROES } from '../content/heroes';
import { findSum } from '../content/finds/sum';
import { MANA, SPELLS } from '../content/spells';
import type { Ctx } from './ctx';
import { echoes, echoReady, statPicks } from './growth';
import type { HeroState, PartyHero, SpellId } from './types';

/**
 * The most mana a hero can hold: their own Mind, with what their levels and finds add. (Not the Mind
 * of the moment: a wraith's chill weakens it, and leaves the pool alone.) None for who knows no magic.
 */
export const maxMana = (h: Pick<PartyHero, 'cls' | 'schools' | 'growth' | 'finds'>): number =>
  h.schools.length ? Math.max(1, HEROES[h.cls].mind + (h.growth ? statPicks(h.growth, 'mind') : 0) + findSum(h, 'mind') + findSum(h, 'mana')) : 0;

/** Whether a recall power pays for the next spell: the first ones of a quest cost nothing. */
const recallReady = (h: HeroState): boolean => (h.finds.recalled ?? 0) < findSum(h, 'recall');

/** What casting a spell takes from this hero now: nothing while Echo or a recall power keeps it. */
export const manaCost = (h: HeroState, spell: SpellId): number => (echoReady(h) || recallReady(h) ? 0 : SPELLS[spell].mana);

/** The hero pays for a spell: Echo first, then a recall power, then their mana. */
export function payMana(h: HeroState, spell: SpellId) {
  if (echoes(h)) return;
  if (recallReady(h)) h.finds.recalled = (h.finds.recalled ?? 0) + 1;
  else h.mana -= SPELLS[spell].mana;
}

/** Rounds until the hero can pay for a spell, from what comes back by itself (0: now; null: their pool is too small). */
export function roundsToCast(h: HeroState, spell: SpellId): number | null {
  const cost = manaCost(h, spell);
  if (cost > maxMana(h)) return null;
  return Math.max(0, Math.ceil((cost - h.mana) / MANA.perRound));
}

/** Gives mana back, up to the hero's most. Returns how much. */
export function refill(h: HeroState, n: number): number {
  const got = Math.max(0, Math.min(n, maxMana(h) - h.mana));
  h.mana += got;
  return got;
}

/** The same, told as an event. */
export function giveMana(ctx: Ctx, h: HeroState, n: number) {
  const amount = refill(h, n);
  if (amount > 0) ctx.ev.push({ t: 'mana', to: h.id, amount });
}

/** A new round: a little comes back to every caster still in the quest. */
export function manaRound(heroes: HeroState[]) {
  for (const h of heroes) if (h.alive && !h.escaped) refill(h, MANA.perRound);
}
