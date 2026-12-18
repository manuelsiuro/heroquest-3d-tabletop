// A scripted party that plays quests through the real rules, used to prove
// every quest can be won and to measure the difficulty curve.

import { buy } from '../src/engine/campaign';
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
  canCast,
  canDrink,
  canSearchTraps,
  canSearchTreasure,
  canUse,
  companionAt,
  chandelierVictims,
  dreadLevel,
  flaskVictims,
  glareVictims,
  hazardous,
  heroAt,
  heroAtk,
  heroSpells,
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
  spellTargets,
  switchOf,
  terrainAt,
  visibleOf,
} from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import { gainOptions, pendingPicks, statPicks } from '../src/engine/growth';
import type { Board } from '../src/engine/board';
import { Action, DoorState, DX, DY, Gain, GameEvent, GameState, GROWTH_STATS, GrowthStat, HeroClass, HeroState, ItemId, PartyHero, QuestDef, SidequestDef, SidequestState, TrinketId } from '../src/engine/types';

/** The direction (0-3) from tile `from` to the neighbouring tile `to`. */
const dirTo = (b: Board, from: number, to: number) => [0, 1, 2, 3].find((d) => from + DY[d] * b.w + DX[d] === to)!;

export interface BotRun {
  state: GameState;
  events: GameEvent[];
  actions: Action[];
  /** A delve floor's tide rose high: side quests wait (but for a short detour) until it falls back a level. */
  tideHigh?: boolean;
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
/** What a trap found where the bot searched weighs (a delve floor with side quests: else never walked over). */
const TRAP_COST = 12;
/** What wading weighs on top of its movement where rising water chills (a flood trigger with `chill`). */
const WADE_COST = 1;

/**
 * Planning path over the map: doors count as passable (they can be opened), figures ignored;
 * water and rubble cost 2, embers and marked vents are walked round when it is not too far.
 * A closed portcullis blocks the way unless `gates` (when looking for a lever to pull), and so do
 * the Deep Vaults' barred doors (locked without the hero's key, stuck, sealed: see `barred`).
 */
function plan(s: GameState, h: HeroState, gx: number, gy: number, gates = false): number[] {
  const b = boardOfState(s);
  const n = b.w * b.h;
  const prev = new Int32Array(n).fill(-2);
  const cost = new Int32Array(n).fill(-1);
  const start = h.y * b.w + h.x;
  const goal = gy * b.w + gx;
  const found = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * b.w + t.x));
  // where the water rises and chills, wading costs a little more
  const chill = (questOf(s).triggers ?? []).some((tr) => tr.flood?.chill) ? WADE_COST : 0;
  // a delve floor's exit, while side quests are open, only when it is where the hero goes
  const held = heldExit(s);
  // on a floor with side quests a search may have found a trap in the only way on: over it, at a cost
  const trapWay = s.sidequests !== undefined;
  prev[start] = -1;
  cost[start] = 0;
  const buckets: number[][] = [[start]];
  for (let k = 0; k < buckets.length && (cost[goal] === -1 || k < cost[goal]); k++) {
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
        if (ni !== goal && (!standable(s, b, ni) || (found.has(ni) && !trapWay) || ni === held)) continue;
        const c =
          k + moveCost(s, ni) + (trapWay && found.has(ni) ? TRAP_COST : 0) + (hazardous(s, ni) ? HAZARD_COST : 0) + (s.cracks.includes(ni) ? CRACK_COST : 0) + (chill && terrainAt(s, ni % b.w, Math.floor(ni / b.w)) === 'water' ? chill : 0);
        if (cost[ni] !== -1 && cost[ni] <= c) continue;
        cost[ni] = c;
        prev[ni] = cur;
        (buckets[c] ??= []).push(ni);
      }
    }
  }
  if (prev[goal] === -2) return [];
  const out: number[] = [];
  for (let c = goal; c !== start; c = prev[c]) out.push(c);
  return out.reverse();
}

const hazardsOn = (s: GameState, path: number[]) => path.filter((i) => hazardous(s, i)).length;

