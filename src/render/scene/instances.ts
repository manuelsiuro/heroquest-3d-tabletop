// Instanced pieces of scenery that share the fog of war: one mesh per kind, filled by a callback, and
// one place that disposes of them all.

import * as THREE from 'three';
import { bow, type CutawayUniforms } from './cutaway';
import type { FogOfWar } from './fog';

/** A kind whose pieces reach higher than this hides figures: it gives way to the view. */
const TALL = 0.75;

export class Kit {
  readonly group = new THREE.Group();
  readonly owned: Array<{ dispose(): void }> = [];
  private dummy = new THREE.Object3D();
  /** Each material's own look before the fog, and its copy for tall kinds. */
  private bare = new Map<THREE.Material, THREE.Material>();
  private tall = new Map<THREE.Material, THREE.Material>();
  constructor(
    private fog: FogOfWar,
    private shadows: boolean,
    /** The camera cutaway, for scenery that must not stand in the view (none: it stays as it is). */
    private cut?: CutawayUniforms,
  ) {}

  /** A copy of a shared material, under the fog. */
  mat<M extends THREE.Material>(m: M): M {
    const worn = this.wear(m.clone() as M);
    this.bare.set(worn, m);
    return worn;
  }

  /** A material made for this kit (one already patched: a copy would lose its shader). */
  wear<M extends THREE.Material>(m: M): M {
    this.owned.push(m);
    return this.fog.apply(m);
  }

  /** `mat` as a tall kind wears it. */
  private bowed(mat: THREE.Material): THREE.Material {
    const bare = this.bare.get(mat);
    if (!this.cut || !bare) return mat;
    let m = this.tall.get(mat);
    if (!m) this.tall.set(mat, (m = this.wear(bow(bare.clone(), this.cut))));
    return m;
  }

  geo<G extends THREE.BufferGeometry>(g: G): G {
    this.owned.push(g);
    return g;
  }

  /** One instanced mesh; `place` fills each instance's position, rotation, scale (and returns a tone). */
  inst(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, place: (o: THREE.Object3D, k: number) => number | void, cast = false) {
    if (n <= 0) return null;
    const m = new THREE.InstancedMesh(geo, mat, n);
    const c = new THREE.Color();
    geo.computeBoundingBox();
    const box = new THREE.Box3();
    let top = 0;
    for (let k = 0; k < n; k++) {
      const o = this.dummy;
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      const tone = place(o, k);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      top = Math.max(top, box.copy(geo.boundingBox!).applyMatrix4(o.matrix).max.y);
      if (typeof tone === 'number') m.setColorAt(k, c.setScalar(tone));
    }
    if (top > TALL && this.cut) {
      m.material = this.bowed(mat);
      m.userData.noAO = true; // the AO pass would draw it at full height
    }
    m.name = name;
    m.castShadow = cast && this.shadows;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  dispose() {
    for (const o of this.group.children) if (o instanceof THREE.InstancedMesh) o.dispose();
    this.owned.forEach((o) => o.dispose());
    this.group.removeFromParent();
  }
}
