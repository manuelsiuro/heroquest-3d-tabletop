// What stands at the joints of the board's walls (posts, pilasters, pillars, rock columns), the carved
// columns of a delve's pillared halls and the house roofs of the drowned quarter.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, vnoise } from '../../lib/math';
import { carvedColumnParts, COLUMN_VARIANTS } from '../models/column';
import { WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { type BoardPieces, dropOf } from './boardPieces';
import type { BoardPlan } from './boardPlan';
import type { BoardWalls, WallJoint } from './boardWalls';
import { tileToWorld } from './tiles';

/**
 * Posts at corners, ends and junctions; slimmer pilasters every third tile of a straight run
 * (rock columns in a cave, monumental pillars in a ruined hall, stone piers on a low wall).
 */
export function addPosts(plan: BoardPlan, pieces: BoardPieces, { joints, doorEnds }: BoardWalls) {
  const { b, area, biome, seed } = plan;
  const rpAll = rng(seed + 606);
  let rp = rpAll;
  for (const [key, j] of joints) {
    if (area) {
      // a chunk builds the posts at the corners it owns: the north-west corner of each of its tiles
      const kx = Math.round(j.x + b.w / 2);
      const kz = Math.round(j.z + b.h / 2);
      const tx = Math.min(b.w - 1, kx);
      const tz = Math.min(b.h - 1, kz);
      if (tx < area.x0 || tx >= area.x1 || tz < area.y0 || tz >= area.y1) continue;
      rp = rng(seed + 606 + (kz * (b.w + 1) + kx) * 2654435761);
    }
    // at a doorway's sides the door's stone frame is the post (and covers a corridor wall's
    // junction there): a post would poke up through the frame's head
    if (doorEnds.has(key)) continue;
    const straight = (j.ax === 2 && j.az === 0) || (j.az === 2 && j.ax === 0);
    const along = Math.round((j.ax ? j.x : j.z) - 0.5);
    const third = ((along % 3) + 3) % 3 === 0;
    if (biome.raw) rockColumn(plan, pieces, j, straight, rp);
    else if (biome.pillars && (!straight || third)) pillar(plan, pieces, j, straight, rp);
    else if (!straight) cornerPost(pieces, j);
    else if (third) pilaster(pieces, j);
  }
}

/** A rough column of rock over the joint, and a slimmer one now and then along a run. */
function rockColumn({ biome }: BoardPlan, pieces: BoardPieces, j: WallJoint, straight: boolean, rp: () => number) {
  if (straight && rp() < 0.55) return;
  const rad = straight ? 0.1 + rp() * 0.05 : 0.13 + rp() * 0.05;
  const h = j.h * (0.9 + rp() * 0.25);
  const g = new THREE.CylinderGeometry(rad * (0.55 + rp() * 0.3), rad * (1.1 + rp() * 0.3), h, 7, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.75 + vnoise(pos.getX(i) * 9 + j.x * 3, pos.getY(i) * 5, pos.getZ(i) * 9 + j.z * 3) * 0.5;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  g.rotateY(rp() * Math.PI);
  g.translate(j.x, h / 2, j.z);
  // keep the wall's own look on the column: planar mapping like a slab
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + pos.getZ(i)) * 0.5, pos.getY(i) / WALL_HEIGHT);
  pieces.addWall(biome.wall, g, j.x, j.z, dropOf(h));
}

/** A monumental pillar: plinth, a shaft taller than the walls, a capital; some snapped off. */
function pillar({ biome }: BoardPlan, pieces: BoardPieces, j: WallJoint, straight: boolean, rp: () => number) {
  const snapped = rp() < biome.ruin * 0.6;
  const h = snapped ? j.h * (0.75 + rp() * 0.35) : j.h * 1.45;
  const rad = straight ? 0.12 : 0.15;
  const plinth = new THREE.BoxGeometry(rad * 2.6, 0.16, rad * 2.6);
  plinth.translate(j.x, 0.08, j.z);
  pieces.addTrim(plinth, j.x, j.z, 0);
  const shaft = new THREE.CylinderGeometry(rad * 0.92, rad, h - 0.16, 14, 1);
  shaft.translate(j.x, 0.16 + (h - 0.16) / 2, j.z);
  pieces.addTrim(shaft, j.x, j.z, dropOf(h));
  if (snapped) {
    // a jagged break: a tilted chunk left on the stump
    const c = new THREE.CylinderGeometry(rad * 0.7, rad * 0.9, 0.12, 9, 1);
    c.rotateZ((rp() - 0.5) * 0.6);
    c.rotateX((rp() - 0.5) * 0.6);
    c.translate(j.x + (rp() - 0.5) * 0.05, h + 0.03, j.z + (rp() - 0.5) * 0.05);
    pieces.addTrim(c, j.x, j.z, dropOf(h));
  } else {
    const cap = new THREE.BoxGeometry(rad * 2.7, 0.1, rad * 2.7);
    cap.translate(j.x, h + 0.05, j.z);
    pieces.addTrim(cap, j.x, j.z, dropOf(h));
    const neck = new THREE.CylinderGeometry(rad * 1.25, rad * 0.95, 0.1, 14, 1);
    neck.translate(j.x, h - 0.05, j.z);
    pieces.addTrim(neck, j.x, j.z, dropOf(h));
  }
}

