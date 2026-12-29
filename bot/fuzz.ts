// The random player: any legal action, drawn from the same queries the interface asks, and what must
// hold after every one of them. tests/fuzz.test.ts plays a few games, scripts/dev/fuzz.ts as many as
// asked. A game is fully given by its id and seed, so what it finds can be played again.

import { BLESSING_IDS } from '../src/content/blessings';
import { BOND, PAIR_IDS } from '../src/content/bonds';
import { delveId, isDelve, type DelveSize } from '../src/content/delve/spec';
import { FINDS, type FindId } from '../src/content/finds/finds';
import { FIND_SLOTS } from '../src/content/finds/powers';
import { CHAPTERS, questById } from '../src/content/quests';
import { SKILLS } from '../src/content/skills';
import { SPELLS } from '../src/content/spells';
import { BELT_TARGET } from '../src/content/items';
import { HEROES } from '../src/content/heroes';
import { placeQuestId, wildId, WILDS } from '../src/content/world/ids';
import { WORLD_QUESTS } from '../src/content/world/quests';
import { regionOfQuest } from '../src/content/world/regions';
import { questBonds } from '../src/engine/bonds';
import { CAMPAIGN, classTalents } from '../src/content/growth';
import { OATH_IDS } from '../src/content/reckoning';
import { TROPHY } from '../src/content/trophies';
import { PASTS } from '../src/content/world/echoes';
import { foePlans } from '../src/engine/ai';
import { cloneState } from '../src/engine/clone';
import { previewAttack, previewMet, previewSpell } from '../src/engine/combatPreview';
import { newCampaign, finishQuest } from '../src/engine/campaign';
import { receiveFind } from '../src/engine/finds/carry';
import { canUseFind, findTargets, useRule } from '../src/engine/finds/targets';
import { holds } from '../src/engine/folk';
import { gainOptions, pendingPicks, raised } from '../src/engine/growth';
import { guardBlock, guardTiles } from '../src/engine/guard';
import { buyError, sellable } from '../src/engine/market';
import {
  activeHero, adjacentDoors, attackTargets, bashTargets, beltTargets, boardOfState, canDrink, canSearchTraps, canSearchTreasure, canUse, canUseSkill, disarmable, holyWaterTargets,
  interactTargets, onBoard, pieceTargets, questOf, reachable, standable,
} from '../src/engine/queries';
import { step } from '../src/engine/reducer';
import { skillTargets } from '../src/engine/skills';
import { canCast, heroSpells, spellTargets } from '../src/engine/spells';
import { createGame } from '../src/engine/state';
import { folkNear, greeting, nodeOf, replies, speakers, talkFacts, talksOf } from '../src/engine/talk';
import { tradersNear } from '../src/engine/trade';
import { omenTiles } from '../src/engine/traits/omens';
import { canTravel } from '../src/engine/travel';
import { BELT_ITEMS, DELVE_MUTATORS, DIFFICULTIES, RISE_STATS, type Action, type GameEvent, type GameState, type HeroState } from '../src/engine/types';
import { rng } from '../src/lib/math';
import { kitFor } from './bot';

export type Rand = () => number;
export const pick = <T>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)];

