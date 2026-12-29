// Builds the static dungeon for a quest. The quest's setting (biome) gives the
// stone, the rock and the wear; each room theme gives its own paving and its
// own wall style, on its own side of every wall. Walls have a camera cutaway
// shader; all pieces carry `aCenter` for it.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { type BiomeDef, floorKindOf, type RoomTheme, wallStyleOf } from '../biomes';
import type { Quality } from '../types';
import { FloorSlots, layMarks, layPaving, layWater } from './boardFloor';
import { BoardPieces } from './boardPieces';
import { type BoardSpec, planBoard, texSizeOf } from './boardPlan';
import { addColumns, addPosts, addRoofs } from './boardPosts';
import { type BoardWalls, buildWalls } from './boardWalls';
import { aimCutaway, cutFactor, type CutawayUniforms } from './cutaway';
import { OUTSIDES } from './dressing';
import { floorSet, wallSet } from './environ';
import { standSetPiece } from './outdoors';
import type { OutsideDressing } from './outside';

export interface BoardMeshes {
  group: THREE.Group;
  torchSpots: BoardWalls['torchSpots'];
  /** Fires and lit windows beyond the floor. */
  lights: NonNullable<OutsideDressing['lights']>;
  /** Shared cutaway uniforms for walls, columns, and shader-clipped doors. */
  readonly cutaway: CutawayUniforms;
  /** The wall material (uncut, shared) of the room at tile i: what a secret door in that room's wall looks like. */
  wallMaterialAt(i: number): THREE.Material;
  /** Per-frame: lower the walls between the camera and the target. */
  updateCutaway(camera: THREE.Camera, target: THREE.Vector3, enabled: boolean): void;
  /** How far the wall at (x, z) is cut away right now: 0 standing, 1 lowered (same as the shader). */
  cutAt(x: number, z: number): number;
  /** Per-frame: moving water. */
  update(time: number): void;
  /** Marks and water are left out on the low tier. */
  setQuality(q: Quality): void;
  /** Leaves out the paving (and its floor marks) of these tiles: a chasm opens there. */
  setFloorHidden(tiles: Iterable<number>): void;
  /** A big board shows only the chunks near explored tiles (see boardChunks.ts; a written quest's board ignores this). */
  setExplored(explored: (i: number) => boolean): void;
  dispose(): void;
}

/** The look of the wall a room shows at tile i (also what a secret door in it looks like). */
export function boardWallMaterial(b: Board, quality: Quality, biome: BiomeDef, buildings: string) {
  const texSize = texSizeOf(quality);
  const building = (i: number) => b.region[i] > 0 && buildings.includes(b.letters[b.region[i]]);
  return (i: number): THREE.Material => wallSet(wallStyleOf(b.themes[b.region[i]] as RoomTheme, biome, building(i)), biome.stone, texSize);
}

/**
 * Draws now the floor and wall textures every room of a big board will use (one canvas set per
 * floor kind and wall style), so a chunk does not draw one in the middle of play.
 */
export function warmBoardMaterials(b: Board, quality: Quality, biome: BiomeDef, buildings: string) {
  const texSize = texSizeOf(quality);
  const wallAt = boardWallMaterial(b, quality, biome, buildings);
  const seen = new Set<number>();
  for (let i = 0; i < b.w * b.h; i++) {
    const r = b.region[i];
    if (r < 0 || seen.has(r)) continue;
    seen.add(r);
    const building = r > 0 && buildings.includes(b.letters[r]);
    floorSet(floorKindOf(b.themes[r] as RoomTheme, biome, building), texSize);
    wallAt(i);
  }
}

export function buildBoardMeshes(spec: BoardSpec): BoardMeshes {
  const plan = planBoard(spec);
  const { b, fog, quality, biome, buildings, open, group, owned, cutaway } = plan;

  // every part draws from its own random stream, so what one tier leaves out never changes how
  // the rest is laid
  const slots = new FloorSlots();
  layPaving(plan, slots);
  layMarks(plan, slots);
  const water = layWater(plan);

  // beyond the floor: rock, a cave, a churchyard, a drowned quarter or a ruin (see OUTSIDES)
  const rockTiles = plan.tiles.filter((i) => b.region[i] < 0 && !plan.pillars.has(i));
  const outside = biome.outside ?? 'rock';
  let dressing: OutsideDressing | null = null;
  if (rockTiles.length) {
    dressing = OUTSIDES[outside]({
      b,
      rockTiles,
      biome,
      quality,
      seed: plan.seed + plan.salt,
      fog,
      group,
      owned,
      dummy: plan.dummy,
      tint: plan.tint,
      area: plan.area,
      cut: cutaway,
      open: open ?? { scenery: [], trail: new Set(), broken: new Set(), glow: 0, stands: [] },
      piece: plan.piece,
    });
    if (dressing) group.add(dressing.group);
  }

  // (on open land it is one with what people built there: outdoors.ts)
  const scene = plan.piece && !biome.open ? standSetPiece(plan.piece, plan) : null;
  if (scene) group.add(scene.group);

  const pieces = new BoardPieces();
  const walls = buildWalls(plan, pieces);
  addPosts(plan, pieces, walls);
  addColumns(plan, pieces);
  if (outside === 'drowned') addRoofs(plan, pieces, rockTiles);
  pieces.build(plan);
  // the dressing may keep hold of its context: let the list go
  rockTiles.length = 0;

  let low = quality === 'low';
  const applyShown = () => {
    for (const o of group.children) if (o.name === 'marks' || o.name === 'water') o.visible = !low;
  };
  applyShown();

  return {
    group,
    torchSpots: walls.torchSpots,
    lights: [...(dressing?.lights ?? []), ...(scene?.lights ?? [])],
    cutaway,
    wallMaterialAt: boardWallMaterial(b, quality, biome, buildings),
    updateCutaway: (camera, target, enabled) => aimCutaway(cutaway, camera, target, enabled),
    cutAt: (x, z) => cutFactor(cutaway, x, z),
    update(time) {
      if (water?.normalMap) water.normalMap.offset.set(time * 0.012, time * 0.02);
      dressing?.update(time);
      scene?.update(time);
    },
    setQuality(q) {
      low = q === 'low';
      applyShown();
    },
    setExplored() {
      // the board is shown whole; a chunked board shows its chunks (boardChunks.ts)
    },
    setFloorHidden: (tiles) => slots.setHidden(tiles),
    dispose() {
      // instanced meshes own their matrix and colour buffers
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      owned.forEach((o) => o.dispose());
      water?.normalMap?.dispose();
      dressing?.dispose();
      scene?.dispose();
    },
  };
}
