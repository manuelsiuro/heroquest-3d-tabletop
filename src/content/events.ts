import type { RegionId } from './world/region';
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
  | 'hollow_procession'
  | 'grave_mist'
  | 'restless_graves'
  | 'rockfall'
  | 'echoes'
  | 'swell'
  | 'undertow'
  | 'quake'
  | 'falling_masonry';

export interface EventCardDef {
  id: EventCardId;
  copies: number;
  /** Only in quests of this biome (absent: in every quest). */
  biome?: Biome;
  /** Never in a quest of another land: it speaks of this one's king. */
  land?: RegionId;
  /** Whether the card helps the company, hinders it, or does nothing (the chronicle, the card and Help show it so). */
  tone: 'good' | 'bad' | 'quiet';
}

/**
 * The dungeon event cards. Saves store the draw pile as indices into this list (GameState.events):
 * add new cards at the end, never reorder or remove one, or games saved mid-quest draw other cards.
 * (A new card also changes every shuffle of the biomes it is in, so the bot's baselines move.)
 */
export const EVENT_CARDS: EventCardDef[] = [
  { id: 'quiet', copies: 4, tone: 'quiet' },
  { id: 'gust', copies: 2, tone: 'bad' },
  { id: 'tremor', copies: 2, tone: 'bad' },
  { id: 'second_wind', copies: 1, tone: 'good' },
  { id: 'merchant_gift', copies: 1, tone: 'good' },
  { id: 'omen_of_light', copies: 1, tone: 'good' },
  { id: 'restless_dead', copies: 2, tone: 'bad' },
  { id: 'collapse', copies: 2, biome: 'gate', tone: 'bad' },
  { id: 'sentries', copies: 2, biome: 'gate', tone: 'bad' },
  { id: 'whispers', copies: 2, biome: 'catacomb', tone: 'bad' },
  { id: 'lights_out', copies: 2, biome: 'catacomb', tone: 'bad' },
  { id: 'mine_cart', copies: 2, biome: 'mine', tone: 'bad' },
  { id: 'lost_lantern', copies: 2, biome: 'mine', tone: 'good' },
  { id: 'vent_rumble', copies: 2, biome: 'forge', tone: 'bad' },
  { id: 'bellows', copies: 2, biome: 'forge', tone: 'bad' },
  { id: 'rising_water', copies: 2, biome: 'flooded', tone: 'bad' },
  { id: 'cold_water', copies: 2, biome: 'flooded', tone: 'bad' },
  { id: 'kings_voice', copies: 2, biome: 'throne', land: 'vale', tone: 'bad' },
  { id: 'hollow_procession', copies: 2, biome: 'throne', land: 'vale', tone: 'bad' },
  { id: 'grave_mist', copies: 2, biome: 'graveyard', tone: 'bad' },
  { id: 'restless_graves', copies: 2, biome: 'graveyard', tone: 'bad' },
  { id: 'rockfall', copies: 2, biome: 'cavern', tone: 'bad' },
  { id: 'echoes', copies: 2, biome: 'cavern', tone: 'bad' },
  { id: 'swell', copies: 2, biome: 'sunken', tone: 'bad' },
  { id: 'undertow', copies: 2, biome: 'sunken', tone: 'bad' },
  { id: 'quake', copies: 2, biome: 'ruin', tone: 'bad' },
  { id: 'falling_masonry', copies: 2, biome: 'ruin', tone: 'bad' },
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
  /** grave_mist: this many tiles near the company go dark. */
  graveMist: 5,
  /** restless_graves: skeletons that climb out of their graves, out of sight. */
  restlessGraves: 2,
  /** rockfall: this many tiles near the company turn to rubble. */
  rockfall: 4,
  /** echoes: dread rises by this much. */
  echoes: 2,
  /** swell: at most this many tiles next to the water flood. */
  swell: 5,
  /** undertow: squares of movement each hero standing in water loses this round. */
  undertow: 2,
  /** quake: this many tiles near the company turn to rubble. */
  quake: 3,
  /** kings_voice: extra attack dice every monster rolls this round. */
  kingsVoice: 1,
  /** falling_masonry: up to this many tiles within `ventNear` steps of a hero are marked; when the monsters act stones fall there (damage), leaving rubble. */
  masonry: 3,
  masonryDamage: 2,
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
  /** and gives a caster this much mana (a caster with none to regain, or anyone else: their class skill). */
  shrineMana: 4,
  /** cache: gold = cacheMin + cacheStep × a random 0..cacheSteps (20–40). */
  cacheMin: 20,
  cacheStep: 5,
  cacheSteps: 4,
};

export const eventCardIndex = (id: EventCardId) => EVENT_CARDS.findIndex((c) => c.id === id);

/** The deck of a quest before shuffling, by its setting and its land (none: a floor of the Deep Vaults, a scenario): each card index as many times as it has copies. */
export function deckFor(biome: Biome, land?: RegionId): number[] {
  const out: number[] = [];
  EVENT_CARDS.forEach((c, i) => {
    if ((c.biome && c.biome !== biome) || (land && c.land && c.land !== land)) return;
    for (let k = 0; k < c.copies; k++) out.push(i);
  });
  return out;
}
