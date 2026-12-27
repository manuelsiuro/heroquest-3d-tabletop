// What lives on the vale's map: birds wheeling over the woods and crows over the dead city, carts on
// the quiet roads, Alderwick's sheep. They cast no true shadow (that would draw all shadows again
// each frame): a soft dark patch goes under what walks.

import * as THREE from 'three';
import { PLACES, TRACKS, type PlaceId } from '../../content/world/places';
import { rng, smoothstep } from '../../lib/math';
import { mergePlain } from '../geometry';
import { radialTexture } from '../materials';
import { OUTPUT_GLSL } from '../glsl';
import { lumpy, paint, paintedMaterial } from '../models/nature';
import { onGround, type Own } from './stage';
import type { Rig } from '../types';
import type { Skylight } from './hours';
import { inField, roadLine, type Land, type Pt, woodAt } from './land';

export interface Life {
  /** Who may be seen: birds, carts and sheep keep to what the company knows. */
  settle(seen: readonly PlaceId[]): void;
  /** What the company has done: roads it opened have carts again, a wood it cleared has sheep. */
  after(facts: readonly string[]): void;
  update(time: number): void;
}

/** A flock: over which place it wheels and how far from it (tiles), how many, how wide, how high, how big, its colour. */
const FLOCKS: ReadonlyArray<{ over: PlaceId; dx: number; dy: number; n: number; wide: number; high: number; size: number; color: string }> = [
  { over: 'alderwick', dx: 5, dy: -4, n: 7, wide: 0.9, high: 1.15, size: 0.075, color: '#d8d4c8' },
  { over: 'thornwood', dx: 5, dy: 4, n: 5, wide: 1.1, high: 1.3, size: 0.08, color: '#4a4038' },
  { over: 'crown', dx: -4, dy: 5, n: 2, wide: 1.5, high: 2.6, size: 0.15, color: '#6a5138' },
  { over: 'sisters', dx: 2, dy: 3, n: 5, wide: 0.9, high: 1.1, size: 0.07, color: '#cfc8b8' },
  { over: 'lanterns', dx: 3, dy: 3, n: 8, wide: 0.75, high: 0.95, size: 0.085, color: '#16151a' },
  { over: 'cinders', dx: 3, dy: -4, n: 9, wide: 0.9, high: 1.05, size: 0.085, color: '#16151a' },
  { over: 'throne', dx: -1, dy: 1, n: 7, wide: 0.7, high: 1.5, size: 0.085, color: '#16151a' },
  { over: 'sunken', dx: 1, dy: 6, n: 5, wide: 0.9, high: 0.8, size: 0.08, color: '#e4e2dc' },
];

/** Roads quiet enough for a cart, and those the carters take again once the company has opened them. */
const SAFE = 0.07;
const OPENED: ReadonlyArray<{ a: PlaceId; b: PlaceId; when: string }> = [
  { a: 'shrine', b: 'pass', when: 'won:pass' },
  { a: 'pass', b: 'cartographer', when: 'won:pass' },
  { a: 'oak', b: 'burners', when: 'won:burners' },
  { a: 'sisters', b: 'ashgate', when: 'won:sisters' },
];
const CART_SPEED = 1.1;

/** A bird a unit from wing tip to wing tip, its head to +Z. */
function bird(): THREE.BufferGeometry {
  const p = [
    // body, then each wing in two joints
    [0, 0, 0.42], [-0.07, 0, 0], [0.07, 0, 0], [-0.07, 0, 0], [0, 0, -0.42], [0.07, 0, 0],
    ...[-1, 1].flatMap((s) => [[s * 0.05, 0, 0.14], [s * 0.05, 0, -0.12], [s * 0.42, 0, 0.12], [s * 0.42, 0, 0.12], [s * 0.05, 0, -0.12], [s * 0.4, 0, -0.08], [s * 0.42, 0, 0.12], [s * 0.4, 0, -0.08], [s * 0.85, 0, -0.1]]),
  ];
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
}

