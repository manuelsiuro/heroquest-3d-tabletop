// The Wrack Coast (../recipe.ts): torn cliffs and pale sands round a sea that comes and goes. Twice a
// day the sandbars lie bare between the islands; at the other hours shallow water covers them.

import type { PlaceId } from '../../../content/world/places';
import { REGIONS } from '../../../content/world/regions';
import { smoothstep, vnoise } from '../../../lib/math';
import { boulder, tuft } from '../../models/nature';
import type { Quality } from '../../types';
import { SMALL } from '../build';
import { cart, sailboat, seal } from '../creatures';
import { cushion, kelp, marram, recoloured, bothShapes } from '../flora';
import { bump, mix, ridges, sample, type Land, type Pt } from '../land';
import { onRoads } from '../life';
import { dryRuns, stroke } from '../paint';
import type { LandRecipe, WonderStage } from '../recipe';
import type { Scenery } from '../scenery';
import { fromAbove, type Plant } from '../woods';
import { raiseBeams, type Beam } from '../wonders';
import * as M from './coastModels';
import { along, inside, islet, near, placeAt, remembered, round, scatter, SHARE, standing, toLine } from './common';

const { places: P, tracks, sheet } = REGIONS.coast;

/** The tide at each watch, in world units: out at morning and dusk, in at noon and by night. */
const [EBB, FLOOD] = [-0.035, 0.03];
/** The sands between the islands: under the flood, over the ebb. */
const SANDS = -0.014;

/** The mainland, from its south-west corner round the bay of Saltmere, the wreckers' cove and the long cliffs to the cape. */
const MAIN: Pt[] = [
  [-6, 80], [30, 80], [30.5, 71], [33, 62], [28.5, 53], [31.5, 47], [30.5, 41.5], [32.5, 38.4], [36, 37], [40.5, 36.4], [45, 34.6], [P.ferrystage.x + 0.8, P.ferrystage.y + 0.9], [51.5, 30], [51, 26.6],
  [P.wreckers.x - 2.6, P.wreckers.y + 3.4], [P.wreckers.x + 0.4, P.wreckers.y + 1.7], [P.wreckers.x + 3.4, P.wreckers.y + 3.2], [62.6, 23.6], [66, 19.8], [72, 17], [84, 16], [98, 18], [104, 18.2], [P.foglight.x + 3.4, P.foglight.y + 3.4], [P.foglight.x + 4.6, P.foglight.y - 1], [108.5, 8], [101, 8.4],
  [94, 5.8], [P.whalefall.x, P.whalefall.y - 2.8], [81.5, 5.6], [77, -6], [-6, -6],
];
/** The thin hooked spit with the first light on it. */
const SPIT: Pt[] = [[30.5, 46], [34, 45.2], [38, 46.6], [P.lampfall.x, P.lampfall.y], [P.lampfall.x + 1.6, P.lampfall.y + 1.6]];
const CREEK = sample([[-3, 11.6], [3, 14.4], [8, 19.4], [12.6, 24.6], [18, 28], [23.4, 30], [27.4, 32.6], [30, 36], [32.4, 38.4], [34, 39.5]], 110);

/** Tide pools the last high water left on the flats. */
const LEFT_POOLS = [{ x: 14.6, y: 63.4, r: 1.5 }, { x: 6, y: 58.6, r: 1.15 }, { x: 25.6, y: 68, r: 0.95 }, { x: 10.4, y: 53.6, r: 0.75 }];
/** Tiles to the shore: above 0 on the mainland. */
const inland = remembered((x, y) => inside(MAIN, x, y) + (vnoise(x * 0.42, y * 0.42, 3) - 0.5) * 1.7);
/** 0..1: where the land ends in cliffs, but for the beaches under them. */
const cliffs = (x: number, y: number) => smoothstep(59, 66, x + (vnoise(x * 0.2, y * 0.2, 6) - 0.5) * 6) * smoothstep(31, 25, y) * (1 - near(P.whalefall, x, y, 4.6, 0.55)) * (1 - near(P.wreckers, x, y + 0.6, 3.6, 0.5));
/** 0..1: the dunes of the south-west. */
const dunes = (x: number, y: number) => smoothstep(36, 42, y + (vnoise(x * 0.1, y * 0.1, 8) - 0.5) * 6) * smoothstep(-0.5, 2, inland(x, y));

/** 0..1: open sand between the long dunes, where the tide comes in some winters. */
const flats = (x: number, y: number) => dunes(x, y) * smoothstep(0.62, 0.46, vnoise(x * 0.35, y * 0.35, 40));

/** The islands: how high each stands at a point, over a sea bed that is lower. */
function islands(x: number, y: number): number {
  let h = -9;
  const rise = (e: number, foot: number, top: number, steep: number) => {
    if (e > -0.6) h = Math.max(h, foot + (top - foot) * smoothstep(-0.05, steep, e) - 0.3 * smoothstep(0, -0.6, e));
  };
  rise(islet(x, y, { x: P.gullrest.x + 0.6, y: P.gullrest.y - 0.4 }, 7.4, 4.9), 0, 0.25, 0.3);
  rise(islet(x, y, P.saltchapel, 2.9, 2.6), -0.02, 0.17, 0.35);
  for (const [dx, dy, rx, ry] of [[0, -0.2, 2.7, 1.7], [-2.7, 1.7, 1.7, 1.1], [2.8, 1.5, 1.8, 1.2]]) rise(islet(x, y, { x: P.sealskin.x + dx, y: P.sealskin.y + dy }, rx, ry, 0.2), -0.02, 0.085, 0.3);
  rise(islet(x, y, P.hulk, 7.2, 2.3), 0, 0.06, 0.35);
  rise(islet(x, y, P.bottle, 2.3, 1.8), 0, 0.09, 0.4);
  rise(islet(x, y, P.grotto, 2.8, 2.3), -0.02, 0.13, 0.4);
  // the reef under the Teeth, the drowned streets of the old port, and the Deep, which only the ebb lays bare
  rise(islet(x, y, P.teeth, 4.6, 3.2), -0.2, -0.07, 0.5);
  rise(islet(x, y, P.brinehall, 5.4, 4.4), -0.2, -0.065, 0.4);
  rise(islet(x, y, P.kelpdeep, 5.6, 4.6), -0.1, -0.012, 0.35);
  return h;
}
/** The whirlpool, a little aside of where the company looks into it. */
const WHIRL = { x: P.fathom.x + 1.6, y: P.fathom.y - 5.4, r: 5.4, until: 'won:fathom' };

