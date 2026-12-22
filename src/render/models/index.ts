// The models' entry point. Character miniatures: heroes, monsters, the companion and the captive; every
// figure is a Blender model (public/models/<id>.glb, built by the scripts in blender/). Also the
// switches shared by every model module: reduced motion and the teardown of their caches.
import { MONSTERS, figureKind, isCreature } from '../../content/monsters';
import { modelPath } from '../../content/catalogue';
import type { BaseMonster, HeroClass, MonsterType, QuestDef } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import { disposeFlameMaterials } from './flame';
import type { FigureId } from './figureList';
import { createGltfRig, disposeFigureCache, forgetCreatures, preloadFigures } from './gltfRig';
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

/** The same before a new quest: the creatures of the last one that it does not need are let go. */
export function loadQuestFigures(ids: readonly string[]) {
  forgetCreatures(ids);
  return preloadFigures(ids);
}

/** The model a monster wears: one of FIGURE_IDS, or a catalogue creature's own (public/bestiary). */
const figureId = (type: MonsterType): FigureId | `bestiary/${string}` =>
  isCreature(type) ? (modelPath({ id: type, kind: 'creature' }) as `bestiary/${string}`) : (figureKind(type) as FigureKind);

/** A monster's figure, and those of whatever it may call or leave behind (and what they call in turn). */
export function monsterFigures(type: MonsterType): string[] {
  const seen = new Set<MonsterType>();
  const visit = (k: MonsterType) => {
    if (seen.has(k)) return;
    seen.add(k);
    const { traits, signature } = MONSTERS[k];
    if (traits?.summon) visit(traits.summon[0] as MonsterType);
    if (traits?.brood) visit(traits.brood[0] as MonsterType);
    for (const st of signature?.steps ?? []) if (st[0] === 'call') visit(st[1] as MonsterType);
  };
  visit(type);
  return [...seen].map(figureId);
}

/**
 * Every figure that can appear in a quest: the party, the monsters placed, summoned, triggered or
 * wandering, the companion (on a delve floor, a rescue's captive). Typed as FigureId, so a hero
 * class or monster type without a figure fails to compile (a variant wears its kind's figure: figureKind).
 */
export function questFigures(quest: QuestDef, party: readonly HeroClass[]): string[] {
  const ids = new Set<string>(party);
  const add = (type: MonsterType) => monsterFigures(type).forEach((id) => ids.add(id));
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
export const createMonsterRig = (type: MonsterType, opts: RigOptions): Rig => createGltfRig(figureId(type), VARIANT_LOOKS[type] ? { ...opts, look: VARIANT_LOOKS[type] } : opts, 'monster');

/** The kinds that have a figure of their own (not variants): what figureKind gives. */
type FigureKind = Exclude<BaseMonster, 'goblin_hexer' | 'orc_crusher' | 'bone_archer' | 'bone_knight' | 'hound_alpha'>;

