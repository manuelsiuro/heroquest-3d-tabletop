// What a builder of the land beyond the floor is given and gives back (dressing.ts OUTSIDES, outdoors.ts).

import type * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { QuestDef, SceneryDef } from '../../engine/types';
import type { BiomeDef } from '../biomes';
import type { LightAnchor, Quality } from '../types';
import type { CutawayUniforms } from './cutaway';
import type { FogOfWar } from './fog';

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
  /** Chunk bounds when built on a chunked board (inline type to avoid import cycle with board.ts). */
  area?: { x0: number; y0: number; x1: number; y1: number };
  /** The board's camera cutaway: what stands tall gives way to the view. */
  cut: CutawayUniforms;
  open: OpenGround;
}

/** What an open-air board's map says beyond its tiles. */
export interface OpenGround {
  /** What stands on the rock. */
  scenery: readonly SceneryDef[];
  /** Trodden tiles. */
  trail: ReadonlySet<number>;
  /** Tiles whose ground is not whole (a chasm, water, rubble): nothing grows there. */
  broken: ReadonlySet<number>;
  /** 0..1: how brightly windows are lit at this hour. */
  glow: number;
}

export function openGround(q: QuestDef, glow: number): OpenGround {
  const trail = new Set<number>();
  q.map.forEach((row, y) => [...row].forEach((c, x) => c === ',' && trail.add(y * row.length + x)));
  const w = q.map[0].length;
  const broken = new Set<number>();
  for (const t of q.terrain ?? []) for (let y = 0; y < (t.h ?? 1); y++) for (let x = 0; x < (t.w ?? 1); x++) broken.add((t.y + y) * w + t.x + x);
  return { scenery: q.scenery ?? [], trail, broken, glow };
}
