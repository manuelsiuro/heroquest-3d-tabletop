// Fog of war as one small DataTexture (one texel per tile): R = visible now,
// G = explored. Floor, wall and rock shaders sample it by world position, so
// unexplored tiles lie under the veil (veil.ts), explored-but-unseen tiles are dim and cold, and
// visible tiles are lit. Values ease towards their targets for a soft reveal.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { BiomeDef } from '../biomes';
import { VEIL_GLSL, veilBackdrop, veilUniforms, type VeilUniforms } from './veil';

const COLD = new THREE.Color(0.66, 0.72, 0.88);
/** The light on what was seen and is out of sight now: cold, drawn towards the setting's own air so a warm one does not turn blue. */
function seenTint(biome?: BiomeDef): THREE.Color {
  if (!biome || biome.open) return COLD.clone();
  const air = new THREE.Color(biome.sky);
  const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  air.lerp(new THREE.Color(1, 1, 1).multiplyScalar(lum(air)), 0.4);
  return COLD.clone().lerp(air.multiplyScalar(lum(COLD) / lum(air)), 0.65);
}

/** Unexplored land in the open air: half its haze's light by day; at night all of it and a little more, for it never goes black. */
function unseenHaze(hex: number): THREE.Color {
  const c = new THREE.Color(hex);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const day = THREE.MathUtils.smoothstep(lum, 0.015, 0.15);
  // a night's haze is nearly grey, or it would read as deep water
  return c.lerp(new THREE.Color(lum, lum, lum * 1.06), 0.88 * (1 - day)).multiplyScalar(THREE.MathUtils.lerp(1.5, 0.5, day));
}

export class FogOfWar {
  readonly texture: THREE.DataTexture;
  private data: Uint8Array;
  private cur: Float32Array; // [vis, explored] per tile, current
  private target: Float32Array;
  private uniforms: { uFogTex: { value: THREE.Texture }; uFogSize: { value: THREE.Vector2 }; uFogTime: { value: number }; uHaze: { value: THREE.Color }; uSeen: { value: number }; uSeenTint: { value: THREE.Color } } & VeilUniforms;
  private backdrop: ReturnType<typeof veilBackdrop> | null = null;
  private dirty = true;
  /** The tiles the last `set` made explored (a big board shows the chunks near them, see boardChunks.ts). */
  readonly fresh: number[] = [];

  /** In the open air (`biome.open`) unseen land lies under a pale haze instead of the dark plain, and seen land keeps more of its light. */
  constructor(
    private b: Board,
    biome?: BiomeDef,
  ) {
    const n = b.w * b.h;
    const haze = biome?.open ? biome.fog : undefined;
    this.data = new Uint8Array(n * 4);
    this.cur = new Float32Array(n * 2);
    this.target = new Float32Array(n * 2);
    this.texture = new THREE.DataTexture(this.data, b.w, b.h, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
    this.uniforms = {
      uFogTex: { value: this.texture },
      uFogSize: { value: new THREE.Vector2(b.w, b.h) },
      uFogTime: { value: 0 },
      uHaze: { value: haze === undefined ? new THREE.Color(0, 0, 0) : unseenHaze(haze) },
      uSeen: { value: haze === undefined ? 0.6 : 0.72 },
      uSeenTint: { value: seenTint(biome) },
      ...veilUniforms(biome),
    };
  }

  /**
   * New targets. Rock tiles borrow the brightest floor neighbour so outer walls
   * (which sit on a floor/rock edge) are lit with their room.
   */
  set(visible: ArrayLike<number>, explored: ArrayLike<number>, instant = false) {
    const { w, h, region } = this.b;
    this.fresh.length = 0;
    for (let i = 0; i < w * h; i++) {
      let v = visible[i] ? 1 : 0;
      let e = explored[i] || visible[i] ? 1 : 0;
      if (region[i] < 0) {
        const x = i % w;
        const y = (i - x) / w;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const j = ny * w + nx;
            if (region[j] < 0) continue;
            if (visible[j]) v = 1;
            if (explored[j] || visible[j]) e = 1;
          }
      }
      if (e && !this.target[i * 2 + 1]) this.fresh.push(i);
      this.target[i * 2] = v;
      this.target[i * 2 + 1] = e;
    }
    if (instant) this.cur.set(this.target);
    this.dirty = true;
  }

