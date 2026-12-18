// A big board's scene graph holds only what stands near the view. Props, doors, torches, decor
// and figures more than RADIUS tiles from the camera's target leave the level for a holding
// group that is never drawn or traversed, and come back as the view nears them. Three.js walks
// (and updates the matrices of) every object in the scene each frame, hidden or not, so on a
// floor with thousands of props this, not drawing, was the frame's cost. Layer roots (board,
// terrain, pieces, hazards, the air) stand at the origin and always stay. A parked object has
// `userData.parked` set, so its owner can skip animating it.

import * as THREE from 'three';

/** Tiles from the target (on either axis) within which things stay in the scene: past the widest view and the shadow box. */
const RADIUS = 30;
/** The target moves this far (tiles) before the next sweep. */
const STEP = 3;

export class SceneStream {
  private parked = new THREE.Group();
  private at = new THREE.Vector2(Infinity, Infinity);

  constructor(private level: THREE.Group) {
    this.parked.name = 'parked';
  }

  /** Moves things between the level and the holding group when the target has moved far enough (`force`: now). */
  update(target: THREE.Vector3, force = false) {
    if (!force && Math.abs(target.x - this.at.x) < STEP && Math.abs(target.z - this.at.y) < STEP) return;
    this.at.set(target.x, target.z);
    const far = (o: THREE.Object3D) => Math.max(Math.abs(o.position.x - target.x), Math.abs(o.position.z - target.z)) > RADIUS;
    // layer roots stand at the origin: never parked
    const streamed = (o: THREE.Object3D) => o.position.x !== 0 || o.position.z !== 0;
    for (const o of this.level.children.slice())
      if (streamed(o) && far(o)) {
        o.userData.parked = true;
        this.parked.add(o);
      }
    for (const o of this.parked.children.slice())
      if (!far(o)) {
        o.userData.parked = false;
        this.level.add(o);
      }
  }

  /** How many things are parked (the developer's readout). */
  get count() {
    return this.parked.children.length;
  }

  /** Everything back into the level (before the level is cleared, so nothing is left behind). */
  clear() {
    for (const o of this.parked.children.slice()) {
      o.userData.parked = false;
      this.level.add(o);
    }
    this.at.set(Infinity, Infinity);
  }
}
