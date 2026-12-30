// The enemy phase. Every aware monster acts in order: a frozen one thaws and
// skips (a boss is only ever pinned: hold.ts), a monster next to a hero strikes, a caster shoots when it has a line,
// the rest walk (speed + 1d6) as close as the corridors allow, then strike.
// Water and rubble cost 2 to enter, monsters never walk over embers or into a chasm,
// and the Ash Tide makes them walk further and strike harder (content/dread.ts).
// Some kinds have their ways (flags in content/monsters.ts, numbers in its BEHAVIOUR): a
// skeleton's bones rise once at the start of the phase, a hound bites harder when a packmate also
// touches its prey and seeks such a place, a cultist with no hero next to it may begin a ritual
// and completes it next turn unless wounded; a swift elite walks further. The later kinds have
// theirs in foeWays.ts (a weaver's web, a wraith drifting through doors, a hulk's throw, a pack
// leader), the catalogue's creatures in traits/.
// A hero inside a smoke cloud is struck only by a foe already next to them: nobody
// shoots them or walks to them (with every hero hidden, the foes hold still).
// A hero on guard meets a foe on its way (guard.ts): stopped there, it strikes whom it can reach.

import { ELITE } from '../content/elites';
import { BEHAVIOUR, MONSTERS } from '../content/monsters';
import { lineOfSight } from './los';
import { cheapest, costed, stepsTo, type BfsResult } from './path';
import {
  boardOfState,
  companionAt,
  heroAt,
  monsterById,
  monsterVisible,
  inSmoke,
  monsterAt,
  monsterAttackBonus,
  monsterWalkBonus,
  moveCost,
  onBoard,
  pinned,
  questOf,
  standable,
  terrainRule,
  touching,
  visibleOf,
} from './queries';
import { finalDeath, resolveAttack } from './combat';
import type { Ctx } from './ctx';
import { afterBlow, castWeb, ghostDoors, leaderDice, webTarget } from './foeWays';
import { hasTalent } from './growth';
import { meet, meeting, walksOn } from './guard';
import { gatherAt } from './loot';
import { afterWound, leaveTrail, plannedPower, skims, traitTurn } from './traits/active';
import { plotOmen } from './traits/omens';
import { foeDice, traitsOf } from './traits/passive';
import { checkLoss } from './outcome';
import { d6, next } from './rng';
import { prisonerPeril } from './sidequest';
import { spawnNear } from './spawn';
import { eruptVents, fallMasonry } from './tide';
import { DoorState, GameState, HeroClass, HeroState, MonsterState, MonsterType } from './types';
import { feralPrey, feralTurn } from './tools';
import { changeDread, setTerrainTiles } from './world';

export function runEnemyPhase(ctx: Ctx) {
  const { s } = ctx;
  s.phase = 'enemies';
  ctx.ev.push({ t: 'phase', phase: 'enemies', round: s.round });
  riseBones(ctx);
  eruptVents(ctx);
  fallMasonry(ctx);
  checkLoss(ctx);
  if (s.phase !== 'enemies') return;
  let field = heroDistance(ctx);
  // the same through closed doors, for the monsters that drift through them (made when one acts)
  let ghost: Int16Array | null = null;
  let standing = s.heroes.filter(onBoard).length;
  // the foes that thaw this phase: that is their turn, the prisoner's peril included
  const thawed = new Set<string>();
  for (const m of s.monsters.slice()) {
    if (s.phase !== 'enemies') break;
    if (!m.alive || !m.aware) continue;
    if (m.frozen) {
      m.frozen = false;
      thawed.add(m.id);
      ctx.ev.push({ t: 'thaw', id: m.id });
      continue;
    }
    // a hero fell (or left) earlier in this phase: hunt the ones still standing
    const now = s.heroes.filter(onBoard).length;
    if (now !== standing) {
      standing = now;
      field = heroDistance(ctx);
      ghost = null;
    }
    if (MONSTERS[m.type].phases) monsterTurn(ctx, m, (ghost ??= heroDistance(ctx, ghostDoors(s))));
    else monsterTurn(ctx, m, field);
    if (m.boss) plotOmen(ctx, m);
  }
  // a delve floor's freed prisoner: foes left next to them strike them (engine/sidequest.ts)
  if (s.sidequests && s.phase === 'enemies') prisonerPeril(ctx, thawed);
  checkLoss(ctx);
}

