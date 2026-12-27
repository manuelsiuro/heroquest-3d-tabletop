// The rubble round a fallen hall.
import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { stoneMaterial } from '../../materials';
import { lumpy } from '../../models/nature';
import { WALL_HEIGHT } from '../../types';
import { rockMaterial } from '../environ';
import type { Kit } from '../instances';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { kitFor, MARGIN, merge, outsideSpots } from './common';

/** A fallen hall: marble rubble, toppled column drums, stumps, a colonnade of giant columns all round. */
export function ruinOutside(ctx: OutsideCtx): OutsideDressing {
  const { biome, seed, quality: q } = ctx;
  const k = kitFor(ctx, 'ruin');
  const list = outsideSpots(ctx, q === 'low' ? 4 : MARGIN);
  const r = rng(seed + 37);
  const rock = k.mat(rockMaterial(biome.rock));
  // a rubble bed a little under the floor
  k.inst('rubble-bed', k.geo(new THREE.BoxGeometry(1, 0.3, 1)), rock, list.length, (o, i) => {
    o.position.set(list[i].x, -0.13, list[i].z);
  });
  const marble = k.mat(stoneMaterial('#b0aa9e'));
  const seg = q === 'low' ? 8 : 14;
  const drums: Array<{ x: number; z: number; rx: number; ry: number; s: number }> = [];
  const stumps: Array<{ x: number; z: number; h: number; s: number }> = [];
  const blocks: Array<{ x: number; z: number; s: number }> = [];
  for (const s of list) {
    const p = r();
    if (s.near) {
      if (p < 0.35) blocks.push({ x: s.x + (r() - 0.5) * 0.5, z: s.z + (r() - 0.5) * 0.5, s: 0.18 + r() * 0.18 });
      else if (p < 0.5) drums.push({ x: s.x, z: s.z, rx: 0, ry: r() * Math.PI, s: 0.9 });
    } else if (p < 0.12) {
      // a toppled column: its drums in a broken line
      const a = r() * Math.PI * 2;
      const n = 3 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) drums.push({ x: s.x + Math.cos(a) * i * 0.5 + (r() - 0.5) * 0.08, z: s.z + Math.sin(a) * i * 0.5 + (r() - 0.5) * 0.08, rx: (r() - 0.5) * 0.2, ry: -a + (r() - 0.5) * 0.25, s: 1 });
    } else if (p < 0.22) stumps.push({ x: s.x, z: s.z, h: 0.3 + r() * 1.6, s: 0.9 + r() * 0.3 });
    else if (p < 0.5) blocks.push({ x: s.x + (r() - 0.5) * 0.4, z: s.z + (r() - 0.5) * 0.4, s: 0.25 + r() * 0.4 });
  }
  k.inst(
    'column-drums',
    k.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.46, seg, 1).rotateZ(Math.PI / 2)),
    marble,
    drums.length,
    (o, i) => {
      const d = drums[i];
      o.position.set(d.x, 0.17 * d.s, d.z);
      o.rotation.set(d.rx, d.ry, 0);
      o.scale.setScalar(d.s);
      return 0.6 + r() * 0.35;
    },
    true,
  );
  k.inst(
    'stumps',
    k.geo(new THREE.CylinderGeometry(0.18, 0.21, 1, seg, 1).translate(0, 0.5, 0)),
    marble,
    stumps.length,
    (o, i) => {
      const s = stumps[i];
      o.position.set(s.x, 0, s.z);
      o.rotation.set((r() - 0.5) * 0.08, r() * 3, (r() - 0.5) * 0.08);
      o.scale.set(s.s, s.h, s.s);
      return 0.55 + r() * 0.35;
    },
    true,
  );
  k.inst('blocks', k.geo(lumpy(new THREE.BoxGeometry(1, 0.7, 0.8), 0.18, seed)), marble, blocks.length, (o, i) => {
    const bl = blocks[i];
    o.position.set(bl.x, bl.s * 0.3, bl.z);
    o.rotation.set((r() - 0.5) * 0.5, r() * Math.PI, (r() - 0.5) * 0.5);
    o.scale.setScalar(bl.s);
    return 0.5 + r() * 0.4;
  });
  if (!ctx.area) addColonnade(k, ctx, marble, seg, r);
  return { group: k.group, update: () => {}, dispose: () => k.dispose() };
}

/** The hall went on far beyond what still stands: giant columns all round. */
function addColonnade(k: Kit, { b }: OutsideCtx, marble: THREE.Material, seg: number, r: () => number) {
  const H = WALL_HEIGHT * 3.4;
  const col = k.geo(
    merge([
      new THREE.BoxGeometry(0.75, 0.3, 0.75).translate(0, 0.15, 0),
      new THREE.CylinderGeometry(0.27, 0.3, H, seg + 2, 1).translate(0, 0.3 + H / 2, 0),
      new THREE.CylinderGeometry(0.4, 0.28, 0.22, seg + 2, 1).translate(0, 0.3 + H + 0.11, 0),
      new THREE.BoxGeometry(0.85, 0.16, 0.85).translate(0, 0.3 + H + 0.3, 0),
    ]),
  );
  const giant: Array<{ x: number; z: number; snap: number }> = [];
  const hx = b.w / 2 + 2.5;
  const hz = b.h / 2 + 2.5;
  for (let x = -hx; x <= hx + 0.01; x += 3) for (const z of [-hz, hz]) giant.push({ x, z, snap: r() });
  for (let z = -hz + 3; z < hz - 0.01; z += 3) for (const x of [-hx, hx]) giant.push({ x, z, snap: r() });
  k.inst(
    'giant-columns',
    col,
    marble,
    giant.length,
    (o, i) => {
      const g = giant[i];
      o.position.set(g.x, 0, g.z);
      // some broken off part way up
      o.scale.set(1, g.snap < 0.35 ? 0.35 + g.snap : 1, 1);
      return 0.5 + r() * 0.3;
    },
    true,
  );
}
