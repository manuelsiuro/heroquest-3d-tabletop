// What lives on a land's map (a recipe's `life`): birds or moths wheeling over their places, travellers
// on the quiet roads, boats, animals grazing. They cast no true shadow (that would draw all shadows
// again each frame): a soft dark patch goes under what walks.

import * as THREE from 'three';
import type { Track } from '../../content/world/places';
import { rng, smoothstep } from '../../lib/math';
import { OUTPUT_GLSL } from '../glsl';
import { radialTexture } from '../materials';
import { paintedMaterial } from '../models/nature';
import type { Skylight } from './hours';
import type { Land, Pt } from './land';
import { afloat, onGround, type Own } from './stage';

export interface Life {
  /** Who may be seen: all of them keep to what the company knows. */
  settle(seen: readonly string[]): void;
  /** What the company has done: roads it opened have carts again, a wood it cleared has sheep. */
  after(facts: readonly string[]): void;
  update(time: number): void;
}

/** A flock: over which place it wheels and how far from it (tiles), how many, how wide, how high, how big, its colour. */
export interface Flock {
  over: string;
  dx: number;
  dy: number;
  n: number;
  wide: number;
  high: number;
  size: number;
  color: string;
  /** They flutter, and come out as the lamps are lit. */
  moths?: true;
}
/** Somebody going to and fro along a line of points, with a halt at each end. */
export interface Traveller {
  line: Pt[];
  /** Seen once the company knows these places; and once it holds a fact. */
  seen: readonly string[];
  when?: string;
}
export interface Travellers {
  model(): THREE.BufferGeometry;
  /** World units to a unit of the model, and the patch of shade under it (its width and length). */
  size: number;
  shade: [number, number];
  /** Tiles a second. */
  speed: number;
  /** How near the ends of its line it goes (0..0.5), and how far from the middle of the road it keeps. */
  halt: number;
  aside: number;
  who(land: Land): Traveller[];
}
/** Animals that take a few steps and eat (or lie): where each is, how it is turned, its size. */
export interface Grazer {
  x: number;
  y: number;
  a: number;
  s: number;
  seen: string;
  when?: string;
}
export interface Herd {
  model(): THREE.BufferGeometry;
  shade: [number, number];
  /** How far they stray, in tiles. */
  roam: number;
  who(land: Land, r: () => number): Grazer[];
}
/** One that stays where it is, once there is a reason. */
export interface Sitter {
  model(): THREE.BufferGeometry;
  at: Pt;
  turn: number;
  size: number;
  when: string;
}
export interface LivingThings {
  flocks: readonly Flock[];
  travellers: readonly Travellers[];
  herds: readonly Herd[];
  sitters: readonly Sitter[];
}

/** Roads quiet enough for travellers (no wilder than `safe`), and those they take again once a fact has opened them. */
export function onRoads(land: Land, safe: number, opened: ReadonlyArray<{ a: string; b: string; when: string }>, fit: (t: Track) => boolean = () => true): Traveller[] {
  const quiet = [...land.roads.keys()].filter((t) => t.risk <= safe && fit(t));
  return [...quiet.map((t) => ({ a: t.a as string, b: t.b as string })), ...opened].map((t) => ({ line: land.roadLine(t.a, t.b), seen: [t.a, t.b], when: 'when' in t ? (t.when as string) : undefined }));
}

/** A bird a unit from wing tip to wing tip, its head to +Z. */
function bird(): THREE.BufferGeometry {
  const p = [
    // body, then each wing in two joints
    [0, 0, 0.42], [-0.07, 0, 0], [0.07, 0, 0], [-0.07, 0, 0], [0, 0, -0.42], [0.07, 0, 0],
    ...[-1, 1].flatMap((s) => [[s * 0.05, 0, 0.14], [s * 0.05, 0, -0.12], [s * 0.42, 0, 0.12], [s * 0.42, 0, 0.12], [s * 0.05, 0, -0.12], [s * 0.4, 0, -0.08], [s * 0.42, 0, 0.12], [s * 0.4, 0, -0.08], [s * 0.85, 0, -0.1]]),
  ];
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
}

