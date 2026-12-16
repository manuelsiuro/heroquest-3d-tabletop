// The Ashen Vaults bestiary. Same pipeline as the heroes: authored once per
// quality level in figure space, baked into skinned meshes by the rig kit.

import * as THREE from 'three';
import type { MonsterType } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import {
  type FigureBuilder,
  type HumanJoints,
  type Kind,
  type V3,
  type WeightFn,
  add3,
  addArm,
  addLeg,
  capeWeights,
  clamp01,
  deform,
  dirRot,
  getTemplate,
  human,
  lerp3,
  makeRig,
  norm,
  orientPlace,
  robeWeights,
  skirtWeights,
  smooth,
  sub,
  vnoise,
  xf_place,
} from './rigkit';

// ---------------------------------------------------------------- helpers

const tatter = (amp: number, bottom: number, band: number, freq = 9) => (p: THREE.Vector3) => {
  const t = clamp01((bottom + band - p.y) / band);
  if (t > 0) {
    const phi = Math.atan2(p.x, p.z);
    const jag = Math.abs(((phi * freq) / Math.PI) % 2) - 1; // sawtooth
    p.y += (Math.abs(jag) * 0.7 + vnoise(phi * 7, 2, 0) * 0.6) * amp * t;
  }
};

const folds = (amp: number, freq: number, top: number, bottom: number) => (p: THREE.Vector3) => {
  const t = clamp01((top - p.y) / (top - bottom));
  const phi = Math.atan2(p.x, p.z);
  const k = 1 + Math.sin(phi * freq + vnoise(phi * 2, p.y * 4, 0) * 2) * amp * t;
  p.x *= k;
  p.z *= k;
};

/** A lumpy boulder: rounded box roughened by noise. */
function boulder(b: FigureBuilder, c: V3, size: V3, rough: number, rot: V3 = [0, 0, 0], seed = 0) {
  const g = b.s.box([0, 0, 0], size, Math.min(size[0], size[1], size[2]) * 0.35);
  deform(g, (p) => {
    const n = vnoise(p.x * 14 + seed, p.y * 14, p.z * 14) - 0.5;
    const n2 = vnoise(p.x * 40, p.y * 40 + seed, p.z * 40) - 0.5;
    const k = 1 + n * rough + n2 * rough * 0.35;
    p.multiplyScalar(k);
  });
  return xf_place(g, c, rot);
}

/** A zig-zag glowing rune/crack line between points, slightly lifted off a surface. */
function zigzag(b: FigureBuilder, bone: string | WeightFn, color: string, pts: V3[], r: number, intensity: number, kind: Kind = 'glow') {
  b.add(bone, kind, color, b.s.tube(pts, (t) => r * (0.6 + 0.4 * Math.sin(t * Math.PI)), Math.max(6, pts.length * 3), 4), intensity);
}

/** Stacked plates for pauldrons. */
function pauldron(b: FigureBuilder, bone: string, at: V3, side: number, r: number, color: string, layers = 3, trim?: string) {
  for (let i = 0; i < layers; i++) {
    const c = add3(at, [side * i * r * 0.18, -i * r * 0.32, 0]);
    b.add(bone, 'metal', color, b.s.dome(c, [r * (1 - i * 0.06), r * 0.75, r * (1 - i * 0.04)], Math.PI * 0.5, [0, 0, -side * (0.35 + i * 0.12)], 16));
    if (trim) b.add(bone, 'metal', trim, b.s.torus(c, r * (1 - i * 0.06), r * 0.06, [Math.PI / 2, 0, -side * (0.35 + i * 0.12)], 16));
  }
}

function blade(b: FigureBuilder, bone: string, from: V3, dir: V3, len: number, w: number, color: string, opts: { jag?: number; kind?: Kind; thick?: number; tip?: number } = {}) {
  const pts: Array<[number, number]> = [];
  const n = 8;
  const jag = opts.jag ?? 0;
  for (let i = 0; i <= n; i++) {
    const y = (i / n) * len * (opts.tip ?? 0.86);
    const notch = jag && i % 2 ? jag : 0;
    pts.push([w / 2 - notch, y]);
  }
  pts.push([0, len]);
  for (let i = n; i >= 0; i--) {
    const y = (i / n) * len * (opts.tip ?? 0.86);
    const notch = jag && (i + 1) % 2 ? jag * 0.7 : 0;
    pts.push([-w / 2 + notch, y]);
  }
  const g = b.s.extrude(pts, opts.thick ?? 0.006, 0.002);
  b.add(bone, opts.kind ?? 'metal', color, orientPlace(g, from, dir));
}

// ---------------------------------------------------------------- goblin

function buildGoblin(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.235,
    hipW: 0.04,
    kneeY: 0.13,
    ankleY: 0.03,
    waistY: 0.28,
    shoulderY: 0.385,
    shoulderW: 0.075,
    neckY: 0.405,
    headY: 0.455,
    upper: 0.105,
    fore: 0.1,
    armR: [-0.7, 0.3],
    foreR: [-0.9, 0.0],
    armL: [-0.3, 0.4],
    foreL: [-0.7, 0.25],
    hunch: 0.075,
    crouch: 0.035,
    stance: 0.022,
  });
  b.height = 0.53;
  const skin = '#5f6b2c';
  const rag = '#5a4a38';

  for (const sd of ['L', 'R'] as const) {
    addLeg(b, J, sd, { kind: 'skin', color: skin, r0: 0.028, r1: 0.02 }, { kind: 'skin', color: skin, r0: 0.02, r1: 0.016 }, { kind: 'skin', color: '#566026', len: 0.055, w: 0.026, h: 0.018 });
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    b.add('shin' + sd, 'cloth', '#4a3e30', s.cyl(add3(an, [0, 0.005, 0]), add3(an, [0, 0.04, 0.002]), 0.021, 0.022, 8));
  }
  // rag tunic + loin rag
  const body = s.lathe([[0.05, 0.22], [0.062, 0.26], [0.07, 0.31], [0.068, 0.36], [0.05, 0.39], [0.025, 0.405]], 18);
  deform(body, (p) => {
    p.z = p.z * 0.85 + Math.max(0, p.y - 0.28) * 0.6;
  });
  b.add('torso', 'cloth', rag, body);
  const loin = s.lathe([[0.058, 0.27], [0.066, 0.22], [0.072, 0.17]], 18);
  deform(loin, (p) => {
    p.z *= 0.85;
    tatter(0.035, 0.17, 0.05, 6)(p);
  });
  b.add(skirtWeights(J, 0.6, 0.25), 'cloth', '#4a3e30', loin);
  b.add('hips', 'leather', '#2e2218', s.torus([0, 0.262, 0.004], 0.062, 0.007, [Math.PI / 2, 0, 0], 16));
  b.add('hips', 'leather', '#3a2a1c', s.box([0.06, 0.24, 0.02], [0.03, 0.035, 0.025], 0.006, [0, 0.4, 0]));

  addArm(b, J, 'R', { kind: 'skin', color: skin, r0: 0.02, r1: 0.016 }, { kind: 'skin', color: skin, r0: 0.018, r1: 0.016 }, { kind: 'skin', color: skin, r: 0.024, fist: true });
  addArm(b, J, 'L', { kind: 'skin', color: skin, r0: 0.02, r1: 0.016 }, { kind: 'skin', color: skin, r0: 0.018, r1: 0.016 }, { kind: 'skin', color: skin, r: 0.024 });
  for (let i = 0; i < 3; i++) {
    const h = J.handL;
    b.add('itemL', 'bone', '#3a3020', s.cone(add3(h, [(i - 1) * 0.012, -0.018, 0.012]), add3(h, [(i - 1) * 0.016, -0.04, 0.03]), 0.004, 5));
  }

  // head: big, long nose, huge ears, hood
  const c = J.head;
  const r = 0.062;
  b.add('torso', 'skin', skin, s.limb([0, J.neck[1] - 0.02, J.neck[2] - 0.01], [0, c[1] - 0.03, c[2] - 0.01], 0.022, 0.02));
  b.add('head', 'skin', skin, s.ell(c, [r * 0.95, r * 0.88, r], [0, 0, 0], 16));
  b.add('head', 'skin', skin, s.ell([0, c[1] - 0.03, c[2] + 0.03], [r * 0.72, r * 0.45, r * 0.6], [0.2, 0, 0], 12));
  b.add('head', 'skin', '#56602a', s.cone([0, c[1] - 0.005, c[2] + 0.05], [0, c[1] - 0.012, c[2] + 0.11], 0.017, 8));
  for (const sd of [-1, 1]) {
    b.add('head', 'glow', '#ffd23a', s.ell([sd * 0.024, c[1] + 0.008, c[2] + 0.052], [0.012, 0.009, 0.008], [0, 0, sd * 0.3], 8), 2.6);
    b.add('head', 'paint', '#1a140c', s.ell([sd * 0.024, c[1] + 0.008, c[2] + 0.057], [0.004, 0.007, 0.004], [0, 0, 0], 5));
    b.add('head', 'skin', '#6f7a30', s.box([sd * 0.026, c[1] + 0.025, c[2] + 0.05], [0.026, 0.007, 0.012], 0.003, [0.2, 0, sd * -0.35]));
    const ear = s.extrude([[0, 0.012], [0.07, 0.03], [0.11, 0.008], [0.06, -0.012], [0, -0.012]], 0.006, 0.002);
    b.add('head', 'skin', skin, xf_place(ear, [sd * 0.05, c[1] + 0.01, c[2] - 0.005], [0.2, sd > 0 ? -0.35 : Math.PI + 0.35, sd * 0.25]));
    b.add('head', 'skin', '#a35a4a', xf_place(s.extrude([[0.01, 0.006], [0.06, 0.018], [0.085, 0.006], [0.05, -0.004], [0.01, -0.004]], 0.002, 0), [sd * 0.05, c[1] + 0.01, c[2] - 0.0005], [0.2, sd > 0 ? -0.35 : Math.PI + 0.35, sd * 0.25]));
  }
  for (const sd of [-1, 1]) b.add('head', 'bone', '#e6dcb8', s.cone([sd * 0.018, c[1] - 0.04, c[2] + 0.055], [sd * 0.02, c[1] - 0.025, c[2] + 0.062], 0.004, 4));
  const hood = new THREE.SphereGeometry(1, s.n(16, 8), s.n(10, 5), Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, 0, Math.PI * 0.62);
  deform(hood, (p) => {
    const back = Math.max(0, -p.z);
    p.z -= back * Math.max(0, p.y) * 0.6;
    p.multiply(new THREE.Vector3(0.068, 0.07, 0.072));
    p.add(new THREE.Vector3(c[0], c[1] + 0.006, c[2] - 0.004));
  });
  b.add('head', 'cloth', rag, hood);
  b.add('torso', 'cloth', rag, deform(s.lathe([[0.03, 0.43], [0.07, 0.4], [0.095, 0.36], [0.098, 0.34]], 16), (p) => {
    p.z = p.z * 0.9 + 0.05;
    tatter(0.02, 0.34, 0.03, 5)(p);
  }));

  // jagged dagger
  const H = J.handR;
  const D: V3 = norm([0, 0.25, 1]);
  b.add('itemR', 'leather', '#2a1d12', s.cyl(add3(H, [0, -0.008, -0.03]), add3(H, [0, 0.008, 0.03]), 0.008, 0.008, 6));
  b.add('itemR', 'metal', '#5a5048', s.box(add3(H, [0, 0.008, 0.033]), [0.04, 0.008, 0.008], 0.002, [0.25, 0, 0]));
  blade(b, 'itemR', add3(H, [0, 0.01, 0.035]), D, 0.15, 0.028, '#8a7a68', { jag: 0.006 });

  b.motion = { ...b.motion, attack: 'thrust', cast: 'hands', shoot: 'throw', cadence: 2.5, stride: 0.75, heavy: 0, twitch: 0.9, armSwing: 0.45, lean: 0.16, flare: '#ffd23a', focus: 'handL', baseR: 0.32 };
}