  update(dt: number, reducedMotion: boolean, time = 0) {
    this.uniforms.uFogTime.value = reducedMotion ? 0 : time;
    if (!this.dirty) return;
    const k = reducedMotion ? 1 : Math.min(1, dt * 3.2);
    let moving = false;
    for (let i = 0; i < this.cur.length; i++) {
      const d = this.target[i] - this.cur[i];
      if (Math.abs(d) > 0.004) {
        this.cur[i] += d * k;
        moving = true;
      } else this.cur[i] = this.target[i];
    }
    for (let i = 0; i < this.cur.length / 2; i++) {
      this.data[i * 4] = this.cur[i * 2] * 255;
      this.data[i * 4 + 1] = this.cur[i * 2 + 1] * 255;
    }
    this.texture.needsUpdate = true;
    this.dirty = moving;
  }

  /** What fills the screen round the board. */
  veil(): THREE.Object3D {
    return (this.backdrop ??= veilBackdrop({ ...this.uniforms }));
  }

  /** What a shader needs to look the fog up itself (cutaway.ts `settle`). */
  get lookup() {
    return { uFogTex: this.uniforms.uFogTex, uFogSize: this.uniforms.uFogSize };
  }

  /** Is this tile explored (or visible) right now, at the target state? */
  explored(i: number) {
    return this.target[i * 2 + 1] > 0.5;
  }

  /** Adds fog sampling to a (cloned) standard material. Chains earlier hooks. */
  apply<M extends THREE.Material>(m: M): M {
    const u = this.uniforms;
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey?.bind(m);
    m.onBeforeCompile = (shader, renderer) => {
      prev?.call(m, shader, renderer);
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFogWorld;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
{
  vec4 fp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  fp = instanceMatrix * fp;
  #endif
  vFogWorld = (modelMatrix * fp).xyz;
}`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vFogWorld;
uniform sampler2D uFogTex;
uniform vec2 uFogSize;
uniform float uFogTime;
uniform float uSeen;
uniform vec3 uSeenTint;
float fogKnown = 1.0;
${VEIL_GLSL}
float fogHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float fogNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fogHash(i), fogHash(i + vec2(1.0, 0.0)), f.x),
    mix(fogHash(i + vec2(0.0, 1.0)), fogHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
{
  vec2 fuv = vec2((vFogWorld.x + uFogSize.x * 0.5) / uFogSize.x, (vFogWorld.z + uFogSize.y * 0.5) / uFogSize.y);
  vec4 fv0 = texture2D(uFogTex, fuv);
  float tMist = uFogTime * 0.08;
  vec2 mp = vFogWorld.xz * 0.65 + vec2(tMist, -tMist * 0.7);
  float n1 = fogNoise(mp);
  float n2 = fogNoise(mp * 2.15 + vec2(-tMist * 1.4, tMist * 0.9));
  float mist = n1 * 0.62 + n2 * 0.38;
  float edge = clamp((1.0 - abs(fv0.g * 2.0 - 1.0)) + (1.0 - abs(fv0.r * 2.0 - 1.0)) * 0.5, 0.0, 1.0);
  vec2 warp = (vec2(n1, n2) - 0.5) * (0.38 / uFogSize) * edge;
  vec4 fv = texture2D(uFogTex, clamp(fuv + warp, vec2(0.0), vec2(1.0)));
  // what stands outside the board sinks into the veil further out: the table has no edge
  fv.rg *= 1.0 - smoothstep(mix(3.0, 1.5, uVeil), mix(11.0, 6.5, uVeil), length(max(abs(vFogWorld.xz) - uFogSize * 0.5, 0.0)));
  vec3 c = gl_FragColor.rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 dim = mix(vec3(lum), c, 0.45) * uSeenTint * uSeen;
  float visEdge = smoothstep(0.08 + (mist - 0.5) * 0.18, 0.92 + (mist - 0.5) * 0.14, fv.r);
  float expEdge = smoothstep(0.06 + (mist - 0.5) * 0.22, 0.94 + (mist - 0.5) * 0.16, fv.g);
  c = mix(dim, c, visEdge);
  vec3 hidden = vec3(0.0);
  if (expEdge < 0.999) hidden = unseenAt(cameraPosition, normalize(vFogWorld - cameraPosition), uFogTime);
  fogKnown = expEdge;
  c = mix(hidden, c, expEdge);
  float rim = fv.g * (1.0 - fv.g) * 4.0 * mist;
  c += uSeenTint * 0.1 * rim * (0.45 + 0.55 * visEdge);
  gl_FragColor.rgb = c;
}`
        )
        // the air's own fog goes by depth, which would draw the hidden walls: none of it on the veil
        .replace('#include <fog_fragment>', `vec3 fogBare = gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb = mix(fogBare, gl_FragColor.rgb, fogKnown);`);
    };
    m.customProgramCacheKey = () => `fog6:${prevKey ? prevKey() : ''}`;
    return m;
  }

  dispose() {
    this.texture.dispose();
    this.backdrop?.geometry.dispose();
    this.backdrop?.material.dispose();
    this.backdrop?.removeFromParent();
  }
}
