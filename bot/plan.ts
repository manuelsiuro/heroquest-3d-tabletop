// The bot's way over the map: the cheapest path to a tile, what bars it, and the costs to every tile.

import { type Board, EDGE_OPEN, EDGE_WALL } from '../src/engine/board';
import { boardOfState, hazardous, moveCost, questOf, standable, terrainAt, terrainRule } from '../src/engine/queries';
import { type DoorState, DX, DY, type GameState, type HeroState } from '../src/engine/types';
import type { BotRun } from './run';
import { heldExit, heldWarden } from './sidequests';

/** What stepping on a hazard (embers, a vent about to erupt, masonry about to fall) weighs when planning. */
const HAZARD_COST = 6;
/** What a cracked tile (it falls at the next round start) weighs when planning. */
const CRACK_COST = 3;
/** What a found trap weighs: it may lie in the only way on. */
const TRAP_COST = 12;
/** What ground that ends the walk (brambles, a web) weighs: about a turn. */
const HOLD_COST = 6;
/** What wading weighs on top of its movement where rising water chills (a flood trigger with `chill`). */
const WADE_COST = 1;
/** What a tile of the last floor's warden's room weighs while it is left alone (`heldWarden`). */
const WARDEN_COST = 8;

/** Of `places`, the one `h` has the shortest way to (the first on a tie), with that way's length; none if none is reachable. */
export function nearestByPlan(s: GameState, h: HeroState, places: Iterable<readonly [number, number]>, gates = false): { at: [number, number]; len: number } | null {
  let best: { at: [number, number]; len: number } | null = null;
  for (const [x, y] of places) {
    const len = plan(s, h, x, y, gates).length;
    if (len && len < (best?.len ?? Infinity)) best = { at: [x, y], len };
  }
  return best;
}

/**
 * Planning path over the map: doors count as passable (they can be opened), figures ignored;
 * water and rubble cost 2, embers and marked vents are walked round when it is not too far.
 * A closed portcullis blocks the way unless `gates` (when looking for a lever to pull), and so do
 * the Deep Vaults' barred doors (locked without the hero's key, stuck, sealed: see `barred`).
 */
export function plan(s: GameState, h: HeroState, gx: number, gy: number, gates = false): number[] {
  const b = boardOfState(s);
  const start = h.y * b.w + h.x;
  const goal = gy * b.w + gx;
  const { prev } = search(s, h, start, goal, gates);
  if (prev[goal] === -2) return [];
  const out: number[] = [];
  for (let c = goal; c !== start; c = prev[c]) out.push(c);
  return out.reverse();
}

/**
 * What `plan` walks: the cheapest way from tile `start` (the planning cost of each tile, -1 where
 * it is out of reach, and the tile each came from), as far as `goal`, or everywhere when goal is -1.
 */
function search(s: GameState, h: HeroState, start: number, goal: number, gates: boolean): { cost: Int32Array; prev: Int32Array } {
  const b = boardOfState(s);
  const n = b.w * b.h;
  const prev = new Int32Array(n).fill(-2);
  const cost = new Int32Array(n).fill(-1);
  const found = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * b.w + t.x));
  // where the water rises and chills, wading costs a little more
  const chill = (questOf(s).triggers ?? []).some((tr) => tr.flood?.chill) ? WADE_COST : 0;
  // a delve floor's exit, while side quests are open, only when it is where the hero goes
  const held = heldExit(s);
  // the last floor's warden left alone: its room walked round
  const warden = heldWarden(s);
  const ward = warden ? b.region[warden.y * b.w + warden.x] : -1;
  prev[start] = -1;
  cost[start] = 0;
  const buckets: number[][] = [[start]];
  for (let k = 0; k < buckets.length && (goal < 0 || cost[goal] === -1 || k < cost[goal]); k++) {
    for (const cur of buckets[k] ?? []) {
      if (cost[cur] !== k) continue;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      for (let d = 0; d < 4; d++) {
        const e = b.edge[cur * 4 + d];
        if (e === EDGE_WALL) continue;
        if (e !== EDGE_OPEN) {
          const door = s.doors[e];
          if (door.secret && !door.found) continue;
          if (door.portcullis && !door.open && !gates) continue;
          if (!gates && barred(door, h)) continue;
        }
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (ni !== goal && (!standable(s, b, ni) || ni === held)) continue;
        const c =
          k + moveCost(s, ni) + (found.has(ni) ? TRAP_COST : 0) + (terrainRule(s, ni).stops ? HOLD_COST : 0) + (hazardous(s, ni) ? HAZARD_COST : 0) + (s.cracks.includes(ni) ? CRACK_COST : 0) + (chill && terrainAt(s, ni % b.w, Math.floor(ni / b.w)) === 'water' ? chill : 0) + (ward >= 0 && b.region[ni] === ward ? WARDEN_COST : 0);
        if (cost[ni] !== -1 && cost[ni] <= c) continue;
        cost[ni] = c;
        prev[ni] = cur;
        (buckets[c] ??= []).push(ni);
      }
    }
  }
  return { cost, prev };
}