/**
 * Skeleton bones stir: with nobody on them the skeleton rises (once, with little Body) and acts
 * this phase; a hero standing on them crushes them for good (the loot drops then); another
 * figure there keeps them down another round. A crushing hero gathers the skeleton's loot at once.
 */
function riseBones(ctx: Ctx) {
  const { s } = ctx;
  if (!s.bones.length) return;
  const keep: typeof s.bones = [];
  for (const bn of s.bones) {
    const m = monsterById(s, bn.id);
    if (!m) continue;
    const h = heroAt(s, bn.x, bn.y);
    if (h) {
      ctx.ev.push({ t: 'crush', id: m.id, hero: h.id });
      finalDeath(ctx, m, true);
      // the hero standing there takes what the skeleton leaves
      gatherAt(ctx, h, bn.x, bn.y);
      continue;
    }
    if (monsterAt(s, bn.x, bn.y) || companionAt(s, bn.x, bn.y)) {
      keep.push(bn);
      continue;
    }
    m.alive = true;
    m.risen = true;
    m.aware = true;
    m.frozen = false;
    m.x = bn.x;
    m.y = bn.y;
    m.body = Math.min(m.maxBody, BEHAVIOUR.riseBody);
    ctx.ev.push({ t: 'rise', id: m.id, x: m.x, y: m.y });
  }
  s.bones = keep;
}

/** A hero the foes can see to hunt or shoot: on the board and not hidden in smoke. */
const exposed = (ctx: Ctx, h: HeroState) => onBoard(h) && !inSmoke(ctx.s, h);

/** Tiles a monster may walk over: no embers, no chasm, no furniture (figures aside). */
const walkable = (ctx: Ctx, i: number) => standable(ctx.s, ctx.b, i) && !terrainRule(ctx.s, i).burns;

/** Ground that ends foe m's walk: not one that flies, and no web holds a weaver. */
const holds = (ctx: Ctx, m: MonsterState, i: number): boolean => {
  const rule = terrainRule(ctx.s, i);
  return Boolean(rule.stops) && !skims(ctx, m, i) && !(rule.tears && MONSTERS[m.type].webs);
};

/** Intelligent monsters that open unlocked regular doors on their route. */
const SMART_DOOR_TYPES = new Set<MonsterType>(['orc', 'orc_crusher', 'cultist', 'goblin_hexer', 'sentinel']);
const opensDoors = (m: MonsterState) => m.boss || SMART_DOOR_TYPES.has(m.type);
/** A shut door that such a monster opens. */
const canPush = (d: DoorState) => !d.open && !d.lock && !d.portcullis && !d.rune && !d.stuck && !d.secret;
const monsterDoors = (s: GameState, m: MonsterState): DoorState[] =>
  MONSTERS[m.type].phases
    ? ghostDoors(s)
    : opensDoors(m)
      ? s.doors.map((d) => (canPush(d) ? { ...d, open: true } : d))
      : s.doors;

/** True when standing on tile `i` exposes a monster to a telegraphed hazard or barrel blast. */
function riskyTile(s: GameState, w: number, i: number): boolean {
  if (s.vents.includes(i) || s.masonry.includes(i) || s.cracks.includes(i)) return true;
  const x = i % w;
  const y = (i - x) / w;
  return s.pieces.some((p) => !p.gone && p.type === 'barrel' && Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1);
}

/**
 * Movement from every tile to the nearest exposed hero (or any on-board hero when all are in smoke),
 * over tiles monsters can walk (monsters ignored; water and rubble cost 2).
 */
