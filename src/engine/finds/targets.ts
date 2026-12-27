// What a used find may be aimed at, and whether it may be used now (the board shows it, the reducer checks it).

import { FINDS, type FindId } from '../../content/finds/finds';
import type { UseRule } from '../../content/finds/powers';
import { leapTiles, tilesInSight } from '../leap';
import { canTakeAction, foesNear, steady, steadyInSight } from '../queries';
import type { GameState, HeroState } from '../types';

export const useRule = (id: FindId): UseRule | null => {
  const r = FINDS[id];
  return r?.kind === 'use' ? r.use : null;
};

/** All it does is hold its target. */
export const onlyHolds = (use: UseRule): boolean => use.steps.every((st) => st[0] === 'freeze');

/** Ids of foes, tile indices, or the hero's own id. */
export function findTargets(s: GameState, h: HeroState, id: FindId): string[] {
  const use = useRule(id);
  if (!use) return [];
  if (use.aim === 'self') return [h.id];
  const range = use.range ?? 6;
  if (use.aim === 'foe') {
    // one that only holds does nothing to a boss that shakes holds off
    return foesNear(s, h.x, h.y, range).filter((m) => !onlyHolds(use) || !steady(s, m)).map((m) => m.id);
  }
  // a leap is no step: never onto a tile where a step would do something
  const leaps = use.steps.some((st) => st[0] === 'blink');
  return (leaps ? leapTiles(s, h, range) : tilesInSight(s, h, range)).map(String);
}

/** Why the hero cannot use a find now (an i18n key), or null. */
export function canUseFind(s: GameState, h: HeroState, id: FindId): string | null {
  const p = h.finds.pack.find((x) => x.id === id);
  if (!p || !useRule(id)) return 'err.noFind';
  if (!canTakeAction(s, h)) return 'err.acted';
  if ((p.ready ?? 0) > s.round) return 'err.findResting';
  if (findTargets(s, h, id).length) return null;
  return onlyHolds(useRule(id)!) && steadyInSight(s) ? 'err.steady' : 'err.noTarget';
}
