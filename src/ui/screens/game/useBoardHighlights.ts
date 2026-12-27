// The board's highlights on the heroes' turn: where the active hero can walk and the path under
// the pointer, or, in a target mode, what can be picked (a fire flask also shows what it would burn).
import { useEffect, type RefObject } from 'react';
import { SPELLS } from '../../../content/spells';
import { blastTiles } from '../../../engine/combatPreview';
import { attackTargets, barrelBlast, boardOfState, canAct, flaskArea, flaskVictims, foesNear, meleeTargets, pieceTargets } from '../../../engine/queries';
import { besideFoe } from '../../../engine/finds/blow';
import { guardShoots, guardTiles, onGuard } from '../../../engine/guard';
import { canTravel, travelPath } from '../../../engine/travel';
import { HERO_ORDER, type GameState, type HeroClass, type HeroState, type MonsterState } from '../../../engine/types';
import type { World } from '../../../render/scene/world';
import { isTileTarget, modePicksTile, type Mode } from './modes';

/** Board tiles of a list of targets (figures and barrels by where they stand). */
function targetTiles(s: GameState, targets: string[]): number[] {
  const w = boardOfState(s).w;
  return targets
    .map((id): number | null => {
      if (isTileTarget(id)) return Number(id);
      const thing = s.monsters.find((m) => m.id === id) ?? s.pieces?.find((p) => p.id === id) ?? s.heroes.find((h) => h.id === id);
      return thing ? thing.y * w + thing.x : null;
    })
    .filter((x): x is number => x != null);
}

/** The figures of a list of targets, as the board names them (barrels are not figures: they show as target tiles only). */
const figureTargets = (s: GameState, targets: string[]): string[] =>
  targets.filter((id) => !isTileTarget(id) && !s.pieces?.some((p) => p.id === id)).map((id) => (HERO_ORDER.includes(id as HeroClass) ? `hero:${id}` : `monster:${id}`));

export function useBoardHighlights(
  world: RefObject<World | null>,
  o: { s: GameState; h: HeroState | null; reach: Map<number, number[]> | null; mode: Mode; targets: string[]; hover: number | null; /** Standing guard waits for a yes: show its tiles. */ guarding: boolean; busy: boolean }
) {
  const { s, h, reach, mode, targets, hover, guarding, busy } = o;
  useEffect(() => {
    const w = world.current;
    if (!w) return;
    const b = boardOfState(s);
    // the tiles watched stay lit while the foes move; not an archer's: they would cover the whole room, a boss's marks with it
    const guarded = s.heroes.filter((x) => onGuard(s, b, x) && !guardShoots(x)).flatMap((x) => guardTiles(s, b, x));
    if (busy || !h) {
      w.setHighlights({ guarded });
      w.setTargets([]);
      return;
    }
    if (guarding) {
      w.setHighlights({ guarded: [...guarded, ...guardTiles(s, b, h)], selected: h.y * b.w + h.x });
      w.setTargets([]);
      return;
    }
    /** Who makes a blow at the foes struck together with h: where they stand. */
    const beside = (foes: MonsterState[]) => foes.filter((m) => meleeTargets(s, h).includes(m)).flatMap((m) => besideFoe(s, h, m) ?? []).map((a) => a.y * b.w + a.x);
    const xy = (tile: number): [number, number] => [tile % b.w, Math.floor(tile / b.w)];
    if (mode) {
      const tt = targetTiles(s, targets);
      // a fire flask over a tile it can reach: the square it would burn, and the foes in it
      if (mode.kind === 'belt' && mode.item === 'fire_flask' && hover != null && targets.includes(String(hover))) {
        const [x, y] = xy(hover);
        const burnt = flaskVictims(s, x, y);
        w.setHighlights({ tiles: tt, aoe: flaskArea(s, x, y), targets: burnt.map((m) => m.y * b.w + m.x), hover });
        w.setTargets(burnt.map((m) => `monster:${m.id}`));
        return;
      }
      // AoE spell (e.g. ember_burst) over a tile it can reach: show the blast area and foes inside
      if (mode.kind === 'spell' && modePicksTile(mode) && hover != null && targets.includes(String(hover))) {
        const aoe = blastTiles(s, ...xy(hover), SPELLS[mode.spell].radius ?? 1);
        const aoeSet = new Set(aoe);
        const foes = s.monsters.filter((m) => m.alive && aoeSet.has(m.y * b.w + m.x));
        w.setHighlights({ tiles: tt, aoe, targets: foes.map((m) => m.y * b.w + m.x), hover });
        w.setTargets(foes.map((m) => `monster:${m.id}`));
        return;
      }
      // Attacking a powder barrel: show its blast zone on hover
      if (mode.kind === 'attack' && hover != null) {
        const barrel = s.pieces?.find((p) => !p.gone && p.type === 'barrel' && p.y * b.w + p.x === hover);
        if (barrel && targets.includes(barrel.id)) {
          const blast = barrelBlast(s, barrel.id);
          w.setHighlights({ targets: tt, aoe: blastTiles(s, barrel.x, barrel.y, 1), path: blast.monsters.map((m) => m.y * b.w + m.x), hover });
          w.setTargets(figureTargets(s, targets));
          return;
        }
      }
      // a spell that spreads round its caster: how far, and who is in it
      if (mode.kind === 'spell' && SPELLS[mode.spell].target === 'self' && SPELLS[mode.spell].radius) {
        const foes = foesNear(s, h.x, h.y, SPELLS[mode.spell].radius!);
        w.setHighlights({ aoe: blastTiles(s, h.x, h.y, SPELLS[mode.spell].radius!), targets: foes.map((m) => m.y * b.w + m.x), hover });
        w.setTargets(foes.map((m) => `monster:${m.id}`));
        return;
      }
      const allies = mode.kind === 'attack' ? beside(meleeTargets(s, h)) : [];
      w.setHighlights(modePicksTile(mode) ? { tiles: tt, hover } : { targets: tt, allies, hover });
      w.setTargets(figureTargets(s, targets));
      return;
    }
    w.setTargets(canAct(s, h) ? attackTargets(s, h).map((m) => `monster:${m.id}`) : []);
    // out of this turn's reach, with no foe in sight: the way the company would walk together
    const path = hover != null && (reach?.get(hover) ?? (canTravel(s) ? travelPath(s, h, hover) : null));
    const barrels = targetTiles(s, pieceTargets(s, h));
    const hoveredBarrel =
      hover != null && canAct(s, h)
        ? s.pieces?.find((p) => !p.gone && p.type === 'barrel' && p.y * b.w + p.x === hover && pieceTargets(s, h).includes(p.id))
        : undefined;
    const aimed = canAct(s, h) ? s.monsters.filter((m) => m.alive && m.y * b.w + m.x === hover) : [];
    w.setHighlights({
      guarded,
      allies: beside(aimed),
      reach: reach ? reach.keys() : [],
      path: path || undefined,
      aoe: hoveredBarrel ? blastTiles(s, hoveredBarrel.x, hoveredBarrel.y, 1) : undefined,
      targets: barrels.length ? barrels : undefined,
      hover,
      selected: h.y * b.w + h.x,
    });
  }, [world, s, h, reach, mode, targets, hover, guarding, busy]);
}
