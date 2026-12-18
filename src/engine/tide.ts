// The Ash Tide's round, terrain changes, the dungeon event deck and what a room holds the first
// time a hero steps in. Called by the reducer and the enemy phase; pure like them.

import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { EVENT_CARDS, EVENTS, EventCardId, ROOM, ROOM_WEIGHTS } from '../content/events';
import { DROP_ITEMS } from '../content/loot';
import { damageHero, damageMonster, heal, makeOffer } from './combat';
import type { Ctx } from './ctx';
import { countBlocks, rollRunes } from './dice';
import { placeLoot } from './loot';
import { passable } from './los';
import { hazardous, heroAt, isFree, monsterAt, onBoard, questOf, standable, terrainOf } from './queries';
import { int, shuffle } from './rng';
import { addMonster, spawnOutOfSight } from './spawn';
import { shuffledEvents } from './state';
import { ConsumableId, DX, DY, GameState, HeroState, RoomKind } from './types';
import { changeDread, exitTile, setTerrainTiles, stepsFrom } from './world';

// ---------------------------------------------------------------- places near the party

/** A plain, explored tile with nothing on it a change of ground would hide or trap. */
function quietGround(ctx: Ctx, i: number, needFree: boolean): boolean {
  const { s, b } = ctx;
  const x = i % b.w;
  const y = (i - x) / b.w;
  if (!standable(s, b, i) || terrainOf(s, i) !== null || s.explored[i] !== 1) return false;
  if (i === exitTile(ctx) || s.vents.includes(i) || s.masonry?.includes(i)) return false;
  // never a doorway: the way through stays as it was
  for (let d = 0; d < 4; d++) if (b.edge[i * 4 + d] >= 0) return false;
  if (s.loot.some((l) => l.x === x && l.y === y) || s.traps.some((t) => !t.spent && t.x === x && t.y === y)) return false;
  if (s.dropped.some((d) => d.x === x && d.y === y)) return false;
  return !needFree || isFree(s, b, x, y);
}

/** Up to n tiles within `radius` steps of the party that pass `ok`, picked at random. */
function pickNear(ctx: Ctx, n: number, radius: number, ok: (i: number) => boolean): number[] {
  const dist = stepsFrom(ctx);
  const cand: number[] = [];
  for (let i = 0; i < dist.length; i++) if (dist[i] >= 1 && dist[i] <= radius && ok(i)) cand.push(i);
  return shuffle(ctx.s, cand)
    .slice(0, n)
    .sort((a, c) => a - c);
}

/** A consumable drawn with the monster drop weights. */
function randomConsumable(s: GameState): ConsumableId {
  const total = DROP_ITEMS.reduce((t, [, w]) => t + w, 0);
  let roll = int(s, total);
  for (const [item, w] of DROP_ITEMS) {
    if (roll < w) return item;
    roll -= w;
  }
  return DROP_ITEMS[0][0];
}

/** A gift for a random hero: a loot pile on a free tile close to them. */
function giftNearHero(ctx: Ctx, items: ConsumableId[]) {
  const { s, b } = ctx;
  const heroes = s.heroes.filter(onBoard);
  if (!heroes.length) return;
  const h = heroes[int(s, heroes.length)];
  const dist = stepsFrom(ctx, [h]);
  const ok = (i: number) => {
    const x = i % b.w;
    const y = (i - x) / b.w;
    if (!isFree(s, b, x, y) || hazardous(s, i) || i === exitTile(ctx)) return false;
    return !s.loot.some((l) => l.x === x && l.y === y) && !s.traps.some((t) => !t.spent && t.x === x && t.y === y);
  };
  const cand: number[] = [];
  for (let i = 0; i < dist.length; i++) if (dist[i] >= 1 && dist[i] <= EVENTS.giftNear && ok(i)) cand.push(i);
  let tile = cand.length ? cand[int(s, cand.length)] : -1;
  if (tile < 0) {
    for (let i = 0; i < dist.length; i++) if (dist[i] >= 1 && ok(i) && (tile < 0 || dist[i] < dist[tile])) tile = i;
  }
  if (tile >= 0) placeLoot(ctx, tile, 0, items, 'event');
}

// ---------------------------------------------------------------- the event deck

/** Draws the next card (reshuffling an empty pile) and plays it. */
function drawDungeonEvent(ctx: Ctx) {
  const { s, q } = ctx;
  if (q.tutorial) return;
  if (!s.events.length) s.events = shuffledEvents(s, q);
  const i = s.events.shift();
  if (i === undefined) return;
  playEvent(ctx, EVENT_CARDS[i].id);
}