// ---------------------------------------------------------------- orc

function buildOrc(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.44,
    hipW: 0.085,
    kneeY: 0.245,
    ankleY: 0.05,
    waistY: 0.53,
    shoulderY: 0.77,
    shoulderW: 0.2,
    neckY: 0.79,
    headY: 0.84,
    upper: 0.2,
    fore: 0.19,
    armR: [-0.3, 0.38],
    foreR: [-0.95, 0.1],
    armL: [0.0, 0.42],
    foreL: [-0.45, 0.2],
    hunch: 0.06,
    stance: 0.03,
  });
  b.height = 0.93;
  const skin = '#55684a';
  const dark = '#3a3028';

  for (const sd of ['L', 'R'] as const) {
    addLeg(b, J, sd, { kind: 'leather', color: dark, r0: 0.085, r1: 0.07 }, { kind: 'skin', color: skin, r0: 0.068, r1: 0.06 }, { kind: 'leather', color: '#2a2018', len: 0.09, w: 0.058, h: 0.045 });
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    for (let i = 0; i < 3; i++) b.add('shin' + sd, 'cloth', '#5a4a3a', s.torus(lerp3(kn, an, 0.35 + i * 0.18), 0.066, 0.009, dirRot(kn, an), 14));
    b.add('leg' + sd, 'metal', '#4a464c', s.dome(add3(kn, [0, 0.01, 0.045]), [0.055, 0.055, 0.04], Math.PI / 2, [Math.PI / 2, 0, 0], 12));
  }
  // massive torso (skin), belly, harness
  const body = s.lathe([[0.15, 0.46], [0.17, 0.53], [0.19, 0.6], [0.215, 0.68], [0.215, 0.74], [0.17, 0.785], [0.07, 0.81]], 26);
  deform(body, (p) => {
    p.z *= 0.8;
    p.z += Math.max(0, p.y - 0.53) * 0.22;
    const pec = Math.exp(-Math.pow((p.y - 0.7) / 0.04, 2)) * Math.max(0, p.z) * 0.15;
    p.z += pec;
  });
  b.add('torso', 'skin', skin, body);
  b.add('hips', 'skin', skin, s.ell([0, 0.5, 0.05], [0.16, 0.08, 0.13], [0, 0, 0], 16));
  b.add('torso', 'leather', '#3a2a1c', s.tube([[0.19, 0.76, 0.06], [0.08, 0.68, 0.19], [-0.08, 0.58, 0.18], [-0.17, 0.53, 0.05]], 0.014, 14, 6));
  b.add('torso', 'leather', '#3a2a1c', s.tube([[-0.17, 0.53, 0.05], [-0.1, 0.62, -0.12], [0.08, 0.72, -0.13], [0.19, 0.76, 0.06]], 0.014, 14, 6));
  b.add('torso', 'metal', '#6a5a48', s.ell([0.02, 0.64, 0.205], [0.025, 0.025, 0.012], [0, 0, 0], 10));
  // belt, loincloth, skull trophy
  b.add('hips', 'leather', '#2a2018', deform(s.cyl([0, 0.44, 0], [0, 0.49, 0], 0.168, 0.165, 26, true), (p) => (p.z = p.z * 0.85 + 0.02)));
  b.add('hips', 'metal', '#5a5458', s.box([0, 0.465, 0.17], [0.06, 0.05, 0.012], 0.008));
  const flap = s.lathe([[0.16, 0.45], [0.17, 0.35], [0.175, 0.27]], 10, -0.55, 1.1);
  deform(flap, (p) => {
    p.z = p.z * 0.85 + 0.03;
    tatter(0.03, 0.27, 0.04, 5)(p);
  });
  b.add(skirtWeights(J, 0.45), 'cloth', '#4a3a2c', flap);
  const flapB = s.lathe([[0.16, 0.45], [0.17, 0.35], [0.175, 0.29]], 10, Math.PI - 0.55, 1.1);
  deform(flapB, (p) => {
    p.z = p.z * 0.85 + 0.01;
    tatter(0.03, 0.29, 0.04, 5)(p);
  });
  b.add(skirtWeights(J, 0.45), 'cloth', '#4a3a2c', flapB);
  b.add('hips', 'bone', '#d8cfb4', s.ell([0.15, 0.4, 0.08], [0.03, 0.034, 0.034], [0, 0.6, 0], 10));
  b.add('hips', 'paint', '#1a1410', s.ell([0.165, 0.405, 0.1], [0.008, 0.009, 0.006], [0, 0.6, 0], 6));

  // spiked pauldron on the left shoulder, bracer on the right
  pauldron(b, 'armL', add3(J.shoulderL, [0.01, 0.025, 0]), 1, 0.095, '#3a383e', 2, '#5a4a3a');
  for (let i = 0; i < 3; i++) {
    const a = add3(J.shoulderL, [0.02 + i * 0.025, 0.08 - i * 0.02, -0.03 + i * 0.03]);
    b.add('armL', 'metal', '#6a666e', s.cone(a, add3(a, [0.04, 0.07, -0.01]), 0.016, 6));
  }
  addArm(b, J, 'R', { kind: 'skin', color: skin, r0: 0.07, r1: 0.058 }, { kind: 'skin', color: skin, r0: 0.062, r1: 0.05 }, { kind: 'skin', color: skin, r: 0.05, fist: true });
  addArm(b, J, 'L', { kind: 'skin', color: skin, r0: 0.07, r1: 0.058 }, { kind: 'skin', color: skin, r0: 0.062, r1: 0.05 }, { kind: 'skin', color: skin, r: 0.05, fist: true });
  b.add('foreR', 'leather', '#3a2a1c', s.cyl(lerp3(J.elbowR, J.handR, 0.35), lerp3(J.elbowR, J.handR, 0.85), 0.06, 0.054, 14));
  b.add('foreL', 'leather', '#3a2a1c', s.cyl(lerp3(J.elbowL, J.handL, 0.5), lerp3(J.elbowL, J.handL, 0.85), 0.058, 0.052, 14));
  for (let i = 0; i < 3; i++) b.add('foreR', 'metal', '#6a666e', s.cone(lerp3(J.elbowR, J.handR, 0.45 + i * 0.15), add3(lerp3(J.elbowR, J.handR, 0.45 + i * 0.15), [-0.07, 0.01, 0]), 0.012, 5));

  // head: low between the shoulders, heavy jaw, tusks, topknot
  const c = J.head;
  b.add('torso', 'skin', skin, s.limb([0, 0.76, 0.03], [0, c[1] - 0.02, c[2] - 0.01], 0.075, 0.06));
  b.add('head', 'skin', skin, s.ell(c, [0.07, 0.072, 0.075], [0, 0, 0], 16));
  b.add('head', 'skin', skin, s.ell([0, c[1] - 0.04, c[2] + 0.035], [0.075, 0.045, 0.065], [0.1, 0, 0], 14));
  b.add('head', 'skin', '#4a5c40', s.box([0, c[1] + 0.025, c[2] + 0.062], [0.11, 0.022, 0.03], 0.01, [0.25, 0, 0]));
  b.add('head', 'skin', '#4a5c40', s.ell([0, c[1] - 0.002, c[2] + 0.075], [0.018, 0.02, 0.02], [0, 0, 0], 8));
  for (const sd of [-1, 1]) {
    b.add('head', 'glow', '#ff5a2a', s.ell([sd * 0.026, c[1] + 0.01, c[2] + 0.066], [0.009, 0.006, 0.005], [0, 0, 0], 6), 1.3);
    b.add('head', 'bone', '#e8dfc4', s.tube([[sd * 0.035, c[1] - 0.05, c[2] + 0.085], [sd * 0.04, c[1] - 0.015, c[2] + 0.1], [sd * 0.05, c[1] + 0.01, c[2] + 0.095]], (t) => 0.011 * (1 - t * 0.85), 8, 6));
    b.add('head', 'skin', skin, s.cone([sd * 0.065, c[1] + 0.005, c[2] - 0.005], [sd * 0.11, c[1] + 0.03, c[2] - 0.02], 0.02, 6));
  }
  b.add('head', 'paint', '#1a1614', s.ell([0, c[1] + 0.06, c[2] - 0.03], [0.022, 0.03, 0.022], [0, 0, 0], 8));
  b.add('head', 'paint', '#1a1614', s.tube([[0, c[1] + 0.08, c[2] - 0.035], [0, c[1] + 0.09, c[2] - 0.08], [0, c[1] + 0.03, c[2] - 0.11], [0, c[1] - 0.04, c[2] - 0.12]], (t) => 0.014 * (1 - t * 0.6), 12, 6));
  b.add('head', 'metal', '#b07a3a', s.torus([0, c[1] + 0.082, c[2] - 0.04], 0.016, 0.004, [0.6, 0, 0], 10));

  // rusted cleaver
  const H = J.handR;
  const D: V3 = norm([0, 0.35, 1]);
  b.add('itemR', 'wood', '#4a3020', s.cyl(add3(H, [0, -0.02, -0.06]), add3(H, [0, 0.02, 0.07]), 0.014, 0.014, 8));
  b.add('itemR', 'leather', '#2a1d12', s.cyl(add3(H, [0, -0.012, -0.03]), add3(H, [0, 0.012, 0.035]), 0.017, 0.017, 8));
  const cleaver = s.extrude(
    [
      [0, 0],
      [0.03, 0],
      [0.045, 0.05],
      [0.11, 0.07],
      [0.13, 0.32],
      [0.1, 0.36],
      [0.0, 0.34],
      [-0.01, 0.2],
      [0.012, 0.17],
      [-0.01, 0.13],
    ],
    0.012,
    0.004
  );
  const at = add3(H, [0, 0.025, 0.075]);
  b.add('itemR', 'leather', '#6e3f24', orientPlace(xf_place(cleaver, [-0.005, 0, 0], [0, Math.PI / 2, 0]), at, D));
  const edge = s.extrude([[0.105, 0.07], [0.135, 0.07], [0.155, 0.32], [0.12, 0.37], [0.1, 0.36], [0.125, 0.32]], 0.008, 0.002);
  b.add('itemR', 'metal', '#9aa0a6', orientPlace(xf_place(edge, [-0.005, 0, 0], [0, Math.PI / 2, 0]), at, D));
  b.add('itemR', 'metal', '#5a5458', orientPlace(xf_place(s.ell([0, 0, 0], [0.01, 0.01, 0.01], [0, 0, 0], 6), [0, 0.3, 0.02], [0, 0, 0]), at, D));

  b.motion = { ...b.motion, attack: 'overhead', cast: 'hands', shoot: 'throw', cadence: 1.35, stride: 0.5, heavy: 0.6, twitch: 0.1, armSwing: 0.3, lean: 0.06, flare: '#ff7a2a', focus: 'handL', baseR: 0.42 };
}

