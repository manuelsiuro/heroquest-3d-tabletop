// Pooled point-sprite particle system.
//
// One THREE.Points per blend mode, backed by a fixed-capacity structure-of-arrays
// pool. Emission writes into a ring buffer, so when the pool is full the oldest
// particle gives way. Simulation (velocity, gravity, drag, orbit/swirl) runs on
// the CPU over typed arrays; size, colour and alpha over life are resolved per
// frame and uploaded as attributes. Sprite shapes are drawn procedurally in the
// fragment shader (no textures): soft glow, velocity-stretched spark, four-point
// glint, noisy smoke puff, leaf/petal and ice shard.
//
// Colours are linear and may exceed 1.0 (HDR) so additive particles feed bloom.

import * as THREE from 'three';

export const Shape = {
  Soft: 0,
  Spark: 1,
  Star: 2,
  Smoke: 3,
  Leaf: 4,
  Shard: 5,
} as const;
export type Shape = (typeof Shape)[keyof typeof Shape];

/** Mutable emission description. Obtain via `pool.def()` (reset to defaults), fill, then `pool.emit()`. */
export interface ParticleDef {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Vertical acceleration (negative = falls). */
  gravity: number;
  /** Linear drag per second (velocity *= exp(-drag*dt)). */
  drag: number;
  life: number;
  /** World-space diameter at birth / at death. */
  size0: number;
  size1: number;
  /** Linear HDR colour at birth / at death. */
  r0: number;
  g0: number;
  b0: number;
  r1: number;
  g1: number;
  b1: number;
  /** Peak opacity. */
  alpha: number;
  /** Fraction of life spent fading in / out. */
  fadeIn: number;
  fadeOut: number;
  rot: number;
  rotVel: number;
  shape: Shape;
  /** Random flicker amount 0..1 (embers). */
  flicker: number;
  /** Orbit around a vertical axis through (ox, oz): angular speed (rad/s) and radial speed (units/s). */
  ox: number;
  oz: number;
  spin: number;
  radial: number;
  /** Spark streak length factor (seconds of velocity shown). */
  stretch: number;
}

function defaults(d: ParticleDef): ParticleDef {
  d.x = d.y = d.z = 0;
  d.vx = d.vy = d.vz = 0;
  d.gravity = 0;
  d.drag = 0;
  d.life = 1;
  d.size0 = 0.1;
  d.size1 = 0.1;
  d.r0 = d.g0 = d.b0 = 1;
  d.r1 = d.g1 = d.b1 = 1;
  d.alpha = 1;
  d.fadeIn = 0.05;
  d.fadeOut = 0.4;
  d.rot = 0;
  d.rotVel = 0;
  d.shape = Shape.Soft;
  d.flicker = 0;
  d.ox = d.oz = 0;
  d.spin = 0;
  d.radial = 0;
  d.stretch = 0.06;
  return d;
}

export type Blend = 'add' | 'normal';

