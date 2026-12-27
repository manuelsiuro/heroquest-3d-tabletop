import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { woodMaterial } from '../../materials';
import { lumpy } from '../../models/nature';
import { earthMaterial, rockMaterial } from '../environ';
import type { Kit } from '../instances';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { indexToWorld, tileToWorld } from '../tiles';
import { isNearFloor, kitFor, merge } from './common';

/** Mine exterior: earthen rock bed, boulders, timbered shaft frames, and metallic ore veins. */
export function mineOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed } = ctx;
  const k = kitFor(ctx, 'mine');
  const r = rng(seed + 521);
  const rockMat = k.mat(rockMaterial(biome.rock));
  const earthMat = k.mat(earthMaterial('#2d2219'));
  const timberMat = k.mat(woodMaterial('dark'));
  const ores = [
    k.mat(new THREE.MeshStandardMaterial({ color: '#8f9aa4', metalness: 0.78, roughness: 0.32 })),
    k.mat(new THREE.MeshStandardMaterial({ color: '#d4a348', metalness: 0.88, roughness: 0.24, emissive: new THREE.Color('#3b2606'), emissiveIntensity: 0.35 })),
    k.mat(new THREE.MeshStandardMaterial({ color: '#b8683a', metalness: 0.8, roughness: 0.3 })),
  ];

  const bedGeo = k.geo(new THREE.BoxGeometry(1, 0.3, 1));
  k.inst('mine-bed', bedGeo, earthMat, rockTiles.length, (o, idx) => {
    const p = indexToWorld(b, rockTiles[idx]);
    o.position.set(p.x, 0.03, p.z);
  });

  const boulderGeo = k.geo(lumpy(new THREE.IcosahedronGeometry(0.46, quality === 'low' ? 0 : 1), 0.32, seed + 47));
  k.inst('mine-boulders', boulderGeo, rockMat, rockTiles.length, (o, idx) => {
    const i = rockTiles[idx];
    const p = indexToWorld(b, i);
    const near = isNearFloor(b, i);
    const sc = near ? 0.62 + r() * 0.28 : 0.75 + r() * 0.85;
    o.position.set(p.x + (r() - 0.5) * (near ? 0.05 : 0.35), 0.14, p.z + (r() - 0.5) * (near ? 0.05 : 0.35));
    o.rotation.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4);
    o.scale.set(sc * (0.85 + r() * 0.3), sc * (0.5 + r() * 0.6), sc * (0.85 + r() * 0.3));
    return 0.72 + r() * 0.42;
  });

  // Timbered shaft frames along rock strips adjacent to corridors/rooms
  const frameSpots: Array<{ x: number; z: number; rotY: number }> = [];
  const floorAt = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;
  for (const i of rockTiles) {
    if (r() > (quality === 'low' ? 0.12 : 0.22)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    const ns = floorAt(x, y - 1) || floorAt(x, y + 1);
    const ew = floorAt(x - 1, y) || floorAt(x + 1, y);
    if (!ns && !ew) continue;
    const p = tileToWorld(b, x, y);
    frameSpots.push({ x: p.x, z: p.z, rotY: ns ? 0 : Math.PI / 2 });
  }
  const beamGeo = k.geo(
    merge([
      new THREE.BoxGeometry(0.11, 1.35, 0.11).translate(-0.36, 0.675, 0),
      new THREE.BoxGeometry(0.11, 1.35, 0.11).translate(0.36, 0.675, 0),
      new THREE.BoxGeometry(0.92, 0.12, 0.13).translate(0, 1.32, 0),
      new THREE.BoxGeometry(0.08, 0.32, 0.08).rotateZ(-0.78).translate(-0.26, 1.18, 0),
      new THREE.BoxGeometry(0.08, 0.32, 0.08).rotateZ(0.78).translate(0.26, 1.18, 0),
    ]),
  );
  k.inst('shaft-frames', beamGeo, timberMat, frameSpots.length, (o, idx) => {
    const fs = frameSpots[idx];
    o.position.set(fs.x, 0.08, fs.z);
    o.rotation.y = fs.rotY;
    return 0.72 + r() * 0.38;
  }, quality === 'high');

  if (quality !== 'low') addOreVeins(k, ctx, ores, r);

  return { group: k.group, update: () => {}, dispose: () => k.dispose() };
}

/** Faceted veins of iron, gold and copper (`ores`, in that order) jutting from the rock. */
function addOreVeins(k: Kit, { b, rockTiles }: OutsideCtx, ores: THREE.Material[], r: () => number) {
  const oreGeo = k.geo(new THREE.OctahedronGeometry(0.09, 0).scale(1.1, 0.85, 0.7));
  const veins: Array<Array<{ x: number; y: number; z: number; rx: number; ry: number; s: number }>> = [[], [], []];
  for (const i of rockTiles) {
    if (r() > 0.28) continue;
    const p = indexToWorld(b, i);
    const kind = r() < 0.2 ? 1 : r() < 0.55 ? 2 : 0;
    const count = 2 + Math.floor(r() * 3);
    for (let j = 0; j < count; j++) {
      veins[kind].push({
        x: p.x + (r() - 0.5) * 0.55,
        y: 0.26 + r() * 0.2,
        z: p.z + (r() - 0.5) * 0.55,
        rx: (r() - 0.5) * 1.1,
        ry: r() * Math.PI * 2,
        s: 0.7 + r() * 0.9,
      });
    }
  }
  const names = ['ore-iron', 'ore-gold', 'ore-copper'];
  veins.forEach((list, kind) => {
    const m = k.inst(names[kind], oreGeo, ores[kind], list.length, (o, idx) => {
      const v = list[idx];
      o.position.set(v.x, v.y, v.z);
      o.rotation.set(v.rx, v.ry, 0);
      o.scale.setScalar(v.s);
    });
    if (m && kind === 1) m.userData.noAO = true;
  });
}
