// The ledge the title is seen from: bare rock over the gulf, the company's fire, a dead tree, and the
// four heroes with their backs to us, looking at the city they were hired to go into.
import * as THREE from 'three';
import { mergePlain, plain, xform } from './geometry';
import { OUTPUT_GLSL } from './glsl';
import { stoneMaterial, woodMaterial } from './materials';
import { createHeroRig, loadFigures } from './models';
import { rng } from '../lib/math';
import type { HeroClass } from '../engine/types';
import type { Rig } from './types';
import { CAUSEWAY } from './titleCity';
import type { TitleFires } from './titleFires';
import { type Geo, rock, type TitleKit } from './titleKit';
import { MOON_DIR } from './titleSky';

const FIRE = new THREE.Vector3(4.75, 0, 3.6);
/** Miniatures, shown the size of people. */
const SCALE = 2.5;
/** Their painted bases are sunk in the rock. */
const SUNK = 0.26;
/** Where each stands, and which way they look (0: at the city). */
const COMPANY: Array<[cls: HeroClass, x: number, z: number, turn: number]> = [
  ['ranger', 2.1, 0.5, 0.1],
  ['sellsword', 3.95, -0.7, -0.12],
  ['runesmith', 6.75, -0.1, 0.16],
  ['arcanist', 8.5, 1.3, 0.3],
];

/** The rock's height at (x, z): broken ground, then the edge. */
function ground(x: number, z: number): number {
  const bumps = Math.sin(x * 0.9 + z * 0.4) * 0.07 + Math.sin(x * 2.3 - z * 1.7) * 0.045 + Math.sin(z * 3.1 + x) * 0.03;
  // flat where the company stands, rising to both sides
  const side = THREE.MathUtils.smoothstep(Math.abs(x - 5), 6, 17);
  const edge = -3.1 + Math.sin(x * 0.8) * 0.7 + Math.sin(x * 2.1 + 1) * 0.35 - (1 - THREE.MathUtils.smoothstep(Math.abs(x - CAUSEWAY.x), 1.4, 3.2)) * 3.4;
  const fall = THREE.MathUtils.smoothstep(edge - z, 0, 2.4);
  return bumps + side * side * 1.7 + Math.max(0, z - 7) * 0.05 - fall * 11 - Math.max(0, edge - z) * 1.6;
}

export interface TitleLedge {
  update(dt: number, t: number): void;
  setReducedMotion(v: boolean): void;
  dispose(): void;
}

export function addLedge(kit: TitleKit, fires: TitleFires, reducedMotion: boolean): TitleLedge {
  addLights(kit);
  addGround(kit);
  addTree(kit);
  addGrass(kit);
  const fire = addCampfire(kit, fires);
  const company = addCompany(kit, reducedMotion);
  return {
    ...company,
    update(dt, t) {
      fire(t);
      company.update(dt, t);
    },
  };
}

/** The moon behind everything: long shadows come towards us, and every edge is silver. */
function addLights({ scene, q }: TitleKit) {
  scene.add(new THREE.HemisphereLight('#5a6c9c', '#1a1512', 0.75));
  const moon = new THREE.DirectionalLight('#b9ccff', 2.6);
  moon.position.copy(MOON_DIR).setY(0.42).normalize().multiplyScalar(30).add(FIRE);
  moon.target.position.copy(FIRE);
  if (q !== 'low') {
    moon.castShadow = true;
    moon.shadow.mapSize.setScalar(q === 'high' ? 2048 : 1024);
    Object.assign(moon.shadow.camera, { left: -13, right: 13, top: 11, bottom: -9, near: 5, far: 60 });
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.03;
    moon.shadow.radius = 3;
  }
  scene.add(moon, moon.target);
}

