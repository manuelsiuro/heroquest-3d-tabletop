// Builds the static dungeon for a quest. The quest's setting (biome) gives the
// stone, the rock and the wear; each room theme gives its own paving and its
// own wall style, on its own side of every wall. Walls have a camera cutaway
// shader; all pieces carry `aCenter` for it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Board, EDGE_OPEN } from '../../engine/board';
import { Biome, DX, DY } from '../../engine/types';
import { BIOME_DEFS, FloorKind, floorKindOf, ROOM_THEMES, RoomTheme, WallStyle, wallScaleOf, wallStyleOf } from '../biomes';
import { metalMaterial, stoneMaterial } from '../materials';
import { Quality, WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { atlas, floorSet, Mark, MARKS, marksMaterial, wallSet, waterMaterial } from './environ';
import { OUTSIDES } from './dressing';
import type { OpenGround, OutsideDressing } from './outside';
import { FogOfWar } from './fog';
import { rng, vnoise } from '../../lib/math';
import { columnFade, createCutawayUniforms, CUT_HEIGHT, cutaway, cutFactor, stripForMerge, tagCenter, type CutawayUniforms } from './cutaway';
import { tileToWorld } from './tiles';
import { BOARD_RENDER_ORDER } from '../models/kit';
import { carvedColumnParts, COLUMN_VARIANTS } from '../models/column';

interface TorchSpot {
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
  /** Fires and lit windows beyond the floor. */
  lights: NonNullable<OutsideDressing['lights']>;
  /** Shared cutaway uniforms for walls, columns, and shader-clipped doors. */
  readonly cutaway: CutawayUniforms;
  /** The wall material (uncut, shared) of the room at tile i: what a secret door in that room's wall looks like. */
  wallMaterialAt(i: number): THREE.Material;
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
  /** A big board shows only the chunks near explored tiles (see boardChunks.ts; a written quest's board ignores this). */
  setExplored(explored: (i: number) => boolean): void;
  dispose(): void;
}

/** The board draws first (BOARD_RENDER_ORDER, models/kit.ts): floor, then what lies on it, then pits cut through both. */
const FLOOR_ORDER = BOARD_RENDER_ORDER;
const MARK_ORDER = BOARD_RENDER_ORDER + 1;
const WATER_ORDER = BOARD_RENDER_ORDER + 2;

/** A rectangle of tiles, `x1` and `y1` excluded. */
export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The side of the floor and wall textures at a tier (the low tier draws them at half size). */
const texSizeOf = (quality: Quality) => (quality === 'low' ? 128 : 256);

/** What a chunk adds to the board's seed, so each chunk draws its own random look (0: the whole board). */
const chunkSalt = (b: Board, area?: Area) => (area ? (area.y0 * b.w + area.x0) * 7919 : 0);

/** The look of the wall a room shows at tile i (also what a secret door in it looks like). */
export function boardWallMaterial(b: Board, quality: Quality, biomeId: Biome, buildings: string) {
  const biome = BIOME_DEFS[biomeId];
  const texSize = texSizeOf(quality);
  const building = (i: number) => b.region[i] > 0 && buildings.includes(b.letters[b.region[i]]);
  return (i: number): THREE.Material => wallSet(wallStyleOf(b.themes[b.region[i]] as RoomTheme, biomeId, building(i)), biome.stone, texSize);
}

/**
 * Draws now the floor and wall textures every room of a big board will use (one canvas set per
 * floor kind and wall style), so a chunk does not draw one in the middle of play.
 */
export function warmBoardMaterials(b: Board, quality: Quality, biomeId: Biome, buildings: string) {
  const texSize = texSizeOf(quality);
  const wallAt = boardWallMaterial(b, quality, biomeId, buildings);
  const seen = new Set<number>();
  for (let i = 0; i < b.w * b.h; i++) {
    const r = b.region[i];
    if (r < 0 || seen.has(r)) continue;
    seen.add(r);
    const building = r > 0 && buildings.includes(b.letters[r]);
    floorSet(floorKindOf(b.themes[r] as RoomTheme, biomeId, building), texSize);
    wallAt(i);
  }
}

/**
 * The room a pillar tile stands in, or -1: a rock tile whose eight neighbours are all floor of one
 * room (a pillared hall's 1-tile columns; a ring's core is bigger, and rock at a room's edge
 * touches the rock outside). A delve floor draws a carved column there instead of a wall block.
 */
export function columnRoom(b: Board, i: number): number {
  if (b.region[i] >= 0) return -1;
  const x = i % b.w;
  const y = (i - x) / b.w;
  if (x < 1 || y < 1 || x > b.w - 2 || y > b.h - 2) return -1;
  const room = b.region[i - 1];
  if (room <= 0) return -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && b.region[i + dy * b.w + dx] !== room) return -1;
  return room;
}

