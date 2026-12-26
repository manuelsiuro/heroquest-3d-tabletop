// A big board (a generated delve floor) is built a chunk at a time, near the view and only once a
// tile in or next to the chunk is explored, and a chunk far from the view is freed again (built
// anew, the same, if the view comes back). Each chunk is an ordinary board (board.ts) over its
// part of the map. The world asks for the chunks it wants (`want`) and builds a few each frame
// (`buildSome`), so walking into new ground never builds a whole floor at once; what a chunk
// holds besides its board (furniture, torches, decor) comes and goes with it through the hooks.
//
// Small boards (every written quest) are built whole, as they always were.

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import type { Biome } from '../../engine/types';
import type { Quality } from '../types';
import { boardWallMaterial, buildBoardMeshes, warmBoardMaterials, type Area, type BoardMeshes } from './board';
import { createCutawayUniforms, cutFactor } from './cutaway';
import type { FogOfWar } from './fog';

/** Tiles per chunk side: one builds in about 5 ms on a fast laptop (32 took 15 to 18 ms, a dropped frame on a phone), at the cost of a few more draw calls. */
const CHUNK = 16;
/** A chunk shows once a tile this close to it is explored (walls and rock on its border). */
const SHOW_MARGIN = 2;
const NONE: number[] = [];

export interface ChunkHooks {
  /** A chunk was built: add what stands in it (its board's torch spots are in `meshes`). */
  built(ci: number, area: Area, meshes: BoardMeshes): void;
  /** A chunk is being freed: take away what was added for it. */
  dropped(ci: number): void;
}

export class ChunkedBoard implements BoardMeshes {
  readonly group = new THREE.Group();
  /** Torch spots come with each chunk (see ChunkHooks.built). */
  readonly torchSpots: BoardMeshes['torchSpots'] = [];
  /** Open-air boards are never big (tests/vale.test.ts). */
  readonly lights: BoardMeshes['lights'] = [];
  /** Shared cutaway uniforms across all chunks and shader-clipped doors. */
  readonly cutaway = createCutawayUniforms();
  readonly wallMaterialAt: (i: number) => THREE.Material;
  readonly cw: number;
  readonly ch: number;
  private chunks = new Map<number, BoardMeshes>();
  /** Chunks with an explored tile in or next to them. */
  private shown: Uint8Array;
  /** Whether every chunk has been checked against the explored tiles once (after that, only the fog's fresh tiles are). */
  private checked = false;
  private quality: Quality;
  private hidden: number[] = [];
  private cut: { camera: THREE.Camera; target: THREE.Vector3; enabled: boolean } | null = null;
  private time = 0;
  /** What the last `want` was asked and found (nothing wanted, nothing changed since: the same answer). */
  private last = { tx: NaN, ty: NaN, reach: NaN, keep: NaN, version: -1 };
  /** Bumped when a chunk is built, freed or shown: a `want` with the same view may answer otherwise. */
  private version = 0;
  hooks: ChunkHooks | null = null;

  constructor(
    private b: Board,
    private fog: FogOfWar,
    quality: Quality,
    private seed: number,
    private biome: Biome,
    private buildings: string,
    /** Carved columns on pillar tiles (a delve floor, see buildBoardMeshes). */
    private columns = false,
  ) {
    this.quality = quality;
    this.group.name = 'board';
    this.cw = Math.ceil(b.w / CHUNK);
    this.ch = Math.ceil(b.h / CHUNK);
    this.shown = new Uint8Array(this.cw * this.ch);
    this.wallMaterialAt = boardWallMaterial(b, quality, biome, buildings);
    warmBoardMaterials(b, quality, biome, buildings);
  }

  /** The tiles of chunk `ci`. */
  area(ci: number): Area {
    const cx = ci % this.cw;
    const cy = (ci - cx) / this.cw;
    return { x0: cx * CHUNK, y0: cy * CHUNK, x1: Math.min(this.b.w, (cx + 1) * CHUNK), y1: Math.min(this.b.h, (cy + 1) * CHUNK) };
  }

  /** How many chunks are built now (the developer's readout). */
  get built() {
    return this.chunks.size;
  }

  /** Builds chunk `ci` now (nothing if it is built). */
  build(ci: number) {
    if (this.chunks.has(ci)) return;
    const m = buildBoardMeshes(this.b, this.fog, this.quality, this.seed, this.biome, this.buildings, this.area(ci), this.columns, this.cutaway);
    this.chunks.set(ci, m);
    m.setQuality(this.quality);
    if (this.hidden.length) m.setFloorHidden(this.hidden);
    if (this.cut) m.updateCutaway(this.cut.camera, this.cut.target, this.cut.enabled);
    m.update(this.time);
    m.group.visible = this.shown[ci] === 1;
    this.group.add(m.group);
    this.version++;
    this.hooks?.built(ci, this.area(ci), m);
  }

  /** Frees chunk `ci` (it is built again, the same, when wanted). */
  drop(ci: number) {
    const m = this.chunks.get(ci);
    if (!m) return;
    this.hooks?.dropped(ci);
    m.group.removeFromParent();
    m.dispose();
    this.chunks.delete(ci);
    this.version++;
  }

