// What some traps do besides their damage (content/traps.ts has the numbers): the Deep Vaults' own.

import { TRAP } from '../content/traps';
import { cheb, dirBetween } from './board';
import { damageHero, strikeTiles } from './combat';
import type { Ctx } from './ctx';
import { eventful } from './foeWays';
import { lineOfSight, passable } from './los';
import { hazardous, isFree, onBoard, standable } from './queries';
import { int } from './rng';
import { nearestFree, spawnNear } from './spawn';
import { DX, DY, type HeroState, type TrapState, type TrapType } from './types';

/** Wakes every foe within `r` of (x, y); how many it woke. */
export function wakeNear(ctx: Ctx, x: number, y: number, r: number): string[] {
  const woke: string[] = [];
  for (const m of ctx.s.monsters) {
    if (!m.alive || m.aware || cheb(m.x, m.y, x, y) > r) continue;
    m.aware = true;
    m.lurking = false;
    woke.push(m.id);
  }
  return woke;
}

/** The tiles from (x, y) in direction d, (x, y) left out, up to `n`: a wall, a closed door or something solid ends it. */
export function lineFrom({ s, b }: Pick<Ctx, 's' | 'b'>, x: number, y: number, d: number, n: number): number[] {
  const out: number[] = [];
  while (out.length < n && passable(b, s.doors, x, y, d)) {
    x += DX[d];
    y += DY[d];
    const i = y * b.w + x;
    if (!standable(s, b, i)) break;
    out.push(i);
  }
  return out;
}

/** The longest of the four lines from (x, y) (north, east, south, west: the first of equals). */
export const longestLine = (ctx: Pick<Ctx, 's' | 'b'>, x: number, y: number, n: number): number[] =>
  [0, 1, 2, 3].map((d) => lineFrom(ctx, x, y, d, n)).reduce((a, c) => (c.length > a.length ? c : a));

/** Moves hero h to (x, y) without a step. */
export function shift(ctx: Ctx, h: HeroState, x: number, y: number, how: 'slide' | 'whirl' | 'pull' | 'climb') {
  h.x = x;
  h.y = y;
  ctx.ev.push({ t: 'shift', hero: h.id, x, y, how });
}

/** A tile where a hero may be put down: free, harmless, and nothing there a step would set off. */
export const calm = (ctx: Ctx, i: number, entering = false): boolean => {
  const x = i % ctx.b.w;
  const y = (i - x) / ctx.b.w;
  return isFree(ctx.s, ctx.b, x, y) && !hazardous(ctx.s, i) && !eventful(ctx, x, y, entering);
};

/** What the trap event tells besides its damage; `after` runs once it is told. */
interface Way {
  tell?: { tiles?: number[]; n?: number };
  after?: () => void;
}

/** What each trap does besides (absent: nothing). */
export const TRAP_WAYS: Partial<Record<TrapType, (ctx: Ctx, h: HeroState, trap: TrapState) => Way>> = {
  alarm: (ctx, _h, trap) => ({ tell: { n: wakeNear(ctx, trap.x, trap.y, TRAP.alarmRange).length } }),
  frost: (_ctx, h) => ({ after: () => void (h.turn.acted = true) }),
  // it strikes the hero where they stand, then rolls down the longest way open to it
  boulder: (ctx, _h, trap) => {
    const tiles = longestLine(ctx, trap.x, trap.y, TRAP.boulderRoll);
    return { tell: { tiles }, after: () => strikeTiles(ctx, tiles, 1) };
  },
  whirl: (ctx, h) => {
    const { s, b } = ctx;
    const here = b.region[h.y * b.w + h.x];
    const tiles = b.roomTiles.flatMap((list, room) => (room > 0 && room !== here ? list.filter((i) => s.explored[i] === 1 && calm(ctx, i)) : []));
    if (!tiles.length) return {};
    const i = tiles[int(s, tiles.length)];
    return { after: () => shift(ctx, h, i % b.w, Math.floor(i / b.w), 'whirl') };
  },
  drain: (ctx, h) => {
    const n = Math.min(TRAP.drainMana, h.mana);
    if (n <= 0) return { after: () => damageHero(ctx, h, TRAP.drainHurt, 'trap') };
    h.mana -= n;
    return { tell: { n } };
  },
  // the plate pulls whoever wears metal, the one who set it off held fast to it
  lodestone: (ctx, h, trap) => {
    const { s, b } = ctx;
    const drawn = s.heroes.filter((o) => o !== h && onBoard(o) && (o.equipment.body || o.equipment.shield) && cheb(o.x, o.y, trap.x, trap.y) <= TRAP.pull && dirBetween(o.x, o.y, trap.x, trap.y) < 0 && lineOfSight(b, s.doors, o.x, o.y, trap.x, trap.y));
    return {
      after: () => {
        for (const o of drawn) {
          const at = nearestFree(ctx, trap.x, trap.y, false, (i) => calm(ctx, i));
          if (at && cheb(at[0], at[1], trap.x, trap.y) < cheb(o.x, o.y, trap.x, trap.y)) shift(ctx, o, at[0], at[1], 'pull');
        }
        if (h.equipment.body || h.equipment.shield) h.turn.acted = true;
      },
    };
  },
  maw: (ctx, _h, trap) => ({ after: () => void spawnNear(ctx, 'skeleton', trap.x, trap.y, 'event') }),
  ash: (ctx, h) => ({
    after: () => {
      ctx.s.smoke.push({ x: h.x, y: h.y, r: TRAP.ashReach, until: ctx.s.round + TRAP.ashRounds });
      ctx.ev.push({ t: 'smoke', x: h.x, y: h.y, r: TRAP.ashReach });
    },
  }),
};
