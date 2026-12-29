// Terrain overlays: water, rubble, chasm, embers and unnatural darkness, laid over many
// tiles at once. One `createTerrainLayer(kind, tiles, quality)` per kind builds a single
// object for all its tiles (merged or instanced: a handful of draw calls whatever the
// count) and can be rebuilt when the tiles change.
//
// GRID FRAME: tile [x, y] sits at local (x, 0, y); put the layer's root where tile [0, 0]'s
// centre is (e.g. `tileToWorld(board, 0, 0)`), unrotated. Neighbouring tiles of the same kind
// merge: water and darkness fade out only towards tiles without them, a chasm is one pit
// with walls only where it meets solid floor.
//
// - water:  shallow dark water 3.5 cm above the paving, animated ripple normals and caustic
//           glints, see-through; its edge fades out over ~0.2 towards dry tiles. 1 draw call.
// - rubble: seeded broken stones, pebbles and a dust patch per tile, all under 0.2 tall. 4 draw calls.
// - chasm:  a 1.5-deep pit with rocky walls that darken to black and a ragged rim of rocks.
//           The caller should skip those tiles' floor; the layer also punches the depth buffer
//           over the hole (as the pit trap and stairs do), which needs the board drawn first
//           (renderOrder BOARD_RENDER_ORDER). 4 draw calls.
// - embers: an iron grate over glowing, pulsing coals, rising sparks; one LightAnchor for the
//           whole layer (at the centroid). 4 draw calls + particles.
// - dark:   stacked layers of soft black mist that bulge over the middle of the patch and hide
//           what stands in it, with faint drifting motes. 1 draw call + particles.
//
// The Deep Vaults' other grounds (mud, ice, brambles, web, bones, acid, grass, oil) are in terrainMore.ts.
//
// Materials are owned per layer (not shared), so the scene may patch them (fog of war).
// `update(dt, time)` must be called every frame for the moving ones (water, embers, dark).

import * as THREE from 'three';
import { Rate, Shape } from '../fx/particles';
import type { LightAnchor, Quality } from '../types';
import { excludeFromOverride, flameFlicker } from './flame';
import type { Terrain } from '../../engine/types';
import { box, byQuality, chipBlock, flatQuad, instance, INTERIOR_ORDER, Kit, PUNCH_ORDER, rbox, rock, sphere, T } from './kit';
import { mat } from './kitMaterials';
import { type Builder, type Built, disposer, fadedTiles, layerMats, tileSeed, TileSet } from './terrainKit';
import { buildAcid, buildBones, buildBrambles, buildGrass, buildIce, buildThinIce, buildMud, buildOil, buildWeb } from './terrainMore';
import { emit, fxEmber, makePool, type SetPiece, type Tile } from './pieceKit';
import { cachedGeo, ownTex } from './kitCache';
import { modelsReducedMotion } from './motion';
import { rand, rng, smoothstep, vnoise } from '../../lib/math';
import { mergePlain } from '../geometry';
import { VNOISE_GLSL } from '../glsl';

/** The terrains with an overlay of their own (a bridge spans a chasm). */
export type TerrainKind = Exclude<Terrain, 'bridge'>;

export interface TerrainLayer extends SetPiece {
  readonly kind: TerrainKind;
  /** The tiles currently built. */
  readonly tiles: Tile[];
  /** Rebuild for a new tile list (and optionally a new quality tier). */
  rebuild(tiles: Tile[], quality?: Quality): void;
}

// ================================================================ water

