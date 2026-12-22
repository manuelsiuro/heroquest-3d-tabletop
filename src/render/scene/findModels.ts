// The usable finds' own models (public/relics) on the board: held up as they are used, or thrown at a
// foe. The World asks for those the company carries (`want`); one not loaded yet is simply not shown.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { FindId } from '../../content/finds/finds';
import { catalogueUrl } from '../../lib/catalogueUrl';
import { clamp01, easeInQuad, easeOutBack } from '../../lib/math';
import type { Quality } from '../types';
import { Tasks } from '../tasks';

interface Model {
  scene: THREE.Object3D;
  size: THREE.Vector3;
}

/** How long a held find is, in tiles; a thrown one a little less, a long javelin more. */
const HELD = 0.42;
const THROWN = 0.36;
const LONG = 0.72;
/** A model at least this tall for its width flies point first; anything else tumbles. */
const SLENDER = 3;

const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export class FindModels {
  readonly root = new THREE.Group();
  quality: Quality = 'high';
  private models = new Map<FindId, Model>();
  private asked = new Set<FindId>();
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private tasks = new Tasks();
  /** Models drawn once, too small to see, as they load: their first use then has no shader or texture left to prepare. */
  private warming: { o: THREE.Object3D; frames: number }[] = [];
  private gone = false;

  constructor() {
    this.root.name = 'finds';
  }

  /** Loads the models of `ids` in the background; a failed one is tried again the next time. */
  want(ids: Iterable<FindId>) {
    for (const id of ids) {
      if (this.asked.has(id)) continue;
      this.asked.add(id);
      this.loader.loadAsync(catalogueUrl(`relics/${id}.glb`)).then(
        ({ scene }) => {
          const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
          if (this.gone) free(scene);
          else {
            this.models.set(id, { scene, size });
            this.warm(id);
          }
        },
        () => this.asked.delete(id),
      );
    }
  }

  private warm(id: FindId) {
    const o = this.put(id, 0.002, new THREE.Vector3());
    if (!o) return;
    o.traverse((x) => (x.frustumCulled = false));
    this.warming.push({ o, frames: 0 });
  }

  /** The model centred in a group, its longest side `length`. */
  private put(id: FindId, length: number, at: THREE.Vector3): THREE.Group | null {
    const m = this.models.get(id);
    if (!m) return null;
    const o = m.scene.clone();
    const k = length / Math.max(m.size.x, m.size.y, m.size.z);
    const c = new THREE.Box3().setFromObject(m.scene).getCenter(new THREE.Vector3());
    o.scale.multiplyScalar(k);
    o.position.addScaledVector(c, -1).multiplyScalar(k);
    o.traverse((x) => {
      const mesh = x as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = this.quality !== 'low';
    });
    const g = new THREE.Group();
    g.add(o);
    g.position.copy(at);
    this.root.add(g);
    return g;
  }

  /** Held up at `at` for `dur` seconds, turning a little (`tip`: tilted as one drinks), then gone. */
  hold(id: FindId, at: THREE.Vector3, yaw: number, dur: number, tip: boolean) {
    const g = this.put(id, HELD, at);
    if (!g) return;
    void this.tasks.play(dur, (k, _dt, t) => {
      g.scale.setScalar(Math.max(1e-4, k < 0.25 ? easeOutBack(k / 0.25) : k > 0.75 ? 1 - easeInQuad((k - 0.75) / 0.25) : 1));
      g.position.y = at.y + 0.1 * Math.min(1, k * 3);
      g.rotation.set(0, yaw + t * 0.8, tip ? -1.9 * clamp01((k - 0.25) / 0.35) : 0);
      if (k >= 1) g.removeFromParent();
    });
  }

  /** Flies from `from` to `to`, and back when `returns`. Returns the seconds until it strikes, and how high its path rises. */
  fly(id: FindId, from: THREE.Vector3, to: THREE.Vector3, returns: boolean): { time: number; arc: number } {
    const dist = from.distanceTo(to);
    const T = Math.max(0.16, dist / 10);
    const m = this.models.get(id);
    const slender = Boolean(m) && m!.size.y > SLENDER * Math.max(m!.size.x, m!.size.z);
    const arc = slender ? 0.05 * dist : 0.25 + 0.06 * dist;
    const g = this.put(id, slender && m!.size.y > 0.5 ? LONG : THROWN, from);
    if (!g) return { time: T, arc };
    const a = from.clone();
    const b = to.clone();
    void this.tasks.play(returns ? T * 2.2 : T, (k, _dt, t) => {
      const back = t > T;
      const u = back ? 1 - clamp01((t - T) / (T * 1.2)) : t / T;
      g.position.lerpVectors(a, b, u);
      g.position.y += arc * 4 * u * (1 - u);
      if (slender) {
        _dir.subVectors(b, a);
        _dir.y += arc * 4 * (1 - 2 * u);
        g.quaternion.copy(_q.setFromUnitVectors(UP, _dir.normalize()));
      } else if (returns) g.rotation.set(0.25, t * 22, 0);
      else g.rotation.set(t * 11, t * 3, 0);
      if (k >= 1) g.removeFromParent();
    });
    return { time: T, arc };
  }

  update(dt: number) {
    this.tasks.tick(dt);
    // each stays for two whole frames
    this.warming = this.warming.filter((w) => ++w.frames < 3 || void w.o.removeFromParent());
  }

  clear() {
    this.tasks.cancel();
    this.warming = [];
    this.root.clear();
  }

  dispose() {
    this.gone = true;
    this.clear();
    for (const m of this.models.values()) free(m.scene);
    this.models.clear();
    this.root.removeFromParent();
  }
}

function free(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mat = m.material as THREE.MeshStandardMaterial;
    for (const t of [mat.map, mat.normalMap, mat.aoMap, mat.emissiveMap]) t?.dispose();
    mat.dispose();
  });
}
