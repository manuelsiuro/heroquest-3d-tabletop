// A scripted party that plays quests through the real rules, used to prove
// every quest can be won and to measure the difficulty curve.

import { TRADERS, tradeOf } from '../src/content/traders';
import { offerCost } from '../src/engine/market';
import { tradersNear } from '../src/engine/trade';
import { bestWear, offerGain, useless, worthIt } from './botCamp';
import kits from './kits.json';
import { BELT_NUMBERS } from '../src/content/items';
import { SPELLS } from '../src/content/spells';
import { SIDEQUEST } from '../src/content/sidequests';
import { questById } from '../src/content/quests';
import { EDGE_OPEN, EDGE_WALL } from '../src/engine/board';
import { lineOfSight } from '../src/engine/los';
import { step } from '../src/engine/reducer';
import {
  activeHero,
  adjacentDoors,
  atDoor,
  attackTargets,
  bashTargets,
  barrelBlast,
  beltTargets,
  boardOfState,
  brazierIndex,
  canDrink,
  canUseSkill,
  canSearchTraps,
  canSearchTreasure,
  canUse,
  companionAt,
  chandelierVictims,
  dreadLevel,
  flaskVictims,
  foesNear,
  glareVictims,
  hazardous,
  heroAt,
  holyWaterTargets,
  interactables,
  meleeTargets,
  monsterAt,
  monsterVisible,
  moveCost,
  leverOf,
  onBoard,
  pieceById,
  pieceTargets,
  poulticeAllies,
  questOf,
  reachable,
  standable,
  switchOf,
  terrainAt,
  visibleOf,
} from '../src/engine/queries';
import { heroAtk } from '../src/engine/stats';
import { MONSTERS } from '../src/content/monsters';
import type { BlessingId } from '../src/content/blessings';
import { roundsLeft } from '../src/engine/downed';
import { skillTargets } from '../src/engine/skills';
import { canCast, heroSpells, spellTargets } from '../src/engine/spells';
import { canUseFind, findTargets, useRule } from '../src/engine/finds/targets';
import { createGame } from '../src/engine/state';
import { gainOptions, pendingPicks, statPicks } from '../src/engine/growth';
import type { Board } from '../src/engine/board';
import { Action, DoorState, DX, DY, Gain, GameEvent, GameState, GROWTH_STATS, GrowthStat, HeroClass, HeroState, MonsterState, PartyHero, QuestDef, SidequestDef, SidequestState } from '../src/engine/types';

/** The direction (0-3) from tile `from` to the neighbouring tile `to`. */
const dirTo = (b: Board, from: number, to: number) => [0, 1, 2, 3].find((d) => from + DY[d] * b.w + DX[d] === to)!;

export interface BotRun {
  /** The finds carried and not worn when the company last dressed: nothing to try on until they change. */
  bags?: string;
  /** Tiles a blocked hero needs: whoever stands there steps aside. */
  wanted?: ReadonlySet<number>;
  /** Traders visited, by hero. */
  met?: Set<string>;
  state: GameState;
  events: GameEvent[];
  actions: Action[];
  /** A delve floor's tide rose high: only side quests cheap on the way (TIDE_DETOUR) until it falls back a level. */
  tideHigh?: boolean;
  /** Planning costs from side quests' places (`floodOf`), while `key` (the doors, the round) holds. */
  floods?: { key: string; at: Map<number, Int32Array> };
  /** The hero goes for a foe in sight, not for the quest's goal. */
  hunting?: boolean;
  /** The side quests the party set out for (`Task` keys), and the place each hero walks to (a tile). */
  route?: { tasks: Set<string>; goal: Map<string, number> };
}

function act(run: BotRun, a: Action): boolean {
  const r = step(run.state, a);
  if (r.error) return false;
  run.state = r.state;
  run.events.push(...r.events);
  run.actions.push(a);
  return true;
}

/** What stepping on a hazard (embers, a vent about to erupt, masonry about to fall) weighs when planning. */
const HAZARD_COST = 6;
/** What a cracked tile (it falls at the next round start) weighs when planning. */
const CRACK_COST = 3;
/** What a found trap weighs: it may lie in the only way on. */
const TRAP_COST = 12;
/** What wading weighs on top of its movement where rising water chills (a flood trigger with `chill`). */
const WADE_COST = 1;
/** What a tile of the last floor's warden's room weighs while it is left alone (`heldWarden`). */
const WARDEN_COST = 8;

/** Of `places`, the one `h` has the shortest way to (the first on a tie), with that way's length; none if none is reachable. */
function nearestByPlan(s: GameState, h: HeroState, places: Iterable<readonly [number, number]>, gates = false): { at: [number, number]; len: number } | null {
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
function plan(s: GameState, h: HeroState, gx: number, gy: number, gates = false): number[] {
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
          k + moveCost(s, ni) + (found.has(ni) ? TRAP_COST : 0) + (hazardous(s, ni) ? HAZARD_COST : 0) + (s.cracks.includes(ni) ? CRACK_COST : 0) + (chill && terrainAt(s, ni % b.w, Math.floor(ni / b.w)) === 'water' ? chill : 0) + (ward >= 0 && b.region[ni] === ward ? WARDEN_COST : 0);
        if (cost[ni] !== -1 && cost[ni] <= c) continue;
        cost[ni] = c;
        prev[ni] = cur;
        (buckets[c] ??= []).push(ni);
      }
    }
  }
  return { cost, prev };
}

const hazardsOn = (s: GameState, path: number[]) => path.filter((i) => hazardous(s, i)).length;

// ---------------------------------------------------------------- the Deep Vaults' side quests

/** The party goes after side quests anywhere only while it has this share of its Body left (the fallen's lost)... */
const SIDE_HURT = 0.5;
/**
 * ...and the Ash Tide has not reached this level (engine/tide.ts); else only those cheap on the way
 * (TIDE_DETOUR) until it falls back below the level under it (it rises a little every round:
 * without the margin the party would turn back and forth between the side quest and the stair).
 */
const SIDE_TIDE = 3;
/** A champion is hunted only while the party has this share of its Body left. */
const CHAMPION_FIT = 0.75;
/** A hero with this share of their Body or less goes after none themselves: they stay with a fitter ally. */
const SIDE_WEAK = 1 / 3;
/** The party hurt: a side quest is still taken when it adds this many steps or less to the way to the main goal. */
const SIDE_DETOUR = 24;
/** The party fit but the tide high: a side quest is still taken when it adds this many steps or less. */
const TIDE_DETOUR = 80;
/** A vault's braziers push the tide back when lit: their detour may be this much longer. */
const BRAZIER_SHARE = 1.5;
/** The vault's chest, once its braziers are lit (the side quest done), is worth this share of a side quest's detour. */
const VAULT_SHARE = 0.5;
/** A side quest the party set out for stays on its route while its detour is within this share of what it may add. */
const ROUTE_STAY = 1.5;
/** A hero keeps walking to the place they set out for unless another order of the route is this many steps shorter. */
const ROUTE_KEEP = 12;
/** The planning costs from a side quest's place are kept this many rounds (while no door changes). */
const FLOOD_ROUNDS = 4;

/** The floor's open side quests, each with its definition (none on a written quest). */
function openSidequests(s: GameState): Array<[SidequestState, SidequestDef]> {
  const defs = questOf(s).sidequests ?? [];
  const out: Array<[SidequestState, SidequestDef]> = [];
  for (const st of s.sidequests ?? []) {
    const def = defs.find((d) => d.id === st.id);
    if (st.status === 'open' && def) out.push([st, def]);
  }
  return out;
}

/** The vault a braziers side quest opened, its chest not looted yet (a treasure still to fetch). */
function vaultChest(s: GameState) {
  for (const def of questOf(s).sidequests ?? []) {
    if (def.kind !== 'braziers' || !s.doors.find((d) => d.id === def.vault)?.open) continue;
    const c = s.chests.find((cc) => cc.x === def.x && cc.y === def.y && !cc.opened);
    if (c) return c;
  }
  return undefined;
}