function addGround({ scene, own, q }: TitleKit) {
  const stone = stoneMaterial('#4f4c49');
  const n = q === 'low' ? 70 : 150;
  const g = own(new THREE.PlaneGeometry(64, 26, n, Math.round(n * 0.6)).rotateX(-Math.PI / 2).translate(4, 0, 6));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, ground(p.getX(i), p.getZ(i)));
    uv.setXY(i, p.getX(i) * 0.21, (p.getZ(i) - p.getY(i)) * 0.21);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, stone);
  m.receiveShadow = true;
  scene.add(m);

  const rand = rng(515);
  const parts: Geo[] = [];
  const put = (x: number, z: number, s: number) => parts.push(plain(rock(Math.floor(rand() * 900)), xform([x, ground(x, z) + s * 0.12, z], [rand(), rand() * 6, rand()], [s * (0.8 + rand() * 0.6), s * (0.7 + rand() * 0.5), s])));
  for (let i = 0; i < (q === 'low' ? 26 : 60); i++) {
    const x = -14 + rand() * 40;
    const z = -3 + rand() * 12;
    if (Math.abs(x - 5.3) < 4.6 && z > -1.5 && z < 6) continue;
    put(x, z, 0.2 + rand() * rand() * 0.9);
  }
  // the big ones that frame the view, and the fire's ring of stones
  for (const [x, z, s] of [[12.6, -1.4, 3.2], [15.6, 0.6, 4.2], [-2.6, -1.2, 2], [-6.4, 0.6, 3.6], [-10.5, 3, 5]]) put(x, z, s);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    put(FIRE.x + Math.cos(a) * 0.66, FIRE.z + Math.sin(a) * 0.6, 0.27 + rand() * 0.09);
  }
  const rocks = new THREE.Mesh(own(mergePlain(parts)), stone);
  rocks.castShadow = q !== 'low';
  rocks.receiveShadow = true;
  scene.add(rocks);
}

/** The fire, and its light on the company's backs; returns what makes it flicker at time `t`. */
function addCampfire({ scene, own, q }: TitleKit, { addFlame, glowTex }: TitleFires) {
  const logs: Geo[] = [];
  for (let k = 0; k < 6; k++) logs.push(plain(new THREE.CylinderGeometry(0.06, 0.085, 0.95, 7), xform([FIRE.x + Math.cos(k * 1.05) * 0.2, 0.24, FIRE.z + Math.sin(k * 1.05) * 0.2], [Math.sin(k * 1.05) * 0.95, 0, -Math.cos(k * 1.05) * -0.95])));
  const m = new THREE.Mesh(own(mergePlain(logs)), woodMaterial('dark'));
  m.castShadow = q !== 'low';
  scene.add(m);
  addFlame(new THREE.Vector3(FIRE.x, 0.1, FIRE.z), 1.35, 0.4);
  addFlame(new THREE.Vector3(FIRE.x - 0.22, 0.08, FIRE.z + 0.05), 0.9, 2.3);
  addFlame(new THREE.Vector3(FIRE.x + 0.24, 0.08, FIRE.z + 0.08), 0.85, 4.1);
  const glow = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })));
  glow.position.set(FIRE.x, 0.55, FIRE.z);
  glow.scale.setScalar(6);
  scene.add(glow);
  const light = new THREE.PointLight('#ff8f42', 0, 17, 1.7);
  light.position.set(FIRE.x, 1, FIRE.z + 0.35);
  if (q === 'high') {
    light.castShadow = true;
    light.shadow.mapSize.setScalar(512);
    light.shadow.bias = -0.004;
    light.shadow.radius = 4;
  }
  scene.add(light);
  return (t: number) => {
    const k = 0.84 + 0.09 * Math.sin(t * 9.7) + 0.05 * Math.sin(t * 21.3 + 1) + 0.04 * Math.sin(t * 4.1);
    light.intensity = 30 * k;
    light.position.x = FIRE.x + Math.sin(t * 6.1) * 0.05;
    glow.material.opacity = 0.6 * k;
  };
}

function addCompany({ scene, q }: TitleKit, reducedMotion: boolean): TitleLedge {
  const rigs: Rig[] = [];
  let reduced = reducedMotion;
  let disposed = false;
  loadFigures(COMPANY.map(([cls]) => cls))
    .then(() => {
      if (disposed) return;
      COMPANY.forEach(([cls, x, z, turn], i) => {
        const rig = createHeroRig(cls, { seed: i + 5, quality: q, reducedMotion: reduced });
        const holder = new THREE.Group();
        holder.position.set(x, ground(x, z) - SUNK, z);
        holder.rotation.y = Math.PI + turn;
        holder.scale.setScalar(SCALE);
        holder.add(rig.root);
        scene.add(holder);
        rig.setStageLight?.(0.06, '#a9c2ff', 0.55);
        rig.update(0, 0);
        rigs.push(rig);
      });
    })
    .catch(() => {
      // without the models the fire burns alone; the menu still works
    });
  return {
    update(dt, t) {
      for (const r of rigs) r.update(dt, t);
    },
    setReducedMotion(v) {
      reduced = v;
      for (const r of rigs) r.setReducedMotion(v);
    },
    dispose() {
      disposed = true;
      for (const r of rigs) r.dispose();
    },
  };
}

