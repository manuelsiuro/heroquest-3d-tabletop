// What stands beyond the map in the open-air and drowned settings (0.9), and the glowing
// pockets of a cave. Rock tiles inside the board (the strips between rooms) and a margin of
// ground around it are dressed: a churchyard at night (earth, bushes, leaning slabs, small
// obelisks, dead trees, a ring of far silhouettes), a drowned quarter (black water, house
// fronts and roofs rising out of it, piles, lantern posts, drifting wreckage) or a fallen hall
// (marble rubble, toppled column drums, stumps, a colonnade of giant columns all round).
// Everything is instanced and samples the fog of war (the margin borrows the board's edge).
// Plain rock and caves (a low bed, boulders, stalagmites) are here too: OUTSIDES has every kind.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { BiomeDef, Outside } from '../biomes';
import { stoneMaterial, woodMaterial } from '../materials';
import type { Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import { earthMaterial, rockMaterial, wallSet, waterMaterial } from './environ';
import { tileToWorld } from './tiles';
import type { FogOfWar } from './fog';
import { rng } from '../../lib/math';
import { mergePlain, plain } from '../geometry';
import { makeCanvas } from '../canvas';

export interface OutsideDressing {
  group: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

interface Spot {
  x: number;
  z: number;
  /** Next to a floor tile (inside the board): only low things go here. */
  near: boolean;
  /** Beyond the board's edge. */
  margin: boolean;
}

const MARGIN = 7;

class Kit {
  readonly group = new THREE.Group();
  readonly owned: Array<{ dispose(): void }> = [];
  private dummy = new THREE.Object3D();
  constructor(
    private fog: FogOfWar,
    private shadows: boolean,
  ) {}

  mat<M extends THREE.Material>(m: M): M {
    const c = this.fog.apply(m.clone() as M);
    this.owned.push(c);
    return c;
  }

  geo<G extends THREE.BufferGeometry>(g: G): G {
    this.owned.push(g);
    return g;
  }

  /** One instanced mesh; `place` fills each instance's position, rotation, scale (and returns a tone). */
  inst(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number, place: (o: THREE.Object3D, k: number) => number | void, cast = false) {
    if (n <= 0) return null;
    const m = new THREE.InstancedMesh(geo, mat, n);
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const o = this.dummy;
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      const tone = place(o, k);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
      if (typeof tone === 'number') m.setColorAt(k, c.setScalar(tone));
    }
    m.name = name;
    m.castShadow = cast && this.shadows;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  dispose() {
    for (const o of this.group.children) if (o instanceof THREE.InstancedMesh) o.dispose();
    this.owned.forEach((o) => o.dispose());
    this.group.removeFromParent();
  }
}

/** Rock tiles inside the board and a ring of ground beyond it, as world positions. */
function spots(b: Board, rockTiles: number[], margin: number): Spot[] {
  const out: Spot[] = [];
  const floorAt = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;
  for (const i of rockTiles) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (floorAt(x + dx, y + dy)) near = true;
    out.push({ x: x - (b.w - 1) / 2, z: y - (b.h - 1) / 2, near, margin: false });
  }
  for (let y = -margin; y < b.h + margin; y++)
    for (let x = -margin; x < b.w + margin; x++) {
      if (x >= 0 && y >= 0 && x < b.w && y < b.h) continue;
      out.push({ x: x - (b.w - 1) / 2, z: y - (b.h - 1) / 2, near: false, margin: true });
    }
  return out;
}

/** A plane over the board and its margin, its texture repeating every `rep` units. */
function groundPlane(b: Board, y: number, rep: number, extra = 24): THREE.BufferGeometry {
  const w = b.w + 2 * MARGIN + extra;
  const h = b.h + 2 * MARGIN + extra;
  const g = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / rep, (uv.getY(i) * h) / rep);
  return g;
}

/** Bumps every corner of a closed shape (corners shared by faces move together). */
function lumpy(g: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const pos = g.attributes.position;
  const r = rng(seed);
  const by = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!by.has(key)) by.set(key, 1 + (r() - 0.5) * amount);
    const k = by.get(key)!;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

