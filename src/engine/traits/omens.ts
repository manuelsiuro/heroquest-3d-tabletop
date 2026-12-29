// The moves a boss announces ahead (the `mark` of a signature, content/bosses.ts): the tiles each
// will fall on, whom it would catch as the board stands, and what makes the boss drop it. The
// board, the forecast, the bot and the move itself (traits/active.ts) all read the same tiles.

import { breaksAt, moveKey, moveOf } from '../../content/bosses';
import type { MarkKind, Signature } from '../../content/bestiary/traits';
import { type Board, cheb, EDGE_WALL, inside } from '../board';
import type { Ctx } from '../ctx';
import { lineOfSight } from '../los';
import { boardOfState, inSmoke, onBoard, standable, terrainRule, terrainOf } from '../queries';
import { DX, DY, type GameState, type HeroState, type MonsterState } from '../types';
import { did, mark } from './passive';

type At = { x: number; y: number };
export const gap = (a: At, b: At) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Whether foe m sees hero h within `range` tiles (smoke hides them). */
const sees = (s: GameState, b: Board, m: MonsterState, h: HeroState, range: number) => onBoard(h) && !inSmoke(s, h) && gap(m, h) <= range && lineOfSight(b, s.doors, m.x, m.y, h.x, h.y);

/** Heroes m can see within `range` tiles, nearest first. */
export function inReach(s: GameState, m: MonsterState, range: number): HeroState[] {
  const b = boardOfState(s);
  return s.heroes.filter((h) => sees(s, b, m, h, range)).sort((a, c) => gap(m, a) - gap(m, c));
}

/** Whether m has rested enough from its way `key` to use it again. */
export const ready = (s: GameState, m: MonsterState, key: string, every: number) => s.round - (did(m, key) ?? -99) >= every;

/** The heroes foe m's own move is aimed at now, or null while it rests or nobody is in reach. */
export function signatureTargets(s: GameState, m: MonsterState): HeroState[] | null {
  const sg = moveOf(m);
  if (!sg || m.omen || !ready(s, m, 'signature', sg.every)) return null;
  const seen = inReach(s, m, sg.range);
  if (!seen.length) return null;
  if (sg.aim === 'all') return seen;
  if (sg.aim === 'nearest') return [seen[0]];
  if (sg.aim === 'farthest') return [seen[seen.length - 1]];
  // the weakest; for a move that strikes a hero alone, one who stands alone if there is one
  const apart = sg.mark?.[0] === 'lone' ? seen.filter((h) => alone(s, m, h, sg.range)) : [];
  return [(apart.length ? apart : seen).slice().sort((a, c) => a.body - c.body)[0]];
}

/** Out in the open: no wall and nothing solid on any side of the tile. */
function open(b: Board, x: number, y: number): boolean {
  for (let d = 0; d < 4; d++) {
    if (b.edge[(y * b.w + x) * 4 + d] === EDGE_WALL) return false;
    const [nx, ny] = [x + DX[d], y + DY[d]];
    if (!inside(b, nx, ny) || b.solid[ny * b.w + nx]) return false;
  }
  return true;
}

/** Water, or the bank beside it. */
const wet = (s: GameState, b: Board, x: number, y: number) =>
  [[0, 0], ...DX.map((dx, d) => [dx, DY[d]])].some(([dx, dy]) => inside(b, x + dx, y + dy) && terrainOf(s, (y + dy) * b.w + x + dx) === 'water');

/** Whether (x, y) lies on the straight way from m through `to`, and past it. */
function inLine(m: At, to: At, x: number, y: number): boolean {
  const n = Math.max(Math.abs(to.x - m.x), Math.abs(to.y - m.y));
  const k = Math.max(Math.abs(x - m.x), Math.abs(y - m.y));
  return n > 0 && x === m.x + Math.round((k * (to.x - m.x)) / n) && y === m.y + Math.round((k * (to.y - m.y)) / n);
}

