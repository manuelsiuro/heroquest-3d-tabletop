// The land of an open-air board (biomes.ts `open`): one carved mesh that rises from the edge of the
// floor into banks, cliffs and hills, the woods that grow on it, what people built there (the quest's
// scenery) with its smoke and lit windows, and grass, ferns and stones on the open floor. Whatever
// stands between the view and the heroes settles low or fades (cutaway.ts).

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { rng, smooth01, vnoise } from '../../lib/math';
import type { OpenAir } from '../biomes';
import { mergePlain } from '../geometry';
import { radialTexture } from '../materials';
import { asOneStone, building, BUILDING_MATS, type BuildingMat } from '../models/buildings';
import { boulder, fern, paintedMaterial, TREES, tuft, type TreeKind } from '../models/nature';
import { columnFade, settle, stripForMerge, tagCenter } from './cutaway';
import { deadStreets } from './deadStreets';
import { earthMaterial, rockMaterial } from './environ';
import type { FogOfWar } from './fog';
import { Kit } from './instances';
import type { OpenGround, OutsideCtx, OutsideDressing } from './outside';

/** How far the land goes on beyond the board, in tiles. */
export const BEYOND = 9;

interface Plant {
  x: number;
  y: number;
  z: number;
  s: number;
  tone: number;
}

/** Where smoke rises, and the tile it is seen from. */
interface Smoke {
  at: THREE.Vector3;
  tile: number;
}