const buildWater: Builder = (ts, tiles, q) => {
  const group = new THREE.Group();
  const seg = byQuality(q, 2, 4, 6);
  const geo = fadedTiles(ts, tiles, seg, 0.22, 0.035, (g, fade) => {
    const col = new Float32Array(fade.length * 4);
    for (let i = 0; i < fade.length; i++) {
      col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 1;
      col[i * 4 + 3] = fade[i];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  });
  if (!geo) return { group, dispose: disposer(group) };
  geo.deleteAttribute('aFade');
  const uTime = { value: 0 };
  const m = new THREE.MeshStandardMaterial({
    color: '#14262b',
    roughness: 0.14,
    metalness: 0.3,
    transparent: true,
    opacity: 0.74,
    vertexColors: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWp;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec2 spG;
{
  vec2 p = vWp.xz;
  float t = uTime;
  vec2 g = vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 9.0 + t * 1.4);
  g += vec2(-0.6, 0.8) * cos(dot(p, vec2(-0.6, 0.8)) * 12.0 + t * 1.9) * 0.7;
  g += vec2(0.9, -0.45) * cos(dot(p, vec2(0.9, -0.45)) * 19.0 - t * 2.3) * 0.45;
  g += vec2(0.3, 0.95) * cos(dot(p, vec2(0.3, 0.95)) * 27.0 + t * 3.1) * 0.25;
  spG = g;
  vec3 nW = normalize(vec3(-g.x * 0.07, 1.0, -g.y * 0.07));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec2 p = vWp.xz;
  float t = uTime;
  // soft caustic net, patchy, drifting
  float c1 = sin(p.x * 8.0 + sin(p.y * 5.3 + t * 0.9) * 1.9 + t * 0.6);
  float c2 = sin(p.y * 8.7 + sin(p.x * 6.1 - t * 0.7) * 1.7 - t * 0.5);
  float caust = pow(max(0.0, 1.0 - abs(c1 + c2) * 0.7), 5.0);
  float patchy = smoothstep(0.35, 0.9, 0.5 + 0.5 * sin(p.x * 1.7 + t * 0.2) * sin(p.y * 1.3 - t * 0.15 + 1.0));
  // sparse glints that wink in and out, one chance per small cell
  vec2 cell = floor(p * 11.0);
  float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  float ph = fract(h * 7.31 + t * (0.25 + h * 0.3));
  vec2 f = fract(p * 11.0) - 0.5 - (vec2(h, fract(h * 3.7)) - 0.5) * 0.6;
  float glint = step(0.9, h) * smoothstep(0.2, 0.0, length(f)) * pow(max(0.0, sin(ph * 3.1416)), 8.0);
  // a cold sheen at grazing angles, broken up by the ripples
  float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
  float crest = smoothstep(0.9, 1.8, length(spG));
  totalEmissiveRadiance += (vec3(0.05, 0.085, 0.095) * (0.22 + fres * 1.5) * (0.45 + 0.9 * crest) + vec3(0.18, 0.3, 0.3) * caust * patchy * 0.15 + vec3(0.9, 0.9, 0.8) * glint * 0.45) * vColor.a;
}`,
      );
  };
  m.customProgramCacheKey = () => 'sp-water';
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'water';
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;
  mesh.userData.noAO = true;
  excludeFromOverride(mesh);
  group.add(mesh);
  return {
    group,
    update(_dt, t) {
      uTime.value = t * (modelsReducedMotion() ? 0.3 : 1);
    },
    dispose: disposer(group),
  };
};

// ================================================================ rubble

function dustTex(): THREE.Texture {
  return ownTex('sp:dust', 128, (c, s) => {
    const r = rng(52);
    for (let i = 0; i < 26; i++) {
      const x = s * (0.25 + r() * 0.5);
      const y = s * (0.25 + r() * 0.5);
      const rad = s * (0.08 + r() * 0.2);
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      const v = 120 + Math.floor(r() * 50);
      g.addColorStop(0, `rgba(${v},${v - 8},${v - 20},0.42)`);
      g.addColorStop(1, `rgba(${v},${v - 8},${v - 20},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    }
    for (let i = 0; i < 500; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * s * 0.4;
      const v = 60 + Math.floor(r() * 90);
      c.fillStyle = `rgba(${v},${v - 6},${v - 14},${0.3 + r() * 0.5})`;
      const z = 1 + r() * 2;
      c.fillRect(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, z, z);
    }
  });
}

