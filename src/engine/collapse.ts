// New kinds of place (0.9): the water that rises in a drowned quarter, and the collapse that
// follows the fall of a `slayEscape` quest's target. Called by the reducer; pure like it.

import { COLLAPSE } from '../content/collapse';
import { questById } from '../content/quests';
import { Board, EDGE_OPEN, EDGE_WALL } from './board';
import { passable } from './los';
import { isFree, onBoard, standable, terrainOf } from './queries';
import { Ctx, damageHero, finalDeath, slay, win } from './reducer';
import { shuffle } from './rng';
import { setTerrainTiles } from './tide';
import { DX, DY, GameState, HeroState } from './types';

// ---------------------------------------------------------------- rising water

/**
 * The water rises: up to `spread` plain floor tiles next to water (through open ways) flood, picked
 * at random; never a start tile, the exit, or a tile under furniture, a piece, a chest or an altar.
 * Then every hero standing in water takes `chill` damage.
 */
export function floodRise(ctx: Ctx, spread: number, chill = 0) {
  const { s, b, q } = ctx;
  const starts = new Set(q.start.map(([x, y]) => y * b.w + x));
  const exit = q.exit ? q.exit[1] * b.w + q.exit[0] : -1;
  const pieceOn = (i: number) => s.pieces.some((p) => !p.gone && (p.y * b.w + p.x === i || Boolean(p.tiles?.includes(i))));
  const wet = (i: number) => terrainOf(s, i) === 'water';
  const cand: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) {
    if (!standable(s, b, i) || terrainOf(s, i) !== null || starts.has(i) || i === exit || pieceOn(i)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    if ([0, 1, 2, 3].some((d) => passable(b, s.doors, x, y, d) && wet((y + DY[d]) * b.w + x + DX[d]))) cand.push(i);
  }
  const picked = shuffle(s, cand)
    .slice(0, Math.max(0, spread))
    .sort((a, c) => a - c);
  setTerrainTiles(ctx, picked, 'water');
  if (chill > 0) for (const h of s.heroes.filter(onBoard)) if (wet(h.y * b.w + h.x)) damageHero(ctx, h, chill, 'hazard');
}

// ---------------------------------------------------------------- the collapse

/**
 * Steps from the quest's exit to every tile over standable ground, ignoring figures; ordinary and
 * found secret doors and portcullises count as ways through (-1: not reached, or no exit).
 */
