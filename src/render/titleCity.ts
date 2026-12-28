// Dead Varnhold as the title shows it: its crag, walls, roofs and spires, the citadel over them with
// the king's one lit window, and the causeway that leads there. Seen from far off, so all of it is a
// handful of merged meshes in the far material (titleSky.ts).
import * as THREE from 'three';
import { mergePlain, plain, xform } from './geometry';
import { OUTPUT_GLSL } from './glsl';
import { rng } from '../lib/math';
import { farMaterial } from './titleSky';
import { brokenColumn, type Geo, NOISE, type TitleKit } from './titleKit';

/** The city's middle, and its gate where the causeway ends. */
const CITY = new THREE.Vector3(14, 0, -80);
const GATE = new THREE.Vector3(9.5, 2, -58.5);
/** Where the causeway leaves the ledge. */
export const CAUSEWAY = new THREE.Vector3(6.6, -0.25, -6);
/** The citadel, from the city's middle. */
const KEEP: [number, number] = [2, -5];

const smooth = THREE.MathUtils.smoothstep;
/** Rolling bumps, -1 to 1. */
const wobble = (x: number, z: number) => Math.sin(x * 0.7 + z * 0.3) * 0.5 + Math.sin(x * 0.31 - z * 0.83 + 2) * 0.3 + Math.sin(x * 1.9 + z * 1.3) * 0.2;

/** How high the crag is at (x, z) from the city's middle. */
function crag(x: number, z: number): number {
  const r = Math.hypot(x / 29, z / 21) + wobble(x, z) * 0.035;
  const hill = 1 - smooth(Math.hypot(x - KEEP[0], (z - KEEP[1]) * 0.95), 4, 30);
  // streets climb it in steps
  const terrace = Math.floor(hill * 5) / 5 + smooth((hill * 5) % 1, 0.7, 1) / 5;
  return -34 + 36 * (1 - smooth(r, 0.9, 1.22)) + 12 * terrace * (1 - smooth(r, 0.85, 1));
}

/** One of the city's lit windows: where, how large, how bright. */
interface Lit {
  at: THREE.Vector3;
  w: number;
  h: number;
  k: number;
}

