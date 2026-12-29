// The White Marches (../recipe.ts): a glacier with a blue wall for a brink, a fjord frozen with its ships
// in it, black pines under snow, and one small place of warm water. What the story ends in thaws it.

import { REGIONS } from '../../../content/world/regions';
import { rng, smoothstep, vnoise } from '../../../lib/math';
import { boulder, tuft } from '../../models/nature';
import type { Quality } from '../../types';
import { SMALL } from '../build';
import { dog, reindeer, sledge, whiteStag } from '../creatures';
import { bothShapes, cushion, recoloured, snowPine, stump } from '../flora';
import { bump, mix, ridges, sample, type Land, type Pt } from '../land';
import { onRoads } from '../life';
import { stroke } from '../paint';
import type { LandRecipe, WonderStage } from '../recipe';
import type { Phase, Scenery } from '../scenery';
import { fromAbove, type Plant } from '../woods';
import { raiseAurora, raiseBeams } from '../wonders';
import { along, apart, hidesNothing, inside, near, placeAt, round, scatter, standing, toLine } from './common';
import * as M from './rimeModels';

const { places: P, tracks, sheet } = REGIONS.rime;

/** Its winter lies on it, or the ground is bare of snow in the south at least. */
const WHITE: Phase = '-winter:opened -winter:shared';
const GREEN: Phase = '+winter:opened|+winter:shared';

// ---------------------------------------------------------------- the lie of the land

/** The fjord: a wedge of ice, open to the south-east. */
const FJORD: Pt[] = [
  [57.4, 39.6], [P.farcamp.x + 1, P.farcamp.y + 3], [70, 39.6], [84, 38.4], [96, 36.8], [106, 38.6], [113, 39.6], [120, 38.6], [140, 41], [140, 84], [108.5, 78],
  [106.6, 68.5], [P.amberlake.x + 4.6, P.amberlake.y + 1.4], [P.amberlake.x + 2.6, P.amberlake.y - 3.2], [P.amberlake.x - 3, P.amberlake.y - 2.8], [92, 61.6], [88, 60.2], [80, 58], [74, 58.8], [67, 57], [P.dryquay.x + 0.5, P.dryquay.y - 2.6], [58.6, 51], [56.6, 46],
];
/** The glacier's brink, and all that lies behind it. */
const BRINK: Pt[] = [
  [6, 21], [18, 20.4], [27, 20], [P.wolfpass.x - 1.6, P.wolfpass.y - 2.6], [P.wolfpass.x + 1.6, P.wolfpass.y - 3], [35, 20.8], [41, 21], [P.icenave.x - 2.2, P.icenave.y + 1.6], [P.icenave.x + 2.2, P.icenave.y + 1.4], [51, 18.6], [57, 17], [64, 15.4],
  [P.runerow.x - 4, P.runerow.y - 4.4], [P.runerow.x - 0.6, P.runerow.y - 3.4], [77, 17.4], [83, 17.8], [92, 15.4], [101, 16], [103, 8], [101, -6], [7, -6],
];
const RIVER = sample([[29.4, 27.6], [24.4, 30.4], [21, 34], [P.stillmill.x + 2.2, P.stillmill.y + 0.6], [16.6, 44], [15.6, 51], [15.4, 59], [12.6, 66], [11.6, 75]], 90);
const GORGE = sample([[P.hotspring.x + 0.6, P.hotspring.y + 2.8], [P.trollbridge.x - 1.4, 36], [P.trollbridge.x, 39.4], [P.trollbridge.x, P.trollbridge.y + 2.8], [51, 47.6], [59, 46.6]], 70);
const RIDGES: ReadonlyArray<{ line: Pt[]; wide: number; tall: number }> = [
  { line: [[80, 14], [P.skywatch.x + 2, P.skywatch.y - 2], [94, 15.6], [99.6, 22], [103, 28], [106, 31.6]], wide: 6.6, tall: 1 },
  { line: [[P.winterkeep.x - 4, 30.6], [P.winterkeep.x + 2, 28], [120, 30], [130, 33]], wide: 6.4, tall: 0.72 },
  { line: [[112, 3], [120, 9], [125, 18], [132, 24]], wide: 7, tall: 0.92 },
  { line: [[-3, 36], [6, 34.6], [13, 31]], wide: 4.6, tall: 0.62 },
  { line: [[23, 34], [30.4, 32.6], [38, 33.4], [40, 37.6]], wide: 5, tall: 0.7 },
  { line: [[P.snowgate.x + 6.6, P.snowgate.y - 0.4], [44.4, 48], [48.6, 53.4]], wide: 4.2, tall: 0.5 },
  { line: [[20.4, 44.6], [24.6, 47.6], [P.snowgate.x - 6, P.snowgate.y + 0.6]], wide: 3.8, tall: 0.5 },
  { line: [[53, 25], [60, 26.4], [66, 26]], wide: 4.4, tall: 0.6 },
  { line: [[82, 27.6], [90, 30.6]], wide: 5, tall: 0.62 },
];
const TARN = { x: P.witchlights.x + 0.6, y: P.witchlights.y - 3.1 };

const fjord = (x: number, y: number) => (y < 35 || x < 54 ? -9 : inside(FJORD, x, y) + (vnoise(x * 0.4, y * 0.4, 3) - 0.5) * 1.5);
const glacier = (x: number, y: number) => (y > 26 ? -9 : inside(BRINK, x, y) + (vnoise(x * 0.45, y * 0.45, 5) - 0.5) * 1.3);
/** Tiles to the open sea in the far east. */
const open = (x: number, y: number) => 119 + (vnoise(y * 0.22, 1, 7) - 0.5) * 7 - x + (y < 46 ? (46 - y) * 0.7 : 0);
const ICE = -0.02;
const SEA = -0.045;