function floorAt(x: number, y: number): number {
  const d = Math.max(inland(x, y), 1.5 - toLine(SPIT, x, y) * 1.05);
  const c = cliffs(x, y);
  let h: number;
  if (d > 0) {
    const down = 0.13 + vnoise(x * 0.06, y * 0.06, 2) * 0.2 + smoothstep(22, 4, x) * smoothstep(36, 12, y) * 0.3 + bump(x, y, P.gibbet.x, P.gibbet.y - 2, 12) * 0.12;
    // (the creek has a valley of its own)
    h = mix(0.045, Math.min(down, 0.12 + smoothstep(0.6, 7, toLine(CREEK, x, y)) * 0.5), smoothstep(0.4, 5, d));
    h = Math.max(h, c * mix(0.05, 0.62 + smoothstep(80, 107, x) * 0.42 + vnoise(x * 0.12, y * 0.12, 5) * 0.14, smoothstep(0.1, 1.7, d)));
  } else h = 0.045 + d * mix(0.055, 0.28, c);
  h = Math.max(h, mix(-0.34, -0.5, vnoise(x * 0.08, y * 0.08, 9)) - 0.12 * bump(x, y, P.fathom.x, P.fathom.y, 12));
  return Math.max(h, islands(x, y));
}
function reliefAt(x: number, y: number): number {
  const h = floorAt(x, y);
  if (h < -0.1) return h + (vnoise(x * 0.5, y * 0.5, 12) - 0.5) * 0.06;
  const [c, d] = [cliffs(x, y), inland(x, y)];
  const sand = dunes(x, y);
  // long dunes that follow the shore, hills behind the harbour, broken heads on the cliffs
  const ridge = 1 - Math.abs(2 * vnoise(x * 0.16 + y * 0.05, y * 0.3, 15) - 1);
  const hills = smoothstep(3, 9, d) * smoothstep(38, 24, y) * ridges(x, y, 0.06, 21, 4);
  return h + smoothstep(1, 5, toLine(CREEK, x, y)) * hills * (0.12 + smoothstep(26, 6, x) * 0.26 + smoothstep(18, 4, y) * smoothstep(76, 50, x) * 0.24) + sand * smoothstep(1.5, 5, d) * ridge ** 2 * 0.3 * Math.min(...LEFT_POOLS.map((p) => smoothstep(p.r + 0.8, p.r + 5, Math.hypot(p.x - x, p.y - y)))) + c * smoothstep(0.8, 3, d) * (vnoise(x * 0.5, y * 0.5, 19) * 0.24 + ridges(x, y, 0.13, 24, 2) * 0.09);
}
/** Rock: the cliffs, the skerries and what lies in the surf under them. */
const rockAt = (x: number, y: number) =>
  Math.max(cliffs(x, y) * smoothstep(-5, 0.5, inland(x, y)), near(P.sealskin, x, y, 6), near(P.saltchapel, x, y, 3.6, 0.8), near(P.grotto, x, y, 3.6, 0.8), near(P.teeth, x, y, 5.5), near(WHIRL, x, y, 4));

const timed = tracks.filter((t) => t.open);
const onSands = (t: { a: string; b: string }) => timed.some((x) => x.a === t.a && x.b === t.b);

// ---------------------------------------------------------------- what it is painted with

