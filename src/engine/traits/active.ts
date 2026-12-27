// What the catalogue creatures do on their turn and with their blows (content/bestiary): breath,
// summons, curses, leaps, and the signature moves of lords and named foes. Also the ailments'
// toll at the start of a round. Runs only for kinds with traits.

import { findHas } from '../../content/finds/sum';
import { AIL_ROUNDS, type Signature, type SigStep } from '../../content/bestiary/traits';
import { BOSS, moveOf } from '../../content/bosses';
import { damageHero, mindResist, resolveAttack } from '../combat';
import { heroActor, monsterActor, type Ctx } from '../ctx';
import { eventful, knockBack } from '../foeWays';
import { passable } from '../los';
import { hazardous, isFree, onBoard, pinned, terrainAt, terrainRule } from '../queries';
import { shuffle } from '../rng';
import { spawnNear } from '../spawn';
import { DX, DY, type HeroState, type MonsterState, type MonsterType } from '../types';
import { changeDread, setTerrainTiles, updateVision } from '../world';
import { bareTiles, gap, inReach, omenHeroes, ready, signatureTargets } from './omens';
import { did, mark, setAil, traitsOf } from './passive';

/** Roots a hero through the next round, unless a root or a web already holds them in this one. */
function root(ctx: Ctx, m: MonsterState, h: HeroState) {
  const { s } = ctx;
  if (!onBoard(h) || findHas(h, 'free') || (h.webbed !== undefined && h.webbed >= s.round)) return;
  h.webbed = s.round + 1;
  ctx.ev.push({ t: 'root', id: m.id, hero: h.id });
}

/** The free, harmless tile next to (x, y), with nothing between, nearest to (tx, ty). */
function besides(ctx: Ctx, x: number, y: number, tx: number, ty: number, quiet: boolean): [number, number] | null {
  const { s, b } = ctx;
  let best: [number, number] | null = null;
  let bd = Infinity;
  for (let d = 0; d < 4; d++) {
    const nx = x + DX[d];
    const ny = y + DY[d];
    if (!passable(b, s.doors, x, y, d) || !isFree(s, b, nx, ny) || hazardous(s, ny * b.w + nx) || (quiet && eventful(ctx, nx, ny))) continue;
    const dist = Math.abs(nx - tx) + Math.abs(ny - ty);
    if (dist < bd) {
      best = [nx, ny];
      bd = dist;
    }
  }
  return best;
}

/** Drags hero h to m's side. A drag is no step: like a throw, it never lands where a step would do something. */
function drag(ctx: Ctx, m: MonsterState, h: HeroState): boolean {
  if (gap(m, h) <= 1) return false;
  const at = besides(ctx, m.x, m.y, h.x, h.y, true);
  if (!at) return false;
  [h.x, h.y] = at;
  ctx.ev.push({ t: 'drag', id: m.id, hero: h.id, x: h.x, y: h.y });
  updateVision(ctx);
  return true;
}

/** m vanishes and appears next to hero h. */
function leap(ctx: Ctx, m: MonsterState, h: HeroState): boolean {
  if (gap(m, h) <= 1 || pinned(ctx.s, m)) return false;
  const at = besides(ctx, h.x, h.y, m.x, m.y, false);
  if (!at) return false;
  [m.x, m.y] = at;
  ctx.ev.push({ t: 'blink', id: m.id, x: m.x, y: m.y });
  return true;
}

function restore(ctx: Ctx, m: MonsterState, n: number, trait: 'regen' | 'mend' | 'leech') {
  const amount = Math.min(n, m.maxBody - m.body);
  if (amount <= 0) return;
  m.body += amount;
  ctx.ev.push(trait === 'leech' ? { t: 'drain', id: m.id, amount } : { t: 'trait', id: m.id, trait, n: amount });
}

const pilfer = (ctx: Ctx, m: MonsterState, h: HeroState) => {
  if (h.draughts <= 0) return;
  h.draughts -= 1;
  ctx.ev.push({ t: 'trait', id: m.id, trait: 'pilfer', hero: h.id, n: 1 });
};

// ---------------------------------------------------------------- signature moves

