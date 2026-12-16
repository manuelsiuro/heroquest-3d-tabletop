// The four heroes and the companion, Odo Wren. Each is authored once per quality
// level in figure space (feet on y = 0, facing +Z) and baked into a few skinned
// meshes by the rig kit.

import * as THREE from 'three';
import type { HeroClass } from '../../engine/types';
import type { Rig, RigOptions } from '../types';
import {
  type FigureBuilder,
  type HumanJoints,
  type V3,
  type WeightFn,
  addArm,
  addLeg,
  add3,
  capeWeights,
  clamp01,
  deform,
  getTemplate,
  human,
  lerp3,
  makeRig,
  robeWeights,
  skirtWeights,
  smooth,
  vnoise,
  norm,
  sub,
  rotX,
  xf_z,
  xf_place,
  orientPlace,
  orientBox,
  dirRot,
} from './rigkit';

export const HERO_COLORS: Record<HeroClass, string> = {
  sellsword: '#c0392b',
  runesmith: '#d4a017',
  ranger: '#2e8b57',
  arcanist: '#3b6fd8',
};

export function heroColor(cls: HeroClass): string {
  return HERO_COLORS[cls];
}

// ---------------------------------------------------------------- shared head

interface FaceLook {
  skin: string;
  r: number;
  brow?: string;
  nose?: number;
  ears?: boolean;
  jaw?: number;
  eyes?: string;
}

function face(b: FigureBuilder, J: HumanJoints, o: FaceLook) {
  const s = b.s;
  const c = J.head;
  const r = o.r;
  b.add('torso', 'skin', o.skin, s.limb([c[0], J.neck[1] - 0.03, J.neck[2] - 0.005], [c[0], c[1] - r * 0.4, c[2] - r * 0.1], r * 0.42, r * 0.4, 8));
  b.add('head', 'skin', o.skin, s.ell(c, [r * 0.9, r, r * 0.95], [0, 0, 0], 16));
  const jw = o.jaw ?? 1;
  b.add('head', 'skin', o.skin, s.ell([c[0], c[1] - r * 0.42, c[2] + r * 0.22], [r * 0.6 * jw, r * 0.45, r * 0.62], [0.2, 0, 0], 12));
  b.add('head', 'skin', o.skin, s.ell([c[0], c[1] - r * 0.08, c[2] + r * 0.93], [r * 0.13, r * 0.2 * (o.nose ?? 1), r * 0.17 * (o.nose ?? 1)], [-0.25, 0, 0], 8));
  if (o.ears !== false) {
    for (const sd of [-1, 1]) b.add('head', 'skin', o.skin, s.ell([sd * r * 0.88, c[1] - r * 0.05, c[2] - r * 0.05], [r * 0.12, r * 0.24, r * 0.16], [0, 0, 0], 8));
  }
  const eye = o.eyes ?? '#16110d';
  for (const sd of [-1, 1]) {
    b.add('head', 'paint', eye, s.ell([sd * r * 0.34, c[1] + r * 0.07, c[2] + r * 0.82], [r * 0.12, r * 0.1, r * 0.08], [0, 0, 0], 8));
    if (o.brow) b.add('head', 'paint', o.brow, s.box([sd * r * 0.36, c[1] + r * 0.27, c[2] + r * 0.83], [r * 0.38, r * 0.09, r * 0.12], 0.004, [0.1, 0, sd * -0.18]));
  }
}

const hemWave = (amp: number, freq: number, bottom: number, band: number) => (p: THREE.Vector3) => {
  const t = clamp01((bottom + band - p.y) / band);
  if (t > 0) {
    const phi = Math.atan2(p.x, p.z);
    p.y += (Math.sin(phi * freq) * 0.5 + (vnoise(phi * 3, 0, 1) - 0.5)) * amp * t;
  }
};

const folds = (amp: number, freq: number, top: number, bottom: number) => (p: THREE.Vector3) => {
  const t = clamp01((top - p.y) / (top - bottom));
  const phi = Math.atan2(p.x, p.z);
  const k = 1 + Math.sin(phi * freq + vnoise(phi * 2, p.y * 4, 0) * 2) * amp * t;
  p.x *= k;
  p.z *= k;
};

// ---------------------------------------------------------------- Kaela, sellsword

