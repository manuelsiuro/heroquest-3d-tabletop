import { BeltItem, ItemId } from '../engine/types';

/**
 * The treasure deck. Card ids are i18n keys under `card.<id>`; numbers come from here.
 * The deck is shuffled with the quest's seed and reshuffled when it runs out.
 */
export interface CardDef {
  id: string;
  gold?: number;
  draught?: boolean;
  holyWater?: boolean;
  damage?: number;
  wanderer?: boolean;
  empty?: boolean;
  /** A cache of gear: a free upgrade the hero may wear (see CACHE_POOL), or CACHE_GOLD. */
  gear?: boolean;
  /** A belt item (the card id is the item id). */
  item?: BeltItem;
}

/**
 * The treasure deck. Saves store the draw pile as indices into this list (GameState.deck): add new
 * cards at the end, never reorder or remove one, or games saved mid-quest draw other cards.
 */
export const CARDS: CardDef[] = [
  { id: 'coins_small', gold: 15 },
  { id: 'coins_small', gold: 15 },
  { id: 'coins', gold: 25 },
  { id: 'coins', gold: 25 },
  { id: 'coins', gold: 25 },
  { id: 'purse', gold: 40 },
  { id: 'purse', gold: 40 },
  { id: 'gem', gold: 60 },
  { id: 'jewel', gold: 100 },
  { id: 'relic_shard', gold: 75 },
  { id: 'draught', draught: true },
  { id: 'draught', draught: true },
  { id: 'holy_water', holyWater: true },
  { id: 'fire_flask', item: 'fire_flask' },
  { id: 'smoke_bomb', item: 'smoke_bomb' },
  { id: 'ember_scroll', item: 'ember_scroll' },
  { id: 'cache', gear: true },
  { id: 'cache', gear: true },
  { id: 'ash_vent', damage: 1 },
  { id: 'falling_stones', damage: 1 },
  { id: 'wanderer', wanderer: true },
  { id: 'wanderer', wanderer: true },
  { id: 'nothing', empty: true },
  { id: 'nothing', empty: true },
  { id: 'mana_vial', item: 'mana_vial' },
  { id: 'mana_vial', item: 'mana_vial' },
];

/** Gear a cache may hold, if the hero may wear it and it is an upgrade. */
export const CACHE_POOL: ItemId[] = ['short_sword', 'staff', 'helm', 'buckler', 'broadsword', 'chain_mail', 'crossbow'];

/** What a cache gives when nothing in it is an upgrade for the hero. */
export const CACHE_GOLD = 50;

/** Gold multiplier for Treasure Deck draws based on quest chapter order. */
export function chapterGoldScale(order: number): number {
  if (order <= 2) return 1;
  if (order <= 4) return 1.25;
  if (order <= 6) return 1.5;
  return 1.75;
}

/** Scales a Treasure Deck gold reward by quest chapter order. */
export const scaleTreasureGold = (amount: number, order: number): number => Math.round(amount * chapterGoldScale(order));

/** Cache gear pool scaled by chapter order (adds top-tier gear at order 5+). */
export function cachePoolFor(order: number): ItemId[] {
  return order >= 5 ? [...CACHE_POOL, 'war_axe', 'plate'] : CACHE_POOL;
}

