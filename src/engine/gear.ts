// A hero's plain gear (content/items.ts; finds: finds/carry.ts): what may be bought, forged, worn or taken off. Pure, on a hero between
// quests or in one.

import { HEROES } from '../content/heroes';
import { ITEMS } from '../content/items';
import { addConsumable } from './party';
import type { ConsumableId, ItemId, PartyHero } from './types';

/** Gold cost to forge a +1 rune onto equipped weapon or body armour. */
export const RUNE_FORGE_COST = 400;
/** Gold cost to forge a caster's arcane focus (+1 attack spell die). */
export const FOCUS_FORGE_COST = 350;
export type ForgeKind = 'weaponRune' | 'armorRune' | 'focus';

/** Gold refunded (50%) when replacing gear or dropping a buckler for a two-handed weapon (including forged runes). */
export function tradeInRefund(p: PartyHero, item: ItemId): number {
  const def = ITEMS[item];
  const e = p.equipment;
  let refund = 0;
  if (def.slot === 'weapon') {
    if (e.weapon) refund += Math.floor(ITEMS[e.weapon].price / 2);
    if (e.weaponRune) refund += Math.floor((e.weaponRune * RUNE_FORGE_COST) / 2);
    if (def.twoHanded && e.shield) refund += Math.floor(ITEMS.buckler.price / 2);
  } else if (def.slot === 'body' && e.body) {
    refund += Math.floor(ITEMS[e.body].price / 2);
    if (e.armorRune) refund += Math.floor((e.armorRune * RUNE_FORGE_COST) / 2);
  }
  return refund;
}

/** Checks whether a hero may purchase a +1 weapon/armour rune or caster arcane focus. */
export function canForge(p: PartyHero, kind: ForgeKind): string | null {
  const e = p.equipment;
  if (kind === 'weaponRune') {
    if (!e.weapon) return 'shop.needWeapon';
    if (e.weaponRune) return 'shop.owned';
    return p.gold < RUNE_FORGE_COST ? 'shop.tooPoor' : null;
  }
  if (kind === 'armorRune') {
    if (!e.body) return 'shop.needArmor';
    if (e.armorRune) return 'shop.owned';
    return p.gold < RUNE_FORGE_COST ? 'shop.tooPoor' : null;
  }
  if (HEROES[p.cls].schools <= 0) return 'shop.forbidden';
  if (e.focus) return 'shop.owned';
  return p.gold < FOCUS_FORGE_COST ? 'shop.tooPoor' : null;
}

export function canBuy(p: PartyHero, item: ItemId): string | null {
  const def = ITEMS[item];
  if (def.forbidden?.includes(p.cls)) return 'shop.forbidden';
  if (item === 'trap_kit' && HEROES[p.cls].runecraft) return 'shop.forbidden';
  const e = p.equipment;
  if (def.slot === 'weapon' && e.weapon === item) return 'shop.owned';
  if (def.slot === 'helm' && e.helm) return 'shop.owned';
  if (def.slot === 'shield' && e.shield) return 'shop.owned';
  if (def.slot === 'body' && e.body === item) return 'shop.owned';
  if (def.slot === 'body' && e.body === 'plate' && item === 'chain_mail') return 'shop.better';
  if (def.slot === 'shield' && e.weapon && ITEMS[e.weapon].twoHanded) return 'shop.twoHanded';
  const netCost = Math.max(0, def.price - tradeInRefund(p, item));
  if (p.gold < netCost) return 'shop.tooPoor';
  return null;
}

/** Buys an item. Replacing weapon/body armour (or dropping a buckler for a two-handed weapon) refunds 50% trade-in gold. */
export function buy(p: PartyHero, item: ItemId): PartyHero {
  if (canBuy(p, item)) return p;
  const def = ITEMS[item];
  const refund = tradeInRefund(p, item);
  const n: PartyHero = structuredClone(p);
  n.gold = n.gold - def.price + refund;
  if (def.slot === 'weapon') {
    n.equipment.weapon = item as PartyHero['equipment']['weapon'];
    delete n.equipment.weaponRune;
    if (def.twoHanded) n.equipment.shield = false;
  } else if (def.slot === 'helm') n.equipment.helm = true;
  else if (def.slot === 'shield') n.equipment.shield = true;
  else if (def.slot === 'body') {
    n.equipment.body = item as 'chain_mail' | 'plate';
    delete n.equipment.armorRune;
  } else if (def.slot === 'consumable') addConsumable(n, item as ConsumableId);
  return n;
}

export type GearSlot = 'weapon' | 'helm' | 'shield' | 'body';

/** A copy of the hero with nothing in `slot`. */
export function unequip<T extends PartyHero>(h: T, slot: GearSlot): T {
  const n = structuredClone(h);
  if (slot === 'weapon') {
    n.equipment.weapon = undefined;
    delete n.equipment.weaponRune;
  }
  if (slot === 'helm') n.equipment.helm = false;
  if (slot === 'shield') n.equipment.shield = false;
  if (slot === 'body') {
    n.equipment.body = undefined;
    delete n.equipment.armorRune;
  }
  return n;
}

/**
 * A copy of the hero wearing `item` for free (found gear, the developer tool), with the smith's
 * rules: it replaces what the slot held (even a better body armour); a two-handed weapon drops
 * the buckler, a buckler drops a two-handed weapon. The caller checks the class may wear it.
 */
export function wearFree<T extends PartyHero>(h: T, item: ItemId): T {
  const def = ITEMS[item];
  const clean = def.slot === 'consumable' ? h : unequip(h, def.slot);
  if (def.slot === 'shield' && clean.equipment.weapon && ITEMS[clean.equipment.weapon].twoHanded) clean.equipment.weapon = undefined;
  const bought = buy({ ...clean, gold: def.price }, item);
  return { ...bought, gold: h.gold } as T;
}
