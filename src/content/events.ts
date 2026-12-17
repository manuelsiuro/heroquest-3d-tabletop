import { Biome, RoomKind } from '../engine/types';

/**
 * The dungeon event deck: one card is drawn at the start of every round from `EVENTS.fromRound`
 * (never in the tutorial). A quest's deck holds the shared cards and its biome's cards, shuffled
 * with the quest's seed and reshuffled when it runs out. Card ids are i18n keys under `event.<id>`.
 */
export type EventCardId =
  | 'quiet'
  | 'gust'
  | 'tremor'
  | 'second_wind'
  | 'merchant_gift'
  | 'omen_of_light'
  | 'restless_dead'
  | 'collapse'
  | 'sentries'
  | 'whispers'
  | 'lights_out'
  | 'mine_cart'
  | 'lost_lantern'
  | 'vent_rumble'
  | 'bellows'
  | 'rising_water'
  | 'cold_water'
  | 'kings_voice'
  | 'hollow_procession';

export interface EventCardDef {
  id: EventCardId;
  copies: number;
  /** Only in quests of this biome (absent: in every quest). */
  biome?: Biome;
}

export const EVENT_CARDS: EventCardDef[] = [
  { id: 'quiet', copies: 4 },
  { id: 'gust', copies: 2 },
  { id: 'tremor', copies: 2 },
  { id: 'second_wind', copies: 1 },
  { id: 'merchant_gift', copies: 1 },
  { id: 'omen_of_light', copies: 1 },
  { id: 'restless_dead', copies: 2 },
  { id: 'collapse', copies: 2, biome: 'gate' },
  { id: 'sentries', copies: 2, biome: 'gate' },
  { id: 'whispers', copies: 2, biome: 'catacomb' },
  { id: 'lights_out', copies: 2, biome: 'catacomb' },
  { id: 'mine_cart', copies: 2, biome: 'mine' },
  { id: 'lost_lantern', copies: 2, biome: 'mine' },
  { id: 'vent_rumble', copies: 2, biome: 'forge' },
  { id: 'bellows', copies: 2, biome: 'forge' },
  { id: 'rising_water', copies: 2, biome: 'flooded' },
  { id: 'cold_water', copies: 2, biome: 'flooded' },
  { id: 'kings_voice', copies: 2, biome: 'throne' },
  { id: 'hollow_procession', copies: 2, biome: 'throne' },
];

/** Every number the event cards use. */
export const EVENTS = {
  /** Cards are drawn at the start of each round from this one. */
  fromRound: 3,
  /** "Near the party": within this many steps of a hero. */
  near: 4,
  /** gust: dread rises by this much. */
  gust: 2,
  /** tremor: this many tiles turn to rubble. */
  tremor: 3,
  /** second_wind: every hero heals this much. */
  secondWind: 1,
  /** merchant_gift, lost_lantern: the pile lies within this many steps of the hero. */
  giftNear: 3,
  /** omen_of_light: dread falls by this much (negative). */
  omen: -3,
  /** collapse: this many tiles turn to rubble. */
  collapse: 5,
  /** sentries: goblins that appear out of sight. */
  sentries: 2,
  /** whispers: damage to a hero whose Mind dice show no blocking face. */
  whispers: 1,
  /** lights_out: this many tiles go dark. */
  lightsOut: 6,
  /** mine_cart: the shortest track it runs on, and the damage to everyone on it. */
  cartMin: 4,
  cartDamage: 1,
  /** vent_rumble: up to this many tiles within `ventNear` steps of a hero, damage when they erupt. */
  vents: 4,
  ventNear: 3,
  ventDamage: 2,
  /** bellows: dread rise and tiles that turn to embers. */
  bellowsDread: 1,
  bellows: 3,
  /** rising_water: at most this many tiles next to water flood. */
  risingWater: 8,
  /** cold_water: damage to each hero standing in water. */
  coldWater: 1,
  /** hollow_procession: skeletons that appear out of sight. */
  procession: 2,
  /** Monsters an event brings (out of sight) hunt at once only if true; else they lurk until seen. */
  spawnAware: false,
};

/** The first time a hero steps into a room (not in the tutorial, not a boss's room): weights of what happens. */
export const ROOM_WEIGHTS: Array<[RoomKind | 'quiet', number]> = [
  ['quiet', 45],
  ['ambush', 15],
  ['omen', 15],
  ['shrine', 10],
  ['cache', 10],
  ['reliquary', 5],
];

export const ROOM = {
  /** omen: dread rises by this much. */
  omen: 1,
  /** shrine: praying heals this much (and lowers dread by DREAD.shrine). */
  shrineHeal: 2,
  /** cache: gold = cacheMin + cacheStep × a random 0..cacheSteps (20–40). */
  cacheMin: 20,
  cacheStep: 5,
  cacheSteps: 4,
};

export const eventCardIndex = (id: EventCardId) => EVENT_CARDS.findIndex((c) => c.id === id);

/** The quest's deck before shuffling: each card index as many times as it has copies. */
export function deckFor(biome: Biome): number[] {
  const out: number[] = [];
  EVENT_CARDS.forEach((c, i) => {
    if (c.biome && c.biome !== biome) return;
    for (let k = 0; k < c.copies; k++) out.push(i);
  });
  return out;
}