/**
 * The exit tile (its index) the bot must not step on while a side quest is still open on a floor
 * left by its exit (stepping there leaves the floor at once and fails them), or -1: always -1 on a
 * written quest, which has none.
 */
function heldExit(s: GameState): number {
  const q = questOf(s);
  if (!s.sidequests || q.objective.kind !== 'escape' || !q.exit) return -1;
  if (!openSidequests(s).length && !vaultChest(s)) return -1;
  return q.exit[1] * boardOfState(s).w + q.exit[0];
}

/** The party is fit for side quests: `share` of its Body left (a fallen hero's counts as lost). */
function sideFit(s: GameState, share = SIDE_HURT): boolean {
  const company = s.heroes.filter((x) => !x.escaped);
  const body = company.reduce((n, x) => n + (onBoard(x) ? x.body : 0), 0);
  const max = company.reduce((n, x) => n + x.maxBody, 0);
  return body > 0 && body >= max * share;
}

/** Whether the tide is (still) too high for side quests, given what it was. */
function tideHighNow(s: GameState, was: boolean): boolean {
  const level = dreadLevel(s);
  return level >= SIDE_TIDE || (was && level >= SIDE_TIDE - 1);
}

/** A hero too hurt to go after a side quest themselves. */
const weak = (h: HeroState) => h.body <= 2 || h.body <= h.maxBody * SIDE_WEAK;

/** The secret door shutting the room of tile (x, y) and the tile outside it, where a search finds it. */
function secretInto(s: GameState, x: number, y: number): [number, number] | null {
  const b = boardOfState(s);
  const room = b.region[y * b.w + x];
  for (const d of s.doors) {
    if (!d.secret || d.found || d.rune) continue;
    const ox = d.x + DX[d.d];
    const oy = d.y + DY[d.d];
    if (b.region[d.y * b.w + d.x] === room) return [ox, oy];
    if (b.region[oy * b.w + ox] === room) return [d.x, d.y];
  }
  return null;
}

/** Free tiles next to the prisoner's stair (not the stair itself): leading the prisoner there leaves them safe. */
function stairRing(s: GameState, h: HeroState): Array<[number, number]> {
  const q = questOf(s);
  const [sx, sy] = q.exit ?? q.start[0];
  const b = boardOfState(s);
  const out: Array<[number, number]> = [];
  for (let dy = -SIDEQUEST.stairReach; dy <= SIDEQUEST.stairReach; dy++) {
    for (let dx = -SIDEQUEST.stairReach; dx <= SIDEQUEST.stairReach; dx++) {
      const x = sx + dx;
      const y = sy + dy;
      if ((!dx && !dy) || (x === h.x && y === h.y) || x < 0 || y < 0 || x >= b.w || y >= b.h) continue;
      if (standable(s, b, y * b.w + x) && !heroAt(s, x, y) && !monsterAt(s, x, y) && !companionAt(s, x, y)) out.push([x, y]);
    }
  }
  return out;
}

/** A place on a side quest's route: walked to at tile `at`, left from tile `out` (the last floor's captive is led from their cell to the stair the company came by). */
interface Stop {
  id: number;
  at: number;
  out: number;
  /** Only once every other stop is done (the prisoner, then led straight to the stair down). */
  last?: boolean;
}

/** An open side quest's stops, and how many steps it may add to the way to the main goal. */
interface Task {
  /** The side quest's id, or `vault` for the chest of a vault whose braziers are lit. */
  key: string;
  stops: Stop[];
  budget: number;
}

