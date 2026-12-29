// The Greendeep (../recipe.ts): one forest from edge to edge, its giants as tall as towers, and still green
// water winding through all of it round an island in the middle. By night caps shine along ways that by day nobody finds.

import { REGIONS } from '../../../content/world/regions';
import { rng, smoothstep, vnoise } from '../../../lib/math';
import { boulder, tuft } from '../../models/nature';
import type { Quality } from '../../types';
import { SMALL } from '../build';
import { cart, hind, punt, toad } from '../creatures';
import { bothShapes, caps, cushion, giantTree, pads, recoloured, stump, treeFern, undergrowth } from '../flora';
import { bump, mix, sample, type Land, type Pt } from '../land';
import { onRoads } from '../life';
import { stroke } from '../paint';
import type { LandRecipe } from '../recipe';
import type { Scenery } from '../scenery';
import { fromAbove, type Plant, type Spot } from '../woods';
import { along, apart, hidesNothing, inside, islet, near, placeAt, round, scatter, SHARE, standing, toLine } from './common';
import * as M from './deepModels';

const { places: P, tracks, sheet } = REGIONS.deep;

// ---------------------------------------------------------------- water and the ground between

const ISLE = P.rootthrone;
/** The Stillwater: from the falls, past the idols, once and a half round the middle. */
const STILL = sample([[P.lanternfall.x + 3.2, P.lanternfall.y + 0.6], [118.6, 27.6], [P.idolway.x - 5.6, P.idolway.y - 5], [101.4, 39.6], [96, 42], [86, 46], [72, 46], [57, 43.4], [51.6, 33], [57.6, 23.6], [68, 20.8], [78.6, 22.8], [84.4, 31.4], [81, 40], [74.4, 40.6]], 260);
/** Its other arm, by the sawyers' town and off the sheet. */
const ARM = sample([[56.4, 43.8], [50.6, 48], [P.drownedsteps.x - 0.6, P.drownedsteps.y - 5], [38, 55], [26, 59.4], [P.rootfast.x, P.rootfast.y + 5], [8, 61.6], [-3, 62.4]], 120);
const width = (y: number, x: number) => (x > 88 ? 2.5 : 1.7) + (vnoise(x * 0.12, y * 0.12, 4) - 0.5) * 1;
const MIRES = [{ x: P.toadmere.x, y: P.toadmere.y, rx: 7, ry: 5.2 }, { x: P.leechfen.x, y: P.leechfen.y, rx: 8, ry: 4 }, { x: P.glowpool.x, y: P.glowpool.y, rx: 5, ry: 4.2 }, { x: P.rootfast.x, y: P.rootfast.y + 5, rx: 5.6, ry: 2.8 }];
/** Tiles to a shore: above 0 in water. */
function water(x: number, y: number): number {
  const sway = (vnoise(x * 0.5, y * 0.5, 6) - 0.5) * 0.9;
  let w = Math.max(width(y, x) - toLine(STILL, x, y), 2.1 - toLine(ARM, x, y), 1.6 - Math.abs(Math.hypot(x - ISLE.x, y - ISLE.y) - 7.7)) + sway;
  for (const m of MIRES) w = Math.max(w, islet(x, y, m, m.rx, m.ry, 0.5) * m.ry);
  return w;
}
/** The one cliff of the wood: what lies behind it, to the north-east. */
const CLIFF: Pt[] = [[105, -8], [104.4, 5], [107, 13], [111, 17], [P.lanternfall.x - 1, P.lanternfall.y - 2.6], [P.lanternfall.x + 5, P.lanternfall.y - 2.4], [128, 20.8], [150, 22], [150, -8]];
const above = (x: number, y: number) => (x < 98 || y > 26 ? -9 : inside(CLIFF, x, y) + (vnoise(x * 0.5, y * 0.5, 8) - 0.5) * 1.2);
/** The vine bridge hangs over it. */
const GORGE = sample([[113.6, 48.6], [111.6, 54], [112.6, 60.6], [111.4, 66], [113, 75]], 60);