function paintSands(g: CanvasRenderingContext2D, land: Land) {
  // the way over the sands: trodden, wet, with cart tracks
  for (const [track, line] of land.roads) {
    if (!track.open) continue;
    for (const [wide, style] of [[1.5, 'rgba(232,214,170,0.35)'], [0.8, 'rgba(238,222,180,0.55)']] as const) stroke(g, line, wide * (track.path ? 0.6 : 1), style);
    for (const s of [-1, 1]) stroke(g, line.map(([x, y]): Pt => [x + s * 0.16, y + s * 0.1]), 0.07, 'rgba(110,92,62,0.5)');
  }
}
function paintFlats(g: CanvasRenderingContext2D, land: Land, r: () => number) {
  // runnels the water drew from pool to pool, ribs of wet sand between them
  for (const [a, b] of [[LEFT_POOLS[3], LEFT_POOLS[1]], [LEFT_POOLS[1], LEFT_POOLS[0]], [LEFT_POOLS[0], LEFT_POOLS[2]]]) {
    const run = sample([[a.x, a.y], [a.x + (b.x - a.x) * 0.35 + 0.9, a.y + (b.y - a.y) * 0.35 - 1], [a.x + (b.x - a.x) * 0.7 - 0.9, a.y + (b.y - a.y) * 0.7 + 0.9], [b.x, b.y]], 30);
    stroke(g, run, 0.6, 'rgba(150,128,88,0.5)');
    stroke(g, run, 0.24, 'rgba(110,140,132,0.65)');
  }
  for (let n = 0; n < 620; n++) {
    const [x, y] = [r() * 38, 44 + r() * 28];
    if (flats(x, y) < 0.4 || land.road(x, y) < 1) continue;
    const rib = Array.from({ length: 8 }, (_, i): Pt => [x + i * 0.3, y + Math.sin(i * 0.9 + n) * 0.09 - i * 0.05]);
    stroke(g, rib, 0.1, n % 2 ? 'rgba(134,110,70,0.5)' : 'rgba(250,238,204,0.6)');
  }
  // a bird walked here
  for (let n = 0; n < 26; n++) {
    let [x, y] = [r() * 36, 45 + r() * 26];
    let way = r() * 6.28;
    for (let k = 0; k < 16; k++, way += (r() - 0.5) * 0.35) {
      [x, y] = [x + Math.cos(way) * 0.34, y + Math.sin(way) * 0.34];
      if (flats(x, y) < 0.4 || land.road(x, y) < 0.8) break;
      const side = k % 2 ? 0.07 : -0.07;
      for (const toe of [-0.6, 0, 0.6]) stroke(g, [[x - Math.sin(way) * side, y + Math.cos(way) * side], [x - Math.sin(way) * side + Math.cos(way + toe) * 0.15, y + Math.cos(way) * side + Math.sin(way + toe) * 0.15]], 0.035, 'rgba(84,66,42,0.75)');
    }
  }
}
function paintWalls(g: CanvasRenderingContext2D, land: Land) {
  // a worn green line down the middle of the downs' roads
  for (const [track, line] of land.roads) if (!track.open && !track.path) for (const dry of dryRuns(land, line)) stroke(g, dry, 0.1, 'rgba(120,132,84,0.35)');
}

// ---------------------------------------------------------------- what stands there