/** The steps that touch a hero. */
function onHero(ctx: Ctx, m: MonsterState, h: HeroState, step: SigStep) {
  const { s, b } = ctx;
  switch (step[0]) {
    case 'strike':
      resolveAttack(ctx, monsterActor(m.id), heroActor(h.id), step[1], { ranged: true });
      return;
    case 'hurt':
      damageHero(ctx, h, step[1], 'hazard');
      return;
    case 'ail':
      setAil(ctx, h, step[1], step[2], step[3]);
      return;
    case 'root':
      root(ctx, m, h);
      return;
    case 'push':
      if (gap(m, h) > 0) knockBack(ctx, m, h);
      return;
    case 'pull':
      drag(ctx, m, h);
      return;
    case 'strip':
      h.ward = 0;
      h.veil = false;
      h.kindled = false;
      delete h.guard;
      delete h.might;
      return;
    case 'pilfer':
      pilfer(ctx, m, h);
      return;
    case 'mind': {
      const amount = Math.min(step[1], h.mind - 1);
      if (amount > 0 && !mindResist(ctx, h, 'boss')) {
        h.mind -= amount;
        ctx.ev.push({ t: 'chill', id: m.id, hero: h.id, amount });
      }
      return;
    }
    case 'stones':
    case 'fires': {
      const i = h.y * b.w + h.x;
      const list = step[0] === 'stones' ? s.masonry : s.vents;
      if (list.includes(i)) return;
      list.push(i);
      ctx.ev.push(step[0] === 'stones' ? { t: 'masonry', tiles: list.slice() } : { t: 'vents', tiles: list.slice() });
    }
  }
}

/** The steps the foe does once, whoever the move reaches. Returns false for a step on the heroes. */
function onSelf(ctx: Ctx, m: MonsterState, first: HeroState, step: SigStep): boolean {
  switch (step[0]) {
    case 'call':
      for (let i = 0; i < step[2]; i++) if (allies(ctx, step[1]) < CALL_MAX) spawnNear(ctx, step[1] as MonsterType, m.x, m.y, 'ritual');
      return true;
    case 'heal':
      restore(ctx, m, step[1], 'regen');
      return true;
    case 'tide':
      changeDread(ctx, step[1], 'event');
      return true;
    case 'fury':
      ctx.s.empowered = ctx.s.round + 1;
      return true;
    case 'blink':
      leap(ctx, m, first);
      return true;
    default:
      return false;
  }
}

/** A signature never keeps more than this many of the kind it calls on the board. */
const CALL_MAX = 4;
const allies = (ctx: Ctx, kind: string) => ctx.s.monsters.filter((o) => o.alive && o.type === kind).length;

/** A move that comes unannounced. */
function signature(ctx: Ctx, m: MonsterState): boolean {
  const sg = moveOf(m);
  if (!sg || sg.mark) return false;
  const targets = signatureTargets(ctx.s, m);
  if (!targets) return false;
  mark(m, 'signature', ctx.s.round);
  unleash(ctx, m, sg, targets, []);
  return true;
}

/** The move takes effect on the heroes it reaches (some), over the tiles it marked. */
function unleash(ctx: Ctx, m: MonsterState, sg: Signature, targets: HeroState[], tiles: number[]) {
  ctx.ev.push({ t: 'signature', id: m.id });
  for (const step of sg.steps) {
    if (!m.alive || ctx.s.phase !== 'enemies') break;
    if (step[0] === 'ground') breakGround(ctx, tiles, step[1]);
    else if (!onSelf(ctx, m, targets[0], step)) for (const h of targets) if (onBoard(h) && m.alive) onHero(ctx, m, h, step);
  }
}

/** Some of the marked tiles turn to rubble, or to embers for a while. */
function breakGround(ctx: Ctx, marked: number[], ground: 'rubble' | 'embers') {
  const { s } = ctx;
  const tiles = shuffle(s, bareTiles(ctx, marked)).slice(0, BOSS.groundTiles);
  if (!tiles.length) return;
  setTerrainTiles(ctx, tiles, ground);
  if (ground === 'embers') (s.coals ??= []).push({ tiles, until: s.round + BOSS.embersRounds });
}

/**
 * The move a boss announced falls, when its round has come: on whoever it still catches, and on
 * nobody's hurt if they all answered it. True: that was the boss's turn.
 */
function omenFalls(ctx: Ctx, m: MonsterState): boolean {
  if (!m.omen || m.omen.due > ctx.s.round) return false;
  const caught = omenHeroes(ctx.s, m);
  const { tiles } = m.omen;
  delete m.omen;
  if (caught.length) unleash(ctx, m, moveOf(m)!, caught, tiles);
  else ctx.ev.push({ t: 'omen', id: m.id, stage: 'missed' });
  return true;
}