/** Every kind of thing the hero may do now, a few of each (the interface offers no others). */
function legalActions(s: GameState, r: Rand): Action[][] {
  if (s.phase !== 'heroes') return [];
  const out: Action[][] = [[{ a: 'end' }]];
  const b = boardOfState(s);
  const h = activeHero(s);
  const xy = (i: number | string) => ({ x: Number(i) % b.w, y: Math.floor(Number(i) / b.w) });
  const add = (list: Action[]) => list.length && out.push(list);
  add(s.heroes.filter((o) => onBoard(o) && !o.turn.done && o !== h).map((o) => ({ a: 'select', hero: o.id })));
  if (onBoard(h) && !h.turn.done && h.turn.rolled === null) add([{ a: 'roll' }]);
  add([...reachable(s, h.id).keys()].map((i) => ({ a: 'move', ...xy(i) })));
  add(adjacentDoors(s, h).map((id) => ({ a: 'door', id })));
  add(bashTargets(s, h).map((id) => ({ a: 'bash', id })));
  if (!guardBlock(s, h)) add([{ a: 'guard' }]);
  add([...attackTargets(s, h).map((m) => m.id), ...pieceTargets(s, h)].map((target) => ({ a: 'attack', target })));
  /** One action for each thing it may be aimed at. */
  const aimed = (kind: 'self' | 'foe' | 'ally' | 'tile', targets: string[]) =>
    kind === 'self' ? (targets.length ? [{}] : []) : targets.map((t) => (kind === 'tile' ? xy(t) : { target: t }));
  add(heroSpells(h).flatMap((sp) => (canCast(s, h, sp.id) ? [] : aimed(SPELLS[sp.id].target, spellTargets(s, h, sp.id)).map((to): Action => ({ a: 'cast', spell: sp.id, ...to })))));
  if (canUseSkill(s, h)) add(aimed(SKILLS[HEROES[h.cls].skill].target, skillTargets(s, h)).map((to) => ({ a: 'skill', ...to })));
  add(BELT_ITEMS.flatMap((item) => (canUse(s, h, item) ? [] : aimed(BELT_TARGET[item], beltTargets(s, h, item)).map((to): Action => ({ a: 'use', item, ...to })))));
  add(h.finds.pack.flatMap(({ id }) => (canUseFind(s, h, id) ? [] : aimed(useRule(id)!.aim, findTargets(s, h, id)).map((to): Action => ({ a: 'useFind', find: id, ...to })))));
  if (!canSearchTreasure(s, h)) add([{ a: 'searchTreasure' }]);
  if (!canSearchTraps(s, h)) add([{ a: 'searchTraps' }]);
  add(disarmable(s, h).map((trap) => ({ a: 'disarm', trap })));
  add(interactTargets(s, h).map(({ id }) => ({ a: 'interact', id })));
  if (canDrink(s, h)) add([{ a: 'drink' }]);
  add(holyWaterTargets(s, h).map((target) => ({ a: 'holyWater', target })));
  if (s.offer) add([null, ...s.offer.options].map((trinket) => ({ a: 'pick', trinket })));
  for (const o of s.heroes) if (o.alive && pendingPicks(o)) add(gainOptions(o).map((gain) => ({ a: 'grow', hero: o.id, gain })));
  add(tradersNear(s, b, h).flatMap((t) => [
    ...t.stock.flatMap((o, offer): Action[] => (buyError(h, o) ? [] : [{ a: 'buy', hero: h.id, trader: t.id, offer }])),
    ...sellable(h).map(({ goods }): Action => ({ a: 'sell', hero: h.id, trader: t.id, goods })),
  ]));
  add(folkNear(s, b, h).flatMap((f) => {
    const nodes = talksOf(questOf(s), f.id);
    const facts = talkFacts(s);
    const first = greeting(nodes, facts);
    if (!first) return [];
    // their first words, and what these lead to
    const said = [first, ...replies(first, facts, speakers(s)).flatMap((x) => nodeOf(nodes, x.to ?? '') ?? [])].filter((n) => holds(n.when, facts));
    return said.flatMap((node) => replies(node, facts, speakers(s)).filter((x) => !x.cost || h.gold >= x.cost).map((x): Action => ({ a: 'talk', hero: h.id, folk: f.id, node: node.id, reply: x.id })));
  }));
  if (questById(s.questId).peaceful) add([{ a: 'depart' }]);
  // these two may be refused (nothing known that way, a find the hero cannot do without)
  if (canTravel(s)) add([0, 1, 2].map(() => ({ a: 'travel', hero: h.id, ...xy(Math.floor(r() * s.explored.length)) })));
  add(gearActions(s, h));
  return out;
}

const gearActions = (s: GameState, h: HeroState): Action[] => {
  const carried = [...h.finds.spare, ...h.finds.pack.map((p) => p.id)];
  return [
    ...h.finds.spare.map((find): Action => ({ a: 'wearFind', hero: h.id, find })),
    ...FIND_SLOTS.filter((slot) => h.finds.worn[slot]).map((slot): Action => ({ a: 'shedFind', hero: h.id, slot })),
    ...s.heroes.filter((o) => o !== h && onBoard(o)).flatMap((o) => carried.map((find): Action => ({ a: 'giveFind', hero: h.id, to: o.id, find }))),
  ];
};