const merge = (list: THREE.BufferGeometry[]) => mergePlain(list.map((g) => plain(g)));

// ================================================================ the churchyard

/** A dead tree: a leaning trunk and a few bare, forking branches (origin at its foot). */
function deadTree(seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const g = new THREE.CylinderGeometry(rad * 0.6, rad, len, 5, 1);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
    g.translate(from.x, from.y, from.z);
    parts.push(g);
    if (depth <= 0) return;
    const tip = from.clone().add(dir.clone().normalize().multiplyScalar(len));
    const n = depth > 1 ? 2 + Math.floor(r() * 2) : 2;
    for (let i = 0; i < n; i++) {
      const at = from.clone().lerp(tip, 0.55 + r() * 0.45);
      const d = dir
        .clone()
        .normalize()
        .add(new THREE.Vector3((r() - 0.5) * 1.6, 0.2 + r() * 0.5, (r() - 0.5) * 1.6))
        .normalize();
      limb(at, d, len * (0.45 + r() * 0.25), rad * 0.55, depth - 1);
    }
  };
  limb(new THREE.Vector3(0, -0.05, 0), new THREE.Vector3((r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25), 1.1 + r() * 0.5, 0.075, 3);
  return merge(parts);
}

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

function yard(k: Kit, b: Board, list: Spot[], seed: number, bed: THREE.Material | null, q: Quality, area?: { x0: number; y0: number; x1: number; y1: number }) {
  const r = rng(seed + 11);
  // earth under everything (chunk-safe instanced quads when built on a chunked board)
  if (bed) {
    if (!area) {
      const ground = new THREE.Mesh(k.geo(groundPlane(b, -0.012, 2)), k.mat(bed));
      ground.receiveShadow = true;
      ground.name = 'ground';
      k.group.add(ground);
    } else {
      k.inst('ground-tiles', k.geo(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2)), k.mat(bed), list.length, (o, i) => {
        o.position.set(list[i].x, -0.012, list[i].z);
      });
    }
  }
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
  // far silhouettes all round, under the sky (skip on chunked boards)
  if (!area) {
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
}

// ================================================================ the drowned quarter

function drowned(k: Kit, b: Board, list: Spot[], biome: BiomeDef, seed: number, q: Quality, area?: { x0: number; y0: number; x1: number; y1: number }): (time: number) => void {
  const r = rng(seed + 23);
  // black water everywhere beyond the streets, the mud bed under it (chunk-safe instanced quads when chunked)
  const water = waterMaterial().clone();
  water.normalMap = water.normalMap!.clone();
  water.color.setHex(0x0c1e20);
  water.opacity = 0.94;
  water.roughness = 0.06;
  k.owned.push(water, water.normalMap);
  const wm = k.mat(water);
  if (!area) {
    const sea = new THREE.Mesh(k.geo(groundPlane(b, -0.06, 3)), wm);
    sea.name = 'deep-water';
    sea.userData.noAO = true;
    k.group.add(sea);
    k.group.add(new THREE.Mesh(k.geo(groundPlane(b, -0.4, 4)), k.mat(new THREE.MeshStandardMaterial({ color: '#0a1312', roughness: 1 }))));
  } else {
    const qGeo = k.geo(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2));
    const sea = k.inst('deep-water-tiles', qGeo, wm, list.length, (o, i) => {
      o.position.set(list[i].x, -0.06, list[i].z);
    });
    if (sea) sea.userData.noAO = true;
  }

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
  // house fronts rising out of the water, with roofs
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
  // wreckage adrift: planks, barrels, shutters
  const shapes = [new THREE.BoxGeometry(0.5, 0.03, 0.09), new THREE.CylinderGeometry(0.13, 0.13, 0.32, 8, 1).rotateZ(Math.PI / 2), new THREE.BoxGeometry(0.3, 0.025, 0.36)].map((g) => k.geo(g));
  type Bob = { x: number; z: number; rot: number; ph: number; sp: number };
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
    wm.normalMap?.offset.set(time * 0.008, time * 0.013);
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

// ================================================================ the fallen hall