function furnish(on: Scenery): (x: number, y: number) => boolean {
  const { land, put, fire, glow } = on;
  const { take, builtUp } = standing();
  const at = (p: string) => placeAt(on, take, P[p]);
  const dry = (x: number, y: number) => land.wet(x, y) < -0.03;

  // ---- Saltmere: gables round the harbour, the lowest row in the water to its sills
  const saltmere = at('saltmere');
  saltmere(M.lowInn, -4.4, -1.7, { turn: 0.55, when: '-built:upperfloor', r: 2.4 });
  saltmere(M.highInn, -4.4, -1.7, { turn: 0.55, when: '+built:upperfloor', r: 2.4 });
  round(land, P.saltmere, 15, [3, 9.2], { seed: 41, room: 2.45, road: 1.45, squash: 0.8, fit: (x, y) => dry(x, y) && land.river(x, y) > 1.5 && !builtUp(x, y) }).forEach(({ x, y, turn }, i) => {
    put(M.harbourHouse, x, y, { turn, seed: i, when: '-bell:given' });
    put(M.drownedHouse, x, y, { turn, seed: i, when: '+bell:given' });
    take(x, y, 1.6);
  });
  for (const [dx, dy, turn] of [[4.6, 6.2, -0.4], [7.2, 5.2, -0.15], [9.8, 4.9, 0.1]]) {
    saltmere(M.drownedHouse, dx, dy, { turn, seed: Math.round(dx), when: '-bell:told', up: 0.02 });
    saltmere(M.harbourHouse, dx, dy, { turn, seed: Math.round(dx) + 1, when: '+bell:told', up: 0.05 });
  }
  for (const [dx, dy, turn] of [[2, 5.1, -0.5], [4.2, 4.1, -0.25], [6.5, 3.7, -0.05]]) saltmere(M.quay, dx, dy, { turn, up: 0.02 });
  for (const [dx, dy, turn, nth] of [[5.6, 9.4, 0.5, 1], [10.4, 8.3, -0.2, 2], [1.7, 10.3, 0.9, 3]]) saltmere(M.moored, dx, dy, { turn, seed: nth, swim: true, r: 0 });
  for (const [dx, dy, turn, nth] of [[3.4, 7.6, 0.3, 0], [7.8, 7.4, 1.2, 1], [12.6, 6.1, 0.2, 2], [2.4, 7.9, 1.4, 3]]) saltmere(M.boat, dx, dy, { turn, seed: nth, swim: true, r: 0 });
  saltmere(M.boathouse, 8.2, 2.2, { turn: 0, when: '+built:lifeboat', r: 2.2 });
  saltmere(M.nameWall, 1.4, 2.6, { turn: -0.2, when: '+bell:told', r: 0 });
  saltmere(M.netPoles, 3.3, 2.9, { turn: -0.5 });

  // ---- Gull Island: hulls turned over, nets on poles, a green in the middle
  round(land, P.gullrest, 7, [3, 5.8], { seed: 6, room: 2.8, road: 1.3, squash: 0.62, fit: dry }).forEach(({ x, y, turn }, i) => {
    put(M.hullHouse, x, y, { turn, seed: i });
    if (i === 0) put(M.stovePipe, x, y, { turn, when: '+built:loftstove' });
    take(x, y, 1.6);
  });
  const gull = at('gullrest');
  gull(M.netPoles, 1.6, -1.3, { turn: 0.3 });
  gull(M.netPoles, -1.9, 1.5, { turn: -0.2 });
  for (const [dx, dy, turn, nth] of [[-3.6, 5.4, 0.3, 1], [1.4, 5.6, -0.2, 2], [4.6, 5.2, 0.6, 0]]) gull(M.boat, dx, dy, { turn, seed: nth, swim: true, r: 0 });

  // ---- the seven lights
  const lights: Array<[p: string, dx: number, dy: number, kind: 'white' | 'cape' | 'frame']> = [['lampfall', 0.9, -1.3, 'white'], ['foglight', 1.3, -1.9, 'cape'], ['brinehall', 5.4, -2.6, 'white'], ['gullrest', -6.4, -1.4, 'white'], ['hulk', -5.2, -0.5, 'frame']];
  for (const [p, dx, dy, kind] of lights) at(p)(kind === 'cape' ? M.fogTower : kind === 'frame' ? M.lightFrame : M.lighthouse, dx, dy, { scale: p === 'lampfall' ? 1.35 : kind === 'cape' ? 1.4 : 0.9, turn: 0.2, r: 1.6 });
  for (const when of ['+lit:lampfall -bell:given', '-lit:lampfall +bell:told', '-lit:lampfall +bell:silenced']) at('lampfall')(M.lampRoom(false), 0.9, -1.3, { scale: 1.35, when });
  for (const when of ['+won:foglight -bell:given', '-won:foglight +bell:told', '-won:foglight +bell:silenced']) at('foglight')(M.lampRoom(true), 1.3, -1.9, { scale: 1.4, when });
  for (const [p, dx, dy] of lights.slice(2, 4)) at(p)(M.lampRoom(false), dx, dy, { scale: 0.9, when: '+bell:told' });

  // ---- the rope works, the wreckers' cove, the chapel, the old port
  const rope = at('ropewalk');
  rope(M.ropeworks, 0.6, -2.7, { turn: 0.08, scale: 1, r: 3 });
  for (const dx of [-3, 3]) take(P.ropewalk.x + dx, P.ropewalk.y - 2.7, 2);
  const cove = at('wreckers');
  for (let i = 0; i < 7; i++) {
    const a = -2.75 + i * 0.36;
    cove(M.falseLamp, Math.cos(a) * 3.7, Math.sin(a) * 2.7 + 0.2, { when: '-won:wreckers', turn: a, r: 0.5 });
    glow(P.wreckers.x + Math.cos(a) * 3.7 + 0.3, P.wreckers.y + Math.sin(a) * 2.7 + 0.2, { color: '#ffb050', size: 0.3, up: 0.28, day: 0.15, when: '-won:wreckers' });
    if (i % 2) cove(M.fallenLamp, -1.6 + i * 0.7, 1 + (i % 3) * 0.2, { when: '+won:wreckers', turn: i, r: 0 });
  }
  cove(M.wreck, 1.8, 2.9, { turn: 0.5, scale: 1.05 });
  at('saltchapel')(M.tideChapel, 0.1, -1.35, { scale: 1.05, turn: 0.12, r: 2 });
  glow(P.saltchapel.x - 1.3, P.saltchapel.y - 1.4, { color: '#ffd890', size: 0.5, up: 0.5, when: '+bell:told' });
  const port = at('brinehall');
  port(M.customsHouse, 0, -2.7, { scale: 1.05, up: -0.02, r: 0 });
  port(M.drownedTower, 3.6, -2.8, { up: -0.03, r: 0 });
  for (const [dx, dy, turn] of [[-3.5, -1.4, 0.4], [-4.3, 1.1, -0.3], [-2.1, 2.7, 1.2], [1.6, 2.9, 0.2], [4, 1.8, -0.7], [4.4, 0, 1.5], [-3.2, -3.6, 1], [0.6, -5.4, 0.1]]) port(M.sunkenRoof, dx, dy, { turn, seed: Math.round(dx * 3 + 30), r: 0 });

  // ---- the hulk on its bank, the Deep, and the eye of the whirlpool
  for (const [kind, when] of [[M.shutHulk, '-won:hulk'], [M.openHulk, '+won:hulk']] as const) at('hulk')(kind, 0.9, -2, { turn: 0.1, scale: 1.02, when, r: 0 });
  const deep = at('kelpdeep');
  deep(M.greatBell, 0.6, -2, { scale: 1.65, turn: 0.4, r: 1.6 });
  for (const [kind, dx, dy, turn] of [[M.wreck, -3.6, -1.4, 0.7], [M.wreck, 3.7, 1, 2.4], [M.bow, -2.7, 2, 2.6], [M.bow, 3.4, -2.4, 0.2]] as const) deep(kind, dx, dy, { turn, seed: Math.round(dx), r: 0.6 });
  put(M.lostMast, WHIRL.x, WHIRL.y, { scale: 1.5, turn: 0.5, when: '-won:fathom', up: 0.42 });
  put(M.bellBuoy, WHIRL.x, WHIRL.y, { scale: 1.4, when: '+won:fathom', swim: true });

  // ---- side quests and what lies by the way
  at('sealskin')(M.dryingShirt, 0.9, -1.1, { when: '+won:sealskin', scale: 1.2 });
  const cave = at('smugglers');
  cave(M.caveMouth, 0.3, -1.9, { scale: 1.15 });
  const claw = at('clawpit');
  claw(M.boat, -1.7, -1.4, { turn: 0.9, scale: 1.3, seed: 1 });
  at('marram')(M.shellHut, 1.3, -1.8, { turn: -0.3 });
  at('gibbet')(M.fullCage, 0.6, -1.5, { scale: 1.2, when: '-done:cutdown' });
  at('gibbet')(M.emptyCage, 0.6, -1.5, { scale: 1.2, when: '+done:cutdown' });
  const stage = at('ferrystage');
  stage(M.landingStage, 1.1, 0.6, { turn: 0.35 });
  stage(M.flatBoat, 4.4, 3.2, { turn: 0.5, swim: true, r: 0 });
  stage(M.harbourHouse, -1.4, -2, { seed: 4, turn: 0.2 });
  const teeth = at('teeth');
  for (const [kind, dx, dy, nth] of [[M.highStack, -1.7, -2.3, 1], [M.midStack, 1.3, -2.9, 2], [M.midStack, 3.1, -1, 3], [M.highStack, 3.7, -3.6, 4], [M.lowStack, -3.5, 0.2, 5]] as const) teeth(kind, dx, dy, { scale: 1.25, seed: nth, turn: nth, up: -0.1, r: 0 });
  teeth(M.crate, 2.1, 0.7, { up: 0.02, r: 0 });
  at('grotto')(M.seaArch, 0, -1.5, { scale: 1.15 });
  at('bottle')(M.bottleTree, 0.2, -1.1, { scale: 1.1 });
  glow(P.bottle.x, P.bottle.y - 0.8, { color: '#6fd0c0', size: 0.4, up: 0.08 });
  at('whalefall')(M.whaleRibs, 0.4, -1.2, { scale: 1.05, turn: 0.1 });

  // stacks and skerries the cliffs have left behind them
  for (const [x, y, nth] of [[66.5, 22.6, 6], [78.4, 18.6, 7], [89.5, 18.9, 8], [102, 20.6, 9], [113.8, 14.6, 10], [113.2, 9.4, 11], [97, 4.6, 12]]) put(nth % 3 ? M.midStack : M.highStack, x, y, { seed: nth, turn: nth, up: 0.12 });
  for (const [x, y] of [[70, 48.5], [54, 45], [71, 60], [95, 43.5], [108, 26], [118, 63], [36, 66], [60, 31.5], [104, 56], [86, 34.5]]) put(M.skerry, x, y, { seed: Math.round(x), turn: x, scale: 0.55 + (x % 3) * 0.2, up: -land.height(x, y) });

  // the posts over the sands, the floats along the boats' ways, walls on the downs
  for (const [track, line] of land.roads) {
    if (track.open) along(line, track.path ? 2.6 : 1.9, 0.72, 1.6, (x, y, turn, i) => land.wet(x, y) > -0.02 && put(M.wayPost, x, y, { seed: i, turn, scale: 1.3 }));
    else along(line, 2.4, 0, 2.6, (x, y, turn, i) => land.wet(x, y) > 0.06 && put(M.buoy, x, y, { seed: i, turn, swim: true, scale: 0.9 }));
  }
  const downs = scatter(land, 63, 260, (x, y) => (land.wet(x, y) < -0.14 && dunes(x, y) < 0.3 && cliffs(x, y) < 0.5 && land.road(x, y) > 2.4 && land.place(x, y) > 5 && land.river(x, y) > 1.8 ? 0.3 : 0), [1, 1]);
  for (const s of downs.slice(0, 22)) {
    const turn = Math.round(s.turn) * 0.8;
    for (let k = 0; k < 3; k++) {
      const [x, y] = [s.x + Math.cos(turn) * k * 2.2, s.y - Math.sin(turn) * k * 2.2];
      if (land.road(x, y) < 1.7 || land.wet(x, y) > -0.1 || x < 2 || y < 2) break;
      put(M.stoneWall, x, y, { turn, seed: k });
      take(x, y, 1);
    }
  }
  // ---- the flats of the south-west: ribs of old ships, what the sea has left, things to sit on for the gulls
  for (const [x, y, turn, kind, scale] of [[9.4, 66, 0.35, M.wreck, 1.35], [6.4, 50.6, 2.5, M.bow, 1.2], [19.6, 67.4, -0.5, M.bow, 0.95], [34.4, 66.4, 0.9, M.wreck, 0.9]] as const) {
    put(kind, x, y, { turn, seed: Math.round(x), scale, up: -0.035 });
    take(x, y, 2);
  }
  for (const s of scatter(land, 66, 900, (x, y) => (flats(x, y) > 0.5 && land.road(x, y) > 1.2 && land.river(x, y) > 0.8 && !builtUp(x, y) ? 0.09 : 0), [0.7, 1.2])) put(Math.round(s.turn * 10) % 3 ? M.driftwood : M.shells, s.x, s.y, { turn: s.turn, scale: s.s, seed: Math.round(s.turn * 9) });
  for (const [x, y] of [[9.4, 64.4], [10.2, 67.6], [6.2, 49], [13.2, 61.6], [16.8, 62.4], [16.9, 64.6], [7.9, 57.6], [24.2, 66.8], [27.2, 67.6], [34.6, 64.9]]) put(M.gull, x, y, { turn: x * 3, scale: 0.9 });
  fire(P.marram.x - 1.2, P.marram.y - 0.6, { size: 0.24, up: 0.01 });
  return builtUp;
}

