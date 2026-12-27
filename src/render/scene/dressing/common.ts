// What the settings' ground beyond the floor is built with: where the pieces may stand, and the
// planes and tiles the ground itself is laid with.
import * as THREE from 'three';
import type { Board } from '../../../engine/board';
import { mergePlain, plain } from '../../geometry';
import { BOARD_RENDER_ORDER } from '../../models/kit';
import { Kit } from '../instances';
import type { OutsideCtx } from '../outside';

export interface Spot {
  x: number;
  z: number;
  /** Next to a floor tile (inside the board): only low things go here. */
  near: boolean;
  /** Beyond the board's edge. */
  margin: boolean;
}

/** How far the ground is dressed beyond the board's edge. */
export const MARGIN = 7;

/** The pieces of a setting, under `outside:<name>`: tall ones give way to the view, and cast shadows on the high tier. */
export function kitFor({ fog, quality, cut }: OutsideCtx, name: string): Kit {
  const k = new Kit(fog, quality === 'high', cut);
  k.group.name = `outside:${name}`;
  return k;
}

/** Rock tiles inside the board and (when not chunked) a ring of ground beyond it, as world positions. */
export function outsideSpots({ b, rockTiles, area }: OutsideCtx, margin: number): Spot[] {
  const out: Spot[] = [];
  for (const i of rockTiles) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    out.push({ x: x - (b.w - 1) / 2, z: y - (b.h - 1) / 2, near: isNearFloor(b, i), margin: false });
  }
  if (!area) {
    for (let y = -margin; y < b.h + margin; y++)
      for (let x = -margin; x < b.w + margin; x++) {
        if (x >= 0 && y >= 0 && x < b.w && y < b.h) continue;
        out.push({ x: x - (b.w - 1) / 2, z: y - (b.h - 1) / 2, near: false, margin: true });
      }
  }
  return out;
}

/** A chunk-safe floor-adjacency test for rock tiles. */
export function isNearFloor(b: Board, i: number): boolean {
  const x = i % b.w;
  const y = (i - x) / b.w;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[ny * b.w + nx] >= 0) return true;
    }
  }
  return false;
}

/** A plane that runs under the whole board draws before it, so the stairs and the pits cut through it too. */
export const UNDER_ORDER = BOARD_RENDER_ORDER - 1;

/** A plane over the board and its margin, its texture repeating every `rep` units. */
export function groundPlane(b: Board, y: number, rep: number, extra = 24): THREE.BufferGeometry {
  const w = b.w + 2 * MARGIN + extra;
  const h = b.h + 2 * MARGIN + extra;
  const g = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / rep, (uv.getY(i) * h) / rep);
  return g;
}

/** The same ground a tile at a time, for a chunk (its neighbours lay their own): a quad under each of `at`, at height `y`. */
export function groundTiles(k: Kit, name: string, mat: THREE.Material, at: ReadonlyArray<{ x: number; z: number }>, y: number) {
  return k.inst(name, k.geo(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2)), mat, at.length, (o, i) => {
    o.position.set(at[i].x, y, at[i].z);
  });
}

/** One plain geometry out of `list`; the inputs are disposed. */
export const merge = (list: THREE.BufferGeometry[]) => mergePlain(list.map((g) => plain(g)));
