// What the rig stands a figure among: its contact shadow, highlight ring, casting flare, a boss's
// aura and the ash it leaves. Their textures and plane are shared by every figure.

import * as THREE from 'three';
import { rng } from '../../lib/math';
import { canvasTexture, radialCanvas } from '../canvas';

let softTex: THREE.CanvasTexture | null = null;
let shadowTex: THREE.CanvasTexture | null = null;
let planeGeo: THREE.PlaneGeometry | null = null;

const radial = (stops: Array<[number, string]>) => canvasTexture(radialCanvas(stops));
const getSoftTex = () =>
  (softTex ??= radial([
    [0, 'rgba(255,255,255,1)'],
    [0.25, 'rgba(255,255,255,0.55)'],
    [1, 'rgba(255,255,255,0)'],
  ]));
const getShadowTex = () =>
  (shadowTex ??= radial([
    [0, 'rgba(0,0,0,0.75)'],
    [0.55, 'rgba(0,0,0,0.5)'],
    [1, 'rgba(0,0,0,0)'],
  ]));
const getPlane = () => (planeGeo ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));

export function disposeRigParts() {
  softTex?.dispose();
  shadowTex?.dispose();
  planeGeo?.dispose();
  softTex = shadowTex = null;
  planeGeo = null;
}

export const SHADOW_OPACITY = 0.85;

export function contactShadow(baseR: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const shadow = new THREE.Mesh(
    getPlane(),
    new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, depthWrite: false, opacity: SHADOW_OPACITY })
  );
  shadow.scale.setScalar(baseR * 2.9);
  shadow.position.y = 0.002;
  shadow.renderOrder = -1;
  return shadow;
}

const HL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const HL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAmt; uniform float uTime; uniform float uDash; uniform float uR;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float d = (r - uR) / 0.035;
  float core = exp(-d * d * 2.5);
  float halo = exp(-pow((r - uR) / 0.16, 2.0)) * 0.45;
  float a = atan(p.y, p.x);
  float dash = mix(1.0, 0.45 + 0.55 * step(0.0, sin(a * 9.0 + uTime * 2.4)), uDash);
  float inner = smoothstep(uR - 0.25, uR, r) * (r < uR ? 0.25 : 0.0);
  float v = (core * dash + halo + inner) * uAmt;
  if (v < 0.003) discard;
  gl_FragColor = vec4(uColor * v, v);
}
`;

/** The ring round a figure that can be picked: hidden until the rig lights it. */
export function highlightRing(baseR: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const ring = new THREE.Mesh(
    getPlane(),
    new THREE.ShaderMaterial({
      vertexShader: HL_VERT,
      fragmentShader: HL_FRAG,
      uniforms: {
        uColor: { value: new THREE.Color('#ffc864') },
        uAmt: { value: 0 },
        uTime: { value: 0 },
        uDash: { value: 0 },
        uR: { value: 0.7 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  ring.scale.setScalar(((baseR + 0.03) / 0.7) * 2);
  ring.position.y = 0.006;
  ring.visible = false;
  ring.renderOrder = 2;
  return ring;
}

/** A soft additive glow of one colour (material parameters). */
const softGlow = (color: string, opacity: number) => ({
  map: getSoftTex(),
  color: new THREE.Color(color),
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  opacity,
  toneMapped: false,
});

/** The glow in a caster's hands, dark until a cast. */
export function castingFlare(color: string): THREE.Sprite {
  const flare = new THREE.Sprite(new THREE.SpriteMaterial(softGlow(color, 0)));
  flare.visible = false;
  return flare;
}

export const AURA_OPACITY = 0.22;

export interface Aura {
  sprite: THREE.Sprite;
  ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

/** A boss's ember glow: behind it, and on the floor round its base. */
export function bossAura(height: number, baseR: number): Aura {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial(softGlow('#ff6a1a', AURA_OPACITY)));
  sprite.scale.set(height * 1.5, height * 1.9, 1);
  sprite.position.set(0, height * 0.55, -0.12);
  sprite.renderOrder = -2;
  const ground = new THREE.Mesh(getPlane(), new THREE.MeshBasicMaterial(softGlow('#ff5a10', AURA_OPACITY)));
  ground.scale.setScalar(baseR * 3.6);
  ground.position.y = 0.004;
  return { sprite, ground };
}

/** The embers that rise from a figure as it burns away. */
export class RisingAsh {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private pos: THREE.BufferAttribute;
  private vel: Float32Array;
  private seed: Float32Array;

  /** `n` embers through a body `bodyH` tall. */
  constructor(n: number, bodyH: number, seed: number) {
    const pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.seed = new Float32Array(n);
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.16;
      pos[i * 3] = Math.cos(a) * d;
      pos[i * 3 + 1] = 0.06 + r() * bodyH * 0.75;
      pos[i * 3 + 2] = Math.sin(a) * d;
      this.vel[i * 3] = (r() - 0.5) * 0.12;
      this.vel[i * 3 + 1] = 0.12 + r() * 0.3;
      this.vel[i * 3 + 2] = (r() - 0.5) * 0.12;
      this.seed[i] = r();
    }
    this.pos = new THREE.BufferAttribute(pos, 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ ...softGlow('#ff9a4a', 1), size: 0.05 }));
    this.points.frustumCulled = false;
  }

  /** `d`: how far the figure has burnt away, 0 to 1. */
  update(dt: number, d: number) {
    const { pos, vel, seed } = this;
    const at = pos.array;
    for (let i = 0; i < pos.count; i++) {
      at[i * 3] += vel[i * 3] * dt;
      at[i * 3 + 1] += vel[i * 3 + 1] * dt;
      at[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3] += Math.sin(d * 9 + seed[i] * 20) * dt * 0.08;
    }
    pos.needsUpdate = true;
    const m = this.points.material;
    m.opacity = Math.sin(Math.min(1, d * 1.15) * Math.PI) * 0.95;
    m.color.setRGB(1, 0.6 - d * 0.35, 0.29 - d * 0.2);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
