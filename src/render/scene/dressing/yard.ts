// The ground round an open-air churchyard.
import * as THREE from 'three';
import { rng } from '../../../lib/math';
import { makeCanvas } from '../../canvas';
import { plain } from '../../geometry';
import { stoneMaterial } from '../../materials';
import { deadTree, lumpy } from '../../models/nature';
import { earthMaterial } from '../environ';
import type { Kit } from '../instances';
import type { OutsideCtx, OutsideDressing } from '../outside';
import { groundPlane, groundTiles, kitFor, MARGIN, merge, outsideSpots, type Spot, UNDER_ORDER } from './common';

/** A grave slab with a rounded head (origin at its foot, standing). */
function graveSlab(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const w = 0.15;
  s.moveTo(-w, 0);
  s.lineTo(-w, 0.36);
  s.absarc(0, 0.36, w, Math.PI, 0, true);
  s.lineTo(w, 0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, -0.04, -0.03);
  return plain(g);
}

/** A small obelisk on a stepped base. */
function obelisk(): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(0.3, 0.1, 0.3).translate(0, 0.05, 0);
  const step = new THREE.BoxGeometry(0.22, 0.08, 0.22).translate(0, 0.14, 0);
  const shaft = new THREE.CylinderGeometry(0.055, 0.085, 0.8, 4, 1).rotateY(Math.PI / 4).translate(0, 0.58, 0);
  const tip = new THREE.ConeGeometry(0.06, 0.1, 4, 1).rotateY(Math.PI / 4).translate(0, 1.03, 0);
  return merge([base, step, shaft, tip]);
}

/** A ragged bush: a few lumpy balls. */
function bush(seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const g = lumpy(new THREE.IcosahedronGeometry(0.22 + r() * 0.1, 1), 0.5, seed + i);
    g.scale(1, 0.75, 1);
    g.translate((r() - 0.5) * 0.4, 0.14 + r() * 0.12, (r() - 0.5) * 0.4);
    parts.push(g);
  }
  return merge(parts);
}

