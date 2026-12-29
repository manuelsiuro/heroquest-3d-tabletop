// The Amber Waste (../recipe.ts): gold dunes with sharp crests in the west, a red stepped canyon down the
// middle, and beyond it the pale sands of Dial, whose mirrors hold a second small sun over a tower of glass.

import { REGIONS } from '../../../content/world/regions';
import { rng, smoothstep, vnoise } from '../../../lib/math';
import { tuft } from '../../models/nature';
import type { Quality } from '../../types';
import { SMALL } from '../build';
import { camel } from '../creatures';
import { bothShapes, marram, palm, recoloured, thornbush } from '../flora';
import { mix, sample, UNIT, type Land, type Pt } from '../land';
import { onRoads } from '../life';
import { stroke } from '../paint';
import type { LandRecipe, WonderStage } from '../recipe';
import { tint, type Scenery } from '../scenery';
import { fromAbove, type Plant, type Spot } from '../woods';
import { raisePaleShadows, raiseSun, type Standing } from '../wonders';
import { along, islet, near, placeAt, round, scatter, SHARE, standing, toLine } from './common';
import * as M from './dunesModels';

const { places: P, tracks, sheet } = REGIONS.dunes;

/** The canyon's bed from north to south. */
const BED = sample([[70, -3], [68.4, 8], [68, 16], [67.4, 24], [68, 30], [68.6, 37], [69, 43], [67.4, 50], [P.wyrmtrack.x - 0.6, P.wyrmtrack.y], [62, 65], [59.6, 75]], 60);
/** Where the road goes down into it and comes out again: its walls lie flatter there. */
const RAMPS = [{ x: P.wyrmtrack.x - 7, y: P.wyrmtrack.y - 0.4 }, { x: 74, y: 46.5 }];
const canyon = (x: number, y: number) => (Math.abs(x - 67) > 26 ? 26 : toLine(BED, x, y) + (vnoise(x * 0.3, y * 0.3, 3) - 0.5) * 1.8);
/** 0 in its bed, 1 on its rim; and the same in steps. */
function wall(x: number, y: number): number {
  const ramp = Math.max(...RAMPS.map((r) => near(r, x, y, 7, 0.2)));
  const t = smoothstep(2, mix(4.9, 10.5, ramp), canyon(x, y));
  const s = t * 3;
  return mix((Math.floor(s) + smoothstep(0.5, 1, s - Math.floor(s))) / 3, t, ramp);
}
const [FLOOR, RIM] = [-0.12, 0.6];

const SALT = { x: 21, y: 61.5 };
const salt = (x: number, y: number) => smoothstep(0, 0.22, islet(x, y, SALT, 13.2, 8.4, 0.3));
/** The white city, on ground a little raised. */
const DIAL = { x: 115.6, y: 40.4, rx: 11, ry: 7.4 };
const dial = (x: number, y: number) => 1 - Math.hypot((x - DIAL.x) / DIAL.rx, (y - DIAL.y) / DIAL.ry);
const east = (x: number) => smoothstep(74, 84, x);

/** 0..1: a field of dunes; how high they stand there. */
const sands = (x: number, y: number) => smoothstep(3.5, 8.5, canyon(x, y)) * (1 - salt(x, y)) * mix(1, 0.24 * smoothstep(46, 62, y) + 0.12, east(x));
/** A dune's cut: a long back, a knife's edge, a steep face; crests run from north-west to south-east. */
function crest(s: number): number {
  const t = s - Math.floor(s);
  return t < 0.72 ? (t / 0.72) ** 1.35 : ((1 - t) / 0.28) ** 1.1;
}
function dunesAt(x: number, y: number): number {
  const [across, down] = [(y - x) * 0.7071, (x + y) * 0.7071];
  const bend = vnoise(x * 0.055, y * 0.055, 12) * 1.5 + vnoise(down * 0.11, across * 0.05, 14) * 0.5;
  const big = crest(across * 0.115 + bend) * (0.45 + vnoise(x * 0.07, y * 0.07, 15) * 0.75);
  return big * 0.5 + crest(across * 0.34 + bend * 1.7) * 0.07;
}
/** The dune that sings, north of all roads. */
function singer(x: number, y: number): number {
  const [dx, dy] = [x - (P.singing.x + 0.5), y - (P.singing.y - 4.6)];
  const [u, v] = [(dx + dy * 0.5) / 9.5, (dy - dx * 0.35) / 3.4];
  const body = Math.max(0, 1 - Math.hypot(u, v > 0 ? v * 0.72 : v * 1.5));
  return 1.05 * body ** 0.85;
}

