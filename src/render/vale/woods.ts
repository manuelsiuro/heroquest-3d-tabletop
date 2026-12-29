// What grows on a land's map, drawn cheaply: every kind of plant is one instanced mesh for those near
// and one, of far fewer faces, for those further off. Both hold only the squares of the sheet that are
// in view. Shadows are cast by the plain shapes alone.

import * as THREE from 'three';
import type { Quality } from '../types';
import type { Land } from './land';
import type { Phase } from './scenery';
import type { Own } from './stage';

export interface Spot {
  x: number;
  y: number;
  s: number;
  turn: number;
  tone: number;
}
export interface Plant {
  near: THREE.BufferGeometry;
  /** Its plain shape for far off; without one it is the same at any distance, and casts no shadow. */
  far?: THREE.BufferGeometry;
  spots: Spot[];
  /** Its height, in world units (0.5 when left out). */
  tall?: number;
  /** Too small to be missed: not drawn at all where others would be plain. */
  small?: true;
  /** It lies on the water, not on its bed. */
  floats?: true;
  /** Which facts it stands by. */
  when?: Phase;
}
/** The side of a square, in tiles. */
const CELL = 6;
/** How far from the eye the plain shapes begin. */
const FAR: Record<Quality, number> = { high: 11.5, medium: 9.6, low: 8 };
/** How long a shadow reaches out of its square into the view. */
const REACH = 0.7;

interface Cell {
  ball: THREE.Sphere;
  /** Where its plants stand in the arrays, and how many of them the cloud does not hide. */
  from: number;
  n: number;
  up: number;
  spots: Spot[];
}

export interface Woods {
  /** Leaves out what `over` hides. */
  cull(hidden: (x: number, y: number) => boolean): void;
  /** The story went on: some plants stand by it. */
  stage(stands: (when: Phase) => boolean): void;
  /** Fits the plants to a new view. */
  look(view: THREE.Camera, sun: THREE.Camera): void;
}

