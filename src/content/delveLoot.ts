import { BeltItem, ChestKind, ConsumableId, Theme, TrinketId, ValuableId } from '../engine/types';
import { DELVE_SIZES, parseDelveId } from './delve/spec';

/**
 * Treasure of the Deep Vaults: what valuables sell for, the loot tables by depth (deeper: rarer
 * and better), what each kind of chest holds, the lock of a strongbox, and the chest kinds each
 * kind of room favours. A written quest uses none of it. Every number the rules and the texts use
 * is here (depth: the floor's number from 0, plus its size's depth bonus).
 */

/** The belt items found only in the Deep Vaults (never sold in the Armory). */
export const DELVE_BELT_ITEMS = ['poultice', 'glare_powder', 'warding_salt', 'cave_flare', 'snare_net', 'bull_tonic'] as const satisfies readonly BeltItem[];

/** The trinkets found only in the Deep Vaults (an ornate chest or the Deep Warden may offer them). */
export const DELVE_TRINKETS: TrinketId[] = ['magpie_charm', 'picklock_ring', 'herb_pouch', 'thorn_band'];

/** How deep a quest plays: a delve floor's number plus its size's bonus; null for a written quest. */
export function delveDepth(questId: string): number | null {
  const spec = parseDelveId(questId);
  return spec ? spec.floor + DELVE_SIZES[spec.size].depthBonus : null;
}

/** Gold each valuable sells for at the end of a floor. */
export const VALUABLE_GOLD: Record<ValuableId, number> = {
  garnet: 30,
  coin_purse: 40,
  moonstone: 55,
  jade_idol: 80,
  gilt_chalice: 110,
  star_sapphire: 160,
};

/** Weights for a table row: `base + perDepth × depth`, from `from` deep on (0: always). */
type Row<T> = [T, number, number, number?];

/** A table's whole-number weights at a depth (the seeded draw takes integers): tenths, rounded. */
const weigh = <T>(rows: Array<Row<T>>, depth: number): Array<[T, number]> =>
  rows.map(([id, base, per, from]) => [id, depth >= (from ?? 0) ? Math.max(0, Math.round((base + per * depth) * 10)) : 0] as [T, number]).filter((r) => r[1] > 0);

/** Consumables a chest or a slain foe may hold on a floor, by depth. */
const CONSUMABLE_ROWS: Array<Row<ConsumableId>> = [
  ['draught', 8, -1],
  ['poultice', 6, 0],
  ['smoke_bomb', 3, 0],
  ['lantern_oil', 3, 0],
  ['cave_flare', 4, 0],
  ['trap_kit', 2, 0],
  ['snare_net', 3, 0.5],
  ['holy_water', 2, 0.5],
  ['fire_flask', 2, 0.8],
  ['glare_powder', 1, 0.8, 1],
  ['warding_salt', 1, 0.8, 1],
  ['bull_tonic', 1, 0.7, 1],
  ['ember_scroll', 0.5, 0.6, 2],
];

/** Valuables by depth: garnets and purses near the top, sapphires deep down. */
const VALUABLE_ROWS: Array<Row<ValuableId>> = [
  ['garnet', 7, -1.5],
  ['coin_purse', 6, -1],
  ['moonstone', 3, 0.5],
  ['jade_idol', 1, 1],
  ['gilt_chalice', 0.5, 0.8, 1],
  ['star_sapphire', 0.3, 0.6, 2],
];

export const consumableTable = (depth: number) => weigh(CONSUMABLE_ROWS, depth);
export const valuableTable = (depth: number) => weigh(VALUABLE_ROWS, depth);

/**
 * What each kind of chest holds: gold `gold[0]..gold[1]` plus `goldDepth` a level of depth; one
 * consumable with chance `item` (a second with `item2`); a valuable with chance `gem` (a second with
 * `gem2`); a trap of `trap` damage (+1 from `trapDeeper` deep); a trinket offer with chance
 * `trinket` + `trinketDepth` a level. A rack holds a cache of gear (see CACHE_POOL) on top.
 */
export interface ChestLoot {
  gold: [number, number];
  goldDepth: number;
  item: number;
  item2?: number;
  gem: number;
  gem2?: number;
  trap?: number;
  trapDeeper?: number;
  trinket?: number;
  trinketDepth?: number;
}

