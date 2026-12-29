// All the lands, and which of them a place, a kind of open ground or a quest belongs to. The tables of
// each kind (../places.ts, ../talks.ts, ...) are made from these: ids are unique across the lands.

import type { QuestDef } from '../../../engine/types';
import { parseWorldId, questName } from '../ids';
import { REGION_IDS, type RegionDef, type RegionId } from '../region';
import { COAST } from './coast';
import { DEEP } from './deep';
import { DUNES } from './dunes';
import { RIME } from './rime';
import { VALE } from './vale';

export const REGIONS: Readonly<Record<RegionId, RegionDef>> = { vale: VALE, coast: COAST, dunes: DUNES, rime: RIME, deep: DEEP };
export const REGION_LIST: readonly RegionDef[] = REGION_IDS.map((id) => REGIONS[id]);

/** The land a campaign is played in (`region` as it is saved: none is Harrow Vale). */
export const regionIn = ({ region = 'vale' }: { region?: RegionId }): RegionDef => REGIONS[region];

/** The chapters of a campaign, in order. */
export const chaptersOf = (c: { region?: RegionId }): readonly QuestDef[] => regionIn(c).chapters;

/** One table of every land's. */
export const everywhere = <T>(of: (r: RegionDef) => Readonly<Record<string, T>>): Record<string, T> => Object.assign({}, ...REGION_LIST.map(of)) as Record<string, T>;

/** The land each of these ids is of. */
const landOf = (of: (r: RegionDef) => readonly string[]): ReadonlyMap<string, RegionDef> => new Map(REGION_LIST.flatMap((r) => of(r).map((id): [string, RegionDef] => [id, r])));

const PLACE_LAND = landOf((r) => Object.keys(r.places));
const CHAPTER_LAND = landOf((r) => r.chapters.map((q) => q.id));
const WILD_LAND = landOf((r) => r.lands);
const NAMED_LAND = landOf((r) => [...Object.keys(r.places), ...r.chapters.map((q) => q.id), ...r.quests.map((q) => questName(q.id)), ...r.works.map((x) => x.id)]);

/** The land a place lies in. */
export const regionOf = (place: string): RegionDef => PLACE_LAND.get(place) ?? VALE;

/** The land a quest is played in, a chapter, a place's board or an ambush; none: a floor of the Deep Vaults, a scenario. */
export function regionOfQuest(id: string): RegionDef | undefined {
  const world = parseWorldId(id);
  if (!world) return CHAPTER_LAND.get(id);
  return world.wild ? WILD_LAND.get(world.wild.land) : REGIONS[world.base.split('.')[0] as RegionId];
}

/** The land that a place, a quest or a work of this name belongs to, if any. */
export const regionNaming = (name: string): RegionDef | undefined => NAMED_LAND.get(name);

/** Whether a quest is a chapter of some land's campaign, as written (an author's changed copy is none). */
export const isChapter = (q: QuestDef): boolean => CHAPTER_LAND.get(q.id)?.chapters.includes(q) ?? false;
