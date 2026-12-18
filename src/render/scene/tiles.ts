// Board tiles in world space: one tile = 1.0, the board centred on the origin.

import * as THREE from 'three';

export const tileToWorld = (b: { w: number; h: number }, x: number, y: number) =>
  new THREE.Vector3(x - (b.w - 1) / 2, 0, y - (b.h - 1) / 2);

/** A fixed, scattered turn (0..6.28 rad) for something lying on tile `i`; `mul` picks another scatter. */
export const tileYaw = (i: number, mul = 2654435761) => ((i * mul) % 628) / 100;