/** The planning costs (`search`) from tile `at` to every tile, kept for a few rounds while no door changes. */
function floodOf(run: BotRun, h: HeroState, at: number): Int32Array {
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

/**
 * The cheapest order found for `stops` from tile `from` (a `last` stop kept last), and
 * on to the main goal (`home`: the steps left from a tile): its cost and its first stop. Each
 * possible first stop, then the nearest next one each time.
 */
function tour(stops: Stop[], from: number, d: (a: number, to: number) => number, home: (a: number) => number, keep = -1): { cost: number; first?: Stop } {
  if (!stops.length) return { cost: home(from) };
  const ok = (st: Stop, used: Set<number>) => !st.last || used.size === stops.length - 1;
  let best: { cost: number; first?: Stop } = { cost: Infinity };
  // the stop walked to before (tile `keep`) first: kept unless another order is clearly shorter
  const kept = stops.find((st) => st.at === keep);
  let keptCost = Infinity;
  for (const f of kept ? [kept, ...stops.filter((st) => st !== kept)] : stops) {
    if (!ok(f, new Set())) continue;
    const used = new Set([f.id]);
    let cost = d(from, f.at) + (f.out !== f.at ? d(f.at, f.out) : 0);
    let cur = f.out;
    while (used.size < stops.length && cost < best.cost) {
      let next: Stop | undefined;
      let step = Infinity;
      for (const st of stops) {
        if (used.has(st.id) || !ok(st, used)) continue;
        const dd = d(cur, st.at);
        if (dd < step) {
          step = dd;
          next = st;
        }
      }
      if (!next) {
        cost = Infinity;
        break;
      }
      cost += step + (next.out !== next.at ? d(next.at, next.out) : 0);
      used.add(next.id);
      cur = next.out;
    }
    cost += home(cur);
    if (f === kept) keptCost = cost;
    if (cost < best.cost) best = { cost, first: f };
  }
  return kept && keptCost <= best.cost + ROUTE_KEEP ? { cost: best.cost, first: kept } : best;
}

/** Where the floor's main goal is (a tile), or -1: the stair down, or the last floor's warden. */
function mainTile(s: GameState): number {
  const q = questOf(s);
  const w = boardOfState(s).w;
  if (q.objective.kind === 'escape' && q.exit) return q.exit[1] * w + q.exit[0];
  if (q.objective.kind === 'slay') {
    const target = q.objective.target;
    const m = s.monsters.find((mm) => mm.id === target && mm.alive);
    if (m) return m.y * w + m.x;
  }
  return -1;
}

/**
 * The last floor's warden, while it is left alone: side quests still to do (a relic carried only
 * waits for the end) and the company fit. Slain, it ends the floor, failing them; its room is
 * walked round (`search`: seen, it wakes and hunts the company).
 */
function heldWarden(s: GameState): MonsterState | undefined {
  const o = questOf(s).objective;
  if (!s.sidequests || o.kind !== 'slay' || s.collapse || !sideFit(s)) return undefined;
  const todo = openSidequests(s).some(([, d]) => d.kind !== 'relic' || !s.heroes.some((x) => onBoard(x) && x.relic === d.relic));
  return todo ? s.monsters.find((m) => m.id === o.target && m.alive) : undefined;
}

/** A hero carrying an open side quest's relic on the last floor: kept out of the warden's reach once it hunts (slain, they drop it). */
function relicKept(s: GameState, h: HeroState): boolean {
  const o = questOf(s).objective;
  if (!s.sidequests || o.kind !== 'slay' || !h.relic || !openSidequests(s).some(([, d]) => d.relic === h.relic)) return false;
  return Boolean(s.monsters.find((m) => m.id === o.target && m.alive && m.aware)) && s.heroes.some((x) => x !== h && onBoard(x) && !weak(x));
}

/**
 * Where hero h goes for the floor's side quests, or null (the main goal then). The open side
 * quests' places: the prisoner (to free them, last, as they are then led straight to the stair);
 * the relic's chest (or the secret door shutting its room, to search for it), or where it was
 * dropped; every brazier of a vault still to light, then the vault's chest; the champion, while the
 * party is in good shape. They are planned as one route on to the main goal (`tour`); with the
 * party fit and the tide low every one is taken; with the tide high only those adding TIDE_DETOUR
 * steps or less, the party hurt SIDE_DETOUR (a vault's braziers a little more). One behind barred
 * doors only when nothing is reachable (the doors' own logic then opens the way). The prisoner's
 * leader takes them straight to the stair. A hero with nothing of their own to do (or too hurt)
 * stays with the prisoner's leader, fit or not, so the prisoner reaches the stair first; one too
 * hurt otherwise stays with a fitter ally.
 */
function sideGoal(run: BotRun, h: HeroState): [number, number] | null {
  const s = run.state;
  if (!s.sidequests || s.collapse) return null;
  const open = openSidequests(s);
  const vault = vaultChest(s);
  if (!open.length && !vault) return null;
  const q = questOf(s);
  const b = boardOfState(s);
  const hurt = !sideFit(s);
  // how many steps a side quest may add to the way (fit and the tide low: any)
  const budget = hurt ? SIDE_DETOUR : run.tideHigh ? TIDE_DETOUR : Infinity;
  const c = s.companion;
  const rescue = open.some(([, d]) => d.kind === 'rescue') && c && !c.escaped ? c : undefined;
  // the prisoner led by somebody else: with them (never first on the stair, which would leave the prisoner behind)
  const led = rescue?.freed && rescue.leader !== h.id ? s.heroes.find((x) => x.id === rescue.leader && onBoard(x)) : undefined;
  const escort = led ? escortGoal(s, h, led) : null;
  // too hurt: with the nearest fitter ally (rather than off to the stair, which would end the floor)
  if (weak(h)) {
    const near = s.heroes.filter((x) => onBoard(x) && x !== h && !weak(x)).sort((a, c) => Math.abs(a.x - h.x) + Math.abs(a.y - h.y) - Math.abs(c.x - h.x) - Math.abs(c.y - h.y))[0];
    return escort ?? (!hurt && near ? [near.x, near.y] : null);
  }
  // leading the prisoner: straight to the stair (the last floor's: the one the company came by, which anyone may tread)
  if (rescue?.freed && rescue.leader === h.id) {
    if (!q.exit) return q.start[0];
    // a floor left by its stair: to a tile next to it (stepping on it would leave the floor, failing the other side quests)
    return nearestByPlan(s, h, stairRing(s, h))?.at ?? q.exit;
  }
  const tile = (x: number, y: number) => y * b.w + x;
  const here = tile(h.x, h.y);
  let next = 0;
  const stop = (at: number, more: Partial<Stop> = {}): Stop => ({ id: next++, at, out: at, ...more });
  const tasks: Task[] = [];
  for (const [, def] of open) {
    if (def.kind === 'rescue' && rescue && (!rescue.freed || rescue.leader === null)) {
      const at = tile(rescue.x, rescue.y);
      // freed last on a floor left by its stair (led there with the company); the last floor's to the stair up and back
      tasks.push({ key: def.id, stops: [q.exit ? stop(at, { last: true }) : stop(at, { out: tile(...q.start[0]) })], budget });
    }
    if (def.kind === 'relic' && !s.heroes.some((x) => onBoard(x) && x.relic === def.relic)) {
      const drop = s.dropped.find((d) => d.relic === def.relic);
      const chest = s.chests.find((cc) => cc.relic === def.relic && !cc.opened);
      if (drop) tasks.push({ key: def.id, stops: [stop(tile(drop.x, drop.y))], budget });
      else if (chest) {
        const search = secretInto(s, chest.x, chest.y);
        // there already: it stays, to search (tryAction)
        if (search && search[0] === h.x && search[1] === h.y) return search;
        tasks.push({ key: def.id, stops: [stop(tile(...(search ?? [chest.x, chest.y])))], budget });
      }
    }
    if (def.kind === 'braziers') {
      const stops = (def.braziers ?? []).filter((id) => !s.kindled.includes(id)).map((id) => q.furniture[Number(id.slice(1))]);
      if (stops.length) tasks.push({ key: def.id, stops: stops.map((f) => stop(tile(f.x, f.y))), budget: budget * BRAZIER_SHARE });
    }
    if (def.kind === 'champion' && sideFit(s, CHAMPION_FIT)) {
      const m = s.monsters.find((mm) => mm.id === def.target && mm.alive);
      if (m) tasks.push({ key: def.id, stops: [stop(tile(m.x, m.y))], budget });
    }
  }
  if (vault) tasks.push({ key: 'vault', stops: [stop(tile(vault.x, vault.y))], budget: budget * VAULT_SHARE });
  // the stops on the hero's own tile are done (or being done)
  for (const t of tasks) t.stops = t.stops.filter((st) => st.at !== here);
  // the cost from tile a in flood f (a brazier, a chest: from the tile beside it), Infinity when out of reach
  const read = (f: Int32Array, a: number) => {
    if (f[a] >= 0) return f[a];
    let best = Infinity;
    for (let k = 0; k < 4; k++) {
      const x = (a % b.w) + DX[k];
      const y = Math.floor(a / b.w) + DY[k];
      if (x >= 0 && y >= 0 && x < b.w && y < b.h && f[y * b.w + x] >= 0) best = Math.min(best, f[y * b.w + x] + 1);
    }
    return best;
  };
  const main = mainTile(s);
  const toMain = main >= 0 ? floodOf(run, h, main) : undefined;
  const home = (a: number) => (toMain && toMain[here] >= 0 ? read(toMain, a) : 0);
  const d = (a: number, to: number) => read(floodOf(run, h, to), a);
  const cost = (ts: Task[]) => tour(ts.flatMap((t) => t.stops), here, d, home);
  // those the hero can walk to now; the ones adding more than they are worth left out, the worst first
  // (one the party set out for may add a little more: it does not turn back and forth)
  const route = (run.route ??= { tasks: new Set(), goal: new Map() });
  let chosen = tasks.filter((t) => t.stops.length && cost([t]).cost < Infinity);
  while (budget < Infinity && chosen.length) {
    const full = cost(chosen).cost;
    let worst = -1;
    let excess = 0;
    chosen.forEach((t, i) => {
      const e = full - cost(chosen.filter((o) => o !== t)).cost - t.budget * (route.tasks.has(t.key) ? ROUTE_STAY : 1);
      if (e > excess) {
        excess = e;
        worst = i;
      }
    });
    if (worst < 0) break;
    chosen = chosen.filter((_, i) => i !== worst);
  }
  route.tasks = new Set(chosen.map((t) => t.key));
  const first = tour(chosen.flatMap((t) => t.stops), here, d, home, route.goal.get(h.id) ?? -1).first;
  if (first) {
    route.goal.set(h.id, first.at);
    return [first.at % b.w, Math.floor(first.at / b.w)];
  }
  // nothing reachable: the nearest place behind barred doors (the party fit, the tide low)
  if (budget === Infinity) {
    const near = nearestByPlan(
      s,
      h,
      tasks.flatMap((t) => t.stops).map((st): [number, number] => [st.at % b.w, Math.floor(st.at / b.w)]),
      true,
    );
    if (near) return near.at;
  }
  return escort;
}

/**
 * Where a hero escorting the prisoner's leader goes: to the leader, or, the leader's way to the
 * stair shut by a door only a hand may open (a lock, a stuck door), to its far side (so they open it
 * with its key, or the door's own logic has them break it down: the leader may be the weaker arm,
 * waiting for them).
 */
/** A door's two tiles: its own and the one it opens onto. */
const doorSides = (d: Pick<DoorState, 'x' | 'y' | 'd'>): Array<[number, number]> => [
  [d.x, d.y],
  [d.x + DX[d.d], d.y + DY[d.d]],
];

function escortGoal(s: GameState, h: HeroState, led: HeroState): [number, number] {
  const q = questOf(s);
  const [ex, ey] = q.exit ?? q.start[0];
  if (plan(s, led, ex, ey).length) return [led.x, led.y];
  const bar = gateOn(s, led, plan(s, led, ex, ey, true));
  // a portcullis whose lever the leader cannot reach: somebody else goes and pulls it
  const lever = bar?.portcullis ? leverOf(s, bar.id) : undefined;
  if (lever && !plan(s, led, lever.x, lever.y).length) return [lever.x, lever.y];
  if (!bar || bar.portcullis || bar.rune) return [led.x, led.y];
  const sides = doorSides(bar);
  // the side the leader cannot reach (an escort with the key walks there, opening it on the way)
  const far = sides.find(([x, y]) => !plan(s, led, x, y).length);
  return far && !(far[0] === h.x && far[1] === h.y) ? far : [led.x, led.y];
}

/** A hero standing where a search finds the secret door shutting the relic's room: searches. True when it did. */
function searchForRelic(run: BotRun, h: HeroState): boolean {
  const s = run.state;
  if (!s.sidequests || canSearchTraps(s, h)) return false;
  for (const [, def] of openSidequests(s)) {
    if (def.kind !== 'relic') continue;
    const chest = s.chests.find((cc) => cc.relic === def.relic && !cc.opened);
    const spot = chest && secretInto(s, chest.x, chest.y);
    if (spot && spot[0] === h.x && spot[1] === h.y && act(run, { a: 'searchTraps' })) return true;
  }
  return false;
}

/** Where the hero walks: a foe near by, a side quest, a chest or a trader on the way, else the quest's goal. */
function goalFor(run: BotRun, h: HeroState): [number, number] | null {
  const main = mainGoal(run, h);
  return main && !run.hunting ? (errand(run, h, main) ?? main) : main;
}

function mainGoal(run: BotRun, h: HeroState): [number, number] | null {
  const s = run.state;
  run.hunting = false;
  const vis = visibleOf(s);
  const q = questOf(s);
  // the last floor's warden left alone while the company is after side quests (and by the relic's carrier)
  const keep = relicKept(s, h);
  const hold = keep && q.objective.kind === 'slay' ? q.objective.target : heldWarden(s)?.id;
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m) && m.id !== hold);
  const down = rescueGoal(s, h);
  if (down) return down;
  // the place is collapsing: everyone runs for the exit
  if (s.collapse) return q.exit!;
  if (foes.length) {
    const near = nearestByPlan(s, h, foes.map((m): [number, number] => [m.x, m.y]));
    if (near && near.len < 14) {
      run.hunting = true;
      return near.at;
    }
  }
  // a delve floor's side quests before its main goal (as far as the party's state allows)
  const side = sideGoal(run, h);
  if (side) return side;
  if (keep) return null;
  const o = q.objective;
  const leaderOf = (pred: (x: HeroState) => boolean) => s.heroes.find((x) => onBoard(x) && pred(x));
  switch (o.kind) {
    case 'escape':
      return q.exit!;
    case 'slay':
    case 'slayEscape': {
      const m = s.monsters.find((mm) => mm.id === o.target)!;
      return [m.x, m.y];
    }
    case 'rescue': {
      const c = s.companion!;
      if (!c.freed || c.leader === null) return [c.x, c.y];
      if (c.leader === h.id) return q.exit!;
      return escortGoal(s, h, leaderOf((x) => x.id === c.leader)!);
    }
    case 'retrieve': {
      const carrier = leaderOf((x) => x.relic === o.relic);
      if (carrier?.id === h.id) return q.exit!;
      if (carrier) return escortGoal(s, h, carrier);
      const drop = s.dropped.find((d) => d.relic === o.relic);
      if (drop) return [drop.x, drop.y];
      const c = s.chests.find((cc) => cc.relic === o.relic)!;
      return [c.x, c.y];
    }
    case 'seal': {
      const left = s.props.filter((p) => !p.sealed && p.type === 'ward_altar');
      const altars = left.map((p): [number, number] => [p.x, p.y]);
      // (behind a barred door: the nearest through it, the doors' own logic opens the way)
      return (nearestByPlan(s, h, altars) ?? nearestByPlan(s, h, altars, true))?.at ?? null;
    }
    // nobody in sight: they come to the company
    case 'hold':
      return null;
  }
}