/** What rises from the lowland, but for the ranges: `steep`: how many tiles the glacier's brink takes. */
function lowAt(x: number, y: number, steep: number): number {
  const f = fjord(x, y);
  if (f > 0) return mix(ICE, -0.3, smoothstep(0.8, -0.8, open(x, y)));
  const north = smoothstep(50, 36, y);
  let h = 0.16 + vnoise(x * 0.07, y * 0.07, 2) * 0.16 + north * 0.14;
  // cliffs of the fjord, highest under the keep
  const cliff = mix(0.1, 0.42, north) + bump(x, y, P.winterkeep.x, P.winterkeep.y, 14) * 0.34 - near(P.dryquay, x, y, 6) * 0.14 - near(P.farcamp, x, y, 6) * 0.2;
  h += cliff * smoothstep(9, 1.5, -f);
  h = mix(ICE + 0.01, h, smoothstep(0, mix(2.6, 1.1, north), -f));
  const g = glacier(x, y);
  if (g > -0.4) h += 0.6 * smoothstep(-0.4, steep, g) + 0.4 * smoothstep(1, 13, g) ** 0.8;
  return h;
}
const floorAt = (x: number, y: number) => {
  const h = lowAt(x, y, 4.6);
  const d = toLine(RIVER, x, y);
  // the river lies in a shallow bed of its own; the warm basin is level
  return mix(mix(h - 0.09, h, smoothstep(0.9, 2.6, d)), 0.34, near(P.hotspring, x, y, 5.6, 0.6));
};
function peaks(x: number, y: number): number {
  let h = 0;
  for (const { line, wide, tall } of RIDGES) {
    const d = toLine(line, x, y) + (vnoise(x * 0.34, y * 0.34, 10) - 0.35) * wide * 0.7;
    if (d < wide) h = Math.max(h, tall * (1 - Math.max(0, d) / wide) * (0.22 + ridges(x, y, 0.17, 9, 3) * 1.55));
  }
  return h;
}
function reliefAt(x: number, y: number): number {
  const f = fjord(x, y);
  if (f > 0) return floorAt(x, y) + Math.max(0, vnoise(x * 0.9, y * 0.5, 18) - 0.72) * 0.16 * smoothstep(0, 3, open(x, y));
  const g = glacier(x, y);
  const quiet = smoothstep(0.6, 3.2, toLine(RIVER, x, y)) * (1 - near(P.hotspring, x, y, 7)) * smoothstep(0, 1.6, -f);
  let h = lowAt(x, y, 0.9) + (peaks(x, y) + ridges(x, y, 0.09, 11, 3) * 0.1) * quiet * (g > 0 ? smoothstep(6, -1, g) * 0.35 + (x > 78 ? 0.65 : 0) : 1);
  if (g > 0) h += (vnoise(x * 0.5, y * 0.5, 13) - 0.5) * 0.09 + smoothstep(1, 4, g) * ridges(x, y, 0.13, 14, 2) * 0.12;
  return mix(floorAt(x, y), h, Math.max(quiet, smoothstep(-1, 1, g)));
}
const slate = (x: number, y: number) => Math.max(smoothstep(0.12, 0.3, peaks(x, y)), smoothstep(3.4, 0.6, -fjord(x, y)) * (fjord(x, y) < 0.3 ? 1 : 0));

/** Where the ground is warm: springs, a den, a lake of summer. */
const WARM = [{ ...P.hotspring, r: 1.35 }, { ...P.denhollow, r: 0.5 }];
const [HW, HH] = [sheet.w / 2, sheet.h / 2];
const at3 = (x: number, y: number) => `vec2(${((x - HW) * 0.2).toFixed(3)}, ${((y - HH) * 0.2).toFixed(3)})`;

// ---------------------------------------------------------------- what it is painted with

