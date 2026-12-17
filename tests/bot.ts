// A scripted party that plays quests through the real rules, used to prove
// every quest can be won and to measure the difficulty curve.

import { buy } from '../src/engine/campaign';
import { SPELLS } from '../src/content/spells';
import { QUESTS } from '../src/content/quests';
import { EDGE_OPEN, EDGE_WALL } from '../src/engine/board';
import { step } from '../src/engine/reducer';
import {
  activeHero,
  adjacentDoors,
  attackTargets,
  beltTargets,
  boardOfState,
  canCast,
  canDrink,
  canSearchTreasure,
  canUse,
  dreadLevel,
  flaskVictims,
  hazardous,
  heroSpells,
  holyWaterTargets,
  interactables,
  meleeTargets,
  monsterVisible,
  moveCost,
  onBoard,
  questOf,
  reachable,
  standable,
  spellTargets,
  visibleOf,
} from '../src/engine/queries';
import { createGame, freshParty } from '../src/engine/state';
import { Action, DX, DY, GameEvent, GameState, HeroState, ItemId, PartyHero } from '../src/engine/types';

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

/** What stepping on a hazard (embers, a vent about to erupt) weighs when planning. */
const HAZARD_COST = 6;

/**
 * Planning path over the map: doors count as passable (they can be opened), figures ignored;
 * water and rubble cost 2, embers and marked vents are walked round when it is not too far.
 */
function plan(s: GameState, h: HeroState, gx: number, gy: number): number[] {
  const b = boardOfState(s);
  const n = b.w * b.h;
  const prev = new Int32Array(n).fill(-2);
  const cost = new Int32Array(n).fill(-1);
  const start = h.y * b.w + h.x;
  const goal = gy * b.w + gx;
  const found = new Set(s.traps.filter((t) => t.found && !t.spent).map((t) => t.y * b.w + t.x));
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
        }
        const ni = (y + DY[d]) * b.w + x + DX[d];
        if (ni !== goal && (!standable(s, b, ni) || found.has(ni))) continue;
        const c = k + moveCost(s, ni) + (hazardous(s, ni) ? HAZARD_COST : 0);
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
    case 'slay': {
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

  // a fire flask where it burns two foes or more
  if (!canUse(s, h, 'fire_flask')) {
    const b = boardOfState(s);
    const vis = visibleOf(s);
    let best = -1;
    let most = 1;
    for (const key of beltTargets(s, h, 'fire_flask')) {
      const i = Number(key);
      const n = flaskVictims(s, i % b.w, Math.floor(i / b.w)).filter((m) => vis[m.y * b.w + m.x]).length;
      if (n > most) {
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

  // push the Ash Tide back: kindle a brazier within reach, burn lantern oil when it runs high
  const brazier = inter.find((id) => /^f\d+$/.test(id));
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
      const tiles = spellTargets(s, h, sp.id);
      if (tiles.length) {
        const b = boardOfState(s);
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

/** The nearest loot pile the hero can reach this turn, when no foe is in sight (-1: none). */
function lootStep(s: GameState, h: HeroState): number {
  if (!s.loot.length) return -1;
  const b = boardOfState(s);
  const vis = visibleOf(s);
  if (s.monsters.some((m) => monsterVisible(s, vis, m))) return -1;
  const reach = reachable(s, h.id);
  let best = -1;
  let bestLen = 9999;
  for (const l of s.loot) {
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

function heroTurn(run: BotRun) {
  let h = activeHero(run.state);
  if (h.body <= 2 && canDrink(run.state, h)) act(run, { a: 'drink' });
  if (meleeTargets(run.state, h).length) tryAction(run);
  if (run.state.phase !== 'heroes') return;
  act(run, { a: 'roll' });
  for (let k = 0; k < 10 && run.state.phase === 'heroes'; k++) {
    const s = run.state;
    h = activeHero(s);
    if (!onBoard(h) || h.turn.moveLeft <= 0) break;
    if (meleeTargets(s, h).length && !h.turn.acted) break;
    const b0 = boardOfState(s);
    const loot = lootStep(s, h);
    if (loot >= 0 && act(run, { a: 'move', x: loot % b0.w, y: Math.floor(loot / b0.w) })) continue;
    const goal = goalFor(s, h);
    if (!goal) break;
    const p = plan(s, h, goal[0], goal[1]);
    if (!p.length) break;
    const b = boardOfState(s);
    // a closed door on the next edge: open it
    const doors = adjacentDoors(s, h);
    const nx = p[0] % b.w;
    const ny = Math.floor(p[0] / b.w);
    const d = [0, 1, 2, 3].find((dd) => h.x + DX[dd] === nx && h.y + DY[dd] === ny)!;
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
        target = p[i];
        break;
      }
    }
    if (target < 0) break;
    if (!act(run, { a: 'move', x: target % b.w, y: Math.floor(target / b.w) })) break;
  }
  if (run.state.phase === 'heroes' && onBoard(activeHero(run.state)) && !activeHero(run.state).turn.acted) {
    tryAction(run);
  }
  // a free cleave
  const after = activeHero(run.state);
  if (run.state.phase === 'heroes' && after.turn.cleave === 1) {
    const m = meleeTargets(run.state, after)[0];
    if (m) act(run, { a: 'attack', target: m.id });
  }
  if (run.state.phase === 'heroes') act(run, { a: 'end' });
}

export function playQuest(questId: string, party: PartyHero[], seed: number, maxRounds = 60): BotRun {
  const q = QUESTS.find((qq) => qq.id === questId)!;
  const run: BotRun = { state: createGame(q, party, seed), events: [], actions: [] };
  let guard = 0;
  while (run.state.phase === 'heroes' && run.state.round <= maxRounds && guard++ < 5000) heroTurn(run);
  return run;
}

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
  const earned = QUESTS.slice(0, order).reduce((t, q) => t + q.reward, 0);
  // the heroes also find about this much gold per quest in chests and cards
  let budget = earned + order * 200;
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
  return party;
}
