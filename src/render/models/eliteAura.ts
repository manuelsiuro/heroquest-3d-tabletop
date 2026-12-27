// Elite auras: the trait's glow and particles round an elite figure's base (scene/figures.ts).
// Built like a set piece (pieceKit.ts: SetPiece, particles, decals), conventions as in pieceKit.ts.

import * as THREE from 'three';
import { type ParticlePool, Rate, Shape } from '../fx/particles';
import type { EliteTrait } from '../../engine/types';
import type { LightAnchor, Quality } from '../types';
import { excludeFromOverride, flameFlicker, type FlameSpec } from './flame';
import { clamp01, rand } from '../../lib/math';
import { modelsReducedMotion } from './motion';
import { cachedGeo } from './kitCache';
import { base, budget, decal, decalMaterial, disposeBase, emit, flamesOf, fxDust, fxEmber, poolOf, type Base, type SetPiece, tickBase } from './pieceKit';
import { glowCard, ringTex } from './setpieceKit';

/** The aura colour of each trait (the scene tints figures with its own, warmer ELITE_COLOR). */
const AURA_COLOR: Record<EliteTrait, string> = { burning: '#ff6a24', armoured: '#8fb6ff', swift: '#c8fff0', vampiric: '#c4142a' };

export interface AuraProp extends SetPiece {
  readonly trait: EliteTrait;
  /** 0..1 overall strength (fade in/out, hide on death). */
  setStrength(k: number): void;
}

/** What every trait builds on; `R` is the base's radius, `q` the particle budget. */
interface AuraBase {
  b: Base;
  ringMat: THREE.MeshBasicMaterial;
  R: number;
  quality: Quality;
  q: number;
}

/** A trait's own show, `tick` at the aura's strength every frame. */
interface Aura {
  light?: LightAnchor;
  tick(dt: number, t: number, strength: number): void;
}

/** Flame licks round the base, embers rising. */
function burningAura({ b, ringMat, R, quality, q }: AuraBase): Aura {
  const n = quality === 'low' ? 5 : 8;
  const specs: FlameSpec[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    specs.push({ x: Math.cos(a) * R, y: 0.0, z: Math.sin(a) * R, w: 0.09, h: 0.15 + (i % 3) * 0.035, seed: i * 1.7 });
  }
  const f = flamesOf(b, specs, b.root);
  const add = poolOf(b, 80, 'add');
  const rate = new Rate();
  const light: LightAnchor = { position: new THREE.Vector3(0, 0.2, 0), color: 0xff7a2a, intensity: 0.5, flicker: 0.6 };
  return {
    light,
    tick(dt, t, strength) {
      f.object.visible = strength > 0.05;
      f.object.scale.setScalar(Math.max(0.001, strength));
      ringMat.opacity = 0.45 * strength * (modelsReducedMotion() ? 1 : 0.8 + 0.2 * Math.sin(t * 9));
      light.intensity = 0.5 * strength * flameFlicker(t, 0.7);
      for (let k = rate.tick(dt, 7 * q * strength); k > 0; k--) {
        const a = rand(0, Math.PI * 2);
        fxEmber(add, Math.cos(a) * R, 0.1, Math.sin(a) * R, 0.6, 0.9);
      }
    },
  };
}