function paintUnder(g: CanvasRenderingContext2D, land: Land, r: () => number) {
  // the troll's gorge has a dark floor; the river's ice is blue at its seams
  for (const [w, c] of [[2.1, 'rgba(150,204,232,0.85)'], [1.1, 'rgba(104,172,214,0.55)']] as const) stroke(g, RIVER, w, c);
  for (let i = 4; i < RIVER.length - 4; i += 4) stroke(g, [RIVER[i], [RIVER[i][0] + (r() - 0.5) * 1.3, RIVER[i][1] + 0.6 + r()]], 0.07, 'rgba(60,116,164,0.7)');
  // crevasses: long blue cracks across the ice's way, near its brink
  for (let n = 0; n < 260; n++) {
    let [x, y] = [4 + r() * 100, r() * 22];
    const deep = glacier(x, y);
    if (deep < 1.4 || deep > 10 || land.road(x, y) < 1.6 || land.place(x, y) < 5 || vnoise(x * 0.16, y * 0.16, 16) < 0.42) continue;
    const line: Pt[] = [[x, y]];
    let way: Pt = [0, 0];
    for (let i = 0; i < 12 + r() * 16; i++) {
      const [gx, gy] = [glacier(x + 0.4, y) - glacier(x - 0.4, y), glacier(x, y + 0.4) - glacier(x, y - 0.4)];
      const len = Math.hypot(gx, gy) || 1;
      const next: Pt = [-gy / len, gx / len];
      // (it ends where the brink turns a corner)
      if (i && next[0] * way[0] + next[1] * way[1] < 0.75) break;
      way = next;
      [x, y] = [x + way[0] * 0.32, y + way[1] * 0.32 + (r() - 0.5) * 0.12];
      if (land.road(x, y) < 1.1 || land.place(x, y) < 4.6 || glacier(x, y) < 0.8) break;
      line.push([x, y]);
    }
    if (line.length < 6) continue;
    // (wide in their middle, thin at both ends)
    stroke(g, line, 0.42, 'rgba(150,208,236,0.5)');
    line.forEach((p, i) => i && stroke(g, [line[i - 1], p], 0.34 * Math.sin((i / line.length) * Math.PI) ** 0.7 * (0.8 + r() * 0.3), i % 2 ? 'rgba(20,86,146,0.9)' : 'rgba(30,108,170,0.9)'));
  }
  // trampled snow and old ash round where people live
  for (const [p, rad] of [[P.hearthhold, 8], [P.farcamp, 5]] as const) {
    const grad = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
    grad.addColorStop(0, 'rgba(176,166,152,0.55)');
    grad.addColorStop(1, 'rgba(176,166,152,0)');
    g.fillStyle = grad;
    g.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2);
  }
  // sledge tracks beside every road over the ice
  for (const [track, line] of land.roads) if (track.land === 'glacier') for (const s of [-0.5, -0.34, 0.36, 0.5]) stroke(g, line.map(([x, y], i): Pt => [x + s * 0.7 + Math.sin(i * 0.3 + s * 9) * 0.12, y + s]), 0.07, 'rgba(58,92,136,0.7)');
}

// ---------------------------------------------------------------- what stands there

/** Somewhere to light a pole or set a stake: what crosses ice. */
const icy = (x: number, y: number) => fjord(x, y) > 0.5 || glacier(x, y) > 0.3;
const SHIPS: ReadonlyArray<readonly [number, number, number]> = [[0.6, -3.4, 0.25], [-5.4, -1.6, -0.5], [-4.6, 3.4, 0.9], [2.2, 4.6, -0.15], [6.6, 2, 0.6], [7.2, -3.6, -0.35], [12.2, 5.4, 1.1], [-9.6, 4.2, 0.1], [13.4, -1.2, 0.35]];

