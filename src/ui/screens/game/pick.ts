// What a tap on the board means on the heroes' turn: a pure function of the state, the target
// mode and what the tap hit, so the game screen only carries it out.
import { activeHero, adjacentDoors, atDoor, attackTargets, barrelBlast, boardOfState, canAct, doorBlock, folkOf, heroById, interactTargets, onBoard, pieceById, pieceTargets, reachable, touching, type InteractKind } from '../../../engine/queries';
import { canTravel, travelPath } from '../../../engine/travel';
import { folkNear } from '../../../engine/talk';
import { tradersNear } from '../../../engine/trade';
import type { FolkId } from '../../../content/world/folk';
import { DX, DY, type Action, type DoorState, type GameState, type HeroClass, type HeroState, type PieceState } from '../../../engine/types';
import type { PickResult } from '../../../render/scene/world';
import { modeAction, modePicksTile, type Mode } from './modes';

/** Someone to deal with: a trader (their id), or a villager. */
export type Met = { trade: string } | { talk: FolkId };

export type PickOutcome =
  /** `met`: a walk to someone's side, to deal with them on arrival. */
  | { dispatch: Action; met?: Met }
  /** Someone beside the hero. */
  | { met: Met }
  /** Says what stands on this tile. */
  | { tip: number }
  /** A tap that could hurt or strand the company: the first tap only says what a second would do. */
  | { confirm: PieceState; action: Action }
  /** Multiple interactables share the tapped tile: ask the player which one to use. */
  | { choose: string[] }
  /** A word for the player (an i18n key); `error` sounds the error. */
  | { toast: string; error?: boolean }
  /** A tap beside the targets of a mode: leave the mode. */
  | { cancelMode: true }
  | null;

/**
 * Things a tap answers only when it is not a walk there, and only after a first tap said what a
 * second would do: a chandelier overhead, a bridge underfoot. Every other thing the hero can use
 * answers a tap on any of its tiles at once (a chest, an altar, a brazier, a lever, a new piece…).
 */
const OVER_FLOOR: Partial<Record<InteractKind, true>> = { chandelier: true, bridge: true };

/** A powder barrel still standing on tile `i`. */
function barrelAt(s: GameState, i: number): PieceState | undefined {
  const w = boardOfState(s).w;
  return s.pieces?.find((p) => p.type === 'barrel' && !p.gone && p.y * w + p.x === i);
}

/** A trader or a villager deals with a hero beside them; the hero walks there by the shortest way when they can. */
function metPick(s: GameState, h: HeroState, t: { x: number; y: number }, near: boolean, met: Met): PickOutcome {
  const b = boardOfState(s);
  if (near) return { met };
  let best: { x: number; y: number; steps: number } | null = null;
  for (const [i, path] of reachable(s, h.id)) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    if ((!best || path.length < best.steps) && touching(s, b, x, y, t.x, t.y)) best = { x, y, steps: path.length };
  }
  if (best) return { dispatch: { a: 'move', x: best.x, y: best.y }, met };
  const way = travelPick(s, h, t.y * b.w + t.x);
  return way ? { ...way, met } : { tip: t.y * b.w + t.x };
}

/** With no foe in sight, a tap on known ground out of this turn's reach sends the whole company there. */
function travelPick(s: GameState, h: HeroState, i: number): { dispatch: Action } | null {
  if (!canTravel(s) || !onBoard(h) || !travelPath(s, h, i)?.length) return null;
  const w = boardOfState(s).w;
  return { dispatch: { a: 'travel', hero: h.id, x: i % w, y: Math.floor(i / w) } };
}

/** The same to a door, on whichever side of it the company can reach sooner. */
function travelToDoor(s: GameState, h: HeroState, d: DoorState): PickOutcome {
  const w = boardOfState(s).w;
  const ways = [d.y * w + d.x, (d.y + DY[d.d]) * w + d.x + DX[d.d]].map((i) => ({ i, n: travelPath(s, h, i)?.length ?? 0 })).filter((o) => o.n);
  return ways.length ? travelPick(s, h, ways.sort((a, c) => a.n - c.n)[0].i) : null;
}