// ---------------------------------------------------------------- the Deep Vaults' side quests

/** The party goes after side quests only while it has this share of its Body left (the fallen's lost)... */
const SIDE_HURT = 0.5;
/**
 * ...and the Ash Tide has not reached this level (engine/tide.ts); else the main goal comes first
 * until it falls back below the level under it (it rises a little every round: without the margin
 * the party would turn back and forth between the side quest and the stair).
 */
const SIDE_TIDE = 3;
/** A champion is hunted only while the party has this share of its Body left. */
const CHAMPION_FIT = 0.75;
/** A hero with this share of their Body or less goes after none themselves: they stay with a fitter ally. */
const SIDE_WEAK = 1 / 3;
/** The party hurt or the tide high, a side quest's place this many steps away or less is still worth the detour. */
const SIDE_DETOUR = 16;
/** A vault's brazier pushes the tide back when lit: with the tide high (the party not hurt), worth a longer detour. */
const BRAZIER_DETOUR = 20;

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

/** The party is fit for side quests: `share` of its Body left (a fallen hero's counts as lost), the tide not high. */
function sideFit(s: GameState, tideHigh: boolean, share = SIDE_HURT): boolean {
  const company = s.heroes.filter((x) => !x.escaped);
  const body = company.reduce((n, x) => n + (onBoard(x) ? x.body : 0), 0);
  const max = company.reduce((n, x) => n + x.maxBody, 0);
  return !tideHigh && body > 0 && body >= max * share;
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

/**
 * Where hero h goes for the floor's side quests, or null (the main goal then). While the party is
 * fit: the prisoner (to free them) and, leading them, the stair; the relic's chest (or the secret
 * door shutting its room, to search for it), or where it was dropped; every brazier of a vault
 * still to light, then the vault's chest; the champion, while the party is in good shape. The
 * nearest reachable place first; one behind barred doors only when nothing is reachable (the
 * doors' own logic then opens the way). The party hurt or the tide high, only what lies a few steps
 * away (a vault's brazier a little farther, as it pushes the tide back, unless the party is hurt),
 * and the prisoner's leader heads for the stair as the main goal does. A hero
 * with nothing of their own to do (or too hurt) stays with the prisoner's leader, fit or not, so
 * the prisoner reaches the stair first; one too hurt otherwise stays with a fitter ally.
 */
function sideGoal(s: GameState, h: HeroState, tideHigh: boolean): [number, number] | null {
  if (!s.sidequests || s.collapse) return null;
  const open = openSidequests(s);
  const vault = vaultChest(s);
  if (!open.length && !vault) return null;
  const q = questOf(s);
  const fit = sideFit(s, tideHigh);
  // how far each place may be (fit: anywhere)
  const detour = fit ? 9999 : SIDE_DETOUR;
  const brazierDetour = fit ? 9999 : sideFit(s, false) ? BRAZIER_DETOUR : SIDE_DETOUR;
  const c = s.companion;
  // the prisoner led by somebody else: with them (never first on the stair, which would leave the prisoner behind)
  const led =
    q.objective.kind === 'escape' && open.some(([, d]) => d.kind === 'rescue') && c && c.freed && !c.escaped && c.leader !== h.id
      ? s.heroes.find((x) => x.id === c.leader && onBoard(x))
      : undefined;
  const escort = led ? escortGoal(s, h, led) : null;
  // too hurt: with the nearest fitter ally (rather than off to the stair, which would end the floor)
  if (weak(h)) {
    const near = s.heroes.filter((x) => onBoard(x) && x !== h && !weak(x)).sort((a, c) => Math.abs(a.x - h.x) + Math.abs(a.y - h.y) - Math.abs(c.x - h.x) - Math.abs(c.y - h.y))[0];
    return escort ?? (fit && near ? [near.x, near.y] : null);
  }
  const spots: Array<[number, number, number]> = [];
  for (const [, def] of open) {
    if (def.kind === 'rescue' && c && !c.escaped) {
      if (!c.freed || c.leader === null) spots.push([c.x, c.y, detour]);
      else if (c.leader === h.id) {
        if (!fit) continue;
        // the last floor's prisoner goes to the stair the company came by, which anyone may tread
        if (q.objective.kind !== 'escape') return q.start[0];
        // a floor left by its stair (unfit, the main goal takes them there): to a tile next to it
        // (stepping on it would leave the floor, failing the other side quests)
        const ring = stairRing(s, h);
        if (!ring.length) return q.exit!;
        spots.push(...ring.map(([x, y]): [number, number, number] => [x, y, detour]));
      }
    }
    if (def.kind === 'relic' && !s.heroes.some((x) => onBoard(x) && x.relic === def.relic)) {
      const drop = s.dropped.find((d) => d.relic === def.relic);
      const chest = s.chests.find((cc) => cc.relic === def.relic && !cc.opened);
      if (drop) spots.push([drop.x, drop.y, detour]);
      else if (chest) {
        const search = secretInto(s, chest.x, chest.y);
        // there already: it stays, to search (tryAction)
        if (search && search[0] === h.x && search[1] === h.y) return search;
        spots.push([...(search ?? [chest.x, chest.y]), detour]);
      }
    }
    if (def.kind === 'braziers') {
      for (const id of def.braziers ?? []) {
        const f = q.furniture[Number(id.slice(1))];
        if (!s.kindled.includes(id)) spots.push([f.x, f.y, brazierDetour]);
      }
    }
    if (def.kind === 'champion' && sideFit(s, false, CHAMPION_FIT)) {
      const m = s.monsters.find((mm) => mm.id === def.target && mm.alive);
      if (m) spots.push([m.x, m.y, detour]);
    }
  }
  if (vault) spots.push([vault.x, vault.y, detour]);
  for (const gates of fit ? [false, true] : [false]) {
    let best: [number, number] | null = null;
    let bestLen = 9999;
    for (const [x, y, far] of spots) {
      if (x === h.x && y === h.y) continue;
      const len = plan(s, h, x, y, gates).length;
      if (len && len <= far && len < bestLen) {
        bestLen = len;
        best = [x, y];
      }
    }
    if (best) return best;
  }
  return escort;
}

/**
 * Where a hero escorting the prisoner's leader goes: to the leader, or, the leader's way to the
 * stair shut by a door only a hand may open (a lock, a stuck door), to its far side (so they open it
 * with its key, or the door's own logic has them break it down: the leader may be the weaker arm,
 * waiting for them).
 */
function escortGoal(s: GameState, h: HeroState, led: HeroState): [number, number] {
  const [ex, ey] = questOf(s).exit!;
  if (plan(s, led, ex, ey).length) return [led.x, led.y];
  const bar = gateOn(s, led, plan(s, led, ex, ey, true));
  if (!bar || bar.portcullis || bar.rune) return [led.x, led.y];
  const sides: Array<[number, number]> = [
    [bar.x, bar.y],
    [bar.x + DX[bar.d], bar.y + DY[bar.d]],
  ];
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

function goalFor(s: GameState, h: HeroState, tideHigh = false): [number, number] | null {
  const vis = visibleOf(s);
  const q = questOf(s);
  const foes = s.monsters.filter((m) => monsterVisible(s, vis, m));
  // the place is collapsing: everyone runs for the exit
  if (s.collapse) return q.exit!;
  if (foes.length) {
    let best: [number, number] | null = null;
    let bestLen = 9999;
    for (const m of foes) {
      const p = plan(s, h, m.x, m.y);
      if (p.length && p.length < bestLen) {
        bestLen = p.length;
        best = [m.x, m.y];
      }
    }
    if (best && bestLen < 14) return best;
  }
  // a delve floor's side quests before its main goal (as far as the party's state allows)
  const side = sideGoal(s, h, tideHigh);
  if (side) return side;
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
      const l = leaderOf((x) => x.id === c.leader)!;
      return [l.x, l.y];
    }
    case 'retrieve': {
      const carrier = leaderOf((x) => x.relic === o.relic);
      if (carrier?.id === h.id) return q.exit!;
      if (carrier) return [carrier.x, carrier.y];
      const drop = s.dropped.find((d) => d.relic === o.relic);
      if (drop) return [drop.x, drop.y];
      const c = s.chests.find((cc) => cc.relic === o.relic)!;
      return [c.x, c.y];
    }
    case 'seal': {
      const left = s.props.filter((p) => !p.sealed && p.type === 'ward_altar');
      let best: [number, number] | null = null;
      let bestLen = 9999;
      for (const p of left) {
        const len = plan(s, h, p.x, p.y).length;
        if (len && len < bestLen) {
          bestLen = len;
          best = [p.x, p.y];
        }
      }
      return best;
    }
  }
}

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
    const sides = [
      [door.x, door.y],
      [door.x + DX[door.d], door.y + DY[door.d]],
    ].map(([x, y]) => plan(s, h, x, y));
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
  const weak = s.heroes.some((o) => onBoard(o) && o !== h && heroAtk(o) > heroAtk(h) && Math.abs(o.x - door.x) + Math.abs(o.y - door.y) <= 8);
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
  if (weak) return atDoor(door, h) ? aside() : toDoor(true);
  return bash() ?? toDoor();
}