// ---------------------------------------------------------------- skeleton

function buildSkeleton(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.4,
    hipW: 0.05,
    kneeY: 0.22,
    ankleY: 0.04,
    waistY: 0.45,
    shoulderY: 0.63,
    shoulderW: 0.11,
    neckY: 0.66,
    headY: 0.715,
    upper: 0.14,
    fore: 0.13,
    armR: [-0.35, 0.22],
    foreR: [-1.15, 0.05],
    armL: [-0.25, 0.28],
    foreL: [-1.0, 0.35],
    hunch: 0.02,
    stance: 0.015,
  });
  b.height = 0.78;
  const bone = '#ddd2b4';
  const old = '#c9bc98';

  // legs: thin bones with knobbly joints
  for (const sd of ['L', 'R'] as const) {
    const hp = sd === 'L' ? J.hipL : J.hipR;
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    b.add('leg' + sd, 'bone', bone, s.limb(hp, kn, 0.014, 0.012, 8));
    b.add('leg' + sd, 'bone', bone, s.ell(add3(kn, [0, 0.008, 0.004]), [0.02, 0.018, 0.02], [0, 0, 0], 8));
    b.add('shin' + sd, 'bone', bone, s.limb(kn, an, 0.012, 0.01, 8));
    b.add('shin' + sd, 'bone', old, s.limb(add3(kn, [sd === 'L' ? 0.008 : -0.008, -0.01, -0.006]), add3(an, [sd === 'L' ? 0.008 : -0.008, 0.01, -0.006]), 0.006, 0.006, 6));
    b.add('shin' + sd, 'bone', bone, s.ell(add3(an, [0, -0.012, 0.03]), [0.02, 0.012, 0.045], [0, 0, 0], 8));
  }
  // pelvis
  const pelvis = s.lathe([[0.03, 0.36], [0.065, 0.38], [0.075, 0.42], [0.06, 0.44]], 16);
  deform(pelvis, (p) => {
    p.z *= 0.6;
    if (Math.abs(p.x) < 0.03 && p.z > 0) p.y -= 0.02;
  });
  b.add('hips', 'bone', old, pelvis);
  // spine
  for (let i = 0; i < 8; i++) {
    const y = 0.43 + i * 0.03;
    b.add(i < 2 ? 'hips' : 'torso', 'bone', bone, s.ell([0, y, -0.035 + J.neck[2] * (i / 8)], [0.016, 0.012, 0.016], [0, 0, 0], 8));
  }
  // ribs
  for (let i = 0; i < 6; i++) {
    const y = 0.6 - i * 0.022;
    const w = 0.07 + Math.sin((i / 5) * Math.PI) * 0.01 - i * 0.004;
    const zf = 0.06 - i * 0.003;
    for (const sd of [-1, 1]) {
      b.add('torso', 'bone', bone, s.tube([[0, y + 0.005, -0.035], [sd * w * 0.8, y, -0.03], [sd * w, y - 0.012, zf * 0.3], [sd * w * 0.65, y - 0.022, zf], [sd * 0.012, y - 0.02 - i * 0.002, zf + 0.008]], (t) => 0.0055 * (1 - t * 0.3), 12, 5));
    }
  }
  b.add('torso', 'bone', old, s.box([0, 0.555, 0.07], [0.016, 0.09, 0.01], 0.004, [-0.1, 0, 0]));
  for (const sd of [-1, 1]) {
    const sh = sd > 0 ? J.shoulderL : J.shoulderR;
    b.add('torso', 'bone', bone, s.tube([[0, 0.625, 0.055], [sd * 0.05, 0.635, 0.04], sh], 0.007, 8, 5));
    b.add('torso', 'bone', old, s.ell(add3(sh, [-sd * 0.03, -0.03, -0.035]), [0.035, 0.04, 0.008], [0, sd * 0.3, 0], 8));
  }
  // arms
  for (const sd of ['L', 'R'] as const) {
    const sh = sd === 'L' ? J.shoulderL : J.shoulderR;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('arm' + sd, 'bone', bone, s.ell(sh, [0.02, 0.02, 0.02], [0, 0, 0], 8));
    b.add('arm' + sd, 'bone', bone, s.limb(sh, el, 0.011, 0.009, 8));
    b.add('fore' + sd, 'bone', bone, s.ell(el, [0.015, 0.015, 0.015], [0, 0, 0], 8));
    b.add('fore' + sd, 'bone', bone, s.limb(el, ha, 0.009, 0.008, 6));
    b.add('fore' + sd, 'bone', old, s.limb(add3(el, [0.006, 0, 0.006]), add3(ha, [0.006, 0, 0.006]), 0.006, 0.006, 5));
    b.add('item' + sd, 'bone', bone, s.ell(ha, [0.018, 0.014, 0.018], [0, 0, 0], 8));
  }
  // rag loincloth
  const rag = s.lathe([[0.07, 0.41], [0.08, 0.35], [0.085, 0.3]], 14);
  deform(rag, (p) => {
    p.z *= 0.75;
    tatter(0.04, 0.3, 0.06, 4)(p);
  });
  b.add(skirtWeights(J, 0.5), 'cloth', '#3a3530', rag);

  // skull with ember eyes and a hinged jaw
  const c = J.head;
  b.add('torso', 'bone', bone, s.limb([0, 0.64, J.neck[2] - 0.02], [0, c[1] - 0.03, c[2] - 0.02], 0.012, 0.012, 6));
  const skull = s.ell(c, [0.058, 0.062, 0.068], [0, 0, 0], 18);
  deform(skull, (p) => {
    const front = Math.max(0, p.z - c[2]) / 0.068;
    for (const sd of [-1, 1]) {
      const dx = (p.x - sd * 0.022) / 0.018;
      const dy = (p.y - (c[1] - 0.002)) / 0.016;
      const d = dx * dx + dy * dy;
      if (d < 1) p.z -= (1 - d) * 0.016 * front;
    }
    if (p.y < c[1] - 0.02) {
      p.x *= 0.85;
    }
  });
  b.add('head', 'bone', bone, skull);
  for (const sd of [-1, 1]) {
    b.add('head', 'paint', '#0e0a08', s.ell([sd * 0.022, c[1] - 0.002, c[2] + 0.05], [0.014, 0.013, 0.008], [0, 0, 0], 8));
    b.add('head', 'glow', '#ff7a2a', s.ell([sd * 0.022, c[1] - 0.002, c[2] + 0.052], [0.006, 0.006, 0.004], [0, 0, 0], 6), 2.4);
  }
  b.add('head', 'paint', '#0e0a08', s.cone([0, c[1] - 0.03, c[2] + 0.066], [0, c[1] - 0.012, c[2] + 0.064], 0.007, 3));
  b.add('head', 'bone', old, s.ell([0, c[1] - 0.05, c[2] + 0.025], [0.04, 0.016, 0.04], [0.15, 0, 0], 12));
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.008;
    b.add('head', 'bone', '#efe6cc', s.box([x, c[1] - 0.038, c[2] + 0.058 - Math.abs(x) * 0.4], [0.006, 0.01, 0.005], 0.0015));
  }

  // rusted sword
  const H = J.handR;
  const D: V3 = norm([0.05, 0.55, 0.83]);
  b.add('itemR', 'leather', '#3a2a1c', s.cyl(add3(H, [0, -0.02, -0.025]), add3(H, [0, 0.025, 0.04]), 0.008, 0.008, 6));
  b.add('itemR', 'metal', '#6a4a32', orientPlace(s.box([0, 0, 0], [0.08, 0.01, 0.012], 0.003), add3(H, [D[0] * 0.05, D[1] * 0.05, D[2] * 0.05]), D));
  blade(b, 'itemR', add3(H, [D[0] * 0.055, D[1] * 0.055, D[2] * 0.055]), D, 0.3, 0.026, '#7a5238', { jag: 0.004, kind: 'leather' });

  // cracked round shield on the left arm
  const sc = add3(J.handL, [0.012, 0.01, 0.03]);
  const crack: Array<[number, number]> = [];
  const R = 0.09;
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const a = 0.35 + (i / n) * (Math.PI * 2 - 0.7);
    crack.push([Math.cos(a) * R, Math.sin(a) * R]);
  }
  crack.push([R * 0.55, -0.01], [R * 0.75, 0.012], [R * 0.4, 0.004]);
  const sh = s.extrude(crack, 0.012, 0.003);
  b.add('itemL', 'wood', '#5a4028', xf_place(sh, sc, [0.15, 0.25, 0.4]));
  const rim: V3[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = 0.4 + (i / 18) * (Math.PI * 2 - 0.8);
    rim.push([Math.cos(a) * R, Math.sin(a) * R, 0]);
  }
  b.add('itemL', 'metal', '#5a4a40', xf_place(s.tube(rim, 0.006, 30, 5), sc, [0.15, 0.25, 0.4]));
  b.add('itemL', 'metal', '#6a5a48', xf_place(s.dome([0, 0, 0.008], [0.025, 0.025, 0.016], Math.PI / 2, [Math.PI / 2, 0, 0], 10), sc, [0.15, 0.25, 0.4]));

  b.motion = { ...b.motion, attack: 'slash', cast: 'hands', shoot: 'throw', cadence: 1.8, stride: 0.55, heavy: 0.1, twitch: 0.25, armSwing: 0.3, lean: 0.06, flare: '#ff7a2a', focus: 'handR' };
}

// ---------------------------------------------------------------- ghoul