function heroDistance(ctx: Ctx, doors: DoorState[] = ctx.s.doors, includeSmoke = false): Int16Array {
  const { s, b } = ctx;
  const heroes = s.heroes.filter((h) => (includeSmoke ? onBoard(h) : exposed(ctx, h))).map((h) => h.y * b.w + h.x);
  const onHero = new Set(heroes);
  return cheapest(
    b,
    doors,
    heroes,
    (i) => walkable(ctx, i) && !companionAt(s, i % b.w, Math.floor(i / b.w)),
    (_to, from) => (onHero.has(from) ? 1 : moveCost(s, from))
  ).dist;
}

/** Heroes next to the monster; after it walked, only exposed ones (it did not come for a hidden hero). */
function touchingHeroes(ctx: Ctx, m: MonsterState, hiddenToo: boolean): HeroState[] {
  const { s, b } = ctx;
  return s.heroes.filter((h) => (hiddenToo ? onBoard(h) : exposed(ctx, h)) && touching(s, b, m.x, m.y, h.x, h.y));
}

const weakest = (list: HeroState[]) =>
  list.slice().sort((a, c) => a.body - c.body || a.maxBody - c.maxBody)[0];

/** A hero beside monster m who Holds the Line: its blows and shots are for them alone (a boss strikes whom it likes). */
const holder = (m: MonsterState, near: HeroState[]): HeroState | undefined => (m.boss ? undefined : weakest(near.filter((h) => hasTalent(h, 'hold_the_line'))));
const prey = (m: MonsterState, near: HeroState[]): HeroState => holder(m, near) ?? weakest(near);

/** Another living monster touches hero h (a pack hunter's packmate). */
function packmate(ctx: Ctx, m: MonsterState, h: HeroState): boolean {
  const { s, b } = ctx;
  return s.monsters.some((o) => o !== m && o.alive && touching(s, b, o.x, o.y, h.x, h.y));
}

function strike(ctx: Ctx, m: MonsterState, hiddenToo: boolean, walked = 0): boolean {
  const near = touchingHeroes(ctx, m, hiddenToo);
  if (!near.length) return false;
  const first = prey(m, near);
  // a creature's sweep reaches the others next to it too, its flurry strikes again
  const t = traitsOf(m);
  const targets = t?.sweep && !holder(m, near) ? [first, ...near.filter((h) => h !== first)] : [first];
  for (let blow = 0; blow <= (t?.flurry ?? 0); blow++) {
    for (const target of targets) {
      if (!m.alive || (blow > 0 && !touching(ctx.s, ctx.b, m.x, m.y, target.x, target.y)) || !onBoard(target)) continue;
      const pack = (MONSTERS[m.type].pack && packmate(ctx, m, target) ? BEHAVIOUR.packDice : 0) + leaderDice(ctx, m);
      const before = target.body;
      resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: target.id }, m.atk + monsterAttackBonus(ctx.s) + pack + foeDice(ctx.s, m, target, walked));
      afterWound(ctx, m, target, before);
      afterBlow(ctx, m, target, before);
    }
  }
  return true;
}

/** A ritualist (a cultist) with no hero next to it: completes a ritual under way, or may begin one. True when it did either. */
function ritual(ctx: Ctx, m: MonsterState): boolean {
  const { s } = ctx;
  if (!MONSTERS[m.type].ritual) return false;
  if (m.ritual !== undefined && m.ritual < s.round) {
    m.ritual = undefined;
    m.rites = (m.rites ?? 0) + 1;
    ctx.ev.push({ t: 'ritual', id: m.id, stage: 'done' });
    spawnNear(ctx, 'skeleton', m.x, m.y, 'ritual');
    changeDread(ctx, BEHAVIOUR.ritualTide, 'event');
    return true;
  }
  if (m.ritual !== undefined) return true;
  // only in the party's sight (they can break it), and only so many times
  if ((m.rites ?? 0) >= BEHAVIOUR.ritualsMax || !monsterVisible(s, visibleOf(s), m)) return false;
  if (next(s) < BEHAVIOUR.ritualChance) {
    m.ritual = s.round;
    ctx.ev.push({ t: 'ritual', id: m.id, stage: 'begin' });
    return true;
  }
  return false;
}

