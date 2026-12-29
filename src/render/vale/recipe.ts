// What makes one land's map unlike another's (lands/<id>.ts holds one recipe each): its sheet, the lie
// of its ground, its waters, its colours, what grows, stands, lives and falls there, and its light. The
// rest of this folder draws whatever a recipe says and knows no land by name.

import type * as THREE from 'three';
import type { Place, Track } from '../../content/world/places';
import type { RegionId } from '../../content/world/region';
import type { Weather } from '../../content/world/weather';
import type { Quality } from '../types';
import type { FallingKind } from './falling';
import type { Hour, Sky, Skylight } from './hours';
import type { Land, Pt } from './land';
import type { LivingThings } from './life';
import type { Scenery } from './scenery';
import type { SeaLook } from './sea';
import type { AddMesh, Own } from './stage';
import type { Plant } from './woods';

/** A stream: it runs down along its line, a little under the ground it was carved from. */
export interface Stream {
  line: Pt[];
  /** 1: a river some two tiles wide. */
  wide?: number;
  deep: string;
  shallow: string;
  /** Tiles a second. */
  flow: number;
}
/** A pool or a lake with a ragged shore. */
export interface Pool {
  x: number;
  y: number;
  r: number;
  /** How far its shore strays from the round, in tiles. */
  ragged: number;
  deep: string;
  shallow: string;
}
/** Water that lies over the whole sheet at one height: wherever the ground is lower, it is wet. */
export interface Sea extends SeaLook {
  /** Its height at each watch, in world units. */
  levels: readonly [number, number, number, number];
}
/** A cut in the ground: a line, how far to its rims (tiles), and how deep it goes. */
export interface Cleft {
  line: Pt[];
  /** The floor's half width, and where the wall reaches the top. */
  from: number;
  to: number;
  deep: number;
}

/** Hanging bridges: ropes and planks, one arch of stone, or a living root. */
export type SpanKind = 'rope' | 'stone' | 'root';

/** What a land raises besides its scenery, a mesh and a shader of its own (`stage`: the facts changed). */
export interface Wonder {
  stage?(facts: readonly string[]): void;
}
export interface WonderStage {
  scene: THREE.Scene;
  land: Land;
  quality: Quality;
  light: Skylight;
  wool: THREE.Texture;
  mesh: AddMesh;
  own: Own;
}

export interface LandRecipe {
  id: RegionId;
  sheet: { w: number; h: number };
  places: Readonly<Record<string, Place>>;
  tracks: readonly Track[];
  /** The facts its looks go by, besides quests won, works built and places told of. */
  told: readonly string[];
  /** Points a road goes by, in the order of its track (`a-b`): round a bay, along a ridge. */
  via?: Readonly<Record<string, Pt[]>>;
  /** Streets nobody travels, but along which houses stand. */
  lanes?: readonly Pt[][];

  // ---- the lie of the land, in world units of height
  /** Level ground, where roads run. */
  floor(x: number, y: number): number;
  /** The same with its rocks and hollows: what lies off the roads. */
  relief(x: number, y: number): number;
  /** 0 in the lowland … 1 among the heights: rock, and where the ground is broken. */
  mountain(x: number, y: number): number;
  /** The two numbers the ground's skin goes by (`vNature`): the first is rockiness (only rock is faceted), the second the land's own. `mountain` and nothing, when left out. */
  nature?(x: number, y: number): Pt;
  /** Its ground has crests that run aslant (dunes, drifts, downs): each square of the grid is cut along them. */
  crests?: true;
  streams?: readonly Stream[];
  pools?: readonly Pool[];
  sea?: Sea;
  clefts?: readonly Cleft[];
  /** Hanging bridges, from brink to brink on the line of a road (`via` leads it over both ends): of rope, or of one stone arch. */
  spans?: ReadonlyArray<{ from: Pt; to: Pt; kind: SpanKind }>;
  /** What carries a road wherever it would go through water; nothing: people take a boat there. */
  bridge?(track: Track): SpanKind | undefined;
  /** The last word on a height, once roads, streams and pools are laid (`road`: tiles to the nearest). */
  sculpt?(x: number, y: number, h: number, road: { any: number; timed: number }): number;

  // ---- its colours
  /** Painted from the first to the last: a colour, and how much of it lies at a point (`n`: a grain, 0..1). */
  tones: { base: string; over: ReadonlyArray<[color: string, much: (land: Land, x: number, y: number, n: number) => number]> };
  /** Roads: their trodden edge, their bed and its worn middle; and what is painted under or over them. */
  roads: { edge: string; bed: string; worn: string; trodden: string };
  paintUnder?(g: CanvasRenderingContext2D, land: Land, r: () => number): void;
  paintOver?(g: CanvasRenderingContext2D, land: Land, r: () => number): void;
  /** Where people's feet leave no bare earth. */
  untrodden?(x: number, y: number): boolean;
  /** GLSL: works on `diffuseColor` by `vNature`, `up`, `n`, `at`, `vAt` (ground.ts). */
  skin: string;
  /** Two numbers the facts give the skin (`uMood`): a thaw, a sun put out. */
  mood?(facts: readonly string[]): Pt;
  /** What the light of the hour does to it besides: GLSL on `totalEmissiveRadiance`. */
  shine?: string;

  // ---- what stands, grows, lives and falls there
  /** Seams (x of the sheet) between meshes, so that a far part of the land is not drawn. */
  seams: readonly number[];
  /** Stands everything; tells where trees cannot grow for it. */
  furnish(on: Scenery): (x: number, y: number) => boolean;
  grow(land: Land, quality: Quality, builtUp: (x: number, y: number) => boolean): Plant[];
  raise?(on: WonderStage): Wonder | void;
  life: LivingThings;
  falling: readonly FallingKind[];

  // ---- its air
  hours: readonly [Hour, Hour, Hour, Hour];
  skies?: Partial<Record<Weather, Partial<Sky>>>;
  /** The bank over the unknown, and the mist. */
  wool: { bank: string; mist: string };
  /** What else the company sees once it knows some places. */
  sight?(seen: readonly string[]): Pt[];
  /** A fact that lifts the cloud off this much. */
  beacon?: { fact: string; over: readonly Pt[] };

  /** The sheet's cut edge from the grass down (0..1), and its frame's wood. */
  table: { layers: ReadonlyArray<[number, string]>; frame: 'red' | 'dark' | 'light' };
}