function fallen(k: Kit, b: Board, list: Spot[], biome: BiomeDef, seed: number, q: Quality, area?: { x0: number; y0: number; x1: number; y1: number }) {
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
  // the hall went on far beyond what still stands: a colonnade of giant columns all round (skip on chunked boards)
  if (area) return;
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

// ================================================================ the cave's glowing pockets

/** Crystals and pale fungus glowing in the rock next to the galleries (they pulse slowly). */
function caveDressing(b: Board, rockTiles: number[], seed: number, fog: FogOfWar): OutsideDressing {
  const k = new Kit(fog, false);
  k.group.name = 'cave-glow';
  const r = rng(seed + 59);
  const pockets = spots(b, rockTiles, 0).filter((s) => s.near && r() < 0.22);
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

/** Dresses the ground beyond the map of an open-air or drowned setting. */
function buildOutside(kind: 'yard' | 'drowned' | 'ruin', b: Board, rockTiles: number[], biome: BiomeDef, q: Quality, seed: number, fog: FogOfWar, bed: THREE.Material | null, area?: { x0: number; y0: number; x1: number; y1: number }): OutsideDressing {
  const k = new Kit(fog, q === 'high');
  k.group.name = `outside:${kind}`;
  const list = outsideSpots(b, rockTiles, q === 'low' ? 4 : MARGIN, area);
  let update: (time: number) => void = () => {};
  if (kind === 'yard') yard(k, b, list, seed, bed, q, area);
  else if (kind === 'drowned') update = drowned(k, b, list, biome, seed, q, area);
  else fallen(k, b, list, biome, seed, q, area);
  return { group: k.group, update, dispose: () => k.dispose() };
}

/** Rock tiles inside the board and (when not chunked) a ring of ground beyond it, as world positions. */
function outsideSpots(b: Board, rockTiles: number[], margin: number, area?: { x0: number; y0: number; x1: number; y1: number }): Spot[] {
  const out: Spot[] = [];
  const floorAt = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;
  for (const i of rockTiles) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (floorAt(x + dx, y + dy)) near = true;
    out.push({ x: x - (b.w - 1) / 2, z: y - (b.h - 1) / 2, near, margin: false });
  }
  if (!area && margin > 0) {
    for (let y = -margin; y < b.h + margin; y++)
      for (let x = -margin; x < b.w + margin; x++) {
        if (x >= 0 && y >= 0 && x < b.w && y < b.h) continue;
        out.push({ x: x - (b.w - 1) / 2, z: y - (b.h - 1) / 2, near: false, margin: true });
      }
  }
  return out;
}

/** A chunk-safe floor-adjacency test for rock tiles. */
function isNearFloor(b: Board, i: number): boolean {
  const x = i % b.w;
  const y = (i - x) / b.w;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[ny * b.w + nx] >= 0) return true;
    }
  }
  return false;
}

/** What the board hands the dressing of the ground beyond its floor. */
export interface OutsideCtx {
  b: Board;
  /** Tiles with no floor. */
  rockTiles: number[];
  biome: BiomeDef;
  quality: Quality;
  seed: number;
  fog: FogOfWar;
  /** The board's group (the rock's meshes go straight into it) and its list of things to dispose. */
  group: THREE.Group;
  owned: Array<THREE.BufferGeometry | THREE.Material>;
  /** The board's scratch object and colour, shared so the rock makes no objects of its own. */
  dummy: THREE.Object3D;
  tint: THREE.Color;
  /** Chunk bounds when built on a chunked board (inline type to avoid import cycle with board.ts). */
  area?: { x0: number; y0: number; x1: number; y1: number };
}

