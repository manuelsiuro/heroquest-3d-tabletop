// Small atmospheric details the scene scatters on floors and walls.
//
// Floor decor is centred on the origin and sits on y = 0 (it fits well inside
// one tile). Wall decor (banner, chains, cobweb) has its origin at the wall face
// at the ATTACHMENT point and extends towards +Z and downwards; mount it at
// WALL_DECOR_MOUNT_Y[kind] above the floor.
//
// Geometry is cached per kind + variant + quality; the seed picks the variant,
// the yaw and a small scale jitter.

import * as THREE from 'three';
import type { Prop, Quality } from '../types';
import { WALL_HEIGHT } from '../types';
import { createFlames, excludeFromOverride, type FlameSet, type FlameSpec } from './flame';
import {
  addBone,
  addCandle,
  addSkull,
  box,
  cached,
  chipBlock,
  cyl,
  instance,
  lathe,
  mtx,
  rbox,
  rock,
  sphere,
  T,
  torus,
  tube,
  type Kit,
} from './kit';
import { mat } from './kitMaterials';
import { rng } from '../../lib/math';
import { drawTexture } from '../canvas';
import { modelsReducedMotion } from './motion';
import { cachedGeo, cachedMat, cachedTex, ownTex } from './kitCache';
import { buildBoneHeap, buildFallenColumn, buildMushrooms, buildRoots, buildSacks, buildSconce, buildShieldCrest, buildSkullNiche, makeRitualCircle, makeRug } from './decorMore';

let decorQuality: Quality = 'medium';
/** Geometry detail for decor built from now on. */
export function setDecorQuality(q: Quality) {
  decorQuality = q;
}


// ---------------------------------------------------------------- own materials

const bannerTime = { value: 0 };

const BANNER_COLORS: Array<[string, string]> = [
  ['#5a1418', '#d8a24a'],
  ['#25252b', '#c98a3a'],
  ['#1b2340', '#9fb8e0'],
];

function bannerTexture(v: number): THREE.Texture {
  return cachedTex(`banner:${v}`, () =>
    drawTexture(128, 256, (c) => {
      const [field, trim] = BANNER_COLORS[v];
      const r = rng(300 + v);
      c.clearRect(0, 0, 128, 256);
      // swallow-tail silhouette
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(128, 0);
      c.lineTo(128, 220);
      c.lineTo(64, 186);
      c.lineTo(0, 220);
      c.closePath();
      c.fillStyle = field;
      c.fill();
      c.save();
      c.clip();
      // weave + wear
      for (let i = 0; i < 1800; i++) {
        c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
        c.fillRect(r() * 128, r() * 256, 2, 1);
      }
      const g = c.createLinearGradient(0, 0, 0, 230);
      g.addColorStop(0, 'rgba(0,0,0,0.25)');
      g.addColorStop(0.3, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.35)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 256);
      // trim
      c.strokeStyle = trim;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(7, 0);
      c.lineTo(7, 212);
      c.lineTo(64, 180);
      c.lineTo(121, 212);
      c.lineTo(121, 0);
      c.stroke();
      c.lineWidth = 2;
      c.strokeRect(14, 14, 100, 4);
      // sigil: an ember tongue inside a broken ring, three motes above
      c.fillStyle = trim;
      c.strokeStyle = trim;
      c.lineWidth = 5;
      c.beginPath();
      c.arc(64, 104, 34, -Math.PI * 0.35, Math.PI * 1.35);
      c.stroke();
      c.beginPath();
      c.moveTo(64, 72);
      c.bezierCurveTo(84, 96, 82, 118, 64, 130);
      c.bezierCurveTo(46, 118, 50, 100, 60, 92);
      c.bezierCurveTo(58, 104, 66, 110, 68, 100);
      c.bezierCurveTo(70, 90, 64, 80, 64, 72);
      c.fill();
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.arc(64 + i * 14, 52 - Math.abs(i) * -4, 3.5, 0, Math.PI * 2);
        c.fill();
      }
      // frayed holes
      c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.arc(r() * 128, 150 + r() * 70, 2 + r() * 4, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }, { anisotropy: 4 })
  );
}

