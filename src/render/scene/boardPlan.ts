// What a build of the board works from: the quest's setting, the tiles it covers (the whole board or
// one chunk of it) and what each is; board.ts hands it to the parts (floor, walls, posts).
import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { type BiomeDef, type FloorKind, floorKindOf, type RoomTheme } from '../biomes';
import type { Quality } from '../types';
import { createCutawayUniforms, type CutawayUniforms } from './cutaway';
import type { FogOfWar } from './fog';
import type { OpenGround } from './outside';
import type { SetPiece } from './setPieces';
import type { Area } from './tiles';

/** What the world asks a board of. */
export interface BoardSpec {
  b: Board;
  fog: FogOfWar;
  quality: Quality;
  seed: number;
  /** The letters of the rooms that are buildings in an open-air setting (see BUILDINGS). */
  buildings: string;
  /** Pillar tiles (see columnRoom) stand as carved columns, not wall blocks (delve floors only: a written quest's board stays as it was). */
  columns: boolean;
  /**
   * Build only this part of the board (one chunk of a big board, see boardChunks.ts). The
   * pieces on its edges come out as the neighbouring chunk expects them: each wall belongs to the
   * tile that builds it, each corner post to the tile at its north-west, and a wall's or a post's
   * random look comes from its own place, not from the order the chunk was built in.
   */
  area?: Area;
  /** The cutaway the board's chunks share (one of its own by default). */
  cutaway?: CutawayUniforms;
  /** The setting as this board has it (setPieces.ts settingWith). */
  biome: BiomeDef;
  /** What only this board has. */
  piece?: SetPiece;
  /** What an open-air map holds beyond its tiles (outside.ts); no walls edge its open ground. */
  open?: OpenGround;
}

export interface BoardPlan extends BoardSpec {
  cutaway: CutawayUniforms;
  /** What this build adds to the board's seed (0: the whole board). */
  salt: number;
  texSize: number;
  /** The tiles this build covers: a whole board, or one chunk. */
  bounds: Area;
  /** Those tiles, in index order. */
  tiles: number[];
  /** The pillar tiles among them and their rooms (a column stands on each, on paving of its room). */
  pillars: Map<number, number>;
  /** A tile's region; a pillar tile counts as its room's floor (for its paving). */
  regionOf(i: number): number;
  themeAt(i: number): RoomTheme;
  /** Rooms that are buildings in an open-air setting keep their own look and stand full height. */
  building(i: number): boolean;
  floorAt(i: number): FloorKind;
  /** Whether a column stands on a tile (any tile: the walls look one tile beyond the area). */
  isColumn(x: number, y: number): boolean;
  /** The board's meshes go in here, and what to dispose of with them. */
  group: THREE.Group;
  owned: Array<THREE.BufferGeometry | THREE.Material>;
  /** A scratch object and colour. */
  dummy: THREE.Object3D;
  tint: THREE.Color;
}

export function planBoard(spec: BoardSpec): BoardPlan {
  const { b, quality, biome, buildings, area, columns, open } = spec;
  const group = new THREE.Group();
  group.name = area ? `board@${area.x0},${area.y0}` : 'board';
  const bounds = area ?? { x0: 0, y0: 0, x1: b.w, y1: b.h };
  const tiles: number[] = [];
  for (let y = bounds.y0; y < bounds.y1; y++) for (let x = bounds.x0; x < bounds.x1; x++) tiles.push(y * b.w + x);
  const pillars = new Map<number, number>();
  if (columns)
    for (const i of tiles) {
      const room = columnRoom(b, i);
      if (room > 0) pillars.set(i, room);
    }
  const regionOf = (i: number) => pillars.get(i) ?? b.region[i];
  const themeAt = (i: number) => b.themes[regionOf(i)] as RoomTheme;
  const building = (i: number) => regionOf(i) > 0 && buildings.includes(b.letters[regionOf(i)]);
  return {
    ...spec,
    cutaway: spec.cutaway ?? createCutawayUniforms(),
    salt: chunkSalt(b, area),
    texSize: texSizeOf(quality),
    bounds,
    tiles,
    pillars,
    regionOf,
    themeAt,
    building,
    floorAt: (i) => (open?.trail.has(i) && biome.open ? biome.open.trail : floorKindOf(themeAt(i), biome, building(i))),
    isColumn: (x, y) => columns && x >= 0 && y >= 0 && x < b.w && y < b.h && columnRoom(b, y * b.w + x) > 0,
    group,
    owned: [],
    dummy: new THREE.Object3D(),
    tint: new THREE.Color(),
  };
}

/** The side of the floor and wall textures at a tier (the low tier draws them at half size). */
export const texSizeOf = (quality: Quality) => (quality === 'low' ? 128 : 256);

/** What a chunk adds to the board's seed, so each chunk draws its own random look (0: the whole board). */
const chunkSalt = (b: Board, area?: Area) => (area ? (area.y0 * b.w + area.x0) * 7919 : 0);

/**
 * The room a pillar tile stands in, or -1: a rock tile whose eight neighbours are all floor of one
 * room (a pillared hall's 1-tile columns; a ring's core is bigger, and rock at a room's edge
 * touches the rock outside). A delve floor draws a carved column there instead of a wall block.
 */
export function columnRoom(b: Board, i: number): number {
  if (b.region[i] >= 0) return -1;
  const x = i % b.w;
  const y = (i - x) / b.w;
  if (x < 1 || y < 1 || x > b.w - 2 || y > b.h - 2) return -1;
  const room = b.region[i - 1];
  if (room <= 0) return -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && b.region[i + dy * b.w + dx] !== room) return -1;
  return room;
}
