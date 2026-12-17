// The look of each quest's setting: stone, light, air. Room themes choose the
// paving and the wall style inside it (see scene/environ.ts). No effect on the rules.

import type { Biome, Theme } from '../engine/types';

export type WallStyle = 'ashlar' | 'rubble' | 'brick' | 'ossuary' | 'carved' | 'panel' | 'soot' | 'mossy' | 'timber' | 'marble' | 'yard' | 'cave' | 'house' | 'colossal';
export type Air = 'dust' | 'embers' | 'mist' | 'ash';
export type RoomTheme = Theme | 'corridor';
/** A paving: a room theme's own, or one of the open-air and cave grounds. */
export type FloorKind = RoomTheme | 'grass' | 'gravel' | 'cave' | 'street' | 'ruined';
/**
 * What lies beyond the map: rock (boulders, a stalagmite here and there), a cave (more spikes,
 * crystal pockets), a churchyard at night (earth, hedges, dead trees, markers), a drowned
 * quarter (black water, house fronts and roofs, posts, drifting wreckage) or a ruin (fallen
 * columns, stumps, blocks).
 */
export type Outside = 'rock' | 'cave' | 'yard' | 'drowned' | 'ruin';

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
  /** How tall the walls stand (1: a dungeon wall); buildings in an open-air setting stand full height. */
  wallScale?: number;
  /** Wall styles by room theme, over the usual ones (see wallStyleOf). */
  wallOf?: Partial<Record<RoomTheme, WallStyle>>;
  /** Pavings by room theme, over the theme's own. */
  floorOf?: Partial<Record<RoomTheme, FloorKind>>;
  outside?: Outside;
  /** Open sky overhead: a night sky with a moon, stars and thin cloud. */
  night?: boolean;
  /** Pale shafts of light falling from far above (how many per 100 floor tiles). */
  shafts?: number;
  /** Raw rock walls: rough, uneven, no masonry caps or posts. */
  raw?: boolean;
  /** Monumental pillars where walls meet, taller than the walls. */
  pillars?: boolean;
  /** 0..1: share of low wall runs topped with iron railings. */
  railings?: number;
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
  graveyard: {
    stone: '#6c6e68',
    trim: '#4c4e48',
    floor: [0.9, 0.95, 1.0],
    wall: 'yard',
    rock: '#22241c',
    ruin: 0.5,
    background: 0x04060c,
    fog: 0x0b1220,
    fogDensity: 0.02,
    sky: 0x6a7ca6,
    ground: 0x0c0e0b,
    hemi: 0.55,
    key: 0xa8bce8,
    keyIntensity: 1.0,
    lantern: 0xffb27a,
    torch: 0xffa868,
    air: 'mist',
    airColor: 0xb4c4dc,
    marks: { crack: 0.5, moss: 3, soot: 0, stain: 1, puddle: 1, straw: 0, rubble: 1.5 },
    wallScale: 0.42,
    floorOf: { corridor: 'gravel', hall: 'grass', crypt: 'grass', cell: 'grass', shrine: 'corridor' },
    outside: 'yard',
    night: true,
    railings: 0.3,
  },
  cavern: {
    stone: '#625c54',
    trim: '#3e3a34',
    floor: [0.95, 0.93, 0.9],
    wall: 'cave',
    rock: '#302c28',
    rockGlow: '#38c8d8',
    ruin: 0,
    background: 0x030405,
    fog: 0x05080a,
    fogDensity: 0.024,
    sky: 0x5a6a72,
    ground: 0x0a0a0a,
    hemi: 0.42,
    key: 0x9ab8c4,
    keyIntensity: 0.38,
    lantern: 0xffb27a,
    torch: 0xffa050,
    air: 'dust',
    airColor: 0x8a9aa0,
    marks: { crack: 2, moss: 1, soot: 0, stain: 1, puddle: 2.5, straw: 0, rubble: 3.5 },
    wallOf: { corridor: 'cave', hall: 'cave', cell: 'cave', crypt: 'cave', library: 'cave', forge: 'cave', flooded: 'cave' },
    floorOf: { corridor: 'cave', hall: 'cave', cell: 'cave', crypt: 'cave' },
    outside: 'cave',
    raw: true,
  },
  sunken: {
    stone: '#6e766a',
    trim: '#3a443e',
    floor: [0.84, 0.96, 0.96],
    wall: 'house',
    rock: '#1c2828',
    ruin: 0.12,
    background: 0x030708,
    fog: 0x0a1716,
    fogDensity: 0.028,
    sky: 0x5a8a86,
    ground: 0x081010,
    hemi: 0.5,
    key: 0x8ac8c0,
    keyIntensity: 0.48,
    lantern: 0xffc890,
    torch: 0xffc070,
    air: 'mist',
    airColor: 0x8ab8b0,
    marks: { crack: 1, moss: 3.5, soot: 0, stain: 1.5, puddle: 3.5, straw: 0.3, rubble: 1 },
    wallOf: { hall: 'house' },
    floorOf: { corridor: 'street', hall: 'street', cell: 'library' },
    outside: 'drowned',
  },
  ruin: {
    stone: '#8a8478',
    trim: '#5c5850',
    floor: [1.0, 0.97, 0.93],
    wall: 'colossal',
    rock: '#4a4640',
    ruin: 0.4,
    background: 0x07060a,
    fog: 0x100e14,
    fogDensity: 0.015,
    sky: 0xa09ab0,
    ground: 0x14110e,
    hemi: 0.5,
    key: 0xe8e2d4,
    keyIntensity: 0.75,
    lantern: 0xffb890,
    torch: 0xff9a5a,
    air: 'dust',
    airColor: 0xd8d0c0,
    marks: { crack: 4, moss: 0.5, soot: 0.5, stain: 1, puddle: 0, straw: 0, rubble: 3 },
    wallScale: 1.12,
    wallOf: { hall: 'colossal' },
    floorOf: { corridor: 'ruined', hall: 'ruined' },
    outside: 'ruin',
    shafts: 2.2,
    pillars: true,
  },
};

/**
 * Rooms that are buildings in an open-air setting, by quest id and room letter: they keep their
 * room theme's own paving and walls and stand full height (the chapel and the mausoleum of the
 * Bellfield).
 */
export const BUILDINGS: Partial<Record<string, string>> = { bellfield: 'BD' };

/** The wall style a room shows on its own side of a wall (`building`: see BUILDINGS). */
export function wallStyleOf(theme: RoomTheme, biome: Biome, building = false): WallStyle {
  const own = building ? undefined : BIOME_DEFS[biome].wallOf?.[theme];
  if (own) return own;
  switch (theme) {
    case 'crypt':
      return biome === 'graveyard' && !building ? 'yard' : 'ossuary';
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
      if (biome === 'graveyard') return building ? 'ashlar' : 'yard';
      return biome === 'gate' || biome === 'catacomb' ? 'ashlar' : BIOME_DEFS[biome].wall === 'ashlar' ? 'brick' : 'ashlar';
    default:
      return BIOME_DEFS[biome].wall;
  }
}

/** The paving a room shows (`building`: see BUILDINGS). */
export function floorKindOf(theme: RoomTheme, biome: Biome, building = false): FloorKind {
  return (building ? undefined : BIOME_DEFS[biome].floorOf?.[theme]) ?? theme;
}

/** How tall a room's walls stand, as a share of a dungeon wall. */
export function wallScaleOf(biome: Biome, building = false): number {
  return building ? Math.max(1, BIOME_DEFS[biome].wallScale ?? 1) : (BIOME_DEFS[biome].wallScale ?? 1);
}
