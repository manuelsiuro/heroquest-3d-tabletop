import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { lumpy } from '../../models/nature';
import { rockMaterial } from '../environ';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { groundTiles, kitFor, outsideSpots, UNDER_ORDER } from './common';

/** Forge exterior: charred basalt bed, jagged slag rocks, and glowing molten magma fissures. */
export function forgeOutside(ctx: OutsideCtx): OutsideDressing {
  const { biome, quality, seed } = ctx;
  const k = kitFor(ctx, 'forge');
  const r = rng(seed + 411);
  const list = outsideSpots(ctx, quality === 'low' ? 3 : 6);
  const basalt = k.mat(rockMaterial(biome.rock, quality === 'low' ? undefined : '#b83c10'));
  const slagMat = k.mat(new THREE.MeshStandardMaterial({ color: '#1b1413', roughness: 0.92, metalness: 0.15 }));
  const magmaMat = k.mat(
    new THREE.MeshStandardMaterial({
      color: '#4a1204',
      emissive: new THREE.Color('#ff5a14'),
      emissiveIntensity: 1.5,
      roughness: 0.3,
      metalness: 0.0,
    }),
  );
  const crustRimMat = k.mat(
    new THREE.MeshStandardMaterial({
      color: '#2b1812',
      emissive: new THREE.Color('#ff9224'),
      emissiveIntensity: 0.65,
      roughness: 0.85,
    }),
  );

  // Recessed molten ground under the fissure gaps: a quad per slab, so none shines past them or through the rooms' floors
  const molten = groundTiles(k, 'magma-tiles', magmaMat, list, -0.09);
  if (molten) {
    molten.userData.noAO = true;
    molten.renderOrder = UNDER_ORDER;
  }

  // Basalt slabs with cracks/fissures carved by leaving gaps & varied sizing
  const bedGeo = k.geo(lumpy(new THREE.BoxGeometry(0.92, 0.24, 0.92), 0.1, seed + 13));
  k.inst('basalt-bed', bedGeo, basalt, list.length, (o, i) => {
    const s = list[i];
    const hasFissure = !s.near && r() < 0.26;
    o.position.set(s.x, hasFissure ? -0.06 : 0.02, s.z);
    o.rotation.set(0, hasFissure ? (r() - 0.5) * 0.22 : 0, 0);
    const sx = hasFissure ? 0.76 + r() * 0.16 : 0.98 + r() * 0.08;
    const sz = hasFissure ? 0.74 + r() * 0.17 : 0.98 + r() * 0.08;
    o.scale.set(sx, 1, sz);
    return 0.72 + r() * 0.35;
  });

  // Glowing slag fissure strips cutting across non-near basalt tiles
  const fissureSpots = list.filter((s) => !s.near && r() < (quality === 'low' ? 0.22 : 0.42));
  const stripGeo = k.geo(new THREE.BoxGeometry(0.92, 0.04, 0.14));
  const stripMesh = k.inst('magma-fissures', stripGeo, magmaMat, fissureSpots.length, (o, i) => {
    const s = fissureSpots[i];
    o.position.set(s.x + (r() - 0.5) * 0.18, 0.125, s.z + (r() - 0.5) * 0.18);
    o.rotation.set(0, r() * Math.PI, 0);
    o.scale.set(0.75 + r() * 0.7, 1, 0.55 + r() * 0.9);
  });
  if (stripMesh) stripMesh.userData.noAO = true;

  const rimGeo = k.geo(new THREE.BoxGeometry(0.98, 0.055, 0.24));
  k.inst('slag-rims', rimGeo, crustRimMat, fissureSpots.length, (o, i) => {
    const s = fissureSpots[i];
    o.position.set(s.x, 0.105, s.z);
    o.rotation.set(0, r() * Math.PI, 0);
    o.scale.set(0.8 + r() * 0.5, 1, 0.8 + r() * 0.6);
  });

  // Jagged slag boulders
  const rockGeo = k.geo(lumpy(new THREE.IcosahedronGeometry(0.38, quality === 'low' ? 0 : 1), 0.35, seed + 29));
  k.inst('slag-rocks', rockGeo, slagMat, list.length, (o, i) => {
    const s = list[i];
    const sc = s.near ? 0.5 + r() * 0.25 : 0.65 + r() * 0.85;
    o.position.set(s.x + (r() - 0.5) * (s.near ? 0.08 : 0.4), 0.14 + (s.near ? 0 : r() * 0.12), s.z + (r() - 0.5) * (s.near ? 0.08 : 0.4));
    o.rotation.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.5);
    o.scale.set(sc * (0.8 + r() * 0.4), sc * (0.6 + r() * 0.9), sc * (0.8 + r() * 0.4));
    return 0.65 + r() * 0.5;
  });

  return {
    group: k.group,
    update(time) {
      const pulse = 0.88 + 0.18 * Math.sin(time * 1.15) + 0.08 * Math.sin(time * 2.7 + 1.1);
      magmaMat.emissiveIntensity = 1.2 * pulse;
      crustRimMat.emissiveIntensity = 0.58 * pulse;
    },
    dispose: () => k.dispose(),
  };
}
