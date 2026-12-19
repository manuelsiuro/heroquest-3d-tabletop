// The enemy phase. Every aware monster acts in order: a frozen one thaws and
// skips, a monster next to a hero strikes, a caster shoots when it has a line,
// the rest walk (speed + 1d6) as close as the corridors allow, then strike.
// Water and rubble cost 2 to enter, monsters never walk over embers or into a chasm,
// and the Ash Tide makes them walk further and strike harder (content/dread.ts).
// Some kinds have their ways (flags in content/monsters.ts, numbers in its BEHAVIOUR): a skeleton's bones rise once at
// the start of the phase, a hound bites harder when a packmate also touches its prey and seeks
// such a place, a cultist with no hero next to it may begin a ritual and completes it next turn
// unless wounded; a swift elite walks further. The Deep Vaults' own kinds have theirs in delveFoes.ts
// (a weaver's web, a wraith drifting through doors, a hulk's throw, a pack leader).
// A hero inside a smoke cloud is struck only by a foe already next to them: nobody
// shoots them or walks to them (with every hero hidden, the foes hold still).

import { ELITE } from '../content/elites';
import { BEHAVIOUR, MONSTERS } from '../content/monsters';
import { lineOfSight } from './los';
import { costed, stepsTo } from './path';
import {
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
  standable,
  terrainRule,
  touching,
  visibleOf,
} from './queries';
import { finalDeath, resolveAttack } from './combat';
import type { Ctx } from './ctx';
import { afterBlow, castWeb, ghostDoors, leaderDice } from './delveFoes';
import { passable } from './los';
import { gatherAt } from './loot';
import { checkLoss } from './outcome';
import { d6, next } from './rng';
import { prisonerPeril } from './sidequest';
import { spawnNear } from './spawn';
import { eruptVents, fallMasonry } from './tide';
import { DX, DY, DoorState, HeroState, MonsterState } from './types';
import { changeDread } from './world';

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

/**
 * Movement from every tile to the nearest exposed hero, over tiles monsters can walk (monsters
 * ignored; water and rubble cost 2). A bucket-queue Dijkstra, deterministic. `doors`: as the
 * walker sees them (a wraith sees them all open).
 */
function heroDistance(ctx: Ctx, doors: DoorState[] = ctx.s.doors): Int16Array {
  const { s, b } = ctx;
  const n = b.w * b.h;
  const dist = new Int16Array(n).fill(-1);
  const buckets: number[][] = [[]];
  for (const h of s.heroes) {
    if (!exposed(ctx, h)) continue;
    const i = h.y * b.w + h.x;
    dist[i] = 0;
    buckets[0].push(i);
  }
  for (let k = 0; k < buckets.length; k++) {
    for (const cur of buckets[k] ?? []) {
      if (dist[cur] !== k) continue;
      const x = cur % b.w;
      const y = (cur - x) / b.w;
      // the cost is paid entering a tile: walking towards the hero leaves `ni` into `cur`
      const c = k + (k === 0 ? 1 : moveCost(s, cur));
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        const ni = ny * b.w + nx;
        if (!passable(b, doors, x, y, d)) continue;
        if (dist[ni] !== -1 && dist[ni] <= c) continue;
        if (!walkable(ctx, ni) || companionAt(s, nx, ny)) continue;
        dist[ni] = c;
        (buckets[c] ??= []).push(ni);
      }
    }
  }
  return dist;
}

/** Heroes next to the monster; after it walked, only exposed ones (it did not come for a hidden hero). */
function touchingHeroes(ctx: Ctx, m: MonsterState, hiddenToo: boolean): HeroState[] {
  const { s, b } = ctx;
  return s.heroes.filter((h) => (hiddenToo ? onBoard(h) : exposed(ctx, h)) && touching(s, b, m.x, m.y, h.x, h.y));
}

const weakest = (list: HeroState[]) =>
  list.slice().sort((a, c) => a.body - c.body || a.maxBody - c.maxBody)[0];

/** Another living monster touches hero h (a pack hunter's packmate). */
function packmate(ctx: Ctx, m: MonsterState, h: HeroState): boolean {
  const { s, b } = ctx;
  return s.monsters.some((o) => o !== m && o.alive && touching(s, b, o.x, o.y, h.x, h.y));
}

function strike(ctx: Ctx, m: MonsterState, hiddenToo: boolean): boolean {
  const near = touchingHeroes(ctx, m, hiddenToo);
  if (!near.length) return false;
  const target = weakest(near);
  const pack = (MONSTERS[m.type].pack && packmate(ctx, m, target) ? BEHAVIOUR.packDice : 0) + leaderDice(ctx, m);
  const before = target.body;
  resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: target.id }, m.atk + monsterAttackBonus(ctx.s) + pack);
  afterBlow(ctx, m, target, before);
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
  resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: t.id }, r.dice + monsterAttackBonus(ctx.s), { ranged: true });
  return true;
}

function monsterTurn(ctx: Ctx, m: MonsterState, field: Int16Array) {
  const { s, b } = ctx;
  if (!s.heroes.some(onBoard)) return;
  if (strike(ctx, m, true)) return;
  if (ritual(ctx, m)) return;
  if (castWeb(ctx, m)) return;
  const ranged = Boolean(MONSTERS[m.type].ranged);
  const phases = Boolean(MONSTERS[m.type].phases);
  if (ranged && shoot(ctx, m)) return;
  // every hero hidden in smoke: nobody to hunt
  if (!s.heroes.some((h) => exposed(ctx, h))) return;

  const die = d6(s);
  const steps = MONSTERS[m.type].speed + die + monsterWalkBonus(s) + (m.elite === 'swift' ? ELITE.swiftMove : 0);
  ctx.ev.push({ t: 'monsterRoll', id: m.id, die, total: steps });

  const walk = costed(
    b,
    phases ? ghostDoors(s) : s.doors,
    m.x,
    m.y,
    (i) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      return walkable(ctx, i) && !heroAt(s, x, y) && !companionAt(s, x, y);
    },
    (i) => moveCost(s, i),
    steps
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
    const d = field[i] < 0 ? 9999 : field[i];
    // a caster prefers a tile it can shoot from, out of reach of blades
    if (ranged && d > 1 && shootTargets(ctx, m, x, y).length) return -100 + (walk.dist[i] > 0 ? 0 : -1);
    // a hound would rather bite where a packmate already holds the prey
    if (MONSTERS[m.type].pack && d === 1 && s.heroes.some((h) => exposed(ctx, h) && touching(s, b, x, y, h.x, h.y) && packmate(ctx, m, h))) return 0.5;
    // a wraith strikes only where nothing stands between: next to a hero across a closed door is not there yet
    if (phases && d === 1 && !s.heroes.some((h) => exposed(ctx, h) && touching(s, b, x, y, h.x, h.y))) return 1.5;
    return d;
  }

  if (best !== start) {
    for (const i of stepsTo(walk, best)) {
      const x = i % b.w;
      const y = (i - x) / b.w;
      ctx.ev.push({ t: 'step', who: { kind: 'monster', id: m.id }, x, y });
    }
    m.x = best % b.w;
    m.y = (best - m.x) / b.w;
  }

  if (ranged && shoot(ctx, m)) return;
  strike(ctx, m, false);
}