function buildGhoul(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.33,
    hipW: 0.05,
    kneeY: 0.2,
    ankleY: 0.035,
    waistY: 0.39,
    shoulderY: 0.52,
    shoulderW: 0.1,
    neckY: 0.53,
    headY: 0.56,
    upper: 0.17,
    fore: 0.17,
    armR: [-0.55, 0.35],
    foreR: [-0.55, 0.1],
    armL: [-0.4, 0.38],
    foreL: [-0.7, 0.15],
    hunch: 0.13,
    crouch: 0.07,
    stance: 0.045,
  });
  b.height = 0.64;
  const skin = '#6e7a66';
  const pale = '#86907c';
  const claw = '#bfae86';

  for (const sd of ['L', 'R'] as const) {
    addLeg(b, J, sd, { kind: 'skin', color: skin, r0: 0.03, r1: 0.022 }, { kind: 'skin', color: skin, r0: 0.022, r1: 0.016 }, { kind: 'skin', color: pale, len: 0.07, w: 0.025, h: 0.016 });
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    for (let i = 0; i < 3; i++) b.add('shin' + sd, 'bone', claw, s.cone(add3(an, [(i - 1) * 0.012, -0.03, 0.075]), add3(an, [(i - 1) * 0.014, -0.035, 0.1]), 0.004, 4));
  }
  // gaunt hunched torso with ribs and spine ridge
  const body = s.lathe([[0.045, 0.3], [0.055, 0.36], [0.06, 0.4], [0.075, 0.46], [0.08, 0.5], [0.06, 0.53], [0.025, 0.545]], 22);
  deform(body, (p) => {
    p.z *= 0.78;
    const rib = p.y > 0.42 && p.y < 0.51 ? Math.max(0, Math.sin((p.y - 0.42) * 220)) * 0.006 : 0;
    const side = Math.abs(p.x) / 0.08;
    p.x += Math.sign(p.x) * rib * side;
    p.z += Math.max(0, p.y - 0.39) * 1.0;
  });
  b.add('torso', 'skin', skin, body);
  for (let i = 0; i < 6; i++) {
    const y = 0.4 + i * 0.024;
    b.add('torso', 'skin', pale, s.ell([0, y, -0.05 + (y - 0.39) * 1.0 - 0.005], [0.01, 0.009, 0.01], [0, 0, 0], 6));
  }
  b.add('hips', 'skin', skin, s.ell([0, 0.33, 0], [0.06, 0.04, 0.05], [0, 0, 0], 12));
  const rag = s.lathe([[0.062, 0.35], [0.07, 0.3], [0.075, 0.24]], 14);
  deform(rag, (p) => {
    p.z *= 0.8;
    tatter(0.04, 0.24, 0.05, 4)(p);
  });
  b.add(skirtWeights(J, 0.5, 0.33), 'cloth', '#3a3430', rag);

  // long arms ending in long claws
  addArm(b, J, 'R', { kind: 'skin', color: skin, r0: 0.022, r1: 0.016 }, { kind: 'skin', color: skin, r0: 0.018, r1: 0.014 }, { kind: 'skin', color: pale, r: 0.022 });
  addArm(b, J, 'L', { kind: 'skin', color: skin, r0: 0.022, r1: 0.016 }, { kind: 'skin', color: skin, r0: 0.018, r1: 0.014 }, { kind: 'skin', color: pale, r: 0.022 });
  for (const sd of ['L', 'R'] as const) {
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    const d = norm(sub(ha, el));
    for (let i = 0; i < 4; i++) {
      const sp = (i - 1.5) * 0.012;
      const base = add3(ha, [sp, -0.005, 0.006 * Math.abs(i - 1.5)]);
      const tip = add3(base, [d[0] * 0.07 + sp * 0.6, d[1] * 0.07 - 0.015, d[2] * 0.07 + 0.02]);
      b.add('item' + sd, 'bone', claw, s.tube([base, lerp3(base, tip, 0.5), tip], (t) => 0.005 * (1 - t * 0.9), 6, 5));
    }
    b.add('arm' + sd, 'skin', pale, s.ell(el, [0.02, 0.02, 0.02], [0, 0, 0], 8));
  }

  // head: elongated skull, wide maw, stringy hair
  const c = J.head;
  b.add('torso', 'skin', skin, s.limb([0, 0.51, J.neck[2] - 0.03], [0, c[1] - 0.02, c[2] - 0.01], 0.022, 0.02));
  b.add('head', 'skin', skin, s.ell(add3(c, [0, 0.01, -0.005]), [0.05, 0.058, 0.07], [-0.3, 0, 0], 16));
  b.add('head', 'skin', pale, s.ell(add3(c, [0, -0.03, 0.035]), [0.04, 0.03, 0.045], [0.25, 0, 0], 12));
  b.add('head', 'paint', '#200c0c', s.ell(add3(c, [0, -0.03, 0.07]), [0.03, 0.012, 0.01], [0, 0, 0], 10));
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.008;
    b.add('head', 'bone', '#e0d6b8', s.cone(add3(c, [x, -0.022, 0.074 - Math.abs(x) * 0.5]), add3(c, [x, -0.034, 0.075 - Math.abs(x) * 0.5]), 0.0035, 3));
  }
  for (const sd of [-1, 1]) {
    b.add('head', 'paint', '#101410', s.ell(add3(c, [sd * 0.02, 0.012, 0.055]), [0.012, 0.01, 0.008], [0, 0, 0], 8));
    b.add('head', 'glow', '#c8ff9a', s.ell(add3(c, [sd * 0.02, 0.012, 0.059]), [0.005, 0.005, 0.003], [0, 0, 0], 6), 1.8);
    b.add('head', 'skin', skin, s.cone(add3(c, [sd * 0.045, 0.01, -0.01]), add3(c, [sd * 0.085, 0.03, -0.04]), 0.012, 5));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI - Math.PI / 2;
    const top = add3(c, [Math.sin(a) * 0.035, 0.05, -0.03 + Math.cos(a) * 0.01]);
    b.add('head', 'paint', '#2a2a26', s.tube([top, add3(top, [Math.sin(a) * 0.02, -0.03, -0.04]), add3(top, [Math.sin(a) * 0.03, -0.09, -0.05])], (t) => 0.004 * (1 - t * 0.7), 6, 4));
  }

  b.motion = { ...b.motion, attack: 'claw', cast: 'hands', shoot: 'throw', cadence: 2.2, stride: 0.6, heavy: 0, twitch: 0.65, armSwing: 0.5, lean: 0.18, flare: '#c8ff9a', focus: 'handR' };
}

// ---------------------------------------------------------------- cinder hound (quadruped)

