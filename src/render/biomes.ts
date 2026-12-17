// The look of each quest's setting: stone, light, air. Room themes choose the
// paving and the wall style inside it (see scene/environ.ts). No effect on the rules.

import type { Biome, Theme } from '../engine/types';

export type WallStyle = 'ashlar' | 'rubble' | 'brick' | 'ossuary' | 'carved' | 'panel' | 'soot' | 'mossy' | 'timber' | 'marble';
export type Air = 'dust' | 'embers' | 'mist' | 'ash';
export type RoomTheme = Theme | 'corridor';

export interface BiomeDef {
  /** Wall stone colour. */
  stone: string;
  /** Trim: wall caps, posts, base course. */
  trim: string;
  /** Multiplies every floor colour (r, g, b). */
  floor: [number, number, number];
  /** Wall style of corridors and of rooms with no style of their own. */
  wall: WallStyle;
  /** Rock outside the map. */
  rock: string;
  /** Glowing seams in the rock. */
  rockGlow?: string;
  /** 0..1: share of wall sections with a broken top. */
  ruin: number;
  background: number;
  fog: number;
  fogDensity: number;
  sky: number;
  ground: number;
  hemi: number;
  key: number;
  keyIntensity: number;
  lantern: number;
  torch: number;
  air: Air;
  airColor: number;
  /** Weights of the floor marks scattered in this setting. */
  marks: { crack: number; moss: number; soot: number; stain: number; puddle: number; straw: number; rubble: number };
}

export const BIOME_DEFS: Record<Biome, BiomeDef> = {
  gate: {
    stone: '#7b7468',
    trim: '#4d463d',
    floor: [1.0, 0.98, 0.94],
    wall: 'ashlar',
    rock: '#3f3a34',
    ruin: 0.3,
    background: 0x06060a,
    fog: 0x07070c,
    fogDensity: 0.016,
    sky: 0x8a8296,
    ground: 0x14100e,
    hemi: 0.55,
    key: 0xc8d4ff,
    keyIntensity: 0.6,
    lantern: 0xffb27a,
    torch: 0xff9a4a,
    air: 'dust',
    airColor: 0xb8b0a0,
    marks: { crack: 3, moss: 2, soot: 0.5, stain: 1, puddle: 0.5, straw: 0.5, rubble: 3 },
  },
  catacomb: {
    stone: '#6c6a66',
    trim: '#45433f',
    floor: [0.92, 0.95, 1.0],
    wall: 'rubble',
    rock: '#353436',
    ruin: 0.05,
    background: 0x040506,
    fog: 0x05070a,
    fogDensity: 0.022,
    sky: 0x6a7684,
    ground: 0x0c0c10,
    hemi: 0.45,
    key: 0xb8c8d8,
    keyIntensity: 0.4,
    lantern: 0xffc890,
    torch: 0xffb060,
    air: 'dust',
    airColor: 0x9aa4ae,
    marks: { crack: 3, moss: 0.5, soot: 0.5, stain: 2, puddle: 0.5, straw: 0, rubble: 2.5 },
  },
  mine: {
    stone: '#6a5a48',
    trim: '#4a3824',
    floor: [1.04, 0.95, 0.84],
    wall: 'timber',
    rock: '#40342a',
    ruin: 0.1,
    background: 0x060403,
    fog: 0x080604,
    fogDensity: 0.02,
    sky: 0x8a7458,
    ground: 0x120c08,
    hemi: 0.45,
    key: 0xffd0a0,
    keyIntensity: 0.4,
    lantern: 0xffa860,
    torch: 0xff8c3a,
    air: 'dust',
    airColor: 0xc8a880,
    marks: { crack: 1.5, moss: 0, soot: 1, stain: 2, puddle: 0.5, straw: 3, rubble: 3 },
  },
  forge: {
    stone: '#5a4a44',
    trim: '#33292a',
    floor: [1.02, 0.86, 0.78],
    wall: 'soot',
    rock: '#2c2422',
    rockGlow: '#ff6a1a',
    ruin: 0.05,
    background: 0x080302,
    fog: 0x0c0403,
    fogDensity: 0.02,
    sky: 0x9a5a3a,
    ground: 0x160806,
    hemi: 0.5,
    key: 0xff9a5a,
    keyIntensity: 0.5,
    lantern: 0xff9a5a,
    torch: 0xff7a2a,
    air: 'embers',
    airColor: 0xff7a2a,
    marks: { crack: 2, moss: 0, soot: 4, stain: 1.5, puddle: 0, straw: 0, rubble: 1.5 },
  },
  flooded: {
    stone: '#5a6a68',
    trim: '#34423f',
    floor: [0.84, 0.98, 1.0],
    wall: 'mossy',
    rock: '#2a3836',
    ruin: 0.12,
    background: 0x030607,
    fog: 0x06100f,
    fogDensity: 0.026,
    sky: 0x5a8a8a,
    ground: 0x08100e,
    hemi: 0.5,
    key: 0x9ad8d0,
    keyIntensity: 0.45,
    lantern: 0xffc8a0,
    torch: 0xd8e8a0,
    air: 'mist',
    airColor: 0x9ac8c0,
    marks: { crack: 1.5, moss: 4, soot: 0, stain: 1.5, puddle: 4, straw: 0, rubble: 1 },
  },
  throne: {
    stone: '#4a4452',
    trim: '#2a2630',
    floor: [0.9, 0.86, 1.0],
    wall: 'marble',
    rock: '#26222c',
    rockGlow: '#b0401a',
    ruin: 0.08,
    background: 0x050308,
    fog: 0x08050c,
    fogDensity: 0.018,
    sky: 0x6a5a8a,
    ground: 0x0c0810,
    hemi: 0.45,
    key: 0xb8a0ff,
    keyIntensity: 0.5,
    lantern: 0xffb890,
    torch: 0xff8a5a,
    air: 'ash',
    airColor: 0x8a8090,
    marks: { crack: 2.5, moss: 0, soot: 2, stain: 1.5, puddle: 0, straw: 0, rubble: 2 },
  },
  // stand-ins for the 0.9 places until they get a look of their own
  get graveyard() { return BIOME_DEFS.catacomb; },
  get cavern() { return BIOME_DEFS.mine; },
  get sunken() { return BIOME_DEFS.flooded; },
  get ruin() { return BIOME_DEFS.throne; },
};

/** The wall style a room shows on its own side of a wall. */
export function wallStyleOf(theme: RoomTheme, biome: Biome): WallStyle {
  switch (theme) {
    case 'crypt':
      return 'ossuary';
    case 'library':
      return 'panel';
    case 'forge':
      return 'soot';
    case 'flooded':
      return 'mossy';
    case 'shrine':
      return 'carved';
    case 'throne':
      return 'marble';
    case 'cell':
      return biome === 'mine' ? 'timber' : 'brick';
    case 'hall':
      return biome === 'gate' || biome === 'catacomb' ? 'ashlar' : BIOME_DEFS[biome].wall === 'ashlar' ? 'brick' : 'ashlar';
    default:
      return BIOME_DEFS[biome].wall;
  }
}