/** A horse and its loaded cart, about 5 long in the houses' scale, going to +Z. */
function cart(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), color, color, 3, 0.08);
  const parts = [
    box(0.34, 0.4, 0.95, 0, 0.78, 1.35, '#6d4a30'),
    box(0.2, 0.62, 0.28, 0, 1.1, 1.9, '#6d4a30', 0.6),
    box(0.17, 0.2, 0.45, 0, 1.36, 2.2, '#634229', 0.35),
    box(0.07, 0.5, 0.1, 0, 1.18, 1.76, '#241a14', 0.6),
    box(0.08, 0.5, 0.08, 0, 0.7, 0.84, '#241a14', 0.25),
    box(0.8, 0.12, 1.5, 0, 0.55, -0.45, '#80643e'),
    box(0.06, 0.3, 1.5, -0.4, 0.72, -0.45, '#8f7248'),
    box(0.06, 0.3, 1.5, 0.4, 0.72, -0.45, '#8f7248'),
    // who drives
    box(0.32, 0.45, 0.24, 0, 0.98, 0.18, '#7a3b2c'),
    paint(new THREE.SphereGeometry(0.13, 8, 6).translate(0, 1.32, 0.18), '#d0a486'),
    paint(new THREE.ConeGeometry(0.24, 0.16, 9).translate(0, 1.46, 0.18), '#c2a25a'),
  ];
  for (const x of [-0.12, 0.12]) for (const z of [0.98, 1.72]) parts.push(box(0.09, 0.62, 0.1, x, 0.31, z, '#543823'));
  for (const s of [-1, 1]) {
    parts.push(box(0.05, 0.05, 1.5, s * 0.24, 0.66, 0.95, '#5c4632'));
    parts.push(paint(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 12).rotateZ(Math.PI / 2).translate(s * 0.5, 0.4, -0.45), '#5a4229'));
  }
  for (const [x, z, k] of [[-0.18, -0.2, 0.28], [0.2, -0.35, 0.26], [-0.05, -0.85, 0.32]]) parts.push(paint(lumpy(new THREE.IcosahedronGeometry(k, 1), 0.2, 4).translate(x, 0.8, z), '#c9b382', '#8d7848'));
  return mergePlain(parts);
}

function sheep(): THREE.BufferGeometry {
  const parts = [
    paint(lumpy(new THREE.IcosahedronGeometry(0.34, 1), 0.22, 8).scale(0.8, 0.78, 1.15).translate(0, 0.46, 0), '#f0eadc', '#b8ae9a', 2, 0.06),
    paint(new THREE.BoxGeometry(0.17, 0.2, 0.26).rotateX(0.4).translate(0, 0.5, 0.45), '#3a322c'),
  ];
  for (const x of [-0.13, 0.13]) for (const z of [-0.2, 0.2]) parts.push(paint(new THREE.BoxGeometry(0.06, 0.26, 0.06).translate(x, 0.13, z), '#3a322c'));
  return mergePlain(parts);
}

/** The goose of the thane's barrow, about one unit high, her bill to +Z. */
function goose(): THREE.BufferGeometry {
  const white = (g: THREE.BufferGeometry) => paint(g, '#f4f1ea', '#cfc8bb', 4, 0.05);
  const parts = [
    white(new THREE.SphereGeometry(0.3, 10, 7).scale(0.82, 0.8, 1.4).translate(0, 0.42, -0.05)),
    white(new THREE.ConeGeometry(0.14, 0.42, 6).scale(1, 1, 0.5).rotateX(-1.9).translate(0, 0.52, -0.52)),
    white(new THREE.CylinderGeometry(0.065, 0.11, 0.5, 7).rotateX(0.18).translate(0, 0.78, 0.33)),
    white(new THREE.SphereGeometry(0.1, 8, 6).scale(0.9, 0.95, 1.2).translate(0, 1.05, 0.4)),
    paint(new THREE.ConeGeometry(0.055, 0.2, 6).rotateX(Math.PI / 2).translate(0, 1.03, 0.59), '#e58a2c'),
  ];
  for (const s of [-1, 1]) {
    parts.push(white(new THREE.SphereGeometry(0.24, 8, 6).scale(0.28, 0.7, 1.35).rotateX(0.12).translate(s * 0.23, 0.46, -0.12)));
    parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 5).translate(s * 0.1, 0.1, 0), '#d97b22'));
    parts.push(paint(new THREE.BoxGeometry(0.11, 0.02, 0.17).translate(s * 0.1, 0.012, 0.06), '#e58a2c'));
    parts.push(paint(new THREE.SphereGeometry(0.018, 5, 4).translate(s * 0.075, 1.08, 0.45), '#14110f'));
  }
  return mergePlain(parts);
}

