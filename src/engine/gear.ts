// A hero's plain gear (content/items.ts; the finds are in finds/carry.ts): what it is worth, and
// what may be bought, forged, worn or taken off. Pure, on a hero between quests or in one.

import type { FindId } from '../content/finds/finds';
import { HEROES } from '../content/heroes';
import { ITEMS } from '../content/items';
import { TRADE } from '../content/traders';
import { addConsumable } from './party';
import type { ConsumableId, ItemId, PartyHero } from './types';

/** What each rune in turn costs: plain gear takes one, a find or a caster's focus three. */
const FORGE_COST = { gear: [400], find: [400, 900, 1800], focus: [350, 900, 1800] } as const;
/** The third, the master's rune, asks for so many trophies too, of any kinds. */
export const MASTER_TROPHIES = 10;
export type ForgeKind = 'weaponRune' | 'armorRune' | 'focus';

/** An item's price, with the rune forged on it when it is the weapon or the armour the hero wears. */
export function gearWorth({ equipment: e }: Pick<PartyHero, 'equipment'>, item: ItemId): number {
  const runes = item === e.weapon ? (e.weaponRune ?? 0) : item === e.body ? (e.armorRune ?? 0) : 0;
  return ITEMS[item].price + runes * FORGE_COST.gear[0];
}

/** Gold given back for the gear a new item replaces (a two-handed weapon the buckler too): what its trader would pay for it. */
export function tradeInRefund(p: PartyHero, item: ItemId): number {
  const def = ITEMS[item];
  const e = p.equipment;
  const back = (old: ItemId | undefined) => (old ? Math.floor(gearWorth(p, old) * TRADE.known) : 0);
  if (def.slot === 'weapon') return back(e.weapon) + (def.twoHanded && e.shield ? back('buckler') : 0);
  return def.slot === 'body' ? back(e.body) : 0;
}

/** What a kind of forging would work on: the find worn there before the plain piece, and the runes it bears. */
function forgeOn(p: PartyHero, kind: ForgeKind): { runes: number; costs: readonly number[]; find?: FindId } | null {
  const e = p.equipment;
  if (kind === 'focus') return { runes: e.focus ?? 0, costs: FORGE_COST.focus };
  const [slot, plain] = kind === 'weaponRune' ? (['weapon', e.weapon] as const) : (['armour', e.body] as const);
  const find = p.finds.worn[slot];
  if (find) return { runes: p.honed?.[find] ?? 0, costs: FORGE_COST.find, find };
  return plain ? { runes: e[kind] ?? 0, costs: FORGE_COST.gear } : null;
}

/** The runes the hero's weapon, armour or focus bears now. */
export const forgedRunes = (p: PartyHero, kind: ForgeKind): number => forgeOn(p, kind)?.runes ?? 0;

/** The price of the next rune (the last one's once there is no more to forge). */
export function forgeCost(p: PartyHero, kind: ForgeKind): number {
  const on = forgeOn(p, kind);
  return on ? on.costs[Math.min(on.runes, on.costs.length - 1)] : FORGE_COST.gear[0];
}

/** The trophies the next rune asks for besides its gold. */
export const forgeTrophies = (p: PartyHero, kind: ForgeKind): number => (forgedRunes(p, kind) >= 2 ? MASTER_TROPHIES : 0);

/** Why a hero may not have a rune forged on their weapon, armour or focus, or null. */
export function canForge(p: PartyHero, kind: ForgeKind): string | null {
  if (kind === 'focus' && HEROES[p.cls].schools <= 0) return 'shop.forbidden';
  const on = forgeOn(p, kind);
  if (!on) return kind === 'weaponRune' ? 'shop.needWeapon' : 'shop.needArmor';
  if (on.runes >= on.costs.length) return 'shop.owned';
  return p.gold < forgeCost(p, kind) ? 'shop.tooPoor' : null;
}

/** A copy of the hero with the rune on, not paid for. A find is honed for this hero's hand only. */
export function forged(p: PartyHero, kind: ForgeKind): PartyHero {
  const on = forgeOn(p, kind);
  if (!on) return p;
  return on.find ? { ...p, honed: { ...p.honed, [on.find]: on.runes + 1 } } : { ...p, equipment: { ...p.equipment, [kind]: on.runes + 1 } };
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

/** Buys an item, the gear it replaces traded in (tradeInRefund). */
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
  let clean = def.slot === 'consumable' ? h : unequip(h, def.slot);
  if (def.slot === 'shield' && clean.equipment.weapon && ITEMS[clean.equipment.weapon].twoHanded) clean = unequip(clean, 'weapon');
  const bought = buy({ ...clean, gold: def.price }, item);
  return { ...bought, gold: h.gold } as T;
}