/** Steps a round the bot counts on to reach a friend on the ground. */
const RESCUE_PACE = 7;

/** The bot kindles a brazier it touches once dread is at least this. */
const KINDLE_AT = 5;

/** Fire landing on (x, y) with this radius sets off no barrel whose blast would reach a hero. */
function fireSafe(s: GameState, x: number, y: number, r: number): boolean {
  const b = boardOfState(s);
  return s.pieces.every(
    (p) =>
      p.type !== 'barrel' ||
      p.gone ||
      Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) > r ||
      !lineOfSight(b, s.doors, x, y, p.x, p.y) ||
      !barrelBlast(s, p.id).heroes.length
  );
}

/** A pending trinket offer: the bot takes the first one. */
function takeOffer(run: BotRun) {
  const o = run.state.offer;
  if (o && run.state.phase === 'heroes') act(run, { a: 'pick', trinket: o.options[0] });
}

/** The stats each class grows in a delve, by preference (it spreads its picks over them). */
const GROWTH_PLAN: Record<HeroClass, GrowthStat[]> = {
  sellsword: ['atk', 'def'],
  runesmith: ['def', 'atk'],
  ranger: ['atk', 'move'],
  arcanist: ['def', 'move'],
};

/** The bot's choice at a level: a talent whenever one is offered, else its least-picked favourite stat, else anything left. */
export function botGain(h: Pick<PartyHero, 'cls' | 'growth'>): Gain | null {
  const options = gainOptions(h);
  const talent = options.find((o) => !(GROWTH_STATS as readonly string[]).includes(o));
  if (talent) return talent;
  const liked = GROWTH_PLAN[h.cls].filter((st) => options.includes(st)).sort((a, c) => statPicks(h.growth, a) - statPicks(h.growth, c));
  return liked[0] ?? options[0] ?? null;
}

/** A delve hero's level choices waiting: the bot makes them all. */
function takeGrowth(run: BotRun) {
  for (const h of run.state.heroes) {
    for (let k = pendingPicks(h); k > 0 && h.alive && run.state.phase === 'heroes'; k--) {
      const gain = botGain(run.state.heroes.find((x) => x.id === h.id)!);
      if (!gain || !act(run, { a: 'grow', hero: h.id, gain })) break;
    }
  }
}