function buildHound(b: FigureBuilder) {
  const s = b.s;
  b.bone('hips', null, [0, 0.3, -0.17]);
  b.bone('torso', 'hips', [0, 0.32, 0.08]);
  b.bone('head', 'torso', [0, 0.38, 0.22]);
  b.bone('jaw', 'head', [0, 0.405, 0.33]);
  b.bone('legFL', 'torso', [0.06, 0.29, 0.14]);
  b.bone('shinFL', 'legFL', [0.064, 0.16, 0.15]);
  b.bone('legFR', 'torso', [-0.06, 0.29, 0.14]);
  b.bone('shinFR', 'legFR', [-0.064, 0.16, 0.15]);
  b.bone('legBL', 'hips', [0.062, 0.29, -0.2]);
  b.bone('shinBL', 'legBL', [0.068, 0.18, -0.14]);
  b.bone('legBR', 'hips', [-0.062, 0.29, -0.2]);
  b.bone('shinBR', 'legBR', [-0.068, 0.18, -0.14]);
  b.bone('tail1', 'hips', [0, 0.32, -0.29]);
  b.bone('tail2', 'tail1', [0, 0.3, -0.4]);
  b.bone('tail3', 'tail2', [0, 0.25, -0.5]);
  b.height = 0.5;
  const coat = '#2a2422';
  const ash = '#3a302c';
  const ember = '#ff7a2a';

  const spineW: WeightFn = (p) => {
    const t = smooth(-0.14, 0.04, p.z);
    return [
      ['hips', 1 - t],
      ['torso', t],
    ];
  };
  // body: deep chest, tucked waist, haunches
  b.add('torso', 'leather', coat, s.ell([0, 0.32, 0.08], [0.085, 0.108, 0.13], [0.1, 0, 0], 18));
  b.add(spineW, 'leather', coat, s.limb([0, 0.31, -0.17], [0, 0.32, 0.05], 0.062, 0.078, 14));
  b.add('hips', 'leather', coat, s.ell([0, 0.3, -0.18], [0.074, 0.08, 0.1], [0, 0, 0], 16));
  // neck + head
  b.add('torso', 'leather', coat, s.limb([0, 0.34, 0.14], [0, 0.39, 0.25], 0.062, 0.046, 12));
  b.add('head', 'leather', coat, s.ell([0, 0.41, 0.29], [0.058, 0.052, 0.066], [0, 0, 0], 14));
  b.add('head', 'leather', coat, s.limb([0, 0.415, 0.32], [0, 0.398, 0.44], 0.036, 0.021, 10));
  b.add('head', 'paint', '#0e0a08', s.ell([0, 0.401, 0.452], [0.014, 0.011, 0.01], [0, 0, 0], 6));
  for (const sd of [-1, 1]) {
    b.add('head', 'glow', '#ffb347', s.ell([sd * 0.026, 0.425, 0.33], [0.01, 0.006, 0.006], [0, sd * 0.5, 0], 6), 3);
    b.add('head', 'leather', coat, s.cone([sd * 0.03, 0.44, 0.27], [sd * 0.045, 0.51, 0.23], 0.017, 5));
    b.add('head', 'glow', ember, s.cone([sd * 0.034, 0.455, 0.265], [sd * 0.043, 0.5, 0.238], 0.006, 4), 1.4);
  }
  // lower jaw with fangs
  b.add('jaw', 'leather', ash, s.limb([0, 0.39, 0.32], [0, 0.383, 0.43], 0.022, 0.014, 8));
  for (const sd of [-1, 1]) {
    b.add('jaw', 'bone', '#e8dcc0', s.cone([sd * 0.011, 0.392, 0.4], [sd * 0.011, 0.408, 0.402], 0.004, 4));
    b.add('head', 'bone', '#e8dcc0', s.cone([sd * 0.015, 0.395, 0.405], [sd * 0.015, 0.378, 0.405], 0.0045, 4));
  }
  b.add('jaw', 'glow', ember, s.ell([0, 0.394, 0.36], [0.012, 0.004, 0.035], [0, 0, 0], 6), 2);
  b.socket('mouth', 'jaw', [0, 0.4, 0.4]);

  // legs
  for (const sd of [-1, 1]) {
    const L = sd > 0 ? 'L' : 'R';
    b.add('legF' + L, 'leather', coat, s.limb([sd * 0.06, 0.3, 0.13], [sd * 0.064, 0.16, 0.15], 0.04, 0.026, 10));
    b.add('shinF' + L, 'leather', coat, s.limb([sd * 0.064, 0.16, 0.15], [sd * 0.064, 0.03, 0.14], 0.024, 0.017, 8));
    b.add('shinF' + L, 'leather', ash, s.ell([sd * 0.064, 0.016, 0.16], [0.02, 0.014, 0.03], [0, 0, 0], 8));
    b.add('legB' + L, 'leather', coat, s.ell([sd * 0.063, 0.26, -0.17], [0.048, 0.072, 0.07], [0.5, 0, 0], 12));
    b.add('legB' + L, 'leather', coat, s.limb([sd * 0.065, 0.26, -0.18], [sd * 0.068, 0.18, -0.14], 0.038, 0.026, 10));
    b.add('shinB' + L, 'leather', coat, s.limb([sd * 0.068, 0.18, -0.14], [sd * 0.068, 0.09, -0.23], 0.024, 0.017, 8));
    b.add('shinB' + L, 'leather', coat, s.limb([sd * 0.068, 0.09, -0.23], [sd * 0.068, 0.025, -0.2], 0.017, 0.015, 8));
    b.add('shinB' + L, 'leather', ash, s.ell([sd * 0.068, 0.016, -0.185], [0.02, 0.014, 0.03], [0, 0, 0], 8));
    for (let k = 0; k < 3; k++) {
      b.add('shinF' + L, 'bone', '#2a2420', s.cone([sd * 0.064 + (k - 1) * 0.009, 0.012, 0.18], [sd * 0.064 + (k - 1) * 0.01, 0.006, 0.195], 0.003, 3));
    }
  }

  // ember cracks along the body
  const crack = (bone: string | WeightFn, pts: V3[], r = 0.0045) => zigzag(b, bone, ember, pts, r, 2.4);
  for (const sd of [-1, 1]) {
    crack('torso', [[sd * 0.07, 0.36, 0.16], [sd * 0.075, 0.33, 0.1], [sd * 0.07, 0.35, 0.05], [sd * 0.073, 0.31, 0.0], [sd * 0.068, 0.29, 0.04]]);
    crack('torso', [[sd * 0.06, 0.27, 0.12], [sd * 0.068, 0.29, 0.08], [sd * 0.062, 0.25, 0.05]]);
    crack('hips', [[sd * 0.065, 0.33, -0.14], [sd * 0.07, 0.3, -0.18], [sd * 0.067, 0.32, -0.22], [sd * 0.07, 0.27, -0.24]]);
    crack('legB' + (sd > 0 ? 'L' : 'R'), [[sd * 0.1, 0.28, -0.16], [sd * 0.1, 0.25, -0.18], [sd * 0.1, 0.22, -0.17]], 0.004);
    crack('legF' + (sd > 0 ? 'L' : 'R'), [[sd * 0.09, 0.27, 0.15], [sd * 0.088, 0.23, 0.14], [sd * 0.086, 0.2, 0.155]], 0.0035);
  }
  // ember mane along neck and spine
  const r = (n: number) => vnoise(n * 3.1, 0.5, 0.2);
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const p: V3 = [0, 0.42 - t * 0.04 + Math.sin(t * Math.PI) * 0.03 - (t > 0.5 ? (t - 0.5) * 0.1 : 0), 0.24 - t * 0.3];
    const bone = p[2] > 0.18 ? 'head' : p[2] > -0.04 ? 'torso' : 'hips';
    const len = 0.05 + r(i) * 0.04 - t * 0.02;
    for (const sd of [-1, 0, 1]) {
      const base = add3(p, [sd * 0.018, -0.01, 0]);
      const tip = add3(base, [sd * 0.025, len, -0.045]);
      if (sd === 0) b.add(bone, 'glow', i % 2 ? '#ff8a2a' : '#ffb347', s.cone(base, tip, 0.014, 4), 2.2);
      else b.add(bone, 'leather', '#1a1614', s.cone(base, add3(tip, [0, -len * 0.25, 0]), 0.013, 4));
    }
  }
  // long tail, ember-tipped
  const tailW: WeightFn = (p) => {
    const a = smooth(-0.3, -0.36, p.z);
    const c2 = smooth(-0.38, -0.44, p.z);
    const c3 = smooth(-0.47, -0.52, p.z);
    return [
      ['hips', 1 - a],
      ['tail1', a * (1 - c2)],
      ['tail2', c2 * (1 - c3)],
      ['tail3', c3],
    ];
  };
  const tailPts: V3[] = [[0, 0.32, -0.25], [0, 0.31, -0.35], [0, 0.29, -0.43], [0, 0.25, -0.51], [0, 0.22, -0.58]];
  b.add(tailW, 'leather', coat, s.tube(tailPts, (t) => 0.03 * (1 - t * 0.7), 18, 7));
  b.add(tailW, 'glow', ember, s.tube([[0, 0.245, -0.52], [0, 0.225, -0.57], [0, 0.205, -0.615]], (t) => 0.012 * (1 - t * 0.8), 8, 5), 2.8);
  zigzag(b, tailW, ember, [[0, 0.335, -0.3], [0.01, 0.325, -0.37], [-0.005, 0.31, -0.43], [0.008, 0.285, -0.48]], 0.0035, 2);

  b.extras = (ctx) => {
    if (!ctx.reduced) ctx.glow.value *= 0.85 + 0.15 * Math.sin(ctx.time * 3.3 + ctx.seed) + 0.05 * Math.sin(ctx.time * 11.7);
  };
  b.motion = { ...b.motion, plan: 'quad', attack: 'bite', cast: 'howl', shoot: 'howl', cadence: 2.4, stride: 0.55, heavy: 0, twitch: 0, armSwing: 0, lean: 0, flare: '#ff8a2a', focus: 'mouth', baseR: 0.36 };
}

// ---------------------------------------------------------------- cultist

function buildCultist(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.42,
    hipW: 0.05,
    kneeY: 0.23,
    ankleY: 0.045,
    waistY: 0.5,
    shoulderY: 0.65,
    shoulderW: 0.1,
    neckY: 0.68,
    headY: 0.74,
    upper: 0.14,
    fore: 0.13,
    armR: [-0.25, 0.25],
    foreR: [-0.7, 0.1],
    armL: [-0.4, 0.28],
    foreL: [-1.05, 0.3],
    hunch: 0.02,
  });
  b.height = 0.82;
  const robe = '#6e6964';
  const dark = '#4a4644';
  const ember = '#ff7a2a';
  const mask = '#ebe6dc';

  for (const sd of ['L', 'R'] as const) addLeg(b, J, sd, { kind: 'cloth', color: dark, r0: 0.04, r1: 0.032 }, { kind: 'cloth', color: dark, r0: 0.032, r1: 0.028 }, { kind: 'leather', color: '#2a2420', len: 0.055, w: 0.03, h: 0.026 });
  const body = s.lathe([[0.075, 0.66], [0.088, 0.6], [0.08, 0.52], [0.095, 0.44], [0.13, 0.2], [0.16, 0.03], [0.155, 0.025]], 28);
  deform(body, (p) => {
    folds(0.07, 8, 0.44, 0.03)(p);
    p.z *= 0.86;
    tatter(0.03, 0.03, 0.05, 11)(p);
  });
  b.add(robeWeights(J, 0.45), 'cloth', robe, body);
  // tabard of soot-black with an ember sigil
  const tab = s.lathe([[0.092, 0.62], [0.085, 0.52], [0.1, 0.42], [0.13, 0.22]], 6, -0.32, 0.64);
  deform(tab, (p) => {
    p.z = p.z * 0.88 + 0.006;
    tatter(0.02, 0.22, 0.03, 6)(p);
  });
  b.add(robeWeights(J, 0.4), 'cloth', '#2e2a2a', tab);
  const sig: Array<[V3, V3]> = [
    [[0, 0.58, 0.09], [0, 0.46, 0.098]],
    [[-0.025, 0.55, 0.088], [0.025, 0.5, 0.093]],
    [[0.025, 0.55, 0.088], [-0.025, 0.5, 0.093]],
  ];
  for (const [a, e] of sig) b.add('torso', 'glow', ember, s.cyl(a, e, 0.003, 0.003, 4), 1.8);
  b.add('hips', 'cloth', '#6a5a44', deform(s.torus([0, 0.5, 0], 0.085, 0.008, [Math.PI / 2, 0, 0], 20), (p) => (p.z *= 0.86)));
  b.add('hips', 'cloth', '#6a5a44', s.tube([[0.04, 0.495, 0.07], [0.05, 0.42, 0.09], [0.045, 0.36, 0.1]], 0.006, 8, 4));
  // sleeves
  for (const sd of ['L', 'R'] as const) {
    const sh = sd === 'L' ? J.shoulderL : J.shoulderR;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('arm' + sd, 'cloth', robe, s.limb(sh, el, 0.035, 0.034));
    b.add('fore' + sd, 'cloth', robe, deform(s.cyl(el, lerp3(el, ha, 0.85), 0.036, 0.055, 12, true), (p) => tatter(0.012, Math.min(el[1], ha[1]), 0.02, 7)(p)));
    b.add('fore' + sd, 'skin', '#b8b0a4', s.limb(el, ha, 0.018, 0.016));
    b.add('item' + sd, 'skin', '#b8b0a4', s.ell(ha, [0.021, 0.025, 0.018], [0, 0, 0], 10));
  }
  // hood + ash mask
  const c = J.head;
  b.add('torso', 'skin', '#9a948a', s.limb([0, 0.66, 0.01], [0, c[1] - 0.03, c[2] - 0.01], 0.026, 0.025));
  b.add('head', 'paint', '#0c0a0a', s.ell(c, [0.058, 0.064, 0.06], [0, 0, 0], 12));
  const maskG = s.dome([0, 0, 0], [0.05, 0.062, 0.035], Math.PI / 2, [Math.PI / 2, 0, 0], 14);
  b.add('head', 'paint', mask, xf_place(maskG, add3(c, [0, -0.004, 0.032]), [0, 0, 0]));
  for (const sd of [-1, 1]) {
    b.add('head', 'paint', '#0c0a0a', s.box(add3(c, [sd * 0.02, 0.012, 0.066]), [0.022, 0.006, 0.006], 0.002, [0, 0, sd * 0.15]));
    b.add('head', 'glow', ember, s.box(add3(c, [sd * 0.02, 0.012, 0.0675]), [0.012, 0.0025, 0.002], 0.0008, [0, 0, sd * 0.15]), 1.6);
  }
  b.add('head', 'paint', '#5a5550', s.box(add3(c, [0, -0.035, 0.062]), [0.002, 0.02, 0.004], 0.001));
  b.add('head', 'paint', '#5a5550', s.box(add3(c, [0.012, 0.03, 0.06]), [0.002, 0.03, 0.004], 0.001, [0, 0, 0.4]));
  const hood = new THREE.SphereGeometry(1, s.n(18, 8), s.n(12, 5), Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.78);
  deform(hood, (p) => {
    const back = Math.max(0, -p.z);
    p.z -= back * Math.max(0, p.y) * 0.35;
    p.y += Math.max(0, p.y) * 0.18;
    p.multiply(new THREE.Vector3(0.082, 0.085, 0.088));
    p.add(new THREE.Vector3(c[0], c[1] + 0.008, c[2] - 0.006));
  });
  b.add('head', 'cloth', robe, hood);
  b.add('torso', 'cloth', robe, deform(s.lathe([[0.05, 0.69], [0.1, 0.66], [0.125, 0.6], [0.13, 0.57]], 20), (p) => {
    p.z *= 0.88;
    tatter(0.02, 0.57, 0.03, 7)(p);
  }));

  // staff with a small brazier
  const H = J.handR;
  const base: V3 = [H[0], 0.015, H[2] + 0.02];
  const top: V3 = [H[0] - 0.004, 0.92, H[2] - 0.005];
  b.add('itemR', 'wood', '#3a2a20', s.tube([base, lerp3(base, top, 0.5), add3(top, [0, 0, 0])], 0.0105, 14, 6));
  b.add('itemR', 'metal', '#3a3438', s.cyl(add3(top, [0, -0.015, 0]), add3(top, [0, 0.01, 0]), 0.016, 0.014, 8));
  const bowl = s.lathe([[0, 0], [0.02, 0.004], [0.036, 0.03], [0.04, 0.05], [0.036, 0.052]], 12);
  b.add('itemR', 'metal', '#3a3438', xf_place(bowl, add3(top, [0, 0.008, 0]), [0, 0, 0]));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.add('itemR', 'metal', '#3a3438', s.cone(add3(top, [Math.cos(a) * 0.038, 0.055, Math.sin(a) * 0.038]), add3(top, [Math.cos(a) * 0.046, 0.085, Math.sin(a) * 0.046]), 0.005, 4));
  }
  b.add('itemR', 'glow', '#ff5a1a', s.ell(add3(top, [0, 0.05, 0]), [0.03, 0.01, 0.03], [0, 0, 0], 10), 2.5);
  const flameAt = add3(top, [0, 0.055, 0]);
  const flame = b.attach('flame', 'itemR', flameAt);
  flame.add('glow', '#ff7a2a', s.cone([0, 0, 0], [0, 0.07, 0], 0.024, 7), 3);
  flame.add('glow', '#ffd08a', s.cone([0, 0, 0], [0, 0.045, 0], 0.012, 6), 5);
  b.socket('brazier', 'itemR', add3(flameAt, [0, 0.04, 0]));

  b.extras = (ctx) => {
    const f = ctx.attach.flame;
    if (ctx.reduced) {
      f.scale.set(1, 1, 1);
      return;
    }
    const k = 1 + Math.sin(ctx.time * 17 + ctx.seed) * 0.12 + Math.sin(ctx.time * 7.3) * 0.08;
    const cast = ctx.anim === 'cast' ? Math.sin(ctx.t * Math.PI) : 0;
    f.scale.set(1 + cast * 0.5, k * (1 + cast * 1.2), 1 + cast * 0.5);
    f.rotation.y = ctx.time * 2;
  };
  b.motion = { ...b.motion, attack: 'thrust', cast: 'brazier', shoot: 'throw', cadence: 1.5, stride: 0.45, heavy: 0.1, twitch: 0.1, armSwing: 0.15, lean: 0.06, flare: '#ff7a2a', focus: 'brazier' };
}

