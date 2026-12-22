// A hero at 0 Body goes down. `alive` turns false, so nothing counts them as standing (no turn, no
// sight, no foe strikes them), while `downed` says how long help may still come. An ally helps
// them up, a won quest carries them out, or they die.

import { DIFFICULTY_DEFS, difficultyOf } from '../content/difficulty';
import { DOWNED } from '../content/downed';
import { heroActor } from './ctx';
import type { Ctx } from './ctx';
import { hazardous } from './queries';
import { nearestFree } from './spawn';
import type { HeroState } from './types';
import { updateVision } from './world';

export function goDown(ctx: Ctx, h: HeroState) {
  const rounds = Math.max(1, DIFFICULTY_DEFS[difficultyOf(ctx.s.difficulty)].downRounds - (h.falls ?? 0));
  h.falls = (h.falls ?? 0) + 1;
  h.alive = false;
  h.downed = ctx.s.round + rounds;
  ctx.ev.push({ t: 'down', hero: h.id, rounds });
}

function stand(h: HeroState, body: number) {
  h.alive = true;
  h.body = Math.min(h.maxBody, body);
  // what bound or ailed them ended with the fall
  delete h.downed;
  delete h.webbed;
  delete h.ails;
}

/** `by` helps h up, on their tile or the nearest free one. Their turn comes next round. False when there is no room. */
export function helpUp(ctx: Ctx, by: HeroState, h: HeroState): boolean {
  const { s } = ctx;
  const at = nearestFree(ctx, h.x, h.y, true, (i) => !hazardous(s, i));
  if (!at) return false;
  [h.x, h.y] = at;
  stand(h, DOWNED.body);
  h.ward = Math.max(h.ward, DOWNED.ward);
  h.turn.done = true;
  h.turn.moveLeft = 0;
  ctx.ev.push({ t: 'raise', hero: h.id, by: by.id, body: h.body, x: h.x, y: h.y });
  updateVision(ctx);
  return true;
}

/** The start of a round: those nobody helped up in time die. */
export function downRound(ctx: Ctx) {
  for (const h of ctx.s.heroes) {
    if (h.downed === undefined || ctx.s.round <= h.downed) continue;
    delete h.downed;
    ctx.ev.push({ t: 'death', who: heroActor(h.id) });
  }
}

/** The quest is won: the company brings home those who are down. */
export function carryOut(ctx: Ctx) {
  for (const h of ctx.s.heroes) {
    if (h.downed === undefined) continue;
    stand(h, DOWNED.carriedBody);
    ctx.ev.push({ t: 'raise', hero: h.id, body: h.body, x: h.x, y: h.y });
  }
}
