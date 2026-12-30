// Where the bot's heroes go: a foe near by, a friend on the ground, the floor's side quests planned as one
// route, a chest or a trader on the way, else the quest's own goal.

import { isDelve } from '../src/content/delve/spec';
import { SIDEQUEST } from '../src/content/sidequests';
import { roundsLeft } from '../src/engine/downed';
import { boardOfState, companionAt, dreadLevel, heroAt, leverOf, monsterAt, monsterVisible, onBoard, questOf, standable, visibleOf } from '../src/engine/queries';
import type { CompanionState, GameState, HeroState } from '../src/engine/types';
import { costFrom, doorSides, floodOf, gateOn, nearestByPlan, plan } from './plan';
import type { BotRun } from './run';
import { heldWarden, openSidequests, relicKept, relicSearch, sideFit, vaultChest, weak } from './sidequests';

/** Where the hero walks: a foe near by, a side quest, a chest or a trader on the way, else the quest's goal. */
export function goalFor(run: BotRun, h: HeroState): [number, number] | null {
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

/** A friend on the ground whom hero h can still reach in time. */
export function rescueGoal(s: GameState, h: HeroState): [number, number] | null {
  const down = s.heroes.filter((x) => x.downed !== undefined);
  if (!down.length) return null;
  const near = nearestByPlan(s, h, down.map((x): [number, number] => [x.x, x.y]));
  const left = Math.max(...down.map((x) => roundsLeft(s, x)));
  return near && near.len <= left * RESCUE_PACE ? near.at : null;
}

// ---------------------------------------------------------------- side quests

/** A champion is hunted only while the party has this share of its Body left. */
const CHAMPION_FIT = 0.75;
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

/** What is left to do of the open side quests (`rescue`: the prisoner of one), and of the vault: see `sideGoal`. */
function tasksOf(s: GameState, rescue: CompanionState | undefined, budget: number): Task[] {
  const q = questOf(s);
  const { w } = boardOfState(s);
  const tile = (x: number, y: number) => y * w + x;
  let next = 0;
  const stop = (at: number, more: Partial<Stop> = {}): Stop => ({ id: next++, at, out: at, ...more });
  const tasks: Task[] = [];
  for (const [, def] of openSidequests(s)) {
    if (def.kind === 'rescue' && rescue && (!rescue.freed || rescue.leader === null)) {
      const at = tile(rescue.x, rescue.y);
      // freed last on a floor left by its stair (led there with the company); the last floor's to the stair up and back
      tasks.push({ key: def.id, stops: [q.exit ? stop(at, { last: true }) : stop(at, { out: tile(...q.start[0]) })], budget });
    }
    if (def.kind === 'relic' && !s.heroes.some((x) => onBoard(x) && x.relic === def.relic)) {
      const drop = s.dropped.find((d) => d.relic === def.relic);
      const chest = s.chests.find((c) => c.relic === def.relic && !c.opened);
      const [x, y] = drop ? [drop.x, drop.y] : (relicSearch(s, def) ?? [chest?.x, chest?.y]);
      if (x !== undefined && y !== undefined) tasks.push({ key: def.id, stops: [stop(tile(x, y))], budget });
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
  const vault = vaultChest(s);
  if (vault) tasks.push({ key: 'vault', stops: [stop(tile(vault.x, vault.y))], budget: budget * VAULT_SHARE });
  return tasks;
}

/** Of `tasks`, those worth it: the ones that add more than they may (`cost` of a route through some) left out, the worst first. */
function worthwhile(tasks: Task[], cost: (ts: Task[]) => number, setOutFor: ReadonlySet<string>): Task[] {
  let chosen = tasks;
  while (chosen.length) {
    const full = cost(chosen);
    let worst: Task | undefined;
    let excess = 0;
    for (const t of chosen) {
      // (one the party set out for may add a little more: it does not turn back and forth)
      const over = full - cost(chosen.filter((o) => o !== t)) - t.budget * (setOutFor.has(t.key) ? ROUTE_STAY : 1);
      if (over > excess) {
        excess = over;
        worst = t;
      }
    }
    if (!worst) break;
    chosen = chosen.filter((t) => t !== worst);
  }
  return chosen;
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
  if (!open.length && !vaultChest(s)) return null;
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
  // already where a search finds the way to the relic: it stays, to search (searchForRelic)
  for (const [, def] of open) {
    const spot = relicSearch(s, def);
    if (spot && spot[0] === h.x && spot[1] === h.y) return spot;
  }
  const here = h.y * b.w + h.x;
  const tasks = tasksOf(s, rescue, budget);
  // the stops on the hero's own tile are done (or being done)
  for (const t of tasks) t.stops = t.stops.filter((st) => st.at !== here);
  const main = mainTile(s);
  const toMain = main >= 0 ? floodOf(run, h, main) : undefined;
  const home = (a: number) => (toMain && toMain[here] >= 0 ? costFrom(b, toMain, a) : 0);
  const d = (a: number, to: number) => costFrom(b, floodOf(run, h, to), a);
  const cost = (ts: Task[]) => tour(ts.flatMap((t) => t.stops), here, d, home).cost;
  const route = (run.route ??= { tasks: new Set(), goal: new Map() });
  // those the hero can walk to now
  const near = tasks.filter((t) => t.stops.length && cost([t]) < Infinity);
  const chosen = budget < Infinity ? worthwhile(near, cost, route.tasks) : near;
  route.tasks = new Set(chosen.map((t) => t.key));
  const first = tour(chosen.flatMap((t) => t.stops), here, d, home, route.goal.get(h.id) ?? -1).first;
  if (first) {
    route.goal.set(h.id, first.at);
    return [first.at % b.w, Math.floor(first.at / b.w)];
  }
  // nothing reachable: the nearest place behind barred doors (the party fit, the tide low)
  if (budget === Infinity) {
    const shut = nearestByPlan(
      s,
      h,
      tasks.flatMap((t) => t.stops).map((st): [number, number] => [st.at % b.w, Math.floor(st.at / b.w)]),
      true,
    );
    if (shut) return shut.at;
  }
  return escort;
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

/**
 * Where a hero escorting the prisoner's leader goes: to the leader, or, the leader's way to the
 * stair shut by a door only a hand may open (a lock, a stuck door), to its far side (so they open it
 * with its key, or the door's own logic has them break it down: the leader may be the weaker arm,
 * waiting for them).
 */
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

// ---------------------------------------------------------------- errands

/** The company goes out of its way to a chest or a trader only this fit (a share of its Body), ... */
const ERRAND_FIT = 0.6;
/** ...for so many steps more than the way to its goal... */
const ERRAND_DETOUR = 40;
/** ...and while the Ash Tide is under this level. */
const ERRAND_TIDE = 2;
/** Gold in one purse that makes a trader worth a visit. */
const ERRAND_GOLD = 150;

/** A written quest's chest or trader worth going to on the way to `goal`, from hero h's tile: the one that adds the fewest steps (a delve floor's are left: its side quests lead). */
function errand(run: BotRun, h: HeroState, goal: [number, number]): [number, number] | null {
  const s = run.state;
  if (isDelve(s.questId) || s.collapse || h.relic || s.companion?.freed || dreadLevel(s) >= ERRAND_TIDE || !sideFit(s, ERRAND_FIT) || weak(h)) return null;
  const b = boardOfState(s);
  const { w } = b;
  const places = [
    ...s.chests.filter((c) => !c.opened && !c.relic),
    ...s.traders.filter((t) => !run.met?.has(`${h.id}:${t.id}`) && s.explored[t.y * w + t.x] === 1 && h.gold >= ERRAND_GOLD),
  ];
  const at = h.y * w + h.x;
  const home = floodOf(run, h, goal[1] * w + goal[0]);
  const straight = costFrom(b, home, at);
  let best: [number, number] | null = null;
  let least = ERRAND_DETOUR;
  for (const p of places) {
    const i = p.y * w + p.x;
    const more = costFrom(b, floodOf(run, h, i), at) + costFrom(b, home, i) - (straight === Infinity ? 0 : straight);
    if (more < least) {
      least = more;
      best = [p.x, p.y];
    }
  }
  return best;
}
