// Behind the company in the four other lands, in place of the hall: a painted distance (sky, far country and
// what the land is known by), its ground, and a few things standing on it. Made when a land is first shown.
import * as THREE from 'three';
import type { RegionId } from '../content/world/region';
import { rng } from '../lib/math';
import { drawTexture, makeCanvas } from './canvas';
import { mergePlain, plain, scaleUv, xform } from './geometry';
import { barkMaterial, stoneMaterial, woodMaterial } from './materials';
import { COMPANY } from './menuCompany';
import { brokenColumn, type Geo, rock, type TitleKit } from './titleKit';

export type FarLand = Exclude<RegionId, 'vale'>;

/** The painting's size and where its foot is, in world units: painted in the same units, x from its middle and y up from the ground. */
const W = 120;
const H = 46;
const FOOT = -3;
/** How far behind the company it hangs, and the height of the eye: where the horizon lies. */
const BACK = 23;
const HORIZON = 4;

type Ctx = CanvasRenderingContext2D;
type Stops = ReadonlyArray<readonly [at: number, color: string]>;

interface LandSet {
  /** The sky from the horizon up. */
  sky: Stops;
  /** The colour far ground fades to, and the ground's own two. */
  haze: string;
  ground: readonly [string, string];
  /** Sky light and ground light, and the sun or moon: colour, strength and where it comes from. */
  hemi: readonly [string, string, number];
  sun: readonly [string, number, x: number, y: number, z: number];
  paint(g: Ctx, dice: () => number): void;
  stand(kit: TitleKit, group: THREE.Group, dice: () => number): void;
}

// ---------------------------------------------------------------- the painter's hand

const band = (g: Ctx, y0: number, y1: number, stops: Stops) => {
  const fill = g.createLinearGradient(0, y0, 0, y1);
  for (const [at, c] of stops) fill.addColorStop(at, c);
  return fill;
};

/** A soft light round a point. */
function glow(g: Ctx, x: number, y: number, r: number, color: string) {
  const fill = g.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, color);
  fill.addColorStop(1, `${color.slice(0, 7)}00`);
  g.fillStyle = fill;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Heights of a range of hills: a few waves, the shorter the lower; `sharp`: peaks and not backs. */
function range(dice: () => number, amp: number, long: number, sharp: boolean) {
  const waves = [1, 2.1, 4.7, 9.3].map((f) => ({ f: f / long, a: amp / f ** 0.9, p: dice() * 9 }));
  return (x: number) => waves.reduce((y, { f, a, p }) => y + a * (sharp ? 1 - Math.abs(((x * f + p) % 2) + (x * f + p < 0 ? 1 : -1)) : 0.5 + 0.5 * Math.sin((x * f + p) * Math.PI)), 0);
}

function hills(g: Ctx, y0: number, height: (x: number) => number, fill: string | CanvasGradient) {
  g.beginPath();
  g.moveTo(-W / 2, FOOT);
  for (let x = -W / 2; x <= W / 2; x += 0.25) g.lineTo(x, y0 + height(x));
  g.lineTo(W / 2, FOOT);
  g.fillStyle = fill;
  g.fill();
}

const shape = (g: Ctx, fill: string, ...at: ReadonlyArray<readonly [number, number]>) => {
  g.beginPath();
  at.forEach(([x, y]) => g.lineTo(x, y));
  g.fillStyle = fill;
  g.fill();
};

function clouds(g: Ctx, dice: () => number, n: number, color: string, low: number, high: number) {
  for (let i = 0; i < n; i++) {
    const [x, y, w] = [(dice() - 0.5) * W, low + dice() * (high - low), 6 + dice() * 14];
    g.save();
    g.translate(x, y);
    g.scale(1, 0.09);
    glow(g, 0, 0, w, color);
    g.restore();
  }
}

// ---------------------------------------------------------------- what stands on the ground

/** Stones lying about, none before the company. */
function stones(kit: TitleKit, group: THREE.Group, dice: () => number, color: string, n: number, size: number) {
  const parts: Geo[] = [];
  for (let i = 0; i < n; i++) {
    const s = size * (0.35 + dice());
    const side = dice() < 0.5 ? -1 : 1;
    parts.push(plain(rock(Math.floor(dice() * 900)), xform([side * (dice() * 17), s * 0.12, -4 - dice() * 9], [dice(), dice() * 6, dice()], s)));
  }
  put(kit, group, parts, stoneMaterial(color));
}