// ---------------------------------------------------------------- what grows there

function grow(land: Land, quality: Quality, builtUp: (x: number, y: number) => boolean): Plant[] {
  const many = SHARE[quality];
  const free = (x: number, y: number) => land.road(x, y) > 0.75 && land.place(x, y) > 1.6 && land.river(x, y) > 0.7 && !builtUp(x, y);
  const dry = (x: number, y: number) => land.wet(x, y) < -0.035;
  const grass = scatter(land, 11, Math.round(17000 * many), (x, y) => (dry(x, y) && free(x, y) ? dunes(x, y) * smoothstep(0.3, 0.6, vnoise(x * 0.35, y * 0.35, 40)) * 0.75 + 0.03 : 0), [0.55, 1]);
  const pink = scatter(land, 12, Math.round(7000 * many), (x, y) => (dry(x, y) && free(x, y) ? smoothstep(0.55, 0.72, vnoise(x * 0.22, y * 0.22, 41)) * (0.3 + cliffs(x, y) * 0.6) * (1 - dunes(x, y)) : 0), [0.6, 1.15]);
  const green = scatter(land, 13, Math.round(8000 * many), (x, y) => (dry(x, y) && free(x, y) ? (1 - dunes(x, y)) * 0.3 : 0), [0.4, 0.75]);
  // wind-bent thorns in the lee of the hills, few
  const thorns = scatter(land, 14, 5200, (x, y) => (dry(x, y) && free(x, y) && land.road(x, y) > 1.2 ? smoothstep(4, 9, inland(x, y)) * (1 - dunes(x, y)) * (1 - cliffs(x, y)) * smoothstep(0.52, 0.7, vnoise(x * 0.13, y * 0.13, 44)) * 0.7 : 0), [SMALL * 0.6, SMALL * 0.95]);
  const rocks = scatter(land, 15, 9000, (x, y) => {
    const wet = land.wet(x, y);
    if (!free(x, y) || land.road(x, y) < 1.1 || wet > 0.16) return 0;
    return rockAt(x, y) * (wet > -0.05 ? 0.42 : 0.05) + (wet > -0.03 && wet < 0.08 ? 0.012 : 0);
  }, [0.18, 0.62], [0.55, 0.35]);
  const weed = scatter(land, 16, Math.round(9000 * many), (x, y) => {
    const wet = land.wet(x, y);
    if (wet < 0.012 || wet > 0.2 || land.road(x, y) < 0.7) return 0;
    return near(P.kelpdeep, x, y, 7.5) * 0.7 + near(P.brinehall, x, y, 6) * 0.25 + rockAt(x, y) * 0.3 + smoothstep(0.62, 0.75, vnoise(x * 0.2, y * 0.2, 46)) * 0.16;
  }, [0.5, 1.1]);
  const bent: [number, number, number] = [0.72, 0.86, 0.9];
  const rock = () => fromAbove(boulder(5, '#6f7470', '#343a37'), -0.2);
  return [
    { near: marram(3), spots: quality === 'low' ? [] : grass, small: true },
    { near: cushion(4, '#e58fae', '#6f8a55'), spots: quality === 'low' ? [] : pink },
    { near: tuft(5, '#a3b070', '#56683f').scale(0.6, 0.7, 0.6), spots: quality === 'low' ? [] : green, small: true },
    { ...bothShapes(recoloured('oak', bent).scale(1.25, 0.72, 1).rotateZ(-0.16), recoloured('oak', bent, true).scale(1.25, 0.72, 1).rotateZ(-0.16)), spots: thorns },
    { near: rock(), far: rock(), spots: rocks },
    { near: kelp(6), spots: weed },
  ];
}

