// Spell, combat, trap and ambient effects for the board: the FxSystem the scene owns.
//
// This file is the kit (see kit.ts) the effects are built from:
//  - two particle pools (additive for fire/sparks/magic, normal for smoke/dust/leaves),
//  - flat or camera-facing "ring" quads with a procedural shader (shock rings, fire
//    rings, rune circles, a portal, soft glow discs),
//  - camera-facing ribbons (lightning, wind streaks),
//  - a few small owned meshes (fireball core, ice crystals, ice dome, veil, arrows, spears),
// plus a pool of at most three point lights for flashes (none at 'low').
// The effects themselves are tables of functions: SPELL_FX (spellTable.ts), BOLTS and the
// blows (strikes.ts), TRAP_FX (traps.ts), BURSTS (bursts.ts) and ITEM_FX (items.ts).
//
// Every public call returns the length of its main moment in seconds (for projectiles:
// travel time plus a short impact beat); smoke and embers may linger a little longer.

import * as THREE from 'three';
import type { BurstKind, FxSystem, ItemFx, ItemFxOptions, Quality, SpellVisual } from '../types';
import type { TrapType } from '../../engine/types';
import { ParticlePool, Rate, Shape, type ParticleDef } from './particles';
import { clamp01, easeOutCubic, pickRandom, rand } from '../../lib/math';
import { L } from './palette';
import { OUTPUT_GLSL, VNOISE_GLSL } from '../glsl';
import { Ribbon } from './ribbon';
import { AXIS_Z, UP, _d, envelope, ground, lift, randomDir, type BurstOpts, type FlashOpts, type FxKit, type RGB, type RingOpts, type RingStyle, type Tick, type V3 } from './kit';
import { SPELL_FX } from './spellTable';
import { BOLTS, drain, eliteFlare, impact } from './strikes';
import { TRAP_FX } from './traps';
import { BURSTS } from './bursts';
import { ITEM_FX } from './items';
import { TINTS, type TintId } from './tints';

/** Per quality tier: the particle multiplier, and whether flashes light the scene. */
const TIER: Record<Quality, { particles: number; flashes: boolean }> = {
  low: { particles: 0.4, flashes: false },
  medium: { particles: 0.7, flashes: true },
  high: { particles: 1, flashes: true },
};

const LIGHT_SCALE = 0.55;
/** Rings cover many pixels: keep their energy well below the sparks'. */
const RING_GAIN = 0.5;
const _flashPos = new THREE.Vector3();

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

const RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha, uR, uW, uTime, uStyle, uSeed;
varying vec2 vUv;
${VNOISE_GLSL}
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
  ${OUTPUT_GLSL}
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
${VNOISE_GLSL}
void main() {
  float f = max(dot(normalize(vN), normalize(vV)), 0.0);
  float n = vnoise(vP.xy * 3.5 + vec2(uTime * 5.0, -uTime * 3.0)) * 0.6 + vnoise(vP.zy * 6.0 - uTime * 6.0) * 0.4;
  vec3 col = mix(uColor, uCore, pow(f, 2.5)) * (0.65 + 0.7 * n);
  float a = pow(f, 1.3) * uAlpha;
  gl_FragColor = vec4(col, a);
  ${OUTPUT_GLSL}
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
${VNOISE_GLSL}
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
  ${OUTPUT_GLSL}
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
${VNOISE_GLSL}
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
  ${OUTPUT_GLSL}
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
  ${OUTPUT_GLSL}
}
`;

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
  /** Reduced motion: the lights hold steady instead of flickering. */
  steady = false;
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
      const fl = s.flicker > 0 && !this.steady ? 1 - s.flicker * Math.random() : 1;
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

interface Running {
  t: number;
  tick: Tick;
  end?: () => void;
}

const RING_STYLE: Record<RingStyle, number> = { soft: 0, fire: 1, rune: 2, portal: 3, disc: 4 };

class Fx implements FxSystem, FxKit {
  readonly root = new THREE.Group();
  readonly add: ParticlePool;
  readonly norm: ParticlePool;
  private lights: FlashLights;
  private running: Running[] = [];
  quality: Quality;
  /** The quality tier's share of particles (density adds reduced motion). */
  private mul = 1;
  reduced = false;
  readonly cam = new THREE.Vector3(0, 14, 12);
  readonly uTime = { value: 0 };

  // owned resources
  private ringFlat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private ringBill = new THREE.PlaneGeometry(2, 2);
  private sphere = new THREE.SphereGeometry(1, 18, 14);
  readonly crystal: THREE.LatheGeometry;
  readonly dome = domeGeometry();
  readonly veil = new THREE.CylinderGeometry(0.5, 0.42, 1.25, 40, 1, true).translate(0, 0.625, 0);
  private ringAdd: THREE.ShaderMaterial;
  private ringNorm: THREE.ShaderMaterial;
  private coreMat: THREE.ShaderMaterial;
  readonly domeMat: THREE.ShaderMaterial;
  readonly veilMat: THREE.ShaderMaterial;
  private ribbonMat: THREE.ShaderMaterial;
  readonly iceMat: THREE.MeshStandardMaterial;
  /** Missile and spear meshes, built on first use. */
  private cache = new Map<string, THREE.BufferGeometry[]>();

  constructor(scene: THREE.Scene, quality: Quality) {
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

  /** Particles per particle asked for: the tier's share, halved with reduced motion. */
  get density() {
    return this.mul * (this.reduced ? 0.5 : 1);
  }

  n(k: number) {
    return Math.max(1, Math.round(k * this.density));
  }

  run(tick: Tick, end?: () => void) {
    this.running.push({ t: 0, tick, end });
  }

  after(delay: number, fn: () => void) {
    this.run((t) => {
      if (t < delay) return true;
      fn();
      return false;
    });
  }

  col(d: ParticleDef, c0: RGB, c1: RGB) {
    d.r0 = c0[0];
    d.g0 = c0[1];
    d.b0 = c0[2];
    d.r1 = c1[0];
    d.g1 = c1[1];
    d.b1 = c1[2];
  }

  emitN(pool: ParticlePool, count: number, fill: (d: ParticleDef, i: number, n: number) => void) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const d = pool.def();
      fill(d, i, n);
      pool.emit(d);
    }
  }

  stream(pool: ParticlePool, dur: number, perSec: number, fill: (d: ParticleDef, t: number, i: number) => void) {
    const rate = new Rate();
    this.run((t, dt) => {
      const n = rate.tick(dt, perSec * this.density);
      for (let i = 0; i < n; i++) {
        const d = pool.def();
        fill(d, t, i);
        pool.emit(d);
      }
      return t < dur;
    });
  }

  burstP(o: BurstOpts) {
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
      const c0 = (Array.isArray(o.c0[0]) ? pickRandom(o.c0 as readonly RGB[]) : o.c0) as RGB;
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

  ring(at: V3, o: RingOpts) {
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
    const ease = o.ease ?? easeOutCubic;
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

  core(color: RGB, hot: RGB, radius: number) {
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
  fly(
    from: V3,
    to: V3,
    speed: number,
    arc: number,
    minT: number,
    onFly: (p: V3, prev: V3, dir: V3, dt: number) => void,
    onHit: () => void,
    /** Releases the missile: after the hit, or when the system is disposed mid-flight. */
    cleanup?: () => void,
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
    }, cleanup);
    return T;
  }

  /** Emit `count` particles spread along the segment prev→p using a builder. */
  trail(pool: ParticlePool, count: number, prev: V3, p: V3, build: (d: ParticleDef) => void) {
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

  flash(at: V3, color: number, peak: number, dur: number, opts?: FlashOpts) {
    if (!TIER[this.quality].flashes) return;
    // Lift the light a little so a figure standing at `at` is lit, not blown out.
    const p = _flashPos.copy(at);
    p.y += 0.35;
    this.lights.flash(p, color, peak * LIGHT_SCALE, dur, opts);
  }

  /** The visible surface of a figure at `to`, nudged towards `from` (or the camera). */
  front(to: V3, from?: V3, by = 0.28): V3 {
    const dir = new THREE.Vector3();
    if (from) dir.subVectors(from, to);
    if (!from || dir.lengthSq() < 1e-4) dir.subVectors(this.cam, to);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) return to.clone();
    return dir.normalize().multiplyScalar(by).add(to);
  }
  ribbon(n: number, core: number): Ribbon {
    const r = new Ribbon(n, this.ribbonMat, core);
    this.root.add(r.mesh);
    return r;
  }

  geometries(key: string, build: () => THREE.BufferGeometry[]): THREE.BufferGeometry[] {
    let g = this.cache.get(key);
    if (!g) this.cache.set(key, (g = build()));
    return g;
  }

  // ---------------------------------------------------------------- the effects

  spell(id: SpellVisual, from: V3, to: V3): number {
    return SPELL_FX[id].play(this, from, to);
  }

  bolt(kind: keyof typeof BOLTS, from: V3, to: V3): number {
    return BOLTS[kind](this, from, to);
  }

  item(kind: ItemFx, from: V3, to: V3, tint: TintId, o: ItemFxOptions = {}): number {
    return ITEM_FX[kind].play({ k: this, from, to, tint: TINTS[tint], reach: o.reach ?? 1, size: o.size ?? 1, arc: o.arc ?? 0, time: o.time ?? 0.3 });
  }

  impact(at: V3, damaged: boolean): number {
    return impact(this, at, damaged);
  }

  drain(from: V3, to: V3): number {
    return drain(this, from, to);
  }

  eliteFlare(at: V3, color: THREE.ColorRepresentation): number {
    return eliteFlare(this, at, color);
  }

  trap(kind: TrapType, at: V3): number {
    const gy = ground(at);
    return TRAP_FX[kind](this, gy, lift(at, gy));
  }

  burst(kind: BurstKind, at: V3): number {
    const gy = ground(at);
    return BURSTS[kind](this, at, gy, lift(at, gy));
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
    this.lights.steady = v;
    this.reduced = v;
  }

  /**
   * `keepLights` (the FPS governor's steps): the flash lights stay as they are, so the scene's light
   * count and its shaders don't change mid-quest; at 'low' they simply stay dark.
   */
  setQuality(q: Quality, keepLights = false): void {
    this.quality = q;
    this.mul = TIER[q].particles;
    if (keepLights) return;
    for (const l of this.lights.lights) {
      if (!TIER[q].flashes) l.removeFromParent();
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
    for (const list of this.cache.values()) for (const g of list) g.dispose();
    for (const m of [this.ringAdd, this.ringNorm, this.coreMat, this.domeMat, this.veilMat, this.ribbonMat, this.iceMat]) m.dispose();
    this.root.removeFromParent();
  }
}

export function createFx(scene: THREE.Scene, quality: Quality): FxSystem {
  return new Fx(scene, quality);
}