export function exitSteps(s: GameState, b: Board): Int16Array {
  const dist = new Int16Array(b.w * b.h).fill(-1);
  const q = questById(s.questId);
  if (!q.exit) return dist;
  const start = q.exit[1] * b.w + q.exit[0];
  dist[start] = 0;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    for (let d = 0; d < 4; d++) {
      const e = b.edge[cur * 4 + d];
      if (e === EDGE_WALL) continue;
      if (e !== EDGE_OPEN && s.doors[e]?.secret && !s.doors[e].found) continue;
      const ni = (y + DY[d]) * b.w + x + DX[d];
      if (dist[ni] !== -1 || !standable(s, b, ni)) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** The target fell: the collapse begins (the first cracks show at the next round start). Heroes on the exit leave at once. */
export function startCollapse(ctx: Ctx) {
  const { s, q } = ctx;
  if (s.collapse) return;
  s.collapse = { from: s.round };
  s.cracks = [];
  ctx.ev.push({ t: 'collapse' });
  for (const h of s.heroes) {
    if (!onBoard(h) || !q.exit || h.x !== q.exit[0] || h.y !== q.exit[1]) continue;
    h.escaped = true;
    ctx.ev.push({ t: 'escape', who: { kind: 'hero', id: h.id } });
  }
  if (!s.heroes.some(onBoard) && s.heroes.some((h) => h.alive)) win(ctx);
}

/**
 * The collapse's part of a new round: the tiles marked last round fall into the chasm (a monster
 * on one falls to its death, a hero tumbles nearer the exit and is hurt, loot and bones are lost),
 * then the next band is marked: the COLLAPSE.band standable tiles farthest from the exit, never
 * one within COLLAPSE.safe steps of it, a bridge, or a tile next to a lever.
 */
export function collapseRound(ctx: Ctx) {
  const { s, b } = ctx;
  if (!s.collapse) return;
  const fallen = s.cracks.filter((i) => standable(s, b, i));
  s.cracks = [];
  if (fallen.length) {
    const before = exitSteps(s, b);
    const on = (o: { x: number; y: number }) => fallen.includes(o.y * b.w + o.x);
    setTerrainTiles(ctx, fallen, 'chasm');
    s.loot = s.loot.filter((l) => !on(l));
    for (const bn of s.bones.filter(on)) {
      const m = s.monsters.find((mm) => mm.id === bn.id);
      if (m) finalDeath(ctx, m, false);
    }
    s.bones = s.bones.filter((bn) => !on(bn));
    for (const m of s.monsters) {
      if (!m.alive || !on(m)) continue;
      ctx.ev.push({ t: 'fall', id: m.id });
      slay(ctx, m, undefined, false, true);
    }
    const gone = new Set(fallen);
    for (const h of s.heroes) if (onBoard(h) && on(h)) tumble(ctx, h, before[h.y * b.w + h.x], gone);
    if (s.phase === 'won' || s.phase === 'lost') return;
  }
  const dist = exitSteps(s, b);
  // the ground next to a lever holds: the way out may need it
  const held = new Set<number>();
  for (const p of s.pieces) {
    if (p.type !== 'lever' || p.gone) continue;
    for (let d = 0; d < 4; d++) if (b.edge[(p.y * b.w + p.x) * 4 + d] === EDGE_OPEN) held.add((p.y + DY[d]) * b.w + p.x + DX[d]);
  }
  const band: number[] = [];
  for (let i = 0; i < dist.length; i++) if (dist[i] > COLLAPSE.safe && terrainOf(s, i) !== 'bridge' && !held.has(i)) band.push(i);
  band.sort((a, c) => dist[c] - dist[a] || a - c);
  s.cracks = band.slice(0, COLLAPSE.band).sort((a, c) => a - c);
  if (s.cracks.length) ctx.ev.push({ t: 'cracks', tiles: s.cracks.slice() });
}

/**
 * The ground fell under hero h (`was`: their tile's steps from the exit before it fell): they
 * scramble across the falling stones (`gone`) to the nearest free tile nearer the exit (else the
 * nearest free tile, else the free tile nearest as the crow flies), then take COLLAPSE.tumbleDamage.
 * With nowhere at all to go they fall.
 */
function tumble(ctx: Ctx, h: HeroState, was: number, gone: Set<number>) {
  const { s, b } = ctx;
  const after = exitSteps(s, b);
  const limit = was < 0 ? 9999 : was;
  const from = h.y * b.w + h.x;
  const steps = new Int16Array(b.w * b.h).fill(-1);
  steps[from] = 0;
  const queue = [from];
  let best = -1;
  let fallback = -1;
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const x = cur % b.w;
    const y = (cur - x) / b.w;
    if (best >= 0 && steps[cur] > steps[best]) break;
    if (cur !== from && isFree(s, b, x, y)) {
      if (fallback < 0) fallback = cur;
      if (after[cur] >= 0 && after[cur] < limit && (best < 0 || after[cur] < after[best])) best = cur;
    }
    for (let d = 0; d < 4; d++) {
      if (!passable(b, s.doors, x, y, d)) continue;
      const ni = (y + DY[d]) * b.w + x + DX[d];
      if (steps[ni] !== -1 || !(standable(s, b, ni) || gone.has(ni))) continue;
      steps[ni] = steps[cur] + 1;
      queue.push(ni);
    }
  }
  if (best < 0 && fallback < 0) {
    let far = 9999;
    for (let i = 0; i < b.w * b.h; i++) {
      const x = i % b.w;
      const y = (i - x) / b.w;
      const d = Math.abs(x - h.x) + Math.abs(y - h.y);
      if (d < far && after[i] >= 0 && isFree(s, b, x, y)) {
        far = d;
        fallback = i;
      }
    }
  }
  const to = best >= 0 ? best : fallback;
  if (to < 0) {
    damageHero(ctx, h, h.body, 'hazard');
    return;
  }
  h.x = to % b.w;
  h.y = (to - h.x) / b.w;
  ctx.ev.push({ t: 'tumble', hero: h.id, x: h.x, y: h.y });
  damageHero(ctx, h, COLLAPSE.tumbleDamage, 'hazard');
}