/** Whether (x, y) lies on the side of m that `to` stands on: the nearer of the four ways it may be told by. */
const sameSide = (m: At, to: At, x: number, y: number): boolean =>
  Math.abs(to.x - m.x) > Math.abs(to.y - m.y) ? Math.sign(x - m.x) === Math.sign(to.x - m.x) : Math.sign(y - m.y) === Math.sign(to.y - m.y);

/** The marks that go with the heroes: they name no tiles that harm. (`still` keeps those the heroes may stay on.) */
type Following = 'lone' | 'apart' | 'together' | 'still' | 'all';
const FOLLOWING: Record<Following, true> = { lone: true, apart: true, together: true, still: true, all: true };
export const follows = (kind: MarkKind): kind is Following => kind in FOLLOWING;

/** Whether a mark takes in the tile (x, y), which foe m sees within the move's range (`aimed`: the heroes it is aimed at). */
const IN_MARK: Record<Exclude<MarkKind, 'under' | Following>, (s: GameState, b: Board, m: At, aimed: At[], x: number, y: number, n: number) => boolean> = {
  round: (_s, _b, m, _aimed, x, y, n) => cheb(x, y, m.x, m.y) <= n,
  far: (_s, _b, m, _aimed, x, y, n) => cheb(x, y, m.x, m.y) > n,
  line: (_s, _b, m, aimed, x, y) => aimed.some((h) => inLine(m, h, x, y)),
  cross: (_s, _b, m, _aimed, x, y) => x === m.x || y === m.y,
  sight: () => true,
  open: (_s, b, _m, _aimed, x, y) => open(b, x, y),
  walls: (_s, b, _m, _aimed, x, y) => !open(b, x, y),
  water: (s, b, _m, _aimed, x, y) => wet(s, b, x, y),
  waves: (_s, _b, m, _aimed, x, y) => cheb(x, y, m.x, m.y) % 2 === 0,
  star: (_s, _b, m, _aimed, x, y) => x === m.x || y === m.y || Math.abs(x - m.x) === Math.abs(y - m.y),
  beam: (_s, _b, _m, aimed, _x, y) => aimed.some((h) => h.y === y),
  side: (_s, _b, m, aimed, x, y) => sameSide(m, aimed[0], x, y),
};

/** The tiles a move of foe m's falls on, aimed at `aimed`; none for one that follows the heroes. */
function markTiles(s: GameState, m: MonsterState, sg: Signature, aimed: HeroState[]): number[] {
  const [kind, n = 0] = sg.mark! as [MarkKind, number?];
  const b = boardOfState(s);
  if (kind === 'still') return s.heroes.filter(onBoard).map((h) => h.y * b.w + h.x);
  if (follows(kind)) return [];
  const seen = (from: At, x: number, y: number) => lineOfSight(b, s.doors, from.x, from.y, x, y);
  const out: number[] = [];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const i = y * b.w + x;
      if (!standable(s, b, i) || (x === m.x && y === m.y)) continue;
      const taken = kind === 'under' ? aimed.some((h) => cheb(x, y, h.x, h.y) <= n && seen(h, x, y)) : gap({ x, y }, m) <= sg.range && IN_MARK[kind](s, b, m, aimed, x, y, n) && seen(m, x, y);
      if (taken) out.push(i);
    }
  return out;
}

/** Whether nobody stands beside hero h. */
const friendless = (s: GameState, b: Board, h: HeroState): boolean => !s.heroes.some((o) => o !== h && onBoard(o) && cheb(o.x, o.y, h.x, h.y) <= 1 && lineOfSight(b, s.doors, o.x, o.y, h.x, h.y));

/** Whether nobody stands beside hero h, whom foe m still sees within the move's range. */
function alone(s: GameState, m: MonsterState, h: HeroState, range: number): boolean {
  const b = boardOfState(s);
  return sees(s, b, m, h, range) && friendless(s, b, h);
}