/** A slow steel-blue shimmer band. */
function armouredAura({ b, ringMat, R }: AuraBase): Aura {
  const band = glowCard(
    { uTime: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: new THREE.Color(AURA_COLOR.armoured).multiplyScalar(1.2) } },
    'uniform float uTime; uniform float uAlpha; uniform vec3 uColor;',
    `  float y = vUv.y;
  float band = fract(vUv.x - uTime * 0.08);
  float sweep = pow(smoothstep(0.0, 0.5, band) * smoothstep(1.0, 0.5, band), 3.0);
  float cells = step(0.82, fract(vUv.x * 36.0)) + step(0.86, fract(y * 5.0 + floor(vUv.x * 36.0) * 0.5));
  float a = uAlpha * pow(1.0 - y, 2.0) * smoothstep(0.0, 0.05, y) * (0.18 + 0.82 * sweep) * (0.7 + 0.3 * min(cells, 1.0));`,
  );
  b.owned.push(band);
  const mesh = new THREE.Mesh(
    cachedGeo(`sp:aura_band:${R}`, () => new THREE.CylinderGeometry(R * 1.05, R * 1.12, 0.36, 40, 1, true).translate(0, 0.18, 0)),
    band,
  );
  mesh.renderOrder = 10;
  excludeFromOverride(mesh);
  b.root.add(mesh);
  return {
    tick(_dt, t, strength) {
      band.uniforms.uTime.value = modelsReducedMotion() ? t * 0.3 : t;
      band.uniforms.uAlpha.value = 0.9 * strength;
      ringMat.opacity = (0.35 + (modelsReducedMotion() ? 0 : 0.1 * Math.sin(t * 1.3))) * strength;
    },
  };
}

/** A ribbon arc (1.7 rad) round the figure at radius `rr`, u along the arc. */
const arcGeo = (rr: number) =>
  cachedGeo(`sp:aura_arc:${rr.toFixed(3)}`, () => {
    const seg = 24;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const a = u * 1.7;
      const w = 0.012 + 0.03 * u;
      for (const s of [-1, 1]) {
        pos.push(Math.cos(a) * rr, s * w, Math.sin(a) * rr);
        uv.push(u, s > 0 ? 1 : 0);
      }
      if (i < seg) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  });

/** Wind streaks circling, a little dust kicked up. */
function swiftAura({ b, ringMat, R, quality, q }: AuraBase): Aura {
  const wind = glowCard(
    { uAlpha: { value: 1 }, uColor: { value: new THREE.Color(AURA_COLOR.swift).multiplyScalar(1.1) } },
    'uniform float uAlpha; uniform vec3 uColor;',
    `  float head = pow(vUv.x, 2.2);
  float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
  float a = uAlpha * head * smoothstep(0.0, 0.6, across) * smoothstep(1.0, 0.92, vUv.x);`,
  );
  b.owned.push(wind);
  const streaks = [
    { r: R * 1.05, y: 0.1, tilt: 0.1, speed: 5.2, ph: 0 },
    { r: R * 1.18, y: 0.26, tilt: -0.14, speed: 4.1, ph: 2.1 },
    { r: R * 0.98, y: 0.4, tilt: 0.08, speed: 6, ph: 4.2 },
  ].slice(0, quality === 'low' ? 2 : 3);
  const meshes = streaks.map((s) => {
    const holder = new THREE.Group();
    holder.position.y = s.y;
    holder.rotation.x = s.tilt;
    const m = new THREE.Mesh(arcGeo(s.r), wind);
    m.renderOrder = 10;
    excludeFromOverride(m);
    holder.add(m);
    b.root.add(holder);
    return m;
  });
  const norm = poolOf(b, 30, 'normal');
  return {
    tick(dt, t, strength) {
      wind.uniforms.uAlpha.value = 0.85 * strength;
      ringMat.opacity = 0.18 * strength;
      meshes.forEach((m, i) => {
        const s = streaks[i];
        // spin counter-clockwise seen from above (the head of each arc leads)
        m.rotation.y = -(t * s.speed * (modelsReducedMotion() ? 0.25 : 1) + s.ph);
      });
      if (!modelsReducedMotion() && Math.random() < dt * 3 * q * strength) {
        const a = rand(0, Math.PI * 2);
        fxDust(norm, Math.cos(a) * R, 0.02, Math.sin(a) * R, -Math.sin(a) * 0.6, Math.cos(a) * 0.6, 0.5);
      }
    },
  };
}

