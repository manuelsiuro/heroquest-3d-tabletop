import { wick, type Lively } from './kinds';

export const CAVES_LIFE: Record<string, Lively> = {
  // Caves
  mushroom_tall: { light: { at: [0.1, 0.55, 0.95], color: 0x5fe8c8, intensity: 0.5, flicker: 0.04 } },
  puffball: { moves: { spores: { bob: 0.07, period: 5.5 } } },
  spider_nest: { moves: { pulse: { bob: 0.007, period: 1.5 } } },
  hive_mound: { moves: { walk: { turn: 'y', speed: 0.16 }, climb: { bob: 0.055, period: 4.2 } } },
  hot_spring: { moves: { bubbles: { bob: 0.014, period: 1.3 }, more: { bob: 0.016, period: 0.9 } } },
  glow_worm_rock: { light: { at: [0, 0.45, 1], color: 0x7dff9a, intensity: 0.35, flicker: 0.06 } },
  hermit_nook: { flames: [wick(0.17, 0.487, -0.09)], light: { at: [0.1, 0.95, 0.6], color: 0xffb460, intensity: 0.5, flicker: 0.35 } },
  // On the floor
  lily_pads: { moves: { one: { bob: 0.004, period: 3.1 }, two: { bob: 0.004, period: 2.3 } } },
  glow_moss: { light: { at: [0, 0.75, 0], color: 0x4fe0c8, intensity: 0.35, flicker: 0.03 } },
  small_crystals: { light: { at: [0, 0.8, 0.1], color: 0x4fb4ff, intensity: 0.3, flicker: 0.04 } },
  wax_pool: { flames: [wick(-0.12, 0.137, -0.08), wick(0.23, 0.102, 0.13)], light: { at: [0.05, 0.8, 0.35], color: 0xffb870, intensity: 0.35, flicker: 0.35 } },
  // Overhead
  hanging_cage: { moves: { cage: { turn: 'y', speed: 0.22 } } },
  hanging_banners: { moves: { a: { swing: 'x', reach: 0.09, period: 3.4 }, b: { swing: 'x', reach: 0.07, period: 2.7 }, c: { swing: 'x', reach: 0.08, period: 4.1 } } },
  stalactites: { moves: { drip: { bob: 0.05, period: 2.2 }, drop: { bob: 0.045, period: 3.1 } } },
  hanging_bones: { moves: { outer: { turn: 'y', speed: 0.18 }, inner: { turn: 'y', speed: -0.32 } } },
  hanging_chains: { moves: { hook: { swing: 'z', reach: 0.05, period: 3.3 }, long: { swing: 'x', reach: 0.06, period: 3.9 }, short: { swing: 'z', reach: 0.05, period: 2.4 } } },
  hanging_cocoons: { moves: { slow: { swing: 'z', reach: 0.025, period: 5.2 }, twitch: { swing: 'x', reach: 0.07, period: 0.85 } } },
  hanging_censer: { moves: { swing: { swing: 'z', reach: 0.07, period: 3.8 } } },
  hanging_crystal: { light: { at: [0, 1.35, 0.8], color: 0xb478ff, intensity: 0.55, flicker: 0.2 } },
};
