// New monsters on the board: elites, a monster put on a tile, near a place, or out of the party's sight.

import { DREAD, DREAD_EFFECT_LEVEL, dreadLevelOf } from '../content/dread';
import { ELITE } from '../content/elites';
import { EVENTS } from '../content/events';
import { MONSTERS } from '../content/monsters';
import type { Ctx } from './ctx';
import { passable } from './los';
import { hazardous, isFree, onBoard, terrainRule, visibleOf } from './queries';
import { int, next } from './rng';
import { DX, DY, ELITE_TRAITS, EliteTrait, MonsterState, MonsterType, SpawnCause } from './types';
import { exitTile, stepsFrom } from './world';

/** Makes a monster an elite: one more Body, and its trait. */
export function applyElite(m: MonsterState, trait: EliteTrait) {
  if (!m.elite) {
    m.body += ELITE.body;
    m.maxBody += ELITE.body;
  } else if (m.elite === 'armoured') {
    m.def -= ELITE.armouredDef;
  }
  m.elite = trait;
  if (trait === 'armoured') m.def += ELITE.armouredDef;
}

/** Puts a new, aware monster on (x, y) (the caller checks the tile is free). */
export function addMonster(ctx: Ctx, type: MonsterType, x: number, y: number, cause: SpawnCause, elite?: EliteTrait): MonsterState {
  const { s } = ctx;
  const def = MONSTERS[type];
  const m: MonsterState = {
    id: `w${s.nextId++}`,
    type,
    x,
    y,
    body: def.body,
    maxBody: def.body,
    atk: def.atk,
    def: def.def,
    mind: def.mind,
    aware: true,
    frozen: false,
    alive: true,
    boss: false,
    phase: 1,
  };
  if (elite) applyElite(m, elite);
  if (cause === 'boss' || cause === 'ritual') m.called = true;
  s.monsters.push(m);
  ctx.ev.push({ t: 'spawn', id: m.id, type, cause, ...(elite ? { elite } : {}) });
  return m;
}

/**
 * The free tile nearest (x, y), breadth first through open edges (north, east, south, west);
 * (x, y) itself counts only if `self`, and `ok` (a tile index) may refuse a tile. Null: none.
 */
export function nearestFree(ctx: Ctx, x: number, y: number, self = false, ok?: (i: number) => boolean): [number, number] | null {
  const { s, b } = ctx;
  const seen = new Set<number>([y * b.w + x]);
  const queue: Array<[number, number]> = [[x, y]];
  for (let qi = 0; qi < queue.length; qi++) {
    const [cx, cy] = queue[qi];
    if ((self || qi > 0) && isFree(s, b, cx, cy) && (!ok || ok(cy * b.w + cx))) return [cx, cy];
    for (let d = 0; d < 4; d++) {
      if (!passable(b, s.doors, cx, cy, d)) continue;
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      const k = ny * b.w + nx;
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** Places a new, aware monster on the free tile nearest to (x, y) (never a burning one). */
export function spawnNear(ctx: Ctx, type: MonsterType, x: number, y: number, cause: SpawnCause): MonsterState | null {
  const at = nearestFree(ctx, x, y, cause === 'trigger', (i) => !terrainRule(ctx.s, i).burns);
  return at ? addMonster(ctx, type, at[0], at[1], cause) : null;
}

/**
 * A new monster on a free tile no hero sees, at least DREAD.tideMinSteps from every hero,
 * as near the party as possible (behind closed doors only if nothing nearer qualifies).
 */
export function spawnOutOfSight(ctx: Ctx, type: MonsterType, cause: SpawnCause) {
  const { s, b } = ctx;
  if (!s.heroes.some(onBoard)) return null;
  const vis = visibleOf(s);
  for (const doorsToo of [false, true]) {
    const dist = stepsFrom(ctx, undefined, doorsToo);
    let best = -1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] < DREAD.tideMinSteps || vis[i] || hazardous(s, i) || i === exitTile(ctx)) continue;
      const x = i % b.w;
      if (!isFree(s, b, x, (i - x) / b.w)) continue;
      if (best < 0 || dist[i] < dist[best]) best = i;
    }
    if (best >= 0) {
      // at the tide's last level its wanderers may come as elites
      let elite: EliteTrait | undefined;
      if (cause === 'tide' && dreadLevelOf(s.dread) >= DREAD_EFFECT_LEVEL.attack && next(s) < ELITE.tideChance) {
        elite = ELITE_TRAITS[int(s, ELITE_TRAITS.length)];
      }
      const m = addMonster(ctx, type, best % b.w, Math.floor(best / b.w), cause, elite);
      // the tide's wanderers hunt at once; those an event brings lurk until the party sees them
      if (cause === 'event') m.aware = EVENTS.spawnAware;
      return m;
    }
  }
  return null;
}
