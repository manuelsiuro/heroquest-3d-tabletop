// The Ash Tide in the air: as the tide (GameState.dread) rises the scene's fog thickens, its
// light cools and dims, ash drifts in (glowing red at the tide's height) and the torches
// gutter; a rising level darkens the screen's edges for a moment, a falling one warms them.
// Everything eases over about a second and a half, and the board stays readable at the top.

import * as THREE from 'three';
import { DREAD, dreadLevelOf } from '../../content/dread';
import type { BiomeDef } from '../biomes';
import type { TideAsh } from './air';

const OVERLAY_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const OVERLAY_FRAG = /* glsl */ `
uniform float uDark;
uniform float uWarm;
uniform float uAspect;
uniform vec3 uDarkCol;
uniform vec3 uWarmCol;
varying vec2 vUv;
void main() {
  vec2 p = vUv - 0.5;
  p.x *= uAspect;
  // 1 at the corners, about 0.5 to 0.85 at the middle of the edges
  float r = length(p) / (0.5 * sqrt(uAspect * uAspect + 1.0));
  float edge = smoothstep(0.42, 1.0, r);
  float d = uDark * edge;
  float w = uWarm * edge;
  float a = max(d, w);
  if (a < 0.003) discard;
  vec3 c = mix(uDarkCol, uWarmCol, w / max(d + w, 1e-4));
  gl_FragColor = vec4(c, a);
}
`;

const COLD_SKY = new THREE.Color(0x56658c);
const COLD_KEY = new THREE.Color(0x8c9fd8);
const DARK_FOG = new THREE.Color(0x020205);
const RED_FOG = new THREE.Color(0x1c0805);
const WARM = new THREE.Color(0xffc27a);
/** The renderer's exposure with no tide (World sets the same at start). */
export const EXPOSURE = 1.05;