function put({ own, q }: TitleKit, group: THREE.Group, parts: Geo[], material: THREE.Material) {
  const m = new THREE.Mesh(own(mergePlain(parts)), material);
  m.castShadow = q === 'high';
  m.receiveShadow = true;
  group.add(m);
}

const SETS: Record<FarLand, LandSet> = {
  // the last light over the bay, a lighthouse lit on its head of land
  coast: {
    sky: [[0, '#e0895a'], [0.1, '#a8705f'], [0.28, '#4b5d72'], [0.62, '#22384c'], [1, '#101d2b']],
    haze: '#4c6470',
    ground: ['#5d5a48', '#3e4238'],
    hemi: ['#6f93a8', '#2a2a22', 1.0],
    sun: ['#ffb27c', 1.1, -14, 9, -12],
    paint(g, dice) {
      glow(g, -9, HORIZON + 0.5, 17, '#ffb27099');
      clouds(g, dice, 26, '#f0a07a66', HORIZON + 3, 19);
      g.fillStyle = band(g, HORIZON, FOOT, [[0, '#c08468'], [0.12, '#4f7480'], [0.6, '#24505c'], [1, '#1b3f48']]);
      g.fillRect(-W / 2, FOOT, W, HORIZON - FOOT);
      // the light lies on the water, broken by the swell
      for (let i = 0; i < 420; i++) {
        const y = HORIZON - dice() ** 1.6 * (HORIZON - FOOT);
        const near = (HORIZON - y) / (HORIZON - FOOT);
        g.fillStyle = dice() < 0.5 ? '#ffd0a055' : '#8fc0c844';
        g.fillRect((dice() < 0.5 ? -9 + (dice() - 0.5) * (6 + near * 14) : (dice() - 0.5) * W), y, 0.5 + near * 2.4, 0.04 + near * 0.07);
      }
      const head = range(dice, 2.4, 15, false);
      const cape = (x: number) => Math.max(-9, Math.min(5.2, (x - 7) * 0.6)) + head(x) * Math.min(1, Math.max(0, (x - 6) / 8));
      hills(g, 0, cape, '#1c2c30');
      // the lighthouse and its beam
      const [lx, ly] = [14.5, cape(14.5) - 0.3];
      const ring = (y: number, half: number): Array<readonly [number, number]> => [[lx - half, ly + y], [lx + half, ly + y]];
      const drum = (color: string, y0: number, y1: number) => shape(g, color, ...ring(y0, 0.66 - y0 * 0.05), ...ring(y1, 0.66 - y1 * 0.05).reverse());
      drum('#d8cfc0', 0, 4.2);
      drum('#9c3b2c', 0.9, 1.9);
      drum('#9c3b2c', 2.9, 3.8);
      drum('#ffe7ae', 4.2, 4.95);
      shape(g, '#22343a', ...ring(4.95, 0.6), [lx, ly + 5.8]);
      shape(g, '#ffe7ae30', [lx, ly + 4.6], [lx - 46, ly + 8], [lx - 46, ly + 2]);
      glow(g, lx, ly + 4.6, 4, '#ffdf9acc');
    },
    stand(kit, group, dice) {
      stones(kit, group, dice, '#5c625e', 26, 1.1);
      // mooring posts at the water's edge
      put(kit, group, [-11, -8.7, -6.6, 7.6, 9.9, 12.4].map((x, i) => plain(new THREE.CylinderGeometry(0.2, 0.26, 2.6 + (i % 3) * 0.5, 9), xform([x, 1.1, -5.5 - (i % 2)], [0.05 * (i % 3), 0, 0.06 * ((i % 3) - 1)]))), woodMaterial('dark'));
    },
  },
  // a sun that will not go down, old stones up to their knees in sand
  dunes: {
    sky: [[0, '#ffc874'], [0.14, '#eb9a4e'], [0.36, '#a95f43'], [0.7, '#5a3a45'], [1, '#2c2333']],
    haze: '#d08a4c',
    ground: ['#c08a4c', '#96643a'],
    hemi: ['#e0a878', '#6a4428', 0.85],
    sun: ['#ffc07a', 1.2, 8, 9, -14],
    paint(g, dice) {
      const [sx, sy] = [7, HORIZON + 5.5];
      glow(g, sx, sy, 24, '#ffe2a0aa');
      g.beginPath();
      g.arc(sx, sy, 3, 0, 7);
      g.fillStyle = '#fff1c8';
      g.fill();
      clouds(g, dice, 14, '#ffce9055', HORIZON + 7, 24);
      hills(g, HORIZON - 1, range(dice, 2.6, 13, true), '#b56c43');
      // a stone giant, sitting where a town was
      const [cx, cy, k] = [-13.5, 1.5, 0.62];
      const half = [[4.6, 0], [4.3, 4.6], [2.6, 5.4], [2.8, 9.6], [2.2, 10.6], [0.8, 11], [1.1, 12], [1, 13.4], [0.5, 14]] as const;
      shape(g, '#7c4a38', ...half.map(([x, y]) => [cx - x * k, cy + y * k] as const), ...half.map(([x, y]) => [cx + x * k, cy + y * k] as const).reverse());
      shape(g, '#7c4a38', [16.4, 2], [16.8, 8.6], [17.2, 9.5], [17.6, 8.6], [18, 2]);
      for (const [y, amp, long, light, dark] of [[2.2, 2.2, 21, '#d98f4d', '#8a5238'], [0.4, 2.6, 27, '#c98245', '#75452f'], [-1.6, 2.4, 33, '#b87940', '#80502f']] as const)
        hills(g, y, range(dice, amp, long, false), band(g, y + amp * 1.6, y - 1, [[0, light], [1, dark]]));
    },
    stand(kit, group, dice) {
      stones(kit, group, dice, '#a87a50', 18, 1.0);
      const column = (x: number, z: number, h: number, seed: number, r = 0.75) => plain(scaleUv(brokenColumn(r, h, seed, kit.segs), 2.4, h / 2.2), xform([x, -0.2, z], [0.04, 0, x > 0 ? -0.05 : 0.06]));
      put(kit, group, [column(-10.4, -5.5, 5.6, 9), column(-7.6, -8, 3, 22), column(10.5, -6.5, 6.8, 48), column(13.6, -8.5, 4.2, 61)], stoneMaterial('#b08a60'));
    },
  },
  // the lights of the north over the pass
  rime: {
    sky: [[0, '#7f9fc0'], [0.14, '#4a6a94'], [0.4, '#22395f'], [0.75, '#111f3c'], [1, '#0a1226']],
    haze: '#8fa9c4',
    ground: ['#c9d8e6', '#93a9c2'],
    hemi: ['#8fb0dc', '#5a6a80', 0.95],
    sun: ['#bcd4ff', 0.9, -10, 13, -8],
    paint(g, dice) {
      for (let i = 0; i < 240; i++) {
        g.fillStyle = `rgba(230,240,255,${0.25 + dice() * 0.6})`;
        g.fillRect((dice() - 0.5) * W, 9 + dice() * 30, 0.07, 0.07);
      }
      // curtains of light
      g.globalCompositeOperation = 'lighter';
      for (const [y, tall, color, at] of [[10.5, 9, '#48e0a4', 0.3], [13, 9, '#4aa8d8', 2.1], [9.5, 6, '#7de8b0', 4.2]] as const)
        for (let x = -W / 2; x < W / 2; x += 0.22) {
          const foot = y + Math.sin(x * 0.11 + at) * 3 + Math.sin(x * 0.29 + at * 2) * 1.1;
          const k = 0.07 + 0.24 * Math.max(0, Math.sin(x * 0.17 + at * 3)) * (0.6 + 0.4 * Math.sin(x * 1.7));
          const fill = g.createLinearGradient(0, foot, 0, foot + tall);
          fill.addColorStop(0, `${color}00`);
          fill.addColorStop(0.12, `${color}${Math.round(k * 255).toString(16).padStart(2, '0')}`);
          fill.addColorStop(1, `${color}00`);
          g.fillStyle = fill;
          g.fillRect(x, foot, 0.24, tall);
        }
      g.globalCompositeOperation = 'source-over';
      for (const [y, amp, long, snow, stone] of [[3.4, 3.4, 13, '#a9c0da', '#46618a'], [2.2, 2.3, 9, '#c4d6e8', '#3e5678']] as const)
        hills(g, y, range(dice, amp, long, true), band(g, y + amp * 1.9, y, [[0, snow], [0.5, stone], [1, '#8fa9c4']]));
      hills(g, 0.4, range(dice, 1.6, 25, false), band(g, 3.4, 0, [[0, '#b8cade'], [1, '#93a9c2']]));
      for (let i = 0; i < 90; i++) {
        const [x, h] = [(dice() - 0.5) * W, 1.3 + dice() * 1.8];
        if (Math.abs(x) > 5) for (const k of [0, 0.3, 0.6]) shape(g, '#22384a', [x - h * 0.26 * (1 - k), 1.6 + h * k], [x, 1.6 + h * (k + 0.45)], [x + h * 0.26 * (1 - k), 1.6 + h * k]);
      }
    },
    stand(kit, group, dice) {
      stones(kit, group, dice, '#aebfd2', 20, 1.2);
      const [wood, snow]: [Geo[], Geo[]] = [[], []];
      for (const [x, z, h] of [[-12.5, -5, 7.5], [-9.8, -8, 5.8], [-15.5, -9, 9], [11.2, -5.5, 7], [14, -8.5, 9.4], [8.8, -9.5, 5.4]] as const)
        for (const k of [0, 1, 2, 3]) {
          const [r, y] = [h * 0.25 * (1 - k * 0.21), h * (0.24 + k * 0.2)];
          wood.push(plain(new THREE.ConeGeometry(r, h * 0.34, 9), xform([x, y, z], [0, k, 0])));
          snow.push(plain(new THREE.ConeGeometry(r * 0.8, h * 0.25, 9), xform([x, y + h * 0.075, z], [0, k + 0.4, 0])));
        }
      put(kit, group, wood, kit.own(new THREE.MeshStandardMaterial({ color: '#28443e', roughness: 1 })));
      put(kit, group, snow, kit.own(new THREE.MeshStandardMaterial({ color: '#dbe7f2', roughness: 1 })));
    },
  },
  // under the great trees, where what shines is not the sun
  deep: {
    sky: [[0, '#8fb878'], [0.2, '#5a8a5c'], [0.5, '#2c5642'], [1, '#14302a']],
    haze: '#4c7a58',
    ground: ['#4a5434', '#2f3d28'],
    hemi: ['#8fc890', '#2c3820', 0.85],
    sun: ['#e0f0a8', 1.0, 9, 15, -7],
    paint(g, dice) {
      glow(g, 5, 14, 24, '#d8f0a088');
      // trunk behind trunk, the nearer the darker
      for (const [n, color, r, foot] of [[34, '#5d8a68', 0.7, 3.4], [20, '#3c6650', 1.2, 2], [11, '#254639', 2, 0.4]] as const)
        for (let i = 0; i < n; i++) {
          const x = ((i + dice()) / n - 0.5) * W;
          const w = r * (0.7 + dice() * 0.7);
          const lean = (dice() - 0.5) * 1.6;
          shape(g, color, [x - w * 1.7, foot - 2], [x - w, foot + w * 1.6], [x + lean - w * 0.8, 44], [x + lean + w * 0.8, 44], [x + w, foot + w * 1.6], [x + w * 1.7, foot - 2]);
        }
      // mist about their feet, and light through the leaves
      g.fillStyle = band(g, 7.5, 1, [[0, '#8fc09000'], [1, '#8fc090aa']]);
      g.fillRect(-W / 2, 1, W, 6.5);
      for (let i = 0; i < 9; i++) {
        const x = -26 + i * 6.5 + dice() * 3;
        shape(g, '#e8f8b016', [x + 8, 44], [x + 10.5 + dice() * 2, 44], [x + 1.5, 2], [x - 2.5, 2]);
      }
      hills(g, -0.6, range(dice, 1.7, 19, false), band(g, 3, -1, [[0, '#41603c'], [1, '#2f4530']]));
      for (let i = 0; i < 46; i++) glow(g, (dice() - 0.5) * W, 1 + dice() * 9, 0.35 + dice() * 0.6, i % 3 ? '#c8f08a99' : '#7ae0d099');
    },
    stand(kit, group, dice) {
      stones(kit, group, dice, '#55664a', 16, 1.0);
      const trunk = (x: number, z: number, r: number): Geo[] => [
        plain(scaleUv(new THREE.CylinderGeometry(r * 0.8, r, 22, kit.segs, 1, true), 4, 9), xform([x, 10.5, z])),
        ...[0.4, 1.7, 2.9, 4.1, 5.4].map((a) => plain(scaleUv(new THREE.CylinderGeometry(r * 0.2, r * 0.5, r * 2.6, 8), 1.5, 2), xform([x + Math.cos(a) * r * 1.2, r * 0.35, z + Math.sin(a) * r * 1.2], [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15]))),
      ];
      put(kit, group, [...trunk(-12.6, -6.5, 2.1), ...trunk(12.2, -7.5, 2.5), ...trunk(-19, -10, 2.7)], barkMaterial());
      const caps = [[-9.4, -4.4, 0.55], [-8.6, -4.9, 0.36], [-10.1, -3.8, 0.3], [9, -4.8, 0.6], [9.9, -4.2, 0.38], [8.2, -5.4, 0.3]] as const;
      put(kit, group, caps.map(([x, z, r]) => plain(new THREE.SphereGeometry(r, 14, 7, 0, 7, 0, 1.5), xform([x, r * 1.7, z], [0, 0, 0], [1, 0.75, 1]))), kit.own(new THREE.MeshStandardMaterial({ color: '#78d8c0', emissive: '#48c8a8', emissiveIntensity: 0.9 })));
      put(kit, group, caps.map(([x, z, r]) => plain(new THREE.CylinderGeometry(r * 0.2, r * 0.28, r * 1.9, 8), xform([x, r * 0.9, z]))), kit.own(new THREE.MeshStandardMaterial({ color: '#cfd8b8', roughness: 1 })));
    },
  },
};

