// Animated title-screen backdrop: the Sealed Gate of Varnhold. A colossal
// ruined vault gate with ember runes, two faceless stone kings, braziers,
// broken pillars, a stair descending into the dark and, far below, the ash
// throne in a sullen ember glow. God-rays fall from cracks above; embers and
// ash drift; low fog crawls over the flagstones. No text is drawn here: the
// logo and menu are HTML on top. The brightest elements sit centre/right so
// the left ~40% stays calm for the menu.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { floorMaterial, metalMaterial, stoneMaterial, wallMaterial, glowMaterial } from './materials';
import { buildCompany, buildMap, MenuStage, QuestMark } from './menuStages';
import type { HeroClass } from '../engine/types';
import type { RigAnim } from './types';
import { rng } from '../lib/math';
import { byTier } from './fx/tiers';

export type { MenuStage, QuestMark };

export interface TitleSceneOptions {
  reducedMotion: boolean;
  quality: 'low' | 'medium' | 'high';
}

/** What the menu screens ask the scene to show. */
export interface MenuState {
  stage: MenuStage;
  /** The hero the company shot is on (null: the whole company). */
  hero: HeroClass | null;
  /** The quest marker the war table shot leans to (index in campaign order). */
  quest: number | null;
  /** One mark per quest, in campaign order. */
  marks: QuestMark[];
  /** Where the subject sits on screen, as a fraction from the centre (x right, y down). */
  shift: [number, number];
}

export interface TitleScene {
  dispose(): void;
  resize(): void;
  setReducedMotion(v: boolean): void;
  apply(state: MenuState): void;
  play(cls: HeroClass, anim: RigAnim): void;
}

/** World x of the gate's centre (right of frame centre, leaving the left for the menu). */
const GX = 2.2;
const ARCH_R = 2.6;
const ARCH_SPRING = 6;
const WALL_DEPTH = 2.4;
const LOOP = 40; // seconds for one dolly ping-pong
const STILL_TIME = 9; // shader time used for the reduced-motion still
const CEILING = 15.5;
/** The ash throne sits off-axis, on the camera's line of sight through the gate. */
const THRONE_X = GX + 9.5;

