import { wick, type Lively } from './kinds';

/** The lit cups of the votive rack: column and row. */
const LIT: [number, number][] = [
  [1, 0],
  [3, 0],
  [1, 1],
  [2, 1],
  [5, 1],
  [2, 2],
  [5, 2],
  [1, 3],
  [3, 3],
];

export const TOMBS_LIFE: Record<string, Lively> = {
  ossuary_heap: { flames: [wick(0, 0.552, -0.01)], light: { at: [0, 1.15, 0.5], color: 0xffb060, intensity: 0.3, flicker: 0.35 } },
  soul_lamp: { light: { at: [0, 0.9, 0.85], color: 0x7fb8ff, intensity: 0.6, flicker: 0.12 } },
  lich_reliquary: { light: { at: [0, 0.8, 0.9], color: 0x5cff7a, intensity: 0.45, flicker: 0.08 } },
  votive_rack: {
    flames: LIT.map(([i, j]) => ({ x: -0.33 + 0.11 * i, y: 0.375 + 0.17 * j, z: 0.22 - 0.15 * j, w: 0.032, h: 0.065, seed: i * 3 + j * 7 })),
    light: { at: [0, 1, 0.95], color: 0xff7040, intensity: 0.6, flicker: 0.3 },
  },
  incense_burner: { moves: { smoke: { turn: 'y', speed: 0.8 } } },
  saint_statue: {
    flames: [wick(-0.2, 0.272, 0.3), wick(-0.09, 0.237, 0.33), wick(0.17, 0.257, 0.31), wick(0.27, 0.227, 0.24)],
    light: { at: [0, 0.6, 1], color: 0xffb870, intensity: 0.5, flicker: 0.35 },
  },
  stained_screen: { light: { at: [0, 0.8, 0.9], color: 0xa8a8ff, intensity: 0.4, flicker: 0.05 } },
  brand_brazier: {
    flames: [
      { x: -0.12, y: 0.36, z: 0.04, w: 0.13, h: 0.18, seed: 1 },
      { x: 0.1, y: 0.36, z: -0.08, w: 0.16, h: 0.23, seed: 2 },
      { x: 0.06, y: 0.35, z: 0.14, w: 0.1, h: 0.13, seed: 3 },
    ],
    light: { at: [0, 1.05, 0.4], color: 0xff7a30, intensity: 1.2, flicker: 0.5 },
  },
  gibbet: { moves: { cage: { swing: 'z', reach: 0.045, period: 4.4 } } },
  water_torture: { moves: { drop: { bob: 0.008, period: 1.9 } } },
  dead_tree_noose: { moves: { rope: { swing: 'z', reach: 0.09, period: 3.4 } } },
  grave_lantern: {
    moves: { moth: { turn: 'y', speed: 1.7 } },
    flames: [wick(0.13, 0.861, -0.02)],
    light: { at: [0.15, 1, 0.75], color: 0xffb860, intensity: 0.7, flicker: 0.25 },
  },
};
