// A big board draws its props through instanced meshes. Props are built from cached parts (see
// models/kit.ts: every chest, door, torch or urn of a kind shares the same geometries and
// materials), so the parts of all props near the view that share a geometry and a material
// become the instances of one InstancedMesh: one draw call instead of one per prop.
//
// The props themselves stay as they are, for the rules' animations (a door swings, a lid lifts,
// wall-hung things sink with the cutaway) and for picking: their meshes are moved to a layer the
// cameras do not draw, and each frame, after three.js has updated the world matrices, the parts
// that are shown (the part and its parents visible, the prop not parked far away, see
// stream.ts) are copied into the front of their batch. Figures are not props: a rig's root
// carries `userData.noBatch` and nothing under it is batched (its parts are its own, animated
// and patched for the rig's rim and dissolve). A part taken out of the level for good (a key
// picked up, a trap disarmed) is let go of at the next scan.
//
// A batch that casts shadows is two meshes: the one the camera draws (only the parts in the
// view's frustum, castShadow off) and one only the key light's shadow camera draws (on
// SHADOW_LAYER: the parts inside the shadow box). Without the split, every part that casts into
// the view would also be drawn by the camera, off screen or not.

import * as THREE from 'three';

/** The layer batched parts move to: no camera draws it (the picking ray enables it). */
export const BATCHED_LAYER = 31;
/** The layer of the shadow-only copies: the key light's shadow camera draws it, the view does not. */
export const SHADOW_LAYER = 30;
/** Re-scan the level for new props this often (frames). */
const RESCAN = 30;

interface Entry {
  mesh: THREE.Mesh;
  batch: Batch;
}

interface Batch {
  /** What the camera draws. */
  inst: THREE.InstancedMesh;
  /** What the shadow camera draws (castShadow parts only). */
  shadow: THREE.InstancedMesh | null;
  entries: Entry[];
  dirty: boolean;
  /** A sphere around the part's origin that holds it, in its own units. */
  radius: number;
}

/** Whether a mesh is a shared kit part that can be drawn as an instance. */
function batchable(m: THREE.Mesh) {
  if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh) return false;
  if (Array.isArray(m.material) || m.material.transparent || m.matrixAutoUpdate) return false;
  // a per-object draw hook (flames, cards kept out of override passes) needs its own draw call
  return m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender;
}

const SPHERE = new THREE.Sphere();
const MAT = new THREE.Matrix4();

