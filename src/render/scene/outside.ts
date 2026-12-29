// What a builder of the land beyond the floor is given and gives back (dressing.ts OUTSIDES, outdoors.ts).

import type * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { DecorDef, QuestDef, SceneryDef } from '../../engine/types';
import { sceneryPiece } from '../../content/scenery';
import type { BiomeDef } from '../biomes';
import type { LightAnchor, Quality } from '../types';
import type { CutawayUniforms } from './cutaway';
import type { FogOfWar } from './fog';
import type { SetPiece } from './setPieces';
import { type Area, terrainTiles } from './tiles';

export interface OutsideDressing {
  group: THREE.Group;
  update(time: number): void;
  /** Fires and lit windows out there, each on the tile that shows it. */
  lights?: Array<{ anchor: LightAnchor; tile: number }>;
  dispose(): void;
}

export interface OutsideCtx {
  b: Board;
  /** Tiles with no floor. */
  rockTiles: number[];
  biome: BiomeDef;
  quality: Quality;
  seed: number;
  fog: FogOfWar;
  /** The board's group (the rock's meshes go straight into it) and its list of things to dispose. */
  group: THREE.Group;
  owned: Array<THREE.BufferGeometry | THREE.Material>;
  /** The board's scratch object and colour, shared so the rock makes no objects of its own. */
  dummy: THREE.Object3D;
  tint: THREE.Color;
  /** The chunk's bounds, on a chunked board. */
  area?: Area;
  /** The board's camera cutaway: what stands tall gives way to the view. */
  cut: CutawayUniforms;
  open: OpenGround;
  /** What only this board has. */
  piece?: SetPiece;
}

/** What an open-air board's map says beyond its tiles. */
export interface OpenGround {
  /** What stands on the rock. */
  scenery: readonly SceneryDef[];
  /** Tiles under modelled pieces that stand on the rock too (the quest's solid decor), as [x, y, w, h]. */
  stands: ReadonlyArray<readonly [number, number, number, number]>;
  /** Trodden tiles. */
  trail: ReadonlySet<number>;
  /** Tiles whose ground is not whole (a chasm, water, rubble): nothing grows there. */
  broken: ReadonlySet<number>;
  /** 0..1: how brightly windows are lit at this hour. */
  glow: number;
}

/** Tiles kept flat and bare on the land: what stands there has its foot at the floor's height. */
export function plotsOf(b: Board, { scenery, stands }: OpenGround, piece?: SetPiece): Uint8Array {
  const plot = new Uint8Array(b.w * b.h);
  const rects = [...scenery.map(({ x, y, w = 1, h = 1 }) => [x, y, w, h] as const), ...stands, ...(piece?.plots ?? [])];
  for (const [x0, y0, w, h] of rects) for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < b.w && y < b.h) plot[y * b.w + x] = 1;
  return plot;
}

/** The tiles a solid piece of decor covers, as it lies. */
export function decorSize({ look, rot = 0 }: DecorDef): [number, number] {
  const { w = 1, d = 1 } = sceneryPiece(look) ?? {};
  return rot % 2 ? [d, w] : [w, d];
}

export function openGround(q: QuestDef, glow: number): OpenGround {
  const trail = new Set<number>();
  q.map.forEach((row, y) => [...row].forEach((c, x) => c === ',' && trail.add(y * row.length + x)));
  return { scenery: q.scenery ?? [], stands: (q.decor ?? []).filter((d) => sceneryPiece(d.look)?.place === 'solid').map((d) => [d.x, d.y, ...decorSize(d)] as const), trail, broken: terrainTiles(q), glow };
}
