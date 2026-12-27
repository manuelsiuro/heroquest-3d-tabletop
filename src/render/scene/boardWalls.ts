// The board's walls: one on every edge between a floor tile and something else (not an open edge,
// not a door). Each side shows the style of the room it faces.
import * as THREE from 'three';
import { EDGE_OPEN } from '../../engine/board';
import { DX, DY } from '../../engine/types';
import { rng, vnoise } from '../../lib/math';
import { type WallStyle, wallScaleOf, wallStyleOf } from '../biomes';
import { WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { type BoardPieces, dropOf } from './boardPieces';
import type { BoardPlan } from './boardPlan';
import { tileToWorld } from './tiles';

export interface TorchSpot {
  /** World position on the wall face. */
  pos: THREE.Vector3;
  /** Rotation so the torch points into the room. */
  rotY: number;
  region: number;
  tile: number;
  /** How high the wall stands here (lower where its top is broken). */
  height: number;
}

/** How many wall sections meet at a point, by direction, and the tallest of them. */
export interface WallJoint {
  x: number;
  z: number;
  ax: number;
  az: number;
  h: number;
}

export interface BoardWalls {
  joints: Map<string, WallJoint>;
  /** Where a doorway's sides meet the wall: the door's own stone frame stands there. */
  doorEnds: Set<string>;
  torchSpots: TorchSpot[];
}

/** One section of wall, a tile long: its middle, which way it runs, how high it stands. */
interface Section {
  cx: number;
  cz: number;
  alongX: boolean;
  height: number;
}

const HALF = WALL_THICKNESS / 2;

const pointKey = (x: number, z: number) => `${x.toFixed(2)},${z.toFixed(2)}`;

/** A box that runs `length` along the wall and `depth` across it. */
const wallBox = (alongX: boolean, length: number, h: number, depth: number) => new THREE.BoxGeometry(alongX ? length : depth, h, alongX ? depth : length);

export function buildWalls(plan: BoardPlan, pieces: BoardPieces): BoardWalls {
  const { b, area, bounds, biome, seed } = plan;
  const joints: BoardWalls['joints'] = new Map();
  const doorEnds: BoardWalls['doorEnds'] = new Set();
  const torchSpots: TorchSpot[] = [];
  /** Doorways that already have their header (built once per doorway). */
  const headers = new Set<string>();
  const rwAll = rng(seed + 404);
  // a chunk looks one tile beyond its edges: the walls there meet its corners (they count, but
  // only the chunk's own walls are built)
  const x0 = Math.max(0, bounds.x0 - 1);
  const y0 = Math.max(0, bounds.y0 - 1);
  const x1 = Math.min(b.w, bounds.x1 + 1);
  const y1 = Math.min(b.h, bounds.y1 + 1);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * b.w + x;
      if (b.region[i] < 0) continue;
      const p = tileToWorld(b, x, y);
      const own = x >= bounds.x0 && x < bounds.x1 && y >= bounds.y0 && y < bounds.y1;
      for (let d = 0; d < 4; d++) {
        const e = b.edge[i * 4 + d];
        if (e === EDGE_OPEN) continue;
        const cx = p.x + DX[d] * 0.5;
        const cz = p.z + DY[d] * 0.5;
        const alongX = d === 0 || d === 2;
        if (e >= 0) {
          // a door
          const ax = alongX ? 0.5 : 0;
          const az = alongX ? 0 : 0.5;
          doorEnds.add(pointKey(cx - ax, cz - az));
          doorEnds.add(pointKey(cx + ax, cz + az));
          const key = pointKey(cx, cz);
          const height = WALL_HEIGHT * wallScaleOf(plan.biomeId, plan.building(i));
          if (own && !biome.raw && height >= WALL_HEIGHT * 0.8 && !headers.has(key)) {
            headers.add(key);
            doorHeader(pieces, { cx, cz, alongX, height });
          }
          continue;
        }
        const nx = x + DX[d];
        const ny = y + DY[d];
        const n = ny * b.w + nx;
        const neighbourFloor = nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[n] >= 0;
        // open ground runs up to the land itself: trees, banks and cliffs edge it, not walls
        if (biome.open && !neighbourFloor && b.region[i] === 0) continue;
        // a wall between two floor tiles is built once (from the lower index)
        if (neighbourFloor && n < i) continue;
        // a carved column stands there: no wall round it
        if (!neighbourFloor && plan.isColumn(nx, ny)) continue;
        // the wall's random stream: the board's, or (a chunk) the wall's own, from where it stands
        const rw = area ? rng(seed + 404 + (i * 4 + d) * 2654435761) : rwAll;
        const full = fullHeight(plan, i, neighbourFloor ? n : -1);
        // a broken top, in ruined places (low churchyard walls crumble further)
        const broken = rw() < (biome.raw ? 0 : biome.ruin);
        const height = biome.raw ? full * (0.86 + vnoise(cx * 1.7, cz * 1.7, 4.2) * 0.3) : broken ? full * (isLow(full) ? 0.62 + rw() * 0.2 : 0.8 + rw() * 0.12) : full;
        const ax = alongX ? 0.5 : 0;
        const az = alongX ? 0 : 0.5;
        addJoint(joints, cx - ax, cz - az, alongX, height);
        addJoint(joints, cx + ax, cz + az, alongX, height);
        // a wall next to a chunk, counted for the posts at their shared corners
        if (!own) continue;
        const wall: Section = { cx, cz, alongX, height };
        // d points from this tile to the wall: +1 or -1 across the wall
        faces(plan, pieces, wall, i, neighbourFloor ? n : -1, alongX ? DY[d] : DX[d]);
        if (!biome.raw) trimWall(plan, pieces, wall, broken, isLow(full), rw);
        // torch spots face into floor tiles of rooms and corridors (both sides of an inner wall)
        torchSpots.push(torchSpot(plan, wall, i, -DX[d], -DY[d]));
        if (neighbourFloor) torchSpots.push(torchSpot(plan, wall, n, DX[d], DY[d]));
      }
    }
  }
  return { joints, doorEnds, torchSpots };
}

