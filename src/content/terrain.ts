import { Terrain } from '../engine/types';

/** Numbers the terrain rules and the help text use. */
export const TERRAIN = {
  /** Movement it costs to enter water or rubble (plain ground costs 1). */
  roughCost: 2,
  /** Damage to whoever enters embers (cause 'fire'). */
  embersDamage: 1,
  /** A monster on a dark tile is seen only by a hero within this Chebyshev distance. */
  darkSight: 1,
};

/** What a terrain does to whoever enters or stands on it (absent: nothing; plain ground costs 1 to enter). */
export interface TerrainRule {
  /** Movement it costs to enter. */
  cost?: number;
  /** Damage (fire) to whoever enters; monsters never walk or appear on it, heroes' paths avoid it. */
  burns?: number;
  /** Nobody stands on it: a figure pushed in falls to its death, a shoved statue fills it. */
  pit?: boolean;
  /** A monster on it is seen only by a hero within TERRAIN.darkSight. */
  hides?: boolean;
}

export const TERRAIN_RULES: Record<Terrain, TerrainRule> = {
  water: { cost: TERRAIN.roughCost },
  rubble: { cost: TERRAIN.roughCost },
  chasm: { pit: true },
  embers: { burns: TERRAIN.embersDamage },
  dark: { hides: true },
  bridge: {},
};
