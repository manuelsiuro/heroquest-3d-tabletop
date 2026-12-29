// The floor of the board: each room's paving, the marks on it (cracks, moss, stains...) and the
// standing water of flooded rooms.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EDGE_OPEN } from '../../engine/board';
import { rng } from '../../lib/math';
import { type FloorKind, ROOM_THEMES } from '../biomes';
import { BOARD_RENDER_ORDER } from '../models/kit';
import type { BoardPlan } from './boardPlan';
import { atlas, floorSet, marksMaterial, waterMaterial } from './environ';
import { FLOORS } from './environFloors';
import { type Mark, MARKS } from './environMarks';
import { indexToWorld, tileToWorld } from './tiles';

/** The board draws first (BOARD_RENDER_ORDER, models/kit.ts): floor, then what lies on it, then pits cut through both. */
const FLOOR_ORDER = BOARD_RENDER_ORDER;
const MARK_ORDER = BOARD_RENDER_ORDER + 1;
const WATER_ORDER = BOARD_RENDER_ORDER + 2;

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Where each tile's paving (and the marks lying on it) sit, so a chasm can leave them out. */
export class FloorSlots {
  private slots = new Map<number, Array<{ mesh: THREE.InstancedMesh; k: number; m: THREE.Matrix4 }>>();
  private hidden = new Set<number>();

  /** Tile `i` shows instance `k` of `mesh`, at `m`. */
  add(i: number, mesh: THREE.InstancedMesh, k: number, m: THREE.Matrix4) {
    let l = this.slots.get(i);
    if (!l) this.slots.set(i, (l = []));
    l.push({ mesh, k, m: m.clone() });
  }

  /** Leaves out these tiles, and no others. */
  setHidden(tiles: Iterable<number>) {
    const { hidden } = this;
    const next = new Set(tiles);
    const touched = new Set<THREE.InstancedMesh>();
    for (const i of new Set([...hidden, ...next])) {
      if (hidden.has(i) === next.has(i)) continue;
      for (const sl of this.slots.get(i) ?? []) {
        sl.mesh.setMatrixAt(sl.k, next.has(i) ? GONE : sl.m);
        touched.add(sl.mesh);
      }
    }
    touched.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    });
    this.hidden = next;
  }
}

/** The paving: one instanced mesh per kind of floor, four paving variants each. */
export function layPaving(plan: BoardPlan, slots: FloorSlots) {
  const { b, fog, quality, biome, texSize, group, owned, dummy, tint } = plan;
  const r = rng(plan.seed + plan.salt);
  const seg = quality === 'low' ? 1 : 2;
  // (open ground has no joints: a gap there shows the dark beneath as broken black lines)
  const side = plan.open ? 1 : 0.985;
  const tileGeo = new RoundedBoxGeometry(side, 0.14, side, seg, 0.025);
  tileGeo.translate(0, -0.07, 0);
  {
    // the paving is laid by position, so patterns can run from tile to tile
    const pos = tileGeo.attributes.position;
    const uv = tileGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, 0.5 - pos.getZ(i));
  }
  owned.push(tileGeo);
  const byTheme = new Map<FloorKind, number[]>();
  for (const i of plan.tiles) {
    if (plan.regionOf(i) < 0) continue;
    const theme = plan.floorAt(i);
    if (!byTheme.has(theme)) byTheme.set(theme, []);
    byTheme.get(theme)!.push(i);
  }
  byTheme.forEach((tiles, theme) => {
    const set = floorSet(theme, texSize);
    const mat = fog.apply(atlas(set.material.clone(), 2));
    if (plan.open && FLOORS[theme].glow === 'night') mat.emissiveIntensity *= plan.open.glow;
    owned.push(mat);
    const geo = tileGeo.clone();
    owned.push(geo);
    const cells = new Float32Array(tiles.length * 2);
    const mesh = new THREE.InstancedMesh(geo, mat, tiles.length);
    tiles.forEach((i, k) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      const p = tileToWorld(b, x, y);
      dummy.position.set(p.x, (r() - 0.5) * 0.008 * (0.3 + set.rough), p.z);
      dummy.rotation.set((r() - 0.5) * 0.008 * set.rough, set.turn ? Math.floor(r() * 4) * (Math.PI / 2) : 0, (r() - 0.5) * 0.008 * set.rough);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      slots.add(i, mesh, k, dummy.matrix);
      const v = set.checker ? ((x + y) & 1) * 2 + (r() < 0.5 ? 0 : 1) : Math.floor(r() * 4);
      cells[k * 2] = v % 2;
      cells[k * 2 + 1] = 1 - Math.floor(v / 2);
      // Subtle wall–floor contact AO: darken paving slightly along wall edges so walls feel grounded
      let wallSides = 0;
      for (let d = 0; d < 4; d++) {
        if (b.edge[i * 4 + d] !== EDGE_OPEN) wallSides++;
      }
      const ao = wallSides === 0 ? 1 : Math.max(0.8, 1 - wallSides * 0.055);
      const tone = (0.9 + r() * 0.18) * ao;
      mesh.setColorAt(k, tint.setRGB(biome.floor[0] * tone, biome.floor[1] * tone, biome.floor[2] * tone));
    });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    mesh.receiveShadow = true;
    mesh.name = `floor:${theme}`;
    mesh.renderOrder = FLOOR_ORDER;
    group.add(mesh);
  });
}