export function createWoods(scene: THREE.Scene, { sheet }: Land, painted: THREE.Material, plants: readonly Plant[], quality: Quality, shadows: boolean, at: (s: Spot, floats?: true) => THREE.Vector3, own: Own): Woods {
  const tmp = new THREE.Object3D();
  const [cols, rows] = [Math.ceil(sheet.w / CELL), Math.ceil(sheet.h / CELL)];
  const kinds = plants.map(({ near, far, spots, tall = 0.5, when = '', floats, small }) => {
    const heaps: Spot[][] = Array.from({ length: cols * rows }, () => []);
    for (const s of spots) heaps[Math.min(rows - 1, Math.floor(s.y / CELL)) * cols + Math.min(cols - 1, Math.floor(s.x / CELL))].push(s);
    const cells: Cell[] = [];
    let from = 0;
    for (const heap of heaps) {
      if (!heap.length) continue;
      const box = new THREE.Box3().setFromPoints(heap.map((s) => at(s, floats)));
      box.max.y += tall;
      cells.push({ ball: box.expandByScalar(0.2).getBoundingSphere(new THREE.Sphere()), from, n: heap.length, up: 0, spots: heap });
      from += heap.length;
    }
    /** All of them, square by square; those under cloud are left out of each square's `up`. */
    const place = new Float32Array(spots.length * 16);
    const tone = new Float32Array(spots.length * 3);
    const make = (g: THREE.BufferGeometry, coloured: boolean) => {
      const it = own(new THREE.InstancedMesh(own(g), painted, Math.max(1, spots.length)));
      it.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (coloured) it.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, spots.length) * 3), 3).setUsage(THREE.DynamicDrawUsage);
      it.frustumCulled = false;
      it.receiveShadow = coloured;
      it.count = 0;
      scene.add(it);
      return it;
    };
    const cast = far && shadows ? make(far, false) : null;
    const casting = { n: 0 };
    if (cast) {
      // drawn into the shadows only
      cast.castShadow = true;
      cast.onBeforeShadow = () => void (cast.count = casting.n);
      cast.onAfterShadow = () => void (cast.count = 0);
    }
    return { cells, place, tone, near: make(near, true), far: far ? make(far, true) : null, cast, casting, key: '', when, floats, small, up: true };
  });

  const frustum = new THREE.Frustum();
  const light = new THREE.Frustum();
  const m = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const wide = new THREE.Sphere();
  return {
    cull(hidden) {
      for (const k of kinds) {
        // (what no view says: a kind that is gone by now must be seen to be)
        k.key = '?';
        for (const c of k.cells) {
          c.up = 0;
          for (const s of c.spots) {
            if (hidden(s.x, s.y)) continue;
            tmp.position.copy(at(s, k.floats));
            tmp.rotation.set(0, s.turn, 0);
            tmp.scale.setScalar(s.s);
            tmp.updateMatrix();
            const i = c.from + c.up++;
            tmp.matrix.toArray(k.place, i * 16);
            k.tone.fill(s.tone, i * 3, i * 3 + 3);
          }
        }
      }
    },
    stage(stands) {
      for (const k of kinds) k.up = stands(k.when);
    },
    look(view, sun) {
      view.updateMatrixWorld();
      sun.updateMatrixWorld();
      frustum.setFromProjectionMatrix(m.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      light.setFromProjectionMatrix(m.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
      eye.setFromMatrixPosition(view.matrixWorld);
      for (const k of kinds) {
        const [close, off, dark]: [Cell[], Cell[], Cell[]] = [[], [], []];
        let key = '';
        k.cells.forEach((c, i) => {
          if (!c.up || !k.up) return;
          if (frustum.intersectsSphere(c.ball)) {
            const plain = (k.far !== null || k.small) && eye.distanceTo(c.ball.center) > FAR[quality];
            if (!plain || !k.small) (plain ? off : close).push(c);
            key += plain ? `${i}f` : `${i}n`;
          }
          wide.copy(c.ball).radius += REACH;
          if (k.cast && frustum.intersectsSphere(wide) && light.intersectsSphere(c.ball)) {
            dark.push(c);
            key += `${i}c`;
          }
        });
        if (key === k.key) continue;
        k.key = key;
        const fill = (it: THREE.InstancedMesh, cells: Cell[]) => {
          let n = 0;
          for (const c of cells) {
            it.instanceMatrix.array.set(k.place.subarray(c.from * 16, (c.from + c.up) * 16), n * 16);
            it.instanceColor?.array.set(k.tone.subarray(c.from * 3, (c.from + c.up) * 3), n * 3);
            n += c.up;
          }
          for (const a of [it.instanceMatrix, it.instanceColor]) {
            if (!a || !n) continue;
            a.clearUpdateRanges();
            a.addUpdateRange(0, n * a.itemSize);
            a.needsUpdate = true;
          }
          return n;
        };
        k.near.count = fill(k.near, close);
        if (k.far) k.far.count = fill(k.far, off);
        if (k.cast) k.casting.n = fill(k.cast, dark);
      }
    },
  };
}

/** Leaves out the faces that look at the ground: the map is only seen from above. */
export function fromAbove(g: THREE.BufferGeometry, limit = -0.78): THREE.BufferGeometry {
  const pos = g.attributes.position;
  const [a, b, c, n] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  const keep: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.crossVectors(b.sub(a), c.sub(a)).normalize();
    if (n.y > limit) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const to = new Float32Array(keep.length * attr.itemSize);
    keep.forEach((v, i) => {
      for (let k = 0; k < attr.itemSize; k++) to[i * attr.itemSize + k] = attr.array[v * attr.itemSize + k];
    });
    out.setAttribute(name, new THREE.BufferAttribute(to, attr.itemSize));
  }
  g.dispose();
  return out;
}

/** The sheet's ground cut into pieces that share its corners, so that those out of view are not drawn. */
export function cutLand(land: Land, top: THREE.BufferGeometry, across: number, deep: number): THREE.BufferGeometry[] {
  const pos = top.attributes.position;
  const lists: number[][] = Array.from({ length: across * deep }, () => []);
  const idx = top.index!.array;
  const [w, h] = land.size;
  for (let i = 0; i < idx.length; i += 3) {
    const [x, z] = [pos.getX(idx[i]) / w + 0.5, pos.getZ(idx[i]) / h + 0.5];
    const cell = Math.min(across - 1, Math.max(0, Math.floor(x * across))) + across * Math.min(deep - 1, Math.max(0, Math.floor(z * deep)));
    lists[cell].push(idx[i], idx[i + 1], idx[i + 2]);
  }
  return lists.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(top.attributes)) g.setAttribute(name, a);
    g.setIndex(list);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const i of list) box.expandByPoint(v.fromBufferAttribute(pos, i));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}
