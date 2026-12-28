// The turn flow: from hero to hero, the foes, and all a new round brings (the quest's triggers among it).

import { manaRound } from './mana';
import { dawnWard, findRound } from './finds/carry';
import { runEnemyPhase } from './ai';
import { collapseRound, floodRise } from './collapse';
import type { Ctx } from './ctx';
import { meetTrigger } from './echoes';
import { coolCoals } from './effects';
import { hasTalent, matchFoes, raiseWall } from './growth';
import { ailRound } from './traits/active';
import { downRound } from './downed';
import { pickNextHero, win } from './outcome';
import { activeHero, onBoard } from './queries';
import { spawnNear } from './spawn';
import { tideRound } from './tide';
import { HeroState, TriggerWhen } from './types';
import { bless } from './tools';
import { updateVision } from './world';
import { freshTurn } from './state';

// ---------------------------------------------------------------- triggers

/** Whether a trigger's condition holds at the start of `round` (`every`: r ≥ from, (r - from) % n === 0). */
export function firesAtRound(w: TriggerWhen, round: number): boolean {
  if (w.kind === 'round') return w.n === round;
  if (w.kind !== 'every' || w.n < 1) return false;
  const from = w.from ?? w.n;
  return round >= from && (round - from) % w.n === 0;
}

/** Fires the quest's triggers that match: a message, rising water, then monsters. Only `every` triggers fire again. */
export function fireTriggers(ctx: Ctx, match: (w: TriggerWhen) => boolean) {
  for (const tr of ctx.q.triggers ?? []) {
    const again = tr.when.kind === 'every';
    if ((!again && ctx.s.fired.includes(tr.id)) || !match(tr.when)) continue;
    if (!again) ctx.s.fired.push(tr.id);
    if (tr.message) ctx.ev.push({ t: 'message', key: tr.message });
    meetTrigger(ctx, tr.id);
    if (tr.flood) floodRise(ctx, tr.flood.spread, tr.flood.chill ?? 0);
    if (ctx.s.phase === 'won' || ctx.s.phase === 'lost') return;
    for (const sp of tr.spawn) {
      const m = spawnNear(ctx, sp.type, sp.x, sp.y, 'trigger');
      if (m && sp.body) m.body = m.maxBody = sp.body;
      if (m && sp.atk) m.atk = sp.atk;
    }
  }
}

// ---------------------------------------------------------------- turn flow

export function endHeroTurn(ctx: Ctx, h: HeroState) {
  h.turn.done = true;
  h.turn.moveLeft = 0;
  h.veil = false;
  if (!pickNextHero(ctx)) endRound(ctx);
}

/** The foes act, and the next round starts if the game goes on. */
export function endRound(ctx: Ctx) {
  runEnemyPhase(ctx);
  if (ctx.s.phase === 'enemies') startRound(ctx);
}

/**
 * After any action: if the active hero has left the board (fell or escaped) and
 * nobody else still has a turn, the foes act now instead of the game stalling.
 */
export function settle(ctx: Ctx) {
  const { s } = ctx;
  if (s.phase === 'heroes' && !onBoard(activeHero(s)) && !pickNextHero(ctx)) endRound(ctx);
}

export function startRound(ctx: Ctx) {
  const { s } = ctx;
  const o = ctx.q.objective;
  // held out to the end of the last round
  if (o.kind === 'hold' && s.round >= o.rounds) return win(ctx);
  s.round += 1;
  s.phase = 'heroes';
  for (const h of s.heroes) {
    h.turn = freshTurn();
    h.ward = dawnWard(h);
    h.veil = false;
    delete h.guard;
  }
  raiseWall(s.heroes);
  bless(ctx);
  manaRound(s.heroes);
  ctx.ev.push({ t: 'phase', phase: 'heroes', round: s.round });
  // an Ash Walker's step comes back
  for (const h of s.heroes) {
    if (!h.usedSkill || !onBoard(h) || !hasTalent(h, 'ash_walker') || s.round < (h.skillBack ?? 0)) continue;
    h.usedSkill = false;
    ctx.ev.push({ t: 'skillBack', hero: h.id });
  }
  for (const c of s.smoke.filter((cl) => cl.until < s.round)) ctx.ev.push({ t: 'smokeFade', x: c.x, y: c.y });
  s.smoke = s.smoke.filter((cl) => cl.until >= s.round);
  coolCoals(ctx);
  // those nobody helped up in time
  downRound(ctx);
  // what the creatures left on the heroes
  ailRound(ctx);
  findRound(ctx);
  if (s.phase !== 'heroes') return;
  // the collapse goes first: the marked ground falls, the next band cracks
  collapseRound(ctx);
  if (s.phase !== 'heroes') return;
  fireTriggers(ctx, (w) => firesAtRound(w, s.round));
  if (s.phase !== 'heroes') return;
  tideRound(ctx);
  updateVision(ctx);
  // foes not met yet grow with the company's levels, which only a delve gives (growth.ts)
  matchFoes(ctx);
  const first = s.heroes.find(onBoard);
  if (first) {
    s.active = first.id;
    ctx.ev.push({ t: 'select', hero: first.id });
  }
}