const island = (p: { x: number; y: number }, x: number, y: number, r: number) => near(p, x, y, r, 0.55);
function floorAt(x: number, y: number): number {
  let h = 0.12 + (vnoise(x * 0.08, y * 0.08, 2) - 0.4) * 0.16 + bump(x, y, P.heartwood.x - 1, P.heartwood.y - 5, 15) * 0.26 + bump(x, y, 13, 10, 18) * 0.12 + smoothstep(50, 72, y) * smoothstep(60, 100, x) * 0.1;
  // (sheer where the falls come down; elsewhere a road finds a way up)
  h += 0.86 * smoothstep(-0.2, mix(6.5, 0.7, near({ x: P.lanternfall.x + 3, y: P.lanternfall.y }, x, y, 6)), above(x, y));
  h = mix(h, -0.15, smoothstep(-0.9, 0.9, water(x, y)));
  let dry = 0;
  for (const p of Object.values(P)) dry = Math.max(dry, island(p, x, y, p === P.leechfen || p === P.toadmere ? 2.4 : 3.6));
  return Math.max(h, mix(h, 0.075, dry));
}
function reliefAt(x: number, y: number): number {
  const w = water(x, y);
  let h = floorAt(x, y);
  if (w > 0) return h;
  if (above(x, y) > -0.6) h = Math.max(h, 0.12 + 0.86 * smoothstep(-0.4, 0.5, above(x, y)) + smoothstep(1, 5, above(x, y)) * vnoise(x * 0.3, y * 0.3, 11) * 0.12);
  // hummocks and wet hollows: there is standing water wherever one leaves the road
  const bumpy = (vnoise(x * 0.42, y * 0.42, 13) - 0.42) * 0.22 + (vnoise(x * 0.9, y * 0.9, 14) - 0.5) * 0.05;
  const hollow = smoothstep(0.7, 0.8, vnoise(x * 0.23 + 4, y * 0.23, 15)) * (above(x, y) < -1 ? 0.24 : 0);
  return h + bumpy * smoothstep(0, -1.6, w) - hollow;
}
const cliffy = (x: number, y: number) => Math.max(smoothstep(2.4, 0.4, Math.abs(above(x, y))), smoothstep(2, 0.8, toLine(GORGE, x, y)));

/** The water by day, and the places where the night's ways begin and end. */
const DAY = 0.036;
const ENDS = tracks.filter((t) => t.open).flatMap((t) => [P[t.a as keyof typeof P], P[t.b as keyof typeof P]]);
/** Where the caps grow that light the night's ways. */
const nightRoads = (land: Land) => [...land.roads].filter(([t]) => t.open).map(([, line]) => line);

// ---------------------------------------------------------------- what it is painted with

function paintOver(g: CanvasRenderingContext2D, land: Land, r: () => number) {
  // the night's ways: moss, and stones to step on
  for (const line of nightRoads(land)) {
    stroke(g, line, 1.15, 'rgba(96,142,58,0.75)');
    stroke(g, line, 0.6, 'rgba(142,184,84,0.6)');
    line.forEach(([x, y], i) => i % 2 && stroke(g, [[x - 0.12, y + (r() - 0.5) * 0.3], [x + 0.14, y + (r() - 0.5) * 0.3]], 0.26, 'rgba(178,184,150,0.85)'));
  }
  // the sawyers' roads are laid with planks; roots lie over the others
  for (const [track, line] of land.roads) {
    if (track.open || track.land !== 'greendeep') continue;
    const planked = line[0][0] < 62 && line[0][1] > 45;
    for (let i = 1; i < line.length; i += planked ? 1 : 3) {
      const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
      if (land.wet(bx, by) > 0) continue;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / len) * 0.34, ((bx - ax) / len) * 0.34];
      if (planked) stroke(g, [[bx - nx, by - ny], [bx + nx, by + ny]], 0.2, i % 2 ? 'rgba(186,150,96,0.9)' : 'rgba(150,116,70,0.9)');
      else if (r() < 0.6) stroke(g, [[bx - nx * 1.6, by - ny * 1.6 + 0.1], [bx, by], [bx + nx * 1.7, by + ny * 1.7 - 0.12]], 0.08, 'rgba(70,56,34,0.55)');
    }
  }
}

// ---------------------------------------------------------------- what stands there