export const CHEST_LOOT: Record<ChestKind, ChestLoot> = {
  small: { gold: [10, 30], goldDepth: 8, item: 0.35, gem: 0.15 },
  ornate: { gold: [40, 80], goldDepth: 20, item: 0.8, gem: 0.8, gem2: 0.35, trinket: 0.1, trinketDepth: 0.08 },
  strongbox: { gold: [60, 110], goldDepth: 25, item: 0.5, gem: 1, gem2: 0.5 },
  trapped: { gold: [30, 60], goldDepth: 15, item: 0.5, gem: 0.5, trap: 2, trapDeeper: 2 },
  pile: { gold: [15, 40], goldDepth: 10, item: 0.4, gem: 0.35 },
  rack: { gold: [0, 0], goldDepth: 0, item: 0.5, gem: 0 },
};

/** Consumables a weapon rack may hold beside its gear (a net, a tonic). */
export const RACK_ITEMS: Array<[ConsumableId, number]> = [
  ['snare_net', 2],
  ['bull_tonic', 2],
  ['fire_flask', 1],
];

/**
 * A strongbox's lock: a d6 plus the hero's bonus must reach `need`. The ranger has nimble
 * fingers, the picklock ring helps, and each failed try makes the next one easier.
 */
export const LOCK = {
  need: 5,
  rangerBonus: 1,
  ringBonus: 2,
  perTry: 1,
};

/** The chest kinds each kind of room favours (weights), and how depth shifts them. */
export const CHEST_KINDS_OF: Record<Theme, Array<[ChestKind, number]>> = {
  crypt: [
    ['ornate', 2],
    ['trapped', 3],
    ['small', 2],
    ['pile', 1],
  ],
  hall: [
    ['small', 3],
    ['strongbox', 2],
    ['rack', 2],
  ],
  library: [
    ['small', 3],
    ['ornate', 2],
    ['trapped', 1],
  ],
  forge: [
    ['strongbox', 3],
    ['rack', 3],
    ['small', 1],
  ],
  flooded: [
    ['small', 2],
    ['pile', 2],
    ['trapped', 1],
  ],
  shrine: [
    ['ornate', 3],
    ['small', 2],
    ['trapped', 1],
  ],
  cell: [
    ['pile', 3],
    ['small', 2],
    ['strongbox', 1],
  ],
  throne: [
    ['ornate', 3],
    ['strongbox', 2],
    ['trapped', 1],
  ],
};

/** Deeper floors swap small chests and heaps for better ones: this much weight a level of depth. */
export const CHEST_DEPTH_SHIFT: Partial<Record<ChestKind, number>> = { ornate: 0.6, strongbox: 0.5, trapped: 0.4, small: -0.4 };

/** How the generator scatters treasure (see content/delve/loot.ts). */
export const DELVE_TREASURE = {
  /** Chance a room (not the first) gets a heap of loot or a weapon rack beside its chest. */
  extra: 0.15,
  /** Chance of a treasure vault on a floor, plus `vaultPerRooms` for each room past the first 16. */
  vault: 0.35,
  vaultPerRooms: 0.02,
  /** Most vaults on a floor (the biggest floors may hold several). */
  vaultsMax: 4,
  /** Chests in a vault: min and max. */
  vaultChests: [3, 5] as [number, number],
};

/** Numbers of the Deep Vaults' belt items, quoted by their texts. */
export const DELVE_BELT = {
  /** Poultice: Body healed, on the hero and each ally next to them (Chebyshev). */
  poulticeHeal: 2,
  poulticeReach: 1,
  /** Glare powder: foes within this reach (not a boss) are dazzled: they lose their next turn. */
  glareReach: 1,
  /** Warding salt: defence dice for the hero and allies within reach, until the next round. */
  saltWard: 2,
  saltReach: 1,
  /** Cave flare: lights the ground within this reach (the hero's room, in sight), finding hidden traps there. */
  flareReach: 5,
  /** Snare net: thrown at a foe this far away (in sight, not a boss): it loses its next turn. */
  netRange: 3,
  /** Bull tonic: attack dice added to the hero's next attack. */
  tonicDice: 2,
};
