// Builds the static dungeon for a quest. The quest's setting (biome) gives the
// stone, the rock and the wear; each room theme gives its own paving and its
// own wall style, on its own side of every wall. Walls have a camera cutaway
// shader; all pieces carry `aCenter` for it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Board, EDGE_OPEN } from '../../engine/board';
import { Biome, DX, DY } from '../../engine/types';
import { BIOME_DEFS, RoomTheme, WallStyle, wallStyleOf } from '../biomes';
import { rng, stoneMaterial } from '../materials';
import { BOARD_RENDER_ORDER } from '../models/props';
import { Quality, WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { atlas, floorSet, Mark, MARKS, marksMaterial, rockMaterial, wallSet, waterMaterial } from './environ';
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

export function buildBoardMeshes(b: Board, fog: FogOfWar, quality: Quality, seed: number, biomeId: Biome = 'gate'): BoardMeshes {
  const group = new THREE.Group();
  group.name = 'board';
  const owned: Array<THREE.BufferGeometry | THREE.Material> = [];
  const r = rng(seed);
  const biome = BIOME_DEFS[biomeId];
  const texSize = quality === 'low' ? 128 : 256;
  const themeAt = (i: number) => b.themes[b.region[i]] as RoomTheme;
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
  const byTheme = new Map<RoomTheme, number[]>();
  for (let i = 0; i < b.w * b.h; i++) {
    if (b.region[i] < 0) continue;
    const theme = themeAt(i);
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
    const kinds = Object.keys(MARKS) as Mark[];
    const placed: Array<{ x: number; z: number; rot: number; s: number; cell: number; tile: number }> = [];
    for (let i = 0; i < b.w * b.h; i++) {
      if (b.region[i] < 0 || b.furnitureAt[i] >= 0 || r() > density) continue;
      const w = kinds.map((k) => themeMarks[themeAt(i)]?.[k] ?? biome.marks[k]);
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
  if (rockTiles.length) {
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
    const spikeTiles = quality === 'low' ? [] : rockTiles.filter(() => rs() < 0.16);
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
      dummy.scale.set(0.7 + rs() * 0.8, 0.6 + rs() * 1.1, 0.7 + rs() * 0.8);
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
  }

  // ---- walls: on every edge between a floor tile and something else (not an open edge, not a door).
  // Each side shows the style of the room it faces.
  const rw = rng(seed + 404);
  const wallGeos = new Map<WallStyle, THREE.BufferGeometry[]>();
  const trimGeos: THREE.BufferGeometry[] = [];
  /** How many wall sections meet at a point, by direction. */
  const joints = new Map<string, { x: number; z: number; ax: number; az: number }>();
  /** Where a doorway's sides meet the wall: the door's own stone frame stands there. */
  const doorEnds = new Set<string>();
  const torchSpots: TorchSpot[] = [];
  const half = WALL_THICKNESS / 2;
  const slab = (style: WallStyle, cx: number, cz: number, alongX: boolean, thick: number, off: number, height: number) => {
    const g = new THREE.BoxGeometry(alongX ? 1.0 : thick, height, alongX ? thick : 1.0);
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
    tagCenter(g, cx, cz, height - CUT_HEIGHT);
    if (!wallGeos.has(style)) wallGeos.set(style, []);
    wallGeos.get(style)!.push(g);
  };
  /** `drop`: how far the piece's upper part sinks when the wall is cut away. */
  const trim = (g: THREE.BufferGeometry, cx: number, cz: number, drop = WALL_HEIGHT - CUT_HEIGHT) => {
    tagCenter(g, cx, cz, drop);
    trimGeos.push(g);
  };
  const joint = (x: number, z: number, alongX: boolean) => {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`;
    const j = joints.get(key) ?? { x, z, ax: 0, az: 0 };
    if (alongX) j.ax++;
    else j.az++;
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
        const mine = wallStyleOf(themeAt(i), biomeId);
        const theirs = neighbourFloor ? wallStyleOf(themeAt(nIdx), biomeId) : mine;
        // a broken top, in ruined places
        const broken = rw() < biome.ruin;
        const height = broken ? WALL_HEIGHT * (0.8 + rw() * 0.12) : WALL_HEIGHT;
        if (mine === theirs) slab(mine, cx, cz, alongX, WALL_THICKNESS, 0, height);
        else {
          slab(mine, cx, cz, alongX, half, -side * half * 0.5, height);
          slab(theirs, cx, cz, alongX, half, side * half * 0.5, height);
        }
        if (broken) {
          // loose blocks left on the break
          for (let k = 0; k < 3; k++) {
            const s = 0.07 + rw() * 0.07;
            const g = new THREE.BoxGeometry(s * 1.6, s, WALL_THICKNESS * 0.9);
            if (!alongX) g.rotateY(Math.PI / 2);
            g.rotateY((rw() - 0.5) * 0.3);
            const t = (k - 1) * 0.3 + (rw() - 0.5) * 0.1;
            g.translate(cx + (alongX ? t : 0), height + s / 2 - 0.01, cz + (alongX ? 0 : t));
            trim(g, cx, cz, height - CUT_HEIGHT);
          }
        } else {
          const cap = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS + 0.05, 0.05, alongX ? WALL_THICKNESS + 0.05 : 1.0);
          cap.translate(cx, WALL_HEIGHT + 0.025, cz);
          trim(cap, cx, cz);
        }
        // a base course at the foot
        const base = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS + 0.045, 0.1, alongX ? WALL_THICKNESS + 0.045 : 1.0);
        base.translate(cx, 0.05, cz);
        trim(base, cx, cz, 0);
        if (alongX) {
          joint(cx - 0.5, cz, true);
          joint(cx + 0.5, cz, true);
        } else {
          joint(cx, cz - 0.5, false);
          joint(cx, cz + 0.5, false);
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
  for (const [key, j] of joints) {
    const straight = (j.ax === 2 && j.az === 0) || (j.az === 2 && j.ax === 0);
    // at a doorway's sides the door's stone frame is the post (and covers a corridor wall's
    // junction there): a post would poke up through the frame's head
    if (doorEnds.has(key)) continue;
    if (straight) {
      const along = Math.round((j.ax ? j.x : j.z) - 0.5);
      if (((along % 3) + 3) % 3 !== 0) continue;
      const g = new RoundedBoxGeometry(j.ax ? 0.16 : WALL_THICKNESS + 0.06, WALL_HEIGHT * 0.94, j.ax ? WALL_THICKNESS + 0.06 : 0.16, 1, 0.015);
      g.translate(j.x, (WALL_HEIGHT * 0.94) / 2, j.z);
      trim(g, j.x, j.z);
    } else {
      const g = new RoundedBoxGeometry(WALL_THICKNESS + 0.08, WALL_HEIGHT + 0.09, WALL_THICKNESS + 0.08, 1, 0.02);
      g.translate(j.x, (WALL_HEIGHT + 0.09) / 2, j.z);
      trim(g, j.x, j.z);
      const top = new THREE.BoxGeometry(WALL_THICKNESS + 0.14, 0.04, WALL_THICKNESS + 0.14);
      top.translate(j.x, WALL_HEIGHT + 0.1, j.z);
      trim(top, j.x, j.z);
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
