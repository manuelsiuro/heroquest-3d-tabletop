// The effects' own shapes: the ice dome and the ice crystal.

import * as THREE from 'three';

/** Low-poly hemisphere with jittered vertices (crystalline facets) and a flat base ring at y = 0. */
export function domeGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 11, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Jitter keyed by position so seam duplicates move together.
    const h = Math.sin(Math.round(v.x * 97) * 12.9898 + Math.round(v.z * 97) * 78.233 + Math.round(v.y * 97) * 37.719) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) - 0.5) * 0.12;
    if (v.y > 1e-3) v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** A six-sided spike, one unit tall. */
export function crystalGeometry(): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.02),
      new THREE.Vector2(0.07, 0.05),
      new THREE.Vector2(0.1, 0.3),
      new THREE.Vector2(0.075, 0.72),
      new THREE.Vector2(0, 1),
    ],
    6,
  );
}