function buildSellsword(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.4,
    hipW: 0.052,
    kneeY: 0.215,
    ankleY: 0.045,
    waistY: 0.47,
    shoulderY: 0.625,
    shoulderW: 0.112,
    neckY: 0.655,
    headY: 0.72,
    upper: 0.14,
    fore: 0.13,
    armR: [-0.35, 0.2],
    foreR: [-1.25, 0.05],
    armL: [0.05, 0.24],
    foreL: [-0.45, 0.12],
    stance: 0.012,
    cape: { top: 0.63, z: -0.07 },
  });
  b.height = 0.8;
  b.bone('braid', 'head', [0, 0.71, -0.06]);
  const skin = '#e2ad8a';
  const tunic = '#3b3036';
  const leather = '#3d2a1c';
  const red = '#c0392b';
  const hair = '#6b2a18';

  for (const sd of ['L', 'R'] as const) {
    addLeg(b, J, sd, { kind: 'cloth', color: '#3a3431', r0: 0.046, r1: 0.035 }, { kind: 'leather', color: leather, r0: 0.036, r1: 0.03 }, { kind: 'leather', color: '#2e2017', len: 0.058, w: 0.034, h: 0.03 });
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    b.add('shin' + sd, 'leather', '#4a3324', s.cyl(add3(kn, [0, -0.045, 0]), add3(kn, [0, 0.005, 0.004]), 0.038, 0.043, 12));
  }
  // tunic skirt (split hem), belt, scabbard
  const skirt = s.lathe([[0.078, 0.475], [0.088, 0.43], [0.102, 0.37], [0.114, 0.31], [0.11, 0.305]], 22);
  deform(skirt, (p) => {
    p.z *= 0.82;
    hemWave(0.018, 4, 0.31, 0.05)(p);
  });
  b.add(skirtWeights(J, 0.6), 'cloth', tunic, skirt);
  b.add('hips', 'leather', '#24170f', deform(s.torus([0, 0.452, 0], 0.085, 0.011, [Math.PI / 2, 0, 0], 22), (p) => (p.z *= 0.82)));
  b.add('hips', 'metal', '#c9a34a', s.box([0, 0.452, 0.072], [0.028, 0.024, 0.01], 0.004));
  b.add('hips', 'leather', '#2a1b12', s.cyl([0.1, 0.44, 0.01], [0.125, 0.2, -0.13], 0.015, 0.012, 8));
  b.add('hips', 'metal', '#b88a3e', s.cone([0.122, 0.225, -0.115], [0.126, 0.19, -0.137], 0.014, 8));

  // torso + scale-mail vest
  const torso = s.lathe([[0.07, 0.42], [0.078, 0.47], [0.074, 0.5], [0.09, 0.56], [0.092, 0.6], [0.074, 0.632], [0.036, 0.655]], 20);
  b.add('torso', 'cloth', tunic, xf_z(torso, 0.78));
  const vest = s.lathe([[0.084, 0.44], [0.082, 0.49], [0.097, 0.555], [0.099, 0.598], [0.082, 0.628]], 28);
  deform(vest, (p) => {
    const row = (p.y - 0.44) / 0.0135;
    const fr = row - Math.floor(row);
    const phi = Math.atan2(p.x, p.z);
    const k = 1 + 0.07 * (1 - fr) * (0.6 + 0.4 * Math.cos(phi * 22 + Math.floor(row) * Math.PI));
    p.x *= k;
    p.z *= k * 0.8;
  });
  b.add('torso', 'metal', '#8c9097', vest);
  // vest edging + baldric
  b.add('torso', 'leather', leather, deform(s.torus([0, 0.442, 0], 0.085, 0.006, [Math.PI / 2, 0, 0], 22), (p) => (p.z *= 0.8)));
  b.add('torso', 'leather', '#4a3020', s.tube([[0.09, 0.62, 0.035], [0.03, 0.57, 0.085], [-0.05, 0.5, 0.08], [-0.095, 0.46, 0.02]], 0.007, 10, 5));
  b.add('torso', 'leather', '#4a3020', s.tube([[-0.095, 0.46, 0.02], [-0.07, 0.52, -0.08], [0.05, 0.6, -0.085], [0.09, 0.62, 0.035]], 0.007, 10, 5));

  // pauldron on the sword arm
  b.add('armR', 'metal', '#a3a7ae', s.dome(add3(J.shoulderR, [-0.008, 0.008, 0]), [0.05, 0.042, 0.05], Math.PI * 0.55, [0, 0, 0.35], 14));
  b.add('armR', 'leather', leather, s.torus(add3(J.shoulderR, [-0.022, -0.012, 0]), 0.04, 0.005, [0, Math.PI / 2, 0.35 + Math.PI / 2], 14));
  addArm(b, J, 'R', { kind: 'cloth', color: tunic, r0: 0.033, r1: 0.027 }, { kind: 'leather', color: leather, r0: 0.03, r1: 0.025 }, { kind: 'skin', color: skin, r: 0.025, fist: true });
  addArm(b, J, 'L', { kind: 'cloth', color: tunic, r0: 0.033, r1: 0.027 }, { kind: 'leather', color: leather, r0: 0.03, r1: 0.025 }, { kind: 'skin', color: skin, r: 0.025 });

  // half-cape over the left shoulder and back
  const capeTop = 0.645;
  const cape = s.lathe([[0.06, capeTop], [0.1, 0.625], [0.118, 0.58], [0.15, 0.3]], 26, Math.PI * 0.28, Math.PI * 1.2);
  deform(cape, (p) => {
    const phi = Math.atan2(p.x, p.z) < 0 ? Math.atan2(p.x, p.z) + Math.PI * 2 : Math.atan2(p.x, p.z);
    const bottom = 0.3 + 0.2 * smooth(Math.PI * 0.8, Math.PI * 0.3, phi) + 0.05 * smooth(Math.PI * 1.3, Math.PI * 1.48, phi);
    const t = clamp01((capeTop - p.y) / (capeTop - 0.3));
    p.y = capeTop - t * (capeTop - bottom) + (vnoise(phi * 6, 3, 0) - 0.5) * 0.03 * t * t;
    const k = 1 + Math.sin(phi * 9) * 0.07 * t;
    p.x *= k;
    p.z = p.z * k * 0.86 - 0.012 * t;
  });
  const cw = capeWeights(J);
  const capeW: WeightFn = (p) => (p.z > 0.02 ? [['torso', 1]] : cw(p));
  b.add(capeW, 'cloth', red, cape);
  b.add('torso', 'cloth', '#9e2b20', deform(s.torus([0.01, 0.64, 0], 0.075, 0.016, [Math.PI / 2, 0, 0], 18, Math.PI * 1.3), (p) => (p.z *= 0.85)));
  b.add('torso', 'metal', '#d0a650', s.ell([0.075, 0.615, 0.05], [0.014, 0.014, 0.007], [0.2, 0.6, 0], 10));

  // head, hair, braid
  face(b, J, { skin, r: 0.07, brow: hair });
  const c = J.head;
  b.add('head', 'paint', hair, s.dome([c[0], c[1] + 0.006, c[2] - 0.006], [0.07, 0.07, 0.073], Math.PI * 0.56, [-0.35, 0, 0], 16));
  b.add('head', 'paint', hair, s.ell([0.035, c[1] + 0.035, c[2] + 0.045], [0.04, 0.02, 0.03], [0.3, 0.5, -0.5], 8));
  b.add('head', 'paint', hair, s.ell([-0.04, c[1] + 0.032, c[2] + 0.04], [0.035, 0.018, 0.028], [0.3, -0.5, 0.5], 8));
  b.add('head', 'paint', hair, s.ell([0, c[1] - 0.005, c[2] - 0.045], [0.06, 0.06, 0.04], [0, 0, 0], 12));
  const braidPts: V3[] = [
    [0, 0.71, -0.075],
    [0, 0.66, -0.11],
    [0.005, 0.58, -0.145],
    [0.0, 0.5, -0.16],
    [-0.005, 0.44, -0.165],
  ];
  b.add('braid', 'paint', hair, s.tube(braidPts, (t) => (0.017 - t * 0.006) * (0.82 + 0.18 * Math.abs(Math.sin(t * 30))), 30, 8));
  b.add('braid', 'leather', '#2a1a10', s.cyl([-0.005, 0.445, -0.165], [-0.005, 0.425, -0.165], 0.012, 0.012, 8));
  b.add('braid', 'paint', hair, s.cone([-0.005, 0.428, -0.165], [-0.005, 0.395, -0.168], 0.013, 8));

  // buckler on the back (over the cape)
  const bk: V3 = [0.03, 0.53, -0.152];
  const disc = s.lathe([[0, 0.016], [0.03, 0.014], [0.068, 0.006], [0.074, 0], [0, 0]], 22);
  b.add('torso', 'wood', '#7a5230', xf_place(disc, bk, [-Math.PI / 2 - 0.12, 0, 0.2]));
  b.add('torso', 'metal', '#8f9399', xf_place(s.torus([0, 0.002, 0], 0.073, 0.007, [Math.PI / 2, 0, 0], 22), bk, [-Math.PI / 2 - 0.12, 0, 0.2]));
  b.add('torso', 'metal', '#c9a34a', xf_place(s.dome([0, 0.014, 0], [0.024, 0.016, 0.024], Math.PI / 2, [0, 0, 0], 10), bk, [-Math.PI / 2 - 0.12, 0, 0.2]));

  // longsword
  const H = J.handR;
  const D: V3 = norm([0.08, 0.55, 0.83]);
  const at = (k: number): V3 => [H[0] + D[0] * k, H[1] + D[1] * k, H[2] + D[2] * k];
  b.add('itemR', 'leather', '#24160d', s.cyl(at(-0.04), at(0.045), 0.0105, 0.0105, 8));
  b.add('itemR', 'metal', '#c9a34a', s.ell(at(-0.05), [0.015, 0.015, 0.015], [0, 0, 0], 8));
  b.add('itemR', 'metal', '#b88a3e', orientBox(s.box([0, 0, 0], [0.105, 0.013, 0.016], 0.005), at(0.05), D));
  const blade = s.extrude([[-0.014, 0], [0.014, 0], [0.012, 0.33], [0, 0.39], [-0.012, 0.33]], 0.004, 0.002);
  b.add('itemR', 'metal', '#dfe3e8', orientPlace(blade, at(0.055), D));
  b.add('itemR', 'metal', '#9ca2aa', orientPlace(s.box([0, 0.14, 0], [0.006, 0.26, 0.0085], 0.002), at(0.055), D));

  b.motion = { ...b.motion, attack: 'slash', cast: 'hands', shoot: 'throw', cadence: 1.7, stride: 0.6, heavy: 0.1, armSwing: 0.3, lean: 0.1, flare: '#ffb347', focus: 'handL' };
}