// ---------------------------------------------------------------- revenant

function plateLimb(b: FigureBuilder, bone: string, a: V3, e: V3, r0: number, r1: number, color: string, plates = 2) {
  const s = b.s;
  for (let i = 0; i < plates; i++) {
    const p0 = lerp3(a, e, i / plates);
    const p1 = lerp3(a, e, (i + 1) / plates + 0.06);
    const rr0 = r0 + (r1 - r0) * (i / plates);
    const rr1 = r0 + (r1 - r0) * ((i + 1) / plates);
    b.add(bone, 'metal', color, s.cyl(p0, p1, rr0 * 1.08, rr1, 12));
  }
}

function buildRevenant(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.47,
    hipW: 0.068,
    kneeY: 0.265,
    ankleY: 0.05,
    waistY: 0.55,
    shoulderY: 0.76,
    shoulderW: 0.15,
    neckY: 0.785,
    headY: 0.85,
    upper: 0.17,
    fore: 0.16,
    armR: [-0.55, 0.12],
    foreR: [-1.0, -0.55],
    armL: [-0.55, 0.12],
    foreL: [-1.0, -0.55],
    stance: 0.03,
    cape: { top: 0.77, z: -0.1 },
  });
  b.height = 0.97;
  const iron = '#3c3c44';
  const edge = '#5a5a64';
  const brass = '#6a5a40';
  const void_ = '#060608';
  const soul = '#bfe0ff';

  for (const sd of ['L', 'R'] as const) {
    const hp = sd === 'L' ? J.hipL : J.hipR;
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    b.add('leg' + sd, 'paint', void_, s.limb(hp, kn, 0.035, 0.03, 8));
    plateLimb(b, 'leg' + sd, add3(hp, [0, -0.04, 0]), kn, 0.06, 0.048, iron, 2);
    b.add('leg' + sd, 'metal', edge, s.dome(add3(kn, [0, 0, 0.03]), [0.046, 0.046, 0.034], Math.PI / 2, [Math.PI / 2, 0, 0], 12));
    b.add('leg' + sd, 'metal', iron, s.cone(add3(kn, [0, 0, 0.055]), add3(kn, [0, 0.0, 0.085]), 0.016, 5));
    b.add('shin' + sd, 'paint', void_, s.limb(kn, an, 0.028, 0.024, 8));
    plateLimb(b, 'shin' + sd, add3(kn, [0, -0.025, 0]), add3(an, [0, 0.02, 0]), 0.05, 0.042, iron, 2);
    b.add('shin' + sd, 'metal', iron, s.box([an[0], 0.03, an[2] + 0.03], [0.07, 0.05, 0.12], 0.02));
    b.add('shin' + sd, 'metal', edge, s.box([an[0], 0.024, an[2] + 0.085], [0.064, 0.036, 0.03], 0.012));
  }
  // fauld (stacked lames) + cuirass
  for (let i = 0; i < 4; i++) {
    const y = 0.53 - i * 0.032;
    const r = 0.12 + i * 0.008;
    b.add(skirtWeights(J, 0.35 * (i / 3), 0.54), 'metal', i % 2 ? edge : iron, deform(s.cyl([0, y - 0.04, 0], [0, y, 0], r + 0.006, r, 22, true), (p) => (p.z = p.z * 0.85)));
  }
  const cuirass = s.lathe([[0.11, 0.52], [0.115, 0.56], [0.14, 0.64], [0.152, 0.7], [0.14, 0.75], [0.09, 0.78], [0.05, 0.785]], 24);
  deform(cuirass, (p) => {
    p.z *= 0.82;
    if (p.z > 0) p.z += Math.max(0, 0.03 - Math.abs(p.x) * 0.4) * smooth(0.52, 0.66, p.y);
  });
  b.add('torso', 'metal', iron, cuirass);
  b.add('torso', 'metal', brass, deform(s.torus([0, 0.565, 0], 0.116, 0.006, [Math.PI / 2, 0, 0], 22), (p) => (p.z *= 0.82)));
  b.add('torso', 'metal', edge, s.cyl([0, 0.56, 0.11], [0, 0.73, 0.125], 0.004, 0.004, 4));
  // gaps that reveal the hollow inside, with a faint cold glow
  b.add('torso', 'paint', void_, s.cyl([0, 0.77, 0], [0, 0.815, 0], 0.055, 0.05, 16));
  b.add('torso', 'glow', soul, s.ell([0, 0.79, 0.0], [0.035, 0.01, 0.035], [0, 0, 0], 10), 0.8);

  // pauldrons + arms + gauntlets
  pauldron(b, 'armL', add3(J.shoulderL, [0.01, 0.02, 0]), 1, 0.08, iron, 3, brass);
  pauldron(b, 'armR', add3(J.shoulderR, [-0.01, 0.02, 0]), -1, 0.08, iron, 3, brass);
  for (const sd of ['L', 'R'] as const) {
    const sh = sd === 'L' ? J.shoulderL : J.shoulderR;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('arm' + sd, 'paint', void_, s.limb(sh, el, 0.03, 0.026, 8));
    plateLimb(b, 'arm' + sd, add3(sh, [0, -0.04, 0]), el, 0.042, 0.038, iron, 2);
    b.add('fore' + sd, 'metal', edge, s.ell(el, [0.036, 0.036, 0.036], [0, 0, 0], 10));
    b.add('fore' + sd, 'metal', iron, s.cyl(el, lerp3(el, ha, 0.75), 0.036, 0.046, 12));
    b.add('item' + sd, 'metal', iron, s.box(ha, [0.045, 0.05, 0.05], 0.014));
  }

  // tattered cape
  const cape = s.lathe([[0.1, 0.79], [0.15, 0.75], [0.17, 0.6], [0.21, 0.08]], 26, Math.PI * 0.5, Math.PI);
  deform(cape, (p) => {
    folds(0.08, 7, 0.6, 0.08)(p);
    p.z = p.z * 0.85 - 0.02;
    tatter(0.12, 0.08, 0.16, 6)(p);
  });
  b.add(capeWeights(J), 'cloth', '#2a2626', cape);

  // great helm with a glowing eye slit
  const c = J.head;
  const helm = s.lathe([[0, -0.07], [0.055, -0.065], [0.062, -0.02], [0.062, 0.03], [0.055, 0.06], [0.03, 0.075], [0, 0.078]], 20);
  deform(helm, (p) => {
    p.z *= 1.08;
    if (p.z > 0 && p.y < 0) p.z += (-p.y) * 0.25 * (1 - Math.abs(p.x) / 0.06);
  });
  b.add('head', 'metal', iron, xf_place(helm, c, [0, 0, 0]));
  b.add('head', 'metal', brass, xf_place(s.cyl([0, -0.06, 0.068], [0, 0.074, 0.06], 0.006, 0.006, 4), c, [0, 0, 0]));
  b.add('head', 'paint', void_, xf_place(s.box([0, 0, 0], [0.09, 0.014, 0.02], 0.005), add3(c, [0, 0.012, 0.062]), [0, 0, 0]));
  b.add('head', 'glow', soul, xf_place(s.box([0, 0, 0], [0.07, 0.005, 0.006], 0.002), add3(c, [0, 0.012, 0.069]), [0, 0, 0]), 3.2);
  for (let i = 0; i < 4; i++) b.add('head', 'paint', void_, s.ell(add3(c, [0.03, -0.035 + i * 0.012, 0.064]), [0.004, 0.003, 0.003], [0, 0, 0], 4));

  // two-handed greatsword held in guard
  const H = lerp3(J.handL, J.handR, 0.5);
  const D: V3 = norm([0, 0.8, 0.6]);
  b.add('itemR', 'leather', '#1e1a18', s.cyl(add3(H, [-D[0] * 0.07, -D[1] * 0.07, -D[2] * 0.07]), add3(H, [D[0] * 0.06, D[1] * 0.06, D[2] * 0.06]), 0.011, 0.011, 8));
  b.add('itemR', 'metal', brass, s.ell(add3(H, [-D[0] * 0.08, -D[1] * 0.08, -D[2] * 0.08]), [0.016, 0.016, 0.016], [0, 0, 0], 8));
  b.add('itemR', 'metal', iron, orientPlace(s.box([0, 0, 0], [0.16, 0.016, 0.022], 0.006), add3(H, [D[0] * 0.065, D[1] * 0.065, D[2] * 0.065]), D));
  blade(b, 'itemR', add3(H, [D[0] * 0.07, D[1] * 0.07, D[2] * 0.07]), D, 0.5, 0.04, '#8a8e96', { thick: 0.008 });
  b.add('itemR', 'metal', '#5a5e66', orientPlace(s.box([0, 0.18, 0], [0.008, 0.34, 0.012], 0.002), add3(H, [D[0] * 0.07, D[1] * 0.07, D[2] * 0.07]), D));

  b.motion = { ...b.motion, attack: 'great', twoHanded: true, cast: 'hands', shoot: 'throw', cadence: 1.4, stride: 0.45, heavy: 0.5, twitch: 0, armSwing: 0.08, lean: 0.05, flare: '#bfe0ff', focus: 'handR', baseR: 0.4 };
}

