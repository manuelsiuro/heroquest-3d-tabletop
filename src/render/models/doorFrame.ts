// The stone frame of a doorway 0.9 wide, arched to 0.92: what the ordinary door (props.ts), the
// portcullis (furnishPieces.ts) and the Deep Vaults' slabs (doorworks.ts) are built round.

import * as THREE from 'three';
import { WALL_HEIGHT } from '../types';
import { box, chipBlock, extrude, type Kit, rbox, T } from './kit';

/** How deep the frame is: it stands proud of the wall. */
export const FRAME_DEPTH = 0.22;

/** Opening of a doorway: rectangle up to 0.78 with a segmental arch to 0.92. */
export function archPath(sh: THREE.Path | THREE.Shape, hw: number, spring: number, rise: number, ccw: boolean) {
  const R = (hw * hw + rise * rise) / (2 * rise);
  const cy = spring + rise - R;
  const a0 = Math.atan2(spring - cy, hw);
  sh.absarc(0, cy, R, ccw ? a0 : Math.PI - a0, ccw ? Math.PI - a0 : a0, !ccw);
}

/** A doorway's head above its arch, up to the wall's top. */
function headShape(): THREE.Shape {
  const head = new THREE.Shape();
  head.moveTo(-0.62, 0.78);
  head.lineTo(-0.45, 0.78);
  archPath(head, 0.45, 0.78, 0.14, false);
  head.lineTo(0.62, 0.78);
  head.lineTo(0.62, WALL_HEIGHT);
  head.lineTo(-0.62, WALL_HEIGHT);
  head.closePath();
  return head;
}

/**
 * The jambs: stacked blocks, wide and narrow in turn; the jamb on side `wideFoot` starts with a
 * wide one. `seed` picks each block's chips.
 */
export function addJambs(k: Kit, stone: string, wideFoot: -1 | 1, seed: (i: number, side: number) => number) {
  for (const sx of [-1, 1]) {
    let y = 0;
    [0.27, 0.25, 0.26].forEach((h, i) => {
      const wide = (i + (sx === wideFoot ? 0 : 1)) % 2 === 0;
      const w = wide ? 0.2 : 0.16;
      k.add(stone, T(chipBlock(k, w, h - 0.008, FRAME_DEPTH, seed(i, sx), 0.018), sx * (0.45 + w / 2), y + h / 2, 0));
      y += h;
    });
  }
}

/** The arch head, its voussoir joints scored in, the keystone and the sill. */
export function addArch(k: Kit, stone: string, keystone: string, keySeed: number) {
  k.add(stone, extrude(headShape(), FRAME_DEPTH, 0.015, k.seg(8, 16, 24), k.seg(1, 2, 3)));
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const a = Math.PI / 2 - i * 0.22;
    for (const sz of [-1, 1]) k.add('soot', T(box(0.006, 0.17, 0.004), Math.cos(a) * 0.88, 0.127 + Math.sin(a) * 0.88, sz * (FRAME_DEPTH / 2 + 0.001), 0, 0, a - Math.PI / 2));
  }
  k.add(keystone, T(chipBlock(k, 0.15, 0.22, FRAME_DEPTH + 0.05, keySeed, 0.012), 0, 1.0, 0));
  k.add('stoneDark', T(rbox(k, 1.0, 0.03, FRAME_DEPTH + 0.02, 0.01), 0, 0.012, 0));
}
