// A scripted party that plays quests through the real rules, used to prove
// every quest can be won and to measure the difficulty curve.

import { buy } from '../src/engine/campaign';
import { BELT_NUMBERS } from '../src/content/items';
import { SPELLS } from '../src/content/spells';
import { questById } from '../src/content/quests';
import { EDGE_OPEN, EDGE_WALL } from '../src/engine/board';
import { lineOfSight } from '../src/engine/los';
import { step } from '../src/engine/reducer';
import {
  activeHero,
  adjacentDoors,
  attackTargets,
  barrelBlast,
  beltTargets,
  boardOfState,
  brazierIndex,
  canCast,
  canDrink,
  canSearchTreasure,
  canUse,
  chandelierVictims,
  dreadLevel,
  flaskVictims,
  hazardous,
  heroSpells,
  holyWaterTargets,
  interactables,
  meleeTargets,
  monsterVisible,
  moveCost,
  leverOf,
  onBoard,
  pieceById,
  pieceTargets,
  questOf,
  reachable,
  standable,
  spellTargets,
  terrainAt,
  visibleOf,
} from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import { gainOptions, pendingPicks, statPicks } from '../src/engine/growth';
import type { Board } from '../src/engine/board';
import { Action, DX, DY, Gain, GameEvent, GameState, GROWTH_STATS, GrowthStat, HeroClass, HeroState, ItemId, PartyHero, QuestDef, TrinketId } from '../src/engine/types';

/** The direction (0-3) from tile `from` to the neighbouring tile `to`. */
const dirTo = (b: Board, from: number, to: number) => [0, 1, 2, 3].find((d) => from + DY[d] * b.w + DX[d] === to)!;

export interface BotRun {
  state: GameState;
  events: GameEvent[];
  actions: Action[];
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
/** What wading weighs on top of its movement where rising water chills (a flood trigger with `chill`). */
const WADE_COST = 1;

/**
 * Planning path over the map: doors count as passable (they can be opened), figures ignored;
 * water and rubble cost 2, embers and marked vents are walked round when it is not too far.
 * A closed portcullis blocks the way unless `gates` (when looking for a lever to pull).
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
        }
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (ni !== goal && (!standable(s, b, ni) || found.has(ni))) continue;
        const c =
          k + moveCost(s, ni) + (hazardous(s, ni) ? HAZARD_COST : 0) + (s.cracks.includes(ni) ? CRACK_COST : 0) + (chill && terrainAt(s, ni % b.w, Math.floor(ni / b.w)) === 'water' ? chill : 0);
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

function goalFor(s: GameState, h: HeroState): [number, number] | null {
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

/** The first closed portcullis a path crosses (from the hero's tile), or undefined. */
function gateOn(s: GameState, h: HeroState, p: number[]) {
  const b = boardOfState(s);
  let cur = h.y * b.w + h.x;
  for (const i of p) {
    const d = dirTo(b, cur, i);
    const e = b.edge[cur * 4 + d];
    if (e >= 0 && s.doors[e].portcullis && !s.doors[e].open) return s.doors[e];
    cur = i;
  }
  return undefined;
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
      (o.kind === 'retrieve' && s.chests.some((c) => c.id === id && c.relic))
  );
  if (priority && act(run, { a: 'interact', id: priority })) return;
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

  const chest = inter.find((id) => s.chests.some((c) => c.id === id));
  if (chest && h.body > 2 && act(run, { a: 'interact', id: chest })) return;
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
  let best = -1;
  let bestLen = 9999;
  for (const l of [...s.loot, ...s.bones]) {
    const i = l.y * b.w + l.x;
    const p = reach.get(i);
    // not over embers or a vent for a handful of coins
    if (p && p.length < bestLen && !hazardsOn(s, p)) {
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
  const i = s.bones.map((o) => o.y * b.w + o.x).find((k) => reach.has(k) && !hazardsOn(s, reach.get(k)!));
  return i !== undefined && act(run, { a: 'move', x: i % b.w, y: Math.floor(i / b.w) });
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
    const goal = goalFor(s, h);
    if (!goal) break;
    let p = plan(s, h, goal[0], goal[1]);
    if (!p.length) {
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
    let target = -1;
    for (let i = p.length - 1; i >= 0; i--) {
      const walk = reach.get(p[i]);
      // never over more embers or vents than the plan itself crosses
      if (walk && hazardsOn(s, walk) <= hazardsOn(s, p.slice(0, i + 1))) {
        // rather not end the walk on ground about to fall
        if (target < 0) target = p[i];
        if (!s.cracks.includes(p[i])) {
          target = p[i];
          break;
        }
      }
    }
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