/** The move foe m would spend its next turn on, if any, and the one hero it is aimed at, if one (traitTurn below plays them in this order). */
export function plannedPower(ctx: Ctx, m: MonsterState): { hero?: HeroState } | null {
  const move = moveOf(m)?.mark ? null : signatureTargets(ctx.s, m);
  if (move) return moveOf(m)!.aim === 'all' ? {} : { hero: move[0] };
  const t = traitsOf(m);
  if (!t) return null;
  if (t.breath && ready(ctx.s, m, 'breath', t.breath[2]) && inReach(ctx.s, m, t.breath[1]).length) return {};
  if (t.summon && canSummon(ctx, m)) return {};
  if (t.mend && mendTarget(ctx, m)) return {};
  const hexed = t.hex && hexTarget(ctx, m);
  if (hexed) return { hero: hexed };
  const held = t.gaze && gazeTarget(ctx, m);
  return held ? { hero: held } : null;
}

const canSummon = (ctx: Ctx, m: MonsterState): boolean => {
  const { summon } = traitsOf(m)!;
  return (did(m, 'summoned') ?? 0) < summon![2] && ready(ctx.s, m, 'summon', summon![1]) && inReach(ctx.s, m, 8).length > 0;
};

/** The most hurt foe a mender would tend. */
const mendTarget = (ctx: Ctx, m: MonsterState): MonsterState | undefined => {
  const [, range, every] = traitsOf(m)!.mend!;
  if (!ready(ctx.s, m, 'mend', every)) return undefined;
  return ctx.s.monsters
    .filter((o) => o !== m && o.alive && o.aware && o.body < o.maxBody && Math.abs(o.x - m.x) + Math.abs(o.y - m.y) <= range)
    .sort((a, c) => c.maxBody - c.body - (a.maxBody - a.body))[0];
};

const hexTarget = (ctx: Ctx, m: MonsterState): HeroState | undefined => {
  const [ail, , , range, every] = traitsOf(m)!.hex!;
  return ready(ctx.s, m, 'hex', every) ? inReach(ctx.s, m, range).find((o) => !o.ails?.[ail]) : undefined;
};

const gazeTarget = (ctx: Ctx, m: MonsterState): HeroState | undefined => {
  const [range, every] = traitsOf(m)!.gaze!;
  return ready(ctx.s, m, 'gaze', every) ? inReach(ctx.s, m, range).find((o) => o.webbed === undefined || o.webbed < ctx.s.round) : undefined;
};

// ---------------------------------------------------------------- on its turn

/** The start of a creature's turn. True when it used its turn. */
export function traitTurn(ctx: Ctx, m: MonsterState): boolean {
  const { s } = ctx;
  const t = traitsOf(m);
  if (t?.regen) restore(ctx, m, t.regen, 'regen');
  if (omenFalls(ctx, m) || signature(ctx, m)) return true;
  if (!t) return false;

  if (t.breath && ready(ctx.s, m, 'breath', t.breath[2])) {
    const seen = inReach(ctx.s, m, t.breath[1]);
    if (seen.length) {
      mark(m, 'breath', s.round);
      ctx.ev.push({ t: 'trait', id: m.id, trait: 'breath' });
      for (const h of seen) if (onBoard(h) && m.alive) resolveAttack(ctx, monsterActor(m.id), heroActor(h.id), t.breath[0], { ranged: true });
      return true;
    }
  }
  if (t.summon && canSummon(ctx, m)) {
    mark(m, 'summon', s.round);
    mark(m, 'summoned', (did(m, 'summoned') ?? 0) + 1);
    if (spawnNear(ctx, t.summon[0] as MonsterType, m.x, m.y, 'ritual')) return true;
  }
  const hurt = t.mend && mendTarget(ctx, m);
  if (hurt) {
    mark(m, 'mend', s.round);
    restore(ctx, hurt, t.mend![0], 'mend');
    return true;
  }
  const hexed = t.hex && hexTarget(ctx, m);
  if (hexed) {
    const [ail, n, rounds] = t.hex!;
    mark(m, 'hex', s.round);
    ctx.ev.push({ t: 'trait', id: m.id, trait: 'hex', hero: hexed.id });
    if (!mindResist(ctx, hexed, 'hex')) setAil(ctx, hexed, ail, n, rounds);
    return true;
  }
  const held = t.gaze && gazeTarget(ctx, m);
  if (held) {
    mark(m, 'gaze', s.round);
    ctx.ev.push({ t: 'trait', id: m.id, trait: 'gaze', hero: held.id });
    if (!mindResist(ctx, held, 'gaze')) root(ctx, m, held);
    return true;
  }
  // these two leave it its turn
  if (t.pull && ready(ctx.s, m, 'pull', t.pull[1])) {
    const near = inReach(ctx.s, m, t.pull[0]);
    if (near.length && gap(m, near[0]) > 1 && drag(ctx, m, near[0])) mark(m, 'pull', s.round);
  }
  if (t.blink && ready(ctx.s, m, 'blink', t.blink[1])) {
    const near = inReach(ctx.s, m, t.blink[0]);
    if (near.length && gap(m, near[0]) > 1 && leap(ctx, m, near[0])) mark(m, 'blink', s.round);
  }
  return false;
}