/** Flat-topped red hills: where, how wide, how high. */
const MESAS: ReadonlyArray<readonly [number, number, number, number]> = [
  [59.5, 8, 3.4, 0.5], [56.8, 28.5, 3, 0.42], [61, 23.4, 1.8, 0.3], [58, 46.8, 2.6, 0.36], [74.5, 53.2, 3.1, 0.5], [73.5, 66, 4.6, 0.62], [54, 65.8, 3.4, 0.44], [86.5, 5.6, 4.2, 0.55], [92.8, 9, 2, 0.32], [87, 63.6, 3, 0.4], [104.5, 66.8, 3.8, 0.42], [119, 9.6, 4.6, 0.6], [109.6, 12.6, 2.2, 0.36], [56.6, 14.6, 1.6, 0.28],
];
function mesas(x: number, y: number): number {
  let h = 0;
  for (const [mx, my, r, tall] of MESAS) {
    const e = 1 - Math.hypot(x - mx, (y - my) * 1.15) / r + (vnoise(x * 0.8, y * 0.8, 20) - 0.5) * 0.45;
    if (e > 0) h = Math.max(h, tall * (0.45 * smoothstep(0, 0.16, e) + 0.55 * smoothstep(0.3, 0.46, e)) + 0.04 * vnoise(x, y, 21));
  }
  return h;
}
/** The red wall on the east rim, with one gap in it. */
const GATE = { x: P.sandgate.x + 3.4, y: P.sandgate.y + 0.1 };
const RIDGE: Pt[] = [[82.5, 15.4], [79.6, 20], [GATE.x, GATE.y - 2], [GATE.x, GATE.y + 2], [79.4, 32.4], [82.4, 36]];

function floorAt(x: number, y: number): number {
  const d = canyon(x, y);
  let h = mix(0.3, RIM, smoothstep(17, 6, d)) + (vnoise(x * 0.07, y * 0.07, 2) - 0.5) * 0.12 * smoothstep(6, 12, d);
  h = mix(h, 0.46 + (vnoise(x * 0.09, y * 0.09, 5) - 0.5) * 0.08, smoothstep(76, 92, x));
  h = mix(h, 0.17, salt(x, y));
  h += 0.07 * smoothstep(-0.05, 0.02, dial(x, y));
  return mix(FLOOR + Math.sin(y * 0.4) * 0.02, h, wall(x, y));
}
function reliefAt(x: number, y: number): number {
  const w = wall(x, y);
  const quiet = smoothstep(0, -0.2, dial(x, y));
  return floorAt(x, y) + (sands(x, y) * dunesAt(x, y) + singer(x, y)) * w * quiet + mesas(x, y) * w * quiet + (1 - w) * vnoise(x * 0.9, y * 0.9, 24) * 0.05;
}
const rock = (x: number, y: number) => Math.max(smoothstep(8.5, 5.2, canyon(x, y)), mesas(x, y) > 0.02 ? 1 : 0, smoothstep(2.2, 1.2, toLine(RIDGE, x, y)));

const WELLS = [P.sunfold, P.lanternhalt, P.drywell, P.cistern, P.figgrove, P.dialcourt, P.windcatch, { x: P.noonthrone.x - 3.4, y: P.noonthrone.y + 2.2 }];
const [HW, HH] = [sheet.w / 2, sheet.h / 2];
const at3 = (p: { x: number; y: number }) => `vec2(${((p.x - HW) * UNIT).toFixed(3)}, ${((p.y - HH) * UNIT).toFixed(3)})`;

/** The well that dried up: the ground is dug out for it. */
const PIT = { x: P.drywell.x, y: P.drywell.y - 3, scale: 1.15 };
const digWell = (x: number, y: number) => {
  const d = (Math.max(Math.abs(x - PIT.x), Math.abs(y - PIT.y)) * Math.SQRT2) / (SMALL * 5 * PIT.scale);
  return SMALL * PIT.scale * (M.PIT.deep + 0.15) * smoothstep(M.PIT.wide + 0.45, 2.2, d);
};

// ---------------------------------------------------------------- what it is painted with