/** The heroes the move foe m prepares would catch, were it to fall now. */
export function omenHeroes(s: GameState, m: MonsterState): HeroState[] {
  const o = m.omen;
  const sg = o && moveOf(m);
  if (!sg?.mark) return [];
  const [kind] = sg.mark;
  if (kind === 'all') return s.heroes.filter(onBoard);
  if (kind === 'lone') return s.heroes.filter((h) => h.id === o!.hero && alone(s, m, h, sg.range));
  const b = boardOfState(s);
  const on = (h: HeroState) => o!.tiles.includes(h.y * b.w + h.x);
  if (follows(kind)) return s.heroes.filter((h) => sees(s, b, m, h, sg.range) && (kind === 'still' ? !on(h) : friendless(s, b, h) === (kind === 'apart')));
  return s.heroes.filter((h) => onBoard(h) && on(h));
}

/** The tiles the move foe m prepares falls on, as the board stands: a move that follows the heroes marks their own. */
export function omenTiles(s: GameState, m: MonsterState): number[] {
  if (!m.omen) return [];
  const { w } = boardOfState(s);
  const kind = moveOf(m)?.mark?.[0];
  return kind && !follows(kind) ? m.omen.tiles : omenHeroes(s, m).map((h) => h.y * w + h.x);
}

/** The tiles a hero may stay on, for a move that falls on whoever left them. */
export const omenHavens = (m: MonsterState): number[] => (m.omen && moveOf(m)?.mark?.[0] === 'still' ? m.omen.tiles : []);

/** The foes with a move announced, soonest first. */
export const omens = (s: GameState): MonsterState[] => s.monsters.filter((m) => m.alive && m.omen).sort((a, c) => a.omen!.due - c.omen!.due);

/** A boss announces its move, if it is ready and would catch somebody where they stand (one that opens an act: in any case). */
export function plotOmen(ctx: Ctx, m: MonsterState, opening = false) {
  const { s, b } = ctx;
  const sg = moveOf(m);
  if (!m.alive || !sg?.mark || (s.phase !== 'enemies' && s.phase !== 'heroes')) return;
  const aimed = signatureTargets(s, m);
  if (!aimed) return;
  const [kind] = sg.mark;
  const tiles = markTiles(s, m, sg, aimed);
  if (!follows(kind) && (opening ? !tiles.length : !s.heroes.some((h) => onBoard(h) && tiles.includes(h.y * b.w + h.x)))) return;
  if ((kind === 'apart' || kind === 'together') && !opening && !aimed.some((h) => friendless(s, b, h) === (kind === 'apart'))) return;
  mark(m, 'signature', s.round);
  m.omen = { due: s.round + (sg.wait ?? 1), tiles, left: breaksAt(sg, m.maxBody), ...(kind === 'lone' ? { hero: aimed[0].id } : {}) };
  ctx.ev.push({ t: 'omen', id: m.id, stage: 'begin', move: moveKey(m)! });
}

/** The foe drops the move it prepares. */
export function breakOmen(ctx: Ctx, m: MonsterState, held = false) {
  delete m.omen;
  ctx.ev.push({ t: 'omen', id: m.id, stage: 'broken', ...(held ? { held } : {}) });
}

/** A wound of `amount` counts towards breaking the move the foe prepares. */
export function woundOmen(ctx: Ctx, m: MonsterState, amount: number) {
  if (!m.omen) return;
  m.omen.left -= amount;
  if (m.omen.left <= 0) breakOmen(ctx, m);
}

/** Bare ground a move may change: never the exit, a doorway, or a tile already changed. */
export function bareTiles(ctx: Ctx, tiles: number[]): number[] {
  const { s, b, q } = ctx;
  return tiles.filter((i) => !s.terrain[i] && !terrainRule(s, i).pit && standable(s, b, i) && !(q.exit && q.exit[1] * b.w + q.exit[0] === i) && [0, 1, 2, 3].every((d) => b.edge[i * 4 + d] < 0));
}