/** The first closed portcullis (or barred door) a path crosses (from the hero's tile), or undefined. */
function gateOn(s: GameState, h: HeroState, p: number[]) {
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

// ---------------------------------------------------------------- the Deep Vaults' doors

/** A closed door the hero cannot open by hand: locked (and not the hero's key), stuck, or rune-sealed. */
const barred = (d: DoorState, h: HeroState) => !d.open && (d.rune || d.stuck || (d.lock !== undefined && !h.keys?.includes(d.lock)));

/** A key the party has not got is worth this many steps' walk before the door is broken down instead. */
const KEY_WALK = 30;

/**
 * The way past a barred door on the way somewhere: a path to walk (to the key, the switch, or
 * the door itself), or 'acted' when the hero just did something about it (turned the key, worked
 * the switch, opened the chest with the key, struck the door), or null (nothing to do this turn).
 */
function unbar(run: BotRun, h: HeroState, door: DoorState, depth = 0): number[] | 'acted' | null {
  const s = run.state;
  // the door's near side: the hero walks up to it there (`short`: to the tile before it, leaving it free)
  const toDoor = (short = false): number[] | null => {
    if (atDoor(door, h)) return null;
    const sides = doorSides(door).map(([x, y]) => plan(s, h, x, y));
    const p = sides.filter((pp) => pp.length).sort((a, c) => a.length - c.length)[0];
    if (!p) return null;
    return short ? (p.length > 1 ? p.slice(0, -1) : null) : p;
  };
  // off the door's tile, for the ally who carries its key
  const aside = (): number[] | null => {
    const b = boardOfState(s);
    let best: number[] | null = null;
    const held = heldExit(s);
    for (const [i, p] of reachable(s, h.id)) if (!atDoor(door, { x: i % b.w, y: Math.floor(i / b.w) }) && !p.includes(held) && (!best || p.length < best.length)) best = p;
    return best;
  };
  const bash = (): 'acted' | null => (bashTargets(s, h).includes(door.id) && act(run, { a: 'bash', id: door.id }) ? 'acted' : null);
  // a weak arm leaves the door to a stronger one nearby (each blow raises the tide)
  const strongerNear = s.heroes.some((o) => onBoard(o) && o !== h && heroAtk(o) > heroAtk(h) && Math.abs(o.x - door.x) + Math.abs(o.y - door.y) <= 8);
  const towards = (x: number, y: number): number[] | 'acted' | null => {
    const p = plan(s, h, x, y);
    if (p.length) return p;
    // that way is barred too: the next barrier first (a few deep)
    const next = depth < 3 ? gateOn(s, h, plan(s, h, x, y, true)) : undefined;
    return next && next !== door && !next.portcullis ? unbar(run, h, next, depth + 1) : null;
  };
  if (door.rune) {
    const sw = switchOf(s, door.id);
    if (!sw || sw.hidden) return null;
    if (interactables(s, h).includes(sw.id)) return act(run, { a: 'interact', id: sw.id }) ? 'acted' : null;
    return towards(sw.x, sw.y);
  }
  if (door.lock !== undefined) {
    const color = door.lock;
    // somebody else carries its key: they open it, the others gather near the door, off its tiles
    if (s.heroes.some((o) => onBoard(o) && o.keys?.includes(color))) return atDoor(door, h) ? aside() : toDoor(true);
    const lying = s.keys?.find((k) => k.key === color);
    const chest = s.chests.find((c) => c.key === color && !c.opened);
    const holder = s.monsters.find((m) => m.alive && m.key === color);
    if (chest && interactables(s, h).includes(chest.id) && act(run, { a: 'interact', id: chest.id })) return 'acted';
    const at = lying ?? chest ?? holder;
    if (at) {
      const way = towards(at.x, at.y);
      if (way === 'acted' || (way && way.length <= KEY_WALK)) return way;
    }
  }
  // stuck, or a key out of reach: break it down
  if (strongerNear) return atDoor(door, h) ? aside() : toDoor(true);
  return bash() ?? toDoor();
}

/** An arcanist in reach of a blade vanishes to the tile farthest from every foe. */
function stepAway(run: BotRun, h: HeroState) {
  const s = run.state;
  if (!meleeTargets(s, h).length || (h.body > h.maxBody / 2 && meleeTargets(s, h).length < 2)) return;
  const { w } = boardOfState(s);
  const vis = visibleOf(s);
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m));
  const far = (i: number) => Math.min(...foes.map((m) => Math.abs(m.x - (i % w)) + Math.abs(m.y - Math.floor(i / w))));
  const to = skillTargets(s, h).map(Number).sort((a, c) => far(c) - far(a))[0];
  if (to !== undefined && far(to) > 2) act(run, { a: 'skill', x: to % w, y: Math.floor(to / w) });
}

/** A friend on the ground whom hero h can still reach in time. */
function rescueGoal(s: GameState, h: HeroState): [number, number] | null {
  const down = s.heroes.filter((x) => x.downed !== undefined);
  if (!down.length) return null;
  const near = nearestByPlan(s, h, down.map((x): [number, number] => [x.x, x.y]));
  const left = Math.max(...down.map((x) => roundsLeft(s, x)));
  return near && near.len <= left * RESCUE_PACE ? near.at : null;
}