function furnish(on: Scenery): (x: number, y: number) => boolean {
  const { land, put, fire, glow } = on;
  const { take, builtUp } = standing();
  const at = (p: string) => placeAt(on, take, P[p]);
  /** The same thing under snow, and bare. */
  const both = (kind: (green: boolean) => Parameters<Scenery['put']>[0], x: number, y: number, o: Parameters<Scenery['put']>[3] & { r?: number }, when = '') => {
    const [cold, warm] = [WHITE, GREEN].map((w) => w.split('|').map((one) => `${one} ${when}`.trim()).join('|'));
    put(kind(false), x, y, { ...o, when: cold });
    put(kind(true), x, y, { ...o, when: warm });
    take(x, y, o.r ?? 1.6);
  };
  const dry = (x: number, y: number) => fjord(x, y) < -1.4 && toLine(RIVER, x, y) > 1.8 && !builtUp(x, y);

  // ---- Hearthhold: long houses round the great hall, one smoke
  const H = P.hearthhold;
  both(M.greatHall, H.x - 0.2, H.y - 2.9, { turn: 0.06, scale: 1.05, r: 3 });
  put(M.secondSmoke, H.x - 0.2, H.y - 2.9, { when: '+beds:burned -winter:kept' });
  put(M.tileStove, H.x - 0.2, H.y - 2.9, { when: '+built:tilestove' });
  put(M.bedStack, H.x + 2.4, H.y - 5.2, { when: '-beds:burned', turn: 0.3, scale: 1.05 });
  take(H.x + 2.4, H.y - 5.2, 1.6);
  round(land, H, 11, [4, 9], { seed: 23, room: 3, road: 1.5, squash: 0.8, fit: dry }).forEach(({ x, y, turn }, i) => both(M.hall, x, y, { turn, seed: i, scale: 0.95 }));
  // ---- Farcamp: snow huts, sledges on end
  const camp = at('farcamp');
  for (const [dx, dy, turn, nth] of [[-2.6, -1.6, 0.6, 0], [-0.2, -2.9, 0, 1], [2.6, -2.2, -0.5, 2], [-3.6, 0.9, 1.2, 3], [3.2, 0.7, -1.2, 4]]) {
    if (nth === 0 || nth === 2) {
      camp(M.snowHut, dx, dy, { turn, when: '-built:turfhouse -winter:opened', r: 1.4 });
      camp(M.hall(true), dx, dy, { turn, seed: 3, scale: 0.85, when: '+built:turfhouse', r: 1.4 });
    } else camp(M.snowHut, dx, dy, { turn, when: '-winter:opened', r: 1.4 });
    camp(M.hall(true), dx, dy, { turn, seed: nth, scale: 0.72, when: '-built:turfhouse +winter:opened', r: 0 });
  }
  for (const [dx, dy] of [[-1.5, 1.4], [-1, 1.7], [1.8, 1.7]]) camp(M.sledgeOnEnd, dx, dy, { turn: dx, r: 0.4 });
  fire(P.farcamp.x + 0.9, P.farcamp.y - 0.9, { size: 0.3, up: 0.02, when: '-winter:kept' });

  // ---- the chapters
  const G = P.snowgate;
  for (const [kind, when] of [[M.shutGate, '-won:snowgate'], [M.openGate, '+won:snowgate']] as const) put(kind, G.x, G.y - 1.9, { when, scale: 1.02 });
  take(G.x, G.y - 1.9, 2.8);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const [x, y] = [G.x + s * (4.2 + i * 2.05), G.y - 1.8 + i * 0.35 + (s > 0 ? -0.2 : 0.4)];
    if (land.road(x, y) > 1) put(M.stoneWall, x, y, { turn: s * -0.17 });
    take(x, y, 1.3);
  }
  fire(G.x - 1.65, G.y - 1.9, { size: 0.55, up: 0.98, when: '+lit:snowgate' });
  both(M.iceMill, P.stillmill.x + 0.7, P.stillmill.y - 1.9, { turn: -0.15, scale: 1.05, r: 2 });
  at('wolfpass')(M.cairn, -1.2, -1.3, { scale: 1.1 });
  at('wolfpass')(M.sledgeShelter, 2, -1.2, { turn: 0.4 });
  at('icenave')(M.iceArch, 0, -2.3, { scale: 1.3, when: '-winter:opened', r: 2.6 });
  glow(P.icenave.x, P.icenave.y - 1.7, { color: '#5fc4ff', size: 0.95, up: 0.3, day: 0.4, when: '-winter:opened' });
  const field = at('sleepers');
  field(M.mounds, -0.4, -2.9, { r: 4.4, when: '-winter:opened' });
  field(M.fieldStones, -0.4, -2.9, { r: 0, when: '+winter:opened' });
  put((m) => m.creature(whiteStag()), P.sleepers.x + 4.8, P.sleepers.y - 0.6, { scale: 1.15, turn: -0.9, when: '+stag:spared' });
  const sky = { x: P.skywatch.x + 0.2, y: P.skywatch.y - 2.6 };
  put(M.skyTower, sky.x, sky.y, { scale: 1.1 });
  put(M.skyLamp, sky.x, sky.y, { scale: 1.1, when: '+won:skywatch' });
  take(sky.x, sky.y, 2.4);
  SHIPS.forEach(([dx, dy, turn], i) => {
    const [x, y] = [P.frozenfleet.x + dx, P.frozenfleet.y + dy];
    // (the largest is gone once the fleet's quest is won, and the others float in the thaw)
    const cold = i ? '' : ' -won:frozenfleet';
    const seed = i ? i * 7 + 1 : 2;
    put(M.iceShip(false), x, y, { turn, seed, scale: i ? 1 : 1.35, when: `-winter:opened${cold}` });
    put(M.iceShip(true), x, y, { turn, seed, scale: i ? 1 : 1.35, when: `+winter:opened${cold}` });
    take(x, y, 2);
  });
  put(M.blackHole, P.frozenfleet.x + SHIPS[0][0], P.frozenfleet.y + SHIPS[0][1], { turn: 0.25, scale: 1.2, when: '+won:frozenfleet -winter:opened' });
  const W = at('winterkeep');
  W(M.keep, 0, -2.6, { scale: 1.25, r: 3.4 });
  W(M.lastWindow, 0, -2.6, { scale: 1.25, when: '-won:winterkeep', r: 0 });
  glow(P.winterkeep.x + 0.4, P.winterkeep.y - 2, { color: '#ffc060', size: 0.45, up: 0.85, day: 0.2, when: '-won:winterkeep' });

  // ---- side quests, and what lies by the way
  put((m) => m.creature(whiteStag()), P.whitestag.x + 0.4, P.whitestag.y - 1.7, { scale: 1.5, turn: 0.7, when: '-won:whitestag' });
  at('whitestag')(M.antlers, 0.4, -1.5, { scale: 1.2, when: '+stag:hunted' });
  for (const [dx, dy, turn, nth] of [[-3.1, 1.3, 0.5, 0], [3, -1.2, -0.3, 1], [-3.4, -0.7, 0.9, 2], [3.4, 0.8, 0.2, 0]]) at('trollbridge')(M.lostDoor, dx, dy, { turn, seed: nth, r: 0.5 });
  at('mammoth')(M.iceBeast, 0.2, -2, { scale: 1.25, r: 2.8 });
  for (const [dx, dy] of [[-3.4, -0.6], [3.7, -0.9], [-1.9, 1.3], [2.6, 1.2]]) fire(P.mammoth.x + dx, P.mammoth.y + dy, { size: 0.3, up: 0.01, when: '-won:mammoth' });
  glow(P.mammoth.x, P.mammoth.y - 1.4, { color: '#5fb4f4', size: 0.9, up: 0.2, day: 0.2 });
  for (let i = 0; i < 13; i++) {
    const [x, y] = [P.runerow.x - 7.4 + i * 1.22, P.runerow.y - 1.5 + Math.sin(i * 0.5) * 0.5];
    if (land.road(x, y) < 0.6) continue;
    put(M.bareRune, x, y, { seed: i, when: '-paid:stones' });
    put(M.paintedRune, x, y, { seed: i, when: '+paid:stones' });
    take(x, y, 0.6);
  }
  for (const { x, y } of SPRINGS) put(M.spring, x, y);
  at('hotspring')(M.benchAndBoots, -1.7, 1.1, { turn: 0.3, r: 0.8 });
  at('sledhut')(M.sledgeHut, 0.6, -1.6, { turn: 0.25, when: '-winter:opened' });
  for (const [dx, dy, turn, nth] of [[-2.9, 0.6, 0.5, 0], [2.7, -0.4, -0.2, 1], [4.6, 1, -0.4, 2], [-0.4, 2.3, 0.1, 3]]) at('dryquay')(M.boatOnTrestles, dx, dy, { turn, seed: nth, when: '-winter:opened' });
  for (const [dx, dy, turn, nth, when] of [[2.2, -5.6, 0.3, 1, GREEN], [6.4, -7.6, -0.3, 4, '+winter:opened'], [-0.4, -9, 0.9, 6, '+winter:opened']] as const) put(M.iceShip(true), P.dryquay.x + dx, P.dryquay.y + dy, { turn, seed: nth, scale: 0.62, when });
  at('denhollow')(M.den, 0, -1.4, { scale: 1.1 });
  glow(P.denhollow.x, P.denhollow.y - 0.9, { color: '#ffa850', size: 0.4, up: 0.08, day: 0.15 });
  at('amberlake')(M.amberIce, 0, -1.7, { scale: 1.1, r: 2.4 });
  glow(P.amberlake.x, P.amberlake.y - 1.6, { color: '#ffb83a', size: 0.7, up: 0.06, day: 0.08 });
  at('lastpine')(M.mittenPine, 0, -1.9, { scale: 1.25, r: 2 });

  // stakes with rags over the ice, lanterns once somebody paid for them; floes on the open sea
  for (const [track, line] of land.roads) {
    // (on the snow poles without rags, far apart)
    if (track.land !== 'glacier') {
      along(line, 4.2, 0.72, 2.2, (x, y, turn, i) => land.wet(x, y) < -0.02 && put(M.snowPole, x, y, { seed: i, turn, when: '-winter:opened' }));
      continue;
    }
    along(line, 2.8, 0.75, 1.4, (x, y, turn, i) => icy(x, y) && put(M.iceStake, x, y, { seed: i, turn, when: '-winter:opened' }));
    along(line, 3.6, -0.75, 1.8, (x, y) => (put(M.firePole, x, y, { when: '+built:firepoles' }), glow(x, y, { color: '#ffb860', size: 0.36, up: 0.27, when: '+built:firepoles' })));
  }
  const r = rng(71);
  for (let i = 0; i < 60; i++) {
    const [x, y] = [113 + r() * 14, 43 + r() * 28];
    const o = open(x, y);
    if (o < -0.6 && r() < 0.35 + 0.75 / (1 - o * 0.7)) put(M.floe, x, y, { seed: i, swim: true, scale: 0.7 + r() * 1.3 / (1 - o * 0.25), when: '-winter:opened' });
  }
  return builtUp;
}