const buildRubble: Builder = (_ts, tiles, q) => {
  const group = new THREE.Group();
  const shared = (g: THREE.BufferGeometry) => ((g.userData.shared = true), g);
  // unit rocks with their texture spread wide (they are scaled down to a few cm)
  const spread = (g: THREE.BufferGeometry) => {
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * 0.3);
    return g;
  };
  // broken masonry: a cut block with its corners knocked about (same push for every copy of a corner)
  const big = shared(
    cachedGeo('sp:rubble_block', () => {
      const src = new THREE.BoxGeometry(1.4, 1, 1, 2, 1, 1);
      const g = src.toNonIndexed();
      src.dispose();
      const p = g.attributes.position;
      const r = rng(19);
      const push = new Map<string, [number, number, number]>();
      for (let i = 0; i < p.count; i++) {
        const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
        if (!push.has(key)) push.set(key, [(r() - 0.5) * 0.35, (r() - 0.5) * 0.3, (r() - 0.5) * 0.35]);
        const [dx, dy, dz] = push.get(key)!;
        p.setXYZ(i, p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz);
      }
      g.computeVertexNormals();
      return spread(g);
    }),
  );
  const small = shared(cachedGeo('sp:rubble_small', () => spread(rock(9, 1, 0, 0.22))));
  const stoneMat = mat('stonePale').clone() as THREE.MeshStandardMaterial;
  const darkMat = mat('stoneWarm').clone() as THREE.MeshStandardMaterial;
  stoneMat.normalScale.setScalar(0.4);
  darkMat.normalScale.setScalar(0.4);
  const dustMat = new THREE.MeshStandardMaterial({
    map: dustTex(),
    transparent: true,
    depthWrite: false,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  type Inst = { x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; rz: number; tone: number };
  const bigs: Inst[] = [];
  const mids: Inst[] = [];
  const pebbles: Inst[] = [];
  const dust: Inst[] = [];
  const nPeb = byQuality(q, 5, 10, 15);
  for (const [tx, ty] of tiles) {
    const r = rng(tileSeed(tx, ty));
    // a heap off-centre, stones tumbling away from it
    const cx = tx + (r() - 0.5) * 0.4;
    const cz = ty + (r() - 0.5) * 0.4;
    const nb = 3 + Math.floor(r() * 2);
    for (let i = 0; i < nb; i++) {
      const s = 0.07 + r() * 0.055;
      const sy = s * (0.6 + r() * 0.45);
      bigs.push({
        x: cx + (r() - 0.5) * 0.34,
        y: sy * 0.32,
        z: cz + (r() - 0.5) * 0.34,
        sx: s * (1 + r() * 0.5),
        sy,
        sz: s,
        rx: (r() - 0.5) * 0.6,
        ry: r() * 6.3,
        rz: (r() - 0.5) * 0.6,
        tone: 0.8 + r() * 0.4,
      });
    }
    const nm = 5 + Math.floor(r() * 3);
    for (let i = 0; i < nm; i++) {
      const a = r() * Math.PI * 2;
      const d = 0.1 + r() * 0.28;
      const s = 0.035 + r() * 0.03;
      mids.push({
        x: cx + Math.cos(a) * d,
        y: s * 0.3,
        z: cz + Math.sin(a) * d,
        sx: s,
        sy: s * (0.5 + r() * 0.4),
        sz: s * (0.8 + r() * 0.5),
        rx: r(),
        ry: r() * 6.3,
        rz: r(),
        tone: 0.7 + r() * 0.4,
      });
    }
    for (let i = 0; i < nPeb; i++) {
      const s = 0.012 + r() * 0.016;
      pebbles.push({ x: tx + (r() - 0.5) * 0.9, y: s * 0.3, z: ty + (r() - 0.5) * 0.9, sx: s, sy: s * 0.7, sz: s, rx: r(), ry: r() * 6.3, rz: r(), tone: 0.6 + r() * 0.5 });
    }
    dust.push({ x: cx, y: 0.006, z: cz, sx: 0.9 + r() * 0.3, sy: 1, sz: 0.9 + r() * 0.3, rx: 0, ry: r() * 6.3, rz: 0, tone: 1 });
  }
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const inst = (geo: THREE.BufferGeometry, m: THREE.Material, list: Inst[], shadow: boolean, name: string) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, m, list.length);
    list.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx, it.ry, it.rz);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      im.setColorAt(i, col.setScalar(it.tone));
    });
    im.castShadow = shadow;
    im.receiveShadow = true;
    im.name = name;
    group.add(im);
    return im;
  };
  inst(big, stoneMat, bigs, true, 'rubble:big');
  inst(small, darkMat, [...mids, ...pebbles], q !== 'low', 'rubble:small');
  const quad = cachedGeo('sp:quad1', () => flatQuad(1));
  quad.userData.shared = true;
  const d = inst(quad, dustMat, dust, false, 'rubble:dust');
  if (d) {
    d.renderOrder = 1;
    d.userData.noAO = true;
  }
  return { group, dispose: disposer(group) };
};

// ================================================================ chasm

