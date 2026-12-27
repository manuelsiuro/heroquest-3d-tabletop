import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { stoneMaterial } from '../../materials';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { indexToWorld } from '../tiles';
import { groundPlane, groundTiles, isNearFloor, kitFor, merge, outsideSpots, UNDER_ORDER } from './common';

/** Throne exterior: deep obsidian chasm void with towering abyssal pillars and pulsing rune bands. */
export function throneOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, area } = ctx;
  const k = kitFor(ctx, 'throne');
  const r = rng(seed + 709);
  const obsidianMat = k.mat(stoneMaterial('#211d28'));
  const ledgeMat = k.mat(stoneMaterial(biome.trim));
  const voidMat = k.mat(new THREE.MeshStandardMaterial({ color: '#07050a', roughness: 0.95, metalness: 0.1 }));
  const runeMat = k.mat(
    new THREE.MeshStandardMaterial({
      color: '#2a1638',
      emissive: new THREE.Color('#a45cff'),
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
  );

  // Abyssal chasm floor far beneath the dungeon
  if (!area) {
    const floor = k.inst('abyss-floor', k.geo(groundPlane(b, -0.35, 10, 20)), voidMat, 1, () => {});
    if (floor) floor.renderOrder = UNDER_ORDER;
  } else {
    groundTiles(k, 'abyss-tiles', voidMat, rockTiles.map((i) => indexToWorld(b, i)), -0.35);
  }

  // Dark basalt edge slabs supporting walls next to the abyss
  const nearRocks = rockTiles.filter((i) => isNearFloor(b, i));
  const ledgeGeo = k.geo(new THREE.BoxGeometry(0.98, 0.42, 0.98));
  k.inst('abyss-ledges', ledgeGeo, ledgeMat, nearRocks.length, (o, idx) => {
    const p = indexToWorld(b, nearRocks[idx]);
    o.position.set(p.x, -0.14, p.z);
    return 0.65 + r() * 0.25;
  });

  // Towering fluted abyssal pillars rising from the void (outer tiles + margin when unchunked)
  const list = outsideSpots(ctx, quality === 'low' ? 3 : 6);
  const pillarSpots = list.filter((s) => !s.near && r() < (quality === 'low' ? 0.14 : 0.22));
  const seg = quality === 'low' ? 6 : 10;
  const colGeo = k.geo(
    merge([
      new THREE.BoxGeometry(0.68, 0.36, 0.68).translate(0, 0.18, 0),
      new THREE.CylinderGeometry(0.24, 0.29, 3.6, seg, 1).translate(0, 2.16, 0),
      new THREE.CylinderGeometry(0.35, 0.25, 0.22, seg, 1).translate(0, 4.07, 0),
    ]),
  );
  const bandGeo = k.geo(new THREE.TorusGeometry(0.285, 0.028, 6, seg).rotateX(Math.PI / 2).translate(0, 1.55, 0)); // from the foot, as the pillar is, so both shrink as one
  const heights = pillarSpots.map(() => 0.45 + r() * 0.95);

  k.inst('abyssal-pillars', colGeo, obsidianMat, pillarSpots.length, (o, i) => {
    const s = pillarSpots[i];
    o.position.set(s.x, -0.35, s.z);
    o.rotation.y = r() * Math.PI;
    o.scale.set(0.85 + r() * 0.35, heights[i], 0.85 + r() * 0.35);
    return 0.58 + r() * 0.32;
  }, quality === 'high');

  const bands = k.inst('abyssal-rune-bands', bandGeo, runeMat, pillarSpots.length, (o, i) => {
    const s = pillarSpots[i];
    o.position.set(s.x, -0.35, s.z);
    o.scale.set(0.95, heights[i], 0.95);
  });
  if (bands) bands.userData.noAO = true;
  const glow = (bands?.material ?? runeMat) as THREE.MeshStandardMaterial;

  return {
    group: k.group,
    update(time) {
      glow.emissiveIntensity = 1.25 + 0.42 * Math.sin(time * 0.95);
    },
    dispose: () => k.dispose(),
  };
}
