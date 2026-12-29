// The look of each quest's setting: stone, light, air. Room themes choose the
// paving and the wall style inside it (see scene/environFloors.ts, environWalls.ts). No effect on the rules.

import type { BoardWeather } from '../content/world/weather';
import type { Biome, Theme } from '../engine/types';
import { LAND_DEFS } from './lands';
import type { FloorDecor } from './models/decor';
import type { LandPlant } from './models/landPlants';
import type { TreeKind } from './models/nature';
import type { Mark } from './scene/environMarks';
import type { LandDress } from './scene/landDress';

export type WallStyle = 'ashlar' | 'rubble' | 'brick' | 'ossuary' | 'carved' | 'panel' | 'soot' | 'mossy' | 'timber' | 'marble' | 'yard' | 'cave' | 'house' | 'colossal';
export type Air = 'dust' | 'embers' | 'mist' | 'ash' | 'leaves' | 'snow' | 'rain' | 'sand' | 'flurry' | 'spray' | 'spores' | 'fireflies' | 'drizzle';
export type RoomTheme = Theme | 'corridor';
/** A paving: a room theme's own, or one of the open-air and cave grounds. */
export type FloorKind = RoomTheme | 'grass' | 'gravel' | 'cave' | 'street' | 'ruined' | 'meadow' | 'moss' | 'snow' | 'trail' | 'cobbles' | 'flags' | 'scree' | LandFloor;
/** The grounds and paths of the lands beyond the vale (lands.ts), a pair for each setting. */
export type LandFloor =
  | 'sand' | 'wetsand' | 'skerry' | 'planking'
  | 'dunesand' | 'sandway' | 'redrock' | 'drybed'
  | 'drift' | 'packed' | 'blueice' | 'sweptice'
  | 'rootmoss' | 'stepstone' | 'bog' | 'logs';
/**
 * What lies beyond the map: rock (boulders, a stalagmite here and there), a cave (more spikes,
 * crystal pockets), a churchyard at night (earth, hedges, dead trees, markers), a drowned
 * quarter (black water, house fronts and roofs, posts, drifting wreckage) or a ruin (fallen
 * columns, stumps, blocks); under the open sky (scene/outdoors.ts), the land itself.
 */
export type Outside = 'rock' | 'cave' | 'yard' | 'drowned' | 'ruin' | 'forge' | 'mine' | 'flooded' | 'throne' | 'breach' | 'land';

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
  /** Shallow water (terrain) takes on a little of this colour. */
  waterTint: number;
  /** Weights of the floor marks scattered in this setting. */
  marks: { crack: number; moss: number; soot: number; stain: number; puddle: number; straw: number; rubble: number };
  /** How tall the walls stand (1: a dungeon wall); buildings in an open-air setting stand full height. */
  wallScale?: number;
  /** Wall styles by room theme, over the theme's own (ROOM_THEMES); buildings keep the theme's own. */
  wallOf?: Partial<Record<RoomTheme, WallStyle>>;
  /** Pavings by room theme, over the theme's own. */
  floorOf?: Partial<Record<RoomTheme, FloorKind>>;
  outside?: Outside;
  /** Open sky overhead: a night sky with a moon, stars and thin cloud (its colours). */
  night?: { zenith: number; horizon: number; moon: number };
  /** Pale shafts of light falling from far above: how many per 100 floor tiles, and their colour. */
  shafts?: { per100: number; color: number };
  /** Raw rock walls: rough, uneven, no masonry caps or posts. */
  raw?: boolean;
  /** Monumental pillars where walls meet, taller than the walls. */
  pillars?: boolean;
  /** 0..1: share of low wall runs topped with iron railings. */
  railings?: number;
  /** Embers there are light that burns, thrown by mirrors: no coals, no grate. */
  burning?: true;
  /** What crunches underfoot there is thin ice, not bones. */
  thinIce?: true;
  /** Under the open sky, by day and night: no walls stand between open ground and the land round it. */
  open?: OpenAir;
}

/** The light of one watch of the day. */
type Hour = Pick<BiomeDef, 'background' | 'fog' | 'fogDensity' | 'sky' | 'ground' | 'hemi' | 'key' | 'keyIntensity'> & {
  /** 0..1: how much of the heroes' lantern shows. */
  lamp: number;
  /** Lit windows and fires: 0 by day. */
  glow: number;
};