// ---------------------------------------------------------------- what grows there

function grow(land: Land, quality: Quality, builtUp: (x: number, y: number) => boolean): Plant[] {
  const many = { high: 1, medium: 0.6, low: 0.35 }[quality];
  const ground = (x: number, y: number) => fjord(x, y) < -1 && glacier(x, y) < -0.8 && toLine(RIVER, x, y) > 1.3 && toLine(GORGE, x, y) > 1.5;
  const free = (x: number, y: number) => ground(x, y) && land.road(x, y) > 0.9 && land.place(x, y) > 1.6 && !builtUp(x, y);
  /** 0..1: how thick the pines stand; the axe has been round Hearthhold. */
  const axe = (x: number, y: number) => Math.max(near(P.hearthhold, x, y, 15, 0.7), smoothstep(26, 20, x) * smoothstep(46, 52, y));
  const wood = (x: number, y: number) => {
    const taiga = smoothstep(56, 62, y + (vnoise(x * 0.14, y * 0.14, 50) - 0.5) * 8) * smoothstep(27, 34, x);
    const thin = smoothstep(0.52, 0.68, vnoise(x * 0.11, y * 0.11, 51)) * smoothstep(22, 28, y);
    return Math.max(taiga, thin * 0.75) * (1 - axe(x, y)) * (1 - near(P.whitestag, x, y, 5, 0.75)) * (1 - near(P.amberlake, x, y, 6));
  };
  const all = scatter(land, 81, Math.round(15000 * (quality === 'low' ? 0.6 : 1)), (x, y) => (free(x, y) && peaks(x, y) < 0.3 && hidesNothing(land, x, y, 0.36, 1) ? wood(x, y) * 0.8 : 0), [SMALL * 0.95, SMALL * 1.6], [0.8, 0.4]);
  const pines = quality === 'high' ? apart(all, 0.62) : apart(all, 0.85);
  const cut = scatter(land, 82, 9000, (x, y) => (free(x, y) ? axe(x, y) * 0.55 * smoothstep(0.35, 0.6, vnoise(x * 0.22, y * 0.22, 53)) : 0), [0.3, 0.58]);
  const rocks = scatter(land, 83, 3400, (x, y) => (free(x, y) ? 0.02 + slate(x, y) * 0.3 + near(P.hotspring, x, y, 6) * 0.25 : 0), [0.13, 0.42], [0.6, 0.4]);
  const moss = scatter(land, 84, Math.round(5000 * many), (x, y) => (land.road(x, y) > 0.5 && land.river(x, y) > 0.3 && !builtUp(x, y) ? near(P.hotspring, x, y, 6.2, 0.7) * 0.85 + near(P.denhollow, x, y, 2.4) * 0.8 : 0), [0.5, 1]);
  const meadow = scatter(land, 85, Math.round(9000 * many), (x, y) => (free(x, y) && y > 20 ? 0.4 : 0), [0.45, 0.9]);
  const blooms = scatter(land, 86, Math.round(2600 * many), (x, y) => (free(x, y) && y > 20 ? smoothstep(0.52, 0.7, vnoise(x * 0.2, y * 0.2, 56)) * 0.6 : 0), [0.7, 1.2]);
  const rock = () => fromAbove(boulder(4, '#6e7682', '#373d49'), -0.2);
  const dark: [number, number, number] = [0.62, 0.85, 0.82];
  return [
    { ...bothShapes(snowPine(5), snowPine(6, true)), spots: pines, when: WHITE },
    { ...bothShapes(recoloured('spruce', dark), recoloured('spruce', dark, true)), spots: pines, when: GREEN },
    { near: stump('#f2f6fa'), spots: cut },
    { near: rock(), far: rock(), spots: rocks },
    { near: tuft(4, '#a4c04c', '#567a30').scale(0.7, 0.6, 0.7), spots: quality === 'low' ? [] : moss, small: true },
    { near: tuft(4, '#a8b45c', '#5f7238').scale(0.7, 0.7, 0.7), spots: quality === 'low' ? [] : meadow, small: true, when: '+winter:opened' },
    { near: cushion(8, '#f4d8e8', '#7f9a4a'), spots: quality === 'low' ? [] : blooms, when: '+winter:opened' },
  ];
}

