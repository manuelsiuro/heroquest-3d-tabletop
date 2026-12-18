// Developer-tool cheats, as pure functions over the game state and the campaign.
// Used only by the dev server's drawer (src/dev/); the production build drops them.
// Game cheats run like an action: on a working copy, pushing the same events the
// reducer would, so the 3D view, the chronicle and the end of a quest follow.

import { EVENT_CARDS, EventCardId } from '../content/events';
import { ITEMS } from '../content/items';
import { QUESTS } from '../content/quests';
import { buy, Campaign } from './campaign';
import { boardOfState, heroAt, heroById, isFree, monsterAt, onBoard, questOf, setWorking, terrainOf } from './queries';
import { damageMonster, makeOffer } from './combat';
import type { Ctx } from './ctx';
import { startCollapse, win } from './outcome';
import { settle, startRound } from './reducer';
import { applyElite } from './spawn';
import { playEvent } from './tide';
import { floodRise } from './collapse';
import { setDreadValue, setTerrainTiles, updateVision } from './world';
import {
  BeltItem,
  ConsumableId,
  ELITE_TRAITS,
  EliteTrait,
  GameState,
  HeroClass,
  HeroState,
  ItemId,
  PartyHero,
  StepResult,
  Terrain,
  TERRAINS,
  TRINKETS,
  TrinketId,
} from './types';

/** Runs `fn` on a copy of the state, like an action. `fn` returns an i18n-free error string to refuse. */
export function devStep(state: GameState, fn: (ctx: Ctx) => string | void): StepResult {
  const s = structuredClone(state);
  const ctx: Ctx = { s, b: boardOfState(s), q: questOf(s), ev: [] };
  setWorking(s, true);
  const err = fn(ctx);
  if (!err) settle(ctx);
  setWorking(s, false);
  if (err) return { state, events: [], error: err };
  return { state: s, events: ctx.ev };
}

type Who = HeroClass | 'all';
const heroesOf = (s: GameState, who: Who): HeroState[] => (who === 'all' ? s.heroes : [heroById(s, who)]);

// ---------------------------------------------------------------- heroes

export const addGold = (who: Who, n: number) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) h.gold = Math.max(0, h.gold + n);
};

export const setGold = (who: Who, n: number) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) h.gold = Math.max(0, Math.floor(n));
};

/** Body to full; a fallen hero stands up again where they fell. */
export const healFull = (who: Who) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) {
    if (h.escaped) continue;
    h.body = h.maxBody;
    h.alive = true;
  }
};

/** Body ± n, between 1 and the maximum (use "kill" tools to fell a hero, not this). */
export const changeBody = (who: Who, n: number) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) if (onBoard(h)) h.body = Math.min(h.maxBody, Math.max(1, h.body + n));
};

const COUNTER: Partial<Record<ConsumableId, 'draughts' | 'holyWater' | 'trapKits'>> = {
  draught: 'draughts',
  holy_water: 'holyWater',
  trap_kit: 'trapKits',
};

/** Adds n (may be negative) of a consumable, never below 0. Belt items go to `belt`. Returns a copy. */
function withConsumable<T extends PartyHero>(p: T, item: ConsumableId, n: number): T {
  const key = COUNTER[item];
  if (key) return { ...p, [key]: Math.max(0, p[key] + n) };
  const belt = item as BeltItem;
  return { ...p, belt: { ...p.belt, [belt]: Math.max(0, (p.belt?.[belt] ?? 0) + n) } };
}

export const giveConsumable = (who: Who, item: ConsumableId, n: number) => (ctx: Ctx) => {
  ctx.s.heroes = ctx.s.heroes.map((h) => (who === 'all' || h.id === who ? withConsumable(h, item, n) : h));
};

/** Items this class may wear (the Armory's rules, without the price). */
export const allowedGear = (cls: HeroClass): ItemId[] => (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot !== 'consumable' && !ITEMS[id].forbidden?.includes(cls));

/** Wears an item for free, with the Armory's rules (a two-handed weapon drops the buckler). */
function equipFree<T extends PartyHero>(h: T, item: ItemId): T {
  if (!allowedGear(h.cls).includes(item)) return h;
  const def = ITEMS[item];
  const clean = structuredClone(h);
  // buy() refuses what is already worn or a worse body armour: take the slot off first
  if (def.slot === 'helm') clean.equipment.helm = false;
  if (def.slot === 'shield') clean.equipment.shield = false;
  if (def.slot === 'body') clean.equipment.body = undefined;
  if (def.slot === 'weapon') clean.equipment.weapon = undefined;
  if (def.slot === 'shield' && clean.equipment.weapon && ITEMS[clean.equipment.weapon].twoHanded) clean.equipment.weapon = undefined;
  const bought = buy({ ...clean, gold: def.price }, item);
  return { ...bought, gold: h.gold } as T;
}