function paintUnder(g: CanvasRenderingContext2D, _land: Land, r: () => number) {
  // the salt's plates: seams of white over a grey crust
  const S = 1.15;
  const corner = (i: number, j: number): Pt => {
    const q = rng(i * 733 + j * 91 + 5);
    return [SALT.x + (i + (j % 2) * 0.5 + (q() - 0.5) * 0.5) * S, SALT.y + (j + (q() - 0.5) * 0.45) * S * 0.86];
  };
  for (let i = -13; i < 13; i++)
    for (let j = -11; j < 11; j++) {
      const p = corner(i, j);
      if (salt(...p) < 0.5) continue;
      for (const q of [corner(i + 1, j), corner(i + (j % 2 ? 1 : 0), j + 1)]) {
        if (r() < 0.1) continue;
        stroke(g, [p, [(p[0] + q[0]) / 2 + (r() - 0.5) * 0.2, (p[1] + q[1]) / 2 + (r() - 0.5) * 0.2], q], 0.13, 'rgba(255,255,255,0.95)');
        stroke(g, [p, q], 0.045, 'rgba(150,130,110,0.5)');
      }
    }
  // the river that was: pale braids down the canyon's bed
  for (let k = 0; k < 5; k++) stroke(g, BED.map(([x, y]): Pt => [x + Math.sin(y * 0.33 + k * 1.9) * 1.35, y]), 0.28 + (k % 3) * 0.16, k % 2 ? 'rgba(240,206,160,0.5)' : 'rgba(120,58,34,0.35)');
  // what the wyrm left: a furrow as wide as a road
  const furrow = BED.filter(([, y]) => y > 44 && y < 70).map(([x, y]): Pt => [x + 1.4 + Math.sin(y * 0.9) * 0.9, y]);
  stroke(g, furrow, 1.2, 'rgba(96,44,26,0.5)');
  stroke(g, furrow, 0.75, 'rgba(226,170,116,0.7)');
  for (let i = 0; i < furrow.length - 1; i++) for (let k = 0; k < 4; k++) {
    const [x, y] = [mix(furrow[i][0], furrow[i + 1][0], k / 4), mix(furrow[i][1], furrow[i + 1][1], k / 4)];
    stroke(g, [[x - 0.4, y - 0.1], [x, y + 0.1], [x + 0.4, y - 0.1]], 0.06, 'rgba(96,44,26,0.55)');
  }
  // the floor of Dial, laid in rings
  g.save();
  g.beginPath();
  g.ellipse(DIAL.x, DIAL.y, DIAL.rx * 0.97, DIAL.ry * 0.97, 0, 0, 6.3);
  g.fillStyle = 'rgba(244,234,212,0.95)';
  g.fill();
  g.clip();
  for (let k = 1; k < 24; k++) {
    g.beginPath();
    g.ellipse(P.dialcourt.x, P.dialcourt.y, k * 0.9, k * 0.9, 0, 0, 6.3);
    g.strokeStyle = k % 3 ? 'rgba(190,164,120,0.4)' : 'rgba(176,120,60,0.6)';
    g.lineWidth = k % 3 ? 0.07 : 0.14;
    g.stroke();
  }
  for (let a = 0; a < 24; a++) stroke(g, [[P.dialcourt.x, P.dialcourt.y], [P.dialcourt.x + Math.cos((a / 24) * 6.283) * 24, P.dialcourt.y + Math.sin((a / 24) * 6.283) * 24]], 0.05, 'rgba(190,164,120,0.45)');
  g.restore();
}

// ---------------------------------------------------------------- what stands there

/** Whatever stands in the light of the second sun, for its pale shadow (a land is furnished before its wonders are raised). */
const PALE = new WeakMap<Land, Standing[]>();
/** Every palm. */
function palmsOf(land: Land, builtUp: (x: number, y: number) => boolean): Spot[] {
  const free = (x: number, y: number) => land.road(x, y) > 0.8 && land.place(x, y) > 1.4 && land.river(x, y) > 0.35 && !builtUp(x, y);
  // palms only where water is
  const palms = [[P.sunfold, 26, 3.2, 9], [P.lanternhalt, 6, 5, 8], [P.mirage, 9, 1.6, 4.2], [P.figgrove, 7, 3, 5], [P.windcatch, 7, 2.6, 5], [P.dialcourt, 12, 3, 12]] as const;
  const r = rng(52);
  return palms.flatMap(([p, n, from, to]) => {
    const out: Spot[] = [];
    for (let tries = 0; tries < 400 && out.length < n; tries++) {
      const [a, d] = [r() * 6.283, mix(from, to, r())];
      const [x, y] = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.8];
      if (free(x, y) && canyon(x, y) > 6) out.push({ x, y, s: SMALL * (0.75 + r() * 0.4), turn: r() * 6.283, tone: 0.85 + r() * 0.3 });
    }
    return out;
  });
}