/** A dead tree leaning over the edge, its boughs across the corner of the sky. */
function addTree({ scene, own, q }: TitleKit) {
  const rand = rng(77);
  const parts: Geo[] = [];
  const depth = q === 'low' ? 5 : 6;
  const up = new THREE.Vector3(0, 1, 0);
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, left: number) => {
    const to = from.clone().addScaledVector(dir, len);
    const m = new THREE.Matrix4().compose(from.clone().lerp(to, 0.5), new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(1, 1, 1));
    parts.push(plain(new THREE.CylinderGeometry(r * 0.68, r, len * 1.06, left > 2 ? 8 : 5), m));
    if (!left) return;
    const n = left > 1 || rand() > 0.5 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const next = dir.clone().add(new THREE.Vector3(rand() - 0.8, rand() * 0.9 - 0.45, (rand() - 0.5) * 0.9).multiplyScalar(k ? 1.5 : 0.75)).normalize();
      grow(to, next, len * (0.68 + rand() * 0.18), Math.max(0.014, r * (k ? 0.5 : 0.7)), left - 1);
    }
  };
  const root = new THREE.Vector3(13.2, ground(13.2, 1.8) - 0.3, 1.8);
  grow(root, new THREE.Vector3(-0.16, 1, 0.02).normalize(), 2.5, 0.42, depth);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    parts.push(plain(new THREE.ConeGeometry(0.17, 1.5, 6), xform([root.x + Math.cos(a) * 0.55, root.y + 0.32, root.z + Math.sin(a) * 0.5], [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2])));
  }
  const m = new THREE.Mesh(own(mergePlain(parts)), stoneMaterial('#3a332d'));
  m.castShadow = q !== 'low';
  scene.add(m);
}

/** Dry grass along the edge, bent by the wind; warm where the fire reaches. */
function addGrass({ scene, own, timeU, q }: TitleKit) {
  const rand = rng(303);
  const pos: number[] = [];
  const at: number[] = [];
  for (let i = 0; i < (q === 'low' ? 260 : q === 'medium' ? 700 : 1300); i++) {
    const tuft = [-13 + rand() * 38, -3.4 + rand() * rand() * 12];
    if (Math.hypot(tuft[0] - FIRE.x, tuft[1] - FIRE.z) < 1.5) continue;
    for (let b = 0; b < 4; b++) {
      const x = tuft[0] + (rand() - 0.5) * 0.3;
      const z = tuft[1] + (rand() - 0.5) * 0.3;
      const y = ground(x, z);
      if (y < -0.7) continue;
      const h = 0.22 + rand() * 0.42;
      const lean = (rand() - 0.3) * 0.24;
      for (const [dx, dy] of [[-0.016, 0], [0.016, 0], [lean, h]]) {
        pos.push(x + dx, y + dy, z);
        at.push(dy);
      }
    }
  }
  const g = own(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aUp', new THREE.Float32BufferAttribute(at, 1));
  const mat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU, uFire: { value: FIRE } },
      vertexShader: /* glsl */ `
        attribute float aUp;
        uniform float uTime;
        uniform vec3 uFire;
        varying float vUp;
        varying float vWarm;
        void main() {
          vec3 p = position;
          float gust = sin(uTime * 1.3 + p.x * 0.5) * 0.5 + 0.5;
          p.x -= aUp * aUp * (0.25 + gust * 0.45 + sin(uTime * 4.0 + p.x * 3.0 + p.z * 2.0) * 0.12);
          vUp = aUp;
          vWarm = 1.0 / (0.6 + dot(p.xz - uFire.xz, p.xz - uFire.xz) * 0.32);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vUp;
        varying float vWarm;
        void main() {
          float k = smoothstep(0.0, 0.5, vUp);
          gl_FragColor = vec4(mix(vec3(0.012, 0.014, 0.02), vec3(0.1, 0.12, 0.17), k) + vec3(0.62, 0.26, 0.08) * vWarm * (0.2 + k), 1.0);
          ${OUTPUT_GLSL}
        }`,
      side: THREE.DoubleSide,
    })
  );
  scene.add(new THREE.Mesh(g, mat));
}