/** Loose sand and snow keep no marks: a damp spot, a few stones, on few of their tiles. */
const FEW = { crack: 0, moss: 0, stain: 0.6, puddle: 0.5, rubble: 0.4, soot: 0, straw: 0 };
/** Open ground grows moss and gathers leaves and stones, never cracks. */
const GROUND_MARKS: Partial<Record<FloorKind, Partial<Record<Mark, number>>>> = {
  meadow: { crack: 0, moss: 1, stain: 0.6, puddle: 0.5, rubble: 0.2, soot: 0, straw: 0.1 },
  moss: { crack: 0, moss: 3, stain: 1, puddle: 0.8, rubble: 0.5, soot: 0, straw: 0.2 },
  snow: { crack: 0, moss: 0, stain: 0.2, puddle: 0.6, rubble: 1.5, soot: 0, straw: 0 },
  trail: { crack: 0, moss: 0.3, stain: 0.6, puddle: 1, rubble: 0.8, soot: 0, straw: 0.2 },
  grass: { crack: 0, moss: 3, stain: 1, puddle: 1, rubble: 1, soot: 0, straw: 0 },
  gravel: { crack: 0, moss: 1.5, stain: 0.5, puddle: 1.5, rubble: 0.5, soot: 0, straw: 0 },
  cave: { crack: 1, moss: 0.5, puddle: 2.5, rubble: 4, soot: 0, straw: 0, stain: 0.5 },
  // the lands beyond the vale: their own small things lie there (outdoors.ts), few marks
  ...Object.fromEntries((['sand', 'wetsand', 'dunesand', 'sandway', 'drift', 'packed', 'blueice', 'sweptice', 'drybed'] as const).map((k) => [k, FEW])),
  skerry: { crack: 2, moss: 0.6, stain: 0.4, puddle: 2.5, rubble: 1.5, soot: 0, straw: 0 },
  redrock: { crack: 3, moss: 0, stain: 0.3, puddle: 0, rubble: 3, soot: 0, straw: 0 },
  rootmoss: { crack: 0, moss: 3, stain: 1, puddle: 0.8, rubble: 0.4, soot: 0, straw: 0.2 },
  stepstone: { crack: 1, moss: 4, stain: 0.6, puddle: 0.6, rubble: 0.6, soot: 0, straw: 0 },
  bog: { crack: 0, moss: 2, stain: 1, puddle: 3, rubble: 0.2, soot: 0, straw: 0.3 },
};

