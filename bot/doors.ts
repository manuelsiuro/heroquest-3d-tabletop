// How the bot gets past the Deep Vaults' barred doors: the key, the switch, or a hard shoulder; and past a
// portcullis by its lever.

import { atDoor, bashTargets, boardOfState, interactables, leverOf, onBoard, reachable, switchOf } from '../src/engine/queries';
import { heroAtk } from '../src/engine/stats';
import type { DoorState, GameState, HeroState } from '../src/engine/types';
import { doorSides, gateOn, hazardsOn, plan } from './plan';
import { act, type BotRun, moveTo } from './run';
import { heldExit } from './sidequests';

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
    const sides = doorSides(door).map(([x, y]) => plan(s, h, x, y));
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
  const strongerNear = s.heroes.some((o) => onBoard(o) && o !== h && heroAtk(o) > heroAtk(h) && Math.abs(o.x - door.x) + Math.abs(o.y - door.y) <= 8);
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
  if (strongerNear) return atDoor(door, h) ? aside() : toDoor(true);
  return bash() ?? toDoor();
}

/**
 * The tile a hero leading a delve floor's prisoner walks to when the prisoner stands where the way
 * goes (`tile`: the first step, a doorway; nobody can end a walk on the prisoner, and the prisoner
 * always takes the tile just left): the reachable tile farthest from the prisoner, so they fall in
 * behind. -1: not that case.
 */
export function unblockPrisoner(s: GameState, h: HeroState, tile: number, held: number): number {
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

/**
 * The hero's path to `goal`, or, the way being barred, to what opens it; 'acted' when the hero just did
 * something about that, null when there is nothing to do.
 */
export function wayTo(run: BotRun, h: HeroState, [gx, gy]: [number, number]): number[] | 'acted' | null {
  const s = run.state;
  const p = plan(s, h, gx, gy);
  if (p.length) return p;
  const bar = gateOn(s, h, plan(s, h, gx, gy, true));
  if (!bar) return null;
  if (!bar.portcullis) {
    // a locked, stuck or sealed door: its key, its switch, or a hard shoulder
    const way = unbar(run, h, bar);
    if (way?.length) return way;
    // the prisoner following this hero stands in the doorway: off, so they fall in behind
    const c = s.companion;
    const off = c && atDoor(bar, c) ? unblockPrisoner(s, h, c.y * boardOfState(s).w + c.x, heldExit(s)) : -1;
    return off >= 0 && moveTo(run, off) ? 'acted' : null;
  }
  // a portcullis: pull its lever, or walk to it
  const lever = leverOf(s, bar.id);
  if (!lever) return null;
  if (interactables(s, h).includes(lever.id)) return act(run, { a: 'interact', id: lever.id }) ? 'acted' : null;
  const there = plan(s, h, lever.x, lever.y);
  if (there.length) return there;
  // the lever itself stands behind a barred door
  const next = gateOn(s, h, plan(s, h, lever.x, lever.y, true));
  return next && !next.portcullis ? unbar(run, h, next) : null;
}
