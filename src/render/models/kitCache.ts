// The caches of the model modules: materials, textures and geometries made once per key and
// shared by every instance for the whole session. Keys are namespaced by module where they could
// meet ('sp:' set pieces and terrain, 'hz:' hazards). disposeKitCaches() frees them all
// (renderer teardown).

import * as THREE from 'three';
import { drawTexture } from '../canvas';

const ALL: Array<KeyedCache<{ dispose(): void }>> = [];

/** Values made once per key, all disposed by disposeKitCaches. */
export class KeyedCache<T extends { dispose(): void }> {
  private map = new Map<string, T>();
  constructor() {
    ALL.push(this);
  }
  get<U extends T>(key: string, make: () => U): U {
    let v = this.map.get(key) as U | undefined;
    if (!v) {
      v = make();
      this.map.set(key, v);
    }
    return v;
  }
  clear() {
    this.map.forEach((v) => v.dispose());
    this.map.clear();
  }
}

const MATERIALS = new KeyedCache<THREE.Material>();
const TEXTURES = new KeyedCache<THREE.Texture>();
const GEOMETRIES = new KeyedCache<THREE.BufferGeometry>();

export const cachedMat = <M extends THREE.Material>(key: string, make: () => M): M => MATERIALS.get(key, make);
export const cachedTex = <X extends THREE.Texture>(key: string, make: () => X): X => TEXTURES.get(key, make);
export const cachedGeo = <G extends THREE.BufferGeometry>(key: string, make: () => G): G => GEOMETRIES.get(key, make);

/** A cached texture drawn once on a size×size canvas. */
export function ownTex(key: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, srgb = true, wrap = false): THREE.Texture {
  return cachedTex(key, () => drawTexture(size, size, (c) => draw(c, size), { srgb, wrap, anisotropy: 4 }));
}

/** Free every cached model material, texture and geometry (teardown only). */
export function disposeKitCaches() {
  ALL.forEach((c) => c.clear());
}