// ---------------------------------------------------------------- sentinel (stone golem)

function buildSentinel(b: FigureBuilder) {
  const J = human(b, {
    hipY: 0.42,
    hipW: 0.1,
    kneeY: 0.23,
    ankleY: 0.05,
    waistY: 0.5,
    shoulderY: 0.8,
    shoulderW: 0.23,
    neckY: 0.82,
    headY: 0.86,
    upper: 0.2,
    fore: 0.21,
    armR: [-0.12, 0.32],
    foreR: [-0.45, 0.08],
    armL: [-0.12, 0.32],
    foreL: [-0.45, 0.08],
    hunch: 0.07,
    stance: 0.04,
  });
  b.height = 1.08;
  const stone = '#8a857c';
  const dark = '#6a655e';
  const rune = '#7fb8ff';
  const moss = '#4a5a30';

  // stubby column legs
  for (const sd of ['L', 'R'] as const) {
    const hp = sd === 'L' ? J.hipL : J.hipR;
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    b.add('leg' + sd, 'stone', stone, boulder(b, lerp3(hp, kn, 0.5), [0.13, 0.2, 0.13], 0.25, [0, 0.3, 0], hp[0] * 10));
    b.add('shin' + sd, 'stone', dark, boulder(b, lerp3(kn, an, 0.45), [0.14, 0.2, 0.15], 0.25, [0, -0.2, 0], kn[0] * 13));
    b.add('shin' + sd, 'stone', stone, boulder(b, [an[0], 0.04, an[2] + 0.03], [0.16, 0.08, 0.2], 0.2, [0, 0, 0], an[0] * 7));
  }
  // pelvis and torso blocks
  b.add('hips', 'stone', dark, boulder(b, [0, 0.45, 0], [0.3, 0.13, 0.2], 0.25, [0, 0, 0], 3));
  b.add('torso', 'stone', stone, boulder(b, [0, 0.56, 0.03], [0.26, 0.14, 0.2], 0.25, [0.1, 0, 0], 5));
  b.add('torso', 'stone', stone, boulder(b, [0, 0.71, 0.06], [0.4, 0.2, 0.26], 0.22, [0.15, 0, 0], 8));
  // shoulder boulders with moss
  for (const sd of [-1, 1]) {
    const sh = sd > 0 ? J.shoulderL : J.shoulderR;
    const bone = sd > 0 ? 'armL' : 'armR';
    b.add(bone, 'stone', stone, boulder(b, add3(sh, [sd * 0.02, 0.03, 0]), [0.16, 0.14, 0.16], 0.3, [0, 0, sd * 0.3], sd * 11));
    b.add(bone, 'paint', moss, b.s.dome(add3(sh, [sd * 0.02, 0.085, 0]), [0.06, 0.025, 0.06], Math.PI / 2, [0, 0, 0], 10));
  }
  // arms: gorilla-like, huge fists
  for (const sd of ['L', 'R'] as const) {
    const sh = sd === 'L' ? J.shoulderL : J.shoulderR;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('arm' + sd, 'stone', dark, boulder(b, lerp3(sh, el, 0.55), [0.1, 0.17, 0.1], 0.25, [0, 0, 0], sh[0] * 5));
    b.add('fore' + sd, 'stone', stone, boulder(b, lerp3(el, ha, 0.45), [0.13, 0.2, 0.13], 0.25, [0, 0, 0], el[0] * 9));
    b.add('item' + sd, 'stone', stone, boulder(b, add3(ha, [0, -0.02, 0.01]), [0.15, 0.13, 0.15], 0.2, [0, 0, 0], ha[0] * 4));
    for (let k = 0; k < 3; k++) b.add('item' + sd, 'stone', dark, boulder(b, add3(ha, [(k - 1) * 0.04, -0.08, 0.06]), [0.035, 0.04, 0.04], 0.2, [0, 0, 0], k));
  }
  // head sunk between the shoulders
  const c = J.head;
  b.add('head', 'stone', dark, boulder(b, c, [0.13, 0.11, 0.13], 0.2, [0.1, 0, 0], 21));
  b.add('head', 'glow', rune, b.s.box(add3(c, [0, 0.005, 0.068]), [0.08, 0.012, 0.01], 0.004), 3.2);
  b.add('head', 'stone', stone, boulder(b, add3(c, [0, 0.04, 0.03]), [0.14, 0.035, 0.1], 0.2, [0.2, 0, 0], 22));

  // glowing rune lines
  const line = (bone: string, pts: V3[]) => zigzag(b, bone, rune, pts, 0.0055, 2.6);
  line('torso', [[0, 0.8, 0.19], [0, 0.73, 0.2], [0.04, 0.69, 0.195], [0, 0.64, 0.185], [0, 0.58, 0.13]]);
  line('torso', [[-0.12, 0.76, 0.17], [-0.06, 0.72, 0.195], [-0.1, 0.67, 0.18]]);
  line('torso', [[0.12, 0.76, 0.17], [0.06, 0.72, 0.195], [0.1, 0.67, 0.18]]);
  for (const sd of ['L', 'R'] as const) {
    const sg = sd === 'L' ? 1 : -1;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    const a = lerp3(el, ha, 0.15);
    const e = lerp3(el, ha, 0.8);
    line('fore' + sd, [add3(a, [sg * 0.066, 0, 0.02]), add3(lerp3(a, e, 0.5), [sg * 0.07, 0, 0.0]), add3(e, [sg * 0.066, 0, 0.02])]);
    line('item' + sd, [add3(ha, [-0.05, 0.02, 0.08]), add3(ha, [0, -0.01, 0.083]), add3(ha, [0.05, 0.02, 0.08])]);
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    line('shin' + sd, [add3(kn, [0, -0.02, 0.075]), add3(kn, [0.02, -0.08, 0.08]), add3(kn, [0, -0.14, 0.075])]);
  }
  b.extras = (ctx) => {
    if (!ctx.reduced) ctx.glow.value *= 0.8 + 0.2 * Math.sin(ctx.time * 1.3 + ctx.seed);
  };
  b.motion = { ...b.motion, attack: 'slam', cast: 'hands', shoot: 'throw', cadence: 1.0, stride: 0.33, heavy: 1, twitch: 0, armSwing: 0.18, lean: 0.03, flare: '#7fb8ff', focus: 'handR', baseR: 0.44 };
}

// ---------------------------------------------------------------- the Hollow King

