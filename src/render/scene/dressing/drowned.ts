// The water round the streets of a drowned quarter.
import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { woodMaterial } from '../../materials';
import { wallSet, waterMaterial } from '../environ';
import type { Kit } from '../instances';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { groundPlane, groundTiles, kitFor, MARGIN, merge, outsideSpots, type Spot } from './common';

/** A drowned quarter: black water, house fronts and roofs rising out of it, piles, lantern posts, drifting wreckage. */
export function drownedOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, biome, seed, quality: q } = ctx;
  const k = kitFor(ctx, 'drowned');
  const list = outsideSpots(ctx, q === 'low' ? 4 : MARGIN);
  const r = rng(seed + 23);
  const water = layWater(k, ctx, list);

  const fronts: Spot[] = [];
  const piles: Spot[] = [];
  const lamps: Spot[] = [];
  const drift: Spot[] = [];
  for (const s of list) {
    const p = r();
    if (s.near) {
      if (p < 0.12) piles.push(s);
      else if (p < 0.2) drift.push(s);
    } else if (s.margin) {
      const ring = Math.max(Math.abs(s.x) - b.w / 2, Math.abs(s.z) - b.h / 2);
      if (ring > 1.5 && p < 0.34) fronts.push(s);
      else if (p < 0.42) piles.push(s);
      else if (p < 0.5) drift.push(s);
      else if (p < 0.56 && ring < 3) lamps.push(s);
    } else if (p < 0.25) drift.push(s);
    else if (p < 0.4) piles.push(s);
  }
  addHouses(k, ctx, fronts, r);
  // rotten piles and mooring posts
  const wood = k.mat(woodMaterial('dark'));
  const pileList = piles.flatMap((s) => Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ x: s.x + (r() - 0.5) * 0.7, z: s.z + (r() - 0.5) * 0.7, h: 0.3 + r() * 0.9, tx: (r() - 0.5) * 0.4, tz: (r() - 0.5) * 0.4 })));
  k.inst('piles', k.geo(new THREE.CylinderGeometry(0.05, 0.065, 1, 6, 1).translate(0, 0.5, 0)), wood, pileList.length, (o, i) => {
    const p = pileList[i];
    o.position.set(p.x, -0.2, p.z);
    o.rotation.set(p.tx, 0, p.tz);
    o.scale.set(1, p.h + 0.2, 1);
    return 0.6 + r() * 0.5;
  });
  // lantern posts at the water's edge, their glass lit
  const iron = k.mat(new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.5, metalness: 0.7 }));
  const postGeo = k.geo(
    merge([
      new THREE.CylinderGeometry(0.03, 0.045, 1.5, 6, 1).translate(0, 0.75, 0),
      new THREE.BoxGeometry(0.24, 0.025, 0.025).translate(0.1, 1.45, 0),
      new THREE.ConeGeometry(0.08, 0.08, 4, 1).rotateY(Math.PI / 4).translate(0.2, 1.5, 0),
    ]),
  );
  const glassMat = k.mat(new THREE.MeshStandardMaterial({ color: '#000000', emissive: new THREE.Color(biome.lantern), emissiveIntensity: 2.4 }));
  const lampGeo = k.geo(new THREE.BoxGeometry(0.1, 0.13, 0.1).translate(0.2, 1.39, 0));
  const turns = lamps.map(() => r() * Math.PI * 2);
  for (const [geo, mat, name] of [
    [postGeo, iron, 'lamp-posts'],
    [lampGeo, glassMat, 'lamp-glass'],
  ] as const)
    k.inst(name, geo, mat, lamps.length, (o, i) => {
      o.position.set(lamps[i].x, -0.06, lamps[i].z);
      o.rotation.y = turns[i];
    });
  const drifting = addWreckage(k, wood, drift, r);
  return {
    group: k.group,
    update(time) {
      water.normalMap?.offset.set(time * 0.008, time * 0.013);
      drifting(time);
    },
    dispose: () => k.dispose(),
  };
}

/** Black water everywhere beyond the streets, the mud bed under it; the water's material. */
function layWater(k: Kit, { b, area }: OutsideCtx, list: Spot[]): THREE.MeshStandardMaterial {
  const water = waterMaterial().clone();
  water.normalMap = water.normalMap!.clone();
  water.color.setHex(0x0c1e20);
  water.opacity = 0.94;
  water.roughness = 0.06;
  k.owned.push(water, water.normalMap);
  const wm = k.mat(water);
  if (area) {
    const tiles = groundTiles(k, 'deep-water-tiles', wm, list, -0.06);
    if (tiles) tiles.userData.noAO = true;
    return wm;
  }
  const sea = new THREE.Mesh(k.geo(groundPlane(b, -0.06, 3)), wm);
  sea.name = 'deep-water';
  sea.userData.noAO = true;
  k.group.add(sea);
  k.group.add(new THREE.Mesh(k.geo(groundPlane(b, -0.4, 4)), k.mat(new THREE.MeshStandardMaterial({ color: '#0a1312', roughness: 1 }))));
  return wm;
}

