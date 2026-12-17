// Builds the static dungeon for a quest. The quest's setting (biome) gives the
// stone, the rock and the wear; each room theme gives its own paving and its
// own wall style, on its own side of every wall. Walls have a camera cutaway
// shader; all pieces carry `aCenter` for it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Board, EDGE_OPEN } from '../../engine/board';
import { Biome, DX, DY } from '../../engine/types';
import { BIOME_DEFS, BUILDINGS, FloorKind, floorKindOf, RoomTheme, WallStyle, wallScaleOf, wallStyleOf } from '../biomes';
import { metalMaterial, rng, stoneMaterial } from '../materials';
import { BOARD_RENDER_ORDER } from '../models/props';
import { Quality, WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { atlas, earthMaterial, floorSet, Mark, MARKS, marksMaterial, rockMaterial, wallSet, waterMaterial } from './environ';
import { buildOutside, caveDressing, type OutsideDressing } from './dressing';
import { FogOfWar } from './fog';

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

export interface BoardMeshes {
  group: THREE.Group;
  torchSpots: TorchSpot[];
  /** Per-frame: lower the walls between the camera and the target. */
  updateCutaway(camera: THREE.Camera, target: THREE.Vector3, enabled: boolean): void;
  /** How far the wall at (x, z) is cut away right now: 0 standing, 1 lowered (same as the shader). */
  cutAt(x: number, z: number): number;
  /** Per-frame: moving water. */
  update(time: number): void;
  /** Marks and water are left out on the low tier. */
  setQuality(q: Quality): void;
  /** Leaves out the paving (and its floor marks) of these tiles: a chasm opens there. */
  setFloorHidden(tiles: Iterable<number>): void;
  dispose(): void;
}

export const tileToWorld = (b: { w: number; h: number }, x: number, y: number) =>
  new THREE.Vector3(x - (b.w - 1) / 2, 0, y - (b.h - 1) / 2);

/** The board draws first (see props.ts): floor, then what lies on it, then pits cut through both. */
const FLOOR_ORDER = BOARD_RENDER_ORDER;
const MARK_ORDER = BOARD_RENDER_ORDER + 1;
const WATER_ORDER = BOARD_RENDER_ORDER + 2;

export function buildBoardMeshes(b: Board, fog: FogOfWar, quality: Quality, seed: number, biomeId: Biome = 'gate', questId = ''): BoardMeshes {
  const group = new THREE.Group();
  group.name = 'board';
  const owned: Array<THREE.BufferGeometry | THREE.Material> = [];
  const r = rng(seed);
  const biome = BIOME_DEFS[biomeId];
  const texSize = quality === 'low' ? 128 : 256;
  const themeAt = (i: number) => b.themes[b.region[i]] as RoomTheme;
  // rooms that are buildings in an open-air setting keep their own look and stand full height
  const buildings = BUILDINGS[questId] ?? '';
  const building = (i: number) => b.region[i] > 0 && buildings.includes(b.letters[b.region[i]]);
  const floorAt = (i: number) => floorKindOf(themeAt(i), biomeId, building(i));
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // ---- floor tiles: one instanced mesh per theme, four paving variants each
  const seg = quality === 'low' ? 1 : 2;
  const tileGeo = new RoundedBoxGeometry(0.985, 0.14, 0.985, seg, 0.025);
  tileGeo.translate(0, -0.07, 0);
  {
    // the paving is laid by position, so patterns can run from tile to tile
    const pos = tileGeo.attributes.position;
    const uv = tileGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, 0.5 - pos.getZ(i));
  }
  owned.push(tileGeo);
  /** Where each tile's paving (and the marks lying on it) sit, so a chasm can leave them out. */
  const slots = new Map<number, Array<{ mesh: THREE.InstancedMesh; k: number; m: THREE.Matrix4 }>>();
  const slot = (i: number, mesh: THREE.InstancedMesh, k: number, m: THREE.Matrix4) => {
    let l = slots.get(i);
    if (!l) slots.set(i, (l = []));
    l.push({ mesh, k, m: m.clone() });
  };
  const byTheme = new Map<FloorKind, number[]>();
  for (let i = 0; i < b.w * b.h; i++) {
    if (b.region[i] < 0) continue;
    const theme = floorAt(i);
    if (!byTheme.has(theme)) byTheme.set(theme, []);
    byTheme.get(theme)!.push(i);
  }
  byTheme.forEach((tiles, theme) => {
    const set = floorSet(theme, texSize);
    const mat = fog.apply(atlas(set.material.clone(), 2));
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
      slot(i, mesh, k, dummy.matrix);
      const v = set.checker ? ((x + y) & 1) * 2 + (r() < 0.5 ? 0 : 1) : Math.floor(r() * 4);
      cells[k * 2] = v % 2;
      cells[k * 2 + 1] = 1 - Math.floor(v / 2);
      const tone = 0.9 + r() * 0.18;
      mesh.setColorAt(k, tint.setRGB(biome.floor[0] * tone, biome.floor[1] * tone, biome.floor[2] * tone));
    });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
    mesh.receiveShadow = true;
    mesh.name = `floor:${theme}`;
    mesh.renderOrder = FLOOR_ORDER;
    group.add(mesh);
  });

  // ---- marks on the floor: cracks, moss, soot, stains, puddles, straw, rubble
  // every part below draws from its own random stream, so what one tier leaves out
  // never changes how the rest is laid
  const density = quality === 'low' ? 0 : quality === 'medium' ? 0.3 : 0.55;
  if (density > 0) {
    const r = rng(seed + 101);
    const themeMarks: Partial<Record<RoomTheme, Partial<Record<Mark, number>>>> = {
      crypt: { crack: 3, rubble: 2 },
      hall: { stain: 2 },
      library: { stain: 1, crack: 0, moss: 0, puddle: 0, rubble: 0.3 },
      forge: { soot: 5, moss: 0, puddle: 0 },
      flooded: { puddle: 0, moss: 4, crack: 2, straw: 0, soot: 0 },
      shrine: { stain: 1, straw: 0, rubble: 0.5 },
      cell: { straw: 5, stain: 2 },
      throne: { crack: 1.5, straw: 0, moss: 0, puddle: 0, soot: 1 },
    };
    // open ground grows moss and gathers leaves and stones, never cracks
    const groundMarks: Partial<Record<FloorKind, Partial<Record<Mark, number>>>> = {
      grass: { crack: 0, moss: 3, stain: 1, puddle: 1, rubble: 1, soot: 0, straw: 0 },
      gravel: { crack: 0, moss: 1.5, stain: 0.5, puddle: 1.5, rubble: 0.5, soot: 0, straw: 0 },
      cave: { crack: 1, moss: 0.5, puddle: 2.5, rubble: 4, soot: 0, straw: 0, stain: 0.5 },
    };
    const kinds = Object.keys(MARKS) as Mark[];
    const placed: Array<{ x: number; z: number; rot: number; s: number; cell: number; tile: number }> = [];
    for (let i = 0; i < b.w * b.h; i++) {
      if (b.region[i] < 0 || b.furnitureAt[i] >= 0 || r() > density) continue;
      const w = kinds.map((k) => groundMarks[floorAt(i)]?.[k] ?? themeMarks[themeAt(i)]?.[k] ?? biome.marks[k]);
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
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
      const room = (0.97 - s) / 2;
      placed.push({ x: p.x + (r() - 0.5) * 2 * room, z: p.z + (r() - 0.5) * 2 * room, rot: r() * Math.PI * 2, s, cell: cellsOf[Math.floor(r() * cellsOf.length)], tile: i });
    }
    if (placed.length) {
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
        slot(m.tile, mesh, k, dummy.matrix);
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
  }

  // ---- standing water in flooded rooms
  let water: THREE.MeshStandardMaterial | null = null;
  {
    const quads: THREE.BufferGeometry[] = [];
    for (let i = 0; i < b.w * b.h; i++) {
      if (b.region[i] < 0 || themeAt(i) !== 'flooded') continue;
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      g.translate(p.x, 0.03, p.z);
      const pos = g.attributes.position;
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) * 0.45, pos.getZ(k) * 0.45);
      quads.push(g);
    }
    if (quads.length && quality !== 'low') {
      const merged = mergeGeometries(quads);
      quads.forEach((g) => g.dispose());
      water = waterMaterial().clone();
      water.normalMap = water.normalMap!.clone();
      fog.apply(water);
      owned.push(merged, water);
      const mesh = new THREE.Mesh(merged, water);
      mesh.name = 'water';
      mesh.renderOrder = WATER_ORDER;
      mesh.userData.noAO = true;
      group.add(mesh);
    } else quads.forEach((g) => g.dispose());
  }

  // ---- rock where there is no floor: a low bed, boulders on it, a stalagmite here and there
  const rockTiles: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) if (b.region[i] < 0) rockTiles.push(i);
  const outside = biome.outside ?? 'rock';
  let dressing: OutsideDressing | null = null;
  if (rockTiles.length && (outside === 'yard' || outside === 'drowned' || outside === 'ruin')) {
    // the open-air and drowned settings dress the ground beyond the map their own way
    dressing = buildOutside(outside, b, rockTiles, biome, quality, seed, fog, outside === 'yard' ? earthMaterial(biome.rock) : null);
    group.add(dressing.group);
  } else if (rockTiles.length) {
    const cave = outside === 'cave';
    const r = rng(seed + 202);
    const rs = rng(seed + 303);
    const rockMat = fog.apply(rockMaterial(biome.rock, quality === 'low' ? undefined : biome.rockGlow).clone());
    owned.push(rockMat);
    const bedGeo = new THREE.BoxGeometry(1, 0.3, 1);
    owned.push(bedGeo);
    const bed = new THREE.InstancedMesh(bedGeo, rockMat, rockTiles.length);
    const boulderGeo = new THREE.IcosahedronGeometry(0.5, quality === 'low' ? 0 : 1);
    {
      const pos = boulderGeo.attributes.position;
      const br = rng(seed + 17);
      const bump = new Map<string, number>();
      for (let i = 0; i < pos.count; i++) {
        // the same push for every copy of a corner, so the facets stay closed
        const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
        if (!bump.has(key)) bump.set(key, 0.72 + br() * 0.4);
        const k = bump.get(key)!;
        pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.1, pos.getY(i) * k * 0.7), pos.getZ(i) * k);
      }
      boulderGeo.computeVertexNormals();
    }
    owned.push(boulderGeo);
    const boulders = new THREE.InstancedMesh(boulderGeo, rockMat, rockTiles.length);
    const spikeGeo = new THREE.ConeGeometry(0.12, 0.6, 6, 2);
    spikeGeo.translate(0, 0.3, 0);
    owned.push(spikeGeo);
    const spikeTiles = quality === 'low' ? [] : rockTiles.filter(() => rs() < (cave ? 0.5 : 0.16));
    const spikes = new THREE.InstancedMesh(spikeGeo, rockMat, Math.max(1, spikeTiles.length));
    spikes.count = spikeTiles.length;
    const floorAt = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;
    rockTiles.forEach((i, k) => {
      const x = i % b.w;
      const y = Math.floor(i / b.w);
      const p = tileToWorld(b, x, y);
      // one level bed, so no seams show between tiles
      dummy.position.set(p.x, 0.03, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bed.setMatrixAt(k, dummy.matrix);
      // boulders: small beside a wall (they must not poke through it), big and loose further out
      let near = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (floorAt(x + dx, y + dy)) near = true;
      const kind = r();
      const s = near ? 0.7 + r() * 0.3 : kind < 0.3 ? 0.45 + r() * 0.3 : kind < 0.8 ? 0.9 + r() * 0.5 : 1.5 + r() * 0.5;
      const off = near ? 0.04 : 0.5;
      dummy.position.set(p.x + (r() - 0.5) * off, 0.15 + (near ? 0 : (r() - 0.5) * 0.1), p.z + (r() - 0.5) * off);
      dummy.rotation.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.5);
      dummy.scale.set(s * (0.8 + r() * 0.4), s * (0.4 + r() * 0.8), s * (0.8 + r() * 0.4));
      if (near) dummy.scale.set(Math.min(dummy.scale.x, 1), dummy.scale.y, Math.min(dummy.scale.z, 1));
      dummy.updateMatrix();
      boulders.setMatrixAt(k, dummy.matrix);
      const tone = 0.75 + r() * 0.45;
      boulders.setColorAt(k, tint.setRGB(tone, tone, tone * (0.96 + r() * 0.06)));
    });
    spikeTiles.forEach((i, k) => {
      const p = tileToWorld(b, i % b.w, Math.floor(i / b.w));
      dummy.position.set(p.x + (rs() - 0.5) * 0.5, 0.2, p.z + (rs() - 0.5) * 0.5);
      dummy.rotation.set((rs() - 0.5) * 0.2, rs() * 6, (rs() - 0.5) * 0.2);
      if (cave) dummy.scale.set(0.9 + rs() * 1.3, 0.9 + rs() * 2.6, 0.9 + rs() * 1.3);
      else dummy.scale.set(0.7 + rs() * 0.8, 0.6 + rs() * 1.1, 0.7 + rs() * 0.8);
      dummy.updateMatrix();
      spikes.setMatrixAt(k, dummy.matrix);
    });
    dummy.scale.set(1, 1, 1);
    for (const [m, name] of [
      [bed, 'rock'],
      [boulders, 'boulders'],
      [spikes, 'stalagmites'],
    ] as const) {
      m.receiveShadow = true;
      m.name = name;
      group.add(m);
    }
    // crystal and fungus pockets glowing in the rock
    if (cave && quality !== 'low') {
      dressing = caveDressing(b, rockTiles, seed, fog);
      group.add(dressing.group);
    }
  }

  // ---- walls: on every edge between a floor tile and something else (not an open edge, not a door).
  // Each side shows the style of the room it faces.
  const rw = rng(seed + 404);
  const wallGeos = new Map<WallStyle, THREE.BufferGeometry[]>();
  const trimGeos: THREE.BufferGeometry[] = [];
  /** Iron railings on low walls. */
  const ironGeos: THREE.BufferGeometry[] = [];
  /** Raw rock walls (caves): rough, uneven, no masonry trim. */
  const raw = Boolean(biome.raw);
  /** How many wall sections meet at a point, by direction, and the tallest of them. */
  const joints = new Map<string, { x: number; z: number; ax: number; az: number; h: number }>();
  /** Where a doorway's sides meet the wall: the door's own stone frame stands there. */
  const doorEnds = new Set<string>();
  const torchSpots: TorchSpot[] = [];
  const half = WALL_THICKNESS / 2;
  const slab = (style: WallStyle, cx: number, cz: number, alongX: boolean, thick: number, off: number, height: number) => {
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
    tagCenter(g, cx, cz, Math.max(0, height - CUT_HEIGHT));
    if (!wallGeos.has(style)) wallGeos.set(style, []);
    wallGeos.get(style)!.push(g);
  };
  /** `drop`: how far the piece's upper part sinks when the wall is cut away. */
  const trim = (g: THREE.BufferGeometry, cx: number, cz: number, drop = WALL_HEIGHT - CUT_HEIGHT) => {
    tagCenter(g, cx, cz, drop);
    trimGeos.push(g);
  };
  /** Iron bars and a top rail along a low wall section, on its cap. */
  const railing = (cx: number, cz: number, alongX: boolean, height: number) => {
    const n = 7;
    const top = 0.34;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n - 0.5;
      const g = new THREE.BoxGeometry(0.016, top, 0.016);
      g.translate(cx + (alongX ? t : 0), height + 0.05 + top / 2, cz + (alongX ? 0 : t));
      // a spike on each bar
      const sp = new THREE.ConeGeometry(0.018, 0.06, 4, 1);
      sp.translate(cx + (alongX ? t : 0), height + 0.05 + top + 0.03, cz + (alongX ? 0 : t));
      for (const x of [g, sp]) {
        tagCenter(x, cx, cz, Math.max(0, height - CUT_HEIGHT));
        ironGeos.push(x);
      }
    }
    for (const y of [height + 0.1, height + 0.05 + top - 0.04]) {
      const r = new THREE.BoxGeometry(alongX ? 1.0 : 0.02, 0.02, alongX ? 0.02 : 1.0);
      r.translate(cx, y, cz);
      tagCenter(r, cx, cz, Math.max(0, height - CUT_HEIGHT));
      ironGeos.push(r);
    }
  };
  const joint = (x: number, z: number, alongX: boolean, h: number) => {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`;
    const j = joints.get(key) ?? { x, z, ax: 0, az: 0, h: 0 };
    if (alongX) j.ax++;
    else j.az++;
    j.h = Math.max(j.h, h);
    joints.set(key, j);
  };
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = y * b.w + x;
      if (b.region[i] < 0) continue;
      const p = tileToWorld(b, x, y);
      for (let d = 0; d < 4; d++) {
        const e = b.edge[i * 4 + d];
        if (e >= 0) {
          const dx = p.x + DX[d] * 0.5;
          const dz = p.z + DY[d] * 0.5;
          const ax = d === 0 || d === 2 ? 0.5 : 0;
          const az = ax ? 0 : 0.5;
          doorEnds.add(`${(dx - ax).toFixed(2)},${(dz - az).toFixed(2)}`);
          doorEnds.add(`${(dx + ax).toFixed(2)},${(dz + az).toFixed(2)}`);
        }
        if (e === EDGE_OPEN || e >= 0) continue; // open floor or a door: no wall
        const nx = x + DX[d];
        const ny = y + DY[d];
        const nIdx = ny * b.w + nx;
        const neighbourFloor = nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[nIdx] >= 0;
        // a wall between two floor tiles is built once (from the lower index)
        if (neighbourFloor && nIdx < i) continue;
        const cx = p.x + DX[d] * 0.5;
        const cz = p.z + DY[d] * 0.5;
        const alongX = d === 0 || d === 2;
        // d points from this tile to the wall: +1 or -1 across the wall
        const side = alongX ? DY[d] : DX[d];
        const mine = wallStyleOf(themeAt(i), biomeId, building(i));
        const theirs = neighbourFloor ? wallStyleOf(themeAt(nIdx), biomeId, building(nIdx)) : mine;
        // the taller side's height (a building's wall in an open yard stands full height)
        const full = WALL_HEIGHT * Math.max(wallScaleOf(biomeId, building(i)), neighbourFloor ? wallScaleOf(biomeId, building(nIdx)) : 0);
        const low = full < WALL_HEIGHT * 0.8;
        // a broken top, in ruined places (low churchyard walls crumble further)
        const broken = rw() < (raw ? 0 : biome.ruin);
        const height = raw ? full * (0.86 + vn(cx * 1.7, cz * 1.7, 4.2) * 0.3) : broken ? full * (low ? 0.62 + rw() * 0.2 : 0.8 + rw() * 0.12) : full;
        if (mine === theirs) slab(mine, cx, cz, alongX, WALL_THICKNESS, 0, height);
        else {
          slab(mine, cx, cz, alongX, half, -side * half * 0.5, height);
          slab(theirs, cx, cz, alongX, half, side * half * 0.5, height);
        }
        if (raw) {
          // rock has no trim
        } else if (broken) {
          // loose blocks left on the break
          for (let k = 0; k < 3; k++) {
            const s = 0.07 + rw() * 0.07;
            const g = new THREE.BoxGeometry(s * 1.6, s, WALL_THICKNESS * 0.9);
            if (!alongX) g.rotateY(Math.PI / 2);
            g.rotateY((rw() - 0.5) * 0.3);
            const t = (k - 1) * 0.3 + (rw() - 0.5) * 0.1;
            g.translate(cx + (alongX ? t : 0), height + s / 2 - 0.01, cz + (alongX ? 0 : t));
            trim(g, cx, cz, Math.max(0, height - CUT_HEIGHT));
          }
        } else {
          const cap = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS + 0.05, 0.05, alongX ? WALL_THICKNESS + 0.05 : 1.0);
          cap.translate(cx, height + 0.025, cz);
          trim(cap, cx, cz, Math.max(0, height - CUT_HEIGHT));
          // iron railings along some stretches of a low churchyard wall
          if (low && biome.railings && vn(cx * 0.31 + 3, cz * 0.31, 7.7) < biome.railings) railing(cx, cz, alongX, height);
        }
        if (!raw) {
          // a base course at the foot
          const base = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS + 0.045, 0.1, alongX ? WALL_THICKNESS + 0.045 : 1.0);
          base.translate(cx, 0.05, cz);
          trim(base, cx, cz, 0);
        }
        if (alongX) {
          joint(cx - 0.5, cz, true, height);
          joint(cx + 0.5, cz, true, height);
        } else {
          joint(cx, cz - 0.5, false, height);
          joint(cx, cz + 0.5, false, height);
        }
        // torch spots face into floor tiles of rooms and corridors (both sides of an inner wall)
        torchSpots.push({
          pos: new THREE.Vector3(cx - DX[d] * half, 0.78, cz - DY[d] * half),
          rotY: Math.atan2(-DX[d], -DY[d]),
          region: b.region[i],
          tile: i,
          height,
        });
        if (neighbourFloor) {
          torchSpots.push({
            pos: new THREE.Vector3(cx + DX[d] * half, 0.78, cz + DY[d] * half),
            rotY: Math.atan2(DX[d], DY[d]),
            region: b.region[nIdx],
            tile: nIdx,
            height,
          });
        }
      }
    }
  }
  // posts at corners, ends and junctions; slimmer pilasters every third tile of a straight run
  // (rock columns in a cave, monumental pillars in a ruined hall, stone piers on a low wall)
  const rp = rng(seed + 606);
  for (const [key, j] of joints) {
    const straight = (j.ax === 2 && j.az === 0) || (j.az === 2 && j.ax === 0);
    // at a doorway's sides the door's stone frame is the post (and covers a corridor wall's
    // junction there): a post would poke up through the frame's head
    if (doorEnds.has(key)) continue;
    const along = Math.round((j.ax ? j.x : j.z) - 0.5);
    const third = ((along % 3) + 3) % 3 === 0;
    if (raw) {
      // a rough column of rock over the joint, and a slimmer one now and then along a run
      if (straight && rp() < 0.55) continue;
      const rad = straight ? 0.1 + rp() * 0.05 : 0.13 + rp() * 0.05;
      const h = j.h * (0.9 + rp() * 0.25);
      const g = new THREE.CylinderGeometry(rad * (0.55 + rp() * 0.3), rad * (1.1 + rp() * 0.3), h, 7, 1);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const k = 0.75 + vn(pos.getX(i) * 9 + j.x * 3, pos.getY(i) * 5, pos.getZ(i) * 9 + j.z * 3) * 0.5;
        pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k);
      }
      g.computeVertexNormals();
      g.rotateY(rp() * Math.PI);
      g.translate(j.x, h / 2, j.z);
      // keep the wall's own look on the column: planar mapping like a slab
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + pos.getZ(i)) * 0.5, pos.getY(i) / WALL_HEIGHT);
      tagCenter(g, j.x, j.z, Math.max(0, h - CUT_HEIGHT));
      const style = biome.wall;
      if (!wallGeos.has(style)) wallGeos.set(style, []);
      wallGeos.get(style)!.push(g);
      continue;
    }
    if (biome.pillars && (!straight || third)) {
      // a monumental pillar: plinth, a shaft taller than the walls, a capital; some snapped off
      const snapped = rp() < biome.ruin * 0.6;
      const h = snapped ? j.h * (0.75 + rp() * 0.35) : j.h * 1.45;
      const rad = straight ? 0.12 : 0.15;
      const plinth = new THREE.BoxGeometry(rad * 2.6, 0.16, rad * 2.6);
      plinth.translate(j.x, 0.08, j.z);
      trim(plinth, j.x, j.z, 0);
      const shaft = new THREE.CylinderGeometry(rad * 0.92, rad, h - 0.16, 14, 1);
      shaft.translate(j.x, 0.16 + (h - 0.16) / 2, j.z);
      trim(shaft, j.x, j.z, Math.max(0, h - CUT_HEIGHT));
      if (snapped) {
        // a jagged break: a tilted chunk left on the stump
        const c = new THREE.CylinderGeometry(rad * 0.7, rad * 0.9, 0.12, 9, 1);
        c.rotateZ((rp() - 0.5) * 0.6);
        c.rotateX((rp() - 0.5) * 0.6);
        c.translate(j.x + (rp() - 0.5) * 0.05, h + 0.03, j.z + (rp() - 0.5) * 0.05);
        trim(c, j.x, j.z, Math.max(0, h - CUT_HEIGHT));
      } else {
        const cap = new THREE.BoxGeometry(rad * 2.7, 0.1, rad * 2.7);
        cap.translate(j.x, h + 0.05, j.z);
        trim(cap, j.x, j.z, Math.max(0, h - CUT_HEIGHT));
        const neck = new THREE.CylinderGeometry(rad * 1.25, rad * 0.95, 0.1, 14, 1);
        neck.translate(j.x, h - 0.05, j.z);
        trim(neck, j.x, j.z, Math.max(0, h - CUT_HEIGHT));
      }
      continue;
    }
    if (straight) {
      if (!third) continue;
      const h = j.h < WALL_HEIGHT * 0.8 ? j.h + 0.06 : j.h * 0.94;
      const g = new RoundedBoxGeometry(j.ax ? 0.16 : WALL_THICKNESS + 0.06, h, j.ax ? WALL_THICKNESS + 0.06 : 0.16, 1, 0.015);
      g.translate(j.x, h / 2, j.z);
      trim(g, j.x, j.z, Math.max(0, h - CUT_HEIGHT));
    } else {
      const g = new RoundedBoxGeometry(WALL_THICKNESS + 0.08, j.h + 0.09, WALL_THICKNESS + 0.08, 1, 0.02);
      g.translate(j.x, (j.h + 0.09) / 2, j.z);
      trim(g, j.x, j.z, Math.max(0, j.h - CUT_HEIGHT));
      const top = new THREE.BoxGeometry(WALL_THICKNESS + 0.14, 0.04, WALL_THICKNESS + 0.14);
      top.translate(j.x, j.h + 0.1, j.z);
      trim(top, j.x, j.z, Math.max(0, j.h - CUT_HEIGHT));
    }
  }

  // the drowned quarter: the strips between streets are houses, roofed at wall height
  const roofGeos: THREE.BufferGeometry[] = [];
  if (outside === 'drowned') {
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
      if (ns && !ew) {
        /* ridge along x */
      } else g.rotateY(Math.PI / 2);
      g.translate(p.x, WALL_HEIGHT + 0.12, p.z);
      tagCenter(g, p.x, p.z, WALL_HEIGHT + 0.2 - CUT_HEIGHT);
      roofGeos.push(g);
    }
  }

  const uniforms: CutawayUniforms[] = [];
  const cut = <M extends THREE.MeshStandardMaterial>(m: M): M => {
    const out = fog.apply(cutaway(m, uniforms[0]));
    uniforms.push(out.userData.cutaway as CutawayUniforms);
    owned.push(out);
    return out;
  };
  // the shadow pass draws with a depth material: give it the same cutaway, so lowered
  // walls stop casting full-height shadows into the room
  const trimMat = cut(stoneMaterial(biome.trim).clone());
  const depthMat = cutaway(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uniforms[0]);
  owned.push(depthMat);
  const addWalls = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    if (!geos.length) return;
    const merged = mergeGeometries(geos.map(stripForMerge));
    geos.forEach((g) => g.dispose());
    owned.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = quality !== 'low';
    mesh.customDepthMaterial = depthMat;
    mesh.receiveShadow = true;
    mesh.name = name;
    // GTAO draws depth with its own material (no cutaway): leave lowered walls out of it
    mesh.userData.noAO = true;
    group.add(mesh);
  };
  wallGeos.forEach((geos, style) => addWalls(geos, cut(wallSet(style, biome.stone, texSize).clone()), `walls:${style}`));
  addWalls(trimGeos, trimMat, 'wallcaps');
  if (ironGeos.length) addWalls(ironGeos, cut(metalMaterial('blackiron').clone()), 'railings');
  if (roofGeos.length) addWalls(roofGeos, cut(stoneMaterial('#3a4142').clone()), 'roofs');

  const tmpCam = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let hidden = new Set<number>();
  return {
    group,
    torchSpots,
    updateCutaway(camera, target, enabled) {
      tmpCam.copy(camera.position);
      // how steep the view is: top-down views need no cutaway
      const dir = tmpDir.copy(tmpCam).sub(target);
      const flat = Math.hypot(dir.x, dir.z) / Math.max(0.001, dir.length());
      const u = uniforms[0];
      if (!u) return;
      u.uCam.value.set(tmpCam.x, tmpCam.z);
      u.uTarget.value.set(target.x, target.z);
      u.uAmount.value = enabled ? THREE.MathUtils.smoothstep(flat, 0.25, 0.6) : 0;
    },
    cutAt(x, z) {
      const u = uniforms[0];
      if (!u || u.uAmount.value === 0) return 0;
      return cutFactor(u, x, z);
    },
    update(time) {
      if (water?.normalMap) water.normalMap.offset.set(time * 0.012, time * 0.02);
      dressing?.update(time);
    },
    setQuality(q) {
      for (const o of group.children) if (o.name === 'marks' || o.name === 'water') o.visible = q !== 'low';
    },
    setFloorHidden(tiles) {
      const next = new Set(tiles);
      const touched = new Set<THREE.InstancedMesh>();
      for (const i of new Set([...hidden, ...next])) {
        if (hidden.has(i) === next.has(i)) continue;
        for (const sl of slots.get(i) ?? []) {
          sl.mesh.setMatrixAt(sl.k, next.has(i) ? zero : sl.m);
          touched.add(sl.mesh);
        }
      }
      touched.forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      });
      hidden = next;
    },
    dispose() {
      // instanced meshes own their matrix and colour buffers
      for (const o of group.children) if (o instanceof THREE.InstancedMesh) o.dispose();
      owned.forEach((o) => o.dispose());
      water?.normalMap?.dispose();
      dressing?.dispose();
    },
  };
}

// ---------------------------------------------------------------- cutaway shader

interface CutawayUniforms {
  uCam: { value: THREE.Vector2 };
  uTarget: { value: THREE.Vector2 };
  uAmount: { value: number };
}

/** The shader's cut factor, on the CPU (keep the two in step). */
function cutFactor(u: CutawayUniforms, x: number, z: number): number {
  let tx = u.uCam.value.x - u.uTarget.value.x;
  let tz = u.uCam.value.y - u.uTarget.value.y;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  const rx = x - u.uTarget.value.x;
  const rz = z - u.uTarget.value.y;
  const ahead = rx * tx + rz * tz;
  const side = Math.abs(-rx * tz + rz * tx);
  const ss = THREE.MathUtils.smoothstep;
  return ss(ahead, 0.05, 0.6) * (1 - ss(side, 6, 10)) * u.uAmount.value;
}

/** Where a lowered wall stands. */
export const CUT_HEIGHT = 0.24;
/** Vertices above this sink with the wall; the base course below stays. */
const CUT_SPLIT = 0.18;

/** `aCenter` = (wall centre x, wall centre z, how far the piece sinks when cut). */
function tagCenter(g: THREE.BufferGeometry, cx: number, cz: number, drop: number) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = cx;
    a[i * 3 + 1] = cz;
    a[i * 3 + 2] = drop;
  }
  g.setAttribute('aCenter', new THREE.BufferAttribute(a, 3));
}

/** mergeGeometries needs the same attribute set on every piece. */
function stripForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const keep = ['position', 'normal', 'uv', 'aCenter'];
  for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
  return g.index ? g.toNonIndexed() : g;
}

/**
 * Walls between the camera and the target sink to knee height, smoothly. The wall is
 * cut, not squashed: the upper vertices of each piece move down by the piece's drop
 * (so caps and post tops ride down whole and sit on the stub), and the texture moves
 * with them so its bricks keep their size. All wall materials share one set of uniforms.
 */
function cutaway<M extends THREE.Material>(m: M, shared?: CutawayUniforms): M {
  const u: CutawayUniforms = shared ?? {
    uCam: { value: new THREE.Vector2() },
    uTarget: { value: new THREE.Vector2() },
    uAmount: { value: 1 },
  };
  m.userData.cutaway = u;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev?.call(m, shader, renderer);
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aCenter;
uniform vec2 uCam;
uniform vec2 uTarget;
uniform float uAmount;`
      )
      .replace(
        '#include <uv_vertex>',
        `float cutDrop = 0.0;
{
  vec2 toCam = normalize(uCam - uTarget);
  vec2 rel = aCenter.xy - uTarget;
  float ahead = dot(rel, toCam);
  float side = abs(dot(rel, vec2(-toCam.y, toCam.x)));
  float cut = smoothstep(0.05, 0.6, ahead) * (1.0 - smoothstep(6.0, 10.0, side)) * uAmount;
  cutDrop = cut * aCenter.z * step(${CUT_SPLIT.toFixed(2)}, position.y);
}
vec2 cutUv = vec2(uv.x, uv.y - cutDrop / ${WALL_HEIGHT.toFixed(3)});
#define uv cutUv
#include <uv_vertex>
#undef uv`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.y -= cutDrop;`
      );
  };
  // keep in step with cutFactor()
  // the patch is the same for every material and uniforms are bound per material,
  // so one program per base material type is enough
  m.customProgramCacheKey = () => 'cutaway2';
  return m;
}

// ---------------------------------------------------------------- rough rock

function hash3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Smooth 3D value noise, 0..1. */
function vn(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const w = fy * fy * (3 - 2 * fy);
  const s = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), w), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), w), s);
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
    const dx = (vn(x * 2.6 + 11, y * 1.3, z * 2.6) - 0.5) * 0.11 * k;
    const dz = (vn(x * 2.6, y * 1.3 + 5, z * 2.6 + 7) - 0.5) * 0.11 * k;
    const dy = top ? (vn(x * 3.3, 2.5, z * 3.3) - 0.5) * 0.34 : 0;
    pos.setXYZ(i, x + dx, y + dy, z + dz);
  }
  g.computeVertexNormals();
}