// ---------------------------------------------------------------- Brannoc, runesmith

function buildRunesmith(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.29,
    hipW: 0.062,
    kneeY: 0.155,
    ankleY: 0.04,
    waistY: 0.36,
    shoulderY: 0.53,
    shoulderW: 0.148,
    neckY: 0.555,
    headY: 0.618,
    upper: 0.13,
    fore: 0.12,
    armR: [-0.5, 0.32],
    foreR: [-1.15, 0.0],
    armL: [0.0, 0.34],
    foreL: [-0.55, 0.12],
    stance: 0.018,
    hunch: 0.012,
  });
  b.height = 0.72;
  const skin = '#d5976f';
  const hair = '#a8482a';
  const apron = '#6a4026';
  const chain = '#80848b';

  for (const sd of ['L', 'R'] as const) {
    addLeg(b, J, sd, { kind: 'cloth', color: '#4a3b2c', r0: 0.06, r1: 0.05 }, { kind: 'leather', color: '#2e2018', r0: 0.05, r1: 0.046 }, { kind: 'leather', color: '#261a12', len: 0.07, w: 0.047, h: 0.037 });
    const an = sd === 'L' ? J.ankleL : J.ankleR;
    b.add('shin' + sd, 'metal', '#5a5860', s.dome([an[0], 0.02, an[2] + 0.05], [0.04, 0.03, 0.035], Math.PI / 2, [0, 0, 0], 10));
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    b.add('shin' + sd, 'leather', '#3b2a1c', s.cyl(add3(kn, [0, -0.05, 0]), add3(kn, [0, 0.0, 0.004]), 0.053, 0.058, 12));
  }
  // chain hauberk (body + skirt)
  const ring = (p: THREE.Vector3) => {
    const phi = Math.atan2(p.x, p.z);
    const k = 1 + 0.02 * Math.sin(p.y * 300) * Math.sin(phi * 34);
    p.x *= k;
    p.z *= k;
  };
  const skirt = s.lathe([[0.112, 0.37], [0.12, 0.3], [0.13, 0.22], [0.126, 0.215]], 24);
  deform(skirt, (p) => {
    ring(p);
    p.z *= 0.86;
  });
  b.add(skirtWeights(J, 0.55, 0.33), 'metal', chain, skirt);
  const body = s.lathe([[0.1, 0.3], [0.118, 0.34], [0.128, 0.4], [0.142, 0.465], [0.144, 0.505], [0.118, 0.54], [0.05, 0.565]], 26);
  deform(body, (p) => {
    ring(p);
    p.z *= 0.86;
  });
  b.add('torso', 'metal', chain, body);
  // forge apron (front panel, chest to knee)
  const ap = s.lathe([[0.148, 0.5], [0.15, 0.44], [0.142, 0.36], [0.138, 0.3], [0.142, 0.16]], 12, -0.62, 1.24);
  deform(ap, (p) => {
    p.z *= 0.9;
    p.z += 0.004;
    hemWave(0.01, 7, 0.16, 0.03)(p);
  });
  const apW: WeightFn = (p) => {
    if (p.y > 0.37) return [['torso', 1]];
    if (p.y > 0.3) {
      const a = smooth(0.3, 0.37, p.y);
      return [
        ['torso', a],
        ['hips', 1 - a],
      ];
    }
    return skirtWeights(J, 0.5, 0.3)(p);
  };
  b.add(apW, 'leather', apron, ap);
  b.add('torso', 'leather', '#4a2c18', s.tube([[0.07, 0.5, 0.12], [0.06, 0.56, 0.05], [0, 0.575, -0.04], [-0.06, 0.56, 0.05], [-0.07, 0.5, 0.12]], 0.006, 14, 5));
  // rune burnt into the apron
  for (const [a, bb] of [
    [[0, 0.46, 0.142], [0, 0.4, 0.142]],
    [[0, 0.45, 0.142], [0.022, 0.43, 0.141]],
    [[0, 0.42, 0.142], [-0.022, 0.4, 0.141]],
  ] as Array<[V3, V3]>)
    b.add('torso', 'glow', '#ffb347', s.cyl(a, bb, 0.0035, 0.0035, 5), 1.4);
  // belt with buckle and pouch
  b.add('hips', 'leather', '#2a1a10', deform(s.cyl([0, 0.325, 0], [0, 0.36, 0], 0.13, 0.126, 24, true), (p) => (p.z *= 0.88)));
  b.add('hips', 'metal', '#b07a3a', s.box([0, 0.343, 0.117], [0.05, 0.04, 0.012], 0.006));
  b.add('hips', 'leather', '#5a3a22', s.box([-0.12, 0.3, 0.04], [0.045, 0.055, 0.035], 0.01, [0, -0.5, 0]));

  // shoulder pads
  for (const sd of [-1, 1]) {
    const sh = sd > 0 ? J.shoulderL : J.shoulderR;
    b.add(sd > 0 ? 'armL' : 'armR', 'leather', '#5a3a24', s.dome(add3(sh, [sd * 0.008, 0.01, 0]), [0.064, 0.05, 0.062], Math.PI * 0.55, [0, 0, -sd * 0.35], 14));
    for (let i = 0; i < 3; i++)
      b.add(sd > 0 ? 'armL' : 'armR', 'metal', '#b07a3a', s.ell(add3(sh, [sd * (0.03 + i * 0.012), 0.045 - i * 0.012, 0.035]), [0.006, 0.006, 0.006], [0, 0, 0], 6));
  }
  // arms with rune bracers
  addArm(b, J, 'R', { kind: 'metal', color: chain, r0: 0.05, r1: 0.042 }, { kind: 'leather', color: '#3a2416', r0: 0.046, r1: 0.04 }, { kind: 'skin', color: skin, r: 0.036, fist: true });
  addArm(b, J, 'L', { kind: 'metal', color: chain, r0: 0.05, r1: 0.042 }, { kind: 'leather', color: '#3a2416', r0: 0.046, r1: 0.04 }, { kind: 'skin', color: skin, r: 0.036, fist: true });
  for (const sd of ['L', 'R'] as const) {
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    for (let i = 0; i < 3; i++) {
      const a = lerp3(el, ha, 0.3 + i * 0.2);
      b.add('fore' + sd, 'glow', '#ffb347', s.torus(a, 0.045 - i * 0.002, 0.0028, dirRot(el, ha), 14, Math.PI * 0.6), 2.2);
    }
  }

  // head: bald crown, copper hair at the back and a great braided beard
  face(b, J, { skin, r: 0.078, brow: hair, nose: 1.35, jaw: 1.1 });
  const c = J.head;
  b.add('head', 'paint', hair, s.dome([c[0], c[1] - 0.005, c[2] - 0.006], [0.081, 0.072, 0.08], Math.PI * 0.62, [-1.35, 0, 0], 16));
  for (const sd of [-1, 1]) b.add('head', 'paint', hair, s.ell([sd * 0.03, c[1] + 0.022, c[2] + 0.07], [0.028, 0.011, 0.012], [0, 0, sd * -0.25], 8));
  // beard: a broad wedge from the cheeks to the belly, split into two braids
  const beard = s.lathe([[0, -0.17], [0.022, -0.16], [0.05, -0.12], [0.07, -0.06], [0.074, -0.02], [0.062, 0.0], [0, 0.004]], 18);
  deform(beard, (p) => {
    p.z *= 0.5;
    const phi = Math.atan2(p.x, p.z);
    const k = 1 + Math.sin(phi * 12) * 0.05 + Math.sin(p.y * 90) * 0.02;
    p.x *= k;
    p.z *= k;
  });
  b.add('head', 'paint', hair, xf_place(beard, [c[0], c[1] - 0.035, c[2] + 0.07], [-0.42, 0, 0]));
  for (const sd of [-1, 1]) {
    b.add('head', 'paint', hair, s.tube([[sd * 0.018, c[1] - 0.03, c[2] + 0.077], [sd * 0.042, c[1] - 0.04, c[2] + 0.074], [sd * 0.055, c[1] - 0.075, c[2] + 0.062]], (t) => 0.012 - t * 0.007, 8, 6));
    const top: V3 = [sd * 0.024, c[1] - 0.17, c[2] + 0.14];
    const end: V3 = [sd * 0.03, c[1] - 0.26, c[2] + 0.15];
    b.add('head', 'paint', hair, s.tube([top, lerp3(top, end, 0.5), end], (t) => (0.015 - t * 0.005) * (0.8 + 0.2 * Math.abs(Math.sin(t * 18))), 14, 6));
    b.add('head', 'metal', '#c9963a', s.cyl(lerp3(top, end, 0.7), lerp3(top, end, 0.84), 0.0135, 0.0135, 10));
  }

  // rune hammer
  const H = J.handR;
  const D: V3 = norm([0.04, 1, 0.22]);
  const at = (k: number): V3 => [H[0] + D[0] * k, H[1] + D[1] * k, H[2] + D[2] * k];
  b.add('itemR', 'wood', '#4f321e', s.cyl(at(-0.11), at(0.27), 0.011, 0.012, 8));
  b.add('itemR', 'leather', '#23150c', s.cyl(at(-0.03), at(0.05), 0.0135, 0.0135, 8));
  b.add('itemR', 'metal', '#b07a3a', s.ell(at(-0.115), [0.017, 0.017, 0.017], [0, 0, 0], 8));
  const hc = at(0.29);
  const rot: V3 = [Math.atan2(D[2], D[1]), 0, 0];
  b.add('itemR', 'metal', '#46444b', s.box(hc, [0.072, 0.074, 0.15], 0.012, rot));
  for (const z of [-0.072, 0.072]) b.add('itemR', 'metal', '#b07a3a', s.box(add3(hc, rotX([0, 0, z], rot[0])), [0.08, 0.082, 0.012], 0.004, rot));
  // glowing runes on the cheeks of the head
  for (const sx of [-1, 1]) {
    const strokes: Array<[V3, V3]> = [
      [[0, -0.022, -0.035], [0, 0.022, -0.035]],
      [[0, 0.022, -0.035], [0, 0.0, -0.01]],
      [[0, -0.022, 0.012], [0, 0.022, 0.035]],
      [[0, 0.0, 0.012], [0, 0.0, 0.04]],
    ];
    for (const [a, bb] of strokes) {
      const pa = add3(hc, rotX([sx * 0.0375, a[1], a[2]], rot[0]));
      const pb = add3(hc, rotX([sx * 0.0375, bb[1], bb[2]], rot[0]));
      b.add('itemR', 'glow', '#ffb347', s.cyl(pa, pb, 0.0032, 0.0032, 5), 2.6);
    }
  }
  b.socket('hammer', 'itemR', hc);

  b.motion = { ...b.motion, attack: 'hammer', cast: 'hands', shoot: 'throw', cadence: 2.0, stride: 0.5, heavy: 0.45, armSwing: 0.25, lean: 0.06, flare: '#ffb347', focus: 'hammer' };
}

