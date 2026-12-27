import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { stoneMaterial, woodMaterial } from '../../materials';
import { lumpy } from '../../models/nature';
import { waterMaterial } from '../environ';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { indexToWorld } from '../tiles';
import { groundPlane, groundTiles, isNearFloor, kitFor } from './common';

/** Flooded exterior: stone quay embankments, recessed animated canals, mossy pilings, drifting planks. */
export function floodedOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, area } = ctx;
  const k = kitFor(ctx, 'flooded');
  const r = rng(seed + 613);
  const water = k.mat(waterMaterial().clone());
  water.color = new THREE.Color(biome.waterTint).multiplyScalar(1.35);
  water.normalMap = water.normalMap!.clone();
  k.owned.push(water.normalMap);
  const quayMat = k.mat(stoneMaterial(biome.trim));
  const woodMat = k.mat(woodMaterial('dark'));
  const mossMat = k.mat(new THREE.MeshStandardMaterial({ color: '#2b4338', roughness: 0.95 }));

  // Recessed canal water
  if (!area) {
    const plane = k.inst('canal-water', k.geo(groundPlane(b, -0.08, 6, 16)), water, 1, () => {});
    if (plane) plane.userData.noAO = true;
  } else {
    const qMesh = groundTiles(k, 'canal-water-tiles', water, rockTiles.map((i) => indexToWorld(b, i)), -0.08);
    if (qMesh) qMesh.userData.noAO = true;
  }

  const nearRocks = rockTiles.filter((i) => isNearFloor(b, i));
  const outerRocks = rockTiles.filter((i) => !isNearFloor(b, i));

  // Stone quay ledges lining walls bordering the canals
  const quayGeo = k.geo(new THREE.BoxGeometry(0.98, 0.24, 0.98));
  k.inst('canal-quays', quayGeo, quayMat, nearRocks.length, (o, idx) => {
    const p = indexToWorld(b, nearRocks[idx]);
    o.position.set(p.x, -0.02, p.z);
    return 0.68 + r() * 0.28;
  });

  // Mossy submerged stones & timber pilings rising out of the canals
  const pilingGeo = k.geo(new THREE.CylinderGeometry(0.085, 0.11, 0.95, 7, 1).translate(0, 0.15, 0));
  const pilingSpots = outerRocks.filter(() => r() < (quality === 'low' ? 0.14 : 0.26));
  k.inst('canal-pilings', pilingGeo, woodMat, pilingSpots.length, (o, idx) => {
    const p = indexToWorld(b, pilingSpots[idx]);
    o.position.set(p.x + (r() - 0.5) * 0.48, -0.1, p.z + (r() - 0.5) * 0.48);
    o.rotation.set((r() - 0.5) * 0.12, r() * Math.PI, (r() - 0.5) * 0.12);
    o.scale.set(0.85 + r() * 0.4, 0.7 + r() * 0.95, 0.85 + r() * 0.4);
    return 0.55 + r() * 0.35;
  });

  const mossCapGeo = k.geo(lumpy(new THREE.IcosahedronGeometry(0.28, 0), 0.3, seed + 71));
  const mossSpots = outerRocks.filter(() => r() < 0.24);
  k.inst('canal-moss', mossCapGeo, mossMat, mossSpots.length, (o, idx) => {
    const p = indexToWorld(b, mossSpots[idx]);
    o.position.set(p.x + (r() - 0.5) * 0.5, -0.07, p.z + (r() - 0.5) * 0.5);
    o.scale.set(0.8 + r() * 0.7, 0.25 + r() * 0.25, 0.8 + r() * 0.7);
    return 0.65 + r() * 0.4;
  });

  // Drifting broken timber planks on canal surface
  const plankSpots = outerRocks.filter(() => r() < 0.16);
  const plankData = plankSpots.map((i) => {
    const p = indexToWorld(b, i);
    return { x: p.x + (r() - 0.5) * 0.4, z: p.z + (r() - 0.5) * 0.4, ry: r() * Math.PI, ph: r() * Math.PI * 2, s: 0.7 + r() * 0.5 };
  });
  const plankGeo = k.geo(new THREE.BoxGeometry(0.55, 0.04, 0.12));
  const plankMesh = k.inst('canal-planks', plankGeo, woodMat, plankData.length, (o, idx) => {
    const pd = plankData[idx];
    o.position.set(pd.x, -0.065, pd.z);
    o.rotation.y = pd.ry;
    o.scale.setScalar(pd.s);
  });
  const d = new THREE.Object3D();

  return {
    group: k.group,
    update(time) {
      if (water.normalMap) water.normalMap.offset.set(time * 0.018, time * 0.01);
      if (plankMesh) {
        for (let i = 0; i < plankData.length; i++) {
          const pd = plankData[i];
          d.position.set(pd.x, -0.065 + Math.sin(time * 0.9 + pd.ph) * 0.012, pd.z);
          d.rotation.set(Math.sin(time * 0.6 + pd.ph) * 0.04, pd.ry + Math.sin(time * 0.3 + pd.ph) * 0.06, Math.cos(time * 0.7 + pd.ph) * 0.04);
          d.scale.setScalar(pd.s);
          d.updateMatrix();
          plankMesh.setMatrixAt(i, d.matrix);
        }
        plankMesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => k.dispose(),
  };
}
