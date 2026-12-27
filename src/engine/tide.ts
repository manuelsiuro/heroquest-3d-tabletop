// The Ash Tide's round, terrain changes, the dungeon event deck and what a room holds the first
// time a hero steps in. Called by the reducer and the enemy phase; pure like them.

import { DIFFICULTY_DEFS, difficultyOf, hasMutator, MUTATOR_DEFS } from '../content/difficulty';
import { DRUMS_REACH, isLesson, swore } from '../content/reckoning';
import { BLESSING } from '../content/blessings';
import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { EVENT_CARDS, EVENTS, EventCardId, ROOM, ROOM_WEIGHTS } from '../content/events';
import { consumableTable } from '../content/chests';
import { questDepth } from '../content/depth';
import { damageHero, heal, makeOffer, mindResist, strikeTiles } from './combat';
import type { Ctx } from './ctx';
import { placeLoot } from './loot';
import { passable } from './los';
import { hazardous, heroAt, isFree, monsterAt, onBoard, questOf, standable, terrainOf } from './queries';
import { int, shuffle, weighted } from './rng';
import { addMonster, spawnOutOfSight } from './spawn';
import { shuffledEvents } from './state';
import { ConsumableId, HeroState, MonsterType, RoomKind } from './types';
import { changeDread, exitTile, setTerrainTiles, shoreTiles, stepsFrom } from './world';

// ---------------------------------------------------------------- places near the party

/** A plain, explored tile with nothing on it a change of ground would hide or trap. */
function quietGround(ctx: Ctx, i: number, needFree: boolean): boolean {
  const { s, b } = ctx;
  const x = i % b.w;
  const y = (i - x) / b.w;
  if (!standable(s, b, i) || terrainOf(s, i) !== null || s.explored[i] !== 1) return false;
  if (i === exitTile(ctx) || s.vents.includes(i) || s.masonry.includes(i)) return false;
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
  if (isLesson(q, s)) return;
  if (!s.events.length) s.events = shuffledEvents(s, q);
  const i = s.events.shift();
  if (i === undefined) return;
  playEvent(ctx, EVENT_CARDS[i].id);
}

/** Plays one event card now: a `dungeon` event, then the card's own. */
export function playEvent(ctx: Ctx, id: EventCardId) {
  ctx.ev.push({ t: 'dungeon', card: id });
  PLAY[id](ctx);
}

const onBoardHeroes = (ctx: Ctx) => ctx.s.heroes.filter(onBoard);
const inRoom = (ctx: Ctx, i: number) => ctx.b.region[i] > 0;

/**
 * Up to n quiet tiles within `radius` steps of the party (`needFree`: with nobody on them;
 * `roomsOnly`: never a corridor, which embers would close to the monsters), picked at random.
 */
const groundNear = (ctx: Ctx, n: number, needFree: boolean, roomsOnly = false, radius = EVENTS.near) =>
  pickNear(ctx, n, radius, (i) => (!roomsOnly || inRoom(ctx, i)) && quietGround(ctx, i, needFree));

/** n monsters of `type` out of the party's sight (they lurk until seen). */
const spawnAway = (ctx: Ctx, type: MonsterType, n: number) => {
  for (let k = 0; k < n; k++) spawnOutOfSight(ctx, type, 'event');
};

