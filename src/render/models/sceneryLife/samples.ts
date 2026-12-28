import { AJAR, wick, type Lively } from './kinds';

const COG = 0.24; // the speed of a gear's rim, in tiles a second

export const SAMPLES_LIFE: Record<string, Lively> = {
  skull_pillar: { flames: [wick(0, 0.182, 0.3), wick(0.117, 0.212, 0.276), wick(-0.13, 0.216, 0.27)], light: { at: [0, 0.45, 0.85], color: 0xffb060, intensity: 0.45, flicker: 0.35 } },
  feast_table: { flames: [wick(-0.7, 0.703, -0.12)], light: { at: [-0.7, 0.85, -0.12], color: 0xffc27a, intensity: 1, flicker: 0.35 } },
  hearth_great: {
    flames: [
      { x: -0.18, y: 0.14, z: -0.04, w: 0.2, h: 0.3, seed: 1 },
      { x: 0.04, y: 0.16, z: -0.1, w: 0.26, h: 0.4, seed: 2 },
      { x: 0.22, y: 0.14, z: -0.02, w: 0.18, h: 0.26, seed: 3 },
    ],
    light: { at: [0, 0.55, 0.7], color: 0xff8a3a, intensity: 1.8, flicker: 0.6 },
  },
  orrery: {
    moves: { arm1: { turn: 'y', speed: 0.5 }, arm2: { turn: 'y', speed: 0.31 }, arm3: { turn: 'y', speed: 0.2 }, arm4: { turn: 'y', speed: 0.11 } },
    light: { at: [0, 1.4, 0.2], color: 0xffc85a, intensity: 0.7, flicker: 0.05 },
  },
  anvil_block: { light: { at: [0.5, 0.85, 0.3], color: 0xff7a2a, intensity: 0.3, flicker: 0.15 } },
  gear_train: { moves: { gear1: { turn: 'z', speed: COG / 0.4 }, gear2: { turn: 'z', speed: -COG / 0.26 }, gear3: { turn: 'z', speed: COG / 0.2 } } },
  root_altar: { flames: [wick(0.3, 0.553, 0.02), wick(-0.33, 0.533, 0.04)], light: { at: [0, 1.15, 0.45], color: 0xffb870, intensity: 0.5, flicker: 0.35 } },
  crystal_giant: { light: { at: [0, 0.75, 0.9], color: 0x4fb4ff, intensity: 0.7, flicker: 0.04 } },
  giant_clam: { light: { at: [0, 0.75, 0.75], color: 0xffe2c4, intensity: 0.25, flicker: 0.04 } },
  hanging_lantern: { moves: { swing: { swing: 'z', reach: 0.05, period: 3.6 } }, light: { at: [0, 1.5, 0], color: 0xffa850, intensity: 2, flicker: 0.25 } },
  door_crypt: { moves: { leaf: { opens: -AJAR } } },
  spear_saw: { moves: { saw: { slide: 0.27, period: 2.6, spin: 9 } } },
  tool_gong: { moves: { swing: { swing: 'x', reach: 0.05, period: 2.7 } } },
};
