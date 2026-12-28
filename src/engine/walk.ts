// A hero's walk, step by step, and what its steps set off: traps, lurkers, loot, keys, embers, the
// exit. The reducer's `move` and the company's journey (travel.ts) both walk through here.

import { DREAD } from '../content/dread';
import { TALENT } from '../content/growth';
import { hasTalent } from './growth';
import { findSum } from '../content/finds/sum';
import { TRAPS } from '../content/traps';
import { TRINKET } from '../content/trinkets';
import { cheb, dirBetween } from './board';
import { damageHero, mindResist, resolveAttack } from './combat';
import { heroActor, monsterActor } from './ctx';
import type { Ctx } from './ctx';
import { countHits, rollRunes } from './dice';
import { pickUpKeys } from './doors';
import { gatherAt } from './loot';
import { lineOfSight, passable } from './los';
import { atExit, tryEscape } from './outcome';
import { companionAt, hazardous, heroAt, monsterAt, moveCost, onBoard, standable, terrainRule } from './queries';
import { prisonerAtStair } from './sidequest';
import { nearestFree } from './spawn';
import { enterRoom } from './tide';
import { setAil } from './traits/passive';
import { calm, shift, TRAP_WAYS, wakeNear } from './trapWays';
import { DX, DY, type HeroState } from './types';
import { changeDread, setTerrainTiles, updateVision } from './world';

/**
 * A walk, step by step. What a step does besides moving the hero (a relic, loot or a key picked
 * up, embers, the exit, a new room, a trap, a lurking ghoul) is listed again in foeWays.ts
 * eventful, for a hulk's throw, which is no step: a new on-step effect goes in both.
 */
export function walk(ctx: Ctx, h: HeroState, path: number[]) {
  const { s, b } = ctx;
  const comp = s.companion;
  const led = Boolean(comp && comp.freed && !comp.escaped && comp.leader === h.id);
  // where nobody may stop: on an ally, a foe, or a shrine that rose as the hero came into its room
  // (a companion led by this hero makes way, see makeRoom)
  const shared = (tx: number, ty: number) =>
    !standable(s, b, ty * b.w + tx) || Boolean(monsterAt(s, tx, ty)) || s.heroes.some((o) => o !== h && onBoard(o) && o.x === tx && o.y === ty) || (!led && companionAt(s, tx, ty));
  // where the hero falls back to if the walk stops there
  let lastFree = { x: h.x, y: h.y };
  for (const i of path) {
    const nx = i % b.w;
    const ny = (i - nx) / b.w;
    // (that shrine again: the hero stops before it)
    if (i === path[path.length - 1] && !standable(s, b, i)) break;
    const hidden = monsterAt(s, nx, ny);
    // a veiled hero slips past unseen foes, but cannot end the walk on one
    if (hidden && (!h.veil || i === path[path.length - 1])) {
      hidden.aware = true;
      hidden.lurking = false;
      ctx.ev.push({ t: 'ambush', hero: h.id, id: hidden.id });
      break;
    }
    const px = h.x;
    const py = h.y;
    h.x = nx;
    h.y = ny;
    h.turn.moveLeft = Math.max(0, h.turn.moveLeft - moveCost(s, i));
    ctx.ev.push({ t: 'step', who: heroActor(h.id), x: nx, y: ny });
    if (comp && led && !comp.escaped && !(comp.x === nx && comp.y === ny)) {
      // follow into the tile just left, unless an ally or a foe stands there (it catches up later)
      if (!shared(px, py)) {
        comp.x = px;
        comp.y = py;
        ctx.ev.push({ t: 'step', who: { kind: 'companion' }, x: px, y: py });
      }
    } else if (comp && led && !comp.escaped) {
      // passing through the companion: swap places
      comp.x = px;
      comp.y = py;
      ctx.ev.push({ t: 'step', who: { kind: 'companion' }, x: px, y: py });
    }
    // a delve floor's prisoner who reached the stair is safe (engine/sidequest.ts)
    if (s.sidequests) prisonerAtStair(ctx);
    const drop = s.dropped.findIndex((d) => d.x === nx && d.y === ny);
    if (drop >= 0 && !h.relic) {
      h.relic = s.dropped[drop].relic;
      s.dropped.splice(drop, 1);
      ctx.ev.push({ t: 'pickup', hero: h.id, relic: h.relic });
    }
    gatherAt(ctx, h, nx, ny);
    if (s.keys) pickUpKeys(ctx, h, nx, ny);
    if (!shared(nx, ny)) lastFree = { x: nx, y: ny };
    // embers burn whoever walks onto them
    const burn = terrainRule(s, i).burns;
    if (burn) {
      damageHero(ctx, h, burn, terrainRule(s, i).cause ?? 'fire');
      if (!onBoard(h)) break;
    }
    if (atExit(ctx, h) && tryEscape(ctx, h)) return makeRoom(ctx);
    // the first step into a room may meet what it holds
    const ambushed = enterRoom(ctx, h, b.region[i]);
    const trap = s.traps.find((t) => t.x === nx && t.y === ny && !t.spent);
    let stop = false;
    if (trap) {
      springTrap(ctx, h, trap.id);
      stop = true;
    } else if (underfoot(ctx, h, i, px, py, path)) stop = true;
    // the owl lens spots traps ahead (the walk stops so the hero can go round), a ghoul bursts out
    if (onBoard(h) && owlLens(ctx, h)) stop = true;
    if (onBoard(h) && burstLurkers(ctx, h)) stop = true;
    if (stop) {
      updateVision(ctx);
      break;
    }
    if (updateVision(ctx).length || ambushed) break;
  }
  // stopped early (ambush, spotted foe, trap) where nobody may stop: step back
  if (onBoard(h) && shared(h.x, h.y)) {
    h.x = lastFree.x;
    h.y = lastFree.y;
    ctx.ev.push({ t: 'step', who: heroActor(h.id), x: h.x, y: h.y });
  }
  makeRoom(ctx);
}

