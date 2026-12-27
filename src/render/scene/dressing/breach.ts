import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { stoneMaterial } from '../../materials';
import { lumpy } from '../../models/nature';
import { rockMaterial } from '../environ';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { indexToWorld } from '../tiles';
import { isNearFloor, kitFor, merge } from './common';

/** Gatehouse exterior: rubble bed and breached roof masonry / fallen arch ribs framing moonlit shafts. */
export function breachOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed } = ctx;
  const k = kitFor(ctx, 'breach');
  const r = rng(seed + 823);
  const stoneMat = k.mat(stoneMaterial(biome.stone));
  const darkMat = k.mat(stoneMaterial(biome.trim));
  const rockMat = k.mat(rockMaterial(biome.rock));

  const bedGeo = k.geo(new THREE.BoxGeometry(1, 0.28, 1));
  k.inst('breach-bed', bedGeo, rockMat, rockTiles.length, (o, idx) => {
    const p = indexToWorld(b, rockTiles[idx]);
    o.position.set(p.x, 0.02, p.z);
    return 0.72 + r() * 0.28;
  });

  // Fallen voussoir / rubble chunks
  const rubbleGeo = k.geo(lumpy(new THREE.BoxGeometry(0.46, 0.24, 0.36), 0.28, seed + 83));
  k.inst('breach-rubble', rubbleGeo, stoneMat, rockTiles.length, (o, idx) => {
    const i = rockTiles[idx];
    const p = indexToWorld(b, i);
    const near = isNearFloor(b, i);
    const sc = near ? 0.55 + r() * 0.3 : 0.7 + r() * 0.75;
    o.position.set(p.x + (r() - 0.5) * (near ? 0.14 : 0.4), 0.16, p.z + (r() - 0.5) * (near ? 0.14 : 0.4));
    o.rotation.set((r() - 0.5) * 0.55, r() * Math.PI, (r() - 0.5) * 0.55);
    o.scale.setScalar(sc);
    return 0.7 + r() * 0.38;
  });

  // Broken parapet piers & jutting vault ribs framing open sky breaches
  const ribSpots = rockTiles.filter((i) => !isNearFloor(b, i) && r() < (quality === 'low' ? 0.16 : 0.3));
  const ribGeo = k.geo(
    merge([
      new THREE.BoxGeometry(0.28, 1.15, 0.34).translate(0, 0.575, 0),
      new THREE.BoxGeometry(0.32, 0.2, 0.48).rotateX(0.36).translate(0, 1.12, 0.12),
    ]),
  );
  k.inst('breach-ribs', ribGeo, darkMat, ribSpots.length, (o, idx) => {
    const p = indexToWorld(b, ribSpots[idx]);
    o.position.set(p.x + (r() - 0.5) * 0.22, 0.08, p.z + (r() - 0.5) * 0.22);
    o.rotation.y = Math.floor(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.25;
    o.scale.set(0.85 + r() * 0.35, 0.7 + r() * 0.95, 0.85 + r() * 0.35);
    return 0.65 + r() * 0.35;
  }, quality === 'high');

  return { group: k.group, update: () => {}, dispose: () => k.dispose() };
}