export function addCity(kit: TitleKit, glowTex: THREE.Texture) {
  const { scene, own, q } = kit;
  const rand = rng(4107);
  const walls: Geo[] = [];
  const roofs: Geo[] = [];
  const lit: Lit[] = [];
  const sides = q === 'low' ? 7 : 10;

  const round = (x: number, z: number, r: number, h: number, roof: number, broken = false) => {
    const y = crag(x, z) - 1;
    if (broken) walls.push(plain(brokenColumn(r, h, Math.round(x * 31 + z * 7) + 400, sides), xform([x, y, z])));
    else {
      walls.push(plain(new THREE.CylinderGeometry(r * 0.92, r * 1.06, h, sides), xform([x, y + h / 2, z])));
      // the crown it carries, a little wider, with its teeth
      walls.push(plain(new THREE.CylinderGeometry(r * 1.2, r * 1.0, 0.7, sides), xform([x, y + h, z])));
      for (let k = 0; k < sides; k += 2) {
        const a = (k / sides) * Math.PI * 2;
        walls.push(plain(new THREE.BoxGeometry(r * 0.4, 0.5, r * 0.4), xform([x + Math.cos(a) * r, y + h + 0.55, z + Math.sin(a) * r], [0, -a, 0])));
      }
      if (roof) roofs.push(plain(new THREE.ConeGeometry(r * 1.12, roof, sides), xform([x, y + h + 0.3 + roof / 2, z])));
    }
    return y + h;
  };
  const house = (x: number, z: number, w: number, d: number, h: number, turn: number, roof: boolean) => {
    const y = crag(x, z) - 0.8;
    walls.push(plain(new THREE.BoxGeometry(w, h, d), xform([x, y + h / 2, z], [0, turn, 0])));
    const pitch = w * 0.85;
    if (roof) roofs.push(plain(new THREE.CylinderGeometry(0.001, w * 0.78, pitch, 4, 1).rotateY(Math.PI / 4).scale(1, 1, d / w), xform([x, y + h + pitch / 2, z], [0, turn, 0])));
    // a gable left standing over a burnt house
    else walls.push(plain(new THREE.CylinderGeometry(0.001, w * 0.7, pitch, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.12), xform([x, y + h + pitch / 2, z + d * 0.4], [0, turn, 0])));
    if (rand() < 0.34) lit.push({ at: new THREE.Vector3(x + (rand() - 0.5) * w * 0.4, y + h * 0.62, z + d / 2 + 0.12), w: 0.34, h: 0.52, k: 0.7 + rand() * 0.7 });
  };

  // the houses, thick on the slope that faces the ledge
  for (let i = 0; i < (q === 'low' ? 90 : 170); i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 0.84;
    const x = Math.cos(a) * r * 29;
    const z = Math.sin(a) * r * 21;
    if (Math.hypot(x - KEEP[0], z - KEEP[1]) < 6.5) continue;
    house(x, z, 1.3 + rand() * 1.4, 1.6 + rand() * 1.6, 1.8 + rand() * 2.6, (rand() - 0.5) * 0.7, rand() > 0.28);
  }
  // towers and spires among them, some broken off
  const towers: Array<[number, number, number, number, number, boolean?]> = [
    [-20, 2, 1.1, 8, 4.5],
    [-15.5, -8, 0.95, 12, 6],
    [-12, 5, 0.8, 7.5, 4.2],
    [-7.5, -3, 1.15, 11, 0, true],
    [-4.6, 7, 0.75, 7, 4],
    [10.5, 3, 0.9, 9.5, 5.4],
    [12.8, -7, 1.2, 12.5, 6.4],
    [17.5, 4, 0.9, 7, 0, true],
    [20.5, -3, 1.05, 9.5, 5],
    [24, 1, 0.8, 6, 3.6],
  ];
  for (const t of towers) round(...t);

  // a great church with two west towers
  {
    const [x, z] = [-10.5, 1.5];
    const y = crag(x, z) - 0.8;
    walls.push(plain(new THREE.BoxGeometry(3.6, 6, 8), xform([x, y + 3, z - 2])));
    roofs.push(plain(new THREE.CylinderGeometry(0.001, 2.7, 3.4, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 2.2), xform([x, y + 7.7, z - 2])));
    for (const s of [-1, 1]) {
      walls.push(plain(new THREE.BoxGeometry(1.7, 9.5, 1.7), xform([x + s * 2, y + 4.75, z + 2.2])));
      roofs.push(plain(new THREE.ConeGeometry(1.15, 5.2, 4).rotateY(Math.PI / 4), xform([x + s * 2, y + 12.1, z + 2.2])));
    }
  }

  addKeep(walls, roofs, lit);
  addRing(walls, roofs);

  const ember: [number, number] = [0.8, 1.5];
  const mist: [number, number] = [-9, 3.5];
  const put = (parts: Geo[], color: string, masonry: boolean) => {
    const m = new THREE.Mesh(own(mergePlain(parts)), farMaterial(kit, { color, haze: 0.0026, ember, mist, masonry }));
    m.position.copy(CITY);
    scene.add(m);
  };
  put(walls, '#454a58', true);
  put(roofs, '#2b303d', false);

  // the crag they stand on
  const n = q === 'low' ? 46 : 90;
  const rock = new THREE.PlaneGeometry(84, 62, n, Math.round(n * 0.75)).rotateX(-Math.PI / 2);
  const p = rock.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const y = crag(x, z);
    // cliffs are furrowed
    const cliff = smooth(-y, -1, 12);
    p.setXYZ(i, x + Math.sin(z * 1.7 + x * 2.3) * cliff * 0.9, y, z + Math.sin(x * 2.1) * cliff * 1.4);
  }
  put([plain(rock)], '#1b1e26', false);

  addWindows(kit, lit.map((l) => ({ ...l, at: l.at.clone().add(CITY) })), glowTex);
}

