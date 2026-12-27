// The rock round a dungeon, and round a cave with its glowing pockets. It goes straight into the board's
// own group, with the board's scratch objects.
import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { bow } from '../cutaway';
import { rockMaterial } from '../environ';
import { Kit } from '../instances';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { indexToWorld } from '../tiles';
import { isNearFloor } from './common';

export const rockOutside = (ctx: OutsideCtx) => bouldersAndSpikes(ctx, false);
export const caveOutside = (ctx: OutsideCtx) => bouldersAndSpikes(ctx, true);

/** Rock beyond the floor: a low bed, boulders on it, a stalagmite here and there (a cave: many more, glowing pockets, and limestone rim-stones). */
function bouldersAndSpikes(ctx: OutsideCtx, cave: boolean): OutsideDressing | null {
  const { b, rockTiles, biome, quality, seed, fog, group, owned, dummy, tint } = ctx;
  const r = rng(seed + 202);
  const rs = rng(seed + 303);
  const rockMat = fog.apply(rockMaterial(biome.rock, quality === 'low' ? undefined : biome.rockGlow).clone());
  owned.push(rockMat);
  const bedGeo = new THREE.BoxGeometry(1, 0.3, 1);
  owned.push(bedGeo);
  const bed = new THREE.InstancedMesh(bedGeo, rockMat, rockTiles.length);
  const boulderGeo = boulderGeometry(quality === 'low' ? 0 : 1, seed + 17);
  owned.push(boulderGeo);
  const boulders = new THREE.InstancedMesh(boulderGeo, rockMat, rockTiles.length);
  const spikeGeo = new THREE.ConeGeometry(0.12, 0.6, 6, 2);
  spikeGeo.translate(0, 0.3, 0);
  owned.push(spikeGeo);
  const spikeTiles = quality === 'low' ? [] : rockTiles.filter(() => rs() < (cave ? 0.5 : 0.16));
  const spikeMat = fog.apply(bow(rockMaterial(biome.rock, quality === 'low' ? undefined : biome.rockGlow).clone(), ctx.cut));
  owned.push(spikeMat);
  const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, Math.max(1, spikeTiles.length));
  spikes.userData.noAO = true;
  spikes.count = spikeTiles.length;
  rockTiles.forEach((i, k) => {
    const p = indexToWorld(b, i);
    // one level bed, so no seams show between tiles
    dummy.position.set(p.x, 0.03, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bed.setMatrixAt(k, dummy.matrix);
    // boulders: small beside a wall (they must not poke through it), big and loose further out
    const near = isNearFloor(b, i);
    const kind = r();
    const s = near ? 0.7 + r() * 0.3 : kind < 0.3 ? 0.45 + r() * 0.3 : kind < 0.8 ? 0.9 + r() * 0.5 : 1.5 + r() * 0.5;
    const off = near ? 0.04 : 0.5;
    dummy.position.set(p.x + (r() - 0.5) * off, 0.15 + (near ? 0 : (r() - 0.5) * 0.1), p.z + (r() - 0.5) * off);
    dummy.rotation.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.5);
    dummy.scale.set(s * (0.8 + r() * 0.4), s * (0.4 + r() * 0.8), s * (0.8 + r() * 0.4));
    if (near) dummy.scale.set(Math.min(dummy.scale.x, 1), dummy.scale.y, Math.min(dummy.scale.z, 1));
    dummy.updateMatrix();
    boulders.setMatrixAt(k, dummy.matrix);
    const tone = 0.75 + r() * 0.45;
    boulders.setColorAt(k, tint.setRGB(tone, tone, tone * (0.96 + r() * 0.06)));
  });
  spikeTiles.forEach((i, k) => {
    const p = indexToWorld(b, i);
    dummy.position.set(p.x + (rs() - 0.5) * 0.5, 0.2, p.z + (rs() - 0.5) * 0.5);
    dummy.rotation.set((rs() - 0.5) * 0.2, rs() * 6, (rs() - 0.5) * 0.2);
    if (cave) dummy.scale.set(0.9 + rs() * 1.3, 0.9 + rs() * 2.6, 0.9 + rs() * 1.3);
    else dummy.scale.set(0.7 + rs() * 0.8, 0.6 + rs() * 1.1, 0.7 + rs() * 0.8);
    dummy.updateMatrix();
    spikes.setMatrixAt(k, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  for (const [m, name] of [
    [bed, 'rock'],
    [boulders, 'boulders'],
    [spikes, 'stalagmites'],
  ] as const) {
    m.receiveShadow = true;
    m.name = name;
    group.add(m);
  }
  if (!cave || quality === 'low') return null;
  addRimStones(ctx, rockMat, rs);
  return glowPockets(ctx);
}

/** A boulder: every corner pushed in or out, its underside cut flat. */
function boulderGeometry(detail: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, detail);
  const pos = g.attributes.position;
  const br = rng(seed);
  const bump = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    // the same push for every copy of a corner, so the facets stay closed
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!bump.has(key)) bump.set(key, 0.72 + br() * 0.4);
    const k = bump.get(key)!;
    pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.1, pos.getY(i) * k * 0.7), pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Collapsed limestone rim-stones at the foot of a cave's walls. */
