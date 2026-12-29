// What grows and lies in the open air: trees, tufts, ferns, boulders, as small painted meshes (vertex
// colours, one draw per kind when instanced). The boards of the vale plant them (scene/outdoors.ts)
// and so does its map (render/vale), so both show the same land.

import * as THREE from 'three';
import { mergePlain, plain } from '../geometry';
import { rng } from '../../lib/math';

type Geo = THREE.BufferGeometry;

/** Colours a geometry's vertices: `foot` at its lowest point to `color` at its top, a little uneven. */
export function paint(g: Geo, color: string, foot = color, seed = 1, uneven = 0.12): Geo {
  const n = plain(g);
  const r = rng(seed);
  const pos = n.attributes.position;
  n.computeBoundingBox();
  const { min, max } = n.boundingBox!;
  const [a, b, c] = [new THREE.Color(foot), new THREE.Color(color), new THREE.Color()];
  const out = new Float32Array(pos.count * 3);
  let k = 1;
  for (let i = 0; i < pos.count; i++) {
    // one tone a face
    if (i % 3 === 0) k = 1 + (r() - 0.5) * 2 * uneven;
    c.lerpColors(a, b, (pos.getY(i) - min.y) / Math.max(1e-4, max.y - min.y)).multiplyScalar(k);
    c.toArray(out, i * 3);
  }
  n.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return n;
}

/** Bumps every corner of a closed shape (corners shared by faces move together). */
export function lumpy(g: Geo, amount: number, seed: number): Geo {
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

/** A limb along a path (roots, ribs, tusks, bent trunks): `radius` by the share of the way along, in `sides` faces. */
export function limb(path: ReadonlyArray<readonly [number, number, number]>, radius: (t: number) => number, sides = 6, steps = path.length * 2): Geo {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)));
  const { normals, binormals } = curve.computeFrenetFrames(steps, false);
  const at = new THREE.Vector3();
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, at);
    const rad = Math.max(0.001, radius(t));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const [n, b] = [Math.cos(a) * rad, Math.sin(a) * rad];
      pos.push(at.x + normals[i].x * n + binormals[i].x * b, at.y + normals[i].y * n + binormals[i].y * b, at.z + normals[i].z * n + binormals[i].z * b);
      uv.push(k / sides, t);
      if (i && k) {
        const v = i * (sides + 1) + k;
        index.push(v, v - 1, v - sides - 2, v, v - sides - 2, v - sides - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const BARK = '#5c4632';

/** A spruce about 2 tall: ragged skirts of needles round a straight trunk. */
function spruce(seed: number): Geo {
  const r = rng(seed);
  const parts = [paint(new THREE.CylinderGeometry(0.035, 0.07, 0.5, 6).translate(0, 0.22, 0), BARK, '#3c2e22', seed)];
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const rad = 0.5 - t * 0.36;
    const h = 0.62 - t * 0.12;
    const sides = 9;
    const g = new THREE.ConeGeometry(rad, h, sides, 1, true);
    // the hem droops in points
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      if (pos.getY(k) > 0) continue;
      const out = k % 2 ? 1.12 : 0.76;
      pos.setXYZ(k, pos.getX(k) * out, pos.getY(k) - (k % 2 ? 0.07 : 0) + (r() - 0.5) * 0.04, pos.getZ(k) * out);
    }
    g.computeVertexNormals();
    g.rotateY(r() * Math.PI);
    g.translate((r() - 0.5) * 0.03, 0.48 + t * 1.28, (r() - 0.5) * 0.03);
    parts.push(paint(g, '#5a7a48', '#2c4630', seed + i, 0.16));
  }
  return mergePlain(parts);
}

/** A round-headed tree about 1.8 tall. */
function broad(seed: number, leaf: string, shade: string, bark: string, slim: number): Geo {
  const r = rng(seed);
  const parts = [paint(new THREE.CylinderGeometry(0.045 * slim, 0.09 * slim, 1, 7).translate(0, 0.45, 0), bark, bark, seed)];
  for (let i = 0; i < 3; i++) {
    const a = r() * Math.PI * 2;
    const g = new THREE.CylinderGeometry(0.018, 0.035 * slim, 0.5, 5).translate(0, 0.25, 0).rotateZ(0.7).rotateY(a).translate(0, 0.62, 0);
    parts.push(paint(g, bark, bark, seed + i));
  }
  const balls = slim < 1 ? 5 : 6;
  for (let i = 0; i < balls; i++) {
    const a = (i / (balls - 1)) * Math.PI * 2 + r() * 0.5;
    const top = i === 0;
    const rad = (top ? 0.36 : 0.24 + r() * 0.1) * (slim < 1 ? 0.8 : 1);
    const out = top ? 0 : 0.27 * (slim < 1 ? 0.7 : 1);
    const g = lumpy(new THREE.IcosahedronGeometry(rad, 1), 0.34, seed * 3 + i);
    g.scale(1, 0.82, 1).translate(Math.cos(a) * out, top ? 1.38 : 0.98 + r() * 0.3, Math.sin(a) * out);
    parts.push(paint(g, leaf, shade, seed + i * 7, 0.13));
  }
  return mergePlain(parts);
}

