// The land of an open-air board (biomes.ts `open`): one carved mesh that rises from the edge of the
// floor into banks, cliffs and hills, the woods that grow on it, what people built there (the quest's
// scenery) with its smoke and lit windows, and grass, ferns and stones on the open floor. Whatever
// stands between the view and the heroes settles low or fades (cutaway.ts).

import * as THREE from 'three';
import type { Board } from '../../engine/board';
import { rng } from '../../lib/math';
import type { OpenAir, SmallPlant } from '../biomes';
import { mergePlain } from '../geometry';
import { radialTexture } from '../materials';
import { asOneStone, type Building, building, BUILDING_MATS, type BuildingMat, isTinted } from '../models/buildings';
import { LAND_PLANTS, type LandPlant } from '../models/landPlants';
import { boulder, fern, paintedMaterial, shiningMaterial, TREES, tuft, type TreeKind } from '../models/nature';
import type { BoardPlan } from './boardPlan';
import { columnFade, type CutawayUniforms, settle, stripForMerge, tagCenter } from './cutaway';
import { deadStreets, type Raised } from './deadStreets';
import { earthMaterial, rockMaterial, sandMaterial } from './environ';
import type { FogOfWar } from './fog';
import { Kit } from './instances';
import { dressLand } from './landDress';
import { BEYOND, type Heights, landGeometry, landHeights, layered, openWaterMaterial, waterGeometry } from './landForms';
import { type OpenGround, type OutsideCtx, type OutsideDressing, plotsOf } from './outside';
import { raiseSetPiece, type SetPiece } from './setPieces';
import type { Quality } from '../types';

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

type Tree = TreeKind | LandPlant;
const treeOf = (kind: Tree, seed: number) => (kind in TREES ? TREES[kind as TreeKind] : LAND_PLANTS[kind as LandPlant])(seed);