/** The citadel: three towers grown together, the highest with a lamp still burning in it. */
function addKeep(walls: Geo[], roofs: Geo[], lit: Lit[]) {
  const [x, z] = KEEP;
  const y = crag(x, z) - 1;
  const block = (dx: number, dz: number, w: number, h: number, up = 0) => {
    walls.push(plain(new THREE.BoxGeometry(w, h, w), xform([x + dx, y + up + h / 2, z + dz])));
    walls.push(plain(new THREE.BoxGeometry(w + 0.6, 0.6, w + 0.6), xform([x + dx, y + up + h, z + dz])));
    // buttresses at its corners, thinning upwards, each with a pinnacle
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        walls.push(plain(new THREE.CylinderGeometry(0.28, 0.62, h + 1.4, 5), xform([x + dx + (sx * w) / 2, y + up + (h + 1.4) / 2, z + dz + (sz * w) / 2])));
        roofs.push(plain(new THREE.ConeGeometry(0.4, 1.9, 5), xform([x + dx + (sx * w) / 2, y + up + h + 2.3, z + dz + (sz * w) / 2])));
      }
  };
  const spire = (dx: number, dz: number, r: number, h: number, up: number) => roofs.push(plain(new THREE.ConeGeometry(r, h, 8), xform([x + dx, y + up + h / 2, z + dz])));
  block(0, 0, 7, 9);
  block(-0.6, -0.4, 4.2, 6.5, 9);
  block(-0.6, -0.4, 2.6, 4.6, 15.5);
  spire(-0.6, -0.4, 2.1, 7.4, 20.3);
  block(4.6, 0.6, 3, 11.5);
  spire(4.6, 0.6, 2.2, 5.6, 11.7);
  block(-4.8, 1, 2.6, 8);
  spire(-4.8, 1, 1.9, 4.6, 8.2);
  // flying buttresses down to the lower wards
  for (const [s, h] of [
    [-1, 6.4],
    [1, 8.6],
  ]) {
    for (const k of [0, 1]) walls.push(plain(new THREE.BoxGeometry(5.4, 0.42, 0.42), xform([x + s * (7.6 + k), y + h - 3.1 - k * 2.4, z + 2.4], [0, 0, -s * 0.72])));
  }
  // the king's window; two poor ones far under it
  lit.unshift({ at: new THREE.Vector3(x - 0.6, y + 17.9, z + 0.98), w: 0.95, h: 1.9, k: 2.6 });
  lit.push({ at: new THREE.Vector3(x + 4.6, y + 8.4, z + 2.2), w: 0.3, h: 0.7, k: 0.8 }, { at: new THREE.Vector3(x - 1.4, y + 5.6, z + 3.6), w: 0.34, h: 0.8, k: 0.7 });
}