function furnish(on: Scenery): (x: number, y: number) => boolean {
  const { land, put, glow } = on;
  const { take, builtUp } = standing();
  const at = (p: string) => placeAt(on, take, P[p]);

  // ---- Rootfast, in the roots of a giant that died standing
  const root = at('rootfast');
  root(M.deadGiant, 0.2, -3.8, { scale: 1.15, r: 4 });
  round(land, P.rootfast, 14, [3.2, 9], { seed: 61, room: 2.5, road: 1.4, squash: 0.75, fit: (x, y) => land.height(x, y) > -0.12 && Math.hypot(x - P.rootfast.x, y - P.rootfast.y + 3.8) > 3.4 }).forEach(({ x, y, turn }, i) => {
    const up = Math.max(0, 0.03 - land.height(x, y));
    put(M.rootHouse, x, y, { turn, seed: i, up });
    put(M.stoveSmoke, x, y, { turn, up, when: '+built:stoves' });
    take(x, y, 1.5);
  });
  root(M.millWheel, 3.4, 4.2, { turn: 0.5, up: 0.12 });
  for (const [dx, dy, turn] of [[-3.8, 2, 0.3], [4.8, -1.6, 1.1], [-5.6, -1.6, 0.1]]) root(M.plankStack, dx, dy, { turn, seed: Math.round(dx + 9) });
  // ---- Highbough, in the branches
  const bough = at('highbough');
  bough(M.villageTree, 0, -3.1, { scale: 1.02, r: 4.2 });
  bough(M.villageSprout, -7, -2.5, { scale: 1, turn: 0.06, r: 2.4 });
  bough(M.villageSprout, 7, -2.7, { scale: 1, turn: 3.2, seed: 9, r: 2.4 });
  bough(M.slipHouse, 3.3, 1.9, { turn: -0.3, scale: 1.1, when: '+built:sliphouse', r: 1.8 });
  for (const [dx, dy, up] of [[-2.4, -2, 0.5], [2.3, -2.2, 0.5], [0, -1, 0.42], [-1.6, -2.4, 0.95], [1.7, -2.6, 0.95], [0, -2.2, 1.3], [-7, -2, 0.65], [7, -2.2, 0.65]]) glow(P.highbough.x + dx, P.highbough.y + dy, { color: '#a8682c', size: 0.34, up });

  // ---- the chapters
  for (const [kind, when] of [[M.sawPits, '-won:sawpit'], [M.greenPits, '+won:sawpit']] as const) at('sawpit')(kind, 0.4, -2.5, { turn: 0.12, scale: 1.05, when, r: 2.9 });
  at('sawpit')(M.plankStack, 3.6, 0.6, { turn: 0.7 });
  at('drownedsteps')(M.drownedStair, 0, -1.7, { scale: 1.05, r: 2 });
  const weep = at('weepingwood');
  for (const [dx, dy, nth] of [[-2.6, -1.9, 1], [-0.6, -3.1, 2], [1.9, -2.4, 3], [3.4, -0.4, 4], [-3.9, 0.5, 5], [0.6, -5.4, 6], [-3.6, -4.4, 7], [4.4, -3.7, 8]]) if (land.road(P.weepingwood.x + dx, P.weepingwood.y + dy) > 0.7) weep(M.weepingTrunk, dx, dy, { seed: nth, turn: nth, r: 1.2 });
  weep(M.sleepers, 0.2, -1.1, { when: '-won:weepingwood', r: 0 });
  weep(M.redScarf, -1.3, -1, { when: '+won:weepingwood', scale: 1.1, r: 0 });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + 0.2;
    const [x, y] = [P.sporehall.x + Math.cos(a) * 4.1, P.sporehall.y - 0.6 + Math.sin(a) * 3.3];
    if (land.road(x, y) < 1.1) continue;
    // (the southern ones are the small ones)
    put(M.greatCap, x, y, { seed: i, turn: i, scale: Math.sin(a) > 0.3 ? 0.62 : 1.05 });
    if (i % 3 === 0) put(M.puff, x, y, { when: '-won:sporehall' });
    glow(x, y, { color: i % 3 === 1 ? '#985814' : '#18688c', size: 0.8, up: 0.42 });
    take(x, y, 1.6);
  }
  for (let i = 0; i < 12; i++) {
    const [x, row] = [P.idolway.x - 5.4 + (i % 6) * 2.05, P.idolway.y - 2.9 + Math.floor(i / 6) * 4.7 + (i % 6) * 0.12];
    // (a road that runs through the row pushes one of them out of it)
    const y = [0, 1, -1, 1.8, -1.8, 2.6].map((d) => row + d).find((at) => land.road(x, at) > 0.95 && land.wet(x, at) < -0.02);
    if (y === undefined) continue;
    const on = { turn: i < 6 ? 0 : 0.2, scale: 1.25 };
    put(i % 4 ? M.sittingIdol : M.standingIdol, x, y, { ...on, when: '-won:idolway' });
    put(M.sittingIdol, x, y, { ...on, when: '+won:idolway' });
    take(x, y, 1.9);
  }
  const mound = at('seedvault');
  for (const [kind, when] of [[M.shutVault, '-won:seedvault'], [M.openVault, '+won:seedvault']] as const) mound(kind, 0, -3, { when, scale: 1.02, r: 3.5 });
  mound(M.shoots, 0, -3, { when: '+seed:sown', scale: 1.02, r: 0 });
  for (const [kind, when] of [[M.cutHeart, '-won:heartwood'], [M.boundHeart, '+won:heartwood']] as const) at('heartwood')(kind, 0.4, -4.4, { when, scale: 1.12, r: 5 });
  const throne = at('rootthrone');
  throne(M.rootHall, 0, -1.8, { scale: 1.1, r: 3.6 });
  throne(M.throned, 0, -1.7, { scale: 1.1, when: '-won:rootthrone', r: 0 });
  throne(M.youngTree, 0, -1.4, { scale: 1.3, when: '+grove:grafted', r: 0 });
  glow(ISLE.x, ISLE.y - 1.6, { color: '#c8f080', size: 0.9, up: 0.3, day: 0.2, when: '-won:rootthrone' });
  for (const { x, y } of NINE) {
    take(x, y, 1.8);
    put(M.bareGiant, x, y, { when: '+grove:forgotten', scale: 1.05, turn: x });
    put(M.slips, x, y, { when: '+grove:written', scale: 1.05 });
  }

  // ---- side quests, and what lies by the way
  const mere = at('toadmere');
  mere(M.jetty, 1.2, 0.8, { turn: 0.5, r: 1 });
  mere(M.puntBoat, 3.6, 2, { turn: 0.7, swim: true, r: 0 });
  for (const s of [0, 1, 2]) glow(P.toadmere.x + 1.5 + s * 0.6, P.toadmere.y + 1.2 + s * 0.7, { color: s % 2 ? '#ffd070' : '#9cf0a0', size: 0.42, up: 0.16 });
  for (let i = 0; i < 8; i++) {
    const [x, y] = [P.leechfen.x - 5 + i * 1.4, P.leechfen.y - 1.7 - Math.sin(i * 0.8) * 0.5];
    if (land.road(x, y) < 0.5) continue;
    put(M.jarPost, x, y, { swim: true });
    glow(x, y, { color: '#c8f070', size: 0.32, up: 0.2, swim: true });
  }
  at('ringstump')(M.danceStump, 0, -2.3, { scale: 1.05, r: 3 });
  at('ringstump')(M.flowers, 0, -2.3, { scale: 1.05, when: '+slip:read', r: 0 });
  at('honeycomb')(M.honeyTree, 0, -2, { scale: 1.1, r: 2.6 });
  glow(P.honeycomb.x + 0.2, P.honeycomb.y - 1, { color: '#ffb830', size: 0.5, up: 0.2, day: 0.12 });
  at('mossgiant')(M.mossGiant, 0.2, -2, { scale: 1.35, turn: 0.08, r: 3.6 });
  for (const dx of [-3.4, 3.4]) take(P.mossgiant.x + dx, P.mossgiant.y - 1.6, 3);
  at('oldnest')(M.greatNest, 0, -1.8, { scale: 1.05, r: 2.4 });
  at('firstseed')(M.appleTree, 0, -1.6, { scale: 1.9, r: 2.6 });
  glow(P.glowpool.x + 0.2, P.glowpool.y - 2, { color: '#2f9c90', size: 1.3, up: 0.05, day: 0.12 });
  for (const [x, y, nth] of [[88.6, 49.8, 1], [104.6, 28, 2], [86, 10.4, 3], [58, 26.6, 4], [71.6, 49.6, 5], [23.6, 42.4, 6], [102.6, 20.4, 7]]) {
    if (land.road(x, y) < 1) continue;
    put(M.stairRuin, x, y, { seed: nth, turn: nth, scale: 1.05, up: 0.02 });
    take(x, y, 2);
  }

  // stones to step on in the mires, the sawyers' rail, the caps' light, the line of light down the river
  for (const [track, line] of land.roads) {
    if (track.land === 'mire' && !track.open) along(line, 0.7, 0, 1.6, (x, y, turn, i) => land.wet(x, y) > 0.02 && land.wet(x, y) < 0.12 && put(M.steppingStone, x + (i % 2 ? 0.12 : -0.12), y, { swim: true, seed: i, turn, scale: 0.8 }));
    if (!track.open && track.land === 'greendeep' && line[0][0] < 62 && line[0][1] > 45) along(line, 1.35, 0.6, 1.6, (x, y, turn, i) => {
      if (land.wet(x, y) > 0) return;
      put(M.handrail, x, y, { turn, seed: i, when: '+built:handrail', scale: 0.92 });
      if (i % 3 === 0) glow(x, y, { color: '#ffc060', size: 0.34, up: 0.19, when: '+built:handrail' });
    });
    if (track.open) along(line, 2.3, 0, 0.6, (x, y, _turn, i) => glow(x + Math.sin(i * 2.4) * 0.6, y + Math.cos(i * 2.4) * 0.5, { color: i % 4 === 2 ? '#a86018' : '#187a9c', size: 0.46, up: 0.06 }));
  }
  STILL.forEach(([x, y], i) => i < 105 && i % 6 === 0 && glow(x + Math.sin(i) * 0.5, y, { color: '#1f5f9c', size: 0.75, up: 0.04, when: '+lit:lanternfall', swim: true }));
  for (let i = 0; i < 6; i++) glow(P.lanternfall.x + 3.1 + (i % 2) * 0.3, P.lanternfall.y - 2.2 + i * 0.35, { color: '#3f7fa8', size: 0.6, up: 0.55 - i * 0.12, day: 0.1, when: '+lit:lanternfall' });
  return builtUp;
}