const SPRINGS = [[-1.9, -2.1, 1.05], [2.4, -2.7, 0.85], [2.9, -0.7, 0.7], [-3.2, 2.2, 0.6], [2.2, 1.7, 0.6]].map(([dx, dy, r]) => ({ x: P.hotspring.x + dx, y: P.hotspring.y + dy, r }));

export const RIME_LAND: LandRecipe = {
  id: 'rime',
  sheet,
  places: P,
  tracks,
  told: ['lit:snowgate', 'beds:burned', 'stag:spared', 'stag:hunted', 'paid:stones', 'winter:opened', 'winter:kept', 'winter:shared'],
  via: {
    'snowgate-trollbridge': [[38, 42.6], [42, 43.2], [P.trollbridge.x - 2.6, P.trollbridge.y + 0.4]],
    'trollbridge-farcamp': [[P.trollbridge.x + 2.6, P.trollbridge.y - 0.4], [54, 39]],
    'snowgate-stillmill': [[31.6, 40.6], [26, 38.4]],
    'snowgate-dryquay': [[38.6, 48], [45, 55.4], [54, 58.4]],
    'witchlights-winterkeep': [[113.6, 18.4], [115.4, 25.4]],
    'runerow-skywatch': [[78.4, 18.6], [83, 13.4]],
    'skywatch-witchlights': [[94, 9.4], [100.6, 11.6]],
    'frozenfleet-winterkeep': [[96, 45.4], [105, 41.8], [109, 37]],
    'frozenfleet-amberlake': [[91.4, 54.6], [96, 58.6]],
  },
  // (the troll's place is the middle of its bridge)
  spans: [{ from: [P.trollbridge.x - 2.6, P.trollbridge.y + 0.4], to: [P.trollbridge.x + 2.6, P.trollbridge.y - 0.4], kind: 'stone' }],

  floor: floorAt,
  relief: reliefAt,
  crests: true,
  mountain: (x, y) => slate(x, y),
  nature: (x, y) => [slate(x, y), smoothstep(-0.6, 0.6, glacier(x, y)) - Math.max(smoothstep(-0.2, 0.6, fjord(x, y)), smoothstep(1.4, 0.8, toLine(RIVER, x, y)))],
  // (the gorge ends where the fjord's ice begins)
  sculpt: (x, y, h) => (fjord(x, y) > -0.3 && open(x, y) > 1 ? Math.max(h, ICE) : h),
  clefts: [{ line: GORGE, from: 0.5, to: 1.7, deep: 0.42 }],
  pools: [
    ...SPRINGS.map((s) => ({ ...s, ragged: 0.2, deep: '#1f9fb0', shallow: '#e0b458' })),
    { ...TARN, r: 2, ragged: 0.3, deep: '#05080f', shallow: '#1c2c40' },
  ],
  sea: { levels: [SEA, SEA, SEA, SEA], deep: '#1d3c52', shallow: '#5f93a8', clear: 0.12, surf: 0.35, weed: 0 },

  tones: {
    base: '#e2eaf3',
    over: [
      ['#b9cce0', (_l, x, y) => smoothstep(0.4, 0.75, vnoise(x * 0.12, y * 0.12, 33)) * 0.8],
      ['#a4bfda', (_l, x, y) => smoothstep(0.62, 0.8, vnoise(x * 0.1 + y * 0.12, y * 0.42 - x * 0.12, 35)) * 0.45],
      ['#ffffff', (_l, x, y) => smoothstep(0.55, 0.8, vnoise(x * 0.2 + 3, y * 0.2, 34)) * 0.8],
      ['#a9d2ea', (_l, x, y, n) => smoothstep(0, 1, fjord(x, y)) * (0.62 + n * 0.38)],
      ['#6e9ab8', (_l, x, y) => smoothstep(0, 1, fjord(x, y)) * smoothstep(5, 0, open(x, y)) * 0.8],
      ['#8a6e50', (_l, x, y, n) => Math.max(near(P.hotspring, x, y, 6.2, 0.55), near(P.denhollow, x, y, 2.6)) * (0.8 + n * 0.2)],
      ['#6f8f3a', (_l, x, y) => Math.max(near(P.hotspring, x, y, 6.6, 0.6), near(P.denhollow, x, y, 2.6)) * smoothstep(0.42, 0.62, vnoise(x * 0.7, y * 0.7, 36)) * 0.9],
      ['#e8c070', (_l, x, y, n) => near(P.amberlake, x, y, 4.2, 0.4) * (0.3 + n * 0.3)],
      ['#3c424e', (_l, x, y) => smoothstep(1.3, 0.5, toLine(GORGE, x, y)) * 0.85],
    ],
  },
  roads: { edge: 'rgba(62,84,122,0.62)', bed: '#8791a4', worn: 'rgba(176,186,202,0.6)', trodden: '150,154,166' },
  paintUnder,
  untrodden: (x, y) => icy(x, y),
  skin: /* glsl */ `
        float north = -vAt.z; // (0 in the middle of the sheet)
        float thaw = max(uMood.x * smoothstep(3.3, 2.2, north + (n - 0.5) * 0.8), uMood.y * smoothstep(-1.5, -2.9, north + (n - 0.5) * 1.4) * smoothstep(7.5, 6.0, vAt.x));
        float sheer = smoothstep(0.88, 0.62, up + (n - 0.5) * 0.14);
        // slate, split in leaves, bare wherever snow cannot lie
        float leaf = vnoise(vec2(vAt.y * 30.0 + vAt.x * 3.0, vAt.x * 1.4 - vAt.z * 1.1));
        vec3 stone = mix(vec3(0.060, 0.070, 0.092), vec3(0.235, 0.255, 0.300), leaf * 0.65 + n * 0.35);
        float bare = smoothstep(0.93, 0.76, up + (n - 0.5) * 0.18) * smoothstep(0.1, 0.45, vNature.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, stone, bare);
        // the glacier: old ice is blue, and the bluer the deeper it was cut
        float berg = smoothstep(0.1, 0.6, vNature.y) * (1.0 - bare);
        vec3 ice = mix(vec3(0.030, 0.200, 0.440), vec3(0.340, 0.700, 0.900), clamp(vnoise(vec2(vAt.y * 17.0 + n, vAt.x * 1.7 + vAt.z)) * 0.7 + n * 0.45, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, ice, berg * sheer);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.90, 1.02), berg * (1.0 - sheer) * smoothstep(0.42, 0.7, vnoise(at * 0.7 + 5.0)) * 0.7);
        // ice on water: blown snow over it in streaks, long dark cracks through it
        float flat_ = smoothstep(-0.2, -0.75, vNature.y);
        if (flat_ > 0.01) {
          float streak = vnoise(vec2(dot(at, vec2(0.9, 0.5)) * 1.1, dot(at, vec2(-0.5, 0.9)) * 5.0));
          vec3 pane = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.97), smoothstep(0.45, 0.75, streak) * 0.75);
          vec2 q = at * 0.55 + vnoise(at * 0.8) * 0.8;
          float crack = smoothstep(0.022, 0.004, abs(vnoise(q) - 0.5)) + 0.8 * smoothstep(0.016, 0.003, abs(vnoise(q * 2.3 + 9.0) - 0.5));
          pane = mix(pane, vec3(0.10, 0.27, 0.42), min(1.0, crack) * 0.8);
          vec3 water = mix(vec3(0.020, 0.115, 0.170), vec3(0.075, 0.260, 0.310), vnoise(at * 2.2 + uTime * 0.11) * 0.6 + vnoise(at * 6.0 - uTime * 0.2) * 0.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(pane, water, thaw), flat_);
        }
        // the thaw: brown ground, then green (roads keep their colour, snow stays where it is steepest or highest)
        float white_ = smoothstep(0.46, 0.62, min(diffuseColor.r, diffuseColor.g)) * (1.0 - flat_) * (1.0 - berg * 0.65);
        float herb = vnoise(at * 1.3 + 2.0) * 0.6 + n * 0.4;
        vec3 earth = mix(vec3(0.200, 0.150, 0.085), vec3(0.195, 0.270, 0.075), smoothstep(0.3, 0.55, herb));
        diffuseColor.rgb = mix(diffuseColor.rgb, earth, thaw * white_ * smoothstep(1.5, 1.0, vAt.y));
        // no snow lies on warm ground, and new snow takes the colour out of the roads
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.87, 0.93), uSnow * 0.5 * smoothstep(0.4, 0.62, n * 0.5 + vnoise(at * 2.1) * 0.5) * smoothstep(0.6, 0.9, up) * (1.0 - thaw)
${WARM.map(({ x, y, r }) => `          * smoothstep(${(r * 0.8).toFixed(2)}, ${r.toFixed(2)}, distance(vAt.xz, ${at3(x, y)}))`).join('\n')});`,
  // northern lights lie on the snow; water in the thaw has the sky in it
  shine: /* glsl */ `
        float veil_ = vnoise(vAt.xz * vec2(0.55, 0.9) + vec2(uTime * 0.05, 0.0)) * vnoise(vAt.xz * 1.3 - uTime * 0.07);
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.05, 0.75, 0.42), vec3(0.35, 0.25, 0.9), vnoise(vAt.xz * 0.4 + 7.0)) * veil_ * uNight * smoothstep(0.5, -4.5, vAt.z) * 1.9 * gHid;
        float wet_ = smoothstep(-0.2, -0.75, vNature.y) * max(uMood.x, 0.0);
        totalEmissiveRadiance += uSkyCol * wet_ * (0.05 + 0.16 * pow(vnoise(vAt.xz * 9.0 + uTime * 0.3), 3.0)) * gHid;`,
  mood: (facts) => [facts.includes('winter:opened') ? 1 : 0, facts.includes('winter:shared') ? 1 : 0],

  seams: [42, 78],
  furnish,
  grow,
  raise: (on: WonderStage) => {
    const lights = raiseAurora(on, [
      { line: [[10, 6], [28, 10], [48, 5], [66, 9]], up: 2.1, tall: 1.5 },
      { line: [[54, 3], [72, 8], [88, 3], [104, 7]], up: 2.5, tall: 1.6 },
      { line: [[P.witchlights.x - 11, P.witchlights.y - 5], [P.witchlights.x - 2, P.witchlights.y - 2.4], [P.witchlights.x + 7, P.witchlights.y - 5], [124, 5]], up: 2, tall: 1.5 },
    ], { nth: 2, until: 'won:witchlights' });
    const lamp = raiseBeams(on, [{ x: P.skywatch.x + 0.2, y: P.skywatch.y - 2.6, up: 1.49, color: '#ffdfa0', reach: 18, lit: (f) => f.includes('won:skywatch') }]);
    return { stage: (facts) => (lights.stage?.(facts), lamp.stage?.(facts)) };
  },
  life: {
    flocks: [
      { over: 'frozenfleet', dx: 1, dy: 0, n: 9, wide: 1.3, high: 1.1, size: 0.08, color: '#23262e' },
      { over: 'winterkeep', dx: 0, dy: -2, n: 7, wide: 0.9, high: 1.7, size: 0.08, color: '#23262e' },
      { over: 'whitestag', dx: 3, dy: 2, n: 6, wide: 1, high: 0.8, size: 0.065, color: '#e8ecf2' },
      { over: 'dryquay', dx: 5, dy: -5, n: 6, wide: 1, high: 0.8, size: 0.075, color: '#f4f6f8' },
    ],
    travellers: [{ model: sledge, size: 0.12, shade: [1.4, 4.4], speed: 1.25, halt: 0.13, aside: 0.17, who: (land) => onRoads(land, 0.141, [{ a: 'sledhut', b: 'frozenfleet', when: 'won:frozenfleet' }], (t) => !t.path) }],
    herds: [
      { model: reindeer, shade: [1.1, 2], roam: 0.4, who: (_land, r) => ([['stillmill', -5, 4], ['stillmill', -6, 5], ['stillmill', -4.6, 5.6], ['whitestag', 8, -4.6], ['whitestag', 9.2, -4], ['whitestag', 9.6, -5.4], ['farcamp', 4.4, -4.6], ['farcamp', 5.4, -5.2], ['runerow', 5, 3.4], ['runerow', 6, 4.2]] as const).map(([p, dx, dy]) => ({ x: P[p].x + dx, y: P[p].y + dy, a: r() * 6, s: 0.125, seen: p })) },
      { model: dog, shade: [0.8, 1.3], roam: 0.35, who: (_land, r) => [[1.2, 0.9], [1.9, 0.2], [-1.6, 0.4], [2.6, 1.7], [-2.5, 1.7], [0.2, 2]].map(([dx, dy]) => ({ x: P.farcamp.x + dx, y: P.farcamp.y + dy, a: r() * 6, s: 0.15, seen: 'farcamp' })) },
    ],
    sitters: [],
  },
  falling: [
    { many: 900, few: 200, share: (l, x, y) => (l.height(x, y) > 0.6 ? 0.9 : 0.25), colors: ['#ffffff', '#e8f0fa'], size: [0.016, 0.014], rate: 0.09, high: 0.9, side: 0.9, sway: [0.07, 0.9], when: 'always' },
    { many: 2400, few: 500, share: () => 1, colors: ['#ffffff', '#f0f6ff'], size: [0.02, 0.02], rate: 0.2, high: 1.1, side: 1.4, sway: [0.09, 1], when: 'snow' },
  ],

  hours: [
    { key: '#ffd8c4', keyI: 2.2, sky: '#bcd0ec', ground: '#7c90ac', hemi: 1.05, from: [8, 3.4, 3], room: '#12151c', glow: 0.55, awake: 1 },
    { key: '#fff0dc', keyI: 2.75, sky: '#b4d0f0', ground: '#7890b0', hemi: 0.92, from: [-6.6, 4.8, 3.4], room: '#171b21', glow: 0.1, awake: 1 },
    { key: '#ff9f8c', keyI: 2.1, sky: '#8f9fe0', ground: '#6c6a9c', hemi: 1.25, from: [-8, 3, 4], room: '#100f1a', glow: 0.95, awake: 0.8 },
    { key: '#8fc4ff', keyI: 1.25, sky: '#3f64a4', ground: '#1f3050', hemi: 1.2, from: [4.5, 7.5, 2.4], room: '#03060d', glow: 1, awake: 0 },
  ],
  skies: { clear: { snow: 0, shade: 0.2 }, mist: { snow: 0.1 }, rain: { rain: 0, snow: 1, mist: 0.35, sun: 0.55, hemi: 1.1, grey: 0.6 } },
  wool: { bank: '#f0f4fa', mist: '#e4ecf6' },
  sight: (seen) => (seen.includes('icenave') ? [[30, 12], [58, 11]] : []),
  table: { layers: [[0, '#e8eef4'], [0.08, '#b4cadc'], [0.22, '#5a6472'], [0.6, '#3c4450'], [1, '#262c36']], frame: 'dark' },
};
