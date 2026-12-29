// What the makers of a land's map share: who disposes of what they make, and how a piece goes on it.

import * as THREE from 'three';
import type { Land } from './land';

/** Takes something into the map's care, to be disposed of with it. */
export type Own = <T extends { dispose(): void }>(x: T) => T;

/** Puts pieces on the map: each owns its geometry, takes shadows, and casts one if told to. */
export const meshAdder =
  (scene: THREE.Scene, own: Own) =>
  (g: THREE.BufferGeometry, m: THREE.Material, cast = false): THREE.Mesh => {
    const it = new THREE.Mesh(own(g), m);
    it.castShadow = cast;
    it.receiveShadow = true;
    scene.add(it);
    return it;
  };
export type AddMesh = ReturnType<typeof meshAdder>;

/** A point of the sheet on the ground. */
export const onGround = (land: Land, x: number, y: number, lift = 0) => {
  const [wx, wz] = land.toWorld(x, y);
  return new THREE.Vector3(wx, land.height(x, y) + lift, wz);
};
/** A point on the ground, or on the water over it. */
export const afloat = (land: Land, x: number, y: number, lift = 0) => onGround(land, x, y).setY(land.surface(x, y) + lift);