function tryAction(run: BotRun): void {
  const s = run.state;
  const h = activeHero(s);
  if (useSome(run)) return;
  const inter = interactables(s, h);
  // a friend on the ground before anything else
  const fallen = s.heroes.find((x) => x.downed !== undefined && inter.includes(x.id));
  if (fallen && act(run, { a: 'interact', id: fallen.id })) return;
  // objective interactions first
  const o = questOf(s).objective;
  const priority = inter.find(
    (id) =>
      id === 'companion' ||
      s.props.some((p) => p.id === id && p.type === 'ward_altar') ||
      (o.kind === 'retrieve' && s.chests.some((c) => c.id === id && c.relic)) ||
      s.chests.some((c) => c.id === id && c.key) ||
      // a delve floor's side quests: the relic's chest, the vault's chest
      (s.sidequests !== undefined && (s.chests.some((c) => c.id === id && c.relic) || vaultChest(s)?.id === id))
  );
  if (priority && act(run, { a: 'interact', id: priority })) return;
  if (searchForRelic(run, h)) return;
  // pray at a shrine when hurt
  const shrine = inter.find((id) => s.props.some((p) => p.id === id && p.type === 'shrine'));
  if (shrine && h.body < h.maxBody && act(run, { a: 'interact', id: shrine })) return;

  // the last floor's warden left alone while side quests are to do, unless it stands next to the hero
  const held = heldWarden(s);
  const spare = held && !meleeTargets(s, h).includes(held) ? held.id : undefined;
  const hw = holyWaterTargets(s, h);
  const boss = s.monsters.find((m) => m.alive && m.boss);
  if (hw.length && boss && boss.id !== spare && hw.includes(boss.id) && act(run, { a: 'holyWater', target: boss.id })) return;

  // heal a badly hurt ally
  for (const sp of heroSpells(h)) {
    if (canCast(s, h, sp.id) || !SPELLS[sp.id].heal) continue;
    const hurt = s.heroes.filter((x) => onBoard(x) && x.body <= x.maxBody / 2);
    if (!hurt.length) continue;
    const targets = spellTargets(s, h, sp.id);
    const t = hurt.find((x) => targets.includes(x.id));
    if (t && act(run, { a: 'cast', spell: sp.id, target: sp.target === 'self' ? undefined : t.id })) return;
  }

  // the Deep Vaults' items (a written quest's heroes never carry them): a poultice on badly hurt
  // friends, glare powder in two faces or more, warding salt when cornered
  if (!canUse(s, h, 'poultice') && poulticeAllies(s, h).some((x) => x.body <= x.maxBody / 2) && act(run, { a: 'use', item: 'poultice' })) return;
  if (!canUse(s, h, 'glare_powder') && glareVictims(s, h).length >= 2 && act(run, { a: 'use', item: 'glare_powder' })) return;
  if (!canUse(s, h, 'warding_salt') && meleeTargets(s, h).length >= 2 && h.body <= h.maxBody / 2 && act(run, { a: 'use', item: 'warding_salt' })) return;

  // a barrel that blows up two foes or more and no hero; a chandelier brought down on two foes or more
  for (const id of pieceTargets(s, h)) {
    const blast = barrelBlast(s, id);
    if (blast.monsters.length >= 2 && !blast.heroes.length && act(run, { a: 'attack', target: id })) return;
  }
  for (const id of inter) {
    if (pieceById(s, id)?.type !== 'chandelier') continue;
    const v = chandelierVictims(s, id);
    if (v.monsters.length >= 2 && !v.heroes.length && act(run, { a: 'interact', id })) return;
  }

  // a fire flask where it burns two foes or more
  if (!canUse(s, h, 'fire_flask')) {
    const b = boardOfState(s);
    const vis = visibleOf(s);
    let best = -1;
    let most = 1;
    for (const key of beltTargets(s, h, 'fire_flask')) {
      const i = Number(key);
      const n = flaskVictims(s, i % b.w, Math.floor(i / b.w)).filter((m) => vis[m.y * b.w + m.x]).length;
      if (n > most && fireSafe(s, i % b.w, Math.floor(i / b.w), BELT_NUMBERS.flaskRadius) && !flaskVictims(s, i % b.w, Math.floor(i / b.w)).some((m) => m.id === spare)) {
        most = n;
        best = i;
      }
    }
    if (best >= 0 && act(run, { a: 'use', item: 'fire_flask', x: best % b.w, y: Math.floor(best / b.w) })) return;
  }

  const melee = meleeTargets(s, h);
  const targets = attackTargets(s, h).filter((m) => m.id !== spare);
  // Martial hero active class skills (free action, once per quest)
  if (canUseSkill(s, h)) {
    if (h.cls === 'sellsword' && (melee.some((m) => m.body >= 2 || m.boss) || melee.length >= 2)) act(run, { a: 'skill' });
    else if (h.cls === 'ranger') {
      const t = s.monsters.filter((m) => m.id !== spare && !MONSTERS[m.type].ranged && (m.boss || m.body >= 3) && skillTargets(s, h).includes(m.id)).sort((a, c) => Number(c.boss) - Number(a.boss) || c.atk - a.atk)[0];
      if (t) act(run, { a: 'skill', target: t.id });
    } else if (h.cls === 'arcanist') stepAway(run, h);
    else if (h.cls === 'runesmith' && (h.webbed !== undefined || melee.length >= 2 || melee.some((m) => m.boss) || h.body <= h.maxBody * 0.5)) act(run, { a: 'skill' });
  }
  const pick = (list: typeof targets) =>
    list.slice().sort((a, c) => Number(c.boss) - Number(a.boss) || a.body - c.body)[0];
  if (melee.length && act(run, { a: 'attack', target: pick(melee).id })) return;

  // break a cultist's ritual: an arrow, else a bolt
  const rites = s.monsters.filter((m) => m.alive && m.ritual !== undefined);
  if (rites.length) {
    const t = targets.find((m) => rites.includes(m));
    if (t && act(run, { a: 'attack', target: t.id })) return;
    for (const sp of heroSpells(h)) {
      if (canCast(s, h, sp.id) || SPELLS[sp.id].target !== 'foe' || !SPELLS[sp.id].dice) continue;
      const r = rites.find((m) => spellTargets(s, h, sp.id).includes(m.id));
      if (r && act(run, { a: 'cast', spell: sp.id, target: r.id })) return;
    }
  }

  // a delve floor's vault braziers (a side quest): light one within reach
  const vaultBrazier = inter.find((id) => questOf(s).sidequests?.some((sq) => sq.braziers?.includes(id)));
  if (vaultBrazier && act(run, { a: 'interact', id: vaultBrazier })) return;

  // push the Ash Tide back: kindle a brazier within reach, burn lantern oil when it runs high
  const brazier = inter.find((id) => brazierIndex(s, id) >= 0);
  if (brazier && s.dread >= KINDLE_AT && act(run, { a: 'interact', id: brazier })) return;
  if (dreadLevel(s) >= 2 && !canUse(s, h, 'lantern_oil') && act(run, { a: 'use', item: 'lantern_oil' })) return;

  // the spells that spread round the caster, on two foes or more; a rally with a friend and a foe in sight
  for (const sp of heroSpells(h)) {
    if (sp.target !== 'self' || sp.heal || canCast(s, h, sp.id)) continue;
    const foes = foesNear(s, h.x, h.y, sp.radius ?? Infinity);
    if (sp.radius && foes.length >= 2 && !foes.some((m) => m.id === spare) && act(run, { a: 'cast', spell: sp.id })) return;
    if (sp.id === 'rallying_blaze' && foes.length && s.heroes.filter(onBoard).length >= 2 && act(run, { a: 'cast', spell: sp.id })) return;
  }

  // offensive spells at the toughest visible foe
  for (const sp of heroSpells(h)) {
    if (canCast(s, h, sp.id)) continue;
    const def = SPELLS[sp.id];
    if (def.target === 'foe') {
      const ids = spellTargets(s, h, sp.id);
      const foes = s.monsters.filter((m) => ids.includes(m.id) && m.id !== spare);
      const t = foes.sort((a, c) => Number(c.boss) - Number(a.boss) || c.body - a.body)[0];
      if (t && (t.body >= 2 || t.boss) && (!def.rend || t.def >= 3) && act(run, { a: 'cast', spell: sp.id, target: t.id })) return;
    }
    if (def.target === 'tile' && !def.leap) {
      const b = boardOfState(s);
      const vis = visibleOf(s);
      const r = def.radius ?? 0;
      // a tile with a foe in the blast and no barrel that would burn a hero
      const tiles = spellTargets(s, h, sp.id).filter((k) => {
        const x = Number(k) % b.w;
        const y = Math.floor(Number(k) / b.w);
        const near = (m: MonsterState) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= r;
        return s.monsters.some((m) => monsterVisible(s, vis, m) && near(m)) && fireSafe(s, x, y, r) && !s.monsters.some((m) => m.id === spare && near(m));
      });
      if (tiles.length) {
        const i = Number(tiles[0]);
        if (act(run, { a: 'cast', spell: sp.id, x: i % b.w, y: Math.floor(i / b.w) })) return;
      }
    }
  }
  if (targets.length && act(run, { a: 'attack', target: pick(targets).id })) return;

  // an ember scroll at a foe nothing else reaches
  if (!canUse(s, h, 'ember_scroll')) {
    const ids = beltTargets(s, h, 'ember_scroll');
    const t = s.monsters.filter((m) => ids.includes(m.id) && m.id !== spare).sort((a, c) => Number(c.boss) - Number(a.boss) || c.body - a.body)[0];
    if (t && act(run, { a: 'use', item: 'ember_scroll', target: t.id })) return;
  }

  // a snare net on the toughest foe in sight; a bull tonic while the foes are still coming
  if (!canUse(s, h, 'snare_net')) {
    const ids = beltTargets(s, h, 'snare_net');
    const t = s.monsters.filter((m) => ids.includes(m.id)).sort((a, c) => c.body - a.body)[0];
    if (t && t.body >= 3 && act(run, { a: 'use', item: 'snare_net', target: t.id })) return;
  }
  if (!canUse(s, h, 'bull_tonic') && s.monsters.some((m) => monsterVisible(s, visibleOf(s), m)) && act(run, { a: 'use', item: 'bull_tonic' })) return;

  const chest = inter.find((id) => s.chests.some((c) => c.id === id));
  // a Deep Vaults chest may hide a heavier trap: only with Body to spare
  const kinded = s.chests.some((c) => c.id === chest && c.kind);
  if (chest && h.body > (kinded ? 3 : 2) && act(run, { a: 'interact', id: chest })) return;
  if (!canSearchTreasure(s, h)) act(run, { a: 'searchTreasure' });
}

/**
 * The nearest loot pile (or skeleton's bones, to crush them) the hero can reach this turn,
 * when no foe is in sight (-1: none).
 */
function lootStep(s: GameState, h: HeroState): number {
  if (!s.loot.length && !s.bones.length) return -1;
  const b = boardOfState(s);
  const vis = visibleOf(s);
  if (s.monsters.some((m) => monsterVisible(s, vis, m))) return -1;
  const reach = reachable(s, h.id);
  const held = heldExit(s);
  let best = -1;
  let bestLen = 9999;
  for (const l of [...s.loot, ...s.bones]) {
    const i = l.y * b.w + l.x;
    const p = reach.get(i);
    // not over embers or a vent for a handful of coins
    if (p && p.length < bestLen && !hazardsOn(s, p) && !p.includes(held)) {
      best = i;
      bestLen = p.length;
    }
  }
  return best;
}

