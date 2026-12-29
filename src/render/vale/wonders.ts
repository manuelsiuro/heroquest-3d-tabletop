// What some lands have in their air (a recipe's `raise`): the turning beams of lighthouses, northern
// lights, a second sun and the bands of its light. Each is one draw, moved by its shader, laid over the picture as light.

import * as THREE from 'three';
import { OUTPUT_GLSL, VNOISE_GLSL } from '../glsl';
import type { Wonder, WonderStage } from './recipe';
import { afloat } from './stage';

/** A light on a tower: where, how high its lamp hangs (world units), its colour, how far it reaches (tiles), and the fact that lights it. */
export interface Beam {
  x: number;
  y: number;
  up: number;
  color: string;
  reach: number;
  /** Tells by the facts whether it burns. */
  lit(facts: readonly string[]): boolean;
}

const add = (o: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) =>
  new THREE.ShaderMaterial({ ...o, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

/** Two cones of light from every lamp that burns, turning. */
export function raiseBeams({ scene, land, light: u, own }: WonderStage, beams: readonly Beam[]): Wonder {
  const g = own(new THREE.InstancedBufferGeometry());
  // a long flat fan along +X, and the same upright, so that it has a body from above
  const fan = (up: boolean) => [0, 0, 0, 1, up ? 0.075 : 0, up ? 0 : 0.11, 1, up ? -0.075 : 0, up ? 0 : -0.11];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...fan(false), ...fan(true)], 3));
  g.instanceCount = beams.length * 2;
  const spot = new Float32Array(beams.length * 8);
  const tint = new Float32Array(beams.length * 8);
  const c = new THREE.Color();
  beams.forEach((b, i) => {
    const at = afloat(land, b.x, b.y, b.up);
    c.set(b.color);
    for (const k of [0, 1]) {
      spot.set([at.x, at.y, at.z, i * 1.7 + k * Math.PI], (i * 2 + k) * 4);
      tint.set([c.r, c.g, c.b, 0], (i * 2 + k) * 4);
    }
  });
  const tints = new THREE.InstancedBufferAttribute(tint, 4);
  g.setAttribute('spot', new THREE.InstancedBufferAttribute(spot, 4));
  g.setAttribute('tint', tints);
  const it = new THREE.Mesh(g, own(add({
    uniforms: { uTime: u.uTime, uGlow: u.uGlow, uMist: u.uMist },
    vertexShader: /* glsl */ `
uniform float uTime;
attribute vec4 spot, tint; // tint: its colour, and how far it reaches (0: dark)
varying vec3 vTint;
varying vec2 vAlong;
void main() {
  float a = spot.w + uTime * 0.5;
  vec3 p = position * tint.w;
  p.y -= position.x * tint.w * 0.06;
  vAlong = vec2(position.x, (abs(position.z) + abs(position.y)) * 9.0);
  vTint = tint.rgb;
  vec3 at = spot.xyz + vec3(p.x * cos(a) - p.z * sin(a), p.y, p.x * sin(a) + p.z * cos(a));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uGlow, uMist;
varying vec3 vTint;
varying vec2 vAlong;
void main() {
  float a = pow(1.0 - vAlong.x, 1.6) * (0.34 * uGlow + 0.35 * uMist);
  gl_FragColor = vec4(vTint * a, 1.0);
  #include <colorspace_fragment>
}`,
  })));
  it.frustumCulled = false;
  it.renderOrder = 4;
  scene.add(it);
  return {
    stage(facts) {
      beams.forEach((b, i) => {
        for (const k of [0, 1]) tint[(i * 2 + k) * 4 + 3] = b.lit(facts) ? b.reach * 0.2 : 0;
      });
      tints.needsUpdate = true;
    },
  };
}

