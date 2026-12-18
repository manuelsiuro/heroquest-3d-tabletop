// The models' entry point. Character miniatures: heroes, monsters and the companion; every
// figure is a Blender model (public/models/<id>.glb, built by the scripts in blender/). Also the
// switches shared by every model module: reduced motion and the teardown of their caches.
import type { HeroClass, MonsterType, QuestDef } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import { disposeFlameMaterials } from './flame';
import type { FigureId } from './figureList';
import { createGltfRig, disposeFigureCache, preloadFigures } from './gltfRig';
import { disposeKitCaches } from './kitCache';

export { setModelsReducedMotion } from './motion';

/** Free what every model module holds on the graphics card: cached parts, materials, textures, flames, figure extras (renderer teardown). */
export function disposeModelCaches() {
  disposeKitCaches();
  disposeFlameMaterials();
  disposeFigureCache();
}

/** Loads the models a quest needs. Rejects if one cannot be fetched. */
export const loadFigures = (ids: readonly string[]) => preloadFigures(ids);

/**
 * Every figure that can appear in a quest: the party, the monsters placed, summoned, triggered or
 * wandering, the companion. Typed as FigureId, so a hero class or monster type without a figure
 * fails to compile.
 */
export function questFigures(quest: QuestDef, party: readonly HeroClass[]): FigureId[] {
  const ids = new Set<FigureId>(party);
  for (const m of quest.monsters) {
    ids.add(m.type);
    m.phase2Summon?.forEach((x) => ids.add(x));
  }
  quest.triggers?.forEach((tr) => tr.spawn.forEach((x) => ids.add(x.type)));
  ids.add(quest.wanderer);
  if (quest.companion) ids.add('companion');
  return [...ids];
}

// The figures of a quest are loaded before its world is built (FigureGate): these throw if one is not.
export const createHeroRig = (cls: HeroClass, opts: RigOptions): Rig => createGltfRig(cls, opts, 'hero');
export const createCompanionRig = (opts: RigOptions): Rig => createGltfRig('companion', opts, 'companion');
export const createMonsterRig = (type: MonsterType, opts: RigOptions): Rig => createGltfRig(type, opts, 'monster');

/** @deprecated scene/world.ts still calls this: use disposeModelCaches. */
export const disposeCharacterCache = disposeFigureCache;