/** The city's wall with its towers, and the gatehouse the causeway comes to. */
function addRing(walls: Geo[], roofs: Geo[]) {
  const gate = GATE.clone().sub(CITY);
  const N = 15;
  const at = (i: number) => {
    const a = Math.PI * (0.02 + (0.96 * i) / N);
    return new THREE.Vector3(Math.cos(a) * 27.2, 1.4, Math.sin(a) * 19.8);
  };
  for (let i = 0; i <= N; i++) {
    const p = at(i);
    if (Math.abs(p.x - gate.x) < 2) continue;
    const h = 5 + (i % 3) * 0.9;
    walls.push(plain(new THREE.CylinderGeometry(1.05, 1.35, h + 5, 8), xform([p.x, h / 2 - 1.5, p.z])));
    walls.push(plain(new THREE.CylinderGeometry(1.35, 1.1, 0.8, 8), xform([p.x, h + 1.2, p.z])));
    if (i % 3 !== 1) roofs.push(plain(new THREE.ConeGeometry(1.4, 2.6, 8), xform([p.x, h + 2.8, p.z])));
    if (i === N) break;
    const b = at(i + 1);
    const len = p.distanceTo(b);
    const turn = Math.atan2(p.z - b.z, b.x - p.x);
    const mid = p.clone().lerp(b, 0.5);
    // the wall is down in two places
    const wallH = i === 3 || i === 11 ? 2.2 : 4;
    walls.push(plain(new THREE.BoxGeometry(len, wallH + 5, 0.9), xform([mid.x, wallH / 2 - 1.5, mid.z], [0, turn, 0])));
    for (let k = 0; k < 6 && wallH > 3; k++) walls.push(plain(new THREE.BoxGeometry(len / 12, 0.6, 0.95), xform([p.x + ((b.x - p.x) * (k + 0.5)) / 6, wallH + 1.3, p.z + ((b.z - p.z) * (k + 0.5)) / 6], [0, turn, 0])));
  }
  for (const s of [-1, 1]) {
    walls.push(plain(new THREE.CylinderGeometry(1.5, 1.75, 12, 10), xform([gate.x + s * 3, 3, gate.z])));
    walls.push(plain(new THREE.CylinderGeometry(1.8, 1.5, 0.9, 10), xform([gate.x + s * 3, 9.2, gate.z])));
    roofs.push(plain(new THREE.ConeGeometry(1.8, 3.8, 10), xform([gate.x + s * 3, 11.4, gate.z])));
  }
  // the wall over the arch
  const shape = new THREE.Shape([new THREE.Vector2(-2, 0), new THREE.Vector2(-2, 6), new THREE.Vector2(2, 6), new THREE.Vector2(2, 0)]);
  const hole = new THREE.Path();
  hole.moveTo(1.25, 0).lineTo(1.25, 2.4).absarc(0, 2.4, 1.25, 0, Math.PI, false).lineTo(-1.25, 0);
  shape.holes.push(hole);
  walls.push(plain(new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false, curveSegments: 8 }), xform([gate.x, 1.9, gate.z - 0.8])));
}

