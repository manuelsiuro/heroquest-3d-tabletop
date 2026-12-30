// The company walks together. With no foe in sight one hero leads the way to a place it knows and
// the others keep close: no dice, one leg a round, so the tide and the dungeon's events keep their
// pace. A leg ends early when anything happens. The way keeps off embers, marked ground, known
// traps and the exit (unless that is where they go).

import { HEROES } from '../content/heroes';
import { TRAVEL } from '../content/travel';
import type { Board } from './board';
import type { Ctx } from './ctx';
import { stuckInWeb } from './foeWays';
import { needsKit } from './growth';
import { cheapest, costed, stepsTo } from './path';
import { boardOfState, companionAt, foesInSight, hazardous, heroAt, heroById, isFree, monsterAt, moveCost, onBoard, questOf, standable, touching, wayOut } from './queries';
import { heroSpeed } from './stats';
import { DX, DY, type GameEvent, type GameState, type HeroClass, type HeroState, type TrapState } from './types';
import { walk } from './walk';

/** Whether the company may set out together now. */
export const canTravel = (s: GameState): boolean => s.phase === 'heroes' && !s.collapse && !foesInSight(s);

const knownTraps = (s: GameState) => s.traps.filter((t) => t.found && !t.spent);

/** Known ground the company walks over on its way to `goal` (`bold`: over the traps it knows of too). */
function road(s: GameState, b: Board, goal: number, bold = false): (i: number) => boolean {
  const { exit } = questOf(s);
  const shut = new Set(bold ? [] : knownTraps(s).map((t) => t.y * b.w + t.x));
  if (exit) shut.add(exit[1] * b.w + exit[0]);
  shut.delete(goal);
  return (i) => s.explored[i] === 1 && standable(s, b, i) && !shut.has(i) && !hazardous(s, i);
}

/**
 * The way from hero h to tile `goal`, as tiles walked: onto it when it can be stood on, else to its
 * nearest side (a chest, an altar, a trader). Empty: they are there. Null: no known way.
 */
export function travelPath(s: GameState, h: HeroState, goal: number): number[] | null {
  const b = boardOfState(s);
  const x = goal % b.w;
  const y = (goal - x) / b.w;
  if (s.explored[goal] !== 1 || hazardous(s, goal) || knownTraps(s).some((t) => t.x === x && t.y === y)) return null;
  const from = h.y * b.w + h.x;
  if (from === goal) return [];
  const way = costed(b, s.doors, h.x, h.y, road(s, b, goal), (i) => moveCost(s, i));
  if (isFree(s, b, x, y) || (wayOut(s, h, goal) && !monsterAt(s, x, y))) return way.dist[goal] >= 0 ? stepsTo(way, goal) : null;
  let best = -1;
  for (let i = 0; i < way.dist.length; i++) {
    if (way.dist[i] < 0 || (best >= 0 && way.dist[i] >= way.dist[best])) continue;
    const tx = i % b.w;
    const ty = (i - tx) / b.w;
    if ((i === from || isFree(s, b, tx, ty)) && touching(s, b, tx, ty, x, y)) best = i;
  }
  return best < 0 ? null : stepsTo(way, best);
}

/** The found trap that shuts hero h's only known way to tile `goal` (or lies on it), or null: something else does. */
export function trapInWay(s: GameState, h: HeroState, goal: number): TrapState | null {
  const traps = knownTraps(s);
  if (!traps.length || s.explored[goal] !== 1 || travelPath(s, h, goal)) return null;
  const b = boardOfState(s);
  const way = costed(b, s.doors, h.x, h.y, road(s, b, goal, true), (i) => moveCost(s, i));
  const ends = [goal, ...[0, 1, 2, 3].map((d) => goal + DY[d] * b.w + DX[d]).filter((i) => touching(s, b, i % b.w, Math.floor(i / b.w), goal % b.w, Math.floor(goal / b.w)))];
  const end = ends.filter((i) => way.dist[i] > 0).sort((i, j) => way.dist[i] - way.dist[j])[0];
  if (end === undefined) return null;
  for (const i of stepsTo(way, end)) {
    const trap = traps.find((t) => t.y * b.w + t.x === i);
    if (trap) return trap;
  }
  return null;
}

/** Who can disarm a found trap: whoever needs no kit for it (the runesmith first), else who carries one (none: null). */
export function disarmer(s: GameState): HeroState | null {
  const up = s.heroes.filter((h) => onBoard(h) && h.downed === undefined);
  return up.find((h) => HEROES[h.cls].runecraft) ?? up.find((h) => !needsKit(h) || h.trapKits > 0) ?? null;
}

/** Why the company cannot travel to `goal` behind h (an i18n key), or null. */
function travelError(s: GameState, h: HeroState, goal: number): string | null {
  if (s.phase !== 'heroes' || !onBoard(h)) return 'err.cannotSelect';
  if (s.collapse) return 'err.noTravel';
  if (foesInSight(s)) return 'err.foesInSight';
  const path = travelPath(s, h, goal);
  return !path ? 'err.unreachable' : path.length ? null : 'err.noSteps';
}