/** The ring of nine round the moat, their crowns nearly touching. */
const NINE = Array.from({ length: 9 }, (_, i) => ({ x: ISLE.x + Math.cos(i * 0.698 + 0.35) * 12.4, y: ISLE.y + Math.sin(i * 0.698 + 0.35) * 10.2 }));

// ---------------------------------------------------------------- what grows there

function grow(land: Land, quality: Quality, builtUp: (x: number, y: number) => boolean): Plant[] {
  const many = SHARE[quality];
  const dry = (x: number, y: number) => land.wet(x, y) < -0.015 && toLine(GORGE, x, y) > 1.6;
  const free = (x: number, y: number) => dry(x, y) && land.road(x, y) > 0.95 && land.place(x, y) > 1.8 && !builtUp(x, y);
  /** Fewer where the saws have been, none on the moths' meadow. */
  const wood = (x: number, y: number) => (1 - near(P.rootfast, x, y, 15, 0.5) * 0.75) * (1 - near(P.mothfield, x, y, 7, 0.75)) * (1 - near(P.firstseed, x, y, 4.4, 0.8)) * (1 - near(P.sporehall, x, y, 6.6, 0.8));
  const nine: Spot[] = NINE.map(({ x, y }, i) => ({ x, y, s: SMALL * 1.08, turn: i * 1.7, tone: 0.95 + (i % 3) * 0.06 }));
  const giants: Spot[] = apart(scatter(land, 91, 9000, (x, y) => {
    if (builtUp(x, y) || land.wet(x, y) > 0.05 || nine.some((o) => Math.hypot(o.x - x, o.y - y) < 6.4) || land.place(x, y) < 4) return 0;
    return hidesNothing(land, x, y, 1.05, 1.5) ? wood(x, y) * (0.45 + smoothstep(60, 110, x) * smoothstep(50, 20, y)) : 0;
  }, [SMALL * 0.78, SMALL * 1.12], [0.85, 0.25]), 5.2).slice(0, 54);
  const clear = (x: number, y: number) => !giants.some((o) => Math.hypot(o.x - x, o.y - y) < 1.5) && !nine.some((o) => Math.hypot(o.x - x, o.y - y) < 1.6);
  const trees = apart(scatter(land, 92, 15000, (x, y) => (free(x, y) && land.road(x, y) > 1.3 && clear(x, y) && hidesNothing(land, x, y, 0.3, 0.8) ? wood(x, y) * (0.35 + 0.65 * smoothstep(0.35, 0.6, vnoise(x * 0.16, y * 0.16, 93))) : 0), [SMALL * 0.85, SMALL * 1.4], [0.78, 0.42]), quality === 'high' ? 1.15 : 1.4);
  const kind = (k: number) => trees.filter((_, i) => i % 3 === k);
  const ferns = apart(scatter(land, 94, 5200, (x, y) => (free(x, y) && clear(x, y) ? 0.1 + smoothstep(-0.1, -0.03, land.wet(x, y)) * 0.4 : 0), [SMALL * 0.7, SMALL * 1.15]), 1.3);
  const under = scatter(land, 95, Math.round(15000 * many), (x, y) => (free(x, y) ? wood(x, y) * smoothstep(0.35, 0.6, vnoise(x * 0.3, y * 0.3, 96)) * 0.7 : 0), [0.45, 0.95], [0.75, 0.4]);
  const lily = scatter(land, 97, Math.round(9000 * many), (x, y) => {
    const wet = land.wet(x, y);
    if (wet < 0.03 || land.road(x, y) < 0.6) return 0;
    const mire = Math.max(...MIRES.map((m) => islet(x, y, m, m.rx * 1.1, m.ry * 1.1, 0)));
    return smoothstep(0, 0.3, mire) * 0.5 + smoothstep(0.6, 0.72, vnoise(x * 0.3, y * 0.3, 98)) * 0.4;
  }, [0.6, 1.15]);
  const pale = scatter(land, 99, Math.round(5200 * many), (x, y) => (free(x, y) ? near(P.mothfield, x, y, 8, 0.7) : 0), [0.6, 1.1], [1, 0.3]);
  const mown = scatter(land, 100, Math.round(2600 * many), (x, y) => (free(x, y) ? near(P.firstseed, x, y, 4.6, 0.8) * 0.8 : 0), [0.6, 1]);
  const cut = scatter(land, 101, 2600, (x, y) => (free(x, y) ? near(P.rootfast, x, y, 15, 0.7) * 0.32 + near(P.sawpit, x, y, 8) * 0.4 : 0), [0.55, 1]);
  const stones = scatter(land, 102, 5200, (x, y) => (land.wet(x, y) < 0.06 && land.road(x, y) > 1 && !builtUp(x, y) ? cliffy(x, y) * 0.4 + 0.012 : 0), [0.14, 0.42], [0.6, 0.35]);
  // the caps: on both sides of the ways that open at dusk, and a few astray
  const r = rng(103);
  const lamps: Spot[] = nightRoads(land).flatMap((line) => line.flatMap(([x, y], i) => (i % 3 || i < 3 || i > line.length - 4 ? [] : [-1, 1].map((s) => {
    const a = r() * 6.283;
    return { x: x + s * (0.55 + r() * 0.35) * Math.cos(a), y: y + s * (0.55 + r() * 0.35) * Math.sin(a), s: 0.13 + r() * 0.15, turn: a, tone: 1 };
  }))));
  const astray = scatter(land, 104, 1500, (x, y) => (free(x, y) ? 0.05 + near(P.sporehall, x, y, 9) * 0.6 + near(P.glowpool, x, y, 6) * 0.35 : 0), [0.1, 0.24], [1, 0]);
  const glowing = [...lamps, ...astray];
  const rock = () => fromAbove(boulder(6, '#7c8672', '#3a4c2e'), -0.2);
  const [deep, lit, cool]: Array<[number, number, number]> = [[0.62, 0.86, 0.6], [0.95, 1.12, 0.6], [0.5, 0.82, 0.78]];
  const low = quality === 'low';
  return [
    { ...bothShapes(giantTree(3), giantTree(3, true)), spots: giants, tall: 1.9 },
    { ...bothShapes(giantTree(8), giantTree(8, true)), spots: nine, tall: 1.9, when: '-grove:forgotten' },
    { ...bothShapes(recoloured('oak', deep), recoloured('oak', deep, true)), spots: kind(0) },
    { ...bothShapes(recoloured('oak', lit), recoloured('oak', lit, true)), spots: kind(1) },
    { ...bothShapes(recoloured('birch', cool), recoloured('birch', cool, true)), spots: kind(2) },
    { ...bothShapes(treeFern(2), treeFern(2, true)), spots: ferns },
    { near: undergrowth(5), spots: low ? [] : under, small: true },
    { near: pads(4), spots: low ? lily.slice(0, 200) : lily, floats: true },
    { near: tuft(6, '#e4ecc0', '#9cb070'), spots: low ? [] : pale, small: true },
    { near: cushion(3, '#fff4d8', '#8fc050'), spots: low ? [] : mown, small: true },
    { near: stump('#d0ac74'), spots: cut },
    { near: rock(), far: rock(), spots: stones },
    { near: caps(5, '#1f6a8c', '#123a5c', 4.6), spots: glowing.filter((_, i) => i % 4 !== 2), tall: 0.25 },
    { near: caps(6, '#a8641c', '#6a3410', 3.2), spots: glowing.filter((_, i) => i % 4 === 2), tall: 0.25 },
  ];
}

