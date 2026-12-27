// The way to the chosen place on the vale's map: glowing dots along the roads, and a ring at its end.

import * as THREE from 'three';
import { PLACES, type PlaceId } from '../../content/world/places';
import { smooth01 } from '../../lib/math';
import { roadLine, type Land } from './land';
import { onGround, type Own } from './stage';

const DOTS = 160;

export interface Way {
  /** Marks the way from a place through others; none clears it. */
  mark(from: PlaceId, way: readonly PlaceId[]): void;
  /** The ring breathes. `now`: milliseconds. */
  update(now: number, still: boolean): void;
}

export function createWay(scene: THREE.Scene, land: Land, own: Own): Way {
  const tmp = new THREE.Object3D();
  const dots = own(new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.5, 1)), own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc862').multiplyScalar(1.3) })), DOTS));
  dots.count = 0;
  dots.frustumCulled = false;
  const ring = new THREE.Mesh(own(new THREE.TorusGeometry(0.42, 0.022, 6, 40).rotateX(Math.PI / 2)), dots.material);
  ring.visible = false;
  scene.add(dots, ring);
  return {
    mark(from, way) {
      let n = 0;
      way.forEach((p, i) => {
        for (const [k, [x, y]] of roadLine(i ? way[i - 1] : from, p).entries()) {
          if (k % 4 || n >= DOTS) continue;
          tmp.position.copy(onGround(land, x, y, 0.05));
          tmp.updateMatrix();
          dots.setMatrixAt(n++, tmp.matrix);
        }
      });
      dots.count = n;
      dots.instanceMatrix.needsUpdate = true;
      ring.visible = way.length > 0;
      if (way.length) ring.position.copy(onGround(land, PLACES[way[way.length - 1]].x, PLACES[way[way.length - 1]].y, 0.05));
    },
    update(now, still) {
      if (ring.visible) ring.scale.setScalar(still ? 1 : 1 + smooth01(0.5 + Math.sin(now / 420) / 2) * 0.12);
    },
  };
}
