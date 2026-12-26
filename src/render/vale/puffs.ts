// Tufts of cotton wool: soft cards that always face the view (the map's camera never turns), lit as
// if they were round by the shape painted into them. Cloud over the unknown, mist and smoke are all
// made of these (clouds.ts); a few hundred cost one draw and a few thousand triangles.

import * as THREE from 'three';
import { rng, smoothstep, vnoise } from '../../lib/math';
import { OUTPUT_GLSL, VNOISE_GLSL } from '../glsl';
import type { Skylight } from './hours';

/** Kinds of tuft, in a 2 × 2 picture. */
const KINDS = 4;

/** Each tuft's slope (r, g), how high it swells (b) and how thick its wool is (a). */
export function woolTexture(px: number): THREE.DataTexture {
  const data = new Uint8Array(px * px * 4 * 4);
  const W = px * 2;
  for (let kind = 0; kind < KINDS; kind++) {
    const r = rng(90 + kind * 7);
    const balls = Array.from({ length: 11 }, (_, i) => {
      const a = i * 2.4 + r();
      const out = i < 3 ? r() * 0.14 : 0.22 + r() * 0.3;
      return { x: Math.cos(a) * out * 1.12, y: Math.sin(a) * out * 0.86, r: i < 3 ? 0.38 + r() * 0.1 : 0.17 + r() * 0.17 };
    });
    const high = new Float32Array(px * px);
    const thick = new Float32Array(px * px);
    for (let j = 0; j < px; j++)
      for (let i = 0; i < px; i++) {
        // the strands pull the edges about
        const [u, v] = [(i / (px - 1)) * 2 - 1, (j / (px - 1)) * 2 - 1];
        const s = kind * 11;
        const x = u + (vnoise(u * 3.1 + s, v * 3.1, 1) - 0.5) * 0.22 + (vnoise(u * 9 + s, v * 9, 2) - 0.5) * 0.09;
        const y = v + (vnoise(u * 3.1 + s, v * 3.1, 3) - 0.5) * 0.22 + (vnoise(u * 9 + s, v * 9, 4) - 0.5) * 0.09;
        let h = 0;
        let t = 0;
        for (const b of balls) {
          const d2 = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r);
          if (d2 < 1) h = Math.max(h, Math.sqrt(1 - d2) * b.r);
          t += Math.exp(-d2 * 1.5);
        }
        const k = j * px + i;
        high[k] = h + (vnoise(u * 14 + s, v * 14, 5) - 0.5) * 0.035;
        const rim = smoothstep(1, 0.72, Math.hypot(u, v));
        thick[k] = Math.min(1, t * 0.62) * rim;
      }
    const soft = (f: Float32Array, i: number, j: number) => {
      let sum = 0;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) sum += f[Math.min(px - 1, Math.max(0, j + y)) * px + Math.min(px - 1, Math.max(0, i + x))];
      return sum / 9;
    };
    const D = Math.round(px / 38);
    const [ox, oy] = [(kind % 2) * px, Math.floor(kind / 2) * px];
    for (let j = 0; j < px; j++)
      for (let i = 0; i < px; i++) {
        const gx = ((soft(high, i + D, j) - soft(high, i - D, j)) * px) / (4 * D);
        const gy = ((soft(high, i, j + D) - soft(high, i, j - D)) * px) / (4 * D);
        const len = Math.hypot(gx, gy, 0.8);
        const k = ((j + oy) * W + i + ox) * 4;
        data[k] = 127.5 - (gx / len) * 127;
        data[k + 1] = 127.5 - (gy / len) * 127;
        data[k + 2] = Math.max(0, Math.min(1, high[j * px + i] / 0.46)) * 255;
        data[k + 3] = thick[j * px + i] * 255;
      }
  }
  const t = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const FRAG = /* glsl */ `
uniform sampler2D uWool;
uniform vec3 uSun, uSunCol, uSkyCol, uGroundCol, uTint;
varying vec2 vUv;
varying float vCalm, vFlip, vThin, vClear, vTone, vTop;
varying vec3 vRight, vUp, vOut;
${VNOISE_GLSL}
void main() {
  vec4 t = texture2D(uWool, vUv);
  // fine strands, for whoever comes close
  float strand = vnoise(vUv * vec2(74.0, 58.0)) * 0.6 + vnoise(vUv * vec2(140.0, 170.0)) * 0.4 - 0.5;
  t.a += strand * 0.22 * (1.0 - t.a) * smoothstep(0.05, 0.3, t.a);
  t.b += strand * 0.16;
  // where it thins out, only the thick of the wool is left
  float a = smoothstep(vThin, vThin + 0.42, t.a) * vClear;
  if (a < 0.02) discard;
  vec2 s = t.xy * 2.0 - 1.0;
  s = (s + strand * 0.14) * (1.0 - vCalm);
  s.x *= vFlip;
  vec3 n = normalize(s.x * vRight + s.y * vUp + sqrt(max(0.0, 1.0 - dot(s, s))) * vOut);
  float wrap = dot(n, uSun) * 0.5 + 0.5;
  vec3 light = uSunCol * wrap * wrap * 0.95 + mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5) * 0.8;
  // its folds and its underside lie in its own shade; a thin edge lets the light through
  light *= mix(0.62 + vCalm * 0.3, 1.0, smoothstep(0.1, 0.75, t.b)) * mix(0.74, 1.06, vTop);
  light += uSunCol * (1.0 - smoothstep(0.15, 0.7, t.a)) * 0.16;
  gl_FragColor = vec4(light * uTint * vTone, a);
${OUTPUT_GLSL}
}
`;

/** What every tuft's vertex shader starts with; `stand(at, half)` puts the card at a world point, a little before it, clear of the ground. */
const VERT_HEAD = /* glsl */ `
uniform float uTime;
attribute vec4 look; // kind, mirrored (1 or -1), tone, a number of its own (0..1)
varying vec2 vUv;
varying float vCalm, vFlip, vThin, vClear, vTone, vTop;
varying vec3 vRight, vUp, vOut;
void stand(vec3 at, vec2 half_) {
  vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vOut = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vFlip = look.y;
  vTone = look.z;
  vTop = position.y * 0.5 + 0.5;
  vCalm = 0.0;
  vec2 cell = vec2(mod(look.x, 2.0), floor(look.x / 2.0));
  vUv = (vec2(position.x * look.y, position.y) * 0.485 + 0.5 + cell) * 0.5;
  gl_Position = projectionMatrix * viewMatrix * vec4(at + vOut * half_.y * 0.8 + vRight * position.x * half_.x + vUp * position.y * half_.y, 1.0);
}
`;

/** `count` tufts drawn in the order given, moved by `body` (GLSL of main) from the per-tuft attributes. */
export function tufts(wool: THREE.Texture, u: Skylight, count: number, body: string, attributes: Record<string, THREE.InstancedBufferAttribute>, tint: string, seed: number, uniforms: Record<string, THREE.IUniform> = {}): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = count;
  const r = rng(seed);
  const look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) look.set([Math.floor(r() * KINDS), r() < 0.5 ? -1 : 1, 0.93 + r() * 0.1, r()], i * 4);
  g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4));
  for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a);
  const m = new THREE.ShaderMaterial({
    uniforms: { uWool: { value: wool }, uTint: { value: new THREE.Color(tint) }, uTime: u.uTime, uSun: u.uSun, uSunCol: u.uSunCol, uSkyCol: u.uSkyCol, uGroundCol: u.uGroundCol, ...uniforms },
    vertexShader: VERT_HEAD + body,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
