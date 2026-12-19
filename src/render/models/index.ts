// The models' entry point. Character miniatures: heroes, monsters, the companion and the captive; every
// figure is a Blender model (public/models/<id>.glb, built by the scripts in blender/). Also the
// switches shared by every model module: reduced motion and the teardown of their caches.
import { figureKind } from '../../content/monsters';
import type { HeroClass, MonsterType, QuestDef } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import { disposeFlameMaterials } from './flame';
import type { FigureId } from './figureList';
import { createGltfRig, disposeFigureCache, preloadFigures } from './gltfRig';
import { disposeKitCaches } from './kitCache';
import { CAPTIVE_LOOK } from './captive';
import { VARIANT_LOOKS } from './variants';
import { companionFigure } from '../../content/sidequests';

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
 * wandering, the companion (on a delve floor, a rescue's captive). Typed as FigureId, so a hero
 * class or monster type without a figure fails to compile (a variant wears its kind's figure: figureKind).
 */
export function questFigures(quest: QuestDef, party: readonly HeroClass[]): FigureId[] {
  const ids = new Set<FigureId>(party);
  const add = (type: MonsterType) => ids.add(figureKind(type) as FigureKind);
  for (const m of quest.monsters) {
    add(m.type);
    m.phase2Summon?.forEach(add);
  }
  quest.triggers?.forEach((tr) => tr.spawn.forEach((x) => add(x.type)));
  add(quest.wanderer);
  // a delve floor's companion is a rescue's captive (as World draws it), a written quest's the cartographer
  if (quest.companion) ids.add(companionFigure(quest));
  return [...ids];
}

// The figures of a quest are loaded before its world is built (FigureGate): these throw if one is not.
export const createHeroRig = (cls: HeroClass, opts: RigOptions): Rig => createGltfRig(cls, opts, 'hero');
export const createCompanionRig = (opts: RigOptions): Rig => createGltfRig('companion', opts, 'companion');
/** A Deep Vaults rescue's captive: a figure of its own, an old prisoner in rags and broken shackles (the written quest's companion is createCompanionRig). */
export const createCaptiveRig = (opts: RigOptions): Rig => createGltfRig('captive', { ...opts, look: CAPTIVE_LOOK }, 'companion');
export const createMonsterRig = (type: MonsterType, opts: RigOptions): Rig => createGltfRig(figureKind(type), VARIANT_LOOKS[type] ? { ...opts, look: VARIANT_LOOKS[type] } : opts, 'monster');

/** The kinds that have a figure of their own (not variants): what figureKind gives. */
type FigureKind = Exclude<MonsterType, 'goblin_hexer' | 'orc_crusher' | 'bone_archer' | 'bone_knight' | 'hound_alpha'>;