const buildChasm: Builder = (ts, tiles, q) => {
  const group = new THREE.Group();
  const DEPTH = 1.5;
  const k = new Kit(q);
  const shade = (_x: number, y: number, _z: number): [number, number, number] => {
    const t = Math.min(1, Math.max(0, -y / 1.1));
    const v = 0.78 * (1 - t) ** 1.6 + 0.012;
    return [v, v * 0.95, v * 0.92];
  };
  const io = { order: INTERIOR_ORDER, shade, shadow: false };
  const nx = byQuality(q, 3, 5, 7);
  const ny = byQuality(q, 3, 5, 7);
  const sides: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const v = new THREE.Vector3();
  for (const [tx, ty] of tiles) {
    // depth punch over the opening and a black floor far below
    const pq = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(tx, 0.002, ty);
    k.add('punch', pq, { order: PUNCH_ORDER, shadow: false });
    k.add('void', new THREE.PlaneGeometry(1.02, 1.02).rotateX(-Math.PI / 2).translate(tx, -DEPTH, ty), { order: INTERIOR_ORDER, shadow: false });
    for (const [dx, dy] of sides) {
      if (ts.has(tx + dx, ty + dy)) continue;
      // a rough wall on this edge, facing into the pit
      const g = new THREE.PlaneGeometry(1, DEPTH, nx, ny);
      g.translate(0, -DEPTH / 2, 0);
      const p = g.attributes.position;
      const nrm = new THREE.Vector3(-dx, 0, -dy);
      const rotY = Math.atan2(nrm.x, nrm.z);
      for (let i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), 0);
        v.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        const wx = tx + dx * 0.5 + v.x;
        const wz = ty + dy * 0.5 + v.z;
        const along = p.getX(i);
        const taper = smoothstep(0, 0.22, 0.5 - Math.abs(along)) * smoothstep(0, 0.12, -p.getY(i));
        const n = vnoise(wx * 5.1, p.getY(i) * 4.3, wz * 5.1) - 0.5;
        const n2 = vnoise(wx * 13, p.getY(i) * 11, wz * 13) - 0.5;
        const push = (n * 0.16 + n2 * 0.05) * taper - 0.02 * taper;
        p.setXYZ(i, wx + nrm.x * push, p.getY(i), wz + nrm.z * push);
      }
      g.computeVertexNormals();
      // PlaneGeometry faces +Z: orient its front side towards the pit by flipping when needed
      const front = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      if (front.dot(nrm) < 0) flipTris(g);
      k.add('pitStone', g, io);
    }
  }
  // ragged rim: rocks along every open edge, half over the hole
  const r = rng(tiles.length * 17 + (tiles[0]?.[0] ?? 0) * 31 + (tiles[0]?.[1] ?? 0));
  const per = byQuality(q, 2, 4, 5);
  for (const [tx, ty] of tiles) {
    for (const [dx, dy] of sides) {
      if (ts.has(tx + dx, ty + dy)) continue;
      for (let i = 0; i < per; i++) {
        const along = (i + 0.5) / per - 0.5 + (r() - 0.5) * 0.12;
        const out = (r() - 0.35) * 0.08;
        const x = tx + dx * (0.5 + out) + (dy !== 0 ? along : 0);
        const z = ty + dy * (0.5 + out) + (dx !== 0 ? along : 0);
        const s = 0.045 + r() * 0.05;
        k.add(r() < 0.5 ? 'stoneDark' : 'stoneBlack', T(rock(i * 7 + tx * 3 + ty * 5, s, q === 'low' ? 0 : 1, 0.35), x, s * 0.12, z, r(), r() * 6, r(), 1.2, 0.5, 1.2));
      }
      if (q !== 'low') {
        // a broken lip slab here and there
        if (r() < 0.6) {
          const along = (r() - 0.5) * 0.6;
          const x = tx + dx * 0.53 + (dy !== 0 ? along : 0);
          const z = ty + dy * 0.53 + (dx !== 0 ? along : 0);
          k.add('stoneDark', T(chipBlock(k, dx ? 0.1 : 0.22, 0.03, dx ? 0.22 : 0.1, r() * 50, 0.02), x, 0.012, z, 0, (r() - 0.5) * 0.3, 0));
        }
      }
    }
  }
  const parts = k.build();
  instance(parts, group, layerMats());
  // faint mist hanging down in the dark, so the pit reads as deep (two veils, drifting)
  const mists: THREE.MeshBasicMaterial[] = [];
  if (q !== 'low') {
    for (const [y, op, col] of [
      [-0.55, 0.16, '#8a98a8'],
      [-1.05, 0.22, '#5a6674'],
    ] as const) {
      const geos = tiles.map(([tx, ty]) => {
        const g = new THREE.PlaneGeometry(1.0, 1.0).rotateX(-Math.PI / 2).translate(tx, y, ty);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (tx + uv.getX(i)) * 0.5, (ty - uv.getY(i)) * 0.5);
        return g;
      });
      const g = mergePlain(geos);
      const m = new THREE.MeshBasicMaterial({ color: col, map: chasmMistTex(), transparent: true, opacity: op, depthWrite: false });
      const mesh = new THREE.Mesh(g, m);
      mesh.renderOrder = INTERIOR_ORDER + 1;
      mesh.userData.noAO = true;
      mesh.name = 'chasm-mist';
      group.add(mesh);
      mists.push(m);
    }
  }
  return {
    group,
    update(_dt, t) {
      // the wisps texture is shared: one slow drift for all of it
      if (mists.length && !modelsReducedMotion()) mists[0].map?.offset.set(t * 0.01, t * 0.007);
    },
    dispose: disposer(group),
  };
};

/** Soft cloudy wisps (white, alpha), wrapping. */
function chasmMistTex(): THREE.Texture {
  return ownTex(
    'sp:chasm_mist',
    128,
    (c, s) => {
      const r = rng(3131);
      for (let i = 0; i < 40; i++) {
        const x = r() * s;
        const y = r() * s;
        const rad = 10 + r() * 30;
        for (const [ox, oy] of [
          [0, 0],
          [s, 0],
          [-s, 0],
          [0, s],
          [0, -s],
        ]) {
          const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          g.addColorStop(0, `rgba(255,255,255,${0.25 + r() * 0.3})`);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g;
          c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        }
      }
    },
    true,
    true,
  );
}

