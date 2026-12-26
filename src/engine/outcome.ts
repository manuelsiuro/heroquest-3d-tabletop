// How a quest ends: victory, defeat, heroes leaving by the exit, the collapse that follows a
// `slayEscape` target's fall, and who acts next when the active hero is gone.

import { heroActor } from './ctx';
import type { Ctx } from './ctx';
import { carryOut } from './downed';
import { gainFind } from './finds/carry';
import { gatherAll } from './loot';
import { onBoard } from './queries';
import { championSlain, closeSidequests } from './sidequest';
import { GameState, HeroClass, HeroState, MonsterState, Objective } from './types';

export function win(ctx: Ctx) {
  if (ctx.s.phase === 'won' || ctx.s.phase === 'lost') return;
  // a delve floor's side quests are settled as it is left (engine/sidequest.ts)
  if (ctx.s.sidequests) closeSidequests(ctx);
  // those still down are carried home, but nobody goes back into a falling hall
  if (!ctx.s.collapse) carryOut(ctx);
  ctx.s.phase = 'won';
  gatherAll(ctx);
  const bearer = ctx.s.heroes.find((h) => h.alive);
  if (ctx.s.prize && bearer) gainFind(ctx, bearer.id, ctx.s.prize);
  // a walk through a village is no victory: nobody cheers
  if (!ctx.q.peaceful) ctx.ev.push({ t: 'won' });
}

export function checkLoss(ctx: Ctx) {
  const { s } = ctx;
  // the floor's target fell earlier in the same blast: it is won, whoever falls after it
  if (s.phase === 'won' || s.phase === 'lost' || ctx.winDue) return;
  if (!s.heroes.some(onBoard)) {
    // the last hero on the board fell in the collapse, but others got out: the quest is won
    if (s.collapse && s.heroes.some((h) => h.alive && h.escaped)) {
      win(ctx);
      return;
    }
    s.phase = 'lost';
    ctx.ev.push({ t: 'lost' });
  }
}

/** Selects the next hero who still has a turn. Returns false when none is left. */
export function pickNextHero(ctx: Ctx): boolean {
  const { s } = ctx;
  const next = s.heroes.find((o) => onBoard(o) && !o.turn.done);
  if (!next) return false;
  if (next.id !== s.active) {
    s.active = next.id;
    ctx.ev.push({ t: 'select', hero: next.id });
  }
  return true;
}

export function atExit(ctx: Ctx, h: HeroState): boolean {
  const ex = ctx.q.exit;
  return Boolean(ex && ex[0] === h.x && ex[1] === h.y);
}

/** Whether hero h, on the exit, may leave now: it completes the quest (or, in a collapse, saves them). */
function canLeave(s: GameState, o: Objective, h: HeroState): boolean {
  const comp = s.companion;
  switch (o.kind) {
    case 'escape':
      return true;
    case 'retrieve':
      return h.relic === o.relic;
    case 'rescue':
      return comp !== null && comp.freed && comp.leader === h.id;
    case 'slayEscape':
      return s.collapse !== null;
    case 'slay':
    case 'seal':
    case 'hold':
      return false;
  }
}

/** A hero on the exit leaves if that completes the quest (or, in a collapse, to save themselves). */
export function tryEscape(ctx: Ctx, h: HeroState): boolean {
  const { s, q } = ctx;
  const o = q.objective;
  const comp = s.companion;
  if (!canLeave(s, o, h)) return false;
  h.escaped = true;
  ctx.ev.push({ t: 'escape', who: heroActor(h.id) });
  // fleeing the collapse: won once nobody is left on the board
  if (o.kind === 'slayEscape') {
    if (!s.heroes.some(onBoard)) win(ctx);
    return true;
  }
  if (o.kind === 'rescue' && comp) {
    comp.escaped = true;
    ctx.ev.push({ t: 'escape', who: { kind: 'companion' } });
  }
  win(ctx);
  return true;
}

/**
 * Monster m is gone for good (slain by hero `by`, if a hero did it): a slay objective's target wins
 * the quest, a slayEscape one starts the collapse, a champion's side quest is done.
 */
export function onSlain(ctx: Ctx, m: MonsterState, by?: HeroClass) {
  const o = ctx.q.objective;
  if (o.kind === 'slay' && o.target === m.id) {
    if (ctx.winHold) ctx.winDue = true;
    else win(ctx);
  }
  if (o.kind === 'slayEscape' && o.target === m.id) startCollapse(ctx);
  if (ctx.s.sidequests) championSlain(ctx, m, by);
}

/**
 * Runs `fn`, an effect that may fell several foes at once (a blast, a burst, a falling chandelier,
 * a spell, a belt item), with the win a slain target brings put off to its end. On a delve floor
 * the win settles the side quests: a champion felled by the same blast as the warden (resolved
 * after it) is slain, not left behind. A written quest has no side quests and wins at once, as it
 * always did.
 */
export function holdingWin(ctx: Ctx, fn: () => void) {
  if (!ctx.s.sidequests) {
    fn();
    return;
  }
  ctx.winHold = (ctx.winHold ?? 0) + 1;
  fn();
  ctx.winHold -= 1;
  if (ctx.winHold || !ctx.winDue) return;
  ctx.winDue = false;
  win(ctx);
}

/** The target fell: the collapse begins (the first cracks show at the next round start). Heroes on the exit leave at once. */
export function startCollapse(ctx: Ctx) {
  const { s, q } = ctx;
  if (s.collapse) return;
  s.collapse = { from: s.round };
  s.cracks = [];
  ctx.ev.push({ t: 'collapse' });
  for (const h of s.heroes) {
    if (!onBoard(h) || !q.exit || h.x !== q.exit[0] || h.y !== q.exit[1]) continue;
    h.escaped = true;
    ctx.ev.push({ t: 'escape', who: { kind: 'hero', id: h.id } });
  }
  if (!s.heroes.some(onBoard) && s.heroes.some((h) => h.alive)) win(ctx);
}