/** After a walk: the ground it leaves on the tile it started from. */
export function leaveTrail(ctx: Ctx, m: MonsterState, start: number) {
  const { s, b, q } = ctx;
  const t = traitsOf(m)?.trail;
  if (!t || s.terrain[start] || b.region[start] < 0 || s.monsters.some((o) => o.alive && o.y * b.w + o.x === start)) return;
  if (q.exit && q.exit[1] * b.w + q.exit[0] === start) return;
  setTerrainTiles(ctx, [start], t);
}

/** After foe m's blow or shot at hero h (`before`: h's Body before it), when it wounded. */
export function afterWound(ctx: Ctx, m: MonsterState, h: HeroState, before: number) {
  const t = traitsOf(m);
  if (!t || !m.alive || h.body >= before) return;
  if (t.leech) restore(ctx, m, t.leech, 'leech');
  if (t.tide) changeDread(ctx, t.tide, 'event');
  if (!onBoard(h)) return;
  if (t.poison) setAil(ctx, h, 'poison', 1, t.poison);
  if (t.burn) setAil(ctx, h, 'burn', 1, t.burn);
  if (t.slow) setAil(ctx, h, 'slow', t.slow, AIL_ROUNDS);
  if (t.weaken) setAil(ctx, h, 'weak', t.weaken, AIL_ROUNDS);
  if (t.sunder) setAil(ctx, h, 'sunder', t.sunder, AIL_ROUNDS);
  if (t.root) root(ctx, m, h);
  if (t.rob && h.gold > 0) {
    const n = Math.min(t.rob, h.gold);
    h.gold -= n;
    ctx.ev.push({ t: 'trait', id: m.id, trait: 'rob', hero: h.id, n });
  }
  if (t.pilfer) pilfer(ctx, m, h);
  if (t.finish && h.body <= t.finish[0]) {
    ctx.ev.push({ t: 'trait', id: m.id, trait: 'finish', hero: h.id });
    damageHero(ctx, h, t.finish[1], 'hazard');
  }
}

// ---------------------------------------------------------------- the round start

/** Ailments take their toll and wear off. Poison and fire bite; water puts a burning hero out. */
export function ailRound(ctx: Ctx) {
  const { s } = ctx;
  for (const h of s.heroes) {
    if (!h.ails) continue;
    if (onBoard(h) && h.ails.burn && terrainAt(s, h.x, h.y) === 'water') delete h.ails.burn;
    for (const ail of ['poison', 'burn'] as const) {
      const a = h.ails[ail];
      if (!a || !onBoard(h)) continue;
      damageHero(ctx, h, a.n, ail === 'burn' ? 'fire' : 'poison');
      if (--a.left <= 0) delete h.ails[ail];
    }
    // the others hold through the round that starts, and are gone at the next one
    for (const ail of ['slow', 'weak', 'sunder'] as const) {
      const a = h.ails[ail];
      if (a && a.left-- <= 0) delete h.ails[ail];
    }
    if (!Object.keys(h.ails).length) delete h.ails;
    if (s.phase !== 'heroes') return;
  }
}

/** Whether m walks over tile i as if it were plain ground. */
export const skims = (ctx: Ctx, m: MonsterState, i: number) => Boolean(traitsOf(m)?.flies) && !terrainRule(ctx.s, i).pit;