/** How often a kind of action is drawn; one that ends the turn or only shuffles gear, seldom. */
const WEIGHT: Partial<Record<Action['a'], number>> = { end: 0.4, select: 0.3, move: 5, door: 6, roll: 6, attack: 6, interact: 4, travel: 0.8, wearFind: 0.2, depart: 0.02, guard: 0.5 };

export function randomAction(s: GameState, r: Rand): Action | null {
  const kinds = legalActions(s, r);
  // a hero who acted and walked ends the turn
  const w = kinds.map((k) => WEIGHT[k[0].a] ?? 1);
  let at = r() * w.reduce((a, c) => a + c, 0);
  const list = kinds[w.findIndex((x) => (at -= x) < 0)] ?? kinds[0];
  if (!list) return null;
  // walks go towards what nobody has seen, half the time
  if (list[0].a === 'move' && r() < 0.5) {
    const b = boardOfState(s);
    const moves = list as Array<Extract<Action, { a: 'move' }>>;
    const edge = moves.filter(({ x, y }) => b.edge.slice((y * b.w + x) * 4, (y * b.w + x) * 4 + 4).some((e) => e >= 0 && !s.doors[e].open));
    if (edge.length) return pick(r, edge);
  }
  return pick(r, list);
}

/** The kinds of action the rules may refuse though the interface offers them (with a message). */
const REFUSABLE = new Set(['travel', 'wearFind', 'shedFind', 'giveFind']);
/** What a piece is offered for all the same, so that using it tells why not (queries.ts `PIECE_USE`). */
const EXPLAINED = new Set(['err.onBridge', 'err.noDarkRoom', 'err.offeringGold', 'err.ladderBlocked']);

/** Every number a real one, nothing undefined (a save would drop it). */
export function badValue(v: unknown, at: string): string | null {
  if (typeof v === 'number') return Number.isFinite(v) ? null : `${at} is ${v}`;
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? `${at} is a function` : null;
  for (const k in v) {
    const bad = badValue((v as Record<string, unknown>)[k], `${at}.${k}`);
    if (bad) return bad;
  }
  return null;
}

/** What is wrong with a state between two actions; empty when it is sound. */
export function flaws(s: GameState): string[] {
  const out: string[] = [];
  const b = boardOfState(s);
  const bad = badValue(s, 'state');
  if (bad) out.push(bad);
  const figures = [
    ...s.heroes.filter(onBoard).map((h) => ({ who: h.id as string, x: h.x, y: h.y })),
    ...s.monsters.filter((m) => m.alive).map((m) => ({ who: m.id, x: m.x, y: m.y })),
    ...(s.companion && !s.companion.escaped ? [{ who: 'companion', x: s.companion.x, y: s.companion.y }] : []),
  ];
  const held = new Map<number, string>();
  // a won quest carries out those who are down from where they lie
  if (s.phase === 'heroes')
    for (const f of figures) {
      const i = f.y * b.w + f.x;
      if (held.has(i)) out.push(`${f.who} and ${held.get(i)} both stand on (${f.x},${f.y})`);
      held.set(i, f.who);
      if (!(f.x >= 0 && f.y >= 0 && f.x < b.w && f.y < b.h && standable(s, b, i))) out.push(`${f.who} stands on (${f.x},${f.y}), where nobody can`);
    }
  for (const h of s.heroes) {
    if (h.alive && !(h.body >= 1 && h.body <= h.maxBody)) out.push(`${h.id} is up with ${h.body}/${h.maxBody} Body`);
    if (h.alive && h.downed !== undefined) out.push(`${h.id} is up and down`);
    if (!h.alive && h.body !== 0) out.push(`${h.id} is down with ${h.body} Body`);
    if (h.escaped && !h.alive) out.push(`${h.id} escaped and fell`);
    for (const k of ['gold', 'draughts', 'holyWater', 'trapKits', 'mind', 'ward'] as const) if (h[k] < 0 || !Number.isInteger(h[k])) out.push(`${h.id} has ${h[k]} ${k}`);
    for (const [k, n] of Object.entries(h.belt)) if (n < 0) out.push(`${h.id} has ${n} ${k}`);
    if (h.turn.moveLeft < 0) out.push(`${h.id} has ${h.turn.moveLeft} steps`);
    for (const p of h.finds.pack) if (p.left < 1) out.push(`${h.id} keeps a spent ${p.id}`);
  }
  for (const m of s.monsters) {
    if (m.alive && !(m.body >= 1 && m.body <= m.maxBody)) out.push(`${m.id} is alive with ${m.body}/${m.maxBody} Body`);
    if (m.omen && !(m.alive && m.boss && m.omen.left > 0 && m.omen.due >= s.round)) out.push(`${m.id} prepares a move it cannot make: ${JSON.stringify(m.omen)}`);
    if (m.boss && m.frozen) out.push(`${m.id}, a boss, is frozen`);
    if (m.atk < 0 || m.def < 0) out.push(`${m.id} has ${m.atk} attack and ${m.def} defence dice`);
  }
  if (new Set(s.monsters.map((m) => m.id)).size !== s.monsters.length) out.push('two monsters share an id');
  if (s.dread < 0) out.push(`the tide is ${s.dread}`);
  if (s.phase === 'heroes') {
    const h = activeHero(s);
    if (!onBoard(h) || h.turn.done) out.push(`it is the turn of ${h.id}, who has none`);
  }
  if (s.phase === 'enemies') out.push('the foes never finished');
  return out;
}