export type GearSlot = 'weapon' | 'helm' | 'shield' | 'body';
export function unequip<T extends PartyHero>(h: T, slot: GearSlot): T {
  const n = structuredClone(h);
  if (slot === 'weapon') n.equipment.weapon = undefined;
  if (slot === 'helm') n.equipment.helm = false;
  if (slot === 'shield') n.equipment.shield = false;
  if (slot === 'body') n.equipment.body = undefined;
  return n;
}

export const equip = (who: HeroClass, item: ItemId) => (ctx: Ctx) => {
  const i = ctx.s.heroes.findIndex((h) => h.id === who);
  ctx.s.heroes[i] = equipFree(ctx.s.heroes[i], item);
};

export const unequipSlot = (who: HeroClass, slot: GearSlot) => (ctx: Ctx) => {
  const i = ctx.s.heroes.findIndex((h) => h.id === who);
  ctx.s.heroes[i] = unequip(ctx.s.heroes[i], slot);
};

export const restoreSpells = (who: Who) => (ctx: Ctx) => {
  for (const h of heroesOf(ctx.s, who)) h.usedSpells = [];
};

/** n more squares of movement this turn (counts as having rolled). */
export const extraMove = (who: HeroClass, n: number) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero is not on the board';
  h.turn.rolled ??= 0;
  h.turn.moveLeft += n;
  h.turn.done = false;
};

/** The hero may act again this turn. */
export const freshAction = (who: HeroClass) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero is not on the board';
  h.turn.acted = false;
  h.turn.done = false;
  h.turn.cleave = 0;
};

/** Puts a hero on any free floor tile; what they now see is explored and wakes foes. */
export const teleport = (who: HeroClass, x: number, y: number) => (ctx: Ctx) => {
  const h = heroById(ctx.s, who);
  if (!onBoard(h)) return 'hero is not on the board';
  if (!isFree(ctx.s, ctx.b, x, y)) return 'tile is not free floor';
  h.x = x;
  h.y = y;
  ctx.ev.push({ t: 'step', who: { kind: 'hero', id: who }, x, y });
  updateVision(ctx);
};

export const setInvulnerable = (on: boolean) => (ctx: Ctx) => {
  ctx.s.dev = { ...ctx.s.dev, invulnerable: on };
};

// ---------------------------------------------------------------- monsters, turn, quest

/** Kills one monster the way a blow would (boss phases, slay objectives and all); a skeleton leaves no bones. */
export const killMonster = (id: string) => (ctx: Ctx) => {
  const m = ctx.s.monsters.find((mm) => mm.id === id);
  if (!m || !m.alive) return 'no such monster';
  // a boss with a second phase rises again: strike until it stays down
  for (let i = 0; i < 4 && m.alive; i++) damageMonster(ctx, m, m.body, null, undefined, true);
};

export const killAll = () => (ctx: Ctx) => {
  for (let i = 0; i < 4; i++) for (const m of ctx.s.monsters) if (m.alive) damageMonster(ctx, m, m.body, null, undefined, true);
};

/** Makes a living monster an elite with `trait` (or changes its trait). */
export const makeElite = (monsterId: string, trait: EliteTrait) => (ctx: Ctx) => {
  const m = ctx.s.monsters.find((mm) => mm.id === monsterId);
  if (!m || !m.alive) return 'no such monster';
  if (!ELITE_TRAITS.includes(trait)) return 'no such trait';
  applyElite(m, trait);
};

// ---------------------------------------------------------------- trinkets

/** The hero wears trinket `id` (null: takes theirs off). */
export const giveTrinket = (hero: HeroClass, id: TrinketId | null) => (ctx: Ctx) => {
  if (id !== null && !TRINKETS.includes(id)) return 'no such trinket';
  const h = heroById(ctx.s, hero);
  if (id) h.trinket = id;
  else delete h.trinket;
};

/** Offers the hero a choice of trinkets now, as a reliquary would. */
export const offerTrinkets = (hero: HeroClass) => (ctx: Ctx) => {
  if (ctx.s.phase !== 'heroes') return 'not the heroes’ phase';
  makeOffer(ctx, hero, 'reliquary');
};

/** Ends every hero's turn and starts the next round without the foes acting. */
export const skipEnemyTurn = () => (ctx: Ctx) => {
  if (ctx.s.phase !== 'heroes') return 'not the heroes’ phase';
  for (const h of ctx.s.heroes) h.turn.done = true;
  startRound(ctx);
};

/** Starts the collapse of a `slayEscape` quest now, as if its target had fallen. */
export const beginCollapse = () => (ctx: Ctx) => {
  if (ctx.q.objective.kind !== 'slayEscape') return 'no collapse in this quest';
  if (ctx.s.collapse) return 'already collapsing';
  startCollapse(ctx);
};

