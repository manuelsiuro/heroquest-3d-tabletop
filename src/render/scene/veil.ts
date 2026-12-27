// What the unexplored part of a dungeon looks like: a dim plain of rock or ruin in the setting's colour
// under drifting mist. The picture is a function of the view ray alone (where it meets the floor's plane),
// so walls, floors and empty ground hidden by the fog of war all show the same thing: nothing of the
// layout can be read in it. The fog of war (fog.ts) paints it over what is not explored, and the
// backdrop here fills the screen round the board.

import * as THREE from 'three';
import type { BiomeDef } from '../biomes';
import { makeCanvas } from '../canvas';
import { OUTPUT_GLSL } from '../glsl';
import { rng } from '../../lib/math';

const SIZE = 256;

/** Tileable value noise over the unit square, `cells` to a side. */
function noise(cells: number, seed: number) {
  const r = rng(seed);
  const v = Float32Array.from({ length: cells * cells }, () => r());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = x * cells;
    const fy = y * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const at = (i: number, j: number) => v[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    const u = s(fx - ix);
    const w = s(fy - iy);
    return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - w) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * w;
  };
}

/** The pattern, made once: rock seen from above (red), mist (green), tumbled blocks (blue). */
let pattern: THREE.DataTexture | null = null;
function patternTexture(): THREE.DataTexture {
  if (pattern) return pattern;
  const octaves = (seed: number, first: number, n: number) => {
    const o = Array.from({ length: n }, (_, i) => noise(first << i, seed + i * 7));
    return (x: number, y: number) => o.reduce((a, f, i) => a + f(x, y) * 0.5 ** (i + 1), 0) / (1 - 0.5 ** n);
  };
  const lump = octaves(3, 5, 5);
  const mist = octaves(71, 3, 4);
  // ridges: folds of the noise, lit from one side
  const rock = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) rock[y * SIZE + x] = 1 - Math.abs(lump(x / SIZE, y / SIZE) * 2 - 1);
  // blocks: fallen masonry of every size and turn, none on the board's grid
  const [c, g] = makeCanvas(SIZE, SIZE);
  g.fillStyle = '#3c3c3c';
  g.fillRect(0, 0, SIZE, SIZE);
  const r = rng(19);
  for (let i = 0; i < 150; i++) {
    const w = 4 + r() * 13;
    const h = 3 + r() * 6;
    const a = r() * Math.PI;
    const k = 70 + r() * 90;
    const [px, py] = [r() * SIZE, r() * SIZE];
    for (const dx of [-SIZE, 0, SIZE])
      for (const dy of [-SIZE, 0, SIZE]) {
        g.save();
        g.translate(px + dx, py + dy);
        g.fillStyle = 'rgba(0,0,0,0.5)';
        g.rotate(a);
        g.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
        g.fillStyle = `rgb(${k},${k},${k})`;
        g.fillRect(-w / 2, -h / 2, w, h);
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(-w / 2, -h / 2, w, 1.5);
        g.restore();
      }
  }
  const blocks = g.getImageData(0, 0, c.width, c.height).data;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const lit = rock[i] - rock[((y + SIZE - 2) % SIZE) * SIZE + ((x + SIZE - 2) % SIZE)];
      data[i * 4] = Math.max(0, Math.min(255, 255 * (0.12 + 0.5 * rock[i] ** 2 + lit * 2.2)));
      data[i * 4 + 1] = 255 * mist(x / SIZE, y / SIZE);
      data[i * 4 + 2] = blocks[i * 4];
      data[i * 4 + 3] = 255;
    }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return (pattern = t);
}

/** Renderer teardown: frees the pattern on the graphics card (its pixels stay, for the next World). */
export function disposeVeil() {
  pattern?.dispose();
}

export interface VeilUniforms {
  uVeilTex: { value: THREE.Texture };
  /** The rock's colour, the mist's, and what the distance fades to. */
  uVeilRock: { value: THREE.Color };
  uVeilMist: { value: THREE.Color };
  uVeilFar: { value: THREE.Color };
  /** 0 rock … 1 fallen masonry. */
  uVeilRuin: { value: number };
  /** 0: the open air (haze, `uHaze`), 1: under a roof. */
  uVeil: { value: number };
}

/** Settings built by hands, whose ground beyond is fallen masonry (the others': raw rock). */
const MASONRY = new Set(['breach', 'yard', 'drowned', 'ruin', 'throne', 'flooded']);