// ---------------------------------------------------------------- Sylwen, ranger

function buildRanger(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.41,
    hipW: 0.05,
    kneeY: 0.22,
    ankleY: 0.045,
    waistY: 0.48,
    shoulderY: 0.63,
    shoulderW: 0.1,
    neckY: 0.66,
    headY: 0.722,
    upper: 0.14,
    fore: 0.13,
    armR: [0.05, 0.2],
    foreR: [-0.5, 0.06],
    armL: [-0.25, 0.22],
    foreL: [-0.95, 0.05],
    stance: 0.008,
    cape: { top: 0.64, z: -0.07 },
  });
  b.height = 0.82;
  const skin = '#d9b394';
  const green = '#1f4a32';
  const leaf = '#56653a';
  const boots = '#4b3826';

  for (const sd of ['L', 'R'] as const) {
    addLeg(b, J, sd, { kind: 'leather', color: '#3d3a2a', r0: 0.041, r1: 0.032 }, { kind: 'leather', color: boots, r0: 0.033, r1: 0.028 }, { kind: 'leather', color: '#3a2a1c', len: 0.055, w: 0.031, h: 0.028 });
    const kn = sd === 'L' ? J.kneeL : J.kneeR;
    b.add('shin' + sd, 'leather', boots, deform(s.cyl(add3(kn, [0, -0.06, 0]), add3(kn, [0, 0.02, 0.008]), 0.034, 0.042, 10, true), (p) => (p.y += Math.max(0, p.z) * 0.4)));
  }
  // leaf-hemmed skirt
  const skirt = s.lathe([[0.074, 0.48], [0.085, 0.43], [0.098, 0.36], [0.104, 0.33]], 24);
  deform(skirt, (p) => {
    p.z *= 0.8;
    const phi = Math.atan2(p.x, p.z);
    const t = clamp01((0.37 - p.y) / 0.04);
    p.y += Math.abs(Math.sin(phi * 5)) * 0.03 * t - 0.012 * t;
  });
  b.add(skirtWeights(J, 0.6), 'cloth', '#2d4a2f', skirt);
  // leaf-pattern leather armour
  const torso = s.lathe([[0.068, 0.42], [0.072, 0.48], [0.086, 0.555], [0.087, 0.6], [0.07, 0.635], [0.033, 0.66]], 28);
  deform(torso, (p) => {
    const row = (p.y - 0.42) / 0.022;
    const fr = row - Math.floor(row);
    const phi = Math.atan2(p.x, p.z);
    const leafBump = (1 - fr) * (0.5 + 0.5 * Math.cos(phi * 9 + Math.floor(row) * Math.PI));
    const k = 1 + 0.06 * leafBump;
    p.x *= k;
    p.z *= k * 0.78;
  });
  b.add('torso', 'leather', leaf, torso);
  b.add('hips', 'leather', '#2b2016', deform(s.torus([0, 0.47, 0], 0.08, 0.008, [Math.PI / 2, 0, 0], 22), (p) => (p.z *= 0.8)));
  b.add('hips', 'metal', '#a9a07a', s.ell([0, 0.47, 0.066], [0.013, 0.013, 0.006], [0, 0, 0], 8));
  // knife on the right hip
  b.add('hips', 'leather', '#2b2016', s.cyl([-0.085, 0.455, 0.04], [-0.095, 0.36, 0.06], 0.012, 0.009, 8));
  b.add('hips', 'wood', '#6b4a2e', s.cyl([-0.083, 0.46, 0.037], [-0.078, 0.51, 0.03], 0.008, 0.008, 6));
  b.add('hips', 'metal', '#9aa0a8', s.box([-0.083, 0.462, 0.037], [0.03, 0.006, 0.01], 0.002));

  addArm(b, J, 'R', { kind: 'cloth', color: '#2d4a2f', r0: 0.03, r1: 0.025 }, { kind: 'leather', color: '#3d3a2a', r0: 0.027, r1: 0.023 }, { kind: 'skin', color: skin, r: 0.023 });
  addArm(b, J, 'L', { kind: 'cloth', color: '#2d4a2f', r0: 0.03, r1: 0.025 }, { kind: 'leather', color: '#3d3a2a', r0: 0.027, r1: 0.023 }, { kind: 'skin', color: skin, r: 0.023, fist: true });

  // long cloak and hood
  const cloakTop = 0.655;
  const cloak = s.lathe([[0.07, cloakTop], [0.105, 0.625], [0.12, 0.56], [0.19, 0.13]], 26, Math.PI * 0.42, Math.PI * 1.16);
  deform(cloak, (p) => {
    folds(0.07, 8, 0.6, 0.13)(p);
    p.z = p.z * 0.85 - 0.01;
    hemWave(0.025, 6, 0.13, 0.08)(p);
  });
  b.add(capeWeights(J), 'cloth', green, cloak);
  b.add('torso', 'cloth', green, deform(s.lathe([[0.06, 0.672], [0.1, 0.645], [0.125, 0.6], [0.13, 0.585]], 22), (p) => {
    p.z *= 0.88;
    hemWave(0.012, 5, 0.585, 0.03)(p);
  }));
  const c = J.head;
  face(b, J, { skin, r: 0.066, brow: '#8a7448' });
  const hood = new THREE.SphereGeometry(1, s.n(18, 8), s.n(12, 5), Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.8);
  deform(hood, (p) => {
    const back = Math.max(0, -p.z);
    const up = Math.max(0, p.y);
    p.z -= back * up * 0.5;
    p.y += back * up * 0.15;
    p.multiply(new THREE.Vector3(0.088, 0.09, 0.09));
    p.add(new THREE.Vector3(c[0], c[1] + 0.005, c[2] - 0.004));
  });
  b.add('head', 'cloth', green, hood);
  b.add('head', 'paint', '#d8c48a', s.ell([0.035, c[1] + 0.03, c[2] + 0.045], [0.03, 0.016, 0.022], [0.3, 0.4, -0.6], 8));
  b.add('head', 'paint', '#d8c48a', s.ell([-0.028, c[1] + 0.034, c[2] + 0.046], [0.028, 0.014, 0.02], [0.3, -0.4, 0.6], 8));

  // quiver on the back
  const qa: V3 = [0.05, 0.4, -0.15];
  const qb: V3 = [-0.06, 0.66, -0.165];
  b.add('torso', 'leather', '#4a3020', s.cyl(qa, qb, 0.028, 0.032, 10));
  b.add('torso', 'leather', '#2b1d12', s.torus(lerp3(qa, qb, 0.96), 0.032, 0.005, dirRot(qa, qb), 12));
  b.add('torso', 'leather', '#2b1d12', s.tube([[0.09, 0.62, 0.03], [0.02, 0.56, 0.085], [-0.07, 0.47, 0.06], [-0.07, 0.44, -0.08], [0.04, 0.43, -0.15]], 0.006, 14, 5));
  const fletch = ['#c94a32', '#e8e0cc', '#c94a32', '#e8e0cc', '#c94a32'];
  for (let i = 0; i < 5; i++) {
    const off: V3 = [((i % 3) - 1) * 0.012, 0, (Math.floor(i / 3) - 0.5) * 0.014];
    const a = add3(lerp3(qa, qb, 0.9), off);
    const e = add3(lerp3(qa, qb, 1.22 + (i % 2) * 0.04), off);
    b.add('torso', 'wood', '#8a6a44', s.cyl(a, e, 0.0035, 0.0035, 5));
    b.add('torso', 'paint', fletch[i], orientBox(s.box([0, 0, 0], [0.002, 0.05, 0.018], 0.001), lerp3(a, e, 0.85), norm(sub(e, a))));
  }

  // recurve longbow held at the side
  const g = J.handL;
  const profile: Array<[number, number]> = [
    [0, 0],
    [0.12, -0.018],
    [0.25, -0.055],
    [0.34, -0.085],
    [0.375, -0.085],
    [0.395, -0.06],
  ];
  const cant = 0.75; // turn the bow plane so its curve reads from the front
  const limb = (sign: number) => profile.map(([y, z]) => [g[0] + Math.sin(cant) * z * 1.6, g[1] + y * sign * 1.06, g[2] + Math.cos(cant) * z * 1.6] as V3);
  const upper = limb(1);
  const lower = limb(-1);
  b.add('itemL', 'wood', '#8a5a32', s.tube(upper, (t) => 0.015 - t * 0.008, 18, 6));
  b.add('itemL', 'wood', '#8a5a32', s.tube(lower, (t) => 0.015 - t * 0.008, 18, 6));
  b.add('itemL', 'leather', '#2a1d12', s.cyl(add3(g, [0, -0.035, 0]), add3(g, [0, 0.035, 0]), 0.017, 0.017, 8));
  b.add('itemL', 'paint', '#ddd4b4', s.cyl(upper[5], lower[5], 0.0022, 0.0022, 4));
  for (const tip of [upper[5], lower[5]]) b.add('itemL', 'bone', '#e6dcc0', s.ell(tip, [0.009, 0.009, 0.009], [0, 0, 0], 6));
  b.socket('bow', 'itemL', g);

  // nocked arrow, only shown while shooting
  const arrow = b.attach('arrow', 'itemL', g);
  const ay = (g2: THREE.BufferGeometry) => g2.rotateY(cant);
  arrow.add('wood', '#9a7a50', ay(s.cyl([0.0, 0, -0.135], [0.0, 0, 0.3], 0.0035, 0.0035, 5)));
  arrow.add('metal', '#c8ccd2', ay(s.cone([0.0, 0, 0.3], [0.0, 0, 0.335], 0.008, 6)));
  arrow.add('paint', '#c94a32', ay(s.box([0.0, 0, -0.105], [0.002, 0.018, 0.045], 0.001)));
  arrow.add('paint', '#e8e0cc', ay(s.box([0.0, 0, -0.105], [0.018, 0.002, 0.045], 0.001)));

  b.extras = (ctx) => {
    ctx.attach.arrow.visible = ctx.anim === 'shoot' && ctx.t > 0.12 && ctx.t < 0.64;
  };

  b.motion = {
    ...b.motion,
    attack: 'thrust',
    cast: 'hands',
    shoot: 'bow',
    cadence: 1.75,
    stride: 0.62,
    heavy: 0,
    armSwing: 0.3,
    lean: 0.1,
    flare: '#9be08a',
    focus: 'handR',
    clips: {
      shoot: [
        { t: 0, p: {} },
        { t: 0.25, p: { armL: [-1.25, 0, 0.05], foreL: [0.75, 0, 0], itemL: [0.5, -cant, -0.2], armR: [-1.2, 0.2, 0.3], foreR: [-0.9, 0, 0], torso: [0, -0.15, 0], head: [0, 0.1, 0] }, e: 'out' },
        { t: 0.6, p: { armL: [-1.3, 0, 0.05], foreL: [0.75, 0, 0], itemL: [0.55, -cant, -0.22], armR: [0, 0.95, -1.45], foreR: [-2.1, 0, 0], torso: [0, -0.2, 0], head: [0.05, 0.2, 0] } },
        { t: 0.66, p: { armL: [-1.25, 0, 0.05], foreL: [0.75, 0, 0], itemL: [0.5, -cant, -0.22], armR: [0.1, 0.55, -1.6], foreR: [-1.1, 0, 0], torso: [-0.03, -0.2, 0], head: [0.05, 0.2, 0], $rot: [-0.03, 0, 0] }, e: 'in' },
        { t: 1, p: {} },
      ],
    },
  };
}