function bannerMaterial(v: number): THREE.MeshStandardMaterial {
  return cachedMat(`banner:${v}`, () => {
    const m = new THREE.MeshStandardMaterial({
      map: bannerTexture(v),
      roughness: 0.92,
      metalness: 0,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uBannerTime = bannerTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uBannerTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
  {
    float pin = clamp(-position.y / 0.7, 0.0, 1.0);
    vec4 wo = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float ph = wo.x * 1.7 + wo.z * 2.3;
    float t = uBannerTime;
    float w = sin(t * 1.6 + ph + position.y * 5.0) * 0.03 + sin(t * 2.9 + ph * 1.3 + position.x * 9.0) * 0.01;
    transformed.z += pin * pin * w + pin * 0.015;
    transformed.x += pin * pin * sin(t * 1.1 + ph) * 0.012;
  }`
        );
    };
    m.customProgramCacheKey = () => 'ashen-banner';
    return m;
  });
}

function webTexture(): THREE.Texture {
  return ownTex('cobweb', 256, (c) => {
    const r = rng(1234);
    c.clearRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(235,235,230,0.75)';
    c.lineWidth = 1.2;
    // radial threads from the top-left corner and sagging spirals
    const spokes = 9;
    const ang: number[] = [];
    for (let i = 0; i < spokes; i++) ang.push((i / (spokes - 1)) * (Math.PI / 2) + (r() - 0.5) * 0.08);
    for (const a of ang) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * 360, Math.sin(a) * 360);
      c.stroke();
    }
    c.lineWidth = 1;
    for (let ring = 18; ring < 250; ring += 14 + r() * 8) {
      c.beginPath();
      for (let i = 0; i < ang.length - 1; i++) {
        const a0 = ang[i];
        const a1 = ang[i + 1];
        const x0 = Math.cos(a0) * ring;
        const y0 = Math.sin(a0) * ring;
        const x1 = Math.cos(a1) * ring;
        const y1 = Math.sin(a1) * ring;
        const sag = ring * 0.08;
        const mx = (x0 + x1) / 2 - Math.cos((a0 + a1) / 2) * sag;
        const my = (y0 + y1) / 2 - Math.sin((a0 + a1) / 2) * sag;
        if (i === 0) c.moveTo(x0, y0);
        c.quadraticCurveTo(mx, my, x1, y1);
      }
      c.globalAlpha = 0.5 + r() * 0.5;
      c.stroke();
      c.globalAlpha = 1;
    }
    // a few torn tatters
    c.fillStyle = 'rgba(220,220,215,0.18)';
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.ellipse(r() * 140, r() * 140, 10 + r() * 20, 4 + r() * 8, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    // fade at the free edge
    c.globalCompositeOperation = 'destination-out';
    const g = c.createRadialGradient(0, 0, 150, 0, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

function mossTexture(v: number): THREE.Texture {
  return ownTex(`moss:${v}`, 128, (c) => {
    const r = rng(77 + v * 13);
    c.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.pow(r(), 0.7) * 46;
      const x = 64 + Math.cos(a) * d;
      const y = 64 + Math.sin(a) * d * 0.8;
      const rad = 5 + r() * 12 * (1 - d / 60);
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      const gr = 70 + Math.floor(r() * 50);
      g.addColorStop(0, `rgba(${40 + Math.floor(r() * 30)},${gr},${24 + Math.floor(r() * 16)},0.9)`);
      g.addColorStop(1, `rgba(30,${gr - 20},20,0)`);
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 400; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 50;
      c.fillStyle = `rgba(${120 + r() * 60},${150 + r() * 60},60,${r() * 0.4})`;
      c.fillRect(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 0.8, 1.5, 1.5);
    }
  });
}

function decalMat(key: string, map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) {
  return cachedMat(
    key,
    () =>
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        roughness: 0.9,
        metalness: 0,
        ...extra,
      })
  );
}

/** Irregular blob in the XZ plane (y = 0). */
function blob(seed: number, r: number, n: number, wobble = 0.3): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + wobble * (Math.sin(a * 2 + seed) * 0.5 + Math.sin(a * 3 + seed * 2.3) * 0.35 + Math.sin(a * 5 + seed * 0.7) * 0.15);
    const x = Math.cos(a) * r * k;
    const y = Math.sin(a) * r * k * 0.8;
    if (i === 0) sh.moveTo(x, y);
    else sh.lineTo(x, y);
  }
  const g = new THREE.ShapeGeometry(sh);
  g.rotateX(-Math.PI / 2);
  // planar UVs 0..1 over the blob's bounds
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const s = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - (bb.min.x + bb.max.x) / 2) / s + 0.5;
    uv[i * 2 + 1] = (p.getZ(i) - (bb.min.z + bb.max.z) / 2) / s + 0.5;
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// ---------------------------------------------------------------- builders

function buildBones(k: Kit, v: number) {
  const r = rng(200 + v * 17);
  const n = 3 + v;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.18;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const len = 0.12 + r() * 0.12;
    const yaw = r() * Math.PI;
    const dx = (Math.cos(yaw) * len) / 2;
    const dz = (Math.sin(yaw) * len) / 2;
    const th = 0.009 + r() * 0.005;
    addBone(k, [x - dx, th * 1.1, z - dz], [x + dx, th * 1.1 + (r() - 0.5) * 0.02, z + dz], th);
  }
  // ribs
  for (let i = 0; i < 2 + (v % 2) * 2; i++) {
    k.add('bone', T(torus(0.06, 0.006, 4, 10, Math.PI * 0.8), (r() - 0.5) * 0.25, 0.006, (r() - 0.5) * 0.25, Math.PI / 2, 0, r() * Math.PI * 2, 1, 0.6, 1));
  }
  if (v !== 1) addSkull(k, mtx((r() - 0.5) * 0.15, 0, (r() - 0.5) * 0.15, (r() - 0.5) * 0.4, r() * Math.PI * 2, v === 3 ? Math.PI / 2 : 0, 0.95));
}

function buildSkullPile(k: Kit, v: number) {
  const r = rng(400 + v * 7);
  const layers: Array<[number, number]> = [
    [6 + v, 0.15],
    [3 + v, 0.08],
    [1 + (v > 0 ? 1 : 0), 0.02],
  ];
  let y = 0;
  for (const [n, rad] of layers) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4;
      const d = n === 1 ? 0 : rad * (0.8 + r() * 0.3);
      addSkull(k, mtx(Math.cos(a) * d, y, Math.sin(a) * d, (r() - 0.5) * 0.5, Math.PI / 2 - a + (r() - 0.5) * 0.9, (r() - 0.5) * 0.5, 0.9 + r() * 0.2));
    }
    y += 0.07;
  }
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2;
    const yaw = r() * Math.PI;
    const c = [Math.cos(a) * 0.24, 0.012, Math.sin(a) * 0.24];
    addBone(k, [c[0] - Math.cos(yaw) * 0.08, c[1], c[2] - Math.sin(yaw) * 0.08], [c[0] + Math.cos(yaw) * 0.08, c[1] + 0.01, c[2] + Math.sin(yaw) * 0.08], 0.01);
  }
  // a candle stub on top
  return [addCandle(k, 0.01, y - 0.02, 0, 0.05, 0.014)];
}

function buildRubbleSmall(k: Kit, v: number) {
  const r = rng(600 + v * 29);
  const n = 3 + (v % 3);
  for (let i = 0; i < n; i++) {
    const w = 0.08 + r() * 0.1;
    const h = 0.05 + r() * 0.05;
    const d = 0.07 + r() * 0.08;
    const a = r() * Math.PI * 2;
    const dd = r() * 0.18;
    k.add(r() < 0.5 ? 'stone' : 'stoneWarm', T(chipBlock(k, w, h, d, i * 11 + v, 0.02), Math.cos(a) * dd, h * 0.42, Math.sin(a) * dd, (r() - 0.5) * 0.6, r() * Math.PI, (r() - 0.5) * 0.6));
  }
  for (let i = 0; i < k.seg(5, 10, 14); i++) {
    const a = r() * Math.PI * 2;
    const dd = 0.08 + r() * 0.22;
    k.add('stoneWarm', T(rock(i + v * 50, 0.012 + r() * 0.018, 0, 0.4), Math.cos(a) * dd, 0.008, Math.sin(a) * dd));
  }
  k.add('stone|#7d766b', T(rock(v + 9, 0.2, 1, 0.3), 0, -0.012, 0, 0, 0, 0, 1, 0.12, 1));
}

function buildCandles(k: Kit, v: number): FlameSpec[] {
  const r = rng(800 + v * 3);
  const flames: FlameSpec[] = [];
  k.add('wax', T(rock(v + 3, 0.12, 1, 0.25), 0, -0.002, 0, 0, 0, 0, 1, 0.1, 1));
  const n = 4 + v;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = i === 0 ? 0 : 0.04 + r() * 0.09;
    const h = i === 0 ? 0.22 : 0.05 + r() * 0.15;
    flames.push(addCandle(k, Math.cos(a) * d, 0.006, Math.sin(a) * d, h, 0.016 + r() * 0.012, r() < 0.2 ? 'waxRed' : 'wax'));
  }
  // a burnt-out stub or two
  for (let i = 0; i < 2; i++) {
    const a = r() * Math.PI * 2;
    k.add('wax', T(cyl(0.018, 0.02, 0.025, 8), Math.cos(a) * 0.16, 0.012, Math.sin(a) * 0.16));
  }
  if (v === 2) addSkull(k, mtx(0.12, 0, -0.08, 0, -0.6, 0, 1));
  return flames;
}

function buildChains(k: Kit, v: number) {
  const r = rng(1000 + v * 5);
  const link = (x: number, y: number, z: number, ang: number, twist: number) => {
    k.add('blackiron', T(torus(0.016, 0.0045, k.seg(4, 5, 6), k.seg(6, 10, 12)), x, y, z, 0, twist, ang + Math.PI / 2, 1, 1.5, 1));
  };
  const chain = (ax: number, bx: number, sag: number, z: number, n: number) => {
    // a catenary-ish droop between two wall rings at y = 0
    let prev = new THREE.Vector3(ax, 0, z);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t;
      const y = -sag * 4 * t * (1 - t);
      const p = new THREE.Vector3(x, y, z + Math.sin(t * Math.PI) * 0.02);
      const mid = prev.clone().add(p).multiplyScalar(0.5);
      const ang = Math.atan2(p.y - prev.y, p.x - prev.x);
      link(mid.x, mid.y, mid.z, ang, (i % 2) * (Math.PI / 2));
      prev = p;
    }
  };
  const hang = (x: number, len: number, z: number, cuff: boolean) => {
    const n = Math.round(len / 0.026);
    for (let i = 0; i < n; i++) link(x, -0.02 - i * 0.026, z, -Math.PI / 2, (i % 2) * (Math.PI / 2));
    if (cuff) {
      const y = -0.04 - n * 0.026;
      k.add('blackiron', T(torus(0.035, 0.009, 5, 14), x, y, z, 0, 0.4, 0, 1, 1, 1));
      k.add('blackiron', T(rbox(k, 0.025, 0.02, 0.03, 0.006), x, y + 0.035, z));
    }
  };
  const ring = (x: number) => {
    k.add('blackiron', T(rbox(k, 0.05, 0.05, 0.012, 0.005), x, 0, 0.006));
    k.add('iron', T(torus(0.022, 0.005, 4, 10), x, -0.01, 0.02, 0.4, 0, 0));
  };
  if (v === 0) {
    ring(-0.22);
    ring(0.22);
    chain(-0.22, 0.22, 0.22, 0.03, 18);
    hang(0.22, 0.35, 0.03, true);
  } else if (v === 1) {
    ring(0);
    hang(0, 0.55, 0.03, true);
    ring(0.18);
    hang(0.18, 0.25 + r() * 0.1, 0.03, false);
  } else {
    ring(-0.18);
    ring(0.18);
    hang(-0.18, 0.4, 0.03, true);
    hang(0.18, 0.42, 0.03, true);
    chain(-0.18, 0.18, 0.12, 0.035, 14);
  }
}

function buildBarrel(k: Kit, v: number) {
  const r = rng(1200 + v * 9);
  const one = (m: THREE.Matrix4, h = 0.5, rad = 0.17) => {
    k.push(m);
    const seg = k.seg(10, 14, 18);
    const pts: Array<[number, number]> = [];
    const rows = k.seg(4, 8, 10);
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      pts.push([rad + 0.035 * Math.sin(t * Math.PI), t * h]);
    }
    const g = lathe(pts, seg).toNonIndexed();
    g.computeVertexNormals();
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (seg / 4), uv.getY(i) * h * 1.2);
    k.add('woodLight', g, { uv: false });
    k.add('wood', T(cyl(rad - 0.005, rad - 0.005, 0.02, seg), 0, h - 0.012, 0), { uv: 2 });
    k.add('wood', T(cyl(rad - 0.005, rad - 0.005, 0.02, seg), 0, 0.012, 0), { uv: 2 });
    for (const t of [0.1, 0.32, 0.68, 0.9]) {
      const rr = rad + 0.035 * Math.sin(t * Math.PI) + 0.004;
      k.add('blackiron', T(cyl(rr, rr, 0.024, seg, true), 0, t * h, 0));
    }
    k.add('wood', T(cyl(0.012, 0.012, 0.02, 6), 0.06, h + 0.002, 0.02));
    k.pop();
  };
  if (v === 0) one(mtx(0, 0, 0, 0, r() * 6, 0));
  else if (v === 1) {
    one(mtx(-0.13, 0, -0.04, 0, r() * 6, 0, 0.9));
    one(mtx(0.17, 0, 0.08, 0, r() * 6, 0, 0.8));
  } else {
    // tipped over with a dark spill
    one(mtx(0, 0.185, 0.25, Math.PI / 2, 0, 0, 0.9));
    k.add('paint|#1d120b|0.15|0', T(rock(4, 0.16, 1, 0.3), 0, 0.001, 0.32, 0, 0, 0, 1.4, 0.02, 1));
  }
}

function buildCrates(k: Kit, v: number) {
  const r = rng(1400 + v * 13);
  const crate = (m: THREE.Matrix4, s: number) => {
    k.push(m);
    k.add('woodLight', T(rbox(k, s - 0.02, s - 0.02, s - 0.02, 0.006), 0, s / 2, 0), { uv: 1.6 });
    const b = 0.03;
    for (const a of [-1, 1]) {
      for (const c of [-1, 1]) {
        k.add('wood', T(box(s, b, b), 0, s / 2 + (a * (s - b)) / 2, (c * (s - b)) / 2));
        k.add('wood', T(box(b, s, b), (a * (s - b)) / 2, s / 2, (c * (s - b)) / 2), { swap: true });
        k.add('wood', T(box(b, b, s), (a * (s - b)) / 2, s / 2 + (c * (s - b)) / 2, 0));
      }
      // diagonal braces on two faces
      const dl = Math.SQRT2 * (s - 2 * b);
      k.add('wood', T(box(dl, b * 0.9, 0.012), 0, s / 2, a * (s / 2 - 0.004), 0, 0, a * (Math.PI / 4)));
      k.add('wood', T(box(0.012, b * 0.9, dl), a * (s / 2 - 0.004), s / 2, 0, -a * (Math.PI / 4), 0, 0));
    }
    k.pop();
  };
  if (v === 0) crate(mtx(0, 0, 0, 0, r() * 0.6, 0), 0.36);
  else if (v === 1) {
    crate(mtx(-0.16, 0, 0, 0, r() * 0.3, 0), 0.32);
    crate(mtx(0.18, 0, 0.04, 0, r() * 0.6, 0), 0.26);
  } else {
    crate(mtx(-0.12, 0, 0, 0, 0.1, 0), 0.34);
    crate(mtx(0.22, 0, 0.06, 0, -0.3, 0), 0.28);
    crate(mtx(-0.1, 0.34, 0.02, 0, 0.5, 0), 0.26);
  }
}

function buildAsh(k: Kit, v: number) {
  const r = rng(1600 + v * 3);
  k.add('stone|#55504a', T(rock(v + 1, 0.22, 2, 0.25), 0, -0.01, 0, 0, 0, 0, 1, 0.22, 0.85));
  k.add('stone|#3a3633', T(rock(v + 7, 0.12, 1, 0.3), 0.05, 0.015, -0.03, 0, 0, 0, 1, 0.3, 1));
  // charred logs
  for (let i = 0; i < 2 + v; i++) {
    const a = r() * Math.PI;
    k.add('coal', T(cyl(0.022, 0.026, 0.22, 7), (r() - 0.5) * 0.1, 0.035, (r() - 0.5) * 0.1, Math.PI / 2, a, 0.15));
  }
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.12;
    k.add(i % 2 ? 'ember' : 'emberDim', T(rock(i + 30, 0.012 + r() * 0.01, 0, 0.3), Math.cos(a) * d, 0.04 + r() * 0.01, Math.sin(a) * d));
  }
}

function buildUrn(k: Kit, v: number) {
  const r = rng(1800 + v * 5);
  const s = k.seg(10, 16, 22);
  const body = (m: THREE.Matrix4, clay: string, band: string) => {
    k.push(m);
    k.add(clay, lathe([[0, 0], [0.06, 0], [0.07, 0.01], [0.11, 0.08], [0.125, 0.15], [0.11, 0.22], [0.065, 0.27], [0.055, 0.3], [0.075, 0.32], [0.07, 0.33], [0.05, 0.32], [0.04, 0.28], [0, 0.28]], s));
    k.add(band, T(cyl(0.127, 0.124, 0.025, s, true), 0, 0.15, 0));
    k.add(band, T(cyl(0.104, 0.112, 0.012, s, true), 0, 0.22, 0));
    k.pop();
  };
  if (v === 0) body(mtx(0, 0, 0, 0, r() * 6, 0), 'paint|#7d4a2c|0.75|0', 'bronze');
  else if (v === 1) {
    body(mtx(-0.08, 0, 0, 0, r() * 6, 0), 'stone|#6e6a72', 'blackiron');
    body(mtx(0.14, 0, 0.06, 0, r() * 6, 0, 0.7), 'paint|#7d4a2c|0.75|0', 'bronze');
  } else {
    // broken, lying on its side, spilling ash and a few coins
    body(mtx(0, 0.11, 0, Math.PI / 2 - 0.1, 0, 0.2), 'paint|#7d4a2c|0.75|0', 'bronze');
    k.add('stone|#55504a', T(rock(3, 0.12, 1, 0.3), 0.02, -0.005, 0.32, 0, 0, 0, 1, 0.12, 1));
    for (let i = 0; i < 4; i++) {
      const g = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 6, 1, true, r() * 6, 0.7);
      k.add('paint|#7d4a2c|0.75|0', T(g, (r() - 0.5) * 0.35, 0.01, 0.15 + r() * 0.2, Math.PI / 2 + (r() - 0.5), r() * 6, 0));
    }
    for (let i = 0; i < 5; i++) k.add('gold', T(cyl(0.014, 0.014, 0.004, 8), (r() - 0.5) * 0.2, 0.003, 0.3 + r() * 0.12, (r() - 0.5) * 0.3, 0, 0));
  }
}

// ---------------------------------------------------------------- made by hand (cloth, webs, decals)

function makeBanner(inner: THREE.Group, v: number, q: Quality): (t: number) => void {
  const c = cached(`decor:banner_rig`, q, (k) => {
    const s = k.seg(6, 8, 10);
    k.add('blackiron', T(cyl(0.01, 0.01, 0.52, s), 0, 0, 0.06, 0, 0, Math.PI / 2));
    for (const sx of [-1, 1]) {
      k.add('blackiron', T(lathe([[0, 0], [0.018, 0.01], [0.012, 0.03], [0.02, 0.045], [0, 0.07]], s), sx * 0.26, 0, 0.06, 0, 0, -sx * (Math.PI / 2)));
      k.add('blackiron', tube([[sx * 0.2, 0, 0.002], [sx * 0.2, 0.01, 0.035], [sx * 0.2, 0, 0.06]], 0.006, 6, 4));
      k.add('blackiron', T(rbox(k, 0.03, 0.05, 0.01, 0.004), sx * 0.2, 0, 0.005));
    }
    // tassel cords
    k.add('rope', tube([[-0.2, 0, 0.065], [-0.24, -0.12, 0.07], [-0.25, -0.24, 0.07]], 0.004, 8, 4));
    k.add('gold', T(sphere(0.014, 8, 6), -0.25, -0.25, 0.07, 0, 0, 0, 1, 1.6, 1));
  });
  instance(c.parts, inner);
  const geo = cachedGeo(`banner_cloth:${q}`, () => {
    const g = new THREE.PlaneGeometry(0.42, 0.72, q === 'low' ? 4 : 8, q === 'low' ? 6 : 14);
    g.translate(0, -0.36 - 0.012, 0.065);
    return g;
  });
  const cloth = new THREE.Mesh(geo, bannerMaterial(v));
  cloth.castShadow = false;
  cloth.receiveShadow = true;
  inner.add(cloth);
  excludeFromOverride(cloth);
  return (t) => {
    if (!modelsReducedMotion()) bannerTime.value = t;
  };
}

function makeCobweb(inner: THREE.Group, v: number, q: Quality) {
  const geo = cachedGeo(`cobweb:${v}`, () => {
    // a sagging sheet from the wall top, sloping out and down
    const g = new THREE.PlaneGeometry(0.55, 0.5, 6, 6);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const u = (x + 0.275) / 0.55; // 0 at the wall corner side
      const t = (0.25 - y) / 0.5; // 0 at the top edge
      const out = t * 0.32 * (1 - u * 0.5);
      const sag = Math.sin(u * Math.PI) * Math.sin(t * Math.PI) * 0.06;
      p.setXYZ(i, x - (v ? -0.05 : 0.05), -t * 0.42 * (0.4 + 0.6 * (1 - u)) - sag, out + 0.005);
    }
    g.computeVertexNormals();
    return g;
  });
  const m = cachedMat(
    'cobweb',
    () =>
      new THREE.MeshStandardMaterial({
        map: webTexture(),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        roughness: 1,
        metalness: 0,
        color: '#cfccc4',
      })
  );
  const web = new THREE.Mesh(geo, m);
  if (v) web.scale.x = -1;
  inner.add(web);
  excludeFromOverride(web);
  // a couple of dangling strands
  instance(
    cached(`decor:cobweb_strands:v${v}`, q, (k) => {
      for (let i = 0; i < 3; i++) {
        const x = -0.1 + i * 0.12;
        k.add('paint|#d6d3ca|1|0', T(cyl(0.0012, 0.0012, 0.12 + i * 0.05, 3), (v ? -1 : 1) * x, -0.3 - i * 0.03, 0.2 - i * 0.04), { shadow: false });
      }
    }).parts,
    inner
  );
}

function makePuddle(inner: THREE.Group, v: number) {
  const geo = cachedGeo(`puddle:${v}`, () => {
    const g = blob(v * 3.1 + 1, 0.22 + v * 0.03, 40, 0.28);
    g.translate(0, 0.004, 0);
    return g;
  });
  const wet = cachedGeo(`puddle_wet:${v}`, () => {
    const g = blob(v * 3.1 + 1.4, 0.3 + v * 0.03, 40, 0.3);
    g.translate(0, 0.002, 0);
    return g;
  });
  const wetMat = cachedMat(
    'wet',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.35,
        roughness: 0.2,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
  );
  const w = new THREE.Mesh(wet, wetMat);
  w.receiveShadow = true;
  inner.add(w);
  const water = new THREE.Mesh(geo, mat('water'));
  water.receiveShadow = true;
  water.renderOrder = 1;
  inner.add(water);
}

function makeMoss(inner: THREE.Group, v: number, q: Quality) {
  const geo = cachedGeo(`moss:${v}`, () => {
    const g = blob(v * 2.7 + 5, 0.3, 32, 0.35);
    g.translate(0, 0.003, 0);
    return g;
  });
  const m = decalMat(`moss:${v}`, mossTexture(v));
  const d = new THREE.Mesh(geo, m);
  d.receiveShadow = true;
  inner.add(d);
  instance(
    cached(`decor:moss:v${v}`, q, (k) => {
      const rr = rng(900 + v);
      for (let i = 0; i < k.seg(3, 7, 10); i++) {
        const a = rr() * Math.PI * 2;
        const dd = rr() * 0.18;
        k.add(i % 2 ? 'paint|#3d5a26|0.95|0' : 'paint|#4f6a2a|0.95|0', T(rock(i + v * 9, 0.03 + rr() * 0.02, 1, 0.45), Math.cos(a) * dd, 0.004, Math.sin(a) * dd, 0, 0, 0, 1, 0.35, 1));
      }
    }).parts,
    inner
  );
}

// ---------------------------------------------------------------- the kinds

interface DecorDef {
  variants: number;
  /** Wall decor: height of its attachment point above the floor (floor decor has none). */
  mountY?: number;
  /** Static parts built in a Kit (cached per variant and quality); returned specs become flames. */
  build?: (k: Kit, v: number) => FlameSpec[] | void;
  /** Anything else, added to `inner`; may return a per-frame tick. */
  make?: (inner: THREE.Group, v: number, q: Quality) => ((t: number) => void) | void;
}

// Floor kinds first, then wall kinds: DECOR_FLOOR and DECOR_WALL keep this order (the scene
// picks from them with its seeded random numbers).
const CLASSIC = {
  bones: { variants: 4, build: buildBones },
  skull_pile: { variants: 3, build: buildSkullPile },
  rubble_small: { variants: 4, build: buildRubbleSmall },
  candles: { variants: 3, build: buildCandles },
  puddle: { variants: 3, make: makePuddle },
  barrel: { variants: 3, build: buildBarrel },
  crates: { variants: 3, build: buildCrates },
  moss: { variants: 3, make: makeMoss },
  ash_pile: { variants: 2, build: buildAsh },
  urn: { variants: 3, build: buildUrn },
  banner: { variants: 3, mountY: WALL_HEIGHT - 0.1, make: makeBanner },
  chains: { variants: 3, mountY: WALL_HEIGHT - 0.22, build: buildChains },
  cobweb: { variants: 2, mountY: WALL_HEIGHT - 0.02, make: makeCobweb },
} satisfies Record<string, DecorDef>;

/**
 * The Deep Vaults' own kinds (decorMore.ts): generated floors scatter them by room theme
 * (scene/delveDecor.ts); they are never in DECOR_FLOOR or DECOR_WALL, so written quests look the same.
 */
const DELVE = {
  rug: { variants: 3, make: makeRug },
  mushrooms: { variants: 3, build: buildMushrooms },
  bone_heap: { variants: 2, build: buildBoneHeap },
  fallen_column: { variants: 2, build: buildFallenColumn },
  sacks: { variants: 3, build: buildSacks },
  ritual_circle: { variants: 2, make: makeRitualCircle },
  shield_crest: { variants: 3, mountY: WALL_HEIGHT - 0.3, build: buildShieldCrest },
  sconce: { variants: 2, mountY: 0.72, build: buildSconce },
  skull_niche: { variants: 2, mountY: 0.6, build: buildSkullNiche },
  roots: { variants: 3, mountY: WALL_HEIGHT - 0.02, build: buildRoots },
} satisfies Record<string, DecorDef>;

const DECOR = { ...CLASSIC, ...DELVE };

export type DecorKind = keyof typeof DECOR;
/** Decor hung on a wall (it has a mount height). */
export type WallDecor = { [K in DecorKind]: (typeof DECOR)[K] extends { mountY: number } ? K : never }[DecorKind];
/** Decor standing on the floor. */
export type FloorDecor = Exclude<DecorKind, WallDecor>;

const KINDS = Object.keys(DECOR) as DecorKind[];
const isWall = (k: DecorKind): k is WallDecor => 'mountY' in DECOR[k];
const CLASSIC_KINDS = new Set(Object.keys(CLASSIC));
/** The written quests' floor and wall decor (the scene's usual mix). */
export const DECOR_FLOOR: FloorDecor[] = KINDS.filter((k): k is FloorDecor => !isWall(k) && CLASSIC_KINDS.has(k));
export const DECOR_WALL: WallDecor[] = KINDS.filter((k): k is WallDecor => isWall(k) && CLASSIC_KINDS.has(k));
/** Every kind, the Deep Vaults' own too (the dev page shows them all). */
export const DECOR_FLOOR_ALL: FloorDecor[] = KINDS.filter((k): k is FloorDecor => !isWall(k));
export const DECOR_WALL_ALL: WallDecor[] = KINDS.filter(isWall);

/** Height of the attachment point of each wall decor above the floor. */
export const WALL_DECOR_MOUNT_Y = Object.fromEntries(DECOR_WALL_ALL.map((k) => [k, DECOR[k].mountY])) as Record<WallDecor, number>;

// ---------------------------------------------------------------- entry

/**
 * Builds every variant of these decor kinds into the kit cache now (a big board, at load), so
 * the chunk that first holds one does not pay for it in the middle of play.
 */
export function warmDecor(kinds: Iterable<DecorKind>) {
  for (const kind of new Set(kinds)) for (let v = 0; v < DECOR[kind].variants; v++) decorParts(kind, v);
}

/** Variant v of a built decor kind, from the kit cache (null: a kind made by hand, `make`). */
function decorParts(kind: DecorKind, v: number) {
  const { build }: DecorDef = DECOR[kind];
  return build ? cached(`decor:${kind}:v${v}`, decorQuality, (k) => build(k, v)) : null;
}

export function createDecor(kind: DecorKind, seed: number): Prop {
  const def: DecorDef = DECOR[kind];
  const r = rng(seed * 2654435761 + kind.length * 97);
  const v = Math.floor(r() * def.variants);
  const root = new THREE.Group();
  root.name = `decor:${kind}`;
  const inner = new THREE.Group();
  root.add(inner);
  if (def.mountY === undefined) {
    inner.rotation.y = r() * Math.PI * 2;
    inner.scale.setScalar(0.9 + r() * 0.2);
  }
  let flames: FlameSet | undefined;
  let tick: ((t: number) => void) | undefined;
  const c = decorParts(kind, v);
  if (c) {
    instance(c.parts, inner);
    if (c.data) flames = createFlames(c.data, 'ember');
  } else {
    tick = def.make?.(inner, v, decorQuality) ?? undefined;
  }
  if (flames) inner.add(flames.object);
  const hasUpdate = !!flames || !!tick;
  return {
    root,
    update: hasUpdate
      ? (_dt: number, t: number) => {
          flames?.update(t);
          tick?.(t);
        }
      : undefined,
    dispose() {
      flames?.dispose();
      root.removeFromParent();
    },
  };
}