/** A slim pier on a straight run. */
function pilaster(pieces: BoardPieces, j: WallJoint) {
  const h = j.h < WALL_HEIGHT * 0.8 ? j.h + 0.06 : j.h * 0.94;
  const g = new RoundedBoxGeometry(j.ax ? 0.16 : WALL_THICKNESS + 0.06, h, j.ax ? WALL_THICKNESS + 0.06 : 0.16, 1, 0.015);
  g.translate(j.x, h / 2, j.z);
  pieces.addTrim(g, j.x, j.z, dropOf(h));
}

/** A post at a corner, an end or a junction. */
function cornerPost(pieces: BoardPieces, j: WallJoint) {
  const g = new RoundedBoxGeometry(WALL_THICKNESS + 0.08, j.h + 0.09, WALL_THICKNESS + 0.08, 1, 0.02);
  g.translate(j.x, (j.h + 0.09) / 2, j.z);
  pieces.addTrim(g, j.x, j.z, dropOf(j.h));
  const top = new THREE.BoxGeometry(WALL_THICKNESS + 0.14, 0.04, WALL_THICKNESS + 0.14);
  top.translate(j.x, j.h + 0.1, j.z);
  pieces.addTrim(top, j.x, j.z, dropOf(j.h));
  // Grounded stepped corner buttress on full-height wall junctions
  if (j.h >= WALL_HEIGHT * 0.8) {
    const plinth = new THREE.BoxGeometry(WALL_THICKNESS + 0.16, 0.14, WALL_THICKNESS + 0.16);
    plinth.translate(j.x, 0.07, j.z);
    pieces.addTrim(plinth, j.x, j.z, 0);
    const shoulder = new THREE.BoxGeometry(WALL_THICKNESS + 0.12, 0.36, WALL_THICKNESS + 0.12);
    shoulder.translate(j.x, 0.3, j.z);
    pieces.addTrim(shoulder, j.x, j.z, dropOf(0.36));
  }
}

/** Carved columns on the pillar tiles, a quarter turn and a variant from where each stands. */
export function addColumns(plan: BoardPlan, pieces: BoardPieces) {
  const { b } = plan;
  for (const [i] of plan.pillars) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const p = tileToWorld(b, x, y);
    const h = rng(plan.seed + 808 + i * 2654435761);
    const v = Math.floor(h() * COLUMN_VARIANTS);
    const turn = Math.floor(h() * 4) * (Math.PI / 2);
    for (const part of carvedColumnParts(plan.quality, v)) {
      const g = part.geo.clone().rotateY(turn).translate(p.x, 0, p.z);
      pieces.addColumn(part.mat, g, p.x, p.z);
    }
  }
}

/** The drowned quarter: the strips between streets are houses, roofed at wall height. */
export function addRoofs({ b }: BoardPlan, pieces: BoardPieces, rockTiles: number[]) {
  const isFloor = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;
  for (const i of rockTiles) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const ns = isFloor(x, y - 1) || isFloor(x, y + 1);
    const ew = isFloor(x - 1, y) || isFloor(x + 1, y);
    if (!ns && !ew) continue;
    const p = tileToWorld(b, x, y);
    // the ridge runs along the strip (across the side that faces a street)
    const g = new THREE.CylinderGeometry(0.62, 0.62, 1.0, 3, 1);
    g.rotateZ(Math.PI / 2);
    g.rotateX(Math.PI / 6);
    g.scale(1, 0.45, 0.95);
    if (!ns || ew) g.rotateY(Math.PI / 2);
    g.translate(p.x, WALL_HEIGHT + 0.12, p.z);
    pieces.addRoof(g, p.x, p.z);
  }
}