/** Everything the board tells of what may come is asked: it may neither throw nor change the state (which is frozen). */
function forecast(s: GameState) {
  const b = boardOfState(s);
  for (const p of foePlans(s)) if (p.met) previewMet(s, p.id, p.met);
  for (const m of s.monsters) omenTiles(s, m);
  const h = activeHero(s);
  guardTiles(s, b, h);
  for (const m of attackTargets(s, h)) {
    const p = previewAttack(s, h.id, m.id)!;
    if (!(p.killChance >= 0 && p.killChance <= 1.000001 && p.avgDamage >= 0)) throw new Error(`odds of ${JSON.stringify(p)}`);
  }
  for (const sp of heroSpells(h)) if (SPELLS[sp.id].target === 'foe') for (const id of spellTargets(s, h, sp.id)) previewSpell(s, h.id, sp.id, id);
}

/** Nobody who is dead or gone strikes or walks, told by the events of one action. */
function ghosts(before: GameState, events: readonly GameEvent[]): string[] {
  const out: string[] = [];
  const gone = new Set<string>([...before.monsters.filter((m) => !m.alive).map((m) => m.id), ...before.heroes.filter((h) => !onBoard(h)).map((h) => h.id as string)]);
  const id = (a: { kind: string; id?: string }) => a.id ?? a.kind;
  for (const e of events) {
    if (e.t === 'death' || e.t === 'escape') gone.add(id(e.who));
    else if (e.t === 'down') gone.add(e.hero);
    else if (e.t === 'raise') gone.delete(e.hero);
    else if (e.t === 'rise' || e.t === 'spawn' || (e.t === 'trait' && e.trait === 'second')) gone.delete(e.id);
    else if (e.t === 'step' && gone.has(id(e.who))) out.push(`${id(e.who)} walks, dead or gone`);
    else if (e.t === 'attack' && gone.has(id(e.from))) out.push(`${id(e.from)} strikes, dead or gone`);
    else if (e.t === 'attack' && gone.has(id(e.to))) out.push(`${id(e.to)} is struck, dead or gone`);
  }
  return out;
}

export const freeze = <T>(v: T): T => {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const k in v) freeze(v[k]);
  }
  return v;
};

