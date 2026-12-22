// Opening a chest: a strongbox's lock, a trap, gold, belt items, valuables and finds, a weapon
// rack's gear, an ornate chest's trinket offer. Also the cache of gear a treasure card or a rack holds.

import { LOCK } from '../content/chests';
import { XP } from '../content/growth';
import { ITEMS } from '../content/items';
import { CACHE_GOLD, cachePoolFor } from '../content/treasure';
import { foundGold } from '../content/trinkets';
import { canBuy, gearWorth, tradeInRefund, wearFree } from './gear';
import { damageHero, makeOffer } from './combat';
import type { Ctx } from './ctx';
import { addConsumable } from './party';
import { d6, int } from './rng';
import { takeChestKey } from './doors';
import { gainFind } from './finds/carry';
import { gainXp } from './growth';
import { ChestState, HeroState, ItemId, KeyColor } from './types';

/** A cache's gear: an item the hero may wear that improves an empty slot or a cheaper weapon, or null. */
function cacheGear(ctx: Ctx, h: HeroState): ItemId | null {
  const e = h.equipment;
  const fits = cachePoolFor(ctx.q.order).filter((item) => {
    const def = ITEMS[item];
    if (canBuy({ ...h, gold: 1e9 }, item)) return false;
    // a better blade (a forged rune counts), or a crossbow only for empty hands (it would take a melee weapon's dice away)
    if (def.slot === 'weapon') return !e.weapon || (!def.ranged && !ITEMS[e.weapon].ranged && gearWorth(h, e.weapon) < def.price);
    if (def.slot === 'body') return !e.body;
    if (def.slot === 'helm') return !e.helm;
    if (def.slot === 'shield') return !e.shield;
    return false;
  });
  return fits.length ? fits[int(ctx.s, fits.length)] : null;
}

/** The hero puts on a cache's gear, and is paid what a trader would give for the gear it replaces. Null: nothing in it is an upgrade. */
export function takeCache(ctx: Ctx, h: HeroState): { gear: ItemId; gold: number } | null {
  const gear = cacheGear(ctx, h);
  if (!gear) return null;
  const gold = tradeInRefund(h, gear);
  h.equipment = wearFree(h, gear).equipment;
  return { gear, gold };
}

/** What the hero adds to the d6 against a strongbox's lock (the tries already made count too). */
const lockBonus = (h: HeroState, c: ChestState) =>
  (h.cls === 'ranger' ? LOCK.rangerBonus : 0) + (h.trinket === 'picklock_ring' ? LOCK.ringBonus : 0) + (c.picks ?? 0) * LOCK.perTry;

/**
 * A key the hero carries (the floor's door keys, engine/doors.ts) turns a strongbox's crude lock
 * without a roll; the key stays with the hero for its door.
 */
const strongboxKey = (h: HeroState): KeyColor | undefined => h.keys?.[0];

/** Opens (or tries the lock of) a chest. The interact action checked the hero may. */
export function openChest(ctx: Ctx, h: HeroState, c: ChestState) {
  const { s } = ctx;
  h.turn.acted = true;
  const key = c.locked ? strongboxKey(h) : undefined;
  if (key) ctx.ev.push({ t: 'lockpick', hero: h.id, id: c.id, die: 0, bonus: 0, need: LOCK.need, ok: true, key });
  else if (c.locked) {
    const die = d6(s);
    const bonus = lockBonus(h, c);
    const ok = die + bonus >= LOCK.need;
    ctx.ev.push({ t: 'lockpick', hero: h.id, id: c.id, die, bonus, need: LOCK.need, ok });
    if (!ok) {
      c.picks = (c.picks ?? 0) + 1;
      return;
    }
  }
  c.locked = false;
  c.opened = true;
  let gold = foundGold(h, c.gold);
  // a rack's cache: gear the hero may wear, or its gold when nothing in it is an upgrade
  let gear: ItemId | undefined;
  if (c.gear) {
    const cache = takeCache(ctx, h);
    gear = cache?.gear;
    gold += cache ? cache.gold : foundGold(h, CACHE_GOLD);
  }
  const valuables = c.valuables ?? [];
  h.valuables.push(...valuables);
  h.gold += gold;
  for (const it of c.items) addConsumable(h, it);
  if (c.relic) h.relic = c.relic;
  // a trap found by a search, or a picklock ring's wearer, opens it safely
  const trap = c.trapFound || h.trinket === 'picklock_ring' ? 0 : c.trap;
  const extra = { ...(c.relic ? { relic: c.relic } : {}), ...(valuables.length ? { valuables: valuables.slice() } : {}), ...(gear ? { gear } : {}) };
  ctx.ev.push({ t: 'chest', hero: h.id, id: c.id, gold, items: c.items, trap, ...extra });
  // the key inside is taken before the trap goes off
  takeChestKey(ctx, h, c);
  gainXp(ctx, h.id, XP.chest, 'chest');
  if (trap) damageHero(ctx, h, trap, 'chest');
  // the trap may have felled the opener: the find then goes to a companion
  const taker = h.alive ? h : s.heroes.find((o) => o.alive);
  if (taker) for (const id of c.finds ?? []) gainFind(ctx, taker.id, id);
  if (c.trinket && h.alive) makeOffer(ctx, h.id, 'reliquary');
}