export const GOOSE = 'goose';
/** The goose, met on the road: she looks about, stretches her neck, and beats the ground when she is cross. */
export function createGoose(): Rig {
  const root = new THREE.Group();
  const [geo, mat] = [goose(), paintedMaterial()];
  const it = new THREE.Mesh(geo, mat);
  it.castShadow = it.receiveShadow = true;
  it.scale.setScalar(0.8);
  root.add(it);
  let still = false;
  let since = 9;
  return {
    root,
    height: 0.9,
    play: () => ((since = 0), 1.2),
    setMoving() {},
    setHighlight() {},
    setReducedMotion: (v) => (still = v),
    update(dt, time) {
      since += dt;
      const cross = since < 1.2 && !still ? Math.sin((since / 1.2) * Math.PI) : 0;
      it.rotation.y = still ? 0 : Math.sin(time * 0.7) * 0.22 + Math.sin(time * 2.3) * 0.05;
      it.position.y = Math.abs(Math.sin(since * 14)) * 0.12 * cross;
      it.rotation.x = cross * 0.3;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** The flocks wheeling over their places, moved by their shader alone. */
function createBirds(scene: THREE.Scene, land: Land, u: Skylight, r: () => number, own: Own): Pick<Life, 'settle'> {
  const all = FLOCKS.flatMap((f, k) => {
    const c = onGround(land, PLACES[f.over].x + f.dx, PLACES[f.over].y + f.dy, f.high);
    return Array.from({ length: f.n }, (_, i) => ({ f, c, wide: f.wide * (0.55 + r() * 0.6), speed: (0.32 + r() * 0.1) * (k % 2 ? 1 : -1), phase: (i / f.n) * 2.6 + r() * 0.5 + k, lift: (r() - 0.5) * 0.3 }));
  });
  const g = own(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', bird().attributes.position);
  g.instanceCount = all.length;
  const home = new Float32Array(all.length * 4);
  const ring = new Float32Array(all.length * 4);
  const tint = new Float32Array(all.length * 3);
  const c = new THREE.Color();
  all.forEach((b, i) => {
    home.set([b.c.x, b.c.y + b.lift, b.c.z, b.f.size], i * 4);
    ring.set([b.wide, b.speed, b.phase, r()], i * 4);
    c.set(b.f.color).toArray(tint, i * 3);
  });
  const homes = new THREE.InstancedBufferAttribute(home, 4);
  g.setAttribute('home', homes);
  g.setAttribute('ring', new THREE.InstancedBufferAttribute(ring, 4));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  const birds = new THREE.Mesh(
    g,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime, uAwake: u.uAwake, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol },
        vertexShader: /* glsl */ `
uniform float uTime, uAwake;
attribute vec4 home, ring; // ring: how wide, how fast, where on it, a number of its own
attribute vec3 tint;
varying vec3 vTint;
varying float vLit;
void main() {
  float a = ring.z + uTime * ring.y;
  // the round is never quite a circle
  float wide = ring.x * (1.0 + 0.22 * sin(a * 1.7 + ring.w * 6.0));
  vec3 at = home.xyz + vec3(cos(a) * wide * 1.35, 0.06 * sin(a * 2.0 + ring.w * 9.0), sin(a) * wide);
  float way = sign(ring.y);
  vec2 head = normalize(vec2(-sin(a) * 1.35, cos(a)) * way);
  // some beats, then a glide
  float beat = smoothstep(-0.2, 0.5, sin(uTime * 0.8 + ring.w * 30.0));
  float span = abs(position.x);
  vec3 p = position;
  p.y += span * (0.12 + beat * 0.62 * sin(uTime * 13.0 + ring.w * 50.0 - span * 1.2));
  // it leans into the turn
  float lean = -0.35 * way;
  p.xy = vec2(p.x * cos(lean) - p.y * sin(lean), p.x * sin(lean) + p.y * cos(lean));
  vec3 q = vec3(p.x * head.y + p.z * head.x, p.y, -p.x * head.x + p.z * head.y);
  vLit = 0.75 + 0.5 * p.y;
  vTint = tint;
  float size = home.w * step(ring.w, uAwake + 0.001) * step(0.02, uAwake);
  gl_Position = projectionMatrix * viewMatrix * vec4(at + q * size, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uSunCol, uSkyCol;
varying vec3 vTint;
varying float vLit;
void main() {
  gl_FragColor = vec4(vTint * (uSunCol * 0.7 + uSkyCol) * vLit, 1.0);
${OUTPUT_GLSL}
}`,
        side: THREE.DoubleSide,
      }),
    ),
  );
  birds.frustumCulled = false;
  // over the clouds' edge as well as under it
  birds.renderOrder = 7;
  scene.add(birds);
  return {
    settle(seen) {
      all.forEach((b, i) => (home[i * 4 + 3] = seen.includes(b.f.over) ? b.f.size : 0));
      homes.needsUpdate = true;
    },
  };
}