const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p, float period) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 i1 = i + vec2(1.0, 0.0);
  vec2 i2 = i + vec2(0.0, 1.0);
  vec2 i3 = i + vec2(1.0, 1.0);
  if (period > 0.0) {
    i.x = mod(i.x, period); i1.x = mod(i1.x, period); i2.x = mod(i2.x, period); i3.x = mod(i3.x, period);
  }
  return mix(mix(hash12(i), hash12(i1), u.x), mix(hash12(i2), hash12(i3), u.x), u.y);
}
float fbm(vec2 p, float period) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) {
    v += a * vnoise(p, period);
    p = p * 2.0 + vec2(1.7, 9.2);
    period *= 2.0;
    a *= 0.5;
  }
  return v;
}
`;

const OUTPUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

// ---------------------------------------------------------------- geometry helpers

type Geo = THREE.BufferGeometry;

/** Non-indexed, position/normal/uv only, transformed: ready for merging. */
function prep(g: Geo, m?: THREE.Matrix4): Geo {
  const n = g.index ? g.toNonIndexed() : g.clone();
  if (n !== g) g.dispose();
  for (const name of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(name)) n.deleteAttribute(name);
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n.getAttribute('position').count) * 2), 2));
  if (!n.getAttribute('normal')) n.computeVertexNormals();
  n.clearGroups();
  if (m) n.applyMatrix4(m);
  return n;
}

function merge(list: Geo[]): Geo {
  const out = mergeGeometries(list, false)!;
  list.forEach((g) => g.dispose());
  return out;
}

function mat(pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: number | [number, number, number] = 1) {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s);
}

function scaleUv(g: Geo, su: number, sv = su) {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return g;
}

/** A fluted column shaft whose top edge is broken off. */
function brokenColumn(r: number, h: number, seed: number, segs: number): Geo {
  const g = new THREE.CylinderGeometry(r * 0.94, r, h, segs, Math.max(4, Math.round(h * 1.5)), false);
  const rand = rng(seed);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const breaks = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    if (rad > 1e-4) {
      const flute = 1 - 0.05 * Math.max(0, Math.cos(a * 12));
      pos.setX(i, x * flute);
      pos.setZ(i, z * flute);
    }
    if (y > h / 2 - 1e-4) {
      // jagged break: shared per angle so the cap and the side stay welded
      const key = rad > 1e-4 ? a.toFixed(3) : 'c';
      if (!breaks.has(key)) breaks.set(key, -rand() * Math.min(1.1, h * 0.3) + (key === 'c' ? -0.25 : 0));
      pos.setY(i, y + breaks.get(key)!);
    }
  }
  g.computeVertexNormals();
  g.translate(0, h / 2, 0);
  return g;
}

function rock(seed: number): Geo {
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const rand = rng(seed);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const moved = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!moved.has(k)) {
      const f = 0.7 + rand() * 0.5;
      moved.set(k, [pos.getX(i) * f * 1.2, pos.getY(i) * f * 0.7, pos.getZ(i) * f]);
    }
    const [x, y, z] = moved.get(k)!;
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- canvases

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** 4×2 atlas of original angular runes (white on black), last cell = a vertical inscription band. */
function runeAtlas(): HTMLCanvasElement {
  const cell = 128;
  const [c, g] = makeCanvas(cell * 4, cell * 2);
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const r = rng(777);
  for (let k = 0; k < 7; k++) {
    const ox = (k % 4) * cell;
    const oy = Math.floor(k / 4) * cell;
    const P = (x: number, y: number) => [ox + x * cell, oy + y * cell] as const;
    g.save();
    g.shadowColor = '#fff';
    for (const pass of [0, 1]) {
      g.shadowBlur = pass ? 0 : 14;
      g.lineWidth = pass ? 7 : 11;
      g.globalAlpha = pass ? 1 : 0.5;
      const rr = rng(100 + k);
      g.beginPath();
      // the stave
      const sx = 0.5 + (rr() - 0.5) * 0.1;
      g.moveTo(...P(sx, 0.18));
      g.lineTo(...P(sx, 0.82));
      // two or three branches
      const n = 2 + Math.floor(rr() * 2);
      for (let b = 0; b < n; b++) {
        const y0 = 0.22 + rr() * 0.5;
        const dir = rr() > 0.5 ? 1 : -1;
        const len = 0.18 + rr() * 0.14;
        const dy = (rr() - 0.35) * 0.3;
        g.moveTo(...P(sx, y0));
        g.lineTo(...P(sx + dir * len, y0 + dy));
        if (rr() > 0.6) g.lineTo(...P(sx + dir * len, y0 + dy + 0.16));
      }
      if (rr() > 0.5) {
        g.moveTo(...P(sx + 0.13, 0.82));
        g.arc(ox + sx * cell, oy + 0.82 * cell, 0.13 * cell, 0, Math.PI, false);
      }
      g.stroke();
    }
    g.restore();
  }
  // inscription band for sword fullers: small glyph strokes stacked vertically
  const ox = 3 * cell;
  const oy = cell;
  g.save();
  g.shadowColor = '#fff';
  g.shadowBlur = 6;
  g.lineWidth = 3;
  for (let y = 6; y < cell - 6; y += 10) {
    g.beginPath();
    const w = 6 + r() * 10;
    g.moveTo(ox + cell / 2 - w / 2, oy + y);
    g.lineTo(ox + cell / 2 + w / 2, oy + y + (r() - 0.5) * 6);
    g.stroke();
  }
  g.restore();
  return c;
}

function radialCanvas(stops: Array<[number, string]>, size = 128) {
  const [c, g] = makeCanvas(size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

// ---------------------------------------------------------------- the scene

export function createTitleScene(canvas: HTMLCanvasElement, opts: TitleSceneOptions): TitleScene {
  const q = opts.quality;
  const hi = q === 'high';
  const lo = q === 'low';
  const segs = byTier(q, { low: 12, medium: 20, high: 28 });

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !hi, powerPreference: lo ? 'low-power' : 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor('#060508', 1);
  renderer.shadowMap.enabled = !lo;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#08070a', 0.022);
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 140);

  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const tex = (c: HTMLCanvasElement, srgb = true) => {
    const t = own(new THREE.CanvasTexture(c));
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };

  const timeU = { value: 0 };
  const scaleU = { value: 400 }; // point size scale, set on resize

  // ------------------------------------------------------------ materials
  const stoneArch = stoneMaterial('#7d766a');
  // a smoother, worn finish for the kings: a clone of the shared stone (textures stay shared)
  const stoneStatue = own(stoneMaterial('#6f6a61').clone());
  stoneStatue.normalScale.set(0.35, 0.35);
  stoneStatue.roughness = 0.82;
  const stoneDark = stoneMaterial('#3a3532');
  const stoneThrone = stoneMaterial('#2c2826');
  const wall = wallMaterial();
  const floor = floorMaterial('crypt');
  const iron = metalMaterial('blackiron');

  // ------------------------------------------------------------ floor
  {
    const g = scaleUv(new THREE.PlaneGeometry(80, 40), 80 / 1.6, 40 / 1.6);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, floor);
    m.position.set(GX, 0, 1.2 + 20);
    m.receiveShadow = true;
    scene.add(m);
  }

  // the cavern roof: unlit from below, so it reads as a dark lid; a few hanging teeth of rock
  {
    const g = scaleUv(new THREE.PlaneGeometry(90, 70), 12);
    g.rotateX(Math.PI / 2);
    g.translate(GX, CEILING, 0);
    const parts: Geo[] = [prep(g)];
    const rand = rng(91);
    for (let i = 0; i < (lo ? 8 : 18); i++) {
      const h = 1.5 + rand() * 4;
      const c = new THREE.ConeGeometry(0.4 + rand() * 0.9, h, 6);
      c.rotateX(Math.PI);
      parts.push(prep(c, mat([(rand() > 0.5 ? GX + 9 : GX - 30) + rand() * 21, CEILING - h / 2 + 0.1, -6 + rand() * 22], [rand() * 0.2, rand() * 3, rand() * 0.2])));
    }
    scene.add(new THREE.Mesh(merge(parts), stoneDark));
  }

  // ------------------------------------------------------------ the gate wall
  {
    const rand = rng(31);
    const shape = new THREE.Shape();
    const W = 28;
    shape.moveTo(-W, -0.5);
    shape.lineTo(W, -0.5);
    shape.lineTo(W, 9);
    for (let x = W; x >= -W; x -= 1.1 + rand() * 0.9) {
      let h = 12.5 + (rand() - 0.5) * 1.6;
      if (x > 8 && x < 12.5) h = 8.2 + rand() * 1.4; // a collapsed breach on the right
      if (x < -11 && x > -14) h = 9.4 + rand();
      if (Math.abs(x) < 4.2) h = Math.max(h, 12);
      shape.lineTo(x, h);
    }
    shape.lineTo(-W, 10);
    const hole = new THREE.Path();
    hole.moveTo(ARCH_R, -0.45);
    hole.lineTo(ARCH_R, ARCH_SPRING);
    hole.absarc(0, ARCH_SPRING, ARCH_R, 0, Math.PI, false);
    hole.lineTo(-ARCH_R, -0.45);
    hole.closePath();
    shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, { depth: WALL_DEPTH, bevelEnabled: false, curveSegments: lo ? 16 : 32 });
    scaleUv(g, 0.32);
    g.translate(GX, 0, -WALL_DEPTH / 2);
    const m = new THREE.Mesh(g, wall);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
  }

  // voussoirs, keystone, quoined jambs, threshold: one merged mesh
  const runePlanes: Geo[] = [];
  const runeCell = (k: number) => [(k % 4) / 4, Math.floor(k / 4) / 2] as const;
  /** Queue a rune decal (atlas cell k) with a transform. */
  const addRune = (k: number, w: number, h: number, m: THREE.Matrix4, phase: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const [u0, v0] = runeCell(k);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) / 4, 1 - (v0 + (1 - uv.getY(i)) / 2));
    g.applyMatrix4(m);
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(new Float32Array(uv.count).fill(phase), 1));
    runePlanes.push(g);
  };

  {
    const parts: Geo[] = [];
    const ringR = ARCH_R + 0.5;
    const N = lo ? 11 : 15;
    const front = WALL_DEPTH / 2 + 0.2;
    for (let i = 0; i < N; i++) {
      const a = Math.PI - ((i + 0.5) / N) * Math.PI;
      const key = i === (N - 1) / 2;
      const tang = (Math.PI * ringR) / N - 0.07;
      const radial = key ? 1.5 : 1.0;
      const rc = ARCH_R + radial / 2;
      const g = new RoundedBoxGeometry(tang, radial, WALL_DEPTH + 0.4, 1, 0.05);
      parts.push(prep(g, mat([GX + Math.cos(a) * rc, ARCH_SPRING + Math.sin(a) * rc, 0], [0, 0, a - Math.PI / 2])));
      const rm = mat([GX + Math.cos(a) * rc, ARCH_SPRING + Math.sin(a) * rc, front + 0.012], [0, 0, a - Math.PI / 2]);
      addRune(key ? 6 : i % 6, key ? 0.9 : 0.5, key ? 0.9 : 0.5, rm, i / N);
    }
    // jambs with alternating quoins
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j < 6; j++) {
        const w = j % 2 ? 1.0 : 1.35;
        const g = new RoundedBoxGeometry(w, 0.96, WALL_DEPTH + 0.4, 1, 0.05);
        const x = GX + side * (ARCH_R + w / 2);
        parts.push(prep(g, mat([x, j + 0.5, 0])));
        if (j % 2 === 1) addRune((j + (side > 0 ? 3 : 0)) % 6, 0.42, 0.42, mat([x, j + 0.5, front + 0.012]), 0.2 + j * 0.1 + side * 0.05);
      }
      // impost blocks where the arch springs
      parts.push(prep(new RoundedBoxGeometry(1.9, 0.4, WALL_DEPTH + 0.7, 1, 0.06), mat([GX + side * (ARCH_R + 0.75), ARCH_SPRING + 0.05, 0])));
    }
    // threshold slab
    parts.push(prep(new RoundedBoxGeometry(ARCH_R * 2 + 0.6, 0.16, WALL_DEPTH + 0.6, 1, 0.05), mat([GX, 0.04, 0])));
    const m = new THREE.Mesh(merge(parts), stoneArch);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    own(m.geometry);
  }

  // broken door leaf hanging open inwards, the other fallen onto the stair
  {
    const leaf = (len: number): Geo[] => {
      const parts: Geo[] = [];
      parts.push(prep(new THREE.BoxGeometry(2.5, len, 0.3), mat([1.25, len / 2, 0])));
      return parts;
    };
    const bands = (len: number): Geo[] => {
      const parts: Geo[] = [];
      for (let y = 0.6; y < len; y += 1.5) parts.push(prep(new THREE.BoxGeometry(2.56, 0.16, 0.36), mat([1.25, y, 0])));
      for (const y of [1.2, len - 1.2]) parts.push(prep(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8).rotateX(Math.PI / 2), mat([0.15, y, 0])));
      return parts;
    };
    const wood = stoneDark;
    const hinge = mat([GX - ARCH_R + 0.05, 0.02, -WALL_DEPTH / 2 + 0.1], [0, 1.15, 0]);
    const g1 = merge(leaf(7.4)).applyMatrix4(hinge);
    const b1 = merge(bands(7.4)).applyMatrix4(hinge);
    const fallen = mat([GX + 0.15, -0.28, -2.9], [-1.82, 0.0, 0.1]);
    const g2 = merge(leaf(5.2)).applyMatrix4(fallen);
    const b2 = merge(bands(5.2)).applyMatrix4(fallen);
    for (const [g, mtl] of [
      [merge([g1, g2]), wood],
      [merge([b1, b2]), iron],
    ] as const) {
      const m = new THREE.Mesh(g, mtl);
      m.castShadow = !lo;
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  // ------------------------------------------------------------ stair into the dark + the deep hall
  const STEPS = 22;
  const RISE = 0.19;
  const RUN = 0.78;
  const hallY = -STEPS * RISE;
  const stairEnd = -WALL_DEPTH / 2 - STEPS * RUN;
  {
    const parts: Geo[] = [];
    for (let i = 1; i <= STEPS; i++) {
      const top = -i * RISE;
      const h = top - hallY + 0.6; // solid flight down to the hall floor
      const g = new RoundedBoxGeometry(ARCH_R * 2 + 0.2, h, RUN + 0.04, 1, 0.03);
      scaleUv(g, 3, 0.6);
      parts.push(prep(g, mat([GX, top - h / 2, -WALL_DEPTH / 2 - (i - 0.5) * RUN])));
    }
    const m = new THREE.Mesh(merge(parts), stoneDark);
    m.receiveShadow = true;
    scene.add(m);
    // the hall floor far below
    const hg = scaleUv(new THREE.PlaneGeometry(50, 34), 50 / 1.6, 34 / 1.6);
    hg.rotateX(-Math.PI / 2);
    const hall = new THREE.Mesh(hg, floorMaterial('throne'));
    hall.position.set(THRONE_X - 3, hallY, stairEnd - 17 + 0.5);
    hall.receiveShadow = true;
    scene.add(hall);
  }

  // ------------------------------------------------------------ the ash throne
  const throneZ = stairEnd - 10;
  {
    const parts: Geo[] = [];
    // dais
    for (let i = 0; i < 3; i++) {
      parts.push(prep(new THREE.BoxGeometry(7 - i * 1.6, 0.45, 5.5 - i * 1.3), mat([0, 0.225 + i * 0.45, 0])));
    }
    const base = 1.35;
    // spired back
    const half: Array<[number, number]> = [
      [1.5, 0],
      [1.5, 3.4],
      [1.95, 4.6],
      [1.3, 4.2],
      [1.15, 6.2],
      [0.75, 5.1],
      [0.5, 7.4],
      [0.22, 6.3],
      [0, 8.6],
    ];
    const s = new THREE.Shape();
    s.moveTo(-half[0][0], half[0][1]);
    for (const [x, y] of half) s.lineTo(x, y);
    for (let i = half.length - 2; i >= 0; i--) s.lineTo(-half[i][0], half[i][1]);
    const back = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 });
    scaleUv(back, 0.4);
    parts.push(prep(back, mat([0, base, -0.9])));
    parts.push(prep(new THREE.BoxGeometry(2.8, 1.0, 1.9), mat([0, base + 0.5, 0.3])));
    for (const sx of [-1, 1]) {
      parts.push(prep(new THREE.BoxGeometry(0.45, 1.9, 1.9), mat([sx * 1.4, base + 0.95, 0.3])));
      parts.push(prep(new THREE.ConeGeometry(0.22, 1.1, 5), mat([sx * 1.4, base + 2.4, 1.0])));
    }
    const m = new THREE.Mesh(merge(parts), stoneThrone);
    m.position.set(THRONE_X, hallY, throneZ);
    m.rotation.y = -0.3;
    scene.add(m);
    // embers smouldering in the throne's cracks
    const cracks = new THREE.Mesh(
      prep(new THREE.PlaneGeometry(0.08, 5.5), mat([0, base + 3.4, -0.25])),
      glowMaterial('#ff5a1e', 2.2)
    );
    cracks.position.copy(m.position);
    cracks.rotation.copy(m.rotation);
    scene.add(cracks);
    own(cracks.geometry);
  }

  // deep hall columns, silhouetted against the glow
  {
    const parts: Geo[] = [];
    for (const [dx, dz] of [
      [-5.5, -3],
      [5.5, -3],
      [-6.5, -9],
      [6.5, -9],
      [-7.5, -15],
      [7.5, -15],
    ]) {
      parts.push(prep(brokenColumn(0.75, 14, 50 + dx * 3 + dz, lo ? 10 : 16), mat([THRONE_X + dx, hallY, throneZ + 8 + dz])));
    }
    scene.add(new THREE.Mesh(merge(parts), stoneDark));
  }

  // ------------------------------------------------------------ faceless kings
  const statueGeo = (() => {
    const parts: Geo[] = [];
    parts.push(prep(new RoundedBoxGeometry(2.9, 1.5, 2.7, 2, 0.08), mat([0, 0.75, 0])));
    parts.push(prep(new RoundedBoxGeometry(2.5, 0.3, 2.3, 1, 0.06), mat([0, 1.65, 0])));
    const B = 1.8;
    // robe with heavy folds
    const prof: Array<[number, number]> = [
      [1.08, 0],
      [1.12, 0.18],
      [0.98, 1.0],
      [0.84, 2.4],
      [0.74, 3.4],
      [0.82, 4.2],
      [0.98, 4.9],
      [0.92, 5.3],
      [0.5, 5.62],
      [0.26, 5.8],
    ];
    const robe = new THREE.LatheGeometry(
      prof.map(([r, y]) => new THREE.Vector2(r, y)),
      segs + 8
    );
    const rp = robe.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i);
      const y = rp.getY(i);
      const z = rp.getZ(i);
      const a = Math.atan2(z, x);
      const fold = y < 3.6 ? 1 + 0.06 * Math.sin(a * 9) * (1 - y / 3.6) : 1;
      rp.setXYZ(i, x * fold * 1.18, y, z * fold * 0.86);
    }
    robe.computeVertexNormals();
    parts.push(prep(robe, mat([0, B, 0])));
    /** A tapered cylinder from a to b (radius ra at a, rb at b). */
    const limb = (a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number) => {
      const d = new THREE.Vector3().subVectors(a, b);
      const g = new THREE.CylinderGeometry(ra, rb, d.length(), lo ? 8 : 14, 1, false);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
        new THREE.Vector3(1, 1, 1)
      );
      return prep(g, m);
    };
    // layered pauldrons and a high collar
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        parts.push(
          prep(
            new THREE.SphereGeometry(0.66 - k * 0.05, segs, segs / 2),
            mat([sx * (0.9 + k * 0.13), B + 5.2 - k * 0.27, 0.02], [0, 0, -sx * (0.3 + k * 0.14)], [1.15, 0.42, 1.02])
          )
        );
      }
    }
    parts.push(prep(new THREE.CylinderGeometry(0.46, 0.62, 0.42, segs), mat([0, B + 5.62, 0])));
    // the hood, open at the front, and the smooth faceless mask inside it
    parts.push(
      prep(
        new THREE.SphereGeometry(0.62, segs, segs, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.78),
        mat([0, B + 6.32, -0.02], [0, 0, 0], [1, 1.15, 1.05])
      )
    );
    parts.push(prep(new THREE.SphereGeometry(0.46, segs, segs), mat([0, B + 6.28, 0.06], [0.12, 0, 0], [0.84, 1.08, 0.9])));
    // crown of nine tines resting on the hood
    parts.push(prep(new THREE.CylinderGeometry(0.56, 0.53, 0.3, segs), mat([0, B + 6.98, -0.02])));
    parts.push(prep(new THREE.TorusGeometry(0.55, 0.045, 6, segs), mat([0, B + 6.85, -0.02], [Math.PI / 2, 0, 0])));
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + Math.PI / 2;
      const tall = k === 0 ? 0.72 : k % 2 ? 0.36 : 0.5;
      parts.push(prep(new THREE.ConeGeometry(0.075, tall, 5), mat([Math.cos(a) * 0.53, B + 7.13 + tall / 2, Math.sin(a) * 0.51 - 0.02])));
    }
    // the sword, point down, both gauntlets closed on the grip
    const blade = new THREE.Shape();
    blade.moveTo(0, 0);
    blade.lineTo(0.22, 0.55);
    blade.lineTo(0.18, 3.05);
    blade.lineTo(-0.18, 3.05);
    blade.lineTo(-0.22, 0.55);
    blade.closePath();
    const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    parts.push(prep(bg, mat([0, B, 1.02])));
    parts.push(prep(new RoundedBoxGeometry(1.55, 0.18, 0.24, 1, 0.05), mat([0, B + 3.12, 1.06])));
    for (const sx of [-1, 1]) parts.push(prep(new THREE.ConeGeometry(0.1, 0.3, 6), mat([sx * 0.84, B + 3.12, 1.06], [0, 0, -sx * Math.PI / 2])));
    parts.push(prep(new THREE.CylinderGeometry(0.08, 0.09, 1.0, 8), mat([0, B + 3.7, 1.06])));
    parts.push(prep(new THREE.SphereGeometry(0.17, 10, 8), mat([0, B + 4.3, 1.06], [0, 0, 0], [1, 1.2, 1])));
    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Vector3(sx * 0.95, B + 5.0, 0.05);
      const elbow = new THREE.Vector3(sx * 1.22, B + 4.15, 0.38);
      const wrist = new THREE.Vector3(sx * 0.3, B + (sx > 0 ? 3.95 : 3.6), 0.98);
      parts.push(limb(shoulder, elbow, 0.27, 0.3));
      parts.push(prep(new THREE.SphereGeometry(0.3, segs / 2, segs / 4), mat([elbow.x, elbow.y, elbow.z])));
      parts.push(limb(elbow, wrist, 0.3, 0.42)); // a wide hanging sleeve
      parts.push(prep(new RoundedBoxGeometry(0.46, 0.3, 0.4, 1, 0.08), mat([sx * 0.05, wrist.y, 1.08], [0, 0, sx * 0.1])));
    }
    // belt and a long mantle falling from the shoulders
    parts.push(prep(new THREE.TorusGeometry(0.76, 0.08, 6, segs), mat([0, B + 3.3, 0], [Math.PI / 2, 0, 0], [1.16, 0.86, 1])));
    const mantle = new THREE.CylinderGeometry(0.95, 1.3, 5.3, segs, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    parts.push(prep(mantle, mat([0, B + 2.65, -0.05], [0, 0, 0], [1.1, 1, 0.82])));
    return scaleUv(merge(parts), 3.5);
  })();
  own(statueGeo);
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(statueGeo, stoneStatue);
    m.position.set(GX + side * 6.2, 0, 2.6);
    m.rotation.y = -side * 0.16;
    m.scale.setScalar(1.25);
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    m.updateMatrix();
    // runes on the plinth and inscription down the blade
    addRune(side > 0 ? 6 : 2, 0.8, 0.8, m.matrix.clone().multiply(mat([0, 0.8, 1.36])), 0.5 + side * 0.2);
    addRune(7, 0.12, 2.3, m.matrix.clone().multiply(mat([0, 1.8 + 1.65, 1.02 + 0.12])), 0.6 + side * 0.1);
  }

  // ------------------------------------------------------------ ruins in the foreground
  {
    const parts: Geo[] = [];
    const caps: Geo[] = [];
    const cols: Array<[number, number, number, number]> = [
      [-8.6, 6.8, 7.2, 0.8],
      [13.2, 5.8, 4.2, 0.72],
      [8.8, 9.6, 1.3, 0.66],
      [-13.5, 3.2, 9.5, 0.8],
      [16.5, 3.4, 10.5, 0.8],
    ];
    cols.forEach(([x, z, h, r], i) => {
      parts.push(prep(brokenColumn(r, h, 9 + i * 13, segs), mat([x, 0.35, z])));
      caps.push(prep(new RoundedBoxGeometry(r * 2.6, 0.35, r * 2.6, 1, 0.05), mat([x, 0.175, z])));
    });
    // a fallen drum section lying across the floor
    parts.push(prep(brokenColumn(0.62, 4.6, 77, segs), mat([-3.6, 0.6, 9.8], [0, 0.5, Math.PI / 2])));
    parts.push(prep(new THREE.CylinderGeometry(0.62, 0.62, 1.1, segs), mat([-0.8, 0.6, 11.2], [0.2, 1.1, Math.PI / 2])));
    const m = new THREE.Mesh(merge(parts), stoneMaterial('#5d5850'));
    m.castShadow = !lo;
    m.receiveShadow = true;
    scene.add(m);
    const c = new THREE.Mesh(merge(caps), stoneArch);
    c.receiveShadow = true;
    scene.add(c);
  }

  // rubble: three rock shapes, instanced
  {
    const rand = rng(2024);
    const count = byTier(q, { low: 26, medium: 48, high: 70 });
    const spots: Array<[number, number, number]> = [];
    const heap = (cx: number, cz: number, spread: number, n: number, size: number) => {
      for (let i = 0; i < n; i++) spots.push([cx + (rand() - 0.5) * spread, cz + (rand() - 0.5) * spread * 0.7, size * (0.4 + rand())]);
    };
    heap(GX + 10.5, 2.4, 4.5, Math.round(count * 0.3), 0.9); // under the breach
    heap(-8.4, 7.8, 3.2, Math.round(count * 0.15), 0.6);
    heap(GX - 3.4, 1.9, 2.2, Math.round(count * 0.12), 0.45);
    heap(GX + 3.4, 1.9, 2.2, Math.round(count * 0.12), 0.45);
    heap(-11, 3, 4, Math.round(count * 0.16), 0.8);
    heap(4, 9, 10, Math.round(count * 0.15), 0.35);
    const shapes = [rock(1), rock(2), rock(3)];
    const dummy = new THREE.Object3D();
    shapes.forEach((g, k) => {
      own(g);
      const mine = spots.filter((_, i) => i % 3 === k);
      const im = new THREE.InstancedMesh(g, k === 2 ? stoneArch : stoneMaterial('#5d5850'), mine.length);
      mine.forEach(([x, z, s], i) => {
        dummy.position.set(x, s * 0.18, z);
        dummy.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.castShadow = hi;
      im.receiveShadow = true;
      scene.add(im);
    });
  }

  // ------------------------------------------------------------ braziers
  const flameMat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        varying vec2 vUv;
        varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = aSeed;
          // cylindrical billboard: the quad always faces the camera
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sx = length(modelMatrix[0].xyz);
          float sy = length(modelMatrix[1].xyz);
          mv.xy += position.xy * vec2(sx, sy);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying float vSeed;
        ${NOISE}
        void main() {
          vec2 uv = vUv;
          float n = fbm(vec2(uv.x * 3.0 + vSeed * 7.0, uv.y * 3.5 - uTime * 2.6), 0.0);
          float h = uv.y;
          float x = (uv.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * h;
          float width = mix(0.85, 0.05, pow(h, 0.8)) * smoothstep(0.0, 0.12, h + 0.05);
          float body = 1.0 - smoothstep(width * 0.5, width, abs(x));
          float top = 1.0 - smoothstep(0.35, 1.0, h + (n - 0.5) * 0.55);
          float a = body * top;
          float core = body * (1.0 - smoothstep(0.0, 0.55, h)) * (1.0 - smoothstep(0.0, 0.5, abs(x) / max(width, 0.01)));
          vec3 col = mix(vec3(1.0, 0.28, 0.05), vec3(1.0, 0.62, 0.22), smoothstep(0.1, 0.7, a));
          col = mix(col, vec3(1.0, 0.92, 0.7), core);
          gl_FragColor = vec4(col * 2.2, a);
          ${OUTPUT}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const glowTex = tex(
    radialCanvas([
      [0, 'rgba(255,190,110,0.9)'],
      [0.25, 'rgba(255,120,40,0.35)'],
      [1, 'rgba(255,80,20,0)'],
    ])
  );
  const fires: Array<{ light: THREE.PointLight; base: number; phase: number; glow: THREE.Sprite }> = [];
  let addBrazier: (x: number, z: number, phase: number, base: number, shadow?: boolean) => void = () => {};
  let addFlame: (pos: THREE.Vector3, scale: number, seed: number) => void = () => {};
  {
    const bowl = new THREE.LatheGeometry(
      [
        [0.0, 0.0],
        [0.32, 0.02],
        [0.58, 0.16],
        [0.7, 0.38],
        [0.76, 0.48],
        [0.66, 0.46],
        [0.58, 0.3],
        [0.3, 0.16],
        [0.0, 0.14],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      segs
    );
    const parts: Geo[] = [prep(bowl, mat([0, 1.35, 0]))];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      parts.push(prep(new THREE.CylinderGeometry(0.045, 0.06, 1.55, 6), mat([Math.cos(a) * 0.34, 0.72, Math.sin(a) * 0.34], [Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28])));
      parts.push(prep(new THREE.SphereGeometry(0.09, 6, 4), mat([Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55])));
    }
    parts.push(prep(new THREE.TorusGeometry(0.38, 0.035, 6, segs), mat([0, 0.75, 0], [Math.PI / 2, 0, 0])));
    const standGeo = own(merge(parts));
    const coalGeo = own(prep(new THREE.CylinderGeometry(0.6, 0.6, 0.06, segs), mat([0, 1.74, 0])));
    const flameGeo = own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    const seeds = new Float32Array(4);

    addBrazier = (x: number, z: number, phase: number, base: number, shadow = hi) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      const stand = new THREE.Mesh(standGeo, iron);
      stand.castShadow = !lo;
      root.add(stand, new THREE.Mesh(coalGeo, glowMaterial('#ff5a1a', 2.4)));
      for (let f = 0; f < 3; f++) {
        const g = flameGeo.clone();
        seeds.fill(f * 0.37 + phase * 0.21);
        g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds.slice(), 1));
        const fl = new THREE.Mesh(own(g), flameMat);
        fl.position.set((f - 1) * 0.18, 1.7, (f % 2) * 0.05);
        fl.scale.set(f === 1 ? 1.1 : 0.8, f === 1 ? 1.9 : 1.4, 1);
        fl.renderOrder = 5;
        fl.frustumCulled = false;
        root.add(fl);
      }
      const glow = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.55 })));
      glow.position.set(0, 2.2, 0);
      glow.scale.setScalar(3.6);
      root.add(glow);
      const light = new THREE.PointLight('#ff9040', 0, 22, 2);
      light.position.set(0, 2.3, 0.2);
      if (shadow) {
        light.castShadow = true;
        light.shadow.mapSize.set(512, 512);
        light.shadow.bias = -0.004;
        light.shadow.radius = 3;
      }
      root.add(light);
      scene.add(root);
      fires.push({ light, base, phase, glow });
    };
    addFlame = (pos: THREE.Vector3, scale: number, seed: number) => {
      const g = flameGeo.clone();
      seeds.fill(seed);
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds.slice(), 1));
      const fl = new THREE.Mesh(own(g), flameMat);
      fl.position.copy(pos);
      fl.scale.set(scale * 0.55, scale, 1);
      fl.renderOrder = 5;
      fl.frustumCulled = false;
      scene.add(fl);
    };
    for (const side of [-1, 1]) addBrazier(GX + side * 3.75, 3.3, side * 2.7, 34);
  }

  // ------------------------------------------------------------ lights
  scene.add(new THREE.HemisphereLight('#2c2a44', '#120c08', 0.32));
  const rayDir = new THREE.Vector3(0.32, -1, 0.42).normalize();
  const moon = new THREE.DirectionalLight('#9db4ff', 0.28);
  moon.position.set(GX, 0, 3).addScaledVector(rayDir, -30);
  moon.target.position.set(GX, 0, 3);
  scene.add(moon, moon.target);
  if (!lo) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    const sc = moon.shadow.camera;
    sc.left = -18;
    sc.right = 18;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 5;
    sc.far = 60;
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
  }
  // a cool rim on the gate from inside, and the sullen throne glow far below
  const throneLight = new THREE.PointLight('#ff4a16', 90, 30, 1.6);
  throneLight.position.set(THRONE_X + 1, hallY + 4, throneZ - 3.5);
  scene.add(throneLight);
  const stairLight = new THREE.PointLight('#ff6a2a', 14, 16, 2);
  stairLight.position.set(GX, hallY * 0.5, stairEnd * 0.55);
  scene.add(stairLight);
  // cold light from the cracks picking out each king's crown and shoulders
  {
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight('#b4c4ff', side < 0 ? 90 : 170, 30, 0.32, 0.7, 1.6);
      spot.position.set(GX + side * 6.2 - 2.5, CEILING - 1, 9);
      spot.target.position.set(GX + side * 6.2, 8.5, 2.6);
      scene.add(spot, spot.target);
    }
  }
  const fill = new THREE.SpotLight('#ffb070', 30, 40, 0.5, 0.8, 1.6);
  fill.position.set(GX + 8, 9, 16);
  fill.target.position.set(GX, 4, 0);
  scene.add(fill, fill.target);

  // throne glow halo (behind it) and a warm haze filling the gate opening
  {
    const halo = new THREE.Sprite(
      own(new THREE.SpriteMaterial({ map: glowTex, color: '#ff5a24', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.85 }))
    );
    halo.position.set(THRONE_X + 1, hallY + 4.5, throneZ - 3);
    halo.scale.set(16, 13, 1);
    scene.add(halo);
    const hazeTex = tex(
      radialCanvas([
        [0, 'rgba(255,120,50,0.55)'],
        [0.5, 'rgba(200,70,30,0.2)'],
        [1, 'rgba(120,30,10,0)'],
      ])
    );
    const haze = new THREE.Mesh(
      own(new THREE.PlaneGeometry(ARCH_R * 2.2, ARCH_SPRING + ARCH_R)),
      own(new THREE.MeshBasicMaterial({ map: hazeTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.45 }))
    );
    haze.position.set(GX, (ARCH_SPRING + ARCH_R) / 2 - 1.2, -WALL_DEPTH / 2 - 2);
    scene.add(haze);
  }

  // ------------------------------------------------------------ the menu stages: company and war table
  const stageCtx = { scene, quality: q, reducedMotion: opts.reducedMotion, own, addFlame };
  const company = buildCompany(stageCtx);
  const warTable = buildMap(stageCtx);

  // ------------------------------------------------------------ ember runes (one merged mesh)
  const runeTex = tex(runeAtlas(), false);
  {
    const runeMat = own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: timeU, uMap: { value: runeTex }, uColor: { value: new THREE.Color('#ff7a2a') } },
        vertexShader: /* glsl */ `
          attribute float aPhase;
          varying vec2 vUv;
          varying float vPhase;
          void main() {
            vUv = uv;
            vPhase = aPhase;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform sampler2D uMap;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vPhase;
          void main() {
            float m = texture2D(uMap, vUv).r;
            // a slow pulse travels along the arch, with a faint flicker
            float wave = 0.5 + 0.5 * sin(uTime * 0.9 - vPhase * 6.2831);
            float flick = 0.9 + 0.1 * sin(uTime * 13.0 + vPhase * 40.0);
            float k = (0.45 + 0.75 * wave) * flick;
            vec3 col = mix(uColor, vec3(1.0, 0.85, 0.55), m * m * 0.6);
            gl_FragColor = vec4(col * k * 2.4, m);
            ${OUTPUT}
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const g = own(mergeGeometries(runePlanes, false)!);
    runePlanes.forEach((p) => p.dispose());
    const runes = new THREE.Mesh(g, runeMat);
    runes.renderOrder = 3;
    scene.add(runes);
  }

  // ------------------------------------------------------------ god-rays
  const rayMat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU, uColor: { value: new THREE.Color('#a9c0ff') }, uIntensity: { value: lo ? 0.22 : 0.17 } },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = aSeed;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        varying float vSeed;
        ${NOISE}
        void main() {
          float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float n = fbm(vec2(vUv.x * 7.0 + vSeed * 3.0, vUv.y * 2.5 + uTime * 0.05 + vSeed * 11.0), 7.0);
          float dust = fbm(vec2(vUv.x * 21.0, vUv.y * 14.0 - uTime * 0.12 + vSeed), 21.0);
          float streak = smoothstep(0.25, 0.8, n) * (0.75 + 0.5 * dust);
          float fade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          float a = uIntensity * edge * streak * fade;
          gl_FragColor = vec4(uColor, a);
          ${OUTPUT}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  {
    const rays: Array<[number, number, number, number]> = [
      // ground x, ground z, bottom radius, seed
      [GX + 0.4, -2.2, 1.9, 0.1], // through the gate onto the stair
      [GX + 6.6, 3.4, 1.5, 0.4], // onto the right king
      [GX - 1.2, 4.6, 2.3, 0.7], // the forecourt
      [GX + 3.2, 6.6, 1.4, 0.2],
      [GX - 5.9, 3.0, 1.2, 0.9], // a thin one on the left king
    ];
    const n = byTier(q, { low: 2, medium: 3, high: 5 });
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < n; i++) {
      const [x, z, r, seed] = rays[i];
      const y0 = i === 0 ? hallY * 0.35 : 0;
      const len = (CEILING - y0) / -rayDir.y;
      const g = new THREE.CylinderGeometry(0.35, r, len, lo ? 16 : 32, 1, true);
      g.translate(0, len / 2, 0); // base at the origin, apex up
      g.setAttribute('aSeed', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(seed), 1));
      const m = new THREE.Mesh(own(g), rayMat);
      m.position.set(x, y0, z);
      m.quaternion.setFromUnitVectors(up, rayDir.clone().negate());
      m.renderOrder = 6;
      scene.add(m);

    }
    // soft pools of light where the shafts land
    const poolTex = tex(
      radialCanvas([
        [0, 'rgba(170,190,255,0.16)'],
        [1, 'rgba(170,190,255,0)'],
      ])
    );
    const poolMat = own(new THREE.MeshBasicMaterial({ map: poolTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    const poolGeo = own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    for (let i = 1; i < n; i++) {
      const [x, z, r] = rays[i];
      const p = new THREE.Mesh(poolGeo, poolMat);
      p.position.set(x, 0.03, z);
      p.scale.set(r * 2.6, 1, r * 3.2);
      scene.add(p);
    }
  }

  // ------------------------------------------------------------ embers and ash
  const particleMat = (ash: boolean, boxMin: THREE.Vector3, boxSize: THREE.Vector3, speed: number, size: number) =>
    own(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: timeU,
          uScale: scaleU,
          uMin: { value: boxMin },
          uSize: { value: boxSize },
          uSpeed: { value: speed },
          uPt: { value: size },
        },
        vertexShader: /* glsl */ `
          attribute vec4 aRand;
          uniform float uTime;
          uniform float uScale;
          uniform vec3 uMin;
          uniform vec3 uSize;
          uniform float uSpeed;
          uniform float uPt;
          varying float vAlpha;
          varying float vHeat;
          void main() {
            float t = uTime * uSpeed * mix(0.5, 1.4, aRand.y);
            vec3 p = position;
            ${ash ? 'p.y = fract(p.y - t / uSize.y);' : 'p.y = fract(p.y + t / uSize.y);'}
            float sway = uTime * (0.4 + aRand.z * 0.8) + aRand.w * 6.2831;
            p.x = fract(p.x + ${ash ? '0.012' : '0.02'} * uTime * mix(0.5, 1.5, aRand.x) / uSize.x * 10.0);
            vec3 w = uMin + p * uSize;
            w.x += sin(sway) * ${ash ? '0.6' : '0.35'};
            w.z += cos(sway * 0.8) * ${ash ? '0.4' : '0.25'};
            vec4 mv = modelViewMatrix * vec4(w, 1.0);
            gl_Position = projectionMatrix * mv;
            float life = smoothstep(0.0, 0.12, p.y) * smoothstep(1.0, 0.6, p.y);
            float flick = ${ash ? '1.0' : '0.55 + 0.45 * sin(uTime * (3.0 + aRand.x * 7.0) + aRand.w * 30.0)'};
            vAlpha = life * flick;
            vHeat = ${ash ? '0.0' : '1.0 - p.y'};
            gl_PointSize = uPt * mix(0.5, 1.5, aRand.x) * uScale / max(0.5, -mv.z);
          }`,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          varying float vHeat;
          void main() {
            vec2 d = gl_PointCoord - 0.5;
            float r = length(d);
            ${
              ash
                ? `float a = smoothstep(0.5, 0.2, r) * vAlpha * 0.45;
                   gl_FragColor = vec4(vec3(0.42, 0.4, 0.42), a);`
                : `float a = smoothstep(0.5, 0.0, r) * vAlpha;
                   vec3 col = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.78, 0.4), vHeat * smoothstep(0.35, 0.0, r));
                   gl_FragColor = vec4(col * 2.6, a);`
            }
            ${OUTPUT}
          }`,
        transparent: true,
        depthWrite: false,
        blending: ash ? THREE.NormalBlending : THREE.AdditiveBlending,
      })
    );

  const addParticles = (count: number, ash: boolean, min: THREE.Vector3, size: THREE.Vector3, speed: number, pt: number, seed: number) => {
    const rand = rng(seed);
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand();
      pos[i * 3 + 1] = rand();
      pos[i * 3 + 2] = rand();
      for (let k = 0; k < 4; k++) rnd[i * 4 + k] = rand();
    }
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
    const p = new THREE.Points(g, particleMat(ash, min, size, speed, pt));
    p.frustumCulled = false;
    p.renderOrder = ash ? 4 : 7;
    scene.add(p);
  };
  const pk = byTier(q, { low: 0.35, medium: 1, high: 1.6 });
  addParticles(Math.round(260 * pk), false, new THREE.Vector3(GX - 9, 0, -2), new THREE.Vector3(20, 13, 13), 0.55, 0.09, 11);
  for (const side of [-1, 1]) {
    addParticles(Math.round(70 * pk), false, new THREE.Vector3(GX + side * 3.75 - 0.5, 1.8, 2.8), new THREE.Vector3(1.0, 6, 1.0), 1.1, 0.07, 20 + side);
  }
  addParticles(Math.round(60 * pk), false, new THREE.Vector3(THRONE_X - 3, hallY, throneZ - 3), new THREE.Vector3(6, 10, 8), 0.5, 0.12, 31);
  addParticles(Math.round(220 * pk), true, new THREE.Vector3(GX - 16, 0, -2), new THREE.Vector3(32, 14, 18), 0.35, 0.07, 41);

  // ------------------------------------------------------------ low fog
  {
    const fogMat = (seed: number, alpha: number, dir: THREE.Vector2) =>
      own(
        new THREE.ShaderMaterial({
          uniforms: {
            uTime: timeU,
            uSeed: { value: seed },
            uAlpha: { value: alpha },
            uDir: { value: dir },
            uWarmA: { value: new THREE.Vector3(GX - 3.75, 0, 3.3) },
            uWarmB: { value: new THREE.Vector3(GX + 3.75, 0, 3.3) },
            uGate: { value: new THREE.Vector3(GX, 0, 0) },
          },
          vertexShader: /* glsl */ `
            varying vec3 vW;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vW = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }`,
          fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uSeed;
            uniform float uAlpha;
            uniform vec2 uDir;
            uniform vec3 uWarmA;
            uniform vec3 uWarmB;
            uniform vec3 uGate;
            varying vec3 vW;
            varying vec2 vUv;
            ${NOISE}
            void main() {
              vec2 p = vW.xz * 0.16 + uDir * uTime * 0.035 + uSeed * 13.0;
              float n = fbm(p, 0.0);
              n = fbm(p + vec2(n * 1.6, n * 0.9) - uDir.yx * uTime * 0.02, 0.0);
              float d = smoothstep(0.3, 0.8, n);
              vec2 e = abs(vUv - 0.5) * 2.0;
              float edge = (1.0 - smoothstep(0.6, 1.0, e.x)) * (1.0 - smoothstep(0.5, 1.0, e.y));
              float warm = exp(-dot(vW.xz - uWarmA.xz, vW.xz - uWarmA.xz) / 7.0)
                         + exp(-dot(vW.xz - uWarmB.xz, vW.xz - uWarmB.xz) / 7.0)
                         + 0.6 * exp(-dot(vW.xz - uGate.xz, vW.xz - uGate.xz) / 10.0);
              vec3 col = mix(vec3(0.09, 0.09, 0.12), vec3(0.6, 0.27, 0.11), clamp(warm, 0.0, 1.0));
              gl_FragColor = vec4(col, d * edge * uAlpha);
              ${OUTPUT}
            }`,
          transparent: true,
          depthWrite: false,
        })
      );
    const layers = byTier(q, { low: 2, medium: 3, high: 5 });
    const fogGeo = own(new THREE.PlaneGeometry(44, 22).rotateX(-Math.PI / 2));
    for (let i = 0; i < layers; i++) {
      const m = new THREE.Mesh(fogGeo, fogMat(i * 0.37, (lo ? 0.22 : 0.15) * (1 - i * 0.12), new THREE.Vector2(i % 2 ? -1 : 1, i % 3 ? 0.4 : -0.3)));
      m.position.set(GX, 0.12 + i * (lo ? 0.5 : 0.3), 7.5);
      m.renderOrder = 8 + i;
      scene.add(m);
    }
  }

  // ------------------------------------------------------------ post-processing
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  let output: OutputPass | null = null;
  if (!lo) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), hi ? 0.75 : 0.6, 0.55, 0.82);
    composer.addPass(bloom);
    output = new OutputPass();
    composer.addPass(output);
  }

  // ------------------------------------------------------------ camera
  // The gate shot drifts on a slow dolly; the company and the war table have fixed shots.
  // The camera glides to the wanted shot, and a view offset keeps the subject clear of the
  // screen's panels (`shift`: where the subject sits, as a fraction of the screen from its centre).
  const camA = new THREE.Vector3(-6.8, 4.6, 25);
  const camB = new THREE.Vector3(-5.0, 4.1, 19.5);
  const lookA = new THREE.Vector3(-3.0, 5.0, -2);
  const lookB = new THREE.Vector3(-2.3, 4.7, -2);
  const wantPos = new THREE.Vector3();
  const wantLook = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const shift = new THREE.Vector2();
  let wantShift = new THREE.Vector2();
  let portraitShift = 0;
  let state: MenuState = { stage: 'gate', hero: null, quest: null, marks: [], shift: [0, 0] };
  let viewW = 1;
  let viewH = 1;
  let snapped = false;
  const gateShot = (t: number, still: boolean) => {
    const k = still ? 0.45 : 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / LOOP);
    wantPos.lerpVectors(camA, camB, k);
    wantLook.lerpVectors(lookA, lookB, k);
    if (!still) {
      wantPos.x += Math.sin((2 * Math.PI * t) / (LOOP / 2)) * 0.28;
      wantPos.y += Math.sin((2 * Math.PI * t) / (LOOP / 3)) * 0.1;
      wantLook.x += Math.sin((2 * Math.PI * t) / (LOOP / 2) + 0.8) * 0.12;
    }
    // on portrait screens the menu sits centre-bottom: bring the gate to the middle
    wantPos.x += portraitShift;
    wantLook.x += portraitShift * 1.05;
  };
  const wanted = (t: number, still: boolean) => {
    if (state.stage === 'gate') return gateShot(t, still);
    const shot = state.stage === 'company' ? company.shot(state.hero) : warTable.shot(state.quest);
    wantPos.copy(shot.pos);
    wantLook.copy(shot.look);
    // narrow screens see less across: step back so the subject still fits
    const back = Math.min(1.45, Math.max(1, 0.75 / camera.aspect));
    if (back > 1) wantPos.sub(wantLook).multiplyScalar(back).add(wantLook);
    if (!still) {
      // a breath of handheld drift
      wantPos.x += Math.sin(t * 0.21) * 0.06;
      wantPos.y += Math.sin(t * 0.17) * 0.04;
    }
  };
  const applyOffset = () => {
    if (Math.abs(shift.x) < 1e-4 && Math.abs(shift.y) < 1e-4) camera.clearViewOffset();
    else camera.setViewOffset(viewW, viewH, -shift.x * viewW, -shift.y * viewH, viewW, viewH);
  };
  const placeCamera = (t: number, dt: number, still: boolean) => {
    wanted(t, still);
    // first frame, reduced motion and stills: jump; otherwise glide
    const k = !snapped || still ? 1 : 1 - Math.exp(-dt * 2.2);
    snapped = true;
    camPos.lerp(wantPos, k);
    camLook.lerp(wantLook, k);
    shift.lerp(wantShift, k);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    applyOffset();
  };

  const flicker = (t: number) => {
    for (const f of fires) {
      const p = f.phase;
      const k = 0.82 + 0.1 * Math.sin(t * 11.3 + p) + 0.06 * Math.sin(t * 23.7 + p * 2.1) + 0.05 * Math.sin(t * 5.3 + p * 0.7);
      f.light.intensity = f.base * k;
      f.glow.material.opacity = 0.42 + 0.18 * k;
    }
    throneLight.intensity = 80 + 18 * Math.sin(t * 0.7) + 6 * Math.sin(t * 2.3);
  };

  // ------------------------------------------------------------ loop
  let reduced = opts.reducedMotion;
  let raf = 0;
  let disposed = false;
  const t0 = performance.now();

  const draw = () => {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  };

  const renderStill = () => {
    timeU.value = STILL_TIME;
    flicker(STILL_TIME);
    placeCamera(0, 0, true);
    company.update(0, STILL_TIME);
    warTable.update(0, STILL_TIME);
    draw();
  };

  let last = performance.now();
  const frame = () => {
    raf = 0;
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    timeU.value = t;
    flicker(t);
    placeCamera(t, dt, false);
    company.update(dt, t);
    warTable.update(dt, t);
    draw();
    if (!reduced) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    if (disposed) return;
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    const pr = Math.min(window.devicePixelRatio || 1, byTier(q, { low: 1, medium: 1.5, high: 2 }));
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(pr);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    viewW = w;
    viewH = h;
    // keep the gate framed on tall/narrow screens: widen the vertical FOV
    const aspect = w / h;
    camera.fov = aspect < 1.2 ? 48 + Math.min(1, (1.2 - aspect) / 0.6) * 14 : 48;
    portraitShift = Math.min(1, Math.max(0, (1.45 - aspect) / 0.75)) * 5.2;
    applyOffset();
    camera.updateProjectionMatrix();
    scaleU.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    if (reduced) renderStill();
  };

  resize();
  if (reduced) renderStill();
  else raf = requestAnimationFrame(frame);

  return {
    resize,
    apply(next: MenuState) {
      if (disposed) return;
      const heroChanged = next.stage === 'company' && next.hero && next.hero !== state.hero;
      state = next;
      wantShift = new THREE.Vector2(next.shift[0], next.shift[1]);
      warTable.setMarks(next.marks, next.quest);
      if (heroChanged && !reduced) company.play(next.hero!, 'cheer');
      if (reduced) renderStill();
    },
    play(cls: HeroClass, anim: RigAnim) {
      if (!disposed && !reduced) company.play(cls, anim);
    },
    setReducedMotion(v: boolean) {
      if (disposed || v === reduced) return;
      reduced = v;
      company.setReducedMotion(v);
      if (v) {
        cancelAnimationFrame(raf);
        raf = 0;
        renderStill();
      } else if (!raf) raf = requestAnimationFrame(frame);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      company.dispose();
      // geometries are all ours; materials only the ones we created (shared library materials stay)
      const geos = new Set<THREE.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh) geos.add(o.geometry);
        if (o instanceof THREE.Light) o.dispose();
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      geos.forEach((g) => g.dispose());
      owned.forEach((x) => x.dispose());
      bloom?.dispose();
      output?.dispose();
      composer?.dispose();
      scene.clear();
      // leave the context clean in case a new renderer reuses this canvas
      const gl = renderer.getContext();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      renderer.dispose();
      // only once the canvas has left the page; a canvas that stays is reused
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
