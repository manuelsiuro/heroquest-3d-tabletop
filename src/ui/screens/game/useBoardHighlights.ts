// The board's highlights on the heroes' turn: where the active hero can walk and the path under
// the pointer, or, in a target mode, what can be picked (a fire flask also shows what it would burn).
import { useEffect, type RefObject } from 'react';
import { BELT_NUMBERS } from '../../../content/items';
import { inside } from '../../../engine/board';
import { lineOfSight } from '../../../engine/los';
import { attackTargets, boardOfState, canAct, flaskVictims, pieceTargets } from '../../../engine/queries';
import { HERO_ORDER, type GameState, type HeroClass, type HeroState } from '../../../engine/types';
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

/** The tiles a fire flask landing on (x, y) would burn: its square, not through walls. */
function flaskArea(s: GameState, x: number, y: number): number[] {
  const b = boardOfState(s);
  const r = BELT_NUMBERS.flaskRadius;
  const out: number[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (inside(b, nx, ny) && b.region[ny * b.w + nx] >= 0 && lineOfSight(b, s.doors, x, y, nx, ny)) out.push(ny * b.w + nx);
    }
  return out;
}

export function useBoardHighlights(
  world: RefObject<World | null>,
  o: { s: GameState; h: HeroState | null; reach: Map<number, number[]> | null; mode: Mode; targets: string[]; hover: number | null; busy: boolean }
) {
  const { s, h, reach, mode, targets, hover, busy } = o;
  useEffect(() => {
    const w = world.current;
    if (!w) return;
    if (busy || !h) {
      w.setHighlights({});
      w.setTargets([]);
      return;
    }
    const b = boardOfState(s);
    // barrels are not figures: they show as target tiles only
    const figure = (id: string) => !isTileTarget(id) && !s.pieces?.some((pp) => pp.id === id);
    if (mode) {
      const tt = targetTiles(s, targets);
      // a fire flask over a tile it can reach: the square it would burn, and the foes in it
      if (mode.kind === 'belt' && mode.item === 'fire_flask' && hover != null && targets.includes(String(hover))) {
        const x = hover % b.w;
        const y = Math.floor(hover / b.w);
        const burnt = flaskVictims(s, x, y);
        w.setHighlights({ tiles: tt, path: flaskArea(s, x, y), targets: burnt.map((m) => m.y * b.w + m.x), hover });
        w.setTargets(burnt.map((m) => `monster:${m.id}`));
        return;
      }
      w.setHighlights(modePicksTile(mode) ? { tiles: tt, hover } : { targets: tt, hover });
      w.setTargets(targets.filter(figure).map((x) => (HERO_ORDER.includes(x as HeroClass) ? `hero:${x}` : `monster:${x}`)));
      return;
    }
    w.setTargets(canAct(s, h) ? attackTargets(s, h).map((m) => `monster:${m.id}`) : []);
    const path = hover != null && reach?.get(hover);
    const barrels = targetTiles(s, pieceTargets(s, h));
    w.setHighlights({
      reach: reach ? reach.keys() : [],
      path: path ? path : undefined,
      targets: barrels.length ? barrels : undefined,
      hover,
      selected: h.y * b.w + h.x,
    });
  }, [world, s, h, reach, mode, targets, hover, busy]);
}