export class TideMood {
  readonly overlay: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private ash: TideAsh | null = null;
  /** Eased tide 0..1 (dread / max) and eased level-3 heat 0..1. */
  private cur = 0;
  private target = 0;
  private heat = 0;
  private heatTarget = 0;
  /** A level change: seconds since, and which way. */
  private pulseT = -1;
  private rising = true;
  private base = {
    fog: new THREE.Color(),
    bg: new THREE.Color(),
    density: 0.016,
    sky: new THREE.Color(),
    hemi: 0.5,
    key: new THREE.Color(),
    keyI: 0.5,
  };

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private hemi: THREE.HemisphereLight,
    private key: THREE.DirectionalLight,
    private renderer: THREE.WebGLRenderer,
  ) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uDark: { value: 0 },
        uWarm: { value: 0 },
        uAspect: { value: 1 },
        uDarkCol: { value: new THREE.Color(0x000000) },
        uWarmCol: { value: new THREE.Color(0xffb060) },
      },
      vertexShader: OVERLAY_VERT,
      fragmentShader: OVERLAY_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.overlay.name = 'tide-vignette';
    this.overlay.frustumCulled = false;
    this.overlay.renderOrder = 1000;
    this.overlay.userData.noAO = true;
    this.overlay.visible = false;
    scene.add(this.overlay);
  }

  /** The setting's own fog, background and light: kept as the base the tide works from, and applied now. */
  setBase(biome: BiomeDef, ash: TideAsh | null) {
    const b = this.base;
    b.fog.setHex(biome.fog);
    b.bg.setHex(biome.background);
    b.density = biome.fogDensity;
    b.sky.setHex(biome.sky);
    b.hemi = biome.hemi;
    b.key.setHex(biome.key);
    b.keyI = biome.keyIntensity;
    (this.scene.background as THREE.Color).copy(b.bg);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(b.fog);
    fog.density = b.density;
    this.hemi.color.copy(b.sky);
    this.hemi.groundColor.setHex(biome.ground);
    this.hemi.intensity = b.hemi;
    this.key.color.copy(b.key);
    this.key.intensity = b.keyI;
    this.ash = ash;
    this.pulseT = -1;
  }

  /** Follow the tide's value (instant: no easing, e.g. a quest loaded mid-way). */
  set(dread: number, instant = false) {
    this.target = Math.min(1, Math.max(0, dread / DREAD.max));
    this.heatTarget = dreadLevelOf(dread) >= 3 ? 1 : 0;
    if (instant) {
      this.cur = this.target;
      this.heat = this.heatTarget;
    }
  }

  /** Ash on or off (the low tier draws no air). */
  setAsh(ash: TideAsh | null) {
    if (this.ash && this.ash !== ash) this.ash.points.visible = false;
    this.ash = ash;
  }

  /** The tide crossed a level: an ominous darkening (rising) or a warm lift (falling). */
  pulse(rising: boolean) {
    this.pulseT = 0;
    this.rising = rising;
  }

  /** 0..1: how far torches and braziers gutter (the eased tide). */
  get gutter() {
    return this.cur;
  }

  update(dt: number, time: number, reduced: boolean) {
    // ~1.5 s to settle
    const k = 1 - Math.exp(-dt * 2.6);
    this.cur += (this.target - this.cur) * k;
    this.heat += (this.heatTarget - this.heat) * k;
    const m = this.cur;

    // a level change: a swell over ~0.3 s, then a slow release by ~2 s
    let env = 0;
    if (this.pulseT >= 0) {
      this.pulseT += dt;
      const t = this.pulseT;
      env = t < 0.3 ? t / 0.3 : 1 - THREE.MathUtils.smoothstep(t, 0.3, 2.1);
      // a heartbeat in the darkness (not under reduced motion)
      if (this.rising && !reduced) env *= 0.85 + 0.15 * Math.cos((t - 0.3) * 9);
      if (t > 2.1) this.pulseT = -1;
    }
    const dark = this.rising ? env : 0;
    const warm = this.rising ? 0 : env;

    const b = this.base;
    const fog = this.scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.density = b.density * (1 + 0.85 * m + 0.25 * dark);
      fog.color.copy(b.fog).lerp(DARK_FOG, 0.55 * m).lerp(RED_FOG, 0.5 * this.heat);
    }
    const bg = this.scene.background as THREE.Color | null;
    if (bg && (bg as THREE.Color).isColor) bg.copy(b.bg).lerp(DARK_FOG, 0.5 * m).lerp(RED_FOG, 0.35 * this.heat);
    this.hemi.intensity = b.hemi * (1 - 0.26 * m) * (1 - 0.3 * dark + 0.3 * warm);
    this.hemi.color.copy(b.sky).lerp(COLD_SKY, 0.4 * m).lerp(WARM, 0.25 * warm);
    this.key.intensity = b.keyI * (1 - 0.3 * m) * (1 - 0.25 * dark + 0.25 * warm);
    this.key.color.copy(b.key).lerp(COLD_KEY, 0.45 * m).lerp(WARM, 0.3 * warm);
    // the whole view sinks a little (never so far the board stops reading)
    this.renderer.toneMappingExposure = EXPOSURE * (1 - 0.14 * m - 0.12 * dark + 0.1 * warm);

    const u = this.mat.uniforms;
    // a faint standing darkness at the edges once the tide is up, deeper on a rise
    u.uDark.value = 0.42 * THREE.MathUtils.smoothstep(m, 0.2, 1) + 0.5 * dark;
    u.uWarm.value = 0.1 * warm;
    (u.uDarkCol.value as THREE.Color).setRGB(0.02 * this.heat + 0.01 * dark, 0, 0);
    u.uAspect.value = this.camera.aspect;
    this.overlay.visible = u.uDark.value > 0.003 || u.uWarm.value > 0.003;

    if (this.ash) {
      this.ash.set(THREE.MathUtils.smoothstep(m, 0.12, 1), this.heat);
      if (!reduced && this.ash.points.visible) this.ash.update(dt, time, this.heat);
    }
  }

  dispose() {
    this.overlay.removeFromParent();
    this.overlay.geometry.dispose();
    this.mat.dispose();
  }
}