/** The land's set, standing behind the company. */
export function addLand(kit: TitleKit, land: FarLand): void {
  const set = SETS[land];
  const dice = rng(land.length * 97 + land.charCodeAt(0));
  const group = new THREE.Group();
  group.position.set(COMPANY.x, 0, COMPANY.z);
  kit.scene.add(group);

  const scale = kit.q === 'high' ? 24 : 16;
  const [canvas, g] = makeCanvas(W * scale, H * scale);
  // world units, y up
  g.setTransform(scale, 0, 0, -scale, (W / 2) * scale, (H + FOOT) * scale);
  g.fillStyle = band(g, HORIZON, FOOT + H, set.sky);
  g.fillRect(-W / 2, FOOT, W, H);
  set.paint(g, dice);
  // the air between: the foot of it all fades towards the ground
  g.fillStyle = band(g, HORIZON, FOOT, [[0, `${set.haze}00`], [0.55, `${set.haze}88`], [1, set.haze]]);
  g.fillRect(-W / 2, FOOT, W, HORIZON - FOOT);
  const back = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(W, H)), kit.own(new THREE.MeshBasicMaterial({ map: kit.tex(canvas), color: '#d2ccd0', fog: false })));
  back.position.set(0, FOOT + H / 2, -BACK);
  group.add(back);

  // the ground, speckled, fading into the air at the painting's foot
  const tex = kit.own(
    drawTexture(256, 256, (c, w, h) => {
      c.fillStyle = set.ground[0];
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        c.fillStyle = `${set.ground[i % 3 ? 1 : 0]}${i % 2 ? '66' : '33'}`;
        c.beginPath();
        c.ellipse(dice() * w, dice() * h, 1 + dice() * 9, 1 + dice() * 4, 0, 0, 7);
        c.fill();
      }
    })
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(W / 7, 60 / 7);
  const floor = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(W, 60).rotateX(-Math.PI / 2)), kit.own(new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })));
  floor.position.z = 30 - BACK;
  floor.receiveShadow = true;
  group.add(floor);

  const [sky, below, share] = set.hemi;
  group.add(new THREE.HemisphereLight(sky, below, share));
  const [color, strength, x, y, z] = set.sun;
  const sun = new THREE.DirectionalLight(color, strength);
  sun.position.set(x, y, z);
  group.add(sun, sun.target);
  set.stand(kit, group, dice);
}

/** The air of a land's set. */
export const landFog = (land: FarLand): THREE.Fog => new THREE.Fog(SETS[land].haze, 14, 48);