/** Forge exterior: charred basalt bed, jagged slag rocks, and glowing molten magma fissures. */
function forgeOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, fog, area } = ctx;
  const k = new Kit(fog, quality === 'high');
  k.group.name = 'outside:forge';
  const r = rng(seed + 411);
  const list = outsideSpots(b, rockTiles, quality === 'low' ? 3 : 6, area);
  const basalt = k.mat(rockMaterial(biome.rock, quality === 'low' ? undefined : '#b83c10'));
  const slagMat = k.mat(new THREE.MeshStandardMaterial({ color: '#1b1413', roughness: 0.92, metalness: 0.15 }));
  const magmaMat = k.mat(
    new THREE.MeshStandardMaterial({
      color: '#4a1204',
      emissive: new THREE.Color('#ff5a14'),
      emissiveIntensity: 1.9,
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

  // Recessed molten plane underneath fissure gaps (chunk-safe: instanced quads on rock tiles when chunked)
  if (!area) {
    const plane = k.inst('magma-plane', k.geo(groundPlane(b, -0.09, 8, 12)), magmaMat, 1, () => {});
    if (plane) plane.userData.noAO = true;
  } else {
    const qGeo = k.geo(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2));
    const qMesh = k.inst('magma-tiles', qGeo, magmaMat, rockTiles.length, (o, idx) => {
      const i = rockTiles[idx];
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
      o.position.set(p.x, -0.09, p.z);
    });
    if (qMesh) qMesh.userData.noAO = true;
  }

  // Basalt slabs with cracks/fissures carved by leaving gaps & varied sizing
  const bedGeo = k.geo(lumpy(new THREE.BoxGeometry(0.92, 0.24, 0.92), 0.1, seed + 13));
  k.inst('basalt-bed', bedGeo, basalt, list.length, (o, i) => {
    const s = list[i];
    const hasFissure = !s.near && r() < 0.34;
    o.position.set(s.x, hasFissure ? -0.06 : 0.02, s.z);
    o.rotation.set(0, hasFissure ? (r() - 0.5) * 0.22 : 0, 0);
    const sx = hasFissure ? 0.62 + r() * 0.22 : 0.98 + r() * 0.08;
    const sz = hasFissure ? 0.58 + r() * 0.24 : 0.98 + r() * 0.08;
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
      magmaMat.emissiveIntensity = 1.85 * pulse;
      crustRimMat.emissiveIntensity = 0.58 * pulse;
    },
    dispose: () => k.dispose(),
  };
}

/** Mine exterior: earthen rock bed, boulders, timbered shaft frames, and metallic ore veins. */
function mineOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, fog, area } = ctx;
  const k = new Kit(fog, quality === 'high');
  k.group.name = 'outside:mine';
  const r = rng(seed + 521);
  const rockMat = k.mat(rockMaterial(biome.rock));
  const earthMat = k.mat(earthMaterial('#2d2219'));
  const timberMat = k.mat(woodMaterial('dark'));
  const ironOre = k.mat(new THREE.MeshStandardMaterial({ color: '#8f9aa4', metalness: 0.78, roughness: 0.32 }));
  const goldOre = k.mat(new THREE.MeshStandardMaterial({ color: '#d4a348', metalness: 0.88, roughness: 0.24, emissive: new THREE.Color('#3b2606'), emissiveIntensity: 0.35 }));
  const copperOre = k.mat(new THREE.MeshStandardMaterial({ color: '#b8683a', metalness: 0.8, roughness: 0.3 }));

  const bedGeo = k.geo(new THREE.BoxGeometry(1, 0.3, 1));
  k.inst('mine-bed', bedGeo, earthMat, rockTiles.length, (o, idx) => {
    const i = rockTiles[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x, 0.03, p.z);
  });

  const boulderGeo = k.geo(lumpy(new THREE.IcosahedronGeometry(0.46, quality === 'low' ? 0 : 1), 0.32, seed + 47));
  k.inst('mine-boulders', boulderGeo, rockMat, rockTiles.length, (o, idx) => {
    const i = rockTiles[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    const near = isNearFloor(b, i);
    const sc = near ? 0.62 + r() * 0.28 : 0.75 + r() * 0.85;
    o.position.set(p.x + (r() - 0.5) * (near ? 0.05 : 0.35), 0.14, p.z + (r() - 0.5) * (near ? 0.05 : 0.35));
    o.rotation.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4);
    o.scale.set(sc * (0.85 + r() * 0.3), sc * (0.5 + r() * 0.6), sc * (0.85 + r() * 0.3));
    return 0.72 + r() * 0.42;
  });

  // Timbered shaft frames along rock strips adjacent to corridors/rooms
  const frameSpots: Array<{ x: number; z: number; rotY: number }> = [];
  for (const i of rockTiles) {
    if (r() > (quality === 'low' ? 0.12 : 0.22)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    const floorAt = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[ny * b.w + nx] >= 0;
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

  // Faceted metallic ore vein clusters jutting from rock tiles
  if (quality !== 'low') {
    const oreGeo = k.geo(new THREE.OctahedronGeometry(0.09, 0).scale(1.1, 0.85, 0.7));
    const veins: Array<Array<{ x: number; y: number; z: number; rx: number; ry: number; s: number }>> = [[], [], []];
    for (const i of rockTiles) {
      if (r() > 0.28) continue;
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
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
    const mats = [ironOre, goldOre, copperOre];
    const names = ['ore-iron', 'ore-gold', 'ore-copper'];
    veins.forEach((list, kind) => {
      const m = k.inst(names[kind], oreGeo, mats[kind], list.length, (o, idx) => {
        const v = list[idx];
        o.position.set(v.x, v.y, v.z);
        o.rotation.set(v.rx, v.ry, 0);
        o.scale.setScalar(v.s);
      });
      if (m && kind === 1) m.userData.noAO = true;
    });
  }

  // Suppress unused variable lint when area is passed
  void area;

  return { group: k.group, update: () => {}, dispose: () => k.dispose() };
}

/** Flooded exterior: stone quay embankments, recessed animated canals, mossy pilings, drifting planks. */
function floodedOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, fog, area } = ctx;
  const k = new Kit(fog, quality === 'high');
  k.group.name = 'outside:flooded';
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
    const qGeo = k.geo(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2));
    const qMesh = k.inst('canal-water-tiles', qGeo, water, rockTiles.length, (o, idx) => {
      const i = rockTiles[idx];
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
      o.position.set(p.x, -0.08, p.z);
    });
    if (qMesh) qMesh.userData.noAO = true;
  }

  const nearRocks = rockTiles.filter((i) => isNearFloor(b, i));
  const outerRocks = rockTiles.filter((i) => !isNearFloor(b, i));

  // Stone quay ledges lining walls bordering the canals
  const quayGeo = k.geo(new THREE.BoxGeometry(0.98, 0.24, 0.98));
  k.inst('canal-quays', quayGeo, quayMat, nearRocks.length, (o, idx) => {
    const i = nearRocks[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x, -0.02, p.z);
    return 0.68 + r() * 0.28;
  });

  // Mossy submerged stones & timber pilings rising out of the canals
  const pilingGeo = k.geo(new THREE.CylinderGeometry(0.085, 0.11, 0.95, 7, 1).translate(0, 0.15, 0));
  const pilingSpots = outerRocks.filter(() => r() < (quality === 'low' ? 0.14 : 0.26));
  k.inst('canal-pilings', pilingGeo, woodMat, pilingSpots.length, (o, idx) => {
    const i = pilingSpots[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x + (r() - 0.5) * 0.48, -0.1, p.z + (r() - 0.5) * 0.48);
    o.rotation.set((r() - 0.5) * 0.12, r() * Math.PI, (r() - 0.5) * 0.12);
    o.scale.set(0.85 + r() * 0.4, 0.7 + r() * 0.95, 0.85 + r() * 0.4);
    return 0.55 + r() * 0.35;
  });

  const mossCapGeo = k.geo(lumpy(new THREE.IcosahedronGeometry(0.28, 0), 0.3, seed + 71));
  const mossSpots = outerRocks.filter(() => r() < 0.24);
  k.inst('canal-moss', mossCapGeo, mossMat, mossSpots.length, (o, idx) => {
    const i = mossSpots[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x + (r() - 0.5) * 0.5, -0.07, p.z + (r() - 0.5) * 0.5);
    o.scale.set(0.8 + r() * 0.7, 0.25 + r() * 0.25, 0.8 + r() * 0.7);
    return 0.65 + r() * 0.4;
  });

  // Drifting broken timber planks on canal surface
  const plankSpots = outerRocks.filter(() => r() < 0.16);
  const plankData = plankSpots.map((i) => {
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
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

/** Throne exterior: deep obsidian chasm void with towering abyssal pillars and pulsing rune bands. */
function throneOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, fog, area } = ctx;
  const k = new Kit(fog, quality === 'high');
  k.group.name = 'outside:throne';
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
    k.inst('abyss-floor', k.geo(groundPlane(b, -0.35, 10, 20)), voidMat, 1, () => {});
  } else {
    const vGeo = k.geo(new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2));
    k.inst('abyss-tiles', vGeo, voidMat, rockTiles.length, (o, idx) => {
      const i = rockTiles[idx];
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
      o.position.set(p.x, -0.35, p.z);
    });
  }

  // Dark basalt edge slabs supporting walls next to the abyss
  const nearRocks = rockTiles.filter((i) => isNearFloor(b, i));
  const ledgeGeo = k.geo(new THREE.BoxGeometry(0.98, 0.42, 0.98));
  k.inst('abyss-ledges', ledgeGeo, ledgeMat, nearRocks.length, (o, idx) => {
    const i = nearRocks[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x, -0.14, p.z);
    return 0.65 + r() * 0.25;
  });

  // Towering fluted abyssal pillars rising from the void (outer tiles + margin when unchunked)
  const list = outsideSpots(b, rockTiles, quality === 'low' ? 3 : 6, area);
  const pillarSpots = list.filter((s) => !s.near && r() < (quality === 'low' ? 0.14 : 0.22));
  const seg = quality === 'low' ? 6 : 10;
  const colGeo = k.geo(
    merge([
      new THREE.BoxGeometry(0.68, 0.36, 0.68).translate(0, 0.18, 0),
      new THREE.CylinderGeometry(0.24, 0.29, 3.6, seg, 1).translate(0, 2.16, 0),
      new THREE.CylinderGeometry(0.35, 0.25, 0.22, seg, 1).translate(0, 4.07, 0),
    ]),
  );
  const bandGeo = k.geo(new THREE.TorusGeometry(0.285, 0.028, 6, seg).rotateX(Math.PI / 2));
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
    o.position.set(s.x, -0.35 + 1.55 * heights[i], s.z);
    o.scale.set(0.95, 1, 0.95);
  });
  if (bands) bands.userData.noAO = true;

  return {
    group: k.group,
    update(time) {
      runeMat.emissiveIntensity = 1.25 + 0.42 * Math.sin(time * 0.95);
    },
    dispose: () => k.dispose(),
  };
}

