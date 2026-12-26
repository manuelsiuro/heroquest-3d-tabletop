// Instanced pieces of scenery that share the fog of war: one mesh per kind, filled by a callback, and
// one place that disposes of them all.

import * as THREE from 'three';
import type { FogOfWar } from './fog';

export class Kit {
  readonly group = new THREE.Group();
  readonly owned: Array<{ dispose(): void }> = [];
  private dummy = new THREE.Object3D();
  constructor(
    private fog: FogOfWar,
    private shadows: boolean,
  ) {}

  /** A copy of a shared material, under the fog. */
  mat<M extends THREE.Material>(m: M): M {
    return this.wear(m.clone() as M);
  }

  /** A material made for this kit (one already patched: a copy would lose its shader). */
  wear<M extends THREE.Material>(m: M): M {
    this.owned.push(m);
    return this.fog.apply(m);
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
    for (let k = 0; k < n; k++) {
      const o = this.dummy;
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      const tone = place(o, k);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      if (typeof tone === 'number') m.setColorAt(k, c.setScalar(tone));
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