/** Walks onto a skeleton's bones within reach (not over hazards). True when it did. */
function toBones(run: BotRun): boolean {
  const s = run.state;
  const h = activeHero(s);
  if (!s.bones.length || !onBoard(h) || h.turn.moveLeft <= 0) return false;
  const b = boardOfState(s);
  const reach = reachable(s, h.id);
  const held = heldExit(s);
  const i = s.bones.map((o) => o.y * b.w + o.x).find((k) => reach.has(k) && !hazardsOn(s, reach.get(k)!) && !reach.get(k)!.includes(held));
  return i !== undefined && act(run, { a: 'move', x: i % b.w, y: Math.floor(i / b.w) });
}

/**
 * The tile a hero leading a delve floor's prisoner walks to when the prisoner stands where the way
 * goes (`tile`: the first step, a doorway; nobody can end a walk on the prisoner, and the prisoner
 * always takes the tile just left): the reachable tile farthest from the prisoner, so they fall in
 * behind. -1: not that case.
 */
function unblockPrisoner(s: GameState, h: HeroState, tile: number, held: number): number {
  const c = s.companion;
  const b = boardOfState(s);
  if (!s.sidequests || !c || c.escaped || c.leader !== h.id || c.y * b.w + c.x !== tile) return -1;
  let best = -1;
  let far = 1;
  for (const [i, walk] of reachable(s, h.id)) {
    const d = Math.max(Math.abs((i % b.w) - c.x), Math.abs(Math.floor(i / b.w) - c.y));
    if (d > far && !walk.includes(held) && !hazardsOn(s, walk)) {
      far = d;
      best = i;
    }
  }
  return best;
}

/** Everybody wears what suits them best of all the company carries (changing costs no action). */
function dressUp(run: BotRun) {
  const bags = run.state.heroes.map((h) => (h.alive ? h.finds.spare.join() : '')).join('|');
  if (bags === run.bags) return;
  for (let w = bestWear(run.state.heroes.filter((h) => h.alive)); w; w = bestWear(run.state.heroes.filter((h) => h.alive))) {
    if (w.from !== w.to && !act(run, { a: 'giveFind', hero: w.from, to: w.to, find: w.find })) break;
    if (!act(run, { a: 'wearFind', hero: w.to, find: w.find })) break;
  }
  run.bags = run.state.heroes.map((h) => (h.alive ? h.finds.spare.join() : '')).join('|');
}

/** Beside a trader: sells what is of no use, buys what helps for its price, a draught for who has none. */
function trade(run: BotRun, who: HeroClass) {
  const me = () => run.state.heroes.find((h) => h.id === who)!;
  for (const { id } of tradersNear(run.state, boardOfState(run.state), me())) {
    const t = () => run.state.traders.find((x) => x.id === id)!;
    // a jeweller waits at the camp for the valuables a trader here pays less for
    for (const goods of useless(me())) if (TRADERS[t().trader].trades.includes(tradeOf(goods))) act(run, { a: 'sell', hero: who, trader: id, goods });
    for (;;) {
      const h = me();
      const best = t()
        .stock.map((o, offer) => ({ offer, gain: offerGain(h, o.goods), cost: offerCost(h, o) }))
        .filter((o) => o.cost <= h.gold && worthIt(o.gain, o.cost))
        .sort((x, y) => y.gain - x.gain)[0];
      if (!best || !act(run, { a: 'buy', hero: who, trader: id, offer: best.offer })) break;
      dressUp(run);
    }
    const draught = t().stock.findIndex((o) => 'item' in o.goods && o.goods.item === 'draught');
    if (draught >= 0 && me().draughts === 0 && me().gold >= t().stock[draught].price) act(run, { a: 'buy', hero: who, trader: id, offer: draught });
  }
}

/** The company goes out of its way to a chest or a trader only this fit (a share of its Body), ... */
const ERRAND_FIT = 0.6;
/** ...for so many steps more than the way to its goal... */
const ERRAND_DETOUR = 40;
/** ...and while the Ash Tide is under this level. */
const ERRAND_TIDE = 2;
/** Gold in one purse that makes a trader worth a visit. */
const ERRAND_GOLD = 150;

/** A written quest's chest or trader worth going to on the way to `goal`, from hero h's tile: the one that adds the fewest steps. */
function errand(run: BotRun, h: HeroState, goal: [number, number]): [number, number] | null {
  const s = run.state;
  if (s.sidequests || s.collapse || h.relic || s.companion?.freed || dreadLevel(s) >= ERRAND_TIDE || !sideFit(s, ERRAND_FIT) || weak(h)) return null;
  const w = boardOfState(s).w;
  const places = [
    ...s.chests.filter((c) => !c.opened && !c.relic),
    ...s.traders.filter((t) => !run.met?.has(`${h.id}:${t.id}`) && s.explored[t.y * w + t.x] === 1 && h.gold >= ERRAND_GOLD),
  ];
  const at = h.y * w + h.x;
  // steps between a place (nobody stands on a chest: from beside it) and a tile
  const from = (flood: Int32Array, i: number) => {
    if (flood[i] >= 0) return flood[i];
    let best = Infinity;
    for (let d = 0; d < 4; d++) {
      const v = flood[i + DY[d] * w + DX[d]] ?? -1;
      if (v >= 0) best = Math.min(best, v + 1);
    }
    return best;
  };
  const home = floodOf(run, h, goal[1] * w + goal[0]);
  const straight = from(home, at);
  let best: [number, number] | null = null;
  let least = ERRAND_DETOUR;
  for (const p of places) {
    const i = p.y * w + p.x;
    const more = from(floodOf(run, h, i), at) + from(home, i) - (straight === Infinity ? 0 : straight);
    if (more < least) {
      least = more;
      best = [p.x, p.y];
    }
  }
  return best;
}

/** Uses a find that helps now (true: the hero acted). */
function useSome(run: BotRun): boolean {
  const s = run.state;
  const h = activeHero(s);
  if (!h.finds.pack.length) return false;
  const vis = visibleOf(s);
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m));
  const hurt = s.heroes.filter((o) => onBoard(o) && o.body <= o.maxBody / 2).length;
  for (const p of h.finds.pack) {
    const rule = useRule(p.id);
    if (!rule || canUseFind(s, h, p.id)) continue;
    const does = (k: string) => rule.steps.some((st) => st[0] === k);
    if (rule.aim === 'self') {
      const good =
        (does('heal') && h.body <= h.maxBody - 3) ||
        (does('healAll') && hurt >= 2) ||
        (does('cure') && Object.keys(h.ails ?? {}).length > 0) ||
        (foes.length >= 2 && ['hurtAll', 'freezeAll', 'cowAll', 'wardAll', 'mightAll', 'banish', 'ward', 'might'].some(does) && !does('cost')) ||
        does('gold') ||
        (does('lore') && !foes.length) ||
        (does('recall') && h.usedSpells.length > 0) ||
        (does('tide') && s.dread >= 6);
      if (good && act(run, { a: 'useFind', find: p.id })) return true;
    } else if (foes.length && !does('blink')) {
      const w = boardOfState(s).w;
      const targets = findTargets(s, h, p.id);
      const foe = foes.filter((m) => targets.includes(rule.aim === 'foe' ? m.id : String(m.y * w + m.x))).sort((a, b) => b.body - a.body)[0];
      // a charge is kept for a foe worth it; an evoker only rests
      if (foe && (foe.body >= 2 || rule.every) && act(run, { a: 'useFind', find: p.id, ...(rule.aim === 'foe' ? { target: foe.id } : { x: foe.x, y: foe.y }) })) return true;
    }
  }
  return false;
}

/** How much of a blocked hero's way the others leave free. */
const WANTED_STEPS = 5;

/** Nobody did anything but roll and end their turn, two rounds long. */
function stalled({ actions }: BotRun): boolean {
  const last = actions.slice(-16);
  return last.length === 16 && last.every((a) => a.a === 'roll' || a.a === 'end');
}