function furnish(on: Scenery): (x: number, y: number) => boolean {
  const { land, put, fire, glow } = on;
  const { take, builtUp } = standing();
  const at = (p: string) => placeAt(on, take, P[p]);
  const free = (x: number, y: number) => !builtUp(x, y) && canyon(x, y) > 6.5;
  /** What the second sun shines on. */
  const pale: Standing[] = [];

  // ---- Sunfold: flat clay houses round a sunk square
  const sun = at('sunfold');
  sun(M.cityWell, -0.4, -1.5, { r: 1.6 });
  sun(M.shadeCloths, 0.6, 1.9, { when: '+built:shadecloth', scale: 0.95, r: 2 });
  round(land, P.sunfold, 19, [3.6, 9], { seed: 14, room: 2.5, road: 1.5, squash: 0.82, fit: free }).forEach(({ x, y, turn }, i) => {
    put(M.clayHouse, x, y, { turn: Math.round(turn / 1.57) * 1.57 + (turn % 0.3), seed: i });
    take(x, y, 1.6);
  });
  // ---- Lanternhalt: a ring of waggons, lanterns on poles
  const halt = at('lanternhalt');
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + 0.25;
    const [dx, dy] = [Math.cos(a) * 4.7, Math.sin(a) * 3.8];
    if (land.road(P.lanternhalt.x + dx, P.lanternhalt.y + dy) > 1.1) halt(M.wagon, dx, dy, { turn: -a + 1.57, seed: i });
    const [lx, ly] = [Math.cos(a + 0.28) * 3.2, Math.sin(a + 0.28) * 2.6];
    if (i % 2) continue;
    halt(M.lampPole, lx, ly, { seed: i, turn: a, r: 0.5 });
    glow(P.lanternhalt.x + lx, P.lanternhalt.y + ly, { color: i % 3 ? '#ffc060' : '#ff8a50', size: 0.42, up: 0.3 });
  }
  halt(M.wellHouse, 0.3, -1.9, { when: '+built:wellhouse', r: 1.4 });
  halt(M.bellFrame, 2.2, 1.7, { when: '+built:duskbell', turn: -0.4, r: 1 });
  fire(P.lanternhalt.x - 1.2, P.lanternhalt.y + 1.4, { size: 0.42, up: 0.02 });
  round(land, P.lanternhalt, 5, [6, 9], { seed: 3, room: 3, road: 1.6, fit: free }).forEach(({ x, y, turn }, i) => (put(M.clayHouse, x, y, { turn, seed: i * 3 }), take(x, y, 1.6)));

  // ---- the chapters
  const up = floorAt(PIT.x, PIT.y) - land.height(PIT.x, PIT.y);
  for (const [kind, when] of [[M.dryPit, '-won:drywell'], [M.greenPit, '+won:drywell']] as const) put(kind, PIT.x, PIT.y, { when, up, scale: PIT.scale });
  take(PIT.x, PIT.y, 3.6);
  const bones = at('bonemarket');
  bones(M.beastBones, 0.6, -2.4, { turn: 0.16, scale: 1.08, r: 3 });
  for (const dx of [-4, 4]) take(P.bonemarket.x + dx, P.bonemarket.y - 2.4, 2.4);
  for (const [dx, dy, turn, nth] of [[-3.4, 0.9, 0.2, 0], [-1.3, 2, 0, 1], [1.9, 1.9, -0.2, 2], [3.7, 0.6, -0.4, 3], [-1.6, -2.2, 0.1, 4], [1.2, -2.6, 0.2, 5]]) {
    if (land.road(P.bonemarket.x + dx, P.bonemarket.y + dy) < 0.7) continue;
    bones(M.awning, dx, dy, { turn, seed: nth, when: nth % 2 ? '-won:bonemarket' : '', r: nth % 2 ? 1 : 1.2 });
    if (nth % 2) bones(M.foldedAwning, dx, dy, { turn: nth, seed: nth, when: '+won:bonemarket', r: 0 });
  }
  const kilns = at('glasskiln');
  for (const [dx, dy, nth] of [[-3.4, -1.6, 0], [-1.2, -2.7, 1], [1.4, -2.9, 2], [3.6, -1.8, 3], [-3, 2.2, 4]]) {
    kilns(M.hotKiln, dx, dy, { seed: nth, turn: -dx * 0.08, when: '-won:glasskiln', r: 1.5 });
    kilns(M.coldKiln, dx, dy, { seed: nth, turn: -dx * 0.08, when: '+won:glasskiln', r: 0 });
    glow(P.glasskiln.x + dx, P.glasskiln.y + dy + 1.2, { color: '#ff8a38', size: 0.36, up: 0.1, day: 0.35, when: '-won:glasskiln' });
  }
  kilns(M.glassHeap, 2.2, 1.7, { seed: 2, r: 0.8 });
  for (const [kind, when] of [[M.shutGate, '-won:sandgate'], [M.openGate, '+won:sandgate']] as const) put(kind, GATE.x, GATE.y, { turn: -0.85, when, scale: 0.98 });
  put(M.gateLamps, GATE.x, GATE.y, { turn: -0.85, when: '+lit:sandgate', scale: 0.98 });
  take(GATE.x, GATE.y, 2.4);
  // the mirrors, all turned to the tower
  let nth = 0;
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 9; i++) {
      const [x, y] = [87.4 + i * 2.15 + (j % 2) * 0.6, 16.6 + j * 2.3];
      if (land.road(x, y) < 1.05 || land.place(x, y) < 1.5 || mesas(x, y) > 0) continue;
      const turn = Math.atan2(P.noonthrone.x - x, P.noonthrone.y - y);
      const third = nth++ % 3 === 1;
      put(M.mirrorUp, x, y, { turn, scale: 1.05, when: third ? '-won:mirrorfield -noon:veiled' : '-noon:veiled' });
      put(M.mirrorVeiled, x, y, { turn, scale: 1.05, seed: nth, when: third ? '-won:mirrorfield +noon:veiled' : '+noon:veiled' });
      if (third) put(M.mirrorDown, x, y, { turn, scale: 1.05, when: '+won:mirrorfield' });
      take(x, y, 0.8);
      pale.push({ x, y, tall: 0.3, wide: 0.17 });
    }
  const tomb = at('stilltomb');
  tomb(M.domedTomb, 0, -2.1, { scale: 1.1, r: 3.4 });
  tomb(M.tombLamp, 0, -2.1, { scale: 1.1, when: '-won:stilltomb', r: 0 });
  glow(P.stilltomb.x, P.stilltomb.y - 0.8, { color: '#7fa8ff', size: 0.6, up: 0.18, day: 0.3, when: '-won:stilltomb' });

  // ---- Dial, white and glass, inside its wall
  at('dialcourt')(M.sundial, 0, -0.2, { scale: 0.95, r: 2.6, up: 0.005 });
  put(M.people, P.dialcourt.x, P.dialcourt.y + 0.4, { when: '+won:dialcourt', scale: 1.1 });
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.283;
    const [x, y] = [DIAL.x + Math.cos(a) * DIAL.rx * 0.985, DIAL.y + Math.sin(a) * DIAL.ry * 0.985];
    if (land.road(x, y) < 1.3) continue;
    put(M.whiteWall, x, y, { turn: -Math.atan2(Math.cos(a) * DIAL.ry, -Math.sin(a) * DIAL.rx), scale: 0.72 });
    take(x, y, 1);
  }
  round(land, { x: DIAL.x + 1, y: DIAL.y }, 34, [1, 10], { seed: 31, room: 1.95, road: 1.25, squash: 0.68, fit: (x, y) => dial(x, y) > 0.16 && Math.hypot(x - P.dialcourt.x, y - P.dialcourt.y) > 3.4 }).forEach(({ x, y }, i) => {
    put(M.whiteHouse, x, y, { seed: i, scale: 0.78, turn: (i % 4) * 1.5708 });
    take(x, y, 1.3);
    pale.push({ x, y, tall: 0.2 + (i % 4) * 0.06, wide: 0.27 });
  });
  const throne = at('noonthrone');
  throne(M.glassTower, 0, -2.2, { scale: 1.2, r: 3 });
  throne(M.lightWell, -3.4, 2.2, { when: '+noon:turned', r: 1.2 });
  glow(P.noonthrone.x - 3.4, P.noonthrone.y + 2.2, { color: '#ffe6a0', size: 1.1, up: 0.2, day: 0.6, when: '+noon:turned' });

  // ---- side quests, and what lies by the way
  const jack = at('jackals');
  jack(M.waterCart, 1.4, -1.6, { scale: 1.1 });
  for (let i = 0; i < 5; i++) for (const s of [-0.09, 0.09]) glow(P.jackals.x - 3 + i * 1.5 + s, P.jackals.y - 3.4 - Math.sin(i * 2) * 0.9, { color: '#d8ff7a', size: 0.07, up: 0.1, when: '-won:jackals' });
  for (let i = 0; i < 26; i++) {
    const [x, y] = [SALT.x - 9 + (i % 9) * 2.3, SALT.y - 4 + Math.floor(i / 9) * 3.6 + Math.sin(i) * 0.5];
    if (salt(x, y) > 0.8 && land.road(x, y) > 0.7) put(M.saltPost, x, y, { seed: i, turn: 0.2 });
  }
  at('wyrmtrack')(M.sloughedSkin, 1.2, -2.8, { turn: 1.1, when: '+won:wyrmtrack', r: 0 });
  at('stargazer')(M.starTower, -0.2, -1.9, { scale: 1.1, r: 2 });
  put(M.starLamp, P.stargazer.x - 0.2, P.stargazer.y - 1.9, { scale: 1.1, when: '+won:stargazer' });
  glow(P.stargazer.x - 0.1, P.stargazer.y - 1.7, { color: '#ffd890', size: 0.55, up: 0.68, when: '+won:stargazer' });
  at('windcatch')(M.windTowers, 0.2, -1.8, { r: 2.4 });
  round(land, P.windcatch, 4, [3, 5], { seed: 8, room: 2.6, road: 1.5, fit: free }).forEach(({ x, y, turn }, i) => (put(M.clayHouse, x, y, { turn, seed: i * 2 + 1 }), take(x, y, 1.6)));
  at('colossus')(M.stoneGiant, -0.4, -2.2, { scale: 1.12, turn: 0.15, r: 3.2 });
  at('colossus')(M.bigToe, 5.6, 2.1, { turn: -0.3, r: 1.2 });
  at('gnomon')(M.fallenPointer, 0.4, -1.9, { turn: 0.22, r: 3 });
  at('cistern')(M.cisternSteps, 0, -1.5, { scale: 1.1, r: 2 });

  // lamps along the dune roads; tufts round every well once the light falls into one
  for (const [track, line] of land.roads) if (track.land === 'dunes' && !track.path && line[0][0] < 60) along(line, 3.4, 0.75, 1.8, (x, y) => (put(M.wayLamp, x, y, { when: '+built:waylamps' }), glow(x, y, { color: '#ffc878', size: 0.34, up: 0.26, when: '+built:waylamps' })));
  WELLS.forEach((w, k) => {
    const r = rng(k + 40);
    for (let i = 0; i < 16; i++) {
      const [a, d] = [r() * 6.28, 1.6 + r() * 3.6];
      const [x, y] = [w.x + Math.cos(a) * d, w.y + Math.sin(a) * d * 0.8];
      if (land.road(x, y) > 0.6 && canyon(x, y) > 4) put(M.greenTuft, x, y, { seed: i, scale: 0.7 + r() * 0.5, when: '+noon:turned' });
    }
  });
  pale.push({ x: P.stilltomb.x, y: P.stilltomb.y - 2.1, tall: 0.42, wide: 0.4 }, { x: P.dialcourt.x, y: P.dialcourt.y, tall: 0.2, wide: 0.1 });
  for (const { x, y, s } of palmsOf(land, builtUp)) if (x > 88) pale.push({ x, y, tall: s * 3, wide: 0.12 });
  PALE.set(land, pale);
  return builtUp;
}

