// Big boards (generated delve floors) are cut into square chunks after they are built, so the
// GPU skips what is off screen or never explored: every instanced mesh is split by where its
// instances stand, every big merged mesh by where its triangles lie. Each piece is an ordinary
// mesh with its own bounds (frustum culling, in the main and the shadow pass), and a chunk is
// shown only once a tile in or near it is explored. Small boards (every written quest) are left
// whole: they draw as they always did.

import * as THREE from 'three';
import type { Board } from '../../engine/board';

/** Tiles per chunk side: a view holds about four chunks (each chunk is a draw call per kind of wall and floor). */
export const CHUNK = 32;
/** Boards wider or deeper than this are chunked (the biggest written quest is 28 wide). */
export const CHUNKED_ABOVE = 32;
/** Merged meshes with fewer triangles than this stay whole (a ground plane, a sky). */
const MIN_TRIANGLES = 96;

export const isBig = (b: { w: number; h: number }) => Math.max(b.w, b.h) > CHUNKED_ABOVE;

/** Where an instance of a split instanced mesh went. */
export interface Slot {
  mesh: THREE.InstancedMesh;
  k: number;
}

export interface Chunker {
  /** Splits every mesh under `root` (a mesh flagged `userData.keepWhole` stays as it is). Returns where each instance of each split instanced mesh went. */
  split(root: THREE.Object3D): Map<THREE.InstancedMesh, Slot[]>;
  /**
   * Shows the chunks with a tile explored in or next to them and hides the rest; `off` hides a
   * mesh whatever its chunk (what the low tier leaves out).
   */
  setExplored(explored: (i: number) => boolean, off: (o: THREE.Object3D) => boolean): void;
  /** Geometries made by the split (the caller disposes them with the board). */
  readonly made: THREE.BufferGeometry[];
}