/** What the ground does to a hero besides its cost and its damage: brambles and webs hold, bones crack, ice carries on. True: the walk ends. */
function underfoot(ctx: Ctx, h: HeroState, i: number, px: number, py: number, path: number[]): boolean {
  const { s, b } = ctx;
  const rule = terrainRule(s, i);
  if (rule.wakes) {
    const woke = wakeNear(ctx, h.x, h.y, rule.wakes);
    if (woke.length) ctx.ev.push({ t: 'crack', hero: h.id, woke });
  }
  if (rule.stops) {
    h.turn.moveLeft = 0;
    if (rule.tears) setTerrainTiles(ctx, [i], null);
    return true;
  }
  // (once a turn: whoever means to stand there gets there)
  if (!rule.slides || h.turn.slid) return false;
  const d = dirBetween(px, py, h.x, h.y);
  const on = (h.y + DY[d]) * b.w + h.x + DX[d];
  // (straight on over the ice, nothing happens)
  if (d < 0 || path[path.indexOf(i) + 1] === on) return false;
  if (!passable(b, s.doors, h.x, h.y, d) || !calm(ctx, on)) return false;
  h.turn.slid = true;
  shift(ctx, h, on % b.w, Math.floor(on / b.w), 'slide');
  return true;
}

/** A walk that ends early may leave the companion under a hero or a foe: they step onto the nearest free tile. */
function makeRoom(ctx: Ctx) {
  const { s } = ctx;
  const c = s.companion;
  if (!c || c.escaped || !(heroAt(s, c.x, c.y) || monsterAt(s, c.x, c.y))) return;
  const at = nearestFree(ctx, c.x, c.y, false, (i) => !hazardous(s, i)) ?? nearestFree(ctx, c.x, c.y);
  if (!at) return;
  [c.x, c.y] = at;
  ctx.ev.push({ t: 'step', who: { kind: 'companion' }, x: c.x, y: c.y });
}

/** Owl lens, a find's eyes, the Pathfinder: hidden traps within reach and in sight are found. Returns true when one was. */
function owlLens(ctx: Ctx, h: HeroState): boolean {
  const { s, b } = ctx;
  const range = Math.max(h.trinket === 'owl_lens' ? TRINKET.owlRange : 0, findSum(h, 'eyes'), hasTalent(h, 'pathfinder') ? TALENT.pathRange : 0);
  if (!range) return false;
  let traps = 0;
  for (const t of s.traps) {
    if (t.found || t.spent || cheb(t.x, t.y, h.x, h.y) > range) continue;
    if (!lineOfSight(b, s.doors, h.x, h.y, t.x, t.y)) continue;
    t.found = true;
    traps++;
  }
  if (traps) ctx.ev.push({ t: 'found', traps, secrets: 0, hero: h.id });
  return traps > 0;
}

/** Lurking ghouls next to the hero burst out and strike at once. Returns true when one did. */
function burstLurkers(ctx: Ctx, h: HeroState): boolean {
  const lurkers = ctx.s.monsters.filter((m) => m.alive && m.lurking && cheb(m.x, m.y, h.x, h.y) <= 1);
  for (const m of lurkers) {
    m.lurking = false;
    m.aware = true;
    ctx.ev.push({ t: 'lurk', id: m.id, hero: h.id });
    if (onBoard(h)) resolveAttack(ctx, monsterActor(m.id), heroActor(h.id), m.atk);
  }
  return lurkers.length > 0;
}

function springTrap(ctx: Ctx, h: HeroState, trapId: string) {
  const { s } = ctx;
  const trap = s.traps.find((t) => t.id === trapId)!;
  trap.found = true;
  trap.spent = true;
  h.turn.moveLeft = 0;
  changeDread(ctx, DREAD.trap, 'trap');
  const def = TRAPS[trap.type];
  if (def.dice) {
    const dice = rollRunes(s, def.dice);
    const dmg = countHits(dice);
    ctx.ev.push({ t: 'trap', hero: h.id, trap: trap.type, damage: dmg, dice });
    if (dmg) damageHero(ctx, h, dmg, def.cause);
    return;
  }
  const dmg = def.damage ?? 0;
  const way = TRAP_WAYS[trap.type]?.(ctx, h, trap);
  ctx.ev.push({ t: 'trap', hero: h.id, trap: trap.type, damage: dmg, ...way?.tell });
  // a splashing trap (the glyph) strikes the hero and every hero next to them (Mind save halves arcane glyph damage)
  const struck = def.splash ? s.heroes.filter((o) => onBoard(o) && cheb(o.x, o.y, h.x, h.y) <= 1) : [h];
  for (const o of struck) {
    const taken = trap.type === 'glyph' && mindResist(ctx, o, 'glyph') ? Math.floor(dmg / 2) : dmg;
    if (taken > 0) damageHero(ctx, o, taken, def.cause);
  }
  if (!onBoard(h)) return;
  if (def.ail) setAil(ctx, h, ...def.ail);
  way?.after?.();
}
