// Character miniatures: heroes, monsters and the companion. Every figure is a Blender
// model (public/models/<id>.glb, built by the scripts in blender/).
import type { HeroClass, MonsterType, QuestDef } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import { createGltfRig, disposeFigureCache, preloadFigures } from './gltfRig';

/** Loads the models a quest needs. Rejects if one cannot be fetched. */
export const loadFigures = (ids: readonly string[]) => preloadFigures(ids);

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

// The figures of a quest are loaded before its world is built (FigureGate): these throw if one is not.
export const createHeroRig = (cls: HeroClass, opts: RigOptions): Rig => createGltfRig(cls, opts, 'hero');
export const createCompanionRig = (opts: RigOptions): Rig => createGltfRig('companion', opts, 'companion');
export const createMonsterRig = (type: MonsterType, opts: RigOptions): Rig => createGltfRig(type, opts, 'monster');

export const disposeCharacterCache = disposeFigureCache;