/** The water rises now (up to `spread` tiles next to water; `chill` damage to heroes standing in it). */
export const raiseWater = (spread: number, chill = 0) => (ctx: Ctx) => {
  if (!Number.isFinite(spread) || spread < 1) return 'not a number';
  floodRise(ctx, Math.floor(spread), Math.max(0, Math.floor(chill)));
};

export const winQuest = () => (ctx: Ctx) => {
  win(ctx);
};

export const loseQuest = () => (ctx: Ctx) => {
  if (ctx.s.phase === 'won' || ctx.s.phase === 'lost') return;
  ctx.s.phase = 'lost';
  ctx.ev.push({ t: 'lost' });
};

// ---------------------------------------------------------------- the Ash Tide, events, terrain
// Each works both ways: `devStep(s, (ctx) => setDread(ctx, 9))` or `devStep(s, setDread(9))`.

type Op = (ctx: Ctx) => string | void;
const isCtx = (a: unknown): a is Ctx => typeof a === 'object' && a !== null && 'ev' in a && 's' in a;

function doSetDread(ctx: Ctx, n: number): string | void {
  if (!Number.isFinite(n)) return 'not a number';
  setDreadValue(ctx, n);
}

/** Sets the Ash Tide to n (clamped to 0..max), with the usual dread events. */
export function setDread(n: number): Op;
export function setDread(ctx: Ctx, n: number): string | void;
export function setDread(a: Ctx | number, n?: number): Op | string | void {
  return isCtx(a) ? doSetDread(a, n!) : (ctx: Ctx) => doSetDread(ctx, a);
}

function doDrawEvent(ctx: Ctx, cardId: string): string | void {
  if (!EVENT_CARDS.some((c) => c.id === cardId)) return 'no such event card';
  if (ctx.s.phase !== 'heroes') return 'not the heroes’ phase';
  playEvent(ctx, cardId as EventCardId);
}

/** Plays a given dungeon event card now (any biome's; the draw pile is left alone). */
export function drawEvent(cardId: EventCardId | string): Op;
export function drawEvent(ctx: Ctx, cardId: EventCardId | string): string | void;
export function drawEvent(a: Ctx | string, cardId?: string): Op | string | void {
  return isCtx(a) ? doDrawEvent(a, cardId!) : (ctx: Ctx) => doDrawEvent(ctx, a);
}

function doSetTerrain(ctx: Ctx, x: number, y: number, terrain: Terrain | null): string | void {
  const { s, b } = ctx;
  if (terrain !== null && !TERRAINS.includes(terrain)) return 'no such terrain';
  if (x < 0 || y < 0 || x >= b.w || y >= b.h || b.region[y * b.w + x] < 0) return 'not a floor tile';
  const i = y * b.w + x;
  if (terrain === 'chasm' && (b.solid[i] || heroAt(s, x, y) || monsterAt(s, x, y) || s.props.some((p) => p.x === x && p.y === y))) {
    return 'something stands there';
  }
  if (terrainOf(s, i) === terrain) return;
  setTerrainTiles(ctx, [i], terrain);
  updateVision(ctx);
}

/** Changes one tile's terrain (null: plain ground). A chasm only opens under nobody. */
export function setTerrain(x: number, y: number, terrain: Terrain | null): Op;
export function setTerrain(ctx: Ctx, x: number, y: number, terrain: Terrain | null): string | void;
export function setTerrain(a: Ctx | number, b: number, c: number | Terrain | null, d?: Terrain | null): Op | string | void {
  if (isCtx(a)) return doSetTerrain(a, b, c as number, d ?? null);
  return (ctx: Ctx) => doSetTerrain(ctx, a, b, c as Terrain | null);
}

// ---------------------------------------------------------------- campaign

export const campaignGold = (c: Campaign, n: number): Campaign => ({
  ...c,
  party: c.party.map((p) => ({ ...p, gold: Math.max(0, p.gold + n) })),
});

/** Marks every quest but the last as won, so all of them can be started. */
export const unlockAll = (c: Campaign): Campaign => ({
  ...c,
  completed: [...new Set([...c.completed, ...QUESTS.slice(0, -1).map((q) => q.id)])],
});

export const campaignEquip = (c: Campaign, cls: HeroClass, item: ItemId): Campaign => ({
  ...c,
  party: c.party.map((p) => (p.cls === cls ? equipFree(p, item) : p)),
});

/** A campaign hero wears trinket `id` (null: none). */
export const campaignTrinket = (c: Campaign, cls: HeroClass, id: TrinketId | null): Campaign => ({
  ...c,
  party: c.party.map((p) => {
    if (p.cls !== cls) return p;
    const { trinket: _old, ...rest } = p;
    return id ? { ...rest, trinket: id } : rest;
  }),
});

export const campaignConsumable = (c: Campaign, cls: HeroClass | 'all', item: ConsumableId, n: number): Campaign => ({
  ...c,
  party: c.party.map((p) => (cls === 'all' || p.cls === cls ? withConsumable(p, item, n) : p)),
});