/** What each card does (numbers in content/events.ts EVENTS). */
const PLAY: Record<EventCardId, (ctx: Ctx) => void> = {
  quiet: () => {},
  gust: (ctx) => changeDread(ctx, EVENTS.gust, 'event'),
  omen_of_light: (ctx) => changeDread(ctx, EVENTS.omen, 'event'),
  echoes: (ctx) => {
    changeDread(ctx, EVENTS.echoes, 'event');
    const heroes = onBoardHeroes(ctx);
    if (!heroes.length) return;
    let best = null as (typeof ctx.s.monsters)[number] | null;
    let bestD = Infinity;
    for (const m of ctx.s.monsters) {
      if (!m.alive || m.aware || m.lurking) continue;
      const d = Math.min(...heroes.map((h) => Math.abs(h.x - m.x) + Math.abs(h.y - m.y)));
      if (d <= 10 && d < bestD) {
        bestD = d;
        best = m;
      }
    }
    if (best) best.aware = true;
  },
  tremor: (ctx) => setTerrainTiles(ctx, groundNear(ctx, EVENTS.tremor, true), 'rubble'),
  collapse: (ctx) => {
    setTerrainTiles(ctx, groundNear(ctx, EVENTS.collapse, true), 'rubble');
    changeDread(ctx, 1, 'event');
  },
  rockfall: (ctx) => {
    setTerrainTiles(ctx, groundNear(ctx, EVENTS.rockfall, true), 'rubble');
    const mark = groundNear(ctx, 1, true, false, EVENTS.ventNear);
    if (mark.length && !ctx.s.masonry.includes(mark[0])) {
      const combined = [...ctx.s.masonry, mark[0]];
      ctx.s.masonry = combined;
      ctx.ev.push({ t: 'masonry', tiles: combined.slice() });
    }
  },
  quake: (ctx) => {
    setTerrainTiles(ctx, groundNear(ctx, EVENTS.quake, true), 'rubble');
    for (const h of onBoardHeroes(ctx)) if (h.ward > 0) h.ward -= 1;
  },
  lights_out: (ctx) => setTerrainTiles(ctx, groundNear(ctx, EVENTS.lightsOut, false), 'dark'),
  grave_mist: (ctx) => {
    setTerrainTiles(ctx, groundNear(ctx, EVENTS.graveMist, false), 'dark');
    for (const h of onBoardHeroes(ctx)) {
      if (!mindResist(ctx, h, 'grave_mist') && h.turn.rolled === null) h.turn.moveBonus -= 1;
    }
  },
  bellows: (ctx) => {
    changeDread(ctx, EVENTS.bellowsDread, 'event');
    setTerrainTiles(ctx, groundNear(ctx, EVENTS.bellows, true, true), 'embers');
  },
  second_wind: (ctx) => {
    for (const h of onBoardHeroes(ctx)) {
      const amount = heal(h, EVENTS.secondWind);
      if (amount > 0) ctx.ev.push({ t: 'heal', to: h.id, amount, cause: 'event' });
    }
  },
  merchant_gift: (ctx) => giftNearHero(ctx, [weighted(ctx.s, consumableTable(questDepth(ctx.q)))]),
  lost_lantern: (ctx) => giftNearHero(ctx, ['lantern_oil']),
  restless_dead: (ctx) => spawnAway(ctx, ctx.s.wanderer, 1),
  sentries: (ctx) => spawnAway(ctx, 'goblin', EVENTS.sentries),
  hollow_procession: (ctx) => spawnAway(ctx, 'skeleton', EVENTS.procession),
  restless_graves: (ctx) => {
    spawnAway(ctx, 'skeleton', EVENTS.restlessGraves);
    const heroes = onBoardHeroes(ctx);
    if (!heroes.length) return;
    for (const m of ctx.s.monsters) {
      if (!m.alive || !m.lurking || m.type !== 'ghoul') continue;
      if (heroes.some((h) => Math.abs(h.x - m.x) + Math.abs(h.y - m.y) <= 4)) {
        m.lurking = false;
        m.aware = true;
        ctx.ev.push({ t: 'lurk', id: m.id, hero: heroes[0].id });
      }
    }
  },
  whispers: (ctx) => {
    for (const h of onBoardHeroes(ctx)) {
      if (!mindResist(ctx, h, 'whispers')) damageHero(ctx, h, EVENTS.whispers, 'hazard');
    }
  },
  mine_cart: (ctx) => mineCart(ctx),
  // marked tiles burst or fall at the start of the enemy phase (eruptVents, fallMasonry)
  vent_rumble: (ctx) => {
    const tiles = groundNear(ctx, EVENTS.vents, true, true, EVENTS.ventNear);
    if (!tiles.length) return;
    ctx.s.vents = tiles;
    ctx.ev.push({ t: 'vents', tiles: tiles.slice() });
  },
  falling_masonry: (ctx) => {
    const tiles = groundNear(ctx, EVENTS.masonry, true, false, EVENTS.ventNear);
    if (!tiles.length) return;
    ctx.s.masonry = tiles;
    ctx.ev.push({ t: 'masonry', tiles: tiles.slice() });
  },
  rising_water: (ctx) => floodNearParty(ctx, EVENTS.risingWater),
  swell: (ctx) => {
    floodNearParty(ctx, EVENTS.swell);
    const { s, b } = ctx;
    for (const h of onBoardHeroes(ctx)) {
      if (terrainOf(s, h.y * b.w + h.x) === 'water' && h.turn.rolled === null) h.turn.moveBonus -= 1;
    }
  },
  // heroes caught in the water move less this round (the roll comes later)
  undertow: (ctx) => {
    const { s, b } = ctx;
    for (const h of onBoardHeroes(ctx)) if (terrainOf(s, h.y * b.w + h.x) === 'water' && h.turn.rolled === null) h.turn.moveBonus -= EVENTS.undertow;
  },
  cold_water: (ctx) => {
    const { s, b } = ctx;
    for (const h of onBoardHeroes(ctx)) if (terrainOf(s, h.y * b.w + h.x) === 'water') damageHero(ctx, h, EVENTS.coldWater, 'hazard');
  },
  kings_voice: (ctx) => {
    ctx.s.empowered = ctx.s.round;
  },
};

