// The way out of an open-air board: a finger post where the road leaves (a vault's is a stair, props.ts).

import * as THREE from 'three';
import type { Prop } from '../types';
import { BUILDING_MATS, waymark } from './buildings';

export function createWaymark(): Prop {
  const root = new THREE.Group();
  root.name = 'waymark';
  const { parts, lights } = waymark();
  for (const [mat, geo] of parts) {
    const m = new THREE.Mesh(geo, BUILDING_MATS[mat]());
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  const [l] = lights;
  return {
    root,
    light: { position: new THREE.Vector3(l.x, l.y, l.z), color: l.color, intensity: l.intensity, flicker: 0.3 },
    dispose() {
      parts.forEach((g) => g.dispose());
      root.removeFromParent();
    },
  };
}