/** Curtains of northern light over a line of points, by night. `low`: they hang down to the ground there until a fact. */
export function raiseAurora({ scene, land, light: u, own }: WonderStage, curtains: ReadonlyArray<{ line: ReadonlyArray<readonly [number, number]>; up: number; tall: number }>, low?: { nth: number; until: string }): Wonder {
  const parts: Array<{ p: number[]; own: number[] }> = curtains.map(({ line, up, tall }, k) => {
    const curve = new THREE.CatmullRomCurve3(line.map(([x, y]) => afloat(land, x, y).setY(up)));
    const pts = curve.getSpacedPoints(48);
    const p: number[] = [];
    const ownA: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const [ta, tb] = [(i - 1) / 48, i / 48];
      for (const [q, t, v] of [[a, ta, 0], [b, tb, 0], [b, tb, 1], [a, ta, 0], [b, tb, 1], [a, ta, 1]] as const) {
        p.push(q.x, q.y + v * tall, q.z);
        ownA.push(t, v, k, up);
      }
    }
    return { p, own: ownA };
  });
  const g = own(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap((x) => x.p), 3));
  g.setAttribute('own', new THREE.Float32BufferAttribute(parts.flatMap((x) => x.own), 4));
  const hang = { value: -1 };
  const it = new THREE.Mesh(g, own(add({
    uniforms: { uTime: u.uTime, uNight: u.uNight, uSnow: u.uSnow, uRain: u.uRain, uHang: hang },
    vertexShader: /* glsl */ `
uniform float uTime, uHang, uNight;
attribute vec4 own; // along it, up it, which one, how high it hangs
varying vec3 vOwn;
void main() {
  vOwn = own.xyz;
  vec3 p = position;
  float t = own.x * 17.0 + own.z * 4.0;
  p.z += (sin(t + uTime * 0.23) * 0.35 + sin(t * 2.3 - uTime * 0.31) * 0.16) * (0.6 + own.y * 0.6);
  p.x += sin(t * 0.7 + uTime * 0.17) * 0.25;
  if (own.y < 0.5 && abs(own.z - uHang) < 0.5) p.y -= own.w * 0.72 * sin(own.x * 3.1416);
  // (by day there is nothing of it to draw)
  gl_Position = uNight < 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime, uNight, uSnow, uRain;
varying vec3 vOwn;
${VNOISE_GLSL}
void main() {
  // rays that stand side by side and run along it
  float x = vOwn.x * 60.0 + vOwn.z * 31.0;
  float ray = vnoise(vec2(x + uTime * 0.6, vOwn.z)) * 0.6 + vnoise(vec2(x * 2.7 - uTime * 0.9, 4.0)) * 0.4;
  float fold = 0.35 + 0.65 * vnoise(vec2(vOwn.x * 7.0 - uTime * 0.12, vOwn.z * 5.0));
  float up = smoothstep(0.0, 0.10, vOwn.y) * pow(1.0 - vOwn.y, 1.5 + ray);
  vec3 c = mix(vec3(0.10, 0.95, 0.50), vec3(0.45, 0.22, 0.95), smoothstep(0.12, 0.75, vOwn.y + (ray - 0.5) * 0.3));
  float ends = smoothstep(0.0, 0.15, vOwn.x) * smoothstep(1.0, 0.85, vOwn.x);
  float a = up * fold * (0.35 + ray * 0.9) * ends * uNight * (1.0 - 0.6 * max(uRain, smoothstep(0.3, 1.0, uSnow)));
  if (a < 0.004) discard;
  gl_FragColor = vec4(c * a * 0.62, 1.0);
  #include <colorspace_fragment>
}`,
  })));
  it.frustumCulled = false;
  it.renderOrder = 7;
  scene.add(it);
  return {
    stage(facts) {
      hang.value = low && !facts.includes(low.until) ? low.nth : -1;
    },
  };
}

/** A small second sun over a point, its rays turning slowly; `strength` by the facts (0: out). */
export function raiseSun({ scene, land, light: u, own }: WonderStage, at: { x: number; y: number; up: number }, strength: (facts: readonly string[]) => number): Wonder {
  const p = afloat(land, at.x, at.y, at.up);
  const card = own(new THREE.PlaneGeometry(2, 2));
  const power = { value: 1 };
  const it = new THREE.Mesh(card, own(new THREE.ShaderMaterial({
    uniforms: { uTime: u.uTime, uNight: u.uNight, uAt: { value: p }, uPower: power },
    vertexShader: /* glsl */ `
uniform vec3 uAt;
uniform float uPower;
varying vec2 vP;
void main() {
  vP = position.xy;
  vec4 at = viewMatrix * vec4(uAt, 1.0);
  at.xy += position.xy * 1.9 * step(0.01, uPower);
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */ `
uniform float uTime, uNight, uPower;
varying vec2 vP;
${VNOISE_GLSL}
void main() {
  float d = length(vP);
  if (d > 1.0) discard;
  float a = atan(vP.y, vP.x);
  float ray = vnoise(vec2(a * 4.0 + uTime * 0.05, 1.0)) * vnoise(vec2(a * 9.0 - uTime * 0.08, 5.0));
  float disc = smoothstep(0.075, 0.06, d);
  float glow = pow(1.0 - d, 6.0) * 0.6 + ray * pow(1.0 - d, 2.5) * 0.42;
  vec3 c = vec3(1.0, 0.985, 0.93) * disc * 4.0 + mix(vec3(1.0, 0.93, 0.76), vec3(0.85, 0.90, 1.0), uNight) * glow;
  gl_FragColor = vec4(c * uPower, 1.0);
${OUTPUT_GLSL}
}`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })));
  it.frustumCulled = false;
  it.renderOrder = 7;
  scene.add(it);
  return { stage: (facts) => void (power.value = strength(facts)) };
}