function flipTris(g: THREE.BufferGeometry) {
  const idx = g.index!;
  const a = idx.array as Uint16Array | Uint32Array;
  for (let i = 0; i < a.length; i += 3) {
    const t = a[i + 1];
    a[i + 1] = a[i + 2];
    a[i + 2] = t;
  }
  idx.needsUpdate = true;
  g.computeVertexNormals();
}


// ================================================================ embers

function emberGlowTex(): THREE.Texture {
  return ownTex('sp:ember_bed', 128, (c, s) => {
    const r = rng(71);
    const g = c.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      const x = s * (0.1 + r() * 0.8);
      const y = s * (0.1 + r() * 0.8);
      const rad = 4 + r() * 10;
      const h = c.createRadialGradient(x, y, 0, x, y, rad);
      h.addColorStop(0, 'rgba(255,255,255,0.6)');
      h.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = h;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
}

/** Coals under an iron grate. */
const buildEmbers: Builder = (_ts, tiles, q, light) => {
  const group = new THREE.Group();
  const k = new Kit(q);
  const bars = q === 'low' ? 5 : 8;
  for (const [tx, ty] of tiles) {
    k.push(new THREE.Matrix4().makeTranslation(tx, 0, ty));
    for (const s of [-1, 1]) {
      k.add('blackiron', T(rbox(k, 0.96, 0.05, 0.05, 0.01), 0, 0.025, s * 0.455));
      k.add('blackiron', T(rbox(k, 0.05, 0.05, 0.86, 0.01), s * 0.455, 0.025, 0));
    }
    k.add('coal', T(box(0.88, 0.006, 0.88), 0, 0.003, 0));
    for (let i = 0; i < bars; i++) k.add('blackiron', T(box(0.026, 0.024, 0.88), -0.39 + (i * 0.78) / (bars - 1), 0.052, 0));
    for (const z of [-0.2, 0.2]) k.add('blackiron', T(box(0.88, 0.02, 0.022), 0, 0.036, z));
    if (q !== 'low') for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add('iron', T(sphere(0.014, 6, 4), sx * 0.455, 0.052, sz * 0.455, 0, 0, 0, 1, 0.6, 1));
    k.pop();
  }
  instance(k.build(), group, layerMats());
  return emberBed(group, tiles, q, light);
};

/** A vent in the glass waste: no grate, but a crust of fused sand broken up round the heat. */
const buildVent: Builder = (ts, tiles, q, light) => {
  const group = new THREE.Group();
  const crust = new THREE.MeshStandardMaterial({ color: '#5c3a24', roughness: 0.32, metalness: 0.1, flatShading: true });
  const r = rng(tiles.length * 13 + (tiles[0]?.[0] ?? 0) * 7);
  const parts: THREE.BufferGeometry[] = [];
  for (const [tx, ty] of tiles)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (ts.has(tx + dx, ty + dy)) continue;
      for (let i = 0; i < byQuality(q, 4, 6, 8); i++) {
        const along = r() - 0.5;
        const s = 0.05 + r() * 0.07;
        parts.push(T(rock(i + tx * 5 + ty, s, 0, 0.4), tx + dx * (0.46 + r() * 0.05) + (dy ? along : 0), s * 0.2, ty + dy * (0.46 + r() * 0.05) + (dx ? along : 0), r(), r() * 6, r(), 1.5, 0.55, 1.1));
      }
    }
  if (parts.length) {
    const rim = new THREE.Mesh(mergePlain(parts), crust);
    rim.name = 'embers:crust';
    rim.castShadow = rim.receiveShadow = true;
    group.add(rim);
  }
  return emberBed(group, tiles, q, light);
};

/**
 * Light thrown from mirror to mirror: the ground fused and white-hot where it runs, a beam at the height of the
 * mirrors' middle, and a faint curtain under it, so that one sees from any side where it burns.
 */
const buildLight: Builder = (ts, tiles, q, light) => {
  const group = new THREE.Group();
  const uTime = { value: 0 };
  const MID = 0.92;
  const beams: THREE.BufferGeometry[] = [];
  const beds: THREE.BufferGeometry[] = [];
  for (const [tx, ty] of tiles) {
    beds.push(flatQuad(1).translate(tx, 0.012, ty));
    // along the row it lies in; a tile of its own takes it falling from above
    const [ew, ns] = [ts.has(tx - 1, ty) || ts.has(tx + 1, ty), ts.has(tx, ty - 1) || ts.has(tx, ty + 1)];
    for (const [on, turn] of [[ew, 0], [ns, Math.PI / 2]] as const) {
      if (!on) continue;
      for (const s of [-1, 1]) beams.push(new THREE.PlaneGeometry(1, 0.34).rotateX(s * 0.8).rotateY(turn).translate(tx, MID, ty));
      beams.push(new THREE.PlaneGeometry(1, MID).rotateY(turn).translate(tx, MID / 2, ty));
    }
    if (!ew && !ns) for (const turn of [0, Math.PI / 2]) beams.push(new THREE.PlaneGeometry(0.7, 3).rotateY(turn).translate(tx, 1.5, ty));
  }
  /** Bright along its middle (`uv.y`), or over the whole tile, with a shimmer that runs. */
  const glow = (glsl: string, key: string, blending: THREE.Blending = THREE.AdditiveBlending) => {
    const m = new THREE.MeshBasicMaterial({ color: '#ffd88a', transparent: true, depthWrite: false, blending, side: THREE.DoubleSide, toneMapped: false });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBeam;\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBeam = uv;\nvAt = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vBeam;\nvarying vec3 vAt;').replace('#include <color_fragment>', `#include <color_fragment>\n${glsl}`);
    };
    m.customProgramCacheKey = () => key;
    return m;
  };
  const add = (list: THREE.BufferGeometry[], m: THREE.Material, name: string) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergePlain(list), m);
    mesh.name = name;
    mesh.renderOrder = 2;
    mesh.userData.noAO = true;
    excludeFromOverride(mesh);
    group.add(mesh);
  };
  // a round-bodied beam fades to its sides; the curtain, taller, only towards the ground
  add(beams, glow(`float across = 1.0 - abs(vBeam.y * 2.0 - 1.0);
float high = vAt.y / ${MID.toFixed(2)};
float shine = abs(vAt.y - ${MID.toFixed(2)}) < 0.16 ? across * across * 0.6 : 0.16 * high * high * step(vAt.y, 1.0) + step(1.0, vAt.y) * 0.22;
diffuseColor.a *= shine * (0.85 + 0.15 * sin((vAt.x + vAt.z) * 9.0 - uTime * 7.0));`, 'burning-beam'), 'embers:beam');
  add(beds, glow(`vec2 p = vAt.xz;
float cell = sin(p.x * 7.0 + sin(p.y * 5.0 + uTime * 0.7) * 1.4) * sin(p.y * 8.0 + sin(p.x * 6.0 - uTime * 0.5) * 1.3);
// fused at the tile's edge, white-hot within: it must read as a place to keep off, on pale sand too
vec2 in2 = smoothstep(0.5, 0.36, abs(vBeam - 0.5));
float core = in2.x * in2.y;
diffuseColor.rgb = mix(vec3(0.78, 0.2, 0.02), mix(vec3(1.0, 0.5, 0.08), vec3(1.0, 0.93, 0.62), smoothstep(-0.5, 0.7, cell)), core);
diffuseColor.a *= mix(0.8, 0.88, core);`, 'burning-bed', THREE.NormalBlending), 'embers:bed');
  const pool = makePool(group, 120, 'add');
  const rate = new Rate();
  if (light && tiles.length) {
    light.color = 0xffd080;
    light.position.set(tiles.reduce((n, [x]) => n + x, 0) / tiles.length, 1, tiles.reduce((n, [, y]) => n + y, 0) / tiles.length);
    light.intensity = Math.min(2.4, 0.8 + tiles.length * 0.18);
  }
  return {
    group,
    update(dt, t) {
      const rm = modelsReducedMotion();
      uTime.value = rm ? t * 0.3 : t;
      for (let n = rate.tick(dt, tiles.length * (rm ? 0.4 : 1.1) * (q === 'low' ? 0.5 : 1)); n > 0; n--) {
        const [tx, ty] = tiles[Math.floor(Math.random() * tiles.length)];
        fxEmber(pool, tx + rand(-0.4, 0.4), 0.06, ty + rand(-0.4, 0.4), 0.4, 0.8);
      }
      pool.update(dt);
    },
    dispose: disposer(group, [pool]),
  };
};