/** How the land round a board is shaped (scene/landForms.ts). */
export type LandForm = 'hills' | 'dunes' | 'mesa' | 'drifts' | 'ice' | 'crags' | 'sunk';

/** Water that lies wherever the land goes lower than `level`. */
export interface LandWater {
  level: number;
  /** Where the land goes down to it: beyond the board's far sides, where the view first looks; all round it; or between its own humps. */
  where: 'ahead' | 'around' | 'under';
  shallow: string;
  deep: string;
  /** 0..1: how much surf runs in. */
  foam: number;
}

/** Something small on the open floor, at the tiles' edges. */
export interface SmallPlant {
  kind: LandPlant;
  /** How many per tile, and their size. */
  share: number;
  size: [number, number];
  /** It shines, the more the darker the hour. */
  glow?: true;
}

export interface OpenAir {
  /** The paving of a trodden path. */
  trail: FloorKind;
  /** The land round the board: how high its banks rise at the edge and further off, and its colours by slope and height. */
  land: {
    bank: number;
    hill: number;
    low: string;
    high: string;
    steep: string;
    snow?: number;
    form?: LandForm;
    /** What it is made of (default: rock where snow lies, else living earth). */
    skin?: 'sand' | 'rock' | 'ice';
    /** Two tones its rock is layered in. */
    layers?: [string, string];
    water?: LandWater;
  };
  /** Trees per rock tile, by kind. */
  trees: Partial<Record<TreeKind | LandPlant, number>>;
  /** What lies and grows on the open floor (default: the vale's grass, ferns and stones). */
  small?: readonly SmallPlant[];
  /** What stands about on the land (scene/landDress.ts). */
  dress?: LandDress;
  /** The rock is broken houses (scene/deadStreets.ts), not hills. */
  houses?: true;
  /** Its own light at a watch of the day, over the vale's, and what else fills the air then. */
  hours?: Partial<Record<number, Partial<Hour & Pick<BiomeDef, 'air' | 'airColor'>>>>;
  /** Curtains of light in the night sky. */
  aurora?: true;
  /** A second, small white sun. */
  twoSuns?: true;
  /** How ground with rules looks there: the stone of a pit's walls and of rubble, the haze down in a pit, and embers as a vent in the sand, not an iron grate. */
  ground?: { stone: string; depths?: string; vent?: true };
}

/** Clear noon light, the base of the open-air settings. */
const DAYLIGHT = {
  background: 0x9db4bc,
  fog: 0x9db4bc,
  fogDensity: 0.016,
  sky: 0xcfe0ee,
  ground: 0x5a5438,
  hemi: 1.15,
  key: 0xfff4de,
  keyIntensity: 2.9,
};

/** The other watches: dawn-gold mornings, copper dusks, blue nights by the moon. */
const HOURS: Array<Hour | null> = [
  { background: 0xc4b8a0, fog: 0xc4b8a0, fogDensity: 0.02, sky: 0xe6dcd0, ground: 0x57492f, hemi: 0.95, key: 0xffd9a0, keyIntensity: 2.5, lamp: 0, glow: 0.3 },
  null,
  { background: 0x75646c, fog: 0x75646c, fogDensity: 0.016, sky: 0xaaa4c0, ground: 0x3a2e2a, hemi: 0.85, key: 0xffa060, keyIntensity: 1.9, lamp: 0.6, glow: 0.8 },
  { background: 0x111b2e, fog: 0x141f34, fogDensity: 0.022, sky: 0x5f80cc, ground: 0x10141a, hemi: 0.68, key: 0x8cadff, keyIntensity: 1.15, lamp: 1, glow: 1 },
];