// ---------------------------------------------------------------- Maelis, arcanist

function buildArcanist(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.44,
    hipW: 0.05,
    kneeY: 0.24,
    ankleY: 0.045,
    waistY: 0.52,
    shoulderY: 0.68,
    shoulderW: 0.108,
    neckY: 0.71,
    headY: 0.772,
    upper: 0.15,
    fore: 0.14,
    armR: [-0.3, 0.25],
    foreR: [-0.7, 0.12],
    armL: [-0.3, 0.3],
    foreL: [-1.25, 0.3],
    stance: 0.008,
  });
  b.height = 0.86;
  const skin = '#e6c2a4';
  const outer = '#5d6f8c';
  const inner = '#28324c';
  const trim = '#a9b8d0';
  const hair = '#d2d6de';

  for (const sd of ['L', 'R'] as const) addLeg(b, J, sd, { kind: 'cloth', color: inner, r0: 0.042, r1: 0.034 }, { kind: 'cloth', color: inner, r0: 0.034, r1: 0.03 }, { kind: 'leather', color: '#2a2230', len: 0.058, w: 0.032, h: 0.028 });

  // inner robe (closed) to the floor
  const robe = s.lathe([[0.074, 0.62], [0.078, 0.52], [0.092, 0.44], [0.13, 0.2], [0.16, 0.025], [0.155, 0.02]], 28);
  deform(robe, (p) => {
    folds(0.06, 9, 0.44, 0.02)(p);
    p.z *= 0.86;
  });
  b.add(robeWeights(J, 0.45), 'cloth', inner, robe);
  // outer robe, open at the front, layered
  const coat = s.lathe([[0.084, 0.69], [0.112, 0.66], [0.1, 0.56], [0.098, 0.5], [0.12, 0.42], [0.165, 0.18], [0.185, 0.05]], 30, 0.42, Math.PI * 2 - 0.84);
  deform(coat, (p) => {
    folds(0.07, 7, 0.5, 0.05)(p);
    p.z *= 0.88;
    hemWave(0.02, 5, 0.05, 0.06)(p);
  });
  b.add(robeWeights(J, 0.4), 'cloth', outer, coat);
  // glowing rune trim along the hem and the front edges
  b.add(robeWeights(J, 0.45), 'glow', '#7fb8ff', deform(s.torus([0, 0.035, 0], 0.158, 0.0035, [Math.PI / 2, 0, 0], 40), (p) => {
    folds(0.06, 9, 0.44, 0.02)(p);
    p.z *= 0.86;
  }), 0.9);
  for (const sd of [-1, 1]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 6; i++) {
      const y = 0.66 - i * 0.1;
      const r = y > 0.5 ? 0.1 : 0.098 + (0.5 - y) * 0.2;
      pts.push([Math.sin(0.42) * r * sd, Math.max(0.06, y), Math.cos(0.42) * r * 0.88 + 0.004]);
    }
    b.add(robeWeights(J, 0.4), 'metal', trim, s.tube(pts, 0.006, 20, 5));
  }
  // high collar behind the head
  const collar = s.lathe([[0.07, 0.69], [0.085, 0.75], [0.11, 0.84]], 18, Math.PI * 0.55, Math.PI * 0.9);
  deform(collar, (p) => (p.z *= 0.9));
  b.add('torso', 'cloth', outer, collar);
  // sash and tome
  b.add('hips', 'metal', '#8f99aa', deform(s.torus([0, 0.515, 0], 0.088, 0.007, [Math.PI / 2, 0, 0], 22), (p) => (p.z *= 0.86)));
  b.add('hips', 'metal', '#8f99aa', s.tube([[0.08, 0.51, 0.03], [0.105, 0.47, 0.05], [0.12, 0.45, 0.06]], 0.003, 8, 4));
  const tome: V3 = [0.125, 0.42, 0.06];
  const tr: V3 = [0, 0.9, 0.18];
  for (const sd of [-1, 1]) {
    b.add('hips', 'leather', '#5a2a3a', xf_place(s.box([sd * 0.03, 0, 0], [0.06, 0.08, 0.008], 0.003, [0, sd * -0.35, 0]), tome, tr));
    b.add('hips', 'paint', '#e9dfc4', xf_place(s.box([sd * 0.028, 0, 0.006], [0.052, 0.072, 0.008], 0.002, [0, sd * -0.35, 0]), tome, tr));
  }
  b.add('hips', 'glow', '#7fb8ff', xf_place(s.box([0.028, 0, 0.0115], [0.03, 0.004, 0.001], 0.0005, [0, -0.35, 0]), tome, tr), 1.2);

  // bell sleeves
  for (const sd of ['L', 'R'] as const) {
    const sh = sd === 'L' ? J.shoulderL : J.shoulderR;
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('arm' + sd, 'cloth', outer, s.limb(sh, el, 0.036, 0.034));
    b.add('fore' + sd, 'cloth', outer, s.cyl(el, lerp3(el, ha, 0.85), 0.036, 0.06, 14, true));
    b.add('fore' + sd, 'metal', trim, s.torus(lerp3(el, ha, 0.85), 0.06, 0.004, dirRot(el, ha), 16));
    b.add('item' + sd, 'skin', skin, s.ell(ha, [0.022, 0.026, 0.018], [0, 0, 0], 10));
  }
  b.add('foreL', 'skin', skin, s.limb(J.elbowL, J.handL, 0.02, 0.018));
  b.add('foreR', 'skin', skin, s.limb(J.elbowR, J.handR, 0.02, 0.018));

  // head and long silver hair
  face(b, J, { skin, r: 0.066, brow: '#b8bcc6' });
  const c = J.head;
  b.add('head', 'paint', hair, s.dome([c[0], c[1] + 0.006, c[2] - 0.004], [0.07, 0.07, 0.072], Math.PI * 0.55, [-0.3, 0, 0], 16));
  const back = s.lathe([[0.055, 0.06], [0.07, 0.02], [0.072, -0.05], [0.078, -0.12]], 16, Math.PI * 0.6, Math.PI * 0.8);
  deform(back, (p) => {
    p.z *= 0.85;
    hemWave(0.012, 8, -0.12, 0.03)(p);
  });
  b.add('head', 'paint', hair, xf_place(back, [c[0], c[1], c[2] - 0.004], [0, 0, 0]));

  // bone staff with a cradled crystal
  const H = J.handR;
  const base: V3 = [H[0], 0.015, H[2] + 0.02];
  const top: V3 = [H[0] - 0.005, 0.96, H[2] - 0.01];
  b.add('itemR', 'bone', '#e8dcc2', deform(s.cyl(base, top, 0.011, 0.013, 8), (p) => {
    const k = 1 + 0.18 * Math.pow(Math.abs(Math.sin(p.y * 40)), 6);
    p.x = H[0] + (p.x - H[0]) * k;
    p.z = H[2] + (p.z - H[2]) * k;
  }));
  b.add('itemR', 'bone', '#e8dcc2', s.ell(top, [0.024, 0.02, 0.024], [0, 0, 0], 10));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const o: V3 = [Math.cos(a), 0, Math.sin(a)];
    b.add('itemR', 'bone', '#e8dcc2', s.tube([top, add3(top, [o[0] * 0.035, 0.03, o[2] * 0.035]), add3(top, [o[0] * 0.03, 0.08, o[2] * 0.03]), add3(top, [o[0] * 0.012, 0.11, o[2] * 0.012])], (t) => 0.007 - t * 0.005, 10, 5));
  }
  b.add('itemR', 'leather', '#3a2a40', s.cyl(add3(H, [0, -0.03, 0]), add3(H, [0, 0.035, 0]), 0.015, 0.015, 8));
  const crystalAt: V3 = add3(top, [0, 0.075, 0]);
  const crystal = b.attach('crystal', 'itemR', crystalAt);
  crystal.add('glow', '#7fb8ff', xf_place(new THREE.OctahedronGeometry(1, 0), [0, 0, 0], [0, 0, 0], [0.026, 0.05, 0.026]), 2.6);
  crystal.add('glow', '#d8ecff', xf_place(new THREE.OctahedronGeometry(1, 0), [0, 0, 0], [0, 0.6, 0], [0.012, 0.028, 0.012]), 4);
  b.socket('crystal', 'itemR', crystalAt);

  // ember orb orbiting the left hand
  const orbC: V3 = add3(J.handL, [0, 0.06, 0.01]);
  const orb = b.attach('orb', 'itemL', orbC);
  orb.add('glow', '#ff8a3a', b.s.ell([0, 0, 0], [0.017, 0.017, 0.017], [0, 0, 0], 10), 3);
  orb.add('glow', '#ffd08a', b.s.ell([0, 0, 0], [0.009, 0.009, 0.009], [0, 0, 0], 8), 5);

  b.extras = (ctx) => {
    const cr = ctx.attach.crystal;
    const o = ctx.attach.orb;
    const T = ctx.reduced ? 0 : ctx.time;
    const cast = ctx.anim === 'cast' ? Math.sin(ctx.t * Math.PI) : 0;
    cr.position.y = Math.sin(T * 2.1 + ctx.seed) * 0.008 + cast * 0.02;
    cr.rotation.y = T * 0.9;
    const a = T * 2.4 + ctx.seed;
    const R = 0.05 + cast * 0.03;
    o.position.set(Math.cos(a) * R, Math.sin(T * 3.1) * 0.012 + cast * 0.04, Math.sin(a) * R);
    const sc = 1 + cast * 0.6;
    o.scale.setScalar(sc);
  };

  b.motion = { ...b.motion, attack: 'thrust', cast: 'staff', shoot: 'throw', cadence: 1.5, stride: 0.45, heavy: 0.1, armSwing: 0.18, lean: 0.06, flare: '#9cc8ff', focus: 'crystal' };
}

