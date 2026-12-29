// The game's five lands as the editor shows them: their names, and any list of settings, people, pieces or quests under them.

import type { RegionId } from '../../src/content/world/region';
import { REGION_LIST } from '../../src/content/world/regions';
import type { Biome } from '../../src/engine/types';
import { EN } from './gameText';

export const LAND_LABELS = Object.fromEntries(REGION_LIST.map((r) => [r.id, EN[`region.${r.id}.name`]])) as Record<RegionId, string>;

/** The land an open-air setting is of (a village of thatch and lanes: Harrow Vale's); none under ground. */
export const landOfBiome = (b: Biome): RegionId | undefined => (b === 'village' ? 'vale' : REGION_LIST.find((r) => r.lands.some((l) => l === b))?.id);

export interface LandGroup<T> {
  land: RegionId;
  label: string;
  items: T[];
}

/** A list by land, in the lands' order; one with nothing in it is left out. */
export const byLand = <T>(items: readonly T[], landOf: (item: T) => RegionId | undefined): Array<LandGroup<T>> =>
  REGION_LIST.map(({ id }) => ({ land: id, label: LAND_LABELS[id], items: items.filter((x) => landOf(x) === id) })).filter((g) => g.items.length > 0);

/** The same with one land's own at the top: a chapter set there most likely wants them. */
export const nearestFirst = <T extends { land: RegionId }>(groups: readonly T[], land: RegionId | undefined): T[] => [...groups.filter((g) => g.land === land), ...groups.filter((g) => g.land !== land)];
