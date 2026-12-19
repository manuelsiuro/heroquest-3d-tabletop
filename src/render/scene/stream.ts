// A big board's scene graph holds only what stands near the view. Props, doors, torches, decor
// and figures more than RADIUS tiles from the camera's target (up to RADIUS_MAX when the view
// reaches farther, see `reach`) leave the level for a holding group that is never drawn or traversed,
// and come back as the view nears them. Three.js walks (and updates the matrices of) every
// object in the scene each frame, hidden or not, so on a floor with thousands of props this, not
// drawing, was the frame's cost. Layer roots (board, terrain, pieces, hazards, the air) stand at
// the origin and always stay. A parked object has `userData.parked` set, so its owner can skip
// animating it; a parked figure that walks into view comes back at once (`moved`).

import * as THREE from 'three';

/** Tiles from the target (on either axis) within which things stay in the scene: past the widest view and the shadow box. */
const RADIUS = 30;
/** The target moves this far (tiles) before the next sweep. */
const STEP = 3;
/** Tiles kept past the farthest ground the view shows (a tall wall-hung thing just beyond it, and STEP). */
const REACH_PAD = 2 + STEP;
/** The radius moves in steps of this many tiles, and shrinks only once the view is a step inside it. */
const RADIUS_STEP = 4;
/**
 * The most it grows to. A low, far view across a fully explored huge floor reaches about 46
 * tiles: keeping everything out there doubled the frame's CPU cost (19-22 ms against 8 on a
 * desktop) for doors and torches deep in the fog, so past this they wait like the rest.
 */
const RADIUS_MAX = 36;

export class SceneStream {
  /** Where parked things wait: never drawn or traversed. */
  readonly parked = new THREE.Group();
  private at = new THREE.Vector2(Infinity, Infinity);
  private radius = RADIUS;

  constructor(private level: THREE.Group) {
    this.parked.name = 'parked';
  }

  /**
   * How far (tiles, on either axis) the ground the view shows reaches from its target: what
   * stands that far stays too, so no wall the chunks draw out there misses its door or torch.
   */
  reach(tiles: number) {
    const r = Math.min(RADIUS_MAX, Math.max(RADIUS, Math.ceil((tiles + REACH_PAD) / RADIUS_STEP) * RADIUS_STEP));
    if (r > this.radius || r < this.radius - RADIUS_STEP) {
      this.radius = r;
      // sweep at the next update
      this.at.set(Infinity, Infinity);
    }
  }

  private far(x: number, z: number) {
    return Math.max(Math.abs(x - this.at.x), Math.abs(z - this.at.y)) > this.radius;
  }

  /** Moves things between the level and the holding group when the target has moved far enough (`force`: now). */
  update(target: THREE.Vector3, force = false) {
    if (!force && Math.abs(target.x - this.at.x) < STEP && Math.abs(target.z - this.at.y) < STEP) return;
    this.at.set(target.x, target.z);
    // layer roots stand at the origin: never parked
    const streamed = (o: THREE.Object3D) => o.position.x !== 0 || o.position.z !== 0;
    for (const o of this.level.children.slice())
      if (streamed(o) && this.far(o.position.x, o.position.z)) {
        o.userData.parked = true;
        this.parked.add(o);
      }
    for (const o of this.parked.children.slice())
      if (!this.far(o.position.x, o.position.z)) {
        o.userData.parked = false;
        this.level.add(o);
      }
  }

  /** A figure is moving to `to`: back into the level now if it is parked and `to` is near the view (the next sweep parks what has gone far). */
  moved(o: THREE.Object3D, to: THREE.Vector3) {
    if (!o.userData.parked || o.parent !== this.parked || this.far(to.x, to.z)) return;
    o.userData.parked = false;
    this.level.add(o);
  }

  /** Everything back into the level (before the level is cleared, so nothing is left behind). */
  clear() {
    for (const o of this.parked.children.slice()) {
      o.userData.parked = false;
      this.level.add(o);
    }
    this.at.set(Infinity, Infinity);
    this.radius = RADIUS;
  }
}