export function veilUniforms(biome?: BiomeDef): VeilUniforms {
  const on = !!biome && !biome.open;
  const rock = new THREE.Color(biome?.rock ?? 0);
  const sky = new THREE.Color(biome?.sky ?? 0);
  // greyer than the setting itself: the rooms keep the colour
  const grey = (c: THREE.Color) => {
    const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    return c.lerp(new THREE.Color(l, l, l * 1.1), 0.4);
  };
  // every setting equally dim, whatever its stone
  const level = (c: THREE.Color, to: number) => c.multiplyScalar(to / Math.max(0.001, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b));
  return {
    uVeilTex: { value: patternTexture() },
    uVeilRock: { value: level(grey(rock.lerp(sky, 0.35)), 0.075) },
    uVeilMist: { value: level(grey(sky), 0.042) },
    uVeilFar: { value: new THREE.Color(biome?.background ?? 0) },
    uVeilRuin: { value: biome?.outside && MASONRY.has(biome.outside) ? 1 : 0 },
    uVeil: { value: on ? 1 : 0 },
  };
}

/** GLSL: `unseenAt(eye, ray, time)`, the unexplored as this ray sees it. */
export const VEIL_GLSL = /* glsl */ `
uniform sampler2D uVeilTex;
uniform vec3 uVeilRock, uVeilMist, uVeilFar, uHaze;
uniform float uVeilRuin, uVeil;
vec3 veilAt(vec3 eye, vec3 ray, float time) {
  float down = max(-ray.y, 0.02);
  float t = eye.y / down;
  float lod = clamp(log2(t * 0.045), 0.0, 5.0);
  vec2 p = eye.xz + ray.xz * t;
  // the mist hangs above the ground, so it slides over it as the view moves
  vec2 q = eye.xz + ray.xz * ((eye.y - 1.4) / down);
  vec3 a = textureLod(uVeilTex, p * 0.055, lod).rgb;
  float form = mix(a.r, a.b * 0.75 + a.r * 0.35, uVeilRuin);
  float m = textureLod(uVeilTex, q * 0.031 + time * vec2(0.004, 0.0027), lod).g * 0.6
          + textureLod(uVeilTex, q * 0.073 - time * vec2(0.003, 0.0061), lod).g * 0.4;
  m = smoothstep(0.32, 0.72, m);
  vec3 c = uVeilRock * form * (1.0 - 0.65 * m) + uVeilMist * m;
  return mix(uVeilFar, c, exp(-max(t - 7.0, 0.0) * 0.045));
}
/** In the open air: banks of haze drifting over the hint of rising ground. */
vec3 hazeAt(vec3 eye, vec3 ray, float time) {
  float down = max(-ray.y, 0.02);
  float t = eye.y / down;
  float lod = clamp(log2(t * 0.045), 0.0, 5.0);
  vec2 p = eye.xz + ray.xz * t;
  vec2 q = eye.xz + ray.xz * ((eye.y - 2.0) / down);
  float form = textureLod(uVeilTex, p * 0.034, lod).r;
  float m = textureLod(uVeilTex, q * 0.024 + time * vec2(0.004, 0.0027), lod).g * 0.6
          + textureLod(uVeilTex, q * 0.061 - time * vec2(0.003, 0.0061), lod).g * 0.4;
  m = smoothstep(0.3, 0.72, m);
  return uHaze * mix(0.42 + 0.95 * form, 1.12, m);
}
vec3 unseenAt(vec3 eye, vec3 ray, float time) {
  return uVeil > 0.5 ? veilAt(eye, ray, time) : hazeAt(eye, ray, time);
}`;

/** The veil behind everything: drawn only where nothing else is. */
export function veilBackdrop(uniforms: Record<string, THREE.IUniform>): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
varying vec3 vRay;
void main() {
  vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
  vRay = mat3(inverse(viewMatrix)) * (far.xyz / far.w);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vRay;
uniform float uFogTime;
${VEIL_GLSL}
void main() {
  gl_FragColor = vec4(unseenAt(cameraPosition, normalize(vRay), uFogTime), 1.0);
${OUTPUT_GLSL}
}`,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'veil';
  mesh.frustumCulled = false;
  mesh.renderOrder = 50; // after the board, so only bare pixels are drawn
  mesh.userData.noAO = true;
  return mesh;
}
