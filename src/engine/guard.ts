// Guard: a hero who has nothing to strike watches the ground around them until their next turn. The
// first foe to step beside them is stopped there and struck once; one with a bow shoots the first to
// come into view and within range, which goes on. On a boss the stop is a hold like any other
// (hold.ts): it takes the move the boss prepares, or else its walk, and then nothing for a while. The
// stance is held to the tile it was taken on, so a fall, a throw, a drag or a leap ends it, and so
// does a web or a root: nothing has to remember to clear it.
// Each foe's step is met by one guard, so that two side by side stop two foes. A hero who Holds the
// Line goes on stopping whoever steps beside them once their blow is spent.

import { GUARD } from '../content/guard';
import type { Board } from './board';
import { heroBlow } from './combat';
import type { Ctx } from './ctx';
import { hasTalent } from './growth';
import { hold } from './hold';
import { lineOfSight } from './los';
import { canTakeAction, monsterVisible, onBoard, pinned, questOf, standable, steady, touching, visibleOf } from './queries';
import { heroAtk, heroRanged, heroReach } from './stats';
import type { GameState, HeroState, MonsterState } from './types';

/** Why the hero cannot stand guard now (an i18n key), or null. */
export const guardBlock = (s: GameState, h: HeroState): string | null => (questOf(s).peaceful ? 'err.cannotGuard' : canTakeAction(s, h) ? null : 'err.acted');

/** Whether the hero's weapon is for shooting: they guard with it, and stop nobody. */
export const guardShoots = (h: HeroState): boolean => heroRanged(h) > 0 && heroRanged(h) >= heroAtk(h);

const tileOf = (b: Board, o: { x: number; y: number }) => o.y * b.w + o.x;

/** The hero stands guard still, on the tile they took their stance on. */
export const onGuard = (s: GameState, b: Board, h: HeroState): boolean => h.guard?.at === tileOf(b, h) && onBoard(h) && !(h.webbed !== undefined && h.webbed > s.round);

/** Whether a foe on (x, y) is one hero h's guard answers. */
function watches(s: GameState, b: Board, h: HeroState, x: number, y: number, m?: MonsterState): boolean {
  const [dx, dy] = [Math.abs(x - h.x), Math.abs(y - h.y)];
  if (guardShoots(h)) {
    if (dx + dy > GUARD.range || dx + dy === 0 || !lineOfSight(b, s.doors, h.x, h.y, x, y)) return false;
    return m ? monsterVisible(s, visibleOf(s), { ...m, x, y }) : visibleOf(s)[y * b.w + x] === 1;
  }
  return touching(s, b, h.x, h.y, x, y) || (heroReach(h) && dx === 1 && dy === 1 && lineOfSight(b, s.doors, h.x, h.y, x, y));
}

/** The tiles hero h watches on guard, or would from where they stand. */
export function guardTiles(s: GameState, b: Board, h: HeroState): number[] {
  const r = guardShoots(h) ? GUARD.range : 1;
  const out: number[] = [];
  for (let y = Math.max(0, h.y - r); y <= Math.min(b.h - 1, h.y + r); y++)
    for (let x = Math.max(0, h.x - r); x <= Math.min(b.w - 1, h.x + r); x++) if (standable(s, b, y * b.w + x) && watches(s, b, h, x, y)) out.push(y * b.w + x);
  return out;
}

/** The hero stands guard: their action, and the end of their turn. */
export function standGuard(ctx: Ctx, h: HeroState) {
  h.turn.acted = true;
  h.guard = { at: tileOf(ctx.b, h) };
  ctx.ev.push({ t: 'guard', hero: h.id });
}

/** A foe's step meets a guard. */
export interface Meeting {
  by: HeroState;
  /** With a shot (or with a blow). */
  ranged: boolean;
  /** The hero strikes (one who Holds the Line stops others without a blow). */
  strikes: boolean;
  /** The foe's walk ends there. */
  stops: boolean;
}

/** The guard who answers foe m stepping from tile `from` to tile `to`, if any (`spent`: those a forecast has used already). */
export function meeting(s: GameState, b: Board, m: MonsterState, from: number, to: number, spent?: ReadonlySet<string>): Meeting | null {
  const [x, y, fx, fy] = [to % b.w, Math.floor(to / b.w), from % b.w, Math.floor(from / b.w)];
  // a tile with another foe on it is only passed over
  if (!s.heroes.some((h) => h.guard) || s.monsters.some((o) => o !== m && o.alive && o.x === x && o.y === y)) return null;
  for (const h of s.heroes) {
    if (!onGuard(s, b, h)) continue;
    const strikes = !h.guard!.struck && !spent?.has(h.id);
    if ((!strikes && !holdsOn(h)) || !watches(s, b, h, x, y, m) || watches(s, b, h, fx, fy, m)) continue;
    // (whoever steps out right beside an archer meets a blade)
    const ranged = guardShoots(h) && !touching(s, b, h.x, h.y, x, y);
    return { by: h, ranged, strikes, stops: !ranged && !(m.boss && (m.omen !== undefined || steady(s, m))) };
  }
  return null;
}

/** Holds the Line on guard: they stop every foe, not the first alone. */
export const holdsOn = (h: HeroState) => hasTalent(h, 'hold_the_line') && !guardShoots(h);

/** The guard's answer: the blow or the shot. What becomes of the foe's walk is the caller's to see. */
export function meet(ctx: Ctx, m: MonsterState, { by: h, ranged, strikes, stops }: Meeting) {
  if (holdsOn(h)) h.guard!.struck = true;
  else delete h.guard;
  ctx.ev.push({ t: 'guardMeets', hero: h.id, id: m.id, ...(ranged ? { ranged } : {}), ...(stops ? { stops } : {}) });
  // (before the blow: one that opens the boss's second act does not lose it its new move)
  if (m.boss && !ranged) hold(ctx, m);
  if (strikes) heroBlow(ctx, h, m, ranged);
}

/** Whether a foe just met can go on walking: it lives, nothing holds it, and it is where it was. */
export const walksOn = (ctx: Ctx, m: MonsterState, at: number): boolean => m.alive && !m.frozen && !pinned(ctx.s, m) && tileOf(ctx.b, m) === at;