/** Steps off the tiles an ally needs, to the nearest other one. True when the hero moved. */
function stepAside(run: BotRun, h: HeroState, wanted: ReadonlySet<number>): boolean {
  const s = run.state;
  const { w } = boardOfState(s);
  const found = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * w + t.x));
  const free = [...reachable(s, h.id)].filter(([i, walk]) => !wanted.has(i) && !found.has(i) && !hazardsOn(s, walk)).sort((a, b) => a[1].length - b[1].length)[0];
  return Boolean(free) && act(run, { a: 'move', x: free[0] % w, y: Math.floor(free[0] / w) });
}

export function heroTurn(run: BotRun) {
  takeOffer(run);
  takeGrowth(run);
  dressUp(run);
  let h = activeHero(run.state);
  if (h.body <= 2 && canDrink(run.state, h)) act(run, { a: 'drink' });
  if (meleeTargets(run.state, h).length) tryAction(run);
  if (run.state.phase !== 'heroes') return;
  act(run, { a: 'roll' });
  for (let k = 0; k < 10 && run.state.phase === 'heroes'; k++) {
    let s = run.state;
    h = activeHero(s);
    if (!onBoard(h) || h.turn.moveLeft <= 0) break;
    // fleeing a collapse, the hero does not stop to fight
    if (meleeTargets(s, h).length && !h.turn.acted && !s.collapse) break;
    const b0 = boardOfState(s);
    // done fighting: end the turn on a skeleton's bones, so they are crushed when they stir
    if (h.turn.acted && !s.collapse && toBones(run)) break;
    if (run.wanted?.has(h.y * b0.w + h.x)) {
      const aside = stepAside(run, h, run.wanted);
      run.wanted = undefined;
      if (aside) break;
    }
    if (!s.collapse && tradersNear(s, b0, h).length) {
      trade(run, h.id);
      for (const t of tradersNear(run.state, b0, h)) (run.met ??= new Set()).add(`${h.id}:${t.id}`);
      s = run.state;
      h = activeHero(s);
    }
    const loot = s.collapse ? -1 : lootStep(s, h);
    if (loot >= 0 && act(run, { a: 'move', x: loot % b0.w, y: Math.floor(loot / b0.w) })) continue;
    if (s.sidequests) run.tideHigh = tideHighNow(s, run.tideHigh ?? false);
    const goal = goalFor(run, h);
    if (!goal) break;
    const pull = s.pieces.find((o) => o.type === 'lever' && !o.on && o.x === goal[0] && o.y === goal[1]);
    if (pull && interactables(s, h).includes(pull.id) && act(run, { a: 'interact', id: pull.id })) continue;
    let p = plan(s, h, goal[0], goal[1]);
    const bar = p.length ? undefined : gateOn(s, h, plan(s, h, goal[0], goal[1], true));
    if (bar && !bar.portcullis) {
      // a locked, stuck or sealed door: its key, its switch, or a hard shoulder
      const way = unbar(run, h, bar);
      if (way === 'acted') continue;
      if (!way?.length) {
        // the prisoner following this hero stands in the doorway: off, so they fall in behind
        const c = s.companion;
        const off = c && atDoor(bar, c) ? unblockPrisoner(s, h, c.y * b0.w + c.x, heldExit(s)) : -1;
        if (off >= 0 && act(run, { a: 'move', x: off % b0.w, y: Math.floor(off / b0.w) })) continue;
        break;
      }
      p = way;
    } else if (!p.length) {
      // the way is barred by a portcullis (found above): pull its lever, or walk to it
      const gate = bar;
      const lever = gate && leverOf(s, gate.id);
      if (!lever) break;
      if (interactables(s, h).includes(lever.id)) {
        if (act(run, { a: 'interact', id: lever.id })) continue;
        break;
      }
      p = plan(s, h, lever.x, lever.y);
      if (!p.length) {
        // the lever itself stands behind a barred door
        const next = gateOn(s, h, plan(s, h, lever.x, lever.y, true));
        const way = next && !next.portcullis ? unbar(run, h, next) : null;
        if (way === 'acted') continue;
        if (!way?.length) break;
        p = way;
      }
    }
    const b = boardOfState(s);
    // a closed door on the next edge: open it
    const doors = adjacentDoors(s, h);
    const d = dirTo(b, h.y * b.w + h.x, p[0]);
    const e = b.edge[(h.y * b.w + h.x) * 4 + d];
    if (e >= 0 && !s.doors[e].open) {
      if (doors.includes(s.doors[e].id) && act(run, { a: 'door', id: s.doors[e].id })) continue;
      break;
    }
    const reach = reachable(s, h.id);
    const held = heldExit(s);
    let target = -1;
    for (let i = p.length - 1; i >= 0; i--) {
      const walk = reach.get(p[i]);
      // never over more embers or vents than the plan itself crosses (nor over a held exit on the way elsewhere)
      if (walk && hazardsOn(s, walk) <= hazardsOn(s, p.slice(0, i + 1)) && (p[i] === held || !walk.includes(held))) {
        // rather not end the walk on ground about to fall
        if (target < 0) target = p[i];
        if (!s.cracks.includes(p[i])) {
          target = p[i];
          break;
        }
      }
    }
    // a prisoner who followed into a nook stands in the way: further off first, so they fall in behind
    if (target < 0) target = unblockPrisoner(s, h, p[0], held);
    if (target < 0) {
      // allies stand in the way, and nobody has got anywhere for a while: they step off it on their turns
      if (stalled(run)) run.wanted = new Set(p.slice(0, WANTED_STEPS));
      break;
    }
    if (!act(run, { a: 'move', x: target % b.w, y: Math.floor(target / b.w) })) break;
  }
  if (run.state.phase === 'heroes' && onBoard(activeHero(run.state)) && !activeHero(run.state).turn.acted) {
    tryAction(run);
  }
  takeOffer(run);
  // a free cleave
  const after = activeHero(run.state);
  if (run.state.phase === 'heroes' && after.turn.cleave === 1) {
    const m = meleeTargets(run.state, after)[0];
    if (m) act(run, { a: 'attack', target: m.id });
  }
  if (run.state.phase === 'heroes' && !run.state.collapse) toBones(run);
  if (run.state.phase === 'heroes') act(run, { a: 'end' });
}

export function playQuest(questId: string, party: PartyHero[], seed: number, maxRounds = 60, blessing?: BlessingId): BotRun {
  const q = questById(questId);
  const run: BotRun = { state: createGame(q, party, seed, { blessing }), events: [], actions: [] };
  let guard = 0;
  while (run.state.phase === 'heroes' && run.state.round <= maxRounds && guard++ < 5000) heroTurn(run);
  return run;
}

/**
 * What the companies of a few played campaigns held as they set out for each quest, by its order (and
 * after the last one): gear, finds, gold and all. Written by `npx tsx scripts/campaignRun.ts 20 --kits`,
 * to run again when the traders, the loot or the quests change much.
 */
export const KITS = kits as unknown as PartyHero[][][];

/** The kit of a company reaching quest `order`; each seed's is that of one of the campaigns, in turn. */
export function kitFor(order: number, seed = 0): PartyHero[] {
  const held = KITS[Math.max(0, Math.min(KITS.length - 1, order))];
  return structuredClone(held[seed % held.length]);
}

/** How the bot fares in quest q over seeds 1..n: win rate, heroes fallen per run, rounds per win. */
export function measureQuest(q: QuestDef, seeds: number): { win: number; deaths: number; rounds: number } {
  let wins = 0;
  let deaths = 0;
  let rounds = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const run = playQuest(q.id, kitFor(q.order, seed), seed);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    deaths += run.state.heroes.filter((h) => !h.alive).length;
  }
  return { win: wins / seeds, deaths: deaths / seeds, rounds: rounds / Math.max(1, wins) };
}