const floorOf = (b: Board) => (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;

type Heights = (px: number, py: number) => number;

/** How high the ground stands at a point (board space): flat on the floor and the `plot`s, rising away from them. */
function landHeights(b: Board, plot: Uint8Array, land: OpenAir['land'], seed: number): Heights {
  const flat = Uint8Array.from(plot, (p, i) => (p || b.region[i] >= 0 ? 1 : 0));
  const far = 5;
  /** From a point (board space) to the nearest flat tile, up to `far`. */
  const away = (px: number, py: number) => {
    let best = far;
    const [cx, cy] = [Math.floor(px), Math.floor(py)];
    for (let y = Math.max(0, cy - far); y <= Math.min(b.h - 1, cy + far); y++)
      for (let x = Math.max(0, cx - far); x <= Math.min(b.w - 1, cx + far); x++) {
        if (!flat[y * b.w + x]) continue;
        const dx = Math.max(x - px, 0, px - x - 1);
        const dy = Math.max(y - py, 0, py - y - 1);
        best = Math.min(best, Math.hypot(dx, dy));
      }
    return best;
  };
  return (px, py) => {
    const d = away(px, py);
    if (d <= 0) return 0;
    const n = vnoise(px * 0.45, py * 0.45, seed * 0.01);
    const fine = vnoise(px * 1.7, py * 1.7, 3.1);
    const edge = smooth01(Math.min(1, d / 0.34)) * land.bank * (0.7 + fine * 0.6);
    // the last tiles before the board ends rise less, so no wall of hills stands before the view
    return edge + land.hill * smooth01(Math.min(1, Math.max(0, d - 0.5) / 4)) * (0.35 + n * 0.9) + fine * 0.05 * Math.min(1, d);
  };
}

/** The land: a grid over the board and beyond it, left open over the floor. */
function landGeometry(b: Board, land: OpenAir['land'], res: number, heightAt: Heights): THREE.BufferGeometry {
  const [hw, hh] = [b.w / 2, b.h / 2];
  const [nx, ny] = [(b.w + 2 * BEYOND) * res, (b.h + 2 * BEYOND) * res];
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
  for (let j = 0, v = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++, v++) {
      const [px, py] = [i / res - BEYOND, j / res - BEYOND];
      const y = heightAt(px, py) - 0.02;
      pos.set([px - hw, y, py - hh], v * 3);
      uv.set([px / 2, (py + y * 1.5) / 2], v * 2);
    }
  const index: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const [tx, ty] = [Math.floor(i / res) - BEYOND, Math.floor(j / res) - BEYOND];
      if (tx >= 0 && ty >= 0 && tx < b.w && ty < b.h && b.region[ty * b.w + tx] >= 0) continue;
      const a = j * (nx + 1) + i;
      index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const col = new Float32Array(pos.length);
  const c = new THREE.Color();
  const [low, high, steep, snow] = [land.low, land.high, land.steep, '#e8eef4'].map((x) => new THREE.Color(x));
  const nor = geo.attributes.normal;
  for (let v = 0; v < pos.length / 3; v++) {
    const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const n = vnoise(x * 0.8, z * 0.8, 7.7);
    c.lerpColors(low, high, Math.min(1, y / Math.max(0.4, land.hill) + n * 0.5));
    c.lerp(steep, 1 - THREE.MathUtils.smoothstep(nor.getY(v), 0.55, 0.88));
    if (land.snow) c.lerp(snow, land.snow * THREE.MathUtils.smoothstep(nor.getY(v) + n * 0.12, 0.72, 0.92));
    c.multiplyScalar(1.25 + n * 0.3).toArray(col, v * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Where the woods stand: on the rock tiles, small and upright next to the floor, and thinner on the land beyond. */
function placeTrees(b: Board, rockTiles: readonly number[], plot: Uint8Array, trees: OpenAir['trees'], share: number, r: () => number): Record<TreeKind, Plant[]> {
  const isFloor = floorOf(b);
  const wood: Record<TreeKind, Plant[]> = { spruce: [], oak: [], birch: [], bare: [] };
  const kinds = Object.keys(wood) as TreeKind[];
  const planted = (px: number, py: number, near: boolean, keep: number) => {
    for (const kind of kinds) {
      if (r() >= trees[kind]) continue;
      const [ox, oy, s] = [(r() - 0.5) * (near ? 0.3 : 0.9), (r() - 0.5) * (near ? 0.3 : 0.9), near ? 0.7 + r() * 0.3 : 0.85 + r() * 0.5];
      if (r() < keep) wood[kind].push({ x: px + ox, y: 0, z: py + oy, s, tone: 0.78 + r() * 0.4 });
    }
  };
  for (const i of rockTiles) {
    if (plot[i]) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isFloor(x + dx, y + dy)) near = true;
    planted(x + 0.5, y + 0.5, near, 1);
  }
  for (let y = -BEYOND + 1; y < b.h + BEYOND - 1; y++)
    for (let x = -BEYOND + 1; x < b.w + BEYOND - 1; x++) if (x < 0 || y < 0 || x >= b.w || y >= b.h) planted(x + 0.5, y + 0.5, false, share * 0.8);
  return wood;
}

/** Tufts, ferns and stones on the open floor, at the tiles' edges, never on a trodden path. */
function placeSmall(b: Board, open: OpenGround, shady: boolean, snow: boolean, share: number, r: () => number) {
  const small: Record<'tuft' | 'fern' | 'stone', Plant[]> = { tuft: [], fern: [], stone: [] };
  for (let i = 0; i < b.w * b.h; i++) {
    if (b.region[i] !== 0 || b.solid[i] || open.trail.has(i) || open.broken.has(i)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    for (let n = 0; n < 3; n++) {
      const p = r();
      const a = r() * Math.PI * 2;
      const at = { x: x + 0.5 + Math.cos(a) * 0.42, y: 0, z: y + 0.5 + Math.sin(a) * 0.42, tone: 0.8 + r() * 0.4 };
      if (p < (snow ? 0.06 : 0.42 * share)) small.tuft.push({ ...at, s: 0.8 + r() * 0.7 });
      else if (shady && p > 0.9) small.fern.push({ ...at, s: 0.7 + r() * 0.6 });
      else if (p > (snow ? 0.86 : 0.965)) small.stone.push({ ...at, s: 0.2 + r() * 0.3 });
    }
  }
  return small;
}

/** What people built, merged by material; its lamps and fires; where its smoke rises. */
function raiseBuildings(b: Board, open: OpenGround, plot: Uint8Array, houses: boolean, heightAt: Heights, seed: number) {
  const [hw, hh] = [b.w / 2, b.h / 2];
  const isFloor = floorOf(b);
  const built = new Map<BuildingMat, THREE.BufferGeometry[]>();
  const lights: NonNullable<OutsideDressing['lights']> = [];
  const smoke: Smoke[] = [];
  const raise = (parts: Map<BuildingMat, THREE.BufferGeometry>, cx: number, cz: number, y = 0) => {
    for (const [kind, g] of parts) {
      const mat = houses ? asOneStone(kind, g) : kind;
      g.translate(cx, y, cz);
      tagCenter(g, cx, cz, 0);
      if (!built.has(mat)) built.set(mat, []);
      built.get(mat)!.push(g);
    }
  };
  if (houses) {
    const isRock = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && !isFloor(x, y) && !plot[y * b.w + x];
    for (const s of deadStreets({ w: b.w, h: b.h, isFloor, isRock }, BEYOND, seed)) raise(s.parts, s.x - hw, s.y - hh, Math.max(0, heightAt(s.x, s.y) - 0.08));
  }
  open.scenery.forEach((s, n) => {
    const [cx, cz] = [s.x + (s.w ?? 1) / 2 - hw, s.y + (s.h ?? 1) / 2 - hh];
    const tile = s.y * b.w + s.x;
    const made = building(s, seed + n * 17);
    raise(made.parts, cx, cz);
    for (const l of made.lights) {
      const lit = l.fire ? 1 : open.glow;
      // the tile it lights up is the one the heroes see it from
      const seen = [cx + l.x + hw, cz + l.z + hh].map(Math.floor);
      const on = isFloor(seen[0], seen[1]) ? seen[1] * b.w + seen[0] : tile;
      if (lit > 0.1) lights.push({ anchor: { position: new THREE.Vector3(cx + l.x, l.y, cz + l.z), color: l.color, intensity: l.intensity * lit, flicker: l.fire ? 0.5 : 0.08 }, tile: on });
    }
    for (const [x, y, z] of made.smoke) smoke.push({ at: new THREE.Vector3(cx + x, y, cz + z), tile });
  });
  return { built, lights, smoke };
}

/** Smoke over the chimneys and kilns, once their tile is explored. Returns its movement. */
function raiseSmoke(k: Kit, smoke: readonly Smoke[], fog: FogOfWar): (time: number) => void {
  const puffs: Array<{ sprite: THREE.Sprite; at: THREE.Vector3; tile: number; phase: number }> = [];
  for (const s of smoke)
    for (let n = 0; n < 5; n++) {
      const m = new THREE.SpriteMaterial({ map: radialTexture(), color: 0xb8b0a8, transparent: true, depthWrite: false, opacity: 0 });
      k.owned.push(m);
      const sprite = new THREE.Sprite(m);
      sprite.userData.noAO = true;
      k.group.add(sprite);
      puffs.push({ sprite, at: s.at, tile: s.tile, phase: n / 5 + s.at.x * 0.13 });
    }
  return (time) => {
    for (const p of puffs) {
      const t = (time * 0.09 + p.phase) % 1;
      p.sprite.visible = fog.explored(p.tile);
      p.sprite.position.set(p.at.x + t * 0.5 + Math.sin(time * 0.5 + p.phase * 9) * 0.06, p.at.y + t * 1.3, p.at.z - t * 0.2);
      p.sprite.scale.setScalar(0.22 + t * 0.7);
      (p.sprite.material as THREE.SpriteMaterial).opacity = 0.32 * Math.min(1, t * 6) * (1 - t);
    }
  };
}

export function landOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, quality, seed, fog, cut, open } = ctx;
  const { land, trees, houses } = ctx.biome.open!;
  const k = new Kit(fog, quality !== 'low');
  k.group.name = 'outside:land';
  const r = rng(seed + 907);
  const wind = { value: 0 };
  const [hw, hh] = [b.w / 2, b.h / 2];
  const plot = new Uint8Array(b.w * b.h);
  for (const s of open.scenery)
    for (let y = s.y; y < s.y + (s.h ?? 1); y++)
      for (let x = s.x; x < s.x + (s.w ?? 1); x++) plot[y * b.w + x] = 1;
  const heightAt = landHeights(b, plot, land, seed);
  const geo = k.geo(landGeometry(b, land, quality === 'high' ? 4 : quality === 'medium' ? 3 : 2, heightAt));
  const skin = (land.snow ? rockMaterial('#a8a8a8') : earthMaterial('#b4b4aa', true)).clone();
  skin.vertexColors = true;
  if (land.snow) skin.normalScale.setScalar(0.45);
  const ground = new THREE.Mesh(geo, k.wear(settle(skin, cut, 'land', wind, fog)));
  ground.name = 'land';
  ground.receiveShadow = true;
  ground.castShadow = quality !== 'low' && land.bank > 0.5;
  ground.userData.noAO = true;
  k.group.add(ground);

  // ---- what grows
  const share = quality === 'high' ? 1 : quality === 'medium' ? 0.7 : 0.35;
  const wood = placeTrees(b, rockTiles, plot, trees, share, r);
  const leaf = k.wear(settle(paintedMaterial(), cut, 'plant', wind, fog));
  // a tree that shrinks out of the view's way takes its shadow with it
  const leafDepth = settle(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), cut, 'plant', wind, fog);
  const landDepth = settle(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), cut, 'land', wind, fog);
  k.owned.push(leafDepth, landDepth);
  ground.customDepthMaterial = landDepth;
  const plant = (name: string, g: THREE.BufferGeometry, list: Plant[], cast: boolean) => {
    const mesh = k.inst(
      name,
      k.geo(g),
      leaf,
      list.length,
      (o, n) => {
        const p = list[n];
        o.position.set(p.x - hw, heightAt(p.x, p.z) - 0.03, p.z - hh);
        o.rotation.set((r() - 0.5) * 0.08, r() * Math.PI * 2, (r() - 0.5) * 0.08);
        o.scale.set(p.s, p.s * (0.88 + r() * 0.24), p.s);
        return p.tone;
      },
      cast,
    );
    if (!mesh) return;
    mesh.customDepthMaterial = leafDepth;
    // the AO pass draws with a material of its own, which knows nothing of all this
    mesh.userData.noAO = true;
  };
  for (const kind of Object.keys(wood) as TreeKind[])
    for (let t = 0; t < 2; t++)
      plant(
        `trees:${kind}${t}`,
        TREES[kind](seed + t * 31),
        wood[kind].filter((_, n) => n % 2 === t),
        true,
      );
  if (quality !== 'low') {
    const small = placeSmall(b, open, trees.spruce + trees.oak > 0.6, Boolean(land.snow), share, r);
    plant('tufts', land.snow ? tuft(3, '#a89c70', '#7c7458') : tuft(3, '#a3ac58', '#566a34'), small.tuft, false);
    plant('ferns', fern(5), small.fern, false);
    plant('stones', boulder(9, land.snow ? '#a8adb4' : '#8c8878', '#5c5a50'), small.stone, false);
  }

  // ---- what people built; each piece fades whole when it hides the view
  const { built, lights, smoke } = raiseBuildings(b, open, plot, Boolean(houses), heightAt, seed);
  for (const [mat, list] of built) {
    const g = k.geo(mergePlainTagged(list, houses && mat === 'stone'));
    const skinOf = () => {
      const m = BUILDING_MATS[mat]().clone();
      m.vertexColors = !!houses && mat === 'stone';
      // plaster left to the weather for years
      if (houses && mat === 'daub') m.color.multiplyScalar(0.7);
      if (mat === 'window') m.emissiveIntensity *= open.glow;
      return m;
    };
    for (const pass of ['solid', 'ghost'] as const) {
      const mesh = new THREE.Mesh(g, k.wear(columnFade(skinOf(), cut, pass, true)));
      mesh.name = `built:${mat}:${pass}`;
      mesh.castShadow = pass === 'solid' && quality !== 'low';
      mesh.receiveShadow = true;
      mesh.userData.noAO = true;
      k.group.add(mesh);
    }
  }

  const drift = quality === 'low' ? null : raiseSmoke(k, smoke, fog);

  return {
    group: k.group,
    lights,
    update(time) {
      wind.value = time;
      drift?.(time);
    },
    dispose: () => k.dispose(),
  };
}

/** One geometry out of pieces that carry their cutaway centre. */
const mergePlainTagged = (list: THREE.BufferGeometry[], colored?: boolean) => mergePlain(list.map((g) => stripForMerge(g, colored)));
