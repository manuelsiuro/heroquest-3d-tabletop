// A big board draws its props through instanced meshes. Props are built from cached parts (see
// models/kit.ts: every chest, door, torch or urn of a kind shares the same geometries and
// materials), so the parts of all props near the view that share a geometry and a material
// become the instances of one InstancedMesh: one draw call instead of one per prop.
//
// The props themselves stay as they are, for the rules' animations (a door swings, a lid lifts,
// wall-hung things sink with the cutaway) and for picking: their meshes are moved to a layer the
// cameras do not draw, and each frame, after three.js has updated the world matrices, the parts
// that are shown (the part and its parents visible, the prop not parked far away, see
// stream.ts) are copied into the front of their batch. A part whose material or geometry is
// changed later simply draws itself again.

import * as THREE from 'three';

/** The layer batched parts move to: no camera draws it (the picking ray enables it). */
export const BATCHED_LAYER = 31;
/** Re-scan the level for new props this often (frames). */
const RESCAN = 30;

interface Entry {
  mesh: THREE.Mesh;
  batch: Batch;
}

interface Batch {
  key: string;
  inst: THREE.InstancedMesh;
  entries: Entry[];
  dirty: boolean;
}

/** Whether a mesh is a shared kit part that can be drawn as an instance. */
function batchable(m: THREE.Mesh) {
  if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh) return false;
  if (Array.isArray(m.material) || m.material.transparent || m.matrixAutoUpdate) return false;
  // a per-object draw hook (flames, cards kept out of override passes) needs its own draw call
  return m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender;
}

export class PropBatcher {
  readonly root = new THREE.Group();
  private batches = new Map<string, Batch>();
  private entries = new Map<THREE.Mesh, Entry>();
  private ids = new WeakMap<object, number>();
  private nextId = 1;
  private frame = 0;
  private drawn = -1;
  /** The ground (world x, z) the view and its shadow box cover: parts beyond it are left out. */
  private rect = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity };

  constructor(private level: THREE.Group) {
    this.root.name = 'batched-props';
  }

  private id(o: object) {
    let n = this.ids.get(o);
    if (!n) this.ids.set(o, (n = this.nextId++));
    return n;
  }

  /** Takes in the level's kit parts not batched yet (props built since the last scan). */
  scan() {
    const found: THREE.Mesh[] = [];
    for (const top of this.level.children) {
      if (top === this.root || top.name === 'board') continue;
      top.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !this.entries.has(m) && batchable(m)) found.push(m);
      });
    }
    for (const m of found) {
      const mat = m.material as THREE.Material;
      const key = `${this.id(m.geometry)}|${this.id(mat)}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${m.customDepthMaterial ? this.id(m.customDepthMaterial) : 0}`;
      let b = this.batches.get(key);
      if (!b) {
        b = { key, inst: this.make(m, 16), entries: [], dirty: true };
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

  private make(m: THREE.Mesh, capacity: number) {
    const inst = new THREE.InstancedMesh(m.geometry, m.material, capacity);
    inst.count = 0;
    inst.castShadow = m.castShadow;
    inst.receiveShadow = m.receiveShadow;
    inst.renderOrder = m.renderOrder;
    inst.customDepthMaterial = m.customDepthMaterial;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.userData.noAO = m.userData.noAO;
    inst.name = `batch:${m.name || 'part'}`;
    this.root.add(inst);
    return inst;
  }

  private grow(b: Batch) {
    const old = b.inst;
    const next = this.make(b.entries[0].mesh, old.instanceMatrix.count * 2);
    this.root.remove(old);
    old.dispose();
    b.inst = next;
  }

  /**
   * Copies every part's world matrix into its instance. Call after three.js has updated the
   * world matrices for this frame (the scene's onBeforeRender); runs once per frame however
   * many passes render the scene.
   */
  update() {
    if (this.drawn === this.frame) return;
    this.drawn = this.frame;
    const level = this.level;
    for (const b of this.batches.values()) {
      const arr = b.inst.instanceMatrix.array as Float32Array;
      let changed = b.dirty;
      // only the shown parts are written, packed at the front: hidden and parked ones cost nothing
      let n = 0;
      for (const e of b.entries) {
        const m = e.mesh;
        if (m.material !== b.inst.material || m.geometry !== b.inst.geometry) {
          // changed since it was batched: it draws itself again
          m.layers.set(0);
          continue;
        }
        // shown: the part and every parent up to the level visible (a parked prop hangs elsewhere)
        let o: THREE.Object3D | null = m;
        while (o && o !== level && o.visible) o = o.parent;
        if (o !== level) continue;
        const src = m.matrixWorld.elements;
        // and on the ground the view or its shadows can reach
        const r = this.rect;
        if (src[12] < r.x0 || src[12] > r.x1 || src[14] < r.z0 || src[14] > r.z1) continue;
        const at = n * 16;
        for (let i = 0; i < 16; i++) {
          if (arr[at + i] !== src[i]) {
            arr[at + i] = src[i];
            changed = true;
          }
        }
        n++;
      }
      if (n !== b.inst.count) {
        b.inst.count = n;
        changed = true;
      }
      b.inst.visible = n > 0;
      if (changed && n) {
        b.inst.instanceMatrix.needsUpdate = true;
        b.inst.instanceMatrix.clearUpdateRanges();
        b.inst.instanceMatrix.addUpdateRange(0, n * 16);
        b.inst.computeBoundingSphere();
      }
      b.dirty = false;
    }
  }

  /** The ground the view and its shadows cover this frame (world units). */
  setRect(x0: number, x1: number, z0: number, z1: number) {
    const r = this.rect;
    r.x0 = x0;
    r.x1 = x1;
    r.z0 = z0;
    r.z1 = z1;
  }

  /** Advances the frame counter, and now and then takes in new props. */
  tick() {
    if (this.frame++ % RESCAN === 0) this.scan();
  }

  /** How many draw calls the batches replace (the developer's readout). */
  get stats() {
    return { batches: this.batches.size, parts: this.entries.size };
  }

  dispose() {
    for (const b of this.batches.values()) b.inst.dispose();
    for (const m of this.entries.keys()) m.layers.set(0);
    this.batches.clear();
    this.entries.clear();
    this.root.removeFromParent();
  }
}