const floorOf = (b: Board) => (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.region[y * b.w + x] >= 0;

/** Where the woods stand: on the rock tiles, small and upright next to the floor, and thinner on the land beyond. */
function placeTrees(b: Board, rockTiles: readonly number[], plot: Uint8Array, trees: OpenAir['trees'], share: number, r: () => number): Map<Tree, Plant[]> {
  const isFloor = floorOf(b);
  // the vale's kinds always first, in this order: each draws from `r`, and a board keeps its woods
  const kinds = [...new Set<Tree>(['spruce', 'oak', 'birch', 'bare', ...(Object.keys(trees) as Tree[])])];
  const wood = new Map<Tree, Plant[]>(kinds.map((k) => [k, []]));
  const planted = (px: number, py: number, near: boolean, keep: number) => {
    for (const kind of kinds) {
      if (r() >= (trees[kind] ?? 0)) continue;
      const [ox, oy, s] = [(r() - 0.5) * (near ? 0.3 : 0.9), (r() - 0.5) * (near ? 0.3 : 0.9), near ? 0.7 + r() * 0.3 : 0.85 + r() * 0.5];
      if (r() < keep) wood.get(kind)!.push({ x: px + ox, y: 0, z: py + oy, s, tone: 0.78 + r() * 0.4 });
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

/** What another land strews on its open floor (biomes.ts OpenAir `small`), at the tiles' edges; on a trodden path less. */
function strew(b: Board, open: OpenGround, kinds: readonly SmallPlant[], share: number, r: () => number): Plant[][] {
  const out: Plant[][] = kinds.map(() => []);
  for (let i = 0; i < b.w * b.h; i++) {
    if (b.region[i] !== 0 || b.solid[i] || open.broken.has(i)) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    kinds.forEach(({ share: each, size: [least, most] }, k) => {
      if (r() > each * share * (open.trail.has(i) ? 0.2 : 1)) return;
      const a = r() * Math.PI * 2;
      out[k].push({ x: x + 0.5 + Math.cos(a) * 0.42, y: 0, z: y + 0.5 + Math.sin(a) * 0.42, tone: 0.85 + r() * 0.3, s: least + r() * (most - least) });
    });
  }
  return out;
}

/** What people built, merged by material; its lamps and fires; where its smoke rises. */
function raiseBuildings(b: Board, open: OpenGround, houses: boolean, about: readonly Raised[], heightAt: Heights, seed: number) {
  const [hw, hh] = [b.w / 2, b.h / 2];
  const isFloor = floorOf(b);
  const built = new Map<BuildingMat, THREE.BufferGeometry[]>();
  const lights: NonNullable<OutsideDressing['lights']> = [];
  const smoke: Smoke[] = [];
  const raise = (parts: Map<BuildingMat, THREE.BufferGeometry>, cx: number, cz: number, y = 0, reach = 0) => {
    for (const [kind, g] of parts) {
      const mat = houses ? asOneStone(kind, g) : kind;
      g.translate(cx, y, cz);
      tagCenter(g, cx, cz, reach);
      if (!built.has(mat)) built.set(mat, []);
      built.get(mat)!.push(g);
    }
  };
  /** A lamp or a fire of something standing at (cx, cz). */
  const light = (l: Building['lights'][number], cx: number, cz: number, tile: number) => {
    const lit = l.fire ? 1 : open.glow;
    // the tile it lights up is the one the heroes see it from
    const seen = [cx + l.x + hw, cz + l.z + hh].map(Math.floor);
    const on = isFloor(seen[0], seen[1]) ? seen[1] * b.w + seen[0] : tile;
    if (lit > 0.1) lights.push({ anchor: { position: new THREE.Vector3(cx + l.x, l.y, cz + l.z), color: l.color, intensity: l.intensity * lit, flicker: l.fire ? 0.5 : 0.08 }, tile: on });
  };
  for (const s of about) {
    const ground = s.flat ? 0 : houses ? Math.max(0, heightAt(s.x, s.y) - 0.08) : heightAt(s.x, s.y) - 0.05;
    raise(s.parts, s.x - hw, s.y - hh, ground, s.reach);
    const tile = Math.min(b.h - 1, Math.max(0, Math.floor(s.y))) * b.w + Math.min(b.w - 1, Math.max(0, Math.floor(s.x)));
    for (const l of s.lights ?? []) light(l, s.x - hw, s.y - hh, tile);
  }
  open.scenery.forEach((s, n) => {
    const [cx, cz] = [s.x + (s.w ?? 1) / 2 - hw, s.y + (s.h ?? 1) / 2 - hh];
    const tile = s.y * b.w + s.x;
    const made = building(s, seed + n * 17);
    raise(made.parts, cx, cz);
    for (const l of made.lights) light(l, cx, cz, tile);
    for (const [x, y, z] of made.smoke) smoke.push({ at: new THREE.Vector3(cx + x, y, cz + z), tile });
  });
  return { built, lights, smoke };
}

/** Draws what was built, a mesh or two to a material; each piece fades whole when it hides the view. */
function drawBuilt(k: Kit, built: ReadonlyMap<BuildingMat, THREE.BufferGeometry[]>, cut: CutawayUniforms, quality: Quality, glow: number, houses = false) {
  for (const [mat, list] of built) {
    const colored = isTinted(mat) || (houses && mat === 'stone');
    const g = k.geo(mergePlainTagged(list, colored));
    const skinOf = () => {
      // (a copy would lose the shader that makes caps shine)
      if (mat === 'shine') return shiningMaterial(1.2 * glow);
      const m = BUILDING_MATS[mat]().clone();
      m.vertexColors = Boolean(colored);
      // plaster left to the weather for years
      if (houses && mat === 'daub') m.color.multiplyScalar(0.7);
      if (mat === 'window') m.emissiveIntensity *= glow;
      if (mat === 'gleam') m.emissiveIntensity *= 0.15 + 0.85 * glow;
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
}

/** A set piece on a board under a roof, or in a ruin: it stands on the bare floor's level. */
export function standSetPiece(piece: SetPiece, { b, quality, seed, fog, cutaway }: BoardPlan): OutsideDressing {
  const k = new Kit(fog, quality !== 'low');
  k.group.name = 'setpiece';
  const { built, lights } = raiseBuildings(b, NO_LAND, false, raiseSetPiece(piece, b, quality, seed), () => 0, seed);
  drawBuilt(k, built, cutaway, quality, NO_LAND.glow);
  const stir = piece.live?.(k, b, quality);
  return { group: k.group, lights, update: (time) => stir?.(time), dispose: () => k.dispose() };
}
/** No land, and lamps lit as at night. */
const NO_LAND: OpenGround = { scenery: [], stands: [], trail: new Set(), broken: new Set(), glow: 1 };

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

/** What the ground of the land is: turf, bare rock where snow lies, loose sand, ice. */
function landSkin({ skin = undefined, snow, layers }: OpenAir['land']): THREE.MeshStandardMaterial {
  const rocky = skin ? skin !== 'sand' : Boolean(snow);
  const m = (skin === 'sand' ? sandMaterial() : rocky ? rockMaterial('#a8a8a8') : earthMaterial('#b4b4aa', true)).clone();
  m.vertexColors = true;
  if (snow) m.normalScale.setScalar(0.45);
  if (skin === 'ice') {
    m.roughness = 0.3;
    m.emissive.set('#0c3c58');
    m.emissiveIntensity = 0.5;
  }
  return layers ? layered(m, layers) : m;
}

/** What is too low or too thin for its shadow to be missed. */
const FLAT = new Set<Tree>(['lily', 'marram', 'kelp', 'drygrass', 'frostgrass', 'shards', 'sprouts', 'wrack', 'bones', 'reed', 'bigfern']);

export function landOutside(ctx: OutsideCtx): OutsideDressing {
  const { b, rockTiles, quality, seed, fog, cut, open } = ctx;
  const { land, trees, houses, small: strewn, dress } = ctx.biome.open!;
  const k = new Kit(fog, quality !== 'low');
  k.group.name = 'outside:land';
  const r = rng(seed + 907);
  const wind = { value: 0 };
  const [hw, hh] = [b.w / 2, b.h / 2];
  const plot = plotsOf(b, open, ctx.piece);
  const heightAt = landHeights(b, plot, land, seed);
  const res = quality === 'high' ? 4 : quality === 'medium' ? 3 : 2;
  const geo = k.geo(landGeometry(b, land, res, heightAt));
  const skin = landSkin(land);
  const ground = new THREE.Mesh(geo, k.wear(settle(skin, cut, 'land', wind, fog)));
  ground.name = 'land';
  ground.receiveShadow = true;
  ground.castShadow = quality !== 'low' && land.bank > 0.5;
  ground.userData.noAO = true;
  k.group.add(ground);
  const pool = land.water && waterGeometry(b, land.water, res, heightAt);
  if (pool) {
    const sheet = new THREE.Mesh(k.geo(pool), k.wear(openWaterMaterial(land.water!, wind)));
    sheet.name = 'open-water';
    sheet.receiveShadow = true;
    sheet.userData.noAO = true;
    k.group.add(sheet);
  }

  // ---- what grows
  const share = quality === 'high' ? 1 : quality === 'medium' ? 0.7 : 0.35;
  const wood = placeTrees(b, rockTiles, plot, trees, share, r);
  const leaf = k.wear(settle(paintedMaterial(), cut, 'plant', wind, fog));
  // a tree that shrinks out of the view's way takes its shadow with it
  const leafDepth = settle(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), cut, 'plant', wind, fog);
  const landDepth = settle(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), cut, 'land', wind, fog);
  k.owned.push(leafDepth, landDepth);
  ground.customDepthMaterial = landDepth;
  const plant = (name: string, g: THREE.BufferGeometry, list: Plant[], cast: boolean, skinned = leaf, afloat?: number) => {
    const mesh = k.inst(
      name,
      k.geo(g),
      skinned,
      list.length,
      (o, n) => {
        const p = list[n];
        o.position.set(p.x - hw, afloat ?? heightAt(p.x, p.z) - 0.03, p.z - hh);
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
  const wet = (p: Plant) => land.water !== undefined && heightAt(p.x, p.z) < land.water.level;
  for (const [kind, all] of wood) {
    // leaves lie on the water, and nothing but reeds stands in it
    const list = kind === 'lily' ? all.filter(wet) : kind === 'reed' ? all : all.filter((p) => !wet(p));
    for (let t = 0; t < 2; t++) plant(`trees:${kind}${t}`, treeOf(kind, seed + t * 31), list.filter((_, n) => n % 2 === t), !FLAT.has(kind), leaf, kind === 'lily' ? land.water?.level : undefined);
  }
  if (quality !== 'low' && strewn) {
    const lit = strewn.some((s) => s.glow) ? k.wear(settle(shiningMaterial(1.5 * open.glow), cut, 'plant', wind, fog)) : leaf;
    strew(b, open, strewn, share, r).forEach((list, n) => plant(`small:${strewn[n].kind}`, LAND_PLANTS[strewn[n].kind](seed + n), list, false, strewn[n].glow ? lit : leaf));
  } else if (quality !== 'low') {
    const small = placeSmall(b, open, (trees.spruce ?? 0) + (trees.oak ?? 0) > 0.6, Boolean(land.snow), share, r);
    plant('tufts', land.snow ? tuft(3, '#a89c70', '#7c7458') : tuft(3, '#a3ac58', '#566a34'), small.tuft, false);
    plant('ferns', fern(5), small.fern, false);
    plant('stones', boulder(9, land.snow ? '#a8adb4' : '#8c8878', '#5c5a50'), small.stone, false);
  }

  // ---- what people built; each piece fades whole when it hides the view
  const isFloor = floorOf(b);
  const isPlot = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && plot[y * b.w + x] > 0;
  const about = houses
    ? deadStreets({ w: b.w, h: b.h, isFloor, isRock: (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && !isFloor(x, y) && !isPlot(x, y) }, BEYOND, seed)
    : dress
      ? dressLand(dress, { w: b.w, h: b.h, isFloor, isPlot, heightAt, water: land.water?.level }, BEYOND - 1, share, seed)
      : [];
  if (ctx.piece) about.push(...raiseSetPiece(ctx.piece, b, quality, seed));
  const { built, lights, smoke } = raiseBuildings(b, open, Boolean(houses), about, heightAt, seed);
  drawBuilt(k, built, cut, quality, open.glow, Boolean(houses));
  const stir = ctx.piece?.live?.(k, b, quality);

  const drift = quality === 'low' ? null : raiseSmoke(k, smoke, fog);

  return {
    group: k.group,
    lights,
    update(time) {
      wind.value = time;
      drift?.(time);
      stir?.(time);
    },
    dispose: () => k.dispose(),
  };
}

/** One geometry out of pieces that carry their cutaway centre. */
const mergePlainTagged = (list: THREE.BufferGeometry[], colored?: boolean) => mergePlain(list.map((g) => stripForMerge(g, colored)));