/** Actions nobody may take: refused, never a crash. */
const nonsense = (s: GameState, r: Rand): Action =>
  pick<() => Action>(r, [
    () => ({ a: 'move', x: Math.floor(r() * 400) - 100, y: Math.floor(r() * 400) - 100 }),
    () => ({ a: 'attack', target: pick(r, s.monsters)?.id ?? 'nobody' }),
    () => ({ a: 'cast', spell: pick(r, Object.values(SPELLS)).id, x: -1, y: 3 }),
    () => ({ a: 'interact', id: 'c1' }),
    () => ({ a: 'door', id: pick(r, s.doors)?.id ?? 'd1' }),
    () => ({ a: 'useFind', find: pick(r, Object.keys(FINDS)) as FindId, x: 1, y: 1 }),
    () => ({ a: 'giveFind', hero: s.active, to: pick(r, s.heroes).id, find: pick(r, Object.keys(FINDS)) as FindId }),
    () => ({ a: 'travel', hero: pick(r, s.heroes).id, x: Math.floor(r() * 300) - 100, y: -2 }),
    () => ({ a: 'skill', x: 0, y: 0 }),
    () => ({ a: 'buy', hero: s.active, trader: 't1', offer: 99 }),
    () => ({ a: 'pick', trinket: null }),
  ])();

export interface FuzzGame {
  questId: string;
  seed: number;
}

export interface FuzzResult {
  steps: number;
  end: GameState;
  /** What went wrong first, and the action after which it did. */
  flaw?: string;
  /** What was done, by kind. */
  done: Record<string, number>;
  actions: Action[];
}

/** What a company may remember as it sets out: one of Harrow Vale's pasts, or anything that people say and echoes answer in another land. */
function pastOf(questId: string, r: Rand): readonly string[] {
  const vale = PASTS[pick(r, ['none', 'good', 'other'] as const)];
  const land = regionOfQuest(questId);
  if (!land || land.id === 'vale') return vale;
  const said = Object.values(land.talks).flatMap((nodes) => nodes.flatMap((n) => n.replies.flatMap((x) => x.facts ?? [])));
  const often = r();
  return [...new Set([...said, ...land.echoes.flatMap((e) => e.when?.has ?? [])])].filter(() => r() < often);
}

/** The start of game `g`: the company, its goods and the rules in force all come from the seed. */
function fuzzStart({ questId, seed }: FuzzGame): GameState {
  const r = rng(seed * 7127 + 11);
  const q = questById(questId);
  const party = kitFor(Math.floor(r() * 11), seed);
  // more finds and tools than a campaign gives, so that every rule comes up
  const finds = Object.keys(FINDS) as FindId[];
  for (const h of party) {
    for (let k = 0; k < 3; k++) receiveFind(h, pick(r, finds));
    for (const it of BELT_ITEMS) if (r() < 0.4) h.belt[it] = (h.belt[it] ?? 0) + 1;
    // any of their talents, a capstone without the two before it too
    h.talents = classTalents(h.cls).filter((id) => h.talents?.includes(id) || r() < 0.3);
    const more = pick(r, RISE_STATS);
    if (raised({ rises: h.rises }, more) < CAMPAIGN.cap[more]) h.rises = [...(h.rises ?? []), more];
  }
  const cycle = 1 + Math.floor(r() * 5);
  const some = r() < 0.5;
  const s = createGame(q, party, seed, {
    difficulty: pick(r, DIFFICULTIES),
    ...(some ? { mutators: DELVE_MUTATORS.filter(() => r() < 0.5) } : {}),
    ...(r() < 0.4 ? { blessing: pick(r, BLESSING_IDS) } : {}),
    ...(seed % 2 ? { bonds: questBonds({ points: Object.fromEntries(PAIR_IDS.map((p, i) => [p, BOND.ranks[(seed + i) % 3]])), told: {} }) } : {}),
    ...(cycle > 1 && !isDelve(questId) ? { cycle, oaths: OATH_IDS.filter(() => r() < 0.3) } : {}),
    facts: pastOf(questId, r),
    hunt: pick(r, [0, 2, TROPHY.quest]),
  });
  // a random player dies young: most companies are sturdier than they should be
  if (r() < 0.75) for (const h of s.heroes) h.body = h.maxBody = 30;
  return s;
}

/** What a value holds, whatever the order of its fields (one emptied and filled again keeps its place, but not through a save). */
export const content = (v: unknown) =>
  JSON.stringify(v, (_, o: unknown) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))) : o));