/** Plays one event card now: a `dungeon` event, then the card's own. */
export function playEvent(ctx: Ctx, id: EventCardId) {
  const { s, b } = ctx;
  ctx.ev.push({ t: 'dungeon', card: id });
  const onBoardHeroes = () => s.heroes.filter(onBoard);
  switch (id) {
    case 'quiet':
      return;
    case 'gust':
      return changeDread(ctx, EVENTS.gust, 'event');
    case 'omen_of_light':
      return changeDread(ctx, EVENTS.omen, 'event');
    case 'tremor':
    case 'collapse': {
      const n = id === 'tremor' ? EVENTS.tremor : EVENTS.collapse;
      return setTerrainTiles(
        ctx,
        pickNear(ctx, n, EVENTS.near, (i) => quietGround(ctx, i, true)),
        'rubble',
      );
    }
    case 'second_wind':
      for (const h of onBoardHeroes()) {
        const amount = heal(h, EVENTS.secondWind);
        if (amount > 0) ctx.ev.push({ t: 'heal', to: h.id, amount, cause: 'event' });
      }
      return;
    case 'merchant_gift':
      return giftNearHero(ctx, [randomConsumable(s)]);
    case 'lost_lantern':
      return giftNearHero(ctx, ['lantern_oil']);
    case 'restless_dead':
      spawnOutOfSight(ctx, ctx.q.wanderer, 'event');
      return;
    case 'sentries':
      for (let k = 0; k < EVENTS.sentries; k++) spawnOutOfSight(ctx, 'goblin', 'event');
      return;
    case 'hollow_procession':
      for (let k = 0; k < EVENTS.procession; k++) spawnOutOfSight(ctx, 'skeleton', 'event');
      return;
    case 'whispers':
      for (const h of onBoardHeroes()) {
        const dice = rollRunes(s, h.mind);
        if (countBlocks(dice, 'hero') === 0) damageHero(ctx, h, EVENTS.whispers, 'hazard');
      }
      return;
    case 'lights_out':
      return setTerrainTiles(
        ctx,
        pickNear(ctx, EVENTS.lightsOut, EVENTS.near, (i) => quietGround(ctx, i, false)),
        'dark',
      );
    case 'mine_cart':
      return mineCart(ctx);
    case 'vent_rumble': {
      // in rooms only: embers in a corridor would close it to the monsters
      const tiles = pickNear(ctx, EVENTS.vents, EVENTS.ventNear, (i) => b.region[i] > 0 && quietGround(ctx, i, true));
      if (!tiles.length) return;
      s.vents = tiles;
      ctx.ev.push({ t: 'vents', tiles: tiles.slice() });
      return;
    }
    case 'bellows':
      changeDread(ctx, EVENTS.bellowsDread, 'event');
      return setTerrainTiles(
        ctx,
        pickNear(ctx, EVENTS.bellows, EVENTS.near, (i) => b.region[i] > 0 && quietGround(ctx, i, true)),
        'embers',
      );
    case 'rising_water':
      return floodNearParty(ctx, EVENTS.risingWater);
    case 'swell':
      return floodNearParty(ctx, EVENTS.swell);
    case 'undertow':
      // heroes caught in the water move less this round (the roll comes later)
      for (const h of onBoardHeroes()) if (terrainOf(s, h.y * b.w + h.x) === 'water' && h.turn.rolled === null) h.turn.moveBonus -= EVENTS.undertow;
      return;
    case 'grave_mist':
      return setTerrainTiles(
        ctx,
        pickNear(ctx, EVENTS.graveMist, EVENTS.near, (i) => quietGround(ctx, i, false)),
        'dark',
      );
    case 'restless_graves':
      for (let k = 0; k < EVENTS.restlessGraves; k++) spawnOutOfSight(ctx, 'skeleton', 'event');
      return;
    case 'rockfall':
    case 'quake':
      return setTerrainTiles(
        ctx,
        pickNear(ctx, id === 'rockfall' ? EVENTS.rockfall : EVENTS.quake, EVENTS.near, (i) => quietGround(ctx, i, true)),
        'rubble',
      );
    case 'echoes':
      return changeDread(ctx, EVENTS.echoes, 'event');
    case 'falling_masonry': {
      const tiles = pickNear(ctx, EVENTS.masonry, EVENTS.ventNear, (i) => quietGround(ctx, i, true));
      if (!tiles.length) return;
      s.masonry = tiles;
      ctx.ev.push({ t: 'masonry', tiles: tiles.slice() });
      return;
    }
    case 'cold_water':
      for (const h of onBoardHeroes()) if (terrainOf(s, h.y * b.w + h.x) === 'water') damageHero(ctx, h, EVENTS.coldWater, 'hazard');
      return;
    case 'kings_voice':
      s.empowered = s.round;
      return;
  }
}

