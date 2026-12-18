// What a tap on the board means on the heroes' turn: a pure function of the state, the target
// mode and what the tap hit, so the game screen only carries it out.
import { activeHero, adjacentDoors, atDoor, attackTargets, barrelBlast, boardOfState, canAct, doorBlock, interactables, pieceTargets, reachable } from '../../../engine/queries';
import type { Action, GameState, HeroClass, PieceState } from '../../../engine/types';
import type { PickResult } from '../../../render/scene/world';
import { modeAction, modePicksTile, type Mode } from './modes';

export type PickOutcome =
  | { dispatch: Action }
  /** A tap that could hurt or strand the company: the first tap only says what a second would do. */
  | { confirm: PieceState; action: Action }
  /** A word for the player (an i18n key); `error` sounds the error. */
  | { toast: string; error?: boolean }
  /** A tap beside the targets of a mode: leave the mode. */
  | { cancelMode: true }
  | null;

/** A powder barrel still standing on tile `i`. */
function barrelAt(s: GameState, i: number): PieceState | undefined {
  const w = boardOfState(s).w;
  return s.pieces?.find((p) => p.type === 'barrel' && !p.gone && p.y * w + p.x === i);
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
  }
  if (tileId == null) return null;
  const x = tileId % b.w;
  const y = Math.floor(tileId / b.w);
  // chests, altars and shrines, braziers (any tile of their footprint), the prisoner
  const inter = interactables(s, hh);
  const chest = s.chests.find((c) => c.x === x && c.y === y && inter.includes(c.id));
  const prop = s.props.find((pp) => pp.x === x && pp.y === y && inter.includes(pp.id));
  const fi = b.furnitureAt[tileId];
  const brazier = fi >= 0 && inter.includes(`f${fi}`) ? `f${fi}` : null;
  const comp = s.companion && s.companion.x === x && s.companion.y === y && inter.includes('companion');
  // a lever, a statue or a rune stone fills its tile: tapping it pulls, shoves or touches; a found sconce answers a tap too
  const solid = s.pieces?.find((pp) => ['lever', 'statue', 'runestone', 'sconce'].includes(pp.type) && pp.x === x && pp.y === y && inter.includes(pp.id));
  if (chest || prop || brazier || comp || solid) return { dispatch: { a: 'interact', id: chest?.id ?? prop?.id ?? brazier ?? solid?.id ?? 'companion' } };
  const here = x === hh.x && y === hh.y;
  if (reachable(s, hh.id).has(tileId) && !here) return { dispatch: { a: 'move', x, y } };
  // a chandelier overhead or a bridge underfoot, when the tap is not a walk there
  const overhead = s.pieces?.find(
    (pp) => inter.includes(pp.id) && ((pp.type === 'chandelier' && pp.x === x && pp.y === y) || (pp.type === 'bridge' && pp.tiles?.includes(tileId)))
  );
  if (overhead && !here) return { confirm: overhead, action: { a: 'interact', id: overhead.id } };
  if (hh.turn.rolled == null && !here) return { toast: 'err.rollFirst' };
  return null;
}