const VALE_DEFS = {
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
    waterTint: 0x172429,
    marks: { crack: 3, moss: 2, soot: 0.5, stain: 1, puddle: 0.5, straw: 0.5, rubble: 3 },
    outside: 'breach',
    shafts: { per100: 1.4, color: 0xc8d8ff },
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
    waterTint: 0x142029,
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
    waterTint: 0x1b231f,
    marks: { crack: 1.5, moss: 0, soot: 1, stain: 2, puddle: 0.5, straw: 3, rubble: 3 },
    wallOf: { cell: 'timber' },
    outside: 'mine',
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
    waterTint: 0x261b16,
    marks: { crack: 2, moss: 0, soot: 4, stain: 1.5, puddle: 0, straw: 0, rubble: 1.5 },
    outside: 'forge',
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
    waterTint: 0x0f2a2b,
    marks: { crack: 1.5, moss: 4, soot: 0, stain: 1.5, puddle: 4, straw: 0, rubble: 1 },
    outside: 'flooded',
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
    waterTint: 0x1b1726,
    marks: { crack: 2.5, moss: 0, soot: 2, stain: 1.5, puddle: 0, straw: 0, rubble: 2 },
    outside: 'throne',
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
    waterTint: 0x141c22,
    marks: { crack: 0.5, moss: 3, soot: 0, stain: 1, puddle: 1, straw: 0, rubble: 1.5 },
    wallScale: 0.42,
    floorOf: { corridor: 'gravel', hall: 'grass', crypt: 'grass', cell: 'grass', shrine: 'corridor' },
    wallOf: { crypt: 'yard', hall: 'yard' },
    outside: 'yard',
    night: { zenith: 0x020309, horizon: 0x101a2c, moon: 0xdde6ff },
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
    waterTint: 0x18201f,
    marks: { crack: 2, moss: 1, soot: 0, stain: 1, puddle: 2.5, straw: 0, rubble: 3.5 },
    wallOf: { corridor: 'cave', hall: 'cave', cell: 'cave', crypt: 'cave', library: 'cave', forge: 'cave', flooded: 'cave' },
    floorOf: { corridor: 'cave', hall: 'cave', cell: 'cave', crypt: 'cave' },
    outside: 'cave',
    shafts: { per100: 1.2, color: 0x9ad0e8 },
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
    waterTint: 0x10282a,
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
    waterTint: 0x1c1a20,
    marks: { crack: 4, moss: 0.5, soot: 0.5, stain: 1, puddle: 0, straw: 0, rubble: 3 },
    wallScale: 1.12,
    wallOf: { hall: 'colossal' },
    floorOf: { corridor: 'ruined', hall: 'ruined' },
    outside: 'ruin',
    shafts: { per100: 2.2, color: 0xfff2dc },
    pillars: true,
  },
  village: {
    stone: '#8d8674',
    trim: '#6a6250',
    floor: [1.0, 1.0, 0.95],
    wall: 'house',
    rock: '#4c5a30',
    ruin: 0,
    ...DAYLIGHT,
    lantern: 0xffc890,
    torch: 0xffb060,
    air: 'leaves',
    airColor: 0xd8c884,
    waterTint: 0x2c4a4c,
    marks: { crack: 0, moss: 1, soot: 0, stain: 0.6, puddle: 0.8, straw: 0.2, rubble: 0.2 },
    floorOf: { corridor: 'meadow' },
    outside: 'land',
    open: { trail: 'trail', land: { bank: 0.05, hill: 0.9, low: '#6d8040', high: '#8b8a4c', steep: '#7a6a4c' }, trees: { spruce: 0.05, oak: 0.2, birch: 0.08, bare: 0.01 } },
  },
  forest: {
    stone: '#7a7a6c',
    trim: '#56584a',
    floor: [0.95, 1.0, 0.92],
    wall: 'yard',
    rock: '#38452a',
    ruin: 0,
    ...DAYLIGHT,
    fogDensity: 0.022,
    hemi: 0.95,
    lantern: 0xffc890,
    torch: 0xffa858,
    air: 'leaves',
    airColor: 0xc8b060,
    waterTint: 0x223c36,
    marks: { crack: 0, moss: 3, soot: 0, stain: 1, puddle: 1, straw: 0.4, rubble: 0.6 },
    floorOf: { corridor: 'moss' },
    outside: 'land',
    open: { trail: 'trail', land: { bank: 0.1, hill: 0.8, low: '#46572e', high: '#5c6a38', steep: '#5a4c38' }, trees: { spruce: 0.62, oak: 0.34, birch: 0.12, bare: 0.06 } },
  },
  peaks: {
    stone: '#8a9098',
    trim: '#666c74',
    floor: [0.98, 1.0, 1.05],
    wall: 'cave',
    rock: '#6a6e74',
    ruin: 0,
    ...DAYLIGHT,
    background: 0x9fb2c4,
    fog: 0x9fb2c4,
    fogDensity: 0.026,
    key: 0xfff0dc,
    lantern: 0xffc890,
    torch: 0xffa858,
    air: 'snow',
    airColor: 0xffffff,
    waterTint: 0x3c5a68,
    marks: { crack: 1, moss: 0.2, soot: 0, stain: 0.3, puddle: 0.6, straw: 0, rubble: 3 },
    floorOf: { corridor: 'snow' },
    outside: 'land',
    open: { trail: 'scree', land: { bank: 0.95, hill: 2.6, low: '#6e7278', high: '#8a8f96', steep: '#5c5f66', snow: 0.8 }, trees: { spruce: 0.12, oak: 0, birch: 0, bare: 0.05 } },
  },
  streets: {
    stone: '#837d72',
    trim: '#5c5850',
    floor: [0.98, 0.95, 0.9],
    wall: 'yard',
    rock: '#56534c',
    ruin: 0.6,
    ...DAYLIGHT,
    // dust hangs over it
    background: 0xaaa598,
    fog: 0xaaa598,
    fogDensity: 0.024,
    ground: 0x5c5040,
    lantern: 0xffb890,
    torch: 0xff9a5a,
    air: 'dust',
    airColor: 0xe0d4bc,
    waterTint: 0x2c3f42,
    marks: { crack: 1.5, moss: 1.4, soot: 1.6, stain: 1, puddle: 0.3, straw: 0, rubble: 2.2 },
    floorOf: { corridor: 'cobbles' },
    outside: 'land',
    open: { trail: 'flags', land: { bank: 0.06, hill: 0.35, low: '#625b50', high: '#726b60', steep: '#4e473d' }, trees: { spruce: 0, oak: 0, birch: 0, bare: 0.09 }, houses: true },
  },
} satisfies Partial<Record<Biome, BiomeDef>>;