const VERT = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
attribute float aRot;
attribute vec4 aVel; // xyz velocity, w stretch seconds
attribute vec2 aMisc; // x shape, y seed
uniform vec2 uViewport;
varying vec4 vColor;
varying float vShape;
varying float vSeed;
varying vec2 vDir;
varying float vStretch;
varying float vRot;
void main() {
  vColor = aColor;
  vShape = aMisc.x;
  vSeed = aMisc.y;
  vRot = aRot;
  vDir = vec2(1.0, 0.0);
  vStretch = 1.0;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = max(-mv.z, 0.05);
  float px = aSize * uViewport.y * 0.5 * projectionMatrix[1][1] / depth;
  if (aSize <= 0.0 || aColor.a <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  if (vShape > 0.5 && vShape < 1.5) {
    // Spark: stretch along the projected velocity.
    vec4 mv2 = modelViewMatrix * vec4(position + aVel.xyz * aVel.w, 1.0);
    vec4 c2 = projectionMatrix * mv2;
    vec2 a = gl_Position.xy / gl_Position.w * uViewport * 0.5;
    vec2 b = c2.xy / max(c2.w, 0.01) * uViewport * 0.5;
    vec2 d = b - a;
    float len = length(d);
    if (len > 0.001) vDir = d / len;
    vStretch = clamp((len + px) / max(px, 0.5), 1.0, 8.0);
    px *= vStretch;
  }
  gl_PointSize = clamp(px, 0.0, 256.0);
}
`;

const FRAG = /* glsl */ `
varying vec4 vColor;
varying float vShape;
varying float vSeed;
varying vec2 vDir;
varying float vStretch;
varying float vRot;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y = -p.y;
  float a = 0.0;
  vec3 col = vColor.rgb;
  int shape = int(vShape + 0.5);
  if (shape == 0) {
    float d = length(p);
    float halo = pow(max(0.0, 1.0 - d), 1.8);
    float core = pow(max(0.0, 1.0 - d * 2.4), 2.0);
    a = halo;
    col = col * (1.0 + core * 1.2);
  } else if (shape == 1) {
    vec2 q = vec2(dot(p, vDir), dot(p, vec2(-vDir.y, vDir.x)));
    float d = length(vec2(q.x, q.y * vStretch));
    a = pow(max(0.0, 1.0 - d), 1.5);
    col = col * (1.0 + pow(max(0.0, 1.0 - d * 1.8), 2.0) * 1.5);
  } else if (shape == 2) {
    vec2 q = rot2(vRot) * p;
    float l = length(q);
    float rays = pow(max(0.0, 1.0 - abs(q.x) * 9.0), 2.0) * (1.0 - abs(q.y))
               + pow(max(0.0, 1.0 - abs(q.y) * 9.0), 2.0) * (1.0 - abs(q.x));
    float core = pow(max(0.0, 1.0 - l * 2.6), 2.0);
    a = clamp(rays * 0.9 + core, 0.0, 1.0);
    col = col * (1.0 + core);
  } else if (shape == 3) {
    vec2 q = rot2(vRot) * p;
    float n = vnoise(q * 2.3 + vSeed * 17.0) * 0.65 + vnoise(q * 5.1 - vSeed * 9.0) * 0.35;
    float d = length(p) + (n - 0.5) * 0.55;
    a = smoothstep(1.0, 0.15, d);
    col = col * (0.75 + 0.45 * n);
  } else if (shape == 4) {
    vec2 q = rot2(vRot) * p;
    float w = 0.42 * (1.0 - q.x * q.x);
    a = smoothstep(w, w - 0.12, abs(q.y)) * step(abs(q.x), 1.0);
    float vein = smoothstep(0.05, 0.0, abs(q.y)) * 0.25;
    col = col * (0.72 + 0.38 * (q.y + 0.5) - vein);
  } else {
    vec2 q = rot2(vRot) * p;
    float d = abs(q.x) * 0.55 + abs(q.y) * 1.7;
    a = smoothstep(1.0, 0.86, d);
    float facet = step(0.0, q.x * q.y);
    col = col * (0.7 + 0.6 * facet + smoothstep(0.6, 1.0, d) * 0.6);
  }
  a *= vColor.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const viewport = new THREE.Vector2();

export class ParticlePool {
  readonly points: THREE.Points;
  readonly capacity: number;
  private geom: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private head = 0;
  private live = 0;
  /** One past the highest slot that may be alive: only [0, hi) is updated, uploaded and drawn. */
  private hi = 0;
  private scratch = defaults({} as ParticleDef);
  /** Optional hook: receives the camera every time the points are drawn. */
  onCamera: ((camera: THREE.Camera) => void) | null = null;

  // Simulation state.
  private pos: Float32Array;
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private phys: Float32Array; // gravity, drag
  private sz: Float32Array; // size0, size1
  private c0: Float32Array;
  private c1: Float32Array;
  private fade: Float32Array; // alpha, fadeIn, fadeOut, flicker
  private rotv: Float32Array; // rotVel
  private orbit: Float32Array; // ox, oz, spin, radial
  // GPU attributes.
  private aColor: Float32Array;
  private aSize: Float32Array;
  private aRot: Float32Array;
  private aVel: Float32Array;
  private aMisc: Float32Array;
  private attrs: THREE.BufferAttribute[] = [];

  constructor(capacity: number, blend: Blend) {
    this.capacity = capacity;
    const n = capacity;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);
    this.phys = new Float32Array(n * 2);
    this.sz = new Float32Array(n * 2);
    this.c0 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);
    this.fade = new Float32Array(n * 4);
    this.rotv = new Float32Array(n);
    this.orbit = new Float32Array(n * 4);
    this.aColor = new Float32Array(n * 4);
    this.aSize = new Float32Array(n);
    this.aRot = new Float32Array(n);
    this.aVel = new Float32Array(n * 4);
    this.aMisc = new Float32Array(n * 2);

    this.geom = new THREE.BufferGeometry();
    const add = (name: string, arr: Float32Array, size: number) => {
      const at = new THREE.BufferAttribute(arr, size);
      at.setUsage(THREE.DynamicDrawUsage);
      this.geom.setAttribute(name, at);
      this.attrs.push(at);
    };
    add('position', this.pos, 3);
    add('aColor', this.aColor, 4);
    add('aSize', this.aSize, 1);
    add('aRot', this.aRot, 1);
    add('aVel', this.aVel, 4);
    add('aMisc', this.aMisc, 2);
    this.geom.setDrawRange(0, 0);

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uViewport: { value: new THREE.Vector2(1, 1) } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geom, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = blend === 'add' ? 12 : 11;
    this.points.name = `fx-particles-${blend}`;
    const uViewport = this.mat.uniforms.uViewport.value as THREE.Vector2;
    this.points.onBeforeRender = (renderer, _scene, camera) => {
      const rt = renderer.getRenderTarget();
      if (rt) uViewport.set(rt.width, rt.height);
      else {
        renderer.getDrawingBufferSize(viewport);
        uViewport.copy(viewport);
      }
      this.onCamera?.(camera);
    };
  }

  /** Number of particles currently alive. */
  get alive(): number {
    return this.live;
  }

  /** The shared scratch definition, reset to defaults. */
  def(): ParticleDef {
    return defaults(this.scratch);
  }

  emit(d: ParticleDef): void {
    // restart from slot 0 when the pool is empty, so live particles stay packed at the front
    if (this.live === 0) this.head = 0;
    const i = this.head;
    if (i + 1 > this.hi) this.hi = i + 1;
    this.head = (this.head + 1) % this.capacity;
    if (this.life[i] <= 0) this.live++;
    const i3 = i * 3;
    this.pos[i3] = d.x;
    this.pos[i3 + 1] = d.y;
    this.pos[i3 + 2] = d.z;
    this.vel[i3] = d.vx;
    this.vel[i3 + 1] = d.vy;
    this.vel[i3 + 2] = d.vz;
    this.age[i] = 0;
    this.life[i] = Math.max(0.01, d.life);
    this.phys[i * 2] = d.gravity;
    this.phys[i * 2 + 1] = d.drag;
    this.sz[i * 2] = d.size0;
    this.sz[i * 2 + 1] = d.size1;
    this.c0[i3] = d.r0;
    this.c0[i3 + 1] = d.g0;
    this.c0[i3 + 2] = d.b0;
    this.c1[i3] = d.r1;
    this.c1[i3 + 1] = d.g1;
    this.c1[i3 + 2] = d.b1;
    const i4 = i * 4;
    this.fade[i4] = d.alpha;
    this.fade[i4 + 1] = Math.max(0.001, d.fadeIn);
    this.fade[i4 + 2] = Math.max(0.001, d.fadeOut);
    this.fade[i4 + 3] = d.flicker;
    this.rotv[i] = d.rotVel;
    this.aRot[i] = d.rot;
    this.orbit[i4] = d.ox;
    this.orbit[i4 + 1] = d.oz;
    this.orbit[i4 + 2] = d.spin;
    this.orbit[i4 + 3] = d.radial;
    this.aVel[i4 + 3] = d.stretch;
    this.aMisc[i * 2] = d.shape;
    this.aMisc[i * 2 + 1] = Math.random();
    // Resolve the first frame immediately so a particle emitted after update still draws sensibly.
    this.resolve(i, 0);
    this.geom.setDrawRange(0, this.hi);
  }

  private resolve(i: number, t: number) {
    const i3 = i * 3;
    const i4 = i * 4;
    const fi = this.fade[i4 + 1];
    const fo = this.fade[i4 + 2];
    let a = this.fade[i4] * Math.min(1, t / fi) * Math.min(1, (1 - t) / fo);
    const fl = this.fade[i4 + 3];
    if (fl > 0) a *= 1 - fl + fl * Math.random();
    this.aColor[i4] = this.c0[i3] + (this.c1[i3] - this.c0[i3]) * t;
    this.aColor[i4 + 1] = this.c0[i3 + 1] + (this.c1[i3 + 1] - this.c0[i3 + 1]) * t;
    this.aColor[i4 + 2] = this.c0[i3 + 2] + (this.c1[i3 + 2] - this.c0[i3 + 2]) * t;
    this.aColor[i4 + 3] = Math.max(0, a);
    this.aSize[i] = this.sz[i * 2] + (this.sz[i * 2 + 1] - this.sz[i * 2]) * t;
    this.aVel[i4] = this.vel[i3];
    this.aVel[i4 + 1] = this.vel[i3 + 1];
    this.aVel[i4 + 2] = this.vel[i3 + 2];
  }

  update(dt: number): void {
    if (this.live === 0) return;
    let live = 0;
    let top = 0;
    const n = this.hi;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      const age = this.age[i] + dt;
      const life = this.life[i];
      if (age >= life) {
        this.life[i] = 0;
        this.aSize[i] = 0;
        this.aColor[i * 4 + 3] = 0;
        continue;
      }
      live++;
      top = i + 1;
      this.age[i] = age;
      const i3 = i * 3;
      const i4 = i * 4;
      const g = this.phys[i * 2];
      const drag = this.phys[i * 2 + 1];
      let vx = this.vel[i3];
      let vy = this.vel[i3 + 1] + g * dt;
      let vz = this.vel[i3 + 2];
      if (drag > 0) {
        const k = Math.exp(-drag * dt);
        vx *= k;
        vy *= k;
        vz *= k;
      }
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      let x = this.pos[i3] + vx * dt;
      const y = this.pos[i3 + 1] + vy * dt;
      let z = this.pos[i3 + 2] + vz * dt;
      const spin = this.orbit[i4 + 2];
      const radial = this.orbit[i4 + 3];
      if (spin !== 0 || radial !== 0) {
        const ox = this.orbit[i4];
        const oz = this.orbit[i4 + 1];
        let dx = x - ox;
        let dz = z - oz;
        const r = Math.hypot(dx, dz);
        if (r > 1e-4) {
          const nr = Math.max(0.005, r + radial * dt);
          const s = nr / r;
          dx *= s;
          dz *= s;
        }
        const ang = spin * dt;
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        x = ox + dx * c - dz * sn;
        z = oz + dx * sn + dz * c;
      }
      this.pos[i3] = x;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] = z;
      this.aRot[i] += this.rotv[i] * dt;
      this.resolve(i, age / life);
    }
    this.live = live;
    // upload only the slots that were touched this frame
    for (const at of this.attrs) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * at.itemSize);
      at.needsUpdate = true;
    }
    this.hi = top;
    this.geom.setDrawRange(0, top);
  }

  /** Kill every particle. */
  clear(): void {
    this.life.fill(0);
    this.aSize.fill(0);
    this.live = 0;
    this.hi = 0;
    this.geom.setDrawRange(0, 0);
    for (const at of this.attrs) {
      at.clearUpdateRanges();
      at.needsUpdate = true;
    }
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geom.dispose();
    this.mat.dispose();
  }
}

/** Small helper for steady emission rates (particles per second) independent of frame rate. */
export class Rate {
  private acc = 0;
  tick(dt: number, perSecond: number): number {
    this.acc += dt * perSecond;
    const n = Math.floor(this.acc);
    this.acc -= n;
    return n;
  }
}