function shootTargets(ctx: Ctx, m: MonsterState, x = m.x, y = m.y): HeroState[] {
  const r = MONSTERS[m.type].ranged;
  if (!r) return [];
  const { s, b } = ctx;
  return s.heroes.filter((h) => {
    if (!exposed(ctx, h)) return false;
    const dist = Math.abs(h.x - x) + Math.abs(h.y - y);
    return dist > 1 && dist <= r.range && lineOfSight(b, s.doors, x, y, h.x, h.y);
  });
}

function shoot(ctx: Ctx, m: MonsterState): boolean {
  const r = MONSTERS[m.type].ranged;
  const targets = shootTargets(ctx, m);
  if (!r || !targets.length) return false;
  const t = weakest(targets);
  const before = t.body;
  resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: t.id }, r.dice + monsterAttackBonus(ctx.s) + foeDice(ctx.s, m, t), { ranged: true });
  afterWound(ctx, m, t, before);
  return true;
}

/** How far a foe walks with a roll of `die`: nowhere while it is pinned. */
const stepsOf = (s: GameState, m: MonsterState, die: number) =>
  pinned(s, m) ? 0 : MONSTERS[m.type].speed + die + monsterWalkBonus(s) + (m.elite === 'swift' ? ELITE.swiftMove : 0);

/** The way to the heroes as foe m sees it: through the doors it opens or drifts through, or to hidden heroes when none shows. */
const fieldOf = (ctx: Ctx, m: MonsterState, field: () => Int16Array): Int16Array => {
  const hidden = !ctx.s.heroes.some((h) => exposed(ctx, h));
  return hidden || (!MONSTERS[m.type].phases && opensDoors(m)) ? heroDistance(ctx, monsterDoors(ctx.s, m), hidden) : field();
};

/** Where foe m ends a walk of at most `steps`, and the walk (it moves nobody: the enemy phase and the forecast both ask). */
function destination(ctx: Ctx, m: MonsterState, useField: Int16Array, steps: number): { best: number; walk: BfsResult } {
  const { s, b } = ctx;
  const ranged = Boolean(MONSTERS[m.type].ranged);
  const phases = Boolean(MONSTERS[m.type].phases);
  const canOpen = !phases && opensDoors(m);
  const hasExposed = s.heroes.some((h) => exposed(ctx, h));
  const walk = costed(
    b,
    monsterDoors(s, m),
    m.x,
    m.y,
    (i) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      return (walkable(ctx, i) || (skims(ctx, m, i) && standable(s, b, i))) && !heroAt(s, x, y) && !companionAt(s, x, y);
    },
    (i) => (skims(ctx, m, i) ? 1 : moveCost(s, i)),
    steps,
    (i) => holds(ctx, m, i)
  );
  const start = m.y * b.w + m.x;
  let best = start;
  let bestScore = score(start);
  for (let i = 0; i < walk.dist.length; i++) {
    if (walk.dist[i] <= 0) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if (monsterAt(s, x, y)) continue;
    const sc = score(i);
    if (sc < bestScore || (sc === bestScore && walk.dist[i] < walk.dist[best])) {
      best = i;
      bestScore = sc;
    }
  }

  function score(i: number): number {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const d = useField[i] < 0 ? 9999 : useField[i];
    const hazardPen = riskyTile(s, b.w, i) ? 1.8 : 0;
    const smokePen = !hasExposed && (d < 2 || inSmoke(s, { x, y })) ? 50 : 0;
    // a caster prefers a tile it can shoot from, out of reach of blades
    if (ranged && d > 1 && hasExposed && shootTargets(ctx, m, x, y).length) return -100 + hazardPen + (walk.dist[i] > 0 ? 0 : -1);
    // a hound would rather bite where a packmate already holds the prey
    if (MONSTERS[m.type].pack && d === 1 && s.heroes.some((h) => exposed(ctx, h) && touching(s, b, x, y, h.x, h.y) && packmate(ctx, m, h))) return 0.5 + hazardPen + smokePen;
    // a wraith strikes only where nothing stands between: next to a hero across a closed door is not there yet
    if ((phases || canOpen) && d === 1 && !s.heroes.some((h) => exposed(ctx, h) && touching(s, b, x, y, h.x, h.y))) return 1.5 + hazardPen + smokePen;
    return d + hazardPen + smokePen;
  }
  return { best, walk };
}