/** Gatehouse exterior: rubble bed and breached roof masonry / fallen arch ribs framing moonlit shafts. */
function breachOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, biome, quality, seed, fog, area } = ctx;
  const k = new Kit(fog, quality === 'high');
  k.group.name = 'outside:breach';
  const r = rng(seed + 823);
  const stoneMat = k.mat(stoneMaterial(biome.stone));
  const darkMat = k.mat(stoneMaterial(biome.trim));
  const rockMat = k.mat(rockMaterial(biome.rock));

  const bedGeo = k.geo(new THREE.BoxGeometry(1, 0.28, 1));
  k.inst('breach-bed', bedGeo, rockMat, rockTiles.length, (o, idx) => {
    const i = rockTiles[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x, 0.02, p.z);
    return 0.72 + r() * 0.28;
  });

  // Fallen voussoir / rubble chunks
  const rubbleGeo = k.geo(lumpy(new THREE.BoxGeometry(0.46, 0.24, 0.36), 0.28, seed + 83));
  k.inst('breach-rubble', rubbleGeo, stoneMat, rockTiles.length, (o, idx) => {
    const i = rockTiles[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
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
    const i = ribSpots[idx];
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
    o.position.set(p.x + (r() - 0.5) * 0.22, 0.08, p.z + (r() - 0.5) * 0.22);
    o.rotation.y = Math.floor(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.25;
    o.scale.set(0.85 + r() * 0.35, 0.7 + r() * 0.95, 0.85 + r() * 0.35);
    return 0.65 + r() * 0.35;
  }, quality === 'high');

  void area;
  return { group: k.group, update: () => {}, dispose: () => k.dispose() };
}

/** Rock beyond the floor: a low bed, boulders on it, a stalagmite here and there (a cave: many more, glowing pockets, and limestone rim-stones). */
function rockOutside(ctx: OutsideCtx, cave: boolean): OutsideDressing | null {
  const { b, rockTiles, biome, quality, seed, fog, group, owned, dummy, tint } = ctx;
  const r = rng(seed + 202);
  const rs = rng(seed + 303);
  const rockMat = fog.apply(rockMaterial(biome.rock, quality === 'low' ? undefined : biome.rockGlow).clone());
  owned.push(rockMat);
  const bedGeo = new THREE.BoxGeometry(1, 0.3, 1);
  owned.push(bedGeo);
  const bed = new THREE.InstancedMesh(bedGeo, rockMat, rockTiles.length);
  const boulderGeo = new THREE.IcosahedronGeometry(0.5, quality === 'low' ? 0 : 1);
  {
    const pos = boulderGeo.attributes.position;
    const br = rng(seed + 17);
    const bump = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      // the same push for every copy of a corner, so the facets stay closed
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      if (!bump.has(key)) bump.set(key, 0.72 + br() * 0.4);
      const k = bump.get(key)!;
      pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.1, pos.getY(i) * k * 0.7), pos.getZ(i) * k);
    }
    boulderGeo.computeVertexNormals();
  }
  owned.push(boulderGeo);
  const boulders = new THREE.InstancedMesh(boulderGeo, rockMat, rockTiles.length);
  const spikeGeo = new THREE.ConeGeometry(0.12, 0.6, 6, 2);
  spikeGeo.translate(0, 0.3, 0);
  owned.push(spikeGeo);
  const spikeTiles = quality === 'low' ? [] : rockTiles.filter(() => rs() < (cave ? 0.5 : 0.16));
  const spikes = new THREE.InstancedMesh(spikeGeo, rockMat, Math.max(1, spikeTiles.length));
  spikes.count = spikeTiles.length;
  const floorAt = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;
  rockTiles.forEach((i, k) => {
    const x = i % b.w;
    const y = Math.floor(i / b.w);
    const p = tileToWorld(b, x, y);
    // one level bed, so no seams show between tiles
    dummy.position.set(p.x, 0.03, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bed.setMatrixAt(k, dummy.matrix);
    // boulders: small beside a wall (they must not poke through it), big and loose further out
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (floorAt(x + dx, y + dy)) near = true;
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
    const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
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
  // crystal and fungus pockets glowing in the rock, plus collapsed limestone rim-stones
  if (cave && quality !== 'low') {
    const rimGeo = new THREE.BoxGeometry(0.42, 0.16, 0.28);
    owned.push(rimGeo);
    const rimTiles = rockTiles.filter((i) => isNearFloor(b, i) && rs() < 0.38);
    if (rimTiles.length) {
      const rims = new THREE.InstancedMesh(rimGeo, rockMat, rimTiles.length);
      rimTiles.forEach((i, k) => {
        const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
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
    return caveDressing(b, rockTiles, seed, fog);
  }
  return null;
}

/** How each setting dresses the ground beyond its floor: a new kind of outside fails to compile until it is here. */
export const OUTSIDES: Record<Outside, (ctx: OutsideCtx) => OutsideDressing | null> = {
  rock: (c) => rockOutside(c, false),
  cave: (c) => rockOutside(c, true),
  yard: (c) => buildOutside('yard', c.b, c.rockTiles, c.biome, c.quality, c.seed, c.fog, earthMaterial(c.biome.rock), c.area),
  drowned: (c) => buildOutside('drowned', c.b, c.rockTiles, c.biome, c.quality, c.seed, c.fog, null, c.area),
  ruin: (c) => buildOutside('ruin', c.b, c.rockTiles, c.biome, c.quality, c.seed, c.fog, null, c.area),
  forge: forgeOutside,
  mine: mineOutside,
  flooded: floodedOutside,
  throne: throneOutside,
  breach: breachOutside,
};