/** Dark red mist welling up round the base. */
function mistPuff(norm: ParticlePool, R: number) {
  const a = rand(0, Math.PI * 2);
  const rr = R * rand(0.7, 1.15);
  emit(norm, {
    x: Math.cos(a) * rr,
    y: rand(0.02, 0.1),
    z: Math.sin(a) * rr,
    vx: -Math.sin(a) * 0.08,
    vy: rand(0.04, 0.12),
    vz: Math.cos(a) * 0.08,
    drag: 0.6,
    life: rand(1.4, 2.2),
    size0: 0.16,
    size1: 0.34,
    r0: 0.3,
    g0: 0.015,
    b0: 0.03,
    r1: 0.08,
    g1: 0.0,
    b1: 0.01,
    alpha: 0.55,
    fadeIn: 0.3,
    fadeOut: 0.6,
    rot: rand(0, 6),
    rotVel: rand(-0.5, 0.5),
    shape: Shape.Smoke,
  });
}

/** A drop of blood drifting round the figure. */
function bloodDrop(add: ParticlePool, R: number) {
  const a = rand(0, Math.PI * 2);
  const rr = R * rand(0.5, 1.1);
  emit(add, {
    x: Math.cos(a) * rr,
    y: rand(0.05, 0.25),
    z: Math.sin(a) * rr,
    vy: rand(0.12, 0.3),
    ox: 0,
    oz: 0,
    spin: modelsReducedMotion() ? 0.3 : 1.2,
    life: rand(1.2, 1.8),
    size0: 0.035,
    size1: 0.02,
    r0: 1.6,
    g0: 0.04,
    b0: 0.08,
    r1: 0.5,
    g1: 0.0,
    b1: 0.02,
    alpha: 0.9,
    fadeIn: 0.2,
    fadeOut: 0.5,
    shape: Shape.Soft,
  });
}

/** Dark red mist with drifting drops, the rim beating like a heart. */
function vampiricAura({ b, ringMat, R, q }: AuraBase): Aura {
  const norm = poolOf(b, 90, 'normal');
  const add = poolOf(b, 60, 'add');
  const mist = new Rate();
  const drops = new Rate();
  const under = decalMaterial(ringTex(), '#3a0208', false, 0.6);
  b.owned.push(under);
  const shade = decal(R * 2.8, under, 0.006, 1);
  b.root.add(shade);
  return {
    tick(dt, t, strength) {
      under.opacity = 0.55 * strength;
      // a slow double heartbeat on the rim
      const beat = modelsReducedMotion() ? 0.5 : Math.max(0, Math.sin(t * 5.2)) ** 6 + 0.6 * Math.max(0, Math.sin(t * 5.2 - 0.9)) ** 6;
      ringMat.opacity = strength * (0.28 + 0.35 * beat);
      for (let k = mist.tick(dt, 8 * q * strength); k > 0; k--) mistPuff(norm, R);
      for (let k = drops.tick(dt, 7 * q * strength); k > 0; k--) bloodDrop(add, R);
    },
  };
}

const AURAS: Record<EliteTrait, (a: AuraBase) => Aura> = {
  burning: burningAura,
  armoured: armouredAura,
  swift: swiftAura,
  vampiric: vampiricAura,
};

/**
 * A subtle aura to parent to a figure's base (origin at the base centre, `radius` ≈ the
 * base's radius).
 */
export function createEliteAura(trait: EliteTrait, quality: Quality = 'medium', radius = 0.34): AuraProp {
  const b = base(`aura:${trait}`);
  const ringMat = decalMaterial(ringTex(), AURA_COLOR[trait], true, 0.5);
  b.owned.push(ringMat);
  b.root.add(decal(radius * 2.6, ringMat, 0.008, 2));
  const aura = AURAS[trait]({ b, ringMat, R: radius, quality, q: budget(quality) });
  let strength = 1;
  return {
    root: b.root,
    light: aura.light,
    trait,
    setStrength(k) {
      strength = clamp01(k);
    },
    update(dt, t) {
      tickBase(b, dt, t);
      aura.tick(dt, t, strength);
    },
    dispose() {
      disposeBase(b);
    },
  };
}
