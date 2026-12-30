// Post-processing pipeline, quality detection and an FPS governor.
//
// Pass order (medium/high):
//   RenderPass (HDR, half-float target, no tone mapping)
//   → GTAOPass (high only)
//   → UnrealBloomPass (only bright emissives and magic exceed the threshold)
//   → OutputPass (tone mapping + sRGB conversion, done exactly once, from renderer settings)
//   → Grade (split tone, contrast, vignette, grain; display-referred)
//   → SMAA (high) / FXAA (medium)
// 'low' skips the composer and calls renderer.render(), where the renderer applies its
// own tone mapping and output colour space, so the look stays consistent.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Quality } from './types';

/** The quality tiers, lowest first. */
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high'];

/** One tier's pipeline: ambient occlusion, bloom, the colour grade (with its film grain), antialiasing. */
interface Pipeline {
  ao?: boolean;
  bloom: { strength: number; radius: number; threshold: number; smoothWidth?: number };
  grade?: { grain?: number };
  aa?: 'smaa' | 'fxaa';
}

/** What createPost builds per tier: a device-pixel-ratio cap and a pipeline (null: render straight to the screen). */
export interface PostProfile {
  dpr: Record<Quality, number>;
  pipeline: Record<Quality, Pipeline | null>;
}

/** The game's pipeline, as in the pass order above (phones report a DPR of 3; rendering that many pixels is wasted). */
const GAME: PostProfile = {
  dpr: { low: 1.25, medium: 1.6, high: 2 },
  pipeline: {
    low: null,
    medium: { bloom: { strength: 0.5, radius: 0.4, threshold: 0.92, smoothWidth: 0.2 }, grade: { grain: 0.025 }, aa: 'fxaa' },
    high: { ao: true, bloom: { strength: 0.62, radius: 0.5, threshold: 0.92, smoothWidth: 0.2 }, grade: {}, aa: 'smaa' },
  },
};

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.035 },
    uVignette: { value: 0.38 },
    uContrast: { value: 0.18 },
    uSplit: { value: 1 },
    uSaturation: { value: 1.04 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette, uContrast, uSplit, uSaturation;
    uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = clamp(src.rgb, 0.0, 1.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Split tone: cool teal shadows, warm highlights (multiplicative, so black stays black).
      vec3 shadowTint = vec3(0.95, 1.0, 1.06);
      vec3 highTint = vec3(1.05, 1.0, 0.93);
      c *= mix(vec3(1.0), mix(shadowTint, highTint, smoothstep(0.08, 0.7, l)), uSplit);
      // Saturation.
      float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l2), c, uSaturation);
      // Gentle S-curve contrast.
      c = clamp(c, 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      // Vignette (aspect-aware, soft).
      vec2 p = vUv - 0.5;
      p.x *= uRes.x / max(uRes.y, 1.0);
      float v = smoothstep(0.95, 0.3, length(p) * 1.05);
      c *= mix(1.0, v, uVignette);
      // Film grain, stronger in the mids, animated.
      float n = hash(vec3(gl_FragCoord.xy, floor(uTime * 24.0))) - 0.5;
      c += n * uGrain * (0.4 + 0.6 * (1.0 - abs(l - 0.45) * 1.6));
      gl_FragColor = vec4(c, src.a);
    }
  `,
};

export interface Post {
  render(dt: number): void;
  setSize(w: number, h: number): void;
  setQuality(q: Quality): void;
  dispose(): void;
}

/** Ambient occlusion is drawn at this part of the picture's size: a quarter less time a frame, and no difference to see. */
const AO_SIZE = 0.5;

/** Ambient occlusion that leaves alone what the fog of war hides and what is transparent. */
function createAo(scene: THREE.Scene, camera: THREE.Camera, w: number, h: number): GTAOPass {
  const ao = new GTAOPass(scene, camera, w, h);
  ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 0.8, scale: 1.0, samples: 12, distanceFallOff: 1 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
  ao.blendIntensity = 0.85;
  // (the composer gives each pass the picture's size, as it is added and as the window changes)
  const setSize = ao.setSize.bind(ao);
  ao.setSize = (pw, ph) => setSize(Math.ceil(pw * AO_SIZE), Math.ceil(ph * AO_SIZE));
  // no shading on what the fog of war hides: its walls would show through the veil
  // (World leaves the current board's fog in the scene's userData)
  const fog = { uFogTex: { value: null as THREE.Texture | null }, uFogSize: { value: new THREE.Vector2(1, 1) }, uFogOn: { value: 0 } };
  Object.assign(ao.gtaoMaterial.uniforms, fog);
  ao.gtaoMaterial.fragmentShader = ao.gtaoMaterial.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D uFogTex;
uniform vec2 uFogSize;
uniform float uFogOn;
float fogSeen(vec3 at) { return mix(1.0, smoothstep(0.35, 0.95, texture2D(uFogTex, at.xz / uFogSize + 0.5).g), uFogOn); }`)
    .replace('vec4(vec3(ao), 1.)', 'vec4(vec3(mix(1.0, ao, fogSeen((cameraWorldMatrix * vec4(viewPos, 1.0)).xyz))), 1.)');
  // Keep transparent effects out of the AO depth/normal pass: while it renders, anything
  // flagged userData.noAO (at any depth, like the fx root) and every transparent
  // mesh, sprite or points is hidden.
  const aoRender = ao.render.bind(ao);
  const hidden: THREE.Object3D[] = [];
  ao.render = (r, wb, rb, dt, mask) => {
    hidden.length = 0;
    const lookup = scene.userData.fogLookup as { uFogTex: { value: THREE.Texture }; uFogSize: { value: THREE.Vector2 } } | undefined;
    fog.uFogOn.value = lookup ? 1 : 0;
    if (lookup) {
      fog.uFogTex.value = lookup.uFogTex.value;
      fog.uFogSize.value.copy(lookup.uFogSize.value);
    }
    scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (o.userData.noAO || (m && (Array.isArray(m) ? m.some((x) => x.transparent) : m.transparent))) hidden.push(o);
    });
    for (const o of hidden) o.visible = false;
    try {
      aoRender(r, wb, rb, dt, mask);
    } finally {
      for (const o of hidden) o.visible = true;
    }
  };
  return ao;
}

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  quality: Quality,
  profile: PostProfile = GAME,
): Post {
  let q = quality;
  let composer: EffectComposer | null = null;
  let grade: ShaderPass | null = null;
  let time = 0;
  const size = renderer.getSize(new THREE.Vector2());
  let w = Math.max(1, size.x);
  let h = Math.max(1, size.y);

  function applyPixelRatio() {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    renderer.setPixelRatio(Math.min(dpr, profile.dpr[q]));
  }

  function teardown() {
    if (!composer) return;
    for (const p of composer.passes) p.dispose();
    composer.dispose();
    composer = null;
    grade = null;
  }

  function build() {
    teardown();
    applyPixelRatio();
    renderer.setSize(w, h, false);
    const pipe = profile.pipeline[q];
    if (!pipe) return;
    const c = new EffectComposer(renderer);
    c.setPixelRatio(renderer.getPixelRatio());
    c.setSize(w, h);
    c.addPass(new RenderPass(scene, camera));
    const pw = w * renderer.getPixelRatio();
    const ph = h * renderer.getPixelRatio();
    if (pipe.ao) {
      c.addPass(createAo(scene, camera, pw, ph));
    }
    const bloom = new UnrealBloomPass(new THREE.Vector2(pw, ph), pipe.bloom.strength, pipe.bloom.radius, pipe.bloom.threshold);
    if (pipe.bloom.smoothWidth !== undefined) (bloom.highPassUniforms as Record<string, THREE.IUniform<number>>).smoothWidth.value = pipe.bloom.smoothWidth;
    c.addPass(bloom);
    c.addPass(new OutputPass());
    if (pipe.grade) {
      grade = new ShaderPass(GradeShader);
      grade.uniforms.uRes.value.set(pw, ph);
      if (pipe.grade.grain !== undefined) grade.uniforms.uGrain.value = pipe.grade.grain;
      c.addPass(grade);
    }
    if (pipe.aa) c.addPass(pipe.aa === 'smaa' ? new SMAAPass() : new FXAAPass());
    composer = c;
  }

  build();

  return {
    render(dt: number) {
      time += dt;
      if (composer) {
        if (grade) grade.uniforms.uTime.value = time;
        composer.render(dt);
      } else {
        renderer.render(scene, camera);
      }
    },
    setSize(nw: number, nh: number) {
      w = Math.max(1, Math.floor(nw));
      h = Math.max(1, Math.floor(nh));
      applyPixelRatio();
      renderer.setSize(w, h, false);
      if (composer) {
        composer.setPixelRatio(renderer.getPixelRatio());
        composer.setSize(w, h);
        grade?.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
      }
    },
    setQuality(nq: Quality) {
      if (nq === q) return;
      q = nq;
      build();
    },
    dispose() {
      teardown();
    },
  };
}