/** The first place where two values differ, and how. */
export function unlike(a: unknown, b: unknown, at = ''): string | null {
  if (content(a) === content(b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object')
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = unlike((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`);
      if (found) return found;
    }
  return `${at} ${JSON.stringify(a)} became ${JSON.stringify(b)}`;
}

/** Plays game `g` at random for at most `steps` actions and stops at the first flaw. `load`: reads a stored game as the app does (null: refused). */
export function fuzz(g: FuzzGame, steps: number, load: (s: GameState) => GameState | null = (s) => s): FuzzResult {
  const r = rng(g.seed * 104729 + 3);
  let s = freeze(fuzzStart(g));
  const res: FuzzResult = { steps: 0, end: s, done: {}, actions: [] };
  const fail = (flaw: string) => ({ ...res, end: s, flaw });
  const first = flaws(s);
  if (first.length) return fail(`at the start: ${first.join('; ')}`);
  while (res.steps < steps && s.phase === 'heroes') {
    const act = randomAction(s, r);
    if (!act) return fail('nothing to do and no end');
    const said = JSON.stringify(act);
    res.actions.push(act);
    let next;
    try {
      next = step(s, act);
    } catch (e) {
      return fail(`${said} throws ${(e as Error).stack}`);
    }
    if (next.error) {
      if (!REFUSABLE.has(act.a) && !EXPLAINED.has(next.error)) return fail(`${said} is offered and refused: ${next.error}`);
      if (next.state !== s || next.events.length) return fail(`${said} is refused and changes something`);
    }
    res.done[act.a] = (res.done[act.a] ?? 0) + 1;
    res.steps++;
    // a game loaded from its save goes on the same
    if (r() < 0.1) {
      const saved = load(JSON.parse(JSON.stringify(s)) as GameState);
      if (!saved) return fail(`${said}: the save before it is refused`);
      if (content(saved) !== content(s)) return fail(`${said}: the save before it opens as another game: ${unlike(s, saved)}`);
      const again = step(saved, act);
      if (content(again) !== content(next)) return fail(`${said} goes another way after a save`);
      if (content(cloneState(saved)) !== content(s)) return fail(`${said} changes the state it is given`);
      try {
        forecast(s);
      } catch (e) {
        return fail(`the forecast before ${said} throws ${(e as Error).stack}`);
      }
      const odd = nonsense(s, r);
      try {
        const no = step(s, odd);
        if (no.error ? no.state !== s : flaws(no.state).length) return fail(`${JSON.stringify(odd)} is let through: ${flaws(no.state).join('; ')}`);
      } catch (e) {
        return fail(`${JSON.stringify(odd)} throws ${(e as Error).stack}`);
      }
    }
    const wrong = ghosts(s, next.events);
    s = res.end = freeze(next.state);
    wrong.push(...flaws(s));
    if (wrong.length) return fail(`after ${said}: ${wrong.join('; ')}`);
  }
  // the campaign takes the end of any quest
  if (s.phase !== 'heroes') {
    const c = finishQuest(newCampaign(), s, 100);
    const bad = badValue(c, 'campaign');
    if (bad) return fail(bad);
  }
  return res;
}

/** Game number `n` of the fuzzer: every written quest of every land, delve floor, place and ambush comes round. */
export function fuzzGame(n: number): FuzzGame {
  const r = rng(n * 31 + 5);
  const kind = n % 4;
  if (kind === 0) return { questId: pick(r, [...CHAPTERS.keys()]), seed: n };
  if (kind === 1) {
    const floors = 1 + Math.floor(r() * 3);
    return { questId: delveId({ size: pick<DelveSize>(r, ['long', 'long', 'long', 'vast']), floors, floor: Math.floor(r() * floors), seed: 1 + Math.floor(n / 4) }), seed: n };
  }
  if (kind === 2) return { questId: wildId(pick(r, WILDS), 1 + Math.floor(r() * 9), n), seed: n };
  const place = pick(r, [...WORLD_QUESTS.values()]);
  return { questId: placeQuestId(place.id, Math.max(place.order, 1 + Math.floor(r() * 9)), r() < 0.3), seed: n };
}
