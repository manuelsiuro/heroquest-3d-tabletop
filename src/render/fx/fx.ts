// Spell, combat, trap and ambient bursts for the board.
//
// Built from four reusable pieces:
//  - two particle pools (additive for fire/sparks/magic, normal for smoke/dust/leaves),
//  - flat or camera-facing "ring" quads with a procedural shader (shock rings, fire
//    rings, rune circles, a portal, soft glow discs),
//  - camera-facing ribbons (lightning, wind streaks),
//  - a few small owned meshes (fireball core, ice crystals, ice dome, veil, arrows, spears),
// plus a pool of at most three point lights for flashes (none at 'low').
//
// Every public call returns the length of its main moment in seconds (for projectiles:
// travel time plus a short impact beat); smoke and embers may linger a little longer.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clothMaterial, leatherMaterial, metalMaterial, woodMaterial } from '../materials';
import type { BurstKind, FxSystem, Quality, SpellVisual } from '../types';
import { ParticlePool, Rate, Shape, type ParticleDef } from './particles';

type V3 = THREE.Vector3;
type RGB = readonly [number, number, number];

// ------------------------------------------------------------------ palette (linear, HDR)

function L(hex: string, k = 1): RGB {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

const FIRE_HOT = L('#fff1c4', 7);
const FIRE = L('#ffb347', 5);
const EMBER = L('#ff7a2a', 4);
const FIRE_DEEP = L('#d23a0c', 1.4);
// Large overlapping additive flame sprites need far less energy than sparks.
const FLAME_HOT = L('#ffd99a', 1.5);
const FLAME = L('#ff9a40', 1.1);
const FLAME_DEEP = L('#b02a06', 0.5);
const SMOKE = L('#4a4038', 1);
const SMOKE_END = L('#1c1816', 1);
const ASH = L('#8d857c', 1);
const ASH_DARK = L('#3a3530', 1);
const FROST_CORE = L('#eaf7ff', 5);
const FROST = L('#7fb8ff', 3);
const FROST_DEEP = L('#3a6fd8', 1.2);
const MIST = L('#d6ecff', 1);
const MIST_GLOW = L('#9cc8ff', 0.6);
const STORM_CORE = L('#f4f2ff', 7);
const STORM = L('#9db8ff', 3);
const STORM_VIOLET = L('#b48cff', 2.5);
const BOLT_TINT = L('#7f9cff', 1.7);
const WIND = L('#e4edf5', 0.9);
const GROVE = L('#9be36b', 3);
const GROVE_GOLD = L('#ffe08a', 4);
const GROVE_DEEP = L('#3f9e4a', 1.2);
const PETAL = L('#ffd6df', 1);
const PETAL_GOLD = L('#ffe7a8', 1);
const LEAF = L('#5fa83a', 0.9);
const LEAF2 = L('#b7cf4a', 0.9);
const GOLD = L('#ffd36b', 5);
const GOLD_DEEP = L('#c98a1a', 2);
const BLOOD = L('#6a1a12', 1);
const BLOOD_END = L('#260b08', 1);
const DUST = L('#9a8a74', 0.85);
const DUST_END = L('#5c5246', 0.7);
const STONE = L('#4f4840', 0.9);
const PARRY = L('#e6f3ff', 6);
const PARRY_BLUE = L('#7fb8ff', 3);
const HIT_RING = L('#ffd8b0', 2.5);
const VIOLET = L('#b48cff', 3.5);
const VIOLET_DEEP = L('#4a1f7a', 1);
const VOID_ASH = L('#1d1424', 1);
const SEAL = L('#7fb8ff', 3.5);
const SEAL_CORE = L('#e0f0ff', 5);
const CONF_GOLD = L('#e8b64a', 1.1);
const CONF_EMBER = L('#e0602a', 1.1);
const CRIT = L('#ff9a2a', 4);
const CRIT_HOT = L('#fff0c8', 9);
const CRIT_RED = L('#ff3a1a', 3);
const GLINT = L('#fff6d8', 8);
const GLASS = L('#ffe2b8', 2.4);
const SMOKE_DARK = L('#2a2624', 1);
const SMOKE_GREY = L('#4c4844', 1);

// ------------------------------------------------------------------ small math

/** Reduced motion: flash lights hold steady instead of flickering. */
let steadyFlashes = false;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = (x: number) => clamp01(x) * clamp01(x);
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = clamp01(x) - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
};
/** 0→1 in [a, a+fi], 1 until b-fo, →0 at b. */
const envelope = (t: number, a: number, fi: number, b: number, fo: number) =>
  clamp01((t - a) / fi) * clamp01((b - t) / fo);

const UP = new THREE.Vector3(0, 1, 0);
const LIGHT_SCALE = 0.55;
/** Rings cover many pixels: keep their energy well below the sparks'. */
const RING_GAIN = 0.5;
const _flashPos = new THREE.Vector3();
const AXIS_Z = new THREE.Vector3(0, 0, 1);

function ground(at: V3) {
  return Math.max(0, at.y - 0.5);
}

const _d = new THREE.Vector3();
function randomDir(out: V3) {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return out.set(s * Math.cos(a), u, s * Math.sin(a));
}

/** Low-poly hemisphere with jittered vertices (crystalline facets) and a flat base ring at y = 0. */
function domeGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 11, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Jitter keyed by position so seam duplicates move together.
    const h = Math.sin(Math.round(v.x * 97) * 12.9898 + Math.round(v.z * 97) * 78.233 + Math.round(v.y * 97) * 37.719) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) - 0.5) * 0.12;
    if (v.y > 1e-3) v.multiplyScalar(k);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// ------------------------------------------------------------------ shaders

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
`;
const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha, uR, uW, uTime, uStyle, uSeed;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  float ang = atan(p.y, p.x);
  float a = 0.0;
  vec3 col = uColor;
  int style = int(uStyle + 0.5);
  if (style == 0) {
    float x = (d - uR) / max(uW, 1e-3);
    a = exp(-x * x * 2.0) + smoothstep(uR, uR * 0.2, d) * 0.05;
  } else if (style == 1) {
    float n = vnoise(vec2(ang * 5.0 + uSeed, d * 7.0 - uTime * 4.0));
    float n2 = vnoise(vec2(ang * 13.0 - uSeed, d * 13.0 - uTime * 7.0));
    float x = (d - uR + (n - 0.5) * uW * 1.4) / max(uW, 1e-3);
    float ring = exp(-x * x * 1.4);
    float tongues = smoothstep(0.45, 1.0, n2) * smoothstep(uR + uW * 2.5, uR - uW, d) * step(uR - uW * 1.5, d);
    a = ring * (0.55 + 0.8 * n) + tongues * 0.7 + smoothstep(uR, 0.0, d) * 0.08;
    col = mix(uColor * vec3(1.0, 0.32, 0.1) * 0.55, uColor * 1.25, clamp(n * ring + n2 * 0.3, 0.0, 1.0));
  } else if (style == 2) {
    float rr = ang / 6.28318 + 0.5 + uTime * 0.05;
    float outer = exp(-pow((d - uR) / (uW * 0.22), 2.0));
    float inner = exp(-pow((d - uR * 0.8) / (uW * 0.18), 2.0));
    float band = step(uR * 0.8, d) * step(d, uR);
    float seg = floor(rr * 30.0);
    float lc = fract(rr * 30.0);
    float h = hash(vec2(seg, uSeed));
    float h2 = hash(vec2(seg + 7.0, uSeed));
    float rmid = uR * (0.84 + 0.12 * h2);
    float tick = step(abs(lc - 0.5), 0.06 + 0.05 * h) * step(0.3, h);
    float arc = step(abs(d - rmid), uW * 0.07) * step(abs(lc - 0.5), 0.36) * step(0.55, h2);
    float dotm = step(length(vec2((lc - 0.5) * 6.28318 * d / 30.0, d - uR * 0.9)), uW * 0.11) * step(h, 0.3);
    float glyph = band * clamp(tick + arc + dotm, 0.0, 1.0);
    float fill = smoothstep(uR * 0.8, 0.0, d) * 0.12;
    a = outer + inner * 0.8 + glyph * 0.95 + fill;
  } else if (style == 3) {
    float swirl = 0.5 + 0.5 * sin(ang * 3.0 + d * 14.0 / max(uR, 0.1) - uTime * 5.0);
    float disc = smoothstep(uR, uR * 0.72, d);
    float rim = exp(-pow((d - uR * 0.9) / max(uW * 0.6, 1e-3), 2.0));
    col = mix(vec3(0.006, 0.0, 0.014), uColor * 0.18, pow(swirl, 2.0) * smoothstep(0.1 * uR, uR, d)) + uColor * rim * 1.6;
    a = max(disc * (0.8 + 0.2 * swirl), rim);
  } else {
    a = exp(-pow(d / max(uR, 1e-3), 2.0) * 3.0);
  }
  a *= uAlpha * smoothstep(1.0, 0.94, d);
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  ${OUT}
}
`;