export const DEEP_LAND: LandRecipe = {
  id: 'deep',
  sheet,
  places: P,
  tracks,
  told: ['slip:read', 'lit:lanternfall', 'seed:sown', 'grove:forgotten', 'grove:grafted', 'grove:written'],
  via: {
    'honeycomb-vinebridge': [[99.4, 67], [106.6, 62.4], [115.4, 60.4]],
    'lanternfall-oldnest': [[113.4, 20.8], [108.4, 16.4], [108.6, 11.4]],
    'heartwood-rootthrone': [[80, 17], [79.6, 25], [73.6, 29.4]],
    'rootfast-toadmere': [[13.4, 51], [12, 44]],
  },
  spans: [{ from: [109.4, 61.7], to: [114.9, 60.5], kind: 'rope' }],
  // roots grow over the water wherever people walk; through the mires they go by punt
  bridge: (t) => (t.land === 'greendeep' && !t.open && !(t.a === 'honeycomb' && t.b === 'vinebridge') ? 'root' : undefined),

  floor: floorAt,
  relief: reliefAt,
  mountain: cliffy,
  nature: (x, y) => [cliffy(x, y), smoothstep(-2, 0.5, water(x, y))],
  streams: [
    { line: sample([[P.lanternfall.x + 5, -1], [P.lanternfall.x + 1.6, 6], [P.lanternfall.x + 4, 12], [P.lanternfall.x + 3, 17], [P.lanternfall.x + 3.1, 20], [P.lanternfall.x + 3.1, 23.6]], 90), wide: 1, deep: '#2f7f78', shallow: '#a8dcc8', flow: 1.1 },
    { line: sample([[64.6, 7], [66.4, 12], [68.4, 16], [68.6, 20.6]], 44), wide: 0.45, deep: '#2f7f78', shallow: '#a8dcc8', flow: 0.9 },
  ],
  pools: [{ x: P.glowpool.x + 0.2, y: P.glowpool.y - 2.2, r: 1.5, ragged: 0.2, deep: '#48d8d0', shallow: '#d8fff0' }],
  // (by day it stands a hand higher, over the ways that the caps mark by night)
  sea: { levels: [DAY, DAY, 0, 0], deep: '#0b3534', shallow: '#2c6a5c', clear: 0.12, surf: 0, weed: 0.3 },
  clefts: [{ line: GORGE, from: 0.5, to: 1.9, deep: 0.62 }],
  // the night's ways are moss on old stones: a winding bed, just over the water when it is low, drowned from morning to noon
  sculpt: (x, y, h, { timed }) => {
    if (timed > 1.7) return h;
    const ends = Math.min(...ENDS.map((p) => Math.hypot(p.x - x, p.y - y)));
    return mix(h, 0.012 + (vnoise(x * 0.9, y * 0.9, 21) - 0.5) * 0.008, smoothstep(1.65, 0.5, timed) * smoothstep(1.3, 2.8, ends) * smoothstep(0.6, 0.35, h));
  },

  tones: {
    base: '#43602f',
    over: [
      ['#5c7a36', (_l, x, y) => smoothstep(0.42, 0.72, vnoise(x * 0.14, y * 0.14, 33)) * 0.8],
      ['#38522c', (_l, x, y) => smoothstep(0.5, 0.75, vnoise(x * 0.22, y * 0.22, 34)) * 0.75],
      ['#6a5a3a', (_l, x, y, n) => smoothstep(0.56, 0.74, vnoise(x * 0.3 + 5, y * 0.3, 35)) * (0.35 + n * 0.4)],
      ['#74883f', (_l, x, y) => smoothstep(0.62, 0.8, vnoise(x * 0.26, y * 0.26 + 7, 36)) * 0.7],
      ['#c4cf94', (_l, x, y, n) => near(P.mothfield, x, y, 8, 0.6) * (0.6 + n * 0.4)],
      ['#8fc050', (_l, x, y) => near(P.firstseed, x, y, 4.6, 0.85) * 0.9],
      ['#8a8e78', (_l, x, y, n) => near({ x: P.idolway.x, y: P.idolway.y - 0.6 }, x, y, 7.5, 0.75) * smoothstep(0.3, 0.5, n) * 0.75],
      ['#a08a5c', (_l, x, y, n) => Math.max(near(P.rootfast, x, y, 9, 0.3) * 0.55, near(P.sawpit, x, y, 6) * 0.8) * (0.5 + n * 0.6)],
      ['#3a4a2a', (l, x, y) => smoothstep(-0.05, 0.02, l.wet(x, y)) * 0.8],
      ['#1f2c1c', (l, x, y) => smoothstep(0.03, 0.1, l.wet(x, y)) * 0.85],
      ['#6f8f4a', (_l, x, y, n) => (toLine(GORGE, x, y) < 1.4 ? 0.3 + n * 0.4 : 0)],
    ],
  },
  roads: { edge: 'rgba(40,34,18,0.5)', bed: '#8f7a50', worn: 'rgba(190,168,116,0.5)', trodden: '134,114,74' },
  paintOver,
  skin: /* glsl */ `
        // wet stone under moss, wherever it is steep
        float seam = vnoise(vec2(vAt.y * 26.0 + n, vAt.x * 1.6 + vAt.z * 0.8));
        vec3 stone = mix(vec3(0.070, 0.082, 0.062), vec3(0.260, 0.280, 0.215), seam * 0.6 + n * 0.4);
        stone = mix(stone, vec3(0.115, 0.205, 0.045), smoothstep(0.4, 0.62, vnoise(vAt.xz * 5.0 + vAt.y * 3.0)) * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, stone, smoothstep(0.90, 0.66, up + (n - 0.5) * 0.18) * smoothstep(0.1, 0.4, vNature.x));
        // moss in cushions, leaf litter between
        float cushion = vnoise(at * 6.0) * 0.6 + vnoise(at * 15.0) * 0.4;
        diffuseColor.rgb *= 0.80 + 0.42 * smoothstep(0.3, 0.7, cushion);
        // dark and shining at the water's edge
        diffuseColor.rgb *= mix(1.0, 0.62, smoothstep(0.05, 0.005, vAt.y));`,
  // the sun comes through the crowns in coins that wander
  shine: /* glsl */ `
        vec2 leaf_ = vAt.xz + vec2(sin(uTime * 0.31), cos(uTime * 0.27)) * 0.03;
        float coin = smoothstep(0.56, 0.74, vnoise(leaf_ * 3.4) * 0.65 + vnoise(leaf_ * 8.0 + 3.0) * 0.35) * smoothstep(0.35, 0.6, vnoise(leaf_ * 0.7 + 9.0));
        totalEmissiveRadiance += diffuseColor.rgb * uSunCol * coin * 0.75 * (1.0 - uNight) * (1.0 - uRain * 0.8) * gHid;`,

  seams: [44, 88],
  furnish,
  grow,
  life: {
    flocks: [
      { over: 'mothfield', dx: 0, dy: -1, n: 26, wide: 1.5, high: 0.35, size: 0.06, color: '#fffbe8', moths: true },
      { over: 'glowpool', dx: 0, dy: -2, n: 12, wide: 0.8, high: 0.3, size: 0.045, color: '#c8fff4', moths: true },
      { over: 'sporehall', dx: 0, dy: 0, n: 14, wide: 1.1, high: 0.6, size: 0.045, color: '#ffe8b0', moths: true },
      { over: 'rootthrone', dx: 0, dy: 0, n: 12, wide: 1.6, high: 0.5, size: 0.045, color: '#e8ffc8', moths: true },
      { over: 'heartwood', dx: 0, dy: 3, n: 8, wide: 1.4, high: 1.6, size: 0.065, color: '#e04c30' },
      { over: 'highbough', dx: 3, dy: 3, n: 7, wide: 1.4, high: 1.7, size: 0.06, color: '#3fb0d8' },
      { over: 'lanternfall', dx: 0, dy: 2, n: 7, wide: 1.1, high: 1.2, size: 0.07, color: '#f4f8f0' },
      { over: 'honeycomb', dx: 0, dy: -1, n: 12, wide: 0.45, high: 0.35, size: 0.02, color: '#ffc040' },
    ],
    travellers: [
      { model: cart, size: 0.12, shade: [1.5, 4.2], speed: 0.9, halt: 0.14, aside: 0.16, who: (land) => onRoads(land, 0.13, [{ a: 'drownedsteps', b: 'weepingwood', when: 'won:weepingwood' }], (t) => t.land === 'greendeep' && !t.open) },
      { model: punt, size: 0.15, shade: [1.2, 3], speed: 0.55, halt: 0, aside: 0, who: () => [STILL.slice(8, 78), STILL.slice(84, 160), STILL.slice(165, 250), ARM.slice(10, 110)].map((line) => ({ line, seen: [] })) },
    ],
    herds: [
      { model: hind, shade: [1.1, 2], roam: 0.45, who: (_land, r) => ([['firstseed', 5, 3], ['firstseed', 6, 3.8], ['mothfield', 4.6, 2.4], ['mothfield', 5.6, 1.6], ['mothfield', -4.6, -3], ['mossgiant', -6, 3.4], ['idolway', 6.6, 1.6], ['idolway', 7.4, 0.6], ['seedvault', 5.4, 2.4]] as const).map(([p, dx, dy]) => ({ x: P[p].x + dx, y: P[p].y + dy, a: r() * 6, s: 0.125, seen: p })) },
      { model: toad, shade: [1.4, 1.6], roam: 0.08, who: (_land, r) => ([['toadmere', -1.5, -0.8, 0.26], ['toadmere', 0.4, -1.5, 0.17], ['toadmere', -0.9, 1.3, 0.13], ['leechfen', -1.2, -0.5, 0.12]] as const).map(([p, dx, dy, s]) => ({ x: P[p].x + dx, y: P[p].y + dy, a: r() * 2 - 1, s, seen: p })) },
    ],
    sitters: [],
  },
  falling: [
    { many: 500, few: 120, share: (l, x, y) => (l.road(x, y) > 1.5 ? 0.5 : 0.1), colors: ['#a8c860', '#d8b84c'], size: [0.018, 0.014], rate: 0.07, high: 1.1, side: 0.3, sway: [0.09, 1.1], when: 'always', flips: true },
    // what rises from the caps once the light goes
    { many: 1100, few: 260, share: (l, x, y) => 0.06 + near(P.sporehall, x, y, 9) + smoothstep(-0.03, 0.05, l.wet(x, y)) * 0.18 + near(P.glowpool, x, y, 6) + near(P.rootthrone, x, y, 10) * 0.6, colors: ['#7fe8ff', '#ffd070'], size: [0.012, 0.013], rate: 0.06, high: -0.7, side: 0.12, sway: [0.1, 0.8], when: 'glow', shines: true },
  ],

  hours: [
    { key: '#ffe2a8', keyI: 2.5, sky: '#b8d8c4', ground: '#4a6240', hemi: 1.35, from: [7.6, 4.4, 3.4], room: '#0f150f', glow: 0.3, awake: 1 },
    { key: '#fff4c4', keyI: 2.9, sky: '#c0e0c8', ground: '#567044', hemi: 1.35, from: [-3.6, 8.4, 4.6], room: '#121810', glow: 0, awake: 1 },
    { key: '#ffa468', keyI: 2.2, sky: '#8a9cc4', ground: '#4c5a54', hemi: 1.5, from: [-7.5, 3.8, 4.4], room: '#0f0f16', glow: 0.95, awake: 0.8 },
    { key: '#9cd4f0', keyI: 1.5, sky: '#3a6a88', ground: '#1f403c', hemi: 1.75, from: [4.5, 7.5, 2.4], room: '#03080a', glow: 1, awake: 0 },
  ],
  skies: { clear: { snow: 0, mist: 0.3, shade: 0.35 }, mist: { snow: 0 }, snow: { sun: 0.72, hemi: 1.08, grey: 0.4, snow: 0, mist: 1 }, rain: { snow: 0, rain: 0.9, mist: 0.7, sun: 0.5, hemi: 1.1, grey: 0.5 } },
  wool: { bank: '#c8dcc4', mist: '#cfe4cc' },
  sight: (seen) => (seen.includes('rootthrone') ? NINE.map(({ x, y }): Pt => [x, y]) : []),
  table: { layers: [[0, '#4c5c30'], [0.07, '#4a3c24'], [0.35, '#3a2e1e'], [0.6, '#2c2a20'], [1, '#1c1c16']], frame: 'dark' },
};
