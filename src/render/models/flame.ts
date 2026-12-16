// Reusable animated flames for torches, braziers and candles.
//
// Every flame of a prop lives in ONE mesh: each flame is a single quad whose
// corners are expanded in the vertex shader around its own centre, aligned with
// the projection of world-up on the screen (so it always reads as a flame from
// the tabletop camera and keeps rising straight up). The fragment shader draws a
// noise-scrolled teardrop with a hot core, additive and HDR (pairs with bloom).
// A small emissive core (merged spheres) gives the bloom pass a stable hotspot.
//
// One shared ShaderMaterial per style; all flames share one time uniform, and
// each flame gets its own phase from a per-flame seed.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowMaterial } from '../materials';

export type FlameStyle = 'ember' | 'blue' | 'violet' | 'green';

export interface FlameSpec {
  /** Base of the flame (the wick / the coals), in the prop's local space. */
  x: number;
  y: number;
  z: number;
  /** Width and height of the flame in local units. */
  w: number;
  h: number;
  seed?: number;
}

export interface FlameSet {
  object: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

/** core, mid, outer, tip (sRGB). */
const PALETTE: Record<FlameStyle, [string, string, string, string]> = {
  ember: ['#fff3d2', '#ffb347', '#ff6a1a', '#6e1204'],
  blue: ['#eef8ff', '#7fb8ff', '#2f63ff', '#0b1660'],
  violet: ['#f6eaff', '#b48cff', '#6a34ff', '#22064e'],
  green: ['#efffe0', '#8dff6a', '#22a83c', '#053310'],
};

const timeUniform = { value: 0 };
let motionScale = 1;
const materials = new Map<FlameStyle, THREE.ShaderMaterial>();

/** Reduced motion: flames keep burning but flicker and sway far less. */
export function setFlameMotion(reduced: boolean) {
  motionScale = reduced ? 0.25 : 1;
}

/** Advance every flame (idempotent per frame; any prop may call it). */
export function tickFlames(time: number) {
  timeUniform.value = time * motionScale;
}

/** Same flicker curve the shader uses, for driving the scene's pooled lights (≈0.75..1.05). */
export function flameFlicker(time: number, seed = 0): number {
  const t = time * motionScale + seed * 17;
  return 0.86 + 0.08 * Math.sin(t * 11.3) + 0.06 * Math.sin(t * 23.7 + 1.3) + 0.05 * Math.sin(t * 3.1);
}

const VERT = /* glsl */ `
attribute vec3 aCenter;
attribute vec2 aCorner;
attribute vec2 aSize;
attribute float aSeed;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
varying float vFlick;
void main() {
  vec4 wc = modelMatrix * vec4(aCenter, 1.0);
  float sc = length(modelMatrix[1].xyz);
  vec3 v = cameraPosition - wc.xyz;
  float vl = length(v);
  v = vl > 1e-4 ? v / vl : vec3(0.0, 0.0, 1.0);
  vec3 right = cross(vec3(0.0, 1.0, 0.0), v);
  float rl = length(right);
  right = rl > 1e-3 ? right / rl : vec3(1.0, 0.0, 0.0);
  vec3 up = normalize(cross(v, right));
  float t = uTime + aSeed * 17.0;
  float flick = 0.86 + 0.08 * sin(t * 11.3) + 0.06 * sin(t * 23.7 + 1.3);
  float h = aSize.y * sc * (0.9 + 0.12 * sin(t * 6.1) * sin(t * 2.3) + 0.04 * sin(t * 13.7));
  float k = max(aCorner.y, 0.0);
  float sway = (sin(t * 3.3) * 0.1 + sin(t * 7.9 + 2.0) * 0.05) * k * k;
  vec3 p = wc.xyz
    + right * (aCorner.x * aSize.x * sc + sway * h)
    + up * (aCorner.y * h)
    + v * (0.35 * aSize.x * sc);
  vUv = vec2(aCorner.x * 2.0, aCorner.y);
  vSeed = aSeed;
  vFlick = flick;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uCore;
uniform vec3 uMid;
uniform vec3 uOuter;
uniform vec3 uTip;
uniform float uIntensity;
varying vec2 vUv;
varying float vSeed;
varying float vFlick;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; }
  return s;
}
void main() {
  float y = vUv.y;
  float t = uTime + vSeed * 13.0;
  vec2 q = vec2(vUv.x * 1.3, y * 2.4 - t * 2.7) + vSeed * 7.0;
  float n = fbm(q);
  float n2 = fbm(q * 2.2 + vec2(3.1, -t * 1.4));
  float yy = clamp(y, 0.0, 1.0);
  // teardrop profile, widest around y = 0.25
  float prof = sqrt(clamp(yy * 4.0, 0.0, 1.0)) * (1.0 - smoothstep(0.12, 1.0, yy)) + 0.06 * (1.0 - yy);
  float x = vUv.x + (n - 0.5) * 0.6 * yy;
  float d = abs(x) / max(prof, 1e-3);
  float body = 1.0 - smoothstep(0.5, 1.0, d);
  float top = 1.0 - smoothstep(0.4, 0.95, yy + (n2 - 0.5) * 0.4);
  float bottom = smoothstep(-0.12, 0.04, y);
  float a = body * top * bottom;
  if (a < 0.004) discard;
  float heat = clamp((1.0 - d) * (1.05 - yy * 0.85) + (n2 - 0.5) * 0.25, 0.0, 1.0);
  vec3 col = mix(uTip, uOuter, smoothstep(0.0, 0.3, heat));
  col = mix(col, uMid, smoothstep(0.3, 0.6, heat));
  col = mix(col, uCore, smoothstep(0.62, 0.92, heat));
  // a faint cold root at the very base, like a real wick flame
  col = mix(col, uTip * 0.6 + vec3(0.05, 0.08, 0.25), (1.0 - smoothstep(0.0, 0.12, y)) * 0.5);
  gl_FragColor = vec4(col * uIntensity * vFlick, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Shared additive flame material for a style (never dispose it from a prop). */
export function flameMaterial(style: FlameStyle = 'ember'): THREE.ShaderMaterial {
  const hit = materials.get(style);
  if (hit) return hit;
  const [core, mid, outer, tip] = PALETTE[style];
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uCore: { value: new THREE.Color(core) },
      uMid: { value: new THREE.Color(mid) },
      uOuter: { value: new THREE.Color(outer) },
      uTip: { value: new THREE.Color(tip) },
      uIntensity: { value: style === 'ember' ? 2.6 : 2.2 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  materials.set(style, m);
  return m;
}

/** Hex of the flame's mid tone (for light anchors). */
export function flameColor(style: FlameStyle = 'ember'): number {
  return new THREE.Color(PALETTE[style][1]).getHex();
}

/** Geometry with one quad per flame (owned by the caller). */
export function flameGeometry(specs: FlameSpec[]): THREE.BufferGeometry {
  const n = specs.length;
  const pos = new Float32Array(n * 4 * 3);
  const center = new Float32Array(n * 4 * 3);
  const corner = new Float32Array(n * 4 * 2);
  const size = new Float32Array(n * 4 * 2);
  const seed = new Float32Array(n * 4);
  const index: number[] = [];
  const C: Array<[number, number]> = [
    [-0.5, -0.12],
    [0.5, -0.12],
    [0.5, 1],
    [-0.5, 1],
  ];
  specs.forEach((s, i) => {
    const sd = s.seed ?? i * 0.371 + s.x * 3.1 + s.z * 5.7;
    for (let k = 0; k < 4; k++) {
      const j = i * 4 + k;
      // approximate positions only matter for bounds / culling
      pos[j * 3] = s.x + C[k][0] * s.w;
      pos[j * 3 + 1] = s.y + C[k][1] * s.h * 1.2;
      pos[j * 3 + 2] = s.z + C[k][0] * s.w;
      center[j * 3] = s.x;
      center[j * 3 + 1] = s.y;
      center[j * 3 + 2] = s.z;
      corner[j * 2] = C[k][0];
      corner[j * 2 + 1] = C[k][1];
      size[j * 2] = s.w;
      size[j * 2 + 1] = s.h;
      seed[j] = sd;
    }
    const b = i * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 2));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setIndex(index);
  g.computeBoundingBox();
  g.boundingBox!.expandByScalar(0.25);
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.2;
  return g;
}

/**
 * A set of flames rendered in one draw call (+ one for the emissive cores).
 * `update(time)` advances the shared flame clock.
 */
export function createFlames(specs: FlameSpec[], style: FlameStyle = 'ember', opts: { core?: boolean } = {}): FlameSet {
  const object = new THREE.Group();
  object.name = 'flames';
  const geos: THREE.BufferGeometry[] = [];
  const g = flameGeometry(specs);
  geos.push(g);
  const mesh = new THREE.Mesh(g, flameMaterial(style));
  mesh.renderOrder = 10;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = true;
  object.add(mesh);
  if (opts.core !== false && specs.length) {
    const cores = specs.map((s) => {
      const r = Math.min(s.w * 0.2, s.h * 0.12);
      const c = new THREE.SphereGeometry(r, 8, 6);
      c.scale(1, 1.6, 1);
      c.translate(s.x, s.y + s.h * 0.16, s.z);
      return c;
    });
    const merged = mergeGeometries(cores, false);
    cores.forEach((c) => c.dispose());
    if (merged) {
      geos.push(merged);
      const core = new THREE.Mesh(merged, glowMaterial(PALETTE[style][1], 4));
      core.castShadow = false;
      core.receiveShadow = false;
      object.add(core);
    }
  }
  excludeFromOverride(object);
  return {
    object,
    update(time: number) {
      tickFlames(time);
    },
    dispose() {
      geos.forEach((x) => x.dispose());
      object.removeFromParent();
    },
  };
}

/**
 * Keep additive/transparent cards (flames, halos, light shafts, cloth cut-outs)
 * out of override-material passes such as GTAO's depth/normal pass, which would
 * otherwise see them as solid quads and darken a square around them. While an
 * override material is active the object is drawn with a zero-scale matrix.
 * Also sets userData.noAO for passes that look for it.
 */
export function excludeFromOverride(obj: THREE.Object3D) {
  const saved = new THREE.Matrix4();
  obj.traverse((o) => {
    const r = o as THREE.Mesh;
    if (!(r.isMesh || (o as THREE.Sprite).isSprite)) return;
    o.userData.noAO = true;
    let hidden = false;
    o.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => {
      if (material !== r.material) {
        saved.copy(o.matrixWorld);
        o.matrixWorld.makeScale(0, 0, 0);
        hidden = true;
      }
    };
    o.onAfterRender = () => {
      if (hidden) {
        o.matrixWorld.copy(saved);
        hidden = false;
      }
    };
  });
}

/** Free the shared flame materials (teardown only). */
export function disposeFlameMaterials() {
  materials.forEach((m) => m.dispose());
  materials.clear();
}
