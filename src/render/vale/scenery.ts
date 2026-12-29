// What a recipe furnishes its land with (lands/), and how: `Put` stands a model somewhere, `Light` a
// fire, `Glow` a shine without a flame. Models of a map alone are functions that build with a `Carver`:
// besides the houses' materials (models/buildings.ts) it has a brush, any colour, all of it one draw.

import * as THREE from 'three';
import type { SceneryKind } from '../../engine/types';
import { mergePlain } from '../geometry';
import { Mason, type BuildingMat } from '../models/buildings';
import { limb, lumpy, paint } from '../models/nature';
import type { RuinKind } from '../models/ruins';
import type { Land } from './land';
import type { LandmarkKind } from './landmarks';

/** When a thing stands there: always (''), only once the company holds a fact (`+won:wolves`), or only until then (`-won:wolves`); several are parted by spaces, and `|` parts one such list from another that will do as well. */
export type Phase = string;
export type Model = (m: Carver) => void;
export type Put = (kind: SceneryKind | RuinKind | LandmarkKind | Model, x: number, y: number, o?: {
  w?: number;
  h?: number;
  turn?: number;
  scale?: number;
  when?: Phase;
  /** Lifts its foot off the ground, in world units; `swim`: it stands on the water (at its lowest), not on the bed. */
  up?: number;
  swim?: true;
  /** For models with chance in them: another number, another shape. */
  seed?: number;
}) => void;
/** A glow with no flame of its own: a colour, how wide, how high, how much of it shows by day. */
export type Glow = (x: number, y: number, o: { color: string; size: number; up: number; day?: number; when?: Phase; swim?: true }) => void;
/** A fire: its place, its size (1 is the beacon's), when it burns. */
export type Light = (x: number, y: number, o: { size: number; up: number; when?: Phase; swim?: true }) => void;

export interface Scenery {
  land: Land;
  put: Put;
  fire: Light;
  glow: Glow;
  /** Adds a piece that is already where it belongs, in world units. */
  add(mat: BuildingMat, g: THREE.BufferGeometry, when?: Phase): void;
}

/** Colours a piece from its foot to its top; `shine`: how brightly it glows of itself once lamps are lit. */
export function tint(g: THREE.BufferGeometry, color: string, foot = color, { shine = 0, seed = 1, uneven = 0.08 } = {}): THREE.BufferGeometry {
  const out = paint(g, color, foot, seed, uneven);
  out.setAttribute('shine', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count).fill(shine), 1));
  return out;
}

export class Carver extends Mason {
  private readonly brushed: THREE.BufferGeometry[] = [];
  /** Which one of several alike this is. */
  constructor(readonly seed: number) {
    super(seed);
  }
  tint(g: THREE.BufferGeometry, color: string, foot = color, shine = 0) {
    this.brushed.push(tint(g, color, foot, { shine, seed: this.brushed.length + 1 }));
  }
  /** A piece that has its colours already (an animal). */
  creature(g: THREE.BufferGeometry) {
    this.brushed.push(g.setAttribute('shine', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)));
  }
  /** A box, a post (its foot at y) and a ball of one colour. */
  block(color: string, w: number, h: number, d: number, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0], foot = color, shine = 0) {
    this.tint(new THREE.BoxGeometry(w, h, d).rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(x, y, z), color, foot, shine);
  }
  post(color: string, r0: number, r1: number, h: number, x: number, y: number, z: number, sides = 6, foot = color, shine = 0) {
    this.tint(new THREE.CylinderGeometry(r1, r0, h, sides).translate(x, y + h / 2, z), color, foot, shine);
  }
  /** A bent stick through these points, thinner towards its end. */
  stick(color: string, pts: ReadonlyArray<readonly [number, number, number]>, r0: number, r1: number, sides = 5, foot = color, shine = 0, steps = pts.length + 1) {
    this.tint(limb(pts, (t) => r0 + (r1 - r0) * t, sides, pts.length > 2 ? steps : 1), color, foot, shine);
  }
  /** A stone or a heap: a ball `rx` × `ry` × `rz`, uneven. */
  lump(color: string, rx: number, ry: number, rz: number, x: number, y: number, z: number, foot = color, rough = 0.4, fine = 1, shine = 0) {
    this.tint(lumpy(new THREE.IcosahedronGeometry(1, fine), rough, this.seed + this.brushed.length).scale(rx, ry, rz).translate(x, y, z), color, foot, shine);
  }
  /** A roof along X over walls `w` × `d` whose tops are at `y`, with its gables. */
  roof(color: string, w: number, d: number, y: number, rise: number, x = 0, z = 0, gable = color, turn = 0) {
    const [hw, hd] = [w / 2 + 0.12, d / 2];
    const slope = Math.atan2(rise, hd);
    const len = Math.hypot(rise, hd) + 0.2;
    const parts: Array<[THREE.BufferGeometry, string]> = [-1, 1].map((s) => [new THREE.BoxGeometry(hw * 2, 0.09, len).translate(0, 0, (s * len) / 2 - s * 0.02).rotateX(s * slope).translate(0, y + rise + 0.04, 0), color]);
    const tri = new THREE.Shape([new THREE.Vector2(-hd, 0), new THREE.Vector2(hd, 0), new THREE.Vector2(0, rise)]);
    parts.push([new THREE.ExtrudeGeometry(tri, { depth: w - 0.04, bevelEnabled: false }).translate(0, y, -(w - 0.04) / 2).rotateY(Math.PI / 2), gable]);
    for (const [g, c] of parts) this.tint(g.rotateY(turn).translate(x, 0, z), c);
  }
  /** A lit window, looking to +Z (or turned), and its glow. */
  pane(x: number, y: number, z: number, size = 0.22, turn = 0, color = '#ffb45a') {
    this.tint(new THREE.BoxGeometry(size, size * 1.2, 0.04).rotateY(turn).translate(x, y, z), color, color, 1.6);
    this.lights.push({ x, y, z: z + 0.1, color: 0xffb060, intensity: 1.2, fire: false });
  }
  /** All that was painted, as one piece. */
  painted(): THREE.BufferGeometry | null {
    return this.brushed.length ? mergePlain(this.brushed) : null;
  }
}

/** `n` points of a curve, `t` from 0 to 1. */
export const arc = (n: number, f: (t: number) => [number, number, number]) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