// ------------------------------------------------------------------ quality detection

/** The unmasked GPU renderer string, or '' when the browser hides it. */
export function gpuName(renderer: THREE.WebGLRenderer): string {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return typeof name === 'string' ? name : '';
  } catch {
    return '';
  }
}

/** Guess a starting tier from the GPU string, touch support and screen size. */
export function pickQuality(renderer: THREE.WebGLRenderer): Quality {
  const gpu = gpuName(renderer).toLowerCase();
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const touch = !!nav && nav.maxTouchPoints > 0 && typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const scr = typeof screen !== 'undefined' ? Math.min(screen.width, screen.height) : 1080;
  const phone = touch && scr < 820;
  const tablet = touch && !phone;
  const mem = (nav as (Navigator & { deviceMemory?: number }) | undefined)?.deviceMemory ?? 8;
  const cores = nav?.hardwareConcurrency ?? 8;

  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic|mesa offscreen/.test(gpu)) return 'low';

  let tier: Quality;
  if (/apple gpu|adreno|mali|powervr|immortalis|xclipse|tegra|videocore/.test(gpu) || phone) {
    // Mobile GPUs: recent flagships get medium, everything else low.
    const strong =
      /apple gpu|immortalis|xclipse/.test(gpu) ||
      /adreno \(tm\) (6[4-9]\d|7\d\d|8\d\d)|adreno.*(6[4-9]\d|7\d\d|8\d\d)/.test(gpu) ||
      /mali-g(7[1-9]|7\d\d|6\d\d)/.test(gpu);
    tier = strong ? 'medium' : 'low';
  } else if (/nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|radeon\(tm\) (rx|pro)|\brx \d|arc\(tm\)|intel.*\barc\b/.test(gpu)) {
    tier = 'high';
  } else if (/apple m\d/.test(gpu)) {
    tier = /pro|max|ultra/.test(gpu) || !/apple m1\b/.test(gpu) ? 'high' : 'medium';
  } else if (/intel|iris|uhd|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d/.test(gpu)) {
    tier = 'medium';
  } else {
    tier = 'medium';
  }
  if (tablet && tier === 'high') tier = 'medium';
  if ((mem <= 2 || cores <= 2) && tier !== 'low') tier = 'low';
  else if ((mem <= 4 || cores <= 4) && tier === 'high') tier = 'medium';
  return tier;
}