function addRimStones({ b, rockTiles, group, owned, dummy }: OutsideCtx, rockMat: THREE.Material, rs: () => number) {
  const rimGeo = new THREE.BoxGeometry(0.42, 0.16, 0.28);
  owned.push(rimGeo);
  const rimTiles = rockTiles.filter((i) => isNearFloor(b, i) && rs() < 0.38);
  if (!rimTiles.length) return;
  const rims = new THREE.InstancedMesh(rimGeo, rockMat, rimTiles.length);
  rimTiles.forEach((i, k) => {
    const p = indexToWorld(b, i);
    dummy.position.set(p.x + (rs() - 0.5) * 0.24, 0.18, p.z + (rs() - 0.5) * 0.24);
    dummy.rotation.set((rs() - 0.5) * 0.3, rs() * Math.PI * 2, (rs() - 0.5) * 0.3);
    dummy.scale.set(0.8 + rs() * 0.7, 0.7 + rs() * 0.8, 0.8 + rs() * 0.6);
    dummy.updateMatrix();
    rims.setMatrixAt(k, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  rims.receiveShadow = true;
  rims.name = 'limestone-rims';
  group.add(rims);
}

/** Crystals and pale fungus glowing in the rock next to the galleries (they pulse slowly). */
function glowPockets({ b, rockTiles, seed, fog }: OutsideCtx): OutsideDressing {
  const k = new Kit(fog, false);
  k.group.name = 'cave-glow';
  const r = rng(seed + 59);
  const pockets = rockTiles.filter((i) => isNearFloor(b, i) && r() < 0.22).map((i) => indexToWorld(b, i));
  const crystalGeo = k.geo(new THREE.OctahedronGeometry(0.06, 0).scale(1, 3.4, 1).translate(0, 0.16, 0));
  const capGeo = k.geo(new THREE.SphereGeometry(0.06, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1));
  const stemGeo = k.geo(new THREE.CylinderGeometry(0.012, 0.018, 0.08, 5, 1).translate(0, -0.04, 0));
  const mats = [
    k.mat(new THREE.MeshStandardMaterial({ color: '#0a2a30', emissive: new THREE.Color('#38d0e8'), emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1 })),
    k.mat(new THREE.MeshStandardMaterial({ color: '#1a1030', emissive: new THREE.Color('#9a6aff'), emissiveIntensity: 1.4, roughness: 0.25 })),
    k.mat(new THREE.MeshStandardMaterial({ color: '#203020', emissive: new THREE.Color('#7ae08a'), emissiveIntensity: 1.1, roughness: 0.7 })),
  ];
  const crystals: Array<{ x: number; z: number; rx: number; rz: number; s: number; m: number }> = [];
  const caps: Array<{ x: number; z: number; y: number; s: number }> = [];
  for (const p of pockets) {
    if (r() < 0.65) {
      const m = r() < 0.7 ? 0 : 1;
      for (let i = 0; i < 4 + Math.floor(r() * 4); i++) crystals.push({ x: p.x + (r() - 0.5) * 0.5, z: p.z + (r() - 0.5) * 0.5, rx: (r() - 0.5) * 0.9, rz: (r() - 0.5) * 0.9, s: 0.6 + r() * 0.9, m });
    } else for (let i = 0; i < 5 + Math.floor(r() * 5); i++) caps.push({ x: p.x + (r() - 0.5) * 0.6, z: p.z + (r() - 0.5) * 0.6, y: 0.22 + r() * 0.1, s: 0.6 + r() * 1.1 });
  }
  for (const m of [0, 1]) {
    const mine = crystals.filter((c) => c.m === m);
    k.inst(`crystals${m}`, crystalGeo, mats[m], mine.length, (o, i) => {
      const c = mine[i];
      o.position.set(c.x, 0.15, c.z);
      o.rotation.set(c.rx, r() * 3, c.rz);
      o.scale.setScalar(c.s);
    });
  }
  for (const [geo, name] of [
    [capGeo, 'fungus-caps'],
    [stemGeo, 'fungus-stems'],
  ] as const)
    k.inst(name, geo, mats[2], caps.length, (o, i) => {
      const c = caps[i];
      o.position.set(c.x, c.y, c.z);
      o.scale.setScalar(c.s);
    });
  for (const o of k.group.children) o.userData.noAO = true;
  return {
    group: k.group,
    update(time) {
      mats[0].emissiveIntensity = 1.4 + 0.35 * Math.sin(time * 0.7);
      mats[1].emissiveIntensity = 1.2 + 0.3 * Math.sin(time * 0.53 + 2);
      mats[2].emissiveIntensity = 0.9 + 0.25 * Math.sin(time * 0.9 + 4);
    },
    dispose: () => k.dispose(),
  };
}