/** Up to n plain tiles next to water flood, those nearest the party first (rising water, swell). */
function floodNearParty(ctx: Ctx, n: number) {
  const { s, b } = ctx;
  const dist = stepsFrom(ctx, undefined, true);
  const wet = (i: number) => terrainOf(s, i) === 'water';
  const cand: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) {
    if (!standable(s, b, i) || terrainOf(s, i) !== null || i === exitTile(ctx)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if ([0, 1, 2, 3].some((d) => passable(b, s.doors, x, y, d) && wet((y + DY[d]) * b.w + x + DX[d]))) cand.push(i);
  }
  const far = (i: number) => (dist[i] < 0 ? 9999 : dist[i]);
  // the rooms the party stands in flood first
  const picked = shuffle(s, cand)
    .sort((a, c) => far(a) - far(c))
    .slice(0, n)
    .sort((a, c) => a - c);
  setTerrainTiles(ctx, picked, 'water');
}

/** The longest straight run of explored corridor with a figure on it: everyone on it is struck. */
function mineCart(ctx: Ctx) {
  const { s, b } = ctx;
  const track = (i: number) => b.region[i] === 0 && s.explored[i] === 1 && standable(s, b, i);
  const occupied = (i: number) => {
    const x = i % b.w;
    const y = (i - x) / b.w;
    return Boolean(heroAt(s, x, y) || monsterAt(s, x, y));
  };
  let best: number[] = [];
  const consider = (run: number[]) => {
    if (run.length >= EVENTS.cartMin && run.length > best.length && run.some(occupied)) best = run.slice();
  };
  // rows, then columns
  for (const [outer, inner, dir] of [
    [b.h, b.w, 1],
    [b.w, b.h, 2],
  ] as const) {
    for (let o = 0; o < outer; o++) {
      let run: number[] = [];
      for (let k = 0; k < inner; k++) {
        const x = dir === 1 ? k : o;
        const y = dir === 1 ? o : k;
        const i = y * b.w + x;
        const joined = run.length > 0 && passable(b, s.doors, dir === 1 ? x - 1 : x, dir === 1 ? y : y - 1, dir);
        if (track(i) && (run.length === 0 || joined)) run.push(i);
        else {
          consider(run);
          run = track(i) ? [i] : [];
        }
      }
      consider(run);
    }
  }
  if (!best.length) return;
  ctx.ev.push({ t: 'cart', tiles: best });
  for (const i of best) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const h = heroAt(s, x, y);
    if (h) damageHero(ctx, h, EVENTS.cartDamage, 'hazard');
    const m = monsterAt(s, x, y);
    if (m) damageMonster(ctx, m, EVENTS.cartDamage, 'hazard');
  }
}

/** Marked vents erupt at the start of the enemy phase: whoever stands there is burnt, then they smoulder. */
export function eruptVents(ctx: Ctx) {
  const { s, b } = ctx;
  if (!s.vents?.length) return;
  const tiles = s.vents;
  s.vents = [];
  ctx.ev.push({ t: 'erupt', tiles: tiles.slice() });
  for (const i of tiles) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const h = heroAt(s, x, y);
    if (h) damageHero(ctx, h, EVENTS.ventDamage, 'hazard');
    const m = monsterAt(s, x, y);
    if (m) damageMonster(ctx, m, EVENTS.ventDamage, 'hazard');
  }
  setTerrainTiles(ctx, tiles, 'embers');
}

/** Marked masonry falls at the start of the enemy phase: whoever stands there is struck, then the stones lie as rubble. */
export function fallMasonry(ctx: Ctx) {
  const { s, b } = ctx;
  if (!s.masonry?.length) return;
  const tiles = s.masonry;
  s.masonry = [];
  ctx.ev.push({ t: 'masonryFall', tiles: tiles.slice() });
  for (const i of tiles) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const h = heroAt(s, x, y);
    if (h) damageHero(ctx, h, EVENTS.masonryDamage, 'hazard');
    const m = monsterAt(s, x, y);
    if (m) damageMonster(ctx, m, EVENTS.masonryDamage, 'hazard');
  }
  setTerrainTiles(ctx, tiles.filter((i) => standable(s, b, i) && terrainOf(s, i) !== 'chasm'), 'rubble');
}

// ---------------------------------------------------------------- the start of a round