/** The clearest meadow near the village, where its flock grazes. */
function findMeadow(land: Land): Pt {
  let meadow: Pt = [PLACES.alderwick.x, PLACES.alderwick.y];
  let best = -1;
  for (let y = 34; y < 60; y += 0.7)
    for (let x = 26; x < 52; x += 0.7) {
      const d = Math.hypot(x - PLACES.alderwick.x, y - PLACES.alderwick.y);
      if (d < 6 || d > 12 || [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.3], [0, -1.3]].some(([dx, dy]) => inField(x + dx, y + dy) || woodAt(land, x + dx, y + dy) > 0.1)) continue;
      const room = Math.min(land.road(x, y), land.river(x, y), 3) - d * 0.08;
      if (room > best) [best, meadow] = [room, [x, y]];
    }
  return meadow;
}

export function createLife(scene: THREE.Scene, land: Land, u: Skylight, own: Own): Life {
  const r = rng(404);
  const birds = createBirds(scene, land, u, r, own);

  // ---------------------------------------------------------------- carts and sheep
  const painted = own(paintedMaterial());
  const herd = (geo: THREE.BufferGeometry, n: number) => {
    const it = own(new THREE.InstancedMesh(own(geo), painted, n));
    it.frustumCulled = false;
    it.receiveShadow = true;
    scene.add(it);
    return it;
  };
  const roads: Array<{ a: PlaceId; b: PlaceId; when?: string; line: Pt[]; seen: boolean }> = [...TRACKS.filter((t) => t.risk <= SAFE), ...OPENED].map((t) => ({ a: t.a, b: t.b, when: 'when' in t ? t.when : undefined, line: roadLine(t.a, t.b), seen: true }));
  const carts = herd(cart(), roads.length);

  const meadow = findMeadow(land);
  const SHEEP = 11;
  /** The rest of them, let into Thornwood once its wolves are gone. */
  const BOLD = 7;
  const grazing = Array.from({ length: SHEEP }, (_, i) => ({ x: meadow[0] + Math.cos(i * 2.4) * (0.5 + r() * 1.5), y: meadow[1] + Math.sin(i * 2.4) * (0.4 + r() * 1.1), a: r() * 6, s: 0.15 + r() * 0.035 }));
  for (let i = 0; i < BOLD; i++) grazing.push({ x: PLACES.thornwood.x + 1.8 + Math.cos(i * 2.4) * (0.4 + r() * 0.8), y: PLACES.thornwood.y + 2 + Math.sin(i * 2.4) * (0.3 + r() * 0.6), a: r() * 6, s: 0.15 + r() * 0.035 });
  const flock = herd(sheep(), grazing.length);
  const nest = new THREE.Mesh(own(goose()), painted);
  nest.position.copy(onGround(land, PLACES.barrow.x + 0.35, PLACES.barrow.y - 0.95));
  nest.rotation.y = 0.5;
  nest.scale.setScalar(0.2);
  nest.visible = false;
  scene.add(nest);
  const shade = own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ map: radialTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false })), roads.length + grazing.length));
  shade.frustumCulled = false;
  scene.add(shade);

  const tmp = new THREE.Object3D();
  const stand = (it: THREE.InstancedMesh, i: number, x: number, y: number, turn: number, size: number, shadow: number, w: number, d: number) => {
    const at = onGround(land, x, y);
    tmp.position.copy(at);
    tmp.rotation.set(0, turn, 0);
    tmp.scale.setScalar(size);
    tmp.updateMatrix();
    it.setMatrixAt(i, tmp.matrix);
    tmp.position.y += 0.012;
    tmp.scale.set(w * size, 1, d * size);
    tmp.updateMatrix();
    shade.setMatrixAt(shadow, tmp.matrix);
  };
  const byDay = () => smoothstep(0.1, 0.3, u.uAwake.value);
  let village = true;
  let wood = false;
  let done: readonly string[] = [];
  return {
    settle(seen) {
      birds.settle(seen);
      for (const x of roads) x.seen = seen.includes(x.a) && seen.includes(x.b);
      village = seen.includes('alderwick');
    },
    after(facts) {
      done = facts;
      wood = facts.includes('won:wolves');
      nest.visible = facts.includes('won:barrow');
    },
    update(time) {
      const day = byDay();
      roads.forEach(({ line, seen, when }, i) => {
        // there and back again, with a halt at each end
        const n = line.length - 1;
        const trip = n / 3 / CART_SPEED;
        const t = (time / (trip + 5) + i * 0.63) % 2;
        const there = t < 1;
        const f = Math.min(1, ((there ? t : t - 1) * (trip + 5)) / trip);
        // never quite into the village or the company's feet
        const k = 0.12 + (there ? f : 1 - f) * 0.76;
        const j = Math.min(n - 1, Math.floor(k * n));
        const [a, b] = [line[j], line[j + 1]];
        const s = there ? 1 : -1;
        const [dx, dy] = [(b[0] - a[0]) * s, (b[1] - a[1]) * s];
        const len = Math.hypot(dx, dy) || 1;
        // each keeps to its own side
        const [x, y] = [a[0] + (b[0] - a[0]) * (k * n - j) - (dy / len) * 0.16, a[1] + (b[1] - a[1]) * (k * n - j) + (dx / len) * 0.16];
        stand(carts, i, x, y, Math.atan2(dx, dy), seen && (!when || done.includes(when)) ? 0.125 * day : 0, i, 1.5, 4.2);
      });
      grazing.forEach((p, i) => {
        // a few steps, a long meal
        const t = time * 0.05 + p.a;
        const k = Math.floor(t);
        const walk = smoothstep(0, 0.22, t - k);
        const at = (q: number): Pt => [p.x + Math.sin(q * 2.1 + p.a * 3) * 0.6, p.y + Math.cos(q * 1.7 + p.a * 5) * 0.45];
        const [a, b] = [at(k), at(k + 1)];
        stand(flock, i, a[0] + (b[0] - a[0]) * walk, a[1] + (b[1] - a[1]) * walk, Math.atan2(b[0] - a[0], b[1] - a[1]), (i < SHEEP ? village : wood) ? p.s : 0, roads.length + i, 0.95, 1.2);
      });
      for (const it of [carts, flock, shade]) it.instanceMatrix.needsUpdate = true;
    },
  };
}