// ---------------------------------------------------------------- its lights

const told = (facts: readonly string[]) => facts.includes('bell:told');
const kept = (facts: readonly string[], fact: string) => !facts.includes('bell:given') && (facts.includes(fact) || told(facts) || facts.includes('bell:silenced'));
const BEAMS: readonly Beam[] = [
  { x: P.lampfall.x + 0.9, y: P.lampfall.y - 1.3, up: 1.38, color: '#ffd68a', reach: 17, lit: (f) => kept(f, 'lit:lampfall') },
  { x: P.foglight.x + 1.3, y: P.foglight.y - 1.9, up: 0.93, color: '#dcebff', reach: 20, lit: (f) => kept(f, 'won:foglight') },
  { x: P.saltchapel.x - 1.5, y: P.saltchapel.y - 1.4, up: 0.62, color: '#ffd68a', reach: 10, lit: told },
  { x: P.teeth.x - 1.7, y: P.teeth.y - 2.3, up: 0.98, color: '#dcebff', reach: 12, lit: told },
  { x: P.brinehall.x + 5.4, y: P.brinehall.y - 2.6, up: 0.95, color: '#ffd68a', reach: 12, lit: told },
  { x: P.gullrest.x - 6.4, y: P.gullrest.y - 1.4, up: 0.95, color: '#ffd68a', reach: 13, lit: told },
  { x: P.hulk.x - 5.2, y: P.hulk.y - 0.5, up: 0.52, color: '#ffc070', reach: 10, lit: told },
];

/** Where the fishing boats go: round the islands, clear of the sands. */
const COURSES: Pt[][] = ([
  [[44, 40], [50, 48], [56, 62], [70, 66], [80, 68]],
  [[102, 40], [106, 32], [116, 28], [122, 20]],
  [[66, 32], [70, 24.5], [82, 22], [87, 27], [86, 36]],
  [[92, 52], [100, 57.5], [112, 61], [122, 56]],
] as Pt[][]).map((l) => sample(l, l.length * 26));