// ---------------------------------------------------------------- what grows there

function grow(land: Land, quality: Quality, builtUp: (x: number, y: number) => boolean): Plant[] {
  const many = SHARE[quality];
  const groves = palmsOf(land, builtUp);
  const free = (x: number, y: number) => land.road(x, y) > 0.8 && land.place(x, y) > 1.4 && land.river(x, y) > 0.35 && !builtUp(x, y);
  const figs = Array.from({ length: 13 }, (_, i) => ({ x: P.figgrove.x + Math.cos(i * 2.4) * (1.8 + i * 0.21), y: P.figgrove.y + Math.sin(i * 2.4) * (1.6 + i * 0.16), s: SMALL * (0.85 + (i % 3) * 0.12), turn: i, tone: 0.95 })).filter(({ x, y }) => land.road(x, y) > 0.7 && land.river(x, y) > 0.5);
  const dry = scatter(land, 61, Math.round(2600 * many), (x, y) => (free(x, y) && salt(x, y) < 0.1 && dial(x, y) < 0 ? (0.12 + smoothstep(0.55, 0.75, vnoise(x * 0.18, y * 0.18, 60)) * 0.5) * (1 - east(x) * 0.6) : 0), [0.45, 0.85]);
  const bleached = scatter(land, 62, Math.round(6500 * many), (x, y) => (free(x, y) && salt(x, y) < 0.1 && dial(x, y) < 0 ? smoothstep(0.5, 0.7, vnoise(x * 0.14, y * 0.14, 63)) * 0.55 * (1 - east(x) * 0.6) + near(P.sunfold, x, y, 11) * 0.4 + near(P.figgrove, x, y, 7) * 0.8 : 0), [0.45, 0.85]);
  const stones = scatter(land, 64, 6500, (x, y) => (free(x, y) && dial(x, y) < 0 ? (smoothstep(8, 5, canyon(x, y)) * 0.2 + (rock(x, y) > 0.5 ? 0.08 : 0.004)) * (1 - salt(x, y)) : 0), [0.06, 0.24], [0.75, 0.4]);
  const lush = scatter(land, 65, Math.round(9000 * many), (x, y) => (land.road(x, y) > 0.5 && !builtUp(x, y) ? near(P.mirage, x, y, 4.2) * 0.9 + near(P.figgrove, x, y, 4.5) * 0.8 : 0), [0.5, 0.9]);
  const stone = () => fromAbove(tint(M.redRock(9), '#b4623a', '#7a3a22'), -0.2);
  const fig: [number, number, number] = [0.8, 0.95, 0.75];
  return [
    { ...bothShapes(palm(4), palm(4, true)), spots: groves },
    { ...bothShapes(recoloured('oak', fig), recoloured('oak', fig, true)), spots: figs },
    { near: thornbush(3), spots: dry },
    { near: marram(8, '#e0c88a', '#a8854c'), spots: quality === 'low' ? [] : bleached, small: true },
    { near: tuft(9, '#a8c060', '#5f7a34').scale(0.7, 0.8, 0.7), spots: quality === 'low' ? [] : lush, small: true },
    { near: stone(), far: stone(), spots: stones },
  ];
}

