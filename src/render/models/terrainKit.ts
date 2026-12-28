// What the ground overlays are built with (terrainTiles.ts, terrainMore.ts): tile sets, sheets that fade out at their edge, their materials.

import * as THREE from 'three';
import type { LightAnchor, Quality } from '../types';
import { mat } from './kitMaterials';
import type { Tile } from './pieceKit';
import { smoothstep } from '../../lib/math';
import { mergePlain } from '../geometry';

export class TileSet {
  private s = new Set<string>();
  constructor(tiles: Tile[]) {
    for (const [x, y] of tiles) this.s.add(`${x},${y}`);
  }
  has(x: number, y: number) {
    return this.s.has(`${x},${y}`);
  }
}

/** Distance from (px, pz) (inside tile tx, ty) to the nearest neighbouring tile that is not in the set. */
function shoreDist(ts: TileSet, tx: number, ty: number, px: number, pz: number): number {
  let d = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || ts.has(tx + dx, ty + dy)) continue;
      const ex = Math.max(0, Math.abs(px - (tx + dx)) - 0.5);
      const ez = Math.max(0, Math.abs(pz - (ty + dy)) - 0.5);
      d = Math.min(d, Math.hypot(ex, ez));
    }
  }
  return d;
}


export const tileSeed = (x: number, y: number) => (x * 73856093) ^ (y * 19349663);

/** A subdivided horizontal quad per tile with an edge-fade value per vertex. */
export function fadedTiles(ts: TileSet, tiles: Tile[], seg: number, width: number, y: number, extra?: (g: THREE.BufferGeometry, fade: Float32Array) => void): THREE.BufferGeometry | null {
  const geos: THREE.BufferGeometry[] = [];
  for (const [tx, ty] of tiles) {
    const g = new THREE.PlaneGeometry(1, 1, seg, seg).rotateX(-Math.PI / 2);
    g.translate(tx, y, ty);
    const p = g.attributes.position;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const fade = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      fade[i] = smoothstep(0, width, shoreDist(ts, tx, ty, p.getX(i), p.getZ(i)));
      uv.setXY(i, p.getX(i) * 0.5, -p.getZ(i) * 0.5);
    }
    g.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
    extra?.(g, fade);
    geos.push(g);
  }
  if (!geos.length) return null;
  return mergePlain(geos);
}

export interface Built {
  group: THREE.Group;
  update?(dt: number, t: number): void;
  dispose(): void;
}

export type Builder = (ts: TileSet, tiles: Tile[], q: Quality, light?: LightAnchor) => Built;

export function disposer(group: THREE.Group, extra: Array<{ dispose(): void }> = []): () => void {
  return () => {
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.Points).isPoints) {
        if (!m.geometry.userData.shared) m.geometry.dispose();
        const mm = m.material as THREE.Material | THREE.Material[];
        (Array.isArray(mm) ? mm : [mm]).forEach((x) => !x.userData.shared && x.dispose());
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    extra.forEach((e) => e.dispose());
    group.removeFromParent();
  };
}

/** A layer-owned copy of a Kit material (textures stay shared). */
export function layerMats() {
  const made = new Map<string, THREE.Material>();
  return (key: string): THREE.Material => {
    if (key === 'punch') {
      const m = mat('punch');
      m.userData.shared = true;
      return m;
    }
    let m = made.get(key);
    if (!m) {
      m = mat(key).clone();
      made.set(key, m);
    }
    return m;
  };
}