function monsterTurn(ctx: Ctx, m: MonsterState, field: Int16Array) {
  const { s, b } = ctx;
  if (!s.heroes.some(onBoard)) return;
  if (feralTurn(ctx, m)) return;
  if (traitTurn(ctx, m) || !m.alive || !s.heroes.some(onBoard)) return;
  const ranged = Boolean(MONSTERS[m.type].ranged);
  const canOpen = !MONSTERS[m.type].phases && opensDoors(m);
  const hasExposed = s.heroes.some((h) => exposed(ctx, h));
  const useField = fieldOf(ctx, m, () => field);
  const meleeNear = touchingHeroes(ctx, m, true);
  // Ranged monsters try to kite away and shoot instead of poking for 1 die in melee
  if (!(ranged && meleeNear.length > 0 && hasExposed) || holder(m, meleeNear)) {
    if (strike(ctx, m, true)) return;
  }
  if (!meleeNear.length && ritual(ctx, m)) return;
  if (castWeb(ctx, m)) return;
  if (ranged && shoot(ctx, m)) return;

  const die = d6(s);
  const steps = stepsOf(s, m, die);
  ctx.ev.push({ t: 'monsterRoll', id: m.id, die, total: steps });
  const start = m.y * b.w + m.x;
  const { best, walk } = destination(ctx, m, useField, steps);
  // where the walk ends: `best`, unless a guard cuts it short
  let at = start;

  if (best !== start) {
    let px = m.x;
    let py = m.y;
    for (const i of stepsTo(walk, best)) {
      const x = i % b.w;
      const y = (i - x) / b.w;
      if (canOpen) {
        const dir = x > px ? 1 : x < px ? 3 : y > py ? 2 : 0;
        const door = s.doors[b.edge[(py * b.w + px) * 4 + dir]];
        if (door && canPush(door)) {
          door.open = true;
          ctx.ev.push({ t: 'gate', id: door.id, open: true });
        }
      }
      ctx.ev.push({ t: 'step', who: { kind: 'monster', id: m.id }, x, y });
      m.x = px = x;
      m.y = py = y;
      const met = meeting(s, b, m, at, i);
      at = i;
      if (!met) continue;
      meet(ctx, m, met);
      if (s.phase !== 'enemies') return;
      if ((met.stops && !m.boss) || !walksOn(ctx, m, i)) break;
    }
    if (m.alive && holds(ctx, m, at) && terrainRule(s, at).tears) setTerrainTiles(ctx, [at], null);
    if (m.alive) leaveTrail(ctx, m, start);
    // felled, stunned, or gone from where it was struck: that was its turn
    if (!m.alive || m.frozen || m.y * b.w + m.x !== at) return;
  }

  if (ranged && shoot(ctx, m)) return;
  strike(ctx, m, at === start && meleeNear.length > 0, at === start ? 0 : walk.dist[at]);
}

// ---------------------------------------------------------------- what they mean to do

/**
 * What a foe the party sees is about to do, as the board stands now: a forecast, not a promise (the
 * heroes will have moved, and its walk is rolled). `hero`: whom it means to reach; none for a move
 * that is not aimed at one hero. An `omen` is the exception: a boss's announced move, sure to fall
 * this round unless it is broken (traits/omens.ts).
 */