/** The flocks wheeling over their places, moved by their shader alone. */
function createBirds(scene: THREE.Scene, land: Land, u: Skylight, r: () => number, own: Own): Pick<Life, 'settle'> {
  const { places, life: { flocks } } = land.recipe;
  const all = flocks.flatMap((f, k) => {
    const c = afloat(land, places[f.over].x + f.dx, places[f.over].y + f.dy, f.high);
    return Array.from({ length: f.n }, (_, i) => ({ f, c, wide: f.wide * (0.55 + r() * 0.6), speed: (0.32 + r() * 0.1) * (k % 2 ? 1 : -1), phase: (i / f.n) * 2.6 + r() * 0.5 + k, lift: (r() - 0.5) * 0.3 }));
  });
  const g = own(new THREE.InstancedBufferGeometry());
  g.setAttribute('position', bird().attributes.position);
  g.instanceCount = all.length;
  const home = new Float32Array(all.length * 4);
  const ring = new Float32Array(all.length * 4);
  const tint = new Float32Array(all.length * 4);
  const c = new THREE.Color();
  all.forEach((b, i) => {
    home.set([b.c.x, b.c.y + b.lift, b.c.z, b.f.size], i * 4);
    ring.set([b.wide, b.speed, b.phase, r()], i * 4);
    c.set(b.f.color).toArray(tint, i * 4);
    tint[i * 4 + 3] = b.f.moths ? 1 : 0;
  });
  const homes = new THREE.InstancedBufferAttribute(home, 4);
  g.setAttribute('home', homes);
  g.setAttribute('ring', new THREE.InstancedBufferAttribute(ring, 4));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4));
  const birds = new THREE.Mesh(
    g,
    own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: u.uTime, uAwake: u.uAwake, uGlow: u.uGlow, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol },
        vertexShader: /* glsl */ `
uniform float uTime, uAwake, uGlow;
attribute vec4 home, ring; // ring: how wide, how fast, where on it, a number of its own
attribute vec4 tint; // and 1 for a moth: out when lamps are lit, fluttering, pale of itself
varying vec3 vTint;
varying float vLit, vPale;
void main() {
  float a = ring.z + uTime * ring.y;
  // the round is never quite a circle
  float wide = ring.x * (1.0 + 0.22 * sin(a * 1.7 + ring.w * 6.0));
  vec3 at = home.xyz + vec3(cos(a) * wide * 1.35, 0.06 * sin(a * 2.0 + ring.w * 9.0), sin(a) * wide);
  float way = sign(ring.y);
  vec2 head = normalize(vec2(-sin(a) * 1.35, cos(a)) * way);
  // some beats, then a glide
  float beat = max(tint.w, smoothstep(-0.2, 0.5, sin(uTime * 0.8 + ring.w * 30.0)));
  at.y += tint.w * 0.16 * sin(uTime * 2.1 + ring.w * 40.0);
  float span = abs(position.x);
  vec3 p = position;
  p.y += span * (0.12 + beat * 0.62 * sin(uTime * 13.0 + ring.w * 50.0 - span * 1.2));
  // it leans into the turn
  float lean = -0.35 * way;
  p.xy = vec2(p.x * cos(lean) - p.y * sin(lean), p.x * sin(lean) + p.y * cos(lean));
  vec3 q = vec3(p.x * head.y + p.z * head.x, p.y, -p.x * head.x + p.z * head.y);
  vLit = 0.75 + 0.5 * p.y;
  vTint = tint.rgb;
  vPale = tint.w;
  float out_ = tint.w > 0.5 ? uGlow : uAwake;
  float size = home.w * step(ring.w, out_ + 0.001) * step(0.02, out_);
  gl_Position = projectionMatrix * viewMatrix * vec4(at + q * size, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uSunCol, uSkyCol;
varying vec3 vTint;
varying float vLit, vPale;
void main() {
  gl_FragColor = vec4(vTint * (uSunCol * 0.7 + uSkyCol + vPale * 0.5) * vLit, 1.0);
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

export function createLife(scene: THREE.Scene, land: Land, u: Skylight, own: Own): Life {
  const r = rng(404);
  const { life } = land.recipe;
  const birds = createBirds(scene, land, u, r, own);
  const painted = own(paintedMaterial());
  const many = (model: () => THREE.BufferGeometry, n: number) => {
    const it = own(new THREE.InstancedMesh(own(model()), painted, Math.max(1, n)));
    it.count = n;
    it.frustumCulled = false;
    it.receiveShadow = true;
    scene.add(it);
    return it;
  };
  const travellers = life.travellers.map((t) => ({ ...t, all: t.who(land).map((x) => ({ ...x, known: true })) })).map((t) => ({ ...t, it: many(t.model, t.all.length) }));
  const herds = life.herds.map((h) => ({ ...h, all: h.who(land, r).map((x) => ({ ...x, known: true })) })).map((h) => ({ ...h, it: many(h.model, h.all.length) }));
  const sitters = life.sitters.map(({ model, at, turn, size, when }) => {
    const it = new THREE.Mesh(own(model()), painted);
    it.position.copy(onGround(land, ...at));
    it.rotation.y = turn;
    it.scale.setScalar(size);
    it.visible = false;
    scene.add(it);
    return { it, when };
  });
  const total = [...travellers, ...herds].reduce((n, x) => n + x.all.length, 0);
  const shade = own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ map: radialTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false })), Math.max(1, total)));
  shade.count = total;
  shade.renderOrder = 2;
  shade.frustumCulled = false;
  scene.add(shade);

  const tmp = new THREE.Object3D();
  const stand = (it: THREE.InstancedMesh, i: number, x: number, y: number, turn: number, size: number, shadow: number, [w, d]: [number, number]) => {
    tmp.position.copy(afloat(land, x, y));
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
  let done: readonly string[] = [];
  return {
    settle(seen) {
      birds.settle(seen);
      for (const t of travellers) for (const x of t.all) x.known = x.seen.every((p) => seen.includes(p));
      for (const h of herds) for (const x of h.all) x.known = seen.includes(x.seen);
    },
    after(facts) {
      done = facts;
      for (const s of sitters) s.it.visible = facts.includes(s.when);
    },
    update(time) {
      const day = byDay();
      let shadow = 0;
      const there = (x: { known: boolean; when?: string }) => x.known && (!x.when || done.includes(x.when));
      for (const { all, it, speed, halt, aside, size, shade: under } of travellers) {
        all.forEach((who, i) => {
          // there and back again, with a halt at each end
          const { line } = who;
          const n = line.length - 1;
          const trip = n / 3 / speed;
          const t = (time / (trip + 5) + i * 0.63) % 2;
          const out = t < 1;
          const f = Math.min(1, ((out ? t : t - 1) * (trip + 5)) / trip);
          const k = halt + (out ? f : 1 - f) * (1 - 2 * halt);
          const j = Math.min(n - 1, Math.floor(k * n));
          const [a, b] = [line[j], line[j + 1]];
          const s = out ? 1 : -1;
          const [dx, dy] = [(b[0] - a[0]) * s, (b[1] - a[1]) * s];
          const len = Math.hypot(dx, dy) || 1;
          // each keeps to its own side
          const [x, y] = [a[0] + (b[0] - a[0]) * (k * n - j) - (dy / len) * aside, a[1] + (b[1] - a[1]) * (k * n - j) + (dx / len) * aside];
          stand(it, i, x, y, Math.atan2(dx, dy), there(who) ? size * day : 0, shadow++, under);
        });
        it.instanceMatrix.needsUpdate = true;
      }
      for (const { all, it, roam, shade: under } of herds) {
        all.forEach((p, i) => {
          // a few steps, a long meal
          const t = time * 0.05 + p.a;
          const k = Math.floor(t);
          const walk = smoothstep(0, 0.22, t - k);
          const at = (q: number): Pt => [p.x + Math.sin(q * 2.1 + p.a * 3) * 0.6 * roam, p.y + Math.cos(q * 1.7 + p.a * 5) * 0.45 * roam];
          const [a, b] = [at(k), at(k + 1)];
          stand(it, i, a[0] + (b[0] - a[0]) * walk, a[1] + (b[1] - a[1]) * walk, Math.atan2(b[0] - a[0], b[1] - a[1]), there(p) ? p.s : 0, shadow++, under);
        });
        it.instanceMatrix.needsUpdate = true;
      }
      shade.instanceMatrix.needsUpdate = true;
    },
  };
}