/** Lamplight in the windows and the gate, and the halo of the king's. */
function addWindows({ scene, own, timeU }: TitleKit, lit: Lit[], glowTex: THREE.Texture) {
  const all = [...lit, { at: GATE.clone().add(new THREE.Vector3(0, 1.75, -1.4)), w: 2.6, h: 4.4, k: 0.42 }];
  const g = mergePlain(all.map(({ at, w, h }) => plain(new THREE.PlaneGeometry(w, h), xform([at.x, at.y, at.z]))));
  g.setAttribute('aLit', new THREE.Float32BufferAttribute(all.flatMap(({ k }, i) => Array.from({ length: 6 }, () => [k, i * 1.7]).flat()), 2));
  const mat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU },
      vertexShader: /* glsl */ `
        attribute vec2 aLit;
        varying vec2 vUv;
        varying vec2 vLit;
        void main() {
          vUv = uv;
          vLit = aLit;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec2 vLit;
        void main() {
          // a pointed arch
          float x = abs(vUv.x - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.8, x + max(vUv.y - 0.6, 0.0) * 2.4);
          float fl = 0.86 + 0.09 * sin(uTime * 7.3 + vLit.y * 3.0) + 0.05 * sin(uTime * 15.1 + vLit.y);
          vec3 col = mix(vec3(1.0, 0.34, 0.08), vec3(1.0, 0.72, 0.34), 1.0 - vUv.y * 0.7);
          gl_FragColor = vec4(col * vLit.x * fl * 1.5, a);
          ${OUTPUT_GLSL}
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const m = new THREE.Mesh(own(g), mat);
  m.renderOrder = 2;
  scene.add(m);
  for (const [at, size, opacity] of [
    [lit[0].at, 11, 0.8],
    [GATE.clone().add(new THREE.Vector3(0, 1.6, 0.6)), 10, 0.45],
  ] as const) {
    const halo = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity })));
    halo.position.copy(at);
    halo.scale.setScalar(size);
    halo.renderOrder = 2;
    scene.add(halo);
  }
}

/** The causeway: arch after arch over the gulf, its parapet broken in places, a few lanterns still lit. */
export function addCauseway(kit: TitleKit, glowTex: THREE.Texture) {
  const { scene, own, q } = kit;
  const from = CAUSEWAY;
  const to = GATE.clone().setY(1.9);
  const len = from.distanceTo(to);
  const SPAN = 6.6;
  const spans = Math.round(len / SPAN);
  const step = len / spans;
  const W = 3.2;
  const rand = rng(88);
  const parts: Geo[] = [];

  // one arch, seen from the side: the deck over a round opening, on piers that go down into the mist
  const side = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(step, 0), new THREE.Vector2(step, -26), new THREE.Vector2(0, -26)]);
  const r = step / 2 - 0.75;
  const hole = new THREE.Path();
  hole.moveTo(step / 2 - r, -25.9).lineTo(step / 2 - r, -1.2 - r).absarc(step / 2, -1.2 - r, r, Math.PI, 0, true).lineTo(step / 2 + r, -25.9);
  side.holes.push(hole);
  const arch = new THREE.ExtrudeGeometry(side, { depth: W, bevelEnabled: false, curveSegments: q === 'low' ? 6 : 12 }).translate(0, 0, -W / 2);
  for (let i = 0; i < spans; i++) {
    parts.push(plain(arch.clone(), xform([i * step, 0, 0])));
    // a cutwater on each pier
    for (const s of [-1, 1]) parts.push(plain(new THREE.CylinderGeometry(0.6, 0.9, 26, 5), xform([i * step, -13.2, (s * W) / 2])));
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        if (rand() < (i < 2 ? 0.12 : 0.3)) continue;
        parts.push(plain(new THREE.BoxGeometry(step / 4 - 0.12, 0.55 + rand() * 0.2, 0.32), xform([(i + (k + 0.5) / 4) * step, 0.28, s * (W / 2 - 0.16)])));
      }
  }
  arch.dispose();
  const lamps: THREE.Vector3[] = [];
  const line = new THREE.Matrix4().compose(from, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).normalize()), new THREE.Vector3(1, 1, 1));
  for (let i = 0; i < spans; i++)
    for (const s of [-1, 1]) {
      parts.push(plain(new THREE.CylinderGeometry(0.045, 0.08, 1.9, 5), xform([i * step, 0.95, s * (W / 2 - 0.16)])));
      parts.push(plain(new THREE.CylinderGeometry(0.16, 0.09, 0.26, 6), xform([i * step, 2, s * (W / 2 - 0.16)])));
      if ((i * 2 + (s > 0 ? 1 : 0)) % 3 === 0) lamps.push(new THREE.Vector3(i * step, 2, s * (W / 2 - 0.16)).applyMatrix4(line));
    }
  const m = new THREE.Mesh(own(mergePlain(parts)), farMaterial(kit, { color: '#4c505c', haze: 0.0055, mist: [-13, -2], masonry: true }));
  m.applyMatrix4(line);
  scene.add(m);

  // the lanterns still lit: one point each, as large as its distance makes it
  const lampMat = own(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.95 }));
  for (const at of lamps) {
    const s = new THREE.Sprite(lampMat);
    s.position.copy(at);
    s.scale.setScalar(3.4);
    s.renderOrder = 2;
    scene.add(s);
  }
}

/** Crows wheeling round the spires. */
export function addCrows({ scene, own, timeU, q }: TitleKit) {
  const count = q === 'low' ? 8 : 18;
  const rand = rng(61);
  // two wings of one triangle each; aWing is how far out a corner is
  const pos: number[] = [];
  const wing: number[] = [];
  const seed: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = [rand(), rand(), rand(), rand()];
    for (const side of [-1, 1]) {
      pos.push(0, 0, -0.22, 0, 0, 0.3, side * 0.95, 0, 0.05);
      wing.push(0, 0, 1);
      for (let k = 0; k < 3; k++) seed.push(...s);
    }
  }
  const g = own(new THREE.BufferGeometry());
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  const mat = own(
    new THREE.ShaderMaterial({
      uniforms: { uTime: timeU, uAt: { value: CITY.clone().add(new THREE.Vector3(-1, 25, 6)) } },
      vertexShader: /* glsl */ `
        attribute float aWing;
        attribute vec4 aSeed;
        uniform float uTime;
        uniform vec3 uAt;
        void main() {
          float a = uTime * mix(0.1, 0.22, aSeed.x) + aSeed.y * 6.2831;
          float r = mix(6.0, 17.0, aSeed.z);
          // they flap a while, then glide
          float beat = sin(uTime * mix(7.0, 10.0, aSeed.x) + aSeed.w * 6.0) * smoothstep(-0.2, 0.5, sin(uTime * 0.7 + aSeed.w * 6.2831));
          vec3 p = position;
          p.y += aWing * (0.18 + beat * 0.5);
          float c = cos(a), s = sin(a);
          p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
          vec3 at = uAt + vec3(c * r * 1.5, (aSeed.w - 0.5) * 11.0 + sin(uTime * 0.4 + aSeed.x * 6.0) * 1.2, s * r * 0.7);
          gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        void main() {
          gl_FragColor = vec4(0.008, 0.01, 0.018, 1.0);
          ${OUTPUT_GLSL}
        }`,
      side: THREE.DoubleSide,
    })
  );
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  scene.add(m);
}

/** Banks of mist drifting in the gulf, and smoke rising from the city. */
export function addMist({ scene, own, timeU, q }: TitleKit) {
  const banks: Array<[x: number, y: number, z: number, w: number, h: number, alpha: number, seed: number, smoke?: number]> = [
    [10, -5.5, -16, 80, 13, 0.62, 0.3],
    [14, -5, -34, 120, 16, 0.75, 2.1],
    [14, -3.6, -52, 150, 15, 0.85, 4.6],
    [20, 3, -108, 260, 26, 0.7, 7.9],
    [2, 23, -76, 9, 36, 0.5, 1.4, 1],
    [27, 19, -84, 10, 32, 0.42, 5.2, 1],
  ];
  const geo = own(new THREE.PlaneGeometry(1, 1));
  for (const [x, y, z, w, h, alpha, seed, smoke = 0] of q === 'low' ? banks.filter((_, i) => i !== 0 && i !== 5) : banks) {
    const mat = own(
      new THREE.ShaderMaterial({
        uniforms: { uTime: timeU, uSeed: { value: seed }, uAlpha: { value: alpha }, uSize: { value: new THREE.Vector2(w, h) } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uSeed;
          uniform float uAlpha;
          uniform vec2 uSize;
          varying vec2 vUv;
          ${NOISE}
          void main() {
            ${
              smoke
                ? `// a column leaning with the wind, wider and thinner as it climbs
            float up = vUv.y;
            vec2 p = vec2((vUv.x - 0.5) * 3.0 - up * up * 0.9, up * 5.0 - uTime * 0.09) + uSeed;
            float n = fbm(p + fbm(p * 1.7, 0.0) * 0.9, 0.0);
            float body = 1.0 - smoothstep(0.1, 0.24 + up * 0.5, abs(vUv.x - 0.32 - up * up * 0.34 + (n - 0.5) * 0.3));
            float a = body * smoothstep(0.25, 0.7, n) * smoothstep(0.0, 0.06, up) * smoothstep(1.0, 0.35, up);
            vec3 col = mix(vec3(0.42, 0.13, 0.045), vec3(0.055, 0.068, 0.11), smoothstep(0.0, 0.34, up));`
                : `vec2 p = vec2(vUv.x * uSize.x * 0.045 + uTime * 0.012, vUv.y * uSize.y * 0.12) + uSeed;
            float n = fbm(p + fbm(p * 1.6 - uTime * 0.01, 0.0) * 1.3, 0.0);
            float top = 1.0 - smoothstep(0.32, 0.95, vUv.y + (0.5 - n) * 0.75);
            float a = top * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x) * (0.5 + 0.8 * n) * smoothstep(0.0, 0.12, vUv.y);
            vec3 col = mix(vec3(0.075, 0.1, 0.165), vec3(0.2, 0.25, 0.37), smoothstep(0.35, 0.95, vUv.y) + n * 0.25);`
            }
            gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uAlpha);
            ${OUTPUT_GLSL}
          }`,
        transparent: true,
        depthWrite: false,
      })
    );
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, 1);
    m.renderOrder = 1;
    scene.add(m);
  }
}