export function createChunker(b: Board): Chunker {
  const cw = Math.ceil(b.w / CHUNK);
  const ch = Math.ceil(b.h / CHUNK);
  /** The meshes of each chunk. */
  const members: THREE.Object3D[][] = Array.from({ length: cw * ch }, () => []);
  const made: THREE.BufferGeometry[] = [];
  // world x/z → chunk index (things beyond the board's edge join the nearest chunk)
  const chunkAt = (x: number, z: number) => {
    const tx = Math.round(x + (b.w - 1) / 2);
    const tz = Math.round(z + (b.h - 1) / 2);
    const cx = Math.min(cw - 1, Math.max(0, Math.floor(tx / CHUNK)));
    const cz = Math.min(ch - 1, Math.max(0, Math.floor(tz / CHUNK)));
    return cz * cw + cx;
  };
  const copyLook = (from: THREE.Mesh, to: THREE.Mesh, c: number) => {
    to.name = `${from.name}#${c}`;
    to.castShadow = from.castShadow;
    to.receiveShadow = from.receiveShadow;
    to.renderOrder = from.renderOrder;
    to.customDepthMaterial = from.customDepthMaterial;
    to.customDistanceMaterial = from.customDistanceMaterial;
    to.userData = { ...from.userData, chunk: c };
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    to.scale.copy(from.scale);
  };

  const splitInstanced = (m: THREE.InstancedMesh, slots: Map<THREE.InstancedMesh, Slot[]>) => {
    const geo = m.geometry;
    const byChunk = new Map<number, number[]>();
    const mat = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const world = new THREE.Matrix4();
    m.updateWorldMatrix(true, false);
    for (let k = 0; k < m.count; k++) {
      m.getMatrixAt(k, mat);
      world.multiplyMatrices(m.matrixWorld, mat);
      p.setFromMatrixPosition(world);
      const c = chunkAt(p.x, p.z);
      let l = byChunk.get(c);
      if (!l) byChunk.set(c, (l = []));
      l.push(k);
    }
    if (byChunk.size <= 1) {
      const c = byChunk.keys().next().value ?? 0;
      members[c].push(m);
      return;
    }
    const instanced = Object.entries(geo.attributes).filter(([, a]) => (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) as Array<[string, THREE.InstancedBufferAttribute]>;
    const where: Slot[] = new Array(m.count);
    const parent = m.parent!;
    for (const [c, ks] of byChunk) {
      let g = geo;
      if (instanced.length) {
        // instanced attributes live on the geometry: each piece needs its own share of them
        g = new THREE.BufferGeometry();
        g.index = geo.index;
        for (const [name, a] of Object.entries(geo.attributes)) {
          const ia = a as THREE.InstancedBufferAttribute;
          if (!ia.isInstancedBufferAttribute) g.setAttribute(name, a);
          else {
            const out = new (ia.array.constructor as Float32ArrayConstructor)(ks.length * ia.itemSize);
            ks.forEach((k, j) => {
              for (let e = 0; e < ia.itemSize; e++) out[j * ia.itemSize + e] = ia.array[k * ia.itemSize + e];
            });
            g.setAttribute(name, new THREE.InstancedBufferAttribute(out, ia.itemSize, ia.normalized, ia.meshPerAttribute));
          }
        }
        for (const gr of geo.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
        made.push(g);
      }
      const piece = new THREE.InstancedMesh(g, m.material, ks.length);
      ks.forEach((k, j) => {
        m.getMatrixAt(k, mat);
        piece.setMatrixAt(j, mat);
        if (m.instanceColor) {
          const col = new THREE.Color();
          m.getColorAt(k, col);
          piece.setColorAt(j, col);
        }
        where[k] = { mesh: piece, k: j };
      });
      copyLook(m, piece, c);
      piece.computeBoundingSphere();
      parent.add(piece);
      members[c].push(piece);
    }
    slots.set(m, where);
    parent.remove(m);
    m.dispose();
  };

  const splitMerged = (m: THREE.Mesh) => {
    const geo = m.geometry;
    const pos = geo.attributes.position;
    const index = geo.index;
    const tris = (index ? index.count : pos.count) / 3;
    // a few big triangles (a ground plane under everything) stay whole and always shown
    if (tris < MIN_TRIANGLES || Array.isArray(m.material)) return;
    m.updateWorldMatrix(true, false);
    const v = new THREE.Vector3();
    const byChunk = new Map<number, number[]>();
    const vert = (t: number, e: number) => (index ? index.getX(t * 3 + e) : t * 3 + e);
    for (let t = 0; t < tris; t++) {
      let x = 0;
      let z = 0;
      for (let e = 0; e < 3; e++) {
        v.fromBufferAttribute(pos, vert(t, e)).applyMatrix4(m.matrixWorld);
        x += v.x / 3;
        z += v.z / 3;
      }
      const c = chunkAt(x, z);
      let l = byChunk.get(c);
      if (!l) byChunk.set(c, (l = []));
      l.push(t);
    }
    if (byChunk.size <= 1) {
      members[byChunk.keys().next().value ?? 0].push(m);
      return;
    }
    const parent = m.parent!;
    for (const [c, ts] of byChunk) {
      // non-indexed pieces: three corners per triangle, every attribute copied over
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) {
        const ba = a as THREE.BufferAttribute;
        const out = new (ba.array.constructor as Float32ArrayConstructor)(ts.length * 3 * ba.itemSize);
        let o = 0;
        for (const t of ts)
          for (let e = 0; e < 3; e++) {
            const src = vert(t, e) * ba.itemSize;
            for (let s = 0; s < ba.itemSize; s++) out[o++] = ba.array[src + s];
          }
        g.setAttribute(name, new THREE.BufferAttribute(out, ba.itemSize, ba.normalized));
      }
      g.computeBoundingSphere();
      g.computeBoundingBox();
      made.push(g);
      const piece = new THREE.Mesh(g, m.material);
      copyLook(m, piece, c);
      parent.add(piece);
      members[c].push(piece);
    }
    parent.remove(m);
  };

  return {
    made,
    split(root) {
      const slots = new Map<THREE.InstancedMesh, Slot[]>();
      const list: THREE.Mesh[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !m.userData.keepWhole && !(o as THREE.Points).isPoints) list.push(m);
      });
      for (const m of list) {
        if ((m as THREE.InstancedMesh).isInstancedMesh) splitInstanced(m as THREE.InstancedMesh, slots);
        else splitMerged(m);
      }
      return slots;
    },
    setExplored(explored, off) {
      for (let cz = 0; cz < ch; cz++)
        for (let cx = 0; cx < cw; cx++) {
          const list = members[cz * cw + cx];
          if (!list.length) continue;
          let on = false;
          // a tile in the chunk or within two of its edge (walls and rock on the border show)
          const x0 = Math.max(0, cx * CHUNK - 2);
          const x1 = Math.min(b.w - 1, (cx + 1) * CHUNK + 1);
          const y0 = Math.max(0, cz * CHUNK - 2);
          const y1 = Math.min(b.h - 1, (cz + 1) * CHUNK + 1);
          for (let y = y0; y <= y1 && !on; y++) for (let x = x0; x <= x1; x++) if (explored(y * b.w + x)) {
            on = true;
            break;
          }
          for (const o of list) o.visible = on && !off(o);
        }
    },
  };
}