/** The coals themselves: their glow, their sparks and their light. */
function emberBed(group: THREE.Group, tiles: Tile[], q: Quality, light?: LightAnchor): Built {
  // coals: lumps with a per-vertex heat (hot in the gaps, low down) and a pulse phase per lump
  const lumps: THREE.BufferGeometry[] = [];
  const per = byQuality(q, 14, 24, 32);
  for (const [tx, ty] of tiles) {
    const r = rng(tileSeed(tx, ty) + 5);
    for (let i = 0; i < per; i++) {
      const s = 0.05 + r() * 0.045;
      const g = rock(i + tx * 3, s, 0, 0.35);
      g.scale(1, 0.55, 1);
      g.rotateY(r() * 6);
      g.translate(tx + (r() - 0.5) * 0.82, 0.008 + r() * 0.012, ty + (r() - 0.5) * 0.82);
      const p = g.attributes.position;
      const heat = new Float32Array(p.count);
      const phase = new Float32Array(p.count).fill(r() * 6.28);
      const base = 0.35 + r() * 0.65;
      for (let j = 0; j < p.count; j++) heat[j] = base * (1 - smoothstep(0.0, 0.045, p.getY(j))) * 0.8 + base * 0.2;
      g.setAttribute('aHeat', new THREE.BufferAttribute(heat, 1));
      g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
      g.deleteAttribute('uv');
      lumps.push(g);
    }
  }
  const uTime = { value: 0 };
  const uGlow = { value: 1 };
  if (lumps.length) {
    const geo = mergePlain(lumps);
    const coal = new THREE.MeshStandardMaterial({ color: '#17100c', roughness: 0.92, metalness: 0 });
    coal.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.uniforms.uGlow = uGlow;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHeat;\nattribute float aPhase;\nvarying float vHeat;\nvarying float vPhase;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;\nvPhase = aPhase;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uGlow;\nvarying float vHeat;\nvarying float vPhase;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
float pulse = 0.6 + 0.4 * sin(uTime * 1.7 + vPhase) * sin(uTime * 0.63 + vPhase * 2.0);
totalEmissiveRadiance += mix(vec3(0.5, 0.04, 0.0), vec3(3.0, 0.85, 0.14), vHeat * vHeat) * pow(vHeat, 1.4) * pulse * uGlow;`,
        );
    };
    coal.customProgramCacheKey = () => 'sp-coal';
    const m = new THREE.Mesh(geo, coal);
    m.name = 'embers:coals';
    m.receiveShadow = true;
    group.add(m);
  }
  // the glowing bed between the coals
  const bedMat = new THREE.MeshBasicMaterial({
    map: emberGlowTex(),
    color: new THREE.Color('#ff5a14').multiplyScalar(1.6),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const quads = tiles.map(([tx, ty]) => flatQuad(0.86).translate(tx, 0.009, ty));
  if (quads.length) {
    const bed = new THREE.Mesh(mergePlain(quads), bedMat);
    bed.renderOrder = 1;
    bed.userData.noAO = true;
    excludeFromOverride(bed);
    bed.name = 'embers:bed';
    group.add(bed);
  }
  const pool = makePool(group, 160, 'add');
  const rate = new Rate();
  if (light && tiles.length) {
    let sx = 0;
    let sz = 0;
    for (const [x, y] of tiles) {
      sx += x;
      sz += y;
    }
    light.position.set(sx / tiles.length, 0.35, sz / tiles.length);
  }
  const peak = Math.min(2.2, 0.7 + tiles.length * 0.18);
  return {
    group,
    update(dt, t) {
      const rm = modelsReducedMotion();
      uTime.value = rm ? t * 0.3 : t;
      const p = rm ? 0.85 : 0.8 + 0.2 * Math.sin(t * 1.3) * Math.sin(t * 0.47 + 1);
      uGlow.value = p;
      bedMat.color.setRGB(1.0, 0.2, 0.03).multiplyScalar(0.45 + 0.3 * p);
      if (light) {
        light.intensity = tiles.length ? peak * p * flameFlicker(t, 4.4) : 0;
      }
      if (tiles.length) {
        for (let n = rate.tick(dt, tiles.length * (rm ? 0.5 : 1.4) * (q === 'low' ? 0.5 : 1)); n > 0; n--) {
          const [tx, ty] = tiles[Math.floor(Math.random() * tiles.length)];
          fxEmber(pool, tx + rand(-0.4, 0.4), 0.06, ty + rand(-0.4, 0.4), 0.5, 1);
        }
      }
      pool.update(dt);
    },
    dispose: disposer(group, [pool]),
  };
}

// ================================================================ darkness

const DARK_VERT = /* glsl */ `
attribute float aFade;
attribute float aLayer;
varying float vFade;
varying float vLayer;
varying vec2 vP;
void main() {
  vFade = aFade;
  vLayer = aLayer;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const DARK_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
varying float vFade;
varying float vLayer;
varying vec2 vP;
${VNOISE_GLSL}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.07 + 1.3; a *= 0.5; }
  return s;
}
void main() {
  float l = vLayer;
  vec2 drift = vec2(uTime * (0.05 + l * 0.02), -uTime * (0.035 + l * 0.015));
  float n = fbm(vP * (1.5 + l * 0.35) + drift + l * 3.7);
  float n2 = fbm(vP * 3.1 - drift * 1.6 + 7.0);
  float body = smoothstep(0.0, 1.0, vFade * 1.35 - (1.0 - n) * 0.45);
  float layerA = mix(0.92, 0.5, l / 3.0);
  float a = body * layerA * mix(0.7, 1.0, n2);
  if (a < 0.004) discard;
  vec3 col = uColor * (0.6 + 0.8 * n2);
  // curls of violet smoke on its upper folds: it must read as thick darkness, not as a hole in the floor
  float curl = 1.0 - abs(n * 2.0 - 1.0);
  col += vec3(0.05, 0.035, 0.085) * smoothstep(0.55, 1.0, curl) * n2 * (0.35 + l * 0.4);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

const buildDark: Builder = (ts, tiles, q) => {
  const group = new THREE.Group();
  const seg = byQuality(q, 2, 3, 4);
  const heights = q === 'low' ? [0.03, 0.36, 0.72] : [0.03, 0.24, 0.46, 0.68, 0.88];
  const geos: THREE.BufferGeometry[] = [];
  heights.forEach((h, li) => {
    const g = fadedTiles(ts, tiles, seg, 0.4, h, (gg, fade) => {
      const p = gg.attributes.position;
      // the upper layers bulge over the middle of the patch
      for (let i = 0; i < p.count; i++) p.setY(i, h + fade[i] * 0.12 * (li / Math.max(1, heights.length - 1)));
      gg.setAttribute('aLayer', new THREE.BufferAttribute(new Float32Array(p.count).fill((li / Math.max(1, heights.length - 1)) * 3), 1));
    });
    if (g) geos.push(g);
  });
  if (!geos.length) return { group, dispose: disposer(group) };
  const geo = mergePlain(geos);
  const uTime = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime, uColor: { value: new THREE.Color('#07040c') } },
    vertexShader: DARK_VERT,
    fragmentShader: DARK_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = 'darkness';
  mesh.renderOrder = 9;
  mesh.userData.noAO = true;
  excludeFromOverride(mesh);
  group.add(mesh);
  const pool = makePool(group, 120, 'add');
  pool.points.renderOrder = 13;
  const rate = new Rate();
  return {
    group,
    update(dt, t) {
      const rm = modelsReducedMotion();
      uTime.value = rm ? t * 0.3 : t;
      for (let n = rate.tick(dt, tiles.length * (rm ? 0.4 : 1.2) * (q === 'low' ? 0.5 : 1)); n > 0; n--) {
        const [tx, ty] = tiles[Math.floor(Math.random() * tiles.length)];
        const x = tx + rand(-0.45, 0.45);
        const z = ty + rand(-0.45, 0.45);
        emit(pool, {
          x,
          y: rand(0.05, 0.8),
          z,
          vx: rand(-0.05, 0.05),
          vy: rand(-0.02, 0.05),
          vz: rand(-0.05, 0.05),
          life: rand(2, 3.2),
          size0: 0.025,
          size1: 0.012,
          r0: 0.7,
          g0: 0.5,
          b0: 1.3,
          r1: 0.15,
          g1: 0.1,
          b1: 0.35,
          alpha: 0.55,
          fadeIn: 0.35,
          fadeOut: 0.45,
          flicker: 0.4,
          shape: Shape.Soft,
        });
      }
      pool.update(dt);
    },
    dispose: disposer(group, [pool]),
  };
};

/** Every overlay: its builder, and the colour of the light the layer gives off (if any). */
const LAYERS: Record<TerrainKind, { build: Builder; light?: { color: number; flicker: number } }> = {
  water: { build: buildWater },
  rubble: { build: buildRubble },
  chasm: { build: buildChasm },
  embers: { build: buildEmbers, light: { color: 0xff6a2a, flicker: 0.5 } },
  dark: { build: buildDark },
  mud: { build: buildMud },
  ice: { build: buildIce },
  brambles: { build: buildBrambles },
  web: { build: buildWeb },
  bones: { build: buildBones },
  acid: { build: buildAcid, light: { color: 0x7dff4a, flicker: 0.15 } },
  grass: { build: buildGrass },
  oil: { build: buildOil },
};

/** What a ground is made of in some places, its rules the same: embers a vent open in the sand, or light that burns where mirrors throw it; what crunches underfoot, ice worn thin. */
export type GroundLook = 'vent' | 'light' | 'thinIce';
const LOOKS: Record<GroundLook, Builder> = { vent: buildVent, light: buildLight, thinIce: buildThinIce };

/** One object for every tile of a terrain kind (grid frame, see the header). */
export function createTerrainLayer(kind: TerrainKind, tiles: Tile[], quality: Quality = 'medium', look?: GroundLook): TerrainLayer {
  const root = new THREE.Group();
  root.name = `terrain:${kind}`;
  let q = quality;
  let list = tiles.map((t) => [t[0], t[1]] as Tile);
  let cur: Built | null = null;
  const def = LAYERS[kind];
  const light: LightAnchor | undefined = def.light && { position: new THREE.Vector3(), intensity: 0, ...def.light };
  const build = () => {
    cur?.dispose();
    cur = (look ? LOOKS[look] : def.build)(new TileSet(list), list, q, light);
    root.add(cur.group);
  };
  build();
  return {
    root,
    kind,
    light,
    get tiles() {
      return list;
    },
    rebuild(t, qq) {
      list = t.map((x) => [x[0], x[1]] as Tile);
      if (qq) q = qq;
      build();
    },
    update(dt, t) {
      cur?.update?.(dt, t);
    },
    dispose() {
      cur?.dispose();
      cur = null;
      root.removeFromParent();
    },
  };
}
