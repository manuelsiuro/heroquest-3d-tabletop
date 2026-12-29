// Where a quest is played, for the words said over it: the vaults, another land's halls, or open ground.
import { OPEN_AIR, type Biome } from '../../engine/types';
import { questById } from '../quests';
import { isWorld } from './ids';
import { regionOfQuest } from './regions';

/** Open ground: no walls to read, no dungeon. */
export const openAir = (biome: Biome): boolean => (OPEN_AIR as readonly Biome[]).includes(biome);

/** The vaults of Varnhold (or the deep ones): open ground is no vault, and another land's cellars and hulls are not theirs. */
export const inVaults = (questId: string): boolean => !isWorld(questId) && (regionOfQuest(questId)?.id ?? 'vale') === 'vale' && !openAir(questById(questId).biome);