/**
 * `buildings`: the letters of the rooms that are buildings in an open-air setting (see BUILDINGS).
 * `area`: build only this part of the board (one chunk of a big board, see boardChunks.ts). The
 * pieces on its edges come out as the neighbouring chunk expects them: each wall belongs to the
 * tile that builds it, each corner post to the tile at its north-west, and a wall's or a post's
 * random look comes from its own place, not from the order the chunk was built in.
 * `columns`: pillar tiles (see columnRoom) stand as carved columns, not wall blocks (delve floors
 * only: a written quest's board stays as it was).
 * `open`: what an open-air map holds beyond its tiles (outside.ts); no walls edge its open ground.
 */
export function buildBoardMeshes(b: Board, fog: FogOfWar, quality: Quality, seed: number, biomeId: Biome, buildings: string, area?: Area, columns = false, sharedCutaway?: CutawayUniforms, open?: OpenGround): BoardMeshes {
  const group = new THREE.Group();
  group.name = area ? `board@${area.x0},${area.y0}` : 'board';
  const owned: Array<THREE.BufferGeometry | THREE.Material> = [];
  const salt = chunkSalt(b, area);
  const r = rng(seed + salt);
  const biome = BIOME_DEFS[biomeId];
  const texSize = texSizeOf(quality);
  /** The pillar tiles of the area and their rooms (a column stands on each, on paving of its room). */
  const pillars = new Map<number, number>();
  /** A tile's region; a pillar tile counts as its room's floor (for its paving). */
  const regionOf = (i: number) => pillars.get(i) ?? b.region[i];
  const themeAt = (i: number) => b.themes[regionOf(i)] as RoomTheme;
  // rooms that are buildings in an open-air setting keep their own look and stand full height
  const building = (i: number) => regionOf(i) > 0 && buildings.includes(b.letters[regionOf(i)]);
  const floorAt = (i: number) => (open?.trail.has(i) && biome.open ? biome.open.trail : floorKindOf(themeAt(i), biomeId, building(i)));
  const cutUniforms: CutawayUniforms = sharedCutaway ?? createCutawayUniforms();
  // the tiles this build covers (a whole board, or one chunk), and one tile around for the walls' corners
  const ax0 = area?.x0 ?? 0;
  const ay0 = area?.y0 ?? 0;
  const ax1 = area?.x1 ?? b.w;
  const ay1 = area?.y1 ?? b.h;
  /** The tiles of the area, in index order. */
  const areaTiles: number[] = [];
  for (let y = ay0; y < ay1; y++) for (let x = ax0; x < ax1; x++) areaTiles.push(y * b.w + x);
  if (columns)
    for (const i of areaTiles) {
      const room = columnRoom(b, i);
      if (room > 0) pillars.set(i, room);
    }
  /** Whether a column stands on tile i (any tile: the walls look one tile beyond the area). */
  const isColumn = (x: number, y: number) => columns && x >= 0 && y >= 0 && x < b.w && y < b.h && columnRoom(b, y * b.w + x) > 0;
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
  for (const i of areaTiles) {
    if (regionOf(i) < 0) continue;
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

  // ---- marks on the floor: cracks, moss, soot, stains, puddles, straw, rubble
  // every part below draws from its own random stream, so what one tier leaves out
  // never changes how the rest is laid
  const density = quality === 'low' ? 0 : quality === 'medium' ? 0.3 : 0.55;
  if (density > 0) {
    const r = rng(seed + 101 + salt);
    // open ground grows moss and gathers leaves and stones, never cracks
    const groundMarks: Partial<Record<FloorKind, Partial<Record<Mark, number>>>> = {
      meadow: { crack: 0, moss: 1, stain: 0.6, puddle: 0.5, rubble: 0.2, soot: 0, straw: 0.1 },
      moss: { crack: 0, moss: 3, stain: 1, puddle: 0.8, rubble: 0.5, soot: 0, straw: 0.2 },
      snow: { crack: 0, moss: 0, stain: 0.2, puddle: 0.6, rubble: 1.5, soot: 0, straw: 0 },
      trail: { crack: 0, moss: 0.3, stain: 0.6, puddle: 1, rubble: 0.8, soot: 0, straw: 0.2 },
      grass: { crack: 0, moss: 3, stain: 1, puddle: 1, rubble: 1, soot: 0, straw: 0 },
      gravel: { crack: 0, moss: 1.5, stain: 0.5, puddle: 1.5, rubble: 0.5, soot: 0, straw: 0 },
      cave: { crack: 1, moss: 0.5, puddle: 2.5, rubble: 4, soot: 0, straw: 0, stain: 0.5 },
    };
    const kinds = Object.keys(MARKS) as Mark[];
    const placed: Array<{ x: number; z: number; rot: number; s: number; cell: number; tile: number }> = [];
    for (const i of areaTiles) {
      if (b.region[i] < 0 || b.furnitureAt[i] >= 0 || r() > density) continue;
      const w = kinds.map((k) => groundMarks[floorAt(i)]?.[k] ?? ROOM_THEMES[themeAt(i)].marks?.[k] ?? biome.marks[k]);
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

  // ---- standing water in flooded rooms (ROOM_THEMES water)
  let water: THREE.MeshStandardMaterial | null = null;
  {
    const quads: THREE.BufferGeometry[] = [];
    for (const i of areaTiles) {
      if (regionOf(i) < 0 || !ROOM_THEMES[themeAt(i)].water) continue;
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

  // ---- beyond the floor: rock, a cave, a churchyard, a drowned quarter or a ruin (see OUTSIDES)
  const rockTiles: number[] = [];
  for (const i of areaTiles) if (b.region[i] < 0 && !pillars.has(i)) rockTiles.push(i);
  const outside = biome.outside ?? 'rock';
  let dressing: OutsideDressing | null = null;
  if (rockTiles.length) {
    dressing = OUTSIDES[outside]({ b, rockTiles, biome, quality, seed: seed + salt, fog, group, owned, dummy, tint, area, cut: cutUniforms, open: open ?? { scenery: [], trail: new Set(), broken: new Set(), glow: 0 } });
    if (dressing) group.add(dressing.group);
  }

  // ---- walls: on every edge between a floor tile and something else (not an open edge, not a door).
  // Each side shows the style of the room it faces.
  const rwAll = rng(seed + 404);
  /** The wall's random stream: the board's, or (a chunk) the wall's own, from where it stands. */
  let rw = rwAll;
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
  /** Doorways that already received an arch header lintel (built once per doorway). */
  const builtDoorHeaders = new Set<string>();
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
  // a chunk looks one tile beyond its edges: the walls there meet its corners (they count, but
  // only the chunk's own walls are built)
  const wy0 = area ? Math.max(0, ay0 - 1) : 0;
  const wy1 = area ? Math.min(b.h, ay1 + 1) : b.h;
  const wx0 = area ? Math.max(0, ax0 - 1) : 0;
  const wx1 = area ? Math.min(b.w, ax1 + 1) : b.w;
  for (let y = wy0; y < wy1; y++) {
    for (let x = wx0; x < wx1; x++) {
      const i = y * b.w + x;
      if (b.region[i] < 0) continue;
      const p = tileToWorld(b, x, y);
      const own = !area || (x >= ax0 && x < ax1 && y >= ay0 && y < ay1);
      for (let d = 0; d < 4; d++) {
        const e = b.edge[i * 4 + d];
        if (e >= 0) {
          const dx = p.x + DX[d] * 0.5;
          const dz = p.z + DY[d] * 0.5;
          const ax = d === 0 || d === 2 ? 0.5 : 0;
          const az = ax ? 0 : 0.5;
          doorEnds.add(`${(dx - ax).toFixed(2)},${(dz - az).toFixed(2)}`);
          doorEnds.add(`${(dx + ax).toFixed(2)},${(dz + az).toFixed(2)}`);
          // Carved stone arch header / lintel spanning full-height doorways
          const hKey = `${dx.toFixed(2)},${dz.toFixed(2)}`;
          const fullH = WALL_HEIGHT * wallScaleOf(biomeId, building(i));
          if (own && !raw && fullH >= WALL_HEIGHT * 0.8 && !builtDoorHeaders.has(hKey)) {
            builtDoorHeaders.add(hKey);
            const alongXDoor = d === 0 || d === 2;
            const drop = Math.max(0, fullH - CUT_HEIGHT);
            const lintel = new THREE.BoxGeometry(alongXDoor ? 1.04 : WALL_THICKNESS + 0.08, 0.11, alongXDoor ? WALL_THICKNESS + 0.08 : 1.04);
            lintel.translate(dx, fullH - 0.04, dz);
            trim(lintel, dx, dz, drop);
            const keystone = new THREE.BoxGeometry(alongXDoor ? 0.18 : WALL_THICKNESS + 0.12, 0.16, alongXDoor ? WALL_THICKNESS + 0.12 : 0.18);
            keystone.translate(dx, fullH + 0.02, dz);
            trim(keystone, dx, dz, drop);
            for (const sgn of [-1, 1]) {
              const corbel = new THREE.BoxGeometry(alongXDoor ? 0.14 : WALL_THICKNESS + 0.09, 0.1, alongXDoor ? WALL_THICKNESS + 0.09 : 0.14);
              corbel.translate(dx + (alongXDoor ? sgn * 0.44 : 0), fullH - 0.13, dz + (alongXDoor ? 0 : sgn * 0.44));
              trim(corbel, dx, dz, drop);
            }
          }
        }
        if (e === EDGE_OPEN || e >= 0) continue; // open floor or a door: no wall
        const nx = x + DX[d];
        const ny = y + DY[d];
        const nIdx = ny * b.w + nx;
        const neighbourFloor = nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[nIdx] >= 0;
        // open ground runs up to the land itself: trees, banks and cliffs edge it, not walls
        if (biome.open && !neighbourFloor && b.region[i] === 0) continue;
        // a wall between two floor tiles is built once (from the lower index)
        if (neighbourFloor && nIdx < i) continue;
        // a carved column stands there: no wall round it
        if (!neighbourFloor && isColumn(nx, ny)) continue;
        const cx = p.x + DX[d] * 0.5;
        const cz = p.z + DY[d] * 0.5;
        const alongX = d === 0 || d === 2;
        if (area) rw = rng(seed + 404 + (i * 4 + d) * 2654435761);
        // d points from this tile to the wall: +1 or -1 across the wall
        const side = alongX ? DY[d] : DX[d];
        const mine = wallStyleOf(themeAt(i), biomeId, building(i));
        const theirs = neighbourFloor ? wallStyleOf(themeAt(nIdx), biomeId, building(nIdx)) : mine;
        // the taller side's height (a building's wall in an open yard stands full height)
        const full = WALL_HEIGHT * Math.max(wallScaleOf(biomeId, building(i)), neighbourFloor ? wallScaleOf(biomeId, building(nIdx)) : 0);
        const low = full < WALL_HEIGHT * 0.8;
        // a broken top, in ruined places (low churchyard walls crumble further)
        const broken = rw() < (raw ? 0 : biome.ruin);
        const height = raw ? full * (0.86 + vnoise(cx * 1.7, cz * 1.7, 4.2) * 0.3) : broken ? full * (low ? 0.62 + rw() * 0.2 : 0.8 + rw() * 0.12) : full;
        if (alongX) {
          joint(cx - 0.5, cz, true, height);
          joint(cx + 0.5, cz, true, height);
        } else {
          joint(cx, cz - 0.5, false, height);
          joint(cx, cz + 0.5, false, height);
        }
        // a wall next to a chunk, counted for the posts at their shared corners
        if (!own) continue;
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
          if (low && biome.railings && vnoise(cx * 0.31 + 3, cz * 0.31, 7.7) < biome.railings) railing(cx, cz, alongX, height);
        }
        if (!raw) {
          // a base course at the foot
          const base = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS + 0.045, 0.1, alongX ? WALL_THICKNESS + 0.045 : 1.0);
          base.translate(cx, 0.05, cz);
          trim(base, cx, cz, 0);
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
  const rpAll = rng(seed + 606);
  let rp = rpAll;
  for (const [key, j] of joints) {
    if (area) {
      // a chunk builds the posts at the corners it owns: the north-west corner of each of its tiles
      const kx = Math.round(j.x + b.w / 2);
      const kz = Math.round(j.z + b.h / 2);
      const tx = Math.min(b.w - 1, kx);
      const tz = Math.min(b.h - 1, kz);
      if (tx < ax0 || tx >= ax1 || tz < ay0 || tz >= ay1) continue;
      rp = rng(seed + 606 + (kz * (b.w + 1) + kx) * 2654435761);
    }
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
        const k = 0.75 + vnoise(pos.getX(i) * 9 + j.x * 3, pos.getY(i) * 5, pos.getZ(i) * 9 + j.z * 3) * 0.5;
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
      // Grounded stepped corner buttress on full-height wall junctions
      if (j.h >= WALL_HEIGHT * 0.8) {
        const plinth = new THREE.BoxGeometry(WALL_THICKNESS + 0.16, 0.14, WALL_THICKNESS + 0.16);
        plinth.translate(j.x, 0.07, j.z);
        trim(plinth, j.x, j.z, 0);
        const shoulder = new THREE.BoxGeometry(WALL_THICKNESS + 0.12, 0.36, WALL_THICKNESS + 0.12);
        shoulder.translate(j.x, 0.3, j.z);
        trim(shoulder, j.x, j.z, Math.max(0, 0.36 - CUT_HEIGHT));
      }
    }
  }

  // carved columns on the pillar tiles, a quarter turn and a variant from where each stands; where
  // the cutaway would lower a wall, they fade instead (see columnFade): every vertex of one carries
  // its centre, so it fades as one, and no drop
  const columnGeos = new Map<string, THREE.BufferGeometry[]>();
  for (const [i] of pillars) {
    const x = i % b.w;
    const y = (i - x) / b.w;
    const p = tileToWorld(b, x, y);
    const h = rng(seed + 808 + i * 2654435761);
    const v = Math.floor(h() * COLUMN_VARIANTS);
    const turn = Math.floor(h() * 4) * (Math.PI / 2);
    for (const part of carvedColumnParts(quality, v)) {
      const g = part.geo.clone().rotateY(turn).translate(p.x, 0, p.z);
      tagCenter(g, p.x, p.z, 0);
      if (!columnGeos.has(part.mat)) columnGeos.set(part.mat, []);
      columnGeos.get(part.mat)!.push(g);
    }
  }

  // the drowned quarter: the strips between streets are houses, roofed at wall height (only rock tiles of the area)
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

  const cut = <M extends THREE.MeshStandardMaterial>(m: M): M => {
    const out = fog.apply(cutaway(m, cutUniforms));
    owned.push(out);
    return out;
  };
  // the shadow pass draws with a depth material: give it the same cutaway, so lowered
  // walls stop casting full-height shadows into the room
  const trimMat = cut(stoneMaterial(biome.trim).clone());
  const depthMat = cutaway(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), cutUniforms);
  owned.push(depthMat);
  const addWalls = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    if (!geos.length) return;
    const merged = mergeGeometries(geos.map((g) => stripForMerge(g)));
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
  // a column's shaft in the setting's stone, its base, bands and capital in the trim's (dressed
  // smooth, so the flutes read); each drawn twice from one geometry, solid and fading (columnFade).
  // A faded column still casts its whole shadow (the solid pass casts it, by the uncut depth
  // material: its pieces have no drop): it still stands there and blocks the light, and its shadow
  // on the floor keeps it in the room while it is see-through.
  columnGeos.forEach((geos, key) => {
    const stone = () => {
      if (key !== 'stonePale') return stoneMaterial(biome.trim).clone();
      const shaft = stoneMaterial(biome.stone).clone();
      shaft.normalScale.setScalar(0.35);
      shaft.color.multiplyScalar(1.25);
      return shaft;
    };
    const fading = (pass: 'solid' | 'ghost') => {
      const out = fog.apply(columnFade(stone(), cutUniforms, pass));
      owned.push(out);
      return out;
    };
    addWalls(geos, fading('solid'), `columns:${key}`);
    const solid = group.children[group.children.length - 1] as THREE.Mesh;
    const ghost = new THREE.Mesh(solid.geometry, fading('ghost'));
    ghost.name = `columns:${key}:fading`;
    ghost.receiveShadow = true;
    ghost.userData.noAO = true;
    group.add(ghost);
  });
  // the closures returned below keep this function's scope alive: let the merged pieces go
  wallGeos.clear();
  trimGeos.length = 0;
  ironGeos.length = 0;
  roofGeos.length = 0;
  columnGeos.clear();
  pillars.clear();
  joints.clear();
  doorEnds.clear();
  rockTiles.length = 0;

  let low = quality === 'low';
  const applyShown = () => {
    for (const o of group.children) if (o.name === 'marks' || o.name === 'water') o.visible = !low;
  };
  applyShown();

  const tmpCam = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let hidden = new Set<number>();
  return {
    group,
    torchSpots,
    lights: dressing?.lights ?? [],
    cutaway: cutUniforms,
    wallMaterialAt: boardWallMaterial(b, quality, biomeId, buildings),
    updateCutaway(camera, target, enabled) {
      tmpCam.copy(camera.position);
      // how steep the view is: top-down views need no cutaway
      const dir = tmpDir.copy(tmpCam).sub(target);
      const flat = Math.hypot(dir.x, dir.z) / Math.max(0.001, dir.length());
      cutUniforms.uCam.value.set(tmpCam.x, tmpCam.z);
      cutUniforms.uTarget.value.set(target.x, target.z);
      cutUniforms.uAmount.value = enabled ? THREE.MathUtils.smoothstep(flat, 0.25, 0.6) : 0;
    },
    cutAt(x, z) {
      if (cutUniforms.uAmount.value === 0) return 0;
      return cutFactor(cutUniforms, x, z);
    },
    update(time) {
      if (water?.normalMap) water.normalMap.offset.set(time * 0.012, time * 0.02);
      dressing?.update(time);
    },
    setQuality(q) {
      low = q === 'low';
      applyShown();
    },
    setExplored() {
      // the board is shown whole; a chunked board shows its chunks (boardChunks.ts)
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
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      owned.forEach((o) => o.dispose());
      water?.normalMap?.dispose();
      dressing?.dispose();
    },
  };
}

// ---------------------------------------------------------------- rough rock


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
