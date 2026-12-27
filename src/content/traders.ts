// The traders: at the camp between quests (the peddler at a delve's stairs), and standing on some
// quests' maps. What each one sells and what they pay. Names and words: `trader.<id>.*` texts.

import { CATALOGUE } from './catalogue';
import { FINDS, type FindId } from './finds/finds';
import { ITEMS } from './items';
import type { ConsumableId, Goods, ItemId } from '../engine/types';

export const TRADER_IDS = ['smith', 'apothecary', 'jeweller', 'scribe', 'peddler'] as const;
export type TraderId = (typeof TRADER_IDS)[number];

/** The kinds of goods a trader deals in. */
export const TRADES = ['arms', 'remedies', 'jewels', 'arcana'] as const;
export type Trade = (typeof TRADES)[number];

export interface TraderRule {
  trades: Trade[];
  /** Always for sale. */
  items: ItemId[];
  /** Finds for sale, drawn anew after each quest. */
  finds: number;
  /** Services at the camp (engine/campaign.ts, engine/orders.ts). */
  services?: Array<'forge' | 'salvage' | 'heal' | 'blessing' | 'focus' | 'schools' | 'retrain'>;
}

export const TRADERS: Record<TraderId, TraderRule> = {
  smith: {
    trades: ['arms'],
    items: ['short_sword', 'staff', 'broadsword', 'war_axe', 'crossbow', 'helm', 'buckler', 'chain_mail', 'plate'],
    finds: 2,
    services: ['forge', 'salvage'],
  },
  apothecary: {
    trades: ['remedies'],
    items: ['draught', 'mana_vial', 'mana_elixir', 'poultice', 'holy_water', 'fire_flask', 'smoke_bomb', 'glare_powder', 'warding_salt', 'bull_tonic'],
    finds: 2,
    services: ['heal', 'blessing'],
  },
  jeweller: { trades: ['jewels'], items: [], finds: 3 },
  scribe: { trades: ['arcana'], items: ['ember_scroll', 'mana_vial'], finds: 2, services: ['focus', 'schools', 'retrain'] },
  peddler: { trades: ['arms', 'remedies', 'jewels', 'arcana'], items: ['draught', 'mana_vial', 'lantern_oil', 'trap_kit', 'cave_flare', 'snare_net'], finds: 2 },
};

export const TRADE = {
  /** A find's price by tier (1 to 5). */
  price: [0, 120, 220, 360, 560, 850],
  /** What a trader pays, as a share of the price: for the goods they deal in, and for any other. */
  known: 0.4,
  other: 0.25,
  /** The same for gems and valuables, as a share of their gold. */
  gold: 1,
  otherGold: 0.8,
};

/** After its first victory a company's purses are too light for any price: one thing, once, for no more than it would fetch sold back. */
export const BARGAIN: { trader: TraderId; item: ConsumableId; price: number } = { trader: 'apothecary', item: 'draught', price: 40 };

const TRADE_OF_FAMILY: Record<string, Trade> = {
  potion: 'remedies',
  ring: 'jewels', amulet: 'jewels', talisman: 'jewels', gem: 'jewels',
  staff: 'arcana', orb: 'arcana', wand: 'arcana', scroll: 'arcana', evoker: 'arcana',
};
const FAMILY = new Map(CATALOGUE.map((e) => [e.id, e.family]));

/** Who deals in a find: everything that is no remedy, jewel or arcana is arms (blades, armour, clothes, missiles). */
export const tradeOfFind = (id: FindId): Trade => TRADE_OF_FAMILY[FAMILY.get(id)!] ?? 'arms';

export function tradeOf(g: Goods): Trade {
  if ('find' in g) return tradeOfFind(g.find);
  if ('valuable' in g) return 'jewels';
  if (g.item === 'ember_scroll') return 'arcana';
  return ITEMS[g.item].slot === 'consumable' ? 'remedies' : 'arms';
}

/** A rune is won, never traded. */
export const tradable = (id: FindId): boolean => FINDS[id].kind !== 'rune';