export class PropBatcher {
  readonly root = new THREE.Group();
  private batches = new Map<string, Batch>();
  private entries = new Map<THREE.Mesh, Entry>();
  private ids = new WeakMap<object, number>();
  private nextId = 1;
  private frame = 0;
  private drawn = -1;
  /** The view this frame: parts outside it are left out of the camera's meshes. */
  private frustum = new THREE.Frustum();
  /** The ground (world x, z) the shadow box covers: parts beyond it cast nothing anyone sees. */
  private rect = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity };

  constructor(
    private level: THREE.Group,
    /** Where parked props wait (see stream.ts): a part under it is kept. */
    private parked: THREE.Object3D | null = null,
  ) {
    this.root.name = 'batched-props';
  }

  private id(o: object) {
    let n = this.ids.get(o);
    if (!n) this.ids.set(o, (n = this.nextId++));
    return n;
  }

  /** Takes in the level's kit parts not batched yet (props built since the last scan), and lets go of the parts that left it. */
  scan() {
    this.sweep();
    const found: THREE.Mesh[] = [];
    const walk = (o: THREE.Object3D) => {
      // a figure's parts are its own (see the header)
      if (o.userData.noBatch) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !this.entries.has(m) && batchable(m)) found.push(m);
      for (const c of o.children) walk(c);
    };
    for (const top of this.level.children) if (top !== this.root && top.name !== 'board') walk(top);
    for (const m of found) {
      const mat = m.material as THREE.Material;
      const key = `${this.id(m.geometry)}|${this.id(mat)}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${m.customDepthMaterial ? this.id(m.customDepthMaterial) : 0}`;
      let b = this.batches.get(key);
      if (!b) {
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        b = { inst: this.make(m, 16, false), shadow: m.castShadow ? this.make(m, 16, true) : null, entries: [], dirty: true, radius: m.geometry.boundingSphere!.radius + m.geometry.boundingSphere!.center.length() };
        this.batches.set(key, b);
      }
      if (b.entries.length >= b.inst.instanceMatrix.count) this.grow(b);
      const e: Entry = { mesh: m, batch: b };
      b.entries.push(e);
      b.dirty = true;
      this.entries.set(m, e);
      m.layers.set(BATCHED_LAYER);
    }
  }

  private make(m: THREE.Mesh, capacity: number, shadow: boolean) {
    const inst = new THREE.InstancedMesh(m.geometry, m.material, capacity);
    inst.count = 0;
    inst.castShadow = shadow;
    inst.receiveShadow = !shadow && m.receiveShadow;
    inst.renderOrder = m.renderOrder;
    inst.customDepthMaterial = m.customDepthMaterial;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.userData.noAO = m.userData.noAO;
    inst.name = `batch${shadow ? '-shadow' : ''}:${m.name || 'part'}`;
    // the shadow copy: only the shadow camera draws it (world.ts gives that camera the layer)
    if (shadow) inst.layers.set(SHADOW_LAYER);
    // the batcher culls each part itself
    inst.frustumCulled = false;
    this.root.add(inst);
    return inst;
  }

  private grow(b: Batch) {
    const cap = b.inst.instanceMatrix.count * 2;
    const m = b.entries[0].mesh;
    for (const old of [b.inst, b.shadow]) {
      if (!old) continue;
      this.root.remove(old);
      old.dispose();
    }
    b.inst = this.make(m, cap, false);
    b.shadow = b.shadow ? this.make(m, cap, true) : null;
  }

  /**
   * Copies every shown part's world matrix into its instances. Call after three.js has updated
   * the world matrices for this frame (the scene's onBeforeRender); runs once per frame however
   * many passes render the scene.
   */
  update(camera: THREE.Camera) {
    if (this.drawn === this.frame) return;
    this.drawn = this.frame;
    const level = this.level;
    const r = this.rect;
    const fr = this.frustum;
    fr.setFromProjectionMatrix(MAT.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const b of this.batches.values()) {
      const view = b.inst.instanceMatrix.array as Float32Array;
      const cast = b.shadow ? (b.shadow.instanceMatrix.array as Float32Array) : null;
      let changedView = b.dirty;
      let changedCast = b.dirty;
      // only the shown parts are written, packed at the front: hidden and parked ones cost nothing
      let nv = 0;
      let nc = 0;
      for (const e of b.entries) {
        const m = e.mesh;
        // shown: the part and every parent up to the level visible (a parked prop hangs elsewhere)
        let o: THREE.Object3D | null = m;
        while (o && o !== level && o.visible) o = o.parent;
        if (o !== level) continue;
        const src = m.matrixWorld.elements;
        // casts into the view: inside the shadow box
        if (cast && src[12] >= r.x0 && src[12] <= r.x1 && src[14] >= r.z0 && src[14] <= r.z1) {
          if (write(cast, nc, src)) changedCast = true;
          nc++;
        }
        // seen: its bounding sphere inside the camera's frustum
        SPHERE.center.set(src[12], src[13], src[14]);
        SPHERE.radius = b.radius * m.matrixWorld.getMaxScaleOnAxis();
        if (!fr.intersectsSphere(SPHERE)) continue;
        if (write(view, nv, src)) changedView = true;
        nv++;
      }
      settle(b.inst, nv, changedView);
      if (b.shadow) settle(b.shadow, nc, changedCast);
      b.dirty = false;
    }
  }

  /** The ground the shadow box covers this frame (world units). */
  setShadowRect(x0: number, x1: number, z0: number, z1: number) {
    const r = this.rect;
    r.x0 = x0;
    r.x1 = x1;
    r.z0 = z0;
    r.z1 = z1;
  }

  /** Lets go of the parts of `root` (a prop freed with its chunk). */
  forget(root: THREE.Object3D) {
    const gone: THREE.Mesh[] = [];
    root.traverse((o) => {
      if (this.entries.has(o as THREE.Mesh)) gone.push(o as THREE.Mesh);
    });
    this.release(gone);
  }

  /** Takes these parts out of their batches (each batch touched is written again). */
  private release(meshes: Iterable<THREE.Mesh>) {
    const touched = new Set<Batch>();
    for (const mesh of meshes) {
      const e = this.entries.get(mesh);
      if (!e) continue;
      this.entries.delete(mesh);
      touched.add(e.batch);
    }
    for (const b of touched) {
      b.entries = b.entries.filter((e) => this.entries.has(e.mesh));
      b.dirty = true;
    }
  }

  /**
   * Lets go of the parts no longer in the level or parked (a key picked up, a trap removed: they
   * were taken out and disposed of), and of the batches left with no part.
   */
  private sweep() {
    const gone: THREE.Mesh[] = [];
    for (const e of this.entries.values()) {
      let o: THREE.Object3D = e.mesh;
      while (o.parent && o !== this.level) o = o.parent;
      if (o !== this.level && o !== this.parked) gone.push(e.mesh);
    }
    this.release(gone);
    for (const [key, b] of this.batches)
      if (!b.entries.length) {
        for (const inst of [b.inst, b.shadow]) {
          if (!inst) continue;
          this.root.remove(inst);
          inst.dispose();
        }
        this.batches.delete(key);
      }
  }

  /** Advances the frame counter, and now and then takes in new props. */
  tick() {
    if (this.frame++ % RESCAN === 0) this.scan();
  }

  dispose() {
    for (const b of this.batches.values()) {
      b.inst.dispose();
      b.shadow?.dispose();
    }
    for (const m of this.entries.keys()) m.layers.set(0);
    this.batches.clear();
    this.entries.clear();
    this.root.removeFromParent();
  }
}

/** Writes a matrix at instance `n`; whether anything changed (compared as stored: 32-bit floats). */
function write(arr: Float32Array, n: number, src: ArrayLike<number>) {
  const at = n * 16;
  let changed = false;
  for (let i = 0; i < 16; i++) {
    const v = Math.fround(src[i]);
    if (arr[at + i] !== v) {
      arr[at + i] = v;
      changed = true;
    }
  }
  return changed;
}

/** Sets how many instances draw, and uploads what changed. */
function settle(inst: THREE.InstancedMesh, n: number, changed: boolean) {
  if (n !== inst.count) {
    inst.count = n;
    changed = true;
  }
  inst.visible = n > 0;
  if (changed && n) {
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceMatrix.clearUpdateRanges();
    inst.instanceMatrix.addUpdateRange(0, n * 16);
  }
}
