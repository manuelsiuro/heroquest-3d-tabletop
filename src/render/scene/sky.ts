// Overhead in the 0.9 places: a sky for the open churchyard at night and for the vale at any hour (a deep blue-black dome, a
// pale moon with its halo, a scatter of stars and thin drifting cloud; it follows the camera, so
// it is always at the horizon) and pale shafts of light falling into the ruined hall from far
// above, with dust turning in them.

import * as THREE from 'three';
import { OUTPUT_GLSL } from '../glsl';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // at the far plane
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uMoonDir;
uniform vec3 uMoonCol;
uniform float uTime;
uniform float uDay;
uniform float uAurora;
uniform float uSecond;
varying vec3 vDir;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  vec3 c = mix(uHorizon, uZenith, smoothstep(-0.05, 0.6, h));
  // by day no star shows, and the cloud is broad and white
  // stars: sparse cells, twinkling a little
  vec3 sp = d * 220.0;
  vec3 cell = floor(sp);
  float s = hash(cell);
  float star = step(0.985, s) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.02, 0.3, h);
  star *= 0.55 + 0.45 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
  c += vec3(0.75, 0.8, 1.0) * star * 0.9 * (1.0 - uDay);
  // the moon, its halo and a wide glow
  float m = max(dot(d, uMoonDir), 0.0);
  c += uMoonCol * (smoothstep(0.99955, 0.9997, m) * 1.6 + pow(m, 900.0) * 0.5 + pow(m, 40.0) * 0.12 + pow(m, 6.0) * 0.05);
  // thin cloud drifting across, lit on its moon side
  vec3 q = d / max(0.12, d.y + 0.15) * 1.4 + vec3(uTime * 0.01, 0.0, uTime * 0.004);
  float cl = smoothstep(0.55, 0.85, noise(q) * 0.65 + noise(q * 2.3) * 0.35) * smoothstep(0.0, 0.25, h);
  c = mix(c, mix(uHorizon * 1.4 + uMoonCol * pow(m, 8.0) * 0.25, vec3(0.95), uDay), cl * 0.6);
  if (uSecond > 0.0) {
    float m2 = max(dot(d, normalize(vec3(-3.0, 9.0, 13.0))), 0.0);
    c += vec3(1.0, 0.98, 0.92) * (smoothstep(0.99988, 0.99992, m2) * 1.4 + pow(m2, 1800.0) * 0.5);
  }
  if (uAurora > 0.0) {
    // curtains: folds along the sky, rayed upwards, green below and violet above
    vec2 a = d.xz / max(0.2, d.y + 0.25);
    float fold = a.y + sin(a.x * 1.3 + uTime * 0.05) * 0.5 + (noise(vec3(a * 1.6, uTime * 0.04)) - 0.5) * 1.1;
    float veil = pow(max(0.0, 1.0 - abs(fract(fold * 0.55) - 0.35) * 2.6), 2.2);
    float rays = 0.55 + 0.45 * noise(vec3(a.x * 9.0 + fold * 2.0, uTime * 0.12, 3.0));
    float up = smoothstep(0.02, 0.2, d.y) * smoothstep(1.0, 0.5, d.y);
    c += mix(vec3(0.1, 0.85, 0.5), vec3(0.45, 0.25, 0.8), smoothstep(0.15, 0.7, d.y)) * veil * rays * up * uAurora * 0.55;
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

/** What some lands have in their sky besides. */
export interface SkyExtras {
  /** Curtains of light. */
  aurora?: boolean;
  /** A second, small white sun. */
  twoSuns?: boolean;
}

export class OpenSky {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  /** `moon` is the sun's colour by `day`. */
  constructor(zenith: number, horizon: number, moon: number, day = false, { aurora, twoSuns }: SkyExtras = {}) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uZenith: { value: new THREE.Color(zenith) },
        uHorizon: { value: new THREE.Color(horizon) },
        uMoonDir: { value: new THREE.Vector3(-6, 14, 8).normalize() },
        uMoonCol: { value: new THREE.Color(moon) },
        uTime: { value: 0 },
        uDay: { value: day ? 1 : 0 },
        uAurora: { value: aurora && !day ? 1 : 0 },
        uSecond: { value: twoSuns && day ? 1 : 0 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.mat);
    this.mesh.name = 'open-sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
    this.mesh.userData.noAO = true;
  }

  update(camera: THREE.Camera, time: number) {
    this.mesh.position.copy(camera.position);
    this.mat.uniforms.uTime.value = time;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}

const SHAFT_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const SHAFT_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // soft at both edges, fading to nothing at the top and at the floor
  float side = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
  float along = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  float a = uAlpha * side * along;
  // dust turning in the light: sparse bright motes drifting down
  vec2 g = vec2(vUv.x * 14.0, vUv.y * 40.0 + uTime * 0.6);
  vec2 cell = floor(g);
  float h = hash(cell);
  float mote = step(0.93, h) * smoothstep(0.3, 0.0, length(fract(g) - vec2(0.5 + 0.3 * sin(uTime + h * 30.0), 0.5)));
  a += mote * side * along * 0.35;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor * a, a);
${OUTPUT_GLSL}
}
`;

/** A shaft of pale light falling from far above onto a tile: two crossed, slanted cards. */
export class LightShaft {
  readonly root = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private base: number;
  private seed: number;

  constructor(color: number, strength: number, seed: number) {
    this.base = strength;
    this.seed = seed;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: strength }, uTime: { value: 0 } },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const H = 7;
    const geo = new THREE.PlaneGeometry(0.9, H);
    geo.translate(0, H / 2, 0);
    for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(geo, this.mat);
      m.rotation.y = k * (Math.PI / 2) + 0.4;
      m.renderOrder = 4;
      m.userData.noAO = true;
      this.root.add(m);
    }
    // the light comes in at a slant, from the same side as the key light
    this.root.rotation.set(0.28, 0, -0.22);
    this.root.name = 'light-shaft';
  }

  update(time: number, reduced: boolean) {
    this.mat.uniforms.uTime.value = reduced ? 0 : time;
    // the light breathes as cloud passes far above
    this.mat.uniforms.uAlpha.value = this.base * (reduced ? 1 : 0.8 + 0.2 * Math.sin(time * 0.25 + this.seed));
  }

  dispose() {
    (this.root.children[0] as THREE.Mesh).geometry.dispose();
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