/** Marks on the floor: cracks, moss, soot, stains, puddles, straw, rubble. */
export function layMarks(plan: BoardPlan, slots: FloorSlots) {
  const { b, fog, quality, biome, group, owned, dummy } = plan;
  if (quality === 'low') return;
  const density = quality === 'medium' ? 0.3 : 0.55;
  const r = rng(plan.seed + 101 + plan.salt);
  const kinds = Object.keys(MARKS) as Mark[];
  const placed: Array<{ x: number; z: number; rot: number; s: number; cell: number; tile: number }> = [];
  for (const i of plan.tiles) {
    if (b.region[i] < 0 || b.furnitureAt[i] >= 0 || r() > density) continue;
    if (GROUND_MARKS[plan.floorAt(i)] === FEW && r() > 0.3) continue;
    const w = kinds.map((k) => GROUND_MARKS[plan.floorAt(i)]?.[k] ?? ROOM_THEMES[plan.themeAt(i)].marks?.[k] ?? biome.marks[k]);
    let pick = r() * w.reduce((a, c) => a + c, 0);
    let kind = kinds[0];
    for (let k = 0; k < kinds.length; k++) {
      pick -= w[k];
      if (pick <= 0) {
        kind = kinds[k];
        break;
      }
    }
    const cellsOf = MARKS[kind];
    const s = 0.55 + r() * 0.4;
    const p = indexToWorld(b, i);
    const room = (0.97 - s) / 2;
    placed.push({ x: p.x + (r() - 0.5) * 2 * room, z: p.z + (r() - 0.5) * 2 * room, rot: r() * Math.PI * 2, s, cell: cellsOf[Math.floor(r() * cellsOf.length)], tile: i });
  }
  if (!placed.length) return;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = fog.apply(atlas(marksMaterial().clone(), 4));
  owned.push(geo, mat);
  const mesh = new THREE.InstancedMesh(geo, mat, placed.length);
  const cells = new Float32Array(placed.length * 2);
  placed.forEach((m, k) => {
    dummy.position.set(m.x, 0.013 + (k % 7) * 0.0004, m.z);
    dummy.rotation.set(0, m.rot, 0);
    dummy.scale.setScalar(m.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(k, dummy.matrix);
    slots.add(m.tile, mesh, k, dummy.matrix);
    cells[k * 2] = m.cell % 4;
    cells[k * 2 + 1] = 3 - Math.floor(m.cell / 4);
  });
  dummy.scale.setScalar(1);
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  mesh.receiveShadow = true;
  mesh.name = 'marks';
  mesh.renderOrder = MARK_ORDER;
  mesh.userData.noAO = true;
  group.add(mesh);
}

/** Standing water in flooded rooms (ROOM_THEMES water); null: none, or the low tier, which leaves it out. */
export function layWater(plan: BoardPlan): THREE.MeshStandardMaterial | null {
  const { b, fog, quality, group, owned } = plan;
  const quads: THREE.BufferGeometry[] = [];
  for (const i of plan.tiles) {
    if (plan.regionOf(i) < 0 || !ROOM_THEMES[plan.themeAt(i)].water) continue;
    const p = indexToWorld(b, i);
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    g.translate(p.x, 0.03, p.z);
    const pos = g.attributes.position;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) * 0.45, pos.getZ(k) * 0.45);
    quads.push(g);
  }
  if (!quads.length || quality === 'low') {
    quads.forEach((g) => g.dispose());
    return null;
  }
  const merged = mergeGeometries(quads);
  quads.forEach((g) => g.dispose());
  const water = waterMaterial().clone();
  water.normalMap = water.normalMap!.clone();
  fog.apply(water);
  owned.push(merged, water);
  const mesh = new THREE.Mesh(merged, water);
  mesh.name = 'water';
  mesh.renderOrder = WATER_ORDER;
  mesh.userData.noAO = true;
  group.add(mesh);
  return water;
}
