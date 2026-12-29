// The models' entry point. Character miniatures: heroes, monsters, the companion, the captive and the traders; every
// figure is a Blender model (public/models/<id>.glb, built by the scripts in blender/). Also the
// switches shared by every model module: reduced motion and the teardown of their caches.
import { moveOf } from '../../content/bosses';
import { MONSTERS, figureKind, isCreature } from '../../content/monsters';
import { modelPath } from '../../content/catalogue';
import { folkFigure, type FolkId } from '../../content/world/folk';
import type { TraderId } from '../../content/traders';
import { folkHere } from '../../engine/folk';
import { questOf } from '../../engine/queries';
import type { BaseMonster, HeroClass, MonsterType, GameState } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import { disposeFlameMaterials } from './flame';
import type { FigureId } from './figureList';
import { forgetCreatures, freeFigures, preloadFigures } from './figureAssets';
import { createGltfRig } from './gltfRig';
import { disposeKitCaches } from './kitCache';
import { disposeRigParts } from './rigParts';
import { CAPTIVE_LOOK } from './captive';
import { VARIANT_LOOKS } from './variants';
import { companionFigure } from '../../content/sidequests';
import { questLooks } from '../../content/scenery';
import { forgetScenery, freeScenery, loadScenery } from './scenery';

/** What tells a piece of scenery among the ids to load. */
const LOOK = 'scenery/';

export { setModelsReducedMotion } from './motion';

/** Free what every model module holds on the graphics card: cached parts, materials, textures, flames, figure extras (renderer teardown). */
export function disposeModelCaches() {
  disposeKitCaches();
  disposeFlameMaterials();
  disposeRigParts();
  freeFigures();
  freeScenery();
}

/** Loads the models a quest needs. Rejects if one cannot be fetched. */
export const loadFigures = (ids: readonly string[]) => {
  const looks = ids.filter((id) => id.startsWith(LOOK)).map((id) => id.slice(LOOK.length));
  return Promise.all([preloadFigures(ids.filter((id) => !id.startsWith(LOOK))), loadScenery(looks)]).then(() => undefined);
};

/** The same before a new quest: the creatures of the last one that it does not need are let go. */
export function loadQuestFigures(ids: readonly string[]) {
  forgetCreatures(ids);
  forgetScenery(ids.filter((id) => id.startsWith(LOOK)).map((id) => id.slice(LOOK.length)));
  return loadFigures(ids);
}

/** A renderer of its own is done with the figures (the journal's stand): its creatures are let go. */
export function releaseFigures() {
  disposeRigParts();
  freeFigures();
  forgetCreatures([]);
}

/** The model a monster wears: one of FIGURE_IDS, or a catalogue creature's own (public/bestiary). */
export const monsterFigure = (type: MonsterType): FigureId | `bestiary/${string}` =>
  isCreature(type) ? (modelPath({ id: type, kind: 'creature' }) as `bestiary/${string}`) : (figureKind(type) as FigureKind);

/** A monster's figure, and those of whatever it may call or leave behind (and what they call in turn). */
export function monsterFigures(type: MonsterType): string[] {
  const seen = new Set<MonsterType>();
  const visit = (k: MonsterType) => {
    if (seen.has(k)) return;
    seen.add(k);
    const { traits, signature, ritual } = MONSTERS[k];
    if (ritual) visit('skeleton');
    if (traits?.summon) visit(traits.summon[0] as MonsterType);
    if (traits?.brood) visit(traits.brood[0] as MonsterType);
    for (const st of signature?.steps ?? []) if (st[0] === 'call') visit(st[1] as MonsterType);
  };
  visit(type);
  return [...seen].map(monsterFigure);
}

/**
 * Every figure that can appear in a game, and every piece of scenery (`scenery/<id>`) on its map: the party, the monsters on the board and those they,
 * the quest's triggers or the tide may bring, the companion (on a delve floor, a rescue's captive), the traders and villagers on its map.
 */
export function gameFigures(s: GameState): string[] {
  const quest = questOf(s);
  const ids = new Set<string>(s.heroes.map((h) => h.cls));
  const add = (type: MonsterType) => monsterFigures(type).forEach((id) => ids.add(id));
  for (const f of folkHere(quest, s.facts)) ids.add(folkFigure(f.id));
  for (const m of s.monsters) {
    add(m.type);
    m.phase2Summon?.forEach(add);
    for (const phase of [1, 2] as const) for (const st of moveOf({ ...m, phase })?.steps ?? []) if (st[0] === 'call') add(st[1] as MonsterType);
  }
  quest.triggers?.forEach((tr) => tr.spawn.forEach((x) => add(x.type)));
  // the wanderer, and what dungeon events bring in any quest (engine/tide.ts)
  if (!quest.peaceful) for (const type of [s.wanderer, 'goblin', 'skeleton'] as const) add(type);
  if (quest.companion) ids.add(companionFigure(quest));
  for (const t of s.traders) ids.add(t.trader);
  for (const look of questLooks(quest)) ids.add(LOOK + look);
  if (s.pieces.some((p) => p.type === 'beast_pen')) add('hound');
  return [...ids];
}

// The figures of a quest are loaded before its world is built (FigureGate): these throw if one is not.
export const createHeroRig = (cls: HeroClass, opts: RigOptions): Rig => createGltfRig(cls, opts, 'hero');
/** The one a quest's company brings home, in the figure of `companionFigure`. */
export const createCompanionRig = (opts: RigOptions, figure: ReturnType<typeof companionFigure> = 'companion'): Rig => (figure === 'captive' ? createCaptiveRig(opts) : createGltfRig(figure, opts, 'companion'));
/** A Deep Vaults rescue's captive: a figure of its own, an old prisoner in rags and broken shackles (the written quest's companion is createCompanionRig). */
export const createCaptiveRig = (opts: RigOptions): Rig => createGltfRig('captive', { ...opts, look: CAPTIVE_LOOK }, 'companion');
export const createTraderRig = (id: TraderId, opts: RigOptions): Rig => createGltfRig(id, opts, 'companion');
/** One of the vale's people. */
export const createFolkRig = (id: FolkId, opts: RigOptions): Rig => createGltfRig(folkFigure(id), opts, 'companion');
export const createMonsterRig = (type: MonsterType, opts: RigOptions): Rig => createGltfRig(monsterFigure(type), VARIANT_LOOKS[type] ? { ...opts, look: VARIANT_LOOKS[type] } : opts, 'monster');

/** The kinds that have a figure of their own (not variants): what figureKind gives. */
type FigureKind = Exclude<BaseMonster, 'goblin_hexer' | 'orc_crusher' | 'bone_archer' | 'bone_knight' | 'hound_alpha'>;