/** Far silhouettes against the sky: trees, a broken spire, roofs and a wall (white on clear). */
function skylineTexture(seed: number): THREE.CanvasTexture {
  const W = 2048;
  const H = 256;
  const [c, g] = makeCanvas(W, H);
  const r = rng(seed);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  // a low line of hedges and walls
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 16) g.lineTo(x, H - 26 - Math.sin(x * 0.01) * 6 - r() * 8);
  g.lineTo(W, H);
  g.fill();
  const br = (x0: number, y0: number, a: number, len: number, w: number, d: number) => {
    const x1 = x0 + Math.cos(a) * len;
    const y1 = y0 + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    if (d > 0) for (let k = 0; k < 2 + (r() < 0.4 ? 1 : 0); k++) br(x1, y1, a + (r() - 0.5) * 1.3, len * (0.55 + r() * 0.2), w * 0.6, d - 1);
  };
  for (let i = 0; i < 14; i++) br(r() * W, H - 20, -Math.PI / 2 + (r() - 0.5) * 0.2, (90 + r() * 110) * 0.45, 7, 4);
  // a broken spire and a roof or two
  const spire = W * (0.3 + r() * 0.2);
  g.beginPath();
  g.moveTo(spire - 26, H - 20);
  g.lineTo(spire - 26, H - 130);
  g.lineTo(spire - 8, H - 210);
  g.lineTo(spire + 4, H - 170);
  g.lineTo(spire + 10, H - 178);
  g.lineTo(spire + 26, H - 130);
  g.lineTo(spire + 26, H - 20);
  g.fill();
  for (let i = 0; i < 3; i++) {
    const x = r() * W;
    const w = 60 + r() * 80;
    g.beginPath();
    g.moveTo(x - w, H - 20);
    g.lineTo(x - w, H - 60);
    g.lineTo(x, H - 100 - r() * 20);
    g.lineTo(x + w, H - 60);
    g.lineTo(x + w, H - 20);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A churchyard at night: earth, bushes, leaning slabs, small obelisks, dead trees, a ring of far silhouettes. */
export function yardOutside(ctx: OutsideCtx): OutsideDressing {
  const { biome, seed, quality: q } = ctx;
  const earth = earthMaterial(biome.rock);
  const k = kitFor(ctx, 'yard');
  const list = outsideSpots(ctx, q === 'low' ? 4 : MARGIN);
  const r = rng(seed + 11);
  layEarth(k, ctx, list, earth);
  const slabs: Array<[Spot, number]> = [];
  const bushes: Spot[] = [];
  const trees: Spot[] = [];
  const obelisks: Spot[] = [];
  const mounds: Spot[] = [];
  for (const s of list) {
    const p = r();
    if (s.near) {
      // between the yards: low things only, so the walls and figures read
      if (p < 0.4) bushes.push(s);
      else if (p < 0.62) slabs.push([s, 1 + Math.floor(r() * 2)]);
      else if (p < 0.72) mounds.push(s);
    } else {
      if (p < (s.margin ? 0.13 : 0.08)) trees.push(s);
      else if (p < 0.19) obelisks.push(s);
      else if (p < 0.42) slabs.push([s, 1 + Math.floor(r() * 3)]);
      else if (p < 0.56) bushes.push(s);
      else if (p < 0.68) mounds.push(s);
    }
  }
  const stone = k.mat(stoneMaterial('#7a7b74'));
  const slabList: Array<{ x: number; z: number; rot: number; lean: number; side: number; s: number }> = [];
  for (const [s, n] of slabs)
    for (let i = 0; i < n; i++)
      slabList.push({ x: s.x + (r() - 0.5) * 0.6, z: s.z + (r() - 0.5) * 0.6, rot: Math.floor(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.4, lean: (r() - 0.5) * 0.5, side: (r() - 0.5) * 0.3, s: 0.75 + r() * 0.5 });
  k.inst(
    'grave-slabs',
    k.geo(graveSlab()),
    stone,
    slabList.length,
    (o, i) => {
      const sl = slabList[i];
      o.position.set(sl.x, 0, sl.z);
      o.rotation.set(sl.lean, sl.rot, sl.side);
      o.scale.setScalar(sl.s);
      return 0.6 + r() * 0.5;
    },
    true,
  );
  k.inst(
    'obelisks',
    k.geo(obelisk()),
    stone,
    obelisks.length,
    (o, i) => {
      const s = obelisks[i];
      o.position.set(s.x + (r() - 0.5) * 0.3, 0, s.z + (r() - 0.5) * 0.3);
      o.rotation.set((r() - 0.5) * 0.12, r() * Math.PI, (r() - 0.5) * 0.12);
      o.scale.setScalar(0.8 + r() * 0.5);
      return 0.55 + r() * 0.4;
    },
    true,
  );
  const leaf = k.mat(new THREE.MeshStandardMaterial({ color: '#2a3626', roughness: 1, flatShading: true }));
  k.inst('bushes', k.geo(bush(seed + 3)), leaf, bushes.length, (o, i) => {
    const s = bushes[i];
    o.position.set(s.x + (r() - 0.5) * 0.2, 0, s.z + (r() - 0.5) * 0.2);
    o.rotation.y = r() * Math.PI * 2;
    const sc = s.near ? 0.8 + r() * 0.35 : 1 + r() * 0.8;
    o.scale.set(sc, sc * (0.7 + r() * 0.5), sc);
    return 0.6 + r() * 0.6;
  });
  const soil = k.mat(new THREE.MeshStandardMaterial({ color: '#2a271f', roughness: 1 }));
  k.inst('mounds', k.geo(new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), soil, mounds.length, (o, i) => {
    const s = mounds[i];
    o.position.set(s.x + (r() - 0.5) * 0.2, -0.02, s.z + (r() - 0.5) * 0.2);
    o.rotation.y = Math.floor(r() * 2) * (Math.PI / 2) + (r() - 0.5) * 0.2;
    o.scale.set(0.6, 0.16, 1.1);
    return 0.7 + r() * 0.5;
  });
  const bark = k.mat(new THREE.MeshStandardMaterial({ color: '#2b2520', roughness: 0.95 }));
  // a few tree shapes, each drawn many times
  const kinds = q === 'low' ? 1 : 3;
  for (let t = 0; t < kinds; t++) {
    const mine = trees.filter((_, i) => i % kinds === t);
    k.inst(
      `trees${t}`,
      k.geo(deadTree(seed * 7 + t * 131)),
      bark,
      mine.length,
      (o, i) => {
        const s = mine[i];
        o.position.set(s.x + (r() - 0.5) * 0.5, 0, s.z + (r() - 0.5) * 0.5);
        o.rotation.y = r() * Math.PI * 2;
        o.scale.setScalar(1.1 + r() * 0.9);
        return 0.7 + r() * 0.4;
      },
      true,
    );
  }
  if (!ctx.area) addSkyline(k, ctx);
  return { group: k.group, update: () => {}, dispose: () => k.dispose() };
}

/** Earth under everything. */
function layEarth(k: Kit, { b, area }: OutsideCtx, list: Spot[], earth: THREE.Material) {
  if (area) {
    groundTiles(k, 'ground-tiles', k.mat(earth), list, -0.012);
    return;
  }
  const ground = new THREE.Mesh(k.geo(groundPlane(b, -0.012, 2)), k.mat(earth));
  ground.receiveShadow = true;
  ground.name = 'ground';
  ground.renderOrder = UNDER_ORDER;
  k.group.add(ground);
}

/** Far silhouettes all round, under the sky. */
function addSkyline(k: Kit, { b, seed }: OutsideCtx) {
  const R = Math.max(b.w, b.h) * 0.5 + MARGIN + 6;
  const alpha = skylineTexture(seed);
  alpha.repeat.set(3, 1);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.016, 0.03), alphaMap: alpha, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false });
  k.owned.push(ringMat, alpha);
  const ring = new THREE.Mesh(k.geo(new THREE.CylinderGeometry(R, R, 9, 64, 1, true)), ringMat);
  ring.position.y = 4.2;
  ring.name = 'skyline';
  ring.renderOrder = -5;
  ring.userData.noAO = true;
  k.group.add(ring);
}
