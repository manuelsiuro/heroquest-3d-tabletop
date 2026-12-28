import { wick, type Lively } from './kinds';

export const WORKS_LIFE: Record<string, Lively> = {
  forge_hearth: {
    flames: [
      { x: -0.22, y: 0.52, z: -0.02, w: 0.16, h: 0.2, seed: 1 },
      { x: 0.03, y: 0.54, z: -0.08, w: 0.2, h: 0.26, seed: 2 },
      { x: 0.26, y: 0.52, z: 0, w: 0.15, h: 0.18, seed: 3 },
    ],
    light: { at: [0, 0.95, 1], color: 0xff8a3a, intensity: 1.6, flicker: 0.5 },
  },
  bellows_great: { moves: { lung: { swing: 'z', reach: 0.07, period: 5.2 } } },
  quench_trough: { moves: { steam: { turn: 'y', speed: 0.7 }, dipper: { bob: 0.008, period: 3.4 } } },
  crucible_stand: { light: { at: [0.3, 1.05, 0.65], color: 0xffa040, intensity: 0.8, flicker: 0.25 } },
  boiler: { light: { at: [0, 0.4, 1.05], color: 0xff8030, intensity: 0.7, flicker: 0.4 } },
  pipe_manifold: { moves: { steam: { turn: 'y', speed: 1.6 } } },
  slag_heap: { light: { at: [0.05, 0.85, 0.85], color: 0xff4a1e, intensity: 0.5, flicker: 0.15 } },

  broken_pipe: { moves: { fall: { turn: 'y', speed: 3.2 } } },
  water_clock: {
    moves: {
      bowl1: { swing: 'z', reach: 0.16, period: 5 },
      bowl2: { swing: 'z', reach: 0.16, period: 7 },
      bowl3: { swing: 'z', reach: 0.14, period: 9 },
    },
  },
  gargoyle_fountain: { moves: { fall: { turn: 'y', speed: 4 } } },
  reed_bed: {
    moves: {
      reeds1: { swing: 'z', reach: 0.035, period: 4.6 },
      reeds2: { swing: 'x', reach: 0.03, period: 5.7 },
      reeds3: { swing: 'z', reach: 0.028, period: 3.9 },
    },
  },
  eel_barrel: { moves: { eel: { bob: 0.02, period: 2.3 } } },

  ore_vein: { light: { at: [0.1, 0.9, 0.85], color: 0x5fe0b0, intensity: 0.35, flicker: 0.05 } },
  gem_cluster: { light: { at: [0.05, 0.95, 0.8], color: 0xff4a50, intensity: 0.4, flicker: 0.05 } },
  miner_shrine: {
    flames: [wick(0.26, 0.072, 0.26), wick(-0.27, 0.057, 0.24)],
    light: { at: [-0.1, 0.75, 0.8], color: 0xffb860, intensity: 0.6, flicker: 0.3 },
  },

  kelp_forest: {
    moves: {
      kelp1: { swing: 'z', reach: 0.07, period: 6.4 },
      kelp2: { swing: 'x', reach: 0.055, period: 7.3 },
      kelp3: { swing: 'z', reach: 0.05, period: 5.5 },
    },
  },
  octopus_jar: { moves: { arm: { swing: 'z', reach: 0.11, period: 6.8 } } },

  rubble_beam: { moves: { smoke: { turn: 'y', speed: 0.5 } } },
};