function tryAction(run: BotRun): void {
  const s = run.state;
  const h = activeHero(s);
  // objective interactions first
  const inter = interactables(s, h);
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

  const hw = holyWaterTargets(s, h);
  const boss = s.monsters.find((m) => m.alive && m.boss);
  if (hw.length && boss && hw.includes(boss.id) && act(run, { a: 'holyWater', target: boss.id })) return;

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
      if (n > most && fireSafe(s, i % b.w, Math.floor(i / b.w), BELT_NUMBERS.flaskRadius)) {
        most = n;
        best = i;
      }
    }
    if (best >= 0 && act(run, { a: 'use', item: 'fire_flask', x: best % b.w, y: Math.floor(best / b.w) })) return;
  }

  const melee = meleeTargets(s, h);
  const targets = attackTargets(s, h);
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

  // offensive spells at the toughest visible foe
  for (const sp of heroSpells(h)) {
    if (canCast(s, h, sp.id)) continue;
    const def = SPELLS[sp.id];
    if (def.target === 'foe' && (def.dice || def.mindSave)) {
      const ids = spellTargets(s, h, sp.id);
      const foes = s.monsters.filter((m) => ids.includes(m.id));
      const t = foes.sort((a, c) => Number(c.boss) - Number(a.boss) || c.body - a.body)[0];
      if (t && (t.body >= 2 || t.boss) && act(run, { a: 'cast', spell: sp.id, target: t.id })) return;
    }
    if (def.target === 'tile') {
      const b = boardOfState(s);
      const vis = visibleOf(s);
      const r = def.radius ?? 0;
      // a tile with a foe in the blast and no barrel that would burn a hero
      const tiles = spellTargets(s, h, sp.id).filter((k) => {
        const x = Number(k) % b.w;
        const y = Math.floor(Number(k) / b.w);
        return s.monsters.some((m) => monsterVisible(s, vis, m) && Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) <= r) && fireSafe(s, x, y, r);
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
    const t = s.monsters.filter((m) => ids.includes(m.id)).sort((a, c) => Number(c.boss) - Number(a.boss) || c.body - a.body)[0];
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

function heroTurn(run: BotRun) {
  takeOffer(run);
  takeGrowth(run);
  let h = activeHero(run.state);
  if (h.body <= 2 && canDrink(run.state, h)) act(run, { a: 'drink' });
  if (meleeTargets(run.state, h).length) tryAction(run);
  if (run.state.phase !== 'heroes') return;
  act(run, { a: 'roll' });
  for (let k = 0; k < 10 && run.state.phase === 'heroes'; k++) {
    const s = run.state;
    h = activeHero(s);
    if (!onBoard(h) || h.turn.moveLeft <= 0) break;
    // fleeing a collapse, the hero does not stop to fight
    if (meleeTargets(s, h).length && !h.turn.acted && !s.collapse) break;
    const b0 = boardOfState(s);
    // done fighting: end the turn on a skeleton's bones, so they are crushed when they stir
    if (h.turn.acted && !s.collapse && toBones(run)) break;
    const loot = s.collapse ? -1 : lootStep(s, h);
    if (loot >= 0 && act(run, { a: 'move', x: loot % b0.w, y: Math.floor(loot / b0.w) })) continue;
    if (s.sidequests) run.tideHigh = tideHighNow(s, run.tideHigh ?? false);
    const goal = goalFor(s, h, run.tideHigh);
    if (!goal) break;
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
      // the way is barred by a portcullis: pull its lever, or walk to it
      const gate = gateOn(s, h, plan(s, h, goal[0], goal[1], true));
      const lever = gate && leverOf(s, gate.id);
      if (!lever) break;
      if (interactables(s, h).includes(lever.id)) {
        if (act(run, { a: 'interact', id: lever.id })) continue;
        break;
      }
      p = plan(s, h, lever.x, lever.y);
      if (!p.length) break;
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
    if (target < 0) break;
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

export function playQuest(questId: string, party: PartyHero[], seed: number, maxRounds = 60): BotRun {
  const q = questById(questId);
  const run: BotRun = { state: createGame(q, party, seed), events: [], actions: [] };
  let guard = 0;
  while (run.state.phase === 'heroes' && run.state.round <= maxRounds && guard++ < 5000) heroTurn(run);
  return run;
}

/** Gold spent on gear on reaching the quest of each order (one per quest: tested). */
export const KIT_BUDGET = [0, 300, 500, 700, 900, 1150, 1400, 1650, 1900, 2200];

/** The kit a sensible player would own when reaching quest `order`. */
export function kitFor(order: number): PartyHero[] {
  const plan: Array<[HeroState['cls'], ItemId]> = [
    ['sellsword', 'helm'],
    ['runesmith', 'helm'],
    ['sellsword', 'broadsword'],
    ['runesmith', 'short_sword'],
    ['ranger', 'helm'],
    ['sellsword', 'chain_mail'],
    ['arcanist', 'draught'],
    ['runesmith', 'buckler'],
    ['ranger', 'chain_mail'],
    ['arcanist', 'helm'],
    ['sellsword', 'buckler'],
    ['runesmith', 'chain_mail'],
  ];
  // what the company has spent on gear by then: rewards and finds, less the gold of the fallen
  // and what went on draughts (the quests before the 0.9 places kept the kits they were tuned with)
  let budget = KIT_BUDGET[Math.max(0, Math.min(KIT_BUDGET.length - 1, order))];
  let party = freshParty();
  for (const [cls, item] of plan) {
    const i = party.findIndex((p) => p.cls === cls);
    const p = { ...party[i], gold: 10000 };
    const after = buy(p, item);
    const cost = 10000 - after.gold;
    if (cost === 0 || cost > budget) continue;
    budget -= cost;
    party = party.map((pp, j) => (j === i ? { ...after, gold: 0 } : pp));
  }
  // a trinket from each boss felled on the way (the matron's in quest 1, the warden's in quest 5)
  const trinkets: Array<[number, HeroState['cls'], TrinketId]> = [
    [2, 'sellsword', 'bloodstone'],
    [6, 'ranger', 'quickdraw_glove'],
  ];
  for (const [from, cls, t] of trinkets) if (order >= from) party = party.map((p) => (p.cls === cls ? { ...p, trinket: t } : p));
  return party;
}

/** How the bot fares in quest q over seeds 1..n: win rate, heroes fallen per run, rounds per win. */
export function measureQuest(q: QuestDef, seeds: number): { win: number; deaths: number; rounds: number } {
  let wins = 0;
  let deaths = 0;
  let rounds = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const run = playQuest(q.id, kitFor(q.order), seed);
    if (run.state.phase === 'won') {
      wins++;
      rounds += run.state.round;
    }
    deaths += run.state.heroes.filter((h) => !h.alive).length;
  }
  return { win: wins / seeds, deaths: deaths / seeds, rounds: rounds / Math.max(1, wins) };
}
