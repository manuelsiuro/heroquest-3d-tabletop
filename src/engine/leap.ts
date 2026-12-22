// A leap: a hero gone from one tile and there on another (a spell's, a find's).

import type { Ctx } from './ctx';
import { eventful } from './foeWays';
import { lineOfSight } from './los';
import { questById } from '../content/quests';
import { boardOfState, hazardous, isFree, visibleOf } from './queries';
import type { GameState, HeroState } from './types';
import { updateVision } from './world';

/** Known floor in the hero's sight within `range` tiles, as tile indices. */
export function tilesInSight(s: GameState, h: HeroState, range: number): number[] {
  const b = boardOfState(s);
  const vis = visibleOf(s);
  const out: number[] = [];
  for (let y = Math.max(0, h.y - range); y <= Math.min(b.h - 1, h.y + range); y++)
    for (let x = Math.max(0, h.x - range); x <= Math.min(b.w - 1, h.x + range); x++) {
      const i = y * b.w + x;
      if (vis[i] && s.explored[i] === 1 && b.region[i] >= 0 && lineOfSight(b, s.doors, h.x, h.y, x, y)) out.push(i);
    }
  return out;
}

/** Where a hero may leap to. A leap is no step: never onto a tile where a step would do something. */
export function leapTiles(s: GameState, h: HeroState, range: number): number[] {
  const b = boardOfState(s);
  const ctx = { s, b, q: questById(s.questId), ev: [] };
  return tilesInSight(s, h, range).filter((i) => {
    const x = i % b.w;
    const y = (i - x) / b.w;
    return isFree(s, b, x, y) && !hazardous(s, i) && !eventful(ctx, x, y);
  });
}

export function leap(ctx: Ctx, h: HeroState, x: number, y: number) {
  h.x = x;
  h.y = y;
  // what held the hero stays behind
  delete h.webbed;
  ctx.ev.push({ t: 'warp', hero: h.id, x, y });
  updateVision(ctx);
}