  /**
   * The chunks to have built for a view at tile (tx, ty) reaching `reach` tiles: the shown ones
   * that close, nearest first. Built chunks farther than `reach + keep` are freed.
   */
  want(tx: number, ty: number, reach: number, keep: number): number[] {
    // asked every frame: the same view with nothing built, freed or shown since wants nothing again
    const last = this.last;
    if (last.version === this.version && last.tx === tx && last.ty === ty && last.reach === reach && last.keep === keep) return NONE;
    let out: Array<[number, number]> | null = null;
    const { w, h } = this.b;
    for (let ci = 0; ci < this.cw * this.ch; ci++) {
      const cx = ci % this.cw;
      const x0 = cx * CHUNK;
      const y0 = ((ci - cx) / this.cw) * CHUNK;
      const x1 = Math.min(w, x0 + CHUNK);
      const y1 = Math.min(h, y0 + CHUNK);
      // how far the view's centre is from the chunk (0 inside it), in tiles
      const dx = Math.max(x0 - tx, 0, tx - (x1 - 1));
      const dy = Math.max(y0 - ty, 0, ty - (y1 - 1));
      const d = Math.max(dx, dy);
      if (this.chunks.has(ci)) {
        if (d > reach + keep) this.drop(ci);
        continue;
      }
      if (this.shown[ci] && d <= reach) (out ??= []).push([d, ci]);
    }
    if (!out) {
      Object.assign(last, { tx, ty, reach, keep, version: this.version });
      return NONE;
    }
    last.version = -1;
    return out.sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  }

  // ---------------------------------------------------------------- BoardMeshes, for every chunk

  updateCutaway(camera: THREE.Camera, target: THREE.Vector3, enabled: boolean) {
    // asked every frame: the same record, filled anew
    const cut = (this.cut ??= { camera, target, enabled });
    cut.camera = camera;
    cut.target = target;
    cut.enabled = enabled;
    const dx = camera.position.x - target.x;
    const dy = camera.position.y - target.y;
    const dz = camera.position.z - target.z;
    const len = Math.max(0.001, Math.hypot(dx, dy, dz));
    const flat = Math.hypot(dx, dz) / len;
    this.cutaway.uCam.value.set(camera.position.x, camera.position.z);
    this.cutaway.uTarget.value.set(target.x, target.z);
    this.cutaway.uAmount.value = enabled ? THREE.MathUtils.smoothstep(flat, 0.25, 0.6) : 0;
  }

  cutAt(x: number, z: number) {
    if (this.cutaway.uAmount.value === 0) return 0;
    return cutFactor(this.cutaway, x, z);
  }

  update(time: number) {
    this.time = time;
    for (const m of this.chunks.values()) m.update(time);
  }

  setQuality(q: Quality) {
    // the low tier draws its textures at half size: the next chunks need the new set
    if ((q === 'low') !== (this.quality === 'low')) warmBoardMaterials(this.b, q, this.biome, this.buildings);
    this.quality = q;
    for (const m of this.chunks.values()) m.setQuality(q);
  }

  setFloorHidden(tiles: Iterable<number>) {
    this.hidden = [...tiles];
    for (const m of this.chunks.values()) m.setFloorHidden(this.hidden);
  }

  /**
   * Shows the chunks with an explored tile in or next to them. The first time every chunk is
   * checked; after that only the chunks near the tiles the fog's last update made explored (it
   * is updated just before this is called), not every unshown chunk's 400 tiles on each step.
   */
  setExplored(explored: (i: number) => boolean) {
    const b = this.b;
    if (!this.checked) {
      this.checked = true;
      for (let ci = 0; ci < this.cw * this.ch; ci++) {
        if (this.shown[ci]) continue;
        const a = this.area(ci);
        const x0 = Math.max(0, a.x0 - SHOW_MARGIN);
        const x1 = Math.min(b.w - 1, a.x1 - 1 + SHOW_MARGIN);
        const y0 = Math.max(0, a.y0 - SHOW_MARGIN);
        const y1 = Math.min(b.h - 1, a.y1 - 1 + SHOW_MARGIN);
        search: for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++)
            if (explored(y * b.w + x)) {
              this.show(ci);
              break search;
            }
      }
      return;
    }
    for (const i of this.fog.fresh) {
      if (!explored(i)) continue;
      const x = i % b.w;
      const y = (i - x) / b.w;
      // the chunks whose tiles, with their margin, hold (x, y)
      const cx0 = Math.max(0, Math.floor((x - SHOW_MARGIN) / CHUNK));
      const cx1 = Math.min(this.cw - 1, Math.floor((x + SHOW_MARGIN) / CHUNK));
      const cy0 = Math.max(0, Math.floor((y - SHOW_MARGIN) / CHUNK));
      const cy1 = Math.min(this.ch - 1, Math.floor((y + SHOW_MARGIN) / CHUNK));
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (!this.shown[cy * this.cw + cx]) this.show(cy * this.cw + cx);
    }
  }

  private show(ci: number) {
    this.shown[ci] = 1;
    this.version++;
    const m = this.chunks.get(ci);
    if (m) m.group.visible = true;
  }

  dispose() {
    for (const ci of [...this.chunks.keys()]) this.drop(ci);
    this.group.removeFromParent();
  }
}
