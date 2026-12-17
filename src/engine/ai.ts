// The enemy phase. Every aware monster acts in order: a frozen one thaws and
// skips, a monster next to a hero strikes, a caster shoots when it has a line,
// the rest walk (speed + 1d6) as close as the corridors allow, then strike.
// A hero inside a smoke cloud is struck only by a foe already next to them: nobody
// shoots them or walks to them (with every hero hidden, the foes hold still).

import { MONSTERS } from '../content/monsters';
import { lineOfSight } from './los';
import { bfs } from './path';
import { companionAt, heroAt, inSmoke, monsterAt, onBoard, standable, touching } from './queries';
import { Ctx, checkLoss, resolveAttack } from './reducer';
import { d6 } from './rng';
import { HeroState, MonsterState } from './types';

export function runEnemyPhase(ctx: Ctx) {
  const { s } = ctx;
  s.phase = 'enemies';
  ctx.ev.push({ t: 'phase', phase: 'enemies', round: s.round });
  let field = heroDistance(ctx);
  let standing = s.heroes.filter(onBoard).length;
  for (const m of s.monsters.slice()) {
    if (s.phase !== 'enemies') break;
    if (!m.alive || !m.aware) continue;
    if (m.frozen) {
      m.frozen = false;
      ctx.ev.push({ t: 'thaw', id: m.id });
      continue;
    }
    // a hero fell (or left) earlier in this phase: hunt the ones still standing
    const now = s.heroes.filter(onBoard).length;
    if (now !== standing) {
      standing = now;
      field = heroDistance(ctx);
    }
    monsterTurn(ctx, m, field);
  }
  checkLoss(ctx);
}

/** A hero the foes can see to hunt or shoot: on the board and not hidden in smoke. */
const exposed = (ctx: Ctx, h: HeroState) => onBoard(h) && !inSmoke(ctx.s, h);

/** Steps from every tile to the nearest exposed hero, through tiles monsters can walk (monsters ignored). */
function heroDistance(ctx: Ctx): Int16Array {
  const { s, b } = ctx;
  const n = b.w * b.h;
  const dist = new Int16Array(n).fill(-1);
  const queue: number[] = [];
  for (const h of s.heroes) {
    if (!exposed(ctx, h)) continue;
    const i = h.y * b.w + h.x;
    dist[i] = 0;
    queue.push(i);
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    for (let d = 0; d < 4; d++) {
      const nx = x + [0, 1, 0, -1][d];
      const ny = y + [-1, 0, 1, 0][d];
      const ni = ny * b.w + nx;
      if (!touching(s, b, x, y, nx, ny) || dist[ni] !== -1) continue;
      if (!standable(s, b, ni) || companionAt(s, nx, ny)) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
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

function strike(ctx: Ctx, m: MonsterState, hiddenToo: boolean): boolean {
  const near = touchingHeroes(ctx, m, hiddenToo);
  if (!near.length) return false;
  const target = weakest(near);
  resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: target.id }, m.atk);
  return true;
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
  resolveAttack(ctx, { kind: 'monster', id: m.id }, { kind: 'hero', id: t.id }, r.dice, { ranged: true });
  return true;
}

function monsterTurn(ctx: Ctx, m: MonsterState, field: Int16Array) {
  const { s, b } = ctx;
  if (!s.heroes.some(onBoard)) return;
  if (strike(ctx, m, true)) return;
  const ranged = Boolean(MONSTERS[m.type].ranged);
  if (ranged && shoot(ctx, m)) return;
  // every hero hidden in smoke: nobody to hunt
  if (!s.heroes.some((h) => exposed(ctx, h))) return;

  const die = d6(s);
  const steps = MONSTERS[m.type].speed + die;
  ctx.ev.push({ t: 'monsterRoll', id: m.id, die, total: steps });

  const walk = bfs(
    b,
    s.doors,
    m.x,
    m.y,
    (i) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      return standable(s, b, i) && !heroAt(s, x, y) && !companionAt(s, x, y);
    },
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
    return d;
  }

  if (best !== start) {
    const path: number[] = [];
    let cur = best;
    while (walk.prev[cur] !== -1) {
      path.push(cur);
      cur = walk.prev[cur];
    }
    path.reverse();
    for (const i of path) {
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