function buildHollowKing(b: FigureBuilder) {
  const s = b.s;
  const J: HumanJoints = human(b, {
    hipY: 0.56,
    hipW: 0.072,
    kneeY: 0.31,
    ankleY: 0.055,
    waistY: 0.65,
    shoulderY: 0.9,
    shoulderW: 0.165,
    neckY: 0.93,
    headY: 1.0,
    upper: 0.2,
    fore: 0.19,
    armR: [-0.3, 0.32],
    foreR: [-0.75, 0.05],
    armL: [-0.1, 0.38],
    foreL: [-0.6, 0.25],
    stance: 0.035,
    cape: { top: 0.92, z: -0.11 },
  });
  b.height = 1.17;
  const iron = '#2c2a30';
  const gold = '#a8823a';
  const ember = '#ff7a2a';
  const ash = '#3a3430';
  const void_ = '#040303';

  for (const sd of ['L', 'R'] as const) {
    const hp = sd === 'L' ? J.hipL : J.hipR;
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    b.add('leg' + sd, 'paint', void_, s.limb(hp, kn, 0.04, 0.034, 8));
    plateLimb(b, 'leg' + sd, add3(hp, [0, -0.05, 0]), kn, 0.064, 0.05, iron, 2);
    b.add('leg' + sd, 'metal', gold, s.dome(add3(kn, [0, 0, 0.03]), [0.048, 0.048, 0.034], Math.PI / 2, [Math.PI / 2, 0, 0], 12));
    b.add('shin' + sd, 'paint', void_, s.limb(kn, an, 0.03, 0.026, 8));
    plateLimb(b, 'shin' + sd, add3(kn, [0, -0.03, 0]), add3(an, [0, 0.02, 0]), 0.054, 0.044, iron, 3);
    zigzag(b, 'shin' + sd, ember, [add3(kn, [0, -0.04, 0.055]), add3(lerp3(kn, an, 0.4), [0.01, 0, 0.055]), add3(lerp3(kn, an, 0.7), [-0.008, 0, 0.05])], 0.004, 2.2);
    b.add('shin' + sd, 'metal', iron, s.box([an[0], 0.032, an[2] + 0.035], [0.074, 0.055, 0.13], 0.02));
    b.add('shin' + sd, 'metal', gold, s.cone([an[0], 0.03, an[2] + 0.1], [an[0], 0.03, an[2] + 0.13], 0.02, 5));
  }
  // long tasset skirt of plates
  const skirt = s.lathe([[0.125, 0.64], [0.14, 0.56], [0.16, 0.42], [0.17, 0.36]], 24);
  deform(skirt, (p) => {
    p.z *= 0.85;
    const phi = Math.atan2(p.x, p.z);
    const lame = Math.abs(Math.sin(phi * 4)) < 0.18 ? 0.04 : 0;
    p.y += lame * clamp01((0.42 - p.y) / 0.06);
  });
  b.add(skirtWeights(J, 0.45, 0.62), 'metal', iron, skirt);
  b.add(skirtWeights(J, 0.45, 0.62), 'metal', gold, deform(s.torus([0, 0.362, 0], 0.17, 0.005, [Math.PI / 2, 0, 0], 28), (p) => (p.z *= 0.85)));
  // cuirass with an ember heart showing through a crack
  const cuirass = s.lathe([[0.12, 0.62], [0.125, 0.66], [0.15, 0.76], [0.162, 0.83], [0.15, 0.88], [0.1, 0.915], [0.05, 0.925]], 26);
  deform(cuirass, (p) => {
    p.z *= 0.82;
    if (p.z > 0) p.z += Math.max(0, 0.035 - Math.abs(p.x) * 0.4) * smooth(0.62, 0.78, p.y);
  });
  b.add('torso', 'metal', iron, cuirass);
  b.add('torso', 'metal', gold, deform(s.torus([0, 0.665, 0], 0.127, 0.007, [Math.PI / 2, 0, 0], 24), (p) => (p.z *= 0.82)));
  b.add('torso', 'metal', gold, deform(s.torus([0, 0.9, 0], 0.13, 0.006, [Math.PI / 2, 0, 0], 24), (p) => (p.z *= 0.82)));
  zigzag(b, 'torso', ember, [[0.0, 0.86, 0.15], [0.02, 0.82, 0.165], [-0.01, 0.78, 0.168], [0.015, 0.74, 0.16], [0.0, 0.7, 0.145]], 0.006, 3.2);
  zigzag(b, 'torso', ember, [[0.02, 0.82, 0.165], [0.06, 0.8, 0.15], [0.09, 0.82, 0.13]], 0.0045, 2.6);
  zigzag(b, 'torso', ember, [[-0.01, 0.78, 0.168], [-0.05, 0.76, 0.155], [-0.085, 0.74, 0.13]], 0.0045, 2.6);
  b.add('torso', 'glow', '#ffb347', s.ell([0.005, 0.79, 0.15], [0.02, 0.03, 0.012], [0, 0, 0], 8), 3.5);
  b.add('torso', 'paint', void_, s.cyl([0, 0.91, 0], [0, 0.95, 0], 0.06, 0.055, 16));

  // spiked pauldrons, arms, gauntlets
  for (const sd of [-1, 1]) {
    const sh = sd > 0 ? J.shoulderL : J.shoulderR;
    const bone = sd > 0 ? 'armL' : 'armR';
    pauldron(b, bone, add3(sh, [sd * 0.012, 0.028, 0]), sd, 0.092, iron, 3, gold);
    for (let i = 0; i < 3; i++) {
      const a = add3(sh, [sd * (0.025 + i * 0.022), 0.085 - i * 0.022, -0.02 + i * 0.015]);
      b.add(bone, 'metal', ash, s.cone(a, add3(a, [sd * 0.03, 0.08 - i * 0.015, -0.02]), 0.014, 5));
      b.add(bone, 'glow', ember, s.cone(add3(a, [sd * 0.022, 0.06 - i * 0.012, -0.015]), add3(a, [sd * 0.03, 0.08 - i * 0.015, -0.02]), 0.0055, 4), 2.6);
    }
  }
  for (const sd of ['L', 'R'] as const) {
    const sh = sd === 'L' ? J.shoulderL : J.shoulderR;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('arm' + sd, 'paint', void_, s.limb(sh, el, 0.034, 0.03, 8));
    plateLimb(b, 'arm' + sd, add3(sh, [0, -0.05, 0]), el, 0.045, 0.04, iron, 2);
    b.add('fore' + sd, 'metal', gold, s.ell(el, [0.04, 0.04, 0.04], [0, 0, 0], 10));
    b.add('fore' + sd, 'metal', iron, s.cyl(el, lerp3(el, ha, 0.78), 0.04, 0.055, 12));
    b.add('fore' + sd, 'metal', gold, s.torus(lerp3(el, ha, 0.78), 0.055, 0.005, dirRot(el, ha), 14));
    b.add('item' + sd, 'metal', iron, s.box(ha, [0.05, 0.056, 0.056], 0.016));
    zigzag(b, 'fore' + sd, ember, [lerp3(el, ha, 0.2), add3(lerp3(el, ha, 0.45), [0.01, 0, 0.045]), add3(lerp3(el, ha, 0.7), [-0.01, 0, 0.05])], 0.0035, 2);
  }

  // long tattered cape
  const cape = s.lathe([[0.11, 0.93], [0.165, 0.88], [0.18, 0.7], [0.24, 0.06]], 28, Math.PI * 0.42, Math.PI * 1.16);
  deform(cape, (p) => {
    folds(0.09, 7, 0.7, 0.06)(p);
    p.z = p.z * 0.85 - 0.02;
    tatter(0.14, 0.06, 0.18, 7)(p);
  });
  b.add(capeWeights(J), 'cloth', '#2a1416', cape);
  b.add('torso', 'cloth', '#3a1c1e', deform(s.torus([0, 0.915, -0.01], 0.13, 0.022, [Math.PI / 2, 0, 0], 22, Math.PI), (p) => {
    p.z *= 0.85;
  }));
  b.add('torso', 'metal', gold, s.ell([0.11, 0.89, 0.07], [0.02, 0.02, 0.01], [0, 0.6, 0], 10));
  b.add('torso', 'metal', gold, s.ell([-0.11, 0.89, 0.07], [0.02, 0.02, 0.01], [0, -0.6, 0], 10));

  // the empty helm: an open shell, a void inside, two eyes, a crown of ember spikes
  const c = J.head;
  const shell = new THREE.SphereGeometry(1, s.n(20, 10), s.n(14, 6), Math.PI / 2 + 0.6, Math.PI * 2 - 1.2, 0, Math.PI * 0.82);
  deform(shell, (p) => {
    p.multiply(new THREE.Vector3(0.068, 0.082, 0.074));
    if (p.y < 0) p.z += (-p.y) * 0.25;
    p.add(new THREE.Vector3(c[0], c[1], c[2]));
  });
  b.add('head', 'metal', iron, shell);
  b.add('head', 'paint', void_, s.ell(add3(c, [0, -0.005, -0.004]), [0.06, 0.07, 0.062], [0, 0, 0], 12));
  for (const sd of [-1, 1]) {
    b.add('head', 'glow', ember, s.ell(add3(c, [sd * 0.022, 0.006, 0.04]), [0.011, 0.006, 0.004], [0, 0, sd * -0.25], 8), 4.5);
    b.add('head', 'metal', gold, s.box(add3(c, [sd * 0.05, -0.03, 0.05]), [0.012, 0.07, 0.012], 0.004, [0.2, 0, sd * 0.1]));
  }
  b.add('head', 'metal', gold, s.torus(add3(c, [0, 0.045, 0]), 0.07, 0.008, [Math.PI / 2, 0, 0], 24));
  const spikes = 9;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const h = 0.06 + (i % 2 ? 0.0 : 0.035) + (i === 0 ? 0.03 : 0);
    const base: V3 = add3(c, [Math.sin(a) * 0.066, 0.05, Math.cos(a) * 0.066]);
    const tip: V3 = add3(base, [Math.sin(a) * 0.02, h, Math.cos(a) * 0.02]);
    const k = s.tube([base, lerp3(base, tip, 0.5), tip], (t) => 0.012 * (1 - t * 0.85), 6, 5);
    deform(k, (p) => {
      p.x += (vnoise(p.y * 90, i, 0) - 0.5) * 0.006;
    });
    b.add('head', 'stone', ash, k);
    b.add('head', 'glow', i % 2 ? '#ff7a2a' : '#ffb347', s.cone(lerp3(base, tip, 0.72), add3(tip, [0, 0.008, 0]), 0.006, 4), 3.4);
  }
  b.socket('eyes', 'head', add3(c, [0, 0.006, 0.05]));

  // jagged black greatsword held upright
  const H = J.handR;
  const D: V3 = norm([-0.22, 0.88, 0.42]);
  const at = (k: number): V3 => [H[0] + D[0] * k, H[1] + D[1] * k, H[2] + D[2] * k];
  b.add('itemR', 'leather', '#1a1214', s.cyl(at(-0.09), at(0.05), 0.012, 0.012, 8));
  b.add('itemR', 'metal', gold, s.ell(at(-0.1), [0.02, 0.02, 0.02], [0, 0, 0], 8));
  b.add('itemR', 'metal', iron, orientPlace(s.extrude([[-0.09, 0], [-0.07, 0.02], [0, 0.012], [0.07, 0.02], [0.09, 0], [0.06, -0.012], [-0.06, -0.012]], 0.02, 0.004), at(0.06), D));
  blade(b, 'itemR', at(0.065), D, 0.62, 0.058, '#1e1c22', { jag: 0.012, thick: 0.01, tip: 0.84 });
  const e0 = at(0.08);
  const e1 = at(0.6);
  const side = norm(sub([1, 0, 0] as V3, [D[0] * D[0], D[0] * D[1], D[0] * D[2]]));
  b.add('itemR', 'glow', ember, s.cyl(add3(e0, [side[0] * 0.003, 0, 0.0]), add3(e1, [side[0] * 0.003, 0, 0]), 0.0045, 0.002, 4), 3);
  b.socket('blade', 'itemR', at(0.68));

  b.extras = (ctx) => {
    if (!ctx.reduced) ctx.glow.value *= 0.88 + 0.12 * Math.sin(ctx.time * 2.7 + ctx.seed) * Math.sin(ctx.time * 1.1);
  };
  b.motion = { ...b.motion, attack: 'sweep', cast: 'blade', shoot: 'throw', cadence: 1.3, stride: 0.45, heavy: 0.4, twitch: 0, armSwing: 0.15, lean: 0.05, flare: '#ff7a2a', focus: 'blade', baseR: 0.42 };
}

// ---------------------------------------------------------------- factory

const BUILDERS: Record<MonsterType, (b: FigureBuilder) => void> = {
  goblin: buildGoblin,
  orc: buildOrc,
  skeleton: buildSkeleton,
  ghoul: buildGhoul,
  hound: buildHound,
  cultist: buildCultist,
  revenant: buildRevenant,
  sentinel: buildSentinel,
  hollow_king: buildHollowKing,
};

/** Per-figure tint variety for living monsters (skin and cloth), seeded. */
const VARIES: Partial<Record<MonsterType, Kind[]>> = {
  goblin: ['skin', 'cloth'],
  orc: ['skin', 'cloth'],
  ghoul: ['skin'],
  cultist: ['cloth'],
  skeleton: ['bone'],
};

export function createMonsterRig(type: MonsterType, opts: RigOptions): Rig {
  const tpl = getTemplate(`monster:${type}`, opts.quality, BUILDERS[type]);
  const kinds = VARIES[type] ?? [];
  return makeRig(tpl, opts, { kind: opts.boss ? 'boss' : 'monster' }, (kind, r) => {
    if (!kinds.includes(kind)) return null;
    const l = 0.92 + r() * 0.12;
    return new THREE.Color().setRGB(l + (r() - 0.5) * 0.06, l + (r() - 0.5) * 0.06, l + (r() - 0.5) * 0.06);
  });
}
