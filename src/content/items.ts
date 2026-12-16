import { ItemDef, ItemId } from '../engine/types';

export const ITEMS: Record<ItemId, ItemDef> = {
  short_sword: { id: 'short_sword', slot: 'weapon', price: 150, atk: 1 },
  staff: { id: 'staff', slot: 'weapon', price: 100, atk: 1, reach: true },
  broadsword: { id: 'broadsword', slot: 'weapon', price: 300, atk: 2, forbidden: ['arcanist'] },
  war_axe: { id: 'war_axe', slot: 'weapon', price: 450, atk: 3, twoHanded: true, forbidden: ['arcanist', 'ranger'] },
  crossbow: { id: 'crossbow', slot: 'weapon', price: 350, ranged: 3, forbidden: ['arcanist'] },
  helm: { id: 'helm', slot: 'helm', price: 120, def: 1 },
  buckler: { id: 'buckler', slot: 'shield', price: 150, def: 1, forbidden: ['arcanist'] },
  chain_mail: { id: 'chain_mail', slot: 'body', price: 350, def: 1, forbidden: ['arcanist'] },
  plate: { id: 'plate', slot: 'body', price: 700, def: 2, move: -2, forbidden: ['arcanist', 'ranger'] },
  draught: { id: 'draught', slot: 'consumable', price: 100 },
  holy_water: { id: 'holy_water', slot: 'consumable', price: 150 },
  trap_kit: { id: 'trap_kit', slot: 'consumable', price: 120 },
};

export const SHOP_ORDER: ItemId[] = [
  'short_sword',
  'staff',
  'broadsword',
  'war_axe',
  'crossbow',
  'helm',
  'buckler',
  'chain_mail',
  'plate',
  'draught',
  'holy_water',
  'trap_kit',
];

export const DRAUGHT_HEAL = 4;
