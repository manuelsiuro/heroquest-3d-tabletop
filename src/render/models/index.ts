// Character miniatures: heroes, monsters and the companion.
// Figures listed in MODELLED come from Blender (public/models/<id>.glb); the
// rest are still built in code until their model is made.
import type { HeroClass, MonsterType, QuestDef } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import { createHeroRig as codeHero, createCompanionRig as codeCompanion } from './heroes';
import { createMonsterRig as codeMonster } from './monsters';
import { disposeCharacterCache as disposeCodeCache } from './rigkit';
import { createGltfRig, disposeFigureCache, hasFigure, preloadFigures } from './gltfRig';

import { MODELLED } from './figureList';

export { heroColor, HERO_COLORS } from './heroes';
export { MODELLED };

/** Loads the Blender models a quest needs. Rejects if one cannot be fetched. */
export const loadFigures = (ids: readonly string[]) => preloadFigures(ids.filter((id) => MODELLED.includes(id)));

/** Every figure that can appear in a quest: the party, the monsters placed, summoned, triggered or wandering, the companion. */
export function questFigures(quest: QuestDef, party: readonly HeroClass[]): string[] {
  const ids = new Set<string>(party);
  for (const m of quest.monsters) {
    ids.add(m.type);
    m.phase2Summon?.forEach((x) => ids.add(x));
  }
  quest.triggers?.forEach((tr) => tr.spawn.forEach((x) => ids.add(x.type)));
  ids.add(quest.wanderer);
  if (quest.companion) ids.add('companion');
  return [...ids];
}

export const createHeroRig = (cls: HeroClass, opts: RigOptions): Rig => (hasFigure(cls) ? createGltfRig(cls, opts, 'hero') : codeHero(cls, opts));
export const createCompanionRig = (opts: RigOptions): Rig => (hasFigure('companion') ? createGltfRig('companion', opts, 'companion') : codeCompanion(opts));
export const createMonsterRig = (type: MonsterType, opts: RigOptions): Rig => (hasFigure(type) ? createGltfRig(type, opts, 'monster') : codeMonster(type, opts));

export function disposeCharacterCache() {
  disposeCodeCache();
  disposeFigureCache();
}