const CORE_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vP = position;
  gl_Position = projectionMatrix * mv;
}
`;
const CORE_FRAG = /* glsl */ `
uniform vec3 uColor, uCore;
uniform float uAlpha, uTime;
varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main() {
  float f = max(dot(normalize(vN), normalize(vV)), 0.0);
  float n = vnoise(vP.xy * 3.5 + vec2(uTime * 5.0, -uTime * 3.0)) * 0.6 + vnoise(vP.zy * 6.0 - uTime * 6.0) * 0.4;
  vec3 col = mix(uColor, uCore, pow(f, 2.5)) * (0.65 + 0.7 * n);
  float a = pow(f, 1.3) * uAlpha;
  gl_FragColor = vec4(col, a);
  ${OUT}
}
`;

const DOME_VERT = /* glsl */ `
varying vec3 vLocal; varying vec3 vView;
void main() {
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;
const DOME_FRAG = /* glsl */ `
uniform vec3 uColor, uRim;
uniform float uAlpha, uTime, uSweep;
varying vec3 vLocal; varying vec3 vView;
${NOISE}
void main() {
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  vec3 nl = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  vec3 v = normalize(-vView);
  float f = abs(dot(n, v));
  float rim = pow(1.0 - f, 2.2);
  float h = hash(floor(nl.xz * 23.0 + nl.y * 11.0));
  float glint = pow(max(0.0, sin(uTime * 3.0 + h * 40.0)), 18.0);
  float band = exp(-pow((vLocal.y - uSweep) * 6.0, 2.0));
  float foot = smoothstep(0.1, 0.0, vLocal.y);
  vec3 col = uColor * (0.3 + 0.5 * h) + uRim * (rim * 1.1 + band * 0.6 + glint * 1.4 + foot * 0.6);
  float a = (0.08 + 0.1 * h + rim * 0.5 + band * 0.22 + glint * 0.4 + foot * 0.3) * uAlpha;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  ${OUT}
}
`;

const VEIL_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;
const VEIL_FRAG = /* glsl */ `
uniform vec3 uColor, uColor2;
uniform float uAlpha, uTime, uSweep;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE}
void main() {
  float n1 = vnoise(vec2(vUv.x * 16.0, vUv.y * 2.5 - uTime * 1.2));
  float n2 = vnoise(vec2(vUv.x * 37.0 + 5.0, vUv.y * 5.0 - uTime * 2.4));
  float streams = pow(n1, 3.0) * 1.1 + pow(n2, 4.0) * 1.0;
  float vfade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.4, vUv.y);
  float f = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - f, 1.5);
  float sweep = exp(-pow((vUv.y - uSweep) * 7.0, 2.0));
  float a = (streams + rim * 0.3 + 0.05 + sweep * 0.5) * vfade * uAlpha;
  vec3 col = mix(uColor, uColor2, clamp(n2 * 1.3 + sweep * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
  ${OUT}
}
`;

const RIBBON_VERT = /* glsl */ `
attribute vec3 aUv; attribute vec4 aColor;
varying vec3 vUv; varying vec4 vColor;
void main() { vUv = aUv; vColor = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const RIBBON_FRAG = /* glsl */ `
varying vec3 vUv; varying vec4 vColor;
void main() {
  float y = vUv.y;
  float core = exp(-y * y * 40.0);
  float glow = exp(-y * y * 4.0) * (1.0 - smoothstep(0.85, 1.0, abs(y)));
  float k = mix(glow, glow * 0.35 + core * 2.5, vUv.z);
  float m = max(vColor.r, max(vColor.g, vColor.b));
  vec3 col = mix(vColor.rgb, vec3(m), core * vUv.z * 0.6) * k;
  if (vColor.a * k < 0.002) discard;
  gl_FragColor = vec4(col, vColor.a);
  ${OUT}
}
`;

// ------------------------------------------------------------------ ribbons

/** A camera-facing strip through a polyline; positions rebuilt on the CPU. */
class Ribbon {
  readonly mesh: THREE.Mesh;
  readonly n: number;
  /** Polyline points (n × xyz), widths and alphas per point; fill then call build(). */
  readonly pts: Float32Array;
  readonly width: Float32Array;
  readonly alpha: Float32Array;
  private pos: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;
  private geom: THREE.BufferGeometry;

  constructor(n: number, mat: THREE.Material, core: number) {
    this.n = n;
    this.pts = new Float32Array(n * 3);
    this.width = new Float32Array(n).fill(0.1);
    this.alpha = new Float32Array(n).fill(1);
    this.pos = new Float32Array(n * 2 * 3);
    this.uv = new Float32Array(n * 2 * 3);
    this.col = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      this.uv.set([u, -1, core, u, 1, core], i * 6);
    }
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geom = new THREE.BufferGeometry();
    this.geom.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geom.setAttribute('aUv', new THREE.BufferAttribute(this.uv, 3));
    this.geom.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geom.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geom, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
  }

  build(cam: V3, c: RGB, alphaMul = 1) {
    const { pts, n } = this;
    const t = new THREE.Vector3();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      t.set(pts[b * 3] - pts[a * 3], pts[b * 3 + 1] - pts[a * 3 + 1], pts[b * 3 + 2] - pts[a * 3 + 2]);
      const px = pts[i * 3];
      const py = pts[i * 3 + 1];
      const pz = pts[i * 3 + 2];
      v.set(cam.x - px, cam.y - py, cam.z - pz);
      s.crossVectors(t, v);
      const len = s.length();
      if (len < 1e-6) s.set(0, 1, 0);
      else s.multiplyScalar(1 / len);
      s.multiplyScalar(this.width[i] * 0.5);
      this.pos[i * 6] = px - s.x;
      this.pos[i * 6 + 1] = py - s.y;
      this.pos[i * 6 + 2] = pz - s.z;
      this.pos[i * 6 + 3] = px + s.x;
      this.pos[i * 6 + 4] = py + s.y;
      this.pos[i * 6 + 5] = pz + s.z;
      const al = this.alpha[i] * alphaMul;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 4;
        this.col[o] = c[0];
        this.col[o + 1] = c[1];
        this.col[o + 2] = c[2];
        this.col[o + 3] = al;
      }
    }
    this.geom.attributes.position.needsUpdate = true;
    this.geom.attributes.aColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geom.dispose();
  }
}

/** Midpoint-displacement jagged line from a to b into out (n = 2^k + 1 points). */
function jagged(out: Float32Array, n: number, a: V3, b: V3, amp: number) {
  out[0] = a.x;
  out[1] = a.y;
  out[2] = a.z;
  out[(n - 1) * 3] = b.x;
  out[(n - 1) * 3 + 1] = b.y;
  out[(n - 1) * 3 + 2] = b.z;
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length() || 1;
  dir.multiplyScalar(1 / len);
  const perp = new THREE.Vector3();
  const sub = (i0: number, i1: number, h: number) => {
    if (i1 - i0 < 2) return;
    const m = (i0 + i1) >> 1;
    randomDir(perp);
    perp.addScaledVector(dir, -perp.dot(dir)).normalize();
    const k = (Math.random() * 2 - 1) * h;
    for (let c = 0; c < 3; c++) out[m * 3 + c] = (out[i0 * 3 + c] + out[i1 * 3 + c]) * 0.5 + perp.getComponent(c) * k;
    sub(i0, m, h * 0.55);
    sub(m, i1, h * 0.55);
  };
  sub(0, n - 1, amp * len);
}

// ------------------------------------------------------------------ flash lights

interface FlashState {
  peak: number;
  t: number;
  dur: number;
  hold: number;
  flicker: number;
  follow: V3 | null;
}

class FlashLights {
  readonly lights: THREE.PointLight[] = [];
  private st: FlashState[] = [];

  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 6, 2);
      l.castShadow = false;
      l.name = `fx-flash-${i}`;
      this.lights.push(l);
      this.st.push({ peak: 0, t: 1, dur: 0, hold: 0, flicker: 0, follow: null });
    }
  }

  flash(at: V3, color: number, peak: number, dur: number, opts: { hold?: number; flicker?: number; follow?: V3 } = {}) {
    if (!this.lights.length) return;
    let best = 0;
    let bestI = Infinity;
    for (let i = 0; i < this.lights.length; i++) {
      const s = this.st[i];
      const idle = s.t >= s.dur;
      const v = idle ? -1 : this.lights[i].intensity;
      if (v < bestI) {
        bestI = v;
        best = i;
      }
    }
    const l = this.lights[best];
    l.color.setHex(color);
    l.position.copy(at);
    l.distance = 3 + Math.sqrt(peak) * 1.2;
    this.st[best] = { peak, t: 0, dur, hold: opts.hold ?? 0, flicker: opts.flicker ?? 0, follow: opts.follow ?? null };
  }

  update(dt: number) {
    for (let i = 0; i < this.lights.length; i++) {
      const s = this.st[i];
      const l = this.lights[i];
      if (s.t >= s.dur) {
        l.intensity = 0;
        continue;
      }
      s.t += dt;
      if (s.follow) l.position.copy(s.follow);
      const attack = clamp01(s.t / 0.04);
      const decay = s.t < s.hold ? 1 : Math.pow(1 - clamp01((s.t - s.hold) / Math.max(0.01, s.dur - s.hold)), 2);
      const fl = s.flicker > 0 && !steadyFlashes ? 1 - s.flicker * Math.random() : 1;
      l.intensity = s.peak * attack * decay * fl;
    }
  }

  dispose() {
    for (const l of this.lights) {
      l.removeFromParent();
      l.dispose();
    }
  }
}

// ------------------------------------------------------------------ the system

type Tick = (t: number, dt: number) => boolean;
interface Running {
  t: number;
  tick: Tick;
  end?: () => void;
}

type RingStyle = 'soft' | 'fire' | 'rune' | 'portal' | 'disc';
const RING_STYLE: Record<RingStyle, number> = { soft: 0, fire: 1, rune: 2, portal: 3, disc: 4 };

interface RingOpts {
  style: RingStyle;
  color: RGB;
  r0: number;
  r1: number;
  dur: number;
  width?: number;
  alpha?: number;
  /** Seconds to fade in / fraction of dur spent fading out. */
  fadeIn?: number;
  fadeOut?: number;
  billboard?: boolean;
  /** Override the ground height for flat rings. */
  y?: number;
  delay?: number;
  ease?: (x: number) => number;
}

interface BurstOpts {
  pool: 'add' | 'norm';
  count: number;
  at: V3;
  /** Position jitter radius (sphere) or, with `disc`, horizontal radius. */
  spread?: number;
  disc?: boolean;
  dir?: 'sphere' | 'hemi' | 'up' | 'ring' | 'screen';
  /** Half-angle (rad) of the 'up' cone. */
  cone?: number;
  speed: [number, number];
  vy?: number;
  life: [number, number];
  size: [number, number];
  /** End size multiplier. */
  grow?: number;
  c0: RGB | readonly RGB[];
  c1?: RGB;
  alpha?: number;
  gravity?: number;
  drag?: number;
  shape?: Shape;
  fadeIn?: number;
  fadeOut?: number;
  flicker?: number;
  rotVel?: number;
  stretch?: number;
  spin?: number;
  radial?: number;
}

class Fx implements FxSystem {
  private root = new THREE.Group();
  private add: ParticlePool;
  private norm: ParticlePool;
  private lights: FlashLights;
  private running: Running[] = [];
  private quality: Quality;
  private mul = 1;
  private reduced = false;
  private cam = new THREE.Vector3(0, 14, 12);
  private uTime = { value: 0 };

  // owned resources
  private ringFlat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private ringBill = new THREE.PlaneGeometry(2, 2);
  private sphere = new THREE.SphereGeometry(1, 18, 14);
  private crystal: THREE.LatheGeometry;
  private dome = domeGeometry();
  private veil = new THREE.CylinderGeometry(0.5, 0.42, 1.25, 40, 1, true).translate(0, 0.625, 0);
  private ringAdd: THREE.ShaderMaterial;
  private ringNorm: THREE.ShaderMaterial;
  private coreMat: THREE.ShaderMaterial;
  private domeMat: THREE.ShaderMaterial;
  private veilMat: THREE.ShaderMaterial;
  private ribbonMat: THREE.ShaderMaterial;
  private iceMat: THREE.MeshStandardMaterial;
  private arrowGeo: THREE.BufferGeometry[] | null = null;
  private boltGeo: THREE.BufferGeometry[] | null = null;
  private spearGeo: THREE.BufferGeometry | null = null;

  constructor(private scene: THREE.Scene, quality: Quality) {
    this.root.name = 'fx';
    this.root.userData.noAO = true; // see post.ts: excluded from the GTAO depth/normal pass
    scene.add(this.root);
    this.add = new ParticlePool(5000, 'add');
    this.norm = new ParticlePool(2500, 'normal');
    this.root.add(this.norm.points, this.add.points);
    this.add.onCamera = (c) => this.cam.setFromMatrixPosition(c.matrixWorld);
    this.lights = new FlashLights(3);
    this.quality = quality;

    const mk = (vs: string, fs: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending, side: THREE.Side = THREE.DoubleSide) =>
      new THREE.ShaderMaterial({
        vertexShader: vs,
        fragmentShader: fs,
        uniforms: { ...uniforms, uTime: this.uTime },
        transparent: true,
        depthWrite: false,
        blending,
        side,
      });
    const ringU = () => ({
      uColor: { value: new THREE.Vector3(1, 1, 1) },
      uAlpha: { value: 1 },
      uR: { value: 0.5 },
      uW: { value: 0.1 },
      uStyle: { value: 0 },
      uSeed: { value: 0 },
    });
    this.ringAdd = mk(RING_VERT, RING_FRAG, ringU(), THREE.AdditiveBlending);
    this.ringNorm = mk(RING_VERT, RING_FRAG, ringU(), THREE.NormalBlending);
    this.coreMat = mk(
      CORE_VERT,
      CORE_FRAG,
      { uColor: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }, uAlpha: { value: 1 } },
      THREE.AdditiveBlending,
      THREE.FrontSide,
    );
    this.domeMat = mk(
      DOME_VERT,
      DOME_FRAG,
      {
        uColor: { value: new THREE.Vector3(...L('#6fa8e8', 0.5)) },
        uRim: { value: new THREE.Vector3(...L('#bfe0ff', 1.15)) },
        uAlpha: { value: 1 },
        uSweep: { value: 0 },
      },
      THREE.NormalBlending,
    );
    this.veilMat = mk(
      VEIL_VERT,
      VEIL_FRAG,
      {
        uColor: { value: new THREE.Vector3(...L('#5fcf5a', 0.55)) },
        uColor2: { value: new THREE.Vector3(...L('#e6f29a', 0.9)) },
        uAlpha: { value: 1 },
        uSweep: { value: 0 },
      },
      THREE.AdditiveBlending,
    );
    this.ribbonMat = new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    this.iceMat = new THREE.MeshStandardMaterial({
      color: '#cfeaff',
      roughness: 0.08,
      metalness: 0.1,
      emissive: '#2f6fd0',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.82,
      flatShading: true,
    });
    this.iceMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.55, 0.85, 1.0) * 3.2 * pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.0);`,
      );
    };
    this.iceMat.customProgramCacheKey = () => 'fx-ice-rim';

    this.crystal = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, -0.02),
        new THREE.Vector2(0.07, 0.05),
        new THREE.Vector2(0.1, 0.3),
        new THREE.Vector2(0.075, 0.72),
        new THREE.Vector2(0, 1),
      ],
      6,
    );

    this.setQuality(quality);
  }

  // ---------------------------------------------------------------- plumbing

  private n(k: number) {
    return Math.max(1, Math.round(k * this.mul));
  }

  /** Reduced motion: the newer effects (loot, crits, belt items) emit about half as many particles. */
  private lite(k: number) {
    return this.reduced ? Math.max(1, Math.round(k * 0.5)) : k;
  }

  private run(tick: Tick, end?: () => void) {
    this.running.push({ t: 0, tick, end });
  }

  private after(delay: number, fn: () => void) {
    this.run((t) => {
      if (t < delay) return true;
      fn();
      return false;
    });
  }

  private col(d: ParticleDef, c0: RGB, c1: RGB) {
    d.r0 = c0[0];
    d.g0 = c0[1];
    d.b0 = c0[2];
    d.r1 = c1[0];
    d.g1 = c1[1];
    d.b1 = c1[2];
  }

  private burstP(o: BurstOpts) {
    const pool = o.pool === 'add' ? this.add : this.norm;
    const count = this.n(o.count);
    const dir = new THREE.Vector3();
    const camDir = new THREE.Vector3().subVectors(this.cam, o.at).normalize();
    const bx = new THREE.Vector3().crossVectors(camDir, UP).normalize();
    const by = new THREE.Vector3().crossVectors(bx, camDir).normalize();
    for (let i = 0; i < count; i++) {
      const d = pool.def();
      const sp = o.spread ?? 0;
      if (o.disc) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * sp;
        d.x = o.at.x + Math.cos(a) * r;
        d.y = o.at.y;
        d.z = o.at.z + Math.sin(a) * r;
      } else {
        randomDir(_d).multiplyScalar(sp * Math.cbrt(Math.random()));
        d.x = o.at.x + _d.x;
        d.y = o.at.y + _d.y;
        d.z = o.at.z + _d.z;
      }
      switch (o.dir ?? 'sphere') {
        case 'sphere':
          randomDir(dir);
          break;
        case 'hemi':
          randomDir(dir);
          dir.y = Math.abs(dir.y);
          break;
        case 'up': {
          const cone = o.cone ?? 0.4;
          const a = Math.random() * Math.PI * 2;
          const t = Math.random() * cone;
          dir.set(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
          break;
        }
        case 'ring': {
          const a = Math.random() * Math.PI * 2;
          dir.set(Math.cos(a), 0, Math.sin(a));
          break;
        }
        case 'screen': {
          const a = Math.random() * Math.PI * 2;
          dir.copy(bx).multiplyScalar(Math.cos(a)).addScaledVector(by, Math.sin(a));
          break;
        }
      }
      const s = rand(o.speed[0], o.speed[1]);
      d.vx = dir.x * s;
      d.vy = dir.y * s + (o.vy ?? 0);
      d.vz = dir.z * s;
      d.life = rand(o.life[0], o.life[1]);
      d.size0 = rand(o.size[0], o.size[1]);
      d.size1 = d.size0 * (o.grow ?? 1);
      const c0 = (Array.isArray(o.c0[0]) ? pick(o.c0 as readonly RGB[]) : o.c0) as RGB;
      this.col(d, c0, o.c1 ?? c0);
      d.alpha = o.alpha ?? 1;
      d.gravity = o.gravity ?? 0;
      d.drag = o.drag ?? 0;
      d.shape = o.shape ?? Shape.Soft;
      d.fadeIn = o.fadeIn ?? 0.05;
      d.fadeOut = o.fadeOut ?? 0.5;
      d.flicker = o.flicker ?? 0;
      d.rot = Math.random() * Math.PI * 2;
      d.rotVel = o.rotVel ? rand(-o.rotVel, o.rotVel) : 0;
      d.stretch = o.stretch ?? 0.06;
      if (o.spin || o.radial) {
        d.ox = o.at.x;
        d.oz = o.at.z;
        d.spin = o.spin ?? 0;
        d.radial = o.radial ?? 0;
      }
      pool.emit(d);
    }
  }

  private ring(at: V3, o: RingOpts) {
    const base = o.style === 'portal' ? this.ringNorm : this.ringAdd;
    const mat = base.clone();
    mat.uniforms.uTime = this.uTime;
    const u = mat.uniforms;
    u.uStyle.value = RING_STYLE[o.style];
    u.uSeed.value = Math.random() * 100;
    (u.uColor.value as THREE.Vector3).set(o.color[0], o.color[1], o.color[2]).multiplyScalar(RING_GAIN);
    const width = o.width ?? 0.1;
    const S = Math.max(o.r0, o.r1) + width * 2.5 + 0.05;
    const mesh = new THREE.Mesh(o.billboard ? this.ringBill : this.ringFlat, mat);
    mesh.scale.setScalar(S);
    mesh.position.copy(at);
    if (!o.billboard) mesh.position.y = (o.y ?? ground(at)) + 0.015;
    mesh.renderOrder = o.style === 'portal' ? 10 : 12;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.root.add(mesh);
    const delay = o.delay ?? 0;
    const ease = o.ease ?? easeOut;
    const fi = o.fadeIn ?? 0.04;
    const fo = (o.fadeOut ?? 0.6) * o.dur;
    const alpha = o.alpha ?? 1;
    this.run(
      (t) => {
        const lt = t - delay;
        if (lt < 0) return true;
        mesh.visible = true;
        const k = clamp01(lt / o.dur);
        u.uR.value = (o.r0 + (o.r1 - o.r0) * ease(k)) / S;
        u.uW.value = width / S;
        u.uAlpha.value = alpha * envelope(lt, 0, fi, o.dur, fo);
        if (o.billboard) mesh.lookAt(this.cam);
        return lt < o.dur;
      },
      () => {
        mesh.removeFromParent();
        mat.dispose();
      },
    );
  }

  private core(color: RGB, hot: RGB, radius: number) {
    const mat = this.coreMat.clone();
    mat.uniforms.uTime = this.uTime;
    (mat.uniforms.uColor.value as THREE.Vector3).set(...color);
    (mat.uniforms.uCore.value as THREE.Vector3).set(...hot);
    const m = new THREE.Mesh(this.sphere, mat);
    m.scale.setScalar(radius);
    m.renderOrder = 12;
    this.root.add(m);
    return {
      mesh: m,
      dispose: () => {
        m.removeFromParent();
        mat.dispose();
      },
    };
  }

  /** Moves along a straight or arced path; returns the travel time. */
  private fly(
    from: V3,
    to: V3,
    speed: number,
    arc: number,
    minT: number,
    onFly: (p: V3, prev: V3, dir: V3, dt: number) => void,
    onHit: () => void,
  ): number {
    const a = from.clone();
    const b = to.clone();
    const T = Math.max(minT, a.distanceTo(b) / speed);
    const p = a.clone();
    const prev = a.clone();
    const dir = new THREE.Vector3();
    this.run((t, dt) => {
      const u = Math.min(1, t / T);
      prev.copy(p);
      p.lerpVectors(a, b, u);
      p.y += arc * 4 * u * (1 - u);
      dir.subVectors(b, a);
      dir.y += arc * 4 * (1 - 2 * u);
      if (dir.lengthSq() < 1e-8) dir.copy(AXIS_Z);
      dir.normalize();
      onFly(p, prev, dir, dt);
      if (u >= 1) {
        onHit();
        return false;
      }
      return true;
    });
    return T;
  }

  /** Emit `count` particles spread along the segment prev→p using a builder. */
  private trail(pool: ParticlePool, count: number, prev: V3, p: V3, build: (d: ParticleDef) => void) {
    for (let i = 0; i < count; i++) {
      const f = (i + Math.random()) / count;
      const d = pool.def();
      d.x = prev.x + (p.x - prev.x) * f;
      d.y = prev.y + (p.y - prev.y) * f;
      d.z = prev.z + (p.z - prev.z) * f;
      build(d);
      pool.emit(d);
    }
  }

  private flash(at: V3, color: number, peak: number, dur: number, opts?: { hold?: number; flicker?: number; follow?: V3 }) {
    if (this.quality === 'low') return;
    // Lift the light a little so a figure standing at `at` is lit, not blown out.
    const p = _flashPos.copy(at);
    p.y += 0.35;
    this.lights.flash(p, color, peak * LIGHT_SCALE, dur, opts);
  }

  /** The visible surface of a figure at `to`, nudged towards `from` (or the camera). */
  private front(to: V3, from?: V3, by = 0.28): V3 {
    const dir = new THREE.Vector3();
    if (from) dir.subVectors(from, to);
    if (!from || dir.lengthSq() < 1e-4) dir.subVectors(this.cam, to);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) return to.clone();
    return dir.normalize().multiplyScalar(by).add(to);
  }

  // ---------------------------------------------------------------- shared visuals

  private fireTrail(prev: V3, p: V3, dir: V3, dt: number, rates: { fire: Rate; smoke: Rate; ember: Rate }, scale = 1) {
    this.trail(this.add, rates.fire.tick(dt, 110 * this.mul * scale), prev, p, (d) => {
      randomDir(_d);
      d.x += _d.x * 0.05 * scale;
      d.y += _d.y * 0.05 * scale;
      d.z += _d.z * 0.05 * scale;
      d.vx = -dir.x * 0.6 + _d.x * 0.35;
      d.vy = -dir.y * 0.6 + _d.y * 0.35 + 0.3;
      d.vz = -dir.z * 0.6 + _d.z * 0.35;
      d.drag = 2;
      d.life = rand(0.16, 0.32);
      d.size0 = rand(0.2, 0.28) * scale;
      d.size1 = 0.04;
      this.col(d, Math.random() < 0.4 ? FLAME_HOT : FLAME, FLAME_DEEP);
      d.fadeOut = 0.6;
    });
    this.trail(this.norm, rates.smoke.tick(dt, 34 * this.mul * scale), prev, p, (d) => {
      d.vx = rand(-0.1, 0.1);
      d.vy = rand(0.2, 0.45);
      d.vz = rand(-0.1, 0.1);
      d.drag = 1.2;
      d.life = rand(0.6, 1.0);
      d.size0 = 0.12 * scale;
      d.size1 = rand(0.4, 0.55) * scale;
      this.col(d, SMOKE, SMOKE_END);
      d.alpha = 0.45;
      d.fadeIn = 0.2;
      d.fadeOut = 0.6;
      d.shape = Shape.Smoke;
      d.rot = Math.random() * 6.28;
      d.rotVel = rand(-1, 1);
    });
    this.trail(this.add, rates.ember.tick(dt, 30 * this.mul * scale), prev, p, (d) => {
      randomDir(_d);
      d.vx = _d.x * 0.7 - dir.x * 0.4;
      d.vy = _d.y * 0.7 + 0.3;
      d.vz = _d.z * 0.7 - dir.z * 0.4;
      d.gravity = -1.6;
      d.drag = 0.8;
      d.life = rand(0.4, 0.8);
      d.size0 = 0.04;
      d.size1 = 0.015;
      this.col(d, FIRE, FIRE_DEEP);
      d.shape = Shape.Spark;
      d.stretch = 0.05;
      d.flicker = 0.6;
    });
  }

  private explode(at: V3, scale: number) {
    this.burstP({
      pool: 'add', count: 40 * scale, at, speed: [2, 5], life: [0.35, 0.7], size: [0.045, 0.06], grow: 0.4,
      c0: FIRE_HOT, c1: EMBER, gravity: -6, drag: 2, shape: Shape.Spark, stretch: 0.05,
    });
    this.burstP({
      pool: 'add', count: 26 * scale, at, spread: 0.08 * scale, speed: [0.4, 1.6 * scale], life: [0.28, 0.55], size: [0.26, 0.34],
      grow: 1.8 * scale, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, alpha: 0.8, drag: 4, vy: 0.3, fadeOut: 0.7,
    });
    this.burstP({
      pool: 'norm', count: 14 * scale, at, spread: 0.1, dir: 'hemi', speed: [0.3, 0.9], vy: 0.35, life: [0.9, 1.5], size: [0.3, 0.4],
      grow: 2.6, c0: SMOKE, c1: SMOKE_END, alpha: 0.55, drag: 2, shape: Shape.Smoke, fadeIn: 0.15, rotVel: 1,
    });
    this.burstP({
      pool: 'add', count: 14 * scale, at, dir: 'up', cone: 0.9, speed: [1, 2.6], life: [0.8, 1.3], size: [0.035, 0.05], grow: 0.5,
      c0: FIRE, c1: FIRE_DEEP, gravity: -3, drag: 0.6, shape: Shape.Spark, stretch: 0.04, flicker: 0.6,
    });
    this.ring(at, { style: 'soft', color: EMBER, r0: 0.1, r1: 0.55 * scale, dur: 0.32, width: 0.07, alpha: 0.55, billboard: true });
    this.flash(at, 0xff8a3a, 14 * scale, 0.5);
  }

  private shards(at: V3, count: number) {
    this.burstP({
      pool: 'add', count, at, spread: 0.06, speed: [1.5, 3.6], vy: 0.6, life: [0.5, 0.85], size: [0.08, 0.14], grow: 0.6,
      c0: [FROST_CORE, FROST], c1: FROST_DEEP, gravity: -6, drag: 1.2, shape: Shape.Shard, rotVel: 10, fadeOut: 0.4,
    });
    this.burstP({
      pool: 'norm', count: count * 0.55, at, spread: 0.12, speed: [0.3, 1], life: [0.8, 1.25], size: [0.22, 0.3], grow: 2.6,
      c0: MIST, alpha: 0.42, drag: 3, shape: Shape.Smoke, fadeIn: 0.1, rotVel: 1,
    });
  }

  private lightning(from: V3, to: V3, dur: number, width: number, branches: number, color: RGB) {
    const main = new Ribbon(33, this.ribbonMat, 1);
    const subs: { r: Ribbon; at: number; dir: V3; len: number }[] = [];
    this.root.add(main.mesh);
    const dist = from.distanceTo(to);
    for (let i = 0; i < branches; i++) {
      const r = new Ribbon(9, this.ribbonMat, 1);
      this.root.add(r.mesh);
      subs.push({ r, at: 0, dir: new THREE.Vector3(), len: 0 });
    }
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const axis = new THREE.Vector3().subVectors(to, from).normalize();
    let next = 0;
    let flick = 1;
    const regen = () => {
      jagged(main.pts, main.n, from, to, 0.16);
      for (let i = 0; i < main.n; i++) {
        const u = i / (main.n - 1);
        main.width[i] = width * (0.75 + 0.25 * Math.sin(u * Math.PI));
        main.alpha[i] = 1;
      }
      for (const s of subs) {
        const k = 6 + Math.floor(Math.random() * (main.n - 12));
        a.fromArray(main.pts, k * 3);
        randomDir(s.dir).multiplyScalar(0.8).add(axis).normalize();
        b.copy(a).addScaledVector(s.dir, dist * rand(0.18, 0.4));
        jagged(s.r.pts, s.r.n, a, b, 0.25);
        for (let i = 0; i < s.r.n; i++) {
          const u = i / (s.r.n - 1);
          s.r.width[i] = width * 0.6 * (1 - u * 0.7);
          s.r.alpha[i] = 1 - u;
        }
      }
      flick = rand(0.55, 1);
    };
    this.run(
      (t) => {
        if (t >= next) {
          regen();
          next = t + 0.05;
        }
        const fade = envelope(t, 0, 0.03, dur, dur * 0.35) * flick;
        main.build(this.cam, color, fade);
        for (const s of subs) s.r.build(this.cam, color, fade * 0.8);
        return t < dur;
      },
      () => {
        main.dispose();
        for (const s of subs) s.r.dispose();
      },
    );
  }

  /** A streak travelling along a parametric path; path(s, out) for s in 0..1. */
  private streak(path: (s: number, out: V3) => void, dur: number, delay: number, len: number, width: number, color: RGB, alpha: number) {
    const r = new Ribbon(22, this.ribbonMat, 0.25);
    r.mesh.visible = false;
    this.root.add(r.mesh);
    const p = new THREE.Vector3();
    this.run(
      (t) => {
        const lt = t - delay;
        if (lt < 0) return true;
        r.mesh.visible = true;
        const head = (lt / dur) * (1 + len);
        for (let i = 0; i < r.n; i++) {
          const f = i / (r.n - 1);
          const s = head - len * (1 - f);
          path(Math.min(1, Math.max(0, s)), p);
          r.pts[i * 3] = p.x;
          r.pts[i * 3 + 1] = p.y;
          r.pts[i * 3 + 2] = p.z;
          r.width[i] = width * Math.sin(f * Math.PI) + 0.002;
          const inside = s >= 0 && s <= 1 ? 1 : 0;
          r.alpha[i] = alpha * Math.pow(f, 1.4) * inside;
        }
        r.build(this.cam, color);
        return lt < dur;
      },
      () => r.dispose(),
    );
  }

  // ---------------------------------------------------------------- spells

  spell(id: SpellVisual, from: V3, to: V3): number {
    switch (id) {
      case 'cinder_bolt':
        return this.cinderBolt(from, to);
      case 'ember_burst':
        return this.emberBurst(from, to);
      case 'kindle':
        return this.kindle(to);
      case 'rime_lance':
        return this.rimeLance(from, to);
      case 'frostbind':
        return this.frostbind(to);
      case 'glacial_ward':
        return this.glacialWard(to);
      case 'chain_lightning':
        return this.chainLightning(from, to);
      case 'gale':
        return this.gale(from, to);
      case 'tailwind':
        return this.tailwind(to);
      case 'mending_bloom':
        return this.mendingBloom(to);
      case 'verdant_veil':
        return this.verdantVeil(to);
      case 'renewal':
        return this.renewal(from);
    }
  }

  private cinderBolt(from: V3, to: V3) {
    const hit = this.front(to, from);
    to = hit;
    const core = this.core(EMBER, FIRE_HOT, 0.11);
    const rates = { fire: new Rate(), smoke: new Rate(), ember: new Rate() };
    const lightPos = from.clone();
    const T = this.fly(
      from,
      to,
      8,
      0.05,
      0.25,
      (p, prev, dir, dt) => {
        core.mesh.position.copy(p);
        core.mesh.scale.setScalar(0.11 * (0.9 + 0.2 * Math.random()));
        lightPos.copy(p);
        this.fireTrail(prev, p, dir, dt, rates);
      },
      () => {
        core.dispose();
        this.explode(hit, 1);
      },
    );
    this.flash(from, 0xff8a3a, 5, T + 0.05, { hold: T, follow: lightPos, flicker: 0.25 });
    return T + 0.35;
  }

  private emberBurst(from: V3, to: V3) {
    const core = this.core(EMBER, FIRE_HOT, 0.16);
    const rates = { fire: new Rate(), smoke: new Rate(), ember: new Rate() };
    const lightPos = from.clone();
    const dist = from.distanceTo(to);
    const gy = ground(to);
    const T = this.fly(
      from,
      to,
      6.5,
      0.45 + dist * 0.16,
      0.4,
      (p, prev, dir, dt) => {
        core.mesh.position.copy(p);
        core.mesh.scale.setScalar(0.16 * (0.9 + 0.2 * Math.random()));
        core.mesh.rotation.y += dt * 6;
        lightPos.copy(p);
        this.fireTrail(prev, p, dir, dt, rates, 1.35);
      },
      () => {
        core.dispose();
        this.explode(this.front(to, from, 0.2), 1.3);
        this.fireBloom(to, gy);
      },
    );
    this.flash(from, 0xff8a3a, 6, T + 0.05, { hold: T, follow: lightPos, flicker: 0.25 });
    return T + 0.6;
  }

  /** The landing of a fire blast: a ring of flame racing out over a 3×3 square, sparks and smoke. */
  private fireBloom(to: V3, gy: number) {
    const c = new THREE.Vector3(to.x, gy + 0.05, to.z);
    this.ring(c, { style: 'fire', color: L('#ff8a30', 2.4), r0: 0.15, r1: 1.45, dur: 0.85, width: 0.16, fadeOut: 0.5 });
    this.ring(c, { style: 'disc', color: FIRE_DEEP, r0: 1.2, r1: 1.5, dur: 1.0, alpha: 0.35, fadeOut: 0.7 });
    // Flames racing outward with the ring.
    const count = this.n(70);
    for (let i = 0; i < count; i++) {
      const d = this.add.def();
      const a = (i / count) * Math.PI * 2 + rand(-0.05, 0.05);
      const sp = rand(1.6, 2.1);
      d.x = c.x + Math.cos(a) * 0.15;
      d.y = c.y + 0.05;
      d.z = c.z + Math.sin(a) * 0.15;
      d.vx = Math.cos(a) * sp;
      d.vy = rand(0.3, 0.9);
      d.vz = Math.sin(a) * sp;
      d.drag = 1.6;
      d.life = rand(0.45, 0.75);
      d.size0 = rand(0.22, 0.32);
      d.size1 = 0.08;
      this.col(d, Math.random() < 0.3 ? FLAME_HOT : FLAME, FLAME_DEEP);
      d.fadeOut = 0.6;
      this.add.emit(d);
    }
    this.burstP({
      pool: 'add', count: 40, at: c, dir: 'up', cone: 1.2, speed: [2.5, 5], life: [0.6, 1.1], size: [0.04, 0.06], grow: 0.4,
      c0: [FIRE_HOT, FIRE], c1: EMBER, gravity: -6, drag: 0.8, shape: Shape.Spark, stretch: 0.045, flicker: 0.4,
    });
    this.burstP({
      pool: 'norm', count: 16, at: c, spread: 1.0, disc: true, dir: 'up', speed: [0.3, 0.7], life: [1, 1.6], size: [0.35, 0.45],
      grow: 2.2, c0: SMOKE, c1: SMOKE_END, alpha: 0.45, drag: 1.5, shape: Shape.Smoke, fadeIn: 0.2, rotVel: 0.8,
    });
    this.flash(to, 0xff7a2a, 20, 0.8, { flicker: 0.2 });
  }

  private kindle(to: V3) {
    const gy = ground(to);
    const c = new THREE.Vector3(to.x, gy, to.z);
    const rate = new Rate();
    const dur = 1.1;
    this.ring(c, { style: 'soft', color: EMBER, r0: 0.42, r1: 0.48, dur: 1.3, width: 0.06, fadeIn: 0.25, fadeOut: 0.5 });
    this.ring(c, { style: 'disc', color: FIRE_DEEP, r0: 0.5, r1: 0.55, dur: 1.3, alpha: 0.5, fadeIn: 0.3, fadeOut: 0.5 });
    this.run((t, dt) => {
      const k = rate.tick(dt, 80 * this.mul);
      for (let i = 0; i < k; i++) {
        const d = this.add.def();
        const a = (t * 7 + i * 2.4 + Math.random() * 0.4) % (Math.PI * 2);
        const r = rand(0.34, 0.46);
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + rand(0.03, 0.2);
        d.z = c.z + Math.sin(a) * r;
        d.vy = rand(0.8, 1.3);
        d.ox = c.x;
        d.oz = c.z;
        d.spin = 3.6;
        d.radial = -0.08;
        d.life = rand(0.8, 1.2);
        d.size0 = rand(0.05, 0.08);
        d.size1 = 0.015;
        this.col(d, Math.random() < 0.3 ? FIRE_HOT : FIRE, FIRE_DEEP);
        d.flicker = 0.5;
        d.fadeIn = 0.1;
        d.shape = Math.random() < 0.5 ? Shape.Spark : Shape.Soft;
        d.stretch = 0.08;
        this.add.emit(d);
      }
      return t < dur;
    });
    this.flash(to, 0xffa050, 5, 1.3, { hold: 0.8, flicker: 0.3 });
    return 1.2;
  }

  private rimeLance(from: V3, to: V3) {
    to = this.front(to, from, 0.25);
    const spear = new THREE.Mesh(this.crystal, this.iceMat);
    spear.scale.set(0.65, 0.8, 0.65);
    spear.renderOrder = 5;
    this.root.add(spear);
    const glow = this.core(L('#5f9cf0', 1.2), L('#dff2ff', 2.2), 0.085);
    const mist = new Rate();
    const snow = new Rate();
    const lightPos = from.clone();
    const T = this.fly(
      from,
      to,
      10,
      0.02,
      0.2,
      (p, prev, dir, dt) => {
        spear.quaternion.setFromUnitVectors(UP, dir);
        spear.position.copy(p).addScaledVector(dir, -0.8 * 0.5);
        spear.rotateY(dt * 9);
        glow.mesh.position.copy(p).addScaledVector(dir, -0.15);
        lightPos.copy(p);
        this.trail(this.add, mist.tick(dt, 140 * this.mul), prev, p, (d) => {
          randomDir(_d);
          d.vx = _d.x * 0.25;
          d.vy = _d.y * 0.25;
          d.vz = _d.z * 0.25;
          d.drag = 2;
          d.life = rand(0.3, 0.55);
          d.size0 = 0.2;
          d.size1 = rand(0.38, 0.5);
          this.col(d, MIST_GLOW, FROST_DEEP);
          d.alpha = 0.3;
          d.fadeOut = 0.7;
        });
        this.trail(this.add, snow.tick(dt, 40 * this.mul), prev, p, (d) => {
          randomDir(_d);
          d.vx = _d.x * 0.4;
          d.vy = _d.y * 0.4;
          d.vz = _d.z * 0.4;
          d.gravity = -0.5;
          d.drag = 1;
          d.life = rand(0.6, 1.0);
          d.size0 = rand(0.03, 0.05);
          d.size1 = 0.015;
          this.col(d, FROST_CORE, FROST);
          d.shape = Math.random() < 0.3 ? Shape.Star : Shape.Soft;
          d.rotVel = 4;
        });
      },
      () => {
        spear.removeFromParent();
        glow.dispose();
        this.shards(to, 28);
        this.ring(to, { style: 'soft', color: FROST, r0: 0.1, r1: 0.6, dur: 0.3, width: 0.05, billboard: true });
        this.burstP({
          pool: 'add', count: 8, at: to, spread: 0.15, speed: [0.2, 0.6], life: [0.3, 0.5], size: [0.2, 0.3], c0: FROST_CORE,
          c1: FROST, shape: Shape.Star, rotVel: 3,
        });
        this.flash(to, 0x8cc4ff, 10, 0.4);
      },
    );
    this.flash(from, 0x8cc4ff, 4, T + 0.05, { hold: T, follow: lightPos });
    return T + 0.3;
  }

  private frostbind(to: V3) {
    const gy = ground(to);
    const count = this.quality === 'low' ? 6 : 9;
    const mesh = new THREE.InstancedMesh(this.crystal, this.iceMat, count);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    const seeds = Array.from({ length: count }, (_, i) => ({
      a: (i / count) * Math.PI * 2 + rand(-0.25, 0.25),
      r: rand(0.26, 0.4),
      tilt: rand(0.2, 0.5),
      h: rand(0.38, 0.7),
      w: rand(0.8, 1.25),
      delay: i * 0.025 + rand(0, 0.05),
      twist: Math.random() * Math.PI,
    }));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const twist = new THREE.Quaternion();
    const tangent = new THREE.Vector3();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const hold = 1.0;
    const dur = 1.25;
    let shattered = false;
    this.run(
      (t) => {
        for (let i = 0; i < count; i++) {
          const c = seeds[i];
          let g = easeOutBack((t - c.delay) / 0.28);
          if (t > hold) g *= 1 - easeIn((t - hold) / (dur - hold));
          g = Math.max(0.0001, g);
          // Lean outward from the centre: rotate around the tangent axis, then twist.
          tangent.set(-Math.sin(c.a), 0, Math.cos(c.a));
          q.setFromAxisAngle(tangent, -c.tilt).multiply(twist.setFromAxisAngle(UP, c.twist));
          p.set(to.x + Math.cos(c.a) * c.r, gy - 0.04, to.z + Math.sin(c.a) * c.r);
          s.set(c.w * 1.1, c.h * g, c.w * 1.1);
          m.compose(p, q, s);
          mesh.setMatrixAt(i, m);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (!shattered && t > hold) {
          shattered = true;
          this.shards(new THREE.Vector3(to.x, gy + 0.3, to.z), 22);
        }
        return t < dur;
      },
      () => {
        mesh.removeFromParent();
        mesh.dispose();
      },
    );
    const c = new THREE.Vector3(to.x, gy, to.z);
    this.ring(c, { style: 'soft', color: FROST, r0: 0.15, r1: 0.62, dur: 0.6, width: 0.06 });
    this.ring(c, { style: 'disc', color: FROST_DEEP, r0: 0.6, r1: 0.65, dur: 1.3, alpha: 0.55, fadeIn: 0.1, fadeOut: 0.4 });
    this.burstP({
      pool: 'norm', count: 16, at: new THREE.Vector3(to.x, gy + 0.08, to.z), spread: 0.5, disc: true, dir: 'ring', speed: [0.2, 0.5],
      vy: 0.12, life: [0.9, 1.3], size: [0.22, 0.32], grow: 2, c0: MIST, alpha: 0.4, drag: 1.5, shape: Shape.Smoke, fadeIn: 0.2,
      rotVel: 0.8,
    });
    this.burstP({
      pool: 'add', count: 26, at: new THREE.Vector3(to.x, gy + 1.0, to.z), spread: 0.55, disc: true, speed: [0, 0.1], vy: -0.35,
      life: [0.9, 1.4], size: [0.03, 0.05], c0: FROST_CORE, c1: FROST, fadeIn: 0.2, spin: 0.7,
    });
    this.burstP({
      pool: 'add', count: 6, at: new THREE.Vector3(to.x, gy + 0.35, to.z), spread: 0.3, speed: [0, 0.1], life: [0.3, 0.6],
      size: [0.18, 0.26], c0: FROST_CORE, shape: Shape.Star, rotVel: 2, fadeIn: 0.3,
    });
    this.flash(to, 0x7fb8ff, 12, 0.7, { hold: 0.1 });
    return 1.1;
  }

  private glacialWard(to: V3) {
    const gy = ground(to);
    const mat = this.domeMat.clone();
    mat.uniforms.uTime = this.uTime;
    const dome = new THREE.Mesh(this.dome, mat);
    dome.position.set(to.x, gy, to.z);
    dome.renderOrder = 9;
    dome.frustumCulled = false;
    this.root.add(dome);
    const R = 0.62;
    const dur = 1.6;
    this.run(
      (t) => {
        const g = easeOutBack(t / 0.38);
        dome.scale.set(R * g, R * 1.45 * g, R * g);
        dome.rotation.y = t * 0.3;
        mat.uniforms.uAlpha.value = envelope(t, 0, 0.08, dur, 0.4);
        mat.uniforms.uSweep.value = ((t * 0.9) % 1.2) - 0.1;
        return t < dur;
      },
      () => {
        dome.removeFromParent();
        mat.dispose();
      },
    );
    const c = new THREE.Vector3(to.x, gy, to.z);
    this.ring(c, { style: 'soft', color: FROST, r0: R, r1: R + 0.02, dur, width: 0.04, alpha: 0.6, fadeIn: 0.2, fadeOut: 0.3 });
    this.ring(c, { style: 'rune', color: L('#7fb8ff', 1.4), r0: R * 0.7, r1: R * 0.95, dur, width: 0.12, alpha: 0.6, fadeIn: 0.3, fadeOut: 0.3 });
    this.burstP({
      pool: 'add', count: 36, at: new THREE.Vector3(to.x, gy + 0.55, to.z), spread: 0.55, speed: [0, 0.05], vy: -0.12,
      life: [1.0, 1.6], size: [0.025, 0.05], c0: FROST_CORE, c1: FROST, fadeIn: 0.3, spin: 0.6, flicker: 0.3,
    });
    this.flash(to, 0x9cc8ff, 4.5, 1.4, { hold: 0.4 });
    return 1.4;
  }

  private chainLightning(from: V3, to: V3) {
    const dur = 0.5;
    to = this.front(to, from, 0.15);
    this.lightning(from, to, dur, 0.26, this.quality === 'low' ? 1 : 3, BOLT_TINT);
    this.burstP({
      pool: 'add', count: 34, at: to, speed: [2, 5], life: [0.25, 0.5], size: [0.04, 0.05], c0: [STORM_CORE, STORM, STORM_VIOLET],
      c1: STORM, gravity: -4, drag: 2.5, shape: Shape.Spark, stretch: 0.04,
    });
    this.burstP({
      pool: 'add', count: 10, at: from, speed: [1, 2.5], life: [0.2, 0.35], size: [0.03, 0.04], c0: STORM_CORE, c1: STORM, drag: 3,
      shape: Shape.Spark, stretch: 0.04,
    });
    this.burstP({ pool: 'add', count: 2, at: to, speed: [0, 0], life: [0.25, 0.3], size: [0.7, 0.8], grow: 0.3, c0: STORM_CORE, shape: Shape.Star });
    this.ring(to, { style: 'soft', color: STORM, r0: 0.1, r1: 0.55, dur: 0.28, width: 0.05, alpha: 0.55, billboard: true });
    this.flash(to, 0xbcd0ff, 18, dur + 0.15, { hold: dur * 0.6, flicker: 0.7 });
    return dur;
  }

  private gale(from: V3, to: V3) {
    const a = from.clone();
    const b = to.clone();
    const axis = new THREE.Vector3().subVectors(b, a);
    if (axis.lengthSq() < 1e-6) axis.set(0, 0, 1);
    const len = axis.length();
    axis.normalize();
    const p1 = new THREE.Vector3().crossVectors(axis, UP);
    if (p1.lengthSq() < 1e-6) p1.set(1, 0, 0);
    p1.normalize();
    const p2 = new THREE.Vector3().crossVectors(p1, axis).normalize();
    const streaks = this.quality === 'low' ? 4 : 7;
    for (let i = 0; i < streaks; i++) {
      const th0 = (i / streaks) * Math.PI * 2 + rand(-0.3, 0.3);
      const turns = rand(1.2, 2.0) * Math.PI * 2;
      const r0 = rand(0.08, 0.16);
      const r1 = rand(0.38, 0.55);
      this.streak(
        (s, out) => {
          const th = th0 + s * turns;
          const r = r0 + (r1 - r0) * s;
          out.copy(a).addScaledVector(axis, s * len).addScaledVector(p1, Math.cos(th) * r).addScaledVector(p2, Math.sin(th) * r);
        },
        0.55,
        i * 0.05,
        0.4,
        0.06,
        WIND,
        0.55,
      );
    }
    // Dust and leaves carried along.
    const count = this.n(22);
    for (let i = 0; i < count; i++) {
      const d = this.norm.def();
      const f = Math.random() * 0.3;
      d.x = a.x + axis.x * f * len + rand(-0.2, 0.2);
      d.y = a.y + rand(-0.25, 0.2);
      d.z = a.z + axis.z * f * len + rand(-0.2, 0.2);
      const sp = rand(2.4, 3.6);
      d.vx = axis.x * sp + rand(-0.4, 0.4);
      d.vy = axis.y * sp + rand(-0.1, 0.4);
      d.vz = axis.z * sp + rand(-0.4, 0.4);
      d.drag = 1.4;
      d.gravity = -0.4;
      d.life = rand(0.6, 0.95);
      const leaf = Math.random() < 0.35;
      d.shape = leaf ? Shape.Leaf : Shape.Smoke;
      d.size0 = leaf ? rand(0.07, 0.1) : rand(0.14, 0.2);
      d.size1 = leaf ? d.size0 : d.size0 * 2.4;
      this.col(d, leaf ? pick([LEAF, LEAF2]) : DUST, leaf ? LEAF2 : DUST_END);
      d.alpha = leaf ? 1 : 0.4;
      d.rot = Math.random() * 6;
      d.rotVel = rand(-9, 9);
      d.fadeIn = 0.1;
      this.norm.emit(d);
    }
    const motes = this.n(24);
    for (let i = 0; i < motes; i++) {
      const d = this.add.def();
      randomDir(_d).multiplyScalar(0.25);
      d.x = a.x + _d.x;
      d.y = a.y + _d.y;
      d.z = a.z + _d.z;
      const sp = rand(2.6, 3.8);
      d.vx = axis.x * sp + _d.x;
      d.vy = axis.y * sp + _d.y;
      d.vz = axis.z * sp + _d.z;
      d.drag = 1.2;
      d.life = rand(0.4, 0.7);
      d.size0 = rand(0.025, 0.04);
      d.size1 = 0.01;
      this.col(d, WIND, WIND);
      d.alpha = 0.8;
      d.shape = Shape.Spark;
      d.stretch = 0.05;
      this.add.emit(d);
    }
    this.after(0.45, () =>
      this.burstP({
        pool: 'norm', count: 14, at: new THREE.Vector3(b.x, ground(b) + 0.1, b.z), spread: 0.3, disc: true, dir: 'hemi',
        speed: [0.4, 1.1], life: [0.6, 0.9], size: [0.18, 0.24], grow: 2.2, c0: DUST, c1: DUST_END, alpha: 0.45, drag: 2.5,
        shape: Shape.Smoke, rotVel: 1,
      }),
    );
    return 0.8;
  }

  private tailwind(to: V3) {
    const gy = ground(to);
    const streaks = this.quality === 'low' ? 3 : 5;
    for (let i = 0; i < streaks; i++) {
      const th0 = (i / streaks) * Math.PI * 2;
      const turns = rand(1.3, 1.7) * Math.PI * 2;
      const r0 = rand(0.44, 0.52);
      this.streak(
        (s, out) => {
          const th = th0 + s * turns;
          const r = r0 - s * 0.14;
          out.set(to.x + Math.cos(th) * r, gy + 0.06 + s * 1.25, to.z + Math.sin(th) * r);
        },
        0.85,
        i * 0.07,
        0.45,
        0.055,
        WIND,
        0.6,
      );
    }
    this.burstP({
      pool: 'add', count: 30, at: new THREE.Vector3(to.x, gy + 0.1, to.z), spread: 0.45, disc: true, speed: [0, 0.05], vy: 1.1,
      life: [0.7, 1.1], size: [0.025, 0.045], c0: WIND, alpha: 0.9, spin: 4.5, radial: -0.12, fadeIn: 0.15,
    });
    this.burstP({
      pool: 'norm', count: 10, at: new THREE.Vector3(to.x, gy + 0.05, to.z), spread: 0.4, disc: true, dir: 'ring', speed: [0.3, 0.6],
      life: [0.5, 0.8], size: [0.16, 0.22], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.35, drag: 2, shape: Shape.Smoke, spin: 2,
    });
    return 1.1;
  }

  private mendingBloom(to: V3) {
    const gy = ground(to);
    const c = new THREE.Vector3(to.x, gy, to.z);
    const rate = new Rate();
    const petals = new Rate();
    this.run((t, dt) => {
      const k = rate.tick(dt, 70 * this.mul);
      for (let i = 0; i < k; i++) {
        const d = this.add.def();
        const a = Math.random() * Math.PI * 2;
        const r = rand(0.55, 0.75);
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + rand(1.35, 1.75);
        d.z = c.z + Math.sin(a) * r;
        d.vy = -1.15;
        d.ox = c.x;
        d.oz = c.z;
        d.spin = 3.2;
        d.radial = -0.48;
        d.life = rand(1.0, 1.2);
        d.size0 = rand(0.05, 0.08);
        d.size1 = 0.03;
        this.col(d, GROVE_GOLD, GROVE);
        d.fadeIn = 0.2;
        d.fadeOut = 0.3;
        d.flicker = 0.25;
        this.add.emit(d);
      }
      const kp = petals.tick(dt, 14 * this.mul);
      for (let i = 0; i < kp; i++) {
        const d = this.norm.def();
        const a = Math.random() * Math.PI * 2;
        const r = rand(0.2, 0.6);
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + rand(1.2, 1.5);
        d.z = c.z + Math.sin(a) * r;
        d.vy = -0.2;
        d.gravity = -0.5;
        d.drag = 1.6;
        d.ox = c.x;
        d.oz = c.z;
        d.spin = 1.4;
        d.life = rand(1.1, 1.5);
        d.size0 = d.size1 = rand(0.07, 0.1);
        const pc = pick([PETAL, PETAL_GOLD]);
        this.col(d, pc, pc);
        d.shape = Shape.Leaf;
        d.rot = Math.random() * 6;
        d.rotVel = rand(-4, 4);
        d.fadeIn = 0.15;
        this.norm.emit(d);
      }
      return t < 0.8;
    });
    this.ring(c, { style: 'soft', color: GROVE, r0: 0.38, r1: 0.55, dur: 1.4, width: 0.07, fadeIn: 0.3, fadeOut: 0.4 });
    this.ring(c, { style: 'disc', color: GROVE_GOLD, r0: 0.45, r1: 0.6, dur: 1.4, alpha: 0.4, fadeIn: 0.4, fadeOut: 0.4 });
    this.after(0.95, () => {
      this.burstP({
        pool: 'add', count: 26, at: new THREE.Vector3(to.x, gy + 0.3, to.z), spread: 0.3, disc: true, dir: 'up', cone: 0.5,
        speed: [0.5, 1.1], life: [0.5, 0.9], size: [0.04, 0.07], c0: [GROVE_GOLD, GROVE], c1: GROVE_DEEP, drag: 1.5, spin: 2,
      });
      this.burstP({
        pool: 'add', count: 2, at: to, speed: [0, 0], life: [0.35, 0.4], size: [0.6, 0.7], grow: 0.4, c0: GROVE_GOLD, shape: Shape.Star,
        rotVel: 1,
      });
    });
    this.flash(to, 0xa8f08a, 6, 1.4, { hold: 0.9 });
    return 1.3;
  }

  private verdantVeil(to: V3) {
    const gy = ground(to);
    const mat = this.veilMat.clone();
    mat.uniforms.uTime = this.uTime;
    const veil = new THREE.Mesh(this.veil, mat);
    veil.position.set(to.x, gy, to.z);
    veil.renderOrder = 12;
    veil.frustumCulled = false;
    this.root.add(veil);
    const dur = 1.6;
    this.run(
      (t) => {
        const g = easeOut(t / 0.35);
        veil.scale.set(0.95 + 0.05 * g, Math.max(0.001, g), 0.95 + 0.05 * g);
        veil.rotation.y = t * 0.8;
        mat.uniforms.uAlpha.value = envelope(t, 0, 0.1, dur, 0.5);
        mat.uniforms.uSweep.value = (t / dur) * 1.2;
        return t < dur;
      },
      () => {
        veil.removeFromParent();
        mat.dispose();
      },
    );
    const c = new THREE.Vector3(to.x, gy, to.z);
    this.ring(c, { style: 'soft', color: GROVE, r0: 0.45, r1: 0.5, dur, width: 0.05, fadeIn: 0.2, fadeOut: 0.35 });
    this.burstP({
      pool: 'add', count: 34, at: new THREE.Vector3(to.x, gy + 0.1, to.z), spread: 0.48, disc: true, speed: [0, 0.05], vy: 0.7,
      life: [0.9, 1.4], size: [0.03, 0.055], c0: [GROVE, GROVE_GOLD], c1: GROVE_DEEP, spin: 1.6, fadeIn: 0.2, flicker: 0.3,
    });
    this.burstP({
      pool: 'norm', count: 8, at: new THREE.Vector3(to.x, gy + 0.2, to.z), spread: 0.45, disc: true, speed: [0, 0.05], vy: 0.5,
      life: [1.1, 1.5], size: [0.08, 0.1], c0: [LEAF, LEAF2], shape: Shape.Leaf, spin: 2, rotVel: 4, drag: 0.5, fadeIn: 0.15,
    });
    this.flash(to, 0x8fe07a, 5, 1.5, { hold: 0.8 });
    return 1.4;
  }

  private renewal(from: V3) {
    const gy = ground(from);
    const c = new THREE.Vector3(from.x, gy, from.z);
    const R = 3;
    const T = 0.95;
    this.ring(c, { style: 'soft', color: GROVE_GOLD, r0: 0.2, r1: R, dur: T + 0.2, width: 0.12, alpha: 0.8, fadeOut: 0.45 });
    this.ring(c, { style: 'soft', color: GROVE, r0: 0.15, r1: R * 0.85, dur: T + 0.2, width: 0.06, delay: 0.15, fadeOut: 0.5 });
    this.ring(c, { style: 'disc', color: GROVE, r0: 0.5, r1: 1.0, dur: 1.3, alpha: 0.35, fadeOut: 0.6 });
    const leaves = new Rate();
    const motes = new Rate();
    this.run((t, dt) => {
      const r = 0.2 + (R - 0.2) * easeOut(t / (T + 0.2));
      const kl = leaves.tick(dt, 44 * this.mul);
      for (let i = 0; i < kl; i++) {
        const d = this.norm.def();
        const a = Math.random() * Math.PI * 2;
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + 0.05;
        d.z = c.z + Math.sin(a) * r;
        d.vy = rand(0.8, 1.4);
        d.vx = Math.cos(a) * 0.3;
        d.vz = Math.sin(a) * 0.3;
        d.gravity = -0.45;
        d.drag = 0.9;
        d.life = rand(1.0, 1.5);
        d.size0 = d.size1 = rand(0.07, 0.11);
        const lc = pick([LEAF, LEAF2, PETAL_GOLD]);
        this.col(d, lc, lc);
        d.shape = Shape.Leaf;
        d.rot = Math.random() * 6;
        d.rotVel = rand(-5, 5);
        d.fadeIn = 0.1;
        this.norm.emit(d);
      }
      const km = motes.tick(dt, 90 * this.mul);
      for (let i = 0; i < km; i++) {
        const d = this.add.def();
        const a = Math.random() * Math.PI * 2;
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + 0.05;
        d.z = c.z + Math.sin(a) * r;
        d.vy = rand(0.5, 1.2);
        d.drag = 0.6;
        d.life = rand(0.6, 1.0);
        d.size0 = rand(0.04, 0.07);
        d.size1 = 0.02;
        this.col(d, pick([GROVE_GOLD, GROVE]), GROVE_DEEP);
        d.flicker = 0.3;
        this.add.emit(d);
      }
      return t < T;
    });
    this.flash(new THREE.Vector3(from.x, gy + 0.3, from.z), 0xc8f09a, 8, 1.3, { hold: 0.5 });
    return 1.3;
  }

  // ---------------------------------------------------------------- bolts

  bolt(kind: 'arrow' | 'bolt' | 'ash' | 'lightning', from: V3, to: V3): number {
    if (kind === 'lightning') {
      this.lightning(from, to, 0.3, 0.18, 1, BOLT_TINT);
      this.burstP({
        pool: 'add', count: 16, at: to, speed: [1.5, 3.5], life: [0.2, 0.4], size: [0.035, 0.045], c0: [STORM_CORE, STORM],
        c1: STORM_VIOLET, gravity: -4, drag: 2.5, shape: Shape.Spark, stretch: 0.04,
      });
      this.flash(to, 0xbcd0ff, 9, 0.4, { hold: 0.2, flicker: 0.7 });
      return 0.3;
    }
    to = this.front(to, from, 0.22);
    if (kind === 'ash') return this.ashDart(from, to);
    const group = this.missile(kind);
    this.root.add(group);
    const trail = new Rate();
    const dist = from.distanceTo(to);
    const fast = kind === 'bolt';
    return this.fly(
      from,
      to,
      fast ? 17 : 12,
      fast ? 0.02 * dist : 0.06 + 0.1 * dist,
      0.12,
      (p, prev, dir, dt) => {
        group.position.copy(p);
        group.quaternion.setFromUnitVectors(AXIS_Z, dir);
        this.trail(this.add, trail.tick(dt, 70 * this.mul), prev, p, (d) => {
          d.life = rand(0.12, 0.2);
          d.size0 = 0.05;
          d.size1 = 0.01;
          this.col(d, WIND, WIND);
          d.alpha = 0.35;
        });
      },
      () => group.removeFromParent(),
    );
  }

  private missile(kind: 'arrow' | 'bolt'): THREE.Group {
    if (kind === 'arrow' && !this.arrowGeo) {
      const shaft = new THREE.CylinderGeometry(0.011, 0.011, 0.46, 6).rotateX(Math.PI / 2);
      const head = new THREE.ConeGeometry(0.026, 0.08, 4).rotateX(Math.PI / 2).translate(0, 0, 0.27);
      const vanes = mergeGeometries([0, 1, 2].map((i) => new THREE.BoxGeometry(0.003, 0.045, 0.1).translate(0, 0.024, -0.17).rotateZ((i * Math.PI * 2) / 3)));
      this.arrowGeo = [shaft, head, vanes];
    }
    if (kind === 'bolt' && !this.boltGeo) {
      const shaft = new THREE.CylinderGeometry(0.016, 0.014, 0.3, 6).rotateX(Math.PI / 2);
      const head = new THREE.ConeGeometry(0.032, 0.08, 4).rotateX(Math.PI / 2).translate(0, 0, 0.19);
      const vanes = mergeGeometries([0, 1].map((i) => new THREE.BoxGeometry(0.004, 0.04, 0.07).translate(0, 0.022, -0.11).rotateZ(i * Math.PI)));
      this.boltGeo = [shaft, head, vanes];
    }
    const g = new THREE.Group();
    const geos = kind === 'arrow' ? this.arrowGeo! : this.boltGeo!;
    const mats: THREE.Material[] =
      kind === 'arrow'
        ? [woodMaterial('light'), metalMaterial('steel'), clothMaterial('#e6dcc4')]
        : [woodMaterial('dark'), metalMaterial('blackiron'), leatherMaterial('#3a2a1c')];
    for (let i = 0; i < 3; i++) g.add(new THREE.Mesh(geos[i], mats[i]));
    g.scale.setScalar(1.25);
    return g;
  }

  private ashDart(from: V3, to: V3) {
    const core = this.core(L('#ff5a1a', 2.2), L('#ffd0a0', 4), 0.065);
    const smoke = new Rate();
    const embers = new Rate();
    const lightPos = from.clone();
    const T = this.fly(
      from,
      to,
      7.5,
      0.1 + 0.05 * from.distanceTo(to),
      0.2,
      (p, prev, dir, dt) => {
        core.mesh.position.copy(p);
        lightPos.copy(p);
        this.trail(this.norm, smoke.tick(dt, 45 * this.mul), prev, p, (d) => {
          d.vx = rand(-0.1, 0.1);
          d.vy = rand(0.05, 0.25);
          d.vz = rand(-0.1, 0.1);
          d.drag = 1.5;
          d.life = rand(0.5, 0.8);
          d.size0 = 0.08;
          d.size1 = rand(0.25, 0.32);
          this.col(d, ASH, ASH_DARK);
          d.alpha = 0.55;
          d.shape = Shape.Smoke;
          d.rot = Math.random() * 6;
          d.rotVel = rand(-1, 1);
          d.fadeIn = 0.15;
        });
        this.trail(this.add, embers.tick(dt, 40 * this.mul), prev, p, (d) => {
          randomDir(_d);
          d.vx = _d.x * 0.5 - dir.x * 0.3;
          d.vy = _d.y * 0.5;
          d.vz = _d.z * 0.5 - dir.z * 0.3;
          d.gravity = -1.2;
          d.life = rand(0.3, 0.6);
          d.size0 = 0.035;
          d.size1 = 0.01;
          this.col(d, EMBER, FIRE_DEEP);
          d.shape = Shape.Spark;
          d.flicker = 0.6;
        });
      },
      () => {
        core.dispose();
        this.burstP({
          pool: 'norm', count: 12, at: to, spread: 0.08, speed: [0.3, 0.9], life: [0.6, 1.0], size: [0.16, 0.22], grow: 2.2, c0: ASH,
          c1: ASH_DARK, alpha: 0.55, drag: 2.5, shape: Shape.Smoke, rotVel: 1, fadeIn: 0.1,
        });
        this.burstP({
          pool: 'add', count: 14, at: to, speed: [1, 2.6], life: [0.3, 0.6], size: [0.035, 0.045], c0: [EMBER, FIRE], c1: FIRE_DEEP,
          gravity: -4, drag: 1.5, shape: Shape.Spark, flicker: 0.5,
        });
        this.flash(to, 0xff6a2a, 4, 0.3);
      },
    );
    this.flash(from, 0xff6a2a, 2.5, T + 0.05, { hold: T, follow: lightPos, flicker: 0.4 });
    return T;
  }

  /** A thin red mist drawn out of the wounded figure and into the drinker, ending in a pulse on it. */
  drain(from: V3, to: V3): number {
    const a = from.clone();
    const b = to.clone();
    const T = this.reduced ? 0.45 : 0.75;
    const mist = new Rate();
    const drops = new Rate();
    const p = new THREE.Vector3();
    const prev = a.clone();
    const ctrl = a.clone().lerp(b, 0.5);
    ctrl.y += 0.35 + 0.1 * a.distanceTo(b);
    const at = (u: number, out: V3) => {
      const k = 1 - u;
      return out.set(k * k * a.x + 2 * k * u * ctrl.x + u * u * b.x, k * k * a.y + 2 * k * u * ctrl.y + u * u * b.y, k * k * a.z + 2 * k * u * ctrl.z + u * u * b.z);
    };
    this.run((t, dt) => {
      const u = Math.min(1, t / T);
      prev.copy(p.lengthSq() ? p : a);
      at(u, p);
      this.trail(this.norm, mist.tick(dt, 90 * this.mul), prev, p, (d) => {
        d.vx = rand(-0.08, 0.08);
        d.vy = rand(0, 0.12);
        d.vz = rand(-0.08, 0.08);
        d.drag = 1.2;
        d.life = rand(0.45, 0.75);
        d.size0 = 0.1;
        d.size1 = rand(0.2, 0.28);
        this.col(d, L('#8a0a1c', 1), L('#2a0008', 1));
        d.alpha = 0.7;
        d.shape = Shape.Smoke;
        d.rot = Math.random() * 6;
        d.rotVel = rand(-1, 1);
        d.fadeIn = 0.15;
      });
      this.trail(this.add, drops.tick(dt, 120 * this.mul), prev, p, (d) => {
        randomDir(_d);
        d.vx = _d.x * 0.2;
        d.vy = _d.y * 0.2;
        d.vz = _d.z * 0.2;
        d.life = rand(0.35, 0.6);
        d.size0 = rand(0.05, 0.08);
        d.size1 = 0.015;
        this.col(d, L('#ff2a3a', 3), L('#5a0008', 1));
        d.flicker = 0.3;
      });
      if (u >= 1) {
        this.burstP({
          pool: 'add', count: this.lite(14), at: b, spread: 0.2, speed: [0.2, 0.6], life: [0.4, 0.7], size: [0.04, 0.06], c0: L('#ff2a3a', 3),
          c1: L('#5a0008', 1), spin: 2, radial: -0.3, fadeIn: 0.1,
        });
        this.flash(b, 0xff2030, 4, 0.5);
        return false;
      }
      return true;
    });
    return T;
  }

  eliteFlare(at: V3, color: THREE.ColorRepresentation): number {
    const col = new THREE.Color(color);
    const rgb: RGB = [col.r * 3, col.g * 3, col.b * 3];
    const c = new THREE.Vector3(at.x, ground(at), at.z);
    this.ring(c, { style: 'soft', color: rgb, r0: 0.25, r1: 0.7, dur: 0.45, width: 0.06, fadeOut: 0.7 });
    this.burstP({
      pool: 'add', count: this.lite(10), at: new THREE.Vector3(at.x, c.y + 0.05, at.z), spread: 0.35, disc: true, speed: [0, 0.05], vy: 0.8,
      life: [0.35, 0.6], size: [0.03, 0.05], c0: rgb, spin: 2, fadeIn: 0.1,
    });
    return 0.5;
  }

  // ---------------------------------------------------------------- impacts, traps, bursts

  impact(at: V3, damaged: boolean): number {
    at = this.front(at, undefined, 0.3);
    if (damaged) {
      this.burstP({
        pool: 'add', count: 22, at, speed: [2, 4.5], life: [0.22, 0.45], size: [0.035, 0.05], c0: [FIRE_HOT, FIRE], c1: EMBER,
        gravity: -7, drag: 2, shape: Shape.Spark, stretch: 0.04,
      });
      this.burstP({
        pool: 'norm', count: 12, at, spread: 0.08, speed: [0.4, 1.3], life: [0.5, 0.8], size: [0.12, 0.16], grow: 2.6, c0: BLOOD,
        c1: BLOOD_END, alpha: 0.7, drag: 3, gravity: -0.6, shape: Shape.Smoke, rotVel: 1.5, fadeIn: 0.05,
      });
      this.ring(at, { style: 'soft', color: HIT_RING, r0: 0.08, r1: 0.5, dur: 0.25, width: 0.05, billboard: true });
      this.flash(at, 0xffb080, 4, 0.22);
      return 0.35;
    }
    this.burstP({
      pool: 'add', count: 26, at, dir: 'screen', speed: [2.6, 3.6], life: [0.2, 0.35], size: [0.035, 0.045], c0: [PARRY, PARRY_BLUE],
      c1: PARRY_BLUE, drag: 5, shape: Shape.Spark, stretch: 0.035,
    });
    this.burstP({ pool: 'add', count: 1, at, speed: [0, 0], life: [0.18, 0.2], size: [0.65, 0.65], grow: 0.3, c0: PARRY, shape: Shape.Star });
    this.ring(at, { style: 'soft', color: PARRY_BLUE, r0: 0.1, r1: 0.45, dur: 0.22, width: 0.03, billboard: true });
    this.flash(at, 0xcfe4ff, 5, 0.2);
    return 0.3;
  }

  trap(kind: 'pit' | 'spear' | 'glyph', at: V3): number {
    const gy = ground(at);
    const c = new THREE.Vector3(at.x, gy, at.z);
    if (kind === 'pit') {
      const count = this.n(30);
      for (let i = 0; i < count; i++) {
        const d = this.norm.def();
        const a = Math.random() * Math.PI * 2;
        const r = rand(0.42, 0.6);
        d.x = c.x + Math.cos(a) * r;
        d.y = gy + rand(0.02, 0.12);
        d.z = c.z + Math.sin(a) * r;
        d.vy = rand(-0.15, 0.05);
        d.ox = c.x;
        d.oz = c.z;
        d.radial = rand(-0.9, -0.6);
        d.spin = rand(0.6, 1.2);
        d.life = rand(0.6, 0.9);
        d.size0 = rand(0.18, 0.24);
        d.size1 = d.size0 * 1.8;
        this.col(d, DUST, DUST_END);
        d.alpha = 0.6;
        d.shape = Shape.Smoke;
        d.rot = Math.random() * 6;
        d.rotVel = rand(-1, 1);
        d.fadeIn = 0.15;
        this.norm.emit(d);
      }
      this.burstP({
        pool: 'norm', count: 20, at: new THREE.Vector3(c.x, gy + 0.08, c.z), spread: 0.4, disc: true, dir: 'up', cone: 0.6,
        speed: [0.2, 0.9], life: [0.6, 0.9], size: [0.05, 0.09], c0: STONE, gravity: -9, shape: Shape.Shard, rotVel: 8, fadeOut: 0.15,
      });
      this.after(0.3, () =>
        this.burstP({
          pool: 'norm', count: 12, at: new THREE.Vector3(c.x, gy + 0.05, c.z), spread: 0.3, disc: true, dir: 'up', cone: 0.5,
          speed: [0.4, 0.9], life: [0.8, 1.2], size: [0.2, 0.26], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 1.8,
          shape: Shape.Smoke, rotVel: 1, fadeIn: 0.2,
        }),
      );
      return 0.9;
    }
    if (kind === 'spear') {
      if (!this.spearGeo) {
        this.spearGeo = mergeGeometries([
          new THREE.CylinderGeometry(0.02, 0.024, 0.8, 6).translate(0, -0.4, 0),
          new THREE.ConeGeometry(0.045, 0.2, 4).translate(0, 0.1, 0),
          new THREE.CylinderGeometry(0.04, 0.04, 0.03, 6).translate(0, -0.01, 0),
        ]);
      }
      const g = new THREE.Group();
      const mat = metalMaterial('steel');
      const offs = [
        [0, 0],
        [0.22, 0.18],
        [-0.22, 0.16],
        [0.17, -0.22],
        [-0.18, -0.2],
        [0.02, 0.3],
        [0.3, -0.02],
      ];
      const spears = offs.slice(0, this.quality === 'low' ? 5 : 7).map(([x, z]) => {
        const m = new THREE.Mesh(this.spearGeo!, mat);
        m.position.set(c.x + x + rand(-0.03, 0.03), gy - 0.4, c.z + z + rand(-0.03, 0.03));
        m.rotation.set(rand(-0.12, 0.12), Math.random() * 6, rand(-0.12, 0.12));
        m.castShadow = true;
        g.add(m);
        return { m, h: rand(0.38, 0.5), d: rand(0, 0.04) };
      });
      this.root.add(g);
      this.run(
        (t) => {
          for (const s of spears) {
            const lt = t - s.d;
            const up = easeOutBack(lt / 0.09);
            const down = easeIn((lt - 0.5) / 0.28);
            s.m.position.y = gy - 0.4 + (s.h + 0.4) * Math.max(0, up * (1 - down));
          }
          return t < 0.85;
        },
        () => g.removeFromParent(),
      );
      this.burstP({
        pool: 'norm', count: 18, at: new THREE.Vector3(c.x, gy + 0.05, c.z), spread: 0.35, disc: true, dir: 'hemi', speed: [0.4, 1.2],
        life: [0.5, 0.9], size: [0.14, 0.2], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 2.5, shape: Shape.Smoke, rotVel: 1,
      });
      this.burstP({
        pool: 'add', count: 10, at: new THREE.Vector3(c.x, gy + 0.3, c.z), spread: 0.3, speed: [0.8, 2], life: [0.15, 0.3],
        size: [0.03, 0.04], c0: PARRY, c1: FIRE, drag: 3, gravity: -4, shape: Shape.Spark,
      });
      return 0.8;
    }
    // glyph: a fire rune flares, then a column of fire.
    this.ring(new THREE.Vector3(c.x, gy, c.z), {
      style: 'rune', color: EMBER, r0: 0.5, r1: 0.5, dur: 1.2, width: 0.16, fadeIn: 0.2, fadeOut: 0.3, ease: (x) => x,
    });
    this.ring(c, { style: 'disc', color: FIRE_DEEP, r0: 0.45, r1: 0.55, dur: 1.2, alpha: 0.8, fadeIn: 0.25, fadeOut: 0.4 });
    this.flash(new THREE.Vector3(c.x, gy + 0.3, c.z), 0xff7a2a, 3, 0.3, { hold: 0.25 });
    const fire = new Rate();
    const sparks = new Rate();
    const smoke = new Rate();
    this.after(0.25, () => {
      this.flash(new THREE.Vector3(c.x, gy + 0.8, c.z), 0xff8a3a, 18, 0.85, { hold: 0.45, flicker: 0.3 });
      this.run((t, dt) => {
        const k = fire.tick(dt, 170 * this.mul);
        for (let i = 0; i < k; i++) {
          const d = this.add.def();
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * 0.24;
          d.x = c.x + Math.cos(a) * r;
          d.y = gy + 0.05;
          d.z = c.z + Math.sin(a) * r;
          d.vx = Math.cos(a) * 0.2;
          d.vy = rand(2.8, 4.2);
          d.vz = Math.sin(a) * 0.2;
          d.drag = 0.6;
          d.life = rand(0.45, 0.75);
          d.size0 = rand(0.28, 0.38);
          d.size1 = 0.06;
          this.col(d, Math.random() < 0.4 ? FLAME_HOT : FLAME, FLAME_DEEP);
          d.fadeOut = 0.6;
          this.add.emit(d);
        }
        const ks = sparks.tick(dt, 50 * this.mul);
        for (let i = 0; i < ks; i++) {
          const d = this.add.def();
          d.x = c.x + rand(-0.2, 0.2);
          d.y = gy + rand(0.1, 0.6);
          d.z = c.z + rand(-0.2, 0.2);
          d.vx = rand(-1, 1);
          d.vy = rand(2.5, 4.5);
          d.vz = rand(-1, 1);
          d.gravity = -4;
          d.drag = 0.6;
          d.life = rand(0.6, 1);
          d.size0 = 0.04;
          d.size1 = 0.015;
          this.col(d, FIRE, FIRE_DEEP);
          d.shape = Shape.Spark;
          d.flicker = 0.5;
          this.add.emit(d);
        }
        const km = smoke.tick(dt, 18 * this.mul);
        for (let i = 0; i < km; i++) {
          const d = this.norm.def();
          d.x = c.x + rand(-0.15, 0.15);
          d.y = gy + rand(1.1, 1.4);
          d.z = c.z + rand(-0.15, 0.15);
          d.vx = rand(-0.2, 0.2);
          d.vy = rand(0.5, 0.9);
          d.vz = rand(-0.2, 0.2);
          d.drag = 1;
          d.life = rand(0.8, 1.2);
          d.size0 = 0.3;
          d.size1 = 0.8;
          this.col(d, SMOKE, SMOKE_END);
          d.alpha = 0.45;
          d.shape = Shape.Smoke;
          d.rot = Math.random() * 6;
          d.rotVel = rand(-1, 1);
          d.fadeIn = 0.25;
          this.norm.emit(d);
        }
        return t < 0.6;
      });
    });
    return 1.1;
  }

  burst(kind: BurstKind, at: V3): number {
    const gy = ground(at);
    const c = new THREE.Vector3(at.x, gy, at.z);
    switch (kind) {
      case 'sparkle':
        // one coin catching the light: a four-pointed glint that swells and fades
        this.burstP({
          pool: 'add', count: 1, at, speed: [0, 0], life: [0.5, 0.65], size: [0.2, 0.26], grow: 0.15, c0: GLINT, c1: GOLD, shape: Shape.Star,
          rotVel: 1.5, fadeIn: 0.4, fadeOut: 0.55,
        });
        return 0.6;
      case 'coins':
        // coins hitting the floor: a spray of gold sparks and a puff of dust
        this.burstP({
          pool: 'add', count: this.lite(14), at: new THREE.Vector3(at.x, gy + 0.06, at.z), spread: 0.18, disc: true, dir: 'up', cone: 0.9,
          speed: [0.8, 1.8], life: [0.3, 0.55], size: [0.03, 0.04], c0: [GOLD, GLINT], c1: GOLD_DEEP, gravity: -5, drag: 1, shape: Shape.Spark,
          stretch: 0.03, flicker: 0.3,
        });
        this.burstP({
          pool: 'norm', count: this.lite(6), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.2, disc: true, dir: 'ring', speed: [0.2, 0.5],
          life: [0.5, 0.8], size: [0.1, 0.14], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.35, drag: 2.5, shape: Shape.Smoke, rotVel: 1,
        });
        return 0.5;
      case 'crit': {
        // a critical blow: a white-gold star, two shock rings and a fan of sparks
        const p = this.front(at, undefined, 0.34);
        this.burstP({ pool: 'add', count: 1, at: p, speed: [0, 0], life: [0.2, 0.24], size: [1.1, 1.1], grow: 0.2, c0: CRIT_HOT, shape: Shape.Star });
        this.ring(p, { style: 'soft', color: CRIT, r0: 0.1, r1: 1.05, dur: 0.34, width: 0.1, billboard: true });
        this.ring(p, { style: 'soft', color: CRIT_HOT, r0: 0.05, r1: 0.65, dur: 0.22, width: 0.05, billboard: true, delay: 0.05 });
        this.ring(c, { style: 'fire', color: CRIT_RED, r0: 0.15, r1: 0.95, dur: 0.45, width: 0.1, fadeOut: 0.6 });
        this.burstP({
          pool: 'add', count: this.lite(46), at: p, dir: 'screen', speed: [3.8, 6.5], life: [0.22, 0.42], size: [0.045, 0.065],
          c0: [CRIT_HOT, GOLD, CRIT], c1: CRIT_RED, drag: 4, shape: Shape.Spark, stretch: 0.05,
        });
        this.flash(p, 0xffc070, 12, 0.3);
        return 0.45;
      }
      case 'flask': {
        // a fire flask shatters: glass shards, a burst of flame, then fire over the 3×3 square
        const p = new THREE.Vector3(at.x, gy + 0.12, at.z);
        this.burstP({
          pool: 'add', count: this.lite(26), at: p, spread: 0.05, dir: 'hemi', speed: [1.4, 3.2], vy: 0.8, life: [0.35, 0.6], size: [0.05, 0.09],
          grow: 0.6, c0: GLASS, c1: EMBER, gravity: -7, drag: 1.2, shape: Shape.Shard, rotVel: 12, fadeOut: 0.4,
        });
        this.explode(p, this.reduced ? 0.8 : 1.15);
        this.fireBloom(at, gy);
        // a few tongues of flame linger on the burning square
        const left = this.lite(this.n(10));
        for (let i = 0; i < left; i++) {
          const fx = at.x + rand(-1.2, 1.2);
          const fz = at.z + rand(-1.2, 1.2);
          const delay = rand(0.1, 0.5);
          this.after(delay, () =>
            this.burstP({
              pool: 'add', count: 6, at: new THREE.Vector3(fx, gy + 0.05, fz), spread: 0.08, dir: 'up', cone: 0.25, speed: [0.5, 1.1],
              life: [0.35, 0.6], size: [0.14, 0.22], grow: 0.3, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, drag: 1.5, fadeOut: 0.6, flicker: 0.3,
            }),
          );
        }
        return 0.9;
      }
      case 'scroll': {
        // an ember scroll flares and burns away: a hot glow, curling flames, then ash drifting up
        this.burstP({ pool: 'add', count: 1, at, speed: [0, 0], life: [0.5, 0.55], size: [0.9, 0.9], grow: 0.4, c0: FIRE, c1: FIRE_DEEP, fadeIn: 0.15 });
        this.ring(at, { style: 'soft', color: EMBER, r0: 0.05, r1: 0.55, dur: 0.4, width: 0.06, billboard: true, delay: 0.1 });
        this.burstP({
          pool: 'add', count: this.lite(40), at, spread: 0.14, dir: 'up', cone: 0.5, speed: [0.4, 1.2], life: [0.3, 0.6], size: [0.1, 0.18],
          grow: 0.3, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, drag: 1.4, fadeOut: 0.6, flicker: 0.3,
        });
        this.burstP({
          pool: 'add', count: this.lite(18), at, spread: 0.12, dir: 'up', cone: 0.9, speed: [0.6, 1.6], life: [0.6, 1.1], size: [0.03, 0.045],
          c0: FIRE, c1: FIRE_DEEP, gravity: -1.2, drag: 0.8, shape: Shape.Spark, stretch: 0.04, flicker: 0.6,
        });
        this.after(0.25, () =>
          this.burstP({
            pool: 'norm', count: this.lite(30), at, spread: 0.16, speed: [0.05, 0.3], vy: 0.45, life: [1.1, 1.7], size: [0.035, 0.06],
            c0: [ASH, ASH_DARK], drag: 0.8, shape: Shape.Leaf, rotVel: 5, spin: 0.6, fadeIn: 0.1,
          }),
        );
        this.flash(at, 0xff8a3a, 7, 0.7, { hold: 0.3, flicker: 0.3 });
        return 0.75;
      }
      case 'glint':
        // a find: a bright star on the hero and a few motes of gold rising
        this.burstP({
          pool: 'add', count: 1, at: this.front(at, undefined, 0.3), speed: [0, 0], life: [0.55, 0.6], size: [0.55, 0.55], grow: 0.2, c0: GLINT,
          c1: GOLD, shape: Shape.Star, rotVel: 2, fadeIn: 0.3,
        });
        this.burstP({
          pool: 'add', count: this.lite(16), at, spread: 0.3, speed: [0, 0.15], vy: 0.7, life: [0.7, 1.1], size: [0.05, 0.09], grow: 0.3,
          c0: [GOLD, GLINT], c1: GOLD_DEEP, drag: 1.2, shape: Shape.Star, rotVel: 3, fadeIn: 0.15,
        });
        this.flash(at, 0xffe0a0, 4, 0.5);
        return 0.6;
      case 'ember':
        // a kill streak: embers swirl up around the hero over a ring of fire
        this.ring(c, { style: 'fire', color: EMBER, r0: 0.2, r1: 0.75, dur: 0.6, width: 0.08, fadeOut: 0.6 });
        this.burstP({
          pool: 'add', count: this.lite(40), at: new THREE.Vector3(at.x, gy + 0.1, at.z), spread: 0.4, disc: true, speed: [0, 0.1], vy: 1.4,
          life: [0.6, 1.0], size: [0.04, 0.07], c0: [FIRE_HOT, FIRE, EMBER], c1: FIRE_DEEP, spin: 4, radial: -0.15, drag: 0.6, flicker: 0.5,
          fadeIn: 0.1,
        });
        this.burstP({
          pool: 'add', count: this.lite(18), at, dir: 'up', cone: 0.7, speed: [1.5, 3], life: [0.5, 0.9], size: [0.03, 0.05], c0: FIRE,
          c1: FIRE_DEEP, gravity: -3, drag: 0.6, shape: Shape.Spark, stretch: 0.04, flicker: 0.5,
        });
        this.flash(at, 0xff8a3a, 6, 0.6);
        return 0.8;
      case 'smoke':
        // a smoke bomb bursting at the feet: a low dark puff rolling outward
        this.burstP({
          pool: 'norm', count: this.lite(22), at: new THREE.Vector3(at.x, gy + 0.12, at.z), spread: 0.15, dir: 'hemi', speed: [0.6, 1.6],
          life: [0.8, 1.3], size: [0.25, 0.4], grow: 2.6, c0: [SMOKE_GREY, SMOKE_DARK], c1: SMOKE_DARK, alpha: 0.6, drag: 2.2, shape: Shape.Smoke,
          rotVel: 1, fadeIn: 0.05,
        });
        return 0.6;
      case 'flare': {
        // a brazier roused: a tall tongue of flame, sparks thrown high, a warm flash
        this.burstP({
          pool: 'add', count: this.lite(34), at, spread: 0.08, dir: 'up', cone: 0.25, speed: [1.2, 2.4], life: [0.35, 0.65], size: [0.16, 0.26],
          grow: 0.35, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, drag: 1.2, fadeOut: 0.6, flicker: 0.3,
        });
        this.burstP({
          pool: 'add', count: this.lite(30), at, spread: 0.1, dir: 'up', cone: 0.6, speed: [1.8, 3.6], life: [0.6, 1.1], size: [0.025, 0.04],
          c0: [FIRE_HOT, FIRE], c1: FIRE_DEEP, gravity: -1.5, drag: 0.5, shape: Shape.Spark, stretch: 0.04, flicker: 0.5,
        });
        this.ring(new THREE.Vector3(at.x, at.y, at.z), { style: 'soft', color: FIRE, r0: 0.05, r1: 0.7, dur: 0.45, width: 0.06, billboard: true });
        this.flash(at, 0xff9a40, 10, 1.1, { hold: 0.35, flicker: 0.3 });
        return 1.1;
      }
      case 'splash':
        // water welling up: a slow ring spreading over the tile and a few droplets
        this.ring(c, { style: 'disc', color: L('#6fa6b8', 0.6), r0: 0.1, r1: 0.5, dur: 1.0, alpha: 0.25, fadeIn: 0.1, fadeOut: 0.6, y: gy + 0.03 });
        this.ring(c, { style: 'soft', color: L('#bfe4ee', 0.5), r0: 0.05, r1: 0.42, dur: 0.8, width: 0.025, alpha: 0.6, y: gy + 0.04, delay: 0.15 });
        this.burstP({
          pool: 'norm', count: this.lite(8), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.35, disc: true, dir: 'up', cone: 0.5,
          speed: [0.5, 1.1], life: [0.35, 0.6], size: [0.025, 0.04], c0: L('#a8d0dc', 1), alpha: 0.7, gravity: -6, drag: 0.4, fadeIn: 0.05,
        });
        return 1.0;
      case 'embers':
        // coals catching: a ring of fire running out over the tile, sparks and a low glow
        this.ring(c, { style: 'fire', color: EMBER, r0: 0.08, r1: 0.6, dur: 0.7, width: 0.09, fadeOut: 0.6 });
        this.burstP({
          pool: 'add', count: this.lite(22), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.4, disc: true, dir: 'up', cone: 0.5,
          speed: [0.6, 1.6], life: [0.5, 0.9], size: [0.025, 0.04], c0: [FIRE_HOT, FIRE, EMBER], c1: FIRE_DEEP, gravity: -1.2, drag: 0.6,
          shape: Shape.Spark, stretch: 0.03, flicker: 0.6,
        });
        this.flash(new THREE.Vector3(at.x, gy, at.z), 0xff6a2a, 4, 0.8);
        return 0.8;
      case 'mist':
        // darkness creeping in: black wisps curling low over the tile
        this.burstP({
          pool: 'norm', count: this.lite(12), at: new THREE.Vector3(at.x, gy + 0.12, at.z), spread: 0.45, disc: true, dir: 'ring', speed: [0.05, 0.25],
          vy: 0.08, life: [1.0, 1.6], size: [0.22, 0.34], grow: 1.8, c0: [VOID_ASH, SMOKE_DARK], alpha: 0.55, drag: 0.8, shape: Shape.Smoke,
          rotVel: 0.6, spin: 0.6, radial: -0.08, fadeIn: 0.35, fadeOut: 0.5,
        });
        return 1.2;
      case 'dispel':
        // darkness lifting: pale-gold motes rising where it stood
        this.burstP({
          pool: 'add', count: this.lite(12), at: new THREE.Vector3(at.x, gy + 0.1, at.z), spread: 0.4, disc: true, speed: [0, 0.08], vy: 0.6,
          life: [0.8, 1.3], size: [0.03, 0.05], c0: [GROVE_GOLD, GLINT], c1: GOLD_DEEP, drag: 0.6, fadeIn: 0.2, flicker: 0.3,
        });
        this.burstP({
          pool: 'norm', count: this.lite(6), at: new THREE.Vector3(at.x, gy + 0.3, at.z), spread: 0.35, disc: true, speed: [0, 0.05], vy: 0.4,
          life: [0.7, 1.0], size: [0.2, 0.3], grow: 2, c0: VOID_ASH, alpha: 0.4, drag: 0.6, shape: Shape.Smoke, rotVel: 0.8, fadeIn: 0.05,
        });
        return 1.0;
      case 'mend':
        // a dungeon's grace: a soft green-gold glow wrapping the figure
        this.burstP({ pool: 'add', count: 1, at, speed: [0, 0], life: [0.9, 1.0], size: [0.9, 0.9], grow: 1.25, c0: L('#d8f0a0', 0.6), fadeIn: 0.35, fadeOut: 0.6 });
        this.burstP({
          pool: 'add', count: this.lite(22), at: new THREE.Vector3(at.x, gy + 0.1, at.z), spread: 0.32, disc: true, speed: [0, 0.05], vy: 0.55,
          life: [0.9, 1.4], size: [0.035, 0.06], c0: [GROVE_GOLD, GROVE], c1: GROVE_DEEP, spin: 1.2, fadeIn: 0.25, flicker: 0.2,
        });
        this.ring(c, { style: 'disc', color: GROVE_GOLD, r0: 0.35, r1: 0.48, dur: 1.1, alpha: 0.35, fadeIn: 0.3, fadeOut: 0.5 });
        this.flash(at, 0xd8e890, 2.5, 1.0, { hold: 0.4 });
        return 1.1;
      case 'omen':
        // an ill omen: a cold breath curling round the figure
        this.ring(c, { style: 'soft', color: L('#8fb0ff', 1.4), r0: 0.7, r1: 0.25, dur: 0.9, width: 0.05, fadeIn: 0.2, fadeOut: 0.5 });
        this.burstP({
          pool: 'norm', count: this.lite(14), at: new THREE.Vector3(at.x, gy + 0.2, at.z), spread: 0.6, disc: true, speed: [0, 0.05], vy: 0.25,
          life: [0.9, 1.4], size: [0.16, 0.26], grow: 1.8, c0: L('#6a7a96', 0.9), alpha: 0.35, spin: -1.5, radial: -0.25, drag: 0.5,
          shape: Shape.Smoke, rotVel: 0.6, fadeIn: 0.3,
        });
        return 1.0;
      case 'blast': {
        // a powder barrel: a white-hot core, a rolling fire ball, a shock ring over the floor, sparks and black smoke
        const p = new THREE.Vector3(at.x, gy + 0.35, at.z);
        this.burstP({ pool: 'add', count: 1, at: p, speed: [0, 0], life: [0.22, 0.26], size: [2.2, 2.2], grow: 0.4, c0: CRIT_HOT, fadeIn: 0.01 });
        this.explode(p, this.reduced ? 1.1 : 1.8);
        this.burstP({
          pool: 'add', count: this.lite(40), at: p, spread: 0.25, dir: 'sphere', speed: [0.8, 2.4], vy: 0.6, life: [0.45, 0.8], size: [0.3, 0.45],
          grow: 2.2, c0: [FLAME_HOT, FLAME], c1: FLAME_DEEP, alpha: 0.85, drag: 3, fadeOut: 0.7, flicker: 0.2,
        });
        this.ring(c, { style: 'fire', color: EMBER, r0: 0.2, r1: 1.7, dur: 0.55, width: 0.16, fadeOut: 0.6 });
        this.ring(c, { style: 'soft', color: FIRE_HOT, r0: 0.1, r1: 2.1, dur: 0.35, width: 0.06, fadeOut: 0.7 });
        this.burstP({
          pool: 'norm', count: this.lite(26), at: new THREE.Vector3(at.x, gy + 0.1, at.z), spread: 0.4, disc: true, dir: 'ring', speed: [1.2, 2.6],
          vy: 0.15, life: [0.9, 1.5], size: [0.3, 0.45], grow: 2.4, c0: [SMOKE, SMOKE_DARK], c1: SMOKE_END, alpha: 0.6, drag: 2.2, shape: Shape.Smoke,
          rotVel: 1, fadeIn: 0.05,
        });
        this.after(0.2, () =>
          this.burstP({
            pool: 'norm', count: this.lite(18), at: new THREE.Vector3(at.x, gy + 0.6, at.z), spread: 0.35, speed: [0.1, 0.4], vy: 0.7, life: [1.4, 2.2],
            size: [0.4, 0.55], grow: 2.2, c0: [SMOKE_DARK, SMOKE], c1: SMOKE_END, alpha: 0.5, drag: 0.8, shape: Shape.Smoke, rotVel: 0.6, fadeIn: 0.2,
          }),
        );
        this.flash(p, 0xff8a3a, 26, 0.9, { flicker: 0.3 });
        return 1.2;
      }
      case 'crash':
        // a heavy fall: dust rolling out low over the floor, grit thrown up, a dull flash of sparks
        this.burstP({
          pool: 'norm', count: this.lite(30), at: new THREE.Vector3(at.x, gy + 0.06, at.z), spread: 0.35, disc: true, dir: 'ring', speed: [0.9, 2.0],
          vy: 0.12, life: [0.8, 1.3], size: [0.2, 0.3], grow: 2.6, c0: DUST, c1: DUST_END, alpha: 0.55, drag: 2.6, shape: Shape.Smoke, rotVel: 1,
          fadeIn: 0.05,
        });
        this.burstP({
          pool: 'norm', count: this.lite(16), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.3, disc: true, dir: 'up', cone: 0.8,
          speed: [1.2, 2.4], life: [0.4, 0.7], size: [0.03, 0.05], c0: STONE, gravity: -9, drag: 0.4, shape: Shape.Shard, rotVel: 10,
        });
        this.burstP({
          pool: 'add', count: this.lite(14), at: new THREE.Vector3(at.x, gy + 0.08, at.z), spread: 0.3, disc: true, dir: 'up', cone: 1,
          speed: [1, 2.2], life: [0.25, 0.45], size: [0.03, 0.04], c0: [FIRE_HOT, FIRE], c1: FIRE_DEEP, gravity: -6, drag: 1, shape: Shape.Spark,
          stretch: 0.03,
        });
        return 1.1;
      case 'ward': {
        // the sigil turns the blow: a blazing rune ring at the feet, a pale dome flashing round the figure
        this.ring(c, { style: 'rune', color: SEAL_CORE, r0: 0.25, r1: 0.85, dur: 1.0, width: 0.2, fadeOut: 0.5 });
        this.ring(c, { style: 'soft', color: GLINT, r0: 0.1, r1: 1.3, dur: 0.5, width: 0.06, fadeOut: 0.7 });
        const p = this.front(at, undefined, 0.2);
        this.burstP({ pool: 'add', count: 1, at: p, speed: [0, 0], life: [0.4, 0.45], size: [1.6, 1.6], grow: 0.6, c0: SEAL_CORE, fadeIn: 0.02 });
        this.ring(at, { style: 'soft', color: SEAL, r0: 0.2, r1: 0.75, dur: 0.45, width: 0.08, billboard: true });
        this.burstP({
          pool: 'add', count: this.lite(36), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.5, disc: true, dir: 'up', cone: 0.15,
          speed: [0.8, 1.6], life: [0.6, 1.0], size: [0.04, 0.07], c0: [SEAL_CORE, GLINT, SEAL], c1: FROST_DEEP, drag: 0.8, spin: 2, fadeIn: 0.1,
          flicker: 0.25,
        });
        this.flash(at, 0xcfe4ff, 14, 0.9, { hold: 0.2 });
        return 1.0;
      }
      case 'shaft':
        // a trinket offered: warm motes drifting down a soft column of light onto the figure
        this.burstP({
          pool: 'add', count: 1, at: new THREE.Vector3(at.x, gy + 0.9, at.z), speed: [0, 0], life: [1.5, 1.6], size: [1.4, 1.4], grow: 1.1,
          c0: L('#ffd98a', 0.5), fadeIn: 0.4, fadeOut: 0.5,
        });
        this.burstP({
          pool: 'add', count: this.lite(30), at: new THREE.Vector3(at.x, gy + 2.2, at.z), spread: 0.32, disc: true, speed: [0, 0.04], vy: -0.9,
          life: [1.3, 2.0], size: [0.03, 0.06], c0: [GOLD, GLINT, GROVE_GOLD], c1: GOLD_DEEP, drag: 0.2, fadeIn: 0.3, fadeOut: 0.5, flicker: 0.3,
        });
        this.ring(c, { style: 'disc', color: GROVE_GOLD, r0: 0.3, r1: 0.5, dur: 1.6, alpha: 0.4, fadeIn: 0.5, fadeOut: 0.5 });
        this.flash(new THREE.Vector3(at.x, gy + 1.4, at.z), 0xffd98a, 6, 1.6, { hold: 0.8 });
        return 1.6;
      case 'bloodglint':
        // the bloodstone drinks: a small red star and a few drops rising into the hero
        this.burstP({
          pool: 'add', count: 1, at: this.front(at, undefined, 0.3), speed: [0, 0], life: [0.5, 0.55], size: [0.45, 0.45], grow: 0.2,
          c0: L('#ff2a3a', 5), c1: L('#7a0010', 2), shape: Shape.Star, rotVel: 2, fadeIn: 0.3,
        });
        this.burstP({
          pool: 'add', count: this.lite(12), at: new THREE.Vector3(at.x, gy + 0.1, at.z), spread: 0.3, disc: true, speed: [0, 0.05], vy: 0.7,
          life: [0.6, 0.9], size: [0.035, 0.05], c0: L('#ff3040', 3), c1: L('#5a0008', 1), spin: 1.5, radial: -0.2, fadeIn: 0.2,
        });
        this.flash(at, 0xff3040, 3, 0.5);
        return 0.6;
      case 'bonebreak':
        // bones crushed underfoot: pale splinters and bone dust
        this.burstP({
          pool: 'norm', count: this.lite(22), at: new THREE.Vector3(at.x, gy + 0.08, at.z), spread: 0.2, disc: true, dir: 'up', cone: 1.1,
          speed: [1.2, 2.6], life: [0.45, 0.8], size: [0.035, 0.06], c0: L('#d8cdb4', 1), c1: L('#8a8070', 0.8), gravity: -9, drag: 0.5,
          shape: Shape.Shard, rotVel: 12,
        });
        this.burstP({
          pool: 'norm', count: this.lite(12), at: new THREE.Vector3(at.x, gy + 0.06, at.z), spread: 0.25, disc: true, dir: 'ring', speed: [0.4, 0.9],
          life: [0.7, 1.1], size: [0.16, 0.24], grow: 2.2, c0: L('#b8ae9a', 0.8), alpha: 0.45, drag: 2.5, shape: Shape.Smoke, rotVel: 1,
        });
        return 0.8;
      case 'lidburst':
        // a lid thrown aside from within: stone chips, grave dust and a breath of rot
        this.burstP({
          pool: 'norm', count: this.lite(24), at: new THREE.Vector3(at.x, gy + 0.45, at.z), spread: 0.35, dir: 'hemi', speed: [1.4, 3],
          life: [0.5, 0.9], size: [0.04, 0.08], c0: STONE, c1: L('#2e2a26', 1), gravity: -9, drag: 0.6, shape: Shape.Shard, rotVel: 10,
        });
        this.burstP({
          pool: 'norm', count: this.lite(22), at: new THREE.Vector3(at.x, gy + 0.4, at.z), spread: 0.4, dir: 'hemi', speed: [0.5, 1.4], life: [0.9, 1.4],
          size: [0.2, 0.3], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.55, drag: 2.2, shape: Shape.Smoke, rotVel: 1, fadeIn: 0.05,
        });
        this.burstP({
          pool: 'norm', count: this.lite(8), at: new THREE.Vector3(at.x, gy + 0.3, at.z), spread: 0.3, speed: [0.1, 0.3], vy: 0.3, life: [1.2, 1.8],
          size: [0.25, 0.35], grow: 2, c0: L('#3e4a2e', 0.9), alpha: 0.35, drag: 0.8, shape: Shape.Smoke, rotVel: 0.5, fadeIn: 0.2,
        });
        return 1.0;
      case 'ritual':
        // a rite completes: a column of red fire out of the circle, cinders thrown high
        this.ring(c, { style: 'rune', color: CRIT_RED, r0: 0.3, r1: 0.6, dur: 0.9, width: 0.2, fadeOut: 0.5 });
        this.ring(c, { style: 'fire', color: EMBER, r0: 0.1, r1: 1.1, dur: 0.6, width: 0.1, fadeOut: 0.6 });
        this.burstP({
          pool: 'add', count: this.lite(40), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.35, disc: true, dir: 'up', cone: 0.12,
          speed: [1.6, 3.2], life: [0.4, 0.7], size: [0.14, 0.24], grow: 0.4, c0: [L('#ff5a2a', 3), L('#ff2a1a', 2.5)], c1: L('#4a0606', 1), drag: 1,
          fadeOut: 0.6, flicker: 0.3,
        });
        this.burstP({
          pool: 'add', count: this.lite(24), at: new THREE.Vector3(at.x, gy + 0.1, at.z), spread: 0.4, disc: true, dir: 'up', cone: 0.5,
          speed: [2, 4], life: [0.7, 1.2], size: [0.03, 0.045], c0: [FIRE, EMBER], c1: FIRE_DEEP, gravity: -2, drag: 0.5, shape: Shape.Spark,
          stretch: 0.04, flicker: 0.5,
        });
        this.flash(new THREE.Vector3(at.x, gy + 0.6, at.z), 0xff3a1a, 12, 1.0, { hold: 0.3, flicker: 0.3 });
        return 1.0;
      case 'rise':
        // bones knitting into a figure: pale cold motes spiralling up and a dull flash
        this.burstP({
          pool: 'add', count: this.lite(30), at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.4, disc: true, speed: [0, 0.05], vy: 0.9,
          life: [0.6, 1.0], size: [0.03, 0.05], c0: [L('#dfe6ff', 3), L('#a8b4ff', 2)], c1: L('#3a3a6a', 1), spin: 4, radial: -0.25, fadeIn: 0.15,
          flicker: 0.3,
        });
        this.ring(c, { style: 'soft', color: L('#b8c4ff', 2), r0: 0.55, r1: 0.15, dur: 0.7, width: 0.05, fadeIn: 0.1, fadeOut: 0.4 });
        this.flash(at, 0xc8d4ff, 5, 0.7);
        return 0.8;
      case 'gold':
        this.burstP({
          pool: 'add', count: 24, at: new THREE.Vector3(at.x, at.y - 0.2, at.z), spread: 0.3, speed: [0, 0.2], vy: 0.9, life: [0.7, 1.1],
          size: [0.14, 0.22], grow: 0.3, c0: GOLD, c1: GOLD_DEEP, drag: 1.5, shape: Shape.Star, rotVel: 3, fadeIn: 0.1,
        });
        this.burstP({
          pool: 'add', count: 18, at: new THREE.Vector3(at.x, at.y - 0.2, at.z), dir: 'up', cone: 0.6, speed: [1.6, 2.6],
          life: [0.6, 0.9], size: [0.035, 0.045], c0: GOLD, c1: GOLD_DEEP, gravity: -5, drag: 0.5, shape: Shape.Spark, flicker: 0.4,
        });
        this.flash(at, 0xffd36b, 4, 0.5);
        return 0.9;
      case 'heal':
        this.burstP({
          pool: 'add', count: 32, at: new THREE.Vector3(at.x, gy + 0.15, at.z), spread: 0.35, disc: true, speed: [0, 0.05],
          vy: 0.8, life: [0.8, 1.2], size: [0.04, 0.07], c0: [GROVE, GROVE_GOLD], c1: GROVE_DEEP, spin: 2, fadeIn: 0.2, flicker: 0.25,
        });
        this.ring(c, { style: 'disc', color: GROVE, r0: 0.4, r1: 0.5, dur: 0.9, alpha: 0.5, fadeIn: 0.15, fadeOut: 0.5 });
        this.flash(at, 0x9be36b, 3, 0.8, { hold: 0.3 });
        return 0.9;
      case 'dust':
        this.burstP({
          pool: 'norm', count: 16, at: new THREE.Vector3(at.x, gy + 0.08, at.z), spread: 0.3, disc: true, dir: 'hemi',
          speed: [0.4, 1.0], life: [0.6, 0.9], size: [0.15, 0.2], grow: 2.4, c0: DUST, c1: DUST_END, alpha: 0.5, drag: 2.5,
          shape: Shape.Smoke, rotVel: 1, fadeIn: 0.1,
        });
        return 0.6;
      case 'ash':
        this.burstP({
          pool: 'norm', count: 40, at: new THREE.Vector3(at.x, at.y + 0.8, at.z), spread: 0.6, speed: [0, 0.1], vy: -0.3,
          life: [1.4, 2], size: [0.04, 0.07], c0: [ASH, ASH_DARK], drag: 0.5, shape: Shape.Leaf, rotVel: 5, spin: 0.5, fadeIn: 0.15,
        });
        this.burstP({
          pool: 'add', count: 10, at, spread: 0.4, speed: [0, 0.2], vy: 0.2, life: [0.6, 1.1], size: [0.03, 0.04], c0: EMBER,
          c1: FIRE_DEEP, flicker: 0.7,
        });
        return 1.5;
      case 'spawn': {
        this.ring(c, {
          style: 'portal', color: VIOLET, r0: 0.02, r1: 0.58, dur: 1.25, width: 0.1, fadeIn: 0.05, fadeOut: 0.3, ease: (x) => easeOut(x * 4),
        });
        this.ring(c, { style: 'soft', color: VIOLET, r0: 0.55, r1: 0.62, dur: 1.25, width: 0.05, fadeOut: 0.3 });
        this.burstP({
          pool: 'add', count: 46, at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.55, disc: true, speed: [0, 0.05],
          vy: 0.55, life: [0.7, 1.1], size: [0.04, 0.07], c0: [VIOLET, L('#e0c8ff', 4)], c1: VIOLET_DEEP, spin: 5, radial: -0.25,
          fadeIn: 0.15, flicker: 0.3,
        });
        this.burstP({
          pool: 'norm', count: 26, at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.45, disc: true, speed: [0, 0.05],
          vy: 0.7, life: [0.9, 1.3], size: [0.14, 0.2], grow: 2.2, c0: VOID_ASH, alpha: 0.65, spin: 3.5, drag: 0.6, shape: Shape.Smoke,
          fadeIn: 0.2, rotVel: 1,
        });
        this.flash(new THREE.Vector3(at.x, gy + 0.4, at.z), 0xb48cff, 8, 1.1, { hold: 0.4, flicker: 0.2 });
        return 1.2;
      }
      case 'seal':
        this.ring(c, { style: 'rune', color: SEAL, r0: 0.3, r1: 1.4, dur: 1.1, width: 0.26, fadeOut: 0.5 });
        this.ring(c, { style: 'soft', color: SEAL_CORE, r0: 0.1, r1: 1.7, dur: 0.7, width: 0.06, fadeOut: 0.6 });
        this.ring(c, { style: 'disc', color: SEAL, r0: 0.6, r1: 0.9, dur: 1.0, alpha: 0.5, fadeOut: 0.6 });
        this.burstP({
          pool: 'add', count: 44, at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 1.1, disc: true, dir: 'up', cone: 0.2,
          speed: [0.6, 1.4], life: [0.8, 1.3], size: [0.04, 0.07], c0: [SEAL, SEAL_CORE], c1: FROST_DEEP, drag: 0.8, spin: 1,
          fadeIn: 0.15, flicker: 0.25,
        });
        this.flash(new THREE.Vector3(at.x, gy + 0.6, at.z), 0x7fb8ff, 10, 1.1, { hold: 0.3 });
        return 1.1;
      case 'door': {
        const count = this.n(26);
        for (let i = 0; i < count; i++) {
          const d = this.norm.def();
          d.x = at.x + rand(-0.45, 0.45);
          d.y = gy + rand(0.1, 1.1);
          d.z = at.z + rand(-0.45, 0.45);
          d.vx = rand(-0.15, 0.15);
          d.vy = rand(-0.2, 0);
          d.vz = rand(-0.15, 0.15);
          d.gravity = -0.5;
          d.drag = 1.5;
          d.life = rand(0.7, 1.1);
          d.size0 = rand(0.06, 0.12);
          d.size1 = d.size0 * 2.5;
          this.col(d, DUST, DUST_END);
          d.alpha = 0.45;
          d.shape = Shape.Smoke;
          d.rot = Math.random() * 6;
          d.fadeIn = 0.2;
          this.norm.emit(d);
        }
        this.burstP({
          pool: 'norm', count: 10, at: new THREE.Vector3(at.x, gy + 0.05, at.z), spread: 0.4, disc: true, dir: 'ring',
          speed: [0.4, 0.8], life: [0.6, 0.9], size: [0.16, 0.22], grow: 2, c0: DUST, c1: DUST_END, alpha: 0.45, drag: 2.5,
          shape: Shape.Smoke, rotVel: 1,
        });
        return 0.8;
      }
      case 'confetti': {
        const wave = () => {
          this.burstP({
            pool: 'add', count: 70, at: new THREE.Vector3(at.x, gy + 0.2, at.z), dir: 'up', cone: 0.45, speed: [4, 6.5],
            life: [1.2, 1.8], size: [0.04, 0.055], c0: [GOLD, EMBER, FIRE], c1: FIRE_DEEP, gravity: -5.5, drag: 0.7,
            shape: Shape.Spark, stretch: 0.04, flicker: 0.3,
          });
          this.burstP({
            pool: 'add', count: 26, at: new THREE.Vector3(at.x, gy + 1.4, at.z), spread: 0.7, speed: [0.2, 0.8], life: [0.6, 1.2],
            size: [0.12, 0.2], grow: 0.3, c0: GOLD, c1: GOLD_DEEP, gravity: -0.6, drag: 1, shape: Shape.Star, rotVel: 3, fadeIn: 0.15,
          });
          this.burstP({
            pool: 'norm', count: 34, at: new THREE.Vector3(at.x, gy + 0.3, at.z), dir: 'up', cone: 0.6, speed: [3.5, 5.5],
            life: [1.6, 2.2], size: [0.07, 0.1], c0: [CONF_GOLD, CONF_EMBER], gravity: -3, drag: 1.6, shape: Shape.Leaf, rotVel: 12,
          });
        };
        wave();
        this.after(0.35, wave);
        this.flash(new THREE.Vector3(at.x, gy + 1, at.z), 0xffc860, 10, 1.2, { hold: 0.3 });
        return 1.6;
      }
    }
  }

  // ---------------------------------------------------------------- lifecycle

  update(dt: number, time: number): void {
    dt = Math.min(Math.max(dt, 0), 0.1);
    this.uTime.value = time;
    const list = this.running;
    this.running = [];
    const keep: Running[] = [];
    for (const r of list) {
      r.t += dt;
      let alive = false;
      try {
        alive = r.tick(r.t, dt);
      } catch (err) {
        console.error('[fx]', err);
      }
      if (alive) keep.push(r);
      else r.end?.();
    }
    this.running = keep.concat(this.running);
    this.add.update(dt);
    this.norm.update(dt);
    this.lights.update(dt);
  }

  setReducedMotion(v: boolean): void {
    steadyFlashes = v;
    this.reduced = v;
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.mul = q === 'low' ? 0.4 : q === 'medium' ? 0.7 : 1;
    for (const l of this.lights.lights) {
      if (q === 'low') l.removeFromParent();
      else if (!l.parent) this.root.add(l);
    }
  }

  dispose(): void {
    for (const r of this.running) r.end?.();
    this.running = [];
    this.add.dispose();
    this.norm.dispose();
    this.lights.dispose();
    for (const g of [this.ringFlat, this.ringBill, this.sphere, this.crystal, this.dome, this.veil]) g.dispose();
    for (const g of [...(this.arrowGeo ?? []), ...(this.boltGeo ?? [])]) g.dispose();
    this.spearGeo?.dispose();
    for (const m of [this.ringAdd, this.ringNorm, this.coreMat, this.domeMat, this.veilMat, this.ribbonMat, this.iceMat]) m.dispose();
    this.root.removeFromParent();
    this.scene.remove(this.root);
  }
}

export function createFx(scene: THREE.Scene, quality: Quality): FxSystem {
  return new Fx(scene, quality);
}
