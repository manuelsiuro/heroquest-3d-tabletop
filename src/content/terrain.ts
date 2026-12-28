import { Terrain } from '../engine/types';

/** Numbers the terrain rules and the help text use. */
export const TERRAIN = {
  /** Movement it costs to enter water or rubble (plain ground costs 1). */
  roughCost: 2,
  /** Damage to whoever enters embers (cause 'fire'). */
  embersDamage: 1,
  /** A monster on a dark tile is seen only by a hero within this Chebyshev distance. */
  darkSight: 1,
  /** Damage to whoever enters acid. */
  acidDamage: 1,
  /** A step on bones wakes the foes within this Chebyshev distance. */
  boneNoise: 4,
  /** Burning oil: damage to whoever stands in it as it catches, and the rounds it burns. */
  oilDamage: 2,
  oilRounds: 2,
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
  /** What its damage is, where it is not fire. */
  cause?: 'hazard';
  /** Ends the walk of whoever enters (not a creature that flies). */
  stops?: boolean;
  /** Gone once somebody walked into it. */
  tears?: boolean;
  /** A hero whose walk ends on it, or turns there, slides one tile on (once a turn). */
  slides?: boolean;
  /** Wakes the foes within this distance when a hero enters. */
  wakes?: number;
  /** Fire clears it. */
  burnsOff?: boolean;
}

export const TERRAIN_RULES: Record<Terrain, TerrainRule> = {
  water: { cost: TERRAIN.roughCost },
  rubble: { cost: TERRAIN.roughCost },
  chasm: { pit: true },
  embers: { burns: TERRAIN.embersDamage },
  dark: { hides: true },
  bridge: {},
  mud: { cost: TERRAIN.roughCost },
  ice: { slides: true },
  brambles: { stops: true, burnsOff: true },
  web: { stops: true, tears: true, burnsOff: true },
  bones: { wakes: TERRAIN.boneNoise },
  acid: { burns: TERRAIN.acidDamage, cause: 'hazard' },
  grass: { hides: true, burnsOff: true },
  oil: { burnsOff: true },
};