/** Up to n plain tiles next to water flood, those nearest the party first (rising water, swell). */
function floodNearParty(ctx: Ctx, n: number) {
  const dist = stepsFrom(ctx, undefined, true);
  const far = (i: number) => (dist[i] < 0 ? 9999 : dist[i]);
  // the rooms the party stands in flood first
  const picked = shuffle(ctx.s, shoreTiles(ctx))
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
  strikeTiles(ctx, best, EVENTS.cartDamage);
}

/** Marked vents erupt at the start of the enemy phase: whoever stands there is burnt, then they smoulder. */
export function eruptVents(ctx: Ctx) {
  const { s, b } = ctx;
  if (!s.vents.length) return;
  const tiles = s.vents;
  s.vents = [];
  ctx.ev.push({ t: 'erupt', tiles: tiles.slice() });
  strikeTiles(ctx, tiles, EVENTS.ventDamage);
  // (a foe's fires may be marked on a bridge cut, or on ground fallen, since)
  setTerrainTiles(ctx, tiles.filter((i) => standable(s, b, i)), 'embers');
}

/** Marked masonry falls at the start of the enemy phase: whoever stands there is struck, then the stones lie as rubble. */
export function fallMasonry(ctx: Ctx) {
  const { s, b } = ctx;
  if (!s.masonry.length) return;
  const tiles = s.masonry;
  s.masonry = [];
  ctx.ev.push({ t: 'masonryFall', tiles: tiles.slice() });
  strikeTiles(ctx, tiles, EVENTS.masonryDamage);
  setTerrainTiles(ctx, tiles.filter((i) => standable(s, b, i)), 'rubble');
}

// ---------------------------------------------------------------- the start of a round

/** The tide's part of a new round: it rises, may bring a wanderer, and an event card is drawn. */
export function tideRound(ctx: Ctx) {
  const { s } = ctx;
  if (ctx.q.peaceful) return;
  const diff = DIFFICULTY_DEFS[difficultyOf(s.difficulty)];
  const rising = hasMutator(s.mutators, 'rising_tide');
  const calm = s.blessing === 'calm' && s.round <= BLESSING.calmRounds;
  if (!calm && s.round >= DREAD.roundFrom && (s.round - DREAD.roundFrom) % diff.dreadEvery === 0) {
    changeDread(ctx, DREAD.round + (rising ? MUTATOR_DEFS.rising_tide.dreadBonus : 0), 'round');
  }
  const tideEvery = rising ? MUTATOR_DEFS.rising_tide.tideEvery : DREAD.tideEvery;
  if (dreadLevelOf(s.dread) >= DREAD_EFFECT_LEVEL.tide && s.round % tideEvery === 0) {
    spawnOutOfSight(ctx, ctx.s.wanderer, 'tide');
  }
  if (s.phase !== 'heroes') return;
  if (swore(s, 'drums')) hearDrums(ctx);
  if (s.round >= EVENTS.fromRound) drawDungeonEvent(ctx);
}

/** The Oath of the Drums: the foes near enough hear the company, whatever stands between (those that lie in wait stay where they are). */
function hearDrums(ctx: Ctx) {
  const { s, b } = ctx;
  const dist = stepsFrom(ctx, undefined, true);
  for (const m of s.monsters) {
    const d = dist[m.y * b.w + m.x];
    if (m.alive && !m.lurking && d >= 0 && d <= DRUMS_REACH) m.aware = true;
  }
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
  if (isLesson(q, s)) return false;
  if (s.monsters.some((m) => m.alive && m.boss && b.region[m.y * b.w + m.x] === room)) return false;
  const kind = weighted(s, ROOM_WEIGHTS);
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
    addMonster(ctx, s.wanderer, best % b.w, Math.floor(best / b.w), 'room');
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
      if (!quietGround(ctx, i, true) || s.bones.some((o) => o.y * b.w + o.x === i)) return false;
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