/** The height of the wall between tile `i` and floor tile `n` (-1: none) by its taller side: a building's wall in an open yard stands full height. */
function fullHeight(plan: BoardPlan, i: number, n: number) {
  return WALL_HEIGHT * Math.max(wallScaleOf(plan.biomeId, plan.building(i)), n >= 0 ? wallScaleOf(plan.biomeId, plan.building(n)) : 0);
}

const isLow = (height: number) => height < WALL_HEIGHT * 0.8;

function addJoint(joints: BoardWalls['joints'], x: number, z: number, alongX: boolean, h: number) {
  const key = pointKey(x, z);
  const j = joints.get(key) ?? { x, z, ax: 0, az: 0, h: 0 };
  if (alongX) j.ax++;
  else j.az++;
  j.h = Math.max(j.h, h);
  joints.set(key, j);
}

/** A torch on the side of `wall` that faces (dx, dz), into tile `tile`. */
const torchSpot = ({ b }: BoardPlan, { cx, cz, height }: Section, tile: number, dx: number, dz: number): TorchSpot => ({
  pos: new THREE.Vector3(cx + dx * HALF, 0.78, cz + dz * HALF),
  rotY: Math.atan2(dx, dz),
  region: b.region[tile],
  tile,
  height,
});

/** The wall between tile `i` and floor tile `n` (-1: none): one slab, or two back to back where their styles differ. `side`: +1 or -1, the way from `i` across the wall. */
function faces(plan: BoardPlan, pieces: BoardPieces, wall: Section, i: number, n: number, side: number) {
  const styleOf = (t: number) => wallStyleOf(plan.themeAt(t), plan.biomeId, plan.building(t));
  const mine = styleOf(i);
  const theirs = n >= 0 ? styleOf(n) : mine;
  const raw = Boolean(plan.biome.raw);
  if (mine === theirs) slab(pieces, wall, mine, WALL_THICKNESS, 0, raw);
  else {
    slab(pieces, wall, mine, HALF, -side * HALF * 0.5, raw);
    slab(pieces, wall, theirs, HALF, side * HALF * 0.5, raw);
  }
}

/** A slab `thick` across the wall, its middle `off` from the wall's own; `raw`: rough, uneven rock (caves). */
function slab(pieces: BoardPieces, { cx, cz, alongX, height }: Section, style: WallStyle, thick: number, off: number, raw: boolean) {
  const g = new THREE.BoxGeometry(alongX ? 1.0 : thick, height, alongX ? thick : 1.0, raw && alongX ? 5 : 1, 1, raw && !alongX ? 5 : 1);
  g.translate(cx + (alongX ? 0 : off), height / 2, cz + (alongX ? off : 0));
  // 2 tiles to one texture sideways, one wall height upwards; the top takes the
  // texture across its width (it shows on broken and lowered walls)
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const along = (alongX ? pos.getX(i) : pos.getZ(i)) * 0.5;
    const across = (alongX ? pos.getZ(i) : pos.getX(i)) * 0.5;
    uv.setXY(i, along, Math.abs(nrm.getY(i)) > 0.5 ? across + pos.getY(i) / WALL_HEIGHT : pos.getY(i) / WALL_HEIGHT);
  }
  if (raw) roughen(g, height);
  pieces.addWall(style, g, cx, cz, dropOf(height));
}

