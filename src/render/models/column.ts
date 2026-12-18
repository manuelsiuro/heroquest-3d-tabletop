// A carved stone column for the 1-tile pillars of the Deep Vaults' shaped rooms (a pillared hall's
// columns): a square plinth and a moulded base, a fluted shaft with two bands, a capital and its
// abacus, as high as the walls. The board (scene/board.ts) stands one on each pillar tile of a
// delve floor instead of a wall block, in the room's stone, and lowers it with the wall cutaway:
// the shaft is one piece from foot to top, so the cut drops its top row, the capital rides down on
// it and the bands slide down to the stub (see columnDrop). Nothing of the written quests uses it.

import type { Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import { vnoise } from '../../lib/math';
import { cached, chipBlock, cyl, lathe, T, torus, type Kit, type PartDef } from './kit';

/** Where the shaft ends and the capital starts. */
const SHAFT_TOP = WALL_HEIGHT - 0.14;
/** Where the shaft starts, inside the base (below the cutaway's split, so its foot never moves). */
const SHAFT_FOOT = 0.12;
/** The bands round the shaft (their centres) and their height. */
const BANDS = [0.43, 0.72];
const BAND_H = 0.04;
/** Every vertex from here up belongs to the shaft's top or the capital: it sinks by the whole cut. */
const TOP_FROM = SHAFT_TOP - 0.06;
/** The flutes cut round the shaft (medium and high tiers). */
const FLUTES = 16;
/** Where a band comes to rest on the lowered stub (its centre). */
const BAND_REST = 0.19;

/** The look of a column: two variants (where the stone is chipped). */
export const COLUMN_VARIANTS = 2;

/** The column's parts, built once per variant and quality: `stoneWarm` the base, bands and capital, `stonePale` the shaft. */
export function carvedColumnParts(q: Quality, v: number): PartDef[] {
  return cached(`carved-column:${v}`, q, (k) => buildCarvedColumn(k, v)).parts;
}

/**
 * How far a vertex at height `y` sinks when its column is cut away fully, the shaft's top
 * standing at `stub` then: the top and the capital by the whole cut, a band to rest on the stub
 * (the shader leaves the base, below its split, where it is).
 */
export function columnDrop(y: number, stub: number): number {
  const whole = SHAFT_TOP - stub;
  if (y >= TOP_FROM) return whole;
  for (const c of BANDS) if (Math.abs(y - c) <= BAND_H) return Math.max(0, c - BAND_REST);
  return 0;
}

function buildCarvedColumn(k: Kit, v: number) {
  const s = k.seg(10, 20, 28);
  // a square plinth and a moulded base (a torus over a hollow), all under the cutaway's split
  k.add('stoneWarm', T(chipBlock(k, 0.64, 0.08, 0.64, v * 7 + 3, 0.02), 0, 0.04, 0));
  k.add(
    'stoneWarm',
    lathe(
      [
        [0, 0.08],
        [0.27, 0.08],
        [0.275, 0.095],
        [0.268, 0.115],
        [0.235, 0.125],
        [0.228, 0.14],
        [0.24, 0.155],
        [0.215, 0.17],
        [0, 0.17],
      ],
      s,
    ),
  );
  // the shaft: one piece from foot to top (the cutaway moves only its top row), fluted on the higher tiers
  k.add('stonePale', fluted(k, 0.205, 0.18, v), { uv: 2 });
  // two bands round it
  for (const c of BANDS) {
    const r = 0.205 + (0.18 - 0.205) * ((c - SHAFT_FOOT) / (SHAFT_TOP - SHAFT_FOOT));
    k.add('stoneWarm', T(cyl(r + 0.018, r + 0.018, BAND_H, s), 0, c, 0));
  }
  // the capital: a ring under it, the swelling echinus, the square abacus
  k.add('stoneWarm', T(torus(0.185, 0.014, 5, s), 0, SHAFT_TOP - 0.02, 0, Math.PI / 2));
  k.add(
    'stoneWarm',
    lathe(
      [
        [0, SHAFT_TOP],
        [0.19, SHAFT_TOP],
        [0.205, SHAFT_TOP + 0.02],
        [0.235, SHAFT_TOP + 0.045],
        [0.27, SHAFT_TOP + 0.07],
        [0.28, SHAFT_TOP + 0.08],
        [0, SHAFT_TOP + 0.08],
      ],
      s,
    ),
  );
  k.add('stoneWarm', T(chipBlock(k, 0.6, 0.08, 0.6, v * 7 + 5, 0.02), 0, SHAFT_TOP + 0.12, 0));
}

/** A shaft from SHAFT_FOOT to SHAFT_TOP, `r0` wide at the foot and `r1` at the top: one row of corners at each end, the flutes cut round it. */
function fluted(k: Kit, r0: number, r1: number, seed: number) {
  const h = SHAFT_TOP - SHAFT_FOOT;
  const g = cyl(1, 1, h, k.seg(12, FLUTES * 4, FLUTES * 6), true);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const ang = Math.atan2(p.getZ(i), p.getX(i));
    let rad = y > 0 ? r1 : r0;
    if (k.q !== 'low') {
      // a rounded channel in each flute, a narrow flat fillet between two
      const t = ((((ang / (Math.PI * 2)) * FLUTES) % 1) + 1) % 1;
      rad *= 1 - 0.09 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.1) / 0.8)));
    }
    rad *= 1 + (vnoise(Math.cos(ang) * 3 + seed * 5, y * 4, Math.sin(ang) * 3) - 0.5) * 0.04;
    p.setXYZ(i, Math.cos(ang) * rad, y, Math.sin(ang) * rad);
  }
  g.computeVertexNormals();
  return T(g, 0, SHAFT_FOOT + h / 2, 0);
}