export const hazardsOn = (s: GameState, path: number[]) => path.filter((i) => hazardous(s, i)).length;

/** The direction (0-3) from tile `from` to the neighbouring tile `to`. */
export const dirTo = (b: Board, from: number, to: number) => [0, 1, 2, 3].find((d) => from + DY[d] * b.w + DX[d] === to)!;

/** A closed door the hero cannot open by hand: locked (and not the hero's key), stuck, or rune-sealed. */
const barred = (d: DoorState, h: HeroState) => !d.open && (d.rune || d.stuck || (d.lock !== undefined && !h.keys?.includes(d.lock)));

/** A door's two tiles: its own and the one it opens onto. */
export const doorSides = (d: Pick<DoorState, 'x' | 'y' | 'd'>): Array<[number, number]> => [
  [d.x, d.y],
  [d.x + DX[d.d], d.y + DY[d.d]],
];

/** The first closed portcullis (or barred door) a path crosses (from the hero's tile), or undefined. */
export function gateOn(s: GameState, h: HeroState, p: number[]) {
  const b = boardOfState(s);
  let cur = h.y * b.w + h.x;
  for (const i of p) {
    const d = dirTo(b, cur, i);
    const e = b.edge[cur * 4 + d];
    if (e >= 0 && ((s.doors[e].portcullis && !s.doors[e].open) || barred(s.doors[e], h))) return s.doors[e];
    cur = i;
  }
  return undefined;
}

/** The planning costs from a side quest's place are kept this many rounds (while no door changes). */
const FLOOD_ROUNDS = 4;

/** The planning costs (`search`) from tile `at` to every tile, kept for a few rounds while no door changes. */
export function floodOf(run: BotRun, h: HeroState, at: number): Int32Array {
  const s = run.state;
  const doors = s.doors.map((d) => (d.open ? 1 : 0) + (d.found ? 2 : 0) + (barred(d, h) ? 4 : 0)).join('');
  const key = `${Math.floor(s.round / FLOOD_ROUNDS)}|${heldExit(s)}|${doors}`;
  if (run.floods?.key !== key) run.floods = { key, at: new Map() };
  let f = run.floods.at.get(at);
  if (!f) {
    f = search(s, h, at, -1, false).cost;
    run.floods.at.set(at, f);
  }
  return f;
}

/** The cost from tile `a` in a flood (a chest, a brazier: from the tile beside it), Infinity when out of reach. */
export function costFrom({ w, h }: Board, flood: Int32Array, a: number): number {
  if (flood[a] >= 0) return flood[a];
  let best = Infinity;
  for (let d = 0; d < 4; d++) {
    const x = (a % w) + DX[d];
    const y = Math.floor(a / w) + DY[d];
    if (x >= 0 && y >= 0 && x < w && y < h && flood[y * w + x] >= 0) best = Math.min(best, flood[y * w + x] + 1);
  }
  return best;
}