/** What finishes a masonry wall: its cap (or the loose blocks of its break) and its base course. */
function trimWall({ biome }: BoardPlan, pieces: BoardPieces, wall: Section, broken: boolean, low: boolean, rw: () => number) {
  const { cx, cz, alongX, height } = wall;
  if (broken) {
    // loose blocks left on the break
    for (let k = 0; k < 3; k++) {
      const s = 0.07 + rw() * 0.07;
      const g = new THREE.BoxGeometry(s * 1.6, s, WALL_THICKNESS * 0.9);
      if (!alongX) g.rotateY(Math.PI / 2);
      g.rotateY((rw() - 0.5) * 0.3);
      const t = (k - 1) * 0.3 + (rw() - 0.5) * 0.1;
      g.translate(cx + (alongX ? t : 0), height + s / 2 - 0.01, cz + (alongX ? 0 : t));
      pieces.addTrim(g, cx, cz, dropOf(height));
    }
  } else {
    const cap = wallBox(alongX, 1.0, 0.05, WALL_THICKNESS + 0.05);
    cap.translate(cx, height + 0.025, cz);
    pieces.addTrim(cap, cx, cz, dropOf(height));
    // iron railings along some stretches of a low churchyard wall
    if (low && biome.railings && vnoise(cx * 0.31 + 3, cz * 0.31, 7.7) < biome.railings) railing(pieces, wall);
  }
  // a base course at the foot
  const base = wallBox(alongX, 1.0, 0.1, WALL_THICKNESS + 0.045);
  base.translate(cx, 0.05, cz);
  pieces.addTrim(base, cx, cz, 0);
}

/** Iron bars and a top rail along a low wall section, on its cap. */
function railing(pieces: BoardPieces, { cx, cz, alongX, height }: Section) {
  const n = 7;
  const top = 0.34;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n - 0.5;
    const g = new THREE.BoxGeometry(0.016, top, 0.016);
    g.translate(cx + (alongX ? t : 0), height + 0.05 + top / 2, cz + (alongX ? 0 : t));
    // a spike on each bar
    const sp = new THREE.ConeGeometry(0.018, 0.06, 4, 1);
    sp.translate(cx + (alongX ? t : 0), height + 0.05 + top + 0.03, cz + (alongX ? 0 : t));
    pieces.addIron(g, cx, cz, dropOf(height));
    pieces.addIron(sp, cx, cz, dropOf(height));
  }
  for (const y of [height + 0.1, height + 0.05 + top - 0.04]) {
    const r = wallBox(alongX, 1.0, 0.02, 0.02);
    r.translate(cx, y, cz);
    pieces.addIron(r, cx, cz, dropOf(height));
  }
}

/** A carved stone header over a full-height doorway: a lintel, its keystone and a corbel at each end. */
function doorHeader(pieces: BoardPieces, { cx, cz, alongX, height }: Section) {
  const drop = dropOf(height);
  const lintel = wallBox(alongX, 1.04, 0.11, WALL_THICKNESS + 0.08);
  lintel.translate(cx, height - 0.04, cz);
  pieces.addTrim(lintel, cx, cz, drop);
  const keystone = wallBox(alongX, 0.18, 0.16, WALL_THICKNESS + 0.12);
  keystone.translate(cx, height + 0.02, cz);
  pieces.addTrim(keystone, cx, cz, drop);
  for (const sgn of [-1, 1]) {
    const corbel = wallBox(alongX, 0.14, 0.1, WALL_THICKNESS + 0.09);
    corbel.translate(cx + (alongX ? sgn * 0.44 : 0), height - 0.13, cz + (alongX ? 0 : sgn * 0.44));
    pieces.addTrim(corbel, cx, cz, drop);
  }
}

/**
 * A wall slab made raw rock: every corner pushed by a noise field of its world position (so
 * neighbouring slabs, which share corners, stay joined), the top broken into a jagged line.
 * Only two rows of corners (foot and top): the cutaway lowers the top row as for any wall.
 */
function roughen(g: THREE.BufferGeometry, height: number) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const top = y > height * 0.5;
    const k = top ? 1 : 0.6;
    const dx = (vnoise(x * 2.6 + 11, y * 1.3, z * 2.6) - 0.5) * 0.11 * k;
    const dz = (vnoise(x * 2.6, y * 1.3 + 5, z * 2.6 + 7) - 0.5) * 0.11 * k;
    const dy = top ? (vnoise(x * 3.3, 2.5, z * 3.3) - 0.5) * 0.34 : 0;
    pos.setXYZ(i, x + dx, y + dy, z + dz);
  }
  g.computeVertexNormals();
}