/** `targets`: what the current mode can pick (see modes.ts). */
export function pickOutcome(s: GameState, mode: Mode, targets: string[], p: PickResult): PickOutcome {
  const b = boardOfState(s);
  const hh = activeHero(s);
  const tileId = p.tile;
  // target modes
  if (mode) {
    let target: string | null = null;
    if (p.figure?.startsWith('monster:')) target = p.figure.slice(8);
    else if (p.figure?.startsWith('hero:')) target = p.figure.slice(5);
    // a powder barrel is struck by tapping its tile
    if (mode.kind === 'attack' && !target && tileId != null) target = barrelAt(s, tileId)?.id ?? null;
    if (modePicksTile(mode) && tileId != null) target = String(tileId);
    return target && targets.includes(target) ? { dispatch: modeAction(mode, target, b.w) } : { cancelMode: true };
  }
  if (p.figure?.startsWith('hero:')) {
    const id = p.figure.slice(5) as HeroClass;
    if (heroById(s, id).downed !== undefined) {
      if (interactTargets(s, hh).some((t) => t.id === id)) return { dispatch: { a: 'interact', id } };
      if (tileId == null) return null;
      // a lit tile is one to walk to, whoever lies on it
      if (reachable(s, hh.id).has(tileId)) return { dispatch: { a: 'move', x: tileId % b.w, y: Math.floor(tileId / b.w) } };
      return travelPick(s, hh, tileId) ?? { toast: 'hud.reachFallen' };
    }
    if (id !== s.active) return { dispatch: { a: 'select', hero: id } };
  }
  if (p.figure?.startsWith('monster:')) {
    const id = p.figure.slice(8);
    if (canAct(s, hh) && attackTargets(s, hh).some((m) => m.id === id)) return { dispatch: { a: 'attack', target: id } };
  }
  if (tileId != null && !p.figure) {
    const barrel = barrelAt(s, tileId);
    if (barrel && pieceTargets(s, hh).includes(barrel.id)) {
      const action: Action = { a: 'attack', target: barrel.id };
      return barrelBlast(s, barrel.id).heroes.length ? { confirm: barrel, action } : { dispatch: action };
    }
  }
  if (p.door) {
    // a portcullis answers only to its lever
    const door = s.doors.find((d) => d.id === p.door);
    if (door?.portcullis && !door.open) return { toast: 'err.gate', error: true };
    if (adjacentDoors(s, hh).includes(p.door)) return { dispatch: { a: 'door', id: p.door } };
    // a locked, stuck or sealed door right there says what it wants
    const block = door && atDoor(door, hh) ? doorBlock(door, hh) : null;
    if (block) return { toast: block, error: true };
    const way = door && !door.open && !atDoor(door, hh) && travelToDoor(s, hh, door);
    if (way) return way;
  }
  if (tileId == null) return null;
  const trader = s.explored[tileId] === 1 && s.traders.find((t) => t.y * b.w + t.x === tileId);
  if (trader) return metPick(s, hh, trader, tradersNear(s, b, hh).includes(trader), { trade: trader.id });
  const folk = s.explored[tileId] === 1 && folkOf(s).find((f) => f.y * b.w + f.x === tileId);
  if (folk) return metPick(s, hh, folk, folkNear(s, b, hh).includes(folk), { talk: folk.id });
  const x = tileId % b.w;
  const y = Math.floor(tileId / b.w);
  // what the hero can use on the tapped tile (any tile of its footprint), as the engine lists it
  const there = interactTargets(s, hh).filter((t) => t.tiles.includes(tileId));
  const nowAll = there.filter((t) => !OVER_FLOOR[t.kind]);
  if (nowAll.length > 1) return { choose: nowAll.map((t) => t.id) };
  if (nowAll.length === 1) return { dispatch: { a: 'interact', id: nowAll[0].id } };
  const here = x === hh.x && y === hh.y;
  if (reachable(s, hh.id).has(tileId) && !here) return { dispatch: { a: 'move', x, y } };
  const over = there.find((t) => OVER_FLOOR[t.kind]);
  const piece = over && pieceById(s, over.id);
  if (piece && !here) return { confirm: piece, action: { a: 'interact', id: piece.id } };
  if (here) return null;
  const way = travelPick(s, hh, tileId);
  if (way) return way;
  return hh.turn.rolled == null ? { toast: 'err.rollFirst' } : null;
}

/** Why a tap `pickOutcome` had no answer for did nothing: a foe out of reach, ground too far (null: nothing worth saying). */
export function whyNothing(s: GameState, mode: Mode, p: PickResult): string | null {
  const h = activeHero(s);
  if (mode) return null;
  if (p.figure?.startsWith('monster:')) return canAct(s, h) ? 'err.noTarget' : 'err.acted';
  const b = boardOfState(s);
  if (p.tile == null || s.explored[p.tile] !== 1 || b.region[p.tile] < 0 || h.turn.rolled == null) return null;
  if (p.tile === h.y * b.w + h.x) return null;
  return h.turn.moveLeft > 0 ? 'err.tooFar' : 'err.noSteps';
}
