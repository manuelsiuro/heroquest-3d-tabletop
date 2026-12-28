import type { Lively } from './kinds';

export const TRAPS_LIFE: Record<string, Lively> = {
  pit_spiked: { hole: [0.78, 0.78] },
  pit_water: { hole: [0.78, 0.78] },
  pit_grave: { hole: [0.72, 0.72] },
  pit_plank: { hole: [0.78, 0.78] },
  glyph_skull: { light: { at: [0, 0.8, 0.3], color: 0x6aff9a, intensity: 0.3, flicker: 0.2 } },
};