/** Events that end a journey: something met, hurt, found or changed. */
const HALTS: ReadonlySet<GameEvent['t']> = new Set([
  'spotted', 'ambush', 'attack', 'damage', 'trap', 'found', 'down', 'death', 'lurk', 'spawn', 'message', 'echo', 'dungeon', 'room', 'offer', 'levelUp', 'web', 'stuck', 'vents',
  'crack', 'masonry', 'collapse', 'cracks', 'tumble', 'pickup', 'sidequest', 'warp', 'ail', 'won', 'lost',
]);
const halted = (ev: readonly GameEvent[]) => ev.some((e) => HALTS.has(e.t) && !(e.t === 'dungeon' && e.card === 'quiet'));

/** After a leg (its events, and the state it led to): whether the company walks on to `goal` by itself. */
export function travelGoesOn(events: readonly GameEvent[], s: GameState, who: HeroClass, goal: number): boolean {
  return !halted(events) && events.some((e) => e.t === 'phase' && e.phase === 'heroes') && travelError(s, heroById(s, who), goal) === null;
}

/** Gives a hero who has not rolled their pace for this leg. */
function setOut(ctx: Ctx, h: HeroState) {
  if (h.turn.rolled !== null) return;
  if (h.webbed === ctx.s.round) {
    stuckInWeb(ctx, h);
    return;
  }
  const pace = Math.max(1, heroSpeed(h) + TRAVEL.pace + h.turn.moveBonus);
  h.turn.rolled = pace;
  h.turn.moveLeft = pace;
  h.turn.moveBonus = 0;
}

/** As much of `path` as `steps` pay for, ending on a tile nobody holds. */
function within(s: GameState, b: Board, h: HeroState, path: number[], steps: number): number[] {
  let spent = 0;
  let n = 0;
  for (let k = 0; k < path.length; k++) {
    spent += moveCost(s, path[k]);
    if (spent > steps) break;
    const x = path[k] % b.w;
    const y = (path[k] - x) / b.w;
    const taken = heroAt(s, x, y);
    if (((!taken || taken === h) && !companionAt(s, x, y)) || wayOut(s, h, path[k])) n = k + 1;
  }
  return path.slice(0, n);
}

/** Hero h walks as near the leader as their steps allow. */
function follow(ctx: Ctx, h: HeroState, leader: HeroState, goal: number) {
  const { s, b } = ctx;
  if (h.turn.moveLeft <= 0) return;
  // (never onto the exit: only the leader goes there)
  const open = road(s, b, -1);
  const near = cheapest(b, s.doors, [leader.y * b.w + leader.x], open, (_to, from) => moveCost(s, from)).dist;
  const way = costed(b, s.doors, h.x, h.y, open, (i) => moveCost(s, i), h.turn.moveLeft);
  const here = h.y * b.w + h.x;
  let best = here;
  for (let i = 0; i < way.dist.length; i++) {
    if (way.dist[i] <= 0 || near[i] < 0 || i === goal) continue;
    if (near[best] >= 0 && (near[i] > near[best] || (near[i] === near[best] && (best === here || way.dist[i] >= way.dist[best])))) continue;
    if (isFree(s, b, i % b.w, Math.floor(i / b.w))) best = i;
  }
  if (best !== here) walk(ctx, h, stepsTo(way, best));
}

/**
 * One leg behind hero `who` to `goal`: 'arrived' (their turns are still theirs, less the steps),
 * 'halted' (something happened) or 'onward' (the round is spent and the goal still ahead).
 */
export function travelLeg(ctx: Ctx, who: HeroClass, goal: number): 'arrived' | 'halted' | 'onward' | { err: string } {
  const { s, b } = ctx;
  const leader = heroById(s, who);
  const err = travelError(s, leader, goal);
  if (err) return { err };
  const rest = s.heroes.filter((h) => h !== leader && onBoard(h) && !h.turn.done);
  const from = ctx.ev.length;
  if (!leader.turn.done) {
    if (s.active !== who) {
      s.active = who;
      ctx.ev.push({ t: 'select', hero: who });
    }
    ctx.ev.push({ t: 'travel', hero: who });
    for (const h of [leader, ...rest]) setOut(ctx, h);
    const slowest = Math.min(...rest.map((h) => h.turn.moveLeft + TRAVEL.lead), leader.turn.moveLeft);
    const path = within(s, b, leader, travelPath(s, leader, goal)!, slowest);
    if (path.length) walk(ctx, leader, path);
    for (const h of rest) {
      if (s.phase !== 'heroes' || !onBoard(leader) || halted(ctx.ev.slice(from)) || foesInSight(s)) return 'halted';
      follow(ctx, h, leader, goal);
    }
    if (s.phase !== 'heroes' || !onBoard(leader) || halted(ctx.ev.slice(from)) || foesInSight(s)) return 'halted';
    if (!travelPath(s, leader, goal)?.length) return 'arrived';
  }
  return 'onward';
}