// ---------------------------------------------------------------- Odo Wren, cartographer (companion)

function buildCompanion(b: FigureBuilder) {
  const s = b.s;
  const J = human(b, {
    hipY: 0.36,
    hipW: 0.05,
    kneeY: 0.2,
    ankleY: 0.04,
    waistY: 0.425,
    shoulderY: 0.55,
    shoulderW: 0.1,
    neckY: 0.575,
    headY: 0.632,
    upper: 0.13,
    fore: 0.12,
    armR: [-0.3, 0.16],
    foreR: [-0.85, 0.05],
    armL: [-0.5, 0.25],
    foreL: [-1.05, 0.12],
    hunch: 0.06,
    crouch: 0.02,
  });
  b.height = 0.72;
  const skin = '#e0b394';
  const coat = '#7a5a36';
  const vest = '#3e4a3a';
  const white = '#e8e6e0';

  for (const sd of ['L', 'R'] as const) addLeg(b, J, sd, { kind: 'cloth', color: '#4a4038', r0: 0.04, r1: 0.032 }, { kind: 'cloth', color: '#4a4038', r0: 0.032, r1: 0.028 }, { kind: 'leather', color: '#3a2618', len: 0.058, w: 0.032, h: 0.028 });

  // waistcoat + long coat
  const body = s.lathe([[0.075, 0.34], [0.085, 0.425], [0.092, 0.5], [0.085, 0.545], [0.04, 0.575]], 22);
  b.add('torso', 'cloth', vest, deform(body, (p) => {
    p.z = p.z * 0.85 + Math.max(0, p.y - 0.43) * 0.45;
  }));
  for (let i = 0; i < 4; i++) b.add('torso', 'metal', '#c9a34a', s.ell([0, 0.44 + i * 0.03, 0.08 + i * 0.014], [0.006, 0.006, 0.004], [0, 0, 0], 6));
  const coatG = s.lathe([[0.07, 0.585], [0.1, 0.56], [0.103, 0.5], [0.1, 0.43], [0.13, 0.3], [0.16, 0.1], [0.158, 0.095]], 28, 0.38, Math.PI * 2 - 0.76);
  deform(coatG, (p) => {
    folds(0.06, 7, 0.43, 0.1)(p);
    p.z *= 0.88;
    p.z += Math.max(0, p.y - 0.43) * 0.45;
    hemWave(0.012, 4, 0.1, 0.05)(p);
  });
  b.add(robeWeights(J, 0.4), 'cloth', coat, coatG);
  // turned-up collar
  b.add('torso', 'cloth', coat, deform(s.lathe([[0.075, 0.56], [0.085, 0.6], [0.095, 0.63]], 18, Math.PI * 0.5, Math.PI), (p) => {
    p.z = p.z * 0.9 + 0.06;
  }));
  // satchel of maps on the right hip
  const sat: V3 = [-0.13, 0.36, 0.0];
  b.add('hips', 'leather', '#6a4a2a', s.box(sat, [0.05, 0.085, 0.1], 0.014, [0, 0, 0.08]));
  b.add('hips', 'leather', '#56391e', s.box(add3(sat, [-0.004, 0.03, 0]), [0.056, 0.03, 0.104], 0.01, [0, 0, 0.08]));
  b.add('hips', 'metal', '#c9a34a', s.box(add3(sat, [-0.028, 0.012, 0]), [0.004, 0.012, 0.016], 0.002, [0, 0, 0.08]));
  b.add('torso', 'leather', '#56391e', s.tube([[0.08, 0.545, 0.07], [0.02, 0.5, 0.13], [-0.07, 0.43, 0.11], [-0.12, 0.4, 0.02]], 0.0065, 12, 5));
  b.add('torso', 'leather', '#56391e', s.tube([[-0.12, 0.4, 0.02], [-0.08, 0.46, -0.11], [0.03, 0.53, -0.1], [0.08, 0.545, 0.07]], 0.0065, 12, 5));
  const rolls: Array<[V3, V3, string]> = [
    [[-0.12, 0.38, 0.03], [-0.14, 0.52, 0.06], '#e9dab6'],
    [[-0.13, 0.38, -0.01], [-0.165, 0.5, -0.03], '#dcc89c'],
    [[-0.125, 0.38, -0.035], [-0.12, 0.48, -0.08], '#efe2c2'],
    [[-0.135, 0.38, 0.0], [-0.18, 0.46, 0.02], '#e3d1a8'],
  ];
  for (const [a, e, col] of rolls) {
    b.add('hips', 'paint', col, s.cyl(a, e, 0.0125, 0.0125, 10));
    b.add('hips', 'cloth', '#9e2b20', s.torus(lerp3(a, e, 0.8), 0.0132, 0.002, dirRot(a, e), 10));
  }

  // arms
  addArm(b, J, 'R', { kind: 'cloth', color: coat, r0: 0.034, r1: 0.03 }, { kind: 'cloth', color: coat, r0: 0.032, r1: 0.03 }, { kind: 'skin', color: skin, r: 0.023, fist: true });
  addArm(b, J, 'L', { kind: 'cloth', color: coat, r0: 0.034, r1: 0.03 }, { kind: 'cloth', color: coat, r0: 0.032, r1: 0.03 }, { kind: 'skin', color: skin, r: 0.023, fist: true });
  for (const sd of ['L', 'R'] as const) {
    const el = sd === 'L' ? J.elbowL : J.elbowR;
    const ha = sd === 'L' ? J.handL : J.handR;
    b.add('fore' + sd, 'cloth', '#5e4428', s.cyl(lerp3(el, ha, 0.7), lerp3(el, ha, 0.88), 0.036, 0.038, 12));
  }

  // head: bald, white tufts, moustache, spectacles
  face(b, J, { skin, r: 0.068, brow: white, nose: 1.4 });
  const c = J.head;
  for (const sd of [-1, 1]) {
    b.add('head', 'paint', white, s.ell([sd * 0.058, c[1] + 0.005, c[2] - 0.02], [0.022, 0.03, 0.035], [0, 0, sd * 0.3], 10));
    b.add('head', 'paint', white, s.tube([[sd * 0.005, c[1] - 0.03, c[2] + 0.07], [sd * 0.03, c[1] - 0.035, c[2] + 0.066], [sd * 0.045, c[1] - 0.06, c[2] + 0.055]], (t) => 0.009 - t * 0.006, 8, 6));
    const lens: V3 = [sd * 0.024, c[1] + 0.006, c[2] + 0.068];
    b.add('head', 'metal', '#c9a34a', s.torus(lens, 0.014, 0.0022, [0, 0, 0], 14));
    b.add('head', 'glow', '#cfe6ff', s.ell(lens, [0.013, 0.013, 0.002], [0, 0, 0], 10), 0.25);
    b.add('head', 'metal', '#c9a34a', s.cyl(add3(lens, [sd * 0.014, 0, 0]), [sd * 0.064, c[1] + 0.01, c[2] + 0.01], 0.0016, 0.0016, 4));
  }
  b.add('head', 'metal', '#c9a34a', s.cyl([-0.01, c[1] + 0.008, c[2] + 0.07], [0.01, c[1] + 0.008, c[2] + 0.07], 0.0018, 0.0018, 4));
  b.add('head', 'paint', white, s.ell([0, c[1] - 0.012, c[2] - 0.055], [0.05, 0.03, 0.025], [0, 0, 0], 10));

  // walking stick
  const H = J.handR;
  b.add('itemR', 'wood', '#5a3c22', s.tube([add3(H, [0, 0.06, -0.01]), add3(H, [0, -0.1, 0.0]), [H[0] - 0.01, 0.01, H[2] + 0.04]], 0.0085, 10, 6));
  b.add('itemR', 'wood', '#5a3c22', s.ell(add3(H, [0, 0.07, -0.012]), [0.016, 0.014, 0.016], [0, 0, 0], 8));

  // lantern swinging from the left hand
  const L0 = J.handL;
  const lan = b.attach('lantern', 'itemL', add3(L0, [0, -0.01, 0]));
  lan.add('metal', '#4a3e34', s.torus([0, -0.012, 0], 0.012, 0.0022, [0, 0, 0], 10));
  lan.add('metal', '#4a3e34', s.cone([0, -0.04, 0], [0, -0.022, 0], 0.03, 8));
  lan.add('metal', '#4a3e34', s.cyl([0, -0.105, 0], [0, -0.095, 0], 0.03, 0.03, 8));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    lan.add('metal', '#4a3e34', s.cyl([Math.cos(a) * 0.024, -0.098, Math.sin(a) * 0.024], [Math.cos(a) * 0.024, -0.04, Math.sin(a) * 0.024], 0.0025, 0.0025, 4));
  }
  lan.add('glow', '#ffc070', s.ell([0, -0.07, 0], [0.019, 0.026, 0.019], [0, 0, 0], 10), 2.6);
  lan.add('glow', '#fff0c8', s.ell([0, -0.068, 0], [0.008, 0.014, 0.008], [0, 0, 0], 6), 5);
  b.socket('lantern', 'itemL', add3(L0, [0, -0.08, 0]));

  b.extras = (ctx) => {
    const l = ctx.attach.lantern;
    const T = ctx.reduced ? 0 : ctx.time;
    l.rotation.x = Math.sin(T * 2.2 + ctx.seed) * 0.08 + ctx.walk * Math.sin(T * 9) * 0.25 + ctx.walk * 0.2;
    l.rotation.z = Math.sin(T * 1.7) * 0.05;
    if (!ctx.reduced) ctx.glow.value *= 0.9 + 0.1 * Math.sin(T * 13) * Math.sin(T * 7.3 + 1);
  };

  b.motion = { ...b.motion, attack: 'thrust', cast: 'hands', shoot: 'throw', cadence: 1.4, stride: 0.38, heavy: 0.3, armSwing: 0.12, lean: 0.05, flare: '#ffd08a', focus: 'lantern' };
}

// ---------------------------------------------------------------- public factories

const BUILDERS: Record<HeroClass, (b: FigureBuilder) => void> = {
  sellsword: buildSellsword,
  runesmith: buildRunesmith,
  ranger: buildRanger,
  arcanist: buildArcanist,
};

export function createHeroRig(cls: HeroClass, opts: RigOptions): Rig {
  const tpl = getTemplate(`hero:${cls}`, opts.quality, BUILDERS[cls]);
  return makeRig(tpl, { ...opts, boss: false }, { kind: 'hero', color: HERO_COLORS[cls] });
}

export function createCompanionRig(opts: RigOptions): Rig {
  const tpl = getTemplate('companion:odo', opts.quality, buildCompanion);
  return makeRig(tpl, { ...opts, boss: false }, { kind: 'companion' });
}
