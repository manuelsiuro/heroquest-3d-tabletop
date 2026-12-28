import { wick, type Lively } from './kinds';

/** Skull, candle length: SKULLS and SKULL_CANDLES of blender/scenery/halls.py. */
const SKULLS: [number, number, number, number][] = [
  [0, 1.04, 0, 0.08],
  [0.27, 0.86, 0.06, 0.05],
  [-0.28, 0.9, 0.04, 0.065],
  [0.13, 0.76, 0.24, 0.045],
  [-0.17, 0.72, 0.22, 0.06],
  [0.18, 0.95, -0.2, 0.07],
  [-0.13, 0.93, -0.22, 0.04],
];

/** A bowl full of fire, its coals at height y. */
const bowl = (y: number) => [
  { x: 0, y, z: 0, w: 0.3, h: 0.44, seed: 1 },
  { x: -0.12, y: y - 0.01, z: 0.06, w: 0.2, h: 0.28, seed: 2 },
  { x: 0.12, y: y - 0.01, z: 0.05, w: 0.19, h: 0.3, seed: 3 },
  { x: 0.02, y: y - 0.01, z: -0.12, w: 0.2, h: 0.27, seed: 4 },
];

export const HALLS_LIFE: Record<string, Lively> = {
  cauldron_tripod: {
    flames: [
      { x: -0.1, y: 0.07, z: 0.1, w: 0.12, h: 0.16, seed: 1 },
      { x: 0.1, y: 0.07, z: 0.07, w: 0.13, h: 0.17, seed: 2 },
      { x: 0.01, y: 0.08, z: -0.08, w: 0.14, h: 0.15, seed: 3 },
    ],
    light: { at: [0, 0.5, 0.85], color: 0xff8a3a, intensity: 1, flicker: 0.5 },
  },
  mirror_stand: { moves: { glass: { swing: 'x', reach: 0.035, period: 7.5 } } },
  grandfather_clock: { moves: { pendulum: { swing: 'z', reach: 0.13, period: 2 } } },
  bookcase_ladder: { light: { at: [0.5, 0.75, 0.85], color: 0xffb060, intensity: 0.45, flicker: 0.2 } },
  writing_desk: { flames: [wick(-0.34, 0.807, -0.35)], light: { at: [-0.25, 1.35, 0.35], color: 0xffc27a, intensity: 0.45, flicker: 0.35 } },
  map_table: { flames: [wick(-0.745, 0.742, -0.21)], light: { at: [-0.5, 1.3, 0.35], color: 0xffc27a, intensity: 0.5, flicker: 0.35 } },
  globe_stand: { moves: { globe: { turn: 'y', speed: 0.16 } } },
  specimen_jars: { light: { at: [0, 0.75, 0.85], color: 0xa8e8b8, intensity: 0.4, flicker: 0.05 } },
  alembic_tower: { flames: [{ x: -0.19, y: 0.26, z: 0, w: 0.06, h: 0.1, seed: 1 }], light: { at: [0, 0.6, 0.85], color: 0xffa860, intensity: 0.3, flicker: 0.25 } },
  summoning_desk: {
    flames: [wick(-0.38, 0.618, -0.27), wick(-0.27, 0.548, -0.29), wick(0.05, 0.648, -0.28), wick(-0.13, 0.523, -0.27)],
    light: { at: [-0.1, 1.25, 0.4], color: 0xffa860, intensity: 0.55, flicker: 0.4 },
  },
  crystal_ball: { light: { at: [0, 1.15, 0.75], color: 0xa878ff, intensity: 0.55, flicker: 0.08 } },
  rune_tablet: { light: { at: [0, 0.75, 0.85], color: 0xffd890, intensity: 0.4, flicker: 0.05 } },
  caged_raven: { moves: { body: { swing: 'z', reach: 0.045, period: 3.9 }, head: { swing: 'z', reach: 0.3, period: 5.3 } } },
  war_banner_stand: { moves: { cloth: { swing: 'x', reach: 0.045, period: 4.4 } } },
  brazier_dragon: { flames: bowl(0.7), light: { at: [0, 1.4, 0.25], color: 0xff8a3a, intensity: 1.8, flicker: 0.6 } },
  brazier_blue: { flames: bowl(0.68), flameStyle: 'blue', light: { at: [0, 1.4, 0.3], color: 0x5a9aff, intensity: 1.4, flicker: 0.4 } },
  candelabrum_skull: { flames: SKULLS.map(([x, y, z, h]) => wick(x, y + 0.062 + h, z)), light: { at: [0, 1.45, 0.65], color: 0xffb870, intensity: 0.8, flicker: 0.35 } },
};
