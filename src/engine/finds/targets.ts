// What a used find may be aimed at, and whether it may be used now (the board shows it, the reducer checks it).

import { FINDS, type FindId } from '../../content/finds/finds';
import type { UseRule } from '../../content/finds/powers';
import { questById } from '../../content/quests';
import { cheb } from '../board';
import { eventful } from '../delveFoes';
import { lineOfSight } from '../los';
import { boardOfState, canTakeAction, hazardous, isFree, monsterVisible, visibleOf } from '../queries';
import type { GameState, HeroState, MonsterState } from '../types';

export const useRule = (id: FindId): UseRule | null => {
  const r = FINDS[id];
  return r?.kind === 'use' ? r.use : null;
};

/** Foes in sight of (x, y) within r tiles. */
export function foesNear(s: GameState, x: number, y: number, r: number): MonsterState[] {
  const b = boardOfState(s);
  const vis = visibleOf(s);
  return s.monsters.filter((m) => monsterVisible(s, vis, m) && cheb(m.x, m.y, x, y) <= r && lineOfSight(b, s.doors, x, y, m.x, m.y));
}

/** Ids of foes, tile indices, or the hero's own id. */
export function findTargets(s: GameState, h: HeroState, id: FindId): string[] {
  const use = useRule(id);
  if (!use) return [];
  if (use.aim === 'self') return [h.id];
  const range = use.range ?? 6;
  if (use.aim === 'foe') return foesNear(s, h.x, h.y, range).map((m) => m.id);
  const b = boardOfState(s);
  const vis = visibleOf(s);
  const leap = use.steps.some((st) => st[0] === 'blink');
  const ctx = { s, b, q: questById(s.questId), ev: [] };
  const out: string[] = [];
  for (let y = Math.max(0, h.y - range); y <= Math.min(b.h - 1, h.y + range); y++)
    for (let x = Math.max(0, h.x - range); x <= Math.min(b.w - 1, h.x + range); x++) {
      const i = y * b.w + x;
      if (!vis[i] || s.explored[i] !== 1 || b.region[i] < 0 || !lineOfSight(b, s.doors, h.x, h.y, x, y)) continue;
      // a leap is no step: never onto a tile where a step would do something
      if (leap && (!isFree(s, b, x, y) || hazardous(s, i) || eventful(ctx, x, y))) continue;
      out.push(String(i));
    }
  return out;
}

/** Why the hero cannot use a find now (an i18n key), or null. */
export function canUseFind(s: GameState, h: HeroState, id: FindId): string | null {
  const p = h.finds?.pack.find((x) => x.id === id);
  if (!p || !useRule(id)) return 'err.noFind';
  if (!canTakeAction(s, h)) return 'err.acted';
  if ((p.ready ?? 0) > s.round) return 'err.findResting';
  return findTargets(s, h, id).length ? null : 'err.noTarget';
}