export interface FoePlan {
  id: string;
  kind: 'strike' | 'shoot' | 'power' | 'omen' | 'ritual' | 'approach' | 'held';
  hero?: HeroClass;
  /** The hero on guard who will meet it on its way: on which tile, whether with a shot, whether they have a blow left for it, and whether it stops there. */
  met?: { by: HeroClass; tile: number; ranged: boolean; strikes: boolean; stops: boolean };
}

/** An average roll of the movement die. */
const LIKELY_DIE = 4;

/** Where foe m's walk would end on an average roll, and the guard who meets it on the way (the one who stops it, if any does). */
function likelyWalk(ctx: Ctx, m: MonsterState, field: Int16Array, spent: Set<string>): { end: number; met?: FoePlan['met'] } {
  const { s, b } = ctx;
  const { best, walk } = destination(ctx, m, field, stepsOf(s, m, LIKELY_DIE));
  let at = m.y * b.w + m.x;
  let met: FoePlan['met'];
  for (const i of stepsTo(walk, best)) {
    const g = meeting(s, b, m, at, i, spent);
    at = i;
    if (!g) continue;
    spent.add(g.by.id);
    met = { by: g.by.id, tile: at, ranged: g.ranged, strikes: g.strikes, stops: g.stops };
    if (met.stops) break;
  }
  return { end: at, met };
}

export function foePlans(s: GameState): FoePlan[] {
  if (s.phase !== 'heroes' || !s.heroes.some(onBoard)) return [];
  const ctx: Ctx = { s, b: boardOfState(s), q: questOf(s), ev: [] };
  const vis = visibleOf(s);
  let field: Int16Array | null = null;
  let ghost: Int16Array | null = null;
  // the guards whose blow a foe before it will have drawn
  const spent = new Set<string>();
  return s.monsters.filter((m) => m.aware && monsterVisible(s, vis, m)).map((m): FoePlan => {
    const { id } = m;
    if (m.frozen) return { id, kind: 'held' };
    // (it is after another foe)
    if (feralPrey(ctx, m)) return { id, kind: 'approach' };
    if (m.omen && m.omen.due <= s.round) return { id, kind: 'omen', ...(m.omen.hero ? { hero: m.omen.hero } : {}) };
    const power = plannedPower(ctx, m);
    if (power) return { id, kind: 'power', ...(power.hero ? { hero: power.hero.id } : {}) };
    const ranged = Boolean(MONSTERS[m.type].ranged);
    const near = touchingHeroes(ctx, m, true);
    const hasExposed = s.heroes.some((h) => exposed(ctx, h));
    if (near.length && (!(ranged && hasExposed) || holder(m, near))) return { id, kind: 'strike', hero: prey(m, near).id };
    if (!near.length && m.ritual !== undefined) return { id, kind: 'ritual' };
    const caught = webTarget(ctx, m);
    if (caught) return { id, kind: 'power', hero: caught.id };
    const shot = shootTargets(ctx, m);
    if (shot.length) return { id, kind: 'shoot', hero: weakest(shot).id };
    const useField = fieldOf(ctx, m, () => (MONSTERS[m.type].phases ? (ghost ??= heroDistance(ctx, ghostDoors(s))) : (field ??= heroDistance(ctx))));
    const { end, met } = likelyWalk(ctx, m, useField, spent);
    const x = end % ctx.b.w;
    const there = { x, y: (end - x) / ctx.b.w };
    const guard = met ? { met } : {};
    const shots = shootTargets(ctx, m, there.x, there.y);
    if (shots.length) return { id, kind: 'shoot', hero: weakest(shots).id, ...guard };
    const stays = there.x === m.x && there.y === m.y;
    const reached = s.heroes.filter((h) => (stays ? onBoard(h) : exposed(ctx, h)) && touching(s, ctx.b, there.x, there.y, h.x, h.y));
    if (reached.length) return { id, kind: 'strike', hero: prey(m, reached).id, ...guard };
    return pinned(s, m) ? { id, kind: 'held' } : { id, kind: 'approach', ...guard };
  });
}