// ---------------------------------------------------------------- its lights

/** How bright the second sun is: whole, behind its cloths, or gone. */
const second = (facts: readonly string[]) => (facts.includes('noon:broken') || facts.includes('noon:turned') ? 0 : facts.includes('noon:veiled') ? 0.45 : 1);

export const DUNES_LAND: LandRecipe = {
  id: 'dunes',
  sheet,
  places: P,
  tracks,
  told: ['lit:sandgate', 'noon:broken', 'noon:veiled', 'noon:turned'],
  via: {
    'glasskiln-lanternhalt': [[62.6, 38.9], [68, 40], [74, 41.2]],
    'bonemarket-wyrmtrack': [[56, 56.3], [61.5, 56.2]],
    'wyrmtrack-lanternhalt': [[67.4, 51.5], [70.4, 47.6], [76, 45]],
    'lanternhalt-sandgate': [[79.6, 38.5], [76.4, 33]],
    'sandgate-stargazer': [[75.4, 21.5], [76.6, 15.5]],
    'sandgate-mirrorfield': [[GATE.x, GATE.y], [85, 27.8]],
    'colossus-cistern': [[56.4, 20.6], [61.5, 18]],
  },
  spans: [{ from: [62.9, 38.95], to: [73.7, 41.15], kind: 'rope' }],

  floor: floorAt,
  relief: reliefAt,
  mountain: rock,
  nature: (x, y) => [rock(x, y), Math.max(sands(x, y) * wall(x, y), singer(x, y) > 0 ? 1 : 0) - salt(x, y)],
  pools: [
    { x: P.mirage.x - 2, y: P.mirage.y - 1.7, r: 1.5, ragged: 0.5, deep: '#7a5ac8', shallow: '#7ff0e0' },
    { x: P.figgrove.x - 0.6, y: P.figgrove.y - 1, r: 0.55, ragged: 0.15, deep: '#2f7f86', shallow: '#8fd0c0' },
    { x: P.sunfold.x + 2.9, y: P.sunfold.y - 2.6, r: 0.85, ragged: 0.2, deep: '#2f7f86', shallow: '#8fd0c0' },
  ],
  crests: true,
  sculpt: (x, y, ground, { any }) => {
    const h = near(PIT, x, y, 5) > 0 ? mix(ground, floorAt(x, y), smoothstep(5, 4, Math.hypot(x - PIT.x, y - PIT.y))) - digWell(x, y) : ground;
    const e = smoothstep(2, 1.1, toLine(RIDGE, x, y) + (vnoise(x * 0.9, y * 0.9, 30) - 0.5) * 1.1);
    return e > 0 && canyon(x, y) > 5 ? h + 0.62 * e * smoothstep(1.1, 1.7, any) * (0.8 + vnoise(x * 0.4, y * 0.4, 31) * 0.4) : h;
  },

  tones: {
    base: '#dca052',
    over: [
      ['#e8b868', (_l, x, y) => smoothstep(0.35, 0.75, vnoise(x * 0.1, y * 0.1, 33)) * 0.75],
      ['#c98440', (_l, x, y) => smoothstep(0.55, 0.8, vnoise(x * 0.16, y * 0.16, 34)) * 0.5],
      ['#d9b67c', (_l, x) => east(x) * 0.82],
      ['#e6cc98', (_l, x, y) => east(x) * smoothstep(0.45, 0.7, vnoise(x * 0.13, y * 0.13, 35)) * 0.7],
      ['#efe9de', (_l, x, y, n) => salt(x, y) * (0.86 + n * 0.14)],
      ['#d9cbb8', (_l, x, y) => salt(x, y) * smoothstep(0.5, 0.75, vnoise(x * 0.3, y * 0.3, 36)) * 0.6],
      ['#b8623a', (_l, x, y, n) => Math.min(1, rock(x, y) * 1.1) * (0.72 + n * 0.28)],
      ['#d49a68', (_l, x, y) => (1 - wall(x, y)) * 0.75],
      ['#8f93b4', (_l, x, y, n) => near(P.stilltomb, x, y, 6.5, 0.35) * (0.6 + n * 0.3)],
      ['#8fa050', (_l, x, y, n) => Math.max(near(P.mirage, x, y, 4.4), near(P.figgrove, x, y, 5.6), near(P.sunfold, x, y, 10, 0.3) * 0.45) * (0.5 + n * 0.5)],
    ],
  },
  roads: { edge: 'rgba(120,70,30,0.4)', bed: '#e8c88e', worn: 'rgba(250,232,190,0.6)', trodden: '226,186,128' },
  paintUnder,
  untrodden: (x, y) => salt(x, y) > 0.5 || dial(x, y) > 0,
  skin: /* glsl */ `
        // red stone in level beds, each as old as the canyon is deep
        float bed = vnoise(vec2(vAt.y * 34.0 + n * 0.9, vAt.x * 0.35 + vAt.z * 0.2));
        float thin = vnoise(vec2(vAt.y * 95.0, 3.0 + vAt.x * 0.2));
        vec3 rock = mix(vec3(0.30, 0.085, 0.040), vec3(0.62, 0.255, 0.115), bed);
        rock = mix(rock, vec3(0.80, 0.52, 0.30), smoothstep(0.62, 0.78, thin) * 0.55);
        float bare = smoothstep(0.93, 0.74, up + (n - 0.5) * 0.1) * smoothstep(0.15, 0.5, vNature.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, bare);
        // dunes: the wind's ripples across them, the steep side warm, the crest pale
        float d = clamp(vNature.y, 0.0, 1.0) * (1.0 - bare);
        float wind = dot(vAt.xz, vec2(-31.0, 24.0)) + vnoise(at * 1.6) * 7.0;
        diffuseColor.rgb *= 1.0 + d * 0.085 * sin(wind) * (0.4 + 0.6 * vnoise(at * 0.8));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.90, 0.66, 0.50), d * smoothstep(0.93, 0.78, up));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.10, 1.02), d * smoothstep(0.4, 0.75, vAt.y));
        // once the noon is a well of light, green comes to all the others
        if (uMood.y > 0.01) {
          float green = 0.0;
${WELLS.map((w) => `          green = max(green, smoothstep(1.25, 0.2, distance(vAt.xz, ${at3(w)}) + (n - 0.5) * 0.5));`).join('\n')}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.27, 0.06) * (0.7 + n * 0.7), green * uMood.y * 0.85);
        }`,
  // the second sun lies over the eastern sands in rays, by day and by night
  shine: /* glsl */ `
        vec2 toSun = vAt.xz - ${at3({ x: P.noonthrone.x, y: P.noonthrone.y - 2 })};
        float far_ = length(toSun);
        float ray_ = 0.55 + 0.45 * vnoise(vec2(atan(toSun.y, toSun.x) * 9.0, 2.0 + uTime * 0.03));
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0, 0.9, 0.66), vec3(0.95, 0.88, 0.8), uNight) * uMood.x * (0.16 + 0.35 * uNight + 0.15 * uGlow) * ray_ * smoothstep(9.0, 0.5, far_) * gHid;
        // the storm: veils of sand that run low over the ground
        vec2 blow = vec2(vAt.x * 0.55 - uTime * 1.3, vAt.z * 1.9 + sin(vAt.x * 0.8 + uTime * 0.2) * 0.35);
        float veil_ = smoothstep(0.42, 0.78, vnoise(blow) * 0.62 + vnoise(blow * vec2(2.3, 3.7) - vec2(uTime * 0.9, 0.0)) * 0.38);
        totalEmissiveRadiance += (uSkyCol * 0.5 + uSunCol * 0.35) * vec3(1.0, 0.8, 0.52) * (0.12 + veil_ * 0.75) * uSnow * gHid;`,
  mood: (facts) => [second(facts), facts.includes('noon:turned') ? 1 : 0],

  seams: [44, 84],
  furnish,
  grow,
  raise: (on: WonderStage) => {
    const sun = { x: P.noonthrone.x, y: P.noonthrone.y - 2.2, up: 2.12 };
    const both = [raiseSun(on, sun, second), raisePaleShadows(on, sun, PALE.get(on.land) ?? [], second)];
    return { stage: (facts) => both.forEach((w) => w.stage?.(facts)) };
  },
  life: {
    flocks: [
      { over: 'bonemarket', dx: 0, dy: -2, n: 7, wide: 1, high: 1.5, size: 0.11, color: '#3a2a24' },
      { over: 'wyrmtrack', dx: 1, dy: 3, n: 4, wide: 1.2, high: 1.6, size: 0.11, color: '#3a2a24' },
      { over: 'sunfold', dx: 0, dy: 0, n: 9, wide: 1.1, high: 0.8, size: 0.055, color: '#e8e4dc' },
      { over: 'dialcourt', dx: 5, dy: 0, n: 9, wide: 1.2, high: 0.9, size: 0.055, color: '#ffffff' },
      { over: 'windcatch', dx: 0, dy: -1, n: 6, wide: 0.7, high: 1, size: 0.05, color: '#5a4a5c' },
    ],
    travellers: [{ model: camel, size: 0.13, shade: [1.6, 3], speed: 0.8, halt: 0.13, aside: 0.17, who: (land) => onRoads(land, 0.161, [{ a: 'sandgate', b: 'mirrorfield', when: 'won:sandgate' }], (t) => !t.path) }],
    herds: [
      {
        model: camel,
        shade: [1.5, 2.6],
        roam: 0.3,
        who: (_land, r) => ([['sunfold', -5.6, 5.8], ['sunfold', -4.4, 6.6], ['lanternhalt', 6.4, 2.6], ['lanternhalt', 7.4, 1.2], ['lanternhalt', 6.9, 3.9], ['bonemarket', 5.6, 2.6], ['bonemarket', 6.4, 1.4]] as const).map(([p, dx, dy]) => ({ x: P[p].x + dx, y: P[p].y + dy, a: r() * 6, s: 0.13, seen: p })),
      },
    ],
    sitters: [],
  },
  falling: [
    // sand off the crests all day, and a storm of it when the rest of the world has rain
    { many: 700, few: 160, share: (l, x, y) => (wall(x, y) > 0.9 ? sands(x, y) * smoothstep(0.1, 0.35, l.height(x, y) - floorAt(x, y)) : 0), colors: ['#ffe2a8', '#f0c070'], size: [0.013, 0.013], rate: 0.32, high: 0.1, side: 1.5, sway: [0.05, 1.6], when: 'always' },
    { many: 3000, few: 700, share: () => 1, colors: ['#fff2d4', '#ffd698'], size: [0.022, 0.03], rate: 0.5, high: 0.6, side: 4.5, sway: [0.12, 2.2], when: 'snow' },
  ],

  hours: [
    { key: '#ffc890', keyI: 3, sky: '#d8dcec', ground: '#a07048', hemi: 1.1, from: [8, 3.6, 2.6], room: '#1c1510', glow: 0.25, awake: 1 },
    { key: '#fff2d6', keyI: 3.1, sky: '#dfe8f2', ground: '#b88c5c', hemi: 1.15, from: [-6, 7.4, 2.6], room: '#221a12', glow: 0, awake: 0.7 },
    { key: '#ffa676', keyI: 2.7, sky: '#b49cd4', ground: '#8a5c5c', hemi: 1.6, from: [-8, 4, 3.6], room: '#180e14', glow: 0.85, awake: 1 },
    { key: '#94a8ff', keyI: 1.6, sky: '#4c5aa8', ground: '#30264c', hemi: 1.35, from: [4.5, 7, 3], room: '#06060f', glow: 1, awake: 0.25 },
  ],
  skies: {
    clear: { snow: 0, shade: 0 },
    mist: { sun: 1, hemi: 1, grey: 0, mist: 0, snow: 0 },
    snow: { sun: 1, hemi: 1, grey: 0, mist: 0, snow: 0, shade: 0 },
    rain: { sun: 0.62, hemi: 1.08, grey: 0.1, rain: 0, mist: 0.7, snow: 1, shade: 0 },
  },
  wool: { bank: '#ecdcc0', mist: '#e8c48c' },
  sight: (seen) => (seen.includes('sandgate') ? [[GATE.x, GATE.y]] : []),
  table: { layers: [[0, '#d89c50'], [0.08, '#c07a40'], [0.3, '#a04c2c'], [0.55, '#7e3824'], [1, '#4e2418']], frame: 'light' },
};