export const COAST_LAND: LandRecipe = {
  id: 'coast',
  sheet,
  places: P,
  tracks,
  told: ['lit:lampfall', 'done:cutdown', 'bell:told', 'bell:silenced', 'bell:given'],
  via: {
    // round the harbour
    'saltmere-lampfall': [[29.4, 32.8], [26.8, 37], [28.6, 42.4], [34.6, 45.6]],
    'smugglers-foglight': [[80, 13.2], [90, 13.4], [99, 13.6]],
    'smugglers-whalefall': [[78, 11.4], [83.5, 9.8]],
    'lampfall-grotto': [[P.lampfall.x + 3.4, P.lampfall.y + 4.5], [P.grotto.x + 1.6, P.grotto.y - 5]],
    'hulk-fathom': [[P.hulk.x + 8, P.hulk.y + 5], [P.fathom.x - 7, P.fathom.y - 1]],
    'gullrest-brinehall': [[P.gullrest.x - 1.6, P.gullrest.y - 6], [P.brinehall.x - 0.6, P.brinehall.y + 5]],
  },

  floor: floorAt,
  relief: reliefAt,
  mountain: (x, y) => cliffs(x, y) * smoothstep(-1, 0.5, inland(x, y)),
  nature: (x, y) => [rockAt(x, y), dunes(x, y)],
  streams: [{ line: CREEK, wide: 0.7, deep: '#3c5f5e', shallow: '#8aa08a', flow: 0.35 }],
  pools: [
    ...[[1.8, -0.2, 0.9], [0.2, 1.9, 0.7], [-2, 1.4, 0.8], [2.6, 2.2, 0.55]].map(([dx, dy, r]) => ({ x: P.clawpit.x + dx, y: P.clawpit.y + dy, r, ragged: 0.25, deep: '#1f6f78', shallow: '#7fc0ae' })),
    ...LEFT_POOLS.map((p) => ({ ...p, ragged: 0.7, deep: '#2f7f86', shallow: '#a8cdb4' })),
  ],
  crests: true,
  sea: { levels: [EBB, FLOOD, EBB, FLOOD], deep: '#123f55', shallow: '#5fb0a6', clear: 0.12, surf: 1, weed: 0, whirl: WHIRL },
  // under the timed roads the sands stand between the two tides, and shallows spread round them
  sculpt: (x, y, h, { timed: d }) => {
    if (d > 6.5 || h > SANDS) return h;
    const bar = mix(SANDS + (vnoise(x * 0.7, y * 0.7, 28) - 0.5) * 0.012, -0.17, smoothstep(0.9 + vnoise(x * 0.3, y * 0.3, 29) * 1.7, 6.5, d) ** 0.55);
    return Math.max(h, bar);
  },

  tones: {
    base: '#7c8a5e',
    over: [
      ['#a7a26a', (_l, x, y) => smoothstep(0.4, 0.8, vnoise(x * 0.12, y * 0.12, 33)) * 0.7],
      ['#5f7350', (_l, x, y) => smoothstep(0.5, 0.75, vnoise(x * 0.2, y * 0.2, 34)) * 0.55],
      ['#d8c794', (_l, x, y, n) => dunes(x, y) * (0.72 + n * 0.3)],
      ['#8f9a5e', (_l, x, y) => dunes(x, y) * smoothstep(0.48, 0.68, vnoise(x * 0.35, y * 0.35, 40)) * 0.5],
      ['#dccb9c', (_l, x, y, n) => Math.max(near(P.whalefall, x, y, 4.4, 0.7), near(P.wreckers, x, y, 4, 0.6)) * (0.75 + n * 0.3)],
      ['#e2d2a4', (l, x, y, n) => smoothstep(-0.1, -0.045, l.wet(x, y) + (n - 0.5) * 0.03) * (1 - rockAt(x, y) * 0.8)],
      ['#c3ab78', (l, x, y) => smoothstep(-0.03, 0.02, l.wet(x, y)) * (1 - rockAt(x, y))],
      ['#6d7a52', (l, x, y, n) => smoothstep(0.09, 0.2, l.wet(x, y)) * smoothstep(0.42, 0.62, vnoise(x * 0.3, y * 0.3, 46) + (n - 0.5) * 0.3) * 0.75],
      ['#51583a', (_l, x, y, n) => near(P.kelpdeep, x, y, 6.5) * (0.45 + n * 0.5)],
      ['#3d4644', (l, x, y, n) => rockAt(x, y) * smoothstep(-0.1, 0.02, l.wet(x, y)) * (0.7 + n * 0.3)],
      ['#b9a877', (l, x, y, n) => 1 - smoothstep(0.4, 1.1, l.river(x, y) + (n - 0.5) * 0.7)],
    ],
  },
  roads: { edge: 'rgba(96,88,60,0.45)', bed: '#c2ae80', worn: 'rgba(232,218,178,0.6)', trodden: '196,176,132' },
  paintUnder: paintSands,
  paintOver: (g, land, r) => (paintFlats(g, land, r), paintWalls(g, land)),
  untrodden: (x, y) => rockAt(x, y) > 0.4 && inland(x, y) < 0,
  skin: /* glsl */ `
        // dark rock in tilted beds wherever it is steep, white where the gulls sit
        float bed = vnoise(vec2(vAt.y * 22.0 + vAt.x * 2.4 + n * 1.2, vAt.x * 0.8 + vAt.z * 1.3));
        vec3 rock = mix(vec3(0.055, 0.062, 0.062), vec3(0.215, 0.225, 0.215), bed * 0.6 + n * 0.4);
        rock = mix(rock, vec3(0.55, 0.56, 0.52), smoothstep(0.66, 0.8, vnoise(vAt.xz * 11.0 + vAt.y * 3.0)) * smoothstep(0.25, 0.7, vAt.y) * 0.3);
        float bare = max(smoothstep(0.90, 0.66, up + (n - 0.5) * 0.16) * smoothstep(0.12, 0.5, vNature.x), smoothstep(0.75, 0.55, up));
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, bare);
        // sand in ribs where the tide has been, long ripples on the dunes
        float tidal = smoothstep(-0.07, -0.02, vAt.y) * smoothstep(0.05, 0.02, vAt.y) * (1.0 - vNature.x);
        float rib = sin(dot(at, vec2(58.0, 17.0)) + vnoise(at * 7.0) * 5.0);
        diffuseColor.rgb *= 1.0 + tidal * rib * 0.11;
        diffuseColor.rgb *= 1.0 + vNature.y * 0.07 * sin(dot(vAt.xz, vec2(34.0, 21.0)) + vnoise(at * 4.0) * 6.0) * step(0.05, vAt.y);
        // wet and dark as far up as the last water came
        float wet = smoothstep(uSea + 0.05, uSea + 0.012, vAt.y + (n - 0.5) * 0.018);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.66, 0.70), wet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.64, 0.71), uSnow * 0.55 * smoothstep(0.42, 0.6, n * 0.6 + vnoise(at * 1.9) * 0.4) * smoothstep(0.5, 0.85, up) * step(0.05, vAt.y));`,

  seams: [54, 90],
  furnish,
  grow,
  raise: (on: WonderStage) => raiseBeams(on, BEAMS),
  life: {
    flocks: ([
      ['saltmere', 6, 6, 9, 1.2, 0.9], ['teeth', 1, -2, 14, 0.75, 1.15], ['gullrest', -3, -3, 8, 1.1, 0.9], ['smugglers', 5, 3, 9, 1, 1.35], ['wreckers', 4, 4, 5, 0.8, 0.8], ['kelpdeep', 0, 0, 7, 0.9, 0.7], ['foglight', -5, 4, 8, 1, 1.5], ['ferrystage', 6, 4, 5, 0.9, 0.7], ['clawpit', 6, -3, 5, 0.9, 0.7],
    ] as Array<[PlaceId, number, number, number, number, number]>).map(([over, dx, dy, n, wide, high], i) => ({ over, dx, dy, n, wide, high, size: 0.085, color: i % 3 === 1 ? '#e6e6e2' : '#f7f7f2' })),
    travellers: [
      { model: cart, size: 0.125, shade: [1.5, 4.2], speed: 1.1, halt: 0.14, aside: 0.16, who: (land) => onRoads(land, 0.1, [{ a: 'gibbet', b: 'wreckers', when: 'won:wreckers' }], (t) => !onSands(t) && t.land === 'shore') },
      { model: sailboat, size: 0.17, shade: [1.6, 3.6], speed: 0.8, halt: 0, aside: 0, who: () => COURSES.map((line) => ({ line, seen: [] })) },
    ],
    herds: [
      {
        model: seal,
        shade: [1, 1.7],
        roam: 0.12,
        who: (_land, r) =>
          [[-1.4, 0.3], [0.2, 0.9], [1.5, -0.4], [-2.9, 1.6], [-2.2, 2], [2.7, 1.3], [3.3, 1.7], [1.1, 0.5], [-0.6, -0.9]].map(([dx, dy], i) => ({ x: P.sealskin.x + dx, y: P.sealskin.y + dy, a: r() * 6, s: 0.17 + r() * 0.05, seen: 'sealskin', when: i === 8 ? 'won:sealskin' : undefined })),
      },
    ],
    sitters: [],
  },
  falling: [
    // spray under the cliffs, and snow on the days that bring it
    { many: 420, share: (l, x, y) => (l.wet(x, y) > 0.02 && l.wet(x, y) < 0.3 ? rockAt(x, y) : 0), colors: ['#ffffff', '#dfeef0'], size: [0.02, 0.02], rate: 0.45, high: -0.3, side: -0.2, sway: [0.03, 3], when: 'always' },
    { many: 900, few: 200, share: (l, x, y) => (l.wet(x, y) < 0 ? 0.6 : 0.2), colors: ['#f9fbff', '#f9fbff'], size: [0.024, 0.016], rate: 0.13, high: 1, side: 0.7, sway: [0.05, 0.8], when: 'snow' },
  ],

  hours: [
    { key: '#ffeedd', keyI: 2.6, sky: '#dae7f0', ground: '#6f786e', hemi: 1.4, from: [8, 4.2, 3.2], room: '#15191c', glow: 0.35, awake: 1 },
    { key: '#fffaf0', keyI: 3, sky: '#cfe3f5', ground: '#75806e', hemi: 1.25, from: [-3, 9, 5], room: '#181b1d', glow: 0, awake: 1 },
    { key: '#ffb08a', keyI: 2.8, sky: '#a9b6e0', ground: '#7c6a74', hemi: 1.6, from: [-7.5, 4, 5], room: '#141018', glow: 0.85, awake: 0.8 },
    { key: '#a8d0f2', keyI: 1.9, sky: '#5c86b8', ground: '#223a44', hemi: 1.35, from: [4.5, 7.5, 2.4], room: '#04090d', glow: 1, awake: 0 },
  ],
  skies: { snow: { snow: 0.8 }, clear: { snow: 0 }, mist: { snow: 0 }, rain: { snow: 0, mist: 0.45 } },
  wool: { bank: '#e4ecee', mist: '#dfe8ea' },
  sight: (seen) => [
    ...(seen.includes('fathom') ? [[WHIRL.x, WHIRL.y] as Pt] : []),
    ...(seen.includes('ferrystage') ? ([[52, 38], [44, 40]] as Pt[]) : []),
  ],
  table: { layers: [[0, '#8f845c'], [0.06, '#6f6448'], [0.35, '#4c5250'], [0.5, '#3c4342'], [1, '#2b3132']], frame: 'dark' },
};
