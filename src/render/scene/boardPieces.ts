// The standing stonework of the board, gathered piece by piece and drawn as one mesh per material:
// wall sections, trim, railings, roofs, carved columns. Every piece carries `aCenter`, so the
// camera cutaway lowers it (or fades it) as one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WallStyle } from '../biomes';
import { metalMaterial, stoneMaterial } from '../materials';
import { WALL_HEIGHT } from '../types';
import type { BoardPlan } from './boardPlan';
import { columnFade, CUT_HEIGHT, cutaway, stripForMerge, tagCenter } from './cutaway';
import { wallSet } from './environ';

/** How far the upper part of a piece `h` high sinks when the wall is cut away. */
export const dropOf = (h: number) => Math.max(0, h - CUT_HEIGHT);

const listOf = <K>(m: Map<K, THREE.BufferGeometry[]>, key: K) => {
  let l = m.get(key);
  if (!l) m.set(key, (l = []));
  return l;
};

export class BoardPieces {
  private walls = new Map<WallStyle, THREE.BufferGeometry[]>();
  private trim: THREE.BufferGeometry[] = [];
  private iron: THREE.BufferGeometry[] = [];
  private roofs: THREE.BufferGeometry[] = [];
  private columns = new Map<string, THREE.BufferGeometry[]>();

  /** A piece of a wall in `style`; its middle is at (cx, cz), its upper part sinks by `drop`. */
  addWall(style: WallStyle, g: THREE.BufferGeometry, cx: number, cz: number, drop: number) {
    tagCenter(g, cx, cz, drop);
    listOf(this.walls, style).push(g);
  }

  addTrim(g: THREE.BufferGeometry, cx: number, cz: number, drop: number) {
    tagCenter(g, cx, cz, drop);
    this.trim.push(g);
  }

  addIron(g: THREE.BufferGeometry, cx: number, cz: number, drop: number) {
    tagCenter(g, cx, cz, drop);
    this.iron.push(g);
  }

  addRoof(g: THREE.BufferGeometry, cx: number, cz: number) {
    tagCenter(g, cx, cz, WALL_HEIGHT + 0.2 - CUT_HEIGHT);
    this.roofs.push(g);
  }

  /** A part of a carved column (`mat`: which of its stones). No drop: it fades as one, by its centre (see columnFade). */
  addColumn(mat: string, g: THREE.BufferGeometry, cx: number, cz: number) {
    tagCenter(g, cx, cz, 0);
    listOf(this.columns, mat).push(g);
  }

  /** Merges every piece into the board's meshes. */
  build(plan: BoardPlan) {
    const { biome, fog, owned, group } = plan;
    const cut = (m: THREE.MeshStandardMaterial) => {
      const out = fog.apply(cutaway(m, plan.cutaway));
      owned.push(out);
      return out;
    };
    // the shadow pass draws with a depth material: give it the same cutaway, so lowered
    // walls stop casting full-height shadows into the room
    const trimMat = cut(stoneMaterial(biome.trim).clone());
    const depthMat = cutaway(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), plan.cutaway);
    owned.push(depthMat);
    const add = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
      const merged = mergeGeometries(geos.map((g) => stripForMerge(g)));
      geos.forEach((g) => g.dispose());
      owned.push(merged);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = plan.quality !== 'low';
      mesh.customDepthMaterial = depthMat;
      mesh.receiveShadow = true;
      mesh.name = name;
      // GTAO draws depth with its own material (no cutaway): leave lowered walls out of it
      mesh.userData.noAO = true;
      group.add(mesh);
      return mesh;
    };
    this.walls.forEach((geos, style) => add(geos, cut(wallSet(style, biome.stone, plan.texSize).clone()), `walls:${style}`));
    if (this.trim.length) add(this.trim, trimMat, 'wallcaps');
    if (this.iron.length) add(this.iron, cut(metalMaterial('blackiron').clone()), 'railings');
    if (this.roofs.length) add(this.roofs, cut(stoneMaterial('#3a4142').clone()), 'roofs');
    // a column's shaft in the setting's stone, its base, bands and capital in the trim's (dressed
    // smooth, so the flutes read); each drawn twice from one geometry, solid and fading (columnFade).
    // A faded column still casts its whole shadow (the solid pass casts it, by the uncut depth
    // material: its pieces have no drop): it still stands there and blocks the light, and its shadow
    // on the floor keeps it in the room while it is see-through.
    this.columns.forEach((geos, key) => {
      const stone = () => {
        if (key !== 'stonePale') return stoneMaterial(biome.trim).clone();
        const shaft = stoneMaterial(biome.stone).clone();
        shaft.normalScale.setScalar(0.35);
        shaft.color.multiplyScalar(1.25);
        return shaft;
      };
      const fading = (pass: 'solid' | 'ghost') => {
        const out = fog.apply(columnFade(stone(), plan.cutaway, pass));
        owned.push(out);
        return out;
      };
      const solid = add(geos, fading('solid'), `columns:${key}`);
      const ghost = new THREE.Mesh(solid.geometry, fading('ghost'));
      ghost.name = `columns:${key}:fading`;
      ghost.receiveShadow = true;
      ghost.userData.noAO = true;
      group.add(ghost);
    });
  }
}
