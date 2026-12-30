import { BeltItem, ConsumableId, ItemDef, ItemId, SpellTarget } from '../engine/types';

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
  fire_flask: { id: 'fire_flask', slot: 'consumable', price: 120 },
  smoke_bomb: { id: 'smoke_bomb', slot: 'consumable', price: 90 },
  ember_scroll: { id: 'ember_scroll', slot: 'consumable', price: 160 },
  lantern_oil: { id: 'lantern_oil', slot: 'consumable', price: 80 },
  // the rarer ones: found, or bought from the traders who have them (content/traders.ts)
  poultice: { id: 'poultice', slot: 'consumable', price: 90 },
  glare_powder: { id: 'glare_powder', slot: 'consumable', price: 110 },
  warding_salt: { id: 'warding_salt', slot: 'consumable', price: 110 },
  cave_flare: { id: 'cave_flare', slot: 'consumable', price: 70 },
  snare_net: { id: 'snare_net', slot: 'consumable', price: 100 },
  bull_tonic: { id: 'bull_tonic', slot: 'consumable', price: 120 },
  mana_vial: { id: 'mana_vial', slot: 'consumable', price: 80 },
  mana_elixir: { id: 'mana_elixir', slot: 'consumable', price: 180 },
};

/** What is used up when used, the draughts and all the belt holds (ITEMS order). */
export const CONSUMABLES = (Object.keys(ITEMS) as ItemId[]).filter((id): id is ConsumableId => ITEMS[id].slot === 'consumable');

export const DRAUGHT_HEAL = 4;

/** Holy water: the damage it does to a boss (any other undead foe is destroyed). */
export const HOLY_WATER_BOSS_DAMAGE = 3;

/** The rarer belt items (their pictures and models are listed apart). */
export const RARE_BELT_ITEMS = ['poultice', 'glare_powder', 'warding_salt', 'cave_flare', 'snare_net', 'bull_tonic', 'mana_vial', 'mana_elixir'] as const satisfies readonly BeltItem[];

/** What each belt item is aimed at, as a spell is (a tile, the hero themselves, a foe). */
export const BELT_TARGET: Record<BeltItem, SpellTarget> = {
  fire_flask: 'tile',
  smoke_bomb: 'self',
  ember_scroll: 'foe',
  lantern_oil: 'self',
  poultice: 'self',
  glare_powder: 'self',
  warding_salt: 'self',
  cave_flare: 'self',
  snare_net: 'foe',
  bull_tonic: 'self',
  // drunk by a caster, or handed to one next to the hero
  mana_vial: 'ally',
  mana_elixir: 'ally',
};

/** Used without spending the hero's action, as a draught is. */
export const FREE_BELT: ReadonlySet<BeltItem> = new Set(['mana_vial', 'mana_elixir']);

/** Numbers quoted by the belt items' texts. */
export const BELT_NUMBERS = {
  /** Fire flask: thrown up to `flaskRange` tiles (Chebyshev), burns every foe within `flaskRadius` of where it lands. */
  flaskRange: 4,
  flaskRadius: 1,
  flaskDamage: 1,
  /** Smoke bomb: a cloud of this radius around the hero, until the end of the round. */
  smokeRadius: 2,
  /** Ember scroll: a bolt of this many attack dice. */
  scrollDice: 4,
  /** Poultice: Body healed, on the hero and each ally next to them (Chebyshev). */
  poulticeHeal: 2,
  poulticeReach: 1,
  /** Glare powder: foes within this reach are dazzled: they lose their next turn (a boss: its walk or the move it prepares, and nothing while it resists holds). */
  glareReach: 1,
  /** Warding salt: defence dice for the hero and allies within reach, until the next round. */
  saltWard: 2,
  saltReach: 1,
  /** Cave flare: lights the ground within this reach (the hero's room, in sight), finding hidden traps there. */
  flareReach: 5,
  /** Snare net: thrown at a foe this far away (in sight): it loses its next turn (a boss: as with the powder). */
  netRange: 3,
  /** Bull tonic: attack dice added to the hero's next attack. */
  tonicDice: 2,
  /** Mana a vial gives back (an elixir: all of it), to the hero or a caster within reach. */
  vialMana: 3,
  manaReach: 1,
};