/** House fronts rising out of the water, with roofs. */
function addHouses(k: Kit, { biome, quality: q }: OutsideCtx, fronts: Spot[], r: () => number) {
  const houseMat = k.mat(wallSet('house', biome.stone, q === 'low' ? 128 : 256));
  const roof = new THREE.CylinderGeometry(0.6, 0.6, 1, 3, 1);
  roof.rotateZ(Math.PI / 2);
  roof.rotateX(Math.PI / 6);
  roof.scale(1, 0.7, 1);
  const slate = k.mat(new THREE.MeshStandardMaterial({ color: '#2a3132', roughness: 0.6, flatShading: true }));
  const homes = fronts.map((s) => ({ s, w: 1 + Math.floor(r() * 2), h: 1.4 + r() * 1.3, d: 0.9 + r() * 0.7, rot: Math.floor(r() * 4) * (Math.PI / 2), lean: (r() - 0.5) * 0.06 }));
  k.inst(
    'house-fronts',
    k.geo(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
    houseMat,
    homes.length,
    (o, i) => {
      const h = homes[i];
      o.position.set(h.s.x, -0.3, h.s.z);
      o.rotation.set(h.lean, h.rot, 0);
      o.scale.set(h.w, h.h, h.d);
      return 0.55 + r() * 0.35;
    },
    true,
  );
  k.inst('roofs', k.geo(roof), slate, homes.length, (o, i) => {
    const h = homes[i];
    o.position.set(h.s.x, -0.3 + h.h + 0.18 * h.d, h.s.z);
    o.rotation.set(h.lean, h.rot, 0);
    o.scale.set(h.w * 1.08, h.d * 0.6, h.d * 1.05);
    return 0.7 + r() * 0.4;
  });
}

interface Bob {
  x: number;
  z: number;
  rot: number;
  ph: number;
  sp: number;
}

/** Wreckage adrift: planks, barrels, shutters. What comes back rocks them on the water. */
function addWreckage(k: Kit, wood: THREE.Material, drift: Spot[], r: () => number): (time: number) => void {
  const shapes = [new THREE.BoxGeometry(0.5, 0.03, 0.09), new THREE.CylinderGeometry(0.13, 0.13, 0.32, 8, 1).rotateZ(Math.PI / 2), new THREE.BoxGeometry(0.3, 0.025, 0.36)].map((g) => k.geo(g));
  const groups = shapes.map(() => [] as Bob[]);
  for (const s of drift) {
    const n = 1 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) groups[r() < 0.6 ? 0 : r() < 0.5 ? 1 : 2].push({ x: s.x + (r() - 0.5) * 0.8, z: s.z + (r() - 0.5) * 0.8, rot: r() * Math.PI * 2, ph: r() * 6, sp: 0.6 + r() * 0.6 });
  }
  const bobs: Array<{ mesh: THREE.InstancedMesh; list: Bob[]; y: number }> = [];
  shapes.forEach((g, gi) => {
    const list = groups[gi];
    const y = gi === 1 ? -0.07 : -0.05;
    const m = k.inst(`drift${gi}`, g, wood, list.length, (o, i) => {
      o.position.set(list[i].x, y, list[i].z);
      o.rotation.y = list[i].rot;
      return 0.5 + r() * 0.5;
    });
    if (m) bobs.push({ mesh: m, list, y });
  });
  const o = new THREE.Object3D();
  return (time) => {
    for (const bb of bobs) {
      bb.list.forEach((d, i) => {
        o.position.set(d.x + Math.sin(time * 0.05 * d.sp + d.ph) * 0.15, bb.y + Math.sin(time * d.sp + d.ph) * 0.012, d.z);
        o.rotation.set(Math.sin(time * d.sp * 0.8 + d.ph) * 0.06, d.rot + time * 0.02 * (d.sp - 0.9), Math.cos(time * d.sp + d.ph) * 0.05);
        o.updateMatrix();
        bb.mesh.setMatrixAt(i, o.matrix);
      });
      bb.mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