/** The tide's part of a new round: it rises, may bring a wanderer, and an event card is drawn. */
export function tideRound(ctx: Ctx) {
  const { s } = ctx;
  if (s.round >= DREAD.roundFrom) changeDread(ctx, DREAD.round, 'round');
  if (dreadLevelOf(s.dread) >= DREAD_EFFECT_LEVEL.tide && s.round % DREAD.tideEvery === 0) {
    spawnOutOfSight(ctx, ctx.q.wanderer, 'tide');
  }
  if (s.phase !== 'heroes') return;
  if (s.round >= EVENTS.fromRound) drawDungeonEvent(ctx);
}

// ---------------------------------------------------------------- rooms

/**
 * A hero stepped into room `room`. The first time (not in the tutorial, not a boss's room) the
 * room may hold something. Returns true when the hero's walk stops (an ambush).
 */
export function enterRoom(ctx: Ctx, h: HeroState, room: number): boolean {
  const { s, b, q } = ctx;
  if (room <= 0 || s.entered.includes(room)) return false;
  s.entered.push(room);
  if (q.tutorial) return false;
  if (s.monsters.some((m) => m.alive && m.boss && b.region[m.y * b.w + m.x] === room)) return false;
  const total = ROOM_WEIGHTS.reduce((t, [, w]) => t + w, 0);
  let roll = int(s, total);
  let kind: RoomKind | 'quiet' = 'quiet';
  for (const [k, w] of ROOM_WEIGHTS) {
    if (roll < w) {
      kind = k;
      break;
    }
    roll -= w;
  }
  const tiles = b.roomTiles[room];
  const free = (i: number) => isFree(s, b, i % b.w, Math.floor(i / b.w)) && !hazardous(s, i);
  const event = (k: RoomKind) => ctx.ev.push({ t: 'room', hero: h.id, room, kind: k });

  if (kind === 'ambush') {
    let best = -1;
    let bestD = -1;
    for (const i of tiles) {
      if (!free(i)) continue;
      const d = Math.abs((i % b.w) - h.x) + Math.abs(Math.floor(i / b.w) - h.y);
      if (d > bestD) {
        best = i;
        bestD = d;
      }
    }
    if (best < 0) return false;
    event('ambush');
    addMonster(ctx, q.wanderer, best % b.w, Math.floor(best / b.w), 'room');
    return true;
  }
  if (kind === 'omen') {
    event('omen');
    changeDread(ctx, ROOM.omen, 'event');
    return false;
  }
  if (kind === 'shrine') {
    // an inner tile (all 8 neighbours open floor of the room), so it never closes a way through
    const inner = tiles.filter((i) => {
      if (!quietGround(ctx, i, true)) return false;
      const x = i % b.w;
      const y = (i - x) / b.w;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = (y + dy) * b.w + x + dx;
          if (b.region[j] !== room || !standable(s, b, j)) return false;
        }
      return true;
    });
    if (!inner.length) return false;
    const i = inner[int(s, inner.length)];
    event('shrine');
    s.props.push({ id: `p${s.nextId++}`, type: 'shrine', x: i % b.w, y: Math.floor(i / b.w), sealed: false });
    return false;
  }
  if (kind === 'cache') {
    const spots = tiles.filter((i) => free(i) && !s.loot.some((l) => l.y * b.w + l.x === i));
    if (!spots.length) return false;
    const i = spots[int(s, spots.length)];
    event('cache');
    placeLoot(ctx, i, ROOM.cacheMin + ROOM.cacheStep * int(s, ROOM.cacheSteps + 1), [], 'room');
    return false;
  }
  if (kind === 'reliquary') {
    event('reliquary');
    makeOffer(ctx, h.id, 'reliquary');
    return false;
  }
  return false;
}

// ---------------------------------------------------------------- braziers & shrines

/** A hero kindles brazier `f<index>`: the tide falls and nearby darkness lifts. */
export function kindleBrazier(ctx: Ctx, h: HeroState, id: string) {
  const { s, b } = ctx;
  const f = questOf(s).furniture[Number(id.slice(1))];
  s.kindled.push(id);
  ctx.ev.push({ t: 'kindle', hero: h.id, id });
  changeDread(ctx, DREAD.kindle, 'kindle');
  const r = DREAD.kindleLight;
  const lit: number[] = [];
  for (let y = Math.max(0, f.y - r); y <= Math.min(b.h - 1, f.y + r); y++) {
    for (let x = Math.max(0, f.x - r); x <= Math.min(b.w - 1, f.x + r); x++) {
      if (terrainOf(s, y * b.w + x) === 'dark') lit.push(y * b.w + x);
    }
  }
  setTerrainTiles(ctx, lit, null);
}