// ------------------------------------------------------------------ fps governor

/**
 * Watches frame times and suggests tier changes:
 * - below ~45 fps for ~3 s → one tier down;
 * - above ~58 fps for 40 s → one tier up, never above the starting tier, and never again
 *   once a raised tier proved too slow.
 * Ignores the first 2 s after start and after each change (shader compiles, warm-up) and
 * long hitches (tab switches).
 */
export class FpsGovernor {
  private readonly ceiling: number;
  private tier: number;
  private ema = 1 / 60;
  private slowFor = 0;
  private fastFor = 0;
  private grace = 2;
  private raisedTo = -1;
  private upLocked = false;

  constructor(start: Quality) {
    this.ceiling = QUALITIES.indexOf(start);
    this.tier = this.ceiling;
  }

  get quality(): Quality {
    return QUALITIES[this.tier];
  }

  /** Feed one frame's dt (seconds). Returns the new tier when it should change, else null. */
  sample(dt: number): Quality | null {
    if (!(dt > 0) || dt > 0.25) return null;
    if (this.grace > 0) {
      this.grace -= dt;
      this.ema = dt;
      return null;
    }
    this.ema += (dt - this.ema) * 0.08;
    const fps = 1 / this.ema;
    if (fps < 45) {
      this.slowFor += dt;
      this.fastFor = 0;
    } else {
      this.slowFor = Math.max(0, this.slowFor - dt * 0.5);
      if (fps > 58) this.fastFor += dt;
      else this.fastFor = 0;
    }
    if (this.slowFor >= 3 && this.tier > 0) {
      if (this.tier === this.raisedTo) this.upLocked = true;
      this.tier--;
      return this.changed();
    }
    if (this.fastFor >= 40 && this.tier < this.ceiling && !this.upLocked) {
      this.tier++;
      this.raisedTo = this.tier;
      return this.changed();
    }
    return null;
  }

  private changed(): Quality {
    this.slowFor = 0;
    this.fastFor = 0;
    this.grace = 2;
    return QUALITIES[this.tier];
  }
}