/** The same trees in far fewer faces, for where they stand small (the vale's map). */
export const PLAIN_TREES: Record<TreeKind, (seed: number) => Geo> = {
  spruce: (seed) =>
    mergePlain([
      paint(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 3, 1, true).translate(0, 0.14, 0), BARK, '#3c2e22', seed),
      ...[0, 1, 2].map((i) => paint(new THREE.ConeGeometry(0.48 - i * 0.13, 0.78, 6, 1, true).rotateY(i * 0.7).translate(0, 0.56 + i * 0.58, 0), '#5a7a48', '#2c4630', seed + i, 0.16)),
    ]),
  oak: (s) => plainBroad(s, '#86984a', '#44592e', BARK, 1),
  birch: (s) => plainBroad(s, '#b0a448', '#6f7434', '#cfc8b8', 0.7),
  bare: (seed) => {
    const limbs: Array<[number, number, number, number]> = [[0, 1.25, 0.12, 0], [0.55, 0.75, 0.75, 0.4], [0.7, 0.7, -0.8, 2.2], [0.8, 0.6, 0.6, 4.1]];
    return paint(mergePlain(limbs.map(([y, h, lean, a]) => new THREE.CylinderGeometry(0.02, y ? 0.04 : 0.075, h, 3, 1, true).translate(0, h / 2, 0).rotateZ(lean).rotateY(a).translate(0, y, 0))), '#6e6254', '#4a3e32', seed);
  },
};
function plainBroad(seed: number, leaf: string, shade: string, bark: string, slim: number): Geo {
  const parts = [paint(new THREE.CylinderGeometry(0.05 * slim, 0.09 * slim, 0.9, 3, 1, true).translate(0, 0.42, 0), bark, bark, seed)];
  for (let i = 0; i < 4; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    const out = i ? 0.25 * slim : 0;
    const g = lumpy(new THREE.IcosahedronGeometry((i ? 0.34 : 0.4) * (slim < 1 ? 0.8 : 1), 0), 0.3, seed * 3 + i);
    parts.push(paint(g.scale(1, 0.84, 1).translate(Math.cos(a) * out, i ? 1.08 + (i % 2) * 0.12 : 1.38, Math.sin(a) * out), leaf, shade, seed + i * 7, 0.13));
  }
  return mergePlain(parts);
}

/** A dead tree: a leaning trunk and a few bare, forking branches (origin at its foot). */
export function deadTree(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const g = new THREE.CylinderGeometry(rad * 0.6, rad, len, 5, 1);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
    g.translate(from.x, from.y, from.z);
    parts.push(plain(g));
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
  return mergePlain(parts);
}

export type TreeKind = 'spruce' | 'oak' | 'birch' | 'bare';
export const TREES: Record<TreeKind, (seed: number) => Geo> = {
  spruce,
  oak: (s) => broad(s, '#86984a', '#44592e', BARK, 1),
  birch: (s) => broad(s, '#b0a448', '#6f7434', '#cfc8b8', 0.7),
  bare: (s) => paint(deadTree(s), '#6e6254', '#4a3e32', s),
};

/** A tuft of grass: a few bent blades. */
export function tuft(seed: number, color: string, foot: string): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < 9; i++) {
    const h = 0.12 + r() * 0.13;
    const g = new THREE.ConeGeometry(0.014, h, 3, 1).translate(0, h / 2, 0);
    g.rotateZ((r() - 0.5) * 0.9).rotateY(r() * Math.PI * 2).translate((r() - 0.5) * 0.14, 0, (r() - 0.5) * 0.14);
    parts.push(paint(g, color, foot, seed + i));
  }
  return mergePlain(parts);
}

/** A fern: arched fronds round a middle. */
export function fern(seed: number): Geo {
  const r = rng(seed);
  const parts: Geo[] = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.PlaneGeometry(0.09, 0.32, 1, 4).translate(0, 0.16, 0);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k);
      const t = y / 0.32;
      pos.setXYZ(k, pos.getX(k) * (1.1 - t), Math.sin(t * 1.9) * 0.17, y * 0.95);
    }
    g.computeVertexNormals();
    g.rotateY((i / 7) * Math.PI * 2 + r() * 0.4);
    parts.push(paint(g, '#7c9648', '#3f5a30', seed + i));
  }
  return mergePlain(parts);
}

export const boulder = (seed: number, color: string, foot: string): Geo => paint(lumpy(new THREE.IcosahedronGeometry(0.3, 1), 0.42, seed).scale(1, 0.72, 1).translate(0, 0.12, 0), color, foot, seed, 0.1);

/** The one material all of these wear. */
export const paintedMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true, side: THREE.DoubleSide });

/** The same, shining with its own colours: `strength` says how much. */
export function shiningMaterial(strength: number): THREE.MeshStandardMaterial {
  const m = paintedMaterial();
  m.emissive.set('#ffffff');
  m.emissiveIntensity = strength;
  m.onBeforeCompile = (shader) => void (shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;'));
  m.userData.skin = 'shining';
  return m;
}
