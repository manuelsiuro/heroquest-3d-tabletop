// Side quests of the Deep Vaults' floors: every number the rules, the generator and the texts
// use, the relics', captives' and champions' names (texts `relic.<id>`, `captive.<id>`, `champion.<id>`), and what each
// kind pays. A floor carries none, one or two, more on deeper and bigger floors.

import { ELITE_TRAITS } from '../engine/types';
import type { ConsumableId, EliteTrait, MonsterType, QuestDef, SidequestKind } from '../engine/types';
import type { DelveSize } from './delve/spec';
import type { FolkId } from './world/folk';
import { parseWorldId, questName } from './world/ids';
import { regionOfQuest } from './world/regions';

export const SIDEQUEST = {
  /** The prisoner's Body once freed (foes next to them strike them when no hero holds their eye). */
  prisonerBody: 4,
  /** The prisoner's defence dice (they block like a hero: Sun or Star). */
  prisonerDef: 2,
  /** The prisoner is safe once within this many king's-move steps of the stair (the stair up on the last floor). */
  stairReach: 1,
  /** Braziers to light: from min to max. */
  braziersMin: 3,
  braziersMax: 4,
  /** A champion's extra Body over its kind (its elite trait adds one more). */
  championBody: 1,
  /** The gold in a relic's chest (beside the relic): relicGold + relicGoldPerDepth × depth. */
  relicGold: 10,
  relicGoldPerDepth: 5,
  /** Side quests a floor tries for: base + perDepth × depth + the size's bonus, rounded down after a random 0..1. */
  countBase: 0.7,
  countPerDepth: 0.35,
  countMax: 2,
  /**
   * On a floor whose stair is no farther than a set walk (DELVE_SIZES' exitWalk: huge floors), the
   * side quests' rooms (and the braziers) lie within this share of that walk from the start: the
   * farthest rooms of such a floor are hundreds of steps away, and the tide is too high long
   * before the company could get there and back.
   */
  exitWalkReach: 0.9,
};

/** More side quests on bigger floors (added to the expected count). */
export const SIDEQUEST_SIZE_BONUS: Record<DelveSize, number> = { long: 0, vast: 0.3, huge: 0.6, stress: 0.6, colossal: 0.6, shapes: 0.3 };

/** How often each kind is drawn (one of each at most per floor). */
export const SIDEQUEST_WEIGHT: Record<SidequestKind, number> = { rescue: 3, relic: 3, champion: 3, braziers: 2 };

/** Gold a side quest pays (plus perDepth × depth), and the consumables that come with it. */
export const SIDEQUEST_REWARD: Record<SidequestKind, { gold: number; perDepth: number; items: ConsumableId[] }> = {
  rescue: { gold: 40, perDepth: 15, items: ['draught'] },
  relic: { gold: 50, perDepth: 15, items: [] },
  champion: { gold: 30, perDepth: 15, items: ['fire_flask'] },
  // the vault's chest is the treasure: its gold and two consumables
  braziers: { gold: 60, perDepth: 20, items: ['draught', 'ember_scroll'] },
};

/** Experience each kind is worth when done (engine/sidequest.ts gives it through gainXp). */
export const SIDEQUEST_XP: Record<SidequestKind, number> = { rescue: 30, relic: 25, champion: 35, braziers: 25 };

/** Relics a floor may hide (texts `relic.<id>`; the written quests' relics are not among them). */
export const SIDE_RELICS = ['ashglass_chalice', 'pale_lodestone', 'oath_censer', 'gloam_mirror', 'tidewright_horn', 'saltbone_reliquary'] as const;

/** The captives a rescue may free, one per floor (texts `captive.<id>`; every one wears the captive's figure, 'captive', not the written quests' companion's). */
export const CAPTIVES = ['corwen', 'aldous', 'tobin', 'emeric', 'harl', 'jory', 'osric', 'wendel'] as const;

/** The captive of a floor's rescue (its id), if it has one. */
export const captiveOf = (q: Pick<QuestDef, 'sidequests'>): string | undefined => q.sidequests?.find((d) => d.kind === 'rescue')?.captive;

/** The text key of a floor's captive's name (`captive.<id>`), or "the captive" on a floor whose goal is a rescue. */
export const captiveKey = (q: Pick<QuestDef, 'sidequests'> & { id?: string }): string => {
  const id = captiveOf(q);
  if (id) return `captive.${id}`;
  const place = q.id ? parseWorldId(q.id) : null;
  if (place?.wild) return 'companion.carter';
  const land = q.id ? regionOfQuest(q.id) : undefined;
  if (land && land.id !== 'vale') return `companion.${place ? questName(place.base) : q.id}`;
  if (place?.base === 'vale.burners') return 'companion.burner';
  return q.id === 'cartographer' ? 'companion.name' : 'side.prisoner.name';
};

/** The figure a quest's companion wears: a delve floor's (one with side quests) is a rescue's captive, a written quest's the companion, or somebody of its own. */
export const companionFigure = (q: Pick<QuestDef, 'sidequests' | 'companion'>): FolkId | 'captive' | 'lad' | 'companion' => q.companion?.figure ?? (q.sidequests?.length ? 'captive' : 'companion');

/** Named champions (texts `champion.<id>`). */
export const CHAMPIONS = ['varnok', 'silt_mother', 'cinderjaw', 'hask', 'gorrum', 'pale_tithe', 'sorrel', 'ulm'] as const;

/** The traits a champion may carry: every elite trait. */
export const CHAMPION_TRAITS: readonly EliteTrait[] = ELITE_TRAITS;

/**
 * The kinds a champion may be, with weights, by depth (0: the first floor): the old kinds and the
 * depths' own (content/delve/upgrades.ts). Never one that rises from its bones (a skeleton, a bone
 * archer, a bone knight): the quest asks for it slain for good.
 */
export function championTypes(depth: number): Array<[MonsterType, number]> {
  const d = Math.min(depth, 4);
  return [
    ['orc', 4],
    ['hound', 2],
    ['goblin_hexer', 1],
    ['ghoul', d >= 1 ? 2 : 0],
    ['cultist', d >= 1 ? 1 : 0],
    ['orc_crusher', d >= 1 ? 2 : 0],
    ['hound_alpha', d >= 1 ? 1 : 0],
    ['weaver', d >= 1 ? 1 : 0],
    ['revenant', d >= 2 ? 2 : 0],
    ['wraith', d >= 2 ? 1 : 0],
    ['hulk', d >= 2 ? 2 : 0],
    ['sentinel', d >= 3 ? 1 : 0],
  ];
}

/** A guard posted in a prisoner's cell or a relic's room that had no foe, by depth. */
export const guardType = (depth: number): MonsterType => (depth >= 2 ? 'orc' : depth >= 1 ? 'skeleton' : 'goblin');