export const BIOME_DEFS: Record<Biome, BiomeDef> = { ...VALE_DEFS, ...LAND_DEFS };

/** An open-air setting as a watch of the day lights it (0 morning, 1 noon, 2 dusk, 3 night); any other setting as it is. */
export function atHour(biome: BiomeDef, hour = 1): BiomeDef & { lamp: number; glow: number } {
  if (!biome.open) return { ...biome, lamp: 1, glow: 1 };
  const h = HOURS[hour];
  // a setting's own haze stays thicker or thinner than the open meadow's, whatever the hour
  const lit = h ? { ...biome, ...h, fogDensity: h.fogDensity * (biome.fogDensity / DAYLIGHT.fogDensity) } : { ...biome, lamp: 0, glow: 0 };
  return { ...lit, ...biome.open.hours?.[hour] };
}

/** The thickest haze a weather makes: the far side of a street dims, the figures never do. */
const HAZE_MOST = 0.042;

/** What each weather makes of an open-air setting: the sun's share left, how far the colours go grey, how much thicker the haze, what fills the air. */
const WEATHERS: Record<Exclude<BoardWeather, 'clear'>, { sun: number; grey: number; haze: number; air: Air; airColor: number }> = {
  mist: { sun: 0.6, grey: 0.6, haze: 3.4, air: 'mist', airColor: 0xdfe4e8 },
  rain: { sun: 0.5, grey: 0.6, haze: 1.9, air: 'rain', airColor: 0xc4d2de },
  snow: { sun: 0.65, grey: 0.5, haze: 1.4, air: 'snow', airColor: 0xffffff },
  // the sun goes copper behind blown sand, and nothing turns grey
  sand: { sun: 0.6, grey: 0.12, haze: 2.7, air: 'sand', airColor: 0xe8b878 },
  drizzle: { sun: 0.6, grey: 0.3, haze: 1.25, air: 'drizzle', airColor: 0xbcd4cc },
};
/** The same setting (already at its hour) on a day of that weather; under a roof there is none. */
export function underWeather<B extends BiomeDef>(biome: B, weather: BoardWeather = 'clear'): B {
  if (!biome.open || weather === 'clear') return biome;
  const w = WEATHERS[weather];
  /** Towards a grey as light as the colour is. */
  const dull = (hex: number) => {
    const rgb = [hex >> 16, (hex >> 8) & 255, hex & 255];
    const grey = (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11) * 0.9;
    const [r, g, b] = [grey * 0.94, grey, grey * 1.07].map((v, i) => Math.min(255, Math.round(rgb[i] + (v - rgb[i]) * w.grey)));
    return (r << 16) | (g << 8) | b;
  };
  return { ...biome, background: dull(biome.background), fog: dull(biome.fog), sky: dull(biome.sky), key: dull(biome.key), keyIntensity: biome.keyIntensity * w.sun, hemi: biome.hemi * 1.12, fogDensity: Math.min(HAZE_MOST, biome.fogDensity * w.haze), air: w.air, airColor: w.airColor };
}

