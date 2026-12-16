// Builds the static dungeon for a quest: bevelled flagstones per room theme,
// thin stone walls on every region edge (with a camera cutaway shader), low
// rock where there is no floor, corner posts that hide wall seams, and the
// spots where torches may hang.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Board, EDGE_OPEN, EDGE_WALL } from '../../engine/board';
import { DX, DY } from '../../engine/types';
import { FloorTheme, floorMaterial, rng, stoneMaterial, wallMaterial } from '../materials';
import { Quality, WALL_HEIGHT, WALL_THICKNESS } from '../types';
import { FogOfWar } from './fog';

export interface TorchSpot {
  /** World position on the wall face. */
  pos: THREE.Vector3;
  /** Rotation so the torch points into the room. */
  rotY: number;
  region: number;
  tile: number;
}

export interface BoardMeshes {
  group: THREE.Group;
  torchSpots: TorchSpot[];
  /** Per-frame: lower the walls between the camera and the target. */
  updateCutaway(camera: THREE.Camera, target: THREE.Vector3, enabled: boolean): void;
  dispose(): void;
}

export const tileToWorld = (b: { w: number; h: number }, x: number, y: number) =>
  new THREE.Vector3(x - (b.w - 1) / 2, 0, y - (b.h - 1) / 2);

export function buildBoardMeshes(b: Board, fog: FogOfWar, quality: Quality, seed: number): BoardMeshes {
  const group = new THREE.Group();
  group.name = 'board';
  const owned: Array<THREE.BufferGeometry | THREE.Material> = [];
  const r = rng(seed);

  // ---- floor tiles: one instanced mesh per theme
  const seg = quality === 'low' ? 1 : 2;
  const tileGeo = new RoundedBoxGeometry(0.985, 0.14, 0.985, seg, 0.025);
  tileGeo.translate(0, -0.07, 0);
  owned.push(tileGeo);
  const byTheme = new Map<FloorTheme, number[]>();
  for (let i = 0; i < b.w * b.h; i++) {
    const reg = b.region[i];
    if (reg < 0) continue;
    const theme = b.themes[reg] as FloorTheme;
    if (!byTheme.has(theme)) byTheme.set(theme, []);
    byTheme.get(theme)!.push(i);
  }
  const dummy = new THREE.Object3D();
  byTheme.forEach((tiles, theme) => {
    const mat = fog.apply(floorMaterial(theme).clone());
    owned.push(mat);
    const mesh = new THREE.InstancedMesh(tileGeo, mat, tiles.length);
    tiles.forEach((i, k) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      const p = tileToWorld(b, x, y);
      dummy.position.set(p.x, (r() - 0.5) * 0.012, p.z);
      dummy.rotation.set(0, Math.floor(r() * 4) * (Math.PI / 2), 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    });
    mesh.receiveShadow = true;
    mesh.name = `floor:${theme}`;
    group.add(mesh);
  });

  // ---- rock where there is no floor: low, uneven blocks
  const rockTiles: number[] = [];
  for (let i = 0; i < b.w * b.h; i++) if (b.region[i] < 0) rockTiles.push(i);
  if (rockTiles.length) {
    const rockGeo = new RoundedBoxGeometry(1.0, 0.5, 1.0, 1, 0.06);
    rockGeo.translate(0, 0.0, 0);
    owned.push(rockGeo);
    const rockMat = fog.apply(stoneMaterial('#3b3631').clone());
    owned.push(rockMat);
    const rock = new THREE.InstancedMesh(rockGeo, rockMat, rockTiles.length);
    rockTiles.forEach((i, k) => {
      const x = i % b.w;
      const y = (i - x) / b.w;
      const p = tileToWorld(b, x, y);
      const hgt = 0.22 + r() * 0.12;
      dummy.position.set(p.x, hgt / 2 - 0.25 + 0.0, p.z);
      dummy.scale.set(1, hgt / 0.5 + 0.0001, 1);
      dummy.position.y = hgt - 0.25;
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rock.setMatrixAt(k, dummy.matrix);
      dummy.scale.set(1, 1, 1);
    });
    rock.receiveShadow = true;
    rock.name = 'rock';
    group.add(rock);
  }

  // ---- walls: a segment on every edge between a floor tile and something else (not an open edge, not a door)
  const wallGeos: THREE.BufferGeometry[] = [];
  const capGeos: THREE.BufferGeometry[] = [];
  const posts = new Set<string>();
  const torchSpots: TorchSpot[] = [];
  const half = WALL_THICKNESS / 2;
  const addSegment = (cx: number, cz: number, alongX: boolean) => {
    const g = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS, WALL_HEIGHT, alongX ? WALL_THICKNESS : 1.0, 1, 1, 1);
    // world-ish UVs: 1 unit = half a texture repeat horizontally, wall height = 0.58 repeat
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + (cx + cz) * 0.5, uv.getY(i) * 0.58);
    g.translate(cx, WALL_HEIGHT / 2, cz);
    tagCenter(g, cx, cz);
    wallGeos.push(g);
    const cap = new THREE.BoxGeometry(alongX ? 1.0 : WALL_THICKNESS + 0.05, 0.05, alongX ? WALL_THICKNESS + 0.05 : 1.0);
    cap.translate(cx, WALL_HEIGHT + 0.025, cz);
    tagCenter(cap, cx, cz);
    capGeos.push(cap);
  };
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const i = y * b.w + x;
      if (b.region[i] < 0) continue;
      const p = tileToWorld(b, x, y);
      for (let d = 0; d < 4; d++) {
        const e = b.edge[i * 4 + d];
        if (e === EDGE_OPEN || e >= 0) continue; // open floor or a door: no wall
        const nx = x + DX[d];
        const ny = y + DY[d];
        const nIdx = ny * b.w + nx;
        const neighbourFloor = nx >= 0 && ny >= 0 && nx < b.w && ny < b.h && b.region[nIdx] >= 0;
        // a wall between two floor tiles is built once (from the lower index)
        if (neighbourFloor && nIdx < i) continue;
        void EDGE_WALL;
        const cx = p.x + DX[d] * 0.5;
        const cz = p.z + DY[d] * 0.5;
        addSegment(cx, cz, d === 0 || d === 2);
        // posts at both ends of the segment
        if (d === 0 || d === 2) {
          posts.add(`${(cx - 0.5).toFixed(2)},${cz.toFixed(2)}`);
          posts.add(`${(cx + 0.5).toFixed(2)},${cz.toFixed(2)}`);
        } else {
          posts.add(`${cx.toFixed(2)},${(cz - 0.5).toFixed(2)}`);
          posts.add(`${cx.toFixed(2)},${(cz + 0.5).toFixed(2)}`);
        }
        // torch spots face into floor tiles of rooms and corridors (both sides of an inner wall)
        torchSpots.push({
          pos: new THREE.Vector3(cx - DX[d] * half, 0.78, cz - DY[d] * half),
          rotY: Math.atan2(-DX[d], -DY[d]),
          region: b.region[i],
          tile: i,
        });
        if (neighbourFloor) {
          torchSpots.push({
            pos: new THREE.Vector3(cx + DX[d] * half, 0.78, cz + DY[d] * half),
            rotY: Math.atan2(DX[d], DY[d]),
            region: b.region[nIdx],
            tile: nIdx,
          });
        }
      }
    }
  }
  for (const key of posts) {
    const [px, pz] = key.split(',').map(Number);
    const g = new RoundedBoxGeometry(WALL_THICKNESS + 0.07, WALL_HEIGHT + 0.08, WALL_THICKNESS + 0.07, 1, 0.02);
    g.translate(px, (WALL_HEIGHT + 0.08) / 2, pz);
    tagCenter(g, px, pz);
    capGeos.push(g);
  }

  const wallMat = fog.apply(cutaway(wallMaterial().clone()));
  const capMat = fog.apply(cutaway(stoneMaterial('#4a443d').clone()));
  owned.push(wallMat, capMat);
  const uniforms = [wallMat, capMat].map((m) => m.userData.cutaway as CutawayUniforms);
  // the shadow pass draws with a depth material: give it the same cutaway, so lowered
  // walls stop casting full-height shadows into the room
  const depthMat = cutaway(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uniforms[0]);
  owned.push(depthMat);
  if (wallGeos.length) {
    const merged = mergeGeometries(wallGeos.map(stripForMerge));
    wallGeos.forEach((g) => g.dispose());
    owned.push(merged);
    const walls = new THREE.Mesh(merged, wallMat);
    walls.castShadow = quality !== 'low';
    walls.customDepthMaterial = depthMat;
    walls.receiveShadow = true;
    walls.name = 'walls';
    // GTAO draws depth with its own material (no cutaway): leave lowered walls out of it
    walls.userData.noAO = true;
    group.add(walls);
  }
  if (capGeos.length) {
    const merged = mergeGeometries(capGeos.map(stripForMerge));
    capGeos.forEach((g) => g.dispose());
    owned.push(merged);
    const caps = new THREE.Mesh(merged, capMat);
    caps.castShadow = quality !== 'low';
    caps.customDepthMaterial = depthMat;
    caps.receiveShadow = true;
    caps.userData.noAO = true;
    caps.name = 'wallcaps';
    group.add(caps);
  }

  const tmpCam = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  return {
    group,
    torchSpots,
    updateCutaway(camera, target, enabled) {
      tmpCam.copy(camera.position);
      // how steep the view is: top-down views need no cutaway
      const dir = tmpDir.copy(tmpCam).sub(target);
      const flat = Math.hypot(dir.x, dir.z) / Math.max(0.001, dir.length());
      for (const u of uniforms) {
        u.uCam.value.set(tmpCam.x, tmpCam.z);
        u.uTarget.value.set(target.x, target.z);
        u.uAmount.value = enabled ? THREE.MathUtils.smoothstep(flat, 0.25, 0.6) : 0;
      }
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}

// ---------------------------------------------------------------- cutaway shader

interface CutawayUniforms {
  uCam: { value: THREE.Vector2 };
  uTarget: { value: THREE.Vector2 };
  uAmount: { value: number };
}

function tagCenter(g: THREE.BufferGeometry, cx: number, cz: number) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    a[i * 2] = cx;
    a[i * 2 + 1] = cz;
  }
  g.setAttribute('aCenter', new THREE.BufferAttribute(a, 2));
}

/** mergeGeometries needs the same attribute set on every piece. */
function stripForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const keep = ['position', 'normal', 'uv', 'aCenter'];
  for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
  return g.index ? g.toNonIndexed() : g;
}

/** Walls between the camera and the target sink to knee height, smoothly. */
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
attribute vec2 aCenter;
uniform vec2 uCam;
uniform vec2 uTarget;
uniform float uAmount;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec2 toCam = normalize(uCam - uTarget);
  vec2 rel = aCenter - uTarget;
  float ahead = dot(rel, toCam);
  float side = abs(dot(rel, vec2(-toCam.y, toCam.x)));
  float cut = smoothstep(0.05, 0.6, ahead) * (1.0 - smoothstep(6.0, 10.0, side)) * uAmount;
  transformed.y = min(transformed.y, mix(transformed.y, ${(0.24).toFixed(2)}, cut));
}`
      );
  };
  // the patch is the same for every material and uniforms are bound per material,
  // so one program per base material type is enough
  m.customProgramCacheKey = () => 'cutaway1';
  return m;
}
