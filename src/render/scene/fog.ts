// Fog of war as one small DataTexture (one texel per tile): R = visible now,
// G = explored. Floor, wall and rock shaders sample it by world position, so
// unexplored tiles are black, explored-but-unseen tiles are dim and cold, and
// visible tiles are lit. Values ease towards their targets for a soft reveal.

import * as THREE from 'three';
import type { Board } from '../../engine/board';

export class FogOfWar {
  readonly texture: THREE.DataTexture;
  private data: Uint8Array;
  private cur: Float32Array; // [vis, explored] per tile, current
  private target: Float32Array;
  private uniforms: { uFogTex: { value: THREE.Texture }; uFogSize: { value: THREE.Vector2 } };
  private dirty = true;
  /** The tiles the last `set` made explored (a big board shows the chunks near them, see boardChunks.ts). */
  readonly fresh: number[] = [];

  constructor(private b: Board) {
    const n = b.w * b.h;
    this.data = new Uint8Array(n * 4);
    this.cur = new Float32Array(n * 2);
    this.target = new Float32Array(n * 2);
    this.texture = new THREE.DataTexture(this.data, b.w, b.h, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
    this.uniforms = { uFogTex: { value: this.texture }, uFogSize: { value: new THREE.Vector2(b.w, b.h) } };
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

  update(dt: number, reducedMotion: boolean) {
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
uniform vec2 uFogSize;`
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
{
  vec2 fuv = vec2((vFogWorld.x + uFogSize.x * 0.5) / uFogSize.x, (vFogWorld.z + uFogSize.y * 0.5) / uFogSize.y);
  vec4 fv = texture2D(uFogTex, fuv);
  vec3 c = gl_FragColor.rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 dim = mix(vec3(lum), c, 0.35) * vec3(0.62, 0.68, 0.85) * 0.42;
  c = mix(dim, c, smoothstep(0.0, 1.0, fv.r));
  c *= smoothstep(0.0, 1.0, fv.g);
  gl_FragColor.rgb = c;
}`
        );
    };
    m.customProgramCacheKey = () => `fog1:${prevKey ? prevKey() : ''}`;
    return m;
  }

  dispose() {
    this.texture.dispose();
  }
}