/**
 * The light the figures alone get, so heroes and foes stand out from the board in any setting:
 * strong in the dark of the vaults, a touch under the sun; its rim takes the setting's sky colour.
 */
export function stageLight(biome: BiomeDef & { lamp: number }): { fill: number; rim: number; amount: number } {
  if (!biome.open) return { fill: 0.42, rim: biome.sky, amount: 1.5 };
  return { fill: 0.22 + 0.16 * biome.lamp, rim: biome.sky, amount: 0.5 + 0.4 * biome.lamp };
}

/** What a room theme brings to any setting (its paving is FLOORS in scene/environFloors.ts). */
export interface RoomThemeDef {
  /** Its wall style (none: the setting's own). A setting may override it (BiomeDef.wallOf). */
  wall?: WallStyle;
  /** Weights of the floor marks in its rooms, over the setting's own. */
  marks?: Partial<Record<Mark, number>>;
  /** The decor scattered on its floor (none: the usual mix, DECOR_FLOOR). */
  /** Floor decor scattered in the room (wall decor is hung separately). */
  decor?: FloorDecor[];
  /** Standing water over its floor. */
  water?: boolean;
}

export const ROOM_THEMES: Record<RoomTheme, RoomThemeDef> = {
  corridor: {},
  crypt: { wall: 'ossuary', marks: { crack: 3, rubble: 2 }, decor: ['bones', 'skull_pile', 'urn', 'candles'] },
  hall: { wall: 'ashlar', marks: { stain: 2 }, decor: ['barrel', 'crates', 'candles'] },
  library: { wall: 'panel', marks: { stain: 1, crack: 0, moss: 0, puddle: 0, rubble: 0.3 }, decor: ['candles', 'crates'] },
  forge: { wall: 'soot', marks: { soot: 5, moss: 0, puddle: 0 }, decor: ['ash_pile', 'barrel', 'crates', 'rubble_small'] },
  flooded: { wall: 'mossy', marks: { puddle: 0, moss: 4, crack: 2, straw: 0, soot: 0 }, decor: ['puddle', 'moss', 'rubble_small'], water: true },
  shrine: { wall: 'carved', marks: { stain: 1, straw: 0, rubble: 0.5 }, decor: ['candles', 'urn', 'ash_pile'] },
  cell: { wall: 'brick', marks: { straw: 5, stain: 2 }, decor: ['bones', 'puddle', 'rubble_small'] },
  throne: { wall: 'marble', marks: { crack: 1.5, straw: 0, moss: 0, puddle: 0, soot: 1 }, decor: ['ash_pile', 'bones', 'candles', 'urn'] },
};

/**
 * Rooms that are buildings in an open-air setting, by quest id and room letter: they keep their
 * room theme's own paving and walls and stand full height (the chapel and the mausoleum of the
 * Bellfield).
 */
export const BUILDINGS: Readonly<Record<string, string>> = { bellfield: 'BD' };

/** A setting by its name, or as one board has it (scene/setPieces.ts). */
const defOf = (setting: Biome | BiomeDef): BiomeDef => (typeof setting === 'string' ? BIOME_DEFS[setting] : setting);

/** The wall style a room shows on its own side of a wall (`building`: see BUILDINGS). */
export function wallStyleOf(theme: RoomTheme, setting: Biome | BiomeDef, building = false): WallStyle {
  const def = defOf(setting);
  return (building ? undefined : def.wallOf?.[theme]) ?? ROOM_THEMES[theme].wall ?? def.wall;
}

/** The paving a room shows (`building`: see BUILDINGS). */
export function floorKindOf(theme: RoomTheme, setting: Biome | BiomeDef, building = false): FloorKind {
  return (building ? undefined : defOf(setting).floorOf?.[theme]) ?? theme;
}

/** How tall a room's walls stand, as a share of a dungeon wall. */
export function wallScaleOf(setting: Biome | BiomeDef, building = false): number {
  const { wallScale = 1 } = defOf(setting);
  return building ? Math.max(1, wallScale) : wallScale;
}
